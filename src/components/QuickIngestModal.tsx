import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, GitMerge, Send, X, Zap } from 'lucide-react';
import type { ProcessEmailResult } from '../../shared/types.ts';
import { api, categoryShortLabel } from '../lib/api.ts';

interface QuickIngestModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProcessed: () => void;
  onOpenTicket: (ticketId: number) => void;
}

const QUICK_PRESETS = [
  {
    label: 'Refund Complaint',
    senderName: 'Rahul Verma',
    senderEmail: 'rahul.verma.demo@example.com',
    subject: 'Refund Request for Order ORD98765',
    body: 'Hello, I am Rahul Verma. My order ID is ORD98765. My money was deducted from my bank account, but my order was cancelled automatically. Please arrange a full refund as soon as possible.',
  },
  {
    label: 'Follow-Up (Dedup Merge)',
    senderName: 'Rahul Verma',
    senderEmail: 'rahul.verma.demo@example.com',
    subject: 'Following Up',
    body: 'Hi support team, I am still waiting for my refund on ORD98765. Please update me on the deducted amount urgently.',
  },
  {
    label: 'Critical Bug (4h SLA)',
    senderName: 'Priya Nair',
    senderEmail: 'priya.nair@enterprise.io',
    subject: 'Checkout Crashes with HTTP 500 on Mobile',
    body: 'Our production checkout crashes whenever customers click Pay on Android v4.2 and throws Error 500. Account ID ACC-7712. Please fix this critical bug immediately.',
  },
  {
    label: 'Spam Message',
    senderName: 'Prize Bot',
    senderEmail: 'promo@fast-prize-claim.biz',
    subject: 'Congratulations! You won a $5000 cash bonus!!!',
    body: 'Click here immediately to claim your lottery prize and free crypto giveaway reward now!',
  },
];

const MODAL_INPUT =
  'w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-colors';

export const QuickIngestModal: React.FC<QuickIngestModalProps> = ({
  isOpen,
  onClose,
  onProcessed,
  onOpenTicket,
}) => {
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessEmailResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const applyPreset = (preset: (typeof QUICK_PRESETS)[number]) => {
    setSenderName(preset.senderName);
    setSenderEmail(preset.senderEmail);
    setSubject(preset.subject);
    setBody(preset.body);
    setError(null);
    setResult(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!senderEmail.trim() || !subject.trim() || !body.trim()) {
      setError('Please enter sender email, subject, and email body.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.processEmail({
        senderName: senderName.trim() || senderEmail.split('@')[0],
        senderEmail: senderEmail.trim(),
        subject: subject.trim(),
        body: body.trim(),
      });
      setResult(res);
      onProcessed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process email.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-ingest-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-[#111827] w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2
              id="quick-ingest-title"
              className="text-lg font-semibold text-slate-900 dark:text-white"
            >
              Ingest &amp; Triage Inbound Email
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Runs live NLP classification, entity extraction, thread deduplication, and SLA
              assignment.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-6 py-5 space-y-4">
          {/* Quick Demo Scenarios */}
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
              Quick Demo Scenarios
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/15 hover:border-blue-300 dark:hover:border-blue-500/40 hover:text-blue-700 dark:hover:text-blue-300 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="qi-name"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Sender Name
              </label>
              <input
                id="qi-name"
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                placeholder="Rahul Verma"
                className={MODAL_INPUT}
              />
            </div>

            <div>
              <label
                htmlFor="qi-email"
                className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Sender Email *
              </label>
              <input
                id="qi-email"
                type="email"
                value={senderEmail}
                onChange={(e) => {
                  setSenderEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="customer@example.com"
                className={MODAL_INPUT}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="qi-subject"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Email Subject *
            </label>
            <input
              id="qi-subject"
              type="text"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Refund Request for Order ORD98765"
              className={MODAL_INPUT}
            />
          </div>

          <div>
            <label
              htmlFor="qi-body"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1"
            >
              Email Body *
            </label>
            <textarea
              id="qi-body"
              rows={4}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste the customer support message here..."
              className={`${MODAL_INPUT} resize-none`}
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/30 rounded-xl px-3 py-2"
            >
              {error}
            </p>
          )}

          {result && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-500/30 bg-blue-50/70 dark:bg-blue-500/10 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-300">
                  {result.action === 'MERGED_INTO_TICKET' ? (
                    <GitMerge className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {result.action === 'MERGED_INTO_TICKET'
                    ? 'Duplicate Prevented · Merged into Thread'
                    : result.action === 'FLAGGED_MANUAL_REVIEW'
                      ? 'Flagged for Manual Merge Review'
                      : 'New Ticket Created & Triaged'}
                </div>
                <span className="text-xs font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {result.email.confidence <= 1
                    ? Math.round(result.email.confidence * 100)
                    : Math.round(result.email.confidence)}
                  % conf
                </span>
              </div>

              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {result.explanation}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium text-slate-900 dark:text-slate-100">
                  {categoryShortLabel(result.email.category)}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-medium text-slate-900 dark:text-slate-100">
                  Urgency: {result.email.urgency}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                  Sentiment: {result.email.sentiment}
                </span>
                {result.ticket && (
                  <button
                    type="button"
                    onClick={() => {
                      const tid = result.ticket!.id;
                      onClose();
                      onOpenTicket(tid);
                    }}
                    className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 cursor-pointer"
                  >
                    Inspect {result.ticket.ticketCode}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 dark:hover:bg-blue-500 text-white text-sm font-medium inline-flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {submitting ? (
                <>
                  <Zap className="w-4 h-4 animate-pulse" />
                  Triaging...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Process &amp; Triage Email
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
