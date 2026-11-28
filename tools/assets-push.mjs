// Owner / operator side of tools/assets-pull.mjs: scans the local files of every group of assets/manifest.json,
// uploads to the private S3 bucket the contents it does not hold yet (content-addressed: <prefix><sha256>), and
// rewrites the manifest "files" list (path, sha256, size, group).
//
//   node tools/assets-push.mjs [--manifest-only] [--dry-run] [--group <id>]... [--jobs <n>]
//
//   --manifest-only  recompute the manifest from the local files, no network (no secret needed)
//   --dry-run        show what would be uploaded and how the manifest would change; no network, no write
//   --group          only these groups (the others keep their manifest entries)
//   --prune          drop the entries whose file is gone locally (renamed / removed takes); without it they are kept
//
// Needs the read-write key (ASSETS_S3_KEY / ASSETS_S3_SECRET of the owner, never the CI read-only key) except with
// --manifest-only / --dry-run. A path listed in the manifest but absent locally keeps its entry (warning): pull it
// first, or delete the entry by hand when the file is gone for good. Objects are never deleted from the bucket.
import fs from 'node:fs';
import path from 'node:path';
import { root, readManifest, writeManifest, expand, fileSha, s3Config, s3Head, s3Put, objectKey, pool } from './assets-lib.mjs';

const argv = process.argv.slice(2), has = (f) => argv.includes(f);
const only = argv.flatMap((a, i) => (a === '--group' ? [argv[i + 1]] : []));
const jobsArg = argv.indexOf('--jobs'), JOBS = jobsArg >= 0 ? +argv[jobsArg + 1] : 4;
const LOCAL = has('--manifest-only') || has('--dry-run');

const m = readManifest();
for (const g of only) if (!m.groups.some((x) => x.id === g)) { console.error(`unknown group: ${g}`); process.exit(1); }
const inScope = (id) => !only.length || only.includes(id);
const old = new Map(m.files.map((f) => [f.path, f]));
const next = m.files.filter((f) => !inScope(f.group));
const claimed = new Map();
for (const g of m.groups) {
  if (!inScope(g.id)) continue;
  const local = new Set(expand(g.include, g.exclude));
  for (const p of local) {
    if (claimed.has(p)) { console.error(`${p}: matched by groups ${claimed.get(p)} and ${g.id}`); process.exit(1); }
    claimed.set(p, g.id);
    const abs = path.join(root, p);
    next.push({ path: p, sha256: fileSha(abs), size: fs.statSync(abs).size, group: g.id });
  }
  for (const f of m.files) if (f.group === g.id && !local.has(f.path)) {
    if (has('--prune')) { console.log(`pruned: ${f.path} (absent locally)`); continue; }
    console.warn(`warning: ${f.path} absent locally, entry kept (--prune drops it)`); next.push(f);
  }
}
next.sort((a, b) => (a.path < b.path ? -1 : 1));

const added = next.filter((f) => !old.has(f.path)), changed = next.filter((f) => old.has(f.path) && old.get(f.path).sha256 !== f.sha256);
console.log(`manifest: ${next.length} files (${added.length} new, ${changed.length} changed), ${(next.reduce((s, f) => s + f.size, 0) / 1e6).toFixed(1)} MB`);

const uniq = [...new Map(next.filter((f) => fs.existsSync(path.join(root, f.path))).map((f) => [f.sha256, f])).values()];
if (has('--dry-run')) { for (const f of [...added, ...changed]) console.log(`would upload ${f.path} -> ${objectKey(m, f.sha256)}`); process.exit(0); }
if (!LOCAL) {
  const cfg = s3Config();
  if (cfg.missing.length) { console.error(`assets-push: set ${cfg.missing.join(', ')} (owner read-write key, git-ignored .env)`); process.exit(2); }
  let up = 0, bytes = 0, failed = 0;
  await pool(uniq, JOBS, async (f) => {
    const k = objectKey(m, f.sha256);
    try {
      if (await s3Head(cfg, k)) return;
      const buf = fs.readFileSync(path.join(root, f.path));
      if (fileSha(path.join(root, f.path)) !== f.sha256) throw new Error('changed while pushing');
      await s3Put(cfg, k, buf); up++; bytes += buf.length;
    } catch (e) { failed++; console.error(`${f.path}: ${e.message}`); }
  });
  console.log(`assets-push: ${up} object(s) uploaded, ${(bytes / 1e6).toFixed(1)} MB; ${uniq.length - up - failed} already in the bucket`);
  if (failed) { console.error(`assets-push: ${failed} upload(s) failed, manifest not written`); process.exit(1); }
}
m.files = next;
writeManifest(m);
console.log('assets/manifest.json written');
