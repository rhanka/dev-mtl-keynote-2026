// HTTP surface of the multi-screen sync service (Hono, separate from comments):
//   /auth/login, /auth/oauth/callback, /auth/logout/done   OIDC PKCE sign-in (same pattern as app.ts)
//   /api/me, /api/logout                                   session check and sign-out
//   /api/sync/state                                        GET  current in-memory state (admin only)
//   /api/sync/stream                                       GET  SSE state snapshots + 15 s ping (admin only)
//   /api/sync/cmd                                          POST discrete state update (admin only, x-review: 1)
// All screens are signed in as the owner (verified IdP e-mail matching ADMIN_EMAILS). No pairing codes, no QR, no PII in logs.
import crypto from 'node:crypto';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import type { Db } from './db.ts';
import { randomToken, sha256 } from './oidc.ts';
import type { Oidc } from './oidc.ts';

export type SyncMode = 'voice' | 'silent' | 'manual';
export type SyncLang = 'fr' | 'en';
export type SyncSubs = 'en' | 'fr' | 'off';
export type SyncState = {
  rev: number;
  chapter: string;
  sub: number;
  sentence: number;
  playing: boolean;
  mode: SyncMode;
  subs: SyncSubs;
  lang: SyncLang;
  sound: boolean;
  chronoRunning?: boolean;
  chronoBaseMs?: number;
  chronoStartAt?: number;
  scenario?: string;        // narration scenario of the pilot (?scenario=<name>): the other screens follow it
};

export type SyncAppConfig = {
  publicUrl: string;        // this service, e.g. https://sync.sent-tech.ca
  siteUrl: string;          // deck home, e.g. https://dev-mtl-keynote-2026.sent-tech.ca/
  siteOrigins: string[];    // origins allowed to call /api with the session cookie
  sessionTtlSec: number;
  adminEmails: string[];    // verified e-mails allowed to read and drive sync
  cmdsPerMinute: number;    // dedicated rate limit for POST /api/sync/cmd
  pingMs?: number;          // SSE keep-alive ping interval (default 15000 ms)
  maxClients?: number;      // cap on simultaneous SSE subscribers (default 50)
  now?: () => number;
};

type User = { sub: string; email: string | null; email_verified: number; name: string | null };
type Subscriber = { send: (chunk: Uint8Array) => void; close: () => void };

const TX_TTL = 600;
const CHAPTER_RE = /^[\w./:-]{0,128}$/;
const SCENARIO_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
const MODES = new Set<SyncMode>(['voice', 'silent', 'manual']);
const SUBS = new Set<SyncSubs>(['en', 'fr', 'off']);
const LANGS = new Set<SyncLang>(['fr', 'en']);
const enc = new TextEncoder();
const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
const safeEqual = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };

const sseState = (s: SyncState) => enc.encode('event: state\ndata: ' + JSON.stringify(s) + '\n\n');
const SSE_PING = enc.encode(': ping\n\n');

const INITIAL_STATE: SyncState = {
  rev: 0,
  chapter: '',
  sub: 0,
  sentence: -1,
  playing: false,
  mode: 'manual',
  subs: 'en',
  lang: 'fr',
  sound: false,
};

function parseCommand(raw: unknown): { ok: true; patch: Partial<Omit<SyncState, 'rev'>> } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, error: 'Command must be a JSON object' };
  const obj = raw as Record<string, unknown>;
  const patch: Partial<Omit<SyncState, 'rev'>> = {};
  let count = 0;

  if ('chapter' in obj) {
    if (typeof obj.chapter !== 'string' || !CHAPTER_RE.test(obj.chapter) || obj.chapter.includes('..')) return { ok: false, error: 'Invalid chapter' };
    patch.chapter = obj.chapter; count++;
  }
  if ('sub' in obj) {
    if (typeof obj.sub !== 'number' || !Number.isInteger(obj.sub) || obj.sub < 0 || obj.sub > 100) return { ok: false, error: 'Invalid sub' };
    patch.sub = obj.sub; count++;
  }
  if ('sentence' in obj) {
    if (typeof obj.sentence !== 'number' || !Number.isInteger(obj.sentence) || obj.sentence < -1 || obj.sentence > 1000) return { ok: false, error: 'Invalid sentence' };
    patch.sentence = obj.sentence; count++;
  }
  if ('playing' in obj) {
    if (typeof obj.playing !== 'boolean') return { ok: false, error: 'Invalid playing' };
    patch.playing = obj.playing; count++;
  }
  if ('mode' in obj) {
    if (typeof obj.mode !== 'string' || !MODES.has(obj.mode as SyncMode)) return { ok: false, error: 'Invalid mode' };
    patch.mode = obj.mode as SyncMode; count++;
  }
  if ('subs' in obj) {
    if (typeof obj.subs !== 'string' || !SUBS.has(obj.subs as SyncSubs)) return { ok: false, error: 'Invalid subs' };
    patch.subs = obj.subs as SyncSubs; count++;
  }
  if ('lang' in obj) {
    if (typeof obj.lang !== 'string' || !LANGS.has(obj.lang as SyncLang)) return { ok: false, error: 'Invalid lang' };
    patch.lang = obj.lang as SyncLang; count++;
  }
  if ('sound' in obj) {
    if (typeof obj.sound !== 'boolean') return { ok: false, error: 'Invalid sound' };
    patch.sound = obj.sound; count++;
  }
  if ('chronoRunning' in obj) {
    if (typeof obj.chronoRunning !== 'boolean') return { ok: false, error: 'Invalid chronoRunning' };
    patch.chronoRunning = obj.chronoRunning; count++;
  }
  if ('chronoBaseMs' in obj) {
    if (typeof obj.chronoBaseMs !== 'number' || !Number.isInteger(obj.chronoBaseMs) || obj.chronoBaseMs < 0 || obj.chronoBaseMs > 86400000) return { ok: false, error: 'Invalid chronoBaseMs' };
    patch.chronoBaseMs = obj.chronoBaseMs; count++;
  }
  if ('chronoStartAt' in obj) {
    if (typeof obj.chronoStartAt !== 'number' || !Number.isInteger(obj.chronoStartAt) || obj.chronoStartAt < 0 || obj.chronoStartAt > 9007199254740991) return { ok: false, error: 'Invalid chronoStartAt' };
    patch.chronoStartAt = obj.chronoStartAt; count++;
  }
  if ('scenario' in obj) {
    if (typeof obj.scenario !== 'string' || !SCENARIO_RE.test(obj.scenario)) return { ok: false, error: 'Invalid scenario' };
    patch.scenario = obj.scenario; count++;
  }
  if (count === 0) return { ok: false, error: 'Empty command' };
  return { ok: true, patch };
}

export function createSyncApp(cfg: SyncAppConfig, deps: { db: Db; oidc: Oidc }) {
  const { db, oidc } = deps, now = cfg.now || (() => Date.now());
  const pingMs = cfg.pingMs ?? 15000, maxClients = cfg.maxClients ?? 50;
  const secure = cfg.publicUrl.startsWith('https://'), pre = secure ? '__Host-' : '';
  const SESSION = pre + 'ks_session', TX = pre + 'ks_tx';
  const origins = new Set(cfg.siteOrigins), callbackUri = cfg.publicUrl + '/auth/oauth/callback', logoutDoneUri = cfg.publicUrl + '/auth/logout/done';
  const admins = new Set(cfg.adminEmails.map((e) => e.toLowerCase()));
  const userBySub = (sub: string) => db.prepare('SELECT sub, email, email_verified, name FROM users WHERE sub = ?').get(sub) as User | undefined;

  // ---------- cookies and sessions ----------
  const cookie = (name: string, value: string, maxAge: number) => name + '=' + value + '; Path=/; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '') + '; Max-Age=' + maxAge;
  const readCookie = (c: Context, name: string) => { for (const part of (c.req.header('cookie') || '').split(';')) { const k = part.indexOf('='); if (k > 0 && part.slice(0, k).trim() === name) return part.slice(k + 1).trim(); } return ''; };
  const sessionUser = (c: Context): User | undefined => {
    const token = readCookie(c, SESSION); if (!token) return undefined;
    const s = db.prepare('SELECT sub FROM sessions WHERE token_hash = ? AND expires_at > ?').get(sha256(token), now()) as { sub: string } | undefined;
    return s ? userBySub(s.sub) : undefined;
  };
  const isAdmin = (u: User | undefined) => !!u && !!u.email && u.email_verified === 1 && admins.has(u.email.toLowerCase());
  const sweep = () => { db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now()); db.prepare('DELETE FROM auth_tx WHERE expires_at <= ?').run(now()); };
  const returnTo = (raw: string | undefined) => { try { const u = new URL(raw || ''); if (origins.has(u.origin)) return u.toString(); } catch (e) { /* not a URL */ } return cfg.siteUrl; };
  const page = (c: Context, status: 400 | 502, title: string, text: string) => {
    c.header('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    return c.html('<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + esc(title) + '</title>'
      + '<body style="font:16px/1.5 system-ui,sans-serif;margin:48px auto;max-width:560px;padding:0 20px"><h1 style="font-size:20px">' + esc(title) + '</h1><p>' + esc(text) + '</p><p><a href="' + esc(cfg.siteUrl) + '">Retour au deck / Back to the deck</a></p></body></html>', status);
  };

  // ---------- in-memory state and SSE fan-out ----------
  let state: SyncState = { ...INITIAL_STATE };
  const subscribers = new Set<Subscriber>();
  const broadcast = (next: SyncState) => {
    const frame = sseState(next);
    for (const sub of [...subscribers]) sub.send(frame);
  };
  const close = () => { for (const sub of [...subscribers]) sub.close(); };

  // ---------- HTTP routes ----------
  const app = new Hono();
  app.use('*', async (c, next) => { await next(); c.header('Cache-Control', 'no-store'); c.header('X-Content-Type-Options', 'nosniff'); c.header('Referrer-Policy', 'no-referrer'); });
  app.onError((e, c) => { console.error('error', c.req.method, new URL(c.req.url).pathname, e instanceof Error ? e.message : e); return c.json({ code: 'internal_error', error: 'Internal error' }, 500); });
  app.get('/healthz', (c) => c.json({ ok: true }));
  app.get('/', (c) => c.redirect(cfg.siteUrl, 302));

  // ---------- OIDC sign-in ----------
  app.get('/auth/login', async (c) => {
    let start; try { start = await oidc.start(); } catch (e) { console.error('login: IdP unreachable:', e instanceof Error ? e.message : e); return page(c, 502, 'Connexion indisponible', 'Le service de connexion ne répond pas. Réessayez dans un instant. / The sign-in service is not answering.'); }
    const id = randomToken();
    db.prepare('INSERT INTO auth_tx (id_hash, state, nonce, code_verifier, return_to, expires_at) VALUES (?, ?, ?, ?, ?, ?)').run(sha256(id), start.state, start.nonce, start.codeVerifier, returnTo(c.req.query('return_to')), now() + TX_TTL * 1000);
    c.header('Set-Cookie', cookie(TX, id, TX_TTL));
    return c.redirect(start.url, 302);
  });
  app.get('/auth/oauth/callback', async (c) => {
    const id = readCookie(c, TX); c.header('Set-Cookie', cookie(TX, '', 0));
    const row = id ? (db.prepare('SELECT state, nonce, code_verifier, return_to, expires_at FROM auth_tx WHERE id_hash = ?').get(sha256(id)) as { state: string; nonce: string; code_verifier: string; return_to: string; expires_at: number } | undefined) : undefined;
    if (id) db.prepare('DELETE FROM auth_tx WHERE id_hash = ?').run(sha256(id));
    const bad = (why: string) => { console.error('callback refused:', why); return page(c, 400, 'Connexion refusée', 'La connexion n’a pas abouti. Recommencez depuis le deck. / The sign-in did not complete; start again from the deck.'); };
    if (!row || row.expires_at <= now()) return bad('no pending request');
    const stateParam = c.req.query('state') || '', code = c.req.query('code') || '', iss = c.req.query('iss');
    if (!stateParam || !safeEqual(stateParam, row.state)) return bad('state mismatch');
    if (iss !== undefined && iss !== oidc.issuer) return bad('issuer mismatch');
    if (c.req.query('error')) return c.redirect(row.return_to, 302);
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

  // ---------- /api: origin allowlist, CORS, x-review write guard ----------
  const api = new Hono();
  api.use('*', async (c, next) => {
    const origin = c.req.header('origin');
    if (origin !== undefined) {
      if (!origins.has(origin)) return c.json({ code: 'origin_forbidden', error: 'Origin not allowed' }, 403);
      c.header('Access-Control-Allow-Origin', origin); c.header('Access-Control-Allow-Credentials', 'true'); c.header('Vary', 'Origin');
      if (c.req.method === 'OPTIONS') { c.header('Access-Control-Allow-Methods', 'GET, POST'); c.header('Access-Control-Allow-Headers', 'content-type, x-review'); c.header('Access-Control-Max-Age', '600'); return c.body(null, 204); }
    }
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.header('x-review') !== '1') return c.json({ code: 'forbidden', error: 'Missing x-review header' }, 403);
    await next();
  });
  api.use('*', bodyLimit({ maxSize: 8 * 1024, onError: (c) => c.json({ code: 'too_large', error: 'Request body too large' }, 413) }));

  api.get('/me', (c) => {
    const u = sessionUser(c);
    return c.json({ user: u ? { admin: isAdmin(u) } : null, login: cfg.publicUrl + '/auth/login' });
  });
  api.post('/logout', async (c) => {
    const token = readCookie(c, SESSION); if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
    c.header('Set-Cookie', cookie(SESSION, '', 0));
    return c.json({ ok: true, url: await oidc.endSessionUrl(logoutDoneUri) });
  });

  // Dedicated rate limit for sync commands (per signed-in subject, 1-minute sliding window).
  const cmdTimes = new Map<string, number[]>();
  const checkAdmin = (c: Context): { ok: true; user: User } | { ok: false; res: Response } => {
    const u = sessionUser(c);
    if (!u) return { ok: false, res: c.json({ code: 'unauthenticated', error: 'Authentication required' }, 401) };
    if (!isAdmin(u)) return { ok: false, res: c.json({ code: 'forbidden', error: 'Admin access required' }, 403) };
    return { ok: true, user: u };
  };

  api.get('/sync/state', (c) => {
    const auth = checkAdmin(c);
    if (!auth.ok) return auth.res;
    return c.json(state);
  });

  api.get('/sync/stream', (c) => {
    const auth = checkAdmin(c);
    if (!auth.ok) return auth.res;
    if (subscribers.size >= maxClients) return c.json({ code: 'too_many_clients', error: 'Too many active streams' }, 503);

    let sub: Subscriber | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let closed = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      if (sub) { subscribers.delete(sub); sub = null; }
      c.req.raw.signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => { sub?.close(); };

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const push = (chunk: Uint8Array) => {
          if (closed) return;
          try { controller.enqueue(chunk); } catch { cleanup(); }
        };
        sub = {
          send: push,
          close() {
            if (closed) return;
            cleanup();
            try { controller.close(); } catch { /* already closed */ }
          },
        };
        subscribers.add(sub);
        c.req.raw.signal?.addEventListener('abort', onAbort, { once: true });
        push(sseState(state));
        if (pingMs > 0) {
          pingTimer = setInterval(() => push(SSE_PING), pingMs);
        }
      },
      cancel() { cleanup(); },
    });

    c.header('Content-Type', 'text/event-stream; charset=utf-8');
    c.header('Cache-Control', 'no-store');
    c.header('X-Accel-Buffering', 'no');
    return c.newResponse(stream, 200);
  });

  api.post('/sync/cmd', async (c) => {
    const auth = checkAdmin(c);
    if (!auth.ok) return auth.res;
    const t = now(), list = (cmdTimes.get(auth.user.sub) || []).filter((x) => x > t - 60000);
    if (list.length >= cfg.cmdsPerMinute) return c.json({ code: 'rate_limited', error: 'Too many commands, try again in a minute' }, 429);
    let raw: unknown;
    try { raw = await c.req.json(); } catch { return c.json({ code: 'invalid_json', error: 'Invalid JSON body' }, 400); }
    const parsed = parseCommand(raw);
    if (!parsed.ok) return c.json({ code: 'invalid_cmd', error: parsed.error }, 400);
    list.push(t); cmdTimes.set(auth.user.sub, list); if (cmdTimes.size > 500) cmdTimes.clear();
    state = { ...state, ...parsed.patch, rev: state.rev + 1 };
    broadcast(state);
    return c.json(state);
  });

  app.route('/api', api);
  app.notFound((c) => c.json({ code: 'not_found', error: 'Not found' }, 404));
  return { app, sweep, close, getState: () => ({ ...state }), subscriberCount: () => subscribers.size, callbackUri, logoutDoneUri, cookieNames: { session: SESSION, tx: TX } };
}
