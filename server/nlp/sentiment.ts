import type { SentimentLabel } from '../../shared/types.ts';
import { cleanText } from './textUtils.ts';

export interface SentimentResult {
  sentiment: SentimentLabel;
  score: number; // -1.0 to +1.0
  matchedTerms: string[];
}

const POSITIVE_LEXICON: Record<string, number> = {
  love: 2.2,
  loved: 2.2,
  great: 1.8,
  excellent: 2.3,
  amazing: 2.2,
  awesome: 2.0,
  wonderful: 2.1,
  fantastic: 2.1,
  helpful: 1.7,
  appreciate: 1.6,
  appreciated: 1.6,
  thanks: 0.9,
  thank: 0.9,
  happy: 1.8,
  satisfied: 1.7,
  smooth: 1.3,
  fast: 1.0,
  quick: 1.0,
  impressed: 1.9,
  pleasant: 1.5,
  outstanding: 2.2,
  superb: 2.1,
  reliable: 1.4,
  resolved: 1.2,
  best: 1.3,
  good: 1.2,
  nice: 1.1,
  delighted: 2.1,
};

const NEGATIVE_LEXICON: Record<string, number> = {
  disappointed: -2.2,
  disappointing: -2.1,
  frustrated: -2.2,
  frustrating: -2.1,
  angry: -2.4,
  furious: -2.6,
  terrible: -2.5,
  horrible: -2.5,
  awful: -2.4,
  worst: -2.6,
  unacceptable: -2.4,
  useless: -2.2,
  broken: -1.7,
  damaged: -1.8,
  defective: -1.8,
  crash: -1.6,
  crashes: -1.6,
  crashed: -1.6,
  crashing: -1.6,
  failed: -1.5,
  failing: -1.5,
  failure: -1.6,
  error: -1.1,
  delayed: -1.4,
  delay: -1.3,
  missing: -1.4,
  lost: -1.5,
  scam: -2.6,
  fraud: -2.6,
  ridiculous: -2.2,
  pathetic: -2.5,
  annoyed: -1.9,
  annoying: -1.9,
  waiting: -0.9,
  never: -0.6,
  poor: -1.8,
  bad: -1.7,
  stuck: -1.3,
  wrong: -1.5,
  deducted: -1.2,
  overcharged: -1.9,
  complaint: -1.4,
  hate: -2.4,
  ruined: -2.2,
  unusable: -2.1,
  upset: -2.0,
  unhappy: -2.0,
  regret: -1.6,
  horrendous: -2.5,
  inconvenience: -1.2,
  slow: -1.1,
  problem: -1.3,
  locked: -1.6,
  unable: -1.3,
  blocked: -1.5,
  unresponsive: -1.7,
};

const NEGATIONS = new Set([
  'not', 'no', 'never', 'hardly', 'barely', 'neither', 'nor',
  "don't", "doesn't", "didn't", "isn't", "aren't", "wasn't", "weren't",
  "can't", "cannot", "couldn't", "won't", "wouldn't",
]);

const INTENSIFIERS: Record<string, number> = {
  extremely: 1.6,
  very: 1.35,
  really: 1.3,
  completely: 1.5,
  totally: 1.45,
  absolutely: 1.5,
  highly: 1.35,
  deeply: 1.4,
  severely: 1.5,
  utterly: 1.5,
  so: 1.25,
};

export function analyzeSentiment(subject: string, body: string): SentimentResult {
  const cleaned = cleanText(`${subject}. ${body}`).toLowerCase();
  const tokens = cleaned.match(/[a-z']+/g) || [];

  let totalScore = 0;
  let hits = 0;
  const matchedTerms: string[] = [];

  for (let i = 0; i < tokens.length; i++) {
    const word = tokens[i];
    let valence = POSITIVE_LEXICON[word] ?? NEGATIVE_LEXICON[word] ?? 0;
    if (valence === 0) continue;

    // Check previous 2 tokens for negation or intensifier
    let negated = false;
    let multiplier = 1.0;
    for (let lookback = 1; lookback <= 2; lookback++) {
      const prev = tokens[i - lookback];
      if (!prev) break;
      if (NEGATIONS.has(prev)) {
        negated = true;
      }
      if (INTENSIFIERS[prev]) {
        multiplier = Math.max(multiplier, INTENSIFIERS[prev]);
      }
    }

    if (negated) {
      // Negating a positive word ("not happy", "not working") flips polarity strongly negative;
      // negating a negative word ("no problem", "not bad") softens it slightly positive.
      valence = valence > 0 ? -valence * 0.9 : Math.abs(valence) * 0.45;
    }

    totalScore += valence * multiplier;
    hits++;
    if (matchedTerms.length < 6 && !matchedTerms.includes(word)) {
      matchedTerms.push(word);
    }
  }

  // Neutralize polite closings ("Thank you", "Thanks") when there are strong negative complaint signals
  if (/\b(disappointed|refund|damaged|crash|deducted|unacceptable|frustrated|broken|down|failed)\b/i.test(cleaned)) {
    const politeHits = (cleaned.match(/\b(thank you|thanks)\b/gi) || []).length;
    if (politeHits > 0 && totalScore > -1.5) {
      totalScore -= politeHits * 0.85;
    }
  }

  // Normalize to [-1, 1] via smooth tanh curve
  const normalized = hits === 0 ? 0 : Math.tanh(totalScore / 3.2);
  const rounded = Number(normalized.toFixed(3));

  let sentiment: SentimentLabel = 'Neutral';
  if (rounded >= 0.24) {
    sentiment = 'Positive';
  } else if (rounded <= -0.2) {
    sentiment = 'Negative';
  }

  return {
    sentiment,
    score: rounded,
    matchedTerms,
  };
}
