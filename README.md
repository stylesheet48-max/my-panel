# MY PANEL — Self-Hosted Video Management & Link Monetization Platform

Open-source (**MIT License**), self-hosted **Video Management & Link Monetization Platform** built natively for **Android Termux** (zero mandatory Docker) with **Aether Prism Rose Pink Light Glassmorphism** UI.

> Full architectural and requirement specification: [MASTER-PRD.md](./MASTER-PRD.md)

---

## Core Architecture (3 Separate Processes)

1. **Backend API & Local Storage** (`dist/server.mjs`, default port `4000`)
   - SQLite WAL database (`panel-data/databases/panel_platform.db`)
   - AES-256-GCM encrypted `SecretVault` for OAuth tokens, Telegram bot tokens, and provider API keys
   - HTTP `206` Range video streaming (`/api/stream/:id`)
   - Strict `privacyStatus: "private"` YouTube Data API v3 resumable uploader with post-upload verification
   - 4-Partner Telegram whitelist enforcement & Hybrid Main Channel publishing
2. **Background Automation Worker** (`dist/worker.mjs`)
   - Consumes SQLite `background_jobs` asynchronously (Telegram private group `getUpdates` polling, YouTube resumable uploads, backup jobs)
3. **Frontend Admin Dashboard** (`dist/frontend.mjs`, default port `3000`)
   - Serves bundled Vite/React Admin Dashboard (`dist/public/`) and proxies `/api/*` requests to Backend (`BACKEND_URL`)

---

## Quick Start on Android Termux (or Linux/macOS)

### Prerequisites
- Node.js `>= 20`
- `pnpm`
- Optional: `ffmpeg` (`ffprobe`) for automatic local video duration extraction

### 1. Configure Environment
```bash
cp .env.example .env
# Edit .env to set BACKEND_PORT=4000, FRONTEND_PORT=3000, PUBLIC_BASE_URL, etc.
# Never commit .env or panel-data/secrets/
```

### 2. Install & Build
```bash
pnpm install
pnpm typecheck
pnpm build
```

### 3. Start All 3 Separate Processes
Run each in its own Termux session/tab or background service:
```bash
# Terminal 1 — Backend API (port 4000)
pnpm start:backend

# Terminal 2 — Background Worker
pnpm start:worker

# Terminal 3 — Frontend Admin Server (port 3000)
pnpm start:frontend
```

Open **`http://127.0.0.1:3000`** in your browser.

---

## Key Guarantees

- **YouTube Privacy Lock**: All uploads are hardcoded to `privacyStatus: "private"` and verified via `videos.list` after upload. Public and Unlisted modes are not exposed.
- **4-Partner Telegram Automation**: Maximum 4 active whitelisted Telegram `user_id` accounts in one Private Partner Group; unauthorized senders are rejected and logged in `SECURITY` audit logs.
- **Central Team Monetization**: Configurable provider adapters (including ShrtFly Candidate Adapter + Dry-Run mode), **combined team earnings only** (no per-partner revenue dashboards), and manual UPI withdrawal tracking.
- **Real Telemetry Only**: System metrics never fabricate CPU/earnings values; restricted Android host metrics display `Not Available`.

---

## Testing
```bash
pnpm test
```

## License
Released under the [MIT License](./LICENSE).
