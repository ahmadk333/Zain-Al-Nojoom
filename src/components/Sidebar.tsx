import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Box,
  CalendarDays,
  Download,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Plus,
  Printer,
  Route,
  Settings,
  Smartphone,
  Sun,
  TrendingUp,
  Truck,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { RouteKey } from '../types';
import { Logo } from './Logo';

interface SidebarProps {
  activeRoute: RouteKey;
  onNavigate: (route: RouteKey) => void;
  onNewTrip: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeRoute,
  onNavigate,
  onNewTrip,
  mobileOpen,
  onCloseMobile,
}) => {
  const { profile, session, branding, signOut } = useAuth();
  const { data, ready, syncStatus, theme, toggleTheme, pendingUploadsCount } = useFleet();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showInstallGuide, setShowInstallGuide] = useState(false);

  const navItems: Array<{
    key: RouteKey;
    label: string;
    icon: React.FC<{ size?: number; className?: string }>;
    count?: number;
    badge?: boolean;
  }> = [
    { key: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { key: 'monthly', label: 'Monthly Details', icon: CalendarDays },
    { key: 'trips', label: 'Trips', icon: Route, count: ready ? data.trips.length : undefined },
    { key: 'trucks', label: 'Trucks', icon: Truck, count: ready ? data.trucks.length : undefined },
    { key: 'drivers', label: 'Drivers', icon: Users, count: ready ? data.drivers.length : undefined },
    {
      key: 'containers',
      label: 'Containers',
      icon: Box,
      count: ready ? data.containers.length : undefined,
    },
    { key: 'places', label: 'Places & Locations', icon: MapPin, count: ready ? data.places.length : undefined },
    {
      key: 'driver-uploads',
      label: 'Driver Uploads',
      icon: Smartphone,
      count: pendingUploadsCount > 0 ? pendingUploadsCount : undefined,
      badge: pendingUploadsCount > 0,
    },
    { key: 'maintenance', label: 'Maintenance', icon: Wrench },
    { key: 'sales', label: 'Sales & Cost', icon: TrendingUp },
    {
      key: 'documents',
      label: 'Documents',
      icon: FolderOpen,
      count: ready ? (data.documents?.length || 0) : undefined,
    },
    { key: 'print', label: 'Print Center', icon: Printer },
    { key: 'account', label: 'Settings', icon: Settings },
  ];

  const syncText = (() => {
    switch (syncStatus) {
      case 'live':
        return 'Cloud · Synced';
      case 'saving':
        return 'Saving…';
      case 'saved':
        return 'All changes saved';
      case 'offline-cache':
        return 'Offline · Cached';
      case 'local':
        return 'Offline · Auto-saved';
      case 'error':
        return 'Sync issue';
      default:
        return 'Connecting…';
    }
  })();

  const syncDotClass = (() => {
    switch (syncStatus) {
      case 'live':
      case 'saved':
        return 'bg-[#58c58a]';
      case 'saving':
      case 'offline-cache':
      case 'local':
        return 'bg-[#e5b04a]';
      case 'error':
        return 'bg-[#f08a82]';
      default:
        return 'bg-white/60';
    }
  })();

  const handleNav = (key: RouteKey) => {
    onNavigate(key);
    onCloseMobile();
  };

  const initials = (profile?.fullName || 'AN')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const content = (
    <div className="steel-band flex h-full w-[var(--band-width)] flex-col justify-between select-none transition-[width,background-color] duration-150">
      {/* Top: Brand + Primary Action + Navigation */}
      <div className="flex flex-col min-h-0 flex-1 overflow-y-auto px-3.5 py-4">
        <div className="flex items-center justify-between gap-2 px-1.5 pb-4 border-b border-[var(--band-border)]">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex flex-1 items-center gap-2.5 text-left cursor-pointer focus:outline-none min-w-0"
            aria-label={branding.appName || 'Zain Al Nojoom'}
          >
            {branding.logoDataUrl ? (
              <Logo
                variant="banner"
                src={branding.logoDataUrl}
                alt={branding.appName || 'Zain Al Nojoom Logistics'}
                className="w-full"
              />
            ) : (
              <>
                <Logo size={32} alt={branding.appName} className="shrink-0" />
                <span className="font-display text-2xl font-bold uppercase tracking-[0.07em] leading-none text-[var(--band-ink)] truncate">
                  {branding.appName || 'Zain Al Nojoom'}
                </span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            className="lg:hidden p-1.5 rounded text-[var(--band-ink)] opacity-80 hover:bg-[var(--band-hover)] cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X size={20} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onNewTrip();
            onCloseMobile();
          }}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-md bg-[var(--band-btn-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--band-btn-ink)] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
        >
          <Plus size={16} />
          New trip
        </button>

        <nav className="mt-5 space-y-0.5" aria-label="Primary navigation">
          {navItems.map(({ key, label, icon: Icon, count, badge }) => {
            const active = activeRoute === key;
            const navStyle = branding.sidebarNavStyle || 'pill';
            const showCount = count !== undefined && (badge || branding.sidebarShowCounts !== false);
            const activeClasses =
              navStyle === 'solid'
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : navStyle === 'bar'
                  ? 'bg-[var(--band-hover)] text-[var(--band-active-ink)] border-l-4 border-[var(--accent)] pl-2.5'
                  : 'bg-[var(--band-active)] text-[var(--band-active-ink)]';
            const iconClass = active
              ? navStyle === 'solid'
                ? 'text-[var(--accent-ink)]'
                : 'text-[var(--band-icon-active)]'
              : 'text-[var(--band-icon)]';
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleNav(key)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? activeClasses
                    : 'text-[var(--band-muted)] hover:bg-[var(--band-hover)] hover:text-[var(--band-ink)]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon size={17} className={iconClass} />
                  <span className="truncate">{label}</span>
                </span>
                {showCount && (
                  <span
                    className={
                      badge
                        ? 'rounded bg-[#e5b04a] px-1.5 py-0.5 font-mono-tab text-[10px] font-bold text-[#142428]'
                        : active && navStyle === 'solid'
                          ? 'font-mono-tab text-xs opacity-85'
                          : 'font-mono-tab text-xs text-[var(--band-muted)]'
                    }
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Direct standalone offline software install (no Chrome Web Store required) */}
        {!isInstalled && (
          <div className="mt-5 pt-4 border-t border-[var(--band-border)]">
            <button
              type="button"
              onClick={() => {
                if (isInstallable) void install();
                else setShowInstallGuide(true);
              }}
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[var(--band-border)] bg-[var(--band-hover)] px-3 py-2 text-xs font-medium text-[var(--band-ink)] hover:opacity-85 transition-opacity cursor-pointer whitespace-nowrap"
            >
              <Download size={14} />
              Install Offline App
            </button>
          </div>
        )}
      </div>

      {/* Bottom: Account & Real Connectivity Status */}
      <div className="border-t border-[var(--band-border)] px-3.5 py-3.5 space-y-2.5">
        <div className="flex items-center gap-2 px-1.5 text-xs text-[var(--band-muted)]">
          <span className={`h-2 w-2 rounded-full shrink-0 ${syncDotClass}`} />
          <span className="truncate">{syncText}</span>
        </div>

        <button
          type="button"
          onClick={() => handleNav('account')}
          className={`flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left transition-colors cursor-pointer ${
            activeRoute === 'account' ? 'bg-[var(--band-active)]' : 'hover:bg-[var(--band-hover)]'
          }`}
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--band-avatar-bg)] font-display text-sm font-bold text-[var(--band-avatar-ink)]">
            {initials || <UserCheck size={15} />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-[var(--band-ink)] leading-tight">
              {profile?.fullName || 'Account'}
            </p>
            <p className="truncate text-xs text-[var(--band-muted)] leading-tight mt-0.5">
              {profile?.role || 'Dispatcher'} · {session?.mode === 'cloud' ? 'Cloud' : 'Local'}
            </p>
          </div>
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center justify-center gap-1.5 rounded-md border border-[var(--band-border)] px-2 py-1.5 text-xs font-medium text-[var(--band-ink)] hover:bg-[var(--band-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            {theme === 'dark' ? <Sun size={13} /> : <Moon size={13} />}
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="flex items-center justify-center gap-1.5 rounded-md border border-[var(--band-border)] px-2 py-1.5 text-xs font-medium text-[var(--band-ink)] hover:bg-[var(--band-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut size={13} />
            Sign out
          </button>
        </div>
      </div>
    </div>
  );

  const installModal =
    showInstallGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-offline-title"
            className="no-print fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-[1px]"
            onClick={() => setShowInstallGuide(false)}
          >
            <div
              className="w-full max-w-md rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 text-[var(--ink)] shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <h3
                  id="install-offline-title"
                  className="font-display text-2xl font-semibold uppercase tracking-wide leading-tight"
                >
                  Use Zain Al Nojoom as Offline Software
                </h3>
                <button
                  type="button"
                  onClick={() => setShowInstallGuide(false)}
                  aria-label="Close install dialog"
                  className="rounded-md p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer shrink-0"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="mt-2 text-xs text-[var(--ink-2)]">
                No Chrome Web Store is needed. Install directly onto your computer or phone — once installed, it opens in its own window and works with or without internet.
              </p>
              <div className="mt-4 space-y-3 text-sm text-[var(--ink)] leading-relaxed">
                {isIOS ? (
                  <p>
                    <strong>iPhone / iPad (Safari):</strong> Tap the <strong>Share</strong> icon in Safari, scroll down, and tap <strong>Add to Home Screen</strong>.
                  </p>
                ) : (
                  <>
                    <p>
                      <strong>Windows / Mac (Chrome or Edge):</strong> Click the <strong>Install icon</strong> on the right side of the address bar, or open the browser menu (⋮ / ⋯) and select <strong>Install Zain Al Nojoom</strong> (or <em>Apps → Install this site as an app</em>).
                    </p>
                    <p>
                      <strong>Android:</strong> Open the browser menu (⋮) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                    </p>
                  </>
                )}
                <p className="text-xs text-[var(--ink-2)] border-t border-[var(--line)] pt-3">
                  Want a separate portable offline file or a Windows (.exe) / Mac (.dmg) installer kit? Open <strong>Settings → Install on PC / Desktop Software</strong> in the side panel.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="mt-5 w-full rounded-md bg-[var(--accent)] py-2 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside className="no-print hidden lg:flex lg:shrink-0 h-screen sticky top-0 z-30 border-r border-black/10">
        {content}
      </aside>

      {/* Mobile / Tablet Slide-over Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/55"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full max-w-[85vw]">{content}</div>
        </div>
      )}

      {installModal}
    </>
  );
};
