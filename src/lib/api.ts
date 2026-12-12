import type {
  AnalyticsResponse,
  ApplicationSettings,
  BulkUploadResult,
  DashboardStatsResponse,
  EmailCategory,
  EmailRecord,
  ProcessEmailResult,
  ReplyDraftRecord,
  SentimentLabel,
  SlaConfiguration,
  SlaStatus,
  ThreadRecord,
  TicketDetailResponse,
  TicketRecord,
  TicketStatus,
  UrgencyLevel,
} from '../../shared/types.ts';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const details = Array.isArray(data.details) ? ` (${data.details.join(', ')})` : '';
    throw new Error((data.error || `Request failed (${res.status})`) + details);
  }
  return data as T;
}

export const api = {
  getDashboardStats: () => requestJson<DashboardStatsResponse>('/api/dashboard/stats'),

  processEmail: (payload: {
    senderName: string;
    senderEmail: string;
    subject: string;
    body: string;
    receivedAt?: string;
  }) =>
    requestJson<ProcessEmailResult>('/api/emails/process', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  uploadBulkEmails: (format: 'csv' | 'json', content: string) =>
    requestJson<BulkUploadResult>('/api/emails/upload', {
      method: 'POST',
      body: JSON.stringify({ format, content }),
    }),

  loadSampleInbox: () =>
    requestJson<{
      totalInDataset: number;
      newlyProcessed: number;
      alreadyLoaded: number;
      newTicketsCreated: number;
      duplicatesPrevented: number;
      message: string;
    }>('/api/emails/load-samples', { method: 'POST' }),

  getEmails: (params?: { category?: string; search?: string; duplicatesOnly?: boolean }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params?.search) qs.set('search', params.search);
    if (params?.duplicatesOnly) qs.set('duplicatesOnly', 'true');
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ emails: EmailRecord[] }>(`/api/emails${suffix}`);
  },

  getTickets: (params?: {
    category?: string;
    urgency?: string;
    status?: string;
    search?: string;
    sort?: string;
  }) => {
    const qs = new URLSearchParams();
    if (params?.category && params.category !== 'ALL') qs.set('category', params.category);
    if (params?.urgency && params.urgency !== 'ALL') qs.set('urgency', params.urgency);
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    if (params?.sort) qs.set('sort', params.sort);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<{ tickets: TicketRecord[] }>(`/api/tickets${suffix}`);
  },

  getTicketDetail: (ticketId: number) =>
    requestJson<TicketDetailResponse>(`/api/tickets/${ticketId}`),

  updateTicket: (
    ticketId: number,
    payload: Partial<{
      customerName: string;
      subject: string;
      category: EmailCategory;
      urgency: UrgencyLevel;
      orderId: string;
      accountId: string;
      issueSummary: string;
      requestedAction: string;
      routingQueue: string;
      needsManualReview: boolean;
    }>
  ) =>
    requestJson<TicketDetailResponse>(`/api/tickets/${ticketId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  updateTicketStatus: (ticketId: number, status: TicketStatus) =>
    requestJson<TicketDetailResponse>(`/api/tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  generateOrSaveReply: (
    ticketId: number,
    payload: {
      regenerate?: boolean;
      subjectLine?: string;
      body?: string;
      markDraftReady?: boolean;
    }
  ) =>
    requestJson<{ replyDraft: ReplyDraftRecord; ticketDetail: TicketDetailResponse }>(
      `/api/tickets/${ticketId}/generate-reply`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  mergeEmailIntoTicket: (targetTicketId: number, emailId: number) =>
    requestJson<TicketDetailResponse>(`/api/tickets/${targetTicketId}/merge-email`, {
      method: 'POST',
      body: JSON.stringify({ emailId }),
    }),

  simulateSlaBreach: (ticketId: number, mode: 'overdue' | 'approaching' = 'overdue') =>
    requestJson<TicketDetailResponse>(`/api/tickets/${ticketId}/simulate-sla-breach`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  getThreads: () =>
    requestJson<{
      threads: ThreadRecord[];
      manualReviewQueue: Array<{
        email: EmailRecord;
        suggestedTicketCode: string | null;
        suggestedTicketSubject: string | null;
      }>;
    }>('/api/threads'),

  getAnalytics: () => requestJson<AnalyticsResponse>('/api/analytics'),

  getSlaData: () =>
    requestJson<{
      summary: {
        withinSla: number;
        approachingDeadline: number;
        overdue: number;
        resolved: number;
        escalatedTotal: number;
      };
      tickets: TicketRecord[];
      configurations: SlaConfiguration[];
      escalationEvents: Array<{
        id: number;
        ticketId: number;
        ticketCode: string;
        subject: string;
        eventType: string;
        description: string;
        createdAt: string;
      }>;
    }>('/api/sla'),

  updateSlaConfigurations: (
    configs: Array<{
      ruleKey: string;
      durationHours: number;
      warningThresholdPct: number;
      autoEscalate: boolean;
    }>
  ) =>
    requestJson<{ configurations: SlaConfiguration[] }>('/api/sla/configuration', {
      method: 'PUT',
      body: JSON.stringify({ configs }),
    }),

  getSettings: () =>
    requestJson<{
      settings: ApplicationSettings;
      slaConfigurations: SlaConfiguration[];
    }>('/api/settings'),

  updateSettings: (payload: Partial<ApplicationSettings>) =>
    requestJson<{ settings: ApplicationSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  resetDatabase: () =>
    requestJson<{ success: boolean; message: string }>('/api/system/reset', {
      method: 'POST',
    }),
};

/**
 * Formats a live server-anchored SLA countdown string (e.g., "03h 14m 22s left" or "Overdue by 01h 48m").
 */
export function formatSlaCountdown(
  slaDeadline: string,
  status: TicketStatus,
  nowMs: number
): string {
  if (status === 'RESOLVED') return 'Resolved';
  const diffMs = new Date(slaDeadline).getTime() - nowMs;
  const absSec = Math.floor(Math.abs(diffMs) / 1000);
  const hours = Math.floor(absSec / 3600);
  const minutes = Math.floor((absSec % 3600) / 60);
  const seconds = absSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (diffMs <= 0) {
    return `Overdue ${pad(hours)}h ${pad(minutes)}m`;
  }
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s left`;
}

export function formatShortDateTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 48) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function urgencyTextColor(urgency: UrgencyLevel): string {
  switch (urgency) {
    case 'CRITICAL':
      return 'text-red-600 dark:text-red-400 font-semibold';
    case 'HIGH':
      return 'text-orange-600 dark:text-orange-400 font-semibold';
    case 'MEDIUM':
      return 'text-amber-600 dark:text-amber-400 font-medium';
    case 'LOW':
      return 'text-emerald-600 dark:text-emerald-400 font-medium';
  }
}

export function slaTextColor(slaStatus: SlaStatus): string {
  switch (slaStatus) {
    case 'Overdue':
      return 'text-red-600 dark:text-red-400 font-semibold';
    case 'Approaching Deadline':
      return 'text-amber-600 dark:text-amber-400 font-semibold';
    case 'Within SLA':
      return 'text-emerald-600 dark:text-emerald-400 font-medium';
    case 'Resolved':
      return 'text-slate-500 dark:text-slate-400 font-medium';
  }
}

export function sentimentTextColor(sentiment: SentimentLabel): string {
  switch (sentiment) {
    case 'Positive':
      return 'text-emerald-600 dark:text-emerald-400 font-medium';
    case 'Negative':
      return 'text-red-600 dark:text-red-400 font-medium';
    case 'Neutral':
      return 'text-slate-500 dark:text-slate-400';
  }
}

export function categoryShortLabel(category: EmailCategory): string {
  switch (category) {
    case 'BUG REPORT':
      return 'Bug Report';
    case 'REFUND REQUEST':
      return 'Refund Request';
    case 'GENERAL INQUIRY':
      return 'General Inquiry';
    case 'SPAM':
      return 'Spam';
  }
}
