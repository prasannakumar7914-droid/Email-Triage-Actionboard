import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Clock,
  Flame,
  Inbox,
  Kanban,
  LayoutDashboard,
  MailCheck,
  Menu,
  MessagesSquare,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type { TicketRecord } from '../../shared/types.ts';
import { useTheme } from '../context/ThemeContext.tsx';

export type NavSection =
  | 'dashboard'
  | 'inbox'
  | 'priority-queue'
  | 'tickets'
  | 'threads'
  | 'sla'
  | 'analytics'
  | 'settings';

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  globalSearch: string;
  onGlobalSearchChange: (value: string) => void;
  onGlobalSearchSubmit: () => void;
  alertTickets: TicketRecord[];
  onOpenTicket: (ticketId: number) => void;
  onQuickIngest: () => void;
  counts: {
    inboxTotal: number;
    urgentPending: number;
    openTickets: number;
    slaBreaches: number;
    manualReview: number;
  };
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'priority-queue', label: 'Priority Queue', icon: Flame },
  { id: 'tickets', label: 'All Tickets', icon: Kanban },
  { id: 'threads', label: 'Email Threads', icon: MessagesSquare },
  { id: 'sla', label: 'SLA Monitoring', icon: Clock },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  inbox: 'Inbox',
  'priority-queue': 'Priority Queue',
  tickets: 'All Tickets',
  threads: 'Email Threads',
  sla: 'SLA Monitoring',
  analytics: 'Analytics',
  settings: 'Settings',
};

export function Layout({
  activeSection,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  alertTickets,
  onOpenTicket,
  onQuickIngest,
  counts,
  children,
}: LayoutProps) {
  const { isDark, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const getCounter = (id: NavSection): number | null => {
    if (id === 'inbox' && counts.inboxTotal > 0) return counts.inboxTotal;
    if (id === 'priority-queue' && counts.urgentPending > 0) return counts.urgentPending;
    if (id === 'tickets' && counts.openTickets > 0) return counts.openTickets;
    if (id === 'sla' && counts.slaBreaches > 0) return counts.slaBreaches;
    if (id === 'threads' && counts.manualReview > 0) return counts.manualReview;
    return null;
  };

  const renderNavList = () => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Sidebar Navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive = activeSection === item.id;
        const count = getCounter(item.id);
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              onNavigate(item.id);
              setMobileOpen(false);
            }}
            className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              isActive
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300'
                : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive
                    ? 'text-orange-500 dark:text-orange-400'
                    : 'text-slate-400 dark:text-slate-500'
                }`}
              />
              <span className="truncate">{item.label}</span>
            </span>
            {count !== null && (
              <span
                className={`font-mono text-xs tabular-nums shrink-0 px-1.5 py-0.5 rounded-md ${
                  item.id === 'sla' && counts.slaBreaches > 0
                    ? 'bg-red-50 text-red-600 dark:bg-red-500/20 dark:text-red-300 font-semibold'
                    : isActive
                      ? 'bg-blue-100/80 text-blue-700 dark:bg-blue-500/25 dark:text-blue-200 font-semibold'
                      : 'text-slate-400 dark:text-slate-500'
                }`}
              >
                {count}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-[#f8fafc] dark:bg-[#0b1120] text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Crisp White Light-Mode / Deep Navy Dark-Mode Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 transition-colors duration-200">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <MailCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              Triage<span className="text-blue-600 dark:text-blue-400">Pulse</span>{' '}
              <span className="text-orange-500 dark:text-orange-400">AI</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Smart Email Triage &amp; Board
            </div>
          </div>
        </div>

        {renderNavList()}

        <div className="p-4 border-t border-slate-200 dark:border-slate-800">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 px-3.5 py-3 text-xs">
            <div className="font-semibold text-slate-800 dark:text-slate-100">
              AI Triage Engine
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              Live classification, duplicate thread merging &amp; SLA countdowns.
            </p>
          </div>
        </div>
      </aside>

      {/* Responsive Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[82vw] bg-white dark:bg-[#111827] border-r border-slate-200 dark:border-slate-800 flex flex-col z-10 shadow-xl">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center">
                  <MailCheck className="w-4 h-4" />
                </div>
                <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                  TriagePulse <span className="text-orange-500 dark:text-orange-400">AI</span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-md cursor-pointer"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavList()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Dual-Theme Top Navigation Header */}
        <header className="h-16 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 sticky top-0 z-30 flex items-center justify-between gap-4 transition-colors duration-200">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white truncate">
              {SECTION_TITLES[activeSection]}
            </h1>
          </div>

          {/* Global Search Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onGlobalSearchSubmit();
            }}
            className="hidden md:flex items-center flex-1 max-w-md relative"
          >
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => onGlobalSearchChange(e.target.value)}
              placeholder="Search tickets, customers, order IDs..."
              className="w-full pl-9 pr-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700/80 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-colors"
            />
          </form>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Light / Dark Mode Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800/80 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? (
                <>
                  <Moon className="w-4 h-4 text-blue-400 shrink-0" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              ) : (
                <>
                  <Sun className="w-4 h-4 text-orange-500 shrink-0" />
                  <span className="hidden sm:inline">Light</span>
                </>
              )}
            </button>

            {/* SLA Notifications Bell */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="SLA and triage alerts"
                aria-expanded={notifOpen}
                className="relative w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {alertTickets.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums shadow-xs">
                    {alertTickets.length > 99 ? '99+' : alertTickets.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                      SLA &amp; Review Alerts
                    </span>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {alertTickets.length} active
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {alertTickets.length === 0 ? (
                      <div className="p-5 text-sm text-slate-500 dark:text-slate-400 text-center">
                        No overdue tickets or review alerts right now.
                      </div>
                    ) : (
                      alertTickets.slice(0, 8).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            onOpenTicket(t.id);
                          }}
                          className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors flex items-start gap-3 cursor-pointer"
                        >
                          <AlertTriangle
                            className={`w-4 h-4 mt-0.5 shrink-0 ${
                              t.slaStatus === 'Overdue'
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-orange-500 dark:text-orange-400'
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                                {t.ticketCode}
                              </span>
                              <span
                                className={`text-xs font-medium ${
                                  t.slaStatus === 'Overdue'
                                    ? 'text-red-600 dark:text-red-400'
                                    : t.slaStatus === 'Approaching Deadline'
                                      ? 'text-orange-600 dark:text-orange-400'
                                      : 'text-slate-600 dark:text-slate-400'
                                }`}
                              >
                                {t.slaStatus === 'Overdue'
                                  ? 'Overdue'
                                  : t.slaStatus === 'Approaching Deadline'
                                    ? 'Approaching SLA'
                                    : 'Manual Review'}
                              </span>
                            </div>
                            <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate mt-0.5">
                              {t.subject}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {t.customerName} · {t.urgency}
                            </p>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/70 border-t border-slate-200 dark:border-slate-800 flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        onNavigate('sla');
                      }}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer"
                    >
                      View SLA Monitoring
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onQuickIngest}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Process Email</span>
            </button>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
