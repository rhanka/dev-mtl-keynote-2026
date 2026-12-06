// Prepares the speaker's media for the public site, once he has validated them (owner decision 2026-11-23: narration
// with his cloned voice, subtitles and the realistic avatar of the cinematic mode are published).
//   node tools/publish-media.mjs [--voice] [--avatar]      (both when neither is given)
//   --voice   presenter/published/: the presenter built with the chosen narration (presenter/voice/selected.json, read
//             from presenter/private/voice/<lang>-<set>), audio encoded to AAC 96 kb/s; the recording-studio file is left out.
//             The site build hosts it with PRESENTER=voice. The scenarios of presenter/scenarios/published.json go with it
//             (presenter/published/scenarios/<name>/: texts, and the takes of their changed chapters only).
//   --avatar  cinematic/dist/avatar.js: presenter/private/avatar/web/avatar-<name>.js (default real-v5), with its private
//             header replaced by the credits and the consent marker of the embedded glTF set to the given consent.
//             The site build loads it in the cinematic mode whenever the file exists.
// Inputs stay private (presenter/private is git-ignored); only these two outputs are committed.
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { ensurePublishedLevel } from '../presenter/voice/level.mjs';
const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const has = (n) => process.argv.includes('--' + n), arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const both = !has('voice') && !has('avatar');
const CONSENT = 'given by the speaker for publication on the keynote site, 2026-11-23';

if (both || has('voice')) {
  const out = path.join(root, 'presenter/published'), cat = path.join(root, 'site/deck-catalog.js');
  if (!fs.existsSync(cat)) { console.error('site/deck-catalog.js missing: run `npm run build` first (the presenter follows the deck order)'); process.exit(1); }
  fs.rmSync(out, { recursive: true, force: true });
  const r = spawnSync(process.execPath, [path.join(root, 'presenter/tools/build.mjs'), '--out', out, '--catalog', cat, '--audio', 'private', '--publish-voice', '--scenarios', 'published'], { stdio: 'inherit' }); // + the published scenarios (presenter/scenarios/published.json) in published/scenarios/<name>/
  if (r.status !== 0) process.exit(r.status || 1);
  fs.rmSync(path.join(out, 'narration-takes.json'), { force: true });
  ensurePublishedLevel(path.join(out, 'audio'));
  // a scenario ships only the takes made for its changed chapters; the others are the full-track files above
  if (fs.existsSync(path.join(out, 'scenarios'))) for (const s of fs.readdirSync(path.join(out, 'scenarios'))) { const d = path.join(out, 'scenarios', s, 'audio'); if (fs.existsSync(d)) { ensurePublishedLevel(d); console.log('voice: scenario', s, fs.readdirSync(d).length, 'own audio file(s)'); } else console.log('voice: scenario', s, 'reuses the full-track takes (no own take)'); }
  const n = fs.readdirSync(path.join(out, 'audio')).length, mb = fs.readdirSync(path.join(out, 'audio')).reduce((s, f) => s + fs.statSync(path.join(out, 'audio', f)).size, 0) / 1e6;
  console.log('voice: presenter/published/ with', n, 'audio files,', mb.toFixed(1), 'MB');
}

if (both || has('avatar')) {
  const name = arg('name', 'real-v5'), src = path.join(root, 'presenter/private/avatar/web/avatar-' + name + '.js'), out = path.join(root, 'cinematic/dist/avatar.js');
  if (!fs.existsSync(src)) { console.error('no avatar bundle at ' + path.relative(root, src)); process.exit(1); }
  let js = fs.readFileSync(src, 'utf8');
  const m = /var s="([A-Za-z0-9+/=]+)"/.exec(js); if (!m) { console.error('embedded glTF not found in ' + path.basename(src)); process.exit(1); }
  const glb = Buffer.from(m[1], 'base64'); if (glb.readUInt32LE(0) !== 0x46546C67) { console.error('embedded data is not a binary glTF'); process.exit(1); }
  // glTF 2.0 binary: 12-byte header, then the JSON chunk (length, type, padded with spaces), then the BIN chunk.
  const jl = glb.readUInt32LE(12), J = JSON.parse(glb.subarray(20, 20 + jl).toString('utf8')), rest = glb.subarray(20 + jl);
  J.asset = J.asset || {}; J.asset.extras = { ...(J.asset.extras || {}), consent: CONSENT };
  let jb = Buffer.from(JSON.stringify(J), 'utf8'); const pad = (4 - (jb.length % 4)) % 4; jb = Buffer.concat([jb, Buffer.alloc(pad, 0x20)]);
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546C67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + jb.length + rest.length, 8); head.writeUInt32LE(jb.length, 12); head.writeUInt32LE(0x4E4F534A, 16);
  const glb2 = Buffer.concat([head, jb, rest]);
  js = js.replace(m[0], () => 'var s="' + glb2.toString('base64') + '"').replace(/^\/\/[^\n]*\n/, () => '// Avatar of the speaker (Fabien Antoine) for the cinematic mode, published with his consent (2026-11-23). Body base: MakeHuman (CC0).\n'
    + '// Motion: CMU Graphics Lab Motion Capture Database, mocap.cs.cmu.edu (created with funding from NSF EIA-0196217). Lip and face\n'
    + '// curves: outputs of NVIDIA Audio2Face-3D v2.3 (Mark), NVIDIA Open Model License; the model itself is not distributed here.\n');
  fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, js);
  console.log('avatar:', path.relative(root, out), (fs.statSync(out).size / 1e6).toFixed(2), 'MB from', path.basename(src));
}
