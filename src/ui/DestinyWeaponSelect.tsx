import { WEAPONS } from '../game/config';
import { DESTINY_WEAPON_CHOICES } from '../game/destiny/destinyData';
import type { GameSnapshot, WeaponId } from '../game/types';
import { WeaponIcon } from './icons';

interface DestinyWeaponSelectProps {
  snapshot: GameSnapshot;
  onChoose: (id: WeaponId) => void;
}

export function DestinyWeaponSelect({ snapshot, onChoose }: DestinyWeaponSelectProps) {
  const choices = snapshot.destiny?.weaponChoices ?? [...DESTINY_WEAPON_CHOICES];
  return (
    <div
      className="ui-overlay ui-overlay--destiny destiny-weapon-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Choose your starting weapon"
    >
      <div className="ui-panel destiny-panel">
        <header className="destiny-panel-head">
          <span className="destiny-eyebrow">DESTINY · LEVEL 1</span>
          <h2 className="destiny-title">CHOOSE YOUR WEAPON</h2>
          <p className="destiny-sub">
            One weapon for the whole run. Reserve ammunition is infinite — every kill drops you deeper
            into the sanctum.
          </p>
        </header>
        <div className="destiny-weapon-grid">
          {choices.map((id) => {
            const def = WEAPONS[id];
            return (
              <button
                key={id}
                type="button"
                className="destiny-weapon-card"
                onClick={() => onChoose(id)}
                aria-label={`Choose ${def.name}`}
              >
                <span className="destiny-weapon-icon">
                  <WeaponIcon weapon={id} size={120} />
                </span>
                <strong className="destiny-card-name">{def.shortName}</strong>
                <span className="destiny-card-sub">{def.name}</span>
                <span className="destiny-weapon-blurb">{def.blurb}</span>
                <span className="destiny-weapon-stats">
                  <span>
                    <b>{def.damage}</b>
                    <em>DMG</em>
                  </span>
                  <span>
                    <b>{def.magSize}</b>
                    <em>MAG</em>
                  </span>
                  <span>
                    <b>{def.mode === 'auto' ? 'AUTO' : def.mode === 'bolt' ? 'BOLT' : 'SEMI'}</b>
                    <em>FIRE</em>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
