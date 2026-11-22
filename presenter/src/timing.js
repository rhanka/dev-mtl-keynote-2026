// Timing of the narration: pure functions shared by the browser player and the Node build (no DOM, no I/O).
// A chapter is { id, fr: [sentence...], en: [sentence...], duration?, hold?, advance?, cues? } and may carry
// `audio: { fr: { src, dur, segs: [[start, end]...], lip, kind }, en: {...} }` once the build has found recordings.
// Sentence i in French and sentence i in English say the same thing: that pairing is what lets French audio
// drive English subtitles.
(function (root) {
  'use strict';
  var T = {};
  T.WPM = { fr: 130, en: 140 };      // speaking rate used when there is no recording
  T.GAP = 0.45;                      // silence after a sentence (s)
  T.LEAD = 0.4;                      // silence before the first sentence (s)
  T.TAIL = 0.8;                      // silence after the last sentence, before the chapter advances (s)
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
    return { dur: dur, narr: narr, segs: segs, source: src };
  };

  // Splits a sentence into subtitle blocks of at most LINES × LINE characters, cutting at punctuation first.
  T.blocks = function (text) {
    var max = T.LINE * T.LINES, words = String(text).trim().split(/\s+/), out = [], cur = '';
    if (String(text).trim().length <= max) return [String(text).trim()];
    var n = Math.ceil(String(text).length / max), target = String(text).length / n;
    words.forEach(function (w, i) {
      var next = cur ? cur + ' ' + w : w;
      var soft = cur.length >= target * 0.7 && /[,;:.!?»]$/.test(cur), hard = next.length > max, even = cur.length >= target && out.length < n - 1;
      if (cur && (hard || soft || even) && i < words.length) { out.push(cur); cur = w; } else cur = next;
    });
    if (cur) out.push(cur);
    return out;
  };
  // Balanced two-line layout of one block (for WebVTT; the player lets CSS balance the lines).
  T.lines = function (block) {
    if (block.length <= T.LINE) return [block];
    var mid = block.length / 2, best = -1, sp = -1; while ((sp = block.indexOf(' ', sp + 1)) >= 0) if (best < 0 || Math.abs(sp - mid) < Math.abs(best - mid)) best = sp;
    return best < 0 ? [block] : [block.slice(0, best), block.slice(best + 1)];
  };
  // Subtitle cues of one chapter: the windows come from the narration language, the words from the subtitle language.
  //   → [{ s, e, text, i }]   (i = sentence index)
  T.cues = function (ch, voice, subs, opt) {
    var tl = (opt && opt.timeline) || T.chapter(ch, voice, opt), words = T.sentences(ch, subs), out = [];
    tl.segs.forEach(function (g, i) {
      if (!words[i]) return;
      var bl = T.blocks(words[i]), total = bl.reduce(function (a, b) { return a + b.length; }, 0), nextS = tl.segs[i + 1] ? tl.segs[i + 1].s : Math.max(g.e + 0.6, tl.dur - 0.2);
      var end = Math.min(nextS - 0.08, Math.max(g.e + 0.35, g.s + 1.2)), t = g.s; // keep the words up a little after the voice stops
      bl.forEach(function (b, k) { var d = (end - g.s) * b.length / total, e = k === bl.length - 1 ? end : t + d; out.push({ s: t, e: e, text: b, i: i }); t = e; });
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

  if (typeof module !== 'undefined' && module.exports) module.exports = T; else root.PZTiming = T;
})(typeof window !== 'undefined' ? window : globalThis);
