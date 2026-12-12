import type { EmailCategory } from '../../shared/types.ts';
import { cleanText } from './textUtils.ts';

export interface ExtractionResult {
  customerName: string;
  senderEmail: string;
  orderId: string;
  accountId: string;
  issueSummary: string;
  requestedAction: string;
  emailTimestamp: string;
}

const ORDER_ID_PATTERNS: RegExp[] = [
  /\b(ORD|INV|TXN|PKG|SHP)[-_\s#]*([A-Z0-9]+(?:-[A-Z0-9]+)*)\b/gi,
  /\border\s*(?:id|number|no\.?|#)\s*(?:is|:)?\s*#?([A-Z0-9]+(?:-[A-Z0-9]+)*)\b/gi,
  /\b(?:invoice|reference|ref)\s*(?:id|number|no\.?|#)\s*(?:is|:)?\s*#?([A-Z0-9]+(?:-[A-Z0-9]+)*)\b/gi,
];

const ACCOUNT_ID_PATTERNS: RegExp[] = [
  /\b(ACC|ACCT|USR|CUST|CID|MEM)[-_\s#]*([A-Z0-9]+(?:-[A-Z0-9]+)*)\b/gi,
  /\b(?:account|customer|user|member)\s*(?:id|number|no\.?|#|:)\s*(?:is|:)?\s*#?([A-Z0-9]+(?:-[A-Z0-9]+)*)\b/gi,
];

const SELF_INTRO_NAME_PATTERNS: RegExp[] = [
  /(?:\bI\s+am|\bI'm|\b[Mm]y\s+name\s+is|\b[Tt]his\s+is)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/,
  /(?:[Rr]egards|[Ss]incerely|[Tt]hanks|[Bb]est|[Cc]heers),?\s*\n+\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/,
];

const ACTION_PATTERNS: Array<{ regex: RegExp; action: string }> = [
  { regex: /\b(replacement|replace (the |my )?(item|product|laptop|phone|device|unit)|send a new one)\b/i, action: 'Replacement' },
  { regex: /\b(full refund|issue (a )?refund|process (my |a )?refund|send (a |my )?refund|need (a )?refund|want (a )?refund|refund (my )?(money|amount|payment)|money back|credit back|reverse (the )?charge|reimburse|reimbursement)\b/i, action: 'Refund' },
  { regex: /\b(cancel (my )?(order|subscription|plan|membership)|stop renewal)\b/i, action: 'Cancellation' },
  { regex: /\b(fix (the |this )?(bug|issue|error|crash|outage)|resolve (the )?(error|crash|outage)|restore (service|access)|investigate)\b/i, action: 'Technical Fix / Investigation' },
  { regex: /\b(reset (my )?password|unlock (my )?account|recover (my )?account|restore login)\b/i, action: 'Account Recovery' },
  { regex: /\b(track|tracking|delivery update|expedite|check (my )?shipment|when will it arrive)\b/i, action: 'Delivery Status Update' },
  { regex: /\b(invoice|receipt|tax bill|gst)\b/i, action: 'Provide Invoice / Billing Document' },
  { regex: /\b(provide|share|let me know|tell me|clarify|explain|confirm|send details|working hours|office address|schedule a demo)\b/i, action: 'Information / Clarification' },
  { regex: /\b(resolve my previous complaint|status update|update on my|follow up|still waiting)\b/i, action: 'Status Update & Resolution' },
];

function extractMatchCode(text: string, patterns: RegExp[], prefixHint?: string): string {
  for (let i = 0; i < patterns.length; i++) {
    const matches = text.matchAll(patterns[i]);
    for (const match of matches) {
      if (i === 0) {
        const prefix = match[1]?.toUpperCase() || '';
        const code = match[2]?.toUpperCase() || '';
        // Require at least 3 digits/chars including a digit so words like "ACCOUNT" never falsely match
        if (code.length >= 3 && /\d/.test(code)) {
          const rawFull = match[0].replace(/\s+/g, '').replace(/^#/, '').toUpperCase();
          // Preserve clean canonical format (e.g., ORD12345 or ORD-2025-9912 or ACC-4490)
          if (rawFull.includes('-')) return rawFull;
          return `${prefix}${code}`;
        }
      } else {
        const val = (match[1] || '').toUpperCase();
        if (val.length >= 3 && /\d/.test(val)) {
          if (prefixHint && /^\d+(?:-\d+)*$/.test(val)) {
            return `${prefixHint}${val}`;
          }
          return val;
        }
      }
    }
  }
  return 'Not Provided';
}

function extractCustomerName(senderName: string, body: string): string {
  const trimmedSender = senderName.trim();
  if (
    trimmedSender.length >= 2 &&
    !/^(unknown|not provided|n\/a|customer|user|anonymous)$/i.test(trimmedSender)
  ) {
    return trimmedSender;
  }

  for (const pattern of SELF_INTRO_NAME_PATTERNS) {
    const match = body.match(pattern);
    if (match && match[1]) {
      const candidate = match[1].trim();
      if (!/^(Support|Team|Customer|Admin|Help|Order|Urgent)$/i.test(candidate)) {
        return candidate;
      }
    }
  }

  return 'Not Provided';
}

function extractIssueSummary(subject: string, body: string): string {
  const cleanedBody = cleanText(body)
    .replace(/^(hi|hello|hey|dear\s+[a-z\s]+)[,!\s]+/i, '')
    .trim();

  const sentences = cleanedBody
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8);

  const greetingOrFiller =
    /^(hello|hi|hey|dear|my name is|i am [a-z]+\.?$|hope you are doing well|thank you|thanks|regards|sincerely|best regards)/i;

  // Prefer sentences describing an actual issue/request rather than pure greetings or bare IDs
  const informative = sentences.filter((s) => !greetingOrFiller.test(s));

  let summary = '';
  if (informative.length > 0) {
    // Pick up to two concise sentences, prioritizing ones with problem/action verbs
    const prioritySentence = informative.find((s) =>
      /\b(crash|down|error|deducted|charged|cancelled|damaged|broken|refund|delay|missing|cannot|can't|unable|waiting|failed|wrong|hours|address|price|invoice|won|prize)\b/i.test(
        s
      )
    );
    if (prioritySentence) {
      summary = prioritySentence;
      const nextIdx = informative.indexOf(prioritySentence) + 1;
      if (summary.length < 75 && informative[nextIdx] && informative[nextIdx].length < 95) {
        summary = `${summary} ${informative[nextIdx]}`;
      }
    } else {
      summary = informative.slice(0, 2).join(' ');
    }
  } else if (cleanedBody.length > 0) {
    summary = cleanedBody;
  } else {
    summary = subject.trim();
  }

  if (summary.length > 175) {
    summary = summary.slice(0, 172).trimEnd() + '...';
  }

  return summary || subject.trim() || 'Not Provided';
}

function extractRequestedAction(subject: string, body: string, category: EmailCategory): string {
  const fullText = `${subject} ${body}`;
  for (const item of ACTION_PATTERNS) {
    if (item.regex.test(fullText)) {
      return item.action;
    }
  }

  if (category === 'SPAM') {
    return 'Quarantine / Ignore';
  }
  if (category === 'BUG REPORT' && /\b(crash|down|error|broken|cannot|fails)\b/i.test(fullText)) {
    return 'Technical Fix / Investigation';
  }
  if (category === 'REFUND REQUEST' && /\b(deducted|charged twice|cancelled)\b/i.test(fullText)) {
    return 'Refund';
  }

  return 'Not Provided';
}

export function extractEmailDetails(params: {
  senderName: string;
  senderEmail: string;
  subject: string;
  body: string;
  receivedAt: string;
  category: EmailCategory;
}): ExtractionResult {
  const { senderName, senderEmail, subject, body, receivedAt, category } = params;
  const fullText = `${subject}\n${body}`;

  const orderId = extractMatchCode(fullText, ORDER_ID_PATTERNS, 'ORD-');
  const accountId = extractMatchCode(fullText, ACCOUNT_ID_PATTERNS, 'ACC-');
  const customerName = extractCustomerName(senderName, body);
  const issueSummary = extractIssueSummary(subject, body);
  const requestedAction = extractRequestedAction(subject, body, category);

  return {
    customerName,
    senderEmail: senderEmail.trim() || 'Not Provided',
    orderId,
    accountId,
    issueSummary,
    requestedAction,
    emailTimestamp: receivedAt,
  };
}
