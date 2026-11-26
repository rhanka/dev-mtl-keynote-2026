// Automatic translation of the local script editor ("Éditable" mode, review/src/editor.js). EDIT=1 only, loopback only:
// review/server.mjs mounts it under /__review/api. The browser never talks to the gateway and never sees a key.
//   POST /translate   { scenario?, chapter, from: 'fr' | 'en', to: 'en' | 'fr',
//                       segments: [{ text, before?, after?, was? }] }      text = one passage (between two ¶), its ◆ included
//                     -> { ok: true, model, segments: [{ text }] }        same number of ◆ in each passage, never a ¶ or a §
//                     -> { ok: false, code: 'gateway-down' | 'timeout' | 'no-model' | 'error' | 'bad_request', error }
//   GET  /translate/status -> { available, code?, error?, model?, models: n, base }
// Gateway = llm-mesh, same contract as polls/server/src/llm-adapter.ts: GET /v1/models, then POST /v1/chat/completions
// (OpenAI shape, default) or POST /v1/messages (Anthropic shape). The model is picked AT CALL TIME in the live catalog:
// a Haiku at low effort, else a fast Gemini flash, else a small/fast model, else anything; a model that fails is left aside
// for a few minutes and the next one is tried. One request per passage, a few at a time, one overall deadline, no retry loop.
// Env: LLM_MESH_URL (http://127.0.0.1:3002) · LLM_MESH_TOKEN | H2A_GATEWAY_TOKEN | ANTHROPIC_API_KEY (Bearer, never logged)
//      LLM_API_STYLE (openai | anthropic) · LIVE_TRANSLATE_MODEL (forces the model) · LIVE_TRANSLATE_TIMEOUT_MS (15000)
import * as defaultStore from './script-store.mjs';

export const DOWN = 'traduction indisponible : passerelle llm-mesh arrêtée';
export const DEFAULT_URL = 'http://127.0.0.1:3002';
const CUE = '◆', PARA = '¶', SECT = '§';
const BANNED_WORD = String.fromCharCode(104, 111, 110, 110, 234, 116, 101); // owner rule: this French word is never written (script-text.js refuses it)
const BANNED = new RegExp(String.fromCharCode(104, 111, 110, 110) + '[\\u00eae]te', 'i');
const tidy = (s) => String(s == null ? '' : s).replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');
const count = (s) => String(s).split(CUE).length - 1;

/** Gateway settings from the environment. The token stays in this process. */
export function gatewayConfig(env = process.env) {
  const n = +env.LIVE_TRANSLATE_TIMEOUT_MS;
  return {
    baseUrl: String(env.LLM_MESH_URL || DEFAULT_URL).trim().replace(/\/+$/, ''),
    token: String(env.LLM_MESH_TOKEN || env.H2A_GATEWAY_TOKEN || env.ANTHROPIC_API_KEY || '').trim(),
    style: env.LLM_API_STYLE === 'anthropic' ? 'anthropic' : 'openai',
    model: String(env.LIVE_TRANSLATE_MODEL || '').trim(),
    timeoutMs: n >= 200 ? n : 15000,
  };
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
/** The catalog id a requested name stands for (exact, case, then a loose match), or null. */
export function matchModel(requested, ids) {
  if (!requested) return null; const low = requested.toLowerCase(), n = norm(requested);
  return ids.find((m) => m === requested) || ids.find((m) => m.toLowerCase() === low) || ids.find((m) => norm(m).endsWith(n)) || ids.find((m) => norm(m).includes(n)) || null;
}
const EFFORT = /(^|[^a-z])(minimal|low|medium|high|xhigh|max)([^a-z]|$)/;
const effortOf = (id) => (EFFORT.exec(id.toLowerCase()) || [])[2] || '';
const NOT_CHAT = /(embed|whisper|tts|speech|transcri|image|vision-only|rerank|moderation|dall|imagen|veo|audio)/;
/**
 * The models to try, best first: a Haiku (low effort first), then a Gemini flash (low first), then a small / fast model, then
 * the rest; `forced` (LIVE_TRANSLATE_MODEL) goes first whatever it is. Ids that are clearly not chat models are left out.
 */
export function rankModels(ids, forced) {
  const tier = (s) => (/haiku/.test(s) ? 0 : /flash/.test(s) ? 1 : /(^|[^a-z])(mini|nano|lite|fast|small|instant|turbo)([^a-z]|$)/.test(s) ? 2 : 3);
  const effort = (s) => ({ minimal: 0, low: 0, '': 1, medium: 2, high: 3, xhigh: 4, max: 5 }[effortOf(s)]);
  const list = ids.filter((id) => !NOT_CHAT.test(id.toLowerCase())).map((id, k) => ({ id, k, t: tier(id.toLowerCase()), e: effort(id) })).sort((a, b) => a.t - b.t || a.e - b.e || a.k - b.k).map((x) => x.id);
  if (!forced) return list;
  const hit = matchModel(forced, ids) || forced;
  return [hit, ...list.filter((id) => id !== hit)];
}

/**
 * Makes `out` carry exactly as many ◆ as `source`. When the model kept them, nothing moves; otherwise they are all put back
 * at the same share of the passage, on a word start (start and end stay start and end).
 */
export function fixCues(source, out) {
  const n = count(source); out = tidy(String(out).split(PARA).join(' ').split(SECT).join(' '));
  if (count(out) === n) return out.replace(/(^| )◆ (?=\S)/g, '$1' + CUE); // kept by the model: a ◆ sticks to the word it comes before
  const clean = tidy(out.split(CUE).join(' ')); if (!n) return clean;
  const size = (t) => t.replace(/\s/g, '').length, all = size(source.split(CUE).join('')) || 1, parts = source.split(CUE);
  const shares = []; let seen = 0; for (let j = 0; j < parts.length - 1; j++) { seen += size(parts[j]); shares.push(seen / all); }
  const starts = [0]; for (let i = 1; i < clean.length; i++) if (clean[i - 1] === ' ') starts.push(i); starts.push(clean.length);
  const total = size(clean) || 1, at = shares.map((f) => { if (f <= 0) return 0; if (f >= 1) return clean.length; let best = 0, d = Infinity; for (const s of starts) { const x = Math.abs(size(clean.slice(0, s)) / total - f); if (x < d) { d = x; best = s; } } return best; });
  let text = '', from = 0; at.forEach((p) => { text += clean.slice(from, p) + CUE; from = p; });
  return text + clean.slice(from);
}
/** What a model answered, as one passage: no code fence, no wrapping quotes, no "Translation:" label. */
export function cleanAnswer(t) {
  let s = String(t || '').trim().replace(/^```[a-z]*\s*/i, '').replace(/\s*```$/, '').trim();
  s = s.replace(/^(traduction|translation)\s*:\s*/i, '');
  const m = /^["«“]\s*([\s\S]*?)\s*["»”]$/.exec(s); if (m && !/["«“»”]/.test(m[1])) s = m[1];
  return tidy(s);
}

const NAME = { fr: 'French', en: 'English' };
/** The two messages of one passage. `ref` = { fr: [...], en: [...], check } of the chapter (tone, vocabulary, the author's notes). */
export function buildPrompt({ from, to, text, before, after, was, ref }) {
  const n = count(text), sys = [
    'You translate ONE passage of the spoken narration of a tech keynote (/dev/mtl 2026, Montréal) from ' + NAME[from] + ' to ' + NAME[to] + '. The passage is said aloud by the speaker and shown as a subtitle.',
    'Voice: first person, spoken, direct, short sentences, no marketing tone. Keep the meaning, the rhythm and the punctuation style of the source; do not add or drop information; keep it about as long as the source.',
    'Never translate or alter: "/dev/mtl", proper nouns, people, companies, product and project names, acronyms, code and file names, numbers and years. Keep established tech terms the way the reference narration of the chapter uses them.',
    to === 'fr' ? 'French: natural Québec/France-neutral conference French, « on » and « je » as in the reference, straight apostrophes as in the reference. Never use the word "' + BANNED_WORD + '" or its derivatives (use "franc", "sincère", "factuel", "juste" instead).' : 'English: plain international English, contractions only when the reference uses them.',
    n ? 'The source holds ' + n + ' sync mark(s) "' + CUE + '": each one sits right before the word on which an action fires. Your translation must hold exactly ' + n + ' "' + CUE + '", in the same order, each right before the word that carries the same meaning.' : 'Do not write the character "' + CUE + '".',
    'Never write "' + PARA + '" or "' + SECT + '". Answer with the translation only: one line, no quotes, no comment.',
  ].join('\n');
  const lines = [];
  if (ref && (ref.fr || []).length && (ref.en || []).length) lines.push('Reference narration of this chapter (tone and vocabulary; it may be out of date for the passage itself):', 'FR: ' + ref.fr.join(' / '), 'EN: ' + ref.en.join(' / '));
  if (ref && ref.check) lines.push('Author notes on this chapter: ' + String(ref.check).slice(0, 600));
  if (before) lines.push('Previous passage (context, do not translate): ' + tidy(before));
  if (after) lines.push('Next passage (context, do not translate): ' + tidy(after));
  if (was) lines.push('Current ' + NAME[to] + ' text of this passage (reuse its wording where it still matches the source): ' + tidy(String(was).split(CUE).join('')));
  lines.push('Passage to translate into ' + NAME[to] + ':', tidy(text));
  return { system: sys, user: lines.join('\n') };
}

class TranslateError extends Error { constructor(code, message) { super(message); this.code = code; } }
const isAbort = (e) => !!e && (e.name === 'AbortError' || e.name === 'TimeoutError');

/**
 * @param opts { env?, baseUrl?, token?, style?, model?, timeoutMs?, fetch?, log? }   explicit values win over the environment
 * → { translate({ from, to, segments, ref }) → { model, segments: [{ text }] }  (throws TranslateError), status(), pick() }
 */
export function createTranslator(opts = {}) {
  const cfg = { ...gatewayConfig(opts.env || process.env) }; for (const k of ['baseUrl', 'token', 'style', 'model', 'timeoutMs']) if (opts[k] != null) cfg[k] = k === 'baseUrl' ? String(opts[k]).replace(/\/+$/, '') : opts[k];
  const fetchFn = opts.fetch || fetch, log = opts.log || (() => {});
  const auth = () => (!cfg.token ? {} : cfg.style === 'anthropic' ? { 'x-api-key': cfg.token } : { authorization: 'Bearer ' + cfg.token });
  let catalog = null, down = 0; const bad = new Map(); // model id -> time it failed

  async function models(signal) {
    const now = Date.now();
    if (catalog && now - catalog.at < 60000) return catalog.ids;
    if (now - down < 3000) throw new TranslateError('gateway-down', DOWN); // just seen down: answer at once
    let res;
    try { res = await fetchFn(cfg.baseUrl + '/v1/models', { headers: { accept: 'application/json', ...auth() }, signal: AbortSignal.any([signal, AbortSignal.timeout(Math.min(2500, cfg.timeoutMs))]) }); }
    catch (e) { if (signal.aborted) throw new TranslateError('timeout', 'traduction : délai dépassé'); down = Date.now(); throw new TranslateError('gateway-down', DOWN); } // refused, unreachable or mute: the gateway is not there
    if (!res.ok) { await res.text().catch(() => ''); throw new TranslateError('error', 'traduction : la passerelle llm-mesh refuse la liste des modèles (HTTP ' + res.status + ')'); }
    const data = await res.json().catch(() => ({})), raw = Array.isArray(data.data) ? data.data : Array.isArray(data.models) ? data.models : [];
    const ids = raw.map((m) => (typeof m === 'string' ? m : m && typeof m.id === 'string' ? m.id.trim() : '')).filter(Boolean);
    catalog = { at: now, ids }; return ids;
  }
  /** The models to try now, best first; the ones that failed in the last 5 minutes go last. */
  async function pick(signal = AbortSignal.timeout(cfg.timeoutMs)) {
    const ids = await models(signal), ranked = rankModels(ids, cfg.model), now = Date.now();
    if (!ranked.length) throw new TranslateError('no-model', 'traduction : la passerelle llm-mesh ne propose aucun modèle');
    const fresh = ranked.filter((id) => !(now - (bad.get(id) || 0) < 300000));
    return fresh.concat(ranked.filter((id) => !fresh.includes(id)));
  }
  async function post(url, headers, body, signal) {
    const res = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers, ...auth() }, body: JSON.stringify(body), signal });
    if (!res.ok) { const e = new Error('HTTP ' + res.status + ' ' + (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160)); e.status = res.status; throw e; }
    return res.json();
  }
  async function complete(model, p, maxTokens, signal) {
    if (cfg.style === 'anthropic') {
      const j = await post(cfg.baseUrl + '/v1/messages', { 'anthropic-version': '2023-06-01' }, { model, max_tokens: maxTokens, temperature: 0.2, system: p.system, messages: [{ role: 'user', content: p.user }] }, signal);
      const t = (Array.isArray(j.content) ? j.content : []).filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('');
      if (!t.trim()) throw new Error('empty answer'); return t;
    }
    const base = { model, max_tokens: maxTokens, messages: [{ role: 'system', content: p.system }, { role: 'user', content: p.user }] };
    let j;
    try { j = await post(cfg.baseUrl + '/v1/chat/completions', {}, { ...base, temperature: 0.2, ...(effortOf(model) ? {} : { reasoning_effort: 'low' }) }, signal); } // a model id without an effort of its own is asked for a low one
    catch (e) { if (e.status !== 400 && e.status !== 422) throw e; j = await post(cfg.baseUrl + '/v1/chat/completions', {}, base, signal); } // a gateway that refuses the extras gets the plain request
    const c = j && j.choices && j.choices[0] && j.choices[0].message ? j.choices[0].message.content : null;
    const t = typeof c === 'string' ? c : Array.isArray(c) ? c.map((x) => (x && typeof x.text === 'string' ? x.text : '')).join('') : '';
    if (!t.trim()) throw new Error('empty answer'); return t;
  }
  async function one(seg, ctx, state, signal) {
    const src = tidy(seg.text); if (!src.split(CUE).join('').trim()) return { text: src };
    const p = buildPrompt({ ...ctx, text: src, before: seg.before, after: seg.after, was: seg.was }), maxTokens = Math.min(1024, 160 + Math.ceil(src.length * 0.9));
    let last = null; const tried = new Set();
    for (;;) { // the model the first passage settled on is first for the others
      const model = state.models.find((m) => !tried.has(m)); if (!model || tried.size >= 3) break; tried.add(model);
      try {
        const text = fixCues(src, cleanAnswer(await complete(model, p, maxTokens, signal)));
        if (!text.split(CUE).join('').trim()) throw new Error('empty answer');
        if (ctx.to === 'fr' && BANNED.test(text)) throw new TranslateError('error', 'traduction refusée : un mot interdit par la règle du dépôt est proposé');
        state.used = state.used || model; return { text };
      } catch (e) {
        if (signal.aborted || isAbort(e)) throw new TranslateError('timeout', 'traduction : délai dépassé (' + cfg.timeoutMs + ' ms)');
        if (e instanceof TranslateError) throw e;
        last = e; bad.set(model, Date.now()); log('translate: ' + model + ' failed (' + String(e.message).slice(0, 120) + ')');
        if (e.cause && !e.status) { catalog = null; throw new TranslateError('gateway-down', DOWN); } // the connection itself broke
        state.models = state.models.filter((m) => m !== model).concat(model);
      }
    }
    throw new TranslateError('error', 'traduction : aucun modèle de la passerelle llm-mesh n’a répondu' + (last ? ' (' + String(last.message).slice(0, 100) + ')' : ''));
  }
  async function translate({ from, to, segments, ref }) {
    const signal = AbortSignal.timeout(cfg.timeoutMs), state = { models: await pick(signal), used: '', fails: 0 }, out = new Array(segments.length), ctx = { from, to, ref };
    if (segments.length) out[0] = await one(segments[0], ctx, state, signal); // the first one finds a model that answers
    let next = 1; const worker = async () => { while (next < segments.length) { const k = next++; out[k] = await one(segments[k], ctx, state, signal); } };
    await Promise.all(Array.from({ length: Math.min(4, Math.max(0, segments.length - 1)) }, worker));
    return { model: state.used, segments: out };
  }
  async function status() {
    try { const m = await pick(); return { available: true, model: m[0], models: m.length, base: cfg.baseUrl }; }
    catch (e) { return { available: false, code: e.code || 'error', error: e.message, models: 0, base: cfg.baseUrl }; }
  }
  return { translate, status, pick, config: () => ({ baseUrl: cfg.baseUrl, style: cfg.style, model: cfg.model, timeoutMs: cfg.timeoutMs, token: !!cfg.token }) };
}

/**
 * @param api      the Hono app of /__review/api
 * @param options  createTranslator options, plus { store?: { readScript, scenarioName }, translator? }
 */
export function registerTranslateRoutes(api, options = {}) {
  const tr = options.translator || createTranslator({ log: console.log, ...options }), store = options.store || defaultStore;
  const chapterRef = (scenario, id) => { try { const s = store.readScript(store.scenarioName ? store.scenarioName(scenario) : scenario), c = s.chapters.find((x) => x.id === id); return c ? { fr: c.fr || [], en: c.en || [], check: c.check || '' } : null; } catch (e) { return null; } };
  api.get('/translate/status', async (c) => c.json(await tr.status()));
  api.post('/translate', async (c) => {
    const b = await c.req.json().catch(() => null), langs = ['fr', 'en'];
    if (!b || !langs.includes(b.from) || !langs.includes(b.to) || b.from === b.to || !Array.isArray(b.segments) || !b.segments.length || b.segments.length > 40 || b.segments.some((s) => !s || typeof s.text !== 'string' || s.text.length > 4000)) return c.json({ ok: false, code: 'bad_request', error: 'expected { from, to, segments: [{ text }] }' }, 400);
    const t0 = Date.now(), str = (x) => (typeof x === 'string' ? x.slice(0, 2000) : '');
    try {
      const r = await tr.translate({ from: b.from, to: b.to, ref: b.chapter ? chapterRef(b.scenario, String(b.chapter)) : null, segments: b.segments.map((s) => ({ text: s.text, before: str(s.before), after: str(s.after), was: str(s.was) })) });
      console.log('translate', b.from + '→' + b.to, b.chapter || '', r.segments.length + ' passage(s)', r.model, (Date.now() - t0) + ' ms');
      return c.json({ ok: true, model: r.model, segments: r.segments });
    } catch (e) {
      const code = e.code || 'error';
      console.log('translate failed (' + code + '): ' + String(e.message || e).slice(0, 200));
      return c.json({ ok: false, code, error: e.code ? e.message : 'traduction : erreur — ' + String(e.message || e).slice(0, 200) }, code === 'gateway-down' ? 503 : code === 'timeout' ? 504 : 502);
    }
  });
  return tr;
}
