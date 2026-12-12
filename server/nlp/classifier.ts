import type { EmailCategory } from '../../shared/types.ts';
import {
  buildTfIdfVector,
  cleanText,
  computeIdf,
  cosineSimilarity,
  tokenize,
  type SparseVector,
} from './textUtils.ts';

export interface ClassificationResult {
  category: EmailCategory;
  confidence: number;
  reasoningTags: string[];
  detectedKeywords: string[];
  needsManualReview: boolean;
  scores: Record<EmailCategory, number>;
}

const CATEGORIES: EmailCategory[] = [
  'BUG REPORT',
  'REFUND REQUEST',
  'GENERAL INQUIRY',
  'SPAM',
];

/**
 * Training corpus for the local TF-IDF Prototype & Naive-Bayes hybrid classifier.
 * Designed around general customer support intent patterns (not hardcoded to demo records).
 */
const TRAINING_CORPUS: Record<EmailCategory, string[]> = {
  'BUG REPORT': [
    'application crashes whenever i log in error 500 internal server failure',
    'website is completely down cannot load dashboard blank white screen',
    'checkout button freezes and fails to respond on mobile app android ios',
    'bug in invoice export pdf file corrupted throws unhandled exception',
    'two factor authentication otp code never arrives login loop broken',
    'database sync error data disappeared after latest software update',
    'payment gateway throws timeout error 504 during transaction submit',
    'search filter not working returns wrong items ui glitch overlapping text',
    'api webhook returning 403 unauthorized error even with valid token',
    'page stuck on loading spinner cannot upload attachment file fails',
    'dark mode breaks contrast text unreadable layout broken on safari',
    'password reset link expired immediately gives 404 page not found',
    'mobile app force closes when opening notifications memory leak crash',
    'server outage users unable to sign in production downtime incident',
  ],
  'REFUND REQUEST': [
    'my money was deducted from bank account but my order was cancelled please refund',
    'charged twice for the same subscription duplicate billing reverse extra charge',
    'received damaged laptop cracked screen want full refund or replacement',
    'item arrived defective broken does not turn on request money back return',
    'cancelled my order yesterday still waiting for refund to credit card',
    'wrong product delivered in package need return label and reimbursement',
    'unauthorized renewal charge on my card cancel subscription and issue refund',
    'order never arrived lost in transit want complete refund immediately',
    'billed after cancelling free trial please credit back the deducted amount',
    'partial order missing items from shipment requesting refund for missing goods',
    'refund status pending for ten days money still not credited to wallet',
    'product quality does not match description initiate return and money refund',
    'double deduction during upi payment order failed amount debited',
    'charged wrong invoice amount overcharged need billing adjustment refund',
  ],
  'GENERAL INQUIRY': [
    'what are your working hours and customer support office timings',
    'could you please provide your office address and contact phone number',
    'do you offer student discounts or enterprise volume pricing plans',
    'how can i upgrade my subscription plan from basic to professional',
    'where can i download my gst tax invoice for last month order',
    'do you ship internationally to europe and what are delivery timelines',
    'how do i update my billing email address and shipping location',
    'can you explain the warranty policy and return window for electronics',
    'is this product compatible with macos and linux operating systems',
    'thank you for the great support i love your service very helpful team',
    'how long does standard delivery take for orders placed on weekends',
    'can i schedule a product walkthrough demo for our operations team',
    'requesting documentation for bulk csv import format and field requirements',
    'just checking my delivery timeline and tracking details for shipment',
  ],
  SPAM: [
    'congratulations you won a free prize claim your iphone lottery reward click here',
    'winner selected claim 1000000 cash bonus limited time offer act now',
    'make money fast working from home crypto trading guaranteed returns invest now',
    'buy cheap followers seo backlinks boost website traffic 10x discount promo',
    'exclusive casino jackpot free spins no deposit required register link now',
    'hot singles in your area click link below unsubscribe opt out promo',
    'miracle weight loss pills 90 percent off limited stock order today free gift',
    'your inheritance funds waiting wire transfer processing fee bitcoin wallet',
    'earn 5000 per week passive income secret formula click here immediately',
    'flash sale luxury watches replica 95 off coupon code win free voucher',
  ],
};

interface WeightedRule {
  pattern: RegExp;
  weight: number;
  tag: string;
  keyword: string;
}

const CATEGORY_RULES: Record<EmailCategory, WeightedRule[]> = {
  'BUG REPORT': [
    { pattern: /\b(crash|crashes|crashed|crashing|force close)\b/i, weight: 3.4, tag: 'Application Crash Signal', keyword: 'crash' },
    { pattern: /\b(bug|glitch|defect in app|software issue|broken feature|console error|js error)\b/i, weight: 3.2, tag: 'Software Defect Indicator', keyword: 'bug' },
    { pattern: /\b(error\s*\d{3}|500|502|503|504|404|exception|stack trace|null pointer|bad gateway)\b/i, weight: 3.4, tag: 'HTTP / Runtime Error Pattern', keyword: 'error' },
    { pattern: /\b(website is down|site is down|server down|outage|downtime|service unavailable)\b/i, weight: 4.0, tag: 'Service Outage Detection', keyword: 'outage' },
    { pattern: /\b(cannot log\s*in|can'?t log\s*in|login loop|unable to sign in|stuck on loading|freezes|freezing|hangs|unresponsive|blank screen|white screen|black screen|does nothing)\b/i, weight: 3.2, tag: 'UI / Auth Failure Signal', keyword: 'login/freeze' },
    { pattern: /\b(not working|fails to load|stopped working|broken link|data loss|corrupted|timeout|sync fail|throws (a|an) )\b/i, weight: 2.5, tag: 'Functional Failure Cue', keyword: 'not working' },
    { pattern: /\b(api|webhook|database|dashboard|mobile app|ios|android|iphone|browser|safari|chrome|button|portal)\b/i, weight: 1.0, tag: 'Technical Surface Context', keyword: 'app/system' },
  ],
  'REFUND REQUEST': [
    { pattern: /\b(refund|reimburse|reimbursement|money back|chargeback)\b/i, weight: 4.0, tag: 'Explicit Refund Intent', keyword: 'refund' },
    { pattern: /\b(deducted|debited|charged twice|double charge|double deduction|duplicate billing|duplicate charge|overcharged|billed twice|billed after|charged \$?\d+.*cancel|took \$?\d+.*cancel)\b/i, weight: 3.8, tag: 'Billing / Payment Deduction Signal', keyword: 'payment deducted' },
    { pattern: /\b(order (was )?cancelled|order failed|unauthorized charge|reverse (the )?charge|credit back|send it back)\b/i, weight: 3.2, tag: 'Cancellation / Reversal Context', keyword: 'cancelled order' },
    { pattern: /\b(damaged|broken item|cracked|defective|wrong item|wrong product|replacement|return (my )?order|never arrived|lost in transit)\b/i, weight: 3.0, tag: 'Damaged / Return Request Cue', keyword: 'damaged/return' },
    { pattern: /\b(payment|invoice|credit card|visa card|bank account|upi|transaction|wallet)\b/i, weight: 1.1, tag: 'Financial Transaction Context', keyword: 'payment' },
  ],
  'GENERAL INQUIRY': [
    { pattern: /\b(working hours|office timings|business hours|open hours|office address|contact number|phone number)\b/i, weight: 3.6, tag: 'Operating Info Inquiry', keyword: 'hours/address' },
    { pattern: /\b(how do i|how can i|could you (please )?tell|can you (explain|guide)|where can i|what are your|do you (offer|provide)|is it possible)\b/i, weight: 2.5, tag: 'Informational Question Structure', keyword: 'inquiry' },
    { pattern: /\b(pricing|plans|enterprise|discount|warranty|policy|shipping|delivery time|international|demo|documentation|upgrade|feature question)\b/i, weight: 2.2, tag: 'Product / Policy Question', keyword: 'policy/pricing' },
    { pattern: /\b(love your service|great support|thank you( so much)?|super helpful|very helpful|great job|wonderful experience|appreciate your help|resolved everything)\b/i, weight: 2.8, tag: 'Customer Feedback / Appreciation', keyword: 'feedback' },
    { pattern: /\b(delivery is delayed|tracking|shipment status|where is my package|eta)\b/i, weight: 2.0, tag: 'Order Status / Delivery Inquiry', keyword: 'delivery' },
    { pattern: /\b(previous complaint|following up|follow[\s-]?up|still waiting|urgent help|resolve my previous|any update|status update)\b/i, weight: 2.2, tag: 'Customer Support Follow-Up Cue', keyword: 'follow-up' },
  ],
  SPAM: [
    { pattern: /\b(congratulations|you('ve| have)? won|free prize|lottery|jackpot|claim your reward|winner selected)\b/i, weight: 4.5, tag: 'Prize / Lottery Bait Pattern', keyword: 'free prize' },
    { pattern: /\b(click here|act now|limited time offer|100% free|guaranteed returns|no risk|buy now|order today)\b/i, weight: 3.2, tag: 'Promotional Call-to-Action Bait', keyword: 'click here' },
    { pattern: /\b(crypto|bitcoin|forex|passive income|make money fast|work from home|earn \$?\d+|casino|free spins|weight loss|backlinks|cheap followers|seo boost)\b/i, weight: 4.0, tag: 'Unsolicited Commercial / Scam Keywords', keyword: 'promo/scam' },
    { pattern: /\b(unsubscribe|opt[\s-]?out|promo code|9[05]%\s*off|free voucher|wire transfer|inheritance)\b/i, weight: 2.5, tag: 'Bulk Marketing / Phishing Indicator', keyword: 'promotional' },
  ],
};

// Precompute TF-IDF category centroids and Naive Bayes log-priors at module initialization
interface TrainedModel {
  idf: Map<string, number>;
  centroids: Record<EmailCategory, SparseVector>;
  tokenCountsByCat: Record<EmailCategory, Map<string, number>>;
  totalTokensByCat: Record<EmailCategory, number>;
  vocabSize: number;
}

let cachedModel: TrainedModel | null = null;

function getTrainedModel(): TrainedModel {
  if (cachedModel) return cachedModel;

  const allDocs: string[][] = [];
  const docsByCat: Record<EmailCategory, string[][]> = {
    'BUG REPORT': [],
    'REFUND REQUEST': [],
    'GENERAL INQUIRY': [],
    SPAM: [],
  };

  for (const cat of CATEGORIES) {
    for (const sample of TRAINING_CORPUS[cat]) {
      const tokens = tokenize(sample, true);
      docsByCat[cat].push(tokens);
      allDocs.push(tokens);
    }
  }

  const idf = computeIdf(allDocs);
  const centroids = {} as Record<EmailCategory, SparseVector>;
  const tokenCountsByCat = {} as Record<EmailCategory, Map<string, number>>;
  const totalTokensByCat = {} as Record<EmailCategory, number>;
  const vocab = new Set<string>();

  for (const cat of CATEGORIES) {
    const centroid: SparseVector = new Map();
    const counts = new Map<string, number>();
    let total = 0;

    for (const tokens of docsByCat[cat]) {
      const vec = buildTfIdfVector(tokens, idf);
      for (const [term, val] of vec.entries()) {
        centroid.set(term, (centroid.get(term) || 0) + val);
      }
      for (const t of tokens) {
        counts.set(t, (counts.get(t) || 0) + 1);
        vocab.add(t);
        total++;
      }
    }

    const n = docsByCat[cat].length || 1;
    for (const [term, val] of centroid.entries()) {
      centroid.set(term, val / n);
    }

    centroids[cat] = centroid;
    tokenCountsByCat[cat] = counts;
    totalTokensByCat[cat] = total;
  }

  cachedModel = {
    idf,
    centroids,
    tokenCountsByCat,
    totalTokensByCat,
    vocabSize: Math.max(vocab.size, 1),
  };
  return cachedModel;
}

export function classifyEmail(
  subject: string,
  body: string,
  lowConfidenceThreshold = 58
): ClassificationResult {
  const model = getTrainedModel();
  const combinedRaw = cleanText(`${subject} ${subject} ${body}`);
  const tokens = tokenize(combinedRaw, true);
  const inputVec = buildTfIdfVector(tokens, model.idf);

  const rawScores: Record<EmailCategory, number> = {
    'BUG REPORT': 0,
    'REFUND REQUEST': 0,
    'GENERAL INQUIRY': 0,
    SPAM: 0,
  };

  const tagsByCat: Record<EmailCategory, Set<string>> = {
    'BUG REPORT': new Set(),
    'REFUND REQUEST': new Set(),
    'GENERAL INQUIRY': new Set(),
    SPAM: new Set(),
  };

  const keywordsByCat: Record<EmailCategory, Set<string>> = {
    'BUG REPORT': new Set(),
    'REFUND REQUEST': new Set(),
    'GENERAL INQUIRY': new Set(),
    SPAM: new Set(),
  };

  // 1. TF-IDF Cosine Similarity against each class centroid
  const tfidfSims: Record<EmailCategory, number> = {
    'BUG REPORT': 0,
    'REFUND REQUEST': 0,
    'GENERAL INQUIRY': 0,
    SPAM: 0,
  };
  for (const cat of CATEGORIES) {
    const sim = cosineSimilarity(inputVec, model.centroids[cat]);
    tfidfSims[cat] = sim;
    rawScores[cat] += sim * 10.5;
    if (sim >= 0.14) {
      tagsByCat[cat].add(`TF-IDF Semantic Match (${Math.round(sim * 100)}%)`);
    }
  }

  // 2. Multinomial Naive Bayes Laplace-smoothed log-likelihood contribution
  const nbLogScores: Record<EmailCategory, number> = {
    'BUG REPORT': 0,
    'REFUND REQUEST': 0,
    'GENERAL INQUIRY': 0,
    SPAM: 0,
  };
  if (tokens.length > 0) {
    for (const cat of CATEGORIES) {
      let logProb = 0;
      const denom = model.totalTokensByCat[cat] + model.vocabSize;
      for (const token of tokens) {
        const count = model.tokenCountsByCat[cat].get(token) || 0;
        logProb += Math.log((count + 1) / denom);
      }
      nbLogScores[cat] = logProb / tokens.length;
    }
    const maxLog = Math.max(...Object.values(nbLogScores));
    let expSum = 0;
    const nbProbs = {} as Record<EmailCategory, number>;
    for (const cat of CATEGORIES) {
      nbProbs[cat] = Math.exp((nbLogScores[cat] - maxLog) * 4);
      expSum += nbProbs[cat];
    }
    for (const cat of CATEGORIES) {
      const prob = expSum > 0 ? nbProbs[cat] / expSum : 0.25;
      rawScores[cat] += prob * 2.8;
    }
  }

  // 3. Domain-weighted contextual rules & keyword signals
  const fullText = `${subject} ${body}`;
  for (const cat of CATEGORIES) {
    for (const rule of CATEGORY_RULES[cat]) {
      const match = fullText.match(rule.pattern);
      if (match) {
        rawScores[cat] += rule.weight;
        tagsByCat[cat].add(rule.tag);
        keywordsByCat[cat].add(match[0].toLowerCase().trim());
      }
    }
  }

  // Context disambiguation: "payment deducted" + "order cancelled/failed" strongly indicates REFUND REQUEST over BUG REPORT
  if (
    /\b(deducted|debited|charged)\b/i.test(fullText) &&
    /\b(cancelled|canceled|failed|refund|twice|return|back)\b/i.test(fullText)
  ) {
    rawScores['REFUND REQUEST'] += 2.5;
    tagsByCat['REFUND REQUEST'].add('Payment Deduction + Failed/Cancelled Order Cue');
  }

  // Spam structural cues: excessive exclamation marks or ALL CAPS promo words
  const exclamations = (fullText.match(/!/g) || []).length;
  if (exclamations >= 3 && /\b(free|win|won|click|offer|prize|cash|bonus)\b/i.test(fullText)) {
    rawScores['SPAM'] += 2.2;
    tagsByCat['SPAM'].add('Promotional Punctuation Density');
  }

  // Question mark gentle cue for General Inquiry when no bug/refund/spam rules fired strongly
  const ruleSignalMax = Math.max(
    keywordsByCat['BUG REPORT'].size,
    keywordsByCat['REFUND REQUEST'].size,
    keywordsByCat['SPAM'].size
  );
  if (fullText.includes('?') && ruleSignalMax === 0) {
    rawScores['GENERAL INQUIRY'] += 1.4;
    tagsByCat['GENERAL INQUIRY'].add('Question Syntax Detected');
  }

  // Guard: never classify a message as SPAM unless at least one promotional/scam rule fired
  if (keywordsByCat.SPAM.size === 0) {
    rawScores.SPAM = Math.min(rawScores.SPAM, 0.5);
  }

  // Rank categories
  const ranked = CATEGORIES.map((cat) => ({ cat, score: rawScores[cat] })).sort(
    (a, b) => b.score - a.score
  );

  const top = ranked[0];
  const second = ranked[1];

  // Calibrated confidence calculation based on softmax margin + absolute signal evidence
  const temp = 2.2;
  const maxS = top.score;
  const exps = ranked.map((r) => Math.exp((r.score - maxS) / temp));
  const sumExp = exps.reduce((acc, v) => acc + v, 0);
  const softmaxTop = sumExp > 0 ? exps[0] / sumExp : 0.25;

  const evidenceStrength = Math.min(1, top.score / 5.5);
  const marginBonus = Math.min(0.18, Math.max(0, (top.score - second.score) / 14));
  let confidence = Math.round((softmaxTop * 0.72 + evidenceStrength * 0.28 + marginBonus) * 100);

  // If virtually no signals matched (very vague message like "Please help me urgently"), cap confidence so manual review triggers
  const totalKeywordsMatched =
    keywordsByCat[top.cat].size + (tfidfSims[top.cat] >= 0.1 ? 1 : 0);
  if (totalKeywordsMatched === 0 && top.score < 2.2) {
    confidence = Math.min(confidence, 46);
    tagsByCat[top.cat].add('Low Signal Density — Manual Review Recommended');
  }

  confidence = Math.max(22, Math.min(98, confidence));
  const needsManualReview = confidence < lowConfidenceThreshold;

  const reasoningTags = Array.from(tagsByCat[top.cat]);
  if (reasoningTags.length === 0) {
    reasoningTags.push('Baseline Lexical Distribution Match');
  }
  if (needsManualReview && !reasoningTags.some((t) => t.includes('Manual Review'))) {
    reasoningTags.push('Manual Review Recommended (Low Confidence)');
  }

  const normalizedScores: Record<EmailCategory, number> = {
    'BUG REPORT': Number(rawScores['BUG REPORT'].toFixed(2)),
    'REFUND REQUEST': Number(rawScores['REFUND REQUEST'].toFixed(2)),
    'GENERAL INQUIRY': Number(rawScores['GENERAL INQUIRY'].toFixed(2)),
    SPAM: Number(rawScores['SPAM'].toFixed(2)),
  };

  return {
    category: top.cat,
    confidence,
    reasoningTags: reasoningTags.slice(0, 5),
    detectedKeywords: Array.from(keywordsByCat[top.cat]).slice(0, 8),
    needsManualReview,
    scores: normalizedScores,
  };
}
