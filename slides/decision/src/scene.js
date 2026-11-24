// The decision scene: every line drawing (part) and, for every view, where each part stands.
// One continuous world along x: the gag and the developer facing Claude (blind), the decision board,
// the spec and the plan, the production line with its conductor.
// Humans are not drawn here: they are flat drawn characters (people.js) that follow invisible anchor parts.
// Geometry of agents (arms), boxes and belts follows slides/usine/src/scene.js.
(function () {
  'use strict';
  var TAU = Math.PI * 2, PI = Math.PI;
  var NR = 12, NB = 6;
  var GX = -13;                       // the gag (anchor of its 2D drawing)
  var BD = [16, 0, -9];               // decision board
  var ST = [78, 85, 92, 99, 106, 117];   // stations along the belt (x); the gate stands at 111.5
  var BZ = -4, BX0 = 73, BX1 = 122, GATE = 111.5;
  var SC = { mode: 'blind', clip: false, sub: 0,
    // the diagram of the board, defined in the stage px of the exit frame and mapped onto the board:
    // K px per world unit around DG (board-local)
    K: 92.9, DG: [8.95, 14.3], optY: [10.1, 8.25, 6.4], optX: -1.5, split: -2.6, tick: 1, reduced: false,
    // the diagram of the question (Decide): three cards [cx, cy, w, h] in board-local units
    Q: { cards: [[0.9, 14.7, 5.6, 2.6], [8.15, 14.7, 5.6, 2.6], [15.4, 14.7, 5.6, 2.6]], loopY: 12.25 },
    // Exit frame towards slides/delegation, in stage px: cards [cx, cy, w, h], arrows as polylines.
    FRAME: {
      cards: [[330, 381, 440, 170], [330, 699, 440, 170], [960, 540, 591, 261], [1590, 381, 440, 170], [1590, 699, 440, 170]],
      arrows: [[[550, 381], [607, 381], [607, 483], [664, 483]], [[550, 699], [607, 699], [607, 597], [664, 597]], [[1256, 483], [1313, 483], [1313, 381], [1370, 381]], [[1256, 597], [1313, 597], [1313, 699], [1370, 699]]]
    } };
  // "My decisions in 2026" (view count): a flat chart in its own place above the board. Local units around CT,
  // 36 stage px per unit (camera span 30): x0..x1 the month bars, base their baseline, H the tallest bar.
  var CT = [16, 46, -9];
  function countLayout(D) {
    var m = (D && D.byMonth) || [], n = Math.max(1, m.length), x0 = -6.4, x1 = 23.4, base = -4.6, H = 9.6, slot = (x1 - x0) / n, w = Math.min(slot * 0.62, 1.9), max = 1, T = (D && D.totals) || {};
    m.forEach(function (q) { max = Math.max(max, (+q.simple || 0) + (+q.dossier || 0)); });
    var frac = function (a, b) { a = +a || 0; b = +b || 0; return a + b > 0 ? Math.min(0.97, Math.max(0.03, a / (a + b))) : 0.5; };
    return { x0: x0, x1: x1, base: base, H: H, max: max,
      bars: m.map(function (q, i) { var s = +q.simple || 0, d = +q.dossier || 0; return { x: x0 + slot * (i + 0.5), w: w, hs: s / max * H, hd: d / max * H, n: s + d, month: String(q.month || '') }; }),
      // two split strips under the chart: by form (simple questions | dossiers), by nature (design | operational)
      strips: [{ x0: -23.3, x1: -1.9, y: -9.9, h: 0.9, f: frac(T.simpleQuestions, T.dossiers), a: T.simpleQuestions, b: T.dossiers, ka: 'n.simple', kb: 'n.dossier', acc: true },
        { x0: 1.9, x1: 23.3, y: -9.9, h: 0.9, f: frac(T.design, T.operational), a: T.design, b: T.operational, ka: 'n.design', kb: 'n.oper', acc: false }] };
  }
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var ez = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };

  // ---------- the gag: timing of one cycle (drawn in people.js) ----------
  var GP = 5.4;
  function gcyc(t) { var c = Math.floor(t / GP); return { c: c, u: t - c * GP, k: ((c * 7 + 3) % 5) < 3 ? 0 : 1 }; }
  // what the bubble says at clock t: 'think' | 'A' | 'B' | 'next'
  function gagPhase(t) { var g = gcyc(t); if (g.u < 1.7) return 'think'; if (g.u < 3.6) return g.k ? 'B' : 'A'; return 'next'; }

  // ---------- blind: the developer points at one sheet, the result flies to the bin ----------
  var TP = 3.6;
  function toss(t) { var c = Math.floor(t / TP); return { k: c % 2, u: (t - c * TP) / TP }; }

  // ---------- build: one agent stalls, the conductor relaunches it ----------
  var SP = 6.5;
  function stall(t) { var c = Math.floor(t / SP), u = t - c * SP; return { k: 3 + (c * 5) % 7, u: u, down: u > 1.2 && u < 4.2 ? Math.min(1, (u - 1.2) / 0.5, (4.2 - u) / 0.4) : 0 }; }
  function slot(k) { var side = k % 2; return { x: ST[Math.floor(k / 2)], z: BZ + (side ? 5.4 : -5.4), r: side ? PI : 0 }; }

  function build(E) {
    var letter = function (p, ch, x, y, z, h) { // a capital drawn in the xy plane
      var w = h * 0.36;
      if (ch === 'A') { p.line([[x - w, y, z], [x, y + h, z], [x + w, y, z]]); p.seg([x - w * 0.55, y + h * 0.38, z], [x + w * 0.55, y + h * 0.38, z]); }
      else { p.line([[x - w * 0.8, y, z], [x - w * 0.8, y + h, z], [x + w * 0.35, y + h, z], [x + w * 0.8, y + h * 0.78, z], [x + w * 0.35, y + h * 0.54, z], [x - w * 0.8, y + h * 0.54, z]]); p.line([[x + w * 0.35, y + h * 0.54, z], [x + w, y + h * 0.28, z], [x + w * 0.4, y, z], [x - w * 0.8, y, z]]); }
    };
    var arrow = function (p, pts, hs) { // polyline with an arrow head at its end
      p.line(pts); var a = pts[pts.length - 2], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1; dx /= L; dy /= L; hs = hs || 0.55;
      p.line([[b[0] - dx * hs - dy * hs * 0.6, b[1] - dy * hs + dx * hs * 0.6, b[2]], b, [b[0] - dx * hs + dy * hs * 0.6, b[1] - dy * hs - dx * hs * 0.6, b[2]]]);
    };
    var rect = function (p, cx, cy, w, h, z, fill) { var q = [[cx - w / 2, cy - h / 2, z], [cx + w / 2, cy - h / 2, z], [cx + w / 2, cy + h / 2, z], [cx - w / 2, cy + h / 2, z]]; if (fill) p.fill(q); p.line(q, true); };
    var anchor = function (id) { E.part(id, function (p) { p.wob = 0; p.width(0.001); p.seg([0, 0, 0], [0, 0.01, 0]); }); };

    // ---------- grounds ----------
    E.part('pad', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -0.8, 0, 58, 0.8, 13); }, { w: 1.2 });
    E.part('floor', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -0.8, 0, 80, 0.8, 21); }, { w: 1.2 });

    // ---------- anchors of the drawn characters (people.js) ----------
    ['ganchor', 'dev', 'hg'].forEach(anchor);

    // ---------- the neutral agent figure (used for "Claude" and for the conductor): no logo ----------
    function agent(p) {
      p.cyl(0, 0, 0, 1.45, 0.5, 10, { bottom: true }); p.cyl(0, 0.5, 0, 0.5, 0.9, 6);
      p.prism(p.ring(0, 0, 1.25, 1.0, 8), 1.4, 3.0, { every: 4, bottom: true });
      p.cyl(0, 4.4, 0, 0.35, 0.5, 6);
      p.box(0, 4.9, 0, 2.5, 1.75, 1.5, { bottom: true });
      p.width(0.55); p.line([[-0.95, 5.3, 0.77], [0.95, 5.3, 0.77], [0.95, 6.25, 0.77], [-0.95, 6.25, 0.77]], true); // visor
      p.width(1.2); p.seg([-0.55, 5.62, 0.79], [0.15, 5.62, 0.79]);                                                    // a cursor
      p.width(0.7); p.seg([0, 6.65, 0], [0, 7.3, 0]); p.circle([0, 7.55, 0], 0.26, 'xy', 8, true);
      p.width(1); p.strut([-1.3, 3.9, 0.1], [-1.2, 3.0, 1.7], 0.42); p.strut([1.3, 3.9, 0.1], [1.2, 3.0, 1.7], 0.42);
    }
    E.part('claude', agent, { w: 0.9, anim: function (o, t, p) { o.position.y += Math.sin(t * 1.6 + p.i) * 0.1; } });
    E.part('cond', agent, { w: 0.95, anim: function (o, t) { o.rotation.y += Math.sin(t * 0.8) * 0.3; } });
    E.part('podium', function (p) { // the conductor's desk: a round base and a slanted console
      p.cyl(0, 0, 0, 3.2, 1.0, 12, { bottom: true });
      p.box(0, 1.0, 3.1, 4.6, 2.6, 0.8); p.poly([[-2.3, 3.6, 3.5], [2.3, 3.6, 3.5], [2.3, 4.5, 2.7], [-2.3, 4.5, 2.7]]);
      p.width(0.5); [-1.4, -0.5, 0.4, 1.3].forEach(function (x) { p.seg([x, 3.82, 3.32], [x + 0.5, 3.82, 3.32]); });
    }, { w: 0.9 });

    // ---------- blind: the two unread options on their stands, the result, the bin ----------
    function sheet(ch) { return function (p) {
      p.width(0.7); p.seg([-0.9, -1.95, -0.1], [-1.5, -5.2, 0.5]); p.seg([0.9, -1.95, -0.1], [1.5, -5.2, 0.5]); p.seg([0, -1.95, -0.2], [0, -5.2, -1.2]);
      p.width(1); rect(p, 0, 0, 3.1, 3.9, 0, true); p.width(0.45); p.seg([-1, -1.45, 0.1], [1, -1.45, 0.1]); p.width(1.7); letter(p, ch, 0, -0.85, 0.1, 2.3);
    }; }
    var pick = function (i) { return function (o, t) { var q = toss(t), on = q.k === i ? Math.sin(clamp(q.u * 3, 0, 1) * PI) : 0; o.scale.multiplyScalar(1 + on * 0.1); o.rotation.z = on * (i ? -0.06 : 0.06); }; };
    E.part('sha', sheet('A'), { w: 0.9, anim: pick(0) });
    E.part('shb', sheet('B'), { w: 0.9, anim: pick(1) });
    E.part('dres', function (p) { p.box(0, -0.9, 0, 1.8, 1.8, 1.8, { bottom: true }); p.width(0.5); p.seg([-0.9, 0.92, 0], [0.9, 0.92, 0]); }, { w: 0.8, anim: function (o, t) { var u = toss(t).u; o.rotation.z = -u * 5; o.scale.multiplyScalar(u < 0.3 ? 0.001 : Math.min(1, (u - 0.3) * 8)); } });
    E.part('dbin', function (p) { p.prism(p.ring(0, 0, 1.9, 1.9, 10), 0, 3, { every: 5 }); p.width(0.7); p.box(-2.9, 0, 1.2, 1.5, 1.5, 1.5, { bottom: true }); p.box(2.7, 0, 1.6, 1.3, 1.3, 1.3, { bottom: true }); }, { w: 0.85 });

    // ---------- the decision board ----------
    // Local frame: x -19..19, y 1.2..21.7. Left third: the question as the AI asks it (dense text).
    // Right: the same question presented: plain words, one diagram, three options. Bottom band:
    // what the human brings (time, focus, posture).
    var K = SC.K, DG = SC.DG, fx = function (px) { return (px - 960) / K + DG[0]; }, fy = function (py) { return DG[1] - (py - 540) / K; };
    E.part('board', function (p) {
      p.poly([[-19, 1.2, 0], [19, 1.2, 0], [19, 21.7, 0], [-19, 21.7, 0]]);
      p.seg([-15, 0, 0], [-15, 1.2, 0]); p.seg([15, 0, 0], [15, 1.2, 0]); p.seg([-16.5, 0, 0], [-13.5, 0, 0]); p.seg([13.5, 0, 0], [16.5, 0, 0]);
    }, { w: 1.25 });
    E.part('bba', function (p) { // layout strokes: divider, bottom band with three cells, option squares
      var z = 0.15; p.width(0.6); p.seg([SC.split, 5.2, z], [SC.split, 21, z]); p.seg([-18.2, 4.6, z], [18.2, 4.6, z]);
      p.seg([-7.2, 1.8, z], [-7.2, 4, z]); p.seg([4.2, 1.8, z], [4.2, 4, z]);
      p.width(0.7); SC.optY.forEach(function (y) { rect(p, SC.optX, y, 1.05, 1.05, z); });
    }, { w: 1 });
    E.part('barch', function (p) { // the diagram (r7 style: cards with a thick left edge, elbow arrows)
      var z = 0.15;
      SC.FRAME.cards.forEach(function (c, i) { var x = fx(c[0]), y = fy(c[1]), w = c[2] / K, h = c[3] / K; p.width(i === 2 ? 0.95 : 0.8); rect(p, x, y, w, h, z); p.width(1.5); p.seg([x - w / 2 + 0.06, y - h / 2, z], [x - w / 2 + 0.06, y + h / 2, z]); });
      p.width(0.75); SC.FRAME.arrows.forEach(function (a) { arrow(p, a.map(function (q) { return [fx(q[0]), fy(q[1]), z]; }), 0.3); });
    }, { w: 1 });
    E.part('bq', function (p) { // the diagram of the question, same conventions: cards with a thick left edge, straight and elbow arrows
      var z = 0.15, c = SC.Q.cards, ly = SC.Q.loopY;
      c.forEach(function (q) { p.width(0.85); rect(p, q[0], q[1], q[2], q[3], z); p.width(1.5); p.seg([q[0] - q[2] / 2 + 0.06, q[1] - q[3] / 2, z], [q[0] - q[2] / 2 + 0.06, q[1] + q[3] / 2, z]); });
      p.width(0.8);
      arrow(p, [[c[0][0] + c[0][2] / 2, c[0][1], z], [c[1][0] - c[1][2] / 2, c[1][1], z]], 0.36);
      arrow(p, [[c[1][0] + c[1][2] / 2, c[1][1], z], [c[2][0] - c[2][2] / 2, c[2][1], z]], 0.36);
      arrow(p, [[c[1][0], c[1][1] - c[1][3] / 2, z], [c[1][0], ly, z], [c[0][0], ly, z], [c[0][0], c[0][1] - c[0][3] / 2, z]], 0.36);   // back to the phone: enrol again
    }, { w: 1 });
    E.part('btick', function (p) { var y = SC.optY[SC.tick], x = SC.optX; p.width(1.6); p.line([[x - 0.45, y, 0.2], [x - 0.05, y - 0.48, 0.2], [x + 0.85, y + 0.78, 0.2]]); }, { w: 1 }); // the human's tick (accent)
    E.part('blines', function (p) { // stand-in strokes for the texts, when the board is seen from far
      var z = 0.15, i; p.width(0.4);
      for (i = 0; i < 18; i++) p.seg([-17.8, 19.9 - i * 0.8, z], [SC.split - 1 - ((i * 7) % 5) * 0.6, 19.9 - i * 0.8, z]);   // the dense question
      p.width(0.9); p.seg([SC.split + 1, 20.2, z], [14, 20.2, z]); p.seg([SC.split + 1, 18.9, z], [10, 18.9, z]);                                                              // the plain question
      p.width(0.5); SC.optY.forEach(function (y, i) { p.seg([SC.optX + 1.3, y, z], [12 - i * 1.4, y, z]); });
      [-14.5, -3.4, 8.2].forEach(function (x, i) { p.seg([x, 2.9, z], [x + 5 + i, 2.9, z]); });
      SC.FRAME.cards.forEach(function (c) { p.seg([fx(c[0]) - 1.6, fy(c[1]), z], [fx(c[0]) + 1.4, fy(c[1]), z]); });
    }, { w: 1 });

    // ---------- spec and plan ----------
    E.part('spec', function (p) {
      p.poly([[-4.6, 1.2, 0], [4.6, 1.2, 0], [4.6, 13.6, 0], [-4.6, 13.6, 0]]);
      p.seg([-3, 0, 0], [-3, 1.2, 0]); p.seg([3, 0, 0], [3, 1.2, 0]);
      p.width(1.2); p.seg([-3.4, 12, 0.15], [1.4, 12, 0.15]);
      p.width(0.5); for (var i = 0; i < 6; i++) { var y = 10.3 - i * 1.25; p.seg([-3.4, y, 0.15], [3.4 - (i % 3) * 1.1, y, 0.15]); }
    });
    E.part('plan', function (p) { // the plan: numbered lots with check boxes
      p.poly([[-4.6, 1.2, 0], [4.6, 1.2, 0], [4.6, 13.6, 0], [-4.6, 13.6, 0]]);
      p.seg([-3, 0, 0], [-3, 1.2, 0]); p.seg([3, 0, 0], [3, 1.2, 0]);
      p.width(1.2); p.seg([-3.4, 12, 0.15], [0.4, 12, 0.15]);
      p.width(0.5);
      for (var i = 0; i < 5; i++) { var y = 10 - i * 1.7; p.line([[-3.4, y - 0.45, 0.15], [-2.5, y - 0.45, 0.15], [-2.5, y + 0.45, 0.15], [-3.4, y + 0.45, 0.15]], true); p.seg([-1.8, y, 0.15], [3.4 - (i % 2) * 1.3, y, 0.15]); if (i < 2) { p.width(1); p.line([[-3.25, y, 0.2], [-3, y - 0.3, 0.2], [-2.6, y + 0.35, 0.2]]); p.width(0.5); } }
    });
    // ---------- count: my decisions in 2026 (data/decisions-2026.json, inlined at build time) ----------
    var CL = countLayout((window.DECISION_DATA || {}).decisions), SOFT = [0.9, 0.91, 0.97], WARM = [1, 0.88, 0.78];
    E.part('cbar', function (p) { // ink: baseline, the simple questions of each month, the two strips
      var z = 0; p.width(0.9); p.seg([CL.x0 - 0.5, CL.base, z], [CL.x1 + 0.3, CL.base, z]);
      p.width(0.85); p.fc = SOFT; CL.bars.forEach(function (b) { if (b.hs > 0.03) rect(p, b.x, CL.base + b.hs / 2, b.w, b.hs, z, true); });
      CL.strips.forEach(function (s) { var xm = s.x0 + (s.x1 - s.x0) * s.f; p.fc = SOFT; rect(p, (s.x0 + xm) / 2, s.y, xm - s.x0, s.h, z, true); if (!s.acc) { p.fc = [1, 1, 1]; rect(p, (xm + s.x1) / 2, s.y, s.x1 - xm, s.h, z, true); } });
    }, { w: 1 });
    E.part('cacc', function (p) { // accent: the decision dossiers, on top of each month and in the first strip
      var z = 0.05; p.width(0.95); p.fc = WARM;
      CL.bars.forEach(function (b) { if (b.hd > 0) { var h = Math.max(b.hd, 0.16); rect(p, b.x, CL.base + b.hs + h / 2, b.w, h, z, true); } });
      CL.strips.forEach(function (s) { if (!s.acc) return; var xm = s.x0 + (s.x1 - s.x0) * s.f; rect(p, (xm + s.x1) / 2, s.y, s.x1 - xm, s.h, z, true); });
    }, { w: 1 });
    E.pool('arr', 2, function (p) { p.width(1.3); arrow(p, [[-2.4, 0, 0], [2.4, 0, 0]], 1); }, { w: 1 });
    E.pool('stamp', 2, function (p) { var pts = []; for (var i = 0; i < 12; i++) { var a = i / 12 * TAU; pts.push([Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0.2]); } p.width(1.2); p.line(pts, true); p.line([[-0.6, 0, 0.2], [-0.15, -0.5, 0.2], [0.65, 0.6, 0.2]]); }, { w: 1 });

    // ---------- the production line ----------
    E.part('belt0', function (p) {
      var L = BX1 - BX0, n = 16, i; p.box(0, 2.9, 0, L, 1.1, 5);
      p.width(0.8); for (i = 0; i <= 5; i++) { var x = -L / 2 + 1 + i * (L - 2) / 5; p.seg([x, 0, 2.4], [x, 2.9, 2.4]); p.seg([x, 0, -2.4], [x, 2.9, -2.4]); }
      p.width(0.35); for (i = 1; i < n; i++) p.seg([-L / 2 + i * L / n, 4.02, -2.5], [-L / 2 + i * L / n, 4.02, 2.5]);
    }, { w: 1 });
    E.pool('r', NR, function (p) { // an agent of the line: a small articulated arm, facing +z (as in the factory slide)
      p.cyl(0, 0, 0, 1.6, 0.8, 10, { every: 5 }); p.cyl(0, 0.8, 0, 1, 1.3, 8, { every: 4 });
      p.strut([0, 2.1, 0], [0, 6.2, -1.3], 0.85); p.strut([0, 6.2, -1.3], [0, 5.1, 3.1], 0.65);
      p.width(0.6); p.circle([0.46, 2.3, 0], 0.7, 'yz', 8, true); p.circle([0.36, 6.2, -1.3], 0.6, 'yz', 8, true);
      p.strut([-0.45, 5.1, 3.1], [-0.6, 4.2, 3.9], 0.28); p.strut([0.45, 5.1, 3.1], [0.6, 4.2, 3.9], 0.28);
    }, { w: 0.78, anim: function (o, t, p) {
      var k = p.k, d = 0, s = stall(t); if (SC.mode === 'build' && s.k === k) d = s.down;
      if (d > 0) { o.scale.y *= 1 - 0.42 * d; o.rotation.x = 0.5 * d * (o.rotation.y ? -1 : 1); }
      o.rotation.y += Math.sin(t * (0.9 + (k % 5) * 0.13) + k * 1.7) * 0.3 * (1 - d);
    } });
    E.parts.forEach(function (q) { var m = /^r(\d+)$/.exec(q.id); if (m) q.k = +m[1]; });
    E.pool('b', NB, function (p) { p.box(0, 0, 0, 2.5, 2.5, 2.5, { bottom: true }); p.width(0.5); p.seg([0, 2.52, -1.25], [0, 2.52, 1.25]); }, { w: 0.8 });
    E.part('flag', function (p) { // "stalled": an exclamation mark above the agent (accent)
      p.width(1.6); p.seg([0, 1.3, 0], [0, 3.1, 0]); p.circle([0, 0.5, 0], 0.22, 'xy', 6); p.width(0.9); p.circle([0, 1.75, 0], 2.1, 'xy', 14);
    }, { w: 1, anim: function (o, t) { o.scale.multiplyScalar(stall(t).down > 0.2 ? 1 : 0.001); } });
    E.part('gate', function (p) { // the human decision gate across the belt
      p.box(0, 0, -3.6, 0.9, 9.6, 0.9); p.box(0, 0, 3.6, 0.9, 9.6, 0.9); p.box(0, 9.6, 0, 1.4, 1.4, 8.6);
      p.width(0.9); p.seg([0.5, 6.2, -3.1], [0.5, 6.2, 3.1]);
    }, { w: 0.9 });
    E.part('ship', function (p) { p.box(0, 0, 0, 5, 4, 5, { bottom: true }); p.box(4.6, 0, 1.5, 3.4, 3, 3.4, { bottom: true }); p.box(0.8, 4, 0, 3, 2.6, 3, { bottom: true }); p.width(0.5); p.seg([-2.5, 2, 2.52], [2.5, 2, 2.52]); }, { w: 0.9 });
  }

  // ---------- views ----------
  var CAMS = {
    blind: { t: [2.2, 6.6, 0], az: 3, el: 7, span: 31.5, fov: 14 },
    decide: { t: [16, 13.6, -9], az: 0, el: 4, span: 30, fov: 12 },
    arch: { t: [BD[0] + SC.DG[0], SC.DG[1], BD[2]], az: 0, el: 0, span: 1080 / SC.K, fov: 8 },
    count: { t: CT, az: 0, el: 0, span: 30, fov: 12 },
    spec: { t: [34.6, 11.2, -8], az: 4, el: 7, span: 49, fov: 13 },
    build: { t: [95.2, 6.4, -2], az: 11, el: 17, span: 48.5, fov: 14 }
  };
  // phases: how many agents are on the floor at each tick of the view's own timeline
  var PHASES = { build: [2, 4, 6, 8, 10, 12] };

  function states(id, phase) {
    var st = {}, k;
    function put(key, x, y, z, e) { var s = { p: [x, y, z] }; if (e) for (var q in e) s[q] = e[q]; st[key] = s; return s; }
    var ph = PHASES[id], n = ph ? ph[Math.min(ph.length - 1, phase == null ? ph.length - 1 : phase)] : 0;

    if (id === 'blind') {
      put('pad', 1.5, 0, 1.5);
      if (!SC.clip) put('ganchor', GX, 0, 2);
      put('claude', 4.6, 0, 2, { r: 0.75, s: 1.22 });
      put('sha', 9.6, 6.0, 2, { s: 1.15 }); put('shb', 13.6, 6.0, 2, { s: 1.15 });
      put('dev', 19, 0, 2.2, { s: 1.22 });
      if (!SC.reduced) st.dres = { pf: function (t) { var u = toss(t).u, e = ez((u - 0.3) / 0.65); return [lerp(20.2, 25.2, e), lerp(7, 2.6, e) + Math.sin(e * PI) * 4.5, 2]; } };
      put('dbin', 25.2, 0, 2);
    } else if (id === 'count') {
      put('cbar', CT[0], CT[1], CT[2]); put('cacc', CT[0], CT[1], CT[2], { a: 1 });
    } else if (id === 'arch') {
      put('barch', BD[0], BD[1], BD[2]);
    } else {
      put('board', BD[0], BD[1], BD[2]); put('bba', BD[0], BD[1], BD[2]); put(id === 'decide' ? 'bq' : 'barch', BD[0], BD[1], BD[2]);
      if (id !== 'decide' || SC.sub > 0) put('btick', BD[0], BD[1], BD[2], { a: 1 });
      if (id === 'spec' || id === 'build') put('blines', BD[0], BD[1], BD[2]);
    }
    if (id === 'decide') {
      put('dev', -6.4, 0, -8.6, { s: 1.12 });
      put('claude', 38.4, 0, -8.6, { r: -0.5, s: 1.1 });
    }
    if (id === 'spec' || id === 'build') { put('plan', 60, 0, -9, { s: 1.12 }); put('stamp1', 63.1, 4.6, -8.8, { a: 1 }); }
    if (id === 'spec') {
      put('spec', 46.5, 0, -9, { s: 1.12 });
      put('arr0', 38.4, 14.4, -9, { s: 1.1 }); put('arr1', 53.2, 9, -9, { s: 0.72 });
      put('stamp0', 49.6, 4.6, -8.8, { a: 1 });
    }
    if (id === 'spec') {
      put('dev', 36.6, 0, -3.4, { s: 1.2 });
      put('claude', 42.1, 0, -2.6, { r: -0.2, s: 1.08 });
      put('cond', 70.5, 1.0, 0, { r: -0.5, s: 1.3 }); put('podium', 70.5, 0, 0, { r: -0.5, s: 1.1 });
    }
    if (id === 'build') {
      put('floor', 102, 0, -1.5);
      put('cond', 69.8, 1.25, 8, { r: 0.45, s: 1.6 }); put('podium', 69.8, 0, 8, { r: 0.45, s: 1.25 });
      put('ship', 128.5, 0, -3);
      put('belt0', (BX0 + BX1) / 2, 0, BZ);
      put('gate', GATE, 0, BZ);
      for (k = 0; k < n; k++) { var s = slot(k); put('r' + k, s.x, 0, s.z, { r: s.r }); }
      for (k = 0; k < NB; k++) (function (k) { st['b' + k] = { pf: function (t) { var u = (k / NB + t * 2.2 / 49) % 1; return [BX0 + 1.5 + u * (BX1 - BX0 - 3), 4.05, BZ]; } }; })(k);
      st.flag = { pf: function (t) { var q = slot(stall(t).k); return [q.x, 8.4, q.z]; }, a: 1, s: 1.05 };
      put('hg', GATE, 0, BZ + 6.6, { s: 1.4 });
    }
    return { parts: st, cam: CAMS[id] };
  }

  window.DecisionScene = { build: build, states: states, PHASES: PHASES, SC: SC, gcyc: gcyc, gagPhase: gagPhase, toss: toss, countLayout: countLayout, CT: CT, stall: stall, GX: GX, BD: BD, CAMS: CAMS };
})();
