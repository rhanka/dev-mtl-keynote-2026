// Builds dist/ouverture.html: ONE self-contained file (script, styles, font, faces, cover, data inlined).
// Usage: node tools/build.mjs      (Node >= 18, no dependency)
import fs from 'node:fs';
import path from 'node:path';
import { generateQrSvg } from './qr-svg.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const b64 = (p) => fs.readFileSync(path.join(root, p)).toString('base64');
const cfg = JSON.parse(rd('data/ouverture.json'));
const raw = JSON.parse(rd('data/speakers-2026.json'));
const all = Array.isArray(raw) ? raw : Object.values(raw);

// ---------- the day, computed from the speaker data ----------
const slug = (s) => path.basename(s.image).replace(/\.[a-z]+$/i, '');
const mins = (t) => { const m = /T(\d\d):(\d\d)/.exec(t); return +m[1] * 60 + +m[2]; };
const key = all.find((s) => /^Keynote\b/i.test(s.title));
if (!key) throw new Error('keynote not found in the speaker data');
const title = key.title.replace(/^Keynote\s*[-–—:]\s*/i, '');
if (title !== cfg.expectTitle) throw new Error('keynote title changed in the data: ' + title);
const lastPara = key.description.trim().split(/\n\s*\n/).pop().trim();
const sentences = lastPara.split(/(?<=[.!?…])\s+(?=[A-ZÀ-Ý«])/);
const question = sentences[sentences.length - 1];
if (!key.description.trim().endsWith(question)) throw new Error('question is not the end of the abstract');
const cut = question.lastIndexOf(' : '); // the question itself starts after the last colon
const speakers = all.map((s) => {
  const f = 'assets/faces/' + slug(s) + '.jpg';
  if (!fs.existsSync(path.join(root, f))) throw new Error('face missing: ' + f);
  return { id: slug(s), name: s.name, t: mins(s.time), track: s.track, talk: s.title, keynote: s === key, face: 'data:image/jpeg;base64,' + b64(f) };
}).sort((a, b) => a.t - b.t || a.track - b.track);
const sessions = new Set(all.map((s) => s.time + '|' + s.track));
const pollUrl = 'https://dev-mtl-keynote-2026.sent-tech.ca/sondage';
const pollQr = generateQrSvg(pollUrl, { margin: 4, darkColor: '#000000', lightColor: '#ffffff' });
// Variant B of the participant page (polls/README.md, A/B): shown instead when the deck says `poll: { variant: 'b' }` (deck/deck-data.js).
const pollUrlB = pollUrl + '/b';
const data = {
  views: cfg.views, terms: cfg.terms,
  logo: rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, ''),
  cover: 'data:image/jpeg;base64,' + b64('assets/haykin-1994-cover.jpg'),
  poll: {
    url: pollUrl,
    host: 'dev-mtl-keynote-2026.sent-tech.ca',
    path: '/sondage',
    qrSvg: pollQr.svg,
  },
  pollB: { url: pollUrlB, host: 'dev-mtl-keynote-2026.sent-tech.ca', path: '/sondage/b', qrSvg: generateQrSvg(pollUrlB, { margin: 4, darkColor: '#000000', lightColor: '#ffffff' }).svg },
  speakers,
  slots: [...new Set(speakers.map((s) => s.t))],
  counts: { talks: sessions.size, speakers: all.length, tracks: new Set(all.map((s) => s.track)).size },
  keynote: { id: slug(key), name: key.name, position: key.position, title, question, lead: cut > 0 ? question.slice(0, cut + 3) : '', ask: cut > 0 ? question.slice(cut + 3) : question,
    // English wording of the title slide (data/ouverture.json keynoteEn): the published data is French only.
    en: { title: cfg.keynoteEn.title, underline: cfg.keynoteEn.underline, lead: cfg.keynoteEn.lead, ask: cfg.keynoteEn.ask, question: cfg.keynoteEn.lead + cfg.keynoteEn.ask } },
};
for (const k of ['title', 'underline', 'lead', 'ask']) if (!cfg.keynoteEn || !cfg.keynoteEn[k]) throw new Error('keynoteEn without ' + k);
if (!cfg.keynoteEn.title.includes(cfg.keynoteEn.underline)) throw new Error('keynoteEn.underline is not in the English title');
for (const v of cfg.views) if (!cfg.terms['view.' + v]) throw new Error('view without a label: ' + v);
for (const [k, t] of Object.entries(cfg.terms)) if (t.fr == null || t.en == null) throw new Error('term without fr/en: ' + k);

const escS = (s) => s.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Opening — /dev/mtl 2026 keynote</title>
<style>@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${b64('assets/inter-latin-wght-normal.woff2')}) format("woff2");}
${rd('src/ouverture.css')}</style></head>
<body><div id="ouverture"></div>
<noscript>This slide needs JavaScript.</noscript>
<script>window.OUVERTURE_DATA=${escS(JSON.stringify(data))};</script>
<script>${escS(rd('src/main.js'))}</script>
<script>window.__ouvertureLog=[];window.OuvertureMain.start(document.getElementById('ouverture'));</script>
</body></html>
`;
// One French word family is banned from every output.
const BAN = new RegExp('honn[êe]te', 'i');
if (BAN.test(html)) throw new Error('banned word family found in the output');
if (/(src|href)=["']https?:/i.test(html)) throw new Error('external resource reference found');
if (html.length > 2 * 1024 * 1024) throw new Error('output over 2 MB: ' + html.length);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/ouverture.html'), html);
// Tiny host page to exercise the iframe embedding and the message API (not part of the deliverable).
fs.writeFileSync(path.join(root, 'dist/host-demo.html'), `<!doctype html><html><head><meta charset="utf-8"><title>host demo</title>
<style>html,body{margin:0;height:100%;background:#0b0d32;color:#fff;font:14px system-ui}main{display:grid;grid-template-rows:auto 1fr;height:100%}
.bar{padding:8px 12px;display:flex;gap:8px;align-items:center}iframe{border:0;width:min(100vw,calc((100vh - 44px)*16/9));aspect-ratio:16/9;margin:auto;display:block;background:#fff}button{font:inherit}</style></head>
<body><main><div class="bar"><button id="p">prev</button><button id="n">next</button><button id="e">enter</button><button id="ee">enter end</button>${cfg.views.map((v) => `<button data-v="${v}">${v}</button>`).join('')}<button id="l">lang</button><span id="log"></span></div>
<iframe id="f" src="ouverture.html" allow="fullscreen"></iframe></main>
<script>var f=document.getElementById('f'),log=document.getElementById('log'),lang='fr';window.__msgs=[];
function send(m){m.slide='ouverture';f.contentWindow.postMessage(m,'*');}
document.getElementById('p').onclick=function(){send({type:'prev'})};document.getElementById('n').onclick=function(){send({type:'next'})};
document.getElementById('e').onclick=function(){send({type:'enter',from:'start'})};document.getElementById('ee').onclick=function(){send({type:'enter',from:'end'})};
document.getElementById('l').onclick=function(){lang=lang==='fr'?'en':'fr';send({type:'lang',lang:lang})};
document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){send({type:'goto',view:b.dataset.v})}});
window.addEventListener('message',function(e){if(e.data&&e.data.source==='slide'){window.__msgs.push(e.data);log.textContent=JSON.stringify(e.data).slice(0,160);}});</script></body></html>
`);
console.log('dist/ouverture.html', (html.length / 1024).toFixed(0) + ' kB;', data.counts.talks, 'talks,', data.counts.speakers, 'speakers,', data.counts.tracks, 'tracks;', 'question:', JSON.stringify(data.keynote.ask));
