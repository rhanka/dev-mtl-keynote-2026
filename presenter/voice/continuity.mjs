// Sentence-by-sentence voice continuity (Node + ffmpeg/ffprobe only):
// short-term loudness per sentence (gated EBU R128 400 ms blocks, LUFS), median pitch per sentence (semitones),
// and consecutive sentence jumps (dLUFS, dSemitones) to spot multi-request TTS seams or sudden prosody shifts.
//   node presenter/voice/continuity.mjs [--chapter id] [--lang fr|en] [--detail] [--json] <audio>...
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { decode, frameFeats } from './measure.mjs';
import { meter, gated, setDir } from './level.mjs';
import * as AL from '../tools/align.mjs';

const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..');
let cachedChapters = null;
function chapters() {
  if (!cachedChapters) cachedChapters = JSON.parse(fs.readFileSync(path.join(P, 'script.json'), 'utf8')).chapters;
  return cachedChapters;
}

const quantile = (arr, p) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b), pos = p * (s.length - 1), lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
};

const probeDur = (file) => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return +String(r.stdout || '').trim() || 0;
};

// Infers { id, lang } from filenames like `decision-count.fr.syn.t0.wav`, `decision-count.en.c3.wav`, `decision-count.fr.synthetic.m4a`.
export function inferMeta(file, { id = null, lang = null } = {}) {
  const base = path.basename(file);
  const m = /^([a-z0-9-]+)\.(fr|en)\b/i.exec(base);
  const useLang = lang || (m ? m[2].toLowerCase() : null);
  let useId = id;
  if (!useId && m) {
    const slug = m[1].toLowerCase();
    const ch = chapters().find((c) => c.id.replace('/', '-') === slug);
    if (ch) useId = ch.id;
  }
  return { id: useId, lang: useLang };
}

function findTakeTranscript(file, id, lang, dur) {
  if (!id || !lang) return null;
  const direct = AL.findTranscript(file, id, lang);
  if (direct && (!direct.audio || Math.abs(probeDur(direct.audio) - dur) <= 0.12)) return direct;
  // Fallback for published/audio/*.m4a: look up the selected private voice set if durations match.
  try {
    const privDir = setDir(lang), syn = path.join(privDir, id.replace('/', '-') + '.' + lang + '.syn.t0.wav');
    if (fs.existsSync(syn)) {
      const t = AL.findTranscript(syn, id, lang);
      if (t && (!t.audio || Math.abs(probeDur(t.audio) - dur) <= 0.15)) return t;
    }
  } catch { /* ignore */ }
  return null;
}

// Pause-based sentence windows (25 fps RMS envelope, pauses >= 0.24 s), matching presenter/tools/build.mjs when no transcript is available.
function pauseWindows(x, dur, sents = null) {
  const sr = 16000, step = 640, fps = 25, n = Math.floor(x.length / step), rms = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let s = 0;
    for (let i = f * step; i < (f + 1) * step; i++) s += x[i] * x[i];
    rms[f] = Math.sqrt(s / step);
  }
  const sorted = Float32Array.from(rms).sort(), p95 = sorted[Math.floor(n * 0.95)] || 1e-6, fl = sorted[Math.floor(n * 0.05)] || 0;
  const thr = Math.max(p95 * 0.07, fl * 2.5), sil = Array.from(rms, (v) => v < thr);
  const firstIdx = sil.indexOf(false), lastIdx = sil.lastIndexOf(false);
  const first = firstIdx >= 0 ? firstIdx / fps : 0, last = lastIdx >= 0 ? (lastIdx + 1) / fps : dur;
  const pauses = [];
  let a = -1;
  for (let f = 0; f <= n; f++) {
    if (f < n && sil[f]) { if (a < 0) a = f; }
    else if (a >= 0) { if (f - a >= 6) pauses.push([a / fps, f / fps]); a = -1; }
  }
  const inner = pauses.filter((p) => p[0] > first && p[1] < last);
  if (!sents || !sents.length) {
    const cuts = inner.filter((p) => p[1] - p[0] >= 0.3);
    const pts = [first, ...cuts.flatMap((p) => [p[0], p[1]]), last];
    const wins = [];
    for (let i = 0; i < pts.length; i += 2) if (pts[i + 1] - pts[i] >= 0.25) wins.push({ i: wins.length, s: +pts[i].toFixed(2), e: +pts[i + 1].toFixed(2), text: '' });
    return wins;
  }
  const weights = sents.map((s) => Math.max(4, String(s).length)), totalW = weights.reduce((u, v) => u + v, 0);
  let acc = 0;
  const cuts = [], used = new Set();
  for (let i = 0; i < sents.length - 1; i++) {
    acc += weights[i];
    const guess = first + ((last - first) * acc) / totalW;
    let best = -1;
    inner.forEach((p, k) => {
      const c = (p[0] + p[1]) / 2;
      if (!used.has(k) && Math.abs(c - guess) < 2.5 && (best < 0 || Math.abs(c - guess) < Math.abs((inner[best][0] + inner[best][1]) / 2 - guess))) best = k;
    });
    if (best >= 0) { used.add(best); cuts.push(inner[best]); }
    else cuts.push([guess - 0.1, guess + 0.1]);
  }
  cuts.sort((u, v) => u[0] - v[0]);
  return sents.map((text, i) => ({
    i,
    s: +(i ? cuts[i - 1][1] : first).toFixed(2),
    e: +(i < sents.length - 1 ? cuts[i][0] : last).toFixed(2),
    text,
  }));
}

export function sentenceWindows(file, { id = null, lang = null, sents = null, stt = null, x = null, dur = null } = {}) {
  const meta = inferMeta(file, { id, lang });
  const ch = meta.id ? chapters().find((c) => c.id === meta.id) : null;
  const useLang = meta.lang || 'fr';
  const useSents = sents || (ch && Array.isArray(ch[useLang]) ? ch[useLang] : null);
  const pcm = x || decode(file);
  const useDur = dur || pcm.length / 16000;
  const fallback = pauseWindows(pcm, useDur, useSents);

  const tr = stt ? { segments: stt.segments || [] } : findTakeTranscript(file, meta.id, useLang, useDur);
  if (tr && tr.segments && tr.segments.length && useSents && useSents.length) {
    const al = AL.align(useSents, tr.segments, useLang);
    if (al.ok) {
      const wins = fallback.map((p, i) => ({
        i,
        s: al.sents[i].s == null ? p.s : al.sents[i].s,
        e: al.sents[i].e == null ? p.e : al.sents[i].e,
        text: useSents[i],
        exact: al.sents[i].s != null,
      }));
      for (let i = 0; i < wins.length; i++) {
        if (i) {
          wins[i].s = Math.max(wins[i].s, wins[i - 1].s + 0.05);
          wins[i - 1].e = Math.min(wins[i - 1].e, wins[i].s);
        }
        wins[i].e = Math.min(useDur, Math.max(wins[i].e, wins[i].s + 0.05));
        wins[i].s = +wins[i].s.toFixed(2);
        wins[i].e = +wins[i].e.toFixed(2);
      }
      return { source: 'transcript', id: meta.id, lang: useLang, ratio: al.ratio, windows: wins };
    }
  }
  if (tr && tr.segments && tr.segments.length && (!useSents || !useSents.length)) {
    const wins = [];
    let cur = [];
    for (let k = 0; k < tr.segments.length; k++) {
      const w = tr.segments[k], nx = tr.segments[k + 1];
      cur.push(w);
      if (!nx || /[.!?…]$/.test(w.text.trim()) || nx.start - w.end >= 0.45) {
        wins.push({ i: wins.length, s: +cur[0].start.toFixed(2), e: +cur[cur.length - 1].end.toFixed(2), text: cur.map((z) => z.text).join('').trim() });
        cur = [];
      }
    }
    return { source: 'transcript-punct', id: meta.id, lang: useLang, windows: wins };
  }
  return { source: 'pause', id: meta.id, lang: useLang, windows: fallback };
}

function sentenceLufs(mt, s, e) {
  // EBU R128 momentary blocks (400 ms window, 100 ms step):mt.t[k] is block end, centre is mt.t[k] - 0.2.
  let inside = mt.m.filter((v, k) => v > -70 && mt.t[k] - 0.35 >= s && mt.t[k] - 0.05 <= e);
  if (inside.length < 3) inside = mt.m.filter((v, k) => v > -70 && mt.t[k] - 0.2 >= s && mt.t[k] - 0.2 <= e);
  if (!inside.length) {
    const mid = (s + e) / 2;
    let best = -1, bd = 1e9;
    mt.t.forEach((t, k) => { const d = Math.abs(t - 0.2 - mid); if (mt.m[k] > -70 && d < bd) { bd = d; best = k; } });
    if (best >= 0) inside = [mt.m[best]];
  }
  return +gated(inside, 10).toFixed(2);
}

function sentenceF0(ff, s, e) {
  const fStart = Math.max(0, Math.round(s * 100)), fEnd = Math.min(ff.f0.length, Math.round(e * 100));
  const voiced = [];
  for (let f = fStart; f < fEnd; f++) if (ff.f0[f] > 0) voiced.push(ff.f0[f]);
  return voiced.length ? +quantile(voiced, 0.5).toFixed(1) : NaN;
}

// Measures per-sentence LUFS and median pitch (Hz + semitones vs chapter median), consecutive jumps, and continuity score.
// `score` is a discontinuity cost (lower = smoother continuity): p90(|dLUFS|) + 0.5*max(|dLUFS|) + 1.2*(p90(|dSt|) + 0.5*max(|dSt|)).
export function continuity(file, opts = {}) {
  const x = decode(file), ff = frameFeats(x), mt = meter(file);
  const sw = sentenceWindows(file, { ...opts, x, dur: mt.dur || x.length / 16000 });
  const rawSents = sw.windows.map((w) => ({ ...w, dur: +(w.e - w.s).toFixed(2), lufs: sentenceLufs(mt, w.s, w.e), f0Hz: sentenceF0(ff, w.s, w.e) }));
  const validF0 = rawSents.map((s) => s.f0Hz).filter(Number.isFinite);
  const f0Med = validF0.length ? +quantile(validF0, 0.5).toFixed(1) : 100;
  const sentences = rawSents.map((s) => ({
    ...s,
    f0St: Number.isFinite(s.f0Hz) ? +(12 * Math.log2(s.f0Hz / f0Med)).toFixed(2) : 0,
  }));

  const jumps = [];
  for (let i = 1; i < sentences.length; i++) {
    const prev = sentences[i - 1], cur = sentences[i];
    const dLufs = +(cur.lufs - prev.lufs).toFixed(2);
    const dSt = Number.isFinite(cur.f0Hz) && Number.isFinite(prev.f0Hz) ? +(12 * Math.log2(cur.f0Hz / prev.f0Hz)).toFixed(2) : 0;
    jumps.push({
      from: i - 1,
      to: i,
      at: cur.s,
      gap: +(cur.s - prev.e).toFixed(2),
      dLufs,
      dSt,
    });
  }

  const absLufs = jumps.map((j) => Math.abs(j.dLufs)), absSt = jumps.map((j) => Math.abs(j.dSt));
  const lufsVals = sentences.map((s) => s.lufs).filter((v) => v > -70);
  const stVals = sentences.filter((s) => Number.isFinite(s.f0Hz)).map((s) => s.f0St);
  const maxLufs = +(absLufs.length ? Math.max(...absLufs) : 0).toFixed(2);
  const p90Lufs = +quantile(absLufs, 0.9).toFixed(2);
  const medLufs = +quantile(absLufs, 0.5).toFixed(2);
  const rangeLufs = +(lufsVals.length ? Math.max(...lufsVals) - Math.min(...lufsVals) : 0).toFixed(2);
  const maxSt = +(absSt.length ? Math.max(...absSt) : 0).toFixed(2);
  const p90St = +quantile(absSt, 0.9).toFixed(2);
  const medSt = +quantile(absSt, 0.5).toFixed(2);
  const rangeSt = +(stVals.length ? Math.max(...stVals) - Math.min(...stVals) : 0).toFixed(2);
  const over3Db = absLufs.filter((v) => v > 3).length;
  const over25St = absSt.filter((v) => v > 2.5).length;
  // Combined discontinuity score (lower = better continuity): weights 1 LUFS ~= 0.85 semitone on p90 + max jumps.
  const score = +(p90Lufs + 0.5 * maxLufs + 1.2 * (p90St + 0.5 * maxSt)).toFixed(2);

  return {
    file,
    id: sw.id,
    lang: sw.lang,
    source: sw.source,
    sec: +(mt.dur || x.length / 16000).toFixed(2),
    lufs: +mt.lufs.toFixed(2),
    lra: +mt.lra.toFixed(2),
    f0Median: f0Med,
    nSentences: sentences.length,
    maxLufs,
    p90Lufs,
    medLufs,
    rangeLufs,
    maxSt,
    p90St,
    medSt,
    rangeSt,
    over3Db,
    over25St,
    score,
    sentences,
    jumps,
  };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const A = process.argv.slice(2);
  const flag = (k) => A.includes('--' + k);
  const opt = (k) => { const i = A.indexOf('--' + k); return i >= 0 && A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : null; };
  const detail = flag('detail'), asJson = flag('json'), chId = opt('chapter'), lang = opt('lang');
  const skip = new Set();
  ['chapter', 'lang'].forEach((k) => { const i = A.indexOf('--' + k); if (i >= 0) { skip.add(i); if (A[i + 1] && !A[i + 1].startsWith('--')) skip.add(i + 1); } });
  ['detail', 'json'].forEach((k) => { const i = A.indexOf('--' + k); if (i >= 0) skip.add(i); });
  const files = A.filter((_, i) => !skip.has(i));
  if (!files.length) {
    console.error('usage: node presenter/voice/continuity.mjs [--chapter id] [--lang fr|en] [--detail] [--json] <audio>...');
    process.exit(2);
  }
  const results = files.map((f) => continuity(path.resolve(f), { id: chId, lang }));
  if (asJson) {
    console.log(JSON.stringify(results.length === 1 ? results[0] : results, null, 2));
  } else {
    console.log(`${'file'.padEnd(36)} src   sec  LUFS   f0Hz  maxDLU p90DLU rngLU  maxDSt p90DSt rngSt >3dB >2.5st  score`);
    for (const r of results) {
      console.log(
        path.basename(r.file).padEnd(36),
        (r.source === 'transcript' ? 'stt' : 'pau').padEnd(4),
        r.sec.toFixed(1).padStart(5),
        r.lufs.toFixed(1).padStart(5),
        r.f0Median.toFixed(1).padStart(6),
        r.maxLufs.toFixed(2).padStart(6),
        r.p90Lufs.toFixed(2).padStart(6),
        r.rangeLufs.toFixed(2).padStart(5),
        r.maxSt.toFixed(2).padStart(6),
        r.p90St.toFixed(2).padStart(6),
        r.rangeSt.toFixed(2).padStart(5),
        String(r.over3Db).padStart(4),
        String(r.over25St).padStart(6),
        r.score.toFixed(2).padStart(6),
      );
      if (detail) {
        for (let i = 0; i < r.sentences.length; i++) {
          const s = r.sentences[i], j = i > 0 ? r.jumps[i - 1] : null;
          const jmp = j ? `dLUFS ${(j.dLufs >= 0 ? '+' : '') + j.dLufs.toFixed(2).padStart(5)}  dSt ${(j.dSt >= 0 ? '+' : '') + j.dSt.toFixed(2).padStart(5)}  gap ${j.gap.toFixed(2)}s` : '                        (opening)';
          const mark = j && (Math.abs(j.dLufs) > 3 || Math.abs(j.dSt) > 2.5) ? ' <-- RUPTURE' : '';
          console.log(`  s${String(i).padStart(2, '0')} [${s.s.toFixed(2).padStart(6)}-${s.e.toFixed(2).padStart(6)}s] ${s.lufs.toFixed(1).padStart(6)} LUFS  ${s.f0Hz.toFixed(1).padStart(5)} Hz (${(s.f0St >= 0 ? '+' : '') + s.f0St.toFixed(2)} st)  | ${jmp}${mark}  ${s.text.slice(0, 56)}`);
        }
      }
    }
  }
}
