import type { DatabaseSync } from 'node:sqlite';
import type {
  EmailCategory,
  SlaConfiguration,
  SlaStatus,
  TicketStatus,
  UrgencyLevel,
} from '../../shared/types.ts';
import { getApplicationSettings, getSlaConfigurations } from '../db.ts';
import { escalateUrgencyOneLevel } from './urgency.ts';

export interface SlaComputation {
  slaHours: number;
  slaDeadline: string;
  slaStatus: SlaStatus;
  remainingMs: number;
  elapsedPct: number;
  warningThresholdPct: number;
  autoEscalate: boolean;
}

export function resolveSlaRule(
  configs: SlaConfiguration[],
  category: EmailCategory,
  urgency: UrgencyLevel
): SlaConfiguration {
  // Prefer specific category + urgency rule (e.g., Critical Bug: 4h)
  const exact = configs.find(
    (c) => c.category === category && c.urgencyFilter === urgency
  );
  if (exact) return exact;

  // Fall back to category-level default (urgencyFilter === 'ANY')
  const categoryDefault = configs.find(
    (c) => c.category === category && c.urgencyFilter === 'ANY'
  );
  if (categoryDefault) return categoryDefault;

  // Safe fallback
  return {
    id: 0,
    ruleKey: 'FALLBACK',
    label: 'Default SLA',
    category,
    urgencyFilter: 'ANY',
    durationHours: category === 'BUG REPORT' ? 12 : category === 'REFUND REQUEST' ? 24 : 48,
    warningThresholdPct: 80,
    autoEscalate: true,
    updatedAt: new Date().toISOString(),
  };
}

export function calculateSlaMetrics(params: {
  createdAt: string;
  slaHours: number;
  slaDeadline: string;
  status: TicketStatus;
  warningThresholdPct?: number;
  nowMs?: number;
}): {
  slaStatus: SlaStatus;
  remainingMs: number;
  elapsedPct: number;
} {
  const {
    createdAt,
    slaHours,
    slaDeadline,
    status,
    warningThresholdPct = 80,
    nowMs = Date.now(),
  } = params;

  if (status === 'RESOLVED') {
    return {
      slaStatus: 'Resolved',
      remainingMs: 0,
      elapsedPct: 100,
    };
  }

  const startMs = new Date(createdAt).getTime();
  const deadlineMs = new Date(slaDeadline).getTime();
  const totalDurationMs = Math.max(deadlineMs - startMs, slaHours * 3600 * 1000, 60_000);
  const elapsedMs = Math.max(0, nowMs - startMs);
  const remainingMs = deadlineMs - nowMs;
  const elapsedPct = Math.min(200, Math.round((elapsedMs / totalDurationMs) * 100));

  if (remainingMs <= 0) {
    return {
      slaStatus: 'Overdue',
      remainingMs,
      elapsedPct,
    };
  }

  if (elapsedPct >= warningThresholdPct) {
    return {
      slaStatus: 'Approaching Deadline',
      remainingMs,
      elapsedPct,
    };
  }

  return {
    slaStatus: 'Within SLA',
    remainingMs,
    elapsedPct,
  };
}

function extractMaxMonetaryValueUsd(text: string): number {
  let maxUsd = 0;

  // USD / EUR / GBP patterns: $650, $1,250.00, USD 800, EUR 600, £500
  const usdMatches = text.matchAll(/(?:\$|usd\s*|eur\s*|€|£)\s*([0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:\.[0-9]{1,2})?/gi);
  for (const m of usdMatches) {
    const val = Number(m[1].replace(/,/g, ''));
    if (!Number.isNaN(val) && val > maxUsd) maxUsd = val;
  }

  // INR patterns: ₹45,000, Rs. 25000, INR 18000 (converted at ~83 INR/USD for unified threshold comparison)
  const inrMatches = text.matchAll(/(?:₹|rs\.?|inr)\s*([0-9]{1,3}(?:,[0-9]{2,3})+|[0-9]+)(?:\.[0-9]{1,2})?/gi);
  for (const m of inrMatches) {
    const inrVal = Number(m[1].replace(/,/g, ''));
    if (!Number.isNaN(inrVal)) {
      const usdEq = inrVal / 83;
      if (usdEq > maxUsd) maxUsd = usdEq;
    }
  }

  return maxUsd;
}

export function assignRoutingQueue(params: {
  category: EmailCategory;
  urgency: UrgencyLevel;
  body: string;
  highValueRefundRouting: boolean;
  highValueRefundThreshold?: number;
  highValueRefundQueue?: string;
  criticalBugQueue?: string;
}): string {
  const {
    category,
    urgency,
    body,
    highValueRefundRouting,
    highValueRefundThreshold = 500,
    highValueRefundQueue = 'Senior Billing Review Queue',
    criticalBugQueue = 'Engineering Incident Response',
  } = params;

  if (category === 'SPAM') {
    return 'Spam Quarantine';
  }

  if (category === 'BUG REPORT') {
    if (urgency === 'CRITICAL') return criticalBugQueue;
    return 'Technical Support Engineering';
  }

  if (category === 'REFUND REQUEST') {
    const detectedAmountUsd = extractMaxMonetaryValueUsd(body);
    const exceedsAmountThreshold =
      detectedAmountUsd > 0 && detectedAmountUsd >= highValueRefundThreshold;
    const highValueKeyword =
      /\b(deducted twice|double charge|charged twice|laptop|macbook|enterprise|annual subscription)\b/i.test(
        body
      );
    if (
      highValueRefundRouting &&
      (urgency === 'CRITICAL' || urgency === 'HIGH' || exceedsAmountThreshold || highValueKeyword)
    ) {
      return highValueRefundQueue;
    }
    return 'Billing & Refunds Queue';
  }

  return 'General Customer Operations';
}

/**
 * Synchronizes all unresolved tickets against the current server clock.
 * Flags approaching deadlines, auto-escalates approaching breaches and overdue tickets,
 * updates routing queues when escalated, and records audit events in ticket_history.
 */
export function syncSlaStatuses(db: DatabaseSync, nowMs = Date.now()): {
  evaluated: number;
  newlyEscalated: number;
  overdueCount: number;
  approachingCount: number;
} {
  const configs = getSlaConfigurations(db);
  const settings = getApplicationSettings(db);
  const nowIso = new Date(nowMs).toISOString();

  const openTickets = db
    .prepare(
      `SELECT id, ticket_code, subject, issue_summary, category, urgency, priority_score, urgency_reason,
              status, sla_hours, sla_deadline, sla_status, is_escalated, routing_queue, created_at
       FROM tickets
       WHERE status != 'RESOLVED'`
    )
    .all() as Array<{
    id: number;
    ticket_code: string;
    subject: string;
    issue_summary: string;
    category: EmailCategory;
    urgency: UrgencyLevel;
    priority_score: number;
    urgency_reason: string;
    status: TicketStatus;
    sla_hours: number;
    sla_deadline: string;
    sla_status: SlaStatus;
    is_escalated: number;
    routing_queue: string;
    created_at: string;
  }>;

  const updateSlaOnly = db.prepare(
    `UPDATE tickets SET sla_status = ?, updated_at = ? WHERE id = ?`
  );
  const escalateStmt = db.prepare(
    `UPDATE tickets
     SET sla_status = ?,
         urgency = ?,
         priority_score = ?,
         urgency_reason = ?,
         routing_queue = ?,
         is_escalated = 1,
         escalated_at = ?,
         updated_at = ?
     WHERE id = ?`
  );
  const insertHistory = db.prepare(
    `INSERT INTO ticket_history (ticket_id, event_type, description, actor, metadata, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  let newlyEscalated = 0;
  let overdueCount = 0;
  let approachingCount = 0;

  for (const t of openTickets) {
    const rule = resolveSlaRule(configs, t.category, t.urgency);
    const metrics = calculateSlaMetrics({
      createdAt: t.created_at,
      slaHours: t.sla_hours,
      slaDeadline: t.sla_deadline,
      status: t.status,
      warningThresholdPct: rule.warningThresholdPct,
      nowMs,
    });

    if (metrics.slaStatus === 'Overdue') {
      overdueCount++;
      const alreadyBreachLogged = t.urgency_reason.includes('SLA deadline breached');
      if (
        (!t.is_escalated || !alreadyBreachLogged) &&
        settings.autoEscalationEnabled &&
        rule.autoEscalate
      ) {
        const nextUrgency = t.is_escalated && t.urgency !== 'CRITICAL'
          ? escalateUrgencyOneLevel(t.urgency)
          : !t.is_escalated
            ? escalateUrgencyOneLevel(t.urgency)
            : t.urgency;
        const urgencyFloor =
          nextUrgency === 'CRITICAL' ? 92 : nextUrgency === 'HIGH' ? 76 : 56;
        const nextPriority = Math.min(100, Math.max(t.priority_score + 18, urgencyFloor));
        const nextReason = alreadyBreachLogged
          ? t.urgency_reason
          : `SLA deadline breached (${t.sla_hours}h limit exceeded) — auto-escalated from ${t.urgency} to ${nextUrgency}`;
        const nextQueue = assignRoutingQueue({
          category: t.category,
          urgency: nextUrgency,
          body: `${t.subject} ${t.issue_summary}`,
          highValueRefundRouting: settings.highValueRefundRouting,
          highValueRefundThreshold: settings.highValueRefundThreshold,
          highValueRefundQueue: settings.highValueRefundQueue,
          criticalBugQueue: settings.criticalBugQueue,
        });

        escalateStmt.run(
          'Overdue',
          nextUrgency,
          nextPriority,
          nextReason,
          nextQueue,
          nowIso,
          nowIso,
          t.id
        );
        insertHistory.run(
          t.id,
          'SLA_ESCALATED',
          `SLA breached (${t.sla_hours}h deadline passed). Priority auto-escalated from ${t.urgency} to ${nextUrgency}.`,
          'SLA Monitor Engine',
          JSON.stringify({
            previousUrgency: t.urgency,
            newUrgency: nextUrgency,
            previousPriority: t.priority_score,
            newPriority: nextPriority,
          }),
          nowIso
        );
        newlyEscalated++;
      } else if (t.sla_status !== 'Overdue') {
        updateSlaOnly.run('Overdue', nowIso, t.id);
      }
    } else if (metrics.slaStatus === 'Approaching Deadline') {
      approachingCount++;
      if (
        !t.is_escalated &&
        settings.autoEscalationEnabled &&
        settings.autoEscalateApproaching &&
        rule.autoEscalate
      ) {
        const nextUrgency = escalateUrgencyOneLevel(t.urgency);
        const urgencyFloor =
          nextUrgency === 'CRITICAL' ? 90 : nextUrgency === 'HIGH' ? 74 : 54;
        const nextPriority = Math.min(100, Math.max(t.priority_score + 12, urgencyFloor));
        const nextReason = `Approaching SLA breach (${metrics.elapsedPct}% of ${t.sla_hours}h elapsed) — auto-escalated from ${t.urgency} to ${nextUrgency}`;
        const nextQueue = assignRoutingQueue({
          category: t.category,
          urgency: nextUrgency,
          body: `${t.subject} ${t.issue_summary}`,
          highValueRefundRouting: settings.highValueRefundRouting,
          highValueRefundThreshold: settings.highValueRefundThreshold,
          highValueRefundQueue: settings.highValueRefundQueue,
          criticalBugQueue: settings.criticalBugQueue,
        });

        escalateStmt.run(
          'Approaching Deadline',
          nextUrgency,
          nextPriority,
          nextReason,
          nextQueue,
          nowIso,
          nowIso,
          t.id
        );
        insertHistory.run(
          t.id,
          'SLA_APPROACHING_ESCALATED',
          `Ticket reached ${metrics.elapsedPct}% of its ${t.sla_hours}h SLA window (approaching breach) — auto-escalated from ${t.urgency} to ${nextUrgency}.`,
          'SLA Monitor Engine',
          JSON.stringify({
            elapsedPct: metrics.elapsedPct,
            thresholdPct: rule.warningThresholdPct,
            previousUrgency: t.urgency,
            newUrgency: nextUrgency,
          }),
          nowIso
        );
        newlyEscalated++;
      } else if (t.sla_status !== 'Approaching Deadline') {
        updateSlaOnly.run('Approaching Deadline', nowIso, t.id);
        insertHistory.run(
          t.id,
          'SLA_WARNING',
          `Ticket reached ${metrics.elapsedPct}% of its ${t.sla_hours}h SLA window and is approaching deadline.`,
          'SLA Monitor Engine',
          JSON.stringify({ elapsedPct: metrics.elapsedPct, thresholdPct: rule.warningThresholdPct }),
          nowIso
        );
      }
    } else if (t.sla_status !== 'Within SLA') {
      updateSlaOnly.run('Within SLA', nowIso, t.id);
    }
  }

  return {
    evaluated: openTickets.length,
    newlyEscalated,
    overdueCount,
    approachingCount,
  };
}
