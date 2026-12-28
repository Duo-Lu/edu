import { h, $, $$, load, toast, today, plural, fmt, addDays, between, long, rich } from './ui.js';
import * as store from './store.js';
import { doc, patch, patchSoon, canEdit } from './store.js';
import * as P from './plan.js';
import * as V from './views.js';
import * as ai from './ai.js';
import { labForm, mountLab } from './labs.js';
import * as desktop from './desk.js';

// Use the visitor's own Calibri only when the browser gives its letters the right width. Some browsers on Linux do not, and then text is unreadable.
{ const c = document.createElement('canvas').getContext('2d'); c.font = '18px Calibri, monospace'; const w = c.measureText('expensive 6.').width / 18; document.documentElement.classList.toggle('calibri', Math.abs(w / 5.034 - 1) < .03) }

const view = $('#view'), live = V.live, knobs = {};
let cards = [], route = '';

/* ---------- pages by address ---------- */
const NAV = [['today', 'Today'], ['schedule', 'Schedule'], ['assignments', 'Assignments'], ['review', 'Review'], ['labs', 'Labs'], ['news', 'News'], ['progress', 'Progress'], ['setup', 'Setup']];
const group = r => /^(schedule|month|week-|lesson-|quiz-)/.test(r) ? 'schedule' : /^(hw\d|assignments|check-)/.test(r) ? 'assignments' : /^lab/.test(r) ? 'labs' : r === 'placement' ? 'today' : r;

async function page(r) {
  let m;
  if ((m = r.match(/^(?:lesson|quiz)-(.+)$/)) && P.C.lesson[m[1]]) { const d = await load(`data/lessons/${m[1]}.json`); return [V.lessonPage(P.C.lesson[m[1]], d), P.C.lesson[m[1]].title, r.startsWith('quiz') ? 's-quiz' : null] }
  if ((m = r.match(/^week-(\d+)$/)) && P.C.weeks[m[1] - 1]) return [V.weekPage(+m[1]), 'Week ' + m[1]];
  if ((m = r.match(/^(hw\d)(?:-s\d+)?$/)) && P.C.hw.find(a => a.id === m[1])) { const a = P.C.hw.find(a => a.id === m[1]); return [V.hwPage(a), a.title, r.includes('-s') ? r : null] }
  if ((m = r.match(/^check-(\w+)$/)) && P.C.units.find(u => u.id === m[1])) { const c = await load('data/checkpoints.json'); return [V.checkPage(P.C.units.find(u => u.id === m[1]), c.find(x => x.unit === m[1])), 'Checkpoint'] }
  if ((m = r.match(/^lab-(\w+)$/)) && P.C.labs.find(l => l.id === m[1])) { const l = P.C.labs.find(x => x.id === m[1]); return [h`<section class="band head"><p class="crumb"><a href="#labs">Labs</a></p><h1 tabindex="-1">${l.title}</h1><p class="say">${l.ask}</p></section><section class="band paper">${labForm(l.id)}<p>Used in ${l.lessons.map((x, i) => h`${i ? ', ' : ''}<a href="#lesson-${x}">${P.C.lesson[x].title}</a>`)}.</p></section>`, l.title] }
  if (r === 'placement') return [V.placementPage(await load('data/placement.json')), 'What do you know already?'];
  if (r === 'schedule') return [V.schedulePage(), 'Schedule'];
  if (r === 'month') return [V.monthPage(), 'Schedule'];
  if (r === 'assignments') return [V.hwList(), 'Assignments'];
  if (r === 'review') return [V.reviewPage(cards), 'Review'];
  if (r === 'labs') return [h`<section class="band head"><h1 tabindex="-1">Labs</h1><p class="say">Small calculators for the ideas that are easier to feel than to read. Guess first, then move one number at a time.</p></section><section class="band paper">${P.C.labs.map(l => h`<article class="week lab-row"><div class="when"><span>${P.C.units.find(u => u.id === l.unit).name}</span></div><div><h3><a href="#lab-${l.id}">${l.title}</a></h3><p>${l.ask}</p></div></article>`)}</section>`, 'Labs'];
  if (r === 'news') return [V.newsPage(), 'News'];
  if (r === 'progress') return [V.progressPage(cards), 'Progress'];
  if (r === 'setup') return [V.setupPage(), 'Setup'];
  if (r === 'about') return [V.aboutPage(), 'About'];
  return [V.todayPage(cards), 'Today'];
}

let turn = 0, byLink = false, later = false, pressed = 0, composing = false;
const scrolls = {};
// Where the keyboard goes when the pressed button is gone or switched off after its action.
const AFTER = { pick: d => `why-${d.x}-${d.i}`, step: () => 'worked-answer', reveal: d => `good-${d.x}-${d.i}`, check: d => `open-${d.x}-${d.i}`, letter: d => 'out-week-' + d.x, report: d => 'out-' + d.x, deal: () => 'front', flip: () => 'back', grade: () => 'front', again: () => 'quizbox' };
const place = w => w.id ? document.getElementById(w.id) : w.d.do ? $$(`[data-do="${w.d.do}"]`, view).find(e => e.dataset.x === w.d.x && e.dataset.i === w.d.i) : w.href && $$('a', view).find(a => a.getAttribute('href') === w.href);
const name = d => (d.closest('[id]')?.id || '') + '|' + $('summary', d)?.textContent;

async function show(fresh) {
  const my = ++turn, r = location.hash.slice(1) || 'today';
  const [markup, title, to] = await page(r).catch(() => [h`<section class="band head"><h1 tabindex="-1">This page did not load</h1><p class="say">Check your connection, then try again.</p><div class="row"><button data-do="reload">Try again</button></div></section>`]);
  if (my !== turn) return;
  const first = !route, moved = fresh || r !== route, a = document.activeElement, y = scrollY;
  const was = !moved && view.contains(a) ? { id: a.id, d: { ...a.dataset }, href: a.getAttribute('href'), sel: a.selectionStart } : null;
  const open = moved ? [] : $$('details', view).map(d => [name(d), d.open]), tall = moved ? [] : $$('textarea[style]', view).map(x => [x.id, x.style.height]);
  view.innerHTML = String(markup); route = r; later = false; if (store.store.web) document.title = title && r !== 'today' ? `${title} | From tokens to agents` : 'From tokens to agents';
  $$('#nav a').forEach(a => a.hash === '#' + group(r) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $$('.lab', view).forEach(el => mountLab(el, knobs[el.dataset.lab] ||= {}));
  if (moved) {
    const el = to && document.getElementById(to), back = !byLink && !first && scrolls[r];      // Back returns to the place you left
    if (back) scrollTo(0, back); else if (el) el.scrollIntoView(); else scrollTo(0, 0);
    if (!first) (el || $('h1', view))?.focus?.({ preventScroll: true });
    byLink = false; const tab = $('#nav [aria-current]'); if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - 60;
    return;
  }
  const now = Object.fromEntries(open); $$('details', view).forEach(d => { const k = name(d); if (k in now) d.open = now[k] });
  tall.forEach(([id, v]) => { const x = document.getElementById(id); if (x) x.style.height = v });
  scrollTo(0, y); if (!was) return;
  let el = place(was); if (!el || el.disabled) el = document.getElementById(was.id === 'askgo' ? 'chat' : AFTER[was.d.do]?.(was.d)) || $('h1', view);
  el.focus({ preventScroll: true }); try { if (was.sel != null && el.id === was.id) el.setSelectionRange(was.sel, was.sel) } catch { }
}
const redraw = () => show(false);

// A redraw replaces every button and field, so it waits while somebody types or holds a button down.
// Nobody types in a tab without the focus, so a second tab can follow at once.
const typing = () => document.hasFocus() && /^(TEXTAREA|INPUT)$/.test(document.activeElement?.tagName) && !/checkbox|range|file/.test(document.activeElement.type);
const hands = () => typing() || composing || Date.now() - pressed < 15000;
const redrawIdle = () => hands() ? (later = true) : redraw();
const catchUp = () => setTimeout(() => { if (later && !hands()) redraw() }, 60);
addEventListener('focusout', catchUp);
addEventListener('pointerdown', () => pressed = Date.now(), true);
for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => { pressed = 0; catchUp() }, true);
addEventListener('compositionstart', () => composing = true); addEventListener('compositionend', () => { composing = false; sync() });
addEventListener('scroll', () => { if (route === (location.hash.slice(1) || 'today')) scrolls[route] = scrollY }, { passive: true });
try { history.scrollRestoration = 'manual' } catch { }

// The field with the cursor is not redrawn, so text from another device is put in directly.
function sync() {
  const el = document.activeElement, d = el?.dataset; if (composing || !d) return;
  const v = d.note ? doc('note-' + d.note).text : d.ans ? answer(d.ans, d.i).text : d.newsnote ? (doc('news').m || {})[d.newsnote]?.note : undefined;
  if (v === undefined || v === el.value) return;
  const at = el.selectionStart, to = v.startsWith(el.value.slice(0, at)) ? at : Math.max(0, v.length - (el.value.length - at));
  el.value = v; el.setSelectionRange(to, to);
}

function status() {
  const s = store.store.status, el = $('#save');
  el.textContent = { local: store.store.web ? '' : 'Saved in this browser only', error: 'Your last change is not saved', lost: 'Cannot reach your saved progress', slow: 'Cannot reach your saved progress', none: 'This browser does not allow saving', loading: 'Loading your progress…', cached: 'Connecting…' }[s] || '';
  if (s === 'error' || s === 'lost') { const a = document.createElement('a'); a.href = '#setup'; a.dataset.do = 'retry'; a.textContent = 'try again'; el.append(': ', a) }
  el.hidden = !el.textContent;
}

/* ---------- actions ---------- */
const tooShort = s => s.split(/\s+/).length < 8 && s.length < 40;      // Chinese and Japanese have no spaces
const answer = (key, i) => (doc('ans-' + key).a || {})[i] || {};
const question = async (key, i) => key.startsWith('check-') ? (await load('data/checkpoints.json')).find(c => 'check-' + c.unit === key).questions[i] : (await load(`data/lessons/${key}.json`)).explain[i];
const setAnswer = (key, i, v, quiet) => patch('ans-' + key, { a: { [i]: v } }, quiet);

async function weekFacts(n) {
  const w = P.C.weeks[n - 1], ts = P.weekTasks(+n).filter(x => !P.skipped(x.id)), facts = [`Week ${n} of 16: ${w.title}. Goal: ${w.goal}`, `Done: ${ts.filter(x => P.isDone(x.id)).map(x => x.title).join('; ') || 'nothing'}`, `Not done: ${ts.filter(x => !P.isDone(x.id)).map(x => x.title).join('; ') || 'nothing'}`];
  for (const l of P.C.lessons.filter(l => l.week === +n)) {
    const d = await load(`data/lessons/${l.id}.json`), q = P.quizOf(l.id);
    facts.push(`Quiz "${l.title}": ${q ? `${q.last} of 6. Wrong: ${d.quiz.filter((x, i) => q.picks[i] !== x.answer).map(x => x.q).join(' | ') || 'none'}` : 'not taken'}`);
    d.explain.forEach((x, i) => { const a = answer(l.id, i); if (a.text) facts.push(`Explained "${x.prompt}": points missed: ${a.pts ? x.points.filter((_, j) => !a.pts[j]).join(' | ') || 'none' : 'not checked'}`) });
    if (doc('note-' + l.id).text) facts.push(`Notes on "${l.title}": ${doc('note-' + l.id).text.slice(0, 1500)}`);
  }
  facts.push(`Week notes: ${(doc('note-week-' + n).text || 'none').slice(0, 4000)}`);
  return facts.join('\n');
}
const OFFLINE = 'The course text did not load. Check your connection, then try again.';
// The text may still be loading when the button is pressed, so the clipboard gets a promise. Safari needs that.
async function copyFor(p) {
  const say = () => toast('Copied. Now paste it into Claude, ChatGPT or another AI chat.');
  try {
    if (window.ClipboardItem && navigator.clipboard.write) try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': p.then(x => new Blob([x], { type: 'text/plain' })) })]); return say() } catch { }
    await navigator.clipboard.writeText(await p); say();
  } catch { toast(await p.then(() => 'Copying is blocked in this browser.', () => OFFLINE)) }
}
const lessonNotes = async id => { const d = await load(`data/lessons/${id}.json`); return [P.C.lesson[id].title, d.can, ...d.ideas.map(x => `${x.name}: ${x.plain} ${x.formula || ''} ${x.example || ''}`), `Worked example. ${d.worked.setup} ${d.worked.steps.join(' ')} ${d.worked.answer}`, ...d.traps.map(x => `Mistake: ${x.wrong} Truth: ${x.right}`), d.cost, d.fails].join('\n\n') };

const ACT = {
  tick(x) { const on = !P.isDone(x), had = P.chosen(); P.mark(x, on); if (on) toast(x.startsWith('watch-') ? 'Marked. The quiz is next: do it tomorrow, from memory.' : 'Done.', () => { P.mark(x, false); if (!had) patch('plan', { start: null }) }) },
  skip(x) { const a = P.C.hw.find(a => a.id === x), ids = a ? P.hwIds(a).filter(id => !P.isDone(id)) : [x], on = !ids.every(P.skipped), was = ids.filter(P.skipped); P.skip(ids, on); toast(on ? 'Skipped. The plan does not wait for it.' : 'Back in the plan.', () => { P.skip(ids, false); if (was.length) P.skip(was) }) },
  content() { $('h1', view)?.focus() },
  push() { const r = P.pushBack(); if (r) toast(`Moved back by ${plural(r.weeks, 'week')}. The course now ends on ${fmt(P.endDate())}.`, r.undo) },
  break(x) { const u = P.takeBreak(+x); toast(`Break added. The course now ends on ${fmt(P.endDate())}.`, u) },
  unbreak() { const old = P.pauses(); patch('plan', { pauses: old.slice(0, -1) }); toast('Break removed.', () => patch('plan', { pauses: old })) },
  start(x) { const d = x || $('#start').value; if (!d || Math.abs(between(today(), d)) > 730) return toast('Choose a date first, with the year in four digits.'); live.start = null; const first = !P.chosen(), u = P.setStart(d); toast(`Week 1 starts on ${long(P.startDate())}.`, first ? null : u); if (first) { if (store.store.web) navigator.storage?.persist?.().catch?.(() => { }); if (route === 'today') show(true) } },
  month(x) { live.month = x; live.day = null; redraw() },
  day(x, el) { if (el.classList.contains('out')) live.month = x.slice(0, 7) + '-01'; live.day = live.day === x ? null : x; redraw() },
  alllate() { live.late = true; redraw() },
  jump(x) { const el = document.getElementById(x); if (!el) return; el.tabIndex = -1; el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }) },
  step(x) { live.steps[x] = (live.steps[x] || 0) + 1; redraw() },
  async pick(key, el) {
    const i = +el.dataset.i, picks = Array.from(P.picksOf(key), x => x ?? null); if (picks[i] != null) return; while (picks.length < i) picks.push(null); picks[i] = +el.dataset.j;
    const qs = key === 'placement' ? (await load('data/placement.json')).quiz : (await load(`data/lessons/${key}.json`)).quiz;
    if (qs.every((_, k) => picks[k] != null)) {
      const n = qs.filter((q, k) => picks[k] === q.answer).length, old = P.quizOf(key);
      patch('quiz', { r: { [key]: { last: n, best: Math.max(n, old?.best || 0), n: (old?.n || 0) + 1, at: new Date().toISOString(), picks } }, d: { [key]: null } }, true);
      P.mark(key === 'placement' ? 'warm-placement' : 'quiz-' + key);
    } else store.patchSoon('quiz', { d: { [key]: picks } });
    redraw();
  },
  again(key) { patch('quiz', { d: { [key]: [] } }, true); redraw().then(() => $('#quizbox')?.scrollIntoView()) },
  reveal(key, el) { live.open[`${key}-${el.dataset.i}`] = true; setAnswer(key, el.dataset.i, { seen: true, of: answer(key, el.dataset.i).of || null }, true); question(key, el.dataset.i).then(q => { setAnswer(key, el.dataset.i, { of: q.points.length, pts: answer(key, el.dataset.i).pts || {} }) }) },
  async check(key, el) {
    const i = el.dataset.i, id = `${key}-${i}`, text = ($('#ans-' + id)?.value || '').trim();
    if (tooShort(text)) { live.err[id] = 'Write at least two sentences first. A rough answer is fine.'; return redraw() }
    live.busy[id] = true; delete live.err[id]; setAnswer(key, i, { text }, true); redraw();
    try {
      const q = await question(key, i), r = await ai.check({ question: q.q || q.prompt, points: q.points, model: q.model, answer: text });
      if (!Array.isArray(r?.covered)) throw { code: 'invalid_json' };
      setAnswer(key, i, { of: q.points.length, pts: Object.fromEntries(q.points.map((_, j) => [j, r.covered[j] === true])), fb: { good: String(r.good || ''), fix: String(r.fix || ''), next: String(r.next || '') }, at: new Date().toISOString() }, true);
    } catch (e) { live.err[id] = ai.why(e) }
    delete live.busy[id]; redrawIdle();
  },
  async letter(n) {
    const key = 'week-' + n;
    live.busy[key] = true; delete live.err[key]; redraw();
    try { const { text } = await ai.weekLetter(await weekFacts(n)); patch('letter-' + key, { text, at: new Date().toISOString() }, true) } catch (e) { live.err[key] = ai.why(e) }
    delete live.busy[key]; redrawIdle();
  },
  // Without a model on the page: the same requests, copied for any AI chat.
  copycheck(key, el) {
    const i = el.dataset.i, id = `${key}-${i}`, text = ($('#ans-' + id)?.value || '').trim(); delete live.err[id];
    if (tooShort(text)) { live.err[id] = 'Write at least two sentences first. A rough answer is fine.'; return redraw() }
    copyFor(question(key, i).then(q => ai.prompt.check({ question: q.q || q.prompt, points: q.points, model: q.model, answer: text }))); redraw();
  },
  copyweek(n) { copyFor(weekFacts(n).then(ai.prompt.week)) },
  copyreport(id) {
    const text = (doc('note-' + id).text || '').trim(); delete live.err[id];
    if (text.length < 80) { live.err[id] = 'Write your report first, at least a short paragraph.'; return redraw() }
    copyFor(Promise.resolve(ai.prompt.report(P.C.hw.find(a => a.id === id), text))); redraw();
  },
  backup() { save(`tokens-to-agents-${today()}.json`, store.backup()) },
  startover() { if (!Object.keys(store.store.data).length || !confirm('Delete all progress and notes in this browser?')) return; const u = store.startOver(); live.card = null; toast('Your progress in this browser is deleted.', u) },
  async report(id) {
    const text = (doc('note-' + id).text || '').trim(); if (text.length < 80) { live.err[id] = 'Write your report first, at least a short paragraph.'; return redraw() }
    live.busy[id] = true; delete live.err[id]; redraw();
    try { const r = await ai.reviewReport(P.C.hw.find(a => a.id === id), text.slice(0, 20000)); patch('letter-' + id, { text: r.text, at: new Date().toISOString() }, true) } catch (e) { live.err[id] = ai.why(e) }
    delete live.busy[id]; redrawIdle();
  },
  clearchat(x) { const old = doc('chat-' + x).turns; patch('chat-' + x, { turns: [] }); toast('Conversation cleared.', () => patch('chat-' + x, { turns: old })) },
  deal() { const d = P.dueCards(cards); live.card = d.length ? { id: d[0].id, shown: false } : null; redraw() },
  flip() { if (live.card) { live.card.shown = true; redraw() } },
  grade(g) {
    const id = live.card?.id; if (!id || !live.card.shown) return; P.answerCard(id, +g);
    const d = P.dueCards(cards), rest = d.filter(c => c.id !== id), nxt = rest[0] || d[0];
    if (!+g) { const i = cards.findIndex(c => c.id === id); cards.push(...cards.splice(i, 1)) }      // forgotten cards come back at the end
    live.card = nxt ? { id: nxt.id, shown: false } : null; redraw();
  },
  async getnews() {
    live.busy.news = true; delete live.err.news; redraw();
    try {
      const now = today(), last = V.allNews()[0]?.date, since = last && last > addDays(now, -14) && last < now ? last : addDays(now, -7), names = P.C.topics.map(x => x.name);
      const r = await ai.news(since, now, names), items = (Array.isArray(r) ? r : []).filter(x => x && x.title && names.includes(x.topic)).slice(0, 10).map(x => ({ topic: x.topic, title: String(x.title), date: String(x.date || ''), what: String(x.what || ''), why: String(x.why || ''), url: /^https?:\/\//.test(x.url) ? x.url : '' }));
      if (!items.length) throw { code: 'invalid_json' };
      const at = new Date().toISOString(), id = `${now}-${at.slice(11, 19)}`, keep = Object.keys(doc('news').d || {}).sort().slice(-19);      // one document holds about 20 digests
      patch('news', { d: { ...Object.fromEntries(Object.keys(doc('news').d || {}).filter(k => !keep.includes(k)).map(k => [k, null])), [id]: { items, at } } }, true); live.news = id;
    } catch (e) { live.err.news = ai.why(e) }
    delete live.busy.news; if (location.hash === '#news') redrawIdle();
  },
  oldnews(x) { live.news = x; redraw(); scrollTo(0, 0) },
  ics() { save('tokens-to-agents.ics', V.ics($('#time').value || '19:00')) },
  async export() {
    const D = store.store.data, L = ['# From tokens to agents: my notes', '', `Saved ${long(today())}`], add = (k, title) => { if (D['note-' + k]?.text) L.push('', '### ' + title, '', D['note-' + k].text) };
    for (const w of P.C.weeks) {
      L.push('', `## Week ${w.week}: ${w.title}`);
      for (const l of P.C.lessons.filter(l => l.week === w.week)) { const q = P.quizOf(l.id); if (q) L.push('', `Quiz, ${l.title}: ${q.last} of 6`); add('guess-' + l.id, l.title + ': guesses'); add(l.id, l.title); const A = D['ans-' + l.id]?.a; if (A) { const d = await load(`data/lessons/${l.id}.json`); d.explain.forEach((x, i) => A[i]?.text && L.push('', '**' + x.prompt + '**', '', A[i].text)) } }
      add('week-' + w.week, 'Week notes');
    }
    L.push('', '## Assignments');
    for (const a of P.C.hw) { const g = Object.values(D['ans-' + a.id]?.self || {}).reduce((n, x) => n + Number(x || 0), 0); const of = a.rubric.reduce((n, r, i) => n + ((D['ans-' + a.id]?.self?.[i] ?? '') === '' ? 0 : r.points), 0); if (g) L.push('', `My own grade, ${a.title}: ${g} of ${of}`); add(a.id, 'Report: ' + a.title) }
    L.push('', '## Checkpoints');
    for (const c of await load('data/checkpoints.json')) { const A = D['ans-check-' + c.unit]?.a, r = V.checkScore(c.unit); if (!A) continue; L.push('', `### ${c.title}${r.all ? `: ${r.got} of ${r.all} points` : ''}`); c.questions.forEach((x, i) => A[i]?.text && L.push('', '**' + (x.q || x.prompt) + '**', '', A[i].text)) }
    const N = Object.entries(D.news?.m || {}).filter(([, x]) => x?.on); if (N.length) L.push('', '## News that changes my work', '', ...N.map(([k, x]) => `- ${k.slice(0, 10)}, ${x.title || 'item'}: ${x.note || ''}`));
    save('my-course-notes.md', L.join('\n') + '\n');
  },
  copy(_, el) { navigator.clipboard.writeText($('pre', el.parentElement).textContent).then(() => toast('Copied.'), () => toast('Copying is blocked here. Select the text instead.')) },
  async install() { const r = await desktop.install(); if (r === 'failed' || r === 'unavailable') toast('It could not be installed here. Try from the Claude desktop app.'); redraw() },
  async allow() { const r = await desktop.allow(); if (r !== 'granted') toast('Notifications are still off.'); redraw() },
  retry() { store.retry() }, reload() { show(true) },
};
async function save(filename, data) {
  const dl = await window.claude?.use?.('downloads').catch(() => null);
  try {
    if (dl) await dl.save({ filename, data });
    else if (window.top !== window) throw 0;
    else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = filename; a.click() }
  } catch (e) { if (e?.code !== 'declined') toast('This view cannot save files. Open the page in a browser and try again.') }
}

document.addEventListener('click', e => { const el = e.target.closest('[data-do]'), a = e.target.closest('a[href^="#"]'); if (a && !el && a.hash !== location.hash && !e.metaKey && !e.ctrlKey) byLink = true; if (el && !el.disabled) { e.preventDefault(); Promise.resolve(ACT[el.dataset.do]?.(el.dataset.x, el)).catch(() => toast(OFFLINE)) } });
document.addEventListener('keydown', e => {
  if (e.target.id === 'loadback' && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); return $('#backupfile').click() }
  if (route !== 'review' || typing() || !live.card || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === ' ' && !live.card.shown && !e.target.closest?.('button,a')) { e.preventDefault(); ACT.flip() } else if (live.card.shown && '123'.includes(e.key)) ACT.grade(+e.key - 1);
});
document.addEventListener('input', e => {
  const d = e.target.dataset, v = e.target.value;
  if (d.note) patchSoon('note-' + d.note, { text: v });
  else if (d.ans) patchSoon('ans-' + d.ans, { a: { [d.i]: { text: v } } });
  else if (d.newsnote) patchSoon('news', { m: { [d.newsnote]: { on: true, note: v } } });
  else if (d.self) { patchSoon('ans-' + d.self, { self: { [d.i]: v === '' ? '' : Math.max(0, Math.min(+e.target.max, +v)) } }); $('#selfsum').textContent = $$('[data-self]').reduce((n, x) => n + Math.min(+x.max, +x.value || 0), 0); $('#selfall').textContent = $$('[data-self]').reduce((n, x) => n + (x.value === '' ? 0 : +x.max), 0) || 100 }
  else if (e.target.id === 'askbox') live.draft[e.target.form.dataset.x] = v;
  else if (e.target.id === 'start') live.start = v;
  else if (e.target.id === 'find') { live.find = v; const q = v.trim().toLowerCase(); $('#found').innerHTML = q.length > 1 ? String(V.found(cards, q)) : '' }
});
document.addEventListener('change', e => {
  const d = e.target.dataset;
  if (d.pt) question(d.pt, d.i).then(q => setAnswer(d.pt, d.i, { of: q.points.length, pts: { [d.j]: e.target.checked } }));
  else if (d.news) patch('news', { m: { [d.news]: { on: e.target.checked, title: d.title } } });
  else if (e.target.id === 'backupfile' && e.target.files[0]) {
    const f = e.target.files[0]; e.target.value = '';
    f.text().then(text => { const u = store.restore(text); live.card = null; u ? toast(`Backup loaded. ${plural(Object.values(doc('done').items || {}).filter(Boolean).length, 'item')} done.`, u) : toast('This file is not a backup of this course.') });
  }
  else if (e.target.id === 'time' && e.target.value) { patch('plan', { start: P.startDate(), time: e.target.value }); $('#gcal').href = V.calendarLink(e.target.value) }
});
document.addEventListener('submit', async e => {
  e.preventDefault(); if (e.target.dataset.form !== 'ask') return;
  const id = e.target.dataset.x, q = (live.draft[id] ?? $('#askbox').value).trim(); if (!q || live.talk[id]) return;
  if (!ai.available()) return copyFor(lessonNotes(id).then(n => ai.prompt.talk(n, q)));
  const me = live.talk[id] = { q, text: '' }, old = doc('chat-' + id).turns || []; live.draft[id] = ''; delete live.err['chat-' + id]; redraw();
  try {
    const notes = await lessonNotes(id);
    const r = await ai.talk(notes, [...old, { role: 'user', content: q }], { onText: ({ text }) => { me.text = text; const out = route === 'lesson-' + id || route === 'quiz-' + id ? $('#talking') : null; if (out) out.innerHTML = String(rich(text)) } });
    patch('chat-' + id, { turns: [...(doc('chat-' + id).turns || []), { role: 'user', content: q }, { role: 'assistant', content: r.text }].slice(-30) }, true);
  } catch (x) { live.draft[id] = [q, live.draft[id]].filter(Boolean).join('\n'); live.err['chat-' + id] = ai.why(x) }
  delete live.talk[id]; if (document.activeElement?.id === 'askbox' && !composing) redraw(); else redrawIdle();      // the question box keeps its text, so it can be redrawn
});

/* ---------- start ---------- */
const boot = async prev => {
  Object.assign(live, prev?.live || {}, { busy: {}, err: {}, talk: {} }); Object.assign(knobs, prev?.knobs || {});
  $('#nav').innerHTML = String(h`${NAV.map(([k, n]) => h`<a href="#${k}">${n}</a>`)}`);
  try {
    const [c, k] = await Promise.all([load('data/course.json'), load('data/cards.json')]); P.setCourse(c); cards = k; $$('[data-repo]').forEach(a => a.href = c.repo + a.dataset.repo);
  } catch { view.innerHTML = '<section class="band head"><h1>The course did not load</h1><p class="say">Check your connection, then reload the page.</p></section>'; return }
  store.onChange(w => { status(); sync(); if (w === 'moved') toast('Your progress from this browser is now in your account.'); redrawIdle() });
  status(); await show(); store.start(); ai.ready.then(ok => ok && redrawIdle()); desktop.start(redrawIdle);
  addEventListener('hashchange', () => show());
  // At midnight, and when the reader comes back, "today" may have changed.
  let d = today(); setInterval(() => { if (today() !== d) { d = today(); redrawIdle() } }, 60000);
};
const hot = window.claude?.hot; hot?.snapshot?.(() => ({ live: { ...live, busy: {}, err: {}, talk: {}, draft: { ...Object.fromEntries(Object.entries(live.talk).map(([k, x]) => [k, x.q])), ...Object.fromEntries(Object.entries(live.draft).filter(x => x[1])) } }, knobs }));
hot?.ready ? hot.ready(boot) : boot(hot?.data);
window.__app = { P, store, live };
