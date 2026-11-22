// Verification driver (not part of the deliverable): drives dist/bio.html in headless Chromium.
// Usage: node tools/shots.mjs <scenario> [--w 1920 --h 1080] [--tag x] [--query renderer=2d] [--reduce 1]
//   frames  : screenshots at given times     --anim tower --times 0,1.5,5  --lang fr
//   sheet   : one screenshot per period (mid + settled) for every animation
//   run     : plays each animation in real time, reports duration, fps, errors
//   random  : random jumps during playback, checks errors and state
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const args = process.argv.slice(2); const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const require = createRequire(import.meta.url);
const { chromium } = require(opt('--pw', '/home/antoinefa/src/bpmn-canvas/node_modules/playwright-core'));
const here = path.dirname(new URL(import.meta.url).pathname); const dist = path.join(here, '..', 'dist'), shots = path.join(here, '..', 'shots');
fs.mkdirSync(shots, { recursive: true });
const exe = opt('--exe', fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0]);
const W = +opt('--w', 1920), H = +opt('--h', 1080), tag = opt('--tag', ''), scenario = args[0] || 'sheet';
const browser = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: opt('--reduce') ? 'reduce' : 'no-preference' });
const page = await ctx.newPage(); const errors = [], external = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text().slice(0, 200)); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' ' + (e.stack || '').split('\n')[1]));
page.on('request', (r) => { if (!/^(file:|data:|about:|blob:)/.test(r.url())) external.push(r.url().slice(0, 100)); });
await page.goto('file://' + path.join(dist, 'bio.html') + (opt('--query') ? '?' + opt('--query') : '') + (opt('--hash') ? '#' + opt('--hash') : ''));
await page.waitForFunction(() => window.BioSlide && window.BioSlide.stats().frames >= 1, null, { timeout: 20000 });
await page.waitForTimeout(900); await page.mouse.move(W / 2, H * 0.6);
const S = (fn, a) => page.evaluate(fn, a);
const shot = async (name) => { await page.screenshot({ path: path.join(shots, tag + name + '.png') }); };
const at = async (anim, t) => { await S(([a, t]) => { const b = window.BioSlide; b.pause(); b.setAnim(a); b.scrubTo(t, false); }, [anim, t]); await page.waitForTimeout(1150); };
const anims = (opt('--anim') || 'tower,walk,ledger').split(',');
console.log('renderer', JSON.stringify(await S(() => window.BioSlide.stats())));
if (opt('--lang')) { await S((l) => window.BioSlide.setLang(l), opt('--lang')); await page.waitForTimeout(400); }
if (scenario === 'frames') { for (const a of anims) for (const t of opt('--times', '0').split(',')) { await at(a, +t); await shot(`${a}-t${t}`); console.log('shot', a, t); } }
if (scenario === 'sheet') {
  for (const a of anims) {
    const info = await S((a) => { window.BioSlide.setAnim(a); return window.BIO_DATA.story.anims.find((x) => x.id === a).durations; }, a);
    let st = 0; for (let i = 0; i < info.length; i++) { for (const f of [0.5, 0.88]) { await at(a, st + info[i] * f); await shot(`${a}-${i}-${f === 0.5 ? 'mid' : 'end'}`); } st += info[i]; }
    await at(a, st); await shot(`${a}-final`); console.log('sheet', a, st);
  }
}
if (scenario === 'run') {
  for (const a of anims) {
    await S((a) => { const b = window.BioSlide; b.setAnim(a); b.scrubTo(0, false); }, a); await page.waitForTimeout(1200);
    await S(() => { window.BioSlide.resetStats(); window.BioSlide.play(); }); const t0 = Date.now();
    await page.waitForFunction(() => !window.BioSlide.state().playing, null, { timeout: 120000, polling: 100 });
    const el = (Date.now() - t0) / 1000, st = await S(() => ({ s: window.BioSlide.stats(), st: window.BioSlide.state() }));
    console.log(a, 'ran', el.toFixed(1), 's (nominal', st.st.total, 's)', 'avg fps', (st.s.frames / el).toFixed(1), 'worst frame', st.s.worst.toFixed(0), 'ms', 'verts', st.s.verts, 'atlas resets', st.s.atlasResets);
  }
}
if (scenario === 'random') {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const a of anims) {
    await S((a) => { const b = window.BioSlide; b.setAnim(a); b.scrubTo(0, true); }, a);
    for (let i = 0; i < 40; i++) { const r = rnd(); await page.waitForTimeout(60 + rnd() * 500);
      if (r < 0.5) await page.keyboard.press(String(1 + Math.floor(rnd() * 7))); else if (r < 0.65) await page.keyboard.press('ArrowRight'); else if (r < 0.8) await page.keyboard.press('ArrowLeft'); else if (r < 0.9) await page.keyboard.press(' '); else await page.keyboard.press('l');
      if (i === 17) await shot(`${a}-random-mid`); }
    await page.waitForTimeout(1000); console.log(a, 'after random', JSON.stringify(await S(() => window.BioSlide.state())));
  }
}
if (scenario === 'misc') {
  // papers panel, step mode, sound scheduling, enter from the end
  await at('tower', 13); await page.keyboard.press('k'); await page.waitForTimeout(500); await shot('misc-papers-2002');
  const links = await S(() => Array.from(document.querySelectorAll('.bio-papers a')).map((a) => a.textContent + ' -> ' + a.href)); console.log('papers', JSON.stringify(links));
  await page.keyboard.press('1'); await page.waitForTimeout(1300); await S(() => window.BioSlide.pause()); await page.waitForTimeout(300); await shot('misc-papers-1994'); await page.keyboard.press('k');
  await S(() => { const b = window.BioSlide; b.setHold(true); b.scrubTo(15.5, true); }); await page.waitForTimeout(4500);
  console.log('step mode: stopped at', JSON.stringify(await S(() => window.BioSlide.state()))); await shot('misc-hold-2002');
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(1500); console.log('after next', JSON.stringify(await S(() => window.BioSlide.state())));
  await S(() => { const b = window.BioSlide; b.setHold(false); b.setSound(true); b.scrubTo(47, true); }); await page.waitForTimeout(6000);
  console.log('with sound', JSON.stringify(await S(() => window.BioSlide.state())));
  await S(() => { const b = window.BioSlide; b.setSound(false); b.pause(); });
  await S(() => window.postMessage({ slide: 'bio', type: 'enter', from: 'end' }, '*')); await page.waitForTimeout(800); await shot('misc-enter-end');
  await page.mouse.click(900, 600); await page.waitForTimeout(300); console.log('click at the end', JSON.stringify(await S(() => window.BioSlide.state())));
  // transitions caught in flight
  await S(() => { const b = window.BioSlide; b.scrubTo(8.75, false); }); await page.waitForTimeout(1200);
  await S(() => { window.BioSlide.seek(5, false); }); await page.waitForTimeout(260); await shot('misc-midscrub');
  await page.waitForTimeout(1200);
  for (const [a, t] of [['tower', 17.8], ['tower', 26.1], ['walk', 22.1], ['walk', 44.6], ['ledger', 29.6]]) { await at(a, t); await shot('misc-trans-' + a + '-' + t); }
}
console.log('errors', JSON.stringify(errors.slice(0, 12)), 'external', JSON.stringify(external));
await browser.close();
