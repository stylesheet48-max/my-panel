# USER FLOWS — MY PANEL

Every critical operation follows the 8-part PRD §23 contract: **Entry Point → User Action → Validation → Loading → Success → Failure → Recovery → Navigation Outcome**.

| Flow | Entry Point | Validation | Loading | Success | Failure & Recovery |
|---|---|---|---|---|---|
| **Create Project** | Projects → `+ New Project` | Non-empty unique name, valid charset, no path traversal, sufficient storage | Creating workspace & atomic manifest write | Project card added; opens project detail | Show disk/name error; keep form values for retry |
| **Delete Project** | Project Detail → Delete | Explicit confirmation dialog (never silent) | Deleting directory & updating index | Toast confirmation; returns to `/projects` | Partial failure logged; quarantine or retry |
| **Install Package** | Get Repository → Package → Install | Check compatibility (ABI/API), dependencies, checksum, free space | Staging download/verify progress bar | Verified & marked Installed | Clean up staging; show exact step error + View Logs |
| **Start / Stop / Restart Server** | Control Panel or Settings → Server | Port availability check (`1024–65535`), valid config | `STARTING` / `STOPPING` spinner | Status `RUNNING` / `STOPPED` + bound port | Port conflict → suggest free port; Crash → show log excerpt |
| **Create Database** | Settings → Database → New DB | Valid identifier, no collision | Initializing SQLite/DB file + integrity check | Appears in DB inventory as `Ready` | Permission/space error → clear message + storage link |
| **Create Backup** | Settings → Backup & Restore | Select scopes; check available space | Archiving + computing SHA-256 manifest | Backup listed with size, timestamp, verified badge | Clean incomplete archive; preserve original data |
| **Restore Backup** | Settings → Backup & Restore → Restore | Verify SHA-256 manifest before preview; confirm overwrite scope | Staging & verifying before swap | Config/data restored; prompt service restart if needed | Roll back to pre-restore snapshot; report exact failure |
| **Change Appearance** | Settings → Appearance | Validate accent, layout density, font scale | Instant token preview | Persisted to config; survives restart | Revert to default light glassmorphism token set |
