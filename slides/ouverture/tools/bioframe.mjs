// Captures the first image of the built bio slide, to compare with this slide's last frame.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(import.meta.url); const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const exe = process.env.CHROMIUM || fs.globSync(process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-*/*/chrome-headless-shell')[0];
const b = await chromium.launch({ executablePath: exe, args: ['--enable-unsafe-swiftshader'] }), p = await (await b.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
await p.goto('file://' + path.join(root, '../bio/dist/bio.html')); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(root, 'shots/bio-first.png') }); await b.close();
