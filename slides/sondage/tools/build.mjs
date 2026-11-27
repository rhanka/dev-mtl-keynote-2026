// Builds dist/sondage.html: ONE self-contained file (script, styles, font, logo, QR, terms inlined).
// Usage: node tools/build.mjs      (Node >= 18, no dependency). The poll data itself is fetched at run time (src/main.js).
import fs from 'node:fs';
import path from 'node:path';
import { generateQrSvg } from '../../ouverture/tools/qr-svg.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), slides = path.join(root, '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const cfg = JSON.parse(rd('data/sondage.json'));
for (const [k, t] of Object.entries(cfg.terms)) if (t.fr == null || t.en == null) throw new Error('term without fr/en: ' + k);
const u = new URL(cfg.resultsUrl); // the QR of the slide opens the results page, not the questionnaire
const syn = JSON.parse(rd('data/synthetic.json')); // illustrative synthesis (tools/synthetic.mjs)
const slim = (b) => ({ title: b.title, facts: b.facts.map((f) => ({ text: f.text, sector: f.sector })), takeaway: b.takeaway, notice: b.notice });
const data = {
  api: cfg.api.replace(/\/$/, ''), terms: cfg.terms,
  logo: fs.readFileSync(path.join(slides, 'ouverture/assets/devmtl-logo.svg'), 'utf8').replace(/<!--[\s\S]*?-->/g, ''),
  poll: { url: cfg.resultsUrl, host: u.host, path: u.pathname.replace(/\/$/, ''), qrSvg: generateQrSvg(cfg.resultsUrl, { margin: 4, darkColor: '#000000', lightColor: '#ffffff' }).svg },
  synthetic: { seed: syn.seed, count: syn.count, leaders: syn.leaders, slide: { schema: syn.slide.schema, source: syn.slide.source, mode: '', badge: null, counts: syn.slide.counts, fr: slim(syn.slide.fr), en: slim(syn.slide.en) } },
};
const font = fs.readFileSync(path.join(slides, 'ouverture/assets/inter-latin-wght-normal.woff2')).toString('base64');
const escS = (s) => s.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Poll results — /dev/mtl 2026 keynote</title>
<style>@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${font}) format("woff2");}
${rd('src/sondage.css')}</style></head>
<body><div id="sondage"></div>
<noscript>This slide needs JavaScript.</noscript>
<script>window.SONDAGE_DATA=${escS(JSON.stringify(data))};</script>
<script>${escS(rd('src/main.js'))}</script>
<script>window.__sondageLog=[];window.SondageMain.start(document.getElementById('sondage'));</script>
</body></html>
`;
// One French word family is banned from every output.
const BAN = new RegExp('honn[êe]te', 'i');
if (BAN.test(html)) throw new Error('banned word family found in the output');
if (/(src|href)=["']https?:/i.test(html)) throw new Error('external resource reference found');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/sondage.html'), html);
console.log('dist/sondage.html', (html.length / 1024).toFixed(0) + ' kB; api', data.api);
