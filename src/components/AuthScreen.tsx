import React, { useState } from 'react';
import {
  Cloud,
  Eye,
  EyeOff,
  HardDrive,
  Moon,
  Printer,
  ShieldCheck,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getLocalAccounts } from '../lib/localStore';
import { UserRole } from '../types';
import { Logo } from './Logo';

const ROLES: UserRole[] = ['Owner', 'Fleet Manager', 'Dispatcher', 'Driver Coordinator'];

export const AuthScreen: React.FC = () => {
  const { branding, signInWithGoogle, loginWithEmail, registerAccount, resetPassword } = useAuth();
  const { theme, toggleTheme } = useFleet();
  const isOnline = useOnlineStatus();

  const existingLocalCount = getLocalAccounts().length;
  // Always open on "Sign in" so users with an existing ID can log in immediately on any device
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCloudEmailHelp, setShowCloudEmailHelp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [offerRegisterSwitch, setOfferRegisterSwitch] = useState(false);

  // Shared credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  // Registration details
  const [fullName, setFullName] = useState('');
  const [company, setCompany] = useState('Zain Al Nojoom Transport');
  const [branch, setBranch] = useState('Jeddah');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<UserRole>('Dispatcher');

  // Automatically uses cloud when online (and mirrors salted hash for offline login)
  const activeMode: 'cloud' | 'local' = isOnline ? 'cloud' : 'local';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setShowCloudEmailHelp(false);
    setOfferRegisterSwitch(false);

    if (tab === 'register') {
      if (!fullName.trim()) {
        setError('Please enter your full name.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      if (tab === 'login') {
        await loginWithEmail(email, password, activeMode);
      } else {
        await registerAccount({
          fullName,
          email,
          password,
          phone,
          company,
          branch,
          role,
          mode: activeMode,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      if (msg === 'CLOUD_EMAIL_DISABLED') {
        setShowCloudEmailHelp(true);
        setError(
          'Email/Password login is not enabled in Firebase Console yet for this project. Enable it once to use your email & password on any device, or sign in with Google right now.'
        );
      } else {
        if (tab === 'login' && /no offline account found/i.test(msg)) {
          setOfferRegisterSwitch(true);
        }
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await resetPassword(email);
      setNotice('Password reset link sent. Check your email inbox.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not send password reset email.';
      if (msg === 'CLOUD_EMAIL_DISABLED') {
        setShowCloudEmailHelp(true);
        setError(
          'Email/Password login is not enabled in Firebase Console yet for this project.'
        );
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFallbackLocalRegister = async () => {
    setError('');
    setShowCloudEmailHelp(false);
    setLoading(true);
    try {
      if (tab === 'register') {
        await registerAccount({
          fullName: fullName.trim() || email.split('@')[0] || 'Dispatcher',
          email,
          password,
          phone,
          company,
          branch,
          role,
          mode: 'local',
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create offline account.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setShowCloudEmailHelp(false);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-[minmax(360px,44%)_1fr] bg-[var(--bg)] text-[var(--ink)]">
      {/* Left Architectural Steel Brand Panel */}
      <aside className="steel-band p-8 lg:p-12 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {branding.logoDataUrl ? (
              <Logo
                variant="banner"
                src={branding.logoDataUrl}
                alt={branding.appName || 'Zain Al Nojoom Logistics'}
                className="w-56 max-w-full"
              />
            ) : (
              <>
                <Logo size={40} alt={branding.appName} className="shrink-0" />
                <span className="font-display text-3xl font-bold uppercase tracking-[0.07em] leading-none truncate">
                  {branding.appName || 'Zain Al Nojoom'}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-md border border-white/25 hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>

        <div className="my-12 lg:my-0 max-w-md">
          <h1 className="font-display text-4xl lg:text-5xl font-bold uppercase tracking-[0.04em] leading-[1.05] text-balance">
            {branding.tagline || 'Fleet dispatch & trip register'}
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-[var(--band-muted)]">
            Track trucks, drivers, containers, and routes from planned to loaded, on the way, and delivered — with live document expiry alerts and standing fleets by city.
          </p>

          <dl className="mt-10 space-y-5 border-t border-white/15 pt-8">
            <div className="flex items-start gap-3.5">
              <ShieldCheck size={20} className="mt-0.5 shrink-0 text-[#6cb2ea]" />
              <div>
                <dt className="font-display text-lg font-semibold uppercase tracking-wide leading-tight">
                  Saves automatically
                </dt>
                <dd className="mt-0.5 text-sm text-[var(--band-muted)]">
                  Every trip, status change, and form draft saves itself automatically with zero manual save steps.
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <HardDrive size={20} className="mt-0.5 shrink-0 text-[#6cb2ea]" />
              <div>
                <dt className="font-display text-lg font-semibold uppercase tracking-wide leading-tight">
                  Standalone offline software
                </dt>
                <dd className="mt-0.5 text-sm text-[var(--band-muted)]">
                  No Chrome Web Store required. Install or open directly on this device and keep working offline or online.
                </dd>
              </div>
            </div>
            <div className="flex items-start gap-3.5">
              <Printer size={20} className="mt-0.5 shrink-0 text-[#6cb2ea]" />
              <div>
                <dt className="font-display text-lg font-semibold uppercase tracking-wide leading-tight">
                  Printable manifests & reports
                </dt>
                <dd className="mt-0.5 text-sm text-[var(--band-muted)]">
                  Print official trip waybills, driver profiles, truck sheets, and filtered fleet reports directly to A4 or PDF.
                </dd>
              </div>
            </div>
          </dl>
        </div>

        <div className="flex items-center gap-2 text-xs text-[var(--band-muted)]">
          {isOnline ? <Wifi size={14} className="text-[#58c58a]" /> : <WifiOff size={14} className="text-[#e5b04a]" />}
          <span>{isOnline ? 'Internet connection active' : 'Offline mode active — local sign-in ready'}</span>
        </div>
      </aside>

      {/* Right Authentication Form Surface */}
      <main className="flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-lg rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4 border-b border-[var(--line)] pb-4">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold uppercase tracking-wide">
              {tab === 'login' ? 'Sign in to register' : 'Create account'}
            </h2>
          </div>

          {/* Segmented Tab Control */}
          <div className="mt-5 grid grid-cols-2 gap-1 rounded-md bg-[var(--surface-2)] p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError('');
                setNotice('');
                setShowCloudEmailHelp(false);
              }}
              className={`rounded py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'login'
                  ? 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)] border border-transparent'
              }`}
            >
              Sign in (existing ID)
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError('');
                setNotice('');
                setShowCloudEmailHelp(false);
              }}
              className={`rounded py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'register'
                  ? 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)] border border-transparent'
              }`}
            >
              Create new ID
            </button>
          </div>

          {/* Unified Mode Status Banner */}
          <div className="mt-4 flex items-center gap-2 rounded-md border border-[var(--line)] bg-[var(--surface-2)]/60 px-3.5 py-2 text-xs text-[var(--ink-2)]">
            {isOnline ? (
              <>
                <Cloud size={14} className="shrink-0 text-[var(--accent)]" />
                <span>
                  <strong className="text-[var(--ink)]">Online &amp; Offline Ready:</strong> One ID works on any device and unlocks offline after first sign-in.
                </span>
              </>
            ) : (
              <>
                <HardDrive size={14} className="shrink-0 text-[var(--warn)]" />
                <span>
                  <strong className="text-[var(--ink)]">Offline Mode:</strong> Sign in with any ID already used on this device, or create a new ID to keep working.
                </span>
              </>
            )}
          </div>

          {!isOnline && existingLocalCount === 0 && tab === 'login' && (
            <div className="mt-3 rounded-md border border-[var(--warn)]/35 bg-[var(--warn-soft)] px-3.5 py-2.5 text-xs text-[var(--warn)] flex flex-wrap items-center justify-between gap-2">
              <span>No cached ID found on this device yet. Connect once to sign in, or create a new offline ID now.</span>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError('');
                }}
                className="font-semibold underline cursor-pointer"
              >
                Create new ID
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {tab === 'register' && (
              <>
                <div className="grid sm:grid-cols-2 gap-3.5">
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--ink)]">Full name</span>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Ahmad Khan"
                      className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--ink)]">Role</span>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid sm:grid-cols-2 gap-3.5">
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--ink)]">Company name</span>
                    <input
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="Zain Al Nojoom Transport"
                      className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--ink)]">Branch / City</span>
                    <input
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      placeholder="Jeddah, Riyadh..."
                      className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">
                    Mobile number <span className="font-normal text-[var(--ink-2)]">optional</span>
                  </span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="05X XXX XXXX"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 font-mono-tab text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
              </>
            )}

            <label className="block">
              <span className="text-xs font-semibold text-[var(--ink)]">
                {tab === 'login' ? 'Email or Login ID' : 'Email address'}
              </span>
              <input
                type={tab === 'login' ? 'text' : 'email'}
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={
                  tab === 'login' ? 'name@company.com or login ID' : 'name@company.com'
                }
                className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
              />
            </label>

            <div className={tab === 'register' ? 'grid sm:grid-cols-2 gap-3.5' : ''}>
              <label className="block">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[var(--ink)]">Password</span>
                  {tab === 'login' && activeMode === 'cloud' && isOnline && (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={handleResetPassword}
                      className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative mt-1">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] pl-3 pr-10 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </label>

              {tab === 'register' && (
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--ink)]">Confirm password</span>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat password"
                    className="mt-1 w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
                  />
                </label>
              )}
            </div>

            {notice && (
              <div
                role="status"
                className="rounded-md border border-[var(--ok)] bg-[var(--ok-soft)] px-3.5 py-2.5 text-xs text-[var(--ok)]"
              >
                {notice}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-md border border-[var(--bad)] bg-[var(--bad-soft)] px-3.5 py-2.5 text-xs text-[var(--bad)] space-y-2"
              >
                <p>{error}</p>
                {showCloudEmailHelp && (
                  <div className="space-y-2 rounded border border-[var(--bad)]/30 bg-[var(--surface)] p-2.5 text-[var(--ink)]">
                    <p className="font-semibold">One-time setup for Email/Password on all devices:</p>
                    <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-[var(--ink-2)]">
                      <li>Open Firebase Console → Authentication → Sign-in method</li>
                      <li>Click <strong>Email/Password</strong>, turn it <strong>On</strong>, and save</li>
                      <li>Come back here and create/sign in with your ID from any device</li>
                    </ol>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {isOnline && (
                        <button
                          type="button"
                          onClick={handleGoogle}
                          className="inline-flex items-center gap-1.5 rounded bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)] cursor-pointer"
                        >
                          Continue with Google instead
                        </button>
                      )}
                      {tab === 'register' && (
                        <button
                          type="button"
                          onClick={handleFallbackLocalRegister}
                          className="inline-flex items-center gap-1.5 rounded border border-[var(--line)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          <HardDrive size={13} />
                          Save on this device only
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {offerRegisterSwitch && !showCloudEmailHelp && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab('register');
                      setConfirmPassword(password);
                      setError('');
                      setOfferRegisterSwitch(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded border border-[var(--bad)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    <HardDrive size={13} />
                    Create new ID with this email
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-md bg-[var(--accent)] px-4 py-2.5 text-sm font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer disabled:opacity-60"
            >
              {loading
                ? 'Please wait…'
                : tab === 'login'
                  ? 'Sign in'
                  : 'Create new ID'}
            </button>
          </form>

          {isOnline && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-[var(--ink-2)]">
                <div className="h-px flex-1 bg-[var(--line)]" />
                <span>or</span>
                <div className="h-px flex-1 bg-[var(--line)]" />
              </div>

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogle}
                className="w-full flex items-center justify-center gap-2.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-sm font-medium text-[var(--ink)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 01-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.08.72-2.45 1.15-4.06 1.15-3.13 0-5.78-2.11-6.73-4.96H1.26v3.1A12 12 0 0012 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29a7.2 7.2 0 010-4.58v-3.1H1.26a12 12 0 000 10.78l4.01-3.1z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 001.26 6.61l4.01 3.1c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                Continue with Google
              </button>
            </>
          )}

          <p className="mt-5 text-xs text-[var(--ink-2)] leading-relaxed">
            Your single ID works both <strong>online</strong> (syncs across any phone or computer) and <strong>offline</strong> (keeps an encrypted login unlock and full data copy inside this device).
          </p>
        </div>
      </main>
    </div>
  );
};
