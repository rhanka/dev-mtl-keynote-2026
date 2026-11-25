// Unit & integration tests for polls/server: auth, 30-min draft/resume, partial/complete submit,
// idempotence, < 5 masking, lowN < 120, privacy isolation, admin open/close/reset/purge, and live SSE.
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

const FULL_C = {
  type: 'pme',
  code_tools: ['claude', 'ide'],
  sdlc: 'm3',
  memory: 'files',
  hidden_decision: 'hd_sometimes',
  autonomy: 'c2',
  quotas: 'q_month',
  role_shift: 'rs_spec',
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
  const store = new SqlitePollStore(':memory:', 'C');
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

test('auth refused: unauthenticated writes, non-admin controls, unverified email, origin and CSRF header', async () => {
  const ctx = await setup();
  const anon = ctx.jar();

  // Public routes work without auth
  const health = await (await anon.call('GET', '/healthz')).json();
  assert.equal(health.ok, true);
  assert.equal(health.storage, 'sqlite-ephemeral');
  assert.equal(health.s3.enabled, false);

  const cfg = await (await anon.call('GET', '/api/polls/config')).json();
  assert.equal(cfg.format.id, 'C');
  assert.equal(cfg.status, 'open');
  assert.deepEqual(cfg.locales, ['fr', 'en']);

  // Unauthenticated participant & admin routes return 401
  assert.equal((await anon.call('GET', '/api/polls/draft')).status, 401);
  assert.equal((await anon.call('PUT', '/api/polls/draft', { body: { answers: { type: 'pme' } } })).status, 401);
  assert.equal((await anon.call('POST', '/api/polls/submit', { body: { answers: FULL_C } })).status, 401);
  assert.equal((await anon.call('POST', '/api/polls/admin/close')).status, 401);
  assert.equal((await anon.call('POST', '/api/polls/admin/reset')).status, 401);

  // Unverified email at IdP is refused (400)
  const unv = ctx.jar();
  const badCb = await unv.login({ sub: 's1', email: 'alice@example.org', email_verified: false });
  assert.equal(badCb.status, 400);
  assert.equal((await unv.call('GET', '/api/polls/draft')).status, 401);

  // Verified participant cannot call admin endpoints (403)
  const user = ctx.jar();
  const okCb = await user.login(
    { sub: 's2', email: 'alice@example.org', email_verified: true },
    { loginHint: 'alice@example.org' }
  );
  assert.equal(okCb.status, 302);
  // Verify NO WebAuthn / acr_values requirement in IdP authorize URL
  const authzUrl = new URL(ctx.idp.lastAuthzUrl);
  assert.equal(authzUrl.searchParams.get('acr_values'), null);
  assert.equal(authzUrl.searchParams.get('login_hint'), 'alice@example.org');

  assert.equal((await user.call('POST', '/api/polls/admin/close')).status, 403);
  assert.equal((await user.call('POST', '/api/polls/admin/open')).status, 403);
  assert.equal((await user.call('POST', '/api/polls/admin/reset')).status, 403);
  assert.equal((await user.call('POST', '/api/polls/admin/purge')).status, 403);

  // Origin & x-review guards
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

  // /api/me never leaks email
  const me = await (await user.call('GET', '/api/me')).json();
  assert.equal(me.authenticated, true);
  assert.equal(me.admin, false);
  assert.equal(JSON.stringify(me).includes('alice@example.org'), false);
});

test('draft & 30-minute resumption across logins + expiry after 30 min', async () => {
  const ctx = await setup();
  const alice1 = ctx.jar();
  await alice1.login({ sub: 'u-alice', email: 'Alice@Example.org', email_verified: true });

  // Save draft + optional companyName
  const saveRes = await alice1.call('PUT', '/api/polls/draft', {
    body: {
      answers: { type: 'startup', code_tools: ['claude'] },
      qIndex: 2,
      companyName: 'Acme Secret Corp',
    },
  });
  assert.equal(saveRes.status, 200);
  const saved = await saveRes.json();
  assert.equal(saved.answeredCount, 2);
  assert.equal(saved.draft.hasCompanyName, true);

  // Simulate participant leaving and returning 10 minutes later on a new session
  ctx.advanceMs(10 * 60 * 1000);
  const alice2 = ctx.jar();
  await alice2.login({ sub: 'u-alice', email: 'alice@example.org', email_verified: true });
  const got = await (await alice2.call('GET', '/api/polls/draft')).json();
  assert.equal(got.submitted, false);
  assert.deepEqual(got.draft.answers, { type: 'startup', code_tools: ['claude'] });
  assert.equal(got.draft.qIndex, 2);
  assert.equal(got.draft.hasCompanyName, true);
  assert.equal(got.draft.returned, true);

  // Still nothing in public results before explicit submit
  const resBefore = await (await alice2.call('GET', '/api/polls/results')).json();
  assert.equal(resBefore.funnel.submitted, 0);
  assert.equal(resBefore.funnel.enrolled, 1);
  assert.equal(resBefore.funnel.returnedWithin30m, 1);

  // Advance past 30 min window -> draft & session expire
  ctx.advanceMs(25 * 60 * 1000);
  assert.equal((await alice1.call('GET', '/api/polls/draft')).status, 401);
  const alice3 = ctx.jar();
  await alice3.login({ sub: 'u-alice', email: 'alice@example.org', email_verified: true });
  const afterExp = await (await alice3.call('GET', '/api/polls/draft')).json();
  assert.equal(afterExp.draft, null);
});

test('partial submit, complete submit, idempotence, and companyName isolation', async () => {
  const ctx = await setup();

  // Incomplete without partial: true is rejected
  const u1 = ctx.jar();
  await u1.login({ sub: 'u1', email: 'u1@example.org', email_verified: true });
  const bad = await u1.call('POST', '/api/polls/submit', { body: { answers: { type: 'pme' } } });
  assert.equal(bad.status, 400);

  // Explicit partial submit succeeds
  const part = await u1.call('POST', '/api/polls/submit', {
    body: {
      answers: { type: 'pme', code_tools: ['codex'] },
      partial: true,
      companyName: 'Confidential Co',
    },
  });
  assert.equal(part.status, 200);
  const partJson = await part.json();
  assert.equal(partJson.ok, true);
  assert.equal(partJson.alreadySubmitted, false);
  assert.equal(partJson.complete, false);
  assert.equal(partJson.answeredCount, 2);

  // Idempotent retry by same participant does not duplicate count
  const retry = await u1.call('POST', '/api/polls/submit', {
    body: { answers: FULL_C, partial: false },
  });
  assert.equal(retry.status, 200);
  const retryJson = await retry.json();
  assert.equal(retryJson.alreadySubmitted, true);

  // Complete submit by second participant
  const u2 = ctx.jar();
  await u2.login({ sub: 'u2', email: 'u2@example.org', email_verified: true });
  const full = await u2.call('POST', '/api/polls/submit', {
    body: { answers: FULL_C, companyName: 'Hidden Labs' },
  });
  assert.equal(full.status, 200);
  assert.equal((await full.json()).complete, true);

  // Check totals and privacy: company names stored separately, NEVER in public responses
  assert.equal(ctx.store.getCompanyNameCount(), 2);
  const resultsText = await (await u1.call('GET', '/api/polls/results')).text();
  const graphText = await (await u1.call('GET', '/api/polls/graph')).text();
  const engramText = await (await u1.call('GET', '/api/polls/graph?format=engram')).text();
  for (const payload of [resultsText, graphText, engramText]) {
    assert.equal(payload.includes('Confidential Co'), false);
    assert.equal(payload.includes('Hidden Labs'), false);
    assert.equal(payload.includes('u1@example.org'), false);
    assert.equal(payload.includes('u2@example.org'), false);
  }
  const results = JSON.parse(resultsText);
  assert.equal(results.funnel.submitted, 2);
  assert.equal(results.funnel.complete, 1);
  assert.equal(results.funnel.partial, 1);

  // No plaintext emails stored anywhere in SQLite
  const tables = ctx.store.db
    .prepare("SELECT name FROM sqlite_master WHERE type='table'")
    .all() as { name: string }[];
  for (const { name } of tables) {
    const dump = JSON.stringify(ctx.store.db.prepare(`SELECT * FROM ${name}`).all());
    assert.equal(dump.includes('u1@example.org'), false, `plaintext email found in ${name}`);
    assert.equal(dump.includes('u2@example.org'), false, `plaintext email found in ${name}`);
  }
});

test('masking < 5 and lowN < 120 whole-room threshold', async () => {
  const ctx = await setup();

  // Submit 4 identical responses -> still < 5 -> all option cells masked!
  for (let i = 0; i < 4; i++) {
    const u = ctx.jar();
    await u.login({ sub: `m${i}`, email: `m${i}@example.org`, email_verified: true });
    const r = await u.call('POST', '/api/polls/submit', { body: { answers: FULL_C } });
    assert.equal(r.status, 200);
  }
  const res4 = await (await ctx.jar().call('GET', '/api/polls/results')).json();
  assert.equal(res4.funnel.submitted, 4);
  assert.equal(res4.funnel.lowN, true);
  const pme4 = res4.stats[0].options.find((o: any) => o.id === 'pme');
  assert.equal(pme4.masked, true);
  assert.equal(pme4.n, null);
  assert.equal(pme4.pct, null);
  assert.equal(pme4.byType, null);

  // 5th identical response -> option count reaches 5 -> unmasked at room level, still lowN (< 120)
  const u5 = ctx.jar();
  await u5.login({ sub: 'm5', email: 'm5@example.org', email_verified: true });
  await u5.call('POST', '/api/polls/submit', { body: { answers: FULL_C } });

  const res5 = await (await ctx.jar().call('GET', '/api/polls/results')).json();
  const pme5 = res5.stats[0].options.find((o: any) => o.id === 'pme');
  assert.equal(pme5.masked, false);
  assert.equal(pme5.n, 5);
  assert.equal(pme5.pct, 100);
  assert.equal(res5.funnel.lowN, true);

  // Add 115 more responses (112 pme, 3 startup) -> total 120 -> lowN flips to false,
  // but startup (n=3 < 10) remains masked in byType!
  for (let i = 0; i < 115; i++) {
    const type = i < 3 ? 'startup' : 'pme';
    ctx.store.submit({
      emailHmac: `bulk-${i}`,
      formatId: 'C',
      respondentType: type,
      answers: { ...FULL_C, type, code_tools: i < 3 ? ['codex'] : ['claude'] },
      isComplete: true,
      answeredCount: 8,
      nowMs: Date.now(),
    });
  }
  const res120 = await (await ctx.jar().call('GET', '/api/polls/results')).json();
  assert.equal(res120.funnel.submitted, 120);
  assert.equal(res120.funnel.lowN, false);
  const codeStat = res120.stats.find((s: any) => s.id === 'code_tools');
  const codexOpt = codeStat.options.find((o: any) => o.id === 'codex');
  assert.equal(codexOpt.masked, true); // 3 < 5
  assert.equal(codexOpt.n, null);
  const claudeOpt = codeStat.options.find((o: any) => o.id === 'claude');
  assert.equal(claudeOpt.masked, false);
  assert.equal(claudeOpt.byType.pme.masked, false);
  assert.equal(claudeOpt.byType.startup.masked, true); // startup n=3 < MIN_TYPE_SIZE
  assert.equal(claudeOpt.byType.startup.n, null);
});

test('admin open, close, reset, and post-event email purge', async () => {
  const ctx = await setup();
  const admin = ctx.jar();
  await admin.login({ sub: 'a1', email: 'ADMIN@example.org', email_verified: true });
  const me = await (await admin.call('GET', '/api/me')).json();
  assert.equal(me.admin, true);

  const u = ctx.jar();
  await u.login({ sub: 'p1', email: 'p1@example.org', email_verified: true });
  assert.equal((await u.call('POST', '/api/polls/submit', { body: { answers: FULL_C } })).status, 200);

  // Close poll -> rejects new writes & triggers onPollClose
  const cl = await admin.call('POST', '/api/polls/admin/close');
  assert.equal(cl.status, 200);
  assert.equal(ctx.getClosedHookCalls(), 1);
  const u2 = ctx.jar();
  await u2.login({ sub: 'p2', email: 'p2@example.org', email_verified: true });
  assert.equal((await u2.call('POST', '/api/polls/submit', { body: { answers: FULL_C } })).status, 409);

  // Reopen poll
  assert.equal((await admin.call('POST', '/api/polls/admin/open')).status, 200);
  assert.equal((await u2.call('POST', '/api/polls/submit', { body: { answers: FULL_C } })).status, 200);

  // Post-event purge removes all email HMACs while preserving anonymous submissions
  const purgeRes = await (await admin.call('POST', '/api/polls/admin/purge')).json();
  assert.equal(purgeRes.ok, true);
  assert.ok(purgeRes.purged.enrollments >= 2);
  assert.ok(purgeRes.purged.submissionKeys >= 2);
  const afterPurge = await (await admin.call('GET', '/api/polls/results')).json();
  assert.equal(afterPurge.funnel.submitted, 2); // anonymous results preserved!

  // Admin reset clears submissions and can switch format
  const rst = await (await admin.call('POST', '/api/polls/admin/reset', { body: { format: 'A' } })).json();
  assert.equal(rst.ok, true);
  assert.equal(rst.format, 'A');
  const afterReset = await (await admin.call('GET', '/api/polls/results')).json();
  assert.equal(afterReset.format.id, 'A');
  assert.equal(afterReset.funnel.submitted, 0);
});

test('SSE stream sends initial snapshot, live updates on submit/close, and cleans up on disconnect', async () => {
  const ctx = await setup({ publicUrl: 'http://127.0.0.1', pingMs: 0 });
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
    assert.equal(sseRes.headers.get('content-type'), 'text/event-stream; charset=utf-8');
    assert.equal(sseRes.headers.get('x-accel-buffering'), 'no');
    const reader = sseRes.body!.getReader();

    const chunk1 = dec.decode((await reader.read()).value);
    assert.match(chunk1, /^event: snapshot\ndata: /);
    assert.match(chunk1, /"submitted":0/);

    // Submit a response via the app and observe live SSE push
    const u = ctx.jar();
    await u.login({ sub: 'sse1', email: 'sse1@example.org', email_verified: true });
    assert.equal((await u.call('POST', '/api/polls/submit', { body: { answers: FULL_C } })).status, 200);

    const chunk2 = dec.decode((await reader.read()).value);
    assert.match(chunk2, /"submitted":1/);

    ac.abort();
    await reader.cancel().catch(() => {});
    for (let i = 0; i < 40 && ctx.subscriberCount() > 0; i++) {
      await new Promise((r) => setTimeout(r, 15));
    }
    assert.equal(ctx.subscriberCount(), 0);
  } finally {
    ctx.close();
    await new Promise<void>((ok) => {
      srv.close(() => ok());
      srv.closeIdleConnections?.();
    });
  }
});
