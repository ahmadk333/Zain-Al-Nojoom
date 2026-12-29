import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { DesktopAppInfo, DesktopUpdateMeta } from '../types';

export type UpdateCheckStatus =
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'available'
  | 'downloading'
  | 'applying'
  | 'error';

const UPDATE_CHECK_INTERVAL_MS = 15 * 60 * 1000;

export function useAppUpdate() {
  const desktop = typeof window !== 'undefined' ? window.zainDesktop : undefined;
  const isDesktop = Boolean(desktop?.isDesktop);

  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const [checkStatus, setCheckStatus] = useState<UpdateCheckStatus>('idle');
  const [dismissed, setDismissed] = useState(false);

  // Desktop (Electron + GitHub Releases) update state
  const [desktopInfo, setDesktopInfo] = useState<DesktopAppInfo | null>(null);
  const [desktopAvailable, setDesktopAvailable] = useState(false);
  const [desktopRemote, setDesktopRemote] = useState<DesktopUpdateMeta | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [updateError, setUpdateError] = useState<string>('');

  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      regRef.current = registration || null;
      if (registration && !isDesktop && navigator.onLine) {
        void registration.update().catch(() => {});
      }
    },
    onRegisterError(err) {
      if (!isDesktop) {
        console.warn('Service worker registration error:', err);
      }
    },
  });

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
      const res = await desktop.applyUpdate();
      if (!res.ok) {
        setUpdateError(res.message || 'Could not apply update.');
        setCheckStatus('error');
      }
      return;
    }
    try {
      await updateServiceWorker(true);
    } catch {
      window.location.reload();
    }
  }, [desktop, updateServiceWorker]);

  const dismissUpdate = useCallback(() => {
    setDismissed(true);
  }, []);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, [setOfflineReady]);

  const updateAvailable = isDesktop ? desktopAvailable : needRefresh;
  const isBusyUpdating = checkStatus === 'downloading' || checkStatus === 'applying';
  const versionLabel = desktopInfo
    ? `v${desktopInfo.version}${desktopInfo.shortSha ? ` · ${desktopInfo.shortSha}` : ''}`
    : '';
  const updateNotes = desktopRemote?.notes || '';
  const updateTag = desktopRemote?.shortSha || '';

  return {
    isDesktop,
    updateAvailable,
    showUpdateBanner: (updateAvailable || isBusyUpdating) && !dismissed,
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
