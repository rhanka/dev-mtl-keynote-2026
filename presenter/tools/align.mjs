// Places the sentences and the cue words of the script on the word-timed transcript of a take (speech-to-text output
// of presenter/voice/stt.mjs: { segments: [{ text, start, end }] }, one segment per word). Node only, no dependency.
// The script and the transcript are both written as spoken (numbers in words), reduced to letters and digits, and
// aligned letter by letter (global alignment): "GraphRAG" against "Graph RAG", "l'ERP" against "le RP" or a misheard
// word cost a few letters and do not move the words around them.
import fs from 'node:fs'; import path from 'node:path';
import { speakFor } from '../voice/speak-text.mjs';
export const MIN_MATCH = 0.8;          // share of the script's letters found in the transcript, under which the take falls back to the pause method
export const MIN_SENTENCE = 0.5;       // same, for one sentence: under it the sentence keeps its pause-method window
export const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const clock = (s, lang) => (lang === 'fr' ? String(s).replace(/(\d+)\s*h\s*(\d+)?(?![\p{L}\d])/giu, (_, h, m) => h + ' heures ' + (m || '')) : String(s));   // 13h15 as it is said
export const tokens = (s, lang) => norm(speakFor(lang)(clock(s, lang))).split(' ').filter(Boolean);

// Where the transcript of a take is: next to the take (<take>.json), in <dir>/stt/, or, for a set made by
// voice/clone-v2.mjs, the transcript of the candidate that was installed as the take (report.json names it; the take is
// that candidate with a plain gain, so the times are the same: checked on the durations by the caller).
export function findTranscript(takeFile, id, lang) {
  const dir = path.dirname(takeFile), base = path.basename(takeFile).replace(/\.[^.]+$/, ''), read = (f) => { try { const j = JSON.parse(fs.readFileSync(f, 'utf8')); return j && Array.isArray(j.segments) && j.segments.length ? { file: f, segments: j.segments } : null; } catch { return null; } };
  for (const f of [path.join(dir, base + '.json'), path.join(dir, 'stt', base + '.json')]) { const t = read(f); if (t) return t; }
  try {
    const r = JSON.parse(fs.readFileSync(path.join(dir, 'report.json'), 'utf8')).chapters[id]; if (!r || r.pick == null) return null;
    const c = path.join(dir, 'cand', id.replace('/', '-') + '.' + lang + '.c' + r.pick), t = read(c + '.json'); if (!t) return null;
    t.audio = fs.existsSync(c + '.wav') ? c + '.wav' : null; return t;
  } catch { return null; }
}

// → { ok, ratio, sents: [{ s, e, ratio, exact }], wordTime(i, word) }
//   s = start of the first word of sentence i, e = end of its last word (seconds in the take); exact = false when the
//   first word itself was not found and the next found word of the sentence gave the time; null when the sentence is
//   under MIN_SENTENCE. wordTime(i, word) = start of the first occurrence of `word` (one or several words) in sentence i.
export function align(sents, segments, lang) {
  const A = [], tok = [], B = [], segOf = [];           // script letters (+ their token), transcript letters (+ their word)
  sents.forEach((s, i) => tokens(s, lang).forEach((w) => { tok.push({ i, w, a: A.length, n: w.length }); for (const ch of w) A.push(ch.charCodeAt(0)); }));
  segments.forEach((g, k) => { for (const ch of tokens(g.text, lang).join('')) { B.push(ch.charCodeAt(0)); segOf.push(k); } });
  const n = A.length, m = B.length, W = m + 1, tb = new Uint8Array((n + 1) * W); let prev = new Int32Array(W), cur = new Int32Array(W);
  for (let j = 1; j <= m; j++) { prev[j] = -j; tb[j] = 2; }
  for (let i = 1; i <= n; i++) {
    cur[0] = -i; tb[i * W] = 1; const a = A[i - 1];
    for (let j = 1; j <= m; j++) { const d = prev[j - 1] + (a === B[j - 1] ? 2 : -2), u = prev[j] - 1, l = cur[j - 1] - 1; if (d >= u && d >= l) { cur[j] = d; tb[i * W + j] = 0; } else if (u >= l) { cur[j] = u; tb[i * W + j] = 1; } else { cur[j] = l; tb[i * W + j] = 2; } }
    const t = prev; prev = cur; cur = t;
  }
  const map = new Int32Array(n).fill(-1); let matched = 0;
  for (let i = n, j = m; i > 0 || j > 0;) { const d = tb[i * W + j]; if (d === 0) { if (A[i - 1] === B[j - 1]) { map[i - 1] = j - 1; matched++; } i--; j--; } else if (d === 1) i--; else j--; }
  // a token is found when at least half of its letters are; its time is the start of the earliest transcript word it touches
  for (const t of tok) { let hit = 0, first = -1, last = -1; for (let k = t.a; k < t.a + t.n; k++) if (map[k] >= 0) { hit++; if (first < 0) first = segOf[map[k]]; last = segOf[map[k]]; } t.hit = hit; t.ok = hit * 2 >= t.n; t.first = first; t.last = last; }
  const out = sents.map((_, i) => {
    const ts = tok.filter((t) => t.i === i), found = ts.filter((t) => t.ok), letters = ts.reduce((x, t) => x + t.n, 0), hit = ts.reduce((x, t) => x + t.hit, 0), ratio = letters ? hit / letters : 0;
    if (!found.length || ratio < MIN_SENTENCE) return { s: null, e: null, ratio: +ratio.toFixed(2), exact: false };
    return { s: segments[found[0].first].start, e: segments[found[found.length - 1].last].end, ratio: +ratio.toFixed(2), exact: found[0] === ts[0] };
  });
  const ratio = n ? matched / n : 0;
  const wordTime = (i, word) => {
    const w = tokens(word, lang), ts = tok.filter((t) => t.i === i); if (!w.length) return null;
    for (let k = 0; k + w.length <= ts.length; k++) if (w.every((x, q) => ts[k + q].w === x)) { const hit = ts.slice(k, k + w.length).find((t) => t.ok); return hit ? segments[hit.first].start : null; }
    return undefined;                                 // the word is not in the sentence of the script
  };
  return { ok: ratio >= MIN_MATCH, ratio: +ratio.toFixed(3), sents: out, wordTime };
}
// Is `word` in sentence `s` of the script (same reading as the alignment)?
export const hasWord = (s, word, lang) => { const w = tokens(word, lang), ts = tokens(s, lang); for (let k = 0; w.length && k + w.length <= ts.length; k++) if (w.every((x, q) => ts[k + q] === x)) return true; return false; };
