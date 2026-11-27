// Moteur de simulation déterministe v2 (graine 20261127).
// Double variable latente (z_ent entreprise, z_perso = z_ent + avance perso),
// répartition contexte (entreprise / perso / les deux) et profondeur (~2 min / 6–8 min),
// agrégation stricte (< 5 masqué, perso jamais mélangé aux colonnes secteur entreprise)
// et graphe deux couches (secteurs entreprise + Pratique perso).

import questionnaires from '../data/questionnaires.json';

export const Q = questionnaires;
export const QUESTIONNAIRE_ID = 'v2';
export const TYPES = ['manuf', 'services', 'pme', 'startup', 'autre'];
export const LOW_N_THRESHOLD = 120;
export const MIN_CELL = 5;
export const MIN_TYPE_SIZE = 10;

export const ASSUMPTIONS = {
  seed: 20261127,
  defaultOpeners: 350,
  defaultNoOpenPct: 10,
  defaultDeepPct: 38,
  defaultPersonalSharePct: 48, // 26 % perso seul + 22 % les deux (52 % entreprise seule)
  minCell: MIN_CELL,
  typeMix: { manuf: 0.14, services: 0.30, pme: 0.24, startup: 0.20, autre: 0.12 },
  scopeMix: { enterprise: 0.52, personal: 0.26, both: 0.22 },
  perQuestionToggleRate: 0.08,
  openFeedbackRate: 0.22,
  mu: { manuf: -0.55, services: -0.2, pme: 0.12, startup: 0.8, autre: 0.15 },
  sd: 0.9,
  personalBoostMean: 0.75,
  personalBoostSd: 0.55,
  enrollment: {
    windowMinutes: 30,
    returnWithin30m: 0.45,
    returnHazardScale: 0.5,
    finishPushRate: 0.97,
    partialPushRate: 0.65,
    partialSkipRate: 0.1,
  },
  dropHazard: { single: 0.016, scale: 0.02, multi: 0.032, fatiguePerQuestion: 0.12 },
  nameRate: { manuf: 0.12, services: 0.10, pme: 0.28, startup: 0.38, autre: 0.08 },
};

export function getQuestionnaire() {
  return Q.questionnaire;
}

export function getThemes() {
  return Q.themes || [];
}

export function getScoredQuestions() {
  return Q.questionnaire.questions.filter((q) => q.type !== 'text');
}

export function getCoreQuestions() {
  return getScoredQuestions().filter((q) => q.tier === 'core');
}

export function getOpenQuestion() {
  return Q.questionnaire.questions.find((q) => q.id === 'open_feedback') || null;
}

export function getDeepQuestionsForThemes(selectedThemes, defaultScope, respondentType) {
  const themeSet = new Set(selectedThemes || []);
  const skipOrg = defaultScope === 'personal' || respondentType === 'autre';
  return getScoredQuestions().filter((q) => {
    if (q.tier !== 'deep') return false;
    if (!q.deepTheme || !themeSet.has(q.deepTheme)) return false;
    if (skipOrg && q.skipIfPersonalOnly) return false;
    return true;
  });
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mk(r) {
  const norm = () => {
    let u = 0;
    while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  };
  const pick = (w) => {
    const ks = Object.keys(w);
    let t = r() * ks.reduce((s, k) => s + w[k], 0);
    for (const k of ks) {
      t -= w[k];
      if (t <= 0) return k;
    }
    return ks[ks.length - 1];
  };
  const soft = (l) => pick(Object.fromEntries(Object.entries(l).map(([k, v]) => [k, Math.exp(v)])));
  const ord = (x, th, ids) => ids[th.filter((t) => x > t).length];
  const bern = (logit) => r() < 1 / (1 + Math.exp(-logit));
  return { norm, pick, soft, ord, bern, r };
}

const adj = (t, m) => m[t] || 0;

// Mélange déterministe des options multi-choix par répondant (options exclusives gardées à la fin)
export function shuffleOptionsForRespondent(question, seedStr) {
  if (question.type !== 'multi') return question.options;
  const excl = new Set(question.exclusive || []);
  const fixed = question.options.filter((o) => excl.has(o.id));
  const movable = question.options.filter((o) => !excl.has(o.id)).slice();
  let h = 2166136261;
  const s = `${question.id}:${seedStr || 'anon'}`;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const r = rng(h >>> 0);
  for (let i = movable.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [movable[i], movable[j]] = [movable[j], movable[i]];
  }
  return [...movable, ...fixed];
}

function drawContextualLayer(R, type, z, isPersonal) {
  const pBoost = isPersonal ? 0.35 : 0;
  const codeL = {
    claude: -0.25 + 0.9 * z + pBoost,
    codex: -0.75 + 0.8 * z + pBoost * 0.6,
    muse: -2.4 + 0.5 * z + pBoost * 0.4,
    agy: -1.8 + 0.65 * z + pBoost * 0.5,
    opencode: -2.0 + 0.85 * z + adj(type, { startup: 0.35 }) + pBoost * 0.6,
    kimi: -2.9 + 0.7 * z,
    glm: -3.2 + 0.7 * z,
    vibe: -2.5 + 0.45 * z,
    ide: 0.35 + 0.2 * z + adj(type, { services: 0.45, manuf: 0.35 }),
  };
  let code_tools = Object.keys(codeL).filter((k) => R.bern(codeL[k]));
  if (!code_tools.length) code_tools = ['aucun'];

  const memory = R.soft({
    none: 0.5 - 0.8 * z,
    files: 0.6 + 0.55 * z + adj(type, { startup: 0.2 }),
    vector: -0.5 + 0.5 * z + adj(type, { services: 0.3 }),
    graph: -1.6 + 0.75 * z + pBoost * 0.5,
    nsp: -1.1 - 0.5 * z,
  });

  const autonomy = R.ord(z + 0.55 * R.norm(), [-0.35, 0.45, 1.35], ['c0', 'c1', 'c2', 'c3']);

  const hidden_decision =
    autonomy === 'c0' && R.r() < 0.6
      ? 'hd_na'
      : R.soft({
          hd_often: -0.6 + 0.75 * z + adj(type, { startup: 0.25 }),
          hd_sometimes: 0.5 + 0.35 * z,
          hd_rarely: 0.25 - 0.35 * z,
          hd_na: -0.6 - 0.85 * z,
        });

  const role_shift = R.soft({
    rs_code: 0.35 + 0.1 * z + adj(type, { pme: 0.2 }),
    rs_review: 0.45 + 0.25 * z + adj(type, { services: 0.2 }),
    rs_spec: -0.1 + 0.65 * z + adj(type, { startup: 0.2 }),
    rs_decide: -0.4 + 0.8 * z + adj(type, { startup: 0.25 }),
    rs_same: 0.1 - 0.85 * z + adj(type, { manuf: 0.25 }),
  });

  const sdlc = R.ord(z + 0.6 * R.norm(), [-0.95, -0.1, 0.8, 1.7], ['m1', 'm2', 'm3', 'm4', 'm5']);

  const genL = {
    chatgpt: 0.6 + 0.2 * z,
    copilot: isPersonal ? -0.9 : -0.15 - 0.2 * z + adj(type, { services: 0.85, manuf: 0.9, startup: -0.8 }),
    gemini: -0.45 + 0.2 * z,
    claude: -0.2 + 0.75 * z + pBoost,
    lechat: -1.9 + 0.15 * z,
    open_local: -1.4 + 0.65 * z + pBoost * 0.8,
  };
  let gen_ai = Object.keys(genL).filter((k) => R.bern(genL[k]));
  if (!gen_ai.length) gen_ai = ['aucune'];

  const governance = R.ord(
    0.55 * z + (isPersonal ? -0.35 : adj(type, { services: 0.45, manuf: 0.3, startup: -0.15 })) + 0.75 * R.norm(),
    [-0.6, 0.25, 1.05, 1.85],
    ['g1', 'g2', 'g3', 'g4', 'g5']
  );

  const revL = {
    r_manual: 0.25 - 0.45 * z,
    r_queue: -0.1 + 0.2 * z + adj(type, { services: 0.3 }),
    r_tests: -0.1 + 0.65 * z,
    r_ai: -0.75 + 0.85 * z + pBoost * 0.4,
  };
  let review_bottleneck = Object.keys(revL).filter((k) => R.bern(revL[k]));
  if (!review_bottleneck.length) review_bottleneck = ['r_na'];

  const scL = {
    sc_tests: 0.1 + 0.65 * z,
    sc_deps: -0.3 + 0.5 * z + adj(type, { services: 0.35, manuf: 0.25 }),
    sc_mcp: -1.3 + 0.85 * z,
    sc_evals: -1.6 + 0.85 * z,
  };
  let supply_chain_gate = Object.keys(scL).filter((k) => R.bern(scL[k]));
  if (!supply_chain_gate.length) supply_chain_gate = ['sc_none'];

  const ctxL = {
    ctx_prompt: 0.6 - 0.4 * z,
    ctx_rules: 0.15 + 0.75 * z,
    ctx_specs: -0.45 + 0.75 * z,
    ctx_docs: -0.65 + 0.55 * z,
    ctx_graph: -1.55 + 0.8 * z,
  };
  let context_practice = Object.keys(ctxL).filter((k) => R.bern(ctxL[k]));
  if (!context_practice.length) context_practice = ['ctx_none'];

  const doc_maintenance = R.soft({
    dm_oral: 0.25 - 0.6 * z,
    dm_human: 0.65 - 0.15 * z,
    dm_co: -0.1 + 0.75 * z,
    dm_wiki: -1.35 + 0.9 * z + pBoost * 0.3,
  });

  const human_agent_collab = R.soft({
    hc_informal: 0.65 - 0.35 * z,
    hc_declare: 0.2 + 0.4 * z,
    hc_shared: -0.8 + 0.85 * z,
    hc_solo: isPersonal ? 0.9 : -0.6 - 0.3 * z,
  });

  const spec_practice = R.soft({
    sp_chat: 0.55 - 0.35 * z,
    sp_plan: 0.3 + 0.55 * z,
    sp_spec: -0.55 + 0.75 * z,
    sp_none: -0.4 - 0.9 * z,
  });

  const decision_trace = R.soft({
    dt_flow: 0.5 - 0.45 * z,
    dt_pr: 0.35 + 0.1 * z,
    dt_spec: -0.25 + 0.55 * z,
    dt_dossier: -1.3 + 0.85 * z,
  });

  const reversibility_routing = R.soft({
    rv_same: 0.5 - 0.45 * z,
    rv_config: -0.1 + 0.55 * z,
    rv_gate: -0.75 + 0.85 * z,
    rv_na: -0.5 - 0.7 * z,
  });

  const agent_rec_follow = R.soft({
    ar_accept: -0.2 - 0.3 * z,
    ar_check: 0.75 + 0.4 * z,
    ar_reframe: -0.1 + 0.6 * z,
    ar_na: -0.6 - 0.7 * z,
  });

  const cfL = {
    cf_concise: 0.35 + 0.45 * z,
    cf_diagrams: -0.1 + 0.55 * z,
    cf_html: -0.9 + 0.75 * z,
    cf_focus: -0.85 + 0.7 * z,
  };
  let comprehension_formats = Object.keys(cfL).filter((k) => R.bern(cfL[k]));
  if (!comprehension_formats.length) comprehension_formats = ['cf_raw'];

  const quotas = R.soft({
    q_week: -0.7 + 0.95 * z + pBoost * 0.4,
    q_month: 0.1 + 0.45 * z,
    q_never: 0.45 - 0.55 * z,
    q_nsp: -0.7 - 0.65 * z,
  });

  const dormant = R.ord(z + 0.7 * R.norm(), [-0.3, 0.9, 1.7], ['d0', 'd1', 'd2', 'd3']);

  const compute_cost = R.soft({
    cc_flat: 0.75 - 0.35 * z + (isPersonal ? 0.6 : 0),
    cc_alert: 0.15 + 0.35 * z,
    cc_routing: -0.55 + 0.75 * z,
    cc_finops: -1.4 + 0.8 * z,
    cc_nsp: -0.45 - 0.5 * z,
  });

  const network_limits = R.soft({
    nl_rate: 0.35 + 0.55 * z,
    nl_net: isPersonal ? -1.4 : 0.15 + adj(type, { services: 0.75, manuf: 0.6 }),
    nl_host: -0.35 + 0.6 * z,
    nl_none: 0.1 - 0.6 * z,
  });

  const cicd_pressure = R.soft({
    ci_low: 0.45 - 0.4 * z,
    ci_volume: 0.3 + 0.45 * z,
    ci_limits: -0.35 + 0.65 * z,
    ci_rearch: -1.1 + 0.75 * z,
    ci_na: isPersonal ? 0.5 : -0.9 - 0.5 * z,
  });

  const pipeline_time = R.soft({
    pt_u5: 0.15 + 0.3 * z + (isPersonal ? 0.8 : 0),
    pt_15: 0.55 + 0.1 * z,
    pt_45: 0.1 + adj(type, { services: 0.45, manuf: 0.4 }),
    pt_o45: -0.85 + adj(type, { services: 0.5, manuf: 0.6 }),
    pt_na: isPersonal ? 0.25 : -0.9,
  });

  const career_time_split = R.soft({
    ts_code: 0.4 - 0.65 * z,
    ts_review: 0.35 + 0.35 * z,
    ts_spec: -0.15 + 0.55 * z,
    ts_orchestrate: -0.55 + 0.9 * z + pBoost * 0.4,
    ts_other: -0.75 - 0.1 * z,
  });

  const skillCandidates = [
    { id: 'sk_arch', score: 0.5 + 0.35 * z + R.norm() * 0.6 },
    { id: 'sk_context', score: 0.45 + 0.5 * z + R.norm() * 0.6 },
    { id: 'sk_review', score: 0.2 + 0.25 * z + R.norm() * 0.6 },
    { id: 'sk_product', score: 0.1 + 0.4 * z + R.norm() * 0.6 },
    { id: 'sk_orchestrate', score: 0.25 + 0.65 * z + pBoost * 0.4 + R.norm() * 0.6 },
    { id: 'sk_core', score: 0.05 - 0.35 * z + R.norm() * 0.6 },
  ];
  skillCandidates.sort((a, b) => b.score - a.score);
  const career_skills_priority = skillCandidates.slice(0, R.r() < 0.82 ? 2 : 1).map((x) => x.id);

  const blocker = R.pick(
    {
      manuf: { securite: 0.28, qualite: 0.16, connaissance: 0.22, gouvernance: 0.20, cout: 0.05, competences: 0.09 },
      services: { securite: 0.26, qualite: 0.15, connaissance: 0.19, gouvernance: 0.26, cout: 0.06, competences: 0.08 },
      pme: { securite: 0.16, qualite: 0.22, connaissance: 0.18, gouvernance: 0.08, cout: 0.18, competences: 0.18 },
      startup: { securite: 0.10, qualite: 0.32, connaissance: 0.16, gouvernance: 0.06, cout: 0.26, competences: 0.10 },
      autre: { securite: 0.14, qualite: 0.26, connaissance: 0.16, gouvernance: 0.08, cout: 0.18, competences: 0.18 },
    }[type]
  );

  return {
    code_tools,
    memory,
    hidden_decision,
    autonomy,
    role_shift,
    sdlc,
    gen_ai,
    governance,
    review_bottleneck,
    supply_chain_gate,
    context_practice,
    doc_maintenance,
    human_agent_collab,
    spec_practice,
    decision_trace,
    reversibility_routing,
    agent_rec_follow,
    comprehension_formats,
    quotas,
    dormant,
    compute_cost,
    network_limits,
    cicd_pressure,
    pipeline_time,
    career_time_split,
    career_skills_priority,
    blocker,
  };
}

function createPerson(R, i, deepPct, personalSharePct) {
  const type = R.pick(ASSUMPTIONS.typeMix);
  const pShare = Math.max(0.1, Math.min(0.8, personalSharePct / 100));
  const scopeMix = {
    enterprise: Math.max(0.1, 1 - pShare),
    personal: pShare * 0.54,
    both: pShare * 0.46,
  };
  const defaultScope = type === 'autre' && R.r() < 0.55 ? 'personal' : R.pick(scopeMix);
  const zEnt = ASSUMPTIONS.mu[type] + ASSUMPTIONS.sd * R.norm();
  const zPerso = zEnt + Math.max(0, ASSUMPTIONS.personalBoostMean + ASSUMPTIONS.personalBoostSd * R.norm());
  const zEff = defaultScope === 'personal' ? zPerso : defaultScope === 'both' ? (zEnt + zPerso) / 2 : zEnt;

  const entLayer = drawContextualLayer(R, type, zEnt, false);
  const perLayer = drawContextualLayer(R, type, zPerso, true);

  // Global (non-contextual) questions
  const ai_impact_year =
    R.r() < 0.04
      ? 'imp_nsp'
      : R.ord(zEff + 0.7 * R.norm(), [-1.55, -0.75, 0.05, 1.15], [
          'imp_vneg',
          'imp_neg',
          'imp_neutral',
          'imp_pos',
          'imp_vpos',
        ]);

  const career_role_change = R.soft({
    rc_none: 0.3 - 0.7 * zEff,
    rc_tasks: 0.75 + 0.15 * zEff,
    rc_scope: 0.25 + 0.65 * zEff + adj(type, { startup: 0.35 }),
    rc_title: -0.85 + 0.6 * zEff + adj(type, { services: 0.2 }),
    rc_solo: -1.1 + 0.55 * zEff + adj(type, { autre: 1.4 }),
    rc_na: -1.6 - 0.3 * zEff,
  });

  const business = R.ord(
    0.6 * zEnt + adj(type, { services: 0.2, startup: 0.3, manuf: 0.1 }) + 0.8 * R.norm(),
    [-0.8, 0.1, 0.9, 1.7],
    ['b1', 'b2', 'b3', 'b4', 'b5']
  );

  const career_title_evolution = R.soft({
    te_none: 0.55 - 0.55 * zEnt + adj(type, { manuf: 0.3 }),
    te_broad: 0.6 + 0.25 * zEnt + adj(type, { pme: 0.25 }),
    te_tech: -0.15 + 0.55 * zEnt + adj(type, { services: 0.3, startup: 0.35 }),
    te_biz: -0.75 + 0.7 * zEnt + adj(type, { startup: 0.45 }),
    te_na: -1.3 - 0.3 * zEnt,
  });

  const career_decision_scope = R.soft({
    ds_same: 0.45 - 0.55 * zEff,
    ds_rev: 0.45 + 0.45 * zEff,
    ds_prod: 0.05 + 0.7 * zEff + adj(type, { startup: 0.35 }),
    ds_less: -0.85 - 0.2 * zEff,
    ds_na: -1.4,
  });

  const career_junior_hiring = R.soft({
    jh_less: 0.4 + 0.2 * zEnt + adj(type, { startup: 0.25, services: 0.2 }),
    jh_changed: 0.65 + 0.4 * zEnt,
    jh_more: -0.9 + 0.2 * zEnt,
    jh_same: -0.15 - 0.45 * zEnt,
    jh_na: -0.6 - 0.2 * zEnt,
  });

  const career_employer_training = R.soft({
    tr_none: 0.35 - 0.45 * zEnt + adj(type, { pme: 0.25 }),
    tr_tools: 0.65 + 0.1 * zEnt,
    tr_sessions: 0.15 + 0.45 * zEnt + adj(type, { services: 0.3 }),
    tr_structured: -1.1 + 0.75 * zEnt + adj(type, { services: 0.25, startup: 0.2 }),
    tr_na: -1.3,
  });

  const career_outlook =
    R.r() < 0.05
      ? 'co_nsp'
      : R.ord(zEff + 0.85 * R.norm(), [-1.4, -0.55, 0.25, 1.25], [
          'co_vneg',
          'co_neg',
          'co_neutral',
          'co_pos',
          'co_vpos',
        ]);

  const cognitive_load =
    R.r() < 0.04
      ? 'cl_nsp'
      : R.ord(-0.15 + 0.25 * zEff + 0.9 * R.norm(), [-1.25, -0.35, 0.45, 1.35], [
          'cl_m2',
          'cl_m1',
          'cl_0',
          'cl_p1',
          'cl_p2',
        ]);

  const scout_posture = R.soft({
    sc_org: -0.45 + 0.75 * zEnt + adj(type, { startup: 0.35 }),
    sc_tech: 0.55 + 0.35 * zEnt,
    sc_inert: 0.3 - 0.15 * zEnt + adj(type, { services: 0.35, manuf: 0.35 }),
    sc_no: 0.0 - 0.65 * zEnt,
    sc_na: -1.2,
  });

  const depthMode = R.r() < deepPct / 100 ? 'deep' : 'fast';
  const allThemeIds = getThemes().map((t) => t.id);
  let selectedThemes = [];
  if (depthMode === 'deep') {
    if (R.r() < 0.42) {
      selectedThemes = allThemeIds.slice();
    } else {
      const k = 1 + Math.floor(R.r() * 3);
      const pool = allThemeIds.slice();
      for (let j = pool.length - 1; j > 0; j--) {
        const swap = Math.floor(R.r() * (j + 1));
        [pool[j], pool[swap]] = [pool[swap], pool[j]];
      }
      selectedThemes = pool.slice(0, k);
    }
  }

  return {
    i,
    type,
    defaultScope,
    depthMode,
    selectedThemes,
    named: R.r() < ASSUMPTIONS.nameRate[type],
    hasOpenFeedback: R.r() < ASSUMPTIONS.openFeedbackRate,
    globalAns: {
      type,
      ai_impact_year,
      career_role_change,
      business,
      career_title_evolution,
      career_decision_scope,
      career_junior_hiring,
      career_employer_training,
      career_outlook,
      cognitive_load,
      scout_posture,
    },
    entLayer,
    perLayer,
  };
}

function answerForQuestion(q, p, D) {
  if (!q.contextual) {
    return p.globalAns[q.id];
  }
  if (p.defaultScope === 'both') {
    return { enterprise: p.entLayer[q.id], personal: p.perLayer[q.id] };
  }
  const toggled = D.r() < ASSUMPTIONS.perQuestionToggleRate;
  const scope = p.defaultScope === 'personal' ? (toggled ? 'enterprise' : 'personal') : toggled ? 'personal' : 'enterprise';
  return scope === 'personal' ? { personal: p.perLayer[q.id] } : { enterprise: p.entLayer[q.id] };
}

export function generateCohort(
  openers = ASSUMPTIONS.defaultOpeners,
  noOpenPct = ASSUMPTIONS.defaultNoOpenPct,
  deepPct = ASSUMPTIONS.defaultDeepPct,
  personalSharePct = ASSUMPTIONS.defaultPersonalSharePct,
  seed = ASSUMPTIONS.seed
) {
  // Graine optionnelle (défaut 20261127) : le serveur l'utilise pour générer des cohortes synthétiques différentes.
  const R = mk(rng(seed));
  const people = Array.from({ length: openers }, (_, i) => createPerson(R, i, deepPct, personalSharePct));
  const enr = ASSUMPTIONS.enrollment;
  const noOpenRate = Math.max(0.08, Math.min(0.15, noOpenPct / 100));
  const E = mk(rng(seed + 30));
  const enrolledByPerson = people.map(() => E.r() >= noOpenRate);
  const D = mk(rng(seed + 303));
  const coreQs = getCoreQuestions();
  const h = ASSUMPTIONS.dropHazard;

  return people.map((p, pi) => {
    if (!enrolledByPerson[pi]) {
      return {
        enrolled: false,
        returned: false,
        submitted: false,
        complete: false,
        partial: false,
        defaultScope: p.defaultScope,
        depthMode: p.depthMode,
        selectedThemes: p.selectedThemes,
        type: undefined,
        a: {},
        named: false,
        hasOpenFeedback: false,
        manual: false,
      };
    }

    const deepQs =
      p.depthMode === 'deep'
        ? getDeepQuestionsForThemes(p.selectedThemes, p.defaultScope, p.type)
        : [];
    const qs = [...coreQs, ...deepQs];

    const draft = {};
    let stoppedAt = qs.length;
    for (let k = 0; k < qs.length; k++) {
      // Fatigue réduite pour la sous-cohorte volontaire deep après Q8
      const baseHz = h[qs[k].type] || 0.016;
      const fatigueScale = k < coreQs.length ? 1 + h.fatiguePerQuestion * k : 0.45 * (1 + 0.04 * (k - coreQs.length));
      if (D.r() < baseHz * fatigueScale) {
        stoppedAt = k;
        break;
      }
      draft[qs[k].id] = answerForQuestion(qs[k], p, D);
    }

    let returned = false;
    if (stoppedAt < qs.length && D.r() < enr.returnWithin30m) {
      returned = true;
      for (let k = stoppedAt; k < qs.length; k++) {
        const hz2 = (h[qs[k].type] || 0.016) * enr.returnHazardScale;
        if (D.r() < hz2) break;
        draft[qs[k].id] = answerForQuestion(qs[k], p, D);
      }
    }

    const nDraft = Object.keys(draft).length;
    const finishedCore = coreQs.every((q) => draft[q.id] !== undefined);
    let submitted = false;
    let complete = false;
    let partial = false;
    if (nDraft === qs.length) {
      if (D.r() < enr.finishPushRate) {
        submitted = true;
        complete = true;
      }
    } else if (draft.type !== undefined) {
      const pushRate = finishedCore ? enr.partialPushRate : 0.35;
      if (D.r() < pushRate) {
        submitted = true;
        partial = true;
      }
    }

    const a = submitted ? draft : {};
    return {
      enrolled: true,
      returned,
      submitted,
      complete,
      partial,
      defaultScope: p.defaultScope,
      depthMode: p.depthMode,
      selectedThemes: p.selectedThemes,
      type: a.type,
      a,
      named: submitted && p.named,
      hasOpenFeedback: submitted && p.hasOpenFeedback,
      manual: false,
    };
  });
}

const asArr = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const isCtxObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);

function extractScoped(q, rawVal, defaultScope) {
  if (rawVal === undefined || rawVal === null) return { enterprise: [], personal: [], any: [] };
  if (q.contextual) {
    if (isCtxObj(rawVal)) {
      const ent = asArr(rawVal.enterprise);
      const per = asArr(rawVal.personal);
      return { enterprise: ent, personal: per, any: [...new Set([...ent, ...per])] };
    }
    const vals = asArr(rawVal);
    return defaultScope === 'personal'
      ? { enterprise: [], personal: vals, any: vals }
      : { enterprise: vals, personal: [], any: vals };
  }
  const vals = isCtxObj(rawVal) ? [] : asArr(rawVal);
  if (defaultScope === 'personal') return { enterprise: [], personal: vals, any: vals };
  if (defaultScope === 'both') return { enterprise: vals, personal: vals, any: vals };
  return { enterprise: vals, personal: [], any: vals };
}

function maskCell(count, denom) {
  if (count < MIN_CELL || denom < MIN_CELL) return { n: null, pct: null, masked: true };
  return { n: count, pct: Math.round((100 * count) / denom), masked: false };
}

function themeVisual(section, theme) {
  if (theme === 'code_tools' || theme === 'general_ai') return { shape: 'circle', tone: 'category2', family: 'tools' };
  if (
    theme === 'maturity_sdlc' ||
    theme === 'maturity_governance' ||
    theme === 'maturity_business' ||
    theme === 'autonomy'
  ) {
    return { shape: 'square', tone: 'category3', family: 'levels' };
  }
  if (section === 'carriere') return { shape: 'diamond', tone: 'category6', family: 'career' };
  return { shape: 'diamond', tone: 'category5', family: 'practices' };
}

// Agrège les lignes (simulées + saisies manuelles) en statistiques et graphe deux couches.
export function analyseRows(rows) {
  const qs = getScoredQuestions();
  const enrolled = rows.filter((r) => r.enrolled);
  const returned = rows.filter((r) => r.returned);
  const started = rows.filter((r) => r.submitted && r.type);
  const complete = started.filter((r) => r.complete);
  const partial = started.filter((r) => r.partial);
  const manualCount = started.filter((r) => r.manual).length;
  const lowN = started.length < LOW_N_THRESHOLD;

  const byScope = { enterprise: 0, personal: 0, both: 0 };
  const byDepth = { fast: 0, deep: 0 };
  let openRawCount = 0;
  for (const r of started) {
    if (r.defaultScope === 'personal') byScope.personal++;
    else if (r.defaultScope === 'both') byScope.both++;
    else byScope.enterprise++;
    if (r.depthMode === 'deep') byDepth.deep++;
    else byDepth.fast++;
    if (r.hasOpenFeedback) openRawCount++;
  }

  const funnel = {
    openers: rows.length,
    enrolled: enrolled.length,
    noOpenEmail: rows.length - enrolled.length,
    returnedWithin30m: returned.length,
    returnedAndSubmitted: returned.filter((r) => r.submitted).length,
    submitted: started.length,
    complete: complete.length,
    partial: partial.length,
    draftExpired: enrolled.length - started.length,
    manualCount,
    lowN,
    byScope,
    byDepth,
    openFeedbackCount: openRawCount >= MIN_CELL ? openRawCount : null,
  };

  const rawStats = qs.map((q) => {
    const nByType = Object.fromEntries(TYPES.map((t) => [t, 0]));
    const optMap = new Map(
      q.options.map((o) => [
        o.id,
        { n: 0, byType: Object.fromEntries(TYPES.map((t) => [t, 0])), enterprise: 0, personal: 0 },
      ])
    );
    let qn = 0;
    let nEnterprise = 0;
    let nPersonal = 0;

    for (const r of started) {
      const ext = extractScoped(q, r.a[q.id], r.defaultScope || 'enterprise');
      if (ext.any.length === 0) continue;
      qn++;
      if (q.id === 'type') {
        if (r.type && r.type in nByType) nByType[r.type]++;
      } else if (ext.enterprise.length > 0 && r.type && r.type in nByType) {
        nByType[r.type]++;
      }
      if (ext.enterprise.length > 0) nEnterprise++;
      if (ext.personal.length > 0) nPersonal++;

      for (const oid of ext.any) {
        const entry = optMap.get(oid);
        if (!entry) continue;
        entry.n++;
        if (q.id === 'type' && r.type && r.type in entry.byType) entry.byType[r.type]++;
      }
      for (const oid of ext.enterprise) {
        const entry = optMap.get(oid);
        if (!entry) continue;
        entry.enterprise++;
        if (q.id !== 'type' && r.type && r.type in entry.byType) entry.byType[r.type]++;
      }
      for (const oid of ext.personal) {
        const entry = optMap.get(oid);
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
        const c = optMap.get(o.id);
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

  const stats = rawStats.map((rs) => ({
    id: rs.q.id,
    tier: rs.q.tier,
    deepTheme: rs.q.deepTheme,
    section: rs.q.section,
    theme: rs.q.theme,
    type: rs.q.type,
    scaleKind: rs.q.scaleKind,
    neutralOptionId: rs.q.neutralOptionId,
    nonSubstantive: rs.q.nonSubstantive,
    contextual: Boolean(rs.q.contextual),
    label: rs.q.label,
    moment: rs.q.moment,
    n: rs.n,
    nByType: lowN ? null : Object.fromEntries(TYPES.map((t) => [t, rs.nByType[t] < MIN_TYPE_SIZE ? null : rs.nByType[t]])),
    nByScope: { enterprise: rs.nEnterprise, personal: rs.nPersonal },
    options: rs.options.map((o) => {
      const room = maskCell(o.n, rs.n);
      const byType = lowN
        ? null
        : Object.fromEntries(
            TYPES.map((t) => {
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
    }),
  }));

  // Graphe deux couches (Entreprise secteurs + Pratique perso -> réponses)
  const nodes = [];
  const edges = [];

  if (started.length > 0) {
    const entSubs = started.filter((r) => r.defaultScope !== 'personal').length;
    const perSubs = started.filter((r) => r.defaultScope !== 'enterprise').length;
    const hasTwoLayers = entSubs >= MIN_CELL && perSubs >= MIN_CELL;

    if (lowN) {
      if (hasTwoLayers) {
        nodes.push({
          id: 'scope:enterprise',
          label: 'En entreprise',
          kind: 'company_type',
          group: 'company_type',
          tone: 'category1',
          shape: 'hexagon',
          weight: Math.max(1.5, Math.sqrt(entSubs / 18)),
          rawCount: entSubs,
        });
        nodes.push({
          id: 'scope:personal',
          label: 'Pratique perso',
          kind: 'personal_root',
          group: 'personal_root',
          tone: 'category8',
          shape: 'hexagon',
          weight: Math.max(1.5, Math.sqrt(perSubs / 18)),
          rawCount: perSubs,
        });
      } else if (started.length >= MIN_CELL) {
        nodes.push({
          id: 'room:all',
          label: 'Salle entière',
          kind: 'company_type',
          group: 'company_type',
          tone: 'category1',
          shape: 'hexagon',
          weight: Math.max(1.8, Math.sqrt(started.length / 20)),
          rawCount: started.length,
        });
      }
    } else {
      const typeTones = { manuf: 'category1', services: 'category2', pme: 'category3', startup: 'category4', autre: 'category5' };
      const entByType = Object.fromEntries(TYPES.map((t) => [t, 0]));
      for (const r of started) {
        if (r.defaultScope !== 'personal' && r.type && r.type in entByType) entByType[r.type]++;
      }
      for (const o of qs[0].options) {
        const cnt = entByType[o.id] || 0;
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
      if (perSubs >= MIN_CELL) {
        nodes.push({
          id: 'scope:personal',
          label: 'Pratique perso',
          kind: 'personal_root',
          group: 'personal_root',
          tone: 'category8',
          shape: 'hexagon',
          weight: Math.max(1.4, Math.sqrt(perSubs / 16)),
          rawCount: perSubs,
        });
      }
    }

    const answerNodes = [];
    for (let qi = 1; qi < rawStats.length; qi++) {
      const rs = rawStats[qi];
      if (rs.n < MIN_CELL) continue;
      const vis = themeVisual(rs.q.section, rs.q.theme);
      const topOpts = rs.options
        .filter((so) => so.n >= MIN_CELL)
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
            if (so.enterprise >= MIN_CELL && rs.nEnterprise >= MIN_CELL) {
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
            if (so.personal >= MIN_CELL && rs.nPersonal >= MIN_CELL) {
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
          } else if (started.length >= MIN_CELL) {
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
          const entBase = rs.nEnterprise > 0 ? so.enterprise / rs.nEnterprise : share;
          for (const t of TYPES) {
            const c = so.byType[t];
            if (c < MIN_CELL || rs.nByType[t] < MIN_TYPE_SIZE) continue;
            const typeShare = c / rs.nByType[t];
            const lift = typeShare / Math.max(0.001, entBase);
            if (lift < 1.1) continue;
            edges.push({
              source: `type:${t}`,
              target: nodeId,
              relation: `${Math.round(typeShare * 100)} % · ×${lift.toFixed(2)} (${c})`,
              weight: c,
              lift: +lift.toFixed(2),
              width: Math.max(1.4, Math.min(4.8, 1 + (c / Math.max(15, started.length * 0.14)) * 2.5)),
              emphasis: lift >= 1.3,
              kind: 'answers',
              scope: 'enterprise',
            });
          }
          if (so.personal >= MIN_CELL && rs.nPersonal >= MIN_CELL) {
            const perShare = so.personal / rs.nPersonal;
            const lift = perShare / Math.max(0.001, share);
            if (perShare >= 0.15 || lift >= 1.1) {
              edges.push({
                source: 'scope:personal',
                target: nodeId,
                relation: `${Math.round(perShare * 100)} % perso (${so.personal})`,
                weight: so.personal,
                lift: +lift.toFixed(2),
                width: Math.max(1.4, Math.min(4.8, 1 + (so.personal / Math.max(15, started.length * 0.14)) * 2.5)),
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
      const connected = new Set();
      for (const e of edges) {
        connected.add(e.source);
        connected.add(e.target);
      }
      const kept = nodes.filter(
        (n) => n.kind === 'company_type' || n.kind === 'personal_root' || connected.has(n.id)
      );
      return { id: QUESTIONNAIRE_ID, funnel, stats, graph: { nodes: kept, edges } };
    }
  }

  return { id: QUESTIONNAIRE_ID, funnel, stats, graph: { nodes, edges } };
}

function pctOf(analysis, qid, optionIds, { typeId = null, scope = null } = {}) {
  const st = analysis.stats.find((s) => s.id === qid);
  if (!st || !st.n) return null;
  const ids = Array.isArray(optionIds) ? optionIds : [optionIds];

  if (scope) {
    const denom = st.nByScope?.[scope] ?? 0;
    if (denom < MIN_CELL) return null;
    let sum = 0;
    for (const oid of ids) {
      const o = st.options.find((x) => x.id === oid);
      const cell = o?.byScope?.[scope];
      if (!cell || cell.masked || typeof cell.n !== 'number') return null;
      sum += cell.n;
    }
    if (sum < MIN_CELL) return null;
    return Math.min(100, Math.round((100 * sum) / denom));
  }

  if (typeId) {
    const denom = st.nByType ? st.nByType[typeId] : null;
    if (analysis.funnel.lowN || typeof denom !== 'number' || denom < MIN_TYPE_SIZE) return null;
    let sum = 0;
    for (const oid of ids) {
      const o = st.options.find((x) => x.id === oid);
      const cell = o?.byType?.[typeId];
      if (!cell || cell.masked || typeof cell.n !== 'number') return null;
      sum += cell.n;
    }
    if (sum < MIN_CELL) return null;
    return Math.min(100, Math.round((100 * sum) / denom));
  }

  let sum = 0;
  for (const oid of ids) {
    const o = st.options.find((x) => x.id === oid);
    if (!o || o.masked || typeof o.n !== 'number') return null;
    sum += o.n;
  }
  if (sum < MIN_CELL) return null;
  return Math.min(100, Math.round((100 * sum) / st.n));
}

const fmtPct = (v, lang) => (v === null ? (lang === 'fr' ? '< 5 rép.' : '< 5 resp.') : lang === 'fr' ? `${v} %` : `${v}%`);

// Produit une analyse simulée réaliste v2 (tous les chiffres réinjectés depuis les agrégats courants).
export function buildAgentDossier(analysis, lang = 'fr', generatedAt = new Date().toISOString()) {
  const fr = lang === 'fr';
  const lowN = analysis.funnel.lowN;
  const notice = fr
    ? 'Analyse générée par IA à partir des agrégats (simulation locale, sans appel réseau)'
    : 'AI-generated analysis from aggregates (local simulation, no network call)';

  const impactPos = pctOf(analysis, 'ai_impact_year', ['imp_pos', 'imp_vpos']);
  const impactNeg = pctOf(analysis, 'ai_impact_year', ['imp_neg', 'imp_vneg']);
  const ide = pctOf(analysis, 'code_tools', 'ide');
  const claudeEnt = pctOf(analysis, 'code_tools', 'claude', { scope: 'enterprise' });
  const claudePer = pctOf(analysis, 'code_tools', 'claude', { scope: 'personal' });
  const memNone = pctOf(analysis, 'memory', 'none');
  const hidden = pctOf(analysis, 'hidden_decision', ['hd_often', 'hd_sometimes']);
  const hiddenSt = pctOf(analysis, 'hidden_decision', ['hd_often', 'hd_sometimes'], { typeId: 'startup' });
  const deleg = pctOf(analysis, 'autonomy', ['c2', 'c3']);
  const roleChanged = pctOf(analysis, 'career_role_change', ['rc_scope', 'rc_title', 'rc_solo']);
  const roleShiftUp = pctOf(analysis, 'role_shift', ['rs_spec', 'rs_decide']);
  const trainingGap = pctOf(analysis, 'career_employer_training', ['tr_none', 'tr_tools']);

  const findings = [
    ...(impactPos !== null
      ? [
          {
            sector: 'room',
            text: fr
              ? `Salle entière : ${fmtPct(impactPos, 'fr')} jugent l’effet de l’IA générative positif sur l’année${impactNeg !== null ? ` (contre ${fmtPct(impactNeg, 'fr')} négatif)` : ''}.`
              : `Whole room: ${fmtPct(impactPos, 'en')} rate generative AI as having a positive effect this year${impactNeg !== null ? ` (versus ${fmtPct(impactNeg, 'en')} negative)` : ''}.`,
          },
        ]
      : []),
    ...(ide !== null
      ? [
          {
            sector: 'room',
            text: fr
              ? `Salle entière : ${fmtPct(ide, 'fr')} utilisent un agent d’IDE ; ${fmtPct(deleg, 'fr')} délèguent par lot autonome ou en parallèle.`
              : `Whole room: ${fmtPct(ide, 'en')} use an IDE agent; ${fmtPct(deleg, 'en')} delegate autonomous batches or parallel agents.`,
          },
        ]
      : []),
    ...(!lowN && hiddenSt !== null
      ? [
          {
            sector: 'startup',
            text: fr
              ? `Secteur startup : ${fmtPct(hiddenSt, 'fr')} ont déjà jeté le travail d’un agent à cause d’une décision cachée (${fmtPct(hidden, 'fr')} dans la salle).`
              : `Startup sector: ${fmtPct(hiddenSt, 'en')} have thrown away agent output due to a hidden decision (${fmtPct(hidden, 'en')} in the room).`,
          },
        ]
      : hidden !== null
        ? [
            {
              sector: 'room',
              text: fr
                ? `Salle entière : ${fmtPct(hidden, 'fr')} ont déjà jeté le travail d’un agent à cause d’une décision cachée.`
                : `Whole room: ${fmtPct(hidden, 'en')} have already thrown away agent work due to a hidden decision.`,
            },
          ]
        : []),
    ...(roleChanged !== null
      ? [
          {
            sector: 'room',
            text: fr
              ? `Salle entière : ${fmtPct(roleChanged, 'fr')} constatent un périmètre élargi, un nouveau rôle ou un passage solo cette année.`
              : `Whole room: ${fmtPct(roleChanged, 'en')} report an expanded scope, a new role, or solo work this year.`,
          },
        ]
      : []),
    ...(roleShiftUp !== null
      ? [
          {
            sector: 'room',
            text: fr
              ? `Salle entière : ${fmtPct(roleShiftUp, 'fr')} voient grandir surtout les specs, la connaissance et la décision.`
              : `Whole room: ${fmtPct(roleShiftUp, 'en')} see specs, knowledge, and decision-making growing most.`,
          },
        ]
      : []),
  ].slice(0, 5);

  const tensions = [
    ...(claudePer !== null && claudeEnt !== null
      ? [
          {
            text: fr
              ? `Écart éclaireur Perso ↔ Entreprise : Claude Code atteint ${fmtPct(claudePer, 'fr')} en pratique perso contre ${fmtPct(claudeEnt, 'fr')} en entreprise.`
              : `Scout gap Personal ↔ Company: Claude Code reaches ${fmtPct(claudePer, 'en')} in personal practice versus ${fmtPct(claudeEnt, 'en')} at work.`,
          },
        ]
      : []),
    ...(memNone !== null && deleg !== null
      ? [
          {
            text: fr
              ? `Tension mémoire-autonomie : ${fmtPct(memNone, 'fr')} repartent sans mémoire alors que ${fmtPct(deleg, 'fr')} délèguent déjà des lots autonomes.`
              : `Memory-autonomy tension: ${fmtPct(memNone, 'en')} start without memory while ${fmtPct(deleg, 'en')} already delegate autonomous batches.`,
          },
        ]
      : []),
    ...(roleChanged !== null && trainingGap !== null
      ? [
          {
            text: fr
              ? `Rôle en mutation sans formation : ${fmtPct(roleChanged, 'fr')} voient leur rôle évoluer mais ${fmtPct(trainingGap, 'fr')} n’ont aucune formation structurée.`
              : `Role shift without training: ${fmtPct(roleChanged, 'en')} see their role evolving while ${fmtPct(trainingGap, 'en')} lack structured training.`,
          },
        ]
      : []),
  ].slice(0, 2);

  if (tensions.length === 0) {
    tensions.push({
      text: fr
        ? 'L’adoption des outils avance plus vite que la structuration du contexte et l’accompagnement des rôles.'
        : 'Tool adoption moves faster than structured context and role enablement.',
    });
  }

  return {
    source: 'simulation',
    model: 'gemini-4-hydrogen-high',
    provider: 'local-simulation',
    generatedAt,
    notice,
    title: fr
      ? 'Bilan de la salle : outils adoptés, avance perso et rôles en mouvement'
      : 'Room summary: adopted tools, personal lead, and shifting roles',
    findings: findings.length
      ? findings
      : [
          {
            sector: 'room',
            text: fr
              ? 'Les résultats détaillés s’affichent dès que les cellules dépassent 5 réponses.'
              : 'Detailed results appear once cells reach 5 responses.',
          },
        ],
    tensions,
    lifecycleTakeaway: fr
      ? 'Versionnez le contexte, tracez les décisions irréversibles et transformez l’avance perso en pratiques d’équipe.'
      : 'Commit context, trace irreversible decisions, and turn personal lead into team practices.',
  };
}
