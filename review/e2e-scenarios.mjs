// End-to-end check of the scenarios in the local deck page, in a headless Chromium, against a running `npm run local`.
//   PLAYWRIGHT_CORE=<path to playwright-core> node review/e2e-scenarios.mjs [--base <url>] [--shot <header png>] [--shot-editor <editor png>]
// The choice is a reading option: ONE icon in the deck header, which opens the list of scenarios (current one marked).
// Everything else is in the bar of the script editor, without a dialog: typing in full-track forks it into "new-scenario"
// (no key lost, full-track untouched), the name is renamed in place (file, published.json, ?scenario=), the eye at the left of a §
// hides that slide at once (greyed in the text, out of the deck order, never shown), a second click shows it again; the fork
// icon opens the same menu as the header icon; the trash deletes the scenario in one click, with an undo notice.
// Another scenario (picked in the menu, after the trash or its undo) comes IN PLACE: no page load, the editor stays open.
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
  ok(await p.evaluate(() => { const n = document.getElementById('ed-name'); return n.value === 'full-track' && n.readOnly && /base/.test(n.title) && !!document.querySelector('#ed-fork svg') && /forker celui-ci/.test(document.getElementById('ed-fork').title); }), 'editor bar: a fork icon (scenario menu and fork), then the scenario name; full-track is not renamable and its tooltip says why');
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
  // ---------- 4. hide / skip / show: the eye at the left of a § ----------
  let loads = 0; p.on('load', () => loads++);
  const slides = slidesOf(s2.order), chap = s2.order.filter((k) => k.startsWith(slides[2] + '/'))[0], ci = s2.order.indexOf(chap), prevK = s2.order[ci - 1], nextK = s2.order[ci + 1];
  const ed = p.frameLocator('#ed-body iframe'), eye = ed.locator('.s[data-id="' + chap + '"] .e'), sect = (id) => p.evaluate((id) => { const fr = document.querySelector('#ed-body iframe'), e = fr.contentDocument.querySelector('.s[data-id="' + id + '"]'), h = fr.contentWindow.CSS.highlights.get('ed-off'); return e ? { off: e.classList.contains('off'), title: e.querySelector('.e').title, grey: h ? h.size : 0 } : null; }, id);
  ok(!(await p.evaluate(() => !!document.querySelector('#ed-hide, #ed-hidden, #ed-hid'))) && /Masquer ce slide dans ce scénario/.test((await sect(chap)).title), 'hide: no eye nor list in the bar; each § of the text has an eye at its left (« Masquer ce slide dans ce scénario »)');
  await eye.scrollIntoViewIfNeeded(); await p.waitForTimeout(1500); loads = 0; await eye.click();
  await p.waitForFunction((id) => window.DeckEditor.state().hidden.includes(id) && !Presenter.order().includes(id), chap, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(500); const s3 = await st(), g3 = await sect(chap);
  ok(JSON.stringify(SCN.hiddenOf(SCN.read(B))) === JSON.stringify([chap]) && s3.hidden.includes(chap) && !s3.order.includes(chap) && s3.on === s2.on - 1 && s3.order[s3.order.indexOf(prevK) + 1] === nextK && loads === 0,
    'hide: one click on the eye of « ' + chap + ' » puts it in the "hidden" list of the file and takes it out of the deck order (' + prevK + ' → ' + nextK + '), without a reload');
  ok(g3 && g3.off && g3.grey === 1 && /Afficher/.test(g3.title) && (await p.evaluate((id) => !!window.DeckEditor.read('fr').find((x) => x.id === id), chap)), 'hide: the section stays in the text, greyed, its eye crossed (« ' + (g3 && g3.title) + ' »)');
  await ed.locator('.s[data-id="' + chap + '"]').click({ position: { x: 140, y: 8 } }); await p.waitForTimeout(1500); const cap = await p.evaluate(() => document.getElementById('ed-cap').textContent), at3 = await p.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
  ok(/masqué dans ce scénario/.test(cap) && at3 !== chap, 'skip: a click on the hidden § does not show its slide (the deck stays on ' + at3 + '): « ' + cap.slice(0, 80) + ' »');
  // the header icon: the list, the current one marked
  ok(await vis('#tscn') && !(await p.evaluate(() => document.getElementById('tscn').textContent.trim())) && new RegExp(B).test(await p.evaluate(() => document.getElementById('tscn').title)), 'header: the scenario choice is one icon without text (tooltip « ' + await p.evaluate(() => document.getElementById('tscn').title) + ' »)');
  await p.click('#tscn'); const menu = await p.evaluate(() => [...document.querySelectorAll('#menu .mi')].map((b) => ({ t: b.textContent, cur: b.getAttribute('aria-current') === 'true' })));
  ok(menu.some((m) => /full-track/.test(m.t) && !m.cur) && menu.some((m) => m.t.includes(B) && m.cur), 'header: the icon opens the list of scenarios, the current one marked (' + menu.map((m) => m.t).join(' | ') + ')');
  if (shot) await p.screenshot({ path: shot });
  await p.keyboard.press('Escape');
  await eye.scrollIntoViewIfNeeded(); await p.waitForTimeout(800); await eye.click(); await p.waitForFunction((id) => !window.DeckEditor.state().hidden.includes(id) && Presenter.order().includes(id), chap, { timeout: 60000 }).catch(() => {}); const s4 = await st(), g4 = await sect(chap);
  ok(SCN.hiddenOf(SCN.read(B)).length === 0 && s4.order.length === s2.order.length && s4.on === s2.on && g4 && !g4.off && g4.grey === 0 && loads === 0, 'show: a second click on the eye puts « ' + chap + ' » back in the order, no longer greyed, still without a reload');
  // ---------- 5. choosing in the header, then the trash ----------
  const frameIs = () => p.evaluate(() => { const f = document.querySelector('#ed-body iframe'), same = window.__edFrame === f; window.__edFrame = f; return same; }); await frameIs(); loads = 0;
  await p.click('#tscn'); await p.click('#menu .mi:has-text("full-track")'); await p.waitForFunction(() => PRESENTER_SCENARIO.name === 'full-track' && window.DeckEditor.state().scenario === 'full-track' && !/scenario=/.test(location.search), null, { timeout: 60000 }).catch(() => {}); await ready(); const s5 = await st();
  ok(s5.name === 'full-track' && s5.ed === 'full-track' && !/scenario=/.test(s5.search) && s5.order.length === s0.order.length, 'header: picking full-track in the list puts the deck on it (' + (s5.search || 'no query') + ')');
  ok(loads === 0 && s5.edOn && (await frameIs()) && s5.field === 'full-track', 'header: the scenario changes in place — no page load, the editor stays open on the same text frame, the bar says full-track');
  ok(await p.evaluate(() => { const b = document.getElementById('ed-del'); return b.disabled && /base ne se supprime pas/.test(b.title); }), 'trash: greyed on full-track (« Le scénario de base ne se supprime pas »)');
  await p.goto(base + '?auto=0&scenario=' + B); await ready(); await p.click('#ed-switch button:nth-child(2)'); await edOn();
  // the fork icon opens the same menu as the header icon, with « Forker » first
  await p.click('#ed-fork'); const fm = await p.evaluate(() => { const m = document.getElementById('menu'), r = m.getBoundingClientRect(), f = document.getElementById('ed-fork').getBoundingClientRect(); return { items: [...m.querySelectorAll('.mi')].map((x) => x.textContent), under: r.top >= f.bottom && r.top - f.bottom < 20 }; }); await p.keyboard.press('Escape');
  ok(fm.items[0] === 'Forker « ' + B + ' »' && fm.items.some((x) => x === '✓ ' + B) && fm.items.includes('full-track') && fm.under, 'fork icon: it opens the scenario menu under it, « Forker » first, the current one marked (' + fm.items.join(' | ') + ')');
  try { await p.evaluate(() => sessionStorage.setItem('kd-scenario-prev', 'full-track')); } catch (e) { /* none */ }
  await frameIs(); loads = 0; await p.click('#ed-del'); await p.waitForFunction(() => window.DeckEditor.state().scenario === 'full-track' && !document.getElementById('ed-note').hidden, null, { timeout: 120000 }).catch(() => {}); await ready(); const s6 = await st(), nt = await p.evaluate(() => ({ t: document.getElementById('ed-note').textContent, on: !document.getElementById('ed-note').hidden, undo: !!document.getElementById('ed-undo') }));
  ok(!SCN.exists(B) && s6.name === 'full-track' && !s6.list.includes(B) && !SCN.published().includes(B) && s6.edOn && s6.ed === 'full-track' && loads === 0 && (await frameIs()), 'trash: ONE click deletes the file, drops it from published.json and goes in place to the scenario used before (full-track): no page load, editor still open');
  ok(nt.on && nt.undo && nt.t.includes('« ' + B + ' » supprimé'), 'trash: a notice offers to undo (« ' + nt.t + ' »)');
  const canRestore = (await fetch(api + '/scenarios/restore', { method: 'POST', headers: { 'content-type': 'application/json', 'x-review': '1' }, body: '{}' }).then((r) => r.status, () => 0)) !== 404;
  if (!canRestore) console.log('note: this server has no /scenarios/restore route yet (restart it): « Annuler » is not checked here');
  else { await p.click('#ed-undo'); await p.waitForFunction((b) => window.PRESENTER_SCENARIO && PRESENTER_SCENARIO.name === b && window.DeckEditor, B, { timeout: 120000, polling: 500 }).catch(() => {}); await ready(); const s7 = await st(); ok(SCN.exists(B) && s7.name === B && s7.ed === B && s7.edOn && loads === 0 && new RegExp('scenario=' + B).test(s7.search), 'trash: « Annuler » puts « ' + B + ' » back and returns to it, in place'); }
  ok(dialogs.length === 0, 'no prompt() nor confirm() dialog was opened' + (dialogs.length ? ' (' + dialogs.join(' | ') + ')' : ''));
  const noise = errors.filter((e) => !/favicon|net::ERR_|Failed to load resource/.test(e)); ok(noise.length === 0, 'no page error' + (noise.length ? ': ' + noise.slice(0, 3).join(' | ') : ''));
} catch (e) { ok(false, 'e2e stopped: ' + String(e && e.stack || e).slice(0, 600)); }
finally {
  cleanup(); try { SCN.refresh(path.join(root, 'presenter/private/local/presenter'), 'all', { audio: fs.existsSync(path.join(root, 'presenter/private/voice')) ? 'private' : 'none', catalog: path.join(root, 'site/deck-catalog.js') }); } catch (e) { /* no local presenter build */ }
  ok(fs.readFileSync(SCN.fileOf('full-track'), 'utf8') === scriptBefore, 'presenter/script.json is as it was');
  await browser.close();
}
console.log(failed ? failed + ' check(s) failed' : 'scenarios: all checks passed'); process.exit(failed ? 1 : 0);
