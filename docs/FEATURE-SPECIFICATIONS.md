# FEATURE SPECIFICATIONS — MY PANEL

## 1. Functional Requirements Matrix

- **Projects (`§5`)**: UUID identifier, name, description, created/modified ISO timestamps, relative private storage path, associated runtime ID, status (`active`/`stopped`/`error`), `project.json` config, per-project logs, safe metadata recovery if manifest is corrupted.
- **Get Repository (`§6`)**: Cached repository index (`repositories/index.json`), offline badge when disconnected, package dependency graph validation, checksum verification before marking `installed`.
- **Runtime & Packages (`§8`)**: Lives exclusively under `Settings → Runtime & Packages`. Displays inventory, version, ABI/Android compatibility status, dependencies, install/update/remove actions, and runtime logs.
- **Database Management (`§10`)**: Inventory, status, connection health test, storage footprint, safe creation/deletion (confirmation required), backup/restore hooks, error logs.
- **Storage Management (`§11`)**: Real `StatFs` breakdown across Projects, Databases, Runtimes, Repositories/Cache, and Backups; safe cache purge only (never auto-deletes projects, databases, or backups); explicit user export.
- **Notifications (`§13`)**: Granular toggles per event type (Runtime, Server, Process Crash, Storage Warning, Backup Complete/Fail, Package Install); honors Android 13+ `POST_NOTIFICATIONS`.
- **Developer Tools (`§20`)**: System diagnostics dump, runtime health check, structured log viewer/filter, active config JSON inspector (sensitive fields masked), build & ABI info.
