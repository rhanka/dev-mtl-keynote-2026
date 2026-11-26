// Live voice of the local editor (EDIT=1 only): a piece of the edited text -> audio in the speaker's cloned voice.
// Chain: speech formatting (presenter/voice/speak-text.mjs plus the live lexicon below) -> units of a few sentences ->
// for each unit several Voxtral TTS takes in parallel, each one transcribed and checked like presenter/voice/clone-v2.mjs
// (filled pauses, long pauses, stretched or repeated words, wrong words, runaway length) -> the first clean take wins, else
// the best one -> edge silence trimmed, inner pauses capped at 0.3 s -> units joined -> levelling (presenter/voice/level.mjs, -18 LUFS)
// -> AAC. Why: one unchecked take with the reference of the recorded sets holds a filled pause ("euh") more than half of the
// time; the recorded sets hide that by keeping the best of up to twelve takes. Measured on short sentences, the fluent
// reference v2b with the tag [emotion=confident] gives a clean take about six times out of seven.
// Cache: presenter/private/voice/live-cache/ (git-ignored, like all of presenter/private/), keyed by SETTINGS, model,
// reference, tag, language and spoken text: <hash>.m4a per request, <hash>.unit.wav per unit (an edited sentence only costs its unit).
//   POST <api>/voice/live          { text, lang: 'fr'|'en' }  -> 200 audio/mp4, or JSON { error, code } (400, 502, 503)
//   GET  <api>/voice/live/status   -> { available, reason, cached, settings }
// Hook in review/server.mjs:  import { liveVoice } from './live-voice.mjs';   if (EDIT) liveVoice(api);
// Environment: LIVE_VOICE_REF (file name in presenter/private/voice/work/, default ref-fr-v2b.wav; ref-fr-v3g.wav is the one
// of the recorded sets), LIVE_VOICE_TAG (default [emotion=confident], empty for none), LIVE_VOICE_TAKES (parallel takes per
// round, default 2), LIVE_VOICE_ROUNDS (default 2), LIVE_VOICE_CHECK=0 (no transcription: acoustic check only).
// Key: read on the server by presenter/voice/voxtral.mjs (MISTRAL_API_KEY, MISTRAL_ENV_FILE, presenter/private/.env), else the
// .env of a sibling ../sentropic checkout. It is never sent to the browser and never logged; upstream errors are redacted.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mistralKey, redact } from '../presenter/voice/voxtral.mjs';
import { transcribe } from '../presenter/voice/stt.mjs';
import { hesitations, steadyRuns, norm } from '../presenter/voice/hesit.mjs';
import { decode, frameFeats } from '../presenter/voice/measure.mjs';
import { speakFor, numberFor } from '../presenter/voice/speak-text.mjs';
import { level } from '../presenter/voice/level.mjs';

const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '../presenter');
export const CACHE = path.join(P, 'private/voice/live-cache'), MAX_CHARS = 700, UNIT_CHARS = 240;
export const SETTINGS = 'live-2'; // bump when the chain changes what is heard: every cached file is then made again
const env = (k, d) => (process.env[k] == null ? d : process.env[k]);
const REF = () => path.join(P, 'private/voice/work', path.basename(env('LIVE_VOICE_REF', 'ref-fr-v2b.wav')));
const TAG = () => env('LIVE_VOICE_TAG', '[emotion=confident]');
const MODEL = () => process.env.VOXTRAL_MODEL || 'voxtral-mini-tts-3-0';
const TAKES = () => Math.max(1, Math.min(4, +env('LIVE_VOICE_TAKES', 2) || 2)), ROUNDS = () => Math.max(1, Math.min(4, +env('LIVE_VOICE_ROUNDS', 2) || 2));
const TTS_TIMEOUT = 25000, PAUSE = 0.3, TAIL = 0.2; // seconds of silence between two units and after the last one

// Where the key is, without ever returning it. voxtral.mjs exits the process when it finds none: checked here first.
const defines = (f) => { try { return /^\s*(?:export\s+)?MISTRAL_API_KEY\s*=\s*["']?[^"'\s]+/m.test(fs.readFileSync(f, 'utf8')); } catch (e) { return false; } };
function keyReady() {
  if (process.env.MISTRAL_API_KEY) return true;
  if (process.env.MISTRAL_ENV_FILE && defines(process.env.MISTRAL_ENV_FILE)) return true;
  if (defines(path.join(P, 'private/.env'))) return true;
  const sibling = path.join(here, '../../sentropic/.env');
  if (defines(sibling)) { process.env.MISTRAL_ENV_FILE = sibling; return true; } // a path, not the key
  return false;
}
const hasFfmpeg = () => spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
export function availability() {
  if (!fs.existsSync(REF())) return { available: false, reason: 'reference recording missing (presenter/private/voice/work/' + path.basename(REF()) + ')' };
  if (!keyReady()) return { available: false, reason: 'Mistral key missing: start the local server with MISTRAL_ENV_FILE=<env file>' };
  if (!hasFfmpeg()) return { available: false, reason: 'ffmpeg missing' };
  return { available: true, reason: '' };
}

// Live lexicon, applied before the formatting of the recorded sets: what a keyboard writes and nobody pronounces.
// "/dev/mtl" is said "dev MTL" in one go (spelled "M T L", the voice slows down and stretches the letters).
const lexicon = (s, lang) => s
  .replace(/\/dev\/mtl/gi, 'dev MTL')
  .replace(/\bhttps?:\/\/(?:www\.)?/gi, '').replace(/\bwww\./gi, '')
  .replace(/(?<=[\p{L}\p{N}])\.(?=(?:com|ca|org|net|io|ai|dev|fr|app|tech|qc)\b)/giu, lang === 'en' ? ' dot ' : ' point ') // sent-tech.ca
  .replace(/(?<=[\p{L}\p{N}])\s*\/\s*(?=[\p{L}\p{N}])/gu, ' ')   // CI/CD -> CI CD, et/ou -> et ou
  .replace(/(^|\s)\/(?=\p{L})/gu, '$1')                           // /api -> api
  .replace(/\s*&\s*/g, lang === 'en' ? ' and ' : ' et ')
  .replace(/[*_#`~|<>]/g, ' ');
/** The text as it is spoken: editor marks removed, live lexicon, then the same formatting as the recorded sets. */
export const spoken = (text, lang) => speakFor(lang)(lexicon(String(text).replace(/[◆¶§]/g, ' ').replace(/\s+/g, ' ').trim(), lang));
/** Units sent to the synthesiser: whole sentences, joined while they stay under UNIT_CHARS (long requests garble their end). */
export const units = (input) => input.split(/(?<=[.?!…])\s+/).filter(Boolean).reduce((a, x) => { if (a.length && (a[a.length - 1] + ' ' + x).length <= UNIT_CHARS) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []);

async function realSynth(input) { // one take; no retry here: another take is already running beside this one
  const body = { model: MODEL(), input, response_format: 'wav', ref_audio: fs.readFileSync(REF()).toString('base64') };
  const r = await fetch('https://api.mistral.ai/v1/audio/speech', { method: 'POST', signal: AbortSignal.timeout(TTS_TIMEOUT), headers: { authorization: 'Bearer ' + mistralKey(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status + ' ' + redact((await r.text()).slice(0, 400)));
  return Buffer.from((await r.json()).audio_data, 'base64');
}
const realTranscribe = (file, lang) => transcribe(file, { language: lang });

// Letters only, numbers as words: "dev MTL 2026" and a transcript "DevMTL 2026." compare equal.
const canon = (s, lang) => norm(String(s).replace(/%/g, lang === 'en' ? ' percent' : ' pour cent').replace(/\d+/g, (d) => (d.length < 7 ? numberFor(lang)(+d) : d))).replace(/ /g, '');
function charErr(a, b) { // edit distance over the length of the script
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const cur = [i]; for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[b.length] / Math.max(1, a.length);
}
/** Marks one take. With a transcript: the hesitation count of the recorded sets and the share of wrong letters; always: steady voiced runs and length. */
export function judge(file, input, lang, stt) {
  const x = decode(file), sec = x.length / 16000, n = input.length;
  const runaway = sec > n / 8 + 2.5 || sec < n / 45; // far slower than any speech (a take that never ends), or cut short
  let hes = 0, steady = 0, err = 0, text = '';
  if (stt && Array.isArray(stt.segments)) { const h = hesitations(file, stt); hes = h.total; steady = h.steady; text = String(stt.text || '').trim(); const a = canon(input, lang), b = canon(text, lang); err = charErr(a, b) + (a.slice(-4) === b.slice(-4) ? 0 : 0.1); }
  else steady = steadyRuns(frameFeats(x)).length;
  const score = hes * 10 + steady * 3 + err * 100 + (runaway ? 100 : 0);
  return { sec: +sec.toFixed(2), hes, steady, err: +err.toFixed(3), runaway, checked: !!text, score: +score.toFixed(2), clean: !runaway && hes === 0 && steady === 0 && err <= 0.12 };
}
// Leading and trailing silence removed, every inner pause longer than MAX_PAUSE brought back to KEEP_PAUSE (cut in the middle
// of the silence, 5 ms fades at the splice). Silence: 10 ms frames under -32 dB of the loud frames (95th percentile).
const SR = 24000, MAX_PAUSE = 0.4, KEEP_PAUSE = 0.3, LEAD = 0.03, END = 0.06;
export function tighten(x, sr = SR) {
  const H = Math.round(sr / 100), F = Math.floor(x.length / H); if (F < 20) return { pcm: x, cut: 0, pauses: 0 };
  const rms = new Float64Array(F); for (let f = 0; f < F; f++) { let e = 0; for (let i = f * H; i < (f + 1) * H; i++) e += x[i] * x[i]; rms[f] = Math.sqrt(e / H); }
  const thr = Math.max(40, [...rms].sort((p, q) => p - q)[Math.floor(F * 0.95)] * 0.025), quiet = (f) => rms[f] < thr;
  let first = 0, last = F - 1; while (first < F && quiet(first)) first++; while (last > first && quiet(last)) last--;
  if (first >= F) return { pcm: x, cut: 0, pauses: 0 };
  const keep = [[Math.max(0, first * H - Math.round(LEAD * sr)), 0]]; let pauses = 0; // [start, end] sample ranges
  for (let f = first; f <= last; f++) {
    if (!quiet(f)) continue; let g = f; while (g <= last && quiet(g)) g++;
    if ((g - f) / 100 > MAX_PAUSE) { const half = Math.round(KEEP_PAUSE / 2 * sr); keep[keep.length - 1][1] = f * H + half; keep.push([g * H - half, 0]); pauses++; }
    f = g;
  }
  keep[keep.length - 1][1] = Math.min(x.length, (last + 1) * H + Math.round(END * sr));
  const n = keep.reduce((t, r) => t + r[1] - r[0], 0), y = new Int16Array(n), fade = Math.round(0.005 * sr); let o = 0;
  keep.forEach(([p, q], k) => { for (let i = p; i < q; i++) { let g = 1; if (k > 0 && i - p < fade) g = (i - p) / fade; if (k < keep.length - 1 && q - i <= fade) g = Math.min(g, (q - i) / fade); y[o++] = Math.round(x[i] * g); } });
  return { pcm: y, cut: +((x.length - n) / sr).toFixed(2), pauses };
}
function tightenFile(src, dst) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', src, '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 28 }); if (r.status !== 0 || r.stdout.length < 2) return null;
  const t = tighten(new Int16Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 1));
  const w = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'pcm_s16le', dst], { input: Buffer.from(t.pcm.buffer, t.pcm.byteOffset, t.pcm.byteLength) });
  return w.status === 0 ? t : null;
}
const ffmpeg = (args) => spawnSync('ffmpeg', ['-v', 'error', '-y', ...args]).status === 0;

const fail = (status, code, msg) => Object.assign(new Error(msg), { status, code });
const keyOf = (...a) => crypto.createHash('sha256').update([SETTINGS, MODEL(), path.basename(REF()), TAG(), ...a].join('\n')).digest('hex').slice(0, 32);
const ready = (f) => fs.existsSync(f) && fs.statSync(f).size > 0;
const inflight = new Map();
const once = (file, fn) => { if (inflight.has(file)) return inflight.get(file); const p = fn().finally(() => inflight.delete(file)); inflight.set(file, p); return p; };

/** One unit -> a trimmed WAV in the cache. Returns { file, cached, takes, pick }. */
function synthUnit(input, lang, { dir, synth, check, takes, rounds }) {
  const hash = keyOf(lang, 'unit', input), file = path.join(dir, hash + '.unit.wav');
  if (ready(file)) return Promise.resolve({ file, cached: true, takes: 0, pick: null });
  return once(file, async () => {
    const all = [], errors = []; let closed = false, n = 0;
    const take = async () => {
      const k = n++, wavFile = path.join(dir, hash + '.c' + k + '.wav');
      try {
        const wav = await synth(TAG() + input); if (closed) return null;
        fs.writeFileSync(wavFile, wav, { mode: 0o600 });
        let stt = null; if (check) try { stt = await check(wavFile, lang); } catch (e) { stt = null; } // no transcript: acoustic check only
        if (closed) { fs.rmSync(wavFile, { force: true }); return null; }
        const c = { k, file: wavFile, ...judge(wavFile, input, lang, stt) }; all.push(c); return c;
      } catch (e) { fs.rmSync(wavFile, { force: true }); errors.push(e); return null; }
    };
    let pick = null;
    try {
      for (let r = 0; r < rounds && !pick; r++) { // a round of parallel takes; the first clean one ends the wait
        const ps = Array.from({ length: takes }, take);
        pick = await new Promise((res) => { let left = ps.length; for (const p of ps) p.then((c) => { if (c && c.clean) res(c); if (--left === 0) res(null); }); });
      }
      closed = true;
      if (!pick) pick = [...all].sort((a, b) => a.score - b.score)[0];
      if (!pick) throw fail(502, 'synthesis_failed', 'synthesis failed: ' + redact(String(errors[0] && errors[0].message || errors[0] || 'no take')).slice(0, 300));
      const part = file + '.part.wav';
      const t = tightenFile(pick.file, part); if (!t || !ready(part)) throw fail(502, 'encoding_failed', 'audio encoding failed');
      fs.chmodSync(part, 0o600); fs.renameSync(part, file);
      return { file, cached: false, takes: n, pick: { k: pick.k, sec: pick.sec, hes: pick.hes, steady: pick.steady, err: pick.err, clean: pick.clean, checked: pick.checked, cut: t.cut } };
    } finally { closed = true; for (const c of all) fs.rmSync(c.file, { force: true }); fs.rmSync(file + '.part.wav', { force: true }); }
  });
}

/** Returns { file, cached, hash, units, takes, clean } for one piece of text; throws an Error with .status (400 | 502 | 503) and a redacted message. */
export async function synthLive(text, lang, { dir = CACHE, synth = null, transcribe: stt = null, takes = null, rounds = null } = {}) {
  const l = lang === 'en' ? 'en' : 'fr', input = spoken(text || '', l);
  if (!/[\p{L}\p{N}]/u.test(input)) throw fail(400, 'empty', 'no text to speak');
  if (input.length > MAX_CHARS) throw fail(400, 'too_long', 'text too long for one request (' + input.length + ' > ' + MAX_CHARS + ' characters): send one sentence at a time');
  const hash = keyOf(l, input), file = path.join(dir, hash + '.m4a');
  if (ready(file)) return { file, cached: true, hash, units: 0, takes: 0, clean: true };
  return once(file, async () => {
    if (!synth) { const a = availability(); if (!a.available) throw fail(503, 'voice_unavailable', a.reason); }
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    // The stand-in synthesiser of the test never reaches the network: no transcription unless the test gives one.
    const check = synth ? stt : (stt || (env('LIVE_VOICE_CHECK', '1') === '0' ? null : realTranscribe));
    const us = await Promise.all(units(input).map((u) => synthUnit(u, l, { dir, synth: synth || realSynth, check, takes: takes || TAKES(), rounds: rounds || ROUNDS() })));
    const raw = path.join(dir, hash + '.raw.wav'), tmp = path.join(dir, hash + '.part.m4a');
    try {
      const fc = us.map((_, k) => '[' + k + ':a]apad=pad_dur=' + (k < us.length - 1 ? PAUSE : TAIL) + '[a' + k + ']').join(';') + ';' + us.map((_, k) => '[a' + k + ']').join('') + 'concat=n=' + us.length + ':v=0:a=1';
      if (!ffmpeg([...us.flatMap((u) => ['-i', u.file]), '-filter_complex', fc, '-ar', '24000', '-ac', '1', '-c:a', 'pcm_s16le', raw])) throw fail(502, 'encoding_failed', 'audio encoding failed');
      try { level(raw, tmp, { aac: true, mode: 0o600 }); } // light levelling, as for the recorded sets
      catch (e) { // a sentence the meter cannot read (too short): plain conversion
        if (!ffmpeg(['-i', raw, '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-map_metadata', '-1', tmp])) throw fail(502, 'encoding_failed', 'audio encoding failed');
      }
      fs.renameSync(tmp, file);
    } finally { fs.rmSync(raw, { force: true }); fs.rmSync(tmp, { force: true }); fs.rmSync(tmp + '.tmp.m4a', { force: true }); }
    const made = us.filter((u) => !u.cached);
    return { file, cached: false, hash, units: us.length, takes: made.reduce((s, u) => s + u.takes, 0), clean: made.every((u) => u.pick.clean), picks: made.map((u) => u.pick) };
  });
}

/** Registers the two routes on the Hono api of the local server. `opts` ({ dir, synth, transcribe, takes, rounds, log }) is for the test. */
export function liveVoice(api, opts = {}) {
  const log = opts.log || console.log;
  api.get('/voice/live/status', (c) => { let cached = 0; try { cached = fs.readdirSync(opts.dir || CACHE).filter((f) => /^[0-9a-f]{32}\.m4a$/.test(f)).length; } catch (e) { cached = 0; } return c.json({ ...(opts.synth ? { available: true, reason: '' } : availability()), cached, settings: SETTINGS }); });
  api.post('/voice/live', async (c) => {
    const b = await c.req.json().catch(() => null); if (!b || typeof b.text !== 'string') return c.json({ error: 'expected { text, lang }', code: 'bad_request' }, 400);
    const t0 = Date.now();
    try {
      const r = await synthLive(b.text, b.lang, opts);
      log('live voice', b.lang === 'en' ? 'en' : 'fr', r.hash.slice(0, 8), r.cached ? 'cache' : 'synthesised in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s, ' + r.units + ' unit(s), ' + r.takes + ' take(s), ' + (r.clean ? 'clean' : 'best take kept: ' + r.picks.filter((p) => !p.clean).map((p) => 'hes ' + p.hes + ' steady ' + p.steady + ' err ' + p.err).join('; ')));
      return new Response(fs.readFileSync(r.file), { status: 200, headers: { 'content-type': 'audio/mp4', 'x-live-voice': r.cached ? 'cache' : 'new' } });
    } catch (e) {
      const status = e.status || 500, msg = redact(String(e && e.message || e)).slice(0, 400);
      log('live voice', status, e.code || 'error', msg);
      return c.json({ error: msg, code: e.code || 'error' }, status);
    }
  });
}
