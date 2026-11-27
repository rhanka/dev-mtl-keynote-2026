// Recomputes data/productivity.json: the composite production index behind the symbolic stacks of the bio slide.
// Node + git + gh only. Read-only on GitHub (gh api GETs, clones into a cache directory outside the repository).
//
// Usage:  PROD_CACHE=/some/scratch/dir node tools/productivity.mjs [list] [clone] [scan] [derive]   (no step = all four)
//         PROD_JOBS=16 sets the number of parallel git processes (default 16).
//
// METHOD
// - Repositories ("all" scope): every non-fork repository owned by the GitHub account `rhanka` (public and private),
//   every public repository of another owner that GitHub lists in his commit contributions since 2017
//   (matchID-project, histovec, Cour-de-cassation, ...), and his forks that hold commits of his when their parent
//   is not already in the list. Never opened: CLIENT repositories (see CLIENT below) and repositories without a
//   default branch. The "public" scope is the same list without the private repositories.
//   Private repository names are never written to data/: only counts.
// - Identity: a commit or a line is his when the git author is one of his identities (HIS) or a coding agent
//   committing under its own identity (AGENT) in a repository he owns. In repositories of other owners only HIS
//   counts. Plain automation (AUTOMATION: scheduled jobs, dependency bumps, monitoring bots) is never counted.
//   Agent-written code under his name is his production: git cannot tell it apart, and that is the thesis.
// - Commits: commits reachable from the default branch, merges included, de-duplicated by SHA across
//   repositories, bucketed by author date (UTC).
// - Surviving SLOC: non-blank lines present in the default branch HEAD today, attributed by
//   `git blame --line-porcelain -w -M -C` to their author and to the year / month they were written.
//   Counted extensions: CODE_EXT (code) and DOC_EXT (docs). Excluded: EXCLUDE (dependencies, build outputs, vendored
//   and generated code, lockfiles, snapshots, fixtures and data directories, minified files), files over MAX_BYTES,
//   over MAX_LINES lines or with an average line over MAX_AVG_LINE bytes, binary files. Data formats (json, csv,
//   yaml, svg, images) are not in the extension lists, so they are never counted.
//   A commit present in several repositories (shared history, mirrors) is counted once, with its largest line count.
//   Bias to keep in mind: old code that was since rewritten or deleted does not survive, so early years are understated.
// - Index: for a year, geometric mean of (commits / baseline commits) and (surviving SLOC / baseline SLOC), where
//   the baseline is the yearly mean over BASE_YEARS. 1 = one year of his production before AI.
// - 2026 curve: log-linear least-squares fit of the monthly index (monthly value x 12 / yearly baseline) over
//   FIT_MONTHS (complete months only); doubling time = ln 2 / slope.
// - Effort equivalent: COCOMO II post-architecture, nominal: PM = 2.94 x KSLOC^E, E = 0.91 + 0.01 x sum(SF),
//   nominal scale factors sum to 18.97 so E = 1.0997, all effort multipliers = 1 (Boehm et al., Software Cost
//   Estimation with COCOMO II, 2000). Applied to code lines only (docs excluded).
//   The slide shows it for ONE application, the real-estate app (APP, a public repository): code lines of its default
//   branch as shown on the slide (data/figures.json ach.immoSloc, from data/raw/sloc.json), with the blame-based count
//   of this tool (surviving non-doc lines, him and his agents) stored beside it as a cross-check.
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(here, '../data/productivity.json');
const CACHE = process.env.PROD_CACHE || path.join(os.tmpdir(), 'bio-productivity');
const JOBS = +(process.env.PROD_JOBS || 16);
const OWNER = 'rhanka';
const APP = OWNER + '/radar-immobilier'; // the real-estate app (public): the effort line of the slide is computed on it alone
// client work: never cloned, never counted. The pattern names clients, so it is private: PROD_CLIENT_RE in the
// git-ignored .env (a regular expression on repository names). Required: without it client repositories would be opened.
if (!process.env.PROD_CLIENT_RE) { console.error('PROD_CLIENT_RE missing: set the private client-repository pattern (git-ignored .env)'); process.exit(2); }
const CLIENT = new RegExp(process.env.PROD_CLIENT_RE);
const HIS = { names: new Set(['Fabien Antoine', 'antoinefa', 'rhanka', 'Fabien ANTOINE', 'Antoine Fabien']), mail: /^(fabien\.antoine(\.[a-z]+)?@|(\d+\+)?rhanka@|antoinefa@)/i };
// coding agents committing under their own identity in a repository he owns: counted as his production
const AGENT = /(^|[^a-z])(claude|codex|copilot|cursor|devin|gemini|aider|openhands|jules|sweep|lovable|gpt-engineer|gpt|agent)([^a-z]|$)/i;
// plain automation (scheduled jobs, dependency bumps, monitoring): never counted
const AUTOMATION = /github-actions|dependabot|renovate|semantic-release|upptime|^actions <|actions@github\.com/i;
const BASE_YEARS = [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024];
const FIRST_YEAR = 2017;
const CODE_EXT = new Set('ts tsx js jsx mjs cjs svelte vue py rs go java kt c cc cpp h hpp cs rb php sh bash sql css scss sass less html htm astro'.split(' '));
const DOC_EXT = new Set(['md', 'mdx']);
const EXCLUDE = /(^|\/)(node_modules|bower_components|dist|build|out|vendor|vendored|third_party|third-party|\.next|\.nuxt|\.svelte-kit|coverage|__snapshots__|generated|__generated__|\.yarn|target|fixtures|data|datasets|public\/assets|static\/assets|\.track|\.h2a|chunks|reports)\/|\.min\.(js|css)$|[.-]bundle\.[cm]?js$|\.(lock|map|snap)$|(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|Cargo\.lock|go\.sum|poetry\.lock|composer\.lock)$|\.(gen|generated|pb)\.[a-z]+$|\.d\.ts$|(^|\/)three\.module/;
// third-party libraries committed next to the code (old static sites and slide decks), tool reports, licence texts
const VENDORED = /(^|\/)(jquery|bootstrap|bulma|dsfr|reveal|qunit|font-?awesome|d3|leaflet|lodash|moment|popper|highlight|mathjax|katex|marked|zenburn|normalize|html5shiv|modernizr|underscore|backbone|openlayers|mapbox-gl|plotly|prism|codemirror|swiper|select2|datatables|materialize|semantic|foundation|angular|vue|react|head|classList|elasticsearch|keen|typed|wow|animate|skel|util|main|ie)([.-][\w.-]*)?\.(js|css|scss|sass|less)$|(^|\/)(dsfr|reveal\.js|jquery|bootstrap|font-?awesome|bower|plugin|plugins|libs|results|expected|golden|testdata|__fixtures__|lhr|licenses?)\/|(^|\/)(LICEN[CS]E|NOTICE|THIRD[-_ ]PARTY)[^/]*$|(^|\/)(lhr|zap)[\w=.-]*\.html$/i;
const MAX_FOREIGN_KB = 400_000; // a repository of another owner above this size (bot-driven monitoring history) is not cloned; listed in excludedRepositories.oversized
const VER = 4; // scan cache version
const MAX_BYTES = 1_000_000, MAX_AVG_LINE = 400, MAX_LINES = 20000;
const TEST = /(^|\/)(tests?|__tests__|e2e|spec)\/|\.(test|spec)\.[a-z]+$/;

const want = (k) => process.argv.length <= 2 || process.argv.includes(k);
const gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 1 << 30 });
const git = (dir, args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'ignore'] });
const cj = (name) => path.join(CACHE, name);
const rj = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const dirOf = (full) => path.join(CACHE, 'repos', full.replace('/', '__') + '.git');
fs.mkdirSync(path.join(CACHE, 'repos'), { recursive: true }); fs.mkdirSync(path.join(CACHE, 'scan'), { recursive: true });
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } })); }

// ---------- 1. list ----------
if (want('list')) {
  const own = JSON.parse('[' + gh(['api', '--paginate', 'user/repos?affiliation=owner&per_page=100', '--jq', '.[] | {full: .full_name, name, private, fork, branch: .default_branch, size}']).trim().split('\n').join(',') + ']');
  const list = [], skipped = { client: 0, empty: 0, forksWithoutHisCommits: 0, forksCoveredByParent: 0, oversized: [] };
  for (const r of own.filter((x) => !x.fork)) { if (CLIENT.test(r.name)) skipped.client++; else if (!r.size) skipped.empty++; else list.push({ full: r.full, private: r.private, owned: true, kind: 'own' }); }
  // public repositories of other owners in his commit contributions, one GraphQL query per year
  const q = 'query($from:DateTime!,$to:DateTime!){user(login:"' + OWNER + '"){contributionsCollection(from:$from,to:$to){restrictedContributionsCount commitContributionsByRepository(maxRepositories:100){repository{nameWithOwner isPrivate isFork diskUsage} contributions{totalCount}}}}}';
  const seen = new Set(list.map((r) => r.full)), restricted = {}, atCap = [];
  for (let y = FIRST_YEAR; y <= new Date().getUTCFullYear(); y++) {
    const c = JSON.parse(gh(['api', 'graphql', '-f', 'query=' + q, '-F', `from=${y}-01-01T00:00:00Z`, '-F', `to=${y}-12-31T23:59:59Z`])).data.user.contributionsCollection;
    restricted[y] = c.restrictedContributionsCount; if (c.commitContributionsByRepository.length >= 100) atCap.push(y);
    for (const e of c.commitContributionsByRepository) { const r = e.repository; if (r.isPrivate || seen.has(r.nameWithOwner) || r.nameWithOwner.startsWith(OWNER + '/')) continue; seen.add(r.nameWithOwner);
      if (r.diskUsage > MAX_FOREIGN_KB) { skipped.oversized.push({ full: r.nameWithOwner, mb: Math.round(r.diskUsage / 1024), hisCommitContributions: e.contributions.totalCount }); continue; } list.push({ full: r.nameWithOwner, private: false, owned: false, kind: 'contributed' }); }
  }
  // his forks: kept when they hold commits authored by him and their parent is not already listed
  const me = JSON.parse(gh(['api', 'graphql', '-f', 'query={viewer{id}}'])).data.viewer.id;
  let cursor = null;
  for (;;) {
    const fq = 'query($id:ID!,$after:String){user(login:"' + OWNER + '"){repositories(first:40,after:$after,isFork:true,ownerAffiliations:OWNER){pageInfo{hasNextPage endCursor} nodes{nameWithOwner name isPrivate parent{nameWithOwner} defaultBranchRef{target{... on Commit{history(author:{id:$id}){totalCount}}}}}}}}';
    const a = ['api', 'graphql', '-f', 'query=' + fq, '-F', 'id=' + me]; if (cursor) a.push('-F', 'after=' + cursor);
    const p = JSON.parse(gh(a)).data.user.repositories;
    for (const f of p.nodes) { const n = f.defaultBranchRef && f.defaultBranchRef.target.history ? f.defaultBranchRef.target.history.totalCount : 0;
      if (CLIENT.test(f.name)) skipped.client++; else if (!n) skipped.forksWithoutHisCommits++; else if (f.parent && seen.has(f.parent.nameWithOwner)) skipped.forksCoveredByParent++;
      else list.push({ full: f.nameWithOwner, private: f.isPrivate, owned: false, kind: 'fork', parent: f.parent && f.parent.nameWithOwner }); }
    if (!p.pageInfo.hasNextPage) break; cursor = p.pageInfo.endCursor;
  }
  fs.writeFileSync(cj('list.json'), JSON.stringify({ listedAt: new Date().toISOString(), list, skipped, restrictedContributionsByYear: restricted, yearsAtRepositoryCap: atCap }, null, 1));
  console.log('repositories', list.length, 'private', list.filter((r) => r.private).length, JSON.stringify(skipped));
}

// ---------- 2. clone (bare, default branch only, full history) ----------
if (want('clone')) {
  const { list } = rj(cj('list.json')); let done = 0;
  const one = (r) => new Promise((res) => {
    const d = dirOf(r.full);
    const fin = (err) => { if (err) { r.cloneError = true; console.log('clone failed', r.private ? '(private)' : r.full); } else done++; res(); };
    if (fs.existsSync(path.join(d, 'HEAD'))) execFile('git', ['-C', d, 'fetch', '-q', '--no-tags', 'origin', '+HEAD:refs/heads/_head'], { timeout: 900000 }, () => fin());
    else { fs.rmSync(d, { recursive: true, force: true }); execFile('gh', ['repo', 'clone', r.full, d, '--', '--bare', '--single-branch', '--no-tags', '-q'], { timeout: 1800000 }, (e) => { if (!e) { try { git(d, ['update-ref', 'refs/heads/_head', 'HEAD']); } catch { e = true; } } fin(e); }); }
  });
  await pool(list, +(process.env.PROD_CLONE_JOBS || 4), one);
  for (const r of list.filter((x) => x.cloneError)) { r.cloneError = false; await one(r); } // one sequential retry
  console.log('cloned / refreshed', done);
}

// ---------- 3. scan: commits and blame per repository, cached by HEAD ----------
function blameFile(dir, head, file, flags) {
  return new Promise((resolve) => {
    const p = spawn('git', ['-C', dir, 'blame', '--line-porcelain', ...flags, head, '--', file], { stdio: ['ignore', 'pipe', 'ignore'] });
    const rl = readline.createInterface({ input: p.stdout, crlfDelay: Infinity });
    const acc = {}; let sha = '', lines = 0, bytes = 0, killed = false;
    const timer = setTimeout(() => { killed = true; p.kill('SIGKILL'); }, 180000);
    rl.on('line', (l) => {
      if (l.charCodeAt(0) === 9) { lines++; bytes += l.length; if (/\S/.test(l)) acc[sha] = (acc[sha] || 0) + 1; }
      else if (l.length > 41 && l.charCodeAt(40) === 32 && /^[0-9a-f]{40} \d/.test(l)) sha = l.slice(0, 40);
    });
    p.on('close', (code) => { clearTimeout(timer); resolve(killed || code ? null : (lines > MAX_LINES || (lines && bytes / lines > MAX_AVG_LINE) ? {} : acc)); });
  });
}
if (want('scan')) {
  const { list } = rj(cj('list.json'));
  for (const r of list) {
    const d = dirOf(r.full); let head; try { head = git(d, ['rev-parse', 'refs/heads/_head']).trim(); } catch { console.log('no clone', r.private ? '(private)' : r.full); continue; }
    const sf = path.join(CACHE, 'scan', r.full.replace('/', '__') + '.json');
    if (fs.existsSync(sf)) { const old = rj(sf); if (old.head === head && old.v === VER) continue; }
    const t0 = Date.now();
    const commits = git(d, ['log', head, '--format=%H%x09%aI%x09%an%x09%ae%x09%P']).split('\n').filter(Boolean).map((l) => { const [sha, date, an, ae, par] = l.split('\t'); return [sha, new Date(date).toISOString().slice(0, 7), an, ae, par ? par.split(' ').length : 0]; });
    let files = git(d, ['ls-tree', '-r', '-l', head]).split('\n').map((l) => l.match(/^(\d+) (\w+) ([0-9a-f]+)\s+(\S+)\t(.*)$/)).filter((m) => m && m[2] === 'blob' && m[1] !== '120000')
      .map((m) => ({ blob: m[3], size: +m[4], p: m[5], ext: (m[5].match(/\.([A-Za-z0-9]+)$/) || [, ''])[1].toLowerCase() }))
      .filter((f) => !/[\\"]/.test(f.p) && !EXCLUDE.test(f.p) && !VENDORED.test(f.p) && f.size > 0 && f.size <= MAX_BYTES && (CODE_EXT.has(f.ext) || DOC_EXT.has(f.ext)));
    { const blobs = new Set(); files = files.filter((f) => !blobs.has(f.blob) && blobs.add(f.blob)); } // identical files (copies) count once
    const blame = {}, top = []; let fallback = 0, failed = 0;
    await pool(files, JOBS, async (f) => {
      let a = await blameFile(d, head, f.p, ['-w', '-M', '-C']);
      if (!a) { fallback++; a = await blameFile(d, head, f.p, ['-w']); }
      if (!a) { failed++; return; }
      const cls = DOC_EXT.has(f.ext) ? 'docs' : TEST.test(f.p) ? 'test' : 'code';
      let tot = 0; for (const [k, n] of Object.entries(a)) { const kk = k + '\t' + cls + '\t' + f.ext; blame[kk] = (blame[kk] || 0) + n; tot += n; }
      top.push([f.p, tot]);
    });
    top.sort((a, b) => b[1] - a[1]);
    fs.writeFileSync(sf, JSON.stringify({ v: VER, head, scannedAt: new Date().toISOString(), commits, blame, largestFiles: top.slice(0, 60), files: files.length, fallback, failed }));
    console.log(r.private ? '(private)' : r.full, 'commits', commits.length, 'files', files.length, 'fallback', fallback, 'failed', failed, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
}

// ---------- 4. derive ----------
if (want('derive')) {
  const L = rj(cj('list.json')); const now = new Date();
  const curYear = now.getUTCFullYear(), curMonth = `${curYear}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const isHis = (an, ae) => HIS.names.has(an) || HIS.mail.test(ae);
  const mine = (r, an, ae) => isHis(an, ae) || (r.owned && !AUTOMATION.test(an + ' <' + ae) && AGENT.test(an + ' ' + ae));
  const compute = (scopeList) => {
    const seen = new Set(), bySha = new Map(), cM = {}, sM = {}, codeM = {}, ext = {}, agentLines = { y: {} }, agentCommits = {}; let measured = 0, files = 0, fallback = 0, failed = 0;
    for (const r of scopeList) {
      const sf = path.join(CACHE, 'scan', r.full.replace('/', '__') + '.json'); if (!fs.existsSync(sf)) continue; const s = rj(sf); measured++; files += s.files; fallback += s.fallback; failed += s.failed;
      const meta = new Map();
      for (const [sha, mo, an, ae] of s.commits) { const ok = mine(r, an, ae); meta.set(sha, ok ? [mo, isHis(an, ae)] : null); if (seen.has(sha)) continue; seen.add(sha); if (!ok) continue; cM[mo] = (cM[mo] || 0) + 1; if (!isHis(an, ae)) agentCommits[mo.slice(0, 4)] = (agentCommits[mo.slice(0, 4)] || 0) + 1; }
      // lines per commit in this repository; the same commit seen in another repository (shared history, mirror) keeps its largest count only
      const per = new Map();
      for (const [k, n] of Object.entries(s.blame)) { const [sha, cls, e] = k.split('\t'); const m = meta.get(sha); if (!m) continue; let p = per.get(sha); if (!p) per.set(sha, p = { n: 0, code: 0, ext: {}, m }); p.n += n; if (cls !== 'docs') p.code += n; p.ext[e] = (p.ext[e] || 0) + n; }
      for (const [sha, p] of per) { const o = bySha.get(sha); if (!o || p.n > o.n) bySha.set(sha, p); }
    }
    for (const p of bySha.values()) { const mo = p.m[0]; sM[mo] = (sM[mo] || 0) + p.n; codeM[mo] = (codeM[mo] || 0) + p.code; for (const e in p.ext) ext[e] = (ext[e] || 0) + p.ext[e]; if (!p.m[1]) agentLines.y[mo.slice(0, 4)] = (agentLines.y[mo.slice(0, 4)] || 0) + p.n; }
    const yr = (m, y) => Object.entries(m).filter(([k]) => k.startsWith(y + '-')).reduce((a, [, v]) => a + v, 0);
    const years = []; for (let y = FIRST_YEAR; y <= curYear; y++) years.push({ year: y, commits: yr(cM, y), sloc: yr(sM, y), code: yr(codeM, y) });
    const base = { years: BASE_YEARS, commits: BASE_YEARS.reduce((a, y) => a + yr(cM, y), 0) / BASE_YEARS.length, sloc: BASE_YEARS.reduce((a, y) => a + yr(sM, y), 0) / BASE_YEARS.length };
    const idx = (c, s, k) => Math.sqrt((c * k / base.commits) * (s * k / base.sloc));
    for (const q of years) { q.commitsRatio = +(q.commits / base.commits).toFixed(2); q.slocRatio = +(q.sloc / base.sloc).toFixed(2); q.index = +idx(q.commits, q.sloc, 1).toFixed(2); }
    // monthly index (annualised: 1 = his pre-AI yearly pace), last 24 months
    const months = []; for (let y = curYear - 1; y <= curYear; y++) for (let m = 1; m <= 12; m++) { const mo = `${y}-${String(m).padStart(2, '0')}`; if (mo > curMonth) break;
      months.push({ month: mo, commits: cM[mo] || 0, sloc: sM[mo] || 0, index: +idx(cM[mo] || 0, sM[mo] || 0, 12).toFixed(2), partial: mo === curMonth }); }
    const fitOn = (sel, val) => { const pts = months.map((q, i) => ({ x: i, y: val(q), q })).filter((p) => sel(p.q) && p.y > 0); const n = pts.length;
      const mx = pts.reduce((a, p) => a + p.x, 0) / n, my = pts.reduce((a, p) => a + Math.log(p.y), 0) / n;
      let sxx = 0, sxy = 0, syy = 0; for (const p of pts) { sxx += (p.x - mx) ** 2; sxy += (p.x - mx) * (Math.log(p.y) - my); syy += (Math.log(p.y) - my) ** 2; }
      const b = sxy / sxx, a = my - b * mx, r2 = sxy * sxy / (sxx * syy), se = Math.sqrt((syy - b * sxy) / (n - 2) / sxx), tcrit = [0, 0, 0, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201, 2.179, 2.16, 2.145][n - 2 + 2 - 2] || 2.1;
      return { from: pts[0].q.month, to: pts[n - 1].q.month, n, slopePerMonth: +b.toFixed(4), intercept: +a.toFixed(4), r2: +r2.toFixed(3), doublingMonths: +(Math.LN2 / b).toFixed(2), doublingMonthsCI95: [+(Math.LN2 / (b + tcrit * se)).toFixed(2), b - tcrit * se > 0 ? +(Math.LN2 / (b - tcrit * se)).toFixed(2) : null], growthPerMonth: +Math.exp(b).toFixed(3) }; };
    const full = (lo) => (q) => q.month >= lo && !q.partial;
    const main = fitOn(full(`${curYear - 1}-12`), (q) => q.index);
    const fit = { ...main, x0Month: months[0].month, variants: {
      commitsOnly: fitOn(full(`${curYear - 1}-12`), (q) => q.commits), slocOnly: fitOn(full(`${curYear - 1}-12`), (q) => q.sloc),
      fromJanuary: fitOn(full(`${curYear}-01`), (q) => q.index), from2025July: fitOn(full(`${curYear - 1}-07`), (q) => q.index),
      withPartialMonthProrated: fitOn((q) => q.month >= `${curYear - 1}-12`, (q) => q.partial ? q.index * new Date(Date.UTC(curYear, now.getUTCMonth() + 1, 0)).getUTCDate() / now.getUTCDate() : q.index) } };
    for (const q of months) q.fitted = +Math.exp(main.intercept + main.slopePerMonth * months.indexOf(q)).toFixed(2);
    const topExt = Object.entries(ext).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([e, n]) => ({ ext: e, lines: n }));
    return { repositories: { measured, public: scopeList.filter((r) => !r.private).length, private: scopeList.filter((r) => r.private).length, owned: scopeList.filter((r) => r.kind === 'own').length, contributed: scopeList.filter((r) => r.kind === 'contributed').length, forks: scopeList.filter((r) => r.kind === 'fork').length },
      files, blameFallbackWithoutMoveDetection: fallback, blameFailed: failed, baseline: { years: base.years, commitsPerYear: Math.round(base.commits), slocPerYear: Math.round(base.sloc) }, years, months, fit,
      agentIdentities: { note: 'commits / surviving lines whose git author is an agent or bot identity in a repository he owns; agent code committed under his own name cannot be told apart and is in the main figures', commitsByYear: agentCommits, linesByYear: agentLines.y }, topExtensions: topExt };
  };
  const cocomo = (lines) => { const k = lines / 1000, E = 0.91 + 0.01 * 18.97, pm = 2.94 * k ** E; return { ksloc: +k.toFixed(1), exponent: +E.toFixed(4), personMonths: Math.round(pm), personYears: +(pm / 12).toFixed(1) }; };
  const all = compute(L.list), pub = compute(L.list.filter((r) => !r.private));
  const y26 = all.years.find((q) => q.year === curYear);
  let immo = null; try { immo = JSON.parse(fs.readFileSync(path.join(here, '../data/figures.json'), 'utf8')).ach.immoSloc; } catch {}
  // cross-check with this tool's own method: surviving non-doc lines of the app's default branch HEAD, him and his agents
  let appBlame = null; try { const r = L.list.find((x) => x.full === APP), s = rj(path.join(CACHE, 'scan', APP.replace('/', '__') + '.json')), who = new Map(s.commits.map((c) => [c[0], mine(r, c[2], c[3])])); let n = 0;
    for (const [k, v] of Object.entries(s.blame)) { const [sha, cls] = k.split('\t'); if (cls !== 'docs' && who.get(sha)) n += v; } appBlame = { lines: n, head: s.head, scannedAt: s.scannedAt }; } catch {}
  let billed = null; try { billed = JSON.parse(fs.readFileSync(path.join(here, '../data/achievements.json'), 'utf8')).immo.billedHours; } catch {}
  const realEstateApp = immo ? { repository: APP, visibility: 'public', lines: immo, ...cocomo(immo),
    source: 'code lines of the default branch at the latest month, as shown on the slide ("415 kSLOC"): data/figures.json ach.immoSloc = data/raw/sloc.json perRepo["radar-immobilier"] (data/collect.mjs: non-blank lines, comments included, tests included, docs excluded)',
    crossCheck: appBlame ? { method: 'tools/productivity.mjs scan: surviving non-doc lines of the default branch HEAD by git blame, him and his agents, vendored / generated / duplicate files excluded', ...appBlame, ...cocomo(appBlame.lines) } : null,
    billedHours: billed ? { value: billed.value, status: billed.status, source: 'data/achievements.json immo.billedHours (' + billed.why + ')' } : null,
    shown: 'v26.cocomo: person-months rounded to the hundred' } : null;
  const out = {
    computedAt: now.toISOString(), tool: 'tools/productivity.mjs',
    method: {
      index: 'geometric mean of (commits / baseline commits) and (surviving SLOC / baseline SLOC); 1 = one year of his production before AI (yearly mean ' + BASE_YEARS[0] + '-' + BASE_YEARS[BASE_YEARS.length - 1] + ')',
      commits: 'default branches, merges included, de-duplicated by SHA, author date (UTC); author = him, or an agent / bot identity in a repository he owns',
      survivingSloc: 'non-blank lines of the default branch HEAD, attributed by git blame --line-porcelain -w -M -C to the year / month they were written; same authorship rule',
      extensions: { code: [...CODE_EXT], docs: [...DOC_EXT] }, excluded: EXCLUDE.source, limits: { MAX_BYTES, MAX_AVG_LINE, MAX_LINES },
      fit: 'least squares on ln(monthly index), complete months from December of the previous year; monthly index = geometric mean of the two monthly ratios x 12; doubling time = ln 2 / slope',
      scope: 'all = public + private non-client repositories he owns, public repositories of other owners he committed to, his forks with commits of his; public = the same without private repositories. Client repositories are never opened.',
      bias: 'surviving lines understate early years: code since rewritten or deleted is not counted',
    },
    excludedRepositories: L.skipped, restrictedContributionsByYear: L.restrictedContributionsByYear,
    scopeShown: 'all', all, public: pub,
    cocomo: { model: 'COCOMO II post-architecture, nominal: PM = 2.94 x KSLOC^E, E = 0.91 + 0.01 x 18.97 = 1.0997, effort multipliers = 1', source: 'Boehm et al., Software Cost Estimation with COCOMO II, Prentice Hall, 2000', year: curYear, codeLinesOfYear: cocomo(y26.code), allLinesOfYear: cocomo(y26.sloc), publicCodeLinesOfYear: cocomo(pub.years.find((q) => q.year === curYear).code), realEstateApp, shownOnSlide: 'realEstateApp' },
  };
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  const tab = (s) => s.years.map((q) => `${q.year}\t${q.commits}\t${q.sloc}\t${q.index}`).join('\n');
  console.log('ALL\n' + tab(all) + '\nPUBLIC\n' + tab(pub));
  console.log('baseline', JSON.stringify(all.baseline), JSON.stringify(pub.baseline));
  console.log('fit all', JSON.stringify(all.fit)); console.log('fit public', JSON.stringify(pub.fit));
  console.log('cocomo', JSON.stringify(out.cocomo));
}
