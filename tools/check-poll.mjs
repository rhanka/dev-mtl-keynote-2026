// Targeted check of the audience-poll wiring of the deck (presenter/src/sync.js "Audience poll", slides/sondage):
//   node tools/check-poll.mjs [--base http://127.0.0.1:8790/] [--shots <dir>]
// The poll backend is mocked in the page (no request leaves the machine): QR on the screen role (corner during the first ten
// minutes, large on usine/seg, hidden over a clip, absent from speaker / remote), mode icon and toggle of the remote, purge at
// back-to-start and simulated feed in rehearsal only, warning when the simulate route answers 404, results chapter.
// sync.js / sync.css are served from presenter/src so the check runs against the sources without a site build.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
let base = arg('base', process.env.DECK_URL || 'http://127.0.0.1:8790/'); if (!base.endsWith('/')) base += '/';
const shots = arg('shots', ''); if (shots) fs.mkdirSync(shots, { recursive: true });
const API = 'https://feedbacks.sent-tech.ca';
let fails = 0; const ok = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ANALYSIS = { schema: 'keynote-poll/analysis@1', source: 'llm', model: 'mock', provider: 'mock', generatedAt: new Date().toISOString(), rev: 7, formatId: 'v2', status: 'open', submitted: 142, lowN: false,
  fr: { title: 'La salle code déjà avec des agents, mais décide encore à la main', findings: [{ sector: 'room', text: '71 % utilisent un agent de code chaque jour.', metricIds: [] }, { sector: 'room', text: '58 % n’ont aucune mémoire partagée entre agents.', metricIds: [] }, { sector: 'manuf', text: 'Le manufacturier délègue moins : 22 % en autonomie.', metricIds: [] }], tensions: [{ text: 'Forte adoption, faible traçabilité des décisions.', metricIds: [] }], lifecycleTakeaway: 'Le goulot se déplace du code vers la décision.', notice: 'Analyse générée par IA à partir des agrégats' },
  en: { title: 'The room already codes with agents, but still decides by hand', findings: [{ sector: 'room', text: '71% use a coding agent every day.', metricIds: [] }, { sector: 'room', text: '58% have no memory shared between agents.', metricIds: [] }, { sector: 'manuf', text: 'Manufacturing delegates less: 22% autonomous.', metricIds: [] }], tensions: [{ text: 'High adoption, low decision traceability.', metricIds: [] }], lifecycleTakeaway: 'The bottleneck moves from code to decision.', notice: 'AI-generated analysis from aggregates' } };
const opt = (id, fr, en, n, pct) => ({ id, short: fr, fr, en, n, pct, masked: false });
const RESULTS = (n) => ({ status: 'open', rev: 7, updatedAt: new Date().toISOString(), rules: { minCellSize: 5, minTypeSize: 10, lowNThreshold: 120 },
  funnel: { enrolled: n + 9, returnedWithin30m: 0, submitted: n, complete: Math.round(n * .8), partial: n - Math.round(n * .8), lowN: n < 120, byScope: { enterprise: Math.round(n * .6), personal: Math.round(n * .25), both: n - Math.round(n * .6) - Math.round(n * .25) }, byDepth: { fast: n, deep: 0 }, openFeedbackCount: null },
  stats: n ? [{ id: 'code_tools', tier: 'core', type: 'multi', n, label: { fr: 'Quels outils de code IA utilisez-vous ?', en: 'Which AI coding tools do you use?' }, options: [opt('agent', 'Agent en terminal', 'Terminal agent', Math.round(n * .71), 71), opt('ide', 'Assistant IDE', 'IDE assistant', Math.round(n * .52), 52)] },
    { id: 'memory', tier: 'core', type: 'single', n, label: { fr: 'Vos agents ont-ils une mémoire partagée ?', en: 'Do your agents share a memory?' }, options: [opt('none', 'Aucune', 'None', Math.round(n * .58), 58), opt('team', 'Par équipe', 'Per team', Math.round(n * .3), 30)] }] : [] });

const SLIDE = (st) => ({ schema: 'keynote-poll/slide@1', generatedAt: new Date().toISOString(), rev: 7, currentRev: 7, stale: false, status: 'open', mode: st.mode, llm: st.analysis, badge: st.analysis ? null : { fr: 'sans LLM', en: 'without LLM' }, source: st.n < 5 ? 'empty' : st.analysis ? 'llm' : 'rules-fallback', model: 'mock',
  counts: { submitted: st.n, complete: Math.round(st.n * .8), partial: st.n - Math.round(st.n * .8), enrolled: st.n + 9, simulated: st.mode === 'rehearsal' ? st.n : 0, real: st.mode === 'rehearsal' ? 0 : st.n, lowN: st.n < 120 },
  fr: { title: ANALYSIS.fr.title, facts: st.n < 5 ? [] : ANALYSIS.fr.findings.map((f) => ({ text: f.text, sector: f.sector, figures: [] })), takeaway: ANALYSIS.fr.lifecycleTakeaway, notice: ANALYSIS.fr.notice },
  en: { title: ANALYSIS.en.title, facts: st.n < 5 ? [] : ANALYSIS.en.findings.map((f) => ({ text: f.text, sector: f.sector, figures: [] })), takeaway: ANALYSIS.en.lifecycleTakeaway, notice: ANALYSIS.en.notice } });
// One mocked poll backend per browser context: mode, purge and simulate calls are recorded.
async function mockBackend(ctx, o) {
  const st = Object.assign({ mode: 'rehearsal', admin: true, simulate: true, analysis: true, slide: true, n: 142, calls: [], subs: [] }, o || {});
  await ctx.route(API + '/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), origin = req.headers().origin || new URL(base).origin;
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, x-review, x-poll', 'access-control-allow-methods': 'GET, POST, PUT', 'content-type': 'application/json' };
    const json = (status, body) => route.fulfill({ status, headers, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (st.down) return route.abort();
    const p = u.pathname; if (p === '/api/polls/report/subscribe') { st.subs.push(req.postData()); return json(200, { ok: true, subscribed: true }); }
    if (req.method() !== 'GET') st.calls.push(p.replace('/api/polls/admin/', '') + ' ' + (req.postData() || ''));
    if (p === '/api/polls/results') return json(200, RESULTS(st.n));
    if (p === '/api/polls/analysis') return json(200, { analysis: st.analysis && st.n ? ANALYSIS : null, status: 'open', rev: 7, submitted: st.n });
    if (p.startsWith('/api/polls/admin/') && !st.admin) return json(401, { code: 'unauthenticated' });
    if (p === '/api/polls/admin/mode') { if (req.method() === 'POST') { const b = JSON.parse(req.postData() || '{}'); if (st.mode === 'live' && b.mode === 'rehearsal' && b.force !== true) return json(409, { code: 'live_mode' }); if (b.mode === 'live' && st.mode !== 'live') st.n = 0; st.mode = b.mode; } return json(200, { mode: st.mode }); }
    if (p === '/api/polls/admin/reset') { if (st.mode === 'live') return json(409, { code: 'live_mode' }); st.n = 0; return json(200, { ok: true }); }
    if (p === '/api/polls/analysis/slide') return st.slide ? json(200, SLIDE(st)) : json(404, { code: 'not_found' });
    if (p === '/api/polls/admin/simulate') return st.simulate ? json(200, { ok: true }) : json(404, { code: 'not_found' });
    return json(404, { code: 'not_found' });
  });
  // the sources of the sync layer, not the copy of the last site build
  for (const f of ['sync.js', 'sync.css']) await ctx.route('**/presenter/' + f + '*', (route) => route.fulfill({ status: 200, contentType: f.endsWith('.js') ? 'text/javascript' : 'text/css', body: fs.readFileSync(path.join(root, 'presenter/src', f), 'utf8') }));
  // deck/deck-data.js as it is now; its `qr: false` (no poll QR in the deck, the default) is lifted so the QR feature stays checked,
  // except with { deckAsIs: true } (the check of the default: no QR anywhere)
  await ctx.route('**/deck-data.js*', (route) => { const src = fs.readFileSync(path.join(root, 'deck/deck-data.js'), 'utf8'); route.fulfill({ status: 200, contentType: 'text/javascript', body: st.deckAsIs ? src : src.replace(/(\n\s*poll: \{[^}\n]*?),\s*qr: false/, '$1') }); });
  // the results slide as built now (slides/sondage/dist), with the deck bridge the site build adds
  await ctx.route('**/slides/sondage.html*', (route) => { const h = fs.readFileSync(path.join(root, 'slides/sondage/dist/sondage.html'), 'utf8'), k = h.lastIndexOf('</body>'), br = '<script data-deck-bridge>' + fs.readFileSync(path.join(root, 'deck/bridge.js'), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>'; route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: h.slice(0, k) + br + h.slice(k) }); });
  return st;
}
const ready = (page) => page.waitForFunction(() => window.DeckSync && window.Presenter && window.Deck && window.Deck.state().slide, null, { timeout: 30000 });
const qr = (page) => page.evaluate(() => { const e = document.getElementById('sync-poll-qr'); if (!e) return null; const r = e.getBoundingClientRect(); return { show: e.dataset.show, w: Math.round(r.width), vis: getComputedStyle(e).visibility, modules: (e.querySelector('path').getAttribute('d').match(/M/g) || []).length }; });
const shot = async (page, name) => { if (shots) await page.screenshot({ path: path.join(shots, name + '.png') }); };

const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
try {
  // ---------- 1. QR on the screen ----------
  console.log('QR overlay (role=screen)');
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); await mockBackend(ctx);
    const scr = await ctx.newPage(); await scr.goto(base + '?role=screen&sound=0&sync=off&poll=' + encodeURIComponent(API) + '&scenario=full-track'); await ready(scr);
    let q = await qr(scr); ok(q && q.show === '' && q.vis === 'hidden' && q.modules > 100, 'before the chrono starts: QR built, hidden');
    const svg = await scr.evaluate(() => document.querySelector('#sync-poll-qr svg').outerHTML);
    const gen = (await import(path.join(root, 'slides/ouverture/tools/qr-svg.mjs'))).generateQrSvg('https://dev-mtl-keynote-2026.sent-tech.ca/sondage', { margin: 4 }).svg;
    ok(/ d="([^"]+)"/.exec(svg)[1] === / d="([^"]+)"/.exec(gen)[1], 'same QR modules as the title slide (slides/ouverture/tools/qr-svg.mjs)');
    await scr.evaluate(() => { DeckSync.go('ouverture/qui'); DeckSync.startChrono(); }); await sleep(1300);
    q = await qr(scr); ok(q.show === 'corner' && q.vis === 'visible' && q.w > 100 && q.w < 220, 'chrono running, before connaissance/inf: QR in the corner (' + q.w + ' px wide)'); await shot(scr, 'poll-qr-corner');
    await scr.evaluate(() => DeckSync.go('ouverture/titre')); await sleep(1500);
    ok((await qr(scr)).show === '', 'title slide: no second QR over the slide\'s own');
    await scr.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    q = await qr(scr); ok(q.show === 'full' && q.w > 300, 'usine/seg: QR large (' + q.w + ' px wide)'); await sleep(600); await shot(scr, 'poll-qr-full');
    await scr.evaluate(() => DeckSync.go('usine/brk')); await sleep(2500);
    ok((await qr(scr)).show === 'corner', 'usine/brk, the chapter before usine/seg: corner');
    await scr.evaluate(() => DeckSync.go('connaissance/inf')); await sleep(2500);
    ok((await qr(scr)).show === '' && await scr.evaluate(() => DeckSync.chrono().running), 'connaissance/inf, chrono still running: QR gone');
    await scr.evaluate(() => DeckSync.go('decision/blind')); await sleep(2500);
    ok((await qr(scr)).show === '', 'decision/blind: no QR (never from connaissance/inf onward)');
    await scr.evaluate(() => DeckSync.go('journee/agenda')); await sleep(2500);
    ok((await qr(scr)).show === '', 'last chapter: no QR');
    await scr.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    ok((await qr(scr)).show === 'full', 'back on usine/seg: QR large again');
    await scr.evaluate(() => { const v = document.createElement('video'); v.id = 'kd-test-clip'; document.querySelector('#stage iframe.on').contentDocument.body.appendChild(v); Object.defineProperty(v, 'paused', { get: () => false }); Object.defineProperty(v, 'readyState', { get: () => 4 }); }); await sleep(1300);
    ok((await qr(scr)).show === '', 'a video playing in the slide: QR hidden');
    await ctx.close(); }
  // the deck as it is: with `qr: false` in deck/deck-data.js, no poll QR anywhere and no simulated feed
  if (/\n\s*poll: \{[^}\n]*qr: false/.test(fs.readFileSync(path.join(root, 'deck/deck-data.js'), 'utf8'))) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const st = await mockBackend(ctx, { deckAsIs: true });
    await ctx.route('**/slides/ouverture.html*', (route) => { const h = fs.readFileSync(path.join(root, 'slides/ouverture/dist/ouverture.html'), 'utf8'), k = h.lastIndexOf('</body>'), br = '<script data-deck-bridge>' + fs.readFileSync(path.join(root, 'deck/bridge.js'), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>'; route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: h.slice(0, k) + br + h.slice(k) }); });
    const scr = await ctx.newPage(); await scr.goto(base + '?role=screen&sound=0&sync=off&poll=' + encodeURIComponent(API) + '&scenario=full-track'); await ready(scr);
    const seen = [];
    for (const ch of ['ouverture/qui', 'usine/brk', 'usine/seg', 'connaissance/inf']) { await scr.evaluate((c) => { DeckSync.startChrono(); DeckSync.go(c); }, ch); await sleep(2200); seen.push((await qr(scr)).show); }
    ok(seen.every((x) => x === ''), 'qr: false — no corner QR, no large QR on the screen (' + JSON.stringify(seen) + ')');
    await scr.evaluate(() => DeckSync.go('ouverture/titre')); await sleep(2500);
    const tt = await scr.evaluate(() => { const d = document.querySelector('#stage iframe.on').contentDocument; return /sondage|Live poll/i.test(d.body.innerText); }); ok(!tt, 'qr: false — the title slide has no poll block'); await shot(scr, 'poll-noqr-title');
    await scr.evaluate(() => DeckSync.go('sondage/resultats')); await scr.waitForFunction(() => Deck.state().slide === 'sondage', null, { timeout: 15000 }); await sleep(2000);
    const rq = await scr.evaluate(() => { const e = document.querySelector('#stage iframe.on').contentDocument.querySelector('.sr-qr'); return getComputedStyle(e).display; }); ok(rq === 'none', 'qr: false — the results slide shows no QR'); await shot(scr, 'poll-noqr-results');
    const rem = await ctx.newPage(); await rem.goto(base + '?role=remote&sync=off&scenario=full-track&poll=' + encodeURIComponent(API)); await ready(rem); await rem.waitForFunction(() => document.getElementById('sync-poll-btn').dataset.pollMode === 'rehearsal', null, { timeout: 15000 });
    await rem.evaluate(() => { DeckSync.go('usine/brk'); }); await sleep(800); await rem.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    ok(st.calls.filter((c) => /^simulate/.test(c)).length === 0, 'qr: false — reaching usine/seg starts no simulated feed');
    await ctx.close(); }
  // A/B switch (deck/deck-data.js poll.variant): every QR of the deck follows it
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); await mockBackend(ctx);
    await ctx.route('**/deck-data.js*', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(root, 'deck/deck-data.js'), 'utf8').replace(/(\n\s*poll: \{)[^}\n]*\}/, "$1 variant: 'b' }") }));
    await ctx.route('**/slides/ouverture.html*', (route) => { const h = fs.readFileSync(path.join(root, 'slides/ouverture/dist/ouverture.html'), 'utf8'), k = h.lastIndexOf('</body>'), br = '<script data-deck-bridge>' + fs.readFileSync(path.join(root, 'deck/bridge.js'), 'utf8').replace(/<\/script/gi, '<\\/script') + '</script>'; route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: h.slice(0, k) + br + h.slice(k) }); });
    const scr = await ctx.newPage(); await scr.goto(base + '?role=screen&sound=0&sync=off&poll=' + encodeURIComponent(API) + '&scenario=full-track'); await ready(scr);
    const genB = (await import(path.join(root, 'slides/ouverture/tools/qr-svg.mjs'))).generateQrSvg('https://dev-mtl-keynote-2026.sent-tech.ca/sondage/b', { margin: 4 }).svg;
    const got = await scr.evaluate(() => ({ d: document.querySelector('#sync-poll-qr path').getAttribute('d'), path: document.querySelector('.sync-poll-qr-path').textContent }));
    ok(got.d === / d="([^"]+)"/.exec(genB)[1] && got.path === '/sondage/b', 'variant b in deck-data.js: the QR of the screen is the one of /sondage/b');
    await scr.evaluate(() => DeckSync.go('ouverture/titre')); await sleep(2500);
    const tv = await scr.evaluate(() => { const f = document.querySelector('#stage iframe.on'), w = f.contentWindow; return { b: w.OUVERTURE_DATA.pollB.url, txt: f.contentDocument.body.innerText.includes('/sondage/b') || null }; });
    ok(tv.b === 'https://dev-mtl-keynote-2026.sent-tech.ca/sondage/b', 'variant b: the title slide carries the QR of /sondage/b (' + tv.b + ')'); await shot(scr, 'poll-variant-b-title');
    await ctx.close(); }
  // a scenario that hides usine/seg: the large QR and the simulated feed move to the last chapter it shows before it
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const st = await mockBackend(ctx);
    const rem = await ctx.newPage(); await rem.goto(base + '?role=remote&sync=off&scenario=fast-track&poll=' + encodeURIComponent(API)); await ready(rem);
    const anchor = await rem.evaluate(() => { const ord = Presenter.order(), all = Deck.items().map((x) => x.s + '/' + x.v); return all.slice(0, all.indexOf('usine/seg') + 1).reverse().find((k) => ord.indexOf(k) >= 0); });
    await rem.waitForFunction(() => document.getElementById('sync-poll-btn').dataset.pollMode === 'rehearsal', null, { timeout: 15000 });
    await rem.evaluate(() => { DeckSync.go('ouverture/qui'); DeckSync.startChrono(); }); await sleep(800); await rem.evaluate((a) => DeckSync.go(a), anchor); await sleep(2500);
    ok(st.calls.filter((c) => /^simulate/.test(c)).length === 1, 'fast-track (usine/seg ' + (anchor === 'usine/seg' ? 'shown' : 'hidden') + '): simulated feed starts on ' + anchor);
    const scr = await ctx.newPage(); await scr.goto(base + '?role=screen&sound=0&sync=off&scenario=fast-track&poll=' + encodeURIComponent(API)); await ready(scr);
    await scr.evaluate((a) => { DeckSync.startChrono(); DeckSync.go(a); }, anchor); await sleep(2500);
    ok((await qr(scr)).show === 'full', 'fast-track: QR large on ' + anchor);
    await scr.evaluate(() => DeckSync.go('connaissance/inf')); await sleep(2500);
    ok((await qr(scr)).show === '', 'fast-track: no QR on connaissance/inf');
    await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); await mockBackend(ctx);
    for (const role of ['speaker', 'remote']) { const p = await ctx.newPage(); await p.goto(base + '?role=' + role + '&sync=off&poll=' + encodeURIComponent(API)); await ready(p); await p.evaluate(() => { DeckSync.startChrono(); DeckSync.go('usine/seg'); }); await sleep(1500); ok((await qr(p)) === null, 'role=' + role + ': no QR overlay'); await p.close(); }
    await ctx.close(); }
  // ---------- 2. results chapter ----------
  console.log('Results chapter (sondage/resultats)');
  const slideState = (page) => page.evaluate(() => { const f = Array.from(document.querySelectorAll('#stage iframe')).find((x) => /slides\/sondage\.html/.test(x.getAttribute('src') || '')); if (!f || !f.contentDocument || !f.contentDocument.querySelector('.sr')) return null; const d = f.contentDocument; const sr = d.querySelector('.ss-stage').getBoundingClientRect(); return { fits: sr.left >= -1 && sr.top >= -1 && sr.right <= f.clientWidth + 1 && sr.bottom <= f.clientHeight + 1, on: f.classList.contains('on'), state: d.querySelector('.sr').dataset.state, title: d.querySelector('.sr-title').textContent, ill: d.querySelector('.sr').dataset.illustrative === '1', kicker: d.querySelector('.sr-kicker').textContent, qr: f.contentWindow.SONDAGE_DATA.poll.url, qrSame: d.querySelector('.sr-qr-code path').getAttribute('d') === (document.querySelector('#sync-poll-qr path') || { getAttribute: () => '' }).getAttribute('d'), facts: d.querySelectorAll('.sr-fact').length, n: d.querySelector('.sr-count-n').textContent, tag: d.querySelector('.sr-tag').textContent, notice: d.querySelector('.sr-notice').textContent, model: !!(f.contentWindow.SondageSlide && f.contentWindow.SondageSlide.model()) }; });
  for (const scn of ['fast-track', 'full-track']) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); await mockBackend(ctx);
    const scr = await ctx.newPage(); await scr.goto(base + '?role=screen&sound=0&sync=off&poll=' + encodeURIComponent(API) + '&scenario=' + scn); await ready(scr);
    const ord = await scr.evaluate(() => Presenter.order()), at = ord.indexOf('sondage/resultats');
    ok(at > 0 && ord[at - 1] === 'delegation/org' && /^journee\//.test(ord[at + 1] || ''), scn + ': sondage/resultats is chapter ' + (at + 1) + ' of ' + ord.length + ', right after delegation/org');
    if (scn === 'fast-track') {
      await scr.evaluate(() => DeckSync.go('delegation/org')); await sleep(3500);
      let st = await slideState(scr); ok(st && !st.on && st.model && st.state === 'facts', 'on delegation/org the results slide is already loaded with its data (fetched ahead)');
      await scr.evaluate(() => DeckSync.go('sondage/resultats')); await scr.waitForFunction(() => Deck.state().slide === 'sondage', null, { timeout: 15000 }); await sleep(2500);
      st = await slideState(scr); ok(st && st.on && st.fits && st.state === 'facts' && st.facts === 3 && st.n === '142' && !st.ill && /agents/.test(st.title) && /Répétition/i.test(st.tag), 'results: headline, 3 facts, 142 answers, rehearsal tag, not illustrative');
      ok(/\/sondage\/resultats\/$/.test(st.qr) && !st.qrSame, 'the QR of the slide opens the results page (' + st.qr + '), not the questionnaire'); await shot(scr, 'poll-results-facts');
      ok((await qr(scr)).show === '', 'results chapter: no QR overlay from the deck (the slide has its own)');
      await scr.evaluate(() => DeckSync.toggleLang && document.querySelector('#stage iframe.on').contentWindow.SondageSlide.setLang('en')); await sleep(400);
      st = await slideState(scr); ok(/room already codes/.test(st.title), 'results in English');
    }
    await ctx.close();
  }
  for (const [what, o, want] of [['no pre-rendered slide route: public analysis + results', { slide: false }, 'facts'], ['no analysis at all: counts and leading answers only', { slide: false, analysis: false }, 'counts'], ['no answer yet: illustrative synthesis', { n: 0 }, 'illustrative'], ['backend out of reach: illustrative synthesis', { down: true }, 'illustrative']]) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); await mockBackend(ctx, o);
    const scr = await ctx.newPage(); await scr.goto(base + '?role=screen&sound=0&sync=off&poll=' + encodeURIComponent(API) + '&scenario=fast-track'); await ready(scr);
    await scr.evaluate(() => DeckSync.go('sondage/resultats')); await scr.waitForFunction(() => Deck.state().slide === 'sondage', null, { timeout: 15000 }); await sleep(2500);
    const st = await slideState(scr); ok(st && (want === 'illustrative' ? st.ill && st.state === 'facts' && st.facts >= 3 && /Données illustratives — résultats réels disponibles ultérieurement/.test(st.kicker) && /illustratives/i.test(st.tag) : !st.ill && st.state === want) && (want !== 'counts' || st.facts === 2), what + ' -> ' + want + (st ? ' (' + st.n + ' answers, ' + st.facts + ' lines)' : '')); await shot(scr, 'poll-results-' + want + (o.slide === false ? '-public' : o.down ? '-down' : ''));
    if (o.n === 0) { await scr.evaluate(() => document.querySelector('#stage iframe.on').contentWindow.SondageSlide.setLang('en')); await sleep(300); const en = await slideState(scr); ok(/Illustrative data — real results available later/.test(en.kicker), 'illustrative label in English'); }
    await ctx.close();
  }

  // ---------- results page (QR of the slide) ----------
  console.log('Results page (sondage/resultats/)');
  for (const [n, lang] of [[0, 'fr'], [142, 'en']]) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const st = await mockBackend(ctx, { n });
    await ctx.route('**/sondage/resultats/**', (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(root, 'polls/resultats.html'), 'utf8').replace('__POLL_API__', API) }));
    const pg = await ctx.newPage(); await pg.goto(base + 'sondage/resultats/?lang=' + lang); await sleep(1500);
    const v = await pg.evaluate(() => ({ title: document.getElementById('title').textContent, res: !document.getElementById('res').hidden, wait: !document.getElementById('wait').hidden, facts: document.querySelectorAll('#facts li').length }));
    if (!n) { ok(v.wait && !v.res && v.title === 'Résultats bientôt disponibles', 'no result yet: waiting page « ' + v.title + ' »');
      await pg.fill('#email', 'ada@example.org'); await pg.click('#go'); await sleep(300); ok(st.subs.length === 0, 'sign-up without the consent box: nothing sent');
      await pg.check('#consent'); await pg.click('#go'); await pg.waitForSelector('#msg.ok'); ok(st.subs.length === 1 && /"email":"ada@example.org","lang":"fr","consent":true/.test(st.subs[0]), 'sign-up to receive the report: sent with consent (' + st.subs[0] + ')'); await shot(pg, 'poll-page-wait'); }
    else { ok(v.res && !v.wait && v.facts === 3 && /room already codes/.test(v.title), 'results available: synthesis shown in English (' + v.facts + ' facts)'); await shot(pg, 'poll-page-results'); }
    await ctx.close();
  }

  // ---------- 3. remote: mode icon, toggle, purge at restart, simulated feed ----------
  console.log('Remote admin (role=remote)');
  const mode = (page, id) => page.evaluate((i) => { const b = document.getElementById(i || 'sync-poll-btn'); return b ? { mode: b.dataset.pollMode, hidden: b.hidden, title: b.title } : null; }, id);
  const waitMode = (page, m) => page.waitForFunction((w) => { const b = document.getElementById('sync-poll-btn'); return b && b.dataset.pollMode === w; }, m, { timeout: 15000 });
  const count = (st, re) => st.calls.filter((c) => re.test(c)).length;
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); const st = await mockBackend(ctx);
    const rem = await ctx.newPage(); await rem.goto(base + '?role=remote&sync=off&scenario=full-track&poll=' + encodeURIComponent(API)); await ready(rem); await waitMode(rem, 'rehearsal');
    let m = await mode(rem); ok(m.mode === 'rehearsal' && !m.hidden && /répétition/i.test(m.title), 'mode from the backend: rehearsal icon (' + m.title + ')'); await shot(rem, 'poll-remote-rehearsal');
    const box = await rem.evaluate(() => { const r = document.getElementById('sync-poll-btn').getBoundingClientRect(); return { w: r.width, h: r.height, in: r.left >= 0 && r.right <= innerWidth }; }); ok(box.in && box.w >= 28, 'icon inside the top bar of the phone (' + Math.round(box.w) + ' px)');
    await rem.evaluate(() => { DeckSync.go('ouverture/qui'); DeckSync.startChrono(); }); await sleep(800);
    ok(count(st, /^simulate/) === 0 && count(st, /^reset/) === 0, 'before usine/seg: nothing sent');
    await rem.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    ok(count(st, /^simulate \{"count":147,"durationSec":240\}/) === 1, 'rehearsal, reaching usine/seg: simulated feed started once (count 147, 240 s)');
    await rem.evaluate(() => DeckSync.go('usine/brk')); await sleep(1500); await rem.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    ok(count(st, /^simulate/) === 1, 'back on usine/seg in the same run: not started twice');
    await rem.evaluate(() => DeckSync.goHome()); await sleep(2500);
    ok(count(st, /^reset/) === 1 && st.n === 0, 'rehearsal, back to start: answers reset by the backend (after its backup)');
    await rem.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    ok(count(st, /^simulate/) === 2, 'next run: simulated feed again on usine/seg');
    await rem.tap('#sync-poll-btn'); await rem.waitForSelector('#sync-poll-confirm:not([hidden]) #sync-poll-confirm-ok'); await shot(rem, 'poll-remote-confirm');
    ok(count(st, /^mode/) === 0 && st.mode === 'rehearsal', 'tap on the icon: confirmation first, nothing sent');
    await rem.tap('#sync-poll-confirm-cancel'); await sleep(300); ok(st.mode === 'rehearsal' && await rem.evaluate(() => document.getElementById('sync-poll-confirm').hidden), 'cancel: still rehearsal');
    await rem.tap('#sync-poll-btn'); await rem.waitForSelector('#sync-poll-confirm:not([hidden]) #sync-poll-confirm-ok'); await rem.tap('#sync-poll-confirm-ok'); await waitMode(rem, 'live');
    m = await mode(rem); ok(st.mode === 'live' && count(st, /^mode \{"mode":"live"\}/) === 1 && /run réel/i.test(m.title), 'one tap: live run (backend purges once after its backup), red dot'); await sleep(300); await shot(rem, 'poll-remote-live');
    const before = st.calls.length;
    await rem.evaluate(() => DeckSync.goHome()); await sleep(2000); await rem.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    ok(st.calls.length === before, 'live run: back to start purges nothing, usine/seg simulates nothing');
    await rem.tap('#sync-poll-btn'); await rem.waitForSelector('#sync-poll-confirm:not([hidden]) #sync-poll-confirm-ok'); await rem.tap('#sync-poll-confirm-ok'); await waitMode(rem, 'rehearsal');
    ok(count(st, /^mode \{"mode":"rehearsal","force":true\}/) === 1, 'back to rehearsal: confirmed, sent with force');
    await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const st = await mockBackend(ctx, { simulate: false });
    const rem = await ctx.newPage(); await rem.goto(base + '?role=remote&sync=off&scenario=full-track&poll=' + encodeURIComponent(API)); await ready(rem); await waitMode(rem, 'rehearsal');
    await rem.evaluate(() => DeckSync.go('usine/seg')); await rem.waitForSelector('#sync-poll-toast:not([hidden])', { timeout: 10000 });
    const t = await rem.evaluate(() => document.getElementById('sync-poll-toast').textContent); ok(/404/.test(t) && count(st, /^simulate/) === 1, 'simulate route absent (404): small warning "' + t + '"'); await shot(rem, 'poll-remote-warn');
    await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); const st = await mockBackend(ctx, { admin: false });
    const rem = await ctx.newPage(); await rem.goto(base + '?role=remote&sync=off&scenario=full-track&poll=' + encodeURIComponent(API)); await ready(rem); await waitMode(rem, 'unauth');
    await rem.evaluate(() => { DeckSync.goHome(); DeckSync.go('usine/seg'); }); await sleep(2500);
    ok(st.calls.length === 0, 'not signed in as poll admin: lock badge, no purge, no simulation');
    await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); const st = await mockBackend(ctx, { mode: 'live' });
    const spk = await ctx.newPage(); await spk.goto(base + '?role=speaker&sync=off&poll=' + encodeURIComponent(API)); await ready(spk); await waitMode(spk, 'live');
    await spk.click('#sync-poll-btn'); await sleep(500);
    ok(!(await spk.$('#sync-poll-confirm:not([hidden])')) && st.calls.length === 0, 'speaker view: shows the mode (live), does not change it'); await shot(spk, 'poll-speaker-live');
    await spk.evaluate(() => { DeckSync.goHome(); DeckSync.go('usine/seg'); }); await sleep(2000); ok(st.calls.length === 0, 'speaker view: never purges, never simulates');
    await ctx.close(); }
} finally { await browser.close(); }
console.log(fails ? '\n' + fails + ' check(s) failed' : '\nall poll checks passed'); process.exit(fails ? 1 : 0);
