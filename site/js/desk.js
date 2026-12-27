// The installed desktop app: its icon, a study reminder, and today's work in the menu bar.
// Everything here is optional. In a browser or on a phone the page works the same without it.
import { today, mins, plural } from './ui.js';
import * as P from './plan.js';
import { doc, canEdit } from './store.js';
import { link } from './views.js';

export const desk = { install: 'unavailable', inApp: false, notify: 'unavailable' };
let d = null, last = '';
const quiet = p => Promise.resolve(p).catch(() => null), SEEN = 'tokens-to-agents-reminded';

// The course strip as a picture: four weeks of blocks, one of them pink.
function icon(mono) {
  const c = document.createElement('canvas'), n = c.width = c.height = 256, g = c.getContext('2d');
  if (!mono) { g.fillStyle = '#06222e'; g.beginPath(); g.roundRect(8, 8, 240, 240, 54); g.fill() }
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) {
    const done = x < 2 || x === 2 && y < 1, now = x === 2 && y === 1;
    g.fillStyle = mono ? (done || now ? '#000' : 'rgba(0,0,0,.35)') : now ? '#ff2e7e' : done ? '#2f9dbf' : '#dff1f7';
    const m = mono ? 12 : 48, s = (n - 2 * m) / 4; g.beginPath(); g.roundRect(m + x * s + 4, m + y * s + 4, s - 8, s - 8, 6); g.fill();
  }
  return c.toDataURL('image/png');
}

async function tick() {
  if (!canEdit()) return;
  const s = P.status(), open = [...s.late.slice(0, 3), ...s.left], n = open.length, now = new Date();
  const key = today() + open.map(x => x.id);
  if (key !== last) {
    last = key; quiet(d.app.dock.setBadge(n ? String(n) : ''));
    if (await quiet(d.permissions.state('menu-bar')) === 'granted') {
      const go = h => () => { location.hash = h; quiet(d.window.show()) };
      quiet(d.tray.set({ icon: icon(true), title: n ? `${n} left` : '', toolTip: n ? `${plural(n, 'item')} to do` : 'Nothing left today',
        menu: [...(n ? open.map(x => ({ label: x.title.slice(0, 60), click: x.url ? go('today') : go(link(x)) })) : [{ label: 'Nothing left today', enabled: false }]), { type: 'separator' }, { label: 'Open the course', click: go('today') }] }));
    }
  }
  const [h, m] = (doc('plan').time || '19:00').split(':').map(Number), past = now.getHours() * 60 + now.getMinutes() - h * 60 - m;
  let seen; try { seen = localStorage.getItem(SEEN) } catch { }
  if (n && past >= 0 && past < 180 && seen !== today() && await quiet(d.permissions.state('notifications')) === 'granted') {
    try { localStorage.setItem(SEEN, today()) } catch { return }
    quiet(d.notification.show({ body: `Time to study: ${open[0].title}. ${mins(P.sum(open))} to do.` }));
  }
}

export async function start(redraw) {
  d = await quiet(window.claude?.use?.('desktop')); if (!d) return;
  desk.inApp = !!d.notification;
  if (desk.inApp) {
    quiet(d.app.dock.setIcon(icon()));
    desk.notify = await quiet(d.permissions.state('notifications')) || 'unavailable';
    tick(); setInterval(tick, 30000);
  } else desk.install = await quiet(d.install?.state()) || 'unavailable';
  redraw();
}
export async function install() { const r = await quiet(desk.install === 'installed' ? d.install.open?.() : d.install.request()); if (r === 'installed') desk.install = r; return r }
export async function allow() {
  if (desk.notify === 'denied') await quiet(d.permissions.manage()); else await quiet(d.permissions.request(['notifications', 'menu-bar']));
  desk.notify = await quiet(d.permissions.state('notifications')) || 'unavailable'; last = ''; tick(); return desk.notify;
}
