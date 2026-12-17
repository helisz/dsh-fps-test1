import { SkullIcon, SnowflakeIcon } from './icons';

const CONTROLS: Array<[string, string]> = [
  ['W A S D', 'Move'],
  ['Mouse', 'Look'],
  ['Click', 'Fire'],
  ['Right click', 'Aim'],
  ['R', 'Reload'],
  ['1 / 2', 'Short gun / Main gun'],
  ['G', 'Throwable'],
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

const GAMEPAD_CONTROLS: Array<[string, string]> = [
  ['Left stick', 'Move'],
  ['Right stick', 'Look'],
  ['RT', 'Fire'],
  ['LT', 'Aim'],
  ['X', 'Reload'],
  ['Y', 'Cycle guns'],
  ['RB', 'Throwable'],
  ['LB', 'Class skill'],
  ['L3', 'Sprint'],
  ['A', 'Jump'],
  ['B', 'Crouch / Prone'],
  ['Start', 'Pause'],
];

export function HowToPlay({
  touchMode = false,
  gamepadMode = false,
}: {
  touchMode?: boolean;
  gamepadMode?: boolean;
}) {
  const controls = gamepadMode ? GAMEPAD_CONTROLS : touchMode ? TOUCH_CONTROLS : CONTROLS;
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
