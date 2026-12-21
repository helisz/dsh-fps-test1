import { useEffect, useRef, type CSSProperties } from 'react';
import { TDM_CLASSES, TDM_CLASS_ORDER, THROWABLES } from '../game/classes';
import { WEAPONS } from '../game/config';
import type { TdmClassId, WeaponId, WeaponMode } from '../game/types';
import assaultBg from '../assets/characters/class_assault.webp?url';
import supportBg from '../assets/characters/class_support.webp?url';
import reconBg from '../assets/characters/class_recon.webp?url';
import { ClassGlyph, SkillIcon, ThrowableIcon, WeaponIcon } from './icons';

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

const CLASS_BACKGROUNDS: Record<TdmClassId, string> = {
  assault: assaultBg,
  support: supportBg,
  recon: reconBg,
};

const CLASS_ACCENTS: Record<TdmClassId, string> = {
  assault: '#e2ff00',
  support: '#00f0ff',
  recon: '#ff2a85',
};

const MODE_LABEL: Record<WeaponMode, string> = {
  auto: 'AUTO',
  semi: 'SEMI',
  bolt: 'BOLT',
};

function SlotKey({ slot, gamepadMode }: { slot: string; gamepadMode: boolean }) {
  return (
    <span className={'cs-slot-key' + (gamepadMode ? ' cs-slot-key--pad' : '')}>{slot}</span>
  );
}

function WeaponDetail({
  weapon,
  label,
  slot,
  gamepadMode,
}: {
  weapon: WeaponId;
  label: string;
  slot: string;
  gamepadMode: boolean;
}) {
  const def = WEAPONS[weapon];
  return (
    <div className="cs-weapon">
      <div className="cs-weapon-head">
        <SlotKey slot={slot} gamepadMode={gamepadMode} />
        <span className="cs-weapon-role">{label}</span>
        <span className="cs-weapon-mode">{MODE_LABEL[def.mode]}</span>
      </div>
      <div className="cs-weapon-body">
        <span className="cs-weapon-icon" aria-hidden="true">
          <WeaponIcon weapon={weapon} size={132} />
        </span>
        <div className="cs-weapon-copy">
          <strong className="cs-weapon-name">{def.name}</strong>
          <span className="cs-weapon-short">{def.shortName}</span>
          <div className="cs-weapon-stats">
            <span>
              <em>DMG</em>
              <b>{def.damage}</b>
            </span>
            <span>
              <em>MAG</em>
              <b>{def.magSize}</b>
            </span>
            <span>
              <em>RANGE</em>
              <b>{def.range}m</b>
            </span>
          </div>
        </div>
      </div>
      <p className="cs-weapon-blurb">{def.blurb}</p>
    </div>
  );
}

/**
 * TDM class picker. Used before the countdown (mode="pre") and in-game (mode="live",
 * opened from the touch class button, the B hotkey or the pause menu).
 *
 * Layout: full-bleed background art for the selected class, BACK top-left, and a
 * right-side 3/5 panel with class tabs + DEPLOY on the first row and the selected
 * class's loadout and skill details below.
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
  const selectedDef = TDM_CLASSES[selected];
  const throwable = THROWABLES[selectedDef.throwableId];
  const [shortGun, mainGun] = selectedDef.guns;
  const accent = CLASS_ACCENTS[selected];

  // Keep latest callbacks for the global key/gamepad handlers without resubscribing.
  const handlersRef = useRef({ onSelect, onConfirm, onCancel, selected, mode, currentClassId });
  handlersRef.current = { onSelect, onConfirm, onCancel, selected, mode, currentClassId };

  // Escape closes the dialog; left/right arrows cycle through the three classes.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        handlersRef.current.onCancel();
        return;
      }
      if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
        event.preventDefault();
        event.stopPropagation();
        const idx = Math.max(0, TDM_CLASS_ORDER.indexOf(handlersRef.current.selected));
        const step = event.code === 'ArrowRight' ? 1 : -1;
        const next = TDM_CLASS_ORDER[(idx + step + TDM_CLASS_ORDER.length) % TDM_CLASS_ORDER.length];
        handlersRef.current.onSelect(next);
        return;
      }
      if (event.code === 'Enter') {
        const target = event.target as HTMLElement | null;
        const tag = target?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        event.preventDefault();
        event.stopPropagation();
        handlersRef.current.onConfirm();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  // Standard-mapping gamepad: LB/RB (or D-pad) switch class, A confirms, B cancels.
  useEffect(() => {
    if (!gamepadMode) return;
    let raf = 0;
    const prev = { lb: false, rb: false, left: false, right: false, a: false, b: false };
    const poll = () => {
      raf = requestAnimationFrame(poll);
      if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
      const pads = navigator.getGamepads();
      let pad: Gamepad | null = null;
      for (let i = 0; i < pads.length; i++) {
        const candidate = pads[i];
        if (candidate && candidate.connected) {
          pad = candidate;
          break;
        }
      }
      if (!pad) return;
      const down = (index: number) => {
        const b = pad!.buttons?.[index];
        return Boolean(b && (b.pressed || (typeof b.value === 'number' && b.value > 0.5)));
      };
      const lb = down(4);
      const rb = down(5);
      const left = down(14);
      const right = down(15);
      const a = down(0);
      const b = down(1);
      const cycle = (step: number) => {
        const idx = Math.max(0, TDM_CLASS_ORDER.indexOf(handlersRef.current.selected));
        const next = TDM_CLASS_ORDER[(idx + step + TDM_CLASS_ORDER.length) % TDM_CLASS_ORDER.length];
        handlersRef.current.onSelect(next);
      };
      if ((lb && !prev.lb) || (left && !prev.left)) cycle(-1);
      if ((rb && !prev.rb) || (right && !prev.right)) cycle(1);
      if (a && !prev.a) handlersRef.current.onConfirm();
      if (b && !prev.b) handlersRef.current.onCancel();
      prev.lb = lb;
      prev.rb = rb;
      prev.left = left;
      prev.right = right;
      prev.a = a;
      prev.b = b;
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [gamepadMode]);

  // Start keyboard focus on the selected tab so Enter/Tab work without a mouse.
  useEffect(() => {
    const target = panelRef.current?.querySelector<HTMLElement>('.class-select-tab.is-active');
    target?.focus({ preventScroll: true });
  }, []);

  const title = mode === 'pre' ? 'CHOOSE CLASS' : 'CHANGE CLASS';
  const confirmLabel =
    mode === 'pre'
      ? 'DEPLOY'
      : selected === currentClassId
        ? 'CONFIRM'
        : 'APPLY ON RESPAWN';
  const footNote =
    mode === 'pre'
      ? 'Deploying as ' + selectedDef.name
      : selected === currentClassId
        ? 'Keeping ' + selectedDef.name + ' for next life'
        : selectedDef.name + ' applies on next respawn';
  const kicker =
    mode === 'pre'
      ? '// TDM · PRE-MATCH LOADOUT · ' + title
      : '// TDM · RESPAWN LOADOUT · ' + title;

  return (
    <div
      className={'ui-overlay ui-class-overlay class-select class-select--' + selected}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ '--cs-accent': accent } as CSSProperties}
    >
      <div className="class-select-bg" aria-hidden="true">
        {TDM_CLASS_ORDER.map((id) => (
          <div
            key={id}
            className={'class-select-bg-img' + (id === selected ? ' is-active' : '')}
            style={{ backgroundImage: `url(${CLASS_BACKGROUNDS[id]})` }}
          />
        ))}
        <div className="class-select-bg-scrim" />
      </div>

      <button
        type="button"
        className="ui-btn class-select-back"
        onClick={onCancel}
        aria-label={mode === 'pre' ? 'Back' : 'Cancel'}
      >
        <span aria-hidden="true">←</span> {mode === 'pre' ? 'BACK' : 'CANCEL'}
      </button>

      <div className="class-select-panel" ref={panelRef}>
        <p className="class-select-kicker">{kicker}</p>

        <div className="class-select-top">
          <div className="class-select-tabs" role="tablist" aria-label="Class">
            {TDM_CLASS_ORDER.map((id) => {
              const def = TDM_CLASSES[id];
              const isSelected = id === selected;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={
                    'class-select-tab class-select-tab--' + id + (isSelected ? ' is-active' : '')
                  }
                  onClick={() => onSelect(id)}
                >
                  <span className="class-select-tab-glyph" aria-hidden="true">
                    <ClassGlyph classId={id} size={20} />
                  </span>
                  <span className="class-select-tab-copy">
                    <strong>{def.name}</strong>
                    <em>{def.tagline}</em>
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="ui-btn ui-btn--primary ui-cta class-select-deploy"
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>

        <div className="class-select-details" role="tabpanel" aria-label={selectedDef.name + ' details'}>
          <div className="class-select-class-head">
            <span className="class-select-class-emblem" aria-hidden="true">
              <ClassGlyph classId={selected} size={34} />
            </span>
            <div className="class-select-class-copy">
              <div className="class-select-class-title-row">
                <h2 className="class-select-class-name">{selectedDef.name}</h2>
                <span className="class-select-class-tagline">{selectedDef.tagline}</span>
              </div>
              <p className="class-select-class-blurb">{selectedDef.blurb}</p>
            </div>
            {mode === 'live' && (
              <div className="class-select-status" aria-label="Class status">
                <span className="class-select-pill">
                  NOW <strong>{TDM_CLASSES[currentClassId].shortName}</strong>
                </span>
                {pendingClassId && pendingClassId !== currentClassId && (
                  <span className="class-select-pill class-select-pill--next">
                    NEXT LIFE <strong>{TDM_CLASSES[pendingClassId].shortName}</strong>
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="class-select-loadout">
            <WeaponDetail weapon={shortGun} label="SHORT GUN" slot={gamepadMode ? 'Y' : '1'} gamepadMode={gamepadMode} />
            <WeaponDetail weapon={mainGun} label="MAIN GUN" slot={gamepadMode ? 'Y' : '2'} gamepadMode={gamepadMode} />
          </div>

          <div className="class-select-support">
            <div className="cs-card cs-throwable">
              <div className="cs-card-head">
                <SlotKey slot={gamepadMode ? 'RB' : '3'} gamepadMode={gamepadMode} />
                <span className="cs-card-label">THROWABLE</span>
              </div>
              <div className="cs-card-body">
                <span className="cs-card-glyph" aria-hidden="true">
                  <ThrowableIcon throwable={selectedDef.throwableId} size={26} />
                </span>
                <div className="cs-card-copy">
                  <strong className="cs-card-name">
                    {throwable.name} <span>×{selectedDef.throwableCount}</span>
                  </strong>
                  <p className="cs-card-blurb">{throwable.blurb}</p>
                </div>
              </div>
            </div>

            <div className={'cs-card cs-skill cs-skill--' + selectedDef.id}>
              <div className="cs-card-head">
                <SlotKey slot={gamepadMode ? 'LB' : '4'} gamepadMode={gamepadMode} />
                <span className="cs-card-label">CLASS SKILL</span>
                <span className="cs-skill-cd">{selectedDef.skillCooldown}s COOLDOWN</span>
              </div>
              <div className="cs-card-body">
                <span className="cs-card-glyph" aria-hidden="true">
                  <SkillIcon skill={selectedDef.skillId} size={26} />
                </span>
                <div className="cs-card-copy">
                  <strong className="cs-card-name">{selectedDef.skillName}</strong>
                  <p className="cs-card-blurb">{selectedDef.skillBlurb}</p>
                </div>
              </div>
            </div>
          </div>

          <p className="class-select-foot-note" aria-live="polite">
            {footNote}
          </p>
        </div>
      </div>
    </div>
  );
}
