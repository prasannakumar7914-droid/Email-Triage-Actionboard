import React, { useEffect, useState } from 'react';
import { Timer, AlertTriangle, CheckCircle2, Save, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { CategoryBadge, SLABadge, StatusBadge, UrgencyBadge } from '../components/Badge';
import SLACountdown from '../components/SLACountdown';
import { formatDateTime } from '../utils/formatters';

export default function SLAMonitoringPage({ onOpenTicket, onRefreshAll }) {
  const [slaData, setSlaData] = useState(null);
  const [configs, setConfigs] = useState([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [filter, setFilter] = useState('ALL');

  const loadSLA = async () => {
    const data = await api.getSLAOverview();
    setSlaData(data);
    setConfigs(data.configurations || []);
  };

  useEffect(() => {
    loadSLA();
    const timer = setInterval(loadSLA, 30000);
    return () => clearInterval(timer);
  }, []);

  const handleSaveRules = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const payload = configs.map((c) => ({
        rule_key: c.rule_key,
        sla_hours: Number(c.sla_hours),
        approaching_threshold_pct: Number(c.approaching_threshold_pct),
      }));
      const updated = await api.updateSLAConfig(payload);
      setSlaData(updated);
      setConfigs(updated.configurations || []);
      setSavedMsg('SLA rules updated and active ticket deadlines recalculated.');
      onRefreshAll?.();
      setTimeout(() => setSavedMsg(''), 3500);
    } finally {
      setSaving(false);
    }
  };

  const summary = slaData?.summary || {};
  const tickets = (slaData?.tickets || []).filter((t) =>
    filter === 'ALL' ? true : t.sla_status === filter
  );

  return (
    <div className="space-y-6">
      {/* Live SLA Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
            <span>Within SLA (Green)</span>
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{summary.within_sla ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-amber-300 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-amber-700">
            <span>Approaching Deadline (Yellow)</span>
            <Timer className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{summary.approaching_deadline ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-rose-300 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-rose-700">
            <span>Overdue Breaches (Red)</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-2">{summary.overdue ?? 0}</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Auto-Escalated Open Tickets</span>
            <CheckCircle2 className="w-4 h-4 text-brand-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-2">{summary.escalated_count ?? 0}</div>
        </div>
      </div>

      {/* Configurable SLA Rules */}
      <form onSubmit={handleSaveRules} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">SLA Deadline Configuration</h2>
            <p className="text-xs text-slate-500">
              Modify Service Level Agreement targets and approaching-deadline alert thresholds
            </p>
          </div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60 transition"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Updating...' : 'Save SLA Rules'}
          </button>
        </div>

        {savedMsg && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
            {savedMsg}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {configs.map((cfg, idx) => (
            <div key={cfg.rule_key} className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <div className="text-xs font-semibold text-slate-900">{cfg.label}</div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">SLA Duration (Hours)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="720"
                  value={cfg.sla_hours}
                  onChange={(e) => {
                    const next = [...configs];
                    next[idx] = { ...cfg, sla_hours: e.target.value };
                    setConfigs(next);
                  }}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Approaching Alert (%)</label>
                <input
                  type="number"
                  min="10"
                  max="99"
                  value={cfg.approaching_threshold_pct}
                  onChange={(e) => {
                    const next = [...configs];
                    next[idx] = { ...cfg, approaching_threshold_pct: e.target.value };
                    setConfigs(next);
                  }}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>
          ))}
        </div>
      </form>

      {/* Live Countdown Monitor Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Active Ticket SLA Countdown Monitor</h3>
            <p className="text-xs text-slate-500">Deadlines persist in SQLite and remain accurate across browser refreshes</p>
          </div>
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="ALL">All Open SLAs</option>
            <option value="Overdue">Overdue Only</option>
            <option value="Approaching Deadline">Approaching Deadline</option>
            <option value="Within SLA">Within SLA</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">Ticket</th>
                <th className="py-3 px-4">Subject & Customer</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Urgency</th>
                <th className="py-3 px-4">SLA Rule</th>
                <th className="py-3 px-4">Elapsed</th>
                <th className="py-3 px-4">Live Countdown</th>
                <th className="py-3 px-4">SLA Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {tickets.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">No active tickets matching this SLA filter.</td>
                </tr>
              ) : (
                tickets.map((t) => {
                  const pct = Math.min(100, Math.round(t.elapsed_percentage));
                  const barColor =
                    t.sla_status === 'Overdue'
                      ? 'bg-rose-500'
                      : t.sla_status === 'Approaching Deadline'
                      ? 'bg-amber-500'
                      : 'bg-emerald-500';
                  return (
                    <tr
                      key={t.id}
                      onClick={() => onOpenTicket(t.id)}
                      className="hover:bg-slate-50 cursor-pointer transition"
                    >
                      <td className="py-3 px-4 font-bold text-brand-700 whitespace-nowrap">
                        <div>{t.ticket_code}</div>
                        <StatusBadge value={t.status} />
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 truncate">{t.subject}</div>
                        <div className="text-[11px] text-slate-500">{t.customer_name} • Due {formatDateTime(t.sla_deadline)}</div>
                      </td>
                      <td className="py-3 px-4"><CategoryBadge value={t.category} /></td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <UrgencyBadge value={t.urgency} />
                          {t.sla_escalated && (
                            <span className="text-[10px] font-semibold text-rose-700">Escalated</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-medium">{t.sla_duration_hours}h</td>
                      <td className="py-3 px-4 w-32">
                        <div className="text-[11px] font-medium text-slate-600 mb-1">{t.elapsed_percentage}%</div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <SLACountdown slaDeadline={t.sla_deadline} slaStatus={t.sla_status} status={t.status} />
                      </td>
                      <td className="py-3 px-4"><SLABadge value={t.sla_status} /></td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
