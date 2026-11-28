// Restores the files that are not in the public repository (third-party media, speakers' photos, the speaker's voice
// and likeness, internal notes) from the private S3 bucket, as listed in assets/manifest.json, and verifies each one
// by its sha256. Then, with --derive, rebuilds the bundles that inline them (manifest "derived") when they are missing.
//
//   node tools/assets-pull.mjs [--all] [--group <id>]... [--derive] [--dry-run] [--strict] [--jobs <n>]
//
//   (default)  the groups the site build needs (ci: "s3"), plus with --derive the groups (ci: "derive") of the
//              derived bundles that are missing
//   --all      every group, archives included (ci: "archive"): an owner restoring a full working copy
//   --group    only these groups (repeatable)
//   --derive   then run the "derived" builds whose outputs are missing (CI: after the pull, before `npm run build`)
//   --dry-run  report only: no network, no write
//   --strict   a present file whose sha256 differs from the manifest is an error (default: warning, the local file wins)
//
// A file already present with the right sha256 is skipped, so the tool is a no-op (and needs no secret) while the
// files are still in the tree. Secrets are only required when something has to be downloaded: their absence is a
// clear error (exit 2) once the manifest says storage.required: true (after the history rewrite), a warning before. Environment: see tools/assets-lib.mjs (ASSETS_S3_ENDPOINT, ASSETS_S3_BUCKET, ASSETS_S3_KEY,
// ASSETS_S3_SECRET, optional ASSETS_S3_REGION).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { root, readManifest, fileSha, sha256, s3Config, s3Get, objectKey, pool, ENV_NAMES } from './assets-lib.mjs';

const argv = process.argv.slice(2), has = (f) => argv.includes(f);
const groupsArg = argv.flatMap((a, i) => (a === '--group' ? [argv[i + 1]] : []));
const jobsArg = argv.indexOf('--jobs'), JOBS = jobsArg >= 0 ? +argv[jobsArg + 1] : 8;
const DRY = has('--dry-run'), STRICT = has('--strict'), GHA = !!process.env.GITHUB_ACTIONS;

const m = readManifest();
const groups = new Map(m.groups.map((g) => [g.id, g]));
// storage.required (manifest): false while the files are still committed (before the history rewrite), true after it.
// ASSETS_REQUIRED=1 forces it. When required, a missing file without S3 access is an error (exit 2); otherwise a warning.
const REQUIRED = process.env.ASSETS_REQUIRED === '1' || m.storage.required === true;
for (const g of groupsArg) if (!groups.has(g)) { console.error(`unknown group: ${g}`); process.exit(1); }
// ci "derive": only needed to rebuild a derived bundle; pulled when --derive finds one of its outputs missing
const needByDerive = new Set(has('--derive') ? (m.derived || []).filter((d) => d.outputs.some((o) => !fs.existsSync(path.join(root, o)))).flatMap((d) => d.inlines || []) : []);
const wanted = (g) => (groupsArg.length ? groupsArg.includes(g.id) : has('--all') || g.ci === 's3' || (g.ci === 'derive' && needByDerive.has(g.id)));

const todo = [], mismatched = []; let ok = 0;
for (const f of m.files) {
  const g = groups.get(f.group);
  if (!g) { console.error(`${f.path}: unknown group ${f.group}`); process.exit(1); }
  if (!wanted(g)) continue;
  const abs = path.join(root, f.path);
  if (!fs.existsSync(abs)) { todo.push(f); continue; }
  if (fileSha(abs) === f.sha256) { ok++; continue; }
  mismatched.push(f);
}
for (const f of mismatched.slice(0, 5)) console.warn(`${GHA ? (STRICT ? '::error::' : '::warning::') : (STRICT ? 'error: ' : 'warning: ')}${f.path} differs from the manifest (local file kept; run tools/assets-push.mjs if it is the new version)`);
if (mismatched.length > 5) console.warn(`${GHA ? '::warning::' : 'warning: '}${mismatched.length - 5} more file(s) differ from the manifest (refresh: node tools/assets-push.mjs --manifest-only --prune)`);
if (STRICT && mismatched.length) process.exit(1);
console.log(`assets: ${ok} present and verified, ${mismatched.length} locally modified, ${todo.length} to download`);
if (GHA && !todo.length && s3Config().missing.length) console.log(`::warning title=assets-pull::no S3 secret set; fine while every asset is committed (before the history rewrite), required after`);

if (todo.length) {
  const cfg = s3Config();
  if (DRY) { for (const f of todo) console.log(`would download ${f.path} (${f.size} B, ${f.group})`); }
  else if (cfg.missing.length && !REQUIRED) {
    // before the history rewrite every asset is still committed: a manifest entry absent from the tree is a stale entry
    // (a take renamed or removed since the last assets-push), not something the build needs from the bucket
    for (const f of todo) console.warn(`${GHA ? '::warning::' : 'warning: '}${f.path} listed in assets/manifest.json but absent from the tree; no S3 access configured, skipped (storage.required is false). Refresh: node tools/assets-push.mjs --manifest-only --prune`);
  }
  else if (cfg.missing.length) {
    const msg = `${todo.length} file(s) missing from the tree and no S3 access: set ${cfg.missing.join(', ')}` +
      ` (CI: repository secrets ${ENV_NAMES.join(', ')}; locally: the git-ignored .env). First missing: ${todo.slice(0, 5).map((f) => f.path).join(', ')}`;
    console.error(GHA ? `::error title=assets-pull::${msg}` : `assets: ${msg}`);
    process.exit(2);
  } else {
    let bytes = 0, failed = 0;
    await pool(todo, JOBS, async (f) => {
      try {
        const buf = await s3Get(cfg, objectKey(m, f.sha256));
        const got = sha256(buf);
        if (got !== f.sha256) throw new Error(`sha256 mismatch (got ${got})`);
        const abs = path.join(root, f.path), tmp = abs + '.part-' + process.pid;
        fs.mkdirSync(path.dirname(abs), { recursive: true });
        fs.writeFileSync(tmp, buf); fs.renameSync(tmp, abs);
        bytes += buf.length;
      } catch (e) { failed++; console.error(`${f.path}: ${e.message}`); }
    });
    if (failed) { console.error(`assets: ${failed} download(s) failed`); process.exit(1); }
    console.log(`assets: ${todo.length} file(s) downloaded and verified, ${(bytes / 1e6).toFixed(1)} MB`);
  }
}

if (has('--derive')) {
  const git = (args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  const dirty = () => new Set((git(['diff', '--name-only']).stdout || '').split('\n').filter(Boolean));
  for (const d of m.derived || []) {
    const missing = d.outputs.filter((o) => !fs.existsSync(path.join(root, o)));
    if (!missing.length) { console.log(`derive ${d.id}: present`); continue; }
    if (DRY) { console.log(`derive ${d.id}: would run \`${d.command.join(' ')}\` (cwd ${d.cwd}) for ${missing.join(', ')}`); continue; }
    const before = dirty();
    const r = spawnSync(d.command[0] === 'node' ? process.execPath : d.command[0], d.command.slice(1), { cwd: path.join(root, d.cwd), stdio: 'inherit' });
    if (r.status !== 0) { console.error(`derive ${d.id}: \`${d.command.join(' ')}\` failed (${r.status})`); process.exit(1); }
    const still = d.outputs.filter((o) => !fs.existsSync(path.join(root, o)));
    if (still.length) { console.error(`derive ${d.id}: outputs still missing: ${still.join(', ')}`); process.exit(1); }
    // a build may also refresh committed files (figures, layouts): keep the committed version of those it touched
    const touched = [...dirty()].filter((p) => !before.has(p) && !d.outputs.includes(p));
    if (touched.length) { git(['checkout', '--', ...touched]); console.log(`derive ${d.id}: restored committed ${touched.join(', ')}`); }
    console.log(`derive ${d.id}: built ${missing.join(', ')}`);
  }
}
