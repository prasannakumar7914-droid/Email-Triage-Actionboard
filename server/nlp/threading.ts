import type { DatabaseSync } from 'node:sqlite';
import type { ApplicationSettings, EmailCategory } from '../../shared/types.ts';
import {
  computeTextPairSimilarity,
  extractUnigramKeywords,
  jaccardSimilarity,
  normalizeSubject,
} from './textUtils.ts';

export interface CandidateTicketRow {
  id: number;
  ticket_code: string;
  customer_email: string;
  subject: string;
  category: EmailCategory;
  status: string;
  order_id: string;
  account_id: string;
  issue_summary: string;
  created_at: string;
  updated_at: string;
  combined_history: string;
}

export interface ThreadMatchDecision {
  decision: 'MERGE' | 'MANUAL_REVIEW' | 'NEW_TICKET';
  matchedTicketId: number | null;
  matchedTicketCode: string | null;
  similarityScore: number;
  reason: string;
}

const FOLLOW_UP_MARKERS =
  /\b(following up|follow[\s-]?up|still waiting|previous (complaint|email|message|ticket|request|issue)|any update|any news|haven'?t heard|haven'?t received|still haven'?t|did not receive|didn'?t receive|no response|no reply|nobody replied|no one responded|second (email|time|reminder)|third (email|time)|gentle reminder|please resolve my|please respond|please reply|status of my|status please|update please|checking in|checking on this|update on my|still not resolved|still pending|still broken|still not working|still happening|still facing|still experiencing|happened again|happening again|as mentioned earlier|earlier email|last email|my earlier|my last|my ticket|regarding my|about my|again regarding|waiting since|nothing has been done|escalating this|bump)\b/i;

const GENERIC_FOLLOWUP_SUBJECTS =
  /^(following up|follow[\s-]?up|urgent help|urgent|reminder|any update|any news|status update|checking in|checking on this|please help|still waiting|re:|fwd:|help needed|update\??|bump|second reminder|no response)$/i;

const REPLY_PREFIX_REGEX = /^\s*(re|fwd|fw)\s*:/i;

function extractTicketCodeMention(text: string): string | null {
  const match = text.match(/\b(TKT-\d{3,8})\b/i);
  return match ? match[1].toUpperCase() : null;
}

/**
 * Evaluates whether an incoming email belongs to an existing unresolved customer ticket
 * using sender identity, Ticket Code / Order ID / Account ID exact matches, Re:/Fwd: reply headers,
 * TF-IDF cosine similarity across subject + full thread history, keyword overlap, and follow-up cues.
 */
export function evaluateThreadMatch(params: {
  db: DatabaseSync;
  senderEmail: string;
  subject: string;
  body: string;
  category: EmailCategory;
  orderId: string;
  accountId: string;
  settings: ApplicationSettings;
}): ThreadMatchDecision {
  const { db, senderEmail, subject, body, category, orderId, accountId, settings } = params;

  // Never merge spam into legitimate support tickets
  if (category === 'SPAM') {
    return {
      decision: 'NEW_TICKET',
      matchedTicketId: null,
      matchedTicketCode: null,
      similarityScore: 0,
      reason: 'Spam messages are isolated from customer support threads',
    };
  }

  const normalizedSender = senderEmail.trim().toLowerCase();
  const incomingText = `${subject} ${body}`;
  const mentionedTicketCode = extractTicketCodeMention(incomingText);

  // Retrieve unresolved tickets for the same sender, plus any open ticket matching exact Order ID or Ticket Code
  const candidateRows = db
    .prepare(
      `SELECT t.id, t.ticket_code, t.customer_email, t.subject, t.category, t.status,
              t.order_id, t.account_id, t.issue_summary, t.created_at, t.updated_at,
              COALESCE(GROUP_CONCAT(e.subject || ' ' || e.body, ' '), t.subject || ' ' || t.issue_summary) AS combined_history
       FROM tickets t
       LEFT JOIN emails e ON e.ticket_id = t.id
       WHERE t.status != 'RESOLVED'
         AND t.category != 'SPAM'
         AND (
           LOWER(t.customer_email) = ?
           OR (? != 'Not Provided' AND UPPER(t.order_id) = UPPER(?))
           OR (? != '' AND UPPER(t.ticket_code) = UPPER(?))
         )
       GROUP BY t.id
       ORDER BY t.updated_at DESC
       LIMIT 12`
    )
    .all(
      normalizedSender,
      orderId,
      orderId,
      mentionedTicketCode || '',
      mentionedTicketCode || ''
    ) as unknown as CandidateTicketRow[];

  if (candidateRows.length === 0) {
    return {
      decision: 'NEW_TICKET',
      matchedTicketId: null,
      matchedTicketCode: null,
      similarityScore: 0,
      reason: 'No open tickets found for this sender or order reference',
    };
  }

  // Fetch recent background documents for realistic corpus IDF weighting
  const bgRows = db
    .prepare('SELECT subject, body FROM emails ORDER BY id DESC LIMIT 40')
    .all() as Array<{ subject: string; body: string }>;
  const backgroundCorpus = bgRows.map((r) => `${r.subject} ${r.body}`);

  const incomingNormSubject = normalizeSubject(subject);
  const incomingKeywords = new Set(extractUnigramKeywords(incomingText, 12));
  const hasFollowUpCue = FOLLOW_UP_MARKERS.test(incomingText);
  const isReplySubject = REPLY_PREFIX_REGEX.test(subject);
  const isGenericFollowUpSubject = GENERIC_FOLLOWUP_SUBJECTS.test(incomingNormSubject);

  let bestMatch: {
    row: CandidateTicketRow;
    score: number;
    tfidfSim: number;
    reason: string;
    hardConflict: boolean;
  } | null = null;

  for (const candidate of candidateRows) {
    const sameSender = candidate.customer_email.trim().toLowerCase() === normalizedSender;
    const sameTicketCode =
      mentionedTicketCode !== null &&
      candidate.ticket_code.toUpperCase() === mentionedTicketCode;
    const sameOrderId =
      orderId !== 'Not Provided' &&
      candidate.order_id !== 'Not Provided' &&
      orderId.toUpperCase() === candidate.order_id.toUpperCase();
    const differentOrderId =
      orderId !== 'Not Provided' &&
      candidate.order_id !== 'Not Provided' &&
      orderId.toUpperCase() !== candidate.order_id.toUpperCase();
    const sameAccountId =
      accountId !== 'Not Provided' &&
      candidate.account_id !== 'Not Provided' &&
      accountId.toUpperCase() === candidate.account_id.toUpperCase();

    // Strong negative guard: explicitly different Order IDs represent separate purchases/issues!
    if (differentOrderId && !sameTicketCode) {
      continue;
    }

    const candidateNormSubject = normalizeSubject(candidate.subject);
    const subjectSim = computeTextPairSimilarity(
      incomingNormSubject,
      candidateNormSubject,
      backgroundCorpus
    );
    const bodyTfIdfSim = computeTextPairSimilarity(
      incomingText,
      candidate.combined_history,
      backgroundCorpus
    );
    const candidateKeywords = new Set(extractUnigramKeywords(candidate.combined_history, 15));
    const keywordOverlap = jaccardSimilarity(incomingKeywords, candidateKeywords);

    // Check category compatibility (allow ambiguous follow-ups or explicit Re: replies
    // that classify as GENERAL INQUIRY to match an open REFUND REQUEST or BUG REPORT)
    const sameCategory = candidate.category === category;
    const distinctTechnicalVsBillingConflict =
      !sameTicketCode &&
      !sameOrderId &&
      !hasFollowUpCue &&
      !(isReplySubject && subjectSim >= 0.7) &&
      ((candidate.category === 'REFUND REQUEST' && category === 'BUG REPORT') ||
        (candidate.category === 'BUG REPORT' && category === 'REFUND REQUEST'));

    if (distinctTechnicalVsBillingConflict && bodyTfIdfSim < 0.35 && subjectSim < 0.35) {
      // Same sender reporting a completely unrelated issue (e.g. a refund ticket + a separate app bug)
      continue;
    }

    let compositeScore = bodyTfIdfSim * 0.58 + subjectSim * 0.24 + keywordOverlap * 0.18;
    const signals: string[] = [];

    if (bodyTfIdfSim >= 0.15) {
      signals.push(`TF-IDF similarity ${(bodyTfIdfSim * 100).toFixed(0)}%`);
    }
    if (subjectSim >= 0.35) {
      signals.push(`subject match ${(subjectSim * 100).toFixed(0)}%`);
    }

    if (sameTicketCode) {
      compositeScore = Math.max(compositeScore, 0.95);
      signals.unshift(`exact Ticket Code reference (${mentionedTicketCode})`);
    }

    if (sameOrderId) {
      compositeScore = Math.max(compositeScore, 0.88);
      signals.unshift(`exact Order ID match (${orderId})`);
    }

    // Direct email thread reply ("Re: <existing subject>" or exact matching normalized subject from same sender)
    if (sameSender && isReplySubject && subjectSim >= 0.65) {
      compositeScore = Math.max(compositeScore, 0.84);
      signals.unshift('direct email reply header (Re:/Fwd:) matching thread subject');
    } else if (sameSender && subjectSim >= 0.78 && (sameCategory || hasFollowUpCue)) {
      compositeScore = Math.max(compositeScore, 0.76);
      signals.unshift('identical normalized subject from same sender');
    }

    if (sameAccountId && sameCategory && bodyTfIdfSim >= 0.12) {
      compositeScore += 0.14;
      signals.push(`same Account ID (${accountId})`);
    }

    // Context-aware follow-up handling:
    // If same sender explicitly writes a follow-up ("Following Up", "still waiting for my refund",
    // "Urgent Help: Please resolve my previous complaint"), link to their matching/most-recent open ticket
    if (sameSender && hasFollowUpCue) {
      if (sameCategory) {
        compositeScore = Math.max(compositeScore + 0.32, 0.68);
        signals.unshift('follow-up phrasing + matching issue category');
      } else if (isGenericFollowUpSubject || incomingText.length < 220) {
        // Generic reminder email referencing a previous complaint
        const senderOpenCount = candidateRows.filter(
          (r) => r.customer_email.trim().toLowerCase() === normalizedSender
        ).length;
        if (senderOpenCount === 1 || bodyTfIdfSim >= 0.08) {
          compositeScore = Math.max(compositeScore + 0.36, 0.62);
          signals.unshift('context-aware follow-up referencing prior open complaint');
        } else {
          // Multiple open tickets for this sender and message is totally generic -> Manual Review!
          compositeScore = Math.max(
            settings.manualReviewThreshold + 0.04,
            Math.min(settings.autoMergeThreshold - 0.03, compositeScore + 0.2)
          );
          signals.unshift('generic follow-up with multiple open tickets — review recommended');
        }
      }
    }

    // Same sender + same category with solid lexical overlap
    if (sameSender && sameCategory && (bodyTfIdfSim >= 0.22 || subjectSim >= 0.45)) {
      compositeScore += 0.14;
      signals.push('same sender & category');
    }

    const bounded = Number(Math.min(0.99, compositeScore).toFixed(3));
    const reasonText =
      signals.length > 0
        ? `Matched ${candidate.ticket_code} via ${signals.slice(0, 3).join(', ')}`
        : `Low lexical overlap with ${candidate.ticket_code}`;

    if (!bestMatch || bounded > bestMatch.score) {
      bestMatch = {
        row: candidate,
        score: bounded,
        tfidfSim: bodyTfIdfSim,
        reason: reasonText,
        hardConflict: false,
      };
    }
  }

  if (!bestMatch) {
    return {
      decision: 'NEW_TICKET',
      matchedTicketId: null,
      matchedTicketCode: null,
      similarityScore: 0,
      reason: 'Distinct customer issue — no matching open thread found',
    };
  }

  if (bestMatch.score >= settings.autoMergeThreshold) {
    return {
      decision: 'MERGE',
      matchedTicketId: bestMatch.row.id,
      matchedTicketCode: bestMatch.row.ticket_code,
      similarityScore: bestMatch.score,
      reason: bestMatch.reason,
    };
  }

  if (bestMatch.score >= settings.manualReviewThreshold) {
    return {
      decision: 'MANUAL_REVIEW',
      matchedTicketId: bestMatch.row.id,
      matchedTicketCode: bestMatch.row.ticket_code,
      similarityScore: bestMatch.score,
      reason: `Borderline thread similarity (${Math.round(bestMatch.score * 100)}%) with ${bestMatch.row.ticket_code} — flagged for manual review`,
    };
  }

  return {
    decision: 'NEW_TICKET',
    matchedTicketId: null,
    matchedTicketCode: null,
    similarityScore: bestMatch.score,
    reason: 'Below similarity threshold — treated as a separate customer issue',
  };
}
