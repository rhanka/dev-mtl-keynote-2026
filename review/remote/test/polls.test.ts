// Comprehensive tests for /api/polls/* merged into keynote-feedbacks (review/remote):
//   - idempotent startup migration on an existing comments-only SQLite DB
//   - zero-Secret EMAIL_HMAC_SECRET persistence in polls_meta (and env/derived overrides)
//   - shared OIDC (keynote-feedbacks, verified e-mail required, login_hint, no 2FA forced)
//   - Origin/x-review guards & dedicated poll write rate limit (isolated from comment rate limit)
//   - single v2 questionnaire, 30-min draft/resume, dual-scope answers, enterprise/personal isolation
//   - scrubbed unlinkable open feedback (count-only live, admin-only read)
//   - partial/complete submit, idempotence, < 5 masking, lowN < 120
//   - DB-backed Engram v2 snapshots (polls_engram_snapshots) served on GET /api/polls/graph?format=engram
//   - admin open/close/reset/purge (never touching existing comments!) + SSE live stream
//   - LLM analysis validation, exact figure reinjection, fallback, zero PII in payload, stage-laptop push
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import {
  ANALYSIS_NOTICES,
  buildAggregateCatalog,
  buildLlmAggregatePayload,
  buildRuleBasedAnalysis,
  runAnalysisPass,
  validateAndReinjectAnalysis,
} from '../../../polls/server/src/analysis.ts';
import { ENGRAM_COMMUNITIES, buildEngramGraph, buildResults } from '../../../polls/server/src/analytics.ts';
import type { EngramGraph, StoredSubmission } from '../../../polls/server/src/analytics.ts';
import {
  DEFAULT_LLM_MODEL,
  DEFAULT_LLM_TIMEOUT_MS,
  FALLBACK_LLM_MODEL,
  createClusterMeshSeatAdapter,
  createHttpGatewayAdapter,
} from '../../../polls/server/src/llm-adapter.ts';
import type { LlmAdapter } from '../../../polls/server/src/llm-adapter.ts';
import { createInitialAnalystState, runAnalystCycle } from '../../../polls/analyst/src/cli.ts';
import { createApp } from '../src/app.ts';
import { openDb } from '../src/db.ts';
import { streamListener } from '../src/http.ts';
import { createOidc, pkceChallenge } from '../src/oidc.ts';

const ISS = 'https://idp.test';
const PUB = 'https://feedbacks.test';
const SITE = 'https://deck.test';
const CLIENT = 'keynote-feedbacks';
const ART = '/api/artifacts/' + encodeURIComponent('intro:0') + '/comments';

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

const VALID_COMMUNITIES = new Map<number, string>(ENGRAM_COMMUNITIES.map((c) => [c.id, c.name]));

function assertValidEngramGraph(g: EngramGraph) {
  assert.equal(g.directed, false);
  assert.equal(g.multigraph, false);
  assert.equal(typeof g.graph, 'object');
  assert.ok(Array.isArray(g.nodes));
  assert.ok(Array.isArray(g.links));
  assert.ok(Array.isArray(g.hyperedges));

  const nodeIds = new Set<string>();
  for (const n of g.nodes) {
    assert.match(n.id, /^[a-z0-9_]+$/);
    assert.equal(nodeIds.has(n.id), false);
    nodeIds.add(n.id);
    assert.equal(n.file_type, 'concept');
    assert.ok(VALID_COMMUNITIES.has(n.community));
    assert.equal(n.community_name, VALID_COMMUNITIES.get(n.community));
    assert.ok(n.tier === 'core' || n.tier === 'deep');
    assert.equal(n.id.includes('company'), false);
    assert.equal(n.id.includes('open_feedback'), false);
    assert.ok(n.weight >= 5);
  }
  for (const l of g.links) {
    assert.ok(nodeIds.has(l.source));
    assert.ok(nodeIds.has(l.target));
    assert.notEqual(l.source, l.target);
    assert.equal(l.relation, 'co_answered');
    assert.ok(l.scope === 'enterprise' || l.scope === 'personal' || l.scope === 'both');
    assert.ok(Number.isInteger(l.weight) && l.weight >= 5);
    assert.equal(l.confidence, 'EXTRACTED');
    assert.equal(l.confidence_score, 1);
  }
}

async function setup(over: Record<string, unknown> = {}) {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'EdDSA', use: 'sig' };
  const idp = {
    people: new Map<string, { sub: string; email?: string; email_verified?: boolean; name?: string }>(),
    nonces: new Map<string, string>(),
    challenges: new Map<string, string>(),
    lastAuthzUrl: '',
  };

  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === ISS + '/.well-known/openid-configuration') {
      return Response.json({
        issuer: ISS,
        authorization_endpoint: ISS + '/authorize',
        token_endpoint: ISS + '/token',
        jwks_uri: ISS + '/jwks.json',
        end_session_endpoint: ISS + '/end_session',
      });
    }
    if (url === ISS + '/jwks.json') return Response.json({ keys: [jwk] });
    if (url === ISS + '/token') {
      const body = new URLSearchParams(String(init.body));
      const code = body.get('code') || '';
      const who = idp.people.get(code);
      if (
        !who ||
        body.get('client_id') !== CLIENT ||
        body.get('redirect_uri') !== (over.publicUrl || PUB) + '/auth/oauth/callback' ||
        pkceChallenge(body.get('code_verifier') || '') !== idp.challenges.get(code)
      ) {
        return Response.json({ error: 'invalid_grant' }, { status: 400 });
      }
      const t = Math.floor(Date.now() / 1000);
      const jwt = await new SignJWT({ ...who, nonce: idp.nonces.get(code) })
        .setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
        .setIssuer(ISS)
        .setAudience(CLIENT)
        .setIssuedAt(t)
        .setExpirationTime(t + 300)
        .sign(privateKey);
      return Response.json({ access_token: 'at', token_type: 'Bearer', id_token: jwt });
    }
    return new Response('not found', { status: 404 });
  }) as unknown as typeof fetch;

  let clock = 1_764_250_000_000;
  const db = openDb(':memory:');
  const pubUrl = String(over.publicUrl || PUB);
  const oidc = createOidc(
    { issuer: ISS, clientId: CLIENT, redirectUri: pubUrl + '/auth/oauth/callback' },
    fakeFetch
  );
  const svc = createApp(
    {
      publicUrl: pubUrl,
      siteUrl: SITE + '/',
      siteOrigins: [SITE],
      tenantId: 'sent-tech',
      workspaceId: 'dev-mtl-keynote-2026',
      sessionTtlSec: 7 * 24 * 3600,
      adminEmails: ['admin@example.org'],
      writesPerMinute: 30,
      pollWritesPerMinute: 120,
      pollDraftTtlSec: 1800,
      pollPingMs: 0,
      pollBroadcastDebounceMs: 0,
      now: () => clock,
      ...over,
    },
    { db, oidc }
  );

  const jar = () => {
    const cookies = new Map<string, string>();
    const cookieHeader = () => [...cookies].map(([k, v]) => `${k}=${v}`).join('; ');
    const call = async (
      method: string,
      p: string,
      opt: { body?: unknown; origin?: string | null; headers?: Record<string, string>; signal?: AbortSignal } = {}
    ) => {
      const headers: Record<string, string> = { ...(opt.headers || {}) };
      if (cookies.size) headers.cookie = cookieHeader();
      if (opt.origin !== null && p.startsWith('/api')) headers.origin = opt.origin || SITE;
      if (method !== 'GET' && !('x-review' in headers)) headers['x-review'] = '1';
      if (opt.body !== undefined) headers['content-type'] = 'application/json';
      const r = await svc.app.fetch(
        new Request(pubUrl + p, {
          method,
          headers,
          body: opt.body === undefined ? undefined : JSON.stringify(opt.body),
          signal: opt.signal,
        })
      );
      for (const c of r.headers.getSetCookie()) {
        const [pair, ...attrs] = c.split('; ');
        const idx = pair.indexOf('=');
        const k = pair.slice(0, idx);
        const v = pair.slice(idx + 1);
        if (!v || attrs.includes('Max-Age=0')) cookies.delete(k);
        else cookies.set(k, v);
      }
      return r;
    };
    const login = async (
      who: { sub: string; email?: string; email_verified?: boolean; name?: string },
      opts?: { returnTo?: string; loginHint?: string }
    ) => {
      const qs = new URLSearchParams();
      if (opts?.returnTo) qs.set('return_to', opts.returnTo);
      if (opts?.loginHint) qs.set('login_hint', opts.loginHint);
      const suffix = qs.toString() ? '?' + qs.toString() : '';
      const r1 = await call('GET', '/auth/login' + suffix);
      assert.equal(r1.status, 302);
      const loc = r1.headers.get('location')!;
      idp.lastAuthzUrl = loc;
      const authz = new URL(loc);
      const code = 'code-' + Math.random().toString(36).slice(2);
      idp.people.set(code, who);
      idp.nonces.set(code, authz.searchParams.get('nonce')!);
      idp.challenges.set(code, authz.searchParams.get('code_challenge')!);
      return call(
        'GET',
        `/auth/oauth/callback?code=${code}&state=${encodeURIComponent(authz.searchParams.get('state')!)}&iss=${encodeURIComponent(ISS)}`
      );
    };
    return { call, login, cookies, cookieHeader };
  };

  return {
    ...svc,
    db,
    idp,
    jar,
    advanceMs: (ms: number) => {
      clock += ms;
    },
  };
}

function makeSubmissions(count: number): StoredSubmission[] {
  const types = ['manuf', 'services', 'pme', 'startup', 'autre'] as const;
  const rows: StoredSubmission[] = [];
  for (let i = 0; i < count; i++) {
    const type = types[i % types.length];
    const isStartup = type === 'startup';
    const tools = i < 2 ? ['kimi', 'ide'] : isStartup ? ['claude', 'ide'] : ['ide'];
    rows.push({
      submissionId: `sub-${i}`,
      formatId: 'v2',
      respondentType: type,
      defaultScope: i % 4 === 0 ? 'both' : 'enterprise',
      depthMode: 'fast',
      selectedThemes: [],
      answers: {
        type,
        ai_impact_year: isStartup ? 'imp_vpos' : 'imp_pos',
        code_tools: i % 4 === 0 ? { enterprise: tools, personal: ['claude', 'ide'] } : { enterprise: tools },
        memory: { enterprise: i % 2 === 0 ? 'none' : 'files' },
        hidden_decision: { enterprise: isStartup ? 'hd_often' : 'hd_sometimes' },
        autonomy: { enterprise: isStartup ? 'c3' : i % 2 === 0 ? 'c2' : 'c1' },
        career_role_change: isStartup ? 'rc_scope' : 'rc_tasks',
        role_shift: { enterprise: i % 2 === 0 ? 'rs_spec' : 'rs_review' },
        career_time_split:
          i % 4 === 0 ? { enterprise: 'ts_review', personal: 'ts_orchestrate' } : { enterprise: 'ts_code' },
        career_junior_hiring: 'jh_changed',
        career_employer_training: 'tr_tools',
        career_outlook: 'co_pos',
      },
      isComplete: true,
      answeredCount: 12,
      returned: false,
      createdAt: 1_764_250_000_000 + i * 1000,
    });
  }
  return rows;
}

function validRawModelPayload() {
  return JSON.stringify({
    fr: {
      title: 'Outils installés, mémoire absente et rôles en mouvement',
      findings: [
        { sector: 'room', text: 'Dans la salle, {{q:code_tools:ide:room}} utilisent un agent d’IDE.' },
        { sector: 'startup', text: 'En startup, {{q:code_tools:claude:startup}} utilisent Claude Code.' },
        { sector: 'room', text: 'Dans la salle, {{c:hidden_any:room}} ont déjà jeté un travail d’agent.' },
        { sector: 'room', text: 'Dans la salle, {{c:ai_impact_pos:room}} jugent l’effet de l’IA positif.' },
      ],
      tensions: [
        {
          text: 'Dans la salle, {{q:memory:none:room}} repartent sans mémoire alors que {{c:deleg_high:room}} délèguent des lots.',
        },
      ],
      lifecycleTakeaway: 'Versionnez le contexte du dépôt et rendez chaque décision explicite avant de déléguer.',
    },
    en: {
      title: 'Tools in place, missing memory, and shifting roles',
      findings: [
        { sector: 'room', text: 'Across the room, {{q:code_tools:ide:room}} use an IDE agent.' },
        { sector: 'startup', text: 'In startups, {{q:code_tools:claude:startup}} use Claude Code.' },
        { sector: 'room', text: 'Across the room, {{c:hidden_any:room}} have discarded agent work.' },
        { sector: 'room', text: 'Across the room, {{c:ai_impact_pos:room}} rate AI as having a positive effect.' },
      ],
      tensions: [
        {
          text: 'Across the room, {{q:memory:none:room}} start with no memory while {{c:deleg_high:room}} delegate batches.',
        },
      ],
      lifecycleTakeaway: 'Commit repository context and make each decision explicit before delegating work.',
    },
  });
}

test('idempotent startup migration adds polls_* tables to an existing comments.db without touching comments', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-mig-'));
  const file = path.join(dir, 'comments.db');
  try {
    // Simulate a pre-existing production comments.db without any polls_* table
    const legacy = new DatabaseSync(file);
    legacy.exec(`
      CREATE TABLE comments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, workspace_id TEXT NOT NULL, target_kind TEXT NOT NULL, target_id TEXT NOT NULL, thread_id TEXT NOT NULL, created_at TEXT NOT NULL, json TEXT NOT NULL);
      CREATE TABLE users (sub TEXT PRIMARY KEY, email TEXT, email_verified INTEGER NOT NULL DEFAULT 0, name TEXT, last_login TEXT NOT NULL);
      CREATE TABLE sessions (token_hash TEXT PRIMARY KEY, sub TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL);
      CREATE TABLE auth_tx (id_hash TEXT PRIMARY KEY, state TEXT NOT NULL, nonce TEXT NOT NULL, code_verifier TEXT NOT NULL, return_to TEXT NOT NULL, expires_at INTEGER NOT NULL);
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `);
    legacy
      .prepare('INSERT INTO comments VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run('cmt_1', 'sent-tech', 'dev-mtl-keynote-2026', 'artifact', 'intro:0', 'thr_1', '2026-11-24T10:00:00Z', '{"id":"cmt_1","body":"existing"}');
    legacy.close();

    // First openDb runs migration; second openDb is strictly idempotent
    const db1 = openDb(file);
    const tables = (
      db1.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'polls_%' ORDER BY name").all() as { name: string }[]
    ).map((r) => r.name);
    assert.deepEqual(tables, [
      'polls_company_names',
      'polls_draft_company_names',
      'polls_drafts',
      'polls_engram_snapshots',
      'polls_enrollments',
      'polls_meta',
      'polls_open_feedback',
      'polls_submission_keys',
      'polls_submissions',
    ]);
    const existing = db1.prepare('SELECT json FROM comments WHERE id = ?').get('cmt_1') as { json: string };
    assert.equal(JSON.parse(existing.json).body, 'existing');
    db1.close();

    const db2 = openDb(file);
    assert.equal((db2.prepare('SELECT COUNT(*) AS c FROM comments').get() as { c: number }).c, 1);
    db2.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('HMAC secret auto-persists in polls_meta across restarts (no new k8s Secret needed)', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-hmac-'));
  const file = path.join(dir, 'comments.db');
  try {
    const db1 = openDb(file);
    const oidc = createOidc({ issuer: ISS, clientId: CLIENT, redirectUri: PUB + '/auth/oauth/callback' });
    const app1 = createApp(
      { publicUrl: PUB, siteUrl: SITE + '/', siteOrigins: [SITE], tenantId: 't', workspaceId: 'w', sessionTtlSec: 3600, adminEmails: [], writesPerMinute: 30 },
      { db: db1, oidc }
    );
    assert.equal(app1.hmacSource, 'db');
    const sec1 = app1.pollStore.ensureHmacSecret().secret;
    assert.equal(sec1.length, 64);
    app1.close();
    db1.close();

    const db2 = openDb(file);
    const app2 = createApp(
      { publicUrl: PUB, siteUrl: SITE + '/', siteOrigins: [SITE], tenantId: 't', workspaceId: 'w', sessionTtlSec: 3600, adminEmails: [], writesPerMinute: 30 },
      { db: db2, oidc }
    );
    assert.equal(app2.pollStore.ensureHmacSecret().secret, sec1);
    assert.equal(app2.pollStore.ensureHmacSecret('override-secret').source, 'env');
    assert.equal(app2.pollStore.ensureHmacSecret(undefined, 'oidc-secret').source, 'derived');
    app2.close();
    db2.close();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('shared OIDC, verified email enforcement, guards, and dedicated poll rate limit vs comment rate limit', async () => {
  const ctx = await setup({ writesPerMinute: 2, pollWritesPerMinute: 3 });
  const anon = ctx.jar();

  const health = await (await anon.call('GET', '/healthz')).json();
  assert.equal(health.ok, true);
  assert.equal(health.polls.format, 'v2');

  const cfg = await (await anon.call('GET', '/api/polls/config')).json();
  assert.equal(cfg.format.id, 'v2');
  assert.equal(cfg.status, 'open');
  assert.deepEqual(cfg.locales, ['fr', 'en']);
  assert.equal(cfg.rules.oneQuestionnaire, true);
  assert.ok(Array.isArray(cfg.themes) && cfg.themes.some((t: any) => t.id === 'carriere'));

  assert.equal((await anon.call('GET', '/api/polls/draft')).status, 401);
  assert.equal((await anon.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } } })).status, 401);
  assert.equal((await anon.call('POST', '/api/polls/submit', { body: { answers: FULL_CORE_V2 } })).status, 401);
  assert.equal((await anon.call('POST', '/api/polls/admin/close')).status, 401);

  // Unverified email can read comments (existing feedbacks rule) but CANNOT participate in poll
  const unv = ctx.jar();
  await unv.login({ sub: 's-unv', email: 'unv@example.org', email_verified: false });
  assert.equal((await unv.call('GET', ART)).status, 200);
  const unvPollMe = await (await unv.call('GET', '/api/polls/me')).json();
  assert.equal(unvPollMe.authenticated, false);
  assert.equal((await unv.call('GET', '/api/polls/draft')).status, 403);
  assert.equal((await unv.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } } })).status, 403);
  assert.equal((await unv.call('POST', '/api/polls/submit', { body: { answers: FULL_CORE_V2 } })).status, 403);

  // Verified user with login_hint (no 2FA acr_values)
  const user = ctx.jar();
  const okCb = await user.login(
    { sub: 's2', email: 'alice@example.org', email_verified: true, name: 'Alice' },
    { loginHint: 'alice@example.org' }
  );
  assert.equal(okCb.status, 302);
  const authzUrl = new URL(ctx.idp.lastAuthzUrl);
  assert.equal(authzUrl.searchParams.get('acr_values'), null);
  assert.equal(authzUrl.searchParams.get('login_hint'), 'alice@example.org');
  assert.equal(authzUrl.searchParams.get('client_id'), 'keynote-feedbacks');

  // CORS preflight allows PUT + x-review
  const pre = await user.call('OPTIONS', '/api/polls/draft', {
    headers: { 'access-control-request-method': 'PUT', 'x-review': '' },
  });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get('access-control-allow-methods')!, /PUT/);

  // Origin & x-review guards
  assert.equal((await user.call('POST', '/api/polls/admin/close')).status, 403);
  assert.equal(
    (await user.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } }, origin: 'https://evil.test' })).status,
    403
  );
  assert.equal(
    (await user.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } }, headers: { 'x-review': '0' } })).status,
    403
  );

  // /api/polls/me never leaks email or name
  const me = await (await user.call('GET', '/api/polls/me')).json();
  assert.equal(me.authenticated, true);
  assert.equal(me.admin, false);
  assert.equal(JSON.stringify(me).includes('alice@example.org'), false);
  assert.equal(JSON.stringify(me).includes('Alice'), false);

  // Dedicated poll rate limit (3) is completely independent from comments rate limit (2)
  assert.equal((await user.call('POST', ART, { body: { content: 'c1' } })).status, 201);
  assert.equal((await user.call('POST', ART, { body: { content: 'c2' } })).status, 201);
  assert.equal((await user.call('POST', ART, { body: { content: 'c3' } })).status, 429);
  // Even after exhausting comment writes, poll writes still have their own quota of 3!
  assert.equal((await user.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } } })).status, 200);
  assert.equal((await user.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } } })).status, 200);
  assert.equal((await user.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } } })).status, 200);
  assert.equal((await user.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } } })).status, 429);

  ctx.close();
});

test('30-minute draft & resumption preserves scope, depth, themes, dual answers, and expires independently of 7-day OIDC session', async () => {
  const ctx = await setup();
  const alice1 = ctx.jar();
  await alice1.login({ sub: 'u-alice', email: 'Alice@Example.org', email_verified: true });

  const saveRes = await alice1.call('PUT', '/api/polls/draft', {
    body: {
      defaultScope: 'both',
      depthMode: 'deep',
      selectedThemes: ['carriere', 'usine'],
      answers: {
        type: 'startup',
        code_tools: { enterprise: ['ide'], personal: ['claude', 'codex'] },
      },
      qIndex: 2,
      companyName: 'Acme Secret Corp',
    },
  });
  assert.equal(saveRes.status, 200);
  const saved = await saveRes.json();
  assert.equal(saved.answeredCount, 2);
  assert.equal(saved.draft.defaultScope, 'both');
  assert.equal(saved.draft.depthMode, 'deep');
  assert.deepEqual(saved.draft.selectedThemes, ['carriere', 'usine']);
  assert.equal(saved.draft.hasCompanyName, true);

  // Return 10 min later with a fresh login
  ctx.advanceMs(10 * 60 * 1000);
  const alice2 = ctx.jar();
  await alice2.login({ sub: 'u-alice', email: 'alice@example.org', email_verified: true });
  const got = await (await alice2.call('GET', '/api/polls/draft')).json();
  assert.equal(got.submitted, false);
  assert.equal(got.draft.defaultScope, 'both');
  assert.equal(got.draft.depthMode, 'deep');
  assert.deepEqual(got.draft.selectedThemes, ['carriere', 'usine']);
  assert.deepEqual(got.draft.answers.code_tools, { enterprise: ['ide'], personal: ['claude', 'codex'] });
  assert.equal(got.draft.returned, true);

  // After 35 min total, the 30-min draft expires even though the 7-day OIDC session is still active
  ctx.advanceMs(25 * 60 * 1000);
  const afterExp = await (await alice2.call('GET', '/api/polls/draft')).json();
  assert.equal(afterExp.draft, null);

  ctx.close();
});

test('partial/complete submit, dual-scope answers, scrubbed unlinkable open feedback, and companyName isolation', async () => {
  const ctx = await setup();

  const u1 = ctx.jar();
  await u1.login({ sub: 'u1', email: 'u1@example.org', email_verified: true });
  assert.equal((await u1.call('POST', '/api/polls/submit', { body: { answers: { type: 'pme' } } })).status, 400);

  // Max selections enforced
  assert.equal(
    (
      await u1.call('POST', '/api/polls/submit', {
        body: {
          answers: { ...FULL_CORE_V2, career_skills_priority: { enterprise: ['sk_arch', 'sk_context', 'sk_review'] } },
          partial: true,
        },
      })
    ).status,
    400
  );

  // Explicit partial submit with openFeedback containing PII + companyName
  const part = await u1.call('POST', '/api/polls/submit', {
    body: {
      defaultScope: 'both',
      depthMode: 'fast',
      answers: { type: 'pme', code_tools: { enterprise: ['ide'], personal: ['claude'] } },
      partial: true,
      companyName: 'Confidential Co',
      openFeedback: 'Chez Confidential Co voir alice@test.ca ou https://intranet.local @boss 514-555-1234',
    },
  });
  assert.equal(part.status, 200);
  const partJson = await part.json();
  assert.equal(partJson.ok, true);
  assert.equal(partJson.alreadySubmitted, false);
  assert.equal(partJson.complete, false);

  // Verify polls_open_feedback has scrubbed text and NO email_hmac / submission_id columns
  const fbCols = (ctx.db.prepare('PRAGMA table_info(polls_open_feedback)').all() as { name: string }[]).map((c) => c.name);
  assert.equal(fbCols.includes('email_hmac'), false);
  assert.equal(fbCols.includes('submission_id'), false);
  const fbRows = ctx.db.prepare('SELECT text_clean FROM polls_open_feedback').all() as { text_clean: string }[];
  assert.equal(fbRows.length, 1);
  assert.equal(fbRows[0].text_clean.includes('Confidential Co'), false);
  assert.equal(fbRows[0].text_clean.includes('alice@test.ca'), false);
  assert.equal(fbRows[0].text_clean.includes('https://intranet.local'), false);
  assert.equal(fbRows[0].text_clean.includes('@boss'), false);
  assert.equal(fbRows[0].text_clean.includes('514-555-1234'), false);

  // Idempotent retry
  const retry = await u1.call('POST', '/api/polls/submit', { body: { answers: FULL_CORE_V2, partial: false } });
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).alreadySubmitted, true);

  // Complete core submit
  const u2 = ctx.jar();
  await u2.login({ sub: 'u2', email: 'u2@example.org', email_verified: true });
  const full = await u2.call('POST', '/api/polls/submit', {
    body: {
      defaultScope: 'enterprise',
      depthMode: 'fast',
      answers: FULL_CORE_V2,
      companyName: 'Hidden Labs',
      openFeedback: 'Bon sondage',
    },
  });
  assert.equal(full.status, 200);
  assert.equal((await full.json()).complete, true);

  // Public APIs never expose raw openFeedback, companyName, or emails
  const resultsText = await (await u1.call('GET', '/api/polls/results')).text();
  const graphText = await (await u1.call('GET', '/api/polls/graph')).text();
  const engramText = await (await u1.call('GET', '/api/polls/graph?format=engram')).text();
  for (const payload of [resultsText, graphText, engramText]) {
    assert.equal(payload.includes('Confidential Co'), false);
    assert.equal(payload.includes('Hidden Labs'), false);
    assert.equal(payload.includes('Bon sondage'), false);
    assert.equal(payload.includes('u1@example.org'), false);
  }
  const results = JSON.parse(resultsText);
  assert.equal(results.funnel.submitted, 2);
  assert.equal(results.funnel.openFeedbackCount, null); // 2 < 5 masked

  // Admin open-answers access control
  assert.equal((await ctx.jar().call('GET', '/api/polls/admin/open-answers')).status, 401);
  assert.equal((await u1.call('GET', '/api/polls/admin/open-answers')).status, 403);
  const admin = ctx.jar();
  await admin.login({ sub: 'adm', email: 'admin@example.org', email_verified: true });
  const openJson = await (await admin.call('GET', '/api/polls/admin/open-answers')).json();
  assert.equal(openJson.count, 2);
  assert.ok(openJson.items.some((it: any) => it.text === 'Bon sondage'));
  assert.ok(openJson.items.some((it: any) => it.text.includes('[email]')));

  ctx.close();
});

test('personal-only answers NEVER enter enterprise sector columns; masking < 5 & lowN < 120 enforced; Engram snapshot stored in SQLite', async () => {
  const ctx = await setup();
  const admin = ctx.jar();
  await admin.login({ sub: 'adm', email: 'admin@example.org', email_verified: true });

  for (let i = 0; i < 100; i++) {
    ctx.pollStore.submit({
      emailHmac: `ent-${i}`,
      formatId: 'v2',
      respondentType: 'pme',
      defaultScope: 'enterprise',
      depthMode: 'fast',
      answers: { ...FULL_CORE_V2, type: 'pme', code_tools: { enterprise: ['claude'] } },
      isComplete: true,
      answeredCount: 8,
      companyName: `Secret Org ${i}`,
      openFeedbackClean: i < 6 ? `Retour anonyme ${i}` : null,
      nowMs: Date.now(),
    });
  }
  for (let i = 0; i < 25; i++) {
    ctx.pollStore.submit({
      emailHmac: `per-${i}`,
      formatId: 'v2',
      respondentType: 'startup',
      defaultScope: 'personal',
      depthMode: 'fast',
      answers: {
        type: 'startup',
        ai_impact_year: 'imp_vpos',
        code_tools: { personal: ['codex'] },
        memory: { personal: 'graph' },
        hidden_decision: { personal: 'hd_often' },
        autonomy: { personal: 'c3' },
        career_role_change: 'rc_solo',
        role_shift: { personal: 'rs_decide' },
      },
      isComplete: true,
      answeredCount: 8,
      nowMs: Date.now(),
    });
  }

  const res = await (await ctx.jar().call('GET', '/api/polls/results')).json();
  assert.equal(res.funnel.submitted, 125);
  assert.equal(res.funnel.lowN, false);
  assert.equal(res.funnel.openFeedbackCount, 6);
  const codeStat = res.stats.find((s: any) => s.id === 'code_tools');
  assert.equal(codeStat.nByType.startup, null);
  assert.equal(codeStat.nByType.pme, 100);
  const codexOpt = codeStat.options.find((o: any) => o.id === 'codex');
  assert.equal(codexOpt.byType.startup.masked, true);
  assert.equal(codexOpt.byScope.personal.pct, 100);

  // GET /api/polls/graph?format=engram writes snapshot into polls_engram_snapshots and returns valid Engram v2 JSON
  const engramRes = await ctx.jar().call('GET', '/api/polls/graph?format=engram');
  assert.equal(engramRes.status, 200);
  const engram = (await engramRes.json()) as EngramGraph;
  assertValidEngramGraph(engram);
  assert.equal(JSON.stringify(engram).includes('Secret Org'), false);
  assert.equal(JSON.stringify(engram).includes('Retour anonyme'), false);
  const snapsOpen = ctx.pollStore.listEngramSnapshots('v2');
  assert.equal(snapsOpen.length, 1);
  assert.equal(snapsOpen[0].isFinal, false);

  // Closing the poll writes a final snapshot (is_final = 1) into polls_engram_snapshots
  assert.equal((await admin.call('POST', '/api/polls/admin/close')).status, 200);
  const snapsClosed = ctx.pollStore.listEngramSnapshots('v2');
  assert.ok(snapsClosed.some((s) => s.isFinal === true));
  const engramAfterClose = (await (await ctx.jar().call('GET', '/api/polls/graph?format=engram')).json()) as EngramGraph;
  assertValidEngramGraph(engramAfterClose);

  ctx.close();
});

test('admin open, close, reset, purge never affect comments, and SSE stream broadcasts live', async () => {
  const ctx = await setup({ publicUrl: 'http://127.0.0.1', pollPingMs: 0 });
  const admin = ctx.jar();
  await admin.login({ sub: 'a1', email: 'ADMIN@example.org', email_verified: true });

  // Create a comment first — poll reset/purge MUST leave it untouched!
  const cmtRes = await admin.call('POST', ART, { body: { content: 'Keep this deck comment!' } });
  assert.equal(cmtRes.status, 201);

  const srv = http.createServer(streamListener(ctx.app, 'http://127.0.0.1'));
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  const port = (srv.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  const ac = new AbortController();
  const dec = new TextDecoder();

  try {
    const sseRes = await fetch(base + '/api/polls/stream', { headers: { origin: SITE }, signal: ac.signal });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body!.getReader();
    let sseBuf = '';
    const readSseEvent = async () => {
      while (!sseBuf.includes('\n\n')) {
        const next = await reader.read();
        if (next.done) break;
        sseBuf += dec.decode(next.value, { stream: true });
      }
      const sep = sseBuf.indexOf('\n\n');
      const frame = sep >= 0 ? sseBuf.slice(0, sep) : sseBuf;
      sseBuf = sep >= 0 ? sseBuf.slice(sep + 2) : '';
      return frame;
    };

    const chunk1 = await readSseEvent();
    assert.match(chunk1, /^event: snapshot\ndata: /);
    assert.match(chunk1, /"submitted":0/);

    const u = ctx.jar();
    await u.login({ sub: 'sse1', email: 'sse1@example.org', email_verified: true });
    assert.equal((await u.call('POST', '/api/polls/submit', { body: { answers: FULL_CORE_V2 } })).status, 200);
    const chunk2 = await readSseEvent();
    assert.match(chunk2, /"submitted":1/);

    assert.equal((await admin.call('POST', '/api/polls/admin/close')).status, 200);
    assert.equal((await admin.call('POST', '/api/polls/admin/open')).status, 200);

    const purgeRes = await (await admin.call('POST', '/api/polls/admin/purge', { body: { includeCompanies: true, includeOpenAnswers: true } })).json();
    assert.equal(purgeRes.ok, true);
    assert.equal((await (await admin.call('GET', '/api/polls/results')).json()).funnel.submitted, 1);

    const rst = await (await admin.call('POST', '/api/polls/admin/reset')).json();
    assert.equal(rst.ok, true);
    assert.equal(rst.format, 'v2');

    // Existing comment and admin session are 100% intact after poll purge & reset!
    const commentsAfter = await (await admin.call('GET', ART)).json();
    assert.deepEqual(
      commentsAfter.items.map((x: any) => x.body),
      ['Keep this deck comment!']
    );

    ac.abort();
    await reader.cancel().catch(() => {});
  } finally {
    ctx.close();
    await new Promise<void>((ok) => {
      srv.close(() => ok());
      srv.closeIdleConnections?.();
    });
  }
});

test('LLM analysis validation, exact figure reinjection, zero PII in payload, fallback, and stage-laptop push (token + admin cookie)', async () => {
  const results = buildResults('v2', 'closed', 42, makeSubmissions(150), { enrolled: 170, returnedWithin30m: 20 });
  const catalog = buildAggregateCatalog(results);
  assert.equal(catalog.metrics['q:code_tools:kimi:room'], undefined);
  assert.equal(catalog.metrics['q:code_tools:ide:room'].value, 100);

  const ok = validateAndReinjectAnalysis(validRawModelPayload(), catalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'h2a-gateway-openai',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.match(ok.dossier.fr.findings[0].text, /100 %/);
    assert.equal(JSON.stringify(ok.dossier).includes('{{'), false);
  }

  // Free number rejected
  const withNum = JSON.parse(validRawModelPayload());
  withNum.fr.findings[0].text = 'Dans la salle, 99 % utilisent un agent d’IDE ({{q:code_tools:ide:room}}).';
  const badNum = validateAndReinjectAnalysis(withNum, catalog, { source: 'llm', model: DEFAULT_LLM_MODEL, provider: 'test' });
  assert.equal(badNum.ok, false);

  // Fallback on broken/timeout adapter
  assert.equal(DEFAULT_LLM_TIMEOUT_MS, 60_000);
  const cmAdapter = createClusterMeshSeatAdapter({ clusterMeshUrl: 'https://mesh.local', seatId: 'seat-1' });
  const cmPass = await runAnalysisPass(results, cmAdapter);
  assert.equal(cmPass.usedFallback, true);
  assert.equal(cmPass.dossier.fr.notice, ANALYSIS_NOTICES['rules-fallback'].fr);
  assert.equal(buildRuleBasedAnalysis(results).source, 'rules-fallback');

  // Zero PII in gateway request body
  const llmPayload = JSON.stringify(buildLlmAggregatePayload(catalog));
  assert.equal(llmPayload.includes('kimi'), false);

  // Stage-laptop analyst posting to feedbacks /api/polls/admin/analysis (via ADMIN_ANALYSIS_TOKEN AND via admin OIDC cookie!)
  const testAdapter: LlmAdapter = {
    name: 'mock-llm',
    defaultModel: DEFAULT_LLM_MODEL,
    async complete() {
      return { text: validRawModelPayload(), model: DEFAULT_LLM_MODEL, provider: 'mock-llm' };
    },
  };
  const ctx = await setup({
    adminAnalysisToken: 'stage-short-token-xyz',
    llmAdapter: testAdapter,
    analysisMinResponses: 100,
    analysisIntervalMs: 60_000,
  });
  for (const s of makeSubmissions(130)) {
    ctx.pollStore.submit({
      emailHmac: s.submissionId,
      formatId: 'v2',
      respondentType: s.respondentType,
      defaultScope: s.defaultScope,
      depthMode: s.depthMode,
      answers: s.answers,
      isComplete: true,
      answeredCount: 8,
      nowMs: 1_764_250_000_000,
    });
  }

  const periodic = await ctx.polls.runPeriodicAnalysisIfDue();
  assert.ok(periodic);
  assert.equal(periodic.source, 'llm');

  const appFetch = ((input: any, init: any) => ctx.app.fetch(new Request(String(input), init))) as unknown as typeof fetch;

  // 1) Push with optional bearer token
  const out1 = await runAnalystCycle(
    {
      pollsApiUrl: PUB,
      adminToken: 'stage-short-token-xyz',
      gatewayUrl: 'http://127.0.0.1:3002',
      apiStyle: 'openai',
      model: DEFAULT_LLM_MODEL,
      fallbackModel: FALLBACK_LLM_MODEL,
      timeoutMs: 10_000,
      minResponses: 100,
      intervalMs: 60_000,
      checkEveryMs: 10_000,
      once: true,
      dryRun: false,
    },
    testAdapter,
    createInitialAnalystState(),
    { fetchImpl: appFetch, nowMs: () => 1_764_250_005_000, log: () => {} }
  );
  assert.equal(out1.action, 'posted');
  assert.equal(out1.dossier?.source, 'llm');

  // 2) Push with admin OIDC session cookie (no ADMIN_ANALYSIS_TOKEN needed!)
  const admin = ctx.jar();
  await admin.login({ sub: 'adm-stage', email: 'admin@example.org', email_verified: true });
  const out2 = await runAnalystCycle(
    {
      pollsApiUrl: PUB,
      adminCookie: admin.cookieHeader(),
      gatewayUrl: 'http://127.0.0.1:3002',
      apiStyle: 'openai',
      model: DEFAULT_LLM_MODEL,
      fallbackModel: FALLBACK_LLM_MODEL,
      timeoutMs: 10_000,
      minResponses: 100,
      intervalMs: 60_000,
      checkEveryMs: 10_000,
      once: true,
      dryRun: false,
    },
    testAdapter,
    createInitialAnalystState(),
    { fetchImpl: appFetch, nowMs: () => 1_764_250_010_000, log: () => {} }
  );
  assert.equal(out2.action, 'posted');
  assert.equal(out2.dossier?.source, 'llm');

  // Verify gateway adapter timeout
  const hanging = ((_i: any, init: any = {}) =>
    new Promise((_res, rej) => {
      init.signal?.addEventListener('abort', () => rej(new Error('timeout')), { once: true });
    })) as unknown as typeof fetch;
  const gw = createHttpGatewayAdapter({ baseUrl: 'http://127.0.0.1:3002', discoverModels: false, timeoutMs: 50, fetchImpl: hanging });
  const toPass = await runAnalysisPass(results, gw, { timeoutMs: 50 });
  assert.equal(toPass.usedFallback, true);

  ctx.close();
});
