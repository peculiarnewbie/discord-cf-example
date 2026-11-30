# discord-cf-example

Minimal example of a **real-time Discord bot running entirely on Cloudflare Workers + Durable Objects**, configured with `cloudflare.config.ts` and the `cf` CLI, with a companion webpage.

When anyone types `hello` (or `!hello`) in a Discord channel the bot can see:
1. The `DiscordGatewayDO` Durable Object receives the `MESSAGE_CREATE` event in real time over an outbound Discord Gateway WebSocket.
2. It records the user in its SQLite storage (`hellos` table) and replies in Discord.
3. The companion webpage at `/` displays everyone who has called hello, their count, last message, and live Gateway connection status.

## Architecture

- **Cloudflare config** (`cloudflare.config.ts`): Defines the Worker, SQLite-backed `DiscordGatewayDO` Durable Object (`exports.durableObject({ storage: "sqlite" })`), bindings, and 1-minute watchdog cron (`triggers.scheduled`).
- **`DiscordGatewayDO`** (`src/gateway-do.ts`): Singleton Durable Object (`idFromName("main")`) that:
  - Opens an outbound WebSocket to `wss://gateway.discord.gg/?v=10&encoding=json`.
  - Runs the Discord Gateway v10 loop (`HELLO` → heartbeats + ACK checks → `IDENTIFY` / `RESUME` → `MESSAGE_CREATE`).
  - Arms a 30-second Durable Object alarm watchdog (backed up by the 1-minute cron trigger) to keep itself awake and reconnect after deploys or evictions.
  - Stores callers and Gateway resume state in Durable Object SQLite (`src/store.ts`).
- **Worker + Companion Webpage** (`src/index.ts`, `src/page.ts`):
  - `GET /` — live dashboard listing everyone who said hello (auto-refreshes every 3s).
  - `GET /api/hellos` — JSON snapshot of Gateway status and callers.
  - `POST /api/reconnect` — forces a fresh Gateway connection.
  - `POST /api/simulate` — local dev helper (only enabled when `ALLOW_SIMULATE=true`).

## Setup

### 1. Discord Developer Portal
1. Create an application at [discord.com/developers/applications](https://discord.com/developers/applications).
2. Under **Bot**, enable **Message Content Intent** and copy your **Bot Token**.
3. Invite the bot to your server with **View Channels**, **Read Message History**, and **Send Messages** permissions (`permissions=68608`):
   ```
   https://discord.com/oauth2/authorize?client_id=YOUR_APP_ID&scope=bot&permissions=68608
   ```

### 2. Local development
```bash
bun install
cp .dev.vars.example .dev.vars
# Put your DISCORD_BOT_TOKEN in .dev.vars (or leave it blank to try the local "Simulate hello" form)
bun run dev
```
Open `http://localhost:8787` to view the companion webpage.

> Note: `cf` loads `cloudflare.config.ts` using Node.js (`>=22.18`). Plain `bun run dev` / `bun run deploy` works because Bun respects `cf`'s `#!/usr/bin/env node` shebang (don't pass `--bun`).

### 3. Deploy to Cloudflare
```bash
bunx cf workers secrets put DISCORD_BOT_TOKEN
bun run deploy
```

## Scripts
```bash
bun run dev              # cf dev
bun run build            # cf build
bun run deploy:dry-run   # cf deploy --dry-run
bun run deploy           # cf deploy
bun run types            # cf workers types
bun run check            # tsc --noEmit
bun test                 # bun test
```
