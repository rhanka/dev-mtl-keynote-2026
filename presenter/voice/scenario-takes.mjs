// Voice takes for the texts the owner rewrote in the local editor (field `subsAlt` of a scenario): each scenario speaks its own text.
// Only the sentences whose text changed are synthesised; an unchanged sentence is cut out of the existing take of its chapter
// (word times of that take's transcript) and reused. Chain of a new sentence: live lexicon and speech formatting
// (review/live-voice.mjs: "/dev/mtl" -> "dev MTL"), Voxtral TTS with the reference of the recorded sets, two takes at a time,
// each transcribed and judged (filled pauses, long pauses, stretched or repeated words, wrong letters, runaway length), first
// clean take kept, edge silence removed and inner pauses capped. The chapter is then put together in the order of the new
// lines, the new sentences brought to the loudness of the old ones, levelled like every take (voice/level.mjs, -18 LUFS),
// transcribed once more (word times for the build: sentence windows and cue words) and checked again.
// The same text is synthesised once (hash of language, model, reference and spoken text), whatever the scenario or chapter.
//   node presenter/voice/scenario-takes.mjs plan     [--scenarios full-track,fast-track]   what would be made (writes plan.json)
//   node presenter/voice/scenario-takes.mjs make     [--jobs 8]                            units, chapters, installation of the takes
//   node presenter/voice/scenario-takes.mjs apply                                          the new lines become the script of each scenario (cues re-placed)
//   node presenter/voice/scenario-takes.mjs report                                         measures of the installed takes
// Takes: full-track -> presenter/private/voice/<lang>-<set>/<chapter>.<lang>.syn.t<N+1>.wav (+ .json transcript);
// another scenario -> presenter/private/voice/scenarios/<name>/<lang>/ for the chapters whose text differs from full-track.
// Work files: presenter/private/voice/scenario-takes/ (git-ignored). Key: see voice/voxtral.mjs (never printed).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawnSync } from 'node:child_process'; import { createRequire } from 'node:module';
import { speak, calls } from './voxtral.mjs'; import { transcribe } from './stt.mjs'; import { hesitations } from './hesit.mjs';
import { level, setDir } from './level.mjs'; import { measure } from './measure.mjs'; import { continuity } from './continuity.mjs';
import * as AL from '../tools/align.mjs'; import * as SCN from '../tools/scenarios.mjs';
import { spoken, judge, tighten, units } from '../../review/live-voice.mjs';
import { applyDocs } from '../../review/src/script-text.js';
const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..'), T = createRequire(import.meta.url)(path.join(P, 'src/timing.js'));
const A = process.argv.slice(2), cmd = A[0] || 'plan', arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : true); };
const W = path.join(P, 'private/voice/scenario-takes'), UNITS = path.join(W, 'units'), PLAN = path.join(W, 'plan.json'), REPORT = path.join(W, 'report.json');
const REF = path.join(P, 'private/voice/work', String(arg('ref', 'ref-fr-v3g.wav'))), TAG = String(arg('tag', '') === true ? '' : arg('tag', '')), MODEL = process.env.VOXTRAL_MODEL || 'voxtral-mini-tts-3-0';
const REF2 = path.join(P, 'private/voice/work', String(arg('ref2', 'ref-fr-v2b.wav'))), TAG2 = '[emotion=confident]'; // the fluent reference of the live voice: used when the first one gives no clean take
const DEV_MAX = +arg('dev-max', 1.15), PASSES = +arg('passes', 3);
const SR = 24000, GAP = { fr: 0.35, en: 0.4 }, LEAD = 0.12, TAIL = 0.25, UNIT_MAX = 300, ROUNDS = +arg('rounds', 4), SINGLE = !!arg('single', false), LANGS = ['fr', 'en'];
const tidy = (s) => String(s).replace(/[ \t\r\n]+/g, ' ').trim(), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha = (...a) => crypto.createHash('sha256').update(a.join('\n')).digest('hex').slice(0, 24);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } }, writeJson = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n', { mode: 0o600 });
const base = (id, lang) => id.replace('/', '-') + '.' + lang;

// ---------- plan ----------
const lines = (c, l) => (c.subsAlt && c.subsAlt[l] && c.subsAlt[l].lines ? c.subsAlt[l].lines.map(tidy) : T.sentences(c, l).map(tidy));
function pieces(old, now) { // each new line: a run of old sentences said as they are, or a text to synthesise
  return now.map((t) => { for (let i = 0; i < old.length; i++) for (let k = i; k < old.length && k < i + 4; k++) if (old.slice(i, k + 1).join(' ') === t) return { old: [i, k] }; return { tts: t }; });
}
// The take that says the script text: the highest one, leaving out a take this tool already made from that same text (a second run).
function takeOf(dir, id, l, old) {
  const m = readJson(path.join(dir, base(id, l) + '.scenario-take'), null), t = SCN.findTake(dir, id, l); if (!t || !m || m.old !== sha(JSON.stringify(old))) return t;
  const c = fs.readdirSync(dir).filter((f) => f.startsWith(base(id, l) + '.') && /\.wav$/.test(f)).map((f) => ({ f, t: +(/\.t(\d+)\./.exec(f) || [0, 0])[1] })).filter((x) => x.t < m.t).sort((x, y) => y.t - x.t)[0];
  return c ? { file: path.join(dir, c.f), kind: 'synthetic' } : null;
}
function plan() {
  const names = String(arg('scenarios', 'full-track,fast-track')).split(','), full = SCN.read(SCN.FULL), fullBy = Object.fromEntries(full.chapters.map((c) => [c.id, c])), jobs = [], copies = [];
  for (const name of names) for (const c of SCN.read(name).chapters) for (const l of LANGS) {
    const old = T.sentences(c, l).map(tidy), now = lines(c, l), fb = fullBy[c.id], fullNow = fb ? lines(fb, l) : null;
    const own = name === SCN.FULL ? null : takeOf(SCN.voiceDir(name, l), c.id, l, old), src = own || takeOf(setDir(l), c.id, l, old);
    const dest = name === SCN.FULL ? setDir(l) : same(now, fullNow) ? null : SCN.voiceDir(name, l); // null: the scenario plays the full-track take
    if (same(old, now) && !src && now.length && !c.retake) { jobs.push({ scenario: name, id: c.id, lang: l, src: null, old, now, pieces: now.map((t) => ({ tts: t })), dest, key: sha(l, '', JSON.stringify(now)), missing: true }); continue; } // a chapter that never had a take
    if (same(old, now)) { if (dest && name !== SCN.FULL && !own && src) copies.push({ scenario: name, id: c.id, lang: l, src: src.file, dest }); continue; } // full-track changes this chapter, this scenario does not: it keeps the take as it is
    if (!c.retake && !src) { console.log('WARN no take for', name, c.id, l); }
    const ps = c.retake || !src ? now.map((t) => ({ tts: t })) : pieces(old, now);
    jobs.push({ scenario: name, id: c.id, lang: l, src: src ? src.file : null, old, now, pieces: ps, dest, key: sha(l, src ? src.file : '', JSON.stringify(now)) });
  }
  return { at: new Date().toISOString(), ref: path.basename(REF), tag: TAG, model: MODEL, jobs, copies };
}
// "/dev/mtl" as it is sent to the voice (--devmtl, default devMTL: said in one go, the most even of the variants tried), and how long it took in a transcript
const DEVMTL = String(arg('devmtl', 'devMTL')), dm = (s) => s.replace(/dev MTL/g, DEVMTL), isDev = (t) => /mtl/i.test(String(t).replace(/[^a-z]/gi, ''));
function devSpan(segs) { const n = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''), out = []; for (let i = 0; i < segs.length; i++) for (let k = i; k < Math.min(segs.length, i + 4); k++) { const a = segs.slice(i, k + 1).map((g) => n(g.text)).join(''); if (/^dev.{0,3}mtl$/.test(a) || (k === i && /mtl$/.test(a))) { let gap = 0; for (let q = i + 1; q <= k; q++) gap = Math.max(gap, segs[q].start - segs[q - 1].end); out.push({ dur: +(segs[k].end - segs[i].start).toFixed(2), gap: +gap.toFixed(2), before: i ? +(segs[i].start - segs[i - 1].end).toFixed(2) : 0 }); i = k; break; } } return out; }
const unitsOf0 = (text, l, single = SINGLE) => { if (single && String(text).length > 120 && /\s+-\s+/.test(text)) return String(text).split(/\s+-\s+/).map((x, i, all) => spoken(x.replace(/[.,;]?$/, (m) => (i < all.length - 1 ? '.' : m)), l)); // a long sentence is said in the parts its dashes mark: one request per part keeps the reference fluent
  const s = spoken(String(text).replace(/\s+-\s+/g, ', '), l); // a spaced hyphen is a comma for the voice (it invites a filled pause)
  return s.length > UNIT_MAX ? units(s) : [s]; };
const unitsOf = (text, l, single = SINGLE) => unitsOf0(text, l, single).map((u) => (single ? dm(u) : u));
const commaParts = (t) => String(t).split(/(?<=[,:;])\s+/).reduce((a, x) => { if (a.length && (a[a.length - 1].length < 25 || x.length < 25)) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []).map((x, i, all) => (i < all.length - 1 ? x.replace(/[,:;]$/, '.') : x)); // a sentence in the parts its commas mark, same words; each part ends on a full stop (a request ending on a comma trails off in a filled pause)
const unitKey = (l, input, gen = 0, single = SINGLE) => sha('unit-1', MODEL, path.basename(REF), TAG, l, input, gen ? 'gen' + gen : '', ...(single ? ['single'] : []));
function show(p) {
  const uniq = new Map(); let reuse = 0, tts = 0;
  for (const j of p.jobs) for (const x of j.pieces) { if (x.old) reuse++; else { tts++; for (const u of unitsOf(x.tts, j.lang)) uniq.set(unitKey(j.lang, u), { l: j.lang, u }); } }
  const by = {}; for (const j of p.jobs) (by[j.scenario] = by[j.scenario] || []).push(j);
  for (const [n, js] of Object.entries(by)) { console.log('\n' + n + ': ' + new Set(js.map((j) => j.id)).size + ' chapter(s)'); for (const j of js) console.log('  ' + (j.id + ' ' + j.lang).padEnd(26) + String(j.pieces.filter((x) => x.tts).length).padStart(2) + ' new, ' + String(j.pieces.filter((x) => x.old).length).padStart(2) + ' kept of ' + j.old.length + ' old -> ' + (j.dest ? path.relative(P, j.dest) : 'full-track take')); }
  const chars = [...uniq.values()].reduce((s, x) => s + x.u.length, 0);
  console.log('\n' + p.jobs.length + ' chapter takes (' + new Set(p.jobs.map((j) => j.key)).size + ' distinct), ' + tts + ' sentences to synthesise, ' + reuse + ' reused from the existing takes · ' + uniq.size + ' distinct units, ' + chars + ' characters · copies: ' + p.copies.map((c) => c.scenario + ' ' + c.id + ' ' + c.lang).join(', '));
  return uniq;
}

// ---------- audio helpers ----------
const readPcm = (f) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', f, '-ac', '1', '-ar', String(SR), '-f', 's16le', '-'], { maxBuffer: 1 << 30 }); if (r.status !== 0) throw new Error('ffmpeg cannot read ' + f); return new Int16Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.length & ~1))); };
const writeWav = (f, x) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', '-', '-c:a', 'pcm_s16le', f], { input: Buffer.from(x.buffer, x.byteOffset, x.byteLength) }); if (r.status !== 0) throw new Error('ffmpeg cannot write ' + f); fs.chmodSync(f, 0o600); };
const H = SR / 100, frames = (x) => { const n = Math.floor(x.length / H), r = new Float64Array(n); for (let f = 0; f < n; f++) { let e = 0; for (let i = f * H; i < (f + 1) * H; i++) e += x[i] * x[i]; r[f] = Math.sqrt(e / H); } return r; };
function speechDb(x) { const r = frames(x); if (!r.length) return -60; const p95 = [...r].sort((a, b) => a - b)[Math.floor(r.length * 0.95)], thr = p95 * 0.1; let e = 0, n = 0; for (const v of r) if (v >= thr) { e += v * v; n++; } return 20 * Math.log10(Math.sqrt(e / Math.max(1, n)) / 32768 + 1e-9); }
function trimEdges(x) { // leading and trailing silence removed (same threshold as tighten), inner pauses untouched
  const r = frames(x), F = r.length; if (F < 10) return x; const thr = Math.max(40, [...r].sort((a, b) => a - b)[Math.floor(F * 0.95)] * 0.025);
  let a = 0, b = F - 1; while (a < F && r[a] < thr) a++; while (b > a && r[b] < thr) b--; if (a >= F) return x;
  return x.slice(Math.max(0, a * H - Math.round(0.03 * SR)), Math.min(x.length, (b + 1) * H + Math.round(0.06 * SR)));
}
function quietest(x, t0, t1) { // sample of the quietest 20 ms between two times
  const r = frames(x), a = Math.max(0, Math.floor(t0 * 100)), b = Math.min(r.length - 2, Math.ceil(t1 * 100)); if (b <= a) return Math.round(Math.max(0, Math.min(x.length / SR, (t0 + t1) / 2)) * SR);
  let best = a, v = Infinity; for (let f = a; f <= b; f++) { const e = r[f] + r[f + 1]; if (e < v) { v = e; best = f; } } return (best + 1) * H;
}
const fade = (x) => { const n = Math.min(Math.round(0.005 * SR), x.length >> 1); for (let i = 0; i < n; i++) { x[i] = Math.round(x[i] * i / n); x[x.length - 1 - i] = Math.round(x[x.length - 1 - i] * i / n); } return x; };
const gain = (x, db) => { const g = 10 ** (db / 20), y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.max(-32000, Math.min(32000, Math.round(x[i] * g))); return y; };

// ---------- one unit: best of several verified takes ----------
let active = 0; const waiting = [], slots = +arg('jobs', 8);
const slot = async (fn) => { if (active >= slots) await new Promise((r) => waiting.push(r)); active++; try { return await fn(); } finally { active--; const n = waiting.shift(); if (n) n(); } };
const timed = (p, ms) => Promise.race([p, new Promise((_, rej) => { const t = setTimeout(() => rej(new Error('timeout')), ms); p.finally(() => clearTimeout(t)).catch(() => {}); })]);
const made = { units: 0, cached: 0, takes: 0, dirty: [] };
const inflight = new Map();
// --single: the reference of the recorded sets only (no fluent fallback), and a take is clean only within 2 semitones of the old take of its chapter (f0)
function unit(l, input, gen = 0, f0 = 0) { const k = unitKey(l, input, gen); if (!inflight.has(k)) inflight.set(k, unit1(l, input, gen, k, f0)); return inflight.get(k); }
async function unit1(l, input, gen, k, f0, f0split = false) {
  const wav = path.join(UNITS, k + '.wav'), meta = path.join(UNITS, k + '.json');
  if (fs.existsSync(wav) && fs.existsSync(meta) && (readJson(meta, {}).clean || arg('keep-dirty', false))) { made.cached++; return { wav, ...readJson(meta, {}) }; }
  if (SINGLE && !gen) { const k0 = unitKey(l, input, 0, false), m0 = readJson(path.join(UNITS, k0 + '.json'), null); if (m0 && m0.clean && m0.ref === path.basename(REF) && fs.existsSync(path.join(UNITS, k0 + '.wav'))) { made.cached++; return { wav: path.join(UNITS, k0 + '.wav'), ...m0 }; } } // a clean unit of the same reference made by an earlier run
  const all = []; let n = 0, pick = null;
  const take = async (alt) => { const i = n++, f = path.join(UNITS, k + '.c' + i + '.wav');
    try { fs.writeFileSync(f, await slot(() => timed(speak(alt ? { ref: REF2, input: TAG2 + input } : { ref: REF, input: TAG + input }), 120000)), { mode: 0o600 }); const stt = await slot(() => timed(transcribe(f, { language: l }), 120000)); const c = { i, f, alt: !!alt, ...judge(f, input, l, stt) }; { const sg = (stt && stt.segments) || []; if (sg.length) { const extra = tighten(readPcm(f)).pcm.length / SR - (sg[sg.length - 1].end - sg[0].start); c.extra = +extra.toFixed(2); if (extra > 0.5) { c.clean = false; c.score += extra * 15; } } } // sound before the first word or after the last one: a breath or a filled pause the word times do not show
      if (/mtl/i.test(input)) { const hv = hesitations(f, stt), n = hv.ev.filter((e) => !(e.k === 'stretched' && isDev(e.w))).length, sp = devSpan(stt.segments || [])[0]; c.score -= (c.hes - n) * 10; c.hes = n; c.dm = sp ? sp.dur : null; c.clean = !c.runaway && c.hes === 0 && c.steady === 0 && c.err <= 0.12 && !!sp && sp.dur <= DEV_MAX && sp.gap <= 0.1 && sp.before <= 0.25; c.score += sp ? Math.max(0, sp.dur - 0.9) * 30 + sp.gap * 50 : 30; } if (SINGLE && f0) { c.st = +(12 * Math.log2((measure(f).f0Median || f0) / f0)).toFixed(2); c.score += Math.abs(c.st) * 5; if (Math.abs(c.st) > 2) c.clean = false; } all.push(c); return c; }
    catch (e) { if (/^(401|403)/.test(e.message)) { console.error('key refused'); process.exit(1); } console.log('  take failed', k.slice(0, 8), String(e.message).slice(0, 120)); return null; } };
  for (let r = 0; r < ROUNDS && !pick; r++) pick = (await Promise.all([take(!SINGLE && r >= 2), take(!SINGLE && r >= 2)])).filter((c) => c && c.clean).sort((a, b) => a.score - b.score)[0] || null;
  if (!pick) pick = [...all].sort((a, b) => a.score - b.score)[0]; if (!pick) throw new Error('no take for: ' + input.slice(0, 60));
  if (SINGLE && !pick.clean && !f0split) { // no clean take: the unit is said in the parts its commas mark, each one made and checked alone; kept when that is cleaner
    const parts = commaParts(input);
    if (parts.length > 1) { const us = await Promise.all(parts.map((p2) => unit1(l, p2, gen, unitKey(l, p2, gen), f0, true))), hes = us.reduce((q, u) => q + (u.hes || 0) + (u.steady || 0), 0);
      if (hes < pick.hes + pick.steady || us.every((u) => u.clean)) { const xs = us.map((u) => readPcm(u.wav)), G = Math.round(0.12 * SR), allx = new Int16Array(xs.reduce((q, y, i) => q + y.length + (i ? G : 0), 0)); let at = 0; xs.forEach((y, i) => { if (i) at += G; allx.set(fade(y), at); at += y.length; }); writeWav(wav, allx);
        const m2 = { input, lang: l, gen, ref: path.basename(REF), takes: n + us.reduce((q, u) => q + (u.takes || 0), 0), clean: us.every((u) => u.clean), hes: us.reduce((q, u) => q + (u.hes || 0), 0), steady: us.reduce((q, u) => q + (u.steady || 0), 0), err: Math.max(...us.map((u) => u.err || 0)), sec: +(allx.length / SR).toFixed(2), split: parts.length }; writeJson(meta, m2); for (const c of all) fs.rmSync(c.f, { force: true });
        made.units++; made.takes += n; if (!m2.clean) made.dirty.push(input.slice(0, 70)); console.log('  unit', l, k.slice(0, 8), 'split in ' + parts.length, m2.clean ? 'clean' : 'BEST KEPT hes ' + m2.hes + ' steady ' + m2.steady, '· ' + input.slice(0, 50)); return { wav, ...m2 }; } } }
  const t = tighten(readPcm(pick.f)); writeWav(wav, t.pcm);
  made.takes += n;
  const m = { input, lang: l, gen, st: pick.st, dm: pick.dm, ref: path.basename(pick.alt ? REF2 : REF), takes: n, clean: pick.clean, hes: pick.hes, steady: pick.steady, err: pick.err, sec: +(t.pcm.length / SR).toFixed(2), cut: t.cut, scores: all.map((c) => c.score) }; writeJson(meta, m);
  for (const c of all) fs.rmSync(c.f, { force: true });
  made.units++; if (!m.clean) made.dirty.push(input.slice(0, 70)); if (pick.alt) made.alt = (made.alt || 0) + 1; console.log('  unit', l, k.slice(0, 8), n + ' take(s)' + (pick.alt ? ' (fluent reference)' : ''), m.clean ? 'clean' : 'BEST KEPT hes ' + m.hes + ' steady ' + m.steady + ' err ' + m.err, m.sec + ' s', '· ' + input.slice(0, 50));
  return { wav, ...m };
}

// ---------- one chapter take ----------
const oldCache = new Map();
function oldTake(file, id, l, sents) {
  if (oldCache.has(file)) return oldCache.get(file);
  const x = readPcm(file), tr = AL.findTranscript(file, id, l), al = tr ? AL.align(sents, tr.segments, l) : null, o = { x, al: al && al.ok ? al : null, db: speechDb(x), f0: SINGLE ? measure(file).f0Median : 0 }; oldCache.set(file, o); return o;
}
function oldPiece(o, i, k) { // sentences i..k of the old take, cut in the quietest point of the gaps around them
  const S = o.al.sents, dur = o.x.length / SR, s = S[i].s, e = S[k].e, prev = i > 0 && S[i - 1].e != null ? Math.min(S[i - 1].e, s) : Math.max(0, s - 0.4), next = k < S.length - 1 && S[k + 1].s != null ? Math.max(S[k + 1].s, e) : Math.min(dur, e + 0.6);
  const a = i === 0 ? 0 : quietest(o.x, prev, s), b = k === S.length - 1 ? o.x.length : quietest(o.x, e, next);
  return tighten(trimEdges(o.x.slice(a, Math.max(a + H, b)))).pcm; // inner pauses capped like the new sentences
}
async function chapter(j, rep) {
  const o = j.src ? oldTake(j.src, j.id, j.lang, j.old) : null, gens = {}; let best = null;
  // an old sentence the transcript does not place is synthesised like a new one
  const ps = j.pieces.map((p, n) => (p.old && (!o || !o.al || o.al.sents[p.old[0]].s == null || o.al.sents[p.old[1]].e == null) ? { tts: j.now[n], fallback: true } : p));
  for (let pass = 0; ; pass++) {
    const parts = [], marks = []; let t = LEAD;
    for (let n = 0; n < ps.length; n++) {
      const p = ps[n]; let x;
      if (p.old) x = oldPiece(o, p.old[0], p.old[1]);
      else { const us = await Promise.all(((gens[n] || 0) >= 2 ? commaParts(p.tts) : [p.tts]).flatMap((part) => unitsOf(part, j.lang)).map((u) => unit(j.lang, u, gens[n] || 0, o ? o.f0 : 0))), xs = us.map((u) => readPcm(u.wav)); p.units = us.map((u) => ({ takes: u.takes, clean: u.clean, hes: u.hes, err: u.err }));
        const all = new Int16Array(xs.reduce((s, y, q) => s + y.length + (q ? Math.round(0.3 * SR) : 0), 0)); let at = 0; xs.forEach((y, q) => { if (q) at += Math.round(0.3 * SR); all.set(fade(y), at); at += y.length; });
        x = gain(all, Math.max(-12, Math.min(12, (o ? o.db : -24) - speechDb(all)))); }
      fade(x); marks.push({ n, s: t, e: t + x.length / SR, kind: p.old ? 'old' : 'new' }); parts.push(x); t += x.length / SR + (n < ps.length - 1 ? GAP[j.lang] - 0.09 : TAIL);
    }
    let y = new Int16Array(Math.round(t * SR)); marks.forEach((m, q) => y.set(parts[q], Math.round(m.s * SR)));
    const raw = path.join(W, 'work', j.key + '.raw.wav'), out = path.join(W, 'work', j.key + '.wav'), js = path.join(W, 'work', j.key + '.json'); writeWav(raw, y); level(raw, out); fs.rmSync(raw, { force: true });
    let stt = await slot(() => timed(transcribe(out, { language: j.lang }), 180000)); calls.final = (calls.final || 0) + 1; writeJson(js, stt);
    let h = hesitations(out, stt); { const keep = h.ev.filter((e) => !(e.k === 'stretched' && isDev(e.w))); h = { ...h, ev: keep, total: keep.length, stretched: keep.filter((e) => e.k === 'stretched').length }; } // devMTL is judged on its span (below), not by the stretch detector
    let al = AL.align(j.now, stt.segments, j.lang), ev = h.ev.map((e) => { const m = marks.find((m) => e.at >= m.s - 0.15 && e.at <= m.e + 0.15) || marks[marks.length - 1]; return { k: e.k, at: +e.at.toFixed(2), piece: m.n, kind: m.kind, after: e.after || e.w, gap: e.gap }; });
    const bad = [...new Set(ev.filter((e) => e.kind === 'new' || e.k === 'filled' || e.k === 'repeat').map((e) => e.piece))]; // a kept sentence that holds a filled pause is made again too
    // the pass with the fewest hesitations is the one kept (a later pass is not always better)
    const cur = { score: (h.filled + h.repeat) * 3 + h.total, y, stt, h, al, ev, ps: ps.map((p) => ({ ...p })) }; if (!best || cur.score < best.score) { fs.copyFileSync(out, out + '.best'); best = cur; }
    if (bad.length && pass < PASSES - 1) { for (const n of bad) { if (ps[n].old) ps[n] = { tts: j.now[n], redone: true }; else gens[n] = (gens[n] || 0) + 1; } console.log('  redo', j.id, j.lang, 'sentence(s)', bad.join(','), ev.map((e) => e.k + '/' + e.kind).join(',')); continue; }
    if (best !== cur) { fs.copyFileSync(out + '.best', out); ({ y, stt, h, al, ev } = best); ps.splice(0, ps.length, ...best.ps); writeJson(js, stt); } fs.rmSync(out + '.best', { force: true });
    let ct = { maxLufs: 0, maxSt: 0 }; try { if (j.now.length > 1) ct = continuity(out, { id: j.id, lang: j.lang, sents: j.now, stt }); } catch (e) { ct = { maxLufs: null, maxSt: null }; }
    const gaps = []; for (let q = 1; q < stt.segments.length; q++) gaps.push(stt.segments[q].start - stt.segments[q - 1].end);
    rep[j.key] = { id: j.id, lang: j.lang, scenario: j.scenario, devmtl: devSpan(stt.segments), sec: +(y.length / SR).toFixed(2), sentences: j.now.length, synthesised: ps.filter((p) => p.tts).length, reused: ps.filter((p) => p.old).length, fallback: ps.filter((p) => p.fallback).length, redoneOld: ps.filter((p) => p.redone).length, passes: pass + 1,
      filled: h.filled, longpause: h.longpause, stretched: h.stretched, repeat: h.repeat, hes: h.total, hesNew: ev.filter((e) => e.kind === 'new').length, hesOld: ev.filter((e) => e.kind === 'old').length, events: ev, steady: h.steady, align: al.ratio, unplaced: al.sents.filter((s) => s.s == null).length,
      maxPause: +Math.max(0, ...gaps).toFixed(2), maxLufsJump: ct.maxLufs, maxStJump: ct.maxSt, unitTakes: ps.flatMap((p) => (p.units || []).map((u) => u.takes)), unitsNotClean: ps.flatMap((p) => (p.units || []).filter((u) => !u.clean)).length, text: stt.text };
    console.log((j.id + ' ' + j.lang).padEnd(26), rep[j.key].sec + ' s', 'new ' + rep[j.key].synthesised, 'kept ' + rep[j.key].reused, 'hes ' + h.total + ' (filled ' + h.filled + ', new ' + rep[j.key].hesNew + ')', 'align ' + al.ratio, 'max pause ' + rep[j.key].maxPause, 'dLU ' + ct.maxLufs, rep[j.key].unplaced ? 'UNPLACED ' + rep[j.key].unplaced : '');
    return { out, js };
  }
}
const nextTake = (dir, id, l) => { const b = base(id, l) + '.'; let n = 0; if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.startsWith(b)) { const m = /\.t(\d+)\.wav$/.exec(f); if (m) n = Math.max(n, +m[1] + 1); } return n; };
function install(j, made, rep) {
  if (!j.dest) return; fs.mkdirSync(j.dest, { recursive: true, mode: 0o700 });
  const marker = path.join(j.dest, base(j.id, j.lang) + '.scenario-take'), cur = readJson(marker, null);
  const n = cur && cur.key === j.key ? cur.t : Math.max(1, nextTake(j.dest, j.id, j.lang)), f = path.join(j.dest, base(j.id, j.lang) + '.syn.t' + n + '.wav');
  fs.copyFileSync(made.out, f); fs.chmodSync(f, 0o600); fs.copyFileSync(made.js, f.replace(/\.wav$/, '.json')); writeJson(marker, { key: j.key, old: sha(JSON.stringify(j.old)), t: n, scenario: j.scenario, at: new Date().toISOString() });
  (rep[j.key].installed = rep[j.key].installed || []).push(path.relative(P, f));
}

// ---------- the new lines become the script ----------
function apply(name) {
  const sc = SCN.read(name), ids = sc.chapters.filter((c) => c.subsAlt).map((c) => c.id), notes = []; if (!ids.length) return { name, chapters: [], notes };
  const before = JSON.parse(JSON.stringify(sc)), docs = {};
  sc.chapters.forEach((c) => (c.cues || []).forEach((q, k) => { q._k = k; }));
  for (const l of LANGS) docs[l] = sc.chapters.filter((c) => ids.includes(c.id)).map((c) => { const a = c.subsAlt[l]; if (!a) return { id: c.id, text: T.sentences(c, l).join(' ¶ ') + ' ¶', refs: [] }; let text = String(a.text || a.lines.join(' ¶ ') + ' ¶').trim(), refs = (a.refs || []).slice(0, text.split('◆').length - 1); while (/¶\s*◆$/.test(text) || /¶[\s◆]*◆$/.test(text)) { text = text.replace(/\s*◆$/, ''); refs.pop(); } /* a ◆ after the last ¶ is an action the editor put back at the end: placed below */ return a ? { id: c.id, text, refs } : { id: c.id, text: T.sentences(c, l).join(' ¶ ') + ' ¶', refs: [] }; });
  const r = applyDocs(T, sc, docs, { mode: 'script', shown: ids }); const errs = r.errors.filter((e) => !/pointe après la dernière phrase/.test(e)); if (errs.length) throw new Error(name + ': ' + errs.join(' | ')); // a ◆ left after the last ¶ is put at the end below
  const was = Object.fromEntries(before.chapters.map((c) => [c.id, c])), wordOf = (q, l) => (q.word == null ? null : typeof q.word === 'string' ? q.word : q.word[l]);
  for (const c of r.script.chapters) {
    if (!ids.includes(c.id)) continue; const b = was[c.id], n = (c.fr || []).length, cues = c.cues || [];
    for (const q of cues) { const m = /^s(\d+)/.exec(String(q.at)); if (m && +m[1] >= n) { q.at = 'end'; delete q.word; notes.push(c.id + ': action after the last sentence, now at the end: ' + JSON.stringify(q.send || q.gesture)); } }
    const mapI = (i) => { for (const l of LANGS) { const t = tidy(T.sentences(b, l)[i] || ''), k = (c[l] || []).map(tidy).indexOf(t); if (t && k >= 0) return k; } return -1; }; // an old sentence kept as it is: its new index
    // the word a cue had in a language is kept when the sentence it now belongs to still holds it
    for (const q of cues) { const q0 = (b.cues || [])[q._k], m = /^s(\d+)/.exec(String(q.at)); if (!q0 || !m || q.word == null || q0.word == null) continue;
      for (const l of LANGS) { const w0 = wordOf(q0, l), s = (c[l] || [])[+m[1]]; if (w0 && s != null && w0 !== wordOf(q, l) && AL.hasWord(s, w0, l) && T.wordShare(s, w0) != null && !(tidy(s).toLowerCase().indexOf(String(wordOf(q, l)).toLowerCase()) > 0 && docs[l].find((d) => d.id === c.id).refs.includes(c.id + '#' + q._k))) q.word = { ...(typeof q.word === 'string' ? { fr: q.word, en: q.word } : q.word), [l]: w0 }; }
      if (q.word.fr === q.word.en) q.word = q.word.fr; }
    // an action the new text no longer marks: kept where its word or its sentence still is, else dropped
    (b.cues || []).forEach((q0, k) => {
      if (cues.some((q) => q._k === k)) return; const q = JSON.parse(JSON.stringify(q0)); q._k = k; const m = /^s(\d+)(.*)$/.exec(String(q.at));
      if (!m) { cues.push(q); return; } // a time or 'end'
      if (q.word != null) { const pref = mapI(+m[1]), fits = (i) => LANGS.every((l) => AL.hasWord((c[l] || [])[i] || '', wordOf(q, l), l) && T.wordShare((c[l] || [])[i], wordOf(q, l)) != null), i = pref >= 0 && fits(pref) ? pref : Array.from({ length: n }, (_, x) => x).find(fits);
        if (i == null) { notes.push(c.id + ': action dropped (its word « ' + wordOf(q, 'fr') + ' » is no longer said): ' + JSON.stringify(q0.send || q0.gesture)); return; } q.at = 's' + i; cues.push(q); notes.push(c.id + ': action kept on « ' + wordOf(q, 'fr') + ' » (sentence ' + (i + 1) + ')'); return; }
      let i = -1; for (let x = +m[1]; x < T.sentences(b, 'fr').length && i < 0; x++) i = mapI(x);
      if (i < 0 && q.send && q.send.type === 'station' && q.send.id) { notes.push(c.id + ': action dropped (its sentence is no longer said): ' + JSON.stringify(q0.send)); return; }
      q.at = i >= 0 ? 's' + i + (i === mapI(+m[1]) ? m[2] : '') : 'end'; cues.push(q); notes.push(c.id + ': action without ◆ kept at ' + q.at + ': ' + JSON.stringify(q0.send || q0.gesture));
    });
    const pos = (q) => (typeof q.at === 'number' ? [-1, q.at] : q.at === 'end' ? [1e6, 0] : [+(/^s(\d+)/.exec(q.at) || [0, 0])[1], q.word != null ? Math.max(0, (c.fr[+(/^s(\d+)/.exec(q.at) || [0, 0])[1]] || '').toLowerCase().indexOf(String(wordOf(q, 'fr')).toLowerCase())) + 1 : 0]);
    cues.sort((x, y) => pos(x)[0] - pos(y)[0] || pos(x)[1] - pos(y)[1] || x._k - y._k); cues.forEach((q) => { delete q._k; }); if (cues.length) c.cues = cues; else delete c.cues;
    delete c.retake; delete c.subsAlt;
  }
  r.script.chapters.forEach((c) => (c.cues || []).forEach((q) => { delete q._k; }));
  for (const c of r.script.chapters) for (const q of c.cues || []) if (q.word != null) for (const l of LANGS) { const m = /^s(\d+)/.exec(String(q.at)), s = m ? (c[l] || [])[+m[1]] : null; if (s == null || !AL.hasWord(s, wordOf(q, l), l) || T.wordShare(s, wordOf(q, l)) == null) throw new Error(name + ' ' + c.id + ' ' + l + ': cue word "' + wordOf(q, l) + '" not in its sentence'); }
  SCN.write(name, r.script); return { name, chapters: ids, notes: [...r.warnings, ...r.confirm, ...notes] };
}

// ---------- commands ----------
fs.mkdirSync(UNITS, { recursive: true, mode: 0o700 }); fs.mkdirSync(path.join(W, 'work'), { recursive: true, mode: 0o700 });
if (cmd === 'plan') { const p = plan(); show(p); if (p.jobs.length || !fs.existsSync(PLAN)) writeJson(PLAN, p); console.log('plan: ' + path.relative(P, PLAN)); }
else if (cmd === 'make') {
  const p = readJson(arg('plan') ? path.resolve(String(arg('plan'))) : PLAN, null); if (!p) { console.error('no plan: run `plan` first'); process.exit(2); }
  if (!fs.existsSync(REF)) { console.error('reference recording missing'); process.exit(2); }
  const rep = readJson(REPORT, {}), byKey = new Map(); for (const j of p.jobs) if (!byKey.has(j.key)) byKey.set(j.key, j);
  const only = arg('only') ? String(arg('only')).split(',') : null, list = [...byKey.values()].filter((j) => !only || only.includes(j.id)), done = new Map(), q = [...list];
  await Promise.all(Array.from({ length: +arg('chapters', 6) }, async () => { while (q.length) { const j = q.shift(); try { done.set(j.key, await chapter(j, rep)); writeJson(REPORT, rep); } catch (e) { console.log('FAIL', j.id, j.lang, String(e.message).slice(0, 200)); } } }));
  for (const j of p.jobs) { if (rep[j.key]) rep[j.key].installed = []; }
  for (const j of p.jobs) if (done.has(j.key)) install(j, done.get(j.key), rep);
  for (const c of p.copies) { fs.mkdirSync(c.dest, { recursive: true, mode: 0o700 }); const f = path.join(c.dest, path.basename(c.src)), tr = AL.findTranscript(c.src, c.id, c.lang); fs.copyFileSync(c.src, f); if (tr) fs.copyFileSync(tr.file, f.replace(/\.[^.]+$/, '.json')); console.log('copy', c.scenario, c.id, c.lang, '(take kept as it is)'); }
  writeJson(REPORT, rep);
  console.log('\nunits made', made.units, 'from cache', made.cached, 'takes', made.takes, 'with the fluent reference', made.alt || 0, 'not clean', made.dirty.length, made.dirty, '· api calls', JSON.stringify(calls), '· chapters', done.size + '/' + list.length);
}
// redo-plan: the chapters to make again from their FIRST take (t0, which says the text of --orig-full / --orig-fast, the scripts
// as they were before this tool ran): those whose installed take holds a unit of another reference than --ref, and those of --changed
// (text edited since). Run `make --plan <file> --single` on it. --base <scenario>:<id> = an own take cut from the full-track take.
else if (cmd === 'redo-plan') {
  const orig = { [SCN.FULL]: readJson(path.resolve(String(arg('orig-full'))), null), 'fast-track': readJson(path.resolve(String(arg('orig-fast'))), null) }, changed = String(arg('changed', '')).split(',').filter(Boolean), fromFull = String(arg('from-full', '')).split(',').filter(Boolean), jobs = [], full = SCN.read(SCN.FULL), fullBy = Object.fromEntries(full.chapters.map((c) => [c.id, c]));
  const other = (l, t) => [false, true].some((single) => unitsOf(t, l, single).some((u) => [0, 1, 2].some((g) => { const m = readJson(path.join(UNITS, unitKey(l, u, g, single) + '.json'), null); return m && m.ref && m.ref !== path.basename(REF); })));
  for (const name of String(arg('scenarios', 'full-track,fast-track')).split(',')) for (const c of SCN.read(name).chapters) for (const l of LANGS) {
    const now = T.sentences(c, l).map(tidy), fb = fullBy[c.id], own = name !== SCN.FULL && fb && !same(now, T.sentences(fb, l).map(tidy)); if (name !== SCN.FULL && !own) continue; // same text as full-track: its take
    const dest = name === SCN.FULL ? setDir(l) : SCN.voiceDir(name, l), viaFull = fromFull.includes(name + ':' + c.id);
    const oc = viaFull ? fb : ((orig[name] || {}).chapters || []).find((x) => x.id === c.id), old = oc ? T.sentences(oc, l).map(tidy) : null, src = viaFull ? SCN.findTake(setDir(l), c.id, l) : (() => { const f = path.join(setDir(l), base(c.id, l) + '.syn.t0.wav'); return fs.existsSync(f) ? { file: f } : null; })();
    if (!old || !src) { console.log('skip (no first take)', name, c.id, l); continue; }
    const inc = String(arg('include', '')).split(',').includes(name + ':' + c.id + ':' + l), force = arg('force') ? new RegExp(String(arg('force')), 'i') : null, forced = force && now.some((t) => force.test(t));
    if (same(old, now) && !forced) continue; const why = [...(inc ? ['listed'] : []), ...(forced ? ['forced sentence'] : []), ...(!arg('no-other', false) && now.some((t) => other(l, t)) ? ['other reference'] : []), ...(changed.includes(c.id) ? ['text changed'] : []), ...(viaFull ? ['cut from full-track'] : [])]; if (!why.length) continue;
    jobs.push({ scenario: name, id: c.id, lang: l, src: src.file, old, now, pieces: pieces(old, now).map((p, n) => (force && force.test(now[n]) ? { tts: now[n] } : p)), dest, key: sha('single', DEVMTL, l, src.file, JSON.stringify(now)), why }); console.log((name + ' ' + c.id + ' ' + l).padEnd(40), why.join(', '), '· new', jobs.at(-1).pieces.filter((p) => p.tts).length, 'kept', jobs.at(-1).pieces.filter((p) => p.old).length);
  }
  writeJson(path.resolve(String(arg('out'))), { jobs, copies: [] }); console.log(jobs.length + ' take(s) to make again');
}
// cut-fillers --takes <wav,wav> : removes the filled pauses left in an installed take. Each one (voiced sound in a gap between two
// transcribed words) is cut out between the quietest points next to the two words, a 0.2 s silence put in its place, 15 ms fades.
// The result is the next take number, transcribed again (the build reads its word times: sentence windows and cue words follow).
else if (cmd === 'cut-fillers') {
  for (const file of String(arg('takes')).split(',').map((x) => path.resolve(x))) {
    const m = /^(.*)\.(fr|en)\.syn\.t(\d+)\.wav$/.exec(path.basename(file)), l = m[2], stt0 = readJson(file.replace(/\.wav$/, '.json'), null), ev = hesitations(file, stt0).ev.filter((e) => e.k === 'filled'), x = readPcm(file);
    if (!ev.length) { console.log(path.basename(file), 'no filled pause'); continue; }
    const cuts = ev.map((e) => { const W = stt0.segments, i = W.findIndex((w) => Math.abs(w.end - e.at) < 1e-6 && w.text.trim() === e.after), b = W[i].end, a2 = W[i + 1].start; return [quietest(x, b - 0.04 + +arg('late', 0), b + 0.1 + +arg('late', 0)), quietest(x, a2 - 0.1, a2 + 0.04), e]; }).filter((c) => c[1] > c[0]).sort((p, q) => p[0] - q[0]);
    const parts = []; let at = 0; for (const [ca, cb] of cuts) { parts.push(fade(x.slice(at, ca))); parts.push(new Int16Array(Math.round(0.2 * SR))); at = cb; } parts.push(fade(x.slice(at)));
    const y = new Int16Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { y.set(p, o); o += p.length; }
    const out = file.replace(/\.t\d+\.wav$/, '.t' + (+m[3] + 1) + '.wav'); writeWav(out, y); const stt = await transcribe(out, { language: l }); writeJson(out.replace(/\.wav$/, '.json'), stt);
    const h = hesitations(out, stt), words = (t) => String(t.text || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).join(' '), sameWords = words(stt0) === words(stt);
    const mk = path.join(path.dirname(file), m[1] + '.' + l + '.scenario-take'), mm = readJson(mk, null); if (mm) writeJson(mk, { ...mm, t: +m[3] + 1, cutFillers: cuts.length });
    console.log(path.basename(out), 'cut', cuts.map(([ca, cb, e]) => 'after « ' + e.after + ' » ' + ((cb - ca) / SR).toFixed(2) + ' s -> 0.20 s').join('; '), '| filled now', h.filled, 'hes', h.total, h.ev.map((e) => e.k + '@' + e.at.toFixed(1) + ' ' + (e.after || e.w)).join(','), '| same words:', sameWords, sameWords ? '' : '\n  before: ' + words(stt0) + '\n  after:  ' + words(stt));
  }
}
else if (cmd === 'apply') { for (const n of String(arg('scenarios', 'full-track,fast-track')).split(',')) { const r = apply(n); console.log(n + ': ' + r.chapters.length + ' chapter(s) now speak their own lines'); for (const x of r.notes) console.log('  ' + x); } }
else if (cmd === 'report') {
  const rep = readJson(REPORT, {}), rows = Object.values(rep), sum = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  for (const r of rows) console.log((r.id + ' ' + r.lang).padEnd(26), String(r.sec).padStart(6) + ' s', 'new ' + r.synthesised, 'kept ' + r.reused, 'hes ' + r.hes, '(new ' + r.hesNew + ', old ' + r.hesOld + ')', 'filled ' + r.filled, 'align ' + r.align, 'max pause ' + r.maxPause, 'dLU ' + r.maxLufsJump, 'dSt ' + r.maxStJump);
  console.log('TOTAL', JSON.stringify({ takes: rows.length, sec: +sum('sec').toFixed(1), synthesised: sum('synthesised'), reused: sum('reused'), filled: sum('filled'), longpause: sum('longpause'), stretched: sum('stretched'), repeat: sum('repeat'), hesNew: sum('hesNew'), hesOld: sum('hesOld'), unitsNotClean: sum('unitsNotClean'), maxPause: Math.max(...rows.map((r) => r.maxPause)) }));
}
else { console.error('usage: scenario-takes.mjs plan | make | apply | report'); process.exit(2); }
