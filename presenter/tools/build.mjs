// Builds the presenter:  node presenter/tools/build.mjs [--out dir] [--audio none|test|private] [--publish-voice]
//   presenter.js (timing + avatar + player), presenter.css, script-data.js, vtt/, tracks/, timing.json,
//   narration-takes.json (one entry per chapter for the recording studio), click-track.json, audio/ (if any).
// Node >= 22 and ffmpeg/ffprobe only. Nothing is fetched, nothing leaves the machine.
//   --audio none     (default) no sound: the autopilot runs on its clock
//   --audio test     synthetic test voice (ffmpeg flite filter, a stock English voice) for a few chapters, labelled as a test
//   --audio private  the speaker's recordings from presenter/private/voice/<lang>/ (see kit-enregistrement.md).
//                    Refused into presenter/dist unless --publish-voice is given: dist/ is what gets published.
//   --voice-dir dir  with --audio private: read the takes from this folder instead (e.g. presenter/private/voice/fr-v2; {lang} is replaced by fr or en)
//   --scenario name  build another scenario (tools/scenarios.mjs) into --out: script-data.js, vtt/, tracks/ and its own takes only;
//                    unchanged chapters reuse the audio of the full-track build given by --base-data <its script-data.js>
//   --scenarios x    after the build, also build these scenarios into <out>/scenarios/<name>/ and write <out>/scenario.js:
//                    all | published | none | a,b   (default: all into presenter/private/, none elsewhere)
//   --align-report f write the alignment measures (per chapter and language: source, sentence starts before / after) to this JSON file
// Sentence windows and cue words of a recording come from the word times of its transcript when there is one (tools/align.mjs);
// otherwise from the pauses of the audio. The build prints which chapters fell back.
import fs from 'node:fs'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { createRequire } from 'node:module'; import crypto from 'node:crypto';
const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..'), root = path.join(P, '..');
const T = createRequire(import.meta.url)(path.join(P, 'src/timing.js'));
import * as AL from './align.mjs'; import * as SCN from './scenarios.mjs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true; };
const out = path.resolve(arg('out', path.join(P, 'dist'))), audioMode = arg('audio', 'none'), testChapters = String(arg('test-chapters', 'bio/1994,bio/2002,usine/y22')).split(',');
if (audioMode === 'private' && out === path.join(P, 'dist') && !arg('publish-voice', false)) { console.error('Refused: --audio private into presenter/dist would publish the voice. Use --out presenter/private/build (or another private folder), or add --publish-voice once the speaker has validated the files.'); process.exit(2); }
const scenario = arg('scenario', false) && arg('scenario') !== SCN.FULL ? String(arg('scenario')) : null;
const SC = scenario ? SCN.read(scenario) : JSON.parse(fs.readFileSync(path.resolve(arg('script', path.join(P, 'script.json'))), 'utf8')); let bad = 0; /* --script presenter/script-11min.json builds the short narration */ const warn = (m) => { console.log('WARN', m); }; const fail = (m) => { console.log('FAIL', m); bad++; };

// ---------- scenario: chapters left out, and the full-track build whose takes are reused ----------
const BASE = scenario ? SCN.read(SCN.FULL) : null, DROP = scenario ? SCN.dropped(SC, BASE) : [], baseById = BASE ? Object.fromEntries(BASE.chapters.map((c) => [c.id, c])) : {}, REDO = [];
if (scenario) SC.chapters = SC.chapters.filter((c) => !DROP.includes(c.id));
let baseAudio = {}; if (scenario) { const bf = path.resolve(String(arg('base-data', path.join(out, '../../script-data.js')))); try { const w = {}; new Function('window', fs.readFileSync(bf, 'utf8'))(w); baseAudio = Object.fromEntries(w.PRESENTER_SCRIPT.chapters.map((c) => [c.id, c.audio || {}])); } catch (e) { console.log('WARN no full-track build at ' + bf + ': no take is reused'); } }
const sameAs = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);

// ---------- checks ----------
const seen = new Set(), BANNED = new RegExp(String.fromCharCode(104, 111, 110, 110) + "[\\u00eae]te", "i"); // owner rule: one French word family is not used anywhere
for (const c of SC.chapters) {
  if (seen.has(c.id)) fail('duplicate chapter ' + c.id); seen.add(c.id);
  if ((c.fr || []).length !== (c.en || []).length) fail(c.id + ': fr has ' + (c.fr || []).length + ' sentences, en has ' + (c.en || []).length);
  for (const l of ['fr', 'en']) for (const s of c[l] || []) { if (T.blocks(s).some((b) => !T.fits(b))) warn(c.id + ' ' + l + ': a subtitle block does not fit ' + T.LINES + ' lines of ' + T.LINE + ' characters'); if (BANNED.test(s)) fail(c.id + ': banned word'); }
}
const cueWord = (q, lang) => (q.word == null ? null : typeof q.word === 'string' ? q.word : q.word[lang] || null), cueSent = (q) => { const m = /^s(\d+)/.exec(String(q.at)); return m ? +m[1] : -1; };
for (const c of SC.chapters) for (const q of c.cues || []) if (q.word != null) for (const l of ['fr', 'en']) { const w = cueWord(q, l), i = cueSent(q), s = T.sentences(c, l)[i]; if (!w) fail(c.id + ': cue at ' + q.at + ' has no word for ' + l); else if (s == null) fail(c.id + ': cue word "' + w + '" needs at = s<i>'); else if (!AL.hasWord(s, w, l)) fail(c.id + ' ' + l + ': cue word "' + w + '" is not in sentence ' + i); else if (T.wordShare(s, w) == null) fail(c.id + ' ' + l + ': cue word "' + w + '" not found by the player in sentence ' + i); }
// ---------- deck order (deck-data.js + catalog, when present) ----------
const win = {}; let D = null, CAT = null;
try { new Function('window', fs.readFileSync(path.join(root, 'deck/deck-data.js'), 'utf8'))(win); D = win.DECK; } catch (e) { warn('deck/deck-data.js not read: script order used'); }
const catFile = arg('catalog', path.join(root, 'site/deck-catalog.js'));
try { new Function('window', fs.readFileSync(catFile, 'utf8'))(win); CAT = win.DECK_CATALOG; } catch (e) { warn('no deck catalog at ' + catFile + ': script order used'); }
let orderAll = SC.chapters.map((c) => c.id), views = null;
if (D && CAT) {
  orderAll = []; views = [];
  for (const s of D.order) { if (!CAT[s]) continue; const seq = CAT[s].sequence, rest = CAT[s].views.filter((v) => !seq.includes(v)); seq.forEach((v) => { orderAll.push(s + '/' + v); views.push({ s, v, on: true }); }); rest.forEach((v) => views.push({ s, v, on: false })); }
  if (DROP.length) { orderAll = orderAll.filter((k) => !DROP.includes(k)); views.forEach((it) => { if (DROP.includes(it.s + '/' + it.v)) it.on = false; }); }
  for (const k of orderAll) if (!seen.has(k)) warn('chapter without narration: ' + k);
  for (const c of SC.chapters) if (!orderAll.includes(c.id)) warn('narration for a chapter that is not in the default order: ' + c.id);
}
const byId = Object.fromEntries(SC.chapters.map((c) => [c.id, c])), chap = (k) => byId[k] || { id: k, fr: [], en: [] };

// ---------- audio ----------
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(path.join(out, 'vtt'), { recursive: true }); fs.mkdirSync(path.join(out, 'tracks'), { recursive: true });
const run = (cmd, args, opt) => spawnSync(cmd, args, { maxBuffer: 1 << 30, ...opt });
const probe = (f) => +String(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout).trim();
function analyse(file, sents, lang, id) {
  const r = run('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '16000', '-f', 's16le', '-']); if (r.status !== 0) throw new Error('ffmpeg cannot read ' + file);
  const pcm = new Int16Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 1), N = 640, fps = 25, n = Math.floor(pcm.length / N), rms = new Float32Array(n), zc = new Float32Array(n);
  for (let f = 0; f < n; f++) { let s = 0, z = 0; for (let i = f * N; i < f * N + N; i++) { const v = pcm[i] / 32768; s += v * v; if (i > f * N && (pcm[i] >= 0) !== (pcm[i - 1] >= 0)) z++; } rms[f] = Math.sqrt(s / N); zc[f] = z / N; }
  const sorted = Float32Array.from(rms).sort(), p95 = sorted[Math.floor(n * 0.95)] || 1e-6, floor = sorted[Math.floor(n * 0.05)] || 0, thr = Math.max(p95 * 0.07, floor * 2.5);
  let o = '', w = ''; const sil = [];
  for (let f = 0; f < n; f++) { const op = rms[f] < thr ? 0 : Math.min(1, Math.pow(rms[f] / p95, 0.6)); sil.push(op === 0); o += String(Math.round(op * 9)); w += String(Math.round(Math.max(0, Math.min(1, 1 - (zc[f] - 0.04) / 0.2)) * 9)); }
  // pauses of at least 0.24 s
  const pauses = []; let a = -1; for (let f = 0; f <= n; f++) { if (f < n && sil[f]) { if (a < 0) a = f; } else if (a >= 0) { if (f - a >= 6) pauses.push([a / fps, f / fps]); a = -1; } }
  const dur = pcm.length / 16000, first = sil.indexOf(false) / fps, last = (sil.lastIndexOf(false) + 1) / fps, inner = pauses.filter((p) => p[0] > first && p[1] < last);
  // sentence boundaries: estimated share of the speech span, snapped to the nearest real pause
  const est = sents.map((s) => T.say(s, lang) + T.GAP), sum = est.reduce((x, y) => x + y, 0); let acc = 0, snapped = 0; const cuts = [], used = new Set();
  for (let i = 0; i < sents.length - 1; i++) { acc += est[i]; const guess = first + (last - first) * acc / sum; let best = -1; inner.forEach((p, k) => { const c = (p[0] + p[1]) / 2; if (!used.has(k) && Math.abs(c - guess) < 2.5 && (best < 0 || Math.abs(c - guess) < Math.abs((inner[best][0] + inner[best][1]) / 2 - guess))) best = k; }); if (best >= 0) { used.add(best); cuts.push(inner[best]); snapped++; } else cuts.push([guess - 0.1, guess + 0.1]); }
  cuts.sort((x, y) => x[0] - y[0]);
  const pauseSegs = sents.map((_, i) => [+(i ? cuts[i - 1][1] : first).toFixed(2), +(i < sents.length - 1 ? cuts[i][0] : last).toFixed(2)]);
  // word times of the transcript, when the take has one: each sentence starts on its first word and ends on its last
  const tr = AL.findTranscript(file, id, lang); let al = null, why = 'no transcript';
  if (tr) { if (tr.audio && Math.abs(probe(tr.audio) - dur) > 0.05) why = 'the transcript is of another audio (durations differ)'; else if (tr.segments[tr.segments.length - 1].end > dur + 0.5) why = 'the transcript runs past the audio'; else { al = AL.align(sents, tr.segments, lang); if (!al.ok) { why = 'the transcript is too far from the script (' + Math.round(al.ratio * 100) + ' % of the letters found)'; al = null; } } }
  let segs = pauseSegs; const A = { source: al ? 'transcript' : 'pause', why: al ? null : why, sentences: sents.length };
  if (al) {
    segs = pauseSegs.map((p, i) => (al.sents[i].s == null ? p.slice() : [al.sents[i].s, al.sents[i].e]));
    for (let i = 0; i < segs.length; i++) { if (i) { segs[i][0] = Math.max(segs[i][0], segs[i - 1][0] + 0.05); segs[i - 1][1] = Math.min(segs[i - 1][1], segs[i][0]); } segs[i][1] = Math.max(segs[i][1], segs[i][0] + 0.05); }
    segs = segs.map((g) => [+g[0].toFixed(2), +Math.min(g[1], dur).toFixed(2)]);
    const ref = al.sents.map((x) => x.s), err = (list) => list.map((g, i) => (ref[i] == null ? null : +(g[0] - ref[i]).toFixed(2))), mx = (e) => e.reduce((x, y) => (y == null ? x : Math.max(x, Math.abs(y))), 0);
    A.ratio = al.ratio; A.transcript = path.relative(P, tr.file); A.before = err(pauseSegs); A.after = err(segs); A.maxBefore = mx(A.before); A.maxAfter = mx(A.after); A.worst = A.before.reduce((k, y, i) => (y != null && (k < 0 || Math.abs(y) > Math.abs(A.before[k])) ? i : k), -1);
    A.unplaced = al.sents.map((x, i) => (x.s == null ? i : -1)).filter((i) => i >= 0); A.approx = al.sents.map((x, i) => (x.s != null && !x.exact ? i : -1)).filter((i) => i >= 0);
    // independent check of the word times: distance from each sentence start to the nearest end of a pause in the audio
    const ends = [first, ...pauses.map((p) => p[1])]; A.onset = ref.map((s) => (s == null ? null : +ends.reduce((b, e) => (Math.abs(e - s) < Math.abs(b) ? e - s : b), 99).toFixed(2)));
  }
  return { dur: +dur.toFixed(2), segs, lip: { fps, o, w }, snapped, cuts: sents.length - 1, peak: Math.max(...rms), align: A, wordTime: al ? al.wordTime : null };
}
function selectedVoiceDir(lang) { // presenter/voice/selected.json names the chosen set; falls back to private/voice/<lang>
  let set = null; try { set = JSON.parse(fs.readFileSync(path.join(P, 'voice/selected.json'), 'utf8'))[lang]; } catch { set = null; }
  const d = set ? path.join(P, 'private/voice', lang + '-' + set) : null; return d && fs.existsSync(d) ? d : path.join(P, 'private/voice', lang);
}
function findPrivate(id, lang, own) { // highest take wins: <slide>-<view>.<lang>[.syn].t<N>.<ext>
  const dir = own ? own : arg('voice-dir', false) ? path.resolve(String(arg('voice-dir')).replace('{lang}', lang)) : selectedVoiceDir(lang); if (!fs.existsSync(dir)) return null; const base = id.replace('/', '-') + '.' + lang;
  const c = fs.readdirSync(dir).filter((f) => f.startsWith(base + '.') && /\.(wav|flac|m4a|mp3|ogg|opus)$/i.test(f)).map((f) => ({ f, t: +(/\.t(\d+)\./.exec(f) || [0, 0])[1] })).sort((x, y) => y.t - x.t)[0];
  return c ? { file: path.join(dir, c.f), kind: /\.syn\./.test(c.f) ? 'synthetic' : 'recorded' } : null;
}
function testVoice(id, lang, sents) { // stock flite voice reading the text; French text is read with English rules: a timing signal, not French speech
  const tmp = path.join(out, 'audio', '.t.txt'), wav = path.join(out, 'audio', id.replace('/', '-') + '.' + lang + '.test.wav'); fs.mkdirSync(path.dirname(wav), { recursive: true });
  fs.writeFileSync(tmp, sents.map((s) => s.replace(/[«»:'’]/g, ' ').replace(/[;—–]/g, ',')).join('\n\n'));
  const r = run('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'flite=textfile=' + tmp + ':voice=slt', '-ar', '22050', wav]); fs.rmSync(tmp, { force: true }); if (r.status !== 0) { warn('flite test voice unavailable: ' + String(r.stderr).slice(0, 120)); return null; }
  return { file: wav, kind: 'test', temp: true };
}
let nAudio = 0; const ALIGN = {};
if (audioMode !== 'none' || scenario) for (const c of SC.chapters) for (const lang of ['fr', 'en']) { // a scenario reuses the takes of the full-track build whatever the mode
  const sents = T.sentences(c, lang); if (!sents.length) continue;
  if (c.retake) { if (lang === 'fr') warn(c.id + ': retake flag, the voice take is left out (text changed after the take)'); continue; }
  let src = null;
  if (scenario) { // its own take if there is one; else the full-track take when the text is the same; else no sound (voice to make)
    src = audioMode === 'private' ? findPrivate(c.id, lang, SCN.voiceDir(scenario, lang)) : null;
    if (!src) { const b = baseById[c.id], au = (baseAudio[c.id] || {})[lang];
      if (!b || !sameAs(sents, T.sentences(b, lang))) { REDO.push(c.id + ' ' + lang); console.log('REDO ' + c.id + ' ' + lang); }
      else if (au) { const cp = { ...au }; if (!sameAs(c.cues, b.cues)) delete cp.cueAt; (c.audio = c.audio || {})[lang] = cp; nAudio++; }
      continue; }
  } else src = audioMode === 'private' ? findPrivate(c.id, lang) : testChapters.includes(c.id) ? testVoice(c.id, lang, sents) : null;
  if (!src) continue;
  const a = analyse(src.file, sents, lang, c.id), name = 'audio/' + c.id.replace('/', '-') + '.' + lang + (src.kind === 'recorded' ? '' : '.' + src.kind) + '.m4a';
  fs.mkdirSync(path.join(out, 'audio'), { recursive: true });
  const r = run('ffmpeg', ['-v', 'error', '-y', '-i', src.file, '-ac', '1', '-ar', '44100', '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-map_metadata', '-1', path.join(out, name)]); if (r.status !== 0) { fail('cannot encode ' + src.file); continue; }
  if (src.temp) fs.rmSync(src.file);
  (c.audio = c.audio || {})[lang] = { src: (scenario ? 'scenarios/' + scenario + '/' : '') + name, dur: a.dur, segs: a.segs, lip: a.lip, kind: src.kind, marks: a.align.source, v: crypto.createHash('sha256').update(fs.readFileSync(src.file)).digest('hex').slice(0, 8) }; nAudio++; /* v: version of the take, added to its URL by the player (a new take under the same file name must not play from a browser cache) */ (ALIGN[c.id] = ALIGN[c.id] || {})[lang] = a.align;
  // cue words: the time of the word in this take (the player subtracts the station lead); null = not found, the player estimates it
  if (a.wordTime && (c.cues || []).some((q) => q.word != null)) { c.audio[lang].cueAt = c.cues.map((q) => { if (q.word == null) return null; const t = a.wordTime(cueSent(q), cueWord(q, lang)); if (t == null) warn(c.id + ' ' + lang + ': cue word "' + cueWord(q, lang) + '" not found in the transcript: estimated inside its sentence'); return t == null ? null : +t.toFixed(2); }); }
  console.log('audio', c.id, lang, src.kind, a.dur + ' s', a.align.source === 'transcript' ? 'word times (' + Math.round(a.align.ratio * 100) + ' % of the letters), sentence starts: pause method was off by up to ' + a.align.maxBefore.toFixed(2) + ' s, now ' + a.align.maxAfter.toFixed(2) + ' s' : 'PAUSE METHOD (' + a.align.why + '), ' + a.snapped + '/' + a.cuts + ' sentence boundaries on a real pause', a.peak > 0.98 ? 'CLIPPING' : '');
  if (a.align.source === 'pause' && a.snapped < a.cuts) warn(c.id + ' ' + lang + ': ' + (a.cuts - a.snapped) + ' sentence boundaries estimated (no clear pause): check the subtitles of this chapter');
  if (a.align.source === 'transcript' && a.align.unplaced.length) warn(c.id + ' ' + lang + ': sentence(s) ' + a.align.unplaced.join(', ') + ' not found in the transcript: pause method for them');
}

// ---------- outputs ----------
const strip = (c) => { const o = { ...c }; delete o.check; return o; };
const data = { version: SC.version, status: SC.status, budget: SC.budget, defaults: SC.defaults, built: new Date().toISOString().slice(0, 10), chapters: SC.chapters.map(strip) };
if (scenario) { data.scenario = scenario; data.drop = DROP; }
fs.writeFileSync(path.join(out, 'script-data.js'), '// Generated by presenter/tools/build.mjs from presenter/' + (scenario ? 'scenarios/' + scenario + '.json' : 'script.json') + '. Do not edit.\nwindow.PRESENTER_SCRIPT = ' + JSON.stringify(data) + ';\n');
if (!scenario) { // a scenario folder holds its texts only: the player is the one of the full-track build
fs.writeFileSync(path.join(out, 'presenter.js'), ['timing.js', 'avatar.js', 'presenter.js'].map((f) => fs.readFileSync(path.join(P, 'src', f), 'utf8')).join('\n'));
if (path.resolve(out).startsWith(path.join(P, 'private') + path.sep)) fs.appendFileSync(path.join(out, 'presenter.js'), '\n' + fs.readFileSync(path.join(P, 'src/live-voice.js'), 'utf8')); // live voice: private (local) builds only, never presenter/dist nor site/
fs.copyFileSync(path.join(P, 'src/presenter.css'), path.join(out, 'presenter.css'));
for (const sf of ['sync.js', 'sync-remote.js', 'sync.css', 'remote-manifest.json']) if (fs.existsSync(path.join(P, 'src', sf))) fs.copyFileSync(path.join(P, 'src', sf), path.join(out, sf));
}
const list = (short) => orderAll.map(chap).filter((c) => !short || c.short !== false);
for (const v of ['fr', 'en']) for (const s of ['fr', 'en']) fs.writeFileSync(path.join(out, 'vtt', 'deck.voice-' + v + '.subs-' + s + '.vtt'), T.vtt(list(false), v, s) + '\n');
for (const c of SC.chapters) for (const lang of ['fr', 'en']) {
  const tl = T.chapter(c, lang), au = c.audio && c.audio[lang];
  const track = { version: 1, id: c.id.replace('/', '.'), lang, audio: au ? (scenario ? '../../../' : '../') + au.src : null, voice: au ? au.kind : null, duration: +tl.dur.toFixed(2), text: T.sentences(c, lang).join(' '),
    sentences: tl.segs.map((g, i) => ({ t: +g.s.toFixed(2), d: +(g.e - g.s).toFixed(2), text: T.sentences(c, lang)[i], i })), visemes: T.visemes(c, lang, tl), visemeSource: au ? 'text+marks' : 'text', mouth: au ? au.lip : null,
    cues: (c.cues || []).filter((q) => q.gesture || q.gaze || q.emotion).map((q) => { const t = T.cueTime(q, tl); return q.gesture ? { t: +t.toFixed(2), type: 'gesture', name: q.gesture, target: q.target } : q.gaze ? { t: +t.toFixed(2), type: 'gaze', target: q.gaze } : { t: +t.toFixed(2), type: 'emotion', name: q.emotion }; }) };
  fs.writeFileSync(path.join(out, 'tracks', track.id + '.' + lang + '.json'), JSON.stringify(track));
  if (au) fs.writeFileSync(path.join(out, 'vtt', track.id + '.voice-' + lang + '.subs-' + (lang === 'fr' ? 'en' : 'fr') + '.vtt'), T.vtt([c], lang, lang === 'fr' ? 'en' : 'fr') + '\n');
}
// ---------- narration takes: what to read, chapter by chapter, for the local recording studio ----------
// id, the French and English text, and the seconds the take should last at the script's pace (voice only, no tail).
// `file` is the name expected in presenter/private/voice/<lang>/, before the take number: <file>.t<N>.wav (kit-enregistrement.md).
const take = (c, i) => { const f = T.chapter(c, 'fr', { noAudio: true }), e = T.chapter(c, 'en', { noAudio: true }), base = c.id.replace('/', '-'); return { n: i + 1, id: c.id, slide: c.id.split('/')[0], file: { fr: base + '.fr', en: base + '.en' }, fr: T.sentences(c, 'fr').join(' '), en: T.sentences(c, 'en').join(' '), targetSec: +f.narr.toFixed(1), targetSecEn: +e.narr.toFixed(1), targetSecAt140: +T.chapter(c, 'fr', { noAudio: true, wpm: 140 }).narr.toFixed(1), words: { fr: T.sentences(c, 'fr').reduce((x, y) => x + T.words(y), 0), en: T.sentences(c, 'en').reduce((x, y) => x + T.words(y), 0) }, sentences: { fr: T.sentences(c, 'fr'), en: T.sentences(c, 'en') }, short: c.short !== false }; };
const takes = orderAll.map(chap).filter((c) => T.sentences(c, 'fr').length).map(take);
fs.writeFileSync(path.join(out, 'narration-takes.json'), JSON.stringify({ version: 1, status: SC.status, built: data.built, wpm: T.WPM, pauseSec: T.GAP, naming: 'presenter/private/voice/<lang>/<file>.t<N>.wav', targetSec: 'French voice at ' + T.WPM.fr + ' wpm with ' + T.GAP + ' s between sentences; targetSecAt140 = same text at 140 wpm; targetSecEn = English voice at ' + T.WPM.en + ' wpm', totalSec: { fr: +takes.reduce((s, k) => s + k.targetSec, 0).toFixed(1), frAt140: +takes.reduce((s, k) => s + k.targetSecAt140, 0).toFixed(1), en: +takes.reduce((s, k) => s + k.targetSecEn, 0).toFixed(1) }, takes }, null, 1) + '\n');
// ---------- click track of the default order: what advances the slides, when, tied to the text (see T.clicks) ----------
// The player recomputes it from the live running order (Presenter.clicks()); this file is the same thing for the default
// order, for reading and for other tools. gap = seconds planned for a slide change (exit picture of the deck + its hinge).
const gapSec = (a, b) => { const x = a.id.split('/')[0], y = b.id.split('/')[0]; return x === y ? 0 : ((D && D.slides[x] && D.slides[x].exitMs) || 0) / 1000 + 1.2; };
fs.writeFileSync(path.join(out, 'click-track.json'), JSON.stringify({ version: 1, status: SC.status, built: data.built, order: orderAll, note: 'seconds at speed 1, no recording; types: goto, send, freeze, release, next, slide, end (src/timing.js, T.clicks)', fr: T.clicks(list(false), 'fr', { noAudio: true, gap: gapSec }), en: T.clicks(list(false), 'en', { noAudio: true, gap: gapSec }) }, null, 1) + '\n');
// ---------- timing report ----------
const exit = (ids) => { let ms = 0; for (let i = 1; i < ids.length; i++) { const a = ids[i - 1].split('/')[0], b = ids[i].split('/')[0]; if (a !== b && D && D.slides[a]) ms += D.slides[a].exitMs || 0; } return ms / 1000; };
const total = (short, lang) => { const l = list(short); return l.reduce((s, c) => s + T.chapter(c, lang).dur, 0) + exit(l.map((c) => c.id)); };
const words = (short, lang) => list(short).reduce((s, c) => s + T.sentences(c, lang).reduce((x, y) => x + T.words(y), 0), 0);
const rep = { status: SC.status, budgetSec: SC.budget.talkMin * 60, qaSec: SC.budget.qaMin * 60, wpm: T.WPM, chapters: orderAll.length, full: {}, short: {}, perSlide: {}, cut: SC.chapters.filter((c) => c.short === false).map((c) => c.id), overflow: [] };
rep.pace = { note: 'French narration at the two ends of the natural range, pauses and slide transitions included', fr130: Math.round(total(false, 'fr')), fr140: Math.round(list(false).reduce((s, c) => s + T.chapter(c, 'fr', { wpm: 140 }).dur, 0) + exit(list(false).map((c) => c.id))) };
for (const lang of ['fr', 'en']) { rep.full[lang] = { sec: Math.round(total(false, lang)), words: words(false, lang) }; rep.short[lang] = { sec: Math.round(total(true, lang)), words: words(true, lang) }; }
for (const c of list(false)) { const s = c.id.split('/')[0]; rep.perSlide[s] = rep.perSlide[s] || { chapters: 0, fr: 0, en: 0 }; rep.perSlide[s].chapters++; rep.perSlide[s].fr += T.chapter(c, 'fr').dur; rep.perSlide[s].en += T.chapter(c, 'en').dur; }
for (const s in rep.perSlide) { rep.perSlide[s].fr = Math.round(rep.perSlide[s].fr); rep.perSlide[s].en = Math.round(rep.perSlide[s].en); }
if (views) { const enc = (short) => { const runs = []; views.forEach((it) => { let r = runs[runs.length - 1]; if (!r || r.s !== it.s) runs.push(r = { s: it.s, v: [] }); const on = it.on && !(short && chap(it.s + '/' + it.v).short === false); r.v.push((on ? '' : '-') + it.v); }); return runs.map((r) => r.s + ':' + r.v.join(',')).join(';'); }; rep.shortDeckHash = '#deck=' + encodeURIComponent(enc(true)); }
fs.writeFileSync(path.join(out, 'timing.json'), JSON.stringify(rep, null, 1) + '\n');
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0');
if (nAudio) { // alignment summary: which chapters use word times, which fell back to the pauses
  const rows = Object.entries(ALIGN).flatMap(([id, o]) => Object.entries(o).map(([lang, a]) => ({ id, lang, ...a }))), fb = rows.filter((r) => r.source === 'pause');
  for (const lang of ['fr', 'en']) { const r = rows.filter((x) => x.lang === lang), t = r.filter((x) => x.source === 'transcript'); if (r.length) console.log('align ' + lang + ': ' + t.length + '/' + r.length + ' takes on word times' + (t.length ? ' · sentence starts, largest distance to the transcript: pause method ' + Math.max(...t.map((x) => x.maxBefore)).toFixed(2) + ' s, now ' + Math.max(...t.map((x) => x.maxAfter)).toFixed(2) + ' s' : '')); }
  console.log(fb.length ? 'FALLBACK to the pause method: ' + fb.map((r) => r.id + ' ' + r.lang + ' (' + r.why + ')').join(' · ') : 'no fallback to the pause method');
  if (arg('align-report', false)) fs.writeFileSync(path.resolve(String(arg('align-report'))), JSON.stringify({ built: data.built, stationLead: T.STATION_LEAD, chapters: ALIGN }, null, 1) + '\n');
}
console.log('\nscript: ' + SC.status + ' · ' + orderAll.length + ' chapters in the default order · ' + nAudio + ' audio files (' + audioMode + ')');
console.log('full   fr ' + mmss(rep.full.fr.sec) + ' (' + rep.full.fr.words + ' words)   en ' + mmss(rep.full.en.sec) + ' (' + rep.full.en.words + ' words)   slot ' + mmss(rep.budgetSec) + ' + ' + mmss(rep.qaSec) + ' Q&A');
console.log('pace   fr at 130 wpm ' + mmss(rep.pace.fr130) + '   at 140 wpm ' + mmss(rep.pace.fr140) + '   (pauses and slide transitions included)');
console.log('short  fr ' + mmss(rep.short.fr.sec) + '   en ' + mmss(rep.short.en.sec) + '   cut: ' + rep.cut.join(' '));
for (const s in rep.perSlide) console.log('  ' + s.padEnd(13) + String(rep.perSlide[s].chapters).padStart(2) + ' ch   fr ' + mmss(rep.perSlide[s].fr) + '   en ' + mmss(rep.perSlide[s].en));
if (!scenario) { // the other scenarios, next to this build, and the switch the deck page loads (scenario.js)
  const r = SCN.refresh(out, String(arg('scenarios', out.startsWith(path.join(P, 'private') + path.sep) ? 'all' : 'none')), { audio: audioMode === 'test' ? 'none' : audioMode, catalog: catFile, keepTakes: !arg('publish-voice', false) });
  bad += r.failed.length;
} else if (REDO.length) console.log('voice to make for this scenario (text changed, no take in presenter/private/voice/scenarios/' + scenario + '/<lang>/): ' + REDO.join(', '));
console.log('out: ' + out); if (bad) { console.error(bad + ' error(s)'); process.exit(1); }
