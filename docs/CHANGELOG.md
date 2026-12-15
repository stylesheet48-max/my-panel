# CHANGELOG — MY PANEL

## [1.1.0] — 2026-12-15
### Added
- **Telegram Connect (`/telegram`)**: User-approved Sidebar item and full-stack Bot API bridge (`server/telegram.ts`, `src/pages/TelegramPage.tsx`) supporting masked token storage, Chat ID validation, `getMe` bot verification, `sendMessage` test & live status snapshots, event alert toggles, and confirmed disconnect.
- **Compact 2-Column Mobile / 4-Column Desktop Grid**: Responsive dashboard and Settings hub spacing refinements.

## [1.0.0] — 2026-12-15
### Added
- **Full-Stack Offline-First Implementation**:
  - `server/`: Modular Node 26 hybrid runtime backend using built-in `node:sqlite`, `node:http`, `fs.statfsSync`, `os`, `net`, and `crypto` (zero external DB/server dependencies).
  - `src/`: React + TypeScript + Vite frontend implementing the **Aether Prism Light Glassmorphism** (`rose-prism` default + 5 other multi-color themes), bundled offline `Inter` font, animations, and Web Audio API tactile sounds.
  - Dedicated App Header with Logo, App Name, Notifications Center bell popover, and Sound toggle; Side Menu containing all primary (`Home`, `Projects`, `Control Panel`, `Settings`) and resource/legal (`Get Repository`, `Instagram`, `Terms`, `Privacy`) navigation.
  - All 13 Settings categories with Saved vs Applied persistence, automated integration test suite (`tests/panel-core.test.mjs`), and GitHub Actions Android APK workflow (`.github/workflows/build-android-apk.yml`).

## [0.1.0-docs] — 2026-12-15
### Added
- Completed Phase 1 workspace & toolchain inspection and generated the 23-document specification suite in `docs/`.
