// Questionnaire definitions, answer validation, privacy-safe aggregation (< 5 masked,
// whole-room view under 120 responses), live ForceGraph view, and Engram (NetworkX node-link) export.
import questionnairesData from '../../data/questionnaires.json' with { type: 'json' };

export type LocalizedText = { fr: string; en: string };
export type QuestionOption = { id: string; fr: string; en: string; short: string };
export type QuestionType = 'single' | 'multi' | 'scale' | 'text';
export type QuestionDef = {
  id: string;
  section: string;
  moment: LocalizedText;
  theme: string;
  type: QuestionType;
  label: LocalizedText;
  options: QuestionOption[];
  exclusive?: string[];
  optional?: boolean;
  maxLength?: number;
  display?: string;
};
export type FormatId = 'A' | 'B' | 'C';
export type FormatDef = {
  id: FormatId;
  name: LocalizedText;
  estimatedSeconds: { min: number; max: number };
  questions: QuestionDef[];
};
export type QuestionnairesDoc = {
  schema: string;
  event: { name: string; session: string; date: string; place: string };
  locales: string[];
  defaultLocale: string;
  rules: Record<string, unknown>;
  formats: FormatDef[];
};

export const QUESTIONNAIRES = questionnairesData as QuestionnairesDoc;
export const FORMAT_IDS: FormatId[] = ['A', 'B', 'C'];
export const DEFAULT_FORMAT: FormatId = 'C';
export const ORG_TYPES = ['manuf', 'services', 'pme', 'startup', 'autre'] as const;
export const MIN_CELL_SIZE = 5;
export const MIN_TYPE_SIZE = 10;
export const LOW_N_THRESHOLD = 120;
export const MAX_COMPANY_NAME_LENGTH = 80;

export type AnswerValue = string | string[];
export type AnswersMap = Record<string, AnswerValue>;

export type StoredSubmission = {
  submissionId: string;
  formatId: FormatId;
  respondentType: string | null;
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
};

export type QuestionAggregate = {
  id: string;
  theme: string;
  type: QuestionType;
  label: LocalizedText;
  moment: LocalizedText;
  n: number;
  nByType: Record<string, number | null> | null;
  options: OptionAggregate[];
};

export type PollResults = {
  format: { id: FormatId; name: LocalizedText; estimatedSeconds: { min: number; max: number } };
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
  weight?: number;
};

export type EngramLink = {
  source: string;
  target: string;
  relation: 'co_answered';
  weight: number;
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
  return raw === 'A' || raw === 'B' || raw === 'C';
}

export function getFormat(formatId: FormatId): FormatDef {
  return QUESTIONNAIRES.formats.find((f) => f.id === formatId) || QUESTIONNAIRES.formats[2];
}

export function getScoredQuestions(formatId: FormatId): QuestionDef[] {
  return getFormat(formatId).questions.filter((q) => q.type !== 'text');
}

export function normalizeCompanyName(raw: unknown): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: null };
  if (typeof raw !== 'string') return { ok: false, error: 'companyName must be a string' };
  const cleaned = raw.replace(/[\r\n\t]+/g, ' ').trim();
  if (!cleaned) return { ok: true, value: null };
  if (cleaned.length > MAX_COMPANY_NAME_LENGTH) {
    return { ok: false, error: `companyName exceeds ${MAX_COMPANY_NAME_LENGTH} characters` };
  }
  return { ok: true, value: cleaned };
}

export function validateAnswers(
  formatId: FormatId,
  raw: unknown,
  opts: { allowEmpty?: boolean } = {}
): { ok: true; answers: AnswersMap; answeredCount: number; isComplete: boolean; respondentType: string | null } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'answers must be a JSON object' };
  }
  const obj = raw as Record<string, unknown>;
  const scored = getScoredQuestions(formatId);
  const byId = new Map(scored.map((q) => [q.id, q]));
  const clean: AnswersMap = {};

  for (const [qid, val] of Object.entries(obj)) {
    if (qid === 'company_name') continue; // never stored in answers
    const q = byId.get(qid);
    if (!q) return { ok: false, error: `Unknown question: ${qid}` };
    if (val === undefined || val === null || val === '') continue;

    const validOpts = new Set(q.options.map((o) => o.id));
    if (q.type === 'multi') {
      if (!Array.isArray(val)) return { ok: false, error: `Question ${qid} expects an array` };
      const deduped: string[] = [];
      for (const item of val) {
        if (typeof item !== 'string' || !validOpts.has(item)) {
          return { ok: false, error: `Invalid option for ${qid}` };
        }
        if (!deduped.includes(item)) deduped.push(item);
      }
      if (deduped.length === 0) continue;
      const excl = new Set(q.exclusive || []);
      if (deduped.length > 1 && deduped.some((v) => excl.has(v))) {
        return { ok: false, error: `Exclusive option cannot be combined in ${qid}` };
      }
      clean[qid] = deduped;
    } else {
      if (typeof val !== 'string' || !validOpts.has(val)) {
        return { ok: false, error: `Invalid option for ${qid}` };
      }
      clean[qid] = val;
    }
  }

  const answeredCount = Object.keys(clean).length;
  if (!opts.allowEmpty && answeredCount === 0) {
    return { ok: false, error: 'At least one answered question is required' };
  }
  const respondentType = typeof clean.type === 'string' ? clean.type : null;
  return {
    ok: true,
    answers: clean,
    answeredCount,
    isComplete: answeredCount === scored.length,
    respondentType,
  };
}

const asArr = (v: AnswerValue | undefined): string[] =>
  v === undefined ? [] : Array.isArray(v) ? v : [v];

type RawOptionStat = {
  id: string;
  short: string;
  fr: string;
  en: string;
  n: number;
  byType: Record<string, number>;
};

type RawQuestionStat = {
  q: QuestionDef;
  n: number;
  nByType: Record<string, number>;
  options: RawOptionStat[];
};

function computeRawStats(formatId: FormatId, submissions: StoredSubmission[]): RawQuestionStat[] {
  const qs = getScoredQuestions(formatId);
  return qs.map((q) => {
    const nByType: Record<string, number> = Object.fromEntries(ORG_TYPES.map((t) => [t, 0]));
    const optCounts = new Map<string, { n: number; byType: Record<string, number> }>();
    for (const o of q.options) {
      optCounts.set(o.id, { n: 0, byType: Object.fromEntries(ORG_TYPES.map((t) => [t, 0])) });
    }
    let qn = 0;
    for (const s of submissions) {
      const val = s.answers[q.id];
      if (val === undefined) continue;
      qn++;
      const t = s.respondentType;
      if (t && t in nByType) nByType[t]++;
      for (const oid of asArr(val)) {
        const entry = optCounts.get(oid);
        if (!entry) continue;
        entry.n++;
        if (t && t in entry.byType) entry.byType[t]++;
      }
    }
    return {
      q,
      n: qn,
      nByType,
      options: q.options.map((o) => {
        const c = optCounts.get(o.id)!;
        return { id: o.id, short: o.short, fr: o.fr, en: o.en, n: c.n, byType: c.byType };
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
  formatId: FormatId,
  status: 'open' | 'closed',
  rev: number,
  submissions: StoredSubmission[],
  funnelInput: { enrolled: number; returnedWithin30m: number },
  nowMs = Date.now()
): PollResults {
  const fmt = getFormat(formatId);
  const rawStats = computeRawStats(formatId, submissions);
  const submitted = submissions.length;
  const complete = submissions.filter((s) => s.isComplete).length;
  const partial = submitted - complete;
  const lowN = submitted < LOW_N_THRESHOLD;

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
      };
    });
    return {
      id: rs.q.id,
      theme: rs.q.theme,
      type: rs.q.type,
      label: rs.q.label,
      moment: rs.q.moment,
      n: rs.n,
      nByType,
      options,
    };
  });

  return {
    format: { id: fmt.id, name: fmt.name, estimatedSeconds: fmt.estimatedSeconds },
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
    },
    stats,
  };
}

// Visual graph for ForceGraph in RoomView (same structure as polls/src/sim-engine.js, all < 5 masked).
export function buildLiveGraph(
  formatId: FormatId,
  status: 'open' | 'closed',
  rev: number,
  submissions: StoredSubmission[]
): LiveGraphPayload {
  const qs = getScoredQuestions(formatId);
  const rawStats = computeRawStats(formatId, submissions);
  const submitted = submissions.length;
  const lowN = submitted < LOW_N_THRESHOLD;
  const nodes: LiveGraphNode[] = [];
  const edges: LiveGraphEdge[] = [];

  if (submitted === 0) {
    return { format: formatId, status, rev, lowN, submitted, nodes, edges };
  }

  if (lowN) {
    if (submitted >= MIN_CELL_SIZE) {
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
    for (let idx = 0; idx < qs[0].options.length; idx++) {
      const o = qs[0].options[idx];
      const so = typeStat.options.find((x) => x.id === o.id);
      if (!so || so.n < MIN_CELL_SIZE) continue;
      nodes.push({
        id: `type:${o.id}`,
        label: o.short,
        kind: 'company_type',
        group: 'company_type',
        tone: typeTones[o.id] || 'category1',
        shape: 'hexagon',
        weight: Math.max(1.4, Math.sqrt(so.n / 16)),
        fx: 110 + idx * 175,
        fy: idx % 2 === 0 ? 185 : 275,
        rawCount: so.n,
      });
    }
  }

  const themeVisual = (theme: string) => {
    if (theme === 'code_tools' || theme === 'general_ai') {
      return { shape: 'circle', tone: 'category2', family: 'tools' };
    }
    if (
      theme === 'maturity_sdlc' ||
      theme === 'maturity_governance' ||
      theme === 'maturity_business' ||
      theme === 'autonomy'
    ) {
      return { shape: 'square', tone: 'category6', family: 'levels' };
    }
    return { shape: 'diamond', tone: 'category7', family: 'practices' };
  };

  const answerNodes: LiveGraphNode[] = [];
  for (let qi = 1; qi < rawStats.length; qi++) {
    const rs = rawStats[qi];
    if (rs.n < MIN_CELL_SIZE) continue;
    const vis = themeVisual(rs.q.theme);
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
      });
      if (lowN) {
        if (submitted >= MIN_CELL_SIZE) {
          edges.push({
            source: 'room:all',
            target: nodeId,
            relation: `${so.n} (${Math.round(share * 100)} %)`,
            weight: so.n,
            width: Math.max(1.2, Math.min(4.5, 1 + share * 4)),
            kind: 'answers',
          });
        }
      } else {
        for (const t of ORG_TYPES) {
          const c = so.byType[t];
          if (c < MIN_CELL_SIZE || rs.nByType[t] < MIN_TYPE_SIZE) continue;
          const typeShare = c / rs.nByType[t];
          const lift = typeShare / Math.max(0.001, share);
          if (lift < 1.15) continue;
          edges.push({
            source: `type:${t}`,
            target: nodeId,
            relation: `${Math.round(typeShare * 100)} % · ×${lift.toFixed(2)} (${c})`,
            weight: c,
            lift: +lift.toFixed(2),
            width: Math.max(1.2, Math.min(4.5, 1 + (c / Math.max(15, submitted * 0.14)) * 2.5)),
            emphasis: lift >= 1.35,
            kind: 'answers',
          });
        }
      }
    }
  }

  const answerIdSet = new Set(answerNodes.map((n) => n.id));
  nodes.push(...answerNodes);

  if (!lowN && submitted >= 40) {
    const cnt = new Map<string, number>();
    const pc = new Map<string, number>();
    for (const s of submissions) {
      const filtered: string[] = [];
      for (const q of qs.slice(1)) {
        for (const v of asArr(s.answers[q.id])) {
          const k = `${q.id}:${v}`;
          if (answerIdSet.has(k)) filtered.push(k);
        }
      }
      for (const a of filtered) cnt.set(a, (cnt.get(a) || 0) + 1);
      for (let i = 0; i < filtered.length; i++) {
        for (let j = i + 1; j < filtered.length; j++) {
          const a = filtered[i];
          const b = filtered[j];
          if (a.split(':')[0] === b.split(':')[0]) continue;
          const pairKey = a < b ? `${a}|${b}` : `${b}|${a}`;
          pc.set(pairKey, (pc.get(pairKey) || 0) + 1);
        }
      }
    }
    const coThreshold = Math.max(MIN_CELL_SIZE, Math.round(submitted * 0.05));
    const co: LiveGraphEdge[] = [];
    for (const [pairKey, c] of pc) {
      if (c < coThreshold) continue;
      const [a, b] = pairKey.split('|');
      const lift =
        c / submitted / (((cnt.get(a) || 1) / submitted) * ((cnt.get(b) || 1) / submitted));
      if (lift >= 1.25) {
        co.push({
          source: a,
          target: b,
          relation: `co-réponse ×${lift.toFixed(2)} (${c})`,
          weight: c,
          lift: +lift.toFixed(2),
          dash: 'dashed',
          weak: true,
          width: 1.5,
          kind: 'co_answered',
        });
      }
    }
    co.sort((x, y) => (y.lift || 1) * Math.log(y.weight) - (x.lift || 1) * Math.log(x.weight));
    edges.push(...co.slice(0, 10));
  }

  if (edges.length > 0) {
    const connected = new Set<string>();
    for (const e of edges) {
      connected.add(e.source);
      connected.add(e.target);
    }
    return {
      format: formatId,
      status,
      rev,
      lowN,
      submitted,
      nodes: nodes.filter((n) => n.kind === 'company_type' || connected.has(n.id)),
      edges,
    };
  }
  return { format: formatId, status, rev, lowN, submitted, nodes, edges };
}

// ---------- Engram export (NetworkX node-link JSON) ----------
// Community IDs:
//   0: Types d'organisation
//   1: Outils
//   2: Pratiques
//   3: Niveaux
const ENGRAM_COMMUNITIES = [
  { id: 0, name: "Types d'organisation" },
  { id: 1, name: 'Outils' },
  { id: 2, name: 'Pratiques' },
  { id: 3, name: 'Niveaux' },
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

function communityForTheme(theme: string): { id: number; name: string } {
  if (theme === 'company_type') return ENGRAM_COMMUNITIES[0];
  if (theme === 'code_tools' || theme === 'general_ai') return ENGRAM_COMMUNITIES[1];
  if (
    theme === 'maturity_sdlc' ||
    theme === 'maturity_governance' ||
    theme === 'maturity_business' ||
    theme === 'autonomy'
  ) {
    return ENGRAM_COMMUNITIES[3];
  }
  return ENGRAM_COMMUNITIES[2];
}

/**
 * Builds the Engram NetworkX node-link graph strictly from aggregated counts (>= MIN_CELL_SIZE).
 * Never emits individual answers; never emits company_name as a node; all IDs are stable lowercase ASCII.
 */
export function buildEngramGraph(
  formatId: FormatId,
  submissions: StoredSubmission[],
  nowMs = Date.now()
): EngramGraph {
  const qs = getScoredQuestions(formatId); // excludes text (company_name)
  const rawStats = computeRawStats(formatId, submissions);
  const submitted = submissions.length;
  const lowN = submitted < LOW_N_THRESHOLD;

  const nodes: EngramNode[] = [];
  const validNodeIds = new Set<string>();

  for (const rs of rawStats) {
    // Under lowN (< 120), skip org-type breakdown nodes if they'd be too small; still include any >= MIN_CELL_SIZE
    const comm = communityForTheme(rs.q.theme);
    for (const o of rs.options) {
      if (o.n < MIN_CELL_SIZE) continue;
      if (lowN && rs.q.id === 'type') continue;
      const id = engramNodeId(rs.q.id, o.id);
      validNodeIds.add(id);
      nodes.push({
        id,
        label: o.short,
        file_type: 'concept',
        community: comm.id,
        community_name: comm.name,
        weight: o.n,
      });
    }
  }

  // Co-answered links across distinct questions (including org_type <-> answers when !lowN)
  const pairCounts = new Map<string, number>();
  for (const s of submissions) {
    const present: { qid: string; nid: string }[] = [];
    for (const q of qs) {
      if (lowN && q.id === 'type') continue;
      for (const oid of asArr(s.answers[q.id])) {
        const nid = engramNodeId(q.id, oid);
        if (validNodeIds.has(nid)) present.push({ qid: q.id, nid });
      }
    }
    for (let i = 0; i < present.length; i++) {
      for (let j = i + 1; j < present.length; j++) {
        if (present[i].qid === present[j].qid) continue;
        const a = present[i].nid;
        const b = present[j].nid;
        const key = a < b ? `${a}|${b}` : `${b}|${a}`;
        pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
      }
    }
  }

  const links: EngramLink[] = [];
  for (const [pairKey, weight] of pairCounts) {
    if (weight < MIN_CELL_SIZE) continue;
    const [source, target] = pairKey.split('|');
    links.push({
      source,
      target,
      relation: 'co_answered',
      weight,
      confidence: 'EXTRACTED',
      confidence_score: 1,
    });
  }
  links.sort((a, b) => b.weight - a.weight || a.source.localeCompare(b.source) || a.target.localeCompare(b.target));

  return {
    directed: false,
    multigraph: false,
    graph: {
      format: formatId,
      submitted,
      low_n: lowN,
      min_cell_size: MIN_CELL_SIZE,
      generated_at: new Date(nowMs).toISOString(),
    },
    nodes,
    links,
    hyperedges: [],
  };
}
