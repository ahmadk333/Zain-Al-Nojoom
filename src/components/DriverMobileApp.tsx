import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { signInWithEmailAndPassword } from 'firebase/auth';
import {
  ArrowLeft,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Fuel,
  Gauge,
  History,
  ImagePlus,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  PackageCheck,
  Send,
  Share,
  ShieldAlert,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  buildDriverAppUrl,
  buildDriverAuthEmail,
  copyTextSafe,
  detectInAppBrowser,
  DRIVER_UPLOAD_CATEGORIES,
  fmtFileSize,
  loadLocalDriverSubmissions,
  loadLocalPortal,
  loadSavedDriverProfile,
  normalizeDriverLoginId,
  normalizePortalCode,
  readDriverAttachment,
  saveLocalDriverSubmissions,
  saveSavedDriverProfile,
  setDriverDeviceMode,
} from '../lib/driverPortal';
import {
  auth,
  authPersistenceReady,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { fmtFullDateTime, monthKeyFromTs, newId } from '../lib/fleet';
import {
  DriverPortalConfig,
  DriverSubmission,
  DriverUploadCategory,
} from '../types';
import { Logo } from './Logo';

interface DriverMobileAppProps {
  initialCode?: string;
  isOfficePreview?: boolean;
  onExitDriverMode?: () => void;
}

const CAT_ICON: Record<DriverUploadCategory, React.FC<{ size?: number; className?: string }>> = {
  'Loaded Container': PackageCheck,
  'Diesel Receipt': Fuel,
  'Dashboard / Odometer': Gauge,
  'POD / Delivery Note': FileText,
  'Location Check-in': MapPin,
  'Damage / Issue': ShieldAlert,
  'Other Document': Upload,
};

export const DriverMobileApp: React.FC<DriverMobileAppProps> = ({
  initialCode = '',
  isOfficePreview = false,
  onExitDriverMode,
}) => {
  const { session, authReady, branding, signInWithGoogle, signOut } = useAuth();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const savedProfile = useRef(loadSavedDriverProfile());
  const isInAppBrowser = useRef(detectInAppBrowser());

  const [showInstallGuide, setShowInstallGuide] = useState(false);
  const [installBannerDismissed, setInstallBannerDismissed] = useState(false);

  const [tab, setTab] = useState<'upload' | 'history'>('upload');
  const [portalCode, setPortalCode] = useState<string>(
    normalizePortalCode(initialCode || savedProfile.current.portalCode || '')
  );
  const [portalInfo, setPortalInfo] = useState<DriverPortalConfig | null>(null);
  const [portalState, setPortalState] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [portalError, setPortalError] = useState('');

  // Mobile auth state
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [loginId, setLoginId] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  // Mark real driver devices & swap manifest so installing adds "Zain Driver"
  useEffect(() => {
    if (!isOfficePreview) {
      setDriverDeviceMode(true);
    }
    const prevTitle = document.title;
    document.title = `${branding.appName || 'Zain Al Nojoom'} Driver — Upload App`;
    const baseUrl = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
    const manifestLink = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
    const prevHref = manifestLink?.getAttribute('href') || `${baseUrl}manifest.webmanifest`;
    if (manifestLink) {
      manifestLink.setAttribute('href', `${baseUrl}driver-manifest.webmanifest`);
    }
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    const prevAppleTitle = appleTitle?.getAttribute('content') || '';
    if (appleTitle) {
      appleTitle.setAttribute('content', 'Zain Driver');
    }
    return () => {
      document.title = prevTitle;
      if (manifestLink) manifestLink.setAttribute('href', prevHref);
      if (appleTitle && prevAppleTitle) appleTitle.setAttribute('content', prevAppleTitle);
    };
  }, [branding.appName, isOfficePreview]);

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowInstallGuide(true);
  };

  // Form state
  const [category, setCategory] = useState<DriverUploadCategory>('Loaded Container');
  const [driverName, setDriverName] = useState(savedProfile.current.driverName);
  const [truckPlate, setTruckPlate] = useState(savedProfile.current.truckPlate);
  const [containerNo, setContainerNo] = useState('');
  const [tripNo, setTripNo] = useState('');
  const [odometerKm, setOdometerKm] = useState('');
  const [dieselAmount, setDieselAmount] = useState('');
  const [dieselLiters, setDieselLiters] = useState('');
  const [locationText, setLocationText] = useState('');
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [notes, setNotes] = useState('');

  // Attachment state
  const [attachment, setAttachment] = useState<{
    name: string;
    mimeType: string;
    dataUrl: string;
    sizeBytes: number;
  } | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [fileError, setFileError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [history, setHistory] = useState<DriverSubmission[]>([]);

  const cameraRef = useRef<HTMLInputElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isLocalMode = session?.mode === 'local';

  // Verify portal code whenever signed in and code changes; returns the verified config immediately
  const verifyPortal = useCallback(
    async (rawCode: string): Promise<DriverPortalConfig | null> => {
      const code = normalizePortalCode(rawCode);
      setPortalCode(code);
      setPortalError('');
      if (!code || code.length < 4) {
        setPortalInfo(null);
        setPortalState('idle');
        return null;
      }
      if (!session) return null;

      setPortalState('checking');
      if (session.mode === 'local') {
        const localCfg = loadLocalPortal(session.uid);
        let resolved: DriverPortalConfig;
        if (localCfg && localCfg.active) {
          resolved = localCfg;
          setPortalCode(localCfg.portalCode);
        } else {
          resolved = {
            portalCode: code,
            ownerId: session.uid,
            companyName: branding.appName || 'Zain Al Nojoom',
            active: true,
            createdAt: Date.now(),
            updatedAt: Date.now(),
          };
        }
        setPortalInfo(resolved);
        setPortalState('valid');
        return resolved;
      }

      try {
        const snap = await getDoc(doc(db, 'driverPortals', code));
        if (!snap.exists()) {
          setPortalInfo(null);
          setPortalState('invalid');
          setPortalError('Company code not found. Ask your office manager for the active driver code.');
          return null;
        }
        const cfg = snap.data() as DriverPortalConfig;
        if (!cfg.active) {
          setPortalInfo(null);
          setPortalState('invalid');
          setPortalError('This driver code has been turned off by the office. Ask for the new code.');
          return null;
        }
        setPortalInfo(cfg);
        setPortalState('valid');
        saveSavedDriverProfile({
          driverName,
          truckPlate,
          portalCode: cfg.portalCode,
        });
        return cfg;
      } catch (err) {
        setPortalInfo(null);
        setPortalState('invalid');
        setPortalError(
          err instanceof Error && err.message.toLowerCase().includes('offline')
            ? 'You are offline. Reconnect to verify your company code.'
            : 'Could not verify company code right now. Please try again.'
        );
        return null;
      }
    },
    [branding.appName, driverName, session, truckPlate]
  );

  // Sync portalCode only when initialCode prop itself changes (never overwrite manual typing)
  useEffect(() => {
    const clean = normalizePortalCode(initialCode);
    if (clean) {
      setPortalCode(clean);
      setPortalState('idle');
      setPortalError('');
    }
  }, [initialCode]);

  // Debounced auto-verify after signing in
  useEffect(() => {
    if (!authReady || !session) return;
    if (!portalCode || portalCode.length < 4 || portalState !== 'idle') return;
    const t = window.setTimeout(() => {
      void verifyPortal(portalCode);
    }, 350);
    return () => window.clearTimeout(t);
  }, [authReady, portalCode, portalState, session, verifyPortal]);

  const handleGoogleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Could not sign in with Google on this browser. Please open this link in Chrome or Safari.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDriverLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    const rawId = loginId.trim();
    const cleanCode = normalizePortalCode(portalCode);
    if (!rawId) {
      setAuthError('Please enter your Driver ID.');
      return;
    }
    if (!loginPassword) {
      setAuthError('Please enter your password.');
      return;
    }
    const isEmail = rawId.includes('@');
    if (!isEmail && cleanCode.length < 4) {
      setAuthError('Please enter the Company Code sent by your office (e.g. ZN-XXXX).');
      return;
    }
    const authEmail = isEmail
      ? normalizeDriverLoginId(rawId)
      : buildDriverAuthEmail(rawId, cleanCode);
    if (!authEmail) {
      setAuthError('Please enter a valid Driver ID and Company Code.');
      return;
    }
    setAuthLoading(true);
    try {
      if (cleanCode.length >= 4) {
        saveSavedDriverProfile({
          driverName,
          truckPlate,
          portalCode: cleanCode,
        });
      }
      await authPersistenceReady;
      await signInWithEmailAndPassword(auth, authEmail, loginPassword);
      setLoginPassword('');
      setPortalState('idle');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setAuthError('Wrong Driver ID, Company Code, or password. Check with your office manager.');
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError('Driver ID & password login is not enabled in Firebase yet. Ask your office manager to enable Email/Password in Firebase Console.');
      } else if (code === 'auth/network-request-failed') {
        setAuthError('No internet connection. Check your mobile data or Wi-Fi and try again.');
      } else if (code === 'auth/too-many-requests') {
        setAuthError('Too many attempts. Please wait a minute and try again.');
      } else {
        setAuthError(err instanceof Error ? err.message : 'Could not sign in. Please try again.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCopyMobileLink = async () => {
    const shareUrl = buildDriverAppUrl(portalCode || undefined, branding.driverAppUrl);
    const ok = await copyTextSafe(shareUrl);
    if (ok) {
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
    }
  };

  // Subscribe to this driver's own submissions only
  useEffect(() => {
    if (!session || !portalInfo) {
      setHistory([]);
      return;
    }
    if (session.mode === 'local') {
      setHistory(loadLocalDriverSubmissions(portalInfo.ownerId));
      return;
    }
    const colRef = collection(db, 'users', portalInfo.ownerId, 'driverSubmissions');
    const q = query(colRef, where('submittedByUid', '==', session.uid));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({ ...(d.data() as Omit<DriverSubmission, 'id'>), id: d.id }))
          .sort((a, b) => b.createdAt - a.createdAt);
        setHistory(rows);
      },
      (err) => {
        console.warn('Driver history listener notice:', err);
      }
    );
    return () => unsub();
  }, [portalInfo, session]);

  const handleCaptureGps = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('GPS is not supported on this device/browser.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLat(nextLat);
        setLng(nextLng);
        if (!locationText.trim()) {
          setLocationText(`GPS: ${nextLat}, ${nextLng}`);
        }
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Please allow Location permission in your phone browser.'
            : 'Could not get GPS signal. You can type your location below.'
        );
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileError('');
    setReadingFile(true);
    try {
      const processed = await readDriverAttachment(file);
      setAttachment(processed);
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Could not load this file.');
    } finally {
      setReadingFile(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess('');

    if (!session) {
      setSubmitError('Please sign in with your Driver ID and password first.');
      return;
    }

    const cleanDriver = driverName.trim();
    if (!cleanDriver) {
      setSubmitError('Please enter your name before submitting.');
      return;
    }

    if (!attachment && !locationText.trim() && lat === null && !dieselAmount.trim() && !odometerKm.trim() && !notes.trim()) {
      setSubmitError('Please attach a photo/document, capture GPS location, or enter details before submitting.');
      return;
    }

    let activePortal: DriverPortalConfig | null = portalState === 'valid' ? portalInfo : null;
    if (!activePortal) {
      if (!portalCode || portalCode.length < 4) {
        setSubmitError('Please enter your Company Driver Code at the top and tap Connect.');
        return;
      }
      setSubmitting(true);
      activePortal = await verifyPortal(portalCode);
      if (!activePortal) {
        setSubmitting(false);
        setSubmitError('Could not connect with that Company Code. Check the code at the top and try again.');
        return;
      }
    }

    const now = Date.now();
    const monthKey = monthKeyFromTs(now);
    const mapUrl = lat !== null && lng !== null ? `https://maps.google.com/?q=${lat},${lng}` : '';

    const payload: Record<string, unknown> = {
      ownerId: activePortal.ownerId,
      portalCode: activePortal.portalCode,
      submittedByUid: session.uid,
      submittedByEmail: session.email || '',
      driverName: cleanDriver.slice(0, 120),
      truckPlate: truckPlate.trim().toUpperCase().slice(0, 40),
      containerNo: containerNo.trim().toUpperCase().slice(0, 60),
      tripNo: tripNo.trim().toUpperCase().slice(0, 60),
      category,
      monthKey,
      locationText: locationText.trim().slice(0, 240),
      mapUrl: mapUrl.slice(0, 400),
      notes: notes.trim().slice(0, 1000),
      status: 'Pending',
      createdAt: now,
      updatedAt: now,
    };

    const parsedKm = Number(odometerKm);
    if (odometerKm.trim() && Number.isFinite(parsedKm) && parsedKm >= 0) payload.odometerKm = parsedKm;
    const parsedDiesel = Number(dieselAmount);
    if (dieselAmount.trim() && Number.isFinite(parsedDiesel) && parsedDiesel >= 0) payload.dieselAmount = parsedDiesel;
    const parsedLiters = Number(dieselLiters);
    if (dieselLiters.trim() && Number.isFinite(parsedLiters) && parsedLiters >= 0) payload.dieselLiters = parsedLiters;
    if (lat !== null) payload.lat = lat;
    if (lng !== null) payload.lng = lng;
    if (attachment) {
      payload.attachmentName = attachment.name.slice(0, 200);
      payload.attachmentMime = attachment.mimeType.slice(0, 100);
      payload.attachmentDataUrl = attachment.dataUrl;
    }

    setSubmitting(true);
    try {
      saveSavedDriverProfile({
        driverName: cleanDriver,
        truckPlate: truckPlate.trim().toUpperCase(),
        portalCode: activePortal.portalCode,
      });

      if (session.mode === 'local') {
        const item: DriverSubmission = {
          ...(payload as Omit<DriverSubmission, 'id'>),
          id: newId('drv_'),
        };
        const cur = loadLocalDriverSubmissions(activePortal.ownerId);
        const next = [item, ...cur];
        saveLocalDriverSubmissions(activePortal.ownerId, next);
        setHistory(next);
      } else {
        await addDoc(collection(db, 'users', activePortal.ownerId, 'driverSubmissions'), payload);
      }

      setSubmitSuccess(`Submitted to ${activePortal.companyName} successfully!`);
      setContainerNo('');
      setTripNo('');
      setOdometerKm('');
      setDieselAmount('');
      setDieselLiters('');
      setLocationText('');
      setLat(null);
      setLng(null);
      setNotes('');
      setAttachment(null);
      window.setTimeout(() => setSubmitSuccess(''), 6000);
    } catch (err) {
      const errCode = (err as { code?: string })?.code || '';
      if (session.mode === 'cloud' && auth.currentUser) {
        try {
          handleFirestoreError(err, OperationType.CREATE, `users/${activePortal.ownerId}/driverSubmissions`);
        } catch {
          // formatted error logged
        }
      }
      if (errCode === 'permission-denied') {
        setSubmitError('Upload blocked — make sure the Company Code is active and signed in with the company Driver ID.');
      } else {
        setSubmitError('Could not submit right now. Please check your internet connection and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const showFuelFields = category === 'Diesel Receipt' || category === 'Dashboard / Odometer';

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
        <Loader2 size={24} className="animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--ink)] flex flex-col">
      {/* Mobile Header */}
      <header className="steel-band sticky top-0 z-20 px-4 py-3 text-white shadow-sm">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {branding.logoDataUrl ? (
              <div className="rounded bg-white px-1.5 py-0.5 shrink-0">
                <Logo size={28} src={branding.logoDataUrl} alt={branding.appName} />
              </div>
            ) : (
              <Logo size={32} alt={branding.appName} className="shrink-0" />
            )}
            <div className="min-w-0">
              <p className="font-display text-lg font-bold uppercase tracking-wide leading-none truncate">
                {portalInfo?.companyName || branding.appName || 'Zain Al Nojoom'}
              </p>
              <p className="text-[11px] text-[#b9d4e6] mt-0.5 leading-none">
                Driver Mobile Upload App
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isInstalled && (
              <button
                type="button"
                onClick={() => void handleInstallClick()}
                className="inline-flex items-center gap-1 rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-[#143042] hover:bg-white/90 cursor-pointer"
              >
                <Download size={13} />
                Install
              </button>
            )}
            {isOfficePreview && onExitDriverMode && (
              <button
                type="button"
                onClick={onExitDriverMode}
                className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
              >
                <ArrowLeft size={13} />
                Office
              </button>
            )}
            {session && (
              <button
                type="button"
                onClick={() => void signOut()}
                aria-label="Sign out"
                className="rounded-md border border-white/25 bg-white/10 p-1.5 text-white hover:bg-white/20 cursor-pointer"
              >
                <LogOut size={15} />
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-4 pb-10 space-y-4">
        {/* Install Driver App on Phone Banner */}
        {!isInstalled && !installBannerDismissed && (
          <div className="flex items-center gap-3 rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 text-xs">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-ink)]">
              <Smartphone size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[var(--ink)] leading-tight">
                Install Driver App on your phone
              </p>
              <p className="text-[11px] text-[var(--ink-2)] leading-snug mt-0.5">
                Save to your home screen for 1-tap camera &amp; GPS uploads.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="shrink-0 rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              Install
            </button>
            <button
              type="button"
              onClick={() => setInstallBannerDismissed(true)}
              aria-label="Dismiss install banner"
              className="shrink-0 p-1 text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        )}
        {!session ? (
          <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-6 shadow-sm mt-4 space-y-4">
            <div className="text-center space-y-2">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
                <KeyRound size={26} />
              </div>
              <h1 className="font-display text-2xl font-bold uppercase tracking-wide">
                Driver Login
              </h1>
              <p className="text-sm text-[var(--ink-2)]">
                Enter the Driver ID and password given by your office to upload container photos, diesel receipts, KM readings, GPS pins, and documents.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-lg border border-[var(--bad)]/40 bg-[var(--bad-soft)] p-3 text-left text-xs text-[var(--bad)]"
              >
                {authError}
              </div>
            )}

            <form onSubmit={(e) => void handleDriverLogin(e)} className="space-y-3 text-left">
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                  Company Code
                </label>
                <input
                  type="text"
                  value={portalCode}
                  onChange={(e) => {
                    setPortalCode(normalizePortalCode(e.target.value));
                    setPortalState('idle');
                    setPortalError('');
                  }}
                  placeholder="e.g. ZN-RF76"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 font-mono-tab text-sm font-semibold uppercase tracking-wider focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                  Driver ID
                </label>
                <input
                  type="text"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  value={loginId}
                  onChange={(e) => setLoginId(e.target.value)}
                  placeholder="Enter Driver ID (e.g. zain-driver)"
                  className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2.5 text-sm focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[var(--ink-2)] mb-1">
                  Password
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] pl-3 pr-10 py-2.5 text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <button
                type="submit"
                disabled={authLoading}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
              >
                {authLoading && <Loader2 size={16} className="animate-spin" />}
                {authLoading ? 'Signing in…' : 'Sign In'}
              </button>
            </form>

            {isInAppBrowser.current && (
              <div className="rounded-lg border border-[var(--warn)]/40 bg-[var(--warn-soft)] p-3 text-left text-xs text-[var(--warn)] space-y-2">
                <p className="font-semibold">Tip for camera &amp; installing the app</p>
                <p className="leading-snug">
                  You opened this inside WhatsApp. For the best camera, GPS, and home-screen install experience, open it in <strong>Chrome</strong> or <strong>Safari</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyMobileLink()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--warn)]/50 bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--ink)] cursor-pointer"
                >
                  {linkCopied ? <Check size={12} /> : <Copy size={12} />}
                  {linkCopied ? 'Link copied!' : 'Copy link for Chrome / Safari'}
                </button>
              </div>
            )}

            <div className="pt-2 border-t border-[var(--line)] text-center space-y-2">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-2)] hover:text-[var(--accent)] cursor-pointer"
              >
                <ExternalLink size={12} />
                Sign in with Google instead
              </button>
              <p className="text-[11px] text-[var(--ink-2)]">
                Drivers can only submit uploads—company invoices, profits, and private records remain completely hidden.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Portal Code Connection Bar */}
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
                Company Driver Code
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={portalCode}
                  onChange={(e) => {
                    setPortalCode(normalizePortalCode(e.target.value));
                    setPortalState('idle');
                    setPortalError('');
                  }}
                  placeholder="e.g. ZN-7K4M"
                  className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-sm font-semibold uppercase tracking-wider focus:outline-none focus:border-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() => void verifyPortal(portalCode)}
                  disabled={portalState === 'checking' || portalCode.length < 4}
                  className="rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {portalState === 'checking' ? 'Checking…' : 'Connect'}
                </button>
              </div>
              {portalState === 'valid' && portalInfo && (
                <p className="flex items-center gap-1.5 text-xs font-medium text-[var(--ok)]">
                  <CheckCircle2 size={14} />
                  Connected to {portalInfo.companyName}
                  {isLocalMode ? ' (local device test mode)' : ''}
                </p>
              )}
              {portalError && <p className="text-xs text-[var(--bad)]">{portalError}</p>}
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1">
              <button
                type="button"
                onClick={() => setTab('upload')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold cursor-pointer ${
                  tab === 'upload'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                <Camera size={14} />
                New Upload
              </button>
              <button
                type="button"
                onClick={() => setTab('history')}
                className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-semibold cursor-pointer ${
                  tab === 'history'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                <History size={14} />
                My Uploads ({history.length})
              </button>
            </div>

            {tab === 'upload' ? (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {submitSuccess && (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--ok)]/40 bg-[var(--ok-soft)] p-3 text-sm font-medium text-[var(--ok)]">
                    <CheckCircle2 size={18} className="shrink-0" />
                    <span>{submitSuccess}</span>
                  </div>
                )}
                {submitError && (
                  <div className="rounded-xl border border-[var(--bad)]/40 bg-[var(--bad-soft)] p-3 text-sm text-[var(--bad)]">
                    {submitError}
                  </div>
                )}

                {/* Category Grid */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
                    1. What are you uploading?
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    {DRIVER_UPLOAD_CATEGORIES.map((cat) => {
                      const Icon = CAT_ICON[cat.id];
                      const active = category === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setCategory(cat.id)}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                              : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink)] hover:bg-[var(--surface-2)]'
                          }`}
                        >
                          <Icon size={16} className="shrink-0" />
                          <span className="truncate">{cat.short}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Photo / Document Upload */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
                    2. Photo or Document
                  </p>
                  <input
                    ref={cameraRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => void handleFileChange(e)}
                    className="hidden"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={readingFile}
                      onClick={() => cameraRef.current?.click()}
                      className="flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] py-3 text-sm font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-60"
                    >
                      <Camera size={18} />
                      Take Photo
                    </button>
                    <button
                      type="button"
                      disabled={readingFile}
                      onClick={() => fileRef.current?.click()}
                      className="flex items-center justify-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg)] py-3 text-sm font-semibold hover:bg-[var(--surface-2)] cursor-pointer disabled:opacity-60"
                    >
                      <ImagePlus size={18} />
                      Gallery / PDF
                    </button>
                  </div>
                  {readingFile && (
                    <p className="flex items-center gap-2 text-xs text-[var(--ink-2)]">
                      <Loader2 size={14} className="animate-spin" />
                      Optimizing photo for fast mobile upload…
                    </p>
                  )}
                  {fileError && <p className="text-xs text-[var(--bad)]">{fileError}</p>}
                  {attachment && (
                    <div className="flex items-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5">
                      {attachment.mimeType.startsWith('image/') ? (
                        <img
                          src={attachment.dataUrl}
                          alt="Preview"
                          className="h-16 w-16 rounded-md object-cover border border-[var(--line)] shrink-0"
                        />
                      ) : (
                        <div className="flex h-16 w-16 items-center justify-center rounded-md bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                          <FileText size={24} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold">{attachment.name}</p>
                        <p className="text-[11px] text-[var(--ink-2)] mt-0.5">
                          Ready · {fmtFileSize(attachment.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachment(null)}
                        aria-label="Remove attachment"
                        className="rounded-md p-2 text-[var(--bad)] hover:bg-[var(--bad-soft)] cursor-pointer"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>

                {/* Live GPS Location */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
                      3. Location / GPS Pin
                    </p>
                    <button
                      type="button"
                      onClick={handleCaptureGps}
                      disabled={gpsLoading}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-semibold text-[var(--accent)] cursor-pointer disabled:opacity-60"
                    >
                      {gpsLoading ? <Loader2 size={13} className="animate-spin" /> : <MapPin size={13} />}
                      {gpsLoading ? 'Getting GPS…' : 'Capture GPS'}
                    </button>
                  </div>
                  <input
                    type="text"
                    value={locationText}
                    onChange={(e) => setLocationText(e.target.value)}
                    placeholder="City, port, yard, or customer address"
                    className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:border-[var(--accent)]"
                  />
                  {lat !== null && lng !== null && (
                    <a
                      href={`https://maps.google.com/?q=${lat},${lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline"
                    >
                      <MapPin size={12} />
                      Pin saved ({lat}, {lng}) — Open map
                    </a>
                  )}
                  {gpsError && <p className="text-xs text-[var(--bad)]">{gpsError}</p>}
                </div>

                {/* Driver, Truck, Container, Trip Details */}
                <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
                    4. Trip Details
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                        Driver Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={driverName}
                        onChange={(e) => setDriverName(e.target.value)}
                        placeholder="e.g. Zahoor Uddin"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                        Truck Plate #
                      </label>
                      <input
                        type="text"
                        value={truckPlate}
                        onChange={(e) => setTruckPlate(e.target.value.toUpperCase())}
                        placeholder="e.g. 7208 GTA"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm uppercase focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                        Container #
                      </label>
                      <input
                        type="text"
                        value={containerNo}
                        onChange={(e) => setContainerNo(e.target.value.toUpperCase())}
                        placeholder="e.g. GCXU6143819"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-sm uppercase focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    <div className={showFuelFields ? '' : 'col-span-2'}>
                      <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                        Trip / Ref # (optional)
                      </label>
                      <input
                        type="text"
                        value={tripNo}
                        onChange={(e) => setTripNo(e.target.value.toUpperCase())}
                        placeholder="e.g. ZN-2612-01"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-sm uppercase focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                    {showFuelFields && (
                      <div>
                        <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                          Dashboard KM
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={odometerKm}
                          onChange={(e) => setOdometerKm(e.target.value)}
                          placeholder="e.g. 859380"
                          className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-sm focus:outline-none focus:border-[var(--accent)]"
                        />
                      </div>
                    )}
                    {category === 'Diesel Receipt' && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                            Diesel Cost (SAR)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={dieselAmount}
                            onChange={(e) => setDieselAmount(e.target.value)}
                            placeholder="e.g. 450"
                            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-sm focus:outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                            Diesel Liters
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={dieselLiters}
                            onChange={(e) => setDieselLiters(e.target.value)}
                            placeholder="e.g. 270"
                            className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-mono-tab text-sm focus:outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                      </>
                    )}
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-[var(--ink-2)] mb-1">
                        Notes (optional)
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Seal number, fuel station, oil change note, delivery status…"
                        className="w-full rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm focus:outline-none focus:border-[var(--accent)]"
                      />
                    </div>
                  </div>
                </div>

                {submitSuccess && (
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--ok)]/40 bg-[var(--ok-soft)] p-3 text-sm font-medium text-[var(--ok)]">
                    <CheckCircle2 size={18} className="shrink-0" />
                    <span>{submitSuccess}</span>
                  </div>
                )}
                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[var(--bad)]/40 bg-[var(--bad-soft)] p-3 text-sm text-[var(--bad)]"
                  >
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || readingFile}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent)] py-3.5 text-base font-semibold text-[var(--accent-ink)] shadow-sm hover:bg-[var(--accent-hover)] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                  {submitting ? 'Submitting…' : 'Submit'}
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                {history.length === 0 ? (
                  <div className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--ink-2)]">
                    No uploads yet. Tap <strong>New Upload</strong> to send a container photo, diesel receipt, odometer KM, location, or document.
                  </div>
                ) : (
                  history.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3.5 flex gap-3"
                    >
                      {item.attachmentDataUrl && item.attachmentMime?.startsWith('image/') ? (
                        <img
                          src={item.attachmentDataUrl}
                          alt={item.category}
                          className="h-16 w-16 rounded-lg object-cover border border-[var(--line)] shrink-0"
                        />
                      ) : (
                        <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                          <FileText size={22} />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-sm font-semibold truncate">{item.category}</p>
                          <span
                            className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              item.status === 'Pending'
                                ? 'bg-[var(--warn-soft)] text-[var(--warn)]'
                                : 'bg-[var(--ok-soft)] text-[var(--ok)]'
                            }`}
                          >
                            {item.status}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--ink-2)] mt-0.5 truncate">
                          {item.truckPlate || '—'}
                          {item.containerNo ? ` · ${item.containerNo}` : ''}
                        </p>
                        {(item.dieselAmount || item.odometerKm) && (
                          <p className="text-xs font-mono-tab mt-1">
                            {item.dieselAmount ? `Diesel: ${item.dieselAmount} SAR` : ''}
                            {item.dieselAmount && item.odometerKm ? ' · ' : ''}
                            {item.odometerKm ? `KM: ${item.odometerKm.toLocaleString()}` : ''}
                          </p>
                        )}
                        <p className="mt-1 flex items-center gap-1 text-[11px] text-[var(--ink-2)]">
                          <Clock size={11} />
                          {fmtFullDateTime(item.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mobile Install Guide Modal (iPhone / Android fallback) */}
      {showInstallGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setShowInstallGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone size={18} className="text-[var(--accent)]" />
                <h2 className="font-display text-lg font-bold uppercase tracking-wide">
                  {isIOS ? 'Install on iPhone / iPad' : 'Install Driver App'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                aria-label="Close install instructions"
                className="rounded p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            {isIOS ? (
              <ol className="list-decimal pl-5 space-y-2 text-sm text-[var(--ink-2)]">
                <li>
                  Open this link in <strong>Safari</strong> (not WhatsApp&apos;s browser).
                </li>
                <li>
                  Tap the <strong className="inline-flex items-center gap-1"><Share size={13} /> Share</strong> button at the bottom of Safari.
                </li>
                <li>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </li>
              </ol>
            ) : (
              <ol className="list-decimal pl-5 space-y-2 text-sm text-[var(--ink-2)]">
                <li>
                  Open this link in <strong>Chrome</strong> (or Edge) on your phone.
                </li>
                <li>
                  Tap the <strong>3-dot menu (⋮)</strong> in the top right corner.
                </li>
                <li>
                  Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </li>
              </ol>
            )}
            <p className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-2.5 text-[11px] text-[var(--ink-2)]">
              Once installed, the <strong>Zain Driver</strong> icon opens straight into this upload screen with your company code saved.
            </p>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleCopyMobileLink()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
              >
                {linkCopied ? <Check size={13} /> : <Copy size={13} />}
                {linkCopied ? 'Link copied' : 'Copy link'}
              </button>
              <button
                type="button"
                onClick={() => setShowInstallGuide(false)}
                className="flex-1 rounded-lg bg-[var(--accent)] py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
