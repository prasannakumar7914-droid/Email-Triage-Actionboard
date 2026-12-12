import React, { useCallback, useEffect, useState } from 'react';
import type { DashboardStatsResponse, TicketRecord } from '../shared/types.ts';
import { HeroLanding } from './components/HeroLanding.tsx';
import { Layout, type NavSection } from './components/Layout.tsx';
import { TicketDrawer } from './components/TicketDrawer.tsx';
import { api } from './lib/api.ts';
import { AnalyticsPage } from './pages/AnalyticsPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { InboxPage } from './pages/InboxPage.tsx';
import { PriorityQueuePage } from './pages/PriorityQueuePage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { SlaMonitoringPage } from './pages/SlaMonitoringPage.tsx';
import { ThreadsPage } from './pages/ThreadsPage.tsx';
import { TicketsPage } from './pages/TicketsPage.tsx';

export default function App() {
  const [viewMode, setViewMode] = useState<'hero' | 'workspace'>('hero');
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [dashboardStats, setDashboardStats] = useState<DashboardStatsResponse | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [alertTickets, setAlertTickets] = useState<TicketRecord[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const refreshGlobalData = useCallback(async () => {
    setLoadingStats(true);
    try {
      const [statsRes, ticketsRes] = await Promise.all([
        api.getDashboardStats(),
        api.getTickets({ sort: 'priority' }),
      ]);
      setDashboardStats(statsRes);
      const alerts = ticketsRes.tickets.filter(
        (t) =>
          t.status !== 'RESOLVED' &&
          (t.slaStatus === 'Overdue' ||
            t.slaStatus === 'Approaching Deadline' ||
            t.needsManualReview)
      );
      setAlertTickets(alerts);
    } catch {
      // keep existing UI state on transient failure
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    refreshGlobalData();
  }, [refreshGlobalData, refreshTick]);

  const handleDataChanged = useCallback(() => {
    setRefreshTick((n) => n + 1);
  }, []);

  const handleLoadSamples = async () => {
    setLoadingSamples(true);
    try {
      await api.loadSampleInbox();
      handleDataChanged();
    } finally {
      setLoadingSamples(false);
    }
  };

  const handleGlobalSearchSubmit = () => {
    setAppliedSearch(globalSearch);
    setActiveSection('tickets');
  };

  const handleExploreWorkspace = (section: NavSection = 'dashboard') => {
    setActiveSection(section);
    setViewMode('workspace');
  };

  if (viewMode === 'hero') {
    return (
      <HeroLanding
        onExploreWorkspace={handleExploreWorkspace}
        onDataChanged={handleDataChanged}
      />
    );
  }

  const counts = {
    inboxTotal: dashboardStats?.summary.totalEmailsReceived ?? 0,
    urgentPending:
      (dashboardStats?.summary.criticalIssues ?? 0) +
      (dashboardStats?.summary.highPriorityIssues ?? 0),
    openTickets: dashboardStats?.summary.pendingTickets ?? 0,
    slaBreaches: dashboardStats?.summary.slaBreaches ?? 0,
    manualReview: dashboardStats?.summary.manualReviewPending ?? 0,
  };

  return (
    <Layout
      activeSection={activeSection}
      onNavigate={setActiveSection}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      onGlobalSearchSubmit={handleGlobalSearchSubmit}
      alertTickets={alertTickets}
      onOpenTicket={setSelectedTicketId}
      counts={counts}
      onBackToLanding={() => setViewMode('hero')}
    >
      {activeSection === 'dashboard' && (
        <DashboardPage
          stats={dashboardStats}
          loading={loadingStats}
          onRefresh={refreshGlobalData}
          onLoadSamples={handleLoadSamples}
          loadingSamples={loadingSamples}
          onOpenTicket={setSelectedTicketId}
          onNavigate={setActiveSection}
        />
      )}

      {activeSection === 'inbox' && (
        <InboxPage
          refreshTick={refreshTick}
          onDataChanged={handleDataChanged}
          onOpenTicket={setSelectedTicketId}
        />
      )}

      {activeSection === 'priority-queue' && (
        <PriorityQueuePage
          refreshTick={refreshTick}
          onOpenTicket={setSelectedTicketId}
          onDataChanged={handleDataChanged}
        />
      )}

      {activeSection === 'tickets' && (
        <TicketsPage
          refreshTick={refreshTick}
          initialSearch={appliedSearch}
          onOpenTicket={setSelectedTicketId}
          onDataChanged={handleDataChanged}
        />
      )}

      {activeSection === 'threads' && (
        <ThreadsPage
          refreshTick={refreshTick}
          onOpenTicket={setSelectedTicketId}
          onDataChanged={handleDataChanged}
        />
      )}

      {activeSection === 'sla' && (
        <SlaMonitoringPage
          refreshTick={refreshTick}
          onOpenTicket={setSelectedTicketId}
          onDataChanged={handleDataChanged}
        />
      )}

      {activeSection === 'analytics' && (
        <AnalyticsPage refreshTick={refreshTick} onOpenTicket={setSelectedTicketId} />
      )}

      {activeSection === 'settings' && <SettingsPage onDataChanged={handleDataChanged} />}

      <TicketDrawer
        ticketId={selectedTicketId}
        onClose={() => setSelectedTicketId(null)}
        onUpdated={handleDataChanged}
      />
    </Layout>
  );
}
