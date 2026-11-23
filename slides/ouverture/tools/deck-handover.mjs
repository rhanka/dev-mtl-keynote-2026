// Captures the hand-over ouverture -> bio inside the built deck (site/), without touching it.
// Usage: PLAYWRIGHT_CORE=... node tools/deck-handover.mjs   (run `npm run build` at the repository root first)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), out = path.join(root, 'shots');
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }), p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await p.goto('file://' + path.join(root, '../../site/index.html') + '#auto=0'); await p.waitForFunction(() => window.Deck && !Deck.state().transition, null, { timeout: 20000 }); await p.waitForTimeout(2500);
const st = () => p.evaluate(() => { const s = Deck.state(); return s.slide + '/' + s.view + (s.transition ? '/T' : ''); });
console.log('start', await st()); await p.screenshot({ path: path.join(out, 'deck-conf.png') });
await p.click('#next'); await p.waitForTimeout(1800); console.log(await st()); await p.click('#next'); await p.waitForTimeout(1800); console.log(await st()); await p.screenshot({ path: path.join(out, 'deck-qui.png') });
await p.evaluate(() => { window.__ev = []; Deck.on((e) => __ev.push(e.type + ':' + (e.phase || e.by || '') + (e.ms ? ':' + Math.round(e.ms) : ''))); });
await p.click('#next'); for (const ms of [300, 700, 1000, 1150, 1400, 2200]) { await p.waitForTimeout(ms - (globalThis.__t || 0)); globalThis.__t = ms; console.log(ms, await st()); await p.screenshot({ path: path.join(out, 'deck-handover-' + ms + '.png') }); }
console.log(await p.evaluate(() => __ev.join(' ')));
await p.click('#prev'); await p.waitForTimeout(2500); console.log('prev from bio:', await st()); await p.screenshot({ path: path.join(out, 'deck-back.png') });
console.log('errors:', errs.length, errs.join(' | ')); await b.close();
