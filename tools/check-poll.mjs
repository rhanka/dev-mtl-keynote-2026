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

// One mocked poll backend per browser context: mode, purge and simulate calls are recorded.
async function mockBackend(ctx, o) {
  const st = Object.assign({ mode: 'rehearsal', admin: true, simulate: true, analysis: true, n: 142, calls: [] }, o || {});
  await ctx.route(API + '/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), origin = req.headers().origin || new URL(base).origin;
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', 'access-control-allow-headers': 'content-type, x-review, x-poll', 'access-control-allow-methods': 'GET, POST, PUT', 'content-type': 'application/json' };
    const json = (status, body) => route.fulfill({ status, headers, body: JSON.stringify(body) });
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const p = u.pathname; if (req.method() !== 'GET') st.calls.push(p.replace('/api/polls/admin/', '') + ' ' + (req.postData() || ''));
    if (p === '/api/polls/results') return json(200, RESULTS(st.n));
    if (p === '/api/polls/analysis') return json(200, { analysis: st.analysis && st.n ? ANALYSIS : null, status: 'open', rev: 7, submitted: st.n });
    if (p.startsWith('/api/polls/admin/') && !st.admin) return json(401, { code: 'unauthenticated' });
    if (p === '/api/polls/admin/mode') { if (req.method() === 'POST') st.mode = JSON.parse(req.postData() || '{}').mode; return json(200, { mode: st.mode }); }
    if (p === '/api/polls/admin/purge') { st.n = 0; return json(200, { ok: true }); }
    if (p === '/api/polls/admin/simulate') return st.simulate ? json(200, { ok: true }) : json(404, { code: 'not_found' });
    return json(404, { code: 'not_found' });
  });
  // the sources of the sync layer, not the copy of the last site build
  for (const f of ['sync.js', 'sync.css']) await ctx.route('**/presenter/' + f + '*', (route) => route.fulfill({ status: 200, contentType: f.endsWith('.js') ? 'text/javascript' : 'text/css', body: fs.readFileSync(path.join(root, 'presenter/src', f), 'utf8') }));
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
    const scr = await ctx.newPage(); await scr.goto(base + '?role=screen&sound=0&sync=off&scenario=fast-track'); await ready(scr);
    let q = await qr(scr); ok(q && q.show === '' && q.vis === 'hidden' && q.modules > 100, 'before the chrono starts: QR built, hidden');
    const svg = await scr.evaluate(() => document.querySelector('#sync-poll-qr svg').outerHTML);
    const gen = (await import(path.join(root, 'slides/ouverture/tools/qr-svg.mjs'))).generateQrSvg('https://dev-mtl-keynote-2026.sent-tech.ca/sondage', { margin: 4 }).svg;
    ok(/ d="([^"]+)"/.exec(svg)[1] === / d="([^"]+)"/.exec(gen)[1], 'same QR modules as the title slide (slides/ouverture/tools/qr-svg.mjs)');
    await scr.evaluate(() => { DeckSync.go('ouverture/qui'); DeckSync.startChrono(); }); await sleep(1300);
    q = await qr(scr); ok(q.show === 'corner' && q.vis === 'visible' && q.w > 100 && q.w < 220, 'chrono running, 0 to 10 min: QR in the corner (' + q.w + ' px wide)'); await shot(scr, 'poll-qr-corner');
    await scr.evaluate(() => DeckSync.go('ouverture/titre')); await sleep(1500);
    ok((await qr(scr)).show === '', 'title slide: no second QR over the slide\'s own');
    await scr.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    q = await qr(scr); ok(q.show === 'full' && q.w > 300, 'usine/seg: QR large (' + q.w + ' px wide)'); await sleep(600); await shot(scr, 'poll-qr-full');
    await scr.evaluate(() => { DeckSync.go('connaissance/inf'); const n = Date.now; Date.now = () => n() + 601000; }); await sleep(2500);
    ok((await qr(scr)).show === '', 'after 10 min of chrono: QR gone');
    await scr.evaluate(() => DeckSync.go('usine/seg')); await sleep(2500);
    ok((await qr(scr)).show === 'full', 'usine/seg after 10 min: QR large again');
    await scr.evaluate(() => { const v = document.createElement('video'); v.id = 'kd-test-clip'; document.querySelector('#stage iframe.on').contentDocument.body.appendChild(v); Object.defineProperty(v, 'paused', { get: () => false }); Object.defineProperty(v, 'readyState', { get: () => 4 }); }); await sleep(1300);
    ok((await qr(scr)).show === '', 'a video playing in the slide: QR hidden');
    await ctx.close(); }
  { const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } }); await mockBackend(ctx);
    for (const role of ['speaker', 'remote']) { const p = await ctx.newPage(); await p.goto(base + '?role=' + role + '&sync=off'); await ready(p); await p.evaluate(() => { DeckSync.startChrono(); DeckSync.go('usine/seg'); }); await sleep(1500); ok((await qr(p)) === null, 'role=' + role + ': no QR overlay'); await p.close(); }
    await ctx.close(); }
  if (process.env.POLL_CHECK !== 'qr') {
    await (await import('./check-poll-admin.mjs')).run({ browser, base, mockBackend, ready, ok, sleep, shot, API });
  }
} finally { await browser.close(); }
console.log(fails ? '\n' + fails + ' check(s) failed' : '\nall poll checks passed'); process.exit(fails ? 1 : 0);
