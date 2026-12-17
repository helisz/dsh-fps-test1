import { useEffect, useRef, useState } from 'react';
import {
  DIFFICULTIES,
  GAME_TITLE,
  MAPS,
  SCORE_LIMIT_OPTIONS,
  TEAM_SIZE_MAX,
  TEAM_SIZE_MIN,
  TIME_LIMIT_OPTIONS,
  WEAPONS,
} from '../game/config';
import type { Difficulty, GameSettings, MapId, MatchConfig } from '../game/types';
import { ZOMBIE_DIFFICULTY, ZOMBIE_START_WEAPON } from '../game/zombieData';
import { SPOOKY_WINDOWS } from '../game/world/spookyHouseData';
import { HowToPlay } from './HowToPlay';
import { SettingsFields } from './SettingsFields';
import { useFullscreen } from './fullscreen';
import {
  BotIcon,
  FullscreenIcon,
  HeartIcon,
  SkullIcon,
  SnowflakeIcon,
  TargetIcon,
  WeaponIcon,
} from './icons';
import {
  BackIcon,
  ChevronIcon,
  ClockIcon,
  CloseIcon,
  QuestionIcon,
  SettingsIcon,
  WindowIcon,
} from './uiIcons';

interface MainMenuProps {
  config: MatchConfig;
  settings: GameSettings;
  onConfigChange: (config: MatchConfig) => void;
  onSettingsChange: (settings: GameSettings) => void;
  onDeploy: () => void;
  touchMode: boolean;
}

type MenuView = 'home' | 'mode' | 'deploy';
type MenuModal = 'settings' | 'howto' | null;

const PRESETS = [1, 3, 5, 10];
const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];
const TDM_MAPS = MAPS.filter((m) => m.mode === 'tdm');
const ZOMBIE_MAPS = MAPS.filter((m) => m.mode === 'zombie');
const FIRST_BOSS_WAVE = 5;
const TITLE_LINE = 'Winter does not forgive.';

function formatMultiplier(value: number): string {
  return value.toFixed(2).replace(/0$/, '');
}

export function MainMenu({ config, settings, onConfigChange, onSettingsChange, onDeploy, touchMode }: MainMenuProps) {
  const [view, setView] = useState<MenuView>('home');
  const [modal, setModal] = useState<MenuModal>(null);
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

  const setConfig = (patch: Partial<MatchConfig>) => onConfigChange({ ...config, ...patch });
  const setTeam = (team: 'blue' | 'red', value: number) => {
    const clamped = Math.max(TEAM_SIZE_MIN, Math.min(TEAM_SIZE_MAX, value));
    if (team === 'blue') setConfig({ blueSize: clamped });
    else setConfig({ redSize: clamped });
  };
  const chooseMode = (mode: 'tdm' | 'zombie') => {
    setConfig({ mapId: mode === 'zombie' ? ZOMBIE_MAPS[0].id : lastTdmMapRef.current });
    setModal(null);
    setView('deploy');
  };

  const visibleMaps = activeMode === 'zombie' ? ZOMBIE_MAPS : TDM_MAPS;
  const isZombie = activeMode === 'zombie';
  const hpMultiplier = formatMultiplier(ZOMBIE_DIFFICULTY[config.difficulty].hpMult);

  const fullscreenButton =
    fullscreen.supported && !fullscreen.isFullscreen ? (
      <button
        type="button"
        className="ui-icon-btn"
        aria-label="Enter fullscreen"
        title="Fullscreen"
        onClick={() => void fullscreen.toggle()}
      >
        <FullscreenIcon size={18} />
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
            <SettingsFields settings={settings} onChange={onSettingsChange} />
          ) : (
            <HowToPlay touchMode={touchMode} />
          )}
        </div>
      </section>
    </div>
  ) : null;

  const zombieInfoRow = (
    <div className="ui-info-row" aria-label="Zombie Survival summary">
      <span className="ui-info">
        <WeaponIcon weapon={ZOMBIE_START_WEAPON} size={24} />
        {WEAPONS[ZOMBIE_START_WEAPON].shortName}
      </span>
      <span className="ui-info">
        <WindowIcon size={14} />
        {SPOOKY_WINDOWS.length} Windows
      </span>
      <span className="ui-info">
        <HeartIcon size={14} />1 Life
      </span>
      <span className="ui-info">
        <SkullIcon size={14} />
        Butcher W{FIRST_BOSS_WAVE}
      </span>
    </div>
  );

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
          <div className={'ui-mode-chip' + (isZombie ? ' ui-mode-chip--zombie' : '')}>
            {isZombie ? <SkullIcon size={14} /> : <SnowflakeIcon size={14} />}
            <span>{isZombie ? 'ZOMBIE' : 'TDM'}</span>
          </div>
          {helpButton}
        </div>

        <div className="ui-map-layout">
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

          <div className="ui-options">
            <div className="ui-difficulty" role="group" aria-label="Difficulty">
              <div className="ui-difficulty-head">
                <span className="ui-options-title">Difficulty</span>
                {isZombie && <span className="ui-difficulty-stat">{'HP ×' + hpMultiplier}</span>}
              </div>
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

            {!isZombie && (
              <details className="ui-details">
                <summary aria-label="Match options">
                  <span className="ui-sum">
                    <BotIcon size={14} />
                    {config.blueSize}v{config.redSize}
                  </span>
                  <span className="ui-sum">
                    <TargetIcon size={14} />
                    {config.scoreLimit}
                  </span>
                  <span className="ui-sum">
                    <ClockIcon size={14} />
                    {Math.round(config.timeLimit / 60)}m
                  </span>
                  <ChevronIcon className="ui-details-caret" size={16} />
                </summary>
                <div className="ui-details-body">
                  <div className="ui-squad-row">
                    <span className="ui-team ui-team--blue">BLUE</span>
                    <div className="ui-step">
                      <button
                        type="button"
                        aria-label="Remove one from blue squad"
                        disabled={config.blueSize <= TEAM_SIZE_MIN}
                        onClick={() => setTeam('blue', config.blueSize - 1)}
                      >
                        −
                      </button>
                      <output aria-label="Blue squad size">{config.blueSize}</output>
                      <button
                        type="button"
                        aria-label="Add one to blue squad"
                        disabled={config.blueSize >= TEAM_SIZE_MAX}
                        onClick={() => setTeam('blue', config.blueSize + 1)}
                      >
                        +
                      </button>
                    </div>
                    <span className="ui-versus">vs</span>
                    <span className="ui-team ui-team--red">RED</span>
                    <div className="ui-step">
                      <button
                        type="button"
                        aria-label="Remove one from red squad"
                        disabled={config.redSize <= TEAM_SIZE_MIN}
                        onClick={() => setTeam('red', config.redSize - 1)}
                      >
                        −
                      </button>
                      <output aria-label="Red squad size">{config.redSize}</output>
                      <button
                        type="button"
                        aria-label="Add one to red squad"
                        disabled={config.redSize >= TEAM_SIZE_MAX}
                        onClick={() => setTeam('red', config.redSize + 1)}
                      >
                        +
                      </button>
                    </div>
                  </div>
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
                  <div className="ui-options-split">
                    <div className="ui-option-group">
                      <span className="ui-option-label">Kills</span>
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
                    <div className="ui-option-group">
                      <span className="ui-option-label">Time</span>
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
                </div>
              </details>
            )}
          </div>
        </div>

        {isZombie && zombieInfoRow}

        <button type="button" className="ui-cta" aria-label="Deploy match" onClick={onDeploy}>
          DEPLOY
        </button>
        {modalOverlay}
      </div>
    );
  }

  return (
    <div className="ui-menu ui-menu--title">
      <div className="ui-toolbar">
        {fullscreenButton}
        {settingsButton}
        {helpButton}
      </div>
      <div className="ui-brand">
        <SnowflakeIcon className="ui-brand-icon" size={26} />
        <h1 className="ui-logo">{GAME_TITLE}</h1>
        <p className="ui-tagline">{TITLE_LINE}</p>
        <button type="button" className="ui-play" onClick={() => setView('mode')}>
          PLAY
        </button>
      </div>
      {modalOverlay}
    </div>
  );
}
