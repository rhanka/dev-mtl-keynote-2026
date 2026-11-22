// The decision scene: every drawing (part) and, for every view, where each part stands.
// One continuous world along x: the gag desk and the developer's desk (blind), the decision board,
// the spec and the plan, the production line with its conductor, then the whole factory seen from above.
// Geometry of people, agents (arms), boxes and desks follows slides/usine/src/scene.js.
(function () {
  'use strict';
  var TAU = Math.PI * 2, PI = Math.PI;
  var NR = 40, NB = 12;
  var GX = -17;                       // gag desk
  var DX = 12.5;                        // developer's desk (blind)
  var BD = [16, 0, -9];               // decision board
  var ST = [76, 83, 90, 97, 104, 111, 128];   // stations along a belt (x)
  var BZ = [-4, -21, -38];            // belts (z)
  var BX0 = 72, BX1 = 132;
  var SC = { mode: 'blind', count: 0, clip: false,
    K: 96.9, DG: [9.2, 13.75], optY: [8.9, 7.3, 5.7],
    // Exit frame towards slides/delegation, in stage px: cards [cx, cy, w, h], arrows as polylines.
    FRAME: {
      cards: [[330, 381, 440, 170], [330, 699, 440, 170], [960, 540, 591, 261], [1590, 381, 440, 170], [1590, 699, 440, 170]],
      arrows: [[[550, 381], [607, 381], [607, 483], [664, 483]], [[550, 699], [607, 699], [607, 597], [664, 597]], [[1256, 483], [1313, 483], [1313, 381], [1370, 381]], [[1256, 597], [1313, 597], [1313, 699], [1370, 699]]]
    } };
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var ez = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };

  // ---------- the gag: timing of one cycle ----------
  var GP = 5.2;
  function gcyc(t) { var c = Math.floor(t / GP); return { c: c, u: t - c * GP, k: ((c * 7 + 3) % 5) < 2 ? 0 : 1 }; }
  var GREST = [[GX - 3, 3.25, 0.2], [GX + 3, 3.25, 0.2]];
  function gfolder(i) {
    return function (t) {
      var g = gcyc(t), u = g.u, r = GREST[i], e;
      if (u < 2.7) return r;
      if (u < 3.6) {
        e = ez((u - 2.7) / 0.9);
        if (g.k === i) return [lerp(r[0], GX + 8.4, e), r[1] + Math.sin(e * PI) * 1.6 + e * 0.5, lerp(r[2], 0.4, e)];
        return [lerp(r[0], GX + 13.2, e), lerp(r[1], 0.6, e) + Math.sin(e * PI) * 4.5, lerp(r[2], 3.2, e)];
      }
      if (u < 3.9) return [GX - 8.4, 3.9, 0.4];
      e = ez((u - 3.9) / 0.9);
      return [lerp(GX - 8.4, r[0], e), lerp(3.9, r[1], e) + Math.sin(e * PI) * 1.4, lerp(0.4, r[2], e)];
    };
  }
  function gscale(t) { var u = gcyc(t).u; if (u < 3.3) return 1; if (u < 3.6) return 1 - ez((u - 3.3) / 0.3) * 0.95; if (u < 3.9) return 0.05; return 0.05 + ez((u - 3.9) / 0.35) * 0.95; }
  // what the bubble says at clock t: 'think' | 'A' | 'B' | 'next'
  function gagPhase(t) { var g = gcyc(t); if (g.u < 1.7) return 'think'; if (g.u < 3.6) return g.k ? 'B' : 'A'; return 'next'; }

  // ---------- build: one agent stalls, the conductor relaunches it ----------
  var SP = 6.5;
  function stall(t) { var c = Math.floor(t / SP), u = t - c * SP; return { k: (c * 5 + 3) % 12, u: u, down: u > 1.2 && u < 4.2 ? Math.min(1, (u - 1.2) / 0.5, (4.2 - u) / 0.4) : 0, pulse: u > 3.5 && u < 4.4 }; }
  function slot(k) { // station of agent k: belt, x, z, yaw
    var b = k < 14 ? 0 : k < 28 ? 1 : 2, j = k - b * 14, side = j % 2, x = ST[Math.floor(j / 2)];
    return { b: b, x: x, z: BZ[b] + (side ? 5.6 : -5.6), r: side ? PI : 0 };
  }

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

    // ---------- grounds ----------
    E.part('pad', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -0.8, 0, 64, 0.8, 16); }, { w: 1.2 });
    E.part('floor', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -0.8, 0, 152, 0.8, 74); }, { w: 1.2 });

    // ---------- the gag (original drawing): a leader picks folder A or B without opening either ----------
    E.part('gdesk', function (p) {
      p.box(0, 0, 1.1, 15, 3.2, 5.2);
      p.width(0.6); p.line([[-6.6, 0.6, 3.72], [6.6, 0.6, 3.72], [6.6, 2.6, 3.72], [-6.6, 2.6, 3.72]], true);
      // in tray (left) with a pile of closed folders, out tray (right)
      p.width(0.8);
      for (var i = 0; i < 5; i++) p.box(-8.4 + (i % 2) * 0.15, 3.2 + i * 0.42, 0.4, 3.2, 0.36, 4.0, { verticals: false });
      p.box(8.4, 3.2, 0.4, 3.6, 0.3, 4.4); p.box(8.4, 3.5, 0.4, 3.2, 0.36, 4.0, { verticals: false });
    });
    E.part('gboss', function (p) { // seated, facing us; anonymous on purpose: no face, no hair
      p.cyl(-1.2, 0, -3.3, 1.2, 2.6, 8);
      p.box(-1.2, 2.6, -3.2, 2.6, 3.1, 1.3);
      p.prism(p.ring(-1.2, -3.2, 1.02, 1.02, 8), 6.0, 1.8, { every: 4, bottom: true });
      p.strut([-2.75, 5.3, -3.0], [-3.0, 3.6, -0.6], 0.62);     // resting arm
      p.width(0.7); p.line([[-1.2, 5.6, -2.52], [-1.5, 4.6, -2.52], [-1.2, 3.2, -2.52], [-0.9, 4.6, -2.52], [-1.2, 5.6, -2.52]]); // tie
      p.line([[-1.9, 5.7, -2.52], [-1.2, 5.2, -2.52], [-0.5, 5.7, -2.52]]);
    }, { w: 0.85 });
    E.part('garm', function (p) { // the stamping arm, pivot at the shoulder (origin)
      p.strut([0, 0, 0], [0, -0.5, 3.9], 0.62);
      p.cyl(0, -1.9, 4.0, 0.34, 1.5, 6, { bottom: true }); p.box(0, -2.5, 4.0, 1.5, 0.6, 1.1, { bottom: true });
    }, { w: 0.85, anim: function (o, t) {
      var g = gcyc(t), u = g.u, aim = g.k ? 0.66 : -0.66, yaw, pitch = 0;
      if (u < 1.7) yaw = 0.66 * Math.sin(u * 5.2); else if (u < 2.0) yaw = lerp(0.66 * Math.sin(1.7 * 5.2), aim, ez((u - 1.7) / 0.3)); else if (u < 2.8) yaw = aim; else yaw = lerp(aim, 0, ez((u - 2.8) / 0.6));
      if (u > 2.0 && u < 2.2) pitch = ez((u - 2.0) / 0.2) * 0.42; else if (u >= 2.2 && u < 2.7) pitch = (1 - ez((u - 2.2) / 0.5)) * 0.42;
      o.rotation.set(pitch, yaw, 0);
    } });
    function folder(ch) { return function (p) { // a closed folder leaning towards us, with its letter and a tab
      var c = Math.cos(0.62), s = Math.sin(0.62), P = function (x, v, d) { return [x, v * s + (d || 0) * c, -v * c + (d || 0) * s]; };
      p.poly([P(-1.9, 0), P(1.9, 0), P(1.9, 4.6), P(0.2, 4.6), P(-0.1, 5.1), P(-1.5, 5.1), P(-1.9, 4.6)]);
      p.width(0.5); p.line([P(-1.9, 0, 0.12), P(1.9, 0, 0.12), P(1.9, 4.6, 0.12)]);
      p.width(1.5); var w = 0.72, h = 2.4, x = 0, y = 1.1, L = function (a) { p.line(a.map(function (q) { return P(x + q[0], y + q[1], 0.1); })); };
      if (ch === 'A') { L([[-w, 0], [0, h], [w, 0]]); L([[-w * 0.55, h * 0.38], [w * 0.55, h * 0.38]]); }
      else { L([[-w * 0.8, 0], [-w * 0.8, h], [w * 0.35, h], [w * 0.8, h * 0.78], [w * 0.35, h * 0.54], [-w * 0.8, h * 0.54]]); L([[w * 0.35, h * 0.54], [w, h * 0.28], [w * 0.4, 0], [-w * 0.8, 0]]); }
    }; }
    var fanim = function (o, t) { var s = gscale(t); o.scale.multiplyScalar(s); };
    E.part('gfa', folder('A'), { w: 0.9, anim: fanim });
    E.part('gfb', folder('B'), { w: 0.9, anim: fanim });
    E.part('gmark', function (p) { // the stamp mark: a ring and a tick (accent)
      var c = Math.cos(0.62), s = Math.sin(0.62), P = function (x, v) { return [x, v * s + 0.3 * c, -v * c + 0.3 * s]; }, pts = [];
      for (var i = 0; i < 12; i++) { var a = i / 12 * TAU; pts.push(P(0.6 + Math.cos(a) * 1.15, 3.2 + Math.sin(a) * 1.15)); }
      p.width(1.2); p.line(pts, true); p.line([P(0.05, 3.2), P(0.5, 2.7), P(1.25, 3.8)]);
    }, { w: 0.9, anim: function (o, t) { var u = gcyc(t).u; o.scale.multiplyScalar(u > 2.15 && u < 3.3 ? 1 : 0.001); } });
    E.part('gbin', function (p) { p.prism(p.ring(0, 0, 1.9, 1.9, 10), 0, 3, { every: 2 }); p.width(0.7); p.box(-2.9, 0, 1.6, 1.3, 0.9, 1.0, { bottom: true }); p.box(2.4, 0, 2.2, 1.1, 0.8, 1.2, { bottom: true }); }, { w: 0.8 });

    // ---------- people ----------
    function head(p, y) { p.prism(p.ring(0, 0, 0.82, 0.82, 8), y, 1.45, { every: 2, bottom: true }); }
    function hood(p, y) { p.width(0.7); p.prism(p.ring(0, -0.12, 1.12, 1.05, 8), y - 0.42, 0.42, { every: 8 }); p.width(1); }
    function standing(p, arms, dev) {
      p.box(-0.5, 0, 0, 0.75, 3.1, 0.85); p.box(0.5, 0, 0, 0.75, 3.1, 0.85);
      p.box(0, 3.1, 0, 2.05, 2.5, 1.05); if (dev) { hood(p, 6.02); p.width(0.6); p.line([[-0.55, 3.5, 0.55], [0.55, 3.5, 0.55], [0.55, 4.3, 0.55], [-0.55, 4.3, 0.55]], true); p.width(1); }
      head(p, dev ? 6.0 : 5.9);
      if (arms === 'point') { p.strut([-1.3, 5.4, 0], [-1.45, 3.2, 0.15], 0.5); p.strut([1.25, 5.3, 0.1], [2.9, 6.2, 1.2], 0.5); }
      else { p.strut([-1.3, 5.4, 0], [-1.45, 3.2, 0.15], 0.5); p.strut([1.3, 5.4, 0], [1.45, 3.2, 0.15], 0.5); }
    }
    E.part('dev', function (p) { standing(p, 'point', true); }, { w: 0.9 });        // the developer, standing (accent ink)
    E.part('devs', function (p) { // the developer, seated, hands forward
      p.cyl(0, 0, -0.1, 0.95, 2.1, 8);
      p.strut([-0.5, 2.5, 0], [-0.5, 2.5, 1.7], 0.75, 0.8); p.strut([0.5, 2.5, 0], [0.5, 2.5, 1.7], 0.75, 0.8);
      p.strut([-0.5, 2.5, 1.7], [-0.5, 0.2, 1.8], 0.7, 0.75); p.strut([0.5, 2.5, 1.7], [0.5, 0.2, 1.8], 0.7, 0.75);
      p.box(0, 2.5, -0.1, 2.05, 2.4, 1.05); hood(p, 5.32); head(p, 5.3);
      p.strut([-1.25, 4.7, 0], [-0.9, 3.7, 1.9], 0.5); p.strut([1.25, 4.7, 0], [0.9, 3.7, 1.9], 0.5);
    }, { w: 0.9 });
    E.part('hg', function (p) { standing(p, null, true); }, { w: 0.85 });           // the human at the decision gate

    // ---------- the neutral agent figure (used for "Claude" and for the conductor): no logo ----------
    function agent(p) {
      p.cyl(0, 0, 0, 1.45, 0.5, 10); p.cyl(0, 0.5, 0, 0.5, 0.9, 6);
      p.prism(p.ring(0, 0, 1.25, 1.0, 8), 1.4, 3.0, { every: 2, bottom: true });
      p.cyl(0, 4.4, 0, 0.35, 0.5, 6);
      p.box(0, 4.9, 0, 2.5, 1.75, 1.5, { bottom: true });
      p.width(0.7); p.line([[-0.95, 5.3, 0.77], [0.95, 5.3, 0.77], [0.95, 6.25, 0.77], [-0.95, 6.25, 0.77]], true); // visor
      p.width(1.1); p.seg([-0.55, 5.6, 0.79], [0.1, 5.6, 0.79]);                                                    // a cursor
      p.width(0.8); p.seg([0, 6.65, 0], [0, 7.3, 0]); p.circle([0, 7.55, 0], 0.26, 'xy', 8);
      p.width(1); p.strut([-1.3, 3.9, 0.1], [-1.2, 3.0, 1.7], 0.42); p.strut([1.3, 3.9, 0.1], [1.2, 3.0, 1.7], 0.42);
    }
    var bob = function (o, t, p) { o.position.y += Math.sin(t * 1.6 + p.i) * 0.12; };
    E.part('claude', agent, { w: 0.85, anim: bob });
    E.part('cond', agent, { w: 0.9, anim: function (o, t) { o.rotation.y += Math.sin(t * 0.8) * 0.35; } });
    E.part('podium', function (p) { p.cyl(0, 0, 0, 3.4, 1.3, 12); p.box(0, 1.3, 2.9, 3.6, 3.2, 0.9); p.width(0.6); p.poly([[-1.5, 4.5, 2.9], [1.5, 4.5, 2.9], [1.5, 6.3, 2.5], [-1.5, 6.3, 2.5]]); }, { w: 0.9 });

    // ---------- the developer's desk, the two blind options, the thrown result ----------
    E.part('ddesk', function (p) {
      p.box(0, 2.6, 0, 6.2, 0.45, 3.2); [[-2.8, -1.3], [2.8, -1.3], [-2.8, 1.3], [2.8, 1.3]].forEach(function (q) { p.seg([q[0], 0, q[1]], [q[0], 2.6, q[1]]); });
      p.width(0.7); p.poly([[-1.2, 3.1, 0.9], [1.2, 3.1, 0.9], [1.2, 3.1, -0.5], [-1.2, 3.1, -0.5]], { fill: false }); p.poly([[-1.2, 3.1, -0.5], [1.2, 3.1, -0.5], [1.2, 4.7, -1], [-1.2, 4.7, -1]]);
    }, { w: 0.85 });
    function sheet(ch) { return function (p) { rect(p, 0, 0, 3.0, 3.9, 0, true); p.width(0.5); p.seg([-1, -1.35, 0.1], [1, -1.35, 0.1]); p.width(1.5); letter(p, ch, 0, -0.8, 0.1, 2.3); }; }
    var pick = function (i) { return function (o, t) { var c = Math.floor(t / 3.4) % 2, u = (t % 3.4) / 3.4, on = c === i ? Math.sin(Math.min(1, u * 2.2) * PI) : 0; o.position.y += on * 0.9 + Math.sin(t * 1.4 + i * 2) * 0.12; o.scale.multiplyScalar(1 + on * 0.16); }; };
    E.part('sha', sheet('A'), { w: 0.85, anim: pick(0) });
    E.part('shb', sheet('B'), { w: 0.85, anim: pick(1) });
    E.part('dres', function (p) { p.box(0, -0.9, 0, 1.8, 1.8, 1.8, { bottom: true }); p.width(0.5); p.seg([-0.9, 0.92, 0], [0.9, 0.92, 0]); }, { w: 0.8, anim: function (o, t) { var u = (t % 3.4) / 3.4; o.rotation.z = -u * 5; o.scale.multiplyScalar(u < 0.25 ? 0.001 : Math.min(1, (u - 0.25) * 8)); } });
    E.part('dbin', function (p) { p.prism(p.ring(0, 0, 1.9, 1.9, 10), 0, 3, { every: 2 }); p.width(0.7); p.box(-2.8, 0, 1.4, 1.5, 1.5, 1.5, { bottom: true }); p.box(2.6, 0, 1.8, 1.3, 1.3, 1.3, { bottom: true }); p.box(0.6, 0, 3.0, 1.2, 1.2, 1.2, { bottom: true }); }, { w: 0.8 });

    // ---------- the decision board ----------
    // Local frame: x -19..19, y 1.2..21.7. Left half: the question as the AI asks it (dense text).
    // Right half: the same question presented: plain words, one diagram, three options. Bottom band:
    // what the human needs to decide (time, focus, posture).
    // The diagram is defined in the stage px of the exit frame agreed with slides/delegation
    // (five cards, four elbow arrows) and mapped onto the board: K px per unit around DG.
    var K = SC.K, DG = SC.DG, fx = function (px) { return (px - 960) / K + DG[0]; }, fy = function (py) { return DG[1] - (py - 540) / K; };
    E.part('board', function (p) {
      p.poly([[-19, 1.2, 0], [19, 1.2, 0], [19, 21.7, 0], [-19, 21.7, 0]]);
      p.seg([-15, 0, 0], [-15, 1.2, 0]); p.seg([15, 0, 0], [15, 1.2, 0]); p.seg([-16.5, 0, 0], [-13.5, 0, 0]); p.seg([13.5, 0, 0], [16.5, 0, 0]);
    }, { w: 1.25 });
    E.part('bba', function (p) { // layout strokes: divider, bottom band with three cells, option squares
      var z = 0.15; p.width(0.7); p.seg([-0.5, 5.2, z], [-0.5, 21, z]); p.seg([-18.2, 4.6, z], [18.2, 4.6, z]);
      p.seg([-7.2, 1.8, z], [-7.2, 4, z]); p.seg([4.2, 1.8, z], [4.2, 4, z]);
      p.width(0.75); SC.optY.forEach(function (y) { rect(p, 1.1, y, 1, 1, z); });
    }, { w: 1 });
    E.part('barch', function (p) { // the diagram (r7 style: cards with a thick left edge, elbow arrows)
      var z = 0.15;
      SC.FRAME.cards.forEach(function (c, i) { var x = fx(c[0]), y = fy(c[1]), w = c[2] / K, h = c[3] / K; p.width(i === 2 ? 0.95 : 0.8); rect(p, x, y, w, h, z); p.width(1.5); p.seg([x - w / 2 + 0.06, y - h / 2, z], [x - w / 2 + 0.06, y + h / 2, z]); });
      p.width(0.75); SC.FRAME.arrows.forEach(function (a) { arrow(p, a.map(function (q) { return [fx(q[0]), fy(q[1]), z]; }), 0.26); });
    }, { w: 1 });
    E.part('btick', function (p) { var y = SC.optY[2]; p.width(1.5); p.line([[0.7, y, 0.2], [1.1, y - 0.45, 0.2], [1.9, y + 0.7, 0.2]]); }, { w: 1 }); // the human's tick (accent)
    E.part('blines', function (p) { // stand-in strokes for the texts, when the board is seen from far
      var z = 0.15, i; p.width(0.42);
      for (i = 0; i < 17; i++) p.seg([-17.6, 19.6 - i * 0.84, z], [-1.6 - ((i * 7) % 5) * 0.7, 19.6 - i * 0.84, z]);   // the dense question
      p.width(0.9); p.seg([0.8, 19.4, z], [11, 19.4, z]); p.seg([0.8, 18.1, z], [8, 18.1, z]);                              // the plain question
      p.width(0.5); SC.optY.forEach(function (y, i) { p.seg([2.8, y, z], [12 - i * 1.4, y, z]); });
      [-14.5, -3.4, 8.2].forEach(function (x, i) { p.seg([x, 2.9, z], [x + 5 + i, 2.9, z]); });
      SC.FRAME.cards.forEach(function (c) { p.seg([fx(c[0]) - 1.5, fy(c[1]), z], [fx(c[0]) + 1.3, fy(c[1]), z]); });
    }, { w: 1 });
    E.part('bgraph', function (p) { // spare: the board once the architecture is read as a graph (for slides/delegation)
      var z = 0.15, n = [[-14, 17], [-9, 12.5], [-4, 18.5], [0, 14.5], [5, 19], [6, 11.5], [11, 15.5], [15, 19], [15, 12], [-14, 12.2], [-7.5, 15.6]];
      var e = [[0, 2], [0, 10], [9, 10], [1, 3], [10, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [6, 7], [6, 8], [2, 4], [1, 9]];
      p.width(0.7); e.forEach(function (q) { p.seg([n[q[0]][0], n[q[0]][1], z], [n[q[1]][0], n[q[1]][1], z]); });
      p.width(1); n.forEach(function (q, i) { p.circle([q[0], q[1], z + 0.1], i === 3 ? 1.7 : 1.05, 'xy', 12, true); });
    }, { w: 1 });

    // ---------- spec and plan ----------
    E.part('spec', function (p) {
      p.poly([[-4.6, 1.2, 0], [4.6, 1.2, 0], [4.6, 13.6, 0], [-4.6, 13.6, 0]]);
      p.seg([-3, 0, 0], [-3, 1.2, 0]); p.seg([3, 0, 0], [3, 1.2, 0]);
      p.width(1.2); p.seg([-3.4, 12, 0.15], [1.4, 12, 0.15]);
      p.width(0.55); for (var i = 0; i < 6; i++) { var y = 10.3 - i * 1.25; p.seg([-3.4, y, 0.15], [3.4 - (i % 3) * 1.1, y, 0.15]); }
    });
    E.part('plan', function (p) { // the plan: numbered lots with check boxes
      p.poly([[-4.6, 1.2, 0], [4.6, 1.2, 0], [4.6, 13.6, 0], [-4.6, 13.6, 0]]);
      p.seg([-3, 0, 0], [-3, 1.2, 0]); p.seg([3, 0, 0], [3, 1.2, 0]);
      p.width(1.2); p.seg([-3.4, 12, 0.15], [0.4, 12, 0.15]);
      p.width(0.55);
      for (var i = 0; i < 5; i++) { var y = 10 - i * 1.7; p.line([[-3.4, y - 0.45, 0.15], [-2.5, y - 0.45, 0.15], [-2.5, y + 0.45, 0.15], [-3.4, y + 0.45, 0.15]], true); p.seg([-1.8, y, 0.15], [3.4 - (i % 2) * 1.3, y, 0.15]); if (i < 2) { p.width(1); p.line([[-3.25, y, 0.2], [-3, y - 0.3, 0.2], [-2.6, y + 0.35, 0.2]]); p.width(0.55); } }
    });
    E.pool('arr', 2, function (p) { p.width(1.3); arrow(p, [[-2.4, 0, 0], [2.4, 0, 0]], 1); }, { w: 1 });
    E.pool('stamp', 2, function (p) { var pts = []; for (var i = 0; i < 12; i++) { var a = i / 12 * TAU; pts.push([Math.cos(a) * 1.25, Math.sin(a) * 1.25, 0.2]); } p.width(1.2); p.line(pts, true); p.line([[-0.6, 0, 0.2], [-0.15, -0.5, 0.2], [0.65, 0.6, 0.2]]); }, { w: 1 });

    // ---------- the production line ----------
    E.pool('belt', 3, function (p) {
      var L = BX1 - BX0, n = 20, i; p.box(0, 2.9, 0, L, 1.1, 5);
      p.width(0.8); for (i = 0; i <= 6; i++) { var x = -L / 2 + 1 + i * (L - 2) / 6; p.seg([x, 0, 2.4], [x, 2.9, 2.4]); p.seg([x, 0, -2.4], [x, 2.9, -2.4]); }
      p.width(0.4); for (i = 1; i < n; i++) p.seg([-L / 2 + i * L / n, 4.02, -2.5], [-L / 2 + i * L / n, 4.02, 2.5]);
    }, { w: 1 });
    E.pool('r', NR, function (p) { // an agent of the line: a small articulated arm, facing +z (as in the factory slide)
      p.cyl(0, 0, 0, 1.6, 0.8, 10); p.cyl(0, 0.8, 0, 1, 1.3, 8);
      p.strut([0, 2.1, 0], [0, 6.2, -1.3], 0.85); p.strut([0, 6.2, -1.3], [0, 5.1, 3.1], 0.65);
      p.width(0.7); p.circle([0.46, 2.3, 0], 0.7, 'yz', 8); p.circle([0.36, 6.2, -1.3], 0.6, 'yz', 8);
      p.strut([-0.45, 5.1, 3.1], [-0.6, 4.2, 3.9], 0.28); p.strut([0.45, 5.1, 3.1], [0.6, 4.2, 3.9], 0.28);
    }, { w: 0.72, anim: function (o, t, p) {
      var k = p.k, d = 0;
      if (SC.mode === 'build' || SC.mode === 'manage') { var s = stall(t); if (s.k === k) d = s.down; }
      else if (SC.mode === 'dry') d = k % 3 === 1 || k % 7 === 2 ? 1 : 0;
      if (d > 0) { o.scale.y *= 1 - 0.42 * d; o.rotation.x = 0.5 * d * (o.rotation.y ? -1 : 1); }
      o.rotation.y += Math.sin(t * (0.9 + (k % 5) * 0.13) + k * 1.7) * 0.3 * (1 - d);
    } });
    E.parts.forEach(function (q) { var m = /^r(\d+)$/.exec(q.id); if (m) q.k = +m[1]; });
    E.pool('b', NB, function (p) { p.box(0, 0, 0, 2.5, 2.5, 2.5, { bottom: true }); p.width(0.5); p.seg([0, 2.52, -1.25], [0, 2.52, 1.25]); }, { w: 0.75 });
    E.part('flag', function (p) { // "stalled": an exclamation mark above the agent (accent)
      p.width(1.6); p.seg([0, 1.3, 0], [0, 3.1, 0]); p.circle([0, 0.5, 0], 0.22, 'xy', 6); p.width(0.9); p.circle([0, 1.75, 0], 2.1, 'xy', 14);
    }, { w: 1, anim: function (o, t) { var s = stall(t); o.scale.multiplyScalar(s.down > 0.2 ? 1 : 0.001); } });
    E.part('gate', function (p) { // the human decision gate across the belt
      p.box(0, 0, -3.6, 0.9, 9.6, 0.9); p.box(0, 0, 3.6, 0.9, 9.6, 0.9); p.box(0, 9.6, 0, 1.4, 1.4, 8.6);
      p.width(0.9); p.seg([0.5, 6.2, -3.1], [0.5, 6.2, 3.1]);
    }, { w: 0.9 });
    E.part('ship', function (p) { p.box(0, 0, 0, 5, 4, 5, { bottom: true }); p.box(4.6, 0, 1.5, 3.4, 3, 3.4, { bottom: true }); p.box(0.8, 4, 0, 3, 2.6, 3, { bottom: true }); p.width(0.5); p.seg([-2.5, 2, 2.52], [2.5, 2, 2.52]); }, { w: 0.9 });
    E.part('console', function (p) { // the control desk: a desk and three screens
      p.box(0, 2.8, 0, 12, 0.5, 4); [[-5.5, -1.7], [5.5, -1.7], [-5.5, 1.7], [5.5, 1.7]].forEach(function (q) { p.seg([q[0], 0, q[1]], [q[0], 2.8, q[1]]); });
      [-3.8, 0, 3.8].forEach(function (x) { p.poly([[x - 1.6, 3.9, -1.2], [x + 1.6, 3.9, -1.2], [x + 1.6, 6.4, -1.5], [x - 1.6, 6.4, -1.5]]); p.seg([x, 3.3, -1.2], [x, 3.9, -1.2]); });
    }, { w: 0.9 });
  }

  // ---------- views ----------
  var CAMS = {
    blind: { t: [-0.6, 7.4, 0], az: 5, el: 9, span: 34, fov: 14 },
    decide: { t: [16, 13.6, -9], az: 0, el: 4, span: 30, fov: 12 },
    spec: { t: [34.6, 11.2, -8], az: 4, el: 7, span: 49, fov: 13 },
    build: { t: [102, 8.5, -3], az: 13, el: 19, span: 55, fov: 14 },
    arch: { t: [BD[0] + SC.DG[0], SC.DG[1], BD[2]], az: 0, el: 0, span: 1080 / SC.K, fov: 8 },
    manage: { t: [84, 3, -12], az: 17, el: 31, span: 104, fov: 14 }
  };
  CAMS.dry = CAMS.manage; CAMS.org = CAMS.manage;
  // phases: how many agents are on the floor at each tick of the view's own timeline
  var PHASES = { build: [2, 4, 6, 8, 10, 12], dry: [12, 16, 20, 24, 28, 32, 36, 40] };

  function states(id, phase) {
    var st = {}, i, far = id === 'manage' || id === 'dry' || id === 'org';
    function put(k, x, y, z, e) { var s = { p: [x, y, z] }; if (e) for (var q in e) s[q] = e[q]; st[k] = s; return s; }
    var ph = PHASES[id], n = ph ? ph[Math.min(ph.length - 1, phase == null ? ph.length - 1 : phase)] : 0;

    if (id === 'blind') {
      put('pad', -1, 0, 1.5);
      if (!SC.clip) {
        put('gdesk', GX, 0, 0); put('gboss', GX, 0, 0, { s: 1.22 }); put('garm', GX + 0.35, 6.35, -3.6, { s: 1.22 });
        st.gfa = { pf: gfolder(0) }; st.gfb = { pf: gfolder(1) };
        st.gmark = { pf: function (t) { return gfolder(gcyc(t).k)(t); }, a: 1 };
        put('gbin', GX + 13.2, 0, 3.2);
      }
      put('ddesk', DX, 0, 2, { r: PI / 2, s: 1.5 });
      put('devs', DX + 5.4, 0, 2.6, { r: -PI / 2 * 0.72, s: 1.3, a: 1 });
      put('claude', DX - 6.4, 0, 2, { r: PI / 2 * 0.72, s: 1.22 });
      put('sha', DX - 4.6, 9.6, 2, { s: 1.15 }); put('shb', DX - 0.6, 9.6, 2, { s: 1.15 });
      st.dres = { pf: function (t) { var u = (t % 3.4) / 3.4, e = ez((u - 0.25) / 0.7); return [lerp(DX + 0.4, DX + 12.6, e), lerp(5.4, 2.4, e) + Math.sin(e * PI) * 6.5, 2]; } };
      put('dbin', DX + 12.6, 0, 2);
    }
    // the board: everywhere but in the first chapter
    if (id === 'arch') put('barch', BD[0], BD[1], BD[2]);
    else if (id !== 'blind') {
      put('board', BD[0], BD[1], BD[2]);
      if (far) put('bgraph', BD[0], BD[1], BD[2]);
      else { put('bba', BD[0], BD[1], BD[2]); put('barch', BD[0], BD[1], BD[2]); put('btick', BD[0], BD[1], BD[2], { a: 1 }); }
      if (id === 'spec' || id === 'build') put('blines', BD[0], BD[1], BD[2]);
    }
    if (id === 'decide') {
      put('dev', -6.4, 0, -8.6, { r: 0.55, s: 1.12, a: 1 });
      put('claude', 38.4, 0, -8.6, { r: -0.5, s: 1.1 });
    }
    if (id === 'spec' || id === 'build' || far) {
      put('spec', 46.5, 0, -9, { s: far ? 1 : 1.12 }); put('plan', 60, 0, -9, { s: far ? 1 : 1.12 });
      put('arr0', 38.4, 14.4, -9, { s: 1.1 }); put('arr1', 53.2, 9, -9, { s: 0.72 });
      put('stamp0', 49.6, 4.6, -8.8, { a: 1 }); put('stamp1', 63.1, 4.6, -8.8, { a: 1 });
    }
    if (id === 'spec') {
      put('dev', 36.3, 0, -3.4, { r: 0.5, s: 1.2, a: 1 });
      put('claude', 41.9, 0, -2.6, { r: -0.2, s: 1.08 });
      put('cond', 69.5, 1.3, 1, { r: -0.6, s: 1.3 }); put('podium', 69.5, 0, 1, { r: -0.6 });
    }
    if (id === 'build' || far) {
      if (far) put('floor', 98, 0, -19); else put('floor', 103, 0, -3, { s: [0.62, 1, 0.3] });
      put('cond', 69.5, 1.3, 1, { r: 0.9, s: 1.3 }); put('podium', 69.5, 0, 1, { r: 0.9 });
      put('ship', 139, 0, -4);
      var belts = id === 'build' || id === 'manage' ? 1 : 3;
      for (i = 0; i < belts; i++) put('belt' + i, (BX0 + BX1) / 2, 0, BZ[i]);
      put('gate', 119.5, 0, BZ[0]);
      var count = id === 'build' ? n : id === 'manage' ? 12 : id === 'dry' ? n : 24, k, s;
      for (k = 0; k < count; k++) {
        if (id === 'org') { var b = k % 3, j = Math.floor(k / 3), xs = [79.5, 93.5, 107.5, 127]; put('r' + k, xs[Math.floor(j / 2)], 0, BZ[b] + (j % 2 ? 5.6 : -5.6), { r: j % 2 ? PI : 0 }); }
        else { s = slot(k); put('r' + k, s.x, 0, s.z, { r: s.r }); }
      }
      // work items on the belts
      var nb = id === 'build' || id === 'manage' ? 6 : 12, per = nb / belts, speed = id === 'dry' ? 0.5 : 2.4;
      for (k = 0; k < nb; k++) (function (k) { var bz = BZ[k % belts], off = Math.floor(k / belts) / per; st['b' + k] = { pf: function (t) { var u = (off + t * speed / 60) % 1; return [BX0 + 1.5 + u * (BX1 - BX0 - 3), 4.05, bz]; } }; })(k);
      if (id === 'build' || id === 'manage') st.flag = { pf: function (t) { var q = slot(stall(t).k); return [q.x, 8.6, q.z]; }, a: 1, s: 1.1 };
    }
    if (id === 'build') {
      put('hg', 119.5, 0, BZ[0] + 6.6, { s: 1.2, a: 1, r: -0.3 });
      put('dev', 62, 0, 4.5, { r: 1.1, s: 1.25, a: 1, o: 0 });
    }
    if (far) {
      put('console', 40, 0, 15, { r: 0.3 });
      put('dev', 41, 0, 20, { r: 2.6, s: 1.5, a: 1 });
      put('claude', 47.5, 0, 21, { r: 2.9, s: 1.3 });
    }
    return { parts: st, cam: CAMS[id] };
  }

  window.DecisionScene = { build: build, states: states, PHASES: PHASES, SC: SC, gagPhase: gagPhase, stall: stall, GREST: GREST, BD: BD, CAMS: CAMS };
})();
