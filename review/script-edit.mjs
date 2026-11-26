// Routes of the local script editor ("Éditable" mode of the deck page, review/src/editor.js). EDIT=1 only, loopback only:
// review/server.mjs mounts them under /__review/api. Nothing of this is in the published site.
//   GET  /script?scenario=            -> { scenario, rev, chapters: [{ id, fr, en, cues, subsAlt, retake }] }
//   POST /script/save                 { scenario, rev, mode: 'subs' | 'script', docs: { fr?, en? }, shown, dryRun?, confirmed? }
//                                     -> { ok, changes, warnings, confirm, errors, rev, chapters }   (dryRun: nothing is written)
//   POST /script/revert               { scenario, rev, chapter, lang }   removes the alternative subtitles of one chapter
// The script is read and written through review/script-store.mjs only (one file per scenario). Every write adds one line
// per changed chapter to presenter/subs-alt.log.jsonl (before / after), listed by `node presenter/tools/subs-alt.mjs`.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import * as defaultStore from './script-store.mjs';
import { applyDocs, revertSubs } from './src/script-text.js';

const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..');
const T = createRequire(import.meta.url)(path.join(root, 'presenter/src/timing.js'));
const view = (script) => script.chapters.map((c) => ({ id: c.id, fr: c.fr || [], en: c.en || [], cues: c.cues || [], subsAlt: c.subsAlt || null, retake: !!c.retake }));
const revOf = (script) => crypto.createHash('sha256').update(JSON.stringify(script)).digest('hex').slice(0, 12);

/**
 * @param api      the Hono app of /__review/api
 * @param options  { store?: { readScript, writeScript, scenarioName }, logFile?: string, onSaved?: (scenario, changes) => void }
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
    const at = new Date().toISOString(), r = applyDocs(T, script, docs, { mode: b.mode, shown: Array.isArray(b.shown) ? b.shown.map(String) : undefined, now: at });
    const out = { ok: false, changes: r.changes, warnings: r.warnings, confirm: r.confirm, errors: r.errors, rev: revOf(script), retake: r.script.chapters.filter((x) => x.retake).map((x) => x.id) };
    if (r.errors.length) return c.json(out, 422);
    if (b.dryRun || (r.confirm.length && !b.confirmed) || !r.changes.length) return c.json({ ...out, ok: !b.dryRun && !r.changes.length, dryRun: true });
    store.writeScript(scenario, r.script); log(scenario, r.changes, at);
    console.log('script', scenario, b.mode, r.changes.map((x) => x.kind + ' ' + x.chapter + (x.lang ? ' ' + x.lang : '')).join(', '));
    if (options.onSaved) try { options.onSaved(scenario, r.changes); } catch (e) { console.error(e); }
    return c.json({ ...out, ok: true, rev: revOf(r.script), chapters: view(r.script) });
  });
  api.post('/script/revert', async (c) => {
    const b = await c.req.json().catch(() => null); if (!b || !b.chapter || (b.lang !== 'fr' && b.lang !== 'en')) return c.json({ error: 'bad request' }, 400);
    const scenario = name(b.scenario), script = load(scenario); if (!script) return c.json({ error: 'scénario inconnu : ' + scenario }, 404);
    const at = new Date().toISOString(), r = revertSubs(script, String(b.chapter), b.lang, at);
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
