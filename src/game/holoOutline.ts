import * as THREE from 'three';

/**
 * Screen-space silhouette outline for enemies highlighted through a holo sight.
 * Renders only the masked enemy meshes to a half-resolution target, then draws
 * an amber edge glow over the final frame (works with or without post-FX).
 */
export class HoloOutlineRenderer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly maskTarget: THREE.WebGLRenderTarget;
  private readonly maskMaterial: THREE.MeshBasicMaterial;
  private readonly overlayScene = new THREE.Scene();
  private readonly overlayCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly overlayMaterial: THREE.ShaderMaterial;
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
          float maxOuter = 0.0;
          float minInner = 1.0;
          for (int i = 0; i < 12; i++) {
            float a = float(i) * 0.5235987756;
            vec2 dir = vec2(cos(a), sin(a));
            float s1 = texture2D(tMask, vUv + dir * uTexel * 1.35).r;
            float s2 = texture2D(tMask, vUv + dir * uTexel * 2.6).r;
            maxOuter = max(maxOuter, max(s1, s2));
            minInner = min(minInner, min(s1, s2));
          }
          float outerEdge = max(0.0, maxOuter - center);
          float innerEdge = center * max(0.0, 1.0 - minInner);
          float edge = max(smoothstep(0.04, 0.42, outerEdge), smoothstep(0.06, 0.55, innerEdge) * 0.85);
          vec3 col = uColor * (1.05 + 0.25 * edge);
          gl_FragColor = vec4(col, edge * uStrength);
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

  resize(width: number, height: number): void {
    this.width = Math.max(2, Math.round(width));
    this.height = Math.max(2, Math.round(height));
    const mw = Math.max(64, Math.floor(this.width * 0.5));
    const mh = Math.max(64, Math.floor(this.height * 0.5));
    this.maskTarget.setSize(mw, mh);
    this.overlayMaterial.uniforms.uTexel.value.set(1 / mw, 1 / mh);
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
    const prevClearColor = renderer.getClearColor(new THREE.Color());
    const prevClearAlpha = renderer.getClearAlpha();

    try {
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
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      renderer.setRenderTarget(prevTarget);
    }

    const target = prevTarget ?? null;
    renderer.setRenderTarget(target);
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
