import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import { DesktopAppInfo, DesktopUpdateMeta } from '../types';

export type UpdateCheckStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'applying'
  | 'error';

const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Unregisters service workers and clears Workbox asset caches without ever
 * touching localStorage, sessionStorage, IndexedDB, cookies, or user login/data.
 */
async function clearAssetCachesAndSW(unregisterSW: boolean): Promise<void> {
  if (unregisterSW && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((reg) => reg.unregister().catch(() => false)));
    } catch {
      // ignore
    }
  }
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((name) => name !== 'google-fonts-cache' && name !== 'gstatic-fonts-cache')
          .map((name) => window.caches.delete(name).catch(() => false))
      );
    } catch {
      // ignore
    }
  }
}

export function useAppUpdate() {
  const desktop = typeof window !== 'undefined' ? window.zainDesktop : undefined;
  const isDesktop = Boolean(desktop?.isDesktop);

  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const updateSWRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const [needRefresh, setNeedRefresh] = useState(false);
  const [offlineReady, setOfflineReady] = useState(false);
  const [checkStatus, setCheckStatus] = useState<UpdateCheckStatus>('idle');
  const [dismissed, setDismissed] = useState(false);

  // Desktop (Electron + GitHub Releases) update state
  const [desktopInfo, setDesktopInfo] = useState<DesktopAppInfo | null>(null);
  const [desktopAvailable, setDesktopAvailable] = useState(false);
  const [desktopRemote, setDesktopRemote] = useState<DesktopUpdateMeta | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [updateError, setUpdateError] = useState<string>('');
  const autoTriggeredRef = useRef<string>('');

  // On Desktop (Electron), files are already served locally from disk.
  // Never run a service worker there — and actively remove any old SW/cache left by earlier builds.
  useEffect(() => {
    if (isDesktop) {
      void clearAssetCachesAndSW(true);
      return;
    }
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }

    const updateSW = registerSW({
      immediate: true,
      onNeedRefresh() {
        setNeedRefresh(true);
      },
      onOfflineReady() {
        setOfflineReady(true);
      },
      onRegisteredSW(_swUrl, registration) {
        regRef.current = registration || null;
        if (registration && navigator.onLine) {
          void registration.update().catch(() => {});
        }
      },
      onRegisterError(err) {
        console.warn('Service worker registration error:', err);
      },
    });
    updateSWRef.current = updateSW;
  }, [isDesktop]);

  // Subscribe to Electron live-update notifications from GitHub Releases
  useEffect(() => {
    if (!desktop) return;
    let active = true;
    void desktop
      .getInfo()
      .then((info) => {
        if (!active) return;
        setDesktopInfo(info);
        if (info.updateAvailable && info.remoteUpdate) {
          setDesktopAvailable(true);
          setDesktopRemote(info.remoteUpdate);
          setCheckStatus('available');
          setDismissed(false);
        }
      })
      .catch(() => {});

    const unsub = desktop.onUpdateStatus((event) => {
      if (!active) return;
      if (event.status === 'available') {
        setDesktopAvailable(true);
        setDesktopRemote(event.remote || null);
        setUpdateError('');
        setCheckStatus('available');
        setDismissed(false);
      } else if (event.status === 'downloading') {
        setCheckStatus('downloading');
        setDownloadProgress(typeof event.progress === 'number' ? event.progress : 0);
        setUpdateError('');
        setDismissed(false);
      } else if (event.status === 'applying') {
        setCheckStatus('applying');
        setDownloadProgress(100);
        setUpdateError('');
      } else if (event.status === 'up-to-date') {
        setDesktopAvailable(false);
        setDesktopRemote(null);
        setUpdateError('');
        setCheckStatus('up-to-date');
      } else if (event.status === 'error') {
        setUpdateError(event.message || 'Could not update right now.');
        setCheckStatus('error');
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [desktop]);

  useEffect(() => {
    if (!isDesktop && needRefresh) {
      setCheckStatus('available');
      setDismissed(false);
    }
  }, [isDesktop, needRefresh]);

  const checkForUpdates = useCallback(async () => {
    if (!navigator.onLine) {
      setCheckStatus('error');
      setUpdateError('Connect to the internet to check for updates.');
      return 'offline' as const;
    }
    setCheckStatus('checking');
    setUpdateError('');

    if (desktop) {
      try {
        const res = await desktop.checkForUpdates();
        if (res.status === 'available') {
          setDesktopAvailable(true);
          setDesktopRemote(res.remote || null);
          setCheckStatus('available');
          setDismissed(false);
          return 'available' as const;
        }
        if (res.status === 'up-to-date') {
          setDesktopAvailable(false);
          setDesktopRemote(null);
          setCheckStatus('up-to-date');
          return 'up-to-date' as const;
        }
        setUpdateError(res.message || 'Could not check GitHub for updates.');
        setCheckStatus('error');
        return 'error' as const;
      } catch {
        setUpdateError('Could not check GitHub for updates.');
        setCheckStatus('error');
        return 'error' as const;
      }
    }

    try {
      const reg =
        regRef.current ||
        (typeof navigator !== 'undefined' && 'serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration()
          : null);
      if (!reg) {
        setCheckStatus('up-to-date');
        return 'up-to-date' as const;
      }
      regRef.current = reg;
      await reg.update();
      if (reg.waiting || reg.installing) {
        setCheckStatus('available');
        setDismissed(false);
        return 'available' as const;
      }
      setCheckStatus('up-to-date');
      return 'up-to-date' as const;
    } catch {
      setCheckStatus('error');
      return 'error' as const;
    }
  }, [desktop]);

  // Automatically check for new versions when online, on focus, or every 15 minutes (PWA only; Electron manages its own background check too)
  useEffect(() => {
    if (isDesktop) return;
    const triggerSilentCheck = () => {
      if (!navigator.onLine) return;
      const reg = regRef.current;
      if (reg) void reg.update().catch(() => {});
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') triggerSilentCheck();
    };

    const interval = window.setInterval(triggerSilentCheck, UPDATE_CHECK_INTERVAL_MS);
    window.addEventListener('online', triggerSilentCheck);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('online', triggerSilentCheck);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [isDesktop]);

  const applyUpdate = useCallback(async () => {
    setUpdateError('');
    if (desktop) {
      setCheckStatus('downloading');
      setDownloadProgress(0);
      // Clear any stale Service Worker / Workbox asset caches BEFORE Electron swaps live-dist/
      // so even older installed desktop .exe builds immediately load the new bundle with zero restart.
      await clearAssetCachesAndSW(true);
      try {
        const res = await desktop.applyUpdate();
        if (!res.ok) {
          setUpdateError(res.message || 'Could not apply update.');
          setCheckStatus('error');
          return;
        }
        setCheckStatus('applying');
        setDownloadProgress(100);
        // Safety fallback reload in case an older desktop shell didn't force-reload the active page
        window.setTimeout(() => {
          window.location.reload();
        }, 800);
      } catch (err) {
        setUpdateError(err instanceof Error ? err.message : 'Could not apply update.');
        setCheckStatus('error');
      }
      return;
    }

    setCheckStatus('applying');
    let reloaded = false;
    const reloadOnce = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    const hasSW = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
    if (hasSW) {
      navigator.serviceWorker.addEventListener('controllerchange', reloadOnce, { once: true });
    }

    // Safety fallback so clicking Update now always loads the new version in the same window
    const fallbackTimer = window.setTimeout(() => {
      void clearAssetCachesAndSW(false).finally(reloadOnce);
    }, 2500);

    try {
      const reg =
        regRef.current ||
        (hasSW ? await navigator.serviceWorker.getRegistration().catch(() => null) : null);

      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        if (updateSWRef.current) {
          await updateSWRef.current(true);
        }
        return;
      }

      if (reg?.installing) {
        const worker = reg.installing;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed') {
            worker.postMessage({ type: 'SKIP_WAITING' });
            if (updateSWRef.current) {
              void updateSWRef.current(true);
            }
          }
        });
        return;
      }

      if (updateSWRef.current) {
        await updateSWRef.current(true);
      } else {
        window.clearTimeout(fallbackTimer);
        await clearAssetCachesAndSW(false);
        reloadOnce();
      }
    } catch {
      window.clearTimeout(fallbackTimer);
      await clearAssetCachesAndSW(false);
      reloadOnce();
    }
  }, [desktop]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, []);

  const updateAvailable = isDesktop ? desktopAvailable : needRefresh;
  const isBusyUpdating = checkStatus === 'downloading' || checkStatus === 'applying';

  // Auto-download & apply updates in-window as soon as a new release is detected,
  // preserving sessionStorage so the user stays logged in without manual restart.
  useEffect(() => {
    if (!updateAvailable || isBusyUpdating || checkStatus === 'error') return;
    const key = isDesktop
      ? desktopRemote?.buildId || desktopRemote?.shortSha || ''
      : needRefresh
        ? 'pwa-refresh'
        : '';
    if (!key || autoTriggeredRef.current === key) return;

    autoTriggeredRef.current = key;
    setDismissed(false);
    const delayMs = isDesktop ? 1800 : 2000;
    const timer = window.setTimeout(() => {
      void applyUpdate();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [updateAvailable, isBusyUpdating, checkStatus, isDesktop, desktopRemote, needRefresh, applyUpdate]);

  const versionLabel = desktopInfo
    ? `v${desktopInfo.version}${desktopInfo.shortSha ? ` · ${desktopInfo.shortSha}` : ''}`
    : '';
  const updateNotes = desktopRemote?.notes || '';
  const updateTag = desktopRemote?.shortSha || '';

  return {
    isDesktop,
    updateAvailable,
    showUpdateBanner: (updateAvailable || isBusyUpdating || (checkStatus === 'error' && Boolean(updateError) && Boolean(desktopRemote))) && !dismissed,
    offlineReady,
    checkStatus,
    downloadProgress,
    updateError,
    versionLabel,
    updateNotes,
    updateTag,
    checkForUpdates,
    applyUpdate,
    dismissUpdate,
    dismissOfflineReady,
    clearUpdateFlag: () => {
      setNeedRefresh(false);
      setDesktopAvailable(false);
    },
  };
}
