# DATABASE ARCHITECTURE — MY PANEL

## 1. Two-Tier Database Design (§10)
1. **Panel Metadata DB (`databases/panel_meta.db`)**: Stores projects index, package install records, settings history, audit log, and backup registry.
2. **User-Managed Local Databases (`databases/user/<db-name>.db`)**: Local SQLite (or runtime-supported) databases created and managed by the user inside the Database Management module.

## 2. Core Tables (Panel Metadata DB)
- `projects`: `id`, `name`, `description`, `runtime_id`, `status`, `storage_path`, `created_at`, `updated_at`
- `packages`: `id`, `name`, `version`, `source_repo`, `checksum_sha256`, `status`, `installed_at`
- `databases_registry`: `id`, `name`, `engine`, `file_path`, `status`, `size_bytes`, `created_at`
- `backups`: `id`, `filename`, `scope_json`, `checksum_sha256`, `size_bytes`, `verified`, `created_at`
- `audit_events`: `id`, `category`, `action`, `target`, `outcome`, `details_json`, `created_at`

## 3. Safety & Integrity (§10.2)
- SQLite `WAL` mode enabled with foreign key constraints (`PRAGMA foreign_keys = ON`).
- Connection test runs `SELECT 1` + `PRAGMA integrity_check`.
- Deletion requires explicit confirmation and records an audit event.
