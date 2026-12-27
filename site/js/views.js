// Every page of the app, as functions that return markup. Clicks are handled in main.js through data-do.
import { h, t, paras, rich, today, fmt, long, dow, mins, plural, addDays, day, iso, between } from './ui.js';
import * as P from './plan.js';
import { store, doc, canEdit } from './store.js';
import * as ai from './ai.js';
import { desk } from './desk.js';

const ext = (url, label, cls = '', id) => h`<a${id ? h` id="${id}"` : ''} class="${cls}" href="${url}" target="_blank" rel="noopener">${label}<span class="sr"> (opens a new tab)</span></a>`;
const unit = id => P.C.units.find(u => u.id === id);
const bar = (part, whole, label) => h`<div class="bar" role="img" aria-label="${label || `${part} of ${whole} done`}"><i style="width:${whole ? 100 * part / whole : 0}%"></i></div>`;
const home = () => store.web ? location.origin + location.pathname : P.C.url;
const mistake = (what, label = 'Report a mistake') => ext(`${P.C.repo}/issues/new?title=${encodeURIComponent('Mistake: ' + what)}&body=${encodeURIComponent('Where: \nWhat is wrong: \nSource that shows it: ')}`, label);
const code = l => l.slides.includes('?trace='), deck = l => code(l) ? 'Lecture notes (code)' : 'Slides';
const off = () => canEdit() ? '' : h` disabled`;
export const live = { open: {}, steps: {}, draft: {}, talk: {}, card: null, month: null, start: null, late: false, busy: {}, err: {} };

/* ---------- pieces used on several pages ---------- */

const VERB = { watch: 'Lecture and guide', quiz: 'Quiz', build: 'Build', review: 'Week review', check: 'Checkpoint', warm: 'Warm-up' };
export function link(x) {
  if (x.type === 'watch') return '#lesson-' + x.ref;
  if (x.type === 'quiz') return '#quiz-' + x.ref;
  if (x.type === 'build') return `#${x.ref}-s${x.n}`;
  if (x.type === 'review') return '#week-' + x.w;
  if (x.type === 'check') return '#check-' + x.ref;
  return x.href;
}
export function task(x, when) {
  const on = P.isDone(x.id), no = P.skipped(x.id), late = when || P.moved(x), l = x.type === 'watch' && P.C.lesson[x.ref], out = l ? (l.video || l.slides) : x.url;
  return h`<li class="task ${on ? 'on' : ''}">
    <button class="tick" id="t-${x.id}" role="checkbox" aria-checked="${String(on)}" aria-label="Done: ${x.title}" data-do="tick" data-x="${x.id}"${off()}></button>
    <div><a class="name" href="${link(x)}">${x.title}</a>
      <span class="meta">${no ? 'Skipped. ' : ''}${VERB[x.type]}, ${mins(x.min)}${late ? h`, planned for ${fmt(P.dateOf(x), { weekday: 'short', month: 'short', day: 'numeric' })}` : ''}</span></div>
    ${out ? ext(out, l && !l.video ? 'Slides' : l ? 'Watch' : 'Open', 'go') : ''}</li>`;
}
const tasks = (a, when) => h`<ul class="tasks">${a.map(x => task(x, when))}</ul>`;

export function strip(key = true) {
  const now = today(), days = [0, 1, 2, 3, 4, 5];
  const cell = (w, d) => {
    const every = P.C.tasks.filter(x => x.w === w && x.d === d), keep = every.filter(x => !P.skipped(x.id)), all = keep.length ? keep : every, n = all.filter(x => P.isDone(x.id)).length, date = P.dateOf(all.find(x => !P.isDone(x.id)) || all[0]);
    const st = !keep.length ? 'next' : n === all.length ? 'done' : date === now ? 'now' : date < now ? 'late' : 'next';
    const say = `${fmt(date, { weekday: 'long', month: 'short', day: 'numeric' })}: ${all.map(x => x.title).join('; ')} (${keep.length ? `${n} of ${all.length} done` : 'skipped'})`;
    return h`<a class="cell ${st}" style="--p:${100 * n / all.length}%;grid-area:${d + 2}/${w}" href="#week-${w}" tabindex="-1" title="${say}" aria-label="${say}"></a>`;
  };
  return h`<div class="strip" role="group" aria-label="The course, one column for each week">
    ${P.C.units.map(u => h`<b style="grid-area:1/${u.from}/2/${u.to + 1}">${u.short}</b>`)}
    ${P.C.weeks.map(w => days.map(d => cell(w.week, d)))}
    ${P.C.weeks.map(w => h`<span style="grid-area:8/${w.week}">${w.week}</span>`)}
  </div>
  ${key && h`<p class="key"><i class="cell done"></i>done <i class="cell now"></i>today <i class="cell late"></i>missed <i class="cell next"></i>ahead. One column is one week, Monday to Saturday.</p>`}`;
}

const notes = (key, label, hint, rows = 6) => h`<label class="field" for="note-${key}">${label}
  <textarea id="note-${key}" data-note="${key}" rows="${rows}" placeholder="${hint}"${off()}>${doc('note-' + key).text || ''}</textarea></label>`;

// An open question: write, then let Claude check it or compare with a good answer yourself.
function open(key, i, q) {
  const id = `${key}-${i}`, a = (doc('ans-' + key).a || {})[i] || {}, seen = live.open[id] || a.seen, pts = a.pts || {}, busy = live.busy[id];
  return h`<div class="open" id="open-${id}" tabindex="-1">
    <label for="ans-${id}">${t(q.q || q.prompt)}</label>
    <textarea id="ans-${id}" data-ans="${key}" data-i="${i}" rows="5" placeholder="Answer from memory, in your own words."${off()}>${a.text || ''}</textarea>
    <div class="row">
      ${ai.available() ? h`<button data-do="check" data-x="${key}" data-i="${i}"${busy ? h` disabled` : off()}>${busy ? 'Checking…' : 'Check my answer'}</button>` : h`<button data-do="copycheck" data-x="${key}" data-i="${i}">Copy for an AI check</button>`}
      ${seen ? '' : h`<button class="quiet" data-do="reveal" data-x="${key}" data-i="${i}">Show a good answer</button>`}
    </div>
    ${live.err[id] ? h`<p class="err" role="alert">${live.err[id]}</p>` : ''}
    ${a.fb ? h`<div class="answer"><p><b>Right:</b> ${t(a.fb.good)}</p>${a.fb.fix ? h`<p><b>Fix:</b> ${t(a.fb.fix)}</p>` : ''}<p><b>Think further:</b> ${t(a.fb.next)}</p></div>` : ''}
    ${seen || a.fb ? h`<fieldset><legend>${a.fb ? 'Points Claude found in your answer. Change a tick if you disagree.' : 'Tick each point that your answer really contains.'}</legend>
      ${q.points.map((p, j) => h`<label class="pt" for="pt-${id}-${j}"><input type="checkbox" id="pt-${id}-${j}" data-pt="${key}" data-i="${i}" data-j="${j}"${pts[j] ? h` checked` : ''}${off()}>${t(p)}</label>`)}</fieldset>` : ''}
    ${seen ? h`<details open><summary id="good-${id}">A good answer</summary>${paras(q.model)}</details>` : ''}
  </div>`;
}

export function quiz(key, qs, done) {
  const picks = P.picksOf(key), n = picks.filter(x => x != null).length;
  const right = qs.filter((q, i) => picks[i] === q.answer).length;
  return h`<div class="quiz" id="quizbox" tabindex="-1" data-key="${key}">
    <ol>${qs.map((q, i) => {
      const p = picks[i], did = p != null;
      return h`<li><p class="q">${t(q.q)}</p><div class="opts">${q.options.map((o, j) =>
        h`<button class="opt ${did && j === q.answer ? 'yes' : did && j === p ? 'no' : ''}" id="q-${key}-${i}-${j}" data-do="pick" data-x="${key}" data-i="${i}" data-j="${j}"${did || !canEdit() ? h` disabled` : ''}>${t(o)}${did && j === q.answer ? h`<em>Right answer</em>` : did && j === p ? h`<em>Your answer</em>` : ''}</button>`)}</div>
        ${did ? h`<p class="whyq" id="why-${key}-${i}" tabindex="-1"><b>${p === q.answer ? 'Correct.' : 'Not this one.'}</b> ${t(q.why)}</p>` : ''}</li>`;
    })}</ol>
    ${n === qs.length ? h`<div class="score"><strong>${right} of ${qs.length}</strong><p>${done(right)}</p><button class="quiet" data-do="again" data-x="${key}">Try the quiz again</button></div>`
      : h`<p class="meta">${n} of ${qs.length} answered. Answer from memory; the reason appears after each choice.</p>`}
  </div>`;
}

/* ---------- Welcome and About ---------- */

const about = () => h`<section class="band paper"><div class="cols"><div><h2>What you will learn</h2>
    <ol class="parts">${P.C.units.map(u => h`<li><h3><a href="#week-${u.from}">${u.title}</a></h3><p>${u.about}</p><p class="meta">Weeks ${u.from} to ${u.to}</p></li>`)}</ol></div>
  <aside><div><h3>A normal week</h3><p>Monday and Wednesday: a lecture, with a study guide.</p><p>Tuesday and Thursday: a quiz from memory, then an hour of building.</p><p>Friday: another hour of building.</p><p>Saturday: one page of notes, and the week's news.</p></div>
    <div><h3>What you need</h3><p>About ${Math.round(P.sum(P.C.tasks.filter(x => x.w)) / 60 / 16)} hours a week, Python, and basic machine learning: what a neural network, a loss and a gradient are.</p>
      <p>To catch up first: ${ext('https://www.3blue1brown.com/topics/neural-networks', 'neural networks in pictures')}, ${ext('https://docs.pytorch.org/tutorials/beginner/basics/intro.html', 'PyTorch basics')}, and ${ext('https://www.youtube.com/watch?v=kCc8FmEb1nY', 'a small GPT built from zero')}.</p></div>
    <div><h3>What it costs</h3><p>The lectures, guides, quizzes, cards and labs are free. Some assignments need a rented GPU or API credit. Each one names its cost first, and has a button to skip it or a part of it.</p></div></aside></div></section>
  <section class="band"><h2>Who made this</h2><p>This is an unofficial study guide. Stanford and CMU did not make it, check it or approve it. The lectures belong to their teachers, and this site only links to them.</p>
    <p>The guides, quizzes and assignment plans were written by Claude, an AI model, from the public slides and handouts, and then checked against them in a second pass. The videos were not watched. If a guide and a lecture disagree, trust the lecture and ${mistake('', 'report the mistake')}.</p>
    <p>If you take one of these courses for credit, follow its own rules about outside material and AI tools, and do not publish your solutions.</p>
    <ul class="read">${P.C.sources.map(f => h`<li>${ext(f.url, f.name)}<span class="meta">${f.term}. ${f.why}</span></li>`)}</ul>
    <h3>Your data</h3><p>${store.web ? 'There is no account and no tracking. Your progress and notes stay in this browser and are never sent anywhere. You can save them as a file in ' : 'Your progress and notes are saved for you alone. You can save them as a file in '}<a href="#setup">Setup</a>.${store.web ? h` GitHub, which hosts this site, ${ext('https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages', 'logs the IP address of visitors for security')}.` : ''}</p></section>`;

const welcomePage = () => { const m = P.nextMonday(); return h`<section class="band hero"><h1 tabindex="-1">From tokens to agents</h1>
    <p class="say">A free 16-week course in how AI models and agents work. It puts public Stanford and CMU lectures in one order and adds a plan for each day, study guides, quizzes and five things to build.</p>
    <div class="row"><label class="field short" for="start">First day<input type="date" id="start" value="${live.start || m}"${off()}></label><button data-do="start"${off()}>Start the course</button><a class="btn quiet" href="#schedule">Look around first</a></div>
    <p class="meta">Weeks begin on Monday. You can change the date later, or take a break.</p>
    ${strip(false)}</section>${about()}` };
export const aboutPage = () => h`<section class="band head"><h1 tabindex="-1">About this course</h1><p class="say">Sixteen weeks from how a language model works to how to trust an agent.</p></section>${about()}`;

/* ---------- Today ---------- */

export function todayPage(cards) {
  if (!P.chosen()) return welcomePage();
  const s = P.status(), due = P.dueCards(cards).length, c = P.coach(due), re = P.retakes();
  const todo = P.C.hw.filter(P.hwOpen).map(a => ({ a, ...P.hwDates(a) })), first = k => (a, b) => a[k] < b[k] ? -1 : 1;
  const nextHw = todo.filter(x => x.release <= s.now).sort(first('due'))[0] || todo.sort(first('release'))[0];      // of the open ones, the one due first
  const nextDay = s.next.length && P.dateOf(s.next[0]), wk = s.week && P.C.weeks[s.week - 1];
  const warmLeft = s.warm.filter(x => !P.isDone(x.id));
  return h`<section class="band hero"><p class="date">${long(s.now)}${s.week && !s.after ? `, week ${s.week} of 16` : ''}</p>
    <h1 tabindex="-1">${c.head}</h1><p class="say">${c.body}</p>
    <div class="row">
      ${c.push ? h`<button data-do="push"${off()}>Move the schedule back</button>` : ''}
      ${s.before && warmLeft.length ? (warmLeft[0].url ? ext(warmLeft[0].url, 'Start the warm-up', 'btn') : h`<a class="btn" href="${warmLeft[0].href}">Start the warm-up</a>`) : ''}
      ${s.before ? h`<a class="btn quiet" href="#setup">Change the start date</a>` : ''}
      ${due ? h`<a class="btn quiet" href="#review">Review ${plural(due, 'card')}</a>` : ''}
    </div>
    ${strip()}</section>
  <section class="band paper"><div class="cols"><div>
    ${s.late.length ? h`<h2>Catch up first</h2>${tasks(live.late ? s.late : s.late.slice(0, 4), true)}${s.late.length > 4 && !live.late ? h`<div class="row"><button class="quiet" data-do="alllate">See all ${s.late.length} open items</button></div>` : ''}` : ''}
    ${s.here.length ? h`<h2>Today</h2>${tasks(s.here)}` : ''}
    ${re.length ? h`<h2>Try again</h2><ul class="tasks">${re.slice(0, 2).map(l => h`<li class="task plain"><div><a class="name" href="#quiz-${l.id}">Quiz: ${l.title}</a><span class="meta">Last score ${P.quizOf(l.id).last} of 6. Read the ideas once more, then retry.</span></div><a class="go" href="#lesson-${l.id}">Ideas</a></li>`)}</ul>` : ''}
    ${s.before || warmLeft.length && s.week < 2 ? h`<h2>Warm-up</h2>${tasks(s.warm)}` : ''}
    ${nextDay && !s.left.length && !s.late.length ? h`<h2>${s.before ? 'First day' : 'Next'}: ${long(nextDay)}</h2>${tasks(P.tasksOn(nextDay))}` : ''}
  </div><aside>
    ${nextHw ? h`<div><h3>${s.now < nextHw.release ? 'Next assignment' : 'Next deadline'}</h3><p><a href="#${nextHw.a.id}">${nextHw.a.title}</a></p>
      <p class="big">${s.now < nextHw.release ? h`opens ${fmt(nextHw.release)}` : between(s.now, nextHw.due) < 0 ? h`late by ${plural(-between(s.now, nextHw.due), 'day')}` : h`${plural(between(s.now, nextHw.due), 'day')} left`}</p>
      ${bar(P.hwDone(nextHw.a), nextHw.a.sessions.length)}<p class="meta">${P.hwDone(nextHw.a)} of ${nextHw.a.sessions.length} sessions done, due ${fmt(nextHw.due, { weekday: 'short', month: 'short', day: 'numeric' })}</p></div>` : ''}
    ${wk ? h`<div><h3>By Saturday</h3><p>${t(wk.goal)}</p><p class="meta">${t(wk.tip)}</p></div>` : ''}
    <div><h3>This week's news</h3><p>${newsLine()}</p></div>
  </aside></div></section>`;
}
const allNews = () => [...(store.news || []), ...Object.entries(doc('news').d || {}).map(([id, v]) => ({ id: 'my-' + id, ...v }))].filter(n => Array.isArray(n.items)).map(n => ({ ...n, date: n.id.replace('my-', '').slice(0, 10) })).filter(n => /^\d{4}-\d\d-\d\d$/.test(n.date)).sort((a, b) => (a.date + (a.at || '')) < (b.date + (b.at || '')) ? 1 : -1);
const newsLine = () => { const n = allNews()[0]; return !n ? h`<a href="#news">Read the news page</a>, about 10 minutes.` : between(n.date, today()) >= 8 && ai.canSearch() ? h`The last digest is from ${fmt(n.date)}. <a href="#news">Get a new one</a>.` : h`<a href="#news">${plural(n.items.length, 'item')} from ${fmt(n.date)}</a>` };

/* ---------- Schedule ---------- */

const range = w => { const a = P.slot(w, 0), b = P.slot(w, 5); return `${fmt(a)} – ${fmt(b, a.slice(0, 7) === b.slice(0, 7) ? { day: 'numeric' } : undefined)}` };
const toggle = on => h`<div class="seg" role="group" aria-label="View"><a href="#schedule"${on === 'weeks' ? h` aria-current="true"` : ''}>Weeks</a><a href="#month"${on === 'month' ? h` aria-current="true"` : ''}>Month</a></div>`;

export function schedulePage() {
  const s = P.status();
  const row = w => {
    const ls = P.C.lessons.filter(l => l.week === w.week), ts = P.weekTasks(w.week), n = ts.filter(x => P.isDone(x.id)).length;
    const hw = P.C.hw.find(a => ts.some(x => x.ref === a.id)), due = P.C.hw.filter(a => a.due === w.week), ck = ts.find(x => x.type === 'check');
    return h`<article class="week ${w.week === s.week && !s.before ? 'cur' : ''}">
      <div class="when"><a href="#week-${w.week}">Week ${w.week}</a><span>${range(w.week)}</span>${bar(n, ts.length)}</div>
      <div><h3><a href="#week-${w.week}">${w.title}</a></h3>
        <ul class="lect">${ls.map(l => h`<li><a href="#lesson-${l.id}">${l.title}</a> <span class="meta">${l.course} ${l.num}, ${mins(l.min)}</span> <span class="links">${l.video ? ext(l.video, 'Video') : ''} ${ext(l.slides, deck(l))}</span></li>`)}
        ${ls.length ? '' : h`<li class="meta">No new lectures. Building week.</li>`}</ul></div>
      <div class="work">${hw ? h`<p><a href="#${hw.id}">${hw.title}</a> <span class="meta">${plural(ts.filter(x => x.ref === hw.id).length, 'session')}</span></p>` : ''}
        ${due.map(a => h`<p class="due">Due ${fmt(P.slot(w.week, 5), { weekday: 'short', month: 'short', day: 'numeric' })}: ${a.title}</p>`)}
        ${ck ? h`<p><a href="#check-${ck.ref}">Checkpoint: ${unit(ck.ref).name}</a></p>` : ''}</div></article>`;
  };
  return h`<section class="band head"><h1 tabindex="-1">Schedule</h1><p class="say">${P.chosen() ? '' : 'Example dates, if you start next Monday: '}${fmt(P.slot(1, 0))} to ${fmt(P.endDate(), { month: 'long', day: 'numeric', year: 'numeric' })}. Two lectures and three build sessions in a normal week, about ${mins(Math.round(P.sum(s.dated) / 16 / 30) * 30)}. Sundays are free.${P.chosen() ? '' : h` <a href="#today">Choose your first day</a>`}</p>${toggle('weeks')}</section>
  ${P.C.units.map(u => h`<section class="band paper unit"><h2>${u.title}</h2><p class="say">${u.about}</p>${P.C.weeks.filter(w => w.unit === u.id).map(row)}</section>`)}`;
}

export function monthPage() {
  const now = today(), first = live.month || (now < P.slot(1, 0) ? P.slot(1, 0) : now).slice(0, 7) + '-01';
  const d0 = day(first), lead = (d0.getDay() + 6) % 7, start = addDays(first, -lead), step = n => { const d = new Date(d0.getFullYear(), d0.getMonth() + n, 1); return iso(d) };
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((d, i, a) => i < 35 || a[35].slice(0, 7) === first.slice(0, 7));
  const sel = live.day && live.day.slice(0, 7) === first.slice(0, 7) ? live.day : null, dues = Object.fromEntries(P.C.hw.map(a => [P.hwDates(a).due, a]));
  return h`<section class="band head"><h1 tabindex="-1">Schedule</h1><p class="say">Choose a day to see its work.</p>${toggle('month')}</section>
  <section class="band paper"><div class="mhead"><button class="quiet" id="m-prev" data-do="month" data-x="${step(-1)}" aria-label="Previous month">←</button><h2>${fmt(first, { month: 'long', year: 'numeric' })}</h2><button class="quiet" id="m-next" data-do="month" data-x="${step(1)}" aria-label="Next month">→</button></div>
    <div class="month">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => h`<span class="wd">${x}</span>`)}
    ${cells.map(d => {
      const a = P.tasksOn(d).filter(x => !P.skipped(x.id)), n = a.filter(x => P.isDone(x.id)).length;
      return h`<button class="mday ${d.slice(0, 7) !== first.slice(0, 7) ? 'out' : ''} ${d === now ? 'now' : ''} ${d === sel ? 'sel' : ''} ${a.length && n === a.length ? 'done' : a.length && d < now ? 'late' : ''}" id="d-${d}" data-do="day" data-x="${d}" aria-label="${long(d)}, ${plural(a.length, 'item')}">
        <b>${Number(d.slice(8))}</b>${a.map(x => h`<span class="${x.type} ${P.isDone(x.id) ? 'on' : ''}">${x.short || x.title}</span>`)}${dues[d] ? h`<span class="due">Due: ${dues[d].title}</span>` : ''}</button>`;
    })}</div>
    ${sel ? h`<h2>${long(sel)}</h2>${P.tasksOn(sel).length ? tasks(P.tasksOn(sel)) : h`<p>No work planned.</p>`}` : ''}</section>`;
}

export function weekPage(n) {
  const w = P.C.weeks[n - 1], ts = P.weekTasks(n), days = [0, 1, 2, 3, 4, 5], key = 'week-' + n, letter = doc('letter-' + key);
  return h`<section class="band head"><p class="crumb"><a href="#schedule">Schedule</a></p><h1 tabindex="-1">Week ${n}: ${w.title}</h1><p class="say">${t(w.goal)}</p><p class="meta">${range(n)}, ${mins(P.sum(ts))} planned</p></section>
  <section class="band paper"><div class="cols"><div><h2>Day by day</h2>
    ${days.map(d => { const a = ts.filter(x => x.d === d); return a.length ? h`<h3 class="dayh">${fmt(P.slot(n, d), { weekday: 'long', month: 'short', day: 'numeric' })}</h3>${tasks(a)}` : '' })}
    <div class="row pager">${n > 1 ? h`<a class="btn quiet" href="#week-${n - 1}">Week ${n - 1}</a>` : ''}${n < 16 ? h`<a class="btn quiet" href="#week-${n + 1}">Week ${n + 1}</a>` : ''}</div>
  </div><aside><div><h3>Study tip</h3><p>${t(w.tip)}</p></div><div><h3>In the news</h3><p>${t(w.news)}</p><p><a href="#news">Open the news page</a></p></div></aside></div></section>
  <section class="band"><h2>Saturday: one page of notes</h2><p class="say">Close the slides and answer these from memory. This page is what you will reread in a year.</p>
    <ol class="asks">${w.ask.map(q => h`<li>${t(q)}</li>`)}</ol>
    ${notes(key, 'Your notes for this week', 'The problem, the main idea, what it costs, when it fails.', 10)}
    <div class="row"><button data-do="tick" data-x="${key}"${off()}>${P.isDone(key) ? 'Week review done. Undo' : 'Mark the week review done'}</button>
      ${ai.available() ? h`<button class="quiet" data-do="letter" data-x="${n}"${live.busy[key] ? h` disabled` : off()}>${live.busy[key] ? 'Writing…' : letter.text ? 'Write a new weekly review' : 'Ask Claude to review my week'}</button>` : h`<button class="quiet" data-do="copyweek" data-x="${n}">Copy my week for an AI review</button>`}</div>
    ${live.err[key] ? h`<p class="err" role="alert">${live.err[key]}</p>` : ''}
    <div id="out-${key}" tabindex="-1">${letter.text ? h`<div class="answer">${rich(letter.text)}</div>` : ''}</div></section>`;
}

/* ---------- Lesson ---------- */

const DO = { focus: 'Focus', watch: 'Follow', skim: 'Skim' };
export function lessonPage(l, d) {
  const i = P.C.lessons.indexOf(l), prev = P.C.lessons[i - 1], next = P.C.lessons[i + 1], w = 'watch-' + l.id, shown = live.steps[l.id] ?? 0;
  const lab = P.C.labs.filter(x => x.lessons.includes(l.id)), q = P.quizOf(l.id), verb = l.video ? 'watched' : 'read';
  const turns = doc('chat-' + l.id).turns || [], talk = live.talk[l.id], date = P.slot(l.week, P.C.byId[w].d);
  const secs = [['before', 'Prepare'], ['watch', l.video ? 'Watch' : 'Read'], ['ideas', 'Ideas'], ['example', 'Example'], ['quiz', 'Quiz'], ['explain', 'Explain'], ['notes', 'Notes'], ['ask', 'Ask']];
  return h`<section class="band head"><p class="crumb"><a href="#week-${l.week}">Week ${l.week}</a>, ${fmt(date, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
    <h1 tabindex="-1">${l.title}</h1><p class="say">${t(d.can)}</p>
    <p class="meta">${l.course} ${l.num}${l.teacher ? `, ${l.teacher}` : ''}, ${mins(l.min)}${l.video ? '' : ' of slides'}. ${l.note}</p>
    <div class="row">${l.video ? ext(l.video, 'Watch the lecture', 'btn') : ''}${ext(l.slides, l.video ? deck(l) : 'Read the slides', l.video ? 'btn quiet' : 'btn')}
      ${(l.more || []).map(m => ext(m.url, m.label, 'btn quiet'))}
      <button class="quiet" data-do="tick" data-x="${w}"${off()}>${P.isDone(w) ? `Marked as ${verb}. Undo` : `Mark as ${verb}`}</button></div></section>
  <div class="lesson"><nav class="secs scroll" aria-label="Lesson sections">${secs.map(([k, n]) => h`<button data-do="jump" data-x="s-${k}">${n}</button>`)}</nav><div>
  <section class="band paper" id="s-before"><h2>Before you ${l.video ? 'watch' : 'read'}</h2>${paras(d.why)}
    ${d.recall ? h`<p class="recall"><b>From an earlier lesson:</b> ${t(d.recall)}</p>` : ''}
    <p>Write a guess for each question. A wrong guess still helps you remember the right answer.</p>
    <ol class="asks">${d.before.map(x => h`<li>${t(x)}</li>`)}</ol>${notes('guess-' + l.id, 'My guesses', '1. … 2. … 3. …', 4)}</section>
  <section class="band paper" id="s-watch"><h2>${l.video ? 'Watch with a plan' : 'Read with a plan'}</h2>
    <p class="meta">The places named below follow the ${P.C.sources.find(s => l.course.endsWith(s.code))?.term} version of the course.${code(l) ? ' These lecture notes are a Python program, and the names below are its functions. Open the notes and search for a name to find its place.' : ''}</p>
    <ul class="watch">${d.watch.map(x => h`<li class="${x.do}"><b>${DO[x.do]}</b><div><strong>${t(x.part)}</strong> <span class="meta">${t(x.at)}</span><p>${t(x.note)}</p></div></li>`)}</ul></section>
  <section class="band paper" id="s-ideas"><h2>The ideas to keep</h2>${d.ideas.map((x, k) => h`<article class="idea" id="idea-${k}"><h3>${t(x.name)}</h3>${paras(x.plain)}
    ${x.formula ? h`<pre class="formula">${x.formula}</pre>` : ''}${x.example ? h`<div class="eg"><b>Example</b>${paras(x.example)}</div>` : ''}<p class="src">Source: ${t(x.src)}</p></article>`)}
    <div class="two"><div><h3>What it costs</h3>${paras(d.cost)}</div><div><h3>When it fails</h3>${paras(d.fails)}</div></div>
    <h3>Common mistakes</h3><dl class="traps">${d.traps.map(x => h`<dt>${t(x.wrong)}</dt><dd>${t(x.right)}</dd>`)}</dl></section>
  <section class="band" id="s-example"><h2>${t(d.worked.title)}</h2>${paras(d.worked.setup)}
    <ol class="steps">${d.worked.steps.slice(0, shown).map(x => h`<li>${t(x)}</li>`)}</ol>
    ${shown < d.worked.steps.length ? h`<p class="meta">Work out the ${shown ? 'next' : 'first'} step on paper before you look.</p><div class="row"><button data-do="step" data-x="${l.id}">Show step ${shown + 1} of ${d.worked.steps.length}</button></div>` : h`<p class="result" id="worked-answer" tabindex="-1">${t(d.worked.answer)}</p>`}
    ${lab.length ? h`<p>Change the numbers yourself: ${lab.map((x, k) => h`${k ? ', ' : ''}<a href="#lab-${x.id}">${x.title}</a>`)}.</p>` : ''}</section>
  <section class="band paper" id="s-quiz"><h2>Quiz</h2>${quiz(l.id, d.quiz, r => r >= 5 ? `Well understood. ${plural(d.cards.length, 'review card')} from this lesson now come back on their own days.` : r === 4 ? 'Good enough to continue. Read the reasons for the two you missed.' : 'Read the ideas again now, then try the quiz again tomorrow. It will appear on your Today page.')}</section>
  <section class="band paper" id="s-explain"><h2>Explain it back</h2><p>If you can explain it in plain words, you understand it. Write without looking.</p>${d.explain.map((x, k) => open(l.id, k, x))}</section>
  <section class="band paper" id="s-notes"><h2>Notes</h2>${notes(l.id, 'Your notes on this lesson', 'What surprised you? What is still unclear?')}
    <h3>Read next</h3><ul class="read">${d.read.map(x => h`<li>${ext(x.url, x.title)}<span class="meta">${t(x.why)}</span></li>`)}</ul></section>
  <section class="band" id="s-ask"><h2>Ask about this lesson</h2>
    ${ai.available() ? h`<div class="chat" id="chat" tabindex="-1" aria-live="polite">${turns.map(m => h`<div class="${m.role}">${m.role === 'user' ? paras(m.content) : rich(m.content)}</div>`)}${talk ? h`<div class="user">${paras(talk.q)}</div><div class="assistant" id="talking">${talk.text ? rich(talk.text) : h`<p>Thinking…</p>`}</div>` : ''}</div>
    <form data-form="ask" data-x="${l.id}"><label class="sr" for="askbox">Your question</label><textarea id="askbox" rows="3" placeholder="For example: why does this need more memory than I expected?">${live.draft[l.id] || ''}</textarea>
      <div class="row"><button id="askgo"${talk ? h` disabled` : ''}>${talk ? 'Thinking…' : 'Ask Claude'}</button>${turns.length && !talk ? h`<button type="button" class="quiet" data-do="clearchat" data-x="${l.id}">Clear the conversation</button>` : ''}</div>${live.err['chat-' + l.id] ? h`<p class="err" id="askerr" role="alert">${live.err['chat-' + l.id]}</p>` : ''}</form>`
      : h`<p>Write a question. The button copies it together with this lesson's notes, so that any AI chat, such as Claude or ChatGPT, can answer it well.</p>
    <form data-form="ask" data-x="${l.id}"><label class="sr" for="askbox">Your question</label><textarea id="askbox" rows="3" placeholder="For example: why does this need more memory than I expected?">${live.draft[l.id] || ''}</textarea>
      <div class="row"><button id="askgo">Copy the question and notes</button></div>${live.err['chat-' + l.id] ? h`<p class="err" id="askerr" role="alert">${live.err['chat-' + l.id]}</p>` : ''}</form>`}
    <p class="meta">Is something in this lesson wrong? ${mistake(l.title)}.</p>
    <div class="row pager">${prev ? h`<a class="btn quiet" href="#lesson-${prev.id}">Back: ${prev.title}</a>` : ''}${next ? h`<a class="btn quiet" href="#lesson-${next.id}">Next: ${next.title}</a>` : ''}</div></section></div></div>`;
}

/* ---------- Assignments ---------- */

export function hwList() {
  return h`<section class="band head"><h1 tabindex="-1">Assignments</h1><p class="say">Five things to build, one for each part of the course. Most of the understanding comes from here. If a week is short, drop a lecture, not a build session.</p></section>
  <section class="band paper">${P.C.hw.map((a, i) => { const x = P.hwDates(a), n = P.hwDone(a); return h`<article class="week"><div class="when"><a href="#${a.id}">Assignment ${i + 1}</a><span>${fmt(x.release)} – ${fmt(x.due)}</span>${bar(n, a.sessions.length)}</div>
    <div><h3><a href="#${a.id}">${a.title}</a></h3><p>${t(a.goal)}</p></div><div class="work"><p>${plural(a.sessions.length, 'session')}, ${mins(a.sessions.reduce((m, s) => m + s.min, 0))}</p><p class="due">Due ${fmt(x.due, { weekday: 'short', month: 'short', day: 'numeric' })}</p></div></article>` })}</section>
  <section class="band paper"><h2>Checkpoints</h2><p class="say">Five open questions at the end of each part, answered from memory.</p>
    ${P.C.units.map(u => { const x = P.C.byId['check-' + u.id], r = checkScore(u.id); return h`<article class="week"><div class="when"><span>${fmt(P.dateOf(x))}</span></div><div><h3><a href="#check-${u.id}">${u.title}</a></h3></div><div class="work"><p>${r.all ? `${r.got} of ${r.all} points` : 'Not taken yet'}</p></div></article>` })}</section>`;
}
export const checkScore = u => { const a = Object.values(doc('ans-check-' + u).a || {}).filter(x => x.pts); return { got: a.reduce((n, x) => n + Object.values(x.pts).filter(Boolean).length, 0), all: a.reduce((n, x) => n + (x.of || 4), 0) } };

// Quick commands that follow each other share one block. A server, a tunnel or a paid run gets its own.
const QUICK = /^(git|cd|mkdir|cp|wget|uv (sync|python|run pytest))\b/, blocks = a => a.reduce((o, c, i) => { i && QUICK.test(c) && QUICK.test(a[i - 1]) ? o[o.length - 1] += '\n' + c : o.push(c); return o }, []);
export function hwPage(a) {
  const x = P.hwDates(a), n = P.hwDone(a), self = doc('ans-' + a.id).self || {}, rep = doc('letter-' + a.id), total = a.rubric.reduce((s, r, i) => s + Number(self[i] || 0), 0), all = a.rubric.reduce((s, r, i) => s + ((self[i] ?? '') === '' ? 0 : r.points), 0) || 100;
  const when = P.C.tasks.filter(k => k.ref === a.id);
  return h`<section class="band head"><p class="crumb"><a href="#assignments">Assignments</a></p><h1 tabindex="-1">${a.title}</h1><p class="say">${t(a.goal)}</p>
    <p class="meta">Opens ${fmt(x.release)}, due ${fmt(x.due, { weekday: 'long', month: 'long', day: 'numeric' })}. ${plural(a.sessions.length, 'session')} of about an hour.</p>
    ${bar(n, a.sessions.length)}${n < a.sessions.length ? h`<div class="row"><button class="quiet" data-do="skip" data-x="${a.id}"${off()}>${P.hwOpen(a) ? 'Skip this assignment' : 'Put it back in the plan'}</button></div>` : ''}</section>
  <section class="band paper"><div class="cols"><div><h2>Why build it</h2>${paras(a.why)}<h3>Do</h3><ul>${a.scope.do.map(k => h`<li>${t(k)}</li>`)}</ul><h3>Leave out</h3><ul>${a.scope.skip.map(k => h`<li>${t(k)}</li>`)}</ul><h3>Links</h3><p class="wrap">${a.links.map(k => ext(k.url, k.label))}</p></div>
    <aside><div><h3>Cost</h3>${paras(a.money)}</div><div><h3>Before you start</h3><ul>${a.need.map(k => h`<li>${t(k)}</li>`)}</ul></div></aside></div></section>
  <section class="band paper"><h2>Sessions</h2>${a.sessions.map((s, i) => { const id = `${a.id}-${i + 1}`, on = P.isDone(id), no = P.skipped(id); return h`<article class="sess ${on ? 'on' : ''}" id="${a.id}-s${i + 1}"><button class="tick" id="t-${id}" role="checkbox" aria-checked="${String(on)}" aria-label="Done: ${s.title}" data-do="tick" data-x="${id}"${off()}></button>
    <div><h3>${i + 1}. ${t(s.title)}</h3><p class="meta">${fmt(P.dateOf(when[i]), { weekday: 'short', month: 'short', day: 'numeric' })}, ${mins(s.min)}${on ? '' : h`. ${no ? 'Skipped. ' : ''}<button class="text" data-do="skip" data-x="${id}"${off()} aria-label="${no ? 'Put back' : 'Skip'}: ${s.title}">${no ? 'Put it back' : 'Skip'}</button>`}</p><ol>${s.do.map(k => h`<li>${t(k)}</li>`)}</ol>
    ${blocks(s.cmd || []).map(c => h`<div class="cmd"><pre>${c}</pre><button class="quiet" data-do="copy">Copy</button></div>`)}<p class="donewhen"><b>Finished when:</b> ${t(s.done)}</p></div></article>` })}</section>
  <section class="band"><h2>If you are stuck</h2>${a.stuck.map(k => h`<details><summary>${t(k.see)}</summary>${paras(k.try)}</details>`)}</section>
  <section class="band paper"><h2>Report</h2><p>Answer with numbers from your own runs.</p><ol class="asks">${a.report.map(k => h`<li>${t(k)}</li>`)}</ol>
    ${notes(a.id, 'Your report', 'Write your answers here, or paste them from your editor.', 12)}
    ${ai.available() ? h`<div class="row"><button data-do="report" data-x="${a.id}"${live.busy[a.id] ? h` disabled` : off()}>${live.busy[a.id] ? 'Reading…' : 'Ask Claude to review my report'}</button></div>` : h`<div class="row"><button data-do="copyreport" data-x="${a.id}">Copy my report for an AI review</button></div>`}
    ${live.err[a.id] ? h`<p class="err" role="alert">${live.err[a.id]}</p>` : ''}<div id="out-${a.id}" tabindex="-1">${rep.text ? h`<div class="answer">${rich(rep.text)}</div>` : ''}</div></section>
  <section class="band paper"><h2>Grade yourself</h2><table class="stack"><thead><tr><th>Part</th><th>Full points if</th><th>Points</th></tr></thead><tbody>
    ${a.rubric.map((r, i) => h`<tr><td>${t(r.item)}</td><td>${t(r.full)}</td><td><label class="sr" for="self-${a.id}-${i}">Points for ${r.item}</label><input class="num" type="number" inputmode="numeric" min="0" max="${r.points}" id="self-${a.id}-${i}" data-self="${a.id}" data-i="${i}" value="${self[i] ?? ''}"${off()}> of ${r.points}</td></tr>`)}</tbody></table>
    <p class="big"><span id="selfsum">${total}</span> of <span id="selfall">${all}</span></p><p class="meta">Leave a row empty if you skipped that part. It then does not count.</p>
    ${a.stretch.length ? h`<h3>If you want more</h3><ul>${a.stretch.map(k => h`<li>${t(k)}</li>`)}</ul>` : ''}
    <p class="meta">Is something on this page wrong or out of date? ${mistake(a.title)}.</p></section>`;
}

/* ---------- Checkpoints and placement ---------- */

export function checkPage(u, c) {
  const id = 'check-' + u.id, r = checkScore(u.id), on = P.isDone(id);
  return h`<section class="band head"><p class="crumb"><a href="#assignments">Assignments</a></p><h1 tabindex="-1">${c.title}</h1><p class="say">Five questions, about 50 minutes, no slides. Write all five answers first. Then check them.</p>
    <p class="meta">Planned for ${fmt(P.dateOf(P.C.byId[id]), { weekday: 'long', month: 'long', day: 'numeric' })}</p></section>
  <section class="band paper"><h2>You are ready to move on when you can</h2><ul>${c.ready.map(x => h`<li>${t(x)}</li>`)}</ul></section>
  <section class="band paper qs">${c.questions.map((q, i) => h`<h2>Question ${i + 1}</h2>${open(id, i, q)}<p class="meta">If this was hard, go back to ${q.lessons.map((l, k) => h`${k ? ', ' : ''}<a href="#lesson-${l}">${P.C.lesson[l]?.title || l}</a>`)}.</p>`)}</section>
  <section class="band"><h2>Result</h2><p class="big">${r.all ? `${r.got} of ${r.all} points` : 'No points yet'}</p><p>${!r.all ? ai.available() ? 'Points appear after you check an answer.' : 'Press “Show a good answer” under each question and tick the points that your answer contains. They are added up here.' : r.got / r.all >= .7 ? 'Strong enough to continue.' : 'Reread the lessons under the weak questions before you go on. One extra evening here saves many later.'}</p>
    <div class="row"><button data-do="tick" data-x="${id}"${off()}>${on ? 'Checkpoint finished. Undo' : 'Finish this checkpoint'}</button></div></section>`;
}

export function placementPage(p) {
  const picks = P.picksOf('placement'), full = p.quiz.every((_, i) => picks[i] != null);
  const by = P.C.units.map(u => { const q = p.quiz.map((x, i) => [x, i]).filter(([x]) => x.unit === u.id); return { u, got: q.filter(([x, i]) => picks[i] === x.answer).length, of: q.length } });
  return h`<section class="band head"><p class="crumb"><a href="#today">Today</a></p><h1 tabindex="-1">What do you know already?</h1><p class="say">${t(p.intro)}</p></section>
  <section class="band paper">${quiz('placement', p.quiz, () => 'This score is only for planning. It is not part of any grade.')}
  ${full ? h`<h2>Your starting point</h2><div class="rows">${by.map(x => h`<div><span>${x.u.name}</span>${bar(x.got, x.of, `${x.got} of ${x.of}`)}<b>${x.got} of ${x.of}</b><span class="meta">${x.got === x.of ? 'You can skim the easy parts of these lectures.' : x.got ? 'Follow the plan as written.' : 'Take your time here, and do every quiz.'}</span></div>`)}</div>` : ''}</section>`;
}

/* ---------- Review cards ---------- */

export function reviewPage(cards) {
  const open = P.openCards(cards), due = P.dueCards(cards), c = live.card && cards.find(x => x.id === live.card.id), log = doc('cards').log || {}, find = (live.find || '').trim().toLowerCase();
  const boxes = open.reduce((n, x) => { const b = P.cardState(x.id)?.b ?? -1; n[b < 0 ? 0 : b < 3 ? 1 : 2]++; return n }, [0, 0, 0]);
  return h`<section class="band head"><h1 tabindex="-1">Review</h1><p class="say">A few cards every day, at growing gaps, so that you still know week 1 in week 16.</p></section>
  <section class="band paper cardband">${!open.length ? h`<div class="empty"><h2>No cards yet</h2><p>Cards from a lesson appear here after you finish the lesson or its quiz.</p><a class="btn" href="#today">Go to today</a></div>`
    : c ? h`<div class="flash"><p class="meta">${plural(due.length, 'card')} left today, from <a href="#lesson-${c.l}">${P.C.lesson[c.l].title}</a></p><p class="front" id="front" tabindex="-1">${t(c.f)}</p>
        ${live.card.shown ? h`<p class="back" id="back" tabindex="-1">${t(c.b)}</p><div class="row"><button class="quiet" data-do="grade" data-x="0">Forgot<small>again today</small></button><button data-do="grade" data-x="1">Got it<small>${gap(c, 1)}</small></button><button class="quiet" data-do="grade" data-x="2">Easy<small>${gap(c, 2)}</small></button></div><p class="meta">Keys: 1, 2, 3</p>`
        : h`<div class="row"><button data-do="flip">Show the answer</button></div><p class="meta">Say the answer aloud first. Key: space</p>`}</div>`
    : due.length ? h`<div class="flash"><p class="front" id="front" tabindex="-1">${plural(due.length, 'card')} for today</p><p>About ${Math.max(1, Math.round(due.length / 3))} min.</p><div class="row"><button data-do="deal"${off()}>Start</button></div></div>`
    : h`<div class="flash"><p class="front" id="front" tabindex="-1">Nothing left for today</p><p>${log[today()] ? `You did ${plural(log[today()], 'review')}.` : ''} The next cards come back ${nextDue(open)}.</p></div>`}</section>
  ${open.length ? h`<section class="band paper"><div class="figs"><div><b>${boxes[0]}</b>new or forgotten</div><div><b>${boxes[1]}</b>learning</div><div><b>${boxes[2]}</b>remembered for 2 weeks or more</div></div></section>` : ''}
  <section class="band"><h2>Look something up</h2><label class="field" for="find">Search all ideas and cards in the course<input id="find" type="search" value="${live.find || ''}" placeholder="for example: KV cache"></label><div id="found">${find.length > 1 ? found(cards, find) : ''}</div></section>`;
}
const gap = (c, g) => { const b = P.cardState(c.id)?.b ?? -1; return 'in ' + plural([1, 3, 7, 16, 35, 90][Math.min(5, b + g)], 'day') };
const nextDue = a => { const d = a.map(c => P.cardState(c.id)?.due).filter(Boolean).sort()[0]; return d ? 'on ' + fmt(d, { weekday: 'long', month: 'short', day: 'numeric' }) : 'soon' };
export const found = (cards, q) => {
  const words = q.split(/\s+/), hit = s => words.every(w => s.toLowerCase().includes(w));
  const a = [...P.C.ideas.filter(x => hit(x.name + ' ' + x.plain)).map(x => h`<li><a href="#lesson-${x.l}">${t(x.name)}</a><p>${t(x.plain)}</p><span class="meta">${P.C.lesson[x.l].title}</span></li>`), ...cards.filter(c => hit(c.f + ' ' + c.b)).map(c => h`<li><b>${t(c.f)}</b><p>${t(c.b)}</p><span class="meta"><a href="#lesson-${c.l}">${P.C.lesson[c.l].title}</a></span></li>`)];
  return a.length ? h`<p class="meta">${plural(a.length, 'result')}</p><ul class="hits">${a.slice(0, 25)}</ul>` : h`<p>Nothing found for “${q}”.</p>`;
};

/* ---------- News ---------- */

export function newsPage() {
  const all = allNews(), cur = all.find(n => n.id === live.news) || all[0], mine = doc('news').m || {}, busy = live.busy.news, http = u => /^https?:\/\//.test(u || '');
  return h`<section class="band head"><h1 tabindex="-1">Weekly news</h1><p class="say">Courses teach what lasts. This page covers what changed this week, under the same topics as the course. Scan the titles, then read one or two in full.</p>
    ${ai.canSearch() ? h`<div class="row"><button data-do="getnews"${busy ? h` disabled` : off()}>${busy ? 'Searching the web…' : 'Get this week’s news'}</button></div>` : ''}
    ${busy ? h`<p class="meta">This can take a minute or two. You can leave this page and come back.</p>` : ''}${live.err.news ? h`<p class="err" role="alert">${live.err.news}</p>` : ''}
    </section>
  ${cur ? h`<section class="band paper"><h2>${cur.date === today() ? 'Today' : fmt(cur.date, { month: 'long', day: 'numeric' })}</h2><p class="meta">${cur.items.some(x => x.source) ? 'The newest posts from the sources below, collected by a script every Monday. The papers are the ones that readers of Hugging Face voted for most. Nobody has checked these items.' : 'Found by Claude on the web. Open the source before you rely on an item.'}</p>
    ${[...new Set([...P.C.topics.map(x => x.name), ...cur.items.map(x => x.topic)])].map(tp => { const a = cur.items.map((x, i) => [x, i]).filter(([x]) => x.topic === tp); return a.length ? h`<h3>${tp}</h3><ul class="news ${a[0][0].source ? 'short' : ''}">${a.map(([x, i]) => { const k = `${cur.id}-${i}`; return h`<li><p class="name">${http(x.url) ? ext(x.url, x.title) : x.title} <span class="meta">${x.source ? `${x.source}, ` : ''}${/^\d{4}-\d\d-\d\d$/.test(x.date) ? fmt(x.date) : x.date}${x.votes ? `, ${x.votes} votes` : ''}</span></p>${x.what ? h`<p>${x.what}</p>` : ''}${x.why ? h`<p>${x.why}</p>` : ''}
      <label class="pt" for="nw-${k}"><input type="checkbox" id="nw-${k}" data-news="${k}" data-title="${x.title}"${mine[k]?.on ? h` checked` : ''}${off()}>${x.source ? 'Useful to me' : 'This changes something for my work'}</label>
      ${mine[k]?.on ? h`<label class="sr" for="nt-${k}">How</label><input id="nt-${k}" data-newsnote="${k}" value="${mine[k].note || ''}" placeholder="One line: what will you do differently?">` : ''}</li>` })}</ul>` : '' })}</section>` : ''}
  ${all.length > 1 ? h`<section class="band paper"><h2>Earlier weeks</h2><p class="links">${all.filter(n => n !== cur).map(n => h`<button class="quiet" data-do="oldnews" data-x="${n.id}">${fmt(n.date)}</button>`)}</p></section>` : ''}
  <section class="band"><h2>Good sources to read yourself</h2><p class="say">Scan one digest, then read one post in depth. Thirty minutes a week is enough.</p><ul class="read">${P.C.feeds.map(f => h`<li>${ext(f.url, f.name)}<span class="meta">${f.why}</span></li>`)}</ul></section>`;
}

/* ---------- Progress ---------- */

export function progressPage(cards) {
  const s = P.status(), q = P.C.lessons.map(l => ({ l, q: P.quizOf(l.id) })).filter(x => x.q), avg = q.length ? q.reduce((n, x) => n + x.q.last, 0) / q.length : 0, hrs = m => Math.round(m / 6) / 10;
  const lessons = P.C.lessons.filter(l => P.isDone('watch-' + l.id)).length, weak = q.filter(x => x.q.last < 5).sort((a, b) => a.q.last - b.q.last).slice(0, 5), st = P.streak();
  const worst = P.openCards(cards).map(c => ({ c, m: P.cardState(c.id)?.miss || 0 })).filter(x => x.m > 1).sort((a, b) => b.m - a.m).slice(0, 5);
  const used = P.C.tasks.filter(x => P.isDone(x.id));
  return h`<section class="band head"><h1 tabindex="-1">Progress</h1><p class="say">${s.done.length ? `${s.done.length} of ${s.dated.length} items done, ${hrs(P.sum(used))} hours of planned work.` : P.chosen() ? 'Nothing is recorded yet. Tick your first item on the Today page.' : 'Nothing is recorded yet. Start the course on the Today page first.'}</p>${strip()}</section>
  <section class="band paper"><div class="figs"><div><b>${lessons}</b>of ${P.C.lessons.length} lessons</div><div><b>${q.length ? avg.toFixed(1) : '–'}</b>average quiz score, of 6</div><div><b>${P.openCards(cards).filter(c => (P.cardState(c.id)?.b ?? -1) >= 3).length}</b>cards remembered</div><div><b>${st}</b>${st === 1 ? 'day' : 'days'} in a row</div></div></section>
  <section class="band paper"><h2>By part</h2><div class="rows">${P.C.units.map(u => { const a = s.dated.filter(x => x.w >= u.from && x.w <= u.to), n = a.filter(x => P.isDone(x.id)).length, r = checkScore(u.id); return h`<div><a href="#week-${u.from}">${u.name}</a>${bar(n, a.length)}<b>${n} of ${a.length}</b><span class="meta">${r.all ? `Checkpoint ${r.got} of ${r.all}` : ''}</span></div>` })}</div></section>
  <section class="band paper"><h2>Go back to these</h2>${weak.length || worst.length ? h`<ul class="read">${weak.map(x => h`<li><a href="#lesson-${x.l.id}">${x.l.title}</a><span class="meta">Quiz ${x.q.last} of 6</span></li>`)}${worst.map(x => h`<li><a href="#lesson-${x.c.l}">${t(x.c.f)}</a><span class="meta">Card forgotten ${x.m} times</span></li>`)}</ul>` : h`<p>No weak spots found so far. Lessons with a quiz score below 5 appear here.</p>`}</section>
  <section class="band"><h2>Keep a copy</h2><p>Save all your notes, answers and scores as one text file that you can read anywhere.${ai.available() ? ' Conversations with Claude are not in it.' : ''} To move your progress to another device, save a backup in <a href="#setup">Setup</a>.</p><div class="row"><button data-do="export">Save my notes</button></div></section>`;
}

/* ---------- Setup ---------- */

export function setupPage() {
  const s = P.status(), plan = doc('plan'), time = plan.time || '19:00', st = store.status, monday = P.nextMonday(), n = P.pauses().length;
  return h`<section class="band head"><h1 tabindex="-1">Setup</h1><p class="say">When you study, and how you are reminded.</p></section>
  <section class="band paper"><h2>Start date</h2><p>${P.chosen() ? '' : 'You have not started yet. With the next Monday as your first day: '}Week 1 starts on <b>${long(P.slot(1, 0))}</b> and the course ends on <b>${fmt(P.endDate(), { month: 'long', day: 'numeric', year: 'numeric' })}</b>.</p>
    <div class="row"><label class="field short" for="start">New start date<input type="date" id="start" value="${live.start || P.slot(1, 0)}"${off()}></label><button data-do="start"${off()}>${P.chosen() ? 'Change the start' : 'Start the course'}</button>
    ${P.slot(1, 0) > monday ? h`<button class="quiet" data-do="start" data-x="${monday}"${off()}>Start on ${fmt(monday, { weekday: 'long', month: 'short', day: 'numeric' })}</button>` : ''}</div>
    <p class="meta">Weeks begin on Monday, so another weekday moves to the Monday before it. If you choose today, you begin next Monday and are not behind.</p>
    ${n ? h`<p class="meta">Includes ${plural(n, 'break')}. Changing the start date removes ${n === 1 ? 'it' : 'them'}.</p>` : ''}
    <h3>Take a break</h3><p>For a trip, a deadline or exams. Everything unfinished from ${s.week ? 'today' : 'the first day'} on moves back, and weekdays stay the same.</p>
    <div class="row"><button class="quiet" data-do="break" data-x="1"${off()}>1 week</button><button class="quiet" data-do="break" data-x="2"${off()}>2 weeks</button>${n ? h`<button class="quiet" data-do="unbreak"${off()}>Remove the last break</button>` : ''}</div></section>
  <section class="band paper"><h2>Daily reminder</h2><p>Add a repeating study hour to your calendar, and your phone will remind you. The event links to your Today page, so it stays right when the schedule moves.</p>
    <div class="row"><label class="field short" for="time">Study time<input type="time" id="time" value="${time}"${off()}></label>${ext(calendarLink(time), 'Add to Google Calendar', 'btn', 'gcal')}<button class="quiet" data-do="ics">Save a calendar file (.ics)</button></div>
    <p class="meta">Google Calendar opens with the event filled in, Monday to Saturday until the course ends. You press Save there. The .ics file has one entry for each study day with its work listed, for Apple Calendar or Outlook. It does not change by itself, so save it again if you move the schedule.</p>
    ${desk.inApp ? h`<h3>Notifications</h3>${desk.notify === 'granted' ? h`<p>On. While this app is running, it reminds you at your study time and keeps today's work in the menu bar.</p>` : h`<p>This app can remind you at your study time and keep today's work in the menu bar.</p><div class="row"><button data-do="allow">Turn on notifications</button></div>`}`
      : desk.install !== 'unavailable' ? h`<h3>On your computer</h3><p>As an app of its own, the course sends a notification at your study time and lists today's work in the menu bar, as long as the app is running.</p><div class="row"><button class="quiet" data-do="install">${desk.install === 'installed' ? 'Open the app' : 'Install as an app'}</button></div>` : ''}</section>
  <section class="band paper"><h2>Your record</h2><p>${{ local: store.web ? 'Your progress is kept only in this browser, on this device, and is never sent anywhere. It is deleted when you clear the data of this browser. Safari also deletes it after seven days of use in which you did not click, tap or type on this site. So save a backup from time to time.' : 'This view cannot reach your account, so your progress is kept only in this browser.', saved: 'Your progress is saved to your account and follows you to your phone and other computers. Only you can read it.', cached: 'Showing your last saved copy while the page connects.', error: 'The last change could not be saved. The page keeps trying while it is open.', lost: 'Your saved progress cannot be reached. Ticks and notes are switched off, because nothing you enter now would be kept.', loading: 'Loading your progress…', slow: 'Your saved progress cannot be reached yet.', none: 'This browser does not let the site save anything, for example because it is a private window. You can use everything, but your progress is lost when you close the page.' }[st]}</p>
    <div class="row"><button class="quiet" data-do="backup">Save a backup</button>${store.web ? h`<label class="btn quiet" for="backupfile" tabindex="0" id="loadback">Load a backup</label><input class="sr" type="file" id="backupfile" accept=".json,application/json" tabindex="-1"><button class="quiet" data-do="startover">Delete my progress</button>` : ''}</div>
    ${store.web ? h`<p class="meta">To move to another device, save a backup here and load it there. Loading a backup replaces the progress in that browser.</p>` : ''}
    ${st === 'error' || st === 'lost' ? h`<div class="row"><button data-do="retry">${st === 'lost' ? 'Connect again' : 'Try to save again'}</button></div>` : ''}</section>
  <section class="band"><p><a href="#about">Where the lessons come from, and what this course needs</a></p></section>`;
}
const stamp = d => d.toISOString().replace(/[-:]/g, '').slice(0, 15);
export function calendarLink(time) {
  const [hh, mm] = time.split(':').map(Number), from = P.slot(1, 0) < today() ? today() : P.slot(1, 0), d = day(from); if (d.getDay() === 0) d.setDate(d.getDate() + 1); d.setHours(hh, mm);
  const two = n => String(n).padStart(2, '0'), at = x => `${iso(x).replaceAll('-', '')}T${two(x.getHours())}${two(x.getMinutes())}00`, e = new Date(d.getTime() + 36e5), u = day(addDays(P.endDate(), 1));
  const q = new URLSearchParams({ action: 'TEMPLATE', text: 'Study: From tokens to agents', dates: `${at(d)}/${at(e)}`, ctz: Intl.DateTimeFormat().resolvedOptions().timeZone, recur: `RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR,SA;UNTIL=${stamp(u)}Z`, details: `Open today's plan: ${home()}` });
  return 'https://calendar.google.com/calendar/render?' + q;
}
export function ics(time) {
  const [hh, mm] = time.split(':').map(Number), q = s => s.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//From tokens to agents//EN'], now = stamp(new Date()) + 'Z';
  const fold = s => s.match(/.{1,60}/gu).join('\r\n ');
  for (const w of P.C.weeks) for (let d = 0; d < 6; d++) {
    const a = P.weekTasks(w.week).filter(x => x.d === d && !P.skipped(x.id)); if (!a.length) continue;
    const s = day(P.dateOf(a.find(x => !P.isDone(x.id)) || a[0])); s.setHours(hh, mm); const e = new Date(s.getTime() + P.sum(a) * 6e4);
    out.push('BEGIN:VEVENT', `UID:w${w.week}d${d}@tokens-to-agents`, `DTSTAMP:${now}`, `DTSTART:${stamp(s)}Z`, `DTEND:${stamp(e)}Z`, fold(`SUMMARY:${q(`Study week ${w.week}: ${a[0].title}`)}`), fold(`DESCRIPTION:${q(a.map(x => `- ${x.title} (${mins(x.min)})`).join('\n') + '\n' + home())}`), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Study', 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT');
  }
  for (const a of P.C.hw) { if (!P.hwOpen(a) && P.hwDone(a) < a.sessions.length) continue; const d = P.hwDates(a).due.replaceAll('-', ''); out.push('BEGIN:VEVENT', `UID:${a.id}@tokens-to-agents`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${d}`, fold(`SUMMARY:${q('Due: ' + a.title)}`), 'END:VEVENT') }
  return [...out, 'END:VCALENDAR'].join('\r\n') + '\r\n';
}
export { allNews };
