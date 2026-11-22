// Checks the 'sequence' message, the 'anim' message before 'enter', and Space pressed during a jump.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/antoinefa/src/bpmn-canvas/node_modules/playwright-core');
const here = path.dirname(new URL(import.meta.url).pathname);
const exe = fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1600, height: 944 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message));
await p.goto('file://' + path.join(here, '../dist/host-demo.html')); await p.waitForTimeout(3500);
const f = p.frames()[1];
const st = () => f.evaluate(() => { const s = window.BioSlide.state(); return s.anim + ' ' + s.seg + ' t=' + s.t.toFixed(1) + (s.playing ? ' play' : ' stop') + (s.scrubbing ? ' scrub' : ''); });
const send = (m) => p.evaluate((m) => { m.slide = 'bio'; document.getElementById('f').contentWindow.postMessage(m, '*'); }, m);
const msgs = () => p.evaluate(() => window.__msgs.map((m) => m.type + (m.direction ? ':' + m.direction : '') + (m.view ? ':' + m.view : '') + (m.step != null ? '#' + m.step + '/' + m.steps : '')).join(' | '));
const clear = () => p.evaluate(() => { window.__msgs.length = 0; });
console.log('ready labels', await p.evaluate(() => JSON.stringify(window.__msgs[0].labels).slice(0, 160)));
await send({ type: 'anim', anim: 'ledger' }); await send({ type: 'sequence', views: ['2016', '1994', '2026'] }); await send({ type: 'enter', from: 'start' }); await p.waitForTimeout(600);
console.log('after anim+sequence+enter:', await st());
await clear(); await send({ type: 'prev' }); await p.waitForTimeout(300); console.log('prev at walk start ->', await msgs());
await clear(); await send({ type: 'next' }); await p.waitForTimeout(7500); console.log('played 2016, then cut ->', await st(), '|', await msgs());
await clear(); await send({ type: 'next' }); await p.waitForTimeout(1500); console.log('next (skip to 3rd) ->', await st());
await send({ type: 'enter', from: 'end' }); await p.waitForTimeout(500); await clear(); await send({ type: 'next' }); await p.waitForTimeout(300); console.log('next at walk end ->', await st(), '|', await msgs());
await send({ type: 'sequence', views: [] }); await send({ type: 'anim', anim: 'tower' }); await send({ type: 'enter', from: 'start' }); await p.waitForTimeout(600); console.log('default again:', await st());
// Space during a jump: must finish the jump, then toggle
await f.evaluate(() => window.BioSlide.seek(6, false)); await p.waitForTimeout(400); await f.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))); await p.waitForTimeout(700);
console.log('7 then Space after 400 ms ->', await st());
console.log('errors', JSON.stringify(errs)); await b.close();
