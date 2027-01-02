import { AppBranding, CollectionKey, FleetData, LocalAccount, UserProfile } from '../types';

const ACCOUNTS_KEY = 'al_nojoom_local_accounts_v1';
const SESSION_KEY = 'al_nojoom_local_session_v1';
const BRANDING_KEY = 'al_nojoom_branding_v1';
const DATA_PREFIX = 'al_nojoom_local_data_v1_';
const DRAFT_PREFIX = 'al_nojoom_draft_v1_';

const APP_BASE = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
export const DEFAULT_LOGO_URL = `${APP_BASE}assets/aistudio/Zain_background_1_White_1371b4a4.png`;

export const DEFAULT_BRANDING: AppBranding = {
  appName: 'Zain Al Nojoom',
  tagline: 'Fleet dispatch & trip register',
  logoDataUrl: DEFAULT_LOGO_URL,
  address: '',
  phone: '',
  taxId: '',
  defaultTripStatus: 'Planned',
  currency: 'SAR',
  defaultFuelRate: 0.69,
  defaultDieselPrice: 1.66,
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
  driverAppUrl: '',
  waybillStart: '',
  waybillAuto: true,
};

export function loadBranding(): AppBranding {
  try {
    const raw = localStorage.getItem(BRANDING_KEY);
    if (!raw) return { ...DEFAULT_BRANDING };
    const parsed = JSON.parse(raw) as Partial<AppBranding>;
    const fuelRate = Number(parsed.defaultFuelRate);
    const dieselPrice = Number(parsed.defaultDieselPrice);
    const rawName = typeof parsed.appName === 'string' ? parsed.appName.trim() : '';
    const appName = !rawName || rawName === 'Al Nojoom' ? DEFAULT_BRANDING.appName : rawName;
    const rawLogo = typeof parsed.logoDataUrl === 'string' ? parsed.logoDataUrl.trim() : '';
    const resolvedLogo =
      !rawLogo || rawLogo === '/assets/aistudio/Zain_background_1_White_1371b4a4.png'
        ? DEFAULT_LOGO_URL
        : rawLogo;
    const validFonts = ['default', 'inter', 'poppins', 'roboto', 'jakarta', 'cairo'] as const;
    const validScales = ['compact', 'normal', 'large'] as const;
    const validSidebarStyles = [
      'striped',
      'horizontal',
      'diagonal',
      'grid',
      'dots',
      'gradient',
      'solid',
    ] as const;
    const validSidebarNavStyles = ['pill', 'bar', 'solid'] as const;
    const validHeaderStyles = ['surface', 'sidebar', 'accent'] as const;
    const validCardStyles = ['bordered', 'elevated', 'bold', 'flat'] as const;
    const validTableDensities = ['compact', 'normal', 'spacious'] as const;
    const validSidebarWidths = ['compact', 'normal', 'wide'] as const;
    const validBgPresets = ['default', 'white', 'warm', 'cool', 'gray'] as const;
    const validCornerStyles = ['sharp', 'normal', 'rounded'] as const;
    const optHex = (v: unknown) =>
      typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v.trim()) ? v.trim().toLowerCase() : '';
    const accentColor = optHex(parsed.accentColor) || DEFAULT_BRANDING.accentColor;
    const sidebarColor = optHex(parsed.sidebarColor);
    const sidebarLineColor = optHex(parsed.sidebarLineColor);
    const customBgColor = optHex(parsed.customBgColor);
    const customSurfaceColor = optHex(parsed.customSurfaceColor);
    const customLineColor = optHex(parsed.customLineColor);
    const customInkColor = optHex(parsed.customInkColor);
    const sidebarStyle = validSidebarStyles.includes(
      parsed.sidebarStyle as typeof validSidebarStyles[number]
    )
      ? parsed.sidebarStyle
      : DEFAULT_BRANDING.sidebarStyle;
    const sidebarNavStyle = validSidebarNavStyles.includes(
      parsed.sidebarNavStyle as typeof validSidebarNavStyles[number]
    )
      ? parsed.sidebarNavStyle
      : DEFAULT_BRANDING.sidebarNavStyle;
    const headerStyle = validHeaderStyles.includes(
      parsed.headerStyle as typeof validHeaderStyles[number]
    )
      ? parsed.headerStyle
      : DEFAULT_BRANDING.headerStyle;
    const cardStyle = validCardStyles.includes(parsed.cardStyle as typeof validCardStyles[number])
      ? parsed.cardStyle
      : DEFAULT_BRANDING.cardStyle;
    const tableDensity = validTableDensities.includes(
      parsed.tableDensity as typeof validTableDensities[number]
    )
      ? parsed.tableDensity
      : DEFAULT_BRANDING.tableDensity;
    const lineOp = Number(parsed.sidebarLineOpacity);
    const sidebarLineOpacity =
      Number.isFinite(lineOp) && lineOp >= 0 && lineOp <= 30 ? lineOp : 5;
    const lineSz = Number(parsed.sidebarLineSize);
    const sidebarLineSize =
      Number.isFinite(lineSz) && lineSz >= 6 && lineSz <= 32 ? lineSz : 12;
    const sidebarShowCounts =
      typeof parsed.sidebarShowCounts === 'boolean' ? parsed.sidebarShowCounts : true;
    const sidebarWidth = validSidebarWidths.includes(
      parsed.sidebarWidth as typeof validSidebarWidths[number]
    )
      ? parsed.sidebarWidth
      : DEFAULT_BRANDING.sidebarWidth;
    const bgPreset = validBgPresets.includes(parsed.bgPreset as typeof validBgPresets[number])
      ? parsed.bgPreset
      : DEFAULT_BRANDING.bgPreset;
    const cornerStyle = validCornerStyles.includes(
      parsed.cornerStyle as typeof validCornerStyles[number]
    )
      ? parsed.cornerStyle
      : DEFAULT_BRANDING.cornerStyle;
    const fontFamily = validFonts.includes(parsed.fontFamily as typeof validFonts[number])
      ? parsed.fontFamily
      : DEFAULT_BRANDING.fontFamily;
    const fontSize = validScales.includes(parsed.fontSize as typeof validScales[number])
      ? parsed.fontSize
      : DEFAULT_BRANDING.fontSize;
    return {
      appName,
      tagline: typeof parsed.tagline === 'string' ? parsed.tagline : DEFAULT_BRANDING.tagline,
      logoDataUrl: resolvedLogo,
      address: typeof parsed.address === 'string' ? parsed.address : '',
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      taxId: typeof parsed.taxId === 'string' ? parsed.taxId : '',
      defaultTripStatus: parsed.defaultTripStatus === 'Loaded' ? 'Loaded' : 'Planned',
      currency: typeof parsed.currency === 'string' && parsed.currency.trim() ? parsed.currency.trim().toUpperCase().slice(0, 8) : DEFAULT_BRANDING.currency,
      defaultFuelRate: Number.isFinite(fuelRate) && fuelRate > 0 ? fuelRate : DEFAULT_BRANDING.defaultFuelRate,
      defaultDieselPrice: Number.isFinite(dieselPrice) && dieselPrice >= 0 ? dieselPrice : DEFAULT_BRANDING.defaultDieselPrice,
      accentColor,
      sidebarColor,
      sidebarStyle,
      sidebarLineOpacity,
      sidebarLineSize,
      sidebarLineColor,
      sidebarNavStyle,
      sidebarShowCounts,
      sidebarWidth,
      headerStyle,
      cardStyle,
      tableDensity,
      bgPreset,
      customBgColor,
      customSurfaceColor,
      customLineColor,
      customInkColor,
      cornerStyle,
      fontFamily,
      fontSize,
      driverAppUrl: typeof parsed.driverAppUrl === 'string' ? parsed.driverAppUrl.trim() : '',
      waybillStart: typeof parsed.waybillStart === 'string' ? parsed.waybillStart.trim() : '',
      waybillAuto: typeof parsed.waybillAuto === 'boolean' ? parsed.waybillAuto : true,
    };
  } catch {
    return { ...DEFAULT_BRANDING };
  }
}

export function saveBranding(branding: AppBranding) {
  try {
    localStorage.setItem(BRANDING_KEY, JSON.stringify(branding));
  } catch {
    // Ignore storage quota errors
  }
}

export const EMPTY_FLEET: FleetData = {
  trucks: [],
  drivers: [],
  containers: [],
  places: [],
  trips: [],
  ledger: [],
  documents: [],
};

// Web Crypto SHA-256 salted password hash (never stores plaintext passwords)
export async function hashPassword(password: string, salt?: string): Promise<{ hash: string; salt: string }> {
  const usedSalt = salt || Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const enc = new TextEncoder();
  const data = enc.encode(`${usedSalt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return { hash, salt: usedSalt };
}

export function getLocalAccounts(): LocalAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    return raw ? (JSON.parse(raw) as LocalAccount[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalAccounts(accounts: LocalAccount[]) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export async function registerLocalAccount(input: {
  fullName: string;
  email: string;
  password: string;
  phone: string;
  company: string;
  branch: string;
  role: UserProfile['role'];
}): Promise<LocalAccount> {
  const email = input.email.trim().toLowerCase();
  const accounts = getLocalAccounts();
  if (accounts.some((a) => a.email === email)) {
    throw new Error('An offline account with this email already exists on this device.');
  }
  const id = `loc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const { hash, salt } = await hashPassword(input.password);
  const account: LocalAccount = {
    id,
    email,
    passwordHash: hash,
    salt,
    profile: {
      ownerId: id,
      fullName: input.fullName.trim(),
      email,
      phone: input.phone.trim(),
      company: input.company.trim() || 'Zain Al Nojoom Transport',
      branch: input.branch.trim(),
      role: input.role,
      autoSave: true,
    },
    createdAt: Date.now(),
  };
  accounts.push(account);
  saveLocalAccounts(accounts);
  setActiveLocalSessionId(id);
  return account;
}

export async function loginLocalAccount(identifier: string, password: string): Promise<LocalAccount> {
  const clean = identifier.trim().toLowerCase();
  const accounts = getLocalAccounts();
  const account = accounts.find(
    (a) => a.email === clean || (a.username && a.username.toLowerCase() === clean)
  );
  if (!account) {
    throw new Error('No offline account found with that email or login ID on this device.');
  }
  const { hash } = await hashPassword(password, account.salt);
  if (hash !== account.passwordHash) {
    throw new Error('Incorrect password. Please try again.');
  }
  setActiveLocalSessionId(account.id);
  return account;
}

export async function changeLocalPassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  if (newPassword.length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  const accounts = getLocalAccounts();
  const idx = accounts.findIndex((a) => a.id === userId);
  if (idx < 0) {
    throw new Error('Offline account not found on this device.');
  }
  const acc = accounts[idx];
  const { hash: checkHash } = await hashPassword(currentPassword, acc.salt);
  if (checkHash !== acc.passwordHash) {
    throw new Error('Current password is incorrect.');
  }
  const { hash, salt } = await hashPassword(newPassword);
  accounts[idx] = { ...acc, passwordHash: hash, salt };
  saveLocalAccounts(accounts);
}

export function changeLocalCredentials(
  userId: string,
  input: { email: string; username?: string }
): LocalAccount {
  const cleanEmail = input.email.trim().toLowerCase();
  const cleanUsername = (input.username || '').trim();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (cleanUsername && /\s/.test(cleanUsername)) {
    throw new Error('Login ID / username cannot contain spaces.');
  }
  const accounts = getLocalAccounts();
  const idx = accounts.findIndex((a) => a.id === userId);
  if (idx < 0) {
    throw new Error('Offline account not found on this device.');
  }
  if (accounts.some((a) => a.id !== userId && a.email === cleanEmail)) {
    throw new Error('Another offline account already uses that email address.');
  }
  if (
    cleanUsername &&
    accounts.some(
      (a) => a.id !== userId && a.username && a.username.toLowerCase() === cleanUsername.toLowerCase()
    )
  ) {
    throw new Error('Another offline account already uses that Login ID.');
  }
  const updated: LocalAccount = {
    ...accounts[idx],
    email: cleanEmail,
    username: cleanUsername || undefined,
    profile: {
      ...accounts[idx].profile,
      email: cleanEmail,
      username: cleanUsername || undefined,
    },
  };
  accounts[idx] = updated;
  saveLocalAccounts(accounts);
  return updated;
}

export function updateLocalProfile(userId: string, profile: UserProfile) {
  const accounts = getLocalAccounts();
  const idx = accounts.findIndex((a) => a.id === userId);
  if (idx >= 0) {
    accounts[idx] = { ...accounts[idx], profile };
    saveLocalAccounts(accounts);
  }
}

export function getActiveLocalSessionId(): string | null {
  try {
    // Clear legacy persistent session key so old sessions don't stay signed in after window close
    localStorage.removeItem(SESSION_KEY);
    return sessionStorage.getItem(SESSION_KEY);
  } catch {
    return null;
  }
}

export function setActiveLocalSessionId(id: string | null) {
  try {
    localStorage.removeItem(SESSION_KEY);
    if (id) sessionStorage.setItem(SESSION_KEY, id);
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage quota issues gracefully
  }
}

/**
 * Mirrors a verified Firebase Cloud account onto this device using a salted
 * SHA-256 password hash (never plaintext) so the exact same ID & password
 * can unlock cached data when this device has no internet connection.
 */
export async function upsertOfflineMirrorForCloudAccount(input: {
  uid: string;
  email: string;
  password: string;
  profile: UserProfile;
}): Promise<void> {
  const email = input.email.trim().toLowerCase();
  const { hash, salt } = await hashPassword(input.password);
  const accounts = getLocalAccounts();
  const existingIdx = accounts.findIndex((a) => a.id === input.uid);
  const mirrored: LocalAccount = {
    id: input.uid,
    email,
    username: existingIdx >= 0 ? accounts[existingIdx].username : undefined,
    passwordHash: hash,
    salt,
    profile: { ...input.profile, ownerId: input.uid, email },
    createdAt: existingIdx >= 0 ? accounts[existingIdx].createdAt : Date.now(),
  };
  if (existingIdx >= 0) accounts[existingIdx] = mirrored;
  else {
    // Remove any duplicate mirror entry with the same email for another cloud UID
    const filtered = accounts.filter((a) => !(a.email === email && !a.id.startsWith('loc_')));
    filtered.push(mirrored);
    saveLocalAccounts(filtered);
    return;
  }
  saveLocalAccounts(accounts);
}

export async function updateOfflineMirrorPassword(uid: string, newPassword: string): Promise<void> {
  const accounts = getLocalAccounts();
  const idx = accounts.findIndex((a) => a.id === uid);
  if (idx < 0) return;
  const { hash, salt } = await hashPassword(newPassword);
  accounts[idx] = { ...accounts[idx], passwordHash: hash, salt };
  saveLocalAccounts(accounts);
}

export function updateOfflineMirrorEmail(uid: string, newEmail: string): void {
  const cleanEmail = newEmail.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) return;
  const accounts = getLocalAccounts();
  const idx = accounts.findIndex((a) => a.id === uid);
  if (idx < 0) return;
  accounts[idx] = {
    ...accounts[idx],
    email: cleanEmail,
    profile: { ...accounts[idx].profile, email: cleanEmail },
  };
  saveLocalAccounts(accounts);
}

export interface OfflineSyncOp {
  col: CollectionKey;
  id: string;
  op: 'put' | 'delete';
  ts: number;
}

const SYNC_QUEUE_PREFIX = 'al_nojoom_sync_queue_v1_';

export function readOfflineSyncQueue(uid: string): OfflineSyncOp[] {
  try {
    const raw = localStorage.getItem(`${SYNC_QUEUE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineSyncOp[]) : [];
  } catch {
    return [];
  }
}

export function queueOfflineSyncOp(uid: string, col: CollectionKey, id: string, op: 'put' | 'delete') {
  try {
    const list = readOfflineSyncQueue(uid).filter((item) => !(item.col === col && item.id === id));
    list.push({ col, id, op, ts: Date.now() });
    localStorage.setItem(`${SYNC_QUEUE_PREFIX}${uid}`, JSON.stringify(list));
  } catch {
    // ignore quota errors
  }
}

export function clearOfflineSyncQueue(uid: string) {
  try {
    localStorage.removeItem(`${SYNC_QUEUE_PREFIX}${uid}`);
  } catch {
    // ignore
  }
}

const IDB_NAME = 'al_nojoom_offline_db';
const IDB_STORE = 'fleet_records';
const IDB_DOC_STORE = 'doc_blobs';

function openIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(IDB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
        if (!db.objectStoreNames.contains(IDB_DOC_STORE)) {
          db.createObjectStore(IDB_DOC_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDocBlobToIDB(docKey: string, dataUrl: string): Promise<void> {
  const db = await openIDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_DOC_STORE, 'readwrite');
    tx.objectStore(IDB_DOC_STORE).put(dataUrl, docKey);
  } catch {
    // ignore
  } finally {
    db.close();
  }
}

export async function loadDocBlobFromIDB(docKey: string): Promise<string | null> {
  const db = await openIDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_DOC_STORE, 'readonly');
      const req = tx.objectStore(IDB_DOC_STORE).get(docKey);
      req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    } finally {
      db.close();
    }
  });
}

export async function deleteDocBlobFromIDB(docKey: string): Promise<void> {
  const db = await openIDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_DOC_STORE, 'readwrite');
    tx.objectStore(IDB_DOC_STORE).delete(docKey);
  } catch {
    // ignore
  } finally {
    db.close();
  }
}

async function mirrorFleetToIDB(userId: string, data: FleetData) {
  const db = await openIDB();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(data, userId);
  } catch {
    // Ignore IDB quota/privacy errors
  } finally {
    db.close();
  }
}

export async function loadFleetFromIDB(userId: string): Promise<FleetData | null> {
  const db = await openIDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(userId);
      req.onsuccess = () => {
        const parsed = req.result as Partial<FleetData> | undefined;
        if (!parsed) return resolve(null);
        resolve({
          trucks: Array.isArray(parsed.trucks) ? parsed.trucks : [],
          drivers: Array.isArray(parsed.drivers) ? parsed.drivers : [],
          containers: Array.isArray(parsed.containers) ? parsed.containers : [],
          places: Array.isArray(parsed.places) ? parsed.places : [],
          trips: Array.isArray(parsed.trips) ? parsed.trips : [],
          ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
          documents: Array.isArray(parsed.documents) ? parsed.documents : [],
        });
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    } finally {
      db.close();
    }
  });
}

export function loadLocalFleet(userId: string): FleetData {
  try {
    const raw = localStorage.getItem(`${DATA_PREFIX}${userId}`);
    if (!raw) return { ...EMPTY_FLEET };
    const parsed = JSON.parse(raw) as Partial<FleetData>;
    return {
      trucks: Array.isArray(parsed.trucks) ? parsed.trucks : [],
      drivers: Array.isArray(parsed.drivers) ? parsed.drivers : [],
      containers: Array.isArray(parsed.containers) ? parsed.containers : [],
      places: Array.isArray(parsed.places) ? parsed.places : [],
      trips: Array.isArray(parsed.trips) ? parsed.trips : [],
      ledger: Array.isArray(parsed.ledger) ? parsed.ledger : [],
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
    };
  } catch {
    return { ...EMPTY_FLEET };
  }
}

export function saveLocalFleet(userId: string, data: FleetData) {
  try {
    localStorage.setItem(`${DATA_PREFIX}${userId}`, JSON.stringify(data));
  } catch {
    // If localStorage hits quota on very large datasets, IndexedDB still persists everything
  }
  void mirrorFleetToIDB(userId, data);
}

export function loadAllLocalFleetRecords(): { count: number; data: FleetData } {
  const combined: FleetData = {
    trucks: [],
    drivers: [],
    containers: [],
    places: [],
    trips: [],
    ledger: [],
    documents: [],
  };
  const accounts = getLocalAccounts();
  const seen: Record<CollectionKey, Set<string>> = {
    trucks: new Set(),
    drivers: new Set(),
    containers: new Set(),
    places: new Set(),
    trips: new Set(),
    ledger: new Set(),
    documents: new Set(),
  };
  for (const acc of accounts) {
    const f = loadLocalFleet(acc.id);
    (['trucks', 'drivers', 'containers', 'places', 'trips', 'ledger', 'documents'] as CollectionKey[]).forEach((col) => {
      for (const item of f[col]) {
        if (!seen[col].has(item.id)) {
          seen[col].add(item.id);
          (combined[col] as unknown[]).push(item);
        }
      }
    });
  }
  const count =
    combined.trucks.length +
    combined.drivers.length +
    combined.containers.length +
    combined.places.length +
    combined.trips.length +
    combined.ledger.length +
    combined.documents.length;
  return { count, data: combined };
}

export function saveDraft(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(`${DRAFT_PREFIX}${key}`);
    else localStorage.setItem(`${DRAFT_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // ignore
  }
}

export function loadDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`${DRAFT_PREFIX}${key}`);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function clearDraft(key: string) {
  try {
    localStorage.removeItem(`${DRAFT_PREFIX}${key}`);
  } catch {
    // ignore
  }
}

export function exportJsonBackup(data: FleetData, company: string) {
  const payload = {
    app: 'Zain Al Nojoom Fleet Register',
    version: 2,
    exportedAt: new Date().toISOString(),
    company,
    data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `zain-al-nojoom-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
