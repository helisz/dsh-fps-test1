import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import nipplejs from 'nipplejs';
import { audioEngine } from '../game/audio';
import { WEAPONS } from '../game/config';
import type { GameSnapshot } from '../game/types';
import { useFullscreen } from './fullscreen';
import { FullscreenIcon, JumpIcon, ReloadIcon, TargetIcon, WeaponIcon } from './icons';
import type { TouchControlId, TouchControlPosition, TouchLayoutState } from '../game/touchLayout';

interface TouchControlsProps {
  snapshot: GameSnapshot;
  onMove: (x: number, y: number, force: number) => void;
  onLook: (dx: number, dy: number) => void;
  onVirtualMouse: (button: number, down: boolean) => void;
  onVirtualKey: (code: string) => void;
  onPause: () => void;
  touchLayout?: TouchLayoutState;
  touchPositions?: Record<TouchControlId, TouchControlPosition>;
}

interface HoldButtonProps {
  className: string;
  label: string;
  onDown: () => void;
  onUp: () => void;
  onDrag?: (dx: number, dy: number) => void;
  children: ReactNode;
  style?: CSSProperties;
}

/** A button that stays active while a finger is held down (captured per pointer). */
function HoldButton({ className, label, onDown, onUp, onDrag, children, style }: HoldButtonProps) {
  const pointerId = useRef<number | null>(null);
  const lastPos = useRef({ x: 0, y: 0 });
  const [pressed, setPressed] = useState(false);

  const handleDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerId.current !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerId.current = event.pointerId;
    lastPos.current = { x: event.clientX, y: event.clientY };
    setPressed(true);
    onDown();
  };

  const handleMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerId.current !== event.pointerId || !onDrag) return;
    const dx = event.clientX - lastPos.current.x;
    const dy = event.clientY - lastPos.current.y;
    lastPos.current = { x: event.clientX, y: event.clientY };
    if (dx !== 0 || dy !== 0) onDrag(dx, dy);
  };

  const handleUp = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerId.current !== event.pointerId) return;
    pointerId.current = null;
    setPressed(false);
    onUp();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <button
      type="button"
      className={`touch-btn ${className}${pressed ? ' is-pressed' : ''}`}
      aria-label={label}
      style={style}
      onPointerDown={handleDown}
      onPointerMove={handleMove}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={handleUp}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  );
}

export function TouchControls({
  snapshot,
  onMove,
  onLook,
  onVirtualMouse,
  onVirtualKey,
  onPause,
  touchLayout,
  touchPositions,
}: TouchControlsProps) {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const lookPointer = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const { supported: fullscreenSupported, isFullscreen, toggle: toggleFullscreen } = useFullscreen();

  const player = snapshot.player;
  const weaponOrder = snapshot.weapons.map((w) => w.id);
  const weaponIndex = Math.max(0, weaponOrder.indexOf(player.weaponId));
  const nextWeapon = weaponOrder.length > 0 ? weaponOrder[(weaponIndex + 1) % weaponOrder.length] : player.weaponId;
  const isSniper = WEAPONS[player.weaponId]?.weaponType === 'sniper';

  // nipplejs owns the left stick's DOM and multi-touch tracking.
  useEffect(() => {
    const zone = stickRef.current;
    if (!zone) return;
    const manager = nipplejs.create({
      zone,
      // Dynamic stick: the base spawns where the finger touches inside the left zone.
      mode: 'dynamic',
      color: { front: '#f2fcff', back: 'rgba(147, 220, 255, 0.3)' },
      size: 112,
      threshold: 0.12,
      fadeTime: 110,
      restOpacity: 0.62,
      restJoystick: true,
    });
    manager.on('move', (event) => {
      const data = event.data;
      onMove(data.vector.x, data.vector.y, data.force);
    });
    manager.on('end', () => onMove(0, 0, 0));
    return () => {
      onMove(0, 0, 0);
      manager.destroy();
    };
  }, [onMove]);

  // Safety net: do not leave trigger/aim pressed if the controls disappear (death, pause, rotation).
  useEffect(() => {
    return () => {
      onVirtualMouse(0, false);
      onVirtualMouse(2, false);
      onMove(0, 0, 0);
    };
  }, [onMove, onVirtualMouse]);

  const handleLookDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (lookPointer.current !== null) return;
    event.preventDefault();
    lookPointer.current = event.pointerId;
    lookLast.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handleLookMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (lookPointer.current !== event.pointerId) return;
    const dx = event.clientX - lookLast.current.x;
    const dy = event.clientY - lookLast.current.y;
    lookLast.current = { x: event.clientX, y: event.clientY };
    if (dx !== 0 || dy !== 0) onLook(dx, dy);
  };

  const handleLookEnd = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (lookPointer.current !== event.pointerId) return;
    lookPointer.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const tap = (action: () => void) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    action();
  };

  const customLayout = !!touchLayout?.enabled && !!touchPositions;
  const customStyle = (id: TouchControlId): CSSProperties | undefined =>
    customLayout && touchPositions
      ? {
          position: 'absolute',
          left: 'auto',
          right: `${touchPositions[id].right}px`,
          bottom: `${touchPositions[id].bottom}px`,
          zIndex: 4,
        }
      : undefined;

  const reloadButton = (
    <button
      type="button"
      className={`touch-btn touch-btn--reload${player.reloading ? ' is-busy' : ''}`}
      aria-label="Reload"
      style={customStyle('reload')}
      onPointerDown={tap(() => onVirtualKey('KeyR'))}
    >
      <ReloadIcon size={22} />
      <span className="touch-btn-label">RELOAD</span>
    </button>
  );
  const fireButton = (
    <HoldButton
      className="touch-btn--aim"
      label="Fire"
      style={customStyle('fire')}
      onDown={() => onVirtualMouse(0, true)}
      onUp={() => onVirtualMouse(0, false)}
      onDrag={onLook}
    >
      <span className="touch-btn-label touch-btn-label--fire">FIRE</span>
    </HoldButton>
  );
  const jumpButton = (
    <button
      type="button"
      className="touch-btn touch-btn--jump"
      aria-label="Jump"
      style={customStyle('jump')}
      onPointerDown={tap(() => onVirtualKey('Space'))}
    >
      <JumpIcon size={22} />
      <span className="touch-btn-label">JUMP</span>
    </button>
  );
  const aimButton = (
    <HoldButton
      className={`touch-btn--fire${player.scoped ? ' is-active' : ''}`}
      label={isSniper ? 'Aim down scope' : 'Aim down sights'}
      style={customStyle('aim')}
      onDown={() => onVirtualMouse(2, true)}
      onUp={() => onVirtualMouse(2, false)}
      onDrag={onLook}
    >
      <TargetIcon size={28} />
      <span className="touch-fire-label">{isSniper ? 'SCOPE' : 'AIM'}</span>
    </HoldButton>
  );

  return (
    <div className="touch-controls" onContextMenu={(event) => event.preventDefault()}>
      <div
        className="touch-look-zone"
        aria-label="Drag to look around"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookEnd}
        onPointerCancel={handleLookEnd}
        onLostPointerCapture={handleLookEnd}
      />

      <div className="touch-stick-wrap">
        <div className="touch-stick-zone" ref={stickRef} aria-label="Movement joystick" />
      </div>

      <button type="button" className="touch-pause" aria-label="Pause" onPointerDown={tap(onPause)}>
        <span className="touch-pause-bar" />
        <span className="touch-pause-bar" />
      </button>

      {fullscreenSupported && !isFullscreen && (
        <button
          type="button"
          className="touch-fullscreen"
          aria-label="Enter fullscreen"
          onClick={(event) => {
            event.stopPropagation();
            audioEngine.uiClick();
            void toggleFullscreen();
          }}
        >
          <FullscreenIcon size={16} />
        </button>
      )}

      {/* SWAP sits just right of the centred ammo pill (outside the 2x2 action cluster). */}
      <button
        type="button"
        className={`touch-btn touch-btn--swap${player.switching ? ' is-busy' : ''}`}
        aria-label={`Switch to ${nextWeapon}`}
        style={customStyle('swap')}
        onPointerDown={tap(() => onVirtualKey(`Digit${weaponOrder.indexOf(nextWeapon) + 1}`))}
      >
        <WeaponIcon weapon={player.weaponId} size={44} />
        <span className="touch-btn-label">SWAP</span>
      </button>

      {customLayout ? (
        <>
          {reloadButton}
          {fireButton}
          {jumpButton}
          {aimButton}
        </>
      ) : (
        <div className="touch-action-cluster">
          {reloadButton}
          {fireButton}
          {jumpButton}
          {aimButton}
        </div>
      )}
    </div>
  );
}
