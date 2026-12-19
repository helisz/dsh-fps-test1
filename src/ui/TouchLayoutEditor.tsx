import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  TOUCH_CONTROL_IDS,
  clampTouchControlPosition,
  resolveTouchControlPositions,
  type TouchControlId,
  type TouchControlPosition,
  type TouchLayoutState,
  type TouchViewport,
} from '../game/touchLayout';
import { GrenadeIcon, JumpIcon, ReloadIcon, SkillIcon, TargetIcon, WeaponIcon } from './icons';

interface TouchLayoutEditorProps {
  layout: TouchLayoutState;
  viewport: TouchViewport;
  onSave: (positions: Record<TouchControlId, TouchControlPosition>) => void;
  onCancel: () => void;
}

interface DragState {
  id: TouchControlId;
  pointerId: number;
  startX: number;
  startY: number;
  startRight: number;
  startBottom: number;
}

function EditorButton({
  id,
  className,
  label,
  style,
  dragging,
  children,
  onDown,
  onMove,
  onUp,
}: {
  id: TouchControlId;
  className: string;
  label: string;
  style: CSSProperties;
  dragging: boolean;
  children: ReactNode;
  onDown: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onMove: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onUp: (event: ReactPointerEvent<HTMLButtonElement>) => void;
}) {
  return (
    <button
      type="button"
      data-control={id}
      className={`touch-layout-editor__btn ${className}${dragging ? ' is-dragging' : ''}`}
      aria-label={`Move ${label}`}
      style={style}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onLostPointerCapture={onUp}
      onContextMenu={(event) => event.preventDefault()}
    >
      {children}
    </button>
  );
}

export function TouchLayoutEditor({ layout, viewport, onSave, onCancel }: TouchLayoutEditorProps) {
  const [positions, setPositions] = useState<Record<TouchControlId, TouchControlPosition>>(() =>
    resolveTouchControlPositions(layout, viewport),
  );
  const dragRef = useRef<DragState | null>(null);
  const [draggingId, setDraggingId] = useState<TouchControlId | null>(null);

  // Keep saved/edited controls inside the safe viewport when the window rotates/resizes.
  useEffect(() => {
    setPositions((prev) => {
      const next = {} as Record<TouchControlId, TouchControlPosition>;
      for (const id of TOUCH_CONTROL_IDS) {
        next[id] = clampTouchControlPosition(id, prev[id], viewport);
      }
      return next;
    });
  }, [viewport]);

  const down = (id: TouchControlId) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const pos = positions[id];
    dragRef.current = {
      id,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRight: pos.right,
      startBottom: pos.bottom,
    };
    setDraggingId(id);
  };

  const move = (id: TouchControlId) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== id || drag.pointerId !== event.pointerId) return;
    event.preventDefault();
    const raw: TouchControlPosition = {
      right: drag.startRight - (event.clientX - drag.startX),
      bottom: drag.startBottom - (event.clientY - drag.startY),
    };
    const next = clampTouchControlPosition(id, raw, viewport);
    setPositions((prev) => {
      const cur = prev[id];
      if (cur.right === next.right && cur.bottom === next.bottom) return prev;
      return { ...prev, [id]: next };
    });
  };

  const up = (id: TouchControlId) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== id || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDraggingId(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const reset = () => {
    setPositions(resolveTouchControlPositions({ enabled: true, positions: {} }, viewport));
  };

  const styleFor = (id: TouchControlId): CSSProperties => ({
    right: `${positions[id].right}px`,
    bottom: `${positions[id].bottom}px`,
  });

  const common = (id: TouchControlId) => ({
    id,
    dragging: draggingId === id,
    style: styleFor(id),
    onDown: down(id),
    onMove: move(id),
    onUp: up(id),
  });

  return (
    <div className="touch-layout-editor" role="dialog" aria-modal="true" aria-label="Customize touch controls">
      <div className="touch-layout-stage">
        <div
          className="touch-layout-safe"
          style={{
            top: viewport.safe.top + 8,
            right: viewport.safe.right + 8,
            bottom: viewport.safe.bottom + 8,
            left: viewport.safe.left + 8,
          }}
        />
        <EditorButton {...common('reload')} className="touch-btn touch-btn--reload" label="Reload">
          <ReloadIcon size={22} />
          <span className="touch-btn-label">RELOAD</span>
        </EditorButton>
        <EditorButton {...common('fire')} className="touch-btn touch-btn--aim" label="Fire">
          <span className="touch-btn-label touch-btn-label--fire">FIRE</span>
        </EditorButton>
        <EditorButton {...common('jump')} className="touch-btn touch-btn--jump" label="Jump">
          <JumpIcon size={22} />
          <span className="touch-btn-label">JUMP</span>
        </EditorButton>
        <EditorButton {...common('aim')} className="touch-btn touch-btn--fire" label="Aim">
          <TargetIcon size={28} />
          <span className="touch-fire-label">AIM</span>
        </EditorButton>
        <EditorButton {...common('swap')} className="touch-btn touch-btn--swap" label="Swap weapon">
          <WeaponIcon weapon="pistol" size={44} />
          <span className="touch-btn-label">SWAP</span>
        </EditorButton>
        <EditorButton {...common('throw')} className="tdm-dock-btn tdm-dock-btn--throw" label="Grenade">
          <span className="tdm-dock-key" aria-hidden="true">3</span>
          <GrenadeIcon size={18} />
          <span className="tdm-dock-label">THROW</span>
        </EditorButton>
        <EditorButton {...common('skill')} className="tdm-dock-btn tdm-dock-btn--skill" label="Class skill">
          <span className="tdm-dock-key" aria-hidden="true">4</span>
          <SkillIcon skill="adrenaline" size={18} />
          <span className="tdm-dock-label">SKILL</span>
        </EditorButton>
      </div>
      <header className="touch-layout-head">
        <div className="touch-layout-copy">
          <span className="touch-layout-kicker">TOUCH CONTROLS</span>
          <h2 className="touch-layout-title">CUSTOMIZE LAYOUT</h2>
          <p className="touch-layout-sub">
            Drag buttons to reposition. Positions are saved from the screen&apos;s right and bottom edges.
          </p>
        </div>
        <div className="touch-layout-actions">
          <button type="button" className="ui-btn" onClick={reset}>
            RESET DEFAULT
          </button>
          <button type="button" className="ui-btn" onClick={onCancel}>
            CANCEL
          </button>
          <button type="button" className="ui-btn ui-btn--primary" onClick={() => onSave(positions)}>
            SAVE LAYOUT
          </button>
        </div>
      </header>
    </div>
  );
}
