import React, { useEffect, useState } from 'react';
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
  urgencyTextColor,
} from '../lib/api.ts';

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
    mode: 'overdue' | 'approaching' = 'overdue'
  ) => {
    setSimulatingId(ticketId);
    try {
      await api.simulateSlaBreach(ticketId, mode);
      await loadSla();
      onDataChanged();
      setToast(
        mode === 'approaching'
          ? `${ticketCode} crossed 80%+ SLA elapsed threshold and was auto-escalated before breach.`
          : `${ticketCode} exceeded SLA deadline and was auto-escalated.`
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-white">
            SLA Monitoring &amp; Automatic Escalation
          </h2>
          <p className="text-sm text-gray-300 mt-0.5">
            Real server-timestamp deadline tracking (survives browser refreshes) with 80% warning
            alerts and automatic overdue escalation.
          </p>
        </div>
        <button
          type="button"
          onClick={loadSla}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white liquid-glass border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Recalculate SLA Now
        </button>
      </div>

      {toast && (
        <div className="p-3 bg-red-950/50 border border-red-500/30 rounded-lg text-xs font-medium text-red-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Visual Status Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs font-medium text-emerald-400">Within SLA (Green)</div>
          <div className="text-2xl font-mono font-semibold text-emerald-400 mt-1 tabular-nums">
            {summary.withinSla}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">Healthy remaining window</div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs font-medium text-amber-400">Approaching Deadline (Yellow)</div>
          <div className="text-2xl font-mono font-semibold text-amber-400 mt-1 tabular-nums">
            {summary.approachingDeadline}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">80%+ SLA duration elapsed</div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs font-medium text-red-400">Overdue (Red)</div>
          <div className="text-2xl font-mono font-semibold text-red-400 mt-1 tabular-nums">
            {summary.overdue}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">Deadline exceeded</div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs font-medium text-gray-300">Auto-Escalated</div>
          <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
            {summary.escalatedTotal}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">Priority automatically raised</div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs font-medium text-gray-400">Resolved</div>
          <div className="text-2xl font-mono font-semibold text-gray-300 mt-1 tabular-nums">
            {summary.resolved}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">SLA clocks stopped</div>
        </div>
      </div>

      {/* Active SLA Policies Reference Strip */}
      <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h3 className="text-xs font-medium text-white">Active SLA Target Policies</h3>
          <span className="text-xs text-gray-400">Configurable in Settings</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
          {configs.map((c) => (
            <div key={c.ruleKey} className="bg-black border border-white/15 rounded-lg p-3">
              <div className="font-medium text-white truncate">{c.label}</div>
              <div className="font-mono text-base font-semibold text-white mt-1 tabular-nums">
                {c.durationHours}h
              </div>
              <div className="text-[11px] text-gray-400 mt-0.5 tabular-nums">
                Warn at {c.warningThresholdPct}% · {c.autoEscalate ? 'Auto-escalate' : 'Manual'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live SLA Countdown Table */}
      <section className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/15 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-medium text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-gray-400" />
            Live Ticket SLA Clocks ({filteredTickets.length})
          </h3>
          <div className="flex flex-wrap items-center gap-1 p-1 bg-white/5 border border-white/15 rounded-lg">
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
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-white text-black'
                    : 'text-gray-300 hover:text-white'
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
              <tr className="border-b border-white/10 bg-white/[0.02] text-xs font-medium text-gray-400">
                <th className="py-2.5 px-4">Ticket</th>
                <th className="py-2.5 px-3">Customer &amp; Subject</th>
                <th className="py-2.5 px-3">Policy / Urgency</th>
                <th className="py-2.5 px-3">SLA Progress</th>
                <th className="py-2.5 px-3">Countdown</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10 text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-400">
                    Evaluating SLA deadlines...
                  </td>
                </tr>
              ) : filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-gray-400">
                    No tickets in this SLA state.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((t) => (
                  <tr key={t.id} className="hover:bg-white/5 transition-colors">
                    <td
                      className="py-3 px-4 font-mono font-semibold text-white whitespace-nowrap cursor-pointer"
                      onClick={() => onOpenTicket(t.id)}
                    >
                      {t.ticketCode}
                      {t.isEscalated && (
                        <div className="text-[11px] font-sans text-red-400 font-semibold">
                          Escalated
                        </div>
                      )}
                    </td>
                    <td
                      className="py-3 px-3 max-w-xs cursor-pointer"
                      onClick={() => onOpenTicket(t.id)}
                    >
                      <div className="font-medium text-white truncate">{t.subject}</div>
                      <div className="text-gray-400 truncate mt-0.5">
                        {t.customerName} · {categoryShortLabel(t.category)} · {t.status}
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono text-gray-200 tabular-nums">{t.slaHours}h SLA</div>
                      <div className={urgencyTextColor(t.urgency)}>{t.urgency}</div>
                    </td>
                    <td className="py-3 px-3 min-w-[160px]">
                      <div className="flex items-center justify-between text-[11px] mb-1">
                        <span className={slaTextColor(t.slaStatus)}>{t.slaStatus}</span>
                        <span className="font-mono text-gray-400 tabular-nums">
                          {Math.min(100, t.elapsedPct)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${
                            t.slaStatus === 'Overdue'
                              ? 'bg-red-500'
                              : t.slaStatus === 'Approaching Deadline'
                                ? 'bg-amber-400'
                                : t.slaStatus === 'Resolved'
                                  ? 'bg-gray-500'
                                  : 'bg-emerald-400'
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
                      <div className="font-mono text-[11px] text-gray-500 tabular-nums">
                        Due {formatShortDateTime(t.slaDeadline)}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {t.status !== 'RESOLVED' && t.slaStatus === 'Within SLA' && (
                        <button
                          type="button"
                          disabled={simulatingId === t.id}
                          onClick={() => handleSimulateBreach(t.id, t.ticketCode, 'approaching')}
                          className="px-2.5 py-1 text-[11px] font-medium text-amber-300 border border-amber-400/30 bg-amber-950/40 rounded hover:bg-amber-950/80 disabled:opacity-50 cursor-pointer"
                        >
                          Simulate Approaching
                        </button>
                      )}
                      {t.status !== 'RESOLVED' && t.slaStatus !== 'Overdue' && (
                        <button
                          type="button"
                          disabled={simulatingId === t.id}
                          onClick={() => handleSimulateBreach(t.id, t.ticketCode, 'overdue')}
                          className="px-2.5 py-1 text-[11px] font-medium text-red-300 border border-red-400/30 bg-red-950/40 rounded hover:bg-red-950/80 disabled:opacity-50 cursor-pointer"
                        >
                          Simulate Breach
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onOpenTicket(t.id)}
                        className="px-2.5 py-1 text-[11px] font-medium text-white border border-white/20 rounded hover:bg-white hover:text-black transition-colors cursor-pointer"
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
      <section className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/15">
          <h3 className="text-sm font-medium text-white flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-red-400" />
            Escalation &amp; Warning Log
          </h3>
        </div>
        <div className="divide-y divide-white/10">
          {events.length === 0 ? (
            <div className="p-6 text-xs text-gray-400 text-center flex items-center justify-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              No SLA breaches or escalation alerts recorded yet.
            </div>
          ) : (
            events.map((ev) => (
              <div
                key={ev.id}
                onClick={() => onOpenTicket(ev.ticketId)}
                className="px-5 py-3 hover:bg-white/5 cursor-pointer flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-white">{ev.ticketCode}</span>
                  <span className="text-gray-500 mx-1.5">·</span>
                  <span
                    className={
                      ev.eventType === 'SLA_ESCALATED'
                        ? 'text-red-400 font-semibold'
                        : 'text-amber-400 font-semibold'
                    }
                  >
                    {ev.eventType === 'SLA_ESCALATED'
                      ? 'Overdue Auto-Escalated'
                      : ev.eventType === 'SLA_APPROACHING_ESCALATED'
                        ? 'Approaching Breach Auto-Escalated'
                        : 'Deadline Warning'}
                  </span>
                  <div className="text-gray-300 mt-0.5">{ev.description}</div>
                </div>
                <span className="font-mono text-gray-500 tabular-nums shrink-0">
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
