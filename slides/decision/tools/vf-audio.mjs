#!/usr/bin/env node
// End-to-end audio pipeline for The Simpsons clip (slide 41, decision/blind) — FR dub & EN original.
// Pure Node.js + ffmpeg/ffprobe + onnxruntime-node (pinned 1.31.1), ZERO Python.
//
// Usage:
//   node slides/decision/tools/vf-audio.mjs [--self-test] [--install] [--scratch <dir>]
//                                           [--presence <dB>] [--deesser <0..1>] [--att-limit <dB>]
//                                           [--stretcher rubberband|atempo]
//
// Prerequisites (unversioned under presenter/private/):
//   1) Raw sources in presenter/private/source-audio/:
//      - fr-dub.f140.m4a     (YouTube format 140 stereo AAC 44.1 kHz 130 kb/s, via jauderho/yt-dlp)
//      - five-options.en.orig.mp4 (original untouched EN clip from git bc01887)
//   2) ONNX speech-enhancement model in presenter/private/models/:
//      - dpdfnet2_48khz_hr.onnx   (Apache-2.0, Ceva DPDFNet2 48 kHz High-Resolution, 2026, via k2-fsa/sherpa-onnx)
//        URL:    https://github.com/k2-fsa/sherpa-onnx/releases/download/speech-enhancement-models/dpdfnet2_48khz_hr.onnx
//        SHA256: 0b399f8a58dc4d70d8cd97541f5c39869406145193b957d00a03b66070944928
//   3) Pinned onnxruntime-node@1.31.1 in presenter/private/ort/:
//      npm --prefix presenter/private/ort install --no-audit --no-fund onnxruntime-node@1.31.1

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync, spawnSync } from 'node:child_process';

// ============================ PARAMETERS (SINGLE SOURCE OF TRUTH) ============================
export const CONFIG = {
  repoRoot: path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../..'),
  sources: {
    fr: 'presenter/private/source-audio/fr-dub.f140.m4a',
    en: 'presenter/private/source-audio/five-options.en.orig.mp4',
  },
  targets: {
    frMedia: 'slides/decision/media/five-options.fr.m4a',
    frDist: 'slides/decision/dist/media/five-options.fr.m4a',
    enMedia: 'slides/decision/media/five-options.mp4',
    enDist: 'slides/decision/dist/media/five-options.mp4',
  },
  // scratch directory (overridable with --scratch): VF_SCRATCH, else <os tmpdir>/simpson-iso
  defaultScratch: process.env.VF_SCRATCH || path.join(os.tmpdir(), 'simpson-iso'),
  ort: {
    pinnedVersion: '1.31.1',
    localDir: 'presenter/private/ort/node_modules/onnxruntime-node',
    // 2 intra-op threads keeps latency ~2-3 s/track while avoiding OpenMP oversubscription under load
    intraOpThreads: 2,
  },
  model: {
    name: 'dpdfnet2_48khz_hr.onnx',
    path: 'presenter/private/models/dpdfnet2_48khz_hr.onnx',
    url: 'https://github.com/k2-fsa/sherpa-onnx/releases/download/speech-enhancement-models/dpdfnet2_48khz_hr.onnx',
    license: 'Apache-2.0 (Ceva-IP / DPDFNet, k2-fsa/sherpa-onnx)',
    sha256: '0b399f8a58dc4d70d8cd97541f5c39869406145193b957d00a03b66070944928',
    bytes: 10591731,
    sampleRate: 48000,
    // Pre-calibrate speech loudness before neural enhancement so the model operates at nominal level
    inputCalibLufs: -18.0,
    // 0 = full DPDFNet2 enhancement (sherpa-onnx default); >0 caps max attenuation in dB
    attenuationLimitDb: 0,
  },
  timing: {
    outputSampleRate: 44100,
    channels: 2,
    // PAL 25 fps -> 23.976024 fps alignment (same cut/start as README.md)
    frStartSec: 41.080,
    frRawDurSec: 17.934,
    frTempo: 0.959041,
    // Pre/post context margin so rubberband & DPDFNet recurrent state warm up and settle cleanly
    contextPadSec: 0.500,
    stretcher: 'rubberband', // 'rubberband' (pitch=1, formant=preserved) or 'atempo'
    targetDurSec: 18.700, // exact duration to the millisecond (824,670 samples @ 44.1 kHz)
  },
  post: {
    // Light high-pass to remove sub-rumble without thinning voices
    highpassHz: 80,
    // Gentle presence lift (2-4 kHz) restoring vocal clarity after broadband hiss removal
    presenceHz: 3000,
    presenceQ: 0.9,
    presenceGainDb: 2.0,
    // Gentle de-esser to keep sibilants smooth (no aggressive expander)
    deesserIntensity: 0.12,
    // Clean edge fades
    fadeInSec: 0.10,
    fadeOutSec: 0.12,
  },
  loudness: {
    // Narration is levelled to -18.0 LUFS (presenter/voice/level.mjs).
    // Clip sits ~4.8-5.0 dB above narration so film dialogue matches perceived voice level.
    targetLufs: -13.2,
    // True-peak ceiling <= -1.0 dBTP after AAC encoding (measured via ebur128=peak=true)
    truePeakMaxDb: -1.0,
    limiterLimit: 0.84,
    aacBitrate: '128k',
  },
};

// ============================ ONNX PROTOBUF METADATA READER ============================
function readOnnxMetadata(filePath) {
  const buf = fs.readFileSync(filePath);
  const readVarint = (b, pos) => {
    let v = 0;
    let shift = 0;
    while (pos < b.length) {
      const byte = b[pos++];
      v += (byte & 0x7f) * 2 ** shift;
      if ((byte & 0x80) === 0) return [v, pos];
      shift += 7;
    }
    return [v, pos];
  };
  const parseMsg = (b, start, end) => {
    const out = [];
    let pos = start;
    while (pos < end) {
      const [tag, p1] = readVarint(b, pos);
      pos = p1;
      const field = tag >> 3;
      const wire = tag & 7;
      if (wire === 0) {
        const [val, p2] = readVarint(b, pos);
        pos = p2;
        out.push([field, wire, val]);
      } else if (wire === 2) {
        const [len, p2] = readVarint(b, pos);
        pos = p2 + len;
        out.push([field, wire, b.subarray(p2, p2 + len)]);
      } else if (wire === 1) {
        pos += 8;
      } else if (wire === 5) {
        pos += 4;
      } else {
        break;
      }
    }
    return out;
  };
  const meta = {};
  for (const [f, w, val] of parseMsg(buf, 0, buf.length)) {
    if (f === 14 && w === 2) {
      let k = '';
      let v = '';
      for (const [sf, sw, sval] of parseMsg(val, 0, val.length)) {
        if (sf === 1 && sw === 2) k = sval.toString('utf8');
        if (sf === 2 && sw === 2) v = sval.toString('utf8');
      }
      meta[k] = v;
    }
  }
  return meta;
}

// ============================ MIXED-RADIX 960-POINT FFT (64 * 15) ============================
// Exact Cooley-Tukey decomposition N = 15 * 64 (64 = 2^6, 15 = 3 * 5) for DPDFNet 48 kHz n_fft = 960.
function createFft960() {
  const N = 960;
  const K = 64;
  const M = 15;

  const bitRev = new Uint16Array(K);
  for (let i = 0; i < K; i++) {
    let r = 0;
    for (let b = 0; b < 6; b++) r = (r << 1) | ((i >> b) & 1);
    bitRev[i] = r;
  }

  const r2Cos = new Float64Array(K / 2);
  const r2Sin = new Float64Array(K / 2);
  for (let i = 0; i < K / 2; i++) {
    const a = (-2 * Math.PI * i) / K;
    r2Cos[i] = Math.cos(a);
    r2Sin[i] = Math.sin(a);
  }

  const twCos = new Float64Array(K * M);
  const twSin = new Float64Array(K * M);
  for (let k2 = 0; k2 < K; k2++) {
    for (let n1 = 0; n1 < M; n1++) {
      const a = (-2 * Math.PI * k2 * n1) / N;
      twCos[k2 * M + n1] = Math.cos(a);
      twSin[k2 * M + n1] = Math.sin(a);
    }
  }

  const d15Cos = new Float64Array(M * M);
  const d15Sin = new Float64Array(M * M);
  for (let k1 = 0; k1 < M; k1++) {
    for (let n1 = 0; n1 < M; n1++) {
      const a = (-2 * Math.PI * k1 * n1) / M;
      d15Cos[k1 * M + n1] = Math.cos(a);
      d15Sin[k1 * M + n1] = Math.sin(a);
    }
  }

  const subRe = new Float64Array(K);
  const subIm = new Float64Array(K);
  const midRe = new Float64Array(K * M);
  const midIm = new Float64Array(K * M);

  function fft64(re, im) {
    for (let size = 2; size <= K; size <<= 1) {
      const half = size >> 1;
      const step = K / size;
      for (let i = 0; i < K; i += size) {
        for (let j = 0; j < half; j++) {
          const wr = r2Cos[j * step];
          const wi = r2Sin[j * step];
          const u = i + j;
          const v = u + half;
          const tr = wr * re[v] - wi * im[v];
          const ti = wr * im[v] + wi * re[v];
          re[v] = re[u] - tr;
          im[v] = im[u] - ti;
          re[u] += tr;
          im[u] += ti;
        }
      }
    }
  }

  function forward(inRe, inIm, outRe, outIm, maxBins = N) {
    for (let n1 = 0; n1 < M; n1++) {
      for (let n2 = 0; n2 < K; n2++) {
        const src = M * n2 + n1;
        const dst = bitRev[n2];
        subRe[dst] = inRe[src];
        subIm[dst] = inIm ? inIm[src] : 0;
      }
      fft64(subRe, subIm);
      for (let k2 = 0; k2 < K; k2++) {
        const idx = k2 * M + n1;
        const wr = twCos[idx];
        const wi = twSin[idx];
        const yr = subRe[k2];
        const yi = subIm[k2];
        midRe[idx] = wr * yr - wi * yi;
        midIm[idx] = wr * yi + wi * yr;
      }
    }
    const k1Lim = Math.min(M, Math.ceil(maxBins / K));
    for (let k2 = 0; k2 < K; k2++) {
      const base = k2 * M;
      for (let k1 = 0; k1 < k1Lim; k1++) {
        const dBase = k1 * M;
        let sr = 0;
        let si = 0;
        for (let n1 = 0; n1 < M; n1++) {
          const zr = midRe[base + n1];
          const zi = midIm[base + n1];
          const wr = d15Cos[dBase + n1];
          const wi = d15Sin[dBase + n1];
          sr += wr * zr - wi * zi;
          si += wr * zi + wi * zr;
        }
        const outIdx = k1 * K + k2;
        outRe[outIdx] = sr;
        outIm[outIdx] = si;
      }
    }
  }

  function inverseReal(specRe, specIm, outReal, tmpRe, tmpIm) {
    for (let i = 0; i < N; i++) specIm[i] = -specIm[i];
    forward(specRe, specIm, tmpRe, tmpIm, N);
    const invN = 1 / N;
    for (let i = 0; i < N; i++) outReal[i] = tmpRe[i] * invN;
  }

  return { forward, inverseReal, N };
}

// Exact Vorbis window matching sherpa-onnx MakeVorbisWindow(window_length)
function makeVorbisWindow(N) {
  const w = new Float64Array(N);
  const half = N / 2;
  for (let i = 0; i < N; i++) {
    const s = Math.sin((0.5 * Math.PI * (i + 0.5)) / half);
    w[i] = Math.sin(0.5 * Math.PI * s * s);
  }
  return w;
}

function reflectIdx(i, len) {
  while (i < 0 || i >= len) {
    if (i < 0) i = -i;
    if (i >= len) i = 2 * len - 2 - i;
  }
  return i;
}

// ============================ DPDFNET2 48 KHZ ONNX ENHANCEMENT ============================
async function enhanceChannelDpdfnet(session, ort, fft, meta, mono48k, attenuationLimitDb = 0) {
  const N = Number(meta.n_fft); // 960
  const hop = Number(meta.hop_length); // 480
  const bins = (N >> 1) + 1; // 481
  const win = makeVorbisWindow(N);
  const half = N >> 1;
  const n = mono48k.length;
  const numFrames = Math.floor(n / hop) + 1;

  // Initialize recurrent state from ONNX metadata (erb_norm_init + spec_norm_init)
  const stateSize = Number(meta.state_size);
  const initState = new Float32Array(stateSize);
  const erbInit = meta.erb_norm_init.split(',').map(Number);
  const specInit = meta.spec_norm_init.split(',').map(Number);
  initState.set(erbInit, 0);
  initState.set(specInit, Number(meta.erb_norm_state_size));
  let stateTensor = new ort.Tensor('float32', initState, [stateSize]);

  const frameIn = new Float64Array(N);
  const specRe = new Float64Array(N);
  const specIm = new Float64Array(N);
  const tmpRe = new Float64Array(N);
  const tmpIm = new Float64Array(N);
  const frameOut = new Float64Array(N);
  const xBuf = new Float32Array(bins * 2);

  // Optional attenuation-limit blend (matches sherpa-onnx ApplyAttenuationLimit with kNoisyFrameOffset = 4)
  const useAttLimit = attenuationLimitDb > 0 && Number.isFinite(attenuationLimitDb);
  const alpha = useAttLimit ? 10 ** (-attenuationLimitDb / 20) : 0;
  const enhScale = 1 - alpha;
  const noisyRing = useAttLimit ? Array.from({ length: 5 }, () => new Float32Array(bins * 2)) : null;

  const padLen = n + N;
  const acc = new Float64Array(padLen);
  const norm = new Float64Array(padLen);

  for (let t = 0; t < numFrames; t++) {
    const center = t * hop;
    for (let i = 0; i < N; i++) {
      frameIn[i] = mono48k[reflectIdx(center - half + i, n)] * win[i];
    }
    fft.forward(frameIn, null, specRe, specIm, bins);
    for (let k = 0; k < bins; k++) {
      xBuf[2 * k] = specRe[k];
      xBuf[2 * k + 1] = specIm[k];
    }
    if (useAttLimit) noisyRing[t % 5].set(xBuf);

    const res = await session.run({
      spec: new ort.Tensor('float32', xBuf, [1, 1, bins, 2]),
      state_in: stateTensor,
    });
    stateTensor = res.state_out;
    const out = res.spec_e.data;

    specRe.fill(0);
    specIm.fill(0);
    const delayedNoisy = useAttLimit && t >= 4 ? noisyRing[(t - 4) % 5] : null;
    for (let k = 0; k < bins; k++) {
      let re = out[2 * k];
      let im = out[2 * k + 1];
      if (useAttLimit) {
        const nr = delayedNoisy ? delayedNoisy[2 * k] : 0;
        const ni = delayedNoisy ? delayedNoisy[2 * k + 1] : 0;
        re = alpha * nr + enhScale * re;
        im = alpha * ni + enhScale * im;
      }
      specRe[k] = re;
      specIm[k] = im;
      if (k > 0 && k < half) {
        specRe[N - k] = re;
        specIm[N - k] = -im;
      }
    }
    fft.inverseReal(specRe, specIm, frameOut, tmpRe, tmpIm);
    const start = t * hop;
    for (let i = 0; i < N; i++) {
      acc[start + i] += frameOut[i] * win[i];
      norm[start + i] += win[i] * win[i];
    }
  }

  // Exact causal lookahead compensation: shift waveform left by 2 * window_length (1920 samples = 40 ms)
  const shift = N * 2;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const src = i + shift;
    if (src < n) {
      const d = norm[half + src];
      out[i] = d > 1e-9 ? acc[half + src] / d : 0;
    }
  }
  return out;
}

async function enhanceStereoDpdfnet(session, ort, fft, meta, pcm48k, attenuationLimitDb) {
  // Check stereo correlation: if dual-mono (corr > 0.999), enhance Mid once and duplicate cleanly;
  // otherwise enhance L and R independently to preserve stereo image.
  let sL = 0;
  let sR = 0;
  let dot = 0;
  for (let i = 0; i < pcm48k.length; i++) {
    const l = pcm48k.L[i];
    const r = pcm48k.R[i];
    sL += l * l;
    sR += r * r;
    dot += l * r;
  }
  const corr = dot / (Math.sqrt(sL * sR) + 1e-12);
  if (corr > 0.999) {
    const mid = new Float32Array(pcm48k.length);
    for (let i = 0; i < pcm48k.length; i++) mid[i] = 0.5 * (pcm48k.L[i] + pcm48k.R[i]);
    const enh = await enhanceChannelDpdfnet(session, ort, fft, meta, mid, attenuationLimitDb);
    return { L: enh, R: new Float32Array(enh), length: enh.length, mode: 'dual-mono' };
  }
  const enhL = await enhanceChannelDpdfnet(session, ort, fft, meta, pcm48k.L, attenuationLimitDb);
  const enhR = await enhanceChannelDpdfnet(session, ort, fft, meta, pcm48k.R, attenuationLimitDb);
  return { L: enhL, R: enhR, length: enhL.length, mode: 'stereo' };
}

// ============================ FFMPEG / FFPROBE HELPERS ============================
function runFfmpeg(args, inputBuf = null) {
  const res = spawnSync('ffmpeg', ['-hide_banner', '-v', 'error', ...args], {
    input: inputBuf || undefined,
    maxBuffer: 1 << 30,
  });
  if (res.status !== 0) {
    throw new Error(`ffmpeg failed (${res.status}): ${String(res.stderr || '').slice(0, 400)}`);
  }
  return res.stdout;
}

function readStereoPcm(file, { sr = 44100, ss = null, dur = null, af = null } = {}) {
  const args = [];
  if (ss != null) args.push('-ss', String(ss));
  if (dur != null) args.push('-t', String(dur));
  args.push('-i', file);
  if (af) args.push('-af', af);
  args.push('-ar', String(sr), '-ac', '2', '-f', 'f32le', '-');
  const buf = runFfmpeg(args);
  const interleaved = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  const n = Math.floor(interleaved.length / 2);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    L[i] = interleaved[2 * i];
    R[i] = interleaved[2 * i + 1];
  }
  return { L, R, length: n, sr };
}

function stereoToBuffer(L, R) {
  const n = L.length;
  const interleaved = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    interleaved[2 * i] = L[i];
    interleaved[2 * i + 1] = R[i];
  }
  return Buffer.from(interleaved.buffer);
}

function writeWav(file, pcm) {
  runFfmpeg(
    ['-y', '-f', 'f32le', '-ar', String(pcm.sr), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', file],
    stereoToBuffer(pcm.L, pcm.R),
  );
}

function measureEbuR128(file) {
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 1 << 28 },
  );
  const err = r.stderr || '';
  const idx = err.lastIndexOf('Summary:');
  const sum = idx >= 0 ? err.slice(idx) : err;
  const grab = (re) => {
    const m = re.exec(sum);
    return m ? Number(m[1]) : NaN;
  };
  return {
    lufs: grab(/I:\s+(-?[\d.]+)\s+LUFS/),
    lra: grab(/LRA:\s+(-?[\d.]+)\s+LU/),
    truePeakDb: grab(/Peak:\s+(-?[\d.]+)\s+dBFS/),
  };
}

function probeDuration(file) {
  const out = execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,duration,nb_frames,sample_rate,channels', '-of', 'json', file],
    { encoding: 'utf8' },
  );
  const j = JSON.parse(out);
  const audio = (j.streams || []).find((s) => s.codec_type === 'audio') || {};
  return {
    formatDuration: Number(j.format?.duration || 0),
    audioDuration: Number(audio.duration || 0),
    audioFrames: Number(audio.nb_frames || 0),
    sampleRate: Number(audio.sample_rate || 0),
    channels: Number(audio.channels || 0),
  };
}

function verifyFileSha256(filePath, expectedSha) {
  const h = crypto.createHash('sha256');
  const fd = fs.openSync(filePath, 'r');
  const buf = Buffer.alloc(1 << 20);
  try {
    let n;
    while ((n = fs.readSync(fd, buf, 0, buf.length, null)) > 0) h.update(buf.subarray(0, n));
  } finally {
    fs.closeSync(fd);
  }
  const actual = h.digest('hex');
  if (expectedSha && actual !== expectedSha) {
    throw new Error(`SHA-256 mismatch for ${filePath}: got ${actual}, expected ${expectedSha}`);
  }
  return actual;
}

function loadOrt() {
  const require = createRequire(import.meta.url);
  const localPkgJson = path.join(CONFIG.repoRoot, CONFIG.ort.localDir, 'package.json');
  let ortPath = 'onnxruntime-node';
  let installedVer = null;
  if (fs.existsSync(localPkgJson)) {
    installedVer = JSON.parse(fs.readFileSync(localPkgJson, 'utf8')).version;
    ortPath = path.join(CONFIG.repoRoot, CONFIG.ort.localDir);
  }
  const ort = require(ortPath);
  if (installedVer && installedVer !== CONFIG.ort.pinnedVersion) {
    throw new Error(`onnxruntime-node version mismatch: got ${installedVer}, expected ${CONFIG.ort.pinnedVersion}`);
  }
  return { ort, version: installedVer || 'unknown' };
}

// ============================ ACOUSTIC MEASUREMENTS (PURE NODE) ============================
function toMono(pcm) {
  const m = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) m[i] = 0.5 * (pcm.L[i] + pcm.R[i]);
  return m;
}

// YIN pitch estimator (de Cheveigne & Kawahara 2002) on 70-480 Hz band-passed 11,025 Hz signal
// (Band-passing inside the measurement function keeps YIN accurate even on noisy VHS-like raw baselines.)
function estimateF0FromFile(file, { ss = null, dur = null } = {}) {
  const args = [];
  if (ss != null) args.push('-ss', String(ss));
  if (dur != null) args.push('-t', String(dur));
  args.push('-i', file, '-af', 'highpass=f=70:p=2,lowpass=f=500:p=2', '-ar', '11025', '-ac', '1', '-f', 'f32le', '-');
  const buf = runFfmpeg(args);
  const x = new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4);
  const dsSr = 11025;
  const dsLen = x.length;

  let gSum = 0;
  for (let i = 0; i < dsLen; i++) gSum += x[i] * x[i];
  const gRms = Math.sqrt(gSum / Math.max(1, dsLen));
  const minFrameRms = Math.max(1e-5, gRms * 0.30);

  const W = 512; // ~46.4 ms
  const H = 110; // ~10.0 ms
  const tauMin = Math.floor(dsSr / 380); // 29 (~380 Hz)
  const tauMax = Math.ceil(dsSr / 65); // 170 (~65 Hz)
  const diff = new Float64Array(tauMax + 1);
  const cmnd = new Float64Array(tauMax + 1);

  const frames = [];
  for (let start = 0; start + W + tauMax < dsLen; start += H) {
    let e = 0;
    for (let i = 0; i < W; i++) e += x[start + i] * x[start + i];
    const rms = Math.sqrt(e / W);
    if (rms < minFrameRms) {
      frames.push(NaN);
      continue;
    }
    diff[0] = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      let s = 0;
      for (let i = 0; i < W; i++) {
        const d = x[start + i] - x[start + i + tau];
        s += d * d;
      }
      diff[tau] = s;
    }
    cmnd[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= tauMax; tau++) {
      running += diff[tau];
      cmnd[tau] = running > 1e-12 ? (diff[tau] * tau) / running : 1;
    }
    let bestTau = -1;
    const thresh = 0.22;
    for (let tau = tauMin; tau <= tauMax; tau++) {
      if (cmnd[tau] < thresh) {
        while (tau + 1 <= tauMax && cmnd[tau + 1] < cmnd[tau]) tau++;
        bestTau = tau;
        break;
      }
    }
    if (bestTau < 0) {
      frames.push(NaN);
      continue;
    }
    let refined = bestTau;
    if (bestTau > tauMin && bestTau < tauMax) {
      const a = cmnd[bestTau - 1];
      const b = cmnd[bestTau];
      const c = cmnd[bestTau + 1];
      const denom = a - 2 * b + c;
      if (Math.abs(denom) > 1e-12) refined = bestTau + (0.5 * (a - c)) / denom;
    }
    const f0 = dsSr / refined;
    frames.push(f0 >= 65 && f0 <= 380 ? f0 : NaN);
  }
  const valid = frames.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  const median = valid.length ? valid[valid.length >> 1] : NaN;
  return { frames, validCount: valid.length, medianHz: median };
}

function pairedF0Ratio(seriesA, seriesB, timeMapBFromA = (i) => i) {
  const ratios = [];
  for (let i = 0; i < seriesA.frames.length; i++) {
    const a = seriesA.frames[i];
    const j = Math.round(timeMapBFromA(i));
    if (!Number.isFinite(a) || j < 0 || j >= seriesB.frames.length) continue;
    const b = seriesB.frames[j];
    if (!Number.isFinite(b)) continue;
    const r = a / b;
    if (r > 0.78 && r < 1.28) ratios.push(r);
  }
  ratios.sort((x, y) => x - y);
  const med = ratios.length ? ratios[ratios.length >> 1] : NaN;
  const semitones = Number.isFinite(med) ? 12 * Math.log2(med) : NaN;
  return { pairs: ratios.length, ratio: med, semitones };
}

function analyzeAcoustics(pcm) {
  const sr = pcm.sr;
  const mono = toMono(pcm);
  const N = 2048;
  const hop = 1024;
  const win = Float64Array.from({ length: N }, (_, i) => 0.5 * (1 - Math.cos((2 * Math.PI * i) / N)));
  const nFrames = Math.floor((mono.length - N) / hop) + 1;

  const frameRmsDb = [];
  const frameEnergy = [];
  for (let t = 0; t < nFrames; t++) {
    const off = t * hop;
    let s = 0;
    for (let i = 0; i < N; i++) s += mono[off + i] * mono[off + i];
    const e = s / N;
    frameEnergy.push(e);
    frameRmsDb.push(10 * Math.log10(e + 1e-12));
  }

  const startF = Math.ceil((0.40 * sr) / hop);
  const endF = Math.max(startF + 1, Math.floor(((mono.length / sr - 0.45) * sr) / hop));
  const innerDb = frameRmsDb.slice(startF, endF);
  const sortedDb = [...innerDb].sort((a, b) => a - b);
  const p85 = sortedDb[Math.floor(sortedDb.length * 0.85)] ?? -40;
  const speechThresh = p85 - 14;
  const speechE = [];
  const speechIndices = [];
  for (let i = startF; i < endF; i++) {
    if (frameRmsDb[i] >= speechThresh) {
      speechE.push(frameEnergy[i]);
      speechIndices.push(i);
    }
  }
  const nPause = Math.max(5, Math.floor(innerDb.length * 0.15));
  const pauseDbList = sortedDb.slice(0, nPause);
  const pauseEList = pauseDbList.map((d) => 10 ** (d / 10));
  const speechRmsDb = 10 * Math.log10(speechE.reduce((a, b) => a + b, 0) / Math.max(1, speechE.length) + 1e-12);
  const pauseRmsDb = 10 * Math.log10(pauseEList.reduce((a, b) => a + b, 0) / Math.max(1, pauseEList.length) + 1e-12);
  const pauseMedDb = pauseDbList[pauseDbList.length >> 1] ?? -120;
  const snrDb = speechRmsDb - pauseRmsDb;

  const bitRev = new Uint16Array(N);
  for (let i = 0; i < N; i++) {
    let r = 0;
    for (let b = 0; b < 11; b++) r = (r << 1) | ((i >> b) & 1);
    bitRev[i] = r;
  }
  const cosT = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos((-2 * Math.PI * i) / N));
  const sinT = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / N));
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  const psd = new Float64Array(N / 2 + 1);

  for (const idx of speechIndices) {
    const off = idx * hop;
    for (let i = 0; i < N; i++) {
      const r = bitRev[i];
      re[r] = mono[off + i] * win[i];
      im[r] = 0;
    }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1;
      const step = N / size;
      for (let i = 0; i < N; i += size) {
        for (let j = 0; j < half; j++) {
          const wr = cosT[j * step];
          const wi = sinT[j * step];
          const u = i + j;
          const v = u + half;
          const tr = wr * re[v] - wi * im[v];
          const ti = wr * im[v] + wi * re[v];
          re[v] = re[u] - tr;
          im[v] = im[u] - ti;
          re[u] += tr;
          im[u] += ti;
        }
      }
    }
    for (let k = 0; k <= N / 2; k++) psd[k] += re[k] * re[k] + im[k] * im[k];
  }

  let num = 0;
  let den = 0;
  for (let k = 1; k <= N / 2; k++) {
    const freq = (k * sr) / N;
    const mag = Math.sqrt(psd[k]);
    num += freq * mag;
    den += mag;
  }
  const bandSum = (f0, f1) => {
    const k0 = Math.max(1, Math.round((f0 * N) / sr));
    const k1 = Math.min(N / 2, Math.round((f1 * N) / sr));
    let s = 0;
    for (let k = k0; k <= k1; k++) s += psd[k];
    return 10 * Math.log10(s / Math.max(1, k1 - k0 + 1) + 1e-18);
  };
  const bMid = bandSum(600, 2000);
  return {
    speechRmsDb: +speechRmsDb.toFixed(1),
    pauseRmsDb: +pauseRmsDb.toFixed(1),
    pauseMedDb: +pauseMedDb.toFixed(1),
    snrDb: +snrDb.toFixed(1),
    centroidHz: Math.round(den > 0 ? num / den : 0),
    bandsVsMidDb: {
      low_80_250: +(bandSum(80, 250) - bMid).toFixed(1),
      boxy_250_600: +(bandSum(250, 600) - bMid).toFixed(1),
      pres_2k_4k: +(bandSum(2000, 4000) - bMid).toFixed(1),
      sib_4k_8k: +(bandSum(4000, 8000) - bMid).toFixed(1),
      air_8k_16k: +(bandSum(8000, 16000) - bMid).toFixed(1),
    },
  };
}

function measureEnvelopeLagMs(pcmRef, pcmTest, maxLagMs = 150) {
  const sr = pcmRef.sr;
  const hop = Math.round(sr / 1000); // 1 ms
  const env = (pcm) => {
    const n = Math.floor(pcm.length / hop);
    const e = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = 0;
      const base = i * hop;
      for (let j = 0; j < hop; j++) {
        const m = 0.5 * (pcm.L[base + j] + pcm.R[base + j]);
        s += m * m;
      }
      e[i] = Math.sqrt(s / hop);
    }
    return e;
  };
  const a = env(pcmRef);
  const b = env(pcmTest);
  const len = Math.min(a.length, b.length);
  let bestLag = 0;
  let bestCorr = -Infinity;
  for (let lag = -maxLagMs; lag <= maxLagMs; lag++) {
    let s = 0;
    const i0 = Math.max(0, -lag);
    const i1 = Math.min(len, len - lag);
    for (let i = i0; i < i1; i++) s += a[i] * b[i + lag];
    if (s > bestCorr) {
      bestCorr = s;
      bestLag = lag;
    }
  }
  return bestLag;
}

function renderSpectrogram(inputFile, outPng) {
  runFfmpeg([
    '-y',
    '-i',
    inputFile,
    '-lavfi',
    'showspectrumpic=s=1200x480:mode=combined:color=magma:scale=log:fscale=log:legend=1:gain=1:drange=90',
    '-frames:v',
    '1',
    outPng,
  ]);
}

// ============================ PIPELINE STAGES ============================
// Stage A: Prepare padded 48 kHz stereo PCM (FR: pitch-preserving time-stretch; EN: untouched)
// Returns { padded, leadSamples, targetSamples } so Stage B runs with clean warm-up/tail context.
function preparePadded48k(lang, stretcher, tmpDir) {
  const sr = CONFIG.model.sampleRate; // 48000
  const targetSamples = Math.round(CONFIG.timing.targetDurSec * sr); // 897,600 samples @ 48 kHz
  const padSec = CONFIG.timing.contextPadSec; // 0.500 s

  if (lang === 'en') {
    const src = path.join(CONFIG.repoRoot, CONFIG.sources.en);
    const raw = readStereoPcm(src, { sr });
    const pre = Math.round(padSec * sr);
    const post = Math.round(padSec * sr);
    const total = pre + targetSamples + post;
    const L = new Float32Array(total);
    const R = new Float32Array(total);
    const n = Math.min(targetSamples, raw.length);
    L.set(raw.L.subarray(0, n), pre);
    R.set(raw.R.subarray(0, n), pre);
    return { padded: { L, R, length: total, sr }, leadSamples: pre, targetSamples, lagCompMs: 0 };
  }

  const src = path.join(CONFIG.repoRoot, CONFIG.sources.fr);
  const { frStartSec, frRawDurSec, frTempo } = CONFIG.timing;
  const padStart = Math.max(0, frStartSec - padSec);
  const leadRaw = frStartSec - padStart;
  const totalRaw = leadRaw + frRawDurSec + padSec;

  const stretchAf =
    stretcher === 'atempo'
      ? `atempo=${frTempo}`
      : `rubberband=tempo=${frTempo}:pitch=1:formant=preserved:pitchq=quality:channels=together`;
  const stretched = readStereoPcm(src, { sr, ss: padStart.toFixed(6), dur: totalRaw.toFixed(6), af: stretchAf });

  let leadSamples = Math.round((leadRaw / frTempo) * sr);
  let lagCompMs = 0;
  if (stretcher === 'rubberband') {
    const refAtempo = readStereoPcm(src, { sr, ss: padStart.toFixed(6), dur: totalRaw.toFixed(6), af: `atempo=${frTempo}` });
    lagCompMs = measureEnvelopeLagMs(refAtempo, stretched, 120);
    leadSamples = Math.max(0, leadSamples + Math.round((lagCompMs / 1000) * sr));
  }

  // Ensure enough tail samples for 40 ms DPDFNet lookahead shift
  const minTotal = leadSamples + targetSamples + Math.round(0.200 * sr);
  if (stretched.length < minTotal) {
    const L = new Float32Array(minTotal);
    const R = new Float32Array(minTotal);
    L.set(stretched.L, 0);
    R.set(stretched.R, 0);
    return { padded: { L, R, length: minTotal, sr }, leadSamples, targetSamples, lagCompMs };
  }
  return { padded: stretched, leadSamples, targetSamples, lagCompMs };
}

function slicePcm(pcm, start, len) {
  const L = new Float32Array(len);
  const R = new Float32Array(len);
  const avail = Math.max(0, Math.min(len, pcm.length - start));
  if (avail > 0) {
    L.set(pcm.L.subarray(start, start + avail), 0);
    R.set(pcm.R.subarray(start, start + avail), 0);
  }
  return { L, R, length: len, sr: pcm.sr };
}

function scalePcmInPlace(pcm, gainLinear) {
  for (let i = 0; i < pcm.length; i++) {
    pcm.L[i] *= gainLinear;
    pcm.R[i] *= gainLinear;
  }
}

// Measure active loudness of an aligned slice and calibrate padded buffer to CONFIG.model.inputCalibLufs
function calibrateForModel(prep, tmpDir, tag) {
  const slice = slicePcm(prep.padded, prep.leadSamples, prep.targetSamples);
  const tmpWav = path.join(tmpDir, `${tag}.cal.wav`);
  writeWav(tmpWav, slice);
  const ebu = measureEbuR128(tmpWav);
  fs.rmSync(tmpWav, { force: true });

  // Target input calibration around -18 LUFS while keeping peaks <= -1.5 dBFS (no clipping before model)
  let peak = 0;
  for (let i = 0; i < slice.length; i++) peak = Math.max(peak, Math.abs(slice.L[i]), Math.abs(slice.R[i]));
  const maxSafeGainDb = peak > 1e-9 ? -1.5 - 20 * Math.log10(peak) : 0;
  const desiredGainDb = CONFIG.model.inputCalibLufs - ebu.lufs;
  const calibDb = Math.min(desiredGainDb, maxSafeGainDb);
  scalePcmInPlace(prep.padded, 10 ** (calibDb / 20));
  return +calibDb.toFixed(2);
}

function buildPostFilterChain({ applyEqAndDeess, presenceDb, deesserIntensity }) {
  const filters = [];
  if (applyEqAndDeess) {
    if (CONFIG.post.highpassHz > 0) {
      filters.push(`highpass=f=${CONFIG.post.highpassHz}:p=2`);
    }
    if (Math.abs(presenceDb) >= 0.05) {
      filters.push(`equalizer=f=${CONFIG.post.presenceHz}:t=q:w=${CONFIG.post.presenceQ}:g=${presenceDb.toFixed(2)}`);
    }
    if (deesserIntensity > 0.001) {
      filters.push(`deesser=i=${deesserIntensity.toFixed(3)}:m=0.45:f=0.5:s=o`);
    }
  }
  const fadeOutStart = (CONFIG.timing.targetDurSec - CONFIG.post.fadeOutSec).toFixed(3);
  filters.push(`afade=t=in:st=0:d=${CONFIG.post.fadeInSec}`);
  filters.push(`afade=t=out:st=${fadeOutStart}:d=${CONFIG.post.fadeOutSec}`);
  filters.push(`apad=whole_dur=${CONFIG.timing.targetDurSec.toFixed(3)}`);
  filters.push(`atrim=0:${CONFIG.timing.targetDurSec.toFixed(3)}`);
  return filters.join(',');
}

// Stage C + D: Light post-processing + static linear gain to target LUFS + -1 dBTP limiter -> AAC 128k 44.1 kHz +faststart
function finalizeTrack(pcm48k, outM4a, tmpDir, tag, { applyEqAndDeess, presenceDb, deesserIntensity }) {
  const rawWav = path.join(tmpDir, `${tag}.raw.wav`);
  const postWav = path.join(tmpDir, `${tag}.post.wav`);
  writeWav(rawWav, pcm48k);

  const outSr = CONFIG.timing.outputSampleRate;
  const postAf = buildPostFilterChain({ applyEqAndDeess, presenceDb, deesserIntensity });
  runFfmpeg(['-y', '-i', rawWav, '-af', postAf, '-ar', String(outSr), '-ac', '2', '-c:a', 'pcm_f32le', postWav]);

  const m0 = measureEbuR128(postWav);
  let gainDb = CONFIG.loudness.targetLufs - m0.lufs;
  let lim = CONFIG.loudness.limiterLimit;
  let mFinal = null;

  for (let it = 0; it < 4; it++) {
    const af = [
      `volume=${gainDb.toFixed(2)}dB`,
      `alimiter=limit=${lim.toFixed(3)}:level=false:attack=5:release=50`,
      `apad=whole_dur=${CONFIG.timing.targetDurSec.toFixed(3)}`,
      `atrim=0:${CONFIG.timing.targetDurSec.toFixed(3)}`,
    ].join(',');
    runFfmpeg([
      '-y',
      '-i',
      postWav,
      '-af',
      af,
      '-ar',
      String(outSr),
      '-ac',
      '2',
      '-c:a',
      'aac',
      '-b:a',
      CONFIG.loudness.aacBitrate,
      '-movflags',
      '+faststart',
      '-map_metadata',
      '-1',
      outM4a,
    ]);
    mFinal = measureEbuR128(outM4a);
    const lufsErr = CONFIG.loudness.targetLufs - mFinal.lufs;
    const peakOver = mFinal.truePeakDb - CONFIG.loudness.truePeakMaxDb;
    if (peakOver > 0.02) {
      lim = Math.max(0.70, lim * 10 ** (-(peakOver + 0.15) / 20));
    }
    if (Math.abs(lufsErr) <= 0.20 && peakOver <= 0.02) break;
    gainDb += lufsErr;
  }

  fs.rmSync(rawWav, { force: true });
  fs.rmSync(postWav, { force: true });
  return { appliedGainDb: +gainDb.toFixed(2), limiterLimit: +lim.toFixed(3), ...mFinal };
}

function muxEnMp4(origMp4, processedM4a, outMp4) {
  runFfmpeg([
    '-y',
    '-i',
    origMp4,
    '-i',
    processedM4a,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-c:v',
    'copy',
    '-c:a',
    'copy',
    '-shortest',
    '-movflags',
    '+faststart',
    '-map_metadata',
    '-1',
    outMp4,
  ]);
}

// ============================ SELF-TEST & MAIN ============================
function runSelfTest() {
  const fft = createFft960();
  const N = 960;
  const hop = 480;
  const win = makeVorbisWindow(N);
  const len = 48000;
  const x = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    x[i] = 0.4 * Math.sin((2 * Math.PI * 440 * i) / 48000) + 0.25 * Math.cos((2 * Math.PI * 3170 * i) / 48000);
  }
  const t0 = Date.now();
  const half = N >> 1;
  const bins = half + 1;
  const numFrames = Math.floor(len / hop) + 1;
  const frameIn = new Float64Array(N);
  const specRe = new Float64Array(N);
  const specIm = new Float64Array(N);
  const tmpRe = new Float64Array(N);
  const tmpIm = new Float64Array(N);
  const frameOut = new Float64Array(N);
  const acc = new Float64Array(len + N);
  const norm = new Float64Array(len + N);

  for (let t = 0; t < numFrames; t++) {
    const center = t * hop;
    for (let i = 0; i < N; i++) frameIn[i] = x[reflectIdx(center - half + i, len)] * win[i];
    fft.forward(frameIn, null, specRe, specIm, bins);
    for (let k = 1; k < half; k++) {
      specRe[N - k] = specRe[k];
      specIm[N - k] = -specIm[k];
    }
    fft.inverseReal(specRe, specIm, frameOut, tmpRe, tmpIm);
    const start = t * hop;
    for (let i = 0; i < N; i++) {
      acc[start + i] += frameOut[i] * win[i];
      norm[start + i] += win[i] * win[i];
    }
  }
  let maxErr = 0;
  for (let i = N; i < len - N; i++) {
    maxErr = Math.max(maxErr, Math.abs(x[i] - acc[half + i] / norm[half + i]));
  }
  console.log(`[self-test] 960-pt Vorbis STFT/iSTFT round-trip maxErr = ${maxErr.toExponential(2)} (${Date.now() - t0} ms)`);
  if (maxErr > 1e-6) throw new Error(`STFT/iSTFT round-trip error too large: ${maxErr}`);
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    const k = a.slice(2);
    const v = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    out[k] = v;
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const scratchDir = path.resolve(String(args.scratch || CONFIG.defaultScratch));
  fs.mkdirSync(scratchDir, { recursive: true });

  const presenceDb = args.presence != null ? Number(args.presence) : CONFIG.post.presenceGainDb;
  const deesserIntensity = args.deesser != null ? Number(args.deesser) : CONFIG.post.deesserIntensity;
  const attLimitDb = args['att-limit'] != null ? Number(args['att-limit']) : CONFIG.model.attenuationLimitDb;
  const stretcher = typeof args.stretcher === 'string' ? args.stretcher : CONFIG.timing.stretcher;

  if (args['self-test']) {
    runSelfTest();
    return;
  }

  // 1. Verify raw sources & ONNX model integrity
  const frSrcPath = path.join(CONFIG.repoRoot, CONFIG.sources.fr);
  const enSrcPath = path.join(CONFIG.repoRoot, CONFIG.sources.en);
  const modelPath = path.join(CONFIG.repoRoot, CONFIG.model.path);
  for (const p of [frSrcPath, enSrcPath, modelPath]) {
    if (!fs.existsSync(p)) throw new Error(`Missing required file: ${p}`);
  }
  const modelSha = verifyFileSha256(modelPath, CONFIG.model.sha256);
  const modelMeta = readOnnxMetadata(modelPath);
  const { ort, version: ortVersion } = loadOrt();
  console.log(`Model:   ${CONFIG.model.name} (${modelMeta.profile}, ${modelMeta.sample_rate} Hz, SHA-256 ${modelSha.slice(0, 12)}..., ${CONFIG.model.license})`);
  console.log(`Runtime: onnxruntime-node@${ortVersion} (CPU threads: ${CONFIG.ort.intraOpThreads})`);

  runSelfTest();

  const tLoad = Date.now();
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['cpu'],
    intraOpNumThreads: CONFIG.ort.intraOpThreads,
    interOpNumThreads: 1,
  });
  console.log(`ONNX session ready in ${((Date.now() - tLoad) / 1000).toFixed(2)} s`);

  const fft = createFft960();
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'simpson-vf-'));

  try {
    // 2. Measure untouched raw sources (f0, acoustics, loudness baselines)
    const frRawCut = readStereoPcm(frSrcPath, {
      sr: CONFIG.timing.outputSampleRate,
      ss: CONFIG.timing.frStartSec.toFixed(6),
      dur: CONFIG.timing.frRawDurSec.toFixed(6),
    });
    const enRaw = readStereoPcm(enSrcPath, { sr: CONFIG.timing.outputSampleRate });
    const frRawF0 = estimateF0FromFile(frSrcPath, {
      ss: CONFIG.timing.frStartSec.toFixed(6),
      dur: CONFIG.timing.frRawDurSec.toFixed(6),
    });
    const enRawF0 = estimateF0FromFile(enSrcPath);
    const frRawAc = analyzeAcoustics(frRawCut);
    const enRawAc = analyzeAcoustics(enRaw);

    // 3. Stage A: Pitch-preserving time-stretch (FR) + untouched EN at 48 kHz with 0.5 s context pad
    console.log(`\n[Stage A] Aligning FR (${stretcher}, tempo=${CONFIG.timing.frTempo}, pitch=1) and EN (unchanged)...`);
    const frPrep = preparePadded48k('fr', stretcher, tmpDir);
    const enPrep = preparePadded48k('en', stretcher, tmpDir);
    console.log(`  FR rubberband lag compensation: ${frPrep.lagCompMs >= 0 ? '+' : ''}${frPrep.lagCompMs} ms`);

    // Save fr-e2e-brut.m4a (calage seul + nivellement statique au même LUFS, sans isolation ni EQ)
    const frBrutOut = path.join(scratchDir, 'fr-e2e-brut.m4a');
    const frBrutSlice = slicePcm(frPrep.padded, frPrep.leadSamples, frPrep.targetSamples);
    const frBrutLevel = finalizeTrack(frBrutSlice, frBrutOut, tmpDir, 'fr-brut', {
      applyEqAndDeess: false,
      presenceDb: 0,
      deesserIntensity: 0,
    });

    // 4. Stage B: Pre-calibrate input level & run DPDFNet2 48 kHz HR neural voice isolation
    console.log(`\n[Stage B] Calibrating input (~${CONFIG.model.inputCalibLufs} LUFS) & running ${CONFIG.model.name}...`);
    const frCalibDb = calibrateForModel(frPrep, tmpDir, 'fr');
    const enCalibDb = calibrateForModel(enPrep, tmpDir, 'en');

    const tFr = Date.now();
    const frEnhPadded = await enhanceStereoDpdfnet(session, ort, fft, modelMeta, frPrep.padded, attLimitDb);
    const frEnh = slicePcm({ ...frEnhPadded, sr: CONFIG.model.sampleRate }, frPrep.leadSamples, frPrep.targetSamples);
    console.log(`  FR enhanced (${frEnhPadded.mode}, pre-gain ${frCalibDb >= 0 ? '+' : ''}${frCalibDb} dB) in ${((Date.now() - tFr) / 1000).toFixed(2)} s`);

    const tEn = Date.now();
    const enEnhPadded = await enhanceStereoDpdfnet(session, ort, fft, modelMeta, enPrep.padded, attLimitDb);
    const enEnh = slicePcm({ ...enEnhPadded, sr: CONFIG.model.sampleRate }, enPrep.leadSamples, enPrep.targetSamples);
    console.log(`  EN enhanced (${enEnhPadded.mode}, pre-gain ${enCalibDb >= 0 ? '+' : ''}${enCalibDb} dB) in ${((Date.now() - tEn) / 1000).toFixed(2)} s`);

    // 5. Stage C + D: Light post-processing + static loudness levelling (-13.2 LUFS, <= -1.0 dBTP)
    console.log(
      `\n[Stage C+D] Post-processing (HPF ${CONFIG.post.highpassHz} Hz, presence ${presenceDb >= 0 ? '+' : ''}${presenceDb} dB @ ${CONFIG.post.presenceHz} Hz Q=${CONFIG.post.presenceQ}, de-esser ${deesserIntensity}) + loudness (${CONFIG.loudness.targetLufs} LUFS, <= ${CONFIG.loudness.truePeakMaxDb} dBTP)...`,
    );
    const frE2eOut = path.join(scratchDir, 'fr-e2e.m4a');
    const enE2eOut = path.join(scratchDir, 'en-e2e.m4a');
    const enE2eMp4 = path.join(scratchDir, 'en-e2e.mp4');

    const frE2eLevel = finalizeTrack(frEnh, frE2eOut, tmpDir, 'fr-e2e', {
      applyEqAndDeess: true,
      presenceDb,
      deesserIntensity,
    });
    const enE2eLevel = finalizeTrack(enEnh, enE2eOut, tmpDir, 'en-e2e', {
      applyEqAndDeess: true,
      presenceDb,
      deesserIntensity,
    });
    muxEnMp4(enSrcPath, enE2eOut, enE2eMp4);

    // 6. Measure final encoded files (exact duration, LUFS, true peak, SNR, f0 vs raw source, sync lag)
    const frBrutPcm = readStereoPcm(frBrutOut, { sr: CONFIG.timing.outputSampleRate });
    const frE2ePcm = readStereoPcm(frE2eOut, { sr: CONFIG.timing.outputSampleRate });
    const enE2ePcm = readStereoPcm(enE2eOut, { sr: CONFIG.timing.outputSampleRate });
    const frSyncLagMs = measureEnvelopeLagMs(frBrutPcm, frE2ePcm, 100);
    const enSyncLagMs = measureEnvelopeLagMs(enRaw, enE2ePcm, 100);

    const inspectFinal = (file, pcm, refF0, timeMap = (i) => i) => {
      const ac = analyzeAcoustics(pcm);
      const f0 = estimateF0FromFile(file);
      const pair = pairedF0Ratio(f0, refF0, timeMap);
      const ebu = measureEbuR128(file);
      const probe = probeDuration(file);
      return {
        file: path.basename(file),
        durationSec: +probe.audioDuration.toFixed(3),
        formatDurationSec: +probe.formatDuration.toFixed(3),
        frames: probe.audioFrames,
        lufs: +ebu.lufs.toFixed(2),
        lra: +ebu.lra.toFixed(2),
        truePeakDb: +ebu.truePeakDb.toFixed(2),
        ...ac,
        f0MedianHz: Number.isFinite(f0.medianHz) ? +f0.medianHz.toFixed(1) : null,
        f0VoicedFrames: f0.validCount,
        f0RatioVsRaw: Number.isFinite(pair.ratio) ? +pair.ratio.toFixed(4) : null,
        f0SemitonesVsRaw: Number.isFinite(pair.semitones) ? +pair.semitones.toFixed(2) : null,
        f0Pairs: pair.pairs,
      };
    };

    const frMapToRaw = (i) => i * CONFIG.timing.frTempo;
    const report = {
      params: {
        stretcher,
        model: CONFIG.model.name,
        modelUrl: CONFIG.model.url,
        modelLicense: CONFIG.model.license,
        modelSha256: modelSha,
        ortVersion,
        attenuationLimitDb: attLimitDb,
        highpassHz: CONFIG.post.highpassHz,
        presenceHz: CONFIG.post.presenceHz,
        presenceQ: CONFIG.post.presenceQ,
        presenceGainDb: presenceDb,
        deesserIntensity,
        targetLufs: CONFIG.loudness.targetLufs,
        truePeakMaxDb: CONFIG.loudness.truePeakMaxDb,
      },
      baselines: {
        frRawYoutube: {
          ...frRawAc,
          ...measureEbuR128(frSrcPath),
          f0MedianHz: +frRawF0.medianHz.toFixed(1),
          f0VoicedFrames: frRawF0.validCount,
        },
        enOrigBc01887: {
          ...enRawAc,
          ...measureEbuR128(enSrcPath),
          f0MedianHz: +enRawF0.medianHz.toFixed(1),
          f0VoicedFrames: enRawF0.validCount,
        },
      },
      outputs: {
        frBrut: { ...inspectFinal(frBrutOut, frBrutPcm, frRawF0, frMapToRaw), gainDb: frBrutLevel.appliedGainDb },
        frE2e: {
          ...inspectFinal(frE2eOut, frE2ePcm, frRawF0, frMapToRaw),
          preCalibDb: frCalibDb,
          postGainDb: frE2eLevel.appliedGainDb,
          limiterLimit: frE2eLevel.limiterLimit,
          syncLagVsBrutMs: frSyncLagMs,
        },
        enE2e: {
          ...inspectFinal(enE2eOut, enE2ePcm, enRawF0),
          preCalibDb: enCalibDb,
          postGainDb: enE2eLevel.appliedGainDb,
          limiterLimit: enE2eLevel.limiterLimit,
          syncLagVsOrigMs: enSyncLagMs,
        },
        enMp4Probe: probeDuration(enE2eMp4),
      },
    };

    // 7. Render comparison spectrograms
    console.log('\n[Spectrograms] Rendering PNGs...');
    renderSpectrogram(frBrutOut, path.join(scratchDir, 'spec-fr-e2e-brut.png'));
    renderSpectrogram(frE2eOut, path.join(scratchDir, 'spec-fr-e2e.png'));
    renderSpectrogram(enSrcPath, path.join(scratchDir, 'spec-en-orig.png'));
    renderSpectrogram(enE2eOut, path.join(scratchDir, 'spec-en-e2e.png'));

    fs.writeFileSync(path.join(scratchDir, 'report-e2e.json'), JSON.stringify(report, null, 2));
    console.log('\n=== METRICS SUMMARY ===');
    console.log(JSON.stringify(report, null, 2));

    // 8. Optional install into slides/decision/media/ and slides/decision/dist/media/
    if (args.install) {
      const frMedia = path.join(CONFIG.repoRoot, CONFIG.targets.frMedia);
      const frDist = path.join(CONFIG.repoRoot, CONFIG.targets.frDist);
      const enMedia = path.join(CONFIG.repoRoot, CONFIG.targets.enMedia);
      const enDist = path.join(CONFIG.repoRoot, CONFIG.targets.enDist);
      fs.copyFileSync(frE2eOut, frMedia);
      fs.copyFileSync(frE2eOut, frDist);
      fs.copyFileSync(enE2eMp4, enMedia);
      fs.copyFileSync(enE2eMp4, enDist);
      console.log('\n[Installed]');
      console.log('  FR ->', CONFIG.targets.frMedia, '&', CONFIG.targets.frDist);
      console.log('  EN ->', CONFIG.targets.enMedia, '&', CONFIG.targets.enDist);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
