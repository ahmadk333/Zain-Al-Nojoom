import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  Download,
  FileText,
  Pencil,
  PieChart,
  Printer,
  Receipt,
  Search,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import {
  computeMonthlyFinancials,
  DEFAULT_CURRENCY,
  DEFAULT_FUEL_RATE_PER_KM,
  downloadCsv,
  fmtDate,
  fmtMoney,
  fmtMonthLabel,
  matchesSearch,
  round2,
} from '../lib/fleet';
import { LedgerEntry, LedgerType, PrintTarget, Trip } from '../types';
import { LedgerModal } from './LedgerModal';

interface SalesCostViewProps {
  onEditTrip: (trip: Trip) => void;
  onPrint: (target: PrintTarget) => void;
}

export const SalesCostView: React.FC<SalesCostViewProps> = ({ onEditTrip, onPrint }) => {
  const { data, showToast } = useFleet();
  const { branding } = useAuth();

  const currency = branding.currency || DEFAULT_CURRENCY;
  const defaults = useMemo(
    () => ({
      defaultFuelRate: branding.defaultFuelRate || DEFAULT_FUEL_RATE_PER_KM,
      defaultDieselPrice: branding.defaultDieselPrice ?? 1.66,
    }),
    [branding.defaultDieselPrice, branding.defaultFuelRate]
  );

  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [tab, setTab] = useState<'monthly' | 'transactions' | 'categories'>('monthly');
  const [txType, setTxType] = useState<'all' | 'income' | 'expense'>('all');
  const [txSource, setTxSource] = useState<'all' | 'trip' | 'ledger'>('all');
  const [txMethod, setTxMethod] = useState<'all' | 'cash' | 'bank'>('all');
  const [search, setSearch] = useState('');

  const [modalState, setModalState] = useState<{
    open: boolean;
    entry: LedgerEntry | null;
    defaultType: LedgerType;
  }>({ open: false, entry: null, defaultType: 'income' });

  const financials = useMemo(
    () => computeMonthlyFinancials(data, defaults, monthFilter),
    [data, defaults, monthFilter]
  );

  const chartMonths = useMemo(
    () => [...financials.allMonths].slice(0, 12).reverse(),
    [financials.allMonths]
  );

  const maxChartVal = useMemo(() => {
    let max = 0;
    for (const m of chartMonths) {
      if (m.totalIncome > max) max = m.totalIncome;
      if (m.totalExpense > max) max = m.totalExpense;
    }
    return max || 1;
  }, [chartMonths]);

  const paymentBreakdown = useMemo(() => {
    let customerCash = 0;
    let customerBank = 0;
    let paidOutCash = 0;
    let paidOutBank = 0;
    for (const tx of financials.transactions) {
      const m = (tx.paymentMethod || '').toLowerCase();
      const isCash = m.includes('cash');
      const isBank = m.includes('online') || m.includes('bank') || m.includes('card');
      if (tx.type === 'income') {
        if (isCash) customerCash = round2(customerCash + tx.amount);
        else if (isBank) customerBank = round2(customerBank + tx.amount);
      } else {
        if (isCash) paidOutCash = round2(paidOutCash + tx.amount);
        else if (isBank) paidOutBank = round2(paidOutBank + tx.amount);
      }
    }
    return { customerCash, customerBank, paidOutCash, paidOutBank };
  }, [financials.transactions]);

  const filteredTx = useMemo(() => {
    const q = search.trim();
    return financials.transactions.filter((tx) => {
      if (txType !== 'all' && tx.type !== txType) return false;
      if (txSource !== 'all' && tx.source !== txSource) return false;
      if (txMethod !== 'all') {
        const m = (tx.paymentMethod || '').toLowerCase();
        if (txMethod === 'cash' && !m.includes('cash')) return false;
        if (txMethod === 'bank' && !m.includes('online') && !m.includes('bank') && !m.includes('card')) {
          return false;
        }
      }
      if (
        q &&
        !matchesSearch(q, [
          tx.title,
          tx.category,
          tx.party,
          tx.reference,
          tx.paymentMethod,
          tx.date,
          tx.ledger?.notes,
          tx.trip?.truckPlate,
          tx.trip?.driverName,
          tx.trip?.jobNo,
          tx.trip?.tripNo,
        ])
      ) {
        return false;
      }
      return true;
    });
  }, [financials.transactions, search, txMethod, txSource, txType]);

  const incomeCats = useMemo(
    () => financials.categories.filter((c) => c.type === 'income'),
    [financials.categories]
  );
  const expenseCats = useMemo(
    () => financials.categories.filter((c) => c.type === 'expense'),
    [financials.categories]
  );

  const { totals } = financials;
  const isProfit = totals.netProfit >= 0;

  const openAdd = (defaultType: LedgerType) =>
    setModalState({ open: true, entry: null, defaultType });

  const openEdit = (entry: LedgerEntry) =>
    setModalState({ open: true, entry, defaultType: entry.type });

  const handleExportCsv = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (tab === 'monthly') {
      downloadCsv(
        `zain-al-nojoom-monthly-profit-loss-${stamp}.csv`,
        [
          'Month',
          'Trips',
          `Trip Sales (${currency})`,
          `Other Income (${currency})`,
          `Total Incoming (${currency})`,
          `Trip Diesel (${currency})`,
          `Trip Driver Pay (${currency})`,
          `Trip Maint. & Repair (${currency})`,
          `Trip Other (${currency})`,
          `Other Expenses (${currency})`,
          `Total Outgoing (${currency})`,
          `Net Profit / Loss (${currency})`,
          'Margin %',
        ],
        financials.scopedMonths.map((r) => [
          r.label,
          r.tripsCount,
          r.tripSales,
          r.otherIncome,
          r.totalIncome,
          r.tripDiesel,
          r.tripDriver,
          r.tripMaintRepair,
          r.tripOther,
          r.otherExpenses,
          r.totalExpense,
          r.netProfit,
          r.marginPct !== null ? `${r.marginPct}%` : '',
        ])
      );
      showToast(`Exported ${financials.scopedMonths.length} monthly summaries to CSV.`);
      return;
    }

    downloadCsv(
      `zain-al-nojoom-sales-cost-ledger-${stamp}.csv`,
      ['Date', 'Type', 'Source', 'Category', 'Description', 'Customer / Payee', 'Ref / Job #', 'Method', `Amount (${currency})`],
      filteredTx.map((tx) => [
        tx.date,
        tx.type === 'income' ? 'Incoming' : 'Outgoing',
        tx.source === 'trip' ? 'Trip' : 'Cashbook',
        tx.category,
        tx.title,
        tx.party,
        tx.reference,
        tx.paymentMethod,
        tx.type === 'income' ? tx.amount : -tx.amount,
      ])
    );
    showToast(`Exported ${filteredTx.length} financial entries to CSV.`);
  };

  const handlePrint = () => {
    const scopeLabel =
      monthFilter === 'ALL' ? 'All months' : `Month: ${fmtMonthLabel(monthFilter)}`;
    onPrint({
      type: 'report',
      kind: 'sales',
      filterSummary: `${scopeLabel} · Incoming sales, outgoing expenses & monthly profit/loss`,
      rows: [{ monthFilter }] as unknown as Record<string, unknown>[],
    });
  };

  return (
    <section className="space-y-4">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-semibold uppercase tracking-[0.06em] leading-none">
            Sales & Cost
          </h2>
          <p className="mt-1 text-xs text-[var(--ink-2)]">
            Track incoming sales, outgoing expenses, and monthly profit or loss across trips and cashbook entries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap"
          >
            <Printer size={14} />
            Print P&amp;L
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={tab === 'monthly' ? financials.scopedMonths.length === 0 : filteredTx.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-2)] cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Download size={14} />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => openAdd('expense')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[var(--bad)]/40 bg-[var(--bad-soft)] px-3 py-2 text-xs font-semibold text-[var(--bad)] hover:opacity-90 cursor-pointer whitespace-nowrap"
          >
            <ArrowUpRight size={14} />
            Add expense
          </button>
          <button
            type="button"
            onClick={() => openAdd('income')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] cursor-pointer whitespace-nowrap"
          >
            <ArrowDownLeft size={14} />
            Add income
          </button>
        </div>
      </div>

      {/* Period Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <Calendar size={15} className="text-[var(--accent)]" />
          <span className="text-xs font-semibold text-[var(--ink-2)]">Period:</span>
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter by month"
            className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium focus:border-[var(--accent)] focus:outline-none"
          >
            <option value="ALL">All months ({financials.allMonths.length})</option>
            {financials.allMonths.map((m) => (
              <option key={m.month} value={m.month}>
                {m.label} ({m.netProfit >= 0 ? '+' : ''}
                {fmtMoney(m.netProfit, currency)})
              </option>
            ))}
          </select>
          {monthFilter !== 'ALL' && (
            <button
              type="button"
              onClick={() => setMonthFilter('ALL')}
              className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              Show all months
            </button>
          )}
        </div>
        <div className="text-[11px] text-[var(--ink-2)]">
          Includes non-cancelled trip sales &amp; expenses automatically
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ok)]">
            <ArrowDownLeft size={13} /> Incoming / Sales
          </span>
          <div className="mt-1.5 font-mono-tab text-xl font-bold text-[var(--ok)]">
            {fmtMoney(totals.totalIncome, currency)}
          </div>
          <span className="mt-1 block font-mono-tab text-[11px] text-[var(--ink-2)]">
            Trips: {fmtMoney(totals.tripSales, currency)} · Other: {fmtMoney(totals.otherIncome, currency)}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--bad)]">
            <ArrowUpRight size={13} /> Outgoing / Costs
          </span>
          <div className="mt-1.5 font-mono-tab text-xl font-bold text-[var(--bad)]">
            {fmtMoney(totals.totalExpense, currency)}
          </div>
          <span className="mt-1 block font-mono-tab text-[11px] text-[var(--ink-2)]">
            Trips: {fmtMoney(totals.tripCosts, currency)} · Other: {fmtMoney(totals.otherExpenses, currency)}
          </span>
        </div>

        <div
          className={`rounded-lg border p-4 ${
            isProfit
              ? 'border-[var(--ok)]/35 bg-[var(--ok-soft)]/50'
              : 'border-[var(--bad)]/35 bg-[var(--bad-soft)]/50'
          }`}
        >
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider ${
              isProfit ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
            }`}
          >
            {isProfit ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
            {isProfit ? 'Net Profit' : 'Net Loss'}
          </span>
          <div
            className={`mt-1.5 font-mono-tab text-xl font-bold ${
              isProfit ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
            }`}
          >
            {isProfit ? '+' : '-'}
            {fmtMoney(Math.abs(totals.netProfit), currency)}
          </div>
          <span className="mt-1 block font-mono-tab text-[11px] text-[var(--ink-2)]">
            {totals.marginPct !== null ? `${totals.marginPct}% profit margin` : 'No sales recorded yet'}
          </span>
        </div>

        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
            <Wallet size={13} /> Trip Breakdown
          </span>
          <div className="mt-1.5 font-mono-tab text-xl font-bold text-[var(--ink)]">
            {totals.tripsCount} {totals.tripsCount === 1 ? 'trip' : 'trips'}
          </div>
          <span className="mt-1 block font-mono-tab text-[11px] text-[var(--ink-2)]">
            Fuel {totals.tripDiesel.toFixed(0)} · Maint {totals.tripMaintRepair.toFixed(0)} · Drv{' '}
            {totals.tripDriver.toFixed(0)}
          </span>
        </div>
      </div>

      {/* Cash vs Online / Bank Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs">
          <span className="font-display text-sm font-semibold uppercase tracking-wide text-[var(--ok)]">
            From Customers
          </span>
          <div className="flex flex-wrap items-center gap-4 font-mono-tab">
            <span>
              <span className="text-[var(--ink-2)]">Cash:</span>{' '}
              <strong className="text-[var(--ink)]">{fmtMoney(paymentBreakdown.customerCash, currency)}</strong>
            </span>
            <span>
              <span className="text-[var(--ink-2)]">Online / Bank:</span>{' '}
              <strong className="text-[var(--ink)]">{fmtMoney(paymentBreakdown.customerBank, currency)}</strong>
            </span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-xs">
          <span className="font-display text-sm font-semibold uppercase tracking-wide text-[var(--accent)]">
            Paid to Drivers &amp; Costs
          </span>
          <div className="flex flex-wrap items-center gap-4 font-mono-tab">
            <span>
              <span className="text-[var(--ink-2)]">Cash:</span>{' '}
              <strong className="text-[var(--ink)]">{fmtMoney(paymentBreakdown.paidOutCash, currency)}</strong>
            </span>
            <span>
              <span className="text-[var(--ink-2)]">Online / Bank:</span>{' '}
              <strong className="text-[var(--ink)]">{fmtMoney(paymentBreakdown.paidOutBank, currency)}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Monthly Incoming vs Outgoing Visual Chart */}
      {chartMonths.length > 0 && (
        <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <h3 className="font-display text-base font-semibold uppercase tracking-[0.06em]">
              Monthly Incoming vs Outgoing
            </h3>
            <div className="flex items-center gap-4 text-[11px] text-[var(--ink-2)]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--ok)]" />
                Incoming / Sales
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[var(--bad)]" />
                Outgoing / Expenses
              </span>
            </div>
          </div>

          <div className="grid grid-flow-col auto-cols-fr gap-3 overflow-x-auto pb-1 items-end min-h-[168px]">
            {chartMonths.map((m) => {
              const incPct = Math.max(m.totalIncome > 0 ? 4 : 0, Math.round((m.totalIncome / maxChartVal) * 100));
              const expPct = Math.max(m.totalExpense > 0 ? 4 : 0, Math.round((m.totalExpense / maxChartVal) * 100));
              const selected = monthFilter === m.month;
              return (
                <button
                  key={m.month}
                  type="button"
                  onClick={() => setMonthFilter(selected ? 'ALL' : m.month)}
                  className={`flex flex-col items-center gap-1.5 rounded-md p-2 transition-colors cursor-pointer min-w-[68px] ${
                    selected ? 'bg-[var(--surface-2)] ring-1 ring-[var(--accent)]' : 'hover:bg-[var(--surface-2)]/50'
                  }`}
                  title={`${m.label}: In ${fmtMoney(m.totalIncome, currency)} · Out ${fmtMoney(m.totalExpense, currency)} · Net ${fmtMoney(m.netProfit, currency)}`}
                >
                  <div className="flex h-28 w-full items-end justify-center gap-1.5">
                    <div
                      className="w-5 rounded-t bg-[var(--ok)]/85 transition-all"
                      style={{ height: `${incPct}%` }}
                    />
                    <div
                      className="w-5 rounded-t bg-[var(--bad)]/85 transition-all"
                      style={{ height: `${expPct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-semibold text-[var(--ink)] whitespace-nowrap">
                    {m.label}
                  </span>
                  <span
                    className={`font-mono-tab text-[10px] font-semibold whitespace-nowrap ${
                      m.netProfit >= 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                    }`}
                  >
                    {m.netProfit >= 0 ? '+' : '-'}
                    {Math.abs(m.netProfit).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] px-3.5 py-2.5">
          <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
            <button
              type="button"
              onClick={() => setTab('monthly')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                tab === 'monthly'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Calendar size={13} />
              Monthly Profit / Loss
            </button>
            <button
              type="button"
              onClick={() => setTab('transactions')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                tab === 'transactions'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <Receipt size={13} />
              Transactions ({financials.transactions.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('categories')}
              className={`inline-flex items-center gap-1.5 rounded px-3 py-1 text-xs font-medium cursor-pointer transition-colors ${
                tab === 'categories'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <PieChart size={13} />
              Categories
            </button>
          </div>

          {tab === 'transactions' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search
                  size={13}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--ink-2)]"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search entries…"
                  className="w-44 sm:w-56 rounded-md border border-[var(--line)] bg-[var(--bg)] pl-7 pr-2.5 py-1 text-xs focus:border-[var(--accent)] focus:outline-none"
                />
              </div>
              <select
                value={txType}
                onChange={(e) => setTxType(e.target.value as 'all' | 'income' | 'expense')}
                aria-label="Filter transaction type"
                className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="all">In &amp; Out</option>
                <option value="income">Incoming only</option>
                <option value="expense">Outgoing only</option>
              </select>
              <select
                value={txSource}
                onChange={(e) => setTxSource(e.target.value as 'all' | 'trip' | 'ledger')}
                aria-label="Filter transaction source"
                className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="all">All sources</option>
                <option value="trip">Trips</option>
                <option value="ledger">Cashbook entries</option>
              </select>
              <select
                value={txMethod}
                onChange={(e) => setTxMethod(e.target.value as 'all' | 'cash' | 'bank')}
                aria-label="Filter payment method"
                className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2 py-1 text-xs focus:border-[var(--accent)] focus:outline-none"
              >
                <option value="all">All methods</option>
                <option value="cash">Cash only</option>
                <option value="bank">Online / Bank</option>
              </select>
            </div>
          )}
        </div>

        {/* Monthly Profit / Loss Table */}
        {tab === 'monthly' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--surface-2)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Month</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Trips</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Trip Sales</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Other In</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap text-[var(--ok)]">Total In</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Trip Costs</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Other Out</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap text-[var(--bad)]">Total Out</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Profit / Loss</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Margin</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {financials.scopedMonths.length === 0 ? (
                  <tr>
                    <td colSpan={11} className="px-4 py-10 text-center text-sm text-[var(--ink-2)]">
                      No sales or expenses recorded yet. Add trip sales or record an incoming/outgoing entry above.
                    </td>
                  </tr>
                ) : (
                  financials.scopedMonths.map((r) => (
                    <tr
                      key={r.month}
                      onClick={() => {
                        setMonthFilter(r.month);
                        setTab('transactions');
                      }}
                      className="hover:bg-[var(--surface-2)]/50 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2.5 font-semibold text-[var(--ink)] whitespace-nowrap">
                        {r.label}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab">{r.tripsCount}</td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        {fmtMoney(r.tripSales, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        {fmtMoney(r.otherIncome, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab font-semibold text-[var(--ok)] whitespace-nowrap">
                        {fmtMoney(r.totalIncome, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        <div>{fmtMoney(r.tripCosts, currency)}</div>
                        <div className="text-[10px] text-[var(--ink-2)]">
                          D:{r.tripDiesel.toFixed(0)} M:{r.tripMaintRepair.toFixed(0)} P:{r.tripDriver.toFixed(0)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap">
                        {fmtMoney(r.otherExpenses, currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab font-semibold text-[var(--bad)] whitespace-nowrap">
                        {fmtMoney(r.totalExpense, currency)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-tab font-bold whitespace-nowrap ${
                          r.netProfit >= 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                        }`}
                      >
                        {r.netProfit >= 0 ? '+' : '-'}
                        {fmtMoney(Math.abs(r.netProfit), currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-tab whitespace-nowrap text-[var(--ink-2)]">
                        {r.marginPct !== null ? `${r.marginPct}%` : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <span className="text-[11px] font-medium text-[var(--accent)]">View</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {financials.scopedMonths.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-[var(--line)] bg-[var(--surface-2)] font-mono-tab font-bold">
                    <td className="px-3 py-2.5 font-sans text-xs uppercase tracking-wider">Totals</td>
                    <td className="px-3 py-2.5 text-right">{totals.tripsCount}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">{fmtMoney(totals.tripSales, currency)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">{fmtMoney(totals.otherIncome, currency)}</td>
                    <td className="px-3 py-2.5 text-right text-[var(--ok)] whitespace-nowrap">{fmtMoney(totals.totalIncome, currency)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">{fmtMoney(totals.tripCosts, currency)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">{fmtMoney(totals.otherExpenses, currency)}</td>
                    <td className="px-3 py-2.5 text-right text-[var(--bad)] whitespace-nowrap">{fmtMoney(totals.totalExpense, currency)}</td>
                    <td
                      className={`px-3 py-2.5 text-right whitespace-nowrap ${
                        isProfit ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                      }`}
                    >
                      {isProfit ? '+' : '-'}
                      {fmtMoney(Math.abs(totals.netProfit), currency)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {totals.marginPct !== null ? `${totals.marginPct}%` : '—'}
                    </td>
                    <td />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}

        {/* Transactions Ledger Table */}
        {tab === 'transactions' && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[var(--line)] bg-[var(--surface-2)]/70 text-left text-[11px] uppercase tracking-wider text-[var(--ink-2)]">
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Date</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Type</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Category</th>
                  <th className="px-3 py-2.5 font-semibold">Description</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Customer / Payee</th>
                  <th className="px-3 py-2.5 font-semibold whitespace-nowrap">Ref / Method</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Amount</th>
                  <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--line)]">
                {filteredTx.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-sm text-[var(--ink-2)]">
                      No transactions match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredTx.map((tx) => (
                    <tr
                      key={tx.id}
                      onClick={() => {
                        if (tx.ledger) openEdit(tx.ledger);
                        else if (tx.trip) onEditTrip(tx.trip);
                      }}
                      className="hover:bg-[var(--surface-2)]/50 cursor-pointer transition-colors"
                    >
                      <td className="px-3 py-2.5 font-mono-tab whitespace-nowrap">{fmtDate(tx.date)}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            tx.type === 'income' ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                          }`}
                        >
                          {tx.type === 'income' ? <ArrowDownLeft size={12} /> : <ArrowUpRight size={12} />}
                          {tx.type === 'income' ? 'Incoming' : 'Outgoing'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[var(--ink-2)]">{tx.category}</td>
                      <td className="px-3 py-2.5 font-medium text-[var(--ink)]">{tx.title}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-[var(--ink-2)]">{tx.party || '—'}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="font-mono-tab text-[11px]">{tx.reference || '—'}</div>
                        <div className="text-[10px] text-[var(--ink-2)]">{tx.paymentMethod}</div>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono-tab font-bold whitespace-nowrap ${
                          tx.type === 'income' ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {fmtMoney(tx.amount, currency)}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          {tx.source === 'trip' && tx.type === 'income' && tx.trip && (
                            <button
                              type="button"
                              onClick={() => onPrint({ type: 'invoice', trip: tx.trip! })}
                              className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium text-[var(--ok)] hover:bg-[var(--surface-2)] cursor-pointer"
                              title="Print separate customer payment invoice"
                            >
                              <FileText size={11} />
                              Invoice
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (tx.ledger) openEdit(tx.ledger);
                              else if (tx.trip) onEditTrip(tx.trip);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[var(--line)] px-2 py-1 text-[11px] font-medium hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            <Pencil size={11} />
                            {tx.source === 'trip' ? 'Trip' : 'Edit'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Categories Breakdown */}
        {tab === 'categories' && (
          <div className="grid gap-6 p-5 md:grid-cols-2">
            <div>
              <h3 className="font-display text-base font-semibold uppercase tracking-wide text-[var(--ok)] mb-3">
                Incoming Sources ({fmtMoney(totals.totalIncome, currency)})
              </h3>
              {incomeCats.length === 0 ? (
                <p className="text-xs text-[var(--ink-2)]">No incoming entries for this period.</p>
              ) : (
                <div className="space-y-3">
                  {incomeCats.map((c) => {
                    const pct = totals.totalIncome > 0 ? round2((c.amount / totals.totalIncome) * 100) : 0;
                    return (
                      <div key={c.category}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-[var(--ink)]">
                            {c.category} <span className="text-[var(--ink-2)]">({c.count})</span>
                          </span>
                          <span className="font-mono-tab font-semibold text-[var(--ok)]">
                            {fmtMoney(c.amount, currency)} · {pct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--ok)] rounded-full"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <h3 className="font-display text-base font-semibold uppercase tracking-wide text-[var(--bad)] mb-3">
                Outgoing Expenses ({fmtMoney(totals.totalExpense, currency)})
              </h3>
              {expenseCats.length === 0 ? (
                <p className="text-xs text-[var(--ink-2)]">No outgoing entries for this period.</p>
              ) : (
                <div className="space-y-3">
                  {expenseCats.map((c) => {
                    const pct = totals.totalExpense > 0 ? round2((c.amount / totals.totalExpense) * 100) : 0;
                    return (
                      <div key={c.category}>
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-medium text-[var(--ink)]">
                            {c.category} <span className="text-[var(--ink-2)]">({c.count})</span>
                          </span>
                          <span className="font-mono-tab font-semibold text-[var(--bad)]">
                            {fmtMoney(c.amount, currency)} · {pct}%
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                          <div
                            className="h-full bg-[var(--bad)] rounded-full"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {modalState.open && (
        <LedgerModal
          entry={modalState.entry}
          defaultType={modalState.defaultType}
          onClose={() => setModalState({ open: false, entry: null, defaultType: 'income' })}
        />
      )}
    </section>
  );
};
