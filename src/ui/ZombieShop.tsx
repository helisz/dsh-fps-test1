import { PLAYER_MAX_HEALTH, WEAPONS } from '../game/config';
import type { GameSnapshot, WeaponId } from '../game/types';
import { ZOMBIE_SHOP, getZombieReserveMags } from '../game/zombieData';
import { WeaponIcon } from './icons';

interface ZombieShopProps {
  snapshot: GameSnapshot;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyAmmo: (id: WeaponId) => void;
  onBuyHealth: () => void;
  onStartNextWave: () => void;
}

const SHOP_WEAPONS: WeaponId[] = ['smg', 'shotgun', 'lmg'];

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
    <div className="zombie-shop-overlay" role="dialog" aria-modal="true" aria-label="Between-wave shop">
      <div className="zombie-shop-card">
        <header className="zombie-shop-head">
          <div className="zombie-shop-heading">
            <span className="panel-kicker">
              {'Wave ' + zombie.wave + ' cleared · +' + zombie.lastWaveBonus + ' points'}
            </span>
            <h2>Spend your points</h2>
            <p>Every gun and every bullet you buy stays with you. The windows open again when you are ready.</p>
          </div>
          <div className="zombie-shop-points" aria-label={points + ' points available'}>
            <span>POINTS</span>
            <strong>{points}</strong>
          </div>
        </header>

        <div className="zombie-shop-grid">
          <section className="zombie-shop-section zombie-shop-weapons" aria-label="Weapons">
            <header className="zombie-shop-section-head">
              <h3>Weapons</h3>
              <span>Keep everything you buy</span>
            </header>
            <div className="zombie-weapon-list">
              {SHOP_WEAPONS.map((id) => {
                const def = WEAPONS[id];
                const price = weaponPrice(id);
                const owned = zombie.ownedWeapons.includes(id);
                const affordable = price !== null && points >= price;
                return (
                  <article key={id} className={'zombie-shop-item' + (owned ? ' is-owned' : '')}>
                    <div className="zombie-shop-item-icon">
                      <WeaponIcon weapon={id} size={82} />
                    </div>
                    <div className="zombie-shop-item-copy">
                      <strong>{def.name}</strong>
                      <span>{def.blurb}</span>
                    </div>
                    <button
                      type="button"
                      className="zombie-buy-btn"
                      disabled={owned || !affordable}
                      onClick={() => price !== null && onBuyWeapon(id)}
                    >
                      {owned ? 'OWNED' : price === null ? 'UNAVAILABLE' : 'BUY · ' + price}
                    </button>
                  </article>
                );
              })}
            </div>
          </section>

          <div className="zombie-shop-side">
            <section className="zombie-shop-section" aria-label="Ammo">
              <header className="zombie-shop-section-head">
                <h3>Ammo</h3>
                <span>Magazine + reserve refill</span>
              </header>
              <div className="zombie-ammo-list">
                {snapshot.weapons.map((w) => {
                  const price = ammoPrice(w.id);
                  const def = WEAPONS[w.id];
                  const maxReserve = getZombieReserveMags(w.id);
                  const full = w.mag >= def.magSize && w.reserveMags >= maxReserve;
                  const affordable = price !== null && points >= price;
                  return (
                    <div key={w.id} className="zombie-ammo-row">
                      <div className="zombie-ammo-name">
                        <WeaponIcon weapon={w.id} size={58} />
                        <span>{def.shortName}</span>
                      </div>
                      <div className="zombie-ammo-count">
                        <b>{w.mag}</b>
                        <span>/ {w.reserveMags} mags</span>
                      </div>
                      <button
                        type="button"
                        className="zombie-buy-btn zombie-buy-btn--small"
                        disabled={full || !affordable}
                        onClick={() => price !== null && onBuyAmmo(w.id)}
                      >
                        {full ? 'FULL' : price === null ? '—' : 'REFILL · ' + price}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="zombie-shop-section zombie-health-card" aria-label="Health">
              <div className="zombie-health-copy">
                <h3>Health</h3>
                <span>Restore to full HP before the next wave.</span>
              </div>
              <div className="zombie-health-readout">
                <strong>{health}</strong>
                <span>/ {PLAYER_MAX_HEALTH}</span>
              </div>
              <button
                type="button"
                className="zombie-buy-btn"
                disabled={healthFull || points < ZOMBIE_SHOP.health.price}
                onClick={onBuyHealth}
              >
                {healthFull ? 'FULL HP' : 'FULL HEAL · ' + ZOMBIE_SHOP.health.price}
              </button>
            </section>

            <button type="button" className="btn btn--primary zombie-next-wave-btn" onClick={onStartNextWave}>
              START WAVE {zombie.wave + 1}
              <span className="btn-sub">The windows will not stay quiet.</span>
            </button>
          </div>
        </div>

        <footer className="zombie-shop-foot">
          Points are earned by kills and by clearing a wave. Buying a weapon equips it immediately.
        </footer>
      </div>
    </div>
  );
}
