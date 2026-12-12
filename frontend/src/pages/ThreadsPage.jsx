import React, { useEffect, useState } from 'react';
import { GitBranch, Mail, ChevronDown, ChevronRight, ExternalLink, CopyCheck } from 'lucide-react';
import { api } from '../api/client';
import { CategoryBadge, StatusBadge, UrgencyBadge } from '../components/Badge';
import { formatDateTime } from '../utils/formatters';

export default function ThreadsPage({ globalSearch, onOpenTicket }) {
  const [threads, setThreads] = useState([]);
  const [expandedId, setExpandedId] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadThreads = async () => {
    setLoading(true);
    try {
      const data = await api.getThreads(globalSearch);
      setThreads(data);
      // Auto-expand first multi-email thread to highlight context-aware threading
      const multi = data.find((t) => t.email_count > 1);
      if (multi) setExpandedId(multi.id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadThreads();
  }, [globalSearch]);

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 text-brand-700 flex items-center justify-center">
            <GitBranch className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Context-Aware Email Threads</h2>
            <p className="text-xs text-slate-500">
              Multi-email customer conversations grouped via sender matching, Order IDs, and TF-IDF Cosine Similarity
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-cyan-50 text-cyan-800 font-semibold border border-cyan-200">
            {threads.filter((t) => t.email_count > 1).length} Multi-Email Threads
          </span>
          <span className="px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-medium">
            {threads.length} Total Threads
          </span>
        </div>
      </div>

      {loading ? (
        <div className="py-16 text-center text-sm text-slate-500">Loading email threads...</div>
      ) : threads.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          No conversation threads found.
        </div>
      ) : (
        <div className="space-y-3">
          {threads.map((thr) => {
            const isOpen = expandedId === thr.id;
            return (
              <div
                key={thr.id}
                className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden"
              >
                <div
                  onClick={() => setExpandedId(isOpen ? null : thr.id)}
                  className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 cursor-pointer hover:bg-slate-50 transition"
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="mt-1 text-slate-400">
                      {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-bold text-slate-700">{thr.thread_code}</span>
                        {thr.ticket_code && (
                          <span className="text-xs font-semibold text-brand-700 bg-brand-50 border border-cyan-200 px-2 py-0.5 rounded">
                            {thr.ticket_code}
                          </span>
                        )}
                        {thr.ticket_urgency && <UrgencyBadge value={thr.ticket_urgency} />}
                        {thr.ticket_status && <StatusBadge value={thr.ticket_status} />}
                        {thr.email_count > 1 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-cyan-100 text-cyan-800 px-2 py-0.5 rounded-full">
                            <CopyCheck className="w-3 h-3" /> {thr.email_count} Emails Merged
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 mt-1">{thr.subject}</h3>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {thr.customer_name} ({thr.customer_email}) • Order: {thr.order_id} • Last activity: {formatDateTime(thr.last_activity_at)}
                      </div>
                    </div>
                  </div>

                  {thr.ticket_id && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenTicket(thr.ticket_id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-navy-900 text-white hover:bg-navy-800 transition shrink-0"
                    >
                      View Ticket <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isOpen && (
                  <div className="border-t border-slate-200 bg-slate-50/70 p-5 space-y-3">
                    {thr.emails.map((em, idx) => (
                      <div
                        key={em.id}
                        className={`rounded-xl border p-4 bg-white ${
                          em.is_duplicate ? 'border-cyan-200' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <Mail className="w-3.5 h-3.5 text-brand-600" />
                            <span className="text-xs font-semibold text-slate-900">
                              Message #{idx + 1}: {em.subject}
                            </span>
                            <CategoryBadge value={em.final_category} />
                            {em.is_duplicate && (
                              <span className="text-[11px] font-medium bg-cyan-50 text-cyan-800 border border-cyan-200 px-2 py-0.5 rounded-full">
                                Follow-up / Duplicate Prevented • {Math.round(em.similarity_score * 100)}% Match
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-400">{formatDateTime(em.received_at)}</span>
                        </div>
                        <p className="text-xs text-slate-700 mt-2 whitespace-pre-line leading-relaxed">{em.body}</p>
                        {em.match_reason && (
                          <div className="mt-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                            Threading Signal: {em.match_reason}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
