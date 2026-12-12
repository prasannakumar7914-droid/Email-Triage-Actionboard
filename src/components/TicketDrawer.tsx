import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  History,
  Mail,
  RefreshCw,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  EmailCategory,
  TicketDetailResponse,
  TicketStatus,
  UrgencyLevel,
} from '../../shared/types.ts';
import {
  api,
  categoryShortLabel,
  formatShortDateTime,
  formatSlaCountdown,
  sentimentTextColor,
  slaTextColor,
  urgencyTextColor,
} from '../lib/api.ts';
import { CategoryIcon } from './CategoryIcon.tsx';

interface TicketDrawerProps {
  ticketId: number | null;
  onClose: () => void;
  onUpdated: () => void;
}

const STATUSES: TicketStatus[] = ['NEW', 'DRAFT READY', 'TICKET CREATED', 'RESOLVED'];
const CATEGORIES: EmailCategory[] = [
  'BUG REPORT',
  'REFUND REQUEST',
  'GENERAL INQUIRY',
  'SPAM',
];
const URGENCIES: UrgencyLevel[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];

export function TicketDrawer({ ticketId, onClose, onUpdated }: TicketDrawerProps) {
  const [detail, setDetail] = useState<TicketDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());

  const [editingMeta, setEditingMeta] = useState(false);
  const [metaForm, setMetaForm] = useState({
    customerName: '',
    subject: '',
    category: 'GENERAL INQUIRY' as EmailCategory,
    urgency: 'MEDIUM' as UrgencyLevel,
    orderId: '',
    accountId: '',
    requestedAction: '',
    routingQueue: '',
  });

  const [draftSubject, setDraftSubject] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [savingAction, setSavingAction] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadDetail = async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getTicketDetail(id);
      setDetail(data);
      setMetaForm({
        customerName: data.ticket.customerName,
        subject: data.ticket.subject,
        category: data.ticket.category,
        urgency: data.ticket.urgency,
        orderId: data.ticket.orderId,
        accountId: data.ticket.accountId,
        requestedAction: data.ticket.requestedAction,
        routingQueue: data.ticket.routingQueue,
      });
      setDraftSubject(data.replyDraft?.subjectLine || `Re: ${data.ticket.subject}`);
      setDraftBody(data.replyDraft?.body || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ticket');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ticketId) {
      setEditingMeta(false);
      setFeedback(null);
      loadDetail(ticketId);
    } else {
      setDetail(null);
    }
  }, [ticketId]);

  useEffect(() => {
    if (!ticketId) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [ticketId]);

  if (!ticketId) return null;

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 3500);
  };

  const syncMetaFromDetail = (data: TicketDetailResponse) => {
    setMetaForm({
      customerName: data.ticket.customerName,
      subject: data.ticket.subject,
      category: data.ticket.category,
      urgency: data.ticket.urgency,
      orderId: data.ticket.orderId,
      accountId: data.ticket.accountId,
      requestedAction: data.ticket.requestedAction,
      routingQueue: data.ticket.routingQueue,
    });
  };

  const handleStatusChange = async (status: TicketStatus) => {
    if (!detail) return;
    setSavingAction(true);
    setError(null);
    try {
      const updated = await api.updateTicketStatus(detail.ticket.id, status);
      setDetail(updated);
      syncMetaFromDetail(updated);
      onUpdated();
      showToast(`Ticket moved to ${status}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setSavingAction(true);
    setError(null);
    try {
      const updated = await api.updateTicket(detail.ticket.id, {
        ...metaForm,
        needsManualReview: false,
      });
      setDetail(updated);
      syncMetaFromDetail(updated);
      setEditingMeta(false);
      onUpdated();
      showToast('Ticket classification and details saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSavingAction(false);
    }
  };

  const handleRegenerateDraft = async () => {
    if (!detail) return;
    setSavingAction(true);
    setError(null);
    try {
      const res = await api.generateOrSaveReply(detail.ticket.id, { regenerate: true });
      setDetail(res.ticketDetail);
      setDraftSubject(res.replyDraft.subjectLine);
      setDraftBody(res.replyDraft.body);
      onUpdated();
      showToast('Generated fresh contextual reply draft');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate draft');
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveDraft = async (markDraftReady: boolean) => {
    if (!detail) return;
    setSavingAction(true);
    setError(null);
    try {
      const res = await api.generateOrSaveReply(detail.ticket.id, {
        subjectLine: draftSubject,
        body: draftBody,
        markDraftReady,
      });
      setDetail(res.ticketDetail);
      onUpdated();
      showToast(markDraftReady ? 'Draft saved and moved to DRAFT READY' : 'Reply draft saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save draft');
    } finally {
      setSavingAction(false);
    }
  };

  const handleSimulateBreach = async (mode: 'overdue' | 'approaching' = 'overdue') => {
    if (!detail) return;
    setSavingAction(true);
    setError(null);
    try {
      const updated = await api.simulateSlaBreach(detail.ticket.id, mode);
      setDetail(updated);
      syncMetaFromDetail(updated);
      onUpdated();
      showToast(
        mode === 'approaching'
          ? 'Simulated approaching breach (86% elapsed) — priority auto-escalated'
          : 'Simulated SLA breach — ticket marked Overdue and auto-escalated'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setSavingAction(false);
    }
  };

  const handleCopyDraft = () => {
    if (!draftBody) return;
    navigator.clipboard?.writeText(`Subject: ${draftSubject}\n\n${draftBody}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  const ticket = detail?.ticket;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-3xl bg-zinc-950 text-white h-full shadow-2xl border-l border-white/20 flex flex-col overflow-hidden">
        {/* Drawer Header */}
        <div className="px-6 py-4 border-b border-white/15 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            {ticket ? (
              <>
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400">
                  <span className="font-mono font-semibold text-white">{ticket.ticketCode}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <CategoryIcon category={ticket.category} className="w-3.5 h-3.5" />
                    {categoryShortLabel(ticket.category)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={urgencyTextColor(ticket.urgency)}>
                    {ticket.urgency} ({ticket.priorityScore}/100)
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className={sentimentTextColor(ticket.sentiment)}>{ticket.sentiment}</span>
                </div>
                <h2 className="text-lg font-medium text-white truncate mt-0.5">{ticket.subject}</h2>
              </>
            ) : (
              <h2 className="text-lg font-medium text-white">Ticket Details</h2>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-gray-400 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close ticket drawer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {feedback && (
          <div className="px-6 py-2.5 bg-white/10 border-b border-white/15 text-xs font-medium text-white flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {error && (
          <div className="px-6 py-2.5 bg-red-950/60 border-b border-red-500/30 text-xs font-medium text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading && !ticket ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-12 bg-white/5 rounded-lg" />
              <div className="h-32 bg-white/5 rounded-lg" />
              <div className="h-48 bg-white/5 rounded-lg" />
            </div>
          ) : ticket && detail ? (
            <>
              {/* Workflow Status Stepper */}
              <section>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-medium text-gray-300">Workflow Stage</span>
                  <div className="flex items-center gap-3 text-xs">
                    <span className={`font-mono tabular-nums ${slaTextColor(ticket.slaStatus)}`}>
                      {ticket.slaStatus} ·{' '}
                      {formatSlaCountdown(ticket.slaDeadline, ticket.status, nowMs)}
                    </span>
                    {ticket.status !== 'RESOLVED' && ticket.slaStatus === 'Within SLA' && (
                      <button
                        type="button"
                        onClick={() => handleSimulateBreach('approaching')}
                        disabled={savingAction}
                        className="text-xs font-medium text-amber-400 hover:text-amber-300 underline underline-offset-2 disabled:opacity-50 cursor-pointer"
                      >
                        Simulate Approaching
                      </button>
                    )}
                    {ticket.status !== 'RESOLVED' && ticket.slaStatus !== 'Overdue' && (
                      <button
                        type="button"
                        onClick={() => handleSimulateBreach('overdue')}
                        disabled={savingAction}
                        className="text-xs font-medium text-red-400 hover:text-red-300 underline underline-offset-2 disabled:opacity-50 cursor-pointer"
                      >
                        Simulate SLA Breach
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-white/5 border border-white/15 rounded-lg">
                  {STATUSES.map((st) => {
                    const active = ticket.status === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={savingAction}
                        onClick={() => handleStatusChange(st)}
                        className={`px-3 py-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-white text-black'
                            : 'text-gray-300 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>

                {/* SLA Progress Bar */}
                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs text-gray-400 mb-1 tabular-nums">
                    <span>
                      SLA Policy: {ticket.slaHours}h · Created {formatShortDateTime(ticket.createdAt)}
                    </span>
                    <span>
                      Deadline: {formatShortDateTime(ticket.slaDeadline)} (
                      {Math.min(100, ticket.elapsedPct)}% elapsed)
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        ticket.slaStatus === 'Overdue'
                          ? 'bg-red-500'
                          : ticket.slaStatus === 'Approaching Deadline'
                            ? 'bg-amber-400'
                            : ticket.slaStatus === 'Resolved'
                              ? 'bg-gray-500'
                              : 'bg-emerald-400'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(4, ticket.elapsedPct))}%` }}
                    />
                  </div>
                </div>
              </section>

              {/* Manual Review Notice */}
              {ticket.needsManualReview && (
                <div className="p-3.5 bg-amber-950/40 border border-amber-400/30 rounded-xl text-xs text-amber-200 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-amber-300">Manual Review Recommended</div>
                    <p className="mt-0.5 text-amber-200/80">
                      Classification confidence ({ticket.confidence}%) or thread similarity was
                      borderline. Verify the category and extracted metadata below, then save.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingMeta(true)}
                    className="px-3 py-1.5 bg-white text-black rounded-md font-medium whitespace-nowrap shrink-0 hover:bg-gray-100 cursor-pointer"
                  >
                    Review &amp; Confirm
                  </button>
                </div>
              )}

              {/* Extracted Customer Information & NLP Explainability */}
              <section className="border border-white/15 rounded-xl p-5 bg-white/[0.03]">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className="text-sm font-medium text-white">
                    Extracted Details &amp; Triage Intelligence
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingMeta((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-300 hover:text-white cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    {editingMeta ? 'Cancel Edit' : 'Edit / Override'}
                  </button>
                </div>

                {editingMeta ? (
                  <form onSubmit={handleSaveMeta} className="space-y-3 text-sm">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-gray-300 mb-1">
                          Category (Manual Override)
                        </label>
                        <select
                          value={metaForm.category}
                          onChange={(e) =>
                            setMetaForm({ ...metaForm, category: e.target.value as EmailCategory })
                          }
                          className="w-full px-3 py-2 text-sm border border-white/20 rounded-lg bg-zinc-900 text-white"
                        >
                          {CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-gray-300 mb-1">Urgency Level</label>
                        <select
                          value={metaForm.urgency}
                          onChange={(e) =>
                            setMetaForm({ ...metaForm, urgency: e.target.value as UrgencyLevel })
                          }
                          className="w-full px-3 py-2 text-sm border border-white/20 rounded-lg bg-zinc-900 text-white"
                        >
                          {URGENCIES.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs text-gray-300 mb-1">Customer Name</label>
                        <input
                          type="text"
                          value={metaForm.customerName}
                          onChange={(e) =>
                            setMetaForm({ ...metaForm, customerName: e.target.value })
                          }
                          className="w-full px-3 py-2 text-sm border border-white/20 rounded-lg bg-zinc-900 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-300 mb-1">Routing Queue</label>
                        <input
                          type="text"
                          value={metaForm.routingQueue}
                          onChange={(e) =>
                            setMetaForm({ ...metaForm, routingQueue: e.target.value })
                          }
                          className="w-full px-3 py-2 text-sm border border-white/20 rounded-lg bg-zinc-900 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-300 mb-1">Order ID</label>
                        <input
                          type="text"
                          value={metaForm.orderId}
                          onChange={(e) => setMetaForm({ ...metaForm, orderId: e.target.value })}
                          className="w-full px-3 py-2 text-sm font-mono border border-white/20 rounded-lg bg-zinc-900 text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-300 mb-1">Account ID</label>
                        <input
                          type="text"
                          value={metaForm.accountId}
                          onChange={(e) => setMetaForm({ ...metaForm, accountId: e.target.value })}
                          className="w-full px-3 py-2 text-sm font-mono border border-white/20 rounded-lg bg-zinc-900 text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-gray-300 mb-1">Requested Action</label>
                      <input
                        type="text"
                        value={metaForm.requestedAction}
                        onChange={(e) =>
                          setMetaForm({ ...metaForm, requestedAction: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm border border-white/20 rounded-lg bg-zinc-900 text-white"
                      />
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setEditingMeta(false)}
                        className="px-3.5 py-2 text-xs font-medium text-gray-300 hover:bg-white/10 rounded-lg cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingAction}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-lg disabled:opacity-50 cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Changes
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 text-xs">
                      <div>
                        <dt className="text-gray-400">Customer</dt>
                        <dd className="font-medium text-white mt-0.5">{ticket.customerName}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Sender Email</dt>
                        <dd className="font-mono text-gray-200 mt-0.5 truncate">
                          {ticket.customerEmail}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Order ID</dt>
                        <dd className="font-mono font-medium text-white mt-0.5">
                          {ticket.orderId}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Account ID</dt>
                        <dd className="font-mono font-medium text-white mt-0.5">
                          {ticket.accountId}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Requested Action</dt>
                        <dd className="font-medium text-white mt-0.5">{ticket.requestedAction}</dd>
                      </div>
                      <div>
                        <dt className="text-gray-400">Routing Queue</dt>
                        <dd className="font-medium text-white mt-0.5">{ticket.routingQueue}</dd>
                      </div>
                    </dl>

                    <div className="pt-3 border-t border-white/10 space-y-2 text-xs">
                      <div>
                        <span className="text-gray-400">Issue Summary: </span>
                        <span className="text-gray-200">{ticket.issueSummary}</span>
                      </div>
                      <div>
                        <span className="text-gray-400">Urgency Rationale: </span>
                        <span className="text-gray-200">{ticket.urgencyReason}</span>
                      </div>
                      <div>
                        <span className="text-gray-400">Classification Confidence: </span>
                        <span className="font-mono font-semibold text-white tabular-nums">
                          {ticket.confidence}%
                        </span>
                        {ticket.manualCategoryOverride && (
                          <span className="text-emerald-400 ml-2 font-medium">
                            (Manually verified)
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-gray-400">Reasoning Signals: </span>
                        <span className="text-gray-300">
                          {ticket.reasoningTags.join(' · ') || 'Standard lexical model'}
                        </span>
                      </div>
                      {ticket.detectedKeywords.length > 0 && (
                        <div>
                          <span className="text-gray-400">Detected Keywords: </span>
                          <span className="font-mono text-gray-300">
                            {ticket.detectedKeywords.join(', ')}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </section>

              {/* Editable AI-Assisted Grounded Reply Draft */}
              <section className="border border-white/15 rounded-xl p-5 bg-white/[0.03]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-medium text-white">Customer Reply Draft</h3>
                    <p className="text-xs text-gray-400">
                      Context-aware template grounded in {detail.emails.length} thread email
                      {detail.emails.length === 1 ? '' : 's'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleRegenerateDraft}
                      disabled={savingAction}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Regenerate
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-gray-300 mb-1">Subject Line</label>
                    <input
                      type="text"
                      value={draftSubject}
                      onChange={(e) => setDraftSubject(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-zinc-900 border border-white/20 rounded-lg text-white focus:outline-none focus:border-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-300 mb-1">
                      Editable Response Body
                    </label>
                    <textarea
                      rows={8}
                      value={draftBody}
                      onChange={(e) => setDraftBody(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-zinc-900 border border-white/20 rounded-lg text-white leading-relaxed focus:outline-none focus:border-white"
                    />
                  </div>

                  {detail.replyDraft && detail.replyDraft.groundedNotes.length > 0 && (
                    <div className="flex items-start gap-2 text-xs text-gray-300 bg-white/5 px-3 py-2.5 rounded-lg border border-white/10">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-medium text-white">Safety Guardrails: </span>
                        {detail.replyDraft.groundedNotes.join(' · ')}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => handleSaveDraft(false)}
                      className="px-3.5 py-2 text-xs font-medium text-white border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      Save Draft
                    </button>
                    {ticket.status === 'NEW' && (
                      <button
                        type="button"
                        disabled={savingAction}
                        onClick={() => handleSaveDraft(true)}
                        className="px-4 py-2 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-lg disabled:opacity-50 cursor-pointer"
                      >
                        Save &amp; Mark Draft Ready
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Unified Email Thread Conversation History */}
              <section className="border border-white/15 rounded-xl p-5 bg-white/[0.03]">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h3 className="text-sm font-medium text-white flex items-center gap-2">
                    <Mail className="w-4 h-4 text-gray-400" />
                    Conversation Thread ({detail.emails.length} Email
                    {detail.emails.length === 1 ? '' : 's'})
                  </h3>
                  {ticket.duplicateCount > 0 && (
                    <span className="text-xs font-medium text-emerald-400 tabular-nums">
                      {ticket.duplicateCount} duplicate/follow-up merged
                    </span>
                  )}
                </div>

                <div className="divide-y divide-white/10">
                  {detail.emails.map((em, idx) => (
                    <article key={em.id} className={idx === 0 ? 'pb-4' : 'py-4'}>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="font-medium text-white">
                          {em.senderName}{' '}
                          <span className="font-mono font-normal text-gray-400">
                            &lt;{em.senderEmail}&gt;
                          </span>
                        </div>
                        <div className="text-gray-400 font-mono tabular-nums">
                          {formatShortDateTime(em.receivedAt)}
                        </div>
                      </div>
                      <div className="text-xs font-medium text-gray-200 mt-1">
                        Subject: {em.subject}
                      </div>
                      {em.isDuplicate && (
                        <div className="mt-1.5 text-xs text-gray-200 bg-white/10 border border-white/15 px-2.5 py-1.5 rounded-md">
                          Follow-up merged into {ticket.ticketCode}
                          {em.matchedSimilarity !== null
                            ? ` · Similarity ${Math.round(em.matchedSimilarity * 100)}%`
                            : ''}
                          {em.mergeReason ? ` · ${em.mergeReason}` : ''}
                        </div>
                      )}
                      <p className="mt-2 text-sm text-gray-300 whitespace-pre-line leading-relaxed">
                        {em.body}
                      </p>
                    </article>
                  ))}
                </div>
              </section>

              {/* Audit History */}
              <section className="border border-white/15 rounded-xl p-5 bg-white/[0.03]">
                <h3 className="text-sm font-medium text-white flex items-center gap-2 mb-3">
                  <History className="w-4 h-4 text-gray-400" />
                  Ticket Audit Log
                </h3>
                <div className="space-y-3">
                  {detail.history.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-start justify-between gap-4 text-xs pb-2.5 border-b border-white/10 last:border-0 last:pb-0"
                    >
                      <div className="space-y-0.5">
                        <div className="text-gray-200 font-medium">{h.description}</div>
                        <div className="text-gray-400">
                          {h.actor} · {h.eventType.replace(/_/g, ' ')}
                        </div>
                      </div>
                      <span className="font-mono text-gray-500 whitespace-nowrap shrink-0 tabular-nums">
                        {formatShortDateTime(h.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
