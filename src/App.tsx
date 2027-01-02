import React, { useEffect, useState } from 'react';
import { AlertCircle, Check, DownloadCloud, FileUp, Menu, Plus, Printer, RefreshCw, Save, Search, WifiOff, X } from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AuthScreen } from './components/AuthScreen';
import { DashboardView } from './components/DashboardView';
import { DocumentsView } from './components/DocumentsView';
import { DriverMobileApp } from './components/DriverMobileApp';
import { DriverUploadsView } from './components/DriverUploadsView';
import { EntityModal } from './components/EntityModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { ImportDataModal } from './components/ImportDataModal';
import { LedgerModal } from './components/LedgerModal';
import { ListView } from './components/ListView';
import { MaintenanceView } from './components/MaintenanceView';
import { MonthlyView } from './components/MonthlyView';
import { NotificationCenter } from './components/NotificationCenter';
import { PrintCenterView } from './components/PrintCenterView';
import { PrintModal } from './components/PrintModal';
import { SalesCostView } from './components/SalesCostView';
import { Sidebar } from './components/Sidebar';
import { TripModal } from './components/TripModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { FleetProvider, useFleet } from './context/FleetContext';
import { useAppUpdate } from './hooks/useAppUpdate';
import { parseDriverModeFromLocation } from './lib/driverPortal';
import { EntityCollectionKey, LedgerEntry, PrintTarget, RouteKey, Trip } from './types';

const ROUTE_TITLES: Record<RouteKey, string> = {
  dashboard: 'Dashboard',
  monthly: 'Monthly Details',
  trips: 'Trips',
  trucks: 'Trucks',
  drivers: 'Drivers',
  containers: 'Containers',
  places: 'Places & Locations',
  'driver-uploads': 'Driver Uploads',
  maintenance: 'Maintenance & Costs',
  sales: 'Sales & Cost',
  documents: 'Documents',
  print: 'Print Center',
  account: 'Settings',
};

const MainShell: React.FC = () => {
  const { authReady, session, branding } = useAuth();
  const { isOnline, toast, dismissToast, saveAllNow, isSavingAll } = useFleet();
  const appUpdate = useAppUpdate();
  const [justSaved, setJustSaved] = useState(false);

  const [activeRoute, setActiveRoute] = useState<RouteKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [driverMode, setDriverMode] = useState<{
    active: boolean;
    code: string;
    isOfficePreview: boolean;
  }>(() => ({
    ...parseDriverModeFromLocation(),
    isOfficePreview: false,
  }));

  // Modals
  const [tripModal, setTripModal] = useState<{
    open: boolean;
    trip?: Trip | null;
    defaults?: { truckId?: string; driverId?: string; contId?: string };
  }>({ open: false });

  const [entityModal, setEntityModal] = useState<{
    open: boolean;
    kind: EntityCollectionKey;
    id: string | null;
  }>({ open: false, kind: 'trucks', id: null });

  const [printTarget, setPrintTarget] = useState<PrintTarget | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [ledgerEdit, setLedgerEdit] = useState<LedgerEntry | null>(null);
  const [ledgerNewDate, setLedgerNewDate] = useState<string | null>(null);
  const [openDocId, setOpenDocId] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const view = params.get('view') as RouteKey | null;
      const action = params.get('action');
      let changed = false;
      if (view && view in ROUTE_TITLES) {
        setActiveRoute(view);
        changed = true;
      }
      if (action === 'new-trip') {
        setTripModal({ open: true, trip: null });
        changed = true;
      }
      if (changed) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // ignore invalid URL
    }
  }, []);

  const handleManualSave = async () => {
    await saveAllNow();
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1800);
  };

  if (driverMode.active) {
    return (
      <DriverMobileApp
        initialCode={driverMode.code}
        isOfficePreview={driverMode.isOfficePreview}
        onExitDriverMode={
          driverMode.isOfficePreview
            ? () => {
                setDriverMode({ active: false, code: '', isOfficePreview: false });
                try {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('mode');
                  url.searchParams.delete('code');
                  if (url.hash.includes('driver')) url.hash = '';
                  window.history.replaceState({}, '', url.toString());
                } catch {
                  // ignore
                }
              }
            : undefined
        }
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)]">
        <p className="font-display text-2xl uppercase tracking-widest text-[var(--ink-2)]">
          Loading {branding.appName || 'Zain Al Nojoom'}…
        </p>
      </div>
    );
  }

  if (!session) {
    return <AuthScreen />;
  }

  const openNewTrip = (defaults?: { truckId?: string; driverId?: string; contId?: string }) => {
    setTripModal({ open: true, trip: null, defaults });
  };

  const openEditTrip = (trip: Trip) => {
    setTripModal({ open: true, trip });
  };

  const openAddEntity = (kind: EntityCollectionKey) => {
    setEntityModal({ open: true, kind, id: null });
  };

  const openEditEntity = (kind: EntityCollectionKey, id: string) => {
    setEntityModal({ open: true, kind, id });
  };

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--ink)]">
      {/* Side Panel Navigation */}
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        onNewTrip={() => openNewTrip()}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean compact top bar */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[var(--header-border)] bg-[var(--header-bg)] text-[var(--header-ink)] px-4 sm:px-6 transition-colors duration-150">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden rounded-md border border-[var(--header-border)] p-1.5 text-[var(--header-ink)] hover:opacity-80 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu size={19} />
            </button>
            <h1 className="font-display text-2xl font-semibold uppercase tracking-[0.06em] truncate leading-none">
              {ROUTE_TITLES[activeRoute]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="inline-flex items-center gap-2 rounded-md border border-[var(--header-border)] bg-[var(--header-chip-bg)] px-2.5 sm:px-3 py-1.5 text-xs text-[var(--header-chip-ink)] hover:opacity-90 cursor-pointer whitespace-nowrap"
              aria-label="Search all records"
            >
              <Search size={14} className="shrink-0" />
              <span className="hidden sm:inline">Search all…</span>
              <span className="hidden md:inline rounded border border-[var(--header-border)] px-1 py-0.2 font-mono-tab text-[10px]">
                Ctrl K
              </span>
            </button>
            {activeRoute === 'dashboard' && (
              <button
                type="button"
                onClick={() => setPrintTarget({ type: 'report', kind: 'dashboard' })}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--header-border)] bg-[var(--header-chip-bg)] px-3 py-1.5 text-xs font-medium text-[var(--header-ink)] hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                <Printer size={14} />
                <span className="hidden sm:inline">Print summary</span>
              </button>
            )}
            <button
              type="button"
              disabled={isSavingAll}
              onClick={() => void handleManualSave()}
              title="Save all data offline on this device and sync online"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--header-border)] bg-[var(--header-chip-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--header-ink)] hover:opacity-90 cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {isSavingAll ? (
                <RefreshCw size={14} className="animate-spin text-[var(--accent)]" />
              ) : justSaved ? (
                <Check size={14} className="text-[var(--ok)]" />
              ) : (
                <Save size={14} />
              )}
              <span className="hidden sm:inline">
                {isSavingAll ? 'Saving…' : justSaved ? 'Saved' : 'Save'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(true)}
              title="Import data from Excel, Word, PDF, or Image"
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--header-border)] bg-[var(--header-chip-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--header-ink)] hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <FileUp size={14} />
              <span className="hidden sm:inline">Import File</span>
            </button>
            <NotificationCenter
              updateAvailable={appUpdate.updateAvailable}
              updateCheckStatus={appUpdate.checkStatus}
              updateProgress={appUpdate.downloadProgress}
              updateNotes={appUpdate.updateNotes}
              updateTag={appUpdate.updateTag}
              onCheckForUpdates={appUpdate.checkForUpdates}
              onApplyUpdate={appUpdate.applyUpdate}
              onNavigate={setActiveRoute}
              onEditEntity={openEditEntity}
            />
            <button
              type="button"
              onClick={() => openNewTrip()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-ink)] border border-white/15 hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
            >
              <Plus size={14} />
              New trip
            </button>
          </div>
        </header>

        {/* Subtle offline connectivity notice */}
        {!isOnline && (
          <div className="no-print flex items-center gap-2 border-b border-[var(--warn)]/30 bg-[var(--warn-soft)] px-4 sm:px-6 py-2 text-xs text-[var(--warn)]">
            <WifiOff size={14} className="shrink-0" />
            <span>
              You are offline. All changes are saved automatically on this device
              {session.mode === 'cloud' ? ' and will sync when internet returns.' : '.'}
            </span>
          </div>
        )}

        {/* Active View */}
        <main className="no-print flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto">
          {activeRoute === 'dashboard' && (
            <DashboardView
              onNavigate={setActiveRoute}
              onNewTrip={openNewTrip}
              onEditTrip={openEditTrip}
              onAddEntity={openAddEntity}
              onPrint={setPrintTarget}
            />
          )}
          {activeRoute === 'monthly' && (
            <MonthlyView
              onNewTripForMonth={() => openNewTrip()}
              onEditTrip={openEditTrip}
              onNewExpenseForMonth={(monthKey) => setLedgerNewDate(`${monthKey}-01`)}
              onEditLedger={(entry) => setLedgerEdit(entry)}
              onNavigateUploads={() => setActiveRoute('driver-uploads')}
              onPrint={setPrintTarget}
            />
          )}
          {activeRoute === 'driver-uploads' && (
            <DriverUploadsView
              onOpenDriverPreview={(code) =>
                setDriverMode({ active: true, code: code || '', isOfficePreview: true })
              }
            />
          )}
          {(activeRoute === 'trips' ||
            activeRoute === 'trucks' ||
            activeRoute === 'drivers' ||
            activeRoute === 'containers' ||
            activeRoute === 'places') && (
            <ListView
              kind={activeRoute}
              onAdd={openAddEntity}
              onEdit={openEditEntity}
              onNewTrip={openNewTrip}
              onEditTrip={openEditTrip}
              onPrint={setPrintTarget}
            />
          )}
          {activeRoute === 'maintenance' && (
            <MaintenanceView
              onEditTrip={openEditTrip}
              onNewTrip={() => openNewTrip()}
              onPrint={setPrintTarget}
            />
          )}
          {activeRoute === 'sales' && (
            <SalesCostView onEditTrip={openEditTrip} onPrint={setPrintTarget} />
          )}
          {activeRoute === 'documents' && (
            <DocumentsView
              initialDocId={openDocId}
              onClearInitialDoc={() => setOpenDocId(null)}
              onOpenImport={() => setImportOpen(true)}
            />
          )}
          {activeRoute === 'print' && <PrintCenterView onPrint={setPrintTarget} />}
          {activeRoute === 'account' && (
            <AccountView
              updateAvailable={appUpdate.updateAvailable}
              updateCheckStatus={appUpdate.checkStatus}
              updateVersionLabel={appUpdate.versionLabel}
              updateNotes={appUpdate.updateNotes}
              updateProgress={appUpdate.downloadProgress}
              updateError={appUpdate.updateError}
              onCheckForUpdates={appUpdate.checkForUpdates}
              onApplyUpdate={appUpdate.applyUpdate}
              onOpenImport={() => setImportOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      {tripModal.open && (
        <TripModal
          trip={tripModal.trip}
          defaults={tripModal.defaults}
          onClose={() => setTripModal({ open: false })}
          onPrint={setPrintTarget}
        />
      )}

      {entityModal.open && (
        <EntityModal
          kind={entityModal.kind}
          recordId={entityModal.id}
          onClose={() => setEntityModal((p) => ({ ...p, open: false }))}
          onPrint={setPrintTarget}
        />
      )}

      {printTarget && (
        <PrintModal target={printTarget} onClose={() => setPrintTarget(null)} />
      )}

      {searchOpen && (
        <GlobalSearchModal
          onClose={() => setSearchOpen(false)}
          onEditTrip={openEditTrip}
          onEditEntity={openEditEntity}
          onEditLedger={(entry) => setLedgerEdit(entry)}
          onOpenDocument={(docId) => {
            setActiveRoute('documents');
            setOpenDocId(docId);
          }}
          onPrint={setPrintTarget}
        />
      )}

      {(ledgerEdit || ledgerNewDate) && (
        <LedgerModal
          entry={ledgerEdit}
          defaultType={ledgerEdit ? ledgerEdit.type : 'expense'}
          defaultDate={ledgerNewDate || undefined}
          onClose={() => {
            setLedgerEdit(null);
            setLedgerNewDate(null);
          }}
        />
      )}

      {importOpen && <ImportDataModal onClose={() => setImportOpen(false)} />}

      {/* Floating Auto-Update Notification Banner */}
      {appUpdate.showUpdateBanner && (
        <div
          role="status"
          aria-live="polite"
          className="no-print fixed right-4 bottom-4 z-50 w-[min(92vw,360px)] rounded-lg border border-[var(--accent)]/40 bg-[var(--surface)] p-4 text-[var(--ink)] shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${
                appUpdate.checkStatus === 'error'
                  ? 'bg-[var(--bad-soft)] text-[var(--bad)]'
                  : 'bg-[var(--accent-soft)] text-[var(--accent)]'
              }`}
            >
              {appUpdate.checkStatus === 'error' ? (
                <AlertCircle size={17} />
              ) : appUpdate.checkStatus === 'downloading' || appUpdate.checkStatus === 'applying' ? (
                <RefreshCw size={17} className="animate-spin" />
              ) : (
                <DownloadCloud size={17} />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="font-display text-base font-semibold uppercase tracking-wide leading-tight">
                  {appUpdate.checkStatus === 'applying'
                    ? 'Applying update…'
                    : appUpdate.checkStatus === 'downloading'
                      ? `Downloading update ${appUpdate.downloadProgress}%`
                      : appUpdate.checkStatus === 'error'
                        ? 'Update paused'
                        : 'New update found'}
                </p>
                <button
                  type="button"
                  onClick={appUpdate.dismissUpdate}
                  aria-label="Hide update banner"
                  className="rounded p-0.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <X size={14} />
                </button>
              </div>
              <p className="mt-1 text-xs text-[var(--ink-2)] leading-snug">
                {appUpdate.checkStatus === 'applying'
                  ? 'Restarting automatically with all changes applied — you will stay logged in.'
                  : appUpdate.checkStatus === 'downloading'
                    ? 'Installing automatically in the background. No need to close or log in again.'
                    : appUpdate.checkStatus === 'error'
                      ? appUpdate.updateError || 'Could not download update right now.'
                      : `Downloading automatically and restarting — you will stay logged in.${appUpdate.updateTag ? ` (${appUpdate.updateTag})` : ''}`}
              </p>
              {appUpdate.checkStatus === 'downloading' && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-200"
                    style={{ width: `${Math.max(4, appUpdate.downloadProgress)}%` }}
                  />
                </div>
              )}
              {(appUpdate.checkStatus === 'available' || appUpdate.checkStatus === 'error') && (
                <div className="mt-2.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void appUpdate.applyUpdate()}
                    className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                  >
                    {appUpdate.checkStatus === 'error' ? 'Retry update' : 'Update now'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          onClick={dismissToast}
          className={`no-print fixed left-1/2 bottom-5 -translate-x-1/2 z-50 max-w-[92vw] rounded-md px-4 py-2.5 text-sm font-medium shadow-lg cursor-pointer ${
            toast.kind === 'bad'
              ? 'bg-[var(--bad)] text-white'
              : 'bg-[var(--ink)] text-[var(--bg)]'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <FleetProvider>
          <MainShell />
        </FleetProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
