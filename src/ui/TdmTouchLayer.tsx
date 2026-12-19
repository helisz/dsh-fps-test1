import type { CSSProperties, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import { TDM_CLASSES, THROWABLES } from '../game/classes';
import { audioEngine } from '../game/audio';
import type { GameSnapshot } from '../game/types';
import { ClassIcon, GrenadeIcon, FlashbangIcon, SkillIcon } from './icons';
import type { TouchControlId, TouchControlPosition, TouchLayoutState } from '../game/touchLayout';

interface TdmTouchLayerProps {
  snapshot: GameSnapshot;
  onOpenClass: () => void;
  onThrow: () => void;
  onUseSkill: () => void;
  touchLayout?: TouchLayoutState;
  touchPositions?: Record<TouchControlId, TouchControlPosition>;
}

/**
 * App-level touch layer for TDM: the class button left of the pause button and the
 * throwable/skill dock left of the bottom-centre ammo strip. Rendered above the HUD
 * and TouchControls (z-index in CSS) so the look zone never swallows taps, and it
 * stays mounted while the player is dead so the class button is still reachable.
 */
export function TdmTouchLayer({
  snapshot,
  onOpenClass,
  onThrow,
  onUseSkill,
  touchLayout,
  touchPositions,
}: TdmTouchLayerProps) {
  const player = snapshot.player;
  const classDef = TDM_CLASSES[player.classId];
  const hasPending = player.pendingClassId !== player.classId;
  const pendingDef = hasPending ? TDM_CLASSES[player.pendingClassId] : null;

  const throwable = player.throwableId ? THROWABLES[player.throwableId] : null;
  const throwDisabled = !throwable || player.throwableCount <= 0;
  const throwAria = throwable
    ? throwable.name +
      ', ' +
      player.throwableCount +
      ' remaining' +
      (throwDisabled ? ', empty' : '') +
      '. Tap to throw.'
    : 'No throwable available.';

  const skillName = classDef?.skillName ?? 'Skill';
  const cooling = player.skillCooldown > 0;
  const cooldownSeconds = Math.ceil(player.skillCooldown);
  const skillDisabled = !player.skillId || cooling;
  const skillAria = cooling
    ? skillName + ' skill, ready in ' + cooldownSeconds + ' seconds.'
    : skillName + ' skill, ready. Tap to use.';

  const classAria =
    'Change class. Current class ' +
    (classDef?.name ?? 'Assault') +
    (pendingDef ? ', next life ' + pendingDef.name : '') +
    '.';

  // Fire on pointerdown so these buttons still respond while another finger is dragging the look zone.
  const press = (action: () => void) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  };
  const keyActivate = (action: () => void) => (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0) action();
  };

  const customLayout = !!touchLayout?.enabled && !!touchPositions;
  const customStyle = (id: TouchControlId): CSSProperties | undefined =>
    customLayout && touchPositions
      ? {
          position: 'absolute',
          left: 'auto',
          right: `${touchPositions[id].right}px`,
          bottom: `${touchPositions[id].bottom}px`,
          zIndex: 5,
        }
      : undefined;

  const throwButton = (
    <button
      type="button"
      className={'tdm-dock-btn tdm-dock-btn--throw' + (throwDisabled ? ' is-disabled' : '')}
      aria-label={throwAria}
      disabled={throwDisabled}
      style={customStyle('throw')}
      onPointerDown={press(() => {
        if (!throwDisabled) onThrow();
      })}
      onClick={keyActivate(() => {
        if (!throwDisabled) onThrow();
      })}
    >
      <span className="tdm-dock-key" aria-hidden="true">3</span>
      {player.throwableId === 'flashbang' ? <FlashbangIcon size={18} /> : <GrenadeIcon size={18} />}
      <span className="tdm-dock-label">
        <span className="tdm-dock-name">{throwable?.shortName ?? 'THROW'}</span>
        <span className="tdm-dock-count">×{player.throwableCount}</span>
      </span>
    </button>
  );

  const skillButton = (
    <button
      type="button"
      className={'tdm-dock-btn tdm-dock-btn--skill' + (cooling ? ' is-cooling' : ' is-ready')}
      aria-label={skillAria}
      disabled={skillDisabled}
      style={customStyle('skill')}
      onPointerDown={press(() => {
        if (!skillDisabled) onUseSkill();
      })}
      onClick={keyActivate(() => {
        if (!skillDisabled) onUseSkill();
      })}
    >
      <span className="tdm-dock-key" aria-hidden="true">4</span>
      {player.skillId ? <SkillIcon skill={player.skillId} size={18} /> : <ClassIcon size={18} />}
      <span className="tdm-dock-label">{cooling ? cooldownSeconds + 's' : 'READY'}</span>
    </button>
  );

  return (
    <div className="tdm-touch-layer">
      <button
        type="button"
        className={'tdm-class-btn' + (hasPending ? ' has-pending' : '')}
        aria-label={classAria}
        title="Change class"
        onPointerDown={press(() => {
          audioEngine.uiClick();
          onOpenClass();
        })}
        onClick={keyActivate(() => {
          audioEngine.uiClick();
          onOpenClass();
        })}
      >
        <ClassIcon size={18} />
        <span className="tdm-class-label">CLASS</span>
        {hasPending && <span className="tdm-class-pending-dot" aria-hidden="true" />}
      </button>

      {player.alive && (
        customLayout ? (
          <>
            {throwButton}
            {skillButton}
          </>
        ) : (
          <div className="tdm-dock" aria-label="Class actions">
            {throwButton}
            {skillButton}
          </div>
        )
      )}
    </div>
  );
}
