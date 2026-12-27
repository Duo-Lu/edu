// Draws the icons and the picture that is shown when somebody shares the link. node tests/share.cjs
const { launch } = require('./lib.cjs'), path = require('path'), fs = require('fs');
(async () => {
  const b = await launch(), css = fs.readFileSync(path.join(__dirname, '../site/app.css'), 'utf8').replace(/url\(fonts\/([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(__dirname, '../site/fonts', f), 'base64')})`);
  const cell = (x, y) => x < 2 || (x === 2 && y < 1) ? '#2f9dbf' : x === 2 && y === 1 ? '#ff2e7e' : '#dff1f7';
  const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="100%"><rect width="256" height="256" fill="#06222e"/>${[0, 1, 2, 3].flatMap(x => [0, 1, 2, 3].map(y => `<rect x="${52 + x * 40}" y="${52 + y * 40}" width="32" height="32" rx="6" fill="${cell(x, y)}"/>`)).join('')}</svg>`;
  for (const n of [192, 512]) { const p = await b.newPage({ viewport: { width: n, height: n } }); await p.setContent(`<body style="margin:0;line-height:0">${icon}`); await p.screenshot({ path: path.join(__dirname, `../site/img/icon-${n}.png`) }); await p.close() }
  const p = await b.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'light' });
  const cells = Array.from({ length: 96 }, (_, i) => { const w = i % 16, d = Math.floor(i / 16); return `<i style="border-radius:5px;background:${w < 5 || (w === 5 && d < 2) ? 'var(--fill)' : w === 5 && d === 2 ? 'var(--pink)' : 'var(--paper)'}"></i>` }).join('');
  await p.setContent(`<style>${css}</style><body style="padding:64px 72px"><h1 style="font-size:76px">From tokens to agents</h1><p style="font-size:31px;line-height:1.4;margin:20px 0 40px;max-width:30em">A free 16-week course in how AI models and agents work, from public Stanford and CMU lectures</p><div style="display:grid;grid-template-columns:repeat(16,1fr);grid-auto-rows:32px;gap:8px">${cells}</div>`);
  await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(__dirname, '../site/img/share.png') }); await b.close();
})();
