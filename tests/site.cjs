// Walks through the built site as a visitor would. python3 tools/build.py && node tests/site.cjs
// "visit" or "pages" runs one half; SHOTS=folder also saves a picture of every page at four sizes.
const { serve, launch } = require('./lib.cjs'), fs = require('fs'), path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++ };
const KEY = 'tokens-to-agents', DATA = f => JSON.parse(fs.readFileSync(path.join(__dirname, '../site/data', f)));
const course = DATA('course.json'), errs = [], part = process.argv[2];
const parts = [], step = f => { if (part !== 'pages') parts.push(f) };

(async () => {
  const [server, url] = await serve(), b = await launch();
  const visit = async ({ date, seed, hash = '', view = { width: 1100, height: 850 }, scheme = 'light', block, copy = true }) => {
    const c = await b.newContext({ viewport: view, colorScheme: scheme, acceptDownloads: true }); if (copy) await c.grantPermissions(['clipboard-read', 'clipboard-write']);
    const p = await c.newPage(); p.outside = []; p.on('dialog', d => d.accept());
    p.on('request', r => { if (!r.url().startsWith(url) && !/^(data|blob):/.test(r.url())) p.outside.push(r.url()) });
    p.on('pageerror', e => errs.push(`${hash} ${e.stack.slice(0, 300)}`)); p.on('console', m => m.type() === 'error' && errs.push(`${hash} ${m.text().slice(0, 300)}`));
    await p.addInitScript(([d, s, k, no]) => { window.__today = d; if (s && !localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(s)); if (no) Storage.prototype.setItem = () => { throw new DOMException('no', 'QuotaExceededError') } }, [date, seed, KEY, block]);
    await p.goto(url + hash); await p.waitForTimeout(300); return p;
  };
  const text = (p, q) => p.locator(q).first().innerText(), saved = p => p.evaluate(k => JSON.parse(localStorage.getItem(k) || '{}'), KEY), clip = p => p.evaluate(() => navigator.clipboard.readText());
  const go = async (p, h) => { await p.goto(url + h); await p.waitForTimeout(250) };

  step(async () => { // a first visit, on a Wednesday
    const p = await visit({ date: '2027-01-06' });
    ok(await text(p, 'main h1') === 'From tokens to agents' && await p.inputValue('#start') === '2027-01-11', 'a new visitor sees the welcome page, with next Monday filled in');
    ok(!Object.keys(await saved(p)).length, 'nothing is saved before the visitor does something');
    await go(p, '#schedule'); ok(/Example dates.*Jan 11 to May 1, 2027/.test(await text(p, '.say')), 'looking around shows example dates: ' + (await text(p, '.say')).slice(0, 30));
    await go(p, '#today'); await p.fill('#start', '2027-01-20'); await p.click('[data-do=start]'); await p.waitForTimeout(250);
    ok((await saved(p)).plan.start === '2027-01-18' && /12 days until week 1/.test(await text(p, 'main h1')), 'another day moves to its Monday: ' + await text(p, 'main h1'));
    ok(await p.evaluate(() => scrollY) === 0, 'and the page starts at the top');
    ok(!p.outside.length, 'no request leaves the site ' + p.outside.slice(0, 2));
    const w = await p.evaluate(async () => { await document.fonts.ready; const e = document.createElement('span'); e.style.cssText = 'position:absolute;font-size:100px;white-space:nowrap'; e.textContent = 'expensive 6.'; document.body.append(e); const w = e.getBoundingClientRect().width; e.remove(); return w / 112 });
    ok(Math.abs(w / 5.034 - 1) < .03, `the text has the letter widths of Calibri (${w.toFixed(3)} em)`);
    ok(/Warm-up/.test(await text(p, '.paper')), 'the warm-up is offered before week 1');
  });
  step(async () => { // starting work without choosing a date
    const p = await visit({ date: '2027-01-06', hash: '#lesson-cs336-01' });
    await p.click('[data-do=tick][data-x="watch-cs336-01"]'); await p.waitForTimeout(150); ok((await saved(p)).plan?.start === '2027-01-11', 'marking a lecture fixes the start date');
    await go(p, '#today'); ok(/until week 1/.test(await text(p, 'main h1')), 'then Today shows the plan');
  });
  step(async () => { // a study day; only this step uses the clipboard, because all pages share it
    const p = await visit({ date: '2027-01-18', seed: { plan: { start: '2027-01-18' } } });
    ok(/Here is today|Week 1/.test(await text(p, 'main h1')), 'day 1: ' + await text(p, 'main h1'));
    await p.click('[data-x="watch-cs336-01"]'); await p.waitForTimeout(150); await p.reload(); await p.waitForTimeout(300);
    ok(await p.getAttribute('#t-watch-cs336-01', 'aria-checked') === 'true', 'a tick is kept after a reload');
    await go(p, '#lesson-cs336-16'); await p.fill('#ans-cs336-16-0', 'too short'); await p.click('[data-do=copycheck][data-i="0"]'); await p.waitForTimeout(100);
    ok(/two sentences/.test(await text(p, '#open-cs336-16-0 .err')), 'a very short answer is not copied');
    await p.fill('#ans-cs336-16-0', 'A checker compares the answer with the truth, so it cannot be fooled easily.'); await p.click('[data-do=copycheck][data-i="0"]'); await p.waitForTimeout(300);
    let c = await clip(p); ok(/<answer>\nA checker compares/.test(c) && /1\. /.test(c) && !/JSON/.test(c), 'the check prompt holds the answer and the points'); ok(/Copied/.test(await text(p, '#toast')), 'and says so'); ok(!await p.$('#open-cs336-16-0 .err'), 'and the old message is gone');
    await p.fill('#ans-cs336-16-0', '检查器把答案和真实结果进行比较,所以模型很难欺骗它,但是只有在存在标准答案的任务里才能使用这种方法。'); await p.click('[data-do=copycheck][data-i="0"]'); await p.waitForTimeout(300); ok(/检查器/.test(await clip(p)), 'an answer without spaces is accepted');
    await p.fill('#askbox', 'Why is the baseline the mean?'); await p.click('#askgo'); await p.waitForTimeout(300); c = await clip(p); ok(/The student asks:\nWhy is the baseline/.test(c) && c.length > 3000, 'the question is copied with the lesson notes, ' + c.length + ' characters');
    ok(await p.inputValue('#askbox') === 'Why is the baseline the mean?', 'the question stays in its box');
    await go(p, '#week-1'); await p.fill('#note-week-1', 'Tokens are pieces of words.'); await p.click('[data-do=copyweek]'); await p.waitForTimeout(300); c = await clip(p); ok(/Week notes: Tokens are pieces/.test(c) && /Week 1 of 16/.test(c), 'the week can be copied');
    await go(p, '#hw2'); await p.fill('#note-hw2', 'My report. '.repeat(12)); await p.click('[data-do=copyreport]'); await p.waitForTimeout(300); c = await clip(p); ok(/<report>\nMy report/.test(c) && /Rubric:/.test(c), 'the report can be copied');
    const link = new URL(await p.getAttribute('a[href*="/issues/new"]', 'href')); ok(link.origin === 'https://github.com' && /Mistake: /.test(link.searchParams.get('title')), 'mistakes can be reported: ' + link.searchParams.get('title'));
    // moving to another browser
    await go(p, '#setup'); const [d] = await Promise.all([p.waitForEvent('download'), p.click('[data-do=backup]')]), file = path.join(require('os').tmpdir(), `backup-${process.pid}.json`); await d.saveAs(file);
    const q = await visit({ date: '2027-01-18', hash: '#setup' }); await q.setInputFiles('#backupfile', file); await q.waitForTimeout(400);
    ok(JSON.stringify(await saved(q)) === JSON.stringify(await saved(p)) && /1 item done/.test(await text(q, '#toast')), 'a backup loads in another browser: ' + (await text(q, '#toast')).replace(/\n/g, ' '));
    await q.click('#toast button'); await q.waitForTimeout(150); ok(!Object.keys(await saved(q)).length, 'and can be undone');
    for (const [name, body] of [['not json', 'hello'], ['another file', '{"a":1}'], ['wrong parts', JSON.stringify({ app: KEY, data: { plan: 5 } })], ['wrong date', JSON.stringify({ app: KEY, data: { plan: { start: 'x' } } })]]) { fs.writeFileSync(file, body); await q.setInputFiles('#backupfile', file); await q.waitForTimeout(200); ok(/not a backup/.test(await text(q, '#toast')) && !Object.keys(await saved(q)).length, 'refused: ' + name) }
    fs.unlinkSync(file);
    await p.click('[data-do=startover]'); await p.waitForTimeout(200); ok(!Object.keys(await saved(p)).length, 'progress can be deleted'); await p.click('#toast button'); await p.waitForTimeout(150); ok((await saved(p)).done.items['watch-cs336-01'], 'and brought back');
    const g = new URL(await p.getAttribute('#gcal', 'href')); ok(g.searchParams.get('details').endsWith(url), 'the calendar event links to this site');
  });
  step(async () => { // two tabs of the same browser
    const p = await visit({ date: '2027-01-18', seed: { plan: { start: '2027-01-18' } } }), q = await p.context().newPage(); await q.addInitScript(() => { window.__today = '2027-01-18' }); await q.goto(url + '#lesson-cs336-01'); await q.waitForTimeout(300);
    await p.click('[data-x="watch-cs336-01"]'); await p.waitForTimeout(200); await q.fill('#note-cs336-01', 'From the second tab'); await q.waitForTimeout(900); const s = await saved(p); ok(s.done?.items?.['watch-cs336-01'] && s['note-cs336-01']?.text === 'From the second tab', 'two tabs keep each other\'s work');
  });
  step(async () => { // the first day, and changing one's mind
    const p = await visit({ date: '2027-01-06' }); await p.fill('#start', '2027-01-06'); await p.click('[data-do=start]'); await p.waitForTimeout(250); ok(/5 days until week 1/.test(await text(p, 'main h1')), 'whoever starts today, a Wednesday, is not behind: ' + await text(p, 'main h1'));
    const q = await visit({ date: '2027-01-06' }); for (const d of ['0027-01-25', '20277-01-15', '']) { await q.evaluate(v => { const e = document.querySelector('#start'); e.type = 'text'; e.value = v }, d); await q.click('[data-do=start]'); await q.waitForTimeout(80); ok(/four digits/.test(await text(q, '#toast')) && !Object.keys(await saved(q)).length, `a strange first day is refused: "${d}"`) }
    await go(q, '#lesson-cs336-01'); await q.click('[data-do=tick][data-x="watch-cs336-01"]'); await q.click('#toast button'); await go(q, '#today'); ok(await text(q, 'main h1') === 'From tokens to agents', 'undoing the first tick also undoes the start');
    await go(q, '#progress'); ok(/Start the course/.test(await text(q, '.say')), 'Progress tells a new visitor to start first');
  });
  step(async () => { // skipping an assignment
    const items = {}; for (const x of course.tasks.filter(x => x.w && x.w < 9 && x.ref !== 'hw2')) items[x.id] = '2027-01-23T20:00:00Z';
    const p = await visit({ date: '2027-03-15', seed: { plan: { start: '2027-01-18' }, done: { items } } }); ok(/study days/.test(await text(p, 'main h1')) && /late by/.test(await text(p, 'aside')), 'an unfinished assignment is late');
    await go(p, '#hw2'); await p.click('[data-do=skip][data-x="hw2-1"]'); await p.waitForTimeout(100); ok(/Skipped/.test(await text(p, '#hw2-s1')), 'one session can be skipped'); await p.click('[data-do=skip][data-x="hw2"]'); await p.waitForTimeout(100); ok(/Put it back in the plan/.test(await text(p, '.head')), 'or the whole assignment');
    await go(p, '#today'); ok(!/study days/.test(await text(p, 'main h1')) && !/Serving lab/.test(await text(p, 'main')), 'and the plan goes on without it: ' + await text(p, 'main h1'));
    await go(p, '#hw2'); await p.click('[data-do=skip][data-x="hw2"]'); await p.click('#toast button'); await p.waitForTimeout(100); ok(Object.values((await saved(p)).plan.skip).filter(Boolean).length === course.hw[1].sessions.length, 'Undo keeps what was skipped before'); await p.click('[data-do=skip][data-x="hw2"]'); await go(p, '#today'); ok(/late by/.test(await text(p, 'aside')), 'and it can be put back');
    await go(p, '#hw2'); ok(!/vllm serve[\s\S]*ssh -N/.test((await p.$$eval('.cmd pre', a => a.map(x => x.textContent))).find(x => /vllm serve/.test(x))), 'a server and a tunnel have their own copy buttons'); await p.fill('#self-hw2-0', '5'); ok(await text(p, '#selfall') === String(course.hw[1].rubric[0].points) && await text(p, '#selfsum') === '5', 'only graded rows count');
  });
  step(async () => { // small traps
    const p = await visit({ date: '2027-01-18', seed: { plan: { start: '2027-01-18' } } }); await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); ok(await p.evaluate(() => document.activeElement.tagName) === 'H1', 'the skip link leads to the content');
    await go(p, '#lesson-cs336-01'); await p.focus('[data-x=s-quiz]'); await p.keyboard.press('Enter'); await p.keyboard.press('Tab'); ok(/^q-cs336-01-0/.test(await p.evaluate(() => document.activeElement.id)), 'a section button moves the keyboard too'); ok(/Python program/.test(await text(p, '#s-watch')), 'code notes are explained');
    for (const scheme of ['light', 'dark']) { await p.emulateMedia({ colorScheme: scheme }); await go(p, '#today'); await go(p, '#lesson-cs336-0' + (scheme === 'light' ? 2 : 3)); await p.locator('.opt').first().click(); await p.waitForTimeout(250); const [a, b] = await p.locator('.opt').first().evaluate(e => { const c = getComputedStyle(e), x = document.createElement('canvas').getContext('2d'), n = v => { x.fillStyle = v; x.fillRect(0, 0, 1, 1); return x.getImageData(0, 0, 1, 1).data[1] }; return [n(c.color), n(c.backgroundColor)] }); ok(Math.abs(a - b) > 110, `the chosen option stays readable under the mouse, ${scheme}: ${a} on ${b}`) }
    await go(p, '#setup'); const file = path.join(require('os').tmpdir(), `backup-mouse-${process.pid}.json`); fs.writeFileSync(file, JSON.stringify({ app: KEY, data: { plan: { start: '2027-03-01' } } })); const [c] = await Promise.all([p.waitForEvent('filechooser'), p.click('#loadback')]); await c.setFiles(file); await p.waitForTimeout(400); fs.unlinkSync(file); ok(await p.inputValue('#start') === '2027-03-01' && /March 1/.test(await text(p, '.paper')), 'a backup loaded with the mouse shows at once');
    await p.click('[data-do=startover]'); await p.click('[data-do=startover]'); await p.click('#toast button'); await p.waitForTimeout(150); ok((await saved(p)).plan?.start === '2027-03-01', 'deleting twice can still be undone');
    await go(p, '#week-9'); await p.context().setOffline(true); await p.click('[data-do=copyweek]'); await p.waitForTimeout(300); ok(/connection/.test(await text(p, '#toast')), 'without a connection it says why'); await go(p, '#progress'); errs.splice(0, errs.length, ...errs.filter(e => !/ERR_INTERNET_DISCONNECTED/.test(e)));
  });
  step(async () => { // a second tab without the focus, and a full storage
    const p = await visit({ date: '2027-01-18', hash: '#lesson-cs336-01', seed: { plan: { start: '2027-01-18' }, 'note-cs336-01': { text: 'old' } } }), q = await p.context().newPage(); await q.addInitScript(() => { window.__today = '2027-01-18'; document.hasFocus = () => !!window.__here }); await q.goto(url + '#lesson-cs336-01'); await q.waitForTimeout(300);
    await q.focus('#note-guess-cs336-01'); await p.fill('#note-cs336-01', 'a long paragraph'); await p.click('[data-do=tick][data-x="watch-cs336-01"]'); await q.waitForTimeout(300); await q.evaluate(() => window.__here = true); ok(await q.inputValue('#note-cs336-01') === 'a long paragraph' && /Marked/.test(await text(q, '.head [data-do=tick]')), 'a waiting tab shows what the other tab saved');
    await p.evaluate(() => Storage.prototype.setItem = () => { throw new DOMException('full', 'QuotaExceededError') }); await p.fill('#note-cs336-01', 'newer'); await p.click('[data-do=tick][data-x="watch-cs336-01"]'); await p.waitForTimeout(200); ok(await p.inputValue('#note-cs336-01') === 'newer', 'a full storage does not bring old text back');
  });
  step(async () => { // news
    const p = await visit({ date: DATA('news.json')[0].id, hash: '#news', seed: { plan: { start: '2027-01-18' } } }), n = DATA('news.json')[0].items;
    ok((await p.$$('.news li')).length === n.length && !(await p.$('[data-do=getnews]')), `${n.length} news items are listed`); ok((await p.$$eval('.news a', a => a.every(x => /^https?:/.test(x.href) && x.rel === 'noopener'))), 'all with safe links');
    await p.locator('.news input[type=checkbox]').first().click(); await p.waitForTimeout(150); await p.fill('[data-newsnote]', 'Try it on my server'); await p.waitForTimeout(200); ok(Object.values((await saved(p)).news.m)[0].note === 'Try it on my server', 'a news note is kept');
  });
  step(async () => { // a browser that does not allow saving
    const p = await visit({ date: '2027-01-18', block: true }); ok(/does not allow saving/.test(await text(p, '#save')), 'a blocked browser is told so'); await p.click('[data-do=start]'); await p.waitForTimeout(200); await p.click('[data-x="watch-cs336-01"]'); await p.waitForTimeout(150); ok(await p.getAttribute('#t-watch-cs336-01', 'aria-checked') === 'true', 'and can still use the site');
  });
  step(async () => { // a script does not arrive
    const c = await b.newContext(), p = await c.newPage(); await p.route('**/js/plan.js', r => r.fulfill({ status: 429 })); await p.goto(url); const hint = p.locator('.slow');
    ok(!(await hint.isVisible()), 'a page that is loading does not complain at once'); await p.evaluate(() => document.getAnimations().forEach(a => a.finish())); ok(await hint.isVisible(), 'but later says what to do: ' + await hint.innerText());
  });
  step(async () => { // addresses
    const p = await visit({ date: '2027-01-18', hash: '#nonsense' }); ok(await text(p, 'main h1') === 'From tokens to agents', 'an unknown address goes to the start');
    const r = await p.goto(url + 'nothing-here'); ok(r.status() === 404 && /does not exist/.test(await text(p, 'h1')), 'a wrong page has a way back');
  });
  await Promise.all(parts.map(f => f())); errs.splice(0, errs.length, ...errs.filter(e => !/status of 404/.test(e)));

  // every page, at four sizes
  const items = {}; for (const x of course.tasks.filter(x => x.w === 1)) items[x.id] = '2027-01-23T20:00:00Z';
  const seed = { plan: { start: '2027-01-18' }, done: { items }, quiz: { r: { 'cs336-01': { last: 5, best: 5, n: 1, at: '2027-01-19T20:00:00Z', picks: [0, 1, 2, 3, 0, 1] }, 'cs336-02': { last: 3, best: 3, n: 1, at: '2027-01-21T20:00:00Z', picks: [0, 1, 2, 3, 0, 1] } } } };
  const pages = ['welcome', 'today', 'schedule', 'month', 'assignments', 'review', 'labs', 'news', 'progress', 'setup', 'about', 'placement', 'week-2', ...course.hw.map(a => a.id), ...course.units.map(u => 'check-' + u.id), ...course.labs.map(l => 'lab-' + l.id), ...course.lessons.map(l => 'lesson-' + l.id)];
  const sizes = part === 'visit' ? [] : [['1200', 1200, 900, 'light'], ['360', 360, 780, 'light'], ['720', 720, 900, 'dark'], ['1200d', 1200, 900, 'dark']];
  const jobs = sizes.flatMap(s => pages.map(x => [...s, x])), n = jobs.length;
  const work = async () => { for (let j; j = jobs.shift();) {
    const [name, width, height, scheme, x] = j, p = await visit({ date: '2027-01-27', seed: x === 'welcome' ? null : seed, hash: '#' + (x === 'welcome' ? 'today' : x), view: { width, height }, scheme, copy: false });
    const o = await p.evaluate(() => ({ h1: document.querySelector('main h1')?.textContent, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, small: [...document.querySelectorAll('main button,main .btn')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 43 }).length, odd: /\bundefined\b|\[object|\bNaN (?!loss|or|in|value)/.exec(document.body.innerText)?.[0] }));
    if (!o.h1 || /did not load/.test(o.h1) || o.over > 0 || o.small || o.odd || p.outside.length) ok(false, `${x} at ${name}: ${JSON.stringify(o)} ${p.outside.slice(0, 2)}`);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${x}-${name}.png`, fullPage: true });
    await p.context().close();
  } };
  await Promise.all(Array.from({ length: 10 }, work));
  ok(!errs.length, 'no errors on any page ' + [...new Set(errs)].slice(0, 5).join('\n'));
  console.log(`${n} page views, ${bad} failed`); await b.close(); server.close(); process.exit(bad ? 1 : 0);
})();
