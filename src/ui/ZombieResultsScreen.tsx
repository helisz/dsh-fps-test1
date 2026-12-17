import { formatTime } from '../game/config';
import type { ZombieRunResult } from '../game/types';

interface ZombieResultsScreenProps {
  result: ZombieRunResult;
  onPlayAgain: () => void;
  onMenu: () => void;
}

export function ZombieResultsScreen({ result, onPlayAgain, onMenu }: ZombieResultsScreenProps) {
  return (
    <div
      className="ui-overlay ui-overlay--results ui-overlay--defeat ui-zombie-results"
      role="dialog"
      aria-modal="true"
      aria-label="Zombie run results"
    >
      <div className="ui-panel ui-results">
        <div className="ui-result-head">
          <h2 className="ui-result-title">RUN OVER</h2>
          <p className="ui-result-line">The house keeps its dead.</p>
        </div>
        <div className="ui-hero-stats">
          <span className="ui-hero">
            <span>Wave</span>
            <strong>{result.wave}</strong>
          </span>
          <span className="ui-hero">
            <span>Points</span>
            <strong>{result.points}</strong>
          </span>
        </div>
        <div className="ui-result-stats">
          <span className="ui-stat">
            <b>{result.kills}</b>
            <span>Kills</span>
          </span>
          <span className="ui-stat">
            <b>{result.headshots}</b>
            <span>Headshots</span>
          </span>
          <span className="ui-stat">
            <b>{formatTime(result.durationSeconds)}</b>
            <span>Time</span>
          </span>
        </div>
        <div className="ui-result-actions">
          <button type="button" className="ui-btn" onClick={onMenu}>
            MENU
          </button>
        </div>
      </div>
      <button type="button" className="ui-cta" onClick={onPlayAgain}>
        RETRY
      </button>
    </div>
  );
}
