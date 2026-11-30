export function renderPage(): string {
	return `<!doctype html>
<html lang="en">
<head>
	<meta charset="utf-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1" />
	<title>Discord Hello Bot</title>
	<style>
		:root {
			--bg: #0f1117;
			--surface: #171a23;
			--surface-2: #1f2430;
			--border: #2a3040;
			--text: #eef1f7;
			--muted: #9aa3b8;
			--accent: #5865f2;
			--accent-hover: #6c77f5;
			--green: #3ba55d;
			--yellow: #faa81a;
			--red: #ed4245;
		}
		* { box-sizing: border-box; }
		body {
			margin: 0;
			font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
			background: var(--bg);
			color: var(--text);
			line-height: 1.5;
		}
		.wrap {
			max-width: 880px;
			margin: 0 auto;
			padding: 32px 20px 64px;
		}
		header {
			display: flex;
			flex-wrap: wrap;
			align-items: center;
			justify-content: space-between;
			gap: 16px;
			margin-bottom: 24px;
		}
		h1 {
			margin: 0;
			font-size: 24px;
			letter-spacing: -0.02em;
		}
		.subtitle {
			margin: 4px 0 0;
			color: var(--muted);
			font-size: 14px;
		}
		.status-bar {
			display: flex;
			align-items: center;
			gap: 10px;
			background: var(--surface);
			border: 1px solid var(--border);
			border-radius: 10px;
			padding: 8px 12px;
			font-size: 13px;
		}
		.dot {
			width: 9px;
			height: 9px;
			border-radius: 50%;
			background: var(--red);
			flex-shrink: 0;
		}
		.dot.connected { background: var(--green); box-shadow: 0 0 8px rgba(59, 165, 93, 0.6); }
		.dot.connecting { background: var(--yellow); }
		button {
			background: var(--surface-2);
			color: var(--text);
			border: 1px solid var(--border);
			border-radius: 7px;
			padding: 6px 11px;
			font-size: 12px;
			font-weight: 500;
			cursor: pointer;
		}
		button:hover { border-color: var(--accent); }
		button.primary {
			background: var(--accent);
			border-color: var(--accent);
			color: #fff;
		}
		button.primary:hover { background: var(--accent-hover); }
		.error-banner {
			display: none;
			background: rgba(237, 66, 69, 0.12);
			border: 1px solid rgba(237, 66, 69, 0.35);
			color: #ffb3b4;
			border-radius: 10px;
			padding: 10px 14px;
			font-size: 13px;
			margin-bottom: 20px;
		}
		.stats {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
			gap: 12px;
			margin-bottom: 20px;
		}
		.stat {
			background: var(--surface);
			border: 1px solid var(--border);
			border-radius: 12px;
			padding: 16px 18px;
		}
		.stat-label {
			font-size: 12px;
			text-transform: uppercase;
			letter-spacing: 0.05em;
			color: var(--muted);
		}
		.stat-value {
			font-size: 28px;
			font-weight: 700;
			margin-top: 4px;
		}
		.simulate {
			display: none;
			gap: 8px;
			flex-wrap: wrap;
			align-items: center;
			background: var(--surface);
			border: 1px dashed var(--border);
			border-radius: 12px;
			padding: 12px 14px;
			margin-bottom: 20px;
		}
		.simulate input {
			background: var(--surface-2);
			color: var(--text);
			border: 1px solid var(--border);
			border-radius: 7px;
			padding: 6px 10px;
			font-size: 13px;
		}
		.card {
			background: var(--surface);
			border: 1px solid var(--border);
			border-radius: 12px;
			overflow: hidden;
		}
		table {
			width: 100%;
			border-collapse: collapse;
			font-size: 14px;
		}
		th {
			text-align: left;
			font-size: 12px;
			font-weight: 600;
			text-transform: uppercase;
			letter-spacing: 0.04em;
			color: var(--muted);
			padding: 12px 16px;
			border-bottom: 1px solid var(--border);
			background: var(--surface-2);
		}
		td {
			padding: 12px 16px;
			border-bottom: 1px solid var(--border);
			vertical-align: middle;
		}
		tr:last-child td { border-bottom: none; }
		.person {
			display: flex;
			align-items: center;
			gap: 10px;
		}
		.avatar {
			width: 32px;
			height: 32px;
			border-radius: 50%;
			background: var(--accent);
			color: #fff;
			font-weight: 700;
			font-size: 13px;
			display: grid;
			place-items: center;
			object-fit: cover;
			flex-shrink: 0;
		}
		.handle {
			color: var(--muted);
			font-size: 12px;
		}
		.badge {
			display: inline-block;
			background: rgba(88, 101, 242, 0.18);
			color: #b7bfff;
			border: 1px solid rgba(88, 101, 242, 0.35);
			border-radius: 999px;
			padding: 2px 10px;
			font-weight: 600;
			font-size: 12px;
		}
		.msg {
			color: var(--muted);
			max-width: 260px;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		.empty {
			padding: 40px 20px;
			text-align: center;
			color: var(--muted);
		}
		code {
			background: var(--surface-2);
			padding: 2px 6px;
			border-radius: 5px;
			font-size: 12px;
		}
	</style>
</head>
<body>
	<div class="wrap">
		<header>
			<div>
				<h1>Discord Hello Bot</h1>
				<p class="subtitle">Real-time Discord Gateway running inside a Cloudflare Durable Object. Type <code>hello</code> or <code>!hello</code> in any channel the bot can read.</p>
			</div>
			<div class="status-bar">
				<span id="statusDot" class="dot"></span>
				<span id="statusText">Loading…</span>
				<button id="reconnectBtn" type="button">Reconnect</button>
			</div>
		</header>

		<div id="errorBanner" class="error-banner"></div>

		<section class="stats">
			<div class="stat">
				<div class="stat-label">People</div>
				<div id="totalPeople" class="stat-value">0</div>
			</div>
			<div class="stat">
				<div class="stat-label">Total Hellos</div>
				<div id="totalHellos" class="stat-value">0</div>
			</div>
			<div class="stat">
				<div class="stat-label">Last Heartbeat</div>
				<div id="lastHeartbeat" class="stat-value" style="font-size: 16px; margin-top: 10px;">—</div>
			</div>
		</section>

		<form id="simulateForm" class="simulate">
			<span style="font-size: 12px; color: var(--muted);">Local dev:</span>
			<input id="simUser" placeholder="username (e.g. alice)" value="alice" required />
			<input id="simMsg" placeholder="message" value="hello!" required />
			<button class="primary" type="submit">Simulate hello</button>
		</form>

		<div class="card">
			<div id="emptyState" class="empty">Nobody has said <code>hello</code> yet.</div>
			<table id="peopleTable" style="display: none;">
				<thead>
					<tr>
						<th>Person</th>
						<th>Hellos</th>
						<th>Last Message</th>
						<th>Last Seen</th>
					</tr>
				</thead>
				<tbody id="peopleBody"></tbody>
			</table>
		</div>
	</div>

	<script>
		const $ = (id) => document.getElementById(id);

		function escapeHtml(value) {
			return String(value)
				.replaceAll("&", "&amp;")
				.replaceAll("<", "&lt;")
				.replaceAll(">", "&gt;")
				.replaceAll('"', "&quot;");
		}

		function formatTime(iso) {
			if (!iso) return "—";
			const date = new Date(iso);
			if (Number.isNaN(date.getTime())) return iso;
			return date.toLocaleString();
		}

		function renderSnapshot(data) {
			const { status, totalPeople, totalHellos, people, allowSimulate } = data;
			const dot = $("statusDot");
			dot.className = "dot " + status.state;
			const label = status.botUsername
				? status.state + " · @" + status.botUsername
				: status.state;
			$("statusText").textContent = label;

			const banner = $("errorBanner");
			if (status.lastError) {
				banner.style.display = "block";
				banner.textContent = status.lastError;
			} else {
				banner.style.display = "none";
			}

			$("totalPeople").textContent = String(totalPeople);
			$("totalHellos").textContent = String(totalHellos);
			$("lastHeartbeat").textContent = formatTime(status.lastHeartbeatAckAt);
			$("simulateForm").style.display = allowSimulate ? "flex" : "none";

			if (people.length === 0) {
				$("emptyState").style.display = "block";
				$("peopleTable").style.display = "none";
				return;
			}
			$("emptyState").style.display = "none";
			$("peopleTable").style.display = "table";
			$("peopleBody").innerHTML = people.map((p) => {
				const initial = escapeHtml((p.displayName || p.username || "?").slice(0, 1).toUpperCase());
				const avatar = p.avatarUrl
					? '<img class="avatar" src="' + escapeHtml(p.avatarUrl) + '" alt="" />'
					: '<div class="avatar">' + initial + '</div>';
				return (
					"<tr>" +
						'<td><div class="person">' + avatar +
							'<div><div>' + escapeHtml(p.displayName) + '</div>' +
							'<div class="handle">@' + escapeHtml(p.username) + '</div></div>' +
						"</div></td>" +
						'<td><span class="badge">' + p.count + "</span></td>" +
						'<td class="msg" title="' + escapeHtml(p.lastMessage) + '">' + escapeHtml(p.lastMessage) + "</td>" +
						"<td>" + escapeHtml(formatTime(p.lastSaidAt)) + "</td>" +
					"</tr>"
				);
			}).join("");
		}

		async function refresh() {
			try {
				const res = await fetch("/api/hellos");
				if (!res.ok) return;
				renderSnapshot(await res.json());
			} catch (err) {
				console.error("refresh failed", err);
			}
		}

		$("reconnectBtn").addEventListener("click", async () => {
			$("reconnectBtn").disabled = true;
			try {
				await fetch("/api/reconnect", { method: "POST" });
				await refresh();
			} finally {
				$("reconnectBtn").disabled = false;
			}
		});

		$("simulateForm").addEventListener("submit", async (event) => {
			event.preventDefault();
			const username = $("simUser").value.trim();
			const message = $("simMsg").value.trim();
			if (!username) return;
			await fetch("/api/simulate", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ username, message }),
			});
			await refresh();
		});

		refresh();
		setInterval(refresh, 3000);
	</script>
</body>
</html>`;
}
