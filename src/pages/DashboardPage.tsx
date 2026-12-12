import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Database,
  Flame,
  GitMerge,
  Inbox,
  Mail,
  RefreshCw,
  ShieldAlert,
  Ticket,
} from 'lucide-react';
import type { DashboardStatsResponse, EmailRecord } from '../../shared/types.ts';
import {
  api,
  categoryShortLabel,
  formatRelativeTime,
  formatSlaCountdown,
} from '../lib/api.ts';
import { useTheme } from '../context/ThemeContext.tsx';
import { CategoryIcon } from '../components/CategoryIcon.tsx';
import { PriorityBadge, SlaBadge, WorkflowStatusBadge } from '../components/Badges.tsx';
import type { NavSection } from '../components/Layout.tsx';

interface DashboardPageProps {
  stats: DashboardStatsResponse | null;
  loading: boolean;
  refreshTick?: number;
  onRefresh: () => void;
  onLoadSamples: () => Promise<void>;
  loadingSamples: boolean;
  onOpenTicket: (ticketId: number) => void;
  onNavigate: (section: NavSection) => void;
}

const URGENCY_COLORS: Record<string, string> = {
  CRITICAL: '#ef4444',
  HIGH: '#f97316',
  MEDIUM: '#eab308',
  LOW: '#22c55e',
};

export function DashboardPage({
  stats,
  loading,
  refreshTick = 0,
  onRefresh,
  onLoadSamples,
  loadingSamples,
  onOpenTicket,
  onNavigate,
}: DashboardPageProps) {
  const { chartColors } = useTheme();
  const [nowMs, setNowMs] = useState(Date.now());
  const [recentEmails, setRecentEmails] = useState<EmailRecord[]>([]);
  const [slaOverview, setSlaOverview] = useState({
    withinSla: 0,
    approachingDeadline: 0,
    overdue: 0,
    resolved: 0,
  });

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    let mounted = true;
    Promise.all([api.getSlaData(), api.getEmails()])
      .then(([slaRes, emailRes]) => {
        if (!mounted) return;
        setSlaOverview({
          withinSla: slaRes.summary.withinSla,
          approachingDeadline: slaRes.summary.approachingDeadline,
          overdue: slaRes.summary.overdue,
          resolved: slaRes.summary.resolved,
        });
        setRecentEmails(emailRes.emails.slice(0, 7));
      })
      .catch(() => {
        // preserve current state on transient error
      });
    return () => {
      mounted = false;
    };
  }, [stats, refreshTick]);

  if (loading && !stats) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-14 w-96 max-w-full bg-slate-200/70 dark:bg-slate-800 rounded-xl" />
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-28 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="h-72 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl lg:col-span-5" />
          <div className="h-72 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl lg:col-span-4" />
          <div className="h-72 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl lg:col-span-3" />
        </div>
      </div>
    );
  }

  const summary = stats?.summary ?? {
    totalEmailsReceived: 0,
    totalTickets: 0,
    criticalIssues: 0,
    highPriorityIssues: 0,
    pendingTickets: 0,
    resolvedTickets: 0,
    duplicateEmailsPrevented: 0,
    slaBreaches: 0,
    approachingDeadlines: 0,
    manualReviewPending: 0,
  };

  const isEmpty = summary.totalEmailsReceived === 0;
  const slaTotal =
    slaOverview.withinSla +
      slaOverview.approachingDeadline +
      slaOverview.overdue +
      slaOverview.resolved || 1;

  const kpiCards = [
    {
      label: 'Total Emails',
      value: summary.totalEmailsReceived,
      subtext: 'Processed inbound inbox',
      icon: Mail,
      iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
      valueColor: 'text-slate-900 dark:text-white',
      barColor: 'bg-blue-500',
      barPct: summary.totalEmailsReceived > 0 ? 100 : 0,
      onClick: () => onNavigate('inbox'),
    },
    {
      label: 'Tickets Created',
      value: summary.totalTickets,
      subtext: `${summary.resolvedTickets} resolved`,
      icon: Ticket,
      iconBg: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
      valueColor: 'text-slate-900 dark:text-white',
      barColor: 'bg-sky-500',
      barPct:
        summary.totalEmailsReceived > 0
          ? Math.round((summary.totalTickets / summary.totalEmailsReceived) * 100)
          : 0,
      onClick: () => onNavigate('tickets'),
    },
    {
      label: 'Critical Emails',
      value: summary.criticalIssues,
      subtext: `${summary.highPriorityIssues} high priority`,
      icon: Flame,
      iconBg: 'bg-orange-50 text-orange-600 dark:bg-orange-500/15 dark:text-orange-400',
      valueColor:
        summary.criticalIssues > 0
          ? 'text-orange-600 dark:text-orange-400'
          : 'text-slate-900 dark:text-white',
      barColor: 'bg-orange-500',
      barPct:
        summary.totalTickets > 0
          ? Math.min(100, Math.round((summary.criticalIssues / summary.totalTickets) * 100))
          : 0,
      onClick: () => onNavigate('priority-queue'),
    },
    {
      label: 'Duplicate Emails Prevented',
      value: summary.duplicateEmailsPrevented,
      subtext: 'Auto-merged threads',
      icon: GitMerge,
      iconBg: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
      valueColor: 'text-emerald-600 dark:text-emerald-400',
      barColor: 'bg-emerald-500',
      barPct:
        summary.totalEmailsReceived > 0
          ? Math.min(
              100,
              Math.round((summary.duplicateEmailsPrevented / summary.totalEmailsReceived) * 100),
            )
          : 0,
      onClick: () => onNavigate('threads'),
    },
    {
      label: 'Open Tickets',
      value: summary.pendingTickets,
      subtext: 'Awaiting resolution',
      icon: Clock,
      iconBg: 'bg-blue-50 text-blue-600 dark:bg-blue-500/15 dark:text-blue-400',
      valueColor: 'text-slate-900 dark:text-white',
      barColor: 'bg-blue-500',
      barPct:
        summary.totalTickets > 0
          ? Math.min(100, Math.round((summary.pendingTickets / summary.totalTickets) * 100))
          : 0,
      onClick: () => onNavigate('tickets'),
    },
    {
      label: 'SLA Breaches',
      value: summary.slaBreaches,
      subtext: `${summary.approachingDeadlines} approaching`,
      icon: ShieldAlert,
      iconBg:
        summary.slaBreaches > 0
          ? 'bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400'
          : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
      valueColor:
        summary.slaBreaches > 0
          ? 'text-red-600 dark:text-red-400'
          : 'text-emerald-600 dark:text-emerald-400',
      barColor: summary.slaBreaches > 0 ? 'bg-red-500' : 'bg-emerald-500',
      barPct:
        summary.totalTickets > 0
          ? Math.min(100, Math.round((summary.slaBreaches / summary.totalTickets) * 100))
          : 0,
      onClick: () => onNavigate('sla'),
    },
  ];

  const slaRows = [
    {
      label: 'Within SLA',
      count: slaOverview.withinSla,
      barColor: 'bg-emerald-500',
      textColor: 'text-emerald-600 dark:text-emerald-400',
    },
    {
      label: 'Approaching Deadline',
      count: slaOverview.approachingDeadline,
      barColor: 'bg-orange-400',
      textColor: 'text-orange-600 dark:text-orange-400',
    },
    {
      label: 'Overdue',
      count: slaOverview.overdue,
      barColor: 'bg-red-500',
      textColor: 'text-red-600 dark:text-red-400',
    },
    {
      label: 'Resolved',
      count: slaOverview.resolved,
      barColor: 'bg-slate-400 dark:bg-slate-500',
      textColor: 'text-slate-600 dark:text-slate-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Good morning! Welcome to{' '}
            <span className="text-blue-600 dark:text-blue-400">TriagePulse AI</span>
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Your intelligent workspace for managing customer emails.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('inbox')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            <Inbox className="w-3.5 h-3.5" />
            Open Inbox
          </button>
        </div>
      </div>

      {/* Empty State Onboarding */}
      {isEmpty && (
        <div className="tp-card p-8 text-center max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto mb-4">
            <Database className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
            Your Inbox Is Ready for Triage
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-lg mx-auto">
            Load the 55-email sample customer support dataset to explore live classification,
            duplicate prevention, and real-time SLA monitoring.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onLoadSamples}
              disabled={loadingSamples}
              className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loadingSamples ? 'Loading Sample Inbox...' : 'Load Sample Inbox'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl transition-colors cursor-pointer"
            >
              Paste or Upload Emails
            </button>
          </div>
        </div>
      )}

      {/* 6 Core Dashboard KPI Cards */}
      <section
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4"
        aria-label="Key Metrics"
      >
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="tp-card tp-card-hover p-4 text-left hover:border-blue-300 dark:hover:border-blue-500/50 cursor-pointer flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 leading-snug">
                  {card.label}
                </span>
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <div className="mt-3">
                <div
                  className={`text-2xl font-bold font-mono tabular-nums tracking-tight ${card.valueColor}`}
                >
                  {card.value}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                  {card.subtext}
                </div>
                <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 mt-2.5 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${card.barColor}`}
                    style={{ width: `${card.value > 0 ? Math.max(10, card.barPct) : 0}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </section>

      {/* Charts + SLA Status Overview */}
      {!isEmpty && stats && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Email Activity Chart */}
            <div className="lg:col-span-5 tp-card p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Email Activity
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Inbound emails, created tickets, and prevented duplicates
                </p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={stats.charts.processingTrends}
                    margin={{ top: 6, right: 10, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartColors.grid}
                      vertical={false}
                    />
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
                    <Legend
                      wrapperStyle={{ fontSize: '12px', color: chartColors.legendText }}
                    />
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
                      dataKey="tickets"
                      name="Tickets"
                      stroke={chartColors.accentOrange}
                      fill={chartColors.accentOrange}
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="duplicates"
                      name="Duplicates Prevented"
                      stroke={chartColors.successGreen}
                      fill={chartColors.successGreen}
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Priority Distribution Chart */}
            <div className="lg:col-span-4 tp-card p-5">
              <div className="mb-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Priority Distribution
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Active and resolved tickets by urgency tier
                </p>
              </div>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.charts.byUrgency}
                    margin={{ top: 6, right: 10, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={chartColors.grid}
                      vertical={false}
                    />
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
                    <Bar dataKey="count" name="Tickets" radius={[6, 6, 0, 0]} maxBarSize={42}>
                      {stats.charts.byUrgency.map((entry) => (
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

            {/* SLA Status Overview */}
            <div className="lg:col-span-3 tp-card p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2 mb-4">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      SLA Status Overview
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Live deadline health
                    </p>
                  </div>
                  {slaOverview.overdue > 0 && (
                    <AlertTriangle className="w-4 h-4 text-red-500 dark:text-red-400 shrink-0" />
                  )}
                </div>

                <div className="space-y-4">
                  {slaRows.map((row) => {
                    const pct = Math.round((row.count / slaTotal) * 100);
                    return (
                      <div key={row.label}>
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {row.label}
                          </span>
                          <span className={`font-mono font-semibold tabular-nums ${row.textColor}`}>
                            {row.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${row.barColor}`}
                            style={{ width: `${row.count > 0 ? Math.max(4, pct) : 0}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('sla')}
                className="mt-5 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
              >
                Open SLA Monitoring
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </section>

          {/* Recent Tickets & Recent Emails */}
          <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Recent Tickets */}
            <div className="xl:col-span-7 tp-card overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Recent Tickets
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Click any ticket to inspect details, edit reply drafts, or update status
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('tickets')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 whitespace-nowrap cursor-pointer"
                >
                  All Tickets
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-4">Ticket</th>
                      <th className="py-2.5 px-3">Customer &amp; Subject</th>
                      <th className="py-2.5 px-3">Priority</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-4 text-right">SLA</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                    {stats.priorityActionQueue.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-10 text-center text-slate-500 dark:text-slate-400"
                        >
                          All tickets have been resolved.
                        </td>
                      </tr>
                    ) : (
                      stats.priorityActionQueue.slice(0, 7).map((t) => (
                        <tr
                          key={t.id}
                          onClick={() => onOpenTicket(t.id)}
                          className={`hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer transition-colors ${
                            t.urgency === 'CRITICAL'
                              ? 'bg-red-50/35 dark:bg-red-500/5'
                              : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-mono font-semibold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                            {t.ticketCode}
                            {t.emailCount > 1 && (
                              <span className="ml-1 font-sans font-normal text-slate-500 dark:text-slate-400">
                                ({t.emailCount})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 max-w-xs">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {t.subject}
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 truncate mt-0.5 flex items-center gap-1.5">
                              <CategoryIcon category={t.category} className="w-3 h-3" />
                              <span className="truncate">
                                {t.customerName} · {categoryShortLabel(t.category)}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <PriorityBadge urgency={t.urgency} />
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <WorkflowStatusBadge status={t.status} />
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <SlaBadge status={t.slaStatus} />
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-1">
                              {formatSlaCountdown(t.slaDeadline, t.status, nowMs)}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Emails */}
            <div className="xl:col-span-5 tp-card overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Recent Emails
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Latest inbound customer messages with AI classification
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('inbox')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 whitespace-nowrap cursor-pointer"
                >
                  View Inbox
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 overflow-y-auto max-h-[430px]">
                {recentEmails.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No inbound emails recorded yet.
                  </div>
                ) : (
                  recentEmails.map((em) => (
                    <button
                      key={em.id}
                      type="button"
                      onClick={() => {
                        if (em.ticketId) onOpenTicket(em.ticketId);
                        else onNavigate('inbox');
                      }}
                      className="w-full text-left px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {em.senderName}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0">
                          {formatRelativeTime(em.receivedAt, nowMs)}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-0.5 truncate">
                        {em.subject}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-1.5 text-[11px]">
                        <PriorityBadge urgency={em.urgency} />
                        <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                          <CategoryIcon category={em.category} className="w-3 h-3" />
                          {categoryShortLabel(em.category)}
                        </span>
                        <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums">
                          {em.confidence}%
                        </span>
                        {em.isDuplicate && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                            · Merged
                          </span>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
