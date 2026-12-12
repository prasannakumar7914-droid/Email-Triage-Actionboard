export type EmailCategory =
  | 'BUG REPORT'
  | 'REFUND REQUEST'
  | 'GENERAL INQUIRY'
  | 'SPAM';

export type SentimentLabel = 'Positive' | 'Negative' | 'Neutral';

export type UrgencyLevel = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type TicketStatus = 'NEW' | 'DRAFT READY' | 'TICKET CREATED' | 'RESOLVED';

export type SlaStatus = 'Within SLA' | 'Approaching Deadline' | 'Overdue' | 'Resolved';

export interface EmailRecord {
  id: number;
  externalRef: string | null;
  senderName: string;
  senderEmail: string;
  subject: string;
  body: string;
  receivedAt: string;
  category: EmailCategory;
  confidence: number;
  reasoningTags: string[];
  detectedKeywords: string[];
  sentiment: SentimentLabel;
  sentimentScore: number;
  urgency: UrgencyLevel;
  priorityScore: number;
  urgencyReason: string;
  extractedCustomerName: string;
  extractedOrderId: string;
  extractedAccountId: string;
  issueSummary: string;
  requestedAction: string;
  isDuplicate: boolean;
  matchedSimilarity: number | null;
  mergeReason: string | null;
  needsManualReview: boolean;
  suggestedTicketId: number | null;
  ticketId: number | null;
  threadId: number | null;
  createdAt: string;
}

export interface TicketRecord {
  id: number;
  ticketCode: string;
  customerName: string;
  customerEmail: string;
  subject: string;
  category: EmailCategory;
  confidence: number;
  manualCategoryOverride: boolean;
  reasoningTags: string[];
  detectedKeywords: string[];
  sentiment: SentimentLabel;
  urgency: UrgencyLevel;
  priorityScore: number;
  urgencyReason: string;
  status: TicketStatus;
  orderId: string;
  accountId: string;
  issueSummary: string;
  requestedAction: string;
  slaHours: number;
  slaDeadline: string;
  slaStatus: SlaStatus;
  remainingMs: number;
  elapsedPct: number;
  isEscalated: boolean;
  escalatedAt: string | null;
  routingQueue: string;
  emailCount: number;
  duplicateCount: number;
  needsManualReview: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

export interface TicketHistoryRecord {
  id: number;
  ticketId: number;
  eventType: string;
  description: string;
  actor: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface ReplyDraftRecord {
  id: number;
  ticketId: number;
  subjectLine: string;
  body: string;
  groundedNotes: string[];
  version: number;
  isEdited: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface TicketDetailResponse {
  ticket: TicketRecord;
  emails: EmailRecord[];
  history: TicketHistoryRecord[];
  replyDraft: ReplyDraftRecord | null;
}

export interface ThreadRecord {
  id: number;
  threadCode: string;
  ticketId: number;
  ticketCode: string;
  ticketStatus: TicketStatus;
  ticketUrgency: UrgencyLevel;
  ticketCategory: EmailCategory;
  slaStatus: SlaStatus;
  primarySenderName: string;
  primarySenderEmail: string;
  primarySubject: string;
  topicKeywords: string[];
  messageCount: number;
  mergedDuplicatesCount: number;
  lastActivityAt: string;
  createdAt: string;
  emails: EmailRecord[];
}

export interface SlaConfiguration {
  id: number;
  ruleKey: string;
  label: string;
  category: EmailCategory;
  urgencyFilter: UrgencyLevel | 'ANY';
  durationHours: number;
  warningThresholdPct: number;
  autoEscalate: boolean;
  updatedAt: string;
}

export interface ApplicationSettings {
  autoMergeThreshold: number;
  manualReviewThreshold: number;
  lowConfidenceThreshold: number;
  highValueRefundRouting: boolean;
  highValueRefundThreshold: number;
  highValueRefundQueue: string;
  criticalBugQueue: string;
  autoEscalationEnabled: boolean;
  autoEscalateApproaching: boolean;
}

export interface DashboardStatsResponse {
  summary: {
    totalEmailsReceived: number;
    totalTickets: number;
    criticalIssues: number;
    highPriorityIssues: number;
    pendingTickets: number;
    resolvedTickets: number;
    duplicateEmailsPrevented: number;
    slaBreaches: number;
    approachingDeadlines: number;
    manualReviewPending: number;
  };
  charts: {
    byCategory: Array<{ name: string; count: number }>;
    byUrgency: Array<{ name: string; count: number }>;
    byStatus: Array<{ name: string; count: number }>;
    bySentiment: Array<{ name: string; count: number }>;
    processingTrends: Array<{ label: string; emails: number; tickets: number; duplicates: number }>;
  };
  recentActivity: Array<{
    id: number;
    ticketId: number;
    ticketCode: string;
    eventType: string;
    description: string;
    actor: string;
    createdAt: string;
  }>;
  priorityActionQueue: TicketRecord[];
}

export interface IssueCluster {
  clusterId: string;
  title: string;
  category: EmailCategory;
  keywords: string[];
  affectedCustomers: number;
  ticketCount: number;
  ticketCodes: string[];
  ticketIds: number[];
  highestUrgency: UrgencyLevel;
}

export interface AnalyticsResponse {
  totalEmailsProcessed: number;
  totalTickets: number;
  resolvedTickets: number;
  resolutionRatePct: number;
  averageTicketAgeHours: number;
  slaBreachPct: number;
  duplicatePreventionRatePct: number;
  duplicateEmailsPrevented: number;
  manualReviewCount: number;
  categoryDistribution: Array<{ name: string; count: number; pct: number }>;
  urgencyDistribution: Array<{ name: string; count: number; pct: number }>;
  sentimentDistribution: Array<{ name: string; count: number; pct: number }>;
  statusDistribution: Array<{ name: string; count: number; pct: number }>;
  processingTrends: Array<{ label: string; emails: number; tickets: number; duplicates: number }>;
  routingBreakdown: Array<{ queue: string; count: number }>;
  issueClusters: IssueCluster[];
}

export interface ProcessEmailResult {
  email: EmailRecord;
  ticket: TicketRecord;
  action: 'CREATED_TICKET' | 'MERGED_INTO_TICKET' | 'FLAGGED_MANUAL_REVIEW';
  duplicatePrevented: boolean;
  similarityScore: number | null;
  explanation: string;
}

export interface BulkUploadResult {
  totalDetected: number;
  successfullyProcessed: number;
  failedRecords: number;
  duplicateRecords: number;
  newTicketsCreated: number;
  manualReviewFlagged: number;
  errors: Array<{ row: number; reason: string }>;
}
