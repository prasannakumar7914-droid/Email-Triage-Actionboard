import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  GitMerge,
  Mail,
  MessagesSquare,
  RefreshCw,
} from 'lucide-react';
import type { EmailRecord, ThreadRecord } from '../../shared/types.ts';
import { api, categoryShortLabel, formatShortDateTime } from '../lib/api.ts';
import { CategoryIcon } from '../components/CategoryIcon.tsx';
import { PriorityBadge, SlaBadge } from '../components/Badges.tsx';

interface ThreadsPageProps {
  refreshTick?: number;
  onOpenTicket: (ticketId: number) => void;
  onDataChanged: () => void;
}

export function ThreadsPage({
  refreshTick = 0,
  onOpenTicket,
  onDataChanged,
}: ThreadsPageProps) {
  const [threads, setThreads] = useState<ThreadRecord[]>([]);
  const [manualReviewQueue, setManualReviewQueue] = useState<
    Array<{
      email: EmailRecord;
      suggestedTicketCode: string | null;
      suggestedTicketSubject: string | null;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [multiOnly, setMultiOnly] = useState(true);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(new Set());
  const [mergingId, setMergingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadThreads = async (isInitial = false) => {
    setLoading(true);
    try {
      const res = await api.getThreads();
      setThreads(res.threads);
      setManualReviewQueue(res.manualReviewQueue);
      if (isInitial) {
        const initialExpanded = new Set<number>();
        for (const th of res.threads.filter((t) => t.messageCount > 1).slice(0, 2)) {
          initialExpanded.add(th.id);
        }
        setExpandedIds(initialExpanded);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadThreads(refreshTick === 0);
  }, [refreshTick]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleApproveMerge = async (emailId: number, targetTicketId: number) => {
    setMergingId(emailId);
    try {
      const detail = await api.mergeEmailIntoTicket(targetTicketId, emailId);
      setFeedback(`Email manually merged into ${detail.ticket.ticketCode}`);
      await loadThreads();
      onDataChanged();
      window.setTimeout(() => setFeedback(null), 4000);
    } finally {
      setMergingId(null);
    }
  };

  const displayedThreads = multiOnly
    ? threads.filter((t) => t.messageCount > 1)
    : threads;

  const totalDuplicatesPrevented = threads.reduce(
    (sum, th) => sum + th.mergedDuplicatesCount,
    0,
  );
  const multiEmailThreadCount = threads.filter((t) => t.messageCount > 1).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
            Context-Aware Email Threads &amp; Duplicate Prevention
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Follow-up messages matched via TF-IDF cosine similarity, Order ID extraction, and
            contextual cues—merged without creating duplicate tickets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => setMultiOnly(true)}
              className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                multiOnly
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Merged Threads ({multiEmailThreadCount})
            </button>
            <button
              type="button"
              onClick={() => setMultiOnly(false)}
              className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                !multiOnly
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Threads ({threads.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => loadThreads(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Duplicate Tickets Prevented
          </div>
          <div className="text-2xl font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {totalDuplicatesPrevented}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Follow-up emails appended to existing issues
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Multi-Message Threads</div>
          <div className="text-2xl font-mono font-bold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {multiEmailThreadCount}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Conversations with 2+ related customer emails
          </div>
        </div>
        <div className="tp-card p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Manual Review Queue</div>
          <div
            className={`text-2xl font-mono font-bold mt-1 tabular-nums ${
              manualReviewQueue.length > 0
                ? 'text-orange-600 dark:text-orange-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {manualReviewQueue.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Low-confidence or borderline thread matches
          </div>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Manual Review Queue */}
      {manualReviewQueue.length > 0 && (
        <section className="tp-card border-orange-200 dark:border-orange-500/30 overflow-hidden">
          <div className="px-5 py-3.5 bg-orange-50/70 dark:bg-orange-500/10 border-b border-orange-200 dark:border-orange-500/20 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-orange-900 dark:text-orange-200">
                Manual Review Queue ({manualReviewQueue.length})
              </h3>
              <p className="text-xs text-orange-800/80 dark:text-orange-300/80">
                Uncertain thread similarities or low-confidence classifications are routed here
                rather than silently merged or misclassified.
              </p>
            </div>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {manualReviewQueue.map((item) => (
              <div
                key={item.email.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {item.email.subject}{' '}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      from {item.email.senderName} ({item.email.senderEmail})
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 line-clamp-2">
                    {item.email.body}
                  </p>
                  <div className="text-slate-500 dark:text-slate-400">
                    Predicted:{' '}
                    <strong className="text-slate-900 dark:text-slate-100">
                      {categoryShortLabel(item.email.category)}
                    </strong>{' '}
                    ({item.email.confidence}% confidence)
                    {item.suggestedTicketCode && (
                      <span>
                        {' '}
                        · Candidate thread match:{' '}
                        <strong className="font-mono text-blue-600 dark:text-blue-400">
                          {item.suggestedTicketCode}
                        </strong>{' '}
                        ({item.suggestedTicketSubject})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {item.email.suggestedTicketId && (
                    <button
                      type="button"
                      disabled={mergingId === item.email.id}
                      onClick={() =>
                        handleApproveMerge(item.email.id, item.email.suggestedTicketId!)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg disabled:opacity-50 cursor-pointer"
                    >
                      <GitMerge className="w-3.5 h-3.5" />
                      Merge into {item.suggestedTicketCode}
                    </button>
                  )}
                  {item.email.ticketId && (
                    <button
                      type="button"
                      onClick={() => onOpenTicket(item.email.ticketId!)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      Inspect &amp; Confirm
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Unified Thread Cards */}
      <section className="space-y-4">
        {loading ? (
          <div className="tp-card p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading email threads...
          </div>
        ) : displayedThreads.length === 0 ? (
          <div className="tp-card p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            <MessagesSquare className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            {multiOnly
              ? 'No multi-email merged threads yet. Load the Sample Inbox or send follow-up emails in Inbox.'
              : 'No email threads found.'}
          </div>
        ) : (
          displayedThreads.map((th) => {
            const expanded = expandedIds.has(th.id);
            return (
              <article key={th.id} className="tp-card overflow-hidden">
                <div
                  onClick={() => toggleExpand(th.id)}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                        {th.ticketCode}
                      </span>
                      <span>·</span>
                      <span className="font-mono">{th.threadCode}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <CategoryIcon category={th.ticketCategory} className="w-3 h-3" />
                        {categoryShortLabel(th.ticketCategory)}
                      </span>
                      <PriorityBadge urgency={th.ticketUrgency} />
                      <SlaBadge status={th.slaStatus} />
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white mt-1 truncate">
                      {th.primarySubject}
                    </h3>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        {th.primarySenderName}
                      </span>
                      <span className="font-mono">{th.primarySenderEmail}</span>
                      <span>·</span>
                      <span className="text-slate-800 dark:text-slate-200 font-medium tabular-nums">
                        {th.messageCount} email{th.messageCount === 1 ? '' : 's'}
                        {th.mergedDuplicatesCount > 0
                          ? ` (${th.mergedDuplicatesCount} duplicate${th.mergedDuplicatesCount === 1 ? '' : 's'} prevented)`
                          : ''}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTicket(th.ticketId);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      Open Ticket
                    </button>
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 text-slate-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" />
                    )}
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-5 py-4 space-y-3">
                    {th.topicKeywords.length > 0 && (
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        Thread Topic Terms:{' '}
                        <span className="font-mono text-slate-700 dark:text-slate-300">
                          {th.topicKeywords.join(', ')}
                        </span>
                      </div>
                    )}

                    <div className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl">
                      {th.emails.map((em, idx) => (
                        <div key={em.id} className="p-4 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider border ${
                                  idx === 0
                                    ? 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30'
                                    : 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30'
                                }`}
                              >
                                {idx === 0 ? 'Original Email' : `Follow-up #${idx + 1}`}
                              </span>
                              <span>{em.subject}</span>
                            </div>
                            <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                              {formatShortDateTime(em.receivedAt)}
                            </span>
                          </div>
                          {em.isDuplicate && (
                            <div className="mt-2 text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 px-3 py-1.5 rounded-lg flex flex-wrap items-center gap-2">
                              <GitMerge className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>
                                <strong className="font-semibold">Duplicate Ticket Prevented</strong>
                                {em.matchedSimilarity !== null
                                  ? ` · Composite Similarity: ${Math.round(em.matchedSimilarity * 100)}%`
                                  : ''}
                                {em.mergeReason ? ` · ${em.mergeReason}` : ''}
                              </span>
                            </div>
                          )}
                          <p className="mt-2 text-slate-600 dark:text-slate-300 text-xs leading-relaxed whitespace-pre-line">
                            {em.body}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
