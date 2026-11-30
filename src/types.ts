import type { DiscordGatewayDO } from "./gateway-do";

export interface Env {
	DISCORD_GATEWAY: DurableObjectNamespace<DiscordGatewayDO>;
	DISCORD_BOT_TOKEN?: string;
	ALLOW_SIMULATE?: string;
}

export interface HelloPerson {
	userId: string;
	username: string;
	displayName: string;
	avatarUrl: string | null;
	count: number;
	firstSaidAt: string;
	lastSaidAt: string;
	lastChannelId: string | null;
	lastMessage: string;
}

export type ConnectionState = "disconnected" | "connecting" | "connected";

export interface GatewayStatus {
	state: ConnectionState;
	botUsername: string | null;
	sessionId: string | null;
	lastSeq: number | null;
	connectedAt: string | null;
	lastHeartbeatAckAt: string | null;
	lastError: string | null;
	reconnectCount: number;
}

export interface HelloSnapshot {
	status: GatewayStatus;
	totalPeople: number;
	totalHellos: number;
	people: HelloPerson[];
	allowSimulate: boolean;
}

export interface DiscordUser {
	id: string;
	username: string;
	global_name?: string | null;
	avatar?: string | null;
	bot?: boolean;
}

export interface DiscordMessageCreate {
	id: string;
	channel_id: string;
	guild_id?: string;
	content: string;
	author: DiscordUser;
	member?: {
		nick?: string | null;
	};
}

export interface GatewayPayload {
	op: number;
	d: unknown;
	s: number | null;
	t: string | null;
}
