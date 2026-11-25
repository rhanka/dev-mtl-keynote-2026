// Questionnaire v2 definitions, dual-scope answer validation, PII scrubbing for optional open feedback,
// privacy-safe aggregation (< 5 masked, < 10 per sector, whole-room view under 120 responses),
// two-layer live graph (enterprise / personal), and Engram v2 (8-community NetworkX node-link) export.
import questionnairesData from '../../data/questionnaires.json' with { type: 'json' };

export type LocalizedText = { fr: string; en: string };
export type QuestionOption = { id: string; fr: string; en: string; short: string };
export type QuestionType = 'single' | 'multi' | 'scale' | 'text';
export type QuestionTier = 'core' | 'deep' | 'closing' | 'enrollment';
export type ScopeMode = 'enterprise' | 'personal' | 'both';
export type AnswerScope = 'enterprise' | 'personal';
export type DepthMode = 'fast' | 'deep';

export type ThemeDef = {
  id: string;
  section: string;
  questionCount: number;
  estimatedSeconds: number;
  label: LocalizedText;
  shortLabel?: LocalizedText;
};

export type QuestionDef = {
  id: string;
  tier: QuestionTier;
  deepTheme: string | null;
  section: string;
  moment: LocalizedText;
  theme: string;
  type: QuestionType;
  contextual?: boolean;
  skipIfPersonalOnly?: boolean;
  requiredForSubmit?: boolean;
  scaleKind?: 'ordinal' | 'bipolar';
  neutralOptionId?: string;
  nonSubstantive?: string[];
  placement?: 'enrollment' | 'closing';
  maxSelections?: number;
  label: LocalizedText;
  helperText?: LocalizedText;
  placeholder?: LocalizedText;
  options: QuestionOption[];
  exclusive?: string[];
  optional?: boolean;
  maxLength?: number;
  display?: string;
};

export type FormatId = 'v2';

export type QuestionnaireDef = {
  id: FormatId;
  name: LocalizedText;
  estimatedSeconds: {
    min: number;
    max: number;
    coreDualScope?: { min: number; max: number };
    deepAllThemes?: { min: number; max: number };
  };
  counts?: {
    core: number;
    deep: number;
    closingOpen: number;
    totalAskedMax: number;
    enrollmentHidden: number;
  };
  questions: QuestionDef[];
};

export type QuestionnairesDoc = {
  schema: string;
  event: { name: string; session: string; date: string; place: string };
  locales: string[];
  defaultLocale: string;
  rules: Record<string, unknown>;
  entry: Record<string, unknown>;
  themes: ThemeDef[];
  questionnaire: QuestionnaireDef;
};

export const QUESTIONNAIRES = questionnairesData as unknown as QuestionnairesDoc;
export const QUESTIONNAIRE_ID: FormatId = 'v2';
export const FORMAT_IDS: FormatId[] = ['v2'];
export const DEFAULT_FORMAT: FormatId = 'v2';
export const ORG_TYPES = ['manuf', 'services', 'pme', 'startup', 'autre'] as const;
export const SCOPES = ['enterprise', 'personal'] as const;
export const MIN_CELL_SIZE = 5;
export const MIN_TYPE_SIZE = 10;
export const LOW_N_THRESHOLD = 120;
export const MAX_COMPANY_NAME_LENGTH = 80;
export const MAX_OPEN_FEEDBACK_LENGTH = 280;

export type PrimitiveAnswer = string | string[];
export type ContextualAnswer = {
  enterprise?: PrimitiveAnswer;
  personal?: PrimitiveAnswer;
};
export type AnswerValue = PrimitiveAnswer | ContextualAnswer;
export type AnswersMap = Record<string, AnswerValue>;

export type StoredSubmission = {
  submissionId: string;
  formatId: FormatId;
  respondentType: string | null;
  defaultScope: ScopeMode;
  depthMode: DepthMode;
  selectedThemes: string[];
  answers: AnswersMap;
  isComplete: boolean;
  answeredCount: number;
  returned: boolean;
  createdAt: number;
};

export type FunnelCounts = {
  enrolled: number;
  returnedWithin30m: number;
  submitted: number;
  complete: number;
  partial: number;
  lowN: boolean;
  byScope: { enterprise: number; personal: number; both: number };
  byDepth: { fast: number; deep: number };
  openFeedbackCount: number | null;
};

export type MaskedCell = {
  n: number | null;
  pct: number | null;
  masked: boolean;
};

export type OptionAggregate = {
  id: string;
  short: string;
  fr: string;
  en: string;
  n: number | null;
  pct: number | null;
  masked: boolean;
  byType: Record<string, MaskedCell> | null;
  byScope: { enterprise: MaskedCell; personal: MaskedCell };
};

export type QuestionAggregate = {
  id: string;
  tier: QuestionTier;
  deepTheme: string | null;
  section: string;
  theme: string;
  type: QuestionType;
  scaleKind?: 'ordinal' | 'bipolar';
  neutralOptionId?: string;
  nonSubstantive?: string[];
  contextual: boolean;
  label: LocalizedText;
  moment: LocalizedText;
  n: number;
  nByType: Record<string, number | null> | null;
  nByScope: { enterprise: number; personal: number };
  options: OptionAggregate[];
};

export type PollResults = {
  format: {
    id: FormatId;
    name: LocalizedText;
    estimatedSeconds: { min: number; max: number };
  };
  themes: ThemeDef[];
  status: 'open' | 'closed';
  rev: number;
  updatedAt: string;
  rules: { minCellSize: number; minTypeSize: number; lowNThreshold: number };
  funnel: FunnelCounts;
  stats: QuestionAggregate[];
};

export type LiveGraphNode = {
  id: string;
  label: string;
  kind: string;
  group: string;
  tone: string;
  shape: string;
  weight: number;
  rawCount: number;
  pct?: number;
  tier?: QuestionTier;
  deepTheme?: string | null;
  questionId?: string;
  fx?: number;
  fy?: number;
};

export type LiveGraphEdge = {
  source: string;
  target: string;
  relation: string;
  weight: number;
  width: number;
  kind: 'answers' | 'co_answered';
  scope?: AnswerScope;
  lift?: number;
  emphasis?: boolean;
  dash?: string;
  weak?: boolean;
};

export type LiveGraphPayload = {
  format: FormatId;
  status: 'open' | 'closed';
  rev: number;
  lowN: boolean;
  submitted: number;
  nodes: LiveGraphNode[];
  edges: LiveGraphEdge[];
};

export type EngramNode = {
  id: string;
  label: string;
  file_type: 'concept';
  community: number;
  community_name: string;
  tier: 'core' | 'deep';
  weight: number;
  weight_enterprise: number | null;
  weight_personal: number | null;
};

export type EngramLink = {
  source: string;
  target: string;
  relation: 'co_answered';
  scope: 'enterprise' | 'personal' | 'both';
  weight: number;
  weight_enterprise: number | null;
  weight_personal: number | null;
  lift_enterprise: number | null;
  lift_personal: number | null;
  confidence: 'EXTRACTED';
  confidence_score: 1;
};

export type EngramGraph = {
  directed: false;
  multigraph: false;
  graph: Record<string, unknown>;
  nodes: EngramNode[];
  links: EngramLink[];
  hyperedges: unknown[];
};

export function isFormatId(raw: unknown): raw is FormatId {
  return typeof raw === 'string' && raw.trim().toLowerCase() === 'v2';
}

export function isScopeMode(raw: unknown): raw is ScopeMode {
  return raw === 'enterprise' || raw === 'personal' || raw === 'both';
}

export function isDepthMode(raw: unknown): raw is DepthMode {
  return raw === 'fast' || raw === 'deep';
}

export function getFormat(_formatId: FormatId = QUESTIONNAIRE_ID): QuestionnaireDef {
  return QUESTIONNAIRES.questionnaire;
}

export function getThemes(): ThemeDef[] {
  return QUESTIONNAIRES.themes || [];
}

export function getScoredQuestions(_formatId: FormatId = QUESTIONNAIRE_ID): QuestionDef[] {
  return SCORED_QUESTIONS;
}

const SCORED_QUESTIONS: QuestionDef[] = QUESTIONNAIRES.questionnaire.questions.filter((q) => q.type !== 'text');
const CORE_QUESTIONS: QuestionDef[] = SCORED_QUESTIONS.filter((q) => q.tier === 'core');
const SCORED_BY_ID = new Map<string, QuestionDef>(SCORED_QUESTIONS.map((q) => [q.id, q]));
const VALID_OPTS_BY_QID = new Map<string, Set<string>>(
  SCORED_QUESTIONS.map((q) => [q.id, new Set(q.options.map((o) => o.id))])
);

export function getCoreQuestions(): QuestionDef[] {
  return CORE_QUESTIONS;
}

export function isPersonalOnlyContext(defaultScope: ScopeMode, respondentType: string | null): boolean {
  return defaultScope === 'personal' || respondentType === 'autre';
}

export function getExpectedQuestions(
  defaultScope: ScopeMode,
  depthMode: DepthMode,
  selectedThemes: string[],
  respondentType: string | null
): QuestionDef[] {
  const scored = getScoredQuestions();
  const themeSet = new Set(selectedThemes);
  const skipOrg = isPersonalOnlyContext(defaultScope, respondentType);
  return scored.filter((q) => {
    if (q.tier === 'core') return true;
    if (depthMode !== 'deep') return false;
    if (!q.deepTheme || !themeSet.has(q.deepTheme)) return false;
    if (skipOrg && q.skipIfPersonalOnly) return false;
    return true;
  });
}

export function normalizeCompanyName(
  raw: unknown
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, error: 'companyName must be a string' };
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleaned) return { ok: true, value: null };
  if (cleaned.length > MAX_COMPANY_NAME_LENGTH) {
    return { ok: false, error: `companyName exceeds ${MAX_COMPANY_NAME_LENGTH} characters` };
  }
  return { ok: true, value: cleaned };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Synchronously scrubs PII (emails, URLs, phone numbers, @handles, and optional enrollment companyName)
 * from the optional closing open-feedback text before storing it in the isolated feedback table.
 */
export function scrubOpenFeedback(
  raw: unknown,
  companyName?: string | null
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, error: 'openFeedback must be a string' };
  const normalized = raw.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized) return { ok: true, value: null };
  if (normalized.length > MAX_OPEN_FEEDBACK_LENGTH) {
    return { ok: false, error: `openFeedback exceeds ${MAX_OPEN_FEEDBACK_LENGTH} characters` };
  }

  let scrubbed = normalized
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[url]')
    .replace(/(?<!\w)@[A-Za-z0-9_.-]{2,}/g, '[handle]')
    .replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, '[tel]');

  if (companyName && companyName.trim().length >= 2) {
    const pattern = new RegExp(escapeRegExp(companyName.trim()), 'gi');
    scrubbed = scrubbed.replace(pattern, '[org]');
  }

  scrubbed = scrubbed.replace(/\s+/g, ' ').trim();
  if (!scrubbed) return { ok: true, value: null };
  return { ok: true, value: scrubbed.slice(0, MAX_OPEN_FEEDBACK_LENGTH) };
}

function isContextualObject(v: unknown): v is ContextualAnswer {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function validatePrimitiveForQuestion(
  q: QuestionDef,
  val: unknown
): { ok: true; value: PrimitiveAnswer | null } | { ok: false; error: string } {
  if (val === undefined || val === null || val === '') return { ok: true, value: null };
  const validOpts = VALID_OPTS_BY_QID.get(q.id) || new Set(q.options.map((o) => o.id));

  if (q.type === 'multi') {
    if (!Array.isArray(val)) return { ok: false, error: `Question ${q.id} expects an array` };
    const deduped: string[] = [];
    for (const item of val) {
      if (typeof item !== 'string' || !validOpts.has(item)) {
        return { ok: false, error: `Invalid option for ${q.id}` };
      }
      if (!deduped.includes(item)) deduped.push(item);
    }
    if (deduped.length === 0) return { ok: true, value: null };
    const excl = new Set(q.exclusive || []);
    if (deduped.length > 1 && deduped.some((v) => excl.has(v))) {
      return { ok: false, error: `Exclusive option cannot be combined in ${q.id}` };
    }
    if (typeof q.maxSelections === 'number' && deduped.length > q.maxSelections) {
      return { ok: false, error: `Too many selections for ${q.id} (max ${q.maxSelections})` };
    }
    return { ok: true, value: deduped };
  }

  if (typeof val !== 'string' || !validOpts.has(val)) {
    return { ok: false, error: `Invalid option for ${q.id}` };
  }
  return { ok: true, value: val };
}

export function validateSelectedThemes(raw: unknown): { ok: true; themes: string[] } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, themes: [] };
  if (!Array.isArray(raw)) return { ok: false, error: 'selectedThemes must be an array' };
  const valid = new Set(getThemes().map((t) => t.id));
  const clean: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !valid.has(item)) {
      return { ok: false, error: `Unknown theme: ${String(item)}` };
    }
    if (!clean.includes(item)) clean.push(item);
  }
  return { ok: true, themes: clean };
}

export function validateAnswers(
  _formatId: FormatId,
  raw: unknown,
  opts: {
    allowEmpty?: boolean;
    defaultScope?: ScopeMode;
    depthMode?: DepthMode;
    selectedThemes?: string[];
  } = {}
):
  | {
      ok: true;
      answers: AnswersMap;
      answeredCount: number;
      expectedCount: number;
      isComplete: boolean;
      respondentType: string | null;
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'answers must be a JSON object' };
  }
  const defaultScope: ScopeMode = opts.defaultScope ?? 'enterprise';
  const depthMode: DepthMode = opts.depthMode ?? 'fast';
  const selectedThemes = opts.selectedThemes ?? [];
  const obj = raw as Record<string, unknown>;
  const byId = SCORED_BY_ID;
  const clean: AnswersMap = {};

  for (const [qid, val] of Object.entries(obj)) {
    if (qid === 'company_name' || qid === 'open_feedback') continue; // stored separately
    const q = byId.get(qid);
    if (!q) return { ok: false, error: `Unknown question: ${qid}` };
    if (val === undefined || val === null || val === '') continue;

    if (q.contextual) {
      if (isContextualObject(val)) {
        const keys = Object.keys(val);
        for (const k of keys) {
          if (k !== 'enterprise' && k !== 'personal') {
            return { ok: false, error: `Unknown scope "${k}" for ${qid}` };
          }
        }
        const entRes = validatePrimitiveForQuestion(q, val.enterprise);
        if (!entRes.ok) return entRes;
        const perRes = validatePrimitiveForQuestion(q, val.personal);
        if (!perRes.ok) return perRes;
        const entry: ContextualAnswer = {};
        if (entRes.value !== null) entry.enterprise = entRes.value;
        if (perRes.value !== null) entry.personal = perRes.value;
        if (entry.enterprise !== undefined || entry.personal !== undefined) {
          clean[qid] = entry;
        }
      } else {
        const primRes = validatePrimitiveForQuestion(q, val);
        if (!primRes.ok) return primRes;
        if (primRes.value !== null) {
          const scopeKey: AnswerScope = defaultScope === 'personal' ? 'personal' : 'enterprise';
          clean[qid] = { [scopeKey]: primRes.value };
        }
      }
    } else {
      if (isContextualObject(val)) {
        return { ok: false, error: `Question ${qid} is not contextual` };
      }
      const primRes = validatePrimitiveForQuestion(q, val);
      if (!primRes.ok) return primRes;
      if (primRes.value !== null) {
        clean[qid] = primRes.value;
      }
    }
  }

  const answeredCount = Object.keys(clean).length;
  if (!opts.allowEmpty && answeredCount === 0) {
    return { ok: false, error: 'At least one answered question is required' };
  }
  const respondentType = typeof clean.type === 'string' ? clean.type : null;
  const expected = getExpectedQuestions(defaultScope, depthMode, selectedThemes, respondentType);
  const expectedAnswered = expected.filter((q) => clean[q.id] !== undefined).length;
  const isComplete = expected.length > 0 && expectedAnswered === expected.length;

  return {
    ok: true,
    answers: clean,
    answeredCount,
    expectedCount: expected.length,
    isComplete,
    respondentType,
  };
}

const asArr = (v: PrimitiveAnswer | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

function extractScopedAnswer(
  q: QuestionDef,
  rawVal: AnswerValue | undefined,
  defaultScope: ScopeMode
): { enterprise: string[]; personal: string[]; any: string[] } {
  if (rawVal === undefined) return { enterprise: [], personal: [], any: [] };
  if (q.contextual) {
    if (isContextualObject(rawVal)) {
      const ent = asArr(rawVal.enterprise);
      const per = asArr(rawVal.personal);
      const any = [...new Set([...ent, ...per])];
      return { enterprise: ent, personal: per, any };
    }
    const vals = asArr(rawVal);
    return defaultScope === 'personal'
      ? { enterprise: [], personal: vals, any: vals }
      : { enterprise: vals, personal: [], any: vals };
  }
  const vals = isContextualObject(rawVal) ? [] : asArr(rawVal);
  if (defaultScope === 'personal') {
    return { enterprise: [], personal: vals, any: vals };
  }
  if (defaultScope === 'both') {
    return { enterprise: vals, personal: vals, any: vals };
  }
  return { enterprise: vals, personal: [], any: vals };
}

type RawOptionStat = {
  id: string;
  short: string;
  fr: string;
  en: string;
  n: number;
  byType: Record<string, number>;
  enterprise: number;
  personal: number;
};

type RawQuestionStat = {
  q: QuestionDef;
  n: number;
  nByType: Record<string, number>;
  nEnterprise: number;
  nPersonal: number;
  options: RawOptionStat[];
};

function computeRawStats(submissions: StoredSubmission[]): RawQuestionStat[] {
  const qs = getScoredQuestions();
  return qs.map((q) => {
    const nByType: Record<string, number> = Object.fromEntries(ORG_TYPES.map((t) => [t, 0]));
    const optCounts = new Map<
      string,
      { n: number; byType: Record<string, number>; enterprise: number; personal: number }
    >();
    for (const o of q.options) {
      optCounts.set(o.id, {
        n: 0,
        byType: Object.fromEntries(ORG_TYPES.map((t) => [t, 0])),
        enterprise: 0,
        personal: 0,
      });
    }
    let qn = 0;
    let nEnterprise = 0;
    let nPersonal = 0;

    for (const s of submissions) {
      const val = s.answers[q.id];
      if (val === undefined) continue;
      const ext = extractScopedAnswer(q, val, s.defaultScope || 'enterprise');
      if (ext.any.length === 0) continue;

      qn++;
      const t = s.respondentType;

      // Privacy & methodology rule:
      // - Sector columns (byType / nByType) ONLY aggregate enterprise observations!
      // - Personal-only responses are NEVER poured into enterprise sector columns (except Q1 type room distribution).
      if (q.id === 'type') {
        if (t && t in nByType) nByType[t]++;
      } else if (ext.enterprise.length > 0 && t && t in nByType) {
        nByType[t]++;
      }

      if (ext.enterprise.length > 0) nEnterprise++;
      if (ext.personal.length > 0) nPersonal++;

      for (const oid of ext.any) {
        const entry = optCounts.get(oid);
        if (!entry) continue;
        entry.n++;
        if (q.id === 'type' && t && t in entry.byType) {
          entry.byType[t]++;
        }
      }
      for (const oid of ext.enterprise) {
        const entry = optCounts.get(oid);
        if (!entry) continue;
        entry.enterprise++;
        if (q.id !== 'type' && t && t in entry.byType) {
          entry.byType[t]++;
        }
      }
      for (const oid of ext.personal) {
        const entry = optCounts.get(oid);
        if (!entry) continue;
        entry.personal++;
      }
    }

    return {
      q,
      n: qn,
      nByType,
      nEnterprise,
      nPersonal,
      options: q.options.map((o) => {
        const c = optCounts.get(o.id)!;
        return {
          id: o.id,
          short: o.short,
          fr: o.fr,
          en: o.en,
          n: c.n,
          byType: c.byType,
          enterprise: c.enterprise,
          personal: c.personal,
        };
      }),
    };
  });
}

function maskCell(count: number, denom: number): MaskedCell {
  if (count < MIN_CELL_SIZE || denom < MIN_CELL_SIZE) {
    return { n: null, pct: null, masked: true };
  }
  return { n: count, pct: Math.round((100 * count) / denom), masked: false };
}

export function buildResults(
  _formatId: FormatId,
  status: 'open' | 'closed',
  rev: number,
  submissions: StoredSubmission[],
  funnelInput: { enrolled: number; returnedWithin30m: number; openFeedbackCount?: number },
  nowMs = Date.now()
): PollResults {
  const fmt = getFormat();
  const rawStats = computeRawStats(submissions);
  const submitted = submissions.length;
  const complete = submissions.filter((s) => s.isComplete).length;
  const partial = submitted - complete;
  const lowN = submitted < LOW_N_THRESHOLD;

  const byScope = { enterprise: 0, personal: 0, both: 0 };
  const byDepth = { fast: 0, deep: 0 };
  for (const s of submissions) {
    if (s.defaultScope === 'personal') byScope.personal++;
    else if (s.defaultScope === 'both') byScope.both++;
    else byScope.enterprise++;
    if (s.depthMode === 'deep') byDepth.deep++;
    else byDepth.fast++;
  }

  const rawOpenCount = funnelInput.openFeedbackCount ?? 0;
  const openFeedbackCount = rawOpenCount >= MIN_CELL_SIZE ? rawOpenCount : null;

  const stats: QuestionAggregate[] = rawStats.map((rs) => {
    const nByType: Record<string, number | null> | null = lowN
      ? null
      : Object.fromEntries(
          ORG_TYPES.map((t) => [t, rs.nByType[t] < MIN_TYPE_SIZE ? null : rs.nByType[t]])
        );
    const options: OptionAggregate[] = rs.options.map((o) => {
      const room = maskCell(o.n, rs.n);
      const byType: Record<string, MaskedCell> | null = lowN
        ? null
        : Object.fromEntries(
            ORG_TYPES.map((t) => {
              const denom = rs.nByType[t];
              if (denom < MIN_TYPE_SIZE) return [t, { n: null, pct: null, masked: true }];
              return [t, maskCell(o.byType[t], denom)];
            })
          );
      return {
        id: o.id,
        short: o.short,
        fr: o.fr,
        en: o.en,
        n: room.n,
        pct: room.pct,
        masked: room.masked,
        byType,
        byScope: {
          enterprise: maskCell(o.enterprise, rs.nEnterprise),
          personal: maskCell(o.personal, rs.nPersonal),
        },
      };
    });
    return {
      id: rs.q.id,
      tier: rs.q.tier,
      deepTheme: rs.q.deepTheme,
      section: rs.q.section,
      theme: rs.q.theme,
      type: rs.q.type,
      ...(rs.q.scaleKind ? { scaleKind: rs.q.scaleKind } : {}),
      ...(rs.q.neutralOptionId ? { neutralOptionId: rs.q.neutralOptionId } : {}),
      ...(rs.q.nonSubstantive ? { nonSubstantive: rs.q.nonSubstantive } : {}),
      contextual: Boolean(rs.q.contextual),
      label: rs.q.label,
      moment: rs.q.moment,
      n: rs.n,
      nByType,
      nByScope: { enterprise: rs.nEnterprise, personal: rs.nPersonal },
      options,
    };
  });

  return {
    format: {
      id: fmt.id,
      name: fmt.name,
      estimatedSeconds: { min: fmt.estimatedSeconds.min, max: fmt.estimatedSeconds.max },
    },
    themes: getThemes(),
    status,
    rev,
    updatedAt: new Date(nowMs).toISOString(),
    rules: { minCellSize: MIN_CELL_SIZE, minTypeSize: MIN_TYPE_SIZE, lowNThreshold: LOW_N_THRESHOLD },
    funnel: {
      enrolled: funnelInput.enrolled,
      returnedWithin30m: funnelInput.returnedWithin30m,
      submitted,
      complete,
      partial,
      lowN,
      byScope,
      byDepth,
      openFeedbackCount,
    },
    stats,
  };
}

// ---------- Two-layer live graph (Enterprise sectors + Personal root -> answers) ----------

function themeVisual(section: string, theme: string) {
  if (theme === 'code_tools' || theme === 'general_ai') {
    return { shape: 'circle', tone: 'category2', family: 'tools' };
  }
  if (
    theme === 'maturity_sdlc' ||
    theme === 'maturity_governance' ||
    theme === 'maturity_business' ||
    theme === 'autonomy'
  ) {
    return { shape: 'square', tone: 'category3', family: 'levels' };
  }
  if (section === 'carriere') {
    return { shape: 'diamond', tone: 'category6', family: 'career' };
  }
  return { shape: 'diamond', tone: 'category5', family: 'practices' };
}

function submissionScopes(
  s: StoredSubmission,
  qs: QuestionDef[]
): { hasEnterprise: boolean; hasPersonal: boolean } {
  let hasEnterprise = s.defaultScope !== 'personal';
  let hasPersonal = s.defaultScope !== 'enterprise';
  if (hasEnterprise && hasPersonal) return { hasEnterprise, hasPersonal };
  for (const q of qs) {
    if (!q.contextual) continue;
    const val = s.answers[q.id];
    if (!isContextualObject(val)) continue;
    if (asArr(val.enterprise).length > 0) hasEnterprise = true;
    if (asArr(val.personal).length > 0) hasPersonal = true;
    if (hasEnterprise && hasPersonal) break;
  }
  return { hasEnterprise, hasPersonal };
}

export function buildLiveGraph(
  _formatId: FormatId,
  status: 'open' | 'closed',
  rev: number,
  submissions: StoredSubmission[]
): LiveGraphPayload {
  const qs = getScoredQuestions();
  const rawStats = computeRawStats(submissions);
  const submitted = submissions.length;
  const lowN = submitted < LOW_N_THRESHOLD;
  const nodes: LiveGraphNode[] = [];
  const edges: LiveGraphEdge[] = [];

  if (submitted === 0) {
    return { format: QUESTIONNAIRE_ID, status, rev, lowN, submitted, nodes, edges };
  }

  let enterpriseSubs = 0;
  let personalSubs = 0;
  for (const s of submissions) {
    const sc = submissionScopes(s, qs);
    if (sc.hasEnterprise) enterpriseSubs++;
    if (sc.hasPersonal) personalSubs++;
  }
  const hasTwoLayers = enterpriseSubs >= MIN_CELL_SIZE && personalSubs >= MIN_CELL_SIZE;

  if (lowN) {
    if (hasTwoLayers) {
      nodes.push({
        id: 'scope:enterprise',
        label: 'En entreprise',
        kind: 'company_type',
        group: 'company_type',
        tone: 'category1',
        shape: 'hexagon',
        weight: Math.max(1.5, Math.sqrt(enterpriseSubs / 18)),
        rawCount: enterpriseSubs,
      });
      nodes.push({
        id: 'scope:personal',
        label: 'Pratique perso',
        kind: 'personal_root',
        group: 'personal_root',
        tone: 'category8',
        shape: 'hexagon',
        weight: Math.max(1.5, Math.sqrt(personalSubs / 18)),
        rawCount: personalSubs,
      });
    } else if (submitted >= MIN_CELL_SIZE) {
      nodes.push({
        id: 'room:all',
        label: 'Salle entière',
        kind: 'company_type',
        group: 'company_type',
        tone: 'category1',
        shape: 'hexagon',
        weight: Math.max(1.8, Math.sqrt(submitted / 20)),
        rawCount: submitted,
      });
    }
  } else {
    const typeTones: Record<string, string> = {
      manuf: 'category1',
      services: 'category2',
      pme: 'category3',
      startup: 'category4',
      autre: 'category5',
    };
    const typeStat = rawStats[0];
    // Count enterprise-layer respondents per sector for root weight
    const entSectorCounts: Record<string, number> = Object.fromEntries(ORG_TYPES.map((t) => [t, 0]));
    for (const s of submissions) {
      if (s.defaultScope !== 'personal' && s.respondentType && s.respondentType in entSectorCounts) {
        entSectorCounts[s.respondentType]++;
      }
    }
    for (let idx = 0; idx < qs[0].options.length; idx++) {
      const o = qs[0].options[idx];
      const cnt = entSectorCounts[o.id] || 0;
      if (cnt < MIN_TYPE_SIZE) continue;
      nodes.push({
        id: `type:${o.id}`,
        label: o.short,
        kind: 'company_type',
        group: 'company_type',
        tone: typeTones[o.id] || 'category1',
        shape: 'hexagon',
        weight: Math.max(1.4, Math.sqrt(cnt / 16)),
        rawCount: cnt,
      });
    }
    if (personalSubs >= MIN_CELL_SIZE) {
      nodes.push({
        id: 'scope:personal',
        label: 'Pratique perso',
        kind: 'personal_root',
        group: 'personal_root',
        tone: 'category8',
        shape: 'hexagon',
        weight: Math.max(1.4, Math.sqrt(personalSubs / 16)),
        rawCount: personalSubs,
      });
    }
    void typeStat;
  }

  const answerNodes: LiveGraphNode[] = [];
  for (let qi = 1; qi < rawStats.length; qi++) {
    const rs = rawStats[qi];
    if (rs.n < MIN_CELL_SIZE) continue;
    const vis = themeVisual(rs.q.section, rs.q.theme);
    const topOpts = rs.options
      .filter((so) => so.n >= MIN_CELL_SIZE)
      .sort((a, b) => b.n - a.n)
      .slice(0, 3);

    for (const so of topOpts) {
      const nodeId = `${rs.q.id}:${so.id}`;
      const share = so.n / Math.max(1, rs.n);
      answerNodes.push({
        id: nodeId,
        label: so.short,
        kind: rs.q.theme,
        group: vis.family,
        tone: vis.tone,
        shape: vis.shape,
        weight: Math.max(0.7, Math.sqrt(share * 4.5)),
        rawCount: so.n,
        pct: Math.round(share * 100),
        tier: rs.q.tier,
        deepTheme: rs.q.deepTheme,
        questionId: rs.q.id,
      });

      if (lowN) {
        if (hasTwoLayers) {
          if (so.enterprise >= MIN_CELL_SIZE && rs.nEnterprise >= MIN_CELL_SIZE) {
            const sEnt = so.enterprise / rs.nEnterprise;
            edges.push({
              source: 'scope:enterprise',
              target: nodeId,
              relation: `${so.enterprise} (${Math.round(sEnt * 100)} %)`,
              weight: so.enterprise,
              width: Math.max(1.4, Math.min(4.5, 1 + sEnt * 4)),
              kind: 'answers',
              scope: 'enterprise',
            });
          }
          if (so.personal >= MIN_CELL_SIZE && rs.nPersonal >= MIN_CELL_SIZE) {
            const sPer = so.personal / rs.nPersonal;
            edges.push({
              source: 'scope:personal',
              target: nodeId,
              relation: `${so.personal} (${Math.round(sPer * 100)} %)`,
              weight: so.personal,
              width: Math.max(1.4, Math.min(4.5, 1 + sPer * 4)),
              kind: 'answers',
              scope: 'personal',
              dash: 'long-dash',
            });
          }
        } else if (submitted >= MIN_CELL_SIZE) {
          edges.push({
            source: 'room:all',
            target: nodeId,
            relation: `${so.n} (${Math.round(share * 100)} %)`,
            weight: so.n,
            width: Math.max(1.4, Math.min(4.5, 1 + share * 4)),
            kind: 'answers',
            scope: 'enterprise',
          });
        }
      } else {
        // Enterprise layer: sector -> answer
        const entBase = rs.nEnterprise > 0 ? so.enterprise / rs.nEnterprise : share;
        for (const t of ORG_TYPES) {
          const c = so.byType[t];
          if (c < MIN_CELL_SIZE || rs.nByType[t] < MIN_TYPE_SIZE) continue;
          const typeShare = c / rs.nByType[t];
          const lift = typeShare / Math.max(0.001, entBase);
          if (lift < 1.1) continue;
          edges.push({
            source: `type:${t}`,
            target: nodeId,
            relation: `${Math.round(typeShare * 100)} % · ×${lift.toFixed(2)} (${c})`,
            weight: c,
            lift: +lift.toFixed(2),
            width: Math.max(1.4, Math.min(4.8, 1 + (c / Math.max(15, submitted * 0.14)) * 2.5)),
            emphasis: lift >= 1.3,
            kind: 'answers',
            scope: 'enterprise',
          });
        }
        // Personal layer: scope:personal -> answer (long-dash)
        if (so.personal >= MIN_CELL_SIZE && rs.nPersonal >= MIN_CELL_SIZE) {
          const perShare = so.personal / rs.nPersonal;
          const lift = perShare / Math.max(0.001, share);
          if (perShare >= 0.15 || lift >= 1.1) {
            edges.push({
              source: 'scope:personal',
              target: nodeId,
              relation: `${Math.round(perShare * 100)} % perso (${so.personal})`,
              weight: so.personal,
              lift: +lift.toFixed(2),
              width: Math.max(1.4, Math.min(4.8, 1 + (so.personal / Math.max(15, submitted * 0.14)) * 2.5)),
              emphasis: lift >= 1.25,
              kind: 'answers',
              scope: 'personal',
              dash: 'long-dash',
            });
          }
        }
      }
    }
  }

  nodes.push(...answerNodes);

  if (edges.length > 0) {
    const connected = new Set<string>();
    for (const e of edges) {
      connected.add(e.source);
      connected.add(e.target);
    }
    return {
      format: QUESTIONNAIRE_ID,
      status,
      rev,
      lowN,
      submitted,
      nodes: nodes.filter(
        (n) => n.kind === 'company_type' || n.kind === 'personal_root' || connected.has(n.id)
      ),
      edges,
    };
  }
  return { format: QUESTIONNAIRE_ID, status, rev, lowN, submitted, nodes, edges };
}

// ---------- Engram v2 export (8 communities, NetworkX node-link JSON) ----------
export const ENGRAM_COMMUNITIES = [
  { id: 0, name: 'Contextes et secteurs' },
  { id: 1, name: 'Outils' },
  { id: 2, name: 'Connaissance et pratiques' },
  { id: 3, name: 'Niveaux et gouvernance' },
  { id: 4, name: 'Décision et cadrage' },
  { id: 5, name: 'Ressources et délégation' },
  { id: 6, name: 'Métier et journée' },
  { id: 7, name: 'Carrière et rôle' },
] as const;

const CODE_TOOL_SLUGS: Record<string, string> = {
  claude: 'claude_code',
  codex: 'codex',
  muse: 'muse',
  agy: 'antigravity',
  opencode: 'opencode',
  kimi: 'kimi',
  glm: 'glm',
  vibe: 'mistral_vibe',
  ide: 'ide_agent',
  aucun: 'none',
};

const toAsciiSlug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

export function engramNodeId(questionId: string, optionId: string): string {
  if (questionId === 'type') return `org_${toAsciiSlug(optionId)}`;
  if (questionId === 'code_tools') {
    return `tool_${CODE_TOOL_SLUGS[optionId] || toAsciiSlug(optionId)}`;
  }
  if (questionId === 'gen_ai') return `genai_${toAsciiSlug(optionId)}`;
  return `${toAsciiSlug(questionId)}_${toAsciiSlug(optionId)}`;
}

function communityForQuestion(q: QuestionDef): { id: number; name: string } {
  if (q.theme === 'company_type') return ENGRAM_COMMUNITIES[0];
  if (q.theme === 'code_tools' || q.theme === 'general_ai') return ENGRAM_COMMUNITIES[1];
  if (
    q.theme === 'maturity_sdlc' ||
    q.theme === 'maturity_governance' ||
    q.theme === 'maturity_business' ||
    q.theme === 'supply_chain' ||
    q.theme === 'review'
  ) {
    return ENGRAM_COMMUNITIES[3];
  }
  if (q.section === 'connaissance') return ENGRAM_COMMUNITIES[2];
  if (q.section === 'decision') return ENGRAM_COMMUNITIES[4];
  if (q.section === 'delegation') return ENGRAM_COMMUNITIES[5];
  if (q.section === 'carriere') return ENGRAM_COMMUNITIES[7];
  return ENGRAM_COMMUNITIES[6];
}

/**
 * Builds the Engram v2 NetworkX node-link graph strictly from aggregated counts (>= MIN_CELL_SIZE).
 * Never emits individual answers, company_name, or open_feedback text; all IDs are stable lowercase ASCII.
 */
export function buildEngramGraph(
  _formatId: FormatId,
  submissions: StoredSubmission[],
  nowMs = Date.now()
): EngramGraph {
  const qs = getScoredQuestions(); // excludes text (company_name & open_feedback)
  const rawStats = computeRawStats(submissions);
  const submitted = submissions.length;
  const lowN = submitted < LOW_N_THRESHOLD;

  const nodes: EngramNode[] = [];
  const validNodeIds = new Set<string>();
  const nodeEnterpriseWeight = new Map<string, number>();
  const nodePersonalWeight = new Map<string, number>();

  // Context root nodes in community 0 (counting both defaultScope and per-question scope toggles)
  const subScopeCache = submissions.map((s) => submissionScopes(s, qs));
  let entTotal = 0;
  let perTotal = 0;
  for (const sc of subScopeCache) {
    if (sc.hasEnterprise) entTotal++;
    if (sc.hasPersonal) perTotal++;
  }
  if (entTotal >= MIN_CELL_SIZE) {
    validNodeIds.add('ctx_enterprise');
    nodeEnterpriseWeight.set('ctx_enterprise', entTotal);
    nodes.push({
      id: 'ctx_enterprise',
      label: 'En entreprise',
      file_type: 'concept',
      community: ENGRAM_COMMUNITIES[0].id,
      community_name: ENGRAM_COMMUNITIES[0].name,
      tier: 'core',
      weight: entTotal,
      weight_enterprise: entTotal,
      weight_personal: null,
    });
  }
  if (perTotal >= MIN_CELL_SIZE) {
    validNodeIds.add('ctx_personal');
    nodePersonalWeight.set('ctx_personal', perTotal);
    nodes.push({
      id: 'ctx_personal',
      label: 'Pratique perso',
      file_type: 'concept',
      community: ENGRAM_COMMUNITIES[0].id,
      community_name: ENGRAM_COMMUNITIES[0].name,
      tier: 'core',
      weight: perTotal,
      weight_enterprise: null,
      weight_personal: perTotal,
    });
  }

  for (const rs of rawStats) {
    if (lowN && rs.q.id === 'type') continue;
    const comm = communityForQuestion(rs.q);
    const tier: 'core' | 'deep' = rs.q.tier === 'deep' ? 'deep' : 'core';
    for (const o of rs.options) {
      if (o.n < MIN_CELL_SIZE) continue;
      const id = engramNodeId(rs.q.id, o.id);
      validNodeIds.add(id);
      if (o.enterprise > 0) nodeEnterpriseWeight.set(id, o.enterprise);
      if (o.personal > 0) nodePersonalWeight.set(id, o.personal);
      nodes.push({
        id,
        label: o.short,
        file_type: 'concept',
        community: comm.id,
        community_name: comm.name,
        tier,
        weight: o.n,
        weight_enterprise: o.enterprise >= MIN_CELL_SIZE ? o.enterprise : null,
        weight_personal: o.personal >= MIN_CELL_SIZE ? o.personal : null,
      });
    }
  }

  // Co-answered links separated by enterprise and personal observation layers
  const pairEnt = new Map<string, number>();
  const pairPer = new Map<string, number>();

  const recordPairs = (
    items: { qid: string; nid: string }[],
    targetMap: Map<string, number>
  ) => {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        if (items[i].qid === items[j].qid) continue;
        const a = items[i].nid;
        const b = items[j].nid;
        if (a === b) continue;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        targetMap.set(key, (targetMap.get(key) || 0) + 1);
      }
    }
  };

  for (let si = 0; si < submissions.length; si++) {
    const s = submissions[si];
    const sc = subScopeCache[si];
    const entItems: { qid: string; nid: string }[] = [];
    const perItems: { qid: string; nid: string }[] = [];

    if (sc.hasEnterprise && validNodeIds.has('ctx_enterprise')) {
      entItems.push({ qid: '__ctx', nid: 'ctx_enterprise' });
    }
    if (sc.hasPersonal && validNodeIds.has('ctx_personal')) {
      perItems.push({ qid: '__ctx', nid: 'ctx_personal' });
    }

    for (const q of qs) {
      if (lowN && q.id === 'type') continue;
      const ext = extractScopedAnswer(q, s.answers[q.id], s.defaultScope || 'enterprise');
      for (const oid of ext.enterprise) {
        const nid = engramNodeId(q.id, oid);
        if (validNodeIds.has(nid)) entItems.push({ qid: q.id, nid });
      }
      // Personal observations NEVER link to org_<sector> nodes!
      if (q.id !== 'type') {
        for (const oid of ext.personal) {
          const nid = engramNodeId(q.id, oid);
          if (validNodeIds.has(nid)) perItems.push({ qid: q.id, nid });
        }
      }
    }

    recordPairs(entItems, pairEnt);
    recordPairs(perItems, pairPer);
  }

  const allPairKeys = new Set([...pairEnt.keys(), ...pairPer.keys()]);
  const links: EngramLink[] = [];

  for (const pairKey of allPairKeys) {
    const wEnt = pairEnt.get(pairKey) || 0;
    const wPer = pairPer.get(pairKey) || 0;
    const maskedEnt = wEnt >= MIN_CELL_SIZE ? wEnt : null;
    const maskedPer = wPer >= MIN_CELL_SIZE ? wPer : null;
    const total = (maskedEnt || 0) + (maskedPer || 0);
    if (total < MIN_CELL_SIZE) continue;

    const [source, target] = pairKey.split('|');
    const scope: 'enterprise' | 'personal' | 'both' =
      maskedEnt && maskedPer ? 'both' : maskedEnt ? 'enterprise' : 'personal';

    let liftEnt: number | null = null;
    if (maskedEnt && entTotal >= MIN_CELL_SIZE) {
      const ca = nodeEnterpriseWeight.get(source) || 0;
      const cb = nodeEnterpriseWeight.get(target) || 0;
      if (ca >= MIN_CELL_SIZE && cb >= MIN_CELL_SIZE) {
        liftEnt = +(((maskedEnt / entTotal) / ((ca / entTotal) * (cb / entTotal))).toFixed(2));
      }
    }
    let liftPer: number | null = null;
    if (maskedPer && perTotal >= MIN_CELL_SIZE) {
      const ca = nodePersonalWeight.get(source) || 0;
      const cb = nodePersonalWeight.get(target) || 0;
      if (ca >= MIN_CELL_SIZE && cb >= MIN_CELL_SIZE) {
        liftPer = +(((maskedPer / perTotal) / ((ca / perTotal) * (cb / perTotal))).toFixed(2));
      }
    }

    links.push({
      source,
      target,
      relation: 'co_answered',
      scope,
      weight: total,
      weight_enterprise: maskedEnt,
      weight_personal: maskedPer,
      lift_enterprise: liftEnt,
      lift_personal: liftPer,
      confidence: 'EXTRACTED',
      confidence_score: 1,
    });
  }

  links.sort((a, b) => b.weight - a.weight || a.source.localeCompare(b.source) || a.target.localeCompare(b.target));

  return {
    directed: false,
    multigraph: false,
    graph: {
      schema: 'keynote-poll/engram@2',
      format: QUESTIONNAIRE_ID,
      submitted,
      low_n: lowN,
      min_cell_size: MIN_CELL_SIZE,
      communities: ENGRAM_COMMUNITIES.length,
      generated_at: new Date(nowMs).toISOString(),
    },
    nodes,
    links,
    hyperedges: [],
  };
}
