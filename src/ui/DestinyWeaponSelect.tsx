import { useMemo, useState } from 'react';
import { WEAPONS } from '../game/config';
import {
  DESTINY_LOADOUT_POOL,
  DESTINY_LOADOUT_SIZE,
  DESTINY_WEAPON_TYPES,
  destinyWeaponsOfType,
} from '../game/destiny/destinyData';
import type { GameSnapshot, WeaponId, WeaponType } from '../game/types';
import { WeaponIcon } from './icons';

interface DestinyWeaponSelectProps {
  snapshot: GameSnapshot;
  mode: 'start' | 'pause';
  onConfirm: (ids: WeaponId[]) => void;
  onCancel?: () => void;
}

function sanitizeSelection(input: readonly WeaponId[] | undefined): WeaponId[] {
  if (!input) return [];
  const out: WeaponId[] = [];
  for (const id of input) {
    if (DESTINY_LOADOUT_POOL.includes(id) && !out.includes(id) && out.length < DESTINY_LOADOUT_SIZE) {
      out.push(id);
    }
  }
  return out;
}

export function DestinyWeaponSelect({ snapshot, mode, onConfirm, onCancel }: DestinyWeaponSelectProps) {
  const initial = useMemo(
    () =>
      sanitizeSelection(
        snapshot.destiny?.loadout && snapshot.destiny.loadout.length > 0
          ? snapshot.destiny.loadout
          : undefined,
      ),
    [snapshot.destiny?.loadout],
  );
  const [selected, setSelected] = useState<WeaponId[]>(initial);
  const [activeType, setActiveType] = useState<WeaponType>(() => {
    const first = initial[0];
    if (first && WEAPONS[first]) return WEAPONS[first].weaponType;
    return 'pistol';
  });

  const weapons = useMemo(() => destinyWeaponsOfType(activeType), [activeType]);
  const ready = selected.length === DESTINY_LOADOUT_SIZE;

  const pick = (id: WeaponId) => {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((entry) => entry !== id);
      if (current.length < DESTINY_LOADOUT_SIZE) return [...current, id];
      // Both slots are full: replace the second slot so browsing feels quick.
      return [current[0], id];
    });
  };

  return (
    <div
      className={`ui-overlay ui-overlay--destiny destiny-weapon-overlay${mode === 'pause' ? ' destiny-weapon-overlay--pause' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'pause' ? 'Change Destiny loadout' : 'Choose your starting loadout'}
    >
      <div className="ui-panel destiny-panel destiny-loadout-panel">
        <header className="destiny-panel-head">
          <span className="destiny-eyebrow">DESTINY</span>
          <h2 className="destiny-title">{mode === 'pause' ? 'CHANGE LOADOUT' : 'CHOOSE LOADOUT'}</h2>
          <p className="destiny-sub">
            Choose 2 weapons. Ammo is infinite. Perks are kept when you swap.
          </p>
        </header>

        <div className="destiny-loadout-slots" aria-label="Selected weapons">
          {[0, 1].map((slot) => {
            const id = selected[slot];
            const def = id ? WEAPONS[id] : null;
            return (
              <div
                key={slot}
                className={`destiny-loadout-slot${def ? ' is-filled' : ''}`}
              >
                <span className="destiny-loadout-slot-key">{slot + 1}</span>
                {def && id ? (
                  <>
                    <span className="destiny-loadout-slot-icon">
                      <WeaponIcon weapon={id} size={86} />
                    </span>
                    <span className="destiny-loadout-slot-info">
                      <strong>{def.name}</strong>
                      <em>
                        {DESTINY_WEAPON_TYPES.find((entry) => entry.id === def.weaponType)?.label ??
                          def.weaponType}
                      </em>
                    </span>
                    <button
                      type="button"
                      className="destiny-loadout-slot-remove"
                      onClick={() => setSelected((current) => current.filter((entry) => entry !== id))}
                      aria-label={`Remove ${def.name}`}
                    >
                      ×
                    </button>
                  </>
                ) : (
                  <span className="destiny-loadout-slot-empty">EMPTY SLOT</span>
                )}
              </div>
            );
          })}
        </div>

        <div className="destiny-type-tabs" role="tablist" aria-label="Weapon types">
          {DESTINY_WEAPON_TYPES.map((type) => {
            const count = destinyWeaponsOfType(type.id).length;
            const chosen = selected.some((id) => WEAPONS[id]?.weaponType === type.id);
            return (
              <button
                key={type.id}
                type="button"
                role="tab"
                aria-selected={activeType === type.id}
                className={`destiny-type-tab${activeType === type.id ? ' is-active' : ''}${chosen ? ' has-selected' : ''}`}
                onClick={() => setActiveType(type.id)}
              >
                <span>{type.label}</span>
                <em>{count}</em>
              </button>
            );
          })}
        </div>

        <div className="destiny-weapon-grid destiny-weapon-grid--armory">
          {weapons.map((id) => {
            const def = WEAPONS[id];
            const slotIndex = selected.indexOf(id);
            const chosen = slotIndex >= 0;
            return (
              <button
                key={id}
                type="button"
                className={`destiny-weapon-card destiny-armory-card${chosen ? ' is-selected' : ''}`}
                onClick={() => pick(id)}
                aria-pressed={chosen}
                aria-label={`${chosen ? 'Remove' : 'Select'} ${def.name}`}
              >
                <span className="destiny-armory-card-top">
                  <span className="destiny-armory-type">
                    {DESTINY_WEAPON_TYPES.find((entry) => entry.id === def.weaponType)?.label}
                  </span>
                  {chosen ? <span className="destiny-armory-slot">SLOT {slotIndex + 1}</span> : null}
                </span>
                <span className="destiny-armory-silhouette">
                  <WeaponIcon weapon={id} size={176} />
                </span>
                <strong className="destiny-card-name">{def.name}</strong>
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

        <div className="destiny-loadout-actions">
          <button
            type="button"
            className="ui-btn destiny-loadout-clear"
            disabled={selected.length === 0}
            onClick={() => setSelected([])}
          >
            CLEAR
          </button>
          {mode === 'pause' && onCancel ? (
            <button type="button" className="ui-btn" onClick={onCancel}>
              CANCEL
            </button>
          ) : null}
          <button
            type="button"
            className="ui-btn ui-btn--primary destiny-loadout-confirm"
            disabled={!ready}
            onClick={() => {
              if (ready) onConfirm(selected);
            }}
          >
            {mode === 'pause' ? 'APPLY LOADOUT' : 'DEPLOY'}
          </button>
        </div>
      </div>
    </div>
  );
}
