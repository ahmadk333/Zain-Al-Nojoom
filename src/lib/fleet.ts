import {
  AttentionItem,
  Container,
  DerivedFleet,
  Driver,
  DriverInfo,
  FleetData,
  LedgerEntry,
  Place,
  Trip,
  TripStatus,
  Truck,
  TruckInfo,
} from '../types';

export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;

export const OPEN_STATUSES: TripStatus[] = ['Planned', 'Loaded', 'On the way'];
export const ALL_TRIP_STATUSES: TripStatus[] = [
  'Planned',
  'Loaded',
  'On the way',
  'Delivered',
  'Cancelled',
];

export const STATUS_RANK: Record<string, number> = {
  Planned: 1,
  Loaded: 2,
  'On the way': 3,
};

export const NEXT_STATUS: Partial<Record<TripStatus, TripStatus>> = {
  Planned: 'Loaded',
  Loaded: 'On the way',
  'On the way': 'Delivered',
};

export const NEXT_LABEL: Partial<Record<TripStatus, string>> = {
  Planned: 'Mark loaded',
  Loaded: 'Depart',
  'On the way': 'Mark delivered',
};

export const STATUS_STAMP: Partial<Record<TripStatus, 'loadedAt' | 'departedAt' | 'deliveredAt'>> = {
  Loaded: 'loadedAt',
  'On the way': 'departedAt',
  Delivered: 'deliveredAt',
};

export function statusTone(status: string): 'ok' | 'warn' | 'bad' | 'out' | 'neutral' {
  if (status === 'Delivered' || status === 'Available') return 'ok';
  if (status === 'Loaded' || status === 'In maintenance' || status === 'Maintenance' || status === 'On leave') return 'warn';
  if (status === 'On the way') return 'out';
  if (status === 'Cancelled' || status === 'Out of service' || status === 'Inactive') return 'bad';
  return 'neutral';
}

export function newId(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function startOfDay(t: number): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function fmtDate(s?: string): string {
  if (!s) return '—';
  const d = new Date(`${s}T00:00:00`);
  if (Number.isNaN(d.getTime())) return s;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtTs(ts?: number): string {
  if (!ts) return '—';
  const d = new Date(ts);
  const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const sd = startOfDay(Date.now());
  if (ts >= sd) return `Today ${t}`;
  if (ts >= sd - DAY_MS) return `Yesterday ${t}`;
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} ${t}`;
}

export function fmtFullDateTime(ts?: number): string {
  if (!ts) return '—';
  const d = new Date(ts);
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function dwell(ts?: number): string {
  if (!ts) return '0 min';
  const m = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function isoDate(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isoTime(ts: number): string {
  const d = new Date(ts);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function toLocalInput(ts?: number): string {
  return ts ? `${isoDate(ts)}T${isoTime(ts)}` : '';
}

export function fmtDT(ts?: number): string {
  return ts ? `${isoDate(ts)} ${isoTime(ts)}` : '';
}

export function daysTo(s?: string): number | null {
  if (!s) return null;
  const target = new Date(`${s}T00:00:00`).getTime();
  if (Number.isNaN(target)) return null;
  return Math.round((target - startOfDay(Date.now())) / DAY_MS);
}

export function expiryMeta(s?: string): { text: string; tone: 'bad' | 'warn' | null } {
  const d = daysTo(s);
  if (d === null) return { text: '', tone: null };
  if (d < 0) return { text: `Expired ${-d} d ago`, tone: 'bad' };
  if (d === 0) return { text: 'Expires today', tone: 'warn' };
  if (d <= 30) return { text: `In ${d} d`, tone: 'warn' };
  return { text: '', tone: null };
}

/* ISO 6346 container number check digit */
const ISO_MAP: Record<string, number> = {
  A: 10, B: 12, C: 13, D: 14, E: 15, F: 16, G: 17, H: 18, I: 19, J: 20,
  K: 21, L: 23, M: 24, N: 25, O: 26, P: 27, Q: 28, R: 29, S: 30, T: 31,
  U: 32, V: 34, W: 35, X: 36, Y: 37, Z: 38,
};

export function isoCheck(first10: string): number {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const c = first10[i];
    const val = i < 4 ? ISO_MAP[c] || 0 : Number(c);
    sum += val * Math.pow(2, i);
  }
  return (sum % 11) % 10;
}

export const normCont = (s: string) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const contFormatOk = (n: string) => /^[A-Z]{3}[UJZ][0-9]{7}$/.test(n);
export const contValid = (n: string) => contFormatOk(n) && isoCheck(n.slice(0, 10)) === Number(n[10]);
export const fmtCont = (n?: string) =>
  n && n.length === 11 ? `${n.slice(0, 4)} ${n.slice(4, 10)} ${n.slice(10)}` : n || '';
export const normPlate = (s: string) => String(s || '').toUpperCase().replace(/\s+/g, ' ').trim();

const compactSearchText = (s: string) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Smart multi-term search across fleet fields:
 * matches when every whitespace-separated term matches either the raw text
 * or a punctuation/space-stripped version (for plates, phone numbers, Iqama, ISO containers).
 */
export function matchesSearch(query: string, parts: Array<string | number | undefined | null>): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;
  const hay = parts
    .filter((p) => p !== undefined && p !== null && p !== '')
    .map((p) => String(p).toLowerCase())
    .join(' ');
  const compactHay = compactSearchText(hay);
  const terms = trimmed.split(/\s+/).filter(Boolean);
  return terms.every((term) => {
    if (hay.includes(term)) return true;
    const compactTerm = compactSearchText(term);
    return compactTerm.length >= 2 && compactHay.includes(compactTerm);
  });
}

export const deliveredTs = (t: Trip) => t.deliveredAt || t.ts || 0;

export function sinceTs(t: Trip): number {
  if (t.status === 'Loaded') return t.loadedAt || t.ts;
  if (t.status === 'On the way') return t.departedAt || t.loadedAt || t.ts;
  if (t.status === 'Delivered') return t.deliveredAt || t.ts;
  return t.ts;
}

export function placeName(derived: DerivedFleet, id?: string, fallback?: string): string {
  if (id && derived.placesById[id]) return derived.placesById[id].name;
  return fallback || '';
}

export function routeText(derived: DerivedFleet, t: Trip): string {
  const from = placeName(derived, t.fromId, t.fromName) || '?';
  const to = placeName(derived, t.toId, t.toName) || '?';
  const via = (t.via || '').trim();
  return via ? `${from} → ${via} → ${to}` : `${from} → ${to}`;
}

export function computeTripTotalRevenue(trip: Pick<Trip, 'saleAmount' | 'secondaryEnabled' | 'secondarySaleAmount'>): number {
  const primary = Math.max(0, Number(trip.saleAmount) || 0);
  const secondary = trip.secondaryEnabled ? Math.max(0, Number(trip.secondarySaleAmount) || 0) : 0;
  return round2(primary + secondary);
}

export function deriveFleet(data: FleetData): DerivedFleet {
  const placesById: Record<string, Place> = {};
  data.places.forEach((p) => {
    placesById[p.id] = p;
  });

  const openTruck: Record<string, Trip> = {};
  const openDriver: Record<string, Trip> = {};
  const openCont: Record<string, Trip> = {};
  const lastDeliveredTruck: Record<string, Trip> = {};
  const lastTripTruck: Record<string, Trip> = {};
  const lastTripDriver: Record<string, Trip> = {};
  const lastTripCont: Record<string, Trip> = {};

  const sortedTrips = [...data.trips].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const isBetter = (cur: Trip | undefined, t: Trip) =>
    !cur || (STATUS_RANK[t.status] || 0) > (STATUS_RANK[cur.status] || 0);

  for (const t of sortedTrips) {
    if (OPEN_STATUSES.includes(t.status)) {
      if (t.truckId && isBetter(openTruck[t.truckId], t)) openTruck[t.truckId] = t;
      if (t.driverId && isBetter(openDriver[t.driverId], t)) openDriver[t.driverId] = t;
      if (t.containerId && isBetter(openCont[t.containerId], t)) openCont[t.containerId] = t;
    }
    if (t.status === 'Delivered' && t.truckId) {
      const c = lastDeliveredTruck[t.truckId];
      if (!c || deliveredTs(t) > deliveredTs(c)) lastDeliveredTruck[t.truckId] = t;
    }
    if (t.status !== 'Cancelled') {
      if (t.truckId && !lastTripTruck[t.truckId]) lastTripTruck[t.truckId] = t;
      if (t.driverId && !lastTripDriver[t.driverId]) lastTripDriver[t.driverId] = t;
      if (t.containerId && !lastTripCont[t.containerId]) lastTripCont[t.containerId] = t;
    }
  }

  return {
    placesById,
    openTruck,
    openDriver,
    openCont,
    lastDeliveredTruck,
    lastTripTruck,
    lastTripDriver,
    lastTripCont,
  };
}

export function truckInfo(truck: Truck, derived: DerivedFleet): TruckInfo {
  if (truck.status === 'In maintenance') {
    return { s: 'Maintenance', tone: 'warn', placeId: '', placeName: '', where: 'In maintenance', since: 0 };
  }
  if (truck.status === 'Out of service') {
    return { s: 'Out of service', tone: 'bad', placeId: '', placeName: '', where: 'Out of service', since: 0 };
  }
  const open = derived.openTruck[truck.id];
  if (open && open.status === 'On the way') {
    return {
      s: 'On the way',
      tone: 'out',
      trip: open,
      placeId: '',
      placeName: '',
      where: routeText(derived, open),
      since: sinceTs(open),
    };
  }
  if (open && open.status === 'Loaded') {
    const fn = placeName(derived, open.fromId, open.fromName) || '?';
    const tn = placeName(derived, open.toId, open.toName) || '?';
    return {
      s: 'Loaded',
      tone: 'warn',
      trip: open,
      placeId: open.fromId || '',
      placeName: placeName(derived, open.fromId, open.fromName),
      where: `Loaded at ${fn}, for ${tn}`,
      since: sinceTs(open),
    };
  }
  const lastDel = derived.lastDeliveredTruck[truck.id];
  const spId = lastDel ? lastDel.toId || '' : truck.baseId && derived.placesById[truck.baseId] ? truck.baseId : '';
  const spName = lastDel
    ? placeName(derived, lastDel.toId, lastDel.toName)
    : truck.baseId && derived.placesById[truck.baseId]
      ? derived.placesById[truck.baseId].name
      : '';
  const at = spName ? `Standing in ${spName}` : 'Standing, city not set';
  if (open) {
    return {
      s: 'Assigned',
      tone: 'neutral',
      trip: open,
      placeId: spId,
      placeName: spName,
      where: `${at} · next trip to ${placeName(derived, open.toId, open.toName) || '?'}`,
      since: lastDel ? deliveredTs(lastDel) : 0,
    };
  }
  return {
    s: 'Standing',
    tone: 'neutral',
    placeId: spId,
    placeName: spName,
    where: at,
    since: lastDel ? deliveredTs(lastDel) : 0,
  };
}

export function driverInfo(driver: Driver, derived: DerivedFleet): DriverInfo {
  const open = derived.openDriver[driver.id];
  if (driver.status && driver.status !== 'Active') {
    return { s: driver.status, tone: 'warn', trip: null };
  }
  if (open && (open.status === 'On the way' || open.status === 'Loaded')) {
    return { s: open.status, tone: open.status === 'On the way' ? 'out' : 'warn', trip: open };
  }
  if (open) return { s: 'Assigned', tone: 'neutral', trip: open };
  return { s: 'Available', tone: 'ok', trip: null };
}

export function placeStats(id: string, data: FleetData, derived: DerivedFleet) {
  let standing = 0;
  let heading = 0;
  let from = 0;
  let to = 0;
  for (const t of data.trucks) {
    const info = truckInfo(t, derived);
    if ((info.s === 'Standing' || info.s === 'Assigned') && info.placeId === id) standing++;
  }
  for (const trip of data.trips) {
    if (trip.fromId === id) from++;
    if (trip.toId === id) {
      to++;
      if (trip.status === 'Loaded' || trip.status === 'On the way') heading++;
    }
  }
  return { standing, heading, from, to };
}

export function attentionItems(data: FleetData, derived: DerivedFleet): AttentionItem[] {
  const items: AttentionItem[] = [];
  const check = (
    who: string,
    isPlate: boolean,
    what: string,
    date: string,
    kind: 'truck' | 'driver',
    id: string
  ) => {
    const d = daysTo(date);
    if (d === null || d > 30) return;
    items.push({
      sev: d < 0 ? 'bad' : 'warn',
      rank: d,
      label: d < 0 ? 'Expired' : d === 0 ? 'Today' : `In ${d} d`,
      who,
      isPlate,
      text: `${what} · ${fmtDate(date)}`,
      kind,
      id,
    });
  };
  data.trucks.forEach((t) => {
    if (t.status === 'Out of service') return;
    check(t.plate, true, 'Istimara', t.istimara, 'truck', t.id);
    check(t.plate, true, 'Fahas', t.fahas, 'truck', t.id);
  });
  data.drivers.forEach((x) => {
    if (x.status === 'Inactive') return;
    check(x.name, false, 'Driving licence', x.licenseExpiry, 'driver', x.id);
    check(x.name, false, 'Iqama', x.iqamaExpiry, 'driver', x.id);
  });
  data.trips.forEach((t) => {
    if (t.status === 'Loaded' && Date.now() - sinceTs(t) > DAY_MS) {
      items.push({
        sev: 'warn',
        rank: -1000,
        label: 'Waiting',
        who: t.truckPlate,
        isPlate: true,
        text: `loaded for ${dwell(sinceTs(t))}, not yet departed for ${placeName(derived, t.toId, t.toName) || '?'}`,
        kind: 'trip',
        id: t.id,
      });
    }
    if (t.status === 'On the way' && Date.now() - sinceTs(t) > 3 * DAY_MS) {
      items.push({
        sev: 'warn',
        rank: -999,
        label: 'Long trip',
        who: t.truckPlate,
        isPlate: true,
        text: `on the road for ${dwell(sinceTs(t))} towards ${placeName(derived, t.toId, t.toName) || '?'}`,
        kind: 'trip',
        id: t.id,
      });
    }
  });
  items.sort((a, b) => a.rank - b.rank);
  return items;
}

export function generateTripNo(ts: number): string {
  return `TR-${isoDate(ts).slice(2).replace(/-/g, '')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
}

export const DEFAULT_FUEL_RATE_PER_KM = 0.69;
export const DEFAULT_DIESEL_PRICE = 1.66;
export const DEFAULT_CURRENCY = 'SAR';

export function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function computeTripCosts(input: {
  distanceKm?: number;
  fuelRatePerKm?: number;
  dieselPricePerLiter?: number;
  driverAllowance?: number;
  maintenanceCost?: number;
  repairCost?: number;
  otherExpense?: number;
  tripBudget?: number;
}) {
  const distanceKm = Math.max(0, Number(input.distanceKm) || 0);
  const fuelRatePerKm =
    Number(input.fuelRatePerKm) > 0 ? Number(input.fuelRatePerKm) : DEFAULT_FUEL_RATE_PER_KM;
  const dieselPricePerLiter = Math.max(0, Number(input.dieselPricePerLiter) || 0);
  const dieselLiters = round2(distanceKm * fuelRatePerKm);
  const dieselCost = round2(dieselLiters * dieselPricePerLiter);
  const driverAllowance = round2(Math.max(0, Number(input.driverAllowance) || 0));
  const maintenanceCost = round2(Math.max(0, Number(input.maintenanceCost) || 0));
  const repairCost = round2(Math.max(0, Number(input.repairCost) || 0));
  const otherExpense = round2(Math.max(0, Number(input.otherExpense) || 0));
  const tripBudget = round2(Math.max(0, Number(input.tripBudget) || 0));
  const totalCost = round2(
    dieselCost + driverAllowance + maintenanceCost + repairCost + otherExpense
  );
  const balance = tripBudget > 0 ? round2(tripBudget - totalCost) : 0;

  return {
    distanceKm: round2(distanceKm),
    fuelRatePerKm: round2(fuelRatePerKm),
    dieselLiters,
    dieselPricePerLiter: round2(dieselPricePerLiter),
    dieselCost,
    driverAllowance,
    maintenanceCost,
    repairCost,
    otherExpense,
    tripBudget,
    totalCost,
    balance,
  };
}

export function fmtMoney(amount?: number, currency = DEFAULT_CURRENCY): string {
  const val = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  return `${currency} ${val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function generatePaybillNo(trip: Pick<Trip, 'tripNo' | 'paybillNo' | 'ts'>): string {
  if (trip.paybillNo && trip.paybillNo.trim()) return trip.paybillNo.trim();
  const base = (trip.tripNo || '').replace(/^TR-?/i, '').trim();
  return base ? `PB-${base}` : `PB-${isoDate(trip.ts || Date.now()).slice(2).replace(/-/g, '')}`;
}

export function generateCustomerInvoiceNo(trip: Pick<Trip, 'tripNo' | 'ts'>): string {
  const base = (trip.tripNo || '').replace(/^TR-?/i, '').trim();
  return base ? `INV-${base}` : `INV-${isoDate(trip.ts || Date.now()).slice(2).replace(/-/g, '')}`;
}

export const INCOME_CATEGORIES = [
  'Trip Sale',
  'Customer Payment',
  'Contract Retainer',
  'Trailer / Truck Rental',
  'Commission / Rebate',
  'Other Income',
];

export const EXPENSE_CATEGORIES = [
  'Salaries',
  'Diesel / Fuel',
  'Maintenance',
  'Repair & Parts',
  'Tyres & Oil',
  'Office / Rent',
  'Insurance & Permits',
  'Tolls & Port Fees',
  'Driver Advance',
  'Utilities & Internet',
  'Loan / Installment',
  'Other Expense',
];

export const PAYMENT_METHODS = ['Cash', 'Bank Transfer', 'Card', 'Cheque', 'Credit'];

export function monthKeyFromDate(dateStr?: string): string {
  if (dateStr && /^\d{4}-\d{2}/.test(dateStr)) return dateStr.slice(0, 7);
  return isoDate(Date.now()).slice(0, 7);
}

export function monthKeyFromTs(ts?: number): string {
  return isoDate(ts && ts > 0 ? ts : Date.now()).slice(0, 7);
}

export function fmtMonthLabel(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym || '—';
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  if (Number.isNaN(d.getTime())) return ym;
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}

export interface MonthlySummaryRow {
  month: string;
  label: string;
  tripsCount: number;
  tripSales: number;
  otherIncome: number;
  totalIncome: number;
  tripDiesel: number;
  tripDriver: number;
  tripMaintRepair: number;
  tripOther: number;
  tripCosts: number;
  otherExpenses: number;
  totalExpense: number;
  netProfit: number;
  marginPct: number | null;
}

export interface CategorySummaryRow {
  category: string;
  type: 'income' | 'expense';
  amount: number;
  count: number;
}

export interface FinancialTransaction {
  id: string;
  source: 'trip' | 'ledger';
  type: 'income' | 'expense';
  date: string;
  month: string;
  ts: number;
  category: string;
  title: string;
  party: string;
  reference: string;
  paymentMethod: string;
  amount: number;
  trip?: Trip;
  ledger?: LedgerEntry;
}

export function computeMonthlyFinancials(
  data: Pick<FleetData, 'trips' | 'ledger'>,
  defaults?: { defaultFuelRate?: number; defaultDieselPrice?: number },
  monthFilter?: string
) {
  const fuelRate = defaults?.defaultFuelRate || DEFAULT_FUEL_RATE_PER_KM;
  const dieselPrice = defaults?.defaultDieselPrice ?? DEFAULT_DIESEL_PRICE;

  const monthsMap = new Map<string, MonthlySummaryRow>();
  const ensureMonth = (m: string) => {
    let row = monthsMap.get(m);
    if (!row) {
      row = {
        month: m,
        label: fmtMonthLabel(m),
        tripsCount: 0,
        tripSales: 0,
        otherIncome: 0,
        totalIncome: 0,
        tripDiesel: 0,
        tripDriver: 0,
        tripMaintRepair: 0,
        tripOther: 0,
        tripCosts: 0,
        otherExpenses: 0,
        totalExpense: 0,
        netProfit: 0,
        marginPct: null,
      };
      monthsMap.set(m, row);
    }
    return row;
  };

  const catMap = new Map<string, CategorySummaryRow>();
  const addCat = (type: 'income' | 'expense', category: string, amount: number) => {
    if (amount <= 0) return;
    const key = `${type}::${category}`;
    const cur = catMap.get(key) || { category, type, amount: 0, count: 0 };
    cur.amount = round2(cur.amount + amount);
    cur.count += 1;
    catMap.set(key, cur);
  };

  const transactions: FinancialTransaction[] = [];

  for (const trip of data.trips) {
    if (trip.status === 'Cancelled') continue;
    const tripTs = trip.deliveredAt || trip.ts || Date.now();
    const m = monthKeyFromTs(tripTs);
    const dStr = isoDate(tripTs);
    const computedCosts = computeTripCosts({
      distanceKm: trip.distanceKm ?? 0,
      fuelRatePerKm: trip.fuelRatePerKm || fuelRate,
      dieselPricePerLiter: trip.dieselPricePerLiter ?? dieselPrice,
      driverAllowance: trip.driverAllowance ?? 0,
      maintenanceCost: trip.maintenanceCost ?? 0,
      repairCost: trip.repairCost ?? 0,
      otherExpense: trip.otherExpense ?? 0,
      tripBudget: trip.tripBudget ?? 0,
    });
    const hasExplicitDiesel = Number(trip.dieselCost) > 0;
    const dieselCost = hasExplicitDiesel ? round2(Number(trip.dieselCost)) : computedCosts.dieselCost;
    const totalCost = round2(
      dieselCost +
        computedCosts.driverAllowance +
        computedCosts.maintenanceCost +
        computedCosts.repairCost +
        computedCosts.otherExpense
    );
    const costs = { ...computedCosts, dieselCost, totalCost };
    const sale = computeTripTotalRevenue(trip);
    const mr = round2(costs.maintenanceCost + costs.repairCost);

    const row = ensureMonth(m);
    row.tripsCount += 1;
    row.tripSales = round2(row.tripSales + sale);
    row.tripDiesel = round2(row.tripDiesel + costs.dieselCost);
    row.tripDriver = round2(row.tripDriver + costs.driverAllowance);
    row.tripMaintRepair = round2(row.tripMaintRepair + mr);
    row.tripOther = round2(row.tripOther + costs.otherExpense);
    row.tripCosts = round2(row.tripCosts + costs.totalCost);

    const inScope = !monthFilter || monthFilter === 'ALL' || m === monthFilter;
    if (inScope) {
      if (sale > 0) {
        addCat('income', 'Trip Sales', sale);
        const viaPart = trip.via ? ` via ${trip.via}` : '';
        const secPart = trip.secondaryEnabled && (trip.secondaryContainerNo || trip.secondaryCustomer)
          ? ` (+ ${trip.secondaryContainerNo || trip.secondaryCustomer})`
          : '';
        transactions.push({
          id: `trip-in-${trip.id}`,
          source: 'trip',
          type: 'income',
          date: dStr,
          month: m,
          ts: tripTs,
          category: 'Trip Sales',
          title: `${trip.tripNo} · ${trip.fromName || '?'} → ${trip.toName || '?'}${viaPart}${secPart}`,
          party: trip.customer || trip.driverName || '—',
          reference: trip.jobNo || trip.reference || trip.tripNo,
          paymentMethod: 'Trip Invoice',
          amount: sale,
          trip,
        });
      }
      if (costs.totalCost > 0) {
        addCat('expense', 'Trip Diesel', costs.dieselCost);
        addCat('expense', 'Trip Driver Pay', costs.driverAllowance);
        addCat('expense', 'Trip Maintenance', costs.maintenanceCost);
        addCat('expense', 'Trip Repair', costs.repairCost);
        addCat('expense', 'Trip Other Expense', costs.otherExpense);
        transactions.push({
          id: `trip-out-${trip.id}`,
          source: 'trip',
          type: 'expense',
          date: dStr,
          month: m,
          ts: tripTs - 1,
          category: 'Trip Expenses',
          title: `${trip.tripNo} · ${trip.truckPlate || 'Truck'} (Diesel, Driver, Maint.)`,
          party: trip.driverName || trip.truckPlate || '—',
          reference: trip.paybillNo || trip.tripNo,
          paymentMethod: 'Trip Paybill',
          amount: costs.totalCost,
          trip,
        });
      }
    }
  }

  for (const entry of data.ledger || []) {
    const m = monthKeyFromDate(entry.date || isoDate(entry.ts));
    const amt = round2(Math.max(0, Number(entry.amount) || 0));
    const row = ensureMonth(m);
    if (entry.type === 'income') {
      row.otherIncome = round2(row.otherIncome + amt);
    } else {
      row.otherExpenses = round2(row.otherExpenses + amt);
    }

    const inScope = !monthFilter || monthFilter === 'ALL' || m === monthFilter;
    if (inScope) {
      addCat(entry.type, entry.category || (entry.type === 'income' ? 'Other Income' : 'Other Expense'), amt);
      transactions.push({
        id: `ldg-${entry.id}`,
        source: 'ledger',
        type: entry.type,
        date: entry.date || isoDate(entry.ts),
        month: m,
        ts: entry.ts || new Date(`${entry.date}T12:00:00`).getTime() || Date.now(),
        category: entry.category || 'General',
        title: entry.title,
        party: entry.party || '—',
        reference: entry.reference || '',
        paymentMethod: entry.paymentMethod || '—',
        amount: amt,
        ledger: entry,
      });
    }
  }

  const allMonths = Array.from(monthsMap.values())
    .map((r) => {
      const totalIncome = round2(r.tripSales + r.otherIncome);
      const totalExpense = round2(r.tripCosts + r.otherExpenses);
      const netProfit = round2(totalIncome - totalExpense);
      const marginPct = totalIncome > 0 ? round2((netProfit / totalIncome) * 100) : null;
      return { ...r, totalIncome, totalExpense, netProfit, marginPct };
    })
    .sort((a, b) => b.month.localeCompare(a.month));

  const scopedMonths =
    monthFilter && monthFilter !== 'ALL'
      ? allMonths.filter((r) => r.month === monthFilter)
      : allMonths;

  const totals = scopedMonths.reduce(
    (acc, r) => {
      acc.tripsCount += r.tripsCount;
      acc.tripSales = round2(acc.tripSales + r.tripSales);
      acc.otherIncome = round2(acc.otherIncome + r.otherIncome);
      acc.totalIncome = round2(acc.totalIncome + r.totalIncome);
      acc.tripDiesel = round2(acc.tripDiesel + r.tripDiesel);
      acc.tripDriver = round2(acc.tripDriver + r.tripDriver);
      acc.tripMaintRepair = round2(acc.tripMaintRepair + r.tripMaintRepair);
      acc.tripOther = round2(acc.tripOther + r.tripOther);
      acc.tripCosts = round2(acc.tripCosts + r.tripCosts);
      acc.otherExpenses = round2(acc.otherExpenses + r.otherExpenses);
      acc.totalExpense = round2(acc.totalExpense + r.totalExpense);
      acc.netProfit = round2(acc.netProfit + r.netProfit);
      return acc;
    },
    {
      tripsCount: 0,
      tripSales: 0,
      otherIncome: 0,
      totalIncome: 0,
      tripDiesel: 0,
      tripDriver: 0,
      tripMaintRepair: 0,
      tripOther: 0,
      tripCosts: 0,
      otherExpenses: 0,
      totalExpense: 0,
      netProfit: 0,
      marginPct: null as number | null,
    }
  );
  totals.marginPct = totals.totalIncome > 0 ? round2((totals.netProfit / totals.totalIncome) * 100) : null;

  const categories = Array.from(catMap.values()).sort((a, b) => b.amount - a.amount);
  transactions.sort((a, b) => b.ts - a.ts);

  return { allMonths, scopedMonths, totals, categories, transactions };
}

export function csvCell(v: unknown): string {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [headers.map(csvCell).join(',')].concat(
    rows.map((row) => row.map(csvCell).join(','))
  );
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const DEFAULT_PLACES: Array<[string, string, string, string]> = [
  ['riyadh', 'Riyadh', 'Central', 'City'],
  ['jeddah', 'Jeddah', 'Western', 'City'],
  ['dammam', 'Dammam', 'Eastern', 'City'],
  ['makkah', 'Makkah', 'Western', 'City'],
  ['madinah', 'Madinah', 'Western', 'City'],
  ['taif', 'Taif', 'Western', 'City'],
  ['yanbu', 'Yanbu', 'Western', 'City'],
  ['khobar', 'Khobar', 'Eastern', 'City'],
  ['jubail', 'Jubail', 'Eastern', 'City'],
  ['ahsa', 'Al Ahsa', 'Eastern', 'City'],
  ['hafar', 'Hafar Al Batin', 'Eastern', 'City'],
  ['kharj', 'Al Kharj', 'Central', 'City'],
  ['buraidah', 'Buraidah', 'Central', 'City'],
  ['hail', 'Hail', 'Northern', 'City'],
  ['tabuk', 'Tabuk', 'Northern', 'City'],
  ['sakaka', 'Sakaka', 'Northern', 'City'],
  ['arar', 'Arar', 'Northern', 'City'],
  ['abha', 'Abha', 'Southern', 'City'],
  ['khamis', 'Khamis Mushait', 'Southern', 'City'],
  ['jazan', 'Jazan', 'Southern', 'City'],
  ['najran', 'Najran', 'Southern', 'City'],
  ['baha', 'Al Baha', 'Southern', 'City'],
  ['jeddah-port', 'Jeddah Islamic Port', 'Western', 'Port'],
  ['dammam-port', 'Dammam Port', 'Eastern', 'Port'],
  ['riyadh-dry-port', 'Riyadh Dry Port', 'Central', 'Dry port'],
];

export function buildSampleData(ownerId: string): FleetData {
  const now = Date.now();
  const iso = (offsetDays: number) => isoDate(now + offsetDays * DAY_MS);
  const mkNo = (n: string) => {
    const b = `SMPU${n}`;
    return b + isoCheck(b);
  };
  const placeNames: Record<string, string> = {};
  DEFAULT_PLACES.forEach((p) => {
    placeNames[p[0]] = p[1];
  });

  const places: Place[] = DEFAULT_PLACES.map((p) => ({
    id: p[0],
    ownerId,
    name: p[1],
    region: p[2],
    type: p[3],
    notes: '',
    sample: true,
    createdAt: now,
    updatedAt: now,
  }));

  const trucks: Truck[] = [
    ['t1', 'ANJ 1001', 'Tractor head', 'Volvo FH 460', 'Active', 'riyadh', 200, 20],
    ['t2', 'ANJ 1002', 'Tractor head', 'Scania R450', 'Active', 'jeddah', 12, 90],
    ['t3', 'ANJ 1003', 'Flatbed', 'Isuzu FVZ', 'Active', 'riyadh', 120, 150],
    ['t4', 'ANJ 1004', 'Tractor head', 'Mercedes Actros', 'Active', 'riyadh', 60, 45],
    ['t5', 'ANJ 1005', 'Lowbed', 'Hino 700', 'In maintenance', 'makkah', 90, 60],
    ['t6', 'ANJ 1006', 'Reefer', 'Volvo FM', 'Active', 'dammam', 300, 200],
  ].map((t) => ({
    id: `smp-${t[0]}`,
    ownerId,
    sample: true,
    plate: t[1] as string,
    type: t[2] as string,
    make: t[3] as string,
    year: '2022',
    trailer: '',
    status: t[4] as Truck['status'],
    baseId: t[5] as string,
    istimara: iso(t[6] as number),
    fahas: iso(t[7] as number),
    notes: 'Sample record',
    createdAt: now,
    updatedAt: now,
  }));

  const drivers: Driver[] = [
    ['d1', 'Tariq Al-Harbi', '2000000001', 'Saudi', '0501112201', 300, 400],
    ['d2', 'Faisal Al-Qahtani', '2000000002', 'Saudi', '0501112202', 200, 250],
    ['d3', 'Imran Siddiqui', '2000000003', 'Pakistani', '0501112203', -3, 100],
    ['d4', 'Yousef Mansoor', '2000000004', 'Egyptian', '0501112204', 90, 200],
    ['d5', 'Bilal Ahmed', '2000000005', 'Pakistani', '0501112205', 400, 300],
  ].map((d) => ({
    id: `smp-${d[0]}`,
    ownerId,
    sample: true,
    name: d[1] as string,
    iqama: d[2] as string,
    nationality: d[3] as string,
    phone: d[4] as string,
    licenseNo: `L${String(d[2]).slice(3)}`,
    licenseExpiry: iso(d[5] as number),
    iqamaExpiry: iso(d[6] as number),
    status: 'Active',
    notes: 'Sample record',
    createdAt: now,
    updatedAt: now,
  }));

  const contNos: Record<string, string> = {
    c1: mkNo('100001'),
    c2: mkNo('100002'),
    c3: mkNo('100003'),
    c4: mkNo('100004'),
  };

  const containers: Container[] = [
    ['c1', '40 ft HC', 'Dry', 'Maersk'],
    ['c2', '40 ft', 'Dry', 'MSC'],
    ['c3', '20 ft', 'Dry', 'CMA CGM'],
    ['c4', '40 ft', 'Reefer', 'Hapag-Lloyd'],
  ].map((c) => ({
    id: `smp-${c[0]}`,
    ownerId,
    sample: true,
    number: contNos[c[0]],
    size: c[1],
    type: c[2],
    line: c[3],
    notes: 'Sample record',
    createdAt: now,
    updatedAt: now,
  }));

  const rawTrips: Array<[string, TripStatus, string, string, string, string, string, number, number, number, number, string, string]> = [
    ['r1', 'On the way', 't1', 'd1', 'c1', 'jeddah', 'riyadh', -9 * HOUR_MS, -9 * HOUR_MS, -6 * HOUR_MS, 0, 'Building materials', 'Red Sea Contracting'],
    ['r2', 'Loaded', 't2', 'd2', 'c2', 'jeddah-port', 'dammam', -3 * HOUR_MS, -3 * HOUR_MS, 0, 0, 'Industrial spare parts', 'Eastern Gulf Trading'],
    ['r3', 'Delivered', 't3', 'd3', 'c3', 'riyadh', 'dammam', -40 * HOUR_MS, -40 * HOUR_MS, -36 * HOUR_MS, -20 * HOUR_MS, 'Steel coils', 'Al Yamama Logistics'],
    ['r4', 'Planned', 't4', 'd4', '', 'riyadh', 'jeddah', -1 * HOUR_MS, 0, 0, 0, 'General retail cargo', 'Arabian Retail Co.'],
    ['r5', 'Delivered', 't6', 'd5', 'c4', 'jeddah', 'dammam', -60 * HOUR_MS, -60 * HOUR_MS, -56 * HOUR_MS, -30 * HOUR_MS, 'Chilled food pallets', 'FreshLink Arabia'],
  ];

  const sampleDistances: Record<string, [number, number, number, number, number, number]> = {
    // [distanceKm, driverAllowance, maintenanceCost, repairCost, tripBudget, saleAmount]
    r1: [950, 350, 120, 0, 2000, 3400],
    r2: [1340, 450, 180, 75, 2800, 4600],
    r3: [410, 200, 80, 0, 1000, 1750],
    r4: [950, 350, 0, 0, 1800, 3200],
    r5: [1340, 450, 150, 220, 2900, 4850],
  };

  const trips: Trip[] = rawTrips.map((r) => {
    const truck = trucks.find((x) => x.id === `smp-${r[2]}`)!;
    const driver = drivers.find((x) => x.id === `smp-${r[3]}`)!;
    const [dist, drvPay, maint, repair, budget, sale] = sampleDistances[r[0]] || [0, 0, 0, 0, 0, 0];
    const costs = computeTripCosts({
      distanceKm: dist,
      fuelRatePerKm: DEFAULT_FUEL_RATE_PER_KM,
      dieselPricePerLiter: DEFAULT_DIESEL_PRICE,
      driverAllowance: drvPay,
      maintenanceCost: maint,
      repairCost: repair,
      otherExpense: 0,
      tripBudget: budget,
    });
    const tripNo = `SMP-${r[0].toUpperCase()}`;
    return {
      id: `smp-${r[0]}`,
      ownerId,
      sample: true,
      ts: now + r[7],
      tripNo,
      status: r[1],
      truckId: truck.id,
      truckPlate: truck.plate,
      driverId: driver.id,
      driverName: driver.name,
      containerId: r[4] ? `smp-${r[4]}` : '',
      containerNo: r[4] ? contNos[r[4]] : '',
      customer: r[12],
      cargo: r[11],
      reference: `WB-${r[0].toUpperCase()}`,
      fromId: r[5],
      fromName: placeNames[r[5]],
      toId: r[6],
      toName: placeNames[r[6]],
      loadedAt: r[8] ? now + r[8] : 0,
      departedAt: r[9] ? now + r[9] : 0,
      deliveredAt: r[10] ? now + r[10] : 0,
      distanceKm: costs.distanceKm,
      fuelRatePerKm: costs.fuelRatePerKm,
      dieselLiters: costs.dieselLiters,
      dieselPricePerLiter: costs.dieselPricePerLiter,
      dieselCost: costs.dieselCost,
      driverAllowance: costs.driverAllowance,
      maintenanceCost: costs.maintenanceCost,
      repairCost: costs.repairCost,
      otherExpense: costs.otherExpense,
      otherExpenseNote: '',
      tripBudget: costs.tripBudget,
      totalCost: costs.totalCost,
      saleAmount: sale,
      paybillNo: `PB-${tripNo}`,
      jobNo: `JOB-${tripNo.replace(/^SMP-/i, '')}`,
      notes: 'Sample record',
      createdAt: now,
      updatedAt: now,
    };
  });

  const thisMonthDate = isoDate(now);
  const prevDateTs = now - 32 * DAY_MS;
  const prevMonthDate = isoDate(prevDateTs);
  const ledger: LedgerEntry[] = [
    {
      id: 'smp-l1',
      ownerId,
      sample: true,
      type: 'income',
      date: thisMonthDate,
      ts: now - 2 * DAY_MS,
      category: 'Contract Retainer',
      title: 'Monthly logistics retainer — Red Sea Contracting',
      party: 'Red Sea Contracting',
      reference: 'INV-RET-01',
      paymentMethod: 'Bank Transfer',
      amount: 6500,
      notes: 'Sample record',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'smp-l2',
      ownerId,
      sample: true,
      type: 'expense',
      date: thisMonthDate,
      ts: now - 4 * DAY_MS,
      category: 'Office / Rent',
      title: 'Yard & dispatch office rent',
      party: 'Jeddah Industrial Estate',
      reference: 'RENT-01',
      paymentMethod: 'Bank Transfer',
      amount: 3200,
      notes: 'Sample record',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'smp-l3',
      ownerId,
      sample: true,
      type: 'expense',
      date: thisMonthDate,
      ts: now - 5 * DAY_MS,
      category: 'Salaries',
      title: 'Monthly dispatcher & yard staff salaries',
      party: 'Staff Payroll',
      reference: 'PAY-01',
      paymentMethod: 'Bank Transfer',
      amount: 4500,
      notes: 'Sample record',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'smp-l4',
      ownerId,
      sample: true,
      type: 'income',
      date: prevMonthDate,
      ts: prevDateTs,
      category: 'Trip Sale',
      title: 'Previous month settled freight invoices',
      party: 'Al Yamama Logistics',
      reference: 'INV-PREV-09',
      paymentMethod: 'Bank Transfer',
      amount: 14200,
      notes: 'Sample record',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'smp-l5',
      ownerId,
      sample: true,
      type: 'expense',
      date: prevMonthDate,
      ts: prevDateTs - DAY_MS,
      category: 'Insurance & Permits',
      title: 'Fleet insurance & permit renewal',
      party: 'Tawuniya Insurance',
      reference: 'INS-PREV-04',
      paymentMethod: 'Bank Transfer',
      amount: 5400,
      notes: 'Sample record',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { trucks, drivers, containers, places, trips, ledger, documents: [] };
}

export const REGIONS = [
  { value: '', label: 'Not set' },
  { value: 'Central', label: 'Central' },
  { value: 'Western', label: 'Western' },
  { value: 'Eastern', label: 'Eastern' },
  { value: 'Northern', label: 'Northern' },
  { value: 'Southern', label: 'Southern' },
  { value: 'Outside Saudi Arabia', label: 'Outside Saudi Arabia' },
];

export const TRUCK_TYPES = [
  'Tractor head',
  'Flatbed',
  'Lowbed',
  'Reefer',
  'Tipper',
  'Light truck',
  'Other',
];

export const PLACE_TYPES = [
  'City',
  'Port',
  'Dry port',
  'Customer site',
  'Warehouse',
  'Border crossing',
  'Other',
];

export const CONTAINER_SIZES = ['', '20 ft', '40 ft', '40 ft HC', '45 ft HC'];
export const CONTAINER_TYPES = ['', 'Dry', 'Reefer', 'Open top', 'Flat rack', 'Tank'];
