import React from 'react';
import {
  Mail,
  Ticket,
  AlertOctagon,
  Flame,
  Clock,
  CheckCircle2,
  CopyCheck,
  ShieldAlert,
  Sparkles,
  ArrowRight,
  Activity,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  CartesianGrid,
  Legend,
} from 'recharts';
import { CategoryBadge, SLABadge, StatusBadge, UrgencyBadge } from '../components/Badge';
import SLACountdown from '../components/SLACountdown';
import { formatDateTime } from '../utils/formatters';

const PIE_COLORS = ['#0284C7', '#06B6D4', '#6366F1', '#94A3B8'];
const SENTIMENT_COLORS = {
  Positive: '#10B981',
  Negative: '#EF4444',
  Neutral: '#64748B',
};
const URGENCY_COLORS = {
  CRITICAL: '#E11D48',
  HIGH: '#F97316',
  MEDIUM: '#F59E0B',
  LOW: '#64748B',
};

export default function DashboardPage({ stats, loading, onOpenTicket, onLoadSamples, loadingSamples, onNavigate }) {
  const s = stats?.summary || {};
  const charts = stats?.charts || {};
  const queue = stats?.priority_queue || [];
  const activity = stats?.recent_activity || [];

  const cards = [
    { label: 'Total Emails Received', value: s.total_emails_received ?? 0, icon: Mail, tone: 'text-brand-600 bg-brand-50' },
    { label: 'Total Tickets', value: s.total_tickets ?? 0, icon: Ticket, tone: 'text-indigo-600 bg-indigo-50' },
    { label: 'Critical Issues', value: s.critical_issues ?? 0, icon: AlertOctagon, tone: 'text-rose-600 bg-rose-50' },
    { label: 'High Priority Issues', value: s.high_priority_issues ?? 0, icon: Flame, tone: 'text-orange-600 bg-orange-50' },
    { label: 'Pending Tickets', value: s.pending_tickets ?? 0, icon: Clock, tone: 'text-amber-600 bg-amber-50' },
    { label: 'Resolved Tickets', value: s.resolved_tickets ?? 0, icon: CheckCircle2, tone: 'text-emerald-600 bg-emerald-50' },
    { label: 'Duplicate Emails Prevented', value: s.duplicates_prevented ?? 0, icon: CopyCheck, tone: 'text-cyan-700 bg-cyan-50' },
    { label: 'SLA Breaches', value: s.sla_breaches ?? 0, icon: ShieldAlert, tone: 'text-rose-700 bg-rose-50' },
  ];

  if (loading && !stats) {
    return <div className="py-20 text-center text-sm text-slate-500">Loading live dashboard metrics...</div>;
  }

  return (
    <div className="space-y-6">
      {/* Empty Inbox Guidance Banner */}
      {(s.total_emails_received ?? 0) === 0 && (
        <div className="bg-navy-900 text-white rounded-2xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border border-slate-800 shadow-sm">
          <div>
            <h2 className="text-base font-semibold">Welcome to Smart Email Triage & Action Board</h2>
            <p className="text-xs text-slate-300 mt-1 max-w-2xl">
              Your database is ready. Load the 54-email synthetic customer-support dataset with one click or paste/upload emails in the Inbox to watch classification, threading, deduplication, and SLA escalation run live.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onLoadSamples}
              disabled={loadingSamples}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-brand-500 text-navy-950 hover:bg-cyan-400 transition"
            >
              <Sparkles className="w-4 h-4" />
              {loadingSamples ? 'Loading...' : 'LOAD SAMPLE INBOX'}
            </button>
            <button
              onClick={() => onNavigate('inbox')}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white transition"
            >
              Go to Inbox <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 8 Summary Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${card.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-2.5 text-2xl font-bold text-slate-900 tracking-tight">
                {card.value}
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Charts Grid (5 Required Charts) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 1. Emails by Category */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Emails by Category</h3>
          <p className="text-xs text-slate-500 mb-4">Classification distribution across all ingested emails</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.emails_by_category || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={3}
                >
                  {(charts.emails_by_category || []).map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Urgency Distribution */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Urgency Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Active and historical tickets by severity level</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.urgency_distribution || []} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {(charts.urgency_distribution || []).map((entry) => (
                    <Cell key={entry.name} fill={URGENCY_COLORS[entry.name] || '#0284C7'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Ticket Status Distribution */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Ticket Status Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Workflow progress across Action Board stages</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.status_distribution || []} layout="vertical" margin={{ top: 4, right: 16, left: 28, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} width={95} />
                <Tooltip />
                <Bar dataKey="value" fill="#0284C7" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 4. Email Processing Trends */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Email Processing Trends</h3>
          <p className="text-xs text-slate-500 mb-4">Inbound volume vs. tickets created & duplicates prevented over time</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={charts.processing_trends || []} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorRec" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0284C7" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#0284C7" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorDup" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="period" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area type="monotone" dataKey="received" name="Emails Received" stroke="#0284C7" fill="url(#colorRec)" strokeWidth={2} />
                <Area type="monotone" dataKey="new_tickets" name="Tickets Created" stroke="#6366F1" fillOpacity={0} strokeWidth={2} />
                <Area type="monotone" dataKey="duplicates_prevented" name="Duplicates Prevented" stroke="#06B6D4" fill="url(#colorDup)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Sentiment Distribution */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Sentiment Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">Detected customer tone across incoming emails</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.sentiment_distribution || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={76}
                  paddingAngle={4}
                >
                  {(charts.sentiment_distribution || []).map((entry) => (
                    <Cell key={entry.name} fill={SENTIMENT_COLORS[entry.name] || '#64748B'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Row: Priority Action Queue & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Priority Action Queue</h3>
              <p className="text-xs text-slate-500">Most urgent unresolved tickets sorted by SLA risk & priority score</p>
            </div>
            <button
              onClick={() => onNavigate('priority')}
              className="text-xs font-semibold text-brand-600 hover:underline flex items-center gap-1"
            >
              View All <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {queue.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">No unresolved tickets in queue.</div>
            ) : (
              queue.map((t) => (
                <div
                  key={t.id}
                  onClick={() => onOpenTicket(t.id)}
                  className="px-5 py-3.5 hover:bg-slate-50 cursor-pointer transition flex items-center justify-between gap-4"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-700">{t.ticket_code}</span>
                      <UrgencyBadge value={t.urgency} />
                      <CategoryBadge value={t.category} />
                      <StatusBadge value={t.status} />
                    </div>
                    <div className="text-sm font-medium text-slate-900 mt-1 truncate">{t.subject}</div>
                    <div className="text-xs text-slate-500 mt-0.5 truncate">
                      {t.customer_name} ({t.customer_email}) • Order: {t.order_id}
                    </div>
                  </div>
                  <div className="text-right shrink-0 space-y-1">
                    <SLABadge value={t.sla_status} />
                    <div>
                      <SLACountdown slaDeadline={t.sla_deadline} slaStatus={t.sla_status} status={t.status} />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-brand-600" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Recent Activity</h3>
              <p className="text-xs text-slate-500">Live triage, deduplication & escalation log</p>
            </div>
          </div>
          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
            {activity.length === 0 ? (
              <div className="py-12 text-center text-xs text-slate-500">No activity recorded yet.</div>
            ) : (
              activity.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onOpenTicket(item.ticket_id)}
                  className="px-4 py-3 hover:bg-slate-50 cursor-pointer transition"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-brand-700">
                      {item.ticket_code} • {item.action_type}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {formatDateTime(item.created_at)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.description}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
