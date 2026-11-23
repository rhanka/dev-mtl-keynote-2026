// One-off voice cloning test with Mistral Voxtral TTS. The reference is sent with each request; no voice is saved on their side.
// node presenter/voice/voxtral.mjs <ref.wav> <out.wav> "<text>"     Key: MISTRAL_API_KEY in the environment or in presenter/private/.env (never printed).
import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname), env = path.join(here, '../private/.env');
// Key: MISTRAL_API_KEY in the environment, else the first env file that defines it: MISTRAL_ENV_FILE, presenter/private/.env (never printed).
const fromFile = (p) => p && fs.existsSync(p) && (/^\s*(?:export\s+)?MISTRAL_API_KEY\s*=\s*["']?([^"'\s]+)/m.exec(fs.readFileSync(p, 'utf8')) || [])[1];
const key = process.env.MISTRAL_API_KEY || fromFile(process.env.MISTRAL_ENV_FILE) || fromFile(env);
if (!key) { console.error('MISTRAL_API_KEY missing: put it in presenter/private/.env'); process.exit(2); }
const [ref, out, input] = process.argv.slice(2); if (!input) { console.error('usage: voxtral.mjs <ref.wav> <out.wav> "<text>"'); process.exit(2); }
const r = await fetch('https://api.mistral.ai/v1/audio/speech', { method: 'POST', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: JSON.stringify({ model: process.env.VOXTRAL_MODEL || 'voxtral-mini-tts-3-0', input, ref_audio: fs.readFileSync(ref).toString('base64'), response_format: 'wav' }) });
if (!r.ok) { console.error(r.status, (await r.text()).slice(0, 400)); process.exit(1); }
const j = await r.json(); fs.writeFileSync(out, Buffer.from(j.audio_data, 'base64'), { mode: 0o600 }); console.log(out, fs.statSync(out).size);
