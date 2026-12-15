# BUILD & DEPLOYMENT — MY PANEL

## 1. Local Environment & Android `/storage/emulated/0` Notes
- Node.js `v26.13.1`, `pnpm 12.22.0`, `python3 3.14.10`.
- Because `/storage/emulated/0` is mounted `noexec` on Android, `.npmrc` and `pnpm-workspace.yaml` configure `nodeLinker: hoisted`, `symlink: false`, and `packageImportMethod: copy`.
- `scripts/build-client.mjs` and `scripts/build-server.mjs` bundle both frontend (including offline `@fontsource/inter` `.woff2` assets) and backend (`dist/server.mjs`) cleanly via `esbuild`.

## 2. Commands
```bash
pnpm typecheck   # TypeScript verification
pnpm build       # Builds dist/public and dist/server.mjs
pnpm test        # Runs tests/panel-core.test.mjs
pnpm start       # Starts MY PANEL at http://127.0.0.1:4321
```

## 3. Android APK Build (Capacitor + GitHub Actions)
- `capacitor.config.ts` targets `dist/public` (`appId: com.mypanel.app`, `appName: MY PANEL`).
- `.github/workflows/build-android-apk.yml` builds the Android Debug APK in CI (`ubuntu-latest` with JDK 21 + Android SDK) because `java`/`gradle` are not installed locally in Termux.
