import React, { useEffect, useState } from 'react';
import { LayoutGrid, List, CopyCheck } from 'lucide-react';
import { api } from '../api/client';
import {
  CategoryBadge,
  SentimentBadge,
  SLABadge,
  StatusBadge,
  UrgencyBadge,
} from '../components/Badge';
import SLACountdown from '../components/SLACountdown';
import { formatDateTime } from '../utils/formatters';

const WORKFLOW_COLUMNS = ['NEW', 'DRAFT READY', 'TICKET CREATED', 'RESOLVED'];

export default function AllTicketsPage({ globalSearch, onOpenTicket, onRefreshAll }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState('board');
  const [catFilter, setCatFilter] = useState('ALL');
  const [urgFilter, setUrgFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('priority');

  const fetchTickets = async () => {
    setLoading(true);
    try {
      const data = await api.getTickets({
        search: globalSearch,
        category: catFilter,
        urgency: urgFilter,
        status: statusFilter,
        sort_by: sortBy,
      });
      setTickets(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [globalSearch, catFilter, urgFilter, statusFilter, sortBy]);

  const handleStatusChange = async (e, ticketId, nextStatus) => {
    e.stopPropagation();
    await api.updateTicketStatus(ticketId, nextStatus);
    await fetchTickets();
    onRefreshAll?.();
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Action Board & Ticket Management</h2>
          <p className="text-xs text-slate-500">Manage tickets across NEW, DRAFT READY, TICKET CREATED, and RESOLVED stages</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Categories</option>
            <option value="BUG REPORT">BUG REPORT</option>
            <option value="REFUND REQUEST">REFUND REQUEST</option>
            <option value="GENERAL INQUIRY">GENERAL INQUIRY</option>
          </select>

          <select
            value={urgFilter}
            onChange={(e) => setUrgFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Urgencies</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Statuses</option>
            {WORKFLOW_COLUMNS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="priority">Sort: Priority</option>
            <option value="sla">Sort: SLA Deadline</option>
            <option value="recent">Sort: Latest Activity</option>
          </select>

          <div className="flex rounded-lg border border-slate-200 overflow-hidden">
            <button
              onClick={() => setViewMode('board')}
              className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 ${
                viewMode === 'board' ? 'bg-navy-900 text-white' : 'bg-white text-slate-600'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Board
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 text-xs font-medium flex items-center gap-1 ${
                viewMode === 'table' ? 'bg-navy-900 text-white' : 'bg-white text-slate-600'
              }`}
            >
              <List className="w-3.5 h-3.5" /> Table
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading tickets...</div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {WORKFLOW_COLUMNS.map((colStatus) => {
            const colTickets = tickets.filter((t) => t.status === colStatus);
            return (
              <div key={colStatus} className="bg-slate-100/80 rounded-xl border border-slate-200/80 p-3 space-y-3 min-h-[420px]">
                <div className="flex items-center justify-between px-1">
                  <StatusBadge value={colStatus} />
                  <span className="text-xs font-semibold text-slate-600 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                    {colTickets.length}
                  </span>
                </div>

                <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-0.5">
                  {colTickets.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400">No tickets in {colStatus}</div>
                  ) : (
                    colTickets.map((t) => (
                      <div
                        key={t.id}
                        onClick={() => onOpenTicket(t.id)}
                        className="bg-white rounded-xl border border-slate-200 p-3.5 shadow-sm hover:shadow-md hover:border-brand-500/40 cursor-pointer transition space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-brand-700">{t.ticket_code}</span>
                          <UrgencyBadge value={t.urgency} />
                        </div>

                        <div className="text-xs font-semibold text-slate-900 line-clamp-2">{t.subject}</div>

                        <div className="flex flex-wrap gap-1.5">
                          <CategoryBadge value={t.category} />
                          <SentimentBadge value={t.sentiment} />
                        </div>

                        <div className="text-[11px] text-slate-500 flex items-center justify-between">
                          <span className="truncate">{t.customer_name}</span>
                          {t.duplicate_prevented_count > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-cyan-700 font-medium shrink-0">
                              <CopyCheck className="w-3 h-3" /> +{t.duplicate_prevented_count}
                            </span>
                          )}
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                          <SLACountdown slaDeadline={t.sla_deadline} slaStatus={t.sla_status} status={t.status} />
                          <select
                            value={t.status}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => handleStatusChange(e, t.id, e.target.value)}
                            className="text-[11px] border border-slate-200 rounded px-1.5 py-0.5 bg-slate-50"
                          >
                            {WORKFLOW_COLUMNS.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Ticket ID</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Subject</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Sentiment</th>
                <th className="py-3 px-4">Urgency</th>
                <th className="py-3 px-4">SLA Countdown</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {tickets.map((t) => (
                <tr
                  key={t.id}
                  onClick={() => onOpenTicket(t.id)}
                  className="hover:bg-slate-50 cursor-pointer transition"
                >
                  <td className="py-3 px-4 font-bold text-brand-700 whitespace-nowrap">{t.ticket_code}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-slate-900">{t.customer_name}</div>
                    <div className="text-[11px] text-slate-500">{t.order_id !== 'Not Provided' ? t.order_id : t.customer_email}</div>
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-900 max-w-xs truncate">{t.subject}</td>
                  <td className="py-3 px-4"><CategoryBadge value={t.category} /></td>
                  <td className="py-3 px-4"><SentimentBadge value={t.sentiment} /></td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <UrgencyBadge value={t.urgency} />
                      <span className="text-[11px] text-slate-500">{t.priority_score}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 space-y-1">
                    <SLABadge value={t.sla_status} />
                    <div>
                      <SLACountdown slaDeadline={t.sla_deadline} slaStatus={t.sla_status} status={t.status} />
                    </div>
                  </td>
                  <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                    <select
                      value={t.status}
                      onChange={(e) => handleStatusChange(e, t.id, e.target.value)}
                      className="px-2 py-1 text-xs border border-slate-200 rounded-md bg-white"
                    >
                      {WORKFLOW_COLUMNS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{formatDateTime(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
