// Moteur de simulation déterministe fidèle à sim.mjs (graine 20261127).
// Produit des répondants synthétiques paramétrables (20 à 1 000, part qui n'ouvre pas le lien 8–15 %)
// et agrège en direct avec les réponses manuelles du téléphone.

import questionnaires from '../data/questionnaires.json';

export const Q = questionnaires;

export const TYPES = ['manuf', 'services', 'pme', 'startup', 'autre'];
export const LOW_N_THRESHOLD = 120;
export const MIN_CELL = 5;
export const MIN_TYPE_SIZE = 10;

export const ASSUMPTIONS = {
  seed: 20261127,
  defaultOpeners: 350,
  defaultNoOpenPct: 10,
  minCell: MIN_CELL,
  typeMix: { manuf: 0.14, services: 0.30, pme: 0.24, startup: 0.20, autre: 0.12 },
  mu: { manuf: -0.6, services: -0.25, pme: 0.1, startup: 0.8, autre: 0 },
  sd: 0.9,
  enrollment: {
    windowMinutes: 30,
    returnWithin30m: 0.45,
    returnHazardScale: 0.5,
    finishPushRate: 0.97,
    partialPushRate: 0.42,
    partialSkipRate: 0.12,
  },
  dropHazard: { single: 0.020, scale: 0.024, multi: 0.042, fatiguePerQuestion: 0.24 },
  nameRate: { manuf: 0.12, services: 0.10, pme: 0.28, startup: 0.38, autre: 0.08 },
};

export function getFormat(formatId) {
  return Q.formats.find((f) => f.id === formatId) || Q.formats[2];
}

export function getScoredQuestions(formatId) {
  return getFormat(formatId).questions.filter((q) => q.type !== 'text');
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

function createPerson(R, i) {
  const type = R.pick(ASSUMPTIONS.typeMix);
  const z = ASSUMPTIONS.mu[type] + ASSUMPTIONS.sd * R.norm();

  const codeL = {
    claude: -0.3 + 0.9 * z,
    codex: -0.8 + 0.8 * z,
    muse: -2.6 + 0.5 * z,
    agy: -2.0 + 0.6 * z,
    opencode: -2.2 + 0.9 * z + adj(type, { startup: 0.4 }),
    kimi: -3.0 + 0.7 * z,
    glm: -3.3 + 0.7 * z,
    vibe: -2.6 + 0.4 * z,
    ide: 0.25 + 0.2 * z + adj(type, { services: 0.5, manuf: 0.4 }),
  };
  let code = Object.keys(codeL).filter((k) => R.bern(codeL[k]));
  if (!code.length) code = ['aucun'];

  const genL = {
    chatgpt: 0.6 + 0.2 * z,
    copilot: -0.2 - 0.2 * z + adj(type, { services: 0.9, manuf: 1.0, startup: -0.8 }),
    gemini: -0.5 + 0.15 * z + adj(type, { pme: 0.3 }),
    claude: -0.4 + 0.7 * z + adj(type, { startup: 0.4 }),
    lechat: -2.0 + 0.1 * z,
  };
  let gen = Object.keys(genL).filter((k) => R.bern(genL[k]));
  if (!gen.length) gen = ['aucune'];

  const review_bottleneck =
    code[0] === 'aucun' && R.r() < 0.7
      ? 'r_na'
      : R.soft({
          r_manual: 0.55 - 0.45 * z + adj(type, { manuf: 0.35, services: 0.2 }),
          r_queue: 0.35 + 0.2 * z + adj(type, { services: 0.35, pme: 0.2 }),
          r_tests: -0.15 + 0.65 * z + adj(type, { startup: 0.25 }),
          r_ai: -0.95 + 0.85 * z + adj(type, { startup: 0.35 }),
          r_na: -1.1 - 0.9 * z,
        });

  const frame = R.pick(
    {
      manuf: { fourni: 0.45, tolere: 0.15, nondecl: 0.22, interdit: 0.18 },
      services: { fourni: 0.55, tolere: 0.15, nondecl: 0.18, interdit: 0.12 },
      pme: { fourni: 0.45, tolere: 0.35, nondecl: 0.15, interdit: 0.05 },
      startup: { fourni: 0.60, tolere: 0.33, nondecl: 0.05, interdit: 0.02 },
      autre: { fourni: 0.25, tolere: 0.55, nondecl: 0.10, interdit: 0.10 },
    }[type]
  );

  const memory = R.soft({
    none: 0.55 - 0.8 * z,
    files: 0.55 + 0.55 * z + adj(type, { startup: 0.2 }),
    vector: -0.55 + 0.5 * z + adj(type, { services: 0.35 }),
    graph: -1.75 + 0.75 * z + adj(type, { services: 0.15, startup: 0.15 }),
    nsp: -1.05 - 0.5 * z,
  });
  const context_practice =
    code[0] === 'aucun' && memory === 'nsp'
      ? 'ctx_none'
      : { none: 'ctx_prompt', files: 'ctx_rules', vector: 'ctx_docs', graph: 'ctx_graph', nsp: 'ctx_none' }[memory];

  const spec_practice = R.soft({
    sp_chat: 0.6 - 0.35 * z,
    sp_plan: 0.25 + 0.55 * z + adj(type, { startup: 0.2 }),
    sp_spec: -0.65 + 0.75 * z + adj(type, { services: 0.35, startup: 0.15 }),
    sp_none: -0.35 - 0.95 * z + adj(type, { manuf: 0.25 }),
  });

  const quotas = R.soft({
    q_week: -0.75 + 0.95 * z + adj(type, { startup: 0.35 }),
    q_month: 0.05 + 0.45 * z,
    q_never: 0.45 - 0.55 * z,
    q_nsp: -0.65 - 0.65 * z + adj(type, { manuf: 0.3, services: 0.25 }),
  });

  const autonomy = R.ord(z + 0.6 * R.norm(), [-0.4, 0.5, 1.2, 1.8], ['a0', 'a1', 'a2', 'a3', 'a4']);
  const cAut = { a0: 'c0', a1: 'c1', a2: 'c2', a3: 'c3', a4: 'c3' }[autonomy];

  const sdlc = R.ord(z + 0.6 * R.norm(), [-1.0, -0.1, 0.8, 1.7], ['m1', 'm2', 'm3', 'm4', 'm5']);
  const governance = R.ord(
    0.55 * z + adj(type, { services: 0.45, manuf: 0.3, startup: -0.15, pme: -0.2 }) + 0.75 * R.norm(),
    [-0.6, 0.25, 1.05, 1.85],
    ['g1', 'g2', 'g3', 'g4', 'g5']
  );
  const business = R.ord(
    0.6 * z + adj(type, { services: 0.2, startup: 0.3, manuf: 0.1 }) + 0.8 * R.norm(),
    [-0.8, 0.1, 0.9, 1.7],
    ['b1', 'b2', 'b3', 'b4', 'b5']
  );

  const org_intent = R.soft({
    i_growth: 0.75 + 0.35 * z + adj(type, { startup: 0.45, pme: 0.25 }),
    i_quality: 0.2 + 0.15 * z + adj(type, { manuf: 0.45, services: 0.25 }),
    i_cost: -0.55 - 0.1 * z + adj(type, { services: 0.45, manuf: 0.2 }),
    i_explore: 0.1 - 0.55 * z + adj(type, { pme: 0.15, autre: 0.3 }),
    i_nsp: -1.1 - 0.3 * z,
  });

  const decision_trace = R.soft({
    dt_flow: 0.55 - 0.45 * z,
    dt_pr: 0.35 + 0.1 * z + adj(type, { pme: 0.15 }),
    dt_spec: -0.25 + 0.55 * z + adj(type, { services: 0.35, manuf: 0.2 }),
    dt_dossier: -1.35 + 0.8 * z + adj(type, { startup: 0.2, services: 0.15 }),
  });

  const dormant = R.ord(z + 0.7 * R.norm(), [-0.3, 0.9, 1.7], ['d0', 'd1', 'd2', 'd3']);

  const blocker = R.pick(
    {
      manuf: { securite: 0.28, qualite: 0.16, connaissance: 0.22, gouvernance: 0.20, cout: 0.05, competences: 0.09 },
      services: { securite: 0.26, qualite: 0.15, connaissance: 0.19, gouvernance: 0.26, cout: 0.06, competences: 0.08 },
      pme: { securite: 0.16, qualite: 0.22, connaissance: 0.18, gouvernance: 0.08, cout: 0.18, competences: 0.18 },
      startup: { securite: 0.10, qualite: 0.32, connaissance: 0.16, gouvernance: 0.06, cout: 0.26, competences: 0.10 },
      autre: { securite: 0.14, qualite: 0.26, connaissance: 0.16, gouvernance: 0.08, cout: 0.18, competences: 0.18 },
    }[type]
  );

  const hidden_decision =
    cAut === 'c0' && R.r() < 0.65
      ? 'hd_na'
      : R.soft({
          hd_often: -0.65 + 0.75 * z + adj(type, { startup: 0.25 }),
          hd_sometimes: 0.45 + 0.4 * z,
          hd_rarely: 0.25 - 0.35 * z,
          hd_na: -0.55 - 0.9 * z,
        });

  const role_shift = R.soft({
    rs_code: 0.35 + 0.1 * z + adj(type, { pme: 0.2 }),
    rs_review: 0.45 + 0.25 * z + adj(type, { services: 0.2 }),
    rs_spec: -0.15 + 0.65 * z + adj(type, { services: 0.15, startup: 0.2 }),
    rs_decide: -0.45 + 0.8 * z + adj(type, { startup: 0.25, manuf: 0.1 }),
    rs_same: 0.15 - 0.85 * z + adj(type, { manuf: 0.25 }),
  });

  return {
    i,
    type,
    z,
    named: R.r() < ASSUMPTIONS.nameRate[type],
    ans: {
      A: { type, code_tools: code, gen_ai: gen, review_bottleneck, frame, context_practice, spec_practice, quotas, autonomy },
      B: { type, sdlc, governance, business, memory, org_intent, decision_trace, dormant, blocker },
      C: { type, code_tools: code, sdlc, memory, hidden_decision, autonomy: cAut, quotas, role_shift },
    },
  };
}

// Génère la cohorte déterministe des répondants pour un format, un effectif et un taux de non-ouverture e-mail.
export function generateCohort(formatId, openers = ASSUMPTIONS.defaultOpeners, noOpenPct = ASSUMPTIONS.defaultNoOpenPct) {
  const f = getFormat(formatId);
  const fi = Q.formats.findIndex((x) => x.id === f.id);
  const R = mk(rng(ASSUMPTIONS.seed));
  const people = Array.from({ length: openers }, (_, i) => createPerson(R, i));
  const enr = ASSUMPTIONS.enrollment;
  const noOpenRate = Math.max(0.08, Math.min(0.15, noOpenPct / 100));
  const E = mk(rng(ASSUMPTIONS.seed + 30));
  const enrolledByPerson = people.map(() => E.r() >= noOpenRate);
  const D = mk(rng(ASSUMPTIONS.seed + 101 * (fi + 1)));
  const qs = f.questions.filter((q) => q.type !== 'text');
  const h = ASSUMPTIONS.dropHazard;

  return people.map((p, pi) => {
    if (!enrolledByPerson[pi]) {
      return {
        enrolled: false,
        returned: false,
        submitted: false,
        complete: false,
        partial: false,
        type: undefined,
        a: {},
        named: false,
        manual: false,
      };
    }
    const draft = {};
    let stoppedAt = qs.length;
    for (let k = 0; k < qs.length; k++) {
      const hz = h[qs[k].type] * (1 + h.fatiguePerQuestion * k);
      if (D.r() < hz) {
        stoppedAt = k;
        break;
      }
      draft[qs[k].id] = p.ans[f.id][qs[k].id];
    }
    let returned = false;
    if (stoppedAt < qs.length && D.r() < enr.returnWithin30m) {
      returned = true;
      for (let k = stoppedAt; k < qs.length; k++) {
        const hz2 = h[qs[k].type] * enr.returnHazardScale * (1 + h.fatiguePerQuestion * (k - stoppedAt));
        if (D.r() < hz2) break;
        draft[qs[k].id] = p.ans[f.id][qs[k].id];
      }
    }
    const nDraft = Object.keys(draft).length;
    let submitted = false;
    let complete = false;
    let partial = false;
    if (nDraft === qs.length) {
      if (D.r() < enr.finishPushRate) {
        submitted = true;
        complete = true;
      }
    } else if (draft.type !== undefined) {
      if (D.r() < enr.partialPushRate) {
        submitted = true;
        partial = true;
        for (const q of qs.slice(1)) {
          if (draft[q.id] !== undefined && Object.keys(draft).length > 2 && D.r() < enr.partialSkipRate) {
            delete draft[q.id];
          }
        }
      }
    }
    const a = submitted ? draft : {};
    return {
      enrolled: true,
      returned,
      submitted,
      complete,
      partial,
      type: a.type,
      a,
      named: submitted && p.named,
      manual: false,
    };
  });
}

const asArr = (v) => (Array.isArray(v) ? v : v === undefined ? [] : [v]);

// Agrège les lignes (simulées + saisies manuelles) en statistiques et graphe engram.
export function analyseRows(formatId, rows) {
  const f = getFormat(formatId);
  const qs = f.questions.filter((q) => q.type !== 'text');
  const enrolled = rows.filter((r) => r.enrolled);
  const returned = rows.filter((r) => r.returned);
  const started = rows.filter((r) => r.submitted && r.type);
  const complete = started.filter((r) => r.complete);
  const partial = started.filter((r) => r.partial);
  const manualCount = started.filter((r) => r.manual).length;
  const lowN = started.length < LOW_N_THRESHOLD;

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
  };

  const stats = qs.map((q) => {
    const ans = started.filter((r) => r.a[q.id] !== undefined);
    const nByType = Object.fromEntries(TYPES.map((t) => [t, ans.filter((r) => r.type === t).length]));
    const options = q.options.map((o) => {
      const sel = ans.filter((r) => asArr(r.a[q.id]).includes(o.id));
      return {
        id: o.id,
        short: o.short,
        fr: o.fr,
        en: o.en,
        n: sel.length,
        byType: Object.fromEntries(TYPES.map((t) => [t, sel.filter((r) => r.type === t).length])),
      };
    });
    return { id: q.id, theme: q.theme, type: q.type, label: q.label, moment: q.moment, n: ans.length, nByType, options };
  });

  // Graphe engram (types d'organisation -> réponses pondérées + co-réponses)
  const nodes = [];
  const edges = [];

  if (started.length > 0) {
    if (lowN) {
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
    } else {
      const typeTones = {
        manuf: 'category1',
        services: 'category2',
        pme: 'category3',
        startup: 'category4',
        autre: 'category5',
      };
      for (let idx = 0; idx < qs[0].options.length; idx++) {
        const o = qs[0].options[idx];
        const so = stats[0].options.find((x) => x.id === o.id);
        if (!so || so.n < MIN_CELL) continue;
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

    const themeVisual = (theme) => {
      if (theme === 'code_tools' || theme === 'general_ai') return { shape: 'circle', tone: 'category2', family: 'tools' };
      if (theme === 'maturity_sdlc' || theme === 'maturity_governance' || theme === 'maturity_business' || theme === 'autonomy') {
        return { shape: 'square', tone: 'category6', family: 'levels' };
      }
      return { shape: 'diamond', tone: 'category7', family: 'practices' };
    };

    // Sélection des nœuds réponses ayant au moins MIN_CELL réponses (limité aux plus représentatifs pour la lisibilité)
    const answerNodes = [];
    for (const q of qs.slice(1)) {
      const st = stats.find((s) => s.id === q.id);
      if (!st || st.n === 0) continue;
      const vis = themeVisual(q.theme);
      // Garde les 3 réponses principales de chaque question (≥ 5 réponses) pour un graphe clair et lisible
      const topOpts = st.options
        .filter((so) => so.n >= MIN_CELL)
        .sort((a, b) => b.n - a.n)
        .slice(0, 3);
      for (const so of topOpts) {
        const nodeId = `${q.id}:${so.id}`;
        const share = so.n / Math.max(1, st.n);
        answerNodes.push({
          id: nodeId,
          label: so.short,
          kind: q.theme,
          group: vis.family,
          tone: vis.tone,
          shape: vis.shape,
          weight: Math.max(0.7, Math.sqrt(share * 4.5)),
          rawCount: so.n,
          pct: Math.round(share * 100),
        });
        if (lowN) {
          edges.push({
            source: 'room:all',
            target: nodeId,
            relation: `${so.n} (${Math.round(share * 100)} %)`,
            weight: so.n,
            width: Math.max(1.2, Math.min(4.5, 1 + share * 4)),
            kind: 'answers',
          });
        } else {
          for (const t of TYPES) {
            const c = so.byType[t];
            if (c < MIN_CELL || st.nByType[t] < MIN_TYPE_SIZE) continue;
            const typeShare = c / st.nByType[t];
            const lift = typeShare / Math.max(0.001, share);
            if (lift < 1.15) continue;
            edges.push({
              source: `type:${t}`,
              target: nodeId,
              relation: `${Math.round(typeShare * 100)} % · ×${lift.toFixed(2)} (${c})`,
              weight: c,
              lift: +lift.toFixed(2),
              width: Math.max(1.2, Math.min(4.5, 1 + (c / Math.max(15, started.length * 0.14)) * 2.5)),
              emphasis: lift >= 1.35,
              kind: 'answers',
            });
          }
        }
      }
    }

    const answerIdSet = new Set(answerNodes.map((n) => n.id));
    nodes.push(...answerNodes);

    // Co-réponses entre réponses (uniquement si effectif suffisant et hors mode lowN)
    if (!lowN && started.length >= 40) {
      const sets = started.map((r) =>
        qs.slice(1).flatMap((q) => (r.a[q.id] === undefined ? [] : asArr(r.a[q.id]).map((v) => `${q.id}:${v}`)))
      );
      const cnt = new Map();
      const pc = new Map();
      for (const s of sets) {
        const filtered = s.filter((k) => answerIdSet.has(k));
        for (const a of filtered) cnt.set(a, (cnt.get(a) || 0) + 1);
        for (let i = 0; i < filtered.length; i++) {
          for (let j = i + 1; j < filtered.length; j++) {
            const a = filtered[i];
            const b = filtered[j];
            if (a.split(':')[0] === b.split(':')[0]) continue;
            const k = a < b ? `${a}|${b}` : `${b}|${a}`;
            pc.set(k, (pc.get(k) || 0) + 1);
          }
        }
      }
      const coThreshold = Math.max(MIN_CELL, Math.round(started.length * 0.05));
      const co = [];
      for (const [k, c] of pc) {
        if (c < coThreshold) continue;
        const [a, b] = k.split('|');
        const lift = (c / started.length) / (((cnt.get(a) || 1) / started.length) * ((cnt.get(b) || 1) / started.length));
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
      co.sort((x, y) => y.lift * Math.log(y.weight) - x.lift * Math.log(x.weight));
      edges.push(...co.slice(0, 10));
    }

    // Ne garde que les nœuds réponses qui ont au moins un lien (évite les nœuds isolés)
    if (edges.length > 0) {
      const connected = new Set();
      for (const e of edges) {
        connected.add(e.source);
        connected.add(e.target);
      }
      const kept = nodes.filter((n) => n.kind === 'company_type' || connected.has(n.id));
      return { id: f.id, funnel, stats, graph: { nodes: kept, edges } };
    }
  }

  return { id: f.id, funnel, stats, graph: { nodes, edges } };
}

// Helper de réinjection sécurisée des pourcentages depuis les agrégats courants (jamais un chiffre inventé).
// Compatible avec les agrégats simulés (nombres bruts) et live API (cellules { n, pct, masked } ou null).
function pctOf(analysis, qid, optionIds, typeId = null) {
  const st = analysis.stats.find((s) => s.id === qid);
  if (!st || !st.n) return null;
  const ids = Array.isArray(optionIds) ? optionIds : [optionIds];
  if (typeId) {
    const denom = st.nByType ? st.nByType[typeId] : null;
    if (analysis.funnel.lowN || typeof denom !== 'number' || denom < MIN_TYPE_SIZE) return null;
    let sum = 0;
    for (const oid of ids) {
      const o = st.options.find((x) => x.id === oid);
      if (!o || !o.byType) return null;
      const cell = o.byType[typeId];
      const val = typeof cell === 'number' ? cell : cell && !cell.masked ? cell.n : null;
      if (typeof val !== 'number') return null;
      sum += val;
    }
    if (sum < MIN_CELL) return null;
    return Math.round((100 * sum) / denom);
  }
  let sum = 0;
  for (const oid of ids) {
    const o = st.options.find((x) => x.id === oid);
    if (!o || o.masked || typeof o.n !== 'number') return null;
    sum += o.n;
  }
  if (sum < MIN_CELL) return null;
  return Math.round((100 * sum) / st.n);
}

const fmtPct = (v, lang) => (v === null ? (lang === 'fr' ? '< 5 rép.' : '< 5 resp.') : lang === 'fr' ? `${v} %` : `${v}%`);

// Produit une analyse simulée réaliste au même gabarit que le module LLM (titre, 3 à 5 constats
// avec chiffre réinjecté et secteur, 1 à 2 tensions, 1 phrase cycle de développement, mention IA).
// Aucun appel réseau ; tous les chiffres sont réinjectés depuis les agrégats courants.
export function buildAgentDossier(formatId, analysis, lang = 'fr', generatedAt = new Date().toISOString()) {
  const fr = lang === 'fr';
  const lowN = analysis.funnel.lowN;
  const notice = fr
    ? 'Analyse générée par IA à partir des agrégats (simulation locale, sans appel réseau)'
    : 'AI-generated analysis from aggregates (local simulation, no network call)';
  const baseMeta = {
    source: 'simulation',
    model: 'gemini-4-hydrogen-high',
    provider: 'local-simulation',
    generatedAt,
    notice,
  };

  if (formatId === 'A') {
    const ide = pctOf(analysis, 'code_tools', 'ide');
    const claude = pctOf(analysis, 'code_tools', 'claude');
    const claudeSt = pctOf(analysis, 'code_tools', 'claude', 'startup');
    const claudeMn = pctOf(analysis, 'code_tools', 'claude', 'manuf');
    const revPressure = pctOf(analysis, 'review_bottleneck', ['r_manual', 'r_queue']);
    const shadow = pctOf(analysis, 'frame', 'nondecl');
    const shadowSrv = pctOf(analysis, 'frame', 'nondecl', 'services');
    const promptOnly = pctOf(analysis, 'context_practice', 'ctx_prompt');
    const specs = pctOf(analysis, 'spec_practice', 'sp_spec');
    const quotas = pctOf(analysis, 'quotas', ['q_week', 'q_month']);
    const qWeekSt = pctOf(analysis, 'quotas', 'q_week', 'startup');

    const findings = [
      {
        sector: 'room',
        text: fr
          ? `Salle entière : ${fmtPct(ide, 'fr')} utilisent un agent d’IDE et ${fmtPct(claude, 'fr')} utilisent Claude Code.`
          : `Whole room: ${fmtPct(ide, 'en')} use an IDE agent and ${fmtPct(claude, 'en')} use Claude Code.`,
      },
      ...(!lowN && claudeSt !== null && claudeMn !== null
        ? [
            {
              sector: 'startup',
              text: fr
                ? `Secteur startup : ${fmtPct(claudeSt, 'fr')} utilisent Claude Code, contre ${fmtPct(claudeMn, 'fr')} en manufacturier.`
                : `Startup sector: ${fmtPct(claudeSt, 'en')} use Claude Code, versus ${fmtPct(claudeMn, 'en')} in manufacturing.`,
            },
          ]
        : []),
      {
        sector: 'room',
        text: fr
          ? `Salle entière : ${fmtPct(revPressure, 'fr')} relisent ligne à ligne ou voient la file de revue grandir.`
          : `Whole room: ${fmtPct(revPressure, 'en')} review line by line or see review queues grow.`,
      },
      ...(!lowN && shadowSrv !== null
        ? [
            {
              sector: 'services',
              text: fr
                ? `Secteur services : ${fmtPct(shadowSrv, 'fr')} utilisent un compte personnel non déclaré.`
                : `Services sector: ${fmtPct(shadowSrv, 'en')} use an undeclared personal account.`,
            },
          ]
        : []),
      {
        sector: !lowN && qWeekSt !== null ? 'startup' : 'room',
        text: fr
          ? !lowN && qWeekSt !== null
            ? `Secteur startup : ${fmtPct(qWeekSt, 'fr')} ont atteint un quota cette semaine (${fmtPct(quotas, 'fr')} ce mois-ci dans la salle).`
            : `Salle entière : ${fmtPct(quotas, 'fr')} ont atteint une limite de quota ce mois-ci.`
          : !lowN && qWeekSt !== null
            ? `Startup sector: ${fmtPct(qWeekSt, 'en')} hit a token quota this week (${fmtPct(quotas, 'en')} this month in the room).`
            : `Whole room: ${fmtPct(quotas, 'en')} hit a token quota limit this month.`,
      },
    ].slice(0, 5);

    return {
      ...baseMeta,
      title: fr
        ? 'Outils adoptés, revue sous pression et quotas actifs'
        : 'Adopted tools, review pressure, and active quotas',
      findings,
      tensions: fr
        ? [
            {
              text: `Écart de cadrage : ${fmtPct(promptOnly, 'fr')} ne donnent que le chat, contre ${fmtPct(specs, 'fr')} avec une spec en lots.`,
            },
            {
              text: `Usage hors cadre : ${fmtPct(shadow, 'fr')} de la salle travaillent avec un compte personnel non déclaré.`,
            },
          ]
        : [
            {
              text: `Framing gap: ${fmtPct(promptOnly, 'en')} give chat prompts only, versus ${fmtPct(specs, 'en')} using batched specs.`,
            },
            {
              text: `Ungoverned usage: ${fmtPct(shadow, 'en')} of the room rely on an undeclared personal account.`,
            },
          ],
      lifecycleTakeaway: fr
        ? 'Ajoutez des tests automatisés et un plan validé avant le code pour absorber la revue.'
        : 'Add automated tests and an approved plan before coding to absorb review load.',
    };
  }

  if (formatId === 'B') {
    const sdlcHigh = pctOf(analysis, 'sdlc', ['m4', 'm5']);
    const sdlcSt = pctOf(analysis, 'sdlc', ['m4', 'm5'], 'startup');
    const sdlcMn = pctOf(analysis, 'sdlc', ['m4', 'm5'], 'manuf');
    const govLow = pctOf(analysis, 'governance', ['g1', 'g2']);
    const memNone = pctOf(analysis, 'memory', 'none');
    const growth = pctOf(analysis, 'org_intent', 'i_growth');
    const cost = pctOf(analysis, 'org_intent', 'i_cost');
    const dtFlow = pctOf(analysis, 'decision_trace', 'dt_flow');
    const dormNew = pctOf(analysis, 'dormant', 'd0');
    const blkSecMn = pctOf(analysis, 'blocker', 'securite', 'manuf');
    const blkQualSt = pctOf(analysis, 'blocker', 'qualite', 'startup');

    const findings = [
      {
        sector: 'room',
        text: fr
          ? `Salle entière : ${fmtPct(sdlcHigh, 'fr')} intègrent déjà les agents dans le cycle logiciel.`
          : `Whole room: ${fmtPct(sdlcHigh, 'en')} already integrate agents into the software lifecycle.`,
      },
      ...(!lowN && sdlcSt !== null && sdlcMn !== null
        ? [
            {
              sector: 'startup',
              text: fr
                ? `Secteur startup : ${fmtPct(sdlcSt, 'fr')} atteignent les niveaux avancés du cycle, contre ${fmtPct(sdlcMn, 'fr')} en manufacturier.`
                : `Startup sector: ${fmtPct(sdlcSt, 'en')} reach advanced lifecycle levels, versus ${fmtPct(sdlcMn, 'en')} in manufacturing.`,
            },
          ]
        : []),
      {
        sector: 'room',
        text: fr
          ? `Salle entière : ${fmtPct(govLow, 'fr')} n’ont aucune règle ou seulement une charte générale.`
          : `Whole room: ${fmtPct(govLow, 'en')} have no rule or only a general policy.`,
      },
      ...(!lowN && blkSecMn !== null && blkQualSt !== null
        ? [
            {
              sector: 'manuf',
              text: fr
                ? `Secteur manufacturier : ${fmtPct(blkSecMn, 'fr')} citent la sécurité en premier frein (qualité à ${fmtPct(blkQualSt, 'fr')} en startup).`
                : `Manufacturing sector: ${fmtPct(blkSecMn, 'en')} cite security as top blocker (quality at ${fmtPct(blkQualSt, 'en')} in startups).`,
            },
          ]
        : []),
      {
        sector: 'room',
        text: fr
          ? `Salle entière : ${fmtPct(growth, 'fr')} visent la croissance à équipe fixe, contre ${fmtPct(cost, 'fr')} pour la baisse des coûts.`
          : `Whole room: ${fmtPct(growth, 'en')} target growth with the same team size, versus ${fmtPct(cost, 'en')} for cost cutting.`,
      },
    ].slice(0, 5);

    return {
      ...baseMeta,
      title: fr
        ? 'Adoption rapide, harnais et mémoire en retard'
        : 'Fast adoption, harness and memory lagging behind',
      findings,
      tensions: fr
        ? [
            {
              text: `Contexte volatil : ${fmtPct(memNone, 'fr')} repartent sans mémoire et ${fmtPct(dtFlow, 'fr')} tranchent sans trace.`,
            },
            {
              text: `Agents dormants peu connus : ${fmtPct(dormNew, 'fr')} découvrent encore cette approche.`,
            },
          ]
        : [
            {
              text: `Volatile context: ${fmtPct(memNone, 'en')} start without memory and ${fmtPct(dtFlow, 'en')} decide without a trace.`,
            },
            {
              text: `Unfamiliar dormant agents: ${fmtPct(dormNew, 'en')} are still new to this approach.`,
            },
          ],
      lifecycleTakeaway: fr
        ? 'Écrivez les règles métier et tracez les choix clés avant d’élargir l’autonomie des agents.'
        : 'Write down domain rules and trace key choices before expanding agent autonomy.',
    };
  }

  // Format C (recommandé)
  const ide = pctOf(analysis, 'code_tools', 'ide');
  const claude = pctOf(analysis, 'code_tools', 'claude');
  const sdlcLow = pctOf(analysis, 'sdlc', ['m1', 'm2']);
  const sdlcHigh = pctOf(analysis, 'sdlc', ['m4', 'm5']);
  const memNone = pctOf(analysis, 'memory', 'none');
  const hidden = pctOf(analysis, 'hidden_decision', ['hd_often', 'hd_sometimes']);
  const hiddenSt = pctOf(analysis, 'hidden_decision', ['hd_often', 'hd_sometimes'], 'startup');
  const deleg = pctOf(analysis, 'autonomy', ['c2', 'c3']);
  const quotas = pctOf(analysis, 'quotas', ['q_week', 'q_month']);
  const roleShift = pctOf(analysis, 'role_shift', ['rs_spec', 'rs_decide']);

  const findings = [
    {
      sector: 'room',
      text: fr
        ? `Salle entière : ${fmtPct(ide, 'fr')} utilisent un agent d’IDE et ${fmtPct(claude, 'fr')} utilisent Claude Code.`
        : `Whole room: ${fmtPct(ide, 'en')} use an IDE agent and ${fmtPct(claude, 'en')} use Claude Code.`,
    },
    {
      sector: 'room',
      text: fr
        ? `Salle entière : ${fmtPct(sdlcLow, 'fr')} restent aux essais initiaux contre ${fmtPct(sdlcHigh, 'fr')} avec agents intégrés au cycle.`
        : `Whole room: ${fmtPct(sdlcLow, 'en')} stay at early trials versus ${fmtPct(sdlcHigh, 'en')} with agents built into the lifecycle.`,
    },
    ...(!lowN && hiddenSt !== null
      ? [
          {
            sector: 'startup',
            text: fr
              ? `Secteur startup : ${fmtPct(hiddenSt, 'fr')} ont déjà jeté le travail d’un agent à cause d’une décision cachée.`
              : `Startup sector: ${fmtPct(hiddenSt, 'en')} have thrown away agent work due to a hidden decision.`,
          },
        ]
      : []),
    {
      sector: 'room',
      text: fr
        ? `Salle entière : ${fmtPct(deleg, 'fr')} délèguent par lot autonome et ${fmtPct(quotas, 'fr')} ont atteint un quota ce mois-ci.`
        : `Whole room: ${fmtPct(deleg, 'en')} delegate autonomous batches and ${fmtPct(quotas, 'en')} hit a quota this month.`,
    },
    {
      sector: 'room',
      text: fr
        ? `Salle entière : ${fmtPct(roleShift, 'fr')} voient grandir surtout les specs et la décision.`
        : `Whole room: ${fmtPct(roleShift, 'en')} see specs and decision-making growing most.`,
    },
  ].slice(0, 5);

  return {
    ...baseMeta,
    title: fr
      ? 'Outils présents, mémoire absente et décisions cachées'
      : 'Tools in place, missing memory, and hidden decisions',
    findings,
    tensions: fr
      ? [
          {
            text: `Tension mémoire-délégation : ${fmtPct(memNone, 'fr')} repartent de zéro alors que ${fmtPct(deleg, 'fr')} délèguent déjà des lots.`,
          },
          {
            text: `Coût des choix implicites : ${fmtPct(hidden, 'fr')} de la salle ont déjà jeté la sortie d’un agent.`,
          },
        ]
      : [
          {
            text: `Memory-delegation gap: ${fmtPct(memNone, 'en')} start from scratch while ${fmtPct(deleg, 'en')} already delegate batches.`,
          },
          {
            text: `Cost of implicit choices: ${fmtPct(hidden, 'en')} of the room have already discarded agent output.`,
          },
        ],
    lifecycleTakeaway: fr
      ? 'Versionnez le contexte du dépôt et rendez chaque choix explicite avant de lancer un agent.'
      : 'Commit repository context and make every choice explicit before launching an agent.',
  };
}
