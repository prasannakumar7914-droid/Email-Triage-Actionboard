import React, { useEffect, useState } from 'react';
import { Flame, AlertTriangle, CheckCircle2, ArrowUpRight } from 'lucide-react';
import { api } from '../api/client';
import {
  CategoryBadge,
  SentimentBadge,
  SLABadge,
  StatusBadge,
  UrgencyBadge,
} from '../components/Badge';
import SLACountdown from '../components/SLACountdown';

export default function PriorityQueuePage({ globalSearch, onOpenTicket, onRefreshAll }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);

  const loadQueue = async () => {
    setLoading(true);
    try {
      const data = await api.getTickets({ search: globalSearch, sort_by: 'priority' });
      setTickets(data.filter((t) => t.status !== 'RESOLVED'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
  }, [globalSearch]);

  const handleResolve = async (e, id) => {
    e.stopPropagation();
    await api.updateTicketStatus(id, 'RESOLVED');
    await loadQueue();
    onRefreshAll?.();
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Automated Priority Queue</h2>
            <p className="text-xs text-slate-500">
              Unresolved tickets ranked automatically by SLA breaches, urgency tier, and priority score
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 font-semibold border border-rose-200">
            {tickets.filter((t) => t.urgency === 'CRITICAL' || t.sla_status === 'Overdue').length} Critical / Overdue
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-medium">
            {tickets.length} Total Unresolved
          </span>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">Ranking priority queue...</div>
      ) : tickets.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          No unresolved tickets in the priority queue.
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t, index) => {
            const highlight = t.sla_status === 'Overdue' || t.urgency === 'CRITICAL';
            return (
              <div
                key={t.id}
                onClick={() => onOpenTicket(t.id)}
                className={`bg-white rounded-xl border p-4 shadow-sm hover:shadow-md cursor-pointer transition flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  highlight ? 'border-rose-300 ring-1 ring-rose-500/10' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start gap-4 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    #{index + 1}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-brand-700">{t.ticket_code}</span>
                      <UrgencyBadge value={t.urgency} />
                      <CategoryBadge value={t.category} />
                      <SentimentBadge value={t.sentiment} />
                      <StatusBadge value={t.status} />
                      {t.sla_escalated && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                          <AlertTriangle className="w-3 h-3" /> Auto-Escalated
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 mt-1.5">{t.subject}</h3>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{t.issue_summary}</p>
                    <div className="text-[11px] text-slate-500 mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                      <span>Customer: <strong>{t.customer_name}</strong> ({t.customer_email})</span>
                      <span>Order: <strong>{t.order_id}</strong></span>
                      <span>Score: <strong>{t.priority_score}/100</strong></span>
                      <span>Reason: {t.urgency_reason}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between lg:flex-col lg:items-end gap-2 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                  <div className="flex items-center gap-2">
                    <SLABadge value={t.sla_status} />
                    <SLACountdown slaDeadline={t.sla_deadline} slaStatus={t.sla_status} status={t.status} />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={(e) => handleResolve(e, t.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                    </button>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700">
                      Open <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
