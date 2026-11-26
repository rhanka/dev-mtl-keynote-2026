// End-to-end check of the scenario picker of the local deck page, in a headless Chromium, against a running `npm run local`.
//   PLAYWRIGHT_CORE=<path to playwright-core> node review/e2e-scenarios.mjs [--base <url>] [--shot <png>]
// Through the picker alone (no prompt, no dialog): duplicates full-track ("Dupliquer ce scénario", name typed in the page,
// errors shown under the field), renames the copy (file, published.json, ?scenario= in the URL), hides the slide on screen
// (skipped by next / prev, the presenter order and the header), shows it again from the list of hidden slides, deletes the copy.
// It removes what it wrote: its scenarios are named e2e-fork-* and presenter/scenarios/published.json is put back.
// A server started before the /scenarios/hide route existed: the scenario routes are then served from this process
// (same module, same files: review/scenario-routes.mjs) and the script says so.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..');
let running = 'http://127.0.0.1:8790/'; try { running = JSON.parse(fs.readFileSync(path.join(here, '.server.json'), 'utf8')).url || running; } catch (e) { /* not started through the lock */ }
const arg = (n, d) => (process.argv.indexOf('--' + n) > 0 ? process.argv[process.argv.indexOf('--' + n) + 1] : d);
const base = arg('base', running).replace(/\/?$/, '/'), shot = arg('shot', null), api = base + '__review/api';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || path.join(root, 'node_modules/playwright-core'));
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const SCN = await import('../presenter/tools/scenarios.mjs');
let failed = 0; const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) failed++; };
const A = 'e2e-fork-a', B = 'e2e-fork-b', pubFile = SCN.PUBLISHED, pubBefore = fs.existsSync(pubFile) ? fs.readFileSync(pubFile, 'utf8') : null;
const cleanup = () => { for (const n of [A, B]) if (SCN.exists(n)) SCN.remove(n); if (pubBefore == null) fs.rmSync(pubFile, { force: true }); else fs.writeFileSync(pubFile, pubBefore); };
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
const ready = async () => { await p.waitForFunction(() => window.Deck && window.Presenter && document.querySelector('[data-scenario-picker] select') && !Deck.state().transition, null, { timeout: 60000 }); await p.waitForTimeout(600); };
const st = () => p.evaluate(() => ({ name: (window.PRESENTER_SCENARIO || {}).name, hidden: (window.PRESENTER_SCENARIO || {}).hidden || [], slide: Deck.state().slide, view: Deck.state().view, search: location.search, order: Presenter.order(), on: Deck.items().filter((x) => x.on).length,
  sections: Deck.header().sections.map((s) => s.slide), sel: document.querySelector('[data-scenario-picker] select').value, options: [...document.querySelectorAll('[data-scenario-picker] select option')].map((o) => o.value) }));
const vis = (s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }, s);
const text = (s) => p.evaluate((s) => (document.querySelector(s) || {}).textContent || '', s);
const typeName = async (s, v) => { await p.fill(s, ''); await p.type(s, v); };
const slidesOf = (order) => order.map((k) => k.split('/')[0]).filter((s, i, a) => a.indexOf(s) === i);

try {
  await p.goto(base + '#auto=0'); await ready(); const s0 = await st();
  // ---------- 1. fork ----------
  ok(s0.name === 'full-track' && await vis('[data-scenario-fork-open]') && /Dupliquer ce scénario/.test(await text('[data-scenario-fork-open]')), 'fork: the header shows a "Dupliquer ce scénario" button with its label');
  await p.click('[data-scenario-fork-open]');
  ok(await vis('[data-scenario-panel]') && await p.evaluate(() => document.activeElement === document.querySelector('[data-scenario-fork-name]')) && !await vis('[data-scenario-rename-name]'), 'fork: it opens the panel on the name field (typed in the page); full-track offers no rename');
  await typeName('[data-scenario-fork-name]', 'Mon Scénario é'); const e1 = await text('[data-scenario-fork-error]'), d1 = await p.evaluate(() => document.querySelector('[data-scenario-fork]').disabled);
  await typeName('[data-scenario-fork-name]', 'full-track'); const e2 = await text('[data-scenario-fork-error]'), d2 = await p.evaluate(() => document.querySelector('[data-scenario-fork]').disabled);
  ok(/Minuscules/.test(e1) && d1 && /existe déjà/.test(e2) && d2, 'fork: a bad name and an existing name are refused under the field, the button stays off (« ' + e1 + ' » · « ' + e2 + ' »)');
  await typeName('[data-scenario-fork-name]', A); await p.keyboard.press('Enter'); await p.waitForURL(/[?&]scenario=e2e-fork-a/, { timeout: 120000 }); await ready(); const s1 = await st();
  ok(s1.name === A && s1.sel === A && SCN.exists(A) && SCN.read(A).clonedFrom === 'full-track' && s1.order.length === s0.order.length && s1.slide === s0.slide, 'fork: « ' + A + ' » is created from full-track (presenter/scenarios/' + A + '.json) and the deck plays it (' + s1.search + ')');
  // ---------- 2. rename ----------
  SCN.setPublished(['full-track', A]);
  ok(await vis('[data-scenario-panel]') && await vis('[data-scenario-rename-name]'), 'rename: the panel is still open after the reload and offers "Renommer" for the copy');
  await typeName('[data-scenario-rename-name]', A); const e3 = await text('[data-scenario-rename-error]');
  await typeName('[data-scenario-rename-name]', B); await p.click('[data-scenario-rename]'); await p.waitForURL(/[?&]scenario=e2e-fork-b/, { timeout: 120000 }); await ready(); const s2 = await st();
  ok(/déjà son nom/.test(e3) && s2.name === B && s2.sel === B && !s2.options.includes(A) && SCN.exists(B) && !SCN.exists(A) && SCN.read(B).scenario === B, 'rename: « ' + A + ' » becomes « ' + B + ' »: file renamed, selector and URL on the new name (' + s2.search + ')');
  ok(JSON.stringify(SCN.published()) === JSON.stringify(['full-track', B]), 'rename: presenter/scenarios/published.json follows the new name (' + JSON.stringify(SCN.published()) + ')');
  // ---------- 3. hide / skip / show ----------
  const slides = slidesOf(s2.order), target = slides[2], before = slides[1], after = slides[3], n = s2.order.filter((k) => k.startsWith(target + '/')).length;
  await p.evaluate((s) => Deck.go(s), target); await p.waitForFunction((s) => Deck.state().slide === s && !Deck.state().transition, target, { timeout: 30000 }); await p.waitForTimeout(400);
  ok(/Masquer ce slide dans ce scénario/.test(await text('[data-scenario-hide-slide]')) && (await text('[data-scenario-panel]')).includes(target) && /Aucun slide masqué/.test(await text('[data-scenario-hidden-list]')), 'hide: on « ' + target + ' » the panel offers "Masquer ce slide dans ce scénario"; nothing hidden yet');
  if (shot) await p.screenshot({ path: shot.replace(/\.png$/, '-open.png') });
  await Promise.all([p.waitForEvent('load', { timeout: 60000 }), p.click('[data-scenario-hide-slide]')]); await ready(); const s3 = await st();
  ok(JSON.stringify(SCN.hiddenOf(SCN.read(B))) === JSON.stringify([target]) && s3.hidden.includes(target) && !s3.order.some((k) => k.startsWith(target + '/')) && s3.on === s2.on - n && !s3.sections.includes(target) && s3.slide === after,
    'hide: « ' + target + ' » is in the "hidden" list of the file, out of the presenter order (' + n + ' chapter(s)) and of the header; the deck moved on to « ' + after + ' » (got ' + s3.slide + ')');
  await p.evaluate(() => Deck.prevSlide()); await p.waitForFunction(() => !Deck.state().transition, null, { timeout: 30000 }); await p.waitForTimeout(1200); await p.waitForFunction(() => !Deck.state().transition); const back = (await st()).slide;
  await p.evaluate(() => Deck.nextSlide()); await p.waitForTimeout(1200); await p.waitForFunction(() => !Deck.state().transition, null, { timeout: 30000 }); const fwd = (await st()).slide;
  ok(back === before && fwd === after, 'skip: previous slide from « ' + after + ' » is « ' + before + ' », next slide comes back to « ' + after + ' » (got ' + back + ', ' + fwd + ')');
  ok(await vis('[data-scenario-hidden="' + target + '"]') && /1 masqué/.test(await text('[data-scenario-picker] select option:checked')), 'hide: the panel lists « ' + target + ' » with "Afficher", the selector says "1 masqué"');
  if (shot) await p.screenshot({ path: shot });
  await Promise.all([p.waitForEvent('load', { timeout: 60000 }), p.click('[data-scenario-hidden="' + target + '"] button')]); await ready(); const s4 = await st();
  ok(SCN.hiddenOf(SCN.read(B)).length === 0 && s4.order.length === s2.order.length && s4.sections.includes(target) && s4.on === s2.on, 'show: "Afficher" puts « ' + target + ' » back in the order and the header');
  // one chapter alone
  const multi = slidesOf(s4.order).find((s) => s4.order.filter((k) => k.startsWith(s + '/')).length > 1);
  if (multi) {
    const chap = s4.order.filter((k) => k.startsWith(multi + '/'))[1]; await p.evaluate(([s, v]) => Deck.go(s, v), chap.split(/\/(.*)/)); await p.waitForFunction((k) => Deck.state().slide + '/' + Deck.state().view === k && !Deck.state().transition, chap, { timeout: 30000 }); await p.waitForTimeout(400);
    await Promise.all([p.waitForEvent('load', { timeout: 60000 }), p.click('[data-scenario-hide-chapter]')]); await ready(); const s5 = await st();
    ok(s5.hidden.includes(chap) && !s5.order.includes(chap) && s5.order.length === s4.order.length - 1 && s5.sections.includes(multi), 'hide: one chapter alone (« ' + chap + ' ») leaves the order, its slide stays');
  }
  // ---------- delete ----------
  await p.click('[data-scenario-delete]'); await p.click('[data-scenario-delete]'); await p.waitForURL((u) => !/scenario=/.test(u.search), { timeout: 120000 }); await ready(); const s6 = await st();
  ok(s6.name === 'full-track' && !SCN.exists(B) && s6.order.length === s0.order.length && JSON.stringify(SCN.published()) === JSON.stringify(['full-track']), 'delete: asked twice in the panel, the copy is gone and the deck is back on full-track');
  ok(dialogs.length === 0, 'no prompt() nor confirm() dialog was opened' + (dialogs.length ? ' (' + dialogs.join(' | ') + ')' : ''));
  const noise = errors.filter((e) => !/favicon|net::ERR_|Failed to load resource/.test(e)); ok(noise.length === 0, 'no page error' + (noise.length ? ': ' + noise.slice(0, 3).join(' | ') : ''));
} catch (e) { ok(false, 'e2e stopped: ' + String(e && e.stack || e).slice(0, 600)); }
finally {
  cleanup(); if (inline) try { SCN.refresh(path.join(root, 'presenter/private/local/presenter'), 'all', { audio: 'none', catalog: path.join(root, 'site/deck-catalog.js') }); } catch (e) { /* no local presenter build */ }
  await browser.close();
}
console.log(failed ? failed + ' check(s) failed' : 'scenario picker: all checks passed'); process.exit(failed ? 1 : 0);
