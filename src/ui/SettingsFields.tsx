import { useId, type CSSProperties } from 'react';
import type { GameSettings } from '../game/types';
import { DropIcon, TargetIcon } from './icons';

interface SettingsFieldsProps {
  settings: GameSettings;
  onChange: (settings: GameSettings) => void;
}

export function SettingsFields({ settings, onChange }: SettingsFieldsProps) {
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
    <div className="settings-fields">
      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-sens'}>
          Sensitivity
        </label>
        <div className="setting-inline">
          <input
            id={prefix + '-sens'}
            className="range-input"
            type="range"
            min={0.2}
            max={3}
            step={0.05}
            value={settings.sensitivity}
            style={fill(settings.sensitivity, 0.2, 3)}
            onChange={(e) => set('sensitivity', Number(e.target.value))}
          />
          <output htmlFor={prefix + '-sens'}>{settings.sensitivity.toFixed(2)}×</output>
        </div>
      </div>

      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-fov'}>
          FOV
        </label>
        <div className="setting-control">
          <div className="setting-inline">
            <input
              id={prefix + '-fov'}
              className="range-input"
              type="range"
              min={60}
              max={120}
              step={5}
              value={settings.fov}
              style={fill(settings.fov, 60, 120)}
              onChange={(e) => set('fov', Number(e.target.value))}
            />
            <output htmlFor={prefix + '-fov'}>{settings.fov}°</output>
          </div>
          <div className="fov-presets" role="group" aria-label="FOV presets">
            {fovPresets.map((fov) => (
              <button
                key={fov}
                type="button"
                aria-pressed={settings.fov === fov}
                className={settings.fov === fov ? 'is-active' : ''}
                onClick={() => set('fov', fov)}
              >
                {fov}°
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">Quality</span>
        <div className="fov-presets quality-presets" role="group" aria-label="Graphics quality">
          {qualityPresets.map((quality) => (
            <button
              key={quality.id}
              type="button"
              aria-pressed={settings.graphics === quality.id}
              className={settings.graphics === quality.id ? 'is-active' : ''}
              onClick={() => set('graphics', quality.id)}
            >
              {quality.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-vol'}>
          Volume
        </label>
        <div className="setting-inline">
          <input
            id={prefix + '-vol'}
            className="range-input"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={settings.volume}
            style={fill(settings.volume, 0, 1)}
            onChange={(e) => set('volume', Number(e.target.value))}
          />
          <output htmlFor={prefix + '-vol'}>{Math.round(settings.volume * 100)}%</output>
        </div>
      </div>

      <div className="setting-row setting-row--toggle">
        <span className="setting-label">
          <TargetIcon size={15} />
          Auto fire
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.autoFire}
          className={'toggle' + (settings.autoFire ? ' is-on' : '')}
          onClick={() => set('autoFire', !settings.autoFire)}
          aria-label="Toggle auto fire"
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <div className="setting-row setting-row--toggle">
        <span className="setting-label">
          <DropIcon size={15} />
          Gore
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.gore}
          className={'toggle' + (settings.gore ? ' is-on' : '')}
          onClick={() => set('gore', !settings.gore)}
          aria-label="Toggle gore and blood effects"
        >
          <span className="toggle-knob" />
        </button>
      </div>
    </div>
  );
}
