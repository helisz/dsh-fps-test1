import { describe, expect, it } from 'vitest';
import {
  AUTO_FIRE_STORAGE_KEY,
  autoFireModeForMap,
  defaultAutoFireByMode,
  parseAutoFireByMode,
  readAutoFireByMode,
  writeAutoFireByMode,
  type AutoFireByMode,
} from '../autoFirePrefs';

function memoryStorage(seed: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(seed));
  return {
    data,
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}

describe('per-mode auto-fire preferences', () => {
  it('maps Spooky House to Zombie and TDM maps to TDM', () => {
    expect(autoFireModeForMap('spooky-house')).toBe('zombie');
    expect(autoFireModeForMap('ice-arena')).toBe('tdm');
    expect(autoFireModeForMap('shipment')).toBe('tdm');
    expect(autoFireModeForMap('italian-town')).toBe('tdm');
  });

  it('uses the legacy value for both modes when nothing is stored', () => {
    expect(readAutoFireByMode(memoryStorage(), true)).toEqual({ tdm: true, zombie: true });
    expect(readAutoFireByMode(memoryStorage(), false)).toEqual({ tdm: false, zombie: false });
    expect(defaultAutoFireByMode(true)).toEqual({ tdm: true, zombie: true });
  });

  it('stores and reads independent TDM and Zombie choices', () => {
    const storage = memoryStorage();
    writeAutoFireByMode(storage, { tdm: true, zombie: false });
    expect(storage.getItem(AUTO_FIRE_STORAGE_KEY)).toBe('{"tdm":true,"zombie":false}');
    expect(readAutoFireByMode(storage, true)).toEqual({ tdm: true, zombie: false });
    writeAutoFireByMode(storage, { tdm: true, zombie: true });
    expect(readAutoFireByMode(storage, false)).toEqual({ tdm: true, zombie: true });
  });

  it('fills missing or invalid entries from the fallback', () => {
    expect(parseAutoFireByMode('{"tdm":true}', false)).toEqual({ tdm: true, zombie: false });
    expect(parseAutoFireByMode('{"zombie":true,"tdm":"yes"}', true)).toEqual({ tdm: true, zombie: true });
    expect(parseAutoFireByMode('not json', true)).toEqual({ tdm: true, zombie: true });
    expect(parseAutoFireByMode(null, false)).toEqual({ tdm: false, zombie: false });
  });

  it('does not throw when storage is unavailable or corrupt', () => {
    expect(readAutoFireByMode(null, true)).toEqual({ tdm: true, zombie: true });
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readAutoFireByMode(broken, false)).toEqual({ tdm: false, zombie: false });
    expect(() => writeAutoFireByMode(broken, { tdm: true, zombie: true } as AutoFireByMode)).not.toThrow();
  });
});
