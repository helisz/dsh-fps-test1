# FROSTBITE — Requirements (v1.1, confirmed)

Status: **confirmed and implemented** (single-player browser FPS, desktop + touch).  
Working title: FROSTBITE / Ice Arena.  
Baseline confirmed in v1.0: **English UI**, **cartoon gore/blood enabled**, **all match/player settings configurable before starting**.  
Iteration 2 additions: **mobile touch controls + fullscreen**, **default primary + auto-switch on empty magazine**, **moderate spread**, **FOV option + presets**, **CS2-style reload animations**, **localStorage persistence**, **iron-sight ADS for P-9/Rattler (no scope overlay)**, **3-second pre-match countdown**, **no-background loadout HUD**, **GitHub Pages deployment**.

## 1. Product

A self-contained, single-player first-person team-deathmatch game in a browser. React + TypeScript + Vite + three.js. One original snow/ice map inspired by the small, fast “iceworld” format rather than replicating CS assets or its exact layout. Playable on desktop with keyboard/mouse and on touch devices in landscape. Deployed as a static site to GitHub Pages.

## 2. Gameplay rules

| Item | Requirement |
|---|---|
| Mode | Single-player Team Deathmatch (TDM) with bots; blue = player + friendly bots, red = enemy bots |
| Default squads | 5v5 = **you + 4 allied bots vs 5 enemy bots** = 9 bots total |
| Squad sizes | Each team 1–10. Blue includes the player. Presets 1v1 / 3v3 / 5v5 / 10v10; steppers in the pre-game setup |
| Win condition | First team to the kill limit (default 30) or the higher score when time (default 5:00) expires. Tie at time = draw. |
| Pre-match countdown | **3.0 s at every match start** (new match, restart, play again). Camera look is allowed; movement, weapons, bots and the match clock are frozen. HUD shows 3 → 2 → 1 with beeps; **FIGHT!** banner releases the round. |
| Respawn | 3 seconds after death, at a free team spawn pad. Health and magazines refill. |
| Friendly fire | Off. Shots pass through teammates. |
| Health | 100 for player and bots. No health regeneration; health resets on respawn. |
| Spawn safety | After FIGHT, bots do not acquire/shoot targets for **1.25 s**; player has a **1 s** spawn shield at match start and **1 s** after respawn. |
| Difficulty | Easy / Normal / Hard; default Normal. Only AI behaviour changes (reaction, aim error, sight range, burst discipline, move speed); health and damage are unchanged. |
| Bots | Blue allies + red enemies; loadout mix of pistol, SMG and sniper (sniper count capped). Bots navigate, aim, fire in bursts/timed shots, strafe, chase, reload and respawn. |

## 3. Weapons and controls

All three weapons are carried simultaneously; magazine limited, reserve ammo unlimited (shown as ∞). Head and body hitboxes. Hitscan, no projectile drop.

| Weapon | Fire mode | Mag | Body / head damage | Hip-fire cone (rest / moving) | ADS / scope | Reload |
|---|---|---:|---|---|---|---|
| P-9 Sidearm | Semi-auto | 12 | 30 / 60 | 0.18° / 0.40° | Iron sights: FOV 80° at base 90°, 0.10° / 0.23°, move ×0.90, sens ×0.85 | 1.25 s |
| Rattler SMG | Full-auto | 30 | 18 / 27 | 0.37° / 0.63° | Iron sights: FOV 78° at base 90°, 0.22° / 0.37°, move ×0.87, sens ×0.82 | 1.70 s |
| Longshot 90 | Bolt-action | 5 | 100 / 150 | 1.60° / 2.29° | Sniper scope: fixed FOV 26°, 0.02° / 0.34° standing, move ×0.56, sens ×0.32 | 2.35 s |

- **Default primary:** the player deploys holding the Rattler SMG. The P-9 and Longshot remain available via 1/2/3, wheel or the touch SWAP control.
- **Empty-magazine auto-switch:** when the active magazine hits zero after a shot (or fire is attempted at zero), the next loaded weapon in `pistol → smg → sniper → pistol` order is drawn automatically. If every magazine is empty, the current weapon starts reloading. Manual reload and weapon switching remain available.
- **Aim down sights (ADS):** right mouse (desktop) or hold AIM/SCOPE (touch) aims all three weapons. P-9 and Rattler use iron sights with a slight zoom; the Longshot opens the full scope overlay. **Iron sights must not show the sniper scope overlay.** ADS reduces spread, bloom impact and movement speed, and scales look sensitivity. P-9/Rattler ADS FOV scales with base FOV (`base × 80/90` and `base × 78/90`); Longshot scope stays fixed at 26°.
- **Spread:** hip-fire, moving, jumping and bloom cones are intentionally moderate (values above; bloom adds up to 0.011 rad for the P-9 and 0.019 rad for the Rattler). Crosshair gap is derived from the live cone.
- **Reload animations (CS2-inspired):** each weapon has a per-weapon timeline: tilt/lower the gun, old magazine drops, support hand follows, hidden spare magazine travels in and seats, slide (P-9), charging handle (Rattler) or bolt handle (Longshot) racks, then the gun settles. Left/right arms and magazine parts are tagged and animated independently.
- **Bolt-action:** the Longshot has a slow follow-up interval (1.08 s). No post-shot bolt animation is required beyond recoil; the reload timeline racks the bolt.
- **Recoil, movement spread, jump spread, sprint spread penalty, reload timing and switch times** are implemented.
- **Desktop controls:** WASD, mouse look, left click fire, right click aim/scope, Shift sprint, Space jump, 1/2/3/wheel switch, R reload, hold Tab scoreboard, Esc pause. No crouch, prone, lean or melee.
- **Touch controls:** nipplejs left joystick (push nearly full forward to sprint), right-side drag look, hold FIRE, hold AIM/SCOPE, SWAP, RELOAD, JUMP, pause button and a centered FULLSCREEN toggle near the bottom. Pointer lock is bypassed in touch mode; resume works without capture.

## 4. Map

- One original map, **Frostbite**: 60 × 40 m playable area, mirrored layout.
- Two spawn pockets at ±Z, each protected by low snow bunkers.
- Central raised ice plateau (1 m) with ramps north and south, a large ice bastion on top that blocks the direct spawn-to-spawn centre line, and tall ice walls flanking it.
- Left/right flank lanes with wooden crate stacks, snow barriers, crystal pillars and outer-lane cover.
- Team banners on the perimeter and side walls, spawn pads, icy approaches, snow particles, fog, low-poly mountains and pines, stylised sky.
- No environmental hazards, fall damage, destructibles or ice-sliding physics.
- Collision, bullet raycasts and bot navigation are derived from the same geometry data.

## 5. UX and settings

- **English UI** throughout; all copy and error messages are English.
- Flow: main menu → setup/settings/how-to-play → deploy → 3 s countdown → HUD → pause/settings → results → play again or main menu.
- **Pre-game setup:** squad sizes + presets (1v1/3v3/5v5/10v10), difficulty, kill limit (15/30/45/60), time limit (3/5/8/10 min).
- **Settings (main menu + pause):** mouse sensitivity, **FOV 60–120° with 75/90/105/120 quick presets**, master volume, gore & blood toggle. All options — including squad setup and FOV — persist to `localStorage` under **`frostbite:prefs:v1`** and restore on reload.
- **HUD:** health, ammo/reserve, weapon name, dynamic crosshair, hit marker, scope overlay, team scores, timer, kill feed, kill/headshot popups, banners, death overlay with respawn countdown, hold-Tab scoreboard, and a 3-2-1 countdown overlay. The bottom-right loadout UI has **no panel background**; content uses deep text shadows, a bright weapon silhouette and higher-contrast weapon slots.
- **Touch HUD:** compact health card at top-left with the no-background ammo readout beneath it (clear gap, no overlap), scores/time top center, pause top right, joystick bottom left, action cluster bottom right, FULLSCREEN centered at the bottom. Touch banners sit below the scoreboard. Desktop weapon slots and kill feed are hidden; rotate prompt covers portrait orientation.
- **Pause:** resume (re-captures mouse on desktop; no pointer lock on touch), restart match, quit to menu, live settings.
- **Results:** victory/defeat/draw, score, end reason, duration, personal stats (kills, deaths, K/D, accuracy, headshot kills, damage), MVP, grouped scoreboard, play again / main menu.
- **Pointer-lock failures** degrade to a visible pause reason instead of crashing. Pausing also works via explicit Esc handling when the browser does not release capture. Right-click context menus are suppressed during play.
- **Fullscreen:** centered bottom button on touch enters/exits fullscreen through the Fullscreen API (WebKit fallback). If unavailable (e.g. iPhone Safari), the button is hidden.
- **GitHub Pages:** production build uses relative base paths; a GitHub Actions workflow builds and deploys `dist` on pushes to `main`.

## 6. Art and audio

- Cartoon style: chunky low-poly forms, toon/stepped shading, thick inverted-hull outlines on characters and weapons, saturated winter palette, bold display typography.
- Q-style snow troopers: blue vs orange-red teams, white fur helmets, goggles, team jackets, backpacks and snow bedrolls. Procedural walk cycles and a death fall.
- First-person viewmodels with sway, bob, recoil, sprint lowering, weapon swap, ADS iron-sight pose, reload choreography, muzzle flashes and sniper scope. ADS tucks the support arm out of the sightline and raises the gun; magazine/spare/slide/bolt parts are tagged for reload animation.
- **Gore (on by default):** headshot/body blood bursts, chunks, blood pools/splats, blood pool under corpses, screen splatter and damage flash, blood-coloured health feedback. Gore can be disabled, removing pools/decals and HUD blood overlays.
- All models, materials, textures and effects are generated in code. All sound is synthesized with WebAudio (including countdown beeps). Fonts are bundled open-source font files. No runtime network requests.

## 7. Explicitly out of scope

- Online multiplayer, matchmaking, LAN, backend, accounts.
- Bomb defusal, economy/buy menu, round-based elimination, grenades, melee, weapon pickup/drop, killcam, spectator.
- Additional maps or a map editor.
- Gamepad support; native mobile app packaging.
- Progression, skins, achievements, leaderboards.
- High-fidelity/photo-real gore; gore is intentionally stylised.
- Full parity testing on Safari/Firefox; Chromium desktop + mobile emulation is the acceptance baseline.
- iOS Safari element fullscreen (the button hides when unsupported).

## 8. Technical requirements and quality bar

- React 19 + TypeScript + three.js + Vite; nipplejs for the touch joystick.
- React only for UI/overlays; a dedicated `Game` class handles the frame loop, input, pointer lock, countdown, physics, bots, world and effects. No `@react-three/fiber`.
- Desktop Chrome/Edge baseline, WebGL 2, hardware acceleration; touch Chromium baseline in landscape.
- Target 60 fps at 1080p class displays; render pixel ratio capped at 1.5.
- Prefer static procedural assets; no heavy post-processing.
- `npm run typecheck`, `npm test` and `npm run build` must pass. Browser QA with headless Chrome covers the flows listed in the iteration document, including mobile emulation, fullscreen, countdown, ADS, auto-switch, reload frames and FOV persistence. The deployed Pages build is re-tested across desktop (1440×900, 1280×720, 1920×1080) and touch (667×375, 844×390, 1024×768) viewports.

## 9. Acceptance summary

- Default launch produces a 5v5 match with 9 bots; setup allows 1v1 through 10v10 and changes take effect on the next deploy.
- Every match starts with a working 3-second countdown; no movement/firing/bot action/match clock advance occurs until it ends.
- Player deploys with the Rattler SMG; emptying a magazine auto-switches to the next loaded weapon; all-empty falls back to reloading.
- Right-click/ADS gives P-9 and Rattler iron sights with slight zoom and tighter spread, **without** the sniper scope overlay; Longshot shows its scope overlay.
- All three weapons show magazine swap + rack reload animations; support-hand and magazine parts are visible during the sequence.
- Touch devices get joystick + look zone + FIRE/AIM/SCOPE/RELOAD/JUMP/SWAP/pause + centered FULLSCREEN; pause/resume work without pointer lock; portrait gets a rotate prompt.
- FOV slider (60–120) and presets work live and persist with all other settings across reload.
- The bottom-right loadout panel has no background and remains readable over the scene; touch uses a compact no-background readout.
- Player can move/look/jump around the arena, use all three weapons, reload, switch, kill bots (headshots count) and be killed/respawn correctly; matches end by kill limit/timer; results, play again and menu work.
- GitHub Pages workflow and relative Vite base are configured; the site is deployable at the repository's Pages URL.
