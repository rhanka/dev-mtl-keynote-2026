// End-to-end check of the local script editor ("Éditable" mode) in a headless Chromium, against the running local server.
//   PLAYWRIGHT_CORE=<path to playwright-core> node review/e2e-editor.mjs [--base <url>] [--shot <png>]
// The page is the real local deck; the editor's routes (/__review/api/script...) are answered in this process by the same
// route module (review/script-edit.mjs) over a COPY of presenter/script.json in a temp folder: the real script, the journal
// and the local presenter build are never written. Works whether or not the running server already has the routes.
// The automatic translation (phase 10) talks to a stand-in llm-mesh gateway started here on a free port, given to the route
// module (review/translate.mjs) through LLM_MESH_URL like the real one; the phases before it run with the translation off.
// The page loads the editor bundle the server serves from review/dist: run `node review/build.mjs` first when the source changed.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
import { Hono } from 'hono';
import { registerScriptRoutes } from './script-edit.mjs';
import { registerTranslateRoutes, DOWN } from './translate.mjs';

const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..');
let running = 'http://127.0.0.1:8790/'; try { running = JSON.parse(fs.readFileSync(path.join(here, '.server.json'), 'utf8')).url || running; } catch (e) { /* default */ }
const arg = (n, d) => (process.argv.indexOf('--' + n) > 0 ? process.argv[process.argv.indexOf('--' + n) + 1] : d);
const base = arg('base', running).replace(/\/?$/, '/'), shot = arg('shot', '');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || path.join(root, 'node_modules/playwright-core'));
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
let failed = 0; const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) failed++; };

// ---- the routes, over a copy of the script
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'e2e-editor-')), file = path.join(tmp, 'script.json'), logFile = path.join(tmp, 'subs-alt.log.jsonl');
fs.copyFileSync(path.join(root, 'presenter/script.json'), file);
const disk = () => JSON.parse(fs.readFileSync(file, 'utf8')), chapter = (id) => disk().chapters.find((c) => c.id === id), ORIGINAL = disk();
const store = { readScript: disk, writeScript: (n, d) => fs.writeFileSync(file, JSON.stringify(d, null, 1) + '\n'), scenarioName: () => 'full-track' };
const api = new Hono(); registerScriptRoutes(api, { store, logFile });
// ---- the translation route (phase 10), against a stand-in llm-mesh gateway (GET /v1/models, POST /v1/chat/completions)
const gw = { posts: [], srv: null };
gw.srv = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c); const b = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : null, json = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/v1/models') return json({ data: [{ id: 'gemini-4-hydrogen-high' }, { id: 'claude-haiku-5-low' }] });
  const user = b.messages[b.messages.length - 1].content, passage = user.split('\n').pop(), to = /into English/.test(user) ? 'EN' : 'FR'; gw.posts.push({ model: b.model, user, passage });
  json({ model: b.model, choices: [{ message: { content: '⟦' + to + '⟧ ' + passage } }] }); // the "translation": the passage, tagged (its ◆ kept)
});
await new Promise((r) => gw.srv.listen(0, '127.0.0.1', r));
registerTranslateRoutes(api, { env: { LLM_MESH_URL: 'http://127.0.0.1:' + gw.srv.address().port }, store }); // the stub, through the same env as the real gateway
let trCalls = 0;
// ---- the scenario routes, as a stub that only keeps names (the real files are never written): the editor forks full-track on the first change
const SCN = { list: ['full-track'], calls: [] }, scnState = () => ({ scenarios: SCN.list.map((name) => ({ name, base: name === 'full-track', published: name === 'full-track', dropped: [], hidden: [], voiceToRedo: [] })), published: ['full-track'], edit: true });
const scnApi = new Hono(); scnApi.get('/scenarios', (c) => c.json(scnState()));
scnApi.post('/scenarios/:act', async (c) => { const b = await c.req.json(), act = c.req.param('act'); SCN.calls.push({ act, ...b });
  if (act === 'clone') { if (SCN.list.includes(b.to)) return c.json({ error: 'scenario already exists: ' + b.to }, 409); SCN.list.push(b.to); return c.json({ ok: true, name: b.to, ...scnState() }); }
  if (act === 'rename') { if (b.from === 'full-track' || SCN.list.includes(b.to)) return c.json({ error: 'refused' }, 409); SCN.list = SCN.list.map((n) => (n === b.from ? b.to : n)); return c.json({ ok: true, name: b.to, ...scnState() }); }
  return c.json({ error: 'not in this test' }, 409); });
const realBefore = fs.readFileSync(path.join(root, 'presenter/script.json'), 'utf8');

const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] }); const errors = [];
// autoSave: the automatic save of the editor; off for the checks of the save made by hand (icon), on for its own checks (11).
async function open(autoTranslate = false, autoSave = false) {
  const p = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
  await p.addInitScript((on) => { try { localStorage.setItem('ed-autotr', on ? '1' : '0'); } catch (e) { /* no storage */ } }, autoTranslate); // the editor's own switch
  p.on('pageerror', (e) => errors.push(String(e))); p.on('dialog', (d) => d.accept());
  await p.route(/\/__review\/api\/(script|translate)(\/|\?|$)/, async (route) => {
    const rq = route.request(), u = new URL(rq.url()); if (/\/translate$/.test(u.pathname)) trCalls++;
    const r = await api.fetch(new Request('http://local' + u.pathname.replace('/__review/api', '') + u.search, { method: rq.method(), headers: { 'content-type': 'application/json' }, body: rq.method() === 'GET' ? undefined : rq.postData() }));
    await route.fulfill({ status: r.status, contentType: 'application/json', body: await r.text() });
  });
  await p.route(/\/__review\/api\/scenarios(\/|\?|$)/, async (route) => { const rq = route.request(), u = new URL(rq.url()), r = await scnApi.fetch(new Request('http://local' + u.pathname.replace('/__review/api', ''), { method: rq.method(), headers: { 'content-type': 'application/json' }, body: rq.method() === 'GET' ? undefined : rq.postData() })); await route.fulfill({ status: r.status, contentType: 'application/json', body: await r.text() }); });
  // the presenter of the page is the current source (presenter/src), whatever the age of the local build
  await p.route(/\/presenter\/presenter\.js(\?|$)/, (route) => route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: ['timing.js', 'avatar.js', 'presenter.js'].map((f) => fs.readFileSync(path.join(root, 'presenter/src', f), 'utf8')).join('\n') }));
  await p.goto(base + '?auto=0'); await p.waitForFunction(() => window.Deck && window.Presenter && document.querySelector('#view iframe.on')); await p.waitForTimeout(1500);
  if (!(await p.evaluate(() => !!document.getElementById('ed-switch')))) await p.addScriptTag({ path: path.join(here, 'dist/editor.js') }); // a server started before the editor existed
  await p.waitForSelector('#ed-switch'); await p.evaluate((on) => window.DeckEditor.autoSave(on), autoSave); return p;
}
const edit = async (p) => { await p.click('#ed-switch button:nth-child(2)'); await p.waitForFunction(() => document.body.classList.contains('ed-on') && window.DeckEditor.state().rev && document.querySelector('#ed-body iframe') && document.querySelector('#ed-body iframe').contentDocument.querySelectorAll('.s').length > 5); await p.waitForTimeout(400); };
// In the text frame of `lang`: replaces `from` by `to` in the section of chapter `id`, as typing would.
const retype = (p, lang, id, from, to) => p.evaluate(([lang, id, from, to]) => { const d = document.querySelector('#ed-body iframe[data-lang="' + lang + '"]').contentDocument; let n = d.querySelector('.s[data-id="' + id + '"]').nextSibling;
  for (; n && !(n.nodeType === 1 && n.classList.contains('s')); n = n.nextSibling) if (n.nodeType === 3 && n.data.includes(from)) { n.data = n.data.replace(from, to); d.body.dispatchEvent(new InputEvent('input', { bubbles: true })); return true; } return false; }, [lang, id, from, to]);
const sectText = (p, lang, id) => p.evaluate(([lang, id]) => { const s = window.DeckEditor.read(lang).find((x) => x.id === id); return s ? s.text.replace(/\s+/g, ' ').trim() : null; }, [lang, id]);
const press = (p, sel) => p.locator(sel).click(); // the click waits until the button is enabled
const status = (p, re) => p.waitForFunction((re) => new RegExp(re).test([...document.querySelectorAll('#ed-tools .st')].map((e) => e.textContent).join(' ')), re, { timeout: 15000 });
// Puts the caret in the text frame, `at` characters after the start of `needle` in the section of chapter `id` (as a click there would).
const caretAt = (p, lang, id, needle, at = 0) => p.evaluate(([lang, id, needle, at]) => { const f = document.querySelector('#ed-body iframe[data-lang="' + lang + '"]'), d = f.contentDocument; f.contentWindow.focus(); d.body.focus({ preventScroll: true });
  for (let n = d.querySelector('.s[data-id="' + id + '"]').nextSibling; n && !(n.nodeType === 1 && n.classList.contains('s')); n = n.nextSibling) if (n.nodeType === 3 && n.data.includes(needle)) { const r = d.createRange(); r.setStart(n, n.data.indexOf(needle) + at); r.collapse(true); const sel = d.getSelection(); sel.removeAllRanges(); sel.addRange(r); return true; } return false; }, [lang, id, needle, at]);
const edState = (p) => p.evaluate(() => { const s = Presenter.state(), ch = PRESENTER_SCRIPT.chapters.find((c) => c.id === s.id); return { cur: window.DeckEditor.state().cur, id: s.id, t: s.t, segs: ch ? PZTiming.chapter(ch, s.voice).segs : [], transition: Deck.state().transition }; });
// A save: the one button; the page asks only when something is removed.
const save = async (p) => { await press(p, '#ed-save'); for (let k = 0; k < 150; k++) { const s = await p.evaluate(() => ({ ask: !!document.querySelector('#ed-msg.ask:not([hidden])'), st: [...document.querySelectorAll('#ed-tools .st')].map((e) => e.textContent).join(' ') })); if (s.ask) { await p.click('#ed-msg button.yes'); return; } if (/enregistré|refusé|erreur|aucun changement/.test(s.st)) return; await p.waitForTimeout(100); } };
// What a chapter shows and what it says: the alternative subtitle when there is one, else the script sentence.
const shown = (c, l) => (c.subsAlt && c.subsAlt[l] ? c.subsAlt[l].lines : c[l]);
const paras = async (p, lang, id) => ((await sectText(p, lang, id)) || '').split('¶').length - 1;
const button = (label) => '#ed-tools button.b:has-text("' + label + '")';

try {
  const p = await open();
  // ---- 1. the two modes
  ok(await p.evaluate(() => !document.body.classList.contains('ed-on') && document.querySelector('#ed-switch button.on').textContent === 'Sous-titres'), 'the deck opens in "Sous-titres" mode, with the switch');
  await edit(p);
  const first = await p.evaluate(() => { const d = document.querySelector('#ed-body iframe').contentDocument, t = d.body.textContent; return { frames: document.querySelectorAll('#ed-body iframe').length, sects: d.querySelectorAll('.s').length, cues: d.querySelectorAll('.c').length, paras: t.split('¶').length - 1, order: Presenter.order().length, stage: document.getElementById('stage').getBoundingClientRect().height, panel: document.getElementById('ed-panel').getBoundingClientRect().top, editable: d.body.isContentEditable }; });
  ok(first.frames === 1 && first.editable && first.sects === first.order, '"Éditable": ONE text block for the whole presentation, a § per chapter of the running order (' + first.sects + ')');
  const nCues = ORIGINAL.chapters.reduce((n, c) => n + (c.cues || []).length, 0), nSent = ORIGINAL.chapters.reduce((n, c) => n + c.fr.length, 0);
  ok(first.cues === nCues && first.paras === nSent, 'every action is a ◆ (' + first.cues + '/' + nCues + ') and every sentence ends with a ¶ (' + first.paras + '/' + nSent + ')');
  ok(Math.abs(first.stage - first.panel) < 2 && first.panel > 300, 'the slide preview sits above the text (' + Math.round(first.panel) + ' px)');
  // ---- 2. scrolling the text moves between the slides, and back
  // scrolls as a reader does, with the wheel over the text
  const wheel = async (dy) => { const b = await p.locator('#ed-body iframe').boundingBox(); await p.mouse.move(b.x + 300, b.y + b.height / 2); await p.mouse.wheel(0, dy); };
  const scrollTo = async (id) => { for (let k = 0; k < 4; k++) { const dy = await p.evaluate((id) => { const f = document.querySelector('#ed-body iframe'), s = f.contentDocument.querySelector('.s[data-id="' + id + '"]'); return Math.round(s.offsetTop - 10 - f.contentWindow.scrollY); }, id); if (Math.abs(dy) < 3) return; await wheel(dy); await p.waitForTimeout(500); } };
  await scrollTo('usine/y26'); await p.waitForFunction(() => Deck.state().slide === 'usine' && Deck.state().view === 'y26' && Presenter.state().id === 'usine/y26', null, { timeout: 15000 }).catch(() => {});
  ok(await p.evaluate(() => Deck.state().slide + '/' + Deck.state().view) === 'usine/y26', 'scrolling the text until « § usine/y26 » passes the reading line shows that slide');
  await p.waitForTimeout(1200);
  await wheel(150); await p.waitForTimeout(900);
  const sc = await p.evaluate(() => ({ cur: window.DeckEditor.state().cur, t: Presenter.state().t, id: Presenter.state().id }));
  ok(sc.id === 'usine/y26' && sc.cur.type !== 'sect' && sc.t > 0, 'scrolling further crosses a ' + (sc.cur.type === 'cue' ? '◆' : '¶') + ' of the same slide: the preview moves to that instant (t = ' + sc.t.toFixed(1) + ' s)');
  await p.evaluate(() => Deck.go('bio', '2002')); await p.waitForTimeout(2500);
  const back = await p.evaluate(() => { const f = document.querySelector('#ed-body iframe'), s = f.contentDocument.querySelector('.s[data-id="bio/2002"]'); return { top: s.getBoundingClientRect().top, cap: document.getElementById('ed-cap').textContent }; });
  ok(back.top > -5 && back.top < 80 && /bio\/2002/.test(back.cap), 'changing slide in the deck scrolls the text to its § (top ' + Math.round(back.top) + ' px)');
  // ---- 3. a click on a ◆ places the preview at that instant
  await scrollTo('usine/y26'); await p.waitForFunction(() => Presenter.state().id === 'usine/y26' && !Deck.state().transition, null, { timeout: 15000 }); await p.waitForTimeout(1500);
  const ref = 'usine/y26#' + ORIGINAL.chapters.find((c) => c.id === 'usine/y26').cues.findIndex((q) => q.send && q.send.id === 'harness');
  const f1 = p.frameLocator('#ed-body iframe'); await f1.locator('.c[data-ref="' + ref + '"]').scrollIntoViewIfNeeded(); await p.waitForTimeout(900); await f1.locator('.c[data-ref="' + ref + '"]').click(); await p.waitForTimeout(900);
  const cl = await p.evaluate(() => { const s = Presenter.state(), ch = PRESENTER_SCRIPT.chapters.find((c) => c.id === 'usine/y26'), tl = PZTiming.chapter(ch, s.voice); return { cur: window.DeckEditor.state().cur, t: s.t, id: s.id, playing: s.playing, seg: tl.segs[4], cap: document.getElementById('ed-cap').textContent, side: document.getElementById('ed-side').textContent }; });
  ok(cl.cur.ref === ref && cl.id === 'usine/y26' && !cl.playing && cl.t >= cl.seg.s && cl.t <= cl.seg.e + 0.1, 'a click on the ◆ of the harness station stops the preview inside its sentence (t = ' + cl.t.toFixed(2) + ' s, sentence 5 = ' + cl.seg.s + '–' + cl.seg.e + ')');
  ok(/◆ station harness/.test(cl.cap) && /harnais|harness/i.test(cl.cap) && /station harness/.test(cl.side), 'the caption names the action and shows the sentence of that instant; the side list names the actions of the slide');
  // ---- 3b. the caret drives the preview: slide, sentence, place in the sentence, actions already passed
  const Y = ORIGINAL.chapters.find((c) => c.id === 'usine/y26'), word = (t) => t.replace(/^[^\p{L}]+/u, '').split(/\s/).slice(0, 2).join(' ');
  ok(await caretAt(p, 'fr', 'usine/y26', word(Y.fr[2]), 3), 'the caret is put in the third sentence of usine/y26'); await p.waitForTimeout(500);
  let cs = await edState(p);
  ok(cs.cur.type === 'caret' && cs.cur.id === 'usine/y26' && cs.cur.i === 2 && cs.cur.chars > 0 && cs.t >= cs.segs[2].s && cs.t <= cs.segs[2].e, 'caret in sentence 3: the preview is inside that sentence (t = ' + cs.t.toFixed(2) + ' s, sentence 3 = ' + cs.segs[2].s + '–' + cs.segs[2].e + ')');
  await p.keyboard.press('End'); for (let k = 0; k < 40 && (await edState(p)).cur.i < 3; k++) { await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(160); }
  cs = await edState(p); ok(cs.cur.type === 'caret' && cs.cur.i === 3 && cs.t >= cs.segs[3].s - 0.01 && cs.t <= cs.segs[3].e, 'arrow keys past the next ¶: the preview moves to sentence 4 (t = ' + cs.t.toFixed(2) + ' s)');
  const hk = +ref.split('#')[1], after = await p.evaluate((ref) => { const f = document.querySelector('#ed-body iframe'), d = f.contentDocument, c = d.querySelector('.c[data-ref="' + ref + '"]'), r = d.createRange(); f.contentWindow.focus(); d.body.focus({ preventScroll: true }); r.setStartAfter(c); r.collapse(true); const sel = d.getSelection(); sel.removeAllRanges(); sel.addRange(r); return true; }, ref);
  await p.waitForTimeout(500); cs = await edState(p);
  ok(after && cs.cur.type === 'caret' && cs.cur.fired.includes(hk) && !cs.cur.fired.some((k) => k > hk), 'caret just after the ◆ of the harness station: that action and the ones before it are applied, not the later ones (' + cs.cur.fired.join(',') + ')');
  const B2 = ORIGINAL.chapters.find((c) => c.id === 'bio/2002'), t0 = Date.now();
  await caretAt(p, 'fr', 'bio/2002', word(B2.fr[0]), 1); const far = await p.waitForFunction(() => Presenter.state().id === 'bio/2002' && !Deck.state().transition && window.DeckEditor.state().cur.id === 'bio/2002', null, { timeout: 8000 }).then(() => Date.now() - t0, () => -1);
  ok(far >= 0 && far < 900, 'caret moved to a far slide (bio/2002): the preview is there in ' + far + ' ms, the transition is cut short');
  // ---- 3c. ▶ reads the chunk between the two ¶ around the caret, not the whole slide
  await p.evaluate(() => { window.__spoken = []; window.LiveVoice = { speak: (segs) => { window.__spoken.push(segs); return Promise.resolve({ played: segs.length }); }, stop: () => {}, status: () => Promise.resolve({ available: true }) }; });
  await caretAt(p, 'fr', 'usine/y26', word(Y.fr[2]), 3); await p.waitForTimeout(400); await p.keyboard.press('Alt+KeyL'); await p.waitForTimeout(400);
  const spoken = await p.evaluate(() => window.__spoken);
  ok(spoken.length === 1 && spoken[0].length === 1 && spoken[0][0].text.split('◆').join('').replace(/\s+/g, ' ').trim() === Y.fr[2], 'Alt+L reads one chunk only, the sentence of the caret: « ' + (spoken[0] && spoken[0][0] ? spoken[0][0].text.slice(0, 50) : '') + '… »');
  await p.evaluate(() => { delete window.LiveVoice; });
  await f1.locator('.c[data-ref="' + ref + '"]').click(); await p.waitForTimeout(900);
  if (shot) { await p.waitForTimeout(1200); await p.screenshot({ path: shot }); console.log('shot ' + shot); }
  // ---- 4. "Sous-titres seulement": alternative text, script and voice untouched
  const ID = 'ouverture/titre', OLD = ORIGINAL.chapters.find((c) => c.id === ID).fr[1], ALT = 'Gardez bien ce point d’interrogation.';
  const tlBefore = await p.evaluate((id) => { const ch = PRESENTER_SCRIPT.chapters.find((c) => c.id === id); return JSON.stringify({ segs: PZTiming.chapter(ch, 'fr').segs, audio: ch.audio ? ch.audio.fr.src : null }); }, ID);
  ok(await p.evaluate(() => { const n = document.getElementById('ed-name'); return n.value === 'full-track' && n.readOnly && /base/.test(n.title) && window.DeckEditor.state().scenario === 'full-track'; }), 'on full-track the bar shows the scenario name, not renamable, with a tooltip saying why');
  ok(await retype(p, 'fr', ID, OLD, ALT), 'the second sentence of ' + ID + ' is retyped');
  const forked = await p.waitForFunction(() => window.DeckEditor.state().scenario === 'new-scenario' && /[?&]scenario=new-scenario/.test(location.search) && document.getElementById('ed-name').value === 'new-scenario', null, { timeout: 15000 }).then(() => true, () => false);
  const fk = await p.evaluate(() => ({ note: document.getElementById('ed-note').textContent, shown: !document.getElementById('ed-note').hidden, ro: document.getElementById('ed-name').readOnly, list: PRESENTER_SCENARIO.list, on: document.body.classList.contains('ed-on') }));
  ok(forked && SCN.calls.length === 1 && SCN.calls[0].act === 'clone' && SCN.calls[0].from === 'full-track' && SCN.calls[0].to === 'new-scenario', 'the first change forks full-track into « new-scenario » (one clone), and the URL says ?scenario=new-scenario');
  ok(fk.shown && /Copie créée : new-scenario — renommez-la dans la barre/.test(fk.note) && !fk.ro && fk.list.includes('new-scenario') && fk.on && (await sectText(p, 'fr', ID)).includes(ALT), 'a notice says so without blocking; the page was not reloaded and the typed text is still there (« ' + fk.note + ' »)');
  await save(p); await status(p, 'enregistré');
  let c = chapter(ID);
  ok(c.subsAlt && c.subsAlt.fr.lines[1] === ALT && JSON.stringify(c.fr) === JSON.stringify(ORIGINAL.chapters.find((x) => x.id === ID).fr) && !c.retake, 'saved as subsAlt.fr; fr[] and the retake flag are untouched');
  const log1 = fs.readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  ok(log1.length === 1 && log1[0].kind === 'subs' && log1[0].chapter === ID && log1[0].before.script[1] === OLD && log1[0].after.subs[1] === ALT, 'one journal line with the text before and after');
  // ---- 5. reload: the alternative subtitle is shown, the voice and its timings are the same
  await p.close(); const q = await open(); await edit(q);
  ok((await sectText(q, 'fr', ID)).includes(ALT) && await q.evaluate((id) => /sous-titre alternatif/.test(document.querySelector('#ed-body iframe').contentDocument.querySelector('.s[data-id="' + id + '"]').textContent), ID), 'after a reload the editor shows the alternative text, marked « sous-titre alternatif »');
  await q.click('#ed-switch button:nth-child(1)'); await q.waitForFunction(() => !document.body.classList.contains('ed-on'));
  await q.evaluate(() => { Presenter.set('sound', false); Deck.go('ouverture', 'titre'); }); await q.waitForFunction((id) => Presenter.state().id === id && !Deck.state().transition, ID, { timeout: 15000 }); await q.waitForTimeout(500);
  const tlAfter = await q.evaluate((id) => { const ch = PRESENTER_SCRIPT.chapters.find((c) => c.id === id); return JSON.stringify({ segs: PZTiming.chapter(ch, 'fr').segs, audio: ch.audio ? ch.audio.fr.src : null }); }, ID);
  ok(tlAfter === tlBefore, 'the voice file and the sentence timings of the chapter are unchanged');
  await q.evaluate(() => { Presenter.goSentence(1); Presenter.play(); });
  const seen = await q.waitForFunction((alt) => Presenter.state().subtitle === alt, ALT, { timeout: 15000 }).then(() => true, () => false);
  ok(seen, 'while it plays, the subtitle of that sentence is the alternative text');
  ok(await q.waitForFunction(() => document.getElementById('pz-subs').classList.contains('ed-alt'), null, { timeout: 3000 }).then(() => true, () => false), 'the subtitle carries the discreet "alternative text" mark');
  await q.evaluate(() => Presenter.pause());
  // ---- 6. the bar: icons with a tooltip, one save, the scenario forked and renamed in place
  await edit(q);
  const bar = await q.evaluate(() => { const all = [...document.querySelectorAll('#ed-tools button')], ic = [...document.querySelectorAll('#ed-tools button.ic')]; return { labels: all.map((b) => b.textContent.trim()).filter(Boolean), icons: ic.map((b) => b.id + ':' + b.title), saves: ic.filter((b) => /^Enregistrer/.test(b.title)).length, eyes: document.querySelector('#ed-body iframe').contentDocument.querySelectorAll('.s > .e[title="Masquer ce slide dans ce scénario"]').length, sects: document.querySelector('#ed-body iframe').contentDocument.querySelectorAll('.s').length, textless: ic.every((b) => !b.textContent.trim() && b.title && b.querySelector('svg')) }; });
  ok(bar.saves === 1 && bar.textless && /ed-fork:Scénarios : en choisir un autre, ou forker celui-ci/.test(bar.icons.join('|')) && /ed-del:Le scénario de base ne se supprime pas/.test(bar.icons.join('|')) && !/ed-hide|ed-hidden/.test(bar.icons.join('|')) && bar.eyes === bar.sects && bar.eyes > 5 && !bar.labels.some((l) => /Revenir|Sous-titres seulement|Remplacer la narration/.test(l)), 'the bar holds ONE save icon (« Enregistrer »), a fork icon and a trash (greyed on full-track), each explained by its tooltip; the eye is at the left of every § of the text (' + bar.eyes + '); no « Revenir à l’original », no long save buttons');
  await q.click('#ed-fork'); const fm = await q.evaluate(() => [...document.querySelectorAll('#menu .mi')].map((x) => x.textContent)); await q.click('#menu .mi:first-child'); await q.waitForFunction(() => window.DeckEditor.state().scenario === 'new-scenario-2' && document.activeElement === document.getElementById('ed-name'), null, { timeout: 15000 }).catch(() => {});
  ok(/^Forker « full-track »$/.test(fm[0]) && fm.some((x) => /✓ full-track/.test(x)) && await q.evaluate(() => window.DeckEditor.state().scenario === 'new-scenario-2' && document.activeElement === document.getElementById('ed-name') && /scenario=new-scenario-2/.test(location.search)), 'the fork icon opens the scenario menu (' + fm.join(' | ') + '); its first entry « Forker » copies the scenario under the next free name (new-scenario-2) and puts the caret in its name');
  await q.fill('#ed-name', ''); await q.type('#ed-name', 'Mon Scénario'); const bad = await q.evaluate(() => ({ v: document.getElementById('ed-name').value, bad: document.getElementById('ed-name').classList.contains('bad'), st: document.querySelector('#ed-tools .st:last-of-type').textContent }));
  await q.keyboard.press('Escape'); const esc = await q.evaluate(() => document.getElementById('ed-name').value);
  await q.click('#ed-name'); await q.fill('#ed-name', ''); await q.type('#ed-name', 'full-track'); const taken = await q.evaluate(() => document.getElementById('ed-name').classList.contains('bad'));
  await q.fill('#ed-name', ''); await q.type('#ed-name', 'Ma copie'); await q.keyboard.press('Enter'); await q.waitForFunction(() => window.DeckEditor.state().scenario === 'ma-copie', null, { timeout: 15000 }).catch(() => {});
  const rn = SCN.calls.filter((x) => x.act === 'rename');
  ok(bad.bad && /mon-sc/.test(bad.v) && esc === 'new-scenario-2' && taken, 'the name is edited in place: a bad name (« ' + bad.v + ' ») or a taken one turns the field red with the reason, Esc puts the name back');
  ok(rn.length === 1 && rn[0].from === 'new-scenario-2' && rn[0].to === 'ma-copie' && await q.evaluate(() => /scenario=ma-copie/.test(location.search) && document.getElementById('ed-name').value === 'ma-copie' && PRESENTER_SCENARIO.list.includes('ma-copie') && !PRESENTER_SCENARIO.list.includes('new-scenario-2')), 'Enter renames it (« Ma copie » → ma-copie): one rename, the URL and the deck list follow, no reload');
  // ---- 7. the one save: the recorded voice keeps playing, the subtitles show the new text
  const NEW = 'Gardez le point d’interrogation en tête, on y reviendra.';
  await retype(q, 'fr', ID, ALT, NEW); await save(q); await status(q, 'enregistré');
  c = chapter(ID); const C0 = ORIGINAL.chapters.find((x) => x.id === ID);
  ok(shown(c, 'fr')[1] === NEW && JSON.stringify(c.fr) === JSON.stringify(C0.fr) && !c.retake, 'the new text is what the chapter shows (subsAlt.fr), fr[] is untouched and nothing is flagged in the script');
  ok(tlBefore === await q.evaluate((id) => { const ch = PRESENTER_SCRIPT.chapters.find((c) => c.id === id); return JSON.stringify({ segs: PZTiming.chapter(ch, 'fr').segs, audio: ch.audio ? ch.audio.fr.src : null }); }, ID), 'the slide is not muted: same voice file, same sentence timings as before the save');
  // ---- 7a. ¶ are added and removed freely
  const n0 = await paras(q, 'fr', ID), txt0 = await sectText(q, 'fr', ID);
  await caretAt(q, 'fr', ID, NEW.slice(0, 12), 0); await q.keyboard.press('End'); await caretAt(q, 'fr', ID, 'on y reviendra.', 0); await q.keyboard.press('Enter'); await q.waitForTimeout(300); const n1 = await paras(q, 'fr', ID);
  await q.keyboard.press('Backspace'); await q.waitForTimeout(300);
  ok(n1 === n0 + 1 && await paras(q, 'fr', ID) === n0 && await sectText(q, 'fr', ID) === txt0 && (await q.evaluate(() => window.DeckEditor.state().dirty.length)) === 0, 'Enter adds a ¶ at the caret (' + n0 + ' → ' + n1 + '), Backspace right after it removes it in one key (back to the same text)');
  await caretAt(q, 'fr', ID, 'on y reviendra.', 0); await q.click(button('+ ¶')); await q.waitForTimeout(300); const n2 = await paras(q, 'fr', ID);
  await save(q); await status(q, 'enregistré'); c = chapter(ID);
  ok(n2 === n0 + 1 && shown(c, 'fr').length === n0 + 1 && shown(c, 'fr').includes('on y reviendra.'), 'the « + ¶ » button cuts at the caret and the save keeps that cut (« ' + shown(c, 'fr').join(' | ') + ' »)');
  await caretAt(q, 'fr', ID, 'Gardez le point', 3); await q.click(button('− ¶')); await q.waitForTimeout(300);
  ok(await paras(q, 'fr', ID) === n0, 'the « − ¶ » button joins the passage of the caret with the next one'); await save(q); await status(q, 'enregistré');
  // ---- 7b. side by side: the other language is edited next to it
  await q.click(button('Côte à côte')); await q.waitForFunction(() => document.querySelectorAll('#ed-body iframe').length === 2); await q.waitForTimeout(500);
  const EN1 = C0.en[1]; await retype(q, 'en', ID, EN1, 'Keep that question mark in mind.'); await save(q); await status(q, 'enregistré'); c = chapter(ID);
  ok(shown(c, 'en')[1] === 'Keep that question mark in mind.' && JSON.stringify(c.en) === JSON.stringify(C0.en), 'side by side, the English text is saved the same way (shown text changed, en[] untouched)');
  await q.click(button('Côte à côte')); await q.waitForFunction(() => document.querySelectorAll('#ed-body iframe').length === 1); await q.waitForTimeout(400);
  // ---- 8. moving a ◆ like a character: its cue follows (sentence and word)
  const SID = 'usine/startup26', cref = SID + '#1';
  const fq = q.frameLocator('#ed-body iframe'); await fq.locator('.c[data-ref="' + cref + '"]').scrollIntoViewIfNeeded(); await q.waitForTimeout(1500); await fq.locator('.c[data-ref="' + cref + '"]').click();
  await q.keyboard.press('Alt+ArrowRight'); await q.keyboard.press('Alt+ArrowRight'); await q.waitForTimeout(400);
  await save(q); await status(q, 'enregistré');
  const cue = chapter(SID).cues[1], was = ORIGINAL.chapters.find((x) => x.id === SID);
  ok(cue.at === 's1' && cue.word && cue.word.fr && was.fr[1].includes(cue.word.fr) && cue.word.en && JSON.stringify(cue.send) === JSON.stringify(was.cues[1].send) && !chapter(SID).retake, 'the ◆ moved two words to the right now fires on « ' + (cue.word && cue.word.fr) + ' » (same action, text and voice untouched)');
  ok(shown(chapter(ID), 'fr')[1] === NEW && !!chapter(ID).subsAlt && !disk().chapters.some((x) => x.retake) && await q.evaluate((id) => !!PRESENTER_SCRIPT.chapters.find((c) => c.id === id).audio, ID) === (JSON.parse(tlBefore).audio != null), 'that save touched the moved action only: the other slide keeps its new subtitle text and its recorded voice, no slide is flagged nor muted');
  const kinds = fs.readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l).kind);
  ok(kinds.includes('subs') && kinds.length >= 4, 'the journal holds every change (' + [...new Set(kinds)].join(', ') + ', ' + kinds.length + ' lines)');
  await q.close();
  // ---- 10. automatic translation: a changed passage is translated when the caret leaves it
  { const t = await open(true); await edit(t);
  // the passages of a section of a language, as the editor holds them
  const segs = (lang, id) => t.evaluate(([lang, id]) => { const s = window.DeckEditor.read(lang).find((x) => x.id === id); return s ? s.text.split('¶').map((x) => x.replace(/\s+/g, ' ').trim()).filter((x) => x.split('◆').join('')) : null; }, [lang, id]);
  const trState = (state) => t.waitForFunction((state) => window.DeckEditor.state().tr.state === state, state, { timeout: 15000 }).then(() => true, () => false);
  const TID = 'ouverture/conf', T0 = ORIGINAL.chapters.find((c) => c.id === TID), plain = (x) => x.split('◆').join('').replace(/\s+/g, ' ').trim();
  ok(await t.evaluate(() => window.DeckEditor.state().tr.on && document.querySelectorAll('#ed-body iframe').length === 1), 'automatic translation is on by default; one text frame');
  ok(await caretAt(t, 'fr', TID, T0.fr[1].slice(0, 12), 0), 'the caret is put at the start of the second passage of ' + TID); await t.waitForTimeout(400);
  await t.keyboard.type('Vraiment. ', { delay: 20 }); await t.waitForTimeout(900);
  ok(trCalls === 0 && gw.posts.length === 0 && (await segs('fr', TID))[1].startsWith('Vraiment.'), 'typing in a passage sends nothing: no translation per keystroke');
  await caretAt(t, 'fr', TID, T0.fr[0].slice(0, 8), 2);
  ok(await trState('done') && trCalls === 1 && gw.posts.length === 1 && gw.posts[0].model === 'claude-haiku-5-low', 'the caret leaves the passage: ONE request, answered by the Haiku of the catalog; the status says « ' + await t.evaluate(() => document.getElementById('ed-tr').textContent) + ' »');
  let en = await segs('en', TID), fr = await segs('fr', TID);
  ok(en.length === fr.length && en[1] === '⟦EN⟧ ' + fr[1] && en[0] === T0.en[0], 'the same passage of the English text is the translation; the other passages and the number of ¶ are untouched');
  ok(/Previous passage[^\n]*/.test(gw.posts[0].user) && gw.posts[0].user.includes(T0.fr[0]) && gw.posts[0].user.includes(T0.en[1]), 'the request carries the previous passage and the current English text as context');
  ok(await t.evaluate(() => { const f = document.querySelectorAll('#ed-body iframe'); return f.length === 2 && f[1].hidden && window.DeckEditor.state().dirty.sort().join() === 'en,fr' && /\+ EN •/.test([...document.querySelectorAll('#ed-tools .st')].map((e) => e.textContent).join(' ')); }), 'English is not on screen: it lives in a hidden frame, counted as a change to save');
  await t.click(button('Côte à côte')); await t.waitForFunction(() => [...document.querySelectorAll('#ed-body iframe')].filter((f) => !f.hidden).length === 2); await t.waitForTimeout(400);
  ok((await segs('fr', TID))[1].startsWith('Vraiment.') && (await segs('en', TID))[1].startsWith('⟦EN⟧'), '« Côte à côte » shows it without losing what was typed');
  // a translated passage corrected by hand: kept, and not sent back to French
  await caretAt(t, 'en', TID, '⟦EN⟧', 0); await t.waitForTimeout(300); await t.keyboard.type('By hand: ', { delay: 20 }); await t.waitForTimeout(200);
  await caretAt(t, 'en', TID, T0.en[0].slice(0, 8), 2); await t.waitForTimeout(1200);
  ok(trCalls === 1 && (await segs('en', TID))[1].startsWith('By hand: ⟦EN⟧') && (await segs('fr', TID))[1] === fr[1], 'the translation corrected by hand is kept, and French is not translated back from it');
  // another French passage changes: only that one is translated, the hand-corrected one stays
  await caretAt(t, 'fr', TID, T0.fr[0].slice(0, 8), 0); await t.waitForTimeout(300); await t.keyboard.type('Oui. ', { delay: 20 });
  await t.evaluate(() => { document.querySelector('#ed-body iframe[data-lang="fr"]').contentWindow.blur(); document.querySelector(' #ed-tools button.b').focus(); }); // the text loses the focus
  await t.waitForFunction(() => window.DeckEditor.read('en').find((x) => x.id === 'ouverture/conf').text.includes('⟦EN⟧ Oui.'), null, { timeout: 15000 }).catch(() => {});
  en = await segs('en', TID);
  ok(trCalls === 2 && en[0] === '⟦EN⟧ ' + (await segs('fr', TID))[0] && en[1].startsWith('By hand: ⟦EN⟧'), 'the text loses the focus after a change in another passage: that passage is translated, the hand-corrected one is not overwritten');
  // its source changes again: translated again
  await caretAt(t, 'fr', TID, 'Vraiment.', 0); await t.waitForTimeout(300); await t.keyboard.type('Et ', { delay: 20 }); await caretAt(t, 'fr', TID, 'Oui.', 1);
  await t.waitForFunction(() => window.DeckEditor.read('en').find((x) => x.id === 'ouverture/conf').text.includes('⟦EN⟧ Et Vraiment.'), null, { timeout: 15000 }).catch(() => {});
  en = await segs('en', TID); ok(trCalls === 3 && en[1] === '⟦EN⟧ ' + (await segs('fr', TID))[1], 'the French source of the corrected passage changes again: it is translated again');
  // a ¶ added in French: English is cut the same way
  await caretAt(t, 'fr', TID, 'Vraiment.', 10); await t.keyboard.press('Enter'); await t.waitForTimeout(700);
  ok(trCalls === 3, 'a ¶ added at the caret: nothing is sent while the caret is in one of the two new passages');
  await caretAt(t, 'fr', TID, 'Oui.', 1); await t.waitForFunction((n) => window.DeckEditor.read('en').find((x) => x.id === 'ouverture/conf').text.split('¶').length - 1 === n, T0.fr.length + 1, { timeout: 15000 }).catch(() => {});
  fr = await segs('fr', TID); en = await segs('en', TID);
  ok(fr.length === T0.fr.length + 1 && en.length === fr.length && en[1] === '⟦EN⟧ ' + fr[1] && en[2] === '⟦EN⟧ ' + fr[2] && en[0].startsWith('⟦EN⟧ Oui.'), 'once left, both new passages are translated: French and English have the same ' + fr.length + ' ¶');
  // ◆: the action of a translated passage stays once in the other text, on its word
  const YID = 'usine/y26', Y0 = ORIGINAL.chapters.find((c) => c.id === YID), hk = Y0.cues.findIndex((q) => q.send && q.send.id === 'harness'), href = YID + '#' + hk, hs = +/^s(\d+)/.exec(String(Y0.cues[hk].at))[1];
  const cuesOf = (lang) => t.evaluate(([lang, id]) => { const s = window.DeckEditor.read(lang).find((x) => x.id === id); return s.refs.slice().sort().join(); }, [lang, YID]);
  const c0 = await cuesOf('en');
  await caretAt(t, 'fr', YID, Y0.fr[hs].slice(-6), 0); await t.waitForTimeout(900); await t.keyboard.type('zz ', { delay: 20 }); await t.waitForTimeout(200); await caretAt(t, 'fr', YID, Y0.fr[0].slice(0, 6), 1);
  await t.waitForFunction((id) => window.DeckEditor.read('en').find((x) => x.id === id).text.includes('⟦EN⟧'), YID, { timeout: 15000 }).catch(() => {});
  const ye = await segs('en', YID), yf = await segs('fr', YID);
  ok(ye.length === yf.length && ye[hs] === '⟦EN⟧ ' + yf[hs] && ye[hs].includes('◆') && (await cuesOf('en')) === c0 && (await cuesOf('fr')) === c0, 'a passage with ◆ is translated with its ◆: every action of the slide is still once in each language');
  // saved together
  await save(t); await status(t, 'enregistré');
  const sv = chapter(TID), sy = chapter(YID);
  ok(shown(sv, 'fr').length === shown(sv, 'en').length && shown(sv, 'fr').length === T0.fr.length + 1 && shown(sv, 'en')[1].startsWith('⟦EN⟧ ') && shown(sy, 'en')[hs].startsWith('⟦EN⟧ ') && JSON.stringify(sy.cues.map((q) => q.send)) === JSON.stringify(Y0.cues.map((q) => q.send)), 'one save writes both languages, the same number of sentences, every action kept');
  // gateway stopped: a clear status, no retry loop, editing goes on
  await new Promise((r) => gw.srv.close(r)); gw.srv.closeAllConnections && gw.srv.closeAllConnections(); const before = trCalls, posts = gw.posts.length;
  await caretAt(t, 'fr', TID, 'Oui.', 0); await t.waitForTimeout(400); await t.keyboard.type('Bon. ', { delay: 20 }); await caretAt(t, 'fr', TID, 'Vraiment.', 1);
  ok(await trState('down') && (await t.evaluate(() => document.getElementById('ed-tr').textContent)) === DOWN, 'gateway stopped: the status says « ' + DOWN + ' »');
  await t.waitForTimeout(1500); await caretAt(t, 'fr', TID, 'Bon.', 2); await t.waitForTimeout(800);
  ok(trCalls === before + 1 && gw.posts.length === posts, 'one request, no retry loop: moving the caret again asks nothing');
  await t.keyboard.type('x', { delay: 20 }); await t.waitForTimeout(300);
  ok((await segs('fr', TID))[0].startsWith('Box') && (await t.evaluate(() => window.DeckEditor.state().dirty.includes('fr'))), 'editing keeps working without the gateway');
  await t.close(); }
  // ---- 11. Ctrl+S, and the automatic save: silent, it never asks
  { const a = await open(false, true); await edit(a); const AID = ORIGINAL.chapters[0].id, W = shown(chapter(AID), 'fr')[0].split(' ')[0], sent = []; let needYes = false;
  await a.route(/\/__review\/api\/script\/save$/, async (route) => { const b = JSON.parse(route.request().postData()); sent.push(b); if (!needYes) return route.fallback();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: false, dryRun: true, changes: [{ chapter: AID, lang: 'fr', kind: 'subs' }], warnings: [], confirm: ['Le slide perd un passage.'], errors: [], rev: 'x' }) }); });
  const clean = (ms) => a.waitForFunction(() => !window.DeckEditor.state().dirty.length, null, { timeout: ms }).then(() => true, () => false);
  const look = () => a.evaluate(() => { const f = document.querySelector('#ed-body iframe'), b = document.getElementById('ed-save'), same = !window.__f || window.__f === f; window.__f = f; return { same, focus: f.contentDocument.hasFocus(), box: !document.getElementById('ed-msg').hidden, hold: b.classList.contains('hold'), tip: b.title, on: document.body.classList.contains('ed-on'), dirty: window.DeckEditor.state().dirty.length }; });
  const onDisk = (w) => shown(chapter(AID), 'fr').join(' ').includes(w); await look();
  await caretAt(a, 'fr', AID, W, 0); await a.keyboard.type('Zauto ', { delay: 20 }); await a.waitForTimeout(1500); const early = sent.length;
  const auto = await clean(10000), l1 = await look();
  ok(!early && auto && onDisk('Zauto') && sent.every((b) => !('rev' in b)), 'autosave: nothing is sent while typing, then the text is saved by itself about 3 s after the last key');
  ok(l1.same && l1.focus && l1.on && !l1.box && !l1.hold, 'autosave: silent — no box, same text frame, the keyboard stays in the text');
  await caretAt(a, 'fr', AID, W, 0); await a.keyboard.type('Zkey ', { delay: 20 }); const t0 = Date.now(); await a.keyboard.press('Control+s'); const quick = await clean(2500);
  ok(quick && onDisk('Zkey'), 'Ctrl+S saves at once (' + (Date.now() - t0) + ' ms), from the text');
  await retype(a, 'fr', AID, 'Zkey ', 'Zbar '); await a.focus('#ed-name'); await a.keyboard.press('Control+s'); ok((await clean(2500)) && onDisk('Zbar'), 'Ctrl+S saves with the keyboard in the bar too');
  needYes = true; const n = sent.length; await caretAt(a, 'fr', AID, W, 0); await a.keyboard.type('Zhold ', { delay: 20 }); await a.waitForTimeout(4500); const l2 = await look();
  ok(sent.length > n && !sent.slice(n).some((b) => b.confirmed) && !onDisk('Zhold') && l2.dirty === 1, 'autosave: a save that needs a yes writes nothing by itself');
  ok(!l2.box && l2.hold && /perd un passage/.test(l2.tip), 'autosave: no question asked; the save icon is highlighted and its tooltip says why (« ' + l2.tip.slice(0, 110) + ' »)');
  needYes = false; await save(a); const kept = await clean(5000), l3 = await look(); ok(kept && onDisk('Zhold') && !l3.hold, 'the click on the save icon then saves it, and the icon is back to normal');
  await a.close(); }
  // ---- 9. nothing was written for real, nothing of the editor is in the site
  ok(fs.readFileSync(path.join(root, 'presenter/script.json'), 'utf8') === realBefore, 'the real presenter/script.json was not touched by this test');
  const site = path.join(root, 'site'), hits = [];
  if (fs.existsSync(site)) for (const f of fs.readdirSync(site, { recursive: true })) { const a = path.join(site, String(f)); if (/editor/.test(path.basename(a)) && !/slides\//.test(a)) hits.push(String(f)); if (/\.(js|html)$/.test(a) && fs.statSync(a).isFile() && fs.statSync(a).size < 3e6 && /ed-switch|DeckEditor|script\/save|__review\/editor/.test(fs.readFileSync(a, 'utf8'))) hits.push(String(f)); }
  ok(hits.length === 0, 'site/ holds no byte of the editor' + (hits.length ? ': ' + hits.join(', ') : ''));
  ok(errors.length === 0, 'no page error' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
} catch (e) { console.log('FAIL exception: ' + (e && e.stack || e)); failed++; }
finally { await browser.close(); fs.rmSync(tmp, { recursive: true, force: true }); try { gw.srv.close(); } catch (e) { /* already stopped */ } }
console.log(failed ? failed + ' check(s) failed' : 'editor e2e: all checks passed'); process.exit(failed ? 1 : 0);
