import type { HelloPerson } from "./types";

export interface StoredSession {
	sessionId: string;
	resumeGatewayUrl: string;
	seq: number | null;
	botUsername: string | null;
}

export interface RecordHelloInput {
	userId: string;
	username: string;
	displayName: string;
	avatarUrl: string | null;
	channelId: string | null;
	message: string;
	now?: string;
}

/** Minimal SQL interface matching Cloudflare Durable Object `ctx.storage.sql`. */
export interface SqlExec {
	exec(
		query: string,
		...bindings: unknown[]
	): { toArray(): Record<string, unknown>[] };
}

export class HelloStore {
	constructor(private readonly sql: SqlExec) {}

	init(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS hellos (
				user_id TEXT PRIMARY KEY,
				username TEXT NOT NULL,
				display_name TEXT NOT NULL,
				avatar_url TEXT,
				count INTEGER NOT NULL DEFAULT 1,
				first_said_at TEXT NOT NULL,
				last_said_at TEXT NOT NULL,
				last_channel_id TEXT,
				last_message TEXT NOT NULL
			)
		`);
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS gateway_session (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				session_id TEXT NOT NULL,
				resume_gateway_url TEXT NOT NULL,
				seq INTEGER,
				bot_username TEXT
			)
		`);
	}

	recordHello(input: RecordHelloInput): HelloPerson {
		const now = input.now ?? new Date().toISOString();
		this.sql.exec(
			`
			INSERT INTO hellos (
				user_id, username, display_name, avatar_url,
				count, first_said_at, last_said_at, last_channel_id, last_message
			) VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
			ON CONFLICT(user_id) DO UPDATE SET
				username = excluded.username,
				display_name = excluded.display_name,
				avatar_url = excluded.avatar_url,
				count = hellos.count + 1,
				last_said_at = excluded.last_said_at,
				last_channel_id = excluded.last_channel_id,
				last_message = excluded.last_message
			`,
			input.userId,
			input.username,
			input.displayName,
			input.avatarUrl,
			now,
			now,
			input.channelId,
			input.message,
		);
		const rows = this.sql
			.exec(`SELECT * FROM hellos WHERE user_id = ?`, input.userId)
			.toArray() as HelloRow[];
		return rowToPerson(rows[0]);
	}

	listHellos(): HelloPerson[] {
		const rows = this.sql
			.exec(
				`SELECT * FROM hellos ORDER BY last_said_at DESC, count DESC`,
			)
			.toArray() as HelloRow[];
		return rows.map(rowToPerson);
	}

	getSession(): StoredSession | null {
		const rows = this.sql
			.exec(`SELECT * FROM gateway_session WHERE id = 1`)
			.toArray() as SessionRow[];
		const row = rows[0];
		if (!row) return null;
		return {
			sessionId: row.session_id,
			resumeGatewayUrl: row.resume_gateway_url,
			seq: row.seq,
			botUsername: row.bot_username,
		};
	}

	saveSession(session: StoredSession): void {
		this.sql.exec(
			`
			INSERT INTO gateway_session (id, session_id, resume_gateway_url, seq, bot_username)
			VALUES (1, ?, ?, ?, ?)
			ON CONFLICT(id) DO UPDATE SET
				session_id = excluded.session_id,
				resume_gateway_url = excluded.resume_gateway_url,
				seq = excluded.seq,
				bot_username = excluded.bot_username
			`,
			session.sessionId,
			session.resumeGatewayUrl,
			session.seq,
			session.botUsername,
		);
	}

	updateSeq(seq: number): void {
		this.sql.exec(`UPDATE gateway_session SET seq = ? WHERE id = 1`, seq);
	}

	clearSession(): void {
		this.sql.exec(`DELETE FROM gateway_session WHERE id = 1`);
	}
}

interface HelloRow extends Record<string, unknown> {
	user_id: string;
	username: string;
	display_name: string;
	avatar_url: string | null;
	count: number;
	first_said_at: string;
	last_said_at: string;
	last_channel_id: string | null;
	last_message: string;
}

interface SessionRow extends Record<string, unknown> {
	session_id: string;
	resume_gateway_url: string;
	seq: number | null;
	bot_username: string | null;
}

function rowToPerson(row: HelloRow): HelloPerson {
	return {
		userId: row.user_id,
		username: row.username,
		displayName: row.display_name,
		avatarUrl: row.avatar_url,
		count: Number(row.count),
		firstSaidAt: row.first_said_at,
		lastSaidAt: row.last_said_at,
		lastChannelId: row.last_channel_id,
		lastMessage: row.last_message,
	};
}
