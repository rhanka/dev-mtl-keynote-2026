// LLM gateway adapters for /dev/mtl 2026 live poll analysis.
// Active setup for Friday (stage laptop fallback): local h2a gateway (http://127.0.0.1:3002),
// OpenAI-compatible (/v1/chat/completions) or Anthropic-compatible (/v1/messages), token from env only.
// Extension point preserved for future @sentropic/cluster-mesh enrolled service seat (status: proposed).

export const DEFAULT_LLM_MODEL = 'gemini-4-hydrogen-high';
export const FALLBACK_LLM_MODEL = 'muse-ember-1.0';
export const DEFAULT_LLM_GATEWAY_URL = 'http://127.0.0.1:3002';
export const DEFAULT_LLM_TIMEOUT_MS = 60_000;

export type LlmApiStyle = 'openai' | 'anthropic';

export type LlmCompletionRequest = {
  systemPrompt: string;
  userPrompt: string;
  model?: string;
  timeoutMs?: number;
  maxTokens?: number;
};

export type LlmCompletionResponse = {
  text: string;
  model: string;
  provider: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
};

export interface LlmAdapter {
  readonly name: string;
  readonly defaultModel: string;
  readonly fallbackModel?: string;
  listModels?(signal?: AbortSignal): Promise<string[]>;
  complete(req: LlmCompletionRequest): Promise<LlmCompletionResponse>;
}

export type HttpGatewayConfig = {
  baseUrl: string;
  token?: string;
  apiStyle?: LlmApiStyle;
  defaultModel?: string;
  fallbackModel?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Optional model discovery toggle (GET /v1/models). Defaults to true. */
  discoverModels?: boolean;
};

function normalizeBaseUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

function matchModelId(requested: string, available: string[]): string | null {
  if (!requested || available.length === 0) return null;
  const exact = available.find((m) => m === requested);
  if (exact) return exact;
  const lower = requested.toLowerCase();
  const ci = available.find((m) => m.toLowerCase() === lower);
  if (ci) return ci;
  // Match canonical suffix/prefix (e.g. "google/gemini-4-hydrogen-high" or "muse-ember-1.0")
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const reqNorm = norm(requested);
  const partial = available.find((m) => {
    const mn = norm(m);
    return mn.endsWith(reqNorm) || mn.includes(reqNorm);
  });
  return partial || null;
}

function extractOpenAiText(payload: Record<string, unknown>): string {
  const choices = payload.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new Error('Gateway response missing choices');
  }
  const first = choices[0] as Record<string, unknown> | undefined;
  const msg = first?.message as Record<string, unknown> | undefined;
  const content = msg?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string' ? (part as { text: string }).text : ''))
      .join('');
  }
  throw new Error('Gateway OpenAI response missing message content');
}

function extractAnthropicText(payload: Record<string, unknown>): string {
  const content = payload.content;
  if (!Array.isArray(content) || content.length === 0) {
    throw new Error('Gateway Anthropic response missing content blocks');
  }
  const texts = content
    .filter((b): b is { type: string; text: string } => Boolean(b && typeof b === 'object' && (b as { type?: unknown }).type === 'text' && typeof (b as { text?: unknown }).text === 'string'))
    .map((b) => b.text);
  if (texts.length === 0) throw new Error('Gateway Anthropic response had no text block');
  return texts.join('');
}

export function createHttpGatewayAdapter(cfg: HttpGatewayConfig): LlmAdapter {
  const baseUrl = normalizeBaseUrl(cfg.baseUrl || DEFAULT_LLM_GATEWAY_URL);
  const apiStyle: LlmApiStyle = cfg.apiStyle === 'anthropic' ? 'anthropic' : 'openai';
  const defaultModel = (cfg.defaultModel || DEFAULT_LLM_MODEL).trim();
  const fallbackModel = (cfg.fallbackModel ?? FALLBACK_LLM_MODEL).trim() || undefined;
  const defaultTimeoutMs = Math.max(50, cfg.timeoutMs ?? DEFAULT_LLM_TIMEOUT_MS);
  const fetchFn = cfg.fetchImpl || fetch;
  const discoverEnabled = cfg.discoverModels !== false;

  let cachedModels: { at: number; ids: string[] } | null = null;

  const authHeaders = (): Record<string, string> => {
    const h: Record<string, string> = {};
    const tok = (cfg.token || '').trim();
    if (!tok) return h;
    if (apiStyle === 'anthropic') {
      h['x-api-key'] = tok;
    } else {
      h.authorization = `Bearer ${tok}`;
    }
    return h;
  };

  async function listModels(signal?: AbortSignal): Promise<string[]> {
    const now = Date.now();
    if (cachedModels && now - cachedModels.at < 5 * 60_000) {
      return cachedModels.ids;
    }
    try {
      const res = await fetchFn(`${baseUrl}/v1/models`, {
        method: 'GET',
        headers: {
          accept: 'application/json',
          ...authHeaders(),
        },
        signal,
      });
      if (!res.ok) return [];
      const data = (await res.json()) as { data?: Array<{ id?: unknown }>; models?: Array<{ id?: unknown }> };
      const rawList = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
      const ids = rawList
        .map((m) => (m && typeof m.id === 'string' ? m.id.trim() : ''))
        .filter(Boolean);
      cachedModels = { at: now, ids };
      return ids;
    } catch {
      return [];
    }
  }

  async function invokeSingle(
    model: string,
    req: LlmCompletionRequest,
    signal: AbortSignal
  ): Promise<LlmCompletionResponse> {
    const maxTokens = req.maxTokens ?? 1400;
    if (apiStyle === 'anthropic') {
      const res = await fetchFn(`${baseUrl}/v1/messages`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'anthropic-version': '2023-06-01',
          ...authHeaders(),
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          temperature: 0.2,
          system: req.systemPrompt,
          messages: [{ role: 'user', content: req.userPrompt }],
        }),
        signal,
      });
      if (!res.ok) {
        const snippet = (await res.text().catch(() => '')).slice(0, 200);
        throw new Error(`Gateway HTTP ${res.status} for ${model}${snippet ? ': ' + snippet : ''}`);
      }
      const payload = (await res.json()) as Record<string, unknown>;
      const usage = payload.usage as { input_tokens?: number; output_tokens?: number } | undefined;
      return {
        text: extractAnthropicText(payload),
        model: typeof payload.model === 'string' && payload.model ? payload.model : model,
        provider: 'h2a-gateway-anthropic',
        usage: usage
          ? { inputTokens: usage.input_tokens, outputTokens: usage.output_tokens }
          : undefined,
      };
    }

    const res = await fetchFn(`${baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: req.systemPrompt },
          { role: 'user', content: req.userPrompt },
        ],
      }),
      signal,
    });
    if (!res.ok) {
      const snippet = (await res.text().catch(() => '')).slice(0, 200);
      throw new Error(`Gateway HTTP ${res.status} for ${model}${snippet ? ': ' + snippet : ''}`);
    }
    const payload = (await res.json()) as Record<string, unknown>;
    const usage = payload.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined;
    return {
      text: extractOpenAiText(payload),
      model: typeof payload.model === 'string' && payload.model ? payload.model : model,
      provider: 'h2a-gateway-openai',
      usage: usage
        ? { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens }
        : undefined,
    };
  }

  return {
    name: `h2a-gateway-${apiStyle}`,
    defaultModel,
    fallbackModel,
    listModels,
    async complete(req: LlmCompletionRequest): Promise<LlmCompletionResponse> {
      const timeoutMs = Math.max(50, req.timeoutMs ?? defaultTimeoutMs);
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(new Error(`LLM request timed out after ${timeoutMs} ms`)), timeoutMs);

      try {
        const primaryReq = (req.model || defaultModel).trim();
        let candidates: string[] = [primaryReq];
        if (fallbackModel && fallbackModel !== primaryReq) {
          candidates.push(fallbackModel);
        }

        if (discoverEnabled) {
          // Short discovery budget (max 4 s, bounded by total timeout)
          const discAc = new AbortController();
          const discTimer = setTimeout(() => discAc.abort(), Math.min(4_000, Math.floor(timeoutMs / 3)));
          const onParentAbort = () => discAc.abort();
          ac.signal.addEventListener('abort', onParentAbort, { once: true });
          try {
            const avail = await listModels(discAc.signal);
            if (avail.length > 0) {
              const resolved: string[] = [];
              for (const c of candidates) {
                const m = matchModelId(c, avail);
                if (m && !resolved.includes(m)) resolved.push(m);
              }
              if (resolved.length > 0) candidates = resolved;
            }
          } finally {
            clearTimeout(discTimer);
            ac.signal.removeEventListener('abort', onParentAbort);
          }
        }

        let lastErr: unknown;
        for (const model of candidates) {
          if (ac.signal.aborted) break;
          try {
            return await invokeSingle(model, req, ac.signal);
          } catch (err) {
            lastErr = err;
            if (ac.signal.aborted) break;
          }
        }
        throw lastErr instanceof Error ? lastErr : new Error(String(lastErr || 'LLM completion failed'));
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Extension point: @sentropic/cluster-mesh enrolled service seat (future pod mode)
// ---------------------------------------------------------------------------
// Verdict (2026-11-25): service seats for Kubernetes pods are not yet available in
// @sentropic/cluster-mesh (application gateway access is in status "proposed", flag off).
// Friday keynote uses the stage laptop fallback (`polls/analyst/` -> local h2a gateway).
// Once pod service seats ship in @sentropic/cluster-mesh, implement `complete()` below
// against the enrolled seat client without touching analysis.ts or RoomView.svelte.

export type ClusterMeshSeatConfig = {
  clusterMeshUrl: string;
  seatId: string;
  seatToken?: string;
  defaultModel?: string;
  fallbackModel?: string;
};

export function createClusterMeshSeatAdapter(cfg: ClusterMeshSeatConfig): LlmAdapter {
  const defaultModel = (cfg.defaultModel || DEFAULT_LLM_MODEL).trim();
  const fallbackModel = (cfg.fallbackModel ?? FALLBACK_LLM_MODEL).trim() || undefined;
  return {
    name: 'cluster-mesh-seat',
    defaultModel,
    fallbackModel,
    async complete(): Promise<LlmCompletionResponse> {
      throw new Error(
        `cluster-mesh pod service seat (${cfg.seatId || 'unset'} @ ${cfg.clusterMeshUrl || 'unset'}) is not active yet (status: proposed). Use polls/analyst/ via local h2a gateway http://127.0.0.1:3002.`
      );
    },
  };
}
