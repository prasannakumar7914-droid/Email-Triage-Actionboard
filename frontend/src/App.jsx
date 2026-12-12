import React, { useCallback, useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import Topbar from './components/Topbar';
import TicketDrawer from './components/TicketDrawer';
import DashboardPage from './pages/DashboardPage';
import InboxPage from './pages/InboxPage';
import PriorityQueuePage from './pages/PriorityQueuePage';
import AllTicketsPage from './pages/AllTicketsPage';
import ThreadsPage from './pages/ThreadsPage';
import SLAMonitoringPage from './pages/SLAMonitoringPage';
import AnalyticsPage from './pages/AnalyticsPage';
import SettingsPage from './pages/SettingsPage';
import { api } from './api/client';

export default function App() {
  const [activePage, setActivePage] = useState('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [bannerMessage, setBannerMessage] = useState('');

  const fetchStats = useCallback(async () => {
    try {
      const data = await api.getDashboardStats();
      setStats(data);
    } catch {
      // backend might still be starting
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats, refreshKey]);

  const handleRefreshAll = () => {
    setRefreshKey((k) => k + 1);
  };

  const handleLoadSamples = async () => {
    setLoadingSamples(true);
    try {
      const res = await api.loadSampleInbox();
      setBannerMessage(res.message);
      handleRefreshAll();
      setTimeout(() => setBannerMessage(''), 5000);
    } catch (err) {
      setBannerMessage(err.message);
    } finally {
      setLoadingSamples(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar activePage={activePage} onNavigate={setActivePage} stats={stats} />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onLoadSamples={handleLoadSamples}
          loadingSamples={loadingSamples}
          stats={stats}
          onOpenTicket={setSelectedTicketId}
          onNavigate={setActivePage}
        />

        <main className="flex-1 p-6 max-w-[1600px] w-full mx-auto space-y-5">
          {bannerMessage && (
            <div className="px-4 py-3 rounded-xl bg-cyan-50 border border-cyan-200 text-xs font-medium text-cyan-950 flex items-center justify-between">
              <span>{bannerMessage}</span>
              <button onClick={() => setBannerMessage('')} className="text-cyan-700 font-semibold hover:underline">
                Dismiss
              </button>
            </div>
          )}

          {activePage === 'dashboard' && (
            <DashboardPage
              key={`dash-${refreshKey}`}
              stats={stats}
              loading={loadingStats}
              onOpenTicket={setSelectedTicketId}
              onLoadSamples={handleLoadSamples}
              loadingSamples={loadingSamples}
              onNavigate={setActivePage}
            />
          )}
          {activePage === 'inbox' && (
            <InboxPage
              key={`inbox-${refreshKey}`}
              globalSearch={searchQuery}
              onRefreshAll={handleRefreshAll}
              onOpenTicket={setSelectedTicketId}
            />
          )}
          {activePage === 'priority' && (
            <PriorityQueuePage
              key={`prio-${refreshKey}`}
              globalSearch={searchQuery}
              onOpenTicket={setSelectedTicketId}
              onRefreshAll={handleRefreshAll}
            />
          )}
          {activePage === 'tickets' && (
            <AllTicketsPage
              key={`tkt-${refreshKey}`}
              globalSearch={searchQuery}
              onOpenTicket={setSelectedTicketId}
              onRefreshAll={handleRefreshAll}
            />
          )}
          {activePage === 'threads' && (
            <ThreadsPage
              key={`thr-${refreshKey}`}
              globalSearch={searchQuery}
              onOpenTicket={setSelectedTicketId}
            />
          )}
          {activePage === 'sla' && (
            <SLAMonitoringPage
              key={`sla-${refreshKey}`}
              onOpenTicket={setSelectedTicketId}
              onRefreshAll={handleRefreshAll}
            />
          )}
          {activePage === 'analytics' && <AnalyticsPage key={`ana-${refreshKey}`} />}
          {activePage === 'settings' && <SettingsPage />}
        </main>
      </div>

      {selectedTicketId && (
        <TicketDrawer
          ticketId={selectedTicketId}
          onClose={() => setSelectedTicketId(null)}
          onUpdated={handleRefreshAll}
        />
      )}
    </div>
  );
}
