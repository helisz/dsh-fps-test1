import { useCallback, useEffect, useState } from 'react';

type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

function currentFullscreenElement(): Element | null {
  if (typeof document === 'undefined') return null;
  const doc = document as FullscreenDocument;
  return document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

function canUseFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement as FullscreenElement;
  return typeof root.requestFullscreen === 'function' || typeof root.webkitRequestFullscreen === 'function';
}

export function useFullscreen(): {
  supported: boolean;
  isFullscreen: boolean;
  toggle: () => Promise<void>;
} {
  const [supported] = useState(() => canUseFullscreen());
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(currentFullscreenElement()));

  useEffect(() => {
    const sync = () => setIsFullscreen(Boolean(currentFullscreenElement()));
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync as EventListener);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync as EventListener);
    };
  }, []);

  const toggle = useCallback(async () => {
    try {
      if (currentFullscreenElement()) {
        const doc = document as FullscreenDocument;
        if (typeof document.exitFullscreen === 'function') await document.exitFullscreen();
        else await doc.webkitExitFullscreen?.();
      } else {
        const root = document.documentElement as FullscreenElement;
        if (typeof root.requestFullscreen === 'function') {
          await root.requestFullscreen({ navigationUI: 'hide' });
        } else {
          await root.webkitRequestFullscreen?.();
        }
      }
    } catch {
      // Browsers can reject fullscreen (permissions, embedded frame, iOS); the game stays playable.
    }
  }, []);

  return { supported, isFullscreen, toggle };
}
