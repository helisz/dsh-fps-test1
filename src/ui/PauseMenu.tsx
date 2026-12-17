import { useState } from 'react';
import type { GameSettings, GameSnapshot } from '../game/types';
import { SettingsFields } from './SettingsFields';
import { SkullIcon } from './icons';
import { CoinIcon, SettingsIcon } from './uiIcons';

interface PauseMenuProps {
  snapshot: GameSnapshot;
  settings: GameSettings;
  onSettingsChange: (settings: GameSettings) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export function PauseMenu({
  snapshot,
  settings,
  onSettingsChange,
  onResume,
  onRestart,
  onQuit,
}: PauseMenuProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const zombie = snapshot.zombie;

  return (
    <div className="ui-overlay ui-overlay--pause" role="dialog" aria-modal="true" aria-label="Game paused">
      <div className="ui-panel ui-pause-panel">
        <h2 className="ui-panel-title">PAUSED</h2>
        <div className="ui-pause-stats">
          {zombie ? (
            <>
              <span className="ui-stat-pill">W{zombie.wave}</span>
              <span className="ui-stat-pill">
                <SkullIcon size={14} />
                {zombie.remaining}
              </span>
              <span className="ui-stat-pill">
                <CoinIcon size={14} />
                {zombie.points}
              </span>
            </>
          ) : (
            <>
              <span className="ui-score-blue">{snapshot.blueScore}</span>
              <span className="ui-score-dash">—</span>
              <span className="ui-score-red">{snapshot.redScore}</span>
            </>
          )}
        </div>
        <div className="ui-pause-actions">
          <button type="button" className="ui-btn" onClick={onRestart}>
            RESTART
          </button>
          <button type="button" className="ui-btn" onClick={onQuit}>
            QUIT
          </button>
          <button
            type="button"
            className="ui-icon-btn"
            aria-label="Settings"
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((open) => !open)}
          >
            <SettingsIcon size={18} />
          </button>
        </div>
        {settingsOpen && (
          <div className="ui-pause-settings">
            <SettingsFields settings={settings} onChange={onSettingsChange} compact />
          </div>
        )}
      </div>
      <button type="button" className="ui-cta" onClick={onResume}>
        RESUME
      </button>
    </div>
  );
}
