# FROSTBITE

*Winter does not forgive.*

A single-player browser FPS built with React, TypeScript, three.js, and Vite. Two modes, three maps, five guns, three TDM classes, throwables and skills, desktop and touch controls, and a compact mobile-first interface.

**Live demo:** https://helisz.github.io/dsh-fps-test1/

**Android APK:** https://helisz.github.io/dsh-fps-test1/capacitor/frostbite-android.apk

## Play

Desktop needs Chrome or Edge with WebGL 2 and a mouse and keyboard. Touch play is supported on landscape Chromium-based tablets and phones. Node.js 22.12+ is only required for local development.

The signed Android APK is a Capacitor shell around the live demo. It needs Android 7.0+ and an internet connection, and opens in immersive landscape fullscreen. Build and signing notes are in [capacitor/README.md](./capacitor/README.md).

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
- **Map selection:** the left column is headed **MAP LIST** and contains only maps for the selected mode; the right column is headed **GAME OPTIONS** and holds one dark-blue frosted panel. TDM shows Difficulty, team-size rows, squad presets, and kill/time limits; Zombie shows Difficulty. TDM defaults to Normal, 5v5, 60 kills, and 5 minutes; its kill limits are 15/30/45/60/90/120, and **RESET DEFAULTS** at the bottom restores Normal, 5v5, 60 kills, and 5 minutes without changing the selected map. All options are visible at once.
- **TDM class selection:** **DEPLOY**, **RESTART**, and **PLAY AGAIN** open the class picker before the countdown. It lists Assault, Support, and Recon with their guns, throwable, skill, cooldown, and a short description. Confirm to start the match; Back returns to the screen underneath. The chosen class is remembered.
- **Deploy:** confirming a TDM class, or pressing **DEPLOY** in Zombie, starts a three-second deep-blue fade showing the mode and map. Movement, weapons, bots, throwables, and objective clocks stay frozen; the normal HUD and touch controls appear when the fade ends.
- **In-game class change:** TDM has a class button just left of the pause button on touch, a `B` shortcut on desktop, and **CHANGE CLASS** in the pause menu. Opening the picker pauses the match. The selection is pending and only takes effect on the next respawn; the current life keeps its guns, throwable, and skill. The HUD shows **NEXT LIFE: CLASS** while a change is pending.
- **TDM death camera:** while down, the camera moves to a collision-safe third-person view behind the bot that scored the kill and follows that bot as it moves. Self-kills and Zombie deaths keep the body-fall camera. Respawning restores the first-person view.
- **Pause:** **RESUME** sits in the same action row as **RESTART** and **QUIT**, right-aligned. The pause panel also shows the current class and a **CHANGE CLASS** button. Settings are always visible.
- **Results:** TDM always shows the full scoreboard; Zombie runs show their run summary. TDM results put **MAP SELECT**, **MENU**, and **PLAY AGAIN** in one right-aligned row, with **PLAY AGAIN** rightmost; **RETRY** for Zombie stays fixed at the bottom-right, and **MENU** returns to the title screen. **MAP SELECT** reopens the map-selection/DEPLOY screen with the current mode, map, and match options still selected; Back goes to mode selection.

## Modes and maps

| Map | Mode | Size | Description |
|---|---|---:|---|
| Ice Arena | Team Death Match | 60×40m | A frozen rink funnels every fight around its central fountain. |
| Italian Town | Team Death Match | 72×48m | A wide sunlit piazza connects the harbor quay to the castle ramps. |
| Spooky House | Zombie Survival Night | 24×18m | A dark manor hides narrow rooms, boarded windows and blind corners. |

### Team Death Match

Blue (you plus friendly bots) fights red bots. The default is 5v5; team sizes range from 1v1 to 10v10 with presets for 1v1, 3v3, 5v5, and 10v10. The match ends at the kill limit or when the timer expires, and the higher score at the end of the timer wins.

Each TDM life uses one class. Slots 1 and 2 are the class's actual guns, slot 2 is the spawn weapon, the class throwable sits on `G` (slot 3 in the loadout row), and slot 4 is the class skill:

| Class | Slot 1 | Slot 2 (spawn) | Throwable | Skill (cooldown) |
|---|---|---|---|---|
| Assault | Rustbore 12 | Rattler SMG | Frag Grenade ×1 | Adrenaline (15s) |
| Support | P-9 Sidearm | M250 Butcher | Frag Grenade ×2 | Ammo Cache (15s) |
| Recon | P-9 Sidearm | Longshot 90 | Flashbang ×1 | Mark (20s) |

Difficulty changes bot behaviour, not player health or damage. Bots are assigned a random class at spawn and again on respawn; a bot fields its class's slot-2 gun and uses that class's throwable and skill.

### Characters

- **Blue team — spec ops:** dark charcoal tactical suit and plated armor, full helmet with side antenna and headset, covered face mask with a narrow glowing blue visor, bright blue harness straps, thigh straps, knee pads and boots. No exposed skin.
- **Red team — desert ranger:** tan rolled-sleeve shirt and trousers, dark four-pouch chest rig, spiky black hair with a red headband and tails, exposed face with earpiece, sand poncho with red geometric trim, red belt pouches and wrist wraps, light brown boots.
- **Zombies:** **Walker** in a torn grey-brown work shirt with rope belt, mismatched hollow eyes and glowing shoulder/back pustules; **Runner** — visibly thinner, red `27` tank top, exposed ribs, glowing orange veins, bandages and sneakers; **Spitter** — bloated glowing green acid throat/chest sac over a stained yellow apron, dripping acid pustules; **Butcher / Brute** — a huge 2.9m boss with red eyes, blood-stained apron, chains, cleaver, spiked bracers and back pustules, who breaks in through the front door.

### Zombie Survival Night

You are the only survivor in Spooky House and have one life. Eight windows and the boarded front entrance are entry points. Walkers, runners, spitters, and a brute every fifth wave attack the house, and the exterior graveyard is out of bounds.

Two seconds after the last zombie falls, a 1.5-second fade to dark shows **WAVE X COMPLETE**, then the shop opens. Spend points on weapons, reserve ammo, and health, then start the next wave; starting it plays a 1.5-second fade back in showing **WAVE X START**. Kills and wave clears pay points; the wave-clear bonus is 50 + 25 × wave. Spitter goo collides with walls and furniture along its arc, splashes there, and cannot damage the player through cover; the splash also checks line of sight to the player.

- Shop order and prices: Rustbore 12 500, Rattler SMG 800, M250 Butcher 1800.
- Ammo refills: P-9 50, Rattler 90, Rustbore 125, Butcher 200.
- Health refill: +100 for 100 points.
- Zombie difficulty scales wave size, enemy health, damage, and speed.
- Zombie does not use TDM classes, throwables, or skills; slots 1–4 remain its four owned guns.
- Press F1 to draw bullet hitboxes, player colliders, and out-of-bounds walls.

## Classes and abilities

- **Adrenaline (Assault):** restores 75 health to the caster and 50 health to living allies within 10m, capped at 100.
- **Ammo Cache (Support):** refills the caster's class magazines, reserves, and throwables. Living allies within 10m refill their current magazine. If a Support bot casts it, a nearby player also gains one grenade (up to the player's class maximum).
- **Mark (Recon):** marks all enemies alive at cast for 5 seconds, then fades over 3 seconds. Marked enemies get a red overhead dot that renders through walls and appears on the minimap. Marks drop if the enemy dies; enemies that respawn afterward are not marked. Only blue-team marks are visible to the player.
- Ally radius is 10 world units (the character model is about 1.75m tall; 10m is roughly 5.7 body heights). Ally effects ignore walls.
- Cooldowns start on activation, freeze while the match is paused, and reset on respawn. A pending class gets a fresh skill cooldown and throwable inventory when it becomes active.
- Skills are usable while alive; healing and refills are capped, and using a skill at full health still starts its cooldown.
- Activating a skill shows a top-centre callout: the effect is the large headline (`+75 HP`, `AMMO REFILLED`, `ENEMIES MARKED`) and the skill name sits smaller beneath it.

## Throwables

Both throwables use a three-second fuse, ballistic flight with floor/wall bounces, and trigger line-of-sight cover checks from the blast to the target. Friendly units are excluded. The player can damage or blind themselves at half effect; bots are not hurt or blinded by their own throwables.

- **Frag Grenade:** within 5m the base damage is 100; from 5m to 10m it falls linearly to 0; beyond 10m it does nothing. Self-damage is ×0.5, so a full-health player takes 50 at the centre. A lethal blast credits a kill, score, and feed entry with a grenade cause; a self-kill counts as a death but awards no enemy score.
- **Flashbang:** if the target is facing the blast within a 60° half-angle cone and has line of sight, targets within 5m get a 3s whiteout plus a 2s fade; targets from 5m to 10m get 1s plus a 1s fade; beyond 10m there is no effect. Self-duration is ×0.5 for both phases. Enemy bots are blinded for the full-white phase (no targeting or firing) and can be flashed by the player or blue bots; the player's screen whites out from enemy or self flashbangs. Blue-team flashbangs do not flash the player. A player facing the blast takes the self-halved durations.
- Throwables are used directly: desktop `G` throws the current class throwable and `4` activates the skill; touch uses the **FRAG / FLASH** and **SKILL** buttons immediately left of the weapon strip.

## Weapons and ammunition

| Weapon | Role | Magazine | Reserve bullets (TDM / Zombie) |
|---|---|---:|---:|
| P-9 Sidearm | Semi-auto sidearm | 12 | 48 / 96 |
| Rattler SMG | Full-auto SMG | 30 | 90 / 180 |
| Longshot 90 | Bolt-action sniper | 5 | 10 / 20 |
| Rustbore 12 | Shotgun | 6 | 24 / 48 |
| M250 Butcher | Light machine gun | 80 | 160 / 320 |

TDM class loadouts are listed above; the TDM shotgun fires eight pellets per trigger. Zombie Survival starts with the P-9 and unlocks the other weapons in the shop.

All five weapons now use cartoon wasteland models built from Three.js primitives with toon materials, black ink outlines and `CanvasTexture` decals; the shared kit is `src/game/cartoonGunKit.ts`.

- **P-9 pistol:** dark serrated slide with front/rear iron sights, orange front rail with hazard stripes and picatinny teeth, orange-to-cyan slide energy cell, khaki frame with warning/tally marks, bandage-wrapped grip with lanyard ring and key charm, and an extended dark magazine.
- **Rattler SMG:** orange handguard with hazard stripes and a ribbed vent block, angled bandaged foregrip, exposed toothed Picatinny rail with low-profile rear iron sights and a front sight ring, orange-to-cyan side cell, `PEW PEW` receiver, curved taped magazine with tally marks, bandage-wrapped grip, and a triangular skeleton stock. During a reload it cants to the right.
- **Rustbore 12 shotgun:** twin-tube barrel and under-barrel tube, slotted muzzle brake, orange ribbed pump with hazard stripes, exposed top rail with low-profile iron sights, skull-marked khaki receiver, four-shell side saddle, bandaged grip and khaki cut-out stock.
- **Longshot 90 sniper:** fluted heavy barrel with a boxy brake, orange handguard with hazard stripes and an angled foregrip, large khaki scope with a glowing cyan objective, side energy cell, warning marks, wide taped magazine with tally marks, and a bandaged thumbhole stock with a skull mark.
- **M250 Butcher HMG:** long perforated barrel shroud (dark plus orange sections), box brake, hazard-striped handguard, exposed brass belt feeding a hanging khaki ammo box, energy cell, `05` markings and wiring, iron sights, bandaged grip and heavy taped stock.

Each gun returns separate muzzle and reload parts (`slide`/`magazine`, `pump`, `bolt`/`magazine`, or `ammoBox`/`chargingHandle`) so the first-person recoil, reload and bot muzzle anchors work with the existing game logic. The pistol, SMG, shotgun and sniper cant outward to the right when reloading; the HMG stays level with no side cant and only lifts its barrel 30°, with the box magazine sliding straight down and back up from below.

Reserve ammo is counted as exact bullets. Zombie Survival doubles reserve capacity compared with the table's TDM values; magazine sizes are unchanged. The HUD and shop display `magazine / reserve` counts.

When the active magazine is empty, the weapon reloads automatically if reserve ammo remains. Only when a weapon has no magazine rounds and no reserve ammo does the game switch to another weapon with ammunition. Manual reload with R is also available whenever the magazine is not full and reserve ammo remains.

Reloading loads only the rounds needed to fill the current magazine and subtracts exactly that number from reserve. Rounds left in the magazine are never discarded. The reload choreography is CS2-inspired: magazine release, fresh magazine, slide or bolt rack, and settle. The support hand is anchored to the live magazine (or pump) while it is thrown out, caught and seated, instead of following a fixed screen-space offset, so the glove stays attached to the magazine throughout the swap.

Pistol, shotgun and HMG aim down iron sights and pull the gun in toward the body; in ADS the top of the gun rests on the crosshair line and never rises above it. The SMG keeps its side-held hip pose in ADS, simply moving closer and zooming the view. The Longshot uses a full scope overlay. Aiming tightens spread and slows movement, with one exception: the HMG takes 0.7s to raise and 0.7s to lower, and while it is still coming up its shots are heavily inaccurate (starting around 3× hip-fire spread and converging only at full aim). The HMG's hip-fire spread is also wider than the other guns. Gore effects are enabled by default and can be turned off in Settings.

## Minimap

- The minimap stays in the top-right of the desktop TDM HUD. By default it shows the player and friendly bots only; enemy blips are hidden.
- A Recon **Mark**, whether cast by the player or a blue bot, reveals the marked enemy blips on the minimap for the full 5s mark and its 3s fade.
- Through-wall red dots above marked enemies are rendered in the world, so they remain visible when the minimap is hidden. The mobile HUD has no minimap, but the red dots still appear.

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
| `C` | Cycle stance: stand → crouch → prone |
| `1` / `2` | Class guns: slot 1 short gun / slot 2 main gun |
| `G` | TDM: throw the class throwable; Zombie: unbound |
| `4` | TDM: use the class skill; Zombie: switch to slot 4 |
| `3` | Zombie: switch to slot 3 |
| Wheel | Cycle the current guns |
| `R` | Reload |
| `B` | Open the class picker (TDM, pauses the match) |
| `Tab` (hold) | Scoreboard |
| `Esc` | Pause |

### Gamepad (Xbox layout)

Enable **Gamepad support** (the first row in Options) to unlock the Controller options tab and browser
Gamepad API input. The Vibration slider also drives controller rumble.

| Input | Action |
|---|---|
| Left stick | Move |
| Right stick | Look |
| Right trigger (analog) | Fire |
| Left trigger (analog) | Aim down sights / scope |
| `A` | Jump |
| `B` | Cycle stance: stand → crouch → prone |
| `X` | Reload |
| `Y` | Cycle the current guns |
| `LB` | TDM: use the class skill |
| `RB` | TDM: throw the class throwable |
| Left stick click | Sprint forward |
| `Start` | Pause |

Mouse movement immediately switches back to keyboard/mouse control and silences aim assist. The Controller
tab tunes stick sensitivity, ADS sensitivity, move/look deadzones and the aim assist tier
(Weak / Medium / Strong / Lock; default Medium).

### Touch

| Control | Action |
|---|---|
| Left joystick | Move; full forward tilt sprints |
| Drag the right side of the screen | Look |
| **FIRE** | Fire |
| **AIM / SCOPE** | Iron sights or scope |
| **SWAP** | Cycle the current guns: TDM 1→2→1→2; Zombie cycles all owned guns. In touch mode it sits just right of the centred ammo readout |
| **RELOAD** | Reload |
| **JUMP** | Jump |
| **FRAG / FLASH** | Throw the class throwable (TDM only; disabled at zero) |
| **SKILL** | Use the class skill (TDM only; shows READY or cooldown) |
| Class button (top-right, left of pause) | Open the class picker (TDM; stays available while dead) |
| Pause button (top-right) | Pause |
| Fullscreen icon (top-left) | Toggle browser fullscreen when supported |

Touch controls are hidden until the deploy fade finishes. The top-right weapon readout and minimap are removed on touch. The bottom-center strip shows the current weapon name plus magazine and reserve bullets; the throwable and skill buttons sit immediately to its left in the same row, and **SWAP** sits immediately to its right. The right-hand action cluster is a 2×2 pad: RELOAD/AIM on top, JUMP/FIRE below. Touch mode has no pointer lock. Portrait phones show a rotate prompt; the class picker is scrollable in portrait.

## HUD

- **Desktop:** score, timer, and kill/time limit sit at the top center. Health is at bottom-left, the active weapon and ammo at bottom-right, and the loadout row shows 1 and 2 guns, G throwable and count, 4 skill and READY / cooldown. The minimap appears in TDM. The TDM kill feed sits at top-left, below the FPS counter.
- **Touch:** health sits at top-left with the FPS counter below it. The bottom-center weapon/ammo strip has the throwable and skill buttons attached on its left. The class button sits left of the pause button at top-right. The minimap, kill feed, and top-right weapon readout are hidden.
- **Pending class:** when an in-game class change is queued, the health area shows **NEXT LIFE: CLASS**, and the death card shows the respawn class.
- **Flashbang:** a full-screen white layer covers the world, HUD, and touch controls while the player is blinded; pause and class menus sit above it. The timeline is driven by game time, so pausing freezes it.
- **Actions:** the title **PLAY** button is centered. **DEPLOY**, **RETRY**, and **NEXT WAVE** stay fixed at the bottom-right; TDM results place **MAP SELECT**, **MENU**, and **PLAY AGAIN** in one right-aligned row inside the panel; **RESUME** is in the pause action row. Pause settings are always visible, and the results screen always includes the scoreboard.

## Settings

Open settings from the title screen gear icon, or find them permanently expanded in the pause screen.

- Sensitivity, FOV (60–120°, with 75/90/105/120 presets), volume.
- Graphics quality: Auto, High, Balanced, or Low. Auto chooses a tier for the device. High enables post-processing.
- Auto fire and gore toggles. Auto fire is remembered separately for TDM and Zombie Survival under `frostbite:autofire:v1`, so switching modes restores that mode's own choice instead of sharing one switch.

Preferences and match setup choices (mode, map, class, difficulty, team sizes, squad preset, kill limit, and time limit) persist in `localStorage` under `frostbite:prefs:v1`.

## Technical overview

- **React 19** owns the menus, class picker, HUD, results, pause screen, flash overlay, and touch layer. A plain TypeScript **three.js** engine runs the match. A small external store pushes snapshots to React at about 20 Hz; hitmarkers, banners, and other transient feedback use an event bus.
- **Classes:** `classes.ts` holds the pure class, weapon-slot, throwable, and skill definitions. `Game` keeps the active and pending class, applies pending changes in `respawnPlayer`, resets class ammo and utility per life, and publishes class/ability cooldowns in the snapshot.
- **Throwables:** `Game` owns ballistic projectile state, bounce/floor collision, fuse timing, blast falloff, flashbang bands/facing/blinding, and the self-damage path. Cover checks use world raycasts from the blast to the target chest/eye; only world geometry blocks.
- **Recon marks:** blue-team marks create depth-test-disabled red sprites above marked bots and gate red blips in the radar snapshot; marks are removed on death or expiry. The minimap itself is unchanged and remains desktop-only.
- **Bots:** each bot has a class, throwable/skill scheduling, and blind state. After spawn or respawn a bot waits 2.5–6.5 seconds, then randomly throws its class throwable at an enemy or uses its class skill. Support and Assault bot skills also affect nearby blue units, including the player. On respawn a bot rerolls its class and rebuilds its weapon rig.
- **Rendering:** the world and first-person viewmodel use separate scenes. High quality adds half-resolution N8AO ambient occlusion, bloom, SMAA, and ACES output. Balanced and Low render directly with native MSAA. Bundled Poly Haven HDRI maps drive environment lighting, while weapons, characters, and world geometry are primarily procedural.
- **Zombie mode:** one engine handles both modes. `ZombieMode` owns wave queues, points, shop state, windows, enemy pathing, projectiles, and boss entry. The deploy countdown freezes the zombie clock, then resets the run timer when gameplay begins.
- **Ammo:** reserve counts are stored as exact bullets. Magazine reloads top up from that reserve and never discard the current magazine's remaining rounds.
- **Input:** keyboard/mouse and touch inputs feed the same engine. Touch mode is detected from the device or forced by URL and bypasses pointer lock. WebAudio synthesizes weapon, reload, hit, ambient, and zombie sounds.

## Project layout

```
src/
  App.tsx                    overlay routing, class-menu state, preferences, touch detection, debug handle
  game/
    Game.ts                  match loop, countdown, classes, throwables, flash, skills, marks, combat, ammo
    bot.ts                   bot state machine, classes, delayed class actions, blind state, navigation, firing
    characterModel.ts        toon blue spec-ops / red desert-ranger bot rigs with held weapons, walk and death animation
    zombieCharacterKit.ts    shared toon, outline, face-texture and decal helpers for the zombie rigs
    zombieModels.ts          toon Walker, Runner, Spitter and Butcher/Brute rigs with attack, throw, slam, vault and death animation
    cartoonGunKit.ts         shared toon materials, canvas decals, outline/decal helpers for the cartoon weapons
    pistolModel.ts           reusable cartoon pistol: serrated slide, hazard rail, energy cell, bandage grip, extended mag
    ads.ts                   per-weapon ADS raise times plus the HMG raise-accuracy penalty helpers
    autoFirePrefs.ts         per-mode auto-fire localStorage helpers (TDM vs Zombie)
    smgModel.ts              reusable cartoon SMG: exposed rail + iron sights, orange handguard, energy cell, decals, reload parts
    shotgunModel.ts          reusable cartoon shotgun: twin tubes, orange pump, iron sights, shell saddle, khaki stock
    sniperModel.ts           reusable cartoon sniper: long barrel, orange handguard, khaki scope, box mag, thumbhole stock
    hmgModel.ts              reusable cartoon HMG: perforated shroud, iron sights, ammo box/belt, 05 decals, heavy stock
    classes.ts               TDM classes, loadouts, throwables, skill and blast constants/helpers
    config.ts                weapons, maps, difficulty, settings, reserve helpers
    zombieData.ts            waves, enemy stats, shop prices, Zombie difficulty
    zombieGoo.ts             spitter goo arc, wall collision, and splash line-of-sight helpers
    zombieMode.ts            waves, enemy AI, doors, projectiles, scoring
    store.ts                 external snapshot and event store
    world/                   arena, Spooky House, collision geometry
    __tests__/               Vitest logic tests
  ui/                        MainMenu, ClassMenu, DeployIntro, Hud, FlashOverlay, TdmTouchLayer,
                             PauseMenu, ResultsScreen, ZombieShop, TouchControls, SettingsFields, HowToPlay,
                             WaveTransition
  styles/                    base, HUD, overlays, touch, zombie, legacy menu, minimal UI
docs/                        older design notes and earlier screenshots
capacitor/                   Capacitor Android shell, brand assets, build script and signed APK
.github/workflows/deploy.yml GitHub Pages deployment
```

## Verification

- `npm run typecheck` passes.
- `npm test` runs 55 logic tests across navigation, physics, configuration, TDM class/ability helpers, per-mode auto-fire storage, ADS raise timing/spread, Zombie data, spitter goo wall/LOS collision, and Ice Arena collision geometry.
- `npm run build` succeeds with the relative Vite base.
- Headless Chromium checks cover the pre-countdown and in-game class menus, Desktop/Mobile HUDs, 320×568, 568×320, 844×390, and 1280×800 layouts, G throwable and 4 skill keys (old 3 no longer throws), mobile SWAP/skill/throw buttons (SWAP measured beside the ammo pill with no overlaps), minimap enemy hiding/reveal, through-wall red dots, all five cartoon weapons in first-person hip/ADS/reload views (ADS tops measured on the crosshair line except the SMG's side hold, outward reload cant, HMG 30° barrel-up / vertical box-mag reload, and hand grab points matched to the rotating magazine/pump), the HMG 0.7s raise and lower with ~3× spread while raising and wider hip spread, skill callouts (+75 HP / AMMO REFILLED / ENEMIES MARKED with smaller skill names), per-mode auto-fire memory across mode switches and reloads, the 2s last-kill delay then 1.5s WAVE COMPLETE/WAVE START curtains and delayed shop, the new shop order/prices, the results MAP SELECT flow and right-aligned action row, the redesigned blue spec-ops and red desert-ranger bots plus all four new zombie rigs (preview height metrics: humans 1.90/1.93, Walker 1.93, Runner 1.86, Spitter 1.93, Butcher 2.93; in-game TDM and Spooky House captures), per-respawn bot class rerolls and delayed bot class actions, and Zombie regression.

## Known limits

- Single-player only: no online multiplayer, matchmaking, accounts, or backend.
- Two TDM maps and one Zombie Survival map; no bomb mode, melee, vehicles, killcam, or spectator mode.
- TDM classes, throwables, and skills do not apply in Zombie Survival; its shop and four-gun loadout are unchanged.
- Bots use their class's slot-2 gun and do not switch to the slot-1 gun during a life. They pick one random delayed throwable or skill action per life; they do not use class abilities in Zombie Survival.
- Touch testing targets Chromium-based mobile browsers. Safari and Firefox are not part of the acceptance baseline; the fullscreen button hides when the Fullscreen API is unavailable.
- The desktop TDM kill feed and minimap are not shown on touch. The kill feed is also hidden in Zombie Survival. Mobile has no minimap; Recon red dots still render.
- Desktop has no on-screen pause or class button: pause with `Esc`, open the class picker with `B`, or use **CHANGE CLASS** in the pause panel.
- Zombie runs are not saved between page loads; there is no co-op, barricade repair, or revive system.
- The Android APK is an online shell around the GitHub Pages build: there is no offline mode, and it is distributed by direct download rather than Google Play.
- The screenshots in `docs/screenshots` are from earlier UI builds and may not match the current interface.

## Credits

- three.js, React, Vite, TypeScript, Vitest, and nipplejs.
- Lilita One and Nunito via Fontsource (SIL Open Font License 1.1).
- Game design, code, procedural art, audio synthesis, and copy were built for this project.
