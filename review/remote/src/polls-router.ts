// Hono sub-router for /api/polls/* mounted inside the existing keynote-feedbacks service (review/remote/src/app.ts).
// Reuses feedbacks' OIDC session (__Host-kc_session), verified ADMIN_EMAILS, Origin/CORS/x-review guards, and SQLite DB.
// Uses a dedicated per-user rate limit for poll writes and persists Engram v2 snapshots in polls_engram_snapshots (no S3).
import crypto from 'node:crypto';
import { Hono } from 'hono';
import type { Context } from 'hono';
import {
  buildAggregateCatalog,
  buildRuleBasedAnalysis,
  runAnalysisPass,
  validateAndReinjectAnalysis,
} from '../../../polls/server/src/analysis.ts';
import type { PollAnalysisDossier } from '../../../polls/server/src/analysis.ts';
import {
  FORMAT_IDS,
  QUESTIONNAIRES,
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
} from '../../../polls/server/src/analytics.ts';
import type { DepthMode, FormatId, LiveGraphPayload, PollResults, ScopeMode } from '../../../polls/server/src/analytics.ts';
import { DEFAULT_LLM_TIMEOUT_MS } from '../../../polls/server/src/llm-adapter.ts';
import type { LlmAdapter } from '../../../polls/server/src/llm-adapter.ts';
import { buildRemoteEngramGraph } from './engram.ts';
import type { RemoteEngramGraph } from './engram.ts';
import { hmacSha256 } from './oidc.ts';
import type { SharedSqlitePollStore } from './polls-store.ts';

export type PollAuthSession = {
  sub: string;
  email: string | null;
  emailVerified: boolean;
  isAdmin: boolean;
  createdAt: number;
  expiresAt: number;
};

export type PollsRouterConfig = {
  publicUrl: string;
  emailHmacSecret: string;
  adminAnalysisToken?: string;
  llmAdapter?: LlmAdapter | null;
  analysisMinResponses?: number;
  analysisIntervalMs?: number;
  analysisTimeoutMs?: number;
  draftTtlSec?: number;
  writesPerMinute?: number;
  pingMs?: number;
  broadcastDebounceMs?: number;
  maxClients?: number;
  now?: () => number;
};

type Subscriber = { send: (chunk: Uint8Array) => void; close: () => void };

const enc = new TextEncoder();
const SSE_PING = enc.encode(': ping\n\n');
const safeEqual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function createPollsRouter(
  cfg: PollsRouterConfig,
  deps: { store: SharedSqlitePollStore; getSession: (c: Context) => PollAuthSession | null }
) {
  const { store, getSession } = deps;
  const now = cfg.now || (() => Date.now());
  const draftTtlSec = cfg.draftTtlSec ?? 1800;
  const writesPerMinute = cfg.writesPerMinute ?? 60;
  const pingMs = cfg.pingMs ?? 15000;
  const broadcastDebounceMs = cfg.broadcastDebounceMs ?? 150;
  const maxClients = cfg.maxClients ?? 200;
  const adminAnalysisToken = (cfg.adminAnalysisToken || '').trim();
  const analysisMinResponses = cfg.analysisMinResponses ?? 100;
  const analysisIntervalMs = cfg.analysisIntervalMs ?? 60_000;
  const analysisTimeoutMs = cfg.analysisTimeoutMs ?? DEFAULT_LLM_TIMEOUT_MS;

  const emailHmacOf = (email: string) => hmacSha256(cfg.emailHmacSecret, email.trim().toLowerCase());

  // ---------- cached aggregates & DB-backed Engram snapshots ----------
  let resultsVersion = -1;
  let graphVersion = -1;
  let engramVersion = -1;
  let engramFullVersion = -1;
  let cachedResults: PollResults | null = null;
  let cachedGraph: LiveGraphPayload | null = null;
  let cachedEngram: RemoteEngramGraph | null = null;
  let cachedEngramFull: RemoteEngramGraph | null = null;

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

  const getEngramGraph = (opts: { persist?: boolean; isFinal?: boolean; full?: boolean } = {}): RemoteEngramGraph => {
    const full = opts.full === true;
    const persist = !full && opts.persist !== false;
    const v = store.getDataVersion();
    const formatId = store.getFormat();
    const isFinal = opts.isFinal ?? store.getStatus() === 'closed';

    if (full) {
      if (v === engramFullVersion && cachedEngramFull) {
        return cachedEngramFull;
      }
      const submissions = store.listSubmissions(formatId);
      const graph = buildRemoteEngramGraph(formatId, submissions, { full: true, nowMs: now() });
      cachedEngramFull = graph;
      engramFullVersion = v;
      return graph;
    }

    if (v === engramVersion && cachedEngram && !opts.isFinal) {
      return cachedEngram;
    }

    const stored = store.getEngramSnapshot(formatId, v);
    if (stored && stored.graph.graph?.export_mode === 'filtered' && (!opts.isFinal || stored.isFinal)) {
      cachedEngram = stored.graph;
      engramVersion = v;
      return stored.graph;
    }

    const submissions = store.listSubmissions(formatId);
    const graph = buildRemoteEngramGraph(formatId, submissions, { full: false, nowMs: now() });
    if (persist) {
      store.saveEngramSnapshot(formatId, v, graph, { isFinal, nowMs: now() });
    }
    cachedEngram = graph;
    engramVersion = v;
    return graph;
  };

  // ---------- SSE fan-out ----------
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

  // ---------- periodic & close-triggered LLM analysis ----------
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

  // ---------- dedicated per-user poll write rate limiter ----------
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

  // ---------- auth helpers ----------
  const requireParticipant = (
    c: Context
  ): { ok: true; session: PollAuthSession; emailHmac: string } | { ok: false; res: Response } => {
    const session = getSession(c);
    if (!session) {
      return { ok: false, res: c.json({ code: 'unauthenticated', error: 'Authentication required' }, 401) };
    }
    if (!session.email || !session.emailVerified) {
      return {
        ok: false,
        res: c.json({ code: 'email_unverified', error: 'A verified e-mail is required to participate in the poll' }, 403),
      };
    }
    return { ok: true, session, emailHmac: emailHmacOf(session.email) };
  };

  const requireAdmin = (c: Context): { ok: true; session: PollAuthSession } | { ok: false; res: Response } => {
    const session = getSession(c);
    if (!session) {
      return { ok: false, res: c.json({ code: 'unauthenticated', error: 'Authentication required' }, 401) };
    }
    if (!session.isAdmin) {
      return { ok: false, res: c.json({ code: 'forbidden', error: 'Admin access required' }, 403) };
    }
    return { ok: true, session };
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

  // ---------- routes mounted under /api/polls ----------
  const router = new Hono();

  // Poll-specific session state (never returns e-mail, name, or sub)
  router.get('/me', (c) => {
    const s = getSession(c);
    if (!s || !s.email || !s.emailVerified) {
      return c.json({
        authenticated: false,
        emailVerified: false,
        admin: false,
        expiresAt: null,
        hasDraft: false,
        submitted: false,
        login: cfg.publicUrl + '/auth/login',
      });
    }
    const emailHmac = emailHmacOf(s.email);
    const t = now();
    const draft = store.getDraft(emailHmac, t);
    const submitted = store.hasSubmitted(emailHmac);
    return c.json({
      authenticated: true,
      emailVerified: true,
      admin: s.isAdmin,
      expiresAt: draft ? draft.expiresAt : Math.min(s.expiresAt, t + draftTtlSec * 1000),
      hasDraft: Boolean(draft),
      submitted,
      login: cfg.publicUrl + '/auth/login',
    });
  });

  // Public poll configuration
  router.get('/config', (c) => {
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

  // Participant 30-min draft read
  router.get('/draft', (c) => {
    const auth = requireParticipant(c);
    if (!auth.ok) return auth.res;
    const t = now();
    const enr = store.recordEnrollment(auth.emailHmac, t, draftTtlSec * 1000, auth.session.createdAt);
    const formatId = store.getFormat();
    const draft = store.getDraft(auth.emailHmac, t);
    const submitted = store.hasSubmitted(auth.emailHmac);
    return c.json({
      format: formatId,
      status: store.getStatus(),
      submitted,
      sessionExpiresAt: Math.min(auth.session.expiresAt, enr.expiresAt),
      draft: draft && draft.formatId === formatId ? draft : null,
    });
  });

  // Participant 30-min draft save
  router.put('/draft', async (c) => {
    const auth = requireParticipant(c);
    if (!auth.ok) return auth.res;
    if (!checkWriteRate(auth.emailHmac)) {
      return c.json({ code: 'rate_limited', error: 'Too many requests, try again shortly' }, 429);
    }
    if (store.getStatus() === 'closed') {
      return c.json({ code: 'poll_closed', error: 'Poll is closed' }, 409);
    }
    if (store.hasSubmitted(auth.emailHmac)) {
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

    const t = now();
    store.recordEnrollment(auth.emailHmac, t, draftTtlSec * 1000, auth.session.createdAt);
    const draft = store.saveDraft(auth.emailHmac, {
      formatId,
      defaultScope,
      depthMode,
      selectedThemes: themesCheck.themes,
      answers: validated.answers,
      qIndex: qIndexRaw,
      companyName,
      nowMs: t,
      ttlMs: draftTtlSec * 1000,
    });

    return c.json({
      ok: true,
      answeredCount: validated.answeredCount,
      totalQuestions: validated.expectedCount,
      draft,
    });
  });

  // Participant submit (complete or explicit partial subset, idempotent)
  router.post('/submit', async (c) => {
    const auth = requireParticipant(c);
    if (!auth.ok) return auth.res;
    if (!checkWriteRate(auth.emailHmac)) {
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
    store.recordEnrollment(auth.emailHmac, t, draftTtlSec * 1000, auth.session.createdAt);
    const companyForScrub = companyName ?? store.getDraftCompanyName(auth.emailHmac, t);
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
      emailHmac: auth.emailHmac,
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

  // Public live aggregates, analysis, graph & SSE stream
  router.get('/results', (c) => c.json(getResults()));

  router.get('/analysis', (c) => {
    const results = getResults();
    return c.json({
      analysis: store.getAnalysis(),
      status: results.status,
      rev: results.rev,
      submitted: results.funnel.submitted,
    });
  });

  router.get('/graph', (c) => {
    if (c.req.query('format') === 'engram') {
      const fullParam = (c.req.query('full') || '').trim().toLowerCase();
      const full = fullParam === '1' || fullParam === 'true';
      return c.json(getEngramGraph({ persist: !full, full }));
    }
    return c.json(getLiveGraph());
  });

  router.get('/stream', (c) => {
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

  // Admin endpoints (reusing feedbacks' ADMIN_EMAILS or optional ADMIN_ANALYSIS_TOKEN for stage analyst)
  router.get('/admin/open-answers', (c) => {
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

  router.post('/admin/open', (c) => {
    const auth = requireAdmin(c);
    if (!auth.ok) return auth.res;
    store.setStatus('open', now());
    scheduleBroadcast(true);
    return c.json({ ok: true, status: 'open', rev: store.getDataVersion() });
  });

  router.post('/admin/close', async (c) => {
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
    // Persist final Engram snapshot in SQLite (replaces S3 final graph.json upload)
    getEngramGraph({ persist: true, isFinal: true });
    return c.json({
      ok: true,
      status: 'closed',
      rev: store.getDataVersion(),
      analysis: store.getAnalysis(),
    });
  });

  router.post('/admin/analysis', async (c) => {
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

  router.post('/admin/reset', async (c) => {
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
    resultsVersion = -1;
    graphVersion = -1;
    engramVersion = -1;
    engramFullVersion = -1;
    cachedResults = null;
    cachedGraph = null;
    cachedEngram = null;
    cachedEngramFull = null;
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

  router.post('/admin/purge', async (c) => {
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

  return {
    router,
    store,
    sweep: () => store.sweepExpired(now()),
    close,
    getResults,
    getAnalysis: () => store.getAnalysis(),
    triggerAnalysis,
    runPeriodicAnalysisIfDue,
    getLiveGraph,
    getEngramGraph,
    subscriberCount: () => subscribers.size,
  };
}
