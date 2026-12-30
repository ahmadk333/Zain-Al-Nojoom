import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Download,
  RefreshCw,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { UpdateCheckStatus } from '../hooks/useAppUpdate';
import { daysTo } from '../lib/fleet';
import { EntityCollectionKey, RouteKey } from '../types';

interface NotificationCenterProps {
  updateAvailable: boolean;
  updateCheckStatus: UpdateCheckStatus;
  updateProgress: number;
  updateNotes: string;
  updateTag: string;
  onCheckForUpdates: () => Promise<unknown>;
  onApplyUpdate: () => Promise<void>;
  onNavigate: (route: RouteKey) => void;
  onEditEntity: (kind: EntityCollectionKey, id: string) => void;
}

interface AlertNotification {
  id: string;
  kind: 'upload' | 'expiry' | 'offline';
  severity: 'info' | 'warn' | 'bad';
  title: string;
  detail: string;
  onAction: () => void;
  actionLabel: string;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  updateAvailable,
  updateCheckStatus,
  updateProgress,
  updateNotes,
  updateTag,
  onCheckForUpdates,
  onApplyUpdate,
  onNavigate,
  onEditEntity,
}) => {
  const { branding } = useAuth();
  const { data, isOnline, driverSubmissions } = useFleet();

  const [open, setOpen] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isUpdatingNow =
    updateCheckStatus === 'downloading' || updateCheckStatus === 'applying';

  // Reset update dismissed flag if a brand-new update tag arrives or update starts
  useEffect(() => {
    if (isUpdatingNow) {
      setUpdateDismissed(false);
    }
  }, [isUpdatingNow]);

  useEffect(() => {
    setUpdateDismissed(false);
  }, [updateTag]);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const notifications = useMemo<AlertNotification[]>(() => {
    const items: AlertNotification[] = [];

    // Pending driver mobile uploads
    const pendingUploads = driverSubmissions.filter((s) => s.status === 'Pending');
    if (pendingUploads.length > 0) {
      const latest = pendingUploads[0];
      items.push({
        id: `driver-uploads-${pendingUploads.length}`,
        kind: 'upload',
        severity: 'info',
        title: `${pendingUploads.length} pending driver upload${pendingUploads.length === 1 ? '' : 's'}`,
        detail: latest
          ? `Latest: ${latest.category} from ${latest.driverName}${latest.truckPlate ? ` (${latest.truckPlate})` : ''}`
          : 'Review new photos, receipts, and documents from drivers.',
        actionLabel: 'Review',
        onAction: () => {
          onNavigate('driver-uploads');
          setOpen(false);
        },
      });
    }

    // Truck & Driver document expiry alerts (expired or <= 30 days)
    for (const t of data.trucks) {
      const checks: Array<{ field: 'istimara' | 'fahas'; label: string }> = [
        { field: 'istimara', label: 'Istimara' },
        { field: 'fahas', label: 'Fahas' },
      ];
      for (const c of checks) {
        const val = t[c.field];
        const days = daysTo(val);
        if (days !== null && days <= 30) {
          const expired = days < 0;
          items.push({
            id: `truck-${t.id}-${c.field}-${val}`,
            kind: 'expiry',
            severity: expired ? 'bad' : 'warn',
            title: `${t.plate} · ${c.label} ${expired ? 'expired' : `due in ${days}d`}`,
            detail: expired
              ? `Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ago (${val}).`
              : `Expiry date: ${val}.`,
            actionLabel: 'Open truck',
            onAction: () => {
              onEditEntity('trucks', t.id);
              setOpen(false);
            },
          });
        }
      }
    }

    for (const d of data.drivers) {
      const checks: Array<{ field: 'iqamaExpiry' | 'licenseExpiry'; label: string }> = [
        { field: 'iqamaExpiry', label: 'Iqama' },
        { field: 'licenseExpiry', label: 'Licence' },
      ];
      for (const c of checks) {
        const val = d[c.field];
        const days = daysTo(val);
        if (days !== null && days <= 30) {
          const expired = days < 0;
          items.push({
            id: `driver-${d.id}-${c.field}-${val}`,
            kind: 'expiry',
            severity: expired ? 'bad' : 'warn',
            title: `${d.name} · ${c.label} ${expired ? 'expired' : `due in ${days}d`}`,
            detail: expired
              ? `Expired ${Math.abs(days)} day${Math.abs(days) === 1 ? '' : 's'} ago (${val}).`
              : `Expiry date: ${val}.`,
            actionLabel: 'Open driver',
            onAction: () => {
              onEditEntity('drivers', d.id);
              setOpen(false);
            },
          });
        }
      }
    }

    // Offline notice
    if (!isOnline) {
      items.push({
        id: 'offline-status',
        kind: 'offline',
        severity: 'warn',
        title: 'Working offline',
        detail: 'Changes are saved on this device and will sync when internet returns.',
        actionLabel: 'Settings',
        onAction: () => {
          onNavigate('account');
          setOpen(false);
        },
      });
    }

    return items.slice(0, 12);
  }, [data.drivers, data.trucks, driverSubmissions, isOnline, onEditEntity, onNavigate]);

  const showUpdateCard = (updateAvailable || isUpdatingNow) && !updateDismissed;
  const visibleItems = notifications.filter((n) => !dismissedIds.includes(n.id));
  const unreadCount = (showUpdateCard ? 1 : 0) + visibleItems.length;

  const handleMarkAllRead = () => {
    setDismissedIds(notifications.map((n) => n.id));
    if (!isUpdatingNow) {
      setUpdateDismissed(true);
    }
  };

  const handleDismissItem = (id: string) => {
    setDismissedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount})` : 'Notifications'}
        title={
          unreadCount > 0
            ? `${unreadCount} notification${unreadCount === 1 ? '' : 's'}`
            : 'Notifications'
        }
        className="relative inline-flex h-8 w-8 items-center justify-center rounded-md border border-[var(--header-border)] bg-[var(--header-chip-bg)] text-[var(--header-ink)] hover:opacity-90 cursor-pointer transition-opacity"
      >
        {isUpdatingNow ? (
          <RefreshCw size={15} className="animate-spin text-[var(--accent)]" />
        ) : (
          <Bell size={16} />
        )}
        {unreadCount > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[var(--bad)] px-1 font-mono-tab text-[10px] font-bold leading-none text-white shadow-sm ring-2 ring-[var(--header-bg)]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 top-full mt-2 w-[340px] max-w-[calc(100vw-2rem)] rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-2xl z-50 overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] bg-[var(--bg)] px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <Bell size={14} className="text-[var(--accent)]" />
              <span className="text-xs font-bold uppercase tracking-wider">Notifications</span>
              {unreadCount > 0 && (
                <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono-tab text-[10px] font-bold text-[var(--accent)]">
                  {unreadCount}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <CheckCheck size={12} />
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="rounded p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="max-h-[380px] overflow-y-auto divide-y divide-[var(--line)]">
            {/* Software update item */}
            {(updateAvailable || isUpdatingNow) && !updateDismissed && (
              <div className="bg-[var(--accent-soft)]/50 p-3.5 space-y-2">
                <div className="flex items-start gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--accent)] text-[var(--accent-ink)]">
                    {isUpdatingNow ? (
                      <RefreshCw size={15} className="animate-spin" />
                    ) : (
                      <Download size={15} />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold leading-snug">
                      {updateCheckStatus === 'applying'
                        ? 'Applying software update…'
                        : updateCheckStatus === 'downloading'
                          ? `Downloading update… ${updateProgress}%`
                          : `Software update available${updateTag ? ` (${updateTag})` : ''}`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--ink-2)] leading-relaxed">
                      {isUpdatingNow
                        ? 'Your trips, documents, and data stay completely safe. The app reloads automatically.'
                        : updateNotes
                          ? updateNotes
                          : `A newer version of ${branding.appName || 'Zain Al Nojoom'} is ready to install without losing any data.`}
                    </p>
                  </div>
                </div>
                {isUpdatingNow ? (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-200"
                      style={{ width: `${Math.max(8, updateProgress)}%` }}
                    />
                  </div>
                ) : (
                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void onApplyUpdate()}
                      className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                    >
                      Update now
                    </button>
                    <button
                      type="button"
                      onClick={() => setUpdateDismissed(true)}
                      className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      Later
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Other alerts */}
            {visibleItems.map((item) => (
              <div
                key={item.id}
                className="flex items-start gap-2.5 p-3 hover:bg-[var(--bg)]/60 transition-colors"
              >
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md ${
                    item.severity === 'bad'
                      ? 'bg-[var(--bad-soft)] text-[var(--bad)]'
                      : item.severity === 'warn'
                        ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                        : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  }`}
                >
                  {item.kind === 'upload' ? (
                    <Smartphone size={14} />
                  ) : item.kind === 'offline' ? (
                    <WifiOff size={14} />
                  ) : (
                    <AlertTriangle size={14} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold leading-snug">{item.title}</p>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-2)] leading-snug">
                    {item.detail}
                  </p>
                  <button
                    type="button"
                    onClick={item.onAction}
                    className="mt-1.5 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    {item.actionLabel}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleDismissItem(item.id)}
                  aria-label="Dismiss notification"
                  className="shrink-0 rounded p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X size={12} />
                </button>
              </div>
            ))}

            {/* Empty state */}
            {unreadCount === 0 && (
              <div className="p-6 text-center space-y-1.5">
                <p className="text-xs font-semibold text-[var(--ink)]">All caught up</p>
                <p className="text-[11px] text-[var(--ink-2)]">
                  No new updates, pending driver uploads, or expiry alerts right now.
                </p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--bg)] px-3.5 py-2 text-[11px]">
            <button
              type="button"
              disabled={updateCheckStatus === 'checking' || isUpdatingNow}
              onClick={() => {
                setUpdateDismissed(false);
                void onCheckForUpdates();
              }}
              className="inline-flex items-center gap-1 font-medium text-[var(--accent)] hover:underline cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                size={11}
                className={updateCheckStatus === 'checking' ? 'animate-spin' : ''}
              />
              {updateCheckStatus === 'checking'
                ? 'Checking for updates…'
                : updateCheckStatus === 'up-to-date'
                  ? 'Up to date · Check again'
                  : 'Check for updates'}
            </button>
            <button
              type="button"
              onClick={() => {
                onNavigate('account');
                setOpen(false);
              }}
              className="text-[var(--ink-2)] hover:text-[var(--ink)] hover:underline cursor-pointer"
            >
              Settings
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
