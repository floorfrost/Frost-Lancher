# Frost Launcher Android (`fl-android-app`)

Android port of Frost Launcher combining:
- **UI:** Lag-optimized Android target of [`fl-keystone-ui`](../fl-keystone-ui) (`VITE_FL_TARGET=android`), preserving Frost Launcher's pages and layout (Home, Mods, Resource Packs, Shader Packs, Saves, Blueprints, Instance Settings, Store, Servers, Accounts/Me, Global Settings, Update Notes), excluding **Minecraft Together** (`/multiplayer`), and locking the center character stage strictly to the **Jett** floating animation with no animation-switching UI.
- **Game Engine:** [AngelAuraMC/Amethyst-Android](https://github.com/AngelAuraMC/Amethyst-Android) (active `LGPL-3.0` successor to `PojavLauncherTeam/PojavLauncher`) via the overlay script in [`scripts/apply-amethyst-overlay.mjs`](scripts/apply-amethyst-overlay.mjs).

## Build Commands

1. Build the Android-optimized UI bundle:
   ```bash
   pnpm --prefix=fl-keystone-ui build:android
   node fl-android-app/scripts/sync-ui.mjs
   ```
2. Automated APK build (with Amethyst runtime + OpenJDK):
   Push to GitHub or trigger the **Android APK Build** workflow ([`.github/workflows/android-apk.yml`](../.github/workflows/android-apk.yml)) to build `FrostLauncher-android-debug.apk`.
3. Local APK build (requires Android SDK, NDK `27.3.13750724`, and JDK 21):
   Clone `AngelAuraMC/Amethyst-Android`, run `node fl-android-app/scripts/apply-amethyst-overlay.mjs <amethyst-dir>`, fetch JRE artifacts, and run `gradle :app_pojavlauncher:assembleDebug` inside `<amethyst-dir>`.
