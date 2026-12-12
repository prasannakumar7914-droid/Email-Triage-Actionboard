import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type {
  AnalyticsResponse,
  DashboardStatsResponse,
  EmailCategory,
  ThreadRecord,
  TicketStatus,
  UrgencyLevel,
} from '../shared/types.ts';
import {
  clearTransactionalData,
  getApplicationSettings,
  getDb,
  getSlaConfigurations,
  updateApplicationSettings,
} from './db.ts';
import {
  detectCrossCustomerClusters,
  getTicketDetail,
  mapEmailRow,
  mapReplyDraftRow,
  mapTicketRow,
  mergeEmailIntoTargetTicket,
  processBulkUpload,
  processIncomingEmail,
} from './nlp/pipeline.ts';
import { generateReplyDraft } from './nlp/replyGenerator.ts';
import { buildSampleInboxEmails } from './nlp/sampleDataset.ts';
import { assignRoutingQueue, resolveSlaRule, syncSlaStatuses } from './nlp/slaEngine.ts';

const processEmailSchema = z.object({
  senderName: z.string().trim().min(1, 'Sender name is required').max(140),
  senderEmail: z.string().trim().email('Valid sender email address is required').max(180),
  subject: z.string().trim().min(1, 'Email subject is required').max(300),
  body: z.string().trim().min(1, 'Email body is required').max(15000),
  receivedAt: z.string().optional(),
});

const bulkUploadSchema = z.object({
  format: z.enum(['csv', 'json']),
  content: z.string().min(1, 'Uploaded file content cannot be empty').max(5_000_000),
});

const updateTicketSchema = z.object({
  customerName: z.string().trim().min(1).max(140).optional(),
  subject: z.string().trim().min(1).max(300).optional(),
  category: z.enum(['BUG REPORT', 'REFUND REQUEST', 'GENERAL INQUIRY', 'SPAM']).optional(),
  urgency: z.enum(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']).optional(),
  orderId: z.string().trim().max(80).optional(),
  accountId: z.string().trim().max(80).optional(),
  issueSummary: z.string().trim().max(1000).optional(),
  requestedAction: z.string().trim().max(200).optional(),
  routingQueue: z.string().trim().max(120).optional(),
  needsManualReview: z.boolean().optional(),
});

const statusUpdateSchema = z.object({
  status: z.enum(['NEW', 'DRAFT READY', 'TICKET CREATED', 'RESOLVED']),
});

const replyActionSchema = z.object({
  regenerate: z.boolean().optional(),
  subjectLine: z.string().trim().min(1).max(300).optional(),
  body: z.string().trim().min(1).max(15000).optional(),
  markDraftReady: z.boolean().optional(),
});

const slaConfigUpdateSchema = z.object({
  configs: z
    .array(
      z.object({
        ruleKey: z.string().min(1),
        durationHours: z.number().min(0.5).max(720),
        warningThresholdPct: z.number().int().min(30).max(99),
        autoEscalate: z.boolean(),
      })
    )
    .min(1),
});

const settingsUpdateSchema = z.object({
  autoMergeThreshold: z.number().min(0.15).max(0.95).optional(),
  manualReviewThreshold: z.number().min(0.05).max(0.85).optional(),
  lowConfidenceThreshold: z.number().int().min(30).max(95).optional(),
  highValueRefundRouting: z.boolean().optional(),
  highValueRefundThreshold: z.number().min(50).max(100000).optional(),
  highValueRefundQueue: z.string().trim().min(2).max(120).optional(),
  criticalBugQueue: z.string().trim().min(2).max(120).optional(),
  autoEscalationEnabled: z.boolean().optional(),
  autoEscalateApproaching: z.boolean().optional(),
});

function parseId(raw: string | string[] | undefined): number | null {
  const str = Array.isArray(raw) ? raw[0] : raw;
  if (!str) return null;
  const num = Number(str);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function createApiRouter(): Router {
  const router = Router();

  // 1. POST /api/emails/process — Single email ingestion
  router.post('/emails/process', (req: Request, res: Response) => {
    const parsed = processEmailSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Validation failed',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    try {
      const db = getDb();
      const result = processIncomingEmail(db, parsed.data);
      res.status(201).json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process email',
      });
    }
  });

  // 2. POST /api/emails/upload — Bulk CSV or JSON upload
  router.post('/emails/upload', (req: Request, res: Response) => {
    const parsed = bulkUploadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid upload payload',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    try {
      const db = getDb();
      const result = processBulkUpload(db, parsed.data.format, parsed.data.content);
      res.status(200).json(result);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to parse uploaded file',
      });
    }
  });

  // 3. POST /api/emails/load-samples — Idempotent one-click 55-email sample dataset loader
  router.post('/emails/load-samples', (_req: Request, res: Response) => {
    try {
      const db = getDb();
      const samples = buildSampleInboxEmails();

      let newlyProcessed = 0;
      let alreadyLoaded = 0;
      let duplicatesPrevented = 0;
      let newTicketsCreated = 0;

      const existingRefs = new Set(
        (
          db
            .prepare('SELECT external_ref FROM emails WHERE external_ref IS NOT NULL')
            .all() as Array<{ external_ref: string }>
        ).map((r) => r.external_ref)
      );

      for (const email of samples) {
        if (email.externalRef && existingRefs.has(email.externalRef)) {
          alreadyLoaded++;
          continue;
        }
        const outcome = processIncomingEmail(db, email);
        newlyProcessed++;
        if (outcome.duplicatePrevented) {
          duplicatesPrevented++;
        } else {
          newTicketsCreated++;
        }
      }

      // Seed realistic workflow progression across NEW / DRAFT READY / TICKET CREATED / RESOLVED
      // ONLY on initial load so the Action Board immediately displays all 4 stages cleanly
      if (newlyProcessed > 0) {
        const nowIso = new Date().toISOString();
        const statusTransitions: Array<{ ref: string; status: TicketStatus }> = [
          { ref: 'SAMPLE-038', status: 'RESOLVED' },
          { ref: 'SAMPLE-042', status: 'RESOLVED' },
          { ref: 'SAMPLE-040', status: 'RESOLVED' },
          { ref: 'SAMPLE-044', status: 'RESOLVED' },
          { ref: 'SAMPLE-035', status: 'DRAFT READY' },
          { ref: 'SAMPLE-036', status: 'DRAFT READY' },
          { ref: 'SAMPLE-028', status: 'DRAFT READY' },
          { ref: 'SAMPLE-015', status: 'DRAFT READY' },
          { ref: 'SAMPLE-006', status: 'TICKET CREATED' },
          { ref: 'SAMPLE-013', status: 'TICKET CREATED' },
          { ref: 'SAMPLE-004', status: 'TICKET CREATED' },
          { ref: 'SAMPLE-019', status: 'TICKET CREATED' },
          { ref: 'SAMPLE-022', status: 'TICKET CREATED' },
        ];

        const findTicketByRef = db.prepare(
          'SELECT ticket_id FROM emails WHERE external_ref = ?'
        );
        const updateTicketStatus = db.prepare(
          `UPDATE tickets SET status = ?, sla_status = CASE WHEN ? = 'RESOLVED' THEN 'Resolved' ELSE sla_status END,
           resolved_at = CASE WHEN ? = 'RESOLVED' THEN ? ELSE resolved_at END, updated_at = ? WHERE id = ?`
        );

        for (const item of statusTransitions) {
          const found = findTicketByRef.get(item.ref) as { ticket_id: number } | undefined;
          if (found?.ticket_id) {
            updateTicketStatus.run(
              item.status,
              item.status,
              item.status,
              nowIso,
              nowIso,
              found.ticket_id
            );
          }
        }
        syncSlaStatuses(db);
      }

      res.status(200).json({
        totalInDataset: samples.length,
        newlyProcessed,
        alreadyLoaded,
        newTicketsCreated,
        duplicatesPrevented,
        message:
          newlyProcessed === 0
            ? 'Sample inbox is already loaded. No duplicate sample records were inserted.'
            : `Loaded ${newlyProcessed} sample emails (${newTicketsCreated} tickets created, ${duplicatesPrevented} duplicate/follow-up emails automatically merged).`,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load sample inbox',
      });
    }
  });

  // 4. GET /api/emails — List emails with optional filters
  router.get('/emails', (req: Request, res: Response) => {
    try {
      const db = getDb();
      const category = typeof req.query.category === 'string' ? req.query.category : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const duplicatesOnly = req.query.duplicatesOnly === 'true';

      const conditions: string[] = [];
      const params: Array<string | number> = [];

      if (category && category !== 'ALL') {
        conditions.push('category = ?');
        params.push(category);
      }
      if (duplicatesOnly) {
        conditions.push('is_duplicate = 1');
      }
      if (search) {
        conditions.push(
          '(LOWER(sender_name) LIKE ? OR LOWER(sender_email) LIKE ? OR LOWER(subject) LIKE ? OR LOWER(body) LIKE ? OR LOWER(extracted_order_id) LIKE ?)'
        );
        const like = `%${search}%`;
        params.push(like, like, like, like, like);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const rows = db
        .prepare(`SELECT * FROM emails ${whereClause} ORDER BY received_at DESC, id DESC LIMIT 250`)
        .all(...params) as Array<Record<string, unknown>>;

      res.json({ emails: rows.map(mapEmailRow) });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch emails' });
    }
  });

  // 5. GET /api/tickets — List tickets with live SLA metrics, filters, and priority sorting
  router.get('/tickets', (req: Request, res: Response) => {
    try {
      const db = getDb();
      syncSlaStatuses(db);
      const slaConfigs = getSlaConfigurations(db);

      const category = typeof req.query.category === 'string' ? req.query.category : '';
      const urgency = typeof req.query.urgency === 'string' ? req.query.urgency : '';
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const sort = typeof req.query.sort === 'string' ? req.query.sort : 'priority';

      const conditions: string[] = [];
      const params: Array<string | number> = [];

      if (category && category !== 'ALL') {
        conditions.push('category = ?');
        params.push(category);
      }
      if (urgency && urgency !== 'ALL') {
        conditions.push('urgency = ?');
        params.push(urgency);
      }
      if (status && status !== 'ALL') {
        conditions.push('status = ?');
        params.push(status);
      }
      if (search) {
        conditions.push(
          '(LOWER(ticket_code) LIKE ? OR LOWER(customer_name) LIKE ? OR LOWER(customer_email) LIKE ? OR LOWER(subject) LIKE ? OR LOWER(order_id) LIKE ? OR LOWER(account_id) LIKE ? OR LOWER(issue_summary) LIKE ?)'
        );
        const like = `%${search}%`;
        params.push(like, like, like, like, like, like, like);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

      let orderClause =
        `ORDER BY CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END ASC,
         CASE WHEN sla_status = 'Overdue' THEN 0 WHEN sla_status = 'Approaching Deadline' THEN 1 ELSE 2 END ASC,
         priority_score DESC, created_at DESC`;

      if (sort === 'newest') {
        orderClause = 'ORDER BY created_at DESC';
      } else if (sort === 'sla') {
        orderClause =
          "ORDER BY CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END ASC, sla_deadline ASC";
      } else if (sort === 'updated') {
        orderClause = 'ORDER BY updated_at DESC';
      }

      const rows = db
        .prepare(`SELECT * FROM tickets ${whereClause} ${orderClause}`)
        .all(...params) as Array<Record<string, unknown>>;

      res.json({
        tickets: rows.map((r) => mapTicketRow(r, slaConfigs)),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch tickets' });
    }
  });

  // 6. GET /api/tickets/:ticketId — Full ticket details, email thread, audit history, reply draft
  router.get('/tickets/:ticketId', (req: Request, res: Response) => {
    const ticketId = parseId(req.params.ticketId);
    if (!ticketId) {
      res.status(400).json({ error: 'Invalid ticket ID' });
      return;
    }

    try {
      const db = getDb();
      const detail = getTicketDetail(db, ticketId);
      res.json(detail);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch ticket';
      res.status(msg === 'Ticket not found' ? 404 : 500).json({ error: msg });
    }
  });

  // 7. PUT /api/tickets/:ticketId — Update ticket metadata, manual category/urgency correction
  router.put('/tickets/:ticketId', (req: Request, res: Response) => {
    const ticketId = parseId(req.params.ticketId);
    if (!ticketId) {
      res.status(400).json({ error: 'Invalid ticket ID' });
      return;
    }

    const parsed = updateTicketSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid update fields',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    try {
      const db = getDb();
      const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }

      const updates = parsed.data;
      const nowIso = new Date().toISOString();
      const changes: string[] = [];

      const nextCategory = (updates.category ?? existing.category) as EmailCategory;
      const nextUrgency = (updates.urgency ?? existing.urgency) as UrgencyLevel;
      const manualCatOverride =
        updates.category && updates.category !== existing.category
          ? 1
          : Number(existing.manual_category_override);

      if (updates.category && updates.category !== existing.category) {
        changes.push(`Category changed from ${String(existing.category)} to ${updates.category}`);
      }
      if (updates.urgency && updates.urgency !== existing.urgency) {
        changes.push(`Urgency changed from ${String(existing.urgency)} to ${updates.urgency}`);
      }
      if (updates.orderId && updates.orderId !== existing.order_id) {
        changes.push(`Order ID updated to ${updates.orderId}`);
      }
      if (updates.accountId && updates.accountId !== existing.account_id) {
        changes.push(`Account ID updated to ${updates.accountId}`);
      }
      if (updates.routingQueue && updates.routingQueue !== existing.routing_queue) {
        changes.push(`Routing queue updated to ${updates.routingQueue}`);
      }

      // Recalculate SLA deadline and default routing queue if category or urgency changed
      let slaHours = Number(existing.sla_hours);
      let slaDeadline = String(existing.sla_deadline);
      let nextRoutingQueue = updates.routingQueue ?? String(existing.routing_queue);
      if (updates.category || updates.urgency) {
        const configs = getSlaConfigurations(db);
        const rule = resolveSlaRule(configs, nextCategory, nextUrgency);
        slaHours = rule.durationHours;
        const createdMs = new Date(String(existing.created_at)).getTime();
        slaDeadline = new Date(createdMs + slaHours * 3600 * 1000).toISOString();

        // Update routing queue automatically if the operator did not provide a custom override
        if (!updates.routingQueue || updates.routingQueue === String(existing.routing_queue)) {
          const appSettings = getApplicationSettings(db);
          nextRoutingQueue = assignRoutingQueue({
            category: nextCategory,
            urgency: nextUrgency,
            body: `${updates.subject ?? String(existing.subject)} ${updates.issueSummary ?? String(existing.issue_summary)}`,
            highValueRefundRouting: appSettings.highValueRefundRouting,
            highValueRefundThreshold: appSettings.highValueRefundThreshold,
            highValueRefundQueue: appSettings.highValueRefundQueue,
            criticalBugQueue: appSettings.criticalBugQueue,
          });
        }
      }

      const nextPriorityScore =
        updates.urgency && updates.urgency !== existing.urgency
          ? updates.urgency === 'CRITICAL'
            ? 94
            : updates.urgency === 'HIGH'
              ? 74
              : updates.urgency === 'MEDIUM'
                ? 50
                : 24
          : Number(existing.priority_score);

      const nextNeedsReview =
        updates.needsManualReview !== undefined
          ? updates.needsManualReview
            ? 1
            : 0
          : updates.category
            ? 0
            : Number(existing.needs_manual_review);

      db.prepare(
        `UPDATE tickets
         SET customer_name = ?, subject = ?, category = ?, manual_category_override = ?,
             urgency = ?, priority_score = ?, order_id = ?, account_id = ?,
             issue_summary = ?, requested_action = ?, routing_queue = ?,
             sla_hours = ?, sla_deadline = ?, needs_manual_review = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        updates.customerName ?? String(existing.customer_name),
        updates.subject ?? String(existing.subject),
        nextCategory,
        manualCatOverride,
        nextUrgency,
        nextPriorityScore,
        updates.orderId ?? String(existing.order_id),
        updates.accountId ?? String(existing.account_id),
        updates.issueSummary ?? String(existing.issue_summary),
        updates.requestedAction ?? String(existing.requested_action),
        nextRoutingQueue,
        slaHours,
        slaDeadline,
        nextNeedsReview,
        nowIso,
        ticketId
      );

      if (updates.category && updates.category !== existing.category) {
        db.prepare('UPDATE emails SET category = ?, needs_manual_review = 0 WHERE ticket_id = ?').run(
          nextCategory,
          ticketId
        );
      } else if (nextNeedsReview === 0 && Number(existing.needs_manual_review) === 1) {
        db.prepare('UPDATE emails SET needs_manual_review = 0 WHERE ticket_id = ?').run(ticketId);
      }

      if (changes.length > 0) {
        db.prepare(
          `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
           VALUES (?, 'TICKET_UPDATED', ?, 'Support Operator', ?, ?)`
        ).run(ticketId, changes.join('; '), JSON.stringify(updates), nowIso);
      }

      syncSlaStatuses(db);
      res.json(getTicketDetail(db, ticketId));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update ticket' });
    }
  });

  // 8. PATCH /api/tickets/:ticketId/status — Workflow status transition
  router.patch('/tickets/:ticketId/status', (req: Request, res: Response) => {
    const ticketId = parseId(req.params.ticketId);
    if (!ticketId) {
      res.status(400).json({ error: 'Invalid ticket ID' });
      return;
    }

    const parsed = statusUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid ticket status' });
      return;
    }

    try {
      const db = getDb();
      const existing = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }

      const nextStatus = parsed.data.status;
      const nowIso = new Date().toISOString();
      const resolvedAt = nextStatus === 'RESOLVED' ? nowIso : null;
      const nextSlaStatus =
        nextStatus === 'RESOLVED' ? 'Resolved' : 'Within SLA';

      db.prepare(
        `UPDATE tickets SET status = ?, sla_status = ?, resolved_at = ?, updated_at = ? WHERE id = ?`
      ).run(nextStatus, nextSlaStatus, resolvedAt, nowIso, ticketId);

      db.prepare(
        `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
         VALUES (?, 'STATUS_CHANGED', ?, 'Support Operator', ?, ?)`
      ).run(
        ticketId,
        `Ticket status moved from ${String(existing.status)} to ${nextStatus}.`,
        JSON.stringify({ from: existing.status, to: nextStatus }),
        nowIso
      );

      syncSlaStatuses(db);
      res.json(getTicketDetail(db, ticketId));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to update status' });
    }
  });

  // 9. POST /api/tickets/:ticketId/generate-reply — Generate fresh or save edited reply draft
  router.post('/tickets/:ticketId/generate-reply', (req: Request, res: Response) => {
    const ticketId = parseId(req.params.ticketId);
    if (!ticketId) {
      res.status(400).json({ error: 'Invalid ticket ID' });
      return;
    }

    const parsed = replyActionSchema.safeParse(req.body || {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reply payload' });
      return;
    }

    try {
      const db = getDb();
      const ticketRow = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as
        | Record<string, unknown>
        | undefined;
      if (!ticketRow) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }

      const nowIso = new Date().toISOString();
      const existingDraft = db
        .prepare('SELECT * FROM reply_drafts WHERE ticket_id = ?')
        .get(ticketId) as Record<string, unknown> | undefined;

      const { regenerate, subjectLine, body, markDraftReady } = parsed.data;

      if (!regenerate && body) {
        // Save operator-edited draft
        const finalSubject =
          subjectLine ||
          (existingDraft
            ? String(existingDraft.subject_line)
            : `Re: ${String(ticketRow.subject)} [${String(ticketRow.ticket_code)}]`);

        if (existingDraft) {
          db.prepare(
            `UPDATE reply_drafts SET subject_line = ?, body = ?, version = ?, is_edited = 1, updated_at = ? WHERE ticket_id = ?`
          ).run(finalSubject, body, Number(existingDraft.version) + 1, nowIso, ticketId);
        } else {
          db.prepare(
            `INSERT INTO reply_drafts (ticket_id, subject_line, body, grounded_notes, version, is_edited, updated_at, created_at)
             VALUES (?, ?, ?, '["Manually authored by support operator"]', 1, 1, ?, ?)`
          ).run(ticketId, finalSubject, body, nowIso, nowIso);
        }

        if (markDraftReady && String(ticketRow.status) === 'NEW') {
          db.prepare(
            `UPDATE tickets SET status = 'DRAFT READY', updated_at = ? WHERE id = ?`
          ).run(nowIso, ticketId);
        }

        db.prepare(
          `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
           VALUES (?, 'DRAFT_SAVED', ?, 'Support Operator', NULL, ?)`
        ).run(ticketId, 'Support operator edited and saved customer reply draft.', nowIso);
      } else {
        // Generate fresh grounded contextual reply draft
        const draft = generateReplyDraft({
          customerName: String(ticketRow.customer_name),
          ticketCode: String(ticketRow.ticket_code),
          subject: String(ticketRow.subject),
          category: String(ticketRow.category) as EmailCategory,
          sentiment: String(ticketRow.sentiment) as 'Positive' | 'Negative' | 'Neutral',
          urgency: String(ticketRow.urgency) as UrgencyLevel,
          orderId: String(ticketRow.order_id),
          accountId: String(ticketRow.account_id),
          issueSummary: String(ticketRow.issue_summary),
          requestedAction: String(ticketRow.requested_action),
          emailCount: Number(ticketRow.email_count),
          routingQueue: String(ticketRow.routing_queue),
        });

        if (existingDraft) {
          db.prepare(
            `UPDATE reply_drafts SET subject_line = ?, body = ?, grounded_notes = ?, version = ?, is_edited = 0, updated_at = ? WHERE ticket_id = ?`
          ).run(
            draft.subjectLine,
            draft.body,
            JSON.stringify(draft.groundedNotes),
            Number(existingDraft.version) + 1,
            nowIso,
            ticketId
          );
        } else {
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
        }

        if (markDraftReady && String(ticketRow.status) === 'NEW') {
          db.prepare(
            `UPDATE tickets SET status = 'DRAFT READY', updated_at = ? WHERE id = ?`
          ).run(nowIso, ticketId);
        }

        db.prepare(
          `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
           VALUES (?, 'DRAFT_GENERATED', ?, 'Reply Assistant', NULL, ?)`
        ).run(
          ticketId,
          `Generated contextual reply draft grounded in ${Number(ticketRow.email_count)} thread message(s).`,
          nowIso
        );
      }

      const savedDraft = db
        .prepare('SELECT * FROM reply_drafts WHERE ticket_id = ?')
        .get(ticketId) as Record<string, unknown>;

      res.json({
        replyDraft: mapReplyDraftRow(savedDraft),
        ticketDetail: getTicketDetail(db, ticketId),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to generate reply' });
    }
  });

  // 10. POST /api/tickets/:ticketId/merge-email — Approve merging a manual review email into target ticket
  router.post('/tickets/:ticketId/merge-email', (req: Request, res: Response) => {
    const targetTicketId = parseId(req.params.ticketId);
    const emailId = Number(req.body?.emailId);
    if (!targetTicketId || !Number.isInteger(emailId) || emailId <= 0) {
      res.status(400).json({ error: 'Valid target ticket ID and emailId are required' });
      return;
    }

    try {
      const db = getDb();
      const detail = mergeEmailIntoTargetTicket(db, emailId, targetTicketId);
      res.json(detail);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to merge email' });
    }
  });

  // 11. POST /api/tickets/:ticketId/simulate-sla-breach — Hackathon judge demo helper to demonstrate live SLA breach & auto-escalation
  router.post('/tickets/:ticketId/simulate-sla-breach', (req: Request, res: Response) => {
    const ticketId = parseId(req.params.ticketId);
    if (!ticketId) {
      res.status(400).json({ error: 'Invalid ticket ID' });
      return;
    }

    try {
      const db = getDb();
      const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(ticketId) as
        | Record<string, unknown>
        | undefined;
      if (!ticket) {
        res.status(404).json({ error: 'Ticket not found' });
        return;
      }
      if (String(ticket.status) === 'RESOLVED') {
        res.status(400).json({ error: 'Cannot simulate SLA breach on a resolved ticket' });
        return;
      }

      const mode = req.body?.mode === 'approaching' ? 'approaching' : 'overdue';
      const slaHours = Number(ticket.sla_hours);
      const startMs =
        mode === 'approaching'
          ? Date.now() - slaHours * 0.86 * 3600 * 1000
          : Date.now() - (slaHours + 1.2) * 3600 * 1000;
      const deadlineMs = startMs + slaHours * 3600 * 1000;

      db.prepare(
        `UPDATE tickets SET created_at = ?, sla_deadline = ?, is_escalated = 0, sla_status = 'Within SLA' WHERE id = ?`
      ).run(new Date(startMs).toISOString(), new Date(deadlineMs).toISOString(), ticketId);

      syncSlaStatuses(db);
      res.json(getTicketDetail(db, ticketId));
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Simulation failed' });
    }
  });

  // 12. GET /api/threads — Unified email threads + manual review queue
  router.get('/threads', (_req: Request, res: Response) => {
    try {
      const db = getDb();
      syncSlaStatuses(db);
      const slaConfigs = getSlaConfigurations(db);

      const rows = db
        .prepare(
          `SELECT th.*, t.ticket_code, t.status AS ticket_status, t.urgency AS ticket_urgency,
                  t.category AS ticket_category, t.customer_name AS primary_sender_name,
                  t.sla_hours, t.sla_deadline, t.created_at AS ticket_created_at
           FROM email_threads th
           INNER JOIN tickets t ON t.id = th.ticket_id
           ORDER BY th.merged_duplicates_count DESC, th.last_activity_at DESC`
        )
        .all() as Array<Record<string, unknown>>;

      const emailsByTicket = db.prepare(
        'SELECT * FROM emails WHERE ticket_id = ? ORDER BY received_at ASC, id ASC'
      );

      const threads: ThreadRecord[] = rows.map((r) => {
        const ticketId = Number(r.ticket_id);
        const ticketEmails = (
          emailsByTicket.all(ticketId) as Array<Record<string, unknown>>
        ).map(mapEmailRow);

        const mappedTicket = mapTicketRow(
          {
            ...r,
            id: ticketId,
            status: r.ticket_status,
            urgency: r.ticket_urgency,
            category: r.ticket_category,
            customer_name: r.primary_sender_name,
            customer_email: r.primary_sender_email,
            subject: r.primary_subject,
            created_at: r.ticket_created_at,
            updated_at: r.last_activity_at,
            confidence: 0,
            manual_category_override: 0,
            reasoning_tags: '[]',
            detected_keywords: '[]',
            sentiment: 'Neutral',
            priority_score: 0,
            urgency_reason: '',
            order_id: 'Not Provided',
            account_id: 'Not Provided',
            issue_summary: '',
            requested_action: 'Not Provided',
            sla_status: 'Within SLA',
            is_escalated: 0,
            routing_queue: '',
            email_count: r.message_count,
            duplicate_count: r.merged_duplicates_count,
            needs_manual_review: 0,
          },
          slaConfigs
        );

        let topicKw: string[] = [];
        try {
          topicKw = JSON.parse(String(r.topic_keywords || '[]'));
        } catch {
          topicKw = [];
        }

        return {
          id: Number(r.id),
          threadCode: String(r.thread_code),
          ticketId,
          ticketCode: String(r.ticket_code),
          ticketStatus: String(r.ticket_status) as TicketStatus,
          ticketUrgency: String(r.ticket_urgency) as UrgencyLevel,
          ticketCategory: String(r.ticket_category) as EmailCategory,
          slaStatus: mappedTicket.slaStatus,
          primarySenderName: String(r.primary_sender_name),
          primarySenderEmail: String(r.primary_sender_email),
          primarySubject: String(r.primary_subject),
          topicKeywords: topicKw,
          messageCount: Number(r.message_count),
          mergedDuplicatesCount: Number(r.merged_duplicates_count),
          lastActivityAt: String(r.last_activity_at),
          createdAt: String(r.created_at),
          emails: ticketEmails,
        };
      });

      // Manual review candidates (either uncertain thread match or low classification confidence)
      const reviewRows = db
        .prepare(
          `SELECT e.*, t.ticket_code AS suggested_ticket_code, t.subject AS suggested_ticket_subject
           FROM emails e
           LEFT JOIN tickets t ON t.id = e.suggested_ticket_id
           WHERE e.needs_manual_review = 1
           ORDER BY e.created_at DESC`
        )
        .all() as Array<Record<string, unknown>>;

      const manualReviewQueue = reviewRows.map((r) => ({
        email: mapEmailRow(r),
        suggestedTicketCode: r.suggested_ticket_code ? String(r.suggested_ticket_code) : null,
        suggestedTicketSubject: r.suggested_ticket_subject
          ? String(r.suggested_ticket_subject)
          : null,
      }));

      res.json({ threads, manualReviewQueue });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch threads' });
    }
  });

  // 13. GET /api/dashboard/stats — Real-time metrics strictly computed from SQLite database
  router.get('/dashboard/stats', (_req: Request, res: Response) => {
    try {
      const db = getDb();
      syncSlaStatuses(db);
      const slaConfigs = getSlaConfigurations(db);

      const emailCountRow = db
        .prepare(
          `SELECT COUNT(*) AS total,
                  SUM(CASE WHEN is_duplicate = 1 THEN 1 ELSE 0 END) AS duplicates
           FROM emails`
        )
        .get() as { total: number; duplicates: number | null };

      const allTicketRows = db.prepare('SELECT * FROM tickets').all() as Array<
        Record<string, unknown>
      >;
      const allTickets = allTicketRows.map((r) => mapTicketRow(r, slaConfigs));

      const totalTickets = allTickets.length;
      const criticalIssues = allTickets.filter(
        (t) => t.urgency === 'CRITICAL' && t.status !== 'RESOLVED'
      ).length;
      const highPriorityIssues = allTickets.filter(
        (t) => t.urgency === 'HIGH' && t.status !== 'RESOLVED'
      ).length;
      const pendingTickets = allTickets.filter((t) => t.status !== 'RESOLVED').length;
      const resolvedTickets = allTickets.filter((t) => t.status === 'RESOLVED').length;
      const slaBreaches = allTickets.filter((t) => t.slaStatus === 'Overdue').length;
      const approachingDeadlines = allTickets.filter(
        (t) => t.slaStatus === 'Approaching Deadline'
      ).length;
      const manualReviewPending = allTickets.filter((t) => t.needsManualReview).length;

      // Category chart (from all emails)
      const catCounts = db
        .prepare('SELECT category AS name, COUNT(*) AS count FROM emails GROUP BY category')
        .all() as Array<{ name: string; count: number }>;
      const catOrder: EmailCategory[] = [
        'BUG REPORT',
        'REFUND REQUEST',
        'GENERAL INQUIRY',
        'SPAM',
      ];
      const byCategory = catOrder.map((name) => ({
        name,
        count: Number(catCounts.find((c) => c.name === name)?.count || 0),
      }));

      // Urgency chart (from tickets)
      const urgOrder: UrgencyLevel[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
      const byUrgency = urgOrder.map((name) => ({
        name,
        count: allTickets.filter((t) => t.urgency === name).length,
      }));

      // Status chart (from tickets)
      const statusOrder: TicketStatus[] = ['NEW', 'DRAFT READY', 'TICKET CREATED', 'RESOLVED'];
      const byStatus = statusOrder.map((name) => ({
        name,
        count: allTickets.filter((t) => t.status === name).length,
      }));

      // Sentiment chart (from emails)
      const sentCounts = db
        .prepare('SELECT sentiment AS name, COUNT(*) AS count FROM emails GROUP BY sentiment')
        .all() as Array<{ name: string; count: number }>;
      const bySentiment = (['Positive', 'Neutral', 'Negative'] as const).map((name) => ({
        name,
        count: Number(sentCounts.find((s) => s.name === name)?.count || 0),
      }));

      // Processing trends (bucketed by 4-hour intervals across recent 24h or dates)
      const emailTimes = db
        .prepare('SELECT received_at, is_duplicate FROM emails ORDER BY received_at ASC')
        .all() as Array<{ received_at: string; is_duplicate: number }>;

      const bucketMap = new Map<
        string,
        { label: string; sortKey: number; emails: number; tickets: number; duplicates: number }
      >();

      for (const row of emailTimes) {
        const dt = new Date(row.received_at);
        if (Number.isNaN(dt.getTime())) continue;
        // Bucket into 6-hour windows for crisp readable trend lines
        const hourBucket = Math.floor(dt.getHours() / 6) * 6;
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${String(hourBucket).padStart(2, '0')}:00`;
        const label = `${dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${String(hourBucket).padStart(2, '0')}h`;
        const existing = bucketMap.get(key) || {
          label,
          sortKey: new Date(
            dt.getFullYear(),
            dt.getMonth(),
            dt.getDate(),
            hourBucket
          ).getTime(),
          emails: 0,
          tickets: 0,
          duplicates: 0,
        };
        existing.emails++;
        if (row.is_duplicate) {
          existing.duplicates++;
        } else {
          existing.tickets++;
        }
        bucketMap.set(key, existing);
      }

      const processingTrends = Array.from(bucketMap.values())
        .sort((a, b) => a.sortKey - b.sortKey)
        .slice(-10)
        .map(({ label, emails, tickets, duplicates }) => ({
          label,
          emails,
          tickets,
          duplicates,
        }));

      // Recent activity from ticket_history
      const recentRows = db
        .prepare(
          `SELECT h.id, h.ticket_id, t.ticket_code, h.event_type, h.description, h.actor, h.created_at
           FROM ticket_history h
           INNER JOIN tickets t ON t.id = h.ticket_id
           ORDER BY h.created_at DESC, h.id DESC
           LIMIT 12`
        )
        .all() as Array<Record<string, unknown>>;

      const recentActivity = recentRows.map((r) => ({
        id: Number(r.id),
        ticketId: Number(r.ticket_id),
        ticketCode: String(r.ticket_code),
        eventType: String(r.event_type),
        description: String(r.description),
        actor: String(r.actor),
        createdAt: String(r.created_at),
      }));

      // Priority Action Queue: top 8 most urgent unresolved tickets (overdue + critical first)
      const priorityActionQueue = allTickets
        .filter((t) => t.status !== 'RESOLVED' && t.category !== 'SPAM')
        .sort((a, b) => {
          const slaWeight = (s: string) =>
            s === 'Overdue' ? 0 : s === 'Approaching Deadline' ? 1 : 2;
          const diffSla = slaWeight(a.slaStatus) - slaWeight(b.slaStatus);
          if (diffSla !== 0) return diffSla;
          return b.priorityScore - a.priorityScore;
        })
        .slice(0, 8);

      const response: DashboardStatsResponse = {
        summary: {
          totalEmailsReceived: Number(emailCountRow.total || 0),
          totalTickets,
          criticalIssues,
          highPriorityIssues,
          pendingTickets,
          resolvedTickets,
          duplicateEmailsPrevented: Number(emailCountRow.duplicates || 0),
          slaBreaches,
          approachingDeadlines,
          manualReviewPending,
        },
        charts: {
          byCategory,
          byUrgency,
          byStatus,
          bySentiment,
          processingTrends,
        },
        recentActivity,
        priorityActionQueue,
      };

      res.json(response);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to compute dashboard stats',
      });
    }
  });

  // 14. GET /api/analytics — Full reporting & cross-customer issue clustering
  router.get('/analytics', (_req: Request, res: Response) => {
    try {
      const db = getDb();
      syncSlaStatuses(db);
      const slaConfigs = getSlaConfigurations(db);

      const emailRows = db.prepare('SELECT * FROM emails ORDER BY received_at ASC').all() as Array<
        Record<string, unknown>
      >;
      const ticketRows = db.prepare('SELECT * FROM tickets').all() as Array<
        Record<string, unknown>
      >;
      const tickets = ticketRows.map((r) => mapTicketRow(r, slaConfigs));

      const totalEmails = emailRows.length;
      const totalTickets = tickets.length;
      const resolvedTickets = tickets.filter((t) => t.status === 'RESOLVED').length;
      const duplicatesPrevented = emailRows.filter((e) => Boolean(e.is_duplicate)).length;
      const manualReviewCount = tickets.filter((t) => t.needsManualReview).length;

      const resolutionRatePct =
        totalTickets > 0 ? Number(((resolvedTickets / totalTickets) * 100).toFixed(1)) : 0;

      const nowMs = Date.now();
      const totalAgeHours = tickets.reduce((sum, t) => {
        const endMs = t.resolvedAt ? new Date(t.resolvedAt).getTime() : nowMs;
        const startMs = new Date(t.createdAt).getTime();
        return sum + Math.max(0, (endMs - startMs) / 3600000);
      }, 0);
      const averageTicketAgeHours =
        totalTickets > 0 ? Number((totalAgeHours / totalTickets).toFixed(1)) : 0;

      const breachedCount = tickets.filter(
        (t) => t.slaStatus === 'Overdue' || t.isEscalated
      ).length;
      const slaBreachPct =
        totalTickets > 0 ? Number(((breachedCount / totalTickets) * 100).toFixed(1)) : 0;

      const duplicatePreventionRatePct =
        totalEmails > 0 ? Number(((duplicatesPrevented / totalEmails) * 100).toFixed(1)) : 0;

      const pct = (n: number, denom: number) =>
        denom > 0 ? Number(((n / denom) * 100).toFixed(1)) : 0;

      const catOrder: EmailCategory[] = [
        'BUG REPORT',
        'REFUND REQUEST',
        'GENERAL INQUIRY',
        'SPAM',
      ];
      const categoryDistribution = catOrder.map((name) => {
        const count = emailRows.filter((e) => String(e.category) === name).length;
        return { name, count, pct: pct(count, totalEmails) };
      });

      const urgOrder: UrgencyLevel[] = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'];
      const urgencyDistribution = urgOrder.map((name) => {
        const count = tickets.filter((t) => t.urgency === name).length;
        return { name, count, pct: pct(count, totalTickets) };
      });

      const sentimentDistribution = (['Positive', 'Neutral', 'Negative'] as const).map((name) => {
        const count = emailRows.filter((e) => String(e.sentiment) === name).length;
        return { name, count, pct: pct(count, totalEmails) };
      });

      const statusOrder: TicketStatus[] = ['NEW', 'DRAFT READY', 'TICKET CREATED', 'RESOLVED'];
      const statusDistribution = statusOrder.map((name) => {
        const count = tickets.filter((t) => t.status === name).length;
        return { name, count, pct: pct(count, totalTickets) };
      });

      // Trends
      const bucketMap = new Map<
        string,
        { label: string; sortKey: number; emails: number; tickets: number; duplicates: number }
      >();
      for (const e of emailRows) {
        const dt = new Date(String(e.received_at));
        if (Number.isNaN(dt.getTime())) continue;
        const hb = Math.floor(dt.getHours() / 6) * 6;
        const key = `${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}-${hb}`;
        const label = `${dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} ${String(hb).padStart(2, '0')}h`;
        const entry = bucketMap.get(key) || {
          label,
          sortKey: new Date(dt.getFullYear(), dt.getMonth(), dt.getDate(), hb).getTime(),
          emails: 0,
          tickets: 0,
          duplicates: 0,
        };
        entry.emails++;
        if (e.is_duplicate) entry.duplicates++;
        else entry.tickets++;
        bucketMap.set(key, entry);
      }

      const processingTrends = Array.from(bucketMap.values())
        .sort((a, b) => a.sortKey - b.sortKey)
        .slice(-12)
        .map(({ label, emails, tickets: tCount, duplicates }) => ({
          label,
          emails,
          tickets: tCount,
          duplicates,
        }));

      const queueCounts = new Map<string, number>();
      for (const t of tickets) {
        queueCounts.set(t.routingQueue, (queueCounts.get(t.routingQueue) || 0) + 1);
      }
      const routingBreakdown = Array.from(queueCounts.entries())
        .map(([queue, count]) => ({ queue, count }))
        .sort((a, b) => b.count - a.count);

      const issueClusters = detectCrossCustomerClusters(db);

      const payload: AnalyticsResponse = {
        totalEmailsProcessed: totalEmails,
        totalTickets,
        resolvedTickets,
        resolutionRatePct,
        averageTicketAgeHours,
        slaBreachPct,
        duplicatePreventionRatePct,
        duplicateEmailsPrevented: duplicatesPrevented,
        manualReviewCount,
        categoryDistribution,
        urgencyDistribution,
        sentimentDistribution,
        statusDistribution,
        processingTrends,
        routingBreakdown,
        issueClusters,
      };

      res.json(payload);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load analytics' });
    }
  });

  // 15. GET /api/sla — Live SLA monitor, alerts, escalation log, and active SLA rules
  router.get('/sla', (_req: Request, res: Response) => {
    try {
      const db = getDb();
      syncSlaStatuses(db);
      const configs = getSlaConfigurations(db);

      const ticketRows = db
        .prepare(
          `SELECT * FROM tickets
           ORDER BY CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END ASC, sla_deadline ASC`
        )
        .all() as Array<Record<string, unknown>>;

      const tickets = ticketRows.map((r) => mapTicketRow(r, configs));

      const escalationEvents = db
        .prepare(
          `SELECT h.id, h.ticket_id, t.ticket_code, t.subject, h.event_type, h.description, h.created_at
           FROM ticket_history h
           INNER JOIN tickets t ON t.id = h.ticket_id
           WHERE h.event_type IN ('SLA_ESCALATED', 'SLA_APPROACHING_ESCALATED', 'SLA_WARNING')
           ORDER BY h.created_at DESC
           LIMIT 25`
        )
        .all() as Array<Record<string, unknown>>;

      res.json({
        summary: {
          withinSla: tickets.filter((t) => t.slaStatus === 'Within SLA').length,
          approachingDeadline: tickets.filter((t) => t.slaStatus === 'Approaching Deadline').length,
          overdue: tickets.filter((t) => t.slaStatus === 'Overdue').length,
          resolved: tickets.filter((t) => t.slaStatus === 'Resolved').length,
          escalatedTotal: tickets.filter((t) => t.isEscalated).length,
        },
        tickets,
        configurations: configs,
        escalationEvents: escalationEvents.map((e) => ({
          id: Number(e.id),
          ticketId: Number(e.ticket_id),
          ticketCode: String(e.ticket_code),
          subject: String(e.subject),
          eventType: String(e.event_type),
          description: String(e.description),
          createdAt: String(e.created_at),
        })),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to fetch SLA data' });
    }
  });

  // 16. PUT /api/sla/configuration — Update configurable SLA durations & recalculate open ticket deadlines
  router.put('/sla/configuration', (req: Request, res: Response) => {
    const parsed = slaConfigUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid SLA configuration payload',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    try {
      const db = getDb();
      const nowIso = new Date().toISOString();
      const updateStmt = db.prepare(
        `UPDATE sla_configurations
         SET duration_hours = ?, warning_threshold_pct = ?, auto_escalate = ?, updated_at = ?
         WHERE rule_key = ?`
      );

      for (const cfg of parsed.data.configs) {
        updateStmt.run(
          cfg.durationHours,
          cfg.warningThresholdPct,
          cfg.autoEscalate ? 1 : 0,
          nowIso,
          cfg.ruleKey
        );
      }

      // Recalculate deadlines for unresolved tickets based on their original created_at timestamp
      const updatedConfigs = getSlaConfigurations(db);
      const openTickets = db
        .prepare(
          `SELECT id, category, urgency, created_at FROM tickets WHERE status != 'RESOLVED'`
        )
        .all() as Array<{
        id: number;
        category: EmailCategory;
        urgency: UrgencyLevel;
        created_at: string;
      }>;

      const updateTicketSla = db.prepare(
        `UPDATE tickets SET sla_hours = ?, sla_deadline = ? WHERE id = ?`
      );
      for (const t of openTickets) {
        const rule = resolveSlaRule(updatedConfigs, t.category, t.urgency);
        const startMs = new Date(t.created_at).getTime();
        const deadlineIso = new Date(startMs + rule.durationHours * 3600 * 1000).toISOString();
        updateTicketSla.run(rule.durationHours, deadlineIso, t.id);
      }

      syncSlaStatuses(db);
      res.json({ configurations: getSlaConfigurations(db) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to update SLA configuration',
      });
    }
  });

  // 17. GET & PUT /api/settings — Similarity thresholds & routing rules
  router.get('/settings', (_req: Request, res: Response) => {
    try {
      const db = getDb();
      res.json({
        settings: getApplicationSettings(db),
        slaConfigurations: getSlaConfigurations(db),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to load settings' });
    }
  });

  router.put('/settings', (req: Request, res: Response) => {
    const parsed = settingsUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid settings payload' });
      return;
    }

    try {
      const db = getDb();
      const current = getApplicationSettings(db);
      const nextAuto = parsed.data.autoMergeThreshold ?? current.autoMergeThreshold;
      const nextManual = parsed.data.manualReviewThreshold ?? current.manualReviewThreshold;
      if (nextManual >= nextAuto) {
        res.status(400).json({
          error: 'Manual Review Threshold must be strictly lower than Auto-Merge Threshold.',
        });
        return;
      }

      const updated = updateApplicationSettings(db, parsed.data);
      res.json({ settings: updated });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to save settings' });
    }
  });

  // 18. POST /api/system/reset — Cleanly clear transactional tables for fresh judge demonstrations
  router.post('/system/reset', (_req: Request, res: Response) => {
    try {
      const db = getDb();
      clearTransactionalData(db);
      res.json({ success: true, message: 'All emails, tickets, and threads cleared.' });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to reset data' });
    }
  });

  return router;
}
