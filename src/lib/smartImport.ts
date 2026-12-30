import * as XLSX from 'xlsx';
import mammoth from 'mammoth';
import { normCont, round2 } from './fleet';
import {
  CompanyDocument,
  Container,
  Driver,
  FleetData,
  LedgerEntry,
  Place,
  Trip,
  TripStatus,
  Truck,
} from '../types';

export interface ExtractedTruck {
  plate: string;
  type?: string;
  make?: string;
  year?: string;
  trailer?: string;
  status?: Truck['status'];
  istimara?: string;
  fahas?: string;
  notes?: string;
}

export interface ExtractedDriver {
  name: string;
  iqama?: string;
  nationality?: string;
  phone?: string;
  licenseNo?: string;
  licenseExpiry?: string;
  iqamaExpiry?: string;
  status?: Driver['status'];
  notes?: string;
}

export interface ExtractedContainer {
  number: string;
  size?: string;
  type?: string;
  line?: string;
  notes?: string;
}

export interface ExtractedPlace {
  name: string;
  region?: string;
  type?: string;
  customerName?: string;
  contactPerson?: string;
  phone?: string;
  address?: string;
  mapUrl?: string;
  sharedBy?: string;
  notes?: string;
}

export interface ExtractedTrip {
  tripNo?: string;
  date?: string;
  status?: TripStatus;
  tripType?: 'One-way' | 'Round trip';
  truckPlate?: string;
  driverName?: string;
  containerNo?: string;
  customer?: string;
  cargo?: string;
  reference?: string;
  fromName?: string;
  via?: string;
  toName: string;
  distanceKm?: number;
  dieselCost?: number;
  driverAllowance?: number;
  maintenanceCost?: number;
  repairCost?: number;
  otherExpense?: number;
  tripBudget?: number;
  saleAmount?: number;
  jobNo?: string;
  kmOilChange?: string;
  secondaryEnabled?: boolean;
  secondaryContainerNo?: string;
  secondaryCustomer?: string;
  secondaryCargo?: string;
  secondaryReference?: string;
  secondaryFrom?: string;
  secondaryTo?: string;
  secondarySaleAmount?: number;
  secondaryNotes?: string;
  notes?: string;
}

export interface ExtractedLedger {
  type: 'income' | 'expense';
  date?: string;
  category?: string;
  title: string;
  party?: string;
  reference?: string;
  paymentMethod?: string;
  amount: number;
  truckPlate?: string;
  notes?: string;
}

export interface ExtractedDocument {
  title: string;
  category?: string;
  kind: 'text' | 'link';
  url?: string;
  textContent?: string;
  notes?: string;
}

export interface ExtractedImportResult {
  fileName: string;
  source: 'ai-server' | 'offline-excel' | 'offline-word';
  summary: string;
  trucks: ExtractedTruck[];
  drivers: ExtractedDriver[];
  containers: ExtractedContainer[];
  places: ExtractedPlace[];
  trips: ExtractedTrip[];
  ledger: ExtractedLedger[];
  documents: ExtractedDocument[];
}

export type ImportCategoryKey =
  | 'trucks'
  | 'drivers'
  | 'containers'
  | 'places'
  | 'trips'
  | 'ledger'
  | 'documents';

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function normKey(s: string): string {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '');
}

function parseNum(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.max(0, v);
  const cleaned = String(v ?? '').replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseDateIso(v: unknown): string {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  const s = String(v ?? '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return new Date().toISOString().slice(0, 10);
}

function isoToTs(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return Date.now();
  return new Date(y, m - 1, d, 9, 0, 0).getTime();
}

function safeSlug(input: string, fallback = 'item'): string {
  const slug = String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return slug || fallback;
}

function findHeaderCol(headers: string[], aliases: string[]): number {
  const normHeaders = headers.map((h) => normKey(h));
  for (const alias of aliases) {
    const a = normKey(alias);
    const idx = normHeaders.findIndex((h) => h === a || (a.length >= 3 && h.includes(a)));
    if (idx >= 0) return idx;
  }
  return -1;
}

/**
 * Offline fallback parser for Excel/CSV spreadsheets (works without a server, e.g., inside the desktop .exe).
 */
async function parseExcelOffline(file: File): Promise<ExtractedImportResult> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const result: ExtractedImportResult = {
    fileName: file.name,
    source: 'offline-excel',
    summary: `Parsed ${wb.SheetNames.length} sheet(s) offline from ${file.name}.`,
    trucks: [],
    drivers: [],
    containers: [],
    places: [],
    trips: [],
    ledger: [],
    documents: [],
  };

  for (const sheetName of wb.SheetNames) {
    const ws = wb.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json<Array<unknown>>(ws, { header: 1, raw: false, defval: '' });
    if (matrix.length < 2) continue;

    // Find header row in first 6 non-empty rows
    let headerIdx = -1;
    let headers: string[] = [];
    for (let i = 0; i < Math.min(8, matrix.length); i++) {
      const row = (matrix[i] || []).map((c) => String(c ?? '').trim());
      const nonEmpty = row.filter(Boolean).length;
      if (nonEmpty >= 3) {
        headerIdx = i;
        headers = row;
        break;
      }
    }
    if (headerIdx < 0) continue;

    const cPlate = findHeaderCol(headers, ['plate#', 'plate', 'رقم اللوحة', 'truck', 'vehicle']);
    const cDriver = findHeaderCol(headers, ['driver name', 'driver', 'اسم السائق', 'employee', 'column3']);
    const cCont = findHeaderCol(headers, ['container#', 'container', 'حاوية']);
    const cTo = findHeaderCol(headers, ['to', 'destination', 'الوجهة']);
    const cFrom = findHeaderCol(headers, ['from', 'origin', 'من']);
    const cVia = findHeaderCol(headers, ['via']);
    const cClient = findHeaderCol(headers, ['client name', 'client', 'customer']);
    const cDate = findHeaderCol(headers, ['pup date', 'date', 'التاريخ']);
    const cSale = findHeaderCol(headers, ['مشوار', 'sale', 'freight', 'revenue']);
    const cDiesel = findHeaderCol(headers, ['diesel', 'ديزل']);
    const cComm = findHeaderCol(headers, ['commission', 'عمولة', 'allowance']);
    const cExp = findHeaderCol(headers, ['المصاريف', 'expense', 'budget']);
    const cMaint = findHeaderCol(headers, ['maintanance', 'maintenance', 'صيانة']);
    const cKm = findHeaderCol(headers, ['total km', 'distance', 'km']);
    const cRef = findHeaderCol(headers, ['dn/inv', 'ref number', 'reference', 'dn']);
    const cInv = findHeaderCol(headers, ['invoice', 'job']);
    const cDetails = findHeaderCol(headers, ['details', 'notes']);
    const cOil = findHeaderCol(headers, ['kilomtro', 'oil change', 'odometer']);

    const cIqama = findHeaderCol(headers, ['iqama', 'الاقامة', 'id no']);
    const cMob = findHeaderCol(headers, ['mob', 'phone', 'mobile']);
    const cVin = findHeaderCol(headers, ['vehicle no', 'رقم الهيكل', 'vin', 'chassis']);
    const cMake = findHeaderCol(headers, ['vehicle', 'الطراز', 'make']);
    const cYear = findHeaderCol(headers, ['model', 'year', 'سنة الصنع']);
    const cFahas = findHeaderCol(headers, ['fahas']);
    const cBed = findHeaderCol(headers, ['bed', 'مقطورة', 'trailer']);

    const cDesc = findHeaderCol(headers, ['description/purpose', 'description', 'purpose', 'title']);
    const cPay = findHeaderCol(headers, ['payment', 'amount', 'المبلغ']);
    const cParty = findHeaderCol(headers, ['driver/vehicles', 'party', 'vendor']);

    const cLink = findHeaderCol(headers, ['link', 'url', 'map']);
    const cName = findHeaderCol(headers, ['name', 'location', 'place']);
    const cFromWho = findHeaderCol(headers, ['get from', 'shared by']);

    const dataRows = matrix.slice(headerIdx + 1);

    // 1. Trip sheet detection
    if (cTo >= 0 && (cPlate >= 0 || cDriver >= 0 || cCont >= 0)) {
      for (const row of dataRows) {
        const toName = String(row[cTo] ?? '').trim();
        const plate = cPlate >= 0 ? String(row[cPlate] ?? '').trim() : '';
        const driver = cDriver >= 0 ? String(row[cDriver] ?? '').trim() : '';
        if (!toName || (!plate && !driver)) continue;
        const contRaw = cCont >= 0 ? String(row[cCont] ?? '').trim() : '';
        const secRaw = cRef >= 0 ? String(row[cRef] ?? '').trim() : '';
        const secMatch = /^([A-Z]{4}\d{7})\s+([A-Z]+)-([A-Z]+)$/i.exec(secRaw);
        const inv = cInv >= 0 ? String(row[cInv] ?? '').trim() : '';
        const det = cDetails >= 0 ? String(row[cDetails] ?? '').trim() : '';
        result.trips.push({
          date: cDate >= 0 ? parseDateIso(row[cDate]) : undefined,
          status: 'Delivered',
          tripType: 'Round trip',
          truckPlate: plate,
          driverName: driver,
          containerNo: contRaw && contRaw.toLowerCase() !== 'car carier' ? contRaw : '',
          customer: cClient >= 0 ? String(row[cClient] ?? '').trim() : '',
          cargo: contRaw.toLowerCase().includes('car') ? 'Car Carrier' : 'Container',
          reference: secRaw || inv,
          fromName: cFrom >= 0 ? String(row[cFrom] ?? '').trim() : '',
          via: cVia >= 0 ? String(row[cVia] ?? '').trim() : '',
          toName,
          distanceKm: cKm >= 0 ? parseNum(row[cKm]) : 0,
          dieselCost: cDiesel >= 0 ? parseNum(row[cDiesel]) : 0,
          driverAllowance: cComm >= 0 ? parseNum(row[cComm]) : 0,
          maintenanceCost: cMaint >= 0 ? parseNum(row[cMaint]) : 0,
          tripBudget: cExp >= 0 ? parseNum(row[cExp]) : 0,
          saleAmount: cSale >= 0 ? parseNum(row[cSale]) : 0,
          jobNo: inv,
          kmOilChange: cOil >= 0 ? String(row[cOil] ?? '').trim() : '',
          secondaryEnabled: Boolean(secMatch),
          secondaryContainerNo: secMatch ? secMatch[1].toUpperCase() : '',
          secondaryFrom: secMatch ? secMatch[2].toUpperCase() : '',
          secondaryTo: secMatch ? secMatch[3].toUpperCase() : '',
          secondaryReference: secMatch ? secRaw : '',
          notes: [inv ? `Invoice: ${inv}` : '', det].filter(Boolean).join(' · '),
        });
      }
      continue;
    }

    // 2. Drivers & vehicles sheet
    if (cPlate >= 0 && (cIqama >= 0 || cVin >= 0 || cFahas >= 0)) {
      for (const row of dataRows) {
        const plate = String(row[cPlate] ?? '').trim();
        const drv = cDriver >= 0 ? String(row[cDriver] ?? '').trim() : '';
        if (plate) {
          result.trucks.push({
            plate,
            type: cBed >= 0 ? String(row[cBed] ?? '').trim() || 'Flatbed' : 'Flatbed',
            make: cMake >= 0 ? String(row[cMake] ?? '').trim() : '',
            year: cYear >= 0 ? String(row[cYear] ?? '').trim() : '',
            trailer: cBed >= 0 ? String(row[cBed] ?? '').trim() : '',
            status: 'Active',
            fahas: cFahas >= 0 ? String(row[cFahas] ?? '').trim() : '',
            notes: [
              cVin >= 0 && row[cVin] ? `VIN: ${String(row[cVin]).trim()}` : '',
              drv ? `Driver: ${drv}` : '',
            ]
              .filter(Boolean)
              .join(' · '),
          });
        }
        if (drv) {
          result.drivers.push({
            name: drv,
            iqama: cIqama >= 0 ? String(row[cIqama] ?? '').trim() : '',
            phone: cMob >= 0 ? String(row[cMob] ?? '').trim() : '',
            status: 'Active',
            notes: plate ? `Assigned truck: ${plate}` : '',
          });
        }
      }
      continue;
    }

    // 3. Petty cash / expense ledger sheet
    if (cDesc >= 0 && cPay >= 0) {
      for (const row of dataRows) {
        const title = String(row[cDesc] ?? '').trim();
        const amount = parseNum(row[cPay]);
        if (!title || amount <= 0) continue;
        result.ledger.push({
          type: 'expense',
          date: cDate >= 0 ? parseDateIso(row[cDate]) : undefined,
          category: /diesel/i.test(title)
            ? 'Diesel / Fuel'
            : /oil|filter|greas|wash/i.test(title)
              ? 'Maintenance'
              : /food|lunch/i.test(title)
                ? 'Driver Allowance'
                : 'Repairs & Tyres',
          title,
          party: cParty >= 0 ? String(row[cParty] ?? '').trim() : '',
          paymentMethod: 'Cash',
          amount,
          notes: `Imported from ${sheetName}`,
        });
      }
      continue;
    }

    // 4. Locations / Links sheet
    if (cLink >= 0 && cName >= 0) {
      for (const row of dataRows) {
        const name = String(row[cName] ?? '').trim();
        const link = String(row[cLink] ?? '').trim();
        if (!name || !link) continue;
        if (/maps\.|goo\.gl\/maps/i.test(link)) {
          result.places.push({
            name,
            type: 'Customer site',
            mapUrl: link,
            sharedBy: cFromWho >= 0 ? String(row[cFromWho] ?? '').trim() : '',
            notes: `Imported from ${sheetName}`,
          });
        } else {
          result.documents.push({
            title: name,
            category: 'Archive',
            kind: 'link',
            url: link,
            notes: `Imported from ${sheetName}`,
          });
        }
      }
    }
  }

  const total =
    result.trucks.length +
    result.drivers.length +
    result.containers.length +
    result.places.length +
    result.trips.length +
    result.ledger.length +
    result.documents.length;

  result.summary =
    total > 0
      ? `Found ${total} structured record(s) from ${file.name} (offline Excel reader).`
      : `Could not auto-map columns from ${file.name} offline. Connect to the app server for smart AI extraction.`;

  return result;
}

async function parseWordOffline(file: File): Promise<ExtractedImportResult> {
  const buf = await file.arrayBuffer();
  const { value } = await mammoth.extractRawText({ arrayBuffer: buf });
  const text = (value || '').trim();
  const links = text.match(/https?:\/\/[^\s)]+/g) || [];
  const places: ExtractedPlace[] = [];
  const documents: ExtractedDocument[] = [];
  if (text) {
    documents.push({
      title: file.name.replace(/\.[^.]+$/, ''),
      category: 'Operations',
      kind: 'text',
      textContent: text.slice(0, 19000),
      notes: 'Extracted offline from Word document.',
    });
  }
  for (const url of Array.from(new Set(links))) {
    if (/maps\.|goo\.gl\/maps/i.test(url)) {
      places.push({ name: 'Saved Map Location', mapUrl: url, notes: `From ${file.name}` });
    }
  }
  return {
    fileName: file.name,
    source: 'offline-word',
    summary: `Extracted text${places.length ? ` and ${places.length} map link(s)` : ''} from ${file.name}.`,
    trucks: [],
    drivers: [],
    containers: [],
    places,
    trips: [],
    ledger: [],
    documents,
  };
}

/**
 * Extracts structured fleet data from Excel, Word, PDF, Image, or Text.
 * Uses the smart server endpoint (/api/import-document) when available and falls back cleanly
 * to offline Excel/Word parsing if the server is unreachable (e.g., offline desktop .exe).
 */
export async function extractDataFromFile(
  file: File,
  existing: FleetData
): Promise<ExtractedImportResult> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const dataUrl = await fileToDataUrl(file);

  // Try smart AI server extraction first (works for PDF, images, screenshots, messy Excel, Word, text)
  if (typeof navigator !== 'undefined' && navigator.onLine) {
    try {
      const resp = await fetch('/api/import-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type,
          dataBase64: dataUrl,
          existingTrucks: existing.trucks.map((t) => t.plate),
          existingDrivers: existing.drivers.map((d) => d.name),
          existingPlaces: existing.places.map((p) => p.name),
        }),
      });
      if (resp.ok) {
        const json = (await resp.json()) as Partial<ExtractedImportResult>;
        return {
          fileName: file.name,
          source: 'ai-server',
          summary: json.summary || `Extracted data from ${file.name}.`,
          trucks: Array.isArray(json.trucks) ? json.trucks : [],
          drivers: Array.isArray(json.drivers) ? json.drivers : [],
          containers: Array.isArray(json.containers) ? json.containers : [],
          places: Array.isArray(json.places) ? json.places : [],
          trips: Array.isArray(json.trips) ? json.trips : [],
          ledger: Array.isArray(json.ledger) ? json.ledger : [],
          documents: Array.isArray(json.documents) ? json.documents : [],
        };
      }
      // If server returned a meaningful error (not 404/503 missing route), surface it for PDF/image
      if (resp.status !== 404 && resp.status !== 405 && resp.status !== 503) {
        const errBody = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Failed to read ${file.name} (HTTP ${resp.status}).`);
      }
    } catch (err) {
      // Only rethrow explicit API validation errors if NOT Excel/Word
      const isNetworkOrStatic =
        err instanceof TypeError || /404|405|503|Failed to fetch/i.test(String(err));
      if (!isNetworkOrStatic && ext !== 'xlsx' && ext !== 'xls' && ext !== 'csv' && ext !== 'docx') {
        throw err;
      }
    }
  }

  // Offline fallback for Excel / CSV / Word
  if (ext === 'xlsx' || ext === 'xls' || ext === 'csv') {
    return parseExcelOffline(file);
  }
  if (ext === 'docx') {
    return parseWordOffline(file);
  }

  throw new Error(
    'Smart PDF & image reading requires an online connection to the app server. Excel (.xlsx, .xls, .csv) and Word (.docx) files work offline too.'
  );
}

/**
 * Converts selected extracted items into real FleetData records ready for importFleetData(),
 * resolving truck/driver/container/place IDs and skipping duplicates when enabled.
 */
export function buildRecordsFromExtraction(
  extracted: ExtractedImportResult,
  selected: Record<ImportCategoryKey, Set<number>>,
  existing: FleetData,
  skipDuplicates: boolean
): { payload: Partial<FleetData>; count: number } {
  const now = Date.now();
  const payload: Partial<FleetData> = {
    trucks: [],
    drivers: [],
    containers: [],
    places: [],
    trips: [],
    ledger: [],
    documents: [],
  };

  const truckIdByPlate = new Map<string, string>();
  for (const t of existing.trucks) truckIdByPlate.set(normKey(t.plate), t.id);

  const driverIdByName = new Map<string, string>();
  for (const d of existing.drivers) driverIdByName.set(normKey(d.name), d.id);

  const contIdByNo = new Map<string, string>();
  for (const c of existing.containers) contIdByNo.set(normCont(c.number), c.id);

  const placeByName = new Map<string, { id: string; name: string }>();
  for (const p of existing.places) placeByName.set(normKey(p.name), { id: p.id, name: p.name });

  // 1. Places
  extracted.places.forEach((p, idx) => {
    if (!selected.places.has(idx) || !p.name?.trim()) return;
    const key = normKey(p.name);
    if (skipDuplicates && placeByName.has(key)) return;
    const id = `imp_pl_${safeSlug(p.name)}_${idx}`;
    placeByName.set(key, { id, name: p.name.trim() });
    payload.places!.push({
      id,
      ownerId: '',
      name: p.name.trim(),
      region: p.region || '',
      type: p.type || 'Customer site',
      customerName: p.customerName || '',
      contactPerson: p.contactPerson || '',
      phone: p.phone || '',
      address: p.address || '',
      mapUrl: p.mapUrl || '',
      sharedBy: p.sharedBy || '',
      notes: p.notes || '',
      createdAt: now,
      updatedAt: now,
    } as Place);
  });

  // 2. Trucks
  extracted.trucks.forEach((t, idx) => {
    if (!selected.trucks.has(idx) || !t.plate?.trim()) return;
    const key = normKey(t.plate);
    if (skipDuplicates && truckIdByPlate.has(key)) return;
    const id = `imp_tr_${safeSlug(t.plate)}`;
    truckIdByPlate.set(key, id);
    payload.trucks!.push({
      id,
      ownerId: '',
      plate: t.plate.trim(),
      type: t.type || 'Flatbed',
      make: t.make || '',
      year: t.year || '',
      trailer: t.trailer || '',
      baseId: '',
      status: t.status || 'Active',
      istimara: t.istimara || '',
      fahas: t.fahas || '',
      notes: t.notes || '',
      createdAt: now,
      updatedAt: now,
    } as Truck);
  });

  // 3. Drivers
  extracted.drivers.forEach((d, idx) => {
    if (!selected.drivers.has(idx) || !d.name?.trim()) return;
    const key = normKey(d.name);
    if (skipDuplicates && driverIdByName.has(key)) return;
    const id = `imp_dr_${safeSlug(d.name)}`;
    driverIdByName.set(key, id);
    payload.drivers!.push({
      id,
      ownerId: '',
      name: d.name.trim(),
      iqama: d.iqama || '',
      nationality: d.nationality || '',
      phone: d.phone || '',
      licenseNo: d.licenseNo || '',
      licenseExpiry: d.licenseExpiry || '',
      iqamaExpiry: d.iqamaExpiry || '',
      status: d.status || 'Active',
      notes: d.notes || '',
      createdAt: now,
      updatedAt: now,
    } as Driver);
  });

  // 4. Containers
  extracted.containers.forEach((c, idx) => {
    if (!selected.containers.has(idx) || !c.number?.trim()) return;
    const clean = normCont(c.number);
    if (!clean) return;
    if (skipDuplicates && contIdByNo.has(clean)) return;
    const id = `imp_ct_${clean.toLowerCase()}`;
    contIdByNo.set(clean, id);
    payload.containers!.push({
      id,
      ownerId: '',
      number: clean,
      size: c.size || '40 ft',
      type: c.type || 'Dry',
      line: c.line || '',
      notes: c.notes || '',
      createdAt: now,
      updatedAt: now,
    } as Container);
  });

  // Helper to ensure referenced container exists during trip import
  const ensureCont = (rawNo?: string) => {
    const clean = normCont(rawNo || '');
    if (!clean || clean.length < 10) return { id: '', no: clean };
    if (contIdByNo.has(clean)) return { id: contIdByNo.get(clean)!, no: clean };
    const id = `imp_ct_${clean.toLowerCase()}`;
    contIdByNo.set(clean, id);
    payload.containers!.push({
      id,
      ownerId: '',
      number: clean,
      size: '40 ft',
      type: 'Dry',
      line: '',
      notes: `Added from ${extracted.fileName}`,
      createdAt: now,
      updatedAt: now,
    } as Container);
    return { id, no: clean };
  };

  // 5. Trips
  const existingTripSigs = new Set(
    existing.trips.map((t) =>
      `${normKey(t.truckPlate)}|${normCont(t.containerNo)}|${new Date(t.ts).toISOString().slice(0, 10)}|${normKey(t.toName)}`
    )
  );
  extracted.trips.forEach((tr, idx) => {
    if (!selected.trips.has(idx) || !tr.toName?.trim()) return;
    const dateIso = tr.date && /^\d{4}-\d{2}-\d{2}$/.test(tr.date) ? tr.date : new Date().toISOString().slice(0, 10);
    const cont = ensureCont(tr.containerNo);
    const sig = `${normKey(tr.truckPlate || '')}|${cont.no}|${dateIso}|${normKey(tr.toName)}`;
    if (skipDuplicates && existingTripSigs.has(sig)) return;
    existingTripSigs.add(sig);

    if (tr.secondaryContainerNo) ensureCont(tr.secondaryContainerNo);

    const truckId = tr.truckPlate ? truckIdByPlate.get(normKey(tr.truckPlate)) || '' : '';
    const driverId = tr.driverName ? driverIdByName.get(normKey(tr.driverName)) || '' : '';
    const fromMatch = tr.fromName ? placeByName.get(normKey(tr.fromName)) : undefined;
    const toMatch = placeByName.get(normKey(tr.toName));
    const ts = isoToTs(dateIso);
    const diesel = parseNum(tr.dieselCost);
    const comm = parseNum(tr.driverAllowance);
    const maint = parseNum(tr.maintenanceCost);
    const repair = parseNum(tr.repairCost);
    const other = parseNum(tr.otherExpense);
    const budget = parseNum(tr.tripBudget);
    const totalCost = round2(budget > 0 ? budget + maint + repair : diesel + comm + maint + repair + other);
    const km = parseNum(tr.distanceKm);
    const dieselLiters = km > 0 ? round2(km * 0.69) : 0;

    payload.trips!.push({
      id: `imp_trip_${dateIso.replace(/-/g, '')}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: '',
      ts,
      tripNo: tr.tripNo?.trim() || `IMP-${dateIso.replace(/-/g, '').slice(2)}-${String(idx + 1).padStart(2, '0')}`,
      status: tr.status || 'Delivered',
      tripType: tr.tripType || 'Round trip',
      truckId,
      truckPlate: tr.truckPlate?.trim() || '',
      driverId,
      driverName: tr.driverName?.trim() || '',
      containerId: cont.id,
      containerNo: cont.no,
      customer: tr.customer || '',
      cargo: tr.cargo || 'Container',
      reference: tr.reference || '',
      fromId: fromMatch?.id || '',
      fromName: fromMatch?.name || tr.fromName || '',
      via: tr.via || '',
      toId: toMatch?.id || '',
      toName: toMatch?.name || tr.toName.trim(),
      loadedAt: ts,
      departedAt: tr.status === 'Planned' ? 0 : ts + 3600_000,
      deliveredAt: tr.status === 'Delivered' ? ts + 86400_000 : 0,
      distanceKm: km,
      fuelRatePerKm: 0.69,
      dieselLiters,
      dieselPricePerLiter: dieselLiters > 0 && diesel > 0 ? round2(diesel / dieselLiters) : 0,
      dieselCost: diesel,
      driverAllowance: comm,
      maintenanceCost: maint,
      repairCost: repair,
      otherExpense: other,
      otherExpenseNote: '',
      tripBudget: budget,
      totalCost,
      saleAmount: parseNum(tr.saleAmount),
      paybillNo: '',
      jobNo: tr.jobNo || '',
      kmOilChange: tr.kmOilChange || '',
      secondaryEnabled: Boolean(tr.secondaryEnabled || tr.secondaryContainerNo),
      secondaryContainerNo: normCont(tr.secondaryContainerNo || ''),
      secondaryCustomer: tr.secondaryCustomer || '',
      secondaryCargo: tr.secondaryCargo || '',
      secondaryReference: tr.secondaryReference || '',
      secondaryFrom: tr.secondaryFrom || '',
      secondaryTo: tr.secondaryTo || '',
      secondarySaleAmount: parseNum(tr.secondarySaleAmount),
      secondaryNotes: tr.secondaryNotes || '',
      notes: tr.notes || `Imported from ${extracted.fileName}`,
      createdAt: now,
      updatedAt: now,
    } as Trip);
  });

  // 6. Ledger
  const existingLedgerSigs = new Set(
    existing.ledger.map((l) => `${l.date}|${normKey(l.title)}|${round2(l.amount)}`)
  );
  extracted.ledger.forEach((l, idx) => {
    if (!selected.ledger.has(idx) || !l.title?.trim() || parseNum(l.amount) <= 0) return;
    const dateIso = l.date && /^\d{4}-\d{2}-\d{2}$/.test(l.date) ? l.date : new Date().toISOString().slice(0, 10);
    const amount = round2(parseNum(l.amount));
    const sig = `${dateIso}|${normKey(l.title)}|${amount}`;
    if (skipDuplicates && existingLedgerSigs.has(sig)) return;
    existingLedgerSigs.add(sig);
    payload.ledger!.push({
      id: `imp_led_${dateIso.replace(/-/g, '')}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId: '',
      type: l.type === 'income' ? 'income' : 'expense',
      date: dateIso,
      ts: isoToTs(dateIso) + idx,
      category: l.category || (l.type === 'income' ? 'Trip Sale' : 'Other Expense'),
      title: l.title.trim().slice(0, 160),
      party: l.party || '',
      reference: l.reference || extracted.fileName.slice(0, 70),
      paymentMethod: l.paymentMethod || 'Cash',
      amount,
      truckId: l.truckPlate ? truckIdByPlate.get(normKey(l.truckPlate)) || '' : '',
      notes: l.notes || `Imported from ${extracted.fileName}`,
      createdAt: now,
      updatedAt: now,
    } as LedgerEntry);
  });

  // 7. Documents
  const existingDocTitles = new Set(existing.documents.map((d) => normKey(d.title)));
  extracted.documents.forEach((docItem, idx) => {
    if (!selected.documents.has(idx) || !docItem.title?.trim()) return;
    if (skipDuplicates && existingDocTitles.has(normKey(docItem.title))) return;
    existingDocTitles.add(normKey(docItem.title));
    payload.documents!.push({
      id: `imp_doc_${safeSlug(docItem.title)}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      ownerId: '',
      title: docItem.title.trim().slice(0, 160),
      category: docItem.category || 'Operations',
      kind: docItem.kind === 'link' ? 'link' : 'text',
      url: docItem.url || '',
      textContent: (docItem.textContent || '').slice(0, 19500),
      notes: docItem.notes || `Imported from ${extracted.fileName}`,
      createdAt: now,
      updatedAt: now,
    } as CompanyDocument);
  });

  const count =
    payload.trucks!.length +
    payload.drivers!.length +
    payload.containers!.length +
    payload.places!.length +
    payload.trips!.length +
    payload.ledger!.length +
    payload.documents!.length;

  return { payload, count };
}
