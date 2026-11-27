// HTTP tests of the poll operations added for the keynote runs (review/remote, /api/polls/*):
//   - mode rehearsal | live persisted in polls_meta, switch to live = backup + purge once, live guard (force)
//   - JSON backup before every reset/purge (DATA_DIR/backups), listing and download
//   - server-side simulation over a duration (fake clock), synthetic rows flagged, no e-mail, purge of synthetic rows only
//   - external injector route (one participant per call, admin token), generated or supplied answers
//   - pre-rendered slide GET /api/polls/analysis/slide (public, no PII, rules "sans LLM" or LLM wording re-rendered)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildAggregateCatalog } from '../../../polls/server/src/analysis.ts';
import type { PollResults } from '../../../polls/server/src/analytics.ts';
import type { LlmAdapter } from '../../../polls/server/src/llm-adapter.ts';
import { createBackupSink } from '../../../polls/server/src/ops.ts';
import { createApp } from '../src/app.ts';
import { openDb } from '../src/db.ts';
import type { Db } from '../src/db.ts';
import { createOidc } from '../src/oidc.ts';

const PUB = 'https://feedbacks.test';
const SITE = 'https://deck.test';
const TOKEN = 'test-admin-token-0123456789';

const FULL_CORE_V2 = {
  type: 'pme',
  ai_impact_year: 'imp_pos',
  code_tools: { enterprise: ['claude', 'ide'] },
  memory: { enterprise: 'files' },
  hidden_decision: { enterprise: 'hd_sometimes' },
  autonomy: { enterprise: 'c2' },
  career_role_change: 'rc_scope',
  role_shift: { enterprise: 'rs_spec' },
};

function rawFor(results: PollResults) {
  const catalog = buildAggregateCatalog(results);
  const ids = Object.keys(catalog.metrics).filter((k) => k.endsWith(':room')).slice(0, 3);
  return JSON.stringify({
    fr: {
      title: 'Ce que dit la salle',
      findings: ids.map((id) => ({ sector: 'room', text: `Dans la salle, {{${id}}} choisissent cette option.` })),
      tensions: [{ text: 'Les usages avancent plus vite que les règles.' }],
      lifecycleTakeaway: 'Rendez chaque décision explicite avant de déléguer.',
    },
    en: {
      title: 'What the room says',
      findings: ids.map((id) => ({ sector: 'room', text: `Across the room, {{${id}}} pick this option.` })),
      tensions: [{ text: 'Usage moves faster than the rules.' }],
      lifecycleTakeaway: 'Make each decision explicit before delegating.',
    },
  });
}

function setup(over: Record<string, unknown> = {}, shared?: { db: Db; dir: string }) {
  const dir = shared?.dir || fs.mkdtempSync(path.join(os.tmpdir(), 'poll-ops-'));
  const db = shared?.db || openDb(':memory:');
  let clock = 1_764_250_000_000;
  const oidc = createOidc({ issuer: 'https://idp.test', clientId: 'keynote-feedbacks', redirectUri: PUB + '/auth/oauth/callback' }, (async () =>
    new Response('no', { status: 500 })) as unknown as typeof fetch);
  const svc = createApp(
    {
      publicUrl: PUB,
      siteUrl: SITE + '/',
      siteOrigins: [SITE],
      tenantId: 'sent-tech',
      workspaceId: 'dev-mtl-keynote-2026',
      sessionTtlSec: 3600,
      adminEmails: ['admin@example.org'],
      writesPerMinute: 30,
      adminAnalysisToken: TOKEN,
      pollPingMs: 0,
      pollBroadcastDebounceMs: 0,
      pollSimulationTickMs: 0,
      pollBackupSink: createBackupSink({ dir: path.join(dir, 'backups'), now: () => clock }),
      now: () => clock,
      ...over,
    },
    { db, oidc }
  );
  const call = async (method: string, p: string, opt: { body?: unknown; token?: string | null; headers?: Record<string, string> } = {}) => {
    const headers: Record<string, string> = { origin: SITE, ...(opt.headers || {}) };
    if (method !== 'GET') headers['x-review'] = '1';
    if (opt.token !== null) headers.authorization = 'Bearer ' + (opt.token || TOKEN);
    if (opt.body !== undefined) headers['content-type'] = 'application/json';
    return svc.app.fetch(new Request(PUB + p, { method, headers, body: opt.body === undefined ? undefined : JSON.stringify(opt.body) }));
  };
  const json = async (method: string, p: string, opt: Parameters<typeof call>[2] = {}) => {
    const r = await call(method, p, opt);
    return { status: r.status, body: (await r.json()) as any };
  };
  return {
    ...svc,
    db,
    dir,
    call,
    json,
    advanceMs: (ms: number) => {
      clock += ms;
    },
    cleanup: () => {
      svc.close();
      if (!shared) fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

test('mode: default rehearsal, persisted, switch to live backs up and purges once, live guard needs force', async () => {
  const ctx = setup();
  try {
    assert.equal((await ctx.json('GET', '/api/polls/admin/mode', { token: null })).status, 401);
    assert.equal((await ctx.json('GET', '/api/polls/admin/mode', { token: 'wrong-token-wrong-token-xx' })).status, 403);
    let m = await ctx.json('GET', '/api/polls/admin/mode');
    assert.equal(m.status, 200);
    assert.equal(m.body.mode, 'rehearsal');
    assert.equal((await ctx.json('POST', '/api/polls/admin/mode', { body: { mode: 'demo' } })).status, 400);

    const sim = await ctx.json('POST', '/api/polls/admin/simulate', { body: { count: 20, durationSec: 0, seed: 5 } });
    assert.equal(sim.status, 202);
    assert.equal(sim.body.run.submitted, 20);
    assert.equal((await ctx.json('GET', '/api/polls/results', { token: null })).body.funnel.submitted, 20);

    const live = await ctx.json('POST', '/api/polls/admin/mode', { body: { mode: 'live' } });
    assert.equal(live.status, 200);
    assert.equal(live.body.changed, true);
    assert.equal(live.body.purged, true);
    assert.equal(live.body.mode, 'live');
    assert.ok(live.body.liveSince);
    assert.equal(live.body.backup.reason, 'mode-live');
    assert.equal(live.body.backup.counts.simulated, 20);
    assert.ok(fs.existsSync(path.join(ctx.dir, 'backups', live.body.backup.file)));
    assert.equal((await ctx.json('GET', '/api/polls/results', { token: null })).body.funnel.submitted, 0);

    // Same mode again: no second purge
    const again = await ctx.json('POST', '/api/polls/admin/mode', { body: { mode: 'live' } });
    assert.equal(again.body.changed, false);
    assert.equal(again.body.purged, false);

    // Live guard on every destructive or synthetic action
    for (const [p, body] of [
      ['/api/polls/admin/reset', {}],
      ['/api/polls/admin/purge', {}],
      ['/api/polls/admin/simulate', { count: 3, durationSec: 0 }],
      ['/api/polls/admin/inject', { index: 0 }],
    ] as const) {
      const r = await ctx.json('POST', p, { body });
      assert.equal(r.status, 409, p);
      assert.equal(r.body.code, 'live_mode');
    }
    assert.equal((await ctx.json('POST', '/api/polls/admin/mode', { body: { mode: 'rehearsal' } })).status, 409);

    // Persisted in the DB: a restarted service on the same DB is still live
    const restarted = setup({}, { db: ctx.db, dir: ctx.dir });
    assert.equal((await restarted.json('GET', '/api/polls/admin/mode')).body.mode, 'live');
    restarted.close();

    // force: true unlocks
    const forced = await ctx.json('POST', '/api/polls/admin/reset', { body: { force: true } });
    assert.equal(forced.status, 200);
    assert.equal(forced.body.backup.reason, 'reset');
    const back = await ctx.json('POST', '/api/polls/admin/mode', { body: { mode: 'rehearsal', force: true } });
    assert.equal(back.status, 200);
    assert.equal(back.body.mode, 'rehearsal');
    assert.equal(back.body.purged, false);
    m = await ctx.json('GET', '/api/polls/admin/mode');
    assert.equal(m.body.mode, 'rehearsal');
    assert.equal(m.body.liveSince, null);
  } finally {
    ctx.cleanup();
  }
});

test('backups: written before reset and purge, listed newest first, downloadable, no e-mail HMAC inside', async () => {
  const ctx = setup();
  try {
    await ctx.json('POST', '/api/polls/admin/simulate', { body: { count: 12, durationSec: 0, seed: 9 } });
    const purge = await ctx.json('POST', '/api/polls/admin/purge', { body: {} });
    assert.equal(purge.status, 200);
    assert.equal(purge.body.backup.reason, 'purge');
    assert.equal(purge.body.backup.counts.submissions, 12);
    ctx.advanceMs(1000);
    const reset = await ctx.json('POST', '/api/polls/admin/reset');
    assert.equal(reset.status, 200);
    assert.equal(reset.body.backup.reason, 'reset');
    assert.equal(reset.body.backup.counts.submissions, 12, 'purge keeps the anonymous answers, the reset backup still has them');
    const list = await ctx.json('GET', '/api/polls/admin/backups');
    assert.equal(list.body.count, 2);
    assert.deepEqual(list.body.items.map((b: any) => b.reason), ['reset', 'purge']);
    assert.equal((await ctx.json('GET', '/api/polls/admin/backups', { token: null })).status, 401);

    const dl = await ctx.call('GET', '/api/polls/admin/backups/' + reset.body.backup.id);
    assert.equal(dl.status, 200);
    const doc = JSON.parse(await dl.text());
    assert.equal(doc.schema, 'keynote-poll/backup@1');
    assert.equal(doc.submissions.length, 12);
    assert.ok(doc.submissions.every((s: any) => s.simulated === true));
    assert.doesNotMatch(JSON.stringify(doc), /sim:|email_hmac|emailHmac|company_name/);
    assert.equal((await ctx.call('GET', '/api/polls/admin/backups/nope')).status, 404);
    assert.equal((await ctx.call('GET', '/api/polls/admin/backups/' + reset.body.backup.id, { token: null })).status, 401);
  } finally {
    ctx.cleanup();
  }
});

test('simulation over a duration: 147 participants arrive then submit, flagged simulated, purge of synthetic rows only', async () => {
  const ctx = setup();
  try {
    const start = await ctx.json('POST', '/api/polls/admin/simulate', { body: {} });
    assert.equal(start.status, 202);
    assert.equal(start.body.run.count, 147);
    assert.equal(start.body.run.durationSec, 240);
    assert.equal(start.body.running, true);
    assert.equal((await ctx.json('POST', '/api/polls/admin/simulate', { body: { count: 0 } })).status, 400);
    assert.equal((await ctx.json('POST', '/api/polls/admin/simulate', { body: { durationSec: 99999 } })).status, 400);

    ctx.advanceMs(100_000);
    ctx.polls.tickSimulation();
    const mid = await ctx.json('GET', '/api/polls/admin/simulate');
    assert.ok(mid.body.run.arrived > 60, 'early burst of arrivals');
    assert.ok(mid.body.run.submitted > 0 && mid.body.run.submitted < 147);
    const midResults = (await ctx.json('GET', '/api/polls/results', { token: null })).body;
    assert.equal(midResults.funnel.submitted, mid.body.run.submitted);
    assert.ok(midResults.funnel.enrolled >= mid.body.run.arrived);

    ctx.advanceMs(140_000);
    ctx.polls.tickSimulation();
    const done = await ctx.json('GET', '/api/polls/admin/simulate');
    assert.equal(done.body.running, false);
    assert.equal(done.body.run.submitted, 147);
    assert.ok(done.body.run.finishedAt);
    assert.equal(done.body.simulated, 147);

    const results = (await ctx.json('GET', '/api/polls/results', { token: null })).body;
    assert.equal(results.funnel.submitted, 147);
    assert.ok(results.funnel.openFeedbackCount >= 15);
    assert.ok(results.funnel.byScope.both > 0 && results.funnel.byScope.personal > 0);
    assert.ok(results.funnel.byDepth.deep > 0);
    assert.doesNotMatch(JSON.stringify(results), /sim:/);
    const flagged = ctx.db.prepare('SELECT COUNT(*) AS c FROM polls_submissions WHERE simulated = 1').get() as { c: number };
    assert.equal(flagged.c, 147);
    const openFlagged = ctx.db.prepare('SELECT COUNT(*) AS c FROM polls_open_feedback WHERE simulated = 0').get() as { c: number };
    assert.equal(openFlagged.c, 0);
    const keys = ctx.db.prepare("SELECT COUNT(*) AS c FROM polls_submission_keys WHERE email_hmac NOT LIKE 'sim:%'").get() as { c: number };
    assert.equal(keys.c, 0, 'no e-mail HMAC for synthetic participants');

    // Stop of a running run
    await ctx.json('POST', '/api/polls/admin/simulate', { body: { count: 10, durationSec: 60, seed: 77 } });
    const stop = await ctx.json('POST', '/api/polls/admin/simulate/stop');
    assert.equal(stop.body.stopped, true);
    assert.equal(stop.body.running, false);

    const onlySim = await ctx.json('POST', '/api/polls/admin/reset', { body: { simulatedOnly: true } });
    assert.equal(onlySim.status, 200);
    assert.equal(onlySim.body.backup.reason, 'reset-simulated');
    assert.ok(onlySim.body.simulatedRemoved.submissions >= 147);
    assert.equal((await ctx.json('GET', '/api/polls/results', { token: null })).body.funnel.submitted, 0);
    assert.equal((await ctx.json('GET', '/api/polls/results', { token: null })).body.funnel.enrolled, 0);
  } finally {
    ctx.cleanup();
  }
});

test('injector route: one participant per call, idempotent per index, arrive step, supplied answers validated', async () => {
  const ctx = setup();
  try {
    assert.equal((await ctx.json('POST', '/api/polls/admin/inject', { body: { index: 0 }, token: null })).status, 401);
    for (let i = 0; i < 10; i++) {
      const r = await ctx.json('POST', '/api/polls/admin/inject', { body: { index: i, seed: 42, runId: 'load-a' } });
      assert.equal(r.status, 200);
      assert.equal(r.body.alreadySubmitted, false);
    }
    const dup = await ctx.json('POST', '/api/polls/admin/inject', { body: { index: 3, seed: 42, runId: 'load-a' } });
    assert.equal(dup.body.alreadySubmitted, true);
    const arrive = await ctx.json('POST', '/api/polls/admin/inject', { body: { index: 10, seed: 42, runId: 'load-a', step: 'arrive' } });
    assert.equal(arrive.status, 200);
    let res = (await ctx.json('GET', '/api/polls/results', { token: null })).body;
    assert.equal(res.funnel.submitted, 10);
    assert.equal(res.funnel.enrolled, 11);

    const own = await ctx.json('POST', '/api/polls/admin/inject', {
      body: { index: 500, runId: 'load-b', answers: FULL_CORE_V2, openFeedback: 'Contact me at someone@example.org' },
    });
    assert.equal(own.status, 200);
    const bad = await ctx.json('POST', '/api/polls/admin/inject', { body: { index: 501, answers: { type: 'nope' } } });
    assert.equal(bad.status, 400);
    assert.equal((await ctx.json('POST', '/api/polls/admin/inject', { body: { index: -1 } })).status, 400);
    assert.equal((await ctx.json('POST', '/api/polls/admin/inject', { body: { index: 1, step: 'vote' } })).status, 400);
    assert.equal((await ctx.json('POST', '/api/polls/admin/inject', { body: { index: 1, runId: 'Bad Id' } })).status, 400);
    res = (await ctx.json('GET', '/api/polls/results', { token: null })).body;
    assert.equal(res.funnel.submitted, 11);
    const open = ctx.db.prepare('SELECT text_clean FROM polls_open_feedback').all() as { text_clean: string }[];
    assert.ok(open.some((o) => o.text_clean.includes('[email]')), 'open answer scrubbed');

    // Closed poll refuses injections
    const admin = ctx.polls.store;
    admin.setStatus('closed', Date.now());
    assert.equal((await ctx.json('POST', '/api/polls/admin/inject', { body: { index: 20 } })).status, 409);
  } finally {
    ctx.cleanup();
  }
});

test('slide: public instant JSON, rules "sans LLM" without adapter, ETag 304, no PII', async () => {
  const ctx = setup();
  try {
    let r = await ctx.json('GET', '/api/polls/analysis/slide', { token: null });
    assert.equal(r.status, 200);
    assert.equal(r.body.source, 'empty');
    assert.equal(r.body.fr.facts.length, 0);
    await ctx.json('POST', '/api/polls/admin/simulate', { body: { durationSec: 0 } });
    // Cache younger than 5 s: same payload; older: rebuilt on the current aggregates
    r = await ctx.json('GET', '/api/polls/analysis/slide', { token: null });
    assert.equal(r.body.counts.submitted, 0);
    ctx.advanceMs(6000);
    const res = await ctx.call('GET', '/api/polls/analysis/slide', { token: null });
    const slide = (await res.json()) as any;
    assert.equal(slide.counts.submitted, 147);
    assert.equal(slide.counts.simulated, 147);
    assert.equal(slide.mode, 'rehearsal');
    assert.equal(slide.llm, false);
    assert.equal(slide.badge.fr, 'sans LLM');
    assert.equal(slide.source, 'rules-fallback');
    assert.equal(slide.fallbackReason, 'no_llm_adapter');
    assert.ok(slide.fr.facts.length >= 3 && slide.fr.facts.length <= 5);
    assert.ok(slide.fr.facts.every((f: any) => /\d/.test(f.text) && f.figures.length > 0));
    assert.doesNotMatch(JSON.stringify(slide), /[^\s"@]+@[^\s"@]+\.[a-z]|sim:|hmac|company/i);
    const etag = res.headers.get('etag')!;
    assert.ok(etag);
    const cached = await ctx.call('GET', '/api/polls/analysis/slide', { token: null, headers: { 'if-none-match': etag } });
    assert.equal(cached.status, 304);

    // Stage analyst push: LLM wording, re-rendered on the live counts as responses keep arriving
    const push = await ctx.json('POST', '/api/polls/admin/analysis', {
      body: { rawModelOutput: rawFor(ctx.polls.getResults()), model: 'gemini-4-hydrogen-high', provider: 'stage-analyst' },
    });
    assert.equal(push.status, 200);
    r = await ctx.json('GET', '/api/polls/analysis/slide', { token: null });
    assert.equal(r.body.llm, true);
    assert.equal(r.body.badge, null);
    assert.equal(r.body.model, 'gemini-4-hydrogen-high');
    assert.equal(r.body.fr.facts.length, 3);
    for (let i = 0; i < 20; i++) await ctx.json('POST', '/api/polls/admin/inject', { body: { index: i, seed: 1234, runId: 'late' } });
    ctx.advanceMs(6000);
    r = await ctx.json('GET', '/api/polls/analysis/slide', { token: null });
    assert.equal(r.body.llm, true);
    assert.equal(r.body.counts.submitted, 167);
    assert.equal(r.body.stale, false, 'LLM templates re-rendered on the current aggregates');

    // Reset clears the slide
    await ctx.json('POST', '/api/polls/admin/reset');
    r = await ctx.json('GET', '/api/polls/analysis/slide', { token: null });
    assert.equal(r.body.source, 'empty');
    assert.equal(r.body.llm, false);
  } finally {
    ctx.cleanup();
  }
});

test('slide: in-process LLM pass on demand, fallback "sans LLM" when the gateway is down', async () => {
  let down = false;
  let calls = 0;
  let ctxRef: ReturnType<typeof setup> | null = null;
  const adapter: LlmAdapter = {
    name: 'fake',
    defaultModel: 'fake-model',
    async complete() {
      calls++;
      if (down) throw new Error('connect ECONNREFUSED 127.0.0.1:3002');
      return { text: rawFor(ctxRef!.polls.getResults()), model: 'fake-model', provider: 'fake' };
    },
  };
  const ctx = setup({ llmAdapter: adapter, analysisIntervalMs: 0, pollSlideRefreshMs: 60_000 });
  ctxRef = ctx;
  try {
    await ctx.json('POST', '/api/polls/admin/simulate', { body: { count: 30, durationSec: 0 } });
    let r = await ctx.json('POST', '/api/polls/admin/analysis/slide', { body: {} });
    assert.equal(r.status, 200);
    assert.equal(r.body.slide.llm, true);
    assert.equal(r.body.slide.model, 'fake-model');
    assert.equal(calls, 1);
    assert.equal((await ctx.json('POST', '/api/polls/admin/analysis/slide', { body: {}, token: null })).status, 401);

    // Gateway down and no previous valid output: deterministic rules flagged "sans LLM"
    await ctx.json('POST', '/api/polls/admin/reset');
    await ctx.json('POST', '/api/polls/admin/simulate', { body: { count: 30, durationSec: 0, seed: 3 } });
    down = true;
    r = await ctx.json('POST', '/api/polls/admin/analysis/slide', { body: {} });
    assert.equal(r.body.slide.llm, false);
    assert.equal(r.body.slide.badge.fr, 'sans LLM');
    assert.match(r.body.slide.fallbackReason, /llm_error/);
    assert.ok(r.body.slide.fr.facts.length >= 3);
    // llm: false skips the model
    const before = calls;
    await ctx.json('POST', '/api/polls/admin/analysis/slide', { body: { llm: false } });
    assert.equal(calls, before);
  } finally {
    ctx.cleanup();
  }
});

test('report by e-mail: public opt-in with consent, idempotent, admin-session-only listing, untouched by reset', async () => {
  const ctx = setup();
  try {
    let r = await ctx.json('POST', '/api/polls/report/subscribe', { token: null, body: { email: 'not-an-email', consent: true } });
    assert.equal(r.status, 400);
    assert.equal(r.body.code, 'invalid_email');
    r = await ctx.json('POST', '/api/polls/report/subscribe', { token: null, body: { email: 'Ada@Example.org' } });
    assert.equal(r.body.code, 'consent_required');
    r = await ctx.json('POST', '/api/polls/report/subscribe', { token: null, body: { email: ' Ada@Example.org ', lang: 'en', consent: true } });
    assert.deepEqual([r.status, r.body.subscribed], [200, true]);
    r = await ctx.json('POST', '/api/polls/report/subscribe', { token: null, body: { email: 'ada@example.org', consent: true } });
    assert.equal(r.status, 200);
    assert.deepEqual(ctx.polls.store.listReportSubscribers().map((s) => [s.email, s.lang]), [['ada@example.org', 'en']]);
    // the stage token does not open the list (admin session only), an anonymous caller neither
    assert.notEqual((await ctx.json('GET', '/api/polls/admin/report/subscribers')).status, 200);
    assert.equal((await ctx.json('GET', '/api/polls/admin/report/subscribers', { token: null })).status, 401);
    // a reset of the results (rehearsal) keeps the list, and no backup carries an address
    await ctx.json('POST', '/api/polls/admin/reset', { body: {} });
    assert.equal(ctx.polls.store.getReportSubscriberCount(), 1);
    for (const f of fs.readdirSync(path.join(ctx.dir, 'backups'))) assert.ok(!fs.readFileSync(path.join(ctx.dir, 'backups', f), 'utf8').includes('ada@example.org'));
    r = await ctx.json('POST', '/api/polls/report/unsubscribe', { token: null, body: { email: 'ada@example.org' } });
    assert.deepEqual([r.status, ctx.polls.store.getReportSubscriberCount()], [200, 0]);
  } finally {
    ctx.cleanup();
  }
});
