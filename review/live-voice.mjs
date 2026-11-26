// Live voice of the local editor (EDIT=1 only): one sentence of the edited text -> audio in the speaker's cloned voice.
// Same chain as presenter/voice/clone-v2.mjs: speak-text formatting -> Voxtral TTS with the reference recording -> levelling
// (presenter/voice/level.mjs, -18 LUFS) -> AAC. Cached by a hash of what is sent, in presenter/private/voice/live-cache/
// (git-ignored, like all of presenter/private/): the second request for the same sentence costs nothing.
//   POST <api>/voice/live          { text, lang: 'fr'|'en' }  -> 200 audio/mp4, or JSON { error, code } (400, 502, 503)
//   GET  <api>/voice/live/status   -> { available, reason, cached }
// Hook in review/server.mjs:  import { liveVoice } from './live-voice.mjs';   if (EDIT) liveVoice(api);
// Key: read on the server by presenter/voice/voxtral.mjs (MISTRAL_API_KEY, MISTRAL_ENV_FILE, presenter/private/.env), else the
// .env of a sibling ../sentropic checkout. It is never sent to the browser and never logged; upstream errors are redacted.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { speak, redact } from '../presenter/voice/voxtral.mjs';
import { speakFor } from '../presenter/voice/speak-text.mjs';
import { level } from '../presenter/voice/level.mjs';

const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '../presenter');
export const CACHE = path.join(P, 'private/voice/live-cache'), MAX_CHARS = 700;
const REF = path.join(P, 'private/voice/work/ref-fr-v3g.wav'); // the reference of the chosen set (v3), French and English
const MODEL = () => process.env.VOXTRAL_MODEL || 'voxtral-mini-tts-3-0';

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
  if (!fs.existsSync(REF)) return { available: false, reason: 'reference recording missing (presenter/private/voice/work/ref-fr-v3g.wav)' };
  if (!keyReady()) return { available: false, reason: 'Mistral key missing: start the local server with MISTRAL_ENV_FILE=<env file>' };
  if (!hasFfmpeg()) return { available: false, reason: 'ffmpeg missing' };
  return { available: true, reason: '' };
}

/** The text as it is spoken: editor marks removed, then the same formatting as the recorded sets. */
export const spoken = (text, lang) => speakFor(lang)(String(text).replace(/[◆¶§]/g, ' ').replace(/\s+/g, ' ').trim());
const realSynth = (input) => speak({ ref: REF, input, tries: 2 });
const inflight = new Map();

/** Returns { file, cached, hash } for one sentence; throws an Error with .status (400 | 502 | 503) and a redacted message. */
export async function synthLive(text, lang, { dir = CACHE, synth = null } = {}) {
  const fail = (status, code, msg) => Object.assign(new Error(msg), { status, code });
  const l = lang === 'en' ? 'en' : 'fr', input = spoken(text || '', l);
  if (!/[\p{L}\p{N}]/u.test(input)) throw fail(400, 'empty', 'no text to speak');
  if (input.length > MAX_CHARS) throw fail(400, 'too_long', 'text too long for one request (' + input.length + ' > ' + MAX_CHARS + ' characters): send one sentence at a time');
  const hash = crypto.createHash('sha256').update([MODEL(), path.basename(REF), l, input].join('\n')).digest('hex').slice(0, 32);
  const file = path.join(dir, hash + '.m4a');
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return { file, cached: true, hash };
  if (inflight.has(file)) return inflight.get(file);
  const job = (async () => {
    if (!synth) { const a = availability(); if (!a.available) throw fail(503, 'voice_unavailable', a.reason); }
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    let wav; try { wav = await (synth || realSynth)(input); } catch (e) { throw fail(502, 'synthesis_failed', 'synthesis failed: ' + redact(String(e && e.message || e)).slice(0, 300)); }
    const raw = path.join(dir, hash + '.raw.wav'), tmp = path.join(dir, hash + '.part.m4a');
    try {
      fs.writeFileSync(raw, wav, { mode: 0o600 });
      try { level(raw, tmp, { aac: true, mode: 0o600 }); } // light levelling, as for the recorded sets
      catch (e) { // a sentence the meter cannot read (too short): plain conversion
        const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-map_metadata', '-1', tmp]);
        if (r.status !== 0) throw fail(502, 'encoding_failed', 'audio encoding failed');
      }
      fs.renameSync(tmp, file);
    } finally { fs.rmSync(raw, { force: true }); fs.rmSync(tmp, { force: true }); fs.rmSync(tmp + '.tmp.m4a', { force: true }); }
    return { file, cached: false, hash };
  })().finally(() => inflight.delete(file));
  inflight.set(file, job); return job;
}

/** Registers the two routes on the Hono api of the local server. `opts` ({ dir, synth, log }) is for the test. */
export function liveVoice(api, opts = {}) {
  const log = opts.log || console.log;
  api.get('/voice/live/status', (c) => { let cached = 0; try { cached = fs.readdirSync(opts.dir || CACHE).filter((f) => /^[0-9a-f]{32}\.m4a$/.test(f)).length; } catch (e) { cached = 0; } return c.json({ ...(opts.synth ? { available: true, reason: '' } : availability()), cached }); });
  api.post('/voice/live', async (c) => {
    const b = await c.req.json().catch(() => null); if (!b || typeof b.text !== 'string') return c.json({ error: 'expected { text, lang }', code: 'bad_request' }, 400);
    const t0 = Date.now();
    try {
      const r = await synthLive(b.text, b.lang, opts);
      log('live voice', b.lang === 'en' ? 'en' : 'fr', r.hash.slice(0, 8), r.cached ? 'cache' : 'synthesised in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
      return new Response(fs.readFileSync(r.file), { status: 200, headers: { 'content-type': 'audio/mp4', 'x-live-voice': r.cached ? 'cache' : 'new' } });
    } catch (e) {
      const status = e.status || 500, msg = redact(String(e && e.message || e)).slice(0, 400);
      log('live voice', status, e.code || 'error', msg);
      return c.json({ error: msg, code: e.code || 'error' }, status);
    }
  });
}
