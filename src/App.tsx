import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react';
import { DEFAULT_PREFERENCES, GAME_TITLE, MAPS, sanitizeConfig, sanitizePreferences, sanitizeSettings } from './game/config';
import { DEFAULT_TDM_CLASS } from './game/classes';
import { Game } from './game/Game';
import { preloadExigentCharacter } from './game/exigentCharacter';
import { preloadHawkmoonModel } from './game/hawkmoonModel';
import { preloadWeaponGlbModels } from './game/weaponGlbModels';
import { audioEngine } from './game/audio';
import { GameStore } from './game/store';
import type { AppPreferences, GameSettings, MatchConfig, TdmClassId, WeaponId, ZombieStage } from './game/types';
import { autoFireModeForMap, readAutoFireByMode, writeAutoFireByMode } from './game/autoFirePrefs';
import {
  loadTouchLayout,
  readTouchViewport,
  resolveTouchControlPositions,
  sanitizeTouchLayout,
  saveTouchLayout,
  type TouchControlId,
  type TouchControlPosition,
  type TouchLayoutState,
  type TouchViewport,
} from './game/touchLayout';
import { ClassMenu } from './ui/ClassMenu';
import { DeployIntro } from './ui/DeployIntro';
import { DestinyResultsScreen } from './ui/DestinyResultsScreen';
import { DestinyUpgradeCards } from './ui/DestinyUpgradeCards';
import { DestinyWeaponSelect } from './ui/DestinyWeaponSelect';
import { FlashOverlay } from './ui/FlashOverlay';
import { Hud } from './ui/Hud';
import { MainMenu } from './ui/MainMenu';
import { MarathonBackdrop } from './ui/MarathonBackdrop';
import { PauseMenu } from './ui/PauseMenu';
import { ResultsScreen } from './ui/ResultsScreen';
import { TdmTouchLayer } from './ui/TdmTouchLayer';
import { TouchControls } from './ui/TouchControls';
import { TouchLayoutEditor } from './ui/TouchLayoutEditor';
import { ZombieShop } from './ui/ZombieShop';
import { ZombieResultsScreen } from './ui/ZombieResultsScreen';
import { WaveTransition } from './ui/WaveTransition';
import { useFullscreen } from './ui/fullscreen';
import { SnowflakeIcon } from './ui/icons';
import { LOGO_MARK_URL } from './ui/brand';

const STORAGE_KEY = 'frostbite:prefs:v1';

type PreClassSource = 'deploy' | 'restart' | 'again';
interface WaveCurtainState {
  kind: 'complete' | 'start';
  wave: number;
}
type ClassMenuState =
  | { mode: 'pre'; source: PreClassSource; selected: TdmClassId }
  | { mode: 'live'; source: 'pause' | 'play'; selected: TdmClassId };

function loadPreferences(): AppPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const base = raw ? sanitizePreferences(JSON.parse(raw)) : DEFAULT_PREFERENCES;
    // Auto-fire is remembered separately for TDM and Zombie Survival.
    const mode = autoFireModeForMap(base.config.mapId);
    const byMode = readAutoFireByMode(window.localStorage, base.settings.autoFire);
    return { ...base, settings: { ...base.settings, autoFire: byMode[mode] } };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function detectTouchMode(): boolean {
  try {
    const forced = new URLSearchParams(window.location.search).get('touch');
    if (forced === '1') return true;
    if (forced === '0') return false;
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const noHover = window.matchMedia('(hover: none)').matches;
    const iosTouch = isIosTouchDevice() && navigator.maxTouchPoints > 0;
    return coarse || (noHover && navigator.maxTouchPoints > 0) || iosTouch;
  } catch {
    return false;
  }
}

function isIosTouchDevice(): boolean {
  try {
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return true;
    // iPadOS 13+ reports a desktop Mac platform with touch points.
    return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  } catch {
    return false;
  }
}

/** iOS Safari can auto-zoom/shrink the viewport; compensate the UI while it is scaled out. */
function readIosViewportCompensation(): number {
  if (!isIosTouchDevice()) return 1;
  try {
    let compensation = 1;
    const scale = window.visualViewport?.scale;
    if (typeof scale === 'number' && Number.isFinite(scale) && scale > 0 && scale < 0.98) {
      compensation = Math.max(compensation, 1 / scale);
    }
    // Safari page zoom / auto-fit can inflate the layout viewport relative to the device screen.
    const screenLong = Math.max(window.screen.width, window.screen.height);
    const screenShort = Math.min(window.screen.width, window.screen.height);
    const viewLong = Math.max(window.innerWidth, window.innerHeight);
    const viewShort = Math.min(window.innerWidth, window.innerHeight);
    if (screenLong > 0 && screenShort > 0) {
      const layoutRatio = Math.max(viewLong / screenLong, viewShort / screenShort);
      if (Number.isFinite(layoutRatio) && layoutRatio > 1.15) {
        compensation = Math.max(compensation, layoutRatio);
      }
    }
    return Math.min(2.5, compensation);
  } catch {
    return 1;
  }
}

/** TDM maps get the pre-countdown class picker; Spooky House (Zombie) never does. */
function isTdmMap(mapId: MatchConfig['mapId']): boolean {
  return MAPS.find((map) => map.id === mapId)?.mode === 'tdm';
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

interface WebkitWindow {
  __frostbite?: Game;
  __frostbiteStore?: GameStore;
}

export default function App() {
  const store = useMemo(() => new GameStore(), []);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<Game | null>(null);
  const touchMode = useMemo(() => detectTouchMode(), []);
  const fullscreen = useFullscreen();

  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const [iosViewportComp, setIosViewportComp] = useState(() => readIosViewportCompensation());
  const [touchLayout, setTouchLayout] = useState<TouchLayoutState>(() => loadTouchLayout());
  const [editingTouchLayout, setEditingTouchLayout] = useState(false);
  const [touchViewport, setTouchViewport] = useState<TouchViewport>(() => readTouchViewport());
  useEffect(() => {
    const update = () => {
      setIosViewportComp(readIosViewportCompensation());
      setTouchViewport(readTouchViewport());
    };
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    window.visualViewport?.addEventListener('resize', update);
    update();
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);
  const effectiveUiScale = Math.min(4, Math.max(0.4, preferences.settings.uiScale * iosViewportComp));
  // Enabling Gamepad support is the single source of truth for the gamepad UI:
  // touch devices switch to the desktop HUD layout + Xbox prompts immediately,
  // without waiting for the browser to expose a connected pad.
  const gamepadUiActive = preferences.settings.gamepadEnabled;
  const isTouchUi = touchMode && !gamepadUiActive;
  const [ready, setReady] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [classMenu, setClassMenu] = useState<ClassMenuState | null>(null);
  const [mapLoading, setMapLoading] = useState<{
    name: string;
    ready: boolean;
    stage?: 'building' | 'compiling';
  } | null>(null);
  const pendingMatchRef = useRef<{
    config: MatchConfig;
    reason: 'new' | 'again' | 'restart';
  } | null>(null);
  const assetsReadyRef = useRef(false);
  const assetsPromiseRef = useRef<Promise<void> | null>(null);
  const ensureAssets = useCallback(() => {
    if (!assetsPromiseRef.current) {
      const waiters: Promise<unknown>[] = [
        preloadWeaponGlbModels(),
        new Promise<void>((resolve) => preloadExigentCharacter(() => resolve())),
        new Promise<void>((resolve) => preloadHawkmoonModel(() => resolve())),
      ];
      // Never hang match launch indefinitely if an optional asset fails on the network.
      assetsPromiseRef.current = Promise.race([
        Promise.all(waiters),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, 6000);
        }),
      ]).then(() => {
        assetsReadyRef.current = true;
      });
    }
    return assetsPromiseRef.current;
  }, []);
  useEffect(() => {
    void ensureAssets();
  }, [ensureAssets]);
  // Landing screen when the next MainMenu mounts; MAP SELECT on results opens 'deploy'.
  const [menuLandingView, setMenuLandingView] = useState<'home' | 'deploy'>('home');
  // 1.5s wave curtain: complete fades to dark before the shop, start fades back in.
  const [waveCurtain, setWaveCurtain] = useState<WaveCurtainState | null>(null);
  const [shopReady, setShopReady] = useState(false);
  const [pauseLoadoutOpen, setPauseLoadoutOpen] = useState(false);
  const prevZombieRef = useRef<{ stage?: ZombieStage; wave: number }>({ wave: 0 });

  const phase = snapshot.phase;
  useEffect(() => {
    if (phase !== 'paused') setPauseLoadoutOpen(false);
  }, [phase]);
  const isZombie = snapshot.mapId === 'spooky-house' || !!snapshot.zombie || !!snapshot.zombieResult;
  const isDestiny =
    snapshot.mapId === 'destiny-arena' || !!snapshot.destiny || !!snapshot.destinyResult;
  const pveMode = isZombie || isDestiny;
  const destinyOverlayOpen =
    !!snapshot.destiny &&
    (snapshot.destiny.stage === 'weaponSelect' || snapshot.destiny.stage === 'levelClear');
  const zombieIntermission = isZombie && snapshot.zombie?.stage === 'intermission';
  const zombieShopOpen = phase === 'playing' && zombieIntermission && shopReady;
  const countdownIntro = phase === 'playing' && snapshot.countdown > 0;
  const gameVisible = ready && !fatal;
  const showFullscreenBtn = fullscreen.supported && !fullscreen.isFullscreen;
  const currentClassId = snapshot.player.classId ?? DEFAULT_TDM_CLASS;
  const pendingClassId = snapshot.player.pendingClassId ?? currentClassId;

  // Engine lives for the lifetime of the page; React only mounts/unmounts overlays.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let game: Game | null = null;
    try {
      game = new Game(canvas, store, preferences.settings, touchMode);
      game.setTouchMode(touchMode);
      gameRef.current = game;
      setReady(true);
      const debugHandle =
        import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');
      if (debugHandle) {
        const w = window as unknown as WebkitWindow;
        w.__frostbite = game;
        w.__frostbiteStore = store;
      }
    } catch (error) {
      console.error('FROSTBITE failed to start', error);
      setFatal(
        'The 3D renderer could not start. Use a recent Chrome or Edge browser with hardware acceleration enabled, then reload.',
      );
    }
    return () => {
      gameRef.current = null;
      game?.dispose();
    };
    // preferences are intentionally read once; later changes are applied through setSettings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);

  // Persist setup + settings so the next visit remembers the squad and controls.
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Storage can be unavailable in private windows; the game still works.
    }
  }, [preferences]);

  useEffect(() => {
    gameRef.current?.setSettings(preferences.settings);
  }, [preferences.settings]);

  useEffect(() => {
    audioEngine.applySettings(preferences.settings);
  }, [preferences.settings]);

  // Unlock Web Audio on the first user gesture and play synthesized UI sounds.
  useEffect(() => {
    const playButtonSound = (button: HTMLButtonElement) => {
      if (button.disabled) return;
      const aria = (button.getAttribute('aria-label') ?? '').toLowerCase();
      if (button.classList.contains('ui-buy')) return; // explicit success/error sound in handlers
      if (button.classList.contains('destiny-weapon-card') || button.classList.contains('destiny-card')) {
        return; // explicit confirm sound in Destiny handlers
      }
      if (button.classList.contains('toggle')) audioEngine.uiToggle();
      else if (button.classList.contains('settings-tab')) audioEngine.uiTab();
      else if (button.classList.contains('ui-class-card') || button.classList.contains('class-select-tab')) audioEngine.uiSelect();
      else if (button.classList.contains('ui-cta') || button.classList.contains('ui-play')) {
        audioEngine.uiStart();
      } else if (button.classList.contains('ui-btn--primary')) audioEngine.uiConfirm();
      else if (aria.includes('close') || aria.includes('back')) audioEngine.uiBack();
      else audioEngine.uiClick();
    };
    const onPointerDown = (event: PointerEvent) => {
      audioEngine.unlock();
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.touch-controls, .tdm-touch-layer, canvas, .touch-layout-editor__btn')) return;
      const button = target.closest('button');
      if (button) playButtonSound(button);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      audioEngine.unlock();
      if (event.repeat) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.touch-controls, .tdm-touch-layer, canvas, .touch-layout-editor__btn')) return;
      const button = target.closest('button');
      if (button) playButtonSound(button);
    };
    let lastSliderAt = 0;
    const onInput = (event: Event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.type !== 'range') return;
      const now = performance.now();
      if (now - lastSliderAt < 45) return;
      lastSliderAt = now;
      audioEngine.unlock();
      audioEngine.uiSlider();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('input', onInput, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('input', onInput, true);
    };
  }, []);

  // Wave curtains: 1.5s fade to dark + WAVE X COMPLETE before the shop opens;
  // 1.5s fade from dark + WAVE X START when the next wave begins.
  useEffect(() => {
    const z = snapshot.zombie;
    if (phase !== 'playing' || !z) {
      prevZombieRef.current = { stage: undefined, wave: 0 };
      setWaveCurtain(null);
      setShopReady(false);
      return;
    }
    const prev = prevZombieRef.current;
    prevZombieRef.current = { stage: z.stage, wave: z.wave };
    if (z.stage === 'intermission' && prev.stage !== 'intermission') {
      setShopReady(false);
      setWaveCurtain({ kind: 'complete', wave: z.wave });
      const timer = window.setTimeout(() => {
        setShopReady(true);
        setWaveCurtain(null);
      }, 1500);
      return () => window.clearTimeout(timer);
    }
    if (z.stage === 'combat' && prev.stage === 'intermission') {
      setShopReady(false);
      setWaveCurtain({ kind: 'start', wave: z.wave });
      const timer = window.setTimeout(() => setWaveCurtain(null), 1500);
      return () => window.clearTimeout(timer);
    }
    return;
  }, [phase, snapshot.zombie?.stage, snapshot.zombie?.wave]);

  const updateConfig = useCallback((config: MatchConfig) => {
    setPreferences((prev) => {
      const nextConfig = sanitizeConfig(config);
      const prevMode = autoFireModeForMap(prev.config.mapId);
      const nextMode = autoFireModeForMap(nextConfig.mapId);
      if (prevMode === nextMode) return { ...prev, config: nextConfig };
      // Remember the outgoing mode's choice and restore the incoming mode's.
      const byMode = readAutoFireByMode(window.localStorage, prev.settings.autoFire);
      byMode[prevMode] = prev.settings.autoFire;
      writeAutoFireByMode(window.localStorage, byMode);
      return {
        ...prev,
        config: nextConfig,
        settings: { ...prev.settings, autoFire: byMode[nextMode] },
      };
    });
  }, []);

  const updateSettings = useCallback((settings: GameSettings) => {
    setPreferences((prev) => {
      const next = sanitizeSettings(settings);
      if (next.autoFire !== prev.settings.autoFire) {
        const mode = autoFireModeForMap(prev.config.mapId);
        const byMode = readAutoFireByMode(window.localStorage, prev.settings.autoFire);
        byMode[mode] = next.autoFire;
        writeAutoFireByMode(window.localStorage, byMode);
      }
      return { ...prev, settings: next };
    });
  }, []);

  const touchPositions = useMemo(
    () => resolveTouchControlPositions(touchLayout, touchViewport),
    [touchLayout, touchViewport],
  );

  const commitTouchLayout = useCallback(
    (updater: TouchLayoutState | ((prev: TouchLayoutState) => TouchLayoutState)) => {
      setTouchLayout((prev) => {
        const raw = typeof updater === 'function' ? updater(prev) : updater;
        const next = sanitizeTouchLayout(raw);
        saveTouchLayout(next);
        return next;
      });
    },
    [],
  );

  const handleTouchLayoutChange = useCallback(
    (enabled: boolean) => {
      commitTouchLayout((prev) => ({ ...prev, enabled }));
      if (enabled) setEditingTouchLayout(true);
    },
    [commitTouchLayout],
  );

  const handleEditTouchLayout = useCallback(() => setEditingTouchLayout(true), []);

  const handleSaveTouchLayout = useCallback(
    (positions: Record<TouchControlId, TouchControlPosition>) => {
      commitTouchLayout({ enabled: true, positions });
      setEditingTouchLayout(false);
    },
    [commitTouchLayout],
  );

  // Build a new map only when a match actually starts. Defer the synchronous build
  // by two frames so the loading overlay can paint first instead of freezing the menu.
  const launchMatch = useCallback(
    (config: MatchConfig, reason: 'new' | 'again' | 'restart' = 'new') => {
      const game = gameRef.current;
      if (!game) return;
      // Launching always dismisses the deploy/class overlay, including the
      // immediate-restart path where the map is already loaded.
      setClassMenu(null);
      if (!game.needsMapLoad(config.mapId) && assetsReadyRef.current) {
        game.startMatch(config, reason);
        return;
      }
      const meta = MAPS.find((map) => map.id === config.mapId);
      const name = meta?.name ?? config.mapId;
      // Desktop TDM / Zombie starts need pointer lock inside a real click gesture,
      // so build the map behind the curtain and let the player click ENTER.
      const needsGesture = !touchMode && config.mapId !== 'destiny-arena';
      setMapLoading({ name, ready: false, stage: 'building' });
      if (needsGesture) pendingMatchRef.current = { config, reason };
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          window.setTimeout(() => {
            const proceed = async () => {
              try {
                if (!assetsReadyRef.current) await ensureAssets();
                const g = gameRef.current;
                if (!g) return;
                if (g.needsMapLoad(config.mapId)) g.prepareMap(config.mapId);
                // Compile shaders/textures for this mode while the loading curtain can paint.
                setMapLoading({ name, ready: false, stage: 'compiling' });
                await new Promise<void>((resolve) => {
                  requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
                });
                await Promise.race([
                  g.prewarmMatchForLoading(config),
                  new Promise<void>((resolve) => window.setTimeout(resolve, 10000)),
                ]);
                const live = gameRef.current;
                if (!live) return;
                if (needsGesture) {
                  setMapLoading({ name, ready: true });
                } else {
                  live.startMatch(config, reason);
                  setMapLoading(null);
                }
              } catch {
                pendingMatchRef.current = null;
                setMapLoading(null);
              }
            };
            void proceed();
          }, 0);
        });
      });
    },
    [touchMode, ensureAssets],
  );

  const handleEnterPendingMatch = useCallback(() => {
    const pending = pendingMatchRef.current;
    if (!pending) return;
    pendingMatchRef.current = null;
    setMapLoading(null);
    gameRef.current?.startMatch(pending.config, pending.reason);
  }, []);

  // --- Class selection flow -------------------------------------------------
  const openPreClassMenu = useCallback(
    (source: PreClassSource) => {
      const config = preferences.config;
      if (!isTdmMap(config.mapId)) return;
      setClassMenu({ mode: 'pre', source, selected: config.playerClass ?? DEFAULT_TDM_CLASS });
    },
    [preferences.config],
  );

  const handleDeploy = useCallback(() => {
    if (isTdmMap(preferences.config.mapId)) {
      openPreClassMenu('deploy');
      return;
    }
    launchMatch(preferences.config, 'new');
  }, [launchMatch, openPreClassMenu, preferences.config]);

  const handleResume = useCallback(() => {
    setPauseLoadoutOpen(false);
    gameRef.current?.requestResume();
  }, []);

  const handleRespawnNow = useCallback(() => {
    gameRef.current?.respawnNow();
  }, []);

  const handleRestart = useCallback(() => {
    setPauseLoadoutOpen(false);
    if (isTdmMap(preferences.config.mapId)) {
      openPreClassMenu('restart');
      return;
    }
    launchMatch(preferences.config, 'restart');
  }, [launchMatch, openPreClassMenu, preferences.config]);

  const handleQuit = useCallback(() => {
    setPauseLoadoutOpen(false);
    setMenuLandingView('home');
    gameRef.current?.quitToMenu();
  }, []);

  // TDM results: close the results screen and land on the DEPLOY view with the
  // current mode, map and match options still selected.
  const handleChangeMap = useCallback(() => {
    setMenuLandingView('deploy');
    gameRef.current?.quitToMenu();
  }, []);

  const handlePlayAgain = useCallback(() => {
    if (isTdmMap(preferences.config.mapId)) {
      openPreClassMenu('again');
      return;
    }
    launchMatch(preferences.config, 'again');
  }, [launchMatch, openPreClassMenu, preferences.config]);

  // Live class switcher: pauses while playing, then resumes after confirm/cancel.
  const openLiveClass = useCallback((): boolean => {
    if (classMenu) return false;
    if (phase !== 'playing' && phase !== 'paused') return false;
    if (isZombie || isDestiny || zombieShopOpen || snapshot.countdown > 0) return false;
    setClassMenu({
      mode: 'live',
      source: phase === 'paused' ? 'pause' : 'play',
      selected: pendingClassId ?? currentClassId,
    });
    if (phase === 'playing') {
      gameRef.current?.pause('Choose your next class. It applies on your next respawn.');
      // Release the mouse so the cards can be clicked on desktop; touch has no lock.
      if (!touchMode && typeof document !== 'undefined' && document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // ignore — pointer lock may already be gone
        }
      }
    }
    return true;
  }, [classMenu, phase, isZombie, isDestiny, zombieShopOpen, snapshot.countdown, pendingClassId, currentClassId, touchMode]);

  const handleOpenClassFromHud = useCallback(() => {
    openLiveClass();
  }, [openLiveClass]);

  const handleClassSelect = useCallback((id: TdmClassId) => {
    setClassMenu((prev) => (prev ? { ...prev, selected: id } : prev));
  }, []);

  const handleClassConfirm = useCallback(() => {
    if (!classMenu) return;
    const selected = classMenu.selected;
    if (classMenu.mode === 'live') {
      gameRef.current?.selectClass(selected);
      updateConfig({ ...preferences.config, playerClass: selected });
      setClassMenu(null);
      gameRef.current?.requestResume();
      return;
    }
    const reason = classMenu.source === 'restart' ? 'restart' : classMenu.source === 'again' ? 'again' : 'new';
    const nextConfig = sanitizeConfig({ ...preferences.config, playerClass: selected });
    updateConfig(nextConfig);
    launchMatch(nextConfig, reason);
  }, [classMenu, launchMatch, preferences.config, updateConfig]);

  const handleClassCancel = useCallback(() => {
    if (!classMenu) return;
    // Only a live menu opened from play paused the match and should resume on cancel.
    // A menu opened from the pause screen closes back to that screen (phase stays paused).
    const shouldResume = classMenu.mode === 'live' && classMenu.source === 'play';
    setClassMenu(null);
    if (shouldResume) gameRef.current?.requestResume();
  }, [classMenu]);

  // B hotkey opens the live class switcher (desktop); PauseMenu and the touch button
  // call the same handler.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.code !== 'KeyB') return;
      if (isTypingTarget(event.target)) return;
      if (openLiveClass()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openLiveClass]);

  const handleThrow = useCallback(() => {
    gameRef.current?.throwThrowable();
  }, []);

  const handleUseSkill = useCallback(() => {
    gameRef.current?.useSkill();
  }, []);

  const handleZombieBuyWeapon = useCallback((id: WeaponId) => {
    if (gameRef.current?.buyZombieWeapon(id)) audioEngine.uiBuy();
    else audioEngine.uiError();
  }, []);

  const handleZombieBuyAmmo = useCallback((id: WeaponId) => {
    if (gameRef.current?.buyZombieAmmo(id)) audioEngine.uiBuy();
    else audioEngine.uiError();
  }, []);

  const handleNextZombieWave = useCallback(() => {
    gameRef.current?.startNextZombieWave();
  }, []);

  const handleDestinyLoadout = useCallback((ids: WeaponId[]) => {
    if (gameRef.current?.chooseDestinyLoadout(ids)) audioEngine.uiConfirm();
    else audioEngine.uiError();
  }, []);

  const handleDestinyLoadoutBack = useCallback(() => {
    setPauseLoadoutOpen(false);
    setMenuLandingView('deploy');
    gameRef.current?.quitToMenu();
  }, []);

  const handleApplyDestinyLoadout = useCallback((ids: WeaponId[]) => {
    if (gameRef.current?.updateDestinyLoadout(ids)) audioEngine.uiConfirm();
    else audioEngine.uiError();
    setPauseLoadoutOpen(false);
  }, []);

  const handleDestinyCard = useCallback((id: string) => {
    if (!gameRef.current?.chooseDestinyCard(id)) audioEngine.uiError();
  }, []);

  const handleVirtualMove = useCallback((x: number, y: number, force: number) => {
    gameRef.current?.input.setVirtualMove(x, y, force);
  }, []);

  const handleVirtualLook = useCallback((dx: number, dy: number) => {
    gameRef.current?.input.addVirtualLook(dx, dy);
  }, []);

  const handleVirtualMouse = useCallback((button: number, down: boolean) => {
    gameRef.current?.input.setVirtualMouse(button, down);
  }, []);

  const handleVirtualKey = useCallback((code: string) => {
    gameRef.current?.input.pressVirtualKey(code);
  }, []);

  const handleTouchPause = useCallback(() => {
    audioEngine.uiPause();
    gameRef.current?.pause('Paused. Tap RESUME to jump back in.');
  }, []);

  const showTdmTouchLayer =
    gameVisible && phase === 'playing' && isTouchUi && !isZombie && !isDestiny && !countdownIntro && !zombieShopOpen && !classMenu;
  const showMarathonBackdrop =
    gameVisible &&
    (phase !== 'playing' || classMenu !== null || zombieShopOpen || destinyOverlayOpen || waveCurtain !== null);

  return (
    <div
      className={`app app--${phase}${isTouchUi ? ' is-touch' : ''}${gamepadUiActive ? ' is-gamepad' : ''}${showFullscreenBtn ? ' has-fullscreen-btn' : ''}${classMenu ? ' has-class-menu' : ''}`}
    >
      <canvas ref={canvasRef} className="game-canvas" aria-label="FROSTBITE game world" />

      <div
        className="ui-layer"
        style={{ '--ui-scale': effectiveUiScale } as CSSProperties}
      >
      <MarathonBackdrop active={showMarathonBackdrop} />
      {!fatal && (
        <div className={`boot-curtain${ready ? ' is-hidden' : ''}`} aria-hidden={ready}>
          <img className="boot-logo" src={LOGO_MARK_URL} alt="" draggable={false} />
          <div className="boot-wordmark">{GAME_TITLE}</div>
          <div className="boot-line">Lacing up the ice...</div>
        </div>
      )}

      {mapLoading && (
        <div className="map-loading-curtain" role="status" aria-live="polite">
          <div className="map-loading-card">
            <img className="map-loading-icon" src={LOGO_MARK_URL} alt="" draggable={false} />
            <span className="map-loading-kicker">// LOADING SECTOR</span>
            <strong className="map-loading-name">{mapLoading.name}</strong>
            {mapLoading.ready ? (
              <>
                <button
                  type="button"
                  className="ui-btn ui-btn--primary map-loading-enter"
                  onClick={handleEnterPendingMatch}
                  autoFocus
                >
                  ENTER MATCH
                </button>
                <span className="map-loading-sub">SECTOR READY // CLICK TO DEPLOY</span>
              </>
            ) : (
              <>
                <span className="map-loading-bar">
                  <i />
                </span>
                <span className="map-loading-sub">
                  {mapLoading.stage === 'compiling'
                    ? 'COMPILING SHADERS // STANDBY'
                    : 'BUILDING GEOMETRY // STANDBY'}
                </span>
              </>
            )}
          </div>
        </div>
      )}

      {fatal && (
        <div className="fatal-screen" role="alert">
          <img className="fatal-logo" src={LOGO_MARK_URL} alt="" draggable={false} />
          <h1>Whiteout.</h1>
          <p>{fatal}</p>
        </div>
      )}

      {gameVisible && phase === 'menu' && (
        <MainMenu
          config={preferences.config}
          settings={preferences.settings}
          onConfigChange={updateConfig}
          onSettingsChange={updateSettings}
          onDeploy={handleDeploy}
          touchMode={isTouchUi}
          graphicsTouchMode={touchMode}
          gamepadMode={gamepadUiActive}
          initialView={menuLandingView}
          touchLayoutEnabled={touchLayout.enabled}
          onTouchLayoutChange={handleTouchLayoutChange}
          onEditTouchLayout={handleEditTouchLayout}
        />
      )}

      {gameVisible && countdownIntro && <DeployIntro snapshot={snapshot} />}

      {gameVisible && phase !== 'menu' && !countdownIntro && !(pveMode && phase === 'ended') && (
        <Hud
          store={store}
          snapshot={snapshot}
          gore={preferences.settings.gore}
          showFps={preferences.settings.showFps}
          touchMode={isTouchUi}
          gamepadMode={gamepadUiActive}
          onRespawnNow={handleRespawnNow}
          onOpenClass={handleOpenClassFromHud}
        />
      )}

      {gameVisible && zombieShopOpen && (
        <ZombieShop
          snapshot={snapshot}
          onBuyWeapon={handleZombieBuyWeapon}
          onBuyAmmo={handleZombieBuyAmmo}
          onStartNextWave={handleNextZombieWave}
        />
      )}

      {gameVisible && phase === 'playing' && snapshot.destiny?.stage === 'weaponSelect' && (
        <DestinyWeaponSelect
          snapshot={snapshot}
          mode="start"
          onConfirm={handleDestinyLoadout}
          onBack={handleDestinyLoadoutBack}
        />
      )}

      {gameVisible && phase === 'playing' && snapshot.destiny?.stage === 'levelClear' && (
        <DestinyUpgradeCards snapshot={snapshot} onChoose={handleDestinyCard} />
      )}

      {gameVisible && phase === 'playing' && isTouchUi && snapshot.player.alive && !zombieIntermission && !countdownIntro && !destinyOverlayOpen && (
        <TouchControls
          snapshot={snapshot}
          onMove={handleVirtualMove}
          onLook={handleVirtualLook}
          onVirtualMouse={handleVirtualMouse}
          onVirtualKey={handleVirtualKey}
          onPause={handleTouchPause}
          touchLayout={touchLayout}
          touchPositions={touchPositions}
        />
      )}

      {showTdmTouchLayer && (
        <TdmTouchLayer
          snapshot={snapshot}
          onOpenClass={openLiveClass}
          onThrow={handleThrow}
          onUseSkill={handleUseSkill}
          touchLayout={touchLayout}
          touchPositions={touchPositions}
        />
      )}

      {gameVisible && phase === 'playing' && snapshot.flash && <FlashOverlay flash={snapshot.flash} />}

      {gameVisible && phase === 'playing' && waveCurtain && (
        <WaveTransition kind={waveCurtain.kind} wave={waveCurtain.wave} />
      )}

      {gameVisible && phase === 'paused' && !classMenu && (
        <PauseMenu
          snapshot={snapshot}
          settings={preferences.settings}
          onSettingsChange={updateSettings}
          touchMode={touchMode}
          onResume={handleResume}
          onRestart={handleRestart}
          onQuit={handleQuit}
          onOpenClass={openLiveClass}
          onOpenLoadout={() => setPauseLoadoutOpen(true)}
          touchLayoutEnabled={touchLayout.enabled}
          onTouchLayoutChange={handleTouchLayoutChange}
          onEditTouchLayout={handleEditTouchLayout}
        />
      )}

      {gameVisible && phase === 'paused' && pauseLoadoutOpen && snapshot.destiny && (
        <DestinyWeaponSelect
          snapshot={snapshot}
          mode="pause"
          onConfirm={handleApplyDestinyLoadout}
          onBack={() => setPauseLoadoutOpen(false)}
        />
      )}

      {gameVisible && phase === 'ended' && snapshot.zombieResult && (
        <ZombieResultsScreen
          result={snapshot.zombieResult}
          onPlayAgain={handlePlayAgain}
          onMenu={handleQuit}
        />
      )}

      {gameVisible && phase === 'ended' && snapshot.destinyResult && (
        <DestinyResultsScreen
          result={snapshot.destinyResult}
          onPlayAgain={handlePlayAgain}
          onMenu={handleQuit}
        />
      )}

      {gameVisible && phase === 'ended' && !snapshot.zombieResult && !snapshot.destinyResult && snapshot.result && (
        <ResultsScreen
          result={snapshot.result}
          onPlayAgain={handlePlayAgain}
          onMenu={handleQuit}
          onChangeMap={handleChangeMap}
        />
      )}

      {gameVisible && classMenu && (
        <ClassMenu
          mode={classMenu.mode}
          selected={classMenu.selected}
          currentClassId={currentClassId}
          pendingClassId={pendingClassId !== currentClassId ? pendingClassId : null}
          gamepadMode={gamepadUiActive}
          onSelect={handleClassSelect}
          onConfirm={handleClassConfirm}
          onCancel={handleClassCancel}
        />
      )}

      {editingTouchLayout && (
        <TouchLayoutEditor
          layout={touchLayout}
          viewport={touchViewport}
          onSave={handleSaveTouchLayout}
          onCancel={() => setEditingTouchLayout(false)}
        />
      )}

      {!(phase === 'menu' || phase === 'paused' || phase === 'ended' || zombieShopOpen || countdownIntro || destinyOverlayOpen) && (
        <div className="rotate-device" role="status">
          <SnowflakeIcon size={38} />
          <strong>ROTATE</strong>
        </div>
      )}
      </div>
    </div>
  );
}
