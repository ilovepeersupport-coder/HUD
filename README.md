# HUD — TabletRx Labs Command Center (Milestone 2)

A Tony Stark / JARVIS-inspired full-screen engineering command center built for **Jeffrey Goldner** (`@ilovepeersupport-coder`), founder of **TabletRx Labs** and creator of **Tabwyn** (behavioral health EHR). Designed for 1920×1080+ wall monitors and TVs.

## Stack

- **Next.js 15 (App Router)** + **React 19** + **TypeScript**
- **Tailwind CSS v4** (holographic cyan/blue dark UI, subtle CRT scanlines & grain, `prefers-reduced-motion` support)
- **React Three Fiber** (`three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` Bloom)
- Self-hosted fonts via `next/font/local` + `@fontsource-variable/*` (no Google Fonts network dependency at build time)
- Target deployment: **Vercel**

## Milestone Capabilities

### Milestone 1
- Skippable HUD boot sequence (~2.6s), live server-side GitHub telemetry (repos, file tree, commits, PRs, issues, CI), interactive 3D project map, HMAC-signed password auth (`HUD_PASSWORD` + `AUTH_SECRET`).

### Milestone 2
- **Live Vercel Deployments Panel**: Lists team projects with latest production state (`READY` / `BUILDING` / `ERROR` / `CANCELED`), commit message / branch / sha, created time, URL, and the last ~5 deployments per project.
- **Live Cloudflare Panel**: Zones with status, Workers scripts, and Pages projects with latest deployment. Missing token scopes degrade gracefully with on-panel warnings instead of crashing.
- **Tabwyn Uptime Probes**: Server-side HTTP probes (`HEAD` then `GET` fallback, ~8s timeout) for `https://tabwyn.com` and `https://app.tabwyn.com` (configurable via `UPTIME_TARGETS`). Shows `UP` / `DEGRADED` / `DOWN`, status code, latency ms, last checked, plus a client-side latency sparkline. Refreshes with the HUD's existing 60s loop.
- Top-bar status chips for Vercel / Cloudflare / Uptime health.
- Missing provider tokens show a clean `TOKEN NOT CONFIGURED // set …` state. Tokens never reach the browser.
- **Still stubbed**: bottom J.A.R.V.I.S. voice + natural-language command bar (later milestone).

## Local Setup

```bash
npm install
cp .env.example .env.local
# Fill HUD_PASSWORD + AUTH_SECRET (and optional provider tokens)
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
| `VERCEL_TOKEN` | No | Server-only | Vercel API token **scoped to the Krypto Thug Solutions team** (`team_Rpq9GnryJzNSumR19JDInMij`, slug `krypto-thug-solutions`). Create at https://vercel.com/account/tokens. |
| `VERCEL_TEAM_ID` | No | Server-only | Optional team override (defaults to `team_Rpq9GnryJzNSumR19JDInMij`). |
| `CF_API_TOKEN` | No | Server-only | Cloudflare API token with **read-only** scopes: `Zone:Read`, `Workers Scripts:Read`, `Account:Cloudflare Pages:Read` (Pages:Read), `Account Settings:Read`. Create at https://dash.cloudflare.com/profile/api-tokens. |
| `CF_ACCOUNT_ID` | No | Server-only | Optional Cloudflare account id (auto-discovered when omitted). |
| `UPTIME_TARGETS` | No | Server-only | Comma-separated `name\|url` probe list. Defaults to `Tabwyn Site\|https://tabwyn.com,Tabwyn EHR\|https://app.tabwyn.com`. |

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
3. For Milestone 2 deploy panels, also add:
   - `VERCEL_TOKEN` (token scoped to the **Krypto Thug Solutions** team)
   - Optional `VERCEL_TEAM_ID=team_Rpq9GnryJzNSumR19JDInMij`
   - `CF_API_TOKEN` (read-only: Zone:Read, Workers Scripts:Read, Pages:Read, Account Settings:Read)
   - Optional `CF_ACCOUNT_ID`
   - Optional `UPTIME_TARGETS`
4. Deploy. Production cookies automatically enforce `Secure` over HTTPS. Auto-deploys from `main`.
