// Unit & integration tests for polls/server v2: single questionnaire, auth, 30-min draft/resume,
// dual-scope answers, enterprise/personal isolation, optional scrubbed open feedback (count only),
// partial/complete submit, idempotence, < 5 masking, lowN < 120, admin open/close/reset/purge, SSE.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { createPollApp } from '../src/app.ts';
import { streamListener } from '../src/http.ts';
import { createOidc, pkceChallenge } from '../src/oidc.ts';
import { SqlitePollStore } from '../src/storage.ts';

const ISS = 'https://idp.test';
const PUB = 'https://polls.test';
const SITE = 'https://deck.test';
const CLIENT = 'keynote-polls';
const SECRET = 'test-hmac-secret-do-not-use-in-prod';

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
        body.get('redirect_uri') !== PUB + '/auth/oauth/callback' ||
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
  const store = new SqlitePollStore(':memory:', 'v2');
  const oidc = createOidc(
    { issuer: ISS, clientId: CLIENT, redirectUri: PUB + '/auth/oauth/callback' },
    fakeFetch
  );
  let closedHookCalls = 0;
  const poll = createPollApp(
    {
      publicUrl: PUB,
      siteUrl: SITE + '/',
      siteOrigins: [SITE],
      emailHmacSecret: SECRET,
      adminEmails: ['admin@example.org'],
      sessionTtlSec: 1800,
      draftTtlSec: 1800,
      writesPerMinute: 120,
      pingMs: 0,
      broadcastDebounceMs: 0,
      now: () => clock,
      onPollClose: () => {
        closedHookCalls++;
      },
      ...over,
    },
    { store, oidc }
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
      if (method !== 'GET' && !('x-review' in headers) && !('x-poll' in headers)) headers['x-review'] = '1';
      if (opt.body !== undefined) headers['content-type'] = 'application/json';
      const r = await poll.app.fetch(
        new Request(PUB + p, {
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
    ...poll,
    store,
    idp,
    jar,
    advanceMs: (ms: number) => {
      clock += ms;
    },
    getClosedHookCalls: () => closedHookCalls,
  };
}

test('auth refused, single v2 config, origin and CSRF header', async () => {
  const ctx = await setup();
  const anon = ctx.jar();

  const health = await (await anon.call('GET', '/healthz')).json();
  assert.equal(health.ok, true);
  assert.equal(health.format, 'v2');

  const cfg = await (await anon.call('GET', '/api/polls/config')).json();
  assert.equal(cfg.format.id, 'v2');
  assert.equal(cfg.status, 'open');
  assert.deepEqual(cfg.locales, ['fr', 'en']);
  assert.equal(cfg.rules.oneQuestionnaire, true);
  assert.ok(Array.isArray(cfg.themes) && cfg.themes.some((t: any) => t.id === 'carriere'));
  assert.equal(cfg.entry.scope.default, null);

  assert.equal((await anon.call('GET', '/api/polls/draft')).status, 401);
  assert.equal((await anon.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } } })).status, 401);
  assert.equal((await anon.call('POST', '/api/polls/submit', { body: { answers: FULL_CORE_V2 } })).status, 401);
  assert.equal((await anon.call('POST', '/api/polls/admin/close')).status, 401);
  assert.equal((await anon.call('POST', '/api/polls/admin/reset')).status, 401);

  const unv = ctx.jar();
  const badCb = await unv.login({ sub: 's1', email: 'alice@example.org', email_verified: false });
  assert.equal(badCb.status, 400);

  const user = ctx.jar();
  const okCb = await user.login(
    { sub: 's2', email: 'alice@example.org', email_verified: true },
    { loginHint: 'alice@example.org' }
  );
  assert.equal(okCb.status, 302);
  const authzUrl = new URL(ctx.idp.lastAuthzUrl);
  assert.equal(authzUrl.searchParams.get('acr_values'), null);
  assert.equal(authzUrl.searchParams.get('login_hint'), 'alice@example.org');

  assert.equal((await user.call('POST', '/api/polls/admin/close')).status, 403);
  assert.equal(
    (await user.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } }, origin: 'https://evil.test' }))
      .status,
    403
  );
  assert.equal(
    (await user.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } }, headers: { 'x-review': '0' } }))
      .status,
    403
  );

  const me = await (await user.call('GET', '/api/me')).json();
  assert.equal(me.authenticated, true);
  assert.equal(me.admin, false);
  assert.equal(JSON.stringify(me).includes('alice@example.org'), false);
});

test('draft & 30-minute resumption preserves defaultScope, depthMode, selectedThemes, and dual answers', async () => {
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

  ctx.advanceMs(25 * 60 * 1000);
  assert.equal((await alice1.call('GET', '/api/polls/draft')).status, 401);
  const alice3 = ctx.jar();
  await alice3.login({ sub: 'u-alice', email: 'alice@example.org', email_verified: true });
  const afterExp = await (await alice3.call('GET', '/api/polls/draft')).json();
  assert.equal(afterExp.draft, null);
});

test('partial/complete submit, dual-scope answers, scrubbed isolated open feedback, and companyName isolation', async () => {
  const ctx = await setup();

  const u1 = ctx.jar();
  await u1.login({ sub: 'u1', email: 'u1@example.org', email_verified: true });
  const bad = await u1.call('POST', '/api/polls/submit', { body: { answers: { type: 'pme' } } });
  assert.equal(bad.status, 400);

  // Max selections enforced (career_skills_priority maxSelections = 2)
  const tooMany = await u1.call('POST', '/api/polls/submit', {
    body: {
      answers: {
        ...FULL_CORE_V2,
        career_skills_priority: { enterprise: ['sk_arch', 'sk_context', 'sk_review'] },
      },
      partial: true,
    },
  });
  assert.equal(tooMany.status, 400);

  // Explicit partial submit with openFeedback containing PII + companyName -> scrubbed and stored unlinkably
  const part = await u1.call('POST', '/api/polls/submit', {
    body: {
      defaultScope: 'both',
      depthMode: 'fast',
      answers: {
        type: 'pme',
        code_tools: { enterprise: ['ide'], personal: ['claude'] },
      },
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

  // Verify open_feedback_entries table has scrubbed text and NO email_hmac / submission_id columns
  const fbCols = ctx.store.db
    .prepare('PRAGMA table_info(open_feedback_entries)')
    .all() as { name: string }[];
  const colNames = fbCols.map((c) => c.name);
  assert.equal(colNames.includes('email_hmac'), false);
  assert.equal(colNames.includes('submission_id'), false);
  const fbRows = ctx.store.db.prepare('SELECT text_clean FROM open_feedback_entries').all() as { text_clean: string }[];
  assert.equal(fbRows.length, 1);
  assert.equal(fbRows[0].text_clean.includes('Confidential Co'), false);
  assert.equal(fbRows[0].text_clean.includes('alice@test.ca'), false);
  assert.equal(fbRows[0].text_clean.includes('https://intranet.local'), false);
  assert.equal(fbRows[0].text_clean.includes('@boss'), false);
  assert.equal(fbRows[0].text_clean.includes('514-555-1234'), false);

  // Idempotent retry
  const retry = await u1.call('POST', '/api/polls/submit', {
    body: { answers: FULL_CORE_V2, partial: false },
  });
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

  // Public APIs NEVER expose raw openFeedback, companyName, or emails; openFeedbackCount masked (< 5 -> null)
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
  assert.equal(results.funnel.openFeedbackCount, null); // 2 < 5 masked!

  // open_feedback passed inside answers.open_feedback is also stripped & scrubbed into open_feedback_entries
  const u3 = ctx.jar();
  await u3.login({ sub: 'u3', email: 'u3@example.org', email_verified: true });
  const viaAnswers = await u3.call('POST', '/api/polls/submit', {
    body: {
      defaultScope: 'enterprise',
      depthMode: 'fast',
      answers: {
        ...FULL_CORE_V2,
        code_tools: { personal: ['codex'] }, // per-question toggle from enterprise to personal
        open_feedback: 'Question ouverte via answers@test.ca',
      },
    },
  });
  assert.equal(viaAnswers.status, 200);
  const storedU3 = ctx.store.listSubmissions('v2').find((s) => (s.answers.code_tools as any)?.personal?.[0] === 'codex');
  assert.ok(storedU3);
  assert.equal('open_feedback' in storedU3.answers, false);

  // GET /api/polls/admin/open-answers: 401 anon, 403 participant, 200 admin with scrubbed unlinkable items
  assert.equal((await ctx.jar().call('GET', '/api/polls/admin/open-answers')).status, 401);
  assert.equal((await u1.call('GET', '/api/polls/admin/open-answers')).status, 403);

  const admin = ctx.jar();
  await admin.login({ sub: 'adm-open', email: 'admin@example.org', email_verified: true });
  const openRes = await admin.call('GET', '/api/polls/admin/open-answers');
  assert.equal(openRes.status, 200);
  const openJson = await openRes.json();
  assert.equal(openJson.format, 'v2');
  assert.equal(openJson.count, 3);
  assert.equal(openJson.minSynthesisThreshold, 15);
  assert.equal(openJson.items.length, 3);
  const openSerialized = JSON.stringify(openJson);
  assert.equal(openSerialized.includes('Confidential Co'), false);
  assert.equal(openSerialized.includes('alice@test.ca'), false);
  assert.equal(openSerialized.includes('answers@test.ca'), false);
  assert.equal(openSerialized.includes('email_hmac'), false);
  assert.equal(openSerialized.includes('submission_id'), false);
  assert.ok(openJson.items.some((it: any) => it.text === 'Bon sondage'));
  assert.ok(openJson.items.some((it: any) => it.text.includes('[email]')));

  // Purge with includeOpenAnswers clears open answers
  const purged = await (
    await admin.call('POST', '/api/polls/admin/purge', { body: { includeCompanies: true, includeOpenAnswers: true } })
  ).json();
  assert.equal(purged.ok, true);
  assert.equal(purged.purged.openAnswers, 3);
  const afterPurgeOpen = await (await admin.call('GET', '/api/polls/admin/open-answers')).json();
  assert.equal(afterPurgeOpen.count, 0);
});

test('personal-only answers NEVER enter enterprise sector columns; masking < 5 & lowN < 120 enforced', async () => {
  const ctx = await setup();

  // Submit 100 enterprise PME (claude) + 25 personal-only Startup (codex) + 5 openFeedback
  for (let i = 0; i < 100; i++) {
    ctx.store.submit({
      emailHmac: `ent-${i}`,
      formatId: 'v2',
      respondentType: 'pme',
      defaultScope: 'enterprise',
      depthMode: 'fast',
      answers: {
        ...FULL_CORE_V2,
        type: 'pme',
        code_tools: { enterprise: ['claude'] },
      },
      isComplete: true,
      answeredCount: 8,
      openFeedbackClean: i < 6 ? `Retour anonyme ${i}` : null,
      nowMs: Date.now(),
    });
  }
  for (let i = 0; i < 25; i++) {
    ctx.store.submit({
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
  assert.equal(res.funnel.openFeedbackCount, 6); // >= 5 -> count exposed
  assert.equal(res.funnel.byScope.enterprise, 100);
  assert.equal(res.funnel.byScope.personal, 25);

  const codeStat = res.stats.find((s: any) => s.id === 'code_tools');
  // Startup had 25 personal-only responses and 0 enterprise responses -> startup enterprise column MUST be null/masked!
  assert.equal(codeStat.nByType.startup, null);
  assert.equal(codeStat.nByType.pme, 100);
  const codexOpt = codeStat.options.find((o: any) => o.id === 'codex');
  assert.equal(codexOpt.byType.startup.masked, true);
  assert.equal(codexOpt.byScope.personal.masked, false);
  assert.equal(codexOpt.byScope.personal.pct, 100);
  assert.equal(codexOpt.byScope.enterprise.masked, true);
});

test('admin open, close, reset, purge, and SSE stream', async () => {
  const ctx = await setup({ publicUrl: 'http://127.0.0.1', pingMs: 0 });
  const admin = ctx.jar();
  await admin.login({ sub: 'a1', email: 'ADMIN@example.org', email_verified: true });

  const srv = http.createServer(streamListener(ctx.app, 'http://127.0.0.1'));
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  const port = (srv.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;
  const ac = new AbortController();
  const dec = new TextDecoder();

  try {
    const sseRes = await fetch(base + '/api/polls/stream', {
      headers: { origin: SITE },
      signal: ac.signal,
    });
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
    assert.equal(ctx.getClosedHookCalls(), 1);
    assert.equal((await admin.call('POST', '/api/polls/admin/open')).status, 200);

    const purgeRes = await (await admin.call('POST', '/api/polls/admin/purge')).json();
    assert.equal(purgeRes.ok, true);
    const afterPurge = await (await admin.call('GET', '/api/polls/results')).json();
    assert.equal(afterPurge.funnel.submitted, 1);

    const rst = await (await admin.call('POST', '/api/polls/admin/reset')).json();
    assert.equal(rst.ok, true);
    assert.equal(rst.format, 'v2');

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
