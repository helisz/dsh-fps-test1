import { WEAPONS, WEAPON_ORDER } from '../game/config';
import { HeadshotIcon, SnowflakeIcon, WeaponIcon } from './icons';

const CONTROLS: Array<[string, string]> = [
  ['W A S D', 'Move'],
  ['Mouse', 'Look around'],
  ['Left click', 'Fire'],
  ['Right click', 'Aim / scope'],
  ['Shift', 'Sprint'],
  ['Space', 'Jump'],
  ['1 / 2 / 3 · Wheel', 'Switch weapon'],
  ['R', 'Reload'],
  ['Tab', 'Scoreboard'],
  ['Esc', 'Pause / release mouse'],
];

const TOUCH_CONTROLS: Array<[string, string]> = [
  ['Left stick', 'Move · full tilt to sprint'],
  ['Right side drag', 'Look around'],
  ['FIRE', 'Hold to shoot'],
  ['AIM / SCOPE', 'Hold for iron sights (P-9, Rattler) or sniper scope'],
  ['SWAP', 'Draw the next weapon'],
  ['RELOAD', 'Reload the current magazine'],
  ['JUMP', 'Jump'],
  ['Pause button', 'Pause · top-right corner'],
];

export function HowToPlay({ touchMode = false }: { touchMode?: boolean }) {
  const controls = touchMode ? TOUCH_CONTROLS : CONTROLS;
  return (
    <div className="howto">
      <div className="howto-section">
        <div className="section-kicker">The match</div>
        <div className="rule-grid">
          <div className="rule-card">
            <SnowflakeIcon size={22} />
            <strong>Team deathmatch</strong>
            <span>You and your bots against a bot squad. No friendly fire, no economy, no bomb.</span>
          </div>
          <div className="rule-card">
            <span className="rule-number">30</span>
            <strong>First to the limit</strong>
            <span>Reach the kill limit or lead when the timer hits zero. Tied at zero is a draw.</span>
          </div>
          <div className="rule-card">
            <span className="rule-number">3s</span>
            <strong>Back on the ice</strong>
            <span>Respawn at one of your squad's pads with full health and full magazines.</span>
          </div>
        </div>
      </div>

      <div className="howto-section">
        <div className="section-kicker">Controls</div>
        <div className="control-grid">
          {controls.map(([key, action]) => (
            <div className="control-line" key={key}>
              <span className="keycap">{key}</span>
              <span>{action}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="howto-section">
        <div className="section-kicker">Your loadout</div>
        <div className="loadout-grid">
          {WEAPON_ORDER.map((id) => {
            const w = WEAPONS[id];
            return (
              <div className="loadout-card" key={id}>
                <WeaponIcon weapon={id} size={74} />
                <strong>{w.name}</strong>
                <span>{w.blurb}</span>
                <small>
                  {w.magSize} rounds · {w.mode === 'auto' ? 'full-auto' : w.mode === 'semi' ? 'semi-auto' : 'bolt-action'}
                  {w.damage >= 100 ? ' · one-shot body' : ''}
                </small>
              </div>
            );
          })}
        </div>
      </div>

      <div className="howto-tips">
        <HeadshotIcon size={18} />
        <p>
          <strong>Frostbite tips:</strong> right-click (or hold AIM on touch) to aim down the iron sights on the P-9 and
          Rattler, or to scope with the Longshot — the view zooms in slightly. When a magazine runs dry, the next loaded
          weapon is drawn automatically. Hold the central plateau, and remember a headshot always hurts more.
        </p>
      </div>
    </div>
  );
}
