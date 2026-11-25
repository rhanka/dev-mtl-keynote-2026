// Narration v2 in the speaker's cloned voice: fewer hesitations, checked chapter by chapter.
// For each chapter: generate (Voxtral TTS), transcribe (Voxtral STT), count hesitations and compare the words to the script;
// retry up to --tries times and keep the best candidate. Then (--timbre) compare every chapter to the median voice and redo the outliers.
// node presenter/voice/clone-v2.mjs --out <dir> (--ref <wav> | --voice-id <id>) [--lang fr|en] [--mode chapter|sentence] [--tag "[emotion=confident]"]
//        [--only id,id] [--tries 3] [--raw] [--timbre] [--jobs 3] [--max-chars 450] [--redo] [--takes <narration-takes.json>]
// --max-chars: a long chapter is sent as several requests cut at sentence ends (long requests sometimes garble their last words).
// --redo: add --tries new candidates to the chapters of --only, then pick again among all candidates.
// Output: <dir>/<file>.syn.t0.wav (levelled to -18 LUFS, <= 3 dB across chapter boundaries), <dir>/cand/ (all candidates + transcripts), <dir>/report.json
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { speak, calls } from './voxtral.mjs'; import { transcribe } from './stt.mjs'; import { hesitations, norm } from './hesit.mjs';
import { measure, dist } from './measure.mjs'; import { level, applySet } from './level.mjs'; import { speakFor, numberFor } from './speak-text.mjs'; import { continuity } from './continuity.mjs';
const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..'), A = process.argv.slice(2);
const arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : true); };
const out = path.resolve(arg('out')), ref = arg('ref'), voiceId = arg('voice-id'), mode = arg('mode', 'chapter'), tag = arg('tag', ''), tries = +arg('tries', 3), jobs = +arg('jobs', 3);
const lang = arg('lang', 'fr'), speakText = speakFor(lang), frNumber = numberFor(lang);
const only = arg('only') ? String(arg('only')).split(',') : null, raw = !!arg('raw'), maxChars = +arg('max-chars', 0), redo = !!arg('redo'), PAUSE = 0.4, TARGET = -18;
if (!arg('out') || (!ref && !voiceId)) { console.error('usage: clone-v2.mjs --out <dir> (--ref <wav> | --voice-id <id>) [--mode chapter|sentence] [--tag ..] [--only ..] [--tries 3] [--timbre]'); process.exit(2); }
const cand = path.join(out, 'cand'); fs.mkdirSync(cand, { recursive: true, mode: 0o700 });
// --takes: the narration-takes.json of a fresh presenter build (default presenter/dist/, which lags behind script.json until it is rebuilt)
const allTakes = JSON.parse(fs.readFileSync(path.resolve(arg('takes', path.join(P, 'dist/narration-takes.json'))), 'utf8')).takes, takes = allTakes.filter((t) => !only || only.includes(t.id));
const repFile = path.join(out, 'report.json'), report = fs.existsSync(repFile) ? JSON.parse(fs.readFileSync(repFile, 'utf8')) : { chapters: {} };
const prep = (s) => tag + (raw ? s : speakText(s));
const words = (s) => norm(s.replace(/\d+/g, (d) => (d.length < 7 ? frNumber(+d) : d))).split(' ').filter(Boolean);
function wer(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length] / Math.max(1, a.length); }
async function synth(t, file) {
  const units = mode === 'sentence' ? t.sentences[lang] : maxChars ? t.sentences[lang].reduce((a, x) => { if (a.length && (a[a.length - 1] + ' ' + x).length <= maxChars) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []) : [t.sentences[lang].join(' ')];
  if (units.length === 1) { fs.writeFileSync(file, await speak({ ref, voiceId, input: prep(t.sentences[lang].join(' ')) }), { mode: 0o600 }); return; }
  const parts = []; let i = 0;
  for (const s of units) { const p = file.replace(/\.wav$/, '.s' + i++ + '.wav'); fs.writeFileSync(p, await speak({ ref, voiceId, input: prep(s) }), { mode: 0o600 }); parts.push(p); }
  const fc = parts.map((_, k) => `[${k}:a]silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=${k < parts.length - 1 ? PAUSE : 0.1}[a${k}]`).join(';') + ';' + parts.map((_, k) => `[a${k}]`).join('') + `concat=n=${parts.length}:v=0:a=1`;
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...parts.flatMap((p) => ['-i', p]), '-filter_complex', fc, '-ar', '24000', '-ac', '1', file]); for (const p of parts) fs.unlinkSync(p);
}
async function candidate(t, k) {
  const base = t.file[lang] + '.c' + k, wav = path.join(cand, base + '.wav'), js = path.join(cand, base + '.json');
  if (!fs.existsSync(wav)) await synth(t, wav);
  const stt = fs.existsSync(js) ? JSON.parse(fs.readFileSync(js, 'utf8')) : await transcribe(wav, { language: lang }); fs.writeFileSync(js, JSON.stringify(stt), { mode: 0o600 });
  const h = hesitations(wav, stt), m = measure(wav), w = wer(words(speakText(t.sentences[lang].join(' '))), words(stt.text));
  const ct = t.sentences[lang].length > 1 ? continuity(wav, { id: t.id, lang, sents: t.sentences[lang], stt }) : { maxLufs: 0, p90Lufs: 0, maxSt: 0, p90St: 0, score: 0 };
  return { k, wav, filled: h.filled, longpause: h.longpause, stretched: h.stretched, repeat: h.repeat, hes: h.total, steady: h.steady, wer: +w.toFixed(3), sec: m.sec, f0Median: m.f0Median, pitchRangeSt: m.pitchRangeSt, pitchSdSt: m.pitchSdSt, energySdDb: m.energySdDb, lra: m.lra, maxLufsJump: ct.maxLufs, p90LufsJump: ct.p90Lufs, maxStJump: ct.maxSt, p90StJump: ct.p90St, cont: ct.score, mfcc: m.mfcc, text: stt.text, score: +(h.total * 10 + h.steady * 3 + w * 100 + ct.score * 4).toFixed(2) };
}
function backfillContinuity(t, c) {
  if (c.cont != null || !c.wav || !fs.existsSync(c.wav)) return;
  const ct = t.sentences[lang].length > 1 ? continuity(c.wav, { id: t.id, lang, sents: t.sentences[lang] }) : { maxLufs: 0, p90Lufs: 0, maxSt: 0, p90St: 0, score: 0 };
  Object.assign(c, { maxLufsJump: ct.maxLufs, p90LufsJump: ct.p90Lufs, maxStJump: ct.maxSt, p90StJump: ct.p90St, cont: ct.score, score: +(c.hes * 10 + c.steady * 3 + c.wer * 100 + ct.score * 4).toFixed(2) });
}
function install(t, c) { // slow EBU R128 levelling to -18 LUFS (preserves intra-chapter expression and exact sample count)
  const opts = c.maxLufsJump > 5 ? { midRatio: 0.75, maxDownSlope: 1.8 } : {};
  level(c.wav, path.join(out, t.file[lang] + '.syn.t0.wav'), { opts });
}
// A request sometimes stops before its last words: the candidate must end (and start) on the script's words.
const edges = (t, c) => { const a = words(speakText(t.sentences[lang].join(' '))), b = words(c.text || ''); return a.slice(-2).join(' ') === b.slice(-2).join(' ') && a[1] === b[1]; };
const rank = (t, c) => c.score + (edges(t, c) ? 0 : 100) + ((c.maxStJump > 3.5) ? 40 : 0);
const save = () => fs.writeFileSync(repFile, JSON.stringify(report, null, 1), { mode: 0o600 });
async function chapter(t) {
  const r = report.chapters[t.id] = report.chapters[t.id] || { cands: [] };
  for (const c of r.cands) backfillContinuity(t, c);
  for (let k = r.cands.length, end = redo ? k + tries : tries, n0 = k; k < end; k++) {
    if (!arg('all-tries') && r.cands.slice(redo ? n0 : 0).some((c) => c.hes === 0 && c.steady === 0 && c.wer <= 0.08 && (c.cont ?? 0) <= 5 && edges(t, c))) break;
    try { r.cands.push(await candidate(t, k)); } catch (e) { console.error(t.id, 'candidate', k, e.message); if (/^(401|403)/.test(e.message)) process.exit(1); break; }
  }
  if (!r.cands.length) return; const best = [...r.cands].sort((a, b) => rank(t, a) - rank(t, b))[0]; r.pick = best.k; r.edgesOk = edges(t, best); install(t, best); save();
  console.log(t.id.padEnd(22), 'cands', r.cands.length, 'pick c' + best.k, 'hes', best.hes, '(filled ' + best.filled + ')', 'steady', best.steady, 'wer', best.wer, 'cont', best.cont, '(dLU ' + best.maxLufsJump + ', dSt ' + best.maxStJump + ')', best.sec + 's', r.edgesOk ? '' : 'EDGE MISMATCH');
}
const pool = async (items, fn) => { const q = [...items]; await Promise.all(Array.from({ length: jobs }, async () => { while (q.length) await fn(q.shift()); })); };
await pool(takes, chapter);
if (arg('timbre')) { // voice consistency: mean cepstrum and median pitch of each chapter against the median of all chapters
  const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  for (let pass = 0; pass < 2; pass++) {
    const picks = allTakes.filter((t) => report.chapters[t.id] && report.chapters[t.id].cands.length).map((t) => ({ t, r: report.chapters[t.id], c: report.chapters[t.id].cands.find((c) => c.k === report.chapters[t.id].pick) }));   // median of the whole set, also when only some chapters are redone
    const med = picks[0].c.mfcc.map((_, i) => median(picks.map((p) => p.c.mfcc[i]))), f0 = median(picks.map((p) => p.c.f0Median));
    const d = (c) => ({ timbre: +dist(c.mfcc, med).toFixed(2), pitchSt: +(12 * Math.log2(c.f0Median / f0)).toFixed(2) });
    for (const p of picks) Object.assign(p.r, d(p.c));
    const ds = picks.map((p) => p.r.timbre), m = median(ds), mad = median(ds.map((v) => Math.abs(v - m))) || 1, lim = m + 3.5 * mad;
    report.timbre = { median: +m.toFixed(2), mad: +mad.toFixed(2), limit: +lim.toFixed(2), f0Median: f0 };
    const bad = picks.filter((p) => (!only || only.includes(p.t.id)) && (p.r.timbre > lim || Math.abs(p.r.pitchSt) > 2)); console.log('timbre pass', pass, 'median', m.toFixed(2), 'limit', lim.toFixed(2), 'outliers', bad.map((p) => p.t.id + ' ' + p.r.timbre + '/' + p.r.pitchSt + 'st').join(', ') || 'none');
    if (!bad.length || pass) { save(); break; }
    await pool(bad, async ({ t, r }) => { r.timbreRedo = true; const fits = (c) => { const x = d(c); return x.timbre <= lim && Math.abs(x.pitchSt) <= 2; }, low = Math.min(...r.cands.map((c) => rank(t, c)));
      // an existing candidate that fits the median voice and is about as clean is taken first; new requests only when there is none
      for (let k = r.cands.length, n = 0; n < 3 && !r.cands.some((c) => fits(c) && rank(t, c) <= low + 12); k++, n++) { try { r.cands.push(await candidate(t, k)); } catch (e) { console.error(t.id, e.message); break; } }
      const ok = (c) => { const x = d(c); return x.timbre <= lim && Math.abs(x.pitchSt) <= 2; };
      const best = [...r.cands].sort((a, b) => (ok(b) - ok(a)) || (rank(t, a) + d(a).timbre) - (rank(t, b) + d(b).timbre))[0]; r.pick = best.k; r.edgesOk = edges(t, best); install(t, best); });
    save();
  }
}
const picks = takes.map((t) => report.chapters[t.id]).filter((r) => r && r.cands.length).map((r) => r.cands.find((c) => c.k === r.pick));
const sum = (k) => picks.reduce((s, c) => s + c[k], 0), avg = (k) => +(sum(k) / picks.length).toFixed(2);
report.total = { chapters: picks.length, filled: sum('filled'), longpause: sum('longpause'), stretched: sum('stretched'), repeat: sum('repeat'), hes: sum('hes'), steady: sum('steady'), sec: +sum('sec').toFixed(1), wer: avg('wer'), pitchRangeSt: avg('pitchRangeSt'), pitchSdSt: avg('pitchSdSt'), energySdDb: avg('energySdDb'), lra: avg('lra') };
report.settings = { lang, mode, tag, ref: ref ? path.relative(P, path.resolve(ref)) : null, voiceId: voiceId || null, tries, raw }; save();
applySet(lang, out, { settleOnly: true });
console.log('TOTAL', JSON.stringify(report.total), 'api calls this run', JSON.stringify(calls));
