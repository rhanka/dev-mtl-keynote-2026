// The keyword -> element map of the guided camera, and what it does with a presenter track.
// node cinematic/tools/focus-map.mjs                      the names and description words that select each stop, per view and language
// node cinematic/tools/focus-map.mjs <track.json> ...     the zoom plan of each track (sentence by sentence)
// Runs the pure part of src/70-focus.js on data/usine-layout.json: the same code and data as the mode.
import fs from 'node:fs'; import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), L = JSON.parse(fs.readFileSync(path.join(root, 'data/usine-layout.json'), 'utf8'));
const extra = path.join(root, 'data/delegation-layout.json'); if (fs.existsSync(extra)) { const d = JSON.parse(fs.readFileSync(extra, 'utf8')); L.views[d.view] = d.layout; for (const k in d.scenes) L.views[k] = d.scenes[k]; }   // the views of other slides built as scenes (v.slide)
const src = fs.readFileSync(path.join(root, 'src/70-focus.js'), 'utf8'), pure = src.slice(0, src.indexOf('// ---- the panel'));
const F = new Function(pure + '\nreturn { focusIndex, focusMatch, focusPlan };')();
// the chapters of the connaissance slide built as scenes (src/45-connaissance.js): their stops are in data/connaissance-layout.json
const knFile = path.join(root, 'data/connaissance-layout.json'), KN = fs.existsSync(knFile) ? JSON.parse(fs.readFileSync(knFile, 'utf8')) : null, knStops = (id, view) => (KN && String(id).split('.')[0] === 'connaissance' && KN.stops[view] ? KN.stops[view].map((s) => Object.assign({ part: s.id }, s)) : null);
const files = process.argv.slice(2), f2 = (v) => v.toFixed(2).padStart(6);
if (!files.length) {
  for (const id of Object.keys(L.views)) { const v = L.views[id]; if (!v.parts.block && !v.slide) continue;
    for (const lang of ['fr', 'en']) { console.log('\n' + id + ' ' + lang); const idx = F.focusIndex(v.focus, L.kw, lang);
      v.focus.forEach((st, i) => console.log('  ' + (st.label[lang] + ' -> ' + st.part).padEnd(52) + ' names: ' + idx[i].phrases.map((p) => p.join(' ')).join(' | ') + (idx[i].def.length ? '   text: ' + idx[i].def.join(' ') : ''))); } }
  if (KN) for (const id of Object.keys(KN.stops)) for (const lang of ['fr', 'en']) { console.log('\nconnaissance/' + id + ' ' + lang); const st = knStops('connaissance', id), idx = F.focusIndex(st, L.kw, lang); st.forEach((q, i) => console.log('  ' + q.label[lang].padEnd(52) + ' names: ' + idx[i].phrases.map((p) => p.join(' ')).join(' | ') + (idx[i].def.length ? '   text: ' + idx[i].def.join(' ') : ''))); }
}
for (const f of files) {
  const tr = JSON.parse(fs.readFileSync(f, 'utf8')), view = String(tr.id || '').split('.')[1], kn = knStops(tr.id, view), v = kn ? { parts: { block: 1 }, focus: kn } : L.views[view];
  if (!v || !(v.parts.block || v.slide)) { console.log(f, ': not a factory view'); continue; }
  const plan = F.focusPlan(tr, v.focus, L.kw); console.log('\n' + tr.id + ' ' + tr.lang + '  ' + (tr.duration || 0).toFixed(1) + ' s, ' + tr.sentences.length + ' sentences, ' + plan.length + ' zooms');
  tr.sentences.forEach((s, n) => { const z = plan.filter((p) => p.s === n); console.log(f2(s.t) + '  ' + s.text.slice(0, 96) + (z.length ? '\n' + z.map((p) => '        => ' + v.focus[p.i].label[tr.lang === 'en' ? 'en' : 'fr'] + ' (' + v.focus[p.i].part + ', by ' + p.by + ') ' + f2(p.t0) + ' ->' + f2(p.t1)).join('\n') : '')); });
}
