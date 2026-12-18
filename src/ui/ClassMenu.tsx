import { useEffect, useRef } from 'react';
import { TDM_CLASSES, TDM_CLASS_ORDER, THROWABLES } from '../game/classes';
import { WEAPONS } from '../game/config';
import type { TdmClassId } from '../game/types';
import { ClassGlyph, SkillIcon, ThrowableIcon } from './icons';

export type ClassMenuMode = 'pre' | 'live';

interface ClassMenuProps {
  mode: ClassMenuMode;
  selected: TdmClassId;
  currentClassId: TdmClassId;
  pendingClassId: TdmClassId | null;
  gamepadMode?: boolean;
  onSelect: (id: TdmClassId) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * TDM class picker. Used before the countdown (mode="pre") and in-game (mode="live",
 * opened from the touch class button, the B hotkey or the pause menu).
 */
export function ClassMenu({
  mode,
  selected,
  currentClassId,
  pendingClassId,
  gamepadMode = false,
  onSelect,
  onConfirm,
  onCancel,
}: ClassMenuProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Escape closes the dialog (and never leaves the game stuck on a paused phase).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onCancel]);

  // Start keyboard focus on the selected card so Enter/Tab work without a mouse.
  // Also scroll it into view so 320px portrait / 568px landscape open on the
  // remembered class instead of the top of the list.
  useEffect(() => {
    const target = panelRef.current?.querySelector<HTMLElement>('.ui-class-card.is-selected');
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: 'nearest' });
  }, []);

  const selectedDef = TDM_CLASSES[selected];
  const title = mode === 'pre' ? 'CHOOSE CLASS' : 'CHANGE CLASS';
  const confirmLabel = mode === 'pre' ? 'DEPLOY' : selected === currentClassId ? 'CONFIRM' : 'APPLY ON RESPAWN';
  const footNote =
    mode === 'pre'
      ? 'Deploying as ' + selectedDef.name
      : selected === currentClassId
        ? 'Keeping ' + selectedDef.name + ' for next life'
        : selectedDef.name + ' applies on next respawn';

  return (
    <div className="ui-overlay ui-class-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ui-panel ui-class-panel" ref={panelRef}>
        <header className="ui-class-head">
          <div className="ui-class-head-copy">
            <p className="ui-class-kicker">TDM · {mode === 'pre' ? 'PRE-MATCH LOADOUT' : 'RESPAWN LOADOUT'}</p>
            <h2 className="ui-class-title">{title}</h2>
            <p className="ui-class-sub">
              {mode === 'pre'
                ? 'Pick a class before the countdown. Switching in-game takes effect on your next respawn.'
                : 'Your current life keeps its gear. The class you confirm here applies when you respawn.'}
            </p>
          </div>
          {mode === 'live' && (
            <div className="ui-class-status" aria-label="Class status">
              <span className="ui-class-pill">
                NOW <strong>{TDM_CLASSES[currentClassId].shortName}</strong>
              </span>
              {pendingClassId && pendingClassId !== currentClassId && (
                <span className="ui-class-pill ui-class-pill--next">
                  NEXT LIFE <strong>{TDM_CLASSES[pendingClassId].shortName}</strong>
                </span>
              )}
            </div>
          )}
        </header>

        <div className="ui-class-grid" role="radiogroup" aria-label="Class">
          {TDM_CLASS_ORDER.map((id) => {
            const def = TDM_CLASSES[id];
            const throwable = THROWABLES[def.throwableId];
            const [shortGun, mainGun] = def.guns;
            const isSelected = id === selected;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                className={'ui-class-card ui-class-card--' + id + (isSelected ? ' is-selected' : '')}
                onClick={() => onSelect(id)}
              >
                <span className="ui-class-card-head">
                  <span className="ui-class-emblem" aria-hidden="true">
                    <ClassGlyph classId={id} size={24} />
                  </span>
                  <span className="ui-class-name-block">
                    <strong className="ui-class-name">{def.name}</strong>
                    <span className="ui-class-tagline">{def.tagline}</span>
                  </span>
                  <span className="ui-class-pick" aria-hidden="true">
                    {isSelected ? 'SELECTED' : 'SELECT'}
                  </span>
                </span>

                <span className="ui-class-blurb">{def.blurb}</span>

                <span className="ui-class-loadout">
                  <span className="ui-class-row">
                    <span className={'ui-class-key' + (gamepadMode ? ' ui-class-key--pad' : '')}>
                      {gamepadMode ? 'Y' : '1'}
                    </span>
                    <strong className="ui-class-row-value">{WEAPONS[shortGun].shortName}</strong>
                    <span className="ui-class-row-note">SHORT GUN</span>
                  </span>
                  <span className="ui-class-row">
                    <span className={'ui-class-key' + (gamepadMode ? ' ui-class-key--pad' : '')}>
                      {gamepadMode ? 'Y' : '2'}
                    </span>
                    <strong className="ui-class-row-value">{WEAPONS[mainGun].shortName}</strong>
                    <span className="ui-class-row-note">MAIN GUN</span>
                  </span>
                  <span className="ui-class-row">
                    <span className={'ui-class-key' + (gamepadMode ? ' ui-class-key--pad' : '')}>
                      {gamepadMode ? 'RB' : '3'}
                    </span>
                    <ThrowableIcon throwable={def.throwableId} size={14} className="ui-class-row-icon" />
                    <strong className="ui-class-row-value">{throwable.name}</strong>
                    <span className="ui-class-row-note">×{def.throwableCount}</span>
                  </span>
                </span>

                <span className={'ui-class-skill-panel ui-class-skill-panel--' + id}>
                  <span className="ui-class-skill-label">CLASS SKILL</span>
                  <span className="ui-class-row ui-class-skill-row">
                    <span className={'ui-class-key' + (gamepadMode ? ' ui-class-key--pad' : '')}>
                      {gamepadMode ? 'LB' : '4'}
                    </span>
                    <SkillIcon skill={def.skillId} size={14} className="ui-class-row-icon" />
                    <strong className="ui-class-row-value">{def.skillName}</strong>
                    <span className="ui-class-row-note">{def.skillCooldown}s CD</span>
                  </span>
                  <span className="ui-class-skill-blurb">{def.skillBlurb}</span>
                </span>
              </button>
            );
          })}
        </div>

        <footer className="ui-class-actions">
          <span className="ui-class-foot-note" aria-live="polite">
            {footNote}
          </span>
          <div className="ui-class-buttons">
            <button type="button" className="ui-btn" onClick={onCancel}>
              {mode === 'pre' ? 'BACK' : 'CANCEL'}
            </button>
            <button type="button" className="ui-btn ui-btn--primary ui-class-confirm ui-cta" onClick={onConfirm}>
              {confirmLabel}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
