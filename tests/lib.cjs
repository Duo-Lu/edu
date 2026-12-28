// A small web server for site/ and a browser. Needs playwright: npm install --no-save playwright && npx playwright install chromium
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const SITE = path.join(__dirname, '../site'), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
// The site is served under the path of its address in content/site.json, as on GitHub Pages.
const BASE = new URL(JSON.parse(fs.readFileSync(path.join(__dirname, '../content/site.json'))).url).pathname;
exports.serve = () => new Promise(done => {
  const s = http.createServer((q, a) => {
    const u = decodeURIComponent(q.url.split('?')[0]), f = u.startsWith(BASE) ? path.join(SITE, u.slice(BASE.length) || 'index.html') : '';
    fs.readFile(f && f.startsWith(SITE) ? f : path.join(SITE, '404.html'), (e, d) => { const miss = e || !f; a.writeHead(miss ? 404 : 200, { 'content-type': miss ? 'text/html' : TYPE[path.extname(f)] || 'text/plain' }); a.end(e ? fs.readFileSync(path.join(SITE, '404.html')) : d) });
  }).listen(0, '127.0.0.1', () => done([s, `http://127.0.0.1:${s.address().port}${BASE}`]));
});
exports.launch = () => chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
