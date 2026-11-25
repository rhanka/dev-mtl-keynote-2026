// Privacy-safe LLM analysis engine for /dev/mtl 2026 live poll restitution:
//   - Extracts ONLY anonymous public aggregates (cells < 5 removed, no emails, no company names, no rows).
//   - Prompts the LLM with ASD-STE100 (~80%) clarity rules + fixed JSON template.
//   - Rejects ANY free number in model output: model must cite {{metric_id}} placeholders only.
//   - Reinjects exact figures from the server's own aggregate catalog.
//   - Falls back cleanly to last valid pass or deterministic rule-based dossier on timeout (60 s) or invalid output.
import promptTemplate from '../prompts/analyse.md';
import { MIN_CELL_SIZE, MIN_TYPE_SIZE, ORG_TYPES } from './analytics.ts';
import type { FormatId, OptionAggregate, PollResults, QuestionAggregate } from './analytics.ts';
import { DEFAULT_LLM_TIMEOUT_MS } from './llm-adapter.ts';
import type { LlmAdapter } from './llm-adapter.ts';

export type SectorId = 'room' | (typeof ORG_TYPES)[number];
export const VALID_SECTORS: readonly SectorId[] = ['room', ...ORG_TYPES];

export type MetricEntry = {
  id: string;
  kind: 'pct' | 'count';
  value: number;
  n: number;
  denom?: number;
  sector: SectorId;
  scope?: 'room' | 'enterprise' | 'personal';
  section?: string;
  questionId?: string;
  optionId?: string;
  labelFr: string;
  labelEn: string;
};

export type AggregateCatalog = {
  formatId: FormatId;
  status: 'open' | 'closed';
  rev: number;
  lowN: boolean;
  submitted: number;
  complete: number;
  partial: number;
  metrics: Record<string, MetricEntry>;
};

export type AnalysisFinding = {
  sector: SectorId;
  text: string;
  metricIds: string[];
};

export type AnalysisTension = {
  text: string;
  metricIds: string[];
};

export type LocalizedAnalysisBlock = {
  title: string;
  findings: AnalysisFinding[];
  tensions: AnalysisTension[];
  lifecycleTakeaway: string;
  notice: string;
};

export type AnalysisSource = 'llm' | 'rules-fallback';

export type PollAnalysisDossier = {
  schema: 'keynote-poll/analysis@1';
  source: AnalysisSource;
  model: string;
  provider: string;
  generatedAt: string;
  rev: number;
  formatId: FormatId;
  status: 'open' | 'closed';
  submitted: number;
  lowN: boolean;
  fr: LocalizedAnalysisBlock;
  en: LocalizedAnalysisBlock;
  fallbackReason?: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
};

export const ANALYSIS_NOTICES = {
  llm: {
    fr: 'Analyse générée par IA à partir des agrégats',
    en: 'AI-generated analysis from aggregates',
  },
  'rules-fallback': {
    fr: 'Analyse pré-écrite par règles à partir des agrégats (sans IA)',
    en: 'Rule-based pre-written analysis from aggregates (without AI)',
  },
} as const;

export const SECTOR_LABELS: Record<SectorId, { fr: string; en: string }> = {
  room: { fr: 'Salle entière', en: 'Whole room' },
  manuf: { fr: 'Manufacturier', en: 'Manufacturing' },
  services: { fr: 'Services', en: 'Services' },
  pme: { fr: 'PME', en: 'SME' },
  startup: { fr: 'Startup', en: 'Startup' },
  autre: { fr: 'Autre', en: 'Other' },
};

// Prohibited words / PII patterns rejected from any model output
const FORBIDDEN_RE = new RegExp(
  ['honn[êe]t', 'honest', '\\ba220\\b', '\\bairbus\\b', '\\bbombardier\\b', '\\bdoctolib\\b'].join('|'),
  'i'
);
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PLACEHOLDER_RE = /\{\{([a-z0-9:_-]+)\}\}/g;
const ANY_BRACE_RE = /\{\{[^}]*\}\}/g;

type CompositeSpec = {
  id: string;
  questionId: string;
  optionIds: string[];
  labelFr: string;
  labelEn: string;
};

const COMPOSITE_SPECS: CompositeSpec[] = [
  {
    id: 'ai_impact_pos',
    questionId: 'ai_impact_year',
    optionIds: ['imp_pos', 'imp_vpos'],
    labelFr: 'Effet plutôt ou très positif de l’IA générative sur l’année',
    labelEn: 'Mostly or very positive effect of generative AI over the year',
  },
  {
    id: 'ai_impact_neg',
    questionId: 'ai_impact_year',
    optionIds: ['imp_neg', 'imp_vneg'],
    labelFr: 'Effet plutôt ou très négatif de l’IA générative sur l’année',
    labelEn: 'Mostly or very negative effect of generative AI over the year',
  },
  {
    id: 'sdlc_low',
    questionId: 'sdlc',
    optionIds: ['m1', 'm2'],
    labelFr: 'Cycle logiciel aux niveaux initiaux (sans usage encadré ou essais isolés)',
    labelEn: 'Software lifecycle at early levels (no governed use or isolated trials)',
  },
  {
    id: 'sdlc_high',
    questionId: 'sdlc',
    optionIds: ['m4', 'm5'],
    labelFr: 'Agents intégrés au cycle ou livrant sous cadrage humain',
    labelEn: 'Agents built into the lifecycle or shipping under human framing',
  },
  {
    id: 'gov_low',
    questionId: 'governance',
    optionIds: ['g1', 'g2'],
    labelFr: 'Gouvernance absente ou limitée à une charte générale',
    labelEn: 'No governance rule or general usage policy only',
  },
  {
    id: 'review_pressure',
    questionId: 'review_bottleneck',
    optionIds: ['r_manual', 'r_queue'],
    labelFr: 'Revue ligne à ligne ou file de revue qui s’allonge',
    labelEn: 'Line-by-line review or growing review queue',
  },
  {
    id: 'hidden_any',
    questionId: 'hidden_decision',
    optionIds: ['hd_often', 'hd_sometimes'],
    labelFr: 'Travail d’agent déjà jeté à cause d’une décision cachée',
    labelEn: 'Agent output thrown away due to a hidden decision',
  },
  {
    id: 'deleg_high',
    questionId: 'autonomy',
    optionIds: ['c2', 'c3'],
    labelFr: 'Délégation par lot autonome ou agents en parallèle',
    labelEn: 'Delegation via autonomous batches or parallel agents',
  },
  {
    id: 'quotas_any',
    questionId: 'quotas',
    optionIds: ['q_week', 'q_month'],
    labelFr: 'Limite de quota ou de budget de jetons atteinte récemment',
    labelEn: 'Token quota or budget limit hit recently',
  },
  {
    id: 'role_shift_upstream',
    questionId: 'role_shift',
    optionIds: ['rs_spec', 'rs_decide'],
    labelFr: 'Travail qui grandit surtout sur les specs, la connaissance et la décision',
    labelEn: 'Work growing most in specs, knowledge, and decision-making',
  },
  {
    id: 'role_changed',
    questionId: 'career_role_change',
    optionIds: ['rc_scope', 'rc_title', 'rc_solo'],
    labelFr: 'Rôle, périmètre ou statut professionnel modifié avec l’IA cette année',
    labelEn: 'Role, scope or work status changed with AI this year',
  },
  {
    id: 'time_non_code',
    questionId: 'career_time_split',
    optionIds: ['ts_review', 'ts_spec', 'ts_orchestrate'],
    labelFr: 'Activité dominante consacrée à la revue, aux specs ou au pilotage d’agents',
    labelEn: 'Main activity spent on review, specs or directing agents',
  },
  {
    id: 'junior_shift',
    questionId: 'career_junior_hiring',
    optionIds: ['jh_less', 'jh_changed'],
    labelFr: 'Recrutement junior réduit ou recentré sur la revue et le pilotage d’agents',
    labelEn: 'Junior hiring reduced or refocused on review and directing agents',
  },
  {
    id: 'training_gap',
    questionId: 'career_employer_training',
    optionIds: ['tr_none', 'tr_tools'],
    labelFr: 'Absence de formation ou d’accompagnement structuré par l’employeur',
    labelEn: 'No structured AI training or support provided by the employer',
  },
  {
    id: 'outlook_pos',
    questionId: 'career_outlook',
    optionIds: ['co_pos', 'co_vpos'],
    labelFr: 'Perception plutôt ou très enthousiasmante de l’avenir du métier',
    labelEn: 'Mostly or very encouraging outlook on the craft',
  },
  {
    id: 'outlook_neg',
    questionId: 'career_outlook',
    optionIds: ['co_neg', 'co_vneg'],
    labelFr: 'Perception plutôt ou très préoccupante de l’avenir du métier',
    labelEn: 'Mostly or very concerning outlook on the craft',
  },
];

function addCompositeMetrics(
  metrics: Record<string, MetricEntry>,
  statsById: Map<string, QuestionAggregate>,
  lowN: boolean
) {
  for (const spec of COMPOSITE_SPECS) {
    const st = statsById.get(spec.questionId);
    if (!st || st.n < MIN_CELL_SIZE) continue;
    const opts = spec.optionIds
      .map((oid) => st.options.find((o) => o.id === oid))
      .filter((o): o is OptionAggregate => Boolean(o));
    if (opts.length !== spec.optionIds.length) continue;

    // Room-level composite: only combine unmasked cells (>= MIN_CELL_SIZE) so masked cells are never exposed.
    const unmaskedRoom = opts.filter((o) => !o.masked && typeof o.n === 'number' && o.n >= MIN_CELL_SIZE);
    if (unmaskedRoom.length > 0) {
      const sum = unmaskedRoom.reduce((s, o) => s + (o.n as number), 0);
      if (sum >= MIN_CELL_SIZE) {
        const id = `c:${spec.id}:room`;
        metrics[id] = {
          id,
          kind: 'pct',
          value: Math.min(100, Math.round((100 * sum) / st.n)),
          n: sum,
          denom: st.n,
          sector: 'room',
          scope: 'room',
          section: st.section,
          questionId: spec.questionId,
          labelFr: spec.labelFr,
          labelEn: spec.labelEn,
        };
      }
    }

    // Scope-level composites (enterprise vs personal): only combine unmasked cells (>= MIN_CELL_SIZE).
    if (st.nByScope) {
      for (const sc of ['enterprise', 'personal'] as const) {
        const denom = st.nByScope[sc] ?? 0;
        if (denom < MIN_CELL_SIZE) continue;
        let sum = 0;
        let hasAny = false;
        for (const o of opts) {
          const cell = o.byScope?.[sc];
          if (cell && !cell.masked && typeof cell.n === 'number' && cell.n >= MIN_CELL_SIZE) {
            sum += cell.n;
            hasAny = true;
          }
        }
        if (hasAny && sum >= MIN_CELL_SIZE) {
          const id = `c:${spec.id}:${sc}`;
          metrics[id] = {
            id,
            kind: 'pct',
            value: Math.min(100, Math.round((100 * sum) / denom)),
            n: sum,
            denom,
            sector: 'room',
            scope: sc,
            section: st.section,
            questionId: spec.questionId,
            labelFr: `${spec.labelFr} (${sc === 'enterprise' ? 'Entreprise' : 'Perso'})`,
            labelEn: `${spec.labelEn} (${sc === 'enterprise' ? 'Company' : 'Personal'})`,
          };
        }
      }
    }

    if (!lowN && st.nByType) {
      for (const tp of ORG_TYPES) {
        const denom = st.nByType[tp];
        if (typeof denom !== 'number' || denom < MIN_TYPE_SIZE) continue;
        let sum = 0;
        let hasAny = false;
        for (const o of opts) {
          const cell = o.byType?.[tp];
          if (cell && !cell.masked && typeof cell.n === 'number' && cell.n >= MIN_CELL_SIZE) {
            sum += cell.n;
            hasAny = true;
          }
        }
        if (hasAny && sum >= MIN_CELL_SIZE) {
          const id = `c:${spec.id}:${tp}`;
          metrics[id] = {
            id,
            kind: 'pct',
            value: Math.min(100, Math.round((100 * sum) / denom)),
            n: sum,
            denom,
            sector: tp,
            scope: 'enterprise',
            section: st.section,
            questionId: spec.questionId,
            labelFr: `${spec.labelFr} (${SECTOR_LABELS[tp].fr})`,
            labelEn: `${spec.labelEn} (${SECTOR_LABELS[tp].en})`,
          };
        }
      }
    }
  }
}

/**
 * Extracts a flat catalog of strictly anonymous, unmasked aggregates from PollResults.
 * Any cell with count < MIN_CELL_SIZE (5) or sector < MIN_TYPE_SIZE (10) is excluded.
 */
export function buildAggregateCatalog(results: PollResults): AggregateCatalog {
  const metrics: Record<string, MetricEntry> = {};
  const lowN = results.funnel.lowN;

  if (results.funnel.submitted >= MIN_CELL_SIZE) {
    metrics.total_submitted = {
      id: 'total_submitted',
      kind: 'count',
      value: results.funnel.submitted,
      n: results.funnel.submitted,
      sector: 'room',
      scope: 'room',
      labelFr: 'Nombre total de réponses soumises',
      labelEn: 'Total submitted responses',
    };
  }
  if (results.funnel.byScope) {
    const scopeMeta: Array<{ key: 'enterprise' | 'personal' | 'both'; scope: 'enterprise' | 'personal' | 'room'; fr: string; en: string }> = [
      { key: 'enterprise', scope: 'enterprise', fr: 'Répondants en contexte entreprise uniquement', en: 'Respondents answering for company practice only' },
      { key: 'personal', scope: 'personal', fr: 'Répondants en pratique personnelle uniquement', en: 'Respondents answering for personal practice only' },
      { key: 'both', scope: 'room', fr: 'Répondants ayant répondu en entreprise et en perso', en: 'Respondents answering for both company and personal practice' },
    ];
    for (const sm of scopeMeta) {
      const cnt = results.funnel.byScope[sm.key] ?? 0;
      if (cnt >= MIN_CELL_SIZE) {
        const id = `scope:${sm.key}:count`;
        metrics[id] = {
          id,
          kind: 'count',
          value: cnt,
          n: cnt,
          sector: 'room',
          scope: sm.scope,
          labelFr: sm.fr,
          labelEn: sm.en,
        };
      }
    }
  }

  const statsById = new Map<string, QuestionAggregate>();
  for (const st of results.stats) {
    statsById.set(st.id, st);
    if (st.n < MIN_CELL_SIZE) continue;
    for (const o of st.options) {
      if (!o.masked && typeof o.n === 'number' && o.n >= MIN_CELL_SIZE && typeof o.pct === 'number') {
        const id = `q:${st.id}:${o.id}:room`;
        metrics[id] = {
          id,
          kind: 'pct',
          value: o.pct,
          n: o.n,
          denom: st.n,
          sector: 'room',
          scope: 'room',
          section: st.section,
          questionId: st.id,
          optionId: o.id,
          labelFr: `${st.label.fr} -> ${o.short}`,
          labelEn: `${st.label.en} -> ${o.en}`,
        };
      }
      if (o.byScope) {
        for (const sc of ['enterprise', 'personal'] as const) {
          const cell = o.byScope[sc];
          const denom = st.nByScope?.[sc] ?? 0;
          if (
            denom >= MIN_CELL_SIZE &&
            cell &&
            !cell.masked &&
            typeof cell.n === 'number' &&
            cell.n >= MIN_CELL_SIZE &&
            typeof cell.pct === 'number'
          ) {
            const id = `q:${st.id}:${o.id}:${sc}`;
            metrics[id] = {
              id,
              kind: 'pct',
              value: cell.pct,
              n: cell.n,
              denom,
              sector: 'room',
              scope: sc,
              section: st.section,
              questionId: st.id,
              optionId: o.id,
              labelFr: `${st.label.fr} -> ${o.short} (${sc === 'enterprise' ? 'Entreprise' : 'Perso'})`,
              labelEn: `${st.label.en} -> ${o.en} (${sc === 'enterprise' ? 'Company' : 'Personal'})`,
            };
          }
        }
      }
      if (!lowN && o.byType && st.nByType) {
        for (const tp of ORG_TYPES) {
          const denom = st.nByType[tp];
          const cell = o.byType[tp];
          if (
            typeof denom === 'number' &&
            denom >= MIN_TYPE_SIZE &&
            cell &&
            !cell.masked &&
            typeof cell.n === 'number' &&
            cell.n >= MIN_CELL_SIZE &&
            typeof cell.pct === 'number'
          ) {
            const id = `q:${st.id}:${o.id}:${tp}`;
            metrics[id] = {
              id,
              kind: 'pct',
              value: cell.pct,
              n: cell.n,
              denom,
              sector: tp,
              scope: 'enterprise',
              section: st.section,
              questionId: st.id,
              optionId: o.id,
              labelFr: `${st.label.fr} -> ${o.short} (${SECTOR_LABELS[tp].fr})`,
              labelEn: `${st.label.en} -> ${o.en} (${SECTOR_LABELS[tp].en})`,
            };
          }
        }
      }
    }
  }

  addCompositeMetrics(metrics, statsById, lowN);

  return {
    formatId: results.format.id,
    status: results.status,
    rev: results.rev,
    lowN,
    submitted: results.funnel.submitted,
    complete: results.funnel.complete,
    partial: results.funnel.partial,
    metrics,
  };
}

/**
 * Builds the exact JSON payload sent to the LLM gateway.
 * Contains ONLY masked aggregate metadata and metric catalog (never individual rows, emails, or company names).
 */
export function buildLlmAggregatePayload(catalog: AggregateCatalog) {
  const metricList = Object.values(catalog.metrics).map((m) => ({
    id: m.id,
    kind: m.kind,
    value: m.value,
    sector: m.sector,
    ...(m.scope ? { scope: m.scope } : {}),
    ...(m.section ? { section: m.section } : {}),
    label_fr: m.labelFr,
    label_en: m.labelEn,
  }));
  return {
    format: catalog.formatId,
    status: catalog.status,
    lowN: catalog.lowN,
    allowedSectors: catalog.lowN ? ['room'] : [...VALID_SECTORS],
    scopes: ['enterprise', 'personal'],
    sections: ['ouverture', 'usine', 'connaissance', 'decision', 'delegation', 'carriere', 'journee'],
    metrics: metricList,
  };
}

export function getAnalysisSystemPrompt(): string {
  return promptTemplate.trim();
}

export function buildAnalysisUserPrompt(catalog: AggregateCatalog): string {
  const payload = buildLlmAggregatePayload(catalog);
  return [
    'Voici les agrégats anonymes du sondage (toutes les cases < 5 sont déjà retirées).',
    'Respecte strictement le schéma JSON et la règle zéro chiffre libre (utilise uniquement {{metric_id}}).',
    catalog.lowN
      ? 'Note : lowN=true (moins de 120 réponses). Utilise uniquement le secteur "room".'
      : 'Note : lowN=false. Cite la salle entière ("room") et les secteurs pertinents disponibles dans metrics.',
    '',
    JSON.stringify(payload, null, 2),
  ].join('\n');
}

function formatMetricValue(entry: MetricEntry, lang: 'fr' | 'en'): string {
  if (entry.kind === 'pct') {
    return lang === 'fr' ? `${entry.value} %` : `${entry.value}%`;
  }
  return String(entry.value);
}

function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

function validateAndReinjectText(
  rawText: unknown,
  catalog: AggregateCatalog,
  lang: 'fr' | 'en',
  opts: { maxLength: number; requireMetric: boolean; singleSentence?: boolean; fieldName: string }
): { ok: true; text: string; metricIds: string[] } | { ok: false; reason: string } {
  if (typeof rawText !== 'string') {
    return { ok: false, reason: `${opts.fieldName} must be a string` };
  }
  const trimmed = rawText.replace(/\s+/g, ' ').trim();
  if (!trimmed) {
    return { ok: false, reason: `${opts.fieldName} is empty` };
  }
  if (trimmed.length > opts.maxLength) {
    return { ok: false, reason: `${opts.fieldName} exceeds ${opts.maxLength} chars` };
  }
  if (opts.singleSentence && rawText.includes('\n')) {
    return { ok: false, reason: `${opts.fieldName} must be a single line` };
  }
  if (EMAIL_RE.test(trimmed)) {
    return { ok: false, reason: `${opts.fieldName} contains an email-like token` };
  }
  if (FORBIDDEN_RE.test(trimmed)) {
    return { ok: false, reason: `${opts.fieldName} contains a prohibited term` };
  }

  // Reject malformed braces (unclosed or invalid placeholder syntax)
  const withoutValidPlaceholders = trimmed.replace(PLACEHOLDER_RE, '');
  if (withoutValidPlaceholders.includes('{{') || withoutValidPlaceholders.includes('}}')) {
    return { ok: false, reason: `${opts.fieldName} contains malformed placeholder` };
  }
  // Strict zero-free-number check: no ASCII digits outside {{metric_id}} placeholders!
  if (/\d/.test(withoutValidPlaceholders)) {
    return { ok: false, reason: `${opts.fieldName} contains a free number outside {{metric_id}}` };
  }

  const metricIds: string[] = [];
  let missingId: string | null = null;
  const rendered = trimmed.replace(PLACEHOLDER_RE, (_full, id: string) => {
    const entry = catalog.metrics[id];
    if (!entry) {
      missingId = id;
      return '';
    }
    if (!metricIds.includes(id)) metricIds.push(id);
    return formatMetricValue(entry, lang);
  });

  if (missingId) {
    return { ok: false, reason: `${opts.fieldName} references unknown or masked metric "${missingId}"` };
  }
  if (opts.requireMetric && metricIds.length === 0) {
    return { ok: false, reason: `${opts.fieldName} must reference at least one aggregate metric` };
  }
  // Secondary check on rendered string just in case
  if (ANY_BRACE_RE.test(rendered) || FORBIDDEN_RE.test(rendered)) {
    return { ok: false, reason: `${opts.fieldName} failed post-reinjection check` };
  }

  return { ok: true, text: rendered, metricIds };
}

function validateLocalizedBlock(
  rawBlock: unknown,
  catalog: AggregateCatalog,
  lang: 'fr' | 'en',
  source: AnalysisSource
): { ok: true; block: LocalizedAnalysisBlock } | { ok: false; reason: string } {
  if (!rawBlock || typeof rawBlock !== 'object' || Array.isArray(rawBlock)) {
    return { ok: false, reason: `${lang} block must be an object` };
  }
  const obj = rawBlock as Record<string, unknown>;

  const titleRes = validateAndReinjectText(obj.title, catalog, lang, {
    maxLength: 110,
    requireMetric: false,
    singleSentence: true,
    fieldName: `${lang}.title`,
  });
  if (!titleRes.ok) return titleRes;

  if (!Array.isArray(obj.findings) || obj.findings.length < 3 || obj.findings.length > 5) {
    return { ok: false, reason: `${lang}.findings must contain between 3 and 5 items` };
  }
  const findings: AnalysisFinding[] = [];
  for (let i = 0; i < obj.findings.length; i++) {
    const item = obj.findings[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { ok: false, reason: `${lang}.findings[${i}] must be an object` };
    }
    const rec = item as Record<string, unknown>;
    const sector = typeof rec.sector === 'string' ? rec.sector.trim() : '';
    if (!VALID_SECTORS.includes(sector as SectorId)) {
      return { ok: false, reason: `${lang}.findings[${i}].sector is invalid: "${sector}"` };
    }
    if (catalog.lowN && sector !== 'room') {
      return { ok: false, reason: `${lang}.findings[${i}].sector must be "room" when lowN=true` };
    }
    const textRes = validateAndReinjectText(rec.text, catalog, lang, {
      maxLength: 280,
      requireMetric: true,
      fieldName: `${lang}.findings[${i}].text`,
    });
    if (!textRes.ok) return textRes;
    findings.push({ sector: sector as SectorId, text: textRes.text, metricIds: textRes.metricIds });
  }

  if (!Array.isArray(obj.tensions) || obj.tensions.length < 1 || obj.tensions.length > 2) {
    return { ok: false, reason: `${lang}.tensions must contain 1 or 2 items` };
  }
  const tensions: AnalysisTension[] = [];
  for (let i = 0; i < obj.tensions.length; i++) {
    const item = obj.tensions[i];
    const rawText = typeof item === 'string' ? item : item && typeof item === 'object' ? (item as Record<string, unknown>).text : undefined;
    const textRes = validateAndReinjectText(rawText, catalog, lang, {
      maxLength: 280,
      requireMetric: false,
      fieldName: `${lang}.tensions[${i}].text`,
    });
    if (!textRes.ok) return textRes;
    tensions.push({ text: textRes.text, metricIds: textRes.metricIds });
  }

  const takeawayRes = validateAndReinjectText(obj.lifecycleTakeaway, catalog, lang, {
    maxLength: 280,
    requireMetric: false,
    singleSentence: true,
    fieldName: `${lang}.lifecycleTakeaway`,
  });
  if (!takeawayRes.ok) return takeawayRes;

  return {
    ok: true,
    block: {
      title: titleRes.text,
      findings,
      tensions,
      lifecycleTakeaway: takeawayRes.text,
      notice: ANALYSIS_NOTICES[source][lang],
    },
  };
}

export function validateAndReinjectAnalysis(
  rawOutput: unknown,
  catalog: AggregateCatalog,
  meta: {
    source: AnalysisSource;
    model: string;
    provider: string;
    generatedAt?: string;
    fallbackReason?: string;
    usage?: { inputTokens?: number; outputTokens?: number };
  }
): { ok: true; dossier: PollAnalysisDossier } | { ok: false; reason: string } {
  let parsed: unknown = rawOutput;
  if (typeof rawOutput === 'string') {
    const cleaned = stripCodeFences(rawOutput);
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return { ok: false, reason: 'Model output is not valid JSON' };
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'Model output root must be a JSON object' };
  }
  const root = parsed as Record<string, unknown>;
  const frRes = validateLocalizedBlock(root.fr, catalog, 'fr', meta.source);
  if (!frRes.ok) return frRes;
  const enRes = validateLocalizedBlock(root.en, catalog, 'en', meta.source);
  if (!enRes.ok) return enRes;

  return {
    ok: true,
    dossier: {
      schema: 'keynote-poll/analysis@1',
      source: meta.source,
      model: meta.model,
      provider: meta.provider,
      generatedAt: meta.generatedAt || new Date().toISOString(),
      rev: catalog.rev,
      formatId: catalog.formatId,
      status: catalog.status,
      submitted: catalog.submitted,
      lowN: catalog.lowN,
      fr: frRes.block,
      en: enRes.block,
      ...(meta.fallbackReason ? { fallbackReason: meta.fallbackReason } : {}),
      ...(meta.usage ? { usage: meta.usage } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Deterministic rule-based pre-written dossier (same schema + reinjection)
// ---------------------------------------------------------------------------

type TemplateCandidate = {
  sector: SectorId;
  requiredIds: string[];
  fr: string;
  en: string;
};

function selectCandidates(
  catalog: AggregateCatalog,
  candidates: TemplateCandidate[],
  minCount: number,
  maxCount: number
): { fr: { sector: SectorId; text: string }[]; en: { sector: SectorId; text: string }[] } {
  const fr: { sector: SectorId; text: string }[] = [];
  const en: { sector: SectorId; text: string }[] = [];
  for (const c of candidates) {
    if (fr.length >= maxCount) break;
    if (catalog.lowN && c.sector !== 'room') continue;
    if (!c.requiredIds.every((id) => Boolean(catalog.metrics[id]))) continue;
    fr.push({ sector: c.sector, text: c.fr });
    en.push({ sector: c.sector, text: c.en });
  }

  // If sparse data left fewer than minCount findings, derive top unmasked room metrics automatically
  if (fr.length < minCount) {
    const used = new Set(fr.map((x) => x.text));
    const roomPctMetrics = Object.values(catalog.metrics)
      .filter((m) => m.sector === 'room' && m.kind === 'pct' && m.id.startsWith('q:'))
      .sort((a, b) => b.value - a.value);
    for (const m of roomPctMetrics) {
      if (fr.length >= minCount) break;
      const frText = `Salle entière : {{${m.id}}} choisissent « ${m.labelFr.split(' -> ').pop() || m.labelFr} ».`;
      const enText = `Whole room: {{${m.id}}} choose "${m.labelEn.split(' -> ').pop() || m.labelEn}".`;
      // Strip any stray digits from option labels (e.g. "1 · ...") before template validation
      const cleanFr = frText.replace(/\b\d+\s*·\s*/g, '').replace(/\d+/g, '');
      const cleanEn = enText.replace(/\b\d+\s*·\s*/g, '').replace(/\d+/g, '');
      if (used.has(cleanFr)) continue;
      used.add(cleanFr);
      fr.push({ sector: 'room', text: cleanFr });
      en.push({ sector: 'room', text: cleanEn });
    }
  }
  return { fr, en };
}

export function buildRuleBasedAnalysis(
  results: PollResults,
  opts: { nowIso?: string; fallbackReason?: string } = {}
): PollAnalysisDossier {
  const catalog = buildAggregateCatalog(results);
  const generatedAt = opts.nowIso || new Date().toISOString();

  // Too few responses (< 5) to expose any cell safely
  if (results.funnel.submitted < MIN_CELL_SIZE || Object.keys(catalog.metrics).length === 0) {
    return {
      schema: 'keynote-poll/analysis@1',
      source: 'rules-fallback',
      model: 'rules-v1',
      provider: 'deterministic-rules',
      generatedAt,
      rev: results.rev,
      formatId: results.format.id,
      status: results.status,
      submitted: results.funnel.submitted,
      lowN: results.funnel.lowN,
      fr: {
        title: 'Données insuffisantes pour une synthèse chiffrée',
        findings: [
          {
            sector: 'room',
            text: 'Toutes les cases comptent moins de cinq réponses et restent masquées.',
            metricIds: [],
          },
          {
            sector: 'room',
            text: 'Aucun découpage par secteur ne s’affiche sous le seuil de confidentialité.',
            metricIds: [],
          },
          {
            sector: 'room',
            text: 'L’analyse détaillée s’active dès que des agrégats dépassent le seuil minimal.',
            metricIds: [],
          },
        ],
        tensions: [
          {
            text: 'L’échantillon courant ne permet pas encore de comparer les pratiques.',
            metricIds: [],
          },
        ],
        lifecycleTakeaway:
          'Recueillez davantage de réponses anonymes avant d’ajuster vos priorités sur le cycle de développement.',
        notice: ANALYSIS_NOTICES['rules-fallback'].fr,
      },
      en: {
        title: 'Not enough responses for a quantified summary',
        findings: [
          {
            sector: 'room',
            text: 'Every answer cell has fewer than five responses and remains masked.',
            metricIds: [],
          },
          {
            sector: 'room',
            text: 'Sector breakdowns stay hidden under the privacy threshold.',
            metricIds: [],
          },
          {
            sector: 'room',
            text: 'Detailed analysis unlocks once aggregates pass the minimum count.',
            metricIds: [],
          },
        ],
        tensions: [
          {
            text: 'The current sample is too small to compare practices across the room.',
            metricIds: [],
          },
        ],
        lifecycleTakeaway:
          'Collect more anonymous responses before adjusting priorities in your software development lifecycle.',
        notice: ANALYSIS_NOTICES['rules-fallback'].en,
      },
      ...(opts.fallbackReason ? { fallbackReason: opts.fallbackReason } : {}),
    };
  }

  const titleFr = 'Bilan de la salle : outils, décisions et évolution des rôles';
  const titleEn = 'Room summary: tools, decisions, and evolving roles';
  const takeawayFr =
    'Versionnez le contexte du dépôt, rendez les choix explicites et accompagnez la montée en rôle avant d’élargir l’autonomie.';
  const takeawayEn =
    'Commit repository context, make choices explicit, and support evolving roles before expanding autonomy.';

  const findingCandidates: TemplateCandidate[] = [
    {
      sector: 'room',
      requiredIds: ['c:ai_impact_pos:room'],
      fr: 'Salle entière : {{c:ai_impact_pos:room}} jugent l’effet de l’IA générative positif sur leur travail cette année.',
      en: 'Whole room: {{c:ai_impact_pos:room}} rate generative AI as having a positive effect on their work this year.',
    },
    {
      sector: 'room',
      requiredIds: ['q:code_tools:ide:room', 'q:code_tools:claude:room'],
      fr: 'Salle entière : {{q:code_tools:ide:room}} utilisent un agent d’IDE et {{q:code_tools:claude:room}} utilisent Claude Code.',
      en: 'Whole room: {{q:code_tools:ide:room}} use an IDE agent and {{q:code_tools:claude:room}} use Claude Code.',
    },
    {
      sector: 'startup',
      requiredIds: ['c:hidden_any:startup'],
      fr: 'Secteur startup : {{c:hidden_any:startup}} ont déjà jeté le travail d’un agent à cause d’une décision cachée.',
      en: 'Startup sector: {{c:hidden_any:startup}} have thrown away agent work due to a hidden decision.',
    },
    {
      sector: 'room',
      requiredIds: ['c:hidden_any:room'],
      fr: 'Salle entière : {{c:hidden_any:room}} ont déjà jeté la sortie d’un agent après une décision cachée.',
      en: 'Whole room: {{c:hidden_any:room}} have thrown away agent output after a hidden decision.',
    },
    {
      sector: 'room',
      requiredIds: ['c:role_changed:room'],
      fr: 'Salle entière : {{c:role_changed:room}} signalent un élargissement de périmètre, un nouveau rôle ou un passage solo avec l’IA.',
      en: 'Whole room: {{c:role_changed:room}} report an expanded scope, a new role, or solo work with AI.',
    },
    {
      sector: 'room',
      requiredIds: ['c:deleg_high:room', 'c:role_shift_upstream:room'],
      fr: 'Salle entière : {{c:deleg_high:room}} délèguent par lot autonome et {{c:role_shift_upstream:room}} voient grandir specs et décisions.',
      en: 'Whole room: {{c:deleg_high:room}} delegate autonomous batches and {{c:role_shift_upstream:room}} see specs and decisions growing most.',
    },
  ];
  const tensionCandidates: { requiredIds: string[]; fr: string; en: string }[] = [
    {
      requiredIds: ['q:memory:none:room', 'c:deleg_high:room'],
      fr: 'Tension mémoire-autonomie : {{q:memory:none:room}} repartent sans mémoire alors que {{c:deleg_high:room}} délèguent déjà des lots.',
      en: 'Memory-autonomy tension: {{q:memory:none:room}} start with no memory while {{c:deleg_high:room}} already delegate batches.',
    },
    {
      requiredIds: ['q:code_tools:claude:personal', 'q:code_tools:claude:enterprise'],
      fr: 'Écart éclaireur : Claude Code atteint {{q:code_tools:claude:personal}} en pratique perso contre {{q:code_tools:claude:enterprise}} en entreprise.',
      en: 'Scout gap: Claude Code reaches {{q:code_tools:claude:personal}} in personal practice versus {{q:code_tools:claude:enterprise}} at work.',
    },
    {
      requiredIds: ['c:role_changed:room', 'c:training_gap:room'],
      fr: 'Mutation sans formation : {{c:role_changed:room}} voient leur rôle évoluer mais {{c:training_gap:room}} n’ont aucune formation structurée.',
      en: 'Role shift without training: {{c:role_changed:room}} see their role changing while {{c:training_gap:room}} have no structured training.',
    },
    {
      requiredIds: ['c:hidden_any:room'],
      fr: 'Coût des décisions implicites : {{c:hidden_any:room}} ont déjà jeté le résultat d’un agent mal cadré.',
      en: 'Cost of implicit choices: {{c:hidden_any:room}} have already discarded poorly framed agent work.',
    },
  ];

  const pickedFindings = selectCandidates(catalog, findingCandidates, 3, 5);
  const pickedTensionsFr: { text: string }[] = [];
  const pickedTensionsEn: { text: string }[] = [];
  for (const tc of tensionCandidates) {
    if (pickedTensionsFr.length >= 2) break;
    if (!tc.requiredIds.every((id) => Boolean(catalog.metrics[id]))) continue;
    pickedTensionsFr.push({ text: tc.fr });
    pickedTensionsEn.push({ text: tc.en });
  }
  if (pickedTensionsFr.length === 0) {
    pickedTensionsFr.push({
      text: 'L’adoption des outils progresse plus vite que la structuration de la mémoire et des règles.',
    });
    pickedTensionsEn.push({
      text: 'Tool adoption moves faster than structured memory and explicit team rules.',
    });
  }

  const validated = validateAndReinjectAnalysis(
    {
      fr: {
        title: titleFr,
        findings: pickedFindings.fr,
        tensions: pickedTensionsFr,
        lifecycleTakeaway: takeawayFr,
      },
      en: {
        title: titleEn,
        findings: pickedFindings.en,
        tensions: pickedTensionsEn,
        lifecycleTakeaway: takeawayEn,
      },
    },
    catalog,
    {
      source: 'rules-fallback',
      model: 'rules-v1',
      provider: 'deterministic-rules',
      generatedAt,
      fallbackReason: opts.fallbackReason,
    }
  );

  if (validated.ok) return validated.dossier;

  // Ultimate safe fallback if fewer than 3 unmasked cells existed
  return {
    schema: 'keynote-poll/analysis@1',
    source: 'rules-fallback',
    model: 'rules-v1',
    provider: 'deterministic-rules',
    generatedAt,
    rev: results.rev,
    formatId: results.format.id,
    status: results.status,
    submitted: results.funnel.submitted,
    lowN: results.funnel.lowN,
    fr: {
      title: titleFr,
      findings: [
        {
          sector: 'room',
          text: `Salle entière : ${results.funnel.submitted} réponses agrégées ; les cases de moins de cinq réponses restent masquées.`,
          metricIds: catalog.metrics.total_submitted ? ['total_submitted'] : [],
        },
        {
          sector: 'room',
          text: 'Les résultats complets s’affinent à mesure que la salle répond.',
          metricIds: [],
        },
        {
          sector: 'room',
          text: 'Aucune donnée individuelle ni aucun nom d’entreprise ne quitte le serveur.',
          metricIds: [],
        },
      ],
      tensions: [{ text: pickedTensionsFr[0].text, metricIds: [] }],
      lifecycleTakeaway: takeawayFr,
      notice: ANALYSIS_NOTICES['rules-fallback'].fr,
    },
    en: {
      title: titleEn,
      findings: [
        {
          sector: 'room',
          text: `Whole room: ${results.funnel.submitted} aggregated responses; cells with fewer than five responses remain masked.`,
          metricIds: catalog.metrics.total_submitted ? ['total_submitted'] : [],
        },
        {
          sector: 'room',
          text: 'Full breakdowns stabilize as more room responses arrive.',
          metricIds: [],
        },
        {
          sector: 'room',
          text: 'No individual response or company name leaves the server.',
          metricIds: [],
        },
      ],
      tensions: [{ text: pickedTensionsEn[0].text, metricIds: [] }],
      lifecycleTakeaway: takeawayEn,
      notice: ANALYSIS_NOTICES['rules-fallback'].en,
    },
    fallbackReason: opts.fallbackReason || validated.reason,
  };
}

// ---------------------------------------------------------------------------
// Orchestrated pass (LLM + strict validation + 60 s timeout + fallback)
// ---------------------------------------------------------------------------

export type RunAnalysisOptions = {
  timeoutMs?: number;
  lastValid?: PollAnalysisDossier | null;
  nowIso?: string;
};

export type RunAnalysisResult = {
  dossier: PollAnalysisDossier;
  rawModelOutput?: string;
  usedFallback: boolean;
  reason?: string;
};

export async function runAnalysisPass(
  results: PollResults,
  adapter: LlmAdapter | null,
  opts: RunAnalysisOptions = {}
): Promise<RunAnalysisResult> {
  const nowIso = opts.nowIso || new Date().toISOString();
  const catalog = buildAggregateCatalog(results);

  if (results.funnel.submitted < MIN_CELL_SIZE || Object.keys(catalog.metrics).length === 0) {
    return {
      dossier: buildRuleBasedAnalysis(results, { nowIso, fallbackReason: 'below_min_cell_size' }),
      usedFallback: true,
      reason: 'below_min_cell_size',
    };
  }

  if (!adapter) {
    return {
      dossier:
        opts.lastValid && opts.lastValid.formatId === results.format.id
          ? opts.lastValid
          : buildRuleBasedAnalysis(results, { nowIso, fallbackReason: 'no_llm_adapter' }),
      usedFallback: true,
      reason: 'no_llm_adapter',
    };
  }

  const timeoutMs = Math.max(50, opts.timeoutMs ?? DEFAULT_LLM_TIMEOUT_MS);
  try {
    const completion = await adapter.complete({
      systemPrompt: getAnalysisSystemPrompt(),
      userPrompt: buildAnalysisUserPrompt(catalog),
      timeoutMs,
      maxTokens: 1400,
    });
    const checked = validateAndReinjectAnalysis(completion.text, catalog, {
      source: 'llm',
      model: completion.model,
      provider: completion.provider,
      generatedAt: nowIso,
      usage: completion.usage,
    });
    if (!checked.ok) {
      const reason = `invalid_model_output: ${checked.reason}`;
      if (opts.lastValid && opts.lastValid.source === 'llm' && opts.lastValid.formatId === results.format.id) {
        return { dossier: opts.lastValid, usedFallback: true, reason };
      }
      return {
        dossier: buildRuleBasedAnalysis(results, { nowIso, fallbackReason: reason }),
        usedFallback: true,
        reason,
      };
    }
    return {
      dossier: checked.dossier,
      rawModelOutput: completion.text,
      usedFallback: false,
    };
  } catch (err) {
    const reason = `llm_error: ${err instanceof Error ? err.message : String(err)}`;
    if (opts.lastValid && opts.lastValid.source === 'llm' && opts.lastValid.formatId === results.format.id) {
      return { dossier: opts.lastValid, usedFallback: true, reason };
    }
    return {
      dossier: buildRuleBasedAnalysis(results, { nowIso, fallbackReason: reason }),
      usedFallback: true,
      reason,
    };
  }
}
