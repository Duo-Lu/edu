// The schedule: turns the course outline plus the reader's start date into dated tasks.
import { doc, patch } from './store.js';
import { addDays, between, today, day, iso, mins, plural, fmt } from './ui.js';

export let C;                       // course.json
export const setCourse = c => { C = c; C.byId = Object.fromEntries(c.tasks.map(x => [x.id, x])); C.lesson = Object.fromEntries(c.lessons.map(l => [l.id, l])) };

// Until the reader picks a date, the plan is shown as if it began next Monday (or today, on a Monday).
export const nextMonday = () => addDays(today(), (8 - day(today()).getDay()) % 7);
export const chosen = () => !!doc('plan').start;
export const startDate = () => doc('plan').start || nextMonday();
export const pauses = () => doc('plan').pauses || [];
const through = (d, list) => list.reduce((x, p) => x >= p.from ? addDays(x, p.days) : x, d);
export const shift = d => through(d, pauses());
export const slot = (w, d) => shift(addDays(startDate(), (w - 1) * 7 + d));      // date of week w, day d (0 = Monday)
// Missed work can get a new day of its own, inside the time that one break set free (see pushBack).
export const moved = x => { const m = (doc('plan').moves || {})[x.id], i = m ? pauses().findIndex(p => p.at === m.at) : -1; return i < 0 ? null : through(m.d, pauses().slice(i + 1)) };
export const dateOf = x => x.w ? moved(x) || slot(x.w, x.d) : null;                 // warm-up tasks (week 0) have no date
export const isDone = id => !!(doc('done').items || {})[id];
export const doneAt = id => (doc('done').items || {})[id];
// Skipped work stays visible, but the plan no longer waits for it.
export const skipped = id => !!(doc('plan').skip || {})[id] && !isDone(id);
export const skip = (ids, on = true) => patch('plan', { skip: Object.fromEntries(ids.map(id => [id, on || null])) });
export const mark = (id, on = true) => {
  if (on && C.byId[id]?.w && !chosen()) patch('plan', { start: startDate() }, true);      // starting to work fixes the date
  patch('done', { items: { [id]: on ? new Date().toISOString() : null } });
};

export const endDate = () => slot(16, 5);
export const weekOf = date => { for (let w = 16; w; w--) if (date >= slot(w, 0)) return w; return 0 };
export const weekTasks = w => C.tasks.filter(x => x.w === w);
export const tasksOn = date => C.tasks.filter(x => x.w && dateOf(x) === date);
export const sum = a => a.reduce((n, x) => n + x.min, 0);

export function status() {
  const now = today(), dated = C.tasks.filter(x => x.w && !skipped(x.id));
  const late = dated.filter(x => dateOf(x) < now && !isDone(x.id));
  const here = tasksOn(now).filter(x => !skipped(x.id)), left = here.filter(x => !isDone(x.id));
  const next = dated.filter(x => dateOf(x) > now && !isDone(x.id));
  return {
    now, late, here, left, next,
    warm: C.tasks.filter(x => !x.w), before: now < slot(1, 0), after: now > endDate(), week: weekOf(now),
    toStart: between(now, slot(1, 0)), allDone: dated.every(x => isDone(x.id)),
    lateDays: new Set(late.map(dateOf)).size, done: dated.filter(x => isDone(x.id)), dated,
  };
}

// Move the unfinished work back by whole weeks, so weekdays stay the same.
export function pushBack() {
  const { late, now, dated } = status(); if (!late.length) return null;
  const days = [...new Set(late.map(dateOf))].sort(), from = days[0], old = pauses(), had = doc('plan').moves || {}, at = new Date().toISOString();
  const passed = new Set(dated.map(dateOf).filter(d => d >= from && d < now)).size, moves = {};
  let weeks, first = from;
  if (days.length * 2 > passed) {
    // Most of that time was missed: continue from the oldest day. Prefer a move that leaves at most two days to
    // catch up this week; otherwise begin again next Monday.
    const gap = between(from, now); weeks = Math.max(1, gap % 7 <= 2 ? Math.floor(gap / 7) : Math.ceil(gap / 7));
  } else {
    // Only a few days were missed: what is ahead makes room, and each missed day gets a day in that room.
    weeks = Math.ceil(days.length / 6); first = now; let d = now;
    for (const x of days) { if (!day(d).getDay()) d = addDays(d, 1); for (const k of late) if (dateOf(k) === x) moves[k.id] = { d, at }; d = addDays(d, 1) }
  }
  patch('plan', { start: startDate(), pauses: [...old, { from: first, days: weeks * 7, at }], moves });
  return { weeks, undo: () => patch('plan', { pauses: old, moves: Object.fromEntries(Object.keys(moves).map(k => [k, had[k] || null])) }) };
}
export function takeBreak(weeks) {
  const { now, week } = status(), old = pauses(), from = week ? now : slot(1, 0);
  patch('plan', { start: startDate(), pauses: [...old, { from, days: weeks * 7, at: new Date().toISOString() }] });
  return () => patch('plan', { pauses: old });
}
export const setStart = date => {
  const d = day(date); d.setDate(d.getDate() - (d.getDay() + 6) % 7);            // snap to that week's Monday
  if (date >= today() && iso(d) < today()) d.setDate(d.getDate() + 7);           // whoever starts today is not behind on the first day
  const old = { start: startDate(), pauses: pauses() };
  patch('plan', { start: iso(d), pauses: [] }); return () => patch('plan', old);
};

// What a teacher would say when you walk in.
export function coach(cardsDue) {
  const s = status(), min = sum(s.late);
  if (s.allDone) return { head: 'You finished the course', body: 'Everything in your plan is done. Keep the review cards going for a few more weeks, then teach one topic to someone else.' };
  if (s.before) {
    const w = s.warm.filter(x => !isDone(x.id));
    return s.toStart === 0 ? { head: 'Week 1 starts today', body: '' } : {
      head: `${plural(s.toStart, 'day')} until week 1`,
      body: w.length ? `Use the time for the warm-up: ${plural(w.length, 'short piece')}, ${mins(sum(w))} in total. Begin with the first one below.` : 'The warm-up is done. You can wait for the start date, or begin with the first lecture now.',
    };
  }
  if (s.lateDays >= 5) return { head: `${s.lateDays} study days are waiting`, body: `That is ${mins(min)} of work. Do not try to do it all in one weekend. Move the schedule back and continue from the oldest lecture.`, push: true };
  if (s.lateDays >= 2) return { head: `You are ${s.lateDays} study days behind`, body: `Start with the oldest item, because later lessons build on it. If this week is full, move the schedule back.`, push: true };
  if (s.lateDays === 1) return { head: 'One day to catch up', body: `${mins(min)} left over. ${s.left.length ? "Do that first, then today's work." : 'It is a good moment to finish it.'}` };
  if (s.left.length) return { head: s.left.length < s.here.length ? 'Good, keep going' : 'Here is today', body: `${mins(sum(s.left))} left today${cardsDue ? `, plus ${plural(cardsDue, 'review card')}` : ''}.` };
  if (s.here.length) return { head: 'Done for today', body: cardsDue ? `Finish with ${plural(cardsDue, 'review card')}, then stop. Rest helps you remember.` : 'Stop here. Rest helps you remember.' };
  if (day(s.now).getDay() && s.next.length) return { head: 'You are on time', body: `Nothing is due until ${fmt(dateOf(s.next[0]), { weekday: 'long', month: 'long', day: 'numeric' })}. If you have an hour, begin with the next item now.` };
  return { head: 'Rest day', body: cardsDue ? `Only ${plural(cardsDue, 'review card')} today, if you like.` : 'Nothing is planned today.' };
}

// Days in a row with some work. Sundays are free and never break the streak.
export function streak() {
  const days = new Set([...Object.values(doc('done').items || {}).filter(Boolean).map(x => iso(new Date(x))), ...Object.keys(doc('cards').log || {})]);
  let n = 0, d = today(); if (!days.has(d)) d = addDays(d, -1);
  while (days.has(d) || day(d).getDay() === 0) { if (days.has(d)) n++; d = addDays(d, -1) }
  return n;
}

// Review cards: five boxes with growing gaps.
const GAP = [1, 3, 7, 16, 35, 90];
export const cardState = id => (doc('cards').c || {})[id];
export const openCards = cards => cards.filter(c => isDone('quiz-' + c.l) || isDone('watch-' + c.l));
export const dueCards = cards => openCards(cards).filter(c => (cardState(c.id)?.due || '0') <= today());
export function answerCard(id, grade) {              // 0 forgot, 1 got it, 2 easy
  const s = cardState(id) || { b: -1, n: 0, miss: 0 };
  const b = grade ? Math.min(GAP.length - 1, s.b + grade) : -1, now = today();
  const log = doc('cards').log || {};
  patch('cards', { c: { [id]: { b, n: s.n + 1, miss: s.miss + (grade ? 0 : 1), due: grade ? addDays(now, GAP[b]) : now } }, log: { [now]: (log[now] || 0) + 1 } }, true);
  return grade ? GAP[b] : 0;
}

export const quizOf = id => (doc('quiz').r || {})[id];
export const picksOf = id => (doc('quiz').d || {})[id] || quizOf(id)?.picks || [];      // d: a quiz that is not finished yet
export const retakes = () => C.lessons.filter(l => { const q = quizOf(l.id); return q && q.last < 4 && iso(new Date(q.at)) < today() });

export const hwDates = a => ({ release: slot(a.release, 0), due: slot(a.due, 5) });
export const hwIds = a => a.sessions.map((_, i) => `${a.id}-${i + 1}`);
export const hwOpen = a => hwIds(a).filter(id => !isDone(id) && !skipped(id)).length;
export const hwDone = a => a.sessions.filter((_, i) => isDone(`${a.id}-${i + 1}`)).length;
