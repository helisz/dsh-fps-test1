import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import nipplejs from 'nipplejs';
import { WEAPON_ORDER } from '../game/config';
import type { GameSnapshot } from '../game/types';
import { FullscreenIcon, JumpIcon, ReloadIcon, TargetIcon, WeaponIcon } from './icons';

interface TouchControlsProps {
  snapshot: GameSnapshot;
  onMove: (x: number, y: number, force: number) => void;
  onLook: (dx: number, dy: number) => void;
  onVirtualMouse: (button: number, down: boolean) => void;
  onVirtualKey: (code: string) => void;
  onPause: () => void;
}

interface HoldButtonProps {
  className: string;
  label: string;
  onDown: () => void;
  onUp: () => void;
  children: ReactNode;
}

/** A button that stays active while a finger is held down (captured per pointer). */
function HoldButton({ className, label, onDown, onUp, children }: HoldButtonProps) {
  const pointerId = useRef<number | null>(null);
  const [pressed, setPressed] = useState(false);

  const handleDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (pointerId.current !== null) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerId.current = event.pointerId;
    setPressed(true);
    onDown();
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
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={handleUp}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  );
}

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function currentFullscreenElement(): Element | null {
  const doc = document as FullscreenDocument;
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function canUseFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement as FullscreenElement;
  return typeof root.requestFullscreen === 'function' || typeof root.webkitRequestFullscreen === 'function';
}

export function TouchControls({
  snapshot,
  onMove,
  onLook,
  onVirtualMouse,
  onVirtualKey,
  onPause,
}: TouchControlsProps) {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const lookPointer = useRef<number | null>(null);
  const lookLast = useRef({ x: 0, y: 0 });
  const [fullscreenSupported] = useState(() => canUseFullscreen());
  const [isFullscreen, setIsFullscreen] = useState(false);

  const player = snapshot.player;
  const weaponIndex = WEAPON_ORDER.indexOf(player.weaponId);
  const nextWeapon = WEAPON_ORDER[(weaponIndex + 1) % WEAPON_ORDER.length];
  const isSniper = player.weaponId === 'sniper';

  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(currentFullscreenElement()));
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync as EventListener);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync as EventListener);
    };
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (currentFullscreenElement()) {
        const doc = document as FullscreenDocument;
        if (typeof document.exitFullscreen === 'function') await document.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } else {
        const root = document.documentElement as FullscreenElement;
        if (typeof root.requestFullscreen === 'function') {
          await root.requestFullscreen({ navigationUI: 'hide' });
        } else {
          await root.webkitRequestFullscreen?.();
        }
      }
    } catch {
      // Browsers can reject fullscreen (permissions, embedded frame, iOS); the game stays playable.
    }
  };

  // nipplejs owns the left stick's DOM and multi-touch tracking.
  useEffect(() => {
    const zone = stickRef.current;
    if (!zone) return;
    const manager = nipplejs.create({
      zone,
      mode: 'static',
      position: { left: '50%', top: '50%' },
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
        <span className="touch-stick-hint">MOVE · FULL TILT = SPRINT</span>
        <div className="touch-stick-zone" ref={stickRef} aria-label="Movement joystick" />
      </div>

      <button type="button" className="touch-pause" aria-label="Pause" onPointerDown={tap(onPause)}>
        <span className="touch-pause-bar" />
        <span className="touch-pause-bar" />
      </button>

      {fullscreenSupported && (
        <button
          type="button"
          className={`touch-fullscreen${isFullscreen ? ' is-on' : ''}`}
          aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
          onClick={(event) => {
            event.stopPropagation();
            void toggleFullscreen();
          }}
        >
          <FullscreenIcon size={15} />
          <span>{isFullscreen ? 'EXIT FULLSCREEN' : 'FULLSCREEN'}</span>
        </button>
      )}

      <div className="touch-action-cluster">
        <button
          type="button"
          className={`touch-btn touch-btn--swap${player.switching ? ' is-busy' : ''}`}
          aria-label={`Switch to ${nextWeapon}`}
          onPointerDown={tap(() => onVirtualKey(`Digit${WEAPON_ORDER.indexOf(nextWeapon) + 1}`))}
        >
          <WeaponIcon weapon={player.weaponId} size={44} />
          <span className="touch-btn-label">SWAP</span>
        </button>

        <button
          type="button"
          className={`touch-btn touch-btn--reload${player.reloading ? ' is-busy' : ''}`}
          aria-label="Reload"
          onPointerDown={tap(() => onVirtualKey('KeyR'))}
        >
          <ReloadIcon size={22} />
          <span className="touch-btn-label">RELOAD</span>
        </button>

        <HoldButton
          className={`touch-btn--aim${player.scoped ? ' is-active' : ''}`}
          label={isSniper ? 'Aim down scope' : 'Aim down sights'}
          onDown={() => onVirtualMouse(2, true)}
          onUp={() => onVirtualMouse(2, false)}
        >
          <TargetIcon size={22} />
          <span className="touch-btn-label">{isSniper ? 'SCOPE' : 'AIM'}</span>
        </HoldButton>

        <button
          type="button"
          className="touch-btn touch-btn--jump"
          aria-label="Jump"
          onPointerDown={tap(() => onVirtualKey('Space'))}
        >
          <JumpIcon size={22} />
          <span className="touch-btn-label">JUMP</span>
        </button>

        <HoldButton
          className="touch-btn--fire"
          label="Fire"
          onDown={() => onVirtualMouse(0, true)}
          onUp={() => onVirtualMouse(0, false)}
        >
          <span className="touch-fire-label">FIRE</span>
        </HoldButton>
      </div>
    </div>
  );
}
