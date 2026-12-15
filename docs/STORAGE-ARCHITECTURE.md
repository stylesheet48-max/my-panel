# STORAGE ARCHITECTURE — MY PANEL

## 1. Application-Private Storage Policy (§3.1)
All core resources reside inside Android application-private internal storage (`context.filesDir` / `my-panel/`), requiring zero external storage permissions for core operation and zero VPS dependency.

## 2. Logical Directory Layout (§3.2)

```text
<app-private-filesDir>/my-panel/
├── app-data/          # Internal state indices & lock files
├── projects/          # Per-project directories (<uuid>/project.json + files)
├── repositories/      # Cached offline repository metadata & manifests
├── runtimes/          # Runtime metadata, configs & state
├── packages/          # Verified installed packages
├── databases/         # App SQLite DB & user-managed local databases
├── storage/           # Managed user local storage buckets
├── configuration/     # Validated settings JSON (saved vs applied snapshots)
├── logs/              # Rotating subsystem logs
├── backups/           # Integrity-manifested backup archives
├── cache/             # Disposable temp/staging files (safe to clear)
└── metadata/          # Checksums, schema versions, audit records
```

## 3. Data Integrity Rules (§3.3)
- **Atomic Writes**: Write to `<target>.tmp` → flush/fsync → atomic `rename()` to `<target>`.
- **Path Traversal Guard**: Resolve `canonicalPath` and assert it starts with the authorized root directory before any file read/write/delete.
- **Safe Cleanup**: Cache purge may only delete `cache/`. Never auto-delete `projects/`, `databases/`, or `backups/`.
