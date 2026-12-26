import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import type { MapId } from './types';

const ENVIRONMENT_FILES: Record<MapId, string> = {
  'ice-arena': 'hdri/snowy_park_01_1k.hdr',
  'shipment': 'hdri/snowy_park_01_1k.hdr',
  'italian-town': 'hdri/qwantani_afternoon_puresky_1k.hdr',
  'de-castle': 'hdri/qwantani_afternoon_puresky_1k.hdr',
  'spooky-house': 'hdri/snowy_park_01_1k.hdr',
  'destiny-arena': 'hdri/snowy_park_01_1k.hdr',
};

export const ENVIRONMENT_INTENSITY: Record<MapId, number> = {
  'ice-arena': 0.85,
  'shipment': 0.95,
  'italian-town': 0.95,
  'de-castle': 0.92,
  'spooky-house': 0.55,
  'destiny-arena': 1.05,
};

export class EnvironmentLibrary {
  private readonly textures = new Map<MapId, Promise<THREE.DataTexture>>();
  private disposed = false;

  load(mapId: MapId): Promise<THREE.DataTexture> {
    const cached = this.textures.get(mapId);
    if (cached) return cached;

    const url = `${import.meta.env.BASE_URL}${ENVIRONMENT_FILES[mapId]}`;
    const promise = new RGBELoader().loadAsync(url).then((texture) => {
      if (this.disposed) {
        texture.dispose();
        throw new Error('EnvironmentLibrary was disposed');
      }
      texture.mapping = THREE.EquirectangularReflectionMapping;
      texture.colorSpace = THREE.LinearSRGBColorSpace;
      return texture;
    });
    promise.catch(() => {
      this.textures.delete(mapId);
    });
    this.textures.set(mapId, promise);
    return promise;
  }

  dispose(): void {
    this.disposed = true;
    for (const pending of this.textures.values()) {
      void pending.then((texture) => texture.dispose()).catch(() => undefined);
    }
    this.textures.clear();
  }
}
