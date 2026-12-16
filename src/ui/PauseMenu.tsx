import type { GameSettings, GameSnapshot } from '../game/types';
import { SettingsFields } from './SettingsFields';
import { SnowflakeIcon, TargetIcon } from './icons';

interface PauseMenuProps {
  snapshot: GameSnapshot;
  settings: GameSettings;
  touchMode: boolean;
  onSettingsChange: (settings: GameSettings) => void;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

export function PauseMenu({
  snapshot,
  settings,
  touchMode,
  onSettingsChange,
  onResume,
  onRestart,
  onQuit,
}: PauseMenuProps) {
  return (
    <div className="pause-overlay" role="dialog" aria-modal="true" aria-label="Game paused">
      <div className="pause-card">
        <div className="pause-main">
          <div className="pause-head">
            <span className="eyebrow">
              <SnowflakeIcon size={16} /> {snapshot.zombie ? 'Spooky House · night on hold' : 'Match on ice'}
            </span>
            <h2>PAUSED</h2>
            <p className="pause-reason">
              {snapshot.pauseReason ||
                (snapshot.zombie ? 'Take a breath. The dead will wait.' : 'Take a breath. The bots will wait.')}
            </p>
          </div>

          <div className="pause-score">
            <div className="pause-score-side pause-score-side--blue">
              <span>{snapshot.zombie ? 'WAVE' : 'BLUE'}</span>
              <strong>{snapshot.zombie ? snapshot.zombie.wave : snapshot.blueScore}</strong>
            </div>
            <div className="pause-score-mid">
              <TargetIcon size={20} />
              <span>
                {snapshot.zombie
                  ? `${snapshot.zombie.remaining} LEFT · ${snapshot.zombie.points} POINTS`
                  : `FIRST TO ${snapshot.scoreLimit}`}
              </span>
            </div>
            <div className="pause-score-side pause-score-side--red">
              <strong>{snapshot.zombie ? snapshot.zombie.kills : snapshot.redScore}</strong>
              <span>{snapshot.zombie ? 'KILLS' : 'RED'}</span>
            </div>
          </div>

          <div className="pause-actions">
            <button type="button" className="btn btn--primary btn--xl" onClick={onResume}>
              RESUME
              <span className="btn-sub">{touchMode ? 'Tap to jump back in' : 'Capture mouse and jump back in'}</span>
            </button>
            <div className="pause-secondary-actions">
              <button type="button" className="btn btn--ghost" onClick={onRestart}>
                {snapshot.zombie ? 'Restart run' : 'Restart match'}
              </button>
              <button type="button" className="btn btn--ghost" onClick={onQuit}>
                Quit to menu
              </button>
            </div>
          </div>

          <div className={`pause-keys${touchMode ? ' pause-keys--touch' : ''}`}>
            {touchMode ? (
              <>
                <div>
                  <kbd>STICK</kbd>
                  <span>Move · full tilt sprints</span>
                </div>
                <div>
                  <kbd>DRAG</kbd>
                  <span>Look</span>
                </div>
                <div>
                  <kbd>FIRE</kbd>
                  <span>Shoot</span>
                </div>
                <div>
                  <kbd>AIM</kbd>
                  <span>Aim / scope</span>
                </div>
                <div>
                  <kbd>SWAP</kbd>
                  <span>Next weapon</span>
                </div>
              </>
            ) : (
              <>
                <div>
                  <kbd>W A S D</kbd>
                  <span>Move</span>
                </div>
                <div>
                  <kbd>SHIFT</kbd>
                  <span>Sprint</span>
                </div>
                <div>
                  <kbd>SPACE</kbd>
                  <span>Jump</span>
                </div>
                <div>
                  <kbd>{snapshot.zombie ? '1 2 3 4' : '1 2 3'}</kbd>
                  <span>Weapons</span>
                </div>
                <div>
                  <kbd>TAB</kbd>
                  <span>Scoreboard</span>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="pause-settings">
          <div className="panel-heading">
            <div>
              <span className="panel-kicker">Live tuning</span>
              <h3>Settings</h3>
            </div>
          </div>
          <SettingsFields settings={settings} onChange={onSettingsChange} compact />
        </div>
      </div>
    </div>
  );
}
