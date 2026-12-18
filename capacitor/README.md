# FROSTBITE Android shell

A thin Android wrapper around the FROSTBITE live build, built with Capacitor. The WebView opens one fixed public URL, so changes deployed to GitHub Pages reach installed apps without shipping a new APK.

| | |
|---|---|
| Live game (fixed URL) | https://helisz.github.io/dsh-fps-test1/ |
| Game source | https://github.com/helisz/dsh-fps-test1 |
| APK download | https://helisz.github.io/dsh-fps-test1/capacitor/frostbite-android.apk |
| Package | `io.github.helisz.frostbite` |
| Version | 1.1.1 (versionCode 2) |
| Requirements | Android 7.0+ (API 24), a current Android System WebView with WebGL 2, internet access |

The APK is also committed in this directory as `frostbite-android.apk`, with `frostbite-android.apk.sha256` for integrity checks. GitHub Pages publishes it at `/capacitor/frostbite-android.apk`; see [Publishing](#publishing).

## What is in here

| Path | Purpose |
|---|---|
| `capacitor.config.ts` | App identity, fixed `server.url`, local error page and SystemBars defaults |
| `www/` | Local fallback loader, offline/error page with Retry, and its bundled OFL fonts |
| `android/` | Native project: custom `MainActivity`, manifest, theme, launcher/splash resources and release signing config |
| `assets/` | Brand source images used by `@capacitor/assets` |
| `scripts/build-android.mjs` | Runs the Gradle wrapper, copies the APK into this directory and writes its SHA-256 |
| `frostbite-android.apk` | The signed release artifact served for download |
| `frostbite-android.apk.sha256` | SHA-256 of the committed APK, verified by the Pages workflow |

## Fullscreen and orientation

The app is fullscreen from launch; it does not depend on the website's own fullscreen button.

- `SystemBars` is configured with `hidden: true`, `insetsHandling: "native"` and `initialViewportFitValueHint: "cover"`.
- `MainActivity` goes edge-to-edge, draws into display cutouts (`shortEdges`), and hides status and navigation bars with `BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE`.
- The bars are hidden again on `onResume`, window focus regained and configuration changes, plus on the next decor-view pass.
- The website's browser-Fullscreen controls (`.menu-fullscreen`, `.touch-fullscreen`) are hidden in the WebView. Capacitor's `WebChromeClient` cancels HTML custom fullscreen views, so that button would otherwise be dead UI; the native window owns fullscreen instead. The game's `viewport-fit=cover` and `env(safe-area-inset-*)` layout are used unchanged.
- The manifest sets `android:screenOrientation="sensorLandscape"`, `android:resizeableActivity="false"`, `android:appCategory="game"` and the Android 16 restricted-resizability opt-out property. Android 16+ ignores orientation restrictions on large screens by default, but classifies apps with `appCategory="game"` as an exception, so tablets lock to landscape too.
- Android does not let an ordinary APK permanently disable system gestures. A swipe from the screen edge can transiently reveal the system bars; the sticky immersive mode hides them again automatically. A completely non-dismissable screen would require device-owner/kiosk provisioning, not a normal downloadable app.
- The manifest also requests `VIBRATE`, because the game's Android haptics use the Chromium WebView Vibration API (`navigator.vibrate`) and WebView does nothing without that normal permission. `INTERNET` is the only other requested permission; AndroidX adds its signature-level `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` automatically. Cleartext traffic is disabled and all content is loaded over HTTPS.

The website still handles its own responsive layout: it is designed for landscape touch play and shows a rotate prompt if opened in portrait. The shell requests `sensorLandscape`, including reverse landscape.

## Build

Prerequisites:

- Node.js 22+ and npm (tested with Node 22.14 / npm 10.9).
- A JDK 21 or newer (tested with OpenJDK 21). Capacitor 8's Android template compiles with Java 21. `JAVA_HOME` should point to it, or `java` must be on `PATH`.
- Android SDK platform 36, build-tools 36.0.0 and platform-tools. Android Studio is not required; the command-line SDK tools are enough. Set `ANDROID_HOME` (or `ANDROID_SDK_ROOT`) or create `android/local.properties` with `sdk.dir=...`. The build script also finds the default per-user SDK locations on Windows, Linux and macOS.
- Capacitor 8.7.1 and the Gradle wrapper are pinned by `package.json`/`package-lock.json` and `android/gradle/wrapper`. The first build downloads Gradle 8.14.3 and Maven dependencies.

From this directory:

```bash
npm ci
npm run build:apk
```

`build:apk` runs `cap sync android`, then `assembleRelease`, copies the signed APK to `frostbite-android.apk` and writes the matching `.sha256`. The release key must exist first (see [Signing](#signing)); the script checks both `keystore.properties` and the keystore file it references, and stops before Gradle if either is missing. A debug smoke build needs no release key and does not replace the public artifact:

```bash
npm run build:apk -- --debug   # writes frostbite-android-debug.apk
```

Useful local checks:

```bash
sha256sum -c frostbite-android.apk.sha256
apksigner verify --verbose --print-certs frostbite-android.apk
aapt2 dump badging frostbite-android.apk
```

The release build keeps R8/minification off (`minifyEnabled false`): it is a tiny wrapper, and this avoids optimizer surprises in the WebView bridge.

## Signing

The release APK is signed with a dedicated RSA 2048 key (`CN=FROSTBITE, OU=Android, O=helisz, L=Unknown, ST=Unknown, C=US`). For reproducible builds, the keystore and its `keystore.properties` are committed to the repository:

- `android/keystore/frostbite-release.jks`
- `android/keystore.properties`

Because this is a public repository, the committed password is public and provides build continuity rather than secrecy. Installed Android apps only accept an update signed by the same certificate: keep this key unchanged for future builds. Replacing it changes the signing certificate and requires users to uninstall the existing app before installing an update.

`app/build.gradle` reads `keystore.properties` when present (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`) and wires it into `signingConfigs.release`. The current public release certificate's SHA-256 fingerprint is:

```text
95:8D:4F:36:37:BC:DE:CA:29:22:B9:DB:D4:40:35:18:23:9C:1C:42:2C:FA:09:46:EA:1A:8F:BF:4F:49:95:F2
```

A fresh checkout already includes both files, so `npm ci && npm run build:apk` rebuilds the APK with the same certificate. If the key ever has to be replaced intentionally, generate a new one and expect a different signer fingerprint:

```bash
keytool -genkeypair -v -storetype PKCS12 -alias frostbite \
  -keystore android/keystore/frostbite-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000
```

Then update `android/keystore.properties` (same directory as `gradlew`):

```properties
storeFile=keystore/frostbite-release.jks
storePassword=<your keystore password>
keyAlias=frostbite
keyPassword=<your key password>
```

## Publishing

`.github/workflows/deploy.yml` runs on pushes to `main` and on manual dispatch:

1. builds the web game into `dist/`;
2. checks `capacitor/frostbite-android.apk` against `capacitor/frostbite-android.apk.sha256`;
3. copies the APK to `dist/capacitor/frostbite-android.apk`;
4. uploads `dist/` to GitHub Pages.

The README link is `https://helisz.github.io/dsh-fps-test1/capacitor/frostbite-android.apk`. When rebuilding the APK, commit both `frostbite-android.apk` and `frostbite-android.apk.sha256` together, then wait for the Pages workflow to finish before sharing the link. The APK is about 13 MB (most of it is the branded splash art), so it stays directly in git without LFS.

## Updating

- **Game-only changes:** build and push the site as usual. The APK loads that URL, so it picks up the new build with no APK update.
- **Shell, icon, URL or version changes:** update `capacitor.config.ts`, bump `versionCode` and `versionName` in `android/app/build.gradle`, regenerate assets if needed, run `npm run build:apk`, and commit the APK plus checksum. Keep the committed release key unchanged.
- **Fixed URL:** defined in `capacitor.config.ts` and mirrored in the tiny local fallback pages (`www/index.html` and `www/error.html`) and in `SITE_ORIGIN` in `android/app/src/main/java/io/github/helisz/frostbite/MainActivity.java` (the origin allowlist for the document-start fullscreen script). If the host changes, update all four places and rebuild; if only the path changes, update the config and both fallback pages. There is intentionally no in-app URL bar or user-configurable endpoint.
- **Brand assets:** the neon FROSTBITE emblem (transparent mark in `public/logo-mark.png` and `www/logo-mark.png`) drives the launcher icon, adaptive icon, splash and website thumbnail. `npx capacitor-assets generate --android` uses the sources in `assets/` (see `assets/README.md`).

## Verification and limits

Checked locally during the 1.1.1 build:

- Gradle `assembleRelease` succeeds; `apksigner verify --verbose --print-certs` reports a valid APK Signature Scheme v2 signature for `CN=FROSTBITE`.
- `aapt2 dump badging` confirms package `io.github.helisz.frostbite`, version `1.1.1` (code 2), minSdk 24, targetSdk 36, app label `FROSTBITE`; manifest inspection confirms `sensorLandscape`, `appCategory=game`, `resizeableActivity=false`, HTTPS-only traffic, and permission to use only `INTERNET` and `VIBRATE` (plus AndroidX's internal signature permission).
- Brand assets were regenerated from the new neon emblem (transparent `logo-mark.png`): legacy/round/adaptive launcher icons and all splash densities are the new dark neon artwork; the signed APK is 12.95 MiB and verifies with the existing release certificate.
- The bundled `assets/capacitor.config.json` contains the fixed Pages URL and `error.html`; `www/error.html` and its fonts are inside the APK.
- The offline/error page was rendered in Chrome at 844×390 with the game fonts and fits within the landscape viewport.
- The two injected fullscreen-protection scripts were executed against the live Pages build in headless Chrome: the document-start script makes `requestFullscreen` undefined and prevents the menu button from rendering; the post-load fallback hides the existing `aria-label="Enter fullscreen"` button and removes its `has-fullscreen-btn` layout class. (Chrome browser test, not an Android WebView test.)
- `gradlew testReleaseUnitTest` passes (the generated Android unit-test stub was moved to the real `io.github.helisz.frostbite` package).
- Root game checks (`npm run typecheck`, `npm test`, `npm run build`) pass; only README/workflow changed in the root project.

Not checked here: there was no Android phone or usable emulator in the build environment, so the live WebView rendering, fullscreen transition, orientation lock, touch controls and haptics still need a physical-device smoke test after installing the APK. The fullscreen and orientation behavior are implemented at the native window/manifest layer; "still needs a device test" is not the same as "tested on a device".
