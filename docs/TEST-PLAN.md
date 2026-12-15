# TEST PLAN — MY PANEL

## 1. Test Categories (§26)
1. **Functional Testing**: Verify all 17 modules, all 13 Settings categories, and every visible button/control maps to a real action.
2. **UI & Responsive Testing**: Verify Sidebar retention + redesigned colors, light glassmorphism contrast over background images, mobile/tablet responsiveness, dialogs, and forms.
3. **Runtime & Process Testing**: Verify start, stop, restart, port conflict detection, crash log capture, and Android lifecycle (`onPause`/`onStop`/background restriction) handling.
4. **Data Integrity & Persistence**: Verify atomic writes, project metadata recovery, SQLite `PRAGMA integrity_check`, config Saved vs Applied persistence, backup creation, checksum validation, and restore rollback.
5. **Offline Verification**: Enable Airplane Mode and verify Home Dashboard (local metrics), Projects, cached Get Repository, Databases, Storage, Backup/Restore, Settings, Terms, and Privacy all work without internet.
6. **Android Device / APK Testing**: Install built APK on Android device/emulator, verify app-private storage paths, notification permission flow, and foreground service stability.
