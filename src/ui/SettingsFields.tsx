import { useId, useState, type CSSProperties } from 'react';
import { resolveGraphicsOptions } from '../game/config';
import { pulseHapticPreview } from '../game/haptics';
import type { FpsLimit, GameSettings, GraphicsQuality, ResolvedShadowQuality } from '../game/types';
import type { TouchAimAssistPreset } from '../systems/AimAssistSystem';
import { DropIcon, TargetIcon } from './icons';
import { AudioSettingsFields } from './AudioSettingsFields';
import { ControllerSettingsFields } from './ControllerSettingsFields';

interface SettingsFieldsProps {
  settings: GameSettings;
  onChange: (settings: GameSettings) => void;
  /** Actual gameplay touch mode; avoids mismatched auto graphics defaults on touch-capable PCs. */
  touchMode?: boolean;
  touchLayoutEnabled?: boolean;
  onTouchLayoutChange?: (enabled: boolean) => void;
  onEditTouchLayout?: () => void;
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0);
}

export function SettingsFields({
  settings,
  onChange,
  touchMode,
  touchLayoutEnabled = false,
  onTouchLayoutChange,
  onEditTouchLayout,
}: SettingsFieldsProps) {
  const prefix = useId();
  const [tab, setTab] = useState<'general' | 'graphics' | 'controller' | 'audio'>('general');
  const fill = (value: number, min: number, max: number) =>
    ({ '--pct': `${Math.max(0, Math.min(100, ((value - min) / (max - min)) * 100))}%` }) as CSSProperties;
  const set = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };
  const applyQualityPreset = (quality: GraphicsQuality) => {
    onChange({
      ...settings,
      graphics: quality,
      shadows: 'auto',
      resolutionScale: 0,
      postProcessing: 'auto',
    });
  };

  const touchDevice = touchMode ?? detectTouchDevice();
  const resolved = resolveGraphicsOptions(settings, touchDevice);

  const fovPresets = [60, 75, 90, 105, 120];
  const qualityPresets = [
    { id: 'auto', label: 'Auto' },
    { id: 'high', label: 'High' },
    { id: 'balanced', label: 'Balanced' },
    { id: 'low', label: 'Low' },
  ] as const;
  const shadowPresets: ReadonlyArray<{ id: ResolvedShadowQuality; label: string }> = [
    { id: 'off', label: 'Off' },
    { id: 'low', label: 'Low' },
    { id: 'high', label: 'High' },
  ];
  const scalePresets = [0.5, 0.65, 0.75, 1, 1.25];
  const fpsLimitPresets: ReadonlyArray<{ id: FpsLimit; label: string }> = [
    { id: 60, label: '60' },
    { id: 90, label: '90' },
    { id: 120, label: '120' },
    { id: 0, label: 'Unlimited' },
  ];
  const scalePct = Math.round(resolved.resolutionScale * 100);
  const touchAimOptions: ReadonlyArray<{ id: TouchAimAssistPreset; label: string; hint: string }> = [
    { id: 'off', label: 'Off', hint: 'No touch aim assist.' },
    { id: 'low', label: 'Weak', hint: 'Light slowdown and a faint pull while dragging, ADS or firing.' },
    { id: 'medium', label: 'Medium', hint: 'Balanced slowdown and soft tracking while dragging, ADS or firing (default).' },
    { id: 'high', label: 'Strong', hint: 'Heavier slowdown and stronger tracking while dragging, ADS or firing.' },
  ];
  const activeTouchAim =
    touchAimOptions.find((option) => option.id === settings.touchAimAssistPreset) ?? touchAimOptions[2];

  const graphicsTab = (
    <>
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
              onClick={() => applyQualityPreset(quality.id)}
            >
              {quality.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row setting-row--toggle">
        <span className="setting-label">Anti-aliasing</span>
        <button
          type="button"
          role="switch"
          aria-checked={resolved.antiAlias}
          className={'toggle' + (resolved.antiAlias ? ' is-on' : '')}
          onClick={() => set('antiAlias', !resolved.antiAlias)}
          aria-label="Toggle anti-aliasing"
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <div className="setting-row">
        <span className="setting-label">Shadows</span>
        <div className="fov-presets quality-presets" role="group" aria-label="Shadow quality">
          {shadowPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={resolved.shadows === preset.id}
              className={resolved.shadows === preset.id ? 'is-active' : ''}
              onClick={() => set('shadows', preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-scale'}>
          Resolution
        </label>
        <div className="setting-control">
          <div className="setting-inline">
            <input
              id={prefix + '-scale'}
              className="range-input"
              type="range"
              min={0.5}
              max={1.5}
              step={0.05}
              value={resolved.resolutionScale}
              style={fill(resolved.resolutionScale, 0.5, 1.5)}
              onChange={(e) => set('resolutionScale', Number(e.target.value))}
            />
            <output htmlFor={prefix + '-scale'}>{scalePct}%</output>
          </div>
          <div className="fov-presets" role="group" aria-label="Resolution scale presets">
            {scalePresets.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={Math.abs(resolved.resolutionScale - s) < 0.01}
                className={Math.abs(resolved.resolutionScale - s) < 0.01 ? 'is-active' : ''}
                onClick={() => set('resolutionScale', s)}
              >
                {Math.round(s * 100)}%
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="setting-row">
        <span className="setting-label">FPS limit</span>
        <div className="fov-presets quality-presets" role="group" aria-label="FPS limit">
          {fpsLimitPresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={settings.fpsLimit === preset.id}
              className={settings.fpsLimit === preset.id ? 'is-active' : ''}
              onClick={() => set('fpsLimit', preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="setting-row setting-row--toggle">
        <span className="setting-label">Post-processing</span>
        <button
          type="button"
          role="switch"
          aria-checked={resolved.postProcessing}
          className={'toggle' + (resolved.postProcessing ? ' is-on' : '')}
          onClick={() => set('postProcessing', resolved.postProcessing ? 'off' : 'on')}
          aria-label="Toggle post-processing bloom and ambient occlusion"
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <div className="setting-row setting-row--toggle">
        <span className="setting-label">Show FPS</span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.showFps}
          className={'toggle' + (settings.showFps ? ' is-on' : '')}
          onClick={() => set('showFps', !settings.showFps)}
          aria-label="Toggle FPS counter"
        >
          <span className="toggle-knob" />
        </button>
      </div>
    </>
  );

  return (
    <div className="settings-fields">
      <div className="setting-row setting-row--toggle">
        <span className="setting-label">Gamepad support</span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.gamepadEnabled}
          className={'toggle' + (settings.gamepadEnabled ? ' is-on' : '')}
          onClick={() => {
            const next = !settings.gamepadEnabled;
            set('gamepadEnabled', next);
            setTab(next ? 'controller' : tab === 'controller' ? 'general' : tab);
          }}
          aria-label="Toggle gamepad support"
        >
          <span className="toggle-knob" />
        </button>
      </div>

      <div className="settings-tabs" role="tablist" aria-label="Options tabs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'general'}
          className={'settings-tab' + (tab === 'general' ? ' is-active' : '')}
          onClick={() => setTab('general')}
        >
          General
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'graphics'}
          className={'settings-tab' + (tab === 'graphics' ? ' is-active' : '')}
          onClick={() => setTab('graphics')}
        >
          Graphics
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'audio'}
          className={'settings-tab' + (tab === 'audio' ? ' is-active' : '')}
          onClick={() => setTab('audio')}
        >
          Audio
        </button>
        {settings.gamepadEnabled && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'controller'}
            className={'settings-tab' + (tab === 'controller' ? ' is-active' : '')}
            onClick={() => setTab('controller')}
          >
            Controller
          </button>
        )}
      </div>

      {tab === 'audio' ? (
        <AudioSettingsFields settings={settings} onChange={onChange} />
      ) : tab === 'graphics' ? (
        graphicsTab
      ) : tab === 'general' || !settings.gamepadEnabled ? (
        <>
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
        <label className="setting-label" htmlFor={prefix + '-vib'}>
          Vibration
        </label>
        <div className="setting-control">
          <div className="setting-inline">
            <input
              id={prefix + '-vib'}
              className="range-input"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.vibration}
              style={fill(settings.vibration, 0, 1)}
              onChange={(e) => {
                const next = Number(e.target.value);
                set('vibration', next);
                if (next > 0) pulseHapticPreview(next);
              }}
            />
            <output htmlFor={prefix + '-vib'}>
              {settings.vibration <= 0 ? 'Off' : `${Math.round(settings.vibration * 100)}%`}
            </output>
          </div>
          <div className="fov-presets" role="group" aria-label="Vibration presets">
            {[
              { value: 0, label: 'Off' },
              { value: 0.5, label: '50%' },
              { value: 1, label: '100%' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                aria-pressed={Math.abs(settings.vibration - preset.value) < 0.01}
                className={Math.abs(settings.vibration - preset.value) < 0.01 ? 'is-active' : ''}
                onClick={() => {
                  set('vibration', preset.value);
                  if (preset.value > 0) pulseHapticPreview(preset.value);
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {touchDevice && (
        <>
          <div className="setting-row">
            <span className="setting-label">Touch aim assist</span>
            <div
              className="fov-presets quality-presets aim-assist-presets"
              role="group"
              aria-label="Touch aim assist strength"
            >
              {touchAimOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={settings.touchAimAssistPreset === option.id}
                  className={settings.touchAimAssistPreset === option.id ? 'is-active' : ''}
                  onClick={() => set('touchAimAssistPreset', option.id)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <p className="settings-note aim-assist-hint">{activeTouchAim.hint}</p>
          {onEditTouchLayout && (
            <>
              <div className="setting-row setting-row--toggle">
                <span className="setting-label">Custom touch layout</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={touchLayoutEnabled}
                  className={'toggle' + (touchLayoutEnabled ? ' is-on' : '')}
                  onClick={() => {
                    const next = !touchLayoutEnabled;
                    onTouchLayoutChange?.(next);
                    if (next) onEditTouchLayout();
                  }}
                  aria-label="Toggle custom touch layout"
                >
                  <span className="toggle-knob" />
                </button>
              </div>
              {touchLayoutEnabled && (
                <div className="setting-row">
                  <span className="setting-label">Button positions</span>
                  <button
                    type="button"
                    className="ui-btn"
                    onClick={onEditTouchLayout}
                  >
                    EDIT TOUCH BUTTONS
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      <div className="setting-row">
        <label className="setting-label" htmlFor={prefix + '-ui-scale'}>
          UI scale
        </label>
        <div className="setting-control">
          <div className="setting-inline">
            <input
              id={prefix + '-ui-scale'}
              className="range-input"
              type="range"
              min={0.5}
              max={2}
              step={0.05}
              value={settings.uiScale}
              style={fill(settings.uiScale, 0.5, 2)}
              onChange={(e) => set('uiScale', Number(e.target.value))}
            />
            <output htmlFor={prefix + '-ui-scale'}>{Math.round(settings.uiScale * 100)}%</output>
          </div>
          <div className="fov-presets" role="group" aria-label="UI scale presets">
            {[
              { value: 0.8, label: '80%' },
              { value: 1, label: '100%' },
              { value: 1.5, label: '150%' },
              { value: 2, label: '200%' },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                aria-pressed={Math.abs(settings.uiScale - preset.value) < 0.01}
                className={Math.abs(settings.uiScale - preset.value) < 0.01 ? 'is-active' : ''}
                onClick={() => set('uiScale', preset.value)}
              >
                {preset.label}
              </button>
            ))}
          </div>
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

      <div className="setting-row setting-row--toggle">
        <span className="setting-label">God mode</span>
        <button
          type="button"
          role="switch"
          aria-checked={settings.godMode}
          className={'toggle' + (settings.godMode ? ' is-on' : '')}
          onClick={() => set('godMode', !settings.godMode)}
          aria-label="Toggle god mode (player invulnerability)"
        >
          <span className="toggle-knob" />
        </button>
      </div>
        </>
      ) : (
        <ControllerSettingsFields settings={settings} onChange={onChange} />
      )}
    </div>
  );
}
