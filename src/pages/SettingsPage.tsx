import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, RotateCcw, Save } from 'lucide-react';
import type { ApplicationSettings, SlaConfiguration } from '../../shared/types.ts';
import { api } from '../lib/api.ts';

interface SettingsPageProps {
  onDataChanged: () => void;
}

const INPUT_CLASS =
  'px-2.5 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-colors';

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
    return (
      <div className="p-8 text-sm text-slate-500 dark:text-slate-400">Loading settings...</div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          System Settings, SLA Policies &amp; NLP Thresholds
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Configure resolution deadlines, thread similarity thresholds, escalation behavior, and
          demonstration dataset controls.
        </p>
      </div>

      {message && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl text-xs font-medium text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 1. SLA Deadline Configuration */}
      <form onSubmit={handleSaveSla} className="tp-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              SLA Deadline Configuration
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Changes immediately recalculate deadlines and statuses for all unresolved tickets.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSla}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSla ? 'Saving...' : 'Save SLA Rules'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400 font-medium">
                <th className="py-2.5 px-5">Rule Policy</th>
                <th className="py-2.5 px-3">Category / Scope</th>
                <th className="py-2.5 px-3">SLA Duration (Hours)</th>
                <th className="py-2.5 px-3">Warning Alert (%)</th>
                <th className="py-2.5 px-5 text-right">Auto-Escalate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {slaConfigs.map((cfg, idx) => (
                <tr key={cfg.ruleKey}>
                  <td className="py-3 px-5 font-medium text-slate-900 dark:text-slate-100">
                    {cfg.label}
                  </td>
                  <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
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
                            i === idx ? { ...item, durationHours: val } : item,
                          ),
                        );
                      }}
                      className={`w-24 font-mono tabular-nums ${INPUT_CLASS}`}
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
                            i === idx ? { ...item, warningThresholdPct: val } : item,
                          ),
                        );
                      }}
                      className={`w-20 font-mono tabular-nums ${INPUT_CLASS}`}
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
                            i === idx ? { ...item, autoEscalate: checked } : item,
                          ),
                        );
                      }}
                      className="rounded border-slate-300 dark:border-slate-600 accent-blue-600 cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </form>

      {/* 2. Threading Similarity & Routing Rules */}
      <form onSubmit={handleSaveSettings} className="tp-card p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              NLP Similarity Thresholds &amp; Routing Automation
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Control when follow-up emails auto-merge vs. route to manual review.
            </p>
          </div>
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 rounded-xl disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {savingSettings ? 'Saving...' : 'Save Thresholds'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
          <div>
            <label className="block font-medium text-slate-900 dark:text-slate-100 mb-1.5">
              Auto-Merge Similarity Threshold (
              <span className="font-mono text-blue-600 dark:text-blue-400">
                {Math.round(settings.autoMergeThreshold * 100)}%
              </span>
              )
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
              className="w-full accent-blue-600"
            />
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              Emails scoring at or above this similarity automatically merge into the existing
              ticket.
            </p>
          </div>

          <div>
            <label className="block font-medium text-slate-900 dark:text-slate-100 mb-1.5">
              Manual Review Threshold (
              <span className="font-mono text-orange-600 dark:text-orange-400">
                {Math.round(settings.manualReviewThreshold * 100)}%
              </span>
              )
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
              className="w-full accent-orange-500"
            />
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              Scores between Manual Review and Auto-Merge are flagged for operator confirmation.
            </p>
          </div>

          <div>
            <label className="block font-medium text-slate-900 dark:text-slate-100 mb-1.5">
              Low-Confidence Review Cutoff (
              <span className="font-mono text-blue-600 dark:text-blue-400">
                {settings.lowConfidenceThreshold}%
              </span>
              )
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
              className="w-full accent-blue-600"
            />
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              Classifications below this confidence display a Manual Review Recommended notice.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
          <div>
            <label className="block font-medium text-slate-900 dark:text-slate-100 mb-1">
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
              className={`w-full font-mono ${INPUT_CLASS}`}
            />
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              Refunds at or above this amount route to senior review.
            </p>
          </div>
          <div>
            <label className="block font-medium text-slate-900 dark:text-slate-100 mb-1">
              High-Value Refund Target Queue
            </label>
            <input
              type="text"
              value={settings.highValueRefundQueue}
              onChange={(e) => setSettings({ ...settings, highValueRefundQueue: e.target.value })}
              className={`w-full ${INPUT_CLASS}`}
            />
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              Queue assigned to high-value, double-charge, or critical refund tickets.
            </p>
          </div>
          <div>
            <label className="block font-medium text-slate-900 dark:text-slate-100 mb-1">
              Critical Bug Target Queue
            </label>
            <input
              type="text"
              value={settings.criticalBugQueue}
              onChange={(e) => setSettings({ ...settings, criticalBugQueue: e.target.value })}
              className={`w-full ${INPUT_CLASS}`}
            />
            <p className="text-slate-500 dark:text-slate-400 mt-1">
              Queue assigned when a bug report is Critical or escalates to Critical.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
          <label className="flex items-start gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.highValueRefundRouting}
              onChange={(e) =>
                setSettings({ ...settings, highValueRefundRouting: e.target.checked })
              }
              className="mt-0.5 rounded border-slate-300 dark:border-slate-600 accent-blue-600"
            />
            <span>
              <strong className="text-slate-900 dark:text-slate-100 block">
                Senior Review Routing for High-Value Refunds
              </strong>
              <span className="text-slate-500 dark:text-slate-400">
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
              className="mt-0.5 rounded border-slate-300 dark:border-slate-600 accent-blue-600"
            />
            <span>
              <strong className="text-slate-900 dark:text-slate-100 block">
                Auto-Escalate Approaching SLA Breaches
              </strong>
              <span className="text-slate-500 dark:text-slate-400">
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
              className="mt-0.5 rounded border-slate-300 dark:border-slate-600 accent-blue-600"
            />
            <span>
              <strong className="text-slate-900 dark:text-slate-100 block">
                Automatic Overdue SLA Escalation
              </strong>
              <span className="text-slate-500 dark:text-slate-400">
                Automatically raise ticket urgency and log an escalation alert whenever an SLA
                deadline passes.
              </span>
            </span>
          </label>
        </div>
      </form>

      {/* 3. Demonstration & Database Controls */}
      <section className="tp-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Demonstration &amp; SQLite Database Controls
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Reset transactional records before a live presentation or reload the 55-email synthetic
            dataset.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loadingSamples}
            onClick={handleReloadSamples}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            {loadingSamples ? 'Loading...' : 'Load Sample Inbox'}
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300 border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/15 rounded-xl hover:bg-red-100 dark:hover:bg-red-500/25 cursor-pointer"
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
                className="px-3.5 py-2 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-xl disabled:opacity-50 cursor-pointer"
              >
                {resetting ? 'Clearing...' : 'Confirm Clear All Records'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer"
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
