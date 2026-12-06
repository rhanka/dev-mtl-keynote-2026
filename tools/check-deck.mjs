// End-to-end check of the deck player on the built site, over http and file://.
// With `--base https://host/` (or DECK_URL) it checks the published site instead: certificate, every file of the local
// site/ served 200 with the right content type and the same bytes, robots/noindex, then the same deck walk over that URL.
// Conditional mode (CI): CHECK_CHANGED=<paths> or CHECK_SINCE=<git ref> selects only the affected test groups
// (always socle; slides/<id>/** -> those slides 2D; cinematic/** -> 3D; presenter/** or deck/** -> viewer;
// polls/** or review/** -> /sondage & comments; tools/check-deck.mjs or .github/** -> socle + sample of each family).
// Full mode (all 55 chapters): CHECK_FULL=1, --full, --base, or default when neither CHECK_CHANGED nor CHECK_SINCE is set.
import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process';
const tStart = Date.now();
const repoRoot = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const root = path.join(repoRoot, 'site');
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.txt': 'text/plain', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const arg = process.argv.indexOf('--base'); let live = arg > 0 ? process.argv[arg + 1] : process.env.DECK_URL; if (live && !live.endsWith('/')) live += '/';

function readKnownSlides() {
  try {
    const src = fs.readFileSync(path.join(root, 'deck-data.js'), 'utf8');
    const win = {}; new Function('window', src)(win);
    if (win.DECK && Array.isArray(win.DECK.order)) return win.DECK.order;
  } catch {}
  return ['ouverture', 'bio', 'usine', 'connaissance', 'decision', 'delegation', 'journee'];
}

function resolvePlan() {
  const only = process.env.CHECK_ONLY || '';
  if (only === 'pause' || only === 'sync' || only === 'scenarios') {
    return { mode: 'only', only, groups: [only], reasons: [{ group: only, why: 'CHECK_ONLY=' + only }] };
  }
  const wantFull = Boolean(live) || process.env.CHECK_FULL === '1' || process.argv.includes('--full')
    || (process.env.CHECK_CHANGED === undefined && !process.env.CHECK_SINCE);
  if (wantFull) {
    const why = live ? '--base ' + live : (process.env.CHECK_FULL === '1' || process.argv.includes('--full')) ? 'CHECK_FULL=1 / --full (vérification complète demandée)' : 'mode complet par défaut (ni CHECK_CHANGED ni CHECK_SINCE)';
    return {
      mode: 'full',
      groups: ['socle', 'full-walk (55 chapitres)', 'viewer', 'cinematic', 'polls-review'],
      reasons: [{ group: 'complet', why }]
    };
  }
  let files = [], baseLabel = process.env.CHECK_BASE || '', gitFallback = false;
  if (process.env.CHECK_CHANGED !== undefined) {
    files = process.env.CHECK_CHANGED.split(/[\r\n,]+/).map((s) => s.trim().replace(/^\.\//, '')).filter(Boolean);
    if (!baseLabel) baseLabel = 'CHECK_CHANGED';
  } else if (process.env.CHECK_SINCE) {
    baseLabel = process.env.CHECK_SINCE;
    try {
      const out = execFileSync('git', ['diff', '--name-only', process.env.CHECK_SINCE + '..HEAD'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      files = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    } catch (e) {
      gitFallback = true;
    }
  }
  const knownSlides = new Set(readKnownSlides());
  const slideFiles = new Map(); // slideId -> [files]
  const cineTargets = new Set(), cineFiles = [];
  const viewerFiles = [], deckFiles = [], pollsFiles = [], metaFiles = [];
  for (const f of files) {
    const ms = /^slides\/([^/]+)\//.exec(f);
    if (ms && knownSlides.has(ms[1])) {
      if (!slideFiles.has(ms[1])) slideFiles.set(ms[1], []);
      slideFiles.get(ms[1]).push(f);
    }
    if (f.startsWith('cinematic/')) {
      cineFiles.push(f);
      if (/cinematic\/src\/(40-factory|42-robots|50-avatar)\.js$|cinematic\/dist\/avatar\.js$/.test(f)) cineTargets.add('usine/y26');
      else if (/cinematic\/(src\/45-connaissance\.js|tools\/extract-connaissance\.mjs)$/.test(f)) cineTargets.add('connaissance/inf');
      else if (/cinematic\/(src\/46-delegation\.js|tools\/extract-delegation\.mjs)$/.test(f)) cineTargets.add('delegation/graph');
      else if (/cinematic\/src\/60-stage\.js$/.test(f)) cineTargets.add('bio/1994');
      else cineTargets.add('usine/y26'); // transition témoin par défaut
    }
    if (f.startsWith('presenter/') || f.startsWith('deck/')) {
      viewerFiles.push(f);
      if (f.startsWith('deck/')) deckFiles.push(f);
    }
    if (f.startsWith('polls/') || f.startsWith('review/')) pollsFiles.push(f);
    if (f === 'tools/check-deck.mjs' || f.startsWith('.github/') || /^tools\/(build-site|harden-site|publish-media)\.mjs$/.test(f) || /^package(-lock)?\.json$/.test(f)) {
      metaFiles.push(f);
    }
  }
  const isSample = gitFallback || metaFiles.length > 0;
  const slides = [...slideFiles.keys()];
  const cinematic = [...cineTargets];
  const viewer = viewerFiles.length > 0;
  let viewerSample = false;
  let pollsReview = pollsFiles.length > 0;
  const reasons = [
    { group: 'socle', why: 'toujours actif (chargement, en-tête, suivant/précédent, 0 erreur console / requête externe)' }
  ];
  const summarize = (xs) => xs.length <= 3 ? xs.join(', ') : xs.slice(0, 3).join(', ') + ' (+' + (xs.length - 3) + ')';
  for (const id of slides) reasons.push({ group: 'slides[' + id + ']', why: summarize(slideFiles.get(id)) });
  if (cineFiles.length) reasons.push({ group: 'cinematic[' + cinematic.join(',') + ']', why: summarize(cineFiles) });
  if (viewer) reasons.push({ group: 'viewer', why: summarize(viewerFiles) + (deckFiles.length ? ' (+ organiseur)' : '') });
  if (pollsFiles.length) reasons.push({ group: 'polls-review', why: summarize(pollsFiles) });
  if (isSample) {
    const why = gitFallback ? 'CHECK_SINCE introuvable -> repli sur un échantillon de chaque famille' : summarize(metaFiles) + ' -> échantillon de chaque famille';
    reasons.push({ group: 'sample', why });
    if (!slides.length) slides.push('ouverture');
    if (!cinematic.length) cinematic.push('usine/y26');
    if (!viewer) viewerSample = true;
    pollsReview = true;
  }
  const groups = ['socle'];
  if (slides.length) groups.push('slides[' + slides.join(',') + ']');
  if (cinematic.length) groups.push('cinematic[' + cinematic.join(',') + ']');
  if (viewer) groups.push('viewer' + (deckFiles.length ? '+organiser' : ''));
  else if (viewerSample) groups.push('viewer-sample');
  if (pollsReview) groups.push('polls-review');
  return { mode: 'conditional', baseLabel, files, slides, cinematic, viewer, viewerSample, deckChanged: deckFiles.length > 0, pollsReview, isSample, groups, reasons };
}

const plan = resolvePlan();
console.log('=== check-deck (mode: ' + (plan.mode === 'full' ? 'complet — 55 chapitres' : plan.mode === 'only' ? 'only:' + plan.only : 'conditionnel') + ') ===');
if (plan.mode === 'conditional') console.log('base     : ' + plan.baseLabel + ' (' + plan.files.length + ' fichier(s) modifié(s))');
console.log('groupes  : ' + plan.groups.join(', '));
console.log('raisons  :');
for (const r of plan.reasons) console.log('  - ' + r.group + ' : ' + r.why);
console.log('=======================================');

let mockAuthCode = 0; const mockSseRes = new Set();
const srv = http.createServer((q, r) => {
  const u = q.url.split('?')[0];
  if (mockAuthCode && u === '/api/sync/state') {
    r.writeHead(mockAuthCode, { 'content-type': 'application/json' });
    return r.end(mockAuthCode === 200 ? '{"rev":0}' : '{"error":"auth"}');
  }
  if (mockAuthCode && u === '/api/sync/stream') {
    if (mockAuthCode !== 200) { r.writeHead(mockAuthCode, { 'content-type': 'application/json' }); return r.end('{"error":"auth"}'); }
    r.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', connection: 'keep-alive' });
    r.write('event: state\ndata: {"rev":0}\n\n');
    mockSseRes.add(r);
    q.on('close', () => mockSseRes.delete(r));
    return;
  }
  let p = path.join(root, u === '/' ? 'index.html' : path.normalize(u));
  if (p.startsWith(root) && fs.existsSync(p) && fs.statSync(p).isDirectory()) p = path.join(p, 'index.html');
  if (!p.startsWith(root) || !fs.existsSync(p) || !fs.statSync(p).isFile()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((r) => srv.on('listening', r)); const base = live || 'http://127.0.0.1:' + srv.address().port + '/';
const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }); let bad = 0;
// REVIEW_REMOTE (online comments, review/REMOTE.md), POLL_API (/sondage), and SYNC_REMOTE (multi-screen sync):
// the check answers locally itself so it never depends on live remote services during npm run check.
let detectedReviewRemote = '';
try {
  const cfgPath = path.join(root, 'review/config.js');
  if (fs.existsSync(cfgPath)) { const w = {}; new Function('window', fs.readFileSync(cfgPath, 'utf8'))(w); detectedReviewRemote = (w.DECK_REVIEW && w.DECK_REVIEW.remote) || ''; }
} catch {}
const REMOTE = (process.env.REVIEW_REMOTE || detectedReviewRemote || '').replace(/\/$/, '');
const POLL_REM = (process.env.POLL_API !== undefined ? process.env.POLL_API : 'https://feedbacks.sent-tech.ca').replace(/\/$/, '');
const SYNC_REM = (process.env.SYNC_REMOTE || '').replace(/\/$/, '');
if (REMOTE || POLL_REM || SYNC_REM) {
  const open = b.newContext.bind(b);
  b.newContext = async (o) => {
    const ctx = await open(o);
    const cors = { 'access-control-allow-origin': new URL(base).origin, 'access-control-allow-credentials': 'true' };
    const handleFeedbacks = (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE', 'access-control-allow-headers': 'content-type, x-review' } });
      if (u.pathname === '/api/polls/stream') return r.fulfill({ status: 200, contentType: 'text/event-stream; charset=utf-8', headers: cors, body: 'event: snapshot\ndata: {"status":"open","total":0}\n\n' });
      if (u.pathname === '/api/polls/config') return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"status":"open","version":"v2","live":true}' });
      if (u.pathname === '/api/polls/me') return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"user":null,"authenticated":false}' });
      if (u.pathname === '/api/polls/results') return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"status":"open","total":0,"counts":{},"questions":{}}' });
      if (u.pathname === '/api/polls/analysis') return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"status":"empty","summary":null}' });
      if (u.pathname === '/api/polls/graph') return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"nodes":[],"edges":[]}' });
      if (u.pathname.startsWith('/api/deck/threads') || u.pathname.includes('/comments')) return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"items":[]}' });
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"user":null}' });
    };
    const fbOrigins = [...new Set([REMOTE, POLL_REM].filter(Boolean))];
    for (const orig of fbOrigins) await ctx.route(orig + '/**', handleFeedbacks);
    if (SYNC_REM) await ctx.route(SYNC_REM + '/**', (r) => {
      const u = new URL(r.request().url());
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...cors, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type, x-review' } });
      if (u.pathname === '/api/sync/stream') return r.fulfill({ status: 200, contentType: 'text/event-stream; charset=utf-8', headers: cors, body: 'event: state\ndata: {"rev":0,"chapter":"","sub":0,"sentence":-1,"playing":false,"mode":"manual","subs":"fr","lang":"fr","sound":false}\n\n' });
      return r.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '{"rev":0,"chapter":"","sub":0,"sentence":-1,"playing":false,"mode":"manual","subs":"fr","lang":"fr","sound":false}' });
    });
    return ctx;
  };
}
// The public deck starts by itself 3 s after load (presenter/src/presenter.js): the checks drive the deck themselves, so every
// page they open turns that off; « socle » checks the autostart itself with ?autoplay=1.
{ const open = b.newContext.bind(b); b.newContext = async (o) => { const ctx = await open(o); await ctx.addInitScript(() => { window.DECK_NO_AUTOSTART = 1; }); return ctx; }; }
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
    ok((await p.locator('#tools button').count()) === 2 && (await p.evaluate(() => Deck.header().tools)) === 2, 'the bio keeps its controls, its play button is the deck\'s (one play button)');
    await p.evaluate(() => document.getElementById('stage').focus()); await p.keyboard.press('Space'); await p.waitForTimeout(1200); const b2 = await st(), bp = await fr.evaluate(() => { const s = window.BioSlide.state(); return { playing: s.playing, hold: s.hold }; });
    ok(!b2.paused && bp.playing && !bp.hold && (await p.getAttribute('#tplay', 'aria-pressed')) === 'true', 'Space plays again: the bio runs, step mode off');
    await p.keyboard.press('Space'); await p.waitForTimeout(800); const b3 = await st(), bq = await fr.evaluate(() => window.BioSlide.state().playing); ok(b3.paused && !bq, 'Space pauses the bio where it is');
  }
  await ctx.close();
}
// ---- manual default & optional autoplay (presenter module): manual by default, #auto=1 forces autoplay, Space toggles ----
async function play(url, errs) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url); await p.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  if (!(await p.evaluate(() => !!window.Presenter))) { console.log('     presenter not hosted: play checks skipped'); return ctx.close(); }
  const box = () => p.evaluate(() => { const r = (e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map((x) => Math.round(x)).join(','); }; return { mode: Presenter.state().mode, hd: r(document.getElementById('hd')), view: r(document.getElementById('view')), at: Deck.state().slide + '/' + Deck.state().view, btn: !document.getElementById('tplay').hidden && document.getElementById('tplay').getAttribute('aria-pressed') }; });
  // Default mode is manual everywhere; public deck: French voice, English subtitles by default; query-string URL has no # (over http).
  await p.waitForTimeout(2500);
  const m0 = await box();
  const u0 = await p.evaluate(() => ({ subs: Presenter.state().subs, search: location.search, hash: location.hash }));
  const isHttp = /^https?:/.test(url);
  ok(m0.mode !== 'playing' && m0.btn === 'false' && u0.subs === 'en' && (!isHttp || (u0.hash === '' && /[?&]at=/.test(u0.search) && !/[?&]mode=auto/.test(u0.search))), 'default mode is manual on load, subs=en (the other language than the FR voice), query-string URL without # (' + JSON.stringify({ ...m0, ...u0 }) + ')');
  // Query-string URL (?at=decision/build&subs=fr&mode=auto&sound=0) must NOT auto-start (no autoplay on load), strips mode=auto, supports ?at & ?subs; legacy #at= works; #auto=1 must NOT auto-start.
  if (isHttp) {
    const pQ = await ctx.newPage(); pQ.on('pageerror', (e) => errs.push(e.message)); pQ.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await pQ.goto(url + '?at=decision/build&subs=fr&mode=auto&sound=0');
    await pQ.waitForFunction(() => window.Presenter && Deck.state().slide === 'decision' && Deck.state().view === 'build' && !Deck.state().transition, null, { timeout: 15000 }).catch(() => {});
    await pQ.waitForTimeout(1200);
    const qInfo = await pQ.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, mode: Presenter.state().mode, subs: Presenter.state().subs, search: location.search, hash: location.hash }));
    await pQ.click('#tplay');
    await pQ.waitForFunction(() => Presenter.state().mode === 'playing', null, { timeout: 5000 }).catch(() => {});
    const qPlay = await pQ.evaluate(() => ({ mode: Presenter.state().mode, search: location.search, hash: location.hash }));
    await pQ.evaluate(() => Presenter.set('subs', 'en'));
    const qSubEn = await pQ.evaluate(() => ({ search: location.search, hash: location.hash }));
    await pQ.evaluate(() => Presenter.pause());
    const qPaused = await pQ.evaluate(() => ({ mode: Presenter.state().mode, search: location.search, hash: location.hash }));
    await pQ.close();
    ok(qInfo.at === 'decision/build' && qInfo.mode !== 'playing' && qInfo.subs === 'fr' && qInfo.hash === '' && !/mode=auto/.test(qInfo.search) && qPlay.mode === 'playing' && !/mode=auto/.test(qPlay.search) && /subs=en/.test(qSubEn.search) && qSubEn.hash === '' && qPaused.mode === 'paused' && !/mode=auto/.test(qPaused.search) && qPaused.hash === '', 'query-string URL (?at=decision/build&subs=fr&mode=auto) never auto-starts, strips mode=auto, and play/pause/subs work (' + JSON.stringify({ qInfo, qPlay, qSubEn, qPaused }) + ')');

    const pLeg = await ctx.newPage(); pLeg.on('pageerror', (e) => errs.push(e.message)); pLeg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await pLeg.goto(url + '#at=usine/y22');
    await pLeg.waitForFunction(() => window.Deck && Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition, null, { timeout: 15000 }).catch(() => {});
    const legInfo = await pLeg.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, search: location.search, hash: location.hash }));
    await pLeg.close();
    ok(legInfo.at === 'usine/y22' && legInfo.hash === '' && /at=usine\/y22/.test(legInfo.search), 'legacy #at= link opens target chapter and rewrites to query string without # (' + JSON.stringify(legInfo) + ')');
  }
  const pAuto = await ctx.newPage(); pAuto.on('pageerror', (e) => errs.push(e.message)); pAuto.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await pAuto.goto(url + '#auto=1&sound=0');
  await pAuto.waitForFunction(() => window.Presenter && window.Deck && !Deck.state().transition, null, { timeout: 15000 }).catch(() => {});
  await pAuto.waitForTimeout(1500);
  const autoBlocked = await pAuto.evaluate(() => window.Presenter && Presenter.state().mode !== 'playing');
  ok(autoBlocked, '#auto=1 does not auto-start without explicit gesture');
  await pAuto.close();
  // Clicking the header play button starts autoplay.
  await p.locator('#tplay').click();
  await p.waitForFunction(() => Presenter.state().mode === 'playing', null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(900); const a = await box();
  ok(a.mode === 'playing' && a.btn === 'true', 'clicking header play starts autoplay (' + a.mode + ')');
  await p.evaluate(() => { window.__ev = []; Deck.on((e) => __ev.push(e.type + (e.by ? ':' + e.by : e.phase ? ':' + e.phase : ''))); });
  await p.locator('#nav .sec-b').nth(1).click(); await p.waitForFunction(() => Deck.state().run === 1 && !Deck.state().transition, null, { timeout: 15000 }); await p.waitForTimeout(1500); const c = await box();
  ok(c.mode === 'playing', 'a header click while playing keeps playing from there (' + c.mode + ' at ' + c.at + ')');
  await p.keyboard.press('Space');
  await p.waitForFunction(() => Presenter.state().mode === 'paused' && Math.round(document.getElementById('view').getBoundingClientRect().width) === 1600, null, { timeout: 5000 }).catch(() => {});
  const d = await box();
  ok(d.mode === 'paused' && d.btn === 'false', 'Space pauses (' + d.mode + ')'); ok(a.view !== d.view && d.view === '0,0,1600,900', 'slide at full size when paused, reduced while playing (' + a.view + ' / ' + d.view + ')');
  await p.locator('#nav .sec-b').nth(2).click(); await p.waitForFunction(() => Deck.state().run === 2 && !Deck.state().transition, null, { timeout: 15000 }); await p.waitForTimeout(800); const e = await box();
  ok(e.mode === 'paused', 'a header click while paused stays paused (' + e.mode + ')');
  await p.click('#tnext'); await p.waitForTimeout(900); await p.evaluate(() => Deck.next()); await p.waitForTimeout(900); const f = await box(), ev = await p.evaluate(() => __ev.join(' '));
  ok(f.at !== e.at && /nav:user/.test(ev) && /nav:api/.test(ev) && /transition:start/.test(ev) && /transition:end/.test(ev), 'header next works and the deck reports who navigated: ' + ev);
  await p.click('#tplay'); await p.waitForTimeout(900); const g = await box(); ok(g.mode === 'playing', 'the header button resumes (' + g.mode + ')');
  ok([a, c, d, e, f, g].every((x) => x.hd === a.hd), 'the header does not move between play and pause (' + a.hd + ')');
  // Without voice-over (sound=false): avatar & right column disappear, slide widens and centers (16:9 kept); subtitles stay inside the bottom blue band.
  await p.evaluate(() => Presenter.set('sound', true));
  await p.waitForFunction(() => Math.round(document.getElementById('view').getBoundingClientRect().width) <= 1380, null, { timeout: 5000 }).catch(() => {});
  const sOn = await p.evaluate(() => { const v = document.getElementById('view').getBoundingClientRect(), av = document.getElementById('pz-avatar'); return { l: Math.round(v.left), r: Math.round(v.right), w: Math.round(v.width), b: Math.round(v.bottom), av: !av.hidden }; });
  await p.evaluate(() => Presenter.set('sound', false));
  await p.waitForFunction((w0) => Math.round(document.getElementById('view').getBoundingClientRect().width) > w0 + 10, sOn.w, { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(450);
  const sOff = await p.evaluate(() => { const v = document.getElementById('view').getBoundingClientRect(), sb = document.getElementById('pz-subs').getBoundingClientRect(), av = document.getElementById('pz-avatar'); return { l: Math.round(v.left), r: Math.round(v.right), w: Math.round(v.width), b: Math.round(v.bottom), av: !av.hidden, st: Math.round(sb.top), sb: Math.round(sb.bottom) }; });
  await p.evaluate(() => Presenter.set('sound', true));
  await p.waitForFunction(() => Math.round(document.getElementById('view').getBoundingClientRect().left) <= 2, null, { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(450);
  const sBack = await p.evaluate(() => { const v = document.getElementById('view').getBoundingClientRect(), av = document.getElementById('pz-avatar'); return { l: Math.round(v.left), w: Math.round(v.width), av: !av.hidden }; });
  ok(sOn.av && !sOff.av && sBack.av && sOff.w > sOn.w && Math.abs(sOff.l - (1600 - sOff.r)) <= 2 && sBack.l <= 2 && sOff.st >= sOff.b - 1 && sOff.sb <= 901, 'sound=false hides avatar column and centers wider slide, subtitles fit bottom band (' + JSON.stringify({ on: sOn, off: sOff, back: sBack }) + ')');
  // Bio while presenter is paused: plays current view animation to the end then stops without advancing to the next view.
  const hasBio1994 = await p.evaluate(() => Presenter.order().includes('bio/1994'));
  const pBio = hasBio1994 ? p : await ctx.newPage();
  if (!hasBio1994) { pBio.on('pageerror', (e) => errs.push(e.message)); pBio.on('console', (m) => m.type() === 'error' && errs.push(m.text())); await pBio.goto(url + '?scenario=full-full-track'); await pBio.waitForFunction(() => window.Deck && window.Presenter && !Deck.state().transition, null, { timeout: 20000 }); }
  await pBio.evaluate(() => { Presenter.pause(); Deck.go('bio', '1994'); });
  await pBio.waitForFunction(() => Deck.state().slide === 'bio' && !Deck.state().transition, null, { timeout: 15000 });
  const bioFr = pBio.frames().find((fr) => /slides\/bio/.test(fr.url()));
  await pBio.waitForFunction(() => Presenter.state().mode !== 'playing', null, { timeout: 5000 });
  let bioRan = false;
  for (const end = Date.now() + 25000; Date.now() < end;) {
    const bs = await bioFr.evaluate(() => window.BioSlide && window.BioSlide.state());
    if (bs && bs.playing) bioRan = true;
    else if (bioRan && bs && !bs.scrubbing) break;
    await pBio.waitForTimeout(200);
  }
  await pBio.waitForTimeout(1500);
  const bioEnd = await bioFr.evaluate(() => { const s = window.BioSlide.state(); return { seg: s.seg, playing: s.playing, presenter: s.presenter, t: Math.round(s.t * 10) / 10 }; });
  const dkBio = await pBio.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
  ok(bioRan && !bioEnd.playing && bioEnd.seg === '1994' && bioEnd.presenter === false && dkBio === 'bio/1994', 'paused presenter + bio: view plays to its end and stops without auto-advancing (' + JSON.stringify(bioEnd) + ', deck ' + dkBio + ')');

  // N21: bio manual stepping on deck (FR, ArrowRight/PageDown forward & ArrowLeft backward): plays only the next segment at normal speed, never rewinds/scrubs from 1994, backward lands at previous segment end.
  {
    const SEGS = ['1994', '2002', '2008', '2016', '2022', '2025', '2026'];
    const STARTS = [0, 9, 18, 26, 36, 43, 49];
    await pBio.evaluate(() => { Presenter.pause(); Deck.go('ouverture', 'qui'); });
    await pBio.waitForFunction(() => Deck.state().slide === 'ouverture' && Deck.state().view === 'qui' && !Deck.state().transition, null, { timeout: 15000 });
    await pBio.keyboard.press('ArrowRight');
    await pBio.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '1994' && !Deck.state().transition, null, { timeout: 15000 });
    const bFr = pBio.frames().find((fr) => /slides\/bio/.test(fr.url()));
    await bFr.evaluate(() => {
      window.__n21 = { samples: [], timer: 0 };
      window.__n21.timer = setInterval(() => {
        const s = window.BioSlide && window.BioSlide.state();
        if (s) window.__n21.samples.push({ t: s.t, seg: s.seg, playing: s.playing, scrub: s.scrubbing });
      }, 40);
    });
    await pBio.waitForTimeout(450);
    const enterState = await bFr.evaluate(() => {
      const s = window.BioSlide.state(), xs = window.__n21.samples.splice(0);
      return { seg: s.seg, t: +s.t.toFixed(2), playing: s.playing, scrub: xs.some((x) => x.scrub) };
    });
    const fwdOk = [];
    for (let i = 1; i < SEGS.length; i++) {
      const prevT = await bFr.evaluate(() => { window.__n21.samples = []; return window.BioSlide.state().t; });
      await pBio.keyboard.press(i % 2 ? 'ArrowRight' : 'PageDown');
      await pBio.waitForFunction((v) => Deck.state().slide === 'bio' && Deck.state().view === v, SEGS[i], { timeout: 5000 });
      await pBio.waitForTimeout(450);
      const r = await bFr.evaluate(([minExpect, prev, wantSeg]) => {
        const s = window.BioSlide.state(), xs = window.__n21.samples.splice(0);
        const allT = xs.map((x) => x.t);
        const afterArr = xs.filter((x) => x.seg === wantSeg).map((x) => x.t);
        const minAll = allT.length ? Math.min(...allT) : s.t;
        const minArr = afterArr.length ? Math.min(...afterArr) : s.t;
        const maxArr = afterArr.length ? Math.max(...afterArr) : s.t;
        const anyScrub = xs.some((x) => x.scrub) || s.scrubbing;
        return { seg: s.seg, minAll: +minAll.toFixed(2), minArr: +minArr.toFixed(2), maxArr: +maxArr.toFixed(2), t: +s.t.toFixed(2), playing: s.playing, anyScrub, never1994: minAll >= prev - 0.1 && minArr >= minExpect - 0.1 && minArr >= 8.9 };
      }, [STARTS[i], prevT, SEGS[i]]);
      fwdOk.push({ want: SEGS[i], ...r, ok: r.seg === SEGS[i] && r.never1994 && !r.anyScrub && r.playing && (r.maxArr - r.minArr < 2.0) });
    }
    await pBio.keyboard.press('ArrowRight');
    await pBio.waitForFunction(() => Deck.state().slide === 'usine' && !Deck.state().transition, null, { timeout: 15000 });
    const exitToUsine = await pBio.evaluate(() => Deck.state().slide);
    const backOk = [];
    for (let i = SEGS.length - 1; i >= 0; i--) {
      await bFr.evaluate(() => { window.__n21.samples = []; }).catch(() => {});
      await pBio.keyboard.press('ArrowLeft');
      await pBio.waitForFunction((v) => Deck.state().slide === 'bio' && Deck.state().view === v && !Deck.state().transition, SEGS[i], { timeout: 15000 });
      await pBio.waitForTimeout(250);
      const r = await bFr.evaluate(() => {
        const s = window.BioSlide.state(), xs = window.__n21.samples.splice(0);
        return { seg: s.seg, t: +s.t.toFixed(2), playing: s.playing, anyScrub: xs.some((x) => x.scrub) || s.scrubbing };
      });
      backOk.push({ want: SEGS[i], ...r, ok: r.seg === SEGS[i] && !r.playing && !r.anyScrub && r.t >= STARTS[i] + 3 });
    }
    await bFr.evaluate(() => { clearInterval(window.__n21.timer); delete window.__n21; });
    await pBio.keyboard.press('ArrowLeft');
    await pBio.waitForFunction(() => Deck.state().slide === 'ouverture' && !Deck.state().transition, null, { timeout: 15000 });
    const backToOuv = await pBio.evaluate(() => Deck.state().slide);
    ok(enterState.seg === '1994' && enterState.playing && !enterState.scrub && enterState.t > 0.1 && fwdOk.every((x) => x.ok) && exitToUsine === 'usine' && backOk.every((x) => x.ok) && backToOuv === 'ouverture',
      'N21 bio manual deck (FR, 7 segments fwd/back): enters playing 1994, advances segment by segment without returning to 1994 or fast-scrubbing, rewinds to previous segment end (' + JSON.stringify({ enterState, fwdBad: fwdOk.filter((x) => !x.ok), exitToUsine, backBad: backOk.filter((x) => !x.ok), backToOuv }) + ')');
  }
  if (!hasBio1994) await pBio.close();

  // Presenter seekSentence crosses chapters on last/first sentence.
  await p.evaluate(() => { Presenter.pause(); Deck.go('usine', 'y22'); });
  await p.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition && Presenter.state().id === 'usine/y22', null, { timeout: 15000 });
  const y22N = await p.evaluate(() => (Presenter.state().track && Presenter.state().track.sentences || []).length);
  for (let i = 0; i < y22N; i++) { await p.evaluate(() => Presenter.sentence(1)); await p.waitForTimeout(120); }
  await p.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y25' && !Deck.state().transition && Presenter.state().id === 'usine/y25', null, { timeout: 10000 }).catch(() => {});
  const fwdAt = await p.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
  await p.evaluate(() => Presenter.sentence(-1));
  await p.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition && Presenter.state().id === 'usine/y22', null, { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(200);
  const backInfo = await p.evaluate(() => {
    const st = Presenter.state(), sents = (st.track && st.track.sentences) || [];
    let idx = -1; sents.forEach((g, k) => { if (st.t >= g.t - 0.05) idx = k; });
    return { at: Deck.state().slide + '/' + Deck.state().view, idx, len: sents.length };
  });
  ok(fwdAt === 'usine/y25' && backInfo.at === 'usine/y22' && backInfo.idx === backInfo.len - 1, 'presenter seekSentence: last sentence advances to next chapter, first sentence rewinds to previous chapter last sentence (' + fwdAt + ' → ' + JSON.stringify(backInfo) + ')');

  // N15: unified keyboard navigation with focus inside slide iframe (1 key = 1 action: arrows, Shift+arrows, Home + confirm, ?)
  {
    await p.evaluate(() => { Presenter.pause(); Deck.go('usine', 'y22'); Presenter.goSentence(0); });
    await p.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition && Presenter.state().id === 'usine/y22', null, { timeout: 15000 });
    await p.evaluate(() => Presenter.goSentence(0));
    await p.waitForTimeout(200);
    // Focus inside the active slide iframe
    await p.evaluate(() => { const f = document.querySelector('#stage iframe.on'); if (f) f.focus(); });
    const sentIdxOf = () => p.evaluate(() => {
      const st = Presenter.state(), sents = (st.track && st.track.sentences) || [];
      let idx = -1; sents.forEach((g, k) => { if (st.t >= g.t - 0.05) idx = k; });
      return { at: Deck.state().slide + '/' + Deck.state().view, idx: idx < 0 ? 0 : idx };
    });
    const k0 = await sentIdxOf();
    await p.keyboard.press('ArrowDown'); await p.waitForTimeout(220);
    const kDown = await sentIdxOf();
    await p.keyboard.press('ArrowUp'); await p.waitForTimeout(220);
    const kUp = await sentIdxOf();
    await p.keyboard.press('ArrowRight');
    await p.waitForFunction(() => Deck.state().view === 'y25', null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(220);
    const kRight = await sentIdxOf();
    await p.keyboard.press('ArrowLeft');
    await p.waitForFunction(() => Deck.state().view === 'y22', null, { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(220);
    const kLeft = await sentIdxOf();
    await p.keyboard.press('Shift+ArrowRight');
    await p.waitForFunction(() => Deck.state().slide === 'connaissance' && !Deck.state().transition, null, { timeout: 12000 }).catch(() => {});
    const kShiftR = await sentIdxOf();
    await p.keyboard.press('Shift+ArrowLeft');
    await p.waitForFunction(() => Deck.state().slide === 'usine' && !Deck.state().transition, null, { timeout: 12000 }).catch(() => {});
    const kShiftL = await sentIdxOf();
    // ? opens help modal, Escape closes it
    await p.keyboard.press('?'); await p.waitForTimeout(150);
    const helpOpen = await p.locator('#dk-help').isVisible();
    await p.keyboard.press('Escape'); await p.waitForTimeout(150);
    const helpClosed = !(await p.locator('#dk-help').isVisible());
    // Home from slide <= 3 (usine, run 2) returns immediately without confirmation modal and resets presenter to 0
    await p.evaluate(() => Presenter.play());
    await p.waitForFunction(() => Presenter.state().playing, null, { timeout: 5000 }).catch(() => {});
    await p.keyboard.press('Home');
    await p.waitForFunction(() => Deck.state().run === 0 && !Deck.state().transition, null, { timeout: 12000 }).catch(() => {});
    await p.waitForTimeout(250);
    const homeDirect = await p.evaluate(() => ({ run: Deck.state().run, at: Deck.state().slide + '/' + Deck.state().view, playing: Presenter.state().playing, t: Presenter.state().t, elapsed: Presenter.state().elapsed, modal: !!(document.getElementById('dk-home-confirm') && !document.getElementById('dk-home-confirm').hidden) }));
    // Home from slide > 3 (decision, run 4) opens lightweight confirmation (no chrono checkbox); cancel stays, confirm resets everything to 0
    await p.evaluate(() => { Deck.go('decision', 'count'); Presenter.play(); });
    await p.waitForFunction(() => Deck.state().slide === 'decision' && !Deck.state().transition, null, { timeout: 12000 });
    await p.keyboard.press('Home'); await p.waitForTimeout(150);
    const homeAsk = await p.locator('#dk-home-confirm').isVisible();
    const homeNoChk = !(await p.locator('#dk-home-reset-chrono').count());
    await p.click('#dk-home-cancel'); await p.waitForTimeout(150);
    const stayedAfterCancel = await p.evaluate(() => Deck.state().slide === 'decision');
    await p.click('#thome'); await p.waitForTimeout(150);
    const btnAsk = await p.locator('#dk-home-confirm').isVisible();
    await p.click('#dk-home-ok');
    await p.waitForFunction(() => Deck.state().run === 0 && !Deck.state().transition, null, { timeout: 12000 }).catch(() => {});
    await p.waitForTimeout(300);
    const afterConfirm = await p.evaluate(() => ({ run: Deck.state().run, at: Deck.state().slide + '/' + Deck.state().view, mode: Presenter.state().mode, playing: Presenter.state().playing, t: Presenter.state().t, elapsed: Presenter.state().elapsed, leftEqAll: Math.abs(Presenter.totals().left - Presenter.totals().all) < 0.01 }));
    ok(k0.at === 'usine/y22' && kDown.at === 'usine/y22' && kDown.idx === k0.idx + 1 && kUp.at === 'usine/y22' && kUp.idx === k0.idx && kRight.at === 'usine/y25' && kLeft.at === 'usine/y22' && kShiftR.at.startsWith('connaissance/') && kShiftL.at.startsWith('usine/') && helpOpen && helpClosed && homeDirect.run === 0 && homeDirect.at === 'ouverture/conf' && !homeDirect.playing && homeDirect.t === 0 && homeDirect.elapsed === 0 && !homeDirect.modal && homeAsk && homeNoChk && stayedAfterCancel && btnAsk && afterConfirm.run === 0 && afterConfirm.at === 'ouverture/conf' && !afterConfirm.playing && afterConfirm.t === 0 && afterConfirm.elapsed === 0 && afterConfirm.leftEqAll, 'N15/N24 deck keyboard (focus in iframe): ↓/↑ sentence, →/← step, Shift+→/← slide, ? help, Home/#thome + confirm past slide 3 resets all to 0 (' + JSON.stringify({ k0, kDown, kUp, kRight, kLeft, kShiftR, kShiftL, helpOpen, helpClosed, homeDirect, homeAsk, homeNoChk, stayedAfterCancel, btnAsk, afterConfirm }) + ')');
  }

  // 20 s idle check in default manual mode on bio, usine, decision/blind, delegation: none may auto-advance; decision/blind clip starts only on click.
  const idleTargets = [hasBio1994 ? 'bio/1994' : 'bio/2025', 'usine/y22', 'decision/blind', 'delegation/graph'];
  const idlePages = await Promise.all(idleTargets.map(async (target) => {
    const pg = await ctx.newPage();
    pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await pg.goto(url + '#at=' + target);
    await pg.waitForFunction((t) => window.Deck && window.Presenter && !Deck.state().transition && (Deck.state().slide + '/' + Deck.state().view) === t, target, { timeout: 20000 });
    return { target, pg };
  }));
  await p.waitForTimeout(20000);
  const idleRes = await Promise.all(idlePages.map(async ({ target, pg }) => {
    const r = await pg.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, mode: Presenter.state().mode }));
    let clipBefore = null, clipAfter = null;
    if (target === 'decision/blind') {
      await pg.bringToFront();
      const df = pg.frames().find((f) => /slides\/decision/.test(f.url()));
      clipBefore = df ? await df.evaluate(() => !!document.querySelector('.dc-clip.is-playing')) : null;
      await pg.click('#tnext');
      await pg.waitForTimeout(700);
      clipAfter = df ? await df.evaluate(() => !!document.querySelector('.dc-clip.is-playing')) : null;
    }
    await pg.close();
    return { target, ...r, clipBefore, clipAfter };
  }));
  const idleOk = idleRes.every((r) => r.at === r.target && r.mode !== 'playing' && (r.target !== 'decision/blind' || (r.clipBefore === false && r.clipAfter === true)));
  ok(idleOk, 'default manual mode: 20 s without click stays on chapter (bio, usine, decision/blind, delegation) and blind clip starts on click (' + JSON.stringify(idleRes) + ')');

  await ctx.close();
}
// ---- multi-screen local sync (BroadcastChannel, Lot 1): lazy load, speaker/remote -> screen propagation, structural mute ----
async function sync(url, errs) {
  if (!/^https?:/.test(url)) return;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const hook = (p) => { p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); };
  // 1. Without role=: sync.js / sync-remote.js / sync.css / remote-manifest.json (and SYNC_REMOTE) must not be requested or loaded
  const pPlain = await ctx.newPage(); hook(pPlain); const syncReqs = [];
  pPlain.on('request', (r) => { if (/presenter\/(sync(?:-remote)?\.(js|css)|remote-manifest\.json)/.test(r.url()) || (SYNC_REM && r.url().startsWith(SYNC_REM + '/'))) syncReqs.push(r.url()); });
  await pPlain.goto(url + '#auto=0'); await pPlain.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  if (!(await pPlain.evaluate(() => !!window.Presenter))) { console.log('     presenter not hosted: sync checks skipped'); return ctx.close(); }
  ok(syncReqs.length === 0 && (await pPlain.evaluate(() => typeof window.DeckSync === 'undefined' && typeof window.SyncRemote === 'undefined' && !window.__KD_SYNC_MUTE && !document.querySelector('meta[name="apple-mobile-web-app-capable"],link[rel="manifest"]'))), 'sync: without role=, sync.js/sync-remote.js/css and remote manifest are not loaded');
  await pPlain.close();

  // 2. Projector screen (?role=screen&sound=1) + Speaker (?role=speaker) + Remote (?role=remote)
  const pScr = await ctx.newPage(); hook(pScr);
  await pScr.goto(url + '?role=screen&sound=1');
  await pScr.waitForFunction(() => window.DeckSync && window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  ok(await pScr.locator('#sync-gate').isVisible() && !(await pScr.evaluate(() => DeckSync.armed())) && !(await pScr.locator('#pz-bar').isVisible()) && (await pScr.getAttribute('#sync-hd-sound', 'data-armed')) === 'false', 'sync: screen shows arming gate, unarmed header icon, and hides presenter bar');
  await pScr.click('#sync-arm-only');
  const armImmediate = await pScr.evaluate(() => {
    const b = document.getElementById('sync-arm-badge'), h = document.getElementById('sync-hd-sound'), pill = document.getElementById('sync-sound-pill');
    return { armed: DeckSync.armed(), can: DeckSync.canEmitSound, badgeVis: !!b && !b.hidden, badgeData: b && b.dataset.armed, hdVis: !!h && getComputedStyle(h).display !== 'none', hdArmed: h && h.dataset.armed, hdTip: h && h.title, pillHidden: !!pill && pill.hidden };
  });
  await pScr.waitForTimeout(2150);
  const armAfter2s = await pScr.evaluate(() => {
    const b = document.getElementById('sync-arm-badge'), h = document.getElementById('sync-hd-sound'), pill = document.getElementById('sync-sound-pill');
    return { badgeHidden: !b || b.hidden || getComputedStyle(b).opacity === '0', hdArmed: h && h.dataset.armed, pillHidden: !!pill && pill.hidden };
  });
  // When #hd is hidden on public screen, discrete corner pill (<= 28 px) carries sound state
  await pScr.evaluate(() => { document.getElementById('hd').hidden = true; });
  await pScr.waitForTimeout(300);
  const pillFallback = await pScr.evaluate(() => {
    const pill = document.getElementById('sync-sound-pill'), r = pill ? pill.getBoundingClientRect() : null;
    document.getElementById('hd').hidden = false;
    return { vis: !!pill && !pill.hidden, w: r ? Math.round(r.width) : 999, h: r ? Math.round(r.height) : 999, armed: pill && pill.dataset.armed };
  });
  // Disarm restores the arming gate panel, then re-arm
  await pScr.evaluate(() => DeckSync.disarm());
  await pScr.waitForTimeout(150);
  const disarmCheck = await pScr.evaluate(() => ({ armed: DeckSync.armed(), gateVis: !document.getElementById('sync-gate').hidden, hdArmed: document.getElementById('sync-hd-sound').dataset.armed }));
  await pScr.click('#sync-arm-only');
  ok(armImmediate.armed && armImmediate.can && armImmediate.badgeVis && armImmediate.badgeData === 'true' && armImmediate.hdVis && armImmediate.hdArmed === 'true' && /Son armé/i.test(armImmediate.hdTip || '') && armImmediate.pillHidden && armAfter2s.badgeHidden && armAfter2s.hdArmed === 'true' && armAfter2s.pillHidden && pillFallback.vis && pillFallback.w <= 28 && pillFallback.h <= 28 && pillFallback.armed === 'true' && !disarmCheck.armed && disarmCheck.gateVis && disarmCheck.hdArmed === 'false', 'sync: screen arming badge fades in <= 2 s, header icon carries state, <= 28 px corner pill fallback when #hd hidden, disarm restores gate (' + JSON.stringify({ armImmediate, armAfter2s, pillFallback, disarmCheck }) + ')');

  const pSpk = await ctx.newPage(); hook(pSpk);
  await pSpk.goto(url + '?role=speaker');
  await pSpk.waitForFunction(() => window.DeckSync && window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  await pSpk.waitForTimeout(400);
  const spkInit = await pSpk.evaluate(() => {
    const topTxt = document.querySelector('.sync-top')?.textContent || '';
    const optBtns = [...document.querySelectorAll('.sync-opt-row .sync-icon-btn')];
    const optRects = optBtns.map((b) => b.getBoundingClientRect());
    const optRows = new Set(optRects.map((r) => Math.round((r.top + r.bottom) / 2 / 4))).size;
    return {
      manual: DeckSync.state().mode === 'manual' && !Presenter.state().playing && document.getElementById('sync-mode-btn')?.dataset.mode === 'manual',
      noNoise: !/SPEAKER · MUET|REMOTE · MUET|Écran éveillé|non connecté|Se connecter|Local|distant/i.test(topTxt),
      hasAuthIcon: !!document.getElementById('sync-auth-btn'),
      chronoTxt: document.getElementById('sync-chrono-btn')?.textContent || '',
      remainTxt: document.getElementById('sync-remain')?.textContent || '',
      budgetTxt: document.getElementById('sync-budget')?.textContent || '',
      chronoRun: DeckSync.chrono().running,
      optCount: optBtns.length,
      optRows,
      optMinDim: Math.min(...optRects.flatMap((r) => [Math.round(r.width), Math.round(r.height)]))
    };
  });
  ok(spkInit.manual && spkInit.noNoise && spkInit.hasAuthIcon && /écoulé/.test(spkInit.chronoTxt) && /reste .* à pitcher/.test(spkInit.remainTxt) && /sur 30:00/.test(spkInit.budgetTxt) && !spkInit.chronoRun && spkInit.optCount >= 6 && spkInit.optRows === 1 && spkInit.optMinDim >= 44, 'sync: speaker starts in Manuel mode with clean top bar (timings + auth icon) and single-line >=44px icon bar (' + JSON.stringify(spkInit) + ')');
  const spkAt = () => pSpk.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
  const scrAt = () => pScr.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
  const ch0 = await spkAt();

  // Next button auto-starts chrono on first Suivant + BLE ring/clicker PageDown propagation
  await pSpk.click('#sync-next');
  await pScr.waitForFunction((c) => Deck.state().slide + '/' + Deck.state().view !== c, ch0, { timeout: 10000 });
  const ch1 = await spkAt(), scrCh1 = await scrAt();
  const chronoAutoStarted = await pSpk.evaluate(() => DeckSync.chrono().running);
  ok(ch1 !== ch0 && scrCh1 === ch1 && chronoAutoStarted, 'sync: speaker next propagates to screen and auto-starts chrono (' + ch0 + ' → ' + ch1 + ', scr=' + scrCh1 + ', chrono=' + chronoAutoStarted + ')');
  await pSpk.keyboard.press('PageDown');
  await pScr.waitForFunction((c) => Deck.state().slide + '/' + Deck.state().view !== c, ch1, { timeout: 10000 });
  const ch2 = await spkAt();
  ok(ch2 !== ch1 && (await scrAt()) === ch2, 'sync: speaker PageDown (ring/clicker) propagates to screen (' + ch1 + ' → ' + ch2 + ')');

  // Sentence step propagation, from a chapter that has at least two sentences in the script as it is now (the texts change)
  const multiCh = await pSpk.evaluate(() => { const o = Presenter.order(), i = o.indexOf(Deck.state().slide + '/' + Deck.state().view), has = (k) => ((window.PRESENTER_SCRIPT.chapters.find((c) => c.id === k) || {}).fr || []).length >= 2; return has(o[i]) ? o[i] : o.slice(0, i).reverse().find(has) || o.slice(i + 1).find(has); });
  if (multiCh !== ch2) { await pSpk.evaluate((k) => DeckSync.go(k), multiCh); await pScr.waitForFunction((k) => Deck.state().slide + '/' + Deck.state().view === k && !Deck.state().transition, multiCh, { timeout: 15000 }); await pSpk.waitForFunction(() => !Deck.state().transition, null, { timeout: 15000 }); await pSpk.waitForTimeout(600); }
  await pSpk.click('#sync-next-s');
  await pScr.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 5000 });
  ok((await pSpk.evaluate(() => DeckSync.state().sentence)) === 1 && (await pScr.evaluate(() => DeckSync.state().sentence)) === 1, 'sync: speaker sentence step propagates to screen');

  // Space (play/pause) in hybrid mode (sound=false): narration muted on both, screen plays
  await pSpk.keyboard.press('Space');
  await pScr.waitForFunction(() => Presenter.state().playing === true, null, { timeout: 5000 });
  const hybSpk = await pSpk.evaluate(() => ({ play: Presenter.state().playing, audio: Presenter.state().audio, sound: Presenter.state().sound, mode: DeckSync.state().mode }));
  const hybScr = await pScr.evaluate(() => ({ play: Presenter.state().playing, audio: Presenter.state().audio, sound: Presenter.state().sound, mode: DeckSync.state().mode }));
  ok(hybSpk.play && !hybSpk.audio && !hybSpk.sound && hybScr.play && !hybScr.audio && !hybScr.sound && hybScr.mode === 'silent', 'sync: Space starts hybrid autoplay (narration muted, speaker & screen synced)');

  // Voice-off mode via cyclical icon button #sync-mode-btn: ONLY screen enables Presenter sound; speaker stays structurally muted
  await pSpk.click('#sync-mode-btn'); // silent -> voice
  await pScr.waitForFunction(() => DeckSync.state().mode === 'voice' && Presenter.state().sound === true, null, { timeout: 5000 });
  const vSpk = await pSpk.evaluate(() => ({ can: DeckSync.canEmitSound, audio: Presenter.state().audio, sound: Presenter.state().sound, els: document.querySelectorAll('audio').length }));
  const vScr = await pScr.evaluate(() => ({ can: DeckSync.canEmitSound, sound: Presenter.state().sound }));
  ok(!vSpk.can && !vSpk.audio && !vSpk.sound && vSpk.els === 0 && vScr.can && vScr.sound, 'sync: structural audio invariant — zero audio on speaker, sound only on screen');

  // Pause via Space
  await pSpk.keyboard.press('Space');
  await pScr.waitForFunction(() => Presenter.state().playing === false, null, { timeout: 5000 });
  ok(!(await pSpk.evaluate(() => Presenter.state().playing)) && !(await pScr.evaluate(() => Presenter.state().playing)), 'sync: Space pauses both speaker and screen');

  // Remote (smartphone viewport, via ?role=remote query string): thumb targets >= 56 px, muted, ArrowRight propagates, landscape auto-rotation fullscreen
  const pRem = await ctx.newPage(); hook(pRem);
  await pRem.setViewportSize({ width: 390, height: 844 });
  await pRem.goto(url + '?role=remote&scenario=full-full-track'); // the walk below (including N21 7-segment bio) uses full-full-track (a remote without ?scenario= starts on fast-track)
  await pRem.waitForFunction(() => window.DeckSync && window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  await pRem.waitForTimeout(400);
  const remCheck = await pRem.evaluate(async () => {
    const hs = [...document.querySelectorAll('.sync-nav-row .sync-btn')].map((b) => Math.round(b.getBoundingClientRect().height));
    const manEl = document.querySelector('link[rel="manifest"]');
    let man = null;
    if (manEl) { const r = await fetch(manEl.href); if (r.ok) man = await r.json(); }
    return {
      minH: Math.min(...hs), can: DeckSync.canEmitSound, audio: Presenter.state().audio, els: document.querySelectorAll('audio').length,
      fsBtn: !!document.getElementById('sync-fs-btn') && getComputedStyle(document.getElementById('sync-fs-btn')).display !== 'none',
      landHidden: getComputedStyle(document.getElementById('sync-land')).display === 'none',
      appleMeta: !!document.querySelector('meta[name="apple-mobile-web-app-capable"][content="yes"]'),
      manDisplay: man && man.display,
      hash: location.hash, search: location.search
    };
  });
  ok(remCheck.minH >= 56 && !remCheck.can && !remCheck.audio && remCheck.els === 0 && remCheck.fsBtn && remCheck.landHidden && remCheck.appleMeta && remCheck.manDisplay === 'fullscreen' && remCheck.hash === '' && /role=remote/.test(remCheck.search), 'sync: ?role=remote portrait (>= ' + remCheck.minH + ' px, fullscreen btn, muted, no #, iOS/manifest display=fullscreen)');
  const beforeRem = await scrAt();
  await pRem.keyboard.press('ArrowRight');
  await pScr.waitForFunction((c) => Deck.state().slide + '/' + Deck.state().view !== c, beforeRem, { timeout: 10000 });
  ok((await scrAt()) !== beforeRem, 'sync: remote ArrowRight (ring/clicker) propagates to screen (' + beforeRem + ' → ' + (await scrAt()) + ')');
  await pRem.waitForFunction(() => !Deck.state().transition, null, { timeout: 15000 });
  await pScr.waitForFunction(() => !Deck.state().transition, null, { timeout: 15000 });

  // Auto-rotation to landscape (844x390): edge-to-edge slide, no bars, invisible touch zones, hideable sentence strip, still muted
  await pRem.setViewportSize({ width: 844, height: 390 });
  await pRem.waitForTimeout(250);
  const landGeo = await pRem.evaluate(() => {
    const st = document.getElementById('stage').getBoundingClientRect();
    return {
      shellHidden: getComputedStyle(document.getElementById('sync-ui')).display === 'none',
      landVis: getComputedStyle(document.getElementById('sync-land')).display !== 'none',
      w: Math.round(st.width), h: Math.round(st.height), l: Math.round(st.left), t: Math.round(st.top),
      txt: (document.getElementById('sync-land-text').textContent || '').trim().length > 0,
      can: DeckSync.canEmitSound, els: document.querySelectorAll('audio').length, isLand: DeckSync.landscape()
    };
  });
  ok(landGeo.shellHidden && landGeo.landVis && landGeo.isLand && landGeo.w === 844 && landGeo.h === 390 && landGeo.l === 0 && landGeo.t === 0 && landGeo.txt && !landGeo.can && landGeo.els === 0, 'sync: remote landscape auto-rotates to edge-to-edge fullscreen slide (' + landGeo.w + 'x' + landGeo.h + ') with sentence strip and zero audio');
  // Toggle sentence strip visibility
  await pRem.click('#sync-land-toggle');
  const stripHid = await pRem.evaluate(() => document.getElementById('sync-land-bar').classList.contains('is-hidden'));
  await pRem.click('#sync-land-toggle');
  const stripShown = await pRem.evaluate(() => !document.getElementById('sync-land-bar').classList.contains('is-hidden'));
  ok(stripHid && stripShown, 'sync: remote landscape sentence strip toggles hidden/visible');
  // Invisible touch zones: right half = next, left half = prev, double tap = play/pause (on usine/y22 so bio's own autoplay never interferes)
  await pRem.evaluate(() => DeckSync.go('usine/y22'));
  await pRem.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition, null, { timeout: 15000 });
  await pScr.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition, null, { timeout: 15000 });
  const chLand0 = await scrAt();
  await pRem.click('#sync-zone-next');
  await pScr.waitForFunction((c) => Deck.state().slide + '/' + Deck.state().view !== c, chLand0, { timeout: 10000 });
  await pRem.waitForFunction(() => !Deck.state().transition, null, { timeout: 15000 });
  const chLand1 = await scrAt();
  await pRem.click('#sync-zone-prev');
  await pScr.waitForFunction((c) => Deck.state().slide + '/' + Deck.state().view !== c, chLand1, { timeout: 10000 });
  await pRem.waitForFunction(() => !Deck.state().transition, null, { timeout: 15000 });
  const chLand2 = await scrAt();
  ok(chLand1 !== chLand0 && chLand2 === chLand0, 'sync: remote landscape touch zones right=next / left=prev propagate (' + chLand0 + ' → ' + chLand1 + ' → ' + chLand2 + ')');
  // Double tap toggles play then pause
  await pRem.dblclick('#sync-zone-next');
  await pScr.waitForFunction(() => Presenter.state().playing === true, null, { timeout: 5000 });
  const playingOn = await pScr.evaluate(() => Presenter.state().playing);
  await pRem.dblclick('#sync-zone-prev');
  await pScr.waitForFunction(() => Presenter.state().playing === false, null, { timeout: 5000 });
  const playingOff = await pScr.evaluate(() => Presenter.state().playing);
  ok(playingOn && !playingOff, 'sync: remote landscape double-tap toggles play/pause');
  // Rotate back to portrait (390x844)
  await pRem.setViewportSize({ width: 390, height: 844 });
  await pRem.waitForTimeout(250);
  const backPort = await pRem.evaluate(() => ({
    shellVis: getComputedStyle(document.getElementById('sync-ui')).display !== 'none',
    landHidden: getComputedStyle(document.getElementById('sync-land')).display === 'none',
    h: Math.round(document.getElementById('stage').getBoundingClientRect().height)
  }));
  ok(backPort.shellVis && backPort.landHidden && backPort.h < 300, 'sync: remote rotates back cleanly to portrait (' + backPort.h + ' px thumbnail)');

  // Pinned silent screen (#role=screen&sound=0&subs=off)
  const pSil = await ctx.newPage(); hook(pSil);
  await pSil.goto(url + '#role=screen&sound=0&subs=off');
  await pSil.waitForFunction(() => window.DeckSync && window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  const silInfo = await pSil.evaluate(() => ({ can: DeckSync.canEmitSound, subs: Presenter.state().subs, gate: !!document.getElementById('sync-gate'), audio: Presenter.state().audio }));
  ok(!silInfo.can && !silInfo.gate && !silInfo.audio && silInfo.subs === 'off', 'sync: screen with #sound=0&subs=off is muted and pins subtitles off');
  await pSil.close();

  // Hybrid nominal case on decision/blind: owner speaks live (narration muted), clip propagates with sound ONLY to armed screen
  await pSpk.evaluate(() => DeckSync.go('decision/blind'));
  await pScr.waitForFunction(() => Deck.state().slide === 'decision' && Deck.state().view === 'blind' && !Deck.state().transition, null, { timeout: 15000 });
  await pSpk.waitForFunction(() => Deck.state().slide === 'decision' && Deck.state().view === 'blind' && !Deck.state().transition && !document.querySelector('.sync-clip-btn').hidden, null, { timeout: 15000 });
  await pSpk.click('.sync-clip-btn');
  await pScr.waitForFunction(() => DeckSync.state().clip === true, null, { timeout: 10000 });
  const blindSpk = await pSpk.evaluate(() => ({ audio: Presenter.state().audio, sound: Presenter.state().sound, can: DeckSync.canEmitSound }));
  const blindScr = await pScr.evaluate(() => ({ clip: DeckSync.state().clip, audio: Presenter.state().audio, sound: Presenter.state().sound, can: DeckSync.canEmitSound, armed: DeckSync.armed() }));
  ok(!blindSpk.audio && !blindSpk.sound && !blindSpk.can && blindScr.clip && !blindScr.audio && !blindScr.sound && blindScr.can && blindScr.armed, 'sync: hybrid mode on decision/blind — narration muted, clip triggered on armed screen only');
  await pSpk.click('.sync-clip-btn');

  // Sentence next (⏭) on last sentence advances to next chapter; prev (⏮) on first sentence rewinds to previous chapter's last sentence (manual, playing, and Alt+./Alt+,)
  await pSpk.evaluate(() => DeckSync.go('usine/y22'));
  await pScr.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition, null, { timeout: 15000 });
  await pSpk.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition && Presenter.state().id === 'usine/y22', null, { timeout: 15000 });
  const y22Len = await pSpk.evaluate(() => (Presenter.state().track && Presenter.state().track.sentences || []).length);
  for (let i = 0; i < y22Len - 1; i++) { await pSpk.click('#sync-next-s'); await pSpk.waitForTimeout(120); }
  const atLast = await pSpk.evaluate(() => DeckSync.state().sentence);
  await pSpk.click('#sync-next-s');
  await pScr.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y25', null, { timeout: 10000 });
  await pSpk.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y25' && DeckSync.state().chapter === 'usine/y25', null, { timeout: 10000 });
  const afterNextS = { spk: await spkAt(), scr: await scrAt(), sent: await pScr.evaluate(() => DeckSync.state().sentence) };
  await pSpk.click('#sync-prev-s');
  await pScr.waitForFunction((n) => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && DeckSync.state().sentence === n, y22Len - 1, { timeout: 10000 });
  await pSpk.waitForFunction((n) => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && DeckSync.state().sentence === n, y22Len - 1, { timeout: 10000 });
  const afterPrevS = { spk: await spkAt(), scr: await scrAt(), spkSent: await pSpk.evaluate(() => DeckSync.state().sentence), scrSent: await pScr.evaluate(() => DeckSync.state().sentence) };
  // Keyboard shortcuts Alt+. (advance) and Alt+, (rewind to last sentence)
  await pSpk.keyboard.press('Alt+Period');
  await pScr.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y25', null, { timeout: 10000 });
  await pSpk.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y25' && DeckSync.state().chapter === 'usine/y25', null, { timeout: 10000 });
  await pSpk.keyboard.press('Alt+Comma');
  await pScr.waitForFunction((n) => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && DeckSync.state().sentence === n, y22Len - 1, { timeout: 10000 });
  await pSpk.waitForFunction((n) => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && DeckSync.state().sentence === n && Presenter.state().id === 'usine/y22', y22Len - 1, { timeout: 10000 });
  const altBackSent = await pScr.evaluate(() => DeckSync.state().sentence);
  // Playing mode: ⏭ on last sentence advances to next chapter while staying playing
  await pSpk.keyboard.press('Space');
  await pScr.waitForFunction(() => Presenter.state().playing === true, null, { timeout: 5000 });
  await pSpk.click('#sync-next-s');
  await pScr.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y25' && Presenter.state().playing === true, null, { timeout: 10000 });
  const playAdvOk = await pScr.evaluate(() => Deck.state().slide === 'usine' && Deck.state().view === 'y25' && Presenter.state().playing === true);
  await pSpk.keyboard.press('Space');
  await pScr.waitForFunction(() => Presenter.state().playing === false, null, { timeout: 5000 });
  ok(atLast === y22Len - 1 && afterNextS.spk === 'usine/y25' && afterNextS.scr === 'usine/y25' && afterNextS.sent === 0 && afterPrevS.spk === 'usine/y22' && afterPrevS.scr === 'usine/y22' && afterPrevS.spkSent === y22Len - 1 && afterPrevS.scrSent === y22Len - 1 && altBackSent === y22Len - 1 && playAdvOk, 'sync: ⏭ on last sentence advances chapter (manual, playing, Alt+.) and ⏮ on first returns to previous last sentence (' + JSON.stringify({ y22Len, atLast, afterNextS, afterPrevS, altBackSent, playAdvOk }) + ')');

  // Pitch autoscale on longest script sentence (decision/count s4, FR & EN) across 390x844, 360x780, 844x390 (remote) and 1440x900 (speaker)
  await pSpk.evaluate(() => DeckSync.go('decision/count'));
  await pSpk.waitForFunction(() => Deck.state().slide === 'decision' && Deck.state().view === 'count' && !Deck.state().transition && Presenter.state().id === 'decision/count', null, { timeout: 15000 });
  await pRem.waitForFunction(() => Deck.state().slide === 'decision' && Deck.state().view === 'count' && !Deck.state().transition, null, { timeout: 15000 });
  for (let i = 0; i < 4; i++) { await pSpk.click('#sync-next-s'); await pSpk.waitForTimeout(120); }
  await pRem.waitForFunction(() => DeckSync.state().sentence === 4, null, { timeout: 10000 });
  const fitResults = [];
  for (const lang of ['fr', 'en']) {
    if ((await pSpk.evaluate(() => DeckSync.state().lang)) !== lang) {
      await pSpk.click('#sync-lang-btn');
      await pRem.waitForFunction((l) => DeckSync.state().lang === l, lang, { timeout: 5000 });
    }
    for (const [w, h, land] of [[390, 844, false], [360, 780, false], [844, 390, true]]) {
      await pRem.setViewportSize({ width: w, height: h });
      await pRem.waitForTimeout(300);
      const m = await pRem.evaluate((isLand) => {
        const box = isLand ? document.getElementById('sync-land-bar') : document.querySelector('.sync-pitch');
        const sc = parseFloat(box.style.getPropertyValue(isLand ? '--sy-land-scale' : '--sy-scale') || '1');
        return { sh: box.scrollHeight, ch: box.clientHeight, sw: box.scrollWidth, cw: box.clientWidth, sc };
      }, land);
      fitResults.push({ role: 'remote', lang, vp: w + 'x' + h, ...m });
    }
    const sm = await pSpk.evaluate(() => {
      const box = document.querySelector('.sync-pitch');
      const sc = parseFloat(box.style.getPropertyValue('--sy-scale') || '1');
      return { sh: box.scrollHeight, ch: box.clientHeight, sw: box.scrollWidth, cw: box.clientWidth, sc };
    });
    fitResults.push({ role: 'speaker', lang, vp: '1440x900', ...sm });
  }
  if ((await pSpk.evaluate(() => DeckSync.state().lang)) !== 'fr') await pSpk.click('#sync-lang-btn');
  const fitOk = fitResults.every((r) => r.sh <= r.ch + 2 && r.sw <= r.cw + 1 && r.sc >= 0.6 && r.sc <= 1);
  ok(fitOk, 'sync: pitch autoscale fits longest FR/EN sentence without overflow across 390x844, 360x780, 844x390 & speaker (' + JSON.stringify(fitResults) + ')');

  // Shared chrono sync across tabs (remote <-> speaker): reset, start from remote button -> speaker runs, long-press pause -> speaker pauses, reset -> both zero
  await pRem.setViewportSize({ width: 390, height: 844 });
  await pRem.waitForTimeout(200);
  await pRem.evaluate(() => DeckSync.resetChrono());
  await pSpk.waitForFunction(() => !DeckSync.chrono().running && DeckSync.chrono().baseMs === 0, null, { timeout: 5000 });
  const remTopClean = await pRem.evaluate(() => {
    const topTxt = document.querySelector('.sync-top')?.textContent || '';
    const optBtns = [...document.querySelectorAll('.sync-shell-remote .sync-opt-row .sync-icon-btn')];
    const optRects = optBtns.map((b) => b.getBoundingClientRect());
    const optRows = new Set(optRects.map((r) => Math.round((r.top + r.bottom) / 2 / 4))).size;
    const optMaxR = Math.max(...optRects.map((r) => Math.round(r.right)));
    const optMinDim = Math.min(...optRects.flatMap((r) => [Math.round(r.width), Math.round(r.height)]));
    return {
      noNoise: !/REMOTE · MUET|SPEAKER · MUET|Écran éveillé|non connecté|Se connecter|Local|distant/i.test(topTxt),
      hasAuth: !!document.getElementById('sync-auth-btn'),
      chrono: /écoulé/.test(document.getElementById('sync-chrono-btn')?.textContent || ''),
      remain: /reste .* à pitcher/.test(document.getElementById('sync-remain')?.textContent || ''),
      budget: /sur 30:00/.test(document.getElementById('sync-budget')?.textContent || ''),
      optRows, optMinDim, optFits390: optMaxR <= 390
    };
  });
  // Verify 360px portrait width fits single-line >=44px icon bar without wrapping or overflow
  await pRem.setViewportSize({ width: 360, height: 780 });
  await pRem.waitForTimeout(200);
  const opt360 = await pRem.evaluate(() => {
    const optBtns = [...document.querySelectorAll('.sync-shell-remote .sync-opt-row .sync-icon-btn')];
    const rects = optBtns.map((b) => b.getBoundingClientRect());
    const rows = new Set(rects.map((r) => Math.round((r.top + r.bottom) / 2 / 4))).size;
    return { rows, minDim: Math.min(...rects.flatMap((r) => [Math.round(r.width), Math.round(r.height)])), maxR: Math.max(...rects.map((r) => Math.round(r.right))), minL: Math.min(...rects.map((r) => Math.round(r.left))) };
  });
  await pRem.setViewportSize({ width: 390, height: 844 });
  await pRem.waitForTimeout(200);
  await pRem.click('#sync-chrono-btn');
  await pSpk.waitForFunction(() => DeckSync.chrono().running === true, null, { timeout: 5000 });
  await pRem.waitForTimeout(1100);
  // Tap on #sync-chrono-btn pauses chrono and syncs pause to speaker; time stays frozen for 5s; second tap resumes
  await pRem.click('#sync-chrono-btn');
  await pRem.waitForFunction(() => !DeckSync.chrono().running && DeckSync.chrono().baseMs > 0, null, { timeout: 3000 });
  await pSpk.waitForFunction(() => DeckSync.chrono().running === false && DeckSync.chrono().baseMs > 0, null, { timeout: 5000 });
  const pausedRem0 = await pRem.evaluate(() => ({ ...DeckSync.chrono(), txt: document.getElementById('sync-chrono-btn')?.textContent || '' }));
  const pausedSpk0 = await pSpk.evaluate(() => ({ ...DeckSync.chrono(), resetVis: !document.getElementById('sync-chrono-reset').hidden }));
  await pRem.waitForTimeout(5000);
  const pausedRem5 = await pRem.evaluate(() => ({ ...DeckSync.chrono(), txt: document.getElementById('sync-chrono-btn')?.textContent || '' }));
  const pausedSpk5 = await pSpk.evaluate(() => DeckSync.chrono());
  const chronoFroze5s = !pausedRem5.running && !pausedSpk5.running &&
    pausedRem5.baseMs === pausedRem0.baseMs && pausedRem5.elapsedSec === pausedRem0.elapsedSec &&
    pausedSpk5.baseMs === pausedSpk0.baseMs && pausedSpk5.elapsedSec === pausedSpk0.elapsedSec &&
    pausedRem5.txt === pausedRem0.txt && /^⏸ /.test(pausedRem5.txt);
  // Second tap resumes chrono on both remote and speaker
  await pRem.click('#sync-chrono-btn');
  await pRem.waitForFunction(() => DeckSync.chrono().running === true, null, { timeout: 3000 });
  await pSpk.waitForFunction(() => DeckSync.chrono().running === true, null, { timeout: 5000 });
  await pRem.waitForTimeout(300);
  const resumedRem = await pRem.evaluate(() => DeckSync.chrono());
  const chronoResumed = resumedRem.running && resumedRem.elapsedSec > pausedRem0.elapsedSec;
  // Long press (>= 600 ms) on #sync-chrono-btn opens lightweight reset confirmation; cancel keeps running, confirm resets to 0
  const cbBox = await pRem.locator('#sync-chrono-btn').boundingBox();
  await pRem.mouse.move(cbBox.x + cbBox.width / 2, cbBox.y + cbBox.height / 2);
  await pRem.mouse.down();
  await pRem.waitForFunction(() => !(document.getElementById('sync-chrono-confirm')?.hidden ?? true), null, { timeout: 3000 });
  await pRem.mouse.up();
  await pRem.click('#sync-chrono-confirm-cancel');
  const stillRunningAfterCancel = await pRem.evaluate(() => DeckSync.chrono().running && !!(document.getElementById('sync-chrono-confirm')?.hidden));
  await pRem.mouse.move(cbBox.x + cbBox.width / 2, cbBox.y + cbBox.height / 2);
  await pRem.mouse.down();
  await pRem.waitForFunction(() => !(document.getElementById('sync-chrono-confirm')?.hidden ?? true), null, { timeout: 3000 });
  await pRem.mouse.up();
  await pRem.click('#sync-chrono-confirm-ok');
  await pRem.waitForFunction(() => !DeckSync.chrono().running && DeckSync.chrono().baseMs === 0, null, { timeout: 5000 });
  await pSpk.waitForFunction(() => !DeckSync.chrono().running && DeckSync.chrono().baseMs === 0, null, { timeout: 5000 });
  ok(remTopClean.noNoise && remTopClean.hasAuth && remTopClean.chrono && remTopClean.remain && remTopClean.budget && remTopClean.optRows === 1 && remTopClean.optMinDim >= 44 && remTopClean.optFits390 && opt360.rows === 1 && opt360.minDim >= 44 && opt360.minL >= 0 && opt360.maxR <= 360 && pausedSpk0.resetVis && chronoFroze5s && chronoResumed && stillRunningAfterCancel, 'sync: P0/P0bis clean top bar, single-line >=44px icon dock at 360px/390px + shared chrono tap-pause(5s)-resume & long-press-reset-confirm (' + JSON.stringify({ remTopClean, opt360, pausedRem0, pausedRem5, resumedRem, stillRunningAfterCancel }) + ')');

  // N15 sync keyboard (ArrowDown/Up = sentence, ArrowRight/Left = step, Shift+Arrow = slide) + Home button with optional chrono reset
  await pSpk.evaluate(() => DeckSync.go('usine/y22'));
  await pScr.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition, null, { timeout: 15000 });
  await pSpk.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y22' && !Deck.state().transition && Presenter.state().id === 'usine/y22', null, { timeout: 15000 });
  await pSpk.keyboard.press('ArrowDown');
  await pScr.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 5000 });
  const spkDown = await pSpk.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, s: DeckSync.state().sentence }));
  await pSpk.keyboard.press('ArrowUp');
  await pScr.waitForFunction(() => DeckSync.state().sentence === 0, null, { timeout: 5000 });
  const spkUp = await pSpk.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, s: DeckSync.state().sentence }));
  await pSpk.keyboard.press('Shift+ArrowRight');
  await pScr.waitForFunction(() => Deck.state().slide === 'connaissance' && !Deck.state().transition, null, { timeout: 12000 });
  const spkShiftR = await spkAt();
  await pSpk.keyboard.press('Shift+ArrowLeft');
  await pScr.waitForFunction(() => Deck.state().slide === 'usine' && !Deck.state().transition, null, { timeout: 12000 });
  const spkShiftL = await spkAt();
  // N24: Home button (#sync-home-btn) & Home key reset EVERYTHING to 0 on speaker, remote, AND screen (chapter 1, step 0, sentence 0, presenter t=0, manual stopped, chrono 0:00, remain=total, delta hidden)
  await pSpk.evaluate(() => { DeckSync.startChrono(); DeckSync.go('decision/count'); });
  await pSpk.waitForFunction(() => Deck.state().slide === 'decision' && Deck.state().view === 'count' && !Deck.state().transition && Presenter.state().id === 'decision/count', null, { timeout: 15000 });
  await pScr.waitForFunction(() => Deck.state().slide === 'decision' && Deck.state().view === 'count' && !Deck.state().transition, null, { timeout: 15000 });
  await pSpk.click('#sync-next-s');
  await pScr.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 5000 });
  await pSpk.keyboard.press('Space');
  await pScr.waitForFunction(() => Presenter.state().playing === true, null, { timeout: 5000 });
  await pSpk.waitForTimeout(600);
  await pSpk.click('#sync-home-btn'); await pSpk.waitForTimeout(150);
  const spkHomeModal = await pSpk.evaluate(() => ({ open: !document.getElementById('dk-home-confirm')?.hidden, hasChk: !!document.getElementById('dk-home-reset-chrono') }));
  await pSpk.click('#dk-home-ok');
  await pSpk.waitForFunction(() => Deck.state().run === 0 && !Deck.state().transition, null, { timeout: 12000 });
  await pScr.waitForFunction(() => Deck.state().run === 0 && !Deck.state().transition, null, { timeout: 12000 });
  await pRem.waitForFunction(() => Deck.state().run === 0 && !Deck.state().transition, null, { timeout: 12000 });
  await pSpk.waitForTimeout(400);
  const readZero = (pg, hasUi) => pg.evaluate((ui) => {
    const dk = Deck.state(), ds = DeckSync.state(), ch = DeckSync.chrono(), ps = Presenter.state(), tt = Presenter.totals();
    const ov = [...document.querySelectorAll('#stage iframe')].find((f) => /ouverture/.test(f.src));
    let step = 0; try { if (ov && ov.contentWindow && ov.contentWindow.OuvertureSlide) step = ov.contentWindow.OuvertureSlide.state().step; } catch {}
    const out = {
      at: dk.slide + '/' + dk.view, run: dk.run, step,
      ch: ds.chapter, sub: ds.sub, sent: ds.sentence, dsPlay: ds.playing, dsMode: ds.mode,
      pId: ps.id, pPlay: ps.playing, pT: ps.t, pElapsed: ps.elapsed,
      leftEqAll: Math.abs(tt.left - tt.all) < 0.01,
      chronoRun: ch.running, chronoBase: ch.baseMs, chronoStart: ch.startAt
    };
    if (ui) {
      out.chronoTxt = document.getElementById('sync-chrono-btn')?.textContent || '';
      out.remainTxt = document.getElementById('sync-remain')?.textContent || '';
      out.expectRemain = 'reste ' + PZTiming.clock(tt.all) + ' à pitcher';
      out.deltaHidden = !!document.getElementById('sync-delta')?.hidden;
    }
    return out;
  }, hasUi);
  const isZero = (r, ui) => r.at === 'ouverture/conf' && r.run === 0 && r.step === 0 && r.ch === 'ouverture/conf' && r.sub === 0 && r.sent === 0 && !r.dsPlay && r.dsMode === 'manual' && r.pId === 'ouverture/conf' && !r.pPlay && r.pT === 0 && r.pElapsed === 0 && r.leftEqAll && !r.chronoRun && r.chronoBase === 0 && r.chronoStart === 0 && (!ui || (r.chronoTxt === '⏱ 0:00 écoulé' && r.remainTxt === r.expectRemain && r.deltaHidden));
  const zSpk1 = await readZero(pSpk, true), zScr1 = await readZero(pScr, false), zRem1 = await readZero(pRem, true);
  // Direct reset from slide <= 3 (usine/y22) via Home key without modal: also resets chrono + playback + presenter to 0
  await pSpk.evaluate(() => { DeckSync.startChrono(); DeckSync.go('usine/y22'); });
  await pSpk.waitForFunction(() => Deck.state().slide === 'usine' && !Deck.state().transition && Presenter.state().id === 'usine/y22', null, { timeout: 15000 });
  await pScr.waitForFunction(() => Deck.state().slide === 'usine' && !Deck.state().transition, null, { timeout: 15000 });
  await pSpk.click('#sync-next-s');
  await pSpk.keyboard.press('Space');
  await pScr.waitForFunction(() => Presenter.state().playing === true, null, { timeout: 5000 });
  await pSpk.waitForTimeout(400);
  await pSpk.keyboard.press('Home');
  await pSpk.waitForFunction(() => Deck.state().run === 0 && !Deck.state().transition, null, { timeout: 12000 });
  await pScr.waitForFunction(() => Deck.state().run === 0 && !Deck.state().transition, null, { timeout: 12000 });
  await pSpk.waitForTimeout(400);
  const directNoModal = await pSpk.evaluate(() => !!(document.getElementById('dk-home-confirm')?.hidden ?? true));
  const zSpk2 = await readZero(pSpk, true), zScr2 = await readZero(pScr, false);
  ok(spkDown.at === 'usine/y22' && spkDown.s === 1 && spkUp.at === 'usine/y22' && spkUp.s === 0 && spkShiftR.startsWith('connaissance/') && spkShiftL.startsWith('usine/') && spkHomeModal.open && !spkHomeModal.hasChk && isZero(zSpk1, true) && isZero(zScr1, false) && isZero(zRem1, true) && directNoModal && isZero(zSpk2, true) && isZero(zScr2, false), 'N15/N24 sync keyboard + #sync-home-btn / Home full reset to 0 on speaker, remote & screen (' + JSON.stringify({ spkDown, spkUp, spkShiftR, spkShiftL, spkHomeModal, zSpk1, zScr1, zRem1, directNoModal, zSpk2, zScr2 }) + ')');

  // N15 smartphone touch swipe (390x844 portrait + 844x390 landscape): thumbnail = slide/step, pitch = sentence, vertical = no action, double-tap thumbnail = play/pause
  await pRem.bringToFront();
  await pRem.setViewportSize({ width: 390, height: 844 });
  await pRem.waitForFunction(() => {
    const ui = document.getElementById('sync-ui'), slot = document.getElementById('sync-stage-slot');
    return !DeckSync.landscape() && ui && getComputedStyle(ui).display !== 'none' && slot && slot.getBoundingClientRect().width > 50;
  }, null, { timeout: 10000 });
  const waitUsineView = async (pg, want) => pg.waitForFunction((v) => {
    if (Deck.state().slide !== 'usine' || Deck.state().view !== v || Deck.state().transition) return false;
    if (DeckSync.state().chapter !== 'usine/' + v) return false;
    const f = [...document.querySelectorAll('#stage iframe')].find((el) => /usine/.test(el.src));
    try { return !f || !f.contentWindow || !f.contentWindow.UsineSlide || f.contentWindow.UsineSlide.state().view === v; } catch { return true; }
  }, want, { timeout: 12000 });
  await pRem.evaluate(() => DeckSync.go('usine/y22'));
  await waitUsineView(pRem, 'y22');
  await pRem.waitForFunction(() => Presenter.state().id === 'usine/y22' && DeckSync.state().sentence === 0, null, { timeout: 12000 });
  await waitUsineView(pScr, 'y22');
  const swipeEl = async (pg, sel, dx, dy) => {
    await pg.waitForFunction((s) => {
      const el = document.querySelector(s);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 10 && r.height > 10 && getComputedStyle(el).visibility !== 'hidden';
    }, sel, { timeout: 10000 });
    await pg.evaluate(({ sel, dx, dy }) => {
      const el = document.querySelector(sel);
      const r = el.getBoundingClientRect();
      const sx = Math.round(r.left + r.width * 0.5), sy = Math.round(r.top + r.height * 0.5);
      const mk = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y, pageX: x, pageY: y });
      const t0 = mk(sx, sy), t1 = mk(sx + dx * 0.5, sy + dy * 0.5), t2 = mk(sx + dx, sy + dy);
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t0], targetTouches: [t0], changedTouches: [t0] }));
      el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, cancelable: true, touches: [t1], targetTouches: [t1], changedTouches: [t1] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t2] }));
    }, { sel, dx, dy });
  };
  // Pitch horizontal swipe left -> sentence 0 -> 1 (same slide), vertical swipe -> ignored, swipe right -> sentence 1 -> 0
  await swipeEl(pRem, '.sync-pitch', -90, 4);
  await pRem.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 8000 });
  await pScr.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 8000 });
  const swPitchNext = await pRem.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, s: DeckSync.state().sentence }));
  await swipeEl(pRem, '.sync-pitch', 10, -95);
  await pRem.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await pRem.waitForTimeout(150);
  const swPitchVert = await pRem.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, s: DeckSync.state().sentence }));
  await swipeEl(pRem, '.sync-pitch', 90, 4);
  await pRem.waitForFunction(() => DeckSync.state().sentence === 0, null, { timeout: 8000 });
  await pScr.waitForFunction(() => DeckSync.state().sentence === 0, null, { timeout: 8000 });
  const swPitchPrev = await pRem.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, s: DeckSync.state().sentence }));
  // Slide thumbnail horizontal swipe left -> next step (usine/y22 -> usine/y25), swipe right -> back to usine/y22
  await swipeEl(pRem, '#sync-stage-slot', -90, 2);
  await waitUsineView(pRem, 'y25');
  await waitUsineView(pScr, 'y25');
  const swThumbNext = await scrAt();
  await swipeEl(pRem, '#sync-stage-slot', 90, 2);
  await waitUsineView(pRem, 'y22');
  await waitUsineView(pScr, 'y22');
  const swThumbPrev = await scrAt();
  // Double-tap thumbnail -> toggles play then pause (focus remote tab + wait sync ready + 120 ms spacing < 360 ms window + at most 2 retries if unchanged after 1 s)
  const dblTapThumb = async () => pRem.evaluate(() => new Promise((resolve) => {
    const el = document.getElementById('sync-stage-slot'), r = el.getBoundingClientRect();
    const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
    const tap = (id) => {
      const t = new Touch({ identifier: id, target: el, clientX: x, clientY: y, pageX: x, pageY: y });
      el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true, touches: [t], targetTouches: [t], changedTouches: [t] }));
      el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true, touches: [], targetTouches: [], changedTouches: [t] }));
    };
    requestAnimationFrame(() => requestAnimationFrame(() => {
      let tap1Seen = false;
      el.addEventListener('touchend', () => { tap1Seen = true; }, { once: true });
      tap(2);
      const t1 = performance.now();
      const sendSecond = () => {
        if (!tap1Seen) return requestAnimationFrame(sendSecond);
        const wait = Math.max(0, 120 - (performance.now() - t1));
        setTimeout(() => { tap(3); resolve({ gap: Math.round(performance.now() - t1), playing: Presenter.state().playing }); }, wait);
      };
      requestAnimationFrame(sendSecond);
    }));
  }));
  const toggleThumbPlay = async (wantPlaying) => {
    await pRem.bringToFront();
    await pRem.evaluate(() => { window.focus(); });
    await pRem.waitForFunction((want) => {
      const ui = document.getElementById('sync-ui'), slot = document.getElementById('sync-stage-slot');
      if (!ui || !slot || DeckSync.landscape() || getComputedStyle(ui).display === 'none') return false;
      const r = slot.getBoundingClientRect();
      return document.visibilityState === 'visible' && r.width > 50 && r.height > 20 && getComputedStyle(slot).visibility !== 'hidden'
        && !Deck.state().transition && Presenter.state().id === DeckSync.state().chapter
        && Presenter.state().playing !== want && DeckSync.state().playing !== want;
    }, wantPlaying, { timeout: 10000 });
    await pScr.waitForFunction((want) => !Deck.state().transition && Presenter.state().playing !== want && DeckSync.state().playing !== want, wantPlaying, { timeout: 8000 });
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) {
        await pRem.bringToFront();
        await pRem.evaluate(() => { window.focus(); });
      }
      await dblTapThumb();
      const changed = await pRem.waitForFunction((want) => Presenter.state().playing === want && DeckSync.state().playing === want, wantPlaying, { timeout: 1000 }).then(() => true, () => false);
      if (changed) break;
    }
    await pRem.waitForFunction((want) => Presenter.state().playing === want, wantPlaying, { timeout: 8000 });
    await pScr.waitForFunction((want) => Presenter.state().playing === want, wantPlaying, { timeout: 8000 });
  };
  await toggleThumbPlay(true);
  const thumbPlayOn = await pScr.evaluate(() => Presenter.state().playing);
  await toggleThumbPlay(false);
  const thumbPlayOff = await pScr.evaluate(() => Presenter.state().playing);
  // Ensure back on usine/y22 sentence 0 cleanly before landscape checks (in case brief playback advanced sentence)
  await pRem.evaluate(() => DeckSync.go('usine/y22'));
  await waitUsineView(pRem, 'y22');
  await waitUsineView(pScr, 'y22');
  await pScr.waitForFunction(() => DeckSync.state().sentence === 0, null, { timeout: 8000 });
  // Landscape swipe (844x390): slide area swipe -> step, sentence bar swipe -> sentence, single-line icon bar present
  await pRem.setViewportSize({ width: 844, height: 390 });
  await pRem.waitForFunction(() => {
    const land = document.getElementById('sync-land'), bar = document.getElementById('sync-land-bar'), zn = document.getElementById('sync-zone-next');
    const btns = [...document.querySelectorAll('#sync-land-opts .sync-icon-btn')];
    return DeckSync.landscape() && land && getComputedStyle(land).display !== 'none'
      && bar && bar.getBoundingClientRect().height > 20
      && zn && zn.getBoundingClientRect().width > 100
      && btns.length >= 6 && btns.every((b) => b.getBoundingClientRect().width >= 44);
  }, null, { timeout: 10000 });
  const landOpts = await pRem.evaluate(() => {
    const btns = [...document.querySelectorAll('#sync-land-opts .sync-icon-btn')];
    const rects = btns.map((b) => b.getBoundingClientRect());
    return { count: btns.length, rows: new Set(rects.map((r) => Math.round((r.top + r.bottom) / 2 / 4))).size, minDim: Math.min(...rects.flatMap((r) => [Math.round(r.width), Math.round(r.height)])), topTxt: document.getElementById('sync-land-clock')?.textContent || '' };
  });
  await swipeEl(pRem, '#sync-land-bar', -90, 3);
  await pRem.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 8000 });
  await pScr.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 8000 });
  const swLandPitch = await pRem.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, s: DeckSync.state().sentence }));
  await swipeEl(pRem, '#sync-zone-next', -95, 3);
  await waitUsineView(pRem, 'y25');
  await waitUsineView(pScr, 'y25');
  const swLandSlide = await scrAt();
  ok(swPitchNext.at === 'usine/y22' && swPitchNext.s === 1 && swPitchVert.s === 1 && swPitchPrev.s === 0 && swThumbNext === 'usine/y25' && swThumbPrev === 'usine/y22' && thumbPlayOn && !thumbPlayOff && landOpts.count >= 6 && landOpts.rows === 1 && landOpts.minDim >= 44 && !/non connecté|Se connecter|Écran éveillé|REMOTE/i.test(landOpts.topTxt) && swLandPitch.at === 'usine/y22' && swLandPitch.s === 1 && swLandSlide === 'usine/y25', 'N15 smartphone swipe (390x844 & 844x390): thumbnail=slide, pitch=sentence, vertical=ignored, dbltap=play/pause, landscape single-line icon bar (' + JSON.stringify({ swPitchNext, swPitchVert, swPitchPrev, swThumbNext, swThumbPrev, thumbPlayOn, thumbPlayOff, landOpts, swLandPitch, swLandSlide }) + ')');

  // N21: bio 7 segments forward & backward via ?role=remote (button + swipe) synced to ?role=screen (FR): t never returns to 1994 while advancing, no fast-scrub, backward settles at previous segment end on both tabs.
  {
    const SEGS = ['1994', '2002', '2008', '2016', '2022', '2025', '2026'];
    const STARTS = [0, 9, 18, 26, 36, 43, 49];
    await pRem.setViewportSize({ width: 390, height: 844 });
    await pRem.waitForFunction(() => getComputedStyle(document.getElementById('sync-ui')).display !== 'none', null, { timeout: 10000 });
    await pRem.evaluate(() => DeckSync.go('ouverture/qui'));
    await pRem.waitForFunction(() => Deck.state().slide === 'ouverture' && Deck.state().view === 'qui' && !Deck.state().transition, null, { timeout: 15000 });
    await pScr.waitForFunction(() => Deck.state().slide === 'ouverture' && Deck.state().view === 'qui' && !Deck.state().transition, null, { timeout: 15000 });
    await pRem.click('#sync-next');
    await pRem.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '1994' && !Deck.state().transition, null, { timeout: 15000 });
    await pScr.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '1994' && !Deck.state().transition, null, { timeout: 15000 });
    const frR = pRem.frames().find((f) => /slides\/bio/.test(f.url()));
    const frS = pScr.frames().find((f) => /slides\/bio/.test(f.url()));
    const armMonitor = (fr) => fr.evaluate(() => {
      window.__n21s = { samples: [], timer: 0 };
      window.__n21s.timer = setInterval(() => {
        const s = window.BioSlide && window.BioSlide.state();
        if (s) window.__n21s.samples.push({ t: s.t, seg: s.seg, playing: s.playing, scrub: s.scrubbing });
      }, 40);
    });
    const resetMonitor = (fr) => fr.evaluate(() => { if (window.__n21s) window.__n21s.samples = []; return window.BioSlide ? window.BioSlide.state().t : 0; });
    const readMonitor = (fr, minExpect, prev, wantSeg) => fr.evaluate(([me, pv, ws]) => {
      const s = window.BioSlide.state(), xs = (window.__n21s && window.__n21s.samples.splice(0)) || [];
      const allT = xs.map((x) => x.t);
      const afterArr = ws ? xs.filter((x) => x.seg === ws).map((x) => x.t) : allT;
      const minAll = allT.length ? Math.min(...allT) : s.t;
      const minArr = afterArr.length ? Math.min(...afterArr) : s.t;
      const maxArr = afterArr.length ? Math.max(...afterArr) : s.t;
      return { seg: s.seg, t: +s.t.toFixed(2), minAll: +minAll.toFixed(2), minArr: +minArr.toFixed(2), maxArr: +maxArr.toFixed(2), playing: s.playing, anyScrub: xs.some((x) => x.scrub) || s.scrubbing, never1994: minAll >= pv - 0.1 && minArr >= me - 0.1 && (me === 0 || minArr >= 8.9) };
    }, [minExpect, prev, wantSeg]);
    await armMonitor(frR); await armMonitor(frS);
    await pRem.waitForTimeout(450);
    const enterR = await readMonitor(frR, 0, 0, '1994'), enterS = await readMonitor(frS, 0, 0, '1994');
    const fwdSync = [];
    for (let i = 1; i < SEGS.length; i++) {
      const prevR = await resetMonitor(frR), prevS = await resetMonitor(frS);
      if (i % 2 === 1) await pRem.click('#sync-next');
      else await swipeEl(pRem, '#sync-stage-slot', -90, 2);
      await pRem.waitForFunction((v) => Deck.state().slide === 'bio' && Deck.state().view === v, SEGS[i], { timeout: 8000 });
      await pScr.waitForFunction((v) => Deck.state().slide === 'bio' && Deck.state().view === v, SEGS[i], { timeout: 8000 });
      await pRem.waitForTimeout(450);
      const rR = await readMonitor(frR, STARTS[i], prevR, SEGS[i]), rS = await readMonitor(frS, STARTS[i], prevS, SEGS[i]);
      fwdSync.push({
        want: SEGS[i], rR, rS,
        ok: rR.seg === SEGS[i] && rS.seg === SEGS[i] && rR.never1994 && rS.never1994 && !rR.anyScrub && !rS.anyScrub && rR.playing && rS.playing && (rR.maxArr - rR.minArr < 2.2) && (rS.maxArr - rS.minArr < 2.2)
      });
    }
    await pRem.click('#sync-next');
    await pRem.waitForFunction(() => Deck.state().slide === 'usine' && !Deck.state().transition, null, { timeout: 15000 });
    await pScr.waitForFunction(() => Deck.state().slide === 'usine' && !Deck.state().transition, null, { timeout: 15000 });
    const syncExitOk = (await scrAt()).startsWith('usine/');
    const backSync = [];
    for (let i = SEGS.length - 1; i >= 0; i--) {
      await resetMonitor(frR); await resetMonitor(frS);
      if (i % 2 === 1) await pRem.click('#sync-prev');
      else await swipeEl(pRem, '#sync-stage-slot', 90, 2);
      await pRem.waitForFunction((v) => Deck.state().slide === 'bio' && Deck.state().view === v && !Deck.state().transition, SEGS[i], { timeout: 15000 });
      await pScr.waitForFunction((v) => Deck.state().slide === 'bio' && Deck.state().view === v && !Deck.state().transition, SEGS[i], { timeout: 15000 });
      await pRem.waitForTimeout(250);
      const rR = await readMonitor(frR, 0, 0, SEGS[i]), rS = await readMonitor(frS, 0, 0, SEGS[i]);
      backSync.push({
        want: SEGS[i], rR, rS,
        ok: rR.seg === SEGS[i] && rS.seg === SEGS[i] && !rR.playing && !rS.playing && !rR.anyScrub && !rS.anyScrub && rR.t >= STARTS[i] + 3 && rS.t >= STARTS[i] + 3
      });
    }
    await frR.evaluate(() => { clearInterval(window.__n21s.timer); delete window.__n21s; });
    await frS.evaluate(() => { clearInterval(window.__n21s.timer); delete window.__n21s; });
    await pRem.click('#sync-prev');
    await pRem.waitForFunction(() => Deck.state().slide === 'ouverture' && !Deck.state().transition, null, { timeout: 15000 });
    await pScr.waitForFunction(() => Deck.state().slide === 'ouverture' && !Deck.state().transition, null, { timeout: 15000 });
    const syncBackOuv = (await scrAt()).startsWith('ouverture/');
    ok(enterR.seg === '1994' && enterS.seg === '1994' && enterR.playing && enterS.playing && !enterR.anyScrub && !enterS.anyScrub && fwdSync.every((x) => x.ok) && syncExitOk && backSync.every((x) => x.ok) && syncBackOuv,
      'N21 bio remote + screen sync (FR, button + swipe, 7 segments fwd/back): never returns to 1994 or fast-scrubs, backward settles at previous segment end on both tabs (' + JSON.stringify({ enterR, enterS, fwdBad: fwdSync.filter((x) => !x.ok), syncExitOk, backBad: backSync.filter((x) => !x.ok), syncBackOuv }) + ')');
  }

  // P0 connection icon states: 200 -> connected (green), 401 -> unauth (gray outline), 403 -> forbidden (orange)
  if (!live) {
    const authStates = {};
    const selfOrigin = new URL(url).origin;
    for (const [code, expectStatus] of [[200, 'connected'], [401, 'unauth'], [403, 'forbidden']]) {
      mockAuthCode = code;
      const ctxA = await b.newContext({ viewport: { width: 390, height: 844 } });
      const pA = await ctxA.newPage(); pA.on('pageerror', (e) => errs.push(e.message));
      await pA.goto(url + '?role=remote&scenario=full-track&sync=' + encodeURIComponent(selfOrigin), { waitUntil: 'domcontentloaded' });
      await pA.waitForFunction((st) => document.getElementById('sync-auth-btn')?.dataset.authStatus === st, expectStatus, { timeout: 15000 }).catch(() => {});
      await pA.waitForTimeout(200);
      authStates[code] = await pA.evaluate(() => {
        const b = document.getElementById('sync-auth-btn');
        const topTxt = document.querySelector('.sync-top')?.textContent || '';
        return { status: b?.dataset.authStatus, tip: b?.title, text: (b?.textContent || '').trim(), noLongText: !/non connecté|Se connecter|Écran éveillé|REMOTE/i.test(topTxt) };
      });
      await ctxA.close();
      for (const r of mockSseRes) { try { r.end(); } catch {} }
      mockSseRes.clear();
    }
    mockAuthCode = 0;
    ok(authStates[200]?.status === 'connected' && authStates[200]?.text === '' && authStates[200]?.noLongText && authStates[401]?.status === 'unauth' && authStates[401]?.text === '' && authStates[401]?.noLongText && authStates[403]?.status === 'forbidden' && authStates[403]?.text === '' && authStates[403]?.noLongText, 'P0 auth icon states (200=connected, 401=unauth, 403=forbidden) with zero long text in top bar (' + JSON.stringify(authStates) + ')');
  }

  await ctx.close();

  // 3. Mobile phone viewport (390x844, isMobile, hasTouch) + polluted localStorage: ?role=remote must NEVER auto-start over 20 s
  const ctxMob = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'en-US', extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' } });
  const pMob = await ctxMob.newPage(); hook(pMob);
  await pMob.addInitScript(() => {
    if (!sessionStorage.getItem('__seed_done')) {
      sessionStorage.setItem('__seed_done', '1');
      try {
        localStorage.setItem('kd-presenter-v1', JSON.stringify({ mode: 'auto', auto: 1, playing: true, subs: 'en', voice: 'en' }));
        localStorage.setItem('kd-deck-v1', JSON.stringify({ lang: 'en', mode: 'auto' }));
      } catch (e) {}
    }
  });
  await pMob.goto(url + '?role=remote');
  await pMob.waitForFunction(() => window.DeckSync && window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  const mobStart = await pMob.evaluate(() => ({
    at: Deck.state().slide + '/' + Deck.state().view,
    sent: DeckSync.state().sentence,
    mode: DeckSync.state().mode,
    playing: DeckSync.state().playing,
    pPlay: Presenter.state().playing,
    lang: document.documentElement.lang,
    voice: Presenter.state().voice,
    subs: Presenter.state().subs,
    manualOn: document.getElementById('sync-mode-btn')?.dataset.mode === 'manual',
    lsP: localStorage.getItem('kd-presenter-v1')
  }));
  await pMob.waitForTimeout(20000);
  const mobAfter = await pMob.evaluate(() => ({
    at: Deck.state().slide + '/' + Deck.state().view,
    sent: DeckSync.state().sentence,
    mode: DeckSync.state().mode,
    playing: DeckSync.state().playing,
    pPlay: Presenter.state().playing
  }));
  ok(mobStart.mode === 'manual' && mobStart.manualOn && !mobStart.playing && !mobStart.pPlay && mobAfter.at === mobStart.at && mobAfter.sent === mobStart.sent && mobAfter.mode === 'manual' && !mobAfter.playing && !mobAfter.pPlay && (!mobStart.lsP || !/"mode"\s*:\s*"auto"/.test(mobStart.lsP)), 'sync: ?role=remote on mobile (390x844, isMobile, hasTouch) + polluted localStorage stays in Manuel and does not advance over 20 s (' + JSON.stringify({ mobStart, mobAfter }) + ')');

  // 4. Default language is FR everywhere even with en-US browser locale and polluted localStorage (/, ?role=remote, ?role=screen&sound=1)
  const pFrDeck = await ctxMob.newPage(); hook(pFrDeck);
  await pFrDeck.goto(url);
  await pFrDeck.waitForFunction(() => window.Deck && window.Presenter && !Deck.state().transition, null, { timeout: 20000 });
  const frDeck = await pFrDeck.evaluate(() => ({ lang: document.documentElement.lang, voice: Presenter.state().voice, subs: Presenter.state().subs, playing: Presenter.state().playing }));
  await pFrDeck.close();

  const pFrScr = await ctxMob.newPage(); hook(pFrScr);
  await pFrScr.goto(url + '?role=screen&sound=1');
  await pFrScr.waitForFunction(() => window.DeckSync && window.Presenter && !Deck.state().transition, null, { timeout: 20000 });
  const frScr = await pFrScr.evaluate(() => ({ lang: document.documentElement.lang, voice: Presenter.state().voice, subs: Presenter.state().subs, sLang: DeckSync.state().lang, sSubs: DeckSync.state().subs, playing: Presenter.state().playing }));
  await pFrScr.close();

  ok(mobStart.lang === 'fr' && mobStart.voice === 'fr' && mobStart.subs === 'off' && frDeck.lang === 'fr' && frDeck.voice === 'fr' && frDeck.subs === 'en' && !frDeck.playing && frScr.lang === 'fr' && frScr.voice === 'fr' && frScr.subs === 'off' && frScr.sLang === 'fr' && frScr.sSubs === 'off' && !frScr.playing, 'default language is FR everywhere, subtitles off on the sync roles without ?subs= (/, ?role=remote, ?role=screen&sound=1) even with en-US locale & polluted localStorage (' + JSON.stringify({ remote: { lang: mobStart.lang, voice: mobStart.voice, subs: mobStart.subs }, deck: frDeck, screen: frScr }) + ')');
  await ctxMob.close();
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
// ---- narration scenarios (?scenario=<name>, presenter/tools/scenarios.mjs): default, selection, fallback, hidden slides, sync propagation ----
// The site ships the published scenarios only; the check serves a scenario of its own ("test-track": one sentence changed,
// one chapter left out) through the same two files a published one uses (presenter/scenario.js, scenarios/<name>/script-data.js).
async function scenarios(url, errs) {
  if (!/^https?:/.test(url) || !fs.existsSync(path.join(root, 'presenter/scenario.js'))) return;
  const SCN = await import('../presenter/tools/scenarios.mjs'), w = {}; new Function('window', fs.readFileSync(path.join(root, 'presenter/script-data.js'), 'utf8'))(w);
  const full = w.PRESENTER_SCRIPT, cw = {}; new Function('window', fs.readFileSync(path.join(root, 'deck-catalog.js'), 'utf8'))(cw);
  const seqIds = Object.keys(cw.DECK_CATALOG).flatMap((s) => cw.DECK_CATALOG[s].sequence.map((v) => s + '/' + v)), drop = full.chapters.map((c) => c.id).filter((id) => seqIds.includes(id))[3], first = full.chapters[0].id, TEXT = 'Scénario de test, première phrase.';
  const alt = { ...full, scenario: 'test-track', drop: [drop], chapters: full.chapters.filter((c) => c.id !== drop).map((c) => (c.id === first ? { ...c, fr: [TEXT, ...c.fr.slice(1)] } : c)) };
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const hook = (p) => { p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text())); };
  // "hide-track": the full-track texts, one whole slide hidden and one chapter of another slide hidden (the "hidden" list of a scenario).
  const slideIds = seqIds.map((k) => k.split('/')[0]).filter((s, i, a) => a.indexOf(s) === i), hidS = slideIds[2], hidBefore = slideIds[1], hidAfter = slideIds[3], hidN = seqIds.filter((k) => k.startsWith(hidS + '/')).length;
  const hidC = (seqIds.filter((k) => k.startsWith(hidAfter + '/'))[1]) || seqIds.filter((k) => k.startsWith(slideIds[4] + '/'))[1] || null, HID = [hidS, ...(hidC ? [hidC] : [])];
  await ctx.route(/\/presenter\/scenario\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: SCN.scenarioJs([{ name: 'test-track', v: 't1', drop: [drop] }, { name: 'hide-track', v: 't1', drop: [], hidden: HID }]) }));
  await ctx.route(/\/presenter\/scenarios\/hide-track\/script-data\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.PRESENTER_SCRIPT = ' + JSON.stringify({ ...full, scenario: 'hide-track' }) + ';\n' }));
  await ctx.route(/\/presenter\/scenarios\/test-track\/script-data\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.PRESENTER_SCRIPT = ' + JSON.stringify(alt) + ';\n' }));
  const read = (p) => p.evaluate(() => ({ name: (window.PRESENTER_SCENARIO || {}).name, asked: (window.PRESENTER_SCENARIO || {}).asked, list: (window.PRESENTER_SCENARIO || {}).list, data: window.PRESENTER_SCRIPT.scenario || null, first: window.PRESENTER_SCRIPT.chapters[0].fr[0], order: Presenter.order(), on: Deck.items().filter((x) => x.on).length, search: location.search }));
  const ready = (p) => p.waitForFunction(() => window.Deck && window.Presenter && !Deck.state().transition, null, { timeout: 20000 });
  const open = async (q) => { const p = await ctx.newPage(); hook(p); await p.goto(url + q); await ready(p); return p; };
  const p0 = await open('#auto=0'), s0 = await read(p0); if (s0.name == null) { console.log('     scenario switch not hosted: scenario checks skipped'); return ctx.close(); }
  ok(s0.name === 'full-track' && s0.asked === null && s0.data === null && s0.first === full.chapters[0].fr[0] && s0.order.includes(drop) && !/scenario=/.test(s0.search), 'scenario: without ?scenario= the deck plays full-track, every chapter, and no scenario parameter is written (' + (s0.search || 'no query') + ')');
  const p1 = await open('?scenario=test-track#auto=0'), s1 = await read(p1);
  ok(s1.name === 'test-track' && s1.data === 'test-track' && s1.first === TEXT && !s1.order.includes(drop) && s1.order.length === s0.order.length - 1 && s1.on === s0.on - 1 && /[?&]scenario=test-track/.test(s1.search), 'scenario: ?scenario=test-track loads its texts and leaves its dropped chapter out of the order (' + drop + ')');
  const p2 = await open('?scenario=ghost-track#auto=0'), s2 = await read(p2);
  ok(s2.name === 'full-track' && s2.asked === 'ghost-track' && s2.data === null && s2.first === s0.first && s2.order.length === s0.order.length, 'scenario: an unknown or unpublished scenario falls back to full-track');
  // hidden slides: off in the running order, so next / prev, the keys, the header and the presenter (order, chrono) skip them
  const p3 = await open('?scenario=hide-track#auto=0'), s3 = await read(p3), hd3 = await p3.evaluate(() => Deck.header().sections.map((x) => x.slide));
  ok(s3.name === 'hide-track' && !s3.order.some((k) => k.startsWith(hidS + '/')) && (!hidC || !s3.order.includes(hidC)) && s3.order.length === s0.order.length - s0.order.filter((k) => k.startsWith(hidS + '/') || k === hidC).length && s3.on === s0.on - hidN - (hidC ? 1 : 0) && !hd3.includes(hidS) && hd3.includes(hidAfter),
    'scenario: ?scenario=hide-track skips its hidden slide (' + hidS + ', ' + hidN + ' chapter(s)) and its hidden chapter (' + hidC + ') in the order, the presenter and the header');
  const at3 = () => p3.evaluate(() => Deck.state().slide), settle3 = async () => { await p3.waitForTimeout(900); await p3.waitForFunction(() => !Deck.state().transition, null, { timeout: 20000 }); await p3.waitForTimeout(300); };
  await p3.evaluate((s) => Deck.go(s), hidBefore); await settle3(); await p3.evaluate(() => Deck.nextSlide()); await settle3(); const fwd3 = await at3();
  await p3.evaluate(() => Deck.prevSlide()); await settle3(); const back3 = await at3();
  await p3.evaluate(() => document.getElementById('stage').focus()); let key3 = back3; for (let i = 0; i < 40 && key3 === hidBefore; i++) { await p3.keyboard.press('ArrowRight'); await p3.waitForTimeout(350); await p3.waitForFunction(() => !Deck.state().transition, null, { timeout: 20000 }); key3 = await at3(); }
  ok(fwd3 === hidAfter && back3 === hidBefore && key3 === hidAfter && (await p3.evaluate((s) => Deck.go(s), hidS)) === false, 'scenario: next slide from ' + hidBefore + ' lands on ' + hidAfter + ', previous comes back, the arrow keys walk past the hidden slide too (got ' + fwd3 + ', ' + back3 + ', ' + key3 + ')');
  const tot = (p) => p.evaluate(() => { const t = Presenter.totals(); return { count: t.count, all: t.all }; }), t0 = await tot(p0), t3 = await tot(p3);
  ok(t3.count === s3.order.length && t3.count < t0.count && t3.all < t0.all, 'scenario: the presenter totals (chrono budget) are those of the shortened order (' + t3.count + '/' + t0.count + ' chapters, ' + Math.round(t3.all) + ' s of ' + Math.round(t0.all) + ' s)');
  await p0.close(); await p1.close(); await p2.close(); await p3.close();
  // sync: the pilot's scenario reaches the screen (which reloads on it); another pilot follows on a live action only
  const pScr = await open('?role=screen&sound=0&sync=0'), pRem = await open('?role=remote&sync=0');
  ok((await read(pScr)).name === 'full-track' && (await read(pRem)).name === 'full-track', 'scenario sync: screen and remote start on full-track');
  const pSpk = await open('?scenario=test-track&role=speaker&sync=0');
  const followed = await pScr.waitForFunction(() => window.PRESENTER_SCENARIO && PRESENTER_SCENARIO.name === 'test-track' && window.DeckSync && window.Presenter, null, { timeout: 15000 }).then(() => true, () => false);
  const sScr = followed ? await read(pScr) : {}; await pRem.waitForTimeout(800); const remBefore = (await read(pRem)).name;
  ok(followed && sScr.first === TEXT && /[?&]scenario=test-track/.test(sScr.search) && /[?&]role=screen/.test(sScr.search) && /[?&]sound=0/.test(sScr.search), 'scenario sync: the screen follows the speaker\'s scenario and keeps its own parameters (' + (sScr.search || 'no reload') + ')');
  await pSpk.bringToFront(); await pSpk.click('#sync-next');
  const remFollowed = await pRem.waitForFunction(() => window.PRESENTER_SCENARIO && PRESENTER_SCENARIO.name === 'test-track' && window.Presenter, null, { timeout: 15000 }).then(() => true, () => false);
  ok(remBefore === 'full-track' && remFollowed && (await read(pSpk)).name === 'test-track', 'scenario sync: a second pilot keeps its scenario on connection and follows on the speaker\'s next action (' + remBefore + ' -> ' + (remFollowed ? 'test-track' : 'not followed') + ')');
  await ctx.close();
  // The remote chooses "Fast track / Full track" (fast-track by default): screen and speaker switch IN PLACE, hidden chapters are skipped.
  const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx2.route(/\/presenter\/scenario\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: SCN.scenarioJs([{ name: 'fast-track', v: 't1', drop: [], hidden: HID }]) }));
  await ctx2.route(/\/presenter\/scenarios\/fast-track\/script-data\.js(\?|$)/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.PRESENTER_SCRIPT = ' + JSON.stringify({ ...full, scenario: 'fast-track', chapters: full.chapters.map((c) => (c.id === first ? { ...c, fr: [TEXT, ...c.fr.slice(1)] } : c)) }) + ';\n' }));
  const open2 = async (q) => { const p = await ctx2.newPage(); hook(p); await p.goto(url + q); await ready(p); await p.waitForFunction(() => window.DeckSync, null, { timeout: 20000 }); return p; };
  const fScr = await open2('?role=screen&sound=0&sync=0'), fSpk = await open2('?role=speaker&sync=0');
  await fScr.evaluate(() => { window.__samePage = 1; }); await fSpk.evaluate(() => { window.__samePage = 1; });
  const fRem = await open2('?role=remote&sync=0');
  const onScn = (p, n) => p.waitForFunction((n) => window.DeckSync && DeckSync.scenario() === n && PRESENTER_SCENARIO.name === n, n, { timeout: 15000 }).then(() => true, () => false);
  const fast = [await onScn(fRem, 'fast-track'), await onScn(fScr, 'fast-track'), await onScn(fSpk, 'fast-track')];
  const view = (p) => p.evaluate(() => ({ same: window.__samePage === 1, order: Presenter.order(), first: window.PRESENTER_SCRIPT.chapters[0].fr[0], count: Presenter.totals().count, at: Deck.state().slide + '/' + Deck.state().view, search: location.search,
    btns: [...document.querySelectorAll('#sync-scn .sync-scn-btn')].map((x) => x.textContent + (x.classList.contains('is-on') ? '*' : '')).join('|') }));
  const vScr = await view(fScr), vSpk = await view(fSpk), vRem = await view(fRem), hiddenIn = (o) => o.some((k) => k.startsWith(hidS + '/')) || (hidC && o.includes(hidC));
  ok(fast.every(Boolean) && vScr.same && vSpk.same && vScr.first === TEXT && !hiddenIn(vScr.order) && !hiddenIn(vSpk.order) && !hiddenIn(vRem.order) && vRem.btns === 'Fast track*|Full track' && vSpk.btns === 'Fast track*|Full track' && vRem.count === vRem.order.length && vRem.count < s0.order.length && /scenario=fast-track/.test(vRem.search),
    'scenario sync: a remote without ?scenario= starts on fast-track; screen and speaker follow in place (no page load), texts, order and chrono are the fast-track ones, the choice shows on remote and speaker (' + fast.join() + ', ' + vRem.btns + ', ' + vRem.count + '/' + s0.order.length + ' chapters)');
  const lastBefore = s0.order.filter((k) => k.startsWith(hidBefore + '/')).pop(), firstAfter = vRem.order.find((k) => k.startsWith(hidAfter + '/'));
  await fRem.bringToFront(); await fRem.evaluate((k) => DeckSync.go(k), lastBefore); await fScr.waitForFunction((k) => Deck.state().slide + '/' + Deck.state().view === k && !Deck.state().transition, lastBefore, { timeout: 20000 }).catch(() => {});
  await fRem.waitForFunction(() => !Deck.state().transition, null, { timeout: 20000 }); await fRem.waitForTimeout(600); await fRem.evaluate(() => DeckSync.next()); // (the 1440 px remote is in its landscape layout: the dock is not shown)
  const skipped = await fScr.waitForFunction((k) => Deck.state().slide + '/' + Deck.state().view === k && !Deck.state().transition, firstAfter, { timeout: 20000 }).then(() => true, () => false);
  ok(skipped && (await view(fRem)).at === firstAfter, 'scenario sync: on fast-track the remote\'s next from ' + lastBefore + ' skips the hidden slide ' + hidS + ' and lands on ' + firstAfter + ' on remote and screen (screen ' + (await view(fScr)).at + ')');
  await fRem.evaluate(() => document.querySelector('#sync-scn .sync-scn-btn[data-scenario="full-track"]').click());
  const full2 = [await onScn(fRem, 'full-track'), await onScn(fScr, 'full-track'), await onScn(fSpk, 'full-track')], wScr = await view(fScr), wSpk = await view(fSpk), wRem = await view(fRem);
  ok(full2.every(Boolean) && wScr.same && wSpk.same && hiddenIn(wScr.order) && wScr.order.length === s0.order.length && wScr.first === full.chapters[0].fr[0] && wScr.at === firstAfter && wRem.btns === 'Fast track|Full track*' && wSpk.btns === 'Fast track|Full track*' && wRem.count === s0.order.length,
    'scenario sync: « Full track » on the remote brings every screen back to full-track in place, on the same chapter, hidden slides shown again (' + full2.join() + ', ' + wScr.at + ', ' + wScr.order.length + ' chapters)');
  await fRem.evaluate(() => DeckSync.prev()); const backHid = await fScr.waitForFunction((s) => Deck.state().slide === s && !Deck.state().transition, hidS, { timeout: 20000 }).then(() => true, () => false);
  ok(backHid, 'scenario sync: on full-track the remote\'s previous from ' + firstAfter + ' shows the slide fast-track hides (' + hidS + ')');
  await fRem.waitForFunction(() => !Deck.state().transition, null, { timeout: 20000 }); await fRem.waitForTimeout(600);
  await fRem.evaluate(() => document.querySelector('#sync-scn .sync-scn-btn[data-scenario="fast-track"]').click()); const fast3 = [await onScn(fRem, 'fast-track'), await onScn(fScr, 'fast-track')];
  const moved = await fScr.waitForFunction((k) => Deck.state().slide + '/' + Deck.state().view === k && !Deck.state().transition, firstAfter, { timeout: 20000 }).then(() => true, () => false);
  await fRem.evaluate(() => DeckSync.goHome()); await fScr.waitForFunction((k) => Deck.state().slide + '/' + Deck.state().view === k, vRem.order[0], { timeout: 20000 }).catch(() => {}); await fScr.waitForTimeout(500);
  ok(fast3.every(Boolean) && moved && (await view(fScr)).at === vRem.order[0] && (await fScr.evaluate(() => DeckSync.scenario())) === 'fast-track' && (await fRem.evaluate(() => DeckSync.scenario())) === 'fast-track',
    'scenario sync: back to « Fast track » on a hidden chapter moves every screen to the next shown one (' + firstAfter + '); back to start keeps fast-track');
  await ctx2.close();
  // 3-scenario selector on the real built scenario.js (Fast track | Full track | Full + bio) when 3 scenarios are published
  if (fs.existsSync(path.join(root, 'presenter/scenarios/full-full-track/script-data.js'))) {
    const ctx3 = await b.newContext({ viewport: { width: 390, height: 844 } });
    const p3Scr = await ctx3.newPage(); hook(p3Scr); await p3Scr.goto(url + '?role=screen&sound=0&sync=0'); await ready(p3Scr); await p3Scr.waitForFunction(() => window.DeckSync, null, { timeout: 20000 });
    const p3Rem = await ctx3.newPage(); hook(p3Rem); await p3Rem.goto(url + '?role=remote&sync=0'); await ready(p3Rem); await p3Rem.waitForFunction(() => window.DeckSync, null, { timeout: 20000 });
    const on3 = (p, n) => p.waitForFunction((n) => window.DeckSync && DeckSync.scenario() === n && PRESENTER_SCENARIO.name === n, n, { timeout: 15000 }).then(() => true, () => false);
    const boot3 = [await on3(p3Rem, 'fast-track'), await on3(p3Scr, 'fast-track')];
    const btns3 = await p3Rem.evaluate(() => [...document.querySelectorAll('#sync-scn .sync-scn-btn')].map((x) => x.textContent + (x.classList.contains('is-on') ? '*' : '')).join('|'));
    await p3Rem.evaluate(() => document.querySelector('#sync-scn .sync-scn-btn[data-scenario="full-full-track"]').click());
    const sw3 = [await on3(p3Rem, 'full-full-track'), await on3(p3Scr, 'full-full-track')];
    const ordFullBio = await p3Scr.evaluate(() => Presenter.order());
    await p3Rem.evaluate(() => document.querySelector('#sync-scn .sync-scn-btn[data-scenario="full-track"]').click());
    const swFull = [await on3(p3Rem, 'full-track'), await on3(p3Scr, 'full-track')];
    const ordFull = await p3Scr.evaluate(() => Presenter.order());
    ok(boot3.every(Boolean) && btns3 === 'Fast track*|Full track|Full + bio' && sw3.every(Boolean) && ordFullBio.includes('bio/1994') && swFull.every(Boolean) && !ordFull.includes('bio/1994'),
      'scenario sync (3 published): remote starts on fast-track, shows « Fast track*|Full track|Full + bio », Full + bio shows bio/1994, Full track hides it (' + btns3 + ', full+bio=' + ordFullBio.length + ', full=' + ordFull.length + ')');
    await ctx3.close();
  }
}
// ---- modular groups for conditional CI (socle, slides, cinematic, viewer-sample, organiser, polls-review) ----
const hookPage = (p, errs, ext, extraOrigins = []) => {
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  p.on('request', (r) => {
    const u = r.url();
    if (u.startsWith(base) || /^(file|data|blob|about):/.test(u)) return;
    if (REMOTE && u.startsWith(REMOTE + '/')) return;
    if (extraOrigins.some((o) => o && u.startsWith(o + '/'))) return;
    ext.push(u);
  });
};

// Always-on fast baseline (< 1 min): page loads, header geometry & order, one next/prev, 0 console error, 0 external request.
async function runSocle(url, errs, ext) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage();
  hookPage(p, errs, ext);
  await p.goto(url);
  await p.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  await p.waitForTimeout(400);
  const st = () => p.evaluate(() => Deck.state());
  const s0 = await st();
  ok(Boolean(s0.slide && s0.view), 'socle: page chargée (' + s0.slide + '/' + s0.view + ')');
  if (await p.evaluate(() => !!window.Presenter)) {
    ok(await p.evaluate(() => Presenter.state().mode !== 'playing'), 'socle: mode manuel par défaut');
    const pa = await p.context().newPage(); await pa.goto(url + '?autoplay=1&3d=0&sound=0'); await pa.waitForFunction(() => window.Deck && window.Presenter && !Deck.state().transition, null, { timeout: 20000 });
    const a0 = await pa.evaluate(() => Presenter.state().playing), a1 = await pa.waitForFunction(() => Presenter.state().playing, null, { timeout: 12000 }).then(() => true, () => false); await pa.close();
    const pr = await p.context().newPage(); await pr.goto(url + '?autoplay=1&role=screen&sound=0'); await pr.waitForFunction(() => window.Deck && window.Presenter && !Deck.state().transition, null, { timeout: 20000 }); await pr.waitForTimeout(5000);
    const r1 = await pr.evaluate(() => Presenter.state().playing); await pr.close();
    ok(!a0 && a1 && !r1, 'socle: deck public, lecture lancée d\'elle-même 3 s après le chargement (?autoplay=1) ; jamais sur un rôle (' + JSON.stringify({ atLoad: a0, after: a1, role: r1 }) + ')');
  }
  const hdCheck = await p.evaluate(() => {
    const hd = document.getElementById('hd'), stg = document.getElementById('stage'), nav = document.getElementById('nav');
    const r = hd.getBoundingClientRect(), k = Math.min(stg.clientWidth / 1920, stg.clientHeight / 1080);
    const secSeq = [];
    Deck.items().forEach((x) => { if (!x.on) return; const d = DECK.slides[x.s], id = (d.sections && d.sections[x.v]) || d.section || x.s; if (!secSeq.length || secSeq.at(-1) !== id) secSeq.push(id); });
    const h = Deck.header();
    const btns = ['tplay', 'tprev', 'tnext'].every((id) => { const e = document.getElementById(id); return e && !e.hidden && e.getBoundingClientRect().width > 0; });
    return {
      orderOk: h.sections.map((x) => x.slide).join('>') === secSeq.join('>'),
      sections: h.sections.length,
      h: r.height, want: 100 * k, top: r.top, y: (stg.clientHeight - 1080 * k) / 2,
      over: nav.scrollWidth - nav.clientWidth,
      rows: new Set([...nav.querySelectorAll('.sec.open .hi, .sec-b')].filter((el) => el.offsetWidth).map((el) => Math.round(el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2))).size,
      btns
    };
  });
  ok(hdCheck.orderOk && hdCheck.btns && Math.abs(hdCheck.h - hdCheck.want) < 0.6 && Math.abs(hdCheck.top - hdCheck.y) < 0.6 && hdCheck.over <= 0 && hdCheck.rows === 1,
    'socle: en-tête conforme (' + hdCheck.sections + ' sections, ' + hdCheck.h.toFixed(1) + ' px, 1 ligne)');
  const at0 = s0.slide + '/' + s0.view;
  await p.click('#tnext');
  await p.waitForFunction((a) => !Deck.state().transition && (Deck.state().slide + '/' + Deck.state().view) !== a, at0, { timeout: 15000 });
  const s1 = await st(), at1 = s1.slide + '/' + s1.view;
  await p.click('#tprev');
  await p.waitForFunction((a) => !Deck.state().transition && (Deck.state().slide + '/' + Deck.state().view) === a, at0, { timeout: 15000 });
  const s2 = await st(), at2 = s2.slide + '/' + s2.view;
  ok(at1 !== at0 && at2 === at0, 'socle: suivant/précédent (' + at0 + ' → ' + at1 + ' → ' + at2 + ')');
  await ctx.close();
}

// Targeted 2D slide verification: walks ONLY the enabled chapters of the changed slide(s) and checks their header section.
async function runSlides(url, slideIds, errs, ext) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage();
  hookPage(p, errs, ext);
  await p.goto(url);
  await p.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  const st = () => p.evaluate(() => Deck.state());
  for (const sid of slideIds) {
    const wanted = await p.evaluate((id) => Deck.items().filter((x) => x.on && x.s === id).map((x) => x.s + '/' + x.v), sid);
    if (!wanted.length) { console.log('     slide ' + sid + ': aucun chapitre actif'); continue; }
    const [s0, v0] = wanted[0].split('/');
    await p.evaluate(([s, v]) => Deck.go(s, v), [s0, v0]);
    await p.waitForFunction((id) => Deck.state().slide === id && !Deck.state().transition, sid, { timeout: 20000 });
    await p.waitForTimeout(400);
    const file = await p.evaluate((id) => DECK.slides[id].file, sid);
    const fr = p.frames().find((f) => f.url().includes(file));
    const own = fr ? await fr.evaluate(() => { const e = document.querySelector('.ss-header') || document.querySelector('body header'); return e ? getComputedStyle(e).visibility : 'none'; }) : 'no frame';
    ok(own === 'hidden', 'slide ' + sid + ': iframe chargée et en-tête interne masqué (' + own + ')');
    if (sid === 'bio') {
      const tools = await p.evaluate(() => Deck.header().tools);
      ok(tools >= 2, 'slide bio: contrôles présents dans l\'en-tête (' + tools + ')'); // sound, papers (play is the deck's)
    }
    const seen = [];
    const look = async () => { const s = await st(); const k = s.slide + '/' + s.view; if (s.slide === sid && seen.at(-1) !== k) seen.push(k); return s; };
    for (let i = 0; i < wanted.length + 6; i++) {
      let s = await look();
      for (const end = Date.now() + 5000; s.slide === sid && !wanted.includes(s.slide + '/' + s.view) && Date.now() < end;) { await p.waitForTimeout(50); s = await look(); }
      if (seen.at(-1) === wanted.at(-1) || s.slide !== sid) break;
      await p.click('#next', { force: true });
      for (const end = Date.now() + (sid === 'bio' ? 1500 : 2200); Date.now() < end;) {
        await p.waitForTimeout(100);
        const cur = await look();
        if (cur.slide !== sid) break;
      }
    }
    const miss = wanted.filter((x) => !seen.includes(x));
    ok(miss.length === 0, 'slide ' + sid + ': tous les chapitres 2D atteints (' + seen.length + '/' + wanted.length + ')' + (miss.length ? ' manquants ' + JSON.stringify(miss) : ''));
  }
  await ctx.close();
}

// 3D cinematic check (targeted chapters or witness transition) using SwiftShader (?cine-force=1).
async function runCinematic(url, targets, errs, ext) {
  if (!/^https?:/.test(url)) return;
  if (!fs.existsSync(path.join(root, 'cinematic/dist/cinematic.js'))) {
    console.log('     cinematic: module absent de site/ — ignoré');
    return;
  }
  const list = [...new Set(targets)].slice(0, 2);
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } }), p = await ctx.newPage();
  hookPage(p, errs, ext);
  await p.goto(url + '?cine-force=1&at=' + encodeURIComponent(list[0]));
  await p.waitForFunction(() => window.Deck && window.Cinematic && !Deck.state().transition, null, { timeout: 20000 });
  ok(await p.evaluate(() => !!window.Cinematic && !window.__CinematicModule), 'cinematic: loader présent, module 3D chargé à la demande uniquement');
  for (const target of list) {
    const [sl, vw] = target.split('/');
    await p.evaluate(([s, v]) => Deck.go(s, v), [sl, vw]);
    await p.waitForFunction(([s, v]) => Deck.state().slide === s && Deck.state().view === v && !Deck.state().transition, [sl, vw], { timeout: 15000 });
    const entered = await p.evaluate(() => Cinematic.enter());
    await p.waitForFunction(() => { const s = Cinematic.stats(); return s && s.active && s.tx > 0 && s.frames > 0; }, null, { timeout: 25000 }).catch(() => {});
    const s1 = await p.evaluate(() => ({ ...Cinematic.stats(), failed: Cinematic.failed }));
    ok(entered && s1.active && !s1.failed && s1.tx > 0 && s1.frames > 0, 'cinematic (' + target + '): entrée 3D OK (tx=' + (s1.tx && s1.tx.toFixed ? s1.tx.toFixed(2) : s1.tx) + ', frames=' + s1.frames + ', quality=' + s1.quality + ')');
    // Witness transition inside 3D
    const before = await p.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
    await p.click('#next', { force: true });
    await p.waitForTimeout(1500);
    const sMid = await p.evaluate(() => ({ at: Deck.state().slide + '/' + Deck.state().view, active: Cinematic.stats().active, failed: Cinematic.failed }));
    ok(sMid.active && !sMid.failed && sMid.at !== before, 'cinematic (' + target + '): transition témoin en 3D (' + before + ' → ' + sMid.at + ')');
    await p.evaluate(() => Cinematic.exit());
    await p.waitForFunction(() => { const s = Cinematic.stats(); return s && !s.active && s.tx === 0; }, null, { timeout: 20000 }).catch(() => {});
    const s2 = await p.evaluate(() => ({ active: Cinematic.stats().active, tx: Cinematic.stats().tx, failed: Cinematic.failed }));
    ok(!s2.active && s2.tx === 0 && !s2.failed, 'cinematic (' + target + '): sortie 3D propre');
  }
  await ctx.close();
}

// Fast viewer sample for meta/CI changes (presenter manual/play/pause, keyboard, basic speaker -> screen sync).
async function runViewerSample(url, errs, ext) {
  if (!/^https?:/.test(url)) return;
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
  hookPage(p, errs, ext);
  await p.goto(url);
  await p.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  if (await p.evaluate(() => !!window.Presenter)) {
    const m0 = await p.evaluate(() => Presenter.state().mode);
    await p.click('#tplay');
    await p.waitForFunction(() => Presenter.state().mode === 'playing', null, { timeout: 6000 }).catch(() => {});
    const m1 = await p.evaluate(() => Presenter.state().mode);
    await p.keyboard.press('Space');
    await p.waitForFunction(() => Presenter.state().mode === 'paused', null, { timeout: 6000 }).catch(() => {});
    const m2 = await p.evaluate(() => Presenter.state().mode);
    ok(m0 !== 'playing' && m1 === 'playing' && m2 === 'paused', 'viewer-sample: présentateur manuel → lecture → pause (' + [m0, m1, m2].join(' → ') + ')');
    const a0 = await p.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
    await p.keyboard.press('ArrowRight');
    await p.waitForFunction((a) => !Deck.state().transition && (Deck.state().slide + '/' + Deck.state().view) !== a, a0, { timeout: 10000 });
    const a1 = await p.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
    await p.keyboard.press('ArrowLeft');
    await p.waitForFunction((a) => !Deck.state().transition && (Deck.state().slide + '/' + Deck.state().view) === a, a0, { timeout: 10000 });
    ok(a1 !== a0, 'viewer-sample: navigation clavier →/← (' + a0 + ' → ' + a1 + ' → ' + a0 + ')');
    // Quick speaker -> screen sync check
    const pScr = await ctx.newPage(), pSpk = await ctx.newPage();
    hookPage(pScr, errs, ext, [SYNC_REM]); hookPage(pSpk, errs, ext, [SYNC_REM]); // the role= pages talk to the (routed) sync service by design
    await pScr.goto(url + '?role=screen&sound=0');
    await pSpk.goto(url + '?role=speaker');
    await pScr.waitForFunction(() => window.DeckSync && !Deck.state().transition, null, { timeout: 20000 });
    await pSpk.waitForFunction(() => window.DeckSync && !Deck.state().transition, null, { timeout: 20000 });
    const c0 = await pSpk.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
    await pSpk.click('#sync-next');
    await pScr.waitForFunction((c) => Deck.state().slide + '/' + Deck.state().view !== c, c0, { timeout: 10000 });
    const c1 = await pScr.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
    ok(c1 !== c0, 'viewer-sample: synchro speaker → screen (' + c0 + ' → ' + c1 + ')');
    await pScr.close(); await pSpk.close();
  }
  await ctx.close();
}

// Deck organiser & header language/Tab checks (used by deck/** changes and full mode).
async function runOrganiser(url, errs, ext, saveShot = false) {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage();
  hookPage(p, errs, ext);
  await p.goto(url);
  await p.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 });
  const hd = () => p.evaluate(() => Deck.header());
  const order = await p.evaluate(() => Deck.items().filter((x) => x.on).map((x) => x.s + '/' + x.v));
  const fr0 = (await hd()).sections.map((x) => x.label).join('|');
  await p.click('#lang'); await p.waitForTimeout(500);
  const en = (await hd()).sections.map((x) => x.label).join('|'), l2 = await p.evaluate(() => document.documentElement.lang);
  ok(en !== fr0 && l2 === 'en', 'organiser: bascule de langue renomme l\'en-tête (' + l2 + ')');
  await p.click('#lang'); await p.waitForTimeout(300);
  await p.locator('#nav .sec.open .sec-b').focus(); await p.keyboard.press('Tab');
  ok(await p.evaluate(() => document.activeElement.classList.contains('hi')), 'organiser: entrées d\'en-tête accessibles au clavier (Tab)');
  await p.evaluate(() => document.activeElement.blur());
  await p.click('#org', { force: true }); await p.waitForSelector('.run'); await p.waitForTimeout(300);
  if (saveShot && url === base && !live) await p.screenshot({ path: path.join(root, '..', 'deck', 'organiser.png') });
  await p.locator('.run .h button[title="Monter le slide"]').last().click();
  const first = await p.evaluate(() => [...new Set(Deck.items().map((x) => x.s))].join('>'));
  ok(first !== [...new Set(order.map((x) => x.split('/')[0]))].join('>'), 'organiser: slide déplacé (' + first + ')');
  await p.locator('#panel .it').nth(2).dragTo(p.locator('#panel .it').nth(0), { targetPosition: { x: 60, y: 3 } });
  const enc = await p.evaluate(() => Deck.encode());
  await p.locator('#panel .it input').nth(1).uncheck(); await p.waitForTimeout(300);
  const enc2 = await p.evaluate(() => Deck.encode()); ok(enc2 !== enc, 'organiser: chapitre désactivé');
  const secs = () => p.evaluate(() => Deck.header().sections.map((x) => x.slide).join('>'));
  const n0 = (await secs()).split('>').length;
  await p.locator('.run .h button', { hasText: 'Masquer' }).last().click(); await p.waitForTimeout(300);
  ok((await secs()).split('>').length === n0 - 1, 'organiser: slide masqué quitte l\'en-tête');
  await p.locator('.run .h button', { hasText: 'Afficher' }).last().click(); await p.waitForTimeout(300);
  ok((await secs()).split('>').length === n0, 'organiser: slide réaffiché revient dans l\'en-tête');
  const enc3 = await p.evaluate(() => Deck.encode());
  await p.reload(); await p.waitForTimeout(2000);
  ok((await p.evaluate(() => Deck.encode())) === enc3, 'organiser: ordre conservé après rechargement');
  const ctx2 = await b.newContext(), p2 = await ctx2.newPage();
  await p2.goto(url + '#auto=0&deck=' + encodeURIComponent(enc3)); await p2.waitForTimeout(2000);
  ok((await p2.evaluate(() => Deck.encode())) === enc3, 'organiser: ordre transmis par lien');
  await ctx2.close();
  await ctx.close();
}

// Live polls (/sondage, /sondage/salle) & online comments (review/review.js when built with REVIEW_REMOTE).
async function runPollsReview(url, errs, ext) {
  if (!/^https?:/.test(url)) return;
  const pollUrl = new URL('sondage/', url).toString();
  const roomUrl = new URL('sondage/salle/', url).toString();
  if (fs.existsSync(path.join(root, 'sondage/index.html'))) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    hookPage(p, errs, ext, [POLL_REM]);
    const resp = await p.goto(pollUrl, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.poll-shell', { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(500);
    const info = await p.evaluate(() => ({
      theme: document.documentElement.getAttribute('data-st-theme') || '',
      hasShell: !!document.querySelector('.poll-shell'),
      textLen: (document.body.textContent || '').trim().length,
      controls: document.querySelectorAll('button, input, [role="radio"], [role="button"]').length
    }));
    ok(resp && resp.status() === 200 && info.hasShell && info.textLen > 40 && info.controls > 0,
      'polls (/sondage/): page participant chargée (theme=' + info.theme + ', controls=' + info.controls + ')');
    await ctx.close();
  } else {
    console.log('     polls: site/sondage/index.html absent — ignoré');
  }
  if (fs.existsSync(path.join(root, 'sondage/salle/index.html'))) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }), p = await ctx.newPage();
    hookPage(p, errs, ext, [POLL_REM]);
    const resp = await p.goto(roomUrl, { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.poll-shell', { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(500);
    const info = await p.evaluate(() => ({
      hasShell: !!document.querySelector('.poll-shell'),
      textLen: (document.body.textContent || '').trim().length
    }));
    ok(resp && resp.status() === 200 && info.hasShell && info.textLen > 20, 'polls (/sondage/salle/): vue salle chargée');
    await ctx.close();
  }
  if (fs.existsSync(path.join(root, 'review/review.js'))) {
    const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage();
    hookPage(p, errs, ext);
    await p.goto(url);
    await p.waitForFunction(() => window.Deck && window.DECK_REVIEW && document.getElementById('rv-root'), null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(400);
    const rv = await p.evaluate(() => {
      const rootEl = document.getElementById('rv-root');
      return { cfg: !!window.DECK_REVIEW, mounted: !!rootEl, children: rootEl ? rootEl.childElementCount : 0 };
    });
    ok(rv.cfg && rv.mounted && rv.children > 0, 'review: module commentaires monté (#rv-root, ' + rv.children + ' élément(s))');
    await ctx.close();
  } else {
    console.log('     review: module commentaires absent de site/ (build sans REVIEW_REMOTE) — ignoré');
  }
}

// CHECK_HTTP_ONLY=1 (CI): the site is served over https, the file:// pass stays a local check.
for (const url of live || process.env.CHECK_HTTP_ONLY === '1' ? [base] : [base, 'file://' + path.join(root, 'index.html')]) {
  if (plan.mode === 'only') {
    const e = [];
    if (plan.only === 'pause') await pause(url, e);
    if (plan.only === 'sync') await sync(url, e);
    if (plan.only === 'scenarios') await scenarios(url, e); // CHECK_ONLY=scenarios: ?scenario= alone
    ok(!e.length, 'no console error ' + e.join(' | '));
    continue;
  }
  if (plan.mode === 'conditional') {
    const errs = [], ext = [];
    await runSocle(url, errs, ext);
    if (plan.slides.length) await runSlides(url, plan.slides, errs, ext);
    if (plan.cinematic.length) await runCinematic(url, plan.cinematic, errs, ext);
    if (plan.viewer) {
      await pause(url, errs);
      await play(url, errs);
      await sync(url, errs);
      await scenarios(url, errs);
      if (plan.deckChanged) await runOrganiser(url, errs, ext, false);
    } else if (plan.viewerSample) {
      await runViewerSample(url, errs, ext);
    }
    if (plan.pollsReview) await runPollsReview(url, errs, ext);
    ok(errs.length === 0, 'no console error ' + errs.join(' | '));
    ok(ext.length === 0, 'no external request ' + ext.join(' '));
    continue;
  }
  // ---- full mode (all 55 chapters + full header + organiser + pause/play/sync/scenarios + cinematic + polls/review) ----
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage(); const errs = [], ext = [];
  hookPage(p, errs, ext);
  await p.goto(url); await p.waitForTimeout(3000); const st = () => p.evaluate(() => Deck.state()); console.log('--', url.slice(0, 5), JSON.stringify(await st()));
  if (await p.evaluate(() => !!window.Presenter)) ok(await p.evaluate(() => Presenter.state().mode !== 'playing'), 'walk starts in manual mode by default');
  const order = await p.evaluate(() => Deck.items().filter((x) => x.on).map((x) => x.s + '/' + x.v)); const seen = [];
  // The state is sampled every 100 ms, so a chapter shown between two clicks on a slow machine still counts as seen.
  const look = async () => { const s = await st(); const k = s.slide + '/' + s.view; if (seen.at(-1) !== k) seen.push(k); return s; };
  for (let i = 0; i < order.length + 12; i++) { let s = await look();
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
    if (secOrder.includes('bio')) { ok(h.tools >= 2, 'bio controls are in the deck header (' + h.tools + ')'); const b = p.locator('#tools button').nth(1); /* papers */ if (await b.count()) { await b.click(); for (const end = Date.now() + 5000; Date.now() < end && (await b.getAttribute('aria-pressed')) !== 'true';) await p.waitForTimeout(100); ok((await b.getAttribute('aria-pressed')) === 'true', 'a bio control answers from the deck header'); await b.click(); } }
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
  const ctx2 = await b.newContext(), p2 = await ctx2.newPage(); await p2.goto(url + '#auto=0&deck=' + encodeURIComponent(enc3)); await p2.waitForTimeout(2500); ok((await p2.evaluate(() => Deck.encode())) === enc3, 'order carried by a link'); await ctx2.close();
  await pause(url, errs);
  await play(url, errs);
  await sync(url, errs);
  await scenarios(url, errs);
  await runCinematic(url, ['usine/y26'], errs, ext);
  await runPollsReview(url, errs, ext);
  ok(errs.length === 0, 'no console error ' + errs.join(' | ')); ok(ext.length === 0, 'no external request ' + ext.join(' ')); await ctx.close();
}
await b.close(); srv.close();
console.log('=== check-deck terminé en ' + ((Date.now() - tStart) / 1000).toFixed(1) + 's (' + bad + ' échec' + (bad > 1 ? 's' : '') + ') ===');
process.exit(bad ? 1 : 0);
