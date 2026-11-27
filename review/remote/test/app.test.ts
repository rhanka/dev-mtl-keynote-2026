// The whole surface against a fake IdP (an in-process `fetch`: discovery, token endpoint, JWKS with an Ed25519 key):
// sign-in, session, the comment routes, the origin / header guards, moderation, sign-out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/db.ts';
import { createOidc, pkceChallenge } from '../src/oidc.ts';
import { createApp } from '../src/app.ts';

const ISS = 'https://idp.test', PUB = 'https://comments.test', SITE = 'https://deck.test', CLIENT = 'keynote-feedbacks';

async function setup(over: Record<string, unknown> = {}) {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  const other = await generateKeyPair('EdDSA', { crv: 'Ed25519', extractable: true });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'EdDSA', use: 'sig' };
  // What the fake IdP will answer at the token endpoint for the next code, and what it saw.
  const idp = { people: new Map<string, { sub: string; email?: string; email_verified?: boolean; name?: string }>(), tamper: {} as { iss?: string; aud?: string; nonce?: string; key?: boolean; expired?: boolean }, seen: [] as URLSearchParams[], nonces: new Map<string, string>(), challenges: new Map<string, string>() };
  const fakeFetch = (async (input: any, init: any = {}) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === ISS + '/.well-known/openid-configuration') return Response.json({ issuer: ISS, authorization_endpoint: ISS + '/authorize', token_endpoint: ISS + '/token', jwks_uri: ISS + '/jwks.json', end_session_endpoint: ISS + '/end_session' });
    if (url === ISS + '/jwks.json') return Response.json({ keys: [jwk] });
    if (url === ISS + '/token') {
      const body = new URLSearchParams(String(init.body)); idp.seen.push(body);
      const code = body.get('code') || '', who = idp.people.get(code);
      if (!who || body.get('client_id') !== CLIENT || body.get('redirect_uri') !== PUB + '/auth/oauth/callback' || pkceChallenge(body.get('code_verifier') || '') !== idp.challenges.get(code)) return Response.json({ error: 'invalid_grant' }, { status: 400 });
      const t = Math.floor(Date.now() / 1000);
      const jwt = await new SignJWT({ ...who, nonce: idp.tamper.nonce ?? idp.nonces.get(code) }).setProtectedHeader({ alg: 'EdDSA', kid: 'k1' }).setIssuer(idp.tamper.iss ?? ISS).setAudience(idp.tamper.aud ?? CLIENT)
        .setIssuedAt(t - (idp.tamper.expired ? 7200 : 0)).setExpirationTime(t + (idp.tamper.expired ? -3600 : 300)).sign(idp.tamper.key ? other.privateKey : privateKey);
      return Response.json({ access_token: 'at', token_type: 'Bearer', id_token: jwt });
    }
    return new Response('not found', { status: 404 });
  }) as unknown as typeof fetch;
  const db = openDb(':memory:'), oidc = createOidc({ issuer: ISS, clientId: CLIENT, redirectUri: PUB + '/auth/oauth/callback' }, fakeFetch);
  const { app, cookieNames } = createApp({ publicUrl: PUB, siteUrl: SITE + '/', siteOrigins: [SITE], tenantId: 't', workspaceId: 'deck', sessionTtlSec: 3600, adminEmails: ['owner@example.org'], writesPerMinute: 1000, ...over }, { db, oidc });
  const jar = () => {
    const cookies = new Map<string, string>();
    const call = async (method: string, path: string, opt: { body?: unknown; origin?: string | null; headers?: Record<string, string> } = {}) => {
      const headers: Record<string, string> = { ...(opt.headers || {}) };
      if (cookies.size) headers.cookie = [...cookies].map(([k, v]) => k + '=' + v).join('; ');
      if (opt.origin !== null && path.startsWith('/api')) headers.origin = opt.origin || SITE;
      if (method !== 'GET' && !('x-review' in headers)) headers['x-review'] = '1';
      if (opt.body !== undefined) headers['content-type'] = 'application/json';
      const r = await app.fetch(new Request(PUB + path, { method, headers, body: opt.body === undefined ? undefined : JSON.stringify(opt.body) }));
      for (const c of r.headers.getSetCookie()) { const [pair, ...attrs] = c.split('; '), k = pair.slice(0, pair.indexOf('=')), v = pair.slice(pair.indexOf('=') + 1); if (!v || attrs.includes('Max-Age=0')) cookies.delete(k); else cookies.set(k, v); }
      return r;
    };
    /** The full sign-in of one person: /auth/login, the IdP's redirect back, the callback. */
    const login = async (who: { sub: string; email?: string; email_verified?: boolean; name?: string }, returnTo?: string) => {
      const r1 = await call('GET', '/auth/login' + (returnTo ? '?return_to=' + encodeURIComponent(returnTo) : '')); assert.equal(r1.status, 302);
      const authz = new URL(r1.headers.get('location')!), code = 'code-' + Math.random().toString(36).slice(2);
      idp.people.set(code, who); idp.nonces.set(code, authz.searchParams.get('nonce')!); idp.challenges.set(code, authz.searchParams.get('code_challenge')!);
      return { authz, r: await call('GET', '/auth/oauth/callback?code=' + code + '&state=' + encodeURIComponent(authz.searchParams.get('state')!) + '&iss=' + encodeURIComponent(ISS)) };
    };
    return { call, login, cookies };
  };
  return { app, db, idp, jar, cookieNames };
}
const ada = { sub: 'sub-ada', email: 'ada@example.org', email_verified: true, name: 'Ada L.' }, bob = { sub: 'sub-bob', email: 'bob@example.org', email_verified: true };
const art = '/api/artifacts/' + encodeURIComponent('intro:0') + '/comments';

test('sign-in: PKCE authorization request, verified id_token, HttpOnly host cookie, back to the deck', async () => {
  const { jar, cookieNames } = await setup(), a = jar();
  assert.deepEqual(await (await a.call('GET', '/api/me')).json(), { user: null, login: PUB + '/auth/login' });
  const { authz, r } = await a.login(ada, SITE + '/#bio');
  assert.equal(authz.origin + authz.pathname, ISS + '/authorize');
  assert.deepEqual([authz.searchParams.get('response_type'), authz.searchParams.get('client_id'), authz.searchParams.get('redirect_uri'), authz.searchParams.get('scope'), authz.searchParams.get('code_challenge_method')], ['code', CLIENT, PUB + '/auth/oauth/callback', 'openid profile email', 'S256']);
  assert.equal(r.status, 302); assert.equal(r.headers.get('location'), SITE + '/#bio');
  const set = r.headers.getSetCookie().find((c) => c.startsWith(cookieNames.session + '='))!;
  assert.equal(cookieNames.session, '__Host-kc_session'); assert.match(set, /; Path=\/; HttpOnly; SameSite=Lax; Secure; Max-Age=3600$/); assert.ok(!/Domain=/i.test(set));
  assert.deepEqual((await (await a.call('GET', '/api/me')).json()).user, { id: 'sub-ada', label: 'Ada L.', admin: false, canWrite: true });
  assert.equal((await a.call('GET', '/api/config')).status, 200);
});
test('sign-in: return_to outside the allowlist falls back to the deck', async () => {
  const { jar } = await setup(), a = jar(); const { r } = await a.login(ada, 'https://evil.test/x');
  assert.equal(r.headers.get('location'), SITE + '/');
});
test('callback refuses: no pending request, wrong state, replay, foreign issuer', async () => {
  const { jar, idp } = await setup();
  assert.equal((await jar().call('GET', '/auth/oauth/callback?code=x&state=y')).status, 400);
  const a = jar(), r1 = await a.call('GET', '/auth/login'), authz = new URL(r1.headers.get('location')!);
  idp.people.set('c1', ada); idp.nonces.set('c1', authz.searchParams.get('nonce')!); idp.challenges.set('c1', authz.searchParams.get('code_challenge')!);
  assert.equal((await a.call('GET', '/auth/oauth/callback?code=c1&state=wrong')).status, 400);
  assert.equal((await a.call('GET', '/auth/oauth/callback?code=c1&state=' + authz.searchParams.get('state'))).status, 400, 'the request was consumed by the refused attempt');
  const b = jar(), r2 = await b.call('GET', '/auth/login'), z = new URL(r2.headers.get('location')!);
  assert.equal((await b.call('GET', '/auth/oauth/callback?code=c1&state=' + z.searchParams.get('state') + '&iss=https://other.test')).status, 400);
  assert.equal((await b.call('GET', '/api/me').then((r) => r.json())).user, null);
});
for (const [name, tamper] of [['issuer', { iss: 'https://other.test' }], ['audience', { aud: 'someone-else' }], ['nonce', { nonce: 'forged' }], ['signature key', { key: true }], ['expiry', { expired: true }]] as const) {
  test('id_token with a wrong ' + name + ' gives no session', async () => {
    const { jar, idp } = await setup(), a = jar(); Object.assign(idp.tamper, tamper);
    const { r } = await a.login(ada); assert.equal(r.status, 400);
    assert.equal((await (await a.call('GET', '/api/me')).json()).user, null);
  });
}
test('anonymous visitors read and write nothing', async () => {
  const { jar } = await setup(), anon = jar();
  for (const [m, p, body] of [['GET', art], ['GET', '/api/deck/threads'], ['GET', '/api/config'], ['POST', art, { content: 'x' }]] as [string, string, unknown?][]) assert.equal((await anon.call(m, p, { body })).status, 401, m + ' ' + p);
});
// The comment surface itself, moderation off (COMMENTS_MODERATION=off); the moderated flow is tested further down.
test('comments: create, reply, list, deck listing, own edits only, moderation by a listed verified e-mail', async () => {
  const { jar } = await setup({ moderation: false }), a = jar(), b = jar(), o = jar();
  await a.login(ada); await b.login(bob); await o.login({ sub: 'sub-owner', email: 'Owner@example.org', email_verified: true, name: 'Owner' });
  const c1 = (await (await a.call('POST', art, { body: { content: 'first', section_key: 'k1' } })).json()).comment;
  assert.equal(c1.author.id, 'sub-ada'); assert.equal(c1.author.displayLabel, 'Ada L.'); assert.equal(c1.tenant.workspaceId, 'deck');
  const c2 = (await (await b.call('POST', art, { body: { content: 'reply', thread_id: c1.threadId } })).json()).comment;
  assert.equal(c2.author.displayLabel, 'bob'); assert.equal(c2.target.sectionKey, 'k1');
  assert.deepEqual((await (await b.call('GET', art)).json()).items.map((x: any) => x.body), ['first', 'reply']);
  const threads = (await (await b.call('GET', '/api/deck/threads')).json()).items;
  assert.deepEqual(threads.map((t: any) => [t.slide, t.view, t.messageCount, t.status]), [['intro', '0', 2, 'open']]);
  assert.equal((await b.call('PATCH', art + '/' + c1.id, { body: { content: 'hijack' } })).status, 403);
  assert.equal((await b.call('DELETE', art + '/' + c1.id)).status, 403);
  assert.equal((await a.call('PATCH', art + '/' + c1.id, { body: { content: 'first, edited' } })).status, 200);
  assert.equal((await b.call('POST', art + '/threads/' + c1.threadId + '/close')).status, 200);
  assert.equal((await o.call('DELETE', art + '/' + c2.id)).status, 200, 'a listed e-mail moderates');
  assert.equal((await (await o.call('GET', '/api/me')).json()).user.admin, true);
  assert.equal((await a.call('GET', '/api/artifacts/' + encodeURIComponent('../etc') + '/comments')).status, 404);
});
test('an unverified e-mail never moderates', async () => {
  const { jar } = await setup(), a = jar(), o = jar();
  await a.login(ada); await o.login({ sub: 'sub-fake', email: 'owner@example.org', email_verified: false });
  const c = (await (await a.call('POST', art, { body: { content: 'mine' } })).json()).comment;
  assert.equal((await o.call('DELETE', art + '/' + c.id)).status, 403);
});
test('an unverified e-mail reads but does not write, and can still sign out', async () => {
  const { jar } = await setup({ moderation: false }), a = jar(), u = jar();
  await a.login(ada); await u.login({ sub: 'sub-unverified', email: 'new@example.org', email_verified: false });
  await a.call('POST', art, { body: { content: 'visible' } });
  assert.deepEqual((await (await u.call('GET', art)).json()).items.map((x: any) => x.body), ['visible']);
  const w = await u.call('POST', art, { body: { content: 'nope' } });
  assert.equal(w.status, 403); assert.equal((await w.json()).code, 'email_unverified');
  assert.equal((await (await u.call('GET', '/api/me')).json()).user.canWrite, false);
  assert.equal((await (await a.call('GET', '/api/me')).json()).user.canWrite, true);
  assert.equal((await u.call('POST', '/api/logout')).status, 200);
});
test('guards: foreign origin, missing x-review header, CORS preflight, body size, write rate', async () => {
  const { jar } = await setup({ writesPerMinute: 2 }), a = jar(); await a.login(ada);
  assert.equal((await a.call('GET', art, { origin: 'https://evil.sent-tech.test' })).status, 403);
  assert.equal((await a.call('POST', art, { body: { content: 'x' }, origin: 'https://evil.sent-tech.test' })).status, 403);
  assert.equal((await a.call('POST', art, { body: { content: 'x' }, headers: { 'x-review': '0' } })).status, 403);
  const pre = await a.call('OPTIONS', art, { headers: { 'access-control-request-method': 'POST', 'x-review': '' } });
  assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), SITE); assert.equal(pre.headers.get('access-control-allow-credentials'), 'true'); assert.match(pre.headers.get('access-control-allow-headers')!, /x-review/);
  const ok = await a.call('GET', art); assert.equal(ok.headers.get('access-control-allow-origin'), SITE); assert.equal(ok.headers.get('vary'), 'Origin'); assert.equal(ok.headers.get('cache-control'), 'no-store');
  assert.equal((await a.call('POST', art, { body: { content: 'y'.repeat(40000) } })).status, 413);
  assert.equal((await a.call('POST', art, { body: { content: 'one' } })).status, 201);
  assert.equal((await a.call('POST', art, { body: { content: 'two' } })).status, 201);
  assert.equal((await a.call('POST', art, { body: { content: 'three' } })).status, 429, 'third write within the minute');
  assert.equal((await a.call('GET', art)).status, 200, 'reads are not counted');
});
test('sign-out ends the session and points at the IdP end_session; an expired session is not a session', async () => {
  let t = Date.now(); const { jar } = await setup({ now: () => t }), a = jar(); await a.login(ada);
  const out = await (await a.call('POST', '/api/logout')).json();
  assert.equal(out.url, ISS + '/end_session?client_id=' + CLIENT + '&post_logout_redirect_uri=' + encodeURIComponent(PUB + '/auth/logout/done'));
  assert.equal((await (await a.call('GET', '/api/me')).json()).user, null);
  const b = jar(); await b.login(bob); assert.ok((await (await b.call('GET', '/api/me')).json()).user); t += 3601 * 1000;
  assert.equal((await (await b.call('GET', '/api/me')).json()).user, null);
  const done = await b.call('GET', '/auth/logout/done'); assert.equal(done.status, 302); assert.equal(done.headers.get('location'), SITE + '/');
});

// ---------- owner decisions of 2026-11-27: verified e-mail to write, every comment approved before it is public ----------
const owner = { sub: 'sub-owner', email: 'Owner@example.org', email_verified: true, name: 'Owner' };
const bodies = async (j: { call: (m: string, p: string) => Promise<Response> }, p = art) => (await (await j.call('GET', p)).json()).items.map((x: any) => x.body);
test('writing: an anonymous visitor is refused (401, with what to do), on create, edit, delete and the moderation routes', async () => {
  const { jar } = await setup(), a = jar(), anon = jar(); await a.login(ada);
  const mine = (await (await a.call('POST', art, { body: { content: 'mine' } })).json()).comment;
  for (const [m, p, body] of [['POST', art, { content: 'x' }], ['PATCH', art + '/' + mine.id, { content: 'y' }], ['DELETE', art + '/' + mine.id], ['POST', '/api/comments/' + mine.id + '/approve'], ['GET', '/api/comments/pending']] as [string, string, unknown?][]) {
    const r = await anon.call(m, p, { body }); assert.equal(r.status, 401, m + ' ' + p);
    const j = await r.json(); assert.equal(j.code, 'unauthenticated'); if (m !== 'GET') assert.match(j.error, /Connectez-vous.*Sign in/);
  }
  assert.deepEqual(await bodies(a), ['mine'], 'nothing was changed');
});
test('writing: a session whose e-mail the IdP has not verified is refused (403 email_unverified), on create, edit and delete', async () => {
  const { jar, db } = await setup(), u = jar(); await u.login({ sub: 'sub-unverified', email: 'new@example.org', email_verified: false });
  const w = await u.call('POST', art, { body: { content: 'nope' } });
  assert.equal(w.status, 403); assert.equal((await w.json()).code, 'email_unverified');
  assert.equal((await u.call('PATCH', art + '/cmt_x', { body: { content: 'nope' } })).status, 403);
  assert.equal((await u.call('DELETE', art + '/cmt_x')).status, 403);
  assert.equal((db.prepare('SELECT COUNT(*) AS n FROM comments').get() as { n: number }).n, 0);
  // no email_verified claim at all is not a verified e-mail either
  const n = jar(); await n.login({ sub: 'sub-noclaim', email: 'x@example.org' });
  assert.equal((await n.call('POST', art, { body: { content: 'nope' } })).status, 403);
});
test('moderation: a verified write is stored pending; the public listings leave it out; its author sees it marked', async () => {
  const { jar, db } = await setup(), a = jar(), b = jar(); await a.login(ada); await b.login(bob);
  const r = await a.call('POST', art, { body: { content: 'to check', section_key: 'k1' } }); assert.equal(r.status, 201);
  const c = (await r.json()).comment; assert.equal(c.moderation, 'pending');
  assert.equal((db.prepare('SELECT status FROM comments WHERE id = ?').get(c.id) as { status: string }).status, 'pending');
  assert.deepEqual(await bodies(b), [], 'another signed-in person does not read it');
  assert.deepEqual((await (await b.call('GET', '/api/deck/threads')).json()).items, []);
  assert.equal((await b.call('GET', art + '/threads/' + c.threadId)).status, 404);
  assert.equal((await b.call('POST', art, { body: { content: 'reply', thread_id: c.threadId } })).status, 404, 'no reply to a thread one cannot read');
  assert.equal((await b.call('POST', art + '/threads/' + c.threadId + '/close')).status, 404);
  const own = (await (await a.call('GET', art)).json()).items;
  assert.deepEqual(own.map((x: any) => [x.body, x.moderation]), [['to check', 'pending']]);
  assert.equal((await (await a.call('GET', '/api/deck/threads')).json()).items.length, 1);
  assert.equal('pending' in (await (await a.call('GET', '/api/me')).json()), false, 'the count is for the admins');
});
test('moderation: an admin sees everything, approves, and the comment becomes public; a reject hides it', async () => {
  const { jar } = await setup(), a = jar(), b = jar(), o = jar(); await a.login(ada); await b.login(bob); await o.login(owner);
  const c1 = (await (await a.call('POST', art, { body: { content: 'good one' } })).json()).comment;
  const c2 = (await (await b.call('POST', art, { body: { content: 'spam' } })).json()).comment;
  assert.equal((await (await o.call('GET', '/api/me')).json()).pending, 2);
  const pend = await (await o.call('GET', '/api/comments/pending')).json();
  assert.equal(pend.count, 2); assert.deepEqual(pend.items.map((x: any) => [x.body, x.slide, x.view, x.moderation]), [['good one', 'intro', '0', 'pending'], ['spam', 'intro', '0', 'pending']]);
  assert.deepEqual(await bodies(o), ['good one', 'spam'], 'the admin reads the pending comments in place');
  const ok = await o.call('POST', '/api/comments/' + c1.id + '/approve'); assert.equal(ok.status, 200);
  const okJson = await ok.json(); assert.equal(okJson.status, 'approved'); assert.equal(okJson.pending, 1); assert.equal(okJson.comment.moderation, undefined);
  assert.deepEqual(await bodies(b), ['good one', 'spam'], 'bob: the approved one, and his own');
  const no = await o.call('POST', '/api/comments/' + c2.id + '/reject'); assert.equal(no.status, 200); assert.equal((await no.json()).comment.moderation, 'rejected');
  assert.deepEqual(await bodies(a), ['good one']);
  assert.deepEqual((await (await b.call('GET', art)).json()).items.map((x: any) => [x.body, x.moderation]), [['good one', undefined], ['spam', 'rejected']]);
  assert.equal((await (await o.call('GET', '/api/comments/pending')).json()).count, 0);
  assert.equal((await o.call('POST', '/api/comments/cmt_unknown/approve')).status, 404);
  // what an admin writes is public at once; a text changed by its author after the approval is checked again
  await o.call('POST', art, { body: { content: 'from the owner', thread_id: c1.threadId } });
  assert.deepEqual(await bodies(b), ['good one', 'spam', 'from the owner']);
  assert.equal((await (await a.call('PATCH', art + '/' + c1.id, { body: { content: 'good one, rewritten' } })).json()).comment.moderation, 'pending');
  assert.deepEqual(await bodies(b), ['spam', 'from the owner']);
});
test('moderation: nobody but a verified ADMIN_EMAILS account approves, rejects or lists the pending comments', async () => {
  const { jar } = await setup(), a = jar(), b = jar(), f = jar(); await a.login(ada); await b.login(bob); await f.login({ sub: 'sub-fake', email: 'owner@example.org', email_verified: false });
  const c = (await (await a.call('POST', art, { body: { content: 'mine' } })).json()).comment;
  for (const j of [a, b, f]) {
    assert.equal((await j.call('POST', '/api/comments/' + c.id + '/approve')).status, 403);
    assert.equal((await j.call('POST', '/api/comments/' + c.id + '/reject')).status, 403);
    assert.equal((await j.call('GET', '/api/comments/pending')).status, 403);
  }
  assert.equal((await a.call('POST', '/api/comments/' + c.id + '/approve', { headers: { 'x-review': '0' } })).status, 403);
  assert.deepEqual(await bodies(b), [], 'still pending');
});
test('startup migration: the comments written before the moderation are approved, and opening twice changes nothing', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-mod-')), file = path.join(dir, 'comments.db');
  const old = new DatabaseSync(file); // the table as it was before the status column
  old.exec('CREATE TABLE comments (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, workspace_id TEXT NOT NULL, target_kind TEXT NOT NULL, target_id TEXT NOT NULL, thread_id TEXT NOT NULL, created_at TEXT NOT NULL, json TEXT NOT NULL)');
  const row = { id: 'cmt_old', tenant: { tenantId: 't', workspaceId: 'deck' }, target: { kind: 'artifact', id: 'intro:0' }, threadId: 'thr_old', author: { id: 'sub-ada', displayLabel: 'Ada L.' }, state: 'open', body: 'already public', createdAt: '2026-11-20T10:00:00.000Z' };
  old.prepare('INSERT INTO comments VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(row.id, 't', 'deck', 'artifact', 'intro:0', row.threadId, row.createdAt, JSON.stringify(row)); old.close();
  openDb(file).close(); const db = openDb(file);
  assert.deepEqual((db.prepare('SELECT id, status FROM comments').all() as any[]).map((r) => [r.id, r.status]), [['cmt_old', 'approved']]);
  assert.equal((db.prepare('PRAGMA table_info(comments)').all() as { name: string }[]).filter((c) => c.name === 'status').length, 1);
  db.close(); fs.rmSync(dir, { recursive: true, force: true });
});
