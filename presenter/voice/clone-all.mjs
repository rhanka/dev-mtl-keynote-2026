// First pass of the narration in the speaker's cloned voice (Mistral Voxtral, one-off reference, nothing saved on their side).
// node presenter/voice/clone-all.mjs [fr|en] [ref.wav | --voice-id <id>]   ->  presenter/private/voice/<lang>/<file>.syn.t0.wav (synthetic take 0: any real take of his wins)
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..');
const lang = process.argv[2] || 'fr', vi = process.argv.indexOf('--voice-id'), voice = vi > 0 ? ['--voice-id', process.argv[vi + 1]] : [process.argv[3] || path.join(P, 'private/voice/work/ref-fr-24s.wav')];
const takes = JSON.parse(fs.readFileSync(path.join(P, 'dist/narration-takes.json'), 'utf8')).takes;
const out = path.join(P, 'private/voice', lang); fs.mkdirSync(out, { recursive: true });
let done = 0;
for (const t of takes) {
  const f = path.join(out, t.file[lang] + '.syn.t0.wav'); if (fs.existsSync(f)) { done++; continue; }
  for (let a = 1; a <= 3; a++) {
    try { execFileSync('node', [path.join(here, 'voxtral.mjs'), ...voice, f, t[lang]], { stdio: ['ignore', 'pipe', 'pipe'] }); break; }
    catch (e) { const m = String(e.stderr || e.message).slice(0, 200); console.error(t.id, 'attempt', a, m); if (/^(401|403)/.test(m) || a === 3) process.exit(1); execFileSync('sleep', [String(5 * a)]); }
  }
  done++; console.log(done + '/' + takes.length, t.id);
}
console.log('done', done, 'chapters ->', out);
