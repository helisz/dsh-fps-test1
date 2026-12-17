import { useEffect, useState } from 'react';
import { detectConnectedGamepad } from '../game/gamepad';

/**
 * Tracks whether a browser gamepad is connected. Listens for hot-plug events and
 * polls once a second as a fallback (some Android browsers only expose a pad after
 * its first button press).
 */
export function useGamepadStatus(): { connected: boolean; id: string } {
  const [status, setStatus] = useState(() => detectConnectedGamepad());
  useEffect(() => {
    const update = () => {
      const next = detectConnectedGamepad();
      setStatus((prev) => (prev.connected === next.connected && prev.id === next.id ? prev : next));
    };
    update();
    window.addEventListener('gamepadconnected', update);
    window.addEventListener('gamepaddisconnected', update);
    const timer = window.setInterval(update, 500);
    return () => {
      window.removeEventListener('gamepadconnected', update);
      window.removeEventListener('gamepaddisconnected', update);
      window.clearInterval(timer);
    };
  }, []);
  return status;
}
