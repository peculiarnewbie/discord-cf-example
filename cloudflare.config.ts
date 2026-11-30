import { bindings, defineConfig, exports, triggers } from "cf/config";

export default defineConfig({
	worker: {
		name: "discord-cf-example",
		compatibilityDate: "2026-01-01",
		entrypoint: "src/index.ts",
		observability: {
			enabled: true,
		},
		triggers: [
			// Watchdog: wakes the Durable Object if it was evicted or restarted.
			triggers.scheduled({
				schedule: "* * * * *",
			}),
		],
		env: {
			ALLOW_SIMULATE: bindings.text("false"),
			DISCORD_GATEWAY: bindings.durableObject({
				worker: "discord-cf-example",
				exportName: "DiscordGatewayDO",
			}),
		},
		exports: {
			DiscordGatewayDO: exports.durableObject({
				storage: "sqlite",
			}),
		},
	},
});
