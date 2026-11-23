// End-to-end check of the local server in a headless Chromium, against a running `npm run local`.
//   PLAYWRIGHT_CORE=<path to playwright-core> node review/e2e.mjs [--base <url>]   (default: the URL of review/.server.json)
// Comments an element of one slide and a rectangle of another, reloads, finds the markers and the threads again, closes
// one, then edits one text (confirmation, git diff, rebuilt slide) and puts it back. Screenshots go to review/shots/.
// It removes what it wrote: its comments all start with "[e2e]", and the edited text is restored through the same UI.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..'), shots = path.join(here, 'shots');
let running = 'http://127.0.0.1:8790/'; try { running = JSON.parse(fs.readFileSync(path.join(here, '.server.json'), 'utf8')).url || running; } catch (e) { /* not started through the lock */ }
const base = (process.argv.indexOf('--base') > 0 ? process.argv[process.argv.indexOf('--base') + 1] : running).replace(/\/?$/, '/');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || path.join(root, 'node_modules/playwright-core'));
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8' });
const api = base + '__review/api';
let failed = 0; const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) failed++; };
fs.mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }); const errors = [];
async function open() {
  const p = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  p.on('pageerror', (e) => errors.push(String(e))); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(base + '#auto=0'); await p.waitForFunction(() => window.Deck && document.querySelector('#view iframe.on') && document.querySelector('.rv-tg')); await p.waitForTimeout(2500); return p;
}
const go = async (p, s, v) => { await p.evaluate(([s, v]) => Deck.go(s, v), [s, v]); await p.waitForFunction(([s, v]) => Deck.state().slide === s && Deck.state().view === v && !Deck.state().transition, [s, v]); await p.waitForTimeout(3000); };
const leaf = (p, txt) => p.evaluate((txt) => { const e = [...document.querySelector('#view iframe.on').contentDocument.querySelectorAll('.ss-stage *')].find((e) => e.children.length === 0 && e.textContent.trim() === txt); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, txt);
const pins = (p) => p.evaluate(() => document.querySelectorAll('.st-review-layer__pin-anchor').length);
const panel = (p) => p.evaluate(() => (document.querySelector('.st-review-panel') || {}).innerText || '');
// One icon in the header opens the menu of the modes.
const mode = async (p, m) => { await p.click('#hd .hd-rv .rv-tg'); await p.click('.rv-menu .rv-mi[data-m="' + m + '"]'); };
const say = async (p, text) => { await p.waitForSelector('.rv-composer textarea'); await p.fill('.rv-composer textarea', text); };
const TEXT = "D'après Andrej Karpathy, 2026", A = '[e2e] Ce libellé est-il clair pour la salle ?', B = '[e2e] Vérifier ce chiffre.';

try {
  // ---- 0. one server: presenter with the narration, avatar of the cinematic mode, voices, single instance
  const get = async (u) => { const r = await fetch(base + u, { redirect: 'manual' }); return { s: r.status, t: r.status === 200 && /html|javascript/.test(r.headers.get('content-type') || '') ? await r.text() : '' }; };
  const home = await get(''), hub = await get('local/');
  ok(/src="presenter\/presenter\.js"/.test(home.t) && (await get('presenter/script-data.js')).s === 200, 'the deck page carries the presenter');
  const audio = (/"src":"(audio\/[\w.-]+\.m4a)"/.exec((await get('presenter/script-data.js')).t) || [])[1];
  ok(audio && (await fetch(base + 'presenter/' + audio, { headers: { range: 'bytes=0-99' } })).status === 206, 'the private narration is served (' + audio + ', byte ranges)');
  const av = (/data-avatar="__local\/avatar\/([\w-]+)\.js"/.exec(home.t) || [])[1];
  ok(av && /^real/.test(av) && (await get('__local/avatar/' + av + '.js')).s === 200, 'default avatar of the cinematic mode: ' + av);
  const names = [...hub.t.matchAll(/\?avatar=([\w-]+)"/g)].map((m) => m[1]).filter((n) => n !== 'none' && n !== av);
  ok(names.length && /data-avatar="__local\/avatar\/[\w-]+\.js"/.test((await get('?avatar=' + names[0])).t) && (await get('?avatar=' + names[0])).t.includes('avatar/' + names[0] + '.js'), '?avatar=' + names[0] + ' switches the avatar (' + (names.length + 1) + ' listed on /local/)');
  ok((await get('voix/')).s === 200 && (await get('voices/compare.html')).s === 200 && (await get('voix/index.html')).s === 302, 'voice comparator under /voix/ (alias /voices/), its deck links come back to this deck');
  const again = execFileSync(process.execPath, [path.join(here, 'run.mjs')], { cwd: root, encoding: 'utf8', env: { ...process.env, PORT: '8799' } });
  ok(/already running: /.test(again) && again.includes(base), 'a second launch prints the running URL and exits');

  // ---- 1. comment an element (delegation:two) and a rectangle (ouverture:conf)
  let p = await open();
  ok(await p.evaluate(() => !!window.Presenter && !!window.Deck), 'presenter loaded in the deck page');
  ok(await p.evaluate(() => { const b = document.querySelector('#hd .hd-rv .rv-tg'), t = document.getElementById('tnext'); if (!b) return false; const r = b.getBoundingClientRect(), q = t.getBoundingClientRect(); return document.querySelectorAll('#hd .hd-rv button').length === 1 && Math.abs(r.height - q.height) < 1 && Math.abs(r.top - q.top) < 1; }), 'one icon in the deck header, same box and line as the header icons');
  ok(await p.evaluate(() => { const fit = (rm) => { const hd = document.getElementById('hd'), c = hd.cloneNode(true); c.removeAttribute('id'); c.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id')); if (rm) c.querySelector('.hd-rv').remove(); c.classList.add('meas'); document.getElementById('stage').appendChild(c); const n = c.querySelector('.hd-nav'); let lv = 0; for (; lv < 8; lv++) { c.dataset.lv = lv; if (n.scrollWidth <= n.clientWidth + 1) break; } c.remove(); return lv; }; return fit(true) === fit(false) && +document.getElementById('hd').dataset.lv === fit(true); }), 'the header keeps the density level it has without the icon');
  await p.click('#hd .hd-rv .rv-tg'); await p.waitForSelector('.rv-menu'); await p.screenshot({ path: path.join(shots, 'menu-1-closed-mode.png') });
  ok(await p.evaluate(() => [...document.querySelectorAll('.rv-menu [role="menuitemradio"]')].map((e) => e.dataset.m).join() === 'comment,edit'), 'the menu offers Commenter and Modifier un texte'); await p.keyboard.press('Escape');
  ok(await p.evaluate(() => { const a = document.querySelector('.hd-rv').getBoundingClientRect(), n = [...document.querySelectorAll('#nav .lf, #nav .hi')].filter((e) => getComputedStyle(e).visibility !== 'hidden').map((e) => e.getBoundingClientRect()).filter((r) => r.width); const l = document.getElementById('lang').getBoundingClientRect(); return l.right <= a.left + 1 && n.every((r) => r.right <= a.left + 1 || r.left >= a.right - 1); }), 'the icon does not overlap the navigation or the language switch');
  await go(p, 'delegation', 'two'); await mode(p, 'comment'); await p.waitForSelector('.st-review-panel');
  await p.click('#hd .hd-rv .rv-tg'); await p.waitForSelector('.rv-menu .on'); await p.screenshot({ path: path.join(shots, 'menu-2-comment-active.png') }); await p.keyboard.press('Escape');
  let at = await leaf(p, TEXT); await p.mouse.move(at[0], at[1]); await p.waitForTimeout(250); await p.mouse.click(at[0], at[1]);
  await say(p, A); await p.screenshot({ path: path.join(shots, 'comment-1-composer.png') }); await p.keyboard.press('Control+Enter'); await p.waitForFunction(() => document.querySelectorAll('.st-review-layer__pin-anchor').length === 1);
  ok((await panel(p)).includes(A), 'element comment: thread shown in the panel, one marker'); await p.waitForTimeout(600); await p.screenshot({ path: path.join(shots, 'comment-2-thread.png') });
  await go(p, 'ouverture', 'conf'); await p.waitForSelector('.st-review-panel');
  await p.mouse.move(980, 170); await p.mouse.down(); await p.mouse.move(1060, 230, { steps: 4 }); await p.mouse.move(1130, 300, { steps: 4 }); await p.screenshot({ path: path.join(shots, 'comment-3-rectangle.png') }); await p.mouse.up();
  await say(p, B); await p.keyboard.press('Control+Enter'); await p.waitForFunction(() => document.querySelectorAll('.st-review-layer__pin-anchor').length === 1);
  ok((await panel(p)).includes(B), 'rectangle comment: thread shown in the panel, one marker'); await p.close();

  // ---- 2. files on disk, in the contract's shape
  for (const [s, v, body, kind] of [['delegation', 'two', A, 'element'], ['ouverture', 'conf', B, 'region']]) {
    const j = JSON.parse(fs.readFileSync(path.join(here, 'comments', s + '.json'), 'utf8')), c = j.comments.find((c) => c.body === body), t = j.threads.find((t) => t.messages.some((m) => m.body === body));
    ok(c && c.target.kind === 'artifact' && c.target.id === s + ':' + v && /^a1:/.test(c.target.sectionKey) && c.state === 'open' && t && t.anchor.t === kind, 'review/comments/' + s + '.json: Comment row on ' + s + ':' + v + ', ' + kind + ' anchor');
  }

  // ---- 3. reload: markers and threads are back; close one
  p = await open(); await mode(p, 'comment'); await p.waitForSelector('.st-review-panel'); await p.waitForFunction(() => document.querySelectorAll('.st-review-layer__pin-anchor').length >= 1);
  ok((await panel(p)).includes(B), 'after reload: ouverture:conf shows its marker and its thread'); await p.screenshot({ path: path.join(shots, 'comment-4-reload-ouverture.png') });
  await p.click('.rv-bar .rv-link'); await p.waitForSelector('.rv-item'); await p.screenshot({ path: path.join(shots, 'comment-5-all-threads.png') });
  await (await p.evaluateHandle((A) => [...document.querySelectorAll('.rv-item')].find((e) => e.innerText.includes(A.slice(0, 20))), A)).asElement().click();
  await p.waitForFunction(() => Deck.state().slide === 'delegation' && Deck.state().view === 'two'); await p.waitForFunction(() => document.querySelectorAll('.st-review-layer__pin-anchor').length === 1); await p.waitForTimeout(2500);
  ok((await panel(p)).includes(A), 'after reload: delegation:two shows its marker and its thread');
  const pin = await p.evaluate(() => { const r = document.querySelector('.st-review-layer__pin-anchor').getBoundingClientRect(); return [r.x, r.y]; }); at = await leaf(p, TEXT);
  ok(Math.abs(pin[1] - at[1]) < 40 && pin[0] > at[0], 'the marker sits on the commented element');
  await (await p.evaluateHandle(() => [...document.querySelectorAll('.st-review-panel button')].find((b) => /^(Fermer|Resolve)$/.test(b.innerText.trim())))).asElement().click();
  await p.waitForFunction(() => /Rouvrir|Reopen/.test(document.querySelector('.st-review-panel').innerText)); await p.waitForTimeout(500); await p.screenshot({ path: path.join(shots, 'comment-6-closed.png') });
  ok(JSON.parse(fs.readFileSync(path.join(here, 'comments/delegation.json'), 'utf8')).comments.find((c) => c.body === A).state === 'closed', 'closing the thread writes state: closed');
  await p.click('#lang'); await p.waitForTimeout(600); await p.click('#hd .hd-rv .rv-tg'); await p.waitForSelector('.rv-menu');
  ok(await p.evaluate(() => document.querySelector('.rv-menu').innerText.includes('Edit text') && document.querySelector('.st-review-panel').innerText.includes('Comments')), 'English labels follow the deck language'); await p.screenshot({ path: path.join(shots, 'menu-3-english.png') }); await p.keyboard.press('Escape'); await p.click('#lang'); await p.waitForTimeout(400);

  // ---- 4. edit a text, confirm, see the diff and the rebuilt slide, put it back
  await mode(p, 'edit'); await p.waitForSelector('.ed');
  ok(git('status', '--short', '--', 'slides/delegation') === '', 'slides/delegation is clean before the edit');
  async function edit(from, to, shot) {
    const c = await leaf(p, from); await p.mouse.move(c[0], c[1]); await p.waitForTimeout(250); await p.mouse.click(c[0], c[1]); await p.waitForSelector('.ed-item'); await p.fill('.ed textarea', to);
    if (shot) await p.screenshot({ path: path.join(shots, 'edit-1-source.png') });
    await p.click('.ed-actions button:last-child'); await p.waitForSelector('.ed-diff'); if (shot) await p.screenshot({ path: path.join(shots, 'edit-2-preview.png') });
    const before = git('status', '--short', '--', 'slides/delegation');
    await p.click('.ed-actions button:last-child'); await p.waitForSelector('.ed-ok'); await p.waitForFunction((to) => { const d = document.querySelector('#view iframe.on').contentDocument; return d && [...d.querySelectorAll('.ss-stage *')].some((e) => e.children.length === 0 && e.textContent.trim() === to); }, to, { timeout: 20000 });
    await p.waitForTimeout(1500); if (shot) await p.screenshot({ path: path.join(shots, 'edit-3-done.png') }); return before;
  }
  const untouched = await edit(TEXT, TEXT + ' (test)', true);
  ok(untouched === '', 'nothing is written before the confirmation');
  const diff = git('diff', '--unified=0', '--', 'slides/delegation/data/terms.json');
  ok(/^\+\s+"fr": "D'après Andrej Karpathy, 2026 \(test\)"$/m.test(diff) && (diff.match(/^[+-] /gm) || []).length === 2, 'git diff: one line of slides/delegation/data/terms.json');
  ok(git('status', '--short', '--', 'slides/delegation').includes('dist/delegation.html'), 'the slide was rebuilt (dist/delegation.html) and shows the new text on the same view');
  await edit(TEXT + ' (test)', TEXT, false);
  ok(git('status', '--short', '--', 'slides/delegation') === '', 'the test edit is put back: slides/delegation is clean again');
  await p.close();
} finally {
  // ---- remove the test comments
  for (const id of ['delegation:two', 'ouverture:conf']) {
    const r = await (await fetch(api + '/artifacts/' + encodeURIComponent(id) + '/comments')).json();
    for (const c of r.items || []) if (c.body.startsWith('[e2e]')) await fetch(api + '/artifacts/' + encodeURIComponent(id) + '/comments/' + c.id, { method: 'DELETE', headers: { 'x-review': '1' } });
  }
  await browser.close();
}
ok(!errors.length, 'no page error' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
console.log(failed ? failed + ' check(s) failed' : 'review e2e: all checks passed; screenshots in review/shots/');
process.exit(failed ? 1 : 0);
