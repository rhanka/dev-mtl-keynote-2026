// Where can subtitles and the avatar float without covering slide content (overlay layout)?
//   node presenter/tools/zones.mjs [--write]
// Reads the clean per-chapter screenshots of `verify.mjs run http overlay` (shots/run-http-overlay-NN-<chapter>.clean.png),
// measures how much "ink" (pixels that differ from the slide background) lies in each candidate zone, prints a table,
// writes shots/zones.json and, with --write, sets `subs.pos` and `avatar.pos` of each chapter in script.json.
// A zone is free when less than 0.6 % of its pixels are ink. Zones follow presenter.css at size M (14 vw).
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
const P = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), shots = path.join(P, 'shots'), W = 480, H = 270, FREE = 0.006;
const aw = 0.14, ah = 0.14 * 16 / 9 * 292 / 380; // avatar box in fractions of the window
const Z = { bottom: [0.14, 0.82, 0.86, 0.97], top: [0.14, 0.10, 0.86, 0.25], br: [1 - aw, 1 - ah, 1, 1], bl: [0, 1 - ah, aw, 1], tr: [1 - aw, 0.09, 1, 0.09 + ah], tl: [0, 0.09, aw, 0.09 + ah] };
const files = fs.readdirSync(shots).filter((f) => /^run-http-overlay-\d+-.*\.clean\.png$/.test(f)).sort(); if (!files.length) { console.error('no clean screenshots: run `node presenter/tools/verify.mjs run http overlay` first'); process.exit(1); }
const res = {};
for (const f of files) {
  const id = f.replace(/^run-http-overlay-\d+-/, '').replace('.clean.png', '').replace('-', '/');
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', path.join(shots, f), '-vf', 'scale=' + W + ':' + H, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 26 }); const px = r.stdout;
  const hist = new Map(); for (let i = 0; i < px.length; i += 3) { const k = (px[i] >> 3) << 10 | (px[i + 1] >> 3) << 5 | (px[i + 2] >> 3); hist.set(k, (hist.get(k) || 0) + 1); }
  const bgk = [...hist.entries()].sort((a, b) => b[1] - a[1])[0][0], bg = [(bgk >> 10) << 3, ((bgk >> 5) & 31) << 3, (bgk & 31) << 3], z = {};
  for (const [name, [x0, y0, x1, y1]] of Object.entries(Z)) { let ink = 0, n = 0; for (let y = Math.floor(y0 * H); y < Math.ceil(y1 * H); y++) for (let x = Math.floor(x0 * W); x < Math.ceil(x1 * W); x++) { const i = (y * W + x) * 3; n++; if (Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) > 48) ink++; } z[name] = +(ink / n).toFixed(4); }
  const subs = z.bottom <= FREE ? 'bottom' : z.top <= FREE ? 'top' : null, corner = ['br', 'bl', 'tr', 'tl'].filter((c) => z[c] <= FREE && !(subs === 'bottom' && c[0] === 'b' && false))[0] || null;
  res[id] = { ink: z, subs: subs || (z.bottom <= z.top ? 'bottom' : 'top'), subsFree: !!subs, avatar: corner || 'off', avatarFree: !!corner };
}
fs.writeFileSync(path.join(shots, 'zones.json'), JSON.stringify(res, null, 1));
console.log('chapter'.padEnd(24) + 'bottom   top     br     bl     tr     tl   → subtitles, avatar');
for (const [id, r] of Object.entries(res)) console.log(id.padEnd(24) + ['bottom', 'top', 'br', 'bl', 'tr', 'tl'].map((k) => (r.ink[k] * 100).toFixed(1).padStart(5) + '%').join(' ') + '   → ' + r.subs + (r.subsFree ? '' : ' (covers content)') + ', ' + r.avatar);
const n = Object.keys(res).length, sf = Object.values(res).filter((r) => r.subsFree).length, af = Object.values(res).filter((r) => r.avatarFree).length;
console.log('\n' + n + ' chapters · a free subtitle band in ' + sf + ' · a free avatar corner in ' + af);
if (process.argv.includes('--write')) {
  const file = path.join(P, 'script.json'); let txt = fs.readFileSync(file, 'utf8'), done = 0;
  for (const [id, r] of Object.entries(res)) { const re = new RegExp('(\\{ "id": "' + id.replace('/', '\\/') + '",)( "subs": \\{[^}]*\\}, "avatar": \\{[^}]*\\},)?'); if (re.test(txt)) { txt = txt.replace(re, '$1 "subs": { "pos": "' + r.subs + '"' + (r.subsFree ? '' : ', "covers": true') + ' }, "avatar": { "pos": "' + r.avatar + '" },'); done++; } }
  JSON.parse(txt); fs.writeFileSync(file, txt); console.log('script.json: positions written for ' + done + ' chapters');
}
