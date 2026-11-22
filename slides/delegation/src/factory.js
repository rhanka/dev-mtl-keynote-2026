// The factory seen from far: the board that carries the graph, the spec and the plan, the conductor,
// the production belts with their agents, the developer at the control desk.
// Geometry of people, agents, belts and desks is copied from slides/decision/src/scene.js so that both
// halves of the chapter show the same factory.
(function () {
  'use strict';
  var TAU = Math.PI * 2, PI = Math.PI;
  var NR = 40, NB = 12;
  var BD = [16, 0, -9];               // the board (local frame: x -19..19, y 1.2..21.7)
  var ST = [76, 83, 90, 97, 104, 111, 128];   // stations along a belt (x)
  var BZ = [-4, -21, -38];            // belts (z)
  var BX0 = 72, BX1 = 132;
  var SC = { mode: 'graph' };
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };

  // one agent stalls, the conductor relaunches it
  var SP = 6.5;
  function stall(t) { var c = Math.floor(t / SP), u = t - c * SP; return { k: (c * 5 + 3) % 12, u: u, down: u > 1.2 && u < 4.2 ? Math.min(1, (u - 1.2) / 0.5, (4.2 - u) / 0.4) : 0 }; }
  function slot(k) { // station of agent k: belt, x, z, yaw
    var b = k < 14 ? 0 : k < 28 ? 1 : 2, j = k - b * 14, side = j % 2, x = ST[Math.floor(j / 2)];
    return { b: b, x: x, z: BZ[b] + (side ? 5.6 : -5.6), r: side ? PI : 0 };
  }

  function build(E) {
    var arrow = function (p, pts, hs) {
      p.line(pts); var a = pts[pts.length - 2], b = pts[pts.length - 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.sqrt(dx * dx + dy * dy) || 1; dx /= L; dy /= L; hs = hs || 0.55;
      p.line([[b[0] - dx * hs - dy * hs * 0.6, b[1] - dy * hs + dx * hs * 0.6, b[2]], b, [b[0] - dx * hs + dy * hs * 0.6, b[1] - dy * hs - dx * hs * 0.6, b[2]]]);
    };
    E.part('floor', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -0.8, 0, 152, 0.8, 74); }, { w: 1.2 });

    function head(p, y) { p.prism(p.ring(0, 0, 0.82, 0.82, 8), y, 1.45, { every: 4, bottom: true }); }
    function hood(p, y) { p.width(0.7); p.prism(p.ring(0, -0.12, 1.12, 1.05, 8), y - 0.42, 0.42, { every: 8 }); p.width(1); }
    E.part('dev', function (p) { // the developer, standing, one arm pointing (accent ink)
      p.box(-0.5, 0, 0, 0.75, 3.1, 0.85); p.box(0.5, 0, 0, 0.75, 3.1, 0.85);
      p.box(0, 3.1, 0, 2.05, 2.5, 1.05); hood(p, 6.02); p.width(0.6); p.line([[-0.55, 3.5, 0.55], [0.55, 3.5, 0.55], [0.55, 4.3, 0.55], [-0.55, 4.3, 0.55]], true); p.width(1);
      head(p, 6.0);
      p.strut([-1.3, 5.4, 0], [-1.45, 3.2, 0.15], 0.5); p.strut([1.25, 5.3, 0.1], [2.9, 6.2, 1.2], 0.5);
    }, { w: 0.9 });

    function agent(p) { // the neutral agent figure: no logo
      p.cyl(0, 0, 0, 1.45, 0.5, 10); p.cyl(0, 0.5, 0, 0.5, 0.9, 6);
      p.prism(p.ring(0, 0, 1.25, 1.0, 8), 1.4, 3.0, { every: 2, bottom: true });
      p.cyl(0, 4.4, 0, 0.35, 0.5, 6);
      p.box(0, 4.9, 0, 2.5, 1.75, 1.5, { bottom: true });
      p.width(0.7); p.line([[-0.95, 5.3, 0.77], [0.95, 5.3, 0.77], [0.95, 6.25, 0.77], [-0.95, 6.25, 0.77]], true);
      p.width(1.1); p.seg([-0.55, 5.6, 0.79], [0.1, 5.6, 0.79]);
      p.width(0.8); p.seg([0, 6.65, 0], [0, 7.3, 0]); p.circle([0, 7.55, 0], 0.26, 'xy', 8);
      p.width(1); p.strut([-1.3, 3.9, 0.1], [-1.2, 3.0, 1.7], 0.42); p.strut([1.3, 3.9, 0.1], [1.2, 3.0, 1.7], 0.42);
    }
    E.part('claude', agent, { w: 0.85, anim: function (o, t, p) { o.position.y += Math.sin(t * 1.6 + p.i) * 0.12; } });
    E.part('cond', agent, { w: 0.9, anim: function (o, t) { o.rotation.y += Math.sin(t * 0.8) * 0.35; } });
    E.part('podium', function (p) { p.cyl(0, 0, 0, 3.4, 1.3, 12); p.box(0, 1.3, 2.9, 3.6, 3.2, 0.9); p.width(0.6); p.poly([[-1.5, 4.5, 2.9], [1.5, 4.5, 2.9], [1.5, 6.3, 2.5], [-1.5, 6.3, 2.5]]); }, { w: 0.9 });

    E.part('board', function (p) {
      p.poly([[-19, 1.2, 0], [19, 1.2, 0], [19, 21.7, 0], [-19, 21.7, 0]]);
      p.seg([-15, 0, 0], [-15, 1.2, 0]); p.seg([15, 0, 0], [15, 1.2, 0]); p.seg([-16.5, 0, 0], [-13.5, 0, 0]); p.seg([13.5, 0, 0], [16.5, 0, 0]);
    }, { w: 1.25 });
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

    E.pool('belt', 3, function (p) {
      var L = BX1 - BX0, n = 20, i; p.box(0, 2.9, 0, L, 1.1, 5);
      p.width(0.8); for (i = 0; i <= 6; i++) { var x = -L / 2 + 1 + i * (L - 2) / 6; p.seg([x, 0, 2.4], [x, 2.9, 2.4]); p.seg([x, 0, -2.4], [x, 2.9, -2.4]); }
      p.width(0.4); for (i = 1; i < n; i++) p.seg([-L / 2 + i * L / n, 4.02, -2.5], [-L / 2 + i * L / n, 4.02, 2.5]);
    }, { w: 1 });
    E.pool('r', NR, function (p) { // an agent of the line: a small articulated arm
      p.cyl(0, 0, 0, 1.6, 0.8, 10); p.cyl(0, 0.8, 0, 1, 1.3, 8);
      p.strut([0, 2.1, 0], [0, 6.2, -1.3], 0.85); p.strut([0, 6.2, -1.3], [0, 5.1, 3.1], 0.65);
      p.width(0.7); p.circle([0.46, 2.3, 0], 0.7, 'yz', 8); p.circle([0.36, 6.2, -1.3], 0.6, 'yz', 8);
      p.strut([-0.45, 5.1, 3.1], [-0.6, 4.2, 3.9], 0.28); p.strut([0.45, 5.1, 3.1], [0.6, 4.2, 3.9], 0.28);
    }, { w: 0.72, anim: function (o, t, p) {
      var k = p.k, d = 0;
      if (SC.mode === 'manage') { var s = stall(t); if (s.k === k) d = s.down; }
      else if (SC.mode === 'dry') d = (k % 3 === 1 || k % 7 === 2) ? SC.dry : 0;   // SC.dry 0..1: how empty the gauges are
      if (d > 0) { o.scale.y *= 1 - 0.42 * d; o.rotation.x = 0.5 * d * (o.rotation.y ? -1 : 1); }
      o.rotation.y += Math.sin(t * (0.9 + (k % 5) * 0.13) + k * 1.7) * 0.3 * (1 - d);
    } });
    E.parts.forEach(function (q) { var m = /^r(\d+)$/.exec(q.id); if (m) q.k = +m[1]; });
    E.pool('b', NB, function (p) { p.box(0, 0, 0, 2.5, 2.5, 2.5, { bottom: true }); p.width(0.5); p.seg([0, 2.52, -1.25], [0, 2.52, 1.25]); }, { w: 0.75 });
    E.part('flag', function (p) { // "stalled": an exclamation mark above the agent (accent)
      p.width(1.6); p.seg([0, 1.3, 0], [0, 3.1, 0]); p.circle([0, 0.5, 0], 0.22, 'xy', 6); p.width(0.9); p.circle([0, 1.75, 0], 2.1, 'xy', 14);
    }, { w: 1, anim: function (o, t) { var s = stall(t); o.scale.multiplyScalar(s.down > 0.2 ? 1 : 0.001); } });
    E.part('ship', function (p) { p.box(0, 0, 0, 5, 4, 5, { bottom: true }); p.box(4.6, 0, 1.5, 3.4, 3, 3.4, { bottom: true }); p.box(0.8, 4, 0, 3, 2.6, 3, { bottom: true }); p.width(0.5); p.seg([-2.5, 2, 2.52], [2.5, 2, 2.52]); }, { w: 0.9 });
    E.part('console', function (p) { // the control desk: a desk and three screens
      p.box(0, 2.8, 0, 12, 0.5, 4); [[-5.5, -1.7], [5.5, -1.7], [-5.5, 1.7], [5.5, 1.7]].forEach(function (q) { p.seg([q[0], 0, q[1]], [q[0], 2.8, q[1]]); });
      [-3.8, 0, 3.8].forEach(function (x) { p.poly([[x - 1.6, 3.9, -1.2], [x + 1.6, 3.9, -1.2], [x + 1.6, 6.4, -1.5], [x - 1.6, 6.4, -1.5]]); p.seg([x, 3.3, -1.2], [x, 3.9, -1.2]); });
    }, { w: 0.9 });
  }

  // The close camera faces the board: the graph drawn on the 2D layer is mapped on the board rectangle,
  // so the pull-back to the factory carries the graph with it.
  var CAMS = {
    close: { t: [16, 12.6, -9], az: 0, el: 0, span: 24.6, fov: 10 },
    far: { t: [84, 9, -12], az: 17, el: 31, span: 114, fov: 14 }
  };
  var COUNTS = { manage: 12, org: 24 };
  var DRY = [12, 16, 20, 24, 28, 32, 36, 40];

  function states(id, phase) {
    var st = {}, i, k, s;
    function put(key, x, y, z, e) { var o = { p: [x, y, z] }; if (e) for (var q in e) o[q] = e[q]; st[key] = o; return o; }
    if (id === 'graph' || id === 'two') return { parts: st, cam: CAMS.close };
    put('board', BD[0], BD[1], BD[2]);
    put('spec', 46.5, 0, -9); put('plan', 60, 0, -9);
    put('arr0', 38.4, 14.4, -9, { s: 1.1 }); put('arr1', 53.2, 9, -9, { s: 0.8 });
    put('stamp0', 49.6, 4.6, -8.8, { a: 1 }); put('stamp1', 63.1, 4.6, -8.8, { a: 1 });
    put('floor', 98, 0, -19);
    put('cond', 69.5, 1.3, 1, { r: 0.9, s: 1.3 }); put('podium', 69.5, 0, 1, { r: 0.9 });
    put('ship', 139, 0, -4);
    var belts = id === 'manage' ? 1 : 3;
    for (i = 0; i < belts; i++) put('belt' + i, (BX0 + BX1) / 2, 0, BZ[i]);
    var count = id === 'dry' ? DRY[clamp(phase == null ? DRY.length - 1 : phase, 0, DRY.length - 1)] : COUNTS[id];
    for (k = 0; k < count; k++) {
      if (id === 'org') { var b = k % 3, j = Math.floor(k / 3), xs = [79.5, 93.5, 107.5, 127]; put('r' + k, xs[Math.floor(j / 2)], 0, BZ[b] + (j % 2 ? 5.6 : -5.6), { r: j % 2 ? PI : 0 }); }
      else { s = slot(k); put('r' + k, s.x, 0, s.z, { r: s.r }); }
    }
    var nb = id === 'manage' ? 6 : 12, per = nb / belts, speed = id === 'dry' ? 0.5 : 2.4;
    for (k = 0; k < nb; k++) (function (k) { var bz = BZ[k % belts], off = Math.floor(k / belts) / per; st['b' + k] = { pf: function (t) { var u = (off + t * speed / 60) % 1; return [BX0 + 1.5 + u * (BX1 - BX0 - 3), 4.05, bz]; } }; })(k);
    if (id === 'manage') st.flag = { pf: function (t) { var q = slot(stall(t).k); return [q.x, 8.6, q.z]; }, a: 1, s: 1.1 };
    put('console', 40, 0, 15, { r: 0.3 });
    put('dev', 41, 0, 20, { r: 2.6, s: 1.5, a: 1 });
    put('claude', 47.5, 0, 21, { r: 2.9, s: 1.3 });
    return { parts: st, cam: CAMS.far, count: count };
  }
  // world anchors of the labels of the far view
  var ANCHORS = { know: [16, 22.5, -9], design: [46.5, 14.5, -9], decide: [60, 14.5, -9], delegate: [69.5, 11.5, 1], dev: [41, 10.5, 20] };

  window.DelegationFactory = { build: build, states: states, SC: SC, CAMS: CAMS, DRY: DRY, BD: BD, ANCHORS: ANCHORS };
})();
