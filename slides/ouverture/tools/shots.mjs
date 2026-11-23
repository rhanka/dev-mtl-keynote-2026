// Verification driver: screenshots of every view and mid-transition (FR / EN, 1920 and 1280), API walk, random
// navigation, console errors and external requests. Uses its own headless Chromium through playwright-core.
// Usage: PLAYWRIGHT_CORE=/path/to/playwright-core node tools/shots.mjs
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), out = path.join(root, 'shots');
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const file = 'file://' + path.join(root, 'dist/ouverture.html'), host = 'file://' + path.join(root, 'dist/host-demo.html');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: exe }); let bad = 0; const errs = [], ext = [];
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
async function page(w, h, url, opts = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...opts }), p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && errs.push(m.text()));
  p.on('request', (r) => { if (!/^(file|data|blob|about):/.test(r.url())) ext.push(r.url()); });
  await p.goto(url); await p.waitForFunction(() => window.OuvertureSlide || document.querySelector('iframe')); return p;
}
const settle = (p) => p.waitForFunction(() => OuvertureSlide.settled(), null, { timeout: 8000 });
for (const [w, h] of [[1920, 1080], [1280, 720]]) {
  const p = await page(w, h, file);
  for (const lang of ['fr', 'en']) {
    await p.evaluate((l) => OuvertureSlide.setLang(l), lang);
    for (const v of ['conf', 'titre', 'qui']) { await p.evaluate((x) => OuvertureSlide.go(x, true), v); await settle(p); await p.waitForTimeout(150); await p.screenshot({ path: path.join(out, `${v}-${lang}-${w}.png`) }); }
  }
  if (w === 1920) {
    await p.evaluate(() => { OuvertureSlide.setLang('fr'); OuvertureSlide.enter(false); }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(out, 'mid-intro.png') }); await settle(p);
    await p.evaluate(() => OuvertureSlide.next()); await p.waitForTimeout(650); await p.screenshot({ path: path.join(out, 'mid-conf-titre.png') }); await settle(p);
    await p.evaluate(() => OuvertureSlide.next()); await p.waitForTimeout(650); await p.screenshot({ path: path.join(out, 'mid-titre-qui.png') }); await settle(p);
    await p.evaluate(() => OuvertureSlide.next()); await p.waitForTimeout(450); await p.screenshot({ path: path.join(out, 'mid-exit.png') }); await settle(p);
    await p.screenshot({ path: path.join(out, 'exit-end.png') });
    const log = await p.evaluate(() => __ouvertureLog.map((m) => m.type + ':' + (m.direction || m.view)).join(' '));
    ok(await p.evaluate(() => OuvertureSlide.stats().exit === 1 && OuvertureSlide.state().leaving), 'exit reaches the book cover');
    await p.evaluate(() => OuvertureSlide.prev()); await settle(p);
    ok(await p.evaluate(() => OuvertureSlide.stats().exit === 0 && !OuvertureSlide.state().leaving && OuvertureSlide.state().view === 'qui'), 'prev during / after the exit returns to "qui"');
    console.log('    ', log.slice(-200));
  }
  await p.context().close();
}
{ // host API through the iframe: ready, walk, edges, exit timing, enter from the end, sequence
  const p = await page(1600, 900, host), fr = () => p.frames().find((f) => f.url().includes('ouverture.html'));
  await p.waitForFunction(() => window.__msgs && __msgs.some((m) => m.type === 'ready')); const ready = await p.evaluate(() => __msgs.find((m) => m.type === 'ready'));
  ok(ready.views.join() === 'conf,titre,qui' && ready.sequence.join() === 'conf,titre,qui' && ready.labels.conf.fr === 'La conférence' && ready.labels.qui.en === 'Who I am', 'ready carries views, sequence, labels');
  const last = () => p.evaluate(() => { const s = __msgs.filter((m) => m.type === 'state').at(-1); return s.view + '/' + s.step + (s.leaving ? '/leaving' : ''); });
  await p.click('#p'); await p.waitForTimeout(100); ok(await p.evaluate(() => __msgs.at(-1).type === 'edge' && __msgs.at(-1).direction === 'prev'), 'prev on the first step posts edge prev');
  await p.click('#n'); await p.waitForTimeout(100); ok((await last()) === 'titre/1', 'next -> titre'); await p.click('#n'); await p.waitForTimeout(100); ok((await last()) === 'qui/2', 'next -> qui');
  await p.waitForTimeout(1700); const t0 = Date.now(); await p.evaluate(() => { window.__n = __msgs.length; }); await p.click('#n'); await p.waitForTimeout(40);
  ok(await p.evaluate(() => __msgs.slice(__n).some((m) => m.type === 'edge' && m.direction === 'next')), 'next past the end posts edge at once');
  await fr().waitForFunction(() => OuvertureSlide.stats().exit === 1, null, { timeout: 3000 }); const ms = Date.now() - t0; ok(ms <= 1250, 'exit lasts ' + ms + ' ms (<= 1.2 s)');
  await p.click('#n'); await p.waitForTimeout(600); await p.click('#p'); await p.waitForTimeout(200); ok((await last()) === 'qui/2', 'prev during the exit returns (' + (await last()) + ')');
  await p.click('#ee'); await p.waitForTimeout(200); ok((await last()) === 'qui/2', 'enter from the end -> qui'); await p.click('#e'); await p.waitForTimeout(200); ok((await last()) === 'conf/0', 'enter from the start -> conf');
  await p.keyboard.press('Tab'); await fr().locator('.ss-surface').focus(); await p.keyboard.press('PageDown'); await p.waitForTimeout(100); ok((await last()) === 'titre/1', 'clicker PageDown'); await p.keyboard.press('PageUp'); await p.waitForTimeout(100); ok((await last()) === 'conf/0', 'clicker PageUp');
  await fr().evaluate(() => { OuvertureSlide.pause(); }); const f0 = await fr().evaluate(() => OuvertureSlide.stats().frames); await p.click('#n'); await p.waitForTimeout(500); const f1 = await fr().evaluate(() => OuvertureSlide.stats().frames);
  ok(f1 === f0, 'nothing is drawn while paused'); await fr().evaluate(() => OuvertureSlide.resume()); await fr().waitForFunction(() => OuvertureSlide.settled());
  const f2 = await fr().evaluate(() => OuvertureSlide.stats().frames); await p.waitForTimeout(600); ok((await fr().evaluate(() => OuvertureSlide.stats().frames)) === f2, 'nothing is drawn while idle');
  // random navigation
  const acts = ['#n', '#p', '#e', '#ee', '#l', '[data-v=conf]', '[data-v=titre]', '[data-v=qui]']; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 160; i++) { await p.click(acts[Math.floor(rnd() * acts.length)]); await p.waitForTimeout(Math.floor(rnd() * 90)); }
  await p.click('[data-v=titre]'); await p.waitForTimeout(200); await fr().waitForFunction(() => OuvertureSlide.settled(), null, { timeout: 8000 }); ok((await last()).startsWith('titre/1'), 'random navigation (160 actions) ends in a consistent state');
  await p.screenshot({ path: path.join(out, 'host-after-random.png') });
  await p.context().close();
}
{ // touch: tap = next, swipe right = prev
  const p = await page(1280, 720, file, { hasTouch: true });
  await settle(p); await p.touchscreen.tap(640, 500); await p.waitForTimeout(100); ok(await p.evaluate(() => OuvertureSlide.state().view === 'titre'), 'tap -> next');
  await p.context().close();
}
{ // reduced motion: cuts
  const p = await page(1280, 720, file + '?motion=reduce'); await p.evaluate(() => OuvertureSlide.next());
  ok(await p.evaluate(() => OuvertureSlide.settled() || new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(OuvertureSlide.settled()))))), 'reduced motion: a view change is a cut');
  await p.evaluate(() => { OuvertureSlide.go('qui'); OuvertureSlide.next(); }); await p.waitForTimeout(120); await p.screenshot({ path: path.join(out, 'reduced-exit.png') }); await p.context().close();
}
{ // no canvas
  const p = await page(1280, 720, file + '?renderer=none'); await p.evaluate(() => OuvertureSlide.go('titre')); await p.waitForTimeout(100); await p.screenshot({ path: path.join(out, 'fallback-titre.png') });
  ok(await p.evaluate(() => document.querySelector('.ov-fallback h1').textContent.includes('Du code')), 'fallback without canvas shows the title'); await p.context().close();
}
ok(errs.length === 0, 'no console error or warning ' + errs.join(' | ')); ok(ext.length === 0, 'no external request ' + ext.join(' '));
const size = fs.statSync(path.join(root, 'dist/ouverture.html')).size; ok(size < 2 * 1024 * 1024, 'dist/ouverture.html ' + (size / 1024).toFixed(0) + ' kB (< 2 MB)');
await b.close(); process.exit(bad ? 1 : 0);
