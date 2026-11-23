// Voice measures in plain Node (audio decoded by ffmpeg): pitch (autocorrelation), energy variation, mean MFCC (timbre), loudness (ebur128).
// node presenter/voice/measure.mjs <audio>...  -> one JSON line per file
import { execFileSync, spawnSync } from 'node:child_process';
const SR = 16000, N = 512, HOP = 160, NMEL = 26, NCEP = 13;
export function decode(file) { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2); }
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), x = i + k, y = x + len / 2, tr = re[y] * c - im[y] * s, ti = re[y] * s + im[y] * c; re[y] = re[x] - tr; im[y] = im[x] - ti; re[x] += tr; im[x] += ti; } } }
const mel = (f) => 2595 * Math.log10(1 + f / 700), imel = (m) => 700 * (10 ** (m / 2595) - 1);
const edges = Array.from({ length: NMEL + 2 }, (_, i) => Math.floor((N + 1) * imel(mel(80) + (mel(7600) - mel(80)) * i / (NMEL + 1)) / SR));
const win = Float32Array.from({ length: N }, (_, i) => 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (N - 1)));
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const sd = (a) => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
export function features(x) {
  const frames = Math.max(0, Math.floor((x.length - N) / HOP)), rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) { let e = 0; for (let i = 0; i < N; i++) e += x[f * HOP + i] ** 2; rms[f] = Math.sqrt(e / N); }
  const peak = q(rms, 0.95), thr = peak * 0.1, f0 = [], db = [], cep = new Float64Array(NCEP); let nv = 0;
  const lo = Math.floor(SR / 320), hi = Math.floor(SR / 65), re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < frames; f++) {
    if (rms[f] < thr) continue; const o = f * HOP; db.push(20 * Math.log10(rms[f]));
    let r0 = 0; for (let i = 0; i < N; i++) r0 += x[o + i] ** 2; let best = 0, bl = 0;
    for (let l = lo; l <= hi; l++) { let r = 0, e2 = 0; for (let i = 0; i < N - l; i++) { r += x[o + i] * x[o + i + l]; e2 += x[o + i + l] ** 2; } let e1 = r0 - 0; const c = r / Math.sqrt((e1 || 1e-12) * (e2 || 1e-12)); if (c > best * 1.03 || (c > best && !bl)) { best = c; bl = l; } }
    if (best < 0.55) continue; f0.push(SR / bl);
    for (let i = 0; i < N; i++) { re[i] = x[o + i] * win[i]; im[i] = 0; } fft(re, im);
    const lm = []; for (let m = 0; m < NMEL; m++) { let s = 0; for (let k = edges[m]; k <= edges[m + 2]; k++) { const w = k < edges[m + 1] ? (k - edges[m]) / Math.max(1, edges[m + 1] - edges[m]) : (edges[m + 2] - k) / Math.max(1, edges[m + 2] - edges[m + 1]); s += w * (re[k] ** 2 + im[k] ** 2); } lm.push(Math.log(s + 1e-10)); }
    for (let c = 0; c < NCEP; c++) { let s = 0; for (let m = 0; m < NMEL; m++) s += lm[m] * Math.cos(Math.PI * c * (m + 0.5) / NMEL); cep[c] += s; } nv++;
  }
  const med = q(f0, 0.5), st = f0.map((v) => 12 * Math.log2(v / med));
  return { sec: +(x.length / SR).toFixed(2), voicedFrames: nv, f0Median: +med.toFixed(1), f0P10: +q(f0, 0.1).toFixed(1), f0P90: +q(f0, 0.9).toFixed(1), pitchRangeSt: +(q(st, 0.9) - q(st, 0.1)).toFixed(2), pitchSdSt: +sd(st.filter((v) => Math.abs(v) < 12)).toFixed(2), energySdDb: +sd(db).toFixed(2), energyRangeDb: +(q(db, 0.95) - q(db, 0.1)).toFixed(2), mfcc: Array.from(cep, (v) => +(v / (nv || 1)).toFixed(3)).slice(1) };
}
// Frame-level features (10 ms hop): rms, f0 (0 = unvoiced or silent), cepstrum (13 coefficients, only for sounding frames).
export function frameFeats(x) {
  const frames = Math.max(0, Math.floor((x.length - N) / HOP)), rms = new Float32Array(frames), f0 = new Float32Array(frames), cep = new Array(frames).fill(null);
  for (let f = 0; f < frames; f++) { let e = 0; for (let i = 0; i < N; i++) e += x[f * HOP + i] ** 2; rms[f] = Math.sqrt(e / N); }
  const thr = q(rms, 0.95) * 0.08, lo = Math.floor(SR / 320), hi = Math.floor(SR / 65), re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < frames; f++) {
    if (rms[f] < thr) continue; const o = f * HOP; let r0 = 0; for (let i = 0; i < N; i++) r0 += x[o + i] ** 2; let best = 0, bl = 0;
    for (let l = lo; l <= hi; l++) { let r = 0, e2 = 0; for (let i = 0; i < N - l; i += 2) { r += x[o + i] * x[o + i + l]; e2 += x[o + i + l] ** 2; } const c = 2 * r / Math.sqrt((r0 || 1e-12) * (2 * e2 || 1e-12)); if (c > best * 1.03 || (c > best && !bl)) { best = c; bl = l; } }
    if (best >= 0.5) f0[f] = SR / bl;
    for (let i = 0; i < N; i++) { re[i] = x[o + i] * win[i]; im[i] = 0; } fft(re, im);
    const lm = []; for (let m = 0; m < NMEL; m++) { let s = 0; for (let k = edges[m]; k <= edges[m + 2]; k++) { const w = k < edges[m + 1] ? (k - edges[m]) / Math.max(1, edges[m + 1] - edges[m]) : (edges[m + 2] - k) / Math.max(1, edges[m + 2] - edges[m + 1]); s += w * (re[k] ** 2 + im[k] ** 2); } lm.push(Math.log(s + 1e-10)); }
    cep[f] = Array.from({ length: NCEP }, (_, c) => { let s = 0; for (let m = 0; m < NMEL; m++) s += lm[m] * Math.cos(Math.PI * c * (m + 0.5) / NMEL); return s; });
  }
  return { rms, f0, cep, thr };
}
export function loudness(file) { const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr; const s = e.slice(e.lastIndexOf('Summary:')); const g = (re) => +(re.exec(s) || [])[1]; return { lufs: g(/I:\s+(-?[\d.]+) LUFS/), lra: g(/LRA:\s+(-?[\d.]+) LU/), peakDb: g(/Peak:\s+(-?[\d.]+) dBFS/) }; }
export const measure = (file) => ({ file, ...features(decode(file)), ...loudness(file) });
export const dist = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));
if (process.argv[1] === new URL(import.meta.url).pathname) for (const f of process.argv.slice(2)) console.log(JSON.stringify(measure(f)));
