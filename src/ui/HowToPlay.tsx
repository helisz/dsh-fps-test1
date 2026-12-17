import { SkullIcon, SnowflakeIcon } from './icons';

const CONTROLS: Array<[string, string]> = [
  ['W A S D', 'Move'],
  ['Mouse', 'Look'],
  ['Click', 'Fire'],
  ['Right click', 'Aim'],
  ['R', 'Reload'],
  ['1–3', 'Weapon'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump'],
  ['Tab', 'Scores'],
  ['Esc', 'Pause'],
];

const TOUCH_CONTROLS: Array<[string, string]> = [
  ['Stick', 'Move'],
  ['Drag', 'Look'],
  ['FIRE', 'Fire'],
  ['AIM', 'Aim'],
  ['SWAP', 'Weapon'],
  ['RELOAD', 'Reload'],
  ['JUMP', 'Jump'],
];

export function HowToPlay({ touchMode = false }: { touchMode?: boolean }) {
  const controls = touchMode ? TOUCH_CONTROLS : CONTROLS;
  return (
    <div className="howto">
      <div className="howto-rules">
        <span className="howto-rule">
          <SnowflakeIcon size={14} />
          TDM · Kills or timer
        </span>
        <span className="howto-rule">
          <SkullIcon size={14} />
          Zombie · Hold the house
        </span>
      </div>
      <div className="control-grid">
        {controls.map(([key, action]) => (
          <div className="control-line" key={key}>
            <span className="keycap">{key}</span>
            <span>{action}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
