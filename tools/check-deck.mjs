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
// REVIEW_REMOTE (a site built with online comments, review/REMOTE.md): the page asks the comments service who is signed
// in. The check answers "nobody" itself, in every context, so that it never depends on that service.
const REMOTE = (process.env.REVIEW_REMOTE || '').replace(/\/$/, '');
if (REMOTE) { const open = b.newContext.bind(b); b.newContext = async (o) => { const ctx = await open(o); await ctx.route(REMOTE + '/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': new URL(base).origin, 'access-control-allow-credentials': 'true' }, body: '{"user":null}' })); return ctx; }; }
const ok = (c, m) => { console.log(c ? 'ok  ' : 'FAIL', m); if (!c) bad++; };
// ---- the deck's own pause (site built without the presenter): the button is always there, pause lasts across slides, the deck steps ----
async function pause(url, errs) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url + '#auto=0'); await p.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 }); await p.waitForTimeout(1500);
  ok(await p.locator('#tplay').isVisible() && await p.locator('#tprev').isVisible() && await p.locator('#tnext').isVisible(), 'previous, play / pause and next are in the header');
  if (await p.evaluate(() => !!window.Presenter)) { console.log('     presenter hosted: the deck\'s own pause is not used'); return ctx.close(); }
  const st = () => p.evaluate(() => Deck.state()), idle = async (ms = 400) => { await p.waitForFunction(() => !Deck.state().transition, null, { timeout: 20000 }); await p.waitForTimeout(ms); };
  const at = async () => { const s = await st(); return s.slide + '/' + s.view; }, mid = async () => { const r = await p.locator('#stage').boundingBox(); await p.mouse.click(r.x + r.width * 0.5, r.y + r.height * 0.6); };
  const seq = await p.evaluate(() => Deck.items().filter((x) => x.on).map((x) => x.s + '/' + x.v));
  // a click on the stage is one step forward, never a restart
  await p.evaluate(() => Deck.go('usine')); await idle(1500); const u0 = await at(); await mid(); await p.waitForTimeout(1800); const u1 = await at(); await mid(); await p.waitForTimeout(1800); const u2 = await at();
  ok(seq.indexOf(u1) === seq.indexOf(u0) + 1 && seq.indexOf(u2) === seq.indexOf(u0) + 2, 'a click on the stage goes one step forward (' + [u0, u1, u2].join(' → ') + ')');
  // pause: a click on the stage does nothing, the deck steps, and it lasts across slides and menu clicks
  await p.click('#tplay'); await p.waitForTimeout(400); const s1 = await st(); await mid(); await p.waitForTimeout(1500); const u3 = await at();
  ok(s1.paused && (await p.getAttribute('#tplay', 'aria-pressed')) === 'false' && u3 === u2, 'paused: a click on the stage does nothing (' + u3 + ')');
  await p.click('#tnext'); await p.waitForTimeout(1800); const u4 = await at(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1800); const u5 = await at(); await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(1800); const u6 = await at();
  ok(seq.indexOf(u4) === seq.indexOf(u2) + 1 && seq.indexOf(u5) === seq.indexOf(u4) + 1 && u6 === u4 && (await st()).paused, 'paused: next and previous go one chapter at a time (' + [u2, u4, u5, u6].join(' → ') + ')');
  const k = await p.evaluate(() => Deck.header().sections.findIndex((x) => x.slide === 'connaissance')); if (k >= 0) { await p.locator('#nav .sec-b').nth(k).click(); await idle(800); await p.locator('#nav .sec.open .hi:not(.more)').nth(1).click(); await idle(800); }
  ok((await st()).paused && (await st()).slide === 'connaissance', 'pause survives a section click and an entry click');
  // bio: nothing runs by itself; while paused "next" plays one period and stops (step by step)
  if (seq.some((x) => x.startsWith('bio/'))) {
    await p.evaluate(() => Deck.go('bio')); await idle(3000); const b0 = await st();
    ok(b0.paused && !b0.playing && b0.view === seq.find((x) => x.startsWith('bio/')).split('/')[1], 'bio does not run by itself when opened from the menu (' + b0.view + ', playing ' + b0.playing + ')');
    const fr = p.frames().find((f) => /slides\/bio/.test(f.url())); await p.click('#tnext'); let ran = false;
    for (const end = Date.now() + 25000; Date.now() < end;) { const now = await fr.evaluate(() => window.BioSlide.state().playing); if (now) ran = true; else if (ran) break; await p.waitForTimeout(200); }
    await p.waitForTimeout(1500); const bs = await fr.evaluate(() => { const s = window.BioSlide.state(); return { playing: s.playing, hold: s.hold, seg: s.seg, t: Math.round(s.t) }; }), b1 = await st();
    ok(ran && !bs.playing && bs.hold && bs.t > 0 && bs.t < 20 && b1.paused, 'paused bio: next plays one period and stops (' + JSON.stringify(bs) + ')');
    ok((await p.locator('#tools button').count()) === 5 && (await p.evaluate(() => Deck.header().tools)) === 5, 'the bio keeps its controls, its play button is the deck\'s (one play button)');
    await p.evaluate(() => document.getElementById('stage').focus()); await p.keyboard.press('Space'); await p.waitForTimeout(1200); const b2 = await st(), bp = await fr.evaluate(() => { const s = window.BioSlide.state(); return { playing: s.playing, hold: s.hold }; });
    ok(!b2.paused && bp.playing && !bp.hold && (await p.getAttribute('#tplay', 'aria-pressed')) === 'true', 'Space plays again: the bio runs, step mode off');
    await p.keyboard.press('Space'); await p.waitForTimeout(800); const b3 = await st(), bq = await fr.evaluate(() => window.BioSlide.state().playing); ok(b3.paused && !bq, 'Space pauses the bio where it is');
  }
  await ctx.close();
}
// ---- automatic run (presenter module, when the site hosts it): starts by itself, the header never moves, Space pauses ----
async function play(url, errs) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url); await p.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  if (!(await p.evaluate(() => !!window.Presenter))) { console.log('     presenter not hosted: play checks skipped'); return ctx.close(); }
  const box = () => p.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((x) => Math.round(x)).join(','); }; return { mode: Presenter.state().mode, hd: r(document.getElementById('hd')), view: r(document.getElementById('view')), at: Deck.state().slide + '/' + Deck.state().view, btn: !document.getElementById('tplay').hidden && document.getElementById('tplay').getAttribute('aria-pressed') }; });
  await p.waitForFunction(() => Presenter.state().mode === 'playing', null, { timeout: 8000 }).catch(() => {});
  // With the narration hosted, the browser lets sound start only after a gesture: the presenter waits for one click on play.
  const voiced = await p.evaluate(() => (window.PRESENTER_SCRIPT.chapters || []).some((c) => c.audio));
  if (voiced && (await p.evaluate(() => Presenter.state().mode)) !== 'playing') { await p.locator('#tplay').click(); await p.waitForFunction(() => Presenter.state().mode === 'playing', null, { timeout: 8000 }).catch(() => {}); }
  await p.waitForTimeout(900); const a = await box();
  ok(a.mode === 'playing' && a.btn === 'true', voiced ? 'the narrated presentation starts on the first click on play (' + a.mode + ')' : 'the presentation starts by itself (' + a.mode + ')');
  await p.evaluate(() => { window.__ev = []; Deck.on((e) => __ev.push(e.type + (e.by ? ':' + e.by : e.phase ? ':' + e.phase : ''))); });
  await p.locator('#nav .sec-b').nth(1).click(); await p.waitForFunction(() => Deck.state().run === 1 && !Deck.state().transition, null, { timeout: 15000 }); await p.waitForTimeout(1500); const c = await box();
  ok(c.mode === 'playing', 'a header click while playing keeps playing from there (' + c.mode + ' at ' + c.at + ')');
  await p.keyboard.press('Space'); await p.waitForTimeout(900); const d = await box();
  ok(d.mode === 'paused' && d.btn === 'false', 'Space pauses (' + d.mode + ')'); ok(a.view !== d.view && d.view === '0,0,1600,900', 'slide at full size when paused, reduced while playing (' + a.view + ' / ' + d.view + ')');
  await p.locator('#nav .sec-b').nth(2).click(); await p.waitForFunction(() => Deck.state().run === 2 && !Deck.state().transition, null, { timeout: 15000 }); await p.waitForTimeout(800); const e = await box();
  ok(e.mode === 'paused', 'a header click while paused stays paused (' + e.mode + ')');
  await p.click('#tnext'); await p.waitForTimeout(900); await p.evaluate(() => Deck.next()); await p.waitForTimeout(900); const f = await box(), ev = await p.evaluate(() => __ev.join(' '));
  ok(f.at !== e.at && /nav:user/.test(ev) && /nav:api/.test(ev) && /transition:start/.test(ev) && /transition:end/.test(ev), 'header next works and the deck reports who navigated: ' + ev);
  await p.click('#tplay'); await p.waitForTimeout(900); const g = await box(); ok(g.mode === 'playing', 'the header button resumes (' + g.mode + ')');
  ok([a, c, d, e, f, g].every((x) => x.hd === a.hd), 'the header does not move between play and pause (' + a.hd + ')');
  await ctx.close();
}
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
// CHECK_HTTP_ONLY=1 (CI): the site is served over https, the file:// pass stays a local check.
for (const url of live || process.env.CHECK_HTTP_ONLY === '1' ? [base] : [base, 'file://' + path.join(root, 'index.html')]) {
  if (process.env.CHECK_ONLY === 'pause') { const e = []; await pause(url, e); ok(!e.length, 'no console error ' + e.join(' | ')); continue; } // CHECK_ONLY=pause: that part alone
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage(); const errs = [], ext = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); p.on('request', (r) => { if (!r.url().startsWith(base) && !(REMOTE && r.url().startsWith(REMOTE + '/')) && !/^(file|data|blob|about):/.test(r.url())) ext.push(r.url()); });
  await p.goto(url + '#auto=0'); await p.waitForTimeout(4000); const st = () => p.evaluate(() => Deck.state()); console.log('--', url.slice(0, 5), JSON.stringify(await st()));
  const order = await p.evaluate(() => Deck.items().filter((x) => x.on).map((x) => x.s + '/' + x.v)); const seen = [];
  // The state is sampled every 100 ms, so a chapter shown between two clicks on a slow machine still counts as seen.
  const look = async () => { const s = await st(); const k = s.slide + '/' + s.view; if (seen.at(-1) !== k) seen.push(k); return s; };
  for (let i = 0; i < order.length + 8; i++) { let s = await look();
    // A slide may open on a transitional image that is not a chapter and leave it by itself: wait for a chapter before clicking.
    for (const end = Date.now() + 5000; !order.includes(s.slide + '/' + s.view) && Date.now() < end;) { await p.waitForTimeout(50); s = await look(); }
    if (seen.at(-1) === order.at(-1)) break; await p.click('#next', { force: true }); for (const end = Date.now() + (s.slide === 'bio' ? 1500 : 2200); Date.now() < end;) { await p.waitForTimeout(100); await look(); } }
  const miss = order.filter((x) => !seen.includes(x)); ok(miss.length === 0, 'walk reaches every chapter ' + (miss.length ? JSON.stringify(miss) + ' seen ' + JSON.stringify(seen) : '(' + seen.length + ')'));
  // ---- the deck header: one section per run in running order, the open one unfolded, every entry one click away ----
  {
    const idle = async (ms = 250) => { await p.waitForFunction(() => !Deck.state().transition, null, { timeout: 20000 }); await p.waitForTimeout(ms); };
    const hd = () => p.evaluate(() => Deck.header()), secSeq = await p.evaluate(() => { const o = []; Deck.items().forEach((x) => { if (!x.on) return; const d = DECK.slides[x.s], id = (d.sections && d.sections[x.v]) || d.section || x.s; if (!o.length || o.at(-1).id !== id) o.push({ id, slide: x.s }); }); return o; }), secOrder = secSeq.map((x) => x.id); // menu sections: consecutive chapters of one section (deck-data.js: section / sections), across slides
    await p.evaluate(() => Deck.go(Deck.items().find((x) => x.on).s)); await idle();
    let h = await hd(); ok(h.sections.map((x) => x.slide).join('>') === secOrder.join('>'), 'header lists the sections in running order: ' + h.sections.map((x) => x.label).join(' · '));
    const box = () => p.evaluate(() => { const e = document.getElementById('hd').getBoundingClientRect(), s = document.getElementById('stage'), k = Math.min(s.clientWidth / 1920, s.clientHeight / 1080), n = document.getElementById('nav');
      return { h: e.height, want: 100 * k, top: e.top, y: (s.clientHeight - 1080 * k) / 2, over: n.scrollWidth - n.clientWidth, rows: new Set([...n.querySelectorAll('.sec.open .hi, .sec-b')].filter((b) => b.offsetWidth).map((b) => Math.round(b.getBoundingClientRect().top + b.getBoundingClientRect().height / 2))).size }; });
    const geo0 = await box(); let moved = 0, badSec = [];
    for (let k = 0; k < secOrder.length; k++) {
      await p.locator('#nav .sec-b').nth(k).click(); await idle(); const s = await st(); h = await hd(); const g = await box(), open = h.sections.filter((x) => x.open);
      if (Math.abs(g.h - geo0.h) > 0.5 || Math.abs(g.top - geo0.top) > 0.5) moved++;
      const file = await p.evaluate((x) => DECK.slides[x].file, secSeq[k].slide), fr = p.frames().find((f) => f.url().includes(file));
      const own = fr ? await fr.evaluate(() => { const e = document.querySelector('.ss-header') || document.querySelector('body header'); return e ? getComputedStyle(e).visibility : 'none'; }) : 'no frame';
      const lit = open[0] ? open[0].items.filter((i) => i.on).length : 0;
      if (!(s.slide === secSeq[k].slide && s.section === secOrder[k] && open.length === 1 && open[0].slide === secOrder[k] && open[0].items.length > 0 && lit === 1 && g.over <= 0 && g.rows === 1 && own === 'hidden')) badSec.push(secOrder[k] + JSON.stringify({ at: s.slide, open: open.length, items: open[0] && open[0].items.length, lit, over: g.over, rows: g.rows, own }));
      // every entry of the open section: one click, the slide follows and the entry lights
      for (let i = 0; i < open[0].items.length; i++) { await p.locator('#nav .sec.open .hi:not(.more)').nth(i).click(); await idle(400); const on = (await hd()).sections[k].items.map((x) => x.on).indexOf(true); if (on !== i) { await p.waitForTimeout(1200); const on2 = (await hd()).sections[k].items.map((x) => x.on).indexOf(true); if (on2 !== i) badSec.push(secOrder[k] + ' entry ' + i + ' lit ' + on2); } }
      if (open[0].more.length) { await p.locator('#nav .sec.open .hi.more').click(); await p.locator('#menu .mi').last().click(); await idle(700); const lab = await p.locator('#nav .sec.open .hi.more span').textContent(); if (lab !== open[0].more.at(-1)) badSec.push(secOrder[k] + ' menu entry not shown: ' + lab); }
    }
    { // a section that spans two slides: one entry of the first level, its entries reach both slides, and walking across the seam keeps it open
      const hh = await hd(), k = hh.sections.findIndex((x) => new Set(x.items.map((i) => i.slide)).size > 1);
      if (k < 0) console.log('     no section spans two slides in this order');
      else { const its = hh.sections[k].items, n = its.findIndex((i) => i.slide !== its[0].slide), seen = [];
        await p.locator('#nav .sec-b').nth(k).click(); await idle(600); seen.push((await st()).slide); await p.locator('#nav .sec.open .hi:not(.more)').nth(n).click(); await idle(600); seen.push((await st()).slide);
        await p.locator('#nav .sec.open .hi:not(.more)').nth(n - 1).click(); await idle(900); const a = await st(); for (let t = 0; t < 6 && (await st()).slide === a.slide; t++) { await p.click('#next', { force: true }); await p.waitForTimeout(700); } await idle(900); const b2 = await st(), h2 = await hd();
        ok(seen[0] === its[0].slide && seen[1] === its[n].slide && b2.slide === its[n].slide && a.section === b2.section && h2.sections.length === hh.sections.length && h2.sections[k].open && h2.sections[k].items.filter((i) => i.on).length === 1,
          'merged section "' + hh.sections[k].label + '" (' + its.map((i) => i.label).join(' · ') + ') spans ' + its[0].slide + ' + ' + its[n].slide + ' and stays open across the seam'); }
    }
    ok(badSec.length === 0, 'every section opens on one line with its entries, each entry reachable by a click, slide header hidden ' + badSec.join(' | '));
    ok(Math.abs(geo0.h - geo0.want) < 0.6 && Math.abs(geo0.top - geo0.y) < 0.6 && moved === 0, 'header is 100/1080 of the stage and never moves (' + geo0.h.toFixed(1) + ' px)');
    await p.evaluate(() => Deck.go('bio')); await idle(600); h = await hd();
    if (secOrder.includes('bio')) { ok(h.tools >= 4, 'bio controls are in the deck header (' + h.tools + ')'); const b = p.locator('#tools .tg button').nth(1); if (await b.count()) { await b.click(); for (const end = Date.now() + 5000; Date.now() < end && (await b.getAttribute('aria-pressed')) !== 'true';) await p.waitForTimeout(100); ok((await b.getAttribute('aria-pressed')) === 'true', 'a bio control answers from the deck header'); await p.locator('#tools .tg button').first().click(); } }
    const fr0 = h.sections.map((x) => x.label).join('|'); await p.click('#lang'); await p.waitForTimeout(500); const en = (await hd()).sections.map((x) => x.label).join('|'), l2 = await p.evaluate(() => document.documentElement.lang);
    ok(en !== fr0 && l2 === 'en', 'language switch renames the header: ' + en); await p.click('#lang'); await p.waitForTimeout(300);
    await p.locator('#nav .sec.open .sec-b').focus(); await p.keyboard.press('Tab'); ok(await p.evaluate(() => document.activeElement.classList.contains('hi')), 'header entries are reachable with Tab');
    await p.evaluate(() => { document.activeElement.blur(); Deck.go(Deck.items().find((x) => x.on).s); }); await idle();
  }
  await p.click('#org', { force: true }); await p.waitForSelector('.run'); await p.waitForTimeout(300); if (url === base && !live) await p.screenshot({ path: path.join(root, '..', 'deck', 'organiser.png') });
  await p.locator('.run .h button[title="Monter le slide"]').last().click(); const first = await p.evaluate(() => [...new Set(Deck.items().map((x) => x.s))].join('>')); ok(first !== [...new Set(order.map((x) => x.split('/')[0]))].join('>'), 'slide moved: ' + first);
  await p.locator('#panel .it').nth(2).dragTo(p.locator('#panel .it').nth(0), { targetPosition: { x: 60, y: 3 } }); const enc = await p.evaluate(() => Deck.encode()); console.log('    ', enc.slice(0, 120));
  await p.locator('#panel .it input').nth(1).uncheck(); await p.waitForTimeout(300); const enc2 = await p.evaluate(() => Deck.encode()); ok(enc2 !== enc, 'chapter disabled');
  { // the header follows the organiser at once: same order, and a slide with every chapter off disappears
    const secs = () => p.evaluate(() => Deck.header().sections.map((x) => x.slide).join('>')), runs = (await p.evaluate(() => { const o = []; Deck.items().forEach((x) => { if (!x.on) return; const d = DECK.slides[x.s], id = (d.sections && d.sections[x.v]) || d.section || x.s; if (!o.length || o.at(-1).id !== id) o.push({ id, slide: x.s }); }); return o; })).map((x) => x.id).join('>');
    ok((await secs()) === runs, 'header follows the new order: ' + runs);
    const n0 = (await secs()).split('>').length; await p.locator('.run .h button', { hasText: 'Masquer' }).last().click(); await p.waitForTimeout(300); const n1 = (await secs()).split('>').length; ok(n1 === n0 - 1, 'a slide with every chapter off leaves the header (' + n0 + ' → ' + n1 + ')');
    await p.locator('.run .h button', { hasText: 'Afficher' }).last().click(); await p.waitForTimeout(300); ok((await secs()).split('>').length === n0, 'and comes back'); }
  const enc3 = await p.evaluate(() => Deck.encode());
  await p.reload(); await p.waitForTimeout(2500); ok((await p.evaluate(() => Deck.encode())) === enc3, 'order kept after reload');
  const p2 = await (await b.newContext()).newPage(); await p2.goto(url + '#auto=0&deck=' + encodeURIComponent(enc3)); await p2.waitForTimeout(2500); ok((await p2.evaluate(() => Deck.encode())) === enc3, 'order carried by a link');
  await pause(url, errs);
  await play(url, errs);
  ok(errs.length === 0, 'no console error ' + errs.join(' | ')); ok(ext.length === 0, 'no external request ' + ext.join(' ')); await ctx.close();
}
await b.close(); srv.close(); process.exit(bad ? 1 : 0);
