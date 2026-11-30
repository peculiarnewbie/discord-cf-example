import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { HelloStore, type SqlExec } from "./store";

function createTestStore(): HelloStore {
	const db = new Database(":memory:");
	const sql: SqlExec = {
		exec(query: string, ...bindings: unknown[]) {
			const stmt = db.query(query);
			const rows = stmt.all(
				...(bindings as (string | number | null)[]),
			) as Record<string, unknown>[];
			return { toArray: () => rows };
		},
	};
	const store = new HelloStore(sql);
	store.init();
	return store;
}

describe("HelloStore", () => {
	test("records new callers and increments count on repeat hellos", () => {
		const store = createTestStore();

		const first = store.recordHello({
			userId: "100",
			username: "alice",
			displayName: "Alice",
			avatarUrl: null,
			channelId: "ch-1",
			message: "hello",
			now: "2026-11-30T10:00:00.000Z",
		});
		expect(first.count).toBe(1);
		expect(first.firstSaidAt).toBe("2026-11-30T10:00:00.000Z");

		const second = store.recordHello({
			userId: "100",
			username: "alice",
			displayName: "Alice (Updated)",
			avatarUrl: "https://cdn.discordapp.com/avatars/100/a.png",
			channelId: "ch-2",
			message: "!hello again",
			now: "2026-11-30T10:05:00.000Z",
		});
		expect(second.count).toBe(2);
		expect(second.displayName).toBe("Alice (Updated)");
		expect(second.firstSaidAt).toBe("2026-11-30T10:00:00.000Z");
		expect(second.lastSaidAt).toBe("2026-11-30T10:05:00.000Z");
		expect(second.lastMessage).toBe("!hello again");

		store.recordHello({
			userId: "200",
			username: "bob",
			displayName: "Bob",
			avatarUrl: null,
			channelId: "ch-1",
			message: "Hello!",
			now: "2026-11-30T10:10:00.000Z",
		});

		const list = store.listHellos();
		expect(list.map((p) => p.username)).toEqual(["bob", "alice"]);
	});

	test("persists, updates seq, and clears gateway session", () => {
		const store = createTestStore();
		expect(store.getSession()).toBeNull();

		store.saveSession({
			sessionId: "sess-1",
			resumeGatewayUrl: "wss://gateway-us.discord.gg",
			seq: 1,
			botUsername: "HelloBot",
		});
		store.updateSeq(42);

		expect(store.getSession()).toEqual({
			sessionId: "sess-1",
			resumeGatewayUrl: "wss://gateway-us.discord.gg",
			seq: 42,
			botUsername: "HelloBot",
		});

		store.clearSession();
		expect(store.getSession()).toBeNull();
	});
});
