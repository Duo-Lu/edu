// The reader's own record: what is done, scores, cards, notes, answers.
// On the public site everything stays in this browser (localStorage); nothing is sent anywhere.
// The same page can also run as a Claude artifact. There it is saved in the page's database under data/users/<id>/,
// which only that person can read.
//
// With a database, what the page shows is the account's copy with this page's own unsent changes on top. So a change from another
// device appears at once, and never wipes out something that is still on its way from here.
import { load } from './ui.js';
const P = { status: 'loading', data: {}, news: [], web: !window.claude?.use };
export const store = P;
export const doc = id => P.data[id] || {};
const listeners = new Set(), tell = why => listeners.forEach(f => f(why));
export const onChange = f => listeners.add(f);
const own = () => P.status === 'local' || P.status === 'none';      // kept here: in this browser, or only while the page is open
export const canEdit = () => own() || ['saved', 'error'].includes(P.status);
const setStatus = s => { if (P.status !== s) { P.status = s; tell('status') } };

const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
const merge = (a, b) => { const o = { ...a }; for (const k in b) o[k] = isObj(b[k]) && isObj(o[k]) ? merge(o[k], b[k]) : b[k]; return o };
const same = (a, b) => a === b || (isObj(a) && isObj(b) ? Object.keys({ ...a, ...b }).every(k => same(a[k], b[k])) : Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i])));

let shared = [], base = null, real = false, tries = 0, again, falls = 0, dead = false;
const server = {}, queue = {}, flying = {}, timers = {}, seen = {}, failed = new Set();
const view = id => [...(flying[id] || []).filter(f => !f.echoed).map(f => f.part), queue[id] || {}].reduce(merge, server[id] || {});
function refresh(ids) {
  const next = { ...P.data }; let changed = false;
  for (const id of ids) { const v = view(id); if (!same(v, next[id])) { next[id] = v; changed = true } }
  if (changed) P.data = next;
  return changed;
}

/* ---------- sending ---------- */
async function send(id, part, leaving) {
  const ref = base.doc(id);
  if (server[id]) { try { return await ref.update(part) } catch (e) { if (e?.code !== 'invalid_argument' || (await ref.get()).exists) throw e } }
  else if (!leaving && (await ref.get()).exists) return ref.update(part);      // another device made it a moment ago
  return ref.set(structuredClone(view(id)));
}
const HOPELESS = ['invalid_argument', 'quota_exceeded', 'revoked', 'not_granted'];
async function flush(id, leaving) {
  clearTimeout(timers[id]); delete timers[id];
  if (!real || !queue[id] || flying[id]?.length && !leaving) return;           // one write at a time, except on the way out
  const f = { part: queue[id] }; delete queue[id]; (flying[id] ||= []).push(f);
  try { await send(id, f.part, leaving) } catch (e) {
    flying[id] = flying[id].filter(x => x !== f); queue[id] = merge(f.part, queue[id] || {}); refresh([id]);
    if (e?.code !== 'unavailable' || tries) { failed.add(id); P.why = e?.code; setStatus('error') }
    if (!HOPELESS.includes(e?.code)) { clearTimeout(again); again = setTimeout(sendAll, Math.min(6e4, 1500 * 2 ** tries++) + Math.random() * 1000) }
    return;
  }
  flying[id] = flying[id].filter(x => x !== f); if (!f.echoed) server[id] = merge(server[id] || {}, f.part);
  tries = 0; failed.delete(id); if (!failed.size && P.status === 'error') setStatus('saved');
  await sendAll();
}
const sendAll = () => Promise.all(Object.keys(queue).filter(id => !timers[id]).map(id => flush(id)));
export const retry = () => { if (dead) listen(); return sendAll() };
addEventListener('online', retry);

// Merge a small change into one saved document.
function put(id, part) {
  if (own()) {
    const all = { ...P.data, ...(P.status === 'local' ? readLocal() : {}) };      // another tab may have saved something
    all[id] = merge(all[id] || {}, part); P.data = all;
    try { localStorage.setItem(LOCAL, JSON.stringify(all)) } catch { setStatus('none') }
  } else { queue[id] = merge(queue[id] || {}, part); refresh([id]) }
}
export function patch(id, part, quiet) { put(id, part); if (!own()) flush(id); if (!quiet) tell('data') }
export function patchSoon(id, part, ms = 700) {        // typing: save after a pause
  put(id, part); if (own()) return;
  clearTimeout(timers[id]); timers[id] = setTimeout(() => flush(id), ms);
}
// Leaving the page or switching tabs: send half-typed text at once.
const saveNow = () => Object.keys(queue).forEach(id => flush(id, true));
addEventListener('pagehide', saveNow); document.addEventListener('visibilitychange', () => document.hidden ? saveNow() : sendAll());

/* ---------- this browser only ---------- */
const LOCAL = 'tokens-to-agents';
const readLocal = () => { try { return JSON.parse(localStorage.getItem(LOCAL) || '{}') } catch { return {} } };
addEventListener('storage', e => { if (e.key === LOCAL && P.status === 'local') { P.data = readLocal(); tell('ready') } });
/* A backup file moves the record to another browser or device. */
const KNOWN = /^(plan|done|quiz|cards|news|(note|ans|chat|letter)-[\w-]+)$/;
export const backup = () => JSON.stringify({ app: LOCAL, version: 1, saved: new Date().toISOString(), data: P.data });
function writeAll(all) { P.data = all; try { localStorage.setItem(LOCAL, JSON.stringify(all)) } catch { setStatus('none') } tell('ready') }
export function restore(text) {
  let f; try { f = JSON.parse(text) } catch { }
  const d = f?.app === LOCAL && isObj(f.data) ? f.data : null;
  if (!d || !Object.entries(d).every(([k, v]) => KNOWN.test(k) && isObj(v)) || d.plan?.start && !/^\d{4}-\d\d-\d\d$/.test(d.plan.start)) return null;
  const old = P.data; writeAll(d); return () => writeAll(old);
}
export function startOver() { const old = P.data; writeAll({}); return () => writeAll(old) }

// Work done while signed out goes into the account: only what the account lacks, and both versions of a note.
function gaps(a, b, text) {
  const o = {};
  for (const k in b) {
    if (a[k] == null) { if (b[k] != null && !(k in a)) o[k] = b[k] }
    else if (isObj(a[k]) && isObj(b[k])) { const g = gaps(a[k], b[k], text); if (g) o[k] = g }
    else if (text && k === 'text' && b[k] && !a[k].includes(b[k])) o[k] = a[k] ? a[k] + '\n\n' + b[k] : b[k];
  }
  return Object.keys(o).length ? o : null;
}
async function adopt() {
  const old = readLocal(), ids = Object.keys(old).filter(id => isObj(old[id])); if (!ids.length) return;
  for (const id of ids) { const g = id === 'plan' && server[id] ? null : gaps(server[id] || {}, old[id], /^(note|ans)-/.test(id)); if (g) queue[id] = merge(g, queue[id] || {}) }
  refresh(ids); await Promise.all(ids.map(id => flush(id)));
  if (!ids.some(id => queue[id])) { try { localStorage.removeItem(LOCAL) } catch { } tell('moved') }
}

/* ---------- the account ---------- */
function listen() {
  dead = false;
  base.onSnapshot(s => {
    const ids = [], cached = !!s.metadata?.fromCache;
    for (const d of s.docs) {
      if (seen[d.id] === d) continue;
      seen[d.id] = d; server[d.id] = structuredClone(d.data()); ids.push(d.id);
      for (const f of flying[d.id] || []) if (same(merge(server[d.id], f.part), server[d.id])) f.echoed = true;
    }
    const changed = refresh(ids), was = P.status; falls = 0;
    if (!cached) {
      const first = !real; real = true;
      if (!['saved', 'error'].includes(was)) P.status = 'saved';
      if (first) adopt(); if (first || was === 'lost') sendAll();
    } else if (['loading', 'slow'].includes(was) && s.docs.length) P.status = 'cached';
    if (changed || was !== P.status) tell('ready');
  }, e => {
    dead = true; P.why = e?.code;
    if (!real || e?.code === 'revoked') setStatus('lost');
    if (e?.code !== 'revoked' && falls < 6) setTimeout(() => dead && listen(), 2000 * 2 ** falls++);
  });
}
export async function start() {
  const claude = window.claude;
  load('data/news.json').then(n => { shared = n; P.news = [...n, ...P.news]; tell('news') }, () => { });      // the weekly digest that comes with the site
  if (P.web) { P.data = readLocal(); P.status = 'local'; try { localStorage.setItem(LOCAL + '-test', '1'); localStorage.removeItem(LOCAL + '-test') } catch { P.status = 'none' } tell('ready'); return }
  setTimeout(() => P.status === 'loading' && setStatus('slow'), 10000);
  const [db, user] = claude?.use ? await Promise.all([claude.use('db'), claude.use('user')]).catch(() => []) : [];
  const ask = async f => { try { return await f() } catch { return null } };
  const uid = await ask(() => user?.id()), may = await ask(() => user?.can?.('data.write'));
  if (!db || !uid || may === false) { P.data = readLocal(); P.status = 'local'; tell('ready'); return }
  base = db.collection('data/users/' + uid); listen();
  // A weekly digest can also be put here for everyone who can open the page.
  db.collection('news').onSnapshot(s => { P.news = [...shared, ...s.docs.map(d => ({ id: d.id, ...d.data() }))]; if (s.docs.length) tell('news') }, () => { });
}
