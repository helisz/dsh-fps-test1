import { formatTime } from '../game/config';
import type { ZombieRunResult } from '../game/types';
import { SkullIcon } from './icons';

interface ZombieResultsScreenProps {
  result: ZombieRunResult;
  onPlayAgain: () => void;
  onMenu: () => void;
}

export function ZombieResultsScreen({ result, onPlayAgain, onMenu }: ZombieResultsScreenProps) {
  return (
    <div className="results-overlay results-overlay--defeat zombie-results-overlay" role="dialog" aria-modal="true" aria-label="Zombie run results">
      <div className="results-card zombie-results-card">
        <div className="results-top">
          <div className="results-heading">
            <span className="eyebrow">
              <SkullIcon size={16} /> Run over · The house wins
            </span>
            <h2 className="results-title">YOU DIED</h2>
            <span className="results-kicker">SPOOKY HOUSE</span>
            <p className="results-line">The dead keep coming. Hold the rooms longer next time.</p>
          </div>
          <div className="zombie-results-score">
            <div>
              <span>WAVE REACHED</span>
              <strong>{result.wave}</strong>
            </div>
            <div>
              <span>POINTS EARNED</span>
              <strong>{result.points}</strong>
            </div>
          </div>
        </div>

        <div className="zombie-results-grid">
          <div>
            <span>ZOMBIES KILLED</span>
            <strong>{result.kills}</strong>
          </div>
          <div>
            <span>HEADSHOT KILLS</span>
            <strong>{result.headshots}</strong>
          </div>
          <div>
            <span>TIME SURVIVED</span>
            <strong>{formatTime(result.durationSeconds)}</strong>
          </div>
          <div>
            <span>WAVE CLEARED</span>
            <strong>{Math.max(0, result.wave - 1)}</strong>
          </div>
        </div>

        <div className="results-actions">
          <button type="button" className="btn btn--primary btn--xl" onClick={onPlayAgain}>
            TRY AGAIN
            <span className="btn-sub">Restart from Wave 1</span>
          </button>
          <button type="button" className="btn btn--ghost btn--xl" onClick={onMenu}>
            MAIN MENU
            <span className="btn-sub">Back to the title screen</span>
          </button>
        </div>
      </div>
    </div>
  );
}
