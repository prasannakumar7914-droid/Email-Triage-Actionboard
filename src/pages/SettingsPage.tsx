import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, RotateCcw, Save } from 'lucide-react';
import type { ApplicationSettings, SlaConfiguration } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface SettingsPageProps {
  onDataChanged: () => void;
}

export function SettingsPage({ onDataChanged }: SettingsPageProps) {
  const [settings, setSettings] = useState<ApplicationSettings>({
    autoMergeThreshold: 0.32,
    manualReviewThreshold: 0.18,
    lowConfidenceThreshold: 58,
    highValueRefundRouting: true,
    highValueRefundThreshold: 500,
    highValueRefundQueue: 'Senior Billing Review Queue',
    criticalBugQueue: 'Engineering Incident Response',
    autoEscalationEnabled: true,
    autoEscalateApproaching: true,
  });
  const [slaConfigs, setSlaConfigs] = useState<SlaConfiguration[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSla, setSavingSla] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await api.getSettings();
      setSettings(res.settings);
      setSlaConfigs(res.slaConfigurations);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const showSuccess = (msg: string) => {
    setError(null);
    setMessage(msg);
    window.setTimeout(() => setMessage(null), 4000);
  };

  const handleSaveSla = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSla(true);
    setError(null);
    try {
      const payload = slaConfigs.map((c) => ({
        ruleKey: c.ruleKey,
        durationHours: Number(c.durationHours),
        warningThresholdPct: Number(c.warningThresholdPct),
        autoEscalate: c.autoEscalate,
      }));
      const res = await api.updateSlaConfigurations(payload);
      setSlaConfigs(res.configurations);
      onDataChanged();
      showSuccess('SLA policies saved and open ticket deadlines recalculated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save SLA rules');
    } finally {
      setSavingSla(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.manualReviewThreshold >= settings.autoMergeThreshold) {
      setError('Manual Review Threshold must be lower than Auto-Merge Threshold.');
      return;
    }
    setSavingSettings(true);
    setError(null);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      onDataChanged();
      showSuccess('NLP similarity thresholds and routing rules updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleResetDb = async () => {
    setResetting(true);
    setError(null);
    try {
      await api.resetDatabase();
      setConfirmReset(false);
      onDataChanged();
      showSuccess('All emails, tickets, and threads have been cleared for a fresh demo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed');
    } finally {
      setResetting(false);
    }
  };

  const handleReloadSamples = async () => {
    setLoadingSamples(true);
    setError(null);
    try {
      const res = await api.loadSampleInbox();
      onDataChanged();
      showSuccess(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load samples');
    } finally {
      setLoadingSamples(false);
    }
  };

  if (loading) {
    return <div className="p-8 text-sm text-gray-400">Loading settings...</div>;
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-xl font-medium tracking-tight text-white">
          System Settings, SLA Policies &amp; NLP Thresholds
        </h2>
        <p className="text-sm text-gray-300 mt-0.5">
          Configure resolution deadlines, thread similarity thresholds, escalation behavior, and
          demonstration dataset controls.
        </p>
      </div>

      {message && (
        <div className="p-3.5 bg-emerald-950/50 border border-emerald-500/30 rounded-lg text-xs font-medium text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 bg-red-950/60 border border-red-500/30 rounded-lg text-xs font-medium text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. SLA Deadline Configuration */}
      <form
        onSubmit={handleSaveSla}
        className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-white/15 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-medium text-white">SLA Deadline Configuration</h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Changes immediately recalculate deadlines and statuses for all unresolved tickets.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSla}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSla ? 'Saving...' : 'Save SLA Rules'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.02] text-gray-400 font-medium">
                <th className="py-2.5 px-5">Rule Policy</th>
                <th className="py-2.5 px-3">Category / Scope</th>
                <th className="py-2.5 px-3">SLA Duration (Hours)</th>
                <th className="py-2.5 px-3">Warning Alert (%)</th>
                <th className="py-2.5 px-5 text-right">Auto-Escalate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {slaConfigs.map((cfg, idx) => (
                <tr key={cfg.ruleKey}>
                  <td className="py-3 px-5 font-medium text-white">{cfg.label}</td>
                  <td className="py-3 px-3 text-gray-300">
                    {cfg.category}{' '}
                    {cfg.urgencyFilter !== 'ANY' ? `(${cfg.urgencyFilter} only)` : '(All levels)'}
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      min={0.5}
                      max={720}
                      step={0.5}
                      value={cfg.durationHours}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSlaConfigs((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, durationHours: val } : item
                          )
                        );
                      }}
                      className="w-24 px-2.5 py-1.5 font-mono bg-zinc-900 border border-white/20 rounded-md text-white"
                    />
                  </td>
                  <td className="py-3 px-3">
                    <input
                      type="number"
                      min={30}
                      max={99}
                      value={cfg.warningThresholdPct}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSlaConfigs((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, warningThresholdPct: val } : item
                          )
                        );
                      }}
                      className="w-20 px-2.5 py-1.5 font-mono bg-zinc-900 border border-white/20 rounded-md text-white"
                    />
                  </td>
                  <td className="py-3 px-5 text-right">
                    <input
                      type="checkbox"
                      checked={cfg.autoEscalate}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setSlaConfigs((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, autoEscalate: checked } : item
                          )
                        );
                      }}
                      className="rounded border-white/30 bg-zinc-900 accent-white"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>

      {/* 2. Threading Similarity & Routing Rules */}
      <form
        onSubmit={handleSaveSettings}
        className="bg-zinc-950 border border-white/15 rounded-xl p-5 space-y-5"
      >
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h3 className="text-sm font-medium text-white">
              NLP Similarity Thresholds &amp; Routing Automation
            </h3>
            <p className="text-xs text-gray-400 mt-0.5">
              Control when follow-up emails auto-merge vs. route to manual review.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-lg disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSettings ? 'Saving...' : 'Save Thresholds'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
          <div>
            <label className="block font-medium text-white mb-1">
              Auto-Merge Similarity Threshold ({Math.round(settings.autoMergeThreshold * 100)}%)
            </label>
            <input
              type="range"
              min={0.2}
              max={0.85}
              step={0.02}
              value={settings.autoMergeThreshold}
              onChange={(e) =>
                setSettings({ ...settings, autoMergeThreshold: Number(e.target.value) })
              }
              className="w-full accent-white"
            />
            <p className="text-gray-400 mt-1">
              Emails scoring at or above this similarity automatically merge into the existing
              ticket.
            </p>
          </div>

          <div>
            <label className="block font-medium text-white mb-1">
              Manual Review Threshold ({Math.round(settings.manualReviewThreshold * 100)}%)
            </label>
            <input
              type="range"
              min={0.08}
              max={0.6}
              step={0.02}
              value={settings.manualReviewThreshold}
              onChange={(e) =>
                setSettings({ ...settings, manualReviewThreshold: Number(e.target.value) })
              }
              className="w-full accent-white"
            />
            <p className="text-gray-400 mt-1">
              Scores between Manual Review and Auto-Merge are flagged for operator confirmation.
            </p>
          </div>

          <div>
            <label className="block font-medium text-white mb-1">
              Low-Confidence Review Cutoff ({settings.lowConfidenceThreshold}%)
            </label>
            <input
              type="range"
              min={40}
              max={85}
              step={1}
              value={settings.lowConfidenceThreshold}
              onChange={(e) =>
                setSettings({ ...settings, lowConfidenceThreshold: Number(e.target.value) })
              }
              className="w-full accent-white"
            />
            <p className="text-gray-400 mt-1">
              Classifications below this confidence display a Manual Review Recommended notice.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-white/10 text-xs">
          <div>
            <label className="block font-medium text-white mb-1">
              High-Value Refund Threshold (USD $)
            </label>
            <input
              type="number"
              min={50}
              max={100000}
              step={50}
              value={settings.highValueRefundThreshold}
              onChange={(e) =>
                setSettings({ ...settings, highValueRefundThreshold: Number(e.target.value) })
              }
              className="w-full px-3 py-1.5 font-mono bg-zinc-900 border border-white/20 rounded-md text-white focus:outline-none focus:border-white"
            />
            <p className="text-gray-400 mt-1">
              Refunds at or above this amount (USD or INR equivalent) route to senior review.
            </p>
          </div>
          <div>
            <label className="block font-medium text-white mb-1">
              High-Value Refund Target Queue
            </label>
            <input
              type="text"
              value={settings.highValueRefundQueue}
              onChange={(e) =>
                setSettings({ ...settings, highValueRefundQueue: e.target.value })
              }
              className="w-full px-3 py-1.5 bg-zinc-900 border border-white/20 rounded-md text-white focus:outline-none focus:border-white"
            />
            <p className="text-gray-400 mt-1">
              Queue assigned to high-value, double-charge, or critical refund tickets.
            </p>
          </div>
          <div>
            <label className="block font-medium text-white mb-1">
              Critical Bug Target Queue
            </label>
            <input
              type="text"
              value={settings.criticalBugQueue}
              onChange={(e) =>
                setSettings({ ...settings, criticalBugQueue: e.target.value })
              }
              className="w-full px-3 py-1.5 bg-zinc-900 border border-white/20 rounded-md text-white focus:outline-none focus:border-white"
            />
            <p className="text-gray-400 mt-1">
              Queue assigned when a bug report is Critical or escalates to Critical.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-white/10 text-xs">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.highValueRefundRouting}
              onChange={(e) =>
                setSettings({ ...settings, highValueRefundRouting: e.target.checked })
              }
              className="mt-0.5 rounded border-white/30 bg-zinc-900 accent-white"
            />
            <span>
              <strong className="text-white block">
                Senior Review Routing for High-Value Refunds
              </strong>
              <span className="text-gray-400">
                Route refunds above ${settings.highValueRefundThreshold}, double charges, and
                critical billing disputes to {settings.highValueRefundQueue}.
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoEscalateApproaching}
              onChange={(e) =>
                setSettings({ ...settings, autoEscalateApproaching: e.target.checked })
              }
              className="mt-0.5 rounded border-white/30 bg-zinc-900 accent-white"
            />
            <span>
              <strong className="text-white block">
                Auto-Escalate Approaching SLA Breaches
              </strong>
              <span className="text-gray-400">
                Automatically boost ticket priority and re-route when SLA elapsed time crosses the
                warning threshold (e.g., 80%).
              </span>
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.autoEscalationEnabled}
              onChange={(e) =>
                setSettings({ ...settings, autoEscalationEnabled: e.target.checked })
              }
              className="mt-0.5 rounded border-white/30 bg-zinc-900 accent-white"
            />
            <span>
              <strong className="text-white block">Automatic Overdue SLA Escalation</strong>
              <span className="text-gray-400">
                Automatically raise ticket urgency and log an escalation alert whenever an SLA
                deadline passes.
              </span>
            </span>
          </label>
        </div>
      </form>

      {/* 3. Demonstration & Database Controls */}
      <section className="bg-zinc-950 border border-white/15 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-medium text-white">
            Demonstration &amp; SQLite Database Controls
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Reset transactional records before a live judge presentation or reload the 55-email
            synthetic dataset.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loadingSamples}
            onClick={handleReloadSamples}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white liquid-glass border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            {loadingSamples ? 'Loading...' : 'Load Sample Inbox'}
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-300 border border-red-400/30 bg-red-950/40 rounded-lg hover:bg-red-950/80 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Database
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetDb}
                className="px-3.5 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg disabled:opacity-50 cursor-pointer"
              >
                {resetting ? 'Clearing...' : 'Confirm Clear All Records'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs font-medium text-gray-300 hover:bg-white/10 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
