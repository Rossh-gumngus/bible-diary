import { T, fmt } from './i18n.js';
import { store, compute, todayKey, dayKey, addDays, uid } from './store.js';
import { sync } from './sync.js';
import { V, TOTAL, PLANS, idx, loc, bookName, refText, chapterCount, verseCount, mergeRanges } from './bible.js';

const $ = s => document.querySelector(s);
const app = { view: 'read', modal: null, picker: null };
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
    <nav class="nav" aria-label="nav">${tab('read', t.navRead)}${tab('stats', t.navStats)}${tab('history', t.navHistory)}${tab('settings', t.navSettings)}</nav>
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
    ${box(t.statPace, 'ruby', row(t.perChapter, c.secPerChapter ? (c.secPerChapter / 60).toFixed(1) : t.none) + row(t.planLeft, c.planLeftSec ? dur(c.planLeftSec) : t.none))}
  </div>
  <section class="card"><h2 class="h2">${t.calendar}</h2><div class="calgrid">${cells}</div></section>
  <section class="card"><h2 class="h2">${t.booksTitle}</h2><div class="books">${books}</div>
  ${lang() === 'ru' ? `<p class="note">${t.psalmNote} ${t.canonNote}</p>` : ''}</section>`;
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
  if (w === 0 && app.picker.rows[i][1] < app.picker.rows[i][0]) app.picker.rows[i][1] = idx(b, c, verseCount(b, c));
  render();
});
// a tap refreshes an expired Google token without a separate prompt
document.addEventListener('pointerdown', () => { if (sync.state.connected && !sync.hasToken()) sync.tapRefresh(); }, true);
window.addEventListener('online', () => sync.syncNow());
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { render(); if (sync.hasToken()) sync.syncNow(); } });

// ---------- boot ----------
store.load();
sync.load();
store.onChange(() => sync.schedule());
sync.onChange(() => { if (!app.modal) render(); });
if (!store.data.settings.goals.length && !store.sessionList().length) app.modal = 'welcome';
render();
setInterval(tick, 1000);
const waitGis = setInterval(() => { if (sync.available()) { clearInterval(waitGis); sync.initClient(); if (sync.state.connected) sync.setStatus('needTap'); } }, 300);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js');
