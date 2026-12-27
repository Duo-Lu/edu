// Small helpers: safe HTML templates, light text markup, dates, messages.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// h`...${value}` escapes every value. Nested h`` results and arrays of them are kept as markup.
class Raw { constructor(s) { this.s = s } toString() { return this.s } }
const put = v => v instanceof Raw ? v.s : Array.isArray(v) ? v.map(put).join('') : v === false || v == null ? '' : esc(v);
export const h = (parts, ...vals) => new Raw(parts.reduce((out, p, i) => out + p + (i < vals.length ? put(vals[i]) : ''), ''));

const inline = s => s.replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
export const t = s => new Raw(inline(esc(s)));           // one line with **bold** and `code`
export const paras = s => new Raw(esc(s).split(/\n+/).map(p => `<p>${inline(p)}</p>`).join(''));

// Claude's answers: paragraphs, lists, headings and code blocks, always escaped first.
export function rich(s) {
  const out = []; let list = null, code = null;
  const shut = () => { if (list) { out.push(`</${list}>`); list = null } };
  for (const line of esc(s).split('\n')) {
    if (/^\s*```/.test(line)) { if (code) { out.push(`<pre>${code.join('\n')}</pre>`); code = null } else { shut(); code = [] } continue }
    if (code) { code.push(line); continue }
    const m = line.match(/^\s*(?:([-*•])|(\d+)[.)])\s+(.*)/);
    if (m) { const k = m[1] ? 'ul' : 'ol'; if (list !== k) { shut(); out.push(`<${k}>`); list = k } out.push(`<li>${inline(m[3])}</li>`); continue }
    if (!line.trim()) { shut(); continue }
    shut();
    const g = line.match(/^#{1,4}\s+(.*)/);
    out.push(g ? `<p><b>${inline(g[1])}</b></p>` : `<p>${inline(line)}</p>`);
  }
  shut(); if (code) out.push(`<pre>${code.join('\n')}</pre>`);
  return new Raw(out.join(''));
}

// Dates are local calendar days, kept as "YYYY-MM-DD".
const two = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const day = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) };
export const addDays = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d) };
export const between = (a, b) => Math.round((day(b) - day(a)) / 864e5);
export const today = () => window.__today || iso(new Date());
export const fmt = (s, o = { month: 'short', day: 'numeric' }) => day(s).toLocaleDateString('en-US', o);
export const long = s => fmt(s, { weekday: 'long', month: 'long', day: 'numeric' });
export const dow = s => fmt(s, { weekday: 'short' });
export const mins = m => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + (m % 60) + ' min' : ''}`;
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

export const $ = (q, el = document) => el.querySelector(q);
export const $$ = (q, el = document) => [...el.querySelectorAll(q)];

let hide;
export function toast(msg, undo) {
  const el = $('#toast'); el.replaceChildren(msg);
  if (undo) { const b = document.createElement('button'); b.textContent = 'Undo'; b.onclick = () => { undo(); el.hidden = true }; el.append(b) }
  el.hidden = false; clearTimeout(hide); const away = () => el.matches(':hover,:focus-within') ? hide = setTimeout(away, 2000) : el.hidden = true;      // it waits for a hand on the Undo button
  hide = setTimeout(away, undo ? 9000 : 4000);
}

const files = new Map();
export const load = path => files.get(path) || files.set(path, fetch(path).then(r => { if (!r.ok) throw Error(r.status); return r.json() }).catch(e => { files.delete(path); throw e })).get(path);
