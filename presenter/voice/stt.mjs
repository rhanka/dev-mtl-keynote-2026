// Transcribe audio with Mistral Voxtral (word timestamps) to measure hesitations. Key handling in voxtral.mjs (never printed).
// node presenter/voice/stt.mjs <out-dir> <audio>...   ->  <out-dir>/<basename>.json (cached: existing files are skipped)
import fs from 'node:fs'; import path from 'node:path';
import { mistralKey, redact, calls, waitCooldown, noteThrottle } from './voxtral.mjs';
export async function transcribe(file, { language = 'fr', granularity = 'word', tries = 8 } = {}) {
  const wavBytes = fs.readFileSync(file);
  for (let a = 1; ; a++) {
    await waitCooldown();
    const fd = new FormData();
    fd.append('model', process.env.VOXTRAL_STT_MODEL || 'voxtral-mini-latest');
    fd.append('language', language); fd.append('timestamp_granularities', granularity);
    fd.append('file', new Blob([wavBytes]), path.basename(file));
    calls.stt++;
    const r = await fetch('https://api.mistral.ai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + mistralKey() }, body: fd }).catch((e) => ({ ok: false, status: 0, text: async () => String(e.message) }));
    if (r.ok) return r.json();
    const m = r.status + ' ' + redact((await r.text()).slice(0, 300));
    if (a >= tries || [400, 401, 403, 404, 422].includes(r.status)) throw new Error(m);
    const waitMs = noteThrottle(r, a);
    await new Promise((s) => setTimeout(s, waitMs));
  }
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const [out, ...files] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  let calls = 0;
  for (const f of files) {
    const o = path.join(out, path.basename(f).replace(/\.(wav|m4a)$/, '') + '.json'); if (fs.existsSync(o)) continue;
    const j = await transcribe(f); calls++; fs.writeFileSync(o, JSON.stringify(j), { mode: 0o600 });
  }
  console.log('transcribed', calls, 'of', files.length, '->', out);
}
