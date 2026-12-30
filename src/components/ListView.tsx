import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Download, ExternalLink, FileText, MapPin, Phone, Plus, Printer, Receipt, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  computeTripTotalRevenue,
  DEFAULT_CURRENCY,
  downloadCsv,
  driverInfo,
  dwell,
  expiryMeta,
  fmtCont,
  fmtDate,
  fmtDT,
  fmtMoney,
  fmtTs,
  matchesSearch,
  NEXT_LABEL,
  NEXT_STATUS,
  OPEN_STATUSES,
  placeName,
  placeStats,
  routeText,
  sinceTs,
  statusTone,
  truckInfo,
} from '../lib/fleet';
import {
  CollectionKey,
  Container,
  Driver,
  EntityCollectionKey,
  Place,
  PrintTarget,
  Trip,
  Truck,
} from '../types';

interface ListViewProps {
  kind: Exclude<CollectionKey, 'ledger' | 'documents'>;
  onAdd: (kind: EntityCollectionKey) => void;
  onEdit: (kind: EntityCollectionKey, id: string) => void;
  onNewTrip: (opts?: { truckId?: string; driverId?: string; contId?: string }) => void;
  onEditTrip: (trip: Trip) => void;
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

const ExpiryCell: React.FC<{ date?: string }> = ({ date }) => {
  if (!date) return <span className="text-[var(--ink-2)]">—</span>;
  const meta = expiryMeta(date);
  return (
    <div className="whitespace-nowrap">
      <span className="font-mono-tab text-xs">{fmtDate(date)}</span>
      {meta.text && (
        <span
          className={`block text-[11px] font-medium ${
            meta.tone === 'bad' ? 'text-[var(--bad)]' : 'text-[var(--warn)]'
          }`}
        >
          {meta.text}
        </span>
      )}
    </div>
  );
};

export const ListView: React.FC<ListViewProps> = ({
  kind,
  onAdd,
  onEdit,
  onNewTrip,
  onEditTrip,
  onPrint,
}) => {
  const { data, derived, ready, advanceTrip, addDefaultPlaces, showToast } = useFleet();
  const { branding } = useAuth();
  const currency = branding.currency || DEFAULT_CURRENCY;
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [placeFilter, setPlaceFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [limitCount, setLimitCount] = useState(100);
  const [copiedMapId, setCopiedMapId] = useState('');

  const safeMapHref = (raw?: string) => {
    const trimmed = (raw || '').trim();
    return /^https?:\/\//i.test(trimmed) ? trimmed : null;
  };

  const handleCopyMap = async (p: Place) => {
    const text = p.mapUrl || p.address || p.name;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMapId(p.id);
      showToast('Location link copied.');
      window.setTimeout(() => setCopiedMapId(''), 1500);
    } catch {
      showToast('Could not copy link.', 'bad');
    }
  };

  // Reset filters when switching tabs
  React.useEffect(() => {
    setQuery('');
    setStatusFilter('');
    setPlaceFilter('');
    setDateFrom('');
    setDateTo('');
    setLimitCount(100);
  }, [kind]);

  const config = useMemo(() => {
    switch (kind) {
      case 'trips':
        return {
          title: 'Trips',
          noun: 'trips',
          addLabel: 'New trip',
          placeholder: 'Search trip, plate, driver, city, container, customer',
          filters: [
            ['', 'All trips'],
            ['open', 'Open trips'],
            ['Planned', 'Planned'],
            ['Loaded', 'Loaded'],
            ['On the way', 'On the way'],
            ['Delivered', 'Delivered'],
            ['Cancelled', 'Cancelled'],
          ],
        };
      case 'trucks':
        return {
          title: 'Trucks',
          noun: 'trucks',
          addLabel: 'Add truck',
          placeholder: 'Search plate, city, make, driver',
          filters: [
            ['', 'All trucks'],
            ['On the way', 'On the way'],
            ['Loaded', 'Loaded'],
            ['standing', 'Standing or assigned'],
            ['Maintenance', 'In maintenance or out of service'],
          ],
        };
      case 'drivers':
        return {
          title: 'Drivers',
          noun: 'drivers',
          addLabel: 'Add driver',
          placeholder: 'Search name, Iqama, phone, licence',
          filters: [
            ['', 'All drivers'],
            ['Available', 'Available'],
            ['trip', 'On a trip'],
            ['na', 'On leave or inactive'],
          ],
        };
      case 'containers':
        return {
          title: 'Containers',
          noun: 'containers',
          addLabel: 'Add container',
          placeholder: 'Search container number, shipping line, city',
          filters: [
            ['', 'All containers'],
            ['open', 'On an open trip'],
            ['Delivered', 'Delivered'],
            ['none', 'No trip yet'],
          ],
        };
      case 'places':
        return {
          title: 'Places & Locations',
          noun: 'locations',
          addLabel: 'Add location',
          placeholder: 'Search customer, city, address, contact, phone, shared by',
          filters: [
            ['', 'All locations'],
            ['Customer site', 'Customer sites'],
            ['Warehouse', 'Warehouses & yards'],
            ['hasMap', 'With Google Maps link'],
            ['standing', 'With trucks standing'],
            ['Port', 'Ports and dry ports'],
            ['City', 'Cities'],
          ],
        };
    }
  }, [kind]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const byAlpha = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

    if (kind === 'trips') {
      const driversById: Record<string, Driver> = {};
      data.drivers.forEach((d) => {
        driversById[d.id] = d;
      });
      const trucksById: Record<string, Truck> = {};
      data.trucks.forEach((t) => {
        trucksById[t.id] = t;
      });
      return [...data.trips]
        .filter((m) => {
          if (statusFilter === 'open' && !OPEN_STATUSES.includes(m.status)) return false;
          if (statusFilter && statusFilter !== 'open' && m.status !== statusFilter) return false;
          if (placeFilter && m.fromId !== placeFilter && m.toId !== placeFilter) return false;
          if (dateFrom && m.ts < new Date(`${dateFrom}T00:00:00`).getTime()) return false;
          if (dateTo && m.ts > new Date(`${dateTo}T23:59:59.999`).getTime()) return false;
          if (q) {
            const dr = driversById[m.driverId];
            const tr = trucksById[m.truckId];
            if (
              !matchesSearch(q, [
                m.tripNo,
                m.jobNo,
                m.paybillNo,
                m.status,
                m.truckPlate,
                tr?.make,
                tr?.type,
                tr?.trailer,
                m.driverName,
                dr?.phone,
                dr?.iqama,
                dr?.licenseNo,
                m.containerNo,
                fmtCont(m.containerNo),
                m.customer,
                m.customerPaymentMethod,
                m.customerPaymentStatus,
                m.customerPaymentRef,
                m.driverPaymentMethod,
                m.driverPaymentStatus,
                m.cargo,
                m.reference,
                placeName(derived, m.fromId, m.fromName),
                m.via,
                placeName(derived, m.toId, m.toName),
                m.tripType,
                m.kmOilChange,
                m.secondaryContainerNo,
                m.secondaryCustomer,
                m.secondaryCargo,
                m.secondaryReference,
                m.secondaryFrom,
                m.secondaryTo,
                m.otherExpenseNote,
                m.notes,
              ])
            ) {
              return false;
            }
          }
          return true;
        })
        .sort((a, b) => b.ts - a.ts);
    }

    if (kind === 'trucks') {
      return [...data.trucks]
        .filter((t) => {
          const info = truckInfo(t, derived);
          if (statusFilter === 'standing' && info.s !== 'Standing' && info.s !== 'Assigned')
            return false;
          if (
            statusFilter === 'Maintenance' &&
            info.s !== 'Maintenance' &&
            info.s !== 'Out of service'
          )
            return false;
          if (
            statusFilter &&
            statusFilter !== 'standing' &&
            statusFilter !== 'Maintenance' &&
            info.s !== statusFilter
          )
            return false;
          if (q) {
            if (
              !matchesSearch(q, [
                t.plate,
                t.type,
                t.make,
                t.year,
                t.trailer,
                t.status,
                info.s,
                info.where,
                info.trip?.driverName || '',
                t.istimara,
                t.fahas,
                t.notes,
              ])
            ) {
              return false;
            }
          }
          return true;
        })
        .sort((a, b) => byAlpha(a.plate, b.plate));
    }

    if (kind === 'drivers') {
      return [...data.drivers]
        .filter((d) => {
          const info = driverInfo(d, derived);
          if (
            statusFilter === 'trip' &&
            info.s !== 'On the way' &&
            info.s !== 'Loaded' &&
            info.s !== 'Assigned'
          )
            return false;
          if (statusFilter === 'na' && (!d.status || d.status === 'Active')) return false;
          if (statusFilter && statusFilter !== 'trip' && statusFilter !== 'na' && info.s !== statusFilter)
            return false;
          if (q) {
            if (
              !matchesSearch(q, [
                d.name,
                d.iqama,
                d.nationality,
                d.phone,
                d.licenseNo,
                d.status,
                info.s,
                d.notes,
              ])
            ) {
              return false;
            }
          }
          return true;
        })
        .sort((a, b) => byAlpha(a.name, b.name));
    }

    if (kind === 'containers') {
      return [...data.containers]
        .filter((c) => {
          const last = derived.lastTripCont[c.id];
          if (statusFilter === 'open' && (!last || !OPEN_STATUSES.includes(last.status)))
            return false;
          if (statusFilter === 'Delivered' && (!last || last.status !== 'Delivered')) return false;
          if (statusFilter === 'none' && last) return false;
          if (q) {
            if (
              !matchesSearch(q, [
                c.number,
                fmtCont(c.number),
                c.size,
                c.type,
                c.line,
                last ? `${last.status} ${routeText(derived, last)} ${last.truckPlate} ${last.driverName}` : '',
                c.notes,
              ])
            ) {
              return false;
            }
          }
          return true;
        })
        .sort((a, b) => byAlpha(a.number, b.number));
    }

    return [...data.places]
      .filter((p) => {
        if (statusFilter === 'standing' && placeStats(p.id, data, derived).standing <= 0)
          return false;
        if (statusFilter === 'hasMap' && !safeMapHref(p.mapUrl)) return false;
        if (statusFilter === 'Port' && p.type !== 'Port' && p.type !== 'Dry port') return false;
        if (statusFilter === 'City' && p.type !== 'City') return false;
        if (statusFilter === 'Customer site' && p.type !== 'Customer site') return false;
        if (statusFilter === 'Warehouse' && p.type !== 'Warehouse') return false;
        if (q) {
          if (
            !matchesSearch(q, [
              p.name,
              p.region,
              p.type,
              p.customerName,
              p.contactPerson,
              p.phone,
              p.address,
              p.mapUrl,
              p.sharedBy,
              p.notes,
            ])
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => byAlpha(a.name, b.name));
  }, [data, dateFrom, dateTo, derived, kind, placeFilter, query, statusFilter]);

  const totalCount = data[kind].length;
  const shownRows = kind === 'trips' ? filteredRows.slice(0, limitCount) : filteredRows;

  const handleExportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (kind === 'trips') {
      downloadCsv(
        `zain-al-nojoom-trips-${stamp}.csv`,
        [
          'Trip number', 'Trip type', 'Status', 'Truck plate', 'Driver', 'Customer', 'Cargo',
          'Container', 'From', 'Via', 'To', 'Reference', 'KM / Oil Change',
          '2nd Container', '2nd Customer', '2nd Cargo', '2nd Route', '2nd Ref', '2nd Payment',
          'Distance (km)', 'Fuel rate (L/km)',
          'Diesel (L)', 'Diesel price/L', 'Diesel cost', 'Driver allowance',
          'Maintenance cost', 'Repair cost', 'Other expense', 'Other note',
          'Total cost', 'Primary Payment', 'Total Payment', 'Trip budget/advance', 'Created', 'Loaded at',
          'Departed at', 'Delivered at', 'Remarks',
        ],
        (filteredRows as Trip[]).map((m) => [
          m.tripNo, m.tripType || 'One-way', m.status, m.truckPlate, m.driverName, m.customer, m.cargo,
          m.containerNo, placeName(derived, m.fromId, m.fromName), m.via || '',
          placeName(derived, m.toId, m.toName), m.reference, m.kmOilChange || '',
          m.secondaryEnabled ? m.secondaryContainerNo || '' : '',
          m.secondaryEnabled ? m.secondaryCustomer || '' : '',
          m.secondaryEnabled ? m.secondaryCargo || '' : '',
          m.secondaryEnabled && (m.secondaryFrom || m.secondaryTo) ? `${m.secondaryFrom || ''} → ${m.secondaryTo || ''}` : '',
          m.secondaryEnabled ? m.secondaryReference || '' : '',
          m.secondaryEnabled ? m.secondarySaleAmount ?? 0 : 0,
          m.distanceKm ?? 0, m.fuelRatePerKm ?? 0.69, m.dieselLiters ?? 0,
          m.dieselPricePerLiter ?? 0, m.dieselCost ?? 0, m.driverAllowance ?? 0,
          m.maintenanceCost ?? 0, m.repairCost ?? 0, m.otherExpense ?? 0,
          m.otherExpenseNote || '', m.totalCost ?? 0, m.saleAmount ?? 0,
          computeTripTotalRevenue(m), m.tripBudget ?? 0,
          fmtDT(m.ts), fmtDT(m.loadedAt), fmtDT(m.departedAt), fmtDT(m.deliveredAt), m.notes,
        ])
      );
    } else if (kind === 'trucks') {
      downloadCsv(
        `zain-al-nojoom-trucks-${stamp}.csv`,
        ['Plate', 'Type', 'Make', 'Year', 'Trailer', 'Status', 'Where', 'Driver', 'Istimara expiry', 'Fahas expiry', 'Notes'],
        (filteredRows as Truck[]).map((t) => {
          const i = truckInfo(t, derived);
          return [t.plate, t.type, t.make, t.year, t.trailer, i.s, i.where, i.trip?.driverName || '', t.istimara, t.fahas, t.notes];
        })
      );
    } else if (kind === 'drivers') {
      downloadCsv(
        `zain-al-nojoom-drivers-${stamp}.csv`,
        ['Name', 'Iqama or ID', 'Nationality', 'Mobile', 'Licence number', 'Licence expiry', 'Iqama expiry', 'Status', 'Notes'],
        (filteredRows as Driver[]).map((d) => [
          d.name, d.iqama, d.nationality, d.phone, d.licenseNo, d.licenseExpiry,
          d.iqamaExpiry, driverInfo(d, derived).s, d.notes,
        ])
      );
    } else if (kind === 'containers') {
      downloadCsv(
        `zain-al-nojoom-containers-${stamp}.csv`,
        ['Container', 'Size', 'Type', 'Shipping line', 'Status', 'Last trip', 'Notes'],
        (filteredRows as Container[]).map((c) => {
          const m = derived.lastTripCont[c.id];
          return [c.number, c.size, c.type, c.line, m ? m.status : '', m ? routeText(derived, m) : '', c.notes];
        })
      );
    } else {
      downloadCsv(
        `zain-al-nojoom-places-${stamp}.csv`,
        ['Location', 'Type', 'Region', 'Customer', 'Contact Person', 'Phone', 'Address', 'Google Maps Link', 'Shared By', 'Trucks standing', 'Trucks heading there', 'Trips from', 'Trips to', 'Notes'],
        (filteredRows as Place[]).map((p) => {
          const s = placeStats(p.id, data, derived);
          return [
            p.name, p.type, p.region, p.customerName || '', p.contactPerson || '', p.phone || '',
            p.address || '', p.mapUrl || '', p.sharedBy || '', s.standing, s.heading, s.from, s.to, p.notes,
          ];
        })
      );
    }
    showToast(`Exported ${filteredRows.length} ${config.noun} to CSV.`);
  };

  const handlePrintReport = () => {
    const summaryParts: string[] = [];
    if (statusFilter) summaryParts.push(`Status: ${statusFilter}`);
    if (placeFilter && derived.placesById[placeFilter]) {
      summaryParts.push(`City: ${derived.placesById[placeFilter].name}`);
    }
    if (query.trim()) summaryParts.push(`Search: "${query.trim()}"`);
    if (dateFrom || dateTo) summaryParts.push(`Dates: ${dateFrom || 'Any'} to ${dateTo || 'Any'}`);
    onPrint({
      type: 'report',
      kind,
      rows: filteredRows as unknown as Record<string, unknown>[],
      filterSummary: summaryParts.length ? summaryParts.join(' · ') : 'All records',
    });
  };

  return (
    <section className="space-y-4">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold uppercase tracking-[0.06em] leading-none">
            {config.title}
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-2)] tabular-nums">
            {filteredRows.length === totalCount
              ? `${totalCount} ${config.noun}`
              : `${filteredRows.length} of ${totalCount} ${config.noun}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {filteredRows.length > 0 && (
            <>
              <button
                type="button"
                onClick={handlePrintReport}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
              >
                <Printer size={14} />
                Print report
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
              >
                <Download size={14} />
                Export CSV
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => (kind === 'trips' ? onNewTrip() : onAdd(kind))}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
          >
            <Plus size={14} />
            {config.addLabel}
          </button>
        </div>
      </div>

      {/* Filters bar */}
      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[210px]">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-2)]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimitCount(100);
            }}
            placeholder={config.placeholder}
            aria-label="Search records"
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] py-2 pl-9 pr-3 text-sm focus:border-[var(--accent)] focus:outline-none"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setLimitCount(100);
          }}
          aria-label="Filter by status"
          className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
        >
          {config.filters.map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>

        {kind === 'trips' && (
          <>
            <select
              value={placeFilter}
              onChange={(e) => {
                setPlaceFilter(e.target.value);
                setLimitCount(100);
              }}
              aria-label="Filter by city"
              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            >
              <option value="">Any city</option>
              {[...data.places]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="From date"
              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="To date"
              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm focus:border-[var(--accent)] focus:outline-none"
            />
          </>
        )}
      </div>

      {/* Data Table */}
      {!ready ? (
        <div className="h-64 rounded-lg border border-[var(--line)] bg-[var(--surface)] animate-pulse" />
      ) : filteredRows.length === 0 ? (
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-6 py-12 text-center">
          <p className="text-sm text-[var(--ink-2)]">
            {totalCount > 0
              ? `No ${config.noun} match these filters.`
              : `No ${config.noun} recorded yet.`}
          </p>
          {kind === 'places' && totalCount === 0 && (
            <button
              type="button"
              onClick={() =>
                void addDefaultPlaces().then((n) => showToast(`${n} Saudi cities and ports added.`))
              }
              className="mt-3 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] cursor-pointer"
            >
              Add main Saudi cities
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)]">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--line)] bg-[var(--surface-2)] text-left font-display text-xs font-semibold uppercase tracking-[0.07em] text-[var(--ink-2)]">
                {kind === 'trips' && (
                  <>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Trip</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Truck</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Driver</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Route</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Load</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Distance / Cost</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Payment</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Status</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Updated</th>
                    <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                  </>
                )}
                {kind === 'trucks' && (
                  <>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Plate</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Type</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Status</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Where</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Driver</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Istimara</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Fahas</th>
                    <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                  </>
                )}
                {kind === 'drivers' && (
                  <>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Name</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Iqama / ID</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Mobile</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Licence expiry</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Iqama expiry</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Status</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Current trip</th>
                    <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                  </>
                )}
                {kind === 'containers' && (
                  <>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Container</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Size</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Type</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Shipping line</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Status</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Last trip</th>
                    <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                  </>
                )}
                {kind === 'places' && (
                  <>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Location</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Customer / Contact</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Address / Details</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap">Google Maps</th>
                    <th className="px-3.5 py-2.5 whitespace-nowrap text-right">Standing / Trips</th>
                    <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Actions</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--line)]">
              {kind === 'trips' &&
                (shownRows as Trip[]).map((m) => (
                  <tr key={m.id} className="hover:bg-[var(--surface-2)]/50 transition-colors">
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="font-mono-tab text-xs font-medium">{m.tripNo || '—'}</span>
                      <span className="block text-xs text-[var(--ink-2)]">{fmtTs(m.ts)}</span>
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="plate-badge">{m.truckPlate}</span>
                    </td>
                    <td className="px-3.5 py-2.5">{m.driverName || '—'}</td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 font-medium">
                        {placeName(derived, m.fromId, m.fromName) || '?'}
                        {m.via ? (
                          <>
                            <ArrowRight size={12} className="text-[var(--ink-2)]" />
                            <span className="text-[var(--ink-2)]">{m.via}</span>
                          </>
                        ) : null}
                        <ArrowRight size={12} className="text-[var(--ink-2)]" />
                        {placeName(derived, m.toId, m.toName) || '?'}
                      </span>
                      <span className="mt-0.5 block text-[11px] font-mono-tab text-[var(--ink-2)]">
                        {m.tripType === 'Round trip' ? 'RT · Round trip' : 'OW · One-way'}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      {m.containerNo && (
                        <span className="font-mono-tab text-xs block">{fmtCont(m.containerNo)}</span>
                      )}
                      {(m.cargo || m.customer) ? (
                        <span className="text-xs text-[var(--ink-2)] block">
                          {[m.cargo, m.customer].filter(Boolean).join(' · ')}
                        </span>
                      ) : !m.containerNo ? (
                        <span className="text-[var(--ink-2)]">—</span>
                      ) : null}
                      {m.secondaryEnabled && (
                        <span className="mt-0.5 block font-mono-tab text-[11px] text-[var(--accent)]">
                          + 2nd: {[m.secondaryContainerNo, m.secondaryCustomer, m.secondaryFrom || m.secondaryTo ? `${m.secondaryFrom || '?'}→${m.secondaryTo || '?'}` : ''].filter(Boolean).join(' · ') || 'Combined'}
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {(m.distanceKm || m.totalCost) ? (
                        <div className="font-mono-tab text-xs">
                          <span className="block font-semibold text-[var(--ink)]">
                            {fmtMoney(m.totalCost || 0, currency)}
                          </span>
                          <span className="block text-[11px] text-[var(--ink-2)]">
                            {m.distanceKm ? `${m.distanceKm} km · ${m.dieselLiters || 0} L` : 'No distance'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[var(--ink-2)] text-xs">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      {computeTripTotalRevenue(m) > 0 ? (
                        <div className="font-mono-tab text-xs">
                          <span className="block font-semibold text-[var(--ok)]">
                            {fmtMoney(computeTripTotalRevenue(m), currency)}
                          </span>
                          <span className="block text-[11px] text-[var(--ink-2)]">
                            {m.customerPaymentMethod
                              ? `${m.customerPaymentMethod}${m.customerPaymentStatus ? ` · ${m.customerPaymentStatus}` : ''}`
                              : m.secondaryEnabled && (m.secondarySaleAmount || 0) > 0
                                ? 'Combined'
                                : 'Customer'}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[var(--ink-2)] text-xs">—</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className={`font-display text-sm font-semibold uppercase tracking-wide ${toneTextClass(statusTone(m.status))}`}>
                        {m.status}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 text-xs whitespace-nowrap text-[var(--ink-2)]">
                      {m.status === 'Delivered'
                        ? fmtTs(m.deliveredAt || m.ts)
                        : OPEN_STATUSES.includes(m.status)
                          ? `${dwell(sinceTs(m))} in status`
                          : '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {NEXT_STATUS[m.status] && (
                          <button
                            type="button"
                            onClick={() => void advanceTrip(m.id)}
                            className="rounded bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                          >
                            {NEXT_LABEL[m.status]}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onPrint({ type: 'paybill', trip: m })}
                          className="rounded border border-[var(--line)] p-1.5 text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                          title="Print driver paybill (excludes customer payment)"
                        >
                          <Receipt size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrint({ type: 'invoice', trip: m })}
                          className="rounded border border-[var(--line)] p-1.5 text-[var(--ok)] hover:bg-[var(--surface-2)] cursor-pointer"
                          title="Print customer payment invoice (excludes internal costs)"
                        >
                          <FileText size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onPrint({ type: 'trip', trip: m })}
                          className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
                          title="Print trip manifest"
                        >
                          <Printer size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditTrip(m)}
                          className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

              {kind === 'trucks' &&
                (shownRows as Truck[]).map((t) => {
                  const info = truckInfo(t, derived);
                  return (
                    <tr key={t.id} className="hover:bg-[var(--surface-2)]/50 transition-colors">
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className="plate-badge">{t.plate}</span>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">{t.type || '—'}</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className={`font-display text-sm font-semibold uppercase tracking-wide ${toneTextClass(info.tone)}`}>
                          {info.s}
                        </span>
                        {info.since > 0 && (info.s === 'On the way' || info.s === 'Loaded' || info.s === 'Standing') && (
                          <span className="block text-[11px] text-[var(--ink-2)] font-mono-tab">
                            {dwell(info.since)}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5">
                        {info.trip && (info.s === 'On the way' || info.s === 'Loaded')
                          ? routeText(derived, info.trip)
                          : info.where}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">{info.trip?.driverName || '—'}</td>
                      <td className="px-3.5 py-2.5"><ExpiryCell date={t.istimara} /></td>
                      <td className="px-3.5 py-2.5"><ExpiryCell date={t.fahas} /></td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {(info.s === 'Standing' || info.s === 'Assigned') && (
                            <button
                              type="button"
                              onClick={() => onNewTrip({ truckId: t.id })}
                              className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                            >
                              New trip
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onPrint({ type: 'truck', truck: t })}
                            className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
                            title="Print truck sheet"
                          >
                            <Printer size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit('trucks', t.id)}
                            className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {kind === 'drivers' &&
                (shownRows as Driver[]).map((d) => {
                  const info = driverInfo(d, derived);
                  return (
                    <tr key={d.id} className="hover:bg-[var(--surface-2)]/50 transition-colors">
                      <td className="px-3.5 py-2.5">
                        <span className="font-medium block">{d.name}</span>
                        {d.nationality && (
                          <span className="text-xs text-[var(--ink-2)]">{d.nationality}</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono-tab text-xs whitespace-nowrap">{d.iqama || '—'}</td>
                      <td className="px-3.5 py-2.5 font-mono-tab text-xs whitespace-nowrap">{d.phone || '—'}</td>
                      <td className="px-3.5 py-2.5"><ExpiryCell date={d.licenseExpiry} /></td>
                      <td className="px-3.5 py-2.5"><ExpiryCell date={d.iqamaExpiry} /></td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        <span className={`font-display text-sm font-semibold uppercase tracking-wide ${toneTextClass(info.tone)}`}>
                          {info.s}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        {info.trip ? (
                          <div className="flex items-center gap-2">
                            <span className="plate-badge">{info.trip.truckPlate}</span>
                            <span className="text-xs text-[var(--ink-2)]">{routeText(derived, info.trip)}</span>
                          </div>
                        ) : (
                          <span className="text-[var(--ink-2)]">—</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {info.s === 'Available' && (
                            <button
                              type="button"
                              onClick={() => onNewTrip({ driverId: d.id })}
                              className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                            >
                              New trip
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onPrint({ type: 'driver', driver: d })}
                            className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
                            title="Print driver details & trip log"
                          >
                            <Printer size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit('drivers', d.id)}
                            className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {kind === 'containers' &&
                (shownRows as Container[]).map((c) => {
                  const last = derived.lastTripCont[c.id];
                  return (
                    <tr key={c.id} className="hover:bg-[var(--surface-2)]/50 transition-colors">
                      <td className="px-3.5 py-2.5 font-mono-tab text-xs font-medium whitespace-nowrap">
                        {fmtCont(c.number)}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">{c.size || '—'}</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">{c.type || '—'}</td>
                      <td className="px-3.5 py-2.5">{c.line || '—'}</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        {last ? (
                          <span className={`font-display text-sm font-semibold uppercase tracking-wide ${toneTextClass(statusTone(last.status))}`}>
                            {last.status}
                          </span>
                        ) : (
                          <span className="text-[var(--ink-2)] text-xs">No trip yet</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        {last ? (
                          <div>
                            <span className="text-xs font-medium block">{routeText(derived, last)}</span>
                            <span className="text-xs text-[var(--ink-2)] font-mono-tab">
                              {last.truckPlate} · {fmtTs(sinceTs(last))}
                            </span>
                          </div>
                        ) : (
                          <span className="text-[var(--ink-2)]">—</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {(!last || !OPEN_STATUSES.includes(last.status)) && (
                            <button
                              type="button"
                              onClick={() => onNewTrip({ contId: c.id })}
                              className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                            >
                              New trip
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onPrint({ type: 'container', container: c })}
                            className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
                            title="Print container sheet"
                          >
                            <Printer size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEdit('containers', c.id)}
                            className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {kind === 'places' &&
                (shownRows as Place[]).map((p) => {
                  const s = placeStats(p.id, data, derived);
                  const mapHref = safeMapHref(p.mapUrl);
                  return (
                    <tr key={p.id} className="hover:bg-[var(--surface-2)]/50 transition-colors">
                      <td className="px-3.5 py-2.5">
                        <span className="font-medium block">{p.name}</span>
                        <span className="block text-[11px] text-[var(--ink-2)]">
                          {[p.type || 'City', p.region].filter(Boolean).join(' · ')}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-xs">
                        {p.customerName ? <span className="font-medium block">{p.customerName}</span> : null}
                        {p.contactPerson ? <span className="block text-[var(--ink-2)]">{p.contactPerson}</span> : null}
                        {p.phone ? (
                          <a
                            href={`tel:${p.phone.replace(/\s+/g, '')}`}
                            className="inline-flex items-center gap-1 font-mono-tab text-[var(--accent)] hover:underline"
                          >
                            <Phone size={11} />
                            {p.phone}
                          </a>
                        ) : !p.customerName && !p.contactPerson ? (
                          <span className="text-[var(--ink-2)]">—</span>
                        ) : null}
                      </td>
                      <td className="px-3.5 py-2.5 text-xs max-w-[260px]">
                        {p.address ? (
                          <span className="block text-[var(--ink)]">{p.address}</span>
                        ) : p.notes ? (
                          <span className="block text-[var(--ink-2)] line-clamp-2">{p.notes}</span>
                        ) : (
                          <span className="text-[var(--ink-2)]">—</span>
                        )}
                        {p.sharedBy && (
                          <span className="mt-0.5 block text-[11px] text-[var(--ink-2)]">
                            From: {p.sharedBy}
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap">
                        {mapHref ? (
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={mapHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--accent)] hover:opacity-85"
                            >
                              <MapPin size={12} />
                              Open Map
                              <ExternalLink size={10} />
                            </a>
                            <button
                              type="button"
                              onClick={() => void handleCopyMap(p)}
                              title="Copy Google Maps link"
                              className="rounded border border-[var(--line)] p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
                            >
                              {copiedMapId === p.id ? <Check size={12} className="text-[var(--ok)]" /> : <Copy size={12} />}
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-[var(--ink-2)]">—</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono-tab text-xs whitespace-nowrap">
                        <span className="block">
                          {s.standing > 0 ? <strong>{s.standing} standing</strong> : <span className="text-[var(--ink-2)]">0 standing</span>}
                        </span>
                        <span className="block text-[11px] text-[var(--ink-2)]">
                          {s.from} from · {s.to} to
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onEdit('places', p.id)}
                          className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {kind === 'trips' && filteredRows.length > shownRows.length && (
        <div className="flex items-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setLimitCount((c) => c + 100)}
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            Show 100 more
          </button>
          <span className="text-xs text-[var(--ink-2)] tabular-nums">
            Showing {shownRows.length} of {filteredRows.length}
          </span>
        </div>
      )}
    </section>
  );
};
