// Saved voice in the owner's Mistral account (kept there at the owner's request). The id is not a secret; the key is never printed.
// node presenter/voice/voxtral-voice.mjs create <sample.wav> "<name>" [retention days]   -> writes presenter/private/voice/voxtral-voice.json
// node presenter/voice/voxtral-voice.mjs get|delete <id>      node presenter/voice/voxtral-voice.mjs list
import fs from 'node:fs'; import path from 'node:path'; import { mistralKey, redact } from './voxtral.mjs';
const here = path.dirname(new URL(import.meta.url).pathname), [cmd, a, b, c] = process.argv.slice(2), api = 'https://api.mistral.ai/v1/audio/voices';
const call = async (method, url, body) => { const r = await fetch(url, { method, headers: { authorization: 'Bearer ' + mistralKey(), 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); const t = await r.text(); if (!r.ok) { console.error(r.status, redact(t.slice(0, 400))); process.exit(1); } return JSON.parse(t); };
const show = (v) => { const { user_id, ...rest } = v; return rest; };   // the account id stays out of files and logs
if (cmd === 'create') {
  const v = await call('POST', api, { name: b, sample_audio: fs.readFileSync(a).toString('base64'), sample_filename: path.basename(a), languages: ['fr'], gender: 'male', retention_notice: +(c || 365), description: 'Speaker\'s own voice, cloned at his request for the /dev/mtl 2026 keynote narration. Private.' });
  const f = path.join(here, '../private/voice/voxtral-voice.json'); fs.writeFileSync(f, JSON.stringify({ ...show(v), sample: path.relative(path.join(here, '..'), path.resolve(a)), model: 'voxtral-mini-tts-3-0' }, null, 1), { mode: 0o600 }); console.log(JSON.stringify(show(v)));
} else if (cmd === 'get') console.log(JSON.stringify(show(await call('GET', api + '/' + a))));
else if (cmd === 'delete') console.log(JSON.stringify(show(await call('DELETE', api + '/' + a))));
else if (cmd === 'list') console.log(JSON.stringify((await call('GET', 'https://api.mistral.ai/v2/audio/voices?type=custom')).data.map(show)));
else { console.error('usage: voxtral-voice.mjs create <sample.wav> "<name>" [retention days] | get <id> | delete <id> | list'); process.exit(2); }
