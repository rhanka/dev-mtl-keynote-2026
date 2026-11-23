// npm run review  ->  installs review/'s own dependencies on first use (they are not the site's: the root package.json and
// the Pages workflow never see them), then starts review/server.mjs.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname);
if (!fs.existsSync(path.join(here, 'node_modules/@sentropic/comments')) || !fs.existsSync(path.join(here, 'node_modules/esbuild'))) {
  console.log('review: installing review/ dependencies (first run) ...');
  const ci = (extra) => spawnSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund', ...extra], { cwd: here, stdio: 'inherit' }).status === 0;
  // Second try with a private cache: a home npm cache left with root-owned files makes the first one fail.
  if (!ci([]) && !ci(['--cache', path.join(os.tmpdir(), 'dev-mtl-review-npm-cache')])) { console.error('review: `npm ci` failed in review/'); process.exit(1); }
}
await import('./server.mjs');
