import React, { useMemo, useState } from 'react';
import { BarChart3, PieChart as PieChartIcon, TrendingUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { monthKeyFromTs } from '../lib/fleet';
import { FleetData, Trip } from '../types';

interface DashboardChartsProps {
  data: FleetData;
  selectedMonth?: string;
  onSelectMonth?: (mk: string) => void;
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
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(Math.abs(n) >= 10_000 ? 0 : 1)}k`;
  return String(Math.round(n));
}

function formatDayLabel(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

function niceMax(val: number): number {
  if (val <= 0) return 100;
  const pow = Math.pow(10, Math.floor(Math.log10(val)));
  const norm = val / pow;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * pow;
}

interface SeriesPoint {
  label: string;
  Revenue: number;
  Cost: number;
  Profit: number;
  Trips: number;
}

const FloatingTooltip: React.FC<{
  title: string;
  rows: Array<{ label: string; value: number; color: string; suffix: string }>;
  alignPercent: number;
}> = ({ title, rows, alignPercent }) => {
  const clamped = Math.max(16, Math.min(84, alignPercent));
  return (
    <div
      className="pointer-events-none absolute top-1 z-20 -translate-x-1/2 rounded-md border border-[var(--line)] bg-[var(--surface)] px-3 py-2 shadow-lg text-xs whitespace-nowrap"
      style={{ left: `${clamped}%` }}
    >
      <p className="font-semibold text-[var(--ink)] mb-1 border-b border-[var(--line)] pb-1">
        {title}
      </p>
      <div className="space-y-0.5">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-[var(--ink-2)]">
              <span
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: row.color }}
              />
              {row.label}
            </span>
            <span className="font-mono-tab font-semibold text-[var(--ink)]">
              {Math.round(row.value).toLocaleString('en-US')} {row.suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------- Interactive Grouped Bar Chart (pure crisp SVG) ---------- */
const GroupedBarChartSvg: React.FC<{
  data: SeriesPoint[];
  currency: string;
}> = ({ data, currency }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const W = 680;
  const H = 240;
  const pad = { top: 18, right: 16, bottom: 38, left: 50 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const rawMax = Math.max(
    ...data.flatMap((d) => [d.Revenue, d.Cost, d.Profit]),
    1
  );
  const rawMin = Math.min(...data.map((d) => d.Profit), 0);
  const yMax = niceMax(rawMax);
  const yMin = rawMin < 0 ? -niceMax(Math.abs(rawMin)) : 0;
  const span = Math.max(1, yMax - yMin);
  const yPos = (v: number) => pad.top + ((yMax - v) / span) * plotH;
  const zeroY = yPos(0);

  const ticks = [yMin, yMin + span * 0.25, yMin + span * 0.5, yMin + span * 0.75, yMax];
  const slotW = plotW / Math.max(1, data.length);
  const groupW = Math.min(46, slotW * 0.72);
  const barW = Math.max(4, (groupW - 4) / 3);
  const labelEvery = data.length > 10 ? Math.ceil(data.length / 8) : 1;

  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative h-full w-full flex flex-col">
      {hovered && hoverIdx !== null && (
        <FloatingTooltip
          title={`${hovered.label}${hovered.Trips > 0 ? ` (${hovered.Trips} trips)` : ''}`}
          alignPercent={((pad.left + slotW * (hoverIdx + 0.5)) / W) * 100}
          rows={[
            { label: 'Revenue', value: hovered.Revenue, color: 'var(--accent)', suffix: currency },
            { label: 'Cost', value: hovered.Cost, color: '#d97706', suffix: currency },
            { label: 'Profit', value: hovered.Profit, color: 'var(--ok)', suffix: currency },
          ]}
        />
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full flex-1 overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="Revenue, Cost and Profit bar chart"
      >
        {/* Gridlines & Y ticks */}
        {ticks.map((tv, i) => {
          const y = yPos(tv);
          return (
            <g key={i}>
              <line
                x1={pad.left}
                x2={W - pad.right}
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeDasharray={tv === 0 ? undefined : '3 3'}
                strokeWidth={tv === 0 ? 1.2 : 1}
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fill="var(--ink-2)"
                fontSize="11"
              >
                {formatCompact(tv)}
              </text>
            </g>
          );
        })}

        {/* Bars */}
        {data.map((d, idx) => {
          const cx = pad.left + slotW * (idx + 0.5);
          const startX = cx - (barW * 3 + 4) / 2;
          const isHover = hoverIdx === idx;
          const bars = [
            { val: d.Revenue, color: 'var(--accent)', x: startX },
            { val: d.Cost, color: '#d97706', x: startX + barW + 2 },
            { val: d.Profit, color: d.Profit >= 0 ? 'var(--ok)' : 'var(--bad)', x: startX + (barW + 2) * 2 },
          ];

          return (
            <g
              key={d.label + idx}
              onMouseEnter={() => setHoverIdx(idx)}
              className="cursor-pointer"
            >
              {/* Hover highlight band */}
              <rect
                x={pad.left + slotW * idx}
                y={pad.top}
                width={slotW}
                height={plotH}
                fill={isHover ? 'var(--accent-soft)' : 'transparent'}
                opacity={0.45}
                rx={4}
              />
              {bars.map((b, bi) => {
                const top = b.val >= 0 ? yPos(b.val) : zeroY;
                const h = Math.max(0, Math.abs(yPos(b.val) - zeroY));
                return (
                  <rect
                    key={bi}
                    x={b.x}
                    y={top}
                    width={barW}
                    height={h}
                    rx={Math.min(3, barW / 2)}
                    fill={b.color}
                    opacity={hoverIdx === null || isHover ? 1 : 0.62}
                    className="transition-opacity duration-150"
                  />
                );
              })}
              {idx % labelEvery === 0 && (
                <text
                  x={cx}
                  y={H - 12}
                  textAnchor="middle"
                  fill="var(--ink-2)"
                  fontSize="10.5"
                >
                  {d.label.length > 10 ? `${d.label.slice(0, 9)}…` : d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Clean Legend */}
      <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-[11px] text-[var(--ink-2)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" />
          Revenue
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#d97706]" />
          Cost
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--ok)]" />
          Profit
        </span>
      </div>
    </div>
  );
};

/* ---------- Interactive Area Trend Chart (pure crisp SVG) ---------- */
const AreaTrendChartSvg: React.FC<{
  data: SeriesPoint[];
  currency: string;
}> = ({ data, currency }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const W = 680;
  const H = 240;
  const pad = { top: 18, right: 16, bottom: 38, left: 50 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const yMax = niceMax(Math.max(...data.flatMap((d) => [d.Revenue, d.Cost]), 1));
  const ticks = [0, yMax * 0.25, yMax * 0.5, yMax * 0.75, yMax];
  const xPos = (i: number) =>
    data.length <= 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW;
  const yPos = (v: number) => pad.top + ((yMax - v) / yMax) * plotH;
  const baseY = pad.top + plotH;

  const linePath = (key: 'Revenue' | 'Cost') =>
    data.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xPos(i).toFixed(1)} ${yPos(d[key]).toFixed(1)}`).join(' ');

  const areaPath = (key: 'Revenue' | 'Cost') => {
    if (data.length === 0) return '';
    return `${linePath(key)} L ${xPos(data.length - 1).toFixed(1)} ${baseY.toFixed(1)} L ${xPos(0).toFixed(1)} ${baseY.toFixed(1)} Z`;
  };

  const labelEvery = data.length > 10 ? Math.ceil(data.length / 8) : 1;
  const hovered = hoverIdx !== null ? data[hoverIdx] : null;

  return (
    <div className="relative h-full w-full flex flex-col">
      {hovered && hoverIdx !== null && (
        <FloatingTooltip
          title={`${hovered.label}${hovered.Trips > 0 ? ` (${hovered.Trips} trips)` : ''}`}
          alignPercent={(xPos(hoverIdx) / W) * 100}
          rows={[
            { label: 'Revenue', value: hovered.Revenue, color: 'var(--accent)', suffix: currency },
            { label: 'Cost', value: hovered.Cost, color: '#d97706', suffix: currency },
            { label: 'Profit', value: hovered.Profit, color: 'var(--ok)', suffix: currency },
          ]}
        />
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full flex-1 overflow-visible"
        onMouseLeave={() => setHoverIdx(null)}
        role="img"
        aria-label="Revenue and Cost area trend chart"
      >
        <defs>
          <linearGradient id="dashRevGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
          </linearGradient>
          <linearGradient id="dashCostGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#d97706" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#d97706" stopOpacity="0.02" />
          </linearGradient>
        </defs>

        {ticks.map((tv, i) => {
          const y = yPos(tv);
          return (
            <g key={i}>
              <line
                x1={pad.left}
                x2={W - pad.right}
                y1={y}
                y2={y}
                stroke="var(--line)"
                strokeDasharray={tv === 0 ? undefined : '3 3'}
              />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fill="var(--ink-2)" fontSize="11">
                {formatCompact(tv)}
              </text>
            </g>
          );
        })}

        <path d={areaPath('Revenue')} fill="url(#dashRevGrad)" />
        <path d={areaPath('Cost')} fill="url(#dashCostGrad)" />
        <path d={linePath('Revenue')} fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinejoin="round" />
        <path d={linePath('Cost')} fill="none" stroke="#d97706" strokeWidth="2" strokeLinejoin="round" />

        {data.map((d, i) => {
          const cx = xPos(i);
          const isHover = hoverIdx === i;
          return (
            <g key={d.label + i} onMouseEnter={() => setHoverIdx(i)} className="cursor-pointer">
              {isHover && (
                <line
                  x1={cx}
                  x2={cx}
                  y1={pad.top}
                  y2={baseY}
                  stroke="var(--accent)"
                  strokeDasharray="3 3"
                  opacity={0.6}
                />
              )}
              <circle
                cx={cx}
                cy={yPos(d.Revenue)}
                r={isHover ? 5 : 3}
                fill="var(--accent)"
                stroke="var(--surface)"
                strokeWidth="1.5"
              />
              <circle
                cx={cx}
                cy={yPos(d.Cost)}
                r={isHover ? 4.5 : 2.5}
                fill="#d97706"
                stroke="var(--surface)"
                strokeWidth="1.5"
              />
              {/* Wide invisible hover hit area */}
              <rect
                x={cx - Math.max(12, plotW / Math.max(2, data.length * 2))}
                y={pad.top}
                width={Math.max(24, plotW / Math.max(1, data.length))}
                height={plotH}
                fill="transparent"
              />
              {i % labelEvery === 0 && (
                <text x={cx} y={H - 12} textAnchor="middle" fill="var(--ink-2)" fontSize="10.5">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-center gap-4 pt-1 text-[11px] text-[var(--ink-2)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)]" />
          Revenue
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#d97706]" />
          Cost
        </span>
      </div>
    </div>
  );
};

/* ---------- Interactive Donut Chart (pure crisp SVG) ---------- */
const DonutChartSvg: React.FC<{
  series: Array<{ name: string; value: number }>;
  total: number;
  unit: string;
}> = ({ series, total, unit }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const size = 180;
  const cx = size / 2;
  const cy = size / 2;
  const r = 64;
  const strokeW = 24;
  const circ = 2 * Math.PI * r;

  let offset = 0;
  const segments = series.map((item, idx) => {
    const frac = total > 0 ? item.value / total : 0;
    const dash = Math.max(0, frac * circ - (series.length > 1 ? 2 : 0));
    const seg = {
      ...item,
      color: SLICE_COLORS[idx % SLICE_COLORS.length],
      dash,
      offset,
      pct: Math.round(frac * 100),
    };
    offset += frac * circ;
    return seg;
  });

  const activeSeg = hoverIdx !== null ? segments[hoverIdx] : null;

  return (
    <div className="flex-1 flex flex-col justify-between gap-3">
      <div className="relative flex items-center justify-center h-[185px]">
        <svg viewBox={`0 0 ${size} ${size}`} className="h-[180px] w-[180px] -rotate-90" role="img" aria-label="Breakdown donut chart">
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--surface-2)"
            strokeWidth={strokeW}
          />
          {segments.map((seg, idx) => {
            const isHover = hoverIdx === idx;
            return (
              <circle
                key={seg.name}
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={seg.color}
                strokeWidth={isHover ? strokeW + 5 : strokeW}
                strokeDasharray={`${seg.dash} ${circ}`}
                strokeDashoffset={-seg.offset}
                opacity={hoverIdx === null || isHover ? 1 : 0.55}
                className="cursor-pointer transition-all duration-150"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="font-display text-2xl font-bold text-[var(--ink)] leading-none tabular-nums">
            {activeSeg
              ? unit === 'trips'
                ? activeSeg.value
                : formatCompact(activeSeg.value)
              : unit === 'trips'
                ? total
                : formatCompact(total)}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-2)] mt-1 truncate max-w-[96px]">
            {activeSeg ? `${activeSeg.name} (${activeSeg.pct}%)` : unit === 'trips' ? 'Total trips' : unit}
          </span>
        </div>
      </div>

      <ul className="space-y-1.5 text-xs border-t border-[var(--line)] pt-2.5">
        {segments.map((seg, idx) => (
          <li
            key={seg.name}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            className={`flex items-center justify-between gap-2 rounded px-1 py-0.5 cursor-pointer transition-colors ${
              hoverIdx === idx ? 'bg-[var(--surface-2)]/70' : ''
            }`}
          >
            <span className="inline-flex items-center gap-2 min-w-0">
              <span className="h-2.5 w-2.5 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
              <span className="truncate text-[var(--ink)]">{seg.name}</span>
            </span>
            <span className="font-mono-tab text-[var(--ink-2)] shrink-0">
              {seg.value.toLocaleString('en-US')} ({seg.pct}%)
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const DashboardCharts: React.FC<DashboardChartsProps> = ({
  data,
  selectedMonth: controlledMonth,
  onSelectMonth,
}) => {
  const { branding } = useAuth();
  const currency = branding.currency || 'SAR';

  const [perfView, setPerfView] = useState<PerfView>('bar');
  const [donutView, setDonutView] = useState<DonutView>('clients');
  const [internalMonth, setInternalMonth] = useState<string>('all');
  const selectedMonth = controlledMonth !== undefined ? controlledMonth : internalMonth;
  const setSelectedMonth = (mk: string) => {
    if (onSelectMonth) onSelectMonth(mk);
    else setInternalMonth(mk);
  };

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
      const ts = t.ts || t.deliveredAt || t.loadedAt || t.departedAt;
      return ts ? monthKeyFromTs(ts) === selectedMonth : false;
    });
  }, [data.trips, selectedMonth]);

  const activeExpenses = useMemo(() => {
    return data.ledger.filter((e) => {
      if (e.type !== 'expense') return false;
      if (selectedMonth === 'all') return true;
      return (e.date || '').slice(0, 7) === selectedMonth;
    });
  }, [data.ledger, selectedMonth]);

  const summary = useMemo(() => {
    const revenue = activeTrips.reduce((s, t) => s + tripRevenue(t), 0);
    const tripCosts = activeTrips.reduce((s, t) => s + tripCost(t), 0);
    const ledgerExp = activeExpenses.reduce((s, e) => s + (Number(e.amount) || 0), 0);
    const cost = tripCosts + ledgerExp;
    const profit = revenue - cost;
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
    const km = activeTrips.reduce((s, t) => s + (Number(t.distanceKm) || 0), 0);
    return { revenue, cost, profit, margin, km, trips: activeTrips.length };
  }, [activeTrips, activeExpenses]);

  const timelineData = useMemo<SeriesPoint[]>(() => {
    const groupByDay = selectedMonth !== 'all' || monthOptions.length <= 1;
    const map = new Map<string, SeriesPoint>();

    activeTrips.forEach((t) => {
      const d = new Date(t.ts || Date.now());
      const key = groupByDay
        ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = groupByDay ? formatDayLabel(d.getTime()) : formatMonthLabel(key);
      const existing = map.get(key) || { label, Revenue: 0, Cost: 0, Profit: 0, Trips: 0 };
      existing.Revenue += tripRevenue(t);
      existing.Cost += tripCost(t);
      existing.Profit = existing.Revenue - existing.Cost;
      existing.Trips += 1;
      map.set(key, existing);
    });

    activeExpenses.forEach((e) => {
      const key = groupByDay ? (e.date || '').slice(0, 10) : (e.date || '').slice(0, 7);
      if (!key) return;
      const ts = e.ts || Date.parse(e.date);
      const label = groupByDay ? formatDayLabel(ts || Date.now()) : formatMonthLabel(key);
      const existing = map.get(key) || { label, Revenue: 0, Cost: 0, Profit: 0, Trips: 0 };
      existing.Cost += Number(e.amount) || 0;
      existing.Profit = existing.Revenue - existing.Cost;
      map.set(key, existing);
    });

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);
  }, [activeTrips, activeExpenses, monthOptions.length, selectedMonth]);

  const truckData = useMemo<SeriesPoint[]>(() => {
    const map = new Map<string, SeriesPoint>();
    activeTrips.forEach((t) => {
      const plate = (t.truckPlate || 'Unassigned').trim();
      const existing = map.get(plate) || { label: plate, Revenue: 0, Cost: 0, Profit: 0, Trips: 0 };
      existing.Revenue += tripRevenue(t);
      existing.Cost += tripCost(t);
      existing.Profit = existing.Revenue - existing.Cost;
      existing.Trips += 1;
      map.set(plate, existing);
    });
    return Array.from(map.values())
      .sort((a, b) => b.Revenue - a.Revenue)
      .slice(0, 10);
  }, [activeTrips]);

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

  const driverChartData = useMemo(() => {
    const map = new Map<string, { label: string; trips: number; pay: number }>();
    activeTrips.forEach((t) => {
      const full = (t.driverName || 'Unassigned').trim();
      const existing = map.get(full) || { label: full, trips: 0, pay: 0 };
      existing.trips += 1;
      existing.pay += Number(t.driverAllowance) || 0;
      map.set(full, existing);
    });
    return Array.from(map.values())
      .sort((a, b) => b.trips - a.trips || b.pay - a.pay)
      .slice(0, 8);
  }, [activeTrips]);
  const maxDriverTrips = Math.max(...driverChartData.map((d) => d.trips), 1);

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
  const maxExpenseVal = Math.max(...expenseData.map((e) => e.value), 1);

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
              <option value="all">
                All Months ({data.trips.filter((t) => t.status !== 'Cancelled').length} trips)
              </option>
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
              <span className="text-xs font-semibold">({summary.margin.toFixed(1)}%)</span>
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
              <AreaTrendChartSvg data={timelineData} currency={currency} />
            ) : (
              <GroupedBarChartSvg data={mainData} currency={currency} />
            )}
          </div>
        </section>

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

          <div className="p-4 flex-1 flex flex-col">
            {donutSeries.length === 0 ? (
              <div className="h-[190px] flex items-center justify-center text-xs text-[var(--ink-2)]">
                No breakdown data available.
              </div>
            ) : (
              <DonutChartSvg series={donutSeries} total={donutTotal} unit={donutUnit} />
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
              Top active drivers by trip count &amp; pay
            </p>
          </header>
          <div className="p-4 space-y-2.5">
            {driverChartData.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--ink-2)]">
                No driver trips recorded yet.
              </p>
            ) : (
              driverChartData.map((d, idx) => {
                const pct = Math.max(4, Math.round((d.trips / maxDriverTrips) * 100));
                return (
                  <div key={d.label} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--ink)] truncate">{d.label}</span>
                      <span className="font-mono-tab text-[var(--ink-2)] shrink-0">
                        <strong className="text-[var(--ink)]">{d.trips}</strong> trips
                        {d.pay > 0 ? ` · ${Math.round(d.pay).toLocaleString('en-US')} ${currency}` : ''}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: idx === 0 ? 'var(--accent)' : 'var(--ok)',
                          opacity: Math.max(0.55, 1 - idx * 0.06),
                        }}
                      />
                    </div>
                  </div>
                );
              })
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
          <div className="p-4 space-y-2.5">
            {expenseData.length === 0 ? (
              <p className="py-10 text-center text-xs text-[var(--ink-2)]">
                No expense entries recorded yet.
              </p>
            ) : (
              expenseData.map((e, idx) => {
                const pct = Math.max(4, Math.round((e.value / maxExpenseVal) * 100));
                return (
                  <div key={e.name} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--ink)] truncate">{e.name}</span>
                      <span className="font-mono-tab font-semibold text-[var(--ink)] shrink-0">
                        {e.value.toLocaleString('en-US')} {currency}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[var(--surface-2)] overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: SLICE_COLORS[idx % SLICE_COLORS.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
