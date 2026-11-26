// Tests for the separate multi-screen sync service (sync.ts) and HTTP streaming listener (http.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { openDb } from '../src/db.ts';
import { createOidc, pkceChallenge } from '../src/oidc.ts';
import { createSyncApp } from '../src/sync.ts';
import { listener, streamListener } from '../src/http.ts';
import { Hono } from 'hono';

const ISS = 'https://idp.test', PUB = 'https://sync.test', SITE = 'https://deck.test', CLIENT = 'keynote-sync';

async function setup(over: Record<string, unknown> = {}) {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'EdDSA', use: 'sig' };
  const idp = { people: new Map<string, { sub: string; email?: string; email_verified?: boolean; name?: string }>(), nonces: new Map<string, string>(), challenges: new Map<string, string>() };
  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === ISS + '/.well-known/openid-configuration') return Response.json({ issuer: ISS, authorization_endpoint: ISS + '/authorize', token_endpoint: ISS + '/token', jwks_uri: ISS + '/jwks.json', end_session_endpoint: ISS + '/end_session' });
    if (url === ISS + '/jwks.json') return Response.json({ keys: [jwk] });
    if (url === ISS + '/token') {
      const body = new URLSearchParams(String(init.body));
      const code = body.get('code') || '', who = idp.people.get(code);
      if (!who || body.get('client_id') !== CLIENT || body.get('redirect_uri') !== PUB + '/auth/oauth/callback' || pkceChallenge(body.get('code_verifier') || '') !== idp.challenges.get(code)) return Response.json({ error: 'invalid_grant' }, { status: 400 });
      const t = Math.floor(Date.now() / 1000);
      const jwt = await new SignJWT({ ...who, nonce: idp.nonces.get(code) }).setProtectedHeader({ alg: 'EdDSA', kid: 'k1' }).setIssuer(ISS).setAudience(CLIENT).setIssuedAt(t).setExpirationTime(t + 300).sign(privateKey);
      return Response.json({ access_token: 'at', token_type: 'Bearer', id_token: jwt });
    }
    return new Response('not found', { status: 404 });
  }) as unknown as typeof fetch;

  const db = openDb(':memory:');
  const oidc = createOidc({ issuer: ISS, clientId: CLIENT, redirectUri: PUB + '/auth/oauth/callback' }, fakeFetch);
  const sync = createSyncApp({
    publicUrl: PUB, siteUrl: SITE + '/', siteOrigins: [SITE],
    sessionTtlSec: 3600, adminEmails: ['owner@example.org'], cmdsPerMinute: 300, pingMs: 0, ...over,
  }, { db, oidc });

  const jar = () => {
    const cookies = new Map<string, string>();
    const cookieHeader = () => [...cookies].map(([k, v]) => k + '=' + v).join('; ');
    const call = async (method: string, p: string, opt: { body?: unknown; origin?: string | null; headers?: Record<string, string>; signal?: AbortSignal } = {}) => {
      const headers: Record<string, string> = { ...(opt.headers || {}) };
      if (cookies.size) headers.cookie = cookieHeader();
      if (opt.origin !== null && p.startsWith('/api')) headers.origin = opt.origin || SITE;
      if (method !== 'GET' && !('x-review' in headers)) headers['x-review'] = '1';
      if (opt.body !== undefined) headers['content-type'] = 'application/json';
      const r = await sync.app.fetch(new Request(PUB + p, { method, headers, body: opt.body === undefined ? undefined : JSON.stringify(opt.body), signal: opt.signal }));
      for (const c of r.headers.getSetCookie()) { const [pair, ...attrs] = c.split('; '), k = pair.slice(0, pair.indexOf('=')), v = pair.slice(pair.indexOf('=') + 1); if (!v || attrs.includes('Max-Age=0')) cookies.delete(k); else cookies.set(k, v); }
      return r;
    };
    const login = async (who: { sub: string; email?: string; email_verified?: boolean; name?: string }, returnTo?: string) => {
      const r1 = await call('GET', '/auth/login' + (returnTo ? '?return_to=' + encodeURIComponent(returnTo) : '')); assert.equal(r1.status, 302);
      const authz = new URL(r1.headers.get('location')!), code = 'code-' + Math.random().toString(36).slice(2);
      idp.people.set(code, who); idp.nonces.set(code, authz.searchParams.get('nonce')!); idp.challenges.set(code, authz.searchParams.get('code_challenge')!);
      return call('GET', '/auth/oauth/callback?code=' + code + '&state=' + encodeURIComponent(authz.searchParams.get('state')!) + '&iss=' + encodeURIComponent(ISS));
    };
    return { call, login, cookies, cookieHeader };
  };
  return { ...sync, db, jar };
}

const owner = { sub: 'sub-owner', email: 'Owner@example.org', email_verified: true, name: 'Owner' };
const viewer = { sub: 'sub-viewer', email: 'viewer@example.org', email_verified: true, name: 'Viewer' };
const unverifiedOwner = { sub: 'sub-unverified', email: 'owner@example.org', email_verified: false, name: 'Fake' };

async function readChunk(reader: ReadableStreamDefaultReader<Uint8Array>, dec = new TextDecoder()): Promise<string> {
  const { value, done } = await reader.read();
  assert.equal(done, false, 'expected SSE chunk before stream end');
  return dec.decode(value);
}

test('sync: unauthenticated requests are refused on state, stream and cmd', async () => {
  const { jar } = await setup(), anon = jar();
  assert.equal((await anon.call('GET', '/api/sync/state')).status, 401);
  assert.equal((await anon.call('GET', '/api/sync/stream')).status, 401);
  assert.equal((await anon.call('POST', '/api/sync/cmd', { body: { chapter: 'intro/0' } })).status, 401);
  assert.deepEqual(await (await anon.call('GET', '/api/me')).json(), { user: null, login: PUB + '/auth/login' });
});

test('sync: non-admin viewer and unverified admin are refused for both reads and writes', async () => {
  const { jar } = await setup(), v = jar(), u = jar();
  await v.login(viewer);
  await u.login(unverifiedOwner);
  for (const client of [v, u]) {
    assert.deepEqual((await (await client.call('GET', '/api/me')).json()).user, { admin: false });
    assert.equal((await client.call('GET', '/api/sync/state')).status, 403);
    assert.equal((await client.call('GET', '/api/sync/stream')).status, 403);
    assert.equal((await client.call('POST', '/api/sync/cmd', { body: { chapter: 'intro/0' } })).status, 403);
  }
});

test('sync: monotonic rev, state validation, and guards (origin, x-review, rate limit)', async () => {
  const { jar } = await setup({ cmdsPerMinute: 3 }), o = jar();
  await o.login(owner);
  const init = await (await o.call('GET', '/api/sync/state')).json();
  assert.equal(init.rev, 0);
  assert.deepEqual(init, { rev: 0, chapter: '', sub: 0, sentence: -1, playing: false, mode: 'manual', subs: 'en', lang: 'fr', sound: false });

  // Invalid commands are rejected without bumping rev.
  assert.equal((await o.call('POST', '/api/sync/cmd', { body: {} })).status, 400);
  assert.equal((await o.call('POST', '/api/sync/cmd', { body: { mode: 'invalid' } })).status, 400);
  assert.equal((await o.call('POST', '/api/sync/cmd', { body: { sub: -1 } })).status, 400);
  assert.equal((await o.call('POST', '/api/sync/cmd', { body: { chapter: '../bad' } })).status, 400);
  assert.equal((await o.call('POST', '/api/sync/cmd', { body: { scenario: 'Bad Name' } })).status, 400);
  assert.equal((await (await o.call('GET', '/api/sync/state')).json()).rev, 0);

  // Origin & x-review guards.
  assert.equal((await o.call('POST', '/api/sync/cmd', { body: { playing: true }, origin: 'https://evil.test' })).status, 403);
  assert.equal((await o.call('POST', '/api/sync/cmd', { body: { playing: true }, headers: { 'x-review': '0' } })).status, 403);

  // Valid commands bump rev monotonically.
  const s1 = await (await o.call('POST', '/api/sync/cmd', { body: { chapter: 'usine/y26', sub: 1, sentence: 2, playing: true, mode: 'voice', subs: 'fr', lang: 'en', sound: true } })).json();
  assert.deepEqual(s1, { rev: 1, chapter: 'usine/y26', sub: 1, sentence: 2, playing: true, mode: 'voice', subs: 'fr', lang: 'en', sound: true });
  const s2 = await (await o.call('POST', '/api/sync/cmd', { body: { playing: false, scenario: 'fast-track' } })).json();
  assert.equal(s2.rev, 2); assert.equal(s2.playing, false); assert.equal(s2.chapter, 'usine/y26'); assert.equal(s2.scenario, 'fast-track'); // the pilot's narration scenario is kept and broadcast
  const s3 = await (await o.call('POST', '/api/sync/cmd', { body: { sentence: 3 } })).json();
  assert.equal(s3.rev, 3);

  // Dedicated rate limit enforced on 4th command within the minute, while GET state remains allowed.
  assert.equal((await o.call('POST', '/api/sync/cmd', { body: { sentence: 4 } })).status, 429);
  assert.equal((await (await o.call('GET', '/api/sync/state')).json()).rev, 3);
});

test('sync: SSE stream sends initial snapshot, propagates commands and emits pings', async () => {
  const { jar, close, subscriberCount } = await setup({ pingMs: 25 }), pilot = jar(), screen = jar();
  await pilot.login(owner);
  await screen.login(owner);

  const ac = new AbortController();
  const res = await screen.call('GET', '/api/sync/stream', { signal: ac.signal });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/event-stream; charset=utf-8');
  assert.equal(res.headers.get('x-accel-buffering'), 'no');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('access-control-allow-origin'), SITE);
  assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
  assert.equal(subscriberCount(), 1);

  const reader = res.body!.getReader();
  const first = await readChunk(reader);
  assert.match(first, /^event: state\ndata: \{.*"rev":0.*\}\n\n$/);

  const post = await pilot.call('POST', '/api/sync/cmd', { body: { chapter: 'decision/blind', sub: 0, sentence: 1, playing: true, sound: true } });
  assert.equal(post.status, 200);

  let gotState = '', gotPing = false;
  for (let i = 0; i < 6 && (!gotState || !gotPing); i++) {
    const chunk = await readChunk(reader);
    if (chunk.includes('event: state')) gotState = chunk;
    if (chunk.includes(': ping')) gotPing = true;
  }
  assert.ok(gotState, 'subscriber received pushed state event');
  const dataLine = gotState.split('\n').find((l) => l.startsWith('data: '))!;
  const parsed = JSON.parse(dataLine.slice(6));
  assert.equal(parsed.rev, 1);
  assert.equal(parsed.chapter, 'decision/blind');
  assert.equal(parsed.sound, true);
  assert.ok(gotPing, 'subscriber received keep-alive ping');

  ac.abort();
  await reader.cancel().catch(() => {});
  close();
  assert.equal(subscriberCount(), 0);
});

test('http.ts: feedbacks listener stays buffered/unchanged while sync streamListener streams live SSE over TCP', async () => {
  // 1) Prove `listener` (used by feedbacks server.ts) keeps exact buffered behaviour including multi Set-Cookie.
  const feedbackApp = new Hono();
  feedbackApp.get('/ok', (c) => {
    c.header('Set-Cookie', 'a=1; Path=/', { append: true });
    c.header('Set-Cookie', 'b=2; Path=/', { append: true });
    return c.json({ ok: true });
  });
  const srvFeedback = http.createServer(listener(feedbackApp, 'http://127.0.0.1'));
  await new Promise<void>((ok) => srvFeedback.listen(0, '127.0.0.1', ok));
  const fbPort = (srvFeedback.address() as { port: number }).port;
  try {
    const r = await fetch(`http://127.0.0.1:${fbPort}/ok`);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true });
    assert.deepEqual(r.headers.getSetCookie(), ['a=1; Path=/', 'b=2; Path=/']);
  } finally {
    await new Promise<void>((ok) => { srvFeedback.close(() => ok()); srvFeedback.closeIdleConnections?.(); });
  }

  // 2) Prove `streamListener` (used by sync-server.ts) streams SSE over real HTTP socket and cleans up on disconnect.
  const sync = await setup({ publicUrl: 'http://127.0.0.1', pingMs: 0 });
  const o = sync.jar();
  await o.login(owner);
  const cookie = o.cookieHeader();

  const srvSync = http.createServer(streamListener(sync.app, 'http://127.0.0.1'));
  await new Promise<void>((ok) => srvSync.listen(0, '127.0.0.1', ok));
  const syncPort = (srvSync.address() as { port: number }).port;
  const base = `http://127.0.0.1:${syncPort}`;

  const ac = new AbortController();
  try {
    const sseRes = await fetch(base + '/api/sync/stream', {
      headers: { origin: SITE, cookie },
      signal: ac.signal,
    });
    assert.equal(sseRes.status, 200);
    assert.equal(sseRes.headers.get('x-accel-buffering'), 'no');
    const reader = sseRes.body!.getReader();
    const first = await readChunk(reader);
    assert.match(first, /"rev":0/);

    const cmdRes = await fetch(base + '/api/sync/cmd', {
      method: 'POST',
      headers: { origin: SITE, cookie, 'x-review': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ chapter: 'intro/0', playing: true }),
    });
    assert.equal(cmdRes.status, 200);

    const second = await readChunk(reader);
    assert.match(second, /"rev":1/);
    assert.match(second, /"chapter":"intro\/0"/);

    ac.abort();
    await reader.cancel().catch(() => {});
    for (let i = 0; i < 40 && sync.subscriberCount() > 0; i++) await new Promise((r) => setTimeout(r, 15));
    assert.equal(sync.subscriberCount(), 0, 'disconnect cleans up SSE subscriber');
  } finally {
    sync.close();
    await new Promise<void>((ok) => { srvSync.close(() => ok()); srvSync.closeIdleConnections?.(); });
  }
});
