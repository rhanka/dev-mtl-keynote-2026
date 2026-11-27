// Text form of the narration script, shared by the local editor (browser) and the local server (Node). Pure functions.
// The whole presentation is ONE text with three special characters:
//   §  start of a slide chapter (followed, in the editor, by its id)      ¶  end of a sentence / subtitle
//   ◆  a sync point: an action of the chapter (cue) fires when the voice reaches it
// A document is, per language, [{ id, text, refs }]: `text` holds the sentences with ¶ and ◆, `refs[n]` names the cue of the
// n-th ◆ of the text as '<chapter id>#<index in that chapter's cues>' (null = a ◆ typed by hand, bound by bindOrphans).
// `T` is presenter/src/timing.js (plain, wordShare).
// Plain spaces only: the non-breaking spaces of French typography are text.
export const tidy = (s) => String(s).replace(/[ \t\r\n]+/g, ' ').replace(/^ | $/g, '');
export const SECT = '§', PARA = '¶', CUE = '◆';
export const LANGS = ['fr', 'en'];
const BANNED = new RegExp(String.fromCharCode(104, 111, 110, 110) + '[\\u00eae]te', 'i'); // owner rule, same test as presenter/tools/build.mjs

/** Short name of an action, for the list next to the text. */
export function cueLabel(q) {
  const s = q.send, parts = [];
  if (s) parts.push(s.type === 'station' ? 'station ' + (s.id || '(aucune)') : s.type === 'next' ? 'étape ' + (s.sub != null ? s.sub : '') : s.type === 'beat' ? 'temps ' + s.beat : s.type === 'anim' ? 'animation ' + s.anim : s.type === 'clip' ? 'clip' : s.type === 'play' ? 'lecture du slide' : String(s.type));
  if (q.gesture) parts.push('geste ' + q.gesture); if (q.gaze) parts.push('regard ' + q.gaze); if (q.emotion) parts.push('émotion ' + q.emotion);
  if (q.wait) parts.push('pause'); if (q.breath) parts.push('respiration ' + q.breath + ' s');
  return parts.join(' · ').trim() || 'action';
}
const wordOf = (q, lang) => (q.word == null ? null : typeof q.word === 'string' ? q.word : q.word[lang] || null);
// Words of a sentence as the player sees them (T.plain), with the place of each in the original text.
function words(T, s) {
  const out = []; let cur = null;
  for (let i = 0; i < s.length; i++) { const n = T.plain(s[i]); if (n && /^[a-z0-9]+$/.test(n)) { if (!cur) out.push(cur = { w: '', at: i }); cur.w += n; } else cur = null; }
  return out;
}
function wordOffset(T, s, word) {
  const ws = words(T, s), w = T.plain(word).split(' ').filter(Boolean); if (!w.length) return -1;
  for (let i = 0; i + w.length <= ws.length; i++) if (w.every((x, k) => ws[i + k].w === x)) return ws[i].at;
  return -1;
}
/** Where a cue sits in the sentences of its chapter: { i: sentence, off: characters before it in that sentence }. */
export function cuePos(T, q, sents, lang) {
  const n = sents.length; if (!n) return { i: 0, off: 0 };
  if (q.at === 'end') return { i: n - 1, off: sents[n - 1].length };
  const m = /^s(\d+)/.exec(String(q.at)); if (!m) return { i: 0, off: 0 };
  const i = +m[1]; if (i >= n) return { i: n - 1, off: sents[n - 1].length };
  const w = wordOf(q, lang), o = w ? wordOffset(T, sents[i], w) : -1;
  return { i, off: o > 0 ? o : 0 };
}
/** One chapter as editor text: sentences joined by ¶, each ◆ at its place. → { text, refs } */
export function renderChapter(T, ch, lang, sents) {
  sents = sents || ch[lang] || []; const marks = (ch.cues || []).map((q, k) => ({ k, ...cuePos(T, q, sents, lang) }));
  const refs = []; let text = '';
  if (!sents.length) { marks.forEach((m) => { text += CUE; refs.push(ch.id + '#' + m.k); }); return { text, refs }; }
  sents.forEach((s, i) => {
    const here = marks.filter((m) => m.i === i).sort((a, b) => a.off - b.off || a.k - b.k); let at = 0, t = '';
    here.forEach((m) => { t += s.slice(at, m.off) + CUE; at = m.off; refs.push(ch.id + '#' + m.k); });
    text += (i ? ' ' : '') + t + s.slice(at) + ' ' + PARA;
  });
  return { text, refs };
}
/** Editor text of one section → { sents, marks: [{ ref, i, off }] } (off counted in the cleaned sentence). */
export function parseSection(text, refs) {
  const sents = [], marks = []; let n = 0, waiting = [];
  String(text || '').split(PARA).forEach((piece) => {
    const clean = tidy(piece.split(CUE).join('')), parts = piece.split(CUE), local = []; let seen = 0;
    for (let j = 0; j < parts.length - 1; j++) { seen += parts[j].replace(/[ \t\r\n]/g, '').length; local.push({ ref: refs ? refs[n] : null, ns: seen }); n++; }
    if (!clean) { waiting = waiting.concat(local); return; }
    const i = sents.length; sents.push(clean);
    waiting.forEach((m) => marks.push({ ref: m.ref, i, off: 0 })); waiting = [];
    local.forEach((m) => { let off = 0, c = 0; while (off < clean.length && (clean[off] === ' ' || c < m.ns)) { if (clean[off] !== ' ') c++; off++; } marks.push({ ref: m.ref, i, off }); });
  });
  waiting.forEach((m) => marks.push({ ref: m.ref, i: Math.max(0, sents.length - 1), off: sents.length ? sents[sents.length - 1].length : 0 }));
  // the end of a sentence that is not the last one is the start of the next one
  marks.forEach((m) => { if (sents.length && m.off >= sents[m.i].length && m.i < sents.length - 1) { m.i++; m.off = 0; } });
  return { sents, marks };
}
/** Subtitle lines of a section: its sentences without the ◆. */
export const linesOf = (text) => parseSection(text, null).sents;

// New `at` / `word` of a cue moved to (i, off) of `sents` in `lang`.
function place(T, q, m, sents, lang, other) {
  const n = sents.length, s = sents[m.i] || '', had = q.word != null, o = lang === 'fr' ? 'en' : 'fr';
  if (n && m.i === n - 1 && m.off >= s.length && s.length) { q.at = 'end'; delete q.word; return; }
  const ws = words(T, s); let k = ws.findIndex((w) => w.at >= m.off); if (k < 0) k = ws.length - 1;
  const atStart = m.off === 0 || k <= 0, old = /^s\d+([+-][\d.]+)$/.exec(String(q.at));
  if (atStart && !had) { if (!(typeof q.at === 'number' && m.i === 0)) q.at = 's' + m.i + (old ? old[1] : ''); return; }
  q.at = 's' + m.i;
  let phrase = '', len = 1; const raw = (a, b) => s.slice(ws[a].at, b + 1 < ws.length ? ws[b + 1].at : s.length).replace(/[^\p{L}\p{N}]+$/u, '');
  if (ws.length) { do { phrase = raw(Math.max(0, k), Math.max(0, k) + len - 1); len++; } while (wordOffset(T, s, phrase) !== ws[Math.max(0, k)].at && Math.max(0, k) + len - 1 < ws.length && len <= 5); }
  const w = typeof q.word === 'string' ? { fr: q.word, en: q.word } : { ...(q.word || {}) }; w[lang] = phrase;
  const os = (other || [])[m.i]; if (os != null && (!w[o] || wordOffset(T, os, w[o]) < 0)) { const first = words(T, os)[0]; if (first) w[o] = os.slice(first.at).split(/[^\p{L}\p{N}]/u)[0]; }
  q.word = w;
}
const cuesView = (ch) => (ch.cues || []).map((q) => { const o = { ...q }; delete o._ref; return o; });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Binds the ◆ typed by hand (ref null) to the actions that are no longer in the text, in order. → the refs still unbound. */
export function bindOrphans(doc, allRefs) {
  const used = new Set(doc.flatMap((s) => s.refs.filter(Boolean))), free = allRefs.filter((r) => !used.has(r)); let left = 0;
  doc.forEach((s) => { s.refs = s.refs.map((r) => { if (r) return r; const f = free.shift(); if (!f) left++; return f || null; }); });
  return left;
}

/**
 * Applies the edited documents to a script (a deep copy is returned, the input is left alone).
 *   docs: { fr?: [{ id, text, refs }], en?: [...] }   shown: the chapter ids the editor displays (the running order)
 *   mode: 'subs' (alternative subtitles, script and voice untouched) | 'script' (the text becomes the script, cues recomputed)
 * → { script, changes: [{ kind, chapter, lang, before, after }], warnings: [text], confirm: [text], errors: [text] }
 *   `confirm` lists what needs an explicit yes (a removed §, a removed action); `errors` forbid the save.
 */
export function applyDocs(T, script0, docs, opt) {
  const script = JSON.parse(JSON.stringify(script0)), mode = opt.mode, now = opt.now || new Date().toISOString();
  const changes = [], warnings = [], confirm = [], errors = [], byId = Object.fromEntries(script.chapters.map((c) => [c.id, c]));
  const shown = opt.shown || script.chapters.map((c) => c.id), allRefs = [];
  script.chapters.forEach((c) => (c.cues || []).forEach((q, k) => { q._ref = c.id + '#' + k; if (shown.includes(c.id)) allRefs.push(q._ref); }));
  const cueByRef = () => { const o = {}; script.chapters.forEach((c) => (c.cues || []).forEach((q) => { o[q._ref] = { q, c }; })); return o; };
  const before = Object.fromEntries(script.chapters.map((c) => [c.id, { fr: (c.fr || []).slice(), en: (c.en || []).slice(), cues: cuesView(c) }]));
  const effective = (c, l) => ((c.subsAlt && c.subsAlt[l] && c.subsAlt[l].lines) || c[l] || []).map(tidy);
  const textChanged = new Set();
  // Both languages in the save, and a ◆ that only one of them still holds: the action is kept (it is removed when no text of
  // the save holds it), a note says so. cue0: every action as the script had it, so that a ◆ always finds its action.
  const cue0 = cueByRef(), inDoc = {}, uneven = new Set(); for (const l of LANGS) if (docs[l]) inDoc[l] = new Set(docs[l].flatMap((s) => (s.refs || []).filter(Boolean).map(String)));
  for (const lang of LANGS) {
    const doc0 = docs[lang]; if (!doc0) continue;
    const doc = doc0.map((s) => { const text = String(s.text || ''); return { id: s.id, text, refs: Array.from({ length: text.split(CUE).length - 1 }, (_, k) => (s.refs || [])[k] || null) }; }); // one ref per ◆ of the text
    for (const s of doc) { if (BANNED.test(s.text)) errors.push(s.id + ' : un mot interdit par la règle du dépôt est présent'); if (!shown.includes(s.id)) errors.push('§ inconnu : ' + s.id); }
    const ids = doc.map((s) => s.id); if (new Set(ids).size !== ids.length) errors.push('un § est présent deux fois (' + lang + ')');
    if (bindOrphans(doc, allRefs)) errors.push('◆ orphelin (' + lang + ') : un ◆ ne correspond à aucune action. Supprimez-le, ou remettez une action retirée.');
    const seenRef = new Set(); doc.forEach((s) => s.refs.forEach((r) => { if (!r) return; if (!allRefs.includes(r)) errors.push('◆ inconnu : ' + r); if (seenRef.has(r)) errors.push('◆ en double (' + lang + ') : ' + r.split('#')[0] + ' — une action ne figure qu’une fois'); seenRef.add(r); }));
    const gone = shown.filter((id) => !ids.includes(id) && byId[id] && (effective(byId[id], lang).length || (byId[id].cues || []).length));
    if (errors.length) continue;
    const parsed = doc.map((s) => ({ id: s.id, text: s.text, refs: s.refs, ...parseSection(s.text, s.refs) }));
    // sentences that changed chapter (a § was moved)
    for (const p of parsed) { const cur = byId[p.id] ? effective(byId[p.id], lang) : []; if (same(cur, p.sents)) continue;
      const from = new Set(); p.sents.forEach((t) => { for (const id of shown) if (id !== p.id && byId[id] && effective(byId[id], lang).includes(t) && !cur.includes(t)) from.add(id); });
      if (from.size) warnings.push('§ déplacé (' + lang + ') : des phrases passent de ' + [...from].join(', ') + ' à ' + p.id + ' (elles seront dites sur ce slide)'); }
    if (mode === 'subs') {
      if (gone.length) { errors.push('§ supprimé (' + gone.join(', ') + ') : retirer un slide du fil se fait avec « Appliquer au script », pas en sous-titres seuls'); continue; }
      for (const p of parsed) {
        const c = byId[p.id]; if (!c) { if (p.sents.length) errors.push(p.id + ' : ce slide n’a pas de texte dans le script, utilisez « Appliquer au script »'); continue; }
        const cur = effective(c, lang); if (same(cur, p.sents)) continue;
        const was = c.subsAlt && c.subsAlt[lang] ? c.subsAlt[lang].lines : null;
        if (same((c[lang] || []).map(tidy), p.sents)) { if (c.subsAlt) { delete c.subsAlt[lang]; if (!Object.keys(c.subsAlt).length) delete c.subsAlt; } }
        else { if (!p.sents.length) { errors.push(p.id + ' : sous-titre vide'); continue; } (c.subsAlt = c.subsAlt || {})[lang] = { lines: p.sents, text: tidy(p.text), refs: p.refs, at: now }; }
        changes.push({ kind: 'subs', chapter: p.id, lang, before: { script: c[lang] || [], subs: was }, after: { subs: c.subsAlt && c.subsAlt[lang] ? p.sents : null } });
      }
      continue;
    }
    // ---- mode 'script'
    if (gone.length) confirm.push('§ supprimé (' + lang + ') : ' + gone.join(', ') + ' — ce slide n’aura plus de texte' + (gone.some((id) => (byId[id].cues || []).length) ? ' (ses actions suivent leur ◆)' : ''));
    const o = lang === 'fr' ? 'en' : 'fr', refsNow = cueByRef(), look = (r) => refsNow[r] || cue0[r], kept = new Set(parsed.flatMap((p) => p.marks.map((m) => m.ref)));
    const elsewhere = (r) => !kept.has(r) && !!inDoc[o] && inDoc[o].has(r); // not in this text, still in the other one
    const lost = allRefs.filter((r) => !kept.has(r) && refsNow[r] && !elsewhere(r));
    if (lost.length) confirm.push('action supprimée (' + lang + ') : ' + lost.map((r) => r.split('#')[0] + ' ◆ ' + cueLabel(refsNow[r].q)).join(' ; '));
    for (const id of gone) parsed.push({ id, sents: [], marks: [], gone: true });
    // 1. the sentences
    for (const p of parsed) {
      let c = byId[p.id];
      if (!c) { if (!p.sents.length && !p.marks.length) continue; c = byId[p.id] = { id: p.id, fr: [], en: [], subs: { pos: 'bottom' }, avatar: { pos: 'br' } }; script.chapters.push(c); before[p.id] = { fr: [], en: [], cues: [] }; }
      if (!same((c[lang] || []).map(tidy), p.sents)) { c[lang] = p.sents; textChanged.add(p.id); }
      if (c.subsAlt && c.subsAlt[lang]) { delete c.subsAlt[lang]; if (!Object.keys(c.subsAlt).length) delete c.subsAlt; textChanged.add(p.id); } // the alternative text became the script, or is out of date
    }
    // 2. the cues: untouched when every ◆ of the chapter is where the script already puts it
    for (const p of parsed) {
      const c = byId[p.id]; if (!c) continue;
      const stay = (c.cues || []).filter((q) => elsewhere(q._ref)); stay.forEach((q) => uneven.add(c.id));
      const cur = (c.cues || []).map((q) => q._ref), want = p.marks.map((m) => m.ref).concat(stay.map((q) => q._ref));
      const still = cur.length === want.length && cur.every((r) => want.includes(r)) && p.marks.every((m) => { const q = look(m.ref).q, at = cuePos(T, q, p.sents, lang); return at.i === m.i && at.off === m.off; });
      if (still) continue;
      const next = p.marks.slice().sort((a, b) => a.i - b.i || a.off - b.off).map((m) => {
        const q = look(m.ref).q, at = look(m.ref).c === c ? cuePos(T, q, p.sents, lang) : null;
        if (!at || at.i !== m.i || at.off !== m.off) place(T, q, m, p.sents, lang, c[o]);
        return q;
      }).concat(stay);
      if (next.length) c.cues = next; else delete c.cues;
    }
  }
  if (mode === 'script' && !errors.length) {
    // what the presenter build checks: same number of sentences in both languages, cue words present in their sentence
    for (const c of script.chapters) {
      const b = before[c.id], cuesNow = cuesView(c), chg = !same(b.fr, c.fr || []) || !same(b.en, c.en || []) || !same(b.cues, cuesNow);
      if (!chg && !textChanged.has(c.id)) continue;
      const nf = (c.fr || []).length, ne = (c.en || []).length;
      if (nf !== ne) errors.push(c.id + ' : ' + nf + ' phrase(s) en français, ' + ne + ' en anglais — alignez l’autre langue (bouton « Côte à côte »)');
      else for (const q of c.cues || []) for (const l of LANGS) {
        const m = /^s(\d+)/.exec(String(q.at)), i = m ? +m[1] : -1; if (m && i >= nf) errors.push(c.id + ' : un ◆ (' + cueLabel(q) + ') pointe après la dernière phrase');
        if (q.word != null) { const w = wordOf(q, l), s = (c[l] || [])[i], first = s != null && uneven.has(c.id) && inDoc[l] && !inDoc[l].has(q._ref) ? s.split(/[^\p{L}\p{N}]+/u).filter(Boolean)[0] : null;
          if ((!w || s == null || T.wordShare(s, w) == null) && first) q.word = { ...(typeof q.word === 'string' ? { fr: q.word, en: q.word } : q.word), [l]: first }; // its ◆ is in the other text only: the start of the same sentence
          else if (!w || s == null || T.wordShare(s, w) == null) errors.push(c.id + ' ' + l + ' : le ◆ « ' + cueLabel(q) + ' » n’a pas de mot dans la phrase ' + (i + 1) + ' — placez-le aussi dans le texte ' + (l === 'fr' ? 'français' : 'anglais')); }
      }
      if (!same(b.fr, c.fr || []) || !same(b.en, c.en || [])) c.retake = true; // the recorded voice no longer says this text
      for (const l of LANGS) if (!same(b[l], c[l] || [])) changes.push({ kind: 'script', chapter: c.id, lang: l, before: { script: b[l] }, after: { script: c[l] || [] } });
      const cuesEnd = cuesView(c); if (!same(b.cues, cuesEnd)) changes.push({ kind: 'cues', chapter: c.id, before: { cues: b.cues }, after: { cues: cuesEnd } });
    }
  }
  uneven.forEach((id) => warnings.push(id + ' : le français et l’anglais n’ont pas les mêmes ◆ — les actions présentes dans un seul des deux textes sont gardées (remettez le ◆ dans l’autre texte pour choisir sa place)'));
  script.chapters.forEach((c) => (c.cues || []).forEach((q) => { delete q._ref; }));
  return { script, changes, warnings: [...new Set(warnings)], confirm, errors: [...new Set(errors)] };
}
/** The document the editor shows for one language: one section per chapter of `order`, alternative subtitles when there are some. */
export function renderDoc(T, script, order, lang) {
  const byId = Object.fromEntries(script.chapters.map((c) => [c.id, c]));
  return order.map((id) => {
    const c = byId[id]; if (!c) return { id, text: '', refs: [], alt: false, missing: true };
    const alt = c.subsAlt && c.subsAlt[lang];
    if (alt) { // the alternative text as it was typed; an action it does not hold is put back at the end
      const have = new Set((c.cues || []).map((q, k) => id + '#' + k)); let n = 0; const refs = [];
      let text = String(alt.text || alt.lines.join(' ' + PARA + ' ') + ' ' + PARA).split(CUE).reduce((acc, part, j) => { if (!j) return part; const r = (alt.refs || [])[n++]; if (r && have.has(r) && !refs.includes(r)) { refs.push(r); return acc + CUE + part; } return acc + part; });
      [...have].forEach((r) => { if (!refs.includes(r)) { text += CUE; refs.push(r); } });
      return { id, text, refs, alt: true, retake: !!c.retake };
    }
    return { id, ...renderChapter(T, c, lang), alt: false, retake: !!c.retake };
  });
}
