import React, { useMemo, useState } from 'react';
import {
  Download,
  Fuel,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Route,
  Search,
  Truck as TruckIcon,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  computeTripCosts,
  DEFAULT_CURRENCY,
  DEFAULT_FUEL_RATE_PER_KM,
  downloadCsv,
  fmtCont,
  fmtDate,
  fmtMoney,
  fmtTs,
  matchesSearch,
  OPEN_STATUSES,
  placeName,
  round2,
  routeText,
  statusTone,
  truckInfo,
} from '../lib/fleet';
import { PrintTarget, Trip } from '../types';

interface MaintenanceViewProps {
  onEditTrip: (trip: Trip) => void;
  onNewTrip: () => void;
  onPrint: (target: PrintTarget) => void;
}

function toneTextClass(tone: 'ok' | 'warn' | 'bad' | 'out' | 'neutral'): string {
  switch (tone) {
    case 'ok':
      return 'text-[var(--ok)]';
    case 'warn':
      return 'text-[var(--warn)]';
    case 'bad':
      return 'text-[var(--bad)]';
    case 'out':
      return 'text-[var(--accent)]';
    default:
      return 'text-[var(--ink-2)]';
  }
}

export const MaintenanceView: React.FC<MaintenanceViewProps> = ({
  onEditTrip,
  onNewTrip,
  onPrint,
}) => {
  const { data, derived, showToast } = useFleet();
  const { branding } = useAuth();

  const currency = branding.currency || DEFAULT_CURRENCY;
  const defaultFuelRate = branding.defaultFuelRate || DEFAULT_FUEL_RATE_PER_KM;
  const defaultDieselPrice = branding.defaultDieselPrice ?? 1.66;

  const [viewMode, setViewMode] = useState<'trips' | 'trucks'>('trips');
  const [query, setQuery] = useState('');
  const [truckFilter, setTruckFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const enrichedTrips = useMemo(() => {
    return [...data.trips]
      .sort((a, b) => (b.ts || 0) - (a.ts || 0))
      .map((trip) => {
        const costs = computeTripCosts({
          distanceKm: trip.distanceKm ?? 0,
          fuelRatePerKm: trip.fuelRatePerKm || defaultFuelRate,
          dieselPricePerLiter: trip.dieselPricePerLiter ?? defaultDieselPrice,
          driverAllowance: trip.driverAllowance ?? 0,
          maintenanceCost: trip.maintenanceCost ?? 0,
          repairCost: trip.repairCost ?? 0,
          otherExpense: trip.otherExpense ?? 0,
          tripBudget: trip.tripBudget ?? 0,
        });
        return { trip, costs };
      });
  }, [data.trips, defaultDieselPrice, defaultFuelRate]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const fromTs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : 0;
    const toTs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : Infinity;

    return enrichedTrips.filter(({ trip, costs }) => {
      if (truckFilter && trip.truckId !== truckFilter) return false;
      if (statusFilter === 'open' && !OPEN_STATUSES.includes(trip.status)) return false;
      if (
        statusFilter === 'has_maint' &&
        costs.maintenanceCost <= 0 &&
        costs.repairCost <= 0
      ) {
        return false;
      }
      if (statusFilter === 'over_budget' && !(costs.tripBudget > 0 && costs.balance < 0)) {
        return false;
      }
      if (
        statusFilter &&
        !['open', 'has_maint', 'over_budget'].includes(statusFilter) &&
        trip.status !== statusFilter
      ) {
        return false;
      }
      if (fromTs && (trip.ts || 0) < fromTs) return false;
      if (toTs < Infinity && (trip.ts || 0) > toTs) return false;

      if (q) {
        const dr = data.drivers.find((d) => d.id === trip.driverId);
        const tr = data.trucks.find((t) => t.id === trip.truckId);
        if (
          !matchesSearch(q, [
            trip.tripNo,
            trip.jobNo,
            trip.paybillNo,
            trip.truckPlate,
            tr?.make,
            tr?.type,
            tr?.trailer,
            trip.driverName,
            dr?.phone,
            dr?.iqama,
            dr?.licenseNo,
            trip.containerNo,
            fmtCont(trip.containerNo),
            trip.customer,
            trip.cargo,
            trip.otherExpenseNote,
            routeText(derived, trip),
            trip.notes,
          ])
        ) {
          return false;
        }
      }
      return true;
    });
  }, [data.drivers, data.trucks, dateFrom, dateTo, derived, enrichedTrips, query, statusFilter, truckFilter]);

  const totals = useMemo(() => {
    return filtered.reduce(
      (acc, { costs }) => {
        acc.distanceKm = round2(acc.distanceKm + costs.distanceKm);
        acc.dieselLiters = round2(acc.dieselLiters + costs.dieselLiters);
        acc.dieselCost = round2(acc.dieselCost + costs.dieselCost);
        acc.driverAllowance = round2(acc.driverAllowance + costs.driverAllowance);
        acc.maintenanceCost = round2(acc.maintenanceCost + costs.maintenanceCost);
        acc.repairCost = round2(acc.repairCost + costs.repairCost);
        acc.otherExpense = round2(acc.otherExpense + costs.otherExpense);
        acc.totalCost = round2(acc.totalCost + costs.totalCost);
        acc.tripBudget = round2(acc.tripBudget + costs.tripBudget);
        return acc;
      },
      {
        distanceKm: 0,
        dieselLiters: 0,
        dieselCost: 0,
        driverAllowance: 0,
        maintenanceCost: 0,
        repairCost: 0,
        otherExpense: 0,
        totalCost: 0,
        tripBudget: 0,
      }
    );
  }, [filtered]);

  const avgCostPerKm = totals.distanceKm > 0 ? round2(totals.totalCost / totals.distanceKm) : 0;
  const maintAndRepairTotal = round2(totals.maintenanceCost + totals.repairCost);
  const trucksInMaint = useMemo(
    () => data.trucks.filter((t) => t.status === 'In maintenance'),
    [data.trucks]
  );

  const byTruck = useMemo(() => {
    const map = new Map<
      string,
      {
        truckId: string;
        plate: string;
        trips: number;
        distanceKm: number;
        dieselLiters: number;
        dieselCost: number;
        driverAllowance: number;
        maintenanceCost: number;
        repairCost: number;
        otherExpense: number;
        totalCost: number;
      }
    >();

    // Seed with all trucks so maintenance vehicles show even with 0 trips
    if (!statusFilter && !dateFrom && !dateTo) {
      data.trucks.forEach((t) => {
        if (truckFilter && t.id !== truckFilter) return;
        const q = query.trim().toLowerCase();
        if (q && !`${t.plate} ${t.type} ${t.make}`.toLowerCase().includes(q)) return;
        map.set(t.id, {
          truckId: t.id,
          plate: t.plate,
          trips: 0,
          distanceKm: 0,
          dieselLiters: 0,
          dieselCost: 0,
          driverAllowance: 0,
          maintenanceCost: 0,
          repairCost: 0,
          otherExpense: 0,
          totalCost: 0,
        });
      });
    }

    filtered.forEach(({ trip, costs }) => {
      const key = trip.truckId || trip.truckPlate || 'unassigned';
      const cur = map.get(key) || {
        truckId: trip.truckId,
        plate: trip.truckPlate || 'Unassigned',
        trips: 0,
        distanceKm: 0,
        dieselLiters: 0,
        dieselCost: 0,
        driverAllowance: 0,
        maintenanceCost: 0,
        repairCost: 0,
        otherExpense: 0,
        totalCost: 0,
      };
      cur.trips += 1;
      cur.distanceKm = round2(cur.distanceKm + costs.distanceKm);
      cur.dieselLiters = round2(cur.dieselLiters + costs.dieselLiters);
      cur.dieselCost = round2(cur.dieselCost + costs.dieselCost);
      cur.driverAllowance = round2(cur.driverAllowance + costs.driverAllowance);
      cur.maintenanceCost = round2(cur.maintenanceCost + costs.maintenanceCost);
      cur.repairCost = round2(cur.repairCost + costs.repairCost);
      cur.otherExpense = round2(cur.otherExpense + costs.otherExpense);
      cur.totalCost = round2(cur.totalCost + costs.totalCost);
      map.set(key, cur);
    });

    return Array.from(map.values()).sort((a, b) => b.totalCost - a.totalCost || a.plate.localeCompare(b.plate));
  }, [data.trucks, dateFrom, dateTo, filtered, query, statusFilter, truckFilter]);

  const sortedTrucks = useMemo(
    () => [...data.trucks].sort((a, b) => a.plate.localeCompare(b.plate)),
    [data.trucks]
  );

  const handleExportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (viewMode === 'trucks') {
      downloadCsv(
        `zain-al-nojoom-truck-maintenance-costs-${stamp}.csv`,
        [
          'Truck plate',
          'Trips',
          'Distance (km)',
          'Diesel (L)',
          `Diesel cost (${currency})`,
          `Driver allowance (${currency})`,
          `Maintenance (${currency})`,
          `Repair (${currency})`,
          `Other (${currency})`,
          `Total cost (${currency})`,
          `Avg cost/km (${currency})`,
        ],
        byTruck.map((row) => [
          row.plate,
          row.trips,
          row.distanceKm,
          row.dieselLiters,
          row.dieselCost,
          row.driverAllowance,
          row.maintenanceCost,
          row.repairCost,
          row.otherExpense,
          row.totalCost,
          row.distanceKm > 0 ? round2(row.totalCost / row.distanceKm) : 0,
        ])
      );
      showToast(`Exported ${byTruck.length} truck summaries to CSV.`);
      return;
    }

    downloadCsv(
      `zain-al-nojoom-maintenance-costs-${stamp}.csv`,
      [
        'Trip #',
        'Paybill #',
        'Date',
        'Status',
        'Truck',
        'Driver',
        'From',
        'To',
        'Distance (km)',
        'Fuel rate (L/km)',
        'Diesel (L)',
        'Diesel price/L',
        `Diesel cost (${currency})`,
        `Driver allowance (${currency})`,
        `Maintenance (${currency})`,
        `Repair (${currency})`,
        `Other (${currency})`,
        'Other note',
        `Total cost (${currency})`,
        `Advance / Budget (${currency})`,
        `Balance (${currency})`,
      ],
      filtered.map(({ trip, costs }) => [
        trip.tripNo,
        trip.paybillNo || '',
        fmtDate(new Date(trip.ts || Date.now()).toISOString().slice(0, 10)),
        trip.status,
        trip.truckPlate,
        trip.driverName,
        placeName(derived, trip.fromId, trip.fromName),
        placeName(derived, trip.toId, trip.toName),
        costs.distanceKm,
        costs.fuelRatePerKm,
        costs.dieselLiters,
        costs.dieselPricePerLiter,
        costs.dieselCost,
        costs.driverAllowance,
        costs.maintenanceCost,
        costs.repairCost,
        costs.otherExpense,
        trip.otherExpenseNote || '',
        costs.totalCost,
        costs.tripBudget,
        costs.tripBudget > 0 ? costs.balance : '',
      ])
    );
    showToast(`Exported ${filtered.length} trip cost records to CSV.`);
  };

  const handlePrintReport = () => {
    const parts: string[] = [];
    if (truckFilter) {
      const tr = data.trucks.find((t) => t.id === truckFilter);
      if (tr) parts.push(`Truck: ${tr.plate}`);
    }
    if (statusFilter) {
      const labelMap: Record<string, string> = {
        open: 'Open trips',
        has_maint: 'With maintenance / repair',
        over_budget: 'Over budget',
      };
      parts.push(`Filter: ${labelMap[statusFilter] || statusFilter}`);
    }
    if (query.trim()) parts.push(`Search: "${query.trim()}"`);
    if (dateFrom || dateTo) parts.push(`Dates: ${dateFrom || 'Any'} to ${dateTo || 'Any'}`);

    onPrint({
      type: 'report',
      kind: 'maintenance',
      rows: filtered.map(({ trip }) => trip) as unknown as Record<string, unknown>[],
      filterSummary: parts.length ? parts.join(' · ') : 'All trips — diesel, maintenance & costs',
    });
  };

  const hasFilters = Boolean(query || truckFilter || statusFilter || dateFrom || dateTo);

  return (
    <section className="space-y-4">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold uppercase tracking-[0.06em] leading-none">
            Maintenance & Costs
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-2)] tabular-nums">
            Diesel ({defaultFuelRate} L/km default), driver pay, maintenance, repairs, and trip expenses ·{' '}
            {filtered.length} {filtered.length === 1 ? 'trip' : 'trips'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintReport}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Printer size={14} />
            Print report
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={viewMode === 'trips' ? filtered.length === 0 : byTruck.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Download size={14} />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onNewTrip}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} />
            New trip
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 col-span-2 sm:col-span-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
            Total Trip Cost
          </span>
          <div className="mt-1.5 font-mono-tab text-xl font-bold text-[var(--ink)]">
            {fmtMoney(totals.totalCost, currency)}
          </div>
          <span className="mt-1 block text-[11px] text-[var(--ink-2)]">
            {filtered.length} {filtered.length === 1 ? 'trip' : 'trips'}
            {totals.tripBudget > 0 ? ` · Adv. ${fmtMoney(totals.tripBudget, currency)}` : ''}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
            <Fuel size={12} /> Diesel
          </span>
          <div className="mt-1.5 font-mono-tab text-xl font-bold text-[var(--ink)]">
            {fmtMoney(totals.dieselCost, currency)}
          </div>
          <span className="mt-1 block font-mono-tab text-[11px] text-[var(--ink-2)]">
            {totals.dieselLiters.toLocaleString('en-US', { maximumFractionDigits: 2 })} L total
          </span>
        </div>

        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
            <Wrench size={12} /> Maint. & Repair
          </span>
          <div className="mt-1.5 font-mono-tab text-xl font-bold text-[var(--warn)]">
            {fmtMoney(maintAndRepairTotal, currency)}
          </div>
          <span className="mt-1 block font-mono-tab text-[11px] text-[var(--ink-2)]">
            M: {totals.maintenanceCost.toFixed(0)} · R: {totals.repairCost.toFixed(0)}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
            Driver & Other
          </span>
          <div className="mt-1.5 font-mono-tab text-xl font-bold text-[var(--ink)]">
            {fmtMoney(round2(totals.driverAllowance + totals.otherExpense), currency)}
          </div>
          <span className="mt-1 block font-mono-tab text-[11px] text-[var(--ink-2)]">
            Drv: {totals.driverAllowance.toFixed(0)} · Oth: {totals.otherExpense.toFixed(0)}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
            Distance / Rate
          </span>
          <div className="mt-1.5 font-mono-tab text-xl font-bold text-[var(--ink)]">
            {totals.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 0 })} km
          </div>
          <span className="mt-1 block font-mono-tab text-[11px] text-[var(--ink-2)]">
            {totals.distanceKm > 0 ? `${fmtMoney(avgCostPerKm, currency)} / km` : 'No distance logged'}
          </span>
        </div>
      </div>

      {/* Trucks currently in maintenance banner (only shown if any exist) */}
      {trucksInMaint.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--warn)]/35 bg-[var(--warn-soft)] px-4 py-2.5 text-xs text-[var(--warn)]">
          <div className="flex items-center gap-2 font-medium">
            <Wrench size={14} className="shrink-0" />
            <span>
              {trucksInMaint.length} {trucksInMaint.length === 1 ? 'truck is' : 'trucks are'} currently marked <strong>In maintenance</strong>:{' '}
              {trucksInMaint.map((t) => t.plate).join(', ')}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setViewMode('trucks');
              setTruckFilter('');
              setStatusFilter('');
            }}
            className="font-semibold underline hover:opacity-80 cursor-pointer"
          >
            View by truck
          </button>
        </div>
      )}

      {/* Filter Bar + View Toggle */}
      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-2)]"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search trip #, truck plate, driver, route, note…"
              className="w-full rounded-md border border-[var(--line)] bg-[var(--bg)] pl-8 pr-3 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <select
            value={truckFilter}
            onChange={(e) => setTruckFilter(e.target.value)}
            aria-label="Filter by truck"
            className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All trucks</option>
            {sortedTrucks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.plate}
                {t.status === 'In maintenance' ? ' (In maintenance)' : ''}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter trips"
            className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="">All trips</option>
            <option value="has_maint">With maintenance or repair</option>
            <option value="over_budget">Over budget / advance</option>
            <option value="open">Open trips</option>
            <option value="Planned">Planned</option>
            <option value="Loaded">Loaded</option>
            <option value="On the way">On the way</option>
            <option value="Delivered">Delivered</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs focus:border-[var(--accent)] focus:outline-none"
          />

          {hasFilters && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setTruckFilter('');
                setStatusFilter('');
                setDateFrom('');
                setDateTo('');
              }}
              className="rounded-md border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--line)]">
          <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('trips')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'trips'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Route size={13} />
              By Trip ({filtered.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('trucks')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                viewMode === 'trucks'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <TruckIcon size={13} />
              By Truck ({byTruck.length})
            </button>
          </div>
          <span className="text-[11px] text-[var(--ink-2)]">
            Click any trip to update distance, diesel, maintenance, repair, or other costs.
          </span>
        </div>
      </div>

      {/* Table Area */}
      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
        {viewMode === 'trips' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--surface-2)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Trip / Date</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Truck / Driver</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Route</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Distance</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Diesel</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Driver Pay</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Maintenance</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Repair</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Other</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Total Cost</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-sm text-[var(--ink-2)]">
                      No trips match the current filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map(({ trip, costs }) => (
                    <tr
                      key={trip.id}
                      onClick={() => onEditTrip(trip)}
                      className="hover:bg-[var(--surface-2)]/50 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-mono-tab font-semibold text-[var(--ink)]">{trip.tripNo}</div>
                        <div className="text-[11px] text-[var(--ink-2)]">{fmtTs(trip.ts)}</div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className="inline-block rounded border border-[var(--ink)]/50 px-1.5 py-0.5 font-mono-tab text-[11px] font-bold">
                          {trip.truckPlate || '—'}
                        </span>
                        <div className="mt-0.5 text-[11px] text-[var(--ink-2)] truncate max-w-[140px]">
                          {trip.driverName || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-medium text-[var(--ink)]">{routeText(derived, trip)}</div>
                        <span className={`text-[11px] font-medium ${toneTextClass(statusTone(trip.status))}`}>
                          {trip.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        <div>{costs.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 1 })} km</div>
                        <div className="text-[10.5px] text-[var(--ink-2)]">{costs.fuelRatePerKm} L/km</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        <div className="font-medium text-[var(--ink)]">
                          {fmtMoney(costs.dieselCost, currency)}
                        </div>
                        <div className="text-[10.5px] text-[var(--ink-2)]">
                          {costs.dieselLiters.toLocaleString('en-US', { maximumFractionDigits: 1 })} L
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        {costs.driverAllowance > 0 ? fmtMoney(costs.driverAllowance, currency) : '—'}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-tab whitespace-nowrap ${
                          costs.maintenanceCost > 0 ? 'font-semibold text-[var(--warn)]' : 'text-[var(--ink-2)]'
                        }`}
                      >
                        {costs.maintenanceCost > 0 ? fmtMoney(costs.maintenanceCost, currency) : '—'}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-tab whitespace-nowrap ${
                          costs.repairCost > 0 ? 'font-semibold text-[var(--bad)]' : 'text-[var(--ink-2)]'
                        }`}
                      >
                        {costs.repairCost > 0 ? fmtMoney(costs.repairCost, currency) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        <div>{costs.otherExpense > 0 ? fmtMoney(costs.otherExpense, currency) : '—'}</div>
                        {trip.otherExpenseNote && (
                          <div className="text-[10.5px] text-[var(--ink-2)] truncate max-w-[110px] ml-auto">
                            {trip.otherExpenseNote}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        <div className="font-bold text-[var(--ink)]">
                          {fmtMoney(costs.totalCost, currency)}
                        </div>
                        {costs.tripBudget > 0 && (
                          <div
                            className={`text-[10.5px] font-medium ${
                              costs.balance >= 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                            }`}
                          >
                            {costs.balance >= 0 ? 'Bal' : 'Over'} {fmtMoney(Math.abs(costs.balance), currency)}
                          </div>
                        )}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTrip(trip)}
                            title="Edit trip costs"
                            className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            <Pencil size={12} />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onPrint({ type: 'paybill', trip })}
                            title="Print driver paybill / invoice"
                            className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-2 py-1 text-[11px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                          >
                            <Receipt size={12} />
                            Paybill
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filtered.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-[var(--line)] bg-[var(--surface-2)] font-mono-tab font-bold text-[var(--ink)]">
                    <td colSpan={3} className="px-3 py-2.5 font-sans text-xs uppercase tracking-wider">
                      Totals ({filtered.length} {filtered.length === 1 ? 'trip' : 'trips'})
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {totals.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 1 })} km
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div>{fmtMoney(totals.dieselCost, currency)}</div>
                      <div className="text-[10.5px] font-normal text-[var(--ink-2)]">
                        {totals.dieselLiters.toLocaleString('en-US', { maximumFractionDigits: 1 })} L
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {fmtMoney(totals.driverAllowance, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-[var(--warn)]">
                      {fmtMoney(totals.maintenanceCost, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-[var(--bad)]">
                      {fmtMoney(totals.repairCost, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {fmtMoney(totals.otherExpense, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {fmtMoney(totals.totalCost, currency)}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--surface-2)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Truck</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Status</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Trips</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Distance</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Diesel</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Driver Pay</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Maintenance</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Repair</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Other</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Total Cost</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Cost / km</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {byTruck.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="px-4 py-10 text-center text-sm text-[var(--ink-2)]">
                      No trucks match the current filters.
                    </td>
                  </tr>
                ) : (
                  byTruck.map((row) => {
                    const truckObj = data.trucks.find((t) => t.id === row.truckId);
                    const info = truckObj ? truckInfo(truckObj, derived) : null;
                    const cpk = row.distanceKm > 0 ? round2(row.totalCost / row.distanceKm) : 0;
                    return (
                      <tr
                        key={row.truckId || row.plate}
                        className="hover:bg-[var(--surface-2)]/50 transition-colors"
                      >
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="inline-block rounded border border-[var(--ink)]/50 px-1.5 py-0.5 font-mono-tab text-[11px] font-bold">
                            {row.plate}
                          </span>
                          {truckObj?.make && (
                            <div className="mt-0.5 text-[11px] text-[var(--ink-2)]">{truckObj.make}</div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {info ? (
                            <span className={`font-medium ${toneTextClass(info.tone)}`}>{info.s}</span>
                          ) : (
                            <span className="text-[var(--ink-2)]">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tab">{row.trips}</td>
                        <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                          {row.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 1 })} km
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                          <div className="font-medium">{fmtMoney(row.dieselCost, currency)}</div>
                          <div className="text-[10.5px] text-[var(--ink-2)]">
                            {row.dieselLiters.toLocaleString('en-US', { maximumFractionDigits: 1 })} L
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                          {row.driverAllowance > 0 ? fmtMoney(row.driverAllowance, currency) : '—'}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono-tab whitespace-nowrap ${
                            row.maintenanceCost > 0 ? 'font-semibold text-[var(--warn)]' : 'text-[var(--ink-2)]'
                          }`}
                        >
                          {row.maintenanceCost > 0 ? fmtMoney(row.maintenanceCost, currency) : '—'}
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono-tab whitespace-nowrap ${
                            row.repairCost > 0 ? 'font-semibold text-[var(--bad)]' : 'text-[var(--ink-2)]'
                          }`}
                        >
                          {row.repairCost > 0 ? fmtMoney(row.repairCost, currency) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                          {row.otherExpense > 0 ? fmtMoney(row.otherExpense, currency) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tab font-bold whitespace-nowrap">
                          {fmtMoney(row.totalCost, currency)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap text-[var(--ink-2)]">
                          {cpk > 0 ? fmtMoney(cpk, currency) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {row.truckId && (
                              <button
                                type="button"
                                onClick={() => {
                                  setTruckFilter(row.truckId);
                                  setViewMode('trips');
                                }}
                                className="rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                              >
                                Trips
                              </button>
                            )}
                            {truckObj && (
                              <button
                                type="button"
                                onClick={() => onPrint({ type: 'truck', truck: truckObj })}
                                className="rounded border border-[var(--line)] p-1 text-[var(--ink-2)] hover:text-[var(--ink)] hover:bg-[var(--surface-2)] cursor-pointer"
                                title="Print truck sheet"
                              >
                                <Printer size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              {byTruck.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-[var(--line)] bg-[var(--surface-2)] font-mono-tab font-bold text-[var(--ink)]">
                    <td colSpan={2} className="px-3 py-2.5 font-sans text-xs uppercase tracking-wider">
                      Fleet Totals
                    </td>
                    <td className="px-3 py-2.5 text-right">{filtered.length}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {totals.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 1 })} km
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <div>{fmtMoney(totals.dieselCost, currency)}</div>
                      <div className="text-[10.5px] font-normal text-[var(--ink-2)]">
                        {totals.dieselLiters.toLocaleString('en-US', { maximumFractionDigits: 1 })} L
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {fmtMoney(totals.driverAllowance, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-[var(--warn)]">
                      {fmtMoney(totals.maintenanceCost, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-[var(--bad)]">
                      {fmtMoney(totals.repairCost, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {fmtMoney(totals.otherExpense, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {fmtMoney(totals.totalCost, currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-[var(--ink-2)]">
                      {avgCostPerKm > 0 ? fmtMoney(avgCostPerKm, currency) : '—'}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>
    </section>
  );
};
