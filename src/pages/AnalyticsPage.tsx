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
import { api, categoryShortLabel, urgencyTextColor } from '../lib/api.ts';

const COLORS = ['#FFFFFF', '#D4D4D8', '#A1A1AA', '#71717A', '#22C55E', '#F59E0B'];

const TOOLTIP_STYLE = {
  backgroundColor: '#09090B',
  border: '1px solid rgba(255,255,255,0.2)',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#FFFFFF',
};

interface AnalyticsPageProps {
  refreshTick?: number;
  onOpenTicket: (ticketId: number) => void;
}

export function AnalyticsPage({ refreshTick = 0, onOpenTicket }: AnalyticsPageProps) {
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = async () => {
    setLoading(true);
    try {
      const res = await api.getAnalytics();
      setData(res);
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
            <div key={i} className="h-24 bg-zinc-950 border border-white/15 rounded-xl" />
          ))}
        </div>
        <div className="h-72 bg-zinc-950 border border-white/15 rounded-xl" />
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-white">
            Analytics, Reporting &amp; Issue Clustering
          </h2>
          <p className="text-sm text-gray-300 mt-0.5">
            Performance metrics, SLA breach rates, duplicate suppression efficiency, and emerging
            cross-customer issue clusters.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAnalytics}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white liquid-glass border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Analytics
        </button>
      </div>

      {/* 6 Core Reporting KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">Emails Processed</div>
          <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
            {data.totalEmailsProcessed}
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">Resolution Rate</div>
          <div className="text-2xl font-mono font-semibold text-emerald-400 mt-1 tabular-nums">
            {data.resolutionRatePct}%
          </div>
          <div className="text-[11px] text-gray-400 mt-0.5 tabular-nums">
            {data.resolvedTickets} of {data.totalTickets} tickets
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">Avg. Ticket Age</div>
          <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
            {data.averageTicketAgeHours}h
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">SLA Breach Rate</div>
          <div
            className={`text-2xl font-mono font-semibold mt-1 tabular-nums ${
              data.slaBreachPct > 15 ? 'text-red-400' : 'text-white'
            }`}
          >
            {data.slaBreachPct}%
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">Duplicate Suppression</div>
          <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
            {data.duplicatePreventionRatePct}%
          </div>
          <div className="text-[11px] text-gray-400 mt-0.5 tabular-nums">
            {data.duplicateEmailsPrevented} duplicates prevented
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">Manual Review Flags</div>
          <div className="text-2xl font-mono font-semibold text-amber-400 mt-1 tabular-nums">
            {data.manualReviewCount}
          </div>
        </div>
      </div>

      {/* Cross-Customer Issue Clustering */}
      <section className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-medium text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-gray-300" />
              Cross-Customer Issue Clusters (Recurring Bugs &amp; Emerging Outages)
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Tickets from distinct customers automatically grouped using TF-IDF cosine similarity.
            </p>
          </div>
          <span className="font-mono text-xs text-gray-400 tabular-nums">
            {data.issueClusters.length} cluster{data.issueClusters.length === 1 ? '' : 's'}
          </span>
        </div>

        {data.issueClusters.length === 0 ? (
          <div className="p-6 text-xs text-gray-400 text-center">
            No recurring cross-customer issue clusters detected yet. Load the sample dataset to see
            grouped checkout and login crash patterns.
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {data.issueClusters.map((cluster) => (
              <div
                key={cluster.clusterId}
                className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-white">{cluster.clusterId}</span>
                    <span className="text-gray-500">·</span>
                    <span className="text-gray-300 font-medium">
                      {categoryShortLabel(cluster.category)}
                    </span>
                    <span className="text-gray-500">·</span>
                    <span className={urgencyTextColor(cluster.highestUrgency)}>
                      Peak Severity: {cluster.highestUrgency}
                    </span>
                  </div>
                  <div className="text-sm font-medium text-white">{cluster.title}</div>
                  <div className="text-gray-400">
                    Shared Terms:{' '}
                    <span className="font-mono text-gray-300">{cluster.keywords.join(', ')}</span>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-sm font-semibold text-white tabular-nums">
                    {cluster.affectedCustomers} distinct customers
                  </div>
                  <div className="mt-1 flex flex-wrap justify-end gap-1.5">
                    {cluster.ticketCodes.map((code, idx) => {
                      const tid = cluster.ticketIds?.[idx];
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => tid && onOpenTicket(tid)}
                          className="font-mono text-[11px] text-gray-200 border border-white/20 px-2 py-0.5 rounded hover:bg-white hover:text-black transition-colors cursor-pointer"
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

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
          <h3 className="text-sm font-medium text-white">Category &amp; Routing Breakdown</h3>
          <p className="text-xs text-gray-400 mt-0.5 mb-4">
            Support volume assigned to specialized operational queues
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.routingBreakdown}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#A1A1AA' }} />
                <YAxis
                  type="category"
                  dataKey="queue"
                  width={150}
                  tick={{ fontSize: 11, fill: '#D4D4D8' }}
                />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Bar dataKey="count" name="Tickets" radius={[0, 6, 6, 0]}>
                  {data.routingBreakdown.map((item, idx) => (
                    <Cell key={item.queue} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
          <h3 className="text-sm font-medium text-white">Volume &amp; Duplicate Trend</h3>
          <p className="text-xs text-gray-400 mt-0.5 mb-4">
            Chronological email ingestion vs. deduplicated ticket creation
          </p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data.processingTrends}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#A1A1AA' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#A1A1AA' }} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#D4D4D8' }} />
                <Area
                  type="monotone"
                  dataKey="emails"
                  name="Emails"
                  stroke="#FFFFFF"
                  fill="#FFFFFF"
                  fillOpacity={0.12}
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="duplicates"
                  name="Duplicates Merged"
                  stroke="#22C55E"
                  fill="#22C55E"
                  fillOpacity={0.14}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Distribution Summary Tables & Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
          <h3 className="text-sm font-medium text-white mb-3">Category Share</h3>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/10 text-gray-400">
                <th className="py-2 text-left font-medium">Category</th>
                <th className="py-2 text-right font-medium">Count</th>
                <th className="py-2 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {data.categoryDistribution.map((row) => (
                <tr key={row.name}>
                  <td className="py-2.5 text-gray-200 font-medium">{row.name}</td>
                  <td className="py-2.5 text-right font-mono text-white tabular-nums">
                    {row.count}
                  </td>
                  <td className="py-2.5 text-right font-mono text-gray-400 tabular-nums">
                    {row.pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
          <h3 className="text-sm font-medium text-white mb-3">Urgency &amp; Status Share</h3>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/10 text-gray-400">
                <th className="py-2 text-left font-medium">Urgency</th>
                <th className="py-2 text-right font-medium">Tickets</th>
                <th className="py-2 text-right font-medium">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {data.urgencyDistribution.map((row) => (
                <tr key={row.name}>
                  <td className="py-2.5 text-gray-200 font-medium">{row.name}</td>
                  <td className="py-2.5 text-right font-mono text-white tabular-nums">
                    {row.count}
                  </td>
                  <td className="py-2.5 text-right font-mono text-gray-400 tabular-nums">
                    {row.pct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
          <h3 className="text-sm font-medium text-white mb-2">Sentiment Split</h3>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.sentimentDistribution}
                  dataKey="count"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={38}
                  outerRadius={66}
                >
                  <Cell fill="#22C55E" />
                  <Cell fill="#A1A1AA" />
                  <Cell fill="#EF4444" />
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#D4D4D8' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
