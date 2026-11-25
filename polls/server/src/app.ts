// HTTP surface of the /dev/mtl 2026 live poll service (Hono):
//   /healthz                                               liveness + storage/S3 status
//   /auth/login, /auth/oauth/callback, /auth/logout/done   OIDC PKCE email-link sign-in (auth.sent-tech.ca, no WebAuthn required)
//   /api/me, /api/logout                                   session check (no PII returned) & sign-out
//   /api/polls/config                                      GET  active series, locales, questions
//   /api/polls/draft                                       GET/PUT 30-min participant draft
//   /api/polls/submit                                      POST complete or explicit partial subset (idempotent)
//   /api/polls/results                                     GET  public aggregates (< 5 masked, lowN < 120)
//   /api/polls/analysis                                    GET  public validated analysis dossier (LLM or rules fallback)
//   /api/polls/graph[?format=engram]                       GET  live weighted graph or NetworkX node-link Engram JSON
//   /api/polls/stream                                      GET  public SSE stream of live aggregates + analysis + 15 s ping
//   /api/polls/admin/{open,close,reset,purge,analysis}     POST admin controls (verified ADMIN_EMAILS or ADMIN_ANALYSIS_TOKEN)
//   /api/polls/admin/open-answers                          GET  admin-only scrubbed unlinkable open answers for post-event review
import crypto from 'node:crypto';
import { Hono } from 'hono';
import type { Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import {
  buildAggregateCatalog,
  buildRuleBasedAnalysis,
  runAnalysisPass,
  validateAndReinjectAnalysis,
} from './analysis.ts';
import type { PollAnalysisDossier } from './analysis.ts';
import {
  FORMAT_IDS,
  QUESTIONNAIRES,
  buildEngramGraph,
  buildLiveGraph,
  buildResults,
  getFormat,
  getScoredQuestions,
  getThemes,
  isDepthMode,
  isFormatId,
  isScopeMode,
  normalizeCompanyName,
  scrubOpenFeedback,
  validateAnswers,
  validateSelectedThemes,
} from './analytics.ts';
import type { DepthMode, EngramGraph, FormatId, LiveGraphPayload, PollResults, ScopeMode } from './analytics.ts';
import { DEFAULT_LLM_TIMEOUT_MS } from './llm-adapter.ts';
import type { LlmAdapter } from './llm-adapter.ts';
import { hmacSha256, randomToken, sha256 } from './oidc.ts';
import type { Oidc } from './oidc.ts';
import type { SnapshotStatus } from './s3.ts';
import type { PollStore, SessionRecord } from './storage.ts';

export type PollAppConfig = {
  publicUrl: string;           // e.g. https://polls.sent-tech.ca
  siteUrl: string;             // e.g. https://dev-mtl-keynote-2026.sent-tech.ca/
  siteOrigins: string[];       // allowed CORS / Origin allowlist
  emailHmacSecret: string;     // secret key for HMAC-SHA256 of participant emails (never logged)
  adminEmails: string[];       // verified IdP emails allowed to manage the poll
  adminAnalysisToken?: string; // optional short admin token for stage laptop POST /api/polls/admin/analysis
  llmAdapter?: LlmAdapter | null; // optional in-process LLM adapter (unset when stage laptop runs polls/analyst)
  analysisMinResponses?: number;  // periodic LLM analysis threshold while open, default 100
  analysisIntervalMs?: number;    // periodic LLM analysis cadence, default 60000 ms (0 disables timer)
  analysisTimeoutMs?: number;     // max LLM analysis timeout before fallback, default 60000 ms
  sessionTtlSec: number;       // default 1800 (30 min)
  adminSessionTtlSec?: number; // default 43200 (12 h)
  draftTtlSec?: number;        // default 1800 (30 min)
  writesPerMinute?: number;    // per authenticated session, default 60
  pingMs?: number;             // SSE keep-alive ping interval, default 15000 ms
  broadcastDebounceMs?: number;// SSE coalescing window under load, default 150 ms (0 for immediate)
  maxClients?: number;         // simultaneous SSE subscribers cap, default 200
  storageMode?: 'sqlite+s3' | 'sqlite-ephemeral' | 'memory';
  getSnapshotStatus?: () => SnapshotStatus;
  onPollClose?: () => Promise<void> | void;
  now?: () => number;
};

type Subscriber = { send: (chunk: Uint8Array) => void; close: () => void };

const TX_TTL_SEC = 600;
const enc = new TextEncoder();
const SSE_PING = enc.encode(': ping\n\n');
const esc = (t: string) =>
  t.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch] as string));
const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function createPollApp(cfg: PollAppConfig, deps: { store: PollStore; oidc: Oidc }) {
  const { store, oidc } = deps;
  const now = cfg.now || (() => Date.now());
  const sessionTtlSec = cfg.sessionTtlSec || 1800;
  const adminSessionTtlSec = cfg.adminSessionTtlSec ?? Math.max(sessionTtlSec, 12 * 3600);
  const draftTtlSec = cfg.draftTtlSec ?? 1800;
  const writesPerMinute = cfg.writesPerMinute ?? 60;
  const pingMs = cfg.pingMs ?? 15000;
  const broadcastDebounceMs = cfg.broadcastDebounceMs ?? 150;
  const maxClients = cfg.maxClients ?? 200;
  const adminAnalysisToken = (cfg.adminAnalysisToken || '').trim();
  const analysisMinResponses = cfg.analysisMinResponses ?? 100;
  const analysisIntervalMs = cfg.analysisIntervalMs ?? 60_000;
  const analysisTimeoutMs = cfg.analysisTimeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;

  const secure = cfg.publicUrl.startsWith('https://');
  const pre = secure ? '__Host-' : '';
  const SESSION = pre + 'kp_session';
  const TX = pre + 'kp_tx';
  const origins = new Set(cfg.siteOrigins);
  const callbackUri = cfg.publicUrl + '/auth/oauth/callback';
  const logoutDoneUri = cfg.publicUrl + '/auth/logout/done';
  const admins = new Set(cfg.adminEmails.map((e) => e.trim().toLowerCase()).filter(Boolean));

  // ---------- cookies & sessions ----------
  const cookie = (name: string, value: string, maxAge: number) =>
    `${name}=${value}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}; Max-Age=${maxAge}`;

  const readCookie = (c: Context, name: string) => {
    for (const part of (c.req.header('cookie') || '').split(';')) {
      const k = part.indexOf('=');
      if (k > 0 && part.slice(0, k).trim() === name) return part.slice(k + 1).trim();
    }
    return '';
  };

  const getSession = (c: Context): SessionRecord | null => {
    const token = readCookie(c, SESSION);
    if (!token) return null;
    return store.getSession(sha256(token), now());
  };

  const returnTo = (raw: string | undefined) => {
    try {
      const u = new URL(raw || '');
      if (origins.has(u.origin)) return u.toString();
    } catch {
      // ignore invalid URL
    }
    return cfg.siteUrl;
  };

  const page = (c: Context, status: 400 | 502, title: string, text: string) => {
    c.header(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    );
    return c.html(
      '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="robots" content="noindex">' +
        '<meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
        esc(title) +
        '</title><body style="font:16px/1.5 system-ui,sans-serif;margin:48px auto;max-width:560px;padding:0 20px">' +
        '<h1 style="font-size:20px">' +
        esc(title) +
        '</h1><p>' +
        esc(text) +
        '</p><p><a href="' +
        esc(cfg.siteUrl) +
        '">Retour au sondage / Back to the poll</a></p></body></html>',
      status
    );
  };

  // ---------- cached aggregates & SSE fan-out ----------
  let resultsVersion = -1;
  let graphVersion = -1;
  let engramVersion = -1;
  let cachedResults: PollResults | null = null;
  let cachedGraph: LiveGraphPayload | null = null;
  let cachedEngram: EngramGraph | null = null;

  const getResults = (): PollResults => {
    const v = store.getDataVersion();
    if (v !== resultsVersion || !cachedResults) {
      const formatId = store.getFormat();
      const status = store.getStatus();
      const submissions = store.listSubmissions(formatId);
      const funnel = store.getFunnelCounts();
      cachedResults = buildResults(formatId, status, v, submissions, funnel, now());
      resultsVersion = v;
    }
    return cachedResults;
  };
  const getLiveGraph = (): LiveGraphPayload => {
    const v = store.getDataVersion();
    if (v !== graphVersion || !cachedGraph) {
      const formatId = store.getFormat();
      const status = store.getStatus();
      const submissions = store.listSubmissions(formatId);
      cachedGraph = buildLiveGraph(formatId, status, v, submissions);
      graphVersion = v;
    }
    return cachedGraph;
  };
  const getEngramGraph = (): EngramGraph => {
    const v = store.getDataVersion();
    if (v !== engramVersion || !cachedEngram) {
      const formatId = store.getFormat();
      const submissions = store.listSubmissions(formatId);
      cachedEngram = buildEngramGraph(formatId, submissions, now());
      engramVersion = v;
    }
    return cachedEngram;
  };

  const sseSnapshotFrame = () => {
    const results = getResults();
    const graph = getLiveGraph();
    const analysis = store.getAnalysis();
    return enc.encode(
      'event: snapshot\ndata: ' +
        JSON.stringify({
          rev: results.rev,
          status: results.status,
          results,
          graph,
          analysis,
        }) +
        '\n\n'
    );
  };

  const subscribers = new Set<Subscriber>();
  let broadcastTimer: ReturnType<typeof setTimeout> | null = null;

  const pushBroadcastNow = () => {
    if (broadcastTimer) {
      clearTimeout(broadcastTimer);
      broadcastTimer = null;
    }
    if (subscribers.size === 0) return;
    const frame = sseSnapshotFrame();
    for (const sub of [...subscribers]) sub.send(frame);
  };

  const scheduleBroadcast = (immediate = false) => {
    if (subscribers.size === 0) return;
    if (immediate || broadcastDebounceMs <= 0) {
      pushBroadcastNow();
      return;
    }
    if (!broadcastTimer) {
      broadcastTimer = setTimeout(pushBroadcastNow, broadcastDebounceMs);
    }
  };

  // ---------- periodic & close-triggered LLM analysis (when in-process adapter is configured) ----------
  let lastValidLlm: PollAnalysisDossier | null = null;
  let lastAnalyzedRev = -1;
  let lastPeriodicAt = 0;
  let analysisInFlight: Promise<PollAnalysisDossier> | null = null;

  const initSaved = store.getAnalysis();
  if (initSaved && initSaved.source === 'llm') {
    lastValidLlm = initSaved;
    lastAnalyzedRev = initSaved.rev;
  }

  const triggerAnalysis = async (why: 'periodic' | 'close'): Promise<PollAnalysisDossier> => {
    if (analysisInFlight) return analysisInFlight;
    const task = (async () => {
      const results = getResults();
      const res = await runAnalysisPass(results, cfg.llmAdapter ?? null, {
        timeoutMs: analysisTimeoutMs,
        lastValid: lastValidLlm,
        nowIso: new Date(now()).toISOString(),
      });
      if (!res.usedFallback && res.dossier.source === 'llm') {
        lastValidLlm = res.dossier;
      }
      lastAnalyzedRev = results.rev;
      if (why === 'periodic') lastPeriodicAt = now();
      store.setAnalysis(res.dossier);
      scheduleBroadcast(true);
      return res.dossier;
    })();
    analysisInFlight = task;
    try {
      return await task;
    } finally {
      if (analysisInFlight === task) analysisInFlight = null;
    }
  };

  const runPeriodicAnalysisIfDue = async (): Promise<PollAnalysisDossier | null> => {
    if (!cfg.llmAdapter) return null;
    if (store.getStatus() !== 'open') return null;
    const results = getResults();
    if (results.funnel.submitted < analysisMinResponses) return null;
    if (results.rev === lastAnalyzedRev) return null;
    const t = now();
    if (lastPeriodicAt > 0 && t - lastPeriodicAt < analysisIntervalMs) return null;
    return triggerAnalysis('periodic');
  };

  let periodicAnalysisTimer: ReturnType<typeof setInterval> | null = null;
  if (cfg.llmAdapter && analysisIntervalMs > 0) {
    periodicAnalysisTimer = setInterval(() => {
      void runPeriodicAnalysisIfDue().catch((e) => {
        console.error('periodic analysis failed:', e instanceof Error ? e.message : e);
      });
    }, Math.min(analysisIntervalMs, 15_000));
    periodicAnalysisTimer.unref?.();
  }

  const close = () => {
    if (broadcastTimer) {
      clearTimeout(broadcastTimer);
      broadcastTimer = null;
    }
    if (periodicAnalysisTimer) {
      clearInterval(periodicAnalysisTimer);
      periodicAnalysisTimer = null;
    }
    for (const sub of [...subscribers]) sub.close();
  };

  // ---------- per-session write rate limiter ----------
  const writeTimes = new Map<string, number[]>();
  const checkWriteRate = (key: string): boolean => {
    const t = now();
    const list = (writeTimes.get(key) || []).filter((x) => x > t - 60000);
    if (list.length >= writesPerMinute) return false;
    list.push(t);
    writeTimes.set(key, list);
    if (writeTimes.size > 4000) writeTimes.clear();
    return true;
  };

  // ---------- HTTP routes ----------
  const app = new Hono();
  app.use('*', async (c, next) => {
    await next();
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'no-referrer');
  });
  app.onError((e, c) => {
    console.error('error', c.req.method, new URL(c.req.url).pathname, e instanceof Error ? e.message : e);
    return c.json({ code: 'internal_error', error: 'Internal error' }, 500);
  });

  app.get('/healthz', (c) => {
    const s3 = cfg.getSnapshotStatus ? cfg.getSnapshotStatus() : { enabled: false, lastUploadAt: null, lastVersion: -1, lastError: null };
    const results = getResults();
    return c.json({
      ok: true,
      storage: cfg.storageMode || (s3.enabled ? 'sqlite+s3' : 'sqlite-ephemeral'),
      s3,
      format: results.format.id,
      status: results.status,
      submitted: results.funnel.submitted,
    });
  });

  app.get('/', (c) => c.redirect(cfg.siteUrl, 302));

  // ---------- OIDC email-link sign-in (auth.sent-tech.ca, no WebAuthn required) ----------
  app.get('/auth/login', async (c) => {
    const rawHint = (c.req.query('login_hint') || '').trim();
    const loginHint =
      rawHint.length > 0 && rawHint.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawHint)
        ? rawHint
        : undefined;
    let start;
    try {
      start = await oidc.start({ loginHint });
    } catch (e) {
      console.error('login: IdP unreachable:', e instanceof Error ? e.message : e);
      return page(
        c,
        502,
        'Connexion indisponible',
        'Le service de connexion ne répond pas. Réessayez dans un instant. / The sign-in service is not answering.'
      );
    }
    const id = randomToken();
    store.saveAuthTx(sha256(id), {
      state: start.state,
      nonce: start.nonce,
      codeVerifier: start.codeVerifier,
      returnTo: returnTo(c.req.query('return_to')),
      expiresAt: now() + TX_TTL_SEC * 1000,
    });
    c.header('Set-Cookie', cookie(TX, id, TX_TTL_SEC));
    return c.redirect(start.url, 302);
  });

  app.get('/auth/oauth/callback', async (c) => {
    const id = readCookie(c, TX);
    c.header('Set-Cookie', cookie(TX, '', 0));
    const row = id ? store.consumeAuthTx(sha256(id)) : null;
    const bad = (why: string) => {
      console.error('callback refused:', why);
      return page(
        c,
        400,
        'Connexion refusée',
        'La connexion n’a pas abouti. Recommencez depuis le sondage. / The sign-in did not complete; start again from the poll.'
      );
    };
    if (!row || row.expiresAt <= now()) return bad('no pending request');
    const stateParam = c.req.query('state') || '';
    const code = c.req.query('code') || '';
    const iss = c.req.query('iss');
    if (!stateParam || !safeEqual(stateParam, row.state)) return bad('state mismatch');
    if (iss !== undefined && iss !== oidc.issuer) return bad('issuer mismatch');
    if (c.req.query('error')) return c.redirect(row.returnTo, 302);
    if (!code) return bad('no code');

    let who;
    try {
      who = await oidc.finish(code, row.codeVerifier, row.nonce);
    } catch (e) {
      return bad(e instanceof Error ? e.message : String(e));
    }
    if (!who.email || !who.emailVerified) {
      return bad('unverified email');
    }

    const normalizedEmail = who.email.trim().toLowerCase();
    const emailHmac = hmacSha256(cfg.emailHmacSecret, normalizedEmail);
    const isAdmin = admins.has(normalizedEmail);
    const t = now();
    const ttlSec = isAdmin ? adminSessionTtlSec : sessionTtlSec;

    store.recordEnrollment(emailHmac, t, draftTtlSec * 1000);
    const token = randomToken();
    store.createSession(sha256(token), {
      emailHmac,
      isAdmin,
      createdAt: t,
      expiresAt: t + ttlSec * 1000,
    });
    c.header('Set-Cookie', cookie(SESSION, token, ttlSec), { append: true });
    return c.redirect(row.returnTo, 302);
  });

  app.get('/auth/logout/done', (c) => c.redirect(cfg.siteUrl, 302));

  // ---------- /api: origin allowlist, CORS, CSRF header guard ----------
  const api = new Hono();
  api.use('*', async (c, next) => {
    const origin = c.req.header('origin');
    if (origin !== undefined) {
      if (!origins.has(origin)) {
        return c.json({ code: 'origin_forbidden', error: 'Origin not allowed' }, 403);
      }
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Access-Control-Allow-Credentials', 'true');
      c.header('Vary', 'Origin');
      if (c.req.method === 'OPTIONS') {
        c.header('Access-Control-Allow-Methods', 'GET, POST, PUT');
        c.header('Access-Control-Allow-Headers', 'content-type, x-review, x-poll');
        c.header('Access-Control-Max-Age', '600');
        return c.body(null, 204);
      }
    }
    if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
      const hasGuard = c.req.header('x-review') === '1' || c.req.header('x-poll') === '1';
      if (!hasGuard) {
        return c.json({ code: 'forbidden', error: 'Missing x-review header' }, 403);
      }
    }
    await next();
  });
  api.use(
    '*',
    bodyLimit({
      maxSize: 32 * 1024,
      onError: (c) => c.json({ code: 'too_large', error: 'Request body too large' }, 413),
    })
  );

  const requireSession = (c: Context): { ok: true; session: SessionRecord } | { ok: false; res: Response } => {
    const session = getSession(c);
    if (!session) {
      return { ok: false, res: c.json({ code: 'unauthenticated', error: 'Authentication required' }, 401) };
    }
    return { ok: true, session };
  };

  const requireAdmin = (c: Context): { ok: true; session: SessionRecord } | { ok: false; res: Response } => {
    const auth = requireSession(c);
    if (!auth.ok) return auth;
    if (!auth.session.isAdmin) {
      return { ok: false, res: c.json({ code: 'forbidden', error: 'Admin access required' }, 403) };
    }
    return auth;
  };

  const requireAdminOrAnalysisToken = (c: Context): { ok: true } | { ok: false; res: Response } => {
    const session = getSession(c);
    if (session) {
      if (session.isAdmin) return { ok: true };
      return { ok: false, res: c.json({ code: 'forbidden', error: 'Admin access required' }, 403) };
    }
    if (adminAnalysisToken) {
      const authHeader = (c.req.header('authorization') || '').trim();
      const bearer = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
      const alt = (c.req.header('x-admin-token') || '').trim();
      const candidate = bearer || alt;
      if (candidate && safeEqual(candidate, adminAnalysisToken)) {
        return { ok: true };
      }
      if (candidate) {
        return { ok: false, res: c.json({ code: 'forbidden', error: 'Invalid admin token' }, 403) };
      }
    }
    return { ok: false, res: c.json({ code: 'unauthenticated', error: 'Authentication required' }, 401) };
  };

  // ---------- session endpoints ----------
  api.get('/me', (c) => {
    const s = getSession(c);
    if (!s) {
      return c.json({
        authenticated: false,
        admin: false,
        expiresAt: null,
        hasDraft: false,
        submitted: false,
        login: cfg.publicUrl + '/auth/login',
      });
    }
    const draft = store.getDraft(s.emailHmac, now());
    const submitted = store.hasSubmitted(s.emailHmac);
    return c.json({
      authenticated: true,
      admin: s.isAdmin,
      expiresAt: s.expiresAt,
      hasDraft: Boolean(draft),
      submitted,
      login: cfg.publicUrl + '/auth/login',
    });
  });

  api.post('/logout', async (c) => {
    const token = readCookie(c, SESSION);
    if (token) store.deleteSession(sha256(token));
    c.header('Set-Cookie', cookie(SESSION, '', 0));
    return c.json({ ok: true, url: await oidc.endSessionUrl(logoutDoneUri) });
  });

  // ---------- public poll configuration ----------
  api.get('/polls/config', (c) => {
    const formatId = store.getFormat();
    const fmt = getFormat(formatId);
    return c.json({
      schema: QUESTIONNAIRES.schema,
      event: QUESTIONNAIRES.event,
      format: {
        id: fmt.id,
        name: fmt.name,
        estimatedSeconds: fmt.estimatedSeconds,
      },
      entry: QUESTIONNAIRES.entry,
      themes: getThemes(),
      availableFormats: FORMAT_IDS,
      locales: QUESTIONNAIRES.locales,
      defaultLocale: QUESTIONNAIRES.defaultLocale,
      status: store.getStatus(),
      rules: {
        draftWindowMinutes: Math.round(draftTtlSec / 60),
        minCellSize: 5,
        minTypeSize: 10,
        lowNThreshold: 120,
        anonymous: true,
        oneQuestionnaire: true,
        companyNameDisplay: 'never',
        openTextDisplay: 'count_only_live',
      },
      questions: fmt.questions,
      loginUrl: cfg.publicUrl + '/auth/login',
    });
  });

  // ---------- participant 30-min draft ----------
  api.get('/polls/draft', (c) => {
    const auth = requireSession(c);
    if (!auth.ok) return auth.res;
    const t = now();
    const formatId = store.getFormat();
    const draft = store.getDraft(auth.session.emailHmac, t);
    const submitted = store.hasSubmitted(auth.session.emailHmac);
    return c.json({
      format: formatId,
      status: store.getStatus(),
      submitted,
      sessionExpiresAt: auth.session.expiresAt,
      draft: draft && draft.formatId === formatId ? draft : null,
    });
  });

  api.put('/polls/draft', async (c) => {
    const auth = requireSession(c);
    if (!auth.ok) return auth.res;
    if (!checkWriteRate(auth.session.emailHmac)) {
      return c.json({ code: 'rate_limited', error: 'Too many requests, try again shortly' }, 429);
    }
    if (store.getStatus() === 'closed') {
      return c.json({ code: 'poll_closed', error: 'Poll is closed' }, 409);
    }
    if (store.hasSubmitted(auth.session.emailHmac)) {
      return c.json({ code: 'already_submitted', error: 'Response already submitted' }, 409);
    }

    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ code: 'invalid_json', error: 'Invalid JSON body' }, 400);
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return c.json({ code: 'invalid_body', error: 'Body must be a JSON object' }, 400);
    }
    const body = raw as Record<string, unknown>;
    const formatId = store.getFormat();
    const scored = getScoredQuestions(formatId);

    let defaultScope: ScopeMode | null = null;
    if (body.defaultScope !== undefined && body.defaultScope !== null && body.defaultScope !== '') {
      if (!isScopeMode(body.defaultScope)) {
        return c.json({ code: 'invalid_scope', error: 'defaultScope must be enterprise, personal or both' }, 400);
      }
      defaultScope = body.defaultScope;
    }

    let depthMode: DepthMode = 'fast';
    if (body.depthMode !== undefined && body.depthMode !== null && body.depthMode !== '') {
      if (!isDepthMode(body.depthMode)) {
        return c.json({ code: 'invalid_depth', error: 'depthMode must be fast or deep' }, 400);
      }
      depthMode = body.depthMode;
    }

    const themesCheck = validateSelectedThemes(body.selectedThemes);
    if (!themesCheck.ok) {
      return c.json({ code: 'invalid_themes', error: themesCheck.error }, 400);
    }

    const validated = validateAnswers(formatId, body.answers ?? {}, {
      allowEmpty: true,
      defaultScope: defaultScope ?? 'enterprise',
      depthMode,
      selectedThemes: themesCheck.themes,
    });
    if (!validated.ok) return c.json({ code: 'invalid_answers', error: validated.error }, 400);

    const qIndexRaw = body.qIndex ?? 0;
    if (typeof qIndexRaw !== 'number' || !Number.isInteger(qIndexRaw) || qIndexRaw < 0 || qIndexRaw > scored.length) {
      return c.json({ code: 'invalid_qindex', error: 'Invalid qIndex' }, 400);
    }

    let companyName: string | null | undefined = undefined;
    if ('companyName' in body) {
      const comp = normalizeCompanyName(body.companyName);
      if (!comp.ok) return c.json({ code: 'invalid_company', error: comp.error }, 400);
      companyName = comp.value;
    }

    const draft = store.saveDraft(auth.session.emailHmac, {
      formatId,
      defaultScope,
      depthMode,
      selectedThemes: themesCheck.themes,
      answers: validated.answers,
      qIndex: qIndexRaw,
      companyName,
      nowMs: now(),
      ttlMs: draftTtlSec * 1000,
    });

    return c.json({
      ok: true,
      answeredCount: validated.answeredCount,
      totalQuestions: validated.expectedCount,
      draft,
    });
  });

  // ---------- participant submit (complete or explicit partial subset, idempotent) ----------
  api.post('/polls/submit', async (c) => {
    const auth = requireSession(c);
    if (!auth.ok) return auth.res;
    if (!checkWriteRate(auth.session.emailHmac)) {
      return c.json({ code: 'rate_limited', error: 'Too many requests, try again shortly' }, 429);
    }
    if (store.getStatus() === 'closed') {
      return c.json({ code: 'poll_closed', error: 'Poll is closed' }, 409);
    }

    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ code: 'invalid_json', error: 'Invalid JSON body' }, 400);
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return c.json({ code: 'invalid_body', error: 'Body must be a JSON object' }, 400);
    }
    const body = raw as Record<string, unknown>;
    const formatId = store.getFormat();

    let defaultScope: ScopeMode = 'enterprise';
    if (body.defaultScope !== undefined && body.defaultScope !== null && body.defaultScope !== '') {
      if (!isScopeMode(body.defaultScope)) {
        return c.json({ code: 'invalid_scope', error: 'defaultScope must be enterprise, personal or both' }, 400);
      }
      defaultScope = body.defaultScope;
    }

    let depthMode: DepthMode = 'fast';
    if (body.depthMode !== undefined && body.depthMode !== null && body.depthMode !== '') {
      if (!isDepthMode(body.depthMode)) {
        return c.json({ code: 'invalid_depth', error: 'depthMode must be fast or deep' }, 400);
      }
      depthMode = body.depthMode;
    }

    const themesCheck = validateSelectedThemes(body.selectedThemes);
    if (!themesCheck.ok) {
      return c.json({ code: 'invalid_themes', error: themesCheck.error }, 400);
    }

    const validated = validateAnswers(formatId, body.answers, {
      allowEmpty: false,
      defaultScope,
      depthMode,
      selectedThemes: themesCheck.themes,
    });
    if (!validated.ok) return c.json({ code: 'invalid_answers', error: validated.error }, 400);

    const partial = body.partial === true;
    if (!partial && !validated.isComplete) {
      return c.json(
        {
          code: 'incomplete_submission',
          error: 'All questions must be answered unless partial: true is explicitly requested',
        },
        400
      );
    }

    let companyName: string | null | undefined = undefined;
    if ('companyName' in body) {
      const comp = normalizeCompanyName(body.companyName);
      if (!comp.ok) return c.json({ code: 'invalid_company', error: comp.error }, 400);
      companyName = comp.value;
    }

    const t = now();
    const companyForScrub = companyName ?? store.getDraftCompanyName(auth.session.emailHmac, t);
    const answersObj =
      body.answers && typeof body.answers === 'object' && !Array.isArray(body.answers)
        ? (body.answers as Record<string, unknown>)
        : null;
    const rawOpenFeedback =
      'openFeedback' in body
        ? body.openFeedback
        : answersObj && 'open_feedback' in answersObj
          ? answersObj.open_feedback
          : undefined;
    let openFeedbackClean: string | null = null;
    if (rawOpenFeedback !== undefined) {
      const scrubbed = scrubOpenFeedback(rawOpenFeedback, companyForScrub);
      if (!scrubbed.ok) return c.json({ code: 'invalid_open_feedback', error: scrubbed.error }, 400);
      openFeedbackClean = scrubbed.value;
    }

    const res = store.submit({
      emailHmac: auth.session.emailHmac,
      formatId,
      respondentType: validated.respondentType,
      defaultScope,
      depthMode,
      selectedThemes: themesCheck.themes,
      answers: validated.answers,
      isComplete: validated.isComplete,
      answeredCount: validated.answeredCount,
      companyName,
      openFeedbackClean,
      nowMs: t,
    });

    if (!res.alreadySubmitted) {
      scheduleBroadcast(false);
    }

    return c.json({
      ok: true,
      alreadySubmitted: res.alreadySubmitted,
      complete: res.isComplete,
      answeredCount: res.answeredCount,
      totalQuestions: validated.expectedCount,
    });
  });

  // ---------- public live aggregates, analysis & graph ----------
  api.get('/polls/results', (c) => c.json(getResults()));

  api.get('/polls/analysis', (c) => {
    const results = getResults();
    return c.json({
      analysis: store.getAnalysis(),
      status: results.status,
      rev: results.rev,
      submitted: results.funnel.submitted,
    });
  });

  api.get('/polls/graph', (c) => {
    if (c.req.query('format') === 'engram') {
      return c.json(getEngramGraph());
    }
    return c.json(getLiveGraph());
  });

  api.get('/polls/stream', (c) => {
    if (subscribers.size >= maxClients) {
      return c.json({ code: 'too_many_clients', error: 'Too many active streams' }, 503);
    }
    let sub: Subscriber | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let closed = false;
    const cleanup = () => {
      if (closed) return;
      closed = true;
      if (pingTimer) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (sub) {
        subscribers.delete(sub);
        sub = null;
      }
      c.req.raw.signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      sub?.close();
    };

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const push = (chunk: Uint8Array) => {
          if (closed) return;
          try {
            controller.enqueue(chunk);
          } catch {
            cleanup();
          }
        };
        sub = {
          send: push,
          close() {
            if (closed) return;
            cleanup();
            try {
              controller.close();
            } catch {
              // already closed
            }
          },
        };
        subscribers.add(sub);
        c.req.raw.signal?.addEventListener('abort', onAbort, { once: true });
        push(sseSnapshotFrame());
        if (pingMs > 0) {
          pingTimer = setInterval(() => push(SSE_PING), pingMs);
        }
      },
      cancel() {
        cleanup();
      },
    });

    c.header('Content-Type', 'text/event-stream; charset=utf-8');
    c.header('Cache-Control', 'no-store');
    c.header('X-Accel-Buffering', 'no');
    return c.newResponse(stream, 200);
  });

  // ---------- admin endpoints ----------
  api.get('/polls/admin/open-answers', (c) => {
    const auth = requireAdmin(c);
    if (!auth.ok) return auth.res;
    const formatId = store.getFormat();
    const rows = store.listOpenFeedback(formatId);
    return c.json({
      format: formatId,
      status: store.getStatus(),
      count: rows.length,
      minSynthesisThreshold: 15,
      items: rows.map((r) => ({
        id: r.feedbackId,
        text: r.textClean,
        createdAt: new Date(r.createdAt).toISOString(),
      })),
    });
  });

  api.post('/polls/admin/open', (c) => {
    const auth = requireAdmin(c);
    if (!auth.ok) return auth.res;
    store.setStatus('open', now());
    scheduleBroadcast(true);
    return c.json({ ok: true, status: 'open', rev: store.getDataVersion() });
  });

  api.post('/polls/admin/close', async (c) => {
    const auth = requireAdmin(c);
    if (!auth.ok) return auth.res;
    store.setStatus('closed', now());
    if (cfg.llmAdapter) {
      await triggerAnalysis('close');
    } else {
      const existing = store.getAnalysis();
      if (!existing || existing.formatId !== store.getFormat() || existing.source !== 'llm') {
        const fallback = buildRuleBasedAnalysis(getResults(), {
          nowIso: new Date(now()).toISOString(),
          fallbackReason: 'awaiting_stage_analyst',
        });
        store.setAnalysis(fallback);
      }
      scheduleBroadcast(true);
    }
    if (cfg.onPollClose) {
      try {
        await cfg.onPollClose();
      } catch (e) {
        console.error('onPollClose hook failed:', e instanceof Error ? e.message : e);
      }
    }
    return c.json({
      ok: true,
      status: 'closed',
      rev: store.getDataVersion(),
      analysis: store.getAnalysis(),
    });
  });

  api.post('/polls/admin/analysis', async (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    let raw: unknown;
    try {
      raw = await c.req.json();
    } catch {
      return c.json({ code: 'invalid_json', error: 'Invalid JSON body' }, 400);
    }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return c.json({ code: 'invalid_body', error: 'Body must be a JSON object' }, 400);
    }
    const body = raw as Record<string, unknown>;
    const results = getResults();
    const nowIso = new Date(now()).toISOString();

    if (body.source === 'rules-fallback' || body.mode === 'fallback') {
      const reason = typeof body.fallbackReason === 'string' ? body.fallbackReason.slice(0, 180) : 'requested_fallback';
      const fallback = buildRuleBasedAnalysis(results, { nowIso, fallbackReason: reason });
      store.setAnalysis(fallback);
      scheduleBroadcast(true);
      return c.json({ ok: true, analysis: fallback });
    }

    if (body.rawModelOutput !== undefined) {
      const catalog = buildAggregateCatalog(results);
      const model = typeof body.model === 'string' && body.model.trim() ? body.model.trim().slice(0, 80) : 'unknown-model';
      const provider =
        typeof body.provider === 'string' && body.provider.trim() ? body.provider.trim().slice(0, 80) : 'stage-analyst';
      const usageRaw = body.usage as { inputTokens?: unknown; outputTokens?: unknown } | undefined;
      const usage =
        usageRaw && typeof usageRaw === 'object'
          ? {
              inputTokens: typeof usageRaw.inputTokens === 'number' ? usageRaw.inputTokens : undefined,
              outputTokens: typeof usageRaw.outputTokens === 'number' ? usageRaw.outputTokens : undefined,
            }
          : undefined;
      const checked = validateAndReinjectAnalysis(body.rawModelOutput, catalog, {
        source: 'llm',
        model,
        provider,
        generatedAt: nowIso,
        usage,
      });
      if (!checked.ok) {
        return c.json({ code: 'invalid_analysis', error: checked.reason }, 422);
      }
      lastValidLlm = checked.dossier;
      lastAnalyzedRev = results.rev;
      store.setAnalysis(checked.dossier);
      scheduleBroadcast(true);
      return c.json({ ok: true, analysis: checked.dossier });
    }

    return c.json(
      { code: 'invalid_body', error: 'Provide rawModelOutput (for server-side reinjection) or source: "rules-fallback"' },
      400
    );
  });

  api.post('/polls/admin/reset', async (c) => {
    const auth = requireAdmin(c);
    if (!auth.ok) return auth.res;
    let nextFormat: FormatId | undefined;
    try {
      const text = await c.req.text();
      if (text.trim()) {
        const parsed = JSON.parse(text) as { format?: unknown };
        if (parsed.format !== undefined) {
          if (!isFormatId(parsed.format)) {
            return c.json({ code: 'invalid_format', error: 'Format must be v2' }, 400);
          }
          nextFormat = 'v2';
        }
      }
    } catch {
      return c.json({ code: 'invalid_json', error: 'Invalid JSON body' }, 400);
    }
    store.reset({ formatId: nextFormat, nowMs: now() });
    lastValidLlm = null;
    lastAnalyzedRev = -1;
    lastPeriodicAt = 0;
    scheduleBroadcast(true);
    return c.json({
      ok: true,
      status: store.getStatus(),
      format: store.getFormat(),
      rev: store.getDataVersion(),
    });
  });

  api.post('/polls/admin/purge', async (c) => {
    const auth = requireAdmin(c);
    if (!auth.ok) return auth.res;
    let includeCompanies = false;
    let includeOpenAnswers = false;
    try {
      const text = await c.req.text();
      if (text.trim()) {
        const parsed = JSON.parse(text) as { includeCompanies?: unknown; includeOpenAnswers?: unknown };
        includeCompanies = parsed.includeCompanies === true;
        includeOpenAnswers = parsed.includeOpenAnswers === true;
      }
    } catch {
      return c.json({ code: 'invalid_json', error: 'Invalid JSON body' }, 400);
    }
    const purged = store.purgeEmails({ includeCompanies, includeOpenAnswers, nowMs: now() });
    scheduleBroadcast(true);
    return c.json({ ok: true, purged });
  });

  app.route('/api', api);
  app.notFound((c) => c.json({ code: 'not_found', error: 'Not found' }, 404));

  return {
    app,
    sweep: () => store.sweepExpired(now()),
    close,
    getResults,
    getAnalysis: () => store.getAnalysis(),
    triggerAnalysis,
    runPeriodicAnalysisIfDue,
    getLiveGraph,
    getEngramGraph,
    subscriberCount: () => subscribers.size,
    callbackUri,
    logoutDoneUri,
    cookieNames: { session: SESSION, tx: TX },
  };
}
