import React, { useEffect, useState } from 'react';
import { ArrowRight, Kanban, List, Mail, Search } from 'lucide-react';
import type { TicketRecord, TicketStatus } from '../../shared/types.ts';
import {
  api,
  categoryShortLabel,
  formatShortDateTime,
  formatSlaCountdown,
  sentimentTextColor,
  slaTextColor,
  urgencyTextColor,
} from '../lib/api.ts';
import { CategoryIcon } from '../components/CategoryIcon.tsx';

interface TicketsPageProps {
  refreshTick?: number;
  initialSearch?: string;
  onOpenTicket: (ticketId: number) => void;
  onDataChanged: () => void;
}

const BOARD_COLUMNS: Array<{ status: TicketStatus; title: string; subtitle: string }> = [
  { status: 'NEW', title: 'New', subtitle: 'Freshly triaged inbound tickets' },
  { status: 'DRAFT READY', title: 'Draft Ready', subtitle: 'Reply drafted for operator review' },
  { status: 'TICKET CREATED', title: 'Ticket Created', subtitle: 'Active engineering / billing work' },
  { status: 'RESOLVED', title: 'Resolved', subtitle: 'Completed customer resolutions' },
];

export function TicketsPage({
  refreshTick = 0,
  initialSearch = '',
  onOpenTicket,
  onDataChanged,
}: TicketsPageProps) {
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [tickets, setTickets] = useState<TicketRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(initialSearch);
  const [category, setCategory] = useState('ALL');
  const [urgency, setUrgency] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sort, setSort] = useState('priority');
  const [movingId, setMovingId] = useState<number | null>(null);
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [dragOverStatus, setDragOverStatus] = useState<TicketStatus | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const loadTickets = async (searchOverride?: string) => {
    setLoading(true);
    try {
      const res = await api.getTickets({
        category,
        urgency,
        status: statusFilter,
        search: searchOverride !== undefined ? searchOverride : search,
        sort,
      });
      setTickets(res.tickets);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSearch(initialSearch);
    loadTickets(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    loadTickets();
  }, [category, urgency, statusFilter, sort, refreshTick]);

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const handleStatusMove = async (ticketId: number, nextStatus: TicketStatus) => {
    setMovingId(ticketId);
    try {
      await api.updateTicketStatus(ticketId, nextStatus);
      await loadTickets();
      onDataChanged();
    } finally {
      setMovingId(null);
    }
  };

  const nextStatusFor = (current: TicketStatus): TicketStatus | null => {
    if (current === 'NEW') return 'DRAFT READY';
    if (current === 'DRAFT READY') return 'TICKET CREATED';
    if (current === 'TICKET CREATED') return 'RESOLVED';
    return null;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-white">
            Action Board &amp; Ticket Management
          </h2>
          <p className="text-sm text-gray-300 mt-0.5">
            Track and move customer issues across New, Draft Ready, Ticket Created, and Resolved
            stages.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/15 rounded-lg">
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'board' ? 'bg-white text-black' : 'text-gray-300 hover:text-white'
            }`}
          >
            <Kanban className="w-3.5 h-3.5" />
            Action Board
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              viewMode === 'table' ? 'bg-white text-black' : 'text-gray-300 hover:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Table View
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-zinc-950 border border-white/15 rounded-xl p-3.5 flex flex-wrap items-center gap-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadTickets();
          }}
          className="relative flex-1 min-w-[220px]"
        >
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ticket ID, customer, subject, order ID..."
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-zinc-900 border border-white/20 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-white"
          />
        </form>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="px-3 py-1.5 text-xs bg-zinc-900 border border-white/20 rounded-lg text-white"
        >
          <option value="ALL">All Categories</option>
          <option value="BUG REPORT">Bug Report</option>
          <option value="REFUND REQUEST">Refund Request</option>
          <option value="GENERAL INQUIRY">General Inquiry</option>
          <option value="SPAM">Spam</option>
        </select>

        <select
          value={urgency}
          onChange={(e) => setUrgency(e.target.value)}
          className="px-3 py-1.5 text-xs bg-zinc-900 border border-white/20 rounded-lg text-white"
        >
          <option value="ALL">All Urgencies</option>
          <option value="CRITICAL">Critical</option>
          <option value="HIGH">High</option>
          <option value="MEDIUM">Medium</option>
          <option value="LOW">Low</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-1.5 text-xs bg-zinc-900 border border-white/20 rounded-lg text-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="NEW">New</option>
          <option value="DRAFT READY">Draft Ready</option>
          <option value="TICKET CREATED">Ticket Created</option>
          <option value="RESOLVED">Resolved</option>
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-1.5 text-xs bg-zinc-900 border border-white/20 rounded-lg text-white"
        >
          <option value="priority">Sort: Priority &amp; SLA</option>
          <option value="sla">Sort: Earliest SLA Deadline</option>
          <option value="newest">Sort: Newest Created</option>
          <option value="updated">Sort: Recently Updated</option>
        </select>

        <button
          type="button"
          onClick={() => loadTickets()}
          className="px-3.5 py-1.5 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-lg cursor-pointer"
        >
          Apply
        </button>
      </div>

      {viewMode === 'board' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {BOARD_COLUMNS.map((col) => {
            const colTickets = tickets.filter((t) => t.status === col.status);
            const isDropTarget = dragOverStatus === col.status;
            return (
              <div
                key={col.status}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverStatus !== col.status) setDragOverStatus(col.status);
                }}
                onDragLeave={() => {
                  if (dragOverStatus === col.status) setDragOverStatus(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStatus(null);
                  const rawId = e.dataTransfer.getData('text/plain');
                  const ticketId = draggingId ?? Number(rawId);
                  setDraggingId(null);
                  if (!ticketId) return;
                  const draggedTicket = tickets.find((item) => item.id === ticketId);
                  if (draggedTicket && draggedTicket.status !== col.status) {
                    handleStatusMove(ticketId, col.status);
                  }
                }}
                className={`bg-zinc-950/70 border rounded-xl flex flex-col max-h-[760px] transition-colors ${
                  isDropTarget ? 'border-white bg-white/[0.04]' : 'border-white/15'
                }`}
              >
                <div className="px-4 py-3 border-b border-white/15 flex items-center justify-between gap-2 bg-zinc-950 rounded-t-xl">
                  <div>
                    <h3 className="text-sm font-medium text-white">{col.title}</h3>
                    <p className="text-[11px] text-gray-400">{col.subtitle}</p>
                  </div>
                  <span className="font-mono text-xs font-semibold text-gray-300 tabular-nums">
                    {colTickets.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2.5 overflow-y-auto flex-1">
                  {loading ? (
                    <div className="p-4 text-xs text-gray-400 text-center">Loading...</div>
                  ) : colTickets.length === 0 ? (
                    <div className="p-6 text-xs text-gray-500 text-center">
                      Drop ticket here or move from previous stage
                    </div>
                  ) : (
                    colTickets.map((t) => {
                      const nextSt = nextStatusFor(t.status);
                      return (
                        <article
                          key={t.id}
                          draggable
                          onDragStart={(e) => {
                            setDraggingId(t.id);
                            e.dataTransfer.setData('text/plain', String(t.id));
                            e.dataTransfer.effectAllowed = 'move';
                          }}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverStatus(null);
                          }}
                          className={`bg-black border border-white/15 rounded-lg p-3.5 hover:border-white/35 transition-colors flex flex-col gap-2 cursor-grab active:cursor-grabbing ${
                            draggingId === t.id ? 'opacity-50' : ''
                          }`}
                        >
                          <div
                            className="cursor-pointer space-y-1.5"
                            onClick={() => onOpenTicket(t.id)}
                          >
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono font-semibold text-white">
                                {t.ticketCode}
                              </span>
                              <span
                                className={`font-mono tabular-nums ${urgencyTextColor(t.urgency)}`}
                              >
                                {t.urgency} · {t.priorityScore}
                              </span>
                            </div>

                            <h4 className="text-xs font-medium text-white line-clamp-2 leading-snug">
                              {t.subject}
                            </h4>

                            <div className="text-[11px] text-gray-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <span className="font-medium text-gray-200">{t.customerName}</span>
                              <span>·</span>
                              <span className="inline-flex items-center gap-1">
                                <CategoryIcon category={t.category} className="w-3 h-3" />
                                {categoryShortLabel(t.category)} ({t.confidence}%)
                              </span>
                              <span>·</span>
                              <span className={sentimentTextColor(t.sentiment)}>{t.sentiment}</span>
                            </div>

                            {t.reasoningTags[0] && (
                              <div className="text-[11px] text-gray-500 truncate">
                                Signal: {t.reasoningTags[0]}
                              </div>
                            )}

                            {t.emailCount > 1 && (
                              <div className="text-[11px] text-gray-300 flex items-center gap-1">
                                <Mail className="w-3 h-3" />
                                <span>
                                  {t.emailCount} emails in thread ({t.duplicateCount} merged)
                                </span>
                              </div>
                            )}

                            <div className="pt-1.5 border-t border-white/10 flex items-center justify-between text-[11px]">
                              <span className={slaTextColor(t.slaStatus)}>{t.slaStatus}</span>
                              <span className="font-mono text-gray-400 tabular-nums">
                                {formatSlaCountdown(t.slaDeadline, t.status, nowMs)}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1">
                            <button
                              type="button"
                              onClick={() => onOpenTicket(t.id)}
                              className="text-[11px] font-medium text-gray-400 hover:text-white cursor-pointer"
                            >
                              Open Details
                            </button>
                            {nextSt && (
                              <button
                                type="button"
                                disabled={movingId === t.id}
                                onClick={() => handleStatusMove(t.id, nextSt)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-white hover:text-gray-300 disabled:opacity-50 cursor-pointer"
                              >
                                Move to{' '}
                                {nextSt === 'TICKET CREATED'
                                  ? 'Created'
                                  : nextSt === 'DRAFT READY'
                                    ? 'Draft'
                                    : 'Resolved'}
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-xs font-medium text-gray-400">
                  <th className="py-2.5 px-4">Ticket ID</th>
                  <th className="py-2.5 px-3">Customer</th>
                  <th className="py-2.5 px-3">Subject</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Sentiment</th>
                  <th className="py-2.5 px-3">Urgency / Score</th>
                  <th className="py-2.5 px-3">SLA Countdown</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-xs">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-gray-400">
                      Loading tickets...
                    </td>
                  </tr>
                ) : tickets.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-10 text-center text-gray-400">
                      No tickets match the current filters.
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => onOpenTicket(t.id)}
                      className="hover:bg-white/5 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-white whitespace-nowrap">
                        {t.ticketCode}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-white">{t.customerName}</div>
                        <div className="font-mono text-[11px] text-gray-400">{t.orderId}</div>
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="font-medium text-white truncate">{t.subject}</div>
                        <div className="text-[11px] text-gray-400">
                          {t.emailCount} email{t.emailCount === 1 ? '' : 's'}
                          {t.duplicateCount > 0 ? ` · ${t.duplicateCount} dup prevented` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-gray-300">
                        <span className="inline-flex items-center gap-1.5">
                          <CategoryIcon category={t.category} />
                          {categoryShortLabel(t.category)}
                        </span>
                      </td>
                      <td className={`py-3 px-3 whitespace-nowrap ${sentimentTextColor(t.sentiment)}`}>
                        {t.sentiment}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={urgencyTextColor(t.urgency)}>{t.urgency}</span>
                        <span className="font-mono text-gray-400 ml-1.5 tabular-nums">
                          ({t.priorityScore})
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className={slaTextColor(t.slaStatus)}>{t.slaStatus}</div>
                        <div className="font-mono text-[11px] text-gray-400 tabular-nums">
                          {formatSlaCountdown(t.slaDeadline, t.status, nowMs)}
                        </div>
                      </td>
                      <td
                        className="py-3 px-3 whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Status for ${t.ticketCode}`}
                          value={t.status}
                          disabled={movingId === t.id}
                          onChange={(e) =>
                            handleStatusMove(t.id, e.target.value as TicketStatus)
                          }
                          className="px-2 py-1 text-xs bg-zinc-900 border border-white/20 rounded text-white font-medium"
                        >
                          <option value="NEW">NEW</option>
                          <option value="DRAFT READY">DRAFT READY</option>
                          <option value="TICKET CREATED">TICKET CREATED</option>
                          <option value="RESOLVED">RESOLVED</option>
                        </select>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-gray-400 whitespace-nowrap tabular-nums">
                        {formatShortDateTime(t.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
