// Scenarios: named sets of narration texts ("jeux de texte") of the same deck.
//   full-track                     = presenter/script.json, the committed base. Never renamed, never deleted.
//   presenter/scenarios/<name>.json = any other scenario: a FULL copy of the script (same layout, readable and editable by
//                                    hand), cloned from another one. It may change fr / en sentences and cues, and drop whole
//                                    chapters: list their ids in "drop" (the text stays in the file), or delete them.
//                                    It may also HIDE slides: "hidden" lists slide ids ("usine") or chapter ids ("usine/y22");
//                                    the deck skips them with ?scenario=<name> (text and voice stay in the file).
//   presenter/scenarios/published.json = the scenarios shipped online, three at most (default ["full-track"]).
// Voice: a chapter whose text is the same as in full-track plays the full-track take. A changed chapter needs its own
// take in presenter/private/voice/scenarios/<name>/<lang>/ (same file names as the full-track takes); until then it
// plays without sound, on the clock, and `status` lists it under "voix à régénérer".
//
//   node presenter/tools/scenarios.mjs list
//   node presenter/tools/scenarios.mjs status <name>
//   node presenter/tools/scenarios.mjs clone <from> <to>
//   node presenter/tools/scenarios.mjs rename <from> <to>
//   node presenter/tools/scenarios.mjs delete <name>
//   node presenter/tools/scenarios.mjs hide <name> <slide | slide/chapter>     show <name> <slide | slide/chapter>
//   node presenter/tools/scenarios.mjs publish <name> [<name>]     (writes published.json; then tools/publish-media.mjs --voice, npm run build)
//   node presenter/tools/scenarios.mjs build <presenter dir> [all|published|<a,b>] [--audio none|private]
// Online and locally the deck picks one with ?scenario=<name>; unknown or unpublished = full-track.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), P = process.env.SCENARIOS_ROOT ? path.resolve(process.env.SCENARIOS_ROOT) : path.join(here, '..'); // SCENARIOS_ROOT: a copy of presenter/ (tests)
export const FULL = 'full-track', DIR = path.join(P, 'scenarios'), PUBLISHED = path.join(DIR, 'published.json'), MAX_PUBLISHED = 3;
export const validName = (n) => typeof n === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(n) && n !== 'published';
const need = (n) => { if (!validName(n)) throw new Error('scenario name: lower-case letters, digits and "-", 40 characters at most (got ' + JSON.stringify(n) + ')'); return n; };
export const fileOf = (name) => (need(name) === FULL ? path.join(P, 'script.json') : path.join(DIR, name + '.json'));
export const exists = (name) => validName(name) && fs.existsSync(fileOf(name));
export function read(name) { if (!exists(name)) throw new Error('unknown scenario: ' + name); return JSON.parse(fs.readFileSync(fileOf(name), 'utf8')); }
export function write(name, data) { // atomic: temp file + rename
  const f = fileOf(name), tmp = f + '.' + process.pid + '.tmp'; fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1) + '\n'); fs.renameSync(tmp, f); return f;
}
/** Names, full-track first. */
export function list() {
  let more = []; try { more = fs.readdirSync(DIR).map((f) => /^(.+)\.json$/.exec(f)).filter((m) => m && validName(m[1]) && m[1] !== FULL).map((m) => m[1]).sort(); } catch { more = []; }
  return [FULL, ...more];
}
const NOTE = 'Scenario of the narration: a full copy of presenter/script.json at the time of the clone, then edited on its own. '
  + 'Change the fr / en sentences and the cues of a chapter here; to leave a chapter out of this scenario, add its id to "drop" '
  + '(or delete the chapter). Chapters whose text is unchanged keep the full-track voice take. See presenter/tools/scenarios.mjs.';
export function clone(from, to) {
  need(to); if (to === FULL || exists(to)) throw new Error('scenario already exists: ' + to);
  const src = read(from), { scenario, clonedFrom, _scenario, drop, ...rest } = src;
  write(to, { scenario: to, clonedFrom: from, _scenario: NOTE, drop: Array.isArray(drop) ? drop : [], ...rest }); return to;
}
export function rename(from, to) {
  if (from === FULL) throw new Error(FULL + ' is the base: it cannot be renamed'); need(to); if (to === FULL || exists(to)) throw new Error('scenario already exists: ' + to);
  const d = read(from), pub = fs.existsSync(PUBLISHED) ? published() : null; d.scenario = to; write(to, d); fs.rmSync(fileOf(from));
  const va = path.join(P, 'private/voice/scenarios', from), vb = path.join(P, 'private/voice/scenarios', to); if (fs.existsSync(va) && !fs.existsSync(vb)) fs.renameSync(va, vb); // its own takes follow
  if (pub && pub.includes(from)) setPublished(pub.map((n) => (n === from ? to : n))); // the published list follows the new name
  return to;
}
/** Deletes the scenario file; its last content is kept in presenter/private/scenarios-trash/<name>.json (restore() puts it back).
 *  Its own voice takes (presenter/private/voice/scenarios/<name>/) are left in place. */
export const TRASH = path.join(P, 'private/scenarios-trash');
export function remove(name) {
  if (name === FULL) throw new Error(FULL + ' is the base: it cannot be deleted'); if (!exists(name)) throw new Error('unknown scenario: ' + name);
  const pub = fs.existsSync(PUBLISHED) ? published() : []; fs.mkdirSync(TRASH, { recursive: true }); fs.copyFileSync(fileOf(name), path.join(TRASH, name + '.json'));
  fs.rmSync(fileOf(name)); if (pub.includes(name)) setPublished(pub.filter((n) => n !== name));
}
/** Puts a deleted scenario back from the trash (not published again). */
export function restore(name) {
  need(name); if (name === FULL || exists(name)) throw new Error('scenario already exists: ' + name);
  const kept = path.join(TRASH, name + '.json'); if (!fs.existsSync(kept)) throw new Error('nothing to restore for: ' + name);
  fs.mkdirSync(DIR, { recursive: true }); fs.renameSync(kept, fileOf(name)); return name;
}
/** Scenarios shipped online: existing ones only, three at most. full-track is always shipped as the default and the fallback. */
export function published() {
  let l = null; try { l = JSON.parse(fs.readFileSync(PUBLISHED, 'utf8')); } catch { l = null; }
  l = (Array.isArray(l) ? l : l && Array.isArray(l.published) ? l.published : [FULL]).filter((n, i, a) => exists(n) && a.indexOf(n) === i).slice(0, MAX_PUBLISHED);
  return l.length ? l : [FULL];
}
export function setPublished(names) {
  const l = [...new Set(names)]; for (const n of l) if (!exists(n)) throw new Error('unknown scenario: ' + n);
  if (!l.length) l.push(FULL); if (l.length > MAX_PUBLISHED) throw new Error('at most ' + MAX_PUBLISHED + ' published scenarios');
  fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(PUBLISHED, JSON.stringify(l) + '\n'); return l;
}
// ---------- hidden slides ----------
/** A slide id ("usine") or a chapter id ("usine/y22"). */
export const validHide = (id) => typeof id === 'string' && /^[\w.-]{1,60}(\/[\w.-]{1,60})?$/.test(id);
/** The hidden list of a script: slide ids and chapter ids, as written in its "hidden" field. */
export const hiddenOf = (sc) => (Array.isArray(sc && sc.hidden) ? sc.hidden.filter((x, i, a) => validHide(x) && a.indexOf(x) === i) : []);
/** True when that list hides the chapter (itself, or its whole slide). */
export const hides = (list, chapterId) => list.includes(chapterId) || list.includes(String(chapterId).split('/')[0]);
/** Hides (on = true) or shows again a slide or a chapter in a scenario; returns its new list. full-track hides nothing: fork it first. */
export function setHidden(name, id, on = true) {
  if (name === FULL) throw new Error(FULL + ' is the base: nothing is hidden in it (duplicate it, then hide slides in the copy)');
  if (!validHide(id)) throw new Error('slide or chapter id expected, like "usine" or "usine/y22" (got ' + JSON.stringify(id) + ')');
  const d = read(name), l = hiddenOf(d).filter((x) => x !== id); if (on) l.push(id); d.hidden = l; write(name, d); return l;
}
const sents = (c, l) => (Array.isArray(c[l]) ? c[l] : c[l] ? [c[l]] : []), same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Ids of full-track chapters this scenario leaves out: its "drop" list, plus the chapters deleted from its file. */
export function dropped(sc, base) {
  const have = new Set((sc.chapters || []).map((c) => c.id)), drop = new Set(Array.isArray(sc.drop) ? sc.drop : []);
  return (base.chapters || []).map((c) => c.id).filter((id) => drop.has(id) || !have.has(id));
}
/** What differs from full-track: { dropped, added, text: { fr, en }, cues, other } (lists of chapter ids). */
export function diff(name, sc = read(name), base = read(FULL)) {
  const out = { dropped: [], added: [], text: { fr: [], en: [] }, cues: [], other: [] }; if (name === FULL) return out;
  out.dropped = dropped(sc, base); const byId = Object.fromEntries(base.chapters.map((c) => [c.id, c]));
  for (const c of sc.chapters || []) {
    if (out.dropped.includes(c.id)) continue; const b = byId[c.id]; if (!b) { out.added.push(c.id); continue; }
    for (const l of ['fr', 'en']) if (!same(sents(c, l), sents(b, l))) out.text[l].push(c.id);
    if (!same(c.cues, b.cues)) out.cues.push(c.id);
    const { fr, en, cues, check, ...x } = c, { fr: f2, en: e2, cues: c2, check: k2, ...y } = b; if (!same(x, y)) out.other.push(c.id);
  }
  return out;
}
export const voiceDir = (name, lang) => path.join(P, 'private/voice/scenarios', name, lang);
/** Highest take of a chapter in a folder: <slide>-<view>.<lang>[.syn].t<N>.<ext> (same rule as the presenter build). */
export function findTake(dir, id, lang) {
  if (!fs.existsSync(dir)) return null; const base = id.replace('/', '-') + '.' + lang;
  const c = fs.readdirSync(dir).filter((f) => f.startsWith(base + '.') && /\.(wav|flac|m4a|mp3|ogg|opus)$/i.test(f)).map((f) => ({ f, t: +(/\.t(\d+)\./.exec(f) || [0, 0])[1] })).sort((x, y) => y.t - x.t)[0];
  return c ? { file: path.join(dir, c.f), kind: /\.syn\./.test(c.f) ? 'synthetic' : 'recorded' } : null;
}
/** Voice of a scenario: takes reused from full-track, own takes found, and the takes to make ("voix à régénérer"). */
export function voiceStatus(name) {
  const sc = read(name), base = read(FULL), d = diff(name, sc, base), hid = hiddenOf(sc), out = { reused: 0, own: [], redo: [] }; if (name === FULL) { out.reused = base.chapters.length * 2; return out; }
  for (const c of sc.chapters || []) {
    if (d.dropped.includes(c.id) || hides(hid, c.id)) continue; // a hidden chapter is not played: no take to make
    for (const l of ['fr', 'en']) {
      if (!sents(c, l).length) continue; const changed = d.text[l].includes(c.id) || d.added.includes(c.id), own = findTake(voiceDir(name, l), c.id, l);
      if (own) out.own.push({ id: c.id, lang: l, file: path.relative(path.join(P, '..'), own.file) });
      else if (changed) out.redo.push({ id: c.id, lang: l, file: path.relative(path.join(P, '..'), path.join(voiceDir(name, l), c.id.replace('/', '-') + '.' + l + '.t1.wav')) });
      else out.reused++;
    }
  }
  return out;
}
/** One line per scenario, for the list and the local server. */
export function summary(name) {
  const sc = read(name), d = diff(name, sc), pub = published(), v = voiceStatus(name);
  return { name, file: path.relative(path.join(P, '..'), fileOf(name)), base: name === FULL, clonedFrom: sc.clonedFrom || null, published: name === FULL || pub.includes(name),
    chapters: (sc.chapters || []).length - (name === FULL ? 0 : d.dropped.filter((id) => (sc.chapters || []).some((c) => c.id === id)).length), dropped: d.dropped, hidden: hiddenOf(sc), changed: { fr: d.text.fr, en: d.text.en, cues: d.cues }, voiceToRedo: v.redo.map((r) => r.id + ' ' + r.lang) };
}

// ---------- the scenario switch of the deck page ----------
/** presenter/scenario.js: loaded BEFORE deck.js. It reads ?scenario=, tells the deck which chapters to leave out, and
 *  (PRESENTER_SCENARIO.load(), called right after script-data.js) loads the scenario's own script over the full-track one. */
export function scenarioJs(entries, baseHidden = []) {
  const L = Object.fromEntries(entries.map((e) => [e.name, { v: e.v, drop: e.drop || [], hidden: e.hidden || [] }]));
  return '// Generated by presenter/tools/scenarios.mjs. Do not edit. ?scenario=<name> picks a narration scenario; unknown = full-track.\n'
    + '(function () {\n  var L = ' + JSON.stringify(L) + ', H = ' + JSON.stringify(baseHidden) + ';\n'
    + '  var m = /[?&]scenario=([a-z0-9-]+)(?:&|$)/.exec(location.search), asked = m ? m[1] : null, name = asked && Object.prototype.hasOwnProperty.call(L, asked) ? asked : "' + FULL + '";\n'
    + '  var base = ((document.currentScript && document.currentScript.src) || "").replace(/[^/]*$/, "");\n'
    + '  window.PRESENTER_SCENARIO = { name: name, asked: asked, base: "' + FULL + '", list: ["' + FULL + '"].concat(Object.keys(L)), drop: name === "' + FULL + '" ? [] : L[name].drop,\n'
    + '    hidden: name === "' + FULL + '" ? H : L[name].hidden || [], // slide ids and chapter ids the deck skips (deck/deck.js)\n'
    + '    load: function () { if (name !== "' + FULL + '") document.write(\'<script src="\' + base + "scenarios/" + name + "/script-data.js?v=" + L[name].v + \'"><\\/script>\'); } };\n'
    + '})();\n';
}
/** Builds the given scenarios into <presenter dir>/scenarios/<name>/ and writes <presenter dir>/scenario.js.
 *  which: 'all' | 'published' | 'none' | 'a,b'. Returns { built: [names], failed: [names] }. */
export function refresh(outDir, which = 'all', opt = {}) {
  const names = (which === 'none' ? [] : which === 'all' ? list() : which === 'published' ? published() : String(which).split(',')).filter((n) => n && n !== FULL && exists(n));
  const built = [], failed = [], entries = [], base = read(FULL); fs.rmSync(path.join(outDir, 'scenarios'), { recursive: true, force: true });
  for (const n of names) {
    const dir = path.join(outDir, 'scenarios', n), args = [path.join(here, 'build.mjs'), '--scenario', n, '--out', dir, '--base-data', path.join(outDir, 'script-data.js'), '--audio', opt.audio || 'none'];
    if (opt.catalog) args.push('--catalog', opt.catalog);
    const r = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
    if (r.status !== 0) { failed.push(n); fs.rmSync(dir, { recursive: true, force: true }); console.log('FAIL scenario ' + n + ': ' + String(r.stdout || '').split('\n').filter((l) => /^FAIL/.test(l)).join(' · ') + String(r.stderr || '').trim().slice(-300)); continue; }
    if (opt.keepTakes === false) fs.rmSync(path.join(dir, 'narration-takes.json'), { force: true });
    const redo = String(r.stdout || '').split('\n').filter((l) => /^REDO /.test(l)).map((l) => l.slice(5));
    built.push(n); entries.push({ name: n, v: crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, 'script-data.js'))).digest('hex').slice(0, 10), drop: dropped(read(n), base), hidden: hiddenOf(read(n)) });
    console.log('scenario ' + n + ': ' + entries.at(-1).drop.length + ' chapter(s) left out' + (entries.at(-1).hidden.length ? ', ' + entries.at(-1).hidden.length + ' hidden' : '') + (redo.length ? ', voice to make for ' + redo.join(', ') : ''));
  }
  fs.writeFileSync(path.join(outDir, 'scenario.js'), scenarioJs(entries, hiddenOf(base)));
  return { built, failed };
}
/** Rewrites <presenter dir>/scenario.js alone, from the scenarios already built there and the scenario files as they are now:
 *  enough after a change of a "hidden" list (no text changed, nothing to rebuild). Returns the names it lists. */
export function writeSwitch(outDir) {
  const dir = path.join(outDir, 'scenarios'), base = read(FULL), entries = [];
  for (const n of fs.existsSync(dir) ? fs.readdirSync(dir).sort() : []) {
    const data = path.join(dir, n, 'script-data.js'); if (n === FULL || !exists(n) || !fs.existsSync(data)) continue; const sc = read(n);
    entries.push({ name: n, v: crypto.createHash('sha256').update(fs.readFileSync(data)).update(JSON.stringify(hiddenOf(sc))).digest('hex').slice(0, 10), drop: dropped(sc, base), hidden: hiddenOf(sc) });
  }
  fs.writeFileSync(path.join(outDir, 'scenario.js'), scenarioJs(entries, hiddenOf(base))); return entries.map((e) => e.name);
}

// ---------- command line ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, a, b] = process.argv.slice(2), opt = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
  try {
    if (cmd === 'list' || !cmd) {
      for (const n of list()) { const s = summary(n); console.log((s.published ? '● ' : '○ ') + n.padEnd(22) + String(s.chapters).padStart(3) + ' chapitres' + (s.base ? '   base (presenter/script.json)' : '   ' + s.dropped.length + ' retiré(s) · ' + s.hidden.length + ' masqué(s) · texte modifié fr ' + s.changed.fr.length + ', en ' + s.changed.en.length + ' · voix à régénérer ' + s.voiceToRedo.length + '   ' + s.file)); }
      console.log('● = publié en ligne (' + path.relative(path.join(P, '..'), PUBLISHED) + ' : ' + JSON.stringify(published()) + ') · ?scenario=<nom>');
    } else if (cmd === 'status') {
      const n = a || FULL, s = summary(n), v = voiceStatus(n);
      console.log('scénario ' + n + (s.base ? ' (base)' : ' · cloné de ' + (s.clonedFrom || '?')) + ' · ' + s.file + ' · ' + (s.published ? 'publié' : 'non publié'));
      console.log('chapitres : ' + s.chapters + (s.dropped.length ? ' · retirés (' + s.dropped.length + ') : ' + s.dropped.join(' ') : ''));
      console.log('slides masqués (' + s.hidden.length + ') : ' + (s.hidden.join(' ') || '—'));
      console.log('texte modifié  fr (' + s.changed.fr.length + ') : ' + (s.changed.fr.join(' ') || '—')); console.log('               en (' + s.changed.en.length + ') : ' + (s.changed.en.join(' ') || '—'));
      console.log('cues modifiés (' + s.changed.cues.length + ') : ' + (s.changed.cues.join(' ') || '—') + '   (la prise de voix est gardée)');
      console.log('voix reprises de full-track : ' + v.reused + ' prise(s) · prises propres au scénario : ' + v.own.length);
      console.log('voix à régénérer (' + v.redo.length + ') :' + (v.redo.length ? '' : ' aucune')); for (const r of v.redo) console.log('  ' + (r.id + ' ' + r.lang).padEnd(26) + '→ ' + r.file);
    } else if (cmd === 'clone') { clone(a, b); console.log('créé : ' + path.relative(path.join(P, '..'), fileOf(b)) + ' (copie de ' + a + ')'); }
    else if (cmd === 'rename') { rename(a, b); console.log('renommé : ' + a + ' → ' + b); }
    else if (cmd === 'delete') { remove(a); console.log('supprimé : ' + a); }
    else if (cmd === 'hide' || cmd === 'show') { console.log('masqués dans ' + a + ' : ' + (setHidden(a, b, cmd === 'hide').join(' ') || '—')); }
    else if (cmd === 'publish') { console.log('publiés : ' + JSON.stringify(setPublished(process.argv.slice(3).filter((x) => !x.startsWith('--')))) + ' · ensuite : node tools/publish-media.mjs --voice (voix), puis npm run build'); }
    else if (cmd === 'build') { const r = refresh(path.resolve(a), b && !b.startsWith('--') ? b : 'all', { audio: opt('audio', 'none'), catalog: opt('catalog', path.join(P, '../site/deck-catalog.js')) }); console.log('built: ' + (r.built.join(', ') || 'none')); if (r.failed.length) process.exit(1); }
    else { console.error('usage: scenarios.mjs list | status <name> | clone <from> <to> | rename <from> <to> | delete <name> | hide <name> <slide[/chapter]> | show <name> <slide[/chapter]> | publish <name> [<name>] | build <presenter dir> [all|published|a,b]'); process.exit(2); }
  } catch (e) { console.error(String(e.message || e)); process.exit(1); }
}
