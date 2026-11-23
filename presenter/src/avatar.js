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
    function circle(x, y, r, fill, stroke, lw, ry) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0, r), Math.max(0, ry == null ? r : ry), 0, 0, 6.2832); if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); } }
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
        if (o > 0.35 && r < 0.6) { ctx.save(); ctx.beginPath(); ctx.ellipse(f, -285 + o * 2, Math.max(0, rx - 1.5), Math.max(0, ry - 1.5), 0, 0, 6.2832); ctx.clip(); ctx.fillStyle = WH; ctx.fillRect(f - rx, -285 + o * 2 - ry, rx * 2, ry * 0.42); ctx.restore(); }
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
