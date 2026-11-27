// Timing of the narration: pure functions shared by the browser player and the Node build (no DOM, no I/O).
// A chapter is { id, fr: [sentence...], en: [sentence...], duration?, hold?, advance?, cues? } and may carry
// `audio: { fr: { src, dur, segs: [[start, end]...], lip, kind, marks, cueAt }, en: {...} }` once the build has found recordings
// (marks: 'transcript' = segs are the word times of the take's transcript, 'pause' = found from the pauses of the audio;
// cueAt[k] = time in the take of the word that cue k names, when the transcript has it).
// Sentence i in French and sentence i in English say the same thing: that pairing is what lets French audio
// drive English subtitles.
(function (root) {
  'use strict';
  var T = {};
  T.WPM = { fr: 130, en: 140 };      // speaking rate used when there is no recording
  T.GAP = 0.45;                      // silence after a sentence (s)
  T.LEAD = 0.4;                      // silence before the first sentence (s)
  T.TAIL = 0.8;                      // silence after the last sentence, before the chapter advances (s)
  T.STATION_LEAD = 0.4;              // a station of the slide lights up this long before the word that names it (owner, 2026-11-23: "avant le mot")
  T.SUB_LEAD = 0;                    // subtitles start on the first word of the sentence (a lead up to 0.15 s is acceptable)
  T.MIN_DWELL = 4;                   // a chapter without text still stays this long (s)
  T.LINE = 42;                       // characters per subtitle line (projector reading distance)
  T.LINES = 2;

  T.key = function (ch) { return ch.id; };
  T.words = function (s) { var m = String(s || '').replace(/[«»"“”()—–·:;!?.,]/g, ' ').match(/\S+/g); return m ? m.length : 0; };
  // Seconds needed to say one sentence at `wpm`: words, plus a little for digits and for inner punctuation.
  T.say = function (s, lang, wpm) {
    var w = T.words(s), digits = (String(s).match(/\d[\d\s.,]*/g) || []).length, commas = (String(s).match(/[,;:—–]/g) || []).length;
    return (w + digits * 1.5) * 60 / (wpm || T.WPM[lang] || 130) + commas * 0.12;
  };
  T.sentences = function (ch, lang) { var a = ch[lang]; return Array.isArray(a) ? a : a ? [a] : []; };
  // The text SHOWN for each sentence of the chapter (prompter, sentence strip, manual subtitles): the owner's alternative lines
  // (ch.subsAlt[lang].lines) when there are some, else the sentences. Always one entry per sentence, so the sentence steps and the
  // cues keep their index: more lines than sentences = consecutive lines grouped, fewer = a line stays up over several sentences.
  T.shown = function (ch, lang) {
    var s = T.sentences(ch, lang), alt = ch && ch.subsAlt && ch.subsAlt[lang] && ch.subsAlt[lang].lines, n = s.length, m = alt ? alt.length : 0;
    if (!m) return s; if (!n || m === n) return alt.slice();
    return s.map(function (x, i) { var a0 = Math.floor(i * m / n), a1 = Math.max(a0 + 1, Math.floor((i + 1) * m / n)); return alt.slice(a0, a1).join(' '); });
  };

  // Timeline of one chapter for a narration language. Recording timings win over the estimate.
  //   → { dur, narr, segs: [{ s, e }], source: 'audio' | 'estimate' | 'none' }
  T.chapter = function (ch, voice, opt) {
    opt = opt || {}; var sents = T.sentences(ch, voice), au = !opt.noAudio && ch.audio && ch.audio[voice], segs = [], t, i, src;
    if (au && au.segs && au.segs.length === sents.length) { segs = au.segs.map(function (p) { return { s: p[0], e: p[1] }; }); t = au.dur; src = 'audio'; }
    else if (au && au.dur && sents.length) { // recording without sentence marks: share its length by estimated weight
      var est = sents.map(function (s) { return T.say(s, voice) + T.GAP; }), sum = est.reduce(function (a, b) { return a + b; }, 0); t = 0;
      for (i = 0; i < sents.length; i++) { var d = est[i] / sum * au.dur; segs.push({ s: t, e: t + d - 0.05 }); t += d; } t = au.dur; src = 'audio';
    } else {
      t = sents.length ? T.LEAD : 0;
      for (i = 0; i < sents.length; i++) { var d2 = T.say(sents[i], voice, opt.wpm); segs.push({ s: t, e: t + d2 }); t += d2 + T.GAP; }
      if (sents.length) t -= T.GAP; src = sents.length ? 'estimate' : 'none';
    }
    var narr = t, dur = Math.max(sents.length ? narr + T.TAIL : 0, ch.duration || 0, T.MIN_DWELL);
    return { dur: dur, narr: narr, segs: segs, source: src, voice: voice, sents: sents, cues: ch.cues || null, cueAt: (au && au.cueAt) || null };
  };

  // Greedy word wrap at LINE characters. A text "fits" a subtitle block when it wraps into at most LINES lines.
  T.wrap = function (text) {
    var out = [], cur = ''; String(text).trim().split(/\s+/).forEach(function (w) { var next = cur ? cur + ' ' + w : w; if (cur && next.length > T.LINE) { out.push(cur); cur = w; } else cur = next; });
    if (cur) out.push(cur); return out;
  };
  T.fits = function (text) { return T.wrap(text).length <= T.LINES; };
  // Splits a sentence into subtitle blocks that each fit LINES lines of LINE characters, cutting at punctuation first.
  T.blocks = function (text) {
    var s = String(text).trim(), max = T.LINE * T.LINES, words = s.split(/\s+/), out = [], cur = '';
    if (T.fits(s)) return [s];
    var n = Math.max(2, Math.ceil(s.length / max)), target = s.length / n;
    words.forEach(function (w) {
      var next = cur ? cur + ' ' + w : w;
      var soft = cur.length >= target * 0.7 && /[,;:.!?»]$/.test(cur), hard = !T.fits(next), even = cur.length >= target && out.length < n - 1;
      if (cur && (hard || soft || even)) { out.push(cur); cur = w; } else cur = next;
    });
    if (cur) out.push(cur);
    // a very short last block reads badly: give it the end of the previous one when both still fit
    for (var k = out.length - 1; k > 0; k--) { var a = out[k - 1].split(' '); while (out[k].length < 16 && a.length > 2 && T.fits(a[a.length - 1] + ' ' + out[k])) { out[k] = a.pop() + ' ' + out[k]; } out[k - 1] = a.join(' '); }
    return out;
  };
  // Two-line layout of one block (for WebVTT; the player lets CSS balance the lines): the most balanced cut that
  // keeps both lines within LINE characters.
  T.lines = function (block) {
    if (block.length <= T.LINE) return [block];
    var best = -1, sp = -1, d = function (i) { return Math.abs(2 * i - block.length); };
    while ((sp = block.indexOf(' ', sp + 1)) >= 0) if (sp <= T.LINE && block.length - sp - 1 <= T.LINE && (best < 0 || d(sp) < d(best))) best = sp;
    return best < 0 ? T.wrap(block) : [block.slice(0, best), block.slice(best + 1)];
  };
  // Subtitle cues of one chapter: the windows come from the narration language, the words from the subtitle language.
  //   → [{ s, e, text, i }]   (i = sentence index)
  T.cues = function (ch, voice, subs, opt) {
    var tl = (opt && opt.timeline) || T.chapter(ch, voice, opt), words = T.sentences(ch, subs), out = [];
    // Alternative subtitles (ch.subsAlt[lang].lines, written by the local editor): shown instead of the sentences, the voice and its
    // timings unchanged. As many lines as sentences: one per sentence window; otherwise the lines share the span of the voice by length.
    var alt = ch.subsAlt && ch.subsAlt[subs] && ch.subsAlt[subs].lines;
    if (alt && alt.length && tl.segs.length) {
      if (alt.length === tl.segs.length) words = alt;
      else {
        var a0 = tl.segs[0].s, a1 = Math.max(tl.segs[tl.segs.length - 1].e + 0.35, a0 + 1.2), sum = 0, at = a0, bs = [];
        alt.forEach(function (line) { T.blocks(line).forEach(function (b) { bs.push(b); sum += b.length; }); });
        bs.forEach(function (b, k) { var e = k === bs.length - 1 ? a1 : at + (a1 - a0) * b.length / sum, si = 0; tl.segs.forEach(function (g, q) { if (at >= g.s - 1e-6) si = q; }); out.push({ s: at, e: e, text: b, i: si }); at = e; });
        return out;
      }
    }
    tl.segs.forEach(function (g, i) {
      if (!words[i]) return;
      var bl = T.blocks(words[i]), total = bl.reduce(function (a, b) { return a + b.length; }, 0), nextS = tl.segs[i + 1] ? tl.segs[i + 1].s : Math.max(g.e + 0.6, tl.dur - 0.2);
      var end = Math.min(nextS - 0.08 - T.SUB_LEAD, Math.max(g.e + 0.35, g.s + 1.2)), t = Math.max(0, g.s - T.SUB_LEAD), t0 = t; // keep the words up a little after the voice stops
      bl.forEach(function (b, k) { var d = (end - t0) * b.length / total, e = k === bl.length - 1 ? end : t + d; out.push({ s: t, e: e, text: b, i: i }); t = e; });
    });
    return out;
  };
  T.stamp = function (t) { var ms = Math.max(0, Math.round(t * 1000)), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, r = ms % 1000; return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s + '.' + ('00' + r).slice(-3); };
  // WebVTT text for a list of chapters played back to back. `list` = [{ ch, offset }] or chapters (offsets accumulate).
  T.vtt = function (list, voice, subs, opt) {
    var out = ['WEBVTT', ''], off = 0, n = 0;
    list.forEach(function (it) {
      var ch = it.ch || it, tl = T.chapter(ch, voice, opt), o = it.offset != null ? it.offset : off;
      out.push('NOTE ' + ch.id, '');
      T.cues(ch, voice, subs, { timeline: tl }).forEach(function (c) { out.push(String(++n), T.stamp(o + c.s) + ' --> ' + T.stamp(o + c.e) + ' line:88% align:center', T.lines(c.text).join('\n'), ''); });
      off = o + tl.dur;
    });
    return out.join('\n');
  };
  T.clock = function (t) { var neg = t < 0; t = Math.abs(Math.round(t)); return (neg ? '−' : '') + Math.floor(t / 60) + ':' + ('0' + t % 60).slice(-2); };

  // Mouth shape without a recording: read from the letters of the sentence being "said" (offline, deterministic).
  //   → { open: 0..1, round: 0..1 }
  var V = { a: [0.95, 0.15], 'à': [0.95, 0.15], 'â': [0.95, 0.2], e: [0.5, 0.1], 'é': [0.45, 0], 'è': [0.6, 0.05], 'ê': [0.6, 0.05], i: [0.25, 0], 'î': [0.25, 0], y: [0.25, 0], o: [0.65, 0.85], 'ô': [0.6, 0.9], u: [0.3, 1], 'ù': [0.3, 1], 'û': [0.3, 1], w: [0.25, 1],
    m: [0, 0.3], b: [0, 0.3], p: [0, 0.3], f: [0.08, 0.2], v: [0.08, 0.2], l: [0.3, 0.1], r: [0.25, 0.3], s: [0.12, 0], z: [0.12, 0], t: [0.15, 0.1], d: [0.15, 0.1], n: [0.15, 0.1], k: [0.25, 0.2], g: [0.25, 0.2], c: [0.2, 0.1], j: [0.2, 0.6], h: [0.3, 0.2], q: [0.25, 0.6], x: [0.15, 0.1] };
  T.mouthText = function (ch, lang, t, tl) {
    var segs = tl.segs, sents = T.sentences(ch, lang);
    for (var i = 0; i < segs.length; i++) if (t >= segs[i].s && t < segs[i].e && sents[i]) {
      var s = sents[i].toLowerCase(), c = s.charAt(Math.min(s.length - 1, Math.floor((t - segs[i].s) / (segs[i].e - segs[i].s) * s.length))), v = V[c];
      return v ? { open: v[0], round: v[1] } : { open: /[\s.,;:!?]/.test(c) ? 0 : 0.2, round: 0.2 };
    }
    return { open: 0, round: 0.2 };
  };
  // Mouth shape from the track computed offline on a recording: two strings of digits, one per frame.
  T.mouthTrack = function (lip, t) {
    if (!lip || !lip.o) return null; var k = Math.floor(t * lip.fps); if (k < 0 || k >= lip.o.length) return { open: 0, round: 0.2 };
    return { open: (lip.o.charCodeAt(k) - 48) / 9, round: (lip.w.charCodeAt(k) - 48) / 9 };
  };

  // Viseme list of the shared avatar contract (15 Oculus/OVR ids), derived from the letters inside each sentence window.
  //   → [{ t, d, v }]   contiguous, 'sil' between sentences
  var OVR = { a: 'aa', 'à': 'aa', 'â': 'aa', e: 'E', 'é': 'E', 'è': 'E', 'ê': 'E', 'ë': 'E', i: 'I', 'î': 'I', 'ï': 'I', y: 'I', o: 'O', 'ô': 'O', u: 'U', 'ù': 'U', 'û': 'U', w: 'U', m: 'PP', b: 'PP', p: 'PP', f: 'FF', v: 'FF', t: 'DD', d: 'DD', k: 'kk', g: 'kk', c: 'kk', q: 'kk', s: 'SS', z: 'SS', x: 'SS', 'ç': 'SS', n: 'nn', l: 'nn', r: 'RR', j: 'CH', h: 'CH' };
  T.visemes = function (ch, lang, tl) {
    var out = [], sents = T.sentences(ch, lang), at = 0;
    function push(t, d, v) { var p = out[out.length - 1]; if (d <= 0) return; if (p && p.v === v) p.d = +(p.d + d).toFixed(3); else out.push({ t: +t.toFixed(3), d: +d.toFixed(3), v: v }); }
    tl.segs.forEach(function (g, i) {
      push(at, g.s - at, 'sil'); var s = (sents[i] || '').toLowerCase(), n = s.length || 1, d = (g.e - g.s) / n;
      for (var k = 0; k < n; k++) { var c = s.charAt(k), v = lang === 'en' && c === 't' && s.charAt(k + 1) === 'h' ? 'TH' : OVR[c] || (/[a-zà-ÿ]/.test(c) ? 'DD' : 'sil'); push(g.s + k * d, d, v); }
      at = g.e;
    });
    push(at, tl.dur - at, 'sil');
    return out;
  };

  // Time of a cue inside a chapter: seconds, 'end', or 's<i>[+x]' = x seconds after the start of sentence i.
  // A cue may name a word of its sentence (word: 'harnais' or { fr: 'harnais', en: 'harness' }): it then fires on that
  // word, from the take's transcript when the build found it (tl.cueAt), otherwise from the word's place in the sentence.
  // A cue that lights a station ({ send: { type: 'station', id } }) fires T.STATION_LEAD seconds earlier.
  T.cueTime = function (c, tl) {
    var a = c.at, t, k, w, f; if (typeof a === 'number') return a; if (a === 'end') return tl.narr;
    var m = /^s(\d+)([+-][\d.]+)?$/.exec(String(a)), g = m && tl.segs[+m[1]]; if (!g) return 0;
    t = g.s; w = c.word && typeof c.word === 'object' ? c.word[tl.voice] : c.word;
    if (w) { k = tl.cues ? tl.cues.indexOf(c) : -1; if (k >= 0 && tl.cueAt && tl.cueAt[k] != null) t = tl.cueAt[k]; else { f = tl.sents ? T.wordShare(tl.sents[+m[1]], w) : null; if (f) t = g.s + f * (g.e - g.s); } }
    t += +m[2] || 0;
    if (c.send && c.send.type === 'station' && c.send.id) t = w ? Math.max(g.s, t - T.STATION_LEAD) : Math.max(0, t - T.STATION_LEAD); // a station named by a word never lights before its own sentence (the subtitle would still show the previous one)
    return t;
  };
  // Share of a sentence said before one of its words (0..1, by letters), null when the word is not in it.
  T.plain = function (s) { s = String(s || '').toLowerCase(); if (s.normalize) s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); return s.replace(/[^a-z0-9]+/g, ' ').replace(/^ | $/g, ''); };
  T.wordShare = function (sentence, word) {
    var s = T.plain(sentence).split(' '), w = T.plain(word).split(' '), n = 0, all = s.join('').length, i, q, ok; if (!w[0] || !all) return null;
    for (i = 0; i + w.length <= s.length; i++) { ok = true; for (q = 0; q < w.length; q++) if (s[i + q] !== w[q]) { ok = false; break; } if (ok) return n / all; n += s[i].length; }
    return null;
  };
  // Where a time falls in the text: { sentence, offset (s after its start), word (words of it already said) }.
  T.anchor = function (ch, voice, tl, t) {
    var i = -1; tl.segs.forEach(function (g, k) { if (t >= g.s - 1e-6) i = k; }); if (i < 0) return { sentence: -1, offset: +t.toFixed(2), word: 0 };
    var g = tl.segs[i], n = T.words(T.sentences(ch, voice)[i]), f = Math.max(0, Math.min(1, (t - g.s) / Math.max(0.01, g.e - g.s)));
    return { sentence: i, offset: +(t - g.s).toFixed(2), word: Math.round(f * n), words: n };
  };
  // What a self-playing chapter (advance: 'slide') still needs after its narration: the slide runs from its freeze
  // point to the end of its own period (sync), or the autopilot waits slideWait seconds and presses next.
  T.after = function (ch, tl) {
    if (ch.advance !== 'slide') return 0;
    var play = 0; (ch.cues || []).forEach(function (c) { if (c.send && c.send.type === 'play') play = T.cueTime(c, tl); });
    if (ch.sync == null || ch.hold == null) return ch.slideWait || 3;
    var hold = T.cueTime({ at: ch.hold }, tl), end = play + ch.sync;
    return tl.dur - hold > 0.7 && tl.dur > hold ? Math.max(0, end - hold) : Math.max(0, end - tl.dur);
  };
  // Click track of a running order: every action that advances the slides, in order, tied to the text.
  //   chapters: in running order · opt.gap(prev, next) → seconds the deck needs between two chapters (slide transition)
  //   → { voice, total, chapters: [{ id, start, dur, narr, after, gap, clicks: [{ t, rel, type, ... }] }] }   (seconds, speed 1)
  //   types: goto (the chapter appears: 'start', 'next' pressed by the autopilot, or 'slide' when the slide moved by itself),
  //          send (a message to the slide: play, next = sub-step, anim...), freeze / release (self-playing slide held while
  //          the sentence ends), next (the autopilot presses next), slide (the slide reaches the end of its period by itself).
  T.clicks = function (chapters, voice, opt) {
    opt = opt || {}; var at = 0, out = [], prev = null;
    chapters.forEach(function (ch, n) {
      var tl = T.chapter(ch, voice, opt), p = ch.id.split('/'), cl = [], gap = n && opt.gap ? opt.gap(prev, ch) || 0 : 0; at += gap;
      var push = function (rel, type, x) { var o = { t: +(at + rel).toFixed(2), rel: +rel.toFixed(2), type: type }, k, an = T.anchor(ch, voice, tl, rel); for (k in x || {}) o[k] = x[k]; if (type !== 'goto') { o.sentence = an.sentence; o.offset = an.offset; o.word = an.word; } cl.push(o); };
      push(0, 'goto', { slide: p[0], view: p[1], by: !n ? 'start' : prev.advance === 'slide' && prev.id.split('/')[0] === p[0] ? 'slide' : 'next' });
      (ch.cues || []).forEach(function (c) { if (c.send) push(T.cueTime(c, tl), 'send', { msg: c.send, sub: c.sub }); });
      var hold = ch.hold != null ? T.cueTime({ at: ch.hold }, tl) : -1, frozen = hold >= 0 && tl.dur - hold > 0.7, after = T.after(ch, tl);
      if (frozen) { push(hold, 'freeze'); push(tl.dur, 'release'); }
      cl.sort(function (a, b) { return a.rel - b.rel; });
      var last = n === chapters.length - 1, self = ch.advance === 'slide' && chapters[n + 1] && chapters[n + 1].id.split('/')[0] === p[0];
      if (!last) push(tl.dur + after, self ? 'slide' : 'next'); else push(tl.dur, 'end');
      out.push({ id: ch.id, start: +at.toFixed(2), dur: +tl.dur.toFixed(2), narr: +tl.narr.toFixed(2), after: +after.toFixed(2), gap: +gap.toFixed(2), clicks: cl });
      at += tl.dur + after; prev = ch;
    });
    return { voice: voice, total: +at.toFixed(2), chapters: out };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = T; else root.PZTiming = T;
})(typeof window !== 'undefined' ? window : globalThis);
