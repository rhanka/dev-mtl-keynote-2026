// Builds dist/usine.html: ONE self-contained file (scripts, styles, font, data inlined; no network).
// Usage: node tools/build.mjs      (Node >= 18, no dependency)
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
// --variant <name>: also load src/variants/<name>.js (and .css if present) and write dist/usine-<name>.html.
// Without it the output is the default slide, unchanged.
const vi = process.argv.indexOf('--variant'), variant = vi > 0 ? process.argv[vi + 1] : '';
if (variant && !/^[a-z0-9-]+$/.test(variant)) throw new Error('bad variant name');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const json = (p) => JSON.parse(rd(p));

// ---------- data ----------
const speakers = json('data/speakers-2026.json');
const daymap = json('data/daymap.source.json');
const keynote = json('data/keynote.json');
const videos = JSON.parse(fs.readFileSync(path.join(root, '../journee/data/videos.json'), 'utf8'));
const videoByTalkId = new Map();
const videoBySpeaker = new Map();
for (const [id, v] of Object.entries(videos.talks || {})) {
  const entry = { url: v.provisional ? videos.channel : (v.url || videos.channel), provisional: !!v.provisional };
  videoByTalkId.set(id, entry);
  for (const sp of (v.speakers || [])) videoBySpeaker.set(sp, entry);
}
const slug = (img) => path.basename(img).replace(/\.[a-z]+$/i, '');
const bySlug = new Map(speakers.map((p) => [slug(p.image), p]));
const kn = speakers.find((p) => /^Keynote/.test(p.title));
const paras = kn.description.split(/\n\s*\n/);
const echo = paras.find((p) => p.startsWith('Pendant ce temps'));
if (!echo) throw new Error('echoed paragraph not found in the keynote abstract');
const talks = [keynote, ...daymap.talks].map((t) => {
  const ps = t.speakers.map((s) => { const p = bySlug.get(s); if (!p) throw new Error('unknown speaker ' + s); return p; });
  return { id: t.id, time: t.time, names: ps.map((p) => p.name).join(' & '), title: ps[0].title.replace(/^Keynote - /, ''), video: videoByTalkId.get(t.id) || videoBySpeaker.get(t.speakers[0]) || null, links: t.links.map(([c, conf, score, why]) => ({ c, conf, score, why })) };
});
const concepts = Object.fromEntries(daymap.trends.map((t) => [t.id, { en: t.en, fr: t.fr }]));
const DATA = { logo: rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, ''), concepts, talks, videoChannel: videos.channel, abstract: { title: kn.title, echo } };

// Stations of the 2026 factory -> talks of the day: the owner-validated mapping (data/talks-y26.json), read only for a
// variant that draws the stations (window.USINE_STATIONS). Faces: 96 px copies of slides/journee/assets/faces
// (assets/faces/<slug>.jpg, made once with ffmpeg: -vf scale=96:96 -q:v 6), inlined once per speaker.
if (variant && /USINE_STATIONS/.test(rd('src/variants/' + variant + '.js'))) {
  const map = json('data/talks-y26.json'); DATA.stations = {}; DATA.faces = {};
  for (const s of map.stations) DATA.stations[s.id] = s.talks.map((g) => {
    const ps = g.map((k) => { const p = bySlug.get(k); if (!p) throw new Error('talks-y26: unknown speaker ' + k); return p; });
    if (ps.some((p) => p.title !== ps[0].title || p.time !== ps[0].time)) throw new Error('talks-y26: ' + g.join(' + ') + ' are not the same talk');
    for (const k of g) { const f = path.join(root, 'assets/faces', k + '.jpg'); if (!fs.existsSync(f)) throw new Error('talks-y26: no face for ' + k + ' (assets/faces)'); DATA.faces[k] = 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64'); }
    return { names: ps.map((p) => p.name).join(' & '), time: ps[0].time.slice(11, 16), title: ps[0].title, faces: g, video: videoBySpeaker.get(g[0]) || null };
  });
  if ((map.uncovered || []).some((k) => DATA.faces[k])) throw new Error('talks-y26: a speaker is both mapped and listed as uncovered');
}

// ---------- consistency checks ----------
const ctx = {}; const win = { window: ctx };
for (const f of ['src/terms.js', 'src/content.js']) new Function('window', rd(f))(ctx);
const { USINE_TERMS: TERMS, USINE_CONTENT: C, USINE_SEQUENCE: SEQ } = ctx;
const used = new Set();
for (const [id, k] of Object.entries(C.keywords)) {
  if (!TERMS[k.term]) throw new Error(`keyword ${id}: unknown term ${k.term}`);
  for (const [c, basis] of k.concepts) { if (!concepts[c]) throw new Error(`keyword ${id}: unknown concept ${c}`); if (!/^(EXTRACTED|INFERRED)$/.test(basis)) throw new Error(`keyword ${id}: bad basis`); used.add(c); }
  for (const s of k.sources) if (!C.sources[s]) throw new Error(`keyword ${id}: unknown source ${s}`);
  if (k.origin === 'abstract' && k.quote && !kn.description.includes(k.quote)) throw new Error(`keyword ${id}: quote not in the abstract: ${k.quote}`);
}
const missing = Object.keys(concepts).filter((c) => !used.has(c));
if (missing.length) throw new Error('concepts of the day with no keyword: ' + missing.join(', '));
for (const [id, v] of Object.entries(C.views)) for (const s of v.sources) if (!C.sources[s]) throw new Error(`view ${id}: unknown source ${s}`);
for (const [k, t] of Object.entries(TERMS)) { const o = t.use ? t[t.use] : t; if (!o || o.en == null || o.fr == null) throw new Error('term without en/fr: ' + k); }

// ---------- three.js as a classic script ----------
let three = rd('assets/three.module.min.js');
const ex = three.lastIndexOf('export{');
if (ex < 0) throw new Error('three: export block not found');
const names = three.slice(ex + 7, three.lastIndexOf('}')).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(/\s+as\s+/); return `${b || a}:${a}`; });
three = '(function(){' + three.slice(0, ex) + ';window.THREE={' + names.join(',') + '};})();';

const escS = (s) => s.replace(/<\/script/gi, '<\\/script');
const font = fs.readFileSync(path.join(root, 'assets/inter-latin-wght-normal.woff2')).toString('base64');
const js = ['src/terms.js', 'src/content.js', 'src/views.js', 'src/engine.js', 'src/scene.js'].concat(variant ? ['src/variants/' + variant + '.js'] : [], ['src/main.js']).map(rd).join('\n');
const vcss = variant && fs.existsSync(path.join(root, 'src/variants/' + variant + '.css')) ? '\n' + rd('src/variants/' + variant + '.css') : '';
const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The agentic factory — /dev/mtl 2026 keynote</title>
<style>@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${font}) format("woff2");}
${rd('src/usine.css')}${vcss}</style></head>
<body><div id="usine"></div>
<script>${escS(three)}</script>
<script>window.USINE_DATA=${escS(JSON.stringify(DATA))};</script>
<script>${escS(js)}</script>
<script>window.__usineLog=[];window.UsineMain.start(document.getElementById('usine'));</script>
</body></html>
`;
// One French word family is banned from every output.
const BAN = new RegExp('honn[êe]te', 'i');
if (BAN.test(html)) throw new Error('banned word family found in the output');
if (/src=["']https?:|href=["']https?:[^"']*\.(css|js)/i.test(html.replace(three, ''))) throw new Error('external resource reference found');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
const outName = variant ? 'usine-' + variant + '.html' : 'usine.html';
fs.writeFileSync(path.join(root, 'dist', outName), html);
if (variant) { console.log('dist/' + outName, (html.length / 1024).toFixed(0) + ' kB (variant ' + variant + ')'); process.exit(0); }
fs.writeFileSync(path.join(root, 'dist/host-demo.html'), `<!doctype html><html><head><meta charset="utf-8"><title>host demo</title>
<style>html,body{margin:0;height:100%;background:#0b0d32;color:#fff;font:14px system-ui}main{display:grid;grid-template-rows:auto 1fr;height:100%}
.bar{padding:8px 12px;display:flex;gap:8px;align-items:center}iframe{border:0;width:min(100vw,calc((100vh - 44px)*16/9));aspect-ratio:16/9;margin:auto;display:block;background:#fff}button{font:inherit}</style></head>
<body><main><div class="bar"><button id="p">prev</button><button id="n">next</button><button data-v="y26">y26</button><button data-v="svc27">svc27</button><button data-v="mfg27b">mfg27b</button><button data-v="seg">seg</button><span id="log"></span></div>
<iframe id="f" src="usine.html" allow="fullscreen"></iframe></main>
<script>var f=document.getElementById('f'),log=document.getElementById('log');window.__msgs=[];
function send(m){m.slide='usine';f.contentWindow.postMessage(m,'*');}
document.getElementById('p').onclick=function(){send({type:'prev'})};document.getElementById('n').onclick=function(){send({type:'next'})};
document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){send({type:'goto',view:b.dataset.v})}});
window.addEventListener('message',function(e){if(e.data&&e.data.source==='slide'){window.__msgs.push(e.data);log.textContent=JSON.stringify(e.data).slice(0,160);}});</script></body></html>
`);
console.log('dist/usine.html', (html.length / 1024).toFixed(0) + ' kB;', talks.length, 'talks,', Object.keys(concepts).length, 'concepts,', Object.keys(C.keywords).length, 'keywords,', SEQ.length, 'steps');
