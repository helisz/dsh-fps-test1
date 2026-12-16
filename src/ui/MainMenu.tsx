import { useEffect, useRef, useState } from 'react';
import {
  DIFFICULTIES,
  GAME_SUBTITLE,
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
import { FullscreenIcon, SkullIcon, SnowflakeIcon, TargetIcon } from './icons';

interface MainMenuProps {
  config: MatchConfig;
  settings: GameSettings;
  onConfigChange: (config: MatchConfig) => void;
  onSettingsChange: (settings: GameSettings) => void;
  onDeploy: () => void;
  touchMode: boolean;
}

type MenuView = 'home' | 'deploy';
type MenuModal = 'settings' | 'howto' | null;

const PRESETS = [1, 3, 5, 10];
const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];
const TDM_MAPS = MAPS.filter((m) => m.mode === 'tdm');
const ZOMBIE_MAPS = MAPS.filter((m) => m.mode === 'zombie');

export function MainMenu({ config, settings, onConfigChange, onSettingsChange, onDeploy, touchMode }: MainMenuProps) {
  const [view, setView] = useState<MenuView>('home');
  const [modal, setModal] = useState<MenuModal>(null);
  const fullscreen = useFullscreen();
  const blueBots = config.blueSize - 1;
  const bots = blueBots + config.redSize;
  const difficulty = DIFFICULTIES[config.difficulty];
  const activeMap = MAPS.find((m) => m.id === config.mapId) ?? MAPS[0];
  const activeMode = activeMap.mode;
  const lastTdmMapRef = useRef<MapId>(activeMap.mode === 'tdm' ? activeMap.id : TDM_MAPS[0].id);

  useEffect(() => {
    if (activeMap.mode === 'tdm') {
      lastTdmMapRef.current = activeMap.id;
    }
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
  const selectModeTab = (mode: 'tdm' | 'zombie') => {
    if (mode === activeMode) return;
    if (mode === 'zombie') {
      setConfig({ mapId: ZOMBIE_MAPS[0].id });
    } else {
      setConfig({ mapId: lastTdmMapRef.current });
    }
  };
  const visibleMaps = activeMode === 'zombie' ? ZOMBIE_MAPS : TDM_MAPS;
  const deployLabel = `${config.blueSize}v${config.redSize}`;

  const fullscreenButton =
    fullscreen.supported && !fullscreen.isFullscreen ? (
      <button
        type="button"
        className="menu-fullscreen"
        aria-label="Enter fullscreen"
        onClick={() => void fullscreen.toggle()}
      >
        <FullscreenIcon size={15} />
        <span>Fullscreen</span>
      </button>
    ) : null;

  if (view === 'deploy') {
    return (
      <div className="main-menu main-menu--deploy">
        {fullscreenButton}
        <div className="deploy-left">
          <div className="deploy-map-section">
            <button type="button" className="deploy-back" onClick={() => setView('home')}>
              <span aria-hidden="true">←</span> Back
            </button>

            <div className="deploy-map-header">
              <span className="panel-kicker">Select battlefield</span>
              <h2>Map selection</h2>
            </div>

            <div className="mode-tabs" role="tablist" aria-label="Game mode">
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'tdm'}
                className={`mode-tab${activeMode === 'tdm' ? ' is-active' : ''}`}
                onClick={() => selectModeTab('tdm')}
              >
                <SnowflakeIcon size={13} />
                <span>TEAM DEATHMATCH</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeMode === 'zombie'}
                className={`mode-tab mode-tab--zombie${activeMode === 'zombie' ? ' is-active' : ''}`}
                onClick={() => selectModeTab('zombie')}
              >
                <SkullIcon size={13} />
                <span>ZOMBIE SURVIVAL (PVE)</span>
              </button>
            </div>

            <div className="map-list" role="radiogroup" aria-label="Map selection">
              {visibleMaps.map((map) => {
                const isSelected = map.id === activeMap.id;
                return (
                  <button
                    key={map.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`map-card${isSelected ? ' is-selected' : ''}`}
                    onClick={() => setConfig({ mapId: map.id })}
                  >
                    <div className="map-card-top">
                      <span className="map-card-badge">
                        {map.mode === 'zombie' ? <SkullIcon size={14} /> : <SnowflakeIcon size={14} />}
                        {map.tag}
                      </span>
                      <span className="map-card-state">{isSelected ? 'Selected' : 'Select'}</span>
                    </div>
                    <strong className="map-card-title">{map.name}</strong>
                    <p className="map-card-blurb">{map.blurb}</p>
                    <div className="map-card-meta">
                      <span>
                        <TargetIcon size={13} /> {map.size}
                      </span>
                      <span>{map.mode === 'zombie' ? 'Zombie Survival' : 'Team Deathmatch'}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="menu-panel-wrap">
          <section className="menu-panel" aria-label="Match setup">
            <div className="panel-body">
              <div className="match-tab">
                <div className="panel-heading panel-heading--deploy">
                  <div>
                    <span className="panel-kicker">Before you drop in</span>
                    <h2>Match setup</h2>
                  </div>
                  <button type="button" className="deploy-button deploy-button--header" onClick={onDeploy}>
                    <span className="deploy-glow" aria-hidden="true" />
                    <span className="deploy-label">DEPLOY</span>
                    <span className="deploy-sub">
                      {activeMode === 'zombie'
                        ? `${activeMap.name.toUpperCase()} · SOLO · ${difficulty.label.toUpperCase()}`
                        : `${activeMap.name.toUpperCase()} · ${deployLabel} · ${bots} ${bots === 1 ? 'BOT' : 'BOTS'}`}
                    </span>
                  </button>
                </div>

                {activeMode === 'tdm' && (
                  <>
                <div className="squad-card squad-card--blue">
                  <div className="squad-copy">
                    <span className="squad-label">Blue squad</span>
                    <strong>You + {blueBots} {blueBots === 1 ? 'bot' : 'bots'}</strong>
                    <span className="squad-help">You are always on blue. Everyone else is a bot.</span>
                  </div>
                  <div className="stepper">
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
                  <div className="squad-pips" aria-hidden="true">
                    {Array.from({ length: TEAM_SIZE_MAX }, (_, i) => (
                      <span key={i} className={i < config.blueSize ? 'is-on' : ''} />
                    ))}
                  </div>
                </div>

                <div className="squad-card squad-card--red">
                  <div className="squad-copy">
                    <span className="squad-label">Red squad</span>
                    <strong>{config.redSize} {config.redSize === 1 ? 'bot' : 'bots'}</strong>
                    <span className="squad-help">They push, strafe, reload, and hold their lanes.</span>
                  </div>
                  <div className="stepper">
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
                  <div className="squad-pips" aria-hidden="true">
                    {Array.from({ length: TEAM_SIZE_MAX }, (_, i) => (
                      <span key={i} className={i < config.redSize ? 'is-on' : ''} />
                    ))}
                  </div>
                </div>

                <div className="option-row">
                  <span className="option-label">Quick preset</span>
                  <div className="segmented segmented--presets">
                    {PRESETS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        className={config.blueSize === n && config.redSize === n ? 'is-active' : ''}
                        onClick={() => setConfig({ blueSize: n, redSize: n })}
                      >
                        {n}v{n}
                      </button>
                    ))}
                  </div>
                </div>
                  </>
                )}

                {activeMode === 'zombie' && (
                  <div className="zombie-brief">
                    <div className="zombie-brief-head">
                      <span className="panel-kicker">Solo PvE</span>
                      <h3>Survive the Night</h3>
                    </div>
                    <p className="zombie-brief-copy">
                      You are the only blue survivor. Zombies climb through eight windows, press the hall, and send a
                      brute through the front door every fifth wave.
                    </p>
                    <div className="zombie-brief-grid">
                      <span><strong>START</strong> P-9 sidearm</span>
                      <span><strong>BUY</strong> SMG · Shotgun · LMG</span>
                      <span><strong>HOLD</strong> The manor · 1 life</span>
                    </div>
                  </div>
                )}

                <div className="option-block">
                  <span className="option-label">{activeMode === 'zombie' ? 'Difficulty' : 'Bot difficulty'}</span>
                  <div className="segmented segmented--three">
                    {DIFFICULTY_ORDER.map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={config.difficulty === id ? 'is-active' : ''}
                        onClick={() => setConfig({ difficulty: id })}
                      >
                        {DIFFICULTIES[id].label}
                      </button>
                    ))}
                  </div>
                  <p className="option-help">
                    {activeMode === 'zombie'
                      ? 'Easy, Normal and Hard scale zombie health, damage and wave size. More zombies, tougher brutes.'
                      : difficulty.blurb}
                  </p>
                </div>

                {activeMode === 'tdm' && (
                <div className="option-split">
                  <div className="option-block">
                    <span className="option-label">Kill limit</span>
                    <div className="segmented">
                      {SCORE_LIMIT_OPTIONS.map((n) => (
                        <button
                          key={n}
                          type="button"
                          className={config.scoreLimit === n ? 'is-active' : ''}
                          onClick={() => setConfig({ scoreLimit: n })}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="option-block">
                    <span className="option-label">Time limit</span>
                    <div className="segmented">
                      {TIME_LIMIT_OPTIONS.map((sec) => (
                        <button
                          key={sec}
                          type="button"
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

                <div className="setup-summary">
                  <span className="setup-summary-icon">
                    <SnowflakeIcon size={18} />
                  </span>
                  <span>
                    {activeMode === 'zombie' ? (
                      <>
                        <strong>Spooky House</strong> · Solo · {difficulty.label} · waves of walkers, runners,
                        spitters and a brute every fifth wave.
                      </>
                    ) : (
                      <>
                        <strong>{config.blueSize} vs {config.redSize}</strong> on <strong>{activeMap.name}</strong> ·{' '}
                        {bots} {bots === 1 ? 'bot' : 'bots'} on the ice · first to {config.scoreLimit} or{' '}
                        {config.timeLimit / 60} minutes.
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="main-menu main-menu--title">
      <div className="title-texture" aria-hidden="true" />
      {fullscreenButton}

      <div className="title-stage">
        <span className="eyebrow">
          <SnowflakeIcon size={16} />
          Team Deathmatch · Zombie Survival (PvE)
        </span>

        <div className="title-hero">
          <div className="title-row title-row--centered">
            <h1 className="menu-title">{GAME_TITLE}</h1>
            <SnowflakeIcon className="title-snowflake" size={58} />
          </div>
          <div className="menu-subtitle menu-subtitle--centered">{GAME_SUBTITLE}</div>
          <p className="menu-tagline menu-tagline--centered">Fast guns. Cold blood. One frozen arena.</p>
        </div>

        <div className="title-actions">
          <button
            type="button"
            className="deploy-button title-start-btn"
            onClick={() => {
              setModal(null);
              setView('deploy');
            }}
          >
            <span className="deploy-glow" aria-hidden="true" />
            <span className="deploy-label">START</span>
            <span className="deploy-sub">
              {activeMode === 'zombie'
                ? `${activeMap.name.toUpperCase()} · SOLO PVE · ${difficulty.label.toUpperCase()}`
                : `${deployLabel} · ${bots} ${bots === 1 ? 'BOT' : 'BOTS'} · ${difficulty.label.toUpperCase()}`}
            </span>
          </button>

          <div className="title-secondary-row">
            <button type="button" className="title-secondary-btn" onClick={() => setModal('settings')}>
              Settings
            </button>
            <button type="button" className="title-secondary-btn" onClick={() => setModal('howto')}>
              How to play
            </button>
          </div>
        </div>
      </div>

      {modal && (
        <div
          className="menu-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={modal === 'settings' ? 'Settings' : 'How to play'}
          onClick={() => setModal(null)}
        >
          <section className="menu-modal" onClick={(event) => event.stopPropagation()}>
            <header className="menu-modal-head">
              <div>
                <span className="panel-kicker">{modal === 'settings' ? 'Tune it your way' : 'Field manual'}</span>
                <h2>{modal === 'settings' ? 'Settings' : 'How to play'}</h2>
              </div>
              <button
                type="button"
                className="menu-modal-close"
                aria-label="Close dialog"
                onClick={() => setModal(null)}
              >
                ×
              </button>
            </header>
            <div className="menu-modal-body">
              {modal === 'settings' ? (
                <SettingsFields settings={settings} onChange={onSettingsChange} />
              ) : (
                <HowToPlay touchMode={touchMode} />
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
