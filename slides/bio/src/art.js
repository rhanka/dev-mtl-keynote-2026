// Drawn vocabulary: the character (six looks, articulated), a generic figure, and the props of each era.
// Everything is flat color + ink outline, issued through BioGfx every frame. Local units are stage pixels.
(function () {
  'use strict';
  var INK = '#01055e', OR = '#ff9b62', ORD = '#e87432', BL = '#cfe0ff', PALE = '#eef0fb', SKIN = '#f3cdb0', HAIR = '#2b2422', GREY = '#9aa3b5', YEL = '#ffd24a', WH = '#ffffff', MUTE = '#6b7280';
  var C = { INK: INK, OR: OR, ORD: ORD, BL: BL, PALE: PALE, SKIN: SKIN, HAIR: HAIR, GREY: GREY, YEL: YEL, WH: WH, MUTE: MUTE };
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var ease = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var K = function (u, a, b) { return ease((u - a) / (b - a)); };               // eased 0..1 between a and b
  var pop = function (u, a, d) { var t = clamp((u - a) / (d || 0.45), 0, 1); if (t <= 0) return 0; var s = 1.70158; t -= 1; return t * t * ((s + 1) * t + s) + 1; }; // overshoot
  var mix = function (a, b, k) { return a + (b - a) * k; };

  // ---------- the character ----------
  var LOOKS = [
    { s: 0.84, hair: 1, top: OR, short: 1, pants: '#6d83c9' },                                  // 1994, 17 years old
    { s: 0.95, hair: 0, top: '#dfe7ff', pants: '#2f338c', collar: 1 },                          // 2002
    { s: 1, hair: 0, top: '#1c2170', jacket: 1, shirt: WH, tie: 1, pants: '#1c2170' },          // 2008, the tie
    { s: 1, hair: 0, top: '#7d8fd1', pants: '#3b4252', collar: 1, stub: 0.5 },                  // 2016
    { s: 1, hair: 0, top: '#1c2170', jacket: 1, shirt: BL, pants: '#3b4252', stub: 1 },         // 2022 (as on the dev/mtl photo)
    { s: 1, hair: 0, top: ORD, hood: 1, pants: '#1c2170', stub: 1, grey: 1 },                   // 2025-2026
  ];
  var HAIR0 = [-51, -322, -54, -352, -44, -380, -18, -394, 14, -396, 42, -384, 54, -356, 51, -322, 44, -344, 30, -356, 6, -352, -20, -358, -40, -348];
  var HAIR1 = [-54, -316, -60, -356, -48, -390, -18, -406, 16, -408, 46, -394, 60, -360, 55, -318, 46, -336, 34, -350, 12, -340, -8, -352, -30, -338, -44, -330];
  var TORSO = [-60, -262, 60, -262, 66, -238, 52, -146, -52, -146, -66, -238];
  function limb(g, pts, lw, col) { g.line(pts, { stroke: INK, lw: lw + 8, wob: 0 }); g.line(pts, { stroke: col, lw: lw, wob: 0 }); }
  // p: { x, y, s, look, walk, aL, aR, eL, eR, bob, blink, mood, tilt, squash, face (-1 left, 1 right) }
  function me(g, p) {
    var L = LOOKS[p.look | 0] || LOOKS[5], s = (p.s || 1) * L.s, sq = p.squash == null ? 1 : p.squash;
    g.save(); g.translate(p.x, p.y); g.scale(s * (2 - sq), s * sq);
    var wk = p.walk || 0, sw = Math.sin(wk) * 26, bob = (p.bob || 0) + (wk ? Math.abs(Math.cos(wk)) * 5 : 0);
    // legs and shoes
    var legs = [[-22, sw], [22, -sw]];
    for (var i = 0; i < 2; i++) {
      var fx = legs[i][0] + legs[i][1], lift = wk ? Math.max(0, (i ? -1 : 1) * Math.cos(wk)) * 10 : 0;
      limb(g, [legs[i][0], -150 - bob, fx, -12 - lift], 30, L.pants);
      g.circle(fx + 6, -8 - lift, 22, { fill: INK }, 10);
    }
    g.translate(0, -bob);
    // arms (behind the torso at the shoulder, hands in front)
    var hands = [];
    for (i = 0; i < 2; i++) {
      var side = i ? 1 : -1, a = i ? p.aR || 0 : p.aL || 0, e = a + (i ? p.eR || 0 : p.eL || 0), sx = side * 58, sy = -246;
      var ex = sx + Math.sin(a) * side * 60, ey = sy + Math.cos(a) * 60, hx = ex + Math.sin(e) * side * 58, hy = ey + Math.cos(e) * 58;
      if (L.short) { limb(g, [sx, sy, ex, ey, hx, hy], 20, SKIN); limb(g, [sx, sy, mix(sx, ex, 0.55), mix(sy, ey, 0.55)], 28, L.top); }
      else limb(g, [sx, sy, ex, ey, hx, hy], 26, L.top);
      hands.push([hx, hy]);
    }
    // torso
    g.poly(TORSO, { fill: L.top, stroke: INK, lw: 4.5, convex: true });
    if (L.jacket) { g.poly([-20, -262, 20, -262, 0, -196], { fill: L.shirt, stroke: INK, lw: 3, convex: true }); g.line([-20, -262, -30, -228, 0, -196, 30, -228, 20, -262], { stroke: INK, lw: 3 }); }
    if (L.tie) g.poly([-7, -260, 7, -260, 11, -206, 0, -190, -11, -206], { fill: OR, stroke: INK, lw: 2.5, convex: true });
    if (L.collar) g.line([-22, -262, 0, -240, 22, -262], { stroke: INK, lw: 3 });
    if (L.hood) { g.line([-30, -262, -16, -240, 16, -240, 30, -262], { stroke: INK, lw: 3 }); g.line([-9, -240, -11, -206], { stroke: WH, lw: 3 }); g.line([9, -240, 11, -206], { stroke: WH, lw: 3 }); g.rect(-30, -196, 60, 30, { stroke: INK, lw: 3, r: 8 }); }
    // head
    g.translate(0, -262); g.rotate(p.tilt || 0); g.translate(0, 262);
    g.rect(-13, -282, 26, 26, { fill: SKIN, stroke: INK, lw: 3 });
    g.circle(-51, -322, 9, { fill: SKIN, stroke: INK, lw: 3 }); g.circle(51, -322, 9, { fill: SKIN, stroke: INK, lw: 3 });
    g.save(); g.translate(-50, -376); g.poly(g.rr(100, 108, 40), { fill: SKIN, stroke: INK, lw: 4.5, convex: true }); g.restore();
    if (L.stub) g.poly([-46, -306, -30, -298, 0, -294, 30, -298, 46, -306, 44, -288, 30, -272, 0, -268, -30, -272, -44, -288], { fill: HAIR, a: 0.2 * L.stub });
    g.poly(L.hair ? HAIR1 : HAIR0, { fill: HAIR, stroke: INK, lw: 3 });
    if (L.grey) { g.line([-49, -330, -47, -346], { stroke: GREY, lw: 3 }); g.line([49, -330, 47, -346], { stroke: GREY, lw: 3 }); }
    var f = (p.face || 0) * 5;
    g.line([-28 + f, -338, -10 + f, -335], { stroke: HAIR, lw: 5, wob: 0 }); g.line([10 + f, -335, 28 + f, -338], { stroke: HAIR, lw: 5, wob: 0 });
    if (p.blink) { g.line([-24 + f, -322, -12 + f, -322], { stroke: INK, lw: 3 }); g.line([12 + f, -322, 24 + f, -322], { stroke: INK, lw: 3 }); }
    else { g.circle(-18 + f, -322, 5.5, { fill: INK }); g.circle(18 + f, -322, 5.5, { fill: INK }); }
    g.line([1 + f, -318, 5 + f, -304, -3 + f, -303], { stroke: INK, lw: 2.5, wob: 0 });
    var md = p.mood || 0;
    if (md >= 2) g.circle(f, -286, 8, { fill: INK }, 10);
    else g.line([-14 + f, -288, -6 + f, -284 + md * 3, 6 + f, -284 + md * 3, 14 + f, -288 - md * 3], { stroke: INK, lw: 3.5, wob: 0 });
    // hands on top
    g.restore(); g.save(); g.translate(p.x, p.y); g.scale(s * (2 - sq), s * sq); g.translate(0, -bob);
    var out = { s: s };
    for (i = 0; i < 2; i++) { g.circle(hands[i][0], hands[i][1], 14, { fill: SKIN, stroke: INK, lw: 3 }); out[i ? 'hr' : 'hl'] = g.tp(hands[i][0], hands[i][1]); }
    out.head = g.tp(0, -400); out.chest = g.tp(0, -210);
    g.restore();
    return out;
  }
  // Generic figure for any other real person: no facial likeness, only a name tag.
  var FACE_CROP = [0.494, 0.31, 0.205]; // centre x, centre y, radius of the head in the portrait, as fractions of its size
  function person(g, x, y, s, name, wave) {
    g.save(); g.translate(x, y); g.scale(s);
    var HOOD = '#2e6b4f';
    limb(g, [-18, -140, -18, -10], 26, '#3d4458'); limb(g, [18, -140, 18, -10], 26, '#3d4458');
    limb(g, [-52, -236, -64, -170], 22, HOOD); limb(g, [52, -236, 70 + (wave || 0) * 20, -236 - (wave || 0) * 60], 22, HOOD);
    g.poly([-56, -250, 56, -250, 50, -138, -50, -138], { fill: HOOD, stroke: INK, lw: 4.5, convex: true });
    g.poly([-16, -250, 16, -250, 10, -214, -10, -214], { fill: INK, convex: true });
    if (g.hasFace()) { g.circle(0, -306, 58, { fill: WH }); g.face(0, -306, 58, FACE_CROP); g.circle(0, -306, 58, { stroke: INK, lw: 4.5 }); }
    else g.circle(0, -300, 46, { fill: PALE, stroke: INK, lw: 4.5 });
    g.restore();
    if (name) tag(g, name, x, y + 46 * s, 1, { size: 30 });
  }

  // ---------- labels ----------
  // A pill label centered on (x, y). o: { size, fill, c, w, al }
  function tag(g, str, x, y, k, o) {
    if (k <= 0.01 || !str) return 0;
    o = o || {}; var size = o.size || 34, wt = o.w || 600, tw = g.measure(str, size, wt), w = tw + size * 1.1, h = size * 1.6;
    var x0 = o.al === 'l' ? x : x - w / 2;
    g.save(); g.translate(x0 + w / 2, y); g.scale(0.72 + 0.28 * Math.min(k, 1.08)); g.alpha(clamp(k * 1.5, 0, 1));
    g.rect(-w / 2, -h / 2, w, h, { fill: o.fill || WH, stroke: o.line || INK, lw: 3.5, r: h / 2 });
    g.text(str, -tw / 2, size * 0.35, { size: size, w: wt, c: o.c || INK });
    g.restore(); return w;
  }
  function bubble(g, x, y, w, h, k, tailX, tailY) { // thought cloud centered on (x, y); tail goes to (tailX, tailY)
    if (k <= 0.01) return;
    g.save(); g.translate(x, y); g.scale(Math.min(k, 1.05)); g.alpha(clamp(k * 2, 0, 1));
    var b = [[-0.3, -0.25, 0.3], [0.05, -0.34, 0.32], [0.34, -0.14, 0.28], [0.36, 0.16, 0.26], [0.08, 0.3, 0.3], [-0.26, 0.26, 0.28], [-0.42, 0.02, 0.24], [0, 0, 0.42]];
    var i; for (i = 0; i < b.length; i++) g.circle(b[i][0] * w, b[i][1] * h, b[i][2] * h + 5, { fill: INK }, null);
    for (i = 0; i < b.length; i++) g.circle(b[i][0] * w, b[i][1] * h, b[i][2] * h, { fill: WH });
    g.restore();
    if (tailX != null) for (i = 1; i <= 3; i++) { var q = i / 4; g.circle(mix(x - w * 0.3, tailX, q), mix(y + h * 0.42, tailY, q), (20 - i * 4) * k, { fill: WH, stroke: INK, lw: 3.5 }); }
  }
  function speech(g, str, x, y, k, o) { // speech balloon above (x, y)
    if (k <= 0.01) return; o = o || {}; var size = o.size || 34, tw = g.measure(str, size, 600), w = tw + 44, h = size * 1.8;
    g.save(); g.translate(x, y); g.scale(0.72 + 0.28 * Math.min(k, 1.06)); g.alpha(clamp(k * 2, 0, 1));
    g.poly([-12, -16, 12, -16, 0, 4], { fill: WH, stroke: INK, lw: 3.5, convex: true });
    g.rect(-w / 2, -h - 14, w, h, { fill: o.fill || WH, stroke: INK, lw: 3.5, r: 18 });
    g.rect(-10, -18, 20, 6, { fill: o.fill || WH });
    g.text(str, -tw / 2, -14 - h / 2 + size * 0.36, { size: size, w: 600, c: o.c || INK });
    g.restore();
  }

  // ---------- 1994: the book, digits, network, spark ----------
  function cover(g, w, h) { // our own flat rendering of a textbook cover (used when no photo is supplied)
    g.rect(0, 0, w, h, { fill: '#2e6fb3', stroke: INK, lw: 5, r: 6 });
    var u = w / 100;
    g.text('NEURAL', 8 * u, 17 * u, { size: 15 * u, w: 800, c: WH }); g.text('NETWORKS', 8 * u, 32 * u, { size: 15 * u, w: 800, c: WH });
    g.text('A COMPREHENSIVE FOUNDATION', 8 * u, 42 * u, { size: 4.6 * u, w: 700, c: WH });
    for (var i = 0; i < 4; i++) { var y = (56 + i * 17) * u; g.rect(30 * u, y, 13 * u, 10 * u, { fill: '#c9a227' }); g.line([18 * u, y + 5 * u, 30 * u, y + 5 * u], { stroke: '#d6334b', lw: 1.6 * u, wob: 0 }); g.line([43 * u, y + 5 * u, 58 * u, (i < 2 ? 70 : 104) * u], { stroke: '#d6334b', lw: 1.6 * u, wob: 0 }); }
    g.line([18 * u, 61 * u, 18 * u, 112 * u], { stroke: '#d6334b', lw: 1.6 * u, wob: 0 });
    g.circle(60 * u, 70 * u, 5 * u, { fill: '#c9a227' }); g.circle(60 * u, 104 * u, 5 * u, { fill: '#c9a227' }); g.circle(84 * u, 87 * u, 5 * u, { fill: '#c9a227' });
    g.line([65 * u, 70 * u, 80 * u, 84 * u], { stroke: '#d6334b', lw: 1.6 * u, wob: 0 }); g.line([65 * u, 104 * u, 80 * u, 90 * u], { stroke: '#d6334b', lw: 1.6 * u, wob: 0 });
    g.text('SIMON HAYKIN', 8 * u, h - 8 * u, { size: 9 * u, w: 800, c: INK });
  }
  // Book centered on (0,0), height h; open 0..1 turns the cover into two pages.
  function book(g, h, open) {
    var w = h * 0.673;
    if (open < 0.5) {
      g.save(); g.scale(1 - open * 1.6, 1); g.translate(-w / 2, -h / 2);
      g.rect(8, 8, w, h, { fill: PALE, stroke: INK, lw: 4, r: 6 });
      if (g.hasImage()) { g.image(0, 0, w, h); g.rect(0, 0, w, h, { stroke: INK, lw: 5, r: 4 }); } else { g.save(); g.scale(w / 400); cover(g, 400, 400 / 0.673); g.restore(); } // fixed text sizes, scaled as a whole
      g.restore();
    } else {
      var k = (open - 0.5) * 2, pw = w * 0.95 * k;
      for (var s = -1; s <= 1; s += 2) {
        g.poly([0, -h / 2, s * pw, -h / 2 - 14 * k, s * pw, h / 2 - 14 * k, 0, h / 2], { fill: WH, stroke: INK, lw: 4, convex: true });
        for (var i = 0; i < 6; i++) { var y = -h / 2 + h * (0.16 + i * 0.12); g.line([s * pw * 0.14, y - 2 * k, s * pw * 0.86, y - 12 * k], { stroke: GREY, lw: 3 }); }
      }
      g.line([0, -h / 2, 0, h / 2], { stroke: INK, lw: 5 });
    }
  }
  var DIGITS = {
    7: ['#######', '.....##', '....##.', '....##.', '...##..', '...##..', '..##...', '..##...', '..##...'],
    3: ['.#####.', '##...##', '.....##', '...###.', '.....##', '.....##', '.....##', '##...##', '.#####.'],
    4: ['....##.', '...###.', '..####.', '.##.##.', '##..##.', '#######', '....##.', '....##.', '....##.'],
  };
  function digit(g, d, x, y, cell, a) { // a pixel-grid handwritten digit centered on (x, y)
    var rows = DIGITS[d]; if (a <= 0.01) return;
    g.save(); g.translate(x - cell * 4.5, y - cell * 5.5); g.alpha(a);
    g.rect(0, 0, cell * 9, cell * 11, { fill: INK, r: cell * 0.8 });
    for (var r = 0; r < 9; r++) for (var c = 0; c < 7; c++) if (rows[r].charAt(c) === '#') g.rect((c + 1) * cell - 0.5, (r + 1) * cell - 0.5, cell + 1, cell + 1, { fill: WH });
    g.restore();
  }
  // Small feed-forward network in a w x h box centered on (0,0); act 0..1 sends the signal left to right.
  function nn(g, w, h, act, lit) {
    var layers = [4, 5, 3], pos = [], i, j, l;
    for (l = 0; l < 3; l++) { pos.push([]); for (i = 0; i < layers[l]; i++) pos[l].push([(l - 1) * w / 2, (i - (layers[l] - 1) / 2) * h / (layers[l] + 0.4)]); }
    for (l = 0; l < 2; l++) for (i = 0; i < layers[l]; i++) for (j = 0; j < layers[l + 1]; j++) {
      var a = pos[l][i], b = pos[l + 1][j], on = act > l * 0.5 + 0.1;
      g.line([a[0], a[1], b[0], b[1]], { stroke: on ? OR : '#c7cbe6', lw: on ? 3 : 2, wob: 0 });
      var q = clamp((act - l * 0.5) * 2, 0, 1); if (q > 0 && q < 1 && (i + j) % 2 === 0) g.circle(mix(a[0], b[0], q), mix(a[1], b[1], q), 5, { fill: ORD });
    }
    for (l = 0; l < 3; l++) for (i = 0; i < layers[l]; i++) {
      var hot = act > l * 0.5 + (l ? 0 : -1), win = l === 2 && i === 1 && lit > 0;
      g.circle(pos[l][i][0], pos[l][i][1], win ? 15 + lit * 5 : 12, { fill: win ? ORD : hot ? OR : WH, stroke: INK, lw: 3 });
    }
    return pos;
  }
  function bulb(g, x, y, s, on) {
    g.save(); g.translate(x, y); g.scale(s);
    if (on > 0.02) for (var i = 0; i < 9; i++) { var a = -Math.PI * (i / 8) * 1.3 + 0.47, r0 = 58, r1 = 58 + 26 * on; g.line([Math.cos(a) * r0, -8 + Math.sin(a) * r0, Math.cos(a) * r1, -8 + Math.sin(a) * r1], { stroke: ORD, lw: 5 }); }
    g.rect(-16, 26, 32, 26, { fill: GREY, stroke: INK, lw: 3.5, r: 5 });
    g.circle(0, -8, 42, { fill: on > 0.5 ? YEL : WH, stroke: INK, lw: 4.5 });
    g.line([-12, 8, -6, -12, 0, 2, 6, -12, 12, 8], { stroke: on > 0.5 ? ORD : GREY, lw: 3.5 });
    g.restore();
  }
  var HEART = (function () { var p = []; for (var i = 0; i < 28; i++) { var t = i / 28 * 6.2832; p.push(16 * Math.pow(Math.sin(t), 3) * 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * 3); } return p; })();
  function heart(g, x, y, s, on) { g.save(); g.translate(x, y); g.scale(s * (0.9 + 0.12 * on)); g.poly(HEART, { fill: on > 0.5 ? '#e5484d' : WH, stroke: INK, lw: 4.5 }); g.restore(); }
  function spark(g, kind, x, y, s, on) { if (s <= 0.01) return; (kind === 'heart' ? heart : bulb)(g, x, y, s, on); }

  // ---------- icons (about 180 px wide, base centered on (0,0)) ----------
  function at(g, x, y, k, fn) { if (k <= 0.01) return; g.save(); g.translate(x, y); g.scale(Math.min(k, 1.08)); g.alpha(clamp(k * 2, 0, 1)); fn(); g.restore(); }
  function monitor(g, u) { // desk + screen: waveform and transcript lines (speech annotation)
    g.rect(-150, -18, 300, 18, { fill: PALE, stroke: INK, lw: 4, r: 4 }); g.rect(-130, 0, 14, 110, { fill: PALE, stroke: INK, lw: 4 }); g.rect(116, 0, 14, 110, { fill: PALE, stroke: INK, lw: 4 });
    g.rect(-14, -50, 28, 32, { fill: GREY, stroke: INK, lw: 3.5 });
    g.rect(-130, -230, 260, 180, { fill: WH, stroke: INK, lw: 5, r: 10 });
    for (var i = 0; i < 22; i++) { var a = Math.abs(Math.sin(i * 1.7 + u * 3) * Math.sin(i * 0.45 + u)) * 30 + 4; g.line([-112 + i * 10.6, -180 - a, -112 + i * 10.6, -180 + a], { stroke: i % 7 < 4 ? ORD : INK, lw: 5, wob: 0 }); }
    for (i = 0; i < 3; i++) { var w = [200, 150, 180][i] * clamp(u * 0.9 - i * 0.35, 0, 1); if (w > 4) g.line([-112, -128 + i * 22, -112 + w, -128 + i * 22], { stroke: INK, lw: 5 }); }
  }
  function rack(g) {
    g.rect(-55, -190, 110, 190, { fill: PALE, stroke: INK, lw: 4.5, r: 8 });
    for (var i = 0; i < 4; i++) { g.rect(-42, -176 + i * 44, 84, 32, { fill: WH, stroke: INK, lw: 3, r: 4 }); g.circle(-28, -160 + i * 44, 5, { fill: i % 2 ? OR : ORD }); g.line([-12, -160 + i * 44, 30, -160 + i * 44], { stroke: INK, lw: 3 }); }
  }
  function blueprint(g) {
    g.rect(-85, -170, 170, 150, { fill: BL, stroke: INK, lw: 4.5, r: 6 });
    g.rect(-62, -150, 50, 34, { stroke: INK, lw: 3 }); g.rect(14, -150, 50, 34, { stroke: INK, lw: 3 }); g.rect(-24, -78, 50, 34, { stroke: INK, lw: 3 });
    g.line([-37, -116, -37, -98, 39, -98, 39, -116], { stroke: INK, lw: 3 }); g.line([1, -98, 1, -78], { stroke: INK, lw: 3 });
  }
  function gantt(g) {
    g.rect(-85, -170, 170, 150, { fill: WH, stroke: INK, lw: 4.5, r: 6 });
    var b = [[-70, 60], [-40, 80], [0, 50], [20, 56]]; for (var i = 0; i < 4; i++) g.rect(b[i][0], -152 + i * 32, b[i][1], 18, { fill: i % 2 ? OR : INK, r: 4 });
  }
  function ship(g, u) {
    var r = Math.sin(u * 1.6) * 0.03; g.save(); g.translate(0, -34); g.rotate(r);
    g.poly([-95, -40, 95, -40, 70, 0, -78, 0], { fill: GREY, stroke: INK, lw: 4.5, convex: true });
    g.rect(-40, -78, 70, 38, { fill: PALE, stroke: INK, lw: 4 }); g.rect(-16, -104, 26, 26, { fill: PALE, stroke: INK, lw: 4 }); g.line([-3, -104, -3, -140], { stroke: INK, lw: 4 });
    g.restore();
    g.line([-110, -22, -80, -30, -50, -22, -20, -30, 10, -22, 40, -30, 70, -22, 100, -30], { stroke: '#2f338c', lw: 4 });
  }
  function truck(g) {
    g.rect(-95, -100, 130, 70, { fill: '#e5484d', stroke: INK, lw: 4.5, r: 6 }); g.poly([35, -80, 75, -80, 95, -52, 95, -30, 35, -30], { fill: '#e5484d', stroke: INK, lw: 4.5, convex: true });
    g.rect(45, -72, 26, 22, { fill: BL, stroke: INK, lw: 3 }); g.line([-85, -112, 20, -112], { stroke: INK, lw: 5 }); g.line([-70, -112, -70, -100, -40, -112, -40, -100, -10, -112, -10, -100], { stroke: INK, lw: 3 });
    g.circle(-55, -26, 22, { fill: WH, stroke: INK, lw: 5 }); g.circle(55, -26, 22, { fill: WH, stroke: INK, lw: 5 });
  }
  function booth(g) { // border post: deliberately plain and still
    g.rect(-90, -130, 80, 130, { fill: PALE, stroke: '#3b4252', lw: 4.5, r: 4 }); g.rect(-76, -112, 52, 46, { fill: WH, stroke: '#3b4252', lw: 3.5 });
    g.poly([-100, -130, 0, -130, -10, -150, -90, -150], { fill: GREY, stroke: '#3b4252', lw: 4, convex: true });
    g.rect(14, -70, 12, 70, { fill: GREY, stroke: '#3b4252', lw: 3.5 }); g.line([20, -64, 110, -64], { stroke: '#3b4252', lw: 9, wob: 0 });
  }
  function crate(g, w, h, title, sub, fill) {
    g.rect(-w / 2, -h, w, h, { fill: fill || WH, stroke: INK, lw: 4.5, r: 8 });
    g.text(title, 0, sub ? -h * 0.52 : -h * 0.5 + 12, { size: 34, w: 700, al: 'c' });
    if (sub) g.text(sub, 0, -h * 0.18, { size: 30, w: 500, al: 'c', c: MUTE });
  }
  function sheet(g, w, h, lines, scribble) {
    g.rect(-w / 2, -h, w, h, { fill: WH, stroke: INK, lw: 4, r: 4 });
    for (var i = 0; i < lines; i++) {
      var y = -h + 26 + i * 20;
      if (scribble) { var p = []; for (var j = 0; j <= 8; j++) p.push(-w / 2 + 16 + j * (w - 32) / 8, y + (j % 2 ? -6 : 6)); g.line(p, { stroke: i % 2 ? ORD : GREY, lw: 3 }); }
      else g.line([-w / 2 + 16, y, w / 2 - 16 - (i % 3) * 18, y], { stroke: GREY, lw: 3 });
    }
  }
  function scales(g) {
    g.line([0, -190, 0, -20], { stroke: INK, lw: 7 }); g.rect(-50, -20, 100, 16, { fill: GREY, stroke: INK, lw: 4, r: 4 }); g.line([-80, -170, 80, -170], { stroke: INK, lw: 6 });
    for (var s = -1; s <= 1; s += 2) { g.line([s * 80, -170, s * 108, -100], { stroke: INK, lw: 3 }); g.line([s * 80, -170, s * 52, -100], { stroke: INK, lw: 3 }); g.poly([s * 44, -100, s * 116, -100, s * 100, -82, s * 60, -82], { fill: OR, stroke: INK, lw: 4, convex: true }); }
    g.circle(0, -192, 10, { fill: OR, stroke: INK, lw: 3.5 });
  }
  var PLANE = [-90, 0, -70, -16, 40, -16, 78, -8, 92, 2, 78, 10, -70, 12];
  function plane(g, x, y, rot, s) {
    g.save(); g.translate(x, y); g.rotate(rot); g.scale(s);
    g.poly([-20, -4, -52, -52, -34, -52, 20, -6], { fill: BL, stroke: INK, lw: 4, convex: true });
    g.poly([-82, -8, -100, -44, -84, -44, -62, -12], { fill: OR, stroke: INK, lw: 4, convex: true });
    g.poly(PLANE, { fill: WH, stroke: INK, lw: 4.5, convex: true });
    g.poly([-16, 4, -50, 46, -30, 46, 26, 4], { fill: BL, stroke: INK, lw: 4, convex: true });
    for (var i = 0; i < 5; i++) g.circle(-30 + i * 18, -4, 4, { fill: INK });
    g.restore();
  }
  var LEAF = [0, -100, 14, -72, 34, -82, 28, -50, 62, -58, 50, -34, 72, -22, 44, -4, 50, 16, 10, 8, 6, 44, -6, 44, -10, 8, -50, 16, -44, -4, -72, -22, -50, -34, -62, -58, -28, -50, -34, -82, -14, -72];
  function leaf(g, x, y, s) { g.save(); g.translate(x, y); g.scale(s); g.poly(LEAF, { fill: '#e5484d', stroke: INK, lw: 4 }); g.restore(); }
  function tower(g) { g.poly([-34, 0, -10, -90, -6, -150, 0, -196, 6, -150, 10, -90, 34, 0, 16, 0, 0, -40, -16, 0], { fill: GREY, stroke: INK, lw: 4 }); g.line([-16, -70, 16, -70], { stroke: INK, lw: 4 }); }
  function puzzle(g, k) { // two pieces that join (k 0..1)
    var d = (1 - k) * 46;
    g.rect(-100 - d, -110, 96, 90, { fill: BL, stroke: INK, lw: 4.5, r: 8 }); g.circle(-4 - d, -65, 18, { fill: BL, stroke: INK, lw: 4.5 });
    g.rect(4 + d, -110, 96, 90, { fill: OR, stroke: INK, lw: 4.5, r: 8 });
  }
  function shingle(g, str) { // a hanging sign
    var w = g.measure(str, 40, 800) + 60;
    g.line([-w / 2 - 30, -200, -w / 2 - 30, 0], { stroke: INK, lw: 8 }); g.line([-w / 2 - 30, -190, w / 2, -190], { stroke: INK, lw: 6 });
    g.line([-w / 2 + 20, -190, -w / 2 + 20, -160], { stroke: INK, lw: 3 }); g.line([w / 2 - 20, -190, w / 2 - 20, -160], { stroke: INK, lw: 3 });
    g.rect(-w / 2, -160, w, 76, { fill: INK, r: 10 }); g.text(str, 0, -108, { size: 40, w: 800, al: 'c', c: WH });
  }
  function laptop(g, u) {
    g.poly([-110, 0, 110, 0, 96, -16, -96, -16], { fill: GREY, stroke: INK, lw: 4, convex: true });
    g.rect(-90, -140, 180, 124, { fill: INK, stroke: INK, lw: 4, r: 8 });
    for (var i = 0; i < 5; i++) { var w = (40 + ((i * 53) % 90)) * clamp(u * 2 - i * 0.3, 0, 1); if (w > 3) g.line([-74 + (i % 2) * 14, -122 + i * 20, -74 + (i % 2) * 14 + w, -122 + i * 20], { stroke: i % 3 ? WH : OR, lw: 5, wob: 0 }); }
  }
  // One unit box of the tower.
  function unit(g, x, y, w, h, fill, rot) { g.save(); g.translate(x + w / 2, y + h / 2); if (rot) g.rotate(rot); g.rect(-w / 2, -h / 2, w, h, { fill: fill, stroke: INK, lw: h < 20 ? 2 : 3, r: h < 20 ? 2 : 5, wob: h < 20 ? 0.4 : 1 }); g.restore(); }

  window.BioArt = { C: C, K: K, pop: pop, mix: mix, clamp: clamp, ease: ease, LOOKS: LOOKS, me: me, person: person, tag: tag, bubble: bubble, speech: speech, book: book, digit: digit, nn: nn, spark: spark,
    at: at, monitor: monitor, rack: rack, blueprint: blueprint, gantt: gantt, ship: ship, truck: truck, booth: booth, crate: crate, sheet: sheet, scales: scales, plane: plane, leaf: leaf, tower: tower, puzzle: puzzle, shingle: shingle, laptop: laptop, unit: unit };
})();
