// Builds dist/connaissance.html: ONE self-contained file (scripts, styles, font, data inlined; no network).
// Usage: node tools/build.mjs      (Node >= 18, no dependency)
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');

// ---------- data: the last sentence of the keynote abstract, quoted exactly ----------
const speakers = JSON.parse(rd('data/speakers-2026.json'));
const kn = speakers.find((p) => /^Keynote/.test(p.title));
const sentence = kn.description.split(/\n\s*\n/).find((p) => p.startsWith('Cette keynote propose'));
if (!sentence) throw new Error('abstract sentence not found');
const question = sentence.slice(sentence.indexOf(' : ') + 3);
if (!question.startsWith('et si le prochain grand chantier') || !kn.description.includes(question)) throw new Error('question not found in the abstract');
const DATA = { logo: rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, ''), abstract: { title: kn.title, sentence, question } };

// ---------- consistency checks ----------
const ctx = {};
new Function('window', rd('src/terms.js'))(ctx);
const { KN_TERMS: TERMS, KN_SOURCES: SRC, KN_EVENTS: EVENTS, KN_ABOUT: ABOUT, KN_CHAPTERS: CH, KN_SEQUENCE: SEQ, KN_WALKS: WALKS } = ctx;
for (const [k, t] of Object.entries(TERMS)) { const o = t.use ? t[t.use] : t; if (!o || o.en == null || o.fr == null) throw new Error('term without en/fr: ' + k); }
const scene = rd('src/scene.js');
for (const m of scene.matchAll(/\b(?:k|sub|t|s): '([a-z0-9.]+\.[a-z0-9.]+)'/gi)) if (!TERMS[m[1]]) throw new Error('scene.js: unknown term ' + m[1]);
for (const e of EVENTS) { if (!/^\d{4}-\d\d-\d\d$/.test(e.date)) throw new Error('event date ' + e.id); for (const s of e.sources) if (!SRC[s]) throw new Error(`event ${e.id}: unknown source ${s}`); if (!/^(documented|reading|none)$/.test(e.effect.kind)) throw new Error('effect kind ' + e.id); }
for (const s of Object.values(SRC)) if (!/^(verified|research|secondary|not found)$/.test(s.status) || !/^https:\/\//.test(s.url)) throw new Error('bad source ' + s.label);
const views = CH.flatMap((c) => c.views);
for (const v of views) { if (!ABOUT[v]) throw new Error('no about text for ' + v); if (!TERMS['view.' + v]) throw new Error('no label for view ' + v); for (const s of ABOUT[v].sources) if (!SRC[s]) throw new Error('about ' + v + ': unknown source ' + s); }
for (const w of [SEQ, ...Object.values(WALKS)]) for (const v of w) if (!views.includes(v)) throw new Error('walk: unknown view ' + v);
for (const c of CH) if (!TERMS['nav.' + c.id]) throw new Error('no nav term for ' + c.id);

// ---------- three.js as a classic script ----------
let three = rd('assets/three.module.min.js');
const ex = three.lastIndexOf('export{');
if (ex < 0) throw new Error('three: export block not found');
const names = three.slice(ex + 7, three.lastIndexOf('}')).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(/\s+as\s+/); return `${b || a}:${a}`; });
three = '(function(){' + three.slice(0, ex) + ';window.THREE={' + names.join(',') + '};})();';

const escS = (s) => s.replace(/<\/script/gi, '<\\/script');
const font = fs.readFileSync(path.join(root, 'assets/inter-latin-wght-normal.woff2')).toString('base64');
// syntax check of every source before anything is written
for (const f of ['src/terms.js', 'src/engine.js', 'src/scene.js', 'src/main.js']) new Function(rd(f));
const js = ['src/terms.js', 'src/engine.js', 'src/scene.js', 'src/main.js'].map(rd).join('\n');
const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Knowledge engineering — /dev/mtl 2026 keynote</title>
<style>@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${font}) format("woff2");}
${rd('src/connaissance.css')}</style></head>
<body><div id="connaissance"></div>
<script>${escS(three)}</script>
<script>window.KN_DATA=${escS(JSON.stringify(DATA))};</script>
<script>${escS(js)}</script>
<script>window.__knLog=[];window.KnMain.start(document.getElementById('connaissance'));</script>
</body></html>
`;
// One French word family is banned from every output.
const BAN = new RegExp('honn[êe]te', 'i');
if (BAN.test(html)) throw new Error('banned word family found in the output');
if (/src=["']https?:|href=["']https?:[^"']*\.(css|js)|@import|fetch\(|XMLHttpRequest|importScripts/i.test(html.replace(three, ''))) throw new Error('external resource reference found');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/connaissance.html'), html);
fs.writeFileSync(path.join(root, 'dist/host-demo.html'), `<!doctype html><html><head><meta charset="utf-8"><title>host demo</title>
<style>html,body{margin:0;height:100%;background:#0b0d32;color:#fff;font:14px system-ui}main{display:grid;grid-template-rows:auto 1fr;height:100%}
.bar{padding:8px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}iframe{border:0;width:min(100vw,calc((100vh - 44px)*16/9));aspect-ratio:16/9;margin:auto;display:block;background:#fff}button{font:inherit}</style></head>
<body><main><div class="bar"><button id="p">prev</button><button id="n">next</button>${views.map((v) => `<button data-v="${v}">${v}</button>`).join('')}<button id="short">sequence: short</button><button id="def">sequence: default</button><span id="log"></span></div>
<iframe id="f" src="connaissance.html" allow="fullscreen"></iframe></main>
<script>var f=document.getElementById('f'),log=document.getElementById('log');window.__msgs=[];
function send(m){m.slide='connaissance';f.contentWindow.postMessage(m,'*');}
document.getElementById('p').onclick=function(){send({type:'prev'})};document.getElementById('n').onclick=function(){send({type:'next'})};
document.getElementById('short').onclick=function(){send({type:'sequence',views:${JSON.stringify(WALKS.short)}})};document.getElementById('def').onclick=function(){send({type:'sequence',views:[]})};
document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){send({type:'goto',view:b.dataset.v})}});
window.addEventListener('message',function(e){if(e.data&&e.data.source==='slide'){window.__msgs.push(e.data);log.textContent=JSON.stringify(e.data).slice(0,160);}});</script></body></html>
`);
console.log('dist/connaissance.html', (html.length / 1024).toFixed(0) + ' kB;', views.length, 'views,', SEQ.length, 'steps,', EVENTS.length, 'events,', Object.keys(TERMS).length, 'terms');
