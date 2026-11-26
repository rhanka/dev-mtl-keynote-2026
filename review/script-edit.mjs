// Routes of the local script editor ("Éditable" mode of the deck page, review/src/editor.js). EDIT=1 only, loopback only:
// review/server.mjs mounts them under /__review/api. Nothing of this is in the published site.
//   GET  /script?scenario=            -> { scenario, rev, chapters: [{ id, fr, en, cues, subsAlt, retake }] }
//   POST /script/save                 { scenario, rev, mode: 'subs' | 'script', docs: { fr?, en? }, shown, dryRun?, confirmed? }
//                                     mode 'script' with one language: a ¶ added or removed there cuts the other language the same way
//                                     -> { ok, changes, warnings, confirm, errors, rev, chapters }   (dryRun: nothing is written)
//   POST /script/revert               { scenario, chapter }   the chapter goes back to its committed original: sentences (both languages)
//                                     and cues as in HEAD, no alternative subtitles, no retake flag. { lang: 'fr' | 'en' } only
//                                     removes the alternative subtitles of that language (older clients).
// The script is read and written through review/script-store.mjs only (one file per scenario). Every write adds one line
// per changed chapter to presenter/subs-alt.log.jsonl (before / after), listed by `node presenter/tools/subs-alt.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import * as defaultStore from './script-store.mjs';
import { applyDocs, revertSubs } from './src/script-text.js';

const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..');
const T = createRequire(import.meta.url)(path.join(root, 'presenter/src/timing.js'));
const view = (script) => script.chapters.map((c) => ({ id: c.id, fr: c.fr || [], en: c.en || [], cues: c.cues || [], subsAlt: c.subsAlt || null, retake: !!c.retake }));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** The script of a scenario as committed (git HEAD); a scenario that was never committed falls back to the committed base. → script | null */
export function committedScript(scenario) {
  const show = (file) => { try { return JSON.parse(execFileSync('git', ['show', 'HEAD:' + path.relative(root, file)], { cwd: root, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch (e) { return null; } };
  let own = null; try { own = show(defaultStore.scriptFile(scenario)); } catch (e) { own = null; }
  return own || show(path.join(root, 'presenter/script.json'));
}
/**
 * One chapter back to its original: no alternative subtitles; when `original` holds the chapter, its sentences (fr, en), cues and
 * retake flag are restored from it. The input is left alone. → { script, changes: [{ kind: 'revert', chapter, lang?, before, after }] }
 */
export function revertChapter(script0, original, chapter, now) {
  const script = JSON.parse(JSON.stringify(script0)), c = script.chapters.find((x) => x.id === chapter), changes = []; if (!c) return { script, changes };
  const o = original && (original.chapters || []).find((x) => x.id === chapter);
  for (const l of ['fr', 'en']) if (c.subsAlt && c.subsAlt[l]) changes.push({ kind: 'revert', chapter, lang: l, before: { subs: c.subsAlt[l].lines }, after: { subs: null }, at: now });
  delete c.subsAlt;
  if (o) {
    for (const l of ['fr', 'en']) if (!same(c[l] || [], o[l] || [])) { changes.push({ kind: 'revert', chapter, lang: l, before: { script: c[l] || [] }, after: { script: o[l] || [] }, at: now }); c[l] = JSON.parse(JSON.stringify(o[l] || [])); }
    if (!same(c.cues || [], o.cues || [])) { changes.push({ kind: 'revert', chapter, before: { cues: c.cues || [] }, after: { cues: o.cues || [] }, at: now }); if (o.cues) c.cues = JSON.parse(JSON.stringify(o.cues)); else delete c.cues; }
    if (!!c.retake !== !!o.retake) { changes.push({ kind: 'revert', chapter, before: { retake: !!c.retake }, after: { retake: !!o.retake }, at: now }); if (o.retake) c.retake = true; else delete c.retake; }
  }
  return { script, changes };
}
const tidy = (t) => String(t).replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');
/**
 * The sentences of the OTHER language cut like the edited one, when a ¶ was added or removed in one language only.
 *   was / now: the sentences of the edited language before and after;   other: the sentences of the other language (cut like `was`).
 * A ¶ that was already there keeps the cut the other language had; a removed ¶ joins the same two sentences; a new ¶ cuts the other
 * language at the same share of its sentence, on a word boundary (after a punctuation mark when one is near). → sentences | null
 */
export function alignOther(was, now, other) {
  if (now.length === other.length) return other.slice();
  const words = []; other.forEach((t, j) => { const w = tidy(t).split(' ').filter(Boolean); w.forEach((x, k) => words.push({ w: x, last: k === w.length - 1 ? j : -1 })); });
  if (!now.length || words.length < now.length) return null;
  const size = (t) => t.replace(/\s/g, '').length, flat = (a) => a.join('').replace(/\s/g, '');
  const share = (a) => { const all = a.reduce((n, t) => n + size(t), 0) || 1; let c = 0; return a.map((t) => (c += size(t)) / all); }; // where each sentence ends, 0..1
  const fw = share(was), fn = share(now), fo = was.length === other.length ? share(other) : null, wc = share(words.map((x) => x.w));
  const cuts = []; // index of the last word of each new sentence but the last one
  for (let b = 0; b < now.length - 1; b++) {
    const lo = (cuts.length ? cuts[cuts.length - 1] : -1) + 1, hi = words.length - (now.length - b); let k = -1;
    // a ¶ that was already there: same text before it, or same text after it
    const head = flat(now.slice(0, b + 1)), tail = flat(now.slice(b + 1)), j = fo ? was.findIndex((_, x) => x < was.length - 1 && (flat(was.slice(0, x + 1)) === head || flat(was.slice(x + 1)) === tail)) : -1;
    if (j >= 0) k = words.findIndex((x) => x.last === j);
    if (k < lo || k > hi) { // a new ¶: the same share of the same sentence, then the nearest word boundary
      let f = fn[b]; if (fo) { let x = fw.findIndex((v) => v >= f); if (x < 0) x = fw.length - 1; const a0 = x ? fw[x - 1] : 0, o0 = x ? fo[x - 1] : 0; f = o0 + (fw[x] > a0 ? (f - a0) / (fw[x] - a0) : 1) * (fo[x] - o0); }
      let best = Infinity; for (let x = lo; x <= hi; x++) { const d = Math.abs(wc[x] - f) - (/[,;:.!?…»)]$/.test(words[x].w) ? 0.02 : 0); if (d < best) { best = d; k = x; } }
    }
    cuts.push(k);
  }
  const out = []; let from = 0; cuts.concat(words.length - 1).forEach((k) => { out.push(words.slice(from, k + 1).map((x) => x.w).join(' ')); from = k + 1; });
  return out;
}
const COUNT = /^(.+) : \d+ phrase\(s\) en français, \d+ en anglais/;
/**
 * applyDocs, with free ¶: when the save holds ONE language and its ¶ no longer match the other language's count (a ¶ was added
 * or removed), the other language is cut the same way (alignOther) instead of refusing the save; a note says so.
 * Both languages in the save with different counts are still refused. Same result shape as applyDocs.
 */
export function applyFree(T, script0, docs, opt) {
  const r = applyDocs(T, script0, docs, opt), given = ['fr', 'en'].filter((l) => docs[l]);
  if (opt.mode !== 'script' || given.length !== 1 || !r.errors.some((e) => COUNT.test(e))) return r;
  const l = given[0], o = l === 'fr' ? 'en' : 'fr', ids = r.errors.map((e) => (COUNT.exec(e) || [])[1]).filter(Boolean), errors = r.errors.filter((e) => !COUNT.test(e));
  const was = Object.fromEntries(script0.chapters.map((c) => [c.id, c])), changes = r.changes.slice(), warnings = r.warnings.slice();
  for (const id of ids) {
    const c = r.script.chapters.find((x) => x.id === id), b = was[id] || { fr: [], en: [] }, n = (c[l] || []).length, cut = (c[o] || []).length ? alignOther(b[l] || [], c[l] || [], c[o]) : null;
    if (!cut) { errors.push(id + ' : ' + n + ' passage(s) en ' + (l === 'fr' ? 'français' : 'anglais') + ', et l’autre langue ne peut pas être recoupée de la même façon — alignez-la à la main (bouton « Côte à côte »)'); continue; }
    changes.push({ kind: 'script', chapter: id, lang: o, before: { script: c[o] }, after: { script: cut } }); c[o] = cut; c.retake = true;
    warnings.push(id + ' : le texte ' + (o === 'fr' ? 'français' : 'anglais') + ' est recoupé de la même façon (' + n + ' passage(s)) — à relire avec « Côte à côte »');
    for (const q of c.cues || []) { // what applyDocs checks on a chapter whose counts match: every cue in a sentence, its word in that sentence
      const m = /^s(\d+)/.exec(String(q.at)), i = m ? +m[1] : -1; if (m && i >= n) { errors.push(id + ' : un ◆ pointe après la dernière phrase'); continue; }
      if (q.word == null || !m) continue;
      // the word the cue had in the other language is kept when it is in the sentence the cue now belongs to
      const rest = (x) => { const y = { ...x }; delete y.at; delete y.word; return JSON.stringify(y); }, q0 = (b.cues || []).find((x) => x.word != null && rest(x) === rest(q)), w0 = q0 ? (typeof q0.word === 'string' ? q0.word : q0.word[o]) : null;
      if (w0 && typeof q.word !== 'string' && T.wordShare(cut[i], w0) != null) q.word = { ...q.word, [o]: w0 };
      const w = typeof q.word === 'string' ? q.word : q.word[o];
      if (!w || T.wordShare(cut[i], w) == null) { const first = cut[i].split(/[^\p{L}\p{N}]+/u).filter(Boolean)[0]; if (first) q.word = { ...(typeof q.word === 'string' ? { fr: q.word, en: q.word } : q.word), [o]: first }; }
      for (const x of ['fr', 'en']) { const wx = typeof q.word === 'string' ? q.word : q.word[x]; if (!wx || T.wordShare((c[x] || [])[i] || '', wx) == null) errors.push(id + ' ' + x + ' : un ◆ n’a pas de mot dans la phrase ' + (i + 1) + ' — placez-le aussi dans le texte ' + (x === 'fr' ? 'français' : 'anglais')); }
    }
    const k = changes.findIndex((x) => x.kind === 'cues' && x.chapter === id); if (k >= 0) changes[k] = { ...changes[k], after: { cues: JSON.parse(JSON.stringify(c.cues || [])) } };
  }
  return { ...r, changes, warnings: [...new Set(warnings)], errors: [...new Set(errors)] };
}
const revOf = (script) => crypto.createHash('sha256').update(JSON.stringify(script)).digest('hex').slice(0, 12);

/**
 * @param api      the Hono app of /__review/api
 * @param options  { store?: { readScript, writeScript, scenarioName }, logFile?: string, onSaved?: (scenario, changes) => void,
 *                   original?: (scenario) => script | null   the committed script (default: git HEAD) }
 */
export function registerScriptRoutes(api, options = {}) {
  const store = options.store || defaultStore, logFile = options.logFile || path.join(root, 'presenter/subs-alt.log.jsonl');
  const name = (s) => (store.scenarioName ? store.scenarioName(s) : defaultStore.scenarioName(s));
  const log = (scenario, changes, at) => { if (changes.length) fs.appendFileSync(logFile, changes.map((c) => JSON.stringify({ at, scenario, ...c })).join('\n') + '\n'); };
  const load = (scenario) => { try { return store.readScript(scenario); } catch (e) { return null; } };
  api.get('/script', (c) => {
    const scenario = name(c.req.query('scenario')), script = load(scenario); if (!script) return c.json({ error: 'scénario inconnu : ' + scenario }, 404);
    return c.json({ scenario, rev: revOf(script), chapters: view(script) });
  });
  api.post('/script/save', async (c) => {
    const b = await c.req.json().catch(() => null); if (!b || !b.docs || (b.mode !== 'subs' && b.mode !== 'script')) return c.json({ error: 'bad request' }, 400);
    const scenario = name(b.scenario), script = load(scenario); if (!script) return c.json({ error: 'scénario inconnu : ' + scenario }, 404);
    if (b.rev && b.rev !== revOf(script)) return c.json({ error: 'Le script a changé sur le disque depuis l’ouverture de l’éditeur : rechargez le texte (bouton ↻), vos changements non enregistrés seront à refaire.', stale: true }, 409);
    const docs = {}; for (const l of ['fr', 'en']) if (Array.isArray(b.docs[l])) docs[l] = b.docs[l].map((s) => ({ id: String(s.id), text: String(s.text || ''), refs: Array.isArray(s.refs) ? s.refs.map((r) => (r ? String(r) : null)) : [] }));
    const at = new Date().toISOString(), r = applyFree(T, script, docs, { mode: b.mode, shown: Array.isArray(b.shown) ? b.shown.map(String) : undefined, now: at });
    r.errors = r.errors.map((e) => e.split('« Appliquer au script »').join('« Remplacer la narration »')); // the name the button has now
    const out = { ok: false, changes: r.changes, warnings: r.warnings, confirm: r.confirm, errors: r.errors, rev: revOf(script), retake: r.script.chapters.filter((x) => x.retake).map((x) => x.id) };
    if (r.errors.length) return c.json(out, 422);
    if (b.dryRun || (r.confirm.length && !b.confirmed) || !r.changes.length) return c.json({ ...out, ok: !b.dryRun && !r.changes.length, dryRun: true });
    store.writeScript(scenario, r.script); log(scenario, r.changes, at);
    console.log('script', scenario, b.mode, r.changes.map((x) => x.kind + ' ' + x.chapter + (x.lang ? ' ' + x.lang : '')).join(', '));
    if (options.onSaved) try { options.onSaved(scenario, r.changes); } catch (e) { console.error(e); }
    return c.json({ ...out, ok: true, rev: revOf(r.script), chapters: view(r.script) });
  });
  api.post('/script/revert', async (c) => {
    const b = await c.req.json().catch(() => null); if (!b || !b.chapter) return c.json({ error: 'bad request' }, 400);
    const scenario = name(b.scenario), script = load(scenario); if (!script) return c.json({ error: 'scénario inconnu : ' + scenario }, 404);
    const at = new Date().toISOString(), one = b.lang === 'fr' || b.lang === 'en';
    const r = one ? revertSubs(script, String(b.chapter), b.lang, at) : revertChapter(script, (options.original || committedScript)(scenario), String(b.chapter), at);
    if (r.changes.length) { store.writeScript(scenario, r.script); log(scenario, r.changes, at); if (options.onSaved) try { options.onSaved(scenario, r.changes); } catch (e) { console.error(e); } }
    return c.json({ ok: true, changes: r.changes, rev: revOf(r.script), chapters: view(r.script) });
  });
}

/**
 * Rebuilds the local presenter after a save, aside, then swaps it in: the deck page keeps a complete presenter meanwhile and a
 * reload shows the saved text. One build at a time, the last request wins; it waits for the machine-wide build lock when there is one.
 * → schedule()
 */
export function presenterRebuilder({ out, catalog, audio }) {
  let running = false, again = false;
  const run = () => {
    if (running) { again = true; return; } running = true; again = false;
    const next = out + '.next', tool = path.join(root, 'presenter/tools/build.mjs'), lock = path.join(root, '.h2a/check.lock');
    const args = [tool, '--out', next, '--catalog', catalog, '--audio', audio()], viaLock = fs.existsSync(lock);
    const p = spawn(viaLock ? 'flock' : process.execPath, viaLock ? [lock, process.execPath, ...args] : args, { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
    p.on('error', (e) => { running = false; console.log('presenter rebuild failed: ' + e.message); });
    p.on('exit', (code) => {
      running = false;
      if (code === 0) { const old = out + '.old'; fs.rmSync(old, { recursive: true, force: true }); if (fs.existsSync(out)) fs.renameSync(out, old); fs.renameSync(next, out); fs.rmSync(old, { recursive: true, force: true }); console.log('presenter rebuilt after a script edit'); }
      else { fs.rmSync(next, { recursive: true, force: true }); console.log('presenter rebuild failed (' + code + '): the page keeps the previous build until the script is fixed'); }
      if (again) run();
    });
  };
  let timer = null; return () => { clearTimeout(timer); timer = setTimeout(run, 1500); };
}
