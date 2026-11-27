// Tests of the local script editor's text model and routes:   node --test review/script-edit.test.mjs
// Pure: the real presenter/script.json is read, never written (the routes run on a copy in a temp folder).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Hono } from 'hono';
import * as ST from './src/script-text.js';
import { registerScriptRoutes, alignOther, applyFree } from './script-edit.mjs';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const T = createRequire(import.meta.url)(path.join(root, 'presenter/src/timing.js'));
const SCRIPT = JSON.parse(fs.readFileSync(path.join(root, 'presenter/script.json'), 'utf8'));
const order = SCRIPT.chapters.map((c) => c.id);
const docs = (script, langs = ['fr', 'en']) => Object.fromEntries(langs.map((l) => [l, ST.renderDoc(T, script, order, l).map((s) => ({ id: s.id, text: s.text, refs: s.refs }))]));
const sect = (d, id) => d.find((s) => s.id === id);
const mini = () => ({ version: 1, chapters: [
  { id: 'a/one', fr: ['Bonjour à tous.', 'Voici le harnais du projet.'], en: ['Hello everyone.', 'Here is the harness of the project.'], cues: [{ at: 0, send: { type: 'play' } }, { at: 's1', word: { fr: 'harnais', en: 'harness' }, send: { type: 'station', id: 'harness' } }] },
  { id: 'a/two', fr: ['Deuxième slide.', 'Fin.'], en: ['Second slide.', 'End.'] } ] });
const mOrder = ['a/one', 'a/two'], mDocs = (s, l) => ST.renderDoc(T, s, mOrder, l).map((x) => ({ id: x.id, text: x.text, refs: x.refs }));

test('the whole script renders to text and back without a change, in both languages', () => {
  const r = ST.applyDocs(T, SCRIPT, docs(SCRIPT), { mode: 'script', shown: order });
  assert.deepEqual(r.errors, []); assert.deepEqual(r.confirm, []); assert.deepEqual(r.changes, []);
  assert.deepEqual(r.script, SCRIPT);
  assert.deepEqual(ST.applyDocs(T, SCRIPT, docs(SCRIPT), { mode: 'subs', shown: order }).changes, []);
});
test('text form: § sections, ¶ after each sentence, ◆ at the start or before its word', () => {
  const d = mDocs(mini(), 'fr');
  assert.equal(d[0].text, '◆Bonjour à tous. ¶ Voici le ◆harnais du projet. ¶'); assert.deepEqual(d[0].refs, ['a/one#0', 'a/one#1']);
  assert.deepEqual(ST.parseSection(d[0].text, d[0].refs), { sents: ['Bonjour à tous.', 'Voici le harnais du projet.'], marks: [{ ref: 'a/one#0', i: 0, off: 0 }, { ref: 'a/one#1', i: 1, off: 9 }] });
});
test('subtitles only: alternative text stored aside, script, cues and voice untouched; revert', () => {
  const s = mini(), d = mDocs(s, 'fr'); sect(d, 'a/one').text = '◆Salut. ¶ Voici ¶ le ◆harnais. ¶';
  const r = ST.applyDocs(T, s, { fr: d }, { mode: 'subs', shown: mOrder, now: 'NOW' });
  assert.deepEqual(r.errors, []); const c = r.script.chapters[0];
  assert.deepEqual(c.fr, s.chapters[0].fr); assert.deepEqual(c.cues, s.chapters[0].cues); assert.equal(c.retake, undefined);
  assert.deepEqual(c.subsAlt.fr.lines, ['Salut.', 'Voici', 'le harnais.']); assert.equal(c.subsAlt.fr.at, 'NOW');
  assert.equal(r.changes.length, 1); assert.equal(r.changes[0].kind, 'subs');
  // the editor shows the alternative text again, with its ◆
  const again = ST.renderDoc(T, r.script, mOrder, 'fr')[0]; assert.equal(again.alt, true); assert.equal(again.text, '◆Salut. ¶ Voici ¶ le ◆harnais. ¶'); assert.deepEqual(again.refs, ['a/one#0', 'a/one#1']);
  // the player shows the lines over the span of the voice, the voice timeline is the same
  const cues = T.cues(c, 'fr', 'fr'); assert.deepEqual(cues.map((x) => x.text), ['Salut.', 'Voici', 'le harnais.']);
  assert.deepEqual(T.chapter(c, 'fr').segs, T.chapter(s.chapters[0], 'fr').segs);
  assert.ok(T.vtt([c], 'fr', 'fr').includes('le harnais.'));
  // same text as the script again = no alternative text left
  const same = ST.applyDocs(T, r.script, { fr: mDocs(s, 'fr') }, { mode: 'subs', shown: mOrder }); assert.equal(same.script.chapters[0].subsAlt, undefined);
});
test('apply to the script: sentences cut at ¶, retake flag, the other language must keep the same count', () => {
  const s = mini(), d = mDocs(s, 'fr'); sect(d, 'a/two').text = 'Deuxième slide, réécrit. ¶ Fin. ¶';
  const r = ST.applyDocs(T, s, { fr: d }, { mode: 'script', shown: mOrder });
  assert.deepEqual(r.errors, []); assert.deepEqual(r.script.chapters[1].fr, ['Deuxième slide, réécrit.', 'Fin.']); assert.equal(r.script.chapters[1].retake, true);
  assert.equal(r.script.chapters[0].retake, undefined); assert.deepEqual(r.changes.map((c) => c.kind + ' ' + c.chapter + ' ' + c.lang), ['script a/two fr']);
  sect(d, 'a/two').text = 'Un. ¶ Deux. ¶ Trois. ¶';
  const bad = ST.applyDocs(T, s, { fr: d }, { mode: 'script', shown: mOrder }); assert.match(bad.errors.join('\n'), /a\/two : 3 phrase\(s\) en français, 2 en anglais/);
  const e = mDocs(s, 'en'); sect(e, 'a/two').text = 'One. ¶ Two. ¶ Three. ¶';
  const ok = ST.applyDocs(T, s, { fr: d, en: e }, { mode: 'script', shown: mOrder }); assert.deepEqual(ok.errors, []); assert.equal(ok.script.chapters[1].en.length, 3);
});
test('¶ added or removed freely: the other language follows (a removed ¶ joins the same sentences, a new ¶ cuts at the same share)', () => {
  const was = ['Un deux trois.', 'Quatre cinq, six sept.', 'Huit.'], other = ['One two three.', 'Four five, six seven.', 'Eight.'];
  assert.deepEqual(alignOther(was, ['Un deux trois. Quatre cinq, six sept.', 'Huit.'], other), ['One two three. Four five, six seven.', 'Eight.']); // ¶ removed
  assert.deepEqual(alignOther(was, ['Un deux trois.', 'Quatre cinq,', 'six sept.', 'Huit.'], other), ['One two three.', 'Four five,', 'six seven.', 'Eight.']); // ¶ added
  assert.deepEqual(alignOther(was, ['Un deux trois. Quatre cinq, six sept. Huit.'], other), [other.join(' ')]);
  assert.equal(alignOther(['Un.'], ['Un', 'deux', 'trois'], ['One.']), null); // not enough words to cut
  // through a save: a ¶ removed in French, then one added; the cue of the second sentence follows in both languages
  const s = mini(), d = mDocs(s, 'fr'); sect(d, 'a/one').text = '◆Bonjour à tous. Voici le ◆harnais du projet. ¶';
  const r = applyFree(T, s, { fr: d }, { mode: 'script', shown: mOrder }); assert.deepEqual(r.errors, []);
  assert.deepEqual(r.script.chapters[0].fr, ['Bonjour à tous. Voici le harnais du projet.']); assert.deepEqual(r.script.chapters[0].en, ['Hello everyone. Here is the harness of the project.']);
  const q = r.script.chapters[0].cues[1]; assert.equal(q.at, 's0'); assert.equal(q.word.fr, 'harnais'); assert.equal(q.word.en, 'harness'); assert.equal(r.script.chapters[0].retake, true);
  assert.deepEqual(r.changes.map((c) => c.kind + (c.lang ? ' ' + c.lang : '')).sort(), ['cues', 'script en', 'script fr']); assert.match(r.warnings.join('\n'), /a\/one : le texte anglais est recoupé/);
  const d2 = mDocs(s, 'fr'); sect(d2, 'a/one').text = '◆Bonjour à tous. ¶ Voici ¶ le ◆harnais du projet. ¶';
  const r2 = applyFree(T, s, { fr: d2 }, { mode: 'script', shown: mOrder }); assert.deepEqual(r2.errors, []); assert.equal(r2.script.chapters[0].fr.length, 3); assert.equal(r2.script.chapters[0].en.length, 3);
  assert.equal(r2.script.chapters[0].en[0], 'Hello everyone.'); assert.equal(r2.script.chapters[0].en.join(' '), s.chapters[0].en.join(' '));
  const q2 = r2.script.chapters[0].cues[1]; assert.equal(q2.at, 's2'); assert.equal(q2.word.fr, 'harnais'); assert.ok(T.wordShare(r2.script.chapters[0].en[2], q2.word.en) != null);
  // the result is a script the plain check accepts as it is
  assert.deepEqual(ST.applyDocs(T, r2.script, { fr: mDocs(r2.script, 'fr'), en: mDocs(r2.script, 'en') }, { mode: 'script', shown: mOrder }).errors, []);
  // both languages in the save with different counts: still refused; subtitles only: no constraint on the number of ¶
  assert.match(applyFree(T, s, { fr: d2, en: mDocs(s, 'en') }, { mode: 'script', shown: mOrder }).errors.join('\n'), /3 phrase\(s\) en français, 2 en anglais/);
  assert.deepEqual(applyFree(T, s, { fr: d2 }, { mode: 'subs', shown: mOrder }).errors, []);
});
test('a moved ◆ recomputes its cue (sentence and word); a removed one asks for a yes; a typed one is bound or refused', () => {
  const s = mini(), d = mDocs(s, 'fr'); sect(d, 'a/one').text = '◆Bonjour à ◆tous. ¶ Voici le harnais du projet. ¶';
  const r = ST.applyDocs(T, s, { fr: d }, { mode: 'script', shown: mOrder }); assert.deepEqual(r.errors, []);
  const q = r.script.chapters[0].cues[1]; assert.equal(q.at, 's0'); assert.equal(q.word.fr, 'tous'); assert.equal(q.word.en, 'Hello'); assert.deepEqual(q.send, { type: 'station', id: 'harness' });
  assert.deepEqual(r.script.chapters[0].cues[0], s.chapters[0].cues[0]); assert.equal(r.script.chapters[0].retake, undefined);
  assert.deepEqual(r.changes.map((c) => c.kind), ['cues']);
  const d2 = mDocs(s, 'fr'); sect(d2, 'a/one').text = '◆Bonjour à tous. ¶ Voici le harnais du projet. ¶'; sect(d2, 'a/one').refs = ['a/one#0'];
  const r2 = ST.applyDocs(T, s, { fr: d2 }, { mode: 'script', shown: mOrder }); assert.match(r2.confirm.join('\n'), /action supprimée.*station harness/); assert.equal(r2.script.chapters[0].cues.length, 1);
  const d3 = mDocs(s, 'fr'); sect(d3, 'a/one').refs = ['a/one#0', null]; // the second ◆ was typed by hand: bound to the action that is missing
  assert.deepEqual(ST.applyDocs(T, s, { fr: d3 }, { mode: 'script', shown: mOrder }).changes, []);
  const d4 = mDocs(s, 'fr'); sect(d4, 'a/two').text += ' ◆'; sect(d4, 'a/two').refs = [null];
  assert.match(ST.applyDocs(T, s, { fr: d4 }, { mode: 'script', shown: mOrder }).errors.join('\n'), /◆ orphelin/);
});
test('both languages saved with different ◆ (one text lost two of them): no exception, the actions are kept, a note says so', () => {
  // the request that made /script/save answer 500 (TypeError in applyDocs): FR holds 1 ◆, EN holds 3 and an empty passage « ¶ ¶ »
  const seg = { id: 'usine/seg', fr: ['Il nous reste donc deux segments.', 'D’un côté, l’IT et ses cœurs applicatifs.', 'De l’autre, l’autonomie du métier.', 'Et pour le mener, il faut parler de connaissance.'], en: ['So we are left with two segments.', 'On one side, IT and its application cores.', 'On the other, business autonomy.', 'And to carry it out, we need to talk about knowledge.'],
    cues: [{ at: 0, send: { type: 'station', id: '', view: 'seg' } }, { at: 's1', send: { type: 'station', id: 'harness', view: 'seg' } }, { at: 's2', send: { type: 'station', id: '', view: 'seg' } }],
    subsAlt: { fr: { lines: ['Il nous faudra réaligner les deux car la fracture va venir rapidement', 'Et pour le mener, il faut parler de connaissance - modélisation des données, modélisation des processus.'], text: 'x', refs: [], at: 'x' }, en: { lines: ['So we are left with two segments.', 'And to carry it out, we need to talk about knowledge.'], text: 'x', refs: [], at: 'x' } } };
  const s = { version: 1, chapters: [seg, { id: 'a/two', fr: ['Fin.'], en: ['End.'] }] };
  const sent = { fr: [{ id: 'usine/seg', text: '◆ Il nous faudra réaligner les deux car la fracture va venir rapidement ¶ Et pour le mener, il faut parler de connaissance - modélisation des données, modélisation des processus. ¶ ', refs: ['usine/seg#0'] }],
    en: [{ id: 'usine/seg', text: '◆So we are left with two segments. ¶ ¶◆◆ And to carry it out, we need to talk about knowledge. ¶ ', refs: ['usine/seg#0', 'usine/seg#1', 'usine/seg#2'] }] };
  const r = applyFree(T, s, sent, { mode: 'script', shown: ['usine/seg'] }); assert.deepEqual(r.errors, []); assert.deepEqual(r.confirm, []);
  const c = r.script.chapters[0]; assert.equal(c.fr.length, 2); assert.equal(c.en.length, 2); assert.equal(c.cues.length, 3); assert.deepEqual(c.cues.map((q) => q.send.id), ['', 'harness', '']);
  assert.ok(c.cues.every((q) => { const m = /^s(\d+)/.exec(String(q.at)); return !m || +m[1] < 2; }), 'every action is in a sentence that exists');
  assert.ok(r.warnings.some((w) => /usine\/seg : le français et l’anglais n’ont pas les mêmes ◆/.test(w)));
  // the other order of loss (EN lost them, FR kept them), and a ◆ gone from BOTH texts still asks for a yes
  const r2 = applyFree(T, s, { fr: [{ ...sent.en[0], text: sent.fr[0].text.replace(' ¶ Et', ' ¶ ◆◆ Et') }], en: [{ ...sent.fr[0], text: '◆So we are left with two segments. ¶ And to carry it out, we need to talk about knowledge. ¶ ' }] }, { mode: 'script', shown: ['usine/seg'] });
  assert.deepEqual(r2.errors, []); assert.equal(r2.script.chapters[0].cues.length, 3);
  const r3 = applyFree(T, s, { fr: sent.fr, en: [{ ...sent.fr[0], text: '◆So we are left with two segments. ¶ And to carry it out, we need to talk about knowledge. ¶ ' }] }, { mode: 'script', shown: ['usine/seg'] });
  assert.deepEqual(r3.errors, []); assert.equal(r3.script.chapters[0].cues.length, 1); assert.ok(r3.confirm.some((x) => /action supprimée/.test(x)));
});
test('a moved § changes the chapter of the sentences (warning); a removed § is refused in subtitles, asks for a yes in script', () => {
  const s = mini(), mv = (l, a, b) => { const d = mDocs(s, l); d[0].text = a; d[1].text = b; return d; };
  const r = ST.applyDocs(T, s, { fr: mv('fr', '◆Bonjour à tous. ¶', 'Voici le ◆harnais du projet. ¶ Deuxième slide. ¶ Fin. ¶'), en: mv('en', '◆Hello everyone. ¶', 'Here is the ◆harness of the project. ¶ Second slide. ¶ End. ¶') }, { mode: 'script', shown: mOrder });
  assert.deepEqual(r.errors, []); assert.match(r.warnings.join('\n'), /§ déplacé \(fr\) : des phrases passent de a\/one à a\/two/);
  assert.deepEqual(r.script.chapters[0].fr, ['Bonjour à tous.']); assert.equal(r.script.chapters[1].fr.length, 3);
  assert.equal(r.script.chapters[0].cues.length, 1); assert.equal(r.script.chapters[1].cues[0].at, 's0'); assert.equal(r.script.chapters[1].cues[0].word.fr, 'harnais'); // the action followed its ◆
  assert.ok(r.script.chapters[0].retake && r.script.chapters[1].retake);
  const gone = [{ id: 'a/one', text: mDocs(s, 'fr')[0].text + ' Deuxième slide. ¶ Fin. ¶', refs: ['a/one#0', 'a/one#1'] }];
  assert.match(ST.applyDocs(T, s, { fr: gone }, { mode: 'subs', shown: mOrder }).errors.join('\n'), /§ supprimé \(a\/two\)/);
  const g = ST.applyDocs(T, s, { fr: gone }, { mode: 'script', shown: mOrder }); assert.match(g.confirm.join('\n'), /§ supprimé \(fr\) : a\/two/);
});
test('routes: dry run writes nothing, a save writes the store and the journal, a text sent after the file changed is applied onto it', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'script-edit-')), file = path.join(dir, 'script.json'), logFile = path.join(dir, 'log.jsonl'); fs.writeFileSync(file, JSON.stringify(mini()));
  const store = { readScript: () => JSON.parse(fs.readFileSync(file, 'utf8')), writeScript: (n, d) => fs.writeFileSync(file, JSON.stringify(d)), scenarioName: () => 'full-track' };
  const api = new Hono(); let saved = 0; registerScriptRoutes(api, { store, logFile, onSaved: () => saved++ });
  const post = async (p, b) => { const r = await api.fetch(new Request('http://x' + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })); return { status: r.status, ...(await r.json()) }; };
  const got = await (await api.fetch(new Request('http://x/script?scenario=full-track'))).json(); assert.equal(got.chapters.length, 2);
  const d = mDocs(mini(), 'fr'); d[1].text = 'Deuxième slide, plus simple. ¶ Fin. ¶'; const body = { scenario: 'full-track', rev: got.rev, mode: 'subs', docs: { fr: d }, shown: mOrder };
  const dry = await post('/script/save', { ...body, dryRun: true }); assert.equal(dry.changes.length, 1); assert.equal(fs.existsSync(logFile), false); assert.deepEqual(store.readScript(), mini());
  const ok = await post('/script/save', body); assert.equal(ok.ok, true); assert.equal(saved, 1); assert.deepEqual(store.readScript().chapters[1].subsAlt.fr.lines, ['Deuxième slide, plus simple.', 'Fin.']);
  const line = JSON.parse(fs.readFileSync(logFile, 'utf8').trim()); assert.equal(line.chapter, 'a/two'); assert.equal(line.kind, 'subs'); assert.deepEqual(line.before.script, ['Deuxième slide.', 'Fin.']);
  const d2 = mDocs(mini(), 'fr'); d2[0].text = d2[0].text.replace(/\S+/, 'Autre'); const late = await post('/script/save', { ...body, docs: { fr: [d2[0]] }, shown: [d2[0].id] }); // sent with the revision of the first load
  assert.equal(late.ok, true); assert.notEqual(late.rev, ok.rev); assert.deepEqual(store.readScript().chapters[1].subsAlt.fr.lines, ['Deuxième slide, plus simple.', 'Fin.']);
  // a save that throws: the answer is JSON with the reason, and the request is kept aside for the diagnosis
  const errFile = path.join(dir, 'save-error.json'), bad = new Hono(); registerScriptRoutes(bad, { store: { ...store, writeScript: () => { throw new Error('disque plein'); } }, logFile, errFile });
  const br = await bad.fetch(new Request('http://x/script/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, docs: { fr: [{ ...d2[0], text: d2[0].text.replace(/\S+/, 'Encore') }] }, shown: [d2[0].id] }) })), bj = await br.json();
  assert.equal(br.status, 500); assert.match(bj.error, /disque plein/); const kept = JSON.parse(fs.readFileSync(errFile, 'utf8')); assert.match(kept.stack, /disque plein/); assert.equal(kept.request.mode, 'subs');
  fs.rmSync(dir, { recursive: true, force: true });
});
