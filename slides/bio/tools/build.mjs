// Builds dist/bio.html: ONE self-contained file (scripts, styles, font, cover image, data inlined).
// Usage: node tools/build.mjs      (Node >= 18, no dependency)
// Inputs: data/*.json, data/raw/*.json (figures, see data/collect.mjs), assets/, src/.
import fs from 'node:fs';
import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.join(here, '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const json = (p) => JSON.parse(rd(p));
const b64 = (p) => fs.readFileSync(path.join(root, p)).toString('base64');
const mime = (p) => ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp3: 'audio/mpeg', ogg: 'audio/ogg', m4a: 'audio/mp4', wav: 'audio/wav' })[p.split('.').pop().toLowerCase()];

// The papers timeline belongs to the "journee" slide: take its current copy when it is there.
const shared = path.join(root, '../journee/data/timeline.json');
if (fs.existsSync(shared)) fs.copyFileSync(shared, path.join(root, 'data/timeline.json'));

const terms = json('data/terms.json'), story = json('data/story.json'), cfg = json('data/config.json'), ach = json('data/achievements.json');
const contrib = json('data/raw/contrib.json');
const commits = json('data/raw/commits.json'), sloc = json('data/raw/sloc.json'), npm = json('data/raw/npm.json');
for (const k of Object.keys(terms)) if (k.startsWith('_')) delete terms[k];
for (const k of Object.keys(cfg)) if (k.startsWith('_')) delete cfg[k];

// ---------- figures: one value per month boundary, Jan 2025 .. Nov 2026 ----------
const months = Object.keys(sloc.byMonth).sort();
// one counting method for the whole commit series: GitHub contributions, public repositories (data/raw/contrib.json)
// Every year with public commits is shown (the account dates from 5 Dec 2016 and has none in 2016).
const yearsAll = Object.keys(contrib.byYear).filter((y) => y >= '2017' && y <= '2025').map((y) => ({ y: +y, n: contrib.byYear[y] }));
const before2025 = yearsAll.filter((q) => q.y < 2025).reduce((a, q) => a + q.n, 0);
// 2025 months: GitHub contributions (same source as the annual bars). 2026 months: git (data/raw/commits.json: default
// branches of rhanka's public repositories, author date, de-duplicated by SHA). GitHub's 2026 attribution disagrees with
// git after histories were rewritten around 21 Nov 2026 (cause not established), so the two series are never summed.
const c = months.map((m) => (m < '2026' ? contrib.byMonth[m] : commits.byMonth[m]) || 0), np = months.map((m) => npm.byMonth[m].newPackages), dl = months.map((m) => npm.byMonth[m].downloads);
// ---------- production index (data/productivity.json, see tools/productivity.mjs): boxes of the symbolic stacks ----------
// One box = one unit of the index = one year of his production before AI. Eras: sum of the yearly indices, rounded.
// 2026: round(index of the year to date) boxes, spread over the months along the fitted exponential (not the real months);
// the running month weighs its elapsed fraction.
const prodAll = json('data/productivity.json'), PS = prodAll[prodAll.scopeShown];
const idxSum = (lo, hi) => PS.years.filter((q) => q.year >= lo && q.year <= hi).reduce((a, q) => a + q.index, 0);
const m26 = PS.months.filter((q) => q.month >= months[12] && q.month <= months[months.length - 1]);
const dayFrac = (() => { const d = new Date(prodAll.computedAt); return d.getUTCDate() / new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate(); })();
const frac26 = m26.map((q) => (q.partial ? dayFrac : 1)), w26 = m26.map((q, i) => q.fitted * frac26[i]), wTot = w26.reduce((a, b) => a + b, 0), b26 = Math.round(idxSum(2026, 2026));
// Per year 2017-2025 (bars of the 2025 view, year columns of the ledger): the yearly index. Per month (ledger columns and its counter):
// the index of the year shared between its months in proportion to their monthly index, so that the months add up to the year.
const share = (y) => { const ms = PS.months.filter((q) => q.month.startsWith(y + '-') && q.month <= months[months.length - 1]), tot = ms.reduce((a, q) => a + q.index, 0), yi = idxSum(y, y); return ms.map((q) => +(yi * q.index / tot).toFixed(2)); };
const run = (a) => a.reduce((o, v) => (o.push(+(o[o.length - 1] + v).toFixed(2)), o), [0]);
const yearsIdx = PS.years.filter((q) => q.year <= 2025).map((q) => ({ y: q.year, i: q.index })), u25 = share(2025), u26 = share(2026);
const app = prodAll.cocomo.realEstateApp;
const prod = { years: yearsIdx, yearMax: Math.max(...yearsIdx.map((q) => q.i)), base: PS.baseline.years[0] + '–' + PS.baseline.years[PS.baseline.years.length - 1], i25: +idxSum(2025, 2025).toFixed(2), i26: +idxSum(2026, 2026).toFixed(2), cum25: run(u25), u26, cum26r: run(u26),
  era: [Math.max(1, Math.round(idxSum(2017, 2021))), Math.max(1, Math.round(idxSum(2022, 2024)))], y25: Math.max(1, Math.round(idxSum(2025, 2025))), y26: b26,
  cum26: w26.reduce((o, v) => (o.push(o[o.length - 1] + v), o), [0]).map((v) => Math.round(b26 * v / wTot)), frac26,
  doubling: PS.fit.doublingMonths, r2: PS.fit.r2, scope: prodAll.scopeShown, computedAt: prodAll.computedAt.slice(0, 10),
  cocomo: { on: 'realEstateApp', ksloc: app.ksloc, pm: app.personMonths, hours: app.billedHours ? app.billedHours.value : null } }; // effort line: the real-estate app alone
const cum = (a) => a.reduce((o, v) => (o.push(o[o.length - 1] + v), o), [0]);
const fig = {
  months, commits: c, newPkgs: np, c25: cum(c.slice(0, 12)), c26: cum(c.slice(12)), years: yearsAll.filter((q) => q.y < 2025), yearsAll, yearMax: Math.max(...yearsAll.map((q) => q.n)), pkgs: cum(np), dl: cum(dl),
  sloc: [sloc.byMonth[months[0]].code, ...months.map((m) => sloc.byMonth[m].code)],
  y2025: contrib.byYear['2025'], y2026: commits.year2026,
  ach: { immoSloc: sloc.perRepo['radar-immobilier'].byMonth[months[months.length - 1]].code, dsComponents: ach.designSystem.componentsShown, dsFrameworks: ach.designSystem.frameworks.join(', '), dsThemes: ach.designSystem.themes },
  collectedAt: commits.collectedAt.slice(0, 10), prod,
};
fs.writeFileSync(path.join(root, 'data/figures.json'), JSON.stringify(fig, null, 1));

const papers = json('data/timeline.json').papers.map((p) => ({ date: p.date, title: p.title, short: p.short, authors: p.authors, url: p.url, status: p.status }));
const data = {
  terms, story, cfg, fig, papers, built: new Date().toISOString().slice(0, 10),
  logo: rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, ''),
  cover: cfg.cover && fs.existsSync(path.join(root, cfg.cover)) ? `data:${mime(cfg.cover)};base64,${b64(cfg.cover)}` : null,
  face: cfg.colleaguePhoto && fs.existsSync(path.join(root, cfg.colleaguePhoto)) ? `data:${mime(cfg.colleaguePhoto)};base64,${b64(cfg.colleaguePhoto)}` : null,
  coverCredit: cfg.cover === 'assets/haykin-1994-cover.jpg' ? 'https://archive.org/details/neuralnetworksco00hayk' : null,
  audio: cfg.audio && cfg.audio.file && fs.existsSync(path.join(root, cfg.audio.file)) ? `data:${mime(cfg.audio.file)};base64,${b64(cfg.audio.file)}` : null,
};

// ---------- three.js as a classic script ----------
let three = rd('assets/three.module.min.js');
const ex = three.lastIndexOf('export{');
if (ex < 0) throw new Error('three: export block not found');
const names = three.slice(ex + 7, three.lastIndexOf('}')).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(/\s+as\s+/); return `${b || a}:${a}`; });
three = '(function(){' + three.slice(0, ex) + ';window.THREE={' + names.join(',') + '};})();';

const esc = (s) => s.replace(/<\/(script)/gi, '<\\/$1');
const css = `@font-face{font-family:"Inter Variable";font-style:normal;font-display:block;font-weight:100 900;src:url(data:font/woff2;base64,${b64('assets/inter-latin-wght-normal.woff2')}) format("woff2");}\n` + rd('src/bio.css');
const scripts = ['src/gfx.js', 'src/art.js', 'src/scenes.js', 'src/main.js'];
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>/dev/mtl 2026 · My bio</title>
<style>
${css}
</style>
</head>
<body>
<div id="slide" class="bio"></div>
<noscript>This slide needs JavaScript.</noscript>
<script>${esc(three)}</script>
<script>window.BIO_DATA=${esc(JSON.stringify(data))};</script>
${scripts.map((s) => `<script>/* ${s} */\n${esc(rd(s))}</script>`).join('\n')}
</body>
</html>
`;
const BAN = new RegExp(['ho', 'nn', '[êe]', 'te'].join(''), 'i'); // banned word family, spelled in pieces so that this file does not contain it
if (BAN.test(html)) throw new Error('banned word found in output');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/bio.html'), html);
// Tiny host page to exercise the iframe embedding and the message API (not part of the deliverable).
fs.writeFileSync(path.join(root, 'dist/host-demo.html'), `<!doctype html><html><head><meta charset="utf-8"><title>host demo</title>
<style>html,body{margin:0;height:100%;background:#0b0d32;color:#fff;font:14px system-ui}main{display:grid;grid-template-rows:auto 1fr;height:100%}
.bar{padding:8px 12px;display:flex;gap:8px;align-items:center}iframe{border:0;width:min(100vw,calc((100vh - 44px)*16/9));aspect-ratio:16/9;margin:auto;display:block;background:#fff}button{font:inherit}</style></head>
<body><main><div class="bar"><button id="p">prev</button><button id="n">next</button><button data-v="2008">2008</button><button data-v="2026">2026</button><button id="e0">enter start</button><button id="e1">enter end</button><button id="sq">seq 2016,1994,2026</button><button id="sq0">seq default</button><span id="log"></span></div>
<iframe id="f" src="bio.html" allow="fullscreen; autoplay"></iframe></main>
<script>var f=document.getElementById('f'),log=document.getElementById('log');window.__msgs=[];
function send(m){m.slide='bio';f.contentWindow.postMessage(m,'*');}
document.getElementById('p').onclick=function(){send({type:'prev'})};document.getElementById('n').onclick=function(){send({type:'next'})};
document.getElementById('e0').onclick=function(){send({type:'enter',from:'start'})};document.getElementById('e1').onclick=function(){send({type:'enter',from:'end'})};document.getElementById('sq').onclick=function(){send({type:'sequence',views:['2016','1994','2026']})};document.getElementById('sq0').onclick=function(){send({type:'sequence',views:[]})};
document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){send({type:'goto',view:b.dataset.v})}});
window.addEventListener('message',function(e){if(e.data&&e.data.source==='slide'){window.__msgs.push(e.data);log.textContent=JSON.stringify(e.data).slice(0,160);}});</script></body></html>
`);
console.log(`dist/bio.html ${(Buffer.byteLength(html) / 1024).toFixed(0)} kB · ${months.length} months · commits 2025 ${fig.y2025} (GitHub), 2026 ${fig.y2026} (git) · SLOC ${fig.sloc[fig.sloc.length - 1]} · ${fig.pkgs[fig.pkgs.length - 1]} packages · ${fig.dl[fig.dl.length - 1]} downloads · index boxes ${prod.era.join(' + ')} + ${prod.y25} + ${prod.y26} (2026 by month: ${prod.cum26.join(' ')}), doubling ${prod.doubling} months`);
