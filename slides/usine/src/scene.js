// The factory: every drawing (part) and, for every view, where each part stands.
// Layout follows the speaker's sketch: a closed block on the left (facade with sign and entrance,
// sawtooth roof, inputs pipe outside), a cutaway on the right (design table, production loop,
// gallery fixed to the back wall, ramp leaving through an opening), a dock at the front.
// Building elements are drawn at their world position; movable ones around their own origin.
(function () {
  'use strict';
  var TAU = Math.PI * 2, PI = Math.PI;
  var NH = 12, NS = 6, NW = 4, NR = 10, NB = 16, ND = 6;
  var CV = [26, -3];                 // conveyor centre in the generic factory
  var TB = [-7, 13, 0.3];           // design table: x, z, yaw
  var SEM = {                        // services 2027: screens, entities, data stores (part-local)
    screens: [[-27, 30, 0], [-9, 31, -2], [9, 31, -2], [27, 30, 0]],
    ent: [[-19, 17, 2], [0, 18, 3], [19, 17, 2]],
    data: [[-27, 2, 0], [-9, 2, 2], [9, 2, 2], [27, 2, 0]],
    se: [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2]], ed: [[0, 0], [0, 1], [1, 1], [1, 2], [2, 2], [2, 3]]
  };
  var cutX = function (z) { return -30 - (36 - z) * 0.5; }; // the oblique cut of the closed block

  function build(E) {
    // ---------- building (128 wide, 48 deep) ----------
    E.part('floor', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -1.6, 0, 128, 1.6, 48); }, { w: 1.35 });

    E.part('walls', function (p) { // inner faces seen through the cutaway: back wall and right wall
      function strip(pts, map) { // pts: [u, top] ; fills down to the floor
        for (var i = 0; i + 1 < pts.length; i++) p.fill([map(pts[i][0], 0), map(pts[i + 1][0], 0), map(pts[i + 1][0], pts[i + 1][1]), map(pts[i][0], pts[i][1])]);
        p.line(pts.map(function (q) { return map(q[0], q[1]); }), false);
      }
      var back = [[-64, 22], [-46, 22], [-30, 19.5], [-18, 21], [-4, 17.5], [10, 19], [26, 17], [34, 19.5], [48, 19], [64, 16]];
      strip(back, function (u, y) { return [u, y, -24]; });
      p.seg([-64, 0, -24], [64, 0, -24]);
      var R = function (u, y) { return [64, y, u]; }; // what is left of the right wall, and the opening the ramp leaves through
      strip([[-24, 16], [-19, 13.5], [-14, 14.5], [-10, 11.5]], R);
      p.seg(R(-24, 0), R(-10, 0)); p.seg(R(-24, 0), R(-24, 16));
      p.line([R(-10, 0), R(-10, 11.5), R(-1, 11.5), R(-1, 0)]); p.line([R(-1, 11.5), R(0.4, 9), R(-0.3, 5), R(0.6, 0)]);
      p.width(0.5); // a few bricks, as in a quick sketch
      [[-21, 6], [-16, 10]].forEach(function (q) { p.line([R(q[0], q[1]), R(q[0] + 2.4, q[1])]); p.line([R(q[0] + 1.2, q[1] - 1.2), R(q[0] + 3.6, q[1] - 1.2)]); });
      [[-52, 8], [-6, 5], [20, 9], [54, 6]].forEach(function (q) { p.line([[q[0], q[1], -23.9], [q[0] + 3.4, q[1], -23.9]]); p.line([[q[0] + 1.6, q[1] - 1.3, -23.9], [q[0] + 5, q[1] - 1.3, -23.9]]); });
    }, { w: 1.35 });

    E.part('block', function (p) { // the closed part of the building: facade, left wall, sawtooth roof
      var H = 22, T = 29, xs = [-64, -50, -36, -22], NT = 3, i;
      function zb() { return -24; }
      p.poly([[-64, 0, -24], [-64, 0, 24], [-64, H, 24], [-64, H, -24]]);                    // left wall
      p.fill([[-22, 0, 24], [-22, 0, -24], [-22, H, -24], [-22, H, 24]]);                    // end wall where the building is cut open
      p.line([[-22, 0, 24], [-22, 0, -24], [-22, 9, -24.3], [-21.5, 15, -23.6], [-22, H, -24]]);
      for (i = 0; i < NT; i++) p.fill([[xs[i], 0, 24], [xs[i + 1], 0, 24], [xs[i + 1], H, 24], [xs[i], T, 24]]);
      var prof = [[-64, 0, 24]];
      for (i = 0; i < NT; i++) { prof.push([xs[i], T, 24]); prof.push([xs[i + 1], H, 24]); }
      prof.push([-22.7, 14, 24], [-21.4, 8, 24], [-22, 0, 24]); // the cut edge wobbles
      p.line(prof, true);
      for (i = 0; i < NT; i++) { // roof: slopes and glazed risers, clipped by the cut
        var x0 = xs[i], x1 = xs[i + 1], b0 = zb(x0), b1 = zb(x1);
        if (b1 < 23.9) p.poly([[x0, T, 24], [x1, H, 24], [x1, H, b1], [x0, T, b0]]); else p.poly([[x0, T, 24], [x1, H, 24], [x0, T, b0]]);
        if (i > 0) { p.poly([[x0, H, 24], [x0, T, 24], [x0, T, b0], [x0, H, b0]]); p.width(0.5); for (var z = 17; z > b0 + 2; z -= 7) p.seg([x0, H, z], [x0, T, z]); p.width(1); }
      }
      p.width(0.6); // windows
      [-62, -56.5].forEach(function (x) { p.line([[x, 5, 24.1], [x + 4.5, 5, 24.1], [x + 4.5, 17, 24.1], [x, 17, 24.1]], true); p.seg([x + 2.25, 5, 24.1], [x + 2.25, 17, 24.1]); p.seg([x, 9, 24.1], [x + 4.5, 9, 24.1]); p.seg([x, 13, 24.1], [x + 4.5, 13, 24.1]); });
      [[-21.9, 6, 4], [-21.9, 13, -8], [-21.9, 9, -16]].forEach(function (q) { p.line([[q[0], q[1], q[2]], [q[0], q[1], q[2] + 3]]); p.line([[q[0], q[1] - 1.2, q[2] + 1.4], [q[0], q[1] - 1.2, q[2] + 4.4]]); });
      p.width(1); p.line([[-48, 0, 24.1], [-48, 11, 24.1], [-34, 11, 24.1], [-34, 0, 24.1]]); // big entrance
      p.width(0.6); p.line([[-46.6, 0, 24.1], [-46.6, 9.8, 24.1], [-35.4, 9.8, 24.1], [-35.4, 0, 24.1]]); p.seg([-48, 11, 24.1], [-46.6, 9.8, 24.1]); p.seg([-34, 11, 24.1], [-35.4, 9.8, 24.1]);
      p.width(1); p.line([[-50, 13, 24.2], [-26, 13, 24.2], [-26, 20.4, 24.2], [-50, 20.4, 24.2]], true); // sign board (its text is a label)
    }, { w: 1.35 });

    E.part('pipe', function (p) { // inputs / specs: a pipe through the facade, mouth towards us
      var x = -57, y = 10.5;
      [24.3, 29, 33.5].forEach(function (z) { p.circle([x, y, z], 3.3, 'xy', 14, z > 33); });
      [[0, 3.3], [0, -3.3], [3.3, 0], [-3.3, 0]].forEach(function (o) { p.seg([x + o[1], y + o[0], 24.3], [x + o[1], y + o[0], 33.5]); });
      p.width(0.6); p.circle([x, y, 33.6], 2.3, 'xy', 12);
      p.width(0.9); // spec sheets drawn towards the mouth
      [[-60, 8.6, 39, 0.3], [-55, 6.4, 45, -0.2], [-62, 4.4, 51, 0.4], [-56, 2.2, 57, -0.3]].forEach(function (q) { p.at(q[0], q[1], q[2], q[3], 1, function (g) { g.poly([[-1.7, 0, 0], [1.7, 0, 0], [1.7, 4.4, 0.6], [-1.7, 4.4, 0.6]]); g.width(0.5); g.seg([-1, 3.4, 0.5], [1, 3.4, 0.5]); g.seg([-1, 2.4, 0.4], [1, 2.4, 0.4]); g.seg([-1, 1.4, 0.3], [0.4, 1.4, 0.3]); g.width(0.9); }); });
    });

    E.part('gallery', function (p) { // governance gallery, fixed to the back wall
      p.box(48, 12, -19.5, 28, 1, 9);
      p.width(0.7); [36, 48, 60].forEach(function (x) { p.seg([x, 12, -15.2], [x, 5.5, -23.8]); });       // brackets to the wall
      p.width(1); p.line([[34, 17, -15], [62, 17, -15]]); p.width(0.6); p.line([[34, 15, -15], [62, 15, -15]]);
      for (var x = 34; x <= 62; x += 4) p.seg([x, 13, -15], [x, 17, -15]);
      p.width(1);
      for (var i = 0; i < 6; i++) { var x0 = 34 - i * 2.4, y0 = 12 - (i + 1) * 2; p.poly([[x0, y0, -24], [x0 - 2.4, y0, -24], [x0 - 2.4, y0, -20], [x0, y0, -20]]); p.seg([x0, y0, -20], [x0, y0 + 2, -20]); }
      p.seg([34, 17, -20], [19.6, 5, -20]); p.seg([19.6, 5, -20], [19.6, 0, -20]);
    });

    E.part('ramp', function (p) { // deployment ramp, out through the opening in the right wall
      var a = [50, 5, -9], b = [50, 5, -2], c = [80, 0.3, -2], d = [80, 0.3, -9];
      p.poly([a, b, c, d]);
      p.width(0.5); for (var i = 1; i < 10; i++) { var k = i / 10; p.seg([50 + 30 * k, 5 - 4.7 * k, -9], [50 + 30 * k, 5 - 4.7 * k, -2]); }
      p.width(1); p.line([[50, 6.6, -2], [80, 1.9, -2]]); p.line([[50, 6.6, -9], [80, 1.9, -9]]);
      [[50, 0, 6.6], [60, 0, 5], [72, 0, 3.1], [80, 0.3, 1.9]].forEach(function (q) { p.seg([q[0], q[1], -2], [q[0], q[2], -2]); });
    });

    E.part('dock', function (p) { // shipping dock in front of the building
      p.box(8, 0, 30, 18, 2.4, 9);
      [[0, 26.5], [16, 26.5], [0, 33.5], [16, 33.5]].forEach(function (q) { p.seg([q[0], 2.4, q[1]], [q[0], 10, q[1]]); });
      p.poly([[-2, 10, 25], [18, 10, 25], [18, 11.4, 35.5], [-2, 11.4, 35.5]]);
      p.width(0.5); [3, 8, 13].forEach(function (x) { p.seg([x, 10.3, 25.1], [x, 11.3, 35.4]); });
    });

    E.part('gateway', function (p) { // MCP gateway: one controlled door between the inputs and the floor
      p.box(-15, 0, 15, 6, 8.5, 7);
      [13, 15, 17].forEach(function (z) { p.circle([-11.95, 5.4, z], 0.8, 'yz', 10); p.seg([-11.95, 5.4, z], [-9.8, 5.4, z]); });
      p.width(0.6); p.line([[-11.95, 1.4, 12.2], [-11.95, 3.2, 12.2], [-11.95, 3.2, 17.8], [-11.95, 1.4, 17.8]], true);
      p.width(1); [[0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0]].forEach(function (o) { p.seg([-25.5, 5.6 + o[0], 15 + o[1]], [-18, 5.6 + o[0], 15 + o[1]]); });
      p.circle([-25.5, 5.6, 15], 1.2, 'yz', 10); p.circle([-21.5, 5.6, 15], 1.2, 'yz', 10);
      p.seg([-15, 8.5, 18.4], [-15, 11.5, 18.4]); p.seg([-15, 11.5, 18.4], [-7, 11.5, 18.4]);   // barrier arm
    });

    E.part('kgraph', function (p) { // knowledge graph pinned on the back wall
      var z = -23.6, n = [[-19, 12], [-13, 17], [-12, 7.5], [-6, 12], [0, 17], [1, 7.5], [7, 11.5], [-6, 3.8], [12, 16]];
      var e = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [2, 7], [5, 7], [4, 8], [6, 8]];
      p.width(0.6); e.forEach(function (q) { p.seg([n[q[0]][0], n[q[0]][1], z], [n[q[1]][0], n[q[1]][1], z]); });
      p.width(0.9); n.forEach(function (q, i) { p.circle([q[0], q[1], z + 0.15], i === 3 ? 1.9 : 1.25, 'xy', 12, true); });
    });

    E.part('meter', function (p) { // FinOps meter
      p.box(0, 0, 0, 1.2, 6.2, 1.2);
      p.circle([0, 9.8, 0.2], 3.8, 'xy', 18, true);
      p.width(0.5); for (var i = 0; i <= 6; i++) { var t = PI * (1 - i / 6); p.seg([Math.cos(t) * 2.9, 9.8 + Math.sin(t) * 2.9, 0.3], [Math.cos(t) * 3.5, 9.8 + Math.sin(t) * 3.5, 0.3]); }
      p.width(1.1); p.seg([0, 9.8, 0.35], [2, 12, 0.35]); p.width(0.8); p.circle([0, 9.8, 0.35], 0.45, 'xy', 8, true);
    }, { w: 0.85 });

    E.part('nhi', function (p) { // identity board: one badge per agent
      p.seg([-3.6, 0, 0], [-3.6, 8.6, 0]); p.seg([3.6, 0, 0], [3.6, 8.6, 0]);
      p.poly([[-5, 4.2, 0], [5, 4.2, 0], [5, 9, 0], [-5, 9, 0]]);
      p.width(0.55);
      [-3.2, 0, 3.2].forEach(function (x) { p.line([[x - 1.2, 4.8, 0.15], [x + 1.2, 4.8, 0.15], [x + 1.2, 8.4, 0.15], [x - 1.2, 8.4, 0.15]], true); p.circle([x, 7.3, 0.15], 0.5, 'xy', 8); p.seg([x - 0.7, 6.1, 0.15], [x + 0.7, 6.1, 0.15]); p.seg([x - 0.7, 5.4, 0.15], [x + 0.7, 5.4, 0.15]); });
    }, { w: 0.85 });

    // ---------- movable equipment (own origin) ----------
    E.part('conveyor', function (p) {
      var out = p.ring(0, 0, 22, 10, 32), inn = p.ring(0, 0, 16.5, 4.5, 32), n = 32, i;
      for (i = 0; i < n; i++) { var j = (i + 1) % n; p.fill([[out[i][0], 4, out[i][1]], [out[j][0], 4, out[j][1]], [inn[j][0], 4, inn[j][1]], [inn[i][0], 4, inn[i][1]]]); }
      p.prism(out, 2.9, 1.1, { every: 4 });
      p.line(inn.map(function (q) { return [q[0], 4, q[1]]; }), true);
      p.width(0.8); for (i = 0; i < n; i += 4) p.seg([out[i][0] * 0.93, 0, out[i][1] * 0.93], [out[i][0] * 0.93, 2.9, out[i][1] * 0.93]);
      p.width(0.4); for (i = 0; i < n; i += 2) p.seg([out[i][0], 4, out[i][1]], [inn[i][0], 4, inn[i][1]]);
    });
    E.part('evalst', function (p) { // evaluation / test gate across the belt, back side
      p.box(0, 0, -11.2, 0.9, 9.6, 0.9); p.box(0, 0, -3.3, 0.9, 9.6, 0.9); p.box(0, 9.6, -7.25, 1.4, 1.4, 9.4);
      p.poly([[0.8, 11.6, -10], [0.8, 11.6, -4.5], [0.8, 15.4, -4.5], [0.8, 15.4, -10]]);
      p.width(1.3); p.line([[0.9, 13.4, -8.8], [0.9, 12.5, -7.8], [0.9, 14.7, -5.7]]);
    }, { w: 0.9 });
    E.part('harness', function (p) { // harness: the rail every agent is clipped to
      var r1 = p.ring(0, 0, 20, 8.2, 28), r2 = p.ring(0, 0, 18.2, 6.4, 28);
      p.line(r1.map(function (q) { return [q[0], 12.5, q[1]]; }), true); p.line(r2.map(function (q) { return [q[0], 12.5, q[1]]; }), true);
      p.width(0.5); for (var i = 0; i < 28; i += 2) p.seg([r1[i][0], 12.5, r1[i][1]], [r2[i][0], 12.5, r2[i][1]]);
      for (i = 1; i < 28; i += 3) { var x = (r1[i][0] + r2[i][0]) / 2, z = (r1[i][1] + r2[i][1]) / 2; p.seg([x, 12.5, z], [x, 9.4, z]); p.circle([x, 8.9, z], 0.5, 'xy', 8); }
      p.width(0.8); [[-19, 0], [19, 0], [0, -7.3], [0, 7.3]].forEach(function (q) { p.seg([q[0], 12.5, q[1]], [q[0], 19.5, q[1]]); });
    }, { w: 0.9 });
    E.part('table', function (p) { // design table: whiteboard, laptops
      p.box(0, 3, 0, 12, 0.5, 5.6);
      [[-5.4, -2.3], [5.4, -2.3], [-5.4, 2.3], [5.4, 2.3]].forEach(function (q) { p.seg([q[0], 0, q[1]], [q[0], 3, q[1]]); });
      p.poly([[-5.6, 5.4, -7.6], [5.6, 5.4, -7.6], [5.6, 12, -7.6], [-5.6, 12, -7.6]]);
      p.seg([-4.4, 0, -7.6], [-4.4, 5.4, -7.6]); p.seg([4.4, 0, -7.6], [4.4, 5.4, -7.6]);
      p.width(0.55); p.line([[-4.4, 10.4, -7.5], [0.6, 10.4, -7.5]]); p.line([[-4.4, 9, -7.5], [3.2, 9, -7.5]]); p.line([[-4.4, 7.6, -7.5], [2, 7.6, -7.5]]);
      p.circle([3.2, 7.2, -7.5], 0.9, 'xy', 8);
      p.width(0.7);
      [[-3.2, 1.3, 0], [3.2, 1.3, 0], [-3.2, -1.3, 1], [3.2, -1.3, 1]].forEach(function (q) { var s = q[2] ? -1 : 1; p.poly([[q[0] - 1, 3.55, q[1] - 0.7], [q[0] + 1, 3.55, q[1] - 0.7], [q[0] + 1, 3.55, q[1] + 0.7], [q[0] - 1, 3.55, q[1] + 0.7]], { fill: false }); p.poly([[q[0] - 1, 3.55, q[1] - 0.7 * s], [q[0] + 1, 3.55, q[1] - 0.7 * s], [q[0] + 1, 4.9, q[1] - 1.1 * s], [q[0] - 1, 4.9, q[1] - 1.1 * s]]); });
    }, { w: 0.9 });
    E.part('rack', function (p) {
      p.box(0, 0, 0, 5.2, 11, 4.2);
      p.width(0.5); for (var y = 1.6; y < 10.6; y += 1.6) { p.seg([-2.6, y, 2.15], [2.6, y, 2.15]); p.seg([-2.65, y, 2.1], [-2.65, y, -2.1]); }
    }, { w: 0.9 });
    E.part('monolith', function (p) { // the old application core
      p.box(0, 0, 0, 18, 17, 11);
      p.width(0.8); p.circle([-4.2, 12, 5.6], 2.6, 'xy', 14); p.circle([4.2, 12, 5.6], 2.6, 'xy', 14);
      p.width(0.5); p.circle([-4.2, 12, 5.6], 0.8, 'xy', 8); p.circle([4.2, 12, 5.6], 0.8, 'xy', 8);
      p.line([[-7.5, 7.6, 5.6], [7.5, 7.6, 5.6]]); p.line([[-7.5, 2, 5.6], [7.5, 2, 5.6], [7.5, 6.4, 5.6], [-7.5, 6.4, 5.6]], true);
      for (var x = -6; x <= 6; x += 2) p.seg([x, 2.8, 5.6], [x, 5.6, 5.6]);
      for (var y = 2.5; y < 16; y += 2.5) p.seg([-9.05, y, -4.5], [-9.05, y, 4.5]);
    }, { w: 1.2 });
    E.part('specdoc', function (p) { // the specification, upright like a signboard
      p.poly([[-4.6, 1.2, 0], [4.6, 1.2, 0], [4.6, 13.6, 0], [-4.6, 13.6, 0]]);
      p.seg([-3, 0, 0], [-3, 1.2, 0]); p.seg([3, 0, 0], [3, 1.2, 0]);
      p.width(1.2); p.seg([-3.4, 12, 0.15], [1.4, 12, 0.15]);
      p.width(0.55);
      for (var i = 0; i < 5; i++) { var y = 10 - i * 1.7; p.line([[-3.4, y - 0.45, 0.15], [-2.5, y - 0.45, 0.15], [-2.5, y + 0.45, 0.15], [-3.4, y + 0.45, 0.15]], true); p.seg([-1.8, y, 0.15], [3.4 - (i % 2) * 1.3, y, 0.15]); }
    });
    E.part('platform', function (p) { // business agentic platform, self-service counters
      p.box(0, 0, 0, 30, 1.4, 16);
      [-9, 0, 9].forEach(function (x) { p.box(x, 1.4, 2, 3, 5, 2.4); p.poly([[x - 1.9, 6.4, 2.6], [x + 1.9, 6.4, 2.6], [x + 1.9, 9.4, 1.6], [x - 1.9, 9.4, 1.6]]); });
      p.seg([-14, 1.4, -7], [-14, 13, -7]); p.seg([14, 1.4, -7], [14, 13, -7]); p.poly([[-14, 10.4, -7], [14, 10.4, -7], [14, 13.4, -7], [-14, 13.4, -7]]);
      p.width(0.6); p.seg([-11, 11.9, -6.9], [11, 11.9, -6.9]);
    });
    // small-business stations
    E.part('hub', function (p) { // the assistant everything connects to
      p.cyl(0, 0, 0, 2.2, 3, 6, { every: 1 }); p.prism(p.ring(0, 0, 5, 5, 6), 3, 1.6, { every: 1 });
      p.width(1.2); for (var i = 0; i < 4; i++) { var t = i / 4 * PI; p.seg([Math.cos(t) * 3.2, 4.65, Math.sin(t) * 3.2], [-Math.cos(t) * 3.2, 4.65, -Math.sin(t) * 3.2]); }
    });
    E.part('spokes', function (p) {
      [[-24, -13], [24, -13], [-24, 13], [24, 13]].forEach(function (q) {
        var L = Math.hypot(q[0], q[1]), ux = q[0] / L, uz = q[1] / L, nx = -uz * 0.7, nz = ux * 0.7;
        p.width(0.8); p.seg([ux * 6 + nx, 0.2, uz * 6 + nz], [q[0] - ux * 6 + nx, 0.2, q[1] - uz * 6 + nz]); p.seg([ux * 6 - nx, 0.2, uz * 6 - nz], [q[0] - ux * 6 - nx, 0.2, q[1] - uz * 6 - nz]);
        p.width(0.5); for (var k = 9; k < L - 7; k += 4) p.seg([ux * k + nx, 0.2, uz * k + nz], [ux * k - nx, 0.2, uz * k - nz]);
      });
    });
    E.part('ledger', function (p) { // accounting: an open ledger and coins
      p.box(0, 0, 0, 7, 3.4, 4.4);
      p.poly([[-3.2, 3.5, 1.6], [0, 3.9, 1.6], [0, 6.4, -1.6], [-3.2, 6, -1.6]]); p.poly([[0, 3.9, 1.6], [3.2, 3.5, 1.6], [3.2, 6, -1.6], [0, 6.4, -1.6]]);
      p.width(0.5); [0.25, 0.5, 0.75].forEach(function (k) { p.seg([-2.7, 3.6 + 2.5 * k, 1.6 - 3.2 * k], [-0.5, 3.9 + 2.5 * k, 1.6 - 3.2 * k]); p.seg([0.5, 3.9 + 2.5 * k, 1.6 - 3.2 * k], [2.7, 3.6 + 2.5 * k, 1.6 - 3.2 * k]); });
      p.width(1); p.cyl(5.6, 0, 1.4, 1.1, 2.6, 10); p.width(0.5); [0.65, 1.3, 1.95].forEach(function (y) { p.line(p.ring(5.6, 1.4, 1.1, 1.1, 10).map(function (q) { return [q[0], y, q[1]]; }), true); });
    });
    E.part('catalog', function (p) { // service catalogue: a shelf of offers
      p.box(0, 0, 0, 9, 9.6, 2.6);
      [3.2, 6.4].forEach(function (y) { p.seg([-4.5, y, 1.35], [4.5, y, 1.35]); });
      p.width(0.6); [[-3, 0], [-0.4, 0], [2.6, 0], [-2.4, 3.2], [1.2, 3.2], [-3, 6.4], [0, 6.4], [2.8, 6.4]].forEach(function (q) { p.line([[q[0] - 0.9, q[1] + 0.2, 1.4], [q[0] + 0.9, q[1] + 0.2, 1.4], [q[0] + 0.9, q[1] + 2.4, 1.4], [q[0] - 0.9, q[1] + 2.4, 1.4]], true); });
    });
    E.part('offer', function (p) { // an offer being edited: a document on an easel
      p.seg([-3, 0, 1.5], [-2.2, 10.6, -1.2]); p.seg([3, 0, 1.5], [2.2, 10.6, -1.2]); p.seg([0, 0, -3.4], [0, 10.4, -1.3]);
      p.poly([[-3.4, 2.6, 1], [3.4, 2.6, 1], [3.4, 10.6, -1], [-3.4, 10.6, -1]]);
      p.width(1.2); p.seg([-2.4, 9.3, -0.6], [1, 9.3, -0.6]);
      p.width(0.5); [7.8, 6.6, 5.4, 4.2].forEach(function (y, i) { var z = 1.06 - (y - 2.6) * 0.25; p.seg([-2.4, y, z], [2.4 - (i % 2), y, z]); });
      p.width(0.9); p.circle([2.1, 3.7, 0.85], 0.8, 'xy', 10);
    });
    E.part('mic', function (p) { // delivery: meetings turned into notes
      p.cyl(0, 0, 0, 1.6, 0.5, 10); p.seg([0, 0.5, 0], [0, 4.4, 0]); p.cyl(0, 4.4, 0, 0.9, 2.6, 8);
      p.poly([[2.2, 5.6, 0], [8.2, 5.6, 0], [8.2, 9.6, 0], [2.2, 9.6, 0]]); p.line([[3, 5.6, 0], [2.2, 4.3, 0], [4.2, 5.6, 0]]);
      p.poly([[-8.4, 8, 0], [-2.6, 8, 0], [-2.6, 11.6, 0], [-8.4, 11.6, 0]]); p.line([[-3.4, 8, 0], [-2.6, 6.8, 0], [-4.6, 8, 0]]);
      p.width(0.5); [8.6, 7.6, 6.6].forEach(function (y, i) { p.seg([3, y, 0.1], [7.4 - i, y, 0.1]); }); [10.6, 9.4].forEach(function (y, i) { p.seg([-7.6, y, 0.1], [-3.4 - i, y, 0.1]); });
    });
    // 2027: printer, 3D catalogue, product
    E.part('printer', function (p) {
      p.box(0, 0, 0, 12, 1, 12);
      p.noFill = true; p.box(0, 1, 0, 11, 13, 11, { base: false }); p.noFill = false;
      p.width(0.7); p.poly([[-4, 2, -4], [4, 2, -4], [4, 2, 4], [-4, 2, 4]]);
      p.seg([-5.5, 9.5, 0], [5.5, 9.5, 0]); p.box(0.6, 8.3, 0, 1.8, 1.6, 1.8); p.seg([0.6, 8.3, 0], [0.6, 7.4, 0]);
    });
    E.part('catalog3d', function (p) { // a catalogue of 3D models, as a wall of pigeonholes
      p.box(0, 0, 0, 19, 13.4, 3);
      p.seg([-9.5, 6.7, 1.5], [9.5, 6.7, 1.5]); [-3.17, 3.17].forEach(function (x) { p.seg([x, 0, 1.5], [x, 13.4, 1.5]); });
      p.width(0.6);
      var c = [[-6.3, 0.6], [0, 0.6], [6.3, 0.6], [-6.3, 7.3], [0, 7.3], [6.3, 7.3]];
      p.at(c[0][0], c[0][1], 1.9, 0.5, 1, function (q) { q.box(0, 0, 0, 2.6, 2.6, 2.6); });
      p.at(c[1][0], c[1][1], 1.9, 0, 1, function (q) { q.cyl(0, 0, 0, 1.5, 3.2, 10); });
      p.at(c[2][0], c[2][1], 1.9, 0.4, 1, function (q) { var b = [[-1.6, 0, -1.6], [1.6, 0, -1.6], [1.6, 0, 1.6], [-1.6, 0, 1.6]]; q.line(b, true); b.forEach(function (v) { q.seg(v, [0, 3.6, 0]); }); });
      p.at(c[3][0], c[3][1], 1.9, 0, 1, function (q) { q.prism(q.ring(0, 0, 1.7, 1.7, 6), 0, 2, { every: 1 }); });
      p.at(c[4][0], c[4][1] + 1.8, 1.9, 0, 1, function (q) { q.circle([0, 0, 0], 1.7, 'xy', 12); q.circle([0, 0, 0], 0.8, 'xy', 8); });
      p.at(c[5][0], c[5][1], 1.9, -0.4, 1, function (q) { q.box(0, 0, 0, 3, 0.8, 2.4); q.box(-1, 0.8, 0, 1, 2.6, 2.4); });
    });
    E.part('product', function (p) { // a small product: body, dome, three legs
      p.prism(p.ring(0, 0, 2.4, 2.4, 6), 2, 2, { every: 1, bottom: true }); p.cyl(0, 4, 0, 1.3, 1.2, 8);
      [0, 2, 4].forEach(function (i) { var t = i / 6 * TAU; p.seg([Math.cos(t) * 2.2, 2, Math.sin(t) * 2.2], [Math.cos(t) * 3.4, 0, Math.sin(t) * 3.4]); });
    }, { anim: function (o, t) { o.rotation.y += t * 0.5; } });
    E.part('pad', function (p) { p.fc = [0.955, 0.958, 0.972]; p.box(0, -1.2, 0, 50, 1.2, 36); }, { w: 1.3 });
    E.part('bench', function (p) { p.box(0, 3.4, 0, 30, 0.6, 12); [[-13.5, -5], [13.5, -5], [-13.5, 5], [13.5, 5]].forEach(function (q) { p.box(q[0], 0, q[1], 0.8, 3.4, 0.8); }); p.width(0.6); p.line([[-13.5, 1.2, 5], [13.5, 1.2, 5]]); });

    // ---------- services 2027: screens above, business entities in the middle, data stores below ----------
    E.part('semgraph', function (p) {
      SEM.screens.forEach(function (s, i) {
        p.at(s[0], s[1], s[2], 0, 1, function (q) {
          q.poly([[-6, -3.8, 0], [6, -3.8, 0], [6, 3.8, 0], [-6, 3.8, 0]]);
          q.width(0.55); q.seg([-6, 2.5, 0.1], [6, 2.5, 0.1]); q.circle([-5.1, 3.15, 0.1], 0.3, 'xy', 6); q.circle([-4.1, 3.15, 0.1], 0.3, 'xy', 6);
          if (i % 2 === 0) { q.line([[-5, 1.6, 0.1], [-1, 1.6, 0.1], [-1, -2.8, 0.1], [-5, -2.8, 0.1]], true); q.seg([0, 1.2, 0.1], [5, 1.2, 0.1]); q.seg([0, -0.2, 0.1], [4, -0.2, 0.1]); q.line([[0, -2.8, 0.1], [3, -2.8, 0.1], [3, -1.6, 0.1], [0, -1.6, 0.1]], true); }
          else { for (var r = 0; r < 4; r++) q.seg([-5, 1.4 - r * 1.3, 0.1], [5, 1.4 - r * 1.3, 0.1]); q.seg([-1.6, 1.4, 0.1], [-1.6, -2.5, 0.1]); q.seg([1.8, 1.4, 0.1], [1.8, -2.5, 0.1]); }
          q.width(1);
        });
      });
      function oct(c, r) { var a = [[c[0] + r, c[1], c[2]], [c[0], c[1], c[2] + r], [c[0] - r, c[1], c[2]], [c[0], c[1], c[2] - r]], t = [c[0], c[1] + r * 1.25, c[2]], b = [c[0], c[1] - r * 1.25, c[2]]; for (var i = 0; i < 4; i++) { var j = (i + 1) % 4; p.fill([a[i], a[j], t]); p.fill([a[j], a[i], b]); p.seg(a[i], a[j]); p.seg(a[i], t); p.seg(a[i], b); } }
      p.width(1.15); SEM.ent.forEach(function (c) { oct(c, 3.1); });
      p.width(0.9); SEM.data.forEach(function (c) { p.cyl(c[0], c[1] - 2, c[2], 3, 4, 14, { every: 7 }); p.width(0.5); [-0.7, 0.6].forEach(function (y) { p.line(p.ring(c[0], c[2], 3, 3, 14).slice(0, 8).map(function (q) { return [q[0], c[1] + y, q[1]]; })); }); p.width(0.9); });
      p.width(0.5);
      SEM.se.forEach(function (l) { var a = SEM.screens[l[0]], b = SEM.ent[l[1]]; p.seg([a[0], a[1] - 3.8, a[2]], [b[0], b[1] + 3.9, b[2]]); });
      SEM.ed.forEach(function (l) { var a = SEM.ent[l[0]], b = SEM.data[l[1]]; p.seg([a[0], a[1] - 3.9, a[2]], [b[0], b[1] + 2, b[2]]); });
      p.seg([SEM.ent[0][0] + 3.1, 17, 2], [SEM.ent[1][0] - 3.1, 18, 3]); p.seg([SEM.ent[1][0] + 3.1, 18, 3], [SEM.ent[2][0] - 3.1, 17, 2]);
    });

    // ---------- manufacturing 2027: an invented wing panel (skin, stringers, ribs, clip, fasteners) ----------
    var RIB = [[-10, 0], [10, 0], [10, 1], [8, 2.6], [4, 4.6], [-1, 5.4], [-5, 4.8], [-8, 3.4], [-10, 1.2]]; // [z, y]
    E.part('mp0', function (p) { // skin panel with rivet rows
      p.box(0, 0, 0, 26, 0.5, 22, { bottom: true });
      p.width(0.45); [-6, 0, 6].forEach(function (z) { for (var x = -11; x <= 11; x += 2.75) p.circle([x, 0.52, z], 0.28, 'xz', 6); });
    });
    E.part('mp1', function (p) { // three stringers
      [-6, 0, 6].forEach(function (z) { p.box(0, 0, z, 25, 0.45, 1.7, { bottom: true }); p.box(0, 0.45, z - 0.6, 25, 1.7, 0.45); });
    }, { w: 0.85 });
    E.pool('mr', 2, function (p) { // rib: an aerofoil-shaped plate with lightening holes
      [-0.25, 0.25].forEach(function (x) { var f = RIB.map(function (q) { return [x, q[1], q[0]]; }); p.poly(x < 0 ? f.slice().reverse() : f); });
      RIB.forEach(function (q) { p.seg([-0.25, q[1], q[0]], [0.25, q[1], q[0]]); });
      p.box(0, 0, 0, 1.7, 0.3, 20, { bottom: true });
      p.width(0.6); [[-5, 2.1, 1.25], [0, 2.5, 1.6], [5, 2.1, 1.2]].forEach(function (h) { p.circle([0.27, h[1], h[0]], h[2], 'yz', 12); p.circle([-0.27, h[1], h[0]], h[2], 'yz', 12); });
    }, { w: 0.9 });
    E.part('mp2', function (p) { p.box(0, 0, 0, 2.6, 0.4, 2.6, { bottom: true }); p.box(-1.1, 0.4, 0, 0.4, 2.4, 2.6); p.width(0.5); p.circle([0.4, 0.42, 0], 0.4, 'xz', 6); p.circle([-0.88, 1.6, 0], 0.4, 'yz', 6); }, { w: 0.85 }); // clip
    E.pool('mb', 2, function (p) { p.prism(p.ring(0, 0, 0.75, 0.75, 6), 1.7, 0.55, { every: 1 }); p.cyl(0, 0, 0, 0.32, 1.7, 6, { bottom: true }); }, { w: 0.85 }); // fasteners
    E.part('maxis', function (p) { p.wob = 0; p.width(0.45); for (var y = 1; y < 28; y += 2.4) { p.seg([-7, y, 0], [-7, y + 1.4, 0]); p.seg([7, y, 0], [7, y + 1.4, 0]); if (y < 12) { p.seg([-12, y, -9], [-12, y + 1.4, -9]); p.seg([12, y, 9], [12, y + 1.4, 9]); } } });
    E.part('mpage', function (p) { // the sheet of the manual: frame, section A-A, parts list, steps, title block
      p.fc = [1, 1, 1]; p.poly([[-34, 0, -24], [34, 0, -24], [34, 0, 24], [-34, 0, 24]]);
      var y = 0.06, L = function (a) { p.line(a.map(function (q) { return [q[0], y, q[1]]; })); }, Rc = function (x0, z0, x1, z1) { p.line([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], true); };
      p.width(0.6); Rc(-32.5, -22.5, 32.5, 22.5);
      p.width(0.45);
      // section A-A (top right): skin, stringers, rib profile
      L([[5, -9], [31, -9]]); L([[5, -9.6], [31, -9.6]]);
      [8.5, 18, 27.5].forEach(function (x) { L([[x - 1, -9.6], [x - 1, -11.4], [x - 0.5, -11.4], [x - 0.5, -10.1], [x + 1, -10.1], [x + 1, -9.6]]); });
      L(RIB.map(function (q) { return [18 + q[0] * 1.25, -11.6 - q[1] * 1.25]; }).concat([[18 - 12.5, -11.6]]));
      [[-5, 2.1, 1.25], [0, 2.5, 1.6], [5, 2.1, 1.2]].forEach(function (h) { p.circle([18 + h[0] * 1.25, y, -11.6 - h[1] * 1.25], h[2] * 1.2, 'xz', 10); });
      // parts list (right): five rows
      Rc(5, -5, 31, 10); [-2, 1, 4, 7].forEach(function (z) { L([[5, z], [31, z]]); }); L([[9.5, -5], [9.5, 10]]); L([[26, -5], [26, 10]]);
      for (var i = 0; i < 5; i++) { L([[11, -3.5 + i * 3], [20 + (i % 3) * 1.6, -3.5 + i * 3]]); L([[27.3, -3.5 + i * 3], [29.4, -3.5 + i * 3]]); }
      // steps (bottom left): four frames with arrows
      for (i = 0; i < 4; i++) { var x0 = -31 + i * 9.4; Rc(x0, 12.5, x0 + 7.4, 21); L([[x0 + 1.2, 18.5], [x0 + 6.2, 18.5]]); if (i > 0) [15.2, 17].slice(0, Math.min(2, i)).forEach(function (z) { L([[x0 + 1.4, z], [x0 + 6, z]]); }); if (i > 1) [2.6, 4.8].forEach(function (dx) { L([[x0 + dx, 18.5], [x0 + dx, 14.4]]); }); if (i > 2) p.circle([x0 + 3.7, y, 16.2], 0.55, 'xz', 8); if (i < 3) L([[x0 + 7.7, 16.8], [x0 + 9.1, 16.8]]); }
      // title block (bottom right)
      Rc(7.5, 14, 32.5, 22.5); L([[7.5, 17], [32.5, 17]]); L([[7.5, 19.8], [32.5, 19.8]]); L([[9, 21.2], [17.5, 21.2]]); L([[22.5, 21.2], [30.5, 21.2]]);
      // section marks A — A across the plan
      p.width(0.7); L([[-27.5, -15.5], [-27.5, -13.5]]); L([[1.5, -15.5], [1.5, -13.5]]);
    });
    E.part('arview', function (p) { // what the headset projects: a cone of view and a target ring
      p.wob = 0; p.width(0.6);
      [[-1.6, 1.6], [1.6, 1.6], [1.6, -1.6], [-1.6, -1.6]].forEach(function (q) { for (var k = 0.12; k < 1; k += 0.16) p.seg([q[0] * k, -9 * k, 11 * k + q[1] * k], [q[0] * (k + 0.08), -9 * (k + 0.08), 11 * (k + 0.08) + q[1] * (k + 0.08)]); });
      p.width(1.1); p.circle([0, -9, 11], 2.2, 'xz', 16); p.width(0.7); p.seg([-3.2, -9, 11], [-1.4, -9, 11]); p.seg([1.4, -9, 11], [3.2, -9, 11]); p.seg([0, -9, 7.8], [0, -9, 9.6]); p.seg([0, -9, 12.4], [0, -9, 14.2]);
    });

    // ---------- 2027: the line breaks, then two lanes realign ----------
    function lane(p, side) {
      p.fc = [0.955, 0.958, 0.972]; p.box(0, -1.6, 0, 128, 1.6, 30);
      p.fc = [1, 1, 1]; p.width(0.5); p.wob = 0;
      [-48, -16, 16, 48].forEach(function (x) { for (var z = 0; z < 3.4; z += 1.5) p.seg([x, 0.02, side * (15 - z)], [x, 0.02, side * (15 - z - 0.8)]); });
    }
    E.part('laneA', function (p) { lane(p, 1); }, { w: 1.3 });
    E.part('laneB', function (p) { lane(p, -1); }, { w: 1.3 });
    E.part('crack', function (p) { // the fracture between user experience and the SDLC
      var a = [], b = [], x, i = 0;
      for (x = -66; x <= 66; x += 5.5, i++) { var j = (i % 2 ? 1 : -1) * (1.2 + (i * 7 % 5) * 0.45); a.push([x, 0.1, -3.2 + j]); b.push([x + 1.6, 0.1, 3.4 + j * 0.8]); }
      p.width(1.2); p.line(a); p.line(b);
      p.width(0.5); for (i = 1; i < a.length - 1; i += 2) { p.seg(a[i], [a[i][0] + 1.5, 0.1, a[i][2] - 3.5]); p.seg(b[i], [b[i][0] - 1.2, 0.1, b[i][2] + 3.2]); }
    });
    E.part('links', function (p) { // interface bridges between the two lanes
      [-32, 0, 32].forEach(function (x) {
        p.poly([[x - 3.4, 0.2, -5.5], [x + 3.4, 0.2, -5.5], [x + 3.4, 0.2, 5.5], [x - 3.4, 0.2, 5.5]]);
        [[-3.4, -5.5], [3.4, -5.5], [-3.4, 5.5], [3.4, 5.5]].forEach(function (q) { p.seg([x + q[0], 0.2, q[1]], [x + q[0], 2.8, q[1]]); });
        p.line([[x - 3.4, 2.8, -5.5], [x - 3.4, 2.8, 5.5]]); p.line([[x + 3.4, 2.8, -5.5], [x + 3.4, 2.8, 5.5]]);
        p.width(0.6); p.line([[x - 1.2, 0.3, -3], [x, 0.3, -4.4], [x + 1.2, 0.3, -3]]); p.seg([x, 0.3, -4.4], [x, 0.3, 4.4]); p.line([[x - 1.2, 0.3, 3], [x, 0.3, 4.4], [x + 1.2, 0.3, 3]]); p.width(1);
      });
    });
    E.pool('ui', 4, function (p) { // a generated screen (A2UI / ui://)
      p.poly([[-3.4, 0, 0], [3.4, 0, 0], [3.4, 4.6, 0], [-3.4, 4.6, 0]]);
      p.width(0.5); p.seg([-3.4, 3.7, 0.1], [3.4, 3.7, 0.1]); p.line([[-2.7, 0.7, 0.1], [-0.4, 0.7, 0.1], [-0.4, 3, 0.1], [-2.7, 3, 0.1]], true); p.seg([0.3, 2.7, 0.1], [2.7, 2.7, 0.1]); p.seg([0.3, 1.8, 0.1], [2, 1.8, 0.1]); p.line([[0.3, 0.6, 0.1], [2.7, 0.6, 0.1], [2.7, 1.2, 0.1], [0.3, 1.2, 0.1]], true);
    }, { anim: function (o, t, p) { o.position.y += Math.sin(t * 1.3 + p.i) * 0.35; } });

    // ---------- people ----------
    function head(p, y) { p.prism(p.ring(0, 0, 0.82, 0.82, 8), y, 1.45, { every: 4, bottom: true }); }
    function standing(p, arms) {
      p.box(-0.5, 0, 0, 0.75, 3.1, 0.85); p.box(0.5, 0, 0, 0.75, 3.1, 0.85);
      p.box(0, 3.1, 0, 2.05, 2.5, 1.05); head(p, 5.9);
      if (arms === 'lean') { p.strut([-1.25, 5.3, 0.2], [-0.95, 4.0, 1.7], 0.5); p.strut([1.25, 5.3, 0.2], [0.95, 4.0, 1.7], 0.5); }
      else if (arms === 'fwd') { p.strut([-1.25, 5.3, 0.1], [-1.1, 4.3, 1.9], 0.5); p.strut([1.25, 5.3, 0.1], [1.1, 4.3, 1.9], 0.5); }
      else { p.strut([-1.3, 5.4, 0], [-1.45, 3.2, 0.15], 0.5); p.strut([1.3, 5.4, 0], [1.45, 3.2, 0.15], 0.5); }
    }
    E.pool('h', NH, function (p) { standing(p); }, { w: 0.8 });
    E.pool('hl', 1, function (p) { standing(p, 'lean'); }, { w: 0.9 });
    E.pool('hw', NW, function (p) { // walking
      p.strut([-0.5, 3.2, 0], [-0.5, 0.35, 1.2], 0.75, 0.85); p.strut([0.5, 3.2, 0], [0.5, 0.35, -1.1], 0.75, 0.85);
      p.box(0, 3.1, 0, 2.05, 2.5, 1.05); head(p, 5.9);
      p.strut([-1.3, 5.4, 0], [-1.4, 3.5, -1], 0.5); p.strut([1.3, 5.4, 0], [1.4, 3.5, 1], 0.5);
    }, { w: 0.8, anim: function (o, t, p) { o.position.y += Math.abs(Math.sin(t * 3 + p.i)) * 0.25; } });
    E.pool('hs', NS, function (p) { // seated, hands forward
      p.cyl(0, 0, -0.1, 0.95, 2.1, 8);
      p.strut([-0.5, 2.5, 0], [-0.5, 2.5, 1.7], 0.75, 0.8); p.strut([0.5, 2.5, 0], [0.5, 2.5, 1.7], 0.75, 0.8);
      p.strut([-0.5, 2.5, 1.7], [-0.5, 0.2, 1.8], 0.7, 0.75); p.strut([0.5, 2.5, 1.7], [0.5, 0.2, 1.8], 0.7, 0.75);
      p.box(0, 2.5, -0.1, 2.05, 2.4, 1.05); head(p, 5.2);
      p.strut([-1.25, 4.7, 0], [-0.9, 3.7, 1.9], 0.5); p.strut([1.25, 4.7, 0], [0.9, 3.7, 1.9], 0.5);
    }, { w: 0.8 });
    E.part('arworker', function (p) { standing(p, 'fwd'); p.box(0, 6.35, 0.75, 1.95, 0.8, 0.7); p.width(0.6); p.seg([-0.95, 6.75, 0.75], [-0.85, 6.75, -0.85]); p.seg([0.95, 6.75, 0.75], [0.85, 6.75, -0.85]); }, { w: 0.9 });

    // ---------- agents, boxes, desks ----------
    E.pool('r', NR, function (p) { // an agent: a small articulated arm, facing +z
      p.cyl(0, 0, 0, 1.6, 0.8, 10); p.cyl(0, 0.8, 0, 1, 1.3, 8);
      p.strut([0, 2.1, 0], [0, 6.2, -1.3], 0.85); p.strut([0, 6.2, -1.3], [0, 5.1, 3.1], 0.65);
      p.width(0.7); p.circle([0.46, 2.3, 0], 0.7, 'yz', 8); p.circle([0.36, 6.2, -1.3], 0.6, 'yz', 8);
      p.strut([-0.45, 5.1, 3.1], [-0.6, 4.2, 3.9], 0.28); p.strut([0.45, 5.1, 3.1], [0.6, 4.2, 3.9], 0.28);
    }, { w: 0.72, anim: function (o, t, p) { o.rotation.y += Math.sin(t * (0.9 + (p.i % 5) * 0.13) + p.i * 1.7) * 0.3; } });
    E.pool('b', NB, function (p) { p.box(0, 0, 0, 2.5, 2.5, 2.5, { bottom: true }); p.width(0.5); p.seg([0, 2.52, -1.25], [0, 2.52, 1.25]); }, { w: 0.75 });
    E.pool('d', ND, function (p) { // a business desk with a laptop (the user sits on the +z side)
      p.box(0, 2.6, 0, 6.2, 0.45, 3.2); [[-2.8, -1.3], [2.8, -1.3], [-2.8, 1.3], [2.8, 1.3]].forEach(function (q) { p.seg([q[0], 0, q[1]], [q[0], 2.6, q[1]]); });
      p.width(0.7); p.poly([[-1.2, 3.1, 0.9], [1.2, 3.1, 0.9], [1.2, 3.1, -0.5], [-1.2, 3.1, -0.5]], { fill: false }); p.poly([[-1.2, 3.1, -0.5], [1.2, 3.1, -0.5], [1.2, 4.7, -1], [-1.2, 4.7, -1]]);
    }, { w: 0.8 });
  }

  // ---------- views ----------
  function loop(cx, cz, s, ph, speed) { return function (t) { var a = (ph + t * (speed || 0.035)) * TAU; return [cx + Math.cos(a) * 19.2 * s, 4.05 * s, cz + Math.sin(a) * 7.2 * s]; }; }
  function onLoop(cx, cz, s, ph, r) { var a = ph * TAU; return [cx + Math.cos(a) * r[0] * s, cz + Math.sin(a) * r[1] * s]; }
  var face = function (x, z, tx, tz) { return Math.atan2(tx - x, tz - z); };
  var CAM = { t: [6, 16, 6], az: 21, el: 27, span: 110, fov: 14 };

  function states(id) {
    var st = {}, i;
    var m = /^([a-z]+?)(\d\d)?([bc])?$/.exec(id) || [], vis = m[2] ? m[1] : null, yr = +m[2] || 0, sub = m[3] || '';
    if (id === 'seg' || id === 'brk') { vis = null; yr = 27; }
    if (vis === 'y') vis = null;
    function put(k, x, y, z, e) { var s = { p: [x, y, z] }; if (e) for (var q in e) s[q] = e[q]; st[k] = s; return s; }
    function B(i, x, y, z, e) { return put('b' + i, x, y, z, e); }
    function belt(cx, cz, s, n, speed, from) { for (var k = 0; k < n; k++) st['b' + ((from || 0) + k)] = { pf: loop(cx, cz, s, k / n, speed), s: s }; }
    // people and agents placed around a conveyor, all facing the belt
    function around(pool, from, n, cx, cz, s, r, ph0, e) {
      for (var k = 0; k < n; k++) { var ph = ph0 + k / n, q = onLoop(cx, cz, s, ph, r), o = { r: face(q[0], q[1], cx + Math.cos(ph * TAU) * 19.2 * s, cz + Math.sin(ph * TAU) * 7.2 * s), s: (e && e.s) || s }; put(pool + (from + k), q[0], 0, q[1], o); }
    }
    // seats of the design table (table placed at x, z with yaw r and scale s)
    function seats(x, z, r, s, n, first, accent) {
      [[-3.2, 4.4, PI], [3.2, 4.4, PI], [-3.2, -4.2, 0], [3.2, -4.2, 0]].slice(0, n).forEach(function (q, k) {
        var c = Math.cos(r), sn = Math.sin(r);
        put('hs' + (first + k), x + (q[0] * c + q[1] * sn) * s, 0, z + (-q[0] * sn + q[1] * c) * s, { r: r + q[2], s: s, a: accent === k ? 1 : 0 });
      });
    }
    var cam = { t: CAM.t.slice(), az: CAM.az, el: CAM.el, span: CAM.span, fov: vis || id === 'seg' || id === 'brk' ? 24 : CAM.fov };
    var cx = CV[0], cz = CV[1];

    // ----- generic factory, four eras -----
    if (!vis && id !== 'seg' && id !== 'brk') {
      var k27 = yr === 27, s = k27 ? 0.6 : 1, ox = k27 ? -30 : 0, oz = k27 ? -14 : 0;
      var T = function (x, z) { return [ox + x * s, oz + z * s]; }, c;
      ['floor', 'walls', 'block', 'pipe', 'ramp', 'dock'].forEach(function (k) { put(k, ox, 0, oz, { s: s }); });
      c = T(cx, cz); put('conveyor', c[0], 0, c[1], { s: s });
      c = T(TB[0], TB[1]); put('table', c[0], 0, c[1], { r: TB[2], s: s }); seats(c[0], c[1], TB[2], s, 4, 0);
      c = T(14.5, -20); put('rack', c[0], 0, c[1], { s: s });
      // people walking in through the entrance
      [[-41, 31], [-45, 39], [-38, 46]].slice(0, yr === 22 ? 3 : 2).forEach(function (q, k) { c = T(q[0], q[1]); put('hw' + k, c[0], 0, c[1], { r: PI + 0.1 * k, s: s }); });
      c = T(8, 30); B(15, c[0], 2.4 * s, c[1], { s: s }); c = T(14, 38); put('h11', c[0], 0, c[1], { r: face(14, 38, 8, 30), s: s });
      c = T(cx, cz);
      if (yr === 22) {
        around('h', 0, 8, cx, cz, 1, [26.5, 14.2], 0.06);
        belt(cx, cz, 1, 4, 0.012); B(4, 58, 3.7, -5.5); B(5, 84, 0, -5.5);
      } else if (yr === 25) {
        [0.06, 0.2, 0.44, 0.8, 0.92].forEach(function (ph, k) { var q = onLoop(cx, cz, 1, ph, [26.5, 14.2]), a = onLoop(cx, cz, 1, ph + 0.045, [26, 13.8]), t = onLoop(cx, cz, 1, ph, [19.2, 7.2]), t2 = onLoop(cx, cz, 1, ph + 0.045, [19.2, 7.2]); put('h' + k, q[0], 0, q[1], { r: face(q[0], q[1], t[0], t[1]) }); put('r' + k, a[0], 0, a[1], { s: 0.6, r: face(a[0], a[1], t2[0], t2[1]) }); });
        // review: three people around a growing pile, at the test gate
        put('evalst', cx, 0, cz);
        [[5, -15], [9.5, -18.5], [14.5, -15.5]].forEach(function (q, k) { put('h' + (5 + k), q[0], 0, q[1], { r: face(q[0], q[1], 9.7, -13) }); });
        [[7, 0], [9.7, 0], [12.4, 0], [8.3, 2.5], [11, 2.5], [9.7, 5]].forEach(function (q, k) { B(5 + k, q[0], q[1], -13); });
        belt(cx, cz, 1, 5, 0.03); B(11, 58, 3.7, -5.5); B(12, 84, 0, -5.5);
        put('meter', 46, 0, 15, { s: 0.9 });
      } else {
        ['gallery', 'gateway', 'kgraph'].forEach(function (k) { put(k, ox, 0, oz, { s: s }); });
        ['evalst', 'harness'].forEach(function (k) { put(k, c[0], 0, c[1], { s: s }); });
        var q2 = T(46, 15); put('meter', q2[0], 0, q2[1], { s: 0.9 * s }); q2 = T(12, 17); put('nhi', q2[0], 0, q2[1], { s: s, r: -0.3 });
        around('r', 0, 8, c[0], c[1], s, [26, 13.8], 0.03);
        q2 = T(46, -16.6); put('hl0', q2[0], 13 * s, q2[1], { a: 1, s: s }); // the human who decides, leaning on the gallery rail
        belt(c[0], c[1], s, 8, 0.05);
        [[56, 4.1, -5.5], [68, 2.2, -5.5], [78, 0.6, -5.5], [86, 0, -4]].forEach(function (b, k) { q2 = T(b[0], b[2]); B(8 + k, q2[0], b[1] * s, q2[1], { s: s }); });
        if (k27) { // the factory gets a body: a physical cell next to it
          put('pad', 38, 0, 22); put('catalog3d', 24, 0, 10, { s: 1.05, r: 0.3 }); put('printer', 42, 0, 16, { s: 1.15 }); put('product', 42, 2.4, 16, { s: 0.75 });
          put('r8', 56, 0, 24, { s: 1.25, r: face(56, 24, 44, 18) }); put('arworker', 34, 0, 32, { r: face(34, 32, 42, 18), a: 0 }); put('arview', 34.5, 6.4, 31.2, { r: face(34, 32, 42, 18), s: [0.6, 0.33, 0.95] });
          put('h10', 20, 0, 30, { r: face(20, 30, 24, 10) });
          cam.t = [0, 15, 8]; cam.span = 108; cam.az = 16; cam.fov = 18;
        }
      }
    }

    // ----- small businesses -----
    if (vis === 'small') {
      put('floor', 0, 0, 2, { s: [0.56, 1, 0.56] });
      var stn = [['ledger', -24, -13, 0.5], ['catalog', 24, -13, -0.5], ['offer', -24, 13, 0.6], ['mic', 24, 13, -0.3]];
      cam.span = 62; cam.t = [0, 11, 0]; cam.az = 12; cam.el = 25;
      if (yr === 27) {
        put('catalog3d', -19, 0, -12, { s: 1.15, r: 0.3 }); put('printer', 2, 0, -4, { s: 1.3 }); put('product', 2, 3, -4, { s: 0.85 });
        put('bench', 21, 0, 12, { s: [0.5, 1, 0.6] }); put('r0', 14, 0, 4, { s: 1.2, r: face(14, 4, 21, 12) });
        B(0, 19, 4, 11, { s: 0.8 }); B(1, 23.5, 4, 13, { s: 0.8 });
        put('h0', -13, 0, 12, { a: 1, r: face(-13, 12, -19, -12) }); put('h1', 25, 0, 20, { r: face(25, 20, 21, 12) });
        put('hub', 24, 0, -14, { s: 0.8 });
      } else {
        stn.forEach(function (q) { put(q[0], q[1], 0, q[2], { r: q[3] }); });
        put('h0', -6, 0, 9, { a: 1, r: face(-6, 9, 0, 0) }); put('h1', 9, 0, -7, { r: face(9, -7, 24, -13) });
        if (yr === 26) {
          put('hub', 0, 0, 0); put('spokes', 0, 0, 0);
          stn.forEach(function (q, k) { put('r' + k, q[1] * 0.68, 0, q[2] * 0.68 + (q[2] > 0 ? -3.5 : 3.5), { s: 0.7, r: face(q[1] * 0.68, q[2] * 0.68, q[1], q[2]) }); });
          for (i = 0; i < 4; i++) (function (k) { var q = stn[k]; st['b' + k] = { s: 0.5, pf: function (t) { var u = (t * 0.22 + k * 0.25) % 1; return [q[1] * (0.25 + 0.5 * u), 0.3, q[2] * (0.25 + 0.5 * u)]; } }; })(i);
        } else { put('r0', -10, 0, 11.5, { s: 0.6, r: face(-10, 11.5, -6, 9) }); put('r1', 13, 0, -5, { s: 0.6, r: face(13, -5, 9, -7) }); }
      }
    }

    // ----- startups -----
    if (vis === 'startup') {
      var sx = 2, sz = -4, tx = -30, tz = 8, tr = 0.3;
      put('floor', 0, 0, 2, { s: [0.9, 1, 0.82] });
      put('conveyor', sx, 0, sz); put('table', tx, 0, tz, { r: tr });
      cam.span = 94; cam.t = [0, 13, 4]; cam.az = 12; cam.el = 26;
      if (yr === 25) {
        [0.1, 0.36, 0.62, 0.86].forEach(function (ph, k) { var q = onLoop(sx, sz, 1, ph, [26.5, 14.2]), a = onLoop(sx, sz, 1, ph + 0.05, [26, 13.8]), t = onLoop(sx, sz, 1, ph, [19.2, 7.2]); put('h' + (k + 2), q[0], 0, q[1], { r: face(q[0], q[1], t[0], t[1]) }); put('r' + k, a[0], 0, a[1], { s: 0.6, r: face(a[0], a[1], sx, sz) }); });
        seats(tx, tz, tr, 1, 2, 0, 0); belt(sx, sz, 1, 5, 0.03);
      } else {
        ['evalst', 'harness'].forEach(function (k) { put(k, sx, 0, sz); });
        around('r', 0, 10, sx, sz, 1, [26, 13.8], 0.02);
        seats(tx, tz, tr, 1, 3, 0, 0); belt(sx, sz, 1, 10, 0.075);
        if (yr === 26) { B(10, 34, 0, 16); B(11, 37.5, 0, 17); B(12, 35.6, 2.5, 16.4); B(13, 44, 0, 20); }
        else { put('ui0', 34, 3, 14, { r: 0.4 }); put('ui1', 43, 5, 19, { r: 0.3 }); put('ui2', 28, 7, 22, { r: 0.5 }); put('h2', 40, 0, 27, { r: face(40, 27, 43, 19) }); put('h3', 31, 0, 30, { r: face(31, 30, 28, 22) }); put('h4', 49, 0, 25, { r: face(49, 25, 43, 19) }); }
      }
    }

    // ----- service companies (banks, insurers) -----
    if (vis === 'svc') {
      cam.span = 88; cam.t = [2, 14, 0]; cam.az = 12; cam.el = 26;
      if (yr === 27) {
        put('semgraph', 0, 3, 0, { s: 1 }); put('monolith', 47, -4, -10, { s: 0.5, r: -0.5 });
        put('h0', -45, 0, 4, { a: 1, r: face(-45, 4, -19, 0) });
        // pulses: from screens down to entities, from entities down to data stores
        SEM.se.forEach(function (l, k) { var A = SEM.screens[l[0]], Bq = SEM.ent[l[1]]; st['b' + k] = { s: 0.42, pf: function (t) { var u = (t * 0.3 + k * 0.29) % 1; return [A[0] + (Bq[0] - A[0]) * u, 3 + A[1] - 3.8 + (Bq[1] + 3.9 - A[1] + 3.8) * u - 0.5, A[2] + (Bq[2] - A[2]) * u + 0.8]; } }; });
        SEM.ed.forEach(function (l, k) { var A = SEM.ent[l[0]], Bq = SEM.data[l[1]]; st['b' + (6 + k)] = { s: 0.42, pf: function (t) { var u = (t * 0.3 + k * 0.23 + 0.5) % 1; return [A[0] + (Bq[0] - A[0]) * u, 3 + A[1] - 3.9 + (Bq[1] + 2 - A[1] + 3.9) * u - 0.5, A[2] + (Bq[2] - A[2]) * u + 0.8]; } }; });
        cam.span = 60; cam.t = [3, 22, 0]; cam.el = 9; cam.az = 5;
      } else {
        put('floor', 2, 0, 0, { s: [0.96, 1, 0.86] });
        put('monolith', -42, 0, -20, { r: 0 });
        [[-27, -27], [-23, -18], [-29, -11], [-18, -28], [-14, -20], [-20, -9], [-38, -6], [-9, -28]].forEach(function (q, k) { B(k, q[0], 0, q[1], { s: 1.2 }); });
        for (i = 0; i < 6; i++) { var dx = -46 + i * 13.5; put('d' + i, dx, 0, 20); put('hs' + i, dx, 0, 23.6, { r: PI }); if (yr === 26 || i % 3 === 0) put('r' + i, dx + 5.4, 0, 22.5, { s: 0.52, r: face(dx + 5.4, 22.5, dx, 20) }); }
        put('conveyor', 36, 0, -12, { s: 0.72 });
        if (yr === 26) {
          ['evalst', 'harness'].forEach(function (k) { put(k, 36, 0, -12, { s: 0.72 }); });
          put('specdoc', 6, 0, -8, { r: 0.6, s: 1.25 }); put('h0', 11, 0, -2, { a: 1, r: face(11, -2, 6, -8) }); put('h7', 2, 0, -1, { r: face(2, -1, 6, -8) });
          around('r', 6, 4, 36, -12, 0.72, [26, 13.8], 0.07); belt(36, -12, 0.72, 5, 0.06, 8);
        } else {
          [0.1, 0.43, 0.76].forEach(function (ph, k) { var q = onLoop(36, -12, 0.72, ph, [27.5, 15.5]), a = onLoop(36, -12, 0.72, ph + 0.07, [26, 13.8]); put('h' + (7 + k), q[0], 0, q[1], { r: face(q[0], q[1], 36, -12) }); put('r' + (6 + k), a[0], 0, a[1], { s: 0.5, r: face(a[0], a[1], 36, -12) }); });
          put('h0', 10, 0, -4, { a: 1, r: face(10, -4, 36, -12) }); belt(36, -12, 0.72, 3, 0.025, 8);
        }
      }
    }

    // ----- manufacturers -----
    if (vis === 'mfg') {
      if (yr !== 27) {
        put('floor', -2, 0, 2, { s: [0.96, 1, 0.84] }); cam.span = 88; cam.t = [-2, 14, 2]; cam.az = 12; cam.el = 26;
        put('monolith', -30, 0, -20, { s: 1.1 }); put('conveyor', -30, 0, 2, { s: 0.5 });
        [[-45, 4], [-30, 10.5], [-15, 4]].forEach(function (q, k) { put('h' + (1 + k), q[0], 0, q[1], { r: face(q[0], q[1], -30, 2) }); });
        belt(-30, 2, 0.5, 3, 0.012);
        var sat = [[-50, 23], [-36, 27], [-22, 22], [-8, 27], [6, 21], [-2, 13], [16, 27]];
        sat.forEach(function (q, k) { if (yr === 26 || k < 4) { B(4 + k, q[0], 0, q[1], { s: 1.1, r: k * 0.5 }); if (k < 5) put('h' + (4 + k), q[0] + 3.8, 0, q[1] + 1.5, { r: face(q[0] + 3.8, q[1] + 1.5, q[0], q[1]) }); } });
        if (yr === 26) {
          put('platform', 34, 0, -8, { r: -0.12 });
          put('h0', 13, 0, -17, { a: 1, r: face(13, -17, 34, -8) }); put('h9', 17, 0, -23, { r: face(17, -23, 34, -8) });
          [25, 34, 43].forEach(function (x, k) { put('r' + k, x, 1.4, -8.6 - k * 1.1 + 1.1, { s: 0.7, r: 0 }); });
          put('h10', 27, 0, 6, { r: PI }); put('h11', 40, 0, 4.5, { r: PI });
        } else put('h0', 10, 0, -14, { a: 1, r: face(10, -14, -30, -20) });
      } else {
        // assembly manual of an invented wing panel
        var ribs = [-7, 7];
        if (!sub) { // 3D exploded view above the sheet
          put('mpage', 0, 0, 0); put('maxis', -13, 0, -3);
          put('mp0', -13, 3, -3); put('mp1', -13, 10.5, -3); ribs.forEach(function (x, k) { put('mr' + k, -13 + x, 17, -3); });
          put('mp2', -18.6, 24, -9); put('mb0', -20, 27, -3, { s: 1.6 }); put('mb1', -6, 27, -3, { s: 1.6 });
          cam.t = [-2, 18, 2]; cam.span = 78; cam.az = 26; cam.el = 22;
        } else if (sub === 'b') { // the same parts laid flat: the plan view of the 2D sheet
          put('mpage', 0, 0, 0);
          var f = function (k, x, z, s2) { put(k, x, 0.1, z, { s: [s2 || 1, 0.02, s2 || 1] }); };
          f('mp0', -13, -3); f('mp1', -13, -3); ribs.forEach(function (x, k) { f('mr' + k, -13 + x, -3); });
          f('mp2', -18.6, -9, 1.3); f('mb0', -20, -3, 1.5); f('mb1', -6, -3, 1.5);
          cam.t = [0, 0, -4]; cam.span = 86; cam.az = 0; cam.el = 89.5; cam.fov = 5;
        } else { // assisted assembly on the bench
          var q3 = 0.42, bx = 1, bz = 0.5;
          put('bench', 0, 0, 0); put('mpage', -9.5, 4.05, 0.5, { s: 0.11, r: 0.25 });
          put('mp0', bx, 4, bz, { s: q3 }); put('mp1', bx, 4.21, bz, { s: q3 }); ribs.forEach(function (x, k) { put('mr' + k, bx + x * q3, 5.1, bz, { s: q3 }); });
          put('mp2', bx - 5.6 * q3, 5.1, bz - 6 * q3, { s: q3 }); put('mb0', bx - 7 * q3, 4.6, bz, { s: 0.7 });
          st.mb1 = { s: 0.7, a: 1, pf: function (t) { return [bx + 7 * q3, 5.5 + 1.3 * (0.5 + 0.5 * Math.cos(t * 1.6)), bz]; } };
          put('arworker', bx + 7 * q3, 0, -8.2, { r: 0, a: 0 }); put('arview', bx + 7 * q3, 6.6, -7.3, { r: 0, s: [0.45, 0.1, 0.7] });
          put('r0', -12, 0, -6.5, { r: face(-12, -6.5, 0, 0), s: 0.9 });
          cam.t = [0.5, 5.2, 0]; cam.span = 23; cam.az = 24; cam.el = 22;
        }
      }
    }

    // ----- 2027: the line breaks (A2UI, ui://), then two segments realign -----
    if (id === 'seg' || id === 'brk') {
      var brk = id === 'brk';
      var LA = brk ? { x: -7, z: -24, r: 0.045 } : { x: 0, z: -19, r: 0 }, LB = brk ? { x: 9, z: 26, r: -0.055 } : { x: 0, z: 19, r: 0 };
      var on = function (L, k, lx, lz, e) { var c2 = Math.cos(L.r), s2 = Math.sin(L.r), o = put(k, L.x + lx * c2 + lz * s2, (e && e.y) || 0, L.z - lx * s2 + lz * c2, e); o.r = (o.r || 0) + L.r; return o; };
      on(LA, 'laneA', 0, 0); on(LB, 'laneB', 0, 0);
      if (brk) put('crack', 0, 0, 1); else put('links', 0, 0, 0);
      cam.t = [2, 11, 2]; cam.span = 104; cam.az = 12; cam.el = 30;
      // back lane: the SDLC, application cores, the factory and its harness
      on(LA, 'monolith', -46, -3, { s: 0.72 }); on(LA, 'rack', -27, -5, { s: 0.9 }); on(LA, 'conveyor', 2, 0, { s: 0.68 }); on(LA, 'harness', 2, 0, { s: 0.68 }); on(LA, 'evalst', 2, 0, { s: 0.68 });
      on(LA, 'specdoc', 36, -6, { s: 0.95, r: -0.2 });
      for (i = 0; i < 5; i++) { var g = onLoop(2, 0, 0.68, i / 5 + 0.05, [26, 13.8]); on(LA, 'r' + i, g[0], g[1], { s: 0.68, r: face(g[0], g[1], 2, 0) }); }
      for (i = 0; i < 5; i++) (function (k) { var fn = loop(2, 0, 0.68, k / 5, 0.05); st['b' + k] = { s: 0.68, pf: function (t) { var q = fn(t), c2 = Math.cos(LA.r), s2 = Math.sin(LA.r); return [LA.x + q[0] * c2 + q[2] * s2, q[1], LA.z - q[0] * s2 + q[2] * c2]; } }; })(i);
      on(LA, 'h1', 42, 3, { r: face(42, 3, 36, -6) }); on(LA, 'h2', 50, -2, { r: face(50, -2, 36, -6) });
      // front lane: user experience, self-managed business processes
      on(LB, 'hub', -40, 0, { s: 0.85 }); on(LB, 'ledger', -52, -6, { s: 0.8, r: 0.5 }); on(LB, 'offer', -29, 7, { s: 0.8, r: 0.3 });
      on(LB, 'd0', -10, -2); on(LB, 'd1', 4, -2); on(LB, 'hs0', -10, 1.6, { r: PI }); on(LB, 'hs1', 4, 1.6, { r: PI }); on(LB, 'r5', -4.5, 0.4, { s: 0.52, r: -1.2 }); on(LB, 'r6', 9.5, 0.4, { s: 0.52, r: -1.2 });
      on(LB, 'printer', 36, 2, { s: 0.85 }); on(LB, 'product', 36, 2, { s: 0.6, y: 2 }); on(LB, 'r7', 48, 3, { s: 0.9, r: -1 }); on(LB, 'h5', 26, 8, { r: 1.2 });
      if (brk) { // generated screens burst out of the gap; the human stands at the edge
        put('ui0', -34, 5, 2, { r: 0.5 }); put('ui1', -10, 9, -1, { r: -0.4 }); put('ui2', 16, 6, 3, { r: 0.3 }); put('ui3', 40, 10, 0, { r: -0.5 });
        on(LB, 'h0', 14, -11.5, { a: 1, r: PI });
      } else { // the screens become the bridges; the decision sits on the seam
        put('ui0', -32, 3.4, 0); put('ui1', 0, 3.4, 0); put('ui2', 32, 3.4, 0);
        put('h0', 16, 0, 0, { a: 1, r: 0.2 });
      }
    }
    return { parts: st, cam: cam };
  }

  window.UsineScene = { build: build, states: states, SEM: SEM };
})();
