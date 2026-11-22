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

// The presenter avatar: the drawn character of the bio slide (look 2025-2026, orange hoodie), bust only, on a
// transparent Canvas2D. Geometry and colors are copied from slides/bio/src/art.js (function `me`, same repository);
// the mouth, the gestures and the idle motion are added here. No WebGL, no network, no image of a real face.
//   var a = PZAvatar.create(canvas); a.start(); a.mouth(open, round); a.gesture('point', 'slide'); a.gaze('slide'); a.stop();
(function () {
  'use strict';
  var INK = '#01055e', ORD = '#e87432', SKIN = '#f3cdb0', HAIR = '#2b2422', GREY = '#9aa3b5', WH = '#ffffff';
  var HAIR0 = [-51, -322, -54, -352, -44, -380, -18, -394, 14, -396, 42, -384, 54, -356, 51, -322, 44, -344, 30, -356, 6, -352, -20, -358, -40, -348];
  var TORSO = [-60, -262, 60, -262, 66, -238, 52, -146, -52, -146, -66, -238];
  var VIEW = { x: -190, y: -428, w: 380, h: 292 }; // what the canvas shows, in the character's own units
  var mix = function (a, b, k) { return a + (b - a) * k; };
  // Poses: [aL, eL, aR, eR] = shoulder angle from "arm down" and extra elbow bend, left arm then right arm (screen sides).
  var POSES = { idle: [0.12, 0.1, 0.12, 0.1], talk: [0.3, 1.5, 0.22, 0.5], open: [0.75, 1.0, 0.75, 1.0], shrug: [0.55, 1.9, 0.55, 1.9], wave: [0.12, 0.1, 2.35, 0.5], count: [0.12, 0.1, 2.2, 0.75], pointL: [1.95, 0.05, 0.15, 0.2], pointR: [0.15, 0.2, 1.95, 0.05] };

  function create(canvas, opt) {
    opt = opt || {};
    var ctx = canvas.getContext('2d'), S = { open: 0, round: 0.2, tOpen: 0, tRound: 0.2, pose: 'idle', poseUntil: 0, arms: POSES.idle.slice(), face: 0, tFace: 0, mood: 0.4, blinkAt: 2, blink: 0, nod: 0, speaking: false, t: 0 };
    var raf = 0, last = 0, running = false, stats = { frames: 0, ms: 0, max: 0 }, lastDraw = -1, side = opt.side || 'right'; // side of the screen the avatar stands on
    function path(pts, close) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); if (close) ctx.closePath(); }
    function poly(pts, fill, stroke, lw, alpha) { path(pts, true); if (alpha != null) ctx.globalAlpha = alpha; if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } ctx.globalAlpha = 1; }
    function line(pts, stroke, lw) { path(pts, false); ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
    function circle(x, y, r, fill, stroke, lw, ry) { ctx.beginPath(); ctx.ellipse(x, y, r, ry == null ? r : ry, 0, 0, 6.2832); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }
    function limb(pts, lw, col) { line(pts, INK, lw + 8); line(pts, col, lw); }
    function rrect(x, y, w, h, r, fill, stroke, lw) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }

    function draw() {
      var t0 = performance.now(), W = canvas.width, H = canvas.height, k = Math.min(W / VIEW.w, H / VIEW.h);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
      ctx.setTransform(k, 0, 0, k, (W - VIEW.w * k) / 2 - VIEW.x * k, H - (VIEW.y + VIEW.h) * k); ctx.lineJoin = ctx.lineCap = 'round';
      var bob = Math.sin(S.t * 1.3) * 1.6, a = S.arms, hands = [], i;
      ctx.save(); ctx.translate(0, -bob);
      for (i = 0; i < 2; i++) {
        var sd = i ? 1 : -1, sa = a[i * 2], e = sa + a[i * 2 + 1], sx = sd * 58, sy = -246;
        var ex = sx + Math.sin(sa) * sd * 60, ey = sy + Math.cos(sa) * 60, hx = ex + Math.sin(e) * sd * 58, hy = ey + Math.cos(e) * 58;
        limb([sx, sy, ex, ey, hx, hy], 26, ORD); hands.push([hx, hy]);
      }
      poly(TORSO, ORD, INK, 4.5);
      line([-30, -262, -16, -240, 16, -240, 30, -262], INK, 3); line([-9, -240, -11, -206], WH, 3); line([9, -240, 11, -206], WH, 3); rrect(-30, -196, 60, 30, 8, null, INK, 3);
      // head
      ctx.save(); ctx.translate(0, -262 + S.nod * 5); ctx.rotate(Math.sin(S.t * 0.7) * 0.02 + S.nod * 0.03 + S.face * 0.03); ctx.translate(0, 262);
      rrect(-13, -282, 26, 26, 0, SKIN, INK, 3);
      circle(-51, -322, 9, SKIN, INK, 3); circle(51, -322, 9, SKIN, INK, 3);
      rrect(-50, -376, 100, 108, 40, SKIN, INK, 4.5);
      poly([-46, -306, -30, -298, 0, -294, 30, -298, 46, -306, 44, -288, 30, -272, 0, -268, -30, -272, -44, -288], HAIR, null, 0, 0.2);
      poly(HAIR0, HAIR, INK, 3);
      line([-49, -330, -47, -346], GREY, 3); line([49, -330, 47, -346], GREY, 3);
      var f = S.face * 6, brow = S.mood > 1.5 ? -4 : 0;
      line([-28 + f, -338 + brow, -10 + f, -335 + brow], HAIR, 5); line([10 + f, -335 + brow, 28 + f, -338 + brow], HAIR, 5);
      if (S.blink > 0) { line([-24 + f, -322, -12 + f, -322], INK, 3); line([12 + f, -322, 24 + f, -322], INK, 3); }
      else { circle(-18 + f * 1.2, -322, 5.5, INK); circle(18 + f * 1.2, -322, 5.5, INK); }
      line([1 + f, -318, 5 + f, -304, -3 + f, -303], INK, 2.5);
      // mouth: a line at rest, an opening driven by the lip track while speaking
      var o = S.open, r = S.round, md = Math.min(1, S.mood);
      if (o < 0.07) line([-14 + f, -288, -6 + f, -284 + md * 3, 6 + f, -284 + md * 3, 14 + f, -288 - md * 1.5], INK, 3.5);
      else {
        var rx = mix(15, 7.5, r), ry = 2.5 + o * 11;
        circle(f, -285 + o * 2, rx, '#571225', INK, 3, ry);
        if (o > 0.35 && r < 0.6) { ctx.save(); ctx.beginPath(); ctx.ellipse(f, -285 + o * 2, rx - 1.5, ry - 1.5, 0, 0, 6.2832); ctx.clip(); ctx.fillStyle = WH; ctx.fillRect(f - rx, -285 + o * 2 - ry, rx * 2, ry * 0.42); ctx.restore(); }
      }
      ctx.restore();
      for (i = 0; i < 2; i++) circle(hands[i][0], hands[i][1], 14, SKIN, INK, 3);
      ctx.restore();
      var ms = performance.now() - t0; stats.frames++; stats.ms += ms; if (ms > stats.max) stats.max = ms;
    }
    function step(now) {
      if (!running) return; raf = requestAnimationFrame(step);
      var dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; S.t += dt;
      var k = 1 - Math.exp(-dt * 22); S.open += (S.tOpen - S.open) * k; S.round += (S.tRound - S.round) * k;
      S.face += (S.tFace - S.face) * (1 - Math.exp(-dt * 6));
      if (S.poseUntil && S.t > S.poseUntil) { S.pose = 'idle'; S.poseUntil = 0; }
      var target = POSES[S.pose] || POSES[S.speaking ? 'talk' : 'idle']; if (S.pose === 'idle' && S.speaking) target = POSES.talk;
      var ka = 1 - Math.exp(-dt * 7), wob = S.speaking && S.pose === 'idle' ? Math.sin(S.t * 3.1) * 0.22 : S.pose === 'wave' ? Math.sin(S.t * 9) * 0.35 : 0;
      for (var i = 0; i < 4; i++) S.arms[i] += (target[i] + (i === 1 || i === 3 ? wob * (i === 1 ? 1 : 0.6) : 0) - S.arms[i]) * ka;
      S.nod *= Math.exp(-dt * 3); if (S.speaking) S.nod += (S.open - 0.3) * dt * 1.2;
      if (S.blink > 0) S.blink -= dt; else if (S.t > S.blinkAt) { S.blink = 0.13; S.blinkAt = S.t + 2.4 + Math.random() * 3.2; }
      // Idle: 12 redraws per second are enough for breathing; speaking or moving: every frame.
      var busy = S.speaking || S.blink > 0 || Math.abs(S.tOpen - S.open) > 0.01 || S.poseUntil || Math.abs(S.tFace - S.face) > 0.01 || Math.abs(target[0] - S.arms[0]) + Math.abs(target[2] - S.arms[2]) > 0.01;
      if (busy || S.t - lastDraw > 1 / 12) { lastDraw = S.t; draw(); }
    }
    function size() { var r = canvas.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), w = Math.max(2, Math.round(r.width * d)), h = Math.max(2, Math.round(r.height * d)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; lastDraw = -1; } }
    var api = {
      start: function () { if (running) return; running = true; last = performance.now(); size(); raf = requestAnimationFrame(step); },
      stop: function () { running = false; cancelAnimationFrame(raf); },             // nothing is drawn or scheduled while stopped
      running: function () { return running; },
      resize: size,
      mouth: function (open, round, speaking) { S.tOpen = open; S.tRound = round; S.speaking = !!speaking; if (!speaking) S.tOpen = 0; },
      // names of the shared avatar contract; unknown names fall back to idle
      gesture: function (name, target, seconds) {
        var p = name === 'point' ? ((target === 'right') || (target !== 'left' && side === 'left') ? 'pointR' : 'pointL') : /^count/.test(name) ? 'count' : name === 'nod' ? 'idle' : name;
        if (name === 'nod') S.nod = 1.6; S.pose = POSES[p] ? p : 'idle'; S.poseUntil = S.pose === 'idle' ? 0 : S.t + (seconds || 2.4);
      },
      gaze: function (target) { S.tFace = target === 'slide' ? (side === 'left' ? 1 : -1) : target === 'left' ? -1 : target === 'right' ? 1 : 0; },
      emotion: function (name) { S.mood = name === 'smile' ? 1 : name === 'surprise' ? 2 : 0.4; },
      side: function (s) { side = s; },
      stats: function () { return { frames: stats.frames, avgMs: stats.frames ? stats.ms / stats.frames : 0, maxMs: stats.max, running: running }; },
      resetStats: function () { stats.frames = 0; stats.ms = 0; stats.max = 0; },
      drawNow: function () { size(); draw(); }
    };
    return api;
  }
  window.PZAvatar = { create: create, VIEW: VIEW, POSES: Object.keys(POSES) };
})();

// Presenter: autopilot, subtitles, avatar and timer on top of the deck player, without changing it.
// Reads the deck through what it already exposes: window.Deck.state() / .items(), window.DECK, window.DECK_CATALOG,
// the #next button and the slide iframes of #stage. Needs window.PRESENTER_SCRIPT (dist/script-data.js),
// PZTiming (timing.js) and PZAvatar (avatar.js). Works from file:// (classic scripts, no fetch, no module).
(function () {
  'use strict';
  var T = window.PZTiming, SC = window.PRESENTER_SCRIPT, Deck = window.Deck, D = window.DECK, CAT = window.DECK_CATALOG || {};
  if (!T || !SC || !Deck || !D) { if (window.console) console.warn('presenter: deck or script missing, not started'); return; }
  var KEY = 'kd-presenter-v1', BASE = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '');
  var byId = {}; SC.chapters.forEach(function (c) { byId[c.id] = c; });
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) { var e = document.createElement(tag), k; for (k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }

  // ---------- settings (URL > browser storage > script defaults) ----------
  var def = SC.defaults || {}, saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { saved = {}; }
  function q(name, re) { var m = new RegExp('[#&?]' + name + '=(' + re + ')').exec(location.hash + '&' + location.search); return m ? m[1] : null; }
  var O = {
    voice: q('voice', 'fr|en') || saved.voice || def.voice || 'fr',            // narration language (also the pace of the clock)
    sound: (q('sound', '0|1') || (saved.sound != null ? saved.sound : def.sound === false ? '0' : '1')) !== '0',
    subs: q('subs', 'fr|en|off') || saved.subs || def.subs || 'en',
    speed: +(q('speed', '[0-9.]+') || saved.speed || 1) || 1,
    avatar: (q('avatar', '0|1') || (saved.avatar != null ? saved.avatar : def.avatar === false ? '0' : '1')) !== '0',
    size: q('size', 's|m|l') || saved.size || def.size || 'm',
    layout: q('layout', 'frame|overlay') || saved.layout || def.layout || 'frame',
    takeover: q('takeover', 'pause|follow') || def.takeover || 'pause',
    timer: false
  };
  function keep() { try { localStorage.setItem(KEY, JSON.stringify({ voice: O.voice, sound: O.sound ? '1' : '0', subs: O.subs, speed: O.speed, avatar: O.avatar ? '1' : '0', size: O.size, layout: O.layout })); } catch (e) { /* private mode: not kept */ } }
  function ui() { return document.documentElement.lang === 'en' ? 'en' : 'fr'; }
  var L = {
    fr: { play: 'Lecture automatique', pause: 'Pause', hold: 'Reprendre ici', prevS: 'Phrase précédente', nextS: 'Phrase suivante', slower: 'Plus lent', faster: 'Plus vite', voice: 'Voix', sound: 'Son', subs: 'Sous-titres', off: 'non', avatar: 'Avatar', size: 'Taille', timer: 'Chrono', layout: 'Cadre', win: 'Fenêtre', left: 'reste', elapsed: 'écoulé', total: 'script', budget: 'créneau', margin: 'marge', over: 'dépassement', manual: 'Navigation manuelle : la narration attend.', done: 'Fin du fil.', nosound: 'Son bloqué par le navigateur : cliquez sur lecture.', stuck: 'Le slide n’avance pas : à vous.', draft: 'brouillon', none: 'pas de texte', now: 'En cours', next: 'Ensuite',
      nAvatar: 'Avatar animé', nRec: 'voix enregistrée de l’orateur', nSyn: 'voix de synthèse d’après la voix de l’orateur', nTest: 'voix de synthèse d’essai', nMute: 'sans voix' },
    en: { play: 'Autoplay', pause: 'Pause', hold: 'Resume here', prevS: 'Previous sentence', nextS: 'Next sentence', slower: 'Slower', faster: 'Faster', voice: 'Voice', sound: 'Sound', subs: 'Subtitles', off: 'off', avatar: 'Avatar', size: 'Size', timer: 'Timer', layout: 'Frame', win: 'Window', left: 'left', elapsed: 'elapsed', total: 'script', budget: 'slot', margin: 'margin', over: 'over', manual: 'Manual navigation: the narration waits.', done: 'End of the run.', nosound: 'Sound blocked by the browser: press play.', stuck: 'The slide does not advance: over to you.', draft: 'draft', none: 'no text', now: 'Now', next: 'Next',
      nAvatar: 'Animated avatar', nRec: 'recorded voice of the speaker', nSyn: 'synthetic voice made from the speaker’s voice', nTest: 'synthetic test voice', nMute: 'no voice' }
  };
  function tr(k) { return L[ui()][k]; }

  // ---------- deck readers ----------
  function order() { return Deck.items().filter(function (x) { return x.on; }).map(function (x) { return x.s + '/' + x.v; }); }
  function deckKey() { var s = Deck.state(); return s && s.slide && s.view != null ? s.slide + '/' + s.view : null; }
  function chapter(key) { return byId[key] || { id: key, fr: [], en: [], unscripted: true }; }
  function label(key) { var p = key.split('/'), l = ((CAT[p[0]] || {}).labels || {})[p[1]]; return l ? (typeof l === 'string' ? l : l[ui()] || l.fr || l.en) : key; }
  function frameOf(slide) { var fs = document.querySelectorAll('#stage iframe'), f = D.slides[slide] && D.slides[slide].file; for (var i = 0; i < fs.length; i++) if (f && (fs[i].getAttribute('src') || '').indexOf(f) >= 0) return fs[i]; return null; }
  function sendSlide(slide, m) { var f = frameOf(slide); if (!f || !f.contentWindow) return false; m.slide = slide; f.contentWindow.postMessage(m, '*'); return true; }
  function timeline(ch) { return T.chapter(ch, O.voice, { noAudio: !O.sound }); }

  // ---------- state ----------
  var S = { mode: 'stopped', key: null, ch: null, tl: null, t: 0, fired: {}, expect: null, waitFrom: 0, tries: 0, held: null, frozen: null, offSince: 0, started: 0, msg: '', audio: null, audioKey: '', cueI: -1 };
  var listeners = [], pipes = [];
  function emit(m) { m.source = 'presenter'; listeners.forEach(function (f) { try { f(m); } catch (e) { /* listener error */ } }); pipes.forEach(function (w) { try { w.postMessage(m, '*'); } catch (e) { /* closed */ } });
    try { window.postMessage(m, '*'); } catch (e) { /* ignore */ } } // the deck page itself always gets them (the cinematic loader listens there)
  function track() {
    var ch = S.ch, tl = S.tl, au = O.sound && ch.audio && ch.audio[O.voice];
    return { version: 1, id: ch.id.replace('/', '.'), lang: O.voice, audio: au ? au.src : null, voice: au ? au.kind || 'recorded' : null, duration: tl.dur, text: T.sentences(ch, O.voice).join(' '),
      sentences: tl.segs.map(function (g, i) { return { t: g.s, d: g.e - g.s, text: T.sentences(ch, O.voice)[i], i: i }; }), visemes: T.visemes(ch, O.voice, tl), visemeSource: au ? 'text+marks' : 'text', mouth: au && au.lip ? au.lip : null, cues: exportCues(ch, tl) };
  }
  function cueTime(c, tl) { var a = c.at; if (typeof a === 'number') return a; if (a === 'end') return tl.narr; var m = /^s(\d+)([+-][\d.]+)?$/.exec(String(a)); if (m && tl.segs[+m[1]]) return tl.segs[+m[1]].s + (+m[2] || 0); return 0; }
  function exportCues(ch, tl) { return (ch.cues || []).filter(function (c) { return c.gesture || c.gaze || c.emotion; }).map(function (c) { return c.gesture ? { t: cueTime(c, tl), type: 'gesture', name: c.gesture, target: c.target } : c.gaze ? { t: cueTime(c, tl), type: 'gaze', target: c.gaze } : { t: cueTime(c, tl), type: 'emotion', name: c.emotion }; }); }

  function stopAudio() { if (S.audio) { try { S.audio.pause(); } catch (e) { /* ignore */ } S.audio = null; S.audioKey = ''; } }
  function unfreeze() { if (S.held) { sendSlide(S.held, { type: 'resume' }); S.held = null; } if (S.frozen) { sendSlide(S.frozen, { type: 'resume' }); S.frozen = null; } }
  function loadAudio() {
    stopAudio(); var au = O.sound && S.ch.audio && S.ch.audio[O.voice]; if (!au) return;
    var a = new Audio(BASE + au.src); a.preload = 'auto'; a.playbackRate = O.speed; a.preservesPitch = true; S.audio = a; S.audioKey = S.key;
    a.addEventListener('error', function () { if (S.audio === a) { S.audio = null; S.tl = T.chapter(S.ch, O.voice, { noAudio: true }); } });
  }
  function playAudio() {
    var a = S.audio; if (!a) return; try { a.currentTime = Math.min(S.t, (a.duration || 1e9) - 0.05); } catch (e) { /* not seekable yet */ }
    var p = a.play(); if (p && p.catch) p.catch(function () { if (S.audio === a && S.mode === 'playing') { S.mode = 'paused'; S.msg = tr('nosound'); paint(); } });
  }
  function startChapter(key) {
    unfreeze(); S.key = key; S.ch = chapter(key); S.tl = timeline(S.ch); S.t = 0; S.fired = {}; S.expect = null; S.waitFrom = 0; S.tries = 0; S.cueI = -1; S.msg = '';
    loadAudio(); if (S.mode === 'playing') playAudio();
    if (av) { av.gaze('slide'); av.gesture('point', 'slide', 1.6); setTimeout(function () { if (av && S.key === key) av.gaze('audience'); }, 1800); }
    emit({ type: 'speak', track: track(), t: 0 }); paint();
  }
  function nextKey() { var o = order(), i = o.indexOf(S.key); return i >= 0 && i < o.length - 1 ? o[i + 1] : null; }
  function advance() {
    var n = nextKey(); if (!n) { S.mode = 'stopped'; S.msg = tr('done'); stopAudio(); emit({ type: 'stop' }); paint(); return; }
    S.expect = n; S.waitFrom = performance.now(); S.tries++;
    if (S.tries > 3) { S.mode = 'hold'; S.msg = tr('stuck'); S.expect = null; paint(); return; }
    unfreeze(); $('next').click();
  }
  function fire(c) {
    if (c.send) sendSlide(S.key.split('/')[0], JSON.parse(JSON.stringify(c.send)));
    if (av && c.gesture) av.gesture(c.gesture, c.target, c.seconds); if (av && c.gaze) av.gaze(c.gaze); if (av && c.emotion) av.emotion(c.emotion);
    if (c.wait) { S.mode = 'paused'; if (S.audio) S.audio.pause(); }
  }

  // ---------- the clock ----------
  var lastTick = performance.now();
  function tick() {
    var now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
    var dk = deckKey(); if (!dk) return;
    // A view outside the running order (a slide's transient entry view, or a free view opened from its header):
    // wait two seconds before calling it a takeover, so that a slide passing through such a view does not stop the run.
    if (dk !== S.key && S.mode === 'playing' && order().indexOf(dk) < 0) { if (!S.offSince) S.offSince = now; if (now - S.offSince < 2000) { if (S.expect) S.waitFrom = Math.max(S.waitFrom, now - 2500); mouth(false); return; } }
    S.offSince = 0;
    if (dk !== S.key) { // the deck moved: by us, by the slide itself, or by the human
      var forward = S.key && (dk === S.expect || dk === nextKey());
      if (S.mode === 'playing' && !forward && O.takeover === 'pause') { S.mode = 'hold'; stopAudio(); }
      startChapter(dk); if (S.mode === 'hold') { S.msg = tr('manual'); paint(); }
    }
    if (S.mode !== 'playing') { mouth(false); return; }
    if (S.expect) { // waiting for the deck to arrive on the next chapter
      if (now - S.waitFrom > 4500) advance();
      mouth(false); return;
    }
    var ch = S.ch, tl = S.tl, before = S.t;
    if (S.audio && !S.audio.paused && S.audio.readyState >= 2) S.t = S.audio.ended ? Math.max(S.t + dt * O.speed, tl.narr) : S.audio.currentTime; else S.t += dt * O.speed;
    (ch.cues || []).forEach(function (c, i) { if (!S.fired[i] && cueTime(c, tl) <= S.t) { S.fired[i] = 1; fire(c); } });
    // A slide that plays by itself is frozen on its settled frame while the narration of the chapter finishes.
    var hold = ch.hold != null ? cueTime({ at: ch.hold }, tl) : -1;
    if (hold >= 0 && !S.held && before < hold && S.t >= hold && tl.dur - hold > 0.7) { var sl = S.key.split('/')[0]; if (sendSlide(sl, { type: 'pause' })) S.held = sl; }
    if (S.t >= tl.dur) {
      S.t = tl.dur; unfreeze();
      if (ch.advance === 'slide' && nextKey()) { if (!S.waitFrom) S.waitFrom = now; if (now - S.waitFrom > (ch.slideWait || 3) * 1000) { S.waitFrom = 0; advance(); } }
      else advance();
    }
    mouth(true); paintLive();
    if (now - lastClock > 100) { lastClock = now; emit({ type: 'clock', id: S.key.replace('/', '.'), t: S.t, playing: true, rate: O.speed }); }
  }
  var lastClock = 0;
  function mouth(speaking) {
    if (!av) return; if (!speaking || !S.ch) { av.mouth(0, 0.2, false); return; }
    var au = O.sound && S.audio && S.ch.audio && S.ch.audio[O.voice], m = au && au.lip ? T.mouthTrack(au.lip, S.t) : T.mouthText(S.ch, O.voice, S.t, S.tl);
    var inSeg = S.tl.segs.some(function (g) { return S.t >= g.s && S.t < g.e; });
    av.mouth(m.open, m.round, inSeg);
  }

  // ---------- commands ----------
  function play() {
    if (!S.key) { var k = deckKey(); if (k) startChapter(k); else return; }
    if (S.mode === 'stopped' && !nextKey() && S.t >= S.tl.dur) { S.t = 0; S.fired = {}; }
    if (S.mode === 'hold') { S.t = 0; S.fired = {}; loadAudio(); }
    if (!S.started) S.started = Date.now();
    S.mode = 'playing'; S.msg = ''; S.expect = null; S.tries = 0; S.waitFrom = 0; lastTick = performance.now();
    if (S.frozen) { sendSlide(S.frozen, { type: 'resume' }); S.frozen = null; }
    playAudio(); emit({ type: 'speak', track: track(), t: S.t }); paint();
  }
  function pause() {
    if (S.mode !== 'playing') return; S.mode = 'paused'; if (S.audio) S.audio.pause();
    if (S.ch && S.ch.advance === 'slide' && !S.held) { var sl = S.key.split('/')[0]; if (sendSlide(sl, { type: 'pause' })) S.frozen = sl; }
    emit({ type: 'clock', id: S.key.replace('/', '.'), t: S.t, playing: false, rate: O.speed }); paint();
  }
  function toggle() { if (S.mode === 'playing') pause(); else play(); }
  function seekSentence(d) {
    if (!S.tl || !S.tl.segs.length) return; var i = -1; S.tl.segs.forEach(function (g, k) { if (S.t >= g.s - 0.05) i = k; });
    var n = d > 0 ? i + 1 : (S.t - (S.tl.segs[i] || { s: 0 }).s > 1.2 ? i : i - 1);
    if (n >= S.tl.segs.length) { S.t = S.tl.dur; return; } n = Math.max(0, n); S.t = S.tl.segs[n].s;
    (S.ch.cues || []).forEach(function (c, k) { S.fired[k] = cueTime(c, S.tl) < S.t ? 1 : 0; });
    if (S.audio) try { S.audio.currentTime = S.t; } catch (e) { /* ignore */ }
    emit({ type: 'speak', track: track(), t: S.t }); paintLive();
  }
  function set(k, v) {
    O[k] = v; keep();
    if (k === 'speed') { O.speed = Math.max(0.6, Math.min(1.6, Math.round(v * 20) / 20)); if (S.audio) S.audio.playbackRate = O.speed; keep(); }
    if ((k === 'voice' || k === 'sound') && S.ch) { var was = S.mode === 'playing', frac = S.tl.dur ? S.t / S.tl.dur : 0; S.tl = timeline(S.ch); S.t = frac * S.tl.dur; loadAudio(); if (was) playAudio(); emit({ type: 'speak', track: track(), t: S.t }); }
    layout(); paint();
  }

  // ---------- interface ----------
  var lastSub = null;
  var bar = el('div', { id: 'pz-bar', role: 'toolbar', 'aria-label': 'Presenter' }), subsBox = el('div', { id: 'pz-subs', 'aria-live': 'off' }), subsText = el('span');
  var avBox = el('div', { id: 'pz-avatar' }), avCanvas = el('canvas', { 'aria-hidden': 'true' }), note = el('div', { id: 'pz-note', role: 'note' }), timer = el('aside', { id: 'pz-timer', hidden: '' }), av = null, pop = null;
  subsBox.appendChild(subsText); avBox.append(avCanvas); document.body.append(subsBox, avBox, note, timer, bar);
  function b(id, fn) { var x = el('button', { id: 'pz-' + id, type: 'button' }); x.addEventListener('click', function (e) { e.stopPropagation(); fn(); x.blur(); }); bar.appendChild(x); return x; }
  var B = {
    play: b('play', toggle), prevS: b('prevs', function () { seekSentence(-1); }), nextS: b('nexts', function () { seekSentence(1); }),
    slower: b('slower', function () { set('speed', O.speed - 0.05); }), speed: bar.appendChild(el('span', { id: 'pz-speed' })), faster: b('faster', function () { set('speed', O.speed + 0.05); }),
    voice: b('voice', function () { set('voice', O.voice === 'fr' ? 'en' : 'fr'); }), sound: b('sound', function () { set('sound', !O.sound); }),
    subs: b('subsb', function () { set('subs', O.subs === 'en' ? 'fr' : O.subs === 'fr' ? 'off' : 'en'); }),
    avatar: b('avatarb', function () { set('avatar', !O.avatar); }), size: b('size', function () { set('size', O.size === 's' ? 'm' : O.size === 'm' ? 'l' : 's'); }),
    layout: b('layout', function () { set('layout', O.layout === 'frame' ? 'overlay' : 'frame'); }),
    timer: b('timerb', function () { O.timer = !O.timer; paint(); }), status: bar.appendChild(el('span', { id: 'pz-status' }))
  };
  function layout() {
    var cls = document.body.classList, ch = S.ch || {}, need = O.subs !== 'off' || O.avatar;
    cls.toggle('pz-frame', need && O.layout === 'frame'); cls.toggle('pz-overlay', need && O.layout === 'overlay');
    cls.remove('pz-s', 'pz-m', 'pz-l'); cls.add('pz-' + O.size);
    var sp = (ch.subs && ch.subs.pos) || 'bottom', ap = (ch.avatar && ch.avatar.pos) || 'br', frame = O.layout === 'frame';
    subsBox.className = (frame ? 'band' : sp) + (lastSub ? ' show' : ''); avBox.className = frame ? 'br' : ap;
    var show = O.avatar && !(O.layout === 'overlay' && ap === 'off') && !document.hidden;
    avBox.hidden = !show;
    if (show) { if (!av) av = window.PZAvatar.create(avCanvas, {}); av.side(/l$/.test(avBox.className) ? 'left' : 'right'); av.resize(); av.start(); } else if (av) av.stop();
    note.className = avBox.className;
  }
  function totals() {
    var o = order(), i = o.indexOf(S.key), all = 0, left = 0, rows = [];
    o.forEach(function (k, n) { var ch = chapter(k), d = (k === S.key && S.tl ? S.tl : timeline(ch)).dur; all += d; if (n > i) left += d; rows.push({ key: k, dur: d, at: all - d, unscripted: !!ch.unscripted, draft: ch.status }); });
    if (i >= 0 && S.tl) left += Math.max(0, S.tl.dur - S.t);
    return { all: all / O.speed, left: (i < 0 ? all : left) / O.speed, rows: rows, index: i, count: o.length, budget: ((SC.budget || {}).talkMin || 30) * 60 };
  }
  function noteText() {
    var au = O.sound && S.ch && S.ch.audio && S.ch.audio[O.voice], parts = [];
    var showAv = O.avatar && !avBox.hidden; if (showAv) parts.push(tr('nAvatar'));
    if (au) parts.push(au.kind === 'synthetic' ? tr('nSyn') : au.kind === 'test' ? tr('nTest') : tr('nRec')); else if (showAv) parts.push(tr('nMute'));
    return showAv || (au && au.kind && au.kind !== 'recorded') ? parts.join(' · ') : '';
  }
  function paint() {
    var u = ui(); B.play.textContent = S.mode === 'playing' ? '⏸' : '▶'; B.play.title = (S.mode === 'playing' ? tr('pause') : S.mode === 'hold' ? tr('hold') : tr('play')) + ' (Alt+P)'; B.play.classList.toggle('pri', S.mode === 'hold');
    B.prevS.textContent = '⏮'; B.prevS.title = tr('prevS') + ' (Alt+,)'; B.nextS.textContent = '⏭'; B.nextS.title = tr('nextS') + ' (Alt+.)';
    B.slower.textContent = '−'; B.slower.title = tr('slower'); B.faster.textContent = '+'; B.faster.title = tr('faster'); B.speed.textContent = O.speed.toFixed(2) + '×';
    B.voice.textContent = tr('voice') + ' ' + O.voice.toUpperCase(); B.voice.title = tr('voice') + ' (Alt+V)';
    B.sound.textContent = O.sound ? '🔊' : '🔇'; B.sound.title = tr('sound');
    B.subs.textContent = (u === 'fr' ? 'ST ' : 'CC ') + (O.subs === 'off' ? tr('off') : O.subs.toUpperCase()); B.subs.title = tr('subs') + ' (Alt+S)';
    B.avatar.textContent = tr('avatar'); B.avatar.title = tr('avatar') + ' (Alt+A)'; B.avatar.classList.toggle('on', O.avatar);
    B.size.textContent = O.size.toUpperCase(); B.size.title = tr('size'); B.layout.textContent = tr('layout'); B.layout.title = 'frame / overlay'; B.layout.classList.toggle('on', O.layout === 'frame');
    B.timer.textContent = tr('timer'); B.timer.title = tr('timer') + ' (Alt+T)'; B.timer.classList.toggle('on', O.timer);
    document.body.classList.toggle('pz-playing', S.mode === 'playing'); document.body.classList.toggle('pz-hold', S.mode === 'hold');
    layout(); var nt = noteText(); note.textContent = nt; note.hidden = !nt; timer.hidden = !O.timer; paintLive(true);
  }
  var lastSlow = 0;
  function paintLive(force) {
    var txt = '';
    if (S.ch && O.subs !== 'off' && (S.mode === 'playing' || S.mode === 'paused')) {
      var cs = T.cues(S.ch, O.voice, O.subs, { timeline: S.tl }); for (var i = 0; i < cs.length; i++) if (S.t >= cs[i].s && S.t < cs[i].e) { txt = cs[i].text; S.cueI = cs[i].i; break; }
    }
    if (txt !== lastSub) { lastSub = txt; subsText.textContent = txt; subsBox.classList.toggle('show', !!txt); subsBox.lang = O.subs; }
    var now = performance.now(); if (!force && now - lastSlow < 250) return; lastSlow = now;
    var tt = totals(); B.status.textContent = (tt.index < 0 ? '·' : tt.index + 1) + '/' + tt.count + ' · −' + T.clock(tt.left) + (S.msg ? ' · ' + S.msg : '');
    if (O.timer || pop) { var h = timerHtml(tt); if (O.timer) timer.innerHTML = h; if (pop && !pop.closed) pop.document.getElementById('t').innerHTML = h; else pop = null; }
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function timerHtml(tt) {
    var el2 = S.started ? (Date.now() - S.started) / 1000 : 0, margin = tt.budget - tt.all, proj = el2 + tt.left, ch = S.ch || {}, other = O.voice === 'fr' ? 'en' : 'fr';
    var si = -1; if (S.tl) S.tl.segs.forEach(function (g, k) { if (S.t >= g.s - 0.05) si = k; });
    var a = T.sentences(ch, O.voice), o2 = T.sentences(ch, other);
    var h = '<div class="big"><b>−' + T.clock(tt.left) + '</b><span>' + tr('left') + '</span></div>' +
      '<div class="kv"><span>' + tr('elapsed') + '</span><b>' + T.clock(el2) + '</b><span>' + tr('total') + ' ' + O.speed.toFixed(2) + '×</span><b>' + T.clock(tt.all) + '</b><span>' + tr('budget') + '</span><b>' + T.clock(tt.budget) + '</b>' +
      '<span>' + (margin >= 0 ? tr('margin') : tr('over')) + '</span><b class="' + (margin >= 0 ? 'ok' : 'bad') + '">' + T.clock(Math.abs(margin)) + '</b><span>→ fin</span><b class="' + (proj <= tt.budget ? 'ok' : 'bad') + '">' + T.clock(proj) + '</b></div>' +
      '<div class="say"><i>' + tr('now') + ' · ' + esc(label(S.key || '')) + (S.tl ? ' · ' + T.clock(S.t) + ' / ' + T.clock(S.tl.dur) : '') + (SC.status === 'draft' ? ' · ' + tr('draft') : '') + '</i><p>' + esc(a[Math.max(0, si)] || tr('none')) + '</p><p class="alt">' + esc(o2[Math.max(0, si)] || '') + '</p><i>' + tr('next') + '</i><p class="nx">' + esc(a[si + 1] || '—') + '</p></div><ol>';
    tt.rows.forEach(function (r, n) { if (Math.abs(n - tt.index) > 6 && tt.index >= 0) return; h += '<li class="' + (n === tt.index ? 'cur' : n < tt.index ? 'past' : '') + (r.unscripted ? ' un' : '') + '"><span>' + (n + 1) + '</span><span>' + esc(label(r.key)) + '</span><span>' + T.clock(r.dur / O.speed) + '</span></li>'; });
    return h + '</ol>';
  }
  function popup() {
    if (pop && !pop.closed) { pop.focus(); return; }
    pop = window.open('', 'pz-timer', 'width=520,height=820'); if (!pop) return;
    var css = Array.prototype.map.call(document.querySelectorAll('link[rel=stylesheet]'), function (l) { return '<link rel="stylesheet" href="' + l.href + '">'; }).join('');
    pop.document.write('<!doctype html><meta charset="utf-8"><title>Chrono</title>' + css + '<body class="pz-pop"><aside id="t" class="pz-timer-pop"></aside></body>'); pop.document.close(); paintLive(true);
  }
  timer.addEventListener('dblclick', popup);

  // Alt+key, on the page and (same origin only) inside the slides, so that slide keys are never shadowed.
  function onKey(e) {
    if (!e.altKey || e.ctrlKey || e.metaKey) return; var k = e.key.toLowerCase(), c = e.code;
    if (k === 'p' || c === 'KeyP') toggle(); else if (c === 'KeyS') B.subs.click(); else if (c === 'KeyV') B.voice.click(); else if (c === 'KeyT') B.timer.click(); else if (c === 'KeyA') B.avatar.click();
    else if (c === 'Comma') seekSentence(-1); else if (c === 'Period') seekSentence(1); else if (c === 'Minus') B.slower.click(); else if (c === 'Equal') B.faster.click(); else if (c === 'KeyW') popup(); else return;
    e.preventDefault(); e.stopPropagation();
  }
  window.addEventListener('keydown', onKey, true);
  function hookFrames() { Array.prototype.forEach.call(document.querySelectorAll('#stage iframe'), function (f) { if (f.__pz) return; try { f.contentWindow.addEventListener('keydown', onKey, true); f.__pz = 1; f.addEventListener('load', function () { try { f.contentWindow.addEventListener('keydown', onKey, true); } catch (e) { /* file:// */ } }); } catch (e) { f.__pz = 1; /* file://: buttons only while the focus is in a slide */ } }); }
  document.addEventListener('visibilitychange', function () { layout(); });
  new MutationObserver(function () { paint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  setInterval(function () { hookFrames(); tick(); }, 50);
  paint();
  if (q('auto', '1')) setTimeout(play, 600);

  window.Presenter = {
    play: play, pause: pause, toggle: toggle, set: set, sentence: seekSentence, timerWindow: popup,
    avatar: function (on) { set('avatar', !!on); },
    on: function (fn) { listeners.push(fn); }, pipe: function (w) { pipes.push(w); },
    order: order, totals: totals,
    state: function () { return { mode: S.mode, id: S.key, t: S.t, dur: S.tl ? S.tl.dur : 0, playing: S.mode === 'playing', rate: O.speed, voice: O.voice, sound: O.sound, subs: O.subs, avatar: O.avatar, layout: O.layout, size: O.size, subtitle: lastSub || '', note: note.hidden ? '' : note.textContent, audio: !!S.audio, held: !!S.held, msg: S.msg, track: S.ch ? track() : null, avatarStats: av ? av.stats() : null }; }
  };
})();
