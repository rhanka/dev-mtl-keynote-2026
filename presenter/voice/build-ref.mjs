// Builds a fluent voice reference from recorded speech: keeps only the runs of words (transcription word timestamps),
// drops every gap that holds a filled pause, a false start or anything else, joins the runs with short fades and short pauses.
// node presenter/voice/build-ref.mjs <out.wav> <audio.wav>:<stt.json> [<audio.wav>:<stt.json> ...]     (level: -18 LUFS, 24 kHz mono)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'; import { decode, loudness } from './measure.mjs';
const [out, ...srcs] = process.argv.slice(2), GAP = +process.env.REF_GAP || 0.3, tmp = out + '.parts'; fs.mkdirSync(tmp, { recursive: true });
const parts = []; let kept = 0, dropped = 0;
for (const src of srcs) {
  const [wav, js] = src.split(':'), W = JSON.parse(fs.readFileSync(js, 'utf8')).segments, x = decode(wav), SR = 16000;
  const rms = (t) => { let e = 0; const o = Math.max(0, Math.round(t * SR)); for (let i = o; i < Math.min(x.length, o + 160); i++) e += x[i] ** 2; return e; };
  const snap = (t) => { let best = t, v = Infinity; for (let d = -0.1; d <= 0.1001; d += 0.01) { const r = rms(t + d) * (1 + Math.abs(d) * 4); if (r < v) { v = r; best = t + d; } } return Math.max(0, best); };   // quietest 10 ms near the timestamp
  let run = [];
  const flush = () => { if (!run.length) return; const a = snap(run[0].start - 0.02), b = snap(run[run.length - 1].end + 0.04), last = run[run.length - 1].text.trim();
    if (b - a >= 0.9 && run.length >= 3) { parts.push({ wav, a, b, pause: /[.?!…]$/.test(last) ? 0.32 : /,$/.test(last) ? 0.16 : 0.07, text: run.map((w) => w.text.trim()).join(' ') }); kept += b - a; } else dropped += b - a; run = []; };
  for (let i = 0; i < W.length; i++) { if (run.length && W[i].start - run[run.length - 1].end >= GAP) flush(); run.push(W[i]); } flush();
}
const files = parts.map((p, i) => { const f = path.join(tmp, i + '.wav'), d = p.b - p.a;
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', p.a.toFixed(3), '-to', p.b.toFixed(3), '-i', p.wav, '-af', `highpass=f=70,afade=t=in:d=0.015,afade=t=out:st=${(d - 0.025).toFixed(3)}:d=0.025,apad=pad_dur=${i < parts.length - 1 ? p.pause : 0.1}`, '-ar', '24000', '-ac', '1', f]); return f; });
const cat = path.join(tmp, 'cat.wav');
execFileSync('ffmpeg', ['-v', 'error', '-y', ...files.flatMap((f) => ['-i', f]), '-filter_complex', `concat=n=${files.length}:v=0:a=1`, cat]);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', cat, '-af', `volume=${(-18 - loudness(cat).lufs).toFixed(2)}dB,alimiter=limit=0.89:level=false`, '-c:a', 'pcm_s16le', out]); fs.chmodSync(out, 0o600); fs.rmSync(tmp, { recursive: true });
for (const p of parts) console.log(p.a.toFixed(2) + '-' + p.b.toFixed(2), path.basename(p.wav), '|', p.text);
console.log(out, 'kept', kept.toFixed(1) + ' s', 'dropped', dropped.toFixed(1) + ' s (gaps not counted)', parts.length, 'runs');
