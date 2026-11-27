// The HTTP surface of the remote feedbacks service (Hono):
//   /auth/login, /auth/oauth/callback, /auth/logout/done   the sign-in at the IdP, as top-level navigations
//   /api/me, /api/logout, /api/config, /api/deck/threads   the deck comments page's own calls
//   /api/artifacts/:id/comments ...                        the artifact router of @sentropic/comments over SQLite
//   /api/comments/pending, /api/comments/:id/approve|reject   moderation, for the verified e-mails of ADMIN_EMAILS
//   /api/polls/*                                           the live keynote poll (drafts, submit, aggregates, graph/engram, SSE, admin)
// The page lives on another origin of the same site (sent-tech.ca): the session is a host-only, HttpOnly,
// SameSite=Lax cookie of THIS host, sent by `fetch(..., { credentials: 'include' })`. Because every sibling
// subdomain is "same-site", SameSite alone protects nothing here: every /api call carrying an Origin must come from
// the allowlist, and every write must carry the `x-review` header (which a cross-origin page cannot send without
// passing the CORS preflight of that same allowlist).
import crypto from 'node:crypto';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { CommentNotFoundError } from '@sentropic/comments';
import { createArtifactCommentsRouter } from '@sentropic/comments/artifact-hono';
import type { FormatId } from '../../../polls/server/src/analytics.ts';
import type { LlmAdapter } from '../../../polls/server/src/llm-adapter.ts';
import type { BackupSink } from '../../../polls/server/src/ops.ts';
import type { Db } from './db.ts';
import { SqliteCommentStore } from './store.ts';
import { SharedSqlitePollStore } from './polls-store.ts';
import { createPollsRouter } from './polls-router.ts';
import { randomToken, sha256 } from './oidc.ts';
import type { Oidc } from './oidc.ts';

export type AppConfig = {
  publicUrl: string;        // this service, e.g. https://feedbacks.sent-tech.ca
  siteUrl: string;          // where people come back to, e.g. https://dev-mtl-keynote-2026.sent-tech.ca/
  siteOrigins: string[];    // origins allowed to call /api with the session cookie
  tenantId: string; workspaceId: string;
  sessionTtlSec: number;
  adminEmails: string[];    // verified e-mails that may moderate comments and manage polls
  writesPerMinute: number;  // comment writes per user per minute (default 30)
  moderation?: boolean;     // default true: a comment is 'pending' until an admin approves it (owner decision, 2026-11-27)
  pollFormat?: FormatId;
  emailHmacSecret?: string; // optional override; otherwise derived or persisted in polls_meta
  hmacFallbackSeed?: string;
  adminAnalysisToken?: string;
  llmAdapter?: LlmAdapter | null;
  analysisMinResponses?: number;
  analysisIntervalMs?: number;
  analysisTimeoutMs?: number;
  pollDraftTtlSec?: number; // default 1800 (30 min)
  pollWritesPerMinute?: number; // dedicated rate limit for poll votes/drafts (default 60)
  pollPingMs?: number;
  pollBroadcastDebounceMs?: number;
  pollMaxClients?: number;
  pollBackupSink?: BackupSink | null; // JSON backups before reset/purge/mode switch (server.ts: DATA_DIR/backups + optional S3)
  pollSlideRefreshMs?: number;        // in-process LLM pass for the slide, at most once per period (default 60 s)
  pollSimulationTickMs?: number;      // tick of the rehearsal simulation (default 250 ms)
  now?: () => number;
};
type User = { sub: string; email: string | null; email_verified: number; name: string | null };
type SessionRow = { sub: string; created_at: number; expires_at: number };

const ARTIFACT = /^[\w-]{1,64}(:[\w.:-]{0,64})?$/;
const TX_TTL = 600;
const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
const SIGN_IN = 'Connectez-vous avec un e-mail vérifié pour commenter. / Sign in with a verified e-mail to comment.';
const UNVERIFIED = 'Un e-mail vérifié est requis pour commenter. / A verified e-mail is required to comment.';
const safeEqual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export function createApp(cfg: AppConfig, deps: { db: Db; oidc: Oidc; store?: SqliteCommentStore; pollStore?: SharedSqlitePollStore }) {
  const { db, oidc } = deps, now = cfg.now || (() => Date.now());
  const secure = cfg.publicUrl.startsWith('https://'), pre = secure ? '__Host-' : '';
  const SESSION = pre + 'kc_session', TX = pre + 'kc_tx';
  const origins = new Set(cfg.siteOrigins), callbackUri = cfg.publicUrl + '/auth/oauth/callback', logoutDoneUri = cfg.publicUrl + '/auth/logout/done';
  const admins = new Set(cfg.adminEmails.map((e) => e.toLowerCase()));
  const labelOfUser = (u: User) => u.name || (u.email ? u.email.split('@')[0] : '') || u.sub.slice(0, 8);
  const userBySub = (sub: string) => db.prepare('SELECT sub, email, email_verified, name FROM users WHERE sub = ?').get(sub) as User | undefined;
  const store = deps.store || new SqliteCommentStore({ db, now: () => new Date(now()), labelOf: (id) => { const u = userBySub(id); return u ? labelOfUser(u) : undefined; },
    ...(cfg.moderation === false ? {} : { moderation: { isModerator: (id: string) => isAdmin(userBySub(id)) } }) });
  const pollStore = deps.pollStore || new SharedSqlitePollStore(db, cfg.pollFormat || 'v2');
  const hmac = pollStore.ensureHmacSecret(cfg.emailHmacSecret, cfg.hmacFallbackSeed);

  // ---------- cookies and sessions ----------
  const cookie = (name: string, value: string, maxAge: number) => name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '') + '; Max-Age=' + maxAge;
  const readCookie = (c: Context, name: string) => { for (const part of (c.req.header('cookie') || '').split(';')) { const k = part.indexOf('='); if (k > 0 && part.slice(0, k).trim() === name) return part.slice(k + 1).trim(); } return ''; };
  const sessionRow = (c: Context): SessionRow | undefined => {
    const token = readCookie(c, SESSION); if (!token) return undefined;
    return db.prepare('SELECT sub, created_at, expires_at FROM sessions WHERE token_hash = ? AND expires_at > ?').get(sha256(token), now()) as SessionRow | undefined;
  };
  const sessionUser = (c: Context): User | undefined => {
    const s = sessionRow(c);
    return s ? userBySub(s.sub) : undefined;
  };
  const publicUser = (u: User) => ({ id: u.sub, label: labelOfUser(u), admin: isAdmin(u), canWrite: u.email_verified === 1 });
  const isAdmin = (u: User | undefined) => !!u && !!u.email && u.email_verified === 1 && admins.has(u.email.toLowerCase());
  const polls = createPollsRouter(
    {
      publicUrl: cfg.publicUrl,
      emailHmacSecret: hmac.secret,
      adminAnalysisToken: cfg.adminAnalysisToken,
      llmAdapter: cfg.llmAdapter,
      analysisMinResponses: cfg.analysisMinResponses,
      analysisIntervalMs: cfg.analysisIntervalMs,
      analysisTimeoutMs: cfg.analysisTimeoutMs,
      draftTtlSec: cfg.pollDraftTtlSec,
      writesPerMinute: cfg.pollWritesPerMinute,
      pingMs: cfg.pollPingMs,
      broadcastDebounceMs: cfg.pollBroadcastDebounceMs,
      maxClients: cfg.pollMaxClients,
      backupSink: cfg.pollBackupSink,
      slideRefreshMs: cfg.pollSlideRefreshMs,
      simulationTickMs: cfg.pollSimulationTickMs,
      now,
    },
    {
      store: pollStore,
      getSession: (c) => {
        const s = sessionRow(c);
        if (!s) return null;
        const u = userBySub(s.sub);
        if (!u) return null;
        return {
          sub: u.sub,
          email: u.email,
          emailVerified: u.email_verified === 1,
          isAdmin: isAdmin(u),
          createdAt: s.created_at,
          expiresAt: s.expires_at,
        };
      },
    }
  );
  /** Removes what has expired; called at start and from time to time by the server. */
  const tenantOf = (userId: string) => ({ tenantId: cfg.tenantId, workspaceId: cfg.workspaceId, userId });
  const sweep = () => { db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now()); db.prepare('DELETE FROM auth_tx WHERE expires_at <= ?').run(now()); polls.sweep(); };
  // Where the browser goes back to: only a page of an allowed origin.
  const returnTo = (raw: string | undefined) => { try { const u = new URL(raw || ''); if (origins.has(u.origin)) return u.toString(); } catch (e) { /* not a URL */ } return cfg.siteUrl; };
  const page = (c: Context, status: 400 | 502, title: string, text: string) => {
    c.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return c.html('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title>'
      + '<body style="font:16px/1.5 system-ui,sans-serif;margin:48px auto;max-width:560px;padding:0 20px"><h1 style="font-size:20px">' + esc(title) + '</h1><p>' + esc(text) + '</p><p><a href="' + esc(cfg.siteUrl) + '">Retour au deck / Back to the deck</a></p></body></html>', status);
  };

  const app = new Hono();
  app.use('*', async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); c.header('X-Content-Type-Options', 'nosniff'); c.header('Referrer-Policy', 'no-referrer'); });
  app.onError((e, c) => { console.error('error', c.req.method, new URL(c.req.url).pathname, e instanceof Error ? e.message : e); return c.json({ code: 'internal_error', error: 'Internal error' }, 500); });
  app.get('/healthz', (c) => {
    const r = polls.getResults();
    return c.json({ ok: true, polls: { format: r.format.id, status: r.status, submitted: r.funnel.submitted } });
  });
  app.get('/', (c) => c.redirect(cfg.siteUrl, 302));

  // ---------- sign-in ----------
  app.get('/auth/login', async (c) => {
    const rawHint = (c.req.query('login_hint') || '').trim();
    const loginHint = rawHint.length > 0 && rawHint.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawHint) ? rawHint : undefined;
    let start; try { start = await oidc.start(loginHint ? { loginHint } : undefined); } catch (e) { console.error('login: IdP unreachable:', e instanceof Error ? e.message : e); return page(c, 502, 'Connexion indisponible', 'Le service de connexion ne répond pas. Réessayez dans un instant. / The sign-in service is not answering.'); }
    const id = randomToken();
    db.prepare('INSERT INTO auth_tx (id_hash, state, nonce, code_verifier, return_to, expires_at) VALUES (?, ?, ?, ?, ?, ?)').run(sha256(id), start.state, start.nonce, start.codeVerifier, returnTo(c.req.query('return_to')), now() + TX_TTL * 1000);
    c.header('Set-Cookie', cookie(TX, id, TX_TTL));
    return c.redirect(start.url, 302);
  });
  app.get('/auth/oauth/callback', async (c) => {
    const id = readCookie(c, TX); c.header('Set-Cookie', cookie(TX, '', 0));
    const row = id ? (db.prepare('SELECT state, nonce, code_verifier, return_to, expires_at FROM auth_tx WHERE id_hash = ?').get(sha256(id)) as { state: string; nonce: string; code_verifier: string; return_to: string; expires_at: number } | undefined) : undefined;
    if (id) db.prepare('DELETE FROM auth_tx WHERE id_hash = ?').run(sha256(id)); // one use
    const bad = (why: string) => { console.error('callback refused:', why); return page(c, 400, 'Connexion refusée', 'La connexion n’a pas abouti. Recommencez depuis le deck. / The sign-in did not complete; start again from the deck.'); };
    if (!row || row.expires_at <= now()) return bad('no pending request');
    const state = c.req.query('state') || '', code = c.req.query('code') || '', iss = c.req.query('iss');
    if (!state || !safeEqual(state, row.state)) return bad('state mismatch');
    if (iss !== undefined && iss !== oidc.issuer) return bad('issuer mismatch');
    if (c.req.query('error')) return c.redirect(row.return_to, 302); // the person declined at the IdP: back to the deck, signed out
    if (!code) return bad('no code');
    let who; try { who = await oidc.finish(code, row.code_verifier, row.nonce); } catch (e) { return bad(e instanceof Error ? e.message : String(e)); }
    const token = randomToken(), t = now();
    db.prepare('INSERT INTO users (sub, email, email_verified, name, last_login) VALUES (?, ?, ?, ?, ?) ON CONFLICT(sub) DO UPDATE SET email = excluded.email, email_verified = excluded.email_verified, name = excluded.name, last_login = excluded.last_login')
      .run(who.sub, who.email ?? null, who.emailVerified ? 1 : 0, who.name ?? null, new Date(t).toISOString());
    db.prepare('INSERT INTO sessions (token_hash, sub, created_at, expires_at) VALUES (?, ?, ?, ?)').run(sha256(token), who.sub, t, t + cfg.sessionTtlSec * 1000);
    c.header('Set-Cookie', cookie(SESSION, token, cfg.sessionTtlSec), { append: true });
    return c.redirect(row.return_to, 302);
  });
  app.get('/auth/logout/done', (c) => c.redirect(cfg.siteUrl, 302));

  // ---------- /api: origin allowlist, CORS, write guard ----------
  const api = new Hono();
  api.use('*', async (c, next) => {
    const origin = c.req.header('origin');
    if (origin !== undefined) {
      if (!origins.has(origin)) return c.json({ code: 'origin_forbidden', error: 'Origin not allowed' }, 403);
      c.header('Access-Control-Allow-Origin', origin); c.header('Access-Control-Allow-Credentials', 'true'); c.header('Vary', 'Origin');
      if (c.req.method === 'OPTIONS') { c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE'); c.header('Access-Control-Allow-Headers', 'content-type, x-review, authorization'); c.header('Access-Control-Max-Age', '600'); return c.body(null, 204); }
    }
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.header('x-review') !== '1') return c.json({ code: 'forbidden', error: 'Missing x-review header' }, 403);
    await next();
  });
  api.use('*', bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ code: 'too_large', error: 'Request body too large' }, 413) }));
  // Writes per signed-in person and per minute (for comments; /api/polls/* uses its own dedicated rate limit).
  const recent = new Map<string, number[]>();
  api.use('*', async (c, next) => {
    if (c.req.method === 'GET' || c.req.method === 'HEAD') return next();
    const pathname = new URL(c.req.url).pathname;
    if (pathname.startsWith('/api/polls/')) return next();
    // Owner decisions (2026-11-24, confirmed 2026-11-27): writing needs a session whose e-mail the IdP has verified;
    // reading stays open to any signed-in account.
    const u = sessionUser(c), signOut = pathname === '/api/logout';
    if (!u) return signOut ? next() : c.json({ code: 'unauthenticated', error: SIGN_IN }, 401);
    if (u.email_verified !== 1 && !signOut) return c.json({ code: 'email_unverified', error: UNVERIFIED }, 403);
    const t = now(), list = (recent.get(u.sub) || []).filter((x) => x > t - 60000);
    if (list.length >= cfg.writesPerMinute) return c.json({ code: 'rate_limited', error: 'Too many writes, try again in a minute' }, 429);
    list.push(t); recent.set(u.sub, list); if (recent.size > 5000) recent.clear();
    await next();
  });
  // `pending` (the number of comments awaiting approval) is given to the admins only.
  api.get('/me', (c) => { const u = sessionUser(c); return c.json({ user: u ? publicUser(u) : null, login: cfg.publicUrl + '/auth/login', ...(isAdmin(u) ? { pending: store.pendingCount(tenantOf(u!.sub)) } : {}) }); });
  api.post('/logout', async (c) => {
    const token = readCookie(c, SESSION); if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    c.header('Set-Cookie', cookie(SESSION, '', 0));
    return c.json({ ok: true, url: await oidc.endSessionUrl(logoutDoneUri) }); // the page then leaves for the IdP's own sign-out
  });
  api.get('/config', (c) => { const u = sessionUser(c); if (!u) return c.json({ code: 'unauthenticated', error: 'Authentication required' }, 401); return c.json({ user: publicUser(u), tenant: cfg.workspaceId, edit: false }); });
  api.get('/deck/threads', (c) => {
    const u = sessionUser(c); if (!u) return c.json({ code: 'unauthenticated', error: 'Authentication required' }, 401);
    return c.json({ items: store.deckThreads(tenantOf(u.sub)).map(({ artifactId, ...s }) => ({ ...s, slide: artifactId.split(':')[0], view: artifactId.split(':').slice(1).join(':') })) });
  });
  // ---------- moderation: the comments awaiting approval, and the two verdicts ----------
  const moderator = (c: Context): User | Response => {
    const u = sessionUser(c); if (!u) return c.json({ code: 'unauthenticated', error: SIGN_IN }, 401);
    return isAdmin(u) ? u : c.json({ code: 'forbidden', error: 'Moderation is reserved to the administrators' }, 403);
  };
  const placed = <T extends { target: { id: string } }>(x: T) => ({ ...x, slide: x.target.id.split(':')[0], view: x.target.id.split(':').slice(1).join(':') });
  api.get('/comments/pending', (c) => {
    const u = moderator(c); if (u instanceof Response) return u;
    const items = store.pending(tenantOf(u.sub)).map(placed);
    return c.json({ items, count: items.length });
  });
  const verdict = (status: 'approved' | 'rejected') => (c: Context) => {
    const u = moderator(c); if (u instanceof Response) return u;
    try { const t = tenantOf(u.sub); return c.json({ comment: placed(store.moderate(t, c.req.param('id') || '', status)), status, pending: store.pendingCount(t) }); }
    catch (e) { if (e instanceof CommentNotFoundError) return c.json({ code: 'comment_not_found', error: 'Not found' }, 404); throw e; }
  };
  api.post('/comments/:id/approve', verdict('approved'));
  api.post('/comments/:id/reject', verdict('rejected'));
  api.route('/polls', polls.router);
  // Policy: any account signed in at the IdP reads the approved comments (and its own, whatever their status); writing needs a
  // verified e-mail and gives a 'pending' comment; a person edits / deletes only their own comments, unless listed in
  // ADMIN_EMAILS (with an e-mail the IdP has verified), who also reads everything and approves or rejects.
  api.route('/', createArtifactCommentsRouter({
    store,
    tenant: { resolve: async (p) => tenantOf(p.userId), memberExists: async ({ userId }) => !!userBySub(userId) },
    authz: {
      resolvePrincipal: (c) => { const u = sessionUser(c); return u ? { userId: u.sub, workspaceId: cfg.workspaceId, actorKind: 'human' as const } : undefined; },
      authorizeArtifact: async ({ principal, artifactId }) => (ARTIFACT.test(artifactId) ? { ok: true as const, isAdmin: isAdmin(userBySub(principal.userId)) } : { ok: false as const, status: 404 as const, code: 'artifact_not_found' }),
      isAdmin: (p) => isAdmin(userBySub(p.userId)),
    },
  }));
  app.route('/api', api);
  app.notFound((c) => c.json({ code: 'not_found', error: 'Not found' }, 404));
  return { app, store, pollStore, polls, hmacSource: hmac.source, sweep, close: () => polls.close(), callbackUri, logoutDoneUri, cookieNames: { session: SESSION, tx: TX } };
}
