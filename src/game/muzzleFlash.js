import * as THREE from 'three';

/**
 * Borderlands-style cel-shaded geometric muzzle flash module.
 * Hard-edged starburst cones + cream-white core + inverted-hull black outline + transient PointLight.
 * All meshes point along -Z with base origin aligned to muzzlePoint (0, 0, 0).
 */

export const FLASH_CONFIGS = {
  pistol: {
    color: '#FFAA22',
    coreColor: '#FFFCE0',
    lightColor: '#FFAA22',
    duration: 0.04,
    adsDuration: 0.04,
    lightIntensity: 2.5,
    lightDistance: 3.5,
    scaleMin: 0.55,
    scaleMax: 0.65,
    baseScale: [0.6, 0.6, 0.52],
    adsScale: 0.5,
    adsZPush: 0.065,
    adsLightMult: 0.45,
    outlineScale: 1.12,
  },
  smg: {
    color: '#FF8811',
    coreColor: '#FFFCE0',
    lightColor: '#FF8811',
    duration: 0.045,
    adsDuration: 0.045,
    lightIntensity: 3.5,
    lightDistance: 4.5,
    scaleMin: 0.75,
    scaleMax: 0.9,
    baseScale: [0.82, 0.82, 0.92],
    adsScale: 0.6,
    adsZPush: 0.08,
    adsLightMult: 0.45,
    outlineScale: 1.12,
  },
  shotgun: {
    color: '#FF5511',
    coreColor: '#FFFCE0',
    lightColor: '#FF5511',
    duration: 0.07,
    adsDuration: 0.065,
    lightIntensity: 6.0,
    lightDistance: 6.5,
    scaleMin: 0.96,
    scaleMax: 1.06,
    baseScale: [1.5, 1.5, 0.9],
    adsScale: 0.58,
    adsZPush: 0.09,
    adsLightMult: 0.42,
    outlineScale: 1.1,
  },
  hmg: {
    color: '#FF6600',
    coreColor: '#FFFCE0',
    lightColor: '#FF6600',
    duration: 0.055,
    adsDuration: 0.04,
    lightIntensity: 5.0,
    lightDistance: 6.0,
    scaleMin: 0.95,
    scaleMax: 1.05,
    baseScale: [1.1, 1.1, 1.6],
    adsScale: 0.6,
    adsZPush: 0.095,
    adsLightMult: 0.45,
    outlineScale: 1.11,
  },
  sniper: {
    color: '#33F0FF',
    coreColor: '#FFFCE0',
    lightColor: '#33F0FF',
    duration: 0.08,
    adsDuration: 0.08,
    lightIntensity: 6.5,
    lightDistance: 7.0,
    scaleMin: 0.97,
    scaleMax: 1.05,
    baseScale: [1.3, 0.9, 1.8],
    adsScale: 0.6,
    adsZPush: 0.1,
    adsLightMult: 0.45,
    outlineScale: 1.14,
  },
};

const CORE_HEX = 0xfffce0;
const OUTLINE_HEX = 0x111111;

function normalizeWeaponType(weaponType) {
  if (weaponType === 'lmg') return 'hmg';
  if (Object.prototype.hasOwnProperty.call(FLASH_CONFIGS, weaponType)) return weaponType;
  return 'pistol';
}

function makeUnlitMat(color) {
  return new THREE.MeshBasicMaterial({
    color,
    toneMapped: false,
    depthTest: true,
    depthWrite: false,
  });
}

function makeOutlineMat() {
  return new THREE.MeshBasicMaterial({
    color: OUTLINE_HEX,
    side: THREE.BackSide,
    toneMapped: false,
    depthTest: true,
    depthWrite: false,
  });
}

/**
 * Builds a single hard-edged cone petal with inner white-cream core and black inverted-hull outline.
 * By default the cone base starts near the origin and the tip points along +Y in its local pivot,
 * so rotating the pivot around Z places radial petals cleanly around the barrel axis (-Z).
 */
function buildLayeredCone({
  radius,
  length,
  radialSegments = 4,
  flattenZ = 0.45,
  coreScale = 0.56,
  outlineScale = 1.12,
  outerMat,
  coreMat,
  outlineMat,
  renderOrder = 20,
}) {
  const holder = new THREE.Group();

  const geo = new THREE.ConeGeometry(radius, length, radialSegments, 1);
  // Shift geometry so base sits at y = 0 and tip extends to y = +length
  geo.translate(0, length * 0.5, 0);
  if (flattenZ !== 1) {
    geo.scale(1, 1, flattenZ);
  }

  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.set(outlineScale, outlineScale * 1.03, outlineScale);
  outline.renderOrder = renderOrder - 1;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isOutline = true;

  const outer = new THREE.Mesh(geo, outerMat);
  outer.renderOrder = renderOrder;
  outer.castShadow = false;
  outer.receiveShadow = false;

  const core = new THREE.Mesh(geo, coreMat);
  core.scale.set(coreScale, coreScale * 0.78, coreScale * 1.18);
  core.position.z = -0.002;
  core.renderOrder = renderOrder + 1;
  core.castShadow = false;
  core.receiveShadow = false;

  holder.add(outline, outer, core);
  return holder;
}

/**
 * Builds a forward-pointing spike whose base sits at z = 0 and tip points down -Z.
 */
function buildForwardSpike({
  radius,
  length,
  radialSegments = 5,
  coreScale = 0.52,
  outlineScale = 1.12,
  outerMat,
  coreMat,
  outlineMat,
  renderOrder = 20,
}) {
  const holder = new THREE.Group();
  const geo = new THREE.ConeGeometry(radius, length, radialSegments, 1);
  // Rotate +Y tip to -Z, then shift base to z = 0
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -length * 0.5);

  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.set(outlineScale, outlineScale, outlineScale * 1.02);
  outline.renderOrder = renderOrder - 1;
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.userData.isOutline = true;

  const outer = new THREE.Mesh(geo, outerMat);
  outer.renderOrder = renderOrder;
  outer.castShadow = false;
  outer.receiveShadow = false;

  const core = new THREE.Mesh(geo, coreMat);
  core.scale.set(coreScale, coreScale, coreScale * 0.72);
  core.renderOrder = renderOrder + 1;
  core.castShadow = false;
  core.receiveShadow = false;

  holder.add(outline, outer, core);
  return holder;
}

/**
 * Builds a small triangular spark shard (for shotgun blast perimeter).
 */
function buildSparkShard({ outerMat, coreMat, outlineMat, outlineScale = 1.14, renderOrder = 20 }) {
  const holder = new THREE.Group();
  const geo = new THREE.ConeGeometry(0.032, 0.085, 3, 1);
  geo.scale(1, 1, 0.35);

  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.setScalar(outlineScale);
  outline.renderOrder = renderOrder - 1;
  outline.userData.isOutline = true;

  const outer = new THREE.Mesh(geo, outerMat);
  outer.renderOrder = renderOrder;

  const core = new THREE.Mesh(geo, coreMat);
  core.scale.set(0.48, 0.52, 1.15);
  core.renderOrder = renderOrder + 1;

  holder.add(outline, outer, core);
  return holder;
}

/**
 * Creates a Borderlands-style cartoon geometric muzzle flash for one of 5 weapon archetypes.
 * @param {'pistol' | 'smg' | 'shotgun' | 'hmg' | 'lmg' | 'sniper'} weaponType
 * @param {{ withLight?: boolean; renderOrder?: number; onScopeFlash?: (info: { color: string; duration: number }) => void }} [options]
 */
export function createMuzzleFlash(weaponType, options = {}) {
  const type = normalizeWeaponType(weaponType);
  const cfg = FLASH_CONFIGS[type];
  const withLight = options.withLight !== false;
  const renderOrder = options.renderOrder ?? 20;
  const onScopeFlash = typeof options.onScopeFlash === 'function' ? options.onScopeFlash : null;

  const group = new THREE.Group();
  group.name = `muzzleFlash_${type}`;
  group.visible = false;

  // Offset container so ADS -Z push doesn't overwrite caller's group.position (= muzzlePoint).
  const offsetGroup = new THREE.Group();
  group.add(offsetGroup);

  // Mesh container that scales/rotates during flash animation and hides during Sniper Scope-In.
  const meshRoot = new THREE.Group();
  offsetGroup.add(meshRoot);

  const outerMat = makeUnlitMat(cfg.color);
  const coreMat = makeUnlitMat(CORE_HEX);
  const outlineMat = makeOutlineMat();

  // References for weapon-specific ADS geometry toggling & spark expansion
  /** @type {THREE.Object3D[]} */
  const petals = [];
  /** @type {THREE.Object3D | null} */
  let topPetal = null;
  /** @type {THREE.Object3D | null} */
  let bottomPetal = null;
  /** @type {THREE.Object3D | null} */
  let forwardSpike = null;
  /** @type {THREE.Object3D[]} */
  const sideVents = [];
  /** @type {Array<{ mesh: THREE.Object3D; dir: THREE.Vector3; baseDist: number; spreadDist: number }>} */
  const sparks = [];

  if (type === 'pistol') {
    // 4 short flattened petals at 0°, 90°, 180°, 270° (0° = +Y top petal)
    const angles = [0, Math.PI / 2, Math.PI, (Math.PI * 3) / 2];
    for (let i = 0; i < angles.length; i++) {
      const p = buildLayeredCone({
        radius: 0.056,
        length: 0.19,
        radialSegments: 4,
        flattenZ: 0.42,
        outlineScale: cfg.outlineScale,
        outerMat,
        coreMat,
        outlineMat,
        renderOrder,
      });
      p.rotation.z = angles[i];
      p.position.z = -0.025;
      meshRoot.add(p);
      petals.push(p);
      if (i === 0) topPetal = p;
      if (i === 2) bottomPetal = p;
    }
    // Small crisp forward nub so it reads from side angles
    forwardSpike = buildForwardSpike({
      radius: 0.044,
      length: 0.16,
      radialSegments: 4,
      outlineScale: cfg.outlineScale,
      outerMat,
      coreMat,
      outlineMat,
      renderOrder,
    });
    meshRoot.add(forwardSpike);
  } else if (type === 'smg') {
    // 4 slender sharp petals + 1 forward spike
    const angles = [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4];
    for (let i = 0; i < angles.length; i++) {
      const p = buildLayeredCone({
        radius: 0.046,
        length: 0.27,
        radialSegments: 4,
        flattenZ: 0.38,
        outlineScale: cfg.outlineScale,
        outerMat,
        coreMat,
        outlineMat,
        renderOrder,
      });
      p.rotation.z = angles[i];
      p.position.z = -0.02;
      meshRoot.add(p);
      petals.push(p);
    }
    forwardSpike = buildForwardSpike({
      radius: 0.052,
      length: 0.32,
      radialSegments: 4,
      outlineScale: cfg.outlineScale,
      outerMat,
      coreMat,
      outlineMat,
      renderOrder,
    });
    meshRoot.add(forwardSpike);
  } else if (type === 'shotgun') {
    // 6 wide heavy petals (top/bottom at 0 & PI, plus 4 diagonals) + 4 flying triangular sparks
    const angles = [0, Math.PI / 3, (2 * Math.PI) / 3, Math.PI, (4 * Math.PI) / 3, (5 * Math.PI) / 3];
    for (let i = 0; i < angles.length; i++) {
      const p = buildLayeredCone({
        radius: 0.072,
        length: 0.25,
        radialSegments: 4,
        flattenZ: 0.5,
        outlineScale: cfg.outlineScale,
        outerMat,
        coreMat,
        outlineMat,
        renderOrder,
      });
      p.rotation.z = angles[i];
      p.position.z = -0.03;
      meshRoot.add(p);
      petals.push(p);
      if (i === 0) topPetal = p;
      if (i === 3) bottomPetal = p;
    }
    forwardSpike = buildForwardSpike({
      radius: 0.078,
      length: 0.24,
      radialSegments: 5,
      outlineScale: cfg.outlineScale,
      outerMat,
      coreMat,
      outlineMat,
      renderOrder,
    });
    meshRoot.add(forwardSpike);

    const sparkAngles = [Math.PI * 0.2, Math.PI * 0.78, Math.PI * 1.22, Math.PI * 1.76];
    for (let i = 0; i < sparkAngles.length; i++) {
      const shard = buildSparkShard({
        outerMat,
        coreMat,
        outlineMat,
        outlineScale: cfg.outlineScale,
        renderOrder,
      });
      const a = sparkAngles[i];
      const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), -0.35).normalize();
      shard.rotation.z = a - Math.PI / 2;
      meshRoot.add(shard);
      sparks.push({
        mesh: shard,
        dir,
        baseDist: 0.16 + (i % 2) * 0.03,
        spreadDist: 0.14 + (i % 2) * 0.04,
      });
    }
  } else if (type === 'hmg') {
    // 4 heavy thick petals + long forward suppressive flame tongue
    const angles = [Math.PI / 4, (Math.PI * 3) / 4, (Math.PI * 5) / 4, (Math.PI * 7) / 4];
    for (let i = 0; i < angles.length; i++) {
      const p = buildLayeredCone({
        radius: 0.068,
        length: 0.26,
        radialSegments: 4,
        flattenZ: 0.48,
        outlineScale: cfg.outlineScale,
        outerMat,
        coreMat,
        outlineMat,
        renderOrder,
      });
      p.rotation.z = angles[i];
      p.position.z = -0.025;
      meshRoot.add(p);
      petals.push(p);
    }
    forwardSpike = buildForwardSpike({
      radius: 0.074,
      length: 0.38,
      radialSegments: 5,
      outlineScale: cfg.outlineScale,
      outerMat,
      coreMat,
      outlineMat,
      renderOrder,
    });
    meshRoot.add(forwardSpike);
  } else {
    // sniper: 1 slender cyan main spike (-Z) + 2 flat horizontal muzzle-brake vents (rotation.y = ±PI/2)
    forwardSpike = buildForwardSpike({
      radius: 0.056,
      length: 0.42,
      radialSegments: 4,
      coreScale: 0.54,
      outlineScale: cfg.outlineScale,
      outerMat,
      coreMat,
      outlineMat,
      renderOrder,
    });
    meshRoot.add(forwardSpike);

    for (const side of [-1, 1]) {
      const vent = buildForwardSpike({
        radius: 0.052,
        length: 0.34,
        radialSegments: 4,
        coreScale: 0.52,
        outlineScale: cfg.outlineScale,
        outerMat,
        coreMat,
        outlineMat,
        renderOrder,
      });
      // Flatten vertically so it reads as a wide horizontal muzzle-brake blast
      vent.scale.set(1.0, 0.42, 1.0);
      vent.rotation.y = side * (Math.PI / 2);
      vent.position.set(side * 0.03, 0, -0.035);
      meshRoot.add(vent);
      sideVents.push(vent);
    }
  }

  // Transient dynamic point light (pulled slightly forward so it illuminates the gun & nearby walls)
  let light = null;
  if (withLight) {
    light = new THREE.PointLight(cfg.lightColor, 0, cfg.lightDistance, 2);
    light.position.set(0, 0.02, -0.14);
    offsetGroup.add(light);
  }

  // Runtime state
  let remaining = 0;
  let activeDuration = cfg.duration;
  let peakLight = 0;
  let shotCount = 0;
  let activeADS = false;
  const peakScale = new THREE.Vector3(1, 1, 1);

  /**
   * Triggers a muzzle flash burst.
   * @param {boolean} [isADS=false] Whether the player is aiming down sights / scoped in.
   * @param {{ scopeIn?: boolean }} [triggerOpts] Sniper only: scopeIn=true (default when isADS) hides 3D mesh & emits onScopeFlash; scopeIn=false keeps horizontal brake vents only.
   */
  function trigger(isADS = false, triggerOpts = {}) {
    shotCount += 1;
    activeADS = Boolean(isADS);
    activeDuration = activeADS ? cfg.adsDuration : cfg.duration;
    remaining = activeDuration;

    const randScale = cfg.scaleMin + Math.random() * (cfg.scaleMax - cfg.scaleMin);
    let sx = cfg.baseScale[0] * randScale;
    let sy = cfg.baseScale[1] * randScale;
    let sz = cfg.baseScale[2] * randScale;

    // Weapon-specific hip/ADS rhythm & geometry visibility
    if (type === 'smg') {
      // Rapid-fire length flutter
      sz *= 0.86 + Math.random() * 0.32;
    } else if (type === 'hmg' && shotCount % 3 === 0) {
      // Every 3rd shot slightly enlarges 1.2x for suppressive cadence
      sx *= 1.2;
      sy *= 1.2;
      sz *= 1.2;
    }

    // Reset visibility of all sub-parts before applying ADS masks
    meshRoot.visible = true;
    for (const p of petals) p.visible = true;
    if (forwardSpike) forwardSpike.visible = true;
    for (const v of sideVents) v.visible = true;

    if (activeADS) {
      // Push away from camera along -Z & shrink/narrow so crosshair stays clear
      offsetGroup.position.set(0, 0, -cfg.adsZPush);
      sx *= cfg.adsScale * 0.84;
      sy *= cfg.adsScale * 0.84;
      sz *= cfg.adsScale * 1.08;

      if (type === 'pistol') {
        // Hide top vertical petal blocking notch sight, lock rotation so left/right stay clear
        if (topPetal) topPetal.visible = false;
        meshRoot.rotation.z = (Math.random() - 0.5) * 0.12;
      } else if (type === 'smg') {
        // Keep diagonal petals away from center holo dot with minimal rotation jitter
        meshRoot.rotation.z = (Math.random() - 0.5) * 0.24;
      } else if (type === 'shotgun') {
        // Compress 6 petals into 4 outward diagonal petals (hide top & bottom vertical petals)
        if (topPetal) topPetal.visible = false;
        if (bottomPetal) bottomPetal.visible = false;
        meshRoot.rotation.z = (Math.random() - 0.5) * 0.16;
      } else if (type === 'hmg') {
        meshRoot.rotation.z = (Math.random() - 0.5) * 0.22;
      } else if (type === 'sniper') {
        const scopeIn = triggerOpts.scopeIn !== false;
        if (scopeIn) {
          // Full 2D scope-in: hide 3D flash mesh to avoid clipping/blocking scope overlay
          meshRoot.visible = false;
          if (onScopeFlash) {
            onScopeFlash({ color: cfg.color, duration: activeDuration });
          }
        } else {
          // Half-ADS: hide glaring forward spike, keep cyan horizontal muzzle-brake vents
          if (forwardSpike) forwardSpike.visible = false;
          meshRoot.rotation.z = 0;
        }
      }
    } else {
      offsetGroup.position.set(0, 0, 0);
      if (type === 'sniper') {
        // Keep muzzle-brake vents horizontal when hip-firing (subtle roll jitter only)
        meshRoot.rotation.z = (Math.random() - 0.5) * 0.14;
      } else {
        meshRoot.rotation.z = Math.random() * Math.PI * 2;
      }
    }

    peakScale.set(sx, sy, sz);
    meshRoot.scale.copy(peakScale);

    // Initialize shotgun spark positions at base perimeter
    const sparkMult = activeADS ? 1.25 : 1.0;
    for (const s of sparks) {
      s.mesh.position.copy(s.dir).multiplyScalar(s.baseDist * sparkMult);
      s.mesh.scale.setScalar(1);
    }

    peakLight = cfg.lightIntensity * (activeADS ? cfg.adsLightMult : 1);
    if (light) light.intensity = peakLight;
    group.visible = true;
  }

  /**
   * Advances flash decay by dt seconds.
   * @param {number} dt
   */
  function update(dt) {
    if (remaining <= 0) {
      if (group.visible) {
        group.visible = false;
        if (light) light.intensity = 0;
      }
      return;
    }

    remaining = Math.max(0, remaining - Math.max(0, dt));
    const t = activeDuration > 0 ? remaining / activeDuration : 0;

    if (t <= 0) {
      group.visible = false;
      if (light) light.intensity = 0;
      return;
    }

    // Crisp comic shrinkage (fast snap-out)
    const shrink = Math.pow(t, 0.72);
    meshRoot.scale.set(peakScale.x * shrink, peakScale.y * shrink, peakScale.z * (0.35 + 0.65 * shrink));

    // Shotgun sparks expand outward over lifetime
    if (sparks.length > 0) {
      const progress = 1 - t;
      const sparkMult = activeADS ? 1.25 : 1.0;
      for (const s of sparks) {
        const dist = (s.baseDist + s.spreadDist * progress) * sparkMult;
        s.mesh.position.copy(s.dir).multiplyScalar(dist);
        s.mesh.scale.setScalar(0.4 + 0.6 * t);
      }
    }

    if (light) {
      light.intensity = peakLight * t;
    }
  }

  function dispose() {
    const geos = new Set();
    group.traverse((obj) => {
      if (obj.isMesh && obj.geometry) geos.add(obj.geometry);
    });
    for (const g of geos) g.dispose();
    outerMat.dispose();
    coreMat.dispose();
    outlineMat.dispose();
  }

  return {
    group,
    light,
    trigger,
    update,
    dispose,
  };
}
