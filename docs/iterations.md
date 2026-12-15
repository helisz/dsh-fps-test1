# FROSTBITE — Iteration Plan & Delivery Status

Delivery followed the agreed order: **make it run → make it fun → make it look right → make it stable → make it mobile and shareable**. Each phase produced a runnable increment. This document records what was delivered and the verification status through **v1.1**.

| Phase | Scope | Status |
|---|---|---|
| 0 — Scaffold & UI shell | Vite/React/TS/three setup, docs, app shell, state bridge, main menu shell | ✅ Done |
| 1 — First-person movement & greybox map | Pointer lock, WASD/look/jump/sprint, collision, ramps, greybox arena, pause | ✅ Done |
| 2 — Weapons & feel | Three weapons, firing, switch, reload, recoil, bloom, scope, viewmodels, hit feedback, sounds | ✅ Done |
| 3 — Bot AI & full match loop | A*, bot state machines, difficulty, respawn, score/timer, feed, scoreboard, results, squad setup | ✅ Done |
| 4 — Cartoon art & map polish | Procedural world art, snow troopers, animations, gore, viewmodels, scope, UI styling, VFX | ✅ Done |
| 5 — Complete UX, performance & delivery (v1.0) | Menus, pre-game settings, persistence, results, QA, README, production build | ✅ Done |
| 6 — Touch, weapons & presentation update (v1.1) | Mobile joystick/buttons/fullscreen, SMG default + auto-switch, ADS, CS2 reloads, FOV presets, 3 s countdown, no-background loadout HUD, GitHub Pages | ✅ Done |

## Phase 0 — Foundation

- Created project scaffold, TypeScript/Vite configuration, docs and source layout.
- Defined shared types, weapon/difficulty data, initial snapshots and the external React store.
- Built the English menu shell, settings controls and design system.
- **Exit evidence:** project builds; menu and canvas render.

## Phase 1 — First-person movement and arena

- Pointer lock capture/release, explicit Esc pause, resume flow, pointer-lock error handling.
- WASD movement with acceleration/damping, sprint, jump, gravity, step-up allowance, collision pushing and arena bounds.
- Head-bob, landing kick, FOV change while sprinting, death camera.
- Final arena layout blockout: spawn pockets, ramps, plateau and ice bastion, left/right lanes, cover and spawn pads. Collision boxes are shared with the nav build.
- **Exit evidence:** automated headless checks for movement, collision stops, mouse look, ramp climb, jump and pause/resume; nav tests cover spawn connectivity and ramp access.

## Phase 2 — Weapons, hit model and sound

- Data-driven pistol/SMG/sniper; semi-auto, full-auto and bolt-action modes; unlimited reserve ammo; reloads and swaps.
- Head-sphere/body-box hits, world ray blocking against cover/plateau/ramps, damage, headshot multipliers, death handling.
- Recoil and bloom, movement/jump spread, scoped spread, scope FOV/look sensitivity, crosshair spread synced to cone.
- First-person weapon models with gloved arms, outlines, idle/bob/sway/recoil/sprint/switch animation, muzzle flashes.
- Procedural WebAudio for gunshots, bolt/reload clicks, footsteps, hit markers, kills, damage, ambience and match jingles.
- **Exit evidence:** controls QA confirms ammo decrement, auto-burst, reload, switch, scoping; combat QA confirms headshot and body hits and kill feed.

## Phase 3 — Bots and the match loop

- Walkable nav grid (0.8 m cells) over the real collision + height data, A* with diagonals, step checks, corner-cut prevention and string pulling.
- Bot roles and weapon mixes with capped sniper counts; lanes; advance goals, target memory, chase, strafing, hold positions, bursts/timed fire, reloads, reaction and accuracy by difficulty, distance-scaled accuracy.
- Scoring, 3 s respawns, kill feed, scoreboard rows, first blood, timer warnings, score/time end conditions, stats and MVP.
- Pre-deploy squad sizes, presets, difficulty, kill and time limits; 1v1/3v3/5v5/10v10 verified.
- **Exit evidence:** 1v1, 5v5 and 10v10 browser sessions; natural bot-only 5v5 matches run to the kill limit; kill-limit and time-expiry endings both observed; player headshot kill, player death overlay and respawn verified.

## Phase 4 — Art pass and gore

- Snowy toon arena: textured snow, icy plateau/paths, ramps with readable treads, central bastion, crates, snowbanks with ice inlays, crystal pillars, cliff walls with snow caps, banners, spawn pads, pines, mountains, snow and lighting/tonemapping pass.
- Procedural snow-trooper rigs with walk swing, bob, outlines and death fall; corpses stay until respawn.
- Particle system (instanced), tracers, impact puffs, blood bursts/chunks, blood pools, flash sprites.
- SVG screen blood splats + damage flash + low-health vignette; headshot and kill popups; death overlay copy and animation.
- UI pass: menu, panels, tabs, settings, HUD panels, score pill, kill feed, hitmarkers, scope, death, pause, results and responsive styles.
- **Exit evidence:** screenshots in `docs/screenshots/`; gore and live gore-off toggling verified.

## Phase 5 — Complete experience, performance, delivery (v1.0)

- English copy throughout; pre-game and in-pause settings; persistence; results stats.
- QA scripts (headless Chrome) for controls, combat, gore, pause, results, 1v1, 10v10, pointer-lock failure and production preview.
- Performance: DPR cap 1.5, instanced particles, one toon gradient texture, static scene geometry; measured headless FPS ~60 (5v5) and ~55 (10v10) at 1440×900.
- README, requirements and this delivery document; curated screenshots.
- **Exit evidence:** `npm test` 13/13, `npm run build` passes, production preview smoke passes, dev server running at `http://127.0.0.1:5173/`.

## Phase 6 — Post-v1 update (v1.1)

User feedback after v1.0 drove one combined iteration:

### 6A — Mobile touch adaptation
- Added `nipplejs@1.0.4`; `InputManager` now merges keyboard/mouse with virtual movement axes, virtual sprint, look-drag deltas, virtual mouse buttons and virtual key presses.
- `Game.setTouchMode()` bypasses pointer lock for touch: deploy does not request capture; resume works without capture; pointer-lock handlers are guarded; visibility loss auto-pauses. Touch detection uses `(pointer: coarse)` / hover-less touch and supports `?touch=1` / `?touch=0` overrides.
- New `TouchControls` overlay: left nipplejs stick (full tilt engages sprint), right-side pointer-captured look zone, hold FIRE, hold AIM/SCOPE, SWAP, RELOAD, JUMP, top-right pause, and a **centered bottom FULLSCREEN toggle** (Fullscreen API + WebKit fallback, hides when unsupported).
- Mobile layout: rotate-to-landscape prompt, compact touch HUD (health + no-background ammo readout top-left, scores/time center, kill feed and weapon slots hidden), compact landscape main menu and pause/results layouts, safe-area insets and `viewport-fit=cover`.
- How-to-play, deploy hints, pause copy and control hints are touch-aware and remain English.
- **Exit evidence:** headless Chrome mobile emulation (844×390, DPR 2, touch): auto-detection; joystick moved the player 3.47 m and auto-sprinted (FOV 92); drag look turned yaw; hold FIRE spent ammo; hold AIM gave FOV 78 with no scope overlay; empty SMG auto-switched to sniper; hold SCOPE gave FOV 26 + overlay; JUMP raised y; SWAP reached P-9; pause/resume worked without pointer lock; FULLSCREEN toggled on/off and relabeled; no console/page errors.

### 6B — Weapons: default primary, auto-switch, spread, ADS, reloads
- **Default primary:** `DEFAULT_PRIMARY_WEAPON = 'smg'`; initial snapshot, player reset and weapon reset all use it. Player deploys with 30 Rattler rounds; sniper remains slot 3.
- **Empty-magazine auto-switch:** removed the old auto-reload timer. After a shot empties the active magazine (or firing is attempted at zero), the next loaded weapon in `pistol → smg → sniper → pistol` is drawn; if all are empty, the current weapon reloads. Manual reload and explicit switching are unchanged.
- **Spread:** reduced hip-fire/moving/jump/bloom values for all three weapons (e.g. Rattler standing 0.0065 rad, moving 0.011; P-9 0.0032/0.007; ADS 0.0038/0.0065 and 0.0018/0.004). Sniper unscoped spread stays wide (0.028/0.04) so it remains a scope-first weapon.
- **ADS:** right mouse / touch AIM now aims all three weapons. P-9 (FOV 80) and Rattler (FOV 78) raise into iron-sight poses and zoom relative to base FOV (base × 80/90, base × 78/90); Longshot keeps its fixed 26° scope. ADS tightens spread, scales look sensitivity (0.85/0.82/0.32), slows movement (0.90/0.87/0.56) and lowers viewmodel bob/sway. HUD collapses crosshair bars to a dot and shows AIMING; **only the Longshot shows the scope overlay**.
- **Reload animations:** weapon models expose tagged parts (`magazine`, hidden `magazineSpare`, `slide`, `bolt`, `leftArm`, `rightArm`). `ViewModel` runs per-weapon timelines (tilt/lower, old mag drops, spare rises/seats, support hand follows, slide/charging handle/bolt racks, settle) plus a raised reload pose so the action is visible. `reload.png` captures the SMG mid-insert; deterministic captures across 8 progress points confirmed part positions for all three weapons.
- **Exit evidence:** desktop QA: spawn weapon `smg` with 30 rounds; SMG ADS scoped=true, FOV 78, no scope overlay, `is-ads` crosshair, vModel visible; sniper scoped=true, FOV ~26, overlay present, vModel hidden; empty SMG → Longshot; reload bar and viewmodel frames verified. Mobile QA covered the same ADS/scope/auto-switch paths.

### 6C — Presentation, countdown, FOV, persistence, deployment
- **FOV:** option kept and expanded to **60–120°** with 75/90/105/120 presets. Saved with all settings in `frostbite:prefs:v1`; applied live to the main camera, confirmed to survive reload (105° test).
- **localStorage:** settings and setup were already persisted; the note now explicitly states they are saved to localStorage; FOV preset change verified in storage and after page reload.
- **3-second countdown:** `countdownRemaining` in `Game`; tick freezes the clock, player movement/combat and bots; camera look is allowed; HUD shows "SQUADS DEPLOY IN" + 3/2/1 with pulse animation and WebAudio beeps; countdown end emits FIGHT! and starts the match. Applied at every match start. Bot aggro grace moved to 1.25 s after FIGHT and player start shield to 1 s.
- **Loadout HUD:** removed the bottom-right panel background/border/shadow/backdrop blur; increased text shadows, ammo size, weapon silhouette contrast and active slot styling. Touch uses a compact no-background version top-left.
- **GitHub Pages:** relative Vite base (`./`), relative favicon path, `public/.nojekyll`, and `.github/workflows/deploy.yml` (Node 22, `npm ci`, build, configure/upload/deploy Pages). Target repo: `https://github.com/helisz/dsh-fps-test1.git`; live URL `https://helisz.github.io/dsh-fps-test1/`.
- **Exit evidence:** countdown QA (movement/ammo unchanged during 3→2→1, bots static, timer 5:00; FIGHT! at 0; movement begins after GO); fullscreen QA; screenshot set regenerated; `npm test` 14/14; `npm run build` passes.

### 6D — Deployed-site verification & responsive polish
- Pushed commit `4d41ed6` to `main`; GitHub Actions run [49593832229](https://github.com/helisz/dsh-fps-test1/actions/runs/49593832229) completed successfully (build + deploy). Live site: https://helisz.github.io/dsh-fps-test1/.
- Production smoke across desktop 1440×900 / 1280×720 / 1920×1080 and touch 667×375 / 844×390 / 1024×768: no console, page, HTTP or failed-request errors; no horizontal overflow.
- Production DOM checks confirmed countdown, default SMG, hold-FIRE ammo drain, SMG ADS (`is-ads`, no scope overlay), SWAP → Longshot scope, FULLSCREEN toggle + label, pause/resume without pointer lock, SMG → Longshot auto-switch under fire, FOV 105 localStorage persistence after reload, and joystick movement via before/after frame diff.
- Layout audit found and fixed two small-screen issues: the touch ammo readout overlapped the bottom of the health card, and the touch banner could clip the scoreboard during its entrance animation. Ammo readout moved to `top: 78px` and touch banner to `top: 74px`; overlap checks now pass at 667×375, 844×390 and 1024×768. Mobile docs screenshots regenerated.
- **Exit evidence:** live site returns 200 with hashed assets and favicon loading; touch controls, fullscreen, ADS/scope, SWAP and pause/resume all function on the deployed production build; responsive overlap checks clean.

## Verification checklist (final v1.1)

- [x] 5v5 default creates 9 bots (4 blue allies + 5 red enemies) and includes the player on blue.
- [x] Team sizes can be changed in setup; 1v1 fields 1 enemy bot; 10v10 fields 19 bots.
- [x] WASD, mouse look, jump, sprint, collision, ramps and plateau.
- [x] Pistol, SMG and sniper fire modes; head/body damage; headshot popup/feed; reload; switch.
- [x] Default weapon is Rattler SMG; empty magazine auto-switches to the next loaded weapon; all-empty reloads.
- [x] Right-click/ADS: P-9 and Rattler iron sights + slight zoom + no scope overlay; Longshot scope overlay and zoom.
- [x] All three reload animations show magazine out/in and slide/charging-handle/bolt rack.
- [x] Touch: joystick, look drag, FIRE, AIM/SCOPE, RELOAD, JUMP, SWAP, pause, fullscreen; resume without pointer lock; portrait rotate prompt.
- [x] 3-second countdown gates movement, firing, bots and match clock; 3→2→1→FIGHT; no countdown on resume.
- [x] FOV 60–120 with presets; settings persist across reload in localStorage.
- [x] Bottom-right loadout background removed; content remains readable; mobile compact HUD.
- [x] Bot AI navigates, engages, respawns; natural match ends; scoreboard/stats consistent.
- [x] Time-expiry results, Play Again, pause Restart and Quit to menu.
- [x] Gore default on; toggle removes decals and blood UI.
- [x] English UI; desktop keyboard + mouse and mobile touch.
- [x] Production build (`base: './'`) passes; GitHub Pages workflow configured.
- [x] No runtime network calls; all assets procedural/bundled.

## Known follow-ups / tuning backlog

- Touch tested in headless Chromium mobile emulation at 667×375, 844×390 and 1024×768, plus desktop `?touch=1`; physical-device and iOS Safari testing still recommended. iPhone Safari hides the fullscreen button (no element fullscreen API).
- Visible weapon silhouettes, iron-sight frames and animations are stylised low-poly approximations of CS2-style choreography rather than weapon-specific frame-accurate copies.
- Fast 30-kill 5v5 rounds (roughly one minute of bot fighting). Lengthen with 45/60 kills, longer timer, lower difficulty or smaller squads; balance lives in `src/game/config.ts`.
- Bot tactics are intentionally light: no grenades, no squad commander, occasional clumping at chokepoints.
- No quality presets/performance toggle; DPR is capped, shadows use a fixed 2048 map.
- Safari/Firefox are not part of the acceptance baseline; no gamepad support.
- Additional maps, weapons, modes and networked play remain outside scope.
