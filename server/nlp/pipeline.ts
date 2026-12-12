import type { DatabaseSync } from 'node:sqlite';
import type {
  BulkUploadResult,
  EmailCategory,
  EmailRecord,
  IssueCluster,
  ProcessEmailResult,
  ReplyDraftRecord,
  SentimentLabel,
  TicketDetailResponse,
  TicketHistoryRecord,
  TicketRecord,
  TicketStatus,
  UrgencyLevel,
} from '../../shared/types.ts';
import { getApplicationSettings, getSlaConfigurations } from '../db.ts';
import { classifyEmail } from './classifier.ts';
import { extractEmailDetails } from './extractor.ts';
import { generateReplyDraft } from './replyGenerator.ts';
import { analyzeSentiment } from './sentiment.ts';
import {
  assignRoutingQueue,
  calculateSlaMetrics,
  resolveSlaRule,
  syncSlaStatuses,
} from './slaEngine.ts';
import {
  computeTextPairSimilarity,
  extractUnigramKeywords,
} from './textUtils.ts';
import { evaluateThreadMatch } from './threading.ts';
import { escalateUrgencyOneLevel, scoreUrgency, urgencyRank } from './urgency.ts';

export interface IncomingEmailInput {
  externalRef?: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  body: string;
  receivedAt?: string;
}

function safeParseArray(jsonStr: unknown): string[] {
  if (typeof jsonStr !== 'string') return [];
  try {
    const parsed = JSON.parse(jsonStr);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function mapEmailRow(row: Record<string, unknown>): EmailRecord {
  return {
    id: Number(row.id),
    externalRef: row.external_ref ? String(row.external_ref) : null,
    senderName: String(row.sender_name),
    senderEmail: String(row.sender_email),
    subject: String(row.subject),
    body: String(row.body),
    receivedAt: String(row.received_at),
    category: String(row.category) as EmailCategory,
    confidence: Number(row.confidence),
    reasoningTags: safeParseArray(row.reasoning_tags),
    detectedKeywords: safeParseArray(row.detected_keywords),
    sentiment: String(row.sentiment) as SentimentLabel,
    sentimentScore: Number(row.sentiment_score),
    urgency: String(row.urgency) as UrgencyLevel,
    priorityScore: Number(row.priority_score),
    urgencyReason: String(row.urgency_reason),
    extractedCustomerName: String(row.extracted_customer_name),
    extractedOrderId: String(row.extracted_order_id),
    extractedAccountId: String(row.extracted_account_id),
    issueSummary: String(row.issue_summary),
    requestedAction: String(row.requested_action),
    isDuplicate: Boolean(row.is_duplicate),
    matchedSimilarity:
      row.matched_similarity !== null && row.matched_similarity !== undefined
        ? Number(row.matched_similarity)
        : null,
    mergeReason: row.merge_reason ? String(row.merge_reason) : null,
    needsManualReview: Boolean(row.needs_manual_review),
    suggestedTicketId:
      row.suggested_ticket_id !== null && row.suggested_ticket_id !== undefined
        ? Number(row.suggested_ticket_id)
        : null,
    ticketId:
      row.ticket_id !== null && row.ticket_id !== undefined ? Number(row.ticket_id) : null,
    threadId:
      row.thread_id !== null && row.thread_id !== undefined ? Number(row.thread_id) : null,
    createdAt: String(row.created_at),
  };
}

export function mapTicketRow(
  row: Record<string, unknown>,
  configs?: ReturnType<typeof getSlaConfigurations>,
  nowMs = Date.now()
): TicketRecord {
  const category = String(row.category) as EmailCategory;
  const urgency = String(row.urgency) as UrgencyLevel;
  const status = String(row.status) as TicketStatus;
  const slaHours = Number(row.sla_hours);
  const slaDeadline = String(row.sla_deadline);
  const createdAt = String(row.created_at);

  const rule = configs ? resolveSlaRule(configs, category, urgency) : undefined;
  const liveSla = calculateSlaMetrics({
    createdAt,
    slaHours,
    slaDeadline,
    status,
    warningThresholdPct: rule?.warningThresholdPct ?? 80,
    nowMs,
  });

  return {
    id: Number(row.id),
    ticketCode: String(row.ticket_code),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    subject: String(row.subject),
    category,
    confidence: Number(row.confidence),
    manualCategoryOverride: Boolean(row.manual_category_override),
    reasoningTags: safeParseArray(row.reasoning_tags),
    detectedKeywords: safeParseArray(row.detected_keywords),
    sentiment: String(row.sentiment) as SentimentLabel,
    urgency,
    priorityScore: Number(row.priority_score),
    urgencyReason: String(row.urgency_reason),
    status,
    orderId: String(row.order_id),
    accountId: String(row.account_id),
    issueSummary: String(row.issue_summary),
    requestedAction: String(row.requested_action),
    slaHours,
    slaDeadline,
    slaStatus: liveSla.slaStatus,
    remainingMs: liveSla.remainingMs,
    elapsedPct: liveSla.elapsedPct,
    isEscalated: Boolean(row.is_escalated),
    escalatedAt: row.escalated_at ? String(row.escalated_at) : null,
    routingQueue: String(row.routing_queue),
    emailCount: Number(row.email_count),
    duplicateCount: Number(row.duplicate_count),
    needsManualReview: Boolean(row.needs_manual_review),
    createdAt,
    updatedAt: String(row.updated_at),
    resolvedAt: row.resolved_at ? String(row.resolved_at) : null,
  };
}

export function mapReplyDraftRow(row: Record<string, unknown>): ReplyDraftRecord {
  return {
    id: Number(row.id),
    ticketId: Number(row.ticket_id),
    subjectLine: String(row.subject_line),
    body: String(row.body),
    groundedNotes: safeParseArray(row.grounded_notes),
    version: Number(row.version),
    isEdited: Boolean(row.is_edited),
    updatedAt: String(row.updated_at),
    createdAt: String(row.created_at),
  };
}

function nextTicketCode(db: DatabaseSync): string {
  const row = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM tickets').get() as {
    max_id: number;
  };
  return `TKT-${1001 + Number(row.max_id)}`;
}

function nextThreadCode(db: DatabaseSync): string {
  const row = db
    .prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM email_threads')
    .get() as { max_id: number };
  return `THR-${2001 + Number(row.max_id)}`;
}

function parseReceivedAt(input?: string): string {
  if (!input || !input.trim()) return new Date().toISOString();
  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString();
  return parsed.toISOString();
}

/**
 * Full end-to-end NLP triage pipeline for a single incoming email.
 */
export function processIncomingEmail(
  db: DatabaseSync,
  input: IncomingEmailInput
): ProcessEmailResult {
  const settings = getApplicationSettings(db);
  const slaConfigs = getSlaConfigurations(db);

  // Guard against duplicate externalRef (used by idempotent Sample Inbox loader)
  if (input.externalRef) {
    const existingEmail = db
      .prepare('SELECT * FROM emails WHERE external_ref = ?')
      .get(input.externalRef) as Record<string, unknown> | undefined;

    if (existingEmail && existingEmail.ticket_id) {
      const existingTicket = db
        .prepare('SELECT * FROM tickets WHERE id = ?')
        .get(Number(existingEmail.ticket_id)) as Record<string, unknown>;
      return {
        email: mapEmailRow(existingEmail),
        ticket: mapTicketRow(existingTicket, slaConfigs),
        action: Boolean(existingEmail.is_duplicate) ? 'MERGED_INTO_TICKET' : 'CREATED_TICKET',
        duplicatePrevented: Boolean(existingEmail.is_duplicate),
        similarityScore:
          existingEmail.matched_similarity !== null
            ? Number(existingEmail.matched_similarity)
            : null,
        explanation: 'Already ingested (idempotent reference match)',
      };
    }
  }

  const receivedAt = parseReceivedAt(input.receivedAt);
  const nowIso = new Date().toISOString();

  // 1. Classification
  const classification = classifyEmail(
    input.subject,
    input.body,
    settings.lowConfidenceThreshold
  );

  // 2. Sentiment Analysis
  const sentiment = analyzeSentiment(input.subject, input.body);

  // 3. Information Extraction
  const extracted = extractEmailDetails({
    senderName: input.senderName,
    senderEmail: input.senderEmail,
    subject: input.subject,
    body: input.body,
    receivedAt,
    category: classification.category,
  });

  // 4. Context-Aware Threading & Duplicate Ticket Prevention
  const threadMatch = evaluateThreadMatch({
    db,
    senderEmail: input.senderEmail,
    subject: input.subject,
    body: input.body,
    category: classification.category,
    orderId: extracted.orderId,
    accountId: extracted.accountId,
    settings,
  });

  // CASE A: Merge follow-up / duplicate into existing ticket
  if (threadMatch.decision === 'MERGE' && threadMatch.matchedTicketId) {
    const existingTicket = db
      .prepare('SELECT * FROM tickets WHERE id = ?')
      .get(threadMatch.matchedTicketId) as Record<string, unknown>;

    const existingThread = db
      .prepare('SELECT * FROM email_threads WHERE ticket_id = ?')
      .get(threadMatch.matchedTicketId) as Record<string, unknown> | undefined;

    const newEmailCount = Number(existingTicket.email_count) + 1;
    const newDuplicateCount = Number(existingTicket.duplicate_count) + 1;

    // Recalculate urgency considering follow-up frequency
    const urgencyEval = scoreUrgency({
      subject: input.subject,
      body: input.body,
      category: String(existingTicket.category) as EmailCategory,
      sentiment: sentiment.sentiment,
      followUpCount: newDuplicateCount,
      isSlaOverdue: String(existingTicket.sla_status) === 'Overdue',
    });

    const currentUrgency = String(existingTicket.urgency) as UrgencyLevel;
    let updatedUrgency = currentUrgency;
    if (urgencyRank(urgencyEval.urgency) > urgencyRank(currentUrgency)) {
      updatedUrgency = urgencyEval.urgency;
    } else if (newDuplicateCount >= 2 && currentUrgency !== 'CRITICAL') {
      updatedUrgency = escalateUrgencyOneLevel(currentUrgency);
    }

    const updatedPriority = Math.min(
      100,
      Math.max(Number(existingTicket.priority_score) + 8, urgencyEval.priorityScore)
    );
    const updatedUrgencyReason =
      updatedUrgency !== currentUrgency
        ? `Escalated from ${currentUrgency} to ${updatedUrgency} after follow-up #${newDuplicateCount}: ${urgencyEval.urgencyReason}`
        : `${String(existingTicket.urgency_reason)} (+${newDuplicateCount} follow-up message${newDuplicateCount > 1 ? 's' : ''})`;

    // Enrich missing Order/Account IDs if the follow-up provided them
    const mergedOrderId =
      String(existingTicket.order_id) === 'Not Provided' && extracted.orderId !== 'Not Provided'
        ? extracted.orderId
        : String(existingTicket.order_id);
    const mergedAccountId =
      String(existingTicket.account_id) === 'Not Provided' && extracted.accountId !== 'Not Provided'
        ? extracted.accountId
        : String(existingTicket.account_id);
    const mergedCustomerName =
      String(existingTicket.customer_name) === 'Not Provided' &&
      extracted.customerName !== 'Not Provided'
        ? extracted.customerName
        : String(existingTicket.customer_name);

    const lastActivity =
      new Date(receivedAt).getTime() > new Date(String(existingTicket.updated_at)).getTime()
        ? receivedAt
        : nowIso;

    // Insert email linked to existing ticket & thread
    const insertEmailRes = db
      .prepare(
        `INSERT INTO emails (
          external_ref, sender_name, sender_email, subject, body, received_at,
          category, confidence, reasoning_tags, detected_keywords,
          sentiment, sentiment_score, urgency, priority_score, urgency_reason,
          extracted_customer_name, extracted_order_id, extracted_account_id,
          issue_summary, requested_action, is_duplicate, matched_similarity,
          merge_reason, needs_manual_review, suggested_ticket_id, ticket_id, thread_id, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0, NULL, ?, ?, ?)`
      )
      .run(
        input.externalRef || null,
        input.senderName.trim() || extracted.customerName,
        input.senderEmail.trim(),
        input.subject.trim(),
        input.body.trim(),
        receivedAt,
        String(existingTicket.category),
        classification.confidence,
        JSON.stringify(classification.reasoningTags),
        JSON.stringify(classification.detectedKeywords),
        sentiment.sentiment,
        sentiment.score,
        updatedUrgency,
        updatedPriority,
        urgencyEval.urgencyReason,
        extracted.customerName,
        extracted.orderId,
        extracted.accountId,
        extracted.issueSummary,
        extracted.requestedAction,
        threadMatch.similarityScore,
        threadMatch.reason,
        threadMatch.matchedTicketId,
        existingThread ? Number(existingThread.id) : null,
        nowIso
      );

    // If follow-up escalated urgency, tighten SLA deadline and update routing queue if applicable
    let mergedSlaHours = Number(existingTicket.sla_hours);
    let mergedSlaDeadline = String(existingTicket.sla_deadline);
    let mergedRoutingQueue = String(existingTicket.routing_queue);

    if (updatedUrgency !== currentUrgency) {
      const nextRule = resolveSlaRule(
        slaConfigs,
        String(existingTicket.category) as EmailCategory,
        updatedUrgency
      );
      if (nextRule.durationHours < mergedSlaHours) {
        mergedSlaHours = nextRule.durationHours;
        const createdMs = new Date(String(existingTicket.created_at)).getTime();
        mergedSlaDeadline = new Date(createdMs + mergedSlaHours * 3600 * 1000).toISOString();
      }
      mergedRoutingQueue = assignRoutingQueue({
        category: String(existingTicket.category) as EmailCategory,
        urgency: updatedUrgency,
        body: `${String(existingTicket.subject)} ${input.subject} ${input.body}`,
        highValueRefundRouting: settings.highValueRefundRouting,
        highValueRefundThreshold: settings.highValueRefundThreshold,
        highValueRefundQueue: settings.highValueRefundQueue,
        criticalBugQueue: settings.criticalBugQueue,
      });
    }

    // Update existing ticket
    db.prepare(
      `UPDATE tickets
       SET customer_name = ?, order_id = ?, account_id = ?,
           urgency = ?, priority_score = ?, urgency_reason = ?,
           sla_hours = ?, sla_deadline = ?, routing_queue = ?,
           sentiment = ?, email_count = ?, duplicate_count = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      mergedCustomerName,
      mergedOrderId,
      mergedAccountId,
      updatedUrgency,
      updatedPriority,
      updatedUrgencyReason,
      mergedSlaHours,
      mergedSlaDeadline,
      mergedRoutingQueue,
      sentiment.sentiment === 'Negative' ? 'Negative' : String(existingTicket.sentiment),
      newEmailCount,
      newDuplicateCount,
      lastActivity,
      threadMatch.matchedTicketId
    );

    // Update thread metadata
    if (existingThread) {
      const existingKeywords = safeParseArray(existingThread.topic_keywords);
      const newKw = extractUnigramKeywords(`${input.subject} ${input.body}`, 6);
      const mergedKw = Array.from(new Set([...existingKeywords, ...newKw])).slice(0, 10);

      db.prepare(
        `UPDATE email_threads
         SET message_count = ?, merged_duplicates_count = ?, topic_keywords = ?, last_activity_at = ?
         WHERE id = ?`
      ).run(
        newEmailCount,
        newDuplicateCount,
        JSON.stringify(mergedKw),
        lastActivity,
        Number(existingThread.id)
      );
    }

    // Record audit history event
    db.prepare(
      `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
       VALUES (?, 'DUPLICATE_PREVENTED', ?, 'Thread Matcher', ?, ?)`
    ).run(
      threadMatch.matchedTicketId,
      `Prevented duplicate ticket and merged follow-up email "${input.subject.trim()}" into ${String(existingTicket.ticket_code)}. ${threadMatch.reason}.`,
      JSON.stringify({
        emailId: Number(insertEmailRes.lastInsertRowid),
        similarityScore: threadMatch.similarityScore,
        escalatedUrgency: updatedUrgency !== currentUrgency ? updatedUrgency : null,
      }),
      nowIso
    );

    // Refresh auto-generated reply draft if operator has not manually edited it yet
    const existingDraft = db
      .prepare('SELECT id, is_edited, version FROM reply_drafts WHERE ticket_id = ?')
      .get(threadMatch.matchedTicketId) as
      | { id: number; is_edited: number; version: number }
      | undefined;

    if (!existingDraft || !existingDraft.is_edited) {
      const refreshedDraft = generateReplyDraft({
        customerName: mergedCustomerName,
        ticketCode: String(existingTicket.ticket_code),
        subject: String(existingTicket.subject),
        category: String(existingTicket.category) as EmailCategory,
        sentiment:
          sentiment.sentiment === 'Negative'
            ? 'Negative'
            : (String(existingTicket.sentiment) as SentimentLabel),
        urgency: updatedUrgency,
        orderId: mergedOrderId,
        accountId: mergedAccountId,
        issueSummary: String(existingTicket.issue_summary),
        requestedAction: String(existingTicket.requested_action),
        emailCount: newEmailCount,
        routingQueue: String(existingTicket.routing_queue),
      });

      if (existingDraft) {
        db.prepare(
          `UPDATE reply_drafts SET subject_line = ?, body = ?, grounded_notes = ?, version = ?, updated_at = ? WHERE id = ?`
        ).run(
          refreshedDraft.subjectLine,
          refreshedDraft.body,
          JSON.stringify(refreshedDraft.groundedNotes),
          existingDraft.version + 1,
          nowIso,
          existingDraft.id
        );
      } else {
        db.prepare(
          `INSERT INTO reply_drafts (ticket_id, subject_line, body, grounded_notes, version, is_edited, updated_at, created_at)
           VALUES (?, ?, ?, ?, 1, 0, ?, ?)`
        ).run(
          threadMatch.matchedTicketId,
          refreshedDraft.subjectLine,
          refreshedDraft.body,
          JSON.stringify(refreshedDraft.groundedNotes),
          nowIso,
          nowIso
        );
      }
    }

    syncSlaStatuses(db);

    const updatedTicketRow = db
      .prepare('SELECT * FROM tickets WHERE id = ?')
      .get(threadMatch.matchedTicketId) as Record<string, unknown>;
    const insertedEmailRow = db
      .prepare('SELECT * FROM emails WHERE id = ?')
      .get(Number(insertEmailRes.lastInsertRowid)) as Record<string, unknown>;

    return {
      email: mapEmailRow(insertedEmailRow),
      ticket: mapTicketRow(updatedTicketRow, slaConfigs),
      action: 'MERGED_INTO_TICKET',
      duplicatePrevented: true,
      similarityScore: threadMatch.similarityScore,
      explanation: threadMatch.reason,
    };
  }

  // CASE B: Create new ticket (or new ticket flagged for Manual Review if uncertain match / low confidence)
  const urgencyEval = scoreUrgency({
    subject: input.subject,
    body: input.body,
    category: classification.category,
    sentiment: sentiment.sentiment,
    followUpCount: 0,
  });

  const slaRule = resolveSlaRule(slaConfigs, classification.category, urgencyEval.urgency);
  const createdMs = new Date(receivedAt).getTime();
  const slaDeadlineIso = new Date(createdMs + slaRule.durationHours * 3600 * 1000).toISOString();
  const initialSla = calculateSlaMetrics({
    createdAt: receivedAt,
    slaHours: slaRule.durationHours,
    slaDeadline: slaDeadlineIso,
    status: 'NEW',
    warningThresholdPct: slaRule.warningThresholdPct,
  });

  const routingQueue = assignRoutingQueue({
    category: classification.category,
    urgency: urgencyEval.urgency,
    body: `${input.subject} ${input.body}`,
    highValueRefundRouting: settings.highValueRefundRouting,
    highValueRefundThreshold: settings.highValueRefundThreshold,
    highValueRefundQueue: settings.highValueRefundQueue,
    criticalBugQueue: settings.criticalBugQueue,
  });

  const ticketCode = nextTicketCode(db);
  const threadCode = nextThreadCode(db);
  const needsReview =
    classification.needsManualReview || threadMatch.decision === 'MANUAL_REVIEW';

  const insertTicketRes = db
    .prepare(
      `INSERT INTO tickets (
        ticket_code, customer_name, customer_email, subject,
        category, confidence, manual_category_override, reasoning_tags, detected_keywords,
        sentiment, urgency, priority_score, urgency_reason, status,
        order_id, account_id, issue_summary, requested_action,
        sla_hours, sla_deadline, sla_status, is_escalated, escalated_at,
        routing_queue, email_count, duplicate_count, needs_manual_review,
        created_at, updated_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, 'NEW', ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, 1, 0, ?, ?, ?, NULL)`
    )
    .run(
      ticketCode,
      extracted.customerName !== 'Not Provided'
        ? extracted.customerName
        : input.senderName.trim() || 'Not Provided',
      input.senderEmail.trim(),
      input.subject.trim(),
      classification.category,
      classification.confidence,
      JSON.stringify(classification.reasoningTags),
      JSON.stringify(classification.detectedKeywords),
      sentiment.sentiment,
      urgencyEval.urgency,
      urgencyEval.priorityScore,
      urgencyEval.urgencyReason,
      extracted.orderId,
      extracted.accountId,
      extracted.issueSummary,
      extracted.requestedAction,
      slaRule.durationHours,
      slaDeadlineIso,
      initialSla.slaStatus,
      routingQueue,
      needsReview ? 1 : 0,
      receivedAt,
      receivedAt
    );

  const ticketId = Number(insertTicketRes.lastInsertRowid);
  const topicKeywords = extractUnigramKeywords(`${input.subject} ${input.body}`, 8);

  const insertThreadRes = db
    .prepare(
      `INSERT INTO email_threads (
        thread_code, ticket_id, primary_sender_email, primary_subject,
        topic_keywords, message_count, merged_duplicates_count, last_activity_at, created_at
      ) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)`
    )
    .run(
      threadCode,
      ticketId,
      input.senderEmail.trim(),
      input.subject.trim(),
      JSON.stringify(topicKeywords),
      receivedAt,
      receivedAt
    );

  const threadId = Number(insertThreadRes.lastInsertRowid);

  const insertEmailRes = db
    .prepare(
      `INSERT INTO emails (
        external_ref, sender_name, sender_email, subject, body, received_at,
        category, confidence, reasoning_tags, detected_keywords,
        sentiment, sentiment_score, urgency, priority_score, urgency_reason,
        extracted_customer_name, extracted_order_id, extracted_account_id,
        issue_summary, requested_action, is_duplicate, matched_similarity,
        merge_reason, needs_manual_review, suggested_ticket_id, ticket_id, thread_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.externalRef || null,
      input.senderName.trim() || extracted.customerName,
      input.senderEmail.trim(),
      input.subject.trim(),
      input.body.trim(),
      receivedAt,
      classification.category,
      classification.confidence,
      JSON.stringify(classification.reasoningTags),
      JSON.stringify(classification.detectedKeywords),
      sentiment.sentiment,
      sentiment.score,
      urgencyEval.urgency,
      urgencyEval.priorityScore,
      urgencyEval.urgencyReason,
      extracted.customerName,
      extracted.orderId,
      extracted.accountId,
      extracted.issueSummary,
      extracted.requestedAction,
      threadMatch.similarityScore > 0 ? threadMatch.similarityScore : null,
      threadMatch.decision === 'MANUAL_REVIEW' ? threadMatch.reason : null,
      needsReview ? 1 : 0,
      threadMatch.decision === 'MANUAL_REVIEW' ? threadMatch.matchedTicketId : null,
      ticketId,
      threadId,
      nowIso
    );

  // Generate initial grounded reply draft automatically
  const draft = generateReplyDraft({
    customerName: extracted.customerName,
    ticketCode,
    subject: input.subject.trim(),
    category: classification.category,
    sentiment: sentiment.sentiment,
    urgency: urgencyEval.urgency,
    orderId: extracted.orderId,
    accountId: extracted.accountId,
    issueSummary: extracted.issueSummary,
    requestedAction: extracted.requestedAction,
    emailCount: 1,
    routingQueue,
  });

  db.prepare(
    `INSERT INTO reply_drafts (ticket_id, subject_line, body, grounded_notes, version, is_edited, updated_at, created_at)
     VALUES (?, ?, ?, ?, 1, 0, ?, ?)`
  ).run(
    ticketId,
    draft.subjectLine,
    draft.body,
    JSON.stringify(draft.groundedNotes),
    nowIso,
    nowIso
  );

  // Record audit history event
  db.prepare(
    `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
     VALUES (?, 'TICKET_CREATED', ?, 'Triage Engine', ?, ?)`
  ).run(
    ticketId,
    `Created ${ticketCode} (${classification.category} · ${classification.confidence}% confidence · ${urgencyEval.urgency} urgency). Assigned ${slaRule.durationHours}h SLA in ${routingQueue}.`,
    JSON.stringify({
      category: classification.category,
      confidence: classification.confidence,
      urgency: urgencyEval.urgency,
      slaHours: slaRule.durationHours,
      needsManualReview: needsReview,
    }),
    nowIso
  );

  if (threadMatch.decision === 'MANUAL_REVIEW') {
    db.prepare(
      `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
       VALUES (?, 'MANUAL_REVIEW_FLAGGED', ?, 'Thread Matcher', ?, ?)`
    ).run(
      ticketId,
      threadMatch.reason,
      JSON.stringify({
        suggestedTicketId: threadMatch.matchedTicketId,
        suggestedTicketCode: threadMatch.matchedTicketCode,
        similarityScore: threadMatch.similarityScore,
      }),
      nowIso
    );
  }

  // Evaluate SLA immediately (important for historical timestamps from sample inbox / CSV uploads)
  syncSlaStatuses(db);

  const finalTicketRow = db
    .prepare('SELECT * FROM tickets WHERE id = ?')
    .get(ticketId) as Record<string, unknown>;
  const finalEmailRow = db
    .prepare('SELECT * FROM emails WHERE id = ?')
    .get(Number(insertEmailRes.lastInsertRowid)) as Record<string, unknown>;

  return {
    email: mapEmailRow(finalEmailRow),
    ticket: mapTicketRow(finalTicketRow, slaConfigs),
    action: threadMatch.decision === 'MANUAL_REVIEW' ? 'FLAGGED_MANUAL_REVIEW' : 'CREATED_TICKET',
    duplicatePrevented: false,
    similarityScore: threadMatch.similarityScore > 0 ? threadMatch.similarityScore : null,
    explanation:
      threadMatch.decision === 'MANUAL_REVIEW'
        ? threadMatch.reason
        : `Created new ticket ${ticketCode} (${classification.category}, ${urgencyEval.urgency})`,
  };
}

/**
 * Manually merge a flagged email/ticket into an existing target ticket (from Manual Review queue).
 */
export function mergeEmailIntoTargetTicket(
  db: DatabaseSync,
  emailId: number,
  targetTicketId: number
): TicketDetailResponse {
  const emailRow = db.prepare('SELECT * FROM emails WHERE id = ?').get(emailId) as
    | Record<string, unknown>
    | undefined;
  const targetTicket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(targetTicketId) as
    | Record<string, unknown>
    | undefined;

  if (!emailRow) throw new Error('Email not found');
  if (!targetTicket) throw new Error('Target ticket not found');

  const sourceTicketId = emailRow.ticket_id ? Number(emailRow.ticket_id) : null;
  if (sourceTicketId === targetTicketId) {
    return getTicketDetail(db, targetTicketId);
  }

  const targetThread = db
    .prepare('SELECT * FROM email_threads WHERE ticket_id = ?')
    .get(targetTicketId) as Record<string, unknown> | undefined;

  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE emails
     SET ticket_id = ?, thread_id = ?, is_duplicate = 1, needs_manual_review = 0,
         suggested_ticket_id = NULL, merge_reason = 'Manually merged by support operator'
     WHERE id = ?`
  ).run(targetTicketId, targetThread ? Number(targetThread.id) : null, emailId);

  const countRow = db
    .prepare(
      'SELECT COUNT(*) AS total, SUM(CASE WHEN is_duplicate = 1 THEN 1 ELSE 0 END) AS dups FROM emails WHERE ticket_id = ?'
    )
    .get(targetTicketId) as { total: number; dups: number };

  const mergedOrderId =
    String(targetTicket.order_id) === 'Not Provided' &&
    String(emailRow.extracted_order_id) !== 'Not Provided'
      ? String(emailRow.extracted_order_id)
      : String(targetTicket.order_id);
  const mergedAccountId =
    String(targetTicket.account_id) === 'Not Provided' &&
    String(emailRow.extracted_account_id) !== 'Not Provided'
      ? String(emailRow.extracted_account_id)
      : String(targetTicket.account_id);

  db.prepare(
    `UPDATE tickets
     SET email_count = ?, duplicate_count = ?, order_id = ?, account_id = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    Number(countRow.total),
    Number(countRow.dups || 0),
    mergedOrderId,
    mergedAccountId,
    nowIso,
    targetTicketId
  );

  if (targetThread) {
    db.prepare(
      `UPDATE email_threads SET message_count = ?, merged_duplicates_count = ?, last_activity_at = ? WHERE id = ?`
    ).run(Number(countRow.total), Number(countRow.dups || 0), nowIso, Number(targetThread.id));
  }

  // Refresh unedited reply draft on target ticket to reflect merged thread context
  const targetDraft = db
    .prepare('SELECT id, is_edited, version FROM reply_drafts WHERE ticket_id = ?')
    .get(targetTicketId) as { id: number; is_edited: number; version: number } | undefined;
  if (targetDraft && !targetDraft.is_edited) {
    const refreshed = generateReplyDraft({
      customerName: String(targetTicket.customer_name),
      ticketCode: String(targetTicket.ticket_code),
      subject: String(targetTicket.subject),
      category: String(targetTicket.category) as EmailCategory,
      sentiment: String(targetTicket.sentiment) as SentimentLabel,
      urgency: String(targetTicket.urgency) as UrgencyLevel,
      orderId: mergedOrderId,
      accountId: mergedAccountId,
      issueSummary: String(targetTicket.issue_summary),
      requestedAction: String(targetTicket.requested_action),
      emailCount: Number(countRow.total),
      routingQueue: String(targetTicket.routing_queue),
    });
    db.prepare(
      `UPDATE reply_drafts SET subject_line = ?, body = ?, grounded_notes = ?, version = ?, updated_at = ? WHERE id = ?`
    ).run(
      refreshed.subjectLine,
      refreshed.body,
      JSON.stringify(refreshed.groundedNotes),
      targetDraft.version + 1,
      nowIso,
      targetDraft.id
    );
  }

  db.prepare(
    `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
     VALUES (?, 'MANUAL_MERGE', ?, 'Support Operator', ?, ?)`
  ).run(
    targetTicketId,
    `Operator manually merged email "${String(emailRow.subject)}" into ${String(targetTicket.ticket_code)}.`,
    JSON.stringify({ emailId, previousTicketId: sourceTicketId }),
    nowIso
  );

  // If the source ticket now has 0 emails left, clean it up so no empty duplicate remains
  if (sourceTicketId) {
    const remaining = db
      .prepare('SELECT COUNT(*) AS cnt FROM emails WHERE ticket_id = ?')
      .get(sourceTicketId) as { cnt: number };
    if (Number(remaining.cnt) === 0) {
      db.prepare('DELETE FROM tickets WHERE id = ?').run(sourceTicketId);
    }
  }

  return getTicketDetail(db, targetTicketId);
}

export function getTicketDetail(db: DatabaseSync, ticketId: number): TicketDetailResponse {
  syncSlaStatuses(db);
  const slaConfigs = getSlaConfigurations(db);

  const ticketRow = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as
    | Record<string, unknown>
    | undefined;
  if (!ticketRow) {
    throw new Error('Ticket not found');
  }

  const emailRows = db
    .prepare('SELECT * FROM emails WHERE ticket_id = ? ORDER BY received_at ASC, id ASC')
    .all(ticketId) as Array<Record<string, unknown>>;

  const historyRows = db
    .prepare('SELECT * FROM ticket_history WHERE ticket_id = ? ORDER BY created_at DESC, id DESC')
    .all(ticketId) as Array<Record<string, unknown>>;

  const draftRow = db
    .prepare('SELECT * FROM reply_drafts WHERE ticket_id = ?')
    .get(ticketId) as Record<string, unknown> | undefined;

  const history: TicketHistoryRecord[] = historyRows.map((h) => {
    let parsedMeta: Record<string, unknown> | null = null;
    if (typeof h.metadata === 'string' && h.metadata) {
      try {
        parsedMeta = JSON.parse(h.metadata) as Record<string, unknown>;
      } catch {
        parsedMeta = null;
      }
    }
    return {
      id: Number(h.id),
      ticketId: Number(h.ticket_id),
      eventType: String(h.event_type),
      description: String(h.description),
      actor: String(h.actor),
      metadata: parsedMeta,
      createdAt: String(h.created_at),
    };
  });

  return {
    ticket: mapTicketRow(ticketRow, slaConfigs),
    emails: emailRows.map(mapEmailRow),
    history,
    replyDraft: draftRow ? mapReplyDraftRow(draftRow) : null,
  };
}

/**
 * RFC-4180 compliant CSV parser (handles quoted fields, escaped quotes, and multiline values).
 */
export function parseCsvText(csvContent: string): Array<Record<string, string>> {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const normalized = csvContent.replace(/^\uFEFF/, ''); // strip BOM

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    const next = normalized[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (ch === '\r' && next === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
        currentRow = [];
        currentField = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
        currentRow = [];
        currentField = '';
      } else {
        currentField += ch;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) rows.push(currentRow);
  }

  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const records: Array<Record<string, string>> = [];

  for (let r = 1; r < rows.length; r++) {
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = rows[r][c] ?? '';
    }
    records.push(obj);
  }

  return records;
}

function normalizeRecordFields(raw: Record<string, unknown>): IncomingEmailInput | { error: string } {
  const lowered: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    lowered[k.toLowerCase().replace(/[^a-z0-9]/g, '')] = v;
  }

  const senderName = String(
    lowered.sendername ?? lowered.customername ?? lowered.name ?? lowered.fromname ?? ''
  ).trim();
  const senderEmail = String(
    lowered.senderemail ?? lowered.customeremail ?? lowered.email ?? lowered.from ?? ''
  ).trim();
  const subject = String(lowered.subject ?? lowered.title ?? '').trim();
  const body = String(
    lowered.body ?? lowered.emailbody ?? lowered.message ?? lowered.content ?? ''
  ).trim();
  const receivedAt = String(
    lowered.receivedat ?? lowered.timestamp ?? lowered.date ?? lowered.datetime ?? ''
  ).trim();
  const externalRef = lowered.externalref ? String(lowered.externalref).trim() : undefined;

  if (!senderEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
    return { error: `Invalid or missing sender email ("${senderEmail || 'empty'}")` };
  }
  if (!subject) {
    return { error: 'Missing email subject' };
  }
  if (!body) {
    return { error: 'Missing email body' };
  }

  return {
    externalRef,
    senderName: senderName || senderEmail.split('@')[0],
    senderEmail,
    subject,
    body,
    receivedAt: receivedAt || undefined,
  };
}

export function processBulkUpload(
  db: DatabaseSync,
  format: 'csv' | 'json',
  content: string
): BulkUploadResult {
  let rawItems: Array<Record<string, unknown>> = [];

  if (format === 'json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(content);
    } catch {
      throw new Error('Invalid JSON syntax. Please upload an array of email objects.');
    }
    if (Array.isArray(parsed)) {
      rawItems = parsed.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { emails?: unknown }).emails)
    ) {
      rawItems = ((parsed as { emails: unknown[] }).emails).filter(
        (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')
      );
    } else {
      throw new Error('JSON file must contain an array of emails or an object with an "emails" array.');
    }
  } else {
    rawItems = parseCsvText(content);
    if (rawItems.length === 0) {
      throw new Error(
        'CSV file is empty or missing required headers (sender_name, sender_email, subject, body).'
      );
    }
  }

  // Sort chronologically if timestamps exist so initial complaints ingest before follow-ups
  const indexed = rawItems.map((item, idx) => ({ item, rowNum: idx + 1 }));
  indexed.sort((a, b) => {
    const tA = String(a.item.received_at ?? a.item.receivedAt ?? a.item.timestamp ?? '');
    const tB = String(b.item.received_at ?? b.item.receivedAt ?? b.item.timestamp ?? '');
    const msA = tA ? new Date(tA).getTime() : 0;
    const msB = tB ? new Date(tB).getTime() : 0;
    if (Number.isNaN(msA) || Number.isNaN(msB) || msA === msB) return a.rowNum - b.rowNum;
    return msA - msB;
  });

  const result: BulkUploadResult = {
    totalDetected: rawItems.length,
    successfullyProcessed: 0,
    failedRecords: 0,
    duplicateRecords: 0,
    newTicketsCreated: 0,
    manualReviewFlagged: 0,
    errors: [],
  };

  for (const { item, rowNum } of indexed) {
    const normalized = normalizeRecordFields(item);
    if ('error' in normalized) {
      result.failedRecords++;
      result.errors.push({ row: rowNum, reason: normalized.error });
      continue;
    }

    try {
      const processed = processIncomingEmail(db, normalized);
      result.successfullyProcessed++;
      if (processed.duplicatePrevented) {
        result.duplicateRecords++;
      } else if (processed.action === 'FLAGGED_MANUAL_REVIEW') {
        result.manualReviewFlagged++;
        result.newTicketsCreated++;
      } else {
        result.newTicketsCreated++;
      }
    } catch (err) {
      result.failedRecords++;
      result.errors.push({
        row: rowNum,
        reason: err instanceof Error ? err.message : 'Unexpected processing error',
      });
    }
  }

  return result;
}

/**
 * Cross-customer issue clustering (Bonus feature from HackIgnite PS01):
 * Groups unresolved tickets from DIFFERENT customers sharing high TF-IDF similarity
 * to spotlight recurring bugs or emerging service outages.
 */
export function detectCrossCustomerClusters(db: DatabaseSync): IssueCluster[] {
  const rows = db
    .prepare(
      `SELECT id, ticket_code, customer_email, subject, category, urgency, issue_summary
       FROM tickets
       WHERE category IN ('BUG REPORT', 'REFUND REQUEST')
       ORDER BY priority_score DESC`
    )
    .all() as Array<{
    id: number;
    ticket_code: string;
    customer_email: string;
    subject: string;
    category: EmailCategory;
    urgency: UrgencyLevel;
    issue_summary: string;
  }>;

  if (rows.length < 2) return [];

  const docs = rows.map((r) => `${r.subject} ${r.issue_summary}`);
  const visited = new Set<number>();
  const clusters: IssueCluster[] = [];

  for (let i = 0; i < rows.length; i++) {
    if (visited.has(i)) continue;
    const members = [rows[i]];
    visited.add(i);

    for (let j = i + 1; j < rows.length; j++) {
      if (visited.has(j)) continue;
      if (rows[j].category !== rows[i].category) continue;
      const sim = computeTextPairSimilarity(docs[i], docs[j], docs);
      if (sim >= 0.24) {
        members.push(rows[j]);
        visited.add(j);
      }
    }

    const distinctCustomers = new Set(members.map((m) => m.customer_email.toLowerCase()));
    if (distinctCustomers.size >= 2) {
      const combinedText = members.map((m) => `${m.subject} ${m.issue_summary}`).join(' ');
      const topKw = extractUnigramKeywords(combinedText, 5);
      const highestUrgency = members.reduce<UrgencyLevel>(
        (best, curr) => (urgencyRank(curr.urgency) > urgencyRank(best) ? curr.urgency : best),
        'LOW'
      );

      clusters.push({
        clusterId: `CLU-${clusters.length + 1}`,
        title: members[0].subject,
        category: members[0].category,
        keywords: topKw,
        affectedCustomers: distinctCustomers.size,
        ticketCount: members.length,
        ticketCodes: members.map((m) => m.ticket_code),
        ticketIds: members.map((m) => m.id),
        highestUrgency,
      });
    }
  }

  return clusters.sort((a, b) => b.affectedCustomers - a.affectedCustomers);
}
