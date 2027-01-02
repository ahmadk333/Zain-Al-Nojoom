import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CalendarX2,
  Check,
  Cloud,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  HardDrive,
  ImagePlus,
  KeyRound,
  MonitorDown,
  Moon,
  Package,
  Palette,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { UpdateCheckStatus } from '../hooks/useAppUpdate';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { fmtFullDateTime, nextWaybillFromBase } from '../lib/fleet';
import { exportJsonBackup } from '../lib/localStore';
import {
  downloadElectronStarter,
  downloadStandaloneHtml,
  normalizeGithubRepo,
} from '../lib/standaloneExport';
import {
  ACCENT_PRESETS,
  BG_PRESETS,
  CARD_STYLES,
  CORNER_STYLES,
  FONT_PRESETS,
  FONT_SCALES,
  FULL_THEME_PRESETS,
  HEADER_STYLES,
  resolveSidebarHex,
  SIDEBAR_NAV_STYLES,
  SIDEBAR_PRESETS,
  SIDEBAR_STYLES,
  SIDEBAR_WIDTHS,
  TABLE_DENSITIES,
} from '../lib/theme';
import {
  BgPresetId,
  CardStyleId,
  CornerStyleId,
  FleetData,
  FontPresetId,
  FontScaleId,
  HeaderStyleId,
  SidebarNavStyleId,
  SidebarStyleId,
  SidebarWidthId,
  TableDensityId,
  UserRole,
} from '../types';
import { Logo } from './Logo';

const ROLES: UserRole[] = ['Owner', 'Fleet Manager', 'Dispatcher', 'Driver Coordinator'];

interface AccountViewProps {
  updateAvailable?: boolean;
  updateCheckStatus?: UpdateCheckStatus;
  updateVersionLabel?: string;
  updateNotes?: string;
  updateProgress?: number;
  updateError?: string;
  onCheckForUpdates?: () => Promise<'offline' | 'up-to-date' | 'available' | 'error'>;
  onApplyUpdate?: () => Promise<void>;
  onOpenImport?: () => void;
}

export const AccountView: React.FC<AccountViewProps> = ({
  updateAvailable = false,
  updateCheckStatus = 'idle',
  updateVersionLabel = '',
  updateNotes = '',
  updateProgress = 0,
  updateError = '',
  onCheckForUpdates,
  onApplyUpdate,
  onOpenImport,
}) => {
  const {
    session,
    profile,
    branding,
    updateBranding,
    resetBranding,
    saveProfile,
    changePassword,
    changeLoginDetails,
    linkEmailPassword,
  } = useAuth();
  const {
    data,
    isOnline,
    syncStatus,
    lastSavedAt,
    theme,
    toggleTheme,
    addDefaultPlaces,
    importZainNov2026Records,
    removeSampleRecords,
    clearYearOrAllData,
    autoImportDisabled,
    driverSubmissions,
    importFleetData,
    getLocalMigrationCount,
    syncLocalToCloud,
    saveAllNow,
    isSavingAll,
    showToast,
  } = useFleet();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [liveUpdateUrl, setLiveUpdateUrl] = useState(() => {
    try {
      const origin = window.location.origin;
      return origin.startsWith('http') ? origin : '';
    } catch {
      return '';
    }
  });
  const [githubRepo, setGithubRepo] = useState(() => {
    try {
      return localStorage.getItem('zain_desktop_github_repo_v1') || '';
    } catch {
      return '';
    }
  });
  const [includeDataInKit, setIncludeDataInKit] = useState(false);

  useEffect(() => {
    try {
      if (githubRepo.trim()) {
        localStorage.setItem('zain_desktop_github_repo_v1', githubRepo.trim());
      } else {
        localStorage.removeItem('zain_desktop_github_repo_v1');
      }
    } catch {
      // ignore storage quota errors
    }
  }, [githubRepo]);

  useEffect(() => {
    const desktop = typeof window !== 'undefined' ? window.zainDesktop : undefined;
    if (!desktop || githubRepo.trim()) return;
    let active = true;
    void desktop
      .getInfo()
      .then((info) => {
        if (active && info.githubRepo) {
          setGithubRepo((prev) => prev.trim() || info.githubRepo || '');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-saved profile state
  const [form, setForm] = useState({
    fullName: profile?.fullName || '',
    company: profile?.company || `${branding.appName || 'Zain Al Nojoom'} Transport`,
    branch: profile?.branch || '',
    phone: profile?.phone || '',
    role: (profile?.role || 'Dispatcher') as UserRole,
    autoSave: profile?.autoSave !== false,
  });
  const [profileSavedFlag, setProfileSavedFlag] = useState(false);
  const firstProfileRender = useRef(true);
  const profileTimerRef = useRef<number | null>(null);

  // Auto-saved branding confirmation flag
  const [brandSavedFlag, setBrandSavedFlag] = useState(false);
  const brandTimerRef = useRef<number | null>(null);

  // Editable login ID / email (explicit submit to avoid partial duplicate errors while typing)
  const [credEmail, setCredEmail] = useState(session?.email || '');
  const [credUsername, setCredUsername] = useState(session?.username || profile?.username || '');
  const [credPassword, setCredPassword] = useState('');
  const [credBusy, setCredBusy] = useState(false);
  const [credMsg, setCredMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  // Change password form
  const [curPassword, setCurPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwMsg, setPwMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  // Enable email & password on Google-only cloud accounts
  const [linkEmail, setLinkEmail] = useState(session?.email || '');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkConfirm, setLinkConfirm] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkMsg, setLinkMsg] = useState<{ kind: 'ok' | 'bad'; text: string } | null>(null);

  const [busy, setBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  // Start New Year / Remove Old Data state
  const currentYear = new Date().getFullYear();
  const [clearYearMode, setClearYearMode] = useState<'before' | 'all'>('before');
  const [clearBeforeYear, setClearBeforeYear] = useState<number>(currentYear + 1);
  const [clearTrips, setClearTrips] = useState(true);
  const [clearLedger, setClearLedger] = useState(true);
  const [clearUploads, setClearUploads] = useState(true);
  const [clearDocs, setClearDocs] = useState(false);
  const [clearFleetLists, setClearFleetLists] = useState(false);
  const [backupBeforeClear, setBackupBeforeClear] = useState(true);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState('');
  const [clearingData, setClearingData] = useState(false);

  const yearOptions = useMemo(() => {
    const years = new Set<number>([currentYear, currentYear + 1, currentYear - 1]);
    for (const t of data.trips) {
      if (t.ts > 0) years.add(new Date(t.ts).getFullYear() + 1);
    }
    for (const l of data.ledger) {
      if (l.ts > 0) years.add(new Date(l.ts).getFullYear() + 1);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [currentYear, data.ledger, data.trips]);

  const clearPreview = useMemo(() => {
    const cutoffMs =
      clearYearMode === 'before' ? new Date(clearBeforeYear, 0, 1).getTime() : null;
    const isOld = (ts?: number, dateStr?: string) => {
      if (cutoffMs === null) return true;
      if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) return ts < cutoffMs;
      if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
        const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`).getTime();
        if (Number.isFinite(parsed)) return parsed < cutoffMs;
      }
      return true;
    };
    const trips = clearTrips ? data.trips.filter((t) => isOld(t.ts || t.createdAt)).length : 0;
    const ledger = clearLedger
      ? data.ledger.filter((l) => isOld(l.ts || l.createdAt, l.date)).length
      : 0;
    const uploads = clearUploads
      ? driverSubmissions.filter((s) => {
          const monthTs =
            s.monthKey && /^\d{4}-\d{2}$/.test(s.monthKey)
              ? new Date(`${s.monthKey}-01T00:00:00`).getTime()
              : s.createdAt;
          return isOld(s.createdAt || monthTs);
        }).length
      : 0;
    const documents = clearDocs
      ? (data.documents || []).filter((d) => isOld(d.createdAt || d.updatedAt)).length
      : 0;
    const fleetLists = clearFleetLists
      ? data.trucks.length +
        data.drivers.length +
        data.containers.length +
        data.places.length
      : 0;
    return {
      trips,
      ledger,
      uploads,
      documents,
      fleetLists,
      total: trips + ledger + uploads + documents + fleetLists,
    };
  }, [
    clearBeforeYear,
    clearDocs,
    clearFleetLists,
    clearLedger,
    clearTrips,
    clearUploads,
    clearYearMode,
    data.containers.length,
    data.documents,
    data.drivers.length,
    data.ledger,
    data.places.length,
    data.trips,
    data.trucks.length,
    driverSubmissions,
  ]);

  const handleConfirmClearData = async () => {
    if (clearConfirmText.trim().toUpperCase() !== 'DELETE') return;
    setClearingData(true);
    try {
      if (backupBeforeClear) {
        exportJsonBackup(data, form.company);
      }
      await clearYearOrAllData({
        cutoffBeforeYear: clearYearMode === 'before' ? clearBeforeYear : null,
        trips: clearTrips,
        ledger: clearLedger,
        driverUploads: clearUploads,
        documents: clearDocs,
        fleetLists: clearFleetLists,
      });
      setShowClearModal(false);
      setClearConfirmText('');
    } finally {
      setClearingData(false);
    }
  };

  useEffect(() => {
    setCredEmail(session?.email || '');
    setCredUsername(session?.username || profile?.username || '');
    setLinkEmail(session?.email || '');
  }, [session?.email, session?.username, profile?.username]);

  // Sync profile edits automatically
  useEffect(() => {
    if (firstProfileRender.current) {
      firstProfileRender.current = false;
      return;
    }
    if (profileTimerRef.current) window.clearTimeout(profileTimerRef.current);
    profileTimerRef.current = window.setTimeout(async () => {
      await saveProfile(form);
      setProfileSavedFlag(true);
      window.setTimeout(() => setProfileSavedFlag(false), 1800);
    }, 500);
    return () => {
      if (profileTimerRef.current) window.clearTimeout(profileTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  const handleBrandingChange = (partial: Parameters<typeof updateBranding>[0]) => {
    updateBranding(partial);
    setBrandSavedFlag(true);
    if (brandTimerRef.current) window.clearTimeout(brandTimerRef.current);
    brandTimerRef.current = window.setTimeout(() => setBrandSavedFlag(false), 1800);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('Please select a valid image file (PNG, JPG, WebP, or SVG).', 'bad');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 256;
        const scale = Math.min(1, maxSide / Math.max(img.width || maxSide, img.height || maxSide));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round((img.width || 128) * scale));
        canvas.height = Math.max(1, Math.round((img.height || 128) * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        handleBrandingChange({ logoDataUrl: dataUrl });
        showToast('Logo updated and saved automatically.');
      };
      img.onerror = () => {
        showToast('Could not read that image file.', 'bad');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredMsg(null);
    setCredBusy(true);
    try {
      const result = await changeLoginDetails({
        email: credEmail,
        username: credUsername,
        currentPassword: credPassword,
      });
      setCredPassword('');
      setCredMsg({ kind: 'ok', text: result.message });
      showToast(result.verificationSent ? 'Email verification link sent.' : 'Login ID and email updated.');
    } catch (err) {
      setCredMsg({
        kind: 'bad',
        text: err instanceof Error ? err.message : 'Could not update login details.',
      });
    } finally {
      setCredBusy(false);
    }
  };

  const handleLinkEmailPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLinkMsg(null);
    if (linkPassword.length < 6) {
      setLinkMsg({ kind: 'bad', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (linkPassword !== linkConfirm) {
      setLinkMsg({ kind: 'bad', text: 'Passwords do not match.' });
      return;
    }
    setLinkBusy(true);
    try {
      await linkEmailPassword(linkEmail, linkPassword);
      setLinkPassword('');
      setLinkConfirm('');
      setLinkMsg({
        kind: 'ok',
        text: 'Email & password login enabled! You can now change both your email and password right here.',
      });
      showToast('Email & password login enabled.');
    } catch (err) {
      setLinkMsg({
        kind: 'bad',
        text: err instanceof Error ? err.message : 'Could not enable email & password login.',
      });
    } finally {
      setLinkBusy(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg(null);
    if (newPassword.length < 6) {
      setPwMsg({ kind: 'bad', text: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwMsg({ kind: 'bad', text: 'New passwords do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      await changePassword(curPassword, newPassword);
      setCurPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg({ kind: 'ok', text: 'Password changed successfully.' });
      showToast('Password updated.');
    } catch (err) {
      setPwMsg({
        kind: 'bad',
        text: err instanceof Error ? err.message : 'Could not change password.',
      });
    } finally {
      setPwBusy(false);
    }
  };

  const hasSample = (['trucks', 'drivers', 'containers', 'places', 'trips', 'ledger', 'documents'] as const).some((col) =>
    data[col].some((x) => x.sample || x.id.startsWith('smp-'))
  );
  const localMigrationCount = session?.mode === 'cloud' ? getLocalMigrationCount() : 0;

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { data?: Partial<FleetData> } & Partial<FleetData>;
      const payload = parsed.data || parsed;
      const count = await importFleetData(payload);
      showToast(`Imported ${count} records from backup.`);
    } catch {
      showToast('Invalid backup file. Choose a valid JSON backup.', 'bad');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleSyncLocal = async () => {
    setBusy(true);
    try {
      const count = await syncLocalToCloud();
      showToast(`Synced ${count} offline records into your cloud account.`);
    } catch {
      showToast('Could not sync offline records right now.', 'bad');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPortable = () => {
    downloadStandaloneHtml(data, branding, profile, theme);
    showToast('Portable offline software downloaded.');
  };

  const handleDownloadElectron = () => {
    const rawRepo = githubRepo.trim();
    const cleanRepo = rawRepo ? normalizeGithubRepo(rawRepo) : '';
    if (rawRepo && !cleanRepo) {
      showToast('Enter GitHub repo as owner/repo (for example: yourname/zain-al-nojoom).', 'bad');
      return;
    }
    downloadElectronStarter(branding, data, profile, theme, {
      githubRepo: cleanRepo,
      remoteUrl: liveUpdateUrl.trim(),
      includeData: includeDataInKit,
    });
    if (cleanRepo) {
      showToast(
        `Client Desktop Kit (.zip) downloaded — linked to ${cleanRepo} for automatic updates.`
      );
    } else {
      showToast('PC desktop kit downloaded (.zip). Extract and run BUILD-WINDOWS.bat.');
    }
  };

  const handleCheckUpdates = async () => {
    if (!onCheckForUpdates) return;
    const result = await onCheckForUpdates();
    if (result === 'available') {
      showToast('Update available! Click "Update now" to apply the latest version.');
    } else if (result === 'up-to-date') {
      showToast('You already have the latest version.');
    } else if (result === 'offline') {
      showToast('Connect to the internet to check for software updates.', 'bad');
    } else {
      showToast('Could not check for updates right now.', 'bad');
    }
  };

  const isLocal = session?.mode === 'local';
  const isOfflineCloudMirror = isLocal && !!session && !session.uid.startsWith('loc_');
  const isGoogleOnly = session?.mode === 'cloud' && !session.hasPassword;
  const canChangeEmailAndPassword = !isOfflineCloudMirror && !isGoogleOnly;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h2 className="font-display text-3xl font-semibold uppercase tracking-[0.06em] leading-none">
          Settings
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-2)]">
          Customize your logo and company name, change your login ID or password, and download standalone offline software.
        </p>
      </div>

      {/* 1. Branding & Logo */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
            Branding & Logo
          </h3>
          {brandSavedFlag && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ok)]">
              <Check size={13} /> Saved automatically
            </span>
          )}
        </div>

        <p className="mt-2 text-xs text-[var(--ink-2)]">
          Your custom logo, software name, and letterhead details update immediately across the side panel, sign-in screen, and printed manifests.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-4">
          <div className="flex h-16 w-28 items-center justify-center rounded-lg border border-[var(--line)] bg-white p-1.5">
            {branding.logoDataUrl ? (
              <img
                src={branding.logoDataUrl}
                alt={branding.appName}
                className="h-full w-full object-contain"
              />
            ) : (
              <Logo size={48} alt={branding.appName} />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <ImagePlus size={14} />
              {branding.logoDataUrl ? 'Change logo' : 'Upload logo'}
            </button>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
            />
            {branding.logoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  handleBrandingChange({ logoDataUrl: '' });
                  showToast('Logo removed.');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--bad)] px-3 py-2 text-xs font-medium text-[var(--bad)] hover:bg-[var(--bad-soft)] cursor-pointer"
              >
                <Trash2 size={13} />
                Remove logo
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                resetBranding();
                showToast('Branding reset to defaults.');
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <RotateCcw size={13} />
              Reset defaults
            </button>
          </div>
        </div>

        <div className="mt-5 grid sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-semibold">Software / Brand name</span>
            <input
              value={branding.appName}
              onChange={(e) => handleBrandingChange({ appName: e.target.value })}
              placeholder="Zain Al Nojoom"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Subtitle / Tagline</span>
            <input
              value={branding.tagline}
              onChange={(e) => handleBrandingChange({ tagline: e.target.value })}
              placeholder="Fleet dispatch & trip register"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Office phone (print header)</span>
            <input
              value={branding.phone}
              onChange={(e) => handleBrandingChange({ phone: e.target.value })}
              placeholder="e.g. +966 12 XXX XXXX"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">CR / Tax ID (print header)</span>
            <input
              value={branding.taxId}
              onChange={(e) => handleBrandingChange({ taxId: e.target.value })}
              placeholder="Optional registration or VAT number"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold">Office address (print header)</span>
            <input
              value={branding.address}
              onChange={(e) => handleBrandingChange({ address: e.target.value })}
              placeholder="Street, district, city"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
        </div>
      </section>

      {/* 1b. Side Color, Lines, Font & Full Interface */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <h3 className="inline-flex items-center gap-2 font-display text-xl font-semibold uppercase tracking-wide">
            <Palette size={18} className="text-[var(--accent)]" />
            Side Color, Lines &amp; Full Interface
          </h3>
          <button
            type="button"
            onClick={() => {
              handleBrandingChange({
                accentColor: '#1f5f94',
                sidebarColor: '',
                sidebarStyle: 'striped',
                sidebarLineOpacity: 5,
                sidebarLineSize: 12,
                sidebarLineColor: '',
                sidebarNavStyle: 'pill',
                sidebarShowCounts: true,
                sidebarWidth: 'normal',
                headerStyle: 'surface',
                cardStyle: 'bordered',
                tableDensity: 'normal',
                bgPreset: 'default',
                customBgColor: '',
                customSurfaceColor: '',
                customLineColor: '',
                customInkColor: '',
                cornerStyle: 'normal',
                fontFamily: 'default',
                fontSize: 'normal',
              });
              showToast('All interface styles reset to defaults.');
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <RotateCcw size={12} />
            Reset all interface
          </button>
        </div>

        {/* Live Full Interface Preview */}
        <div className="rounded-lg border border-[var(--line)] overflow-hidden flex h-28 select-none">
          <div
            className="steel-band shrink-0 p-2.5 flex flex-col justify-between transition-[width,background-color] duration-150"
            style={{
              width:
                branding.sidebarWidth === 'compact'
                  ? '78px'
                  : branding.sidebarWidth === 'wide'
                    ? '116px'
                    : '96px',
            }}
          >
            <div className="h-2.5 w-12 rounded bg-[var(--band-btn-bg)] opacity-90" />
            <div className="space-y-1.5">
              <div
                className={`h-2.5 w-full rounded flex items-center justify-end pr-1 ${
                  (branding.sidebarNavStyle || 'pill') === 'solid'
                    ? 'bg-[var(--accent)]'
                    : (branding.sidebarNavStyle || 'pill') === 'bar'
                      ? 'bg-[var(--band-hover)] border-l-[3px] border-[var(--accent)]'
                      : 'bg-[var(--band-active)]'
                }`}
              >
                {branding.sidebarShowCounts !== false && (
                  <span className="h-1 w-2 rounded-full bg-current opacity-60" />
                )}
              </div>
              <div className="h-2 w-4/5 rounded bg-[var(--band-hover)]" />
              <div className="h-2 w-3/5 rounded bg-[var(--band-hover)]" />
            </div>
          </div>
          <div className="flex-1 flex flex-col min-w-0">
            <div
              className="flex items-center justify-between gap-2 px-3 py-1.5 border-b"
              style={{
                backgroundColor: 'var(--header-bg)',
                color: 'var(--header-ink)',
                borderColor: 'var(--header-border)',
              }}
            >
              <span className="font-display text-xs font-semibold uppercase tracking-wide truncate">
                {branding.appName || 'Zain Al Nojoom'}
              </span>
              <span className="rounded-md bg-[var(--accent)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-ink)] shrink-0">
                + New trip
              </span>
            </div>
            <div className="flex-1 bg-[var(--bg)] p-2.5 grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)]"
                  style={{
                    borderWidth: 'var(--card-border-w)',
                    boxShadow: 'var(--card-shadow)',
                  }}
                />
              ))}
            </div>
          </div>
        </div>

        {/* 1-Click Full Ready Themes */}
        <div>
          <span className="block text-xs font-semibold mb-2">Quick Full Themes</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {FULL_THEME_PRESETS.map((tp) => (
              <button
                key={tp.id}
                type="button"
                onClick={() => {
                  handleBrandingChange(tp.values);
                  showToast(`${tp.label} theme applied.`);
                }}
                className="flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--surface-2)]/70 cursor-pointer transition-colors"
              >
                <span className="flex shrink-0 overflow-hidden rounded border border-black/15 h-5 w-7">
                  <span className="w-2.5 h-full" style={{ backgroundColor: tp.previewSide }} />
                  <span className="flex-1 h-full flex flex-col">
                    <span className="h-1.5 w-full" style={{ backgroundColor: tp.previewAccent }} />
                    <span className="flex-1 w-full" style={{ backgroundColor: tp.previewBg }} />
                  </span>
                </span>
                <span className="truncate">{tp.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Side Panel Lines & Pattern Controls */}
        <div className="border-t border-[var(--line)] pt-5 space-y-4">
          <div>
            <span className="block text-xs font-semibold mb-2">
              Side Panel Lines / Pattern <span className="font-normal text-[var(--ink-2)]">(lines on the blue side menu)</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {SIDEBAR_STYLES.map((st) => {
                const selected = (branding.sidebarStyle || 'striped') === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleBrandingChange({ sidebarStyle: st.id as SidebarStyleId })}
                    className={`rounded-md border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    {st.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Line Strength</span>
                <span className="font-mono-tab text-[var(--ink-2)]">
                  {branding.sidebarLineOpacity ?? 5}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={1}
                disabled={branding.sidebarStyle === 'solid' || branding.sidebarStyle === 'gradient'}
                value={branding.sidebarLineOpacity ?? 5}
                onChange={(e) =>
                  handleBrandingChange({ sidebarLineOpacity: Number(e.target.value) })
                }
                className="mt-2 w-full accent-[var(--accent)] disabled:opacity-40 cursor-pointer"
              />
            </label>

            <label className="block">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Line Spacing</span>
                <span className="font-mono-tab text-[var(--ink-2)]">
                  {branding.sidebarLineSize ?? 12}px
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={32}
                step={1}
                disabled={branding.sidebarStyle === 'solid' || branding.sidebarStyle === 'gradient'}
                value={branding.sidebarLineSize ?? 12}
                onChange={(e) =>
                  handleBrandingChange({ sidebarLineSize: Number(e.target.value) })
                }
                className="mt-2 w-full accent-[var(--accent)] disabled:opacity-40 cursor-pointer"
              />
            </label>

            <div>
              <span className="block text-xs font-semibold mb-1.5">Line Color</span>
              <div className="flex items-center gap-2">
                <label className="inline-flex flex-1 items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-[var(--surface-2)]/60">
                  <input
                    type="color"
                    value={branding.sidebarLineColor || '#ffffff'}
                    onChange={(e) => handleBrandingChange({ sidebarLineColor: e.target.value })}
                    className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                    aria-label="Pick side panel line color"
                  />
                  <span className="font-mono-tab truncate">
                    {branding.sidebarLineColor ? branding.sidebarLineColor.toUpperCase() : 'AUTO'}
                  </span>
                </label>
                {branding.sidebarLineColor && (
                  <button
                    type="button"
                    onClick={() => handleBrandingChange({ sidebarLineColor: '' })}
                    className="rounded-md border border-[var(--line)] px-2 py-1.5 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    Auto
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Left Side Panel Color */}
        <div className="border-t border-[var(--line)] pt-5 space-y-4">
          <div>
            <span className="block text-xs font-semibold mb-2">
              Side Panel Color <span className="font-normal text-[var(--ink-2)]">(left menu bar)</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {SIDEBAR_PRESETS.map((preset) => {
                const currentSide = (branding.sidebarColor || '').toLowerCase();
                const selected = currentSide === preset.hex.toLowerCase();
                const swatchHex =
                  preset.hex ||
                  resolveSidebarHex(
                    { accentColor: branding.accentColor, sidebarColor: '' },
                    theme === 'dark'
                  );
                const isLightSwatch = preset.id === 'light';
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleBrandingChange({ sidebarColor: preset.hex })}
                    className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--ink)] bg-[var(--surface-2)] font-semibold'
                        : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/60'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-black/20 shrink-0 flex items-center justify-center"
                      style={{ backgroundColor: swatchHex }}
                    >
                      {selected && (
                        <Check size={10} className={isLightSwatch ? 'text-[#142428]' : 'text-white'} />
                      )}
                    </span>
                    {preset.label}
                  </button>
                );
              })}
              <label className="inline-flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-[var(--surface-2)]/60">
                <input
                  type="color"
                  value={resolveSidebarHex(branding, false)}
                  onChange={(e) => handleBrandingChange({ sidebarColor: e.target.value })}
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                  aria-label="Pick custom side panel color"
                />
                <span className="font-mono-tab">
                  {branding.sidebarColor ? branding.sidebarColor.toUpperCase() : 'CUSTOM'}
                </span>
              </label>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-semibold">Active Menu Style</span>
                <span className="block text-[11px] text-[var(--ink-2)]">Selected sidebar link look</span>
              </div>
              <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
                {SIDEBAR_NAV_STYLES.map((ns) => {
                  const selected = (branding.sidebarNavStyle || 'pill') === ns.id;
                  return (
                    <button
                      key={ns.id}
                      type="button"
                      onClick={() =>
                        handleBrandingChange({ sidebarNavStyle: ns.id as SidebarNavStyleId })
                      }
                      className={`rounded px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {ns.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <span className="block text-xs font-semibold">Side Panel Width</span>
                <span className="block text-[11px] text-[var(--ink-2)]">Space for menu labels</span>
              </div>
              <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
                {SIDEBAR_WIDTHS.map((w) => {
                  const selected = (branding.sidebarWidth || 'normal') === w.id;
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleBrandingChange({ sidebarWidth: w.id as SidebarWidthId })}
                      className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {w.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={branding.sidebarShowCounts !== false}
              onChange={(e) => handleBrandingChange({ sidebarShowCounts: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span className="font-medium">Show record counts next to sidebar menu items</span>
          </label>
        </div>

        {/* Accent Color Swatches + Custom Picker */}
        <div className="border-t border-[var(--line)] pt-5">
          <span className="block text-xs font-semibold mb-2">
            Primary &amp; Button Color <span className="font-normal text-[var(--ink-2)]">(buttons, links &amp; highlights)</span>
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {ACCENT_PRESETS.map((preset) => {
              const selected =
                (branding.accentColor || '#1f5f94').toLowerCase() === preset.hex.toLowerCase();
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleBrandingChange({ accentColor: preset.hex })}
                  className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--ink)] bg-[var(--surface-2)] font-semibold'
                      : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/60'
                  }`}
                >
                  <span
                    className="h-4 w-4 rounded-full border border-black/15 shrink-0 flex items-center justify-center"
                    style={{ backgroundColor: preset.hex }}
                  >
                    {selected && <Check size={10} className="text-white" />}
                  </span>
                  {preset.label}
                </button>
              );
            })}
            <label className="inline-flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium cursor-pointer hover:bg-[var(--surface-2)]/60">
              <input
                type="color"
                value={branding.accentColor || '#1f5f94'}
                onChange={(e) => handleBrandingChange({ accentColor: e.target.value })}
                className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                aria-label="Pick custom brand color"
              />
              <span className="font-mono-tab">{(branding.accentColor || '#1f5f94').toUpperCase()}</span>
            </label>
          </div>
        </div>

        {/* Full Workspace Controls: Header, Cards, Corners, Table Density, Display Mode */}
        <div className="grid sm:grid-cols-2 gap-4 border-t border-[var(--line)] pt-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold">Display Mode</span>
              <span className="block text-[11px] text-[var(--ink-2)]">Light or dark workspace</span>
            </div>
            <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
              <button
                type="button"
                onClick={() => {
                  if (theme === 'dark') toggleTheme();
                }}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                  theme !== 'dark'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                <Sun size={12} /> Light
              </button>
              <button
                type="button"
                onClick={() => {
                  if (theme !== 'dark') toggleTheme();
                }}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                  theme === 'dark'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                <Moon size={12} /> Dark
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold">Top Header Bar</span>
              <span className="block text-[11px] text-[var(--ink-2)]">Top bar color &amp; contrast</span>
            </div>
            <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {HEADER_STYLES.map((hs) => {
                const selected = (branding.headerStyle || 'surface') === hs.id;
                return (
                  <button
                    key={hs.id}
                    type="button"
                    onClick={() => handleBrandingChange({ headerStyle: hs.id as HeaderStyleId })}
                    className={`rounded px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {hs.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold">Card Style</span>
              <span className="block text-[11px] text-[var(--ink-2)]">Borders &amp; shadow depth</span>
            </div>
            <div className="inline-flex flex-wrap rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {CARD_STYLES.map((cs) => {
                const selected = (branding.cardStyle || 'bordered') === cs.id;
                return (
                  <button
                    key={cs.id}
                    type="button"
                    onClick={() => handleBrandingChange({ cardStyle: cs.id as CardStyleId })}
                    className={`rounded px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                      selected
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {cs.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-xs font-semibold">Corner Style</span>
              <span className="block text-[11px] text-[var(--ink-2)]">Cards, buttons &amp; input edges</span>
            </div>
            <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {CORNER_STYLES.map((c) => {
                const selected = (branding.cornerStyle || 'normal') === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleBrandingChange({ cornerStyle: c.id as CornerStyleId })}
                    className={`rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <span className="block text-xs font-semibold">Table Row Spacing</span>
              <span className="block text-[11px] text-[var(--ink-2)]">Compact fits more rows; spacious gives extra breathing room</span>
            </div>
            <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {TABLE_DENSITIES.map((td) => {
                const selected = (branding.tableDensity || 'normal') === td.id;
                return (
                  <button
                    key={td.id}
                    type="button"
                    onClick={() => handleBrandingChange({ tableDensity: td.id as TableDensityId })}
                    className={`rounded px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {td.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Page Background Presets + Custom Interface Colors */}
        <div className="border-t border-[var(--line)] pt-5 space-y-4">
          <div>
            <span className="block text-xs font-semibold mb-2">Page Background</span>
            <div className="flex flex-wrap items-center gap-2">
              {BG_PRESETS.map((bg) => {
                const selected = !branding.customBgColor && (branding.bgPreset || 'default') === bg.id;
                const swatch = theme === 'dark' ? bg.darkBg : bg.lightBg;
                return (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() =>
                      handleBrandingChange({ bgPreset: bg.id as BgPresetId, customBgColor: '' })
                    }
                    className={`inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--ink)] bg-[var(--surface-2)] font-semibold'
                        : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/60'
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: swatch }}
                    />
                    {bg.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { key: 'customBgColor' as const, label: 'Custom Background', fallback: '#edf1f1' },
              { key: 'customSurfaceColor' as const, label: 'Card Color', fallback: '#ffffff' },
              { key: 'customLineColor' as const, label: 'Borders & Lines', fallback: '#cbd5d6' },
              { key: 'customInkColor' as const, label: 'Main Text Color', fallback: '#142428' },
            ].map(({ key, label, fallback }) => {
              const val = branding[key] || '';
              return (
                <div key={key}>
                  <span className="block text-[11px] font-semibold mb-1">{label}</span>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex flex-1 min-w-0 items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2 py-1 text-xs cursor-pointer hover:bg-[var(--surface-2)]/60">
                      <input
                        type="color"
                        value={val || fallback}
                        onChange={(e) => handleBrandingChange({ [key]: e.target.value })}
                        className="h-5 w-5 shrink-0 cursor-pointer border-0 bg-transparent p-0"
                        aria-label={`Pick ${label}`}
                      />
                      <span className="font-mono-tab text-[11px] truncate">
                        {val ? val.toUpperCase() : 'AUTO'}
                      </span>
                    </label>
                    {val && (
                      <button
                        type="button"
                        onClick={() => handleBrandingChange({ [key]: '' })}
                        className="rounded-md border border-[var(--line)] px-1.5 py-1 text-[10px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                        title={`Reset ${label} to auto`}
                      >
                        Auto
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Font Family */}
        <div className="border-t border-[var(--line)] pt-5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold mb-2">
            <Type size={13} className="text-[var(--accent)]" />
            Font Family
          </span>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {FONT_PRESETS.map((f) => {
              const selected = (branding.fontFamily || 'default') === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleBrandingChange({ fontFamily: f.id as FontPresetId })}
                  className={`rounded-md border p-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--surface-2)]/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--ink)]">{f.label}</span>
                    {selected && <Check size={13} className="text-[var(--accent)] shrink-0" />}
                  </div>
                  <span
                    className="mt-1 block text-sm font-medium text-[var(--ink)] truncate"
                    style={{ fontFamily: f.body }}
                  >
                    {f.sample}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-[var(--ink-2)]">{f.description}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Text Size Scale */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
          <div>
            <span className="block text-xs font-semibold">Text Size</span>
            <span className="block text-[11px] text-[var(--ink-2)]">
              Adjust readability across tables, menus, and forms.
            </span>
          </div>
          <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
            {FONT_SCALES.map((s) => {
              const selected = (branding.fontSize || 'normal') === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleBrandingChange({ fontSize: s.id as FontScaleId })}
                  className={`rounded px-3 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Profile & Company Details (auto-saved) */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
            Profile & Company Details
          </h3>
          {profileSavedFlag && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ok)]">
              <Check size={13} /> Saved automatically
            </span>
          )}
        </div>

        <div className="mt-4 grid sm:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs font-semibold">Full name</span>
            <input
              value={form.fullName}
              onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Role</span>
            <select
              value={form.role}
              onChange={(e) => setForm((p) => ({ ...p, role: e.target.value as UserRole }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Company name</span>
            <input
              value={form.company}
              onChange={(e) => setForm((p) => ({ ...p, company: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Branch / City</span>
            <input
              value={form.branch}
              onChange={(e) => setForm((p) => ({ ...p, branch: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-semibold">Mobile number</span>
            <input
              value={form.phone}
              onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
        </div>
      </section>

      {/* 3. Login ID & Password */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div className="flex items-center gap-2">
            <KeyRound size={18} className="text-[var(--accent)]" />
            <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
              Login ID &amp; Security
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowPasswords((p) => !p)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] px-2.5 py-1 text-xs font-medium text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
          >
            {showPasswords ? <EyeOff size={13} /> : <Eye size={13} />}
            {showPasswords ? 'Hide passwords' : 'Show passwords'}
          </button>
        </div>

        {isOfflineCloudMirror ? (
          <div className="rounded-md border border-[var(--line)] bg-[var(--surface-2)]/50 p-4 text-xs text-[var(--ink-2)] leading-relaxed">
            Signed in offline using your cloud ID (<strong>{session?.email}</strong>). Connect to the internet to change your login email or password so it updates across all devices.
          </div>
        ) : isGoogleOnly ? (
          <form onSubmit={handleLinkEmailPassword} className="space-y-4">
            <div>
              <h4 className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-[var(--ink)]">
                Set Up Changeable Email &amp; Password
              </h4>
              <p className="mt-1 text-xs text-[var(--ink-2)] leading-relaxed">
                You are currently signed in with Google (<strong>{session?.email}</strong>). Set an app password once below to unlock changing both your <strong>login email</strong> and <strong>password</strong> directly inside the software (Google Sign-In keeps working too).
              </p>
            </div>
            <div className="grid sm:grid-cols-3 gap-3.5">
              <label className="block">
                <span className="text-xs font-semibold">Login email</span>
                <input
                  type="email"
                  required
                  value={linkEmail}
                  onChange={(e) => setLinkEmail(e.target.value)}
                  className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold">Create password</span>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={linkPassword}
                  onChange={(e) => setLinkPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold">Confirm password</span>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={linkConfirm}
                  onChange={(e) => setLinkConfirm(e.target.value)}
                  placeholder="Repeat password"
                  className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={linkBusy}
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
              >
                {linkBusy ? 'Enabling…' : 'Enable Email & Password'}
              </button>
              {linkMsg && (
                <span
                  className={`text-xs font-medium ${
                    linkMsg.kind === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                  }`}
                >
                  {linkMsg.text}
                </span>
              )}
            </div>
          </form>
        ) : (
          <>
            {/* Change Email / Login ID form */}
            <form onSubmit={handleCredentialsSubmit} className="space-y-3">
              <h4 className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-[var(--ink-2)]">
                {isLocal ? 'Change Login ID & Email' : 'Change Login Email'}
              </h4>
              <div className="grid sm:grid-cols-2 gap-3.5">
                {isLocal && (
                  <label className="block">
                    <span className="text-xs font-semibold">
                      Login ID / Username <span className="font-normal text-[var(--ink-2)]">optional</span>
                    </span>
                    <input
                      value={credUsername}
                      onChange={(e) => setCredUsername(e.target.value)}
                      placeholder="e.g. admin or manager01"
                      className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
                    />
                  </label>
                )}
                <label className="block">
                  <span className="text-xs font-semibold">Email / Login email</span>
                  <input
                    type="email"
                    required
                    value={credEmail}
                    onChange={(e) => setCredEmail(e.target.value)}
                    placeholder="new@company.com"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                {!isLocal && (
                  <label className="block">
                    <span className="text-xs font-semibold">Current password (to confirm)</span>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={credPassword}
                      onChange={(e) => setCredPassword(e.target.value)}
                      placeholder="Enter current password"
                      className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                    />
                  </label>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={credBusy || !canChangeEmailAndPassword}
                  className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer disabled:opacity-50"
                >
                  {credBusy ? 'Updating…' : isLocal ? 'Update Login ID & Email' : 'Change Email'}
                </button>
                {credMsg && (
                  <span
                    className={`text-xs font-medium ${
                      credMsg.kind === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                    }`}
                  >
                    {credMsg.text}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--ink-2)]">
                {isLocal
                  ? 'Offline account stored on this device. Email and Login ID update immediately.'
                  : 'For security, a verification link is sent to your new email address. Click that link to finish switching your login email across all devices.'}
              </p>
            </form>

            {/* Change Password form */}
            <form onSubmit={handlePasswordSubmit} className="border-t border-[var(--line)] pt-5 space-y-3">
              <h4 className="font-display text-sm font-semibold uppercase tracking-[0.06em] text-[var(--ink-2)]">
                Change Password
              </h4>
              <div className="grid sm:grid-cols-3 gap-3.5">
                <label className="block">
                  <span className="text-xs font-semibold">Current password</span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={curPassword}
                    onChange={(e) => setCurPassword(e.target.value)}
                    placeholder="Current password"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">New password</span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold">Confirm new password</span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={pwBusy || !canChangeEmailAndPassword}
                  className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
                >
                  {pwBusy ? 'Updating…' : 'Change password'}
                </button>
                {pwMsg && (
                  <span
                    className={`text-xs font-medium ${
                      pwMsg.kind === 'ok' ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                    }`}
                  >
                    {pwMsg.text}
                  </span>
                )}
              </div>
            </form>
          </>
        )}
      </section>

      {/* 4. Preferences */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-xl font-semibold uppercase tracking-wide border-b border-[var(--line)] pb-3">
          Preferences
        </h3>

        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={form.autoSave}
            onChange={(e) => setForm((p) => ({ ...p, autoSave: e.target.checked }))}
            className="mt-0.5 h-4 w-4 accent-[var(--accent)]"
          />
          <div>
            <span className="block text-sm font-medium">Automatic saving enabled</span>
            <span className="block text-xs text-[var(--ink-2)]">
              Save edits and form drafts automatically as you type without clicking a save button.
            </span>
          </div>
        </label>

        <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--line)]">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="block text-sm font-medium">Appearance</span>
              <span className="block text-xs text-[var(--ink-2)]">
                Currently {theme === 'dark' ? 'dark' : 'light'} mode
              </span>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
            >
              {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
              Switch to {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>

          <label className="block">
            <span className="text-xs font-semibold">Default status for new trips</span>
            <select
              value={branding.defaultTripStatus}
              onChange={(e) =>
                handleBrandingChange({
                  defaultTripStatus: e.target.value === 'Loaded' ? 'Loaded' : 'Planned',
                })
              }
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="Planned">Planned</option>
              <option value="Loaded">Loaded</option>
            </select>
          </label>
        </div>

        <div className="grid sm:grid-cols-3 gap-4 pt-3 border-t border-[var(--line)]">
          <label className="block">
            <span className="text-xs font-semibold">Currency</span>
            <input
              value={branding.currency || 'SAR'}
              onChange={(e) =>
                handleBrandingChange({ currency: e.target.value.toUpperCase().slice(0, 8) })
              }
              placeholder="SAR"
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Default fuel rate (L / km)</span>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={branding.defaultFuelRate ?? 0.69}
              onChange={(e) =>
                handleBrandingChange({
                  defaultFuelRate: Math.max(0.01, Number(e.target.value) || 0.69),
                })
              }
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold">Default diesel price / L</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={branding.defaultDieselPrice ?? 1.66}
              onChange={(e) =>
                handleBrandingChange({
                  defaultDieselPrice: Math.max(0, Number(e.target.value) || 0),
                })
              }
              className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </label>
        </div>

        <div className="pt-3 border-t border-[var(--line)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block text-sm font-medium">Waybill / Reference auto-numbering</span>
              <span className="block text-xs text-[var(--ink-2)]">
                Set your company&apos;s starting number once — every new trip gets the next number in sequence automatically.
              </span>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={branding.waybillAuto !== false}
                onChange={(e) => handleBrandingChange({ waybillAuto: e.target.checked })}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              Auto-assign on new trip
            </label>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 items-end">
            <label className="block">
              <span className="text-xs font-semibold">Starting / company waybill number</span>
              <input
                value={branding.waybillStart || ''}
                onChange={(e) => handleBrandingChange({ waybillStart: e.target.value })}
                placeholder="e.g. WB-1001, ZN-2027-001, or 5000"
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>
            <div className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs">
              <span className="block text-[var(--ink-2)]">Next new trip will get</span>
              <strong className="font-mono-tab text-sm text-[var(--accent)]">
                {branding.waybillAuto === false
                  ? 'Manual (auto off)'
                  : branding.waybillStart
                    ? nextWaybillFromBase(branding.waybillStart, data.trips) || 'Add digits (e.g. WB-1001)'
                    : 'Not set yet'}
              </strong>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Install on PC / Desktop Software */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[var(--line)] pb-3">
          <Package size={20} className="text-[var(--accent)]" />
          <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
            Install on PC / Desktop Software
          </h3>
        </div>

        <p className="text-xs text-[var(--ink-2)] leading-relaxed">
          Install <strong>{branding.appName || 'Zain Al Nojoom'}</strong> directly onto Windows, Mac, or mobile as standalone offline software — no app store required.
        </p>

        {/* Direct PC / Desktop App Install Card */}
        <div className="rounded-md border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="font-display text-base font-semibold uppercase tracking-wide text-[var(--ink)]">
              Install Directly on PC or Phone
            </h4>
            <p className="mt-1 text-xs text-[var(--ink-2)] leading-relaxed">
              {isInstalled
                ? 'Already installed and running as a standalone app with offline access.'
                : isInstallable
                  ? 'Creates a Desktop & Start Menu icon, opens in its own window, includes taskbar shortcuts, and works online or offline.'
                  : isIOS
                    ? 'On iPhone / iPad (Safari), tap Share and choose "Add to Home Screen".'
                    : 'In Chrome or Microsoft Edge on Windows/Mac, click the Install icon in the address bar (or menu ⋮ / ⋯ → Install app / Apps → Install this site as an app).'}
            </p>
          </div>
          {isInstalled ? (
            <span className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md border border-[var(--ok)]/40 bg-[var(--ok-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--ok)]">
              <Check size={14} />
              Installed on device
            </span>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
            >
              <MonitorDown size={15} />
              Install on PC
            </button>
          ) : null}
        </div>

        {/* Software Updates (no reinstalling required!) */}
        <div className="rounded-md border border-[var(--line)] bg-[var(--surface-2)]/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display text-base font-semibold uppercase tracking-wide text-[var(--ink)]">
                Software Updates
              </h4>
              {updateVersionLabel && (
                <span className="font-mono-tab text-[11px] font-semibold text-[var(--ink-2)]">
                  {updateVersionLabel}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[var(--ink-2)] leading-relaxed">
              {updateCheckStatus === 'applying'
                ? 'Applying update and reloading… all your data stays intact.'
                : updateCheckStatus === 'downloading'
                  ? `Downloading update from GitHub… ${updateProgress}%`
                  : updateAvailable
                    ? `A new update is ready${updateNotes ? `: "${updateNotes}"` : ''} — click Update now with no reinstalling.`
                    : updateCheckStatus === 'error' && updateError
                      ? updateError
                      : updateCheckStatus === 'up-to-date'
                        ? 'Your software is up to date. Every push to GitHub checks automatically when online.'
                        : 'Installed PC and mobile apps check GitHub automatically and notify you when a new version is ready — just click Update.'}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {updateAvailable && onApplyUpdate ? (
              <button
                type="button"
                disabled={updateCheckStatus === 'downloading' || updateCheckStatus === 'applying'}
                onClick={() => void onApplyUpdate()}
                className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw
                  size={14}
                  className={
                    updateCheckStatus === 'downloading' || updateCheckStatus === 'applying'
                      ? 'animate-spin'
                      : ''
                  }
                />
                {updateCheckStatus === 'applying'
                  ? 'Applying…'
                  : updateCheckStatus === 'downloading'
                    ? `Updating ${updateProgress}%`
                    : 'Update now'}
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  updateCheckStatus === 'checking' ||
                  updateCheckStatus === 'downloading' ||
                  updateCheckStatus === 'applying'
                }
                onClick={() => void handleCheckUpdates()}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw size={14} className={updateCheckStatus === 'checking' ? 'animate-spin' : ''} />
                {updateCheckStatus === 'checking' ? 'Checking…' : 'Check for updates'}
              </button>
            )}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3.5">
          <div className="rounded-md border border-[var(--line)] bg-[var(--surface-2)]/40 p-4 flex flex-col justify-between gap-3">
            <div>
              <h4 className="font-display text-base font-semibold uppercase tracking-wide">
                Windows .exe / Mac .dmg Kit (.zip)
              </h4>
              <p className="mt-1 text-xs text-[var(--ink-2)] leading-relaxed">
                Downloads <strong>one client-ready ZIP</strong> with <code className="font-mono-tab">BUILD-WINDOWS.bat</code>, <code className="font-mono-tab">RUN-DESKTOP.bat</code>, offline <code className="font-mono-tab">app.html</code>, and built-in <strong>GitHub auto-updater</strong>. Whenever you publish changes to GitHub, the client receives an <em>&ldquo;Update available&rdquo;</em> popup automatically — no reinstalling.
              </p>

              <label className="mt-3 block">
                <span className="text-[11px] font-semibold text-[var(--ink-2)]">
                  GitHub Repository for automatic updates (public repo)
                </span>
                <input
                  value={githubRepo}
                  onChange={(e) => setGithubRepo(e.target.value)}
                  placeholder="owner/repo (e.g. ahmadk333/zain-al-nojoom)"
                  className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 font-mono-tab text-xs focus:border-[var(--accent)] focus:outline-none"
                />
              </label>

              {githubRepo.trim() && normalizeGithubRepo(githubRepo) ? (
                <p className="mt-1 text-[11px] text-[var(--ok)]">
                  Linked to <strong>{normalizeGithubRepo(githubRepo)}</strong> — updates download automatically from GitHub Releases.
                </p>
              ) : (
                <label className="mt-2.5 block">
                  <span className="text-[11px] font-semibold text-[var(--ink-2)]">
                    Or Live Update URL (optional)
                  </span>
                  <input
                    value={liveUpdateUrl}
                    onChange={(e) => setLiveUpdateUrl(e.target.value)}
                    placeholder="https://your-app-url..."
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 font-mono-tab text-xs focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
              )}

              <label className="mt-2.5 flex items-start gap-2 text-[11px] text-[var(--ink-2)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeDataInKit}
                  onChange={(e) => setIncludeDataInKit(e.target.checked)}
                  className="mt-0.5 rounded border-[var(--line)] accent-[var(--accent)]"
                />
                <span>
                  Include my current records in offline <code className="font-mono-tab">app.html</code> (leave unchecked when giving to a different client company).
                </span>
              </label>
            </div>
            <button
              type="button"
              onClick={handleDownloadElectron}
              className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Download size={14} />
              Download PC Desktop Kit (.zip)
            </button>
          </div>

          <div className="rounded-md border border-[var(--line)] bg-[var(--surface-2)]/40 p-4 flex flex-col justify-between gap-3">
            <div>
              <h4 className="font-display text-base font-semibold uppercase tracking-wide">
                Portable Single-File App (.html)
              </h4>
              <p className="mt-1 text-xs text-[var(--ink-2)] leading-relaxed">
                Ready to run immediately. One self-contained offline file with your logo, {data.trips.length} trips, {data.trucks.length} trucks, {data.drivers.length} drivers, and {data.ledger.length} cashbook entries baked in.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadPortable}
              className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <FileCode2 size={14} />
              Download Portable Software
            </button>
          </div>
        </div>
      </section>

      {/* 6. Storage Status & Sync */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            {session?.mode === 'cloud' ? (
              <Cloud size={20} className="text-[var(--accent)]" />
            ) : (
              <HardDrive size={20} className="text-[var(--accent)]" />
            )}
            <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
              {session?.mode === 'cloud'
                ? 'Online Cloud Workspace (with Offline Cache)'
                : 'Offline Local Workspace'}
            </h3>
          </div>
          <button
            type="button"
            disabled={isSavingAll}
            onClick={() => void saveAllNow()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-60"
          >
            <RefreshCw size={13} className={isSavingAll ? 'animate-spin' : ''} />
            {isSavingAll ? 'Saving…' : 'Save offline & online'}
          </button>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded border border-[var(--line)] bg-[var(--surface-2)]/50 p-3">
            <span className="text-[var(--ink-2)] block">Connection</span>
            <strong className="mt-0.5 block text-sm">
              {isOnline ? 'Online' : 'Offline'}
            </strong>
          </div>
          <div className="rounded border border-[var(--line)] bg-[var(--surface-2)]/50 p-3">
            <span className="text-[var(--ink-2)] block">Sync status</span>
            <strong className="mt-0.5 block text-sm capitalize">
              {syncStatus.replace('-', ' ')}
            </strong>
          </div>
          <div className="rounded border border-[var(--line)] bg-[var(--surface-2)]/50 p-3">
            <span className="text-[var(--ink-2)] block">Last auto-save</span>
            <strong className="mt-0.5 block text-sm font-mono-tab">
              {lastSavedAt ? fmtFullDateTime(lastSavedAt) : 'Up to date'}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-7 gap-2 text-xs">
          {[
            ['Trips', data.trips.length],
            ['Trucks', data.trucks.length],
            ['Drivers', data.drivers.length],
            ['Containers', data.containers.length],
            ['Places', data.places.length],
            ['Cashbook', data.ledger.length],
            ['Documents', data.documents?.length || 0],
          ].map(([label, count]) => (
            <div
              key={label}
              className="rounded border border-[var(--line)] bg-[var(--surface-2)]/40 px-3 py-2 text-center"
            >
              <strong className="block font-display text-2xl leading-none tabular-nums">
                {count}
              </strong>
              <span className="mt-1 block text-[var(--ink-2)]">{label}</span>
            </div>
          ))}
        </div>

        {!autoImportDisabled && data.trips.filter((x) => x.id.startsWith('zn_trip_')).length < 29 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--warn)] bg-[var(--warn-soft)] p-3.5 text-xs">
            <span className="text-[var(--warn)]">
              Some trips from <strong>Zain_Nov_2026.pdf</strong> are missing ({data.trips.filter((x) => x.id.startsWith('zn_trip_')).length}/29 loaded). Click to restore all real PDF data now.
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void importZainNov2026Records()}
              className="inline-flex items-center gap-1.5 rounded bg-[var(--accent)] px-3 py-1.5 font-semibold text-[var(--accent-ink)] cursor-pointer disabled:opacity-50"
            >
              Restore all 29 PDF trips
            </button>
          </div>
        )}

        {session?.mode === 'cloud' && localMigrationCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] p-3.5 text-xs">
            <span className="text-[var(--ink)]">
              Found <strong>{localMigrationCount}</strong> records saved in Offline Local Mode on this device.
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSyncLocal()}
              className="inline-flex items-center gap-1.5 rounded bg-[var(--accent)] px-3 py-1.5 font-medium text-[var(--accent-ink)] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} />
              Sync local records to cloud
            </button>
          </div>
        )}
      </section>

      {/* 7. Data Backups & Quick Setup */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
          Data Backups & Quick Setup
        </h3>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => exportJsonBackup(data, form.company)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <Download size={14} />
            Download JSON backup
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer disabled:opacity-50"
          >
            <Upload size={14} />
            Restore from backup
          </button>
          {onOpenImport && (
            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--accent)]/50 bg-[var(--accent-soft)] px-3.5 py-2 text-xs font-semibold text-[var(--accent)] hover:opacity-90 cursor-pointer"
            >
              <Upload size={14} />
              Import from Excel / Word / PDF / Image
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportJson(e)}
            className="hidden"
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => void importZainNov2026Records()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
          >
            Import / Refresh Zain Nov 2026 data
          </button>
          <button
            type="button"
            onClick={() =>
              void addDefaultPlaces().then((n) => showToast(`${n} Saudi cities and ports added.`))
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            Add Saudi cities & ports
          </button>
          {hasSample && (
            <button
              type="button"
              onClick={() => void removeSampleRecords()}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--bad)] px-3.5 py-2 text-xs font-medium text-[var(--bad)] hover:bg-[var(--bad-soft)] cursor-pointer"
            >
              <Trash2 size={14} />
              Remove leftover sample records
            </button>
          )}
        </div>
      </section>

      {/* 8. New Year Reset & Remove Old Data */}
      <section className="rounded-lg border border-[var(--bad)]/40 bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div className="flex items-start gap-2.5">
            <CalendarX2 size={20} className="text-[var(--bad)] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
                Start New Year / Remove Old Data
              </h3>
              <p className="mt-0.5 text-xs text-[var(--ink-2)]">
                Clear previous year trips, cashbook, and driver uploads to start clean for the new year — optionally keeping your trucks, drivers, containers, and places.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setClearYearMode('before');
                setClearBeforeYear(currentYear + 1);
                setClearTrips(true);
                setClearLedger(true);
                setClearUploads(true);
                setClearDocs(false);
                setClearFleetLists(false);
              }}
              className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
            >
              New Year (keep fleet)
            </button>
            <button
              type="button"
              onClick={() => {
                setClearYearMode('all');
                setClearTrips(true);
                setClearLedger(true);
                setClearUploads(true);
                setClearDocs(true);
                setClearFleetLists(true);
              }}
              className="rounded-md border border-[var(--bad)]/40 bg-[var(--bad-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bad)] hover:opacity-90 cursor-pointer"
            >
              Clear everything (blank)
            </button>
          </div>
        </div>

        {/* Date Scope */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              name="clearYearMode"
              checked={clearYearMode === 'before'}
              onChange={() => setClearYearMode('before')}
              className="accent-[var(--accent)]"
            />
            <span className="font-medium">Remove data before year</span>
          </label>
          <select
            value={clearBeforeYear}
            disabled={clearYearMode !== 'before'}
            onChange={(e) => setClearBeforeYear(Number(e.target.value))}
            className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-mono-tab text-xs font-semibold disabled:opacity-45"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y} (removes {y - 1} &amp; earlier)
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 cursor-pointer sm:ml-3">
            <input
              type="radio"
              name="clearYearMode"
              checked={clearYearMode === 'all'}
              onChange={() => setClearYearMode('all')}
              className="accent-[var(--accent)]"
            />
            <span className="font-medium">Remove all years</span>
          </label>
        </div>

        {/* Checkboxes for what to remove */}
        <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
          <label className="flex items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 cursor-pointer">
            <span className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={clearTrips}
                onChange={(e) => setClearTrips(e.target.checked)}
                className="h-4 w-4 accent-[var(--bad)]"
              />
              Trips
            </span>
            <span className="font-mono-tab text-[var(--ink-2)]">{clearPreview.trips} to remove</span>
          </label>
          <label className="flex items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 cursor-pointer">
            <span className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={clearLedger}
                onChange={(e) => setClearLedger(e.target.checked)}
                className="h-4 w-4 accent-[var(--bad)]"
              />
              Cashbook (Income &amp; Expenses)
            </span>
            <span className="font-mono-tab text-[var(--ink-2)]">{clearPreview.ledger} to remove</span>
          </label>
          <label className="flex items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 cursor-pointer">
            <span className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={clearUploads}
                onChange={(e) => setClearUploads(e.target.checked)}
                className="h-4 w-4 accent-[var(--bad)]"
              />
              Driver Mobile Uploads
            </span>
            <span className="font-mono-tab text-[var(--ink-2)]">{clearPreview.uploads} to remove</span>
          </label>
          <label className="flex items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 cursor-pointer">
            <span className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={clearDocs}
                onChange={(e) => setClearDocs(e.target.checked)}
                className="h-4 w-4 accent-[var(--bad)]"
              />
              Documents &amp; PDFs
            </span>
            <span className="font-mono-tab text-[var(--ink-2)]">{clearPreview.documents} to remove</span>
          </label>
          <label className="sm:col-span-2 flex items-center justify-between gap-2 rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 cursor-pointer">
            <span className="inline-flex items-center gap-2 font-medium">
              <input
                type="checkbox"
                checked={clearFleetLists}
                onChange={(e) => setClearFleetLists(e.target.checked)}
                className="h-4 w-4 accent-[var(--bad)]"
              />
              Trucks, Drivers, Containers &amp; Places{' '}
              <span className="font-normal text-[var(--ink-2)]">(leave unchecked to keep your fleet)</span>
            </span>
            <span className="font-mono-tab text-[var(--ink-2)]">
              {clearPreview.fleetLists} to remove
            </span>
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={backupBeforeClear}
            onChange={(e) => setBackupBeforeClear(e.target.checked)}
            className="h-4 w-4 accent-[var(--ok)]"
          />
          <span>
            Automatically download a full JSON backup before removing old data (recommended)
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[var(--ink-2)]">
            Total selected to remove:{' '}
            <strong className="font-mono-tab text-[var(--ink)]">{clearPreview.total}</strong>{' '}
            record{clearPreview.total === 1 ? '' : 's'}. Old data will not reload automatically after restart.
          </p>
          <button
            type="button"
            disabled={clearPreview.total === 0 || clearingData}
            onClick={() => {
              setClearConfirmText('');
              setShowClearModal(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bad)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45 cursor-pointer"
          >
            <Trash2 size={14} />
            Remove Old Data &amp; Start Fresh
          </button>
        </div>
      </section>

      {showClearModal &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 backdrop-blur-[1px] p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-data-modal-title"
            onClick={() => {
              if (!clearingData) setShowClearModal(false);
            }}
          >
            <div
              className="w-full max-w-md rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 text-[var(--bad)]">
                  <AlertTriangle size={20} className="shrink-0" />
                  <h4
                    id="clear-data-modal-title"
                    className="font-display text-lg font-bold uppercase tracking-wide"
                  >
                    Confirm Remove Old Data
                  </h4>
                </div>
                <button
                  type="button"
                  disabled={clearingData}
                  onClick={() => setShowClearModal(false)}
                  aria-label="Close confirmation dialog"
                  className="rounded p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] cursor-pointer disabled:opacity-40"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="rounded-md border border-[var(--bad)]/35 bg-[var(--bad-soft)] p-3 text-xs text-[var(--ink)] space-y-1">
                <p>
                  This will permanently remove{' '}
                  <strong className="font-mono-tab">{clearPreview.total}</strong> record
                  {clearPreview.total === 1 ? '' : 's'}
                  {clearYearMode === 'before'
                    ? ` from before ${clearBeforeYear}`
                    : ' across all years'}
                  :
                </p>
                <p className="font-mono-tab text-[11px] text-[var(--ink-2)]">
                  {[
                    clearPreview.trips > 0 ? `${clearPreview.trips} trips` : '',
                    clearPreview.ledger > 0 ? `${clearPreview.ledger} cashbook` : '',
                    clearPreview.uploads > 0 ? `${clearPreview.uploads} driver uploads` : '',
                    clearPreview.documents > 0 ? `${clearPreview.documents} documents` : '',
                    clearPreview.fleetLists > 0 ? `${clearPreview.fleetLists} fleet items` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="pt-1 font-medium text-[var(--ok)]">
                  {backupBeforeClear
                    ? 'A full JSON backup file will download automatically first so you can restore anytime.'
                    : 'No automatic backup will be downloaded.'}
                </p>
              </div>

              <label className="block text-xs">
                <span className="font-semibold">
                  Type <strong className="font-mono-tab text-[var(--bad)]">DELETE</strong> to confirm:
                </span>
                <input
                  type="text"
                  autoFocus
                  value={clearConfirmText}
                  onChange={(e) => setClearConfirmText(e.target.value)}
                  placeholder="DELETE"
                  className="mt-1.5 w-full rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-sm uppercase tracking-wider focus:border-[var(--bad)] focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={clearingData}
                  onClick={() => setShowClearModal(false)}
                  className="rounded-md border border-[var(--line)] px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={clearingData || clearConfirmText.trim().toUpperCase() !== 'DELETE'}
                  onClick={() => void handleConfirmClearData()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bad)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-45 cursor-pointer"
                >
                  <Trash2 size={13} />
                  {clearingData ? 'Removing…' : 'Confirm & Start Fresh'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
