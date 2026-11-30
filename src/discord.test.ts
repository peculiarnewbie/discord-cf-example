import { describe, expect, test } from "bun:test";
import {
	discordAvatarUrl,
	isHelloMessage,
	resolveDisplayName,
	toWorkersWebSocketUrl,
} from "./discord";

describe("isHelloMessage", () => {
	test("matches hello and !hello variants", () => {
		expect(isHelloMessage("hello")).toBe(true);
		expect(isHelloMessage("Hello!")).toBe(true);
		expect(isHelloMessage("!hello")).toBe(true);
		expect(isHelloMessage("  !HELLO there  ")).toBe(true);
	});

	test("ignores unrelated messages", () => {
		expect(isHelloMessage("helloworld")).toBe(false);
		expect(isHelloMessage("say hello")).toBe(false);
		expect(isHelloMessage("hi")).toBe(false);
		expect(isHelloMessage("")).toBe(false);
	});
});

describe("discord helpers", () => {
	test("builds static and animated avatar URLs", () => {
		expect(
			discordAvatarUrl({ id: "123", username: "alice", avatar: "abc" }),
		).toBe("https://cdn.discordapp.com/avatars/123/abc.png?size=128");
		expect(
			discordAvatarUrl({ id: "123", username: "alice", avatar: "a_xyz" }),
		).toBe("https://cdn.discordapp.com/avatars/123/a_xyz.gif?size=128");
		expect(
			discordAvatarUrl({ id: "123", username: "alice", avatar: null }),
		).toBeNull();
	});

	test("resolves display name priority: nick > global_name > username", () => {
		const user = { id: "1", username: "alice", global_name: "Alice W." };
		expect(resolveDisplayName(user, "Ali")).toBe("Ali");
		expect(resolveDisplayName(user, null)).toBe("Alice W.");
		expect(resolveDisplayName({ id: "1", username: "alice" })).toBe("alice");
	});

	test("converts wss resume URL to https with v=10&encoding=json", () => {
		expect(toWorkersWebSocketUrl("wss://gateway-us-east1-b.discord.gg")).toBe(
			"https://gateway-us-east1-b.discord.gg/?v=10&encoding=json",
		);
	});
});
