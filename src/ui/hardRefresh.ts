/**
 * Force a fresh document load without touching player preferences.
 * Service workers and Cache Storage are cleared when present; HTTP disk cache
 * cannot be cleared from page JS, so a unique query parameter busts it instead.
 */
export function buildRefreshUrl(href: string, stamp: number = Date.now()): string {
  const url = new URL(href);
  url.searchParams.set('_refresh', String(stamp));
  return url.toString();
}

type ServiceWorkerRegistry = {
  getRegistrations: () => Promise<Array<{ unregister: () => Promise<boolean> }>>;
};

export async function clearRuntimeCaches(): Promise<void> {
  try {
    const sw = typeof navigator !== 'undefined'
      ? (navigator as Navigator & { serviceWorker?: ServiceWorkerRegistry }).serviceWorker
      : undefined;
    if (sw) {
      const registrations = await sw.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
  } catch {
    // Service worker cleanup is best-effort; still force the page reload below.
  }
  try {
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
  } catch {
    // Cache Storage cleanup is best-effort as well.
  }
}

export async function hardRefreshWithCacheClear(): Promise<void> {
  await clearRuntimeCaches();
  window.location.replace(buildRefreshUrl(window.location.href));
}
