import { describe, expect, it } from 'vitest';
import { AudioManager } from '../audio';
import { sanitizeSettings } from '../config';

describe('AudioManager headless safety', () => {
  it('accepts settings and no-ops safely without a Web Audio environment', () => {
    const audio = new AudioManager();
    const settings = sanitizeSettings({ volume: 0.5, sfxVolume: 0.6, uiVolume: 0.7, ambientVolume: 0.4 });
    expect(() => {
      audio.applySettings(settings);
      audio.unlock();
      audio.update(0.016);
      audio.shot('sniper');
      audio.shot('smg', { x: 1, y: 1, z: 1 });
      audio.footstep(true, 'ice');
      audio.footstep(false, 'snow', { x: 2, y: 0, z: 2 });
      audio.reload('shotgun', 3);
      audio.flashTinnitus(1.5);
      audio.flashbang({ x: 0, y: 0, z: 0 });
      audio.explosion({ x: 0, y: 0, z: 0 });
      audio.zombieGrowl('brute', { x: 0, y: 0, z: 0 });
      audio.uiClick();
      audio.uiToggle();
      audio.uiConfirm();
      audio.detachGame();
      audio.dispose();
    }).not.toThrow();
  });
});
