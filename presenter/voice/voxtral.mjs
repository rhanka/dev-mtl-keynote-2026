// Voice cloning with Mistral Voxtral TTS. Either a one-off reference sent with each request (nothing saved on their side),
// or a voice saved in the owner's Mistral account (--voice-id, see presenter/private/voice/voxtral-voice.json).
// node presenter/voice/voxtral.mjs <ref.wav> <out.wav> "<text>"
// node presenter/voice/voxtral.mjs --voice-id <id> <out.wav> "<text>"
// Key: MISTRAL_API_KEY in the environment, else the first env file that defines it: MISTRAL_ENV_FILE, presenter/private/.env (never printed).
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), env = path.join(here, '../private/.env');
const fromFile = (p) => p && fs.existsSync(p) && (/^\s*(?:export\s+)?MISTRAL_API_KEY\s*=\s*["']?([^"'\s]+)/m.exec(fs.readFileSync(p, 'utf8')) || [])[1];
export const mistralKey = () => { const k = process.env.MISTRAL_API_KEY || fromFile(process.env.MISTRAL_ENV_FILE) || fromFile(env); if (!k) { console.error('MISTRAL_API_KEY missing: put it in presenter/private/.env'); process.exit(2); } return k; };
export const redact = (s) => String(s).replace(/[A-Za-z0-9_-]{24,}/g, '[REDACTED]');
export const calls = { tts: 0, stt: 0, voices: 0, rate429: 0 };
const refB64 = new Map();
let cooldownUntil = 0;
export async function waitCooldown() {
  for (;;) {
    const ms = cooldownUntil - Date.now();
    if (ms <= 0) return;
    await new Promise((s) => setTimeout(s, ms));
  }
}
export function noteThrottle(r, attempt) {
  if (r && r.status === 429) calls.rate429++;
  const ra = r && r.headers && r.headers.get && r.headers.get('retry-after');
  const sec = ra && /^\d+(\.\d+)?$/.test(ra.trim()) ? +ra.trim() : 0;
  const base = r && r.status === 429 ? Math.max(sec * 1000, 4000 * Math.min(attempt, 5)) : 3000 * attempt;
  const waitMs = Math.round(base + Math.random() * 1500);
  if (r && r.status === 429) {
    cooldownUntil = Math.max(cooldownUntil, Date.now() + waitMs);
    console.log('  429 rate limit: slowing down for ' + (waitMs / 1000).toFixed(1) + 's');
  }
  return waitMs;
}
// Returns the WAV bytes. Retries on rate limits and server errors; stops at once on 401/403.
export async function speak({ ref, voiceId, input, tries = 8 }) {
  const body = { model: process.env.VOXTRAL_MODEL || 'voxtral-mini-tts-3-0', input, response_format: 'wav' };
  if (voiceId) body.voice_id = voiceId;
  else {
    if (!refB64.has(ref)) refB64.set(ref, fs.readFileSync(ref).toString('base64'));
    body.ref_audio = refB64.get(ref);
  }
  for (let a = 1; ; a++) {
    await waitCooldown();
    calls.tts++;
    const r = await fetch('https://api.mistral.ai/v1/audio/speech', { method: 'POST', headers: { authorization: 'Bearer ' + mistralKey(), 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch((e) => ({ ok: false, status: 0, text: async () => String(e.message) }));
    if (r.ok) return Buffer.from((await r.json()).audio_data, 'base64');
    const m = r.status + ' ' + redact((await r.text()).slice(0, 400));
    if (a >= tries || [400, 401, 403, 404, 422].includes(r.status)) throw new Error(m);
    const waitMs = noteThrottle(r, a);
    await new Promise((s) => setTimeout(s, waitMs));
  }
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const a = process.argv.slice(2), byId = a[0] === '--voice-id', [src, out, input] = byId ? a.slice(1) : a;
  if (!input) { console.error('usage: voxtral.mjs <ref.wav> <out.wav> "<text>"   |   voxtral.mjs --voice-id <id> <out.wav> "<text>"'); process.exit(2); }
  try { fs.writeFileSync(out, await speak(byId ? { voiceId: src, input } : { ref: src, input }), { mode: 0o600 }); console.log(out, fs.statSync(out).size); }
  catch (e) { console.error(e.message); process.exit(1); }
}
