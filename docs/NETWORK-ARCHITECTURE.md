# NETWORK ARCHITECTURE — MY PANEL

## 1. Four-State Connectivity Model (§16)
The Network module explicitly distinguishes four distinct states (never conflating local availability with internet access):

1. **Offline**: No active network transport; local panel, cached repository, projects, and databases operate normally.
2. **Local Network Access**: Loopback (`127.0.0.1` / `localhost`) or Wi-Fi LAN interface active; local server reachable on configured port.
3. **Internet Connectivity**: `NET_CAPABILITY_INTERNET` + `NET_CAPABILITY_VALIDATED` reported by Android `ConnectivityManager`.
4. **External Domain Verified**: Explicit DNS + TLS/HTTP probe succeeded for a configured domain; otherwise marked `Unverified` or `Disconnected`.

## 2. Diagnostics & Port Management
- Displays active interfaces (loopback, Wi-Fi IPv4), local server bound port, socket probe tool, and clear network error diagnostics.
- Never displays a domain as connected without live verification (§9.3).
