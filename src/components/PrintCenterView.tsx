import React, { useState } from 'react';
import { Box, FileText, Printer, Receipt, Route, Truck, Users } from 'lucide-react';
import { useFleet } from '../context/FleetContext';
import { fmtCont, routeText } from '../lib/fleet';
import { PrintTarget } from '../types';

interface PrintCenterViewProps {
  onPrint: (target: PrintTarget) => void;
}

export const PrintCenterView: React.FC<PrintCenterViewProps> = ({ onPrint }) => {
  const { data, derived } = useFleet();
  const [selectedTripId, setSelectedTripId] = useState('');
  const [selectedPaybillTripId, setSelectedPaybillTripId] = useState('');
  const [selectedInvoiceTripId, setSelectedInvoiceTripId] = useState('');
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [selectedTruckId, setSelectedTruckId] = useState('');
  const [selectedContId, setSelectedContId] = useState('');

  const sortedTrips = [...data.trips].sort((a, b) => b.ts - a.ts);
  const sortedDrivers = [...data.drivers].sort((a, b) => a.name.localeCompare(b.name));
  const sortedTrucks = [...data.trucks].sort((a, b) => a.plate.localeCompare(b.plate));
  const sortedConts = [...data.containers].sort((a, b) => a.number.localeCompare(b.number));

  const tripChoice = sortedTrips.find((t) => t.id === selectedTripId) || sortedTrips[0] || null;
  const paybillChoice =
    sortedTrips.find((t) => t.id === selectedPaybillTripId) || sortedTrips[0] || null;
  const invoiceChoice =
    sortedTrips.find((t) => t.id === selectedInvoiceTripId) || sortedTrips[0] || null;
  const driverChoice = sortedDrivers.find((d) => d.id === selectedDriverId) || sortedDrivers[0] || null;
  const truckChoice = sortedTrucks.find((t) => t.id === selectedTruckId) || sortedTrucks[0] || null;
  const contChoice = sortedConts.find((c) => c.id === selectedContId) || sortedConts[0] || null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-3xl font-semibold uppercase tracking-[0.06em] leading-none">
          Print Center
        </h2>
        <p className="mt-1 text-sm text-[var(--ink-2)]">
          Generate clean printable manifests, driver paybills/invoices, driver profiles, truck logs, and fleet reports — works both online and offline.
        </p>
      </div>

      {/* Individual Document Printers */}
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <Receipt size={18} className="text-[var(--accent)]" />
            <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
              Driver Paybill / Invoice
            </h3>
          </div>
          <p className="text-xs text-[var(--ink-2)]">
            Prints distance, diesel calculation (0.69 L/km), driver allowance, maintenance, repair, total cost, and signatures. Customer shipment payment is kept strictly hidden.
          </p>
          <select
            value={paybillChoice?.id || ''}
            onChange={(e) => setSelectedPaybillTripId(e.target.value)}
            disabled={sortedTrips.length === 0}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm disabled:opacity-50"
          >
            {sortedTrips.length === 0 ? (
              <option>No trips recorded yet</option>
            ) : (
              sortedTrips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tripNo} · {t.driverName || 'No driver'} · {t.truckPlate} ({routeText(derived, t)})
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={!paybillChoice}
            onClick={() => paybillChoice && onPrint({ type: 'paybill', trip: paybillChoice })}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
          >
            <Receipt size={14} />
            Preview & print paybill
          </button>
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <FileText size={18} className="text-[var(--ok)]" />
            <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
              Customer / Shipment Payment Invoice
            </h3>
          </div>
          <p className="text-xs text-[var(--ink-2)]">
            Separate invoice showing the total trip / shipment payment billed to the customer. Internal driver allowance, diesel, maintenance, and repair costs are excluded.
          </p>
          <select
            value={invoiceChoice?.id || ''}
            onChange={(e) => setSelectedInvoiceTripId(e.target.value)}
            disabled={sortedTrips.length === 0}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm disabled:opacity-50"
          >
            {sortedTrips.length === 0 ? (
              <option>No trips recorded yet</option>
            ) : (
              sortedTrips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tripNo} · {t.customer || 'No customer'} · {routeText(derived, t)}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={!invoiceChoice}
            onClick={() => invoiceChoice && onPrint({ type: 'invoice', trip: invoiceChoice })}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
          >
            <FileText size={14} />
            Preview & print customer invoice
          </button>
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <Route size={18} className="text-[var(--accent)]" />
            <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
              Trip Dispatch Manifest
            </h3>
          </div>
          <p className="text-xs text-[var(--ink-2)]">
            Prints route, cargo, container, truck details, driver details, timestamps, remarks, and signature lines.
          </p>
          <select
            value={tripChoice?.id || ''}
            onChange={(e) => setSelectedTripId(e.target.value)}
            disabled={sortedTrips.length === 0}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm disabled:opacity-50"
          >
            {sortedTrips.length === 0 ? (
              <option>No trips recorded yet</option>
            ) : (
              sortedTrips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.tripNo} · {t.truckPlate} · {routeText(derived, t)} ({t.status})
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={!tripChoice}
            onClick={() => tripChoice && onPrint({ type: 'trip', trip: tripChoice })}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
          >
            <Printer size={14} />
            Preview & print manifest
          </button>
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <Users size={18} className="text-[var(--accent)]" />
            <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
              Driver Profile & Trip Log
            </h3>
          </div>
          <p className="text-xs text-[var(--ink-2)]">
            Prints Iqama/ID, mobile, licence & expiry dates, current status, full trip history, and signature lines.
          </p>
          <select
            value={driverChoice?.id || ''}
            onChange={(e) => setSelectedDriverId(e.target.value)}
            disabled={sortedDrivers.length === 0}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm disabled:opacity-50"
          >
            {sortedDrivers.length === 0 ? (
              <option>No drivers recorded yet</option>
            ) : (
              sortedDrivers.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.iqama ? ` · ${d.iqama}` : ''}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={!driverChoice}
            onClick={() => driverChoice && onPrint({ type: 'driver', driver: driverChoice })}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
          >
            <Printer size={14} />
            Preview & print driver sheet
          </button>
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <Truck size={18} className="text-[var(--accent)]" />
            <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
              Truck Vehicle Sheet
            </h3>
          </div>
          <p className="text-xs text-[var(--ink-2)]">
            Prints plate, make/model, trailer, Istimara & Fahas expiries, current location, and complete trip log.
          </p>
          <select
            value={truckChoice?.id || ''}
            onChange={(e) => setSelectedTruckId(e.target.value)}
            disabled={sortedTrucks.length === 0}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm disabled:opacity-50"
          >
            {sortedTrucks.length === 0 ? (
              <option>No trucks recorded yet</option>
            ) : (
              sortedTrucks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.plate}
                  {t.make ? ` · ${t.make}` : ''}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={!truckChoice}
            onClick={() => truckChoice && onPrint({ type: 'truck', truck: truckChoice })}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
          >
            <Printer size={14} />
            Preview & print truck sheet
          </button>
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <Box size={18} className="text-[var(--accent)]" />
            <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
              Container Movement Sheet
            </h3>
          </div>
          <p className="text-xs text-[var(--ink-2)]">
            Prints ISO 6346 container number, size, type, shipping line, and recorded trip movements.
          </p>
          <select
            value={contChoice?.id || ''}
            onChange={(e) => setSelectedContId(e.target.value)}
            disabled={sortedConts.length === 0}
            className="w-full rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-sm disabled:opacity-50"
          >
            {sortedConts.length === 0 ? (
              <option>No containers recorded yet</option>
            ) : (
              sortedConts.map((c) => (
                <option key={c.id} value={c.id}>
                  {fmtCont(c.number)}
                  {c.size ? ` · ${c.size}` : ''}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            disabled={!contChoice}
            onClick={() => contChoice && onPrint({ type: 'container', container: contChoice })}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer disabled:opacity-50"
          >
            <Printer size={14} />
            Preview & print container sheet
          </button>
        </section>
      </div>

      {/* Full Summary Reports */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5">
        <div className="flex items-center gap-2.5 mb-3">
          <FileText size={18} className="text-[var(--accent)]" />
          <h3 className="font-display text-xl font-semibold uppercase tracking-wide">
            Fleet Reports
          </h3>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { kind: 'dashboard' as const, label: 'Fleet Dispatch Summary', count: `${data.trucks.length} trucks` },
            { kind: 'maintenance' as const, label: 'Maintenance & Trip Costs', count: `${data.trips.length} trips` },
            { kind: 'sales' as const, label: 'Sales, Cost & Monthly P&L', count: `${data.ledger.length} cashbook + ${data.trips.length} trips` },
            { kind: 'trips' as const, label: 'All Trips Register', count: `${data.trips.length} trips` },
            { kind: 'trucks' as const, label: 'Trucks Roster', count: `${data.trucks.length} trucks` },
            { kind: 'drivers' as const, label: 'Drivers Roster', count: `${data.drivers.length} drivers` },
            { kind: 'containers' as const, label: 'Containers List', count: `${data.containers.length} containers` },
            { kind: 'places' as const, label: 'Cities & Ports Summary', count: `${data.places.length} places` },
          ].map((item) => (
            <button
              key={item.kind}
              type="button"
              onClick={() => onPrint({ type: 'report', kind: item.kind })}
              className="flex items-center justify-between rounded-md border border-[var(--line)] px-4 py-3 text-left hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
            >
              <div>
                <span className="block text-sm font-medium">{item.label}</span>
                <span className="block text-xs text-[var(--ink-2)] font-mono-tab">{item.count}</span>
              </div>
              <Printer size={15} className="text-[var(--ink-2)] shrink-0" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
