import React, { useEffect, useState } from 'react';
import { Settings, Save, CheckCircle2 } from 'lucide-react';
import { api } from '../api/client';

export default function SettingsPage() {
  const [settings, setSettings] = useState({});
  const [descriptions, setDescriptions] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api.getSettings().then((items) => {
      const map = {};
      const desc = {};
      items.forEach((i) => {
        map[i.key] = i.value;
        desc[i.key] = i.description;
      });
      setSettings(map);
      setDescriptions(desc);
      setLoading(false);
    });
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    try {
      await api.updateSettings(settings);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-sm text-slate-500">Loading system settings...</div>;
  }

  return (
    <div className="max-w-3xl space-y-6">
      <form onSubmit={handleSave} className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
          <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">NLP & Automation Settings</h2>
            <p className="text-xs text-slate-500">Configure similarity thresholds, confidence review bounds, and SLA automation</p>
          </div>
        </div>

        {saved && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            Settings saved to SQLite database.
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Thread Similarity Merge Threshold ({Math.round(Number(settings.thread_similarity_threshold || 0.4) * 100)}%)
            </label>
            <input
              type="range"
              min="0.15"
              max="0.90"
              step="0.02"
              value={settings.thread_similarity_threshold || '0.40'}
              onChange={(e) => setSettings({ ...settings, thread_similarity_threshold: e.target.value })}
              className="w-full accent-brand-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">{descriptions.thread_similarity_threshold}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Uncertain Match Review Lower Bound ({Math.round(Number(settings.uncertain_similarity_min || 0.22) * 100)}%)
            </label>
            <input
              type="range"
              min="0.10"
              max="0.50"
              step="0.02"
              value={settings.uncertain_similarity_min || '0.22'}
              onChange={(e) => setSettings({ ...settings, uncertain_similarity_min: e.target.value })}
              className="w-full accent-brand-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">{descriptions.uncertain_similarity_min}</p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-800 mb-1">
              Classification Confidence Review Threshold ({Math.round(Number(settings.classification_confidence_threshold || 0.6) * 100)}%)
            </label>
            <input
              type="range"
              min="0.30"
              max="0.90"
              step="0.05"
              value={settings.classification_confidence_threshold || '0.60'}
              onChange={(e) => setSettings({ ...settings, classification_confidence_threshold: e.target.value })}
              className="w-full accent-brand-600"
            />
            <p className="text-[11px] text-slate-500 mt-1">{descriptions.classification_confidence_threshold}</p>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.auto_escalate_sla === 'true'}
                onChange={(e) => setSettings({ ...settings, auto_escalate_sla: e.target.checked ? 'true' : 'false' })}
                className="mt-1 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">Automatic SLA Breach Escalation</div>
                <div className="text-[11px] text-slate-500">{descriptions.auto_escalate_sla}</div>
              </div>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.auto_generate_drafts === 'true'}
                onChange={(e) => setSettings({ ...settings, auto_generate_drafts: e.target.checked ? 'true' : 'false' })}
                className="mt-1 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">Auto-Generate Contextual Reply Drafts</div>
                <div className="text-[11px] text-slate-500">{descriptions.auto_generate_drafts}</div>
              </div>
            </label>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-60 transition"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Configuration'}
          </button>
        </div>
      </form>
    </div>
  );
}
