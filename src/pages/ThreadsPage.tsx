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
import {
  api,
  categoryShortLabel,
  formatShortDateTime,
  slaTextColor,
  urgencyTextColor,
} from '../lib/api.ts';
import { CategoryIcon } from '../components/CategoryIcon.tsx';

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
    0
  );
  const multiEmailThreadCount = threads.filter((t) => t.messageCount > 1).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-medium tracking-tight text-white">
            Context-Aware Email Threads &amp; Duplicate Prevention
          </h2>
          <p className="text-sm text-gray-300 mt-0.5">
            Follow-up messages matched via TF-IDF cosine similarity, Order ID extraction, and
            contextual cues—merged without creating duplicate tickets.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-white/5 border border-white/15 rounded-lg">
            <button
              type="button"
              onClick={() => setMultiOnly(true)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                multiOnly ? 'bg-white text-black' : 'text-gray-300 hover:text-white'
              }`}
            >
              Merged Threads ({multiEmailThreadCount})
            </button>
            <button
              type="button"
              onClick={() => setMultiOnly(false)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                !multiOnly ? 'bg-white text-black' : 'text-gray-300 hover:text-white'
              }`}
            >
              All Threads ({threads.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => loadThreads(false)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white liquid-glass border border-white/20 rounded-lg hover:bg-white hover:text-black transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">Duplicate Tickets Prevented</div>
          <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
            {totalDuplicatesPrevented}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">
            Follow-up emails appended to existing issues
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">Multi-Message Threads</div>
          <div className="text-2xl font-mono font-semibold text-white mt-1 tabular-nums">
            {multiEmailThreadCount}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">
            Conversations with 2+ related customer emails
          </div>
        </div>
        <div className="bg-zinc-950 border border-white/15 rounded-xl p-4">
          <div className="text-xs text-gray-400">Manual Review Queue</div>
          <div
            className={`text-2xl font-mono font-semibold mt-1 tabular-nums ${
              manualReviewQueue.length > 0 ? 'text-amber-400' : 'text-emerald-400'
            }`}
          >
            {manualReviewQueue.length}
          </div>
          <div className="text-xs text-gray-400 mt-0.5">
            Low-confidence or borderline thread matches
          </div>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-950/50 border border-emerald-500/30 rounded-lg text-xs font-medium text-emerald-300">
          {feedback}
        </div>
      )}

      {/* Manual Review Queue */}
      {manualReviewQueue.length > 0 && (
        <section className="bg-zinc-950 border border-amber-400/30 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-amber-950/30 border-b border-amber-400/20 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <h3 className="text-sm font-medium text-amber-200">
                Manual Review Queue ({manualReviewQueue.length})
              </h3>
              <p className="text-xs text-amber-300/80">
                Uncertain thread similarities or low-confidence classifications are routed here
                rather than silently merged or misclassified.
              </p>
            </div>
          </div>
          <div className="divide-y divide-white/10">
            {manualReviewQueue.map((item) => (
              <div
                key={item.email.id}
                className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div className="space-y-1 max-w-2xl">
                  <div className="font-medium text-white">
                    {item.email.subject}{' '}
                    <span className="font-normal text-gray-400">
                      from {item.email.senderName} ({item.email.senderEmail})
                    </span>
                  </div>
                  <p className="text-gray-300 line-clamp-2">{item.email.body}</p>
                  <div className="text-gray-400">
                    Predicted:{' '}
                    <strong className="text-white">{categoryShortLabel(item.email.category)}</strong>{' '}
                    ({item.email.confidence}% confidence)
                    {item.suggestedTicketCode && (
                      <span>
                        {' '}
                        · Candidate thread match:{' '}
                        <strong className="font-mono text-white">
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
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-black bg-white hover:bg-gray-100 rounded-md disabled:opacity-50 cursor-pointer"
                    >
                      <GitMerge className="w-3.5 h-3.5" />
                      Merge into {item.suggestedTicketCode}
                    </button>
                  )}
                  {item.email.ticketId && (
                    <button
                      type="button"
                      onClick={() => onOpenTicket(item.email.ticketId!)}
                      className="px-3 py-1.5 text-xs font-medium text-white border border-white/20 rounded-md hover:bg-white hover:text-black transition-colors cursor-pointer"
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
          <div className="bg-zinc-950 border border-white/15 rounded-xl p-10 text-center text-sm text-gray-400">
            Loading email threads...
          </div>
        ) : displayedThreads.length === 0 ? (
          <div className="bg-zinc-950 border border-white/15 rounded-xl p-10 text-center text-sm text-gray-400">
            <MessagesSquare className="w-6 h-6 text-gray-500 mx-auto mb-2" />
            {multiOnly
              ? 'No multi-email merged threads yet. Load the Sample Inbox or send follow-up emails in Inbox.'
              : 'No email threads found.'}
          </div>
        ) : (
          displayedThreads.map((th) => {
            const expanded = expandedIds.has(th.id);
            return (
              <article
                key={th.id}
                className="bg-zinc-950 border border-white/15 rounded-xl overflow-hidden"
              >
                <div
                  onClick={() => toggleExpand(th.id)}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-white/5 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-400">
                      <span className="font-mono font-semibold text-white">{th.ticketCode}</span>
                      <span>·</span>
                      <span className="font-mono text-gray-500">{th.threadCode}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <CategoryIcon category={th.ticketCategory} className="w-3 h-3" />
                        {categoryShortLabel(th.ticketCategory)}
                      </span>
                      <span>·</span>
                      <span className={urgencyTextColor(th.ticketUrgency)}>
                        {th.ticketUrgency}
                      </span>
                      <span>·</span>
                      <span className={slaTextColor(th.slaStatus)}>{th.slaStatus}</span>
                    </div>
                    <h3 className="text-sm font-medium text-white mt-1 truncate">
                      {th.primarySubject}
                    </h3>
                    <div className="text-xs text-gray-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                      <span className="font-medium text-gray-200">{th.primarySenderName}</span>
                      <span className="font-mono">{th.primarySenderEmail}</span>
                      <span>·</span>
                      <span className="text-white font-medium tabular-nums">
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
                      className="px-3 py-1.5 text-xs font-medium text-white border border-white/20 rounded-md hover:bg-white hover:text-black transition-colors cursor-pointer"
                    >
                      Open Ticket
                    </button>
                    {expanded ? (
                      <ChevronUp className="w-4 h-4 text-gray-400" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-gray-400" />
                    )}
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-white/15 bg-black/50 px-5 py-4 space-y-3">
                    {th.topicKeywords.length > 0 && (
                      <div className="text-xs text-gray-400">
                        Thread Topic Terms:{' '}
                        <span className="font-mono text-gray-200">
                          {th.topicKeywords.join(', ')}
                        </span>
                      </div>
                    )}

                    <div className="divide-y divide-white/10 bg-zinc-950 border border-white/15 rounded-lg">
                      {th.emails.map((em, idx) => (
                        <div key={em.id} className="p-4 text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 font-medium text-white">
                              <Mail className="w-3.5 h-3.5 text-gray-400" />
                              <span>
                                Message #{idx + 1}: {em.subject}
                              </span>
                            </div>
                            <span className="font-mono text-gray-400 tabular-nums">
                              {formatShortDateTime(em.receivedAt)}
                            </span>
                          </div>
                          {em.isDuplicate && (
                            <div className="mt-1.5 text-gray-200 bg-white/10 border border-white/15 px-2.5 py-1.5 rounded-md flex flex-wrap items-center gap-2">
                              <GitMerge className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                              <span>
                                <strong className="text-white">Duplicate Ticket Prevented</strong>
                                {em.matchedSimilarity !== null
                                  ? ` · Composite Similarity: ${Math.round(em.matchedSimilarity * 100)}%`
                                  : ''}
                                {em.mergeReason ? ` · ${em.mergeReason}` : ''}
                              </span>
                            </div>
                          )}
                          <p className="mt-2 text-gray-300 text-xs leading-relaxed whitespace-pre-line">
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
