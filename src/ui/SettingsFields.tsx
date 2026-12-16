import { useId, type CSSProperties } from 'react';
import type { GameSettings } from '../game/types';
import { DropIcon, TargetIcon } from './icons';

interface SettingsFieldsProps {
  settings: GameSettings;
  onChange: (settings: GameSettings) => void;
  compact?: boolean;
}

export function SettingsFields({ settings, onChange, compact = false }: SettingsFieldsProps) {
  const prefix = useId();
  const fill = (value: number, min: number, max: number) =>
    ({ '--pct': `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%` }) as CSSProperties;
  const set = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };
  const fovPresets = [75, 90, 105, 120];
  const qualityPresets = [
    { id: 'auto', label: 'Auto' },
    { id: 'high', label: 'High' },
    { id: 'balanced', label: 'Balanced' },
    { id: 'low', label: 'Low' },
  ] as const;

  return (
    <div className={`settings-fields${compact ? ' settings-fields--compact' : ''}`}>
      <div className="setting-row">
        <div className="setting-head">
          <label htmlFor={`${prefix}-sens`}>Mouse sensitivity</label>
          <output htmlFor={`${prefix}-sens`}>{settings.sensitivity.toFixed(2)}×</output>
        </div>
        <input
          id={`${prefix}-sens`}
          className="range-input"
          type="range"
          min={0.2}
          max={3}
          step={0.05}
          value={settings.sensitivity}
          style={fill(settings.sensitivity, 0.2, 3)}
          onChange={(e) => set('sensitivity', Number(e.target.value))}
        />
        <div className="setting-scale">
          <span>Snail</span>
          <span>Snow leopard</span>
        </div>
      </div>

      <div className="setting-row">
        <div className="setting-head">
          <label htmlFor={`${prefix}-fov`}>Field of view (FOV)</label>
          <output htmlFor={`${prefix}-fov`}>{settings.fov}°</output>
        </div>
        <input
          id={`${prefix}-fov`}
          className="range-input"
          type="range"
          min={60}
          max={120}
          step={5}
          value={settings.fov}
          style={fill(settings.fov, 60, 120)}
          onChange={(e) => set('fov', Number(e.target.value))}
        />
        <div className="setting-scale">
          <span>Cozy</span>
          <span>Wide</span>
        </div>
        <div className="fov-presets" role="group" aria-label="FOV presets">
          {fovPresets.map((fov) => (
            <button
              key={fov}
              type="button"
              className={settings.fov === fov ? 'is-active' : ''}
              onClick={() => set('fov', fov)}
            >
              {fov}°
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <div className="setting-head">
          <label>Graphics quality</label>
          <output>{settings.graphics === 'auto' ? 'Auto' : settings.graphics === 'high' ? 'High' : settings.graphics === 'balanced' ? 'Balanced' : 'Low'}</output>
        </div>
        <div className="fov-presets quality-presets" role="group" aria-label="Graphics quality">
          {qualityPresets.map((quality) => (
            <button
              key={quality.id}
              type="button"
              className={settings.graphics === quality.id ? 'is-active' : ''}
              onClick={() => set('graphics', quality.id)}
            >
              {quality.label}
            </button>
          ))}
        </div>
        <div className="setting-scale">
          <span>Auto picks by device</span>
          <span>High = full effects</span>
        </div>
      </div>

      <div className="setting-row">
        <div className="setting-head">
          <label htmlFor={`${prefix}-vol`}>Master volume</label>
          <output htmlFor={`${prefix}-vol`}>{Math.round(settings.volume * 100)}%</output>
        </div>
        <input
          id={`${prefix}-vol`}
          className="range-input"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={settings.volume}
          style={fill(settings.volume, 0, 1)}
          onChange={(e) => set('volume', Number(e.target.value))}
        />
        <div className="setting-scale">
          <span>Silent</span>
          <span>Deafening</span>
        </div>
      </div>

      <div className="setting-row setting-row--toggle">
        <div className="toggle-copy">
          <span className="toggle-title">
            <TargetIcon size={17} />
            Auto fire
          </span>
          <span className="setting-help">
            Automatically pull the trigger when your crosshair rests on an unobstructed enemy. No auto-aim.
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.autoFire}
          className={`toggle${settings.autoFire ? ' is-on' : ''}`}
          onClick={() => set('autoFire', !settings.autoFire)}
          aria-label="Toggle auto fire"
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <div className="setting-row setting-row--toggle">
        <div className="toggle-copy">
          <span className="toggle-title">
            <DropIcon size={17} />
            Gore &amp; blood
          </span>
          <span className="setting-help">
            Blood bursts, floor pools and screen splatter. Switch it off for clean snow.
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={settings.gore}
          className={`toggle${settings.gore ? ' is-on' : ''}`}
          onClick={() => set('gore', !settings.gore)}
          aria-label="Toggle gore and blood effects"
        >
          <span className="toggle-knob" />
        </button>
      </div>

      {!compact && (
        <p className="settings-note">
          Saved to this browser&apos;s localStorage and restored the next time you open FROSTBITE.
        </p>
      )}
    </div>
  );
}
