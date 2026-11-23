// Text -> source index of one slide, for the edit mode of the review server.
// Every string a slide shows comes from its own sources: data/*.json (terms.json, content.json, ...) or string literals
// of src/**/*.js (terms.js, content.js, ...). This module lists those strings with their exact position in the file,
// finds the ones matching a text read on the slide, and rewrites one of them in place (nothing else in the file moves,
// so the git diff is the edited string only).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

/** Plain, comparable form of a source string or of a text read in the page: no markup, single spaces, straight apostrophes. */
export function norm(s) {
  return String(s).replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[\u00a0\u202f\u2009\u200b]/g, ' ').replace(/[\u2019\u2018]/g, "'").replace(/\s+/g, ' ').trim();
}
const lineOf = (src, at) => { let n = 1; for (let i = 0; i < at; i++) if (src.charCodeAt(i) === 10) n++; return n; };
const lineText = (src, at) => { const a = src.lastIndexOf('\n', at - 1) + 1; let b = src.indexOf('\n', at); if (b < 0) b = src.length; return src.slice(a, b); };

/** String values of a JSON text with their key path and the offsets of the raw literal (quotes included). */
export function jsonStrings(src) {
  const out = []; let i = 0;
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  const str = () => { const a = i; i++; while (i < src.length && src[i] !== '"') i += src[i] === '\\' ? 2 : 1; i++; return { a, b: i, v: JSON.parse(src.slice(a, i)) }; };
  const val = (p) => {
    ws(); const c = src[i];
    if (c === '{') { i++; ws(); if (src[i] === '}') { i++; return; } for (;;) { ws(); const k = str(); ws(); if (src[i] !== ':') throw new Error('json: ":" expected at ' + i); i++; val(p.concat(k.v)); ws(); if (src[i] === ',') { i++; continue; } if (src[i] === '}') { i++; return; } throw new Error('json: "," or "}" expected at ' + i); } }
    if (c === '[') { i++; ws(); if (src[i] === ']') { i++; return; } for (let n = 0; ; n++) { val(p.concat(n)); ws(); if (src[i] === ',') { i++; continue; } if (src[i] === ']') { i++; return; } throw new Error('json: "," or "]" expected at ' + i); } }
    if (c === '"') { const s = str(); out.push({ start: s.a, end: s.b, value: s.v, path: p }); return; }
    const m = /^(-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null)/.exec(src.slice(i, i + 40)); if (!m) throw new Error('json: value expected at ' + i); i += m[0].length;
  };
  val([]); return out;
}
const showPath = (p) => p.map((k, n) => (typeof k === 'number' ? '[' + k + ']' : /^[A-Za-z_$][\w$]*$/.test(k) ? (n ? '.' : '') + k : '[' + JSON.stringify(k) + ']')).join('');

/** String literals ('...' and "...") of a classic script, with offsets; comments, template literals and regex literals are skipped. */
export function jsStrings(src) {
  const out = []; let i = 0, prev = ''; // prev: last significant character, to tell a regex from a division
  while (i < src.length) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { const e = src.indexOf('\n', i); i = e < 0 ? src.length : e; continue; }
    if (c === '/' && d === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (c === '`') { i++; let depth = 0; while (i < src.length) { if (src[i] === '\\') { i += 2; continue; } if (src[i] === '`' && !depth) break; if (src[i] === '$' && src[i + 1] === '{') { depth++; i += 2; continue; } if (src[i] === '}' && depth) depth--; i++; } i++; prev = '`'; continue; }
    if (c === '/' && (prev === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(prev) || /(?:^|[^\w$.])(?:return|typeof|case|in|of|delete|void|throw)\s*$/.test(src.slice(Math.max(0, i - 12), i)))) {
      i++; let cls = false; while (i < src.length && (cls || src[i] !== '/') && src[i] !== '\n') { if (src[i] === '\\') i++; else if (src[i] === '[') cls = true; else if (src[i] === ']') cls = false; i++; } i++; prev = '/'; continue;
    }
    if (c === "'" || c === '"') {
      const a = i; i++; while (i < src.length && src[i] !== c && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1; i++;
      let v = null; try { v = new Function('return ' + src.slice(a, i))(); } catch (e) { v = null; } // a literal of the repository's own sources
      if (typeof v === 'string') { const m = /([A-Za-z_$][\w$]*|'[^']*'|"[^"]*")\s*:\s*$/.exec(src.slice(Math.max(0, a - 80), a)); out.push({ start: a, end: i, value: v, key: m ? m[1].replace(/^['"]|['"]$/g, '') : '', quote: c }); }
      prev = c; continue;
    }
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}

/** Every editable string of a slide: [{ file, kind, where, line, start, end, value, norm, lang, context }]. */
export function indexSlide(root, slide) {
  const base = path.join(root, 'slides', slide), out = [];
  const add = (abs, kind, list) => { const src = fs.readFileSync(abs, 'utf8'), file = path.relative(root, abs);
    for (const s of list(src)) { const n = norm(s.value); if (!n || !/[\p{L}\p{N}]/u.test(n)) continue; const last = kind === 'json' ? String(s.path[s.path.length - 1]) : s.key;
      out.push({ file, kind, where: kind === 'json' ? showPath(s.path) : (s.key ? s.key + ' · ' : '') + 'L' + lineOf(src, s.start), line: lineOf(src, s.start), start: s.start, end: s.end, value: s.value, norm: n, lang: last === 'fr' || last === 'en' ? last : null, context: lineText(src, s.start).trim().slice(0, 240) }); } };
  const data = path.join(base, 'data');
  if (fs.existsSync(data)) for (const f of fs.readdirSync(data).sort()) if (f.endsWith('.json')) { try { add(path.join(data, f), 'json', jsonStrings); } catch (e) { /* not plain JSON: left out */ } }
  const src = path.join(base, 'src');
  if (fs.existsSync(src)) for (const f of fs.readdirSync(src, { recursive: true }).sort()) if (String(f).endsWith('.js')) add(path.join(src, String(f)), 'js', jsStrings);
  return out;
}

/** Candidates for texts read on the slide (innermost element first) or for a typed query, best first. */
export function lookup(index, texts, lang, query) {
  const seen = new Map();
  const push = (e, score, exact) => { const k = e.file + '@' + e.start; if (e.lang && lang) score += e.lang === lang ? 5 : -30; const old = seen.get(k); if (!old || old.score < score) seen.set(k, { ...e, score, exact }); };
  (texts || []).forEach((raw, depth) => {
    const t = norm(raw); if (!t || t.length > 2000) return; const tl = t.toLowerCase();
    for (const e of index) {
      const el = e.norm.toLowerCase();
      if (e.norm === t) push(e, 100 - depth * 3, true); else if (el === tl) push(e, 92 - depth * 3, true);
      else if (t.length >= 4 && el.includes(tl)) push(e, 62 - depth * 3 - Math.min(20, (el.length - tl.length) / 8), false);
      else if (e.norm.length >= 6 && tl.includes(el)) push(e, 45 - depth * 3 + Math.min(15, (el.length / tl.length) * 15), false);
    }
  });
  const q = norm(query || '').toLowerCase();
  if (q.length >= 2) for (const e of index) { const el = e.norm.toLowerCase(); if (el === q) push(e, 100, true); else if (el.includes(q)) push(e, 70 - Math.min(25, (el.length - q.length) / 6), false); }
  // An exact source string was found: the loose matches coming from the surrounding block are noise.
  const exact = [...seen.values()].some((e) => e.exact && e.score >= 85);
  return [...seen.values()].filter((e) => e.score > 20 && (!exact || e.exact || e.score >= 58)).sort((a, b) => b.score - a.score || a.file.localeCompare(b.file) || a.start - b.start).slice(0, 14)
    .map(({ norm: _n, ...e }) => e);
}

/** The literal that replaces an entry's, in the entry's own syntax. */
export function literal(entry, src, value) {
  if (entry.kind === 'json') return JSON.stringify(value);
  const q = src[entry.start];
  return q + String(value).replace(/\\/g, '\\\\').split(q).join('\\' + q).replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029').replace(/<\/script/gi, '<\\/script') + q;
}

/** What an edit does to its file, without writing: { file, line, before, after, next } (next: the whole new file). */
export function plan(root, slide, edit) {
  const entry = indexSlide(root, slide).find((e) => e.file === edit.file && e.start === edit.start && e.end === edit.end);
  if (!entry) throw new Error('source string not found any more (file changed): look it up again');
  if (entry.value !== edit.oldValue) throw new Error('source string changed since it was read: look it up again');
  if (typeof edit.newValue !== 'string' || !edit.newValue.trim()) throw new Error('the new text is empty');
  if (edit.newValue === entry.value) throw new Error('the new text is the same as the current one');
  const abs = path.join(root, entry.file), src = fs.readFileSync(abs, 'utf8');
  const next = src.slice(0, entry.start) + literal(entry, src, edit.newValue) + src.slice(entry.end);
  if (entry.kind === 'json') JSON.parse(next); else new vm.Script(next, { filename: entry.file });
  return { file: entry.file, where: entry.where, line: entry.line, before: lineText(src, entry.start), after: lineText(next, entry.start), abs, src, next };
}
