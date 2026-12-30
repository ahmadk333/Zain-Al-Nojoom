import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  MapPin,
  Plus,
  Printer,
  Route,
  Smartphone,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { buildMonthChoices, shiftMonthKey } from '../lib/driverPortal';
import {
  computeMonthlyFinancials,
  computeTripTotalRevenue,
  downloadCsv,
  fmtDate,
  fmtFullDateTime,
  fmtMoney,
  fmtMonthLabel,
  isoDate,
  monthKeyFromDate,
  monthKeyFromTs,
  routeText,
} from '../lib/fleet';
import { LedgerEntry, PrintTarget, Trip } from '../types';

interface MonthlyViewProps {
  onNewTripForMonth: (monthKey: string) => void;
  onEditTrip: (trip: Trip) => void;
  onNewExpenseForMonth: (monthKey: string) => void;
  onEditLedger: (entry: LedgerEntry) => void;
  onNavigateUploads: () => void;
  onPrint: (target: PrintTarget) => void;
}

type MonthTab = 'trips' | 'ledger' | 'drivers' | 'uploads';

export const MonthlyView: React.FC<MonthlyViewProps> = ({
  onNewTripForMonth,
  onEditTrip,
  onNewExpenseForMonth,
  onEditLedger,
  onNavigateUploads,
  onPrint,
}) => {
  const { branding } = useAuth();
  const { data, derived, driverSubmissions } = useFleet();
  const currency = branding.currency || 'SAR';

  const financials = useMemo(
    () =>
      computeMonthlyFinancials(data, {
        defaultFuelRate: branding.defaultFuelRate,
        defaultDieselPrice: branding.defaultDieselPrice,
      }),
    [branding.defaultDieselPrice, branding.defaultFuelRate, data]
  );

  const monthChoices = useMemo(() => {
    const existing = [
      ...financials.allMonths.map((m) => m.month),
      ...driverSubmissions.map((s) => s.monthKey),
    ];
    return buildMonthChoices(existing);
  }, [driverSubmissions, financials.allMonths]);

  // Default to the latest month that has real trips/data (e.g. November 2026), else current month
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    if (financials.allMonths.length > 0) return financials.allMonths[0].month;
    return monthChoices[0] || isoDate(Date.now()).slice(0, 7);
  });
  const [activeTab, setActiveTab] = useState<MonthTab>('trips');

  const monthTrips = useMemo(
    () =>
      data.trips
        .filter((t) => monthKeyFromTs(t.deliveredAt || t.ts) === selectedMonth)
        .sort((a, b) => (a.ts || 0) - (b.ts || 0)),
    [data.trips, selectedMonth]
  );

  const monthLedger = useMemo(
    () =>
      (data.ledger || [])
        .filter((l) => monthKeyFromDate(l.date || isoDate(l.ts)) === selectedMonth)
        .sort((a, b) => (b.ts || 0) - (a.ts || 0)),
    [data.ledger, selectedMonth]
  );

  const monthUploads = useMemo(
    () => driverSubmissions.filter((s) => s.monthKey === selectedMonth),
    [driverSubmissions, selectedMonth]
  );

  const monthSummary = useMemo(() => {
    const row = financials.allMonths.find((m) => m.month === selectedMonth);
    const totalKm = monthTrips.reduce((s, t) => s + (Number(t.distanceKm) || 0), 0);
    const cashSales = monthTrips
      .filter((t) => t.customerPaymentMethod === 'Cash')
      .reduce((s, t) => s + computeTripTotalRevenue(t), 0);
    const bankSales = monthTrips
      .filter((t) => t.customerPaymentMethod !== 'Cash')
      .reduce((s, t) => s + computeTripTotalRevenue(t), 0);
    return {
      tripsCount: row?.tripsCount || 0,
      tripSales: row?.tripSales || 0,
      otherIncome: row?.otherIncome || 0,
      totalIncome: row?.totalIncome || 0,
      tripDiesel: row?.tripDiesel || 0,
      tripDriver: row?.tripDriver || 0,
      tripMaintRepair: row?.tripMaintRepair || 0,
      otherExpenses: row?.otherExpenses || 0,
      totalExpense: row?.totalExpense || 0,
      netProfit: row?.netProfit || 0,
      marginPct: row?.marginPct ?? null,
      totalKm,
      cashSales,
      bankSales,
    };
  }, [financials.allMonths, monthTrips, selectedMonth]);

  const driverBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        trips: number;
        km: number;
        diesel: number;
        pay: number;
        revenue: number;
        cashTrips: number;
        bankTrips: number;
      }
    >();
    for (const t of monthTrips) {
      if (t.status === 'Cancelled') continue;
      const key = t.driverName || 'Unassigned';
      const cur = map.get(key) || {
        name: key,
        trips: 0,
        km: 0,
        diesel: 0,
        pay: 0,
        revenue: 0,
        cashTrips: 0,
        bankTrips: 0,
      };
      cur.trips += 1;
      cur.km += Number(t.distanceKm) || 0;
      cur.diesel += Number(t.dieselCost) || 0;
      cur.pay += Number(t.driverAllowance) || 0;
      cur.revenue += computeTripTotalRevenue(t);
      if (t.driverPaymentMethod === 'Cash') cur.cashTrips += 1;
      else if (t.driverPaymentMethod === 'Online / Bank') cur.bankTrips += 1;
      map.set(key, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.trips - a.trips);
  }, [monthTrips]);

  // All months comparison (chronological asc for bar chart, max value for scaling)
  const chartMonths = useMemo(() => {
    const allKeys = Array.from(new Set([...financials.allMonths.map((m) => m.month), selectedMonth])).sort(
      (a, b) => a.localeCompare(b)
    );
    return allKeys.slice(-8).map((k) => {
      const m = financials.allMonths.find((x) => x.month === k);
      return {
        month: k,
        label: fmtMonthLabel(k),
        income: m?.totalIncome || 0,
        expense: m?.totalExpense || 0,
        profit: m?.netProfit || 0,
        trips: m?.tripsCount || 0,
      };
    });
  }, [financials.allMonths, selectedMonth]);

  const chartMax = Math.max(
    1,
    ...chartMonths.map((m) => Math.max(m.income, m.expense, Math.abs(m.profit)))
  );

  const handleExportMonthCsv = () => {
    downloadCsv(
      `zain-monthly-${selectedMonth}.csv`,
      [
        'Trip #',
        'Date',
        'Truck',
        'Driver',
        'Container',
        'Customer',
        'Route',
        'KM',
        'Diesel',
        'Driver Pay',
        'Maintenance',
        'Revenue',
        'Customer Payment',
        'Customer Status',
        'Driver Payment',
      ],
      monthTrips.map((t) => [
        t.tripNo,
        isoDate(t.ts),
        t.truckPlate,
        t.driverName,
        t.containerNo,
        t.customer,
        routeText(derived, t),
        t.distanceKm ?? 0,
        t.dieselCost ?? 0,
        t.driverAllowance ?? 0,
        t.maintenanceCost ?? 0,
        computeTripTotalRevenue(t),
        t.customerPaymentMethod || '',
        t.customerPaymentStatus || '',
        t.driverPaymentMethod || '',
      ])
    );
  };

  return (
    <div className="space-y-5">
      {/* Month Navigator Header */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
              className="rounded-md border border-[var(--line)] p-2 hover:bg-[var(--surface-2)] cursor-pointer"
              aria-label="Previous month"
            >
              <ChevronLeft size={16} />
            </button>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-3 py-2 font-display text-xl font-semibold uppercase tracking-wide"
            >
              {Array.from(new Set([selectedMonth, ...monthChoices]))
                .sort((a, b) => b.localeCompare(a))
                .map((m) => (
                  <option key={m} value={m}>
                    {fmtMonthLabel(m)}
                  </option>
                ))}
            </select>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
              className="rounded-md border border-[var(--line)] p-2 hover:bg-[var(--surface-2)] cursor-pointer"
              aria-label="Next month"
            >
              <ChevronRight size={16} />
            </button>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => {
                if (e.target.value) setSelectedMonth(e.target.value);
              }}
              aria-label="Jump to any month"
              className="hidden sm:block rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-2 text-xs font-mono-tab"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNewTripForMonth(selectedMonth)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              <Plus size={14} />
              Add Trip
            </button>
            <button
              type="button"
              onClick={() => onNewExpenseForMonth(selectedMonth)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <Wallet size={14} />
              Add Expense
            </button>
            <button
              type="button"
              onClick={handleExportMonthCsv}
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <Download size={14} />
              CSV
            </button>
            <button
              type="button"
              onClick={() =>
                onPrint({
                  type: 'report',
                  kind: 'sales',
                  filterSummary: `Monthly report: ${fmtMonthLabel(selectedMonth)}`,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
            >
              <Printer size={14} />
              Print
            </button>
          </div>
        </div>

        {/* Quick Month Switch Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[var(--line)] pt-3">
          {[...monthChoices].reverse().slice(-7).map((m) => {
            const info = financials.allMonths.find((x) => x.month === m);
            const active = m === selectedMonth;
            return (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMonth(m)}
                className={`rounded-md border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--line)] bg-[var(--bg)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                {fmtMonthLabel(m)}
                {info ? ` (${info.tripsCount})` : ''}
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Month KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
            {fmtMonthLabel(selectedMonth)} Revenue
          </p>
          <p className="mt-1 font-display text-3xl font-bold text-[var(--ok)] leading-none">
            {fmtMoney(monthSummary.totalIncome, currency)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--ink-2)] font-mono-tab">
            Cash: {fmtMoney(monthSummary.cashSales, currency)} · Bank: {fmtMoney(monthSummary.bankSales, currency)}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
            Total Costs &amp; Petty Cash
          </p>
          <p className="mt-1 font-display text-3xl font-bold text-[var(--bad)] leading-none">
            {fmtMoney(monthSummary.totalExpense, currency)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--ink-2)] font-mono-tab">
            Trip costs + {fmtMoney(monthSummary.otherExpenses, currency)} ledger
          </p>
        </div>
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
            Net Monthly Profit
          </p>
          <p
            className={`mt-1 font-display text-3xl font-bold leading-none ${
              monthSummary.netProfit >= 0 ? 'text-[var(--accent)]' : 'text-[var(--bad)]'
            }`}
          >
            {fmtMoney(monthSummary.netProfit, currency)}
          </p>
          <p className="mt-1.5 text-xs text-[var(--ink-2)]">
            {monthSummary.marginPct !== null ? `${monthSummary.marginPct}% margin` : 'No revenue logged yet'}
          </p>
        </div>
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-2)]">
            Operations Summary
          </p>
          <p className="mt-1 font-display text-3xl font-bold leading-none">
            {monthSummary.tripsCount} trips
          </p>
          <p className="mt-1.5 text-xs text-[var(--ink-2)] font-mono-tab">
            {monthSummary.totalKm.toLocaleString()} km · {monthUploads.length} driver uploads
          </p>
        </div>
      </div>

      {/* Month-by-Month Comparison Chart */}
      {chartMonths.length > 0 && (
        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-semibold uppercase tracking-wide">
              Month-by-Month Comparison
            </h2>
            <div className="flex items-center gap-3 text-xs text-[var(--ink-2)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--ok)]" />
                Revenue
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--bad)]" />
                Expenses
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" />
                Net Profit
              </span>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3 items-end">
            {chartMonths.map((cm) => {
              const incH = Math.max(cm.income > 0 ? 6 : 2, Math.round((cm.income / chartMax) * 110));
              const expH = Math.max(cm.expense > 0 ? 6 : 2, Math.round((cm.expense / chartMax) * 110));
              const profH = Math.max(cm.profit !== 0 ? 6 : 2, Math.round((Math.abs(cm.profit) / chartMax) * 110));
              const active = cm.month === selectedMonth;
              return (
                <button
                  key={cm.month}
                  type="button"
                  onClick={() => setSelectedMonth(cm.month)}
                  className={`flex flex-col items-center rounded-md border p-2 transition-colors cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--line)] bg-[var(--bg)] hover:bg-[var(--surface-2)]'
                  }`}
                >
                  <div className="flex h-[116px] items-end gap-1.5">
                    <div
                      title={`Revenue: ${fmtMoney(cm.income, currency)}`}
                      className="w-3 rounded-t bg-[var(--ok)]"
                      style={{ height: `${incH}px` }}
                    />
                    <div
                      title={`Expenses: ${fmtMoney(cm.expense, currency)}`}
                      className="w-3 rounded-t bg-[var(--bad)]"
                      style={{ height: `${expH}px` }}
                    />
                    <div
                      title={`Net Profit: ${fmtMoney(cm.profit, currency)}`}
                      className="w-3 rounded-t bg-[var(--accent)]"
                      style={{ height: `${profH}px` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] font-semibold leading-tight">{cm.label}</p>
                  <p className="text-[10px] text-[var(--ink-2)] font-mono-tab">{cm.trips} trips</p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Detailed Tabs for Selected Month */}
      <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
        <div className="flex flex-wrap border-b border-[var(--line)] bg-[var(--bg)] px-2 pt-2 gap-1">
          {(
            [
              ['trips', `Trips (${monthTrips.length})`, Route],
              ['ledger', `Expenses & Cash (${monthLedger.length})`, Wallet],
              ['drivers', `Drivers (${driverBreakdown.length})`, Users],
              ['uploads', `Driver Uploads (${monthUploads.length})`, Smartphone],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-t-md px-3.5 py-2 text-xs font-semibold cursor-pointer ${
                activeTab === id
                  ? 'border border-b-0 border-[var(--line)] bg-[var(--surface)] text-[var(--accent)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Icon size={14} />
              {label}
            </button>
          ))}
        </div>

        <div className="p-4">
          {activeTab === 'trips' && (
            monthTrips.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium">No trips recorded in {fmtMonthLabel(selectedMonth)} yet.</p>
                <button
                  type="button"
                  onClick={() => onNewTripForMonth(selectedMonth)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] cursor-pointer"
                >
                  <Plus size={14} />
                  Add first trip for {fmtMonthLabel(selectedMonth)}
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-[var(--ink-2)] uppercase">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Trip / Plate</th>
                      <th className="py-2 pr-3">Driver</th>
                      <th className="py-2 pr-3">Route &amp; Container</th>
                      <th className="py-2 pr-3 text-right">KM</th>
                      <th className="py-2 pr-3 text-right">Cost</th>
                      <th className="py-2 pr-3 text-right">Revenue</th>
                      <th className="py-2">Payment</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {monthTrips.map((t) => (
                      <tr
                        key={t.id}
                        onClick={() => onEditTrip(t)}
                        className="hover:bg-[var(--bg)] cursor-pointer"
                      >
                        <td className="py-2.5 pr-3 font-mono-tab whitespace-nowrap">
                          {fmtDate(isoDate(t.ts))}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">
                          <p className="font-semibold">{t.truckPlate}</p>
                          <p className="text-[11px] text-[var(--ink-2)] font-mono-tab">{t.tripNo}</p>
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap">{t.driverName || '—'}</td>
                        <td className="py-2.5 pr-3">
                          <p className="font-medium">{routeText(derived, t)}</p>
                          <p className="text-[11px] text-[var(--ink-2)]">
                            {t.customer || '—'}
                            {t.containerNo ? ` · ${t.containerNo}` : ''}
                          </p>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-tab">
                          {(t.distanceKm || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-tab text-[var(--bad)]">
                          {fmtMoney(t.totalCost || 0, currency)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-tab font-semibold text-[var(--ok)]">
                          {fmtMoney(computeTripTotalRevenue(t), currency)}
                        </td>
                        <td className="py-2.5 whitespace-nowrap">
                          <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent)]">
                            {t.customerPaymentMethod || 'Unset'}
                            {t.customerPaymentStatus ? ` · ${t.customerPaymentStatus}` : ''}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'ledger' && (
            monthLedger.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium">
                  No expenses or cash entries in {fmtMonthLabel(selectedMonth)} yet.
                </p>
                <button
                  type="button"
                  onClick={() => onNewExpenseForMonth(selectedMonth)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] cursor-pointer"
                >
                  <Plus size={14} />
                  Add expense for {fmtMonthLabel(selectedMonth)}
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-[var(--ink-2)] uppercase">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 pr-3">Type</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Title</th>
                      <th className="py-2 pr-3">Party</th>
                      <th className="py-2 pr-3">Method</th>
                      <th className="py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {monthLedger.map((e) => (
                      <tr
                        key={e.id}
                        onClick={() => onEditLedger(e)}
                        className="hover:bg-[var(--bg)] cursor-pointer"
                      >
                        <td className="py-2.5 pr-3 font-mono-tab whitespace-nowrap">{fmtDate(e.date)}</td>
                        <td className="py-2.5 pr-3 uppercase font-semibold">
                          <span className={e.type === 'income' ? 'text-[var(--ok)]' : 'text-[var(--bad)]'}>
                            {e.type}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3">{e.category}</td>
                        <td className="py-2.5 pr-3 font-medium">{e.title}</td>
                        <td className="py-2.5 pr-3">{e.party || '—'}</td>
                        <td className="py-2.5 pr-3">{e.paymentMethod || '—'}</td>
                        <td className="py-2.5 text-right font-mono-tab font-semibold">
                          {fmtMoney(e.amount, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'drivers' && (
            driverBreakdown.length === 0 ? (
              <p className="py-10 text-center text-sm text-[var(--ink-2)]">
                No driver activity in {fmtMonthLabel(selectedMonth)}.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[var(--line)] text-[var(--ink-2)] uppercase">
                      <th className="py-2 pr-3">Driver</th>
                      <th className="py-2 pr-3 text-right">Trips</th>
                      <th className="py-2 pr-3 text-right">Total KM</th>
                      <th className="py-2 pr-3 text-right">Diesel</th>
                      <th className="py-2 pr-3 text-right">Driver Pay</th>
                      <th className="py-2 pr-3 text-right">Revenue</th>
                      <th className="py-2">Pay Mode</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--line)]">
                    {driverBreakdown.map((d) => (
                      <tr key={d.name}>
                        <td className="py-2.5 pr-3 font-semibold">{d.name}</td>
                        <td className="py-2.5 pr-3 text-right font-mono-tab">{d.trips}</td>
                        <td className="py-2.5 pr-3 text-right font-mono-tab">{d.km.toLocaleString()}</td>
                        <td className="py-2.5 pr-3 text-right font-mono-tab">{fmtMoney(d.diesel, currency)}</td>
                        <td className="py-2.5 pr-3 text-right font-mono-tab font-semibold">
                          {fmtMoney(d.pay, currency)}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono-tab text-[var(--ok)]">
                          {fmtMoney(d.revenue, currency)}
                        </td>
                        <td className="py-2.5 text-[var(--ink-2)]">
                          {d.cashTrips > 0 ? `${d.cashTrips} Cash` : ''}
                          {d.cashTrips > 0 && d.bankTrips > 0 ? ' · ' : ''}
                          {d.bankTrips > 0 ? `${d.bankTrips} Bank` : ''}
                          {d.cashTrips === 0 && d.bankTrips === 0 ? '—' : ''}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          )}

          {activeTab === 'uploads' && (
            monthUploads.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm text-[var(--ink-2)]">
                  No driver mobile uploads in {fmtMonthLabel(selectedMonth)}.
                </p>
                <button
                  type="button"
                  onClick={onNavigateUploads}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--surface-2)] cursor-pointer"
                >
                  <Smartphone size={13} />
                  Open Driver Uploads Inbox
                </button>
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {monthUploads.map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3 flex gap-3"
                  >
                    {sub.attachmentDataUrl && sub.attachmentMime?.startsWith('image/') ? (
                      <img
                        src={sub.attachmentDataUrl}
                        alt={sub.category}
                        className="h-14 w-14 rounded object-cover border border-[var(--line)] shrink-0"
                      />
                    ) : (
                      <div className="flex h-14 w-14 items-center justify-center rounded bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                        <MapPin size={18} />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 text-xs">
                      <p className="font-semibold truncate">{sub.category}</p>
                      <p className="text-[var(--ink-2)] truncate">
                        {sub.driverName} · {sub.truckPlate || '—'}
                      </p>
                      <p className="text-[11px] text-[var(--ink-2)] mt-0.5">
                        {fmtFullDateTime(sub.createdAt)}
                      </p>
                      {sub.mapUrl && (
                        <a
                          href={sub.mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 mt-0.5"
                        >
                          <MapPin size={11} />
                          Open map
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      </section>
    </div>
  );
};
