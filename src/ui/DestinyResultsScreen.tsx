import { formatTime } from '../game/config';
import type { DestinyRunResult } from '../game/types';

interface DestinyResultsScreenProps {
  result: DestinyRunResult;
  onPlayAgain: () => void;
  onMenu: () => void;
}

export function DestinyResultsScreen({ result, onPlayAgain, onMenu }: DestinyResultsScreenProps) {
  return (
    <div
      className="ui-overlay ui-overlay--results ui-overlay--defeat ui-destiny-results"
      role="dialog"
      aria-modal="true"
      aria-label="Destiny run results"
    >
      <div className="ui-panel ui-results">
        <div className="ui-result-head">
          <h2 className="ui-result-title">RUN ENDED</h2>
          <p className="ui-result-line">The sanctum claims another challenger.</p>
        </div>
        <div className="ui-hero-stats">
          <span className="ui-hero">
            <span>Level</span>
            <strong>{result.level}</strong>
          </span>
          <span className="ui-hero">
            <span>Wave</span>
            <strong>{result.wave}</strong>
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
