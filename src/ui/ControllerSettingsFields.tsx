import { useEffect, useId, useState, type CSSProperties } from 'react';
import { detectConnectedGamepad } from '../game/gamepad';
import type { GameSettings } from '../game/types';
import type { AimAssistPreset } from '../systems/AimAssistSystem';

interface ControllerSettingsFieldsProps {
  settings: GameSettings;
  onChange: (settings: GameSettings) => void;
}

const AIM_ASSIST_OPTIONS: ReadonlyArray<{ id: AimAssistPreset; label: string; hint: string }> = [
  { id: 'low', label: 'Weak', hint: 'Light slowdown and a faint rotational nudge.' },
  { id: 'medium', label: 'Medium', hint: 'Balanced slowdown and rotational tracking (default).' },
  { id: 'high', label: 'Strong', hint: 'Heavier slowdown and stronger rotational tracking.' },
  { id: 'lock', label: 'Lock', hint: 'Locks the crosshair onto a visible target and holds it there.' },
];

function useGamepadStatus(): { connected: boolean; id: string } {
  const [status, setStatus] = useState(() => detectConnectedGamepad());
  useEffect(() => {
    const update = () => setStatus(detectConnectedGamepad());
    update();
    window.addEventListener('gamepadconnected', update);
    window.addEventListener('gamepaddisconnected', update);
    const timer = window.setInterval(update, 1000);
    return () => {
      window.removeEventListener('gamepadconnected', update);
      window.removeEventListener('gamepaddisconnected', update);
      window.clearInterval(timer);
    };
  }, []);
  return status;
}

export function ControllerSettingsFields({ settings, onChange }: ControllerSettingsFieldsProps) {
  const prefix = useId();
  const gamepad = useGamepadStatus();
  const fill = (value: number, min: number, max: number) =>
    ({ '--pct': `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%` }) as CSSProperties;
  const set = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };
  const activePreset =
    AIM_ASSIST_OPTIONS.find((option) => option.id === settings.aimAssistPreset) ?? AIM_ASSIST_OPTIONS[1];

  return (
    <div className="settings-fields controller-settings">
      <div className="controller-status" role="status" aria-live="polite">
        <span className={'controller-status-dot' + (gamepad.connected ? ' is-online' : '')} aria-hidden="true" />
        <span className="controller-status-text">
          {gamepad.connected
            ? `Controller connected${gamepad.id ? ` · ${gamepad.id}` : ''}`
            : 'No controller detected — connect an Xbox-style controller and press a button.'}
        </span>
      </div>

      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-pad-sens'}>
          Stick look
        </label>
        <div className="setting-inline">
          <input
            id={prefix + '-pad-sens'}
            className="range-input"
            type="range"
            min={0.2}
            max={3}
            step={0.05}
            value={settings.gamepadSensitivity}
            style={fill(settings.gamepadSensitivity, 0.2, 3)}
            onChange={(e) => set('gamepadSensitivity', Number(e.target.value))}
          />
          <output htmlFor={prefix + '-pad-sens'}>{settings.gamepadSensitivity.toFixed(2)}×</output>
        </div>
      </div>

      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-pad-ads'}>
          ADS look
        </label>
        <div className="setting-inline">
          <input
            id={prefix + '-pad-ads'}
            className="range-input"
            type="range"
            min={0.2}
            max={2}
            step={0.05}
            value={settings.gamepadAdsSensitivity}
            style={fill(settings.gamepadAdsSensitivity, 0.2, 2)}
            onChange={(e) => set('gamepadAdsSensitivity', Number(e.target.value))}
          />
          <output htmlFor={prefix + '-pad-ads'}>{settings.gamepadAdsSensitivity.toFixed(2)}×</output>
        </div>
      </div>

      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-pad-move-dz'}>
          Move deadzone
        </label>
        <div className="setting-inline">
          <input
            id={prefix + '-pad-move-dz'}
            className="range-input"
            type="range"
            min={0}
            max={0.35}
            step={0.01}
            value={settings.gamepadMoveDeadzone}
            style={fill(settings.gamepadMoveDeadzone, 0, 0.35)}
            onChange={(e) => set('gamepadMoveDeadzone', Number(e.target.value))}
          />
          <output htmlFor={prefix + '-pad-move-dz'}>
            {settings.gamepadMoveDeadzone <= 0 ? 'Off' : `${Math.round(settings.gamepadMoveDeadzone * 100)}%`}
          </output>
        </div>
      </div>

      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-pad-look-dz'}>
          Look deadzone
        </label>
        <div className="setting-inline">
          <input
            id={prefix + '-pad-look-dz'}
            className="range-input"
            type="range"
            min={0}
            max={0.35}
            step={0.01}
            value={settings.gamepadLookDeadzone}
            style={fill(settings.gamepadLookDeadzone, 0, 0.35)}
            onChange={(e) => set('gamepadLookDeadzone', Number(e.target.value))}
          />
          <output htmlFor={prefix + '-pad-look-dz'}>
            {settings.gamepadLookDeadzone <= 0 ? 'Off' : `${Math.round(settings.gamepadLookDeadzone * 100)}%`}
          </output>
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Aim assist</span>
        <div
          className="fov-presets quality-presets aim-assist-presets"
          role="group"
          aria-label="Aim assist strength"
        >
          {AIM_ASSIST_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={settings.aimAssistPreset === option.id}
              className={settings.aimAssistPreset === option.id ? 'is-active' : ''}
              onClick={() => set('aimAssistPreset', option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <p className="settings-note aim-assist-hint">{activePreset.hint}</p>

      <p className="settings-note">
        Left stick moves, right stick aims, RT fires, LT aims down sights, A jumps, B cycles crouch/prone, X
        reloads, Y cycles weapons, LB uses the class skill, RB throws the grenade, L3 sprints and Start pauses.
      </p>
    </div>
  );
}
