// Drives dist/host-demo.html through its own buttons and checks what the embedded slide reports.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('/home/antoinefa/src/bpmn-canvas/node_modules/playwright-core');
const here = path.dirname(new URL(import.meta.url).pathname);
const exe = fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: 1600, height: 944 } });
const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
const ext = []; p.on('request', (r) => { if (!/^(file:|data:|blob:|about:)/.test(r.url())) ext.push(r.url()); });
await p.goto('file://' + path.join(here, '../dist/host-demo.html')); await p.waitForTimeout(4000);
const last = () => p.evaluate(() => JSON.stringify(window.__msgs.slice(-1)[0]).slice(0, 170));
const step = async (label, sel) => { await p.click(sel); await p.waitForTimeout(2800); console.log(label, await last()); };
console.log('start', await last());
await step('prev@first', '#p');
for (let i = 1; i <= 5; i++) { await step('next' + i, '#n'); await p.screenshot({ path: path.join(here, '../shots/hostcheck-' + i + '.png') }); }
await step('goto bios', '[data-v=bios]');
await step('goto people', '[data-v=people]');
// Interrupt transitions: rapid mixed navigation.
for (let i = 0; i < 40; i++) await p.click(['#n', '#p', '[data-v=people]', '[data-v=agenda]', '[data-v=bios]'][i * 7 % 5]);
await step('after burst -> agenda', '[data-v=agenda]');
console.log('errors', errs, 'external', ext); await b.close();
