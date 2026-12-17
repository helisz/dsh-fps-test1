# FROSTBITE

*Winter does not forgive.*

A single-player browser FPS built with React, TypeScript, three.js, and Vite. Two modes, three maps, five weapons, desktop and touch controls, and a compact mobile-first interface.

**Live demo:** https://helisz.github.io/dsh-fps-test1/

## Play

Desktop needs Chrome or Edge with WebGL 2 and a mouse and keyboard. Touch play is supported on landscape Chromium-based tablets and phones. Node.js 22.12+ is only required for local development.

```bash
npm install
npm run dev
# http://127.0.0.1:5173/
npm run build
npm run preview
# http://127.0.0.1:4173/
```

Other scripts: `npm run typecheck` and `npm test`.

Force a control mode or expose debug state with URL switches:

- `?touch=1` forces touch input; `?touch=0` forces desktop input.
- `?debug=1` exposes the game and store on `window`.

The production site is deployed by `.github/workflows/deploy.yml` on pushes to `main`. The Vite base is relative, so the build works from any subpath.

## Match flow

- **Title:** logo, "Winter does not forgive.", a centered **PLAY** button, and top-right fullscreen, settings, and help icons.
- **Mode selection:** choose **TDM** or **ZOMBIE** from two mode cards.
- **Map selection:** the left column is headed **MAP LIST** and contains only maps for the selected mode; the right column is headed **GAME OPTIONS** and holds one dark-blue frosted panel. TDM shows Difficulty, team-size rows, squad presets, and kill/time limits; Zombie shows Difficulty. All options are visible at once.
- **Deploy:** a fixed **DEPLOY** button starts a three-second deep-blue fade showing the mode and map. Movement, weapons, bots, and zombie waves stay frozen; the normal HUD and touch controls appear when the fade ends.
- **Pause:** **RESUME** sits in the same action row as **RESTART** and **QUIT**, right-aligned. Settings are always visible.
- **Results:** TDM always shows the full scoreboard; Zombie runs show their run summary. **PLAY AGAIN** for TDM and **RETRY** for Zombie stay fixed at the bottom-right; **MENU** returns to the title screen.

## Modes and maps

| Map | Mode | Size | Description |
|---|---|---:|---|
| Ice Arena | Team Death Match | 60×40m | A frozen rink funnels every fight around its central fountain. |
| Italian Town | Team Death Match | 60×40m | Sunlit lanes cross the piazza between red roofs and tight corners. |
| Spooky House | Zombie Survival Night | 24×18m | A dark manor hides narrow rooms, boarded windows and blind corners. |

### Team Death Match

Blue (you plus friendly bots) fights red bots. The default is 5v5; team sizes range from 1v1 to 10v10 with presets for 1v1, 3v3, 5v5, and 10v10. The match ends at the kill limit or when the timer expires, and the higher score at the end of the timer wins.

TDM carries the P-9 Sidearm, Rattler SMG, and Longshot 90 at once. Difficulty changes bot behaviour, not player health or damage.

### Zombie Survival Night

You are the only survivor in Spooky House and have one life. Eight windows and the boarded front entrance are entry points. Walkers, runners, spitters, and a brute every fifth wave attack the house, and the exterior graveyard is out of bounds.

Between waves, the shop opens automatically. Spend points on weapons, reserve ammo, and health, then start the next wave. Kills and wave clears pay points; the wave-clear bonus is 50 + 25 × wave.

- Shop weapons: Rattler SMG 800, Rustbore 12 1000, M250 Butcher 1800.
- Ammo refills: P-9 50, Rattler 90, Rustbore 125, Butcher 200.
- Health refill: +100 for 100 points.
- Zombie difficulty scales wave size, enemy health, damage, and speed.
- Press F1 to draw bullet hitboxes, player colliders, and out-of-bounds walls.

## Weapons and ammunition

| Weapon | Role | Magazine | Reserve bullets (TDM / Zombie) |
|---|---|---:|---:|
| P-9 Sidearm | Semi-auto sidearm | 12 | 48 / 96 |
| Rattler SMG | Full-auto SMG | 30 | 90 / 180 |
| Longshot 90 | Bolt-action sniper | 5 | 10 / 20 |
| Rustbore 12 | Shotgun | 6 | 24 / 48 |
| M250 Butcher | Light machine gun | 80 | 160 / 320 |

TDM starts with the P-9, Rattler, and Longshot; the Rattler is the default primary. Zombie Survival starts with the P-9 and unlocks the other weapons in the shop.

Reserve ammo is counted as exact bullets. Zombie Survival doubles reserve capacity compared with the table's TDM values; magazine sizes are unchanged. The HUD and shop display `magazine / reserve` counts.

When the active magazine is empty, the weapon reloads automatically if reserve ammo remains. Only when a weapon has no magazine rounds and no reserve ammo does the game switch to another weapon with ammunition. Manual reload with R is also available whenever the magazine is not full and reserve ammo remains.

Reloading loads only the rounds needed to fill the current magazine and subtracts exactly that number from reserve. Rounds left in the magazine are never discarded. The reload choreography is CS2-inspired: magazine release, fresh magazine, slide or bolt rack, and settle.

The P-9 and Rattler use iron sights; the Longshot uses a full scope. Aiming tightens spread and slows movement. Gore effects are enabled by default and can be turned off in Settings.

## Controls

### Desktop

| Input | Action |
|---|---|
| `W A S D` | Move |
| Mouse | Look |
| Left click | Fire (hold for automatic weapons) |
| Right click | Aim down sights or scope |
| `Shift` | Sprint forward |
| `Space` | Jump |
| `1`–`4` or wheel | Switch weapon |
| `R` | Reload |
| `Tab` (hold) | Scoreboard |
| `Esc` | Pause |

### Touch

| Control | Action |
|---|---|
| Left joystick | Move; full forward tilt sprints |
| Drag the right side of the screen | Look |
| **FIRE** | Fire |
| **AIM / SCOPE** | Iron sights or scope |
| **SWAP** | Switch to the next owned weapon |
| **RELOAD** | Reload |
| **JUMP** | Jump |
| Pause button (top-right) | Pause |
| Fullscreen icon (top-left) | Toggle browser fullscreen when supported |

Touch controls are hidden until the deploy fade finishes. The top-right weapon readout is removed on touch; the bottom-center strip shows the current weapon name plus magazine and reserve bullets. Touch mode has no pointer lock. Portrait phones show a rotate prompt.

## HUD

- **Desktop:** score, timer, and kill/time limit sit at the top center. Health is at bottom-left, the weapon and ammo at bottom-right, and the minimap appears in TDM. The TDM kill feed sits at top-left, below the FPS counter.
- **Touch:** health sits at top-left with the FPS counter below it. A small centered weapon/ammo strip sits at the bottom of the screen. The minimap, kill feed, and top-right weapon readout are hidden.
- **Actions:** the title **PLAY** button is centered. **DEPLOY**, **PLAY AGAIN**, **RETRY**, and **NEXT WAVE** stay fixed at the bottom-right; **RESUME** is in the pause action row. Pause settings are always visible, and the results screen always includes the scoreboard.

## Settings

Open settings from the title screen gear icon, or find them permanently expanded in the pause screen.

- Sensitivity, FOV (60–120°, with 75/90/105/120 presets), volume.
- Graphics quality: Auto, High, Balanced, or Low. Auto chooses a tier for the device. High enables post-processing.
- Auto fire and gore toggles.

Preferences and match setup choices (mode, map, difficulty, team sizes, squad preset, kill limit, and time limit) persist in `localStorage` under `frostbite:prefs:v1`.

## Technical overview

- **React 19** owns the menus, HUD, results, pause screen, and touch controls. A plain TypeScript **three.js** engine runs the match. A small external store pushes snapshots to React at about 20 Hz; hitmarkers, banners, and other transient feedback use an event bus.
- **Rendering:** the world and first-person viewmodel use separate scenes. High quality adds half-resolution N8AO ambient occlusion, bloom, SMAA, and ACES output. Balanced and Low render directly with native MSAA. Bundled Poly Haven HDRI maps drive environment lighting, while weapons, characters, and world geometry are primarily procedural.
- **Maps and collision:** obstacle definitions drive both player collision and bullet raycasts. Ice Arena uses layered colliders for cliffs, snow banks, crystals, and crates. Spooky House provides its own interior, window entry points, and collider geometry.
- **Zombie mode:** one engine handles both modes. `ZombieMode` owns wave queues, points, shop state, windows, enemy pathing, projectiles, and boss entry. The deploy countdown freezes the zombie clock, then resets the run timer when gameplay begins.
- **Ammo:** reserve counts are stored as exact bullets. Magazine reloads top up from that reserve and never discard the current magazine's remaining rounds.
- **Input:** keyboard/mouse and touch inputs feed the same engine. Touch mode is detected from the device or forced by URL and bypasses pointer lock. WebAudio synthesizes weapon, reload, hit, ambient, and zombie sounds.

## Project layout

```
src/
  App.tsx                    overlay routing, preferences, touch detection, debug handle
  game/
    Game.ts                  match loop, countdown, player, combat, ammo, snapshots
    bot.ts                   bot state machine, navigation, firing, respawn
    config.ts                weapons, maps, difficulty, settings, reserve helpers
    zombieData.ts            waves, enemy stats, shop prices, Zombie difficulty
    zombieMode.ts            waves, enemy AI, doors, projectiles, scoring
    store.ts                 external snapshot and event store
    world/                   arena, Spooky House, collision geometry
    __tests__/               Vitest logic tests
  ui/                        MainMenu, DeployIntro, Hud, PauseMenu, ResultsScreen,
                             ZombieShop, TouchControls, SettingsFields, HowToPlay
  styles/                    base, HUD, overlays, touch, zombie, legacy menu, minimal UI
docs/                        older design notes and earlier screenshots
.github/workflows/deploy.yml GitHub Pages deployment
```

## Verification

- `npm run typecheck` passes.
- `npm test` runs 32 logic tests across navigation, physics, configuration, Zombie data, and Ice Arena collision geometry.
- `npm run build` succeeds with the relative Vite base.
- The current UI was exercised in headless Chromium at 320×568, 390×844, 844×390, 1280×800, and 568×320 (touch HUD). Checks covered the title, mode selection, both map screens, deploy countdown, HUD visibility, exact-ammo reloads, pause, results, and the Zombie shop without page exceptions.

## Known limits

- Single-player only: no online multiplayer, matchmaking, accounts, or backend.
- Two TDM maps and one Zombie Survival map; no bomb mode, melee, grenades, vehicles, killcam, spectator mode, or gamepad support.
- Touch testing targets Chromium-based mobile browsers. Safari and Firefox are not part of the acceptance baseline; the fullscreen button hides when the Fullscreen API is unavailable.
- The desktop TDM kill feed and minimap are not shown on touch. The kill feed is also hidden in Zombie Survival.
- Zombie runs are not saved between page loads; there is no co-op, barricade repair, or revive system.
- Bot behaviour is a lightweight tactical layer over a baked navigation grid; bots do not throw grenades or use voice.
- The screenshots in `docs/screenshots` are from earlier UI builds and may not match the current interface.

## Credits

- three.js, React, Vite, TypeScript, Vitest, and nipplejs.
- Lilita One and Nunito via Fontsource (SIL Open Font License 1.1).
- Game design, code, procedural art, audio synthesis, and copy were built for this project.
