import { PLAYER_MAX_HEALTH, WEAPONS, ZOMBIE_WEAPON_ORDER } from '../game/config';
import type { GameSnapshot, WeaponId } from '../game/types';
import { ZOMBIE_SHOP, getZombieReserveAmmo } from '../game/zombieData';
import { HeartIcon, WeaponIcon } from './icons';
import { CoinIcon } from './uiIcons';

interface ZombieShopProps {
  snapshot: GameSnapshot;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyAmmo: (id: WeaponId) => void;
  onBuyHealth: () => void;
  onStartNextWave: () => void;
}

// Shop display follows the configurable Zombie order; the starting pistol is not sold.
const SHOP_WEAPONS: WeaponId[] = ZOMBIE_WEAPON_ORDER.filter((id) => id !== 'pistol');

function weaponPrice(id: WeaponId): number | null {
  if (id === 'smg' || id === 'shotgun' || id === 'lmg') return ZOMBIE_SHOP.weaponPrices[id];
  return null;
}

function ammoPrice(id: WeaponId): number | null {
  if (id === 'pistol' || id === 'smg' || id === 'shotgun' || id === 'lmg') return ZOMBIE_SHOP.ammoPrices[id];
  return null;
}

export function ZombieShop({ snapshot, onBuyWeapon, onBuyAmmo, onBuyHealth, onStartNextWave }: ZombieShopProps) {
  const zombie = snapshot.zombie;
  if (!zombie || zombie.stage !== 'intermission') return null;
  const points = zombie.points;
  const health = Math.ceil(snapshot.player.health);
  const healthFull = health >= PLAYER_MAX_HEALTH;

  return (
    <div className="ui-overlay ui-overlay--shop" role="dialog" aria-modal="true" aria-label="Between-wave shop">
      <div className="ui-panel ui-shop">
        <header className="ui-shop-head">
          <span className="ui-shop-wave">WAVE {zombie.wave}</span>
          <div className="ui-shop-points" aria-label={points + ' points'}>
            <CoinIcon size={17} />
            <strong>{points}</strong>
          </div>
        </header>

        <div className="ui-shop-grid">
          <section className="ui-shop-section" aria-label="Weapons">
            <h3 className="ui-shop-label">Weapons</h3>
            <div className="ui-weapon-list">
              {SHOP_WEAPONS.map((id) => {
                const def = WEAPONS[id];
                const price = weaponPrice(id);
                const owned = zombie.ownedWeapons.includes(id);
                const affordable = price !== null && points >= price;
                return (
                  <article key={id} className={'ui-weapon-row' + (owned ? ' is-owned' : '')}>
                    <div className="ui-weapon-icon">
                      <WeaponIcon weapon={id} size={78} />
                    </div>
                    <strong>{def.shortName}</strong>
                    <button
                      type="button"
                      className="ui-buy"
                      disabled={owned || !affordable}
                      onClick={() => price !== null && onBuyWeapon(id)}
                    >
                      {owned ? 'OWNED' : price === null ? '—' : 'BUY ' + price}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <div className="ui-shop-side">
            <section className="ui-shop-section" aria-label="Ammo">
              <h3 className="ui-shop-label">Ammo</h3>
              <div className="ui-ammo-list">
                {snapshot.weapons.map((w) => {
                  const price = ammoPrice(w.id);
                  const def = WEAPONS[w.id];
                  const maxReserve = getZombieReserveAmmo(w.id);
                  const full = w.mag >= def.magSize && w.reserveAmmo >= maxReserve;
                  const affordable = price !== null && points >= price;
                  return (
                    <div key={w.id} className="ui-ammo-row">
                      <div className="ui-ammo-name">
                        <WeaponIcon weapon={w.id} size={46} />
                        <span>{def.shortName}</span>
                      </div>
                      <div className="ui-ammo-count">
                        <b>{w.mag}</b>
                        <span>/{w.reserveAmmo}</span>
                      </div>
                      <button
                        type="button"
                        className="ui-buy"
                        disabled={full || !affordable}
                        onClick={() => price !== null && onBuyAmmo(w.id)}
                      >
                        {full ? 'FULL' : price === null ? '—' : 'REFILL ' + price}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="ui-shop-section ui-health" aria-label="Health">
              <div className="ui-health-copy">
                <h3 className="ui-shop-label">Health</h3>
                <span className="ui-health-value">
                  <HeartIcon size={15} />
                  <b>{health}</b>
                </span>
              </div>
              <button
                type="button"
                className="ui-buy"
                disabled={healthFull || points < ZOMBIE_SHOP.health.price}
                onClick={onBuyHealth}
              >
                {healthFull ? 'FULL' : 'HEAL ' + ZOMBIE_SHOP.health.price}
              </button>
            </section>
          </div>
        </div>
      </div>
      <button type="button" className="ui-cta" onClick={onStartNextWave}>
        NEXT WAVE
      </button>
    </div>
  );
}
