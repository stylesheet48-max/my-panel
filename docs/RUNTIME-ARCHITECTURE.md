# RUNTIME ARCHITECTURE — MY PANEL

## 1. Hybrid Runtime Constraints on Android (§2.3, §8.4)
- **Android W^X Policy (`targetSdk >= 29`)**: Executables cannot be executed directly from writable app-data directories (`filesDir`). Native runtime binaries must either be bundled as `.so` libraries in `nativeLibraryDir` (`jniLibs/<abi>/`) or executed via an embedded VM/JS/WASM engine.
- **Background Execution & Doze**: Long-running local server/runtime processes must use an explicit Android **Foreground Service** with a persistent notification when active, and handle `onTaskRemoved` / battery optimization gracefully.
- **Architecture Compatibility**: Verify ABI (`arm64-v8a`, `armeabi-v7a`, `x86_64`), Android API level, free storage, and port availability before starting or installing a runtime.

## 2. Process Lifecycle State Machine
- States: `STOPPED` → `STARTING` → `RUNNING` → `STOPPING` → `STOPPED` | `ERROR`
- **Port Conflict Handling**: Bind test prior to launch; if occupied, report `PORT_IN_USE` with conflicting port number and recovery option to reassign port.
- **Crash Recovery**: Capture stdout/stderr ring buffer to `logs/runtime-<id>.log`, mark state `ERROR`, emit optional crash notification, never silently pretend process is `RUNNING`.
