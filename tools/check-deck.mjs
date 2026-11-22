// End-to-end check of the deck player on the built site, over http and file://.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'site');
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };
const srv = http.createServer((q, r) => { const p = path.join(root, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); }).listen(0, '127.0.0.1');
await new Promise((r) => srv.on('listening', r)); const base = 'http://127.0.0.1:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }); let bad = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
for (const url of [base, 'file://' + path.join(root, 'index.html')]) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage(); const errs = [], ext = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('request', (r) => { if (!r.url().startsWith(base) && !/^(file|data|blob|about):/.test(r.url())) ext.push(r.url()); });
  await p.goto(url); await p.waitForTimeout(4000); const st = () => p.evaluate(() => Deck.state()); console.log('--', url.slice(0, 5), JSON.stringify(await st()));
  const order = await p.evaluate(() => Deck.items().filter((x) => x.on).map((x) => x.s + '/' + x.v)); const seen = [];
  for (let i = 0; i < order.length + 8; i++) { const s = await st(); const k = s.slide + '/' + s.view; if (seen.at(-1) !== k) seen.push(k); if (k === order.at(-1)) break; await p.click('#next', { force: true }); await p.waitForTimeout(s.slide === 'bio' ? 1500 : 2200); }
  const miss = order.filter((x) => !seen.includes(x)); ok(miss.length === 0, 'walk reaches every chapter ' + (miss.length ? JSON.stringify(miss) + ' seen ' + JSON.stringify(seen) : '(' + seen.length + ')'));
  await p.click('#org', { force: true }); await p.waitForSelector('.run'); await p.waitForTimeout(300); if (url === base) await p.screenshot({ path: path.join(root, '..', 'deck', 'organiser.png') });
  await p.locator('.run .h button[title="Monter le slide"]').last().click(); const first = await p.evaluate(() => [...new Set(Deck.items().map((x) => x.s))].join('>')); ok(first !== [...new Set(order.map((x) => x.split('/')[0]))].join('>'), 'slide moved: ' + first);
  await p.locator('.it').nth(2).dragTo(p.locator('.it').nth(0), { targetPosition: { x: 60, y: 3 } }); const enc = await p.evaluate(() => Deck.encode()); console.log('    ', enc.slice(0, 120));
  await p.locator('.it input').nth(1).uncheck(); await p.waitForTimeout(300); const enc2 = await p.evaluate(() => Deck.encode()); ok(enc2 !== enc, 'chapter disabled');
  await p.reload(); await p.waitForTimeout(2500); ok((await p.evaluate(() => Deck.encode())) === enc2, 'order kept after reload');
  const p2 = await (await b.newContext()).newPage(); await p2.goto(url + '#deck=' + encodeURIComponent(enc2)); await p2.waitForTimeout(2500); ok((await p2.evaluate(() => Deck.encode())) === enc2, 'order carried by a link');
  ok(errs.length === 0, 'no console error ' + errs.join(' | ')); ok(ext.length === 0, 'no external request ' + ext.join(' ')); await ctx.close();
}
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
