// Reads the delegation & decision slides' own sources (read-only) and writes data/delegation-layout.json:
// the 3D scenes under the open shed (delegation: manage, dry; decision: blind, decide, count, build),
// in the shape of views of data/usine-layout.json (camera, parts, labels, guided stops).
// Nothing is retyped: every text is looked up in slides/delegation/data/terms.json or slides/decision/data/content.json,
// figures come from slides/decision/data/decisions-2026.json (aggregates only), subtitles from slides/decision/media/*.vtt,
// and agent counts / gauge levels from slides/delegation/src/{factory,main}.js.
// What is hand-written is data/delegation.json: positions, cameras, which term goes where, and narration words.
// node cinematic/tools/extract-delegation.mjs
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '../..'), src = path.join(root, 'slides/delegation'), decRoot = path.join(root, 'slides/decision');

const vttTime = (s) => { const m = /^(?:(\d+):)?(\d\d):(\d\d)[.,](\d{3})$/.exec(s.trim()); if (!m) throw new Error('vtt: bad time ' + s); return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000; };
const parseVtt = (txt) => txt.replace(/\r/g, '').split(/\n\n+/).map((b) => b.split('\n')).filter((l) => l.some((x) => x.includes('-->'))).map((l) => { const i = l.findIndex((x) => x.includes('-->')), [a, b] = l[i].split('-->'); return { a: vttTime(a), b: vttTime(b.trim().split(/\s+/)[0]), t: l.slice(i + 1).join('\n').trim() }; });

const DEC_TERMS = [
  'gag.closed', 'gag.clipcredit', 'l.options', 'l.hidden', 'l.dev', 'l.devsub', 'l.claude', 'l.thrown', 'l.auto', 'l.auto.cite', 'l.lean', 'l.lean.cite',
  't.decide', 's.decide', 't.decide.old', 't.decide.new', 's.decide.end',
  'b.prop.k', 'b.hid.k', 'b.hid.ctx', 'b.ai.k', 'b.ai.when', 'b.ai.text', 'b.hid.what', 'b.hid.miss',
  'b.ok.k', 'b.q', 'q.phone', 'q.remote', 'q.session', 'q.2fa', 'q.8h',
  'b.oa', 'b.oa.s', 'b.oa.tag', 'b.ob', 'b.ob.s', 'b.oc', 'b.oc.s', 'b.od', 'b.od.s', 'b.sec',
  'b.time.k', 'b.time', 'b.focus.k', 'b.focus', 'b.posture.k', 'b.posture',
  'c.step', 'c.step.s', 'c.shadow', 'c.shadow.s', 'c.graph', 'c.graph.s', 'c.prompt', 'c.prompt.s', 'c.session', 'c.session.s',
  'z.decision', 'z.spec', 'z.plan', 'l.validated', 'sp.src.t', 'sp.src.cites', 't.build', 'st.illustration', 'l.gate', 'l.gate.s', 'l.gate.irr', 'l.gate.end', 'l.nadella', 'l.nadella.cite',
  'r.rev.k', 'r.rev.tag', 'r.rev.t', 'r.rev.s', 'r.irr.k', 'r.irr.tag', 'r.irr.t', 'r.irr.s', 'r.doc.k', 'r.doc.brand', 'r.doc.q', 'r.doc.split', 'r.doc.cite',
  't.count', 's.count', 'n.all', 'n.period', 'n.perday', 'n.recent', 'n.time', 'n.ops', 'n.ops.cite',
  'n.simple', 'n.dossier', 'n.dossiers', 'n.key', 'n.half', 'n.design', 'n.build', 'n.run', 'n.dec', 'n.note'
];

function extractDecisionData() {
  const c = JSON.parse(fs.readFileSync(path.join(decRoot, 'data/content.json'), 'utf8'));
  const terms = {};
  for (const k of DEC_TERMS) { const t = c.terms[k]; if (t && t.fr != null && t.en != null) terms[k] = { fr: t.fr, en: t.en }; }
  const subs = {};
  if (c.clip && c.clip.vtt) for (const [l, f] of Object.entries(c.clip.vtt)) subs[l] = parseVtt(fs.readFileSync(path.join(decRoot, f), 'utf8'));
  const audio = {};
  if (c.clip && c.clip.audio) for (const [l, f] of Object.entries(c.clip.audio)) audio[l] = 'slides/' + f;
  const clip = c.clip ? { src: 'slides/' + c.clip.src, poster: c.clip.poster ? 'slides/' + c.clip.poster : null, audio: Object.keys(audio).length ? audio : null, start: +c.clip.start || 0, end: +c.clip.end || 0, duration: +c.clip.duration || 18.7, ratio: +c.clip.ratio || 2.449 } : null;
  // aggregates only from decisions-2026.json (same calculation as slides/decision/tools/build.mjs)
  const decFile = path.join(decRoot, 'data/decisions-2026.json');
  let count = null;
  if (fs.existsSync(decFile)) {
    const d = JSON.parse(fs.readFileSync(decFile, 'utf8')), t = d.totals || {}, kn = {};
    for (const [k, v] of Object.entries(d.kindNature || {})) { if (v && typeof v === 'object') for (const [n, x] of Object.entries(v)) kn[k + '/' + n] = +x; else kn[k] = +v; }
    const fo = d.focusOnly;
    const sp = d.operationalSplit && d.operationalSplit.byKind, g = (k) => kn[k] || 0, nu = (fo && fo.countsByKindNature) || d.countsByKindNatureNoUnclassified;
    const te = fo || d.timeEstimateV2 || d.timeEstimate;
    const natures = nu && nu.simple && nu.dossier ? ['design', 'build', 'run'] : sp ? ['design', 'build', 'run'] : ['design', 'operational'];
    const cols = ['simple', 'dossier'].map((k) => {
      const v = nu && nu[k] ? { design: +nu[k].design, build: +nu[k].build, run: +nu[k].run }
        : sp ? { design: g(k + '/design'), build: +sp[k].build || 0, run: +sp[k].run || 0 }
          : { design: g(k + '/design'), operational: g(k + '/operational') };
      const col = { kind: k, v };
      if (te && te.minutesByKindNature && te.minutesByKindNature[k]) {
        col.t = {}; for (const n of natures) col.t[n] = +te.minutesByKindNature[k][n] || 0;
      }
      return col;
    });
    const day = (iso, l, o) => new Intl.DateTimeFormat(l === 'fr' ? 'fr-CA' : 'en-GB', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(iso + 'T00:00:00Z'));
    const first = (d.byMonth || []).find((m) => +m.simple + +m.dossier > 0);
    const periodLabel = first && d.period && d.period.to ? Object.fromEntries(['en', 'fr'].map((l) => [l, day(first.month + '-01', l, { month: 'long' }) + ' → ' + day(d.period.to, l, { month: 'long', year: 'numeric' })])) : null;
    const l3 = d.last3Months;
    const recent = l3 && l3.from && Number.isFinite(+l3.perWorkedDay) ? { perWorkingDay: +l3.perWorkedDay, from: Object.fromEntries(['en', 'fr'].map((l) => [l, day(l3.from, l, { month: 'long' })])) } : null;
    const dossiers = fo && fo.dossiers ? { count: +fo.dossiers.count, questions: +fo.dossiers.questions, perDossier: Math.round(+fo.dossiers.questions / +fo.dossiers.count) } : null;
    const timeMeta = fo ? {
      shareDecisions: +fo.shareDossierDecisions,
      shareTime: +fo.shareDossierTime,
      simpleSec: Math.round(+((fo.simpleQuestions || {}).secondsPerQuestion || {}).mean || 0) || null,
      dossierMin: Math.round(+((fo.dossiers || {}).minutesPerDossier || {}).mean || 0) || null
    } : null;
    count = { all: +t.all, perWorkingDay: +d.perWorkingDay, recent, periodLabel, hours: te ? +te.totalHours : null, dossiers, time: timeMeta, mosaic: { natures, cols } };
  }
  return { terms, tick: c.tick || 'd', clip, subs, count };
}

export function extractDelegation() {
  const cfg = JSON.parse(fs.readFileSync(path.join(here, '../data/delegation.json'), 'utf8')), data = JSON.parse(fs.readFileSync(path.join(src, 'data/terms.json'), 'utf8'));
  const arr = (file, re) => { const m = re.exec(fs.readFileSync(path.join(src, file), 'utf8')); if (!m) throw new Error('delegation: ' + re + ' not found in ' + file); return JSON.parse(m[1]); };
  const counts = arr('src/factory.js', /var DRY = (\[[\d,\s]+\])/), levels = arr('src/main.js', /DRYL = (\[\[[\d.,\s]+\],\s*\[[\d.,\s]+\]\])/), orgLevels = arr('src/main.js', /org:\s*(\[[\d.,\s]+\])/), orgCount = arr('src/factory.js', /org:\s*(\d+)/), count = counts[counts.length - 1];
  const measuredLevels = {};
  {
    const ms = fs.readFileSync(path.join(src, 'src/main.js'), 'utf8');
    const mm = /var MEASURED = \[([^\]]+)\]/.exec(ms);
    if (mm) for (const m of mm[1].matchAll(/id:\s*'(\w+)'\s*,\s*level:\s*([\d.]+)/g)) measuredLevels[m[1]] = +m[2];
  }
  const sentences = (s) => s.split(/(?<=[.!?])\s+/);
  // one scene, with the texts of its own slide (data: its terms, and the "about" text of its views under `about` or `views`)
  function scene(c, data) {
    const term = (k) => { const t = data.terms[k]; if (!t || !t.fr || !t.en) throw new Error('delegation: no term ' + k); return { fr: t.fr, en: t.en }; };
    const about = (view, n) => { const a = (data.about || data.views || {})[view], out = {}; if (!a) throw new Error('delegation: no about text for ' + view); for (const l of ['fr', 'en']) { const s = sentences(a[l]), pick = [].concat(n).map((i) => s[i]); if (pick.some((x) => !x)) throw new Error('delegation: about.' + view + ' has no sentence ' + n); out[l] = pick.join(' '); } return out; };
    const text = (keys, join) => { const out = { fr: [], en: [] }; keys.forEach((k) => { const t = k === '#count' ? { fr: String(count), en: String(count) } : term(k); out.fr.push(t.fr); out.en.push(t.en); }); return { fr: out.fr.join(join || ' · '), en: out.en.join(join || ' · ') }; };
    const labels = (c.labels || []).map((l) => ({ text: text(l.text, l.join), part: l.part, at: l.at, kw: null, cls: l.cls }));
    const focus = (c.stops || []).map(function (s) {
      const label = text(s.label, s.join), w = s.words || {};
      const out = { id: s.id, k: s.label.join('+'), part: s.part, at: s.at, label: label, names: { fr: [label.fr].concat(w.fr || []), en: [label.en].concat(w.en || []) }, kw: null, st: null, talks: [], def: s.def.term ? term(s.def.term) : about(s.def.about, s.def.sentence), cam: s.cam };
      if (s.panel === false) out.panel = false;
      return out;
    });
    const layout = { slide: c.slide, shell: c.shell, dive: !!c.dive, persist: !!c.persist, stand: c.stand, cam: c.cam, parts: c.parts, labels: labels, focus: focus };
    if (c.stand2) layout.stand2 = c.stand2;
    if (c.diveCam) layout.diveCam = c.diveCam;
    return { layout: layout, term: term };
  }
  const main = scene(cfg, data), term = main.term, scenes = {};
  (cfg.scenes || []).forEach(function (c) { scenes[c.view] = scene(c, c.terms ? JSON.parse(fs.readFileSync(path.join(root, c.terms), 'utf8')) : data).layout; });
  const board = {
    title: term(cfg.board.title), title0: term(cfg.board.title0), titleOrg: term('o.title'),
    agents: term(cfg.board.agents), gauges: cfg.board.gauges.map(term),
    measured: (cfg.board.measured || []).map((m) => ({ id: m.id, label: term(m.label), sub: term(m.sub), level: measuredLevels[m.id] ?? 0.5 })),
    short: term(cfg.board.short), note: term(cfg.board.note),
    pills: ['o.b1', 'o.b2', 'o.b3'].map(term), first: term('o.first'), gain: term('o.gain'), src: term('o.src'),
    resK: term('o.res.k'), resList: ['o.res.tokens', 'ga.compute', 'ga.network', 'ga.cicd', 'ga.chain'].map(term), resNote: term('o.res.note')
  };
  const twoKeys = ['two.kicker', 'two.l.title', 'two.l.eq', 'two.l.src', 'two.r.title', 'two.r.eq', 'two.r.src', 'two.r.cite', 'two.f1', 'two.f1s', 'two.f2', 'two.f2s', 'two.f3', 'two.f3s', 'two.f4', 'two.f4s', 'two.lib', 'two.focus', 'g.title', 'g.sub'];
  const two = {}; twoKeys.forEach((k) => { two[k] = term(k); });
  const graph = {
    classes: (data.classes || []).map((c) => ({ id: c.id, card: c.card, en: c.en, fr: c.fr, p: c.p, q: c.q })),
    classRelations: (data.classRelations || []).map((r) => ({ a: r.a, b: r.b, en: r.en, fr: r.fr })),
    nodes: (data.nodes || []).map((n) => ({ id: n.id, c: n.c, label: n.label })),
    relations: (data.relations || []).map((r) => ({ a: r.a, b: r.b, t: r.t }))
  };
  const decision = extractDecisionData();
  const out = { generatedFrom: 'slides/delegation/data/terms.json, slides/delegation/src/factory.js, slides/delegation/src/main.js, slides/decision/data/content.json, slides/decision/data/decisions-2026.json, cinematic/data/delegation.json', view: cfg.view,
    layout: main.layout, scenes: scenes, board: board, counts: counts, levels: levels, orgLevels: orgLevels, orgCount: orgCount, manage: arr('src/factory.js', /manage: (\d+)/), decision: decision, two: two, graph: graph };
  const json = JSON.stringify(out);
  const banned = new RegExp(['honn[eê]t', 'air' + 'bus', 'bomb' + 'ardier', 'boe' + 'ing', 'a2' + '20'].join('|'), 'i');
  const hit = banned.exec(json); if (hit) throw new Error('delegation layout: banned word "' + hit[0] + '"');
  return out;
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const out = path.join(here, '../data/delegation-layout.json'); fs.writeFileSync(out, JSON.stringify(extractDelegation())); console.log(out);
}
