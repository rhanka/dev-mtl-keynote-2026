// Reads the delegation slide's own sources (read-only) and writes data/delegation-layout.json: the 3D scene of its
// view `dry` (tab « Swarm »), in the shape of a view of data/usine-layout.json (camera, parts, labels, guided stops).
// Nothing is retyped: every text is looked up in slides/delegation/data/terms.json (a term, or a sentence of the
// view's "about" text), the number of agents and the levels of the three gauges are read from the slide's code
// (DRY in src/factory.js, DRYL in src/main.js). What is hand-written is data/delegation.json: where things stand,
// which term goes where, the camera of each stop and the extra words by which the narration names a stop.
// node cinematic/tools/extract-delegation.mjs
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '../..'), src = path.join(root, 'slides/delegation');

export function extractDelegation() {
  const cfg = JSON.parse(fs.readFileSync(path.join(here, '../data/delegation.json'), 'utf8')), data = JSON.parse(fs.readFileSync(path.join(src, 'data/terms.json'), 'utf8'));
  const arr = (file, re) => { const m = re.exec(fs.readFileSync(path.join(src, file), 'utf8')); if (!m) throw new Error('delegation: ' + re + ' not found in ' + file); return JSON.parse(m[1]); };
  const counts = arr('src/factory.js', /var DRY = (\[[\d,\s]+\])/), levels = arr('src/main.js', /DRYL = (\[\[[\d.,\s]+\],\s*\[[\d.,\s]+\]\])/), count = counts[counts.length - 1];
  const term = (k) => { const t = data.terms[k]; if (!t || !t.fr || !t.en) throw new Error('delegation: no term ' + k); return { fr: t.fr, en: t.en }; };
  const sentences = (s) => s.split(/(?<=[.!?])\s+/);
  const about = (view, n) => { const a = data.about[view], out = {}; if (!a) throw new Error('delegation: no about text for ' + view); for (const l of ['fr', 'en']) { const s = sentences(a[l]), pick = [].concat(n).map((i) => s[i]); if (pick.some((x) => !x)) throw new Error('delegation: about.' + view + ' has no sentence ' + n); out[l] = pick.join(' '); } return out; };
  const text = (keys, join) => { const out = { fr: [], en: [] }; keys.forEach((k) => { const t = k === '#count' ? { fr: String(count), en: String(count) } : term(k); out.fr.push(t.fr); out.en.push(t.en); }); return { fr: out.fr.join(join || ' · '), en: out.en.join(join || ' · ') }; };
  const labels = cfg.labels.map((l) => ({ text: text(l.text, l.join), part: l.part, at: l.at, kw: null, cls: l.cls }));
  const focus = cfg.stops.map(function (s) {
    const label = text(s.label, s.join), w = s.words || {};
    return { id: s.id, k: s.label.join('+'), part: s.part, at: s.at, label: label, names: { fr: [label.fr].concat(w.fr || []), en: [label.en].concat(w.en || []) }, kw: null, st: null, talks: [], def: s.def.term ? term(s.def.term) : about(s.def.about, s.def.sentence), cam: s.cam };
  });
  const board = { title: term(cfg.board.title), agents: term(cfg.board.agents), gauges: cfg.board.gauges.map(term), short: term(cfg.board.short), note: term(cfg.board.note) };
  return { generatedFrom: 'slides/delegation/data/terms.json, slides/delegation/src/factory.js, slides/delegation/src/main.js, cinematic/data/delegation.json', view: cfg.view,
    layout: { slide: cfg.slide, stand: cfg.stand, cam: cfg.cam, parts: cfg.parts, labels: labels, focus: focus }, board: board, counts: counts, levels: levels };
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const out = path.join(here, '../data/delegation-layout.json'); fs.writeFileSync(out, JSON.stringify(extractDelegation())); console.log(out);
}
