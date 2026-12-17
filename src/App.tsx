import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { DEFAULT_PREFERENCES, GAME_TITLE, sanitizeConfig, sanitizePreferences, sanitizeSettings } from './game/config';
import { Game } from './game/Game';
import { GameStore } from './game/store';
import type { AppPreferences, GameSettings, MatchConfig, WeaponId } from './game/types';
import { DeployIntro } from './ui/DeployIntro';
import { Hud } from './ui/Hud';
import { MainMenu } from './ui/MainMenu';
import { PauseMenu } from './ui/PauseMenu';
import { ResultsScreen } from './ui/ResultsScreen';
import { TouchControls } from './ui/TouchControls';
import { ZombieShop } from './ui/ZombieShop';
import { ZombieResultsScreen } from './ui/ZombieResultsScreen';
import { useFullscreen } from './ui/fullscreen';
import { SnowflakeIcon } from './ui/icons';

const STORAGE_KEY = 'frostbite:prefs:v1';

function loadPreferences(): AppPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return sanitizePreferences(JSON.parse(raw));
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
    return coarse || (noHover && navigator.maxTouchPoints > 0);
  } catch {
    return false;
  }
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
  const [ready, setReady] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);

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
    if (snapshot.phase === 'menu') {
      gameRef.current?.setMap(preferences.config.mapId);
    }
  }, [preferences.config.mapId, snapshot.phase]);

  const updateConfig = useCallback((config: MatchConfig) => {
    setPreferences((prev) => ({ ...prev, config: sanitizeConfig(config) }));
  }, []);

  const updateSettings = useCallback((settings: GameSettings) => {
    setPreferences((prev) => ({ ...prev, settings: sanitizeSettings(settings) }));
  }, []);

  const handleDeploy = useCallback(() => {
    gameRef.current?.startMatch(preferences.config);
  }, [preferences.config]);

  const handleResume = useCallback(() => {
    gameRef.current?.requestResume();
  }, []);

  const handleRestart = useCallback(() => {
    gameRef.current?.startMatch(preferences.config, 'restart');
  }, [preferences.config]);

  const handleQuit = useCallback(() => {
    gameRef.current?.quitToMenu();
  }, []);

  const handlePlayAgain = useCallback(() => {
    gameRef.current?.startMatch(preferences.config, 'again');
  }, [preferences.config]);

  const handleZombieBuyWeapon = useCallback((id: WeaponId) => {
    gameRef.current?.buyZombieWeapon(id);
  }, []);

  const handleZombieBuyAmmo = useCallback((id: WeaponId) => {
    gameRef.current?.buyZombieAmmo(id);
  }, []);

  const handleZombieBuyHealth = useCallback(() => {
    gameRef.current?.buyZombieHealth();
  }, []);

  const handleNextZombieWave = useCallback(() => {
    gameRef.current?.startNextZombieWave();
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
    gameRef.current?.pause('Paused. Tap RESUME to jump back in.');
  }, []);

  const phase = snapshot.phase;
  const isZombie = snapshot.mapId === 'spooky-house' || !!snapshot.zombie;
  const zombieShopOpen = phase === 'playing' && snapshot.zombie?.stage === 'intermission';
  const countdownIntro = phase === 'playing' && snapshot.countdown > 0;
  const gameVisible = ready && !fatal;
  const showFullscreenBtn = fullscreen.supported && !fullscreen.isFullscreen;

  return (
    <div className={`app app--${phase}${touchMode ? ' is-touch' : ''}${showFullscreenBtn ? ' has-fullscreen-btn' : ''}`}>
      <canvas ref={canvasRef} className="game-canvas" aria-label="FROSTBITE game world" />

      {!fatal && (
        <div className={`boot-curtain${ready ? ' is-hidden' : ''}`} aria-hidden={ready}>
          <SnowflakeIcon size={46} className="boot-flake" />
          <div className="boot-wordmark">{GAME_TITLE}</div>
          <div className="boot-line">Lacing up the ice...</div>
        </div>
      )}

      {fatal && (
        <div className="fatal-screen" role="alert">
          <SnowflakeIcon size={40} />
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
          touchMode={touchMode}
        />
      )}

      {gameVisible && countdownIntro && <DeployIntro snapshot={snapshot} />}

      {gameVisible && phase !== 'menu' && !countdownIntro && !(isZombie && phase === 'ended') && (
        <Hud store={store} snapshot={snapshot} gore={preferences.settings.gore} touchMode={touchMode} />
      )}

      {gameVisible && zombieShopOpen && (
        <ZombieShop
          snapshot={snapshot}
          onBuyWeapon={handleZombieBuyWeapon}
          onBuyAmmo={handleZombieBuyAmmo}
          onBuyHealth={handleZombieBuyHealth}
          onStartNextWave={handleNextZombieWave}
        />
      )}

      {gameVisible && phase === 'playing' && touchMode && snapshot.player.alive && !zombieShopOpen && !countdownIntro && (
        <TouchControls
          snapshot={snapshot}
          onMove={handleVirtualMove}
          onLook={handleVirtualLook}
          onVirtualMouse={handleVirtualMouse}
          onVirtualKey={handleVirtualKey}
          onPause={handleTouchPause}
        />
      )}

      {gameVisible && phase === 'paused' && (
        <PauseMenu
          snapshot={snapshot}
          settings={preferences.settings}
          onSettingsChange={updateSettings}
          onResume={handleResume}
          onRestart={handleRestart}
          onQuit={handleQuit}
        />
      )}

      {gameVisible && phase === 'ended' && snapshot.zombieResult && (
        <ZombieResultsScreen
          result={snapshot.zombieResult}
          onPlayAgain={handlePlayAgain}
          onMenu={handleQuit}
        />
      )}

      {gameVisible && phase === 'ended' && !snapshot.zombieResult && snapshot.result && (
        <ResultsScreen result={snapshot.result} onPlayAgain={handlePlayAgain} onMenu={handleQuit} />
      )}

      {!(phase === 'menu' || phase === 'paused' || phase === 'ended' || zombieShopOpen || countdownIntro) && (
        <div className="rotate-device" role="status">
          <SnowflakeIcon size={38} />
          <strong>ROTATE</strong>
        </div>
      )}
    </div>
  );
}
