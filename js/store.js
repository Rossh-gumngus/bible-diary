import { TOTAL, PLANS, mergeRanges, rangeLen, OT_END, V, bookRange } from './bible.js';

const KEY = 'bd.data.v1';
const COLLECTIONS = ['studies', 'prayers'];
const TKEY = 'bd.timer.v1';

export function dayKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function todayKey() { return dayKey(Date.now()); }
function addDays(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n).getTime());
}
function daysBetween(a, b) { // inclusive count from a to b
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5) + 1;
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

function blank() {
  return { v: 1, settings: { lang: 'ru', goals: [], plan: null, updatedAt: 0 }, sessions: {}, studies: {}, prayers: {} };
}

export const store = {
  data: blank(),
  timer: { state: 'idle', accum: 0, resumedAt: 0, startedAt: 0 },
  listeners: new Set(),

  load() {
    try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) this.data = d; } catch {}
    for (const c of COLLECTIONS) if (!this.data[c]) this.data[c] = {};
    try { const t = JSON.parse(localStorage.getItem(TKEY)); if (t) this.timer = t; } catch {}
  },
  save(changed = true) {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch {}
    if (changed) this.listeners.forEach(f => f());
  },
  saveTimer() { try { localStorage.setItem(TKEY, JSON.stringify(this.timer)); } catch {} },
  onChange(f) { this.listeners.add(f); },

  setSettings(patch) {
    Object.assign(this.data.settings, patch, { updatedAt: Date.now() });
    this.save();
  },
  setGoal(min) {
    const today = todayKey();
    const goals = this.data.settings.goals.filter(g => g.from < today);
    goals.push({ from: today, min });
    this.setSettings({ goals });
  },
  setPlan(id) {
    this.setSettings({ plan: id ? { id, startedAt: Date.now() } : null });
  },
  putSession(s) {
    s.updatedAt = Date.now();
    this.data.sessions[s.id] = s;
    this.save();
  },
  deleteSession(id) {
    const s = this.data.sessions[id];
    if (!s) return;
    this.data.sessions[id] = { id, deleted: true, updatedAt: Date.now() };
    this.save();
  },
  // generic collections (studies, prayers): quiet=true saves without re-rendering
  put(coll, obj, quiet = false) {
    obj.updatedAt = Date.now();
    this.data[coll][obj.id] = obj;
    if (quiet) { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch {} this.quietListeners.forEach(f => f()); }
    else this.save();
  },
  remove(coll, id) { this.data[coll][id] = { id, deleted: true, updatedAt: Date.now() }; this.save(); },
  list(coll) { return Object.values(this.data[coll] || {}).filter(x => !x.deleted); },
  quietListeners: new Set(),
  onQuiet(f) { this.quietListeners.add(f); },
  sessionList() {
    return Object.values(this.data.sessions).filter(s => !s.deleted).sort((a, b) => b.start - a.start);
  },

  // --- timer ---
  elapsed() {
    const t = this.timer;
    return t.accum + (t.state === 'running' ? Date.now() - t.resumedAt : 0);
  },
  startTimer() { const n = Date.now(); this.timer = { state: 'running', accum: 0, resumedAt: n, startedAt: n }; this.saveTimer(); },
  pauseTimer() { const t = this.timer; if (t.state !== 'running') return; t.accum += Date.now() - t.resumedAt; t.state = 'paused'; this.saveTimer(); },
  resumeTimer() { const t = this.timer; if (t.state !== 'paused') return; t.resumedAt = Date.now(); t.state = 'running'; this.saveTimer(); },
  resetTimer() { this.timer = { state: 'idle', accum: 0, resumedAt: 0, startedAt: 0 }; this.saveTimer(); },

  // wipe everything except language and pericope titles; resetAt wins over older data on other devices
  reset() {
    const keep = { lang: this.data.settings.lang, periTitles: this.data.periTitles, periTitlesAt: this.data.periTitlesAt };
    const now = Date.now();
    this.data = blank();
    this.data.settings.lang = keep.lang;
    this.data.settings.updatedAt = now;
    this.data.resetAt = now;
    if (keep.periTitles) { this.data.periTitles = keep.periTitles; this.data.periTitlesAt = keep.periTitlesAt; }
    this.resetTimer();
    this.save();
  },
  // --- merge for sync ---
  merge(remote) {
    if (!remote || remote.v !== 1) return false;
    let changed = false;
    const L = this.data;
    if ((remote.resetAt || 0) > (L.resetAt || 0)) {
      // another device started from scratch: drop everything older than that moment
      for (const c of ['sessions', ...COLLECTIONS]) for (const [id, x] of Object.entries(L[c] || {})) if ((x.updatedAt || 0) < remote.resetAt) delete L[c][id];
      if ((L.settings.updatedAt || 0) < remote.resetAt) L.settings = remote.settings;
      L.resetAt = remote.resetAt; changed = true;
    }
    const cutoff = L.resetAt || 0;
    for (const c of ['sessions', ...COLLECTIONS]) for (const [id, x] of Object.entries(remote[c] || {})) if ((x.updatedAt || 0) < cutoff) delete remote[c][id];
    if ((remote.settings?.updatedAt || 0) > (L.settings.updatedAt || 0)) { L.settings = remote.settings; changed = true; }
    for (const c of ['sessions', ...COLLECTIONS]) {
      if (!L[c]) L[c] = {};
      for (const [id, rs] of Object.entries(remote[c] || {})) {
        const ls = L[c][id];
        if (!ls || (rs.updatedAt || 0) > (ls.updatedAt || 0)) { L[c][id] = rs; changed = true; }
      }
    }
    if (remote.periTitles && (remote.periTitlesAt || 0) > (L.periTitlesAt || 0)) { L.periTitles = remote.periTitles; L.periTitlesAt = remote.periTitlesAt; changed = true; }
    if (changed) this.save();
    return changed;
  }
};

// ---------------------------------------------------------------------------
// Derived figures
// ---------------------------------------------------------------------------
export function goalFor(day, goals) {
  let g = null;
  for (const x of goals) if (x.from <= day) g = x;
  return g ? g.min : 0;
}

export function compute(data, liveMs = 0) {
  const sessions = Object.values(data.sessions).filter(s => !s.deleted);
  const today = todayKey();
  const perDay = new Map();
  let totalSec = 0;
  for (const s of sessions) {
    const k = dayKey(s.start);
    perDay.set(k, (perDay.get(k) || 0) + s.sec);
    totalSec += s.sec;
  }
  const liveSec = Math.floor(liveMs / 1000);
  const todaySec = (perDay.get(today) || 0) + liveSec;

  // goal balance
  const goals = [...(data.settings.goals || [])].sort((a, b) => a.from < b.from ? -1 : 1);
  let balanceMin = null, goalToday = 0, goalStreak = 0;
  if (goals.length) {
    const first = goals[0].from;
    let target = 0, read = 0, run = 0, best = 0;
    for (let d = first, i = 0; d <= today && i < 20000; d = addDays(d, 1), i++) {
      const g = goalFor(d, goals);
      target += g * 60;
      read += (perDay.get(d) || 0) + (d === today ? liveSec : 0);
      if (d !== today) { if (read >= target) { run++; best = Math.max(best, run); } else run = 0; }
    }
    balanceMin = Math.round((read - target) / 60);
    goalToday = goalFor(today, goals);
    goalStreak = run;
  }

  // streaks (days with reading)
  const days = [...perDay.keys()].sort();
  let longest = 0, run = 0, prev = null;
  for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  let current = 0;
  { let d = perDay.has(today) || liveSec > 0 ? today : addDays(today, -1); while (perDay.has(d) || (d === today && liveSec > 0)) { current++; d = addDays(d, -1); } }
  longest = Math.max(longest, current);

  // verse counts
  const counts = new Uint16Array(TOTAL);
  for (const s of sessions) for (const [a, b] of mergeRanges(s.ranges || [])) for (let i = a; i <= b; i++) counts[i]++;
  const roundsOf = (a, b) => {
    let mn = Infinity, ahead = 0;
    for (let i = a; i <= b; i++) if (counts[i] < mn) mn = counts[i];
    for (let i = a; i <= b; i++) if (counts[i] > mn) ahead++;
    return { rounds: mn, frac: ahead / (b - a + 1) };
  };
  const bible = roundsOf(0, TOTAL - 1);
  const ot = roundsOf(0, OT_END), nt = roundsOf(OT_END + 1, TOTAL - 1);
  const books = V.map((_, b) => { const [a, z] = bookRange(b); return roundsOf(a, z); });
  let chaptersRead = 0;
  { let i = 0; for (const b of V) for (const c of b) { let full = true; for (let k = i; k < i + c; k++) if (!counts[k]) { full = false; break; } if (full) chaptersRead++; i += c; } }

  // plan
  let plan = null;
  if (data.settings.plan && PLANS[data.settings.plan.id]) {
    const P = PLANS[data.settings.plan.id];
    const since = data.settings.plan.startedAt;
    const read = new Uint8Array(TOTAL);
    for (const s of sessions) if (s.end >= since) for (const [a, b] of s.ranges || []) for (let i = a; i <= b; i++) read[i] = 1;
    let done = 0, cur = -1;
    const remaining = [];
    P.forEach(([a, b], k) => {
      let allRead = true, firstUnread = -1;
      for (let i = a; i <= b; i++) if (!read[i]) { allRead = false; if (firstUnread < 0) firstUnread = i; break; }
      if (allRead) done++;
      else { if (cur < 0) cur = k; remaining.push(k); }
    });
    let curRange = null, nextRange = null;
    if (cur >= 0) {
      const [a, b] = P[cur];
      let s = a; while (s <= b && read[s]) s++;
      curRange = [s, b];
      const nk = remaining.find(k => k > cur);
      if (nk !== undefined) { let [na, nb] = P[nk]; while (na <= nb && read[na]) na++; nextRange = [na, nb]; }
    }
    let unreadVerses = 0; for (let i = 0; i < TOTAL; i++) if (!read[i]) unreadVerses++;
    plan = { id: data.settings.plan.id, total: P.length, done, cur, curRange, nextRange, startedAt: since, unreadVerses };
  }

  // sessions stats
  const secs = sessions.map(s => s.sec).filter(x => x > 0);
  const tod = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  const wdSec = [0, 0, 0, 0, 0, 0, 0];
  for (const s of sessions) {
    const h = new Date(s.start).getHours();
    const p = h >= 5 && h < 12 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : h >= 17 && h < 23 ? 'evening' : 'night';
    tod[p] += s.sec;
    wdSec[(new Date(s.start).getDay() + 6) % 7] += s.sec;
  }
  const fav = Object.entries(tod).sort((a, b) => b[1] - a[1])[0];
  const favWd = wdSec.indexOf(Math.max(...wdSec));

  // calendar ranges
  const sumSince = from => { let t = 0; for (const [k, v] of perDay) if (k >= from) t += v; return t + liveSec; };
  const now = new Date();
  const weekStart = addDays(today, -((now.getDay() + 6) % 7));
  const monthStart = today.slice(0, 8) + '01';
  const yearStart = today.slice(0, 5) + '01-01';
  const week = [];
  for (let i = 0; i < 7; i++) { const d = addDays(weekStart, i); week.push((perDay.get(d) || 0) + (d === today ? liveSec : 0)); }

  const firstDay = days[0] || today;
  const spanDays = daysBetween(firstDay, today);
  const versesRead = counts.reduce((n, c) => n + (c > 0 ? 1 : 0), 0);
  const chapterEquiv = versesRead / (TOTAL / 1189);
  const secPerChapter = chapterEquiv >= 1 ? totalSec / chapterEquiv : null;
  let recordDay = null; for (const [k, v] of perDay) if (!recordDay || v > recordDay[1]) recordDay = [k, v];

  return {
    today, todaySec, totalSec: totalSec + liveSec, perDay, goalToday, balanceMin, goalStreak,
    streak: current, longest, sessionsCount: sessions.length,
    shortest: secs.length ? Math.min(...secs) : 0, longestSession: secs.length ? Math.max(...secs) : 0,
    avgSession: secs.length ? secs.reduce((a, b) => a + b, 0) / secs.length : 0,
    favTime: fav && fav[1] > 0 ? fav[0] : null, favWd: wdSec[favWd] > 0 ? favWd : null,
    weekSec: sumSince(weekStart), monthSec: sumSince(monthStart), yearSec: sumSince(yearStart), week,
    daysRead: days.length, spanDays, avgPerDay: (totalSec + liveSec) / Math.max(1, spanDays),
    recordDay, bible, ot, nt, books, chaptersRead, plan, secPerChapter,
    planLeftSec: plan && secPerChapter ? plan.unreadVerses / (TOTAL / 1189) * secPerChapter : null
  };
}

export { addDays, daysBetween };
