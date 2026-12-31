import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  Fuel,
  Gauge,
  Globe,
  KeyRound,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  buildDriverAppUrl,
  buildDriverWhatsAppMessage,
  buildMonthChoices,
  copyTextSafe,
  DEFAULT_PUBLIC_DRIVER_APP_URL,
  downloadDataUrl,
  DRIVER_UPLOAD_CATEGORIES,
  isPublicShareableUrl,
  normalizeBaseWebUrl,
} from '../lib/driverPortal';
import { fmtFullDateTime, fmtMoney, fmtMonthLabel, isoDate, newId } from '../lib/fleet';
import { DriverSubmission, DriverUploadCategory } from '../types';

interface DriverUploadsViewProps {
  onOpenDriverPreview: (portalCode?: string) => void;
}

export const DriverUploadsView: React.FC<DriverUploadsViewProps> = ({ onOpenDriverPreview }) => {
  const { branding, session, updateBranding } = useAuth();
  const {
    data,
    driverSubmissions,
    portalConfig,
    ensureDriverPortal,
    rotateDriverPortal,
    toggleDriverPortalActive,
    saveDriverCredentials,
    updateDriverSubmissionStatus,
    deleteDriverSubmission,
    putRecord,
    showToast,
  } = useFleet();

  const [monthFilter, setMonthFilter] = useState('ALL');
  const [catFilter, setCatFilter] = useState<'ALL' | DriverUploadCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Pending' | 'Reviewed' | 'Filed'>('ALL');
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [portalBusy, setPortalBusy] = useState(false);
  const [lightbox, setLightbox] = useState<DriverSubmission | null>(null);
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState(branding.driverAppUrl || '');
  const [credOpen, setCredOpen] = useState(false);
  const [driverIdDraft, setDriverIdDraft] = useState('');
  const [driverPwdDraft, setDriverPwdDraft] = useState('');
  const [driverOldPwdDraft, setDriverOldPwdDraft] = useState('');
  const [showDriverPwd, setShowDriverPwd] = useState(false);
  const [credSaving, setCredSaving] = useState(false);
  const [credFeedback, setCredFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  const monthChoices = useMemo(
    () => buildMonthChoices(driverSubmissions.map((s) => s.monthKey)),
    [driverSubmissions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return driverSubmissions.filter((s) => {
      if (monthFilter !== 'ALL' && s.monthKey !== monthFilter) return false;
      if (catFilter !== 'ALL' && s.category !== catFilter) return false;
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (q) {
        const hay = [
          s.driverName,
          s.truckPlate,
          s.containerNo,
          s.tripNo,
          s.category,
          s.locationText,
          s.notes,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catFilter, driverSubmissions, monthFilter, search, statusFilter]);

  const driverUrl = portalConfig
    ? buildDriverAppUrl(portalConfig.portalCode, branding.driverAppUrl)
    : buildDriverAppUrl(undefined, branding.driverAppUrl);

  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleEnablePortal = async () => {
    setPortalBusy(true);
    try {
      await ensureDriverPortal();
    } finally {
      setPortalBusy(false);
    }
  };

  const handleRotatePortal = async () => {
    setPortalBusy(true);
    try {
      await rotateDriverPortal();
    } finally {
      setPortalBusy(false);
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextSafe(driverUrl);
    if (ok) {
      setCopied(true);
      showToast('Clickable driver mobile app link copied.');
      window.setTimeout(() => setCopied(false), 1800);
    } else {
      showToast('Copy failed. Tap or select the link below to copy.', 'bad');
    }
  };

  const handleWhatsAppShare = () => {
    const text = buildDriverWhatsAppMessage(
      branding.appName || 'Zain Al Nojoom',
      driverUrl,
      portalConfig?.portalCode,
      portalConfig?.driverLoginId
    );
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const handleNativeShare = async () => {
    try {
      await navigator.share({
        title: `${branding.appName || 'Zain Al Nojoom'} Driver Mobile App`,
        text: buildDriverWhatsAppMessage(
          branding.appName || 'Zain Al Nojoom',
          driverUrl,
          portalConfig?.portalCode,
          portalConfig?.driverLoginId
        ),
        url: driverUrl,
      });
    } catch {
      // user cancelled or unsupported
    }
  };

  const handleCopyDriverId = async () => {
    if (!portalConfig?.driverLoginId) return;
    const ok = await copyTextSafe(portalConfig.driverLoginId);
    if (ok) {
      setCopiedId(true);
      showToast('Driver ID copied.');
      window.setTimeout(() => setCopiedId(false), 1800);
    }
  };

  const handleSaveDriverCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredFeedback(null);
    setCredSaving(true);
    try {
      const res = await saveDriverCredentials({
        loginId: driverIdDraft,
        password: driverPwdDraft,
        currentPassword: driverOldPwdDraft || undefined,
      });
      setCredFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setDriverPwdDraft('');
        setDriverOldPwdDraft('');
      }
    } finally {
      setCredSaving(false);
    }
  };

  const handleSaveCustomUrl = () => {
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      updateBranding({ driverAppUrl: '' });
      setEditingUrl(false);
      showToast('Reset Driver App link to default public web address.');
      return;
    }
    const normalized = normalizeBaseWebUrl(trimmed);
    if (!isPublicShareableUrl(normalized, true)) {
      showToast('Enter a valid public https:// web address (not localhost or 127.0.0.1).', 'bad');
      return;
    }
    updateBranding({ driverAppUrl: normalized });
    setUrlDraft(normalized);
    setEditingUrl(false);
    showToast('Saved custom Driver Mobile App web address.');
  };

  const handleSaveToDocuments = async (sub: DriverSubmission) => {
    if (!sub.attachmentDataUrl && !sub.notes && !sub.locationText) return;
    const docId = newId('doc_drv_');
    const isPdf = sub.attachmentMime === 'application/pdf';
    const isImg = Boolean(sub.attachmentMime?.startsWith('image/'));
    const now = Date.now();
    await putRecord('documents', docId, {
      title: `${sub.category} — ${sub.truckPlate || sub.driverName} (${fmtMonthLabel(sub.monthKey)})`,
      category: 'Driver / Vehicle',
      kind: isPdf ? 'pdf' : isImg ? 'image' : 'text',
      mimeType: sub.attachmentMime || (isImg ? 'image/jpeg' : isPdf ? 'application/pdf' : 'text/plain'),
      fileName: sub.attachmentName || `${sub.category.toLowerCase().replace(/\W+/g, '-')}.jpg`,
      dataUrl: sub.attachmentDataUrl || '',
      textContent:
        !isPdf && !isImg
          ? [
              `Driver: ${sub.driverName}`,
              sub.truckPlate ? `Truck: ${sub.truckPlate}` : '',
              sub.containerNo ? `Container: ${sub.containerNo}` : '',
              sub.tripNo ? `Trip: ${sub.tripNo}` : '',
              sub.odometerKm ? `Odometer KM: ${sub.odometerKm}` : '',
              sub.dieselAmount ? `Diesel: ${sub.dieselAmount} SAR` : '',
              sub.locationText ? `Location: ${sub.locationText}` : '',
              sub.mapUrl ? `Map: ${sub.mapUrl}` : '',
              sub.notes ? `Notes: ${sub.notes}` : '',
            ]
              .filter(Boolean)
              .join('\n')
          : '',
      notes: [
        `Uploaded by driver ${sub.driverName}`,
        sub.truckPlate ? `Plate: ${sub.truckPlate}` : '',
        sub.containerNo ? `Container: ${sub.containerNo}` : '',
        sub.tripNo ? `Trip: ${sub.tripNo}` : '',
        sub.odometerKm ? `KM: ${sub.odometerKm}` : '',
        sub.dieselAmount ? `Diesel: ${sub.dieselAmount} SAR` : '',
        sub.mapUrl ? `Map: ${sub.mapUrl}` : '',
        sub.notes || '',
      ]
        .filter(Boolean)
        .join(' · '),
      createdAt: now,
      updatedAt: now,
    });
    await updateDriverSubmissionStatus(sub.id, 'Filed', `Document saved`);
    showToast('Saved driver upload to Documents.');
  };

  const handleLogDieselExpense = async (sub: DriverSubmission) => {
    if (!sub.dieselAmount || sub.dieselAmount <= 0) return;
    const truck = data.trucks.find(
      (t) => t.plate.replace(/\s+/g, '').toUpperCase() === (sub.truckPlate || '').replace(/\s+/g, '').toUpperCase()
    );
    const now = sub.createdAt || Date.now();
    await putRecord('ledger', newId('led_drv_'), {
      type: 'expense',
      date: isoDate(now),
      ts: now,
      category: 'Diesel / Fuel',
      title: `Diesel — ${sub.truckPlate || sub.driverName}${sub.dieselLiters ? ` (${sub.dieselLiters} L)` : ''}`,
      party: sub.driverName,
      reference: sub.tripNo || 'Driver Upload',
      paymentMethod: 'Cash',
      amount: sub.dieselAmount,
      truckId: truck?.id || '',
      notes: [
        'Logged from Driver Mobile App',
        sub.odometerKm ? `Dashboard KM: ${sub.odometerKm}` : '',
        sub.locationText ? `Location: ${sub.locationText}` : '',
        sub.notes || '',
      ]
        .filter(Boolean)
        .join(' · '),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    await updateDriverSubmissionStatus(sub.id, 'Filed', `Expense ${fmtMoney(sub.dieselAmount, branding.currency)}`);
    showToast(`Added ${fmtMoney(sub.dieselAmount, branding.currency)} diesel expense to Sales & Cost.`);
  };

  const handleSavePlace = async (sub: DriverSubmission) => {
    if (!sub.mapUrl && !sub.locationText) return;
    const now = Date.now();
    await putRecord('places', newId('pl_drv_'), {
      name: (sub.locationText || `${sub.driverName} Check-in`).slice(0, 120),
      region: '',
      type: 'Customer site',
      mapUrl: sub.mapUrl || '',
      sharedBy: sub.driverName,
      notes: [
        `Shared via Driver Mobile App`,
        sub.truckPlate ? `Truck: ${sub.truckPlate}` : '',
        sub.containerNo ? `Container: ${sub.containerNo}` : '',
        sub.notes || '',
      ]
        .filter(Boolean)
        .join(' · '),
      createdAt: now,
      updatedAt: now,
    });
    await updateDriverSubmissionStatus(sub.id, 'Filed', 'Location saved');
    showToast('Saved location to Places & Locations.');
  };

  const pendingCount = driverSubmissions.filter((s) => s.status === 'Pending').length;

  return (
    <div className="space-y-5">
      {/* Driver Mobile App Share Banner */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1 max-w-2xl">
            <div className="flex items-center gap-2">
              <Smartphone size={18} className="text-[var(--accent)]" />
              <h2 className="font-display text-xl font-semibold uppercase tracking-wide">
                Driver Mobile App &amp; Uploads Inbox
              </h2>
              {pendingCount > 0 && (
                <span className="rounded bg-[var(--warn-soft)] px-2 py-0.5 text-xs font-semibold text-[var(--warn)]">
                  {pendingCount} pending
                </span>
              )}
            </div>
            <p className="text-sm text-[var(--ink-2)]">
              Share the mobile link and company code with your drivers—they can open it directly or tap <strong>Install App</strong> to save it on their phone home screen. Loaded container photos, diesel receipts, dashboard KM, GPS pins, and documents appear here automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!portalConfig ? (
              <button
                type="button"
                disabled={portalBusy}
                onClick={() => void handleEnablePortal()}
                className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-60"
              >
                <Smartphone size={15} />
                {portalBusy ? 'Activating…' : 'Enable Driver Mobile App'}
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Link Copied' : 'Copy Driver Link'}
                </button>
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <MessageCircle size={14} className="text-[var(--ok)]" />
                  Send via WhatsApp
                </button>
                {canNativeShare && (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <Share2 size={14} />
                    Share
                  </button>
                )}
                <a
                  href={driverUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--surface-2)]"
                >
                  <ExternalLink size={14} />
                  Open Link
                </a>
                <button
                  type="button"
                  onClick={() => onOpenDriverPreview(portalConfig.portalCode)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Smartphone size={14} />
                  Preview Here
                </button>
              </>
            )}
          </div>
        </div>

        {session?.mode === 'local' && (
          <div className="mt-3 flex items-start gap-2 rounded-md border border-[var(--warn)]/40 bg-[var(--warn-soft)] px-3 py-2 text-xs text-[var(--warn)]">
            <WifiOff size={14} className="mt-0.5 shrink-0" />
            <span>
              You are currently signed in with an <strong>Offline Local</strong> account. Drivers sending photos from their own phones can only reach your office when you sign in with an <strong>Online (Cloud)</strong> account.
            </span>
          </div>
        )}

        {portalConfig && (
          <div className="mt-4 space-y-2.5 border-t border-[var(--line)] pt-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <span className="text-[var(--ink-2)] shrink-0">
                  Company Code:{' '}
                  <strong className="font-mono-tab rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5 text-sm text-[var(--accent)]">
                    {portalConfig.portalCode}
                  </strong>
                </span>
                <a
                  href={driverUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Open clickable driver mobile app link"
                  className="inline-flex items-center gap-1.5 min-w-0 max-w-full sm:max-w-lg rounded border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1 font-mono-tab text-[12px] font-medium text-[var(--accent)] underline underline-offset-2 hover:bg-[var(--accent-soft)] transition-colors"
                >
                  <Link2 size={13} className="shrink-0" />
                  <span className="truncate">{driverUrl}</span>
                  <ExternalLink size={12} className="shrink-0 opacity-80" />
                </a>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setUrlDraft(branding.driverAppUrl || '');
                    setEditingUrl((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2.5 py-1 font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Pencil size={12} />
                  Web URL
                </button>
                <button
                  type="button"
                  onClick={() => void toggleDriverPortalActive(!portalConfig.active)}
                  className={`rounded-md border px-2.5 py-1 font-semibold cursor-pointer ${
                    portalConfig.active
                      ? 'border-[var(--ok)]/40 bg-[var(--ok-soft)] text-[var(--ok)]'
                      : 'border-[var(--bad)]/40 bg-[var(--bad-soft)] text-[var(--bad)]'
                  }`}
                >
                  {portalConfig.active ? 'Active' : 'Paused'}
                </button>
                <button
                  type="button"
                  disabled={portalBusy}
                  onClick={() => void handleRotatePortal()}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2.5 py-1 font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <RefreshCw size={12} />
                  New Code
                </button>
              </div>
            </div>

            <p className="text-[11px] text-[var(--ink-2)] leading-relaxed">
              Drivers open this link in Chrome or Safari and tap <strong>Install</strong> to save the <strong>Zain Driver</strong> app on their phone. First-time setup for the free live link: in GitHub enable <strong>Settings → Pages → Source: GitHub Actions</strong>, and in Firebase add <strong>ahmadk333.github.io</strong> under <strong>Authentication → Settings → Authorized domains</strong> (or paste your own hosted site via <strong>Web URL</strong>).
            </p>

            {editingUrl && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--bg)] p-2.5">
                <Globe size={14} className="text-[var(--accent)] shrink-0" />
                <input
                  type="url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder={DEFAULT_PUBLIC_DRIVER_APP_URL}
                  className="flex-1 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 font-mono-tab text-xs focus:outline-none focus:border-[var(--accent)]"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleSaveCustomUrl}
                    className="rounded bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    Save URL
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingUrl(false)}
                    className="rounded border border-[var(--line)] px-2.5 py-1.5 text-xs hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Shared Driver Login (ID & Password for all drivers) */}
            <div className="mt-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <KeyRound size={15} className="text-[var(--accent)] shrink-0" />
                  <span className="text-xs font-semibold uppercase tracking-wide text-[var(--ink)]">
                    Shared Driver Login (ID &amp; Password)
                  </span>
                  {portalConfig.driverLoginId ? (
                    <span className="inline-flex items-center gap-1 rounded border border-[var(--ok)]/40 bg-[var(--ok-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ok)]">
                      <ShieldCheck size={12} />
                      Active ID: <span className="font-mono-tab">{portalConfig.driverLoginId}</span>
                    </span>
                  ) : (
                    <span className="rounded border border-[var(--warn)]/40 bg-[var(--warn-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--warn)]">
                      Not created yet
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {portalConfig.driverLoginId && (
                    <button
                      type="button"
                      onClick={() => void handleCopyDriverId()}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      {copiedId ? <Check size={12} /> : <Copy size={12} />}
                      {copiedId ? 'ID Copied' : 'Copy ID'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDriverIdDraft(portalConfig.driverLoginId || 'zain-driver');
                      setCredFeedback(null);
                      setCredOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-3 py-1 text-[11px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    <KeyRound size={12} />
                    {credOpen
                      ? 'Hide'
                      : portalConfig.driverLoginId
                        ? 'Change ID / Password'
                        : 'Create Driver ID & Password'}
                  </button>
                </div>
              </div>

              <p className="text-[11px] text-[var(--ink-2)] leading-snug">
                Create one Driver ID and password here so all drivers sign in on their mobile app with the same login. Drivers can only upload photos/docs and never see office data.
              </p>

              {credOpen && (
                <form
                  onSubmit={(e) => void handleSaveDriverCreds(e)}
                  className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 pt-2 border-t border-[var(--line)]"
                >
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--ink-2)] mb-1">
                      Driver Login ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={driverIdDraft}
                      onChange={(e) => setDriverIdDraft(e.target.value)}
                      placeholder="e.g. zain-driver"
                      className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 font-mono-tab text-xs focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--ink-2)] mb-1">
                      {portalConfig.driverLoginId ? 'New Password (min 6) *' : 'Driver Password (min 6) *'}
                    </label>
                    <div className="relative">
                      <input
                        type={showDriverPwd ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={driverPwdDraft}
                        onChange={(e) => setDriverPwdDraft(e.target.value)}
                        placeholder="At least 6 characters"
                        className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] pl-2.5 pr-8 py-1.5 text-xs focus:outline-none focus:border-[var(--accent)]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowDriverPwd((v) => !v)}
                        aria-label={showDriverPwd ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
                      >
                        {showDriverPwd ? <EyeOff size={13} /> : <Eye size={13} />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--ink-2)] mb-1">
                      Current Password (only if changing same ID)
                    </label>
                    <input
                      type={showDriverPwd ? 'text' : 'password'}
                      value={driverOldPwdDraft}
                      onChange={(e) => setDriverOldPwdDraft(e.target.value)}
                      placeholder="Optional for new ID"
                      className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-xs focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center justify-between gap-2 pt-1">
                    <p className="text-[11px] text-[var(--ink-2)]">
                      One-time Firebase setup: enable <strong>Authentication → Sign-in method → Email/Password</strong>. Passwords are encrypted and never saved in plain text.
                    </p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setCredOpen(false)}
                        className="rounded-md border border-[var(--line)] px-3 py-1.5 text-xs hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={credSaving}
                        className="rounded-md bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
                      >
                        {credSaving ? 'Saving…' : 'Save Driver Login'}
                      </button>
                    </div>
                  </div>

                  {credFeedback && (
                    <p
                      role="status"
                      className={`sm:col-span-2 lg:col-span-3 rounded-md border px-2.5 py-1.5 text-xs ${
                        credFeedback.ok
                          ? 'border-[var(--ok)]/40 bg-[var(--ok-soft)] text-[var(--ok)]'
                          : 'border-[var(--bad)]/40 bg-[var(--bad-soft)] text-[var(--bad)]'
                      }`}
                    >
                      {credFeedback.text}
                    </p>
                  )}
                </form>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-2)]"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search driver, plate, container, trip, or location…"
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] pl-9 pr-3 py-2 text-sm focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm"
        >
          <option value="ALL">All months</option>
          {monthChoices.map((m) => (
            <option key={m} value={m}>
              {fmtMonthLabel(m)}
            </option>
          ))}
        </select>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value as 'ALL' | DriverUploadCategory)}
          className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm"
        >
          <option value="ALL">All types</option>
          {DRIVER_UPLOAD_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.id}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(e.target.value as 'ALL' | 'Pending' | 'Reviewed' | 'Filed')
          }
          className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm"
        >
          <option value="ALL">All statuses</option>
          <option value="Pending">Pending</option>
          <option value="Reviewed">Reviewed</option>
          <option value="Filed">Filed</option>
        </select>
      </div>

      {/* Submissions Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--line)] bg-[var(--surface)] p-10 text-center space-y-2">
          <p className="font-display text-xl font-semibold uppercase tracking-wide">
            No driver uploads yet
          </p>
          <p className="text-sm text-[var(--ink-2)] max-w-md mx-auto">
            {portalConfig
              ? 'Send the Driver App link above to your drivers. When they take a loaded container photo, diesel receipt, dashboard KM, or location pin, it shows up here right away.'
              : 'Click "Enable Driver Mobile App" above to generate a shareable link and code for your drivers.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((sub) => {
            const isImg = Boolean(
              sub.attachmentDataUrl && sub.attachmentMime?.startsWith('image/')
            );
            return (
              <article
                key={sub.id}
                className="flex flex-col rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden"
              >
                {isImg ? (
                  <button
                    type="button"
                    onClick={() => setLightbox(sub)}
                    className="relative h-44 w-full bg-[var(--surface-2)] overflow-hidden cursor-pointer group"
                  >
                    <img
                      src={sub.attachmentDataUrl}
                      alt={sub.category}
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                    />
                    <span className="absolute left-2.5 top-2.5 rounded bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {sub.category}
                    </span>
                    <span
                      className={`absolute right-2.5 top-2.5 rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        sub.status === 'Pending'
                          ? 'bg-[var(--warn)] text-white'
                          : 'bg-[var(--ok)] text-white'
                      }`}
                    >
                      {sub.status}
                    </span>
                  </button>
                ) : (
                  <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--bg)] px-4 py-3">
                    <span className="text-xs font-semibold text-[var(--accent)]">{sub.category}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        sub.status === 'Pending'
                          ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                          : 'bg-[var(--ok-soft)] text-[var(--ok)]'
                      }`}
                    >
                      {sub.status}
                    </span>
                  </div>
                )}

                <div className="flex flex-1 flex-col p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{sub.driverName}</p>
                      <p className="text-xs text-[var(--ink-2)] truncate">
                        {sub.truckPlate || 'Plate not set'}
                        {sub.containerNo ? ` · ${sub.containerNo}` : ''}
                        {sub.tripNo ? ` · ${sub.tripNo}` : ''}
                      </p>
                    </div>
                    <span className="font-mono-tab text-[11px] text-[var(--ink-2)] shrink-0">
                      {fmtMonthLabel(sub.monthKey)}
                    </span>
                  </div>

                  {(sub.dieselAmount || sub.odometerKm || sub.dieselLiters) && (
                    <div className="flex flex-wrap gap-2 text-xs font-mono-tab">
                      {sub.dieselAmount ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent)]">
                          <Fuel size={12} />
                          {fmtMoney(sub.dieselAmount, branding.currency)}
                          {sub.dieselLiters ? ` (${sub.dieselLiters} L)` : ''}
                        </span>
                      ) : null}
                      {sub.odometerKm ? (
                        <span className="inline-flex items-center gap-1 rounded border border-[var(--line)] bg-[var(--bg)] px-2 py-0.5">
                          <Gauge size={12} />
                          {sub.odometerKm.toLocaleString()} km
                        </span>
                      ) : null}
                    </div>
                  )}

                  {(sub.locationText || sub.mapUrl) && (
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-1 text-[var(--ink-2)] truncate">
                        <MapPin size={13} className="shrink-0 text-[var(--accent)]" />
                        <span className="truncate">{sub.locationText || 'GPS pin attached'}</span>
                      </span>
                      {sub.mapUrl && (
                        <a
                          href={sub.mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="shrink-0 font-semibold text-[var(--accent)] hover:underline"
                        >
                          Map
                        </a>
                      )}
                    </div>
                  )}

                  {sub.notes && (
                    <p className="text-xs text-[var(--ink)] bg-[var(--bg)] rounded p-2 line-clamp-3">
                      {sub.notes}
                    </p>
                  )}

                  <p className="text-[11px] text-[var(--ink-2)]">
                    {fmtFullDateTime(sub.createdAt)}
                    {sub.filedRef ? ` · ${sub.filedRef}` : ''}
                  </p>

                  {/* Quick Filing Actions */}
                  <div className="mt-auto flex flex-wrap gap-1.5 pt-2 border-t border-[var(--line)]">
                    {(sub.attachmentDataUrl || sub.notes) && (
                      <button
                        type="button"
                        onClick={() => void handleSaveToDocuments(sub)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <FilePlus2 size={12} />
                        Save Doc
                      </button>
                    )}
                    {sub.dieselAmount && sub.dieselAmount > 0 ? (
                      <button
                        type="button"
                        onClick={() => void handleLogDieselExpense(sub)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <Fuel size={12} />
                        Add Expense
                      </button>
                    ) : null}
                    {sub.mapUrl ? (
                      <button
                        type="button"
                        onClick={() => void handleSavePlace(sub)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <MapPin size={12} />
                        Save Place
                      </button>
                    ) : null}
                    {sub.attachmentDataUrl && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadDataUrl(
                            sub.attachmentDataUrl!,
                            sub.attachmentName || `${sub.category}-${sub.truckPlate || 'upload'}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                      >
                        <Download size={12} />
                        Download
                      </button>
                    )}
                    {sub.status === 'Pending' && (
                      <button
                        type="button"
                        onClick={() => void updateDriverSubmissionStatus(sub.id, 'Reviewed')}
                        className="inline-flex items-center gap-1 rounded border border-[var(--ok)]/40 bg-[var(--ok-soft)] px-2 py-1 text-[11px] font-semibold text-[var(--ok)] cursor-pointer"
                      >
                        <CheckCircle2 size={12} />
                        Mark Reviewed
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void deleteDriverSubmission(sub.id)}
                      aria-label="Delete upload"
                      className="ml-auto inline-flex items-center rounded border border-[var(--line)] p-1 text-[var(--bad)] hover:bg-[var(--bad-soft)] cursor-pointer"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Full-size Photo Viewer Modal */}
      {lightbox && lightbox.attachmentDataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightbox(null)}
        >
          <div
            className="relative max-h-[92vh] max-w-4xl w-full rounded-lg bg-[var(--surface)] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <div>
                <p className="text-sm font-semibold">
                  {lightbox.category} — {lightbox.driverName} ({lightbox.truckPlate || '—'})
                </p>
                <p className="text-xs text-[var(--ink-2)]">{fmtFullDateTime(lightbox.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadDataUrl(
                      lightbox.attachmentDataUrl!,
                      lightbox.attachmentName || 'driver-photo.jpg'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Download size={13} />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setLightbox(null)}
                  className="rounded-md p-1.5 hover:bg-[var(--surface-2)] cursor-pointer"
                  aria-label="Close viewer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center bg-black/90 p-2 max-h-[80vh] overflow-auto">
              <img
                src={lightbox.attachmentDataUrl}
                alt={lightbox.category}
                className="max-h-[76vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
