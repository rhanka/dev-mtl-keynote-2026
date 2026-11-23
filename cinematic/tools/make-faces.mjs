// Small copies of the speakers' public photos for the talks shown in the guided camera's panel:
// slides/journee/assets/faces/<slug>.jpg (360 px, read-only) -> assets/faces/<slug>.jpg (96 px, JPEG).
// Run once, and again when the day's speakers change; the build itself stays Node only (it inlines these files).
// The keynote speaker is left out: his own stage does not show him as a session of the day.
// node cinematic/tools/make-faces.mjs        (needs the ffmpeg binary; SIZE=96 Q=5)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), root = path.join(here, '../..'), from = path.join(root, 'slides/journee/assets/faces'), to = path.join(here, '../assets/faces');
const size = +(process.env.SIZE || 96), q = String(+(process.env.Q || 5)), keynote = JSON.parse(fs.readFileSync(path.join(root, 'slides/journee/data/keynote.json'), 'utf8')).speakers;
fs.mkdirSync(to, { recursive: true }); let n = 0, bytes = 0;
for (const f of fs.readdirSync(from).filter((x) => x.endsWith('.jpg')).sort()) {
  if (keynote.includes(f.replace(/\.jpg$/, ''))) continue;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(from, f), '-vf', 'scale=' + size + ':' + size + ':flags=lanczos', '-q:v', q, '-map_metadata', '-1', '-bitexact', path.join(to, f)]);
  n++; bytes += fs.statSync(path.join(to, f)).size;
}
console.log('assets/faces', n, 'pictures,', size + ' px,', (bytes / 1024).toFixed(1) + ' KB');
