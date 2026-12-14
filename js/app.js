import { T, fmt } from './i18n.js';
import { store, compute, todayKey, dayKey, addDays, uid } from './store.js';
import { sync } from './sync.js';
import { V, TOTAL, PLANS, PERICOPES, idx, loc, bookName, refText, chapterCount, verseCount, mergeRanges } from './bible.js';
import { GENRES, GENRE_NAMES, STAGES, guessGenre, questionsFor, CARD_KEYS } from './questions.js';

const $ = s => document.querySelector(s);
const app = { view: 'read', modal: null, picker: null, notesTab: 'studies', studyId: null, year: new Date().getFullYear() };
const L = () => T[store.data.settings.lang] || T.ru;
const lang = () => store.data.settings.lang || 'ru';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- formatting ----------
function clock(ms) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  const mm = String(m).padStart(2, '0'), ss = String(x).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
function dur(sec) {
  const t = L(); sec = Math.round(sec);
  if (sec < 60) return `${sec} ${t.s}`;
  const h = Math.floor(sec / 3600), m = Math.round(sec % 3600 / 60);
  return h ? `${h} ${t.h} ${m} ${t.m}` : `${m} ${t.m}`;
}
const MONTHS = {
  ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
  az: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr']
};
const MONTHS_NOM = {
  ru: ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'],
  az: ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun', 'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr']
};
function niceDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return `${d} ${MONTHS[lang()][m - 1]} ${y}`;
}
function hhmm(t) { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
function pct(x) { return Math.floor(x * 100) + '%'; }
function roundsText(r) { const t = L(); return r.rounds ? `${r.rounds} ${t.times} + ${pct(r.frac)}` : pct(r.frac); }

// ---------- header ----------
function header() {
  const t = L();
  const tab = (v, label, soon) => soon
    ? `<span class="pill pill-soon" aria-disabled="true">${label}<small>${t.soon}</small></span>`
    : `<button class="pill ${app.view === v ? 'on' : ''}" data-act="view" data-v="${v}">${label}</button>`;
  return `<header class="top">
    <div class="brand"><div class="logo" aria-hidden="true"><i></i><i></i><i></i><i></i></div><div class="brand-name">${t.appName}</div></div>
    <nav class="nav" aria-label="nav">${tab('read', t.navRead)}${tab('stats', t.navStats)}${tab('notes', t.navNotes)}${tab('year', t.navYear)}${tab('history', t.navHistory)}${tab('settings', t.navSettings)}</nav>
    <div class="lang"><button class="${lang() === 'ru' ? 'on' : ''}" data-act="lang" data-v="ru">RU</button><button class="${lang() === 'az' ? 'on' : ''}" data-act="lang" data-v="az">AZ</button></div>
  </header>${syncBar()}`;
}
function syncBar() {
  const t = L();
  if (!sync.state.connected) return '';
  const st = sync.status;
  if (st === 'needTap') return `<button class="syncbar warn" data-act="syncTap">${t.syncNeedTap}</button>`;
  if (st === 'error') return `<div class="syncbar warn">${t.syncErr}</div>`;
  if (st === 'offline') return `<div class="syncbar">${t.offline}</div>`;
  return '';
}

// ---------- READ view ----------
function ring(progress) {
  const R = 150, C = 2 * Math.PI * R, p = Math.max(0, Math.min(1, progress));
  const seg = (from, to, color) => {
    const a = Math.max(0, Math.min(p, to) - from); if (a <= 0) return '';
    return `<circle cx="170" cy="170" r="${R}" fill="none" stroke="${color}" stroke-width="28" stroke-linecap="round" stroke-dasharray="${a * C} ${C}" stroke-dashoffset="${-from * C}" transform="rotate(-90 170 170)"/>`;
  };
  return `<svg class="ring-svg" viewBox="0 0 340 340" aria-hidden="true">
    <circle cx="170" cy="170" r="${R}" fill="none" stroke="#2F2A63" stroke-width="28"/>
    ${seg(0, 1 / 3, '#E2365B')}${seg(1 / 3, 2 / 3, '#F5B83D')}${seg(2 / 3, 1, '#1FBF8F')}
    <circle cx="170" cy="170" r="112" fill="#14122B"/></svg>`;
}

function readView(c) {
  const t = L(), tm = store.timer, st = tm.state;
  const goal = c.goalToday;
  const prog = goal ? c.todaySec / (goal * 60) : (st !== 'idle' ? 1 : 0);
  const label = st === 'running' ? t.timerRunning : st === 'paused' ? t.timerPaused : t.timerIdle;
  const sub = goal ? (c.todaySec >= goal * 60 ? `${t.goalDone} ✓` : fmt(t.todayGoal, { a: Math.floor(c.todaySec / 60), b: goal })) : '';

  let planBlock;
  const p = c.plan;
  if (!p) planBlock = `<div class="plan-empty"><div class="kicker gold">${t.planLabel}</div><div class="plan-none">${t.noPlan}</div><button class="btn ghost" data-act="view" data-v="settings">${t.choosePlan}</button></div>`;
  else if (p.cur < 0) planBlock = `<div><div class="kicker gold">${t.planLabel} · ${t[p.id]}</div><h1 class="portion">${t.planDone}</h1><button class="btn ghost" data-act="restartPlan">${t.restartPlan}</button></div>`;
  else planBlock = `<div><div class="kicker gold">${t.nowRead} · ${t[p.id].toUpperCase()}</div>
      <h1 class="portion">${esc(refText(p.curRange[0], p.curRange[1], lang()))}</h1>
      <div class="muted">${fmt(t.portion, { a: p.done + 1, b: p.total })} · ${t.planHint}</div></div>
      ${p.nextRange ? `<div class="next"><div class="kicker dim">${t.nextTime}</div><div class="next-ref">${esc(refText(p.nextRange[0], p.nextRange[1], lang()))}</div></div>` : ''}`;

  const buttons = st === 'idle'
    ? `<button class="btn ruby big" data-act="start">${t.start}</button>`
    : `<button class="btn ruby" data-act="${st === 'running' ? 'pause' : 'resume'}">${st === 'running' ? t.pause : t.resume}</button>
       <button class="btn gold" data-act="finish">${t.finish}</button>
       <button class="btn link" data-act="cancelTimer">${t.cancelSession}</button>`;

  const bal = c.balanceMin;
  const balTile = bal === null
    ? `<div class="tile emerald"><div class="kicker">${t.balance}</div><div class="tile-big small">${t.noGoal}</div><button class="btn dark" data-act="view" data-v="settings">${t.setGoal}</button></div>`
    : bal >= 0
      ? `<div class="tile emerald"><div class="kicker">${t.balance}</div><div class="tile-big">+${bal} ${t.min}</div><div class="tile-sub">${t.ahead}</div></div>`
      : `<div class="tile ruby-t"><div class="kicker">${t.balance}</div><div class="tile-sub">${t.behindToday}</div><div class="tile-big">${-bal} ${t.min}</div></div>`;

  const maxW = Math.max(60, ...c.week);
  const weekBars = c.week.map((s, i) => {
    const isToday = i === (new Date().getDay() + 6) % 7;
    return `<div class="bar ${isToday ? 'today' : ''}" style="height:${Math.max(8, s / maxW * 100)}%" title="${dur(s)}"></div>`;
  }).join('');

  return `<div class="grid-main">
    <section class="card timer-card">
      <div class="ring">${ring(prog)}<div class="ring-in"><div class="kicker dim">${label}</div><div class="clock" id="clock">${clock(store.elapsed())}</div><div class="ok" id="ringsub">${sub}</div></div></div>
      <div class="timer-side">${planBlock}<div class="btns">${buttons}</div></div>
    </section>
    <aside class="aside">
      ${balTile}
      <div class="tile ruby-solid row"><div><div class="kicker">${t.streak}</div><div class="tile-big">${c.streak} ${t.days}</div></div><div class="right"><div class="kicker op">${t.record}</div><div class="tile-mid">${c.longest}</div></div></div>
      <div class="tile sapphire"><div class="kicker">${t.thisWeek}</div><div class="bars">${weekBars}</div><div class="wd">${t.wd.map(d => `<span>${d}</span>`).join('')}</div></div>
    </aside>
  </div>
  <div class="grid4">
    <div class="stat"><div class="kicker dim">${t.total}</div><div class="stat-v gold-t">${dur(c.totalSec)}</div></div>
    <div class="stat"><div class="kicker dim">${t.sessions}</div><div class="stat-v ruby-tx">${c.sessionsCount}</div></div>
    <div class="stat"><div class="kicker dim">${t.longest}</div><div class="stat-v emerald-t">${c.longestSession ? dur(c.longestSession) : t.none}</div></div>
    <div class="stat"><div class="kicker dim">${t.bibleRead}</div><div class="stat-v sapphire-t">${roundsText(c.bible)}</div></div>
  </div>`;
}

// ---------- STATS view ----------
function statsView(c) {
  const t = L();
  const row = (k, v) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`;
  const box = (title, color, rows) => `<section class="sbox ${color}"><h2>${title}</h2>${rows}</section>`;
  const books = V.map((_, b) => {
    const r = c.books[b], level = r.rounds > 0 ? 'r' + Math.min(r.rounds, 3) : (r.frac > 0 ? 'p' : 'z');
    return `<div class="book ${level}" title="${esc(bookName(b, lang()))}: ${roundsText(r)}"><span>${esc(bookName(b, lang()))}</span><em>${r.rounds ? '×' + r.rounds : ''}${r.frac > 0 ? ' ' + pct(r.frac) : ''}</em></div>`;
  }).join('');
  // calendar: last 26 weeks
  const today = todayKey(), dow = (new Date().getDay() + 6) % 7;
  const startKey = addDays(today, -(25 * 7 + dow));
  let cells = '';
  for (let i = 0; i < 26 * 7; i++) {
    const d = addDays(startKey, i);
    if (d > today) { cells += '<i class="cal x"></i>'; continue; }
    const s = c.perDay.get(d) || 0, g = (c.goalToday || 30) * 60;
    const lv = s === 0 ? 0 : s < g * 0.5 ? 1 : s < g ? 2 : s < g * 1.5 ? 3 : 4;
    cells += `<i class="cal l${lv}" title="${niceDate(d)}: ${dur(s)}"></i>`;
  }
  const p = c.plan;
  return `<h1 class="page-title">${t.statsTitle}</h1>
  <div class="sgrid">
    ${box(t.statTime, 'gold', row(t.allTime, dur(c.totalSec)) + row(t.today, dur(c.todaySec)) + row(t.week, dur(c.weekSec)) + row(t.month, dur(c.monthSec)) + row(t.year, dur(c.yearSec)) + row(t.avgDay, dur(c.avgPerDay)) + row(t.recordDay, c.recordDay ? `${dur(c.recordDay[1])} · ${niceDate(c.recordDay[0])}` : t.none))}
    ${box(t.statSeries, 'ruby', row(t.curStreak, `${c.streak} ${t.days}`) + row(t.longStreak, `${c.longest} ${t.days}`) + row(t.goalStreak, c.balanceMin === null ? t.none : `${c.goalStreak} ${t.days}`))}
    ${box(t.statSessions, 'emerald', row(t.count, c.sessionsCount) + row(t.shortest, c.shortest ? dur(c.shortest) : t.none) + row(t.longestS, c.longestSession ? dur(c.longestSession) : t.none) + row(t.average, c.avgSession ? dur(c.avgSession) : t.none) + row(t.favTime, c.favTime ? t[c.favTime] : t.none) + row(t.favDay, c.favWd !== null ? t.wd[c.favWd] : t.none))}
    ${box(t.statDays, 'sapphire', row(t.daysRead, c.daysRead) + row(t.daysShare, pct(c.daysRead / Math.max(1, c.spanDays))) + row(t.daysMissed, Math.max(0, c.spanDays - c.daysRead)))}
    ${box(t.statText, 'gold', row(t.bibleRounds, roundsText(c.bible)) + row(t.ot, roundsText(c.ot)) + row(t.nt, roundsText(c.nt)) + row(t.chaptersRead, `${c.chaptersRead} / 1189`) + row(t.planProgress, p ? `${t[p.id]}: ${p.done} / ${p.total}` : t.none))}
    ${box(t.statNotes, 'emerald', row(t.studiesCount, store.list('studies').length) + row(t.ideasCount, store.list('studies').filter(x => x.sermon).length) + row(t.prayersCount, store.list('prayers').length) + row(t.prayersAnswered, store.list('prayers').filter(x => x.answeredAt).length))}
    ${box(t.statPace, 'ruby', row(t.perChapter, c.secPerChapter ? (c.secPerChapter / 60).toFixed(1) : t.none) + row(t.planLeft, c.planLeftSec ? dur(c.planLeftSec) : t.none))}
  </div>
  <section class="card"><h2 class="h2">${t.calendar}</h2><div class="calgrid">${cells}</div></section>
  <section class="card"><h2 class="h2">${t.booksTitle}</h2><div class="books">${books}</div>
  ${lang() === 'ru' ? `<p class="note">${t.psalmNote} ${t.canonNote}</p>` : ''}</section>`;
}


// ---------- NOTES (reflections) view ----------
function studyProgress(st) {
  const qs = questionsFor(st.genre, lang()).flatMap(x => x.items);
  const a = qs.filter(q => (st.answers?.[q.id] || '').trim()).length;
  return [a, qs.length];
}
function studyCard(st) {
  const t = L(), A = st.answers || {};
  const parts = [['m3', t.cardExeg], ['h1', t.cardNeed], ['h2', t.cardHom], ['h4', t.cardPlan], ['h5', t.cardApp]]
    .filter(([k]) => (A[k] || '').trim())
    .map(([k, label]) => `<div class="cardrow"><div class="kicker">${label}</div><div class="cardtext">${esc(A[k])}</div></div>`).join('');
  return parts || `<p class="note dark">${t.cardEmpty}</p>`;
}
function notesView() {
  const t = L();
  if (app.studyId) return studyEditor(store.data.studies[app.studyId]);
  const tabs = ['studies', 'ideas', 'prayers'].map(k => `<button class="pill ${app.notesTab === k ? 'on' : ''}" data-act="notesTab" data-v="${k}">${t['tab' + k[0].toUpperCase() + k.slice(1)]}</button>`).join('');
  let body = '';
  if (app.notesTab === 'prayers') body = prayersView();
  else {
    let list = store.list('studies').sort((a, b) => b.updatedAt - a.updatedAt);
    if (app.notesTab === 'ideas') list = list.filter(x => x.sermon);
    body = `${app.notesTab === 'studies' ? `<button class="btn gold" data-act="newStudy">${t.newStudy}</button>` : ''}`;
    if (!list.length) body += `<p class="muted big-empty">${app.notesTab === 'ideas' ? t.noIdeas : t.noStudies}</p>`;
    else body += `<div class="slist">${list.map(st => {
      const [a, n] = studyProgress(st);
      const idea = app.notesTab === 'ideas' ? `<div class="sidea">${esc(st.answers?.h2 || st.answers?.m3 || '')}</div>` : '';
      return `<button class="sitem g-${st.genre}" data-act="openStudy" data-id="${st.id}">
        <span class="sref">${esc(refText(st.range[0], st.range[1], lang()))}</span>
        ${st.title ? `<span class="stitle">${esc(st.title)}</span>` : ''}${idea}
        <span class="smeta">${GENRE_NAMES[lang()][st.genre]} · ${fmt(t.answered, { a, b: n })}${st.sermon ? ` · <b>★ ${t.sermonIdea}</b>` : ''}</span>
        <span class="sbar"><i style="width:${Math.round(a / n * 100)}%"></i></span></button>`;
    }).join('')}</div>`;
  }
  return `<h1 class="page-title">${t.notesTitle}</h1><div class="nav">${tabs}</div>${body}`;
}
function studyEditor(st) {
  const t = L();
  if (!st || st.deleted) { app.studyId = null; return notesView(); }
  const stages = questionsFor(st.genre, lang());
  const gsel = GENRES.map(g => `<option value="${g}" ${g === st.genre ? 'selected' : ''}>${GENRE_NAMES[lang()][g]}</option>`).join('');
  const colors = { obs: 'sapphire', int: 'gold', idea: 'emerald', hom: 'ruby' };
  const blocks = stages.map((sg, si) => `<details class="stage st-${colors[sg.stage]}" ${si === 0 || sg.items.some(q => (st.answers?.[q.id] || '').trim()) ? 'open' : ''}>
      <summary><span class="snum">${si + 1}</span>${STAGES[lang()][sg.stage]}</summary>
      ${sg.items.map(q => `<label class="q"><span>${esc(q.text)}</span><textarea data-study="${st.id}" data-q="${q.id}" rows="3">${esc(st.answers?.[q.id] || '')}</textarea></label>`).join('')}
    </details>`).join('');
  return `<button class="btn link" data-act="closeStudy">${t.allStudies}</button>
    <section class="card study-head">
      <div class="kicker gold">${t.notesTitle}</div>
      <h1 class="portion">${esc(refText(st.range[0], st.range[1], lang()))}</h1>
      ${st.title ? `<div class="muted">${esc(st.title)}</div>` : ''}
      <div class="study-tools">
        <label class="inline">${t.genre} <select data-studygenre="${st.id}">${gsel}</select></label>
        <label class="inline check"><input type="checkbox" data-studysermon="${st.id}" ${st.sermon ? 'checked' : ''}> ★ ${t.sermonIdea}</label>
      </div>
      <p class="note">${t.method}</p>
    </section>
    ${blocks}
    <section class="sbox gold" id="studyCard"><h2>${t.card}</h2>${studyCard(st)}</section>
    <button class="btn link" data-act="delStudy" data-id="${st.id}">${t.deleteStudy}</button>`;
}
function prayersView() {
  const t = L();
  const list = store.list('prayers').sort((a, b) => (a.answeredAt ? 1 : 0) - (b.answeredAt ? 1 : 0) || b.created - a.created);
  const items = list.map(p => `<div class="prayer ${p.answeredAt ? 'done' : ''}">
      <div class="ptext">${esc(p.text)}</div>
      <div class="pmeta">${niceDate(dayKey(p.created))}${p.answeredAt ? ' · ' + fmt(t.answeredOn, { d: niceDate(dayKey(p.answeredAt)) }) : ''}</div>
      <div class="btns"><button class="btn ${p.answeredAt ? 'ghost' : 'emer'} sm" data-act="togglePrayer" data-id="${p.id}">${p.answeredAt ? t.unmark : t.markAnswered}</button><button class="btn link sm" data-act="delPrayer" data-id="${p.id}">${t.del}</button></div>
    </div>`).join('');
  return `<div class="prayer-new"><textarea id="prayerIn" rows="2" placeholder="${t.prayerPh}" aria-label="${t.prayerPh}"></textarea><button class="btn gold" data-act="addPrayer">${t.addPrayer}</button></div>
    ${list.length ? `<div class="plist">${items}</div>` : `<p class="muted big-empty">${t.noPrayers}</p>`}`;
}
function pericopeList(b) {
  const P = PERICOPES && PERICOPES[b];
  if (!P || !P.length) return '';
  const t = L();
  const T2 = store.data.periTitles || {};
  return `<div class="plabel2">${t.pericopes}: ${esc(bookName(b, lang()))}</div><div class="perilist">${P.map(p => { const ti = T2[p[0]] || ''; return `<button class="peri" data-act="pickPericope" data-s="${p[0]}" data-e="${p[1]}" data-t="${esc(ti)}"><b>${esc(refText(p[0], p[1], lang()))}</b>${ti ? `<span>${esc(ti)}</span>` : ''}</button>`; }).join('')}</div>`;
}


// ---------- BOOK OF THE YEAR ----------
function yearView() {
  const t = L(), Y = app.year, ys = String(Y);
  const inYear = ts => new Date(ts).getFullYear() === Y;
  const sessions = store.sessionList().filter(s => inYear(s.start)).sort((a, b) => a.start - b.start);
  const years = new Set([new Date().getFullYear()]);
  store.sessionList().forEach(s => years.add(new Date(s.start).getFullYear()));
  store.list('studies').forEach(s => years.add(new Date(s.created).getFullYear()));
  const ysel = [...years].sort().map(y => `<button class="pill ${y === Y ? 'on' : ''}" data-act="setYear" data-v="${y}">${y}</button>`).join('');

  const perDay = new Map(); let total = 0;
  for (const s of sessions) { const k = dayKey(s.start); perDay.set(k, (perDay.get(k) || 0) + s.sec); total += s.sec; }
  const days = [...perDay.keys()].sort();
  let longest = 0, run = 0, prev = null;
  for (const d of days) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; longest = Math.max(longest, run); prev = d; }
  const secs = sessions.map(s => s.sec);
  const months = Array(12).fill(0); for (const s of sessions) months[new Date(s.start).getMonth()] += s.sec;
  const maxM = Math.max(60, ...months);
  const ranges = mergeRanges(sessions.flatMap(s => s.ranges || []));
  const verses = ranges.reduce((n, r) => n + r[1] - r[0] + 1, 0);
  // completed books this year
  const read = new Uint8Array(TOTAL); for (const [a, z] of ranges) for (let i = a; i <= z; i++) read[i] = 1;
  const booksDone = []; let off = 0;
  V.forEach((chs, b) => { const n = chs.reduce((x, y) => x + y, 0); let all = true; for (let i = off; i < off + n; i++) if (!read[i]) { all = false; break; } if (all) booksDone.push(b); off += n; });
  const byBook = new Map(); for (const r of ranges) { const b = loc(r[0]).b; if (!byBook.has(b)) byBook.set(b, []); byBook.get(b).push(r); }

  // calendar: 12 month blocks
  const goalSec = ((store.data.settings.goals.slice(-1)[0] || {}).min || 30) * 60;
  const cal = MONTHS_NOM[lang()].map((mn, m) => {
    const first = new Date(Y, m, 1), dim = new Date(Y, m + 1, 0).getDate(), pad = (first.getDay() + 6) % 7;
    let cells = '<i class="ycal x"></i>'.repeat(pad);
    for (let d = 1; d <= dim; d++) {
      const k = `${ys}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, v = perDay.get(k) || 0;
      const lv = v === 0 ? 0 : v < goalSec * 0.5 ? 1 : v < goalSec ? 2 : v < goalSec * 1.5 ? 3 : 4;
      cells += `<i class="ycal l${lv}" title="${d} ${mn}: ${dur(v)}"></i>`;
    }
    return `<div class="ymonth"><div class="ymname">${mn}</div><div class="ygrid">${cells}</div></div>`;
  }).join('');

  const studies = store.list('studies').filter(s => inYear(s.created)).sort((a, b) => a.range[0] - b.range[0]);
  const ideas = studies.filter(s => s.sermon);
  const prayers = store.list('prayers').filter(p => inYear(p.created) || (p.answeredAt && inYear(p.answeredAt))).sort((a, b) => a.created - b.created);

  const stat = (k, v, c) => `<div class="ystat ${c}"><div class="kicker">${k}</div><div class="yv">${v}</div></div>`;
  const studyBlock = st => {
    const qs = questionsFor(st.genre, lang());
    const answered = qs.map(sg => {
      const items = sg.items.filter(q => (st.answers?.[q.id] || '').trim());
      if (!items.length) return '';
      return `<div class="ystage"><div class="kicker">${STAGES[lang()][sg.stage]}</div>${items.map(q => `<div class="yqa"><div class="yq">${esc(q.text)}</div><div class="ya">${esc(st.answers[q.id])}</div></div>`).join('')}</div>`;
    }).join('');
    return `<article class="ystudy"><h3>${esc(refText(st.range[0], st.range[1], lang()))}${st.title ? ` <span>· ${esc(st.title)}</span>` : ''}${st.sermon ? ' <b class="star">★</b>' : ''}</h3>
      <div class="ycard">${studyCard(st)}</div>${answered}</article>`;
  };
  let journal = '', lastDay = '';
  for (const s of sessions) {
    const d = dayKey(s.start);
    const refs = mergeRanges(s.ranges || []).map(r => esc(refText(r[0], r[1], lang()))).join('; ');
    journal += `<tr><td>${d !== lastDay ? niceDate(d) : ''}</td><td>${s.manual ? '—' : hhmm(s.start)}</td><td>${dur(s.sec)}</td><td>${refs || '—'}</td></tr>`;
    lastDay = d;
  }

  return `<div class="noprint"><div class="nav">${ysel}</div><div class="btns" style="margin-top:12px"><button class="btn gold" data-act="print">${t.yearPrint}</button><span class="muted">${t.yearPrintHint}</span></div></div>
  <div class="book">
    <section class="ycover">
      <div class="logo big" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
      <div class="kicker">${t.appName}</div>
      <h1>${t.navYear} ${Y}</h1>
    </section>
    <section class="ysec"><div class="ystats">
      ${stat(t.allTime, dur(total), 'gold')}${stat(t.count, sessions.length, 'ruby')}${stat(t.daysRead, days.length, 'emerald')}${stat(t.longStreak, `${longest} ${t.days}`, 'sapphire')}
      ${stat(t.longestS, secs.length ? dur(Math.max(...secs)) : t.none, 'emerald')}${stat(t.average, secs.length ? dur(total / secs.length) : t.none, 'sapphire')}${stat(t.yearVerses, `${verses} · ${pct(verses / TOTAL)}`, 'gold')}${stat(t.yearBooksDone, booksDone.length, 'ruby')}
    </div></section>
    <section class="ysec"><h2>${t.yearMonths}</h2><div class="ymonths">${months.map((v, m) => `<div class="ymcol"><div class="ymbar" style="height:${Math.max(2, v / maxM * 100)}%"></div><div class="ymlab">${MONTHS_NOM[lang()][m].slice(0, 3)}</div><div class="ymv">${Math.round(v / 60)}</div></div>`).join('')}</div></section>
    <section class="ysec"><h2>${t.calendar}</h2><div class="ycalwrap">${cal}</div></section>
    <section class="ysec"><h2>${t.yearRead}</h2>
      ${booksDone.length ? `<p><b>${t.yearBooksDone}:</b> ${booksDone.map(b => esc(bookName(b, lang()))).join(', ')}</p>` : ''}
      ${byBook.size ? `<div class="yread">${[...byBook.entries()].map(([b, rs]) => `<div><b>${esc(bookName(b, lang()))}</b> ${rs.map(r => esc(refText(r[0], r[1], lang()).replace(bookName(b, lang()) + ' ', ''))).join('; ')}</div>`).join('')}</div>` : `<p class="muted">${t.none}</p>`}
    </section>
    ${ideas.length ? `<section class="ysec"><h2>${t.tabIdeas}</h2><ol class="yideas">${ideas.map(s => `<li><b>${esc(refText(s.range[0], s.range[1], lang()))}</b>${s.answers?.h2 ? ` — ${esc(s.answers.h2)}` : s.answers?.m3 ? ` — ${esc(s.answers.m3)}` : ''}</li>`).join('')}</ol></section>` : ''}
    ${studies.length ? `<section class="ysec"><h2>${t.notesTitle}</h2>${studies.map(studyBlock).join('')}</section>` : ''}
    ${prayers.length ? `<section class="ysec"><h2>${t.tabPrayers}</h2><div class="yprayers">${prayers.map(p => `<div class="yprayer ${p.answeredAt ? 'done' : ''}"><div>${esc(p.text)}</div><small>${niceDate(dayKey(p.created))}${p.answeredAt ? ' · ' + fmt(t.answeredOn, { d: niceDate(dayKey(p.answeredAt)) }) : ''}</small></div>`).join('')}</div></section>` : ''}
    <section class="ysec"><h2>${t.yearJournal}</h2>${sessions.length ? `<table class="yjournal"><thead><tr><th>${t.date}</th><th></th><th>${t.minutes}</th><th>${t.yearPassages}</th></tr></thead><tbody>${journal}</tbody></table>` : `<p class="muted">${t.empty}</p>`}</section>
  </div>`;
}

// ---------- HISTORY view ----------
function historyView() {
  const t = L(), list = store.sessionList();
  let out = `<h1 class="page-title">${t.historyTitle}</h1><button class="btn gold" data-act="manual">${t.addManual}</button>`;
  if (!list.length) return out + `<p class="muted big-empty">${t.empty}</p>`;
  let lastDay = '';
  out += '<div class="hist">';
  for (const s of list) {
    const d = dayKey(s.start);
    if (d !== lastDay) { out += `<h3 class="hday">${niceDate(d)}</h3>`; lastDay = d; }
    const refs = mergeRanges(s.ranges || []).map(r => esc(refText(r[0], r[1], lang()))).join('; ');
    const time = s.manual ? '—' : hhmm(s.start);
    out += `<div class="hrow"><div class="htime">${time}</div><div class="hdur">${dur(s.sec)}</div><div class="hrefs">${refs || '<span class="muted">—</span>'}</div><button class="btn link sm" data-act="delSession" data-id="${s.id}">${t.del}</button></div>`;
  }
  return out + '</div>';
}

// ---------- SETTINGS view ----------
function settingsView() {
  const t = L(), S = store.data.settings;
  const goal = S.goals.length ? S.goals[S.goals.length - 1].min : 30;
  const planOpt = id => `<button class="opt ${S.plan?.id === id || (!S.plan && id === '') ? 'on' : ''}" data-act="setPlan" data-v="${id}">${id ? t[id] : t.planOff}</button>`;
  const syncInfo = sync.state.connected
    ? `<p>${fmt(t.syncOn, { e: esc(sync.state.email || 'Google') })}</p>
       <p class="muted">${sync.status === 'syncing' ? t.syncing : sync.state.lastSync ? fmt(t.syncedAt, { t: niceDate(dayKey(sync.state.lastSync)) + ', ' + hhmm(sync.state.lastSync) }) : ''}</p>
       <div class="btns"><button class="btn gold" data-act="syncNow">${t.syncNow}</button><button class="btn link" data-act="disconnect">${t.disconnect}</button></div>`
    : `<p class="muted">${t.syncOff}</p><button class="btn gold" data-act="connect">${t.connect}</button>`;
  return `<h1 class="page-title">${t.settingsTitle}</h1>
  <div class="sgrid">
    <section class="sbox emerald"><h2>${t.goalTitle}</h2>
      <label class="field"><span>${t.goalPerDay}</span><input id="goalIn" type="number" min="1" max="600" value="${goal}"></label>
      <p class="note dark">${t.goalNote}</p><button class="btn dark" data-act="saveGoal">${t.save}</button></section>
    <section class="sbox gold"><h2>${t.planTitle}</h2><div class="opts">${planOpt('p60')}${planOpt('p90')}${planOpt('')}</div>
      ${S.plan ? `<p class="note dark">${fmt(t.planStarted, { d: niceDate(dayKey(S.plan.startedAt)) })}</p><button class="btn dark" data-act="restartPlan">${t.restartPlan}</button>` : ''}
      <p class="note dark">${t.plansCredit}</p></section>
    <section class="sbox sapphire"><h2>${t.syncTitle}</h2>${syncInfo}</section>
    <section class="sbox gold"><h2>${t.resetTitle}</h2><p class="note dark">${t.resetNote}</p><button class="btn dark" data-act="resetAll">${t.resetBtn}</button></section>
    <section class="sbox ruby"><h2>${t.periTitle}</h2>
      <p>${store.data.periTitles ? fmt(t.periLoaded, { n: Object.keys(store.data.periTitles).length }) : t.periNone}</p>
      <label class="btn dark filebtn">${t.periImport}<input type="file" accept=".json,application/json" id="periFile" hidden></label>
      <p class="note dark" id="periMsg"></p></section>
  </div>`;
}

// ---------- picker (what was read) ----------
function defaultRange(c) {
  if (c.plan && c.plan.curRange) return [...c.plan.curRange];
  const list = store.sessionList();
  let last = -1;
  for (const s of list) for (const r of s.ranges || []) last = Math.max(last, r[1]);
  const s = (last + 1) % TOTAL, l = loc(s);
  return [s, idx(l.b, l.c, verseCount(l.b, l.c))];
}
function openPicker(mode) {
  const c = compute(store.data, store.elapsed());
  app.picker = { mode, rows: [defaultRange(c)], portion: c.plan?.curRange || null, date: todayKey(), minutes: 20 };
  app.modal = 'picker';
  render();
}
function selects(i, which, g) {
  const t = L(), l = loc(g);
  const bo = V.map((_, b) => `<option value="${b}" ${b === l.b ? 'selected' : ''}>${esc(bookName(b, lang()))}</option>`).join('');
  let co = ''; for (let k = 1; k <= chapterCount(l.b); k++) co += `<option ${k === l.c ? 'selected' : ''}>${k}</option>`;
  let vo = ''; for (let k = 1; k <= verseCount(l.b, l.c); k++) vo += `<option ${k === l.v ? 'selected' : ''}>${k}</option>`;
  const d = `data-row="${i}" data-which="${which}"`;
  return `<div class="sel3"><select aria-label="${t.book}" data-part="b" ${d}>${bo}</select><select aria-label="${t.chapter}" data-part="c" ${d}>${co}</select><select aria-label="${t.verse}" data-part="v" ${d}>${vo}</select></div>`;
}
function pickerModal() {
  const t = L(), P = app.picker;
  const rows = P.rows.map((r, i) => `<div class="prow">
      <div class="pcol"><span class="plabel">${t.from}</span>${selects(i, 0, r[0])}</div>
      <div class="pcol"><span class="plabel">${t.to}</span>${selects(i, 1, r[1])}</div>
      <div class="pref">${esc(refText(Math.min(r[0], r[1]), Math.max(r[0], r[1]), lang()))}${P.rows.length > 1 ? ` <button class="btn link sm" data-act="rmRow" data-i="${i}">${t.remove}</button>` : ''}</div>
    </div>`).join('');
  if (P.mode === 'study') {
    const r = P.rows[0], b = loc(Math.min(r[0], r[1])).b;
    return `<div class="modal-back"><div class="modal" role="dialog" aria-modal="true" aria-label="${t.chooseText}">
      <h2 class="modal-title">${t.chooseText}</h2>
      <p class="note">${t.pickBookHint}</p>
      ${pericopeList(b)}
      <div class="plabel2">${t.customRange}</div>${rows}
      <div class="btns end"><button class="btn link" data-act="closeModal">${t.back}</button><button class="btn gold" data-act="createStudy">${t.startStudy}</button></div>
    </div></div>`;
  }
  const manual = P.mode === 'manual' ? `<div class="manual"><label class="field"><span>${t.date}</span><input id="mDate" type="date" value="${P.date}" max="${todayKey()}"></label><label class="field"><span>${t.minutes}</span><input id="mMin" type="number" min="1" max="600" value="${P.minutes}"></label></div>`
    : `<div class="muted">${t.sessionLen}: <b>${dur(store.elapsed() / 1000)}</b></div>`;
  return `<div class="modal-back"><div class="modal" role="dialog" aria-modal="true" aria-label="${t.pickTitle}">
    <h2 class="modal-title">${t.pickTitle}</h2>${manual}
    ${P.portion ? `<button class="chip" data-act="usePortion">${t.pickPortion}: ${esc(refText(P.portion[0], P.portion[1], lang()))}</button>` : ''}
    ${rows}
    <button class="btn link" data-act="addRow">${t.addRange}</button>
    <div class="btns end"><button class="btn link" data-act="closeModal">${t.back}</button><button class="btn ghost" data-act="saveNoPassage">${t.noPassage}</button><button class="btn gold" data-act="saveSession">${t.saveSession}</button></div>
  </div></div>`;
}
function readManualInputs() {
  const P = app.picker; if (!P || P.mode !== 'manual') return;
  const d = $('#mDate'), m = $('#mMin');
  if (d) P.date = d.value || todayKey();
  if (m) P.minutes = Math.max(1, Math.min(600, Number(m.value) || 1));
}
function commitSession(withRanges) {
  const P = app.picker;
  readManualInputs();
  const ranges = withRanges ? mergeRanges(P.rows.map(r => [Math.min(r[0], r[1]), Math.max(r[0], r[1])])) : [];
  let s;
  if (P.mode === 'manual') {
    const [y, mo, d] = P.date.split('-').map(Number);
    const start = new Date(y, mo - 1, d, 12, 0).getTime();
    s = { id: uid(), start, end: start + P.minutes * 60000, sec: P.minutes * 60, ranges, manual: true };
  } else {
    const ms = store.elapsed();
    s = { id: uid(), start: store.timer.startedAt, end: Date.now(), sec: Math.round(ms / 1000), ranges };
    store.resetTimer();
  }
  store.putSession(s);
  app.modal = null; app.picker = null;
  render();
}

function welcomeModal() {
  const t = L();
  return `<div class="modal-back"><div class="modal narrow" role="dialog" aria-modal="true" aria-label="${t.welcomeTitle}">
    <h2 class="modal-title">${t.welcomeTitle}</h2><p>${t.welcomeText}</p>
    <label class="field"><span>${t.goalPerDay}</span><input id="wGoal" type="number" min="1" max="600" value="30"></label>
    <div class="opts">${['p60', 'p90', ''].map(id => `<button class="opt ${id === 'p90' ? 'on' : ''}" data-act="wPlan" data-v="${id}">${id ? t[id] : t.planOff}</button>`).join('')}</div>
    <div class="btns end"><button class="btn gold" data-act="welcomeGo">${t.welcomeGo}</button></div></div></div>`;
}

// ---------- render ----------
function render() {
  const c = compute(store.data, store.timer.state === 'running' || store.timer.state === 'paused' ? store.elapsed() : 0);
  let body;
  if (app.view === 'stats') body = statsView(c);
  else if (app.view === 'history') body = historyView();
  else if (app.view === 'notes') body = notesView();
  else if (app.view === 'year') body = yearView();
  else if (app.view === 'settings') body = settingsView();
  else body = readView(c);
  document.documentElement.lang = lang();
  $('#root').innerHTML = `<div class="wrap">${header()}<main>${body}</main></div>${app.modal === 'picker' ? pickerModal() : app.modal === 'welcome' ? welcomeModal() : ''}`;
}

function tick() {
  if (app.modal || app.view !== 'read') return;
  const el = $('#clock'); if (el) el.textContent = clock(store.elapsed());
  // refresh full view once a minute while running (ring & balance)
  if (store.timer.state === 'running' && Math.floor(store.elapsed() / 1000) % 30 === 0) render();
}

// ---------- events ----------
let welcomePlan = 'p90';
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, v = b.dataset.v;
  switch (a) {
    case 'view': app.view = v; render(); break;
    case 'lang': store.setSettings({ lang: v }); render(); break;
    case 'start': store.startTimer(); render(); break;
    case 'pause': store.pauseTimer(); render(); break;
    case 'resume': store.resumeTimer(); render(); break;
    case 'cancelTimer': if (confirm(L().cancelSession + '?')) { store.resetTimer(); render(); } break;
    case 'finish': store.pauseTimer(); openPicker('timer'); break;
    case 'manual': openPicker('manual'); break;
    case 'closeModal': readManualInputs(); app.modal = null; if (app.picker?.mode === 'timer') store.resumeTimer(); app.picker = null; render(); break;
    case 'addRow': { readManualInputs(); const r = app.picker.rows[app.picker.rows.length - 1]; const s = Math.min(TOTAL - 1, Math.max(r[0], r[1]) + 1); const l = loc(s); app.picker.rows.push([s, idx(l.b, l.c, verseCount(l.b, l.c))]); render(); break; }
    case 'rmRow': readManualInputs(); app.picker.rows.splice(Number(b.dataset.i), 1); render(); break;
    case 'usePortion': readManualInputs(); app.picker.rows = [[...app.picker.portion]]; render(); break;
    case 'saveSession': commitSession(true); break;
    case 'saveNoPassage': commitSession(false); break;
    case 'delSession': if (confirm(L().delConfirm)) { store.deleteSession(b.dataset.id); render(); } break;
    case 'saveGoal': { const n = Math.max(1, Math.min(600, Number($('#goalIn').value) || 30)); store.setGoal(n); render(); break; }
    case 'setPlan': store.setPlan(v || null); render(); break;
    case 'restartPlan': store.setPlan(store.data.settings.plan?.id || null); render(); break;
    case 'connect': sync.connect().then(render); break;
    case 'disconnect': sync.disconnect(); render(); break;
    case 'syncNow': sync.hasToken() ? sync.syncNow() : sync.tapRefresh(); break;
    case 'syncTap': sync.tapRefresh(); break;
    case 'resetAll': if (confirm(L().resetConfirm)) { store.reset(); app.view = 'read'; app.studyId = null; app.modal = 'welcome'; render(); sync.schedule(); } break;
    case 'setYear': app.year = Number(v); render(); break;
    case 'print': window.print(); break;
    case 'notesTab': app.notesTab = v; app.studyId = null; render(); break;
    case 'newStudy': {
      const c = compute(store.data, 0);
      const r = c.plan?.curRange ? [c.plan.curRange[0], Math.min(c.plan.curRange[1], idx(loc(c.plan.curRange[0]).b, loc(c.plan.curRange[0]).c, verseCount(loc(c.plan.curRange[0]).b, loc(c.plan.curRange[0]).c)))] : [0, idx(0, 1, verseCount(0, 1))];
      app.picker = { mode: 'study', rows: [r], title: '' }; app.modal = 'picker'; render(); break;
    }
    case 'pickPericope': app.picker.rows = [[Number(b.dataset.s), Number(b.dataset.e)]]; app.picker.title = b.dataset.t || ''; render(); break;
    case 'createStudy': {
      const r = app.picker.rows[0], s0 = Math.min(r[0], r[1]), e0 = Math.max(r[0], r[1]), l0 = loc(s0);
      const st = { id: uid(), range: [s0, e0], title: app.picker.title || '', genre: guessGenre(l0.b, l0.c), answers: {}, sermon: false, created: Date.now() };
      store.put('studies', st); app.modal = null; app.picker = null; app.studyId = st.id; app.view = 'notes'; render(); window.scrollTo(0, 0); break;
    }
    case 'openStudy': app.studyId = b.dataset.id; render(); window.scrollTo(0, 0); break;
    case 'closeStudy': app.studyId = null; render(); break;
    case 'delStudy': if (confirm(L().delStudyConfirm)) { store.remove('studies', b.dataset.id); app.studyId = null; render(); } break;
    case 'addPrayer': { const el = $('#prayerIn'); const txt = (el.value || '').trim(); if (txt) { store.put('prayers', { id: uid(), text: txt, created: Date.now(), answeredAt: 0 }); render(); } break; }
    case 'togglePrayer': { const p = store.data.prayers[b.dataset.id]; if (p) { p.answeredAt = p.answeredAt ? 0 : Date.now(); store.put('prayers', p); render(); } break; }
    case 'delPrayer': if (confirm(L().delConfirm)) { store.remove('prayers', b.dataset.id); render(); } break;
    case 'wPlan': welcomePlan = v; document.querySelectorAll('[data-act="wPlan"]').forEach(x => x.classList.toggle('on', x === b)); break;
    case 'welcomeGo': {
      const n = Math.max(1, Math.min(600, Number($('#wGoal').value) || 30));
      store.setGoal(n); if (welcomePlan) store.setPlan(welcomePlan);
      app.modal = null; render(); break;
    }
  }
});
document.addEventListener('change', e => {
  const s = e.target.closest('select[data-part]'); if (!s || !app.picker) return;
  readManualInputs();
  const i = Number(s.dataset.row), w = Number(s.dataset.which), cur = loc(app.picker.rows[i][w]);
  let { b, c, v } = cur;
  if (s.dataset.part === 'b') { b = Number(s.value); c = 1; v = w === 0 ? 1 : verseCount(b, 1); }
  if (s.dataset.part === 'c') { c = Number(s.value); v = w === 0 ? 1 : verseCount(b, c); }
  if (s.dataset.part === 'v') v = Number(s.value);
  app.picker.rows[i][w] = idx(b, c, v);
  if (app.picker.mode === 'study') app.picker.title = '';
  if (w === 0 && app.picker.rows[i][1] < app.picker.rows[i][0]) app.picker.rows[i][1] = idx(b, c, verseCount(b, c));
  render();
});
document.addEventListener('input', e => {
  const ta = e.target.closest('textarea[data-study]'); if (!ta) return;
  const st = store.data.studies[ta.dataset.study]; if (!st) return;
  st.answers = st.answers || {}; st.answers[ta.dataset.q] = ta.value;
  store.put('studies', st, true);
});
document.addEventListener('change', e => {
  if (e.target.id === 'periFile' && e.target.files[0]) {
    e.target.files[0].text().then(txt => {
      try {
        const j = JSON.parse(txt);
        if (j.type !== 'bible-diary-pericope-titles' || !j.titles) throw new Error();
        store.data.periTitles = j.titles; store.data.periTitlesAt = Date.now(); store.save(); render();
      } catch { const m = $('#periMsg'); if (m) m.textContent = L().periBad; }
    });
    return;
  }
  const ta = e.target.closest('textarea[data-study]');
  if (ta) { const st = store.data.studies[ta.dataset.study], card = $('#studyCard'); if (st && card) card.innerHTML = `<h2>${L().card}</h2>${studyCard(st)}`; return; }
  const g = e.target.closest('select[data-studygenre]');
  if (g) { const st = store.data.studies[g.dataset.studygenre]; st.genre = g.value; store.put('studies', st); render(); return; }
  const sm = e.target.closest('input[data-studysermon]');
  if (sm) { const st = store.data.studies[sm.dataset.studysermon]; st.sermon = sm.checked; store.put('studies', st, true); }
});
// a tap refreshes an expired Google token without a separate prompt
document.addEventListener('pointerdown', () => { if (sync.state.connected && !sync.hasToken()) sync.tapRefresh(); }, true);
window.addEventListener('online', () => sync.syncNow());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { render(); if (sync.hasToken()) sync.syncNow(); } });

// ---------- boot ----------
store.load();
sync.load();
store.onChange(() => sync.schedule());
sync.onChange(() => { const a = document.activeElement; if (!app.modal && !(a && /TEXTAREA|INPUT|SELECT/.test(a.tagName))) render(); });
store.onQuiet(() => sync.schedule());
if (!store.data.settings.goals.length && !store.sessionList().length) app.modal = 'welcome';
render();
setInterval(tick, 1000);
const waitGis = setInterval(() => { if (sync.available()) { clearInterval(waitGis); sync.initClient(); if (sync.state.connected) sync.setStatus('needTap'); } }, 300);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js');
