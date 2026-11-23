// Count hesitations in a narration file. The transcription drops "euh", so filled pauses are detected acoustically:
// voiced sound inside a gap between two transcribed words. Also: long silent pauses, stretched words, repeated words, script mismatch.
// node presenter/voice/hesit.mjs <stt-dir> <audio>...   (transcripts <stt-dir>/<basename>.json from stt.mjs)
import fs from 'node:fs'; import path from 'node:path'; import { decode, frameFeats } from './measure.mjs';
const SR = 16000, N = 512, HOP = 160;
export function steadyRuns(ff, { th = 14, min = 22 } = {}) {
  const { f0, cep } = ff, d = (a, b) => { let s = 0; for (let i = 1; i < 13; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); }, runs = []; let st = -1, ref = null;
  for (let f = 0; f <= f0.length; f++) { const voiced = f < f0.length && f0[f] > 0 && cep[f], ok = voiced && (st < 0 || (d(cep[f], ref) < th && Math.abs(12 * Math.log2(f0[f] / f0[st])) < 2.5));
    if (ok) { if (st < 0) { st = f; ref = cep[f]; } } else { if (st >= 0 && f - st >= min) runs.push({ at: st / 100, d: (f - st) / 100 }); st = voiced ? f : -1; if (voiced) ref = cep[f]; } }
  return runs;
}
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function hesitations(audio, stt, { gapMin = 0.2, voicedMin = 0.16, longMid = 0.6, longEnd = 1.1 } = {}) {
  const x = decode(audio), ff = frameFeats(x), rms = ff.rms, thr = ff.thr, v = Uint8Array.from(ff.f0, (f) => (f > 0 ? 1 : 0)), steady = steadyRuns(ff), W = (stt.segments || []).map((s) => ({ t: s.text.trim(), a: s.start, b: s.end })), ev = [];
  const voicedIn = (a, b) => { let n = 0, run = 0, best = 0; for (let f = Math.max(0, Math.round(a * 100)); f < Math.min(v.length, Math.round(b * 100)); f++) { if (v[f]) { run++; n++; best = Math.max(best, run); } else run = 0; } return best / 100; };
  const soundIn = (a, b) => { let n = 0; for (let f = Math.max(0, Math.round(a * 100)); f < Math.min(v.length, Math.round(b * 100)); f++) if (rms[f] >= thr) n++; return n / 100; };
  const durs = W.filter((w) => w.t.length > 2).map((w) => (w.b - w.a) / w.t.replace(/[^\p{L}\p{N}]/gu, '').length).sort((a, b) => a - b), med = durs[durs.length >> 1] || 0.07;
  for (let i = 0; i < W.length; i++) {
    const w = W[i], nx = W[i + 1], letters = w.t.replace(/[^\p{L}\p{N}]/gu, '').length || 1, d = w.b - w.a;
    if (d >= 0.7 && d / letters > 2.5 * med && !/^\d/.test(w.t)) ev.push({ k: 'stretched', at: w.a, w: w.t, d: +d.toFixed(2) });
    if (!nx) break;
    if (norm(w.t) && norm(w.t) === norm(nx.t) && !/^(nous|vous)$/.test(norm(w.t))) ev.push({ k: 'repeat', at: w.a, w: w.t });
    const g = nx.a - w.b; if (g < gapMin) continue;
    const end = /[.!?:;…]$/.test(w.t), comma = /,$/.test(w.t), vv = voicedIn(w.b + 0.04, nx.a - 0.04);
    if (vv >= voicedMin) ev.push({ k: 'filled', at: w.b, after: w.t, before: nx.t, gap: +g.toFixed(2), voiced: vv });
    else if (g >= (end ? longEnd : comma ? 0.8 : longMid)) ev.push({ k: 'longpause', at: w.b, after: w.t, before: nx.t, gap: +g.toFixed(2), sound: soundIn(w.b, nx.a) });
  }
  const c = (k) => ev.filter((e) => e.k === k).length;
  return { filled: c('filled'), longpause: c('longpause'), stretched: c('stretched'), repeat: c('repeat'), total: ev.length, steady: steady.length, steadySec: +steady.reduce((a, r) => a + r.d, 0).toFixed(2), sec: +(v.length / 100).toFixed(1), words: W.length, ev };
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [dir, ...files] = process.argv.slice(2), tot = { filled: 0, longpause: 0, stretched: 0, repeat: 0, total: 0, steady: 0, sec: 0 }, verbose = process.env.V;
  for (const f of files) { const b = path.basename(f).replace(/\.(wav|m4a)$/, ''), h = hesitations(f, JSON.parse(fs.readFileSync(path.join(dir, b + '.json'), 'utf8')));
    for (const k in tot) tot[k] += h[k]; console.log(b.padEnd(34), 'filled', h.filled, 'long', h.longpause, 'stretch', h.stretched, 'rep', h.repeat, 'total', h.total, 'steady', h.steady, h.sec + 's');
    if (verbose) for (const e of h.ev) console.log('   ', JSON.stringify(e)); }
  console.log('TOTAL', JSON.stringify(tot));
}
