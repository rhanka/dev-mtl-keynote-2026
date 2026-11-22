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

// ---------- consistency checks ----------
const ctx = { DecisionScene: null };
const T = content.terms;
for (const [k, t] of Object.entries(T)) if (t.en == null || t.fr == null) throw new Error('term without en/fr: ' + k);
// views.js needs the scene constants only: evaluate scene.js with a stub engine namespace
const sandbox = {};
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

const DATA = { logo: rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, ''), content };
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
if (fs.existsSync(mdir)) { fs.mkdirSync(path.join(root, 'dist/media'), { recursive: true }); for (const f of fs.readdirSync(mdir)) fs.copyFileSync(path.join(mdir, f), path.join(root, 'dist/media', f)); }
console.log('dist/decision.html', (html.length / 1024).toFixed(0) + ' kB;', Object.keys(VIEWS).length, 'views,', content.sequence.length, 'steps,', Object.keys(T).length, 'terms');
