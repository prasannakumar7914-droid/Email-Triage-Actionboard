import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Clock,
  Home,
  Inbox,
  Kanban,
  LayoutDashboard,
  MailCheck,
  Menu,
  MessagesSquare,
  Search,
  Settings,
  ShieldAlert,
  UserCircle2,
  X,
} from 'lucide-react';
import type { TicketRecord } from '../../shared/types.ts';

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
  counts: {
    inboxTotal: number;
    urgentPending: number;
    openTickets: number;
    slaBreaches: number;
    manualReview: number;
  };
  onBackToLanding?: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: Inbox },
  { id: 'priority-queue', label: 'Priority Queue', icon: ShieldAlert },
  { id: 'tickets', label: 'All Tickets', icon: Kanban },
  { id: 'threads', label: 'Email Threads', icon: MessagesSquare },
  { id: 'sla', label: 'SLA Monitoring', icon: Clock },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Executive Overview',
  inbox: 'Email Ingestion & Inbox',
  'priority-queue': 'Priority Action Queue',
  tickets: 'All Tickets & Action Board',
  threads: 'Email Threads & Duplicate Prevention',
  sla: 'SLA Monitoring & Escalations',
  analytics: 'Analytics & Issue Clustering',
  settings: 'System Settings & Rules',
};

export function Layout({
  activeSection,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  alertTickets,
  onOpenTicket,
  counts,
  onBackToLanding,
  children,
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const getCounter = (id: NavSection): number | null => {
    if (id === 'inbox' && counts.inboxTotal > 0) return counts.inboxTotal;
    if (id === 'priority-queue' && counts.urgentPending > 0) return counts.urgentPending;
    if (id === 'tickets' && counts.openTickets > 0) return counts.openTickets;
    if (id === 'sla' && counts.slaBreaches > 0) return counts.slaBreaches;
    if (id === 'threads' && counts.manualReview > 0) return counts.manualReview;
    return null;
  };

  const renderNavList = () => (
    <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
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
            className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              isActive
                ? 'bg-white text-black'
                : 'text-gray-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 ${isActive ? 'text-black' : 'text-gray-400'}`}
              />
              <span className="truncate">{item.label}</span>
            </span>
            {count !== null && (
              <span
                className={`font-mono text-xs tabular-nums shrink-0 ${
                  item.id === 'sla' && counts.slaBreaches > 0
                    ? isActive
                      ? 'text-red-700 font-semibold'
                      : 'text-red-400 font-semibold'
                    : isActive
                      ? 'text-black/70'
                      : 'text-gray-400'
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
    <div className="min-h-screen flex bg-black text-white font-sans">
      {/* Desktop Monochrome Black Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-zinc-950 text-white border-r border-white/15">
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/15">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-white text-black flex items-center justify-center shrink-0">
              <MailCheck className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="text-base font-semibold tracking-tight text-white truncate">
                SmartTriage
              </div>
              <div className="text-[11px] text-gray-400 truncate">Email Triage &amp; Board</div>
            </div>
          </div>
        </div>

        {renderNavList()}

        <div className="p-4 border-t border-white/15 text-xs text-gray-400 space-y-2.5">
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg liquid-glass border border-white/20 text-white hover:bg-white hover:text-black transition-colors font-medium cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Overview Home
            </button>
          )}
          <div className="flex items-center justify-between">
            <span>SQLite + Local NLP</span>
            <span className="font-mono text-gray-500">PS01</span>
          </div>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-zinc-950 text-white border-r border-white/15 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-white/15">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-md bg-white text-black flex items-center justify-center">
                  <MailCheck className="w-4 h-4" />
                </span>
                <span className="text-base font-semibold tracking-tight text-white">
                  SmartTriage
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 text-gray-400 hover:text-white rounded-md"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {renderNavList()}
            {onBackToLanding && (
              <div className="p-4 border-t border-white/15">
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onBackToLanding();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/20 text-xs font-medium text-white hover:bg-white hover:text-black transition-colors"
                >
                  <Home className="w-3.5 h-3.5" />
                  Overview Home
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 bg-black">
        {/* Liquid-Glass Top Navigation Bar */}
        <header className="px-4 lg:px-6 pt-4 sticky top-0 z-30 bg-black/80 backdrop-blur-md pb-3">
          <div className="liquid-glass border border-white/20 rounded-xl px-4 py-2.5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="lg:hidden p-1.5 -ml-1 rounded-md text-gray-300 hover:text-white hover:bg-white/10"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-sm sm:text-base font-medium tracking-tight text-white truncate">
                {SECTION_TITLES[activeSection]}
              </h1>
            </div>

            {/* Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onGlobalSearchSubmit();
              }}
              className="hidden md:flex items-center flex-1 max-w-md relative"
            >
              <Search className="w-4 h-4 text-gray-400 absolute left-3 pointer-events-none" />
              <input
                type="search"
                value={globalSearch}
                onChange={(e) => onGlobalSearchChange(e.target.value)}
                placeholder="Search tickets, order IDs, senders, or issues..."
                className="w-full pl-9 pr-3 py-1.5 text-sm bg-white/5 border border-white/15 rounded-lg text-white placeholder:text-gray-400 focus:outline-none focus:bg-white/10 focus:border-white/40 transition-colors"
              />
            </form>

            {/* Right Utilities */}
            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden xl:inline text-xs text-gray-300 whitespace-nowrap tabular-nums">
                {formattedDate}
              </span>

              {/* Notifications Popover */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    setProfileOpen(false);
                  }}
                  className="relative p-2 rounded-lg text-gray-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  aria-label="SLA and Triage Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {alertTickets.length > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center tabular-nums">
                      {alertTickets.length}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-3 w-80 sm:w-96 bg-zinc-950 border border-white/20 rounded-xl shadow-2xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-white/15 flex items-center justify-between">
                      <span className="text-sm font-medium text-white">
                        Active SLA &amp; Review Alerts
                      </span>
                      <span className="text-xs font-mono text-gray-400 tabular-nums">
                        {alertTickets.length} item{alertTickets.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-white/10">
                      {alertTickets.length === 0 ? (
                        <div className="p-4 text-sm text-gray-400 text-center">
                          No overdue tickets or manual review alerts right now.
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
                            className="w-full text-left px-4 py-3 hover:bg-white/5 transition-colors flex items-start gap-3 cursor-pointer"
                          >
                            <AlertTriangle
                              className={`w-4 h-4 mt-0.5 shrink-0 ${
                                t.slaStatus === 'Overdue' ? 'text-red-400' : 'text-amber-400'
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-xs font-semibold text-white">
                                  {t.ticketCode}
                                </span>
                                <span
                                  className={`text-xs font-medium ${
                                    t.slaStatus === 'Overdue'
                                      ? 'text-red-400'
                                      : t.slaStatus === 'Approaching Deadline'
                                        ? 'text-amber-400'
                                        : 'text-gray-300'
                                  }`}
                                >
                                  {t.slaStatus === 'Overdue'
                                    ? 'Overdue'
                                    : t.slaStatus === 'Approaching Deadline'
                                      ? 'Approaching SLA'
                                      : 'Manual Review'}
                                </span>
                              </div>
                              <p className="text-xs text-gray-200 truncate mt-0.5">{t.subject}</p>
                              <p className="text-xs text-gray-400 truncate mt-0.5">
                                {t.customerName} · {t.urgency}
                              </p>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                    <div className="px-4 py-2.5 bg-white/5 border-t border-white/10 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          onNavigate('sla');
                        }}
                        className="text-xs font-medium text-white hover:text-gray-300 cursor-pointer"
                      >
                        Open SLA Monitoring
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* User Profile */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((v) => !v);
                    setNotifOpen(false);
                  }}
                  className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <UserCircle2 className="w-6 h-6 text-gray-300" />
                  <div className="hidden sm:block text-left leading-tight">
                    <div className="text-xs font-medium text-white whitespace-nowrap">
                      Support Lead
                    </div>
                    <div className="text-[11px] text-gray-400 whitespace-nowrap">Operations</div>
                  </div>
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-3 w-56 bg-zinc-950 border border-white/20 rounded-xl shadow-2xl z-50 p-3 text-xs">
                    <div className="font-medium text-white">Support Operations Lead</div>
                    <div className="text-gray-400 mt-0.5">Role: Triage Administrator</div>
                    <div className="my-2.5 border-t border-white/15" />
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onNavigate('settings');
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-md text-gray-200 hover:bg-white/10 font-medium cursor-pointer"
                    >
                      Configure SLA &amp; Thresholds
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Page Viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
