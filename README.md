# HUD — TabletRx Labs Command Center (Milestone 4)

A Tony Stark / JARVIS-inspired full-screen engineering command center built for **Jeffrey Goldner** (`@ilovepeersupport-coder`), founder of **TabletRx Labs** and creator of **Tabwyn** (behavioral health EHR). Designed for 1920×1080+ wall monitors and TVs, with a scrollable layout on smaller screens.

The Full and TV layouts show the selected repository alongside up to five neighbors in the constellation. Select a node to inspect it, toggle **3D preview** to load WebGL in the tile, or expand the full **3D Map**. The globe artwork (`public/orbit.webp`) uses public-domain Natural Earth coastlines via `world-atlas`; its geographic paths are decorative, not server locations.

## Stack

- **Next.js 15 (App Router)** + **React 19** + **TypeScript**
- **Tailwind CSS v4** (holographic cyan/blue dark UI, subtle CRT scanlines & grain, `prefers-reduced-motion` support)
- **React Three Fiber** (`three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` Bloom)
- Self-hosted fonts via `next/font/local` + `@fontsource-variable/*` (no Google Fonts network dependency at build time)
- **Upstash Redis** (`@upstash/redis`) via Vercel Marketplace **hud-redis** (`KV_REST_API_URL` / `KV_REST_API_TOKEN`) for durable command logs, missions, alerts, history, and timeline — with in-memory fallback for local dev
- Target deployment: **Vercel**

## Milestone Capabilities

### Milestone 1–3
- Boot sequence, live GitHub telemetry, 3D project map, HMAC password auth
- Vercel / Cloudflare deploy panels + Tabwyn uptime probes
- J.A.R.V.I.S. voice + text command bar, webhook/callback, activity log, local commands

### Milestone 4
- **Fuzzy NL intents** — wake/filler strip, synonyms, Levenshtein + token overlap, confidence threshold, **Did you mean…?** chip; optional always-listening **Hey Jarvis** wake mode (off by default)
- **Red alert system** — CI failures, Vercel production ERROR, Cloudflare issues, uptime DOWN; pulsing frame, alerts drawer, spoken alert/recovery (deduped), acknowledge
- **Brief me** — `GET /api/briefing` holographic card + spoken summary; time-of-day greeting on boot
- **Unified activity timeline** — commits, PRs, issues, deploys, uptime, JARVIS, alerts with filters
- **JARVIS missions** — callback fields `missionTitle`, `missionStatus`, `link`, `progress`; progress bars in Missions panel
- **Bot crew** — 18 Grok Bot assistants (`src/lib/bots.ts`); address via voice/text (`ask X Bot to…`); webhook fields `targetBot` + `botMessage`; Bots panel with status dots + compose; callback `bot` attribution; spoken `X Bot says: …`
- **⌘/Ctrl+K** command palette + **?** shortcuts help
- **TV / kiosk mode** — auto-rotate views, Screen Wake Lock, fullscreen, larger type, idle cursor hide
- **Repo insights** — 12-week heatmap, languages, PR age, contributors; 3D nodes pulse on activity / turn red on CI fail
- **History charts** — uptime latency + deploy health (Redis or memory), throttled writes
- **Store: Redis / Store: Memory** indicator in the dashboard status strip
- **Sci-fi SFX** — Web Audio API oscillators/noise (no audio files); click/hover/open/close/confirm/listen/success/error/boot/klaxon; header SFX toggle + volume + **M** mute; respects `prefers-reduced-motion`

## Local Setup

```bash
npm install
cp .env.example .env.local
# Fill HUD_PASSWORD + AUTH_SECRET (and optional provider / JARVIS / Redis secrets)
npm run dev
```

Open `http://localhost:3000`, enter your `HUD_PASSWORD`, and launch HUD.

## Environment Variables

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `HUD_PASSWORD` | Yes | Server-only | Passphrase checked on `/login` using constant-time SHA-256 comparison. |
| `AUTH_SECRET` | Yes | Server-only | Random secret (minimum 16 chars; use `openssl rand -hex 32`) for HMAC-SHA256 session cookie signing. |
| `GITHUB_TOKEN` | No | Server-only | GitHub PAT (`repo`, `read:user`) for private + public repos. |
| `HUD_GITHUB_USERNAME` | No | Server-only | Optional override for the public fallback username. |
| `VERCEL_TOKEN` | No | Server-only | Vercel API token scoped to Krypto Thug Solutions team. |
| `VERCEL_TEAM_ID` | No | Server-only | Optional team override. |
| `CF_API_TOKEN` | No | Server-only | Cloudflare read-only token. |
| `CF_ACCOUNT_ID` | No | Server-only | Optional Cloudflare account id. |
| `UPTIME_TARGETS` | No | Server-only | Comma-separated `name\|url` probe list. |
| `JARVIS_WEBHOOK_URL` | No* | Server-only | HTTPS endpoint that receives JARVIS / bot-routed commands. |
| `JARVIS_WEBHOOK_SECRET` | No* | Server-only | Bearer secret for webhook + `/api/jarvis/callback`. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | No | Server-only | Vercel Marketplace Upstash Redis (**hud-redis**). Also accepts `UPSTASH_REDIS_REST_*`. Never expose to the client. |
| `KV_REST_API_READ_ONLY_TOKEN` / `KV_URL` / `REDIS_URL` | No | Server-only | Added by Marketplace; HUD uses the REST URL/token pair above. |

\*Local-only commands work without the webhook. Durable store falls back to memory when Redis env is missing (local dev).

## Durable store (Redis)

When `KV_REST_API_URL` + `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) are set, HUD persists via `@upstash/redis`:

- JARVIS command / activity log (index capped ~500, TTL ~30 days)
- Missions + bot-attributed replies
- Alert state + alert history
- Uptime / Vercel health history (writes throttled: on change or ≥ ~3 minutes)
- Timeline events (append-only / throttled rewrite)

The dashboard's **Store** readout shows **Redis** or **Memory**.

## JARVIS Webhook Contract

**HUD → your agent** (`POST JARVIS_WEBHOOK_URL`):

```json
{
  "commandId": "uuid",
  "command": "ask X Bot to draft a launch tweet",
  "source": "voice",
  "timestamp": "2026-12-12T04:00:00.000Z",
  "origin": "hud",
  "targetBot": "X Bot",
  "botMessage": "draft a launch tweet"
}
```

`targetBot` / `botMessage` are omitted when the command is not addressed to a crew bot (HUD Bot / general JARVIS handles it).

Header: `Authorization: Bearer <JARVIS_WEBHOOK_SECRET>`

**Your agent → HUD** (`POST /api/jarvis/callback`):

```json
{
  "commandId": "uuid",
  "status": "answered",
  "message": "Draft ready for review.",
  "bot": "X Bot",
  "missionTitle": "Launch tweet",
  "missionStatus": "done",
  "progress": 100,
  "link": "https://…"
}
```

`status`: `received` | `answered` | `handed_off` | `error`  
`missionStatus` (optional): `queued` | `working` | `done` | `failed`  
`bot` (optional): canonical crew name for attribution / spoken “X Bot says: …”

This route is excluded from login middleware and uses the webhook bearer secret instead. All other `/api/*` routes require the HUD session cookie. **No GitHub write actions** from the HUD.

## Auth-gated API surface (M4)

- `GET /api/alerts` · `POST /api/alerts` (acknowledge)
- `GET /api/briefing`
- `GET /api/timeline`
- `GET /api/history`
- `GET /api/bots`
- `GET /api/github/repos/:owner/:repo/insights`
- Existing GitHub / deployments / JARVIS command routes

## Verification Scripts

```bash
npm run typecheck
npm run lint
npm run build
```

## Deploying to Vercel

1. Import the private `jeffrey-goldner/hud` repository.
2. Set `HUD_PASSWORD`, `AUTH_SECRET`, preferably `GITHUB_TOKEN`.
3. Connect Marketplace Upstash Redis (**hud-redis**) — Production + Preview env vars are injected automatically.
4. Optional: Vercel / Cloudflare / uptime / JARVIS webhook secrets.
5. Deploy from `main`.
