import type { WeaponId } from './types';

interface Spatial {
  x: number;
  y: number;
  z: number;
}

interface Out {
  node: AudioNode;
}

type FilterKind = BiquadFilterType;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.7;
  private listener = { x: 0, y: 1.6, z: 0, yaw: 0 };
  private windStarted = false;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked) {
      void this.ctx?.resume();
      return;
    }
    try {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.makeNoiseBuffer(this.ctx);
      this.unlocked = true;
      void this.ctx.resume();
      this.startWind();
    } catch {
      // WebAudio is a progressive enhancement; gameplay works without it.
      this.ctx = null;
      this.master = null;
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.04);
    }
  }

  setListener(x: number, y: number, z: number, yaw: number): void {
    this.listener.x = x;
    this.listener.y = y;
    this.listener.z = z;
    this.listener.yaw = yaw;
  }

  dispose(): void {
    try {
      void this.ctx?.close();
    } catch {
      // ignore
    }
    this.ctx = null;
    this.master = null;
    this.unlocked = false;
  }

  private makeNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buf;
  }

  private spatialLevel(spatial?: Spatial): { level: number; pan: number } | null {
    if (!spatial) return { level: 1, pan: 0 };
    const dx = spatial.x - this.listener.x;
    const dy = spatial.y - this.listener.y;
    const dz = spatial.z - this.listener.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 62) return null;
    const falloff = Math.pow(Math.max(0, 1 - dist / 65), 1.55);
    const nx = dx / (dist || 1);
    const nz = dz / (dist || 1);
    // Camera right vector for yaw in YXZ coordinates.
    const rx = Math.cos(this.listener.yaw);
    const rz = -Math.sin(this.listener.yaw);
    const pan = Math.max(-0.85, Math.min(0.85, (nx * rx + nz * rz) * 0.9));
    return { level: falloff, pan };
  }

  private out(spatial?: Spatial, gain = 1): Out | null {
    if (!this.ctx || !this.master) return null;
    const sp = this.spatialLevel(spatial);
    if (!sp) return null;
    if (!spatial) return { node: this.master };
    const g = this.ctx.createGain();
    g.gain.value = sp.level * gain;
    const panner = this.ctx.createStereoPanner();
    panner.pan.value = sp.pan;
    g.connect(panner);
    panner.connect(this.master);
    return { node: g };
  }

  private tone(
    out: Out,
    type: OscillatorType,
    f0: number,
    f1: number,
    duration: number,
    level: number,
    delay = 0,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, f0), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(level, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(g);
    g.connect(out.node);
    osc.start(t0);
    osc.stop(t0 + duration + 0.03);
  }

  private burst(
    out: Out,
    duration: number,
    level: number,
    filter: FilterKind,
    frequency: number,
    q = 0.8,
    delay = 0,
    attack = 0.003,
  ): void {
    const ctx = this.ctx;
    if (!ctx || !this.noiseBuffer) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const biquad = ctx.createBiquadFilter();
    biquad.type = filter;
    biquad.frequency.setValueAtTime(frequency, t0);
    biquad.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(level, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    src.connect(biquad);
    biquad.connect(g);
    g.connect(out.node);
    src.start(t0, Math.random() * 1.2);
    src.stop(t0 + duration + 0.03);
  }

  private startWind(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || !this.noiseBuffer || this.windStarted) return;
    this.windStarted = true;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    lp.Q.value = 0.3;
    const g = ctx.createGain();
    g.gain.value = 0.055;
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.025;
    lfo.connect(lfoGain);
    lfoGain.connect(g.gain);
    src.connect(lp);
    lp.connect(g);
    g.connect(master);
    src.start();
    lfo.start();
  }

  shot(weapon: WeaponId, spatial?: Spatial): void {
    if (!this.ctx || !this.master) return;
    if (spatial) {
      const dx = spatial.x - this.listener.x;
      const dz = spatial.z - this.listener.z;
      if (Math.hypot(dx, dz) > 62) return;
    }
    const out = this.out(spatial);
    if (!out) return;

    if (weapon === 'pistol') {
      this.burst(out, 0.13, 0.5, 'bandpass', 1400, 0.65);
      this.burst(out, 0.045, 0.28, 'highpass', 3200, 0.7);
      this.tone(out, 'triangle', 190, 68, 0.13, 0.34);
    } else if (weapon === 'smg') {
      this.burst(out, 0.085, 0.36, 'highpass', 1050, 0.7);
      this.burst(out, 0.065, 0.23, 'bandpass', 2400, 0.9);
      this.tone(out, 'triangle', 230, 92, 0.075, 0.22);
    } else if (weapon === 'shotgun') {
      this.burst(out, 0.3, 0.8, 'lowpass', 620, 0.4);
      this.burst(out, 0.2, 0.55, 'bandpass', 1500, 0.7);
      this.burst(out, 0.12, 0.25, 'highpass', 3000, 0.9);
      this.tone(out, 'sine', 120, 50, 0.25, 0.5);
    } else if (weapon === 'lmg') {
      this.burst(out, 0.07, 0.32, 'highpass', 1100, 0.7);
      this.burst(out, 0.055, 0.2, 'bandpass', 2300, 0.9);
      this.tone(out, 'triangle', 170, 78, 0.07, 0.28);
    } else {
      this.burst(out, 0.52, 0.82, 'lowpass', 760, 0.35);
      this.burst(out, 0.36, 0.55, 'bandpass', 1900, 0.5);
      this.burst(out, 0.24, 0.3, 'highpass', 3000, 0.8);
      this.tone(out, 'sine', 92, 34, 0.52, 0.58);
      // Lazy mountain echo.
      this.burst(out, 0.34, 0.11, 'bandpass', 1050, 0.6, 0.16, 0.02);
      this.burst(out, 0.3, 0.045, 'lowpass', 520, 0.4, 0.36, 0.04);
    }
  }

  empty(): void {
    const out = this.out();
    if (out) {
      this.burst(out, 0.035, 0.2, 'highpass', 2800, 1);
      this.tone(out, 'square', 720, 380, 0.035, 0.06);
    }
  }

  reload(weapon: WeaponId): void {
    const out = this.out();
    if (!out) return;
    const slower = weapon === 'sniper' ? 1.2 : weapon === 'lmg' ? 1.35 : weapon === 'shotgun' ? 1.15 : 1;
    this.burst(out, 0.035, 0.22, 'highpass', 2500, 1, 0.12);
    this.burst(out, 0.05, 0.2, 'bandpass', 900, 1, 0.32 * slower);
    this.tone(out, 'triangle', 150, 80, 0.08, 0.17, 0.62 * slower);
    this.burst(out, 0.04, 0.24, 'highpass', 3000, 1, 0.85 * slower);
    if (weapon === 'sniper') {
      this.burst(out, 0.035, 0.14, 'highpass', 2100, 1, 1.45);
    }
  }

  switchWeapon(): void {
    const out = this.out();
    if (!out) return;
    this.burst(out, 0.05, 0.13, 'bandpass', 1900, 1, 0.01);
    this.burst(out, 0.05, 0.12, 'highpass', 3000, 1, 0.13);
  }

  footstep(local: boolean, spatial?: Spatial): void {
    const out = this.out(local ? undefined : spatial);
    if (!out) return;
    const level = local ? 0.24 : 0.8;
    this.burst(out, 0.085, 0.08 * level, 'lowpass', 520, 0.4);
    this.burst(out, 0.05, 0.035 * level, 'highpass', 2100, 0.5, 0.015);
    this.tone(out, 'sine', 90, 55, 0.07, 0.055 * level);
  }

  hitmarker(kind: 'hit' | 'headshot' | 'kill'): void {
    const out = this.out();
    if (!out) return;
    const base = kind === 'headshot' ? 1550 : kind === 'kill' ? 1180 : 1050;
    this.tone(out, 'triangle', base, base * 0.86, 0.055, 0.14);
    this.burst(out, 0.018, 0.1, 'highpass', 4200, 1);
    if (kind === 'headshot') this.tone(out, 'sine', 2300, 1900, 0.05, 0.08, 0.025);
    if (kind === 'kill') {
      this.tone(out, 'triangle', 780, 620, 0.08, 0.15, 0.045);
      this.tone(out, 'sine', 1560, 1250, 0.14, 0.08, 0.045);
    }
  }

  playerHit(lethal: boolean): void {
    const out = this.out();
    if (!out) return;
    this.burst(out, 0.11, 0.34, 'lowpass', 420, 0.5);
    this.tone(out, 'sine', 120, lethal ? 40 : 70, lethal ? 0.45 : 0.2, 0.42);
    if (lethal) this.burst(out, 0.5, 0.24, 'lowpass', 280, 0.4, 0.05);
  }

  /** Glassy crack + descending chime when the player's shield breaks. */
  shieldBreak(): void {
    const out = this.out();
    if (!out) return;
    this.burst(out, 0.2, 0.42, 'highpass', 2600, 0.85);
    this.burst(out, 0.12, 0.26, 'bandpass', 1350, 1.1);
    this.tone(out, 'triangle', 1040, 220, 0.28, 0.28);
    this.tone(out, 'sine', 1620, 340, 0.2, 0.14, 0.012);
  }

  matchStart(): void {
    const out = this.out();
    if (!out) return;
    this.tone(out, 'triangle', 440, 440, 0.16, 0.09);
    this.tone(out, 'triangle', 660, 660, 0.18, 0.09, 0.16);
    this.tone(out, 'triangle', 880, 880, 0.36, 0.1, 0.33);
  }

  countdownBeep(final = false): void {
    const out = this.out();
    if (!out) return;
    this.tone(out, 'triangle', final ? 880 : 520, final ? 880 : 520, final ? 0.3 : 0.13, final ? 0.09 : 0.07);
  }

  matchEnd(victory: boolean): void {
    const out = this.out();
    if (!out) return;
    if (victory) {
      [523, 659, 784, 1047].forEach((f, i) => {
        this.tone(out, 'triangle', f, f, 0.32, 0.09, i * 0.14);
        this.tone(out, 'sine', f * 2, f * 2, 0.14, 0.035, i * 0.14);
      });
    } else {
      [392, 330, 262, 196].forEach((f, i) => {
        this.tone(out, 'triangle', f, f * 0.96, 0.38, 0.085, i * 0.17);
      });
    }
  }

  weaponReady(): void {
    const out = this.out();
    if (!out) return;
    this.burst(out, 0.04, 0.13, 'highpass', 2600, 1, 0.0);
    this.tone(out, 'square', 520, 300, 0.035, 0.045, 0.02);
  }

  zombieGrowl(kind: 'walker' | 'runner' | 'spitter' | 'brute', spatial?: Spatial): void {
    const out = this.out(spatial, 1);
    if (!out) return;
    const base = kind === 'brute' ? 54 : kind === 'spitter' ? 74 : kind === 'runner' ? 142 : 98;
    const duration = kind === 'brute' ? 1.05 : 0.7;
    this.tone(out, 'sawtooth', base * 1.45, base * 0.72, duration, kind === 'brute' ? 0.17 : 0.1);
    this.tone(out, 'square', base * 0.82, base * 0.5, duration * 0.8, 0.035);
    this.burst(out, duration * 0.8, kind === 'brute' ? 0.1 : 0.065, 'bandpass', kind === 'spitter' ? 480 : 290, 1.5, 0, 0.05);
  }

  zombieAttack(spatial?: Spatial): void {
    const out = this.out(spatial, 1);
    if (!out) return;
    this.tone(out, 'sawtooth', 210, 105, 0.22, 0.12);
    this.burst(out, 0.16, 0.1, 'bandpass', 520, 1.2, 0, 0.01);
  }

  zombieThrow(spatial?: Spatial): void {
    const out = this.out(spatial, 1);
    if (!out) return;
    this.tone(out, 'triangle', 190, 430, 0.36, 0.1);
    this.burst(out, 0.34, 0.1, 'bandpass', 760, 0.8, 0.1, 0.08);
  }

  grenadeBounce(spatial?: Spatial): void {
    const out = this.out(spatial, 0.85);
    if (!out) return;
    this.tone(out, 'triangle', 680, 420, 0.065, 0.075);
    this.burst(out, 0.05, 0.06, 'bandpass', 1550, 2.2, 0, 0.005);
  }

  gooSplat(spatial?: Spatial): void {
    const out = this.out(spatial, 1);
    if (!out) return;
    this.burst(out, 0.3, 0.17, 'lowpass', 320, 0.5, 0, 0.005);
    this.burst(out, 0.22, 0.1, 'bandpass', 720, 0.8, 0.02, 0.01);
    this.tone(out, 'sine', 180, 62, 0.24, 0.09);
  }

  zombieDeath(spatial?: Spatial): void {
    const out = this.out(spatial, 1);
    if (!out) return;
    this.tone(out, 'sawtooth', 155, 42, 0.62, 0.1);
    this.burst(out, 0.5, 0.09, 'bandpass', 330, 1.1, 0.04, 0.02);
  }

  bossSlam(spatial?: Spatial): void {
    const out = this.out(spatial, 1);
    if (!out) return;
    this.tone(out, 'sine', 74, 26, 0.5, 0.22);
    this.burst(out, 0.4, 0.2, 'lowpass', 190, 0.5, 0.1, 0.02);
    this.burst(out, 0.2, 0.09, 'bandpass', 900, 0.8, 0.14, 0.01);
  }

  bossDoorBreak(spatial?: Spatial): void {
    const out = this.out(spatial, 1);
    if (!out) return;
    this.tone(out, 'sine', 64, 28, 0.6, 0.24);
    this.burst(out, 0.5, 0.25, 'lowpass', 260, 0.4, 0, 0.01);
    this.burst(out, 0.36, 0.16, 'highpass', 1300, 0.6, 0.06, 0.01);
    this.burst(out, 0.3, 0.1, 'bandpass', 640, 1.0, 0.18, 0.01);
  }

  waveStart(): void {
    const out = this.out();
    if (!out) return;
    this.tone(out, 'sawtooth', 92, 68, 0.9, 0.16);
    this.tone(out, 'triangle', 138, 104, 0.9, 0.1, 0.06);
    this.burst(out, 0.6, 0.07, 'lowpass', 260, 0.5, 0.02, 0.08);
  }

  waveClear(): void {
    const out = this.out();
    if (!out) return;
    this.tone(out, 'triangle', 300, 420, 0.35, 0.1);
    this.tone(out, 'triangle', 430, 620, 0.5, 0.09, 0.18);
    this.burst(out, 0.5, 0.04, 'highpass', 2800, 0.5, 0.15, 0.2);
  }
}
