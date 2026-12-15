# INTERNAL BRIDGE & API SPECIFICATION — MY PANEL

Defines the typed contract between the UI layer and the Native/Hybrid Runtime Core (whether invoked via WebView JSBridge/Capacitor plugin or Kotlin ViewModel repository).

## 1. Core Service Namespaces

| Namespace | Operations |
|---|---|
| `SystemMonitor` | `getMetrics()` → `{ uptimeMs, cpuPercent \| null, ramUsedBytes, ramTotalBytes, storageAppBytes, storageFreeBytes, storageTotalBytes, states[] }` |
| `Projects` | `list()`, `get(id)`, `create(input)`, `updateMetadata(id, patch)`, `rename(id, newName)`, `delete(id, confirmed)`, `getLogs(id)` |
| `Repository` | `getCatalog()`, `refresh()` (online only), `getPackage(id)`, `install(id)`, `update(id)`, `remove(id, confirmed)`, `getInstallLogs(id)` |
| `ControlPanel` | `getServices()`, `start(id)`, `stop(id)`, `restart(id)`, `getLogs(id)`, `getPortStatus(port)` |
| `Databases` | `list()`, `create(name)`, `testConnection(id)`, `delete(id, confirmed)`, `getLogs(id)` |
| `Storage` | `getBreakdown()`, `listLargeDirs()`, `clearCache()`, `exportData(targetUri)` |
| `Settings` | `getAll()`, `saveDraft(patch)`, `applyPending()`, `resetCategory(cat, confirmed)`, `exportConfig()`, `importConfig(uri)` |
| `Backup` | `list()`, `create(scopes[])`, `verify(id)`, `restore(id, confirmed)`, `delete(id, confirmed)` |
| `Network` | `getStatus()`, `runDiagnostics()`, `verifyDomain(domain)` |

> **Contract Rule**: Any metric unavailable on the host Android API returns `null` + `availability: "unavailable"` so the UI renders `Unavailable` instead of `0`.
