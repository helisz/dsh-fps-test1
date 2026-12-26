import * as THREE from 'three';
import { N8AOPass } from 'n8ao';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import type { MapId } from './types';

/**
 * Lightweight linear-space Destiny 2-inspired color grading:
 * - Soft-knee highlight roll-off to eliminate harsh white clipping
 * - Subtle cool-shadow / warm-highlight split toning
 * - Restrained saturation and ultra-light vignette
 */
const COLOR_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uSaturation: { value: 0.93 },
    uShadowTint: { value: new THREE.Color('#eef4fa') },
    uHighlightTint: { value: new THREE.Color('#fff7eb') },
    uVignette: { value: 0.09 },
    uKnee: { value: 0.85 },
    uKneeStrength: { value: 0.38 },
    uShadowLift: { value: 0.012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uVignette;
    uniform float uKnee;
    uniform float uKneeStrength;
    uniform float uShadowLift;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(texel.rgb, vec3(0.0));

      // Gentle shadow lift so dark corners retain readable detail instead of crushing to black.
      col = col + uShadowLift * (1.0 - smoothstep(0.0, 0.25, col));

      // Soft-knee highlight compression in linear space to prevent eye-searing bright spots.
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      if (luma > uKnee) {
        float excess = luma - uKnee;
        float compressed = uKnee + excess / (1.0 + excess * uKneeStrength);
        col *= compressed / max(luma, 1e-4);
        luma = compressed;
      }

      // Subtle split-toning: cool slate shadows, warm ivory highlights.
      float hiMask = smoothstep(0.32, 1.15, luma);
      vec3 tint = mix(uShadowTint, uHighlightTint, hiMask);
      col *= mix(vec3(1.0), tint, 0.55);

      // Restrained cinematic saturation.
      float finalLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(finalLuma), col, uSaturation);

      // Ultra-light edge vignette to anchor focus on the reticle.
      vec2 centered = vUv - 0.5;
      float vig = smoothstep(0.38, 0.92, length(centered) * 1.35);
      col *= 1.0 - vig * uVignette;

      gl_FragColor = vec4(col, texel.a);
    }
  `,
};

/**
 * Ultra-light 5-tap Contrast Adaptive Sharpening (CAS) in sRGB space:
 * restores crisp weapon silhouettes and texture micro-detail without ringing halos.
 */
const SHARPEN_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTexelSize: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uSharpness: { value: 0.42 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexelSize;
    uniform float uSharpness;
    varying vec2 vUv;

    void main() {
      vec4 center = texture2D(tDiffuse, vUv);
      vec3 c = center.rgb;
      vec3 n = texture2D(tDiffuse, vUv + vec2(0.0, uTexelSize.y)).rgb;
      vec3 s = texture2D(tDiffuse, vUv - vec2(0.0, uTexelSize.y)).rgb;
      vec3 e = texture2D(tDiffuse, vUv + vec2(uTexelSize.x, 0.0)).rgb;
      vec3 w = texture2D(tDiffuse, vUv - vec2(uTexelSize.x, 0.0)).rgb;

      vec3 mn = min(c, min(min(n, s), min(e, w)));
      vec3 mx = max(c, max(max(n, s), max(e, w)));
      // Contrast-adaptive weight: dampens sharpening on high-contrast edges to avoid halos.
      vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, vec3(1e-4)), 0.0, 1.0);
      amp = sqrt(amp);
      vec3 weight = -amp * (0.14 * uSharpness);
      vec3 sharpened = (c + (n + s + e + w) * weight) / (1.0 + 4.0 * weight);

      gl_FragColor = vec4(clamp(sharpened, 0.0, 1.0), center.a);
    }
  `,
};

/** Draws the first-person weapon scene over the world buffer after the depth buffer has been cleared. */
class ViewModelPass extends Pass {
  constructor(
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.Camera,
  ) {
    super();
    this.needsSwap = false;
  }

  override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(this.renderToScreen ? null : readBuffer);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = autoClear;
  }
}

/**
 * Post-processing pipeline supporting WebGL2 4x MSAA, half-resolution N8AO + UnrealBloom,
 * crisp post-bloom first-person viewmodel, optional Destiny-style color grading, OutputPass
 * ACES tone mapping, sRGB fallback SMAA, and lightweight CAS sharpening.
 */
export class PostFX {
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly aoPass: N8AOPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly viewModelPass: ViewModelPass;
  private readonly colorGradePass: ShaderPass;
  private readonly outputPass: OutputPass;
  private readonly smaaPass: SMAAPass;
  private readonly sharpenPass: ShaderPass;
  private readonly msaaActive: boolean;
  private postProcessingEnabled = false;
  private gradingEnabled = false;
  private castleStyle = false;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    worldScene: THREE.Scene,
    camera: THREE.Camera,
    viewModelScene: THREE.Scene,
    viewModelCamera: THREE.Camera,
  ) {
    const isWebGL2 = renderer.capabilities.isWebGL2;
    this.msaaActive = isWebGL2;
    const renderTarget = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: isWebGL2 ? 4 : 0,
    });
    this.composer = new EffectComposer(renderer, renderTarget);
    this.renderPass = new RenderPass(worldScene, camera);
    this.renderPass.enabled = false;
    this.aoPass = new N8AOPass(worldScene, camera, 1, 1);
    this.aoPass.setQualityMode('Low');
    this.aoPass.configuration.gammaCorrection = false;
    // The world has many small transparent effects; keep AO single-pass for speed.
    this.aoPass.configuration.transparencyAware = false;
    this.aoPass.configuration.halfRes = true;
    this.aoPass.configuration.distanceFalloff = 1.0;
    this.aoPass.configuration.aoRadius = 1.05;
    this.aoPass.configuration.intensity = 1.15;
    this.aoPass.configuration.color = new THREE.Color('#1d2733');
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.34, 1.7);
    this.viewModelPass = new ViewModelPass(viewModelScene, viewModelCamera);
    this.colorGradePass = new ShaderPass(COLOR_GRADE_SHADER);
    this.colorGradePass.enabled = false;
    this.outputPass = new OutputPass();
    this.smaaPass = new SMAAPass();
    this.sharpenPass = new ShaderPass(SHARPEN_SHADER);
    this.sharpenPass.enabled = false;

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.aoPass);
    this.composer.addPass(this.bloomPass);
    // Draw the first-person weapon after world bloom so optics and receivers stay sharp.
    this.composer.addPass(this.viewModelPass);
    this.composer.addPass(this.colorGradePass);
    this.composer.addPass(this.outputPass);
    // Fallback SMAA runs after OutputPass in perceptual sRGB space when WebGL2 MSAA is unavailable.
    this.composer.addPass(this.smaaPass);
    this.composer.addPass(this.sharpenPass);
  }

  setWorld(scene: THREE.Scene): void {
    this.renderPass.scene = scene;
    this.aoPass.scene = scene;
  }

  setColorGrading(enabled: boolean): void {
    this.gradingEnabled = enabled;
    this.colorGradePass.enabled = this.postProcessingEnabled && enabled;
  }

  /** Per-map look preset; de-castle gets richer AO, golden-hour grading and soft bloom. */
  setMapStyle(mapId: MapId): void {
    const castle = mapId === 'de-castle';
    this.castleStyle = castle;
    this.bloomPass.enabled = this.postProcessingEnabled && !castle;
    this.aoPass.configuration.intensity = castle ? 1.38 : 1.15;
    this.aoPass.configuration.aoRadius = castle ? 1.28 : 1.05;
    this.aoPass.configuration.color.set(castle ? '#141d27' : '#1d2733');
    this.bloomPass.threshold = castle ? 4.2 : 1.7;
    this.bloomPass.strength = castle ? 0.26 : 0.16;
    this.bloomPass.radius = castle ? 0.46 : 0.34;
    const u = this.colorGradePass.uniforms;
    u.uSaturation.value = castle ? 1.03 : 0.93;
    u.uVignette.value = castle ? 0.13 : 0.09;
    u.uKnee.value = castle ? 0.86 : 0.85;
    u.uKneeStrength.value = castle ? 0.42 : 0.38;
    u.uShadowLift.value = castle ? 0.016 : 0.012;
    (u.uShadowTint.value as THREE.Color).set(castle ? '#eaf1fb' : '#eef4fa');
    (u.uHighlightTint.value as THREE.Color).set(castle ? '#fff0da' : '#fff7eb');
    this.sharpenPass.uniforms.uSharpness.value = castle ? 0.34 : 0.42;
  }

  setOptions(opts: { postProcessing: boolean; antiAlias: boolean }): void {
    this.postProcessingEnabled = opts.postProcessing;
    this.renderPass.enabled = !opts.postProcessing;
    this.aoPass.enabled = opts.postProcessing;
    // Castle uses additive glow sprites/halos instead of screen bloom: the low-res
    // stone/banner albedo under strong sunlight clips into large bloom blobs.
    this.bloomPass.enabled = opts.postProcessing && !this.castleStyle;
    this.colorGradePass.enabled = opts.postProcessing && this.gradingEnabled;
    // Hardware 4x MSAA keeps silhouettes crisp without SMAA's slight softening; fall back to SMAA on WebGL1.
    this.smaaPass.enabled = opts.antiAlias && !this.msaaActive;
    this.sharpenPass.enabled = opts.postProcessing;
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
    const pw = Math.max(1, width * pixelRatio);
    const ph = Math.max(1, height * pixelRatio);
    (this.sharpenPass.uniforms.uTexelSize.value as THREE.Vector2).set(1 / pw, 1 / ph);
  }

  render(showViewModel: boolean): void {
    this.viewModelPass.enabled = showViewModel;
    const autoClear = this.renderer.autoClear;
    this.renderer.autoClear = true;
    this.composer.render();
    this.renderer.autoClear = autoClear;
  }

  dispose(): void {
    for (const pass of this.composer.passes) {
      const disposable = pass as unknown as { dispose?: () => void };
      disposable.dispose?.();
    }
    this.composer.dispose();
  }
}
