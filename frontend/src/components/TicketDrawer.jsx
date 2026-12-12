import React, { useEffect, useState } from 'react';
import {
  X,
  Mail,
  History,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Save,
  RefreshCw,
  ShieldAlert,
  CopyCheck,
} from 'lucide-react';
import { api } from '../api/client';
import {
  CategoryBadge,
  SentimentBadge,
  SLABadge,
  StatusBadge,
  UrgencyBadge,
} from './Badge';
import SLACountdown from './SLACountdown';
import { formatDateTime } from '../utils/formatters';

const CATEGORIES = ['BUG REPORT', 'REFUND REQUEST', 'GENERAL INQUIRY'];
const URGENCIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
const STATUSES = ['NEW', 'DRAFT READY', 'TICKET CREATED', 'RESOLVED'];

export default function TicketDrawer({ ticketId, onClose, onUpdated }) {
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Editable form state
  const [form, setForm] = useState({
    customer_name: '',
    order_id: '',
    account_id: '',
    requested_action: '',
    issue_summary: '',
    category: 'GENERAL INQUIRY',
    urgency: 'MEDIUM',
    status: 'NEW',
    draft_body: '',
  });

  const loadDetail = async () => {
    if (!ticketId) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.getTicketDetail(ticketId);
      setTicket(data);
      setForm({
        customer_name: data.customer_name || 'Not Provided',
        order_id: data.order_id || 'Not Provided',
        account_id: data.account_id || 'Not Provided',
        requested_action: data.requested_action || 'Not Provided',
        issue_summary: data.issue_summary || '',
        category: data.category,
        urgency: data.urgency,
        status: data.status,
        draft_body: data.reply_drafts?.[0]?.draft_body || '',
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDetail();
  }, [ticketId]);

  if (!ticketId) return null;

  const handleSaveChanges = async () => {
    setSaving(true);
    setError('');
    try {
      const updated = await api.updateTicket(ticketId, {
        ...form,
        needs_manual_review: false,
      });
      setTicket(updated);
      setToast('Ticket details & reply draft saved to SQLite.');
      setTimeout(() => setToast(''), 3000);
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickResolve = async () => {
    setSaving(true);
    try {
      const updated = await api.updateTicket(ticketId, {
        ...form,
        status: 'RESOLVED',
        needs_manual_review: false,
      });
      setTicket(updated);
      setForm((prev) => ({ ...prev, status: 'RESOLVED' }));
      setToast('Ticket marked RESOLVED.');
      setTimeout(() => setToast(''), 3000);
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerateDraft = async () => {
    setRegenerating(true);
    setError('');
    try {
      const draft = await api.generateReply(ticketId);
      setForm((prev) => ({ ...prev, draft_body: draft.draft_body }));
      await loadDetail();
      setToast('Generated fresh contextual reply draft.');
      setTimeout(() => setToast(''), 3000);
      onUpdated?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setRegenerating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="w-full max-w-3xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-bold tracking-wide text-brand-700 bg-brand-50 border border-cyan-200 px-2 py-0.5 rounded">
                {ticket?.ticket_code || `Ticket #${ticketId}`}
              </span>
              {ticket && <StatusBadge value={ticket.status} />}
              {ticket && <UrgencyBadge value={ticket.urgency} />}
              {ticket && <SLABadge value={ticket.sla_status} />}
              {ticket?.sla_escalated && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                  <AlertTriangle className="w-3 h-3" /> Escalated
                </span>
              )}
            </div>
            <h2 className="text-base font-semibold text-slate-900 mt-1.5 truncate">
              {ticket?.subject || 'Loading ticket...'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-16 text-center text-sm text-slate-500">Loading ticket workspace...</div>
          ) : error ? (
            <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-sm text-rose-700">
              {error}
            </div>
          ) : ticket ? (
            <>
              {toast && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  {toast}
                </div>
              )}

              {ticket.needs_manual_review && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900">
                    <span className="font-semibold">Manual Review Recommended: </span>
                    {ticket.review_reason || 'Uncertain classification or thread match.'}
                  </div>
                </div>
              )}

              {/* SLA & Priority Summary Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-medium text-slate-500 uppercase">SLA Timer ({ticket.sla_duration_hours}h)</div>
                  <div className="mt-1">
                    <SLACountdown
                      slaDeadline={ticket.sla_deadline}
                      slaStatus={ticket.sla_status}
                      status={ticket.status}
                    />
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Due: {formatDateTime(ticket.sla_deadline)}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-medium text-slate-500 uppercase">Priority & Sentiment</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900">{ticket.priority_score}/100</span>
                    <SentimentBadge value={ticket.sentiment} />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                    {ticket.urgency_reason}
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-medium text-slate-500 uppercase">Thread & Deduplication</div>
                  <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <span>{ticket.email_count} Email{ticket.email_count > 1 ? 's' : ''}</span>
                    {ticket.duplicate_prevented_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <CopyCheck className="w-3 h-3" /> {ticket.duplicate_prevented_count} Merged
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">
                    Created: {formatDateTime(ticket.created_at)}
                  </div>
                </div>
              </div>

              {/* Editable Structured Metadata */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Extracted Details & Triage Controls
                  </h3>
                  <CategoryBadge value={form.category} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Customer Name</label>
                    <input
                      type="text"
                      value={form.customer_name}
                      onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Sender Email</label>
                    <input
                      type="text"
                      value={ticket.customer_email}
                      disabled
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-slate-50 text-slate-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Order ID</label>
                    <input
                      type="text"
                      value={form.order_id}
                      onChange={(e) => setForm({ ...form, order_id: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Account ID</label>
                    <input
                      type="text"
                      value={form.account_id}
                      onChange={(e) => setForm({ ...form, account_id: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Category</label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-brand-600"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Urgency</label>
                    <select
                      value={form.urgency}
                      onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-brand-600"
                    >
                      {URGENCIES.map((u) => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Workflow Status</label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-brand-600"
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Requested Action</label>
                    <input
                      type="text"
                      value={form.requested_action}
                      onChange={(e) => setForm({ ...form, requested_action: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Issue Summary</label>
                  <textarea
                    rows={2}
                    value={form.issue_summary}
                    onChange={(e) => setForm({ ...form, issue_summary: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600"
                  />
                </div>
              </div>

              {/* AI-Assisted Reply Draft */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3 bg-slate-50/40">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-brand-600" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      AI-Assisted Reply Draft
                    </h3>
                    {ticket.reply_drafts?.[0]?.tone && (
                      <span className="text-[11px] bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
                        {ticket.reply_drafts[0].tone}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={handleRegenerateDraft}
                    disabled={regenerating}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                    Regenerate Draft
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={form.draft_body}
                  onChange={(e) => setForm({ ...form, draft_body: e.target.value })}
                  placeholder="Click 'Regenerate Draft' or write a response..."
                  className="w-full p-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-brand-600 leading-relaxed"
                />
                <p className="text-[11px] text-slate-400">
                  Guardrail active: Drafts never invent order status or commit unauthorized refunds.
                </p>
              </div>

              {/* Conversation Email History */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-slate-500" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Conversation History ({ticket.emails.length} Emails)
                  </h3>
                </div>
                <div className="space-y-3">
                  {ticket.emails.map((em, index) => (
                    <div
                      key={em.id}
                      className={`rounded-xl border p-4 ${
                        em.is_duplicate
                          ? 'bg-cyan-50/30 border-cyan-200'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            #{index + 1} • {em.subject}
                          </span>
                          {em.is_duplicate && (
                            <span className="text-[11px] font-medium text-cyan-800 bg-cyan-100 px-2 py-0.5 rounded-full">
                              Merged Follow-up ({Math.round(em.similarity_score * 100)}% match)
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(em.received_at)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 mt-2 whitespace-pre-line">{em.body}</p>
                      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                        <span>Confidence: {Math.round(em.classification_confidence * 100)}%</span>
                        {em.detected_keywords?.length > 0 && (
                          <span>• Keywords: {em.detected_keywords.join(', ')}</span>
                        )}
                        {em.match_reason && em.is_duplicate && (
                          <span>• Match: {em.match_reason}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Audit Trail */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Ticket Audit Log
                  </h3>
                </div>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-white">
                  {ticket.history.map((h) => (
                    <div key={h.id} className="px-4 py-2.5 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <span className="font-semibold text-slate-800 mr-2">{h.action_type}</span>
                        <span className="text-slate-600">{h.description}</span>
                      </div>
                      <span className="text-[11px] text-slate-400 shrink-0">
                        {formatDateTime(h.created_at)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : null}
        </div>

        {/* Footer Actions */}
        {ticket && (
          <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
            <button
              onClick={handleQuickResolve}
              disabled={saving || ticket.status === 'RESOLVED'}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition"
            >
              <CheckCircle2 className="w-4 h-4" />
              {ticket.status === 'RESOLVED' ? 'Resolved' : 'Mark Resolved'}
            </button>

            <div className="flex items-center gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-200/70 transition"
              >
                Close
              </button>
              <button
                onClick={handleSaveChanges}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50 transition shadow-sm"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Changes & Draft'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
