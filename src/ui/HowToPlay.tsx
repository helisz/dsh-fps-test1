import { SkullIcon, SnowflakeIcon } from './icons';

const CONTROLS: Array<[string, string]> = [
  ['W A S D', 'Move'],
  ['Mouse', 'Look'],
  ['Click', 'Fire'],
  ['Right click', 'Aim'],
  ['R', 'Reload'],
  ['1 / 2', 'Short gun / Main gun'],
  ['3', 'Throwable'],
  ['4', 'Class skill'],
  ['B', 'Change class'],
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
  ['SWAP', 'Cycle guns'],
  ['RELOAD', 'Reload'],
  ['JUMP', 'Jump'],
  ['FRAG / FLASH', 'Throwable'],
  ['SKILL', 'Class skill'],
  ['CLASS', 'Change class'],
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
      <p className="howto-class-note">
        TDM: pick a class before the countdown. Changing class mid-match pauses the game and applies on your next
        respawn.
      </p>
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
