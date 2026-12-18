import * as THREE from 'three';
import type { GameSettings, SkillId, SoundSurface, WeaponId } from './types';
import type { ZombieKind } from './zombieData';
import type { FallenKind } from './destiny/fallenData';
import { WEAPONS } from './config';

interface Spatial {
  x: number;
  y: number;
  z: number;
}

type AudioCategory = 'sfx' | 'ui' | 'ambient';
type SynthCtx = BaseAudioContext;
type SoundSpec = { duration: number; build: (ctx: SynthCtx, out: AudioNode, noise: AudioBuffer) => void };

const MAX_2D_VOICES = 32;
const MAX_POSITIONAL_VOICES = 24;
const MAX_AUDIBLE_DISTANCE = 65;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function makeNoise(ctx: SynthCtx, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * Math.max(0.05, seconds)));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function tone(
  ctx: SynthCtx,
  out: AudioNode,
  type: OscillatorType,
  f0: number,
  f1: number,
  duration: number,
  level: number,
  delay = 0,
): void {
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, f0), t0);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + duration);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(level, t0 + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(g);
  g.connect(out);
  osc.start(t0);
  osc.stop(t0 + duration + 0.03);
}

function burst(
  ctx: SynthCtx,
  out: AudioNode,
  noise: AudioBuffer,
  duration: number,
  level: number,
  filter: BiquadFilterType,
  frequency: number,
  q = 0.8,
  delay = 0,
  attack = 0.003,
  frequencyEnd?: number,
): void {
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter;
  biquad.frequency.setValueAtTime(Math.max(30, frequency), t0);
  if (frequencyEnd !== undefined) {
    biquad.frequency.exponentialRampToValueAtTime(Math.max(30, frequencyEnd), t0 + duration);
  }
  biquad.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(level, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(biquad);
  biquad.connect(g);
  g.connect(out);
  src.start(t0, 0, duration + 0.03);
  src.stop(t0 + duration + 0.04);
}

// ---------------------------------------------------------------------------
// Procedural sound bank (rendered to AudioBuffers and played via THREE.Audio)
// ---------------------------------------------------------------------------

const SOUND_SPECS: Record<string, SoundSpec> = {
  // --- UI ---------------------------------------------------------------
  ui_click: {
    duration: 0.07,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 880, 620, 0.045, 0.15);
      burst(c, o, n, 0.018, 0.06, 'highpass', 3600);
    },
  },
  ui_toggle: {
    duration: 0.12,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 760, 560, 0.04, 0.12);
      tone(c, o, 'triangle', 1040, 760, 0.045, 0.12, 0.045);
      burst(c, o, n, 0.02, 0.05, 'highpass', 3200);
    },
  },
  ui_tab: {
    duration: 0.09,
    build: (c, o, n) => {
      tone(c, o, 'sine', 640, 900, 0.055, 0.12);
      burst(c, o, n, 0.02, 0.05, 'highpass', 2800);
    },
  },
  ui_slider: {
    duration: 0.045,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 1250, 1050, 0.024, 0.065);
      burst(c, o, n, 0.014, 0.045, 'highpass', 4200);
    },
  },
  ui_back: {
    duration: 0.11,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 620, 360, 0.085, 0.14);
      burst(c, o, n, 0.03, 0.055, 'bandpass', 700);
    },
  },
  ui_open: {
    duration: 0.15,
    build: (c, o, n) => {
      burst(c, o, n, 0.11, 0.09, 'bandpass', 700, 0.9, 0, 0.004, 1800);
      tone(c, o, 'sine', 520, 860, 0.1, 0.065);
    },
  },
  ui_close: {
    duration: 0.15,
    build: (c, o, n) => {
      burst(c, o, n, 0.11, 0.09, 'bandpass', 1600, 0.9, 0, 0.004, 600);
      tone(c, o, 'sine', 820, 420, 0.1, 0.065);
    },
  },
  ui_confirm: {
    duration: 0.3,
    build: (c, o) => {
      tone(c, o, 'triangle', 660, 660, 0.08, 0.11);
      tone(c, o, 'triangle', 880, 880, 0.1, 0.11, 0.07);
      tone(c, o, 'sine', 1320, 1320, 0.16, 0.09, 0.13);
    },
  },
  ui_error: {
    duration: 0.24,
    build: (c, o, n) => {
      tone(c, o, 'sawtooth', 200, 150, 0.16, 0.13);
      burst(c, o, n, 0.12, 0.07, 'bandpass', 320);
    },
  },
  ui_buy: {
    duration: 0.28,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 1320, 1320, 0.06, 0.11);
      tone(c, o, 'triangle', 1760, 1760, 0.12, 0.11, 0.07);
      burst(c, o, n, 0.02, 0.05, 'highpass', 4000);
    },
  },
  ui_select: {
    duration: 0.08,
    build: (c, o, n) => {
      tone(c, o, 'sine', 540, 720, 0.045, 0.105);
      burst(c, o, n, 0.025, 0.05, 'bandpass', 1400);
    },
  },
  ui_start: {
    duration: 0.42,
    build: (c, o) => {
      tone(c, o, 'triangle', 440, 440, 0.16, 0.085);
      tone(c, o, 'triangle', 660, 660, 0.18, 0.085, 0.16);
      tone(c, o, 'triangle', 880, 880, 0.36, 0.095, 0.33);
    },
  },
  ui_pause: {
    duration: 0.13,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 540, 300, 0.1, 0.13);
      burst(c, o, n, 0.06, 0.07, 'lowpass', 400);
    },
  },

  // --- Weapons ----------------------------------------------------------
  weapon_pistol: {
    duration: 0.24,
    build: (c, o, n) => {
      burst(c, o, n, 0.12, 0.44, 'highpass', 1400, 0.65);
      burst(c, o, n, 0.07, 0.22, 'bandpass', 3200, 0.7);
      tone(c, o, 'triangle', 190, 68, 0.13, 0.3);
      tone(c, o, 'sine', 420, 140, 0.06, 0.1);
    },
  },
  weapon_smg: {
    duration: 0.17,
    build: (c, o, n) => {
      burst(c, o, n, 0.075, 0.34, 'highpass', 1050, 0.7);
      burst(c, o, n, 0.06, 0.2, 'bandpass', 2400, 0.9);
      tone(c, o, 'triangle', 230, 92, 0.075, 0.22);
      tone(c, o, 'square', 900, 500, 0.02, 0.05);
    },
  },
  weapon_autoRifle: {
    duration: 0.2,
    build: (c, o, n) => {
      burst(c, o, n, 0.09, 0.38, 'highpass', 900, 0.65);
      burst(c, o, n, 0.07, 0.22, 'bandpass', 1900, 0.8);
      tone(c, o, 'triangle', 165, 74, 0.09, 0.28);
      tone(c, o, 'square', 720, 380, 0.025, 0.05);
    },
  },
  weapon_shotgun: {
    duration: 0.48,
    build: (c, o, n) => {
      burst(c, o, n, 0.32, 0.78, 'lowpass', 620, 0.4);
      burst(c, o, n, 0.22, 0.5, 'bandpass', 1500, 0.7);
      burst(c, o, n, 0.12, 0.24, 'highpass', 3000, 0.9);
      tone(c, o, 'sine', 120, 45, 0.28, 0.46);
      burst(c, o, n, 0.18, 0.2, 'lowpass', 420, 0.4, 0.035);
    },
  },
  weapon_lmg: {
    duration: 0.28,
    build: (c, o, n) => {
      burst(c, o, n, 0.085, 0.34, 'highpass', 1000, 0.7);
      burst(c, o, n, 0.07, 0.22, 'bandpass', 1900, 0.9);
      burst(c, o, n, 0.14, 0.24, 'lowpass', 480, 0.5);
      tone(c, o, 'triangle', 160, 70, 0.11, 0.26);
    },
  },
  weapon_sniper: {
    duration: 0.95,
    build: (c, o, n) => {
      burst(c, o, n, 0.2, 0.68, 'highpass', 3000, 0.8);
      burst(c, o, n, 0.16, 0.48, 'bandpass', 1700, 0.5);
      burst(c, o, n, 0.55, 0.82, 'lowpass', 760, 0.35);
      tone(c, o, 'sine', 120, 38, 0.5, 0.52);
      tone(c, o, 'sine', 900, 200, 0.06, 0.1);
      burst(c, o, n, 0.4, 0.22, 'lowpass', 900, 0.4, 0.13);
    },
  },
  empty: {
    duration: 0.09,
    build: (c, o, n) => {
      tone(c, o, 'square', 900, 420, 0.035, 0.09);
      burst(c, o, n, 0.025, 0.13, 'highpass', 3600);
    },
  },
  reload_mag: {
    duration: 0.82,
    build: (c, o, n) => {
      burst(c, o, n, 0.08, 0.14, 'bandpass', 900, 0.8, 0.02);
      burst(c, o, n, 0.04, 0.12, 'highpass', 2600, 0.8, 0.12);
      burst(c, o, n, 0.06, 0.16, 'bandpass', 1200, 0.8, 0.26);
      burst(c, o, n, 0.05, 0.18, 'highpass', 3000, 0.8, 0.42);
      tone(c, o, 'triangle', 200, 120, 0.06, 0.1, 0.42);
      burst(c, o, n, 0.08, 0.14, 'bandpass', 800, 0.8, 0.58);
      tone(c, o, 'triangle', 260, 160, 0.05, 0.08, 0.58);
    },
  },
  reload_shotgun: {
    duration: 0.36,
    build: (c, o, n) => {
      burst(c, o, n, 0.05, 0.12, 'bandpass', 1400, 0.8);
      tone(c, o, 'triangle', 320, 200, 0.05, 0.1, 0.02);
      burst(c, o, n, 0.04, 0.12, 'highpass', 2600, 0.8, 0.16);
      tone(c, o, 'triangle', 200, 120, 0.04, 0.08, 0.16);
    },
  },
  reload_done: {
    duration: 0.17,
    build: (c, o, n) => {
      burst(c, o, n, 0.05, 0.18, 'highpass', 2600, 0.8);
      tone(c, o, 'triangle', 240, 140, 0.06, 0.11);
    },
  },
  switch_weapon: {
    duration: 0.22,
    build: (c, o, n) => {
      burst(c, o, n, 0.09, 0.12, 'bandpass', 500, 0.7);
      burst(c, o, n, 0.04, 0.1, 'highpass', 2400, 0.8, 0.08);
      tone(c, o, 'triangle', 210, 130, 0.06, 0.08, 0.08);
    },
  },
  weapon_ready: {
    duration: 0.13,
    build: (c, o, n) => {
      tone(c, o, 'sine', 900, 1200, 0.07, 0.08);
      burst(c, o, n, 0.025, 0.05, 'highpass', 3000);
    },
  },

  // --- Hit / player feedback -------------------------------------------
  hitmarker_hit: {
    duration: 0.09,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 1050, 900, 0.055, 0.14);
      burst(c, o, n, 0.018, 0.1, 'highpass', 4200);
    },
  },
  hitmarker_headshot: {
    duration: 0.11,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 1550, 1350, 0.05, 0.13);
      tone(c, o, 'sine', 2300, 1900, 0.05, 0.08, 0.02);
      burst(c, o, n, 0.02, 0.1, 'highpass', 4500);
    },
  },
  hitmarker_kill: {
    duration: 0.3,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 1080, 920, 0.06, 0.14);
      tone(c, o, 'triangle', 780, 620, 0.08, 0.14, 0.045);
      tone(c, o, 'sine', 1560, 1250, 0.14, 0.08, 0.045);
      burst(c, o, n, 0.02, 0.1, 'highpass', 4200);
    },
  },
  hit_immune: {
    duration: 0.16,
    build: (c, o, n) => {
      burst(c, o, n, 0.1, 0.17, 'lowpass', 500);
      tone(c, o, 'sine', 320, 240, 0.08, 0.075);
      burst(c, o, n, 0.02, 0.06, 'highpass', 2800);
    },
  },
  hit_shield: {
    duration: 0.11,
    build: (c, o, n) => {
      tone(c, o, 'sine', 1800, 1500, 0.06, 0.075);
      burst(c, o, n, 0.04, 0.075, 'highpass', 3500);
    },
  },
  shield_break: {
    duration: 0.42,
    build: (c, o, n) => {
      burst(c, o, n, 0.22, 0.4, 'highpass', 2600, 0.85);
      burst(c, o, n, 0.14, 0.25, 'bandpass', 1300, 1.1);
      tone(c, o, 'triangle', 1040, 220, 0.28, 0.26);
      tone(c, o, 'sine', 1620, 340, 0.2, 0.13, 0.012);
    },
  },
  player_hit: {
    duration: 0.24,
    build: (c, o, n) => {
      burst(c, o, n, 0.11, 0.33, 'lowpass', 420, 0.5);
      tone(c, o, 'sine', 120, 70, 0.2, 0.4);
    },
  },
  player_hit_lethal: {
    duration: 0.68,
    build: (c, o, n) => {
      burst(c, o, n, 0.11, 0.35, 'lowpass', 420, 0.5);
      tone(c, o, 'sine', 120, 40, 0.45, 0.4);
      burst(c, o, n, 0.5, 0.23, 'lowpass', 280, 0.4, 0.05);
    },
  },
  heal: {
    duration: 0.42,
    build: (c, o) => {
      tone(c, o, 'sine', 660, 990, 0.18, 0.11);
      tone(c, o, 'sine', 880, 1320, 0.22, 0.11, 0.12);
    },
  },
  skill_ammo: {
    duration: 0.42,
    build: (c, o, n) => {
      burst(c, o, n, 0.08, 0.14, 'bandpass', 900, 0.8);
      tone(c, o, 'triangle', 480, 720, 0.18, 0.1, 0.08);
      burst(c, o, n, 0.05, 0.12, 'highpass', 2800, 0.8, 0.18);
    },
  },
  skill_mark: {
    duration: 0.44,
    build: (c, o) => {
      tone(c, o, 'sine', 1200, 900, 0.22, 0.13);
      tone(c, o, 'sine', 950, 750, 0.18, 0.08, 0.14);
    },
  },

  // --- Explosives / world ------------------------------------------------
  explosion: {
    duration: 0.88,
    build: (c, o, n) => {
      burst(c, o, n, 0.5, 0.82, 'lowpass', 700, 0.4);
      burst(c, o, n, 0.3, 0.48, 'bandpass', 1400, 0.6);
      burst(c, o, n, 0.18, 0.24, 'highpass', 3000, 0.8);
      tone(c, o, 'sine', 90, 34, 0.6, 0.52);
      burst(c, o, n, 0.05, 0.12, 'bandpass', 2500, 0.9, 0.25);
      burst(c, o, n, 0.06, 0.1, 'bandpass', 2100, 0.9, 0.36);
    },
  },
  flashbang: {
    duration: 0.45,
    build: (c, o, n) => {
      burst(c, o, n, 0.1, 0.62, 'highpass', 3800, 0.9);
      burst(c, o, n, 0.08, 0.42, 'bandpass', 2600, 0.8);
      tone(c, o, 'sine', 240, 80, 0.25, 0.24);
      burst(c, o, n, 0.3, 0.24, 'lowpass', 600, 0.4, 0.02);
    },
  },
  tinnitus: {
    duration: 2.0,
    build: (c, o) => {
      // Constant-level partials with integer cycle counts over 2s for a seamless loop.
      const ring = (freq: number, level: number) => {
        const osc = c.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const g = c.createGain();
        g.gain.value = level;
        osc.connect(g);
        g.connect(o);
        osc.start(0);
        osc.stop(2.0);
      };
      ring(1800, 0.16);
      ring(1860, 0.1);
      ring(900, 0.04);
    },
  },
  grenade_bounce: {
    duration: 0.15,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 520, 300, 0.07, 0.11);
      burst(c, o, n, 0.04, 0.09, 'bandpass', 1800, 0.9);
    },
  },
  impact_ice: {
    duration: 0.16,
    build: (c, o, n) => {
      burst(c, o, n, 0.08, 0.27, 'highpass', 2600, 0.9);
      tone(c, o, 'sine', 1300, 700, 0.05, 0.075);
    },
  },
  impact_wood: {
    duration: 0.16,
    build: (c, o, n) => {
      burst(c, o, n, 0.09, 0.28, 'bandpass', 420, 0.8);
      tone(c, o, 'sine', 180, 100, 0.05, 0.09);
    },
  },
  impact_snow: {
    duration: 0.18,
    build: (c, o, n) => {
      burst(c, o, n, 0.12, 0.28, 'lowpass', 900, 0.6);
      burst(c, o, n, 0.06, 0.1, 'bandpass', 1500, 0.8);
    },
  },
  impact_stone: {
    duration: 0.16,
    build: (c, o, n) => {
      burst(c, o, n, 0.08, 0.25, 'bandpass', 1100, 0.8);
      burst(c, o, n, 0.05, 0.11, 'lowpass', 500, 0.5);
    },
  },
  whiz: {
    duration: 0.17,
    build: (c, o, n) => {
      burst(c, o, n, 0.11, 0.17, 'bandpass', 1900, 1.2, 0, 0.004, 900);
      tone(c, o, 'sine', 1200, 600, 0.08, 0.055);
    },
  },

  // --- Jump / land -------------------------------------------------------
  jump: {
    duration: 0.2,
    build: (c, o, n) => {
      burst(c, o, n, 0.12, 0.11, 'bandpass', 600, 0.8, 0, 0.005, 1400);
      tone(c, o, 'triangle', 180, 120, 0.08, 0.07);
    },
  },
  land: {
    duration: 0.22,
    build: (c, o, n) => {
      burst(c, o, n, 0.16, 0.36, 'lowpass', 380, 0.5);
      tone(c, o, 'sine', 110, 55, 0.14, 0.22);
      burst(c, o, n, 0.05, 0.1, 'bandpass', 900, 0.8);
    },
  },

  // --- Zombies -----------------------------------------------------------
  growl_walker: {
    duration: 0.68,
    build: (c, o, n) => {
      burst(c, o, n, 0.5, 0.2, 'lowpass', 340, 0.6);
      tone(c, o, 'sawtooth', 95, 70, 0.5, 0.09);
    },
  },
  growl_runner: {
    duration: 0.48,
    build: (c, o, n) => {
      burst(c, o, n, 0.3, 0.15, 'bandpass', 700, 0.8);
      tone(c, o, 'sawtooth', 150, 110, 0.3, 0.07);
    },
  },
  growl_spitter: {
    duration: 0.58,
    build: (c, o, n) => {
      burst(c, o, n, 0.3, 0.13, 'bandpass', 1100, 0.9);
      tone(c, o, 'square', 180, 130, 0.28, 0.055);
      burst(c, o, n, 0.12, 0.1, 'bandpass', 1500, 0.8, 0.18);
    },
  },
  growl_brute: {
    duration: 0.88,
    build: (c, o, n) => {
      burst(c, o, n, 0.7, 0.3, 'lowpass', 260, 0.5);
      tone(c, o, 'sawtooth', 60, 40, 0.7, 0.14);
      burst(c, o, n, 0.4, 0.12, 'lowpass', 500, 0.5, 0.15);
    },
  },
  zombie_attack: {
    duration: 0.32,
    build: (c, o, n) => {
      burst(c, o, n, 0.18, 0.18, 'bandpass', 900, 0.9, 0, 0.004, 1600);
      tone(c, o, 'sawtooth', 160, 90, 0.18, 0.08);
    },
  },
  zombie_throw: {
    duration: 0.32,
    build: (c, o, n) => {
      burst(c, o, n, 0.22, 0.14, 'bandpass', 500, 0.7, 0, 0.004, 1400);
      tone(c, o, 'triangle', 140, 220, 0.18, 0.07);
    },
  },
  goo_splat: {
    duration: 0.3,
    build: (c, o, n) => {
      burst(c, o, n, 0.16, 0.25, 'lowpass', 1100, 0.6);
      burst(c, o, n, 0.1, 0.14, 'bandpass', 500, 0.8);
      tone(c, o, 'sine', 120, 70, 0.1, 0.1);
    },
  },
  zombie_death: {
    duration: 0.58,
    build: (c, o, n) => {
      burst(c, o, n, 0.45, 0.2, 'lowpass', 500, 0.6);
      tone(c, o, 'sawtooth', 180, 60, 0.45, 0.1);
    },
  },
  boss_slam: {
    duration: 0.8,
    build: (c, o, n) => {
      burst(c, o, n, 0.55, 0.78, 'lowpass', 240, 0.4);
      tone(c, o, 'sine', 70, 30, 0.5, 0.5);
      burst(c, o, n, 0.15, 0.18, 'bandpass', 900, 0.8);
    },
  },
  boss_door_break: {
    duration: 0.68,
    build: (c, o, n) => {
      burst(c, o, n, 0.18, 0.36, 'bandpass', 500, 0.8);
      burst(c, o, n, 0.4, 0.42, 'lowpass', 300, 0.4);
      tone(c, o, 'square', 120, 60, 0.25, 0.12);
    },
  },

  // --- Fallen / House of Devils enemy sounds ------------------------------
  fallen_voice: {
    duration: 0.42,
    build: (c, o, n) => {
      tone(c, o, 'sawtooth', 150, 105, 0.28, 0.08);
      tone(c, o, 'triangle', 92, 72, 0.34, 0.09, 0.04);
      burst(c, o, n, 0.22, 0.08, 'bandpass', 720, 0.9, 0.02, 0.05, 520);
    },
  },
  shank_hum: {
    duration: 0.6,
    build: (c, o, n) => {
      tone(c, o, 'sawtooth', 172, 164, 0.5, 0.045);
      tone(c, o, 'sine', 344, 330, 0.5, 0.035, 0.04);
      burst(c, o, n, 0.45, 0.035, 'bandpass', 1500, 1.2);
    },
  },
  servitor_hum: {
    duration: 0.9,
    build: (c, o, n) => {
      tone(c, o, 'sine', 58, 52, 0.8, 0.13);
      tone(c, o, 'triangle', 116, 104, 0.7, 0.06, 0.08);
      tone(c, o, 'sine', 174, 160, 0.55, 0.035, 0.16);
      burst(c, o, n, 0.65, 0.05, 'lowpass', 260, 0.7);
    },
  },
  fallen_attack: {
    duration: 0.28,
    build: (c, o, n) => {
      burst(c, o, n, 0.14, 0.17, 'bandpass', 1300, 0.8, 0, 0.004, 2200);
      tone(c, o, 'sawtooth', 250, 120, 0.12, 0.07);
    },
  },
  fallen_aim: {
    duration: 0.35,
    build: (c, o, n) => {
      tone(c, o, 'sine', 980, 1560, 0.26, 0.055);
      tone(c, o, 'triangle', 1620, 1880, 0.18, 0.03, 0.06);
      burst(c, o, n, 0.2, 0.025, 'highpass', 3500, 0.7);
    },
  },
  arc_rifle: {
    duration: 0.28,
    build: (c, o, n) => {
      tone(c, o, 'sawtooth', 1800, 360, 0.16, 0.13);
      tone(c, o, 'square', 900, 240, 0.1, 0.055, 0.015);
      burst(c, o, n, 0.16, 0.15, 'highpass', 2800, 0.8);
    },
  },
  shank_shot: {
    duration: 0.17,
    build: (c, o, n) => {
      tone(c, o, 'square', 700, 1100, 0.07, 0.06);
      burst(c, o, n, 0.1, 0.12, 'highpass', 3000, 0.8);
    },
  },
  fallen_death: {
    duration: 0.62,
    build: (c, o, n) => {
      burst(c, o, n, 0.42, 0.18, 'bandpass', 850, 0.7, 0, 0.01, 380);
      tone(c, o, 'sawtooth', 190, 65, 0.42, 0.08);
      burst(c, o, n, 0.28, 0.08, 'highpass', 3600, 0.8, 0.08);
    },
  },
  shank_explode: {
    duration: 0.56,
    build: (c, o, n) => {
      burst(c, o, n, 0.36, 0.42, 'lowpass', 620, 0.5);
      tone(c, o, 'square', 140, 42, 0.3, 0.14);
      burst(c, o, n, 0.18, 0.16, 'highpass', 2400, 0.8, 0.04);
    },
  },
  servitor_death: {
    duration: 1.35,
    build: (c, o, n) => {
      tone(c, o, 'sine', 80, 26, 1.1, 0.24);
      tone(c, o, 'sawtooth', 240, 48, 0.9, 0.11, 0.04);
      burst(c, o, n, 0.7, 0.34, 'lowpass', 420, 0.5, 0.08);
      burst(c, o, n, 0.65, 0.2, 'highpass', 2200, 0.7, 0.25);
    },
  },
  captain_blink: {
    duration: 0.34,
    build: (c, o, n) => {
      tone(c, o, 'sine', 520, 1700, 0.16, 0.1);
      burst(c, o, n, 0.22, 0.18, 'highpass', 2600, 0.8, 0.04);
      tone(c, o, 'sawtooth', 1500, 420, 0.14, 0.06, 0.1);
    },
  },
  captain_shrapnel: {
    duration: 0.5,
    build: (c, o, n) => {
      burst(c, o, n, 0.3, 0.5, 'lowpass', 800, 0.5);
      tone(c, o, 'square', 180, 52, 0.26, 0.16);
      burst(c, o, n, 0.22, 0.18, 'bandpass', 2200, 0.7, 0.04);
    },
  },
  captain_shield_break: {
    duration: 0.6,
    build: (c, o, n) => {
      tone(c, o, 'sawtooth', 2100, 260, 0.36, 0.14);
      tone(c, o, 'sine', 880, 180, 0.3, 0.08);
      burst(c, o, n, 0.38, 0.28, 'highpass', 3000, 0.8, 0.02);
    },
  },
  servitor_spawn: {
    duration: 1.1,
    build: (c, o, n) => {
      tone(c, o, 'sine', 44, 74, 0.9, 0.16);
      tone(c, o, 'triangle', 132, 166, 0.7, 0.07, 0.12);
      burst(c, o, n, 0.8, 0.12, 'lowpass', 380, 0.6);
    },
  },
  servitor_enrage: {
    duration: 0.9,
    build: (c, o, n) => {
      tone(c, o, 'sawtooth', 92, 260, 0.6, 0.14);
      tone(c, o, 'sine', 180, 420, 0.55, 0.08, 0.1);
      burst(c, o, n, 0.55, 0.16, 'bandpass', 1200, 0.7, 0.1, 0.02, 2600);
    },
  },
  servitor_summon: {
    duration: 0.9,
    build: (c, o, n) => {
      tone(c, o, 'sine', 68, 56, 0.8, 0.16);
      tone(c, o, 'triangle', 204, 142, 0.5, 0.07, 0.12);
      burst(c, o, n, 0.6, 0.12, 'bandpass', 700, 0.8, 0.08);
    },
  },
  servitor_charge: {
    duration: 1.15,
    build: (c, o, n) => {
      tone(c, o, 'sawtooth', 110, 760, 0.95, 0.17);
      tone(c, o, 'sine', 220, 1500, 0.95, 0.09, 0.05);
      burst(c, o, n, 0.9, 0.09, 'bandpass', 1800, 0.8, 0.04, 0.3, 4200);
    },
  },
  sepiks_orb: {
    duration: 0.42,
    build: (c, o, n) => {
      tone(c, o, 'sine', 420, 160, 0.3, 0.15);
      tone(c, o, 'triangle', 840, 240, 0.22, 0.06, 0.03);
      burst(c, o, n, 0.24, 0.14, 'bandpass', 900, 0.7);
    },
  },
  sepiks_beam: {
    duration: 0.65,
    build: (c, o, n) => {
      tone(c, o, 'sawtooth', 260, 80, 0.5, 0.18);
      tone(c, o, 'sine', 1300, 320, 0.45, 0.09, 0.02);
      burst(c, o, n, 0.5, 0.26, 'bandpass', 1600, 0.6, 0, 0.01, 500);
    },
  },
  sepiks_teleport: {
    duration: 0.5,
    build: (c, o, n) => {
      tone(c, o, 'sine', 700, 180, 0.28, 0.1);
      tone(c, o, 'triangle', 180, 760, 0.22, 0.07, 0.08);
      burst(c, o, n, 0.3, 0.16, 'bandpass', 1600, 0.8, 0.02);
    },
  },
  wave_start: {
    duration: 0.9,
    build: (c, o, n) => {
      tone(c, o, 'triangle', 196, 196, 0.6, 0.085);
      tone(c, o, 'triangle', 294, 294, 0.7, 0.075, 0.12);
      tone(c, o, 'sine', 440, 440, 0.7, 0.05, 0.2);
      burst(c, o, n, 0.4, 0.045, 'bandpass', 600, 0.7);
    },
  },
  wave_clear: {
    duration: 0.9,
    build: (c, o) => {
      tone(c, o, 'sine', 523, 523, 0.3, 0.08);
      tone(c, o, 'sine', 659, 659, 0.3, 0.08, 0.1);
      tone(c, o, 'sine', 784, 784, 0.35, 0.08, 0.2);
      tone(c, o, 'sine', 1046, 1046, 0.45, 0.08, 0.3);
    },
  },

  // --- Match flow --------------------------------------------------------
  match_start: {
    duration: 0.75,
    build: (c, o) => {
      tone(c, o, 'triangle', 440, 440, 0.16, 0.08);
      tone(c, o, 'triangle', 660, 660, 0.18, 0.08, 0.16);
      tone(c, o, 'triangle', 880, 880, 0.36, 0.09, 0.33);
    },
  },
  countdown_beep: {
    duration: 0.15,
    build: (c, o, n) => {
      tone(c, o, 'square', 660, 660, 0.09, 0.09);
      burst(c, o, n, 0.02, 0.05, 'highpass', 2000);
    },
  },
  countdown_final: {
    duration: 0.34,
    build: (c, o) => {
      tone(c, o, 'square', 880, 880, 0.2, 0.11);
      tone(c, o, 'triangle', 1320, 1320, 0.3, 0.09, 0.02);
    },
  },
  match_end_win: {
    duration: 0.9,
    build: (c, o) => {
      tone(c, o, 'triangle', 523, 523, 0.25, 0.09);
      tone(c, o, 'triangle', 659, 659, 0.25, 0.09, 0.12);
      tone(c, o, 'triangle', 784, 784, 0.3, 0.09, 0.24);
      tone(c, o, 'sine', 1046, 1046, 0.5, 0.1, 0.36);
    },
  },
  match_end_lose: {
    duration: 0.9,
    build: (c, o) => {
      tone(c, o, 'triangle', 440, 440, 0.25, 0.09);
      tone(c, o, 'triangle', 330, 330, 0.3, 0.09, 0.15);
      tone(c, o, 'sine', 220, 220, 0.5, 0.1, 0.3);
    },
  },

  // --- Ambience ----------------------------------------------------------
  wind_loop: {
    duration: 3.0,
    build: (c, o, n) => {
      const src = c.createBufferSource();
      src.buffer = n;
      src.loop = true;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 380;
      lp.Q.value = 0.3;
      const g = c.createGain();
      g.gain.value = 0.08;
      src.connect(lp);
      lp.connect(g);
      g.connect(o);
      src.start(0);
    },
  },
};

// Two slight variations per surface for footsteps.
for (const surface of ['ice', 'snow', 'wood', 'stone'] as const) {
  for (let variant = 0; variant < 2; variant++) {
    const pitch = variant === 0 ? 1 : 0.88 + Math.random() * 0.18;
    SOUND_SPECS[`step_${surface}_${variant}`] = {
      duration: 0.17,
      build: (c, o, n) => {
        if (surface === 'ice') {
          burst(c, o, n, 0.07, 0.16, 'highpass', 1800 * pitch, 0.9);
          burst(c, o, n, 0.05, 0.1, 'bandpass', 3200 * pitch, 0.8);
          tone(c, o, 'sine', 220 * pitch, 140 * pitch, 0.03, 0.055);
        } else if (surface === 'snow') {
          burst(c, o, n, 0.11, 0.2, 'lowpass', 900 * pitch, 0.6);
          burst(c, o, n, 0.07, 0.09, 'bandpass', 1500 * pitch, 0.8);
        } else if (surface === 'wood') {
          burst(c, o, n, 0.09, 0.22, 'bandpass', 320 * pitch, 0.8);
          tone(c, o, 'triangle', 150 * pitch, 90 * pitch, 0.06, 0.09);
        } else {
          burst(c, o, n, 0.07, 0.18, 'bandpass', 800 * pitch, 0.8);
          burst(c, o, n, 0.05, 0.11, 'lowpass', 500 * pitch, 0.5);
          burst(c, o, n, 0.02, 0.07, 'highpass', 2600 * pitch, 0.8);
        }
      },
    };
  }
}

const UI_PREWARM = [
  'ui_click',
  'ui_toggle',
  'ui_tab',
  'ui_slider',
  'ui_back',
  'ui_open',
  'ui_close',
  'ui_confirm',
  'ui_error',
  'ui_buy',
  'ui_select',
  'ui_start',
  'ui_pause',
];
const PREWARM_ORDER = [
  ...UI_PREWARM,
  'weapon_pistol',
  'weapon_smg',
  'weapon_shotgun',
  'weapon_lmg',
  'weapon_sniper',
  'empty',
  'reload_mag',
  'reload_shotgun',
  'reload_done',
  'switch_weapon',
  'weapon_ready',
  'hitmarker_hit',
  'hitmarker_headshot',
  'hitmarker_kill',
  'hit_immune',
  'hit_shield',
  'shield_break',
  'player_hit',
  'player_hit_lethal',
  ...Object.keys(SOUND_SPECS).filter((name) => !UI_PREWARM.includes(name)),
];

interface Voice3D {
  anchor: THREE.Object3D;
  audio: THREE.PositionalAudio;
}

export class AudioManager {
  private listener: THREE.AudioListener | null = null;
  private unlocked = false;
  private buffers = new Map<string, AudioBuffer>();
  private renderQueue: string[] = [];
  private queued = new Set<string>();
  private rendering = false;
  private sampleRate = 44100;
  private prewarmStarted = false;

  private voices2d: THREE.Audio[] = [];
  private voices3d: Voice3D[] = [];
  private readonly audioRoot = new THREE.Group();
  private activeScene: THREE.Scene | null = null;
  private activeCamera: THREE.Camera | null = null;

  private masterVolume = 0.7;
  private sfxVolume = 0.9;
  private uiVolume = 0.8;
  private ambientVolume = 0.7;
  private spatialMode: 'hrtf' | 'equalpower' = 'hrtf';

  private windVoice: THREE.Audio | null = null;
  private tinnitusVoice: THREE.Audio | null = null;
  private flashFilter: BiquadFilterNode | null = null;
  private flashEndAt: number | null = null;
  private readonly tmpListenerPos = new THREE.Vector3();

  constructor() {
    // Render the sound bank with OfflineAudioContext at load time so the first click is not silent.
    if (typeof window !== 'undefined') {
      window.setTimeout(() => this.prewarm(), 0);
    }
  }

  // -------------------------------------------------------------------------
  // Setup / lifecycle
  // -------------------------------------------------------------------------

  /** Must be called from a user gesture to satisfy browser autoplay policies. */
  unlock(): void {
    if (typeof window === 'undefined') return;
    if (this.unlocked) {
      if (this.listener && this.listener.context.state === 'suspended') {
        void this.listener.context.resume().catch(() => {});
      }
      return;
    }
    try {
      this.listener = new THREE.AudioListener();
      const ctx = this.listener.context;
      this.sampleRate = ctx.sampleRate || 44100;
      this.listener.setMasterVolume(this.masterVolume);
      ctx.resume().catch(() => {});

      for (let i = 0; i < MAX_2D_VOICES; i++) {
        this.voices2d.push(new THREE.Audio(this.listener));
      }
      for (let i = 0; i < MAX_POSITIONAL_VOICES; i++) {
        const anchor = new THREE.Object3D();
        const voice = new THREE.PositionalAudio(this.listener);
        voice.setRefDistance(4);
        voice.setRolloffFactor(1.4);
        voice.setDistanceModel('inverse');
        voice.setMaxDistance(MAX_AUDIBLE_DISTANCE);
        voice.panner.panningModel = this.spatialMode === 'hrtf' ? 'HRTF' : 'equalpower';
        anchor.add(voice);
        this.audioRoot.add(anchor);
        this.voices3d.push({ anchor, audio: voice });
      }
      if (this.activeCamera) this.activeCamera.add(this.listener);
      if (this.activeScene) this.activeScene.add(this.audioRoot);
      this.unlocked = true;
      this.prewarm();
      this.startWind();
    } catch {
      this.listener = null;
      this.unlocked = false;
    }
  }

  attachGame(scene: THREE.Scene, camera: THREE.Camera): void {
    if (this.activeCamera && this.listener && this.listener.parent === this.activeCamera) {
      this.activeCamera.remove(this.listener);
    }
    this.activeScene = scene;
    this.activeCamera = camera;
    if (this.listener) {
      camera.add(this.listener);
      scene.add(this.audioRoot);
    }
  }

  attachScene(scene: THREE.Scene): void {
    if (this.activeScene === scene) return;
    this.activeScene = scene;
    if (this.listener) scene.add(this.audioRoot);
  }

  /** Releases the game's camera/scene attachment without destroying the shared UI audio context. */
  detachGame(): void {
    for (const voice of this.voices3d) {
      if (voice.audio.isPlaying) voice.audio.stop();
    }
    for (const voice of this.voices2d) {
      if (voice.isPlaying) voice.stop();
    }
    this.audioRoot.parent?.remove(this.audioRoot);
    if (this.activeCamera && this.listener && this.listener.parent === this.activeCamera) {
      this.activeCamera.remove(this.listener);
    }
    this.resetFlash();
    this.activeScene = null;
    this.activeCamera = null;
  }

  dispose(): void {
    this.detachGame();
    if (this.tinnitusVoice?.isPlaying) this.tinnitusVoice.stop();
    if (this.windVoice?.isPlaying) this.windVoice.stop();
    this.tinnitusVoice = null;
    this.windVoice = null;
    this.voices2d = [];
    this.voices3d = [];
    try {
      void this.listener?.context.close();
    } catch {
      // ignore
    }
    this.listener = null;
    this.unlocked = false;
    this.prewarmStarted = false;
    this.buffers.clear();
    this.renderQueue = [];
    this.queued.clear();
  }

  applySettings(settings: Pick<
    GameSettings,
    'volume' | 'sfxVolume' | 'uiVolume' | 'ambientVolume' | 'audioSpatial'
  >): void {
    this.masterVolume = clamp01(settings.volume);
    this.sfxVolume = clamp01(settings.sfxVolume);
    this.uiVolume = clamp01(settings.uiVolume);
    this.ambientVolume = clamp01(settings.ambientVolume);
    this.spatialMode = settings.audioSpatial === 'equalpower' ? 'equalpower' : 'hrtf';
    try {
      this.listener?.setMasterVolume(this.masterVolume);
      for (const voice of this.voices3d) {
        voice.audio.panner.panningModel = this.spatialMode === 'hrtf' ? 'HRTF' : 'equalpower';
      }
      if (this.windVoice) this.windVoice.setVolume(this.ambientVolume * 0.6);
    } catch {
      // ignore
    }
  }

  setVolume(volume: number): void {
    this.masterVolume = clamp01(volume);
    try {
      this.listener?.setMasterVolume(this.masterVolume);
    } catch {
      // ignore
    }
  }

  /** Advances timed audio-state effects (flashbang low-pass recovery / tinnitus cleanup). */
  update(_dt: number): void {
    const ctx = this.listener?.context;
    if (!ctx || !this.listener || this.flashEndAt === null) return;
    if (ctx.currentTime < this.flashEndAt) return;
    this.resetFlash();
  }

  private resetFlash(): void {
    this.flashEndAt = null;
    if (this.tinnitusVoice?.isPlaying) {
      try {
        this.tinnitusVoice.stop();
      } catch {
        // ignore
      }
    }
    if (this.flashFilter && this.listener) {
      try {
        this.listener.removeFilter();
      } catch {
        // ignore
      }
    }
    this.flashFilter = null;
  }

  private startWind(): void {
    if (!this.listener || this.windVoice) return;
    const buffer = this.buffers.get('wind_loop');
    if (!buffer) return;
    const voice = new THREE.Audio(this.listener);
    voice.setBuffer(buffer);
    voice.setLoop(true);
    voice.setVolume(this.ambientVolume * 0.6);
    try {
      voice.play();
      this.windVoice = voice;
    } catch {
      // ignore
    }
  }

  // -------------------------------------------------------------------------
  // Buffer synthesis / prewarm
  // -------------------------------------------------------------------------

  private prewarm(): void {
    if (this.prewarmStarted) return;
    this.prewarmStarted = true;
    for (const name of PREWARM_ORDER) this.queueBuffer(name);
  }

  private queueBuffer(name: string): void {
    if (this.buffers.has(name) || this.queued.has(name)) return;
    if (!SOUND_SPECS[name]) return;
    this.queued.add(name);
    this.renderQueue.push(name);
    this.pumpRenderQueue();
  }

  private pumpRenderQueue(): void {
    if (this.rendering) return;
    const name = this.renderQueue.shift();
    if (!name) return;
    const spec = SOUND_SPECS[name];
    if (!spec) {
      this.queued.delete(name);
      this.pumpRenderQueue();
      return;
    }
    const w = window as unknown as {
      OfflineAudioContext?: typeof OfflineAudioContext;
      webkitOfflineAudioContext?: typeof OfflineAudioContext;
    };
    const Offline = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
    if (!Offline) {
      this.queued.delete(name);
      return;
    }
    try {
      const offline = new Offline(
        1,
        Math.max(1, Math.ceil(this.sampleRate * spec.duration)),
        this.sampleRate,
      );
      const noise = makeNoise(offline, spec.duration + 0.1);
      spec.build(offline, offline.destination, noise);
      this.rendering = true;
      offline
        .startRendering()
        .then((buffer) => {
          this.buffers.set(name, buffer);
        })
        .catch(() => {})
        .finally(() => {
          this.queued.delete(name);
          this.rendering = false;
          if (name === 'wind_loop') this.startWind();
          this.pumpRenderQueue();
        });
    } catch {
      this.queued.delete(name);
      this.rendering = false;
      this.pumpRenderQueue();
    }
  }

  private categoryVolume(category: AudioCategory): number {
    if (category === 'ui') return this.uiVolume;
    if (category === 'ambient') return this.ambientVolume;
    return this.sfxVolume;
  }

  // -------------------------------------------------------------------------
  // Low-level playback
  // -------------------------------------------------------------------------

  private play2d(
    name: string,
    opts: {
      gain?: number;
      category?: AudioCategory;
      rate?: number;
      detune?: number;
      delay?: number;
      loop?: boolean;
    } = {},
  ): THREE.Audio | null {
    this.unlock();
    if (!this.listener || !this.unlocked) return null;
    const buffer = this.buffers.get(name);
    if (!buffer) {
      this.queueBuffer(name);
      return null;
    }
    const voice = this.voices2d.find((v) => !v.isPlaying);
    if (!voice) return null;
    const category = opts.category ?? 'sfx';
    const volume = clamp01(this.categoryVolume(category) * (opts.gain ?? 1));
    try {
      voice.setBuffer(buffer);
      voice.setLoop(opts.loop ?? false);
      voice.setPlaybackRate(opts.rate ?? 1);
      voice.setDetune(opts.detune ?? 0);
      voice.setVolume(volume);
      voice.play(opts.delay ?? 0);
      return voice;
    } catch {
      return null;
    }
  }

  private play3d(
    name: string,
    spatial: Spatial,
    opts: {
      gain?: number;
      rate?: number;
      detune?: number;
      refDistance?: number;
      rolloff?: number;
    } = {},
  ): void {
    this.unlock();
    if (!this.listener || !this.unlocked) return;
    const buffer = this.buffers.get(name);
    if (!buffer) {
      this.queueBuffer(name);
      return;
    }
    if (!this.activeScene) {
      this.play2d(name, { gain: (opts.gain ?? 1) * 0.7, rate: opts.rate, detune: opts.detune });
      return;
    }
    if (this.activeCamera) {
      this.activeCamera.getWorldPosition(this.tmpListenerPos);
      const d = Math.hypot(
        spatial.x - this.tmpListenerPos.x,
        spatial.y - this.tmpListenerPos.y,
        spatial.z - this.tmpListenerPos.z,
      );
      if (d > MAX_AUDIBLE_DISTANCE) return;
    }
    const voice = this.voices3d.find((v) => !v.audio.isPlaying);
    if (!voice) return;
    const panner = voice.audio.panner;
    voice.anchor.position.set(spatial.x, spatial.y, spatial.z);
    voice.anchor.updateMatrixWorld(true);
    if (panner.positionX) {
      panner.positionX.value = spatial.x;
      panner.positionY.value = spatial.y;
      panner.positionZ.value = spatial.z;
    } else if (typeof (panner as PannerNode).setPosition === 'function') {
      (panner as PannerNode).setPosition(spatial.x, spatial.y, spatial.z);
    }
    panner.panningModel = this.spatialMode === 'hrtf' ? 'HRTF' : 'equalpower';
    try {
      voice.audio.setRefDistance(opts.refDistance ?? 4);
      voice.audio.setRolloffFactor(opts.rolloff ?? 1.4);
      voice.audio.setDistanceModel('inverse');
      voice.audio.setMaxDistance(MAX_AUDIBLE_DISTANCE);
      voice.audio.setBuffer(buffer);
      voice.audio.setLoop(false);
      voice.audio.setPlaybackRate(opts.rate ?? 1);
      voice.audio.setDetune(opts.detune ?? 0);
      voice.audio.setVolume(clamp01(this.sfxVolume * (opts.gain ?? 1)));
      voice.audio.play();
    } catch {
      // ignore failed voice start
    }
  }

  private spatialOr2d(
    name: string,
    spatial: Spatial | undefined,
    opts: { gain?: number; rate?: number; detune?: number; refDistance?: number; rolloff?: number } = {},
  ): void {
    if (spatial) this.play3d(name, spatial, opts);
    else this.play2d(name, opts);
  }

  private playUi(
    name: string,
    gain = 0.85,
    detune = (Math.random() - 0.5) * 60,
  ): void {
    this.play2d(name, { gain, category: 'ui', detune });
  }

  // -------------------------------------------------------------------------
  // Gameplay sound events
  // -------------------------------------------------------------------------

  shot(weaponId: WeaponId, spatial?: Spatial): void {
    const type = WEAPONS[weaponId]?.weaponType ?? weaponId;
    const bufferName = `weapon_${type}`;
    const detune = (Math.random() - 0.5) * 120;
    const rate = 0.97 + Math.random() * 0.06;
    const sniper = type === 'sniper';
    if (spatial) {
      this.play3d(bufferName, spatial, { gain: 0.95, rate, detune, refDistance: sniper ? 8 : 5, rolloff: 1.35 });
    } else {
      this.play2d(bufferName, { gain: 0.95, rate, detune });
    }
  }

  empty(): void {
    this.play2d('empty', { gain: 0.85, detune: (Math.random() - 0.5) * 40 });
  }

  reload(weaponId: WeaponId, shells = 1): void {
    if ((WEAPONS[weaponId]?.weaponType ?? weaponId) === 'shotgun') {
      const count = Math.max(1, Math.min(6, Math.round(shells)));
      for (let i = 0; i < count; i++) {
        this.play2d('reload_shotgun', {
          gain: 0.85,
          delay: i * 0.24,
          detune: (Math.random() - 0.5) * 70,
        });
      }
      return;
    }
    this.play2d('reload_mag', { gain: 0.85, detune: (Math.random() - 0.5) * 50 });
  }

  reloadDone(): void {
    this.play2d('reload_done', { gain: 0.7, detune: (Math.random() - 0.5) * 40 });
  }

  /** Spatial weapon-mechanism cue for BOT reloads, pump actions and bolt cycles. */
  botMech(
    kind: 'magOut' | 'magIn' | 'rack' | 'pump' | 'bolt',
    _weaponId: WeaponId,
    spatial?: Spatial,
  ): void {
    const spec =
      kind === 'magOut'
        ? { name: 'reload_mag', gain: 0.5, rate: 0.9 }
        : kind === 'magIn'
          ? { name: 'reload_mag', gain: 0.58, rate: 1.06 }
          : kind === 'rack'
            ? { name: 'reload_done', gain: 0.5, rate: 1 }
            : kind === 'pump'
              ? { name: 'reload_shotgun', gain: 0.55, rate: 1.02 }
              : { name: 'switch_weapon', gain: 0.42, rate: 0.86 };
    const detune = (Math.random() - 0.5) * 60;
    if (spatial) {
      this.play3d(spec.name, spatial, {
        gain: spec.gain * 0.85,
        rate: spec.rate,
        detune,
        refDistance: 3.2,
        rolloff: 1.8,
      });
    } else {
      this.play2d(spec.name, { gain: spec.gain, rate: spec.rate, detune });
    }
  }

  switchWeapon(): void {
    this.play2d('switch_weapon', { gain: 0.8, detune: (Math.random() - 0.5) * 50 });
  }

  weaponReady(): void {
    this.play2d('weapon_ready', { gain: 0.7 });
  }

  footstep(
    local: boolean,
    surface: SoundSurface = 'ice',
    spatial?: Spatial,
    gain = 1,
  ): void {
    const variant = Math.random() < 0.5 ? 0 : 1;
    const name = `step_${surface}_${variant}`;
    const rate = 0.94 + Math.random() * 0.12;
    const detune = (Math.random() - 0.5) * 80;
    if (local) {
      this.play2d(name, { gain: 0.62 * gain, rate, detune });
    } else if (spatial) {
      this.play3d(name, spatial, { gain: 0.55 * gain, rate, detune, refDistance: 2.5, rolloff: 1.6 });
    }
  }

  jump(spatial?: Spatial): void {
    this.spatialOr2d('jump', spatial, {
      gain: spatial ? 0.45 : 0.55,
      detune: (Math.random() - 0.5) * 60,
    });
  }

  land(strength = 1, spatial?: Spatial): void {
    const gain = 0.35 + clamp01(strength) * 0.55;
    this.spatialOr2d('land', spatial, {
      gain: spatial ? gain * 0.55 : gain * 0.8,
      detune: (Math.random() - 0.5) * 50,
    });
  }

  hitmarker(kind: 'hit' | 'headshot' | 'kill'): void {
    const name = kind === 'kill' ? 'hitmarker_kill' : kind === 'headshot' ? 'hitmarker_headshot' : 'hitmarker_hit';
    this.play2d(name, { gain: 0.85, detune: (Math.random() - 0.5) * 40 });
  }

  shieldHit(): void {
    this.play2d('hit_shield', { gain: 0.65, detune: (Math.random() - 0.5) * 50 });
  }

  immune(): void {
    this.play2d('hit_immune', { gain: 0.8 });
  }

  playerHit(lethal: boolean): void {
    this.play2d(lethal ? 'player_hit_lethal' : 'player_hit', {
      gain: 0.85,
      detune: (Math.random() - 0.5) * 40,
    });
  }

  shieldBreak(): void {
    this.play2d('shield_break', { gain: 0.95 });
  }

  heal(): void {
    this.play2d('heal', { gain: 0.8 });
  }

  skill(skillId: SkillId, spatial?: Spatial): void {
    const name = skillId === 'ammoCache' ? 'skill_ammo' : skillId === 'mark' ? 'skill_mark' : 'heal';
    this.spatialOr2d(name, spatial, { gain: spatial ? 0.65 : 0.85 });
  }

  explosion(spatial?: Spatial): void {
    this.spatialOr2d('explosion', spatial, { gain: 1.0, refDistance: 7, rolloff: 1.2 });
  }

  flashbang(spatial?: Spatial): void {
    this.spatialOr2d('flashbang', spatial, { gain: 1.0, refDistance: 6, rolloff: 1.25 });
  }

  /** Starts flashbang tinnitus + global low-pass hearing muffle for `duration` seconds. */
  flashTinnitus(duration: number): void {
    this.unlock();
    const ctx = this.listener?.context;
    if (!this.listener || !ctx) return;
    const dur = Math.max(0.4, Math.min(8, duration));
    const now = ctx.currentTime;
    this.flashEndAt = now + dur;
    try {
      if (!this.flashFilter) {
        this.flashFilter = ctx.createBiquadFilter();
        this.flashFilter.type = 'lowpass';
        this.flashFilter.Q.value = 0.7;
        this.listener.setFilter(this.flashFilter);
      }
      const f = this.flashFilter;
      f.frequency.cancelScheduledValues(now);
      f.frequency.setValueAtTime(520, now);
      f.frequency.exponentialRampToValueAtTime(18000, now + dur);
      if (!this.tinnitusVoice) this.tinnitusVoice = new THREE.Audio(this.listener);
      if (this.tinnitusVoice.isPlaying) this.tinnitusVoice.stop();
      const buf = this.buffers.get('tinnitus');
      if (buf) {
        this.tinnitusVoice.setBuffer(buf);
        this.tinnitusVoice.setLoop(true);
        this.tinnitusVoice.setVolume(clamp01(this.sfxVolume * 0.75));
        this.tinnitusVoice.play();
      } else {
        this.queueBuffer('tinnitus');
      }
    } catch {
      // ignore
    }
  }

  grenadeBounce(spatial?: Spatial): void {
    this.spatialOr2d('grenade_bounce', spatial, {
      gain: 0.6,
      detune: (Math.random() - 0.5) * 100,
    });
  }

  worldImpact(surface: SoundSurface, spatial?: Spatial): void {
    this.spatialOr2d(`impact_${surface}`, spatial, {
      gain: 0.72,
      detune: (Math.random() - 0.5) * 80,
    });
  }

  whiz(spatial?: Spatial): void {
    this.spatialOr2d('whiz', spatial, { gain: 0.9, rate: 0.94 + Math.random() * 0.12 });
  }

  zombieGrowl(kind: ZombieKind, spatial?: Spatial): void {
    this.spatialOr2d(`growl_${kind}`, spatial, {
      gain: 0.85,
      rate: 0.9 + Math.random() * 0.2,
      detune: (Math.random() - 0.5) * 90,
      refDistance: 4,
      rolloff: 1.5,
    });
  }

  zombieAttack(spatial?: Spatial): void {
    this.spatialOr2d('zombie_attack', spatial, {
      gain: 0.85,
      rate: 0.92 + Math.random() * 0.16,
    });
  }

  zombieThrow(spatial?: Spatial): void {
    this.spatialOr2d('zombie_throw', spatial, {
      gain: 0.8,
      rate: 0.92 + Math.random() * 0.16,
    });
  }

  gooSplat(spatial?: Spatial): void {
    this.spatialOr2d('goo_splat', spatial, { gain: 0.85, detune: (Math.random() - 0.5) * 90 });
  }

  zombieDeath(spatial?: Spatial): void {
    this.spatialOr2d('zombie_death', spatial, {
      gain: 0.9,
      rate: 0.9 + Math.random() * 0.16,
    });
  }

  bossSlam(spatial?: Spatial): void {
    this.spatialOr2d('boss_slam', spatial, { gain: 1.0, refDistance: 8, rolloff: 1.15 });
  }

  bossDoorBreak(spatial?: Spatial): void {
    this.spatialOr2d('boss_door_break', spatial, { gain: 1.0, refDistance: 7, rolloff: 1.2 });
  }

  fallenGrowl(kind: FallenKind, spatial?: Spatial): void {
    if (kind === 'sepiks') {
      this.spatialOr2d('servitor_hum', spatial, { gain: 0.7, rate: 0.85 + Math.random() * 0.15 });
      return;
    }
    if (kind === 'shank') {
      this.spatialOr2d('shank_hum', spatial, { gain: 0.65, rate: 0.9 + Math.random() * 0.2 });
      return;
    }
    const rate = kind === 'captain' ? 0.68 : kind === 'dreg' ? 1.22 : 0.92;
    this.spatialOr2d('fallen_voice', spatial, {
      gain: kind === 'captain' ? 0.95 : 0.75,
      rate: rate + (Math.random() - 0.5) * 0.12,
    });
  }

  fallenAttack(kind: FallenKind, spatial?: Spatial): void {
    this.spatialOr2d('fallen_attack', spatial, {
      gain: kind === 'captain' ? 1 : 0.8,
      rate: kind === 'dreg' ? 1.2 : 0.9,
    });
  }

  fallenAim(kind: FallenKind, spatial?: Spatial): void {
    this.spatialOr2d('fallen_aim', spatial, {
      gain: kind === 'captain' ? 0.85 : 0.7,
      rate: kind === 'captain' ? 0.8 : 1,
    });
  }

  fallenShot(kind: FallenKind, spatial?: Spatial): void {
    this.spatialOr2d(kind === 'shank' ? 'shank_shot' : 'arc_rifle', spatial, {
      gain: kind === 'vandal' ? 0.85 : 0.65,
      rate: 0.9 + Math.random() * 0.2,
    });
  }

  fallenDeath(kind: FallenKind, spatial?: Spatial): void {
    this.spatialOr2d(kind === 'shank' ? 'shank_explode' : 'fallen_death', spatial, {
      gain: kind === 'captain' ? 1 : 0.88,
      rate: kind === 'dreg' ? 1.15 : kind === 'vandal' ? 0.92 : 0.78,
    });
  }

  fallenBossDeath(kind: FallenKind, spatial?: Spatial): void {
    this.spatialOr2d(kind === 'sepiks' ? 'servitor_death' : 'fallen_death', spatial, {
      gain: 1,
      refDistance: 9,
      rolloff: 1.1,
      rate: kind === 'sepiks' ? 0.9 : 0.68,
    });
  }

  captainBlink(spatial?: Spatial): void {
    this.spatialOr2d('captain_blink', spatial, { gain: 0.9, refDistance: 7, rolloff: 1.1 });
  }

  captainShrapnel(spatial?: Spatial): void {
    this.spatialOr2d('captain_shrapnel', spatial, { gain: 1, refDistance: 8, rolloff: 1.1 });
  }

  captainShieldBreak(spatial?: Spatial): void {
    this.spatialOr2d('captain_shield_break', spatial, { gain: 1, refDistance: 8, rolloff: 1.1 });
  }

  servitorSpawn(spatial?: Spatial): void {
    this.spatialOr2d('servitor_spawn', spatial, { gain: 1, refDistance: 10, rolloff: 1.05 });
  }

  servitorEnrage(spatial?: Spatial): void {
    this.spatialOr2d('servitor_enrage', spatial, { gain: 1, refDistance: 10, rolloff: 1.05 });
  }

  servitorSummon(spatial?: Spatial): void {
    this.spatialOr2d('servitor_summon', spatial, { gain: 0.95, refDistance: 9, rolloff: 1.1 });
  }

  sepiksSummon(spatial?: Spatial): void {
    this.spatialOr2d('servitor_summon', spatial, { gain: 0.8, refDistance: 8, rolloff: 1.1 });
  }

  servitorCharge(spatial?: Spatial): void {
    this.spatialOr2d('servitor_charge', spatial, { gain: 0.95, refDistance: 9, rolloff: 1.1 });
  }

  servitorOrbCharge(spatial?: Spatial): void {
    this.spatialOr2d('sepiks_orb', spatial, { gain: 0.75, refDistance: 8, rolloff: 1.1 });
  }

  sepiksOrb(spatial?: Spatial): void {
    this.spatialOr2d('sepiks_orb', spatial, { gain: 0.9, refDistance: 8, rolloff: 1.1 });
  }

  sepiksBeam(spatial?: Spatial): void {
    this.spatialOr2d('sepiks_beam', spatial, { gain: 1, refDistance: 9, rolloff: 1.05 });
  }

  sepiksTeleport(spatial?: Spatial): void {
    this.spatialOr2d('sepiks_teleport', spatial, { gain: 0.9, refDistance: 8, rolloff: 1.1 });
  }

  arcGrenade(spatial?: Spatial): void {
    this.spatialOr2d('shank_explode', spatial, { gain: 0.75, rate: 1.35, refDistance: 6, rolloff: 1.15 });
  }

  waveStart(): void {
    this.play2d('wave_start', { gain: 0.9 });
  }

  waveClear(): void {
    this.play2d('wave_clear', { gain: 0.9 });
  }

  matchStart(): void {
    this.play2d('match_start', { gain: 0.9 });
  }

  countdownBeep(final = false): void {
    this.play2d(final ? 'countdown_final' : 'countdown_beep', { gain: 0.85 });
  }

  matchEnd(victory: boolean): void {
    this.play2d(victory ? 'match_end_win' : 'match_end_lose', { gain: 0.95 });
  }

  // -------------------------------------------------------------------------
  // UI interaction sounds
  // -------------------------------------------------------------------------

  uiClick(): void {
    this.playUi('ui_click');
  }

  uiToggle(): void {
    this.playUi('ui_toggle');
  }

  uiTab(): void {
    this.playUi('ui_tab');
  }

  uiSlider(): void {
    this.playUi('ui_slider', 0.7);
  }

  uiBack(): void {
    this.playUi('ui_back');
  }

  uiConfirm(): void {
    this.playUi('ui_confirm', 0.9);
  }

  uiError(): void {
    this.playUi('ui_error', 0.8, 0);
  }

  uiOpen(): void {
    this.playUi('ui_open');
  }

  uiClose(): void {
    this.playUi('ui_close');
  }

  uiBuy(): void {
    this.playUi('ui_buy', 0.9);
  }

  uiSelect(): void {
    this.playUi('ui_select');
  }

  uiStart(): void {
    this.playUi('ui_start', 0.95);
  }

  uiPause(): void {
    this.playUi('ui_pause');
  }
}

/** Shared audio engine used by both the game loop and React UI. */
export const audioEngine = new AudioManager();
