import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createFlashbang, createFragGrenade } from '../game/throwableModels.js';

const canvas = document.getElementById('stage') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor('#ffffff', 1);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#ffffff');

const camera = new THREE.PerspectiveCamera(40, 1, 0.01, 20);
camera.position.set(0, 0.08, 0.48);

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.target.set(0, 0.01, 0);

scene.add(new THREE.HemisphereLight('#ffffff', '#c5d1df', 1.35));
const key = new THREE.DirectionalLight('#fff7e8', 2.0);
key.position.set(1.5, 2.5, 2.0);
scene.add(key);
const rim = new THREE.DirectionalLight('#b5dcff', 0.9);
rim.position.set(-1.5, 0.6, -1.5);
scene.add(rim);

const frag = createFragGrenade();
frag.group.position.set(-0.11, 0, 0);
frag.group.rotation.y = 0.35;
scene.add(frag.group);

const flash = createFlashbang();
flash.group.position.set(0.11, 0, 0);
flash.group.rotation.y = -0.35;
scene.add(flash.group);

function resize(): void {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function tick(): void {
  requestAnimationFrame(tick);
  controls.update();
  renderer.render(scene, camera);
}
requestAnimationFrame(tick);
