// End-to-end check of the deck player on the built site, over http and file://.
// With `--base https://host/` (or DECK_URL) it checks the published site instead: certificate, every file of the local
// site/ served 200 with the right content type and the same bytes, robots/noindex, then the same deck walk over that URL.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'site');
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain' };
const arg = process.argv.indexOf('--base'); let live = arg > 0 ? process.argv[arg + 1] : process.env.DECK_URL; if (live && !live.endsWith('/')) live += '/';
const srv = http.createServer((q, r) => { const p = path.join(root, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0])); if (!p.startsWith(root) || !fs.existsSync(p)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r); }).listen(0, '127.0.0.1');
await new Promise((r) => srv.on('listening', r)); const base = live || 'http://127.0.0.1:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }); let bad = 0;
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
if (live) {
  const TL = { ...T, '.js': 'javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.json': 'application/json' };
  ok(live.startsWith('https://'), 'https base ' + live); // fetch rejects an invalid or mismatched certificate
  for (const rel of fs.readdirSync(root, { recursive: true }).sort()) {
    const f = path.join(root, rel); if (!fs.statSync(f).isFile()) continue;
    try {
      const r = await fetch(live + rel.split(path.sep).join('/'), { cache: 'no-store', redirect: 'manual' }); const ct = r.headers.get('content-type') || '', want = TL[path.extname(f)];
      const same = r.status === 200 && Buffer.from(await r.arrayBuffer()).equals(fs.readFileSync(f));
      ok(r.status === 200 && (!want || ct.includes(want)) && same, rel + ' ' + r.status + ' ' + ct + (same ? ' same bytes' : ' DIFFERS from local site/') + ' cache=' + (r.headers.get('cache-control') || '-'));
      if (rel.endsWith('.html')) { const h = fs.readFileSync(f, 'utf8'); ok(/<meta name="robots" content="noindex/.test(h) && /http-equiv="Content-Security-Policy"/.test(h), rel + ' carries noindex and CSP metas'); }
    } catch (e) { ok(false, rel + ' ' + e.message + ' ' + (e.cause ? e.cause.code || e.cause.message : '')); }
  }
  const rb = await fetch(live + 'robots.txt').then((r) => r.text()).catch(() => ''); ok(/Disallow: \/\s*$/m.test(rb), 'robots.txt disallows everything');
  const plain = await fetch(live.replace('https://', 'http://'), { redirect: 'manual' }).catch(() => null); ok(plain && plain.status >= 301 && plain.status <= 308 && (plain.headers.get('location') || '').startsWith('https://'), 'http redirects to https (' + (plain ? plain.status : 'no answer') + ')');
}
for (const url of live ? [base] : [base, 'file://' + path.join(root, 'index.html')]) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage(); const errs = [], ext = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('request', (r) => { if (!r.url().startsWith(base) && !/^(file|data|blob|about):/.test(r.url())) ext.push(r.url()); });
  await p.goto(url); await p.waitForTimeout(4000); const st = () => p.evaluate(() => Deck.state()); console.log('--', url.slice(0, 5), JSON.stringify(await st()));
  const order = await p.evaluate(() => Deck.items().filter((x) => x.on).map((x) => x.s + '/' + x.v)); const seen = [];
  // The state is sampled every 100 ms, so a chapter shown between two clicks on a slow machine still counts as seen.
  const look = async () => { const s = await st(); const k = s.slide + '/' + s.view; if (seen.at(-1) !== k) seen.push(k); return s; };
  for (let i = 0; i < order.length + 8; i++) { let s = await look();
    // A slide may open on a transitional image that is not a chapter and leave it by itself: wait for a chapter before clicking.
    for (const end = Date.now() + 5000; !order.includes(s.slide + '/' + s.view) && Date.now() < end;) { await p.waitForTimeout(50); s = await look(); }
    if (seen.at(-1) === order.at(-1)) break; await p.click('#next', { force: true }); for (const end = Date.now() + (s.slide === 'bio' ? 1500 : 2200); Date.now() < end;) { await p.waitForTimeout(100); await look(); } }
  const miss = order.filter((x) => !seen.includes(x)); ok(miss.length === 0, 'walk reaches every chapter ' + (miss.length ? JSON.stringify(miss) + ' seen ' + JSON.stringify(seen) : '(' + seen.length + ')'));
  await p.click('#org', { force: true }); await p.waitForSelector('.run'); await p.waitForTimeout(300); if (url === base && !live) await p.screenshot({ path: path.join(root, '..', 'deck', 'organiser.png') });
  await p.locator('.run .h button[title="Monter le slide"]').last().click(); const first = await p.evaluate(() => [...new Set(Deck.items().map((x) => x.s))].join('>')); ok(first !== [...new Set(order.map((x) => x.split('/')[0]))].join('>'), 'slide moved: ' + first);
  await p.locator('.it').nth(2).dragTo(p.locator('.it').nth(0), { targetPosition: { x: 60, y: 3 } }); const enc = await p.evaluate(() => Deck.encode()); console.log('    ', enc.slice(0, 120));
  await p.locator('.it input').nth(1).uncheck(); await p.waitForTimeout(300); const enc2 = await p.evaluate(() => Deck.encode()); ok(enc2 !== enc, 'chapter disabled');
  await p.reload(); await p.waitForTimeout(2500); ok((await p.evaluate(() => Deck.encode())) === enc2, 'order kept after reload');
  const p2 = await (await b.newContext()).newPage(); await p2.goto(url + '#deck=' + encodeURIComponent(enc2)); await p2.waitForTimeout(2500); ok((await p2.evaluate(() => Deck.encode())) === enc2, 'order carried by a link');
  ok(errs.length === 0, 'no console error ' + errs.join(' | ')); ok(ext.length === 0, 'no external request ' + ext.join(' ')); await ctx.close();
}
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
