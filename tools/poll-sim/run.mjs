#!/usr/bin/env node
// Audience simulation for the live poll of the /dev/mtl 2026 keynote.
//
//   POLL_ADMIN_TOKEN=… node tools/poll-sim/run.mjs --target https://feedbacks.sent-tech.ca --real 3 --inject 147 --talk-min 30 [--speed 10]
//   node tools/poll-sim/run.mjs --dry --real 3 --inject 147 --talk-min 30 --speed 30        (local stack, no production call)
//
// Two lanes, both CONCURRENT — participants arrive along one arrival curve and their sessions overlap:
//   real browsers  --real <n>    (default 3, up to 150)  one headful Chrome per participant on an invisible X display (Xvfb),
//                                at most --real-concurrency (default 24) Chrome processes at once, the others queue;
//                                fictitious address devmtl-sim-<n>-<rand>@yopmail.com, sign-in at the identity provider, questionnaire, confirmation.
//   injector       --inject <n>  (default 147)           POST /api/polls/admin/inject, one synthetic participant per call (arrive, then submit);
//                                answers drawn by the backend's calibrated generator (default) or by this tool (--answers tool).
// Arrival curve over the talk (--talk-min, default 30): burst while the QR is shown (0 → --qr-end-min, default 10),
// second burst at chapter usine/seg (--seg-start-min 11 → --seg-end-min 13), then a thinning tail. --speed N compresses time N×.
//
// Safety: the run REFUSES to start unless GET /api/polls/admin/mode answers « rehearsal » (a « live » poll is never touched;
// a 404 means the admin routes are not deployed). The mode is checked again every 30 s. The admin token comes from the
// environment variable POLL_ADMIN_TOKEN and is never printed; e-mail codes and links are never logged.
//
// Other options: --poll-url <page of the QR> (default https://dev-mtl-keynote-2026.sent-tech.ca/sondage/), --seed <n>,
//   --show (visible windows instead of Xvfb), --headless (Chrome --headless=new), --chrome <binary>, --playwright <dir>,
//   --shots <dir> (screenshots: confirmation, or the screen where a participant stopped),
//   --mail-poll-sec 6, --mail-timeout-sec 150, --share-qr 0.6, --share-seg 0.25, --report <file.json>.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { buildArrivals, makeProfile, rng } from './lib/model.mjs';
import { createInjector } from './lib/injector.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), repoRoot = path.resolve(here, '../..');
const argv = process.argv.slice(2);
const flag = (n) => argv.includes('--' + n);
const opt = (n, d) => { const k = argv.indexOf('--' + n); return k >= 0 && argv[k + 1] !== undefined && !argv[k + 1].startsWith('--') ? argv[k + 1] : d; };
const num = (n, d) => { const v = Number(opt(n, d)); if (!Number.isFinite(v) || v < 0) die('--' + n + ' must be a number ≥ 0'); return v; };
function die(msg, code = 1) { console.error('poll-sim: ' + msg); process.exit(code); }
if (flag('help') || flag('h')) { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 23).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(0); }

const dry = flag('dry');
const cfg = {
  real: Math.floor(num('real', 3)), inject: Math.floor(num('inject', 147)), talkMin: num('talk-min', 30), speed: Math.max(0.1, num('speed', 1)),
  qrEndMin: num('qr-end-min', 10), segStartMin: num('seg-start-min', 11), segEndMin: num('seg-end-min', 13), shareQr: num('share-qr', 0.6), shareSeg: num('share-seg', 0.25),
  seed: Math.floor(num('seed', Date.now() % 1e9)), concurrency: Math.max(1, Math.floor(num('real-concurrency', 24))),
  show: flag('show'), headless: flag('headless'), mailPollSec: Math.max(5, num('mail-poll-sec', 6)), mailTimeoutSec: num('mail-timeout-sec', 150),
};
if (cfg.real > 150) die('--real is capped at 150');
if (cfg.real + cfg.inject === 0) die('nothing to do: --real 0 and --inject 0');
if (cfg.segEndMin <= cfg.segStartMin) die('--seg-end-min must be after --seg-start-min');

let token = (process.env.POLL_ADMIN_TOKEN || '').trim();
// Fallback: the POLL_ADMIN_TOKEN line of the repository .env (git-ignored); never printed.
if (!token) { try { const line = fs.readFileSync(path.join(repoRoot, '.env'), 'utf8').split('\n').find((l) => /^POLL_ADMIN_TOKEN=/.test(l)); if (line) token = line.slice('POLL_ADMIN_TOKEN='.length).trim().replace(/^(['"])(.*)\1$/, '$2'); } catch { /* no .env */ } }
const redact = (m) => { let s = String(m); if (token) s = s.split(token).join('[token]'); return s.replace(/(https?:\/\/[^\s?#"']+)[?#][^\s"']*/g, '$1?[redacted]'); };
const started = performance.now();
const log = (m) => console.log('[' + String(Math.round((performance.now() - started) / 100) / 10).padStart(6) + 's] ' + redact(m));

let dryStack = null, xvfb = null;
const cleanup = async () => { if (xvfb) { xvfb.kill(); xvfb = null; } if (dryStack) { await dryStack.close().catch(() => {}); dryStack = null; } };
const abort = async (msg, code) => { console.error('poll-sim: ' + redact(msg)); await cleanup(); process.exit(code); };
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => abort('interrupted', 130));

let target = String(opt('target', 'https://feedbacks.sent-tech.ca')).replace(/\/+$/, '');
let pollUrl = String(opt('poll-url', 'https://dev-mtl-keynote-2026.sent-tech.ca/sondage/'));
if (dry) {
  const { startDryStack } = await import('./dry-server.mjs');
  dryStack = await startDryStack({ repoRoot }).catch((e) => die('dry stack: ' + e.message));
  target = dryStack.target; pollUrl = dryStack.pollUrl; token = dryStack.adminToken;
  log('dry stack up — page ' + pollUrl + ', api ' + target + ' (local, temporary database)');
}
if (!token && cfg.inject > 0) await abort('POLL_ADMIN_TOKEN is not set (needed by the injector lane and the mode check)', 1);

// ---------- guard: only a rehearsal backend ----------
const api = async (p, init = {}) => {
  const r = await fetch(target + p, { ...init, headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), 'x-review': '1', ...(init.headers || {}) }, signal: AbortSignal.timeout(15000) });
  return { status: r.status, json: await r.json().catch(() => ({})) };
};
// Without an admin token and with --inject 0 (real browsers only), the mode is read from the PUBLIC slide endpoint.
const publicMode = !token && cfg.inject === 0;
async function readMode() {
  if (publicMode) {
    const r = await api('/api/polls/analysis/slide').catch((e) => ({ status: 0, json: { error: e.message } }));
    return { status: r.status, mode: String(r.json.mode ?? '').toLowerCase() };
  }
  const r = await api('/api/polls/admin/mode').catch((e) => ({ status: 0, json: { error: e.message } }));
  const mode = String(r.json.mode ?? r.json.data?.mode ?? '').toLowerCase();
  return { status: r.status, mode };
}
const m = await readMode();
if (publicMode && m.status !== 200) await abort('GET /api/polls/analysis/slide → HTTP ' + m.status + ' — the mode cannot be read, nothing was sent', 3);
if (publicMode) log('no admin token: mode read from the public /api/polls/analysis/slide');
if (m.status === 404) await abort('GET /api/polls/admin/mode → 404: the admin routes (mode / inject) are not deployed on ' + target + ' — nothing was sent', 3);
if (m.status === 401 || m.status === 403) await abort('GET /api/polls/admin/mode → ' + m.status + ': the admin token is missing or refused', 3);
if (m.status !== 200) await abort('GET /api/polls/admin/mode → HTTP ' + m.status + ' — nothing was sent', 3);
if (m.mode === 'live') await abort('the backend is in LIVE mode — refusing to run (this protects the real session)', 2);
if (m.mode !== 'rehearsal') await abort('the backend mode is « ' + (m.mode || 'unknown') + ' », expected « rehearsal » — refusing to run', 2);
log('backend mode: rehearsal' + (dryStack?.mocked.mode ? ' (answered by the dry mock — the bundle has no mode route yet)' : ''));

const config = (await api('/api/polls/config')).json;
if (!Array.isArray(config.questions)) await abort('GET /api/polls/config did not return a questionnaire', 1);
if (config.status && config.status !== 'open') await abort('the poll is « ' + config.status + ' », not open — nothing was sent', 1);
const funnel = async () => (await api('/api/polls/results')).json.funnel || {};
const before = await funnel();

// ---------- the plan: one arrival curve, two lanes ----------
const r = rng(cfg.seed), total = cfg.real + cfg.inject;
const arrivals = buildArrivals(total, cfg, r);
const realIdx = new Set(Array.from({ length: cfg.real }, (_, i) => Math.min(total - 1, Math.floor((i + 0.5) * (total / Math.max(1, cfg.real))))));
const stamp = Math.random().toString(36).slice(2, 8);
const realPlan = [], injectPlan = [];
arrivals.forEach((a, i) => {
  if (realIdx.has(i) && realPlan.length < cfg.real) { const n = realPlan.length + 1, pr = rng(cfg.seed + 1000 + n), alias = 'devmtl-sim-' + n + '-' + stamp + Math.floor(pr() * 1e4).toString(36); realPlan.push({ ...a, n, alias, email: alias + '@yopmail.com', r: pr, profile: makeProfile(pr, config) }); }
  else injectPlan.push(a);
});
const perMin = (from, to) => arrivals.filter((a) => a.atMin >= from && a.atMin < to).length;
log('plan: ' + total + ' participants over a ' + cfg.talkMin + '-min talk (×' + cfg.speed + ' → ' + Math.round((cfg.talkMin * 60) / cfg.speed) + ' s) — ' + cfg.real + ' real browser(s), ' + injectPlan.length + ' injected; seed ' + cfg.seed);
log('arrivals: ' + perMin(0, cfg.qrEndMin) + ' while the QR is shown (0–' + cfg.qrEndMin + ' min), ' + perMin(cfg.segStartMin, cfg.segEndMin + 1) + ' at usine/seg (' + cfg.segStartMin + '–' + (cfg.segEndMin + 1) + ' min), ' + arrivals.filter((a) => a.burst === 'tail').length + ' in the tail; busiest minute: ' + Math.max(...Array.from({ length: Math.ceil(cfg.talkMin) }, (_, k) => perMin(k, k + 1))) + ' arrivals');

// ---------- real-browser lane setup ----------
let browserLane = null, displayNote = '';
if (cfg.real > 0) {
  const pwDir = opt('playwright', process.env.PLAYWRIGHT_CORE || 'playwright-core');
  let chromium; try { ({ chromium } = createRequire(import.meta.url)(pwDir)); } catch { await abort('playwright-core not found at ' + pwDir + ' (use --playwright <dir>)', 1); }
  const which = (b) => { const w = spawnSync('which', [b], { encoding: 'utf8' }); return w.status === 0 ? w.stdout.trim() : ''; };
  const chrome = opt('chrome', process.env.CHROME || which('google-chrome') || which('google-chrome-stable') || which('chromium') || which('chromium-browser'));
  if (!chrome) await abort('no Chrome/Chromium binary found (use --chrome <binary>)', 1);
  let display = '', headless = cfg.headless;
  if (!headless && !cfg.show) {
    if (which('Xvfb')) {
      xvfb = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1600x1200x24', '-nolisten', 'tcp'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe'] });
      const n = await new Promise((res) => { let b = ''; xvfb.stdio[3].on('data', (d) => { b += d; if (b.includes('\n')) res(b.trim()); }); xvfb.on('exit', () => res('')); setTimeout(() => res(''), 8000); });
      if (n) { display = ':' + n; displayNote = 'headful Chrome on an invisible X display (Xvfb ' + display + ')'; }
      else { xvfb = null; headless = true; displayNote = 'Xvfb did not start — Chrome --headless=new instead'; }
    } else { headless = true; displayNote = 'Xvfb is not installed — Chrome --headless=new instead (no system package was installed)'; }
  } else displayNote = headless ? 'Chrome --headless=new (asked with --headless)' : 'headful Chrome on the visible display (--show)';
  // Snap-packaged Chromium only writes under non-hidden folders of $HOME: the profiles live next to this tool.
  const profilesDir = path.join(here, 'run', 'profiles', stamp);
  log('real browsers: ' + displayNote + ' — ' + path.basename(chrome) + ', at most ' + Math.min(cfg.concurrency, cfg.real) + ' at once');
  const { runBrowserLane } = await import('./lib/browser.mjs');
  browserLane = () => runBrowserLane(chromium, realPlan, { chrome, display, headless, show: cfg.show, profilesDir, pollUrl, target, config, speed: cfg.speed, concurrency: cfg.concurrency, mailPollSec: cfg.mailPollSec, mailTimeoutSec: cfg.mailTimeoutSec, participantTimeoutSec: Math.max(240, (900 / cfg.speed) + cfg.mailTimeoutSec * (cfg.show ? 2 : 1) + 120), shotsDir: opt('shots', ''), log })
    .finally(() => fs.rmSync(profilesDir, { recursive: true, force: true }));
}

// ---------- run both lanes together ----------
const answersMode = opt('answers', 'server') === 'tool' ? 'tool' : 'server';
const injector = createInjector({ target, token, config, speed: cfg.speed, log, seed: cfg.seed >>> 0, runId: 'sim-' + stamp, bodyMode: answersMode, onLive: () => abort('the backend answered « live_mode » to an injection — stopping at once', 2) });
const watch = setInterval(async () => {
  const s = injector.summary(), again = await readMode();
  if (again.status === 200 && again.mode !== 'rehearsal') await abort('the backend left rehearsal mode (« ' + again.mode + ' ») during the run — stopping at once', 2);
  log('talk minute ' + (((performance.now() - runStart) * cfg.speed) / 60000).toFixed(1) + ' — injected ' + s.ok + '/' + s.planned + (s.failed ? ', ' + s.failed + ' failed' : '') + ', peak ' + s.peakHttpInFlight + ' request(s) in flight');
}, 30000);
const runStart = performance.now();
const [inj, real] = await Promise.all([
  injectPlan.length ? injector.run(injectPlan, rng(cfg.seed + 7)) : null,
  browserLane ? browserLane() : null,
]);
clearInterval(watch);
await new Promise((res) => setTimeout(res, 1200)); // let the service fold the last write into its aggregates
const after = await funnel();

// ---------- report ----------
const realOk = real ? real.results.filter((x) => x.ok).length : 0, expected = (inj ? inj.ok - inj.alreadySubmitted : 0) + realOk;
const delta = (after.submitted ?? 0) - (before.submitted ?? 0);
const report = {
  at: new Date().toISOString(), target, pollUrl, dry, mockedRoutes: dryStack ? dryStack.mocked : undefined, seed: cfg.seed,
  plan: { real: cfg.real, inject: injectPlan.length, talkMin: cfg.talkMin, speed: cfg.speed, qrEndMin: cfg.qrEndMin, segStartMin: cfg.segStartMin, segEndMin: cfg.segEndMin },
  wallSeconds: Math.round((performance.now() - runStart) / 100) / 10,
  injector: inj, realBrowsers: real ? { display: displayNote, ...real } : null,
  backend: { submittedBefore: before.submitted ?? null, submittedAfter: after.submitted ?? null, delta, expectedDelta: expected, consistent: delta === expected },
};
const reportPath = path.resolve(opt('report', path.join(here, 'run', 'report-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json')));
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, redact(JSON.stringify(report, null, 2)) + '\n');

console.log('\n=== poll-sim — ' + (dry ? 'DRY (local stack)' : target) + ' ===');
if (inj) {
  console.log('injector      answers ' + inj.answers + ', run id ' + inj.runId + (inj.arriveErrors ? ', ' + inj.arriveErrors + ' arrival call(s) refused' : ''));
  console.log('              ' + inj.ok + '/' + inj.planned + ' accepted, ' + inj.failed + ' failed, ' + inj.retries + ' retr' + (inj.retries === 1 ? 'y' : 'ies') + ' — latency p50 ' + inj.latencyMs.p50 + ' ms, p95 ' + inj.latencyMs.p95 + ' ms, max ' + inj.latencyMs.max + ' ms');
  console.log('              page-load reads: p50 ' + inj.readLatencyMs.p50 + ' ms, p95 ' + inj.readLatencyMs.p95 + ' ms, ' + inj.readLatencyMs.errors + ' error(s)');
  console.log('              peak concurrency: ' + inj.peakOverlappingSessions + ' overlapping sessions, ' + inj.peakHttpInFlight + ' HTTP request(s) in flight (talk minute ' + inj.peakHttpInFlightAtTalkMin + ')');
  if (inj.failed) console.log('              errors: ' + redact(JSON.stringify(inj.errors)) + ' — first: ' + redact(inj.firstError));
}
if (real) {
  console.log('real browsers ' + realOk + '/' + cfg.real + ' confirmed — ' + displayNote + '; peak ' + real.peakConcurrentBrowsers + ' Chrome at once, longest queue wait ' + real.maxQueueWaitMs + ' ms' + (real.mailboxBlocked ? ' — MAILBOX BLOCKED' : ''));
  for (const x of real.results) console.log('              #' + x.n + ' ' + (x.ok ? 'ok  ' : x.skipped ? 'skip' : 'FAIL') + ' ' + x.email + (x.timingsMs ? ' — ' + (x.answered ?? 0) + ' q' + (x.partial ? ' (partial)' : '') + ', sign-in ' + (x.timingsMs.authMs ?? '–') + ' ms, inbox ' + (x.timingsMs.mailWaitMs ?? '–') + ' ms, total ' + x.timingsMs.total + ' ms' : '') + (x.ok ? '' : ' — ' + redact(x.error || '')));
}
console.log('backend       submitted ' + report.backend.submittedBefore + ' → ' + report.backend.submittedAfter + ' (+' + delta + ', expected +' + expected + ')' + (delta === expected ? '' : '  ← MISMATCH'));
console.log('report        ' + reportPath);
await cleanup();
const failed = (inj ? inj.failed : 0) + (real ? cfg.real - realOk : 0) + (delta === expected ? 0 : 1);
process.exit(failed ? 4 : 0);
