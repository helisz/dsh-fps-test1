import * as THREE from 'three';
import { FLASH_CONFIGS, createMuzzleFlash, type MuzzleFlashInstance } from '../game/muzzleFlash.js';
import { buildGunModel } from '../game/weaponModels';
import type { WeaponId } from '../game/types';

type PreviewWeapon = 'pistol' | 'smg' | 'shotgun' | 'hmg' | 'sniper';

const TO_GAME_ID: Record<PreviewWeapon, WeaponId> = {
  pistol: 'pistol',
  smg: 'smg',
  shotgun: 'shotgun',
  hmg: 'lmg',
  sniper: 'sniper',
};

const HIP_POSE: Record<PreviewWeapon, { pos: [number, number, number]; rot: [number, number, number] }> = {
  pistol: { pos: [0.25, -0.245, -0.62], rot: [0.015, 0.08, 0.03] },
  smg: { pos: [0.26, -0.255, -0.6], rot: [0.012, 0.095, 0.035] },
  shotgun: { pos: [0.26, -0.285, -0.62], rot: [0.012, 0.08, 0.03] },
  hmg: { pos: [0.28, -0.31, -0.64], rot: [0.015, 0.07, 0.025] },
  sniper: { pos: [0.27, -0.26, -0.54], rot: [0.01, 0.08, 0.03] },
};

const ADS_POSE: Record<PreviewWeapon, { pos: [number, number, number]; rot: [number, number, number] }> = {
  pistol: { pos: [0.0, -0.078, -0.56], rot: [0.012, 0.0, 0.0] },
  smg: { pos: [0.0, -0.128, -0.52], rot: [0.015, 0.0, 0.0] },
  shotgun: { pos: [0.0, -0.129, -0.54], rot: [0.02, 0.0, 0.0] },
  hmg: { pos: [0.0, -0.133, -0.56], rot: [0.02, 0.0, 0.0] },
  sniper: { pos: [0.0, -0.13, -0.52], rot: [0.01, 0.0, 0.0] },
};

const SCALE: Record<PreviewWeapon, number> = {
  pistol: 0.46,
  smg: 0.45,
  shotgun: 0.48,
  hmg: 0.46,
  sniper: 0.48,
};

const FIRE_INTERVAL: Record<PreviewWeapon, number> = {
  pistol: 0.18,
  smg: 0.085,
  shotgun: 0.55,
  hmg: 0.1,
  sniper: 0.7,
};

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const scopeOverlay = document.getElementById('scopeOverlay') as HTMLDivElement;
const scopeGlow = document.getElementById('scopeGlow') as HTMLDivElement;
const specLine = document.getElementById('specLine') as HTMLDivElement;
const adsToggleBtn = document.getElementById('adsToggle') as HTMLButtonElement;
const scopeModeBtn = document.getElementById('scopeModeToggle') as HTMLButtonElement;
const fireBtn = document.getElementById('fireBtn') as HTMLButtonElement;
const weaponButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#weaponButtons button'));

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#131d2d');

const camera = new THREE.PerspectiveCamera(62, 1, 0.01, 60);
camera.position.set(0, 0, 0);

scene.add(new THREE.HemisphereLight('#a8c4e8', '#1c2636', 0.9));
const dir = new THREE.DirectionalLight('#fff5e0', 1.4);
dir.position.set(1.5, 2.8, 2.0);
scene.add(dir);

// Backdrop room walls so dynamic PointLight illumination is clearly visible
const wallMat = new THREE.MeshStandardMaterial({ color: '#263448', roughness: 0.85, metalness: 0.05 });
const floorMat = new THREE.MeshStandardMaterial({ color: '#1b2636', roughness: 0.9 });
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), wallMat);
backWall.position.set(0, 0.5, -3.5);
const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), wallMat);
leftWall.rotation.y = Math.PI / 2;
leftWall.position.set(-2.4, 0.5, -1.5);
const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), wallMat);
rightWall.rotation.y = -Math.PI / 2;
rightWall.position.set(2.4, 0.5, -1.5);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 10), floorMat);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, -1.1, -1.5);
scene.add(backWall, leftWall, rightWall, floor);

interface Entry {
  group: THREE.Group;
  flash: MuzzleFlashInstance;
  kick: number;
}

const entries = new Map<PreviewWeapon, Entry>();
let glowTimer: number | null = null;

function triggerScopeGlow(color: string, duration: number): void {
  scopeGlow.style.background = `radial-gradient(circle at 50% 50%, transparent 44%, ${color}66 100%)`;
  scopeGlow.classList.add('is-flash');
  if (glowTimer) window.clearTimeout(glowTimer);
  glowTimer = window.setTimeout(() => {
    scopeGlow.classList.remove('is-flash');
  }, Math.max(85, Math.round(duration * 1000) + 30));
}

const muzzleLocal = new THREE.Vector3();
for (const w of ['pistol', 'smg', 'shotgun', 'hmg', 'sniper'] as PreviewWeapon[]) {
  const group = buildGunModel(TO_GAME_ID[w], { firstPerson: true, team: 'blue' });
  group.scale.setScalar(SCALE[w]);
  group.visible = false;

  const muzzle = group.userData.muzzle as THREE.Object3D | undefined;
  if (muzzle) {
    group.updateMatrixWorld(true);
    muzzle.getWorldPosition(muzzleLocal);
    group.worldToLocal(muzzleLocal);
  } else {
    muzzleLocal.set(0, 0.06, -0.4);
  }

  const flash = createMuzzleFlash(w, {
    withLight: true,
    renderOrder: 20,
    onScopeFlash: ({ color, duration }) => triggerScopeGlow(color, duration),
  });
  flash.group.position.copy(muzzleLocal);
  group.add(flash.group);
  scene.add(group);
  entries.set(w, { group, flash, kick: 0 });
}

let active: PreviewWeapon = 'pistol';
let adsLocked = false;
let rmbHeld = false;
let sniperFullScope = true;
let adsBlend = 0;
let fireHeld = false;
let nextFireAt = 0;

function isADS(): boolean {
  return adsLocked || rmbHeld;
}

function updateUI(): void {
  for (const btn of weaponButtons) {
    btn.classList.toggle('is-active', btn.dataset.weapon === active);
  }
  const ads = isADS();
  adsToggleBtn.textContent = ads ? 'Stance: ADS' : 'Stance: HIP';
  adsToggleBtn.classList.toggle('is-active', ads);
  scopeModeBtn.style.display = active === 'sniper' && ads ? '' : 'none';
  scopeModeBtn.textContent = sniperFullScope ? 'Scope: FULL' : 'Scope: HALF-ADS';
  scopeOverlay.classList.toggle('is-active', active === 'sniper' && ads && sniperFullScope);

  const cfg = FLASH_CONFIGS[active];
  specLine.textContent =
    `${active.toUpperCase()} · Color ${cfg.color} · Duration ${(ads ? cfg.adsDuration : cfg.duration).toFixed(3)}s · ` +
    `Light ${(cfg.lightIntensity * (ads ? cfg.adsLightMult : 1)).toFixed(1)} (${cfg.lightDistance}m)`;
}

function fireNow(): void {
  const entry = entries.get(active);
  if (!entry) return;
  const ads = isADS();
  entry.kick = Math.min(1.2, entry.kick + (active === 'smg' ? 0.35 : 0.75));
  entry.flash.trigger(ads, { scopeIn: sniperFullScope });
}

for (const btn of weaponButtons) {
  btn.addEventListener('click', () => {
    const w = btn.dataset.weapon as PreviewWeapon;
    if (!w) return;
    active = w;
    updateUI();
  });
}

adsToggleBtn.addEventListener('click', () => {
  adsLocked = !adsLocked;
  updateUI();
});

scopeModeBtn.addEventListener('click', () => {
  sniperFullScope = !sniperFullScope;
  updateUI();
});

fireBtn.addEventListener('pointerdown', () => {
  fireHeld = true;
  fireNow();
  nextFireAt = performance.now() / 1000 + FIRE_INTERVAL[active];
});
window.addEventListener('pointerup', () => {
  fireHeld = false;
});

canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => {
  if (e.button === 2) {
    rmbHeld = true;
    updateUI();
  } else if (e.button === 0) {
    fireHeld = true;
    fireNow();
    nextFireAt = performance.now() / 1000 + FIRE_INTERVAL[active];
  }
});
window.addEventListener('mouseup', (e) => {
  if (e.button === 2) {
    rmbHeld = false;
    updateUI();
  } else if (e.button === 0) {
    fireHeld = false;
  }
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    if (!e.repeat) {
      fireHeld = true;
      fireNow();
      nextFireAt = performance.now() / 1000 + FIRE_INTERVAL[active];
    }
  } else if (e.key === '1') {
    active = 'pistol';
    updateUI();
  } else if (e.key === '2') {
    active = 'smg';
    updateUI();
  } else if (e.key === '3') {
    active = 'shotgun';
    updateUI();
  } else if (e.key === '4') {
    active = 'hmg';
    updateUI();
  } else if (e.key === '5') {
    active = 'sniper';
    updateUI();
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') fireHeld = false;
});

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
updateUI();

let last = performance.now();
function frame(now: number): void {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  const ads = isADS();
  adsBlend += ((ads ? 1 : 0) - adsBlend) * (1 - Math.exp(-14 * dt));

  const targetFov = ads ? (active === 'sniper' && sniperFullScope ? 26 : 48) : 62;
  camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-14 * dt));
  camera.updateProjectionMatrix();

  const sec = now / 1000;
  if (fireHeld && (active === 'smg' || active === 'hmg') && sec >= nextFireAt) {
    fireNow();
    nextFireAt = sec + FIRE_INTERVAL[active];
  }

  for (const [w, entry] of entries) {
    const hideForScope = w === 'sniper' && ads && sniperFullScope;
    entry.group.visible = w === active && !hideForScope;
    entry.flash.update(dt);
    entry.kick *= Math.exp(-12 * dt);

    const hp = HIP_POSE[w];
    const ap = ADS_POSE[w];
    entry.group.position.set(
      THREE.MathUtils.lerp(hp.pos[0], ap.pos[0], adsBlend),
      THREE.MathUtils.lerp(hp.pos[1], ap.pos[1], adsBlend) + entry.kick * 0.015,
      THREE.MathUtils.lerp(hp.pos[2], ap.pos[2], adsBlend) + entry.kick * 0.05,
    );
    entry.group.rotation.set(
      THREE.MathUtils.lerp(hp.rot[0], ap.rot[0], adsBlend) + entry.kick * 0.08,
      THREE.MathUtils.lerp(hp.rot[1], ap.rot[1], adsBlend),
      THREE.MathUtils.lerp(hp.rot[2], ap.rot[2], adsBlend),
    );
  }

  renderer.render(scene, camera);
}
requestAnimationFrame(frame);
