import React, { useEffect, useState } from 'react';
import { ArrowRight, Printer } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  attentionItems,
  deliveredTs,
  dwell,
  fmtCont,
  fmtTs,
  NEXT_LABEL,
  NEXT_STATUS,
  placeName,
  sinceTs,
  startOfDay,
  truckInfo,
} from '../lib/fleet';
import { PrintTarget, RouteKey, Trip } from '../types';
import { DashboardCharts } from './DashboardCharts';

interface DashboardViewProps {
  onNavigate: (route: RouteKey) => void;
  onNewTrip: (opts?: { truckId?: string }) => void;
  onEditTrip: (trip: Trip) => void;
  onAddEntity: (kind: 'trucks' | 'drivers' | 'containers') => void;
  onPrint: (target: PrintTarget) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onNavigate,
  onNewTrip,
  onEditTrip,
  onAddEntity,
  onPrint,
}) => {
  const { session } = useAuth();
  const {
    data,
    derived,
    ready,
    advanceTrip,
    addDefaultPlaces,
    importZainNov2026Records,
    getLocalMigrationCount,
    syncLocalToCloud,
    showToast,
  } = useFleet();
  const [, setTick] = useState(0);
  const [loadingPdf, setLoadingPdf] = useState(false);

  // Refresh dwell durations every minute
  useEffect(() => {
    const id = window.setInterval(() => setTick((n) => n + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  if (!ready) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="h-28 rounded-lg border border-[var(--line)] bg-[var(--surface)] animate-pulse"
            />
          ))}
        </div>
        <div className="grid lg:grid-cols-2 gap-4">
          <div className="h-52 rounded-lg border border-[var(--line)] bg-[var(--surface)] animate-pulse" />
          <div className="h-52 rounded-lg border border-[var(--line)] bg-[var(--surface)] animate-pulse" />
        </div>
      </div>
    );
  }

  const isEmpty =
    data.trucks.length === 0 &&
    data.drivers.length === 0 &&
    data.containers.length === 0 &&
    data.trips.length === 0;

  if (isEmpty) {
    const currentTotal =
      data.trucks.length +
      data.drivers.length +
      data.containers.length +
      data.places.length +
      data.trips.length +
      data.ledger.length +
      (data.documents?.length || 0);
    const localCount = session?.mode === 'cloud' ? getLocalMigrationCount() : 0;
    const showLocalBanner = localCount > currentTotal && localCount > 0;
    const handleLoadRealData = async () => {
      setLoadingPdf(true);
      try {
        await importZainNov2026Records();
      } catch {
        showToast('Could not finish loading Zain Nov 2026 PDF records. Please try again.', 'bad');
      } finally {
        setLoadingPdf(false);
      }
    };
    const handleSyncLocal = async () => {
      setLoadingPdf(true);
      try {
        const count = await syncLocalToCloud();
        showToast(`Synced ${count} previous records into your account.`);
      } catch {
        showToast('Could not sync previous records right now.', 'bad');
      } finally {
        setLoadingPdf(false);
      }
    };
    return (
      <section className="max-w-2xl rounded-lg border border-[var(--line)] bg-[var(--surface)] p-6 sm:p-8">
        <h2 className="font-display text-3xl font-semibold uppercase tracking-wide">
          Start your Zain Al Nojoom register
        </h2>
        <p className="mt-2 text-sm text-[var(--ink-2)] leading-relaxed">
          Add your cities, trucks, and drivers, then create a trip for each load. Every trip moves from planned to loaded, on the way, and delivered — and all changes save automatically both online and offline.
        </p>

        {showLocalBanner && (
          <div className="mt-5 rounded-md border border-[var(--accent)] bg-[var(--accent-soft)] p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-[var(--ink)]">
              <strong className="block text-sm">Previous records found on this device</strong>
              <span>Sync your {localCount} saved records into this account so they appear on all devices.</span>
            </div>
            <button
              type="button"
              disabled={loadingPdf}
              onClick={() => void handleSyncLocal()}
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-60"
            >
              {loadingPdf ? 'Syncing…' : `Restore ${localCount} records`}
            </button>
          </div>
        )}

        <div className="mt-5 rounded-md border border-[var(--line)] bg-[var(--surface-2)]/50 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--ink-2)]">
            <strong className="block text-sm text-[var(--ink)]">Load Zain Al Nojoom Nov 2026 PDF data</strong>
            <span>9 trucks, 9 drivers, 12 places &amp; customer locations, 29 trips, 34 petty cash expenses (8,941 SAR), and 13 company documents &amp; Google Sheet links.</span>
          </div>
          <button
            type="button"
            disabled={loadingPdf}
            onClick={() => void handleLoadRealData()}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {loadingPdf ? 'Loading…' : 'Load real PDF data'}
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          {data.places.length === 0 && (
            <button
              type="button"
              onClick={() =>
                void addDefaultPlaces().then((n) => showToast(`${n} Saudi cities and ports added.`))
              }
              className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-2)] cursor-pointer"
            >
              Add main Saudi cities
            </button>
          )}
          <button
            type="button"
            onClick={() => onAddEntity('trucks')}
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            Add a truck
          </button>
          <button
            type="button"
            onClick={() => onAddEntity('drivers')}
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            Add a driver
          </button>
          <button
            type="button"
            onClick={() => onAddEntity('containers')}
            className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            Add a container
          </button>
        </div>
        <p className="mt-4 text-xs text-[var(--ink-2)]">
          All changes save automatically both online and offline.
        </p>
      </section>
    );
  }

  const infos = data.trucks.map((t) => ({ t, i: truckInfo(t, derived) }));
  const countStatus = (s: string) => infos.filter((x) => x.i.s === s).length;
  const onWay = data.trips
    .filter((t) => t.status === 'On the way')
    .sort((a, b) => sinceTs(a) - sinceTs(b));
  const loaded = data.trips
    .filter((t) => t.status === 'Loaded')
    .sort((a, b) => sinceTs(a) - sinceTs(b));
  const planned = data.trips.filter((t) => t.status === 'Planned');
  const standing = infos.filter((x) => x.i.s === 'Standing' || x.i.s === 'Assigned');
  const maint = countStatus('Maintenance') + countStatus('Out of service');
  const sd = startOfDay(Date.now());
  const delivered = data.trips
    .filter((t) => t.status === 'Delivered')
    .sort((a, b) => deliveredTs(b) - deliveredTs(a));
  const deliveredToday = delivered.filter((t) => deliveredTs(t) >= sd).length;
  const attention = attentionItems(data, derived);

  // Group standing trucks by city
  const cityGroups: Record<string, typeof standing> = {};
  standing.forEach((x) => {
    const key = x.i.placeName || '';
    (cityGroups[key] = cityGroups[key] || []).push(x);
  });
  const sortedCities = Object.keys(cityGroups).sort((a, b) =>
    a === '' ? 1 : b === '' ? -1 : cityGroups[b].length - cityGroups[a].length || a.localeCompare(b)
  );

  const renderTripRow = (t: Trip, label: string) => (
    <li
      key={t.id}
      className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] px-4 py-3"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onEditTrip(t)}
            className="plate-badge"
            title="Open trip details"
          >
            {t.truckPlate}
          </button>
          <span className="text-sm font-medium text-[var(--ink)]">
            {t.driverName || 'No driver yet'}
          </span>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--ink-2)]">
          <span className="inline-flex items-center gap-1 font-medium text-[var(--ink)]">
            {placeName(derived, t.fromId, t.fromName) || '?'}
            <ArrowRight size={12} className="text-[var(--ink-2)]" />
            {placeName(derived, t.toId, t.toName) || '?'}
          </span>
          {t.containerNo && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tab">{fmtCont(t.containerNo)}</span>
            </>
          )}
          {t.cargo && (
            <>
              <span aria-hidden="true">·</span>
              <span>{t.cargo}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span className="font-mono-tab">
            {dwell(sinceTs(t))} {label}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onPrint({ type: 'trip', trip: t })}
          className="rounded border border-[var(--line)] p-1.5 text-[var(--ink-2)] hover:bg-[var(--surface-2)] hover:text-[var(--ink)] cursor-pointer"
          title="Print trip manifest"
          aria-label={`Print trip ${t.tripNo}`}
        >
          <Printer size={14} />
        </button>
        {NEXT_STATUS[t.status] && (
          <button
            type="button"
            onClick={() => void advanceTrip(t.id)}
            className="rounded bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
          >
            {NEXT_LABEL[t.status]}
          </button>
        )}
      </div>
    </li>
  );

  return (
    <div className="space-y-4">
      {/* KPI Stat Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 overflow-hidden rounded-lg border border-[var(--line)] bg-[var(--line)] gap-px">
        {[
          {
            value: countStatus('On the way'),
            label: 'On the way',
            sub: 'trucks on the road',
            tone: 'text-[var(--accent)]',
          },
          {
            value: countStatus('Loaded'),
            label: 'Loaded',
            sub: 'waiting to depart',
            tone: 'text-[var(--warn)]',
          },
          {
            value: standing.length,
            label: 'Standing',
            sub: 'available in cities',
            tone: 'text-[var(--ink)]',
          },
          {
            value: deliveredToday,
            label: 'Delivered today',
            sub: `${delivered.length} delivered total`,
            tone: 'text-[var(--ok)]',
          },
          {
            value: maint,
            label: 'In workshop',
            sub: `of ${data.trucks.length} trucks`,
            tone: 'text-[var(--ink)]',
          },
        ].map((stat) => (
          <div key={stat.label} className="bg-[var(--surface)] px-4 py-4 sm:px-5">
            <b
              className={`block font-display text-4xl font-bold leading-none tabular-nums ${stat.tone}`}
            >
              {stat.value}
            </b>
            <span className="mt-1.5 block font-display text-sm font-semibold uppercase tracking-[0.07em] text-[var(--ink-2)]">
              {stat.label}
            </span>
            <small className="block text-xs text-[var(--ink-2)]">{stat.sub}</small>
          </div>
        ))}
      </div>

      {/* Professional Interactive Analytics Charts */}
      <DashboardCharts data={data} />

      {/* Main Panels */}
      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <header className="flex items-center justify-between px-4 py-3">
            <h2 className="font-display text-xl font-semibold uppercase tracking-[0.06em]">
              On the way{' '}
              <span className="font-mono-tab text-xs font-normal text-[var(--ink-2)] ml-1">
                {onWay.length}
              </span>
            </h2>
          </header>
          {onWay.length > 0 ? (
            <ul>{onWay.map((t) => renderTripRow(t, 'on the road'))}</ul>
          ) : (
            <p className="border-t border-[var(--line)] px-4 py-5 text-sm text-[var(--ink-2)]">
              No trucks on the road right now.
            </p>
          )}
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <header className="flex items-center justify-between px-4 py-3">
            <h2 className="font-display text-xl font-semibold uppercase tracking-[0.06em]">
              Loaded, waiting to depart{' '}
              <span className="font-mono-tab text-xs font-normal text-[var(--ink-2)] ml-1">
                {loaded.length}
              </span>
            </h2>
          </header>
          {loaded.length > 0 ? (
            <ul>{loaded.map((t) => renderTripRow(t, 'since loading'))}</ul>
          ) : (
            <p className="border-t border-[var(--line)] px-4 py-5 text-sm text-[var(--ink-2)]">
              No loaded trucks are waiting.
            </p>
          )}
        </section>

        {/* Standing Trucks by City */}
        <section className="lg:col-span-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
            <h2 className="font-display text-xl font-semibold uppercase tracking-[0.06em]">
              Standing trucks by city{' '}
              <span className="font-mono-tab text-xs font-normal text-[var(--ink-2)] ml-1">
                {standing.length}
              </span>
            </h2>
            <span className="text-xs text-[var(--ink-2)]">
              Click any plate to plan its next trip
            </span>
          </header>
          {sortedCities.length > 0 ? (
            <div className="grid gap-px border-t border-[var(--line)] bg-[var(--line)] sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {sortedCities.map((city) => (
                <div key={city || '__unset'} className="bg-[var(--surface)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold uppercase tracking-[0.05em]">
                      {city || 'City not set'}
                    </h3>
                    <span className="font-mono-tab text-xs text-[var(--ink-2)]">
                      {cityGroups[city].length}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {cityGroups[city]
                      .sort((a, b) => a.t.plate.localeCompare(b.t.plate))
                      .map((item) => (
                        <button
                          key={item.t.id}
                          type="button"
                          onClick={() => onNewTrip({ truckId: item.t.id })}
                          className={`plate-badge ${item.i.s === 'Assigned' ? 'is-assigned' : ''}`}
                          title={
                            item.i.s === 'Assigned'
                              ? 'Has a planned trip — click to plan another'
                              : 'Plan a trip for this truck'
                          }
                        >
                          {item.t.plate}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="border-t border-[var(--line)] px-4 py-5 text-sm text-[var(--ink-2)]">
              No standing trucks.
            </p>
          )}
        </section>

        {/* Recently Delivered */}
        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <header className="flex items-center justify-between px-4 py-3">
            <h2 className="font-display text-xl font-semibold uppercase tracking-[0.06em]">
              Recently delivered{' '}
              <span className="font-mono-tab text-xs font-normal text-[var(--ink-2)] ml-1">
                {delivered.length}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('trips')}
              className="rounded border border-[var(--line)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
            >
              Open trips
            </button>
          </header>
          {delivered.length > 0 ? (
            <ul>
              {delivered.slice(0, 7).map((t) => (
                <li
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] px-4 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="plate-badge">{t.truckPlate}</span>
                      <span className="text-sm text-[var(--ink-2)]">{t.driverName}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--ink-2)]">
                      <span className="font-medium text-[var(--ink)]">
                        {placeName(derived, t.fromId, t.fromName) || '?'} →{' '}
                        {placeName(derived, t.toId, t.toName) || '?'}
                      </span>
                      {t.customer && ` · ${t.customer}`}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-tab text-xs text-[var(--ink-2)] whitespace-nowrap">
                      {fmtTs(deliveredTs(t))}
                    </span>
                    <button
                      type="button"
                      onClick={() => onPrint({ type: 'trip', trip: t })}
                      className="rounded border border-[var(--line)] p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] cursor-pointer"
                      aria-label={`Print trip ${t.tripNo}`}
                    >
                      <Printer size={13} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-[var(--line)] px-4 py-5 text-sm text-[var(--ink-2)]">
              No deliveries recorded yet.
            </p>
          )}
        </section>

        {/* Needs Attention */}
        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <header className="flex items-center justify-between px-4 py-3">
            <h2 className="font-display text-xl font-semibold uppercase tracking-[0.06em]">
              Needs attention{' '}
              <span className="font-mono-tab text-xs font-normal text-[var(--ink-2)] ml-1">
                {attention.length}
              </span>
            </h2>
          </header>
          {attention.length > 0 ? (
            <ul>
              {attention.slice(0, 10).map((item, idx) => (
                <li
                  key={`${item.id}-${item.text}-${idx}`}
                  className="flex flex-wrap items-center gap-2.5 border-t border-[var(--line)] px-4 py-2.5 text-sm"
                >
                  <span
                    className={`font-display text-xs font-semibold uppercase tracking-wide ${
                      item.sev === 'bad' ? 'text-[var(--bad)]' : 'text-[var(--warn)]'
                    }`}
                  >
                    {item.label}
                  </span>
                  <span aria-hidden="true" className="text-[var(--ink-2)]">
                    ·
                  </span>
                  <div className="min-w-0 flex-1 flex flex-wrap items-center gap-2">
                    {item.isPlate ? (
                      <span className="plate-badge">{item.who}</span>
                    ) : (
                      <span className="font-medium text-[var(--ink)]">{item.who}</span>
                    )}
                    <span className="text-xs text-[var(--ink-2)]">{item.text}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (item.kind === 'driver') {
                        const d = data.drivers.find((x) => x.id === item.id);
                        if (d) onPrint({ type: 'driver', driver: d });
                      } else if (item.kind === 'truck') {
                        const t = data.trucks.find((x) => x.id === item.id);
                        if (t) onPrint({ type: 'truck', truck: t });
                      } else {
                        const r = data.trips.find((x) => x.id === item.id);
                        if (r) onPrint({ type: 'trip', trip: r });
                      }
                    }}
                    className="rounded border border-[var(--line)] p-1 text-[var(--ink-2)] hover:bg-[var(--surface-2)] cursor-pointer shrink-0"
                    title={`Print ${item.kind} details`}
                    aria-label={`Print ${item.who}`}
                  >
                    <Printer size={13} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="border-t border-[var(--line)] px-4 py-5 text-sm text-[var(--ink-2)]">
              No documents expire in the next 30 days and no trip is delayed.
            </p>
          )}
          {planned.length > 0 && (
            <p className="border-t border-[var(--line)] px-4 py-3 text-xs text-[var(--ink-2)]">
              {planned.length} planned {planned.length === 1 ? 'trip is' : 'trips are'} waiting for
              loading.
            </p>
          )}
        </section>
      </div>

      {/* Nov 2026 Driver Incentive & Cash / Online Payment Summary (matches PDF Page 1) */}
      {data.drivers.length > 0 && data.trips.length > 0 && (
        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--line)]">
            <h2 className="font-display text-xl font-semibold uppercase tracking-[0.06em]">
              Driver Incentive &amp; Payment Summary
            </h2>
            <span className="text-xs text-[var(--ink-2)]">
              {data.trips.filter((t) => t.customerPaymentMethod === 'Cash').length} Cash trips ·{' '}
              {data.trips.filter((t) => t.customerPaymentMethod === 'Online / Bank').length} Online / Bank trips
            </span>
          </header>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--surface-2)]/60 text-left text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
                  <th className="px-3.5 py-2 font-semibold">Driver</th>
                  <th className="px-3.5 py-2 font-semibold">Iqama / ID</th>
                  <th className="px-3.5 py-2 font-semibold text-right">Trips</th>
                  <th className="px-3.5 py-2 font-semibold text-right">KM</th>
                  <th className="px-3.5 py-2 font-semibold text-right">Driver Pay (SAR)</th>
                  <th className="px-3.5 py-2 font-semibold">Pay Mode</th>
                  <th className="px-3.5 py-2 font-semibold text-right">Advance Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {data.drivers
                  .slice()
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((drv) => {
                    const drvTrips = data.trips.filter(
                      (t) => t.driverId === drv.id && t.status !== 'Cancelled'
                    );
                    const totalKm = drvTrips.reduce((s, t) => s + (Number(t.distanceKm) || 0), 0);
                    const totalPay = drvTrips.reduce(
                      (s, t) => s + (Number(t.driverAllowance) || 0),
                      0
                    );
                    const cashCount = drvTrips.filter((t) => t.driverPaymentMethod === 'Cash').length;
                    const bankCount = drvTrips.filter(
                      (t) => t.driverPaymentMethod === 'Online / Bank'
                    ).length;
                    const advMatch = /advance paid:\s*([0-9.,]+)/i.exec(drv.notes || '');
                    const advLabel = advMatch ? `${advMatch[1]} SAR` : '—';
                    return (
                      <tr key={drv.id} className="hover:bg-[var(--surface-2)]/40">
                        <td className="px-3.5 py-2 font-medium text-[var(--ink)]">{drv.name}</td>
                        <td className="px-3.5 py-2 font-mono-tab text-[var(--ink-2)]">
                          {drv.iqama || '—'}
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono-tab">{drvTrips.length}</td>
                        <td className="px-3.5 py-2 text-right font-mono-tab">
                          {totalKm > 0 ? totalKm.toLocaleString('en-US') : '—'}
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono-tab font-semibold">
                          {totalPay > 0 ? totalPay.toLocaleString('en-US') : '—'}
                        </td>
                        <td className="px-3.5 py-2 text-[var(--ink-2)]">
                          {cashCount && bankCount
                            ? `${cashCount} Cash · ${bankCount} Bank`
                            : cashCount
                              ? 'Cash'
                              : bankCount
                                ? 'Online / Bank'
                                : '—'}
                        </td>
                        <td className="px-3.5 py-2 text-right font-mono-tab text-[var(--ink-2)]">
                          {advLabel}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
