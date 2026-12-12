/**
 * Core text preprocessing, tokenization, stemming, TF-IDF weighting,
 * and Cosine Similarity engine for local NLP processing.
 */

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when', 'at', 'by',
  'for', 'with', 'about', 'against', 'between', 'into', 'through', 'during', 'before',
  'after', 'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out', 'on', 'off',
  'over', 'under', 'again', 'further', 'once', 'here', 'there', 'where', 'why', 'how',
  'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such', 'no',
  'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very', 's', 't', 'can',
  'will', 'just', 'should', 'now', 'is', 'am', 'are', 'was', 'were', 'be', 'been',
  'being', 'have', 'has', 'had', 'having', 'do', 'does', 'did', 'doing', 'i', 'me',
  'my', 'myself', 'we', 'our', 'ours', 'you', 'your', 'yours', 'he', 'him', 'his',
  'she', 'her', 'it', 'its', 'they', 'them', 'their', 'this', 'that', 'these', 'those',
  'hi', 'hello', 'hey', 'dear', 'team', 'support', 'regards', 'thanks', 'thank',
  'please', 'kindly', 'sincerely', 'best', 'sir', 'madam', 'would', 'could', 'also',
  'still', 'get', 'got', 'one', 'two', 'us', 'as', 'of', 're', 'fwd', 'fw',
]);

export function cleanText(input: string): string {
  return input
    .replace(/<[^>]*>/g, ' ')
    .replace(/https?:\/\/\S+/gi, ' url_link ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSubject(subject: string): string {
  return subject
    .replace(/^(re|fwd|fw)\s*:\s*/gi, '')
    .replace(/^(re|fwd|fw)\s*:\s*/gi, '')
    .trim()
    .toLowerCase();
}

/**
 * Lightweight suffix stemmer to group morphological variants
 * (e.g., "crashing"/"crashed"/"crashes" -> "crash", "deducted"/"deducting" -> "deduct").
 */
export function simpleStem(word: string): string {
  let w = word.toLowerCase();
  if (w.length <= 3) return w;

  if (w.endsWith('ies') && w.length > 4) {
    w = w.slice(0, -3) + 'y';
  } else if (w.endsWith('ing') && w.length > 5) {
    w = w.slice(0, -3);
    if (w.endsWith('at') || w.endsWith('bl') || w.endsWith('iz')) {
      w += 'e';
    } else if (w.length > 3 && w[w.length - 1] === w[w.length - 2]) {
      w = w.slice(0, -1);
    }
  } else if (w.endsWith('ed') && w.length > 4) {
    w = w.slice(0, -2);
    if (w.length > 3 && w[w.length - 1] === w[w.length - 2]) {
      w = w.slice(0, -1);
    }
  } else if (w.endsWith('es') && w.length > 4 && /(sh|ch|x|z|s)es$/.test(w)) {
    w = w.slice(0, -2);
  } else if (w.endsWith('s') && !w.endsWith('ss') && w.length > 4) {
    w = w.slice(0, -1);
  } else if (w.endsWith('ly') && w.length > 5) {
    w = w.slice(0, -2);
  } else if (w.endsWith('ment') && w.length > 6) {
    w = w.slice(0, -4);
  } else if (w.endsWith('tion') && w.length > 6) {
    w = w.slice(0, -4);
  }
  return w;
}

export function tokenize(text: string, includeBigrams = true): string[] {
  const cleaned = cleanText(text).toLowerCase();
  const rawTokens = cleaned.match(/[a-z0-9_]+/g) || [];
  const filtered: string[] = [];

  for (const token of rawTokens) {
    if (token.length < 2) continue;
    if (STOP_WORDS.has(token)) continue;
    filtered.push(simpleStem(token));
  }

  if (!includeBigrams || filtered.length < 2) {
    return filtered;
  }

  const combined = [...filtered];
  for (let i = 0; i < filtered.length - 1; i++) {
    combined.push(`${filtered[i]}_${filtered[i + 1]}`);
  }
  return combined;
}

export function extractUnigramKeywords(text: string, limit = 8): string[] {
  const cleaned = cleanText(text).toLowerCase();
  const rawTokens = cleaned.match(/[a-z][a-z0-9-]{2,}/g) || [];
  const freq = new Map<string, number>();

  for (const token of rawTokens) {
    if (STOP_WORDS.has(token) || token === 'url_link') continue;
    freq.set(token, (freq.get(token) || 0) + 1);
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

export type SparseVector = Map<string, number>;

export function buildTermFrequency(tokens: string[]): SparseVector {
  const tf: SparseVector = new Map();
  if (tokens.length === 0) return tf;
  for (const t of tokens) {
    tf.set(t, (tf.get(t) || 0) + 1);
  }
  // Sublinear TF scaling: 1 + log(count)
  for (const [term, count] of tf.entries()) {
    tf.set(term, 1 + Math.log(count));
  }
  return tf;
}

export function computeIdf(corpusTokenLists: string[][]): Map<string, number> {
  const docCount = Math.max(corpusTokenLists.length, 1);
  const df = new Map<string, number>();

  for (const tokens of corpusTokenLists) {
    const unique = new Set(tokens);
    for (const term of unique) {
      df.set(term, (df.get(term) || 0) + 1);
    }
  }

  const idf = new Map<string, number>();
  for (const [term, freq] of df.entries()) {
    idf.set(term, Math.log((docCount + 1) / (freq + 1)) + 1);
  }
  return idf;
}

export function buildTfIdfVector(
  tokens: string[],
  idfMap: Map<string, number>,
  defaultIdf = 1.5
): SparseVector {
  const tf = buildTermFrequency(tokens);
  const vec: SparseVector = new Map();
  for (const [term, weight] of tf.entries()) {
    const idf = idfMap.get(term) ?? defaultIdf;
    vec.set(term, weight * idf);
  }
  return vec;
}

export function cosineSimilarity(vecA: SparseVector, vecB: SparseVector): number {
  if (vecA.size === 0 || vecB.size === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, valA] of vecA.entries()) {
    normA += valA * valA;
    const valB = vecB.get(term);
    if (valB !== undefined) {
      dot += valA * valB;
    }
  }

  for (const valB of vecB.values()) {
    normB += valB * valB;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

export function computeTextPairSimilarity(
  textA: string,
  textB: string,
  backgroundCorpus: string[] = []
): number {
  const tokensA = tokenize(textA, true);
  const tokensB = tokenize(textB, true);
  if (tokensA.length === 0 || tokensB.length === 0) return 0;

  const corpusTokens = [
    tokensA,
    tokensB,
    ...backgroundCorpus.map((doc) => tokenize(doc, true)),
  ];
  const idf = computeIdf(corpusTokens);
  const vecA = buildTfIdfVector(tokensA, idf);
  const vecB = buildTfIdfVector(tokensB, idf);
  return Number(cosineSimilarity(vecA, vecB).toFixed(4));
}

export function jaccardSimilarity(setA: Set<string>, setB: Set<string>): number {
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
