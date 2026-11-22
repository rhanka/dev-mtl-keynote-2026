// Builds dist/delegation.html: ONE self-contained file (scripts, styles, font, data inlined).
// Usage: node tools/build.mjs      (Node >= 18, no dependency)
import fs from 'node:fs';
import path from 'node:path';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const data = JSON.parse(rd('data/terms.json'));

// ---------- consistency checks ----------
for (const [k, t] of Object.entries(data.terms)) if (t.en == null || t.fr == null) throw new Error('term without en/fr: ' + k);
const cls = new Set(data.classes.map((c) => c.id)), ids = new Set(data.nodes.map((n) => n.id)), types = new Set(data.classRelations.map((r) => r.a + '-' + r.b));
for (const n of data.nodes) if (!cls.has(n.c)) throw new Error('node with unknown class: ' + n.id);
for (const r of data.relations) { if (!ids.has(r.a) || !ids.has(r.b)) throw new Error('relation with unknown node: ' + r.a + ' ' + r.b); if (!types.has(r.t)) throw new Error('relation with unknown type: ' + r.t); }
for (const [id, a] of Object.entries(data.about)) for (const s of a.sources) if (!data.sources[s]) throw new Error(`about ${id}: unknown source ${s}`);
for (const n of data.nodes) for (const s of n.sources || []) if (!data.sources[s]) throw new Error(`node ${n.id}: unknown source ${s}`);
for (const v of data.sequence) if (!data.terms['view.' + v]) throw new Error('sequence: view without a label: ' + v);
delete data._about;
data.logo = rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, '');

// ---------- three.js as a classic script ----------
let three = rd('assets/three.module.min.js');
const ex = three.lastIndexOf('export{');
if (ex < 0) throw new Error('three: export block not found');
const names = three.slice(ex + 7, three.lastIndexOf('}')).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(/\s+as\s+/); return `${b || a}:${a}`; });
three = '(function(){' + three.slice(0, ex) + ';window.THREE={' + names.join(',') + '};})();';

const escS = (s) => s.replace(/<\/script/gi, '<\\/script');
const font = fs.readFileSync(path.join(root, 'assets/inter-latin-wght-normal.woff2')).toString('base64');
const js = ['src/engine.js', 'src/factory.js', 'src/hero.js', 'src/main.js'].map(rd).join('\n');
const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Graph, two contributions, managing the factory — /dev/mtl 2026 keynote</title>
<style>@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${font}) format("woff2");}
${rd('src/delegation.css')}</style></head>
<body><div id="delegation"></div>
<noscript>This slide needs JavaScript.</noscript>
<script>${escS(three)}</script>
<script>window.DELEGATION_DATA=${escS(JSON.stringify(data))};</script>
<script>${escS(js)}</script>
<script>window.__delegationLog=[];window.DelegationMain.start(document.getElementById('delegation'));</script>
</body></html>
`;
// One French word family is banned from every output.
const BAN = new RegExp('honn[êe]te', 'i');
if (BAN.test(html)) throw new Error('banned word family found in the output');
if (/(src|href)=["']https?:[^"']*\.(css|js|woff2?|png|jpg|svg)["']/i.test(html.replace(three, ''))) throw new Error('external resource reference found');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/delegation.html'), html);
// Tiny host page to exercise the iframe embedding and the message API (not part of the deliverable).
fs.writeFileSync(path.join(root, 'dist/host-demo.html'), `<!doctype html><html><head><meta charset="utf-8"><title>host demo</title>
<style>html,body{margin:0;height:100%;background:#0b0d32;color:#fff;font:14px system-ui}main{display:grid;grid-template-rows:auto 1fr;height:100%}
.bar{padding:8px 12px;display:flex;gap:8px;align-items:center}iframe{border:0;width:min(100vw,calc((100vh - 44px)*16/9));aspect-ratio:16/9;margin:auto;display:block;background:#fff}button{font:inherit}</style></head>
<body><main><div class="bar"><button id="p">prev</button><button id="n">next</button><button id="e">enter</button>${['frame', 'graph', 'two', 'manage', 'dry', 'org'].map((v) => `<button data-v="${v}">${v}</button>`).join('')}<button id="s">sequence org,graph</button><button id="s0">sequence default</button><span id="log"></span></div>
<iframe id="f" src="delegation.html" allow="fullscreen"></iframe></main>
<script>var f=document.getElementById('f'),log=document.getElementById('log');window.__msgs=[];
function send(m){m.slide='delegation';f.contentWindow.postMessage(m,'*');}
document.getElementById('p').onclick=function(){send({type:'prev'})};document.getElementById('n').onclick=function(){send({type:'next'})};document.getElementById('e').onclick=function(){send({type:'enter',from:'start'})};
document.getElementById('s').onclick=function(){send({type:'sequence',views:['org','graph']})};document.getElementById('s0').onclick=function(){send({type:'sequence',views:[]})};
document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){send({type:'goto',view:b.dataset.v})}});
window.addEventListener('message',function(e){if(e.data&&e.data.source==='slide'){window.__msgs.push(e.data);log.textContent=JSON.stringify(e.data).slice(0,160);}});</script></body></html>
`);
console.log('dist/delegation.html', (html.length / 1024).toFixed(0) + ' kB;', data.classes.length, 'classes,', data.nodes.length, 'nodes,', data.relations.length, 'relations,', data.sequence.length, 'steps');
