// Verification helper (not part of the deliverable): drives dist/journee.html in headless Chromium.
// Usage: node tools/shots.mjs <scenario> [--pw <path to playwright-core>] [--exe <chromium executable>]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const require = createRequire(import.meta.url);
const { chromium } = require(opt('--pw', '/home/antoinefa/src/bpmn-canvas/node_modules/playwright-core'));
const here = path.dirname(new URL(import.meta.url).pathname);
const dist = path.join(here, '..', 'dist');
const shots = path.join(here, '..', 'shots');
fs.mkdirSync(shots, { recursive: true });
const exe = opt('--exe', fs.globSync ? fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0] : undefined);
const scenario = args[0] || 'all';
const W = Number(opt('--w', 1920)), H = Number(opt('--h', 1080));
const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'].concat(opt('--args') ? opt('--args').split(' ') : []) });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: opt('--reduce') ? 'reduce' : 'no-preference' });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url().slice(0, 100)));
const external = [];
page.on('request', (r) => { if (!/^(file:|data:|about:)/.test(r.url())) external.push(r.url().slice(0, 100)); });
const url = 'file://' + path.join(dist, opt('--page', 'journee.html')) + (opt('--query') ? '?' + opt('--query') : '') + (opt('--hash') ? '#' + opt('--hash') : '');
await page.goto(url);
const frame = opt('--page') === 'host-demo.html' ? page.frames()[1] : page.mainFrame();
await frame.waitForFunction(() => window.JourneeSlide && window.JourneeSlide.stats().view, null, { timeout: 15000 });
const S = (fn, a) => frame.evaluate(fn, a);
const settle = async (ms = 2300) => { await page.waitForTimeout(ms); };
const shot = async (name) => { await page.screenshot({ path: path.join(shots, name + '.png') }); console.log('shot', name); };
const tag = opt('--tag', '');
const VIEWS = ['timeline', 'concepts', 'graph', 'founding', 'studies', 'people', 'bios', 'linkedin', 'companies', 'talks', 'agenda'];
const center = (id) => S((id) => { const sh = window.JourneeSlide, sp = sh.sprite(id), c = sp.cur; const r = document.querySelector('.ss-stage').getBoundingClientRect(); const cam = null; const st = window.__proj ? null : null; return sh._box ? null : [c.x, c.y, c.z]; }, id);
// Stage -> page coordinates of a sprite centre (uses the shell's own projection through the ring placement).
const pagePos = async (id) => S((id) => { const sh = window.JourneeSlide; sh.showRing(id); const ring = document.querySelector('.ss-ring').getBoundingClientRect(); sh.showRing(null); return [ring.left + ring.width / 2, ring.top + ring.height / 2]; }, id);
console.log('stats', JSON.stringify(await S(() => window.JourneeSlide.stats())));
if (scenario === 'views' || scenario === 'all') {
  for (const v of VIEWS) { await S((v) => window.JourneeSlide.go(v), v); await settle(); await shot(tag + 'view-' + v); }
}
if (scenario === 'seq' || scenario === 'all') {
  const seq = ['timeline', 'concepts', 'graph', 'talks', 'agenda'], keys = ['ArrowRight', 'PageDown', ' ', 'ArrowRight'];
  await S(() => window.JourneeSlide.go('timeline', { instant: true })); await settle(700); await shot(tag + 'seq-1-timeline');
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press(keys[i]); await page.waitForTimeout(720); await shot(tag + 'seq-' + (i + 1) + 'b-to-' + seq[i + 1]);
    await settle(); await shot(tag + 'seq-' + (i + 2) + '-' + seq[i + 1]);
    console.log('step', i + 2, JSON.stringify(await S(() => window.JourneeSlide.stats().view)));
  }
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
  console.log('after next past the end:', JSON.stringify(await S(() => window.JourneeSlide.stats().view)));
  for (let i = 0; i < 4; i++) { await page.keyboard.press('PageUp'); if (i === 3) { await page.waitForTimeout(720); await shot(tag + 'seq-back-to-timeline'); } await settle(1900); }
  console.log('after 4 prev:', JSON.stringify(await S(() => window.JourneeSlide.stats().view))); await shot(tag + 'seq-back-1-timeline');
}
if (scenario === 'interact' || scenario === 'all') {
  await S(() => window.JourneeSlide.go('graph', { instant: true })); await settle(900);
  let p = await pagePos('c:context'); await page.mouse.click(p[0], p[1]); await settle(1600); await shot(tag + 'graph-folded-panel');
  p = await pagePos('c:context'); await page.mouse.click(p[0], p[1]); await settle(1600); await shot(tag + 'graph-unfolded-panel');
  await page.keyboard.press('Escape'); await settle(900);
  await page.keyboard.press('f'); await settle(1500); await shot(tag + 'graph-all-folded');
  await page.keyboard.press('f'); await settle(1500);
  p = await pagePos('p:mathieu-benoit'); await page.mouse.click(p[0], p[1]); await settle(1600); await shot(tag + 'graph-person-orgs');
  await page.keyboard.press('Escape'); await settle(900);
  await page.mouse.move(960, 600); await page.mouse.wheel(0, -500); await settle(700); await shot(tag + 'graph-zoomed');
  await page.keyboard.press('Escape'); await settle(900);
  await S(() => window.JourneeSlide.go('people')); await settle();
  p = await pagePos('p:carl-lapierre'); await page.mouse.move(p[0], p[1]); await settle(700); await shot(tag + 'people-hover');
  await page.mouse.click(p[0], p[1]); await settle(1400); await shot(tag + 'people-panel');
  await page.keyboard.press('Escape'); await settle(800);
  await S(() => window.JourneeSlide.setLang('fr')); await settle(900); await shot(tag + 'people-fr');
  await S(() => window.JourneeSlide.go('talks')); await settle(); p = await pagePos('t:castiel'); await page.mouse.click(p[0], p[1]); await settle(1400); await shot(tag + 'talk-panel-fr');
  await S(() => { window.JourneeSlide.setLang('en'); });
}
if (scenario === 'fps') {
  for (const v of ['timeline', 'concepts', 'graph', 'talks', 'agenda', 'timeline']) {
    await S(() => window.JourneeSlide.resetStats());
    const t0 = Date.now(); await S((v) => window.JourneeSlide.go(v), v); await page.waitForTimeout(1700);
    const st = await S(() => ({ s: window.JourneeSlide.stats(), worst: window.JourneeSlide.worst() }));
    console.log(v, 'transition:', (st.s.frames / ((Date.now() - t0) / 1000)).toFixed(1), 'fps avg, worst frame', st.worst.toFixed(0), 'ms,', st.s.detail);
    await page.waitForTimeout(1600);
  }
}
if (scenario === 'overlap') {
  for (const v of VIEWS) {
    await S((v) => window.JourneeSlide.go(v, { instant: true }), v); await settle(500);
    const r = await S(() => { const sp = window.JourneeSlide.sprites().filter((s) => s.cur.a > 0.5 && s.id[0] !== 'l'); const out = []; const kind = (s) => s.id.split(':')[0];
      for (let i = 0; i < sp.length; i++) for (let j = i + 1; j < sp.length; j++) { const a = sp[i], b = sp[j], ka = kind(a), kb = kind(b);
        if ((ka === 'p' && kb !== 'p' && kb !== 'pc') || (kb === 'p' && ka !== 'p' && ka !== 'pc')) continue; // faces sit on cards by design
        if ((ka === 'pc' && b.id === 'p:' + a.id.slice(3)) || (kb === 'pc' && a.id === 'p:' + b.id.slice(3))) continue;
        const ox = (a.cur.w * a.cur.s + b.cur.w * b.cur.s) / 2 - Math.abs(a.cur.x - b.cur.x), oy = (a.cur.h * a.cur.s + b.cur.h * b.cur.s) / 2 - Math.abs(a.cur.y - b.cur.y);
        if (ox > 4 && oy > 4) out.push(a.id + ' x ' + b.id + ' (' + ox.toFixed(0) + 'x' + oy.toFixed(0) + ')'); }
      const off = sp.filter((s) => s.cur.x - s.cur.w * s.cur.s / 2 < 0 || s.cur.x + s.cur.w * s.cur.s / 2 > 1920 || s.cur.y - s.cur.h * s.cur.s / 2 < 100 || s.cur.y + s.cur.h * s.cur.s / 2 > 1080).map((s) => s.id);
      return { n: sp.length, overlaps: out, offstage: off }; });
    console.log(v, r.n, 'sprites | overlaps:', r.overlaps.length ? r.overlaps.join('; ') : 'none', '| off-stage:', r.offstage.length ? r.offstage.join(', ') : 'none');
  }
}
if (scenario === 'host') {
  for (const b of ['#n', '#n', '#n', '#n', '#p', '[data-v="people"]', '#n', '#p', '#p', '#p', '#p']) { await page.click(b); await page.waitForTimeout(b === '#n' || b === '#p' ? 400 : 900); }
  await settle(1500); await shot(tag + 'host');
}
if (scenario === 'lost') {
  await S(() => window.JourneeSlide.go('graph', { instant: true })); await settle(800);
  await S(() => { const c = document.querySelector('.ss-canvas'); const gl = c.getContext('webgl2'); gl.getExtension('WEBGL_lose_context').loseContext(); });
  await settle(800); await page.keyboard.press('ArrowRight'); await settle(); await shot(tag + 'after-context-lost');
}
if (scenario === 'extra') {
  await S(() => window.JourneeSlide.setLang('fr')); await settle(1200); await shot(tag + 'x-timeline-fr');
  let p = await pagePos('tp:transformer-2017'); await page.mouse.click(p[0], p[1]); await settle(1500); await shot(tag + 'x-paper-panel-fr');
  await page.keyboard.press('Escape'); await settle(900);
  await S(() => window.JourneeSlide.setLang('en')); await settle(900);
  await page.mouse.click(600, 800); await settle(1500); await shot(tag + 'x-series-panel');
  await page.keyboard.press('Escape'); await settle(900);
  await S(() => window.JourneeSlide.go('concepts')); await settle();
  p = await pagePos('c:hitl'); await page.mouse.click(p[0], p[1]); await settle(1500); await shot(tag + 'x-concept-panel-en');
  await page.keyboard.press('Escape'); await settle(900);
  await S(() => window.JourneeSlide.go('people')); await settle();
  p = await pagePos('p:glodie-juvenal-pengele'); await page.mouse.move(p[0], p[1]); await settle(800); await shot(tag + 'x-hover-full-bio');
  p = await pagePos('p:zackary-therrien'); await page.mouse.move(p[0], p[1]); await settle(800); await shot(tag + 'x-hover-corner');
}
if (scenario === 'zack') {
  await S(() => window.JourneeSlide.setLang('fr')); await S(() => window.JourneeSlide.go('companies')); await settle(); await shot(tag + 'z-companies-fr');
  const p = await pagePos('p:zackary-therrien'); await page.mouse.click(p[0], p[1]); await settle(1500);
  await S(() => { const b = document.querySelector('.ss-panel__body'); b.scrollTop = b.scrollHeight; }); await settle(300); await shot(tag + 'z-panel-fr');
}
if (scenario === 'one') { await S((v) => window.JourneeSlide.go(v), opt('--view', 'concepts')); await settle(); await shot(tag + 'one-' + opt('--view', 'concepts')); }
console.log('final', JSON.stringify(await S(() => window.JourneeSlide.stats())));
console.log('console errors/warnings:', errors.length ? errors.join('\n  ') : 'none');
console.log('external requests:', external.length ? external.join(', ') : 'none');
if (opt('--page') === 'host-demo.html') console.log('host messages:', JSON.stringify(await page.evaluate(() => window.__msgs)));
await browser.close();
