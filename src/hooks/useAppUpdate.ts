import { useCallback, useEffect, useRef, useState } from 'react';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Comprueba si hay una versión nueva comparando version.json con el build
 * actual. NUNCA recarga la app automáticamente: el usuario decide cuándo.
 */
export function useAppUpdate() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [newVersion, setNewVersion] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checking = useRef(false);

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    const swUrl = new URL('sw.js', document.baseURI).toString();
    void navigator.serviceWorker.register(swUrl, { updateViaCache: 'none' }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    let cancelled = false;

    const check = async () => {
      if (checking.current) return;
      checking.current = true;
      try {
        const response = await fetch(new URL('version.json', document.baseURI).toString(), { cache: 'no-store' });
        if (!response.ok) return;
        const data = (await response.json()) as { buildId?: string; version?: string };
        if (!cancelled && data.buildId && data.buildId !== __BUILD_ID__) {
          setNewVersion(data.version ?? null);
          setUpdateAvailable(true);
        }
      } catch {
        /* sin conexión o version.json ausente: se reintenta después */
      } finally {
        checking.current = false;
      }
    };

    void check();
    const interval = window.setInterval(() => void check(), CHECK_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check();
    };
    document.addEventListener('visibilitychange', onVisibility);

    // Un service worker esperando también implica nueva versión.
    void navigator.serviceWorker
      ?.getRegistration()
      .then(registration => {
        if (registration?.waiting && !cancelled) setUpdateAvailable(true);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    setUpdating(true);
    setError(null);
    try {
      // Se elimina la caché antigua: si no, el navegador podría seguir
      // sirviendo el index.html viejo que apunta a assets ya borrados (404).
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map(registration => registration.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map(key => caches.delete(key)));
      }
      const url = new URL(window.location.href);
      url.searchParams.set('v', Date.now().toString());
      window.location.replace(url.toString());
    } catch (err) {
      setError((err as Error).message);
      setUpdating(false);
    }
  }, []);

  return { updateAvailable, newVersion, updating, error, applyUpdate };
}
