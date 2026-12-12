import React, { useEffect, useState } from 'react';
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
import { Layers, RefreshCw } from 'lucide-react';
import type { AnalyticsResponse } from '../../shared/types.ts';
import { api, categoryShortLabel } from '../lib/api.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { PriorityBadge } from '../components/Badges.tsx';

const CATEGORY_COLORS = ['#2563eb', '#f97316', '#0ea5e9', '#94a3b8'];

const URGENCY_COLORS: Record<string, string> = {
  CRITICAL: '#ef4444',
  HIGH: '#f97316',
  MEDIUM: '#eab308',
  LOW: '#22c55e',
};

const SENTIMENT_COLORS: Record<string, string> = {
  Positive: '#22c55e',
  Neutral: '#64748b',
  Negative: '#ef4444',
};

interface AnalyticsPageProps {
  refreshTick?: number;
  onOpenTicket: (ticketId: number) => void;
}

export function AnalyticsPage({ refreshTick = 0, onOpenTicket }: AnalyticsPageProps) {
  const { chartColors } = useTheme();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [slaBreakdown, setSlaBreakdown] = useState([
    { name: 'Within SLA', count: 0, color: '#22c55e' },
    { name: 'Approaching', count: 0, color: '#f97316' },
    { name: 'Overdue', count: 0, color: '#ef4444' },
    { name: 'Resolved', count: 0, color: '#64748b' },
  ]);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const [analyticsRes, slaRes] = await Promise.all([api.getAnalytics(), api.getSlaData()]);
      setData(analyticsRes);
      setSlaBreakdown([
        { name: 'Within SLA', count: slaRes.summary.withinSla, color: '#22c55e' },
        { name: 'Approaching', count: slaRes.summary.approachingDeadline, color: '#f97316' },
        { name: 'Overdue', count: slaRes.summary.overdue, color: '#ef4444' },
        { name: 'Resolved', count: slaRes.summary.resolved, color: '#64748b' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [refreshTick]);

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-24 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl"
            />
          ))}
        </div>
        <div className="h-72 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl" />
      </div>
    );
  }

  if (!data) return null;

  const slaCompliancePct = Math.max(0, Math.min(100, 100 - data.slaBreachPct));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Analytics &amp; Reporting
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Email classification breakdown, sentiment, priority distribution, resolution rate, and
            SLA performance.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Analytics
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Emails Processed</div>
          <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {data.totalEmailsProcessed}
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Ticket Resolution Rate</div>
          <div className="text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {data.resolutionRatePct}%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {data.resolvedTickets} of {data.totalTickets} tickets
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">SLA Compliance</div>
          <div className="text-2xl font-mono font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {slaCompliancePct}%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {data.slaBreachPct}% breach rate
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Duplicate Suppression</div>
          <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {data.duplicatePreventionRatePct}%
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {data.duplicateEmailsPrevented} prevented
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Avg. Ticket Age</div>
          <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {data.averageTicketAgeHours}h
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Manual Review</div>
          <div className="text-2xl font-mono font-bold text-orange-600 dark:text-orange-400 mt-1 tabular-nums">
            {data.manualReviewCount}
          </div>
        </div>
      </div>

      {/* Row 1: Classification, Priority, Sentiment Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Email Classification Distribution */}
        <div className="tp-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Email Classification Distribution
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Categorized across Bug, Refund, Inquiry, and Spam
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.categoryDistribution.map((c) => ({
                  ...c,
                  short:
                    c.name === 'BUG REPORT'
                      ? 'Bug'
                      : c.name === 'REFUND REQUEST'
                        ? 'Refund'
                        : c.name === 'GENERAL INQUIRY'
                          ? 'Inquiry'
                          : 'Spam',
                }))}
                margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                <XAxis
                  dataKey="short"
                  tick={{ fontSize: 11, fill: chartColors.axisTick }}
                  axisLine={{ stroke: chartColors.grid }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: chartColors.axisTick }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={chartColors.tooltipStyle}
                  itemStyle={chartColors.tooltipItemStyle}
                  labelStyle={chartColors.tooltipLabelStyle}
                />
                <Bar dataKey="count" name="Emails" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {data.categoryDistribution.map((entry, idx) => (
                    <Cell key={entry.name} fill={CATEGORY_COLORS[idx % CATEGORY_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Priority Distribution */}
        <div className="tp-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Priority Distribution
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Tickets by Critical, High, Medium, and Low urgency
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.urgencyDistribution}
                margin={{ top: 6, right: 8, left: -18, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: chartColors.axisTick }}
                  axisLine={{ stroke: chartColors.grid }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: chartColors.axisTick }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={chartColors.tooltipStyle}
                  itemStyle={chartColors.tooltipItemStyle}
                  labelStyle={chartColors.tooltipLabelStyle}
                />
                <Bar dataKey="count" name="Tickets" radius={[6, 6, 0, 0]} maxBarSize={44}>
                  {data.urgencyDistribution.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={URGENCY_COLORS[entry.name] || chartColors.mutedSlate}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Sentiment Distribution */}
        <div className="tp-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Sentiment Distribution
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Detected customer sentiment across inbound messages
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.sentimentDistribution}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={44}
                  outerRadius={76}
                  paddingAngle={2}
                  stroke="none"
                >
                  {data.sentimentDistribution.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={SENTIMENT_COLORS[entry.name] || chartColors.mutedSlate}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={chartColors.tooltipStyle}
                  itemStyle={chartColors.tooltipItemStyle}
                  labelStyle={chartColors.tooltipLabelStyle}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: chartColors.legendText }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: SLA Performance & Ticket Resolution Rate + Volume Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="tp-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            SLA Performance Breakdown
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Ticket counts by SLA compliance state and resolution progress
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={slaBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 12, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={chartColors.grid}
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: chartColors.axisTick }}
                  axisLine={{ stroke: chartColors.grid }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={92}
                  tick={{ fontSize: 11, fill: chartColors.axisLabel }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={chartColors.tooltipStyle}
                  itemStyle={chartColors.tooltipItemStyle}
                  labelStyle={chartColors.tooltipLabelStyle}
                />
                <Bar dataKey="count" name="Tickets" radius={[0, 6, 6, 0]} maxBarSize={28}>
                  {slaBreakdown.map((item) => (
                    <Cell key={item.name} fill={item.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="tp-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Email Volume &amp; Duplicate Trend
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Inbound messages processed vs. duplicate follow-ups merged automatically
          </p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data.processingTrends}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={chartColors.grid} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: chartColors.axisTick }}
                  axisLine={{ stroke: chartColors.grid }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: chartColors.axisTick }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={chartColors.tooltipStyle}
                  itemStyle={chartColors.tooltipItemStyle}
                  labelStyle={chartColors.tooltipLabelStyle}
                />
                <Legend wrapperStyle={{ fontSize: '12px', color: chartColors.legendText }} />
                <Area
                  type="monotone"
                  dataKey="emails"
                  name="Emails"
                  stroke={chartColors.primaryBlue}
                  fill={chartColors.primaryBlue}
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="duplicates"
                  name="Duplicates Merged"
                  stroke={chartColors.accentOrange}
                  fill={chartColors.accentOrange}
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Cross-Customer Issue Clustering */}
      <section className="tp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Cross-Customer Issue Clusters (Recurring Bugs &amp; Emerging Outages)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Similar tickets from distinct customers automatically grouped using TF-IDF similarity.
            </p>
          </div>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {data.issueClusters.length} cluster{data.issueClusters.length === 1 ? '' : 's'}
          </span>
        </div>

        {data.issueClusters.length === 0 ? (
          <div className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            No recurring cross-customer issue clusters detected yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.issueClusters.map((cluster) => (
              <div
                key={cluster.clusterId}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {cluster.clusterId}
                    </span>
                    <span className="text-slate-300 dark:text-slate-600">·</span>
                    <span className="text-slate-700 dark:text-slate-300 font-medium">
                      {categoryShortLabel(cluster.category)}
                    </span>
                    <PriorityBadge urgency={cluster.highestUrgency} />
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {cluster.title}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Shared Terms:{' '}
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {cluster.keywords.join(', ')}
                    </span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                    {cluster.affectedCustomers} distinct customers
                  </div>
                  <div className="mt-1.5 flex flex-wrap justify-end gap-1.5">
                    {cluster.ticketCodes.map((code, idx) => {
                      const tid = cluster.ticketIds?.[idx];
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => tid && onOpenTicket(tid)}
                          className="font-mono text-[11px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-500/15 border border-blue-200 dark:border-blue-500/30 px-2 py-0.5 rounded-md hover:bg-blue-100 dark:hover:bg-blue-500/25 transition-colors cursor-pointer"
                        >
                          {code}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
