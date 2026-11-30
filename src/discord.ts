import type { DiscordUser } from "./types";

export const DISCORD_API_BASE = "https://discord.com/api/v10";
export const DISCORD_GATEWAY_URL =
	"https://gateway.discord.gg/?v=10&encoding=json";

/** Discord Gateway opcodes. */
export const GatewayOp = {
	DISPATCH: 0,
	HEARTBEAT: 1,
	IDENTIFY: 2,
	RESUME: 6,
	RECONNECT: 7,
	INVALID_SESSION: 9,
	HELLO: 10,
	HEARTBEAT_ACK: 11,
} as const;

/**
 * GUILDS (1 << 0) | GUILD_MESSAGES (1 << 9) | MESSAGE_CONTENT (1 << 15).
 * Remember to enable "Message Content Intent" in the Discord Developer Portal.
 */
export const GATEWAY_INTENTS = (1 << 0) | (1 << 9) | (1 << 15);

/** Close codes where Discord says the session cannot be resumed. */
export const NON_RESUMABLE_CLOSE_CODES = new Set([
	4004, // Authentication failed
	4010, // Invalid shard
	4011, // Sharding required
	4012, // Invalid API version
	4013, // Invalid intents
	4014, // Disallowed intents
]);

/**
 * Matches messages calling hello: "hello", "!hello", "hello!", "hello world", etc.
 */
export function isHelloMessage(content: string): boolean {
	return /^!?hello\b/i.test(content.trim());
}

/** Builds a CDN avatar URL (or null if the user uses a default avatar). */
export function discordAvatarUrl(user: DiscordUser): string | null {
	if (!user.avatar) return null;
	const ext = user.avatar.startsWith("a_") ? "gif" : "png";
	return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=128`;
}

/** Picks the friendliest display name available on a Discord message. */
export function resolveDisplayName(
	user: DiscordUser,
	nick?: string | null,
): string {
	return nick || user.global_name || user.username;
}

/** Converts wss:// resume_gateway_url from Discord into https:// for Workers fetch(). */
export function toWorkersWebSocketUrl(rawUrl: string): string {
	const url = new URL(rawUrl.replace(/^wss:/i, "https:").replace(/^ws:/i, "http:"));
	url.searchParams.set("v", "10");
	url.searchParams.set("encoding", "json");
	return url.toString();
}

/** Replies to a Discord message via the REST API without pinging anyone. */
export async function replyToMessage(
	token: string,
	channelId: string,
	messageId: string,
	content: string,
	fetcher: typeof fetch = fetch,
): Promise<void> {
	const response = await fetcher(
		`${DISCORD_API_BASE}/channels/${channelId}/messages`,
		{
			method: "POST",
			headers: {
				Authorization: `Bot ${token}`,
				"Content-Type": "application/json",
				"User-Agent": "DiscordBot (https://github.com/peculiarnewbie/discord-cf-example, 0.1.0)",
			},
			body: JSON.stringify({
				content,
				allowed_mentions: { parse: [] },
				message_reference: {
					message_id: messageId,
					fail_if_not_exists: false,
				},
			}),
		},
	);
	if (!response.ok) {
		const text = await response.text().catch(() => "");
		throw new Error(
			`Discord reply failed (${response.status}): ${text.slice(0, 200)}`,
		);
	}
}
