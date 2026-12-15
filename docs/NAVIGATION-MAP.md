# NAVIGATION MAP — MY PANEL

## 1. Primary Navigation & Sidebar Structure (§19)

```mermaid
flowchart LR
    ROOT["App Shell"]
    HDR["App Header (Logo, App Name, Notifications Bell, Sound Toggle)"]
    SIDE["Side Menu (All Primary & Resource Navigation)"]

    ROOT --> HDR
    ROOT --> SIDE

    SIDE --> HOME["Home Dashboard"]
    SIDE --> PROJ["Projects"]
    SIDE --> CTRL["Control Panel"]
    SIDE --> SET["Settings (13 Categories)"]
    SIDE --> TG["Telegram Connect (User-approved addition 2026-12-15)"]
    SIDE --> REPO["Get Repository"]
    SIDE --> IG["Instagram (External Link)"]
    SIDE --> TERMS["Terms"]
    SIDE --> PRIV["Privacy"]
```

## 2. Settings Navigation Tree (13 Required Categories — §17)

1. `General`
2. `Server`
3. `Runtime & Packages` *(authoritative location for services & runtime management — §8.1)*
4. `Database`
5. `Storage`
6. `Security & Privacy`
7. `Notifications`
8. `Performance`
9. `Appearance`
10. `Backup & Restore`
11. `Network`
12. `Developer`
13. `About`

## 3. Navigation Rules
- Every visible link/tab must resolve to an active screen or verified external intent (`Instagram` opens via Android Intent / safe external browser prompt).
- Active and selected states must be visually distinct in both Primary Navigation and Sidebar.
- Android system Back button follows deterministic stack: `Detail/Dialog → Category/Module Root → Home Dashboard → Confirm Exit`.
- **Forbidden**: Showing project lists or general service directories on the Home Dashboard (§4.3, §8.1).
