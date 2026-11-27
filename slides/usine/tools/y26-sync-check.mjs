// Automated check for N29: usine/y26 (and startup26, svc26, seg, plus 3D) never auto-steps on a timer.
// Steps advance/rewind strictly in sync with narration sentences (ArrowDown/ArrowUp, remote sync, autoplay).
// Usage: flock /home/antoinefa/src/dev-mtl/.h2a/check.lock node slides/usine/tools/y26-sync-check.mjs [baseUrl] [--shots dir]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE || '/home/antoinefa/src/bpmn-canvas/node_modules/playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const args = process.argv.slice(2);
const si = args.indexOf('--shots');
const shotsDir = si >= 0 ? args[si + 1] : '';
const BASE = (args.find((a, i) => !a.startsWith('--') && i !== si + 1) || 'http://127.0.0.1:8790/').replace(/\/?$/, '/');
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

let bad = 0;
function ok(cond, msg) {
  console.log((cond ? 'OK   ' : 'FAIL ') + msg);
  if (!cond) bad++;
}

async function usineState(page) {
  const fr = page.frames().find((f) => /slides\/usine/.test(f.url()));
  if (!fr) return null;
  return fr.evaluate(() => {
    const t = window.UsineSlide && window.UsineSlide.talks ? window.UsineSlide.talks() : {};
    const tw = document.querySelector('.us-talks');
    const hl = [...document.querySelectorAll('.us-label.is-hl')].map((el) => el.textContent.trim());
    return { view: window.UsineSlide ? window.UsineSlide.state().view : null, mode: t.mode || null, station: t.station || null, popup: !!(tw && tw.classList.contains('is-on')), hl };
  });
}

async function sentIdx(page) {
  return page.evaluate(() => {
    const ps = window.Presenter && Presenter.state();
    const sents = (ps && ps.track && ps.track.sentences) || [];
    let idx = -1;
    sents.forEach((g, k) => { if (ps.t >= g.t - 0.05) idx = k; });
    return { id: ps && ps.id, mode: ps && ps.mode, idx: idx < 0 ? 0 : idx };
  });
}

const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] });
try {
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon\.ico|status of 404/i.test(m.text())) errs.push(m.text()); });
  p.on('response', (r) => { if (r.status() >= 400 && !/favicon\.ico|\/__review\//i.test(r.url())) errs.push('HTTP ' + r.status() + ' ' + r.url()); });

  // 1. Manual mode on usine/y26: 15 s idle -> zero station changes, zero popup, zero highlight
  await p.goto(BASE + '?at=usine/y26');
  await p.waitForFunction(() => window.Deck && window.Presenter && Deck.state().slide === 'usine' && Deck.state().view === 'y26' && !Deck.state().transition && Presenter.state().id === 'usine/y26', null, { timeout: 20000 });
  await p.waitForTimeout(800);
  if (shotsDir) await p.screenshot({ path: path.join(shotsDir, 'y26-s0-idle.png') });
  const samples = [];
  for (let i = 0; i < 15; i++) {
    await p.waitForTimeout(1000);
    samples.push(await usineState(p));
  }
  const idleClean = samples.every((s) => s && s.view === 'y26' && s.station === null && !s.popup && s.hl.length === 0);
  const idleSent = await sentIdx(p);
  ok(idleClean && idleSent.mode !== 'playing' && idleSent.idx === 0, 'y26 manuel 15 s sans action : aucune étape auto (' + JSON.stringify({ last: samples.at(-1), idleSent }) + ')');

  // 2. Focus inside iframe + ArrowDown / ArrowUp steps in sync with sentences
  await p.evaluate(() => { const f = document.querySelector('#stage iframe.on'); if (f) f.focus(); });
  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(350);
  const s1 = await usineState(p), p1 = await sentIdx(p);
  if (shotsDir) await p.screenshot({ path: path.join(shotsDir, 'y26-s1-decision.png') });

  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(350);
  const s2 = await usineState(p), p2 = await sentIdx(p);
  if (shotsDir) await p.screenshot({ path: path.join(shotsDir, 'y26-s2-context.png') });

  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(350);
  const s3 = await usineState(p), p3 = await sentIdx(p);
  if (shotsDir) await p.screenshot({ path: path.join(shotsDir, 'y26-s3-swarm.png') });

  await p.keyboard.press('ArrowDown');
  await p.waitForTimeout(350);
  const s4 = await usineState(p), p4 = await sentIdx(p);

  // Rewind: s4 -> s3 -> s2 -> s1 -> s0
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(250);
  const b3 = await usineState(p);
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(250);
  const b2 = await usineState(p);
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(250);
  const b1 = await usineState(p);
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(250);
  const b0 = await usineState(p);

  ok(
    p1.idx === 1 && s1.station === 'decision' && s1.popup && s1.hl.length === 1 &&
    p2.idx === 2 && s2.station === 'context' && s2.popup && s2.hl.length === 1 &&
    p3.idx === 3 && s3.station === 'swarm' && !s3.popup && s3.hl.length === 1 &&
    p4.idx === 4 && s4.station === 'harness' && s4.popup &&
    b3.station === 'swarm' && b2.station === 'context' && b1.station === 'decision' && b0.station === null,
    'y26 ↓/↑ synchronise les étapes aller et retour (s0→s1:decision→s2:context→s3:swarm→s4:harness→s3→s2→s1→s0) ' +
    JSON.stringify({ s1: s1.station, s2: s2.station, s3: s3.station, s4: s4.station, b3: b3.station, b2: b2.station, b1: b1.station, b0: b0.station })
  );

  // 2b. Stations without talks light up too (label framed, drawing in the accent ink, no window): s8 MCP, s9 NHI
  for (let k = 0; k < 8; k++) { await p.keyboard.press('ArrowDown'); await p.waitForTimeout(200); }
  await p.waitForTimeout(350);
  const s8 = await usineState(p), p8 = await sentIdx(p);
  if (shotsDir) await p.screenshot({ path: path.join(shotsDir, 'y26-s8-mcp.png') });
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(350);
  const s9 = await usineState(p), p9 = await sentIdx(p);
  if (shotsDir) await p.screenshot({ path: path.join(shotsDir, 'y26-s9-nhi.png') });
  for (let k = 0; k < 9; k++) { await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150); }
  await p.waitForTimeout(300);
  const z0 = await usineState(p);
  ok(
    p8.idx === 8 && s8.station === 'mcp' && !s8.popup && s8.hl.length === 1 &&
    p9.idx === 9 && s9.station === 'nhi' && !s9.popup && s9.hl.length === 1 && z0.station === null,
    'y26 s8:mcp et s9:nhi s\'allument (cadre + encre accent, sans fenêtre) ' + JSON.stringify({ s8: s8.station, s9: s9.station, hl8: s8.hl, hl9: s9.hl, z0: z0.station })
  );

  // 3. Other usine views (startup26, svc26, seg): stations light up in y26 only, so nothing lights here, whatever the cues
  for (const [view, steps] of [
    ['startup26', [{ down: 1, want: null }, { down: 1, want: null }, { up: 1, want: null }]],
    ['svc26', [{ down: 2, want: null }, { up: 1, want: null }]],
    ['seg', [{ down: 1, want: null }, { down: 1, want: null }, { up: 1, want: null }]]
  ]) {
    await p.evaluate((v) => Deck.go('usine', v), view);
    await p.waitForFunction((v) => Deck.state().view === v && Presenter.state().id === 'usine/' + v, view, { timeout: 10000 });
    await p.waitForTimeout(4000);
    const st0 = await usineState(p);
    const trace = [];
    let viewOk = st0 && st0.station === null && !st0.popup;
    for (const op of steps) {
      const key = op.down ? 'ArrowDown' : 'ArrowUp';
      const n = op.down || op.up;
      for (let k = 0; k < n; k++) { await p.keyboard.press(key); await p.waitForTimeout(250); }
      const st = await usineState(p);
      trace.push({ op, got: st && st.station });
      if (!st || st.station !== op.want || st.popup || st.hl.length) viewOk = false;
    }
    ok(viewOk, 'usine/' + view + ' : aucun poste allumé (hors y26), ni au repos ni sur ↓/↑ (' + JSON.stringify({ idle: st0 && st0.station, trace }) + ')');
  }

  // 4. Remote + Screen sync on usine/y26
  const pScr = await ctx.newPage();
  const pRem = await ctx.newPage();
  await pRem.setViewportSize({ width: 390, height: 844 });
  await pScr.goto(BASE + '?role=screen&sound=0&sync=0&at=usine/y26');
  await pRem.goto(BASE + '?role=remote&sync=0&at=usine/y26');
  for (const pg of [pScr, pRem]) {
    await pg.waitForFunction(() => window.Deck && window.Presenter && window.DeckSync && Deck.state().view === 'y26' && Presenter.state().id === 'usine/y26', null, { timeout: 20000 });
  }
  await pRem.waitForFunction(() => getComputedStyle(document.getElementById('sync-ui')).display !== 'none', null, { timeout: 10000 });
  await pScr.waitForTimeout(3500);
  const scrIdle = await usineState(pScr), remIdle = await usineState(pRem);
  await pRem.click('#sync-next-s');
  await pScr.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 6000 });
  await pScr.waitForTimeout(300);
  const scrS1 = await usineState(pScr), remS1 = await usineState(pRem);
  await pRem.click('#sync-next-s');
  await pScr.waitForFunction(() => DeckSync.state().sentence === 2, null, { timeout: 6000 });
  await pScr.waitForTimeout(300);
  const scrS2 = await usineState(pScr), remS2 = await usineState(pRem);
  await pRem.click('#sync-prev-s');
  await pScr.waitForFunction(() => DeckSync.state().sentence === 1, null, { timeout: 6000 });
  await pScr.waitForTimeout(300);
  const scrBack = await usineState(pScr), remBack = await usineState(pRem);
  await pRem.close(); await pScr.close();
  ok(
    scrIdle.station === null && remIdle.station === null &&
    scrS1.station === 'decision' && remS1.station === 'decision' &&
    scrS2.station === 'context' && remS2.station === 'context' &&
    scrBack.station === 'decision' && remBack.station === 'decision',
    'remote + screen sync y26 : stable au repos, avance/recule sur phrase (' + JSON.stringify({ scrIdle: scrIdle.station, scrS1: scrS1.station, scrS2: scrS2.station, scrBack: scrBack.station }) + ')'
  );

  // 5. 3D mode on usine/y26: no auto-tour in manual mode (6 s), ArrowDown focuses decision and holds steady
  const ctx3d = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p3d = await ctx3d.newPage();
  p3d.on('pageerror', (e) => errs.push('3d:' + e.message));
  await p3d.goto(BASE + '?cine-force=1&at=usine/y26');
  await p3d.waitForFunction(() => window.Deck && window.Cinematic && window.Presenter && Deck.state().view === 'y26' && Presenter.state().id === 'usine/y26', null, { timeout: 20000 });
  await p3d.evaluate(() => Cinematic.enter());
  await p3d.waitForFunction(() => { const s = Cinematic.stats(); return s && s.active && s.tx >= 0.99 && s.frames > 0; }, null, { timeout: 60000 });
  await p3d.waitForTimeout(6000);
  const cIdle = await p3d.evaluate(() => Cinematic.stats().focus);
  await p3d.keyboard.press('ArrowDown');
  await p3d.waitForFunction(() => { const s = Cinematic.stats(); return s && s.focus && s.focus.src === 'narration' && s.focus.stop != null; }, null, { timeout: 10000 }).catch(() => {});
  await p3d.waitForTimeout(3500);
  const cS1 = await p3d.evaluate(() => Cinematic.stats().focus);
  await p3d.keyboard.press('ArrowUp');
  await p3d.waitForFunction(() => { const s = Cinematic.stats(); return s && s.focus && s.focus.stop === null; }, null, { timeout: 10000 }).catch(() => {});
  const cS0 = await p3d.evaluate(() => Cinematic.stats().focus);
  await p3d.evaluate(() => Cinematic.exit());
  await ctx3d.close();
  ok(
    cIdle && cIdle.src === null && cIdle.stop === null &&
    cS1 && cS1.src === 'narration' && cS1.stop != null &&
    cS0 && cS0.stop === null,
    '3D usine/y26 : aucun tour auto en manuel (6 s), ↓ focalise la phrase et tient la pose, ↑ revient au plan large (' + JSON.stringify({ cIdle, cS1, cS0 }) + ')'
  );

  ok(errs.length === 0, 'aucune erreur console (' + errs.join(' | ') + ')');
  await ctx.close();
} finally {
  await b.close();
}

process.exit(bad ? 1 : 0);
