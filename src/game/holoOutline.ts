import * as THREE from 'three';

/**
 * Screen-space 1px silhouette outline for enemies highlighted through a holo sight.
 * Renders only the masked enemy meshes to a CSS-resolution target, then draws a
 * single-pixel amber edge over the final frame (works with or without post-FX).
 */
export class HoloOutlineRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly maskTarget: THREE.WebGLRenderTarget;
  private readonly maskMaterial: THREE.MeshBasicMaterial;
  private readonly overlayScene = new THREE.Scene();
  private readonly overlayCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly overlayMaterial: THREE.ShaderMaterial;
  private readonly clearColor = new THREE.Color();
  private width = 1;
  private height = 1;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.maskTarget = new THREE.WebGLRenderTarget(256, 144, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.maskMaterial = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    this.overlayMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tMask: { value: this.maskTarget.texture },
        uTexel: { value: new THREE.Vector2(1 / 256, 1 / 144) },
        uColor: { value: new THREE.Color('#ffcf4a') },
        uStrength: { value: 1 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D tMask;
        uniform vec2 uTexel;
        uniform vec3 uColor;
        uniform float uStrength;
        varying vec2 vUv;
        void main() {
          float center = texture2D(tMask, vUv).r;
          float left = texture2D(tMask, vUv - vec2(uTexel.x, 0.0)).r;
          float right = texture2D(tMask, vUv + vec2(uTexel.x, 0.0)).r;
          float up = texture2D(tMask, vUv - vec2(0.0, uTexel.y)).r;
          float down = texture2D(tMask, vUv + vec2(0.0, uTexel.y)).r;
          float maxNeighbor = max(max(left, right), max(up, down));
          // Pure 1px outer outline only.
          float edge = smoothstep(0.28, 0.72, maxNeighbor * (1.0 - center));
          gl_FragColor = vec4(uColor * (1.05 + 0.15 * edge), edge * uStrength);
          #include <colorspace_fragment>
        }
      `,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      blending: THREE.NormalBlending,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.overlayMaterial);
    quad.frustumCulled = false;
    this.overlayScene.add(quad);
  }

  /** Compile the overlay and skinned mask shaders during menu/loading instead of first ADS. */
  warmup(camera: THREE.Camera): void {
    try {
      this.renderer.compile(this.overlayScene, this.overlayCamera);
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0], 3));
      geom.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
      geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4));
      geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
      const bone = new THREE.Bone();
      const mesh = new THREE.SkinnedMesh(geom, this.maskMaterial);
      mesh.bind(new THREE.Skeleton([bone]));
      const scene = new THREE.Scene();
      scene.add(mesh);
      this.renderer.compile(scene, camera);
      geom.dispose();
    } catch {
      // Best-effort warm-up only.
    }
  }

  resize(width: number, height: number): void {
    this.width = Math.max(2, Math.round(width));
    this.height = Math.max(2, Math.round(height));
    // 1:1 CSS resolution so a 1-texel edge maps to ~1 CSS pixel.
    this.maskTarget.setSize(this.width, this.height);
    this.overlayMaterial.uniforms.uTexel.value.set(1 / this.width, 1 / this.height);
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, strength: number, layer: number): void {
    const renderer = this.renderer;
    if (this.width <= 2 || this.height <= 2) {
      const size = renderer.getSize(new THREE.Vector2());
      this.resize(size.x, size.y);
    }
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    const prevBackground = scene.background;
    const prevOverride = scene.overrideMaterial;
    const prevMask = camera.layers.mask;
    const prevShadowAuto = renderer.shadowMap.autoUpdate;
    const prevShadowNeeds = renderer.shadowMap.needsUpdate;
    renderer.getClearColor(this.clearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    try {
      // Mask pass must not re-render the world's shadow maps: main render already did it this frame.
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(this.maskTarget);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, true);
      scene.background = null;
      scene.overrideMaterial = this.maskMaterial;
      camera.layers.mask = 1 << layer;
      renderer.render(scene, camera);
    } finally {
      scene.background = prevBackground;
      scene.overrideMaterial = prevOverride;
      camera.layers.mask = prevMask;
      renderer.shadowMap.autoUpdate = prevShadowAuto;
      renderer.shadowMap.needsUpdate = prevShadowNeeds;
      renderer.setClearColor(this.clearColor, prevClearAlpha);
      renderer.setRenderTarget(prevTarget ?? null);
    }

    renderer.autoClear = false;
    this.overlayMaterial.uniforms.uStrength.value = strength;
    renderer.render(this.overlayScene, this.overlayCamera);
    renderer.autoClear = prevAutoClear;
  }

  dispose(): void {
    this.maskTarget.dispose();
    this.maskMaterial.dispose();
    this.overlayMaterial.dispose();
    const quad = this.overlayScene.children[0] as THREE.Mesh | undefined;
    quad?.geometry.dispose();
  }
}
