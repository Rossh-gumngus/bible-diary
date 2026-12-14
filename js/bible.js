import { DATA } from './data.js';

export const V = DATA.V;               // verse counts: V[book][chapter-1]
export const TOTAL = DATA.TOTAL;       // 31102
export const PLANS = DATA.PLANS;       // { p60: [[s,e],...], p90: [...] }
// pericope boundaries (Azeri Study Bible section starts), per book: [[s, e], ...]
export const PERICOPES = (DATA.PERI || []).map((starts, b) => starts.map((s, i) => [s, i + 1 < starts.length ? starts[i + 1] - 1 : BOOK_END(b)]));
function BOOK_END(b) { let n = 0; for (let k = 0; k <= b; k++) for (const c of DATA.V[k]) n += c; return n - 1; }
export const OT_BOOKS = 39;

// start index of each chapter
const CH_START = [];
const BOOK_START = [];
{
  let n = 0;
  for (let b = 0; b < V.length; b++) {
    BOOK_START.push(n);
    const cs = [];
    for (const c of V[b]) { cs.push(n); n += c; }
    CH_START.push(cs);
  }
  BOOK_START.push(n);
}
export const OT_END = BOOK_START[OT_BOOKS] - 1;

export function idx(b, c, v) { return CH_START[b][c - 1] + v - 1; }
export function bookRange(b) { return [BOOK_START[b], BOOK_START[b + 1] - 1]; }
export function chapterCount(b) { return V[b].length; }
export function verseCount(b, c) { return V[b][c - 1]; }

export function loc(i) {
  let lo = 0, hi = V.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (BOOK_START[m] <= i) lo = m; else hi = m - 1; }
  const b = lo, cs = CH_START[b];
  let l2 = 0, h2 = cs.length - 1;
  while (l2 < h2) { const m = (l2 + h2 + 1) >> 1; if (cs[m] <= i) l2 = m; else h2 = m - 1; }
  return { b, c: l2 + 1, v: i - cs[l2] + 1 };
}

export function bookName(b, lang) { return (lang === 'az' ? DATA.AZ : DATA.RU)[b]; }

// --- Russian (Synodal) numbering for Psalms ---------------------------------
// Data is stored in the Hebrew/English numbering used by the Azerbaijani Bible.
function psalmToSynodal(c, v) {
  if (c <= 8 || c >= 148) return [c, v];
  if (c === 9) return [9, v];
  if (c === 10) return [9, v + 21];
  if (c <= 113) return [c - 1, v];
  if (c === 114) return [113, v];
  if (c === 115) return [113, v + 8];
  if (c === 116) return v <= 9 ? [114, v] : [115, v - 9];
  if (c <= 146) return [c - 1, v];
  if (c === 147) return v <= 11 ? [146, v] : [147, v - 11];
  return [c, v];
}

function displayCV(b, c, v, lang) {
  if (lang === 'ru' && b === 18) return psalmToSynodal(c, v);
  return [c, v];
}

// Human readable reference for a global range [s, e]
export function refText(s, e, lang) {
  const a = loc(s), z = loc(e);
  const [ac, av] = displayCV(a.b, a.c, a.v, lang);
  const [zc, zv] = displayCV(z.b, z.c, z.v, lang);
  const aWholeCh = a.v === 1;
  const zWholeCh = z.v === V[z.b][z.c - 1];
  const name = bookName(a.b, lang);
  if (a.b !== z.b) {
    const left = aWholeCh ? `${name} ${ac}` : `${name} ${ac}:${av}`;
    const right = zWholeCh ? `${bookName(z.b, lang)} ${zc}` : `${bookName(z.b, lang)} ${zc}:${zv}`;
    return `${left} — ${right}`;
  }
  if (aWholeCh && zWholeCh) {
    if (a.c === 1 && z.c === V[a.b].length && V[a.b].length > 1) return name;
    return ac === zc ? `${name} ${ac}` : `${name} ${ac}–${zc}`;
  }
  if (a.c === z.c) return av === zv ? `${name} ${ac}:${av}` : `${name} ${ac}:${av}–${zv}`;
  return `${name} ${ac}:${av}–${zc}:${zv}`;
}

// Merge a list of [s,e] ranges into sorted, non-overlapping ranges
export function mergeRanges(list) {
  const r = list.filter(x => x && x[0] <= x[1]).map(x => [x[0], x[1]]).sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const x of r) {
    const last = out[out.length - 1];
    if (last && x[0] <= last[1] + 1) last[1] = Math.max(last[1], x[1]);
    else out.push(x);
  }
  return out;
}

export function rangeLen(list) { return list.reduce((n, x) => n + x[1] - x[0] + 1, 0); }
