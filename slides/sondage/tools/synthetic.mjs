// Regenerates data/synthetic.json: the illustrative synthesis shown by the results slide while the real poll has not
// produced one (deterministic: calibrated generator polls/src/sim-engine.js, default seed and count of polls/server/src/ops.ts,
// facts by the deterministic rules of the poll backend). The file is committed; the slide build only reads it.
//   node slides/sondage/tools/synthetic.mjs      (needs review/node_modules/esbuild: `npm --prefix review ci --ignore-scripts`)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { spawnSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '..'), repo = path.join(root, '../..');
const esbuild = createRequire(path.join(repo, 'review/package.json'))('esbuild');
const out = path.join(root, 'dist/.synthetic.mjs');
await esbuild.build({ entryPoints: [path.join(here, 'synthetic.entry.ts')], outfile: out, bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'warning', loader: { '.md': 'text' } });
const r = spawnSync(process.execPath, [out], { encoding: 'utf8', maxBuffer: 1 << 26 }); fs.rmSync(out, { force: true });
if (r.status !== 0) { console.error(r.stderr); process.exit(1); }
const j = JSON.parse(r.stdout);
if (j.slide.source === 'empty' || j.slide.fr.facts.length < 3) throw new Error('synthetic synthesis has fewer than 3 facts');
fs.writeFileSync(path.join(root, 'data/synthetic.json'), r.stdout);
console.log('data/synthetic.json:', j.count, 'synthetic answers, seed', j.seed + ';', j.slide.fr.facts.length, 'facts:', j.slide.fr.title);
