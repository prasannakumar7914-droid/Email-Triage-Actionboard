import React from 'react';
import {
  LayoutDashboard,
  Inbox,
  Flame,
  KanbanSquare,
  GitBranch,
  Timer,
  BarChart3,
  Settings,
  Zap,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'priority', label: 'Priority Queue', icon: Flame },
  { id: 'tickets', label: 'All Tickets', icon: KanbanSquare },
  { id: 'threads', label: 'Email Threads', icon: GitBranch },
  { id: 'sla', label: 'SLA Monitoring', icon: Timer },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Sidebar({ activePage, onNavigate, stats }) {
  const pendingCount = stats?.summary?.pending_tickets ?? 0;
  const criticalCount = stats?.summary?.critical_issues ?? 0;
  const slaBreaches = stats?.summary?.sla_breaches ?? 0;

  return (
    <aside className="w-64 shrink-0 bg-navy-950 text-slate-300 flex flex-col border-r border-slate-800/80 min-h-screen">
      <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800/80">
        <div className="w-9 h-9 rounded-lg bg-brand-500/15 border border-brand-500/40 flex items-center justify-center text-brand-500">
          <Zap className="w-5 h-5" />
        </div>
        <div>
          <div className="text-sm font-semibold text-white tracking-tight">TriagePulse AI</div>
          <div className="text-[11px] text-slate-400">Support Operations</div>
        </div>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          let badge = null;
          if (item.id === 'priority' && criticalCount > 0) {
            badge = (
              <span className="ml-auto px-2 py-0.5 text-[11px] font-semibold rounded-full bg-rose-500/20 text-rose-300">
                {criticalCount}
              </span>
            );
          } else if (item.id === 'tickets' && pendingCount > 0) {
            badge = (
              <span className="ml-auto px-2 py-0.5 text-[11px] font-medium rounded-full bg-slate-800 text-slate-300">
                {pendingCount}
              </span>
            );
          } else if (item.id === 'sla' && slaBreaches > 0) {
            badge = (
              <span className="ml-auto px-2 py-0.5 text-[11px] font-semibold rounded-full bg-rose-500/20 text-rose-300">
                {slaBreaches}
              </span>
            );
          }

          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-brand-600/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
              <span>{item.label}</span>
              {badge}
            </button>
          );
        })}
      </nav>

      <div className="p-4 m-3 rounded-xl bg-navy-900 border border-slate-800">
        <div className="text-xs font-medium text-slate-300">Local NLP Engine Active</div>
        <div className="text-[11px] text-slate-400 mt-1 leading-relaxed">
          TF-IDF + Cosine Threading + Deterministic SLA Guardrails
        </div>
        <div className="mt-2.5 flex items-center gap-2 text-[11px] text-emerald-400">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          SQLite Persistence Connected
        </div>
      </div>
    </aside>
  );
}
