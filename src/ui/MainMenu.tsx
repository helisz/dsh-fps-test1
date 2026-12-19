import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_MATCH_CONFIG,
  DIFFICULTIES,
  GAME_TITLE,
  MAPS,
  SCORE_LIMIT_OPTIONS,
  TEAM_SIZE_MAX,
  TEAM_SIZE_MIN,
  TIME_LIMIT_OPTIONS,
} from '../game/config';
import type { Difficulty, GameSettings, MapId, MatchConfig } from '../game/types';
import { HowToPlay } from './HowToPlay';
import { SettingsFields } from './SettingsFields';
import { useFullscreen } from './fullscreen';
import { CrownIcon, FullscreenIcon, SkullIcon, SnowflakeIcon } from './icons';
import { BackIcon, CloseIcon, FlagIcon, QuestionIcon, RefreshIcon, SettingsIcon } from './uiIcons';
import { APP_VERSION } from '../version';
import { LOGO_MARK_URL } from './brand';
import { hardRefreshWithCacheClear } from './hardRefresh';

interface MainMenuProps {
  config: MatchConfig;
  settings: GameSettings;
  onConfigChange: (config: MatchConfig) => void;
  onSettingsChange: (settings: GameSettings) => void;
  onDeploy: () => void;
  touchMode: boolean;
  /** Raw touch mode used for graphics resolution presets (differs from touch UI when a gamepad is active). */
  graphicsTouchMode?: boolean;
  gamepadMode?: boolean;
  /** Opening screen; 'deploy' is used when returning from the TDM results screen. */
  initialView?: 'home' | 'deploy';
  touchLayoutEnabled?: boolean;
  onTouchLayoutChange?: (enabled: boolean) => void;
  onEditTouchLayout?: () => void;
}

type MenuView = 'home' | 'mode' | 'deploy';
type MenuModal = 'settings' | 'howto' | null;

const PRESETS = [1, 3, 5, 10];
const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];
const TDM_MAPS = MAPS.filter((m) => m.mode === 'tdm');
const ZOMBIE_MAPS = MAPS.filter((m) => m.mode === 'zombie');
const DESTINY_MAPS = MAPS.filter((m) => m.mode === 'destiny');
const TITLE_LINE = 'Winter does not forgive.';

export function MainMenu({
  config,
  settings,
  onConfigChange,
  onSettingsChange,
  onDeploy,
  touchMode,
  graphicsTouchMode,
  gamepadMode = false,
  initialView = 'home',
  touchLayoutEnabled = false,
  onTouchLayoutChange,
  onEditTouchLayout,
}: MainMenuProps) {
  const [view, setView] = useState<MenuView>(initialView);
  const [modal, setModal] = useState<MenuModal>(null);
  const [refreshing, setRefreshing] = useState(false);
  const fullscreen = useFullscreen();
  const activeMap = MAPS.find((m) => m.id === config.mapId) ?? MAPS[0];
  const activeMode = activeMap.mode;
  const lastTdmMapRef = useRef<MapId>(activeMap.mode === 'tdm' ? activeMap.id : TDM_MAPS[0].id);

  useEffect(() => {
    if (activeMap.mode === 'tdm') lastTdmMapRef.current = activeMap.id;
  }, [activeMap.id, activeMap.mode]);

  useEffect(() => {
    if (!modal) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modal]);

  const handleCacheRefresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      await hardRefreshWithCacheClear();
    } catch {
      setRefreshing(false);
    }
  };

  const setConfig = (patch: Partial<MatchConfig>) => onConfigChange({ ...config, ...patch });
  const setTeam = (team: 'blue' | 'red', value: number) => {
    const clamped = Math.max(TEAM_SIZE_MIN, Math.min(TEAM_SIZE_MAX, value));
    if (team === 'blue') setConfig({ blueSize: clamped });
    else setConfig({ redSize: clamped });
  };
  const resetTdmOptions = () => {
    setConfig({
      difficulty: DEFAULT_MATCH_CONFIG.difficulty,
      playerTeam: DEFAULT_MATCH_CONFIG.playerTeam,
      blueSize: DEFAULT_MATCH_CONFIG.blueSize,
      redSize: DEFAULT_MATCH_CONFIG.redSize,
      scoreLimit: DEFAULT_MATCH_CONFIG.scoreLimit,
      timeLimit: DEFAULT_MATCH_CONFIG.timeLimit,
    });
  };
  const chooseMode = (mode: 'tdm' | 'zombie' | 'destiny') => {
    setConfig({
      mapId:
        mode === 'destiny'
          ? DESTINY_MAPS[0].id
          : mode === 'zombie'
            ? ZOMBIE_MAPS[0].id
            : lastTdmMapRef.current,
    });
    setModal(null);
    setView('deploy');
  };

  const visibleMaps =
    activeMode === 'zombie' ? ZOMBIE_MAPS : activeMode === 'destiny' ? DESTINY_MAPS : TDM_MAPS;
  const isZombie = activeMode === 'zombie';
  const isDestiny = activeMode === 'destiny';

  const fullscreenButton =
    fullscreen.supported && !fullscreen.isFullscreen ? (
      <button
        type="button"
        className="ui-icon-btn ui-fullscreen-btn"
        aria-label="Enter fullscreen"
        title="Fullscreen"
        onClick={() => void fullscreen.toggle()}
      >
        <FullscreenIcon size={18} />
        <span>FULLSCREEN</span>
      </button>
    ) : null;

  const settingsButton = (
    <button
      type="button"
      className="ui-icon-btn"
      aria-label="Settings"
      title="Settings"
      onClick={() => setModal('settings')}
    >
      <SettingsIcon size={18} />
    </button>
  );

  const helpButton = (
    <button
      type="button"
      className="ui-icon-btn"
      aria-label="How to play"
      title="How to play"
      onClick={() => setModal('howto')}
    >
      <QuestionIcon size={18} />
    </button>
  );

  const modalOverlay = modal ? (
    <div
      className="ui-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={modal === 'settings' ? 'Settings' : 'How to play'}
      onClick={() => setModal(null)}
    >
      <section className="ui-modal" onClick={(event) => event.stopPropagation()}>
        <header className="ui-modal-head">
          <h2>{modal === 'settings' ? 'Settings' : 'How to play'}</h2>
          <button type="button" className="ui-icon-btn ui-modal-close" aria-label="Close" onClick={() => setModal(null)}>
            <CloseIcon size={16} />
          </button>
        </header>
        <div className="ui-modal-body">
          {modal === 'settings' ? (
            <SettingsFields
              settings={settings}
              onChange={onSettingsChange}
              touchMode={graphicsTouchMode ?? touchMode}
              touchLayoutEnabled={touchLayoutEnabled}
              onTouchLayoutChange={onTouchLayoutChange}
              onEditTouchLayout={onEditTouchLayout}
            />
          ) : (
            <HowToPlay touchMode={touchMode} gamepadMode={gamepadMode} />
          )}
        </div>
      </section>
    </div>
  ) : null;

  if (view === 'mode') {
    return (
      <div className="ui-menu ui-menu--mode">
        <div className="ui-topbar">
          <button
            type="button"
            className="ui-icon-btn ui-back"
            aria-label="Back"
            title="Back"
            onClick={() => setView('home')}
          >
            <BackIcon size={20} />
          </button>
          <h1 className="ui-page-title">MODE SELECTION</h1>
          {helpButton}
        </div>

        <div className="ui-mode-grid" role="group" aria-label="Mode selection">
          <button
            type="button"
            className={'ui-mode-card ui-mode-card--tdm' + (activeMode === 'tdm' ? ' is-current' : '')}
            aria-label="TDM, Team Death Match"
            onClick={() => chooseMode('tdm')}
          >
            <span className="ui-mode-icon">
              <SnowflakeIcon size={72} />
            </span>
            <strong className="ui-mode-title">TDM</strong>
            <span className="ui-mode-sub">Team Death Match</span>
          </button>
          <button
            type="button"
            className={'ui-mode-card ui-mode-card--zombie' + (activeMode === 'zombie' ? ' is-current' : '')}
            aria-label="Zombie, Zombie Survival Night"
            onClick={() => chooseMode('zombie')}
          >
            <span className="ui-mode-icon">
              <SkullIcon size={72} />
            </span>
            <strong className="ui-mode-title">ZOMBIE</strong>
            <span className="ui-mode-sub">Zombie Survival Night</span>
          </button>
          <button
            type="button"
            className={'ui-mode-card ui-mode-card--destiny' + (activeMode === 'destiny' ? ' is-current' : '')}
            aria-label="Destiny, Endless Roguelite Arena"
            onClick={() => chooseMode('destiny')}
          >
            <span className="ui-mode-icon">
              <CrownIcon size={72} />
            </span>
            <strong className="ui-mode-title">DESTINY</strong>
            <span className="ui-mode-sub">Endless Roguelite Arena</span>
          </button>
        </div>
        {modalOverlay}
      </div>
    );
  }

  if (view === 'deploy') {
    return (
      <div className="ui-menu ui-menu--deploy">
        <div className="ui-topbar">
          <button
            type="button"
            className="ui-icon-btn ui-back"
            aria-label="Back"
            title="Back"
            onClick={() => setView('mode')}
          >
            <BackIcon size={20} />
          </button>
          <div
            className={
              'ui-mode-chip' +
              (isZombie ? ' ui-mode-chip--zombie' : isDestiny ? ' ui-mode-chip--destiny' : '')
            }
          >
            {isDestiny ? (
              <CrownIcon size={14} />
            ) : isZombie ? (
              <SkullIcon size={14} />
            ) : (
              <SnowflakeIcon size={14} />
            )}
            <span>{isDestiny ? 'DESTINY' : isZombie ? 'ZOMBIE' : 'TEAM DEATH MATCH'}</span>
          </div>
          {helpButton}
        </div>

        <div className="ui-map-layout">
          <div className="ui-map-column">
            <span className="ui-column-title">MAP LIST</span>
            <div className="ui-maps" role="radiogroup" aria-label="Map">
            {visibleMaps.map((map) => {
              const selected = map.id === activeMap.id;
              return (
                <button
                  key={map.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  className={'ui-map' + (selected ? ' is-selected' : '')}
                  onClick={() => setConfig({ mapId: map.id })}
                >
                  <strong className="ui-map-title">{map.name}</strong>
                  <span className="ui-map-line">
                    {map.size} · {map.blurb}
                  </span>
                </button>
              );
            })}
            </div>
          </div>

          <div className="ui-options-column">
            <button
              type="button"
              className="ui-cta ui-deploy-cta"
              aria-label="Deploy match"
              onClick={onDeploy}
            >
              DEPLOY
            </button>
            <span className="ui-column-title">GAME OPTIONS</span>
            <div className="ui-options">
            {!isZombie && !isDestiny && (
              <div className="ui-form-row ui-form-row--team" role="group" aria-label="Player team">
                <span className="ui-form-label">TEAM</span>
                <div className="ui-team-select">
                  {(['blue', 'red'] as const).map((team) => (
                    <button
                      key={team}
                      type="button"
                      aria-pressed={config.playerTeam === team}
                      className={`ui-team-btn ui-team-btn--${team}${config.playerTeam === team ? ' is-active' : ''}`}
                      onClick={() => setConfig({ playerTeam: team })}
                    >
                      <FlagIcon size={17} className="ui-team-flag" />
                      <span>{team === 'blue' ? 'BLUE' : 'RED'}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="ui-form-row ui-form-row--difficulty" role="group" aria-label="Difficulty">
              <span className="ui-form-label">DIFFICULTY</span>
              <div className="ui-seg">
                {DIFFICULTY_ORDER.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={config.difficulty === id}
                    className={config.difficulty === id ? 'is-active' : ''}
                    onClick={() => setConfig({ difficulty: id })}
                  >
                    {DIFFICULTIES[id].label}
                  </button>
                ))}
              </div>
            </div>

            {!isZombie && !isDestiny && (
              <div className="ui-config" role="group" aria-label="Match configuration">
                <div className={'ui-form-row' + (config.playerTeam === 'blue' ? ' is-player-team' : '')}>
                  <span className="ui-form-label ui-form-label--blue">
                    BLUE TEAM
                    {config.playerTeam === 'blue' && <span className="ui-team-you">YOU</span>}
                  </span>
                  <div className="ui-step">
                    <button
                      type="button"
                      aria-label="Remove one from blue team"
                      disabled={config.blueSize <= TEAM_SIZE_MIN}
                      onClick={() => setTeam('blue', config.blueSize - 1)}
                    >
                      −
                    </button>
                    <output aria-label="Blue team size">{config.blueSize}</output>
                    <button
                      type="button"
                      aria-label="Add one to blue team"
                      disabled={config.blueSize >= TEAM_SIZE_MAX}
                      onClick={() => setTeam('blue', config.blueSize + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className={'ui-form-row' + (config.playerTeam === 'red' ? ' is-player-team' : '')}>
                  <span className="ui-form-label ui-form-label--red">
                    RED TEAM
                    {config.playerTeam === 'red' && <span className="ui-team-you">YOU</span>}
                  </span>
                  <div className="ui-step">
                    <button
                      type="button"
                      aria-label="Remove one from red team"
                      disabled={config.redSize <= TEAM_SIZE_MIN}
                      onClick={() => setTeam('red', config.redSize - 1)}
                    >
                      −
                    </button>
                    <output aria-label="Red team size">{config.redSize}</output>
                    <button
                      type="button"
                      aria-label="Add one to red team"
                      disabled={config.redSize >= TEAM_SIZE_MAX}
                      onClick={() => setTeam('red', config.redSize + 1)}
                    >
                      +
                    </button>
                  </div>
                </div>
                <div className="ui-form-row">
                  <span className="ui-form-label">SQUAD</span>
                  <div className="ui-presets" role="group" aria-label="Squad preset">
                    {PRESETS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={config.blueSize === n && config.redSize === n}
                        className={config.blueSize === n && config.redSize === n ? 'is-active' : ''}
                        onClick={() => setConfig({ blueSize: n, redSize: n })}
                      >
                        {n}v{n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="ui-form-row">
                  <span className="ui-form-label">KILLS</span>
                  <div className="ui-seg">
                    {SCORE_LIMIT_OPTIONS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={config.scoreLimit === n}
                        className={config.scoreLimit === n ? 'is-active' : ''}
                        onClick={() => setConfig({ scoreLimit: n })}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="ui-form-row">
                  <span className="ui-form-label">TIME</span>
                  <div className="ui-seg">
                    {TIME_LIMIT_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={config.timeLimit === sec}
                        className={config.timeLimit === sec ? 'is-active' : ''}
                        onClick={() => setConfig({ timeLimit: sec })}
                      >
                        {sec / 60}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            {!isZombie && !isDestiny && (
              <div className="ui-options-reset">
                <button
                  type="button"
                  className="ui-btn ui-options-reset-btn"
                  onClick={resetTdmOptions}
                  title="Normal · 5v5 · 60 kills · 5 min"
                >
                  RESET DEFAULTS
                </button>
              </div>
            )}
          </div>
          </div>
        </div>

        {modalOverlay}
      </div>
    );
  }

  return (
    <div className="ui-menu ui-menu--title">
      <button
        type="button"
        className={'ui-icon-btn ui-refresh-btn' + (refreshing ? ' is-busy' : '')}
        aria-label={refreshing ? 'Refreshing and clearing cache' : 'Refresh and clear cache'}
        title="REFRESH / CLEAR CACHE"
        disabled={refreshing}
        onClick={() => void handleCacheRefresh()}
      >
        <RefreshIcon size={18} />
      </button>
      <div className="ui-toolbar">
        {fullscreenButton}
        {settingsButton}
        {helpButton}
      </div>
      <div className="ui-brand">
        <img className="ui-brand-logo" src={LOGO_MARK_URL} alt="" draggable={false} />
        <h1 className="ui-logo">{GAME_TITLE}</h1>
        <p className="ui-tagline">{TITLE_LINE}</p>
        <button type="button" className="ui-play" onClick={() => setView('mode')}>
          PLAY
        </button>
      </div>
      <div className="ui-version" aria-label={`Version ${APP_VERSION}`}>
        v{APP_VERSION}
      </div>
      {modalOverlay}
    </div>
  );
}
