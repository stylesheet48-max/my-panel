# ARCHITECTURE SPECIFICATION — MY PANEL

## 1. Architectural Direction
- **Target Deliverable**: Android APK
- **Operating Model**: Offline-first, application-private storage, zero mandatory VPS
- **Runtime Model**: Hybrid Runtime (Android-native host layer + managed local runtime worker/processes + modern web/native UI layer)

---

## 2. Layered System Architecture

```mermaid
flowchart TD
    UI["UI Layer (Light Glassmorphism + Preserved Sidebar)"]
    NAV["Navigation & State Router"]
    VM["Application Services / ViewModels"]
    CORE["Core Domain Modules (Projects, Repo, Control Panel, DB, Storage, Backup)"]
    BRIDGE["Hybrid Runtime Bridge (Native Android <-> Managed Local Runtime)"]
    PROC["Process & Port Supervisor (Lifecycle, Battery & Port Conflict Aware)"]
    FS["Application-Private Storage (/data/data/<pkg>/files/my-panel/...)"]
    SYS["Android OS Services (StatFs, ActivityManager, ConnectivityManager, WorkManager, NotificationManager)"]

    UI --> NAV --> VM --> CORE
    CORE --> BRIDGE --> PROC
    CORE --> FS
    BRIDGE --> SYS
    PROC --> FS
```

---

## 3. Core Subsystems (PRD §22 Coverage)

1. **Android Application Structure**: Single-activity/multi-destination shell hosting the UI, lifecycle observer, foreground service (for active local servers/runtimes where permitted), and secure native bridge.
2. **UI Architecture**: Token-driven Premium Light Glassmorphism using Inter typography, strict separation between Dashboard (metrics only), Projects, Control Panel, and categorized Settings.
3. **Navigation Architecture**: Dual primary navigation — top/main tabs (`Home`, `Projects`, `Control Panel`, `Settings`) and preserved Sidebar (`Home`, `Get Repository`, `Instagram`, `Terms`, `Privacy`), plus 13 Settings sub-categories.
4. **Runtime Architecture**: Hybrid adapter isolating Android-native APIs (storage, memory, network, SQLite) from managed local process runtimes (e.g., embedded Node/JS or Python/WASM or native JNI workers validated for Android ABI & SELinux/W^X constraints).
5. **Process Management**: Explicit state machine (`STOPPED` → `STARTING` → `RUNNING` → `STOPPING` / `ERROR`), port availability pre-checks, graceful shutdown, crash capture, and Android lifecycle reconciliation.
6. **Package Repository Architecture**: Local SQLite + JSON manifest cache in `repositories/` with SHA-256 verification, ABI/API compatibility gating, and atomic staging before committing to `packages/`.
7. **Project Storage Architecture**: Isolated per-project folders under `projects/<project-id>/` with validated `project.json` manifests and atomic write-rename protection.
8. **Database Architecture**: App-metadata SQLite database + user-managed local databases under `databases/` with WAL mode, integrity checks (`PRAGMA integrity_check`), and pre-delete confirmation.
9. **Configuration Management**: Schema-validated JSON config in `configuration/` distinguishing *saved* vs. *applied* state, supporting Save, Apply, Reset, Import, and Export.
10. **Logging Architecture**: Structured rotating logs in `logs/` segmented by subsystem (`app`, `runtime`, `server`, `repository`, `database`, `backup`, `audit`).
11. **Notification Architecture**: Channel-separated Android notifications (Runtime/Server state, Process failures, Storage warnings, Backup status, Package progress) gated by `POST_NOTIFICATIONS` permission and user preferences.
12. **Backup Architecture**: Manifested `.zip`/`.tar` archives under `backups/` containing SHA-256 file checksums and metadata schema version; integrity verified before any restore preview or execution.
13. **Network Architecture**: Active `ConnectivityManager` + local socket probes distinguishing `Offline`, `Local Network (LAN/loopback)`, `Internet Connected`, and `External Domain Verified`.
14. **Security Architecture**: App-private internal storage only, canonical path-traversal guards, input sanitization, `scrypt`/Keystore protection for sensitive config values, zero silent telemetry.
15. **Error Handling**: Typed error taxonomy mapping OS/runtime failures to human-readable explanations and actionable recovery buttons.
16. **Application Lifecycle Handling**: `onPause`/`onStop`/`onDestroy` hooks syncing process state, releasing transient watchers, and persisting state cleanly without corrupting in-flight writes.

---

## 4. Technology Selection Decision Record (Unresolved — Pending Inspection)

- **Constraint**: Android APK is required; desktop Linux capabilities (e.g., unrestricted background daemons, root, arbitrary binary execution from `/sdcard` or `noexec` mounts) cannot be assumed. Android 10+ W^X (`targetSdk >= 29`) forbids executing downloaded binaries from writable app-data unless packaged as JNI `.so` libraries in `nativeLibraryDir` or executed inside an embedded VM/WASM/JS runtime.
- **Candidate Options**:
  1. **Kotlin Native Shell + Embedded WebView UI (Capacitor or Custom Android WebView Bridge)** — Ideal if supplied HTML is web-based and redesigned in HTML/CSS/TypeScript.
  2. **Kotlin + Jetpack Compose** — Native UI, requires translating HTML design tokens manually.
- **Status**: Documented as pending user confirmation & HTML inspection (`UD-01`, `UD-02`).
