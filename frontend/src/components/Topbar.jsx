import React, { useState } from 'react';
import {
  Search,
  Bell,
  Calendar,
  Sparkles,
  AlertTriangle,
  Clock,
  User,
} from 'lucide-react';

export default function Topbar({
  searchQuery,
  onSearchChange,
  onLoadSamples,
  loadingSamples,
  stats,
  onOpenTicket,
  onNavigate,
}) {
  const [notifOpen, setNotifOpen] = useState(false);

  const overdueCount = stats?.summary?.sla_breaches ?? 0;
  const approachingCount = stats?.summary?.approaching_sla ?? 0;
  const alertTickets = (stats?.priority_queue || []).filter(
    (t) => t.sla_status === 'Overdue' || t.sla_status === 'Approaching Deadline'
  );
  const totalAlerts = overdueCount + approachingCount;

  const todayFormatted = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
      <div className="flex items-center gap-4 flex-1 max-w-xl">
        <div className="hidden lg:block">
          <h1 className="text-sm font-semibold text-slate-900 whitespace-nowrap">
            Smart Email Triage & Action Board
          </h1>
        </div>
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search tickets, customers, order IDs, subjects..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-600 transition"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={onLoadSamples}
          disabled={loadingSamples}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-navy-900 text-white hover:bg-navy-800 disabled:opacity-60 transition shadow-sm"
        >
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          {loadingSamples ? 'Loading Samples...' : 'LOAD SAMPLE INBOX'}
        </button>

        <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg">
          <Calendar className="w-3.5 h-3.5 text-slate-400" />
          <span>{todayFormatted}</span>
        </div>

        <div className="relative">
          <button
            onClick={() => setNotifOpen((prev) => !prev)}
            className="relative p-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-600 transition"
            title="SLA & Escalation Notifications"
          >
            <Bell className="w-4 h-4" />
            {totalAlerts > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                {totalAlerts > 9 ? '9+' : totalAlerts}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-lg border border-slate-200 p-3 z-50">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-semibold text-slate-900">SLA Alerts ({totalAlerts})</span>
                <button
                  onClick={() => {
                    setNotifOpen(false);
                    onNavigate('sla');
                  }}
                  className="text-xs text-brand-600 hover:underline font-medium"
                >
                  Open SLA Monitor
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 mt-1">
                {alertTickets.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-500">
                    All active tickets are within SLA targets.
                  </p>
                ) : (
                  alertTickets.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => {
                        setNotifOpen(false);
                        onOpenTicket(t.id);
                      }}
                      className="w-full text-left py-2.5 px-1.5 hover:bg-slate-50 rounded-lg transition flex items-start gap-2.5"
                    >
                      {t.sla_status === 'Overdue' ? (
                        <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                      ) : (
                        <Clock className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 truncate">
                          {t.ticket_code} • {t.subject}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {t.sla_status} • {t.urgency}
                        </div>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
          <div className="w-8 h-8 rounded-full bg-brand-600 text-white flex items-center justify-center text-xs font-semibold">
            <User className="w-4 h-4" />
          </div>
          <div className="hidden sm:block leading-tight">
            <div className="text-xs font-semibold text-slate-900">Ops Lead</div>
            <div className="text-[11px] text-slate-500">Support Admin</div>
          </div>
        </div>
      </div>
    </header>
  );
}
