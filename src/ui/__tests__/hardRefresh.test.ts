import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRefreshUrl, clearRuntimeCaches } from '../hardRefresh';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('hard refresh cache clearing', () => {
  it('adds/replaces a cache-busting query parameter while preserving existing params and hash', () => {
    const url = buildRefreshUrl('https://example.com/frostbite/?debug=1&touch=1#play', 123456);
    expect(url).toBe('https://example.com/frostbite/?debug=1&touch=1&_refresh=123456#play');
    expect(buildRefreshUrl(url, 789)).toContain('_refresh=789');
    expect(buildRefreshUrl(url, 789).match(/_refresh=/g)).toHaveLength(1);
  });

  it('unregisters service workers and deletes every Cache Storage bucket', async () => {
    const unregister = vi.fn(async () => true);
    const getRegistrations = vi.fn(async () => [{ unregister }]);
    const keys = vi.fn(async () => ['static-v1', 'runtime-v2']);
    const del = vi.fn(async () => true);
    vi.stubGlobal('navigator', { serviceWorker: { getRegistrations } });
    vi.stubGlobal('caches', { keys, delete: del });
    await clearRuntimeCaches();
    expect(getRegistrations).toHaveBeenCalledOnce();
    expect(unregister).toHaveBeenCalledOnce();
    expect(keys).toHaveBeenCalledOnce();
    expect(del).toHaveBeenCalledWith('static-v1');
    expect(del).toHaveBeenCalledWith('runtime-v2');
  });

  it('still resolves when cache clearing APIs reject or are absent', async () => {
    vi.stubGlobal('navigator', {
      serviceWorker: {
        getRegistrations: vi.fn(async () => [
          { unregister: vi.fn(async () => { throw new Error('no'); }) },
        ]),
      },
    });
    vi.stubGlobal('caches', { keys: vi.fn(async () => { throw new Error('blocked'); }) });
    await expect(clearRuntimeCaches()).resolves.toBeUndefined();
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('caches', undefined);
    await expect(clearRuntimeCaches()).resolves.toBeUndefined();
  });
});
