import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { DashboardStatsResponse, TicketRecord } from '../shared/types.ts';
import { api } from './lib/api.ts';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { Layout, type NavSection } from './components/Layout.tsx';
import { QuickIngestModal } from './components/QuickIngestModal';
import { TicketDrawer } from './components/TicketDrawer.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { InboxPage } from './pages/InboxPage.tsx';
import { PriorityQueuePage } from './pages/PriorityQueuePage.tsx';
import { TicketsPage } from './pages/TicketsPage.tsx';
import { ThreadsPage } from './pages/ThreadsPage.tsx';
import { SlaMonitoringPage } from './pages/SlaMonitoringPage.tsx';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';

function AppShell() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');

  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [allTickets, setAllTickets] = useState<TicketRecord[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [isIngestModalOpen, setIsIngestModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const fetchCoreData = useCallback(async () => {
    setLoadingStats(true);
    try {
      const [dashboardRes, ticketsRes] = await Promise.all([
        api.getDashboardStats(),
        api.getTickets({ sort: 'priority' }),
      ]);
      setStats(dashboardRes);
      setAllTickets(ticketsRes.tickets);
    } catch {
      // preserve current state on transient network error
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    fetchCoreData();
  }, [refreshTick, fetchCoreData]);

  const triggerGlobalRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  const handleLoadSamples = async () => {
    setLoadingSamples(true);
    try {
      const res = await api.loadSampleInbox();
      triggerGlobalRefresh();
      showToast(res.message || 'Sample inbox loaded successfully.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load sample inbox.');
    } finally {
      setLoadingSamples(false);
    }
  };

  const handleGlobalSearchSubmit = () => {
    setSubmittedSearch(globalSearch.trim());
    setActiveSection('tickets');
  };

  const alertTickets = allTickets.filter(
    (t) =>
      t.status !== 'RESOLVED' &&
      (t.slaStatus === 'Overdue' ||
        t.slaStatus === 'Approaching Deadline' ||
        t.needsManualReview),
  );

  const counts = {
    inboxTotal: stats?.summary.totalEmailsReceived ?? 0,
    urgentPending:
      (stats?.summary.criticalIssues ?? 0) + (stats?.summary.highPriorityIssues ?? 0),
    openTickets: stats?.summary.pendingTickets ?? 0,
    slaBreaches: stats?.summary.slaBreaches ?? 0,
    manualReview: stats?.summary.manualReviewPending ?? 0,
  };

  return (
    <>
      <Layout
        activeSection={activeSection}
        onNavigate={(section) => {
          setActiveSection(section);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        onGlobalSearchSubmit={handleGlobalSearchSubmit}
        alertTickets={alertTickets}
        onOpenTicket={(id) => setSelectedTicketId(id)}
        onQuickIngest={() => setIsIngestModalOpen(true)}
        counts={counts}
      >
        <div key={activeSection} className="tp-fade-in">
          {activeSection === 'dashboard' && (
            <DashboardPage
              stats={stats}
              loading={loadingStats}
              refreshTick={refreshTick}
              onRefresh={triggerGlobalRefresh}
              onLoadSamples={handleLoadSamples}
              loadingSamples={loadingSamples}
              onOpenTicket={(id) => setSelectedTicketId(id)}
              onNavigate={(section) => setActiveSection(section)}
            />
          )}

          {activeSection === 'inbox' && (
            <InboxPage
              refreshTick={refreshTick}
              onDataChanged={triggerGlobalRefresh}
              onOpenTicket={(id) => setSelectedTicketId(id)}
            />
          )}

          {activeSection === 'priority-queue' && (
            <PriorityQueuePage
              refreshTick={refreshTick}
              onOpenTicket={(id) => setSelectedTicketId(id)}
              onDataChanged={triggerGlobalRefresh}
            />
          )}

          {activeSection === 'tickets' && (
            <TicketsPage
              refreshTick={refreshTick}
              initialSearch={submittedSearch}
              onOpenTicket={(id) => setSelectedTicketId(id)}
              onDataChanged={triggerGlobalRefresh}
            />
          )}

          {activeSection === 'threads' && (
            <ThreadsPage
              refreshTick={refreshTick}
              onOpenTicket={(id) => setSelectedTicketId(id)}
              onDataChanged={triggerGlobalRefresh}
            />
          )}

          {activeSection === 'sla' && (
            <SlaMonitoringPage
              refreshTick={refreshTick}
              onOpenTicket={(id) => setSelectedTicketId(id)}
              onDataChanged={triggerGlobalRefresh}
            />
          )}

          {activeSection === 'analytics' && (
            <AnalyticsPage
              refreshTick={refreshTick}
              onOpenTicket={(id) => setSelectedTicketId(id)}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsPage onDataChanged={triggerGlobalRefresh} />
          )}
        </div>
      </Layout>

      {/* Ticket Detail & Reply Draft Drawer */}
      <TicketDrawer
        ticketId={selectedTicketId}
        onClose={() => setSelectedTicketId(null)}
        onUpdated={triggerGlobalRefresh}
      />

      {/* Quick Process Email Modal */}
      <QuickIngestModal
        isOpen={isIngestModalOpen}
        onClose={() => setIsIngestModalOpen(false)}
        onProcessed={triggerGlobalRefresh}
        onOpenTicket={(id) => setSelectedTicketId(id)}
      />

      {/* Toast Notification */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 bg-slate-900 dark:bg-slate-800 text-white border border-slate-700/60 text-xs sm:text-sm font-medium px-4 py-3 rounded-xl shadow-lg flex items-center gap-2.5 max-w-sm"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppShell />
    </ThemeProvider>
  );
}
