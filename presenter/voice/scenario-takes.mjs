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
import { level, setDir, measureTake } from './level.mjs'; import { measure } from './measure.mjs'; import { continuity } from './continuity.mjs'; import { calibrateAnchor, checkIdentity } from './identity.mjs';
import * as AL from '../tools/align.mjs'; import * as SCN from '../tools/scenarios.mjs';
import { spoken, judge, tighten, units } from '../../review/live-voice.mjs';
import { applyDocs } from '../../review/src/script-text.js';
const here = path.dirname(new URL(import.meta.url).pathname), P = path.join(here, '..'), T = createRequire(import.meta.url)(path.join(P, 'src/timing.js'));
const A = process.argv.slice(2), cmd = A[0] || 'plan', arg = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : (A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : true); };
const W = path.join(P, 'private/voice/scenario-takes'), UNITS = path.join(W, 'units'), PLAN = path.join(W, 'plan.json'), REPORT = path.join(W, 'report.json'), PROV = path.join(here, 'provenance');
let FRESH = !!arg('fresh', false);
let IDENTITY = !!arg('identity', false);
const refArg = String(arg('ref', 'ref-fr-v3g.wav'));
const REF = [refArg, path.join(P, refArg), path.join(P, 'private/voice/work', refArg)].map((x) => path.resolve(x)).find((x) => fs.existsSync(x)) || path.join(P, 'private/voice/work', refArg);
let TAG = FRESH ? '' : String(arg('tag', '') === true ? '' : arg('tag', '')), MODEL = process.env.VOXTRAL_MODEL || 'voxtral-mini-tts-3-0', STT_MODEL = process.env.VOXTRAL_STT_MODEL || 'voxtral-mini-latest';
const REF_SHA256 = fs.existsSync(REF) ? crypto.createHash('sha256').update(fs.readFileSync(REF)).digest('hex') : null;
const REF2 = path.join(P, 'private/voice/work', String(arg('ref2', 'ref-fr-v2b.wav'))), TAG2 = '[emotion=confident]'; // never used in --single / --fresh mode
const DEV_MAX = +arg('dev-max', 1.15);
let PASSES = +arg('passes', FRESH ? 2 : 3);
const SR = 24000, GAP = { fr: 0.35, en: 0.4 }, LEAD = 0.12, TAIL = 0.25, UNIT_MAX = 300;
let LANGS = String(arg('lang', 'fr,en')).split(',').filter(Boolean);
let ROUNDS = +arg('rounds', FRESH ? (IDENTITY ? 15 : 30) : 4), PER_ROUND = +arg('per-round', FRESH ? (IDENTITY ? 2 : 1) : 2), SINGLE = FRESH || !!arg('single', false);
let CAMPAIGN = String(arg('campaign', FRESH ? ('camp-' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z-' + (REF_SHA256 || 'none').slice(0, 6)) : ''));
const tidy = (s) => String(s).replace(/[ \t\r\n]+/g, ' ').trim(), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sha = (...a) => crypto.createHash('sha256').update(a.join('\n')).digest('hex').slice(0, 24);
const fileSha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } }, writeJson = (f, o, mode = 0o600) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 1) + '\n', mode == null ? {} : { mode }); };
const base = (id, lang) => id.replace('/', '-') + '.' + lang;
const fixedSettings = () => ({ responseFormat: 'wav', tag: TAG, devmtl: DEVMTL, singleRefOnly: SINGLE, identityCheck: IDENTITY, takesPerRound: PER_ROUND, maxTriesPerUnit: ROUNDS * PER_ROUND, unitMaxChars: UNIT_MAX, gapSec: GAP, leadSec: LEAD, tailSec: TAIL, targetLufs: -18 });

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
  const names = String(arg('scenarios', 'full-track,fast-track')).split(','), full = SCN.read(SCN.FULL), fullBy = Object.fromEntries(full.chapters.map((c) => [c.id, c]));
  const othersBy = Object.fromEntries(names.filter((n) => n !== SCN.FULL && SCN.exists(n)).map((n) => [n, Object.fromEntries(SCN.read(n).chapters.map((c) => [c.id, c]))]));
  const jobs = [], copies = [];
  for (const name of names) for (const c of SCN.read(name).chapters) for (const l of LANGS) {
    const old = T.sentences(c, l).map(tidy), now = lines(c, l), fb = fullBy[c.id], fullNow = fb ? lines(fb, l) : null;
    if (FRESH) {
      if (!now.length) continue;
      const dest = name === SCN.FULL ? setDir(l) : same(now, fullNow) ? null : SCN.voiceDir(name, l);
      if (name !== SCN.FULL && !dest) continue; // identical text shares the full-track take
      const sharedWith = name === SCN.FULL ? Object.entries(othersBy).filter(([, by]) => by[c.id] && same(now, lines(by[c.id], l))).map(([n]) => n) : [];
      jobs.push({ scenario: name, id: c.id, lang: l, src: null, old: now, now, pieces: now.map((t) => ({ tts: t })), dest, fresh: true, campaign: CAMPAIGN, sharedWith, key: sha('fresh', CAMPAIGN, REF_SHA256 || '', MODEL, DEVMTL, l, JSON.stringify(now)) });
      continue;
    }
    const own = name === SCN.FULL ? null : takeOf(SCN.voiceDir(name, l), c.id, l, old), src = own || takeOf(setDir(l), c.id, l, old);
    const dest = name === SCN.FULL ? setDir(l) : same(now, fullNow) ? null : SCN.voiceDir(name, l); // null: the scenario plays the full-track take
    if (same(old, now) && !src && now.length && !c.retake) { jobs.push({ scenario: name, id: c.id, lang: l, src: null, old, now, pieces: now.map((t) => ({ tts: t })), dest, key: sha(l, '', JSON.stringify(now)), missing: true }); continue; } // a chapter that never had a take
    if (same(old, now)) { if (dest && name !== SCN.FULL && !own && src) copies.push({ scenario: name, id: c.id, lang: l, src: src.file, dest }); continue; } // full-track changes this chapter, this scenario does not: it keeps the take as it is
    if (!c.retake && !src) { console.log('WARN no take for', name, c.id, l); }
    const ps = c.retake || !src ? now.map((t) => ({ tts: t })) : pieces(old, now);
    jobs.push({ scenario: name, id: c.id, lang: l, src: src ? src.file : null, old, now, pieces: ps, dest, key: sha(l, src ? src.file : '', JSON.stringify(now)) });
  }
  return { at: new Date().toISOString(), fresh: FRESH, identity: IDENTITY, langs: LANGS, campaign: CAMPAIGN || null, ref: path.relative(path.join(P, '..'), REF), refSha256: REF_SHA256, tag: TAG, model: MODEL, sttModel: STT_MODEL, settings: fixedSettings(), jobs, copies };
}
// "/dev/mtl" as it is sent to the voice (--devmtl, default devMTL: said in one go, the most even of the variants tried), and how long it took in a transcript
const DEVMTL = String(arg('devmtl', 'devMTL')), dm = (s) => s.replace(/dev MTL/g, DEVMTL), isDev = (t) => /mtl/i.test(String(t).replace(/[^a-z]/gi, ''));
function devSpan(segs) { const n = (x) => x.toLowerCase().replace(/[^a-z0-9]/g, ''), out = []; for (let i = 0; i < segs.length; i++) for (let k = i; k < Math.min(segs.length, i + 4); k++) { const a = segs.slice(i, k + 1).map((g) => n(g.text)).join(''); if (/^dev.{0,3}mtl$/.test(a) || (k === i && /mtl$/.test(a))) { let gap = 0; for (let q = i + 1; q <= k; q++) gap = Math.max(gap, segs[q].start - segs[q - 1].end); out.push({ dur: +(segs[k].end - segs[i].start).toFixed(2), gap: +gap.toFixed(2), before: i ? +(segs[i].start - segs[i - 1].end).toFixed(2) : 0 }); i = k; break; } } return out; }
const unitsOf0 = (text, l, single = SINGLE) => { if (single && String(text).length > 120 && /\s+-\s+/.test(text)) return String(text).split(/\s+-\s+/).map((x, i, all) => spoken(x.replace(/[.,;]?$/, (m) => (i < all.length - 1 ? '.' : m)), l)); // a long sentence is said in the parts its dashes mark: one request per part keeps the reference fluent
  const s = spoken(String(text).replace(/\s+-\s+/g, ', '), l); // a spaced hyphen is a comma for the voice (it invites a filled pause)
  return s.length > UNIT_MAX ? units(s) : [s]; };
const unitsOf = (text, l, single = SINGLE) => unitsOf0(text, l, single).map((u) => (single ? dm(u) : u));
const commaParts = (t) => String(t).split(/(?<=[,:;])\s+/).reduce((a, x) => { if (a.length && (a[a.length - 1].length < 25 || x.length < 25)) a[a.length - 1] += ' ' + x; else a.push(x); return a; }, []).map((x, i, all) => (i < all.length - 1 ? x.replace(/[,:;]$/, '.') : x)); // a sentence in the parts its commas mark, same words; each part ends on a full stop (a request ending on a comma trails off in a filled pause)
function naturalParts(t) {
  const cp = commaParts(t); if (cp.length > 1) return cp;
  const s = String(t).trim(); if (s.length <= 45) return [s];
  const trySplit = (re) => {
    let best = -1, mid = s.length / 2, m;
    while ((m = re.exec(s)) !== null) { const idx = m.index; if (idx >= 12 && s.length - idx >= 12 && (best < 0 || Math.abs(idx - mid) < Math.abs(best - mid))) best = idx; }
    return best >= 0 ? [s.slice(0, best).trim().replace(/[,:;]?$/, '.'), s.slice(best).trim()] : null;
  };
  return trySplit(/\s+(?:—|–|-|et|ou|mais|donc|car|pour|avec|quand|lorsque|où|qui|que|dont|and|or|but|so|because|when|where|which|that)\s+/gi)
    || trySplit(/(?<=,)\s+/g)
    || trySplit(/\s+(?:at|in|on|with|from|for|by|dans|sur|par|pour)\s+/gi)
    || [s];
}
const unitKey = (l, input, gen = 0, single = SINGLE) => sha('unit-1', CAMPAIGN || 'legacy', CAMPAIGN ? (REF_SHA256 || '') : '', MODEL, path.basename(REF), TAG, l, input, gen ? 'gen' + gen : '', ...(single ? ['single'] : []));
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
const made = { units: 0, cached: 0, takes: 0, dirty: [], idRejected: 0, femaleRejected: 0 };
const inflight = new Map();
let idCal = null;
function initIdentity() {
  if (!IDENTITY || idCal) return;
  const dir = setDir('en');
  const bioTakes = ['bio-1994', 'bio-2002', 'bio-2008', 'bio-2016', 'bio-2022', 'bio-2025', 'bio-2026']
    .map((b) => SCN.findTake(dir, b.replace('-', '/'), 'en'))
    .filter(Boolean)
    .map((t) => t.file);
  idCal = calibrateAnchor(REF, bioTakes);
  console.log('identity calibrated on', path.basename(REF), '(sha256 ' + (REF_SHA256 || '').slice(0, 12) + '):', JSON.stringify(idCal.calibration), 'thresholds:', JSON.stringify(idCal.thresholds));
}
// --single: the reference of the recorded sets only (no fluent fallback), and a take is clean only within 2 semitones of the old take of its chapter (f0)
function unit(l, input, gen = 0, f0 = 0) { const k = unitKey(l, input, gen); if (!inflight.has(k)) inflight.set(k, unit1(l, input, gen, k, f0)); return inflight.get(k); }
async function unit1(l, input, gen, k, f0, f0split = false) {
  const wav = path.join(UNITS, k + '.wav'), meta = path.join(UNITS, k + '.json');
  const cached = readJson(meta, null);
  if (fs.existsSync(wav) && cached && (!CAMPAIGN || (cached.campaign === CAMPAIGN && cached.refSha256 === REF_SHA256)) && (!IDENTITY || cached.idOk) && (cached.clean || arg('keep-dirty', false))) { made.cached++; return { wav, ...cached }; }
  if (!CAMPAIGN && SINGLE && !gen) { const k0 = unitKey(l, input, 0, false), m0 = readJson(path.join(UNITS, k0 + '.json'), null); if (m0 && m0.clean && m0.ref === path.basename(REF) && fs.existsSync(path.join(UNITS, k0 + '.wav'))) { made.cached++; return { wav: path.join(UNITS, k0 + '.wav'), ...m0 }; } } // a clean unit of the same reference made by an earlier run
  const all = []; let n = 0, pick = null, idRej = 0, femRej = 0;
  const take = async (alt) => { const i = n++, f = path.join(UNITS, k + '.c' + i + '.wav');
    try { fs.writeFileSync(f, await slot(() => timed(speak(alt && !SINGLE ? { ref: REF2, input: TAG2 + input } : { ref: REF, input: TAG + input }), 120000)), { mode: 0o600 });
      const stt = await slot(() => timed(transcribe(f, { language: l }), 120000));
      const c = { i, f, alt: !!alt && !SINGLE, ...judge(f, input, l, stt) };
      const hv = hesitations(f, stt); c.filled = hv.filled; c.repeat = hv.repeat; c.longpause = hv.longpause; c.stretched = hv.stretched;
      const sg = (stt && stt.segments) || [];
      if (sg.length) { const extra = tighten(readPcm(f)).pcm.length / SR - (sg[sg.length - 1].end - sg[0].start); c.extra = +extra.toFixed(2); if (extra > (FRESH ? 0.8 : 0.5)) { c.clean = false; c.score += extra * 15; } }
      if (IDENTITY && idCal) {
        const id = checkIdentity(f, idCal);
        c.idOk = id.ok; c.idReason = id.reason; c.femaleRejected = id.femaleRejected;
        c.idDist = id.timbreDist; c.dMean = id.dMean; c.dCov = id.dCov;
        c.f0Median = id.f0Median; c.f0DeltaSt = id.f0DeltaSt; c.pitchRangeSt = id.pitchRangeSt;
        if (!id.ok) { idRej++; made.idRejected++; if (id.femaleRejected) { femRej++; made.femaleRejected++; } }
      } else {
        c.idOk = true; c.idReason = 'unchecked'; c.femaleRejected = false; c.idDist = 0; c.f0DeltaSt = 0;
      }
      if (FRESH) {
        const hesBlock = IDENTITY ? (c.filled > 0 || c.repeat > 0 || c.steady > 0 || c.longpause > 0) : (c.filled > 0 || c.repeat > 0);
        c.score = +(c.filled * 100 + c.repeat * 50 + c.longpause * 15 + c.steady * 10 + (c.runaway ? 100 : 0) + c.err * 100 + c.hes * 2 + (c.extra > 0.8 ? c.extra * 15 : 0) + (c.femaleRejected ? 10000 : 0) + (!c.idOk ? 500 : 0) + c.idDist * 20 + Math.abs(c.f0DeltaSt) * 5).toFixed(2);
        c.clean = !c.runaway && !hesBlock && c.err <= 0.12 && !(c.extra > 0.8) && c.idOk;
      }
      if (/mtl/i.test(input)) { const nn = hv.ev.filter((e) => !(e.k === 'stretched' && isDev(e.w))).length, sp = devSpan(stt.segments || [])[0]; c.score -= (c.hes - nn) * 10; c.hes = nn; c.dm = sp ? sp.dur : null; c.clean = !c.runaway && (FRESH ? (c.filled === 0 && c.repeat === 0 && (!IDENTITY || (c.steady === 0 && c.longpause === 0))) : (c.hes === 0 && c.steady === 0)) && c.err <= 0.12 && c.idOk && !!sp && sp.dur <= DEV_MAX && sp.gap <= 0.1 && sp.before <= 0.25; c.score += sp ? Math.max(0, sp.dur - 0.9) * 30 + sp.gap * 50 : 30; }
      if (IDENTITY && !c.idOk) c.clean = false;
      if (SINGLE && f0) { c.st = +(12 * Math.log2((measure(f).f0Median || f0) / f0)).toFixed(2); c.score += Math.abs(c.st) * 5; if (Math.abs(c.st) > 2) c.clean = false; }
      all.push(c); return c; }
    catch (e) { fs.rmSync(f, { force: true }); if (/^(401|403)/.test(e.message)) { console.error('key refused'); process.exit(1); } console.log('  take failed', k.slice(0, 8), String(e.message).slice(0, 120)); return null; } };
  const byAnchor = (a, b) => (a.femaleRejected !== b.femaleRejected ? (a.femaleRejected ? 1 : -1) : a.idOk !== b.idOk ? (a.idOk ? -1 : 1) : (a.idDist + 0.15 * Math.abs(a.f0DeltaSt)) - (b.idDist + 0.15 * Math.abs(b.f0DeltaSt)) || a.score - b.score);
  try {
    const maxRounds = f0split && FRESH ? Math.min(ROUNDS, 15) : ROUNDS;
    for (let r = 0; r < maxRounds && !pick; r++) {
      const batch = PER_ROUND === 1 ? [await take(false)] : await Promise.all(Array.from({ length: PER_ROUND }, () => take(!SINGLE && r >= 2)));
      pick = batch.filter((c) => c && c.clean).sort(byAnchor)[0] || null;
    }
    if (!pick) pick = [...all].sort((a, b) => (a.femaleRejected !== b.femaleRejected ? (a.femaleRejected ? 1 : -1) : a.idOk !== b.idOk ? (a.idOk ? -1 : 1) : a.score - b.score))[0];
    if (!pick) throw new Error('no take for: ' + input.slice(0, 60));
    if (SINGLE && !pick.clean && !f0split) { // no clean take: the unit is said in the parts its natural boundaries mark, each one made and checked alone; kept when cleaner
      const parts = naturalParts(input);
      if (parts.length > 1) { const us = await Promise.all(parts.map((p2) => unit1(l, p2, gen, unitKey(l, p2, gen), f0, true))), hes = us.reduce((q, u) => q + (u.hes || 0) + (u.steady || 0), 0), fil = us.reduce((q, u) => q + (u.filled ?? u.hes ?? 0), 0), splitIdOk = us.every((u) => u.idOk !== false), splitFem = us.some((u) => u.femaleRejected);
        const betterIdentity = (!pick.idOk && splitIdOk) || (pick.femaleRejected && !splitFem);
        if (us.every((u) => u.clean) || betterIdentity || (splitIdOk && (fil < (pick.filled ?? pick.hes) || hes < pick.hes + pick.steady))) { const xs = us.map((u) => readPcm(u.wav)), G = Math.round(0.12 * SR), allx = new Int16Array(xs.reduce((q, y, i) => q + y.length + (i ? G : 0), 0)); let at = 0; xs.forEach((y, i) => { if (i) at += G; allx.set(fade(y), at); at += y.length; }); writeWav(wav, allx);
          const idCheck = idCal ? checkIdentity(wav, idCal) : null;
          const m2 = { unitKey: k, input, lang: l, gen, campaign: CAMPAIGN || null, ref: path.basename(REF), refSha256: REF_SHA256, model: MODEL, takes: n + us.reduce((q, u) => q + (u.takes || 0), 0), clean: us.every((u) => u.clean), filled: fil, hes: us.reduce((q, u) => q + (u.hes || 0), 0), steady: us.reduce((q, u) => q + (u.steady || 0), 0), err: Math.max(...us.map((u) => u.err || 0)), sec: +(allx.length / SR).toFixed(2), split: parts.length, idOk: idCheck ? idCheck.ok : splitIdOk, femaleRejected: idCheck ? idCheck.femaleRejected : splitFem, idDist: idCheck ? idCheck.timbreDist : +(Math.max(...us.map((u) => u.idDist || 0))).toFixed(4), f0Median: idCheck ? idCheck.f0Median : null, f0DeltaSt: idCheck ? idCheck.f0DeltaSt : null, pitchRangeSt: idCheck ? idCheck.pitchRangeSt : null, idRejected: idRej + us.reduce((q, u) => q + (u.idRejected || 0), 0), femaleRejectedCount: femRej + us.reduce((q, u) => q + (u.femaleRejectedCount || 0), 0), splitParts: us.map((u) => ({ unitKey: u.unitKey, campaign: u.campaign, ref: u.ref, refSha256: u.refSha256, model: u.model, takes: u.takes, clean: u.clean, filled: u.filled ?? 0, hes: u.hes, idOk: u.idOk, idDist: u.idDist, f0Median: u.f0Median, f0DeltaSt: u.f0DeltaSt, idRejected: u.idRejected || 0, femaleRejectedCount: u.femaleRejectedCount || 0 })) }; writeJson(meta, m2);
          made.units++; made.takes += n; if (!m2.clean) made.dirty.push(input.slice(0, 70)); console.log('  unit', l, k.slice(0, 8), 'split in ' + parts.length, m2.clean ? 'clean' : 'BEST KEPT filled ' + m2.filled + ' hes ' + m2.hes, 'idDist ' + m2.idDist, '· ' + input.slice(0, 50)); return { wav, ...m2 }; } } }
    const t = tighten(readPcm(pick.f)); writeWav(wav, t.pcm);
    made.takes += n;
    const m = { unitKey: k, input, lang: l, gen, campaign: CAMPAIGN || null, st: pick.st, dm: pick.dm, ref: path.basename(pick.alt ? REF2 : REF), refSha256: pick.alt ? null : REF_SHA256, model: MODEL, takes: n, clean: pick.clean, filled: pick.filled || 0, hes: pick.hes, steady: pick.steady, err: pick.err, sec: +(t.pcm.length / SR).toFixed(2), cut: t.cut, idOk: pick.idOk, idReason: pick.idReason, femaleRejected: pick.femaleRejected, idDist: pick.idDist, dMean: pick.dMean, dCov: pick.dCov, f0Median: pick.f0Median, f0DeltaSt: pick.f0DeltaSt, pitchRangeSt: pick.pitchRangeSt, idRejected: idRej, femaleRejectedCount: femRej, scores: all.map((c) => c.score) }; writeJson(meta, m);
    made.units++; if (!m.clean) made.dirty.push(input.slice(0, 70)); if (pick.alt) made.alt = (made.alt || 0) + 1; console.log('  unit', l, k.slice(0, 8), n + ' take(s)' + (pick.alt ? ' (fluent reference)' : ''), m.clean ? 'clean' : 'BEST KEPT filled ' + m.filled + ' hes ' + m.hes + ' err ' + m.err + ' id ' + m.idReason, 'idDist ' + m.idDist + ' f0 ' + m.f0Median + 'Hz (' + (m.f0DeltaSt >= 0 ? '+' : '') + m.f0DeltaSt + 'st)', m.sec + ' s', '· ' + input.slice(0, 45));
    return { wav, ...m };
  } finally { for (const c of all) fs.rmSync(c.f, { force: true }); }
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
  const o = j.src ? oldTake(j.src, j.id, j.lang, j.old) : null, gens = {}, seenU = new Map(); let best = null;
  // an old sentence the transcript does not place is synthesised like a new one
  const ps = j.pieces.map((p, n) => (p.old && (!o || !o.al || o.al.sents[p.old[0]].s == null || o.al.sents[p.old[1]].e == null) ? { tts: j.now[n], fallback: true } : p));
  for (let pass = 0; ; pass++) {
    const parts = [], marks = []; let t = LEAD;
    for (let n = 0; n < ps.length; n++) {
      const p = ps[n]; let x;
      if (p.old) x = oldPiece(o, p.old[0], p.old[1]);
      else { const us = await Promise.all(((gens[n] || 0) >= 2 ? naturalParts(p.tts) : [p.tts]).flatMap((part) => unitsOf(part, j.lang)).map((u) => unit(j.lang, u, gens[n] || 0, o ? o.f0 : 0))), xs = us.map((u) => readPcm(u.wav)); p.units = us.map((u) => ({ unitKey: u.unitKey, campaign: u.campaign, ref: u.ref, refSha256: u.refSha256, model: u.model, takes: u.takes, clean: u.clean, filled: u.filled ?? 0, hes: u.hes, steady: u.steady, err: u.err, idOk: u.idOk ?? true, idDist: u.idDist ?? null, f0Median: u.f0Median ?? null, f0DeltaSt: u.f0DeltaSt ?? null, pitchRangeSt: u.pitchRangeSt ?? null, idRejected: u.idRejected || 0, femaleRejectedCount: u.femaleRejectedCount || 0, split: u.split || 0, splitParts: u.splitParts || null }));
        for (const u of p.units) seenU.set(u.unitKey, u.takes || 0);
        const all = new Int16Array(xs.reduce((s, y, q) => s + y.length + (q ? Math.round(0.3 * SR) : 0), 0)); let at = 0; xs.forEach((y, q) => { if (q) at += Math.round(0.3 * SR); all.set(fade(y), at); at += y.length; });
        x = gain(all, Math.max(-12, Math.min(12, (o ? o.db : -24) - speechDb(all)))); }
      fade(x); marks.push({ n, s: t, e: t + x.length / SR, kind: p.old ? 'old' : 'new' }); parts.push(x); t += x.length / SR + (n < ps.length - 1 ? GAP[j.lang] - 0.09 : TAIL);
    }
    let y = new Int16Array(Math.round(t * SR)); marks.forEach((m, q) => y.set(parts[q], Math.round(m.s * SR)));
    const raw = path.join(W, 'work', j.key + '.raw.wav'), out = path.join(W, 'work', j.key + '.wav'), js = path.join(W, 'work', j.key + '.json'); writeWav(raw, y); level(raw, out); fs.rmSync(raw, { force: true });
    let stt = await slot(() => timed(transcribe(out, { language: j.lang }), 180000)); calls.final = (calls.final || 0) + 1; writeJson(js, stt);
    let h = hesitations(out, stt); { const keep = h.ev.filter((e) => !(e.k === 'stretched' && isDev(e.w))); h = { ...h, ev: keep, total: keep.length, stretched: keep.filter((e) => e.k === 'stretched').length }; } // devMTL is judged on its span (below), not by the stretch detector
    let al = AL.align(j.now, stt.segments, j.lang), ev = h.ev.map((e) => { const m = marks.find((m) => e.at >= m.s - 0.15 && e.at <= m.e + 0.15) || marks[marks.length - 1]; return { k: e.k, at: +e.at.toFixed(2), piece: m.n, kind: m.kind, after: e.after || e.w, gap: e.gap }; });
    const bad = [...new Set(ev.filter((e) => (j.fresh ? (e.k === 'filled' || e.k === 'repeat') : (e.kind === 'new' || e.k === 'filled' || e.k === 'repeat'))).map((e) => e.piece))]; // in fresh mode: only filled/repeat trigger a chapter-level redo
    // the pass with the fewest hesitations is the one kept (a later pass is not always better)
    const cur = { score: (h.filled + h.repeat) * 3 + h.total, y, stt, h, al, ev, ps: ps.map((p) => ({ ...p })) }; if (!best || cur.score < best.score) { fs.copyFileSync(out, out + '.best'); best = cur; }
    if (bad.length && pass < PASSES - 1) { for (const n of bad) { if (ps[n].old) ps[n] = { tts: j.now[n], redone: true }; else gens[n] = (gens[n] || 0) + 1; } console.log('  redo', j.id, j.lang, 'sentence(s)', bad.join(','), ev.map((e) => e.k + '/' + e.kind).join(',')); continue; }
    if (best !== cur) { fs.copyFileSync(out + '.best', out); ({ y, stt, h, al, ev } = best); ps.splice(0, ps.length, ...best.ps); writeJson(js, stt); } fs.rmSync(out + '.best', { force: true });
    let ct = { maxLufs: 0, maxSt: 0 }; try { if (j.now.length > 1) ct = continuity(out, { id: j.id, lang: j.lang, sents: j.now, stt }); } catch (e) { ct = { maxLufs: null, maxSt: null }; }
    const mt = measureTake(out);
    const gaps = []; for (let q = 1; q < stt.segments.length; q++) gaps.push(stt.segments[q].start - stt.segments[q - 1].end);
    const unitProvs = ps.flatMap((p) => p.units || []), totalTries = [...seenU.values()].reduce((s, v) => s + v, 0);
    const unitOk = (u) => u.campaign === CAMPAIGN && u.refSha256 === REF_SHA256 && u.ref === path.basename(REF) && (!u.splitParts || u.splitParts.every((sp) => sp.campaign === CAMPAIGN && sp.refSha256 === REF_SHA256 && sp.ref === path.basename(REF)));
    const noCrossCampaignReuse = { verified: !!j.fresh && ps.every((p) => !p.old) && unitProvs.every(unitOk), reusedOldSentences: ps.filter((p) => p.old).length, reusedExternalUnits: unitProvs.filter((u) => !unitOk(u)).length, allSegmentsInCampaign: unitProvs.every(unitOk), campaign: CAMPAIGN || null, referenceSha256: REF_SHA256, unitCount: unitProvs.length, units: unitProvs };
    rep[j.key] = { id: j.id, lang: j.lang, scenario: j.scenario, sharedWith: j.sharedWith || [], campaign: CAMPAIGN || null, date: new Date().toISOString(), ref: path.basename(REF), refSha256: REF_SHA256, model: MODEL, sttModel: STT_MODEL, settings: fixedSettings(),
      devmtl: devSpan(stt.segments), sec: +(y.length / SR).toFixed(2), lufs: mt.lufs, lra: mt.lra, peakDb: mt.peakDb, sentences: j.now.length, synthesised: ps.filter((p) => p.tts).length, reused: ps.filter((p) => p.old).length, fallback: ps.filter((p) => p.fallback).length, redoneOld: ps.filter((p) => p.redone).length, passes: pass + 1,
      filled: h.filled, longpause: h.longpause, stretched: h.stretched, repeat: h.repeat, hes: h.total, hesNew: ev.filter((e) => e.kind === 'new').length, hesOld: ev.filter((e) => e.kind === 'old').length, events: ev, steady: h.steady, align: al.ratio, unplaced: al.sents.filter((s) => s.s == null).length,
      maxPause: +Math.max(0, ...gaps).toFixed(2), maxLufsJump: ct.maxLufs, maxStJump: ct.maxSt, unitTakes: unitProvs.map((u) => u.takes), tries: { total: totalTries, perUnit: unitProvs.map((u) => u.takes), passes: pass + 1, cutFillers: 0 }, cutFillers: 0, unitsNotClean: unitProvs.filter((u) => !u.clean).length, text: j.now, transcription: stt.text, noCrossCampaignReuse };
    console.log((j.id + ' ' + j.lang).padEnd(26), rep[j.key].sec + ' s', mt.lufs + ' LUFS', 'new ' + rep[j.key].synthesised, 'kept ' + rep[j.key].reused, 'hes ' + h.total + ' (filled ' + h.filled + ', new ' + rep[j.key].hesNew + ')', 'align ' + al.ratio, 'max pause ' + rep[j.key].maxPause, 'dLU ' + ct.maxLufs, rep[j.key].unplaced ? 'UNPLACED ' + rep[j.key].unplaced : '');
    return { out, js };
  }
}
const nextTake = (dir, id, l) => { const b = base(id, l) + '.'; let n = 0; if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) if (f.startsWith(b)) { const m = /\.t(\d+)\./.exec(f); if (m) n = Math.max(n, +m[1] + 1); } return n; };
const provFile = (j) => (j.scenario === SCN.FULL ? path.join(PROV, base(j.id, j.lang) + '.json') : path.join(PROV, 'scenarios', j.scenario, base(j.id, j.lang) + '.json'));
function cleanProvenanceForLangs(langs) {
  const exts = langs.map((l) => '.' + l + '.json');
  const walk = (d) => {
    if (!fs.existsSync(d)) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (exts.some((x) => e.name.endsWith(x))) fs.rmSync(p, { force: true });
    }
  };
  walk(PROV);
}
function writeProvenance(j, r, wavFile) {
  const pf = provFile(j);
  const scenarios = j.scenario === SCN.FULL ? [SCN.FULL, ...(j.sharedWith || [])] : [j.scenario];
  const us = (r.noCrossCampaignReuse && r.noCrossCampaignReuse.units) || [];
  const dists = us.map((u) => u.idDist).filter((d) => d != null && Number.isFinite(d)).sort((a, b) => a - b);
  const identity = idCal ? {
    anchorSha256: REF_SHA256,
    calibration: idCal.calibration,
    thresholds: idCal.thresholds,
    unitDistances: us.map((u) => u.idDist),
    minDist: dists.length ? dists[0] : null,
    medianDist: dists.length ? dists[Math.floor(dists.length / 2)] : null,
    maxDist: dists.length ? dists[dists.length - 1] : null,
    rejectedForIdentity: us.reduce((s, u) => s + (u.idRejected || 0), 0),
    rejectedAsFemale: us.reduce((s, u) => s + (u.femaleRejectedCount || 0), 0),
  } : undefined;
  const obj = { chapter: j.id, lang: j.lang, scenario: j.scenario, scenarios, campaign: r.campaign, date: r.date,
    reference: { file: path.relative(path.join(P, '..'), REF), name: path.basename(REF), sha256: REF_SHA256 },
    model: r.model, sttModel: r.sttModel, settings: r.settings, text: j.now, transcription: r.transcription, filledPauses: r.filled,
    tries: r.tries, ...(identity ? { identity } : {}),
    audio: { takeFile: path.relative(P, wavFile), sha256: fileSha256(wavFile), sec: r.sec, lufs: r.lufs, lra: r.lra, peakDb: r.peakDb, alignRatio: r.align, maxPause: r.maxPause, maxLufsJump: r.maxLufsJump, maxStJump: r.maxStJump },
    noCrossCampaignReuse: r.noCrossCampaignReuse };
  writeJson(pf, obj, 0o644);
  r.provenanceFile = path.relative(P, pf);
}
function install(j, made, rep) {
  if (!j.dest) return null; fs.mkdirSync(j.dest, { recursive: true, mode: 0o700 });
  const marker = path.join(j.dest, base(j.id, j.lang) + '.scenario-take'), cur = readJson(marker, null);
  const n = cur && cur.key === j.key ? cur.t : Math.max(1, nextTake(j.dest, j.id, j.lang)), f = path.join(j.dest, base(j.id, j.lang) + '.syn.t' + n + '.wav');
  fs.copyFileSync(made.out, f); fs.chmodSync(f, 0o600); fs.copyFileSync(made.js, f.replace(/\.wav$/, '.json')); writeJson(marker, { key: j.key, campaign: j.campaign || null, old: sha(JSON.stringify(j.old)), t: n, scenario: j.scenario, at: new Date().toISOString() });
  rep[j.key].installed = [path.relative(P, f)];
  if (j.fresh) { fs.rmSync(made.out, { force: true }); fs.rmSync(made.js, { force: true }); }
  return f;
}
async function cutFillersOnFile(file, late = 0) {
  const m = /^(.*)\.(fr|en)\.syn\.t(\d+)\.wav$/.exec(path.basename(file)), l = m[2], stt0 = readJson(file.replace(/\.wav$/, '.json'), null), ev = hesitations(file, stt0).ev.filter((e) => e.k === 'filled'), x = readPcm(file);
  if (!ev.length) return null;
  const cuts = ev.map((e) => { const W = stt0.segments, i = W.findIndex((w) => Math.abs(w.end - e.at) < 1e-6 && w.text.trim() === e.after); if (i < 0 || !W[i + 1]) return null; const b = W[i].end, a2 = W[i + 1].start; return [quietest(x, b - 0.04 + late, b + 0.1 + late), quietest(x, a2 - 0.1, a2 + 0.04), e]; }).filter((c) => c && c[1] > c[0]).sort((p, q) => p[0] - q[0]);
  if (!cuts.length) return null;
  const parts = []; let at = 0; for (const [ca, cb] of cuts) { parts.push(fade(x.slice(at, ca))); parts.push(new Int16Array(Math.round(0.2 * SR))); at = cb; } parts.push(fade(x.slice(at)));
  const y = new Int16Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { y.set(p, o); o += p.length; }
  const out = file.replace(/\.t\d+\.wav$/, '.t' + (+m[3] + 1) + '.wav'); writeWav(out, y); const stt = await slot(() => timed(transcribe(out, { language: l }), 180000)); calls.final = (calls.final || 0) + 1; writeJson(out.replace(/\.wav$/, '.json'), stt);
  let h = hesitations(out, stt); { const keep = h.ev.filter((e) => !(e.k === 'stretched' && isDev(e.w))); h = { ...h, ev: keep, total: keep.length, stretched: keep.filter((e) => e.k === 'stretched').length }; }
  const words = (t) => String(t.text || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).join(' '), sameWords = words(stt0) === words(stt);
  const mk = path.join(path.dirname(file), m[1] + '.' + l + '.scenario-take'), mm = readJson(mk, null); if (mm) writeJson(mk, { ...mm, t: +m[3] + 1, cutFillers: cuts.length });
  console.log(path.basename(out), 'cut', cuts.map(([ca, cb, e]) => 'after « ' + e.after + ' » ' + ((cb - ca) / SR).toFixed(2) + ' s -> 0.20 s').join('; '), '| filled now', h.filled, 'hes', h.total, h.ev.map((e) => e.k + '@' + e.at.toFixed(1) + ' ' + (e.after || e.w)).join(','), '| same words:', sameWords, sameWords ? '' : '\n  before: ' + words(stt0) + '\n  after:  ' + words(stt));
  return { out, stt, h, cuts: cuts.length, sec: +(y.length / SR).toFixed(2), sameWords };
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
if (cmd === 'plan') { const p = plan(); show(p); if (p.jobs.length || !fs.existsSync(PLAN)) writeJson(PLAN, p); console.log('plan: ' + path.relative(P, PLAN), p.fresh ? '(fresh campaign ' + p.campaign + ', ref sha256 ' + p.refSha256 + ')' : ''); }
else if (cmd === 'make') {
  const p = readJson(arg('plan') ? path.resolve(String(arg('plan'))) : PLAN, null); if (!p) { console.error('no plan: run `plan` first'); process.exit(2); }
  if (!fs.existsSync(REF)) { console.error('reference recording missing'); process.exit(2); }
  if (p.fresh && p.campaign) CAMPAIGN = p.campaign;
  if (p.identity) IDENTITY = true;
  if (Array.isArray(p.langs) && p.langs.length) LANGS = p.langs;
  if (p.fresh) { FRESH = true; TAG = ''; SINGLE = true; ROUNDS = +arg('rounds', IDENTITY ? 15 : 30); PER_ROUND = +arg('per-round', IDENTITY ? 2 : 1); PASSES = +arg('passes', 2); }
  if (p.refSha256 && p.refSha256 !== REF_SHA256) { console.error('reference sha256 mismatch'); process.exit(2); }
  initIdentity();
  const prevRep = readJson(REPORT, {}), rep = p.fresh ? Object.fromEntries(Object.entries(prevRep).filter(([, v]) => v && v.campaign === CAMPAIGN)) : prevRep;
  const byKey = new Map(); for (const j of p.jobs) if (!byKey.has(j.key)) byKey.set(j.key, j);
  const only = arg('only') ? String(arg('only')).split(',') : null, list = [...byKey.values()].filter((j) => !only || only.includes(j.id)), done = new Map(), q = [...list];
  if (p.fresh && !only) cleanProvenanceForLangs(LANGS);
  await Promise.all(Array.from({ length: +arg('chapters', 6) }, async () => { while (q.length) { const j = q.shift(); try { done.set(j.key, await chapter(j, rep)); writeJson(REPORT, rep); } catch (e) { console.log('FAIL', j.id, j.lang, String(e.message).slice(0, 200)); } } }));
  for (const j of p.jobs) { if (rep[j.key]) rep[j.key].installed = []; }
  for (const j of p.jobs) if (done.has(j.key)) {
    let finalWav = install(j, done.get(j.key), rep);
    for (let cf = 0; j.fresh && finalWav && rep[j.key].filled > 0 && cf < 2; cf++) {
      const cutRes = await cutFillersOnFile(finalWav, +arg('late', cf * 0.03));
      if (!cutRes) break;
      fs.rmSync(finalWav, { force: true }); fs.rmSync(finalWav.replace(/\.wav$/, '.json'), { force: true });
      finalWav = cutRes.out;
      const r = rep[j.key], mt2 = measureTake(finalWav), al2 = AL.align(j.now, cutRes.stt.segments, j.lang);
      let ct2 = { maxLufs: 0, maxSt: 0 }; try { if (j.now.length > 1) ct2 = continuity(finalWav, { id: j.id, lang: j.lang, sents: j.now, stt: cutRes.stt }); } catch {}
      const gaps2 = []; for (let g = 1; g < cutRes.stt.segments.length; g++) gaps2.push(cutRes.stt.segments[g].start - cutRes.stt.segments[g - 1].end);
      r.installed = [path.relative(P, finalWav)]; r.sec = cutRes.sec; r.lufs = mt2.lufs; r.lra = mt2.lra; r.peakDb = mt2.peakDb;
      r.filled = cutRes.h.filled; r.longpause = cutRes.h.longpause; r.stretched = cutRes.h.stretched; r.repeat = cutRes.h.repeat; r.hes = cutRes.h.total;
      r.steady = cutRes.h.steady; r.align = al2.ratio; r.unplaced = al2.sents.filter((s) => s.s == null).length;
      r.maxPause = +Math.max(0, ...gaps2).toFixed(2); r.maxLufsJump = ct2.maxLufs; r.maxStJump = ct2.maxSt;
      r.cutFillers = (r.cutFillers || 0) + cutRes.cuts; r.tries.cutFillers = r.cutFillers; r.transcription = cutRes.stt.text; r.date = new Date().toISOString();
    }
    if (j.fresh && finalWav) writeProvenance(j, rep[j.key], finalWav);
  }
  for (const c of p.copies) { fs.mkdirSync(c.dest, { recursive: true, mode: 0o700 }); const f = path.join(c.dest, path.basename(c.src)), tr = AL.findTranscript(c.src, c.id, c.lang); fs.copyFileSync(c.src, f); if (tr) fs.copyFileSync(tr.file, f.replace(/\.[^.]+$/, '.json')); console.log('copy', c.scenario, c.id, c.lang, '(take kept as it is)'); }
  writeJson(REPORT, rep);
  if (p.fresh && done.size === list.length) {
    for (const f of fs.readdirSync(UNITS)) if (f.endsWith('.wav')) fs.rmSync(path.join(UNITS, f), { force: true });
    for (const f of fs.readdirSync(path.join(W, 'work'))) fs.rmSync(path.join(W, 'work', f), { force: true });
    console.log('cleaned intermediate WAVs in units/ and work/');
  }
  console.log('\nunits made', made.units, 'from cache', made.cached, 'takes', made.takes, 'with the fluent reference', made.alt || 0, 'idRejected', made.idRejected, 'femaleRejected', made.femaleRejected, 'not clean', made.dirty.length, made.dirty, '· api calls', JSON.stringify(calls), '· chapters', done.size + '/' + list.length);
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
    const res = await cutFillersOnFile(file, +arg('late', 0));
    if (!res) console.log(path.basename(file), 'no filled pause');
  }
}
else if (cmd === 'apply') { for (const n of String(arg('scenarios', 'full-track,fast-track')).split(',')) { const r = apply(n); console.log(n + ': ' + r.chapters.length + ' chapter(s) now speak their own lines'); for (const x of r.notes) console.log('  ' + x); } }
else if (cmd === 'report') {
  const rep = readJson(REPORT, {}), rows = Object.values(rep), sum = (k) => rows.reduce((s, r) => s + (r[k] || 0), 0);
  for (const r of rows) console.log((r.id + ' ' + r.lang).padEnd(26), String(r.sec).padStart(6) + ' s', 'new ' + r.synthesised, 'kept ' + r.reused, 'hes ' + r.hes, '(new ' + r.hesNew + ', old ' + r.hesOld + ')', 'filled ' + r.filled, 'align ' + r.align, 'max pause ' + r.maxPause, 'dLU ' + r.maxLufsJump, 'dSt ' + r.maxStJump);
  console.log('TOTAL', JSON.stringify({ takes: rows.length, sec: +sum('sec').toFixed(1), synthesised: sum('synthesised'), reused: sum('reused'), filled: sum('filled'), longpause: sum('longpause'), stretched: sum('stretched'), repeat: sum('repeat'), hesNew: sum('hesNew'), hesOld: sum('hesOld'), unitsNotClean: sum('unitsNotClean'), maxPause: Math.max(...rows.map((r) => r.maxPause)) }));
}
else { console.error('usage: scenario-takes.mjs plan | make | apply | report'); process.exit(2); }
