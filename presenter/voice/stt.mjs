// Transcribe audio with Mistral Voxtral (word timestamps) to measure hesitations. Key handling in voxtral.mjs (never printed).
// node presenter/voice/stt.mjs <out-dir> <audio>...   ->  <out-dir>/<basename>.json (cached: existing files are skipped)
import fs from 'node:fs'; import path from 'node:path';
import { mistralKey, redact, calls } from './voxtral.mjs';
export async function transcribe(file, { language = 'fr', granularity = 'word' } = {}) {
  const fd = new FormData();
  fd.append('model', process.env.VOXTRAL_STT_MODEL || 'voxtral-mini-latest');
  fd.append('language', language); fd.append('timestamp_granularities', granularity);
  fd.append('file', new Blob([fs.readFileSync(file)]), path.basename(file));
  for (let a = 1; ; a++) {
    calls.stt++;
    const r = await fetch('https://api.mistral.ai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: 'Bearer ' + mistralKey() }, body: fd });
    if (r.ok) return r.json();
    const m = r.status + ' ' + redact((await r.text()).slice(0, 300));
    if (a >= 4 || r.status === 401 || r.status === 403 || r.status === 400 || r.status === 422) throw new Error(m);
    await new Promise((s) => setTimeout(s, 4000 * a));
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
