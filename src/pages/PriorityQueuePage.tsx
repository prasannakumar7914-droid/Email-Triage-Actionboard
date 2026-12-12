import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import type { TicketRecord, UrgencyLevel } from '../../shared/types.ts';
import {
  api,
  categoryShortLabel,
  formatShortDateTime,
  formatSlaCountdown,
} from '../lib/api.ts';
import { CategoryIcon } from '../components/CategoryIcon.tsx';
import { PriorityBadge, SlaBadge, WorkflowStatusBadge } from '../components/Badges.tsx';

interface PriorityQueuePageProps {
  refreshTick?: number;
  onOpenTicket: (ticketId: number) => void;
  onDataChanged: () => void;
}

const URGENCY_FILTERS = ['ALL', 'CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const;

export function PriorityQueuePage({
  refreshTick = 0,
  onOpenTicket,
  onDataChanged,
}: PriorityQueuePageProps) {
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [urgencyFilter, setUrgencyFilter] = useState<string>('ALL');
  const [nowMs, setNowMs] = useState(Date.now());
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const loadQueue = async () => {
    setLoading(true);
    try {
      const res = await api.getTickets({
        urgency: urgencyFilter,
        sort: 'priority',
      });
      setTickets(res.tickets.filter((t) => t.status !== 'RESOLVED' && t.category !== 'SPAM'));
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
  }, [urgencyFilter, refreshTick]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleUrgencyChange = async (ticketId: number, urgency: UrgencyLevel) => {
    setUpdatingId(ticketId);
    try {
      await api.updateTicket(ticketId, { urgency });
      await loadQueue();
      onDataChanged();
    } finally {
      setUpdatingId(null);
    }
  };

  const handleQuickResolve = async (ticketId: number) => {
    setUpdatingId(ticketId);
    try {
      await api.updateTicketStatus(ticketId, 'RESOLVED');
      await loadQueue();
      onDataChanged();
    } finally {
      setUpdatingId(null);
    }
  };

  const overdueCount = tickets.filter((t) => t.slaStatus === 'Overdue').length;
  const criticalCount = tickets.filter((t) => t.urgency === 'CRITICAL').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Priority Queue
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Most urgent unresolved customer issues ordered automatically by priority score and SLA
            urgency.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
            {URGENCY_FILTERS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUrgencyFilter(u)}
                className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                  urgencyFilter === u
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {u === 'ALL' ? 'All Open' : u.charAt(0) + u.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadQueue}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {(overdueCount > 0 || criticalCount > 0) && (
        <div className="bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800 dark:text-red-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>
              <strong className="font-mono tabular-nums text-red-900 dark:text-red-200">
                {overdueCount}
              </strong>{' '}
              overdue SLA ticket{overdueCount === 1 ? '' : 's'} and{' '}
              <strong className="font-mono tabular-nums text-red-900 dark:text-red-200">
                {criticalCount}
              </strong>{' '}
              critical issue{criticalCount === 1 ? '' : 's'} need immediate attention.
            </span>
          </div>
          <span className="font-mono text-red-700 dark:text-red-300 tabular-nums">
            Queue depth: {tickets.length}
          </span>
        </div>
      )}

      <div className="tp-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Priority Score</th>
                <th className="py-3 px-3">Sender &amp; Classification</th>
                <th className="py-3 px-3">Issue Summary</th>
                <th className="py-3 px-3">Received</th>
                <th className="py-3 px-3">Ticket Status</th>
                <th className="py-3 px-3">SLA &amp; Urgency</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {loading ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-slate-500 dark:text-slate-400"
                  >
                    Loading priority queue...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-12 text-center text-slate-500 dark:text-slate-400"
                  >
                    No open tickets match this priority filter.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr
                    key={t.id}
                    className={`hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors ${
                      t.urgency === 'CRITICAL' ? 'bg-red-50/35 dark:bg-red-500/5' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono text-base font-bold text-slate-900 dark:text-white tabular-nums">
                        {t.priorityScore}
                      </div>
                      <div className="mt-1">
                        <PriorityBadge urgency={t.urgency} />
                      </div>
                    </td>
                    <td
                      className="py-3.5 px-3 cursor-pointer"
                      onClick={() => onOpenTicket(t.id)}
                    >
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        {t.customerName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {t.customerEmail}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 mt-1 flex items-center gap-1.5">
                        <CategoryIcon category={t.category} className="w-3.5 h-3.5" />
                        <span className="font-medium">{categoryShortLabel(t.category)}</span>
                        {t.emailCount > 1 && (
                          <span className="text-orange-600 dark:text-orange-400 font-medium">
                            · {t.emailCount} msgs
                          </span>
                        )}
                      </div>
                    </td>
                    <td
                      className="py-3.5 px-3 max-w-md cursor-pointer"
                      onClick={() => onOpenTicket(t.id)}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                          {t.ticketCode}
                        </span>
                        <span className="text-slate-400 dark:text-slate-600">·</span>
                        <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {t.subject}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {t.issueSummary}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                      {formatShortDateTime(t.createdAt)}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <WorkflowStatusBadge status={t.status} />
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap space-y-1.5">
                      <div>
                        <SlaBadge status={t.slaStatus} />
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatSlaCountdown(t.slaDeadline, t.status, nowMs)}
                      </div>
                      <select
                        aria-label={`Urgency for ${t.ticketCode}`}
                        value={t.urgency}
                        disabled={updatingId === t.id}
                        onChange={(e) =>
                          handleUrgencyChange(t.id, e.target.value as UrgencyLevel)
                        }
                        className="px-2 py-1 text-[11px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-medium text-slate-700 dark:text-slate-200"
                      >
                        <option value="CRITICAL">Critical</option>
                        <option value="HIGH">High</option>
                        <option value="MEDIUM">Medium</option>
                        <option value="LOW">Low</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => onOpenTicket(t.id)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === t.id}
                        onClick={() => handleQuickResolve(t.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-lg disabled:opacity-50 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>
                    </td>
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
