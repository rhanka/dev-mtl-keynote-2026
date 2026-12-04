// Builds dist/journee.html: ONE self-contained file (scripts, styles, font, photos, data inlined).
// Usage: node tools/build.mjs      (Node >= 18, no dependency)
// Inputs: data/*.json, assets/ (faces, font, logo, three.module.min.js), src/ (shell + slide).
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const root = path.join(here, '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const json = (p) => JSON.parse(rd(p));
const b64 = (p) => fs.readFileSync(path.join(root, p)).toString('base64');

// ---------- data ----------
const speakers = json('data/speakers-2026.json');
const daymap = json('data/daymap.source.json');
const keynote = json('data/keynote.json');
const refs = json('data/references.json');
const orgs = json('data/orgs.json');
const li = json('data/linkedin.json');
const timeline = json('data/timeline.json');
const factsEn = json('data/facts-en.json');
const endLinks = json('data/end-links.json');
const videos = json('data/videos.json');

// One French word family is banned from every output: elide it visibly in quoted site text.
const elided = [];
const BAN = new RegExp('honn[êe]te(?:ment|té|s)?', 'gi');
// data/speakers-2026.json is a copy of the site data where that word is already replaced by "[…]".
const clean = (s, where) => { const out = (s || '').replace(BAN, '[…]').trim(); for (const _ of out.matchAll(/\[…\]/g)) elided.push(where); return out; };

const slugOf = (img) => path.basename(img).replace(/\.[a-z]+$/i, '');
const FAMILY_COLORS = { delegation: '#4E79A7', knowledge: '#F28E2B', security: '#E15759', cost: '#76B7B2', platform: '#59A14F', craft: '#B8962B', reliability: '#B07AA1', physical: '#D37295' };

const people = speakers.map((p) => {
  const id = slugOf(p.image);
  const l = li.people[id] || { status: 'not covered', url: p.linkedin || null };
  return {
    id, name: p.name, position: p.position || '', community: p.community || '', bio: clean(p.bio, `${p.name} — bio`),
    github: p.github ? (/^https?:/.test(p.github) ? p.github : 'https://github.com/' + p.github) : '', linkedin: p.linkedin || '', website: p.website || '',
    devmtl: 'https://www.dev-mtl.ca/speaker/' + id,
    li: { status: l.status || 'not covered', headline: l.headline || '', role: l.role || '', en: l.summary_en || '', fr: l.summary_fr || '', readAt: l.readAt || '', source: l.source || '', photo: l.photo || 'devmtl' },
    photo: 'data:image/jpeg;base64,' + b64(`assets/faces/${id}.jpg`),
  };
});
people.sort((a, b) => a.name.localeCompare(b.name));
const personBySlug = new Map(people.map((p) => [p.id, p]));
const spBySlug = new Map(speakers.map((p) => [slugOf(p.image), p]));

const videoByTalkId = new Map();
const videoBySpeaker = new Map();
for (const [id, v] of Object.entries(videos.talks || {})) {
  const entry = { url: v.provisional ? videos.channel : (v.url || videos.channel), provisional: !!v.provisional };
  videoByTalkId.set(id, entry);
  for (const sp of (v.speakers || [])) videoBySpeaker.set(sp, entry);
}
const videoForUrl = (u) => {
  const m = /^https?:\/\/(?:www\.)?dev-mtl\.ca\/speaker\/([a-z0-9-]+)/i.exec(u || '');
  return m ? (videoBySpeaker.get(m[1]) || null) : null;
};

const TRACKS = { 0: { en: 'Plenary', fr: 'Plénière' }, 1: { en: 'Track 1 (FR)', fr: 'Track 1 (FR)' }, 2: { en: 'Track 2 (EN)', fr: 'Track 2 (EN)' }, 3: { en: 'Track 3 (Communities)', fr: 'Track 3 (Communautés)' } };
const talks = [keynote, ...daymap.talks].map((t) => {
  const p0 = spBySlug.get(t.speakers[0]);
  if (!p0) throw new Error('unknown speaker ' + t.speakers[0]);
  for (const s of t.speakers) if (!personBySlug.has(s)) throw new Error('unknown speaker ' + s);
  const video = videoByTalkId.get(t.id) || videoBySpeaker.get(t.speakers[0]) || null;
  if (!video) throw new Error('videos.json: missing entry for talk ' + t.id);
  return {
    id: t.id, time: t.time, track: t.track, speakers: t.speakers, title: p0.title.replace(/^Keynote - /, ''), keynote: t.id === 'keynote',
    short_en: t.short_en, short_fr: t.short_fr, description: clean(p0.description, `${p0.name} — abstract`),
    url: 'https://www.dev-mtl.ca/speaker/' + t.speakers[0], video,
    links: t.links.map(([c, conf, score, why]) => ({ c, conf, score, why })),
  };
});
const conceptIds = new Set(daymap.trends.map((t) => t.id));
for (const t of talks) for (const l of t.links) if (!conceptIds.has(l.c)) throw new Error('unknown concept ' + l.c);

const attachRefVideo = (list) => (list || []).map((r) => { const v = videoForUrl(r.url); return v ? { ...r, video: v } : r; });
const concepts = daymap.trends.map((t) => {
  const r = refs.concepts[t.id] || { founding: [], studies: [] };
  const fe = factsEn[t.id] || [];
  return { id: t.id, family: t.family, en: t.en, fr: t.fr, facts: t.facts.map((f, i) => ({ ...f, en: fe[i] || null })), founding: attachRefVideo(r.founding), studies: attachRefVideo(r.studies) };
});
const data = {
  built: new Date().toISOString().slice(0, 10), refsChecked: refs.checked,
  families: daymap.families.map((f) => ({ id: f.id, en: f.en, fr: f.fr, color: FAMILY_COLORS[f.id] || '#64748b' })),
  concepts, people, talks, tracks: TRACKS,
  similar: daymap.similar.map(([a, b, score, why]) => ({ a, b, score, why })),
  orgs: orgs.orgs, ties: orgs.ties.map(([p, o, role, basis]) => { if (!personBySlug.has(p)) throw new Error('tie: unknown person ' + p); return { p, o, role, basis }; }),
  // Schedule rows published on dev-mtl.ca (labels without their emoji).
  breaks: [
    { time: '08:00', en: 'Greetings & Coffee', fr: 'Accueil & Café' }, { time: '09:30', en: 'Break', fr: 'Pause' }, { time: '10:45', en: 'Break', fr: 'Pause' },
    { time: '11:45', en: 'Lunch (included)', fr: 'Repas (inclus)' }, { time: '14:00', en: 'Break', fr: 'Pause' }, { time: '15:00', en: 'Break', fr: 'Pause' },
    { time: '16:00', en: 'Break', fr: 'Pause' }, { time: '17:00', en: 'The End', fr: 'Fin' },
  ],
  timeline: { checked: timeline.checked, papers: attachRefVideo(timeline.papers), series: timeline.series },
  // Footer band of the Agenda view (data/end-links.json): the GitHub link ships only when showRepoLink is true.
  endLinks: [endLinks.site].concat(endLinks.youtube ? [endLinks.youtube] : [], endLinks.showRepoLink === true ? [endLinks.repo] : [], [endLinks.talk]),
  videos: { channel: videos.channel },
  elided,
};
for (const p of timeline.papers) for (const c of p.concepts) if (!conceptIds.has(c[0])) throw new Error('timeline: unknown concept ' + c[0]);

// ---------- three.js as a classic script ----------
let three = rd('assets/three.module.min.js');
const ex = three.lastIndexOf('export{');
if (ex < 0) throw new Error('three: export block not found');
const names = three.slice(ex + 7, three.lastIndexOf('}')).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(/\s+as\s+/); return `${b || a}:${a}`; });
three = '(function(){' + three.slice(0, ex) + ';window.THREE={' + names.join(',') + '};})();';

// ---------- assemble ----------
const esc = (s) => s.replace(/<\/(script)/gi, '<\\/$1');
const logo = rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, '');
const css = `@font-face{font-family:"Inter Variable";font-style:normal;font-display:block;font-weight:100 900;src:url(data:font/woff2;base64,${b64('assets/fonts/inter-latin-wght-normal.woff2')}) format("woff2");}\n` + rd('src/shell/shell.css') + '\n' + rd('src/journee/journee.css');
const scripts = ['src/shell/backends.js', 'src/shell/shell.js', 'src/journee/skins.js', 'src/journee/layouts.js', 'src/journee/panel.js', 'src/journee/main.js'];
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>/dev/mtl 2026 · The day</title>
<style>
${css}
</style>
</head>
<body>
<div id="slide" class="journee"></div>
<noscript>This slide needs JavaScript.</noscript>
<script>${esc(three)}</script>
<script>window.JOURNEE_DATA=${esc(JSON.stringify(data))};window.JOURNEE_LOGO=${esc(JSON.stringify(logo))};</script>
${scripts.map((s) => `<script>/* ${s} */\n${esc(rd(s))}</script>`).join('\n')}
</body>
</html>
`;
if (BAN.test(html)) throw new Error('banned word found in output');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/journee.html'), html);

// Tiny host page to exercise the iframe embedding and the message API (not part of the deliverable).
fs.writeFileSync(path.join(root, 'dist/host-demo.html'), `<!doctype html><html><head><meta charset="utf-8"><title>host demo</title>
<style>html,body{margin:0;height:100%;background:#0b0d32;color:#fff;font:14px system-ui}main{display:grid;grid-template-rows:auto 1fr;height:100%}
.bar{padding:8px 12px;display:flex;gap:8px;align-items:center}iframe{border:0;width:min(100vw,calc((100vh - 44px)*16/9));aspect-ratio:16/9;margin:auto;display:block;background:#fff}button{font:inherit}</style></head>
<body><main><div class="bar"><button id="p">prev</button><button id="n">next</button><button data-v="people">people</button><button data-v="bios">bios</button><button data-v="agenda">agenda</button><span id="log"></span></div>
<iframe id="f" src="journee.html" allow="fullscreen"></iframe></main>
<script>var f=document.getElementById('f'),log=document.getElementById('log');window.__msgs=[];
function send(m){m.slide='journee';f.contentWindow.postMessage(m,'*');}
document.getElementById('p').onclick=function(){send({type:'prev'})};document.getElementById('n').onclick=function(){send({type:'next'})};
document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){send({type:'goto',view:b.dataset.v})}});
window.addEventListener('message',function(e){if(e.data&&e.data.source==='slide'){window.__msgs.push(e.data);log.textContent=JSON.stringify(e.data).slice(0,160);}});</script></body></html>
`);
const kb = (n) => (n / 1024).toFixed(0) + ' kB';
console.log(`dist/journee.html ${kb(Buffer.byteLength(html))} · ${people.length} people, ${talks.length} talks, ${concepts.length} concepts, ${data.orgs.length} orgs`);
console.log('elided:', elided.length ? elided.join(' | ') : 'none');
