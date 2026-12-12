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
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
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
import type { DashboardStatsResponse } from '../../shared/types.ts';
import {
  categoryShortLabel,
  formatRelativeTime,
  formatSlaCountdown,
  slaTextColor,
  urgencyTextColor,
} from '../lib/api.ts';
import { CategoryIcon } from '../components/CategoryIcon.tsx';
import type { NavSection } from '../components/Layout.tsx';

interface DashboardPageProps {
  stats: DashboardStatsResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onLoadSamples: () => Promise<void>;
  loadingSamples: boolean;
  onOpenTicket: (ticketId: number) => void;
  onNavigate: (section: NavSection) => void;
}

const CATEGORY_COLORS: Record<string, string> = {
  'BUG REPORT': '#FFFFFF',
  'REFUND REQUEST': '#D4D4D8',
  'GENERAL INQUIRY': '#71717A',
  SPAM: '#3F3F46',
};

const URGENCY_COLORS: Record<string, string> = {
  CRITICAL: '#EF4444',
  HIGH: '#F59E0B',
  MEDIUM: '#E4E4E7',
  LOW: '#71717A',
};

const SENTIMENT_COLORS: Record<string, string> = {
  Positive: '#22C55E',
  Neutral: '#A1A1AA',
  Negative: '#EF4444',
};

const STATUS_COLORS: Record<string, string> = {
  NEW: '#FFFFFF',
  'DRAFT READY': '#F59E0B',
  'TICKET CREATED': '#A1A1AA',
  RESOLVED: '#22C55E',
};

const TOOLTIP_STYLE = {
  backgroundColor: '#09090B',
  border: '1px solid rgba(255,255,255,0.2)',
  borderRadius: '10px',
  fontSize: '12px',
  color: '#FFFFFF',
};

export function DashboardPage({
  stats,
  loading,
  onRefresh,
  onLoadSamples,
  loadingSamples,
  onOpenTicket,
  onNavigate,
}: DashboardPageProps) {
  const [nowMs, setNowMs] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  if (loading && !stats) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-24 bg-zinc-950 border border-white/15 rounded-xl" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 bg-zinc-950 border border-white/15 rounded-xl" />
          <div className="h-72 bg-zinc-950 border border-white/15 rounded-xl" />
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

  const kpiCards = [
    {
      label: 'Total Emails Received',
      value: summary.totalEmailsReceived,
      subtext: 'All ingested messages',
      accent: 'text-white',
      icon: Mail,
      iconColor: 'text-gray-300',
      onClick: () => onNavigate('inbox'),
    },
    {
      label: 'Total Tickets',
      value: summary.totalTickets,
      subtext: 'Unified customer issues',
      accent: 'text-white',
      icon: Ticket,
      iconColor: 'text-gray-300',
      onClick: () => onNavigate('tickets'),
    },
    {
      label: 'Critical Issues',
      value: summary.criticalIssues,
      subtext: 'Unresolved critical severity',
      accent: summary.criticalIssues > 0 ? 'text-red-400' : 'text-white',
      icon: Flame,
      iconColor: summary.criticalIssues > 0 ? 'text-red-400' : 'text-gray-400',
      onClick: () => onNavigate('priority-queue'),
    },
    {
      label: 'High Priority Issues',
      value: summary.highPriorityIssues,
      subtext: 'Unresolved high urgency',
      accent: summary.highPriorityIssues > 0 ? 'text-amber-400' : 'text-white',
      icon: AlertTriangle,
      iconColor: summary.highPriorityIssues > 0 ? 'text-amber-400' : 'text-gray-400',
      onClick: () => onNavigate('priority-queue'),
    },
    {
      label: 'Pending Tickets',
      value: summary.pendingTickets,
      subtext: 'Active workflow backlog',
      accent: 'text-white',
      icon: Clock,
      iconColor: 'text-gray-300',
      onClick: () => onNavigate('tickets'),
    },
    {
      label: 'Resolved Tickets',
      value: summary.resolvedTickets,
      subtext: 'Completed resolutions',
      accent: 'text-emerald-400',
      icon: CheckCircle2,
      iconColor: 'text-emerald-400',
      onClick: () => onNavigate('tickets'),
    },
    {
      label: 'Duplicates Prevented',
      value: summary.duplicateEmailsPrevented,
      subtext: 'Follow-ups merged into threads',
      accent: 'text-white',
      icon: GitMerge,
      iconColor: 'text-emerald-400',
      onClick: () => onNavigate('threads'),
    },
    {
      label: 'SLA Breaches',
      value: summary.slaBreaches,
      subtext: `${summary.approachingDeadlines} approaching deadline`,
      accent: summary.slaBreaches > 0 ? 'text-red-400' : 'text-emerald-400',
      icon: ShieldAlert,
      iconColor: summary.slaBreaches > 0 ? 'text-red-400' : 'text-emerald-400',
      onClick: () => onNavigate('sla'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-white">
            Support Operations Overview
          </h2>
          <p className="text-sm text-gray-300 mt-0.5">
            Live triage metrics, SLA health, and priority queue computed directly from SQLite.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white liquid-glass border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate('inbox')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Inbox className="w-3.5 h-3.5" />
            Ingest Emails
          </button>
        </div>
      </div>

      {/* Empty State Onboarding Banner */}
      {isEmpty && (
        <div className="bg-zinc-950 border border-white/20 rounded-xl p-8 text-center max-w-2xl mx-auto">
          <div className="w-11 h-11 rounded-xl bg-white/10 text-white flex items-center justify-center mx-auto mb-4">
            <Database className="w-5 h-5" />
          </div>
          <h3 className="text-lg font-medium text-white">
            Database is ready for email ingestion
          </h3>
          <p className="text-sm text-gray-300 mt-2 max-w-lg mx-auto">
            No emails have been processed yet. Load the 55-email synthetic customer-support dataset
            (with multi-turn follow-up threads, duplicates, and live SLA deadlines) or paste a
            custom email in the Inbox.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onLoadSamples}
              disabled={loadingSamples}
              className="px-5 py-2.5 text-sm font-medium text-black bg-white hover:bg-gray-100 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loadingSamples ? 'Processing 55 Sample Emails...' : 'Load Sample Inbox'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="px-4 py-2.5 text-sm font-medium text-white liquid-glass border border-white/20 hover:bg-white hover:text-black rounded-lg transition-colors cursor-pointer"
            >
              Paste or Upload Emails
            </button>
          </div>
        </div>
      )}

      {/* 8 Live KPI Summary Cards */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4" aria-label="Key Metrics">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="text-left bg-zinc-950 border border-white/15 rounded-xl p-4 hover:border-white/35 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-gray-400 truncate">{card.label}</div>
                <Icon className={`w-4 h-4 shrink-0 ${card.iconColor}`} />
              </div>
              <div
                className={`text-2xl font-semibold font-mono tabular-nums mt-1.5 tracking-tight ${card.accent}`}
              >
                {card.value}
              </div>
              <div className="text-xs text-gray-400 mt-1 truncate">{card.subtext}</div>
            </button>
          );
        })}
      </section>

      {/* Priority Action Queue & Recent Activity */}
      {!isEmpty && stats && (
        <>
          <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Priority Action Queue */}
            <div className="xl:col-span-2 bg-zinc-950 border border-white/15 rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between gap-4">
                <div>
                  <h3 className="text-sm font-medium text-white">Priority Action Queue</h3>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Most urgent unresolved tickets sorted by SLA risk and priority score
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('priority-queue')}
                  className="inline-flex items-center gap-1 text-xs font-medium text-gray-300 hover:text-white whitespace-nowrap cursor-pointer"
                >
                  Full Queue
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="overflow-x-auto flex-1">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-xs font-medium text-gray-400 bg-white/[0.02]">
                      <th className="py-2.5 px-4">Ticket</th>
                      <th className="py-2.5 px-3">Customer &amp; Subject</th>
                      <th className="py-2.5 px-3">Urgency</th>
                      <th className="py-2.5 px-3">SLA Status</th>
                      <th className="py-2.5 px-4 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-xs">
                    {stats.priorityActionQueue.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-8 text-center text-gray-400">
                          All priority tickets have been resolved.
                        </td>
                      </tr>
                    ) : (
                      stats.priorityActionQueue.map((t) => (
                        <tr
                          key={t.id}
                          onClick={() => onOpenTicket(t.id)}
                          className="hover:bg-white/5 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-semibold text-white whitespace-nowrap">
                            {t.ticketCode}
                            {t.emailCount > 1 && (
                              <span className="ml-1.5 font-sans font-normal text-gray-400">
                                ({t.emailCount} msgs)
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 max-w-xs">
                            <div className="font-medium text-white truncate">{t.subject}</div>
                            <div className="text-gray-400 truncate mt-0.5 flex items-center gap-1.5">
                              <CategoryIcon category={t.category} className="w-3 h-3" />
                              <span className="truncate">
                                {t.customerName} · {categoryShortLabel(t.category)}
                                {t.orderId !== 'Not Provided' ? ` · ${t.orderId}` : ''}
                              </span>
                            </div>
                          </td>
                          <td className={`py-3 px-3 whitespace-nowrap ${urgencyTextColor(t.urgency)}`}>
                            {t.urgency}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className={slaTextColor(t.slaStatus)}>{t.slaStatus}</div>
                            <div className="font-mono text-[11px] text-gray-400 tabular-nums">
                              {formatSlaCountdown(t.slaDeadline, t.status, nowMs)}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-white tabular-nums">
                            {t.priorityScore}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Recent Activity Feed */}
            <div className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-white/15">
                <h3 className="text-sm font-medium text-white">Recent Activity</h3>
                <p className="text-xs text-gray-400 mt-0.5">
                  Real-time triage, duplicate merges, and escalations
                </p>
              </div>
              <div className="divide-y divide-white/10 overflow-y-auto max-h-[420px]">
                {stats.recentActivity.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => onOpenTicket(act.ticketId)}
                    className="w-full text-left px-5 py-3 hover:bg-white/5 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-white">{act.ticketCode}</span>
                      <span className="font-mono text-[11px] text-gray-400 tabular-nums">
                        {formatRelativeTime(act.createdAt, nowMs)}
                      </span>
                    </div>
                    <p className="text-xs text-gray-300 mt-1 line-clamp-2">{act.description}</p>
                    <div className="text-[11px] text-gray-500 mt-1">
                      {act.actor} · {act.eventType.replace(/_/g, ' ')}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Charts Row 1 */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
              <h3 className="text-sm font-medium text-white">Emails by Category</h3>
              <p className="text-xs text-gray-400 mt-0.5 mb-4">
                Classified distribution across all ingested emails
              </p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.charts.byCategory.map((d) => ({
                      ...d,
                      short:
                        d.name === 'BUG REPORT'
                          ? 'Bug'
                          : d.name === 'REFUND REQUEST'
                            ? 'Refund'
                            : d.name === 'GENERAL INQUIRY'
                              ? 'Inquiry'
                              : 'Spam',
                    }))}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                    <XAxis dataKey="short" tick={{ fontSize: 12, fill: '#D4D4D8' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#A1A1AA' }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Emails" radius={[6, 6, 0, 0]}>
                      {stats.charts.byCategory.map((entry) => (
                        <Cell key={entry.name} fill={CATEGORY_COLORS[entry.name] || '#FFFFFF'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
              <h3 className="text-sm font-medium text-white">Urgency Distribution</h3>
              <p className="text-xs text-gray-400 mt-0.5 mb-4">
                Ticket severity including SLA auto-escalations
              </p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.charts.byUrgency}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#A1A1AA' }} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={72}
                      tick={{ fontSize: 11, fill: '#D4D4D8' }}
                    />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Tickets" radius={[0, 6, 6, 0]}>
                      {stats.charts.byUrgency.map((entry) => (
                        <Cell key={entry.name} fill={URGENCY_COLORS[entry.name] || '#A1A1AA'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
              <h3 className="text-sm font-medium text-white">Ticket Status Distribution</h3>
              <p className="text-xs text-gray-400 mt-0.5 mb-4">
                Current tickets across action board stages
              </p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.charts.byStatus.map((d) => ({
                      ...d,
                      short:
                        d.name === 'TICKET CREATED'
                          ? 'Created'
                          : d.name === 'DRAFT READY'
                            ? 'Draft'
                            : d.name === 'RESOLVED'
                              ? 'Resolved'
                              : 'New',
                    }))}
                    margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                    <XAxis dataKey="short" tick={{ fontSize: 12, fill: '#D4D4D8' }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#A1A1AA' }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="count" name="Tickets" radius={[6, 6, 0, 0]}>
                      {stats.charts.byStatus.map((entry) => (
                        <Cell key={entry.name} fill={STATUS_COLORS[entry.name] || '#FFFFFF'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Charts Row 2 */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-zinc-950 border border-white/15 rounded-xl p-5">
              <h3 className="text-sm font-medium text-white">Email Processing Trends</h3>
              <p className="text-xs text-gray-400 mt-0.5 mb-4">
                Inbound email volume vs. tickets created vs. duplicate follow-ups suppressed
              </p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={stats.charts.processingTrends}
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
                      name="Total Emails"
                      stroke="#FFFFFF"
                      fill="#FFFFFF"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="tickets"
                      name="New Tickets"
                      stroke="#A1A1AA"
                      fill="#A1A1AA"
                      fillOpacity={0.1}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="duplicates"
                      name="Duplicates Prevented"
                      stroke="#22C55E"
                      fill="#22C55E"
                      fillOpacity={0.15}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-zinc-950 border border-white/15 rounded-xl p-5">
              <h3 className="text-sm font-medium text-white">Sentiment Distribution</h3>
              <p className="text-xs text-gray-400 mt-0.5 mb-4">
                Detected customer tone across incoming messages
              </p>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={stats.charts.bySentiment}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="46%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {stats.charts.bySentiment.map((entry) => (
                        <Cell key={entry.name} fill={SENTIMENT_COLORS[entry.name] || '#A1A1AA'} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: '12px', color: '#D4D4D8' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
