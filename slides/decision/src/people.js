// Drawn characters, as a flat layer over the line scene: the developer (the character of slides/bio,
// drawn by a copy of its code, src/art.js + src/gfx.js) and the gag of the first chapter (an anonymous
// leader in a suit who picks folder A or B without opening either: original drawing, same family).
// Each character follows an invisible anchor part of the scene, so it moves, scales and fades with it.
(function () {
  'use strict';
  var A = window.BioArt, C = A.C, INK = C.INK, SCN = window.DecisionScene, SC = SCN.SC;
  var SUIT = '#5b6478', SUITD = '#454d5e', SKIN = '#ecd3bd', FOLDER = '#cfe0ff', DESK = '#ffffff';
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var ez = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  function limb(g, pts, lw, col) { g.line(pts, { stroke: INK, lw: lw + 8, wob: 0 }); g.line(pts, { stroke: col, lw: lw, wob: 0 }); }

  function create(canvas) {
    var g = new window.BioGfx(canvas, { force2d: true }), ctx = g.B.ctx;
    g.B.begin = function () { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, 1920, 1080); this.n = 0; };
    return g;
  }

  // ---------- the gag ----------
  // Local px (40 px = 1 world unit), origin at the floor under the middle of the desk, y up = negative.
  var FA = -200, FB = 200, FY = -182;                  // where folders A and B stand on the desk
  function folderPos(i, u, k) { // [x, y, rot, scale] of folder i at time u of the cycle (k: the chosen one)
    var x0 = i ? FB : FA, e;
    if (u < 2.7) return [x0, FY, 0, 1];
    if (u < 3.6) {
      e = ez((u - 2.7) / 0.9);
      if (k === i) return [lerp(x0, 395, e), FY - Math.sin(e * Math.PI) * 60 - e * 26, 0, 1 - e * 0.45];
      return [lerp(x0, 590, e), lerp(FY, -70, e) - Math.sin(e * Math.PI) * 230, e * (i ? 2.6 : 4.2), 1 - e * 0.35];
    }
    if (u < 3.9) return null;
    e = ez((u - 3.9) / 0.9);
    return [lerp(-395, x0, e), FY - 26 * (1 - e) - Math.sin(e * Math.PI) * 50, 0, 0.55 + e * 0.45];
  }
  function folder(g, ch, mark) { // a closed folder standing on its edge, origin at the middle of its base
    g.poly([-84, 0, 84, 0, 84, -186, 26, -186, 12, -208, -66, -208, -84, -186], { fill: FOLDER, stroke: INK, lw: 4.5 });
    g.line([-84, -64, 84, -64], { stroke: INK, lw: 3 });                                  // the strap: it stays closed
    g.rect(-13, -76, 26, 24, { fill: C.WH, stroke: INK, lw: 3, r: 4 });
    if (ch === 'A') { g.line([-34, -84, 0, -172, 34, -84], { stroke: INK, lw: 11, wob: 0 }); g.line([-21, -116, 21, -116], { stroke: INK, lw: 11, wob: 0 }); }
    else { g.line([-26, -84, -26, -172, 10, -172, 28, -152, 10, -130, -26, -130], { stroke: INK, lw: 11, wob: 0 }); g.line([10, -130, 32, -108, 12, -84, -26, -84], { stroke: INK, lw: 11, wob: 0 }); }
    if (mark > 0) { g.save(); g.translate(46, -40); g.rotate(-0.25); g.scale(0.6 + 0.4 * mark); g.circle(0, 0, 30, { fill: C.WH, stroke: C.ORD, lw: 6 }); g.line([-14, 0, -4, 12, 16, -12], { stroke: C.ORD, lw: 7, wob: 0 }); g.restore(); }
  }
  function leaderBody(g) { // anonymous on purpose: plain head, closed eyes (he does not read), suit and tie
    g.poly([-64, -262, 64, -262, 70, -236, 62, -100, -62, -100, -70, -236], { fill: SUIT, stroke: INK, lw: 4.5, convex: true });
    g.poly([-22, -262, 22, -262, 0, -186], { fill: C.WH, stroke: INK, lw: 3, convex: true });
    g.line([-22, -262, -34, -224, 0, -186, 34, -224, 22, -262], { stroke: INK, lw: 3 });
    g.poly([-8, -260, 8, -260, 12, -204, 0, -188, -12, -204], { fill: C.INK, stroke: INK, lw: 2.5, convex: true });
    g.rect(-14, -284, 28, 28, { fill: SKIN, stroke: INK, lw: 3 });
    g.circle(-53, -326, 9, { fill: SKIN, stroke: INK, lw: 3 }); g.circle(53, -326, 9, { fill: SKIN, stroke: INK, lw: 3 });
    g.save(); g.translate(-52, -382); g.poly(g.rr(104, 112, 44), { fill: SKIN, stroke: INK, lw: 4.5, convex: true }); g.restore();
    g.line([-30, -334, -12, -334], { stroke: INK, lw: 4, wob: 0 }); g.line([12, -334, 30, -334], { stroke: INK, lw: 4, wob: 0 });   // eyes shut
    g.line([-32, -350, -12, -346], { stroke: INK, lw: 4, wob: 0 }); g.line([12, -346, 32, -350], { stroke: INK, lw: 4, wob: 0 });
    g.line([-12, -296, 12, -296], { stroke: INK, lw: 4, wob: 0 });
  }
  function arm(g, side, hx, hy, stamp) { // sleeve from the shoulder to the hand; the hand holds the stamp
    var sx = side * 62, sy = -288, mx = (sx + hx) / 2 + side * 34, my = (sy + hy) / 2 + 26;
    limb(g, [sx, sy, mx, my, hx, hy], 28, SUIT);
    if (stamp) { g.save(); g.translate(hx, hy); g.rect(-9, -4, 18, 34, { fill: SUITD, stroke: INK, lw: 3, r: 4 }); g.rect(-22, 28, 44, 16, { fill: C.ORD, stroke: INK, lw: 3, r: 3 }); g.restore(); }
    g.circle(hx, hy, 16, { fill: SKIN, stroke: INK, lw: 3 });
  }
  function gag(g, x, y, k, al, t, still) {
    var q = SCN.gcyc(t), u = still ? 2.5 : q.u, ch = q.k, i;
    g.save(); g.translate(x, y); g.scale(k); g.alpha(al);
    // bin on the floor, right of the desk, with what was not chosen
    g.poly([540, -6, 640, -6, 656, -116, 524, -116], { fill: C.PALE, stroke: INK, lw: 4.5, convex: true });
    g.line([532, -84, 648, -84], { stroke: INK, lw: 3 });
    // the leader, seated behind the desk
    g.save(); g.translate(0, -44); leaderBody(g); g.restore();
    // desk
    g.poly([-470, -150, 470, -150, 492, -122, -492, -122], { fill: C.PALE, stroke: INK, lw: 4.5, convex: true });
    g.rect(-492, -122, 984, 122, { fill: DESK, stroke: INK, lw: 4.5, r: 4 });
    g.rect(-452, -98, 904, 74, { stroke: INK, lw: 3, r: 4 });
    // in tray (left): the pile still to decide; out tray (right): decided
    for (i = 0; i < 5; i++) g.rect(-455 + (i % 2) * 6, -170 - i * 15, 120, 15, { fill: FOLDER, stroke: INK, lw: 3, r: 3 });
    for (i = 0; i < 2; i++) g.rect(335 + (i % 2) * 6, -170 - i * 15, 120, 15, { fill: FOLDER, stroke: INK, lw: 3, r: 3 });
    // hands: hesitating over A and B, then the stamp falls on one, unopened
    var rest = [[-92, -168], [92, -168]], hover = [[FA + 30, -450], [FB - 30, -450]], hit = [[FA + 6, -336], [FB - 6, -336]], h = [rest[0].slice(), rest[1].slice()], w, e;
    if (u < 1.7) { w = Math.sin(u * 4.2); for (i = 0; i < 2; i++) { e = ez(Math.max(0, i ? -w : w)); h[i] = [lerp(rest[i][0], hover[i][0], e), lerp(rest[i][1], hover[i][1], e)]; } }
    else if (u < 2.0) { e = ez((u - 1.7) / 0.3); h[ch] = [lerp(rest[ch][0], hover[ch][0], e), lerp(rest[ch][1], hover[ch][1], e)]; }
    else if (u < 2.2) { e = ez((u - 2.0) / 0.2); h[ch] = [lerp(hover[ch][0], hit[ch][0], e), lerp(hover[ch][1], hit[ch][1], e)]; }
    else if (u < 2.9) { e = ez((u - 2.25) / 0.65); h[ch] = [lerp(hit[ch][0], rest[ch][0], e), lerp(hit[ch][1], rest[ch][1], e)]; }
    // folders (behind the hands)
    for (i = 0; i < 2; i++) { var f = folderPos(i, u, ch); if (!f) continue; g.save(); g.translate(f[0], f[1]); g.rotate(f[2]); g.scale(f[3]); folder(g, i ? 'B' : 'A', i === ch && u > 2.15 ? ez((u - 2.15) / 0.12) : 0); g.restore(); }
    arm(g, -1, h[0][0], h[0][1], ch === 0); arm(g, 1, h[1][0], h[1][1], ch === 1);
    var head = g.tp(0, -44 - 392);
    g.restore();
    return head;
  }

  // ---------- frame ----------
  // E: engine; t: clock; o: { reduced, sub }. Returns the screen point above the leader's head (for the bubble).
  function draw(g, E, t, o) {
    var out = { boss: null }, boil = o.reduced ? 0 : Math.floor(t * 4);
    g.begin(boil);
    function at(id) { var p = E.byId[id]; if (!p || !p.obj.visible) return null; var a = E.projectLocal(id, [0, 0, 0]), b = E.projectLocal(id, [0, 1, 0]), c = E.projectLocal(id, [1, 0, 0]); if (!a || !b || !c) return null; return { x: a[0], y: a[1], up: a[1] - b[1], right: c[0] - a[0], o: p.cur.o }; }
    var q = at('ganchor');
    if (q) out.boss = gag(g, q.x, q.y, q.right / 40, clamp(q.o, 0, 1), t, o.reduced);
    var m = SC.mode, pose, tk;
    q = at('dev');
    if (q) {
      pose = { x: q.x, y: q.y, s: q.up * 7.4 / 400, look: 5, mood: 0, face: 0 };
      if (m === 'blind') { tk = SCN.blind(t); pose.face = 1; pose.blink = tk.blindPick ? 1 : 0; pose.aL = 0.18; pose.aR = 0.25 + Math.max(1.88 * tk.point, 1.25 * tk.wave); pose.eR = 0.22 * tk.point - 0.55 * tk.wave; pose.mood = 0.25 - 1.1 * tk.sad; pose.tilt = -0.08 * tk.point + 0.06 * tk.sad; }   // shuts eyes and points at A, then grimaces as the result goes to the bin
      else if (m === 'decide') { var ans = SC.sub >= 3; pose.face = 1; pose.aR = ans ? 1.75 : 0.5; pose.eR = ans ? 0.15 : -1.9; pose.aL = 0.15; pose.mood = ans ? 1 : 0; pose.tilt = ans ? 0 : 0.06; }
      else if (m === 'spec') { pose.face = 1; pose.aR = 1.5; pose.eR = 0.1; pose.aL = 0.15; pose.mood = 0.6; }
      else { pose.aL = 0.2; pose.aR = 0.2; }
      g.save(); g.alpha(clamp(q.o, 0, 1)); A.me(g, pose); g.restore();
    }
    q = at('hg');
    if (q) { var gl = !o.reduced && m === 'build' && SCN.gateAt ? SCN.gateAt(t).lit : 0; g.save(); g.alpha(clamp(q.o, 0, 1)); A.me(g, { x: q.x, y: q.y, s: q.up * 7.4 / 400, look: 5, face: -1, aL: lerp(0.18, 1.35, gl), eL: lerp(0, -0.35, gl), aR: lerp(0.18, 0.7, gl), eR: lerp(0, -2.1, gl), mood: lerp(0.25, 0.85, gl) }); g.restore(); }
    g.end();
    return out;
  }
  window.DecisionPeople = { create: create, draw: draw };
})();
