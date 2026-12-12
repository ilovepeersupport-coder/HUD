# HUD — TabletRx Labs Command Center (Milestone 3)

A Tony Stark / JARVIS-inspired full-screen engineering command center built for **Jeffrey Goldner** (`@ilovepeersupport-coder`), founder of **TabletRx Labs** and creator of **Tabwyn** (behavioral health EHR). Designed for 1920×1080+ wall monitors and TVs.

## Stack

- **Next.js 15 (App Router)** + **React 19** + **TypeScript**
- **Tailwind CSS v4** (holographic cyan/blue dark UI, subtle CRT scanlines & grain, `prefers-reduced-motion` support)
- **React Three Fiber** (`three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` Bloom)
- Self-hosted fonts via `next/font/local` + `@fontsource-variable/*` (no Google Fonts network dependency at build time)
- Optional **Upstash Redis** (`@upstash/redis`) for durable JARVIS command logs across serverless instances
- Target deployment: **Vercel**

## Milestone Capabilities

### Milestone 1
- Skippable HUD boot sequence (~2.6s), live server-side GitHub telemetry (repos, file tree, commits, PRs, issues, CI), interactive 3D project map, HMAC-signed password auth (`HUD_PASSWORD` + `AUTH_SECRET`).

### Milestone 2
- Live Vercel / Cloudflare deploy panels + Tabwyn HTTP uptime probes, top-bar health chips, clean `TOKEN NOT CONFIGURED` states when secrets are missing.

### Milestone 3
- **J.A.R.V.I.S. Command Bar**: text input + VOICE push-to-talk (Web Speech API / `webkitSpeechRecognition`), live interim transcript, glowing listening orb + waveform, Space hold-to-talk when the input is unfocused, graceful unsupported-browser fallback.
- Optional spoken replies via `speechSynthesis` with mute toggle (voice replies enabled by default).
- Auth-gated `POST /api/jarvis/command` creates a `commandId`, stores the command, and forwards `{commandId, command, source, timestamp, origin:"hud"}` to `JARVIS_WEBHOOK_URL` with `Authorization: Bearer JARVIS_WEBHOOK_SECRET`.
- Public (non-login) `POST /api/jarvis/callback` accepts status updates only when the bearer secret matches (constant-time compare).
- Activity log overlay with timeline (`SENT → RECEIVED → ANSWERED / HANDED OFF / ERROR`), polling every 3s while pending else 30s.
- Instant local commands (no webhook): `show 3D map`, `show dashboard`, `sync`, `lock`, `open <repo>`.
- Storage: Upstash Redis when `KV_REST_API_*` or `UPSTASH_REDIS_REST_*` is set; otherwise in-memory with an `EPHEMERAL LOG` badge.

## Local Setup

```bash
npm install
cp .env.example .env.local
# Fill HUD_PASSWORD + AUTH_SECRET (and optional provider / JARVIS secrets)
npm run dev
```

Open `http://localhost:3000`, enter your `HUD_PASSWORD`, and launch HUD.

## Environment Variables

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `HUD_PASSWORD` | Yes | Server-only | Passphrase checked on `/login` using constant-time SHA-256 comparison. |
| `AUTH_SECRET` | Yes | Server-only | Random secret (minimum 16 chars; use `openssl rand -hex 32`) for HMAC-SHA256 session cookie signing. |
| `GITHUB_TOKEN` | No | Server-only | GitHub PAT (`repo`, `read:user`) for private + public repos (5,000 req/hr). When omitted, falls back to public repos of `ilovepeersupport-coder` (60 req/hr). |
| `HUD_GITHUB_USERNAME` | No | Server-only | Optional override for the public fallback username. |
| `VERCEL_TOKEN` | No | Server-only | Vercel API token **scoped to the Krypto Thug Solutions team** (`team_Rpq9GnryJzNSumR19JDInMij`, slug `krypto-thug-solutions`). |
| `VERCEL_TEAM_ID` | No | Server-only | Optional team override (defaults to `team_Rpq9GnryJzNSumR19JDInMij`). |
| `CF_API_TOKEN` | No | Server-only | Cloudflare API token with **read-only** scopes: `Zone:Read`, `Workers Scripts:Read`, `Account:Cloudflare Pages:Read` (Pages:Read), `Account Settings:Read`. |
| `CF_ACCOUNT_ID` | No | Server-only | Optional Cloudflare account id (auto-discovered when omitted). |
| `UPTIME_TARGETS` | No | Server-only | Comma-separated `name\|url` probe list. Defaults to `Tabwyn Site\|https://tabwyn.com,Tabwyn EHR\|https://app.tabwyn.com`. |
| `JARVIS_WEBHOOK_URL` | No* | Server-only | HTTPS endpoint that receives JARVIS commands. Required for non-local commands; otherwise the bar shows `WEBHOOK NOT CONFIGURED`. |
| `JARVIS_WEBHOOK_SECRET` | No* | Server-only | Bearer secret for outbound webhook POSTs and inbound `/api/jarvis/callback` auth (`openssl rand -hex 32`). |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | No | Server-only | Vercel Marketplace Upstash Redis REST credentials for durable command logs. |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | No | Server-only | Alternate Upstash Redis REST env names (same purpose as `KV_REST_API_*`). |

\*Local-only commands (`show 3D map`, `show dashboard`, `sync`, `lock`, `open <repo>`) work without the webhook.

## JARVIS Webhook Contract

**HUD → your agent** (`POST JARVIS_WEBHOOK_URL`):

```json
{
  "commandId": "uuid",
  "command": "show Tabwyn EHR deploy status",
  "source": "voice",
  "timestamp": "2026-12-12T04:00:00.000Z",
  "origin": "hud"
}
```

Header: `Authorization: Bearer <JARVIS_WEBHOOK_SECRET>`

**Your agent → HUD** (`POST /api/jarvis/callback`):

```json
{
  "commandId": "uuid",
  "status": "answered",
  "message": "Tabwyn EHR production is READY."
}
```

`status` must be one of: `received` | `answered` | `handed_off` | `error`.  
Header: `Authorization: Bearer <JARVIS_WEBHOOK_SECRET>` (this route is excluded from the password-login middleware and uses the webhook secret instead).

## Verification Scripts

```bash
npm run typecheck
npm run lint
npm run build
```

## Deploying to Vercel

1. Import the **private** `jeffrey-goldner/hud` repository in the [Vercel Dashboard](https://vercel.com/new) (Framework Preset: **Next.js**).
2. In **Project Settings → Environment Variables**, configure at minimum:
   - `HUD_PASSWORD`
   - `AUTH_SECRET` (generate with `openssl rand -hex 32`)
   - `GITHUB_TOKEN` (recommended for private TabletRx / Tabwyn repos)
3. Milestone 2: `VERCEL_TOKEN`, optional `VERCEL_TEAM_ID`, `CF_API_TOKEN`, optional `CF_ACCOUNT_ID`, optional `UPTIME_TARGETS`.
4. Milestone 3: `JARVIS_WEBHOOK_URL`, `JARVIS_WEBHOOK_SECRET`, and optionally Upstash Redis (`KV_REST_API_URL` + `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN`).
5. Deploy. Production cookies automatically enforce `Secure` over HTTPS. Auto-deploys from `main`.
