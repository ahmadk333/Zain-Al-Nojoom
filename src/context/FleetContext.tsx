import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  waitForPendingWrites,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  provisionDriverCloudAccount,
} from '../lib/firebase';
import {
  DEFAULT_PLACES,
  deriveFleet,
  NEXT_STATUS,
  placeName,
  STATUS_STAMP,
} from '../lib/fleet';
import {
  clearOfflineSyncQueue,
  deleteDocBlobFromIDB,
  EMPTY_FLEET,
  hashPassword,
  loadAllLocalFleetRecords,
  loadFleetFromIDB,
  loadLocalFleet,
  queueOfflineSyncOp,
  readOfflineSyncQueue,
  saveLocalFleet,
} from '../lib/localStore';
import {
  buildDriverAuthEmail,
  generatePortalCode,
  loadLocalDriverSubmissions,
  loadLocalPortal,
  normalizeDriverLoginId,
  parseDriverModeFromLocation,
  saveLocalDriverSubmissions,
  saveLocalPortal,
} from '../lib/driverPortal';
import { applyAppearance } from '../lib/theme';
import { buildZainNov2026Data, ZAIN_NOV_2026_IMPORT_FLAG } from '../lib/zainData';
import {
  CollectionKey,
  DerivedFleet,
  DriverPortalConfig,
  DriverSubmission,
  DriverSubmissionStatus,
  FleetData,
  Place,
  SyncStatus,
  Trip,
} from '../types';
import { useAuth } from './AuthContext';

const COLS: CollectionKey[] = [
  'trucks',
  'drivers',
  'containers',
  'places',
  'trips',
  'ledger',
  'documents',
];

interface ToastItem {
  id: number;
  message: string;
  kind: 'info' | 'bad';
}

export interface ClearDataOptions {
  cutoffBeforeYear: number | null; // null = remove ALL matching records; e.g. 2027 = remove records before 2027-01-01
  trips: boolean;
  ledger: boolean;
  driverUploads: boolean;
  documents: boolean;
  fleetLists: boolean; // trucks, drivers, containers, places
}

interface FleetContextValue {
  data: FleetData;
  derived: DerivedFleet;
  ready: boolean;
  isOnline: boolean;
  syncStatus: SyncStatus;
  lastSavedAt: number | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  putRecord: <K extends CollectionKey>(
    col: K,
    id: string,
    record: Omit<FleetData[K][number], 'id' | 'ownerId'> & { createdAt?: number }
  ) => Promise<void>;
  deleteRecord: (col: CollectionKey, id: string) => Promise<void>;
  advanceTrip: (tripId: string) => Promise<void>;
  addDefaultPlaces: () => Promise<number>;
  importZainNov2026Records: () => Promise<number>;
  removeSampleRecords: () => Promise<void>;
  clearYearOrAllData: (opts: ClearDataOptions) => Promise<number>;
  autoImportDisabled: boolean;
  importFleetData: (incoming: Partial<FleetData>) => Promise<number>;
  getLocalMigrationCount: () => number;
  syncLocalToCloud: () => Promise<number>;
  saveAllNow: () => Promise<void>;
  isSavingAll: boolean;
  toast: ToastItem | null;
  showToast: (message: string, kind?: 'info' | 'bad') => void;
  dismissToast: () => void;
  driverSubmissions: DriverSubmission[];
  pendingUploadsCount: number;
  portalConfig: DriverPortalConfig | null;
  ensureDriverPortal: () => Promise<DriverPortalConfig | null>;
  rotateDriverPortal: () => Promise<DriverPortalConfig | null>;
  toggleDriverPortalActive: (active: boolean) => Promise<void>;
  saveDriverCredentials: (input: {
    loginId: string;
    password: string;
    currentPassword?: string;
  }) => Promise<{ ok: boolean; message: string }>;
  updateDriverSubmissionStatus: (
    id: string,
    status: DriverSubmissionStatus,
    filedRef?: string
  ) => Promise<void>;
  deleteDriverSubmission: (id: string) => Promise<void>;
}

const FleetContext = createContext<FleetContextValue | null>(null);

const THEME_KEY = 'al_nojoom_theme';
const SKIP_AUTO_IMPORT_FLAG = 'zain_skip_auto_import_v1_';

export const FleetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session, authReady, branding } = useAuth();
  const isOnline = useOnlineStatus();

  const [data, setData] = useState<FleetData>(EMPTY_FLEET);
  const [loadedMap, setLoadedMap] = useState<Record<CollectionKey, boolean>>({
    trucks: false,
    drivers: false,
    containers: false,
    places: false,
    trips: false,
    ledger: false,
    documents: false,
  });
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('connecting');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [isSavingAll, setIsSavingAll] = useState(false);
  const [toast, setToast] = useState<ToastItem | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const latestDataRef = useRef<FleetData>(data);
  latestDataRef.current = data;
  const [driverSubmissions, setDriverSubmissions] = useState<DriverSubmission[]>([]);
  const [portalConfig, setPortalConfig] = useState<DriverPortalConfig | null>(null);
  const [autoImportDisabled, setAutoImportDisabled] = useState(false);

  useEffect(() => {
    if (!session) {
      setAutoImportDisabled(false);
      return;
    }
    try {
      setAutoImportDisabled(Boolean(localStorage.getItem(SKIP_AUTO_IMPORT_FLAG + session.uid)));
    } catch {
      setAutoImportDisabled(false);
    }
  }, [session]);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    applyAppearance(branding, theme === 'dark');
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [branding, theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const showToast = useCallback((message: string, kind: 'info' | 'bad' = 'info') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, kind });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const dismissToast = useCallback(() => setToast(null), []);

  // Load local or subscribe to Firestore depending on session mode
  useEffect(() => {
    if (!authReady) return;
    if (!session) {
      setData(EMPTY_FLEET);
      setLoadedMap({
        trucks: false,
        drivers: false,
        containers: false,
        places: false,
        trips: false,
        ledger: false,
        documents: false,
      });
      return;
    }

    if (session.mode === 'local') {
      const local = loadLocalFleet(session.uid);
      setData(local);
      setLoadedMap({
        trucks: true,
        drivers: true,
        containers: true,
        places: true,
        trips: true,
        ledger: true,
        documents: true,
      });
      setSyncStatus('local');
      // Also recover from IndexedDB if it holds more records (e.g. if localStorage was cleared or full)
      void loadFleetFromIDB(session.uid).then((idbData) => {
        if (!idbData) return;
        const countOf = (f: FleetData) =>
          f.trucks.length +
          f.drivers.length +
          f.containers.length +
          f.places.length +
          f.trips.length +
          f.ledger.length +
          (f.documents?.length || 0);
        if (countOf(idbData) > countOf(local)) {
          setData(idbData);
        }
      });
      return;
    }

    // Cloud mode: hydrate immediately from local cache for instant offline-first boot
    const cached = loadLocalFleet(session.uid);
    if (
      cached.trucks.length ||
      cached.drivers.length ||
      cached.containers.length ||
      cached.places.length ||
      cached.trips.length ||
      cached.ledger.length ||
      (cached.documents?.length || 0)
    ) {
      setData(cached);
    }
    setSyncStatus(isOnline ? 'connecting' : 'offline-cache');

    const unsubs: Array<() => void> = [];
    const uid = session.uid;
    let cancelled = false;

    const flushOfflineEdits = async () => {
      if (!navigator.onLine) return;
      const queued = readOfflineSyncQueue(uid);
      if (queued.length === 0) return;
      const latestLocal = loadLocalFleet(uid);
      try {
        for (const item of queued) {
          if (cancelled) return;
          if (item.op === 'delete') {
            await deleteDoc(doc(db, 'users', uid, item.col, item.id));
          } else {
            const rec = latestLocal[item.col].find((x) => x.id === item.id);
            if (!rec) continue;
            const clean: Record<string, unknown> = {};
            Object.entries({ ...rec, ownerId: uid }).forEach(([k, v]) => {
              if (v !== undefined && k !== 'id') clean[k] = v;
            });
            await setDoc(doc(db, 'users', uid, item.col, item.id), clean);
          }
        }
        clearOfflineSyncQueue(uid);
      } catch (err) {
        console.warn('Offline queue sync deferred:', err);
      }
    };

    const startListeners = async () => {
      if (isOnline) {
        await flushOfflineEdits();
      }
      if (cancelled) return;

      COLS.forEach((col) => {
        const colPath = `users/${uid}/${col}`;
        const colRef = collection(db, 'users', uid, col);
        const q = query(
          colRef,
          where('ownerId', '==', uid),
          limit(col === 'trips' || col === 'ledger' ? 1000 : 500)
        );

        const unsub = onSnapshot(
          q,
          { includeMetadataChanges: true },
          (snap) => {
            const items = snap.docs.map((d) => ({
              ...d.data(),
              id: d.id,
            })) as FleetData[typeof col];

            if (col === 'trips' || col === 'ledger' || col === 'documents') {
              (items as Array<{ ts?: number; updatedAt?: number }>).sort(
                (a, b) => (b.ts || b.updatedAt || 0) - (a.ts || a.updatedAt || 0)
              );
            }

            setData((prev) => {
              const next = { ...prev, [col]: items } as FleetData;
              saveLocalFleet(uid, next);
              return next;
            });
            setLoadedMap((prev) => ({ ...prev, [col]: true }));
            if (snap.metadata.fromCache) {
              setSyncStatus(navigator.onLine ? 'live' : 'offline-cache');
            } else {
              setSyncStatus('live');
            }
          },
          (error) => {
            if (cancelled || auth.currentUser?.uid !== uid) return;
            setSyncStatus('error');
            handleFirestoreError(error, OperationType.LIST, colPath);
          }
        );
        unsubs.push(unsub);
      });
    };

    void startListeners();

    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [authReady, session, isOnline]);

  useEffect(() => {
    if (!session) return;
    if (session.mode === 'local') {
      setSyncStatus('local');
    } else if (!isOnline) {
      setSyncStatus('offline-cache');
    } else if (syncStatus === 'offline-cache') {
      setSyncStatus('live');
    }
  }, [isOnline, session, syncStatus]);

  // Flush the latest fleet snapshot to local offline storage right before the window closes
  useEffect(() => {
    if (!session) return;
    const flushLocal = () => {
      try {
        saveLocalFleet(session.uid, latestDataRef.current);
      } catch {
        // ignore
      }
    };
    window.addEventListener('beforeunload', flushLocal);
    window.addEventListener('pagehide', flushLocal);
    return () => {
      window.removeEventListener('beforeunload', flushLocal);
      window.removeEventListener('pagehide', flushLocal);
    };
  }, [session]);

  const ready = useMemo(() => COLS.every((c) => loadedMap[c]), [loadedMap]);
  const derived = useMemo(() => deriveFleet(data), [data]);

  const putRecord = useCallback(
    async <K extends CollectionKey>(
      col: K,
      id: string,
      record: Omit<FleetData[K][number], 'id' | 'ownerId'> & { createdAt?: number }
    ) => {
      if (!session) return;
      const now = Date.now();
      const existing = data[col].find((x) => x.id === id);
      const payload = {
        ...record,
        ownerId: session.uid,
        createdAt: existing ? existing.createdAt : record.createdAt || now,
        updatedAt: now,
      };
      // Strip undefined keys for Firestore strict schema rules
      const cleanPayload: Record<string, unknown> = {};
      Object.entries(payload).forEach(([k, v]) => {
        if (v !== undefined && k !== 'id') cleanPayload[k] = v;
      });

      setSyncStatus('saving');

      // Always persist locally immediately so zero data is ever lost
      setData((prev) => {
        const list = [...prev[col]];
        const idx = list.findIndex((x) => x.id === id);
        const merged = { ...cleanPayload, id } as FleetData[K][number];
        if (idx < 0) list.push(merged);
        else list[idx] = merged;
        const next = { ...prev, [col]: list } as FleetData;
        saveLocalFleet(session.uid, next);
        return next;
      });
      setLastSavedAt(now);

      if (session.mode === 'local') {
        if (!session.uid.startsWith('loc_')) {
          queueOfflineSyncOp(session.uid, col, id, 'put');
        }
        setSyncStatus('saved');
        window.setTimeout(() => setSyncStatus('local'), 1200);
        return;
      }

      const docPath = `users/${session.uid}/${col}/${id}`;
      try {
        await setDoc(doc(db, 'users', session.uid, col, id), cleanPayload);
        setSyncStatus(navigator.onLine ? 'saved' : 'offline-cache');
        if (navigator.onLine) {
          window.setTimeout(() => setSyncStatus('live'), 1200);
        }
      } catch (error) {
        setSyncStatus('error');
        handleFirestoreError(error, existing ? OperationType.UPDATE : OperationType.CREATE, docPath);
      }
    },
    [data, session]
  );

  const deleteRecord = useCallback(
    async (col: CollectionKey, id: string) => {
      if (!session) return;
      setSyncStatus('saving');

      setData((prev) => {
        const next = {
          ...prev,
          [col]: prev[col].filter((x) => x.id !== id),
        } as FleetData;
        saveLocalFleet(session.uid, next);
        return next;
      });
      setLastSavedAt(Date.now());

      if (col === 'documents') {
        void deleteDocBlobFromIDB(`${session.uid}:${id}`);
      }

      if (session.mode === 'local') {
        if (!session.uid.startsWith('loc_')) {
          queueOfflineSyncOp(session.uid, col, id, 'delete');
        }
        setSyncStatus('local');
        return;
      }

      const docPath = `users/${session.uid}/${col}/${id}`;
      try {
        await deleteDoc(doc(db, 'users', session.uid, col, id));
        setSyncStatus(navigator.onLine ? 'live' : 'offline-cache');
      } catch (error) {
        setSyncStatus('error');
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    },
    [session]
  );

  const advanceTrip = useCallback(
    async (tripId: string) => {
      const trip = data.trips.find((t) => t.id === tripId);
      if (!trip) return;
      const nextStatus = NEXT_STATUS[trip.status];
      if (!nextStatus) return;
      const now = Date.now();
      const stampKey = STATUS_STAMP[nextStatus];
      const updated: Omit<Trip, 'id' | 'ownerId'> = {
        ts: trip.ts,
        tripNo: trip.tripNo,
        status: nextStatus,
        truckId: trip.truckId,
        truckPlate: trip.truckPlate,
        driverId: trip.driverId || '',
        driverName: trip.driverName || '',
        containerId: trip.containerId || '',
        containerNo: trip.containerNo || '',
        customer: trip.customer || '',
        cargo: trip.cargo || '',
        reference: trip.reference || '',
        fromId: trip.fromId || '',
        fromName: trip.fromName || '',
        toId: trip.toId || '',
        toName: trip.toName || '',
        loadedAt: stampKey === 'loadedAt' ? now : trip.loadedAt || 0,
        departedAt: stampKey === 'departedAt' ? now : trip.departedAt || 0,
        deliveredAt: stampKey === 'deliveredAt' ? now : trip.deliveredAt || 0,
        distanceKm: trip.distanceKm ?? 0,
        fuelRatePerKm: trip.fuelRatePerKm ?? 0.69,
        dieselLiters: trip.dieselLiters ?? 0,
        dieselPricePerLiter: trip.dieselPricePerLiter ?? 0,
        dieselCost: trip.dieselCost ?? 0,
        driverAllowance: trip.driverAllowance ?? 0,
        maintenanceCost: trip.maintenanceCost ?? 0,
        repairCost: trip.repairCost ?? 0,
        otherExpense: trip.otherExpense ?? 0,
        otherExpenseNote: trip.otherExpenseNote || '',
        tripBudget: trip.tripBudget ?? 0,
        totalCost: trip.totalCost ?? 0,
        saleAmount: trip.saleAmount ?? 0,
        paybillNo: trip.paybillNo || '',
        jobNo: trip.jobNo || '',
        tripType: trip.tripType || 'One-way',
        via: trip.via || '',
        kmOilChange: trip.kmOilChange || '',
        secondaryEnabled: Boolean(trip.secondaryEnabled),
        secondaryContainerNo: trip.secondaryContainerNo || '',
        secondaryCustomer: trip.secondaryCustomer || '',
        secondaryCargo: trip.secondaryCargo || '',
        secondaryReference: trip.secondaryReference || '',
        secondaryFrom: trip.secondaryFrom || '',
        secondaryTo: trip.secondaryTo || '',
        secondarySaleAmount: trip.secondarySaleAmount ?? 0,
        secondaryNotes: trip.secondaryNotes || '',
        customerPaymentMethod: trip.customerPaymentMethod || '',
        customerPaymentStatus: trip.customerPaymentStatus || '',
        customerPaymentRef: trip.customerPaymentRef || '',
        driverPaymentMethod: trip.driverPaymentMethod || '',
        driverPaymentStatus: trip.driverPaymentStatus || '',
        driverPaymentRef: trip.driverPaymentRef || '',
        notes: trip.notes || '',
        sample: trip.sample,
        createdAt: trip.createdAt,
        updatedAt: now,
      };
      await putRecord('trips', trip.id, updated);
      const dest = placeName(derived, trip.toId, trip.toName) || 'destination';
      const label = nextStatus === 'Delivered' ? `delivered in ${dest}` : nextStatus.toLowerCase();
      showToast(`${trip.truckPlate || 'Truck'} marked ${label}.`);
    },
    [data.trips, derived, putRecord, showToast]
  );

  const addDefaultPlaces = useCallback(async () => {
    if (!session) return 0;
    const names = new Set(data.places.map((p) => p.name.toLowerCase()));
    let added = 0;
    const now = Date.now();
    for (const [id, name, region, type] of DEFAULT_PLACES) {
      if (data.places.some((x) => x.id === id) || names.has(name.toLowerCase())) continue;
      const place: Omit<Place, 'id' | 'ownerId'> = {
        name,
        region,
        type,
        notes: '',
        createdAt: now,
        updatedAt: now,
      };
      await putRecord('places', id, place);
      added++;
    }
    return added;
  }, [data.places, putRecord, session]);

  // Collect sample records (marked sample:true or smp-* ID), keeping any place referenced by a real record
  const findSampleTargets = useCallback((snapshot: FleetData) => {
    const referencedPlaces = new Set<string>();
    for (const tr of snapshot.trucks) {
      if (!tr.sample && !tr.id.startsWith('smp-') && tr.baseId) referencedPlaces.add(tr.baseId);
    }
    for (const tp of snapshot.trips) {
      if (!tp.sample && !tp.id.startsWith('smp-')) {
        if (tp.fromId) referencedPlaces.add(tp.fromId);
        if (tp.toId) referencedPlaces.add(tp.toId);
      }
    }
    const targets: Array<{ col: CollectionKey; id: string }> = [];
    for (const col of COLS) {
      for (const item of snapshot[col] || []) {
        const isSample = Boolean(item.sample) || item.id.startsWith('smp-');
        if (!isSample) continue;
        if (col === 'places' && referencedPlaces.has(item.id)) continue;
        targets.push({ col, id: item.id });
      }
    }
    return targets;
  }, []);

  const importZainNov2026Records = useCallback(async () => {
    if (!session) return 0;
    const zain = buildZainNov2026Data(session.uid);
    const totalCount = COLS.reduce((sum, col) => sum + (zain[col]?.length || 0), 0);
    const currentSnapshot = latestDataRef.current;
    const sampleTargets = findSampleTargets(currentSnapshot);
    const sampleKeys = new Set(sampleTargets.map((t) => `${t.col}:${t.id}`));
    const now = Date.now();

    // Preserve existing createdAt timestamps so Firestore update rules (createdAt immutable) ALWAYS pass!
    const prepared: Record<CollectionKey, Array<Record<string, unknown> & { id: string }>> = {
      trucks: [],
      drivers: [],
      containers: [],
      places: [],
      trips: [],
      ledger: [],
      documents: [],
    };
    for (const col of COLS) {
      const existingById = new Map<string, FleetData[typeof col][number]>();
      for (const cur of currentSnapshot[col] || []) existingById.set(cur.id, cur);
      for (const item of zain[col] || []) {
        const cur = existingById.get(item.id);
        const merged: Record<string, unknown> & { id: string } = {
          ...item,
          ownerId: session.uid,
          createdAt: cur && typeof cur.createdAt === 'number' ? cur.createdAt : item.createdAt,
          updatedAt: now,
        };
        prepared[col].push(merged);
      }
    }

    setData((prev) => {
      const next = { ...prev };
      for (const col of COLS) {
        const map = new Map<string, FleetData[typeof col][number]>();
        for (const item of prev[col] || []) {
          if (sampleKeys.has(`${col}:${item.id}`)) continue;
          map.set(item.id, item);
        }
        for (const item of prepared[col]) {
          map.set(item.id, item as unknown as FleetData[typeof col][number]);
        }
        (next as Record<string, unknown>)[col] = Array.from(map.values());
      }
      saveLocalFleet(session.uid, next);
      return next;
    });
    setLastSavedAt(now);

    if (session.mode === 'local') {
      try {
        localStorage.setItem(ZAIN_NOV_2026_IMPORT_FLAG + session.uid, '1');
      } catch {
        // ignore
      }
      if (!session.uid.startsWith('loc_')) {
        for (const t of sampleTargets) queueOfflineSyncOp(session.uid, t.col, t.id, 'delete');
        for (const col of COLS) {
          for (const item of prepared[col]) {
            queueOfflineSyncOp(session.uid, col, item.id, 'put');
          }
        }
      }
      setSyncStatus('saved');
      window.setTimeout(() => setSyncStatus('local'), 1200);
      showToast(
        sampleTargets.length > 0
          ? `Removed ${sampleTargets.length} sample records and loaded ${totalCount} real Zain Nov 2026 records.`
          : `Imported ${totalCount} Zain Al Nojoom records (Nov 2026).`
      );
      return totalCount;
    }

    setSyncStatus('saving');
    const ops: Array<
      | { kind: 'delete'; col: CollectionKey; id: string }
      | { kind: 'set'; col: CollectionKey; id: string; clean: Record<string, unknown> }
    > = [];
    for (const t of sampleTargets) ops.push({ kind: 'delete', col: t.col, id: t.id });
    for (const col of COLS) {
      for (const item of prepared[col]) {
        const clean: Record<string, unknown> = {};
        Object.entries(item).forEach(([k, v]) => {
          if (v !== undefined && k !== 'id') clean[k] = v;
        });
        ops.push({ kind: 'set', col, id: item.id, clean });
      }
    }

    try {
      // Firestore writeBatch limit is 500 ops; chunk in batches of 400
      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        const chunk = ops.slice(i, i + 400);
        for (const op of chunk) {
          const ref = doc(db, 'users', session.uid, op.col, op.id);
          if (op.kind === 'delete') batch.delete(ref);
          else batch.set(ref, op.clean);
        }
        await batch.commit();
      }
      try {
        localStorage.setItem(ZAIN_NOV_2026_IMPORT_FLAG + session.uid, '1');
      } catch {
        // ignore
      }
      setSyncStatus(navigator.onLine ? 'live' : 'offline-cache');
      showToast(
        sampleTargets.length > 0
          ? `Removed ${sampleTargets.length} sample records and synced ${totalCount} real Zain Nov 2026 records.`
          : `Imported ${totalCount} Zain Al Nojoom records (Nov 2026) and synced.`
      );
      return totalCount;
    } catch (batchError) {
      console.warn('Zain batch import failed, retrying per record:', batchError);
      // Resilient fallback: write each record individually so one conflicting doc never blocks all 144 others
      let synced = 0;
      let failed = 0;
      for (const op of ops) {
        try {
          const ref = doc(db, 'users', session.uid, op.col, op.id);
          if (op.kind === 'delete') await deleteDoc(ref);
          else await setDoc(ref, op.clean);
          synced++;
        } catch (err) {
          failed++;
          console.warn(`Failed syncing ${op.col}/${op.id}:`, err);
        }
      }
      if (failed === 0) {
        try {
          localStorage.setItem(ZAIN_NOV_2026_IMPORT_FLAG + session.uid, '1');
        } catch {
          // ignore
        }
        setSyncStatus(navigator.onLine ? 'live' : 'offline-cache');
        showToast(`Synced ${totalCount} real Zain Al Nojoom records (Nov 2026).`);
      } else {
        setSyncStatus(synced > 0 ? 'live' : 'error');
        showToast(
          `Loaded ${totalCount} Zain Nov 2026 records (${synced} synced, ${failed} skipped).`,
          synced > 0 ? 'info' : 'bad'
        );
      }
      return totalCount;
    }
  }, [findSampleTargets, session, showToast]);

  // Automatic migration (v4): purge sample records and ensure ALL real Zain Nov 2026 PDF records are loaded & synced
  const autoImportAttemptedRef = useRef<string>('');
  useEffect(() => {
    if (!session || !ready) return;
    if (syncStatus === 'error') return;
    if (parseDriverModeFromLocation().active) return;
    const uid = session.uid;
    if (autoImportAttemptedRef.current === uid) return;

    const current = latestDataRef.current;
    const realTripCount = current.trips.filter((x) => x.id.startsWith('zn_trip_')).length;
    const realTruckCount = current.trucks.filter((x) => x.id.startsWith('zn_tr_')).length;
    const realDriverCount = current.drivers.filter((x) => x.id.startsWith('zn_dr_')).length;
    const isMissingCoreRealData =
      current.trips.length === 0 ||
      current.trucks.length === 0 ||
      current.drivers.length === 0 ||
      realTripCount < 29 ||
      realTruckCount < 9 ||
      realDriverCount < 9;

    let hasV5 = false;
    let skipAuto = false;
    try {
      hasV5 = Boolean(localStorage.getItem(ZAIN_NOV_2026_IMPORT_FLAG + uid));
      skipAuto = Boolean(localStorage.getItem(SKIP_AUTO_IMPORT_FLAG + uid));
    } catch {
      return;
    }
    if (skipAuto) {
      autoImportAttemptedRef.current = uid;
      return;
    }
    if (hasV5 && !isMissingCoreRealData) {
      autoImportAttemptedRef.current = uid;
      return;
    }
    autoImportAttemptedRef.current = uid;

    const sampleTargets = findSampleTargets(current);
    const zain = buildZainNov2026Data(uid);
    const hasAnyRealZain = realTripCount >= 29 && realTruckCount >= 9 && realDriverCount >= 9;

    if (!hasAnyRealZain || isMissingCoreRealData) {
      void importZainNov2026Records();
      return;
    }

    // Safe cleanup + additive sync: remove sample records, insert missing real PDF records, enrich payment methods & locations without overwriting edited trips or createdAt
    const sampleKeys = new Set(sampleTargets.map((t) => `${t.col}:${t.id}`));
    const putOps: Array<{ col: CollectionKey; id: string; record: Record<string, unknown> }> = [];
    for (const col of COLS) {
      for (const item of zain[col] || []) {
        const cur = (current[col] || []).find((x) => x.id === item.id);
        if (!cur) {
          putOps.push({ col, id: item.id, record: item as unknown as Record<string, unknown> });
        } else if (col === 'trips') {
          const curTp = cur as Trip;
          const freshTp = item as Trip;
          if (!curTp.customerPaymentMethod || !curTp.driverPaymentMethod && freshTp.driverPaymentMethod) {
            putOps.push({
              col: 'trips',
              id: item.id,
              record: {
                ...curTp,
                customerPaymentMethod: curTp.customerPaymentMethod || freshTp.customerPaymentMethod,
                customerPaymentStatus: curTp.customerPaymentStatus || freshTp.customerPaymentStatus,
                customerPaymentRef: curTp.customerPaymentRef || freshTp.customerPaymentRef,
                driverPaymentMethod: curTp.driverPaymentMethod || freshTp.driverPaymentMethod,
                driverPaymentStatus: curTp.driverPaymentStatus || freshTp.driverPaymentStatus,
                createdAt: curTp.createdAt || freshTp.createdAt,
                updatedAt: Date.now(),
              },
            });
          }
        } else if (col === 'places') {
          const curPl = cur as Place;
          const freshPl = item as Place;
          if (freshPl.mapUrl && !curPl.mapUrl) {
            putOps.push({
              col: 'places',
              id: item.id,
              record: {
                ...curPl,
                ...freshPl,
                notes: curPl.notes || freshPl.notes,
                createdAt: curPl.createdAt || freshPl.createdAt,
                updatedAt: Date.now(),
              },
            });
          }
        } else if (col === 'documents' && item.id === 'zn_doc_incentive') {
          putOps.push({
            col: 'documents',
            id: item.id,
            record: {
              ...item,
              createdAt: cur.createdAt || item.createdAt,
              updatedAt: Date.now(),
            },
          });
        } else if (col === 'trucks' && (item.id === 'zn_tr_5257' || item.id === 'zn_tr_8617')) {
          const curTr = cur as FleetData['trucks'][number];
          const freshTr = item as FleetData['trucks'][number];
          if (!curTr.notes.includes('Dashboard sheet (p1)')) {
            putOps.push({
              col: 'trucks',
              id: item.id,
              record: { ...curTr, notes: freshTr.notes, updatedAt: Date.now() },
            });
          }
        }
      }
    }

    if (sampleTargets.length === 0 && putOps.length === 0) {
      try {
        localStorage.setItem(ZAIN_NOV_2026_IMPORT_FLAG + uid, '1');
      } catch {
        // ignore
      }
      return;
    }

    void (async () => {
      setData((prev) => {
        const next = { ...prev };
        for (const col of COLS) {
          const map = new Map<string, FleetData[typeof col][number]>();
          for (const item of prev[col] || []) {
            if (sampleKeys.has(`${col}:${item.id}`)) continue;
            map.set(item.id, item);
          }
          for (const op of putOps) {
            if (op.col !== col) continue;
            map.set(op.id, op.record as unknown as FleetData[typeof col][number]);
          }
          (next as Record<string, unknown>)[col] = Array.from(map.values());
        }
        saveLocalFleet(uid, next);
        return next;
      });
      setLastSavedAt(Date.now());

      if (session.mode === 'local') {
        if (!uid.startsWith('loc_')) {
          for (const t of sampleTargets) queueOfflineSyncOp(uid, t.col, t.id, 'delete');
          for (const op of putOps) queueOfflineSyncOp(uid, op.col, op.id, 'put');
        }
      } else {
        try {
          const ops: Array<
            | { kind: 'delete'; col: CollectionKey; id: string }
            | { kind: 'set'; col: CollectionKey; id: string; clean: Record<string, unknown> }
          > = [];
          for (const t of sampleTargets) ops.push({ kind: 'delete', col: t.col, id: t.id });
          for (const op of putOps) {
            const clean: Record<string, unknown> = {};
            Object.entries({ ...op.record, ownerId: uid }).forEach(([k, v]) => {
              if (v !== undefined && k !== 'id') clean[k] = v;
            });
            ops.push({ kind: 'set', col: op.col, id: op.id, clean });
          }
          for (let i = 0; i < ops.length; i += 400) {
            const batch = writeBatch(db);
            for (const op of ops.slice(i, i + 400)) {
              const ref = doc(db, 'users', uid, op.col, op.id);
              if (op.kind === 'delete') batch.delete(ref);
              else batch.set(ref, op.clean);
            }
            await batch.commit();
          }
        } catch (err) {
          console.warn('v3 sample cleanup sync deferred:', err);
        }
      }
      try {
        localStorage.setItem(ZAIN_NOV_2026_IMPORT_FLAG + uid, '1');
      } catch {
        // ignore
      }
      if (sampleTargets.length > 0) {
        showToast(
          `Removed ${sampleTargets.length} sample records. Only real Zain Al Nojoom PDF data remains.`
        );
      } else {
        showToast('Updated Zain Al Nojoom real PDF records and sheet links.');
      }
    })();
  }, [findSampleTargets, importZainNov2026Records, ready, session, showToast, syncStatus]);

  const removeSampleRecords = useCallback(async () => {
    if (!session) return;
    const sampleTargets = findSampleTargets(latestDataRef.current);
    if (sampleTargets.length === 0) {
      showToast('No sample records found.');
      return;
    }
    const sampleKeys = new Set(sampleTargets.map((t) => `${t.col}:${t.id}`));
    setData((prev) => {
      const next = { ...prev };
      for (const col of COLS) {
        (next as Record<string, unknown>)[col] = (prev[col] || []).filter(
          (x) => !sampleKeys.has(`${col}:${x.id}`)
        );
      }
      saveLocalFleet(session.uid, next);
      return next;
    });
    setLastSavedAt(Date.now());
    if (session.mode === 'local') {
      if (!session.uid.startsWith('loc_')) {
        for (const t of sampleTargets) queueOfflineSyncOp(session.uid, t.col, t.id, 'delete');
      }
      showToast(`Removed ${sampleTargets.length} sample records.`);
      return;
    }
    try {
      for (let i = 0; i < sampleTargets.length; i += 400) {
        const batch = writeBatch(db);
        for (const t of sampleTargets.slice(i, i + 400)) {
          batch.delete(doc(db, 'users', session.uid, t.col, t.id));
        }
        await batch.commit();
      }
      showToast(`Removed ${sampleTargets.length} sample records.`);
    } catch {
      showToast('Removed locally. Cloud sync will retry.', 'bad');
    }
  }, [findSampleTargets, session, showToast]);

  const clearYearOrAllData = useCallback(
    async (opts: ClearDataOptions): Promise<number> => {
      if (!session) return 0;
      const uid = session.uid;
      const cutoffMs =
        opts.cutoffBeforeYear !== null ? new Date(opts.cutoffBeforeYear, 0, 1).getTime() : null;

      const isOlderThanCutoff = (ts?: number, dateStr?: string) => {
        if (cutoffMs === null) return true;
        if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
          return ts < cutoffMs;
        }
        if (dateStr && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
          const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00`).getTime();
          if (Number.isFinite(parsed)) return parsed < cutoffMs;
        }
        return true;
      };

      const snapshot = latestDataRef.current;
      const deleteTargets: Array<{ col: CollectionKey; id: string }> = [];

      if (opts.trips) {
        for (const t of snapshot.trips) {
          if (isOlderThanCutoff(t.ts || t.createdAt)) deleteTargets.push({ col: 'trips', id: t.id });
        }
      }
      if (opts.ledger) {
        for (const l of snapshot.ledger) {
          if (isOlderThanCutoff(l.ts || l.createdAt, l.date)) {
            deleteTargets.push({ col: 'ledger', id: l.id });
          }
        }
      }
      if (opts.documents) {
        for (const d of snapshot.documents || []) {
          if (isOlderThanCutoff(d.createdAt || d.updatedAt)) {
            deleteTargets.push({ col: 'documents', id: d.id });
          }
        }
      }
      if (opts.fleetLists) {
        for (const col of ['trucks', 'drivers', 'containers', 'places'] as const) {
          for (const item of snapshot[col] || []) {
            deleteTargets.push({ col, id: item.id });
          }
        }
      }

      const subDeleteIds: string[] = [];
      if (opts.driverUploads) {
        for (const s of driverSubmissions) {
          const monthTs =
            s.monthKey && /^\d{4}-\d{2}$/.test(s.monthKey)
              ? new Date(`${s.monthKey}-01T00:00:00`).getTime()
              : s.createdAt;
          if (isOlderThanCutoff(s.createdAt || monthTs)) {
            subDeleteIds.push(s.id);
          }
        }
      }

      const total = deleteTargets.length + subDeleteIds.length;
      if (total === 0) {
        showToast('No matching old records found to remove.');
        return 0;
      }

      // Mark skip-auto-import so cleared old 2026 records never re-populate automatically
      try {
        localStorage.setItem(SKIP_AUTO_IMPORT_FLAG + uid, '1');
        localStorage.setItem(ZAIN_NOV_2026_IMPORT_FLAG + uid, '1');
      } catch {
        // ignore
      }
      setAutoImportDisabled(true);

      const deleteKeySet = new Set(deleteTargets.map((t) => `${t.col}:${t.id}`));
      const subDeleteSet = new Set(subDeleteIds);

      setData((prev) => {
        const next = { ...prev };
        for (const col of COLS) {
          (next as Record<string, unknown>)[col] = (prev[col] || []).filter(
            (x) => !deleteKeySet.has(`${col}:${x.id}`)
          );
        }
        saveLocalFleet(uid, next);
        return next;
      });
      if (opts.documents) {
        for (const t of deleteTargets) {
          if (t.col === 'documents') {
            void deleteDocBlobFromIDB(`${uid}:${t.id}`);
          }
        }
      }
      if (subDeleteIds.length > 0) {
        setDriverSubmissions((prev) => {
          const next = prev.filter((x) => !subDeleteSet.has(x.id));
          saveLocalDriverSubmissions(uid, next);
          return next;
        });
      }
      setLastSavedAt(Date.now());

      if (session.mode === 'local') {
        if (!uid.startsWith('loc_')) {
          for (const t of deleteTargets) queueOfflineSyncOp(uid, t.col, t.id, 'delete');
        }
        showToast(`Removed ${total} old record${total === 1 ? '' : 's'}. Ready for your new year!`);
        return total;
      }

      setSyncStatus('saving');
      const allRefs = [
        ...deleteTargets.map((t) => ({ path: ['users', uid, t.col, t.id] as const })),
        ...subDeleteIds.map((id) => ({ path: ['users', uid, 'driverSubmissions', id] as const })),
      ];
      try {
        for (let i = 0; i < allRefs.length; i += 400) {
          const batch = writeBatch(db);
          for (const r of allRefs.slice(i, i + 400)) {
            batch.delete(doc(db, r.path[0], r.path[1], r.path[2], r.path[3]));
          }
          await batch.commit();
        }
        setSyncStatus(navigator.onLine ? 'live' : 'offline-cache');
        showToast(`Removed ${total} old record${total === 1 ? '' : 's'} and synced. Ready for your new year!`);
      } catch (err) {
        console.warn('Batch clear failed, retrying per document:', err);
        let removed = 0;
        let failed = 0;
        for (const r of allRefs) {
          try {
            await deleteDoc(doc(db, r.path[0], r.path[1], r.path[2], r.path[3]));
            removed++;
          } catch {
            failed++;
          }
        }
        setSyncStatus(failed === 0 ? (navigator.onLine ? 'live' : 'offline-cache') : 'error');
        showToast(
          failed === 0
            ? `Removed ${removed} old record${removed === 1 ? '' : 's'}. Ready for your new year!`
            : `Removed ${removed} records (${failed} could not delete online).`,
          failed === 0 ? 'info' : 'bad'
        );
      }
      return total;
    },
    [driverSubmissions, session, showToast]
  );

  const importFleetData = useCallback(
    async (incoming: Partial<FleetData>) => {
      if (!session) return 0;
      let count = 0;
      const now = Date.now();
      for (const col of COLS) {
        const rows = Array.isArray(incoming[col]) ? incoming[col]! : [];
        for (const row of rows) {
          if (!row || typeof row !== 'object' || !row.id) continue;
          const { id, ownerId: _o, ...rest } = row;
          const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
          await putRecord(col, safeId, {
            ...rest,
            createdAt: typeof rest.createdAt === 'number' ? rest.createdAt : now,
            updatedAt: now,
          } as Omit<FleetData[typeof col][number], 'id' | 'ownerId'>);
          count++;
        }
      }
      return count;
    },
    [putRecord, session]
  );

  const getLocalMigrationCount = useCallback(() => {
    return loadAllLocalFleetRecords().count;
  }, []);

  const syncLocalToCloud = useCallback(async () => {
    if (!session || session.mode !== 'cloud') return 0;
    const { data: localData } = loadAllLocalFleetRecords();
    return importFleetData(localData);
  }, [importFleetData, session]);

  const saveAllNow = useCallback(async () => {
    if (!session) return;
    setIsSavingAll(true);
    setSyncStatus('saving');
    const now = Date.now();
    try {
      // 1. Always save immediately to local offline storage (localStorage + IndexedDB)
      saveLocalFleet(session.uid, latestDataRef.current);
      setLastSavedAt(now);

      // 2. If online in cloud mode, flush queued offline edits and wait for Firestore server ack
      if (session.mode === 'cloud' && navigator.onLine) {
        const queued = readOfflineSyncQueue(session.uid);
        if (queued.length > 0) {
          const latestLocal = loadLocalFleet(session.uid);
          for (const item of queued) {
            if (item.op === 'delete') {
              await deleteDoc(doc(db, 'users', session.uid, item.col, item.id));
            } else {
              const rec = latestLocal[item.col].find((x) => x.id === item.id);
              if (!rec) continue;
              const clean: Record<string, unknown> = {};
              Object.entries({ ...rec, ownerId: session.uid }).forEach(([k, v]) => {
                if (v !== undefined && k !== 'id') clean[k] = v;
              });
              await setDoc(doc(db, 'users', session.uid, item.col, item.id), clean);
            }
          }
          clearOfflineSyncQueue(session.uid);
        }
        await Promise.race([
          waitForPendingWrites(db),
          new Promise<void>((resolve) => window.setTimeout(resolve, 4000)),
        ]);
        setSyncStatus('saved');
        showToast('All data saved offline and online.');
        window.setTimeout(() => setSyncStatus('live'), 1500);
      } else {
        setSyncStatus('saved');
        showToast(
          session.mode === 'cloud'
            ? 'Saved offline. Will sync online automatically when internet returns.'
            : 'Saved offline on this device.'
        );
        window.setTimeout(
          () => setSyncStatus(session.mode === 'local' ? 'local' : 'offline-cache'),
          1500
        );
      }
    } catch {
      setSyncStatus('error');
      showToast('Saved offline. Online sync will retry when connected.', 'bad');
    } finally {
      setIsSavingAll(false);
    }
  }, [session, showToast]);

  // Subscribe to Driver Mobile App portal config & incoming driver submissions
  useEffect(() => {
    if (!authReady || !session) {
      setDriverSubmissions([]);
      setPortalConfig(null);
      return;
    }
    const uid = session.uid;
    if (session.mode === 'local') {
      setDriverSubmissions(loadLocalDriverSubmissions(uid));
      setPortalConfig(loadLocalPortal(uid));
      return;
    }

    const cachedSubs = loadLocalDriverSubmissions(uid);
    if (cachedSubs.length > 0) setDriverSubmissions(cachedSubs);
    const cachedPortal = loadLocalPortal(uid);
    if (cachedPortal) setPortalConfig(cachedPortal);

    const subsRef = collection(db, 'users', uid, 'driverSubmissions');
    const subsQuery = query(subsRef, where('ownerId', '==', uid), limit(200));
    const unsubSubs = onSnapshot(
      subsQuery,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ ...(d.data() as Omit<DriverSubmission, 'id'>), id: d.id }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        setDriverSubmissions(items);
        saveLocalDriverSubmissions(uid, items);
      },
      (err) => {
        console.warn('Driver submissions listener deferred:', err);
      }
    );

    const portalsQuery = query(
      collection(db, 'driverPortals'),
      where('ownerId', '==', uid),
      limit(5)
    );
    const unsubPortal = onSnapshot(
      portalsQuery,
      (snap) => {
        if (snap.empty) {
          setPortalConfig(null);
          saveLocalPortal(uid, null);
          return;
        }
        const docs = snap.docs.map((d) => d.data() as DriverPortalConfig);
        docs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        setPortalConfig(docs[0]);
        saveLocalPortal(uid, docs[0]);
      },
      (err) => {
        console.warn('Driver portal listener deferred:', err);
      }
    );

    return () => {
      unsubSubs();
      unsubPortal();
    };
  }, [authReady, session]);

  const ensureDriverPortal = useCallback(async () => {
    if (!session) return null;
    if (portalConfig) return portalConfig;
    const now = Date.now();
    const cfg: DriverPortalConfig = {
      portalCode: generatePortalCode('ZN'),
      ownerId: session.uid,
      companyName: (branding.appName || 'Zain Al Nojoom').slice(0, 120),
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    setPortalConfig(cfg);
    saveLocalPortal(session.uid, cfg);
    if (session.mode === 'cloud') {
      try {
        await setDoc(doc(db, 'driverPortals', cfg.portalCode), cfg);
        showToast(`Driver Mobile App enabled! Code: ${cfg.portalCode}`);
      } catch (err) {
        console.warn('Could not save driver portal:', err);
        showToast('Could not activate Driver Mobile App online. Please try again.', 'bad');
        return null;
      }
    } else {
      showToast(`Driver Mobile App ready on this device. Code: ${cfg.portalCode}`);
    }
    return cfg;
  }, [branding.appName, portalConfig, session, showToast]);

  const rotateDriverPortal = useCallback(async () => {
    if (!session) return null;
    const oldCode = portalConfig?.portalCode;
    const now = Date.now();
    const nextCfg: DriverPortalConfig = {
      portalCode: generatePortalCode('ZN'),
      ownerId: session.uid,
      companyName: (branding.appName || 'Zain Al Nojoom').slice(0, 120),
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    setPortalConfig(nextCfg);
    saveLocalPortal(session.uid, nextCfg);
    if (session.mode === 'cloud') {
      try {
        await setDoc(doc(db, 'driverPortals', nextCfg.portalCode), nextCfg);
        if (oldCode && oldCode !== nextCfg.portalCode) {
          await deleteDoc(doc(db, 'driverPortals', oldCode));
        }
        showToast(`Generated new driver code: ${nextCfg.portalCode}`);
      } catch (err) {
        console.warn('Could not rotate driver portal:', err);
        showToast('Could not generate new driver code right now.', 'bad');
        return null;
      }
    } else {
      showToast(`Generated new driver code: ${nextCfg.portalCode}`);
    }
    return nextCfg;
  }, [branding.appName, portalConfig?.portalCode, session, showToast]);

  const toggleDriverPortalActive = useCallback(
    async (active: boolean) => {
      if (!session || !portalConfig) return;
      const now = Date.now();
      const nextCfg: DriverPortalConfig = { ...portalConfig, active, updatedAt: now };
      setPortalConfig(nextCfg);
      saveLocalPortal(session.uid, nextCfg);
      if (session.mode === 'cloud') {
        try {
          const cloudPayload: Record<string, unknown> = {
            portalCode: nextCfg.portalCode,
            ownerId: nextCfg.ownerId,
            companyName: nextCfg.companyName,
            active: nextCfg.active,
            createdAt: nextCfg.createdAt,
            updatedAt: nextCfg.updatedAt,
          };
          if (nextCfg.driverLoginId) cloudPayload.driverLoginId = nextCfg.driverLoginId.slice(0, 60);
          if (nextCfg.driverAuthUid) cloudPayload.driverAuthUid = nextCfg.driverAuthUid.slice(0, 128);
          await setDoc(doc(db, 'driverPortals', nextCfg.portalCode), cloudPayload);
          showToast(active ? 'Driver upload portal resumed.' : 'Driver upload portal paused.');
        } catch (err) {
          console.warn('Could not toggle driver portal:', err);
          showToast('Could not update driver portal status.', 'bad');
        }
      } else {
        showToast(active ? 'Driver upload portal resumed.' : 'Driver upload portal paused.');
      }
    },
    [portalConfig, session, showToast]
  );

  const saveDriverCredentials = useCallback(
    async (input: { loginId: string; password: string; currentPassword?: string }) => {
      if (!session || !portalConfig) {
        return { ok: false, message: 'Enable the Driver Mobile App first.' };
      }
      const loginId = normalizeDriverLoginId(input.loginId);
      if (!loginId || loginId.length < 3) {
        return { ok: false, message: 'Driver ID must be at least 3 letters or numbers.' };
      }
      if (!input.password || input.password.length < 6) {
        return { ok: false, message: 'Driver password must be at least 6 characters.' };
      }
      const now = Date.now();

      if (session.mode === 'local') {
        const { hash, salt } = await hashPassword(input.password);
        const nextCfg: DriverPortalConfig = {
          ...portalConfig,
          driverLoginId: loginId,
          localDriverPasswordHash: hash,
          localDriverPasswordSalt: salt,
          updatedAt: now,
        };
        setPortalConfig(nextCfg);
        saveLocalPortal(session.uid, nextCfg);
        const msg = `Saved offline test Driver ID "${loginId}". Sign in online to share with driver phones.`;
        showToast(msg);
        return { ok: true, message: msg };
      }

      const authEmail = buildDriverAuthEmail(loginId, portalConfig.portalCode);
      if (!authEmail) {
        return { ok: false, message: 'Could not prepare Driver ID. Use letters and numbers only.' };
      }

      try {
        const { uid: driverAuthUid, updatedExisting } = await provisionDriverCloudAccount({
          email: authEmail,
          password: input.password,
          currentPassword: input.currentPassword,
          displayName: `${branding.appName || 'Zain'} Driver`,
        });

        const nextCfg: DriverPortalConfig = {
          ...portalConfig,
          driverLoginId: loginId,
          driverAuthUid,
          updatedAt: now,
        };
        const cloudPayload: Record<string, unknown> = {
          portalCode: nextCfg.portalCode,
          ownerId: nextCfg.ownerId,
          companyName: nextCfg.companyName,
          active: nextCfg.active,
          driverLoginId: loginId.slice(0, 60),
          driverAuthUid: driverAuthUid.slice(0, 128),
          createdAt: nextCfg.createdAt,
          updatedAt: nextCfg.updatedAt,
        };
        await setDoc(doc(db, 'driverPortals', nextCfg.portalCode), cloudPayload);
        setPortalConfig(nextCfg);
        saveLocalPortal(session.uid, nextCfg);
        const msg = updatedExisting
          ? `Driver ID "${loginId}" password updated. All drivers can log in with the new password.`
          : `Driver ID "${loginId}" created! Share the link, Driver ID, and password with all drivers.`;
        showToast(msg);
        return { ok: true, message: msg };
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Could not save driver ID & password right now.';
        showToast(message, 'bad');
        return { ok: false, message };
      }
    },
    [branding.appName, portalConfig, session, showToast]
  );

  const updateDriverSubmissionStatus = useCallback(
    async (id: string, status: DriverSubmissionStatus, filedRef?: string) => {
      if (!session) return;
      const now = Date.now();
      const target = driverSubmissions.find((s) => s.id === id);
      if (!target) return;
      const updated: DriverSubmission = {
        ...target,
        status,
        filedRef: filedRef !== undefined ? filedRef.slice(0, 200) : target.filedRef || '',
        updatedAt: now,
      };
      setDriverSubmissions((prev) => {
        const next = prev.map((x) => (x.id === id ? updated : x));
        saveLocalDriverSubmissions(session.uid, next);
        return next;
      });
      if (session.mode === 'cloud') {
        try {
          await setDoc(
            doc(db, 'users', session.uid, 'driverSubmissions', id),
            {
              status,
              filedRef: updated.filedRef || '',
              updatedAt: now,
            },
            { merge: true }
          );
        } catch (err) {
          console.warn('Could not update submission status:', err);
        }
      }
    },
    [driverSubmissions, session]
  );

  const deleteDriverSubmission = useCallback(
    async (id: string) => {
      if (!session) return;
      setDriverSubmissions((prev) => {
        const next = prev.filter((x) => x.id !== id);
        saveLocalDriverSubmissions(session.uid, next);
        return next;
      });
      if (session.mode === 'cloud') {
        try {
          await deleteDoc(doc(db, 'users', session.uid, 'driverSubmissions', id));
          showToast('Removed driver upload.');
        } catch (err) {
          console.warn('Could not delete submission:', err);
        }
      } else {
        showToast('Removed driver upload.');
      }
    },
    [session, showToast]
  );

  const pendingUploadsCount = useMemo(
    () => driverSubmissions.filter((s) => s.status === 'Pending').length,
    [driverSubmissions]
  );

  return (
    <FleetContext.Provider
      value={{
        data,
        derived,
        ready,
        isOnline,
        syncStatus,
        lastSavedAt,
        theme,
        toggleTheme,
        putRecord,
        deleteRecord,
        advanceTrip,
        addDefaultPlaces,
        importZainNov2026Records,
        removeSampleRecords,
        clearYearOrAllData,
        autoImportDisabled,
        importFleetData,
        getLocalMigrationCount,
        syncLocalToCloud,
        saveAllNow,
        isSavingAll,
        toast,
        showToast,
        dismissToast,
        driverSubmissions,
        pendingUploadsCount,
        portalConfig,
        ensureDriverPortal,
        rotateDriverPortal,
        toggleDriverPortalActive,
        saveDriverCredentials,
        updateDriverSubmissionStatus,
        deleteDriverSubmission,
      }}
    >
      {children}
    </FleetContext.Provider>
  );
};

export function useFleet() {
  const ctx = useContext(FleetContext);
  if (!ctx) throw new Error('useFleet must be used inside FleetProvider');
  return ctx;
}
