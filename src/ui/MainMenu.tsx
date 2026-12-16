import { useState } from 'react';
import {
  DIFFICULTIES,
  GAME_SUBTITLE,
  GAME_TITLE,
  SCORE_LIMIT_OPTIONS,
  TEAM_SIZE_MAX,
  TEAM_SIZE_MIN,
  TIME_LIMIT_OPTIONS,
} from '../game/config';
import type { Difficulty, GameSettings, MatchConfig } from '../game/types';
import { HowToPlay } from './HowToPlay';
import { SettingsFields } from './SettingsFields';
import { useFullscreen } from './fullscreen';
import { BotIcon, FlameIcon, FullscreenIcon, SnowflakeIcon, TargetIcon } from './icons';

interface MainMenuProps {
  config: MatchConfig;
  settings: GameSettings;
  onConfigChange: (config: MatchConfig) => void;
  onSettingsChange: (settings: GameSettings) => void;
  onDeploy: () => void;
  touchMode: boolean;
}

type MenuTab = 'settings' | 'howto';
type MenuView = 'home' | 'deploy';

const TABS: Array<{ id: MenuTab; label: string }> = [
  { id: 'settings', label: 'Settings' },
  { id: 'howto', label: 'How to play' },
];

const MAPS = [
  {
    id: 'ice-arena',
    name: 'Ice Arena',
    tag: 'Symmetrical · 3 lanes',
    blurb: 'Central frozen bastion flanked by snow bunkers, crate cover, and crystal sightlines.',
    size: '60 × 40m',
  },
] as const;

const PRESETS = [1, 3, 5, 10];
const DIFFICULTY_ORDER: Difficulty[] = ['easy', 'normal', 'hard'];

export function MainMenu({ config, settings, onConfigChange, onSettingsChange, onDeploy, touchMode }: MainMenuProps) {
  const [view, setView] = useState<MenuView>('home');
  const [tab, setTab] = useState<MenuTab>('settings');
  const [selectedMap, setSelectedMap] = useState<string>(MAPS[0].id);
  const fullscreen = useFullscreen();
  const blueBots = config.blueSize - 1;
  const bots = blueBots + config.redSize;
  const difficulty = DIFFICULTIES[config.difficulty];
  const activeMap = MAPS.find((m) => m.id === selectedMap) ?? MAPS[0];

  const setConfig = (patch: Partial<MatchConfig>) => onConfigChange({ ...config, ...patch });
  const setTeam = (team: 'blue' | 'red', value: number) => {
    const clamped = Math.max(TEAM_SIZE_MIN, Math.min(TEAM_SIZE_MAX, value));
    if (team === 'blue') setConfig({ blueSize: clamped });
    else setConfig({ redSize: clamped });
  };
  const deployLabel = `${config.blueSize}v${config.redSize}`;

  const fullscreenButton = fullscreen.supported ? (
    <button
      type="button"
      className={`menu-fullscreen${fullscreen.isFullscreen ? ' is-on' : ''}`}
      aria-label={fullscreen.isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
      onClick={() => void fullscreen.toggle()}
    >
      <FullscreenIcon size={14} />
      <span>{fullscreen.isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}</span>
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

            <div className="map-list" role="radiogroup" aria-label="Map selection">
              {MAPS.map((map) => {
                const isSelected = map.id === activeMap.id;
                return (
                  <button
                    key={map.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`map-card${isSelected ? ' is-selected' : ''}`}
                    onClick={() => setSelectedMap(map.id)}
                  >
                    <div className="map-card-top">
                      <span className="map-card-badge">
                        <SnowflakeIcon size={14} />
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
                      <span>Team Deathmatch</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="deploy-bottom-cta">
            <div className="deploy-block">
              <button type="button" className="deploy-button" onClick={onDeploy}>
                <span className="deploy-glow" aria-hidden="true" />
                <span className="deploy-label">DEPLOY</span>
                <span className="deploy-sub">
                  {activeMap.name.toUpperCase()} · {deployLabel} · {bots} {bots === 1 ? 'BOT' : 'BOTS'} ·{' '}
                  {difficulty.label.toUpperCase()}
                </span>
              </button>
              <p className="deploy-hint">
                {touchMode ? (
                  <>
                    Left stick moves · drag right side or hold FIRE/AIM to look. Tap DEPLOY to start.
                  </>
                ) : (
                  <>
                    Your mouse is captured on deploy. Press <kbd>ESC</kbd> to pause.
                  </>
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="menu-panel-wrap">
          <section className="menu-panel" aria-label="Match setup">
            <div className="panel-body">
              <div className="match-tab">
                <div className="panel-heading">
                  <div>
                    <span className="panel-kicker">Before you drop in</span>
                    <h2>Match setup</h2>
                  </div>
                  <span className="bot-budget">
                    <BotIcon size={18} />
                    {bots} bots
                  </span>
                </div>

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

                <div className="option-block">
                  <span className="option-label">Bot difficulty</span>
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
                  <p className="option-help">{difficulty.blurb}</p>
                </div>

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

                <div className="setup-summary">
                  <span className="setup-summary-icon">
                    <SnowflakeIcon size={18} />
                  </span>
                  <span>
                    <strong>{config.blueSize} vs {config.redSize}</strong> on <strong>{activeMap.name}</strong> ·{' '}
                    {bots} {bots === 1 ? 'bot' : 'bots'} on the ice · first to {config.scoreLimit} or{' '}
                    {config.timeLimit / 60} minutes.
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
    <div className="main-menu">
      {fullscreenButton}
      <div className="menu-hero">
        <div className="menu-topline">
          <span className="eyebrow">
            <SnowflakeIcon size={16} />
            Bot-powered team deathmatch
          </span>
          <span className="menu-version">Local build 1.1</span>
        </div>

        <div className="menu-title-block">
          <div className="title-row">
            <h1 className="menu-title">{GAME_TITLE}</h1>
            <SnowflakeIcon className="title-snowflake" size={58} />
          </div>
          <div className="menu-subtitle">{GAME_SUBTITLE}</div>
          <p className="menu-tagline">Fast guns. Cold blood. One frozen arena.</p>
          <div className="feature-chips">
            <span>
              <FlameIcon size={14} /> Three weapons
            </span>
            <span>
              <TargetIcon size={14} /> One frozen arena
            </span>
            <span>
              <BotIcon size={14} /> Bots with opinions
            </span>
          </div>
        </div>

        <div className="deploy-block">
          <button type="button" className="deploy-button" onClick={() => setView('deploy')}>
            <span className="deploy-glow" aria-hidden="true" />
            <span className="deploy-label">DEPLOY</span>
            <span className="deploy-sub">
              {deployLabel} · {bots} {bots === 1 ? 'BOT' : 'BOTS'} · {difficulty.label.toUpperCase()}
            </span>
          </button>
          <p className="deploy-hint">
            {touchMode ? (
              <>
                Tap DEPLOY to pick a map and configure your match.
              </>
            ) : (
              <>
                Click DEPLOY to pick a map and configure your match.
              </>
            )}
          </p>
        </div>

        <div className="menu-footnote">
          <span>
            <span className="dot dot--blue" /> Blue squad: you + {blueBots} {blueBots === 1 ? 'bot' : 'bots'}
          </span>
          <span>
            <span className="dot dot--red" /> Red squad: {config.redSize} {config.redSize === 1 ? 'bot' : 'bots'}
          </span>
        </div>
      </div>

      <div className="menu-panel-wrap">
        <section className="menu-panel" aria-label="Game options">
          <div className="panel-tabs" role="tablist" aria-label="Menu sections">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`panel-tab${tab === t.id ? ' is-active' : ''}`}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="panel-body">
            {tab === 'settings' && (
              <div className="settings-tab" role="tabpanel">
                <div className="panel-heading">
                  <div>
                    <span className="panel-kicker">Tune it your way</span>
                    <h2>Settings</h2>
                  </div>
                </div>
                <SettingsFields settings={settings} onChange={onSettingsChange} />
              </div>
            )}

            {tab === 'howto' && (
              <div className="howto-tab" role="tabpanel">
                <HowToPlay touchMode={touchMode} />
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
