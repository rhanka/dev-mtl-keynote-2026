// Operations of the live poll for the /dev/mtl 2026 keynote (shared library, imported by review/remote):
//   - poll mode (rehearsal | live): rehearsal allows reset/purge/simulate at every run of the deck,
//     live protects the real run (destructive actions need an explicit force);
//   - JSON backups written BEFORE every destructive action (DATA_DIR/backups/<id>.json, optional S3 copy);
//   - synthetic participants (calibrated generator of polls/src/sim-engine.js, seedable) and their arrival plan;
//   - the pre-rendered "faits marquants" slide payload (LLM dossier, or deterministic rules flagged "sans LLM").
// No e-mail, no email HMAC, no company name ever enters a backup, a synthetic row or the slide payload.
import fs from 'node:fs';
import path from 'node:path';
import { generateCohort } from '../../src/sim-engine.js';
import { MIN_CELL_SIZE, isDepthMode, isScopeMode, scrubOpenFeedback, validateAnswers } from './analytics.ts';
import type { AnswersMap, DepthMode, FormatId, PollResults, ScopeMode, StoredSubmission } from './analytics.ts';
import { buildAggregateCatalog, buildRuleBasedAnalysis } from './analysis.ts';
import type { MetricEntry, PollAnalysisDossier, SectorId } from './analysis.ts';
import { putObject } from './s3.ts';
import type { S3Config } from './s3.ts';

// ---------------------------------------------------------------------------
// Mode
// ---------------------------------------------------------------------------

export type PollMode = 'rehearsal' | 'live';
export const POLL_MODES: readonly PollMode[] = ['rehearsal', 'live'];
export const DEFAULT_POLL_MODE: PollMode = 'rehearsal';

export function isPollMode(raw: unknown): raw is PollMode {
  return raw === 'rehearsal' || raw === 'live';
}

// ---------------------------------------------------------------------------
// Backups
// ---------------------------------------------------------------------------

export type BackupPayload = {
  formatId: FormatId;
  status: 'open' | 'closed';
  mode: PollMode;
  rev: number;
  submissions: (StoredSubmission & { simulated: boolean })[];
  openFeedback: { text: string; simulated: boolean }[];
  analysis: PollAnalysisDossier | null;
  counts: { submissions: number; simulated: number; real: number; openFeedback: number; companyNames: number; enrollments: number };
};

export type BackupInfo = {
  id: string;
  createdAt: string;
  reason: string;
  mode: PollMode;
  formatId: FormatId;
  counts: BackupPayload['counts'];
  bytes: number;
  file: string | null;
  s3Key: string | null;
  s3Error?: string;
};

export type BackupSinkOptions = {
  /** Directory of the JSON files (DATA_DIR/backups). Absent: backups are kept in memory only (tests). */
  dir?: string | null;
  /** Optional S3 copy (key: <prefix>/poll-backups/<id>.json). */
  s3?: S3Config | null;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** Maximum number of entries returned by list() (most recent first). */
  maxList?: number;
};

const BACKUP_ID_RE = /^[0-9]{8}T[0-9]{6}(?:[0-9]{3})?Z-[a-z0-9-]{1,40}$/;

export function isBackupId(raw: unknown): raw is string {
  return typeof raw === 'string' && BACKUP_ID_RE.test(raw);
}

function backupIdOf(nowMs: number, reason: string, taken: (id: string) => boolean): string {
  const base = new Date(nowMs).toISOString().replace(/[-:]/g, '').replace(/\.(\d{3})Z$/, '$1Z');
  const slug = reason.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'manual';
  let id = `${base}-${slug}`;
  for (let i = 2; taken(id); i++) id = `${base}-${slug}-${i}`;
  return id;
}

export function createBackupSink(opts: BackupSinkOptions = {}) {
  const now = opts.now || (() => Date.now());
  const dir = opts.dir ? path.resolve(opts.dir) : null;
  const memory = new Map<string, { info: BackupInfo; body: string }>();
  const maxList = opts.maxList ?? 200;

  const fileOf = (id: string) => (dir ? path.join(dir, id + '.json') : null);
  const taken = (id: string) => memory.has(id) || (dir ? fs.existsSync(path.join(dir, id + '.json')) : false);

  /** Writes the backup synchronously to disk (before any purge), then copies it to S3 when configured. */
  async function write(payload: BackupPayload, reason: string): Promise<BackupInfo> {
    const t = now();
    const id = backupIdOf(t, reason, taken);
    const createdAt = new Date(t).toISOString();
    const doc = { schema: 'keynote-poll/backup@1', id, createdAt, reason, ...payload };
    const body = JSON.stringify(doc);
    const file = fileOf(id);
    if (file && dir) {
      fs.mkdirSync(dir, { recursive: true });
      const tmp = file + '.tmp';
      fs.writeFileSync(tmp, body, { mode: 0o600 });
      fs.renameSync(tmp, file);
    }
    const info: BackupInfo = {
      id,
      createdAt,
      reason,
      mode: payload.mode,
      formatId: payload.formatId,
      counts: payload.counts,
      bytes: Buffer.byteLength(body),
      file: file ? path.basename(file) : null,
      s3Key: null,
    };
    if (opts.s3) {
      const key = (opts.s3.prefix ? opts.s3.prefix.replace(/^\/|\/$/g, '') + '/' : '') + 'poll-backups/' + id + '.json';
      try {
        await putObject(opts.s3, key, body, 'application/json', opts.fetchImpl || fetch);
        info.s3Key = key;
      } catch (e) {
        info.s3Error = e instanceof Error ? e.message.slice(0, 200) : String(e).slice(0, 200);
      }
    }
    if (!file) memory.set(id, { info, body });
    return info;
  }

  function list(): BackupInfo[] {
    const out: BackupInfo[] = [];
    if (dir && fs.existsSync(dir)) {
      for (const name of fs.readdirSync(dir)) {
        if (!name.endsWith('.json')) continue;
        const id = name.slice(0, -5);
        if (!isBackupId(id)) continue;
        try {
          const body = fs.readFileSync(path.join(dir, name), 'utf8');
          const doc = JSON.parse(body) as Partial<BackupPayload> & { createdAt?: string; reason?: string };
          out.push({
            id,
            createdAt: String(doc.createdAt || ''),
            reason: String(doc.reason || ''),
            mode: isPollMode(doc.mode) ? doc.mode : DEFAULT_POLL_MODE,
            formatId: (doc.formatId || 'v2') as FormatId,
            counts: doc.counts as BackupPayload['counts'],
            bytes: Buffer.byteLength(body),
            file: name,
            s3Key: null,
          });
        } catch {
          // unreadable file: skipped from the listing, never deleted
        }
      }
    }
    for (const { info } of memory.values()) out.push(info);
    out.sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
    return out.slice(0, maxList);
  }

  /** Full JSON document of one backup (admin only), or null. */
  function read(id: string): string | null {
    if (!isBackupId(id)) return null;
    const m = memory.get(id);
    if (m) return m.body;
    const file = fileOf(id);
    if (file && fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
    return null;
  }

  return { write, list, read, dir };
}

export type BackupSink = ReturnType<typeof createBackupSink>;

// ---------------------------------------------------------------------------
// Synthetic participants
// ---------------------------------------------------------------------------

export const DEFAULT_SIMULATION_COUNT = 147;
export const DEFAULT_SIMULATION_DURATION_SEC = 240;
export const MAX_SIMULATION_COUNT = 2000;
export const MAX_SIMULATION_DURATION_SEC = 3600;
export const DEFAULT_SIMULATION_SEED = 20261127;

export type SyntheticParticipant = {
  index: number;
  seed: number;
  locale: 'fr' | 'en';
  defaultScope: ScopeMode;
  depthMode: DepthMode;
  selectedThemes: string[];
  answers: AnswersMap;
  /** Answers saved in the draft at arrival (first part of the questionnaire). */
  draftAnswers: AnswersMap;
  isComplete: boolean;
  answeredCount: number;
  respondentType: string | null;
  openFeedback: string | null;
  /** Fill time in ms between arrival (draft) and submit, before scaling to the run duration. */
  fillMs: number;
};

// Plausible open answers of a developer-conference audience in Montréal (FR/EN), no name, no company, no digit.
const OPEN_FEEDBACK_FR = [
  'On a branché un agent sur la revue de code, mais personne ne sait qui valide vraiment les décisions.',
  'Le plus dur, ce n’est pas l’outil, c’est de garder le contexte du projet entre deux sessions.',
  'Chez nous la sécurité bloque encore tout usage sur le code client, on teste seulement en perso.',
  'J’aimerais des exemples concrets de garde-fous en intégration continue avec des agents.',
  'Les juniors apprennent moins vite quand l’agent écrit tout, il faut repenser le mentorat.',
  'On gagne du temps sur les tests, on en perd sur la relecture des grosses demandes de fusion.',
  'La mémoire du dépôt en fichiers texte versionnés, c’est ce qui a tout changé pour notre équipe.',
  'Mon rôle glisse vers la spécification et l’arbitrage, je code beaucoup moins qu’avant.',
  'Difficile de mesurer le vrai gain : la direction veut des chiffres, l’équipe veut de la stabilité.',
  'Les agents en parallèle, c’est puissant, mais la fusion des branches devient le goulot.',
  'On manque de formation encadrée, chacun bricole ses propres prompts dans son coin.',
  'Je reste prudent : beaucoup de code jetable, et la dette arrive plus vite qu’on pense.',
  'Le passage à l’échelle dans une grande organisation demande une gouvernance claire des décisions.',
  'Super keynote, j’aimerais voir comment vous tracez les décisions cachées prises par l’agent.',
  'L’IA aide surtout pour la documentation et la migration de vieux code, moins pour l’architecture.',
];
const OPEN_FEEDBACK_EN = [
  'We plugged an agent into code review, but nobody knows who actually signs off on decisions.',
  'The hard part is not the tool, it is keeping project context alive between sessions.',
  'Security still blocks any use on client code at work, so I only experiment on side projects.',
  'I would love concrete examples of CI guardrails when agents open pull requests.',
  'Juniors learn slower when the agent writes everything; mentoring has to change.',
  'We save time on tests and lose it again reviewing huge pull requests.',
  'Versioned plain-text memory in the repo was the turning point for our team.',
  'My role is shifting toward specs and trade-offs; I write far less code than before.',
  'Running agents in parallel is great until merging branches becomes the bottleneck.',
  'No structured training yet, everyone tweaks their own prompts on their own.',
  'Great talk, I want to see how you trace the hidden decisions an agent makes.',
  'AI helps most with docs and legacy migrations, much less with architecture.',
];

type CohortRow = {
  enrolled: boolean;
  returned: boolean;
  submitted: boolean;
  complete: boolean;
  partial: boolean;
  defaultScope: string;
  depthMode: string;
  selectedThemes: string[];
  a: Record<string, unknown>;
  hasOpenFeedback: boolean;
};

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const cohortCache = new Map<number, SyntheticParticipant[]>();

function buildParticipants(seed: number, wanted: number): SyntheticParticipant[] {
  // The cohort of sim-engine.js has a stable prefix: person i is the same whatever the cohort size,
  // so growing the cohort never changes the participants already generated for this seed.
  let openers = Math.max(64, Math.ceil(wanted * 1.6) + 16);
  for (;;) {
    const rows = generateCohort(openers, 10, 38, 48, seed) as CohortRow[];
    const out: SyntheticParticipant[] = [];
    const extra = mulberry(seed ^ 0x5eed);
    for (const row of rows) {
      const r1 = extra();
      const r2 = extra();
      const r3 = extra();
      const r4 = extra();
      if (!row.submitted) continue;
      const defaultScope: ScopeMode = isScopeMode(row.defaultScope) ? row.defaultScope : 'enterprise';
      const depthMode: DepthMode = isDepthMode(row.depthMode) ? row.depthMode : 'fast';
      const checked = validateAnswers('v2', row.a, {
        allowEmpty: false,
        defaultScope,
        depthMode,
        selectedThemes: row.selectedThemes,
      });
      if (!checked.ok) continue;
      const locale: 'fr' | 'en' = r1 < 0.62 ? 'fr' : 'en';
      let openFeedback: string | null = null;
      if (row.hasOpenFeedback) {
        const pool = locale === 'fr' ? OPEN_FEEDBACK_FR : OPEN_FEEDBACK_EN;
        const scrubbed = scrubOpenFeedback(pool[Math.floor(r2 * pool.length)]);
        openFeedback = scrubbed.ok ? scrubbed.value : null;
      }
      const keys = Object.keys(checked.answers);
      const draftAnswers: AnswersMap = {};
      for (const k of keys.slice(0, Math.max(1, Math.floor(keys.length / 2)))) draftAnswers[k] = checked.answers[k];
      const fillBase = depthMode === 'deep' ? 210_000 + r3 * 240_000 : 80_000 + r3 * 70_000;
      out.push({
        index: out.length,
        seed,
        locale,
        defaultScope,
        depthMode,
        selectedThemes: depthMode === 'deep' ? row.selectedThemes : [],
        answers: checked.answers,
        draftAnswers,
        isComplete: checked.isComplete,
        answeredCount: checked.answeredCount,
        respondentType: checked.respondentType,
        openFeedback,
        fillMs: Math.round(fillBase * (0.85 + 0.3 * r4)),
      });
    }
    if (out.length >= wanted || openers >= wanted * 8 + 512) return out;
    openers *= 2;
  }
}

/** The `count` first synthetic participants of a seed (deterministic, validated against the real questionnaire). */
export function generateSyntheticParticipants(count: number, seed = DEFAULT_SIMULATION_SEED): SyntheticParticipant[] {
  const n = Math.max(0, Math.min(MAX_SIMULATION_COUNT, Math.floor(count)));
  const s = Math.floor(seed) >>> 0;
  let cached = cohortCache.get(s);
  if (!cached || cached.length < n) {
    cached = buildParticipants(s, Math.max(n, 200));
    if (cohortCache.size >= 8) cohortCache.clear();
    cohortCache.set(s, cached);
  }
  return cached.slice(0, n);
}

/** One synthetic participant (index-th of the seed), for the external injector driving arrivals itself. */
export function syntheticParticipantAt(index: number, seed = DEFAULT_SIMULATION_SEED): SyntheticParticipant | null {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_SIMULATION_COUNT) return null;
  const list = generateSyntheticParticipants(index + 1, seed);
  return list[index] || null;
}

export type ArrivalEvent = { atMs: number; kind: 'arrive' | 'submit'; index: number };

/**
 * Arrival plan over the run: people scan the QR code in a burst then a tail (first ~60 % of the run),
 * save a draft, and submit after their fill time (scaled down to fit the run). Sorted by time.
 */
export function planArrivals(participants: SyntheticParticipant[], durationMs: number, seed = DEFAULT_SIMULATION_SEED): ArrivalEvent[] {
  const r = mulberry((Math.floor(seed) >>> 0) ^ 0xa11ce);
  const events: ArrivalEvent[] = [];
  const d = Math.max(0, durationMs);
  for (const p of participants) {
    // Skewed early: most people scan right after the QR code shows up.
    const u = r();
    const arriveAt = d * 0.6 * Math.pow(u, 1.8);
    const scale = d > 0 ? Math.min(1, (d * 0.55) / 150_000) : 0;
    const submitAt = Math.min(d, arriveAt + Math.max(d > 0 ? 1000 : 0, p.fillMs * scale));
    events.push({ atMs: Math.round(arriveAt), kind: 'arrive', index: p.index });
    events.push({ atMs: Math.round(submitAt), kind: 'submit', index: p.index });
  }
  events.sort((a, b) => a.atMs - b.atMs || (a.kind === b.kind ? a.index - b.index : a.kind === 'arrive' ? -1 : 1));
  return events;
}

/** Synthetic participant key (never an e-mail): used in place of an email HMAC for enrollments and drafts. */
export function syntheticKey(runId: string, index: number): string {
  return `sim:${runId}:${index}`;
}

// ---------------------------------------------------------------------------
// Pre-rendered "faits marquants" slide
// ---------------------------------------------------------------------------

export type SlideFact = {
  text: string;
  sector: SectorId;
  /** Numbers quoted in the text, straight from the server aggregates (k-anonymity rules already applied). */
  figures: { metricId: string; kind: 'pct' | 'count'; value: number; n: number; denom?: number }[];
};

export type SlidePayload = {
  schema: 'keynote-poll/slide@1';
  generatedAt: string;
  /** Data version the facts were computed on, and the current one; stale = responses arrived since. */
  rev: number;
  currentRev: number;
  stale: boolean;
  status: 'open' | 'closed';
  mode: PollMode;
  llm: boolean;
  /** "sans LLM" / "without LLM" when the deterministic rules produced the facts. */
  badge: { fr: string; en: string } | null;
  source: 'llm' | 'rules-fallback' | 'empty';
  model: string;
  /** When the model (or the rules) wrote the wording; numbers are always re-injected from the current aggregates. */
  analysisGeneratedAt: string;
  fallbackReason?: string;
  counts: {
    submitted: number;
    complete: number;
    partial: number;
    enrolled: number;
    simulated: number;
    real: number;
    lowN: boolean;
  };
  fr: { title: string; facts: SlideFact[]; takeaway: string; notice: string };
  en: { title: string; facts: SlideFact[]; takeaway: string; notice: string };
};

export const SANS_LLM_BADGE = { fr: 'sans LLM', en: 'without LLM' } as const;

function figuresOf(metricIds: string[], metrics: Record<string, MetricEntry>): SlideFact['figures'] {
  const out: SlideFact['figures'] = [];
  for (const id of metricIds) {
    const m = metrics[id];
    if (!m) continue;
    out.push({ metricId: id, kind: m.kind, value: m.value, n: m.n, ...(m.denom !== undefined ? { denom: m.denom } : {}) });
  }
  return out;
}

/**
 * Builds the slide from a dossier (LLM dossier when present and for the current format, otherwise deterministic rules
 * computed on the current aggregates). Keeps 3 to 5 facts that quote at least one number.
 */
export function buildSlidePayload(
  results: PollResults,
  dossier: PollAnalysisDossier | null,
  opts: { mode: PollMode; simulated: number; nowIso?: string; fallbackReason?: string }
): SlidePayload {
  const nowIso = opts.nowIso || new Date().toISOString();
  const useLlm = !!dossier && dossier.source === 'llm' && dossier.formatId === results.format.id && dossier.submitted > 0;
  const d: PollAnalysisDossier = useLlm
    ? (dossier as PollAnalysisDossier)
    : buildRuleBasedAnalysis(results, { nowIso, fallbackReason: opts.fallbackReason || 'no_llm_dossier' });
  const catalog = buildAggregateCatalog(results);
  const empty = results.funnel.submitted < MIN_CELL_SIZE;
  const block = (lang: 'fr' | 'en') => {
    const b = d[lang];
    const facts: SlideFact[] = [];
    for (const f of b.findings) {
      if (facts.length >= 5) break;
      const figures = figuresOf(f.metricIds, catalog.metrics);
      // An LLM dossier made on an older rev may cite a metric masked since then: keep its own reinjected text,
      // but only facts whose numbers are still published by the current aggregates.
      // A headline fact always quotes at least one published number.
      if (empty || figures.length === 0) continue;
      facts.push({ text: f.text, sector: f.sector, figures });
    }
    return { title: b.title, facts, takeaway: b.lifecycleTakeaway, notice: b.notice };
  };
  const simulated = Math.max(0, Math.min(opts.simulated, results.funnel.submitted));
  return {
    schema: 'keynote-poll/slide@1',
    generatedAt: nowIso,
    rev: d.rev,
    currentRev: results.rev,
    // Stale when responses arrived since the dossier (rev also moves when the dossier itself is stored).
    stale: d.submitted !== results.funnel.submitted,
    status: results.status,
    mode: opts.mode,
    llm: useLlm,
    badge: useLlm ? null : { ...SANS_LLM_BADGE },
    source: empty ? 'empty' : useLlm ? 'llm' : 'rules-fallback',
    model: d.model,
    analysisGeneratedAt: d.generatedAt,
    ...(useLlm ? {} : { fallbackReason: d.fallbackReason || opts.fallbackReason || 'no_llm_dossier' }),
    counts: {
      submitted: results.funnel.submitted,
      complete: results.funnel.complete,
      partial: results.funnel.partial,
      enrolled: results.funnel.enrolled,
      simulated,
      real: results.funnel.submitted - simulated,
      lowN: results.funnel.lowN,
    },
    fr: block('fr'),
    en: block('en'),
  };
}
