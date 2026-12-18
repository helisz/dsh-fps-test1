# FROSTBITE — Android brand assets

`@capacitor/assets` source images for the Capacitor project (run from `capacitor/`).
All launcher icons and splash images are derived from the new neon FROSTBITE emblem:
transparent mark `public/logo-mark.png`, near-black base `#0A0C0F`, acid `#E2FF00`,
electric cyan `#00F0FF`, cyber magenta `#FF2A85`.

## Files

| File | Size / format | Purpose |
| --- | --- | --- |
| `icon-only.png` | 1024×1024 RGBA, ~0.32 MB | Full legacy icon: rounded near-black tile (r=224, transparent corners) + neon emblem. |
| `icon-foreground.png` | 1024×1024 RGBA, ~0.31 MB | Adaptive-icon foreground: transparent background, centered emblem. |
| `icon-background.png` | 1024×1024 RGBA, ~0.10 MB | Adaptive-icon background: opaque near-black gradient with subtle cyan/magenta/lime glow and grid. |
| `splash.png` | 2732×2732 RGB, ~1.7 MB | Splash master: neon emblem, FROSTBITE wordmark, `ARENA FPS`, `WINTER DOES NOT FORGIVE.` on the dark grid background. |
| `splash-dark.png` | 2732×2732 RGB, ~1.7 MB | Identical dark splash (no separate light variant). |
| `README.md` | — | This file. |

The web assets generated from the same logo source are:

| File | Purpose |
| --- | --- |
| `public/logo-mark.png` | Transparent emblem used in the in-game title emblem, boot curtain, map-loading curtain and fatal screen. |
| `public/favicon.ico` / `favicon-32.png` / `favicon-192.png` / `favicon-512.png` | Browser/app icons (dark rounded tile + neon emblem). |
| `public/apple-touch-icon.png` | 180×180 iOS home-screen icon. |
| `public/thumbnail.png` | 1200×630 Open Graph / Twitter social thumbnail. |
| `public/site.webmanifest` | Web app manifest referencing the 192/512 icons. |
| `capacitor/www/logo-mark.png` | Transparent emblem used by the Capacitor offline/error page. |

## Regenerating Android resources

In `capacitor/`:

```bash
npx capacitor-assets generate --android
npm run build:apk
```

This writes the launcher/adaptive/splash PNGs under `android/app/src/main/res/`
(74 resources from the 5 source images) and rebuilds the signed release APK plus
`frostbite-android.apk.sha256`.

## Palette

| Role | Value |
| --- | --- |
| Brand background | `#0A0C0F` (near-black) |
| Acid highlight | `#E2FF00` |
| Electric cyan | `#00F0FF` |
| Cyber magenta | `#FF2A85` |
| Titanium white | `#D7DDE2` |

Fonts used for the splash/thumbnail: **Lilita One** (OFL 1.1) for the FROSTBITE
wordmark and **Nunito** (OFL 1.1) for supporting copy, both already bundled in
the root project dependencies.

The PNG sources have been re-opened with Pillow to verify dimensions/modes; the
transparent emblem keeps clean alpha edges with the original black JPEG backing
removed.
