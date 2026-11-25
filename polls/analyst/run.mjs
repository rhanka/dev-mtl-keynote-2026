#!/usr/bin/env node
// Lanceur léger du script d'analyse sur le laptop de scène (/dev/mtl 2026).
// Usage :
//   POLLS_API_URL=https://feedbacks.sent-tech.ca POLLS_ADMIN_TOKEN=... LLM_MESH_TOKEN=... node polls/analyst/run.mjs
// Options : --once (une passe et quitte), --dry-run (affiche le JSON sans POST)
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname);
const serverDir = path.resolve(here, '..', 'server');
const bundlePath = path.join(serverDir, 'dist', 'poll-analyst.mjs');

if (!fs.existsSync(bundlePath)) {
  const build = spawnSync(process.execPath, [path.join(serverDir, 'build.mjs')], {
    stdio: 'inherit',
  });
  if (build.status !== 0) process.exit(build.status ?? 1);
}

const run = spawnSync(process.execPath, [bundlePath, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: process.env,
});
process.exit(run.status ?? 0);
