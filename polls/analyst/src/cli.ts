// Stage-laptop analyst for the /dev/mtl 2026 live keynote poll.
// Reads anonymous public aggregates from GET <POLLS_API_URL>/api/polls/results,
// calls the local h2a gateway (default http://127.0.0.1:3002, model gemini-4-hydrogen-high, fallback muse-ember-1.0),
// validates the strict ASD-STE100 JSON template locally, and POSTs the payload to
// POST <POLLS_API_URL>/api/polls/admin/analysis so the server reinjects exact figures and broadcasts over SSE.
import type { PollResults } from '../../server/src/analytics.ts';
import { runAnalysisPass } from '../../server/src/analysis.ts';
import type { PollAnalysisDossier } from '../../server/src/analysis.ts';
import {
  DEFAULT_LLM_GATEWAY_URL,
  DEFAULT_LLM_MODEL,
  DEFAULT_LLM_TIMEOUT_MS,
  FALLBACK_LLM_MODEL,
  createHttpGatewayAdapter,
} from '../../server/src/llm-adapter.ts';
import type { LlmAdapter, LlmApiStyle } from '../../server/src/llm-adapter.ts';

export type AnalystConfig = {
  pollsApiUrl: string;
  adminToken?: string;
  adminCookie?: string;
  gatewayUrl: string;
  gatewayToken?: string;
  apiStyle: LlmApiStyle;
  model: string;
  fallbackModel: string;
  timeoutMs: number;
  minResponses: number;
  intervalMs: number;
  checkEveryMs: number;
  once: boolean;
  dryRun: boolean;
};

export type AnalystState = {
  lastValidLlm: PollAnalysisDossier | null;
  lastPostedRev: number;
  lastPostedClosedRev: number;
  lastRunAt: number;
};

export function createInitialAnalystState(): AnalystState {
  return {
    lastValidLlm: null,
    lastPostedRev: -1,
    lastPostedClosedRev: -1,
    lastRunAt: 0,
  };
}

export async function fetchPollResults(
  pollsApiUrl: string,
  fetchImpl: typeof fetch = fetch
): Promise<PollResults> {
  const base = pollsApiUrl.replace(/\/+$/, '');
  const res = await fetchImpl(`${base}/api/polls/results`, {
    method: 'GET',
    headers: { accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`GET /api/polls/results failed with HTTP ${res.status}`);
  }
  return (await res.json()) as PollResults;
}

export async function postAnalysisToServer(
  cfg: Pick<AnalystConfig, 'pollsApiUrl' | 'adminToken' | 'adminCookie'>,
  payload:
    | { rawModelOutput: string; model: string; provider: string; usage?: { inputTokens?: number; outputTokens?: number } }
    | { source: 'rules-fallback'; fallbackReason?: string },
  fetchImpl: typeof fetch = fetch
): Promise<PollAnalysisDossier> {
  const base = cfg.pollsApiUrl.replace(/\/+$/, '');
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-review': '1',
  };
  if (cfg.adminToken) {
    headers.authorization = `Bearer ${cfg.adminToken}`;
  } else if (cfg.adminCookie) {
    headers.cookie = cfg.adminCookie;
  }
  const res = await fetchImpl(`${base}/api/polls/admin/analysis`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const snippet = (await res.text().catch(() => '')).slice(0, 200);
    throw new Error(`POST /api/polls/admin/analysis failed with HTTP ${res.status}${snippet ? ': ' + snippet : ''}`);
  }
  const data = (await res.json()) as { analysis: PollAnalysisDossier };
  return data.analysis;
}

export type CycleOutcome = {
  action: 'skipped' | 'posted' | 'dry-run';
  reason?: string;
  dossier?: PollAnalysisDossier;
};

/**
 * Runs one check/analysis cycle (deterministic & testable).
 * Triggers:
 *   - always in `--once` mode;
 *   - immediately when poll is closed and closed rev has not been analyzed yet;
 *   - every `intervalMs` (60 s) when open, `submitted >= minResponses` (100), and `rev` changed.
 */
export async function runAnalystCycle(
  cfg: AnalystConfig,
  adapter: LlmAdapter,
  state: AnalystState,
  deps: { fetchImpl?: typeof fetch; nowMs?: () => number; log?: (msg: string) => void } = {}
): Promise<CycleOutcome> {
  const fetchFn = deps.fetchImpl || fetch;
  const nowMs = deps.nowMs || (() => Date.now());
  const log = deps.log || ((m: string) => console.log(m));

  const results = await fetchPollResults(cfg.pollsApiUrl, fetchFn);
  const now = nowMs();

  if (!cfg.once) {
    if (results.status === 'closed') {
      if (state.lastPostedClosedRev === results.rev) {
        return { action: 'skipped', reason: 'closed_rev_already_analyzed' };
      }
    } else {
      if (results.funnel.submitted < cfg.minResponses) {
        return { action: 'skipped', reason: `waiting_for_${cfg.minResponses}_responses` };
      }
      if (results.rev === state.lastPostedRev) {
        return { action: 'skipped', reason: 'rev_unchanged' };
      }
      if (state.lastRunAt > 0 && now - state.lastRunAt < cfg.intervalMs) {
        return { action: 'skipped', reason: 'interval_cooldown' };
      }
    }
  }

  state.lastRunAt = now;
  const pass = await runAnalysisPass(results, adapter, {
    timeoutMs: cfg.timeoutMs,
    lastValid: state.lastValidLlm,
    nowIso: new Date(now).toISOString(),
  });

  if (!pass.usedFallback && pass.dossier.source === 'llm') {
    state.lastValidLlm = pass.dossier;
  }

  if (cfg.dryRun) {
    log(JSON.stringify(pass.dossier, null, 2));
    return { action: 'dry-run', dossier: pass.dossier, reason: pass.reason };
  }

  let posted: PollAnalysisDossier;
  if (!pass.usedFallback && pass.rawModelOutput) {
    posted = await postAnalysisToServer(
      cfg,
      {
        rawModelOutput: pass.rawModelOutput,
        model: pass.dossier.model,
        provider: pass.dossier.provider,
        usage: pass.dossier.usage,
      },
      fetchFn
    );
  } else if (pass.dossier === state.lastValidLlm && state.lastValidLlm) {
    // Keep the previously posted valid LLM analysis active on the server
    log(
      `[analyst] LLM pass failed (${pass.reason || 'unknown'}); keeping previous valid LLM dossier from ${state.lastValidLlm.generatedAt}`
    );
    return { action: 'skipped', reason: 'kept_last_valid_llm', dossier: state.lastValidLlm };
  } else {
    posted = await postAnalysisToServer(
      cfg,
      {
        source: 'rules-fallback',
        fallbackReason: pass.reason || 'analyst_fallback',
      },
      fetchFn
    );
  }

  state.lastPostedRev = results.rev;
  if (results.status === 'closed') {
    state.lastPostedClosedRev = results.rev;
  }
  log(
    `[analyst] posted ${posted.source} (${posted.model}) for rev=${results.rev} status=${results.status} submitted=${results.funnel.submitted}`
  );
  return { action: 'posted', dossier: posted, reason: pass.reason };
}

export function configFromEnv(argv: string[], env: NodeJS.ProcessEnv = process.env): AnalystConfig {
  const once = argv.includes('--once');
  const dryRun = argv.includes('--dry-run');
  const pollsApiUrl = (env.POLLS_API_URL || 'https://feedbacks.sent-tech.ca').trim().replace(/\/+$/, '');
  const gatewayUrl = (env.LLM_MESH_URL || DEFAULT_LLM_GATEWAY_URL).trim().replace(/\/+$/, '');
  const apiStyle: LlmApiStyle = env.LLM_API_STYLE === 'anthropic' ? 'anthropic' : 'openai';
  const model = (env.LLM_MODEL || DEFAULT_LLM_MODEL).trim();
  const fallbackModel = (env.LLM_FALLBACK_MODEL || FALLBACK_LLM_MODEL).trim();
  const timeoutSec = Math.max(5, +(env.LLM_TIMEOUT_SECONDS || 60) || 60);
  const intervalSec = Math.max(10, +(env.ANALYST_INTERVAL_SECONDS || 60) || 60);
  const checkSec = Math.max(2, +(env.POLL_CHECK_SECONDS || 10) || 10);
  const minResponses = Math.max(5, +(env.ANALYSIS_MIN_RESPONSES || 100) || 100);
  const gatewayToken =
    (env.LLM_MESH_TOKEN || env.H2A_GATEWAY_TOKEN || env.ANTHROPIC_API_KEY || '').trim() || undefined;
  const adminToken = (env.POLLS_ADMIN_TOKEN || env.ADMIN_ANALYSIS_TOKEN || '').trim() || undefined;
  const adminCookie = (env.POLLS_ADMIN_COOKIE || '').trim() || undefined;

  return {
    pollsApiUrl,
    adminToken,
    adminCookie,
    gatewayUrl,
    gatewayToken,
    apiStyle,
    model,
    fallbackModel,
    timeoutMs: timeoutSec * 1000 || DEFAULT_LLM_TIMEOUT_MS,
    minResponses,
    intervalMs: intervalSec * 1000,
    checkEveryMs: checkSec * 1000,
    once,
    dryRun,
  };
}

async function main() {
  const cfg = configFromEnv(process.argv.slice(2));
  if (!cfg.dryRun && !cfg.adminToken && !cfg.adminCookie) {
    console.error(
      '[analyst] Missing POLLS_ADMIN_TOKEN (or POLLS_ADMIN_COOKIE). Set one in env, or pass --dry-run.'
    );
    process.exit(1);
  }

  const adapter = createHttpGatewayAdapter({
    baseUrl: cfg.gatewayUrl,
    token: cfg.gatewayToken,
    apiStyle: cfg.apiStyle,
    defaultModel: cfg.model,
    fallbackModel: cfg.fallbackModel,
    timeoutMs: cfg.timeoutMs,
  });

  console.log(
    `[analyst] starting (${cfg.once ? 'once' : 'watch'}${cfg.dryRun ? ', dry-run' : ''}) | polls=${cfg.pollsApiUrl} | gateway=${cfg.gatewayUrl} (${cfg.apiStyle}) | model=${cfg.model} (fallback=${cfg.fallbackModel})`
  );

  // Best-effort startup model catalog probe (never prints tokens)
  const models = await adapter.listModels?.();
  if (models && models.length > 0) {
    console.log(`[analyst] gateway /v1/models returned ${models.length} model(s)`);
  } else {
    console.log('[analyst] gateway /v1/models unavailable; using configured model IDs directly');
  }

  const state = createInitialAnalystState();
  if (cfg.once) {
    await runAnalystCycle(cfg, adapter, state);
    return;
  }

  let running = true;
  const stop = () => {
    running = false;
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  while (running) {
    try {
      await runAnalystCycle(cfg, adapter, state);
    } catch (err) {
      console.error('[analyst] cycle error:', err instanceof Error ? err.message : err);
    }
    if (!running) break;
    await new Promise((r) => setTimeout(r, cfg.checkEveryMs));
  }
}

const isEntry =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  (process.argv[1].endsWith('poll-analyst.mjs') || process.argv[1].endsWith('cli.ts'));
if (isEntry) {
  main().catch((err) => {
    console.error('[analyst] fatal:', err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
