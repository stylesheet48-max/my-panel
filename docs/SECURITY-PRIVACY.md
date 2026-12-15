# SECURITY & PRIVACY ARCHITECTURE — MY PANEL

## 1. Security Controls (§12.1)
- **Private Sandbox**: All data stored in Android app-private storage (`MODE_PRIVATE`), unreadable by other non-root apps.
- **Path Traversal Defense**: Reject `..`, null bytes, and symlink escapes outside `my-panel/`.
- **Safe Process Execution**: Parameterized `ProcessBuilder(List<String>)` arguments only — never concatenate shell strings (`sh -c`).
- **Sensitive Value Handling**: Secrets/tokens (if configured) stored via Android Keystore / encrypted preferences; masked in Developer config viewer and logs.
- **Input Validation**: Strict schemas on project names, ports (`1024–65535`), DB identifiers, and imported config/backup files.

## 2. Privacy Controls (§12.2)
- Zero background telemetry or analytics.
- Local-first: no network calls occur unless user explicitly refreshes repository metadata, tests external connectivity, or opens external links (`Instagram`).
- Clear Terms & Privacy views accessible offline from Sidebar.

## 3. Mandatory Confirmation Gates (§12.3)
Explicit user confirmation modal required before: Project deletion, Database deletion, Runtime removal, Repository removal, Backup deletion, Factory/Config Reset, or restoring a backup over existing data.
