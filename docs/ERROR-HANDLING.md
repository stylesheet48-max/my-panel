# ERROR HANDLING SPECIFICATION — MY PANEL

## 1. Error Taxonomy & Recovery Actions (§24)

| Error Code | Trigger | User-Facing Message | Recovery Action |
|---|---|---|---|
| `ERR_PERMISSION_DENIED` | Missing Android notification/export permission | Explain exact permission needed & why | `Grant Permission` / Open App Settings |
| `ERR_STORAGE_UNAVAILABLE` | Private/export storage inaccessible | Storage volume unavailable | Retry / Select alternate export location |
| `ERR_INSUFFICIENT_STORAGE` | Free bytes < required bytes + safety buffer | Show required vs available MB | `Manage Storage` (open Storage screen) |
| `ERR_RUNTIME_FAILURE` | Runtime process exited abnormally | Show exit code & last log lines | `View Logs`, `Restart Runtime` |
| `ERR_PACKAGE_INSTALL_FAILED` | Checksum, ABI, or dependency mismatch | Show exact failing verification step | `Retry`, `View Install Logs` |
| `ERR_REPO_UNAVAILABLE` | Offline or remote manifest unreachable | Explain offline state; keep cached catalog | `Use Cached Catalog`, `Retry Online` |
| `ERR_DATABASE_FAILURE` | SQLite open/integrity/write error | Show SQLite error category | `Run Integrity Check`, `Restore Backup` |
| `ERR_PORT_CONFLICT` | Selected local port already bound | Show conflicting port number | `Change Port`, `Suggest Free Port` |
| `ERR_PROCESS_TERMINATED` | OS killed background process | Explain Android lifecycle/battery termination | `Restart Process`, `Check Battery Settings` |
| `ERR_BACKUP_FAILED` | Archive write or checksum generation failed | Explain failure; confirm original data intact | `Free Storage`, `Retry Backup` |
| `ERR_RESTORE_FAILED` | Manifest invalid or checksum mismatch | Reject restore before overwriting data | `Select Another Backup` |
| `ERR_NETWORK_FAILURE` | Socket/DNS/HTTP timeout | Distinguish Offline vs Local vs Internet failure | `Run Network Diagnostics` |
| `ERR_INVALID_CONFIG` | Schema or range validation failed | Highlight offending field & valid range | `Fix Field`, `Reset to Last Applied` |
