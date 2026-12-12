import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, RefreshCw } from 'lucide-react';
import type { TicketRecord, UrgencyLevel } from '../../shared/types.ts';
import {
  api,
  categoryShortLabel,
  formatSlaCountdown,
  sentimentTextColor,
  slaTextColor,
  urgencyTextColor,
} from '../lib/api.ts';
import { CategoryIcon } from '../components/CategoryIcon.tsx';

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
          <h2 className="text-xl font-medium tracking-tight text-white">Priority Action Queue</h2>
          <p className="text-sm text-gray-300 mt-0.5">
            Unresolved tickets automatically ordered by SLA breach status, escalation, and priority
            score.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/15 rounded-lg">
            {URGENCY_FILTERS.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => setUrgencyFilter(u)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  urgencyFilter === u ? 'bg-white text-black' : 'text-gray-300 hover:text-white'
                }`}
              >
                {u === 'ALL' ? 'All Open' : u}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={loadQueue}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white liquid-glass border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {(overdueCount > 0 || criticalCount > 0) && (
        <div className="bg-red-950/40 border border-red-500/30 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>
              <strong className="font-mono tabular-nums text-white">{overdueCount}</strong> overdue
              SLA ticket{overdueCount === 1 ? '' : 's'} and{' '}
              <strong className="font-mono tabular-nums text-white">{criticalCount}</strong>{' '}
              critical issue{criticalCount === 1 ? '' : 's'} require immediate operator attention.
            </span>
          </div>
          <span className="font-mono text-red-300 tabular-nums">
            Queue depth: {tickets.length}
          </span>
        </div>
      )}

      <div className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.02] text-xs font-medium text-gray-400">
                <th className="py-3 px-4">Score</th>
                <th className="py-3 px-3">Ticket &amp; Customer</th>
                <th className="py-3 px-3">Issue &amp; Priority Rationale</th>
                <th className="py-3 px-3">Urgency Override</th>
                <th className="py-3 px-3">SLA Countdown</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400">
                    Loading priority queue...
                  </td>
                </tr>
              ) : tickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-gray-400">
                    No open tickets match this priority filter.
                  </td>
                </tr>
              ) : (
                tickets.map((t) => (
                  <tr key={t.id} className="hover:bg-white/5 transition-colors">
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono text-base font-semibold text-white tabular-nums">
                        {t.priorityScore}
                      </div>
                      <div className={`text-[11px] ${urgencyTextColor(t.urgency)}`}>{t.urgency}</div>
                    </td>
                    <td
                      className="py-3.5 px-3 cursor-pointer"
                      onClick={() => onOpenTicket(t.id)}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-white">{t.ticketCode}</span>
                        <span className="text-gray-500">·</span>
                        <span className="text-gray-300">{t.status}</span>
                      </div>
                      <div className="font-medium text-white mt-0.5">{t.customerName}</div>
                      <div className="text-gray-400 mt-0.5 flex items-center gap-1.5">
                        <CategoryIcon category={t.category} className="w-3 h-3" />
                        <span>
                          {categoryShortLabel(t.category)} ·{' '}
                          <span className={sentimentTextColor(t.sentiment)}>{t.sentiment}</span>
                          {t.emailCount > 1 ? ` · ${t.emailCount} thread msgs` : ''}
                        </span>
                      </div>
                    </td>
                    <td
                      className="py-3.5 px-3 max-w-md cursor-pointer"
                      onClick={() => onOpenTicket(t.id)}
                    >
                      <div className="font-medium text-white truncate">{t.subject}</div>
                      <div className="text-gray-300 mt-0.5 line-clamp-2">{t.urgencyReason}</div>
                      <div className="text-gray-500 mt-0.5 font-mono">
                        Queue: {t.routingQueue}
                        {t.orderId !== 'Not Provided' ? ` · ${t.orderId}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <select
                        aria-label={`Urgency for ${t.ticketCode}`}
                        value={t.urgency}
                        disabled={updatingId === t.id}
                        onChange={(e) =>
                          handleUrgencyChange(t.id, e.target.value as UrgencyLevel)
                        }
                        className="px-2.5 py-1.5 text-xs bg-zinc-900 border border-white/20 rounded-md font-medium text-white"
                      >
                        <option value="CRITICAL">CRITICAL</option>
                        <option value="HIGH">HIGH</option>
                        <option value="MEDIUM">MEDIUM</option>
                        <option value="LOW">LOW</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <div className={slaTextColor(t.slaStatus)}>{t.slaStatus}</div>
                      <div className="font-mono text-[11px] text-gray-400 tabular-nums mt-0.5">
                        {formatSlaCountdown(t.slaDeadline, t.status, nowMs)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        type="button"
                        onClick={() => onOpenTicket(t.id)}
                        className="px-3 py-1.5 text-xs font-medium text-white border border-white/20 rounded-md hover:bg-white hover:text-black transition-colors cursor-pointer"
                      >
                        Inspect
                      </button>
                      <button
                        type="button"
                        disabled={updatingId === t.id}
                        onClick={() => handleQuickResolve(t.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-md disabled:opacity-50 cursor-pointer"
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
