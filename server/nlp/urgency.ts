import type { EmailCategory, SentimentLabel, UrgencyLevel } from '../../shared/types.ts';

export interface UrgencyResult {
  urgency: UrgencyLevel;
  priorityScore: number; // 1 to 100
  urgencyReason: string;
}

const CRITICAL_PATTERNS: Array<{ regex: RegExp; reason: string; points: number }> = [
  { regex: /\b(entire website is down|website is down|site is down|server down|complete outage|system outage|production down|service unavailable|all users affected)\b/i, reason: 'Service outage / site-wide downtime reported', points: 52 },
  { regex: /\b(security breach|account hacked|unauthorized access|data leak|compromised|fraudulent transaction)\b/i, reason: 'Security or account compromise alert', points: 50 },
  { regex: /\b(data loss|all data deleted|database corrupted|records disappeared|wiped out)\b/i, reason: 'Data integrity or data loss incident', points: 48 },
  { regex: /\b(checkout (is )?broken|payment gateway down|cannot process payments|blocking all orders)\b/i, reason: 'Revenue-blocking checkout failure', points: 46 },
];

const HIGH_PATTERNS: Array<{ regex: RegExp; reason: string; points: number }> = [
  { regex: /\b(deducted twice|charged twice|double charge|double deduction|billed twice|overcharged)\b/i, reason: 'Duplicate payment deduction requires fast billing review', points: 32 },
  { regex: /\b(money (was )?deducted|amount debited|unauthorized charge|refund (is )?still pending)\b/i, reason: 'Customer funds deducted without fulfillment', points: 26 },
  { regex: /\b(crashes whenever|app crashes|cannot log\s*in|can'?t log\s*in|unable to access account|login loop|error 500|502|503|504)\b/i, reason: 'Core account access or crash bug blocking user workflow', points: 28 },
  { regex: /\b(arrived damaged|cracked screen|broken on arrival|defective unit|wrong product)\b/i, reason: 'Damaged or incorrect high-impact order fulfillment', points: 24 },
  { regex: /\b(urgent|asap|immediately|emergency|critical|escalation|legal action|consumer forum)\b/i, reason: 'Explicit urgency or escalation indicator in message', points: 18 },
];

const MEDIUM_PATTERNS: Array<{ regex: RegExp; reason: string; points: number }> = [
  { regex: /\b(delivery is delayed|shipment delayed|late delivery|delayed order|where is my order)\b/i, reason: 'Order delivery delay requiring tracking follow-up', points: 18 },
  { regex: /\b(missing item|partial order|wrong invoice|gst invoice|billing address|cancel subscription)\b/i, reason: 'Order or account modification request', points: 16 },
  { regex: /\b(slow|glitch|layout broken|filter not working|export fails|cannot upload)\b/i, reason: 'Non-outage functional bug affecting specific workflow', points: 18 },
];

const LOW_PATTERNS: Array<{ regex: RegExp; reason: string }> = [
  { regex: /\b(office timings|working hours|office address|phone number|contact details|pricing|discount|warranty policy|shipping policy|how do i|compatibility)\b/i, reason: 'Routine informational inquiry' },
  { regex: /\b(love your service|thank you for|great job|wonderful support)\b/i, reason: 'Positive customer feedback' },
];

export function scoreUrgency(params: {
  subject: string;
  body: string;
  category: EmailCategory;
  sentiment: SentimentLabel;
  followUpCount?: number;
  isSlaOverdue?: boolean;
}): UrgencyResult {
  const { subject, body, category, sentiment, followUpCount = 0, isSlaOverdue = false } = params;
  const fullText = `${subject} ${body}`;

  // Spam is always LOW urgency with minimal score
  if (category === 'SPAM') {
    return {
      urgency: 'LOW',
      priorityScore: 8,
      urgencyReason: 'Classified as Spam / unsolicited promotional content',
    };
  }

  let score = 20;
  const reasons: string[] = [];

  // Category baseline (strictly separate from sentiment)
  if (category === 'BUG REPORT') {
    score += 24;
    reasons.push('Technical bug report baseline');
  } else if (category === 'REFUND REQUEST') {
    score += 22;
    reasons.push('Financial refund request baseline');
  } else {
    score += 8;
  }

  let criticalMatched = false;
  for (const rule of CRITICAL_PATTERNS) {
    if (rule.regex.test(fullText)) {
      score += rule.points;
      reasons.unshift(rule.reason);
      criticalMatched = true;
    }
  }

  for (const rule of HIGH_PATTERNS) {
    if (rule.regex.test(fullText)) {
      score += rule.points;
      reasons.push(rule.reason);
    }
  }

  for (const rule of MEDIUM_PATTERNS) {
    if (rule.regex.test(fullText)) {
      score += rule.points;
      reasons.push(rule.reason);
    }
  }

  // Note: Negative sentiment contributes only a modest tie-breaker (+6),
  // so an unhappy inquiry never falsely escalates into CRITICAL on sentiment alone.
  if (sentiment === 'Negative') {
    score += 6;
  }

  // Repeat follow-up escalation signal
  if (followUpCount >= 2) {
    score += 18;
    reasons.unshift(`Customer sent ${followUpCount} follow-up reminders on unresolved issue`);
  } else if (followUpCount === 1) {
    score += 10;
    reasons.push('Customer follow-up on existing open ticket');
  }

  if (isSlaOverdue) {
    score += 25;
    reasons.unshift('SLA deadline breached — auto-escalated');
  }

  // Routine inquiry cap when no severe signals fired
  if (
    category === 'GENERAL INQUIRY' &&
    !criticalMatched &&
    followUpCount === 0 &&
    !isSlaOverdue
  ) {
    const lowHit = LOW_PATTERNS.find((p) => p.regex.test(fullText));
    if (lowHit && score < 46) {
      score = Math.min(score, 30);
      reasons.unshift(lowHit.reason);
    }
  }

  const boundedScore = Math.max(5, Math.min(100, Math.round(score)));

  let urgency: UrgencyLevel;
  if (criticalMatched || boundedScore >= 82) {
    urgency = 'CRITICAL';
  } else if (boundedScore >= 60) {
    urgency = 'HIGH';
  } else if (boundedScore >= 38) {
    urgency = 'MEDIUM';
  } else {
    urgency = 'LOW';
  }

  const dedupedReasons = Array.from(new Set(reasons));
  const primaryReason =
    dedupedReasons.slice(0, 2).join('; ') || `${urgency} priority assigned by triage matrix`;

  return {
    urgency,
    priorityScore: boundedScore,
    urgencyReason: primaryReason,
  };
}

export function urgencyRank(urgency: UrgencyLevel): number {
  switch (urgency) {
    case 'CRITICAL':
      return 4;
    case 'HIGH':
      return 3;
    case 'MEDIUM':
      return 2;
    case 'LOW':
      return 1;
  }
}

export function escalateUrgencyOneLevel(current: UrgencyLevel): UrgencyLevel {
  if (current === 'LOW') return 'MEDIUM';
  if (current === 'MEDIUM') return 'HIGH';
  return 'CRITICAL';
}
