import React from 'react';
import { ArrowRight, Printer, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  computeMonthlyFinancials,
  computeTripCosts,
  computeTripTotalRevenue,
  DEFAULT_CURRENCY,
  DEFAULT_FUEL_RATE_PER_KM,
  driverInfo,
  expiryMeta,
  fmtCont,
  fmtDate,
  fmtFullDateTime,
  fmtMoney,
  generateCustomerInvoiceNo,
  generatePaybillNo,
  placeName,
  placeStats,
  round2,
  routeText,
  truckInfo,
} from '../lib/fleet';
import { Container, Driver, Place, PrintTarget, Trip, Truck } from '../types';

interface PrintModalProps {
  target: PrintTarget;
  onClose: () => void;
}

const Field: React.FC<{ label: string; value?: string; mono?: boolean; note?: string }> = ({
  label,
  value,
  mono,
  note,
}) => (
  <div className="py-1.5 border-b border-neutral-200">
    <dt className="text-[10.5px] font-semibold uppercase tracking-wider text-neutral-500">
      {label}
    </dt>
    <dd className={`mt-0.5 text-sm font-medium text-neutral-900 ${mono ? 'font-mono-tab' : ''}`}>
      {value || '—'}
    </dd>
    {note && <span className="text-[11px] font-medium text-red-700">{note}</span>}
  </div>
);

export const PrintModal: React.FC<PrintModalProps> = ({ target, onClose }) => {
  const { data, derived } = useFleet();
  const { profile, branding } = useAuth();

  const appName = branding.appName || 'Zain Al Nojoom';
  const companyName = profile?.company || `${appName} Transport`;
  const branch = profile?.branch ? ` · ${profile.branch}` : '';
  const contactLine = [branding.address, branding.phone, branding.taxId ? `CR / Tax: ${branding.taxId}` : '']
    .filter(Boolean)
    .join(' · ');
  const printedBy = profile?.fullName || 'Dispatcher';
  const printedAt = fmtFullDateTime(Date.now());

  const currency = branding.currency || DEFAULT_CURRENCY;

  const docTitle = (() => {
    switch (target.type) {
      case 'paybill':
        return `Driver Paybill & Trip Invoice · ${generatePaybillNo(target.trip)}`;
      case 'invoice':
        return `Customer Payment Invoice · ${generateCustomerInvoiceNo(target.trip)}`;
      case 'trip':
        return `Trip Dispatch Manifest · ${target.trip.tripNo}`;
      case 'driver':
        return `Driver Profile & Trip Log · ${target.driver.name}`;
      case 'truck':
        return `Vehicle Sheet & Trip Log · ${target.truck.plate}`;
      case 'container':
        return `Container Movement Sheet · ${fmtCont(target.container.number)}`;
      case 'report':
        if (target.kind === 'dashboard') return 'Fleet Dispatch Summary';
        if (target.kind === 'maintenance') return 'Maintenance, Diesel & Trip Costs Report';
        if (target.kind === 'sales') return 'Sales, Cost & Monthly Profit / Loss Report';
        return `${target.kind[0].toUpperCase()}${target.kind.slice(1)} Report`;
    }
  })();

  const renderPaybill = (trip: Trip) => {
    const truck = data.trucks.find((t) => t.id === trip.truckId);
    const driver = data.drivers.find((d) => d.id === trip.driverId);
    const costs = computeTripCosts({
      distanceKm: trip.distanceKm ?? 0,
      fuelRatePerKm: trip.fuelRatePerKm || branding.defaultFuelRate || DEFAULT_FUEL_RATE_PER_KM,
      dieselPricePerLiter: trip.dieselPricePerLiter ?? branding.defaultDieselPrice ?? 0,
      driverAllowance: trip.driverAllowance ?? 0,
      maintenanceCost: trip.maintenanceCost ?? 0,
      repairCost: trip.repairCost ?? 0,
      otherExpense: trip.otherExpense ?? 0,
      tripBudget: trip.tripBudget ?? 0,
    });
    const paybillNo = generatePaybillNo(trip);
    const issueDate = fmtDate(new Date().toISOString().slice(0, 10));

    const rows: Array<{ title: string; detail: string; amount: number }> = [
      {
        title: 'Diesel / Fuel',
        detail: `${costs.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 2 })} km × ${costs.fuelRatePerKm} L/km = ${costs.dieselLiters.toLocaleString('en-US', { maximumFractionDigits: 2 })} L @ ${fmtMoney(costs.dieselPricePerLiter, currency)}/L`,
        amount: costs.dieselCost,
      },
      {
        title: 'Driver Trip Allowance / Pay',
        detail: driver?.name || trip.driverName || 'Assigned driver',
        amount: costs.driverAllowance,
      },
      {
        title: 'Maintenance Cost',
        detail: 'Routine service, oil, tyres, or inspection',
        amount: costs.maintenanceCost,
      },
      {
        title: 'Repair Cost',
        detail: 'Breakdown, spare parts, or workshop repair',
        amount: costs.repairCost,
      },
    ];
    if (costs.otherExpense > 0 || trip.otherExpenseNote) {
      rows.push({
        title: 'Other Trip Expense',
        detail: trip.otherExpenseNote || 'Tolls, gate pass, port or weighing fees',
        amount: costs.otherExpense,
      });
    }

    return (
      <div className="space-y-6">
        {/* Invoice / Paybill Meta Strip */}
        <div className="print-break-inside-avoid flex flex-wrap items-center justify-between gap-4 rounded border-2 border-neutral-900 bg-neutral-50 px-5 py-4">
          <div>
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-neutral-500">
              Driver Paybill / Trip Cost Invoice
            </div>
            <div className="mt-0.5 font-display text-2xl font-bold uppercase tracking-wide text-neutral-900 flex flex-wrap items-center gap-2.5">
              <span>{placeName(derived, trip.fromId, trip.fromName) || 'Origin'}</span>
              {trip.via ? (
                <>
                  <ArrowRight size={18} />
                  <span className="text-neutral-600">{trip.via}</span>
                </>
              ) : null}
              <ArrowRight size={18} />
              <span>{placeName(derived, trip.toId, trip.toName) || 'Destination'}</span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-600">
              {trip.tripType || 'One-way'}
              {trip.kmOilChange ? ` · ${trip.kmOilChange}` : ''}
            </div>
          </div>
          <div className="text-right text-xs">
            <div className="font-mono-tab text-base font-bold text-neutral-900">{paybillNo}</div>
            {trip.jobNo && (
              <div className="font-mono-tab font-semibold text-neutral-900">Job: {trip.jobNo}</div>
            )}
            <div className="font-mono-tab text-neutral-700">Trip: {trip.tripNo}</div>
            <div className="font-mono-tab text-neutral-700">Date: {issueDate}</div>
            {(trip.driverPaymentMethod || trip.driverPaymentStatus) && (
              <div className="font-semibold text-neutral-900 mt-0.5">
                Pay: {[trip.driverPaymentMethod, trip.driverPaymentStatus].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>
        </div>

        {/* Driver, Vehicle & Route Summary */}
        <div className="grid sm:grid-cols-2 gap-6 print-break-inside-avoid">
          <section>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
              Driver & Truck Details
            </h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <Field label="Driver name" value={trip.driverName || driver?.name} />
              <Field label="Iqama / ID" value={driver?.iqama} mono />
              <Field label="Mobile" value={driver?.phone} mono />
              <Field label="Truck plate" value={trip.truckPlate} mono />
              <Field label="Vehicle type" value={truck?.type || truck?.make} />
              <Field label="Container #" value={fmtCont(trip.containerNo)} mono />
            </dl>
          </section>

          <section>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
              Trip & Fuel Calculation
            </h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <Field label="Job number" value={trip.jobNo} mono />
              <Field label="Customer" value={trip.customer} />
              <Field label="Cargo / Reference" value={[trip.cargo, trip.reference].filter(Boolean).join(' · ')} />
              <Field label="Distance covered" value={`${costs.distanceKm.toLocaleString('en-US', { maximumFractionDigits: 2 })} km`} mono />
              <Field label="Fuel rate" value={`${costs.fuelRatePerKm} L / km`} mono />
              <Field label="Diesel required" value={`${costs.dieselLiters.toLocaleString('en-US', { maximumFractionDigits: 2 })} L`} mono />
            </dl>
          </section>
        </div>

        {trip.secondaryEnabled && (
          <section className="print-break-inside-avoid rounded border border-neutral-300 bg-neutral-50 p-3">
            <h3 className="font-display text-xs font-bold uppercase tracking-wider text-neutral-900 mb-1.5">
              Combined / Secondary Shipment (Dispatch Info Only)
            </h3>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1">
              <Field label="2nd Container #" value={trip.secondaryContainerNo} mono />
              <Field label="2nd Route" value={[trip.secondaryFrom, trip.secondaryTo].filter(Boolean).join(' → ')} />
              <Field label="2nd Customer / Cargo" value={[trip.secondaryCustomer, trip.secondaryCargo].filter(Boolean).join(' · ')} />
              <Field label="2nd Ref / Notes" value={[trip.secondaryReference, trip.secondaryNotes].filter(Boolean).join(' · ')} />
            </dl>
          </section>
        )}

        {/* Itemized Expense Table */}
        <section className="print-break-inside-avoid">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            Itemized Trip Expenses & Payment Summary
          </h3>
          <table className="w-full text-xs border-collapse border border-neutral-400">
            <thead>
              <tr className="bg-neutral-100 text-left">
                <th className="border border-neutral-400 px-3 py-2 w-10">#</th>
                <th className="border border-neutral-400 px-3 py-2">Expense Item</th>
                <th className="border border-neutral-400 px-3 py-2">Calculation / Details</th>
                <th className="border border-neutral-400 px-3 py-2 text-right w-36">Amount ({currency})</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr key={row.title}>
                  <td className="border border-neutral-400 px-3 py-2 font-mono-tab text-neutral-600">{idx + 1}</td>
                  <td className="border border-neutral-400 px-3 py-2 font-semibold text-neutral-900">{row.title}</td>
                  <td className="border border-neutral-400 px-3 py-2 text-neutral-700">{row.detail}</td>
                  <td className="border border-neutral-400 px-3 py-2 text-right font-mono-tab font-medium text-neutral-900">
                    {fmtMoney(row.amount, currency)}
                  </td>
                </tr>
              ))}
              <tr className="bg-neutral-100">
                <td colSpan={3} className="border border-neutral-400 px-3 py-2.5 text-right font-display text-sm font-bold uppercase tracking-wider text-neutral-900">
                  Total Trip Cost
                </td>
                <td className="border border-neutral-400 px-3 py-2.5 text-right font-mono-tab text-sm font-bold text-neutral-900">
                  {fmtMoney(costs.totalCost, currency)}
                </td>
              </tr>
              {costs.tripBudget > 0 && (
                <>
                  <tr>
                    <td colSpan={3} className="border border-neutral-400 px-3 py-2 text-right font-semibold text-neutral-700">
                      Total Trip Amount / Advance Given
                    </td>
                    <td className="border border-neutral-400 px-3 py-2 text-right font-mono-tab font-semibold text-neutral-900">
                      {fmtMoney(costs.tripBudget, currency)}
                    </td>
                  </tr>
                  <tr className="bg-neutral-50">
                    <td colSpan={3} className="border border-neutral-400 px-3 py-2 text-right font-display text-sm font-bold uppercase tracking-wider text-neutral-900">
                      {costs.balance >= 0 ? 'Balance Remaining' : 'Amount Exceeding Advance'}
                    </td>
                    <td className="border border-neutral-400 px-3 py-2 text-right font-mono-tab text-sm font-bold text-neutral-900">
                      {fmtMoney(Math.abs(costs.balance), currency)}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </section>

        {/* Remarks */}
        {trip.notes && (
          <section className="print-break-inside-avoid">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider border-b border-neutral-400 pb-1 mb-1.5 text-neutral-900">
              Notes / Remarks
            </h3>
            <p className="rounded border border-neutral-300 p-2.5 text-xs text-neutral-800 whitespace-pre-wrap">
              {trip.notes}
            </p>
          </section>
        )}

        {/* Signatures directly after Notes */}
        <section className="print-break-inside-avoid pt-6">
          <div className="grid grid-cols-3 gap-8 pt-4">
            <div className="text-center">
              <div className="border-b border-neutral-900 h-12" />
              <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-800">
                Driver Signature (Received)
              </p>
            </div>
            <div className="text-center">
              <div className="border-b border-neutral-900 h-12" />
              <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-800">
                Accounts / Dispatcher
              </p>
            </div>
            <div className="text-center">
              <div className="border-b border-neutral-900 h-12" />
              <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-800">
                Manager Signature & Stamp
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  };

  const renderCustomerInvoice = (trip: Trip) => {
    const invoiceNo = generateCustomerInvoiceNo(trip);
    const issueDate = fmtDate(new Date(trip.deliveredAt || trip.ts || Date.now()).toISOString().slice(0, 10));
    const saleAmount = round2(Math.max(0, Number(trip.saleAmount) || 0));
    const secondarySale = trip.secondaryEnabled
      ? round2(Math.max(0, Number(trip.secondarySaleAmount) || 0))
      : 0;
    const totalInvoice = computeTripTotalRevenue(trip);
    const origin = placeName(derived, trip.fromId, trip.fromName) || 'Origin';
    const dest = placeName(derived, trip.toId, trip.toName) || 'Destination';
    const viaLabel = trip.via ? ` via ${trip.via}` : '';
    const description = [
      `Freight / Shipment Service (${trip.tripType || 'One-way'}): ${origin}${viaLabel} → ${dest}`,
      trip.cargo ? `Cargo: ${trip.cargo}` : '',
      trip.containerNo ? `Container: ${fmtCont(trip.containerNo)}` : '',
      trip.reference ? `Ref / Waybill: ${trip.reference}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const secDesc = [
      trip.secondaryFrom || trip.secondaryTo
        ? `Route: ${trip.secondaryFrom || '—'} → ${trip.secondaryTo || '—'}`
        : '',
      trip.secondaryCustomer ? `Client: ${trip.secondaryCustomer}` : '',
      trip.secondaryCargo ? `Cargo: ${trip.secondaryCargo}` : '',
      trip.secondaryContainerNo ? `Container: ${trip.secondaryContainerNo}` : '',
      trip.secondaryReference ? `Ref: ${trip.secondaryReference}` : '',
      trip.secondaryNotes ? `Notes: ${trip.secondaryNotes}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div className="space-y-5">
        {/* Invoice Banner */}
        <div className="print-break-inside-avoid flex flex-wrap items-center justify-between gap-4 rounded border-2 border-[#143042] bg-neutral-50 px-5 py-3.5">
          <div>
            <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-neutral-500">
              Customer Invoice / Shipment Payment · {trip.tripType || 'One-way'}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xl font-display font-bold uppercase tracking-wide text-neutral-900">
              <span>{origin}</span>
              {trip.via ? (
                <>
                  <ArrowRight size={18} />
                  <span className="text-neutral-600">{trip.via}</span>
                </>
              ) : null}
              <ArrowRight size={18} />
              <span>{dest}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono-tab text-sm font-bold text-[#143042]">{invoiceNo}</div>
            {trip.jobNo && (
              <div className="font-mono-tab text-xs font-semibold text-neutral-900">
                Job: {trip.jobNo}
              </div>
            )}
            <div className="font-mono-tab text-xs text-neutral-600">Trip: {trip.tripNo}</div>
            <div className="font-mono-tab text-xs text-neutral-600">Date: {issueDate}</div>
          </div>
        </div>

        {/* Client & Shipment Details (no internal driver costs or fuel rates) */}
        <section className="print-break-inside-avoid grid sm:grid-cols-2 gap-6">
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-1.5 text-neutral-900">
              Bill To / Client
            </h3>
            <dl className="grid grid-cols-2 gap-x-4">
              <Field label="Customer" value={trip.customer || '—'} />
              <Field label="Job Number" value={trip.jobNo} mono />
              <Field label="Waybill / Reference" value={trip.reference} mono />
              <Field label="Status" value={trip.status} />
            </dl>
          </div>
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-1.5 text-neutral-900">
              Shipment Details
            </h3>
            <dl className="grid grid-cols-2 gap-x-4">
              <Field label="Cargo Description" value={trip.cargo} />
              <Field label="Container #" value={trip.containerNo ? fmtCont(trip.containerNo) : '—'} mono />
              <Field label="Truck Plate" value={trip.truckPlate} mono />
              <Field label="Trip Type" value={trip.tripType || 'One-way'} />
            </dl>
          </div>
        </section>

        {/* Shipment Payment Summary */}
        <section className="print-break-inside-avoid">
          <h3 className="font-display text-sm font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            Shipment Payment Summary
          </h3>
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-neutral-100 text-left uppercase tracking-wider text-neutral-700">
                <th className="border border-neutral-400 px-3 py-2 w-10">#</th>
                <th className="border border-neutral-400 px-3 py-2">Service</th>
                <th className="border border-neutral-400 px-3 py-2">Shipment Details</th>
                <th className="border border-neutral-400 px-3 py-2 text-right w-40">
                  Amount ({currency})
                </th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-neutral-400 px-3 py-3 font-mono-tab text-neutral-600 align-top">
                  1
                </td>
                <td className="border border-neutral-400 px-3 py-3 font-semibold text-neutral-900 align-top">
                  Primary Trip / Shipment Charge
                </td>
                <td className="border border-neutral-400 px-3 py-3 text-neutral-700 align-top">
                  {description}
                  {(trip.customerPaymentMethod || trip.customerPaymentStatus) && (
                    <div className="mt-1 text-[11px] font-semibold text-neutral-900">
                      Payment: {[trip.customerPaymentMethod, trip.customerPaymentStatus, trip.customerPaymentRef].filter(Boolean).join(' · ')}
                    </div>
                  )}
                </td>
                <td className="border border-neutral-400 px-3 py-3 text-right font-mono-tab font-semibold text-neutral-900 align-top">
                  {fmtMoney(saleAmount, currency)}
                </td>
              </tr>
              {trip.secondaryEnabled && (
                <tr>
                  <td className="border border-neutral-400 px-3 py-3 font-mono-tab text-neutral-600 align-top">
                    2
                  </td>
                  <td className="border border-neutral-400 px-3 py-3 font-semibold text-neutral-900 align-top">
                    Secondary / Combined Shipment
                  </td>
                  <td className="border border-neutral-400 px-3 py-3 text-neutral-700 align-top">
                    {secDesc || 'Combined secondary container / shipment'}
                  </td>
                  <td className="border border-neutral-400 px-3 py-3 text-right font-mono-tab font-semibold text-neutral-900 align-top">
                    {secondarySale > 0 ? fmtMoney(secondarySale, currency) : 'Included'}
                  </td>
                </tr>
              )}
              <tr className="bg-neutral-100">
                <td
                  colSpan={3}
                  className="border border-neutral-400 px-3 py-2.5 text-right font-display text-sm font-bold uppercase tracking-wider text-neutral-900"
                >
                  Total Payment for Trip / Shipment
                </td>
                <td className="border border-neutral-400 px-3 py-2.5 text-right font-mono-tab text-base font-bold text-[#143042]">
                  {fmtMoney(totalInvoice, currency)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        {/* Remarks */}
        {trip.notes && (
          <section className="print-break-inside-avoid">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider border-b border-neutral-400 pb-1 mb-1.5 text-neutral-900">
              Notes / Remarks
            </h3>
            <p className="rounded border border-neutral-300 p-2.5 text-xs text-neutral-800 whitespace-pre-wrap">
              {trip.notes}
            </p>
          </section>
        )}

        {/* Clean Signatures directly after Notes */}
        <section className="print-break-inside-avoid pt-6">
          <div className="grid grid-cols-2 gap-12 pt-4">
            <div className="text-center">
              <div className="border-b border-neutral-900 h-12" />
              <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-800">
                Authorized Signature & Stamp
              </p>
            </div>
            <div className="text-center">
              <div className="border-b border-neutral-900 h-12" />
              <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-800">
                Customer / Received By
              </p>
            </div>
          </div>
        </section>
      </div>
    );
  };

  const renderTrip = (trip: Trip) => {
    const truck = data.trucks.find((t) => t.id === trip.truckId);
    const driver = data.drivers.find((d) => d.id === trip.driverId);
    const container = data.containers.find((c) => c.id === trip.containerId);

    const istMeta = truck?.istimara ? expiryMeta(truck.istimara) : { text: '', tone: null };
    const fahasMeta = truck?.fahas ? expiryMeta(truck.fahas) : { text: '', tone: null };
    const licMeta = driver?.licenseExpiry ? expiryMeta(driver.licenseExpiry) : { text: '', tone: null };
    const iqMeta = driver?.iqamaExpiry ? expiryMeta(driver.iqamaExpiry) : { text: '', tone: null };

    return (
      <div className="space-y-6">
        {/* Route banner */}
        <div className="print-break-inside-avoid flex flex-wrap items-center justify-between gap-4 rounded border-2 border-neutral-900 bg-neutral-50 px-5 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-3 text-xl font-display font-bold uppercase tracking-wide text-neutral-900">
              <span>{placeName(derived, trip.fromId, trip.fromName) || 'Origin not set'}</span>
              {trip.via ? (
                <>
                  <ArrowRight size={20} />
                  <span className="text-neutral-600">{trip.via}</span>
                </>
              ) : null}
              <ArrowRight size={20} />
              <span>{placeName(derived, trip.toId, trip.toName) || 'Destination'}</span>
            </div>
            <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-600">
              {trip.tripType || 'One-way'}
              {trip.kmOilChange ? ` · ${trip.kmOilChange}` : ''}
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono-tab text-sm font-semibold text-neutral-900">
              {trip.tripNo}
            </div>
            <div className="font-display text-sm font-bold uppercase tracking-wider text-neutral-700">
              Status: {trip.status}
            </div>
          </div>
        </div>

        {/* Trip & Cargo Details */}
        <section className="print-break-inside-avoid">
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            1. Trip & Cargo Details
          </h3>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2">
            <Field label="Customer" value={trip.customer} />
            <Field label="Cargo description" value={trip.cargo} />
            <Field label="Waybill / reference" value={trip.reference} mono />
            <Field label="Container number" value={fmtCont(trip.containerNo)} mono />
            <Field
              label="Container size / type"
              value={[container?.size, container?.type].filter(Boolean).join(' · ')}
            />
            <Field label="Shipping line" value={container?.line} />
          </dl>
          {trip.secondaryEnabled && (
            <div className="mt-3 rounded border border-neutral-300 bg-neutral-50 p-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-700 mb-1.5">
                Secondary / Combined Shipment
              </p>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1">
                <Field label="2nd Container #" value={trip.secondaryContainerNo} mono />
                <Field label="2nd Route" value={[trip.secondaryFrom, trip.secondaryTo].filter(Boolean).join(' → ')} />
                <Field label="2nd Customer / Cargo" value={[trip.secondaryCustomer, trip.secondaryCargo].filter(Boolean).join(' · ')} />
                <Field label="2nd Ref / Notes" value={[trip.secondaryReference, trip.secondaryNotes].filter(Boolean).join(' · ')} />
              </dl>
            </div>
          )}
        </section>

        {/* Vehicle & Driver Details */}
        <div className="grid sm:grid-cols-2 gap-6 print-break-inside-avoid">
          <section>
            <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
              2. Truck Details
            </h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <Field label="Plate number" value={trip.truckPlate} mono />
              <Field label="Type" value={truck?.type} />
              <Field label="Make & model" value={truck?.make} />
              <Field label="Year" value={truck?.year} mono />
              <Field label="Trailer plate" value={truck?.trailer} mono />
              <Field label="Istimara expiry" value={fmtDate(truck?.istimara)} mono note={istMeta.text} />
              <Field label="Fahas expiry" value={fmtDate(truck?.fahas)} mono note={fahasMeta.text} />
            </dl>
          </section>

          <section>
            <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
              3. Driver Details
            </h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
              <Field label="Full name" value={trip.driverName || driver?.name} />
              <Field label="Mobile number" value={driver?.phone} mono />
              <Field label="Iqama / ID" value={driver?.iqama} mono />
              <Field label="Nationality" value={driver?.nationality} />
              <Field label="Licence number" value={driver?.licenseNo} mono />
              <Field
                label="Licence expiry"
                value={fmtDate(driver?.licenseExpiry)}
                mono
                note={licMeta.text}
              />
              <Field
                label="Iqama expiry"
                value={fmtDate(driver?.iqamaExpiry)}
                mono
                note={iqMeta.text}
              />
            </dl>
          </section>
        </div>

        {/* Timeline */}
        <section className="print-break-inside-avoid">
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            4. Trip Timeline
          </h3>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2">
            <Field label="Created" value={fmtFullDateTime(trip.ts)} mono />
            <Field label="Loaded at" value={fmtFullDateTime(trip.loadedAt)} mono />
            <Field label="Departed at" value={fmtFullDateTime(trip.departedAt)} mono />
            <Field label="Delivered at" value={fmtFullDateTime(trip.deliveredAt)} mono />
          </dl>
        </section>

        {/* Fuel & Cost Summary (if entered) */}
        {(trip.distanceKm || trip.totalCost) ? (
          <section className="print-break-inside-avoid">
            <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
              5. Distance, Fuel & Cost Summary
            </h3>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2">
              <Field label="Distance" value={`${(trip.distanceKm || 0).toLocaleString('en-US')} km`} mono />
              <Field label={`Diesel (${trip.fuelRatePerKm || DEFAULT_FUEL_RATE_PER_KM} L/km)`} value={`${(trip.dieselLiters || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })} L`} mono />
              <Field label="Diesel cost" value={fmtMoney(trip.dieselCost, currency)} mono />
              <Field label="Total trip cost" value={fmtMoney(trip.totalCost, currency)} mono />
            </dl>
          </section>
        ) : null}

        {/* Remarks */}
        <section className="print-break-inside-avoid">
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            {(trip.distanceKm || trip.totalCost) ? '6.' : '5.'} Remarks & Instructions
          </h3>
          <p className="min-h-[48px] rounded border border-neutral-300 p-3 text-sm text-neutral-800 whitespace-pre-wrap">
            {trip.notes || 'No remarks recorded.'}
          </p>
        </section>

        {/* Signature Blocks */}
        <section className="print-break-inside-avoid grid grid-cols-3 gap-6 pt-10">
          {['Dispatcher Signature', 'Driver Signature', 'Receiver Signature & Stamp'].map(
            (sig) => (
              <div key={sig} className="text-center">
                <div className="border-b border-neutral-800 h-12" />
                <p className="mt-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-700">
                  {sig}
                </p>
              </div>
            )
          )}
        </section>
      </div>
    );
  };

  const renderDriver = (driver: Driver) => {
    const info = driverInfo(driver, derived);
    const trips = data.trips
      .filter((t) => t.driverId === driver.id)
      .sort((a, b) => b.ts - a.ts);

    return (
      <div className="space-y-6">
        <section className="print-break-inside-avoid">
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            Driver Profile
          </h3>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2">
            <Field label="Full name" value={driver.name} />
            <Field label="Iqama / national ID" value={driver.iqama} mono />
            <Field label="Nationality" value={driver.nationality} />
            <Field label="Mobile number" value={driver.phone} mono />
            <Field label="Driving licence number" value={driver.licenseNo} mono />
            <Field label="Current status" value={info.s} />
            <Field
              label="Licence expiry"
              value={fmtDate(driver.licenseExpiry)}
              mono
              note={expiryMeta(driver.licenseExpiry).text}
            />
            <Field
              label="Iqama expiry"
              value={fmtDate(driver.iqamaExpiry)}
              mono
              note={expiryMeta(driver.iqamaExpiry).text}
            />
            <Field label="Total recorded trips" value={String(trips.length)} mono />
          </dl>
          {driver.notes && (
            <p className="mt-3 rounded border border-neutral-300 p-2.5 text-xs text-neutral-800">
              <strong>Notes:</strong> {driver.notes}
            </p>
          )}
        </section>

        <section>
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            Trip History ({trips.length})
          </h3>
          {trips.length === 0 ? (
            <p className="text-sm text-neutral-600 py-4">No trips recorded for this driver yet.</p>
          ) : (
            <table className="w-full text-xs border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 text-left">
                  <th className="border border-neutral-300 px-2.5 py-2">Trip #</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Date</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Truck</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Route</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Customer / Cargo</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {trips.map((t) => (
                  <tr key={t.id}>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-mono-tab">{t.tripNo}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-mono-tab">{fmtFullDateTime(t.ts)}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-mono-tab">{t.truckPlate}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5">{routeText(derived, t)}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5">
                      {[t.customer, t.cargo].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-semibold">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <div className="print-break-inside-avoid grid grid-cols-2 gap-10 pt-8">
          <div className="text-center">
            <div className="border-b border-neutral-800 h-10" />
            <p className="mt-1 text-[11px] font-semibold uppercase text-neutral-700">
              Driver Signature
            </p>
          </div>
          <div className="text-center">
            <div className="border-b border-neutral-800 h-10" />
            <p className="mt-1 text-[11px] font-semibold uppercase text-neutral-700">
              Fleet Manager Signature
            </p>
          </div>
        </div>
      </div>
    );
  };

  const renderTruck = (truck: Truck) => {
    const info = truckInfo(truck, derived);
    const trips = data.trips
      .filter((t) => t.truckId === truck.id)
      .sort((a, b) => b.ts - a.ts);

    return (
      <div className="space-y-6">
        <section className="print-break-inside-avoid">
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            Vehicle Details
          </h3>
          <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-2">
            <Field label="Plate number" value={truck.plate} mono />
            <Field label="Truck type" value={truck.type} />
            <Field label="Make & model" value={truck.make} />
            <Field label="Year" value={truck.year} mono />
            <Field label="Trailer plate" value={truck.trailer} mono />
            <Field label="Current status" value={`${info.s} — ${info.where}`} />
            <Field
              label="Istimara expiry"
              value={fmtDate(truck.istimara)}
              mono
              note={expiryMeta(truck.istimara).text}
            />
            <Field
              label="Fahas expiry"
              value={fmtDate(truck.fahas)}
              mono
              note={expiryMeta(truck.fahas).text}
            />
            <Field
              label="Home base city"
              value={truck.baseId ? derived.placesById[truck.baseId]?.name : ''}
            />
          </dl>
          {truck.notes && (
            <p className="mt-3 rounded border border-neutral-300 p-2.5 text-xs text-neutral-800">
              <strong>Notes:</strong> {truck.notes}
            </p>
          )}
        </section>

        <section>
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            Trip History ({trips.length})
          </h3>
          {trips.length === 0 ? (
            <p className="text-sm text-neutral-600 py-4">No trips recorded for this truck yet.</p>
          ) : (
            <table className="w-full text-xs border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 text-left">
                  <th className="border border-neutral-300 px-2.5 py-2">Trip #</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Date</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Driver</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Route</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Container / Cargo</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {trips.map((t) => (
                  <tr key={t.id}>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-mono-tab">{t.tripNo}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-mono-tab">{fmtFullDateTime(t.ts)}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5">{t.driverName || '—'}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5">{routeText(derived, t)}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5">
                      {[fmtCont(t.containerNo), t.cargo].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-semibold">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    );
  };

  const renderContainer = (container: Container) => {
    const trips = data.trips
      .filter((t) => t.containerId === container.id)
      .sort((a, b) => b.ts - a.ts);

    return (
      <div className="space-y-6">
        <section className="print-break-inside-avoid">
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            Container Details
          </h3>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2">
            <Field label="Container number" value={fmtCont(container.number)} mono />
            <Field label="Size" value={container.size} />
            <Field label="Type" value={container.type} />
            <Field label="Shipping line" value={container.line} />
          </dl>
        </section>
        <section>
          <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
            Movement Log ({trips.length})
          </h3>
          {trips.length === 0 ? (
            <p className="text-sm text-neutral-600 py-4">No movements recorded yet.</p>
          ) : (
            <table className="w-full text-xs border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 text-left">
                  <th className="border border-neutral-300 px-2.5 py-2">Trip #</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Truck</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Driver</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Route</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {trips.map((t) => (
                  <tr key={t.id}>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-mono-tab">{t.tripNo}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-mono-tab">{t.truckPlate}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5">{t.driverName || '—'}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5">{routeText(derived, t)}</td>
                    <td className="border border-neutral-300 px-2.5 py-1.5 font-semibold">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    );
  };

  const renderReport = (
    kind: 'dashboard' | 'maintenance' | 'sales' | 'trips' | 'trucks' | 'drivers' | 'containers' | 'places',
    rows?: Record<string, unknown>[],
    filterSummary?: string
  ) => {
    if (kind === 'maintenance') {
      const tripList = ((rows as unknown as Trip[]) || [...data.trips]).sort(
        (a, b) => (b.ts || 0) - (a.ts || 0)
      );
      const enriched = tripList.map((trip) => ({
        trip,
        costs: computeTripCosts({
          distanceKm: trip.distanceKm ?? 0,
          fuelRatePerKm: trip.fuelRatePerKm || branding.defaultFuelRate || DEFAULT_FUEL_RATE_PER_KM,
          dieselPricePerLiter: trip.dieselPricePerLiter ?? branding.defaultDieselPrice ?? 0,
          driverAllowance: trip.driverAllowance ?? 0,
          maintenanceCost: trip.maintenanceCost ?? 0,
          repairCost: trip.repairCost ?? 0,
          otherExpense: trip.otherExpense ?? 0,
          tripBudget: trip.tripBudget ?? 0,
        }),
      }));
      const sum = enriched.reduce(
        (acc, { costs }) => ({
          km: round2(acc.km + costs.distanceKm),
          liters: round2(acc.liters + costs.dieselLiters),
          diesel: round2(acc.diesel + costs.dieselCost),
          driver: round2(acc.driver + costs.driverAllowance),
          maint: round2(acc.maint + costs.maintenanceCost),
          repair: round2(acc.repair + costs.repairCost),
          other: round2(acc.other + costs.otherExpense),
          total: round2(acc.total + costs.totalCost),
        }),
        { km: 0, liters: 0, diesel: 0, driver: 0, maint: 0, repair: 0, other: 0, total: 0 }
      );
      return (
        <div className="space-y-4">
          <p className="text-xs text-neutral-600">
            {filterSummary || 'All trips'} · Total trips: <strong>{enriched.length}</strong>
          </p>
          <div className="grid grid-cols-5 gap-2 border border-neutral-300 p-3 bg-neutral-50 text-center">
            <div>
              <b className="font-mono-tab text-sm">{sum.km.toLocaleString('en-US')} km</b>
              <span className="block text-[10px] uppercase text-neutral-600">Distance</span>
            </div>
            <div>
              <b className="font-mono-tab text-sm">{sum.liters.toLocaleString('en-US', { maximumFractionDigits: 1 })} L</b>
              <span className="block text-[10px] uppercase text-neutral-600">Diesel ({fmtMoney(sum.diesel, currency)})</span>
            </div>
            <div>
              <b className="font-mono-tab text-sm">{fmtMoney(sum.maint, currency)}</b>
              <span className="block text-[10px] uppercase text-neutral-600">Maintenance</span>
            </div>
            <div>
              <b className="font-mono-tab text-sm">{fmtMoney(sum.repair, currency)}</b>
              <span className="block text-[10px] uppercase text-neutral-600">Repair</span>
            </div>
            <div>
              <b className="font-mono-tab text-sm">{fmtMoney(sum.total, currency)}</b>
              <span className="block text-[10px] uppercase text-neutral-600">Total Cost</span>
            </div>
          </div>
          <table className="w-full text-[11px] border-collapse border border-neutral-300">
            <thead>
              <tr className="bg-neutral-100 text-left">
                <th className="border border-neutral-300 px-1.5 py-1.5">Trip #</th>
                <th className="border border-neutral-300 px-1.5 py-1.5">Truck</th>
                <th className="border border-neutral-300 px-1.5 py-1.5">Route</th>
                <th className="border border-neutral-300 px-1.5 py-1.5 text-right">km</th>
                <th className="border border-neutral-300 px-1.5 py-1.5 text-right">Diesel (L)</th>
                <th className="border border-neutral-300 px-1.5 py-1.5 text-right">Diesel</th>
                <th className="border border-neutral-300 px-1.5 py-1.5 text-right">Driver</th>
                <th className="border border-neutral-300 px-1.5 py-1.5 text-right">Maint.</th>
                <th className="border border-neutral-300 px-1.5 py-1.5 text-right">Repair</th>
                <th className="border border-neutral-300 px-1.5 py-1.5 text-right">Other</th>
                <th className="border border-neutral-300 px-1.5 py-1.5 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {enriched.map(({ trip, costs }) => (
                <tr key={trip.id}>
                  <td className="border border-neutral-300 px-1.5 py-1 font-mono-tab">{trip.tripNo}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 font-mono-tab">{trip.truckPlate}</td>
                  <td className="border border-neutral-300 px-1.5 py-1">{routeText(derived, trip)}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 text-right font-mono-tab">{costs.distanceKm}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 text-right font-mono-tab">{costs.dieselLiters}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 text-right font-mono-tab">{costs.dieselCost.toFixed(2)}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 text-right font-mono-tab">{costs.driverAllowance.toFixed(2)}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 text-right font-mono-tab">{costs.maintenanceCost.toFixed(2)}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 text-right font-mono-tab">{costs.repairCost.toFixed(2)}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 text-right font-mono-tab">{costs.otherExpense.toFixed(2)}</td>
                  <td className="border border-neutral-300 px-1.5 py-1 text-right font-mono-tab font-semibold">{costs.totalCost.toFixed(2)}</td>
                </tr>
              ))}
              <tr className="bg-neutral-100 font-bold">
                <td colSpan={3} className="border border-neutral-300 px-1.5 py-1.5 text-right uppercase">
                  Totals ({currency})
                </td>
                <td className="border border-neutral-300 px-1.5 py-1.5 text-right font-mono-tab">{sum.km}</td>
                <td className="border border-neutral-300 px-1.5 py-1.5 text-right font-mono-tab">{sum.liters}</td>
                <td className="border border-neutral-300 px-1.5 py-1.5 text-right font-mono-tab">{sum.diesel.toFixed(2)}</td>
                <td className="border border-neutral-300 px-1.5 py-1.5 text-right font-mono-tab">{sum.driver.toFixed(2)}</td>
                <td className="border border-neutral-300 px-1.5 py-1.5 text-right font-mono-tab">{sum.maint.toFixed(2)}</td>
                <td className="border border-neutral-300 px-1.5 py-1.5 text-right font-mono-tab">{sum.repair.toFixed(2)}</td>
                <td className="border border-neutral-300 px-1.5 py-1.5 text-right font-mono-tab">{sum.other.toFixed(2)}</td>
                <td className="border border-neutral-300 px-1.5 py-1.5 text-right font-mono-tab">{sum.total.toFixed(2)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      );
    }

    if (kind === 'sales') {
      const monthFilter =
        (rows && rows[0] && typeof rows[0].monthFilter === 'string' && rows[0].monthFilter) || 'ALL';
      const fin = computeMonthlyFinancials(
        data,
        {
          defaultFuelRate: branding.defaultFuelRate || DEFAULT_FUEL_RATE_PER_KM,
          defaultDieselPrice: branding.defaultDieselPrice ?? 0,
        },
        monthFilter
      );
      const { totals } = fin;
      const isProfit = totals.netProfit >= 0;

      return (
        <div className="space-y-5">
          {filterSummary && <p className="text-xs text-neutral-600">{filterSummary}</p>}
          <div className="grid grid-cols-4 gap-3 border border-neutral-300 p-3 bg-neutral-50 text-center">
            <div>
              <b className="font-mono-tab text-base text-emerald-700">
                {fmtMoney(totals.totalIncome, currency)}
              </b>
              <span className="block text-[10.5px] uppercase text-neutral-600">Total Incoming</span>
            </div>
            <div>
              <b className="font-mono-tab text-base text-red-700">
                {fmtMoney(totals.totalExpense, currency)}
              </b>
              <span className="block text-[10.5px] uppercase text-neutral-600">Total Outgoing</span>
            </div>
            <div>
              <b className={`font-mono-tab text-base ${isProfit ? 'text-emerald-700' : 'text-red-700'}`}>
                {isProfit ? '+' : '-'}
                {fmtMoney(Math.abs(totals.netProfit), currency)}
              </b>
              <span className="block text-[10.5px] uppercase text-neutral-600">
                {isProfit ? 'Net Profit' : 'Net Loss'}
              </span>
            </div>
            <div>
              <b className="font-mono-tab text-base text-neutral-900">
                {totals.marginPct !== null ? `${totals.marginPct}%` : '—'}
              </b>
              <span className="block text-[10.5px] uppercase text-neutral-600">Margin</span>
            </div>
          </div>

          <section>
            <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
              Monthly Profit &amp; Loss Summary
            </h3>
            <table className="w-full text-[11px] border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 text-left">
                  <th className="border border-neutral-300 px-2 py-1.5">Month</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Trips</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Trip Sales</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Other In</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Total In</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Trip Costs</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Other Out</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Total Out</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Net P/L</th>
                </tr>
              </thead>
              <tbody>
                {fin.scopedMonths.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="border border-neutral-300 px-3 py-4 text-center text-neutral-500">
                      No financial entries recorded for this period.
                    </td>
                  </tr>
                ) : (
                  fin.scopedMonths.map((r) => (
                    <tr key={r.month}>
                      <td className="border border-neutral-300 px-2 py-1.5 font-semibold">{r.label}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{r.tripsCount}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{r.tripSales.toFixed(2)}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{r.otherIncome.toFixed(2)}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab font-semibold">{r.totalIncome.toFixed(2)}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{r.tripCosts.toFixed(2)}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{r.otherExpenses.toFixed(2)}</td>
                      <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab font-semibold">{r.totalExpense.toFixed(2)}</td>
                      <td
                        className={`border border-neutral-300 px-2 py-1.5 text-right font-mono-tab font-bold ${
                          r.netProfit >= 0 ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {r.netProfit >= 0 ? '+' : '-'}
                        {Math.abs(r.netProfit).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
                {fin.scopedMonths.length > 0 && (
                  <tr className="bg-neutral-100 font-bold">
                    <td className="border border-neutral-300 px-2 py-1.5">TOTAL</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{totals.tripsCount}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{totals.tripSales.toFixed(2)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{totals.otherIncome.toFixed(2)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{totals.totalIncome.toFixed(2)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{totals.tripCosts.toFixed(2)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{totals.otherExpenses.toFixed(2)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{totals.totalExpense.toFixed(2)}</td>
                    <td
                      className={`border border-neutral-300 px-2 py-1.5 text-right font-mono-tab ${
                        isProfit ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {isProfit ? '+' : '-'}
                      {Math.abs(totals.netProfit).toFixed(2)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <section>
            <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
              Transactions ({fin.transactions.length})
            </h3>
            <table className="w-full text-[10.5px] border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 text-left">
                  <th className="border border-neutral-300 px-2 py-1.5">Date</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Type</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Category</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Description</th>
                  <th className="border border-neutral-300 px-2 py-1.5">Party</th>
                  <th className="border border-neutral-300 px-2 py-1.5 text-right">Amount ({currency})</th>
                </tr>
              </thead>
              <tbody>
                {fin.transactions.slice(0, 60).map((tx) => (
                  <tr key={tx.id}>
                    <td className="border border-neutral-300 px-2 py-1 font-mono-tab">{fmtDate(tx.date)}</td>
                    <td className="border border-neutral-300 px-2 py-1">{tx.type === 'income' ? 'Incoming' : 'Outgoing'}</td>
                    <td className="border border-neutral-300 px-2 py-1">{tx.category}</td>
                    <td className="border border-neutral-300 px-2 py-1">{tx.title}</td>
                    <td className="border border-neutral-300 px-2 py-1">{tx.party}</td>
                    <td
                      className={`border border-neutral-300 px-2 py-1 text-right font-mono-tab font-semibold ${
                        tx.type === 'income' ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {tx.amount.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      );
    }

    if (kind === 'dashboard') {
      const infos = data.trucks.map((t) => ({ t, i: truckInfo(t, derived) }));
      return (
        <div className="space-y-5">
          {filterSummary && <p className="text-xs text-neutral-600">{filterSummary}</p>}
          <div className="grid grid-cols-4 gap-3 border border-neutral-300 p-3 bg-neutral-50 text-center">
            <div>
              <b className="font-display text-2xl">{infos.filter((x) => x.i.s === 'On the way').length}</b>
              <span className="block text-[11px] uppercase text-neutral-600">On the way</span>
            </div>
            <div>
              <b className="font-display text-2xl">{infos.filter((x) => x.i.s === 'Loaded').length}</b>
              <span className="block text-[11px] uppercase text-neutral-600">Loaded</span>
            </div>
            <div>
              <b className="font-display text-2xl">
                {infos.filter((x) => x.i.s === 'Standing' || x.i.s === 'Assigned').length}
              </b>
              <span className="block text-[11px] uppercase text-neutral-600">Standing</span>
            </div>
            <div>
              <b className="font-display text-2xl">{data.trucks.length}</b>
              <span className="block text-[11px] uppercase text-neutral-600">Total trucks</span>
            </div>
          </div>

          <section>
            <h3 className="font-display text-base font-bold uppercase tracking-wider border-b-2 border-neutral-900 pb-1 mb-2 text-neutral-900">
              Current Fleet Positions
            </h3>
            <table className="w-full text-xs border-collapse border border-neutral-300">
              <thead>
                <tr className="bg-neutral-100 text-left">
                  <th className="border border-neutral-300 px-2.5 py-2">Plate</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Status</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Location / Route</th>
                  <th className="border border-neutral-300 px-2.5 py-2">Driver</th>
                </tr>
              </thead>
              <tbody>
                {infos
                  .sort((a, b) => a.t.plate.localeCompare(b.t.plate))
                  .map(({ t, i }) => (
                    <tr key={t.id}>
                      <td className="border border-neutral-300 px-2.5 py-1.5 font-mono-tab font-semibold">{t.plate}</td>
                      <td className="border border-neutral-300 px-2.5 py-1.5">{i.s}</td>
                      <td className="border border-neutral-300 px-2.5 py-1.5">{i.where}</td>
                      <td className="border border-neutral-300 px-2.5 py-1.5">{i.trip?.driverName || '—'}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </section>
        </div>
      );
    }

    const list = rows || (data[kind] as unknown as Record<string, unknown>[]);
    return (
      <div className="space-y-3">
        <p className="text-xs text-neutral-600">
          {filterSummary || 'All records'} · Total: <strong>{list.length}</strong>
        </p>
        <table className="w-full text-xs border-collapse border border-neutral-300">
          <thead>
            <tr className="bg-neutral-100 text-left">
              {kind === 'trips' && (
                <>
                  <th className="border border-neutral-300 px-2 py-2">Trip #</th>
                  <th className="border border-neutral-300 px-2 py-2">Truck</th>
                  <th className="border border-neutral-300 px-2 py-2">Driver</th>
                  <th className="border border-neutral-300 px-2 py-2">Route</th>
                  <th className="border border-neutral-300 px-2 py-2">Cargo / Customer</th>
                  <th className="border border-neutral-300 px-2 py-2">Status</th>
                </>
              )}
              {kind === 'trucks' && (
                <>
                  <th className="border border-neutral-300 px-2 py-2">Plate</th>
                  <th className="border border-neutral-300 px-2 py-2">Type</th>
                  <th className="border border-neutral-300 px-2 py-2">Status</th>
                  <th className="border border-neutral-300 px-2 py-2">Where</th>
                  <th className="border border-neutral-300 px-2 py-2">Istimara</th>
                  <th className="border border-neutral-300 px-2 py-2">Fahas</th>
                </>
              )}
              {kind === 'drivers' && (
                <>
                  <th className="border border-neutral-300 px-2 py-2">Name</th>
                  <th className="border border-neutral-300 px-2 py-2">Iqama / ID</th>
                  <th className="border border-neutral-300 px-2 py-2">Mobile</th>
                  <th className="border border-neutral-300 px-2 py-2">Licence exp.</th>
                  <th className="border border-neutral-300 px-2 py-2">Iqama exp.</th>
                  <th className="border border-neutral-300 px-2 py-2">Status</th>
                </>
              )}
              {kind === 'containers' && (
                <>
                  <th className="border border-neutral-300 px-2 py-2">Container #</th>
                  <th className="border border-neutral-300 px-2 py-2">Size</th>
                  <th className="border border-neutral-300 px-2 py-2">Type</th>
                  <th className="border border-neutral-300 px-2 py-2">Line</th>
                  <th className="border border-neutral-300 px-2 py-2">Last Status</th>
                </>
              )}
              {kind === 'places' && (
                <>
                  <th className="border border-neutral-300 px-2 py-2">Place / Location</th>
                  <th className="border border-neutral-300 px-2 py-2">Type / Region</th>
                  <th className="border border-neutral-300 px-2 py-2">Customer &amp; Contact</th>
                  <th className="border border-neutral-300 px-2 py-2">Address / Map</th>
                  <th className="border border-neutral-300 px-2 py-2 text-right">Standing</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {kind === 'trips' &&
              (list as unknown as Trip[]).map((t) => (
                <tr key={t.id}>
                  <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{t.tripNo}</td>
                  <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{t.truckPlate}</td>
                  <td className="border border-neutral-300 px-2 py-1.5">{t.driverName || '—'}</td>
                  <td className="border border-neutral-300 px-2 py-1.5">{routeText(derived, t)}</td>
                  <td className="border border-neutral-300 px-2 py-1.5">
                    {[t.cargo, t.customer].filter(Boolean).join(' · ') || '—'}
                  </td>
                  <td className="border border-neutral-300 px-2 py-1.5 font-semibold">{t.status}</td>
                </tr>
              ))}
            {kind === 'trucks' &&
              (list as unknown as Truck[]).map((t) => {
                const i = truckInfo(t, derived);
                return (
                  <tr key={t.id}>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab font-semibold">{t.plate}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{t.type || '—'}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{i.s}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{i.where}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{fmtDate(t.istimara)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{fmtDate(t.fahas)}</td>
                  </tr>
                );
              })}
            {kind === 'drivers' &&
              (list as unknown as Driver[]).map((d) => (
                <tr key={d.id}>
                  <td className="border border-neutral-300 px-2 py-1.5 font-medium">{d.name}</td>
                  <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{d.iqama || '—'}</td>
                  <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{d.phone || '—'}</td>
                  <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{fmtDate(d.licenseExpiry)}</td>
                  <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{fmtDate(d.iqamaExpiry)}</td>
                  <td className="border border-neutral-300 px-2 py-1.5">{driverInfo(d, derived).s}</td>
                </tr>
              ))}
            {kind === 'containers' &&
              (list as unknown as Container[]).map((c) => {
                const last = derived.lastTripCont[c.id];
                return (
                  <tr key={c.id}>
                    <td className="border border-neutral-300 px-2 py-1.5 font-mono-tab">{fmtCont(c.number)}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{c.size || '—'}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{c.type || '—'}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{c.line || '—'}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{last?.status || 'No trip yet'}</td>
                  </tr>
                );
              })}
            {kind === 'places' &&
              (list as unknown as Place[]).map((p) => {
                const s = placeStats(p.id, data, derived);
                return (
                  <tr key={p.id}>
                    <td className="border border-neutral-300 px-2 py-1.5 font-medium">{p.name}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">{[p.type, p.region].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="border border-neutral-300 px-2 py-1.5">
                      {[p.customerName, p.contactPerson, p.phone].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-[10.5px] break-all">
                      {[p.address, p.mapUrl].filter(Boolean).join(' · ') || p.notes || '—'}
                    </td>
                    <td className="border border-neutral-300 px-2 py-1.5 text-right font-mono-tab">{s.standing}</td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="print-root fixed inset-0 z-50 flex flex-col bg-black/65 p-3 sm:p-6 overflow-y-auto">
      {/* Screen-only toolbar */}
      <div className="no-print mx-auto mb-3 flex w-full max-w-4xl items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 text-[var(--ink)]">
        <span className="text-sm font-medium truncate">Print Preview — {docTitle}</span>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
          >
            <Printer size={14} />
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--line)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer"
          >
            <X size={14} />
            Close
          </button>
        </div>
      </div>

      {/* Crisp Printable Paper Sheet */}
      <div className="print-sheet mx-auto w-full max-w-4xl rounded-lg bg-white text-neutral-900 p-6 sm:p-10 shadow-xl">
        {/* Letterhead */}
        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#143042] pb-4 mb-6">
          <div className="flex items-start gap-3">
            {branding.logoDataUrl && (
              <img
                src={branding.logoDataUrl}
                alt={appName}
                className="h-16 w-auto max-w-[190px] object-contain rounded shrink-0"
              />
            )}
            <div>
              <h1 className="font-display text-3xl font-bold uppercase tracking-[0.07em] text-[#143042] leading-none">
                {appName}
              </h1>
              <p className="mt-1 text-xs font-medium text-neutral-600">
                {companyName}
                {branch}
              </p>
              {contactLine && (
                <p className="mt-0.5 text-[11px] text-neutral-500">{contactLine}</p>
              )}
            </div>
          </div>
          <div className="text-right text-xs text-neutral-600">
            <p className="font-display text-base font-bold uppercase tracking-wide text-neutral-900">
              {docTitle}
            </p>
            <p className="mt-0.5 font-mono-tab">Printed: {printedAt}</p>
            <p>Prepared by: {printedBy}</p>
          </div>
        </header>

        {target.type === 'paybill' && renderPaybill(target.trip)}
        {target.type === 'invoice' && renderCustomerInvoice(target.trip)}
        {target.type === 'trip' && renderTrip(target.trip)}
        {target.type === 'driver' && renderDriver(target.driver)}
        {target.type === 'truck' && renderTruck(target.truck)}
        {target.type === 'container' && renderContainer(target.container)}
        {target.type === 'report' &&
          renderReport(target.kind, target.rows, target.filterSummary)}

        <footer className="mt-8 border-t border-neutral-300 pt-3 flex items-center justify-between text-[10.5px] text-neutral-500">
          <span>{appName} Fleet Trip Register</span>
          {target.type !== 'paybill' && target.type !== 'invoice' && (
            <span className="font-mono-tab">{printedAt}</span>
          )}
        </footer>
      </div>
    </div>
  );
};
