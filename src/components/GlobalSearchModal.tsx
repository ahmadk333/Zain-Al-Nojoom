import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  FileText,
  FolderOpen,
  MapPin,
  Printer,
  Receipt,
  Route,
  Search,
  TrendingUp,
  Truck as TruckIcon,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  computeTripTotalRevenue,
  DEFAULT_CURRENCY,
  driverInfo,
  fmtCont,
  fmtDate,
  fmtMoney,
  matchesSearch,
  placeName,
  placeStats,
  routeText,
  truckInfo,
} from '../lib/fleet';
import {
  CompanyDocument,
  Container,
  Driver,
  EntityCollectionKey,
  LedgerEntry,
  Place,
  PrintTarget,
  Trip,
  Truck,
} from '../types';

type SearchTab = 'all' | 'trips' | 'drivers' | 'trucks' | 'containers' | 'places' | 'ledger' | 'documents';

interface GlobalSearchModalProps {
  onClose: () => void;
  onEditTrip: (trip: Trip) => void;
  onEditEntity: (kind: EntityCollectionKey, id: string) => void;
  onEditLedger?: (entry: LedgerEntry) => void;
  onOpenDocument?: (docId: string) => void;
  onPrint: (target: PrintTarget) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  onClose,
  onEditTrip,
  onEditEntity,
  onEditLedger,
  onOpenDocument,
  onPrint,
}) => {
  const { data, derived } = useFleet();
  const { branding } = useAuth();
  const currency = branding.currency || DEFAULT_CURRENCY;

  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<SearchTab>('all');

  useEffect(() => {
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const results = useMemo(() => {
    const driversById: Record<string, Driver> = {};
    data.drivers.forEach((d) => {
      driversById[d.id] = d;
    });
    const trucksById: Record<string, Truck> = {};
    data.trucks.forEach((t) => {
      trucksById[t.id] = t;
    });

    const q = query.trim();

    const trips = [...data.trips]
      .filter((t) => {
        if (!q) return true;
        const dr = driversById[t.driverId];
        const tr = trucksById[t.truckId];
        return matchesSearch(q, [
          t.tripNo,
          t.jobNo,
          t.paybillNo,
          t.status,
          t.truckPlate,
          tr?.make,
          tr?.type,
          tr?.trailer,
          t.driverName,
          dr?.phone,
          dr?.iqama,
          dr?.licenseNo,
          t.containerNo,
          fmtCont(t.containerNo),
          t.customer,
          t.cargo,
          t.reference,
          placeName(derived, t.fromId, t.fromName),
          t.via,
          placeName(derived, t.toId, t.toName),
          t.tripType,
          t.kmOilChange,
          t.secondaryContainerNo,
          t.secondaryCustomer,
          t.secondaryCargo,
          t.secondaryReference,
          t.secondaryFrom,
          t.secondaryTo,
          t.otherExpenseNote,
          t.notes,
        ]);
      })
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));

    const drivers = [...data.drivers]
      .filter((d) =>
        matchesSearch(q, [
          d.name,
          d.phone,
          d.iqama,
          d.licenseNo,
          d.nationality,
          d.status,
          driverInfo(d, derived).s,
          d.notes,
        ])
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    const trucks = [...data.trucks]
      .filter((t) => {
        const info = truckInfo(t, derived);
        return matchesSearch(q, [
          t.plate,
          t.type,
          t.make,
          t.year,
          t.trailer,
          t.status,
          info.s,
          info.where,
          info.trip?.driverName,
          t.istimara,
          t.fahas,
          t.notes,
        ]);
      })
      .sort((a, b) => a.plate.localeCompare(b.plate));

    const containers = [...data.containers]
      .filter((c) => {
        const last = derived.lastTripCont[c.id];
        return matchesSearch(q, [
          c.number,
          fmtCont(c.number),
          c.size,
          c.type,
          c.line,
          last?.status,
          last ? routeText(derived, last) : '',
          last?.truckPlate,
          last?.driverName,
          c.notes,
        ]);
      })
      .sort((a, b) => a.number.localeCompare(b.number));

    const places = [...data.places]
      .filter((p) =>
        matchesSearch(q, [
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
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    const ledger = [...(data.ledger || [])]
      .filter((l) =>
        matchesSearch(q, [
          l.title,
          l.category,
          l.party,
          l.reference,
          l.paymentMethod,
          l.type === 'income' ? 'income incoming sale' : 'expense outgoing cost',
          l.date,
          l.notes,
        ])
      )
      .sort((a, b) => (b.ts || 0) - (a.ts || 0));

    const documents = [...(data.documents || [])]
      .filter((d) =>
        matchesSearch(q, [d.title, d.category, d.kind, d.fileName, d.url, d.textContent, d.notes])
      )
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));

    return { trips, drivers, trucks, containers, places, ledger, documents, driversById, trucksById };
  }, [data, derived, query]);

  const totalMatches =
    results.trips.length +
    results.drivers.length +
    results.trucks.length +
    results.containers.length +
    results.places.length +
    results.ledger.length +
    results.documents.length;

  const limitPerSection = tab === 'all' ? (query.trim() ? 6 : 3) : 40;

  const tabs: Array<{ key: SearchTab; label: string; count: number }> = [
    { key: 'all', label: 'All', count: totalMatches },
    { key: 'trips', label: 'Trips', count: results.trips.length },
    { key: 'drivers', label: 'Drivers', count: results.drivers.length },
    { key: 'trucks', label: 'Trucks', count: results.trucks.length },
    { key: 'containers', label: 'Containers', count: results.containers.length },
    { key: 'places', label: 'Places', count: results.places.length },
    { key: 'ledger', label: 'Sales & Cost', count: results.ledger.length },
    { key: 'documents', label: 'Documents', count: results.documents.length },
  ];

  const hasQuery = query.trim().length > 0;
  const showTrips = hasQuery && (tab === 'all' || tab === 'trips') && results.trips.length > 0;
  const showDrivers = hasQuery && (tab === 'all' || tab === 'drivers') && results.drivers.length > 0;
  const showTrucks = hasQuery && (tab === 'all' || tab === 'trucks') && results.trucks.length > 0;
  const showContainers =
    hasQuery && (tab === 'all' || tab === 'containers') && results.containers.length > 0;
  const showPlaces = hasQuery && (tab === 'all' || tab === 'places') && results.places.length > 0;
  const showLedger = hasQuery && (tab === 'all' || tab === 'ledger') && results.ledger.length > 0;
  const showDocs = hasQuery && (tab === 'all' || tab === 'documents') && results.documents.length > 0;
  const nothingShown =
    hasQuery &&
    !showTrips &&
    !showDrivers &&
    !showTrucks &&
    !showContainers &&
    !showPlaces &&
    !showLedger &&
    !showDocs;

  const handleOpenTrip = (trip: Trip) => {
    onClose();
    onEditTrip(trip);
  };

  const handleOpenEntity = (kind: EntityCollectionKey, id: string) => {
    onClose();
    onEditEntity(kind, id);
  };

  const handleOpenLedger = (entry: LedgerEntry) => {
    onClose();
    if (onEditLedger) onEditLedger(entry);
  };

  const handlePrint = (target: PrintTarget) => {
    onClose();
    onPrint(target);
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-3 sm:p-6 pt-[6vh]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Global search"
    >
      <div className="w-full max-w-2xl rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-2xl overflow-hidden flex flex-col max-h-[84vh]">
        {/* Search Input Header */}
        <div
          className={`flex items-center gap-3 px-4 py-3 ${
            hasQuery ? 'border-b border-[var(--line)]' : ''
          }`}
        >
          <Search size={18} className="shrink-0 text-[var(--accent)]" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search driver name, mobile, Iqama, plate, container #, trip #, route…"
            className="w-full bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--ink-2)] focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="text-xs font-medium text-[var(--ink-2)] hover:text-[var(--ink)] cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-md p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Category Filter Tabs (only shown once a search term is entered) */}
        {hasQuery && (
          <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--line)] bg-[var(--surface-2)]/50 px-3 py-2">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  tab === t.key
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'text-[var(--ink-2)] hover:bg-[var(--surface)] hover:text-[var(--ink)]'
                }`}
              >
                <span>{t.label}</span>
                <span className="font-mono-tab text-[11px] opacity-80">{t.count}</span>
              </button>
            ))}
          </div>
        )}

        {/* Results Body (only rendered after typing a query) */}
        {hasQuery && (
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {nothingShown && (
              <div className="py-12 text-center">
                <p className="text-sm font-medium text-[var(--ink)]">No matching records found</p>
                <p className="mt-1 text-xs text-[var(--ink-2)]">
                  Try searching with fewer words, a plate number, driver phone, or container number.
                </p>
              </div>
            )}

          {showTrips && (
            <section>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <Route size={13} /> Trips ({results.trips.length})
                </h3>
                {tab === 'all' && results.trips.length > limitPerSection && (
                  <button
                    type="button"
                    onClick={() => setTab('trips')}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Show all {results.trips.length}
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                {results.trips.slice(0, limitPerSection).map((t) => {
                  const dr = results.driversById[t.driverId];
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleOpenTrip(t)}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 hover:bg-[var(--surface-2)]/60 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tab text-xs font-bold text-[var(--ink)]">
                            {t.tripNo}
                          </span>
                          <span className="rounded border border-[var(--ink)]/40 px-1.5 py-0.2 font-mono-tab text-[10.5px] font-semibold">
                            {t.truckPlate || '—'}
                          </span>
                          <span className="text-xs font-medium text-[var(--ink)]">
                            {routeText(derived, t)}
                          </span>
                          <span className="text-[11px] text-[var(--ink-2)]">{t.status}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--ink-2)] truncate">
                          {[
                            t.driverName,
                            dr?.phone,
                            t.containerNo ? fmtCont(t.containerNo) : '',
                            t.secondaryEnabled && t.secondaryContainerNo ? `+ ${t.secondaryContainerNo}` : '',
                            t.customer,
                            computeTripTotalRevenue(t) > 0 ? `Pay ${fmtMoney(computeTripTotalRevenue(t), currency)}` : '',
                            t.totalCost ? `Cost ${fmtMoney(t.totalCost, currency)}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handlePrint({ type: 'paybill', trip: t })}
                          className="inline-flex items-center gap-1 rounded bg-[var(--accent)] px-2 py-1 text-[11px] font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
                          title="Print driver paybill (excludes customer payment)"
                        >
                          <Receipt size={11} /> Paybill
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrint({ type: 'invoice', trip: t })}
                          className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium text-[var(--ok)] hover:bg-[var(--surface-2)] cursor-pointer"
                          title="Print customer payment invoice"
                        >
                          <FileText size={11} /> Invoice
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrint({ type: 'trip', trip: t })}
                          className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                          title="Print trip manifest"
                        >
                          <Printer size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showDrivers && (
            <section>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <Users size={13} /> Drivers ({results.drivers.length})
                </h3>
                {tab === 'all' && results.drivers.length > limitPerSection && (
                  <button
                    type="button"
                    onClick={() => setTab('drivers')}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Show all {results.drivers.length}
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                {results.drivers.slice(0, limitPerSection).map((d: Driver) => {
                  const info = driverInfo(d, derived);
                  return (
                    <div
                      key={d.id}
                      onClick={() => handleOpenEntity('drivers', d.id)}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[var(--surface-2)]/60 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--ink)]">{d.name}</span>
                          <span className="text-[11px] text-[var(--ink-2)]">{info.s}</span>
                        </div>
                        <div className="mt-0.5 font-mono-tab text-[11px] text-[var(--ink-2)] truncate">
                          {[d.phone, d.iqama ? `ID: ${d.iqama}` : '', d.licenseNo ? `Lic: ${d.licenseNo}` : '', d.nationality]
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePrint({ type: 'driver', driver: d });
                        }}
                        className="shrink-0 inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                        title="Print driver profile"
                      >
                        <Printer size={11} /> Print
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showTrucks && (
            <section>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <TruckIcon size={13} /> Trucks ({results.trucks.length})
                </h3>
                {tab === 'all' && results.trucks.length > limitPerSection && (
                  <button
                    type="button"
                    onClick={() => setTab('trucks')}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Show all {results.trucks.length}
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                {results.trucks.slice(0, limitPerSection).map((t: Truck) => {
                  const info = truckInfo(t, derived);
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleOpenEntity('trucks', t.id)}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[var(--surface-2)]/60 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded border border-[var(--ink)]/50 px-1.5 py-0.5 font-mono-tab text-[11px] font-bold">
                            {t.plate}
                          </span>
                          <span className="text-xs font-medium text-[var(--ink)]">
                            {[t.make, t.type, t.year].filter(Boolean).join(' · ') || 'Truck'}
                          </span>
                          <span className="text-[11px] text-[var(--ink-2)]">{info.s}</span>
                        </div>
                        <div className="mt-0.5 text-[11px] text-[var(--ink-2)] truncate">
                          {[info.where, t.trailer ? `Trailer: ${t.trailer}` : '', info.trip?.driverName ? `Driver: ${info.trip.driverName}` : '']
                            .filter(Boolean)
                            .join(' · ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePrint({ type: 'truck', truck: t });
                        }}
                        className="shrink-0 inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                        title="Print truck sheet"
                      >
                        <Printer size={11} /> Print
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showContainers && (
            <section>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <Box size={13} /> Containers ({results.containers.length})
                </h3>
                {tab === 'all' && results.containers.length > limitPerSection && (
                  <button
                    type="button"
                    onClick={() => setTab('containers')}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Show all {results.containers.length}
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                {results.containers.slice(0, limitPerSection).map((c: Container) => {
                  const last = derived.lastTripCont[c.id];
                  return (
                    <div
                      key={c.id}
                      onClick={() => handleOpenEntity('containers', c.id)}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[var(--surface-2)]/60 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-tab text-xs font-bold text-[var(--ink)]">
                            {fmtCont(c.number)}
                          </span>
                          <span className="text-[11px] text-[var(--ink-2)]">
                            {[c.size, c.type, c.line].filter(Boolean).join(' · ')}
                          </span>
                        </div>
                        {last && (
                          <div className="mt-0.5 text-[11px] text-[var(--ink-2)] truncate">
                            {last.status} · {routeText(derived, last)} · {last.truckPlate}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handlePrint({ type: 'container', container: c });
                        }}
                        className="shrink-0 inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                        title="Print container sheet"
                      >
                        <Printer size={11} /> Print
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showPlaces && (
            <section>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <MapPin size={13} /> Places ({results.places.length})
                </h3>
                {tab === 'all' && results.places.length > limitPerSection && (
                  <button
                    type="button"
                    onClick={() => setTab('places')}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Show all {results.places.length}
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                {results.places.slice(0, limitPerSection).map((p: Place) => {
                  const s = placeStats(p.id, data, derived);
                  return (
                    <div
                      key={p.id}
                      onClick={() => handleOpenEntity('places', p.id)}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[var(--surface-2)]/60 cursor-pointer transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <span className="text-xs font-semibold text-[var(--ink)]">{p.name}</span>
                        <span className="ml-2 text-[11px] text-[var(--ink-2)]">
                          {[p.type, p.customerName, p.contactPerson, p.phone, p.region].filter(Boolean).join(' · ')}
                        </span>
                      </div>
                      <span className="shrink-0 font-mono-tab text-[11px] text-[var(--ink-2)]">
                        {s.standing} standing · {s.heading} heading
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {showLedger && (
            <section>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <TrendingUp size={13} /> Sales &amp; Cost ({results.ledger.length})
                </h3>
                {tab === 'all' && results.ledger.length > limitPerSection && (
                  <button
                    type="button"
                    onClick={() => setTab('ledger')}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Show all {results.ledger.length}
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                {results.ledger.slice(0, limitPerSection).map((l: LedgerEntry) => (
                  <div
                    key={l.id}
                    onClick={() => handleOpenLedger(l)}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[var(--surface-2)]/60 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-semibold text-[var(--ink)]">{l.title}</span>
                      <div className="text-[11px] text-[var(--ink-2)]">
                        {[fmtDate(l.date), l.category, l.party, l.reference].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono-tab text-xs font-bold ${
                        l.type === 'income' ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                      }`}
                    >
                      {l.type === 'income' ? '+' : '-'}
                      {fmtMoney(l.amount, currency)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {showDocs && (
            <section>
              <div className="flex items-center justify-between px-2 pb-1.5">
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
                  <FolderOpen size={13} /> Documents ({results.documents.length})
                </h3>
                {tab === 'all' && results.documents.length > limitPerSection && (
                  <button
                    type="button"
                    onClick={() => setTab('documents')}
                    className="text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Show all {results.documents.length}
                  </button>
                )}
              </div>
              <div className="divide-y divide-[var(--line)] rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
                {results.documents.slice(0, limitPerSection).map((d: CompanyDocument) => (
                  <div
                    key={d.id}
                    onClick={() => {
                      onClose();
                      onOpenDocument?.(d.id);
                    }}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 hover:bg-[var(--surface-2)]/60 cursor-pointer transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-xs font-semibold text-[var(--ink)]">{d.title}</span>
                      <div className="text-[11px] text-[var(--ink-2)] truncate">
                        {[d.category, d.kind.toUpperCase(), d.fileName || d.notes].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-tab text-[11px] text-[var(--accent)]">
                      Open
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
          </div>
        )}

        {/* Footer tip (only shown when displaying results) */}
        {hasQuery && (
          <div className="border-t border-[var(--line)] bg-[var(--surface-2)]/40 px-4 py-2 flex items-center justify-between text-[11px] text-[var(--ink-2)]">
            <span>Click any result to open or edit · Works online and offline</span>
            <span className="hidden sm:inline font-mono-tab">Ctrl+K / Esc</span>
          </div>
        )}
      </div>
    </div>
  );
};
