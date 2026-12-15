# BACKUP & RESTORE SPECIFICATION — MY PANEL

## 1. Backup Scopes (§15.1)
Users can select individual or combined backup scopes:
- Project Data (`projects/`)
- Database Data (`databases/user/` & metadata)
- Configuration (`configuration/`)
- Runtime & Repository Metadata (`runtimes/`, `repositories/` manifests)
- Application Settings

## 2. Backup Format & Manifest
Each archive in `backups/` contains a `manifest.json` with:
- `schemaVersion`, `appVersion`, `createdAt`, `scopes`
- `files`: list of `{ relativePath, sizeBytes, sha256 }`

## 3. Restore Verification Pipeline (§15.2)
1. **Select Archive**: User picks internal backup or imports external file.
2. **Integrity Check**: Verify archive structure and every file's `sha256` against `manifest.json`. Do NOT mark valid until all checksums pass.
3. **Preview & Confirm**: Show exact restore scope and warn what existing data will be overwritten.
4. **Pre-Restore Snapshot**: Create temporary safety snapshot of current state where feasible before applying restore.
5. **Atomic Swap & Report**: Restore verified files, validate config, report success or roll back cleanly on error.
