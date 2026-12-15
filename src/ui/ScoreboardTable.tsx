import { WEAPONS } from '../game/config';
import type { ScoreRow, Team } from '../game/types';
import { WeaponIcon } from './icons';

interface ScoreboardTableProps {
  rows: ScoreRow[];
  compact?: boolean;
}

function teamRows(rows: ScoreRow[], team: Team): ScoreRow[] {
  return rows
    .filter((r) => r.team === team)
    .slice()
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.name.localeCompare(b.name));
}

export function ScoreboardTable({ rows, compact = false }: ScoreboardTableProps) {
  return (
    <div className={`scoreboard-table${compact ? ' scoreboard-table--compact' : ''}`}>
      {(['blue', 'red'] as const).map((team) => {
        const list = teamRows(rows, team);
        return (
          <div className={`scoreboard-team scoreboard-team--${team}`} key={team}>
            <div className="scoreboard-team-head">
              <span className="scoreboard-team-name">
                <span className="dot" />
                {team} squad
              </span>
              <span className="scoreboard-cols">
                <span>Weapon</span>
                <span>K</span>
                <span>D</span>
              </span>
            </div>
            {list.map((row) => (
              <div className={`scoreboard-row${row.isPlayer ? ' is-player' : ''}${row.alive ? '' : ' is-down'}`} key={row.id}>
                <span className="scoreboard-player">
                  <span className={`status-dot${row.alive ? ' is-up' : ''}`} />
                  <span className="scoreboard-name">{row.name}</span>
                  {row.isPlayer && <span className="you-badge">YOU</span>}
                  {!row.isPlayer && !compact && <span className="bot-badge">BOT</span>}
                </span>
                <span className="scoreboard-cols">
                  <span className="scoreboard-weapon">
                    {row.weaponId && <WeaponIcon weapon={row.weaponId} size={34} />}
                    <span>{row.weaponId ? WEAPONS[row.weaponId].shortName : '—'}</span>
                  </span>
                  <span className="score-k">{row.kills}</span>
                  <span className="score-d">{row.deaths}</span>
                </span>
              </div>
            ))}
            {list.length === 0 && <div className="scoreboard-empty">No combatants</div>}
          </div>
        );
      })}
    </div>
  );
}
