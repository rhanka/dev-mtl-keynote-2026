// Automated check for N27: in manual mode (and remote sync), bio stops at the end of 2025
// (x5 bar + 2025 tower, ~48.5 s) and stays on 2025 for 10 s until the next click/key.
// Autoplay (Presenter.play) still advances with the narration.
// Usage: flock /home/antoinefa/src/dev-mtl/.h2a/check.lock node slides/bio/tools/stop-2025-check.mjs [baseUrl]
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || '/home/antoinefa/src/bpmn-canvas/node_modules/playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const BASE = (process.argv[2] || 'http://127.0.0.1:8790/').replace(/\/?$/, '/');

let bad = 0;
function ok(cond, msg) {
  console.log((cond ? 'OK   ' : 'FAIL ') + msg);
  if (!cond) bad++;
}

async function waitBioStop(page, fr, timeout = 15000) {
  let ran = false;
  for (const end = Date.now() + timeout; Date.now() < end;) {
    const s = await fr.evaluate(() => window.BioSlide && window.BioSlide.state());
    if (s && s.playing) ran = true;
    else if (ran && s && !s.scrubbing) break;
    await page.waitForTimeout(150);
  }
  const st = await fr.evaluate(() => {
    const s = window.BioSlide.state();
    return { seg: s.seg, t: +s.t.toFixed(2), playing: s.playing, presenter: s.presenter };
  });
  return { ran, ...st };
}

const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] });
try {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage();

  // 1. Manual mode: 2022 -> ArrowRight -> 2025 plays to 48.5 s, stops, holds 10 s, ArrowRight -> 2026
  await p.goto(BASE + '?at=bio/2022');
  await p.waitForFunction(() => window.Deck && window.Presenter && Deck.state().slide === 'bio' && Deck.state().view === '2022' && !Deck.state().transition, null, { timeout: 15000 });
  await p.keyboard.press('ArrowRight');
  await p.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '2025' && !Deck.state().transition, null, { timeout: 10000 });
  const fr = p.frames().find((f) => /slides\/bio/.test(f.url()));
  const stop = await waitBioStop(p, fr);
  await p.waitForTimeout(10000);
  const hold = await fr.evaluate(() => {
    const s = window.BioSlide.state();
    return { seg: s.seg, t: +s.t.toFixed(2), playing: s.playing };
  });
  const dkHold = await p.evaluate(() => Deck.state().slide + '/' + Deck.state().view);
  await p.keyboard.press('ArrowRight');
  await p.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '2026', null, { timeout: 5000 });
  await p.waitForTimeout(400);
  const next26 = await fr.evaluate(() => {
    const s = window.BioSlide.state();
    return { seg: s.seg, t: +s.t.toFixed(2), playing: s.playing };
  });
  ok(
    stop.ran && !stop.playing && stop.seg === '2025' && stop.t >= 48 && stop.t < 49 && stop.presenter === false &&
    !hold.playing && hold.seg === '2025' && hold.t === stop.t && dkHold === 'bio/2025' &&
    next26.seg === '2026' && next26.playing && next26.t >= 49,
    'manual mode: bio stops at end of 2025, stays on 2025 for 10 s, advances to 2026 on next (' + JSON.stringify({ stop, hold, dkHold, next26 }) + ')'
  );

  // 2. Edge case: pausing right past holdPoint (e.g. t = 48.7) clamps to 48.5 and stops instead of bleeding into 2026
  await fr.evaluate(() => {
    window.postMessage({ slide: 'bio', type: 'presenter', playing: true }, '*');
    window.BioSlide.scrubTo(48.7, true);
  });
  await p.waitForTimeout(450);
  await fr.evaluate(() => {
    window.postMessage({ slide: 'bio', type: 'presenter', playing: false }, '*');
  });
  await p.waitForTimeout(1500);
  const clampSt = await fr.evaluate(() => {
    const s = window.BioSlide.state();
    return { seg: s.seg, t: +s.t.toFixed(2), playing: s.playing };
  });
  ok(
    !clampSt.playing && clampSt.seg === '2025' && clampSt.t >= 48 && clampSt.t < 49,
    'manual clamp past holdPoint: stays stopped on 2025 without bleeding into 2026 (' + JSON.stringify(clampSt) + ')'
  );

  // 3. Remote + screen sync: stops at end of 2025 on both, stays 10 s, #sync-next advances both to 2026
  const room = 'n27_' + Date.now();
  const pScr = await ctx.newPage();
  const pRem = await ctx.newPage();
  await pRem.setViewportSize({ width: 390, height: 844 });
  await pScr.goto(BASE + '?role=screen&room=' + room + '&at=bio/2022');
  await pRem.goto(BASE + '?role=remote&room=' + room + '&at=bio/2022');
  for (const pg of [pScr, pRem]) {
    await pg.waitForFunction(() => window.Deck && window.Presenter && window.DeckSync && Deck.state().slide === 'bio' && !Deck.state().transition, null, { timeout: 15000 });
  }
  await pRem.waitForFunction(() => getComputedStyle(document.getElementById('sync-ui')).display !== 'none', null, { timeout: 10000 });
  await pRem.click('#sync-next');
  await pRem.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '2025', null, { timeout: 10000 });
  await pScr.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '2025', null, { timeout: 10000 });
  const frS = pScr.frames().find((f) => /slides\/bio/.test(f.url()));
  const frR = pRem.frames().find((f) => /slides\/bio/.test(f.url()));
  const [stopS, stopR] = await Promise.all([waitBioStop(pScr, frS), waitBioStop(pRem, frR)]);
  await pScr.waitForTimeout(10000);
  const holdS = await frS.evaluate(() => { const s = window.BioSlide.state(); return { seg: s.seg, t: +s.t.toFixed(2), playing: s.playing }; });
  const holdR = await frR.evaluate(() => { const s = window.BioSlide.state(); return { seg: s.seg, t: +s.t.toFixed(2), playing: s.playing }; });
  await pRem.click('#sync-next');
  await pScr.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '2026', null, { timeout: 8000 });
  await pRem.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '2026', null, { timeout: 8000 });
  ok(
    stopS.ran && !stopS.playing && stopS.seg === '2025' && !holdS.playing && holdS.seg === '2025' && holdS.t === stopS.t &&
    stopR.ran && !stopR.playing && stopR.seg === '2025' && !holdR.playing && holdR.seg === '2025' && holdR.t === stopR.t,
    'remote + screen sync: both stop at end of 2025, stay 10 s, advance to 2026 on next (' + JSON.stringify({ stopS, holdS, stopR, holdR }) + ')'
  );

  // 4. Autoplay (Presenter.play): advances from 2025 to 2026 without manual click
  await p.bringToFront();
  await p.evaluate(() => { Deck.go('bio', '2025'); Presenter.play(); });
  await p.waitForFunction(() => Deck.state().slide === 'bio' && Deck.state().view === '2026', null, { timeout: 15000 });
  const auto26 = await fr.evaluate(() => { const s = window.BioSlide.state(); return { seg: s.seg, playing: s.playing, presenter: s.presenter }; });
  await p.evaluate(() => Presenter.pause());
  ok(auto26.seg === '2026' && auto26.presenter === true, 'autoplay unchanged: advances from 2025 to 2026 automatically (' + JSON.stringify(auto26) + ')');

  await ctx.close();
} finally {
  await b.close();
}

process.exit(bad ? 1 : 0);
