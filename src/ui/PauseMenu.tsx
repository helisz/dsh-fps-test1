import type { GameSettings, GameSnapshot } from '../game/types';
import { SettingsFields } from './SettingsFields';
import { SkullIcon } from './icons';
import { CoinIcon } from './uiIcons';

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
          <button type="button" className="ui-btn ui-btn--primary ui-pause-resume" onClick={onResume}>
            RESUME
          </button>
        </div>
        <div className="ui-pause-settings" role="group" aria-label="Settings">
          <SettingsFields settings={settings} onChange={onSettingsChange} />
        </div>
      </div>
    </div>
  );
}
