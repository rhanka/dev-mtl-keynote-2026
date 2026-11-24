// Loudness levelling and chapter-boundary control for the keynote narration (Node + ffmpeg/ffprobe only).
// Each synthetic take starts loud and often trails off on its last sentence; plain integrated normalisation (-18 LUFS)
// leaves 6-18 dB jumps at chapter transitions and pushes loud openings into the limiter.
//   node presenter/voice/level.mjs measure [--lang fr,en] [--dir <takes dir, {lang}>] [--published] [--top 15] [--json file]
//   node presenter/voice/level.mjs apply   [--lang fr,en] [--only id,id]
// level(src, dst): applies a slow EBU R128 gain curve (100 ms steps, smoothed, pauses excluded so silence is never lifted
// and sample count stays identical to the source). Mid-chapter sentences keep natural expression (~55% gentle levelling on
// moderate swings, stronger only on steep TTS drop-offs), while the first and last 3.5 s converge towards -18 LUFS; settle()
// then guarantees <= ~3 dB across chapter boundaries.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';

const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..');
export const TARGET = -18, EDGE = 3, LIMIT = 2.8, PEAK_LIM = 0.82; // 0.82 (-1.72 dBFS) keeps AAC 44.1 kHz true peaks below 0 dBTP
const db = (e) => 10 * Math.log10(Math.max(e, 1e-12)), en = (l) => 10 ** (l / 10);
const meanDb = (a) => (a.length ? db(a.reduce((s, v) => s + en(v), 0) / a.length) : -120);

// EBU R128 meter (ffmpeg ebur128=peak=true): 100 ms momentary (M, 400 ms) and short-term (S, 3 s) blocks + integrated summary.
export function meter(file) {
  const e = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 }).stderr;
  const dm = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(e), dur = dm ? +dm[1] * 3600 + +dm[2] * 60 + +dm[3] : 0;
  const i = e.lastIndexOf('Summary:'), sum = i >= 0 ? e.slice(i) : '', g = (re) => +((re.exec(sum) || [])[1]);
  const t = [], m = [], s = [];
  for (const x of (i >= 0 ? e.slice(0, i) : e).matchAll(/ t:\s*([\d.]+)\s+TARGET:.*? M:\s*(-?[\d.]+|nan|-inf)\s+S:\s*(-?[\d.]+|nan|-inf)/g)) {
    t.push(+x[1]);
    m.push(Number.isFinite(+x[2]) ? +x[2] : -120.7);
    s.push(Number.isFinite(+x[3]) ? +x[3] : -120.7);
  }
  const lufs = g(/I:\s+(-?[\d.]+) LUFS/), lra = g(/LRA:\s+(-?[\d.]+) LU/), peakDb = g(/Peak:\s+(-?[\d.]+) dBFS/);
  // Short-term loudness (EBU R128 3 s window) of the first 3 s and last 3 s; for takes < 3 s, ungated K-weighted energy mean.
  const i3 = t.findIndex((v, k) => v >= 2.95 && s[k] > -119);
  const stStart = i3 >= 0 ? s[i3] : meanDb(m);
  const stEnd = s.length && s[s.length - 1] > -119 ? s[s.length - 1] : meanDb(m);
  return { dur: dur || (t.length ? t[t.length - 1] : 0), t, m, s, lufs, lra, peakDb, stStart, stEnd };
}

export function gated(m, rel = 10) {
  let a = m.filter((v) => v > -70); if (!a.length) return -120;
  const r = meanDb(a) - rel; a = a.filter((v) => v > r); return meanDb(a);
}

export function edges(mt, sec = EDGE) {
  const floor = Math.max(-62, mt.lufs - 30);
  const act = mt.m.map((v, k) => (v > floor ? k : -1)).filter((k) => k >= 0);
  if (!act.length) return { start: mt.stStart, end: mt.stEnd, gStart: -120, gEnd: -120, t0: 0, t1: mt.dur };
  const t0 = mt.t[act[0]], t1 = mt.t[act[act.length - 1]];
  const gStart = gated(mt.m.filter((_, k) => mt.t[k] >= t0 && mt.t[k] <= t0 + sec));
  const gEnd = gated(mt.m.filter((_, k) => mt.t[k] <= t1 && mt.t[k] >= t1 - sec));
  return { start: mt.stStart, end: mt.stEnd, gStart, gEnd, t0, t1 };
}

export function measureTake(file) {
  const mt = meter(file), e = edges(mt);
  return {
    sec: +mt.dur.toFixed(2),
    lufs: +mt.lufs.toFixed(2),
    lra: +mt.lra.toFixed(2),
    peakDb: +mt.peakDb.toFixed(2),
    start: +mt.stStart.toFixed(2),
    end: +mt.stEnd.toFixed(2),
    gStart: +e.gStart.toFixed(2),
    gEnd: +e.gEnd.toFixed(2),
  };
}

// Slow relative gain curve in dB (100 ms grid): preserves intra-chapter expression while catching steep TTS drop-offs and levelling edges.
function curve(mt, { midRatio = 0.55, steepRatio = 0.82, edgeRatio = 0.96, edgeSec = 3.8, up = 20, down = 10, smooth = 0.7 } = {}) {
  const n = mt.m.length, floor = Math.max(-62, mt.lufs - 30), g = new Float64Array(n), e = edges(mt);
  for (let k = 0; k < n; k++) {
    const t = mt.t[k], d = Math.min(Math.max(0, t - e.t0), Math.max(0, e.t1 - t));
    let w = d < edgeSec ? 1.5 + 0.5 * (d / edgeSec) : 3.4, a = [];
    for (; w <= 12 && a.length < 6; w *= 1.5) a = mt.m.filter((v, j) => Math.abs(mt.t[j] - t) <= w / 2 && v > floor);
    if (!a.length) { g[k] = NaN; continue; }
    const diff = mt.lufs - gated(a, 12); // relative to the take's own integrated loudness
    const mr = Math.abs(diff) <= 3.5 ? midRatio : midRatio + (steepRatio - midRatio) * Math.min(1, (Math.abs(diff) - 3.5) / 6);
    const r = d >= edgeSec ? mr : edgeRatio + (mr - edgeRatio) * (d / edgeSec);
    g[k] = Math.max(-down, Math.min(up, r * diff));
  }
  for (let k = 0, last = NaN; k < n; k++) { if (Number.isNaN(g[k])) g[k] = last; else last = g[k]; }
  for (let k = n - 1, last = 0; k >= 0; k--) { if (Number.isNaN(g[k])) g[k] = last; else last = g[k]; }
  const h = Math.max(1, Math.round(smooth / 0.1 / 2)), o = new Float64Array(n), base = TARGET - mt.lufs;
  for (let k = 0; k < n; k++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, k - h); j <= Math.min(n - 1, k + h); j++) { s += g[j]; c++; }
    o[k] = s / c + base;
  }
  return o;
}

function readPcm(file, sr) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}

function writeAudio(file, x, sr, gainAt, { aac = false, mode = 0o600 } = {}) {
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) y[i] = x[i] * gainAt(i);
  const args = aac
    ? ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(sr), '-ac', '1', '-i', '-', '-af', `alimiter=limit=${PEAK_LIM}:level=false,atrim=end=${(x.length / sr).toFixed(6)}`, '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-map_metadata', '-1', file]
    : ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(sr), '-ac', '1', '-i', '-', '-af', `alimiter=limit=${PEAK_LIM}:level=false`, '-ar', String(sr), '-ac', '1', '-c:a', 'pcm_s16le', file];
  const r = spawnSync('ffmpeg', args, { input: Buffer.from(y.buffer), maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error('ffmpeg cannot write ' + file + ': ' + String(r.stderr).slice(0, 200));
  if (mode != null) fs.chmodSync(file, mode);
}

function applyEdgeTrim(c, mt, e, startDb, endDb) {
  const n = c.length, span = EDGE + 0.8;
  for (let k = 0; k < n; k++) {
    const t = mt.t[k] - 0.2;
    const ws = startDb ? Math.max(0, 1 - Math.max(0, t - e.t0) / span) : 0;
    const we = endDb ? Math.max(0, 1 - Math.max(0, e.t1 - 0.3 - t) / span) : 0;
    c[k] += startDb * (ws * ws * (3 - 2 * ws)) + endDb * (we * we * (3 - 2 * we));
  }
}

// Levels `src` into `dst` (WAV 24 kHz mono, or AAC 44.1 kHz 96 kb/s when aac=true), keeping exact sample count / duration.
export function level(src, dst, { sr = 24000, trim = null, aac = false, mode = aac ? null : 0o600, opts = {} } = {}) {
  const useSr = aac ? 44100 : sr, x = readPcm(src, useSr), mt = meter(src), n = mt.m.length;
  if (!n) { writeAudio(dst, x, useSr, () => 1, { aac, mode }); return; }
  const c = curve(mt, opts), e = edges(mt), tmp = dst + '.tmp.' + (aac ? 'm4a' : 'wav');
  const at = (curveDb) => (i) => {
    const p = (i / useSr - mt.t[0] + 0.2) / 0.1, k = Math.max(0, Math.min(n - 1, Math.floor(p))), f = Math.max(0, Math.min(1, p - k));
    const d = curveDb[k] + (curveDb[Math.min(n - 1, k + 1)] - curveDb[k]) * f;
    return 10 ** (d / 20);
  };
  if (trim) applyEdgeTrim(c, mt, e, trim.start || 0, trim.end || 0);
  writeAudio(tmp, x, useSr, at(c), { aac, mode });
  const mt1 = meter(tmp), e1 = edges(mt1), off = TARGET - mt1.lufs;
  for (let k = 0; k < n; k++) c[k] += off;
  // Gentle per-take edge pull on takes >= 5.5 s so isolated installs also keep 3 s edges near TARGET without over-boosting pauses.
  if (mt.dur >= 5.5) {
    const sAfter = mt1.stStart + off, gsAfter = e1.gStart + off;
    const eAfter = mt1.stEnd + off, geAfter = e1.gEnd + off;
    let autoS = 0, autoE = 0;
    if (sAfter > TARGET + 0.9 || gsAfter > TARGET + 1.2) autoS = Math.max(-3, (TARGET + 0.3) - Math.max(sAfter, gsAfter - 0.3));
    else if (sAfter < TARGET - 1.1 && gsAfter < TARGET - 0.5) autoS = Math.min(2.8, TARGET - 0.4 - sAfter, (TARGET + 1.0) - gsAfter);
    if (eAfter > TARGET + 0.9 || geAfter > TARGET + 1.2) autoE = Math.max(-3, (TARGET + 0.3) - Math.max(eAfter, geAfter - 0.3));
    else if (eAfter < TARGET - 1.1 && geAfter < TARGET - 0.5) autoE = Math.min(3.2, TARGET - 0.4 - eAfter, (TARGET + 1.0) - geAfter);
    if (Math.abs(autoS) > 0.15 || Math.abs(autoE) > 0.15) applyEdgeTrim(c, mt, e, autoS, autoE);
  }
  writeAudio(dst, x, useSr, at(c), { aac, mode });
  fs.rmSync(tmp, { force: true });
}

const scriptChapters = () => JSON.parse(fs.readFileSync(path.join(P, 'script.json'), 'utf8')).chapters;
export const order = () => scriptChapters().map((c) => c.id);
export function setDir(lang) {
  let set = null; try { set = JSON.parse(fs.readFileSync(path.join(here, 'selected.json'), 'utf8'))[lang]; } catch { set = null; }
  return path.join(P, 'private/voice', set ? lang + '-' + set : lang);
}
const takeFile = (dir, id, lang, published) => {
  const f = path.join(dir, id.replace('/', '-') + '.' + lang + (published ? '.synthetic.m4a' : '.syn.t0.wav'));
  if (fs.existsSync(f)) return f;
  if (published) { const rec = path.join(dir, id.replace('/', '-') + '.' + lang + '.m4a'); if (fs.existsSync(rec)) return rec; }
  return null;
};

export function survey(lang, dir, published = false) {
  const chs = scriptChapters(), rows = [];
  chs.forEach((c, idx) => { const f = takeFile(dir, c.id, lang, published); if (f) rows.push({ idx, id: c.id, file: f, ...measureTake(f) }); });
  const jumps = rows.slice(1).map((r, i) => ({
    from: rows[i].id,
    to: r.id,
    adjacent: r.idx === rows[i].idx + 1,
    end: rows[i].end,
    start: r.start,
    jump: +(r.start - rows[i].end).toFixed(2),
    gEnd: rows[i].gEnd,
    gStart: r.gStart,
    gJump: +(r.gStart - rows[i].gEnd).toFixed(2),
  }));
  return { lang, dir: path.relative(P, dir), rows, jumps };
}

export function summary(s) {
  const a = s.jumps.map((j) => Math.abs(j.jump)), ga = s.jumps.map((j) => Math.abs(j.gJump));
  const q = (arr, p) => (arr.length ? [...arr].sort((x, y) => x - y)[Math.min(arr.length - 1, Math.floor(p * arr.length))] : 0);
  const avg = (k) => +(s.rows.reduce((t, r) => t + r[k], 0) / Math.max(1, s.rows.length)).toFixed(2);
  return {
    takes: s.rows.length,
    changes: a.length,
    adjacentChanges: s.jumps.filter((j) => j.adjacent).length,
    over3: a.filter((v) => v > 3).length,
    over6: a.filter((v) => v > 6).length,
    max: +(a.length ? Math.max(...a) : 0).toFixed(2),
    median: +q(a, 0.5).toFixed(2),
    p90: +q(a, 0.9).toFixed(2),
    gatedOver3: ga.filter((v) => v > 3).length,
    gatedOver6: ga.filter((v) => v > 6).length,
    gatedMax: +(ga.length ? Math.max(...ga) : 0).toFixed(2),
    lufs: avg('lufs'),
    lra: avg('lra'),
    start: avg('start'),
    end: avg('end'),
    peakMax: +(s.rows.length ? Math.max(...s.rows.map((r) => r.peakDb)) : -120).toFixed(2),
  };
}

// Closes any remaining chapter-boundary jump above `limit` dB (both on EBU R128 3 s S and 3 s gated speech) by splitting the excess across both edges.
export function settle(lang, dir, redo, { published = false, limit = LIMIT, log = () => {} } = {}) {
  for (let pass = 0; pass < 4; pass++) {
    const s = survey(lang, dir, published);
    const bad = s.jumps.filter((j) => Math.abs(j.jump) > limit || Math.abs(j.gJump) > limit);
    if (!bad.length) return s;
    const trim = {};
    for (const j of bad) {
      const worst = Math.abs(j.jump) >= Math.abs(j.gJump) ? j.jump : j.gJump;
      const x = Math.min(2.5, (Math.abs(worst) - (limit - 0.5)) / 2) * Math.sign(worst);
      const tf = (trim[j.from] = trim[j.from] || { start: 0, end: 0 });
      const tt = (trim[j.to] = trim[j.to] || { start: 0, end: 0 });
      tf.end = Math.abs(x) > Math.abs(tf.end) ? x : tf.end;
      tt.start = Math.abs(x) > Math.abs(tt.start) ? -x : tt.start;
    }
    log(`pass ${pass + 1}: ${bad.length} boundary jump(s) > ${limit} dB, trimming ${Object.keys(trim).length} take(s)`);
    redo(trim);
  }
  return survey(lang, dir, published);
}

// Finds the raw candidate WAV of chapter `id` in `<dir>/report.json` (falling back to `<dir>/cand/`).
export function pickedCandidate(dir, id, lang) {
  try {
    const r = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')).chapters[id];
    const c = r && r.cands && r.cands.find((x) => x.k === r.pick);
    if (c && fs.existsSync(c.wav)) return c.wav;
    const local = r && r.pick != null ? path.join(dir, 'cand', id.replace('/', '-') + '.' + lang + '.c' + r.pick + '.wav') : null;
    return local && fs.existsSync(local) ? local : null;
  } catch { return null; }
}

// Re-levels takes in `dir` from their raw candidates in `cand/` and settles all boundaries.
export function applySet(lang, dir = setDir(lang), { only = null, settleOnly = false, log = console.log } = {}) {
  const acc = {}, src = (id) => pickedCandidate(dir, id, lang);
  const ids = order().filter((id) => (!only || only.includes(id)) && takeFile(dir, id, lang, false) && src(id));
  if (!settleOnly) for (const id of ids) level(src(id), takeFile(dir, id, lang, false));
  return settle(lang, dir, (trim) => {
    for (const id of Object.keys(trim)) {
      const s = src(id), dst = takeFile(dir, id, lang, false);
      if (!s || !dst) continue;
      acc[id] = { start: Math.max(-4, Math.min(4, (acc[id]?.start || 0) + (trim[id].start || 0))), end: Math.max(-4, Math.min(4, (acc[id]?.end || 0) + (trim[id].end || 0))) };
      level(s, dst, { trim: acc[id] });
    }
  }, { log: (m) => log(lang, m) });
}

// Publication safeguard for `presenter/published/audio`: levels any un-normalised take (e.g. a raw recording not installed via
// clone-v2) and closes any AAC boundary jump over 3.0 dB without changing durations.
export function ensurePublishedLevel(audioDir = path.join(P, 'published/audio'), log = console.log) {
  const out = {};
  for (const lang of ['fr', 'en']) {
    let s = survey(lang, audioDir, true);
    const rawOutliers = s.rows.filter((r) => Math.abs(r.lufs - TARGET) > 1.5 || r.peakDb > -0.1 || Math.abs(r.start - r.end) > 5);
    const originals = new Map();
    const prepOrig = (f) => { if (!originals.has(f)) { const cp = f + '.orig'; fs.copyFileSync(f, cp); originals.set(f, cp); } return originals.get(f); };
    for (const r of rawOutliers) level(prepOrig(r.file), r.file, { aac: true });
    const acc = {};
    s = settle(lang, audioDir, (trim) => {
      for (const id of Object.keys(trim)) {
        const f = takeFile(audioDir, id, lang, true); if (!f) continue;
        acc[id] = { start: Math.max(-4, Math.min(4, (acc[id]?.start || 0) + (trim[id].start || 0))), end: Math.max(-4, Math.min(4, (acc[id]?.end || 0) + (trim[id].end || 0))) };
        level(prepOrig(f), f, { trim: acc[id], aac: true });
      }
    }, { published: true, limit: 2.95, log: (m) => log('published ' + lang + ':', m) });
    for (const cp of originals.values()) fs.rmSync(cp, { force: true });
    out[lang] = summary(s);
    log(`published ${lang}: ${out[lang].takes} takes · mean ${out[lang].lufs} LUFS · LRA ${out[lang].lra} LU · peak max ${out[lang].peakMax} dBTP · max jump ${out[lang].max} dB (>3 dB: ${out[lang].over3}, >6 dB: ${out[lang].over6})`);
  }
  return out;
}

const A = process.argv.slice(2), arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : true); };
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const cmd = A[0] || 'measure', langs = String(arg('lang', 'fr,en')).split(','), out = {};
  for (const lang of langs) {
    const published = !!arg('published'), dir = published ? path.join(P, 'published/audio') : arg('dir') ? path.resolve(String(arg('dir')).replace('{lang}', lang)) : setDir(lang);
    if (cmd === 'apply') {
      const only = arg('only') ? String(arg('only')).split(',') : null;
      applySet(lang, dir, { only });
    }
    const s = survey(lang, dir, published); out[lang] = { ...s, summary: summary(s) };
    console.log(`\n${lang}  ${s.dir}\n${'take'.padEnd(24)}   sec   LUFS   LRA  peak  start3   end3  gStart   gEnd`);
    for (const r of s.rows) console.log(r.id.padEnd(24) + [r.sec.toFixed(1).padStart(6), r.lufs.toFixed(1).padStart(6), r.lra.toFixed(1).padStart(5), r.peakDb.toFixed(1).padStart(5), r.start.toFixed(1).padStart(7), r.end.toFixed(1).padStart(6), r.gStart.toFixed(1).padStart(7), r.gEnd.toFixed(1).padStart(6)].join(' '));
    console.log('\nchapter boundaries, largest first (EBU R128 short-term 3s: start(N+1) - end(N), dB)');
    for (const j of [...s.jumps].sort((a, b) => Math.abs(b.jump) - Math.abs(a.jump)).slice(0, +arg('top', 12))) {
      console.log((j.from + ' -> ' + j.to).padEnd(44) + (j.adjacent ? '   ' : '[*]') + j.end.toFixed(1).padStart(6) + ' ->' + j.start.toFixed(1).padStart(6) + (j.jump >= 0 ? '  +' : '  ') + j.jump.toFixed(1) + `  (gated: ${j.gJump >= 0 ? '+' : ''}${j.gJump.toFixed(1)})`);
    }
    console.log(JSON.stringify(out[lang].summary));
  }
  if (arg('json')) fs.writeFileSync(path.resolve(String(arg('json'))), JSON.stringify(out, null, 2));
}
