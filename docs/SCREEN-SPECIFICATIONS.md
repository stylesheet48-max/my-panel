# SCREEN SPECIFICATIONS — MY PANEL

## 1. App Header & 8-Item Sidebar
- **App Header (`src/App.tsx`)**: Menu trigger (mobile), MY PANEL Logo, Application Name, current screen subtitle, Notifications Center bell popover (unread badge, mark read, clear), and UI Sound toggle. No bottom footer bar.
- **Sidebar (`src/components/Sidebar.tsx`)**: Exact 8 items in PRD order:
  1. `Home` (`/home`)
  2. `Projects` (`/projects`)
  3. `Get Repository` (`/repository`)
  4. `Control Panel` (`/control-panel`)
  5. `Settings` (`/settings`)
  6. `Instagram` (configured external link via Settings → About; never invented)
  7. `Terms` (`/terms`)
  8. `Privacy` (`/privacy`)

## 2. Home Dashboard (`/home`)
- Welcome heading (toggled via General → Show Welcome Message), operational state pills, and `Refresh`, `View Details`, `Open Settings` buttons.
- 8 Dashboard Cards: `CPU Usage`, `Memory Usage`, `Storage Usage`, `Application Uptime`, `Runtime Status`, `Server Status`, `Network Status`, `Domain Status`. Unmeasurable metrics display `Not Available`.

## 3. Projects (`/projects`)
- Project count, Search, Sort, Filter, Refresh, Create Project (`Create` / `Cancel`), Open, Edit/Rename, Delete (confirmation required).
- Project Detail tabs: `Overview`, `Files`, `Configuration`, `Runtime`, `Storage`, `Logs`.

## 4. Get Repository (`/repository`)
- Online/Offline badge, Search, Refresh, View Logs, View Details modal, Install, Update, Remove (confirmation required).

## 5. Control Panel (`/control-panel`)
- `Start`, `Stop` (confirmation when enabled), `Restart`, `Refresh Status`, `View Logs`, `Diagnostics`, `Open Runtime Settings`.

## 6. Settings Hub & 13 Category Subroutes (`/settings` & `/settings/:category`)
- Searchable 13-category hub linking to dedicated subroutes (`/settings/general` through `/settings/about`) with `ToggleSwitch` controls (`ON`/`OFF` states), Saved vs Applied tracking, Export/Import, and destructive action confirmations.

## 7. Telegram Connect (`/telegram`, User-Approved Addition 2026-12-15)
- Direct local Telegram Bot API configuration (masked Bot Token, Chat ID) without external VPS.
- Toggles: `Enable Telegram Bridge`, `Server Start / Stop Alerts`, `Backup Alerts`, `Project Creation Alerts`.
- Actions: `Save Credentials`, `Verify Bot (getMe)`, `Send Test Alert`, `Send Live Snapshot`, `Disconnect` (confirmed), and `logs/telegram.log` viewer.
