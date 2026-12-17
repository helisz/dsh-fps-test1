import * as THREE from 'three';

/**
 * Procedural Borderlands-style cel-shaded Frag Grenade & Flashbang models.
 * - Frag Grenade height: ~0.15m (center at (0, 0, 0))
 * - Flashbang height: ~0.18m (center at (0, 0, 0))
 * - 3-step hard-edged MeshToonMaterial + #111111 BackSide comic outlines
 * - Returns { group, pin, lever, dispose() } for pull-pin / fly-off-lever animations
 */

let sharedGradient = null;
let sharedOutlineMat = null;

function getToonGradient() {
  if (!sharedGradient) {
    const data = new Uint8Array([82, 168, 250]);
    const tex = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    tex.minFilter = THREE.NearestFilter;
    tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    sharedGradient = tex;
  }
  return sharedGradient;
}

function getOutlineMat() {
  if (!sharedOutlineMat) {
    sharedOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x111111,
      side: THREE.BackSide,
    });
  }
  return sharedOutlineMat;
}

function toonMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({
    color,
    gradientMap: getToonGradient(),
    ...opts,
  });
}

function addPart(parent, geo, mat, x = 0, y = 0, z = 0, opts = {}) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (opts.rx) mesh.rotation.x = opts.rx;
  if (opts.ry) mesh.rotation.y = opts.ry;
  if (opts.rz) mesh.rotation.z = opts.rz;
  if (opts.sx !== undefined || opts.sy !== undefined || opts.sz !== undefined) {
    mesh.scale.set(opts.sx ?? 1, opts.sy ?? 1, opts.sz ?? 1);
  }
  mesh.castShadow = opts.shadow !== false;
  mesh.receiveShadow = opts.shadow !== false;

  const outlineScale = opts.outline ?? 1.08;
  if (outlineScale > 1) {
    const outline = new THREE.Mesh(geo, getOutlineMat());
    outline.scale.setScalar(outlineScale);
    outline.castShadow = false;
    outline.receiveShadow = false;
    outline.userData.isOutline = true;
    mesh.add(outline);
  }
  parent.add(mesh);
  return mesh;
}

let fragBandTex = null;
let flashWarnTex = null;

/** Orange hazard band with black/yellow diagonal stripes, white skull, and tally marks. */
function getFragBandTexture() {
  if (fragBandTex) return fragBandTex;
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Base bright tactical orange (#D96B27)
  ctx.fillStyle = '#D96B27';
  ctx.fillRect(0, 0, w, h);

  // Subtle grime & top/bottom ink borders
  ctx.fillStyle = '#181818';
  ctx.fillRect(0, 0, w, 9);
  ctx.fillRect(0, h - 9, w, 9);

  // Left half: bold black & yellow diagonal hazard stripes
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 9, 250, h - 18);
  ctx.clip();
  ctx.fillStyle = '#F2B830';
  ctx.fillRect(0, 9, 250, h - 18);
  ctx.fillStyle = '#1A1C1F';
  for (let x = -120; x < 300; x += 48) {
    ctx.beginPath();
    ctx.moveTo(x, h);
    ctx.lineTo(x + 24, h);
    ctx.lineTo(x + 76, 0);
    ctx.lineTo(x + 52, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // White cartoon skull icon
  const sx = 326;
  const sy = 56;
  ctx.fillStyle = '#F7F2E8';
  ctx.beginPath();
  ctx.arc(sx, sy, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(sx - 13, sy + 12, 26, 17);
  // Eye sockets & nose
  ctx.fillStyle = '#D96B27';
  ctx.beginPath();
  ctx.arc(sx - 9, sy + 1, 5.5, 0, Math.PI * 2);
  ctx.arc(sx + 9, sy + 1, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(sx, sy + 7);
  ctx.lineTo(sx - 4, sy + 15);
  ctx.lineTo(sx + 4, sy + 15);
  ctx.closePath();
  ctx.fill();
  // Teeth gaps
  ctx.strokeStyle = '#D96B27';
  ctx.lineWidth = 2.5;
  for (const tx of [-6, 0, 6]) {
    ctx.beginPath();
    ctx.moveTo(sx + tx, sy + 21);
    ctx.lineTo(sx + tx, sy + 30);
    ctx.stroke();
  }

  // White tally marks (4 vertical + 1 diagonal slash)
  ctx.strokeStyle = '#F7F2E8';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  const tx0 = 392;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(tx0 + i * 11, 36);
    ctx.lineTo(tx0 + i * 11 - 2, 88);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(tx0 - 6, 76);
  ctx.lineTo(tx0 + 42, 46);
  ctx.stroke();

  // Weathering scuffs
  ctx.fillStyle = 'rgba(26, 22, 18, 0.28)';
  ctx.fillRect(252, 14, 16, 8);
  ctx.fillRect(455, 86, 28, 12);
  ctx.fillRect(18, 92, 22, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  tex.userData.keep = true;
  tex.userData.shared = true;
  fragBandTex = tex;
  return tex;
}

/** Silver-white upper collar with yellow warning triangle & exclamation mark. */
function getFlashWarnTexture() {
  if (flashWarnTex) return flashWarnTex;
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#CFD6DE';
  ctx.fillRect(0, 0, w, h);

  // Scuffed metal shading bands
  ctx.fillStyle = '#9BA4AE';
  ctx.fillRect(0, 0, w, 12);
  ctx.fillRect(0, h - 14, w, 14);
  ctx.fillStyle = 'rgba(72, 78, 86, 0.35)';
  ctx.fillRect(170, 68, 70, 26);
  ctx.fillRect(360, 22, 54, 20);

  // Two yellow hazard triangles opposite each other so visible from any angle
  for (const cx of [110, 366]) {
    ctx.beginPath();
    ctx.moveTo(cx, 22);
    ctx.lineTo(cx - 32, 86);
    ctx.lineTo(cx + 32, 86);
    ctx.closePath();
    ctx.fillStyle = '#F5C42F';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#181818';
    ctx.stroke();

    // Exclamation mark
    ctx.fillStyle = '#181818';
    ctx.fillRect(cx - 3.5, 42, 7, 22);
    ctx.beginPath();
    ctx.arc(cx, 74, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  tex.userData.keep = true;
  tex.userData.shared = true;
  flashWarnTex = tex;
  return tex;
}

/**
 * Builds the shared top fuse head + spoon lever + pull-ring pin assembly.
 * Origin is the base of the fuse neck at (0, neckY, 0).
 */
function buildFuseAssembly(parent, neckY, leverLength, metalMat, metalDarkMat, metalLightMat) {
  // Cylindrical collar
  addPart(parent, new THREE.CylinderGeometry(0.017, 0.02, 0.014, 10), metalMat, 0, neckY + 0.006, 0, {
    outline: 1.09,
  });

  // Blocky fuse head
  addPart(parent, new THREE.BoxGeometry(0.036, 0.024, 0.024), metalMat, 0.002, neckY + 0.022, 0, {
    outline: 1.08,
  });
  // Top striker cap & hinge knuckle on the left
  addPart(parent, new THREE.BoxGeometry(0.04, 0.008, 0.026), metalLightMat, 0.002, neckY + 0.035, 0, {
    outline: 1.08,
  });
  addPart(
    parent,
    new THREE.CylinderGeometry(0.0065, 0.0065, 0.028, 8),
    metalDarkMat,
    -0.018,
    neckY + 0.032,
    0,
    { rx: Math.PI / 2, outline: 1.09 },
  );

  // Curved spoon lever (ExtrudeGeometry) attached to right side of fuse head
  const leverGroup = new THREE.Group();
  leverGroup.name = 'lever';
  leverGroup.position.set(0.016, neckY + 0.032, 0);
  parent.add(leverGroup);

  const shape = new THREE.Shape();
  shape.moveTo(0, 0.004);
  shape.lineTo(0.016, 0.0);
  shape.lineTo(0.032, -0.026);
  shape.lineTo(0.036, -leverLength);
  shape.lineTo(0.026, -leverLength - 0.006);
  shape.lineTo(0.022, -0.026);
  shape.lineTo(0.009, -0.006);
  shape.lineTo(0, -0.004);
  shape.closePath();

  const leverGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: false,
  });
  leverGeo.translate(0, 0, -0.007);
  addPart(leverGroup, leverGeo, metalDarkMat, 0, 0, 0, { outline: 1.08 });

  // Pull-ring safety pin (TorusGeometry) on the front-right side
  const pinGroup = new THREE.Group();
  pinGroup.name = 'pin';
  pinGroup.position.set(0.02, neckY + 0.02, 0.014);
  parent.add(pinGroup);

  // Cotter pin shaft
  addPart(pinGroup, new THREE.CylinderGeometry(0.0025, 0.0025, 0.022, 6), metalLightMat, -0.004, 0, -0.006, {
    rx: Math.PI / 2,
    outline: 1.1,
  });
  // Metal pull ring
  addPart(pinGroup, new THREE.TorusGeometry(0.016, 0.0032, 8, 16), metalLightMat, 0.012, -0.006, 0.006, {
    rx: 0.25,
    ry: -0.45,
    outline: 1.1,
  });

  return { pin: pinGroup, lever: leverGroup };
}

/**
 * Builds the cartoon cel-shaded pineapple Frag Grenade (~0.15m tall, centered at (0, 0, 0)).
 */
export function createFragGrenade() {
  const group = new THREE.Group();
  group.name = 'fragGrenade';

  const oliveMat = toonMat('#7B7857');
  const oliveDarkMat = toonMat('#5A583E');
  const metalMat = toonMat('#4D5156');
  const metalDarkMat = toonMat('#363A3F');
  const metalLightMat = toonMat('#8C949E');
  const bandTex = getFragBandTexture();
  const bandMat = toonMat(bandTex ? '#FFFFFF' : '#D96B27', bandTex ? { map: bandTex } : {});

  // Core rounded pineapple shell
  addPart(group, new THREE.SphereGeometry(0.044, 12, 10), oliveDarkMat, 0, -0.012, 0, {
    sx: 1.0,
    sy: 1.18,
    sz: 1.0,
    outline: 1.07,
  });

  // Upper & lower segmented pineapple fragmentation blocks (2 rings of 8 chunky tiles)
  const tileGeo = new THREE.BoxGeometry(0.022, 0.022, 0.014);
  const rows = [
    { y: 0.016, r: 0.04, tilt: -0.22 },
    { y: -0.036, r: 0.039, tilt: 0.24 },
  ];
  for (const row of rows) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const tile = addPart(
        group,
        tileGeo,
        oliveMat,
        Math.cos(a) * row.r,
        row.y,
        Math.sin(a) * row.r,
        { ry: -a + Math.PI / 2, outline: 1.07 },
      );
      tile.rotateX(row.tilt);
    }
  }

  // Tapered upper shoulder cap & bottom base plug
  addPart(group, new THREE.CylinderGeometry(0.02, 0.038, 0.016, 10), oliveMat, 0, 0.036, 0, {
    outline: 1.08,
  });
  addPart(group, new THREE.CylinderGeometry(0.03, 0.018, 0.012, 10), oliveDarkMat, 0, -0.058, 0, {
    outline: 1.08,
  });

  // Mid-body bright orange hazard band (#D96B27 with stripes, skull, tally marks)
  addPart(group, new THREE.CylinderGeometry(0.0485, 0.0485, 0.028, 16, 1, false), bandMat, 0, -0.01, 0, {
    outline: 1.07,
  });

  // Top fuse assembly + curved spoon lever + pull ring
  const { pin, lever } = buildFuseAssembly(group, 0.042, 0.095, metalMat, metalDarkMat, metalLightMat);

  function dispose() {
    const geos = new Set();
    group.traverse((obj) => {
      if (obj.isMesh && obj.geometry && !obj.geometry.userData?.shared) geos.add(obj.geometry);
    });
    for (const g of geos) g.dispose();
    oliveMat.dispose();
    oliveDarkMat.dispose();
    metalMat.dispose();
    metalDarkMat.dispose();
    metalLightMat.dispose();
    bandMat.dispose();
  }

  return { group, pin, lever, dispose };
}

/**
 * Builds the cartoon cel-shaded Flashbang (~0.18m tall, centered at (0, 0, 0))
 * with glowing #33F0FF cyan energy core ring and vertical exhaust ports.
 */
export function createFlashbang() {
  const group = new THREE.Group();
  group.name = 'flashbang';

  const metalMat = toonMat('#4D5156');
  const metalDarkMat = toonMat('#2A2D32');
  const metalLightMat = toonMat('#8E96A0');
  const portDarkMat = toonMat('#181B20');
  const cyanGlowMat = new THREE.MeshBasicMaterial({
    color: '#33F0FF',
    toneMapped: false,
  });
  const warnTex = getFlashWarnTexture();
  const warnBandMat = toonMat(warnTex ? '#FFFFFF' : '#D2D8DF', warnTex ? { map: warnTex } : {});

  // Slender main cylindrical metal body
  addPart(group, new THREE.CylinderGeometry(0.032, 0.032, 0.132, 14), metalMat, 0, -0.008, 0, {
    outline: 1.07,
  });

  // Upper silver-white warning collar with yellow exclamation triangle
  addPart(group, new THREE.CylinderGeometry(0.0345, 0.0345, 0.022, 14), warnBandMat, 0, 0.04, 0, {
    outline: 1.07,
  });

  // Top shoulder bevel & small perimeter bolts
  addPart(group, new THREE.CylinderGeometry(0.022, 0.034, 0.012, 12), metalDarkMat, 0, 0.056, 0, {
    outline: 1.08,
  });
  const boltGeo = new THREE.BoxGeometry(0.007, 0.007, 0.007);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    addPart(group, boltGeo, metalLightMat, Math.cos(a) * 0.027, 0.054, Math.sin(a) * 0.027, {
      ry: -a,
      outline: 1.0,
      shadow: false,
    });
  }

  // Vertical flash exhaust ports around upper-mid barrel
  const portGeo = new THREE.BoxGeometry(0.009, 0.032, 0.006);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addPart(group, portGeo, portDarkMat, Math.cos(a) * 0.0315, 0.01, Math.sin(a) * 0.0315, {
      ry: -a + Math.PI / 2,
      outline: 1.0,
      shadow: false,
    });
  }

  // Core signature: glowing cyan-blue energy band (#33F0FF)
  addPart(group, new THREE.CylinderGeometry(0.0348, 0.0348, 0.022, 16), cyanGlowMat, 0, -0.022, 0, {
    outline: 1.06,
    shadow: false,
  });

  // Thick reinforced metal guard clamps bridging over the lower edge of the cyan ring
  addPart(group, new THREE.CylinderGeometry(0.0365, 0.0365, 0.014, 14), metalLightMat, 0, -0.038, 0, {
    outline: 1.07,
  });
  const clampGeo = new THREE.BoxGeometry(0.012, 0.024, 0.008);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    addPart(group, clampGeo, metalLightMat, Math.cos(a) * 0.036, -0.034, Math.sin(a) * 0.036, {
      ry: -a + Math.PI / 2,
      outline: 1.08,
    });
  }

  // Heavy lower base cap with notched rim
  addPart(group, new THREE.CylinderGeometry(0.0355, 0.033, 0.02, 12), metalDarkMat, 0, -0.068, 0, {
    outline: 1.07,
  });

  // Top fuse assembly + curved spoon lever + pull ring
  const { pin, lever } = buildFuseAssembly(group, 0.06, 0.11, metalMat, metalDarkMat, metalLightMat);

  function dispose() {
    const geos = new Set();
    group.traverse((obj) => {
      if (obj.isMesh && obj.geometry && !obj.geometry.userData?.shared) geos.add(obj.geometry);
    });
    for (const g of geos) g.dispose();
    metalMat.dispose();
    metalDarkMat.dispose();
    metalLightMat.dispose();
    portDarkMat.dispose();
    cyanGlowMat.dispose();
    warnBandMat.dispose();
  }

  return { group, pin, lever, dispose };
}
