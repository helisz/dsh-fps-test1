# FROSTBITE — Ice Arena FPS

A fast, colorful, single-player browser FPS built with **React + TypeScript + three.js**. Two team-deathmatch maps plus the Spooky House Zombie Survival map, five weapons, adjustable 1v1–10v10 bot deathmatch and a solo wave-based zombie mode. English UI, optional cartoon gore, touch controls, iron-sight ADS, CS2-style reloads, a 3-second countdown, FOV presets and fullscreen.

**Live demo (GitHub Pages):** https://helisz.github.io/dsh-fps-test1/

![FROSTBITE main menu](docs/screenshots/menu.png)

## Play

**Desktop:** Chrome or Edge with WebGL 2 and a mouse/keyboard. **Mobile/tablet:** landscape touch device with WebGL 2; tested via Chromium mobile emulation. Node.js **22.12+** is only needed for local development.

```bash
npm install
npm run dev
# open http://127.0.0.1:5173/
```

Production build:

```bash
npm run build
npm run preview
# open http://127.0.0.1:4173/
```

Other scripts: `npm run typecheck`, `npm test` (Vitest logic tests).

- **Force touch mode on a desktop** for testing: `http://127.0.0.1:5173/?touch=1` (use `?touch=0` to force desktop mode).
- **GitHub Pages:** the built site is deployed by `.github/workflows/deploy.yml` on every push to `main`. Repository → **Settings → Pages → Source** must be **GitHub Actions**. The production build uses a relative Vite base, so it works at any subpath.

## What is in the game

- **Three maps**: Ice Arena (snowy 60 × 40 m TDM arena with a central ramped ice plateau, flank routes and crystal cover), Italian Town (60 × 40 m TDM harbor, piazza, castle and bell tower) and Spooky House (24 × 18 m interior plus a walled graveyard for Zombie Survival).
- **Single-player team deathmatch**: blue (you + friendly bots) vs red bots. First to the kill limit or highest score when the timer expires. Tied at zero is a draw. No friendly fire. No bomb, economy or buy menu in TDM.
- **Zombie Survival (solo PvE)**: select Spooky House from the map list or the title shortcut. You are the only blue survivor; eight windows and a breakable front door feed walkers, runners, spitters and a fifth-wave brute into the house. Points from kills and wave clears are spent in a between-wave shop on ammo, health and four weapons.
- **Adjustable squads**: 1–10 per team. Blue always includes you, so the default 5v5 is **you + 4 allied bots vs 5 enemy bots** (9 bots). Presets: 1v1, 3v3, 5v5, 10v10. 10v10 fields 19 bots.
- **Weapons**: TDM carries the P-9 Sidearm, Rattler SMG and Longshot 90 sniper at once. Zombie Survival starts with the P-9 and unlocks the Rattler, Rustbore 12 shotgun and M250 Butcher LMG in its shop. All five use the same CS2-inspired reload choreography — gun tilt, old magazine out, support hand bringing a spare magazine in, slide / charging handle / bolt rack, and settle.
- **Default primary is the Rattler SMG**. When the active magazine reaches zero, the next loaded weapon is drawn automatically; if every magazine is empty, the current weapon reloads. Manual `R` reload still works normally.
- **Aim down sights**: hold right mouse (desktop) or AIM (touch) with the P-9 or Rattler for a modest zoom and tighter spread; the Longshot uses its full sniper scope. Iron sights never show the sniper scope overlay.
- **Moderate spread**: reduced hip-fire, movement, jump and bloom values with tight ADS cones; crosshair gap stays synced to the real cone.
- **3-second countdown** before every match: you can look around, but movement, weapons, bots and the match clock are frozen. The HUD counts down 3 → 2 → 1, then a **FIGHT!** banner releases the squads.
- **Touch controls**: nipplejs left joystick (full tilt = sprint), right-side drag look, large **FIRE** button, hold **AIM / SCOPE**, **RELOAD**, **JUMP**, **SWAP**, top-right pause and a centered **FULLSCREEN** button near the bottom. Portrait phones get a rotate prompt; in touch mode there is no pointer lock. A compact touch HUD keeps health, score/time and ammo readable without covering the action.
- **Bots with roles**: pistol / SMG / sniper loadouts, A* over a walkable nav grid, ramps and plateau navigation, lane preferences, target acquisition, strafing, chase, reload, respawn and three difficulty levels. Sniper counts are capped per squad.
- **Full match flow**: main menu → setup/settings/how-to-play → deploy → countdown → HUD → pause/settings → results → play again or main menu. Tab scoreboard, kill feed, respawn countdown, first blood / timer banners, hitmarkers, headshot and kill popups. A live FPS readout sits in the top-left during play.
- **Gore, on by default**: blood bursts and chunks, floor pools, headshot extra spray, death overlay copy and a sharp SVG screen-blood overlay when hit. Turn **Gore & blood** off in Settings for clean snow.
- **Lighting and post-processing**: two CC0 Poly Haven HDRI environment maps drive IBL reflections on ice, water, crystals, glass and gun metal; the game also uses ACES tone mapping, PCF soft shadows and exponential fog. The High graphics tier adds half-resolution N8AO ambient occlusion, a restrained bloom pass, SMAA and OutputPass; Balanced and Low render directly.
- **Procedural gameplay art with bundled IBL**: three.js geometry, canvas-generated textures and WebAudio synthesis create models, textures, animation and sound; the two HDRI lighting maps are the only bundled image assets (see [public/hdri/README.md](public/hdri/README.md)). Fonts (Lilita One, Nunito) are bundled under the SIL Open Font License via Fontsource. No external models, sounds or network calls at runtime.

![Countdown before the round](docs/screenshots/countdown.png)

![In-game HUD, no-background loadout panel](docs/screenshots/gameplay.png)

### Weapons

| Weapon | Fire mode | Magazine | Damage (body / head) | Hip fire | ADS / scope | Notes |
|---|---|---:|---|---|---|---|
| P-9 Sidearm | Semi-auto | 12 | 30 / 60 | 0.18° standing, 0.40° moving | Iron sights (80° at base 90°), 0.10° / 0.23° | Accurate all-rounder, fast handling |
| Rattler SMG | Full-auto | 30 | 18 / 27 | 0.37° standing, 0.63° moving | Iron sights (78° at base 90°), 0.22° / 0.37° | High rate of fire; bloom grows while holding the trigger |
| Longshot 90 | Bolt-action | 5 | 100 / 150 | 1.60° standing, 2.29° moving | Scope, fixed 26°, 0.02° / 0.34° | One-shot kill; slow follow-up and scoped movement |

- Hip-fire values are half-angle cones at rest; walking, jumping and sustained bloom open them up. FOV values are camera vertical FOV. P-9/Rattler ADS zoom scales with your base FOV (80°/78° at the default 90°), so it always zooms in slightly; the Longshot scope stays at 26°. ADS also slows movement (P-9 ×0.90, Rattler ×0.87, Longshot ×0.56) and reduces look sensitivity (×0.85 / ×0.82 / ×0.32).
- Headshot multipliers: P-9 ×2, Rattler ×1.5, Longshot ×1.5. Longshot body damage is 100.
- Reload times: P-9 1.25 s, Rattler 1.70 s, Longshot 2.35 s.

All balance values live in `src/game/config.ts`. In TDM, difficulty only changes AI behaviour (reaction time, aim error, sight range, burst discipline, movement speed), not health or damage.

### Zombie Survival

- **Solo PvE**: one blue player, no friendly bots and no respawns. The exterior graveyard is out of bounds; the playable area is the house. The central stairs lead to a short landing only — there is no second floor.
- **Windows and front door**: eight windows (two on each side) are zombie entry points. Walkers, runners and spitters climb through and path to the player; the brute enters through the boarded front entrance on boss waves, smashing the door into visible debris that still seals the exit.
- **Enemies** (base values on Normal):

| Enemy | First wave | Base behaviour | Points |
|---|---|---|---|
| Walker | 1 | Melee bite, 10 damage; 90 HP | 15 |
| Runner | 3 | Faster, lighter melee; 55 HP | 20 |
| Spitter | 2 | Lobs a goo projectile; 2 m AoE for 12 damage, no lingering effect; 110 HP | 35 |
| Brute (mini-boss) | Every 5th wave | 900+ HP; telegraphed ground slam for 28 damage | 250 |

- **Waves**: 6 walkers on wave 1, 8 walkers + 2 spitters on wave 2, and a brute every fifth wave; later waves add more walkers, runners and spitters. The HUD shows wave, zombies remaining, kills, points and a boss bar while the brute is alive. Easy / Normal / Hard scale zombie health, damage, speed and wave size.
- **Economy**: kills pay points and clearing a wave pays 50 + 25 × wave. The between-wave shop sells the Rattler SMG (800), Rustbore 12 shotgun (1000) and M250 Butcher LMG (1800); ammo refills cost 100 / 180 / 250 / 400 and health is +50 for 300. Every weapon, its ammo and upgrades persist across waves; buying a weapon equips it immediately and the number keys follow the owned slot order.
- **Stairs and bounds**: a simple ramp/staircase and landing are walkable; zombies with a nav path follow you there. House walls, window sills and the boarded front entrance are physical geometry; the graveyard perimeter is made of stone boundary walls. Press **F1** to show bullet hitboxes (red), player colliders (green, including the stair ramp and landing) and out-of-bounds walls (yellow).
- **Shop controls**: the shop opens automatically between waves. Buy weapons, ammo and health with the mouse or touch, then press **START WAVE n+1**. Actions are frozen until then.

### Controls — desktop

| Input | Action |
|---|---|
| `W A S D` | Move |
| Mouse | Look |
| Left click | Fire (hold for the SMG) |
| Right click | Aim down iron sights (P-9, Rattler) / scope (Longshot) |
| `Shift` | Sprint (forward) |
| `Space` | Jump |
| `1`–`4` or wheel | Switch weapon (TDM uses 1–3; Zombie Survival follows the owned weapon slots) |
| `R` | Reload the current magazine |
| `Tab` (hold) | Scoreboard |
| `Esc` | Pause / release mouse |

### Controls — touch

| Control | Action |
|---|---|
| Left joystick (nipplejs) | Move; push almost fully forward to sprint |
| Drag the right side of the screen | Look |
| **FIRE** (hold) | Fire |
| **AIM / SCOPE** (hold) | Iron sights on P-9 / Rattler, full scope on Longshot |
| **SWAP** | Draw the next owned weapon (matches the desktop number-key cycle) |
| **RELOAD** | Reload current magazine |
| **JUMP** | Jump |
| Pause button (top-right) | Pause; resume without pointer lock |
| **FULLSCREEN** (bottom center) | Toggle browser fullscreen; hides automatically where the Fullscreen API is unavailable |

On touch, the bottom-right weapon panel is compacted to a floating text block under the health panel; the desktop panel background was intentionally removed so the ammo, weapon name and slots sit directly over the scene with deep shadows and stronger contrast.

Match, player and display settings live in the main menu and pause menu and are saved to `localStorage` under **`frostbite:prefs:v1`**. They are restored on reload and include squad setup, difficulty, kill/time limits, mouse sensitivity, **FOV (60–120°, with 75/90/105/120 quick presets)**, volume, gore and **graphics quality (Auto / High / Balanced / Low)**. Auto selects Balanced on desktop and Low on touch devices. Only the High tier runs the post-processing chain; Balanced and Low render directly for speed.

![Iron-sight ADS with no sniper overlay](docs/screenshots/ads.png)

![CS2-style reload animation](docs/screenshots/reload.png)

![Sniper scope](docs/screenshots/scope.png)

### Mobile screenshots

![Mobile gameplay](docs/screenshots/mobile-gameplay.png)

![Mobile menu](docs/screenshots/mobile-menu.png)

![Mobile ADS](docs/screenshots/mobile-ads.png)

![Mobile sniper scope](docs/screenshots/mobile-scope.png)

## Bots in more detail

- **Countdown + spawn safety**: the 3-second countdown freezes bots and the match clock. After **FIGHT!**, bots begin moving immediately and may acquire/shoot targets after **1.25 s**; the player has a **1 s** spawn shield at match start and after respawn.
- **Navigation**: a 0.8 m walkable-cell grid is built from the same collision solids used by players. A* uses 8-directional movement with step-height checks and no corner cutting, then string-pulls paths while verifying clearance. The central plateau is only reachable via its ramps.
- **Combat**: bots use line of sight to head or chest, role-specific preferred ranges, reaction delay, bursts for the SMG, timed shots for pistol/sniper, lateral strafing, target memory when line of sight is broken, and a chase path when the target is outside their comfortable range.
- **Difficulty**: Easy / Normal / Hard change reaction windows, aim error multiplier, sight range, burst length, burst pause and move speed. Aim error also opens up when a bot is outside its weapon's intended range.
- **Match lifecycle**: 3 s respawn, kill/death stats, kill feed and team scores, score or time limit ending, stats and MVP calculation.

## Technical overview

- **React** owns menus, setup, HUD, pause, results and touch overlay. **three.js** runs the game loop, scene, effects and viewmodel.
- No `@react-three/fiber`: an FPS needs direct control over pointer lock, render order and frame pacing. The 3D engine is a plain TypeScript class mounted by React once. HUD data is pushed to React through a small external store (`useSyncExternalStore`) at ~20 Hz; transient feedback (hitmarkers, damage flashes, banners) uses an event bus. A `countdown` field joins snapshots during the pre-round so the HUD can render the countdown.
- **Rendering**: two scenes — main world + a separate viewmodel scene rendered after a depth clear so weapons never clip into walls. The world and viewmodel are merged into one post-processing chain only on High: half-resolution N8AO ambient occlusion, a light bloom pass, SMAA, then OutputPass with ACES filmic tone mapping. Balanced and Low render both scenes directly through WebGLRenderer with native MSAA and ACES. Sun shadows use `PCFSoftShadowMap`; the main canvas DPR is capped at 1.5 (High), 1.0 (Balanced), or 0.85 (Low).
- **Environment lighting**: `EnvironmentLibrary` loads the local `snowy_park_01` (Ice Arena) and `qwantani_afternoon_puresky` (Italian Town) HDRIs into `scene.environment`. Buildings, characters and weapon shells stay toon-shaded; ice, water, window glass and gun metal use `MeshStandardMaterial`, while crystals use `MeshPhysicalMaterial`; procedural normal and roughness maps add surface detail.
- **Graphics quality**: Auto selects Balanced on desktop and Low on touch devices. High runs the full post-processing chain with 2048 shadow maps and 0.28 bloom; Balanced renders directly with 2048 shadows and DPR 1.0; Low renders directly with 1024 shadows and DPR 0.85. Game logic and physics do not depend on the selected level.
- **Italian Town modeling**: houses have UV-mapped terracotta roof slabs, plaster gables, ridge caps, eaves, chimneys, stone window frames, shutters, door surrounds and some balconies. The castle adds perimeter crenellations, arrow slits, tiled watchtower roofs and string courses; the bell tower has belfry openings, a tiled spire and a gold finial. These VisualOnly pieces are merged per material into static batches to keep draw calls down.
- **Viewmodel**: tagged gun parts (`magazine`, `magazineSpare`, `slide`, `bolt`, `leftArm`, `rightArm`) drive per-weapon reload timelines and iron-sight ADS blending. The viewmodel scene's camera is separate; the world camera FOV/zoom and sensitivity change for ADS and sniper scope.
- **Input**: `InputManager` merges keyboard/mouse events with virtual joystick, look-drag, mouse-button and key-press inputs. Touch mode is auto-detected (`pointer: coarse`, or hover-less touch screens) and can be overridden with `?touch=1`. It bypasses pointer lock entirely; pause/resume work without capture, and visibility loss auto-pauses.
- **Touch UI**: `TouchControls` mounts only while alive and playing. nipplejs owns the left stick; pointer capture handles the look zone and hold buttons so multiple fingers can fire, aim and move at once. The centered fullscreen button uses the Fullscreen API (with a WebKit fallback) and toggles to EXIT.
- **World**: the same obstacle definitions drive collision, bullet raycasts and nav-grid blockers. Platform tops and ramp planes are intersectable by rays; boundary walls, cover and the bastion block both movement and bullets.
- **Ice Arena collision layers**: perimeter cliffs use one `OutOfBounds` collider per visible wall segment instead of four oversized boxes; snow banks and crystal pillars are stepped shapes whose stacked boxes match the visible blocks; each other crate/ice body has a matching `BulletHitbox`. Half cover is 1.0 m, while the four big crate stacks are deliberate 1.8 m full cover. Scenery, snow caps and decorative overlays are tagged `VisualOnly`. The F1 wireframe debugger draws red bullet hitboxes, green player colliders and ramp slopes, and yellow segmented boundaries.
- **Zombie mode**: `ZombieMode` owns the wave queue, points/shop state, window vaults, enemy pathing, projectiles and boss entry. `Game` remains the single engine and branches its tick, damage, ammo/inventory and snapshot for zombie runs. `buildSpookyHouse` and `spookyHouseData` supply the interiors, graveyard, window links, stair heights and door-break visuals; interior doorways are wide enough for both zombie and brute nav paths. New weapons live in `WEAPONS` while the TDM weapon order stays unchanged.
- **Combat**: hitscan rays against world AABBs/planes and character head spheres + body boxes. Damage, headshots, kills, feed entries, stats and win conditions all go through one resolver.
- **Audio**: WebAudio synthesizers for all five weapons, reloads, footsteps, hit markers, kills, damage, countdown beeps, match start/end, ambient wind, zombie growls and attacks, goo projectiles, boss slams and wave stingers. The audio context unlocks on deploy/resume.
- **Pointer lock**: desktop deploy/resume request mouse capture. Escape pauses explicitly even if the browser does not release pointer lock itself. Capture failure falls back to a pause overlay rather than breaking the match. Right-click context menus are suppressed so ADS works reliably while captured.
- **Deployment**: Vite `base: './'`, relative favicon path, and a GitHub Actions Pages workflow (checkout → Node 22 → `npm ci` → `npm run build` → upload `dist` → deploy).

```
src/
  App.tsx                    overlay routing, touch detection, preferences, debug handle (?debug=1)
  game/
    Game.ts                  match loop, countdown, player, hitscan, kills, snapshots
    bot.ts                   bot state machine, movement, firing, respawn
    config.ts                weapons, difficulty, constants, sanitizers
    characterModel.ts        procedural snow-trooper models + animations
    weaponModels.ts          procedural guns + tagged reload/ADS parts
    viewmodel.ts             first-person reload, ADS, scope, bob, recoil, muzzle flashes
    input.ts                 keyboard/mouse + virtual touch input
    effects.ts               particles, tracers, blood pools, flashes
    audio.ts                 WebAudio synthesis
    nav.ts                   walkable grid + A*
    physics.ts               ray/AABB/sphere/character tests, circle collision
    world/mapData.ts         arena geometry, cover, spawns, ground heights
    world/World.ts           environment art, raycasts, nav build, snow, sky
    world/buildSpookyHouse.ts Spooky House art, colliders, windows, stairs, graveyard
    world/spookyHouseData.ts window vault links, spawn coordinates, stair heights
    zombieData.ts            waves, enemy stats, shop prices
    zombieModels.ts          procedural walker/runner/spitter/brute rigs + animation
    zombieMode.ts            zombie waves, AI, vaulting, projectiles, scoring
    store.ts                 snapshot + event store used by React
    types.ts                 shared types
  ui/                        MainMenu, Hud, TouchControls, PauseMenu, ResultsScreen, ZombieShop, ZombieResultsScreen, Settings…
  styles/                    base, menu, HUD, overlays, touch (mobile HUD/controls/compact layouts)
  game/__tests__/            Vitest tests for nav/config/physics/zombie data/ice-arena cover
docs/                        requirements, iterations and screenshots
.github/workflows/deploy.yml GitHub Pages deployment
```

## QA performed

- `npm test`: **32 tests** across navigation connectivity, ramp access, map spawns, config sanitization, SMG default / ADS tighter than hip fire, weapon/difficulty invariants, hitscan math, movement collision, Zombie Survival wave/enemy/shop/map data and Ice Arena cover/collider geometry.
- `npm run build`: type-check plus production Vite build (relative base).
- **Zombie Survival smoke tests (headless Chrome, production bundle):** mode entry and four enemy models; real walker melee (health 100 → 90); spitter AoE (100 → 88); brute walk and front-door break; normal wave spawning with window approach → vault → chase pathing (all six zombies reached the player and dealt damage); shop purchases for all three weapons, ammo and health; wave 2 launch with all purchased weapons retained; death → results → retry; and a TDM startup regression. No page exceptions were raised. The cross-check bundle was produced with an equivalent TypeScript-transform Vite config because this sandbox denies esbuild's temporary-file cleanup.
- Headless Chrome (Playwright) checks during development:
  - **Desktop:** default SMG + 30 rounds; 3-second countdown freezes movement, firing, bots and clock; HUD 3→2→1 then FIGHT; right-click ADS on SMG (FOV 90→78, no scope overlay, dot crosshair) and sniper scope (FOV 26, overlay, viewmodel hidden); empty magazine auto-switches SMG→Longshot; manual reload; FOV preset 105 saves to localStorage, applies live and restores after reload; pause/resume/restart/quit; scoreboard, gore and results paths remain from v1.
  - **Mobile (844×390, DPR 2, touch):** auto touch detection; nipplejs joystick moves/sprints; right-side drag turns; hold FIRE spends ammo; hold AIM gives ADS with FOV 78 and no scope overlay; empty mag auto-switches to scope-capable sniper; hold SCOPE gives scope overlay; JUMP lifts the player; SWAP cycles to P-9; pause/resume without pointer lock; fullscreen toggles on/off and the button label updates; no console/page errors.
  - **Reload animations:** deterministic frame capture at 8 progress points for all three weapons confirms magazine-out, spare-magazine insertion, support-hand follow, slide / charging-handle / bolt rack and settle. `docs/screenshots/reload.png` shows the SMG mid-reload.
  - **Layout QA:** desktop 1440×900 and touch 844×390 screenshots regenerated for menu, settings, how-to-play, countdown, gameplay, ADS, reload, scope, mobile pause and mobile scope.
  - **Deployed GitHub Pages smoke (production build):** title/assets load with zero console, page or network errors. Desktop at 1440×900, 1280×720 and 1920×1080; touch at 667×375 (iPhone SE landscape), 844×390 and 1024×768 (tablet). Production DOM checks confirm countdown, default SMG, FIRE ammo drain, SMG ADS without scope overlay, SWAP → Longshot scope, FOV 105 persisted across reload, SMG → Longshot auto-switch under sustained fire, pause/resume, fullscreen toggle (fs true/false + label), joystick movement (before/after frame diff), and no horizontal overflow. Touch layout audit: no overlap between health, ammo, scoreboard, action cluster, fullscreen (centered, 0 px offset) or joystick; the phone-SE deploy button stays on-screen. The small-screen pass moved the touch ammo readout below the health card and lowered the touch banner so it clears the scoreboard.
- Visual QA at 1440×900, 1280×720, 1920×1080 desktop and 667×375, 844×390, 1024×768 touch; screenshot set in `docs/screenshots/`.
- FPS in headless Chrome: about 60 fps for 5v5 and ~55 fps for 10v10 at 1440 × 900 (v1 baseline).

## Known limits / tuning notes

- Single-player only. No online multiplayer, matchmaking, LAN, accounts or backend.
- Two TDM maps plus the Spooky House zombie map. TDM carries three weapons; Zombie Survival adds a four-weapon shop (pistol, SMG, shotgun, LMG). There is no bomb mode, player melee, grenades, vehicles, killcam or spectator mode.
- **Touch supports Chromium-based mobile browsers** (tested with headless Chrome mobile emulation at 667×375, 844×390 and 1024×768). Safari/Firefox are not part of the acceptance baseline. iOS Safari does not expose element fullscreen on iPhone, so the FULLSCREEN button hides itself there; rotate the device manually.
- **Zombie Survival scope**: one mini-boss type (the brute), no barricade/repair system, no revive or co-op, and runs are not saved. Pause/resume does not persist a run across page reloads. Append `?debug=1` to the URL to expose the game and store on `window` for manual inspection.
- No gamepad support. Desktop is keyboard + mouse only.
- Bot AI is a lightweight tactical layer, not a squad-command simulation: bots do not throw grenades or use voice, occasionally bunch up, and pathing is limited to the baked nav grid.
- **Round length note**: with aggressive 5v5 bot squads, the default first-to-30 match often ends by kills in around a minute of bot fighting. Use the setup screen to raise the kill limit (45/60), lengthen the timer, lower difficulty or reduce team sizes if you prefer longer rounds.
- **ADS appearance**: P-9 and Rattler iron sights use stylised low-poly models, not high-fidelity sight pictures; the crosshair collapses to a center dot while aiming.
- **Mobile HUD**: the desktop bottom-right loadout panel is compacted into a floating top-left ammo readout on touch so the action cluster and fullscreen button have room.
- Tested on Chrome/Edge (headless Chromium, Chrome on macOS) and Chromium mobile emulation. Safari and Firefox are not part of the acceptance baseline.

See [requirements](docs/requirements.md) and [iteration plan & status](docs/iterations.md). More screenshots are in [docs/screenshots](docs/screenshots).

## Credits

- three.js (MIT), React (MIT), Vite (MIT), TypeScript (Apache-2.0), Vitest (MIT), nipplejs (MIT).
- Lilita One and Nunito font files via Fontsource (SIL Open Font License 1.1).
- Game design, code, procedural art, audio synthesis and copy: built for this project.
