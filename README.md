# HUD — TabletRx Labs Command Center (Milestone 1)

A Tony Stark / JARVIS-inspired full-screen engineering command center built for **Jeffrey Goldner** (`@ilovepeersupport-coder`), founder of **TabletRx Labs** and creator of **Tabwyn** (behavioral health EHR). Designed for 1920×1080+ wall monitors and TVs.

## Stack

- **Next.js 15 (App Router)** + **React 19** + **TypeScript**
- **Tailwind CSS v4** (holographic cyan/blue dark UI, subtle CRT scanlines & grain, `prefers-reduced-motion` support)
- **React Three Fiber** (`three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing` Bloom)
- Target deployment: **Vercel**

## Milestone 1 Capabilities

- **Skippable HUD Boot Sequence**: ~2.6s holographic arc-reactor initialization sequence on session load (skippable via button or `Esc` / `Space` / `Enter`, replayable anytime via `[B]` or header icon).
- **Live Server-Side GitHub Telemetry**:
  - Lists all accessible repositories when `GITHUB_TOKEN` is set (including private repos), or falls back automatically to public repositories of `ilovepeersupport-coder` when no token is provided.
  - Selecting any repository displays its **browsable recursive file tree** (with inline source preview), **recent commits**, **open pull requests**, **open issues**, and **default-branch CI check-run / commit-status indicators** (green/yellow/red/neutral).
  - Auto-refreshes every ~60 seconds with a visible `SYNCED` clock, countdown timer, manual sync button, live GitHub API quota readout, and graceful rate-limit / error handling with short-TTL server caching.
- **Interactive 3D Project Map**:
  - Repositories rendered as glowing holographic nodes orbiting a central **TabletRx Core** in 3D space.
  - Node scale and emissive brightness map to recent activity; node color maps to default-branch CI status.
  - Smooth orbit controls, click-to-focus camera transitions, bloom postprocessing, auto-orbit toggle, and `prefers-reduced-motion` support.
- **Security & Single-User Auth**:
  - All GitHub API requests execute strictly on the server (`server-only`); `GITHUB_TOKEN` never reaches client bundles.
  - Entire app and all `/api/*` routes are enforced by `src/middleware.ts` using an HMAC-SHA256 signed, `httpOnly`, `SameSite=Lax`, `secure` (in production) session cookie (`hud_session`).
  - Modular auth structure (`src/lib/auth/`) ready to drop in single-user GitHub OAuth restricted to `ilovepeersupport-coder` in Milestone 2.
- **Milestone 2 Stubbed Slots**:
  - **Deployments Panel**: Placeholder slots for Vercel, Cloudflare, and Tabwyn site/EHR uptime probes (`tabwyn.com`, `app.tabwyn.com`, `api.tabwyn.com`).
  - **J.A.R.V.I.S. Command Bar**: Bottom dock voice + natural-language command bar placeholder.

## Local Setup

1. Install dependencies:

```bash
npm install
```

2. Create `.env.local` from `.env.example`:

```bash
cp .env.example .env.local
```

3. Set required environment variables in `.env.local`:

```bash
HUD_PASSWORD=your-strong-passphrase
AUTH_SECRET=$(openssl rand -hex 32)
# Optional — leave blank to use unauthenticated public repos for ilovepeersupport-coder
GITHUB_TOKEN=
```

4. Run the development server:

```bash
npm run dev
```

Open `http://localhost:3000`, enter your `HUD_PASSWORD`, and launch HUD.

## Environment Variables

| Variable | Required | Scope | Description |
| --- | --- | --- | --- |
| `HUD_PASSWORD` | Yes | Server-only | Passphrase checked on `/login` using constant-time SHA-256 comparison. |
| `AUTH_SECRET` | Yes | Server-only | Random secret (minimum 16 chars; use `openssl rand -hex 32`) for HMAC-SHA256 session cookie signing. |
| `GITHUB_TOKEN` | No | Server-only | GitHub PAT (`repo`, `read:user`) to show private + public repos with a 5,000 req/hr quota. When omitted, HUD falls back to public repos of `ilovepeersupport-coder` (60 req/hr). |
| `HUD_GITHUB_USERNAME` | No | Server-only | Optional override for the public fallback username (defaults to `ilovepeersupport-coder`). |

## Verification Scripts

```bash
npm run typecheck
npm run lint
npm run build
```

## Deploying to Vercel

1. Push this repository to a **private** Git repository.
2. Import the repository in the [Vercel Dashboard](https://vercel.com/new) (Framework Preset: **Next.js**).
3. In **Project Settings → Environment Variables**, configure:
   - `HUD_PASSWORD`
   - `AUTH_SECRET` (generate a fresh secret with `openssl rand -hex 32`)
   - `GITHUB_TOKEN` (optional; recommended for private TabletRx / Tabwyn repos and 5,000 req/hr rate limit)
4. Deploy. Production cookies automatically enforce `Secure` over HTTPS.
