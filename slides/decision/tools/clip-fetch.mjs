// Rebuilds the film clip of the first chapter (slides/decision/media/five-options.*), which is NOT in the public
// repository (third-party copyrighted media: assets/manifest.json group "clip-five-options"). The process is versioned
// here; the files and the source addresses are not: the addresses are read from a private config.
//
//   node slides/decision/tools/clip-fetch.mjs [--download] [--force] [--dry-run]
//
//   config   presenter/private/clip-sources.json (git-ignored; template: slides/decision/media/clip-sources.example.json)
//   1. --download  fetch the two raw sources (owner machine only, ONE-OFF): yt-dlp in a throwaway container
//                  (`docker run --rm jauderho/yt-dlp`). yt-dlp is a Python tool: never in this repository, never in a
//                  CI or k8s job (owner rule); without --download the raw sources must already be in place.
//                  -> presenter/private/source-video/<video.id>.mp4, presenter/private/source-audio/<frAudio.file>
//   2. cut         ffmpeg: the EN passage, letterbox cropped, faded -> presenter/private/source-audio/five-options.en.orig.mp4
//   3. poster      ffmpeg: one frame at poster.at -> slides/decision/media/five-options.jpg (+ dist/media)
//   4. audio       node slides/decision/tools/vf-audio.mjs --install: FR dub and EN original, aligned, voice-isolated,
//                  levelled -> media/ and dist/media/ five-options.mp4 + five-options.fr.m4a
//   5. subtitles   five-options.{en,fr}.vtt are hand-checked transcripts: not regenerated, the bucket holds them.
// The CI never runs this file: it pulls the exact bytes (tools/assets-pull.mjs). Afterwards: tools/assets-push.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..');
const has = (f) => process.argv.includes(f), DRY = has('--dry-run'), FORCE = has('--force');
const cfgPath = path.join(root, 'presenter/private/clip-sources.json');
if (!fs.existsSync(cfgPath)) { console.error(`missing private config ${path.relative(root, cfgPath)} (template: slides/decision/media/clip-sources.example.json)`); process.exit(2); }
const C = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
const rel = (p) => path.join(root, p);
const srcVideo = rel(`presenter/private/source-video/${C.video.id}.mp4`);
const srcFr = rel(`presenter/private/source-audio/${C.frAudio.file}`);
const enOrig = rel('presenter/private/source-audio/five-options.en.orig.mp4');

function run(cmd, args, opt = {}) {
  console.log('$ ' + [cmd, ...args].map((a) => (/[\s"]/.test(a) ? JSON.stringify(a) : a)).join(' '));
  if (DRY) return;
  const r = spawnSync(cmd, args, { stdio: 'inherit', ...opt });
  if (r.status !== 0) { console.error(`${cmd} failed (${r.status})`); process.exit(1); }
}
const need = (file) => FORCE || !fs.existsSync(file);

if (has('--download')) {
  for (const [dir, url, fmt, out] of [
    [path.dirname(srcVideo), C.video.url, C.video.format, path.basename(srcVideo)],
    [path.dirname(srcFr), C.frAudio.url, C.frAudio.format, path.basename(srcFr)],
  ]) {
    if (!need(path.join(dir, out))) { console.log(`present: ${path.relative(root, path.join(dir, out))}`); continue; }
    if (!DRY) fs.mkdirSync(dir, { recursive: true });
    run('docker', ['run', '--rm', '-v', `${dir}:/out`, 'jauderho/yt-dlp', '-f', fmt, '--merge-output-format', 'mp4', '-o', `/out/${out}`, url]);
  }
}
for (const f of [srcVideo, srcFr]) if (!DRY && !fs.existsSync(f)) { console.error(`raw source missing: ${path.relative(root, f)} (run with --download, owner machine)`); process.exit(1); }

const v = C.video;
if (need(enOrig)) run('ffmpeg', ['-y', '-ss', String(v.start), '-t', String(v.duration), '-i', srcVideo,
  '-vf', `crop=${v.crop},fade=t=in:st=0:d=0.25,fade=t=out:st=${(v.duration - 0.25).toFixed(2)}:d=0.25`,
  '-af', `afade=t=in:st=0:d=0.15,afade=t=out:st=${(v.duration - 0.3).toFixed(2)}:d=0.3`,
  '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-g', '30',
  '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-map_metadata', '-1', enOrig]);
else console.log(`present: ${path.relative(root, enOrig)}`);

if (C.poster && typeof C.poster.at === 'number') {
  const poster = rel('slides/decision/media/five-options.jpg');
  if (need(poster)) {
    run('ffmpeg', ['-y', '-ss', String(C.poster.at), '-i', enOrig, '-frames:v', '1', '-q:v', '3', '-map_metadata', '-1', poster]);
    if (!DRY) fs.copyFileSync(poster, rel('slides/decision/dist/media/five-options.jpg'));
  } else console.log('present: slides/decision/media/five-options.jpg');
} else console.log('poster: no poster.at in the config, the bucket copy stays the reference');

run(process.execPath, [rel('slides/decision/tools/vf-audio.mjs'), '--install'], { cwd: root });
console.log('clip rebuilt; subtitles (.vtt) come from the bucket. Next: node tools/assets-push.mjs --group clip-five-options');
