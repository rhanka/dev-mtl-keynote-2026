// Regenerates the speakers' photos (not in the public repository: assets/manifest.json group "speaker-faces") from the
// public dev-mtl.ca site. Node + the ffmpeg binary, no dependency. The CI does not run this: it pulls the exact bytes
// from the private bucket (tools/assets-pull.mjs); this is the documented way to rebuild them when the speakers change
// or the bucket is lost. JPEG re-encoding is not byte-identical: run tools/assets-push.mjs afterwards.
//
//   node tools/faces-fetch.mjs [--out <dir>] [--force] [--cache <dir>]
//
//   source   https://www.dev-mtl.ca/<image> for every speaker of slides/journee/data/speakers-2026.json (field image),
//            and the organizer photo https://www.dev-mtl.ca/organizers/cedric-l-homme.jpeg (slides/bio/data/config.json)
//   outputs  (under --out, default the repository root; an existing file is kept unless --force)
//            slides/journee/assets/faces/<slug>.jpg    360 px, centre crop
//            slides/ouverture/assets/faces/<slug>.jpg  copy of the journee file
//            artifact/faces/<slug>.jpg                 192 px from the journee file
//            cinematic/assets/faces/<slug>.jpg         96 px, keynote speaker left out (as cinematic/tools/make-faces.mjs)
//            slides/usine/assets/faces/<slug>.jpg      96 px, the speakers of slides/usine/data/talks-y26.json
//            slides/bio/assets/cedric-l-homme.jpg      360 px
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const OUT = path.resolve(arg('out', root)), FORCE = process.argv.includes('--force');
const CACHE = path.resolve(arg('cache', path.join(os.tmpdir(), 'faces-fetch')));
const SITE = 'https://www.dev-mtl.ca/';
const json = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const speakers = json('slides/journee/data/speakers-2026.json');
const keynote = json('slides/journee/data/keynote.json').speakers;
const usine = new Set(json('slides/usine/data/talks-y26.json').stations.flatMap((s) => s.talks.flat()));
fs.mkdirSync(CACHE, { recursive: true });

async function download(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return;
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'faces-fetch (keynote build)' } });
      if (r.status !== 200 || !/^image\//.test(r.headers.get('content-type') || '')) throw new Error(`${url}: HTTP ${r.status} ${r.headers.get('content-type')}`);
      fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
      return;
    } catch (e) { if (attempt >= 3) throw e; await new Promise((res) => setTimeout(res, 2000 * attempt)); }
  }
}
let written = 0, kept = 0;
function jpeg(from, to, size, q, crop) {
  const dest = path.join(OUT, to);
  if (fs.existsSync(dest) && !FORCE) { kept++; return; }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  const vf = crop ? `scale=${size}:${size}:force_original_aspect_ratio=increase:flags=lanczos,crop=${size}:${size}` : `scale=${size}:${size}:flags=lanczos`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', from, '-vf', vf, '-frames:v', '1', '-q:v', String(q), '-map_metadata', '-1', '-bitexact', dest]);
  written++;
}
function copy(from, to) {
  const dest = path.join(OUT, to);
  if (fs.existsSync(dest) && !FORCE) { kept++; return; }
  fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.copyFileSync(from, dest); written++;
}

for (const s of speakers) {
  const slug = path.basename(s.image).replace(/\.[a-z]+$/i, ''), raw = path.join(CACHE, path.basename(s.image));
  await download(SITE + s.image, raw);
  const j = `slides/journee/assets/faces/${slug}.jpg`;
  jpeg(raw, j, 360, 3, true);
  const j360 = path.join(OUT, j);
  copy(j360, `slides/ouverture/assets/faces/${slug}.jpg`);
  jpeg(j360, `artifact/faces/${slug}.jpg`, 192, 4, false);
  if (!keynote.includes(slug)) jpeg(j360, `cinematic/assets/faces/${slug}.jpg`, 96, 5, false);
  if (usine.has(slug)) jpeg(j360, `slides/usine/assets/faces/${slug}.jpg`, 96, 6, false);
}
const cedric = path.join(CACHE, 'cedric-l-homme.jpeg');
await download(SITE + 'organizers/cedric-l-homme.jpeg', cedric);
jpeg(cedric, 'slides/bio/assets/cedric-l-homme.jpg', 360, 3, true);
console.log(`faces: ${speakers.length} speakers + 1 organizer, ${written} file(s) written, ${kept} kept (use --force to overwrite), under ${OUT}`);
