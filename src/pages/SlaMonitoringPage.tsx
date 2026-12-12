import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import type { SlaConfiguration, TicketRecord } from '../../shared/types.ts';
import {
  api,
  categoryShortLabel,
  formatShortDateTime,
  formatSlaCountdown,
  slaTextColor,
} from '../lib/api.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { PriorityBadge, SlaBadge } from '../components/Badges.tsx';

interface SlaMonitoringPageProps {
  refreshTick?: number;
  onOpenTicket: (ticketId: number) => void;
  onDataChanged: () => void;
}

export function SlaMonitoringPage({
  refreshTick = 0,
  onOpenTicket,
  onDataChanged,
}: SlaMonitoringPageProps) {
  const { chartColors } = useTheme();
  const [summary, setSummary] = useState({
    withinSla: 0,
    approachingDeadline: 0,
    overdue: 0,
    resolved: 0,
    escalatedTotal: 0,
  });
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [configs, setConfigs] = useState<SlaConfiguration[]>([]);
  const [events, setEvents] = useState<
    Array<{
      id: number;
      ticketId: number;
      ticketCode: string;
      subject: string;
      eventType: string;
      description: string;
      createdAt: string;
    }>
  >([]);
  const [statusFilter, setStatusFilter] = useState<string>('OPEN');
  const [loading, setLoading] = useState(true);
  const [simulatingId, setSimulatingId] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [toast, setToast] = useState<string | null>(null);

  const loadSla = async () => {
    setLoading(true);
    try {
      const res = await api.getSlaData();
      setSummary(res.summary);
      setTickets(res.tickets);
      setConfigs(res.configurations);
      setEvents(res.escalationEvents);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSla();
  }, [refreshTick]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const handleSimulateBreach = async (
    ticketId: number,
    ticketCode: string,
    mode: 'overdue' | 'approaching' = 'overdue',
  ) => {
    setSimulatingId(ticketId);
    try {
      await api.simulateSlaBreach(ticketId, mode);
      await loadSla();
      onDataChanged();
      setToast(
        mode === 'approaching'
          ? `${ticketCode} crossed 80%+ SLA elapsed threshold and was auto-escalated before breach.`
          : `${ticketCode} exceeded SLA deadline and was auto-escalated.`,
      );
      window.setTimeout(() => setToast(null), 4000);
    } finally {
      setSimulatingId(null);
    }
  };

  const filteredTickets = tickets.filter((t) => {
    if (statusFilter === 'OPEN') return t.status !== 'RESOLVED';
    if (statusFilter === 'ALL') return true;
    return t.slaStatus === statusFilter;
  });

  const slaChartData = [
    { name: 'Within SLA', count: summary.withinSla, color: '#22c55e' },
    { name: 'Approaching', count: summary.approachingDeadline, color: '#f97316' },
    { name: 'Overdue', count: summary.overdue, color: '#ef4444' },
    { name: 'Resolved', count: summary.resolved, color: '#64748b' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            SLA Monitoring &amp; Automatic Escalation
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Real server-timestamp deadline tracking with 80% warning alerts and automatic overdue
            escalation.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSla}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Recalculate SLA Now
        </button>
      </div>

      {toast && (
        <div className="p-3 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-xs font-medium text-red-800 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Visual Status Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="tp-card p-4">
          <div className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
            Within SLA
          </div>
          <div className="text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {summary.withinSla}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Healthy remaining window
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs font-medium text-orange-600 dark:text-orange-400">
            Approaching Deadline
          </div>
          <div className="text-2xl font-mono font-bold text-orange-600 dark:text-orange-400 mt-1 tabular-nums">
            {summary.approachingDeadline}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            80%+ SLA duration elapsed
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs font-medium text-red-600 dark:text-red-400">Overdue</div>
          <div className="text-2xl font-mono font-bold text-red-600 dark:text-red-400 mt-1 tabular-nums">
            {summary.overdue}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Deadline exceeded</div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs font-medium text-blue-600 dark:text-blue-400">Auto-Escalated</div>
          <div className="text-2xl font-mono font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
            {summary.escalatedTotal}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Priority automatically raised
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">Resolved</div>
          <div className="text-2xl font-mono font-bold text-slate-700 dark:text-slate-300 mt-1 tabular-nums">
            {summary.resolved}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            SLA clocks stopped
          </div>
        </div>
      </div>

      {/* SLA Health Chart + Active SLA Policies */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 tp-card p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            SLA Compliance Snapshot
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-3">
            Live ticket counts across SLA states
          </p>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={slaChartData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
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
                  width={84}
                  tick={{ fontSize: 11, fill: chartColors.axisLabel }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={chartColors.tooltipStyle}
                  itemStyle={chartColors.tooltipItemStyle}
                  labelStyle={chartColors.tooltipLabelStyle}
                />
                <Bar dataKey="count" name="Tickets" radius={[0, 6, 6, 0]} maxBarSize={24}>
                  {slaChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 tp-card p-5 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Active SLA Target Policies
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Configurable per category and urgency in Settings
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            {configs.map((c) => (
              <div
                key={c.ruleKey}
                className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 rounded-xl p-3"
              >
                <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {c.label}
                </div>
                <div className="font-mono text-lg font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                  {c.durationHours}h
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  Warn at {c.warningThresholdPct}% · {c.autoEscalate ? 'Auto-escalate' : 'Manual'}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Live SLA Countdown Table */}
      <section className="tp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Live Ticket SLA Clocks ({filteredTickets.length})
          </h3>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            {[
              { id: 'OPEN', label: 'All Open' },
              { id: 'Overdue', label: 'Overdue' },
              { id: 'Approaching Deadline', label: 'Approaching' },
              { id: 'Within SLA', label: 'Within SLA' },
              { id: 'Resolved', label: 'Resolved' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4">Ticket</th>
                <th className="py-2.5 px-3">Customer &amp; Subject</th>
                <th className="py-2.5 px-3">Policy / Urgency</th>
                <th className="py-2.5 px-3">SLA Progress</th>
                <th className="py-2.5 px-3">Countdown</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {loading ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    Evaluating SLA deadlines...
                  </td>
                </tr>
              ) : filteredTickets.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-slate-500 dark:text-slate-400"
                  >
                    No tickets in this SLA state.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => (
                  <tr
                    key={t.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <td
                      className="py-3 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap cursor-pointer"
                      onClick={() => onOpenTicket(t.id)}
                    >
                      {t.ticketCode}
                      {t.isEscalated && (
                        <div className="text-[11px] font-sans text-red-600 dark:text-red-400 font-semibold">
                          Escalated
                        </div>
                      )}
                    </td>
                    <td
                      className="py-3 px-3 max-w-xs cursor-pointer"
                      onClick={() => onOpenTicket(t.id)}
                    >
                      <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {t.subject}
                      </div>
                      <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {t.customerName} · {categoryShortLabel(t.category)} · {t.status}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono text-slate-700 dark:text-slate-300 tabular-nums mb-1">
                        {t.slaHours}h SLA
                      </div>
                      <PriorityBadge urgency={t.urgency} />
                    </td>
                    <td className="py-3 px-3 min-w-[175px]">
                      <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                        <SlaBadge status={t.slaStatus} />
                        <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {Math.min(100, t.elapsedPct)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            t.slaStatus === 'Overdue'
                              ? 'bg-red-500'
                              : t.slaStatus === 'Approaching Deadline'
                                ? 'bg-orange-400'
                                : t.slaStatus === 'Resolved'
                                  ? 'bg-slate-400 dark:bg-slate-500'
                                  : 'bg-emerald-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(4, t.elapsedPct))}%` }}
                        />
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div
                        className={`font-mono font-semibold tabular-nums ${slaTextColor(t.slaStatus)}`}
                      >
                        {formatSlaCountdown(t.slaDeadline, t.status, nowMs)}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Due {formatShortDateTime(t.slaDeadline)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {t.status !== 'RESOLVED' && t.slaStatus === 'Within SLA' && (
                        <button
                          type="button"
                          disabled={simulatingId === t.id}
                          onClick={() => handleSimulateBreach(t.id, t.ticketCode, 'approaching')}
                          className="px-2.5 py-1 text-[11px] font-medium text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-500/30 bg-orange-50 dark:bg-orange-500/15 rounded-lg hover:bg-orange-100 dark:hover:bg-orange-500/25 disabled:opacity-50 cursor-pointer"
                        >
                          Simulate Approaching
                        </button>
                      )}
                      {t.status !== 'RESOLVED' && t.slaStatus !== 'Overdue' && (
                        <button
                          type="button"
                          disabled={simulatingId === t.id}
                          onClick={() => handleSimulateBreach(t.id, t.ticketCode, 'overdue')}
                          className="px-2.5 py-1 text-[11px] font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 rounded-lg hover:bg-red-100 dark:hover:bg-red-500/25 disabled:opacity-50 cursor-pointer"
                        >
                          Simulate Breach
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenTicket(t.id)}
                        className="px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        Inspect
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Auto-Escalation & Warning History */}
      <section className="tp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
            Escalation &amp; Warning Log
          </h3>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {events.length === 0 ? (
            <div className="p-6 text-xs text-slate-500 dark:text-slate-400 text-center flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              No SLA breaches or escalation alerts recorded yet.
            </div>
          ) : (
            events.map((ev) => (
              <div
                key={ev.id}
                onClick={() => onOpenTicket(ev.ticketId)}
                className="px-5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer flex flex-wrap items-center justify-between gap-3 text-xs transition-colors"
              >
                <div>
                  <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                    {ev.ticketCode}
                  </span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span
                    className={
                      ev.eventType === 'SLA_ESCALATED'
                        ? 'text-red-600 dark:text-red-400 font-semibold'
                        : 'text-orange-600 dark:text-orange-400 font-semibold'
                    }
                  >
                    {ev.eventType === 'SLA_ESCALATED'
                      ? 'Overdue Auto-Escalated'
                      : ev.eventType === 'SLA_APPROACHING_ESCALATED'
                        ? 'Approaching Breach Auto-Escalated'
                        : 'Deadline Warning'}
                  </span>
                  <div className="text-slate-600 dark:text-slate-300 mt-0.5">{ev.description}</div>
                </div>
                <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                  {formatShortDateTime(ev.createdAt)}
                </span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
