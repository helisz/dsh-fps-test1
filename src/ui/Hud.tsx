import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { formatTime, WEAPONS } from '../game/config';
import type { GameStore } from '../game/store';
import type { BannerTone, GameSnapshot } from '../game/types';
import { ScoreboardTable } from './ScoreboardTable';
import {
  BoltIcon,
  CrossIcon,
  HeadshotIcon,
  SkullIcon,
  SnowflakeIcon,
  WeaponIcon,
} from './icons';

interface HudProps {
  store: GameStore;
  snapshot: GameSnapshot;
  gore: boolean;
  touchMode?: boolean;
}

interface HitmarkerState {
  id: number;
  kill: boolean;
  headshot: boolean;
}

interface BannerState {
  id: number;
  text: string;
  sub?: string;
  tone: BannerTone;
  duration: number;
}

interface KillPopupState {
  id: number;
  text: string;
  headshot: boolean;
}

interface HitFlashState {
  id: number;
  damage: number;
  lethal: boolean;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));


function BloodSplatter() {
  return (
    <svg
      className="blood-splatter"
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <g id="fb-blood-cluster">
          <path
            d="M10 22C40 -8 80 -14 114 6C146 2 170 34 156 62C184 82 162 112 132 116C122 148 80 154 52 136C26 152 -2 138 -4 110C-30 96 -28 64 -8 50C-22 30 2 12 10 22Z"
            fill="#a4101b"
          />
          <path d="M52 136C62 168 54 188 72 218" fill="none" stroke="#a4101b" strokeWidth="10" strokeLinecap="round" />
          <path d="M132 116C150 136 146 170 164 196" fill="none" stroke="#8e0d17" strokeWidth="6" strokeLinecap="round" />
          <path d="M-4 110C-14 128 -6 146 -16 160" fill="none" stroke="#8e0d17" strokeWidth="5" strokeLinecap="round" />
          <circle cx="160" cy="34" r="12" fill="#b01420" />
          <circle cx="184" cy="44" r="5" fill="#8e0d17" />
          <circle cx="176" cy="72" r="7" fill="#b01420" />
          <circle cx="-18" cy="42" r="9" fill="#b01420" />
          <circle cx="-30" cy="88" r="4" fill="#8e0d17" />
          <circle cx="210" cy="124" r="6" fill="#8e0d17" />
          <circle cx="102" cy="170" r="4" fill="#b01420" />
          <circle cx="38" cy="168" r="5" fill="#8e0d17" />
          <circle cx="196" cy="10" r="3.5" fill="#b01420" />
          <path d="M0 50C12 44 22 52 20 62C16 74 -4 74 -8 62Z" fill="#7c0a13" />
        </g>
      </defs>
      <use href="#fb-blood-cluster" transform="translate(-36 -44) scale(1.28)" />
      <use href="#fb-blood-cluster" transform="translate(1486 12) scale(-1.12 1.12)" />
      <use href="#fb-blood-cluster" transform="translate(1452 952) rotate(180) scale(1.08)" />
      <use href="#fb-blood-cluster" transform="translate(248 968) scale(-0.96 -0.96)" />
      <g fill="#a4101b">
        <circle cx="1010" cy="84" r="5" />
        <circle cx="1064" cy="126" r="3" />
        <circle cx="962" cy="210" r="3.5" />
        <circle cx="1410" cy="310" r="4" />
        <circle cx="1380" cy="364" r="2.5" />
        <circle cx="54" cy="304" r="5" />
        <circle cx="94" cy="356" r="2.8" />
        <circle cx="28" cy="626" r="4" />
        <circle cx="575" cy="878" r="4.5" />
        <circle cx="634" cy="836" r="2.6" />
        <circle cx="878" cy="958" r="3.5" />
      </g>
      <g fill="none" stroke="#8e0d17" strokeLinecap="round">
        <path d="M1362 0C1372 34 1358 52 1372 84" strokeWidth="5" />
        <path d="M0 536C22 546 34 540 52 552" strokeWidth="4" />
      </g>
    </svg>
  );
}

export function Hud({ store, snapshot, gore, touchMode = false }: HudProps) {
  const { player, blueScore, redScore, timeLeft, scoreLimit, feed, weapons, scoreRows } = snapshot;
  const [hitmarker, setHitmarker] = useState<HitmarkerState | null>(null);
  const [banner, setBanner] = useState<BannerState | null>(null);
  const [killPopup, setKillPopup] = useState<KillPopupState | null>(null);
  const [hitFlash, setHitFlash] = useState<HitFlashState | null>(null);
  const [showScore, setShowScore] = useState(false);
  const seq = useRef(0);
  const timers = useRef<Record<string, number | null>>({});

  const schedule = (key: string, fn: () => void, ms: number) => {
    const prev = timers.current[key];
    if (prev) window.clearTimeout(prev);
    timers.current[key] = window.setTimeout(fn, ms);
  };

  useEffect(() => {
    const off = store.subscribeEvents((event) => {
      if (event.type === 'hitmarker') {
        seq.current++;
        setHitmarker({ id: seq.current, kill: event.kill, headshot: event.headshot });
        schedule('hitmarker', () => setHitmarker(null), event.kill ? 420 : 220);
      } else if (event.type === 'player-hit') {
        seq.current++;
        setHitFlash({ id: seq.current, damage: event.damage, lethal: event.lethal });
        schedule('hitflash', () => setHitFlash(null), event.lethal ? 900 : 480);
      } else if (event.type === 'banner') {
        seq.current++;
        setBanner({
          id: seq.current,
          text: event.text,
          sub: event.sub,
          tone: event.tone,
          duration: event.duration ?? 2000,
        });
        schedule('banner', () => setBanner(null), (event.duration ?? 2000) + 150);
      } else if (event.type === 'kill-popup') {
        seq.current++;
        setKillPopup({ id: seq.current, text: event.text, headshot: event.headshot });
        schedule('killpopup', () => setKillPopup(null), 1050);
      }
    });
    return () => {
      off();
      for (const key of Object.keys(timers.current)) {
        const id = timers.current[key];
        if (id) window.clearTimeout(id);
      }
      timers.current = {};
    };
  }, [store]);

  useEffect(() => {
    if (snapshot.phase !== 'playing') {
      setShowScore(false);
      return;
    }
    const handleDown = (event: KeyboardEvent) => {
      if (event.code === 'Tab') {
        event.preventDefault();
        setShowScore(true);
      }
    };
    const handleUp = (event: KeyboardEvent) => {
      if (event.code === 'Tab') setShowScore(false);
    };
    const handleBlur = () => setShowScore(false);
    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [snapshot.phase]);

  const def = WEAPONS[player.weaponId];
  const lowHealth = player.alive ? clamp01((48 - player.health) / 48) : 0;
  const sniperScoped = player.alive && player.scoped && player.weaponId === 'sniper';
  const aiming = player.alive && player.scoped;
  const ads = aiming && player.weaponId !== 'sniper';
  const respawnProgress = clamp01(1 - player.respawnIn / 3);
  const crosshairStyle = { '--gap': `${player.spreadPx}px` } as CSSProperties;

  return (
    <div className={`hud-root${sniperScoped ? ' is-scoped' : ''}${ads ? ' is-ads' : ''}`}>
      {snapshot.phase === 'playing' && snapshot.countdown > 0 && (
        <div className="countdown-overlay" role="status" aria-live="assertive">
          <span className="countdown-kicker">SQUADS DEPLOY IN</span>
          <strong key={Math.ceil(snapshot.countdown)} className="countdown-digit">
            {Math.ceil(snapshot.countdown)}
          </strong>
        </div>
      )}
      {sniperScoped && (
        <div className="scope-overlay" aria-hidden="true">
          <div className="scope-lens">
            <span className="scope-line scope-line--h" />
            <span className="scope-line scope-line--v" />
            <span className="scope-hash scope-hash--l1" />
            <span className="scope-hash scope-hash--l2" />
            <span className="scope-hash scope-hash--r1" />
            <span className="scope-hash scope-hash--r2" />
            <span className="scope-hash scope-hash--u1" />
            <span className="scope-hash scope-hash--d1" />
            <span className="scope-dot" />
          </div>
          <div className="scope-caption">
            <BoltIcon size={14} /> LONGSHOT 90 · 1 SHOT · STAY STILL
          </div>
        </div>
      )}

      {gore && player.alive && lowHealth > 0 && (
        <div className="low-health-vignette" style={{ opacity: lowHealth }} aria-hidden="true" />
      )}

      {hitFlash && (
        <div
          key={`hit-${hitFlash.id}`}
          className={`damage-flash${gore ? ' damage-flash--gore' : ''}${hitFlash.lethal ? ' is-lethal' : ''}`}
          aria-hidden="true"
        />
      )}

      {gore && hitFlash && (
        <div key={`splat-${hitFlash.id}`} className={`blood-splatter-wrap${hitFlash.lethal ? ' is-lethal' : ''}`}>
          <BloodSplatter />
        </div>
      )}

      <header className="hud-top">
        <div className="scoreboard-pill" aria-label="Match score">
          <div className="score-side score-side--blue">
            <span className="score-team">BLUE</span>
            <span className="score-value">{blueScore}</span>
          </div>
          <div className="score-middle">
            <span className={`match-timer${timeLeft <= 30 && snapshot.phase === 'playing' ? ' is-low' : ''}`}>
              {formatTime(timeLeft)}
            </span>
            <span className="match-rule">FIRST TO {scoreLimit}</span>
          </div>
          <div className="score-side score-side--red">
            <span className="score-value">{redScore}</span>
            <span className="score-team">RED</span>
          </div>
        </div>
      </header>

      <div className="kill-feed" aria-live="polite">
        {feed
          .slice()
          .reverse()
          .map((entry) => (
            <div
              key={entry.id}
              className={`feed-item${entry.playerKill ? ' is-player-kill' : ''}${entry.playerDeath ? ' is-player-death' : ''}`}
            >
              <span className={`feed-name feed-name--${entry.killerTeam}`}>{entry.killer}</span>
              <span className="feed-weapon">
                <WeaponIcon weapon={entry.weaponId} size={34} />
              </span>
              {entry.headshot && (
                <span className="feed-headshot" title="Headshot">
                  <HeadshotIcon size={14} />
                </span>
              )}
              <span className={`feed-name feed-name--${entry.victimTeam}`}>{entry.victim}</span>
            </div>
          ))}
      </div>

      {!sniperScoped && player.alive && (
        <div className={`crosshair${hitmarker ? ' has-hit' : ''}${ads ? ' is-ads' : ''}`} style={crosshairStyle} aria-hidden="true">
          <span className="crosshair-bar crosshair-bar--top" />
          <span className="crosshair-bar crosshair-bar--bottom" />
          <span className="crosshair-bar crosshair-bar--left" />
          <span className="crosshair-bar crosshair-bar--right" />
          <span className="crosshair-dot" />
        </div>
      )}

      {hitmarker && (
        <div
          key={hitmarker.id}
          className={`hitmarker${hitmarker.kill ? ' is-kill' : hitmarker.headshot ? ' is-head' : ''}`}
          aria-hidden="true"
        >
          <span />
          <span />
          <span />
          <span />
        </div>
      )}

      {killPopup && (
        <div key={killPopup.id} className={`kill-popup${killPopup.headshot ? ' is-head' : ''}`} aria-hidden="true">
          {killPopup.text}
        </div>
      )}

      {banner && (
        <div
          key={banner.id}
          className={`hud-banner hud-banner--${banner.tone}`}
          style={{ '--banner-duration': `${banner.duration}ms` } as CSSProperties}
          role="status"
        >
          <SnowflakeIcon className="hud-banner-flake" size={26} />
          <span className="hud-banner-text">{banner.text}</span>
          {banner.sub && <span className="hud-banner-sub">{banner.sub}</span>}
        </div>
      )}

      <div className="hud-health">
        <div className={`vitals-icon${lowHealth > 0 ? ' is-low' : ''}`}>
          <CrossIcon size={22} />
        </div>
        <div className="health-main">
          <span className="hud-label">VITALS</span>
          <div className="health-readout">
            <span className="health-number">{player.health}</span>
            <span className="health-max">/ {player.maxHealth}</span>
          </div>
          <div className="health-bar">
            <span style={{ width: `${clamp01(player.health / player.maxHealth) * 100}%` }} />
          </div>
        </div>
      </div>

      <div className="hud-weapon">
        <div className="weapon-readout">
          <span className="hud-label">{def.name}</span>
          <div className="ammo-line">
            <span className={`ammo-mag${player.ammo === 0 ? ' is-empty' : ''}`}>{player.ammo}</span>
            <span className="ammo-slash">/</span>
            <span className={`ammo-reserve${player.reserveMags === 0 ? ' is-empty' : ''}`}>
              {player.reserveMags}
              <span className="ammo-reserve-unit">{player.reserveMags === 1 ? ' MAG' : ' MAGS'}</span>
            </span>
          </div>
          <div className="weapon-status">
            {player.reloading ? (
              <>
                <span className="status-text">RELOADING</span>
                <span className="reload-bar">
                  <span style={{ width: `${player.reloadProgress * 100}%` }} />
                </span>
              </>
            ) : player.switching ? (
              <span className="status-text">SWITCHING</span>
            ) : player.ammo === 0 && player.reserveMags === 0 ? (
              <span className="status-text status-text--warn">NO MAGS</span>
            ) : player.weaponId === 'sniper' ? (
              <span className="status-text status-text--soft">
                {player.scoped ? 'SCOPED' : touchMode ? 'SCOPE' : 'RMB TO SCOPE'}
              </span>
            ) : (
              <span className="status-text status-text--soft">
                {player.scoped ? 'AIMING' : touchMode ? (def.mode === 'auto' ? 'FULL AUTO' : 'SEMI AUTO') : `${def.mode === 'auto' ? 'FULL AUTO' : 'SEMI AUTO'} · RMB AIM`}
              </span>
            )}
          </div>
        </div>

        <div className="weapon-art" aria-hidden="true">
          <WeaponIcon weapon={player.weaponId} size={148} />
        </div>

        <div className="weapon-slots" aria-label="Weapon loadout">
          {weapons.map((w, i) => (
            <div key={w.id} className={`weapon-slot${w.active ? ' is-active' : ''}`}>
              <span className="slot-key">{i + 1}</span>
              <WeaponIcon weapon={w.id} size={46} />
              <span className="slot-mag">{w.mag}</span>
              <span className="slot-mags">×{w.reserveMags}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="hud-hint" aria-hidden="true">
        <kbd>TAB</kbd> SCOREBOARD <span className="hint-sep">·</span> <kbd>ESC</kbd> PAUSE
      </div>

      {!player.alive && (
        <div className="death-overlay" role="alert">
          <div className="death-shade" />
          <div className="death-card">
            <div className="death-skull">
              <SkullIcon size={64} />
            </div>
            <span className="death-kicker">YOU DIED</span>
            <h2 className="death-title">THE ICE CLAIMS YOU</h2>
            <p className="death-cause">
              <span className="death-by">KILLED BY</span>{' '}
              <strong className={snapshot.player.killerName ? '' : 'is-unknown'}>{player.killerName || 'THE COLD'}</strong>
              {player.killerWeapon && <span> with {WEAPONS[player.killerWeapon].name}</span>}
              {player.killerHeadshot && (
                <span className="death-headshot">
                  <HeadshotIcon size={13} /> HEADSHOT
                </span>
              )}
            </p>
            {gore && <p className="death-gore">Your blood paints the snow. Make them pay for it.</p>}
            <div className="respawn-row">
              <span>RESPAWNING IN</span>
              <strong>{Math.max(0, player.respawnIn).toFixed(1)}s</strong>
            </div>
            <div className="respawn-bar">
              <span style={{ width: `${respawnProgress * 100}%` }} />
            </div>
            <span className="death-tip">
              <SnowflakeIcon size={14} /> Squads keep fighting while you thaw.
            </span>
          </div>
        </div>
      )}

      {showScore && snapshot.phase === 'playing' && (
        <div className="scoreboard-overlay" role="dialog" aria-label="Scoreboard">
          <div className="scoreboard-card">
            <div className="scoreboard-head">
              <div>
                <span className="panel-kicker">Hold TAB</span>
                <h2>Scoreboard</h2>
              </div>
              <div className="scoreboard-score">
                <span className="score-blue">{blueScore}</span>
                <span className="score-dash">—</span>
                <span className="score-red">{redScore}</span>
              </div>
            </div>
            <ScoreboardTable rows={scoreRows} compact />
            <div className="scoreboard-foot">
              <span>FIRST TO {scoreLimit}</span>
              <span>{formatTime(timeLeft)} REMAINING</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
