import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, PieChart as PieChartIcon, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { monthKeyFromTs } from '../lib/fleet';
import { FleetData, Trip } from '../types';

interface DashboardChartsProps {
  data: FleetData;
}

type PerfView = 'bar' | 'area' | 'trucks';
type DonutView = 'clients' | 'status' | 'payment';

const SLICE_COLORS = [
  'var(--accent)',
  'var(--ok)',
  '#d97706',
  '#6366f1',
  '#0891b2',
  '#dc2626',
  '#7c3aed',
  '#64748b',
];

function tripRevenue(t: Trip): number {
  return (Number(t.saleAmount) || 0) + (t.secondaryEnabled ? Number(t.secondarySaleAmount) || 0 : 0);
}

function tripCost(t: Trip): number {
  if (Number(t.totalCost) > 0) return Number(t.totalCost);
  return (
    (Number(t.dieselCost) || 0) +
    (Number(t.driverAllowance) || 0) +
    (Number(t.maintenanceCost) || 0) +
    (Number(t.repairCost) || 0) +
    (Number(t.otherExpense) || 0)
  );
}

function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
}

function formatCompact(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1)}k`;
  return String(Math.round(n));
}

function formatDayLabel(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
}

const ChartTooltip: React.FC<{
  active?: boolean;
  label?: string;
  payload?: TooltipPayloadItem[];
  currency: string;
  unit?: string;
}> = ({ active, label, payload, currency, unit }) => {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 shadow-lg text-xs">
      {label && <p className="font-semibold text-[var(--ink)] mb-1.5 border-b border-[var(--line)] pb-1">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-2)]">
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: entry.color || 'var(--accent)' }}
              />
              {entry.name}
            </span>
            <span className="font-mono-tab font-semibold text-[var(--ink)]">
              {Number(entry.value || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}
              {unit ? ` ${unit}` : ` ${currency}`}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const DashboardCharts: React.FC<DashboardChartsProps> = ({ data }) => {
  const { branding } = useAuth();
  const currency = branding.currency || 'SAR';

  const [perfView, setPerfView] = useState<PerfView>('bar');
  const [donutView, setDonutView] = useState<DonutView>('clients');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');

  const monthOptions = useMemo(() => {
    const keys = new Set<string>();
    data.trips.forEach((t) => {
      if (t.ts) keys.add(monthKeyFromTs(t.ts));
    });
    data.ledger.forEach((e) => {
      if (e.date && e.date.length >= 7) keys.add(e.date.slice(0, 7));
    });
    return Array.from(keys).sort().reverse();
  }, [data.trips, data.ledger]);

  const activeTrips = useMemo(() => {
    return data.trips.filter((t) => {
      if (t.status === 'Cancelled') return false;
      if (selectedMonth === 'all') return true;
      return monthKeyFromTs(t.ts) === selectedMonth;
    });
  }, [data.trips, selectedMonth]);

  const activeExpenses = useMemo(() => {
    return data.ledger.filter((e) => {
      if (e.type !== 'expense') return false;
      if (selectedMonth === 'all') return true;
      return (e.date || '').slice(0, 7) === selectedMonth;
    });
  }, [data.ledger, selectedMonth]);

  // Financial KPIs for the analytics strip
  const summary = useMemo(() => {
    const revenue = activeTrips.reduce((s, t) => s + tripRevenue(t), 0);
    const tripCosts = activeTrips.reduce((s, t) => s + tripCost(t), 0);
    const ledgerExp = activeExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const cost = tripCosts + ledgerExp;
    const profit = revenue - cost;
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
    const km = activeTrips.reduce((s, t) => s + (Number(t.distanceKm) || 0), 0);
    return { revenue, cost, profit, margin, km, trips: activeTrips.length, tripCosts, ledgerExp };
  }, [activeTrips, activeExpenses]);

  // Main performance series: either by day (when 1 month) or by month (when multiple months)
  const timelineData = useMemo(() => {
    const groupByDay = selectedMonth !== 'all' || monthOptions.length <= 1;
    const map = new Map<
      string,
      { key: string; label: string; sortTs: number; Revenue: number; Cost: number; Profit: number; Trips: number }
    >();

    activeTrips.forEach((t) => {
      const d = new Date(t.ts || Date.now());
      const key = groupByDay
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = groupByDay ? formatDayLabel(d.getTime()) : formatMonthLabel(key);
      const rev = tripRevenue(t);
      const cst = tripCost(t);
      const existing = map.get(key) || {
        key,
        label,
        sortTs: d.getTime(),
        Revenue: 0,
        Cost: 0,
        Profit: 0,
        Trips: 0,
      };
      existing.Revenue += rev;
      existing.Cost += cst;
      existing.Profit = existing.Revenue - existing.Cost;
      existing.Trips += 1;
      map.set(key, existing);
    });

    activeExpenses.forEach((e) => {
      const key = groupByDay ? (e.date || '').slice(0, 10) : (e.date || '').slice(0, 7);
      if (!key) return;
      const ts = e.ts || Date.parse(e.date);
      const label = groupByDay ? formatDayLabel(ts || Date.now()) : formatMonthLabel(key);
      const existing = map.get(key) || {
        key,
        label,
        sortTs: ts || 0,
        Revenue: 0,
        Cost: 0,
        Profit: 0,
        Trips: 0,
      };
      existing.Cost += Number(e.amount) || 0;
      existing.Profit = existing.Revenue - existing.Cost;
      map.set(key, existing);
    });

    return Array.from(map.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [activeTrips, activeExpenses, monthOptions.length, selectedMonth]);

  // Truck Performance (matches PDF Page 1 summary chart)
  const truckData = useMemo(() => {
    const map = new Map<string, { label: string; Revenue: number; Cost: number; Profit: number; Trips: number }>();
    activeTrips.forEach((t) => {
      const plate = (t.truckPlate || 'Unassigned').trim();
      const rev = tripRevenue(t);
      const cst = tripCost(t);
      const existing = map.get(plate) || { label: plate, Revenue: 0, Cost: 0, Profit: 0, Trips: 0 };
      existing.Revenue += rev;
      existing.Cost += cst;
      existing.Profit = existing.Revenue - existing.Cost;
      existing.Trips += 1;
      map.set(plate, existing);
    });
    return Array.from(map.values())
      .sort((a, b) => b.Revenue - a.Revenue)
      .slice(0, 10);
  }, [activeTrips]);

  // Donut Chart series
  const donutSeries = useMemo(() => {
    if (donutView === 'status') {
      const counts: Record<string, number> = {};
      activeTrips.forEach((t) => {
        counts[t.status] = (counts[t.status] || 0) + 1;
      });
      return Object.entries(counts)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);
    }
    if (donutView === 'payment') {
      let cash = 0;
      let bank = 0;
      let pending = 0;
      activeTrips.forEach((t) => {
        const rev = tripRevenue(t);
        if (t.customerPaymentMethod === 'Cash') cash += rev;
        else if (t.customerPaymentMethod === 'Online / Bank') bank += rev;
        else pending += rev;
      });
      return [
        { name: 'Cash', value: Math.round(cash) },
        { name: 'Online / Bank', value: Math.round(bank) },
        { name: 'Unset / Pending', value: Math.round(pending) },
      ].filter((x) => x.value > 0);
    }
    // By Client
    const map = new Map<string, number>();
    activeTrips.forEach((t) => {
      const client = (t.customer || 'Other').trim();
      map.set(client, (map.get(client) || 0) + 1);
    });
    const sorted = Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
    if (sorted.length > 6) {
      const top = sorted.slice(0, 5);
      const rest = sorted.slice(5).reduce((s, x) => s + x.value, 0);
      return [...top, { name: 'Others', value: rest }];
    }
    return sorted;
  }, [activeTrips, donutView]);

  const donutTotal = donutSeries.reduce((s, x) => s + x.value, 0);
  const donutUnit = donutView === 'payment' ? currency : 'trips';

  // Driver Performance Bar Chart
  const driverChartData = useMemo(() => {
    const map = new Map<string, { label: string; Trips: number; Pay: number }>();
    activeTrips.forEach((t) => {
      const full = (t.driverName || 'Unassigned').trim();
      const short = full.length > 14 ? `${full.slice(0, 13)}…` : full;
      const existing = map.get(full) || { label: short, Trips: 0, Pay: 0 };
      existing.Trips += 1;
      existing.Pay += Number(t.driverAllowance) || 0;
      map.set(full, existing);
    });
    return Array.from(map.values())
      .sort((a, b) => b.Trips - a.Trips || b.Pay - a.Pay)
      .slice(0, 8);
  }, [activeTrips]);

  // Expense Category Breakdown (from Trips + Petty Cash Ledger)
  const expenseData = useMemo(() => {
    const map = new Map<string, number>();
    const add = (cat: string, amt: number) => {
      if (amt <= 0) return;
      map.set(cat, (map.get(cat) || 0) + amt);
    };
    activeTrips.forEach((t) => {
      add('Diesel (Trips)', Number(t.dieselCost) || 0);
      add('Driver Pay', Number(t.driverAllowance) || 0);
      add('Maintenance', (Number(t.maintenanceCost) || 0) + (Number(t.repairCost) || 0));
      add('Other Trip Cost', Number(t.otherExpense) || 0);
    });
    activeExpenses.forEach((e) => {
      add(e.category || 'Petty Cash', Number(e.amount) || 0);
    });
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [activeTrips, activeExpenses]);

  if (data.trips.length === 0 && data.ledger.length === 0) return null;

  const isTrucks = perfView === 'trucks';
  const mainData = isTrucks ? truckData : timelineData;

  return (
    <div className="space-y-4">
      {/* Analytics Header + Month Filter + Financial Strip */}
      <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[var(--line)]">
          <div className="flex items-center gap-2">
            <TrendingUp size={18} className="text-[var(--accent)]" />
            <h2 className="font-display text-xl font-semibold uppercase tracking-[0.06em]">
              Fleet Analytics
            </h2>
          </div>
          {monthOptions.length > 0 && (
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Filter analytics month"
              className="rounded-md border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--ink)] focus:border-[var(--accent)] focus:outline-none cursor-pointer"
            >
              <option value="all">All Months ({data.trips.filter((t) => t.status !== 'Cancelled').length} trips)</option>
              {monthOptions.map((mk) => (
                <option key={mk} value={mk}>
                  {formatMonthLabel(mk)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-[var(--line)] bg-[var(--surface-2)]/30">
          <div className="px-4 py-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
              Total Revenue
            </span>
            <span className="mt-1 block font-display text-2xl font-bold text-[var(--accent)] tabular-nums">
              {Math.round(summary.revenue).toLocaleString('en-US')}{' '}
              <span className="text-xs font-medium text-[var(--ink-2)]">{currency}</span>
            </span>
          </div>
          <div className="px-4 py-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
              Total Cost
            </span>
            <span className="mt-1 block font-display text-2xl font-bold text-[var(--ink)] tabular-nums">
              {Math.round(summary.cost).toLocaleString('en-US')}{' '}
              <span className="text-xs font-medium text-[var(--ink-2)]">{currency}</span>
            </span>
          </div>
          <div className="px-4 py-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
              Net Profit
            </span>
            <span
              className={`mt-1 block font-display text-2xl font-bold tabular-nums ${
                summary.profit >= 0 ? 'text-[var(--ok)]' : 'text-[var(--bad)]'
              }`}
            >
              {Math.round(summary.profit).toLocaleString('en-US')}{' '}
              <span className="text-xs font-semibold">
                ({summary.margin.toFixed(1)}%)
              </span>
            </span>
          </div>
          <div className="px-4 py-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--ink-2)]">
              Distance &amp; Trips
            </span>
            <span className="mt-1 block font-display text-2xl font-bold text-[var(--ink)] tabular-nums">
              {Math.round(summary.km).toLocaleString('en-US')}{' '}
              <span className="text-xs font-medium text-[var(--ink-2)]">
                KM · {summary.trips} trips
              </span>
            </span>
          </div>
        </div>
      </div>

      {/* Primary Charts Grid: 2/3 Performance + 1/3 Donut */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Main Revenue / Cost / Profit Chart */}
        <section className="lg:col-span-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden flex flex-col">
          <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--line)]">
            <div>
              <h3 className="font-display text-lg font-semibold uppercase tracking-[0.05em]">
                {perfView === 'trucks'
                  ? 'Revenue & Profit by Truck'
                  : 'Revenue, Cost & Profit Trend'}
              </h3>
              <p className="text-[11px] text-[var(--ink-2)]">
                Hover bars or points for exact {currency} breakdown
              </p>
            </div>
            <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {(
                [
                  { id: 'bar', label: 'Bar', Icon: BarChart3 },
                  { id: 'area', label: 'Area', Icon: TrendingUp },
                  { id: 'trucks', label: 'By Truck', Icon: BarChart3 },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = perfView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPerfView(id)}
                    className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                    }`}
                  >
                    <Icon size={12} />
                    {label}
                  </button>
                );
              })}
            </div>
          </header>

          <div className="p-4 h-[290px] w-full">
            {mainData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--ink-2)]">
                No chart data for the selected period.
              </div>
            ) : perfView === 'area' ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="costGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--warn)" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="var(--warn)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--ink-2)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--line)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompact}
                    tick={{ fill: 'var(--ink-2)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                  <Area
                    type="monotone"
                    dataKey="Revenue"
                    stroke="var(--accent)"
                    strokeWidth={2.2}
                    fill="url(#revGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="Cost"
                    stroke="var(--warn)"
                    strokeWidth={2}
                    fill="url(#costGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mainData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--ink-2)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--line)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompact}
                    tick={{ fill: 'var(--ink-2)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={46}
                  />
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                  <Bar dataKey="Revenue" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Cost" fill="#d97706" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Profit" fill="var(--ok)" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        {/* Donut Chart: Clients / Status / Payment Split */}
        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden flex flex-col">
          <header className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--line)]">
            <h3 className="inline-flex items-center gap-1.5 font-display text-lg font-semibold uppercase tracking-[0.05em]">
              <PieChartIcon size={16} className="text-[var(--accent)]" />
              {donutView === 'clients'
                ? 'By Client'
                : donutView === 'status'
                  ? 'By Status'
                  : 'Payment Split'}
            </h3>
            <div className="inline-flex rounded-md border border-[var(--line)] bg-[var(--bg)] p-0.5">
              {(
                [
                  { id: 'clients', label: 'Client' },
                  { id: 'status', label: 'Status' },
                  { id: 'payment', label: 'Cash/Bank' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDonutView(opt.id)}
                  className={`rounded px-2 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    donutView === opt.id
                      ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </header>

          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
            {donutSeries.length === 0 ? (
              <div className="h-[190px] flex items-center justify-center text-xs text-[var(--ink-2)]">
                No breakdown data available.
              </div>
            ) : (
              <>
                <div className="relative h-[185px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutSeries}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={2}
                        stroke="var(--surface)"
                        strokeWidth={2}
                      >
                        {donutSeries.map((_, idx) => (
                          <Cell key={idx} fill={SLICE_COLORS[idx % SLICE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip currency={currency} unit={donutUnit} />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-2xl font-bold text-[var(--ink)] leading-none tabular-nums">
                      {donutView === 'payment' ? formatCompact(donutTotal) : donutTotal}
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)] mt-1">
                      {donutView === 'payment' ? currency : 'Total trips'}
                    </span>
                  </div>
                </div>

                <ul className="space-y-1.5 text-xs border-t border-[var(--line)] pt-2.5">
                  {donutSeries.map((slice, idx) => {
                    const pct = donutTotal > 0 ? Math.round((slice.value / donutTotal) * 100) : 0;
                    return (
                      <li key={slice.name} className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className="h-2.5 w-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length] }}
                          />
                          <span className="truncate text-[var(--ink)]">{slice.name}</span>
                        </span>
                        <span className="font-mono-tab text-[var(--ink-2)] shrink-0">
                          {slice.value.toLocaleString('en-US')} ({pct}%)
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </section>
      </div>

      {/* Secondary Row: Driver Trips & Expense Breakdown */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <header className="px-4 py-3 border-b border-[var(--line)]">
            <h3 className="font-display text-lg font-semibold uppercase tracking-[0.05em]">
              Driver Activity (Trips Completed)
            </h3>
            <p className="text-[11px] text-[var(--ink-2)]">
              Top active drivers by trip count
            </p>
          </header>
          <div className="p-4 h-[230px] w-full">
            {driverChartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--ink-2)]">
                No driver trips recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={driverChartData} margin={{ top: 6, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: 'var(--ink-2)', fontSize: 10.5 }}
                    axisLine={{ stroke: 'var(--line)' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: 'var(--ink-2)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip currency={currency} unit="trips" />} />
                  <Bar dataKey="Trips" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-[var(--line)] bg-[var(--surface)] overflow-hidden">
          <header className="px-4 py-3 border-b border-[var(--line)]">
            <h3 className="font-display text-lg font-semibold uppercase tracking-[0.05em]">
              Expense Categories ({currency})
            </h3>
            <p className="text-[11px] text-[var(--ink-2)]">
              Combines trip costs and petty cash ledger expenses
            </p>
          </header>
          <div className="p-4 h-[230px] w-full">
            {expenseData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--ink-2)]">
                No expense entries recorded yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={expenseData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                >
                  <CartesianGrid stroke="var(--line)" strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    tickFormatter={formatCompact}
                    tick={{ fill: 'var(--ink-2)', fontSize: 11 }}
                    axisLine={{ stroke: 'var(--line)' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={108}
                    tick={{ fill: 'var(--ink)', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip currency={currency} />} />
                  <Bar dataKey="value" name="Amount" radius={[0, 4, 4, 0]} maxBarSize={20}>
                    {expenseData.map((_, idx) => (
                      <Cell key={idx} fill={SLICE_COLORS[idx % SLICE_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
