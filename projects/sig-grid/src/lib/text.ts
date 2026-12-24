const SPECIAL: Record<string, string> = { ß: 'ss', ø: 'o', æ: 'ae', œ: 'oe', ł: 'l', đ: 'd', ı: 'i' };

/** Lower case without accents: "Café" becomes "cafe". Arabic vowel marks are dropped too. */
export function normalize(text: string): string {
  // By far most text has no accents, and this is much faster.
  if (/^[\x00-\x7f]*$/.test(text)) return text.toLowerCase();
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f]/g, '')
    .replace(/[ßøæœłđı]/g, (c) => SPECIAL[c]);
}

const WORDS = /[\p{L}\p{N}\p{M}]+/gu;
export const wordsOf = (text: string): string[] => text.match(WORDS) ?? [];

/** Smallest number of typos between `term` and a prefix of `word`; stops above `max`. */
function prefixDistance(term: string, word: string, max: number): number {
  const m = term.length;
  const n = Math.min(word.length, m + max);
  if (n < m - max) return max + 1;
  let older: number[] = [];
  let previous = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const current = [i];
    let best = i;
    for (let j = 1; j <= n; j++) {
      const cost = term[i - 1] === word[j - 1] ? 0 : 1;
      let d = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
      // Two swapped letters count as one typo.
      if (i > 1 && j > 1 && term[i - 1] === word[j - 2] && term[i - 2] === word[j - 1]) {
        d = Math.min(d, older[j - 2] + 1);
      }
      current.push(d);
      if (d < best) best = d;
    }
    if (best > max) return max + 1;
    older = previous;
    previous = current;
  }
  return Math.min(...previous);
}

const DIGIT = /\p{N}/u;

/** Score 0..1 for a search term against a word, both normalised. */
export function matchWord(term: string, word: string): number {
  if (word === term) return 1;
  if (word.startsWith(term)) return 0.9;
  if (word.includes(term)) return 0.75;
  // Numbers (IBAN, invoice number) must be exact: one digit off is a different record.
  const max = term.length < 8 ? 1 : 2;
  if (term.length < 4 || word.length < term.length - max || DIGIT.test(word) || DIGIT.test(term)) return 0;
  const distance = prefixDistance(term, word, max);
  return distance > max ? 0 : 0.6 - 0.15 * distance;
}

/**
 * Searchable text of a cell. Rows with the same value share the same object, which also holds the verdict on
 * the current search. That way "Amsterdam" is judged once, even if it occurs 10,000 times.
 */
export interface SearchCell {
  text: string;
  words: string[];
  /** A number or date: a search word without digits does not need to look there. */
  numeric: boolean;
  query?: object;
  phrase: number;
  scores: number[];
}

export function searchCell(text: string): SearchCell {
  const plain = normalize(text);
  return { text: plain, words: wordsOf(plain), numeric: !/\p{L}/u.test(plain), phrase: 0, scores: [] };
}

/** Search function for a query. Every word must occur, in any column. 0 is no match. */
export function createMatcher(query: string, fuzzy: boolean): (cells: readonly SearchCell[]) => number {
  const phrase = normalize(query.trim());
  const terms = fuzzy ? wordsOf(phrase) : [];
  const token = {};

  // The same words often recur in different texts as well.
  const known = terms.map(() => new Map<string, number>());
  const numericTerm = terms.map((term) => DIGIT.test(term));
  const best = (cell: SearchCell, t: number) => {
    let highest = 0;
    if (cell.numeric && !numericTerm[t]) return 0;
    for (const word of cell.words) {
      let score = known[t].get(word);
      if (score === undefined) known[t].set(word, (score = matchWord(terms[t], word)));
      if (score > highest) highest = score;
    }
    return highest;
  };
  const judge = (cell: SearchCell) => {
    cell.query = token;
    cell.phrase = cell.text === phrase ? 3 : cell.text.includes(phrase) ? 2 : 0;
    cell.scores = cell.phrase ? [] : terms.map((_, t) => best(cell, t));
  };

  return (cells) => {
    let best = 0;
    for (const cell of cells) {
      if (cell.query !== token) judge(cell);
      if (cell.phrase > best) best = cell.phrase;
    }
    if (best || !terms.length) return best;
    let total = 0;
    for (let t = 0; t < terms.length; t++) {
      let score = 0;
      for (const cell of cells) if (cell.scores[t] > score) score = cell.scores[t];
      if (!score) return 0;
      total += score;
    }
    return total / terms.length;
  };
}

export interface Segment {
  text: string;
  hit: boolean;
}

/** Splits text into parts with and without a match, for highlighting in the cell. */
export function highlight(text: string, query: string, fuzzy: boolean): Segment[] {
  const phrase = normalize(query.trim());
  if (!phrase || !text) return [{ text, hit: false }];
  const plain = normalize(text);
  // The positions are only right if normalising keeps the length the same.
  const at = plain.length === text.length ? plain.indexOf(phrase) : -1;
  const ranges: [number, number][] = [];
  if (at >= 0) ranges.push([at, at + phrase.length]);
  else if (fuzzy) {
    const terms = wordsOf(phrase);
    for (const match of text.matchAll(WORDS)) {
      const word = normalize(match[0]);
      const term = terms.find((t) => matchWord(t, word) > 0);
      if (!term) continue;
      const inside = word.length === match[0].length ? word.indexOf(term) : -1;
      const start = match.index + Math.max(inside, 0);
      ranges.push([start, inside >= 0 ? start + term.length : match.index + match[0].length]);
    }
  }
  const segments: Segment[] = [];
  let position = 0;
  for (const [start, end] of ranges) {
    if (start > position) segments.push({ text: text.slice(position, start), hit: false });
    segments.push({ text: text.slice(start, end), hit: true });
    position = end;
  }
  if (position < text.length) segments.push({ text: text.slice(position), hit: false });
  return segments;
}
