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
  onBack: () => void;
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

export function DestinyWeaponSelect({ snapshot, mode, onConfirm, onBack }: DestinyWeaponSelectProps) {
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
  const activeTypeInfo =
    DESTINY_WEAPON_TYPES.find((entry) => entry.id === activeType) ?? DESTINY_WEAPON_TYPES[0];
  const ready = selected.length === DESTINY_LOADOUT_SIZE;

  const pick = (id: WeaponId) => {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((entry) => entry !== id);
      if (current.length < DESTINY_LOADOUT_SIZE) return [...current, id];
      // Both slots are full: replace the second slot so browsing stays quick.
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
        <header className="destiny-loadout-header">
          <div className="destiny-loadout-heading">
            <span className="destiny-eyebrow">DESTINY</span>
            <h2 className="destiny-title">{mode === 'pause' ? 'CHANGE LOADOUT' : 'CHOOSE LOADOUT'}</h2>
          </div>
        </header>

        <section className="destiny-equipping" aria-label="Equipping">
          <div className="destiny-section-head">
            <span className="destiny-section-title">EQUIPPING</span>
            <button
              type="button"
              className="destiny-clear-btn"
              disabled={selected.length === 0}
              onClick={() => setSelected([])}
            >
              CLEAR
            </button>
          </div>
          <div className="destiny-equip-slots">
            {[0, 1].map((slot) => {
              const id = selected[slot];
              const def = id ? WEAPONS[id] : null;
              return (
                <div key={slot} className={`destiny-equip-slot${def ? ' is-filled' : ''}`}>
                  <span className="destiny-equip-slot-key">{slot + 1}</span>
                  {def && id ? (
                    <>
                      <span className="destiny-equip-slot-icon">
                        <WeaponIcon weapon={id} size={64} />
                      </span>
                      <span className="destiny-equip-slot-info">
                        <strong>{def.name}</strong>
                        <em>
                          {DESTINY_WEAPON_TYPES.find((entry) => entry.id === def.weaponType)?.label ??
                            def.weaponType}
                        </em>
                      </span>
                      <button
                        type="button"
                        className="destiny-equip-slot-remove"
                        onClick={() => setSelected((current) => current.filter((entry) => entry !== id))}
                        aria-label={`Remove ${def.name}`}
                      >
                        ×
                      </button>
                    </>
                  ) : (
                    <span className="destiny-equip-slot-empty">EMPTY SLOT</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <section className="destiny-armory" aria-label="Armory">
          <div className="destiny-section-head">
            <span className="destiny-section-title">ARMORY</span>
            <span className="destiny-armory-count">{selected.length}/2 EQUIPPED</span>
          </div>
          <div className="destiny-armory-body">
            <div className="destiny-armory-types" role="tablist" aria-label="Weapon types">
              {DESTINY_WEAPON_TYPES.map((type) => {
                const count = destinyWeaponsOfType(type.id).length;
                const chosen = selected.some((id) => WEAPONS[id]?.weaponType === type.id);
                return (
                  <button
                    key={type.id}
                    type="button"
                    role="tab"
                    aria-selected={activeType === type.id}
                    className={`destiny-armory-type${activeType === type.id ? ' is-active' : ''}${chosen ? ' has-selected' : ''}`}
                    onClick={() => setActiveType(type.id)}
                  >
                    <span>{type.label}</span>
                    {chosen ? <i aria-hidden="true" /> : null}
                    <em>{count}</em>
                  </button>
                );
              })}
            </div>
            <div className="destiny-armory-listbox" role="tabpanel" aria-label={`${activeTypeInfo.label} weapons`}>
              <div className="destiny-armory-list-head">
                <strong>{activeTypeInfo.label}</strong>
                <span>{weapons.length} AVAILABLE</span>
              </div>
              <div className="destiny-armory-list">
                {weapons.map((id) => {
                  const def = WEAPONS[id];
                  const slotIndex = selected.indexOf(id);
                  const chosen = slotIndex >= 0;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`destiny-armory-row${chosen ? ' is-selected' : ''}`}
                      onClick={() => pick(id)}
                      aria-pressed={chosen}
                      aria-label={`${chosen ? 'Remove' : 'Select'} ${def.name}`}
                    >
                      <span className="destiny-armory-row-icon">
                        <WeaponIcon weapon={id} size={74} />
                      </span>
                      <strong className="destiny-armory-row-name">{def.name}</strong>
                      <span className="destiny-armory-row-stats">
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
                      <span className={`destiny-armory-row-tag${chosen ? ' is-chosen' : ''}`}>
                        {chosen ? `SLOT ${slotIndex + 1}` : 'EQUIP'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <div className="destiny-loadout-actions">
          <button
            type="button"
            className="ui-btn destiny-loadout-back"
            onClick={onBack}
            aria-label="Back to previous page"
          >
            BACK
          </button>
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
