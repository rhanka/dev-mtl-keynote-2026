// Reads the `connaissance` slide's own sources (read-only) and writes data/connaissance-layout.json: what the four
// chapters shown as 3D scenes (src/45-connaissance.js) need, and nothing retyped:
//   - the words (terms.js, FR/EN, the wording in use and its alternatives),
//   - the two scenarios: who has an agent, which positions are removed at each step, how many robots and aircraft,
//     and which of the slide's parts each of the two views shows (KnScene.states),
//   - the ontology: concepts, positions and edges of the slide's drawing,
//   - the product: the assemblies of slides/connaissance/brainstorm-produit/model-simple.json (dimensions in metres)
//     with their GENERIC screen names only. The `backstage` fields of that file (real designations) are never read
//     into the output; the build fails if a banned name gets through.
//   - the stops of the guided camera per view: title and one line from the slide's terms, plus the few words by which
//     the narration (presenter/script.json) names a stop when the slide has no label for it (STOPS below, hand-written).
// The product model is brainstorm material that may be absent from a checkout: the product block of the existing
// data file is then kept as it is.
// node cinematic/tools/extract-connaissance.mjs
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '../..'), kn = path.join(root, 'slides/connaissance');
const r3 = (v) => Math.round(v * 1000) / 1000;

// the stops: t = title term, d = terms of the one-line definition (joined with a middle dot), line = one line of a
// two-line term, say = extra words of the narration (FR / EN), part / at / cam are set by the scene.
const STOPS = {
  scen: [
    { id: 'A', t: 'p.A', d: ['p.A.s'], say: { fr: ['à gauche'], en: ['on the left'] } },
    { id: 'removed', t: 'p.white', d: [['p.legend', 1]], say: { fr: ['postes de cols blancs', 'disparaissent'], en: ['white-collar positions', 'disappear'] } },
    { id: 'B', t: 'p.B', d: ['p.fav', 'p.B.s', 'p.B.c'], say: { fr: ['à droite', 'favorise'], en: ['on the right', 'favour'] } },
    { id: 'agents', t: ['p.legend', 0], d: [], say: { fr: ['en orange', 'agent IA'], en: ['in orange', 'AI agent'] } }
  ],
  scenb: [
    { id: 'B', t: 'p.B', d: ['p.fav', 'p.B.s', 'p.B.c'], say: { fr: ['ce scénario'], en: ['this scenario'] } },
    { id: 'agents', t: ['p.legend', 0], d: [], say: { fr: ['en orange', 'agent IA', 'croissance'], en: ['in orange', 'AI agent', 'growth'] } }
  ],
  robots: [
    { id: 'robots', t: 'p.robots', d: ['s.robots'], say: { fr: ['robots'], en: ['robots'] } },
    { id: 'B', t: 'p.B', d: ['p.fav', 'p.B.s', 'p.B.c'], say: { fr: ["plus d'avions"], en: ['more aircraft'] } },
    { id: 'blue', t: 'p.blue', d: [['p.legend', 0]], say: { fr: ['col bleu sur deux'], en: ['blue collar in two'] } }
  ],
  onto: [
    { id: 'onto', t: 't.onto', d: ['s.onto'], say: { fr: ['ontologie', 'vocabulaire'], en: ['ontology', 'vocabulary'] } }
    // then one stop per concept, in the slide's order (added below): its neighbours in the drawing are its line
  ],
  layers: [
    { id: 'product', t: 't.layers', d: ['s.layers'], say: { fr: ['produit'], en: ['product'] } },
    { id: 'onto', t: 'o.onto', d: ['s.onto'] },
    { id: 'proc', t: 'o.proc', d: [] },
    { id: 'apps', t: 'o.apps', d: ['o.plm', 'o.erp', 'o.mes'], say: { fr: ['PLM', 'ERP', 'MES'], en: ['PLM', 'ERP', 'MES'] } },
    { id: 'data', t: 'o.data', d: ['o.ebom', 'o.mbom', 'o.orders'] },
    { id: 'st1', t: 'o.st1', d: ['o.st1.s'] },
    { id: 'st2', t: 'o.st2', d: ['o.st2.s'] },
    { id: 'wing', t: 'o.wing', d: ['o.th1', 'o.th2', 'o.th3'], say: { fr: ['aile'], en: ['wing'] } },
    { id: 'st3', t: 'o.st3', d: [] }
  ],
  roles: [
    { id: 'ontoArch', t: 'r.onto', d: ['r.onto.s'], say: { fr: ['ontologie', 'extraient'], en: ['ontology', 'extract'] } },
    { id: 'aiArch', t: 'r.ai', d: ['r.ai.s'], say: { fr: ['usine agentique', 'refactore'], en: ['agentic factory', 'refactors'] } },
    { id: 'lead', t: 'r.lead', d: ['r.lead.s'], say: { fr: ['Lead Transfo IA', 'déléguer'], en: ['AI Transformation Lead', 'delegate'] } }
  ]
};
const TERMS_USED = ['t.scen', 's.scen', 't.scenb', 's.scenb', 't.robots', 's.robots', 't.onto', 's.onto', 't.layers', 's.layers', 't.roles', 's.roles', 'p.white', 'p.blue', 'p.A', 'p.A.s', 'p.B', 'p.B.s', 'p.B.c', 'p.fav', 'p.legend', 'p.step1', 'p.step2', 'p.robots', 'badge',
  'o.aircraft', 'o.subassembly', 'o.assembly', 'o.part', 'o.wo', 'o.nc', 'o.supplier', 'o.po', 'o.onto', 'o.prod', 'o.proc', 'o.apps', 'o.data', 'o.ebom', 'o.mbom', 'o.orders', 'o.plm', 'o.erp', 'o.mes', 'o.wing', 'o.th1', 'o.th2', 'o.th3', 'o.sup', 'o.st1', 'o.st1.s', 'o.st2', 'o.st2.s', 'o.st3',
  'r.onto', 'r.onto.s', 'r.ai', 'r.ai.s', 'r.lead', 'r.lead.s', 'r.factory'];

export function extractConnaissance(prev) {
  const win = { THREE: { Vector3: function () {}, Matrix4: function () {} } };
  new Function('window', fs.readFileSync(path.join(kn, 'src/terms.js'), 'utf8'))(win);
  let src = fs.readFileSync(path.join(kn, 'src/scene.js'), 'utf8'); const hook = 'window.KnScene = {';
  if (src.indexOf(hook) < 0) throw new Error('connaissance/scene.js: export not found');
  // the geometry constants of the scenarios and of the ontology are local to the slide's closure: read from inside it
  src = src.replace(hook, hook + ' __c: { ONTO: ONTO, OEDGES: OEDGES, GONE1: GONE1, GONE2: GONE2, AIW: AIW, AIB: AIB, NRB: NRB, SP: SP, ROW2: ROW2, PLY: PLY, PUP: PUP, RBY: RBY, GA: GA, GB: GB, GO: GO, OS: OS, OO: OO },');
  new Function('window', src)(win);
  const TERMS = win.KN_TERMS, S = win.KnScene, c = S.__c;
  const used = (k) => { const t = TERMS[k]; if (!t) throw new Error('connaissance/terms.js: unknown term ' + k); return t.use ? t[t.use] : t; };
  const names = (k) => { const t = TERMS[k], out = { fr: [], en: [] }, list = t.use ? [t[t.use]].concat(Object.keys(t).filter((q) => q !== 'use' && q !== t.use).map((q) => t[q])) : [t]; list.forEach((o) => { out.fr.push(o.fr); out.en.push(o.en); }); return out; };
  const terms = {}; TERMS_USED.forEach((k) => { const o = used(k); terms[k] = { fr: o.fr, en: o.en }; });
  // one line of a two-line term, without its leading glyphs ("✧ en orange : ..." -> "En orange : ...")
  const line = (k, n, lang) => { const s = used(k)[lang].split('\n')[n].replace(/^[^A-Za-zÀ-ÿ]+/, ''); return s.charAt(0).toUpperCase() + s.slice(1); };
  const text = (q, lang) => Array.isArray(q) ? line(q[0], q[1], lang) : used(q)[lang];

  // ---- the two scenarios ----
  const pl = /function planes\(p, n\)[\s\S]*?E\.part\('plA', function \(p\) \{ planes\(p, (\d+)\); \}\);/.exec(src); if (!pl) throw new Error('connaissance/scene.js: aircraft rows not found');
  const scen = { AIW: c.AIW, AIB: c.AIB, GONE1: c.GONE1, GONE2: c.GONE2, robots: c.NRB, perRow: +pl[1], views: {} };
  ['scen', 'scenb', 'robots'].forEach(function (id) { const st = S.states(id).parts, o = {}; Object.keys(st).forEach((k) => { if (/^(p[AB]|ag[AB]|pl[AB]|rb[AB])/.test(k)) o[k] = st[k].a ? 1 : 0; }); scen.views[id] = o; });

  // ---- the ontology ----
  const onto = { nodes: {}, edges: c.OEDGES, order: S.labels.onto.map((l) => l.k.slice(2)), d: {} };
  S.labels.onto.forEach((l) => { onto.d[l.k.slice(2)] = l.d; });   // where the slide writes the name of a concept: offset from its node, in stage px
  Object.keys(c.ONTO).forEach((k) => { onto.nodes[k] = c.ONTO[k]; });

  // ---- the stops ----
  const stops = {};
  Object.keys(STOPS).forEach(function (view) {
    const list = STOPS[view].slice();
    if (view === 'onto') onto.order.forEach(function (k) { const nb = []; c.OEDGES.forEach((e) => { if (e[0] === k) nb.push(e[1]); else if (e[1] === k) nb.push(e[0]); }); list.push({ id: k, t: 'o.' + k, d: nb.map((q) => 'o.' + q), node: k }); });
    stops[view] = list.map(function (s) {
      const tk = Array.isArray(s.t) ? null : s.t, label = { fr: text(s.t, 'fr'), en: text(s.t, 'en') }, nm = tk ? names(tk) : { fr: [], en: [] };
      if (s.node) { nm.fr = []; nm.en = []; }   // a concept is named by its own word only ("Avion · MSN" -> "Avion", "MSN"), added below
      ['fr', 'en'].forEach(function (L) { if (s.node) nm[L].push(label[L]); (s.say ? s.say[L] : []).forEach((w) => nm[L].push(w)); });
      const out = { id: s.id, k: tk || s.t[0], label: label, names: nm, kw: null, st: null, talks: [] };
      if (s.d.length) out.def = { fr: s.d.map((q) => text(q, 'fr')).join(' · '), en: s.d.map((q) => text(q, 'en')).join(' · ') };
      if (s.node) out.node = s.node;
      return out;
    });
  });

  // ---- the product ----
  let product = prev && prev.product ? prev.product : null; const file = path.join(kn, 'brainstorm-produit/model-simple.json');
  if (fs.existsSync(file)) {
    const M = JSON.parse(fs.readFileSync(file, 'utf8')), asm = {}, stations = [];
    M.nodes.forEach(function (n) {
      if (n.type === 'assembly' && n.geometry) { const g = JSON.parse(JSON.stringify(n.geometry)); ['note', 'status', 'thicknessStatus', 'columns', 'profileColumns', 'wheelRadiusStatus'].forEach((k) => delete g[k]); if (g.pylon) g.pylon = { x: g.pylon.x }; asm[n.id] = { screen: n.screen, g: g }; }
      if (n.type === 'station') stations.push({ id: n.id, seq: n.seq, screen: n.screen, installs: n.installs });
    });
    const dim = {}; M.dimensions.forEach((d) => { if (typeof d.value === 'number') dim[d.id] = d.value; });
    product = { from: 'slides/connaissance/brainstorm-produit/model-simple.json (' + M.meta.date + '), screen names only', length: dim.fuselageLength, span: dim.wingspan, height: dim.overallHeight, asm: asm, stations: stations.sort((a, b) => a.seq - b.seq), thread: M.redThread.assembly };
  }
  if (!product) throw new Error('no product model: slides/connaissance/brainstorm-produit/model-simple.json is absent and data/connaissance-layout.json has none');
  // ---- where the slide draws things (stage px) and how it frames them: the scenes are laid on these drawings ----
  const camOf = (id) => { const q = S.cams[id]; return { x: q.t[0], y: -q.t[1], w: q.span * 16 / 9 }; };   // centre and width shown, px
  const draw = { sp: c.SP, row2: c.ROW2, ply: c.PLY, pup: c.PUP, rby: c.RBY, ga: c.GA, gb: c.GB, go: c.GO, os: c.OS, oo: c.OO, cams: { scen: camOf('scen'), onto: camOf('onto'), layers: camOf('layers'), roles: camOf('roles') } };
  const out = { draw: draw, generatedFrom: 'slides/connaissance/src (terms.js, scene.js) and brainstorm-produit/model-simple.json', terms: terms, scen: scen, onto: onto, stops: stops, product: product };
  // generic names only: no programme, manufacturer or supplier name may reach the built file
  const json = JSON.stringify(out, (k, v) => (typeof v === 'number' ? r3(v) : v));
  const banned = new RegExp(['air' + 'bus', 'bomb' + 'ardier', 'boe' + 'ing', 'a2' + '20', 'bd-?5' + '00', 'c ?ser' + 'ies', 'pra' + 'tt', 'sp' + 'irit', 'sho' + 'rt br', 'lieb' + 'herr', 'ale' + 'nia', 'back' + 'stage'].join('|'), 'i');
  const hit = banned.exec(json); if (hit) throw new Error('connaissance layout: banned name "' + hit[0] + '"');
  return json;
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const file = path.join(here, '../data/connaissance-layout.json'), prev = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
  fs.writeFileSync(file, extractConnaissance(prev)); console.log('data/connaissance-layout.json', (fs.statSync(file).size / 1024).toFixed(1) + ' KB');
}
