// Builds dist/decision.html: ONE self-contained file (scripts, styles, font, data inlined; no network).
// Usage: node tools/build.mjs      (Node >= 18, no dependency)
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const content = JSON.parse(rd('data/content.json'));
const speakers = JSON.parse(rd('data/speakers-2026.json'));
const kn = speakers.find((p) => /^Keynote/.test(p.title));
if (!kn) throw new Error('keynote entry not found in data/speakers-2026.json');

// ---------- the clip's subtitles: media/*.vtt (the source of truth) are inlined as cues, one list per language ----------
const vttTime = (s) => { const m = /^(?:(\d+):)?(\d\d):(\d\d)[.,](\d{3})$/.exec(s.trim()); if (!m) throw new Error('vtt: bad time ' + s); return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000; };
const parseVtt = (txt) => txt.replace(/\r/g, '').split(/\n\n+/).map((b) => b.split('\n')).filter((l) => l.some((x) => x.includes('-->'))).map((l) => { const i = l.findIndex((x) => x.includes('-->')), [a, b] = l[i].split('-->'); return { from: vttTime(a), to: vttTime(b.trim().split(/\s+/)[0]), text: l.slice(i + 1).join('\n').trim() }; });
const subs = {};
if (content.clip && content.clip.vtt) {
  for (const [lang, f] of Object.entries(content.clip.vtt)) subs[lang] = parseVtt(rd(f));
  if (!subs.en || !subs.fr || subs.en.length !== subs.fr.length || !subs.en.length) throw new Error('clip subtitles: en and fr must have the same number of cues');
  subs.en.forEach((c, i) => { if (c.from !== subs.fr[i].from || c.to !== subs.fr[i].to || !(c.to > c.from) || !c.text || !subs.fr[i].text) throw new Error('clip subtitles: cue ' + (i + 1) + ' differs between en and fr'); });
  for (const f of [content.clip.src, content.clip.poster]) if (f && !fs.existsSync(path.join(root, f))) throw new Error('clip: missing file ' + f);
}

// ---------- "my decisions in 2026": data/decisions-2026.json, written by the count; a labelled placeholder without it ----------
// Only the figures are inlined: no project or host name of the file reaches the page.
const decFile = path.join(root, 'data/decisions-2026.json');
let decisions;
if (fs.existsSync(decFile)) {
  const d = JSON.parse(fs.readFileSync(decFile, 'utf8')), t = d.totals || {};
  for (const k of ['all', 'simpleQuestions', 'dossiers', 'design', 'operational']) if (!Number.isFinite(+t[k])) throw new Error('decisions-2026.json: totals.' + k + ' is not a number');
  if (!Array.isArray(d.byMonth) || !d.byMonth.length) throw new Error('decisions-2026.json: byMonth is empty');
  for (const m of d.byMonth) if (!/^\d{4}-\d\d$/.test(m.month) || !Number.isFinite(+m.simple) || !Number.isFinite(+m.dossier)) throw new Error('decisions-2026.json: bad month ' + JSON.stringify(m));
  decisions = { generatedAt: d.generatedAt, period: d.period, totals: { all: +t.all, simpleQuestions: +t.simpleQuestions, dossiers: +t.dossiers, design: +t.design, operational: +t.operational, unclassified: +t.unclassified || 0, answered: t.answered, unanswered: t.unanswered },
    byMonth: d.byMonth.map((m) => ({ month: m.month, simple: +m.simple, dossier: +m.dossier, design: +m.design || 0, operational: +m.operational || 0 })), perWorkingDay: d.perWorkingDay == null ? null : +d.perWorkingDay, method: d.method, caveats: d.caveats };
  // period and the pace of the last two months, worded once here for both languages
  const day = (iso, l, o) => new Intl.DateTimeFormat(l === 'fr' ? 'fr-CA' : 'en-GB', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(iso + 'T00:00:00Z'));
  if (d.period && d.period.from && d.period.to) decisions.periodLabel = Object.fromEntries(['en', 'fr'].map((l) => [l, day(d.period.from, l, { day: 'numeric', month: 'long' }).replace(/^1 (?=\D)/, l === 'fr' ? '1er ' : '1 ') + ' → ' + day(d.period.to, l, { day: 'numeric', month: 'long', year: 'numeric' })]));
  const two = (d.highlights || {}).lastTwoMonths;
  if (two && two.from && Number.isFinite(+two.minutesPerDecision)) decisions.recent = { minutes: +two.minutesPerDecision, perWorkingDay: two.perWorkingDay, from: Object.fromEntries(['en', 'fr'].map((l) => [l, day(two.from, l, { month: 'long' })])) };
  const sum = (k) => d.byMonth.reduce((a, m) => a + (+m[k] || 0), 0);
  if (sum('simple') !== +t.simpleQuestions || sum('dossier') !== +t.dossiers || +t.simpleQuestions + +t.dossiers !== +t.all) throw new Error('decisions-2026.json: the months do not add up to the totals');
} else {
  console.log('WARNING: data/decisions-2026.json is absent: the view "count" shows a labelled PLACEHOLDER (no figure)');
  decisions = { placeholder: true, totals: {}, perWorkingDay: null,
    byMonth: [3, 4, 4, 5, 6, 5, 7, 8, 9, 10, 9].map((v, i) => ({ month: '2026-' + String(i + 1).padStart(2, '0'), simple: v, dossier: 1 + (i % 3) })),
    method: { en: 'Placeholder: the count of the decisions of 2026 is not in this build yet. The bars are a drawing, not data.', fr: 'Provisoire : le comptage des décisions de 2026 n’est pas encore dans cette version. Les barres sont un dessin, pas des données.' }, caveats: { en: '', fr: '' } };
}
const flat = (v) => Array.isArray(v) ? v.join('\n') : String(v == null ? '' : v);
if (content.panels.count) for (const l of ['en', 'fr']) content.panels.count[l] = [flat((decisions.method || {})[l]), flat((decisions.caveats || {})[l])].filter(Boolean).join('\n');

// ---------- consistency checks ----------
const ctx = { DecisionScene: null };
const T = content.terms;
for (const [k, t] of Object.entries(T)) if (t.en == null || t.fr == null) throw new Error('term without en/fr: ' + k);
// views.js needs the scene constants only: evaluate scene.js with a stub engine namespace
const sandbox = { DECISION_DATA: { content, decisions } };
new Function('window', rd('src/scene.js'))(sandbox);
new Function('window', rd('src/views.js'))(sandbox);
const VIEWS = sandbox.DECISION_VIEWS;
const need = (k, where) => { if (!T[k]) throw new Error(`${where}: unknown term ${k}`); };
for (const [id, v] of Object.entries(VIEWS)) {
  need(v.title, id); need(v.sub, id); need('st.' + v.chip, id);
  if (!content.views[id]) throw new Error('view without "about" text: ' + id);
  if (!content.viewLabels[id]) throw new Error('view without label: ' + id);
  if (!content.chapters.some((c) => c.id === v.chapter && c.views.includes(id))) throw new Error('view not in its chapter: ' + id);
  for (const l of v.labels) { if (l.k) need(l.k, id); if (l.sub) need(l.sub, id); if (l.kw && !content.panels[l.kw]) throw new Error(`${id}: unknown panel ${l.kw}`); }
  for (const s of content.views[id].sources) if (!content.sources[s]) throw new Error(`${id}: unknown source ${s}`);
}
for (const c of content.chapters) need('nav.' + c.id, 'chapter');
for (const id of content.sequence) if (!VIEWS[id]) throw new Error('sequence: unknown view ' + id);
for (const [id, p] of Object.entries(content.panels)) {
  need(p.term, 'panel ' + id);
  for (const s of p.sources) if (!content.sources[s]) throw new Error(`panel ${id}: unknown source ${s}`);
  if (p.quote && !kn.description.includes(p.quote)) throw new Error(`panel ${id}: quote not in the keynote abstract`);
}

// ---------- three.js as a classic script ----------
let three = rd('assets/three.module.min.js');
const ex = three.lastIndexOf('export{');
if (ex < 0) throw new Error('three: export block not found');
const names = three.slice(ex + 7, three.lastIndexOf('}')).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(/\s+as\s+/); return `${b || a}:${a}`; });
three = '(function(){' + three.slice(0, ex) + ';window.THREE={' + names.join(',') + '};})();';

const DATA = { logo: rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, ''), content, subs, decisions };
const escS = (s) => s.replace(/<\/script/gi, '<\\/script');
const font = fs.readFileSync(path.join(root, 'assets/inter-latin-wght-normal.woff2')).toString('base64');
const js = ['src/engine.js', 'src/gfx.js', 'src/art.js', 'src/scene.js', 'src/people.js', 'src/views.js', 'src/main.js'].map(rd).join('\n');
const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Savoir décider — keynote /dev/mtl 2026</title>
<style>@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${font}) format("woff2");}
${rd('src/decision.base.css')}
${rd('src/decision.css')}</style></head>
<body><div id="decision"></div>
<script>${escS(three)}</script>
<script>window.DECISION_DATA=${escS(JSON.stringify(DATA))};</script>
<script>${escS(js)}</script>
<script>window.__decisionLog=[];window.DecisionMain.start(document.getElementById('decision'));</script>
</body></html>
`;
// One French word family is banned from every output.
const BAN = new RegExp('honn[êe]te', 'i');
if (BAN.test(html)) throw new Error('banned word family found in the output');
if (/src=["']https?:|href=["']https?:[^"']*\.(css|js)/i.test(html.replace(three, ''))) throw new Error('external resource reference found');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/decision.html'), html);
fs.writeFileSync(path.join(root, 'dist/host-demo.html'), `<!doctype html><html><head><meta charset="utf-8"><title>host demo</title>
<style>html,body{margin:0;height:100%;background:#0b0d32;color:#fff;font:14px system-ui}main{display:grid;grid-template-rows:auto 1fr;height:100%}
.bar{padding:8px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}iframe{border:0;width:min(100vw,calc((100vh - 44px)*16/9));aspect-ratio:16/9;margin:auto;display:block;background:#fff}button{font:inherit}</style></head>
<body><main><div class="bar"><button id="p">prev</button><button id="n">next</button><button data-v="blind">blind</button><button data-v="decide">decide</button><button data-v="arch">arch</button><button data-v="spec">spec</button><button data-v="build">build</button><button id="sq">sequence build,decide</button><button id="sq0">sequence default</button><span id="log"></span></div>
<iframe id="f" src="decision.html" allow="fullscreen; autoplay"></iframe></main>
<script>var f=document.getElementById('f'),log=document.getElementById('log');window.__msgs=[];
function send(m){m.slide='decision';f.contentWindow.postMessage(m,'*');}
document.getElementById('p').onclick=function(){send({type:'prev'})};document.getElementById('n').onclick=function(){send({type:'next'})};
document.getElementById('sq').onclick=function(){send({type:'sequence',views:['build','decide','nope']})};document.getElementById('sq0').onclick=function(){send({type:'sequence',views:[]})};
document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){send({type:'goto',view:b.dataset.v})}});
window.addEventListener('message',function(e){if(e.data&&e.data.source==='slide'){window.__msgs.push(e.data);log.textContent=JSON.stringify(e.data).slice(0,160);}});</script></body></html>
`);
// the speaker's media (clip for the first chapter): copied next to the page, never inlined
const mdir = path.join(root, 'media');
if (fs.existsSync(mdir)) { fs.mkdirSync(path.join(root, 'dist/media'), { recursive: true }); for (const f of fs.readdirSync(mdir)) if (!/\.md$/i.test(f)) fs.copyFileSync(path.join(mdir, f), path.join(root, 'dist/media', f)); }
console.log('dist/decision.html', (html.length / 1024).toFixed(0) + ' kB;', Object.keys(VIEWS).length, 'views,', content.sequence.length, 'steps,', Object.keys(T).length, 'terms');
