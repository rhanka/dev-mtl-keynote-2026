// Tests of the narration scenarios:   node --test review/scenarios.test.mjs
// Pure: they run on a copy of presenter/script.json in a temp folder (SCENARIOS_ROOT); the real files are never written.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Hono } from 'hono';

const here = path.dirname(new URL(import.meta.url).pathname), real = path.join(here, '../presenter'), CLI = path.join(real, 'tools/scenarios.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scenarios-'));
fs.copyFileSync(path.join(real, 'script.json'), path.join(tmp, 'script.json'));
process.env.SCENARIOS_ROOT = tmp;
const SCN = await import('../presenter/tools/scenarios.mjs');
const store = await import('./script-store.mjs');
const { registerScenarioRoutes } = await import('./scenario-routes.mjs');
const before = fs.readFileSync(path.join(real, 'script.json'), 'utf8');
test.after(() => { fs.rmSync(tmp, { recursive: true, force: true }); assert.equal(fs.readFileSync(path.join(real, 'script.json'), 'utf8'), before, 'the real script is untouched'); });

test('full-track is the base: listed first, published by default, never renamed nor deleted', () => {
  assert.deepEqual(SCN.list(), ['full-track']); assert.deepEqual(SCN.published(), ['full-track']);
  assert.equal(SCN.fileOf('full-track'), path.join(tmp, 'script.json'));
  assert.throws(() => SCN.rename('full-track', 'other'), /cannot be renamed/); assert.throws(() => SCN.remove('full-track'), /cannot be deleted/);
});
test('clone: a full readable copy, same chapters, nothing to redo', () => {
  SCN.clone('full-track', 'fast-track');
  const sc = JSON.parse(fs.readFileSync(path.join(tmp, 'scenarios/fast-track.json'), 'utf8')), base = SCN.read('full-track');
  assert.equal(sc.scenario, 'fast-track'); assert.equal(sc.clonedFrom, 'full-track'); assert.deepEqual(sc.chapters, base.chapters);
  assert.deepEqual(SCN.list(), ['full-track', 'fast-track']);
  const s = SCN.summary('fast-track'); assert.equal(s.chapters, base.chapters.length); assert.deepEqual(s.voiceToRedo, []); assert.equal(s.published, false);
  assert.throws(() => SCN.clone('full-track', 'fast-track'), /already exists/);
  for (const bad of ['Fast', 'a b', '../x', 'published', '']) assert.throws(() => SCN.clone('full-track', bad), /scenario name/);
});
test('voice: unchanged chapters reuse the full-track takes, a changed text is listed to redo, an own take clears it', () => {
  const sc = SCN.read('fast-track'), a = sc.chapters[0], b = sc.chapters[1], c = sc.chapters[2];
  a.fr = ['Phrase changée.', ...a.fr.slice(1)]; sc.drop = [b.id]; sc.chapters = sc.chapters.filter((x) => x.id !== c.id); SCN.write('fast-track', sc);
  const d = SCN.diff('fast-track'); assert.deepEqual(d.text.fr, [a.id]); assert.deepEqual(d.text.en, []); assert.deepEqual(d.dropped, [b.id, c.id]);
  let v = SCN.voiceStatus('fast-track'); assert.deepEqual(v.redo.map((r) => r.id + ' ' + r.lang), [a.id + ' fr']); assert.equal(v.own.length, 0); assert.ok(v.reused > 0);
  const dir = SCN.voiceDir('fast-track', 'fr'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, a.id.replace('/', '-') + '.fr.t1.wav'), '');
  v = SCN.voiceStatus('fast-track'); assert.deepEqual(v.redo, []); assert.equal(v.own.length, 1);
  assert.equal(SCN.summary('fast-track').chapters, SCN.read('full-track').chapters.length - 2);
});
test('published: two at most, existing scenarios only; rename and delete keep the list right', () => {
  assert.deepEqual(SCN.setPublished(['full-track', 'fast-track']), ['full-track', 'fast-track']);
  SCN.clone('fast-track', 'third'); assert.throws(() => SCN.setPublished(['full-track', 'fast-track', 'third']), /at most 2/); assert.throws(() => SCN.setPublished(['ghost']), /unknown scenario/);
  SCN.rename('fast-track', 'short-track'); assert.deepEqual(SCN.published(), ['full-track', 'short-track']); assert.ok(!SCN.exists('fast-track'));
  assert.ok(fs.existsSync(SCN.voiceDir('short-track', 'fr')), 'its own takes follow the rename');
  SCN.remove('short-track'); assert.deepEqual(SCN.published(), ['full-track']); SCN.remove('third'); assert.deepEqual(SCN.list(), ['full-track']);
});
test('script-store: the editor API reads and writes the file of each scenario', () => {
  assert.equal(store.scenarioName('Bad Name'), 'full-track'); assert.equal(store.scriptFile(undefined), path.join(tmp, 'script.json'));
  store.cloneScenario('full-track', 'edit-me'); const s = store.readScript('edit-me'); s.chapters[0].en = ['Changed.']; store.writeScript('edit-me', s);
  assert.deepEqual(store.readScript('edit-me').chapters[0].en, ['Changed.']); assert.notDeepEqual(store.readScript('full-track').chapters[0].en, ['Changed.']);
  assert.deepEqual(store.listScenarios().map((x) => x.name), ['full-track', 'edit-me']); assert.throws(() => store.readScript('ghost'), /unknown scenario/);
  store.renameScenario('edit-me', 'edit-2'); store.deleteScenario('edit-2'); assert.deepEqual(store.listScenarios().map((x) => x.name), ['full-track']);
});
test('local routes: list for everyone, clone / rename / delete / publish only with edit', async () => {
  const post = (app, p, body) => app.request(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const ro = new Hono(); registerScenarioRoutes(ro, { edit: false });
  assert.deepEqual((await (await ro.request('/scenarios')).json()).scenarios.map((x) => x.name), ['full-track']); assert.equal((await post(ro, '/scenarios/clone', { from: 'full-track', to: 'x' })).status, 404);
  let changed = 0; const rw = new Hono(); registerScenarioRoutes(rw, { edit: true, onChanged: () => changed++ });
  let j = await (await post(rw, '/scenarios/clone', { from: 'full-track', to: 'fast-track' })).json(); assert.equal(j.name, 'fast-track'); assert.deepEqual(j.scenarios.map((x) => x.name), ['full-track', 'fast-track']);
  assert.equal((await post(rw, '/scenarios/clone', { from: 'full-track', to: 'fast-track' })).status, 409); assert.equal((await post(rw, '/scenarios/rename', { from: 'full-track', to: 'x' })).status, 409);
  j = await (await post(rw, '/scenarios/publish', { names: ['full-track', 'fast-track'] })).json(); assert.deepEqual(j.published, ['full-track', 'fast-track']);
  j = await (await post(rw, '/scenarios/rename', { from: 'fast-track', to: 'quick' })).json(); assert.equal(j.name, 'quick'); assert.deepEqual(j.published, ['full-track', 'quick']);
  j = await (await post(rw, '/scenarios/delete', { name: 'quick' })).json(); assert.deepEqual(j.scenarios.map((x) => x.name), ['full-track']); assert.deepEqual(j.published, ['full-track']);
  assert.equal((await post(rw, '/scenarios/delete', { name: 'full-track' })).status, 409); assert.equal(changed, 4);
});
test('the page switch: ?scenario= picks a listed scenario, anything else is full-track', () => {
  const run = (search) => { const w = {}, written = []; new Function('window', 'location', 'document', SCN.scenarioJs([{ name: 'fast-track', v: 'abc', drop: ['bio/2002'] }]))(w, { search }, { currentScript: { src: 'https://x/presenter/scenario.js?v=1' }, write: (t) => written.push(t) }); w.PRESENTER_SCENARIO.load(); return { ...w.PRESENTER_SCENARIO, written }; };
  let s = run(''); assert.equal(s.name, 'full-track'); assert.equal(s.asked, null); assert.deepEqual(s.drop, []); assert.deepEqual(s.written, []);
  s = run('?lang=en&scenario=fast-track'); assert.equal(s.name, 'fast-track'); assert.deepEqual(s.drop, ['bio/2002']); assert.match(s.written[0], /presenter\/scenarios\/fast-track\/script-data\.js\?v=abc/);
  s = run('?scenario=ghost'); assert.equal(s.name, 'full-track'); assert.equal(s.asked, 'ghost'); assert.deepEqual(s.written, []);
  assert.deepEqual(s.list, ['full-track', 'fast-track']);
});
test('command line: list and status', () => {
  SCN.clone('full-track', 'cli-track'); const sc = SCN.read('cli-track'); sc.chapters[0].fr = ['Autre début.']; SCN.write('cli-track', sc);
  const cli = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env: { ...process.env, SCENARIOS_ROOT: tmp } });
  assert.match(cli('list').stdout, /full-track[\s\S]*cli-track[\s\S]*voix à régénérer 1/);
  const st = cli('status', 'cli-track').stdout; assert.match(st, /voix à régénérer \(1\)/); assert.match(st, new RegExp(sc.chapters[0].id + ' fr'));
  assert.notEqual(cli('status', 'ghost').status, 0); SCN.remove('cli-track');
});
