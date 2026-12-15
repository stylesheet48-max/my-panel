# SYSTEM DESIGN — MY PANEL

## 1. Module Dependency Boundaries

- **Presentation Layer**: Stateless views + view-state adapters. Never performs direct file I/O or process spawning.
- **Domain / Use-Case Layer**: Validates inputs, enforces confirmation policies for destructive operations, coordinates multi-step transactions (e.g., Backup, Restore, Package Install).
- **Infrastructure / Platform Layer**: Implements Android storage access, `StatFs`, `/proc/stat` or `ActivityManager.MemoryInfo` readers, local HTTP/TCP socket checks, SQLite drivers, and process supervision.

## 2. Home Dashboard Operational State Machine

| State | Trigger Condition | Visual Indicator | Allowed Recovery Actions |
|---|---|---|---|
| `NORMAL` | Runtime & server healthy, storage below warning threshold | Green/Teal status badge | Inspect metrics |
| `RUNTIME_STOPPED` | Runtime intentionally stopped or idle | Neutral slate badge | Start Runtime (via Control Panel) |
| `RUNTIME_STARTING` | Startup sequence in progress | Animated cyan indicator | Wait / View startup logs |
| `RUNTIME_ERROR` | Non-zero exit, crash, or port conflict | Red error banner + reason | View Logs, Restart, Reset port |
| `OFFLINE` | `ConnectivityManager` reports no active network | Amber offline pill | Continue offline work; repo refresh disabled |
| `STORAGE_WARNING` | App/device free space below configured threshold (e.g., <10% or <500MB) | Amber/Red storage alert | Open Storage Management |
| `PERMISSION_REQUIRED` | Missing notification or explicitly requested permission | Action banner | Grant Permission |
| `MONITORING_UNAVAILABLE` | OS restricts metric (e.g., `/proc/stat` restricted on Android 8+) | Explicit `Unavailable` label | Show supported fallback metrics only |

> **Invariant**: Metrics that cannot be read accurately from Android APIs MUST display `Unavailable` rather than `0` or simulated values.
