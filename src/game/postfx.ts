import * as THREE from 'three';
import { N8AOPass } from 'n8ao';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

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
 * Post-processing pipeline supporting half-resolution N8AO + UnrealBloom (Post-processing toggle)
 * and live SMAA (Anti-aliasing toggle), finished with OutputPass ACES tone mapping.
 */
export class PostFX {
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly aoPass: N8AOPass;
  private readonly viewModelPass: ViewModelPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outputPass: OutputPass;
  private readonly smaaPass: SMAAPass;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    worldScene: THREE.Scene,
    camera: THREE.Camera,
    viewModelScene: THREE.Scene,
    viewModelCamera: THREE.Camera,
  ) {
    this.composer = new EffectComposer(renderer);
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
    this.aoPass.configuration.intensity = 2.4;
    this.aoPass.configuration.color = new THREE.Color('#18212b');
    this.viewModelPass = new ViewModelPass(viewModelScene, viewModelCamera);
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.42, 1.35);
    this.outputPass = new OutputPass();
    this.smaaPass = new SMAAPass();

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.aoPass);
    this.composer.addPass(this.viewModelPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.smaaPass);
    this.composer.addPass(this.outputPass);
  }

  setWorld(scene: THREE.Scene): void {
    this.renderPass.scene = scene;
    this.aoPass.scene = scene;
  }

  setOptions(opts: { postProcessing: boolean; antiAlias: boolean }): void {
    this.renderPass.enabled = !opts.postProcessing;
    this.aoPass.enabled = opts.postProcessing;
    this.bloomPass.enabled = opts.postProcessing;
    this.smaaPass.enabled = opts.antiAlias;
  }

  setSize(width: number, height: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio);
    this.composer.setSize(width, height);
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
