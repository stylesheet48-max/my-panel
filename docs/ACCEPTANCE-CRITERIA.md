# ACCEPTANCE CRITERIA — MY PANEL

Checklist from Master PRD §27 — Local verification status on 2026-12-15:

- [ ] 1. Android APK builds successfully. *(Requires JDK 21 + Android SDK via `.github/workflows/build-android-apk.yml`; `java`/`gradle` not installed in local Termux environment)*
- [ ] 2. Application launches cleanly on Android. *(Pending APK build/device install)*
- [x] 3. Primary navigation (`Home`, `Projects`, `Control Panel`, `Settings`) implemented (`src/App.tsx`).
- [x] 4. Sidebar retains approved original structure (`Home`, `Get Repository`, `Instagram`, `Terms`, `Privacy`) (`src/components/Sidebar.tsx`).
- [x] 5. Redesigned Sidebar colors match approved Aether Prism Light Glassmorphism redesign (`src/index.css`).
- [x] 6. Approved multi-color themes & Blue/Cyan/Teal accents implemented (`src/index.css`, `src/pages/SettingsPage.tsx`).
- [x] 7. Multi-color animated ambient backgrounds & frosted glass contrast applied (`src/index.css`).
- [x] 8. All required screens & 13 Settings categories exist (`src/pages/`).
- [x] 9. Implemented controls map to real backend APIs (`server/index.ts`, `src/api/client.ts`).
- [x] 10. Dashboard metrics use real Node/OS/StatFs measurements or explicit `Unavailable` (`server/metrics.ts`, verified in `tests/panel-core.test.mjs`).
- [x] 11. Project CRUD, storage sizing, logs, and confirmed delete implemented & tested (`server/projects.ts`, `tests/panel-core.test.mjs`).
- [x] 12. Offline-first repository cache, dependency validation, and compatibility checks implemented & tested (`server/repository.ts`, `tests/panel-core.test.mjs`).
- [x] 13. Local server start/stop/restart & port conflict checks implemented & tested (`server/runtime.ts`, `tests/panel-core.test.mjs`).
- [x] 14. SQLite database creation, `PRAGMA integrity_check`, and confirmed delete implemented & tested (`server/db.ts`, `tests/panel-core.test.mjs`).
- [x] 15. Storage breakdown & safe cache-only cleanup implemented & tested (`server/storage.ts`, `tests/panel-core.test.mjs`).
- [x] 16. Settings Saved vs Applied persistence implemented & tested (`server/config.ts`, `tests/panel-core.test.mjs`).
- [x] 17. Backup creation, SHA-256 verification, tamper detection, and confirmed restore implemented & tested (`server/backups.ts`, `tests/panel-core.test.mjs`).
- [x] 18. Offline-first architecture verified locally without external hosting (`@fontsource/inter` bundled locally, `node:sqlite` embedded).
- [x] 19. Typed error responses & recovery messages implemented (`server/index.ts`).
- [x] 20. Zero dead navigation items (`src/App.tsx`, `src/components/Sidebar.tsx`).
- [x] 21. Zero fabricated operational statuses or fake metrics (`server/metrics.ts`).
- [ ] 22. Full Android device/UI manual walkthrough on built APK pending CI APK build.
