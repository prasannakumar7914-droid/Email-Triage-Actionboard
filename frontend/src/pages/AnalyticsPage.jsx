import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { api } from '../api/client';
import { formatDateTime } from '../utils/formatters';

const COLORS = ['#0284C7', '#06B6D4', '#6366F1', '#94A3B8'];
const SENT_COLORS = { Positive: '#10B981', Negative: '#EF4444', Neutral: '#64748B' };

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getAnalytics().then(setData).finally(() => setLoading(false));
  }, []);

  if (loading || !data) {
    return <div className="py-16 text-center text-sm text-slate-500">Calculating real-time analytics...</div>;
  }

  const k = data.kpis;
  const kpiCards = [
    { label: 'Total Emails Processed', value: k.total_emails_processed },
    { label: 'Ticket Resolution Rate', value: `${k.resolution_rate_pct}%` },
    { label: 'Average Ticket Age', value: `${k.avg_ticket_age_hours}h` },
    { label: 'SLA Breach Percentage', value: `${k.sla_breach_pct}%` },
    { label: 'Duplicates Prevented', value: `${k.duplicates_prevented} (${k.dedup_savings_pct}%)` },
    { label: 'Spam Filtered', value: k.spam_filtered },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpiCards.map((c) => (
          <div key={c.label} className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            <div className="text-[11px] font-medium text-slate-500">{c.label}</div>
            <div className="text-xl font-bold text-slate-900 mt-1.5">{c.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Category Distribution</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.charts.emails_by_category} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75}>
                  {data.charts.emails_by_category.map((e, i) => (
                    <Cell key={e.name} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Urgency Distribution</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.urgency_distribution} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0284C7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Sentiment Distribution</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.charts.sentiment_distribution} dataKey="value" nameKey="name" innerRadius={45} outerRadius={75}>
                  {data.charts.sentiment_distribution.map((e) => (
                    <Cell key={e.name} fill={SENT_COLORS[e.name] || '#64748B'} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Category Breakdown Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Category Operations Breakdown</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Total Tickets</th>
                <th className="py-3 px-4">Resolved</th>
                <th className="py-3 px-4">Pending</th>
                <th className="py-3 px-4">SLA Overdue</th>
                <th className="py-3 px-4">Duplicates Prevented</th>
                <th className="py-3 px-4">Avg Priority Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.category_breakdown.map((row) => (
                <tr key={row.category} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-semibold text-slate-900">{row.category}</td>
                  <td className="py-3 px-4">{row.tickets}</td>
                  <td className="py-3 px-4 text-emerald-700 font-medium">{row.resolved}</td>
                  <td className="py-3 px-4">{row.pending}</td>
                  <td className="py-3 px-4 text-rose-700 font-medium">{row.overdue}</td>
                  <td className="py-3 px-4 text-cyan-700 font-medium">{row.duplicates_prevented}</td>
                  <td className="py-3 px-4">{row.avg_priority_score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Duplicate Prevention History */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Duplicate Prevention & Merged Emails Audit</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Sender</th>
                <th className="py-3 px-4">Merged Into Ticket</th>
                <th className="py-3 px-4">Similarity</th>
                <th className="py-3 px-4">Match Reason</th>
                <th className="py-3 px-4">Received</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.merged_emails.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">No merged duplicate emails yet.</td>
                </tr>
              ) : (
                data.merged_emails.map((m) => (
                  <tr key={m.email_id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">{m.subject}</td>
                    <td className="py-3 px-4 text-slate-600">{m.sender_email}</td>
                    <td className="py-3 px-4 font-bold text-brand-700">{m.ticket_code}</td>
                    <td className="py-3 px-4">{Math.round(m.similarity_score * 100)}%</td>
                    <td className="py-3 px-4 text-slate-600">{m.match_reason}</td>
                    <td className="py-3 px-4 text-slate-500">{formatDateTime(m.received_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
