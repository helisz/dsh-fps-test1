import { useState } from 'react';
import { formatTime } from '../game/config';
import type { MatchResult } from '../game/types';
import { ScoreboardTable } from './ScoreboardTable';
import { CrownIcon } from './icons';

interface ResultsScreenProps {
  result: MatchResult;
  onPlayAgain: () => void;
  onMenu: () => void;
}

const OUTCOME_COPY = {
  victory: { title: 'VICTORY', line: 'The ice is yours.' },
  defeat: { title: 'DEFEAT', line: 'The cold takes the rest.' },
  draw: { title: 'DRAW', line: 'No one leaves clean.' },
} as const;

export function ResultsScreen({ result, onPlayAgain, onMenu }: ResultsScreenProps) {
  const copy = OUTCOME_COPY[result.outcome];
  const p = result.player;
  const [showScores, setShowScores] = useState(false);

  return (
    <div
      className={'ui-overlay ui-overlay--results ui-overlay--' + result.outcome}
      role="dialog"
      aria-modal="true"
      aria-label="Match results"
    >
      <div className="ui-panel ui-results">
        <div className="ui-result-top">
          <div className="ui-result-head">
            <h2 className="ui-result-title">{copy.title}</h2>
            <p className="ui-result-line">{copy.line}</p>
          </div>
          <div className="ui-result-score" aria-label={'Blue ' + result.blueScore + ', Red ' + result.redScore}>
            <span className="ui-score-label">BLUE</span>
            <span className="ui-score-blue">{result.blueScore}</span>
            <span className="ui-score-dash">—</span>
            <span className="ui-score-red">{result.redScore}</span>
            <span className="ui-score-label">RED</span>
          </div>
        </div>

        <div className="ui-result-stats">
          <span className="ui-stat">
            <b>{p.kills}</b>
            <span>Kills</span>
          </span>
          <span className="ui-stat">
            <b>{p.deaths}</b>
            <span>Deaths</span>
          </span>
          <span className="ui-stat">
            <b>{p.kd.toFixed(2)}</b>
            <span>K/D</span>
          </span>
          <span className="ui-stat">
            <b>{p.accuracy}%</b>
            <span>Acc</span>
          </span>
          <span className="ui-stat">
            <b>{formatTime(result.durationSeconds)}</b>
            <span>Time</span>
          </span>
        </div>

        {result.mvp && (
          <div className={'ui-mvp' + (result.mvp.isPlayer ? ' is-you' : '')}>
            <CrownIcon size={15} />
            <span>MVP</span>
            <strong>{result.mvp.name}</strong>
          </div>
        )}

        <div className="ui-result-actions">
          <button type="button" className="ui-btn" onClick={onMenu}>
            MENU
          </button>
          <button
            type="button"
            className="ui-btn"
            aria-expanded={showScores}
            onClick={() => setShowScores((open) => !open)}
          >
            {showScores ? 'HIDE SCORES' : 'SCORES'}
          </button>
        </div>
        {showScores && (
          <div className="ui-result-board">
            <ScoreboardTable rows={result.scoreboard} />
          </div>
        )}
      </div>
      <button type="button" className="ui-cta" onClick={onPlayAgain}>
        PLAY AGAIN
      </button>
    </div>
  );
}
