import { MAPS, MATCH_COUNTDOWN } from '../game/config';
import type { GameSnapshot } from '../game/types';
import { SkullIcon, SnowflakeIcon } from './icons';

export function DeployIntro({ snapshot }: { snapshot: GameSnapshot }) {
  const map = MAPS.find((m) => m.id === snapshot.mapId) ?? MAPS[0];
  const mode = map.mode;
  const fade = Math.max(0, Math.min(1, snapshot.countdown / MATCH_COUNTDOWN));
  const count = Math.max(0, Math.ceil(snapshot.countdown));

  return (
    <div
      className={'deploy-intro deploy-intro--' + mode}
      role="status"
      aria-label={'Deploying ' + (mode === 'zombie' ? 'Zombie' : 'TDM') + ' on ' + map.name}
    >
      <div className="deploy-intro-bg" style={{ opacity: fade }} />
      <div className="deploy-intro-content">
        <div className="deploy-intro-meta">
          {mode === 'zombie' ? <SkullIcon size={18} /> : <SnowflakeIcon size={18} />}
          <span>{mode === 'zombie' ? 'ZOMBIE' : 'TDM'}</span>
          <span className="deploy-intro-sep">·</span>
          <span>{map.name}</span>
        </div>
        <strong className="deploy-intro-count" aria-hidden="true">
          {count}
        </strong>
      </div>
    </div>
  );
}
