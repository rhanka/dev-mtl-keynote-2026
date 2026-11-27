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
import { MIN_CELL_SIZE } from '../../../polls/server/src/analytics.ts';
import { DEFAULT_LLM_TIMEOUT_MS } from '../../../polls/server/src/llm-adapter.ts';
import {
  DEFAULT_SIMULATION_COUNT,
  DEFAULT_SIMULATION_DURATION_SEC,
  DEFAULT_SIMULATION_SEED,
  MAX_SIMULATION_COUNT,
  MAX_SIMULATION_DURATION_SEC,
  buildSlidePayload,
  createBackupSink,
  generateSyntheticParticipants,
  isBackupId,
  isPollMode,
  planArrivals,
  syntheticKey,
  syntheticParticipantAt,
} from '../../../polls/server/src/ops.ts';
import type { ArrivalEvent, BackupInfo, BackupSink, SlidePayload, SyntheticParticipant } from '../../../polls/server/src/ops.ts';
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
  /** JSON backups written before every reset/purge/mode switch (DATA_DIR/backups, optional S3). Default: in memory. */
  backupSink?: BackupSink | null;
  /** In-process LLM pass for the pre-rendered slide, at most once per period while responses arrive (default 60 s). */
  slideRefreshMs?: number;
  /** Minimum age before the cached slide is rebuilt from the current aggregates on read (default 5 s). */
  slideMinRebuildMs?: number;
  /** Tick of the server-side rehearsal simulation (default 250 ms). */
  simulationTickMs?: number;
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
  // Last valid raw model output (templates with {{metric_id}}): re-rendered on the current aggregates for the slide,
  // so the numbers quoted by the LLM wording always match the live counts (memory only; the analyst pushes every 60 s).
  let lastLlmRaw: { raw: unknown; model: string; provider: string; generatedAt: string } | null = null;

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
        if (res.rawModelOutput !== undefined) {
          lastLlmRaw = { raw: res.rawModelOutput, model: res.dossier.model, provider: res.dossier.provider, generatedAt: res.dossier.generatedAt };
        }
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
    stopOps();
  };

  // ---------- body helper ----------
  const readBody = async (c: Context): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; res: Response }> => {
    let text = '';
    try {
      text = await c.req.text();
    } catch {
      return { ok: false, res: c.json({ code: 'invalid_json', error: 'Invalid JSON body' }, 400) };
    }
    if (!text.trim()) return { ok: true, body: {} };
    try {
      const parsed = JSON.parse(text) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, res: c.json({ code: 'invalid_body', error: 'Body must be a JSON object' }, 400) };
      }
      return { ok: true, body: parsed as Record<string, unknown> };
    } catch {
      return { ok: false, res: c.json({ code: 'invalid_json', error: 'Invalid JSON body' }, 400) };
    }
  };

  // ---------- mode guard & backups ----------
  const backupSink: BackupSink = cfg.backupSink || createBackupSink({ now });
  /** In live mode, destructive or synthetic actions need { force: true } (protects the real run). */
  const liveGuard = (c: Context, body: Record<string, unknown>, action: string): Response | null => {
    if (store.getMode() !== 'live' || body.force === true) return null;
    return c.json({ code: 'live_mode', error: `Poll is in live mode: ${action} requires { "force": true }`, mode: 'live' }, 409);
  };
  const backupNow = async (reason: string): Promise<BackupInfo> => backupSink.write(store.exportBackup(), reason);
  const backupOrFail = async (c: Context, reason: string): Promise<{ ok: true; backup: BackupInfo } | { ok: false; res: Response }> => {
    try {
      return { ok: true, backup: await backupNow(reason) };
    } catch (e) {
      console.error('poll backup failed (' + reason + '):', e instanceof Error ? e.message : e);
      return { ok: false, res: c.json({ code: 'backup_failed', error: 'Backup could not be written: nothing was purged' }, 500) };
    }
  };
  const publicBackup = (b: BackupInfo) => ({
    id: b.id,
    createdAt: b.createdAt,
    reason: b.reason,
    mode: b.mode,
    counts: b.counts,
    bytes: b.bytes,
    file: b.file,
    s3Key: b.s3Key,
    ...(b.s3Error ? { s3Error: b.s3Error } : {}),
  });

  const resetCaches = () => {
    resultsVersion = -1;
    graphVersion = -1;
    engramVersion = -1;
    engramFullVersion = -1;
    cachedResults = null;
    cachedGraph = null;
    cachedEngram = null;
    cachedEngramFull = null;
    lastValidLlm = null;
    lastLlmRaw = null;
    lastAnalyzedRev = -1;
    lastPeriodicAt = 0;
    slideCache = null;
    slideStamp = '';
    slideBuiltAt = 0;
    slideLlmSubmitted = -1;
  };

  // ---------- pre-rendered "faits marquants" slide ----------
  const slideRefreshMs = cfg.slideRefreshMs ?? 60_000;
  const slideMinRebuildMs = cfg.slideMinRebuildMs ?? 5_000;
  let slideCache: SlidePayload | null = null;
  let slideStamp = '';
  let slideBuiltAt = 0;
  let slideLlmSubmitted = -1;
  let slideLlmAt = 0;
  let slideInFlight: Promise<SlidePayload> | null = null;
  let slideFallbackReason: string | undefined;

  const slideStampOf = (): string => {
    const r = getResults();
    const a = store.getAnalysis();
    return [r.format.id, r.funnel.submitted, r.funnel.complete, r.status, store.getMode(), a?.source || '', a?.generatedAt || ''].join('|');
  };

  /** Synchronous rebuild (cheap): last LLM wording re-rendered on the current aggregates, else deterministic rules. */
  const buildSlideNow = (): SlidePayload => {
    const results = getResults();
    let dossier = store.getAnalysis();
    if (lastLlmRaw && results.funnel.submitted >= MIN_CELL_SIZE) {
      const again = validateAndReinjectAnalysis(lastLlmRaw.raw, buildAggregateCatalog(results), {
        source: 'llm',
        model: lastLlmRaw.model,
        provider: lastLlmRaw.provider,
        generatedAt: lastLlmRaw.generatedAt,
      });
      if (again.ok) dossier = again.dossier;
    }
    slideCache = buildSlidePayload(results, dossier, {
      mode: store.getMode(),
      simulated: store.getSimulatedCount(),
      nowIso: new Date(now()).toISOString(),
      fallbackReason: slideFallbackReason || (cfg.llmAdapter ? 'awaiting_llm_pass' : 'no_llm_adapter'),
    });
    slideStamp = slideStampOf();
    slideBuiltAt = now();
    return slideCache;
  };

  /** Full refresh: one in-process LLM pass when an adapter is configured (timeout + fallback inside), then rebuild. */
  const refreshSlide = async (opts: { llm?: boolean } = {}): Promise<SlidePayload> => {
    if (slideInFlight) return slideInFlight;
    const task = (async () => {
      const results = getResults();
      if (opts.llm !== false && cfg.llmAdapter && results.funnel.submitted >= MIN_CELL_SIZE) {
        slideLlmSubmitted = results.funnel.submitted;
        slideLlmAt = now();
        try {
          const d = await triggerAnalysis('periodic');
          slideFallbackReason = d.source === 'llm' ? undefined : d.fallbackReason || 'llm_unavailable';
        } catch (e) {
          slideFallbackReason = 'llm_error';
          console.error('slide LLM pass failed:', e instanceof Error ? e.message : e);
        }
      }
      return buildSlideNow();
    })();
    slideInFlight = task;
    try {
      return await task;
    } finally {
      if (slideInFlight === task) slideInFlight = null;
    }
  };

  /** Cached slide, rebuilt from the aggregates when responses arrived and the cache is older than slideMinRebuildMs. */
  const getSlide = (): SlidePayload => {
    if (!slideCache) return buildSlideNow();
    if (now() - slideBuiltAt >= slideMinRebuildMs && slideStampOf() !== slideStamp) return buildSlideNow();
    return slideCache;
  };

  const slideTick = () => {
    if (!cfg.llmAdapter || slideRefreshMs <= 0) return;
    const submitted = getResults().funnel.submitted;
    if (submitted < MIN_CELL_SIZE || submitted === slideLlmSubmitted) return;
    if (slideLlmAt > 0 && now() - slideLlmAt < slideRefreshMs) return;
    void refreshSlide().catch(() => {});
  };
  let slideTimer: ReturnType<typeof setInterval> | null = null;
  if (cfg.llmAdapter && slideRefreshMs > 0) {
    slideTimer = setInterval(slideTick, Math.min(slideRefreshMs, 5_000));
    slideTimer.unref?.();
  }

  // ---------- synthetic participants (server-side rehearsal simulation & external load injector) ----------
  const simulationTickMs = cfg.simulationTickMs ?? 250;
  type SimRun = {
    id: string;
    seed: number;
    count: number;
    durationSec: number;
    startedAt: number;
    participants: SyntheticParticipant[];
    events: ArrivalEvent[];
    cursor: number;
    arrived: number;
    submitted: number;
    skipped: number;
    finishedAt: number | null;
    stoppedAt: number | null;
  };
  let simRun: SimRun | null = null;
  let simTimer: ReturnType<typeof setInterval> | null = null;

  const applySynthetic = (
    runId: string,
    p: SyntheticParticipant,
    step: 'arrive' | 'submit',
    t: number
  ): { ok: true; alreadySubmitted: boolean } | { ok: false; code: string } => {
    const key = syntheticKey(runId, p.index);
    const formatId = store.getFormat();
    if (store.getStatus() === 'closed') return { ok: false, code: 'poll_closed' };
    store.recordEnrollment(key, t, draftTtlSec * 1000);
    if (step === 'arrive') {
      if (store.hasSubmitted(key)) return { ok: true, alreadySubmitted: true };
      store.saveDraft(key, {
        formatId,
        defaultScope: p.defaultScope,
        depthMode: p.depthMode,
        selectedThemes: p.selectedThemes,
        answers: p.draftAnswers,
        qIndex: Object.keys(p.draftAnswers).length,
        nowMs: t,
        ttlMs: draftTtlSec * 1000,
      });
      return { ok: true, alreadySubmitted: false };
    }
    const res = store.submit({
      emailHmac: key,
      formatId,
      respondentType: p.respondentType,
      defaultScope: p.defaultScope,
      depthMode: p.depthMode,
      selectedThemes: p.selectedThemes,
      answers: p.answers,
      isComplete: p.isComplete,
      answeredCount: p.answeredCount,
      openFeedbackClean: p.openFeedback,
      nowMs: t,
      simulated: true,
    });
    if (!res.alreadySubmitted) scheduleBroadcast(false);
    return { ok: true, alreadySubmitted: res.alreadySubmitted };
  };

  const stopSimulation = (): boolean => {
    if (simTimer) {
      clearInterval(simTimer);
      simTimer = null;
    }
    if (simRun && simRun.finishedAt === null && simRun.stoppedAt === null) {
      simRun.stoppedAt = now();
      return true;
    }
    return false;
  };

  const tickSimulation = (): void => {
    const run = simRun;
    if (!run || run.finishedAt !== null || run.stoppedAt !== null) return;
    const elapsed = now() - run.startedAt;
    while (run.cursor < run.events.length && run.events[run.cursor].atMs <= elapsed) {
      const e = run.events[run.cursor++];
      const r = applySynthetic(run.id, run.participants[e.index], e.kind, now());
      if (!r.ok) run.skipped++;
      else if (e.kind === 'arrive') run.arrived++;
      else if (!r.alreadySubmitted) run.submitted++;
    }
    if (run.cursor >= run.events.length) {
      run.finishedAt = now();
      if (simTimer) {
        clearInterval(simTimer);
        simTimer = null;
      }
    }
  };

  const simulationStatus = () => {
    const run = simRun;
    if (!run) return { running: false, run: null };
    return {
      running: run.finishedAt === null && run.stoppedAt === null,
      run: {
        id: run.id,
        seed: run.seed,
        count: run.count,
        durationSec: run.durationSec,
        startedAt: new Date(run.startedAt).toISOString(),
        endsAt: new Date(run.startedAt + run.durationSec * 1000).toISOString(),
        arrived: run.arrived,
        submitted: run.submitted,
        skipped: run.skipped,
        finishedAt: run.finishedAt === null ? null : new Date(run.finishedAt).toISOString(),
        stoppedAt: run.stoppedAt === null ? null : new Date(run.stoppedAt).toISOString(),
      },
    };
  };

  const startSimulation = (count: number, durationSec: number, seed: number) => {
    stopSimulation();
    const participants = generateSyntheticParticipants(count, seed);
    const t = now();
    simRun = {
      id: 'r' + (seed >>> 0).toString(36) + t.toString(36),
      seed,
      count: participants.length,
      durationSec,
      startedAt: t,
      participants,
      events: planArrivals(participants, durationSec * 1000, seed),
      cursor: 0,
      arrived: 0,
      submitted: 0,
      skipped: 0,
      finishedAt: null,
      stoppedAt: null,
    };
    tickSimulation();
    if (simRun.finishedAt === null && simulationTickMs > 0) {
      simTimer = setInterval(tickSimulation, simulationTickMs);
      simTimer.unref?.();
    }
    return simulationStatus();
  };

  const stopOps = () => {
    stopSimulation();
    if (slideTimer) {
      clearInterval(slideTimer);
      slideTimer = null;
    }
  };

  const intIn = (raw: unknown, def: number, min: number, max: number): number | null => {
    if (raw === undefined || raw === null) return def;
    if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < min || raw > max) return null;
    return raw;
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
      lastLlmRaw = { raw: body.rawModelOutput, model, provider, generatedAt: nowIso };
      store.setAnalysis(checked.dossier);
      buildSlideNow();
      scheduleBroadcast(true);
      return c.json({ ok: true, analysis: checked.dossier });
    }

    return c.json(
      { code: 'invalid_body', error: 'Provide rawModelOutput (for server-side reinjection) or source: "rules-fallback"' },
      400
    );
  });

  // Reset of the results (every run of the deck in rehearsal). Always backed up first. In live: { force: true }.
  // { simulatedOnly: true } removes the synthetic participants only (allowed in live, the real answers stay).
  router.post('/admin/reset', async (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const parsed = await readBody(c);
    if (!parsed.ok) return parsed.res;
    const body = parsed.body;
    let nextFormat: FormatId | undefined;
    if (body.format !== undefined) {
      if (!isFormatId(body.format)) {
        return c.json({ code: 'invalid_format', error: 'Format must be v2' }, 400);
      }
      nextFormat = 'v2';
    }
    const simulatedOnly = body.simulatedOnly === true;
    if (!simulatedOnly) {
      const refused = liveGuard(c, body, 'reset');
      if (refused) return refused;
    }
    const b = await backupOrFail(c, simulatedOnly ? 'reset-simulated' : 'reset');
    if (!b.ok) return b.res;
    stopSimulation();
    let removed: { submissions: number; openAnswers: number; enrollments: number } | undefined;
    if (simulatedOnly) removed = store.purgeSimulated();
    else store.reset({ formatId: nextFormat, nowMs: now() });
    resetCaches();
    scheduleBroadcast(true);
    return c.json({
      ok: true,
      status: store.getStatus(),
      format: store.getFormat(),
      mode: store.getMode(),
      rev: store.getDataVersion(),
      backup: publicBackup(b.backup),
      ...(removed ? { simulatedRemoved: removed } : {}),
    });
  });

  // Purge of the e-mail HMACs (privacy). Always backed up first. In live: { force: true }.
  router.post('/admin/purge', async (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const parsed = await readBody(c);
    if (!parsed.ok) return parsed.res;
    const body = parsed.body;
    const refused = liveGuard(c, body, 'purge');
    if (refused) return refused;
    const b = await backupOrFail(c, 'purge');
    if (!b.ok) return b.res;
    const purged = store.purgeEmails({
      includeCompanies: body.includeCompanies === true,
      includeOpenAnswers: body.includeOpenAnswers === true,
      nowMs: now(),
    });
    scheduleBroadcast(true);
    return c.json({ ok: true, purged, backup: publicBackup(b.backup) });
  });

  router.get('/admin/backups', (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const items = backupSink.list().map(publicBackup);
    return c.json({ count: items.length, items });
  });

  router.get('/admin/backups/:id', (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const id = c.req.param('id');
    const body = isBackupId(id) ? backupSink.read(id) : null;
    if (!body) return c.json({ code: 'not_found', error: 'Backup not found' }, 404);
    c.header('Content-Type', 'application/json; charset=utf-8');
    return c.body(body, 200);
  });

  // Poll mode: rehearsal (default; reset/purge/simulate allowed) or live (real run; switching backs up + purges once).
  router.get('/admin/mode', (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const r = getResults();
    return c.json({
      ...store.getModeInfo(),
      status: r.status,
      submitted: r.funnel.submitted,
      simulated: store.getSimulatedCount(),
      simulation: simulationStatus(),
    });
  });

  router.post('/admin/mode', async (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const parsed = await readBody(c);
    if (!parsed.ok) return parsed.res;
    const body = parsed.body;
    if (!isPollMode(body.mode)) {
      return c.json({ code: 'invalid_mode', error: 'mode must be "rehearsal" or "live"' }, 400);
    }
    const current = store.getMode();
    if (body.mode === current) {
      return c.json({ ok: true, changed: false, purged: false, ...store.getModeInfo() });
    }
    if (body.mode === 'live') {
      stopSimulation();
      const b = await backupOrFail(c, 'mode-live');
      if (!b.ok) return b.res;
      store.reset({ nowMs: now() });
      store.setMode('live', now());
      resetCaches();
      scheduleBroadcast(true);
      return c.json({ ok: true, changed: true, purged: true, backup: publicBackup(b.backup), ...store.getModeInfo(), status: store.getStatus() });
    }
    if (body.force !== true) {
      return c.json({ code: 'live_mode', error: 'Leaving live mode requires { "force": true }', mode: 'live' }, 409);
    }
    store.setMode('rehearsal', now());
    resetCaches();
    scheduleBroadcast(true);
    return c.json({ ok: true, changed: true, purged: false, ...store.getModeInfo() });
  });

  // Server-side rehearsal simulation: synthetic participants arriving over durationSec (no e-mail, flagged simulated).
  router.post('/admin/simulate', async (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const parsed = await readBody(c);
    if (!parsed.ok) return parsed.res;
    const body = parsed.body;
    const refused = liveGuard(c, body, 'simulate');
    if (refused) return refused;
    if (store.getStatus() === 'closed') return c.json({ code: 'poll_closed', error: 'Poll is closed' }, 409);
    const count = intIn(body.count, DEFAULT_SIMULATION_COUNT, 1, MAX_SIMULATION_COUNT);
    const durationSec = intIn(body.durationSec, DEFAULT_SIMULATION_DURATION_SEC, 0, MAX_SIMULATION_DURATION_SEC);
    const seed = intIn(body.seed, DEFAULT_SIMULATION_SEED, 0, 0xffffffff);
    if (count === null) return c.json({ code: 'invalid_count', error: `count must be an integer in [1, ${MAX_SIMULATION_COUNT}]` }, 400);
    if (durationSec === null) return c.json({ code: 'invalid_duration', error: `durationSec must be an integer in [0, ${MAX_SIMULATION_DURATION_SEC}]` }, 400);
    if (seed === null) return c.json({ code: 'invalid_seed', error: 'seed must be a non-negative 32-bit integer' }, 400);
    return c.json({ ok: true, mode: store.getMode(), ...startSimulation(count, durationSec, seed) }, 202);
  });

  router.get('/admin/simulate', (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    return c.json({ mode: store.getMode(), simulated: store.getSimulatedCount(), ...simulationStatus() });
  });

  router.post('/admin/simulate/stop', (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const stopped = stopSimulation();
    return c.json({ ok: true, stopped, ...simulationStatus() });
  });

  // External load injector: one synthetic participant per call; the injector drives the arrival timing.
  //   { index, seed?, runId?, step?: "arrive" | "submit", force? }    answers generated server-side for (seed, index)
  //   { index, runId?, answers, defaultScope?, depthMode?, selectedThemes?, openFeedback?, partial? }    answers supplied
  router.post('/admin/inject', async (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const parsed = await readBody(c);
    if (!parsed.ok) return parsed.res;
    const body = parsed.body;
    const refused = liveGuard(c, body, 'inject');
    if (refused) return refused;
    const index = intIn(body.index, -1, 0, MAX_SIMULATION_COUNT * 10);
    if (index === null || index < 0) return c.json({ code: 'invalid_index', error: 'index must be a non-negative integer' }, 400);
    const seed = intIn(body.seed, DEFAULT_SIMULATION_SEED, 0, 0xffffffff);
    if (seed === null) return c.json({ code: 'invalid_seed', error: 'seed must be a non-negative 32-bit integer' }, 400);
    const runIdRaw = body.runId === undefined ? 'inj-' + seed.toString(36) : body.runId;
    if (typeof runIdRaw !== 'string' || !/^[a-z0-9-]{1,40}$/.test(runIdRaw)) {
      return c.json({ code: 'invalid_run', error: 'runId must match [a-z0-9-]{1,40}' }, 400);
    }
    const step = body.step === undefined ? 'submit' : body.step;
    if (step !== 'arrive' && step !== 'submit') return c.json({ code: 'invalid_step', error: 'step must be "arrive" or "submit"' }, 400);

    let p: SyntheticParticipant | null = null;
    if (body.answers !== undefined) {
      const defaultScope: ScopeMode = isScopeMode(body.defaultScope) ? body.defaultScope : 'enterprise';
      const depthMode: DepthMode = isDepthMode(body.depthMode) ? body.depthMode : 'fast';
      const themesCheck = validateSelectedThemes(body.selectedThemes);
      if (!themesCheck.ok) return c.json({ code: 'invalid_themes', error: themesCheck.error }, 400);
      const validated = validateAnswers(store.getFormat(), body.answers, {
        allowEmpty: false,
        defaultScope,
        depthMode,
        selectedThemes: themesCheck.themes,
      });
      if (!validated.ok) return c.json({ code: 'invalid_answers', error: validated.error }, 400);
      if (body.partial !== true && !validated.isComplete) {
        return c.json({ code: 'incomplete_submission', error: 'All questions must be answered unless partial: true' }, 400);
      }
      const scrubbed = scrubOpenFeedback(body.openFeedback);
      if (!scrubbed.ok) return c.json({ code: 'invalid_open_feedback', error: scrubbed.error }, 400);
      p = {
        index,
        seed,
        locale: 'fr',
        defaultScope,
        depthMode,
        selectedThemes: themesCheck.themes,
        answers: validated.answers,
        draftAnswers: validated.answers,
        isComplete: validated.isComplete,
        answeredCount: validated.answeredCount,
        respondentType: validated.respondentType,
        openFeedback: scrubbed.value,
        fillMs: 0,
      };
    } else {
      if (index >= MAX_SIMULATION_COUNT) {
        return c.json({ code: 'invalid_index', error: `generated participants: index must be < ${MAX_SIMULATION_COUNT}` }, 400);
      }
      p = syntheticParticipantAt(index, seed);
      if (!p) return c.json({ code: 'invalid_index', error: 'No synthetic participant for this index' }, 400);
    }
    const r = applySynthetic(runIdRaw, p, step, now());
    if (!r.ok) return c.json({ code: r.code, error: 'Poll is closed' }, 409);
    return c.json({ ok: true, step, index, runId: runIdRaw, alreadySubmitted: r.alreadySubmitted, mode: store.getMode() });
  });

  // Pre-rendered slide of the headline facts (public, no PII, < 5 masking kept): instant cached JSON for the deck.
  router.get('/analysis/slide', (c) => {
    const slide = getSlide();
    const etag = 'W/"slide-' + slide.currentRev + '-' + Date.parse(slide.generatedAt).toString(36) + '"';
    c.header('ETag', etag);
    if (c.req.header('if-none-match') === etag) return c.body(null, 304);
    return c.json(slide);
  });

  // Report by e-mail (results page of the site): explicit opt-in of an address typed by its owner. Public, no session;
  //   POST /report/subscribe { email, lang?, consent: true }     idempotent per address, global burst limit, capped table
  //   POST /report/unsubscribe { email }
  //   GET  /admin/report/subscribers                              admin session only (never the stage token)
  // The address is stored in clear for that one purpose, never linked to answers, kept out of backups and of reset / purge.
  const reportHits: number[] = [];
  const reportBurst = (): boolean => {
    const t = now();
    while (reportHits.length && t - reportHits[0] > 10_000) reportHits.shift();
    if (reportHits.length >= 40) return false;
    reportHits.push(t);
    return true;
  };
  const reportEmail = (raw: unknown): string | null => {
    const e = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
    return e.length >= 6 && e.length <= 160 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,24}$/.test(e) ? e : null;
  };
  router.post('/report/subscribe', async (c) => {
    if (!reportBurst()) return c.json({ code: 'rate_limited', error: 'Too many requests, try again shortly' }, 429);
    const parsed = await readBody(c);
    if (!parsed.ok) return parsed.res;
    const email = reportEmail(parsed.body.email);
    if (!email) return c.json({ code: 'invalid_email', error: 'A valid e-mail address is required' }, 400);
    if (parsed.body.consent !== true) return c.json({ code: 'consent_required', error: 'consent must be true' }, 400);
    const r = store.addReportSubscriber(email, parsed.body.lang === 'en' ? 'en' : 'fr', now());
    if (r.full) return c.json({ code: 'list_full', error: 'The list is full' }, 503);
    return c.json({ ok: true, subscribed: true }); // same answer whether the address was already there
  });
  router.post('/report/unsubscribe', async (c) => {
    if (!reportBurst()) return c.json({ code: 'rate_limited', error: 'Too many requests, try again shortly' }, 429);
    const parsed = await readBody(c);
    if (!parsed.ok) return parsed.res;
    const email = reportEmail(parsed.body.email);
    if (!email) return c.json({ code: 'invalid_email', error: 'A valid e-mail address is required' }, 400);
    store.removeReportSubscriber(email);
    return c.json({ ok: true, subscribed: false });
  });
  router.get('/admin/report/subscribers', (c) => {
    const auth = requireAdmin(c);
    if (!auth.ok) return auth.res;
    const items = store.listReportSubscribers().map((r) => ({ email: r.email, lang: r.lang, createdAt: new Date(r.createdAt).toISOString() }));
    return c.json({ count: items.length, items });
  });

  // On-demand regeneration (admin): one LLM pass when the server has an adapter, else the deterministic rules.
  router.post('/admin/analysis/slide', async (c) => {
    const auth = requireAdminOrAnalysisToken(c);
    if (!auth.ok) return auth.res;
    const parsed = await readBody(c);
    if (!parsed.ok) return parsed.res;
    const slide = await refreshSlide({ llm: parsed.body.llm !== false });
    return c.json({ ok: true, slide });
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
    getSlide,
    refreshSlide,
    tickSimulation,
    simulationStatus,
    backups: backupSink,
  };
}
