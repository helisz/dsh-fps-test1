import { useId, type CSSProperties } from 'react';
import type { AudioSpatialMode, GameSettings } from '../game/types';

interface AudioSettingsFieldsProps {
  settings: GameSettings;
  onChange: (settings: GameSettings) => void;
}

const SPATIAL_OPTIONS: ReadonlyArray<{ id: AudioSpatialMode; label: string; hint: string }> = [
  { id: 'hrtf', label: 'HRTF', hint: 'Full 3D head-related positioning (default).' },
  { id: 'equalpower', label: 'Equalpower', hint: 'Lighter stereo panning for low-end/mobile devices.' },
];

export function AudioSettingsFields({ settings, onChange }: AudioSettingsFieldsProps) {
  const prefix = useId();
  const fill = (value: number) =>
    ({ '--pct': `${Math.max(0, Math.min(100, value * 100))}%` }) as CSSProperties;
  const set = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };
  const activeSpatial =
    SPATIAL_OPTIONS.find((option) => option.id === settings.audioSpatial) ?? SPATIAL_OPTIONS[0];

  const volumeRow = (
    key: 'volume' | 'sfxVolume' | 'uiVolume' | 'ambientVolume',
    label: string,
    idSuffix: string,
  ) => (
    <div className="setting-row">
      <label className="setting-label" htmlFor={prefix + '-' + idSuffix}>
        {label}
      </label>
      <div className="setting-inline">
        <input
          id={prefix + '-' + idSuffix}
          className="range-input"
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={settings[key]}
          style={fill(settings[key])}
          onChange={(e) => set(key, Number(e.target.value))}
        />
        <output htmlFor={prefix + '-' + idSuffix}>
          {settings[key] <= 0 ? 'Off' : `${Math.round(settings[key] * 100)}%`}
        </output>
      </div>
    </div>
  );

  return (
    <div className="settings-fields audio-settings">
      {volumeRow('volume', 'Master volume', 'master')}
      {volumeRow('sfxVolume', 'Effects', 'sfx')}
      {volumeRow('uiVolume', 'Interface', 'ui')}
      {volumeRow('ambientVolume', 'Ambient', 'ambient')}

      <div className="setting-row">
        <span className="setting-label">3D audio</span>
        <div
          className="fov-presets quality-presets"
          role="group"
          aria-label="3D audio panner"
        >
          {SPATIAL_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={settings.audioSpatial === option.id}
              className={settings.audioSpatial === option.id ? 'is-active' : ''}
              onClick={() => set('audioSpatial', option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <p className="settings-note">{activeSpatial.hint}</p>
      <p className="settings-note">
        All weapon, movement, explosion, zombie and UI sounds are synthesized in the browser and
        positioned with Three.js AudioListener / PositionalAudio.
      </p>
    </div>
  );
}
