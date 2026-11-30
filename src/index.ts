import { DiscordGatewayDO } from "./gateway-do";
import { renderPage } from "./page";
import type { Env } from "./types";

export { DiscordGatewayDO };

const gatewayStub = (env: Env) =>
	env.DISCORD_GATEWAY.get(env.DISCORD_GATEWAY.idFromName("main"));

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body, null, 2), {
		status,
		headers: { "Content-Type": "application/json; charset=utf-8" },
	});

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const url = new URL(request.url);
		const stub = gatewayStub(env);

		// Keep the Durable Object connected whenever anyone visits the site or API.
		ctx.waitUntil(stub.ensureConnected());

		if (url.pathname === "/" && request.method === "GET") {
			return new Response(renderPage(), {
				headers: { "Content-Type": "text/html; charset=utf-8" },
			});
		}

		if (url.pathname === "/api/hellos" && request.method === "GET") {
			return json(await stub.getSnapshot());
		}

		if (url.pathname === "/api/reconnect" && request.method === "POST") {
			return json(await stub.reconnect());
		}

		if (url.pathname === "/api/simulate" && request.method === "POST") {
			if (env.ALLOW_SIMULATE !== "true") {
				return json({ error: "Simulation is disabled" }, 403);
			}
			const body = (await request.json().catch(() => ({}))) as {
				userId?: string;
				username?: string;
				displayName?: string;
				message?: string;
			};
			const username = body.username?.trim() || "demo";
			const person = await stub.simulateHello({
				userId: body.userId?.trim() || `sim:${username.toLowerCase()}`,
				username,
				displayName: body.displayName?.trim() || username,
				avatarUrl: null,
				channelId: "simulated",
				message: body.message?.trim() || "hello!",
			});
			return json(person, 201);
		}

		return json({ error: "Not found" }, 404);
	},

	// 1-minute cron watchdog: restarts the Durable Object if Cloudflare evicted it.
	async scheduled(_controller, env, ctx): Promise<void> {
		ctx.waitUntil(gatewayStub(env).ensureConnected());
	},
} satisfies ExportedHandler<Env>;
