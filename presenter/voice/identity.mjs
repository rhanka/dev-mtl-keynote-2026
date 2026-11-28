// Speaker identity verification in pure Node + ffmpeg (no Python).
// Compares candidate takes to an anchor WAV on:
//   1) median F0 within ±1.5 semitones (with explicit female-voice rejection),
//   2) coherent F0 range (P10..P90 in semitones, upper/lower pitch tails),
//   3) MFCC 1-13 timbre fingerprint (mean + regularized covariance via Bhattacharyya distance),
//      calibrated from the anchor segments and accepted bio EN takes.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const SR = 16000, N = 512, HOP = 160, NMEL = 26, NCEP = 13;
const mel = (f) => 2595 * Math.log10(1 + f / 700), imel = (m) => 700 * (10 ** (m / 2595) - 1);
const EDGES = Array.from({ length: NMEL + 2 }, (_, i) => Math.floor((N + 1) * imel(mel(80) + (mel(7600) - mel(80)) * i / (NMEL + 1)) / SR));
const WIN = Float32Array.from({ length: N }, (_, i) => 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (N - 1)));
const quantile = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };

function decode16k(file) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 });
  return new Float32Array(b.buffer, b.byteOffset, b.length >> 2);
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const c = Math.cos(a * k), s = Math.sin(a * k), x = i + k, y = x + len / 2;
        const tr = re[y] * c - im[y] * s, ti = re[y] * s + im[y] * c;
        re[y] = re[x] - tr; im[y] = im[x] - ti; re[x] += tr; im[x] += ti;
      }
    }
  }
}

/** Extracts F0 stats and MFCC 1-13 mean + covariance from 16 kHz mono PCM. */
export function extractProfileFromPcm(x) {
  const frames = Math.max(0, Math.floor((x.length - N) / HOP)), rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let e = 0;
    for (let i = 0; i < N; i++) e += x[f * HOP + i] ** 2;
    rms[f] = Math.sqrt(e / N);
  }
  const thr = quantile(rms, 0.95) * 0.1;
  const lo = Math.floor(SR / 350), hi = Math.floor(SR / 65);
  const re = new Float64Array(N), im = new Float64Array(N);
  const f0 = [], mfccs = [];
  for (let f = 0; f < frames; f++) {
    if (rms[f] < thr) continue;
    const o = f * HOP;
    let r0 = 0;
    for (let i = 0; i < N; i++) r0 += x[o + i] ** 2;
    let best = 0, bl = 0;
    for (let l = lo; l <= hi; l++) {
      let r = 0, e2 = 0;
      for (let i = 0; i < N - l; i++) { r += x[o + i] * x[o + i + l]; e2 += x[o + i + l] ** 2; }
      const c = r / Math.sqrt((r0 || 1e-12) * (e2 || 1e-12));
      if (c > best * 1.03 || (c > best && !bl)) { best = c; bl = l; }
    }
    if (best < 0.55) continue;
    f0.push(SR / bl);
    for (let i = 0; i < N; i++) { re[i] = x[o + i] * WIN[i]; im[i] = 0; }
    fft(re, im);
    const lm = new Float64Array(NMEL);
    for (let m = 0; m < NMEL; m++) {
      let s = 0;
      for (let k = EDGES[m]; k <= EDGES[m + 2]; k++) {
        const w = k < EDGES[m + 1]
          ? (k - EDGES[m]) / Math.max(1, EDGES[m + 1] - EDGES[m])
          : (EDGES[m + 2] - k) / Math.max(1, EDGES[m + 2] - EDGES[m + 1]);
        s += w * (re[k] ** 2 + im[k] ** 2);
      }
      lm[m] = Math.log(s + 1e-10);
    }
    const vec = new Float64Array(NCEP);
    for (let c = 1; c <= NCEP; c++) {
      let s = 0;
      for (let m = 0; m < NMEL; m++) s += lm[m] * Math.cos(Math.PI * c * (m + 0.5) / NMEL);
      vec[c - 1] = s;
    }
    mfccs.push(vec);
  }
  const n = mfccs.length;
  const mean = new Float64Array(NCEP);
  for (const v of mfccs) for (let i = 0; i < NCEP; i++) mean[i] += v[i] / (n || 1);
  const cov = Array.from({ length: NCEP }, () => new Float64Array(NCEP));
  for (const v of mfccs) {
    for (let i = 0; i < NCEP; i++) {
      for (let j = i; j < NCEP; j++) cov[i][j] += (v[i] - mean[i]) * (v[j] - mean[j]) / Math.max(1, n - 1);
    }
  }
  for (let i = 0; i < NCEP; i++) for (let j = 0; j < i; j++) cov[i][j] = cov[j][i];
  const f0Median = quantile(f0, 0.5), f0P10 = quantile(f0, 0.1), f0P90 = quantile(f0, 0.9);
  const st = f0.map((v) => 12 * Math.log2(v / (f0Median || 1)));
  const pitchRangeSt = quantile(st, 0.9) - quantile(st, 0.1);
  const femaleFrameRatio = f0.filter((v) => v >= 165).length / (f0.length || 1);
  return {
    sec: +(x.length / SR).toFixed(2),
    voicedFrames: n,
    f0Median: +f0Median.toFixed(1),
    f0P10: +f0P10.toFixed(1),
    f0P90: +f0P90.toFixed(1),
    pitchRangeSt: +pitchRangeSt.toFixed(2),
    femaleFrameRatio: +femaleFrameRatio.toFixed(3),
    mean,
    cov,
  };
}

export const extractProfile = (file) => extractProfileFromPcm(decode16k(file));

function cholSolve(A, b) {
  const n = A.length, L = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let s = A[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = i === j ? Math.sqrt(Math.max(1e-9, s)) : s / L[j][j];
    }
  }
  let logdet = 0;
  for (let i = 0; i < n; i++) logdet += 2 * Math.log(L[i][i]);
  if (!b) return { logdet };
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= L[i][k] * y[k]; y[i] = s / L[i][i]; }
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i--) { let s = y[i]; for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k]; x[i] = s / L[i][i]; }
  return { logdet, x };
}

/** Regularized Gaussian Bhattacharyya distance on MFCC 1-13 mean and covariance. */
export function timbreDistance(a, b) {
  const reg = (cov, n) => {
    const lam = Math.min(0.4, 25 / Math.max(1, n));
    return Array.from({ length: NCEP }, (_, i) => Float64Array.from({ length: NCEP }, (__, j) => (i === j ? cov[i][j] + 0.5 : (1 - lam) * cov[i][j])));
  };
  const Ca = reg(a.cov, a.n ?? a.voicedFrames), Cb = reg(b.cov, b.n ?? b.voicedFrames);
  const Cavg = Array.from({ length: NCEP }, (_, i) => Float64Array.from({ length: NCEP }, (__, j) => 0.5 * (Ca[i][j] + Cb[i][j])));
  const diff = Float64Array.from({ length: NCEP }, (_, i) => a.mean[i] - b.mean[i]);
  const { logdet: ldAvg, x: sol } = cholSolve(Cavg, diff);
  const { logdet: ldA } = cholSolve(Ca), { logdet: ldB } = cholSolve(Cb);
  let quad = 0;
  for (let i = 0; i < NCEP; i++) quad += diff[i] * sol[i];
  const dMean = quad / 8, dCov = 0.5 * (ldAvg - 0.5 * (ldA + ldB));
  return { dist: +(dMean + dCov).toFixed(4), dMean: +dMean.toFixed(4), dCov: +dCov.toFixed(4) };
}

/** Calibrates speaker-identity thresholds from the anchor WAV and accepted bio EN takes. */
export function calibrateAnchor(anchorFile, acceptedBioFiles = []) {
  const pcm = decode16k(anchorFile);
  const anchor = extractProfileFromPcm(pcm);
  const winSec = 3.0, stepSec = 3.0;
  const segProfiles = [];
  for (let s = 0; s + winSec <= pcm.length / SR + 0.01; s += stepSec) {
    const slice = pcm.subarray(Math.round(s * SR), Math.min(pcm.length, Math.round((s + winSec) * SR)));
    const p = extractProfileFromPcm(slice);
    if (p.voicedFrames >= 30) segProfiles.push(p);
  }
  const segVsAnchor = segProfiles.map((p) => timbreDistance(p, anchor).dist);
  const segPairwise = [];
  for (let i = 0; i < segProfiles.length; i++) {
    for (let j = i + 1; j < segProfiles.length; j++) segPairwise.push(timbreDistance(segProfiles[i], segProfiles[j]).dist);
  }
  const bioVsAnchor = acceptedBioFiles.filter((f) => fs.existsSync(f)).map((f) => timbreDistance(extractProfile(f), anchor).dist);
  const maxSegVsAnchor = segVsAnchor.length ? Math.max(...segVsAnchor) : 0.85;
  const maxSegPairwise = segPairwise.length ? Math.max(...segPairwise) : 1.8;
  const maxBioVsAnchor = bioVsAnchor.length ? Math.max(...bioVsAnchor) : 0.8;
  const timbreMax = +(Math.max(maxSegVsAnchor, maxBioVsAnchor) * 1.3).toFixed(4);
  return {
    anchorFile,
    anchor: {
      sec: anchor.sec,
      voicedFrames: anchor.voicedFrames,
      f0Median: anchor.f0Median,
      f0P10: anchor.f0P10,
      f0P90: anchor.f0P90,
      pitchRangeSt: anchor.pitchRangeSt,
      mean: anchor.mean,
      cov: anchor.cov,
    },
    thresholds: {
      f0MaxSt: 1.5,
      f0RangeMinSt: 1.2,
      f0RangeMaxSt: +Math.max(anchor.pitchRangeSt * 1.9, 10.0).toFixed(2),
      f0P90MaxHz: +(anchor.f0P90 * 1.25).toFixed(1),
      f0P10MinHz: +(anchor.f0P10 * 0.78).toFixed(1),
      femaleF0MinHz: 155,
      femaleP90MinHz: 175,
      femaleFrameRatioMax: 0.15,
      timbreMax,
    },
    calibration: {
      anchorSegments: segProfiles.length,
      segWindowSec: winSec,
      maxSegVsAnchor: +maxSegVsAnchor.toFixed(4),
      maxSegPairwise: +maxSegPairwise.toFixed(4),
      bioAcceptedCount: bioVsAnchor.length,
      maxBioVsAnchor: +maxBioVsAnchor.toFixed(4),
      timbreMax,
    },
  };
}

/** Verifies a candidate WAV against the calibrated anchor thresholds. */
export function checkIdentity(file, cal) {
  const p = extractProfile(file);
  const a = cal.anchor, t = cal.thresholds;
  if (!p.voicedFrames || !Number.isFinite(p.f0Median)) {
    return { ok: false, reason: 'no_voiced_frames', femaleRejected: false, timbreDist: 99, f0Median: 0, f0DeltaSt: 99, pitchRangeSt: 0, voicedFrames: p.voicedFrames, sec: p.sec };
  }
  const f0DeltaSt = +(12 * Math.log2(p.f0Median / a.f0Median)).toFixed(2);
  const td = timbreDistance(p, a);
  const femaleRejected = p.f0Median >= t.femaleF0MinHz || p.f0P90 >= t.femaleP90MinHz || p.femaleFrameRatio > t.femaleFrameRatioMax;
  const reasons = [];
  if (femaleRejected) reasons.push('female_voice');
  if (p.voicedFrames < 12) reasons.push('too_few_voiced_frames');
  if (Math.abs(f0DeltaSt) > t.f0MaxSt) reasons.push('f0_drift_' + f0DeltaSt + 'st');
  if (p.voicedFrames >= 30) {
    if (p.pitchRangeSt > t.f0RangeMaxSt) reasons.push('f0_range_wide_' + p.pitchRangeSt);
    if (p.sec >= 2.0 && p.pitchRangeSt < t.f0RangeMinSt) reasons.push('f0_range_flat_' + p.pitchRangeSt);
    if (p.f0P90 > t.f0P90MaxHz) reasons.push('f0_p90_high_' + p.f0P90);
    if (p.f0P10 < t.f0P10MinHz) reasons.push('f0_p10_low_' + p.f0P10);
  }
  if (td.dist > t.timbreMax) reasons.push('timbre_' + td.dist);
  return {
    ok: reasons.length === 0,
    reason: reasons.join(',') || 'ok',
    femaleRejected,
    f0Median: p.f0Median,
    f0P10: p.f0P10,
    f0P90: p.f0P90,
    f0DeltaSt,
    pitchRangeSt: p.pitchRangeSt,
    femaleFrameRatio: p.femaleFrameRatio,
    timbreDist: td.dist,
    dMean: td.dMean,
    dCov: td.dCov,
    voicedFrames: p.voicedFrames,
    sec: p.sec,
  };
}
