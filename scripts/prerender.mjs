// Runs after `npm run build`. Opens every route of the built site in a real
// browser, takes the rendered page content and writes it into the static HTML,
// so crawlers that do not run JavaScript (most AI crawlers) still get the full
// page text. When the site loads, React replaces this markup, so visitors see
// the same site as before.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium } from 'playwright-core';

const dist = path.resolve('dist');
const seo = JSON.parse(fs.readFileSync('src/data/seo.json', 'utf8'));
const routes = Object.keys(seo.pages);
const MIN_TEXT = 400;

const chromeCandidates = [
  process.env.CHROME_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);
const executablePath = chromeCandidates.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('prerender: no Chrome/Chromium found');
  process.exit(1);
}

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let file = path.join(dist, urlPath);
  if (!file.startsWith(dist)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) file = path.join(dist, '404.html');
  res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox'] });
const results = {};
try {
  for (const route of routes) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: 'he-IL' });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // Keep the browser from asking the real network for anything but the local site.
    await page.route('**/*', (r) => (r.request().url().startsWith(origin) ? r.continue() : r.abort()));
    await page.goto(`${origin}${route === '/' ? '/' : route + '/'}`, { waitUntil: 'load' });
    await page.waitForFunction(
      (min) => (document.getElementById('root')?.innerText || '').trim().length > min,
      MIN_TEXT,
      { timeout: 20000 }
    ).catch(() => {});
    await page.waitForTimeout(500);
    const out = await page.evaluate(() => {
      const root = document.getElementById('root');
      return { html: root.innerHTML, text: (root.innerText || '').trim() };
    });
    await page.close();
    if (out.text.length < MIN_TEXT) {
      throw new Error(`prerender: ${route} rendered only ${out.text.length} characters ${errors.join(' | ')}`);
    }
    results[route] = out;
    console.log(`prerender: ${route} -> ${out.text.length} chars of text`);
  }
} finally {
  await browser.close();
  server.close();
}

// Write only after every route rendered successfully.
for (const [route, out] of Object.entries(results)) {
  const file = route === '/' ? path.join(dist, 'index.html') : path.join(dist, route, 'index.html');
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes('<div id="root"></div>')) throw new Error(`prerender: root marker not found in ${file}`);
  fs.writeFileSync(file, html.replace('<div id="root"></div>', () => `<div id="root">${out.html}</div>`));
}
console.log(`prerender: injected content into ${routes.length} pages`);
