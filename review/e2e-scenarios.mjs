// End-to-end check of the scenarios in the local deck page, in a headless Chromium, against a running `npm run local`.
//   PLAYWRIGHT_CORE=<path to playwright-core> node review/e2e-scenarios.mjs [--base <url>] [--shot <header png>] [--shot-editor <editor png>]
// The choice is a reading option: ONE icon in the deck header, which opens the list of scenarios (current one marked).
// Everything else is in the bar of the script editor, without a dialog: typing in full-track forks it into "new-scenario"
// (no key lost, full-track untouched), the name is renamed in place (file, published.json, ?scenario=), the eye hides the
// slide on screen (skipped by next / prev, the presenter order and the header), the list of hidden slides shows it again.
// It removes what it wrote (the scenarios it created, by the names it got) and puts presenter/scenarios/published.json back.
// A server started before the /scenarios/hide route existed: the scenario routes are then served from this process
// (same module, same files: review/scenario-routes.mjs) and the script says so.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..');
let running = 'http://127.0.0.1:8790/'; try { running = JSON.parse(fs.readFileSync(path.join(here, '.server.json'), 'utf8')).url || running; } catch (e) { /* not started through the lock */ }
const arg = (n, d) => (process.argv.indexOf('--' + n) > 0 ? process.argv[process.argv.indexOf('--' + n) + 1] : d);
const base = arg('base', running).replace(/\/?$/, '/'), shot = arg('shot', null), shotEd = arg('shot-editor', null), api = base + '__review/api';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || path.join(root, 'node_modules/playwright-core'));
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const SCN = await import('../presenter/tools/scenarios.mjs');
let failed = 0; const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) failed++; };
const B = 'e2e-fork-b', made = new Set([B]), namesBefore = new Set(SCN.list()), scriptBefore = fs.readFileSync(SCN.fileOf('full-track'), 'utf8'), pubFile = SCN.PUBLISHED, pubBefore = fs.existsSync(pubFile) ? fs.readFileSync(pubFile, 'utf8') : null;
const cleanup = () => { for (const n of SCN.list()) if ((made.has(n) || /^new-scenario(-\d+)?$/.test(n)) && !namesBefore.has(n)) SCN.remove(n); if (pubBefore == null) fs.rmSync(pubFile, { force: true }); else fs.writeFileSync(pubFile, pubBefore); };
cleanup();

const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }), ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } }), errors = [], dialogs = [];
// The running server may predate the hide route: answer the scenario routes here, with the module as it is now.
const probe = await fetch(api + '/scenarios/hide', { method: 'POST', headers: { 'content-type': 'application/json', 'x-review': '1' }, body: JSON.stringify({ name: 'no-such-scenario', id: 'x' }) }).then((r) => r.status, () => 0);
let inline = false;
if (probe !== 409) {
  inline = true; console.log('note: this server has no /scenarios/hide route yet (status ' + probe + ', restart it): the scenario routes are served by this script');
  const { Hono } = await import('hono'), { registerScenarioRoutes, scenarioRefresher } = await import('./scenario-routes.mjs');
  const out = path.join(root, 'presenter/private/local/presenter'), voice = ['fr', 'en'].some((l) => fs.existsSync(path.join(root, 'presenter/private/voice', l)));
  const app = new Hono(); registerScenarioRoutes(app, { edit: true, onChanged: scenarioRefresher({ out, catalog: path.join(root, 'site/deck-catalog.js'), audio: () => (voice ? 'private' : 'none') }) });
  await ctx.route(/\/__review\/api\/scenarios(\/|\?|$)/, async (r) => {
    const q = r.request(), res = await app.request(new URL(q.url()).pathname.replace(/^.*\/__review\/api/, ''), { method: q.method(), headers: { 'content-type': 'application/json' }, body: q.method() === 'GET' ? undefined : q.postData() });
    await r.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() });
  });
}
const p = await ctx.newPage(); p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); p.on('dialog', (d) => { dialogs.push(d.type() + ': ' + d.message()); d.dismiss(); });
const ready = async () => { await p.waitForFunction(() => window.Deck && window.Presenter && window.DeckEditor && !Deck.state().transition, null, { timeout: 60000 }); await p.waitForTimeout(600); };
const edOn = async () => { await p.waitForFunction(() => document.body.classList.contains('ed-on') && window.DeckEditor.state().rev && document.querySelector('#ed-body iframe') && document.querySelector('#ed-body iframe').contentDocument.querySelectorAll('.s').length > 3, null, { timeout: 60000 }); await p.waitForTimeout(500); };
const st = () => p.evaluate(() => ({ name: (window.PRESENTER_SCENARIO || {}).name, hidden: (window.PRESENTER_SCENARIO || {}).hidden || [], list: (window.PRESENTER_SCENARIO || {}).list, slide: Deck.state().slide, view: Deck.state().view, search: location.search, order: Presenter.order(), on: Deck.items().filter((x) => x.on).length,
  sections: Deck.header().sections.map((s) => s.slide), ed: window.DeckEditor.state().scenario, edOn: document.body.classList.contains('ed-on'), field: (document.getElementById('ed-name') || {}).value }));
const vis = (s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, s);
const slidesOf = (order) => order.map((k) => k.split('/')[0]).filter((s, i, a) => a.indexOf(s) === i);
const settle = async () => { await p.waitForTimeout(1200); await p.waitForFunction(() => !Deck.state().transition, null, { timeout: 30000 }); };

try {
  await p.goto(base + '?auto=0'); await ready(); const s0 = await st();
  // ---------- 1. the header: nothing but an icon when there is a choice ----------
  ok(s0.name === 'full-track' && !(await p.evaluate(() => !!document.querySelector('[data-scenario-picker], [data-scenario-fork-open], [data-scenario-more]'))) && !(await p.evaluate(() => /Dupliquer|Renommer/.test(document.getElementById('hd').textContent))), 'header: no « Dupliquer » nor « Renommer » there any more');
  // ---------- 2. typing in full-track forks it ----------
  await p.click('#ed-switch button:nth-child(2)'); await edOn();
  ok(await p.evaluate(() => { const n = document.getElementById('ed-name'); return n.value === 'full-track' && n.readOnly && /base/.test(n.title) && !!document.querySelector('#ed-fork svg') && /Forker ce scénario/.test(document.getElementById('ed-fork').title); }), 'editor bar: a fork icon (« Forker ce scénario »), then the scenario name; full-track is not renamable and its tooltip says why');
  const first = s0.order[0], TYPED = ' Bonjour zz e2e';
  await p.evaluate((id) => { const f = document.querySelector('#ed-body iframe'), d = f.contentDocument; f.contentWindow.focus(); d.body.focus({ preventScroll: true }); let n = d.querySelector('.s[data-id="' + id + '"]').nextSibling; while (n && n.nodeType !== 3) n = n.nextSibling; const r = d.createRange(); r.setStart(n, Math.min(3, n.data.length)); r.collapse(true); const sel = d.getSelection(); sel.removeAllRanges(); sel.addRange(r); }, first);
  await p.keyboard.type(TYPED, { delay: 15 }); // real keys, the fork runs meanwhile
  await p.waitForFunction(() => window.DeckEditor.state().scenario !== 'full-track' && /[?&]scenario=new-scenario/.test(location.search) && !document.getElementById('ed-note').hidden, null, { timeout: 120000 }).catch(() => {});
  const s1 = await st(), F = s1.ed; made.add(F); const txt = await p.evaluate((id) => window.DeckEditor.read('fr').find((x) => x.id === id).text, first), note = await p.evaluate(() => (document.getElementById('ed-note') || {}).textContent || '');
  ok(/^new-scenario(-\d+)?$/.test(F) && SCN.exists(F) && SCN.read(F).clonedFrom === 'full-track' && new RegExp('scenario=' + F).test(s1.search) && s1.field === F && s1.list.includes(F), 'auto-fork: the first key typed in full-track creates « ' + F + ' » (presenter/scenarios/' + F + '.json), the URL and the bar follow (' + s1.search + ')');
  ok(txt.includes(TYPED.trim()) && s1.edOn && new RegExp('Copie créée : ' + F + ' — renommez-la dans la barre').test(note), 'auto-fork: no key lost (« ' + TYPED.trim() + ' » is in the text), no reload, and a notice says « ' + note + ' »');
  await p.click('#ed-save'); await p.waitForFunction(() => /enregistré/.test([...document.querySelectorAll('#ed-tools .st')].map((e) => e.textContent).join(' ')), null, { timeout: 60000 }).catch(() => {});
  const saved = JSON.stringify(SCN.read(F)).includes(TYPED.trim());
  ok(saved && fs.readFileSync(SCN.fileOf('full-track'), 'utf8') === scriptBefore, 'the one save icon writes the text into the fork; presenter/script.json (full-track) is untouched');
  // ---------- 3. rename in place ----------
  SCN.setPublished(['full-track', F]);
  await p.click('#ed-name'); await p.fill('#ed-name', ''); await p.type('#ed-name', 'Mauvais Nom é'); const bad = await p.evaluate(() => ({ bad: document.getElementById('ed-name').classList.contains('bad'), why: [...document.querySelectorAll('#ed-tools .st')].map((e) => e.textContent).join(' ') }));
  await p.keyboard.press('Escape'); const esc = await p.evaluate(() => document.getElementById('ed-name').value);
  await p.click('#ed-name'); await p.fill('#ed-name', ''); await p.type('#ed-name', B); await p.keyboard.press('Enter');
  await p.waitForFunction((b) => window.DeckEditor.state().scenario === b && new RegExp('scenario=' + b).test(location.search), B, { timeout: 120000 }).catch(() => {}); const s2 = await st();
  ok(bad.bad && /Minuscules/.test(bad.why) && esc === F, 'rename: a bad name turns the field red with the reason (« ' + bad.why.trim() + ' »), Esc puts « ' + F + ' » back');
  ok(s2.ed === B && SCN.exists(B) && !SCN.exists(F) && SCN.read(B).scenario === B && new RegExp('scenario=' + B).test(s2.search) && s2.list.includes(B) && !s2.list.includes(F), 'rename: typed in the name itself, Enter → « ' + B + ' »: file renamed, URL and deck list on the new name (' + s2.search + ')');
  ok(JSON.stringify(SCN.published()) === JSON.stringify(['full-track', B]), 'rename: presenter/scenarios/published.json follows the new name (' + JSON.stringify(SCN.published()) + ')');
  if (shotEd) await p.screenshot({ path: shotEd });
  // ---------- 4. hide / skip / show ----------
  const slides = slidesOf(s2.order), target = slides[2], before = slides[1], after = slides[3], n = s2.order.filter((k) => k.startsWith(target + '/')).length;
  await p.evaluate((s) => Deck.go(s), target); await p.waitForFunction((s) => Deck.state().slide === s && !Deck.state().transition && (window.DeckEditor.state().cur || {}).id && window.DeckEditor.state().cur.id.startsWith(s + '/'), target, { timeout: 30000 }); await p.waitForTimeout(500);
  ok(await vis('#ed-hide') && /Masquer ce slide dans ce scénario/.test(await p.evaluate(() => document.getElementById('ed-hide').title)), 'hide: the bar has an eye icon « Masquer ce slide dans ce scénario »');
  await Promise.all([p.waitForEvent('load', { timeout: 60000 }), p.click('#ed-hide')]); await ready(); await edOn(); const s3 = await st();
  ok(JSON.stringify(SCN.hiddenOf(SCN.read(B))) === JSON.stringify([target]) && s3.name === B && s3.hidden.includes(target) && !s3.order.some((k) => k.startsWith(target + '/')) && s3.on === s2.on - n && !s3.sections.includes(target) && s3.slide === after && s3.edOn,
    'hide: « ' + target + ' » is in the "hidden" list of the file, out of the presenter order (' + n + ' chapter(s)) and of the header; the deck moved on to « ' + after + ' » (got ' + s3.slide + ') and the editor is open again');
  await p.evaluate(() => Deck.prevSlide()); await settle(); const back = (await st()).slide; await p.evaluate(() => Deck.nextSlide()); await settle(); const fwd = (await st()).slide;
  ok(back === before && fwd === after, 'skip: previous slide from « ' + after + ' » is « ' + before + ' », next slide comes back to « ' + after + ' » (got ' + back + ', ' + fwd + ')');
  // the header icon: the list, the current one marked
  ok(await vis('#tscn') && !(await p.evaluate(() => document.getElementById('tscn').textContent.trim())) && new RegExp(B).test(await p.evaluate(() => document.getElementById('tscn').title)), 'header: the scenario choice is one icon without text (tooltip « ' + await p.evaluate(() => document.getElementById('tscn').title) + ' »)');
  await p.click('#tscn'); const menu = await p.evaluate(() => [...document.querySelectorAll('#menu .mi')].map((b) => ({ t: b.textContent, cur: b.getAttribute('aria-current') === 'true' })));
  ok(menu.some((m) => /full-track/.test(m.t) && !m.cur) && menu.some((m) => m.t.includes(B) && m.cur), 'header: the icon opens the list of scenarios, the current one marked (' + menu.map((m) => m.t).join(' | ') + ')');
  if (shot) await p.screenshot({ path: shot });
  await p.keyboard.press('Escape');
  await p.click('#ed-hidden'); ok(await vis('#ed-hid [data-hidden="' + target + '"]') && (await p.evaluate(() => (document.querySelector('#ed-hidden sup') || {}).textContent)) === '1', 'hide: the list icon (badge 1) opens the hidden slides, « ' + target + ' » with "Afficher"');
  await Promise.all([p.waitForEvent('load', { timeout: 60000 }), p.click('#ed-hid [data-hidden="' + target + '"] button')]); await ready(); await edOn(); const s4 = await st();
  ok(SCN.hiddenOf(SCN.read(B)).length === 0 && s4.order.length === s2.order.length && s4.sections.includes(target) && s4.on === s2.on, 'show: "Afficher" puts « ' + target + ' » back in the order and the header');
  // ---------- 5. choosing in the header ----------
  await p.click('#tscn'); await Promise.all([p.waitForEvent('load', { timeout: 60000 }), p.click('#menu .mi:has-text("full-track")')]); await ready(); const s5 = await st();
  ok(s5.name === 'full-track' && !/scenario=/.test(s5.search) && s5.order.length === s0.order.length, 'header: picking full-track in the list loads the deck on it (' + (s5.search || 'no query') + ')');
  ok(dialogs.length === 0, 'no prompt() nor confirm() dialog was opened' + (dialogs.length ? ' (' + dialogs.join(' | ') + ')' : ''));
  const noise = errors.filter((e) => !/favicon|net::ERR_|Failed to load resource/.test(e)); ok(noise.length === 0, 'no page error' + (noise.length ? ': ' + noise.slice(0, 3).join(' | ') : ''));
} catch (e) { ok(false, 'e2e stopped: ' + String(e && e.stack || e).slice(0, 600)); }
finally {
  cleanup(); try { SCN.refresh(path.join(root, 'presenter/private/local/presenter'), 'all', { audio: fs.existsSync(path.join(root, 'presenter/private/voice')) ? 'private' : 'none', catalog: path.join(root, 'site/deck-catalog.js') }); } catch (e) { /* no local presenter build */ }
  ok(fs.readFileSync(SCN.fileOf('full-track'), 'utf8') === scriptBefore, 'presenter/script.json is as it was');
  await browser.close();
}
console.log(failed ? failed + ' check(s) failed' : 'scenarios: all checks passed'); process.exit(failed ? 1 : 0);
