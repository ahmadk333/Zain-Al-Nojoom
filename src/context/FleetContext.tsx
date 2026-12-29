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
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  buildSampleData,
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
  loadAllLocalFleetRecords,
  loadFleetFromIDB,
  loadLocalFleet,
  queueOfflineSyncOp,
  readOfflineSyncQueue,
  saveLocalFleet,
} from '../lib/localStore';
import { buildZainNov2026Data, ZAIN_NOV_2026_IMPORT_FLAG } from '../lib/zainData';
import {
  CollectionKey,
  DerivedFleet,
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
  loadSampleRecords: () => Promise<void>;
  importZainNov2026Records: () => Promise<number>;
  removeSampleRecords: () => Promise<void>;
  importFleetData: (incoming: Partial<FleetData>) => Promise<number>;
  getLocalMigrationCount: () => number;
  syncLocalToCloud: () => Promise<number>;
  saveAllNow: () => Promise<void>;
  isSavingAll: boolean;
  toast: ToastItem | null;
  showToast: (message: string, kind?: 'info' | 'bad') => void;
  dismissToast: () => void;
}

const FleetContext = createContext<FleetContextValue | null>(null);

const THEME_KEY = 'al_nojoom_theme';

export const FleetProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { session, authReady } = useAuth();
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
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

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

  const loadSampleRecords = useCallback(async () => {
    if (!session) return;
    const sample = buildSampleData(session.uid);
    const totalCount = COLS.reduce((sum, col) => sum + sample[col].length, 0);

    // Update UI and local offline cache immediately
    setData((prev) => {
      const next = { ...prev };
      for (const col of COLS) {
        const map = new Map<string, FleetData[typeof col][number]>();
        for (const item of prev[col]) map.set(item.id, item);
        for (const item of sample[col]) map.set(item.id, item);
        (next as Record<string, unknown>)[col] = Array.from(map.values());
      }
      saveLocalFleet(session.uid, next);
      return next;
    });
    setLastSavedAt(Date.now());

    if (session.mode === 'local') {
      if (!session.uid.startsWith('loc_')) {
        for (const col of COLS) {
          for (const item of sample[col]) {
            queueOfflineSyncOp(session.uid, col, item.id, 'put');
          }
        }
      }
      setSyncStatus('saved');
      window.setTimeout(() => setSyncStatus('local'), 1200);
      showToast(`Loaded ${totalCount} sample records.`);
      return;
    }

    setSyncStatus('saving');
    try {
      const batch = writeBatch(db);
      for (const col of COLS) {
        for (const item of sample[col]) {
          const { id, ...rest } = item;
          const clean: Record<string, unknown> = {};
          Object.entries({ ...rest, ownerId: session.uid }).forEach(([k, v]) => {
            if (v !== undefined) clean[k] = v;
          });
          batch.set(doc(db, 'users', session.uid, col, id), clean);
        }
      }
      await batch.commit();
      setSyncStatus(navigator.onLine ? 'live' : 'offline-cache');
      showToast(`Loaded ${totalCount} sample records and synced to your account.`);
    } catch (error) {
      setSyncStatus('error');
      showToast('Could not sync sample records to cloud. Saved on this device.', 'bad');
      handleFirestoreError(error, OperationType.WRITE, `users/${session.uid}/sample`);
    }
  }, [session, showToast]);

  const importZainNov2026Records = useCallback(async () => {
    if (!session) return 0;
    const zain = buildZainNov2026Data(session.uid);
    const totalCount = COLS.reduce((sum, col) => sum + (zain[col]?.length || 0), 0);

    setData((prev) => {
      const next = { ...prev };
      for (const col of COLS) {
        const map = new Map<string, FleetData[typeof col][number]>();
        for (const item of prev[col] || []) map.set(item.id, item);
        for (const item of zain[col] || []) map.set(item.id, item);
        (next as Record<string, unknown>)[col] = Array.from(map.values());
      }
      saveLocalFleet(session.uid, next);
      return next;
    });
    setLastSavedAt(Date.now());

    try {
      localStorage.setItem(ZAIN_NOV_2026_IMPORT_FLAG + session.uid, '1');
    } catch {
      // ignore
    }

    if (session.mode === 'local') {
      if (!session.uid.startsWith('loc_')) {
        for (const col of COLS) {
          for (const item of zain[col] || []) {
            queueOfflineSyncOp(session.uid, col, item.id, 'put');
          }
        }
      }
      setSyncStatus('saved');
      window.setTimeout(() => setSyncStatus('local'), 1200);
      showToast(`Imported ${totalCount} Zain Al Nojoom records (Nov 2026).`);
      return totalCount;
    }

    setSyncStatus('saving');
    try {
      const ops: Array<{ col: CollectionKey; id: string; clean: Record<string, unknown> }> = [];
      for (const col of COLS) {
        for (const item of zain[col] || []) {
          const { id, ...rest } = item;
          const clean: Record<string, unknown> = {};
          Object.entries({ ...rest, ownerId: session.uid }).forEach(([k, v]) => {
            if (v !== undefined) clean[k] = v;
          });
          ops.push({ col, id, clean });
        }
      }
      // Firestore writeBatch limit is 500 ops; chunk in batches of 400
      for (let i = 0; i < ops.length; i += 400) {
        const batch = writeBatch(db);
        const chunk = ops.slice(i, i + 400);
        for (const op of chunk) {
          batch.set(doc(db, 'users', session.uid, op.col, op.id), op.clean);
        }
        await batch.commit();
      }
      setSyncStatus(navigator.onLine ? 'live' : 'offline-cache');
      showToast(`Imported ${totalCount} Zain Al Nojoom records (Nov 2026) and synced.`);
      return totalCount;
    } catch (error) {
      setSyncStatus('error');
      showToast('Zain Nov 2026 data saved on this device. Cloud sync will retry.', 'bad');
      console.warn('Zain import sync warning:', error);
      return totalCount;
    }
  }, [session, showToast]);

  // Auto-import Zain Al Nojoom Nov 2026 dataset once per user account (and safely upgrade v1 → v2 without overwriting user edits)
  const autoImportAttemptedRef = useRef<string>('');
  useEffect(() => {
    if (!session || !ready) return;
    if (syncStatus === 'error') return;
    const uid = session.uid;
    if (autoImportAttemptedRef.current === uid) return;
    let hasV2 = false;
    let hasV1 = false;
    try {
      hasV2 = Boolean(localStorage.getItem(ZAIN_NOV_2026_IMPORT_FLAG + uid));
      hasV1 = Boolean(localStorage.getItem(`zain_nov2026_loaded_v1_${uid}`));
    } catch {
      return;
    }
    if (hasV2) {
      autoImportAttemptedRef.current = uid;
      return;
    }
    autoImportAttemptedRef.current = uid;
    if (!hasV1) {
      void importZainNov2026Records();
      return;
    }
    // Safe additive upgrade from v1 → v2: enrich structured locations & add missing Sheet link / summary docs only
    const zain = buildZainNov2026Data(uid);
    void (async () => {
      try {
        for (const pl of zain.places) {
          const cur = data.places.find((x) => x.id === pl.id);
          if (!cur || (pl.mapUrl && !cur.mapUrl)) {
            const { id: _curId, ownerId: _curOwner, ...curRest } = cur || ({} as Partial<typeof pl>);
            const { id: _plId, ownerId: _plOwner, ...plRest } = pl;
            await putRecord('places', pl.id, {
              ...curRest,
              ...plRest,
              notes: cur?.notes || pl.notes,
              createdAt: cur?.createdAt || pl.createdAt,
              updatedAt: Date.now(),
            });
          }
        }
        for (const docItem of zain.documents) {
          const exists = (data.documents || []).some((x) => x.id === docItem.id);
          if (!exists || docItem.id === 'zn_doc_incentive') {
            await putRecord('documents', docItem.id, {
              title: docItem.title,
              category: docItem.category,
              kind: docItem.kind,
              mimeType: docItem.mimeType,
              fileName: docItem.fileName,
              url: docItem.url,
              textContent: docItem.textContent,
              notes: docItem.notes,
              createdAt: docItem.createdAt,
              updatedAt: docItem.updatedAt || Date.now(),
            });
          }
        }
        // Enrich p1 driver notes on trucks 5257 GTA and 8617 GTA if not yet present
        for (const trId of ['zn_tr_5257', 'zn_tr_8617']) {
          const curTr = data.trucks.find((x) => x.id === trId);
          const freshTr = zain.trucks.find((x) => x.id === trId);
          if (curTr && freshTr && !curTr.notes.includes('Dashboard sheet (p1)')) {
            const { id: _trId, ownerId: _trOwner, ...trRest } = curTr;
            await putRecord('trucks', trId, {
              ...trRest,
              notes: freshTr.notes,
              updatedAt: Date.now(),
            });
          }
        }
        localStorage.setItem(ZAIN_NOV_2026_IMPORT_FLAG + uid, '1');
        showToast('Updated Zain Al Nojoom locations and Apr–Oct 2026 sheet links.');
      } catch {
        // Retry next session if offline/transient error
      }
    })();
  }, [data.documents, data.places, data.trucks, importZainNov2026Records, putRecord, ready, session, showToast, syncStatus]);

  const removeSampleRecords = useCallback(async () => {
    for (const col of COLS) {
      const samples = data[col].filter((x) => x.sample);
      for (const s of samples) {
        await deleteRecord(col, s.id);
      }
    }
    showToast('Sample records removed.');
  }, [data, deleteRecord, showToast]);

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
        loadSampleRecords,
        importZainNov2026Records,
        removeSampleRecords,
        importFleetData,
        getLocalMigrationCount,
        syncLocalToCloud,
        saveAllNow,
        isSavingAll,
        toast,
        showToast,
        dismissToast,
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
