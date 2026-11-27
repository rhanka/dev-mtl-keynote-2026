// Recomputes the 2025-2026 figures shown on the bio slide. Read-only: `gh api` GETs, `git` plumbing
// (rev-list, ls-tree, cat-file) on local clones, public npm registry / download API.
// Usage: node data/collect.mjs [commits] [sloc] [npm]      (no argument = all three)
// Output: data/raw/*.json (aggregates and public names only; no commit message, no file content).
//
// METHOD
// - Repositories: owned by the GitHub account `rhanka`, PUBLIC, not forks, pushed since 2025-01-01.
//   Excluded: private repositories (which includes every client repository), forks, organisation repositories.
// - Commits: every commit reachable from the DEFAULT branch as GitHub lists it today (rewritten history is
//   therefore not counted), author date >= 2025-01-01, de-duplicated by SHA across repositories, bucketed by
//   author-date month (UTC). Counted when the GitHub author login is `rhanka` or the git author name is one of
//   AUTHOR_NAMES. Bots and other contributors are excluded. Agent-written commits made under his identity
//   are INCLUDED: git cannot tell them apart.
// - SLOC: non-blank lines (comments included) of source files in the tree of the last first-parent commit of
//   the default branch before each month end, read from a local clone (clones and worktrees of the same
//   repository are equivalent: objects are addressed by SHA). See CODE_EXT / EXCLUDE below.
// - npm: packages whose registry metadata points to a counted repository or sits in the @sentropic scope.
//   Downloads come from api.npmjs.org and include mirrors, bots and CI installs.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const RAW = path.join(here, 'raw');
const SRC = path.join(process.env.HOME, 'src');
const OWNER = 'rhanka';
const SINCE = '2025-01-01T00:00:00Z';
const AUTHOR_NAMES = new Set(['Fabien Antoine', 'antoinefa', 'rhanka']);
// never opened: client clones (private pattern PROD_CLIENT_RE of the git-ignored .env, see tools/productivity.mjs) and Cour-de-cassation
if (!process.env.PROD_CLIENT_RE) { console.error('PROD_CLIENT_RE missing: set the private client-repository pattern (git-ignored .env)'); process.exit(2); }
const CLIENT_DIR = new RegExp(process.env.PROD_CLIENT_RE), SKIP_DIR = { test: (d) => CLIENT_DIR.test(d) || d === 'Cour-de-cassation' };
const want = (k) => process.argv.length <= 2 || process.argv.includes(k);
const gh = (args) => execFileSync('gh', ['api', ...args], { encoding: 'utf8', maxBuffer: 1 << 30 });
const git = (dir, args, opt = {}) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'ignore'], ...opt });
const save = (name, obj) => fs.writeFileSync(path.join(RAW, name), JSON.stringify(obj, null, 1));
const load = (name) => JSON.parse(fs.readFileSync(path.join(RAW, name), 'utf8'));
const months = []; for (let y = 2025; y <= 2026; y++) for (let m = 1; m <= (y === 2026 ? 11 : 12); m++) months.push(`${y}-${String(m).padStart(2, '0')}`);

function repos() {
  const all = JSON.parse('[' + gh(['--paginate', 'user/repos?affiliation=owner&per_page=100', '--jq', '.[] | {name, private, fork, default_branch, created_at, pushed_at}']).trim().split('\n').join(',') + ']');
  const kept = all.filter((r) => !r.private && !r.fork && r.pushed_at >= '2025-01-01');
  return { kept, excluded: { private: all.filter((r) => r.private).length, forks: all.filter((r) => r.fork && !r.private).length, inactiveSince2025: all.filter((r) => !r.private && !r.fork && r.pushed_at < '2025-01-01').length } };
}

if (want('commits')) {
  const { kept, excluded } = repos();
  const seen = new Set(); const perRepo = {}; const byMonth = {}; const byMonthAll = {}; let dup = 0, others = 0, bots = 0, merges = 0;
  const heads = {};
  for (const r of kept) {
    let lines;
    try {
      lines = gh(['--paginate', `repos/${OWNER}/${r.name}/commits?sha=${encodeURIComponent(r.default_branch)}&since=${SINCE}&per_page=100`, '--jq',
        '.[] | [.sha, .commit.author.date, (.author.login // ""), .commit.author.name, (.parents|length)] | @tsv']).trim().split('\n').filter(Boolean);
    } catch (e) { perRepo[r.name] = { error: 'not listed (empty repository or API error)' }; continue; }
    const pr = perRepo[r.name] = { total: 0, his: 0, byMonth: {} };
    for (const l of lines) {
      const [sha, date, login, name, np] = l.split('\t');
      if (!heads[r.name]) heads[r.name] = sha;
      if (date < SINCE) continue;
      if (seen.has(sha)) { dup++; continue; } seen.add(sha);
      pr.total++;
      const mo = date.slice(0, 7);
      byMonthAll[mo] = (byMonthAll[mo] || 0) + 1;
      const bot = /\[bot\]$/.test(login) || /\[bot\]$/.test(name);
      const his = !bot && (login === OWNER || AUTHOR_NAMES.has(name));
      if (bot) bots++; else if (!his) others++;
      if (!his) continue;
      if (+np > 1) merges++;
      pr.his++; pr.byMonth[mo] = (pr.byMonth[mo] || 0) + 1; byMonth[mo] = (byMonth[mo] || 0) + 1;
    }
    console.log(r.name, pr.total, pr.his);
  }
  const year = (y) => Object.entries(byMonth).filter(([k]) => k.startsWith(y)).reduce((a, [, v]) => a + v, 0);
  save('commits.json', { collectedAt: new Date().toISOString(), since: SINCE, repositories: kept.map((r) => ({ name: r.name, default_branch: r.default_branch, created: r.created_at.slice(0, 10) })), excluded,
    duplicatesRemoved: dup, bots, otherAuthors: others, mergeCommitsIncluded: merges, byMonth, byMonthAllAuthors: byMonthAll, year2025: year('2025'), year2026: year('2026'), perRepo });
  save('heads.json', heads);
  console.log('2025:', year('2025'), '2026:', year('2026'), 'dups', dup);
}

// ---------- SLOC ----------
const CODE_EXT = new Set('ts tsx js jsx mjs cjs svelte vue py rs go java kt c cc cpp h hpp cs rb php sh bash sql css scss sass less html htm astro'.split(' '));
const DOC_EXT = new Set(['md', 'mdx']);
const EXCLUDE = /(^|\/)(node_modules|dist|build|out|vendor|vendored|third_party|\.next|\.svelte-kit|coverage|__snapshots__|generated|__generated__|\.yarn|target|fixtures|data|datasets|public\/assets|static\/assets|\.track|\.h2a)\/|\.min\.(js|css)$|\.(lock|map|snap)$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock)$|\.(gen|generated|pb)\.[a-z]+$|\.d\.ts$|(^|\/)three\.module/;
const MAX_BYTES = 1_000_000;     // larger files are treated as data / bundles
const MAX_AVG_LINE = 400;        // minified
const MAX_LINES = 20000;         // one file above this is treated as generated

function localClones() {
  const map = {};
  for (const d of fs.readdirSync(SRC)) {
    if (SKIP_DIR.test(d)) continue;
    const p = path.join(SRC, d); if (!fs.existsSync(path.join(p, '.git'))) continue;
    let u = ''; try { u = git(p, ['remote', 'get-url', 'origin']).trim(); } catch { continue; }
    const m = u.match(/github\.com[:/]rhanka\/([^/.]+)(\.git)?$/); if (!m) continue;
    (map[m[1]] = map[m[1]] || []).push(p);
  }
  return map;
}
function countBlobs(dir, shas, cache) {
  const need = shas.filter((s) => !(s in cache)); if (!need.length) return;
  const r = spawnSync('git', ['-C', dir, 'cat-file', '--batch'], { input: need.join('\n') + '\n', maxBuffer: 3e9, stdio: ['pipe', 'pipe', 'ignore'] });
  const buf = r.stdout; let o = 0;
  while (o < buf.length) {
    const nl = buf.indexOf(10, o); const head = buf.toString('latin1', o, nl).split(' ');
    if (head[1] === 'missing') { cache[head[0]] = null; o = nl + 1; continue; }
    const size = +head[2]; const start = nl + 1, end = start + size;
    let lines = 0, nonblank = 0, inLine = false, bin = false;
    for (let i = start; i < end; i++) { const c = buf[i]; if (c === 0) { bin = true; break; } if (c === 10) { lines++; if (inLine) nonblank++; inLine = false; } else if (c !== 32 && c !== 9 && c !== 13) inLine = true; }
    if (inLine) { nonblank++; lines++; }
    cache[head[0]] = bin || (lines && size / lines > MAX_AVG_LINE) || lines > MAX_LINES ? null : nonblank;
    o = end + 1;
  }
}
if (want('sloc')) {
  const commits = load('commits.json'); const heads = load('heads.json'); const clones = localClones();
  const out = { collectedAt: new Date().toISOString(), definition: 'non-blank lines, comments included, default branch, tree at month end', codeExtensions: [...CODE_EXT], excluded: EXCLUDE.source, limits: { MAX_BYTES, MAX_AVG_LINE, MAX_LINES }, perRepo: {}, notMeasured: [] };
  for (const r of commits.repositories) {
    const dirs = clones[r.name]; const head = heads[r.name];
    if (!dirs || !head) { out.notMeasured.push({ name: r.name, why: !dirs ? 'no local clone' : 'no commit since 2025' }); continue; }
    let dir = dirs.find((d) => { try { git(d, ['cat-file', '-e', head + '^{commit}']); return true; } catch { return false; } });
    let ref = head, stale = false;
    if (!dir) { dir = dirs[0]; stale = true; try { ref = git(dir, ['rev-parse', `origin/${r.default_branch}`]).trim(); } catch { out.notMeasured.push({ name: r.name, why: 'no usable ref' }); continue; } }
    const cache = {}; const pm = {}; const trees = {};
    for (const mo of months) {
      const [y, m] = mo.split('-').map(Number); const end = new Date(Date.UTC(y, m, 1)).toISOString();
      let c = ''; try { c = git(dir, ['rev-list', '-1', '--first-parent', `--before=${end}`, ref]).trim(); } catch {}
      if (!c) { pm[mo] = null; continue; }
      const files = git(dir, ['ls-tree', '-r', '-l', c]).split('\n').filter(Boolean).map((l) => { const m2 = l.match(/^(\d+) (\w+) ([0-9a-f]+)\s+(\S+)\t(.*)$/); return m2 && m2[2] === 'blob' ? { sha: m2[3], size: +m2[4], p: m2[5] } : null; }).filter(Boolean);
      trees[mo] = files.filter((f) => !EXCLUDE.test(f.p) && f.size <= MAX_BYTES).map((f) => ({ ...f, ext: (f.p.match(/\.([A-Za-z0-9]+)$/) || [, ''])[1].toLowerCase() })).filter((f) => CODE_EXT.has(f.ext) || DOC_EXT.has(f.ext));
    }
    const allShas = [...new Set(Object.values(trees).flat().map((f) => f.sha))];
    for (let i = 0; i < allShas.length; i += 20000) countBlobs(dir, allShas.slice(i, i + 20000), cache);
    for (const mo of months) {
      if (!trees[mo]) continue; let code = 0, docs = 0, files = 0, tests = 0; const byExt = {};
      for (const f of trees[mo]) { const n = cache[f.sha]; if (n == null) continue; if (DOC_EXT.has(f.ext)) { docs += n; continue; } code += n; files++; byExt[f.ext] = (byExt[f.ext] || 0) + n; if (/(^|\/)(tests?|__tests__|e2e|spec)\/|\.(test|spec)\.[a-z]+$/.test(f.p)) tests += n; }
      pm[mo] = { code, tests, docs, files, byExt };
    }
    out.perRepo[r.name] = { stale, byMonth: pm };
    const last = pm[months[months.length - 1]]; console.log(r.name, stale ? '(stale clone)' : '', last && last.code, last && last.docs);
  }
  out.byMonth = {}; for (const mo of months) { let code = 0, docs = 0, tests = 0; for (const r of Object.values(out.perRepo)) { const v = r.byMonth[mo]; if (v) { code += v.code; docs += v.docs; tests += v.tests; } } out.byMonth[mo] = { code, tests, docs }; }
  save('sloc.json', out); console.log(JSON.stringify(out.byMonth));
}

// ---------- npm ----------
if (want('npm')) {
  const commits = load('commits.json'); const heads = load('heads.json'); const clones = localClones();
  const names = new Set();
  for (const r of commits.repositories) {
    const dirs = clones[r.name]; if (!dirs) continue; const dir = dirs[0]; let ref = heads[r.name];
    try { git(dir, ['cat-file', '-e', ref + '^{commit}']); } catch { try { ref = git(dir, ['rev-parse', `origin/${r.default_branch}`]).trim(); } catch { continue; } }
    const pj = git(dir, ['ls-tree', '-r', ref]).split('\n').map((l) => l.match(/^\d+ blob ([0-9a-f]+)\t(.*package\.json)$/)).filter((m) => m && !/node_modules|fixtures|templates?\//.test(m[2]));
    for (const m of pj) { try { const j = JSON.parse(git(dir, ['cat-file', 'blob', m[1]])); if (j.name && !j.private) names.add(j.name); } catch {} }
  }
  try { let from = 0; for (;;) { const s = await (await fetch(`https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent('@sentropic')}&size=250&from=${from}`)).json(); for (const o of s.objects) if (o.package.name.startsWith('@sentropic/')) names.add(o.package.name); from += 250; if (from >= s.total || !s.objects.length) break; } } catch (e) { console.log('search failed', e.message); }
  const pkgs = []; const today = new Date().toISOString().slice(0, 10);
  for (const name of [...names].sort()) {
    let res = null; for (let k = 0; k < 6 && !res; k++) { try { res = await fetch('https://registry.npmjs.org/' + name.replace('/', '%2f')); } catch { await new Promise((r) => setTimeout(r, 3000 * (k + 1))); } } if (!res || res.status !== 200) continue;
    const j = await res.json(); const repoUrl = (j.repository && (j.repository.url || j.repository)) || '';
    const mine = name.startsWith('@sentropic/') || /github\.com[:/]rhanka\//.test(repoUrl); if (!mine) continue;
    const versions = Object.keys(j.versions || {}).length; const first = j.time && j.time.created ? j.time.created.slice(0, 10) : null;
    const dl = {};
    for (const [a, b] of [['2025-01-01', '2025-12-31'], ['2026-01-01', today]]) {
      if (first && first > b) continue;
      let d = {}; for (let k = 0; k < 6; k++) { try { const rr = await fetch(`https://api.npmjs.org/downloads/range/${a}:${b}/${name}`); if (rr.status === 200) { d = await rr.json(); break; } if (rr.status === 404) break; } catch {} await new Promise((r) => setTimeout(r, 4000 * (k + 1))); }
      for (const x of d.downloads || []) { const mo = x.day.slice(0, 7); dl[mo] = (dl[mo] || 0) + x.downloads; }
      await new Promise((r) => setTimeout(r, 700));
    }
    pkgs.push({ name, firstPublished: first, versions, repository: repoUrl.replace(/^git\+/, ''), downloadsByMonth: dl, downloads: Object.values(dl).reduce((a, b) => a + b, 0) });
    console.log(name, first, versions, pkgs[pkgs.length - 1].downloads);
  }
  const byMonth = {}; let cumP = 0, cumD = 0;
  for (const mo of months) { const np = pkgs.filter((p) => p.firstPublished && p.firstPublished.slice(0, 7) === mo).length; const d = pkgs.reduce((a, p) => a + (p.downloadsByMonth[mo] || 0), 0); cumP += np; cumD += d; byMonth[mo] = { newPackages: np, packages: cumP, downloads: d, cumulativeDownloads: cumD, versions: 0 }; }
  save('npm.json', { collectedAt: new Date().toISOString(), note: 'downloads include mirrors, bots and CI', packages: pkgs, byMonth });
  console.log('packages', pkgs.length, 'downloads', cumD);
}

// ---------- contributions (one method for the whole commit series, 2017 .. today) ----------
// GitHub GraphQL contributionsCollection for the login `rhanka`, one query per month (so that the 100-repository
// cap of commitContributionsByRepository cannot truncate a month). Only repositories with isPrivate = false are
// kept; private ones are dropped and only their monthly total is stored, without any name. This is GitHub's own
// count of commit contributions: commits authored with an e-mail linked to the account, on the default branch
// (or gh-pages) of non-fork repositories, other people's public repositories and organisations included.
// Agent-written commits made under his identity are included. Run: node data/collect.mjs contrib
if (process.argv.includes('contrib')) {
  const q = 'query($from:DateTime!,$to:DateTime!){user(login:"rhanka"){contributionsCollection(from:$from,to:$to){totalCommitContributions restrictedContributionsCount commitContributionsByRepository(maxRepositories:100){repository{nameWithOwner isPrivate} contributions{totalCount}}}}}';
  const byMonth = {}, privateByMonth = {}, repoYear = {}, truncated = [];
  const now = new Date();
  for (let y = 2017; y <= now.getUTCFullYear(); y++) for (let m = 0; m < 12; m++) {
    const from = new Date(Date.UTC(y, m, 1)), to = new Date(Date.UTC(y, m + 1, 1) - 1000); if (from > now) break;
    const key = `${y}-${String(m + 1).padStart(2, '0')}`;
    const r = JSON.parse(execFileSync('gh', ['api', 'graphql', '-f', 'query=' + q, '-F', 'from=' + from.toISOString(), '-F', 'to=' + to.toISOString()], { encoding: 'utf8' })).data.user.contributionsCollection;
    const list = r.commitContributionsByRepository; if (list.length >= 100) truncated.push(key);
    let pub = 0, priv = 0;
    for (const e of list) { const n = e.contributions.totalCount; if (e.repository.isPrivate) { priv += n; continue; } pub += n; const yy = repoYear[y] = repoYear[y] || {}; yy[e.repository.nameWithOwner] = (yy[e.repository.nameWithOwner] || 0) + n; }
    byMonth[key] = pub; privateByMonth[key] = priv;
    console.log(key, pub, '(private dropped: ' + priv + ')');
  }
  const byYear = {}; for (const [k, v] of Object.entries(byMonth)) byYear[k.slice(0, 4)] = (byYear[k.slice(0, 4)] || 0) + v;
  const topPublicReposByYear = {}; for (const [y, o] of Object.entries(repoYear)) topPublicReposByYear[y] = Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, commits]) => ({ name, commits }));
  save('contrib.json', { collectedAt: new Date().toISOString(), source: 'GitHub GraphQL contributionsCollection.commitContributionsByRepository, login rhanka, public repositories only', byMonth, byYear, privateDroppedByMonth: privateByMonth, monthsAtRepositoryCap: truncated, topPublicReposByYear });
  console.log(JSON.stringify(byYear), 'truncated', truncated);
}
