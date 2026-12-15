import { formatTime } from '../game/config';
import type { MatchResult } from '../game/types';
import { ScoreboardTable } from './ScoreboardTable';
import { CrownIcon, HeadshotIcon, SkullIcon, SnowflakeIcon, TargetIcon } from './icons';

interface ResultsScreenProps {
  result: MatchResult;
  onPlayAgain: () => void;
  onMenu: () => void;
}

const OUTCOME_COPY = {
  victory: {
    title: 'VICTORY',
    kicker: 'BLUE SQUAD OWNS THE ICE',
    line: 'The blizzard breaks. Your squad is still standing.',
  },
  defeat: {
    title: 'DEFEAT',
    kicker: 'RED SQUAD FROZE YOU OUT',
    line: 'A cold ending. Reload, rethink, and take the rematch.',
  },
  draw: {
    title: 'DRAW',
    kicker: 'EVEN ON THE ICE',
    line: 'Nobody wins. The snow keeps both squads.',
  },
} as const;

export function ResultsScreen({ result, onPlayAgain, onMenu }: ResultsScreenProps) {
  const copy = OUTCOME_COPY[result.outcome];
  const p = result.player;
  const endLabel = result.endReason === 'score' ? 'KILL LIMIT REACHED' : 'TIME EXPIRED';

  return (
    <div className={`results-overlay results-overlay--${result.outcome}`} role="dialog" aria-modal="true" aria-label="Match results">
      <div className="results-card">
        <div className="results-top">
          <div className="results-heading">
            <span className="eyebrow">
              <SnowflakeIcon size={16} /> Match complete · {endLabel}
            </span>
            <h2 className="results-title">{copy.title}</h2>
            <span className="results-kicker">{copy.kicker}</span>
            <p className="results-line">{copy.line}</p>
          </div>
          <div className="results-score">
            <div className="final-score final-score--blue">
              <span>BLUE</span>
              <strong>{result.blueScore}</strong>
            </div>
            <div className="final-score-mid">
              <span className="final-dash">—</span>
              <small>{formatTime(result.durationSeconds)}</small>
            </div>
            <div className="final-score final-score--red">
              <strong>{result.redScore}</strong>
              <span>RED</span>
            </div>
          </div>
        </div>

        <div className="results-body">
          <div className="results-side">
            <div className="personal-card">
              <div className="personal-head">
                <span className="panel-kicker">Your night</span>
                <h3>Combat report</h3>
              </div>
              <div className="stat-grid">
                <div className="stat">
                  <span className="stat-value">{p.kills}</span>
                  <span className="stat-label">Kills</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{p.deaths}</span>
                  <span className="stat-label">Deaths</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{p.kd.toFixed(2)}</span>
                  <span className="stat-label">K / D</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{p.accuracy}%</span>
                  <span className="stat-label">Accuracy</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{p.headshots}</span>
                  <span className="stat-label">
                    <HeadshotIcon size={12} /> Headshot kills
                  </span>
                </div>
                <div className="stat">
                  <span className="stat-value">{p.damage}</span>
                  <span className="stat-label">Damage dealt</span>
                </div>
              </div>
              <div className="personal-meta">
                <span>
                  <TargetIcon size={14} /> {p.shotsHit} / {p.shotsFired} shots on target
                </span>
              </div>
            </div>

            <div className={`mvp-card${result.mvp?.isPlayer ? ' mvp-card--you' : ''}`}>
              <div className="mvp-crown">
                <CrownIcon size={28} />
              </div>
              {result.mvp ? (
                <>
                  <span className="panel-kicker">Match MVP</span>
                  <strong>{result.mvp.name}</strong>
                  <span className="mvp-line">
                    {result.mvp.kills} kills · {result.mvp.deaths} deaths ·{' '}
                    <span className={`team-tag team-tag--${result.mvp.team}`}>{result.mvp.team}</span>
                  </span>
                </>
              ) : (
                <>
                  <span className="panel-kicker">Match MVP</span>
                  <strong>Nobody</strong>
                  <span className="mvp-line">A quiet night on the ice.</span>
                </>
              )}
            </div>

            <div className="results-gore">
              <SkullIcon size={18} />
              <span>Blood on the snow: {result.blueScore + result.redScore} eliminations</span>
            </div>
          </div>

          <div className="results-board">
            <div className="panel-heading">
              <div>
                <span className="panel-kicker">Final tally</span>
                <h3>Scoreboard</h3>
              </div>
              <span className="results-limit">First to {result.scoreLimit}</span>
            </div>
            <ScoreboardTable rows={result.scoreboard} />
          </div>
        </div>

        <div className="results-actions">
          <button type="button" className="btn btn--primary btn--xl" onClick={onPlayAgain}>
            PLAY AGAIN
            <span className="btn-sub">Same squads · same frostbite</span>
          </button>
          <button type="button" className="btn btn--ghost btn--xl" onClick={onMenu}>
            MAIN MENU
            <span className="btn-sub">Change squads or settings</span>
          </button>
        </div>
      </div>
    </div>
  );
}
