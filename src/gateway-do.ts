import { DurableObject } from "cloudflare:workers";

import {
	DISCORD_GATEWAY_URL,
	discordAvatarUrl,
	GATEWAY_INTENTS,
	GatewayOp,
	isHelloMessage,
	NON_RESUMABLE_CLOSE_CODES,
	replyToMessage,
	resolveDisplayName,
	toWorkersWebSocketUrl,
} from "./discord";
import { HelloStore, type RecordHelloInput } from "./store";
import type {
	ConnectionState,
	DiscordMessageCreate,
	Env,
	GatewayPayload,
	GatewayStatus,
	HelloPerson,
	HelloSnapshot,
} from "./types";

/**
 * Alarm interval that keeps this Durable Object awake and checks that the
 * outbound Discord Gateway WebSocket is still healthy.
 */
const WATCHDOG_INTERVAL_MS = 30_000;

/** Delay before reconnecting after an unexpected disconnect. */
const RECONNECT_DELAY_MS = 3_000;

/**
 * Holds a live outbound WebSocket to Discord's Gateway, listens for real-time
 * `MESSAGE_CREATE` events, and stores everyone who says "hello" in SQLite.
 */
export class DiscordGatewayDO extends DurableObject<Env> {
	private readonly store: HelloStore;
	private ws: WebSocket | null = null;
	private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
	private heartbeatAcked = true;

	private state: ConnectionState = "disconnected";
	private botUsername: string | null = null;
	private sessionId: string | null = null;
	private resumeGatewayUrl: string | null = null;
	private lastSeq: number | null = null;
	private connectedAt: string | null = null;
	private lastHeartbeatAckAt: string | null = null;
	private lastError: string | null = null;
	private reconnectCount = 0;

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		this.store = new HelloStore(ctx.storage.sql);
		this.store.init();

		const saved = this.store.getSession();
		if (saved) {
			this.sessionId = saved.sessionId;
			this.resumeGatewayUrl = saved.resumeGatewayUrl;
			this.lastSeq = saved.seq;
			this.botUsername = saved.botUsername;
		}
	}

	/** Ensures the Gateway WebSocket is connected and the watchdog alarm is armed. */
	async ensureConnected(): Promise<GatewayStatus> {
		await this.scheduleWatchdog(WATCHDOG_INTERVAL_MS);
		if (this.state === "disconnected") {
			await this.openGatewaySocket();
		}
		return this.getStatus();
	}

	/** Forces a fresh Gateway connection (clears any stale session). */
	async reconnect(): Promise<GatewayStatus> {
		this.cleanupSocket(1000, "manual reconnect");
		this.clearSessionState();
		await this.scheduleWatchdog(WATCHDOG_INTERVAL_MS);
		await this.openGatewaySocket();
		return this.getStatus();
	}

	/** Returns current Gateway status + everyone who has said hello. */
	async getSnapshot(): Promise<HelloSnapshot> {
		const people = this.store.listHellos();
		const totalHellos = people.reduce((sum, p) => sum + p.count, 0);
		return {
			status: this.getStatus(),
			totalPeople: people.length,
			totalHellos,
			people,
			allowSimulate: this.env.ALLOW_SIMULATE === "true",
		};
	}

	/** Local dev helper: records a hello without needing a live Discord message. */
	async simulateHello(input: RecordHelloInput): Promise<HelloPerson> {
		return this.store.recordHello(input);
	}

	/** Watchdog alarm: keeps the DO alive and reconnects if the socket dropped. */
	async alarm(): Promise<void> {
		await this.scheduleWatchdog(WATCHDOG_INTERVAL_MS);
		if (this.state === "disconnected") {
			await this.openGatewaySocket();
		}
	}

	private getStatus(): GatewayStatus {
		return {
			state: this.state,
			botUsername: this.botUsername,
			sessionId: this.sessionId,
			lastSeq: this.lastSeq,
			connectedAt: this.connectedAt,
			lastHeartbeatAckAt: this.lastHeartbeatAckAt,
			lastError: this.lastError,
			reconnectCount: this.reconnectCount,
		};
	}

	private async scheduleWatchdog(delayMs: number): Promise<void> {
		await this.ctx.storage.setAlarm(Date.now() + delayMs);
	}

	private async openGatewaySocket(): Promise<void> {
		const token = this.env.DISCORD_BOT_TOKEN?.trim();
		if (!token) {
			this.state = "disconnected";
			this.lastError = "DISCORD_BOT_TOKEN secret is not set.";
			return;
		}
		if (this.ws) return;

		this.state = "connecting";
		this.lastError = null;

		const gatewayUrl = this.resumeGatewayUrl
			? toWorkersWebSocketUrl(this.resumeGatewayUrl)
			: DISCORD_GATEWAY_URL;

		try {
			// Cloudflare Workers open outbound WebSockets via fetch() + Upgrade header.
			const response = await fetch(gatewayUrl, {
				headers: { Upgrade: "websocket" },
			});
			const ws = response.webSocket;
			if (!ws) {
				throw new Error(
					`Gateway upgrade failed (HTTP ${response.status})`,
				);
			}
			ws.accept();
			this.ws = ws;
			this.heartbeatAcked = true;

			ws.addEventListener("message", (event) => {
				if (typeof event.data !== "string") return;
				this.handleGatewayMessage(event.data).catch((error) => {
					console.error("[discord-gateway] message error", error);
				});
			});

			ws.addEventListener("close", (event) => {
				console.warn(
					`[discord-gateway] closed (${event.code}): ${event.reason}`,
				);
				this.handleSocketClose(event.code, event.reason);
			});

			ws.addEventListener("error", (event) => {
				console.error("[discord-gateway] socket error", event);
				this.lastError = "WebSocket error";
			});
		} catch (error) {
			this.state = "disconnected";
			this.lastError =
				error instanceof Error ? error.message : String(error);
			console.error("[discord-gateway] connect failed", error);
			await this.scheduleWatchdog(RECONNECT_DELAY_MS);
		}
	}

	private async handleGatewayMessage(raw: string): Promise<void> {
		const payload = JSON.parse(raw) as GatewayPayload;
		if (typeof payload.s === "number") {
			this.lastSeq = payload.s;
			if (this.sessionId) this.store.updateSeq(payload.s);
		}

		switch (payload.op) {
			case GatewayOp.HELLO: {
				const { heartbeat_interval } = payload.d as {
					heartbeat_interval: number;
				};
				this.startHeartbeating(heartbeat_interval);
				if (this.sessionId && this.lastSeq !== null) {
					this.sendResume();
				} else {
					this.sendIdentify();
				}
				break;
			}
			case GatewayOp.HEARTBEAT: {
				this.sendHeartbeat();
				break;
			}
			case GatewayOp.HEARTBEAT_ACK: {
				this.heartbeatAcked = true;
				this.lastHeartbeatAckAt = new Date().toISOString();
				break;
			}
			case GatewayOp.RECONNECT: {
				console.log("[discord-gateway] server requested reconnect");
				this.cleanupSocket(4000, "reconnect requested");
				await this.scheduleWatchdog(RECONNECT_DELAY_MS);
				break;
			}
			case GatewayOp.INVALID_SESSION: {
				const resumable = Boolean(payload.d);
				console.warn(
					`[discord-gateway] invalid session (resumable=${resumable})`,
				);
				if (!resumable) this.clearSessionState();
				this.cleanupSocket(4000, "invalid session");
				await this.scheduleWatchdog(RECONNECT_DELAY_MS);
				break;
			}
			case GatewayOp.DISPATCH: {
				await this.handleDispatch(payload.t, payload.d);
				break;
			}
		}
	}

	private async handleDispatch(
		eventName: string | null,
		data: unknown,
	): Promise<void> {
		if (eventName === "READY") {
			const ready = data as {
				session_id: string;
				resume_gateway_url: string;
				user: { username: string };
			};
			this.state = "connected";
			this.connectedAt = new Date().toISOString();
			this.sessionId = ready.session_id;
			this.resumeGatewayUrl = ready.resume_gateway_url;
			this.botUsername = ready.user.username;
			this.store.saveSession({
				sessionId: ready.session_id,
				resumeGatewayUrl: ready.resume_gateway_url,
				seq: this.lastSeq,
				botUsername: ready.user.username,
			});
			console.log(
				`[discord-gateway] READY as ${ready.user.username} (session ${ready.session_id})`,
			);
			return;
		}

		if (eventName === "RESUMED") {
			this.state = "connected";
			this.connectedAt = new Date().toISOString();
			console.log("[discord-gateway] RESUMED session");
			return;
		}

		if (eventName === "MESSAGE_CREATE") {
			await this.handleMessageCreate(data as DiscordMessageCreate);
		}
	}

	private async handleMessageCreate(
		message: DiscordMessageCreate,
	): Promise<void> {
		if (message.author.bot) return;
		if (!isHelloMessage(message.content)) return;

		const displayName = resolveDisplayName(
			message.author,
			message.member?.nick,
		);
		const person = this.store.recordHello({
			userId: message.author.id,
			username: message.author.username,
			displayName,
			avatarUrl: discordAvatarUrl(message.author),
			channelId: message.channel_id,
			message: message.content.trim(),
		});

		const token = this.env.DISCORD_BOT_TOKEN?.trim();
		if (!token) return;

		const times = person.count === 1 ? "first time" : `${person.count} times`;
		const replyText =
			person.count === 1
				? `Hello, **${person.displayName}**! Welcome — that's your ${times} saying hello.`
				: `Hello again, **${person.displayName}**! You've said hello ${times}.`;

		try {
			await replyToMessage(
				token,
				message.channel_id,
				message.id,
				replyText,
			);
		} catch (error) {
			console.error("[discord-gateway] failed to reply", error);
		}
	}

	private startHeartbeating(intervalMs: number): void {
		this.stopHeartbeating();
		this.heartbeatAcked = true;
		// Send the first heartbeat promptly, then on Discord's interval.
		this.heartbeatTimer = setInterval(() => {
			if (!this.heartbeatAcked) {
				console.warn(
					"[discord-gateway] missed heartbeat ACK, reconnecting",
				);
				this.cleanupSocket(4000, "missed heartbeat ack");
				void this.scheduleWatchdog(RECONNECT_DELAY_MS);
				return;
			}
			this.heartbeatAcked = false;
			this.sendHeartbeat();
		}, intervalMs);
	}

	private stopHeartbeating(): void {
		if (this.heartbeatTimer !== null) {
			clearInterval(this.heartbeatTimer);
			this.heartbeatTimer = null;
		}
	}

	private sendHeartbeat(): void {
		this.sendJson({ op: GatewayOp.HEARTBEAT, d: this.lastSeq });
	}

	private sendIdentify(): void {
		this.sendJson({
			op: GatewayOp.IDENTIFY,
			d: {
				token: this.env.DISCORD_BOT_TOKEN,
				intents: GATEWAY_INTENTS,
				properties: {
					os: "cloudflare-workers",
					browser: "discord-cf-example",
					device: "discord-cf-example",
				},
			},
		});
	}

	private sendResume(): void {
		this.sendJson({
			op: GatewayOp.RESUME,
			d: {
				token: this.env.DISCORD_BOT_TOKEN,
				session_id: this.sessionId,
				seq: this.lastSeq,
			},
		});
	}

	private sendJson(payload: unknown): void {
		if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
		this.ws.send(JSON.stringify(payload));
	}

	private handleSocketClose(code: number, reason: string): void {
		this.stopHeartbeating();
		this.ws = null;
		this.state = "disconnected";
		this.reconnectCount++;

		if (NON_RESUMABLE_CLOSE_CODES.has(code)) {
			this.clearSessionState();
			this.lastError = `Discord closed gateway (${code}): ${reason || "check token and intents"}`;
			return;
		}
		this.lastError = reason
			? `Disconnected (${code}): ${reason}`
			: `Disconnected (${code})`;
		void this.scheduleWatchdog(RECONNECT_DELAY_MS);
	}

	private cleanupSocket(code: number, reason: string): void {
		this.stopHeartbeating();
		const ws = this.ws;
		this.ws = null;
		this.state = "disconnected";
		if (ws) {
			try {
				ws.close(code, reason);
			} catch {
				// Socket may already be closed.
			}
		}
	}

	private clearSessionState(): void {
		this.sessionId = null;
		this.resumeGatewayUrl = null;
		this.lastSeq = null;
		this.store.clearSession();
	}
}
