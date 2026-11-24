// The drawings (parts), where each part stands in each view, the camera and the labels of each view.
// One flat world in stage-like coordinates (px at 1920 wide, y down). The infinity sign is centred at
// (960,600) with a = 620: knowledge lives in its left loop, processes in its right loop, the timeline of
// 2026 above it and the people below it. Views are camera framings of that single world.
(function () {
  'use strict';
  var THREE = window.THREE, TAU = Math.PI * 2;
  var CX = 960, CY = 600, A = 620;
  var EVENTS = window.KN_EVENTS;
  function rng(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return s / 2147483647; }; }
  function lem(t, a) { a = a || A; var s = Math.sin(t), c = Math.cos(t), d = 1 + s * s; return [CX + a * c / d, CY + a * s * c / d]; }
  // inside the right (side = 1) or left (side = -1) loop of a lemniscate of half-width a
  function inLobe(x, y, side, a) { var dx = (x - CX) * side, dy = y - CY, q = dx * dx + dy * dy; return dx > 6 && q * q < a * a * (dx * dx - dy * dy); }
  var V = function (x, y, z) { return [x, y, z || 0]; };

  // ---------- 2026 chart geometry (stage px; the chart sits 700 px above the sign) ----------
  var Y26 = -700, X0 = 460, X1 = 1780, BASE = 800, STEP = 58, AXIS = 880;
  var doy = function (iso) { return Math.round((Date.parse(iso + 'T00:00:00Z') - Date.parse('2026-01-01T00:00:00Z')) / 864e5); };
  var xDay = function (d) { return X0 + d * (X1 - X0) / 334; };
  var orgY = function (x) { var k = (x - X0) / (X1 - X0); return BASE - 150 * Math.pow(k, 1.7); };
  var RISERS = EVENTS.map(function (e, i) { return { id: e.id, x: xDay(doy(e.date)), y0: BASE - i * STEP, y1: BASE - (i + 1) * STEP }; });

  // ---------- BPMN geometry (fictional process) ----------
  var BP = { x0: 1165, x1: 1545, y0: 510, y1: 690, hx: 1217, ox: 1355, oy: 600 };
  var TW = 44, TH = 26;
  var TASKS = { t1: [1272, 540], t2: [1380, 540], t3: [1318, 600], t4: [1384, 600], t5: [1384, 660], t6: [1446, 660], t7: [1494, 540] };
  var DELEG = ['t1', 't3', 't4', 't5', 't7'], HUMAN = ['t2', 't6'];
  var SLOT = [1356, 601]; // the thumbnail of the field that the detailed BPMN shrinks into

  // ---------- field: 3000 process sheets in the right loop, concepts in the left loop ----------
  var N_PROC = 3000;
  var SEEDS = [[1120, 600], [1215, 545], [1225, 665], [1320, 480], [1335, 600], [1330, 725], [1440, 535], [1450, 670], [1525, 600]];
  var ZONES = [1, 5, 6];
  var FIELD = (function () {
    var r = rng(4242), pts = [], g = 8.8, x, y, row;
    for (;;) {
      pts = []; row = 0;
      for (y = CY - 230; y < CY + 230; y += g * 0.76, row++) for (x = CX + (row % 2 ? g / 2 : 0); x < CX + A; x += g) if (inLobe(x, y, 1, A - 16)) pts.push([x, y]);
      if (pts.length >= N_PROC) break; g -= 0.05;
    }
    while (pts.length > N_PROC) pts.splice(Math.floor(r() * pts.length), 1);
    var cl = pts.map(function (q) { var b = 0, bd = 1e9; SEEDS.forEach(function (s, i) { var d = (q[0] - s[0]) * (q[0] - s[0]) + (q[1] - s[1]) * (q[1] - s[1]); if (d < bd) { bd = d; b = i; } }); return b; });
    var cen = SEEDS.map(function () { return [0, 0, 0]; });
    pts.forEach(function (q, i) { var c = cen[cl[i]]; c[0] += q[0]; c[1] += q[1]; c[2]++; });
    cen = cen.map(function (c) { return [c[0] / c[2], c[1] / c[2]]; });
    pts = pts.map(function (q, i) { var c = cen[cl[i]]; return [c[0] + (q[0] - c[0]) * 0.9, c[1] + (q[1] - c[1]) * 0.9]; });
    var rad = cen.map(function (c, j) { var m = 0; pts.forEach(function (q, i) { if (cl[i] === j) m = Math.max(m, Math.hypot(q[0] - c[0], (q[1] - c[1]))); }); return m; });
    return { pts: pts, cl: cl, cen: cen, rad: rad };
  })();
  // the detailed BPMN is one sheet of the field: SLOT is that sheet, K the ratio between the two sizes
  SLOT = FIELD.pts.slice().sort(function (a, b) { return Math.hypot(a[0] - SLOT[0], a[1] - SLOT[1]) - Math.hypot(b[0] - SLOT[0], b[1] - SLOT[1]); })[0].slice();
  var K = 1 / 0.017;
  // The sheets around it, drawn as small swimlane diagrams, each a little different. They are seen only during the
  // zoom between the detailed BPMN and the field: the one process turns out to be one among thousands.
  var TILES = (function () {
    var r = rng(8128), out = [];
    FIELD.pts.forEach(function (q) {
      var dx = q[0] - SLOT[0], dy = q[1] - SLOT[1];
      if ((!dx && !dy) || Math.abs(dx) > 132 || Math.abs(dy) > 82) return;
      var nl = r() < 0.7 ? 3 : 2, n = r() < 0.55 ? 4 : 3, t = [], i;
      for (i = 0; i < n; i++) t.push({ l: Math.floor(r() * nl), ai: r() < 0.55 });
      var h = r() < 0.75 ? Math.floor(r() * n) : -1; if (h >= 0) t[h].ai = false;
      out.push({ x: dx * K, y: dy * K, nl: nl, t: t, h: h });
    });
    return out;
  })();
  var CONCEPTS = (function () {
    var r = rng(977), n = [], tries = 0;
    while (n.length < 62 && tries++ < 20000) {
      var x = CX - 20 - r() * (A - 30), y = CY - 215 + r() * 430;
      if (!inLobe(x, y, -1, A - 26)) continue;
      if (n.some(function (q) { return Math.hypot(q[0] - x, q[1] - y) < 38; })) continue;
      n.push([x, y, 3.2 + r() * 3.6]);
    }
    var e = [], seen = {};
    n.forEach(function (q, i) {
      n.map(function (o, j) { return [Math.hypot(o[0] - q[0], o[1] - q[1]), j]; }).sort(function (a, b) { return a[0] - b[0]; }).slice(1, 3).forEach(function (d) {
        var k = Math.min(i, d[1]) + '-' + Math.max(i, d[1]); if (!seen[k]) { seen[k] = 1; e.push([i, d[1]]); }
      });
    });
    // concepts closest to the crossing carry the links to the process clusters
    var near = n.map(function (q, i) { return [Math.hypot(q[0] - CX, q[1] - CY), i]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (d) { return d[1]; });
    return { n: n, e: e, near: near };
  })();

  // ---------- ontology (public aerospace vocabulary) ----------
  var ONTO = { aircraft: [600, 598, 14], subassembly: [512, 556, 10], assembly: [452, 612, 10], part: [520, 668, 10], wo: [696, 556, 10], nc: [752, 618, 10], supplier: [604, 688, 10], po: [690, 674, 10] };
  var OEDGES = [['aircraft', 'subassembly'], ['subassembly', 'assembly'], ['assembly', 'part'], ['aircraft', 'wo'], ['wo', 'assembly'], ['nc', 'wo'], ['nc', 'part'], ['supplier', 'part'], ['supplier', 'subassembly'], ['po', 'supplier'], ['po', 'part'], ['aircraft', 'nc']];
  var OO = [600, 600];
  // 'layers' view: the ontology (the subject, drawn larger) at GO, the processes on its left, the applications and
  // the data on its right, the product above (plan view of an aircraft) and the industrial chain below.
  var GO = [682.5, 620.2], OS = 1.05;
  var NL = function (k) { var n = ONTO[k]; return [GO[0] + (n[0] - OO[0]) * OS, GO[1] + (n[1] - OO[1]) * OS, n[2] * OS]; }; // a node of the ontology as placed in 'layers'
  var LP = [[422.5, NL('subassembly')[1]], [422.5, NL('assembly')[1]], [422.5, NL('part')[1]]], LA = [[905, 546], [977.5, 546], [1050, 546]], LD = [[905, 670], [977.5, 670], [1050, 670]];
  // In this view the sign is stretched so that its left loop holds the whole drawing (the crossing is off the stage, on the right).
  var LSIGN = { x: 1547.5, y: 637.5, s: [1300 / A, 0.9284, 1] };
  var LF = 1.25; // size of the process, application and data pictograms
  // 'roles' keeps one pictogram of each layer around the ontology, in the left loop: a process (RP), an application (RA), a data
  // store (RD) and the aircraft (RAC, at the scale RACS of its size in 'layers'). KEEP: which one of each row of 'layers' stays.
  var KEEP = 1, RF = 1.3, RP = [394, 612], RA = [810, 538], RD = [810, 666], RAC = [734, 484], RACS = 0.8;
  var LEAD = [960, 548]; // 'roles': the feet of the business lead, above the crossing of the sign
  // Aircraft in plan view, nose to the left. Points from brainstorm-produit/silhouette.svg (drawn from published overall
  // dimensions, 30 px per metre), centred, simplified; AC = centre and scale. Generic airliner: no name, no livery.
  var AC = [590, 507.5, 0.0902];
  var FUS = [[-523, 0], [-519, -9], [-506, -20], [-488, -30], [-470, -37], [-420, -49], [-367, -52], [256, -52], [314, -46], [379, -36], [449, -21], [524, -3]];
  var WING = [[[-148, 52], [60, 509], [107, 509], [14, 189], [32, 52]], [[60, 509], [129, 527], [143, 527], [107, 509], [60, 509]], [[9, 60], [-7, 189], [84, 498]], [[-126, 72], [65, 489]]];
  var ENGINE = [[[-139, 135], [-178, 131], [-214, 133], [-223, 137], [-223, 193], [-214, 197], [-178, 199], [-139, 195], [-103, 186]], [[-193, 131], [-193, 199]]];
  var HSTAB = [[[353, 41], [464, 185], [500, 185], [458, 20]], [[440, 27], [483, 180]]];
  var FIN = [[290, 0], [347, -5], [476, -2], [482, 0], [476, 2], [347, 5]];
  var acP = function (q, side) { return [AC[0] + q[0] * AC[2], AC[1] + q[1] * (side || 1) * AC[2]]; };
  // The industrial chain: one supplier, then three blocks (pre-assembly line, final assembly line, tests and delivery).
  var CHY = 748, CSUP = [577.5, CHY], CH = [[672.5, CHY], [777.5, CHY], [882.5, CHY]], CHW = 27, CHH = 12.5, CJOIN = 1; // CJOIN: the block where the wing is joined

  // ---------- people / scenarios geometry ----------
  var PS = 0.9, SP = 72, ROW2 = 170;            // person scale, spacing, second row offset
  var GA = [484, 1225], GB = [1436, 1225], GC = [960, 1085], GM = [960, 1225]; // GM: scenario B once it is alone, at the centre // group origin = first-row feet line, centre x
  var slot = function (i) { return [(i % 10 - 4.5) * SP, i < 10 ? 0 : ROW2]; };
  // scenario A. Step 1 (AI agents): 3 of 10 white-collar positions are removed, no blue-collar one. A is shown in 'scen' only:
  // the walk then keeps B alone ('scenb'), and the robots of step 2 arrive in B ('robots'). GONE2 and the parts of A's step 2
  // (pAghost2, agAtake2, agAb, rbA) are no longer placed by any view; they are kept for the 3D scene, which reads them.
  var GONE1 = [7, 8, 9], GONE2 = [18, 19];
  // who works with an AI agent (same pattern in A and B): about 3 in 4 white collars from step 1, 1 in 2 blue collars from step 2
  var AIW = [0, 1, 3, 4, 6, 7, 8, 9], AIB = [10, 12, 14, 16, 18];
  var PLY = [1568, 1626, 1684], RBY = 1530, NRB = 6, RSP = 84, PUP = -116;

  // ---------- 'collab' view: two white collars of two teams, each with an agent, under one process (right loop) ----------
  // CW: the pool (two lanes: quality, engineering); CT: its four tasks; CG: the policy gate on the way to the application CAP
  // (the MES, where the agent writes the work order); CJ: the trace; CPA / CPB: the two people (feet), CS their scale.
  var CW = { x0: 1085, x1: 1450, y0: 500, y1: 606, hx: 1145, l1: 526.5, l2: 579.5 }, CTW = 58, CTH = 26;
  var CT = { q1: [1205, CW.l1], e1: [1271, CW.l2], e2: [1343, CW.l2], e3: [1415, CW.l2] };
  var CG = [1481, CW.l2], CAP = [1535, CW.l2], CJ = [1481, 692], CAF = 1.25;
  var CPA = [CT.q1[0], 744], CPB = [CT.e2[0], 744], CS = 0.52, CHEST = 702, CAGA = [CPA[0] - 43, CHEST], CAGB = [CPB[0] + 43, CHEST], CAGS = 0.6;

  // ============================ drawing helpers ============================
  function origin(p, o) { p.m.multiply(new THREE.Matrix4().makeTranslation(-o[0], -o[1], 0)); }
  function big(p) { p.wob = 0.9; p.sub = 22; }
  function rect(p, x0, y0, x1, y1, o) { return p.poly([V(x0, y0), V(x1, y0), V(x1, y1), V(x0, y1)], o); }
  function rrect(p, x0, y0, x1, y1, c, o) { return p.poly([V(x0 + c, y0), V(x1 - c, y0), V(x1, y0 + c), V(x1, y1 - c), V(x1 - c, y1), V(x0 + c, y1), V(x0, y1 - c), V(x0, y0 + c)], o); }
  function circ(p, x, y, r, n, fill) { return p.circle([x, y, 0], r, 'xy', n || 14, fill); }
  function disc(p, x, y, r, accent) { var w = p.w; p.width(r / 3.4 / (accent ? 1.25 : 1)); p.circle([x, y, 0], r / 2, 'xy', 24); p.width(w); } // (the engine draws accent parts 1.25x wider) // a filled dot made of one thick ring
  function sparkle(p, x, y, r, o) { var q = r * 0.3; return p.poly([V(x, y - r), V(x + q, y - q), V(x + r, y), V(x + q, y + q), V(x, y + r), V(x - q, y + q), V(x - r, y), V(x - q, y - q)], o); }
  function arrow(p, pts, h) { p.line(pts.map(function (q) { return V(q[0], q[1]); })); var a = pts[pts.length - 2], b = pts[pts.length - 1], d = Math.atan2(b[1] - a[1], b[0] - a[0]); h = h || 4;
    p.line([V(b[0] - Math.cos(d - 0.45) * h, b[1] - Math.sin(d - 0.45) * h), V(b[0], b[1]), V(b[0] - Math.cos(d + 0.45) * h, b[1] - Math.sin(d + 0.45) * h)]); }
  function dashed(p, pts, closed, dash, gap) {
    var q = pts.slice(); if (closed) q.push(pts[0]); dash = dash || 5; gap = gap || 4; var left = dash, on = true;
    for (var i = 0; i + 1 < q.length; i++) {
      var a = q[i], b = q[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = 0;
      if (L < 1e-6) continue;
      while (t < L - 1e-9) { var e = Math.min(L, t + left);
        if (on) p.seg(V(a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L), V(a[0] + (b[0] - a[0]) * e / L, a[1] + (b[1] - a[1]) * e / L));
        left -= e - t; t = e; if (left < 1e-9) { on = !on; left = on ? dash : gap; } }
    }
  }
  function ring(x, y, rx, ry, n, rot) { var a = []; for (var i = 0; i < n; i++) { var t = i / n * TAU, u = Math.cos(t) * rx, v = Math.sin(t) * ry, c = Math.cos(rot || 0), s = Math.sin(rot || 0); a.push([x + u * c - v * s, y + u * s + v * c]); } return a; }
  var P2 = function (a) { return a.map(function (q) { return V(q[0], q[1]); }); };

  // ---- people: local origin at the feet, 150 high before scaling; drawn facing us ----
  // Layers: each later element sits a little closer to the viewer, so its white fill hides what is behind it
  // and every outline stays whole (legs < arms < torso < head < helmet / tool).
  function Z(p, z, fn) { p.stack.push(p.m.clone()); p.m.multiply(new THREE.Matrix4().makeTranslation(0, 0, z)); fn(); p.m = p.stack.pop(); }
  function legs(p, jeans) {
    [-1, 1].forEach(function (s) {
      p.poly(P2([[s * 20, -62], [s * 1, -62], [s * 3, -5], [s * 17, -5]]));
      Z(p, 0.6, function () { p.poly(P2(jeans ? [[s * 19, -7], [s * 1, -7], [s * 0, 0], [s * 24, 0], [s * 23, -4]] : [[s * 18, -5], [s * 2, -5], [s * 1, 0], [s * 23, 0]])); });
    });
    if (jeans) { var w = p.w; p.width(w * 0.55);
      [-1, 1].forEach(function (s) { p.line(P2([[s * 18, -56], [s * 14, -50], [s * 8, -48]])); p.line(P2([[s * 15.5, -46], [s * 14, -9]])); p.line(P2([[s * 3.2, -13], [s * 16.6, -13]])); });
      p.width(w); }
  }
  function arm(p, s) { p.poly(P2([[s * 22, -116], [s * 32, -110], [s * 31, -66], [s * 23.5, -66]])); Z(p, 0.6, function () { circ(p, s * 27.5, -61, 4.4, 10, true); }); }
  function whiteCollar(p) {
    legs(p, false);
    Z(p, 1.5, function () { arm(p, -1); arm(p, 1); });
    Z(p, 3, function () {
      p.poly(P2([[-24, -117], [24, -117], [20.5, -58], [-20.5, -58]]));
      var w = p.w; p.width(w * 0.6); p.line(P2([[-9, -116], [0, -99], [9, -116]])); p.line(P2([[0, -99], [0, -60]]));
      p.width(w * 2.6); p.seg(V(0, -108), V(0, -84)); p.width(w * 1.5); p.line(P2([[-2.4, -111], [2.4, -111]])); p.width(w); // the tie
    });
    Z(p, 4.5, function () { circ(p, 0, -134, 13, 16, true); });
  }
  function blueCollar(p) {
    legs(p, true);
    Z(p, 1.5, function () { arm(p, -1); arm(p, 1); });
    Z(p, 3, function () {
      p.poly(P2([[-24, -117], [24, -117], [20.5, -58], [-20.5, -58]]));
      var w = p.w; p.width(w * 0.6); p.line(P2([[-21.6, -92], [21.6, -92]])); p.line(P2([[-21, -84], [21, -84]])); p.line(P2([[-7, -116], [0, -110], [7, -116]])); p.width(w);
    });
    Z(p, 4.5, function () { circ(p, 0, -132, 13, 16, true); });
    Z(p, 6, function () { // helmet, and the torque wrench held upright against the shoulder (inside the person's own width)
      var w = p.w, dome = []; for (var i = 0; i <= 10; i++) { var t = Math.PI * (1 - i / 10); dome.push([Math.cos(t) * 15.5, -136 - Math.sin(t) * 16]); }
      p.poly(P2(dome), { stroke: false }); p.line(P2(dome)); p.width(w * 1.5); p.line(P2([[-19, -136], [19, -136]])); p.width(w);
      p.width(w * 2.1); p.line(P2([[28, -58], [29.5, -103]])); p.width(w); circ(p, 29.7, -109, 6, 10, true); p.width(w * 0.6); circ(p, 29.7, -109, 2.3, 6); p.width(w);
    });
  }
  function ghost(p, blue) { // the same silhouette in dashes: an absence, drawn with the same care
    p.noFill = true;
    dashed(p, [[-24, -117], [24, -117], [31, -109], [30, -62], [21, -60], [17, -3], [22, 0], [2, 0], [0, -56], [-2, 0], [-22, 0], [-17, -3], [-21, -60], [-30, -62], [-31, -109]], true, 5.5, 4.5);
    dashed(p, ring(0, blue ? -132 : -134, 13, 13, 14), true, 5, 4);
    if (blue) dashed(p, [[-20, -137], [-15, -146], [0, -153], [15, -146], [20, -137]], false, 5, 4); else dashed(p, [[0, -110], [0, -84]], false, 5, 4);
    p.noFill = false;
  }
  function robot(p) {
    [-1, 1].forEach(function (s) { rect(p, s * 16, -52, s * 4, -6); p.poly(P2([[s * 19, -6], [s * 2, -6], [s * 2, 0], [s * 22, 0]])); });
    [-1, 1].forEach(function (s) { p.line(P2([[s * 22, -98], [s * 31, -78], [s * 28, -56]])); circ(p, s * 22, -98, 4.5, 8, true); circ(p, s * 31, -78, 3.6, 8, true);
      p.line(P2([[s * 24, -56], [s * 25, -49]])); p.line(P2([[s * 32, -56], [s * 31, -49]])); p.line(P2([[s * 24, -56], [s * 32, -56]])); });
    Z(p, 2, function () {
      rrect(p, -19, -106, 19, -52, 4); rect(p, -5, -112, 5, -106);
      rrect(p, -13, -134, 13, -112, 3); var w = p.w; p.width(w * 0.6); p.line(P2([[-8, -124], [8, -124]])); circ(p, -5, -124, 1.6, 6); circ(p, 5, -124, 1.6, 6);
      p.width(w); p.line(P2([[0, -134], [0, -144]])); circ(p, 0, -147, 3, 8, true);
      p.width(w * 0.8); sparkle(p, 0, -80, 10); p.width(w);
    });
  }
  function plane(p) { // side view, nose to the right, about 150 x 56
    p.poly(P2([[-12, 3], [-36, 25], [-22, 25], [16, 3]]));                                           // wing
    rrect(p, -20, 13, 4, 22, 3);                                                                     // engine
    p.poly(P2([[-70, -8], [-79, -32], [-64, -32], [-48, -10]]));                                     // fin
    p.poly(P2([[-74, -7], [-58, -10], [40, -10], [58, -7], [70, -1], [72, 3], [60, 8], [40, 10], [-46, 10], [-66, 2]]));
    var w = p.w; p.width(w * 0.55); p.line(P2([[52, -6], [60, -3], [52, -2], [52, -6]])); dashed(p, [[-44, -3], [44, -3]], false, 3, 3.4); p.line(P2([[-66, 1], [-80, 4], [-68, 5]])); p.width(w);
  }

  // ============================ parts ============================
  var ENG = null;
  function build(E) {
    ENG = E; E.count = { processes: FIELD.pts.length, concepts: CONCEPTS.n.length };
    // ---- the sign ----
    E.part('inf', function (p) { origin(p, [CX, CY]); p.wob = 0; var a = []; for (var i = 0; i < 200; i++) a.push(P2([lem(i / 200 * TAU)])[0]); p.line(a, true); }, { bg: true });
    E.part('dot', function (p) { origin(p, [CX, CY]); p.wob = 0; disc(p, CX, CY, 9, true); });
    for (var m = 0; m < 6; m++) E.part('mv' + m, function (p) { p.wob = 0; disc(p, 0, 0, 5); });

    // ---- 2026: axis, the staircase of capabilities, the lagging curve of organizations ----
    E.part('axis26', function (p) { big(p);
      p.line(P2([[X0 - 30, AXIS + Y26], [X1 + 30, AXIS + Y26]]));
      p.width(0.6); for (var mth = 0; mth < 12; mth++) { var x = xDay(doy('2026-' + (mth < 9 ? '0' : '') + (mth + 1) + '-01')); p.seg(V(x, AXIS + Y26), V(x, AXIS + (mth % 3 ? 9 : 16) + Y26)); }
    }, { bg: true });
    E.part('stairs', function (p) { big(p);
      var a = [[X0, BASE + Y26]]; RISERS.forEach(function (r) { a.push([r.x, r.y0 + Y26], [r.x, r.y1 + Y26]); }); a.push([X1, BASE - RISERS.length * STEP + Y26]);
      p.width(1.25); p.line(P2(a)); p.width(0.8);
      RISERS.forEach(function (r) { circ(p, r.x, r.y1 + Y26, 7, 12, true); p.width(0.45); dashed(p, [[r.x, r.y0 + Y26 + 6], [r.x, AXIS + Y26]], false, 4, 7); p.width(0.8); });
    }, { bg: true });
    E.part('orgcurve', function (p) { big(p); var a = []; for (var x = X0; x <= X1; x += 30) a.push([x, orgY(x) + Y26]); p.width(1.25); dashed(p, a, false, 16, 9); }, { bg: true });
    E.part('gap', function (p) { big(p); var x = 1742, y0 = orgY(x) + Y26 - 10, y1 = BASE - RISERS.length * STEP + Y26 + 10;
      p.line(P2([[x, y0], [x, y1]])); p.line(P2([[x - 9, y1 + 12], [x, y1], [x + 9, y1 + 12]])); p.line(P2([[x - 9, y0 - 12], [x, y0], [x + 9, y0 - 12]])); }, { bg: true });

    // ---- one fictional BPMN: pool, three lanes, events, gateways, tasks, sequence flows ----
    E.part('bpmn', function (p) { origin(p, [BP.ox, BP.oy]);
      p.width(0.85); rect(p, BP.x0, BP.y0, BP.x1, BP.y1); p.seg(V(BP.hx, BP.y0), V(BP.hx, BP.y1));
      p.width(0.5); p.seg(V(BP.x0, 570), V(BP.x1, 570)); p.seg(V(BP.x0, 630), V(BP.x1, 630));
      p.width(0.55);
      var T = TASKS, hw = TW / 2, hh = TH / 2;
      arrow(p, [[1239, 540], [T.t1[0] - hw, 540]]); arrow(p, [[T.t1[0] + hw, 540], [1308, 540]]);        // start -> record -> gateway
      arrow(p, [[1328, 540], [T.t2[0] - hw, 540]]); arrow(p, [[T.t2[0] + hw, 540], [T.t7[0] - hw, 540]]); // gateway -> rework -> update
      arrow(p, [[1318, 550], [1318, T.t3[1] - hh]]); arrow(p, [[T.t3[0] + hw, 600], [T.t4[0] - hw, 600]]); // gateway -> triage -> draft concession
      arrow(p, [[T.t4[0], 600 + hh], [T.t5[0], 660 - hh]]); arrow(p, [[T.t5[0] + hw, 660], [T.t6[0] - hw, 660]]); // -> analyse -> decide
      arrow(p, [[T.t6[0], 660 - hh], [T.t6[0], 610]]); arrow(p, [[1456, 600], [T.t7[0], 600], [T.t7[0], 540 + hh]]); // decide -> gateway -> update
      arrow(p, [[T.t7[0] + hw, 540], [1525, 540]]);
      p.width(0.7); circ(p, 1232, 540, 7, 14, true);                                                      // start event
      p.width(1.5); circ(p, 1533, 540, 6.4, 14, true);                                                    // end event (thick)
      p.width(0.7);
      [[1318, 540], [1446, 600]].forEach(function (g) { p.poly(P2([[g[0], g[1] - 10], [g[0] + 10, g[1]], [g[0], g[1] + 10], [g[0] - 10, g[1]]])); p.width(0.5); p.seg(V(g[0] - 3.4, g[1] - 3.4), V(g[0] + 3.4, g[1] + 3.4)); p.seg(V(g[0] - 3.4, g[1] + 3.4), V(g[0] + 3.4, g[1] - 3.4)); p.width(0.7); });
      Object.keys(T).forEach(function (k) { rrect(p, T[k][0] - hw, T[k][1] - hh, T[k][0] + hw, T[k][1] + hh, 3); });
    }, { w: 1, nolag: true });
    E.part('marks', function (p) { origin(p, [BP.ox, BP.oy]); p.width(0.6); DELEG.forEach(function (k) { sparkle(p, TASKS[k][0] - TW / 2 + 1, TASKS[k][1] - TH / 2 + 1, 6.2); }); }, { grow: 0.999, nolag: true });
    E.part('humans', function (p) { origin(p, [BP.ox, BP.oy]); p.noFill = true;
      HUMAN.forEach(function (k) { var x = TASKS[k][0], y = TASKS[k][1]; if (k === 't6') { p.width(1.25); rrect(p, x - TW / 2 - 2, y - TH / 2 - 2, x + TW / 2 + 2, y + TH / 2 + 2, 4); }
        p.width(0.6); var ux = x - TW / 2 + 1.5, uy = y - TH / 2 + 0.5; p.noFill = false; // the person mark in front of the frame, its paper fill over it
        Z(p, 1.5, function () { p.poly(P2([[ux - 4.6, uy + 5.2], [ux - 2.6, uy + 0.6], [ux + 2.6, uy + 0.6], [ux + 4.6, uy + 5.2]])); Z(p, 0.5, function () { circ(p, ux, uy - 2, 2.9, 10, true); }); }); p.noFill = true; });
    }, { nolag: true });
    E.part('ai', function (p) { p.width(0.8); circ(p, 0, 0, 17, 20, true); p.width(0.7); sparkle(p, 0, 0, 11); p.width(0.5); sparkle(p, 10.5, -10.5, 3.6); });
    E.part('docs', function (p) { p.width(0.6);
      [[1066, 582, -0.22], [1076, 603, 0.1], [1062, 624, 0.3]].forEach(function (d) { p.at2(d[0], d[1], d[2], 1, function (g) { rect(g, -9, -11, 9, 11); g.width(0.4); [-6, -2, 2, 6].forEach(function (y, i) { g.seg(V(-6, y), V(i === 3 ? 1 : 6, y)); }); g.width(0.6); }); });
    });
    E.part('aiflow', function (p) { p.width(0.6); arrow(p, [[1089, 600], [1098, 600]], 3.4); arrow(p, [[1139, 600], [1161, 600]], 3.4); });

    // ---- the field: 3000 sheets, the concepts, the links through the crossing ----
    E.part('procs', function (p) { origin(p, SLOT); p.wob = 0; p.noFill = true; p.width(0.34);
      FIELD.pts.forEach(function (q) { var x = q[0] - 3.2, y = q[1] - 2.2; p.line([V(x, y), V(x + 6.4, y), V(x + 6.4, y + 4.4), V(x, y + 4.4)], true); p.seg(V(x + 1.5, y), V(x + 1.5, y + 4.4)); p.seg(V(x + 2.6, y + 2.2), V(x + 5.4, y + 2.2)); });
    }, { bg: true, nolag: true });
    // tiles: one sheet = 6.4 x 4.4 in the field = 376 x 259 here (same proportions as the sheets of 'procs')
    var TCOL = [-90, -20, 50, 120], THW = 28, THH = 19, laneY = function (t, l) { return t.nl === 3 ? (l - 1) * 86 : (l - 0.5) * 130; };
    E.part('tiles', function (p) { p.wob = 0; p.noFill = true;
      TILES.forEach(function (t) { p.at2(t.x, t.y, 0, 1, function (g) {
        g.width(0.6); g.line(P2([[-188, -129.5], [188, -129.5], [188, 129.5], [-188, 129.5]]), true); g.seg(V(-140, -129.5), V(-140, 129.5));
        g.width(0.36); if (t.nl === 3) { g.seg(V(-188, -43), V(188, -43)); g.seg(V(-188, 43), V(188, 43)); } else g.seg(V(-188, 0), V(188, 0));
        g.width(0.5);
        var y0 = laneY(t, t.t[0].l); circ(g, -120, y0, 7, 8); arrow(g, [[-113, y0], [TCOL[0] - THW, y0]], 7);
        t.t.forEach(function (k, i) {
          var x = TCOL[i], y = laneY(t, k.l);
          g.line(P2([[x - THW, y - THH], [x + THW, y - THH], [x + THW, y + THH], [x - THW, y + THH]]), true);
          if (k.ai) sparkle(g, x - THW + 1, y - THH + 1, 9);
          if (i + 1 < t.t.length) { var y2 = laneY(t, t.t[i + 1].l), x2 = TCOL[i + 1] - THW, mx = x + THW + 8;
            arrow(g, y2 === y ? [[x + THW, y], [x2, y]] : [[x + THW, y], [mx, y], [mx, y2], [x2, y2]], 7); }
          else { arrow(g, [[x + THW, y], [x + THW + 15, y]], 7); g.width(0.9); circ(g, x + THW + 22, y, 6, 8); g.width(0.5); }
        });
      }); });
    }, { nolag: true });
    E.part('tilesH', function (p) { p.wob = 0; p.noFill = true; p.width(0.8); // the task where a person decides
      TILES.forEach(function (t) { if (t.h < 0) return; var x = t.x + TCOL[t.h], y = t.y + laneY(t, t.t[t.h].l); p.line(P2([[x - THW - 3, y - THH - 3], [x + THW + 3, y - THH - 3], [x + THW + 3, y + THH + 3], [x - THW - 3, y + THH + 3]]), true); });
    }, { nolag: true });
    E.part('concepts', function (p) { big(p); p.wob = 0.5; p.width(0.5);
      CONCEPTS.e.forEach(function (e) { var a = CONCEPTS.n[e[0]], b = CONCEPTS.n[e[1]]; p.seg(V(a[0], a[1], -0.5), V(b[0], b[1], -0.5)); });
      p.width(0.75); CONCEPTS.n.forEach(function (q) { circ(p, q[0], q[1], q[2], 10, true); });
    }, { bg: true });
    function fan(p, seeds, perSeed) {
      seeds.forEach(function (j, k) {
        var c = FIELD.cen[j];
        for (var i = 0; i < perSeed; i++) { var n = CONCEPTS.n[CONCEPTS.near[(k * 3 + i * 5) % 14]];
          var a = []; for (var t = 0; t <= 12; t++) { var u = t / 12, v = 1 - u; a.push([v * v * n[0] + 2 * u * v * CX + u * u * c[0], v * v * n[1] + 2 * u * v * CY + u * u * c[1]]); }
          p.line(P2(a)); }
      });
    }
    E.part('links', function (p) { big(p); p.wob = 0.4; p.width(0.36); fan(p, [0, 1, 2, 3, 4, 5, 6, 7, 8], 2); p.width(0.6); FIELD.cen.forEach(function (c) { circ(p, c[0], c[1], 4.5, 8, true); }); }, { bg: true });
    E.part('zones', function (p) { big(p); p.noFill = true; p.width(1.15);
      ZONES.forEach(function (j) { var c = FIELD.cen[j], r = FIELD.rad[j] * 0.74; dashed(p, ring(c[0], c[1], r * 1.08, r * 0.9, 40, j * 0.7), true, 10, 6); });
    }, { bg: true });
    E.part('zlinks', function (p) { big(p); p.wob = 0.4; p.width(0.7); fan(p, ZONES, 2); p.noFill = true; p.width(0.9);
      ZONES.forEach(function (j, k) { for (var i = 0; i < 2; i++) { var n = CONCEPTS.n[CONCEPTS.near[(k * 3 + i * 5) % 14]]; circ(p, n[0], n[1], n[2] + 4.5, 12); } });
    }, { bg: true });
    E.part('airays', function (p) { big(p); p.width(0.5); dashed(p, [[925, 470], [820, 520]], false, 7, 6); dashed(p, [[995, 470], [1100, 520]], false, 7, 6); }, { bg: true });

    // ---- people ----
    function group(p, idx, fn) { p.wob = 0.5; p.sub = 14; idx.forEach(function (i) { var s = slot(i); p.at2(s[0], s[1], 0, PS, function (g) { fn(g, i); }); }); }
    var ALL = []; for (var i = 0; i < 20; i++) ALL.push(i);
    var draw = function (g, i) { g.width(0.72); if (i < 10) whiteCollar(g); else blueCollar(g); };
    var agentAt = function (g) { g.width(0.5); sparkle(g, 25, -166, 8); };
    var ppl = function (idx) { return function (p) { group(p, idx, draw); }; }, stars = function (idx) { return function (p) { group(p, idx, agentAt); }; };
    var sel = function (set, f) { return set.filter(f); }, isW = function (i) { return i < 10; }, isB = function (i) { return i >= 10; };
    var hot = function (i) { return AIW.indexOf(i) >= 0 || AIB.indexOf(i) >= 0; }, plain = function (i) { return !hot(i); };
    var KEEP = ALL.filter(function (i) { return GONE1.indexOf(i) < 0 && GONE2.indexOf(i) < 0; });
    // B (and the "people" view): everyone. Three parts, so that the people with an agent can take the accent ink.
    E.part('pBw', ppl(AIW)); E.part('pBb', ppl(AIB)); E.part('pBp', ppl(sel(ALL, plain)));
    E.part('agBw', stars(AIW)); E.part('agBb', stars(AIB));
    // A: the people who stay, the two blue collars who are there in step 1 only, the removed positions in dashes
    E.part('pAw', ppl(sel(KEEP, function (i) { return isW(i) && hot(i); }))); E.part('pAb', ppl(sel(KEEP, function (i) { return isB(i) && hot(i); }))); E.part('pAp', ppl(sel(KEEP, plain)));
    E.part('pAstep', ppl(GONE2));
    E.part('agAw', stars(sel(KEEP, function (i) { return isW(i) && hot(i); }))); E.part('agAb', stars(sel(KEEP, function (i) { return isB(i) && hot(i); })));
    var ghosts = function (idx) { return function (p) { group(p, idx, function (g, i) { g.width(0.5); ghost(g, i >= 10); }); }; };
    E.part('pAghost', ghosts(GONE1)); E.part('pAghost2', ghosts(GONE2));
    // removed post: the AI badge (a ringed star, the same glyph as the AI elsewhere) sits in the empty outline:
    // the agent takes over the work. No solid cross shape on purpose.
    var takes = function (idx) { return function (p) { group(p, idx, function (g) { g.width(0.75); circ(g, 0, -90, 15.5, 18, true); g.width(0.6); sparkle(g, 0, -90, 10.5); }); }; };
    E.part('agAtake', takes(GONE1)); E.part('agAtake2', takes(GONE2));
    function planes(p, n) { p.wob = 0.5; p.sub = 14; p.width(0.7); for (var i = 0; i < n; i++) p.at2((i - (n - 1) / 2) * 172, 0, 0, 1, plane); }
    E.part('plA', function (p) { planes(p, 4); });
    ['plB1', 'plB2', 'plB3'].forEach(function (id) { E.part(id, function (p) { planes(p, 4); }); });
    ['rbA', 'rbB'].forEach(function (id) { E.part(id, function (p) { p.wob = 0.5; p.sub = 14; p.width(0.72); for (var i = 0; i < NRB; i++) p.at2((i - (NRB - 1) / 2) * RSP, 0, 0, 0.8, robot); }); }); // same drawing on both sides
    E.part('divider', function (p) { big(p); p.width(0.6); dashed(p, [[960, 1052], [960, 1712]], false, 12, 10); }, { bg: true });

    // ---- collaboration between white collars (view 'collab'): the process in ink; the people, their agents, the hand-over
    //      between the two teams and what is still missing (the policy gate) in the accent ink ----
    var chw = CTW / 2, chh = CTH / 2, agent = function (g) { g.width(0.8); circ(g, 0, 0, 17, 20, true); g.width(0.7); sparkle(g, 0, 0, 11); g.width(0.5); sparkle(g, 10.5, -10.5, 3.6); };
    E.part('cwPool', function (p) {
      p.width(0.85); rect(p, CW.x0, CW.y0, CW.x1, CW.y1); p.seg(V(CW.hx, CW.y0), V(CW.hx, CW.y1));
      p.width(0.5); p.seg(V(CW.x0, (CW.y0 + CW.y1) / 2), V(CW.x1, (CW.y0 + CW.y1) / 2));
      p.width(0.55);
      arrow(p, [[1164, CW.l1], [CT.q1[0] - chw, CW.l1]], 5);                                             // start -> draft the concession
      arrow(p, [[CT.e1[0] + chw, CW.l2], [CT.e2[0] - chw, CW.l2]], 5); arrow(p, [[CT.e2[0] + chw, CW.l2], [CT.e3[0] - chw, CW.l2]], 5); // analyse -> decide -> update the work order
      arrow(p, [[CT.e3[0] + chw, CW.l2], [CG[0] - 11, CW.l2]], 5); arrow(p, [[CG[0] + 11, CW.l2], [CAP[0] - 21 * CAF - 1.5, CW.l2]], 5);   // the write: through the gate, into the application
      p.width(0.7); circ(p, 1158, CW.l1, 6, 14, true);
      Object.keys(CT).forEach(function (k) { rrect(p, CT[k][0] - chw, CT[k][1] - chh, CT[k][0] + chw, CT[k][1] + chh, 3.5); });
      p.width(0.6); ['q1', 'e1', 'e3'].forEach(function (k) { sparkle(p, CT[k][0] - chw, CT[k][1] - chh, 6.6); }); // the tasks done by an agent
      p.at2(CAP[0], CAP[1], 0, CAF, function (g) { g.width(0.6); rrect(g, -21, -14, 21, 14, 2.5); g.width(0.4); g.seg(V(-21, -8), V(21, -8)); circ(g, -17, -11, 1.1, 6); circ(g, -13.5, -11, 1.1, 6); }); // the application (same pictogram as in 'layers')
      // the trace: a log sheet under the gate
      p.at2(CJ[0], CJ[1], 0, 1.35, function (g) { g.width(0.6); rect(g, -10, -12, 10, 12); g.width(0.4); [-7, -3, 1, 5].forEach(function (y, i) { g.seg(V(-6.5, y), V(i === 3 ? 1 : 6.5, y)); }); circ(g, -6.5, 8.6, 0.9, 6); });
      p.width(0.5); dashed(p, [[CG[0], CG[1] + 13], [CJ[0], CJ[1] - 19]], false, 4.5, 3.6);
    }, { w: 1, nolag: true });
    E.part('cwAcc', function (p) {
      p.width(0.95);
      arrow(p, [[CT.q1[0] + chw, CW.l1], [CT.e1[0], CW.l1], [CT.e1[0], CW.l2 - chh]], 6);                 // the hand-over between the two teams, in the process
      var ax = CPA[0] + 23, bx = CPB[0] - 23;                                                             // the same hand-over, between the two people
      arrow(p, [[ax + 8, CHEST], [bx, CHEST]], 6); arrow(p, [[bx - 8, CHEST], [ax, CHEST]], 6);
      p.width(0.5); dashed(p, [[CPA[0], CPA[1] - 151 * CS], [CPA[0], CW.l1 + chh + 2]], false, 4.5, 3.6); dashed(p, [[CPB[0], CPB[1] - 151 * CS], [CPB[0], CW.l2 + chh + 4]], false, 4.5, 3.6); // each one under the task of their role
      // the decision stays with a person (same mark as in 'bpmn2')
      p.noFill = true; var x = CT.e2[0], y = CT.e2[1]; p.width(1.25); rrect(p, x - chw - 2.4, y - chh - 2.4, x + chw + 2.4, y + chh + 2.4, 4.5);
      p.noFill = false; p.width(0.6); var ux = x - chw + 1.5, uy = y - chh + 0.5; // the person mark sits in front of the frame: its paper fill hides the frame behind it
      Z(p, 1.5, function () { p.poly(P2([[ux - 5.6, uy + 6.4], [ux - 3.2, uy + 0.8], [ux + 3.2, uy + 0.8], [ux + 5.6, uy + 6.4]])); Z(p, 0.5, function () { circ(p, ux, uy - 2.4, 3.5, 10, true); }); });
      // the policy gate: a gateway in dashes, because it is not written yet
      p.noFill = true; p.width(0.8); dashed(p, [[CG[0], CG[1] - 11], [CG[0] + 11, CG[1]], [CG[0], CG[1] + 11], [CG[0] - 11, CG[1]]], true, 3.6, 2.6); p.noFill = false;
    }, { nolag: true });
    E.part('cwPpl', function (p) { p.wob = 0.5; p.sub = 14;
      [[CPA, CAGA, 1], [CPB, CAGB, -1]].forEach(function (q) {
        p.at2(q[0][0], q[0][1], 0, CS, function (g) { g.width(0.72); whiteCollar(g); });
        p.at2(q[1][0], q[1][1], 0, CAGS, agent);
        p.width(0.55); p.seg(V(q[1][0] + q[2] * (17 * CAGS + 1.5), CHEST), V(q[0][0] - q[2] * 17.5, CHEST)); // each person and their own agent
      });
    }, { nolag: true });

    // ---- ontology ----
    E.part('onto', function (p) { origin(p, OO); p.width(0.7);
      OEDGES.forEach(function (e) { var a = ONTO[e[0]], b = ONTO[e[1]]; p.seg(V(a[0], a[1], -0.5), V(b[0], b[1], -0.5)); });
      p.width(0.9); Object.keys(ONTO).forEach(function (k) { var n = ONTO[k]; circ(p, n[0], n[1], n[2], 16, true); if (k === 'aircraft') { p.width(0.55); circ(p, n[0], n[1], 8.5, 12); p.width(0.9); } });
    });
    // The pictograms of the three layers: a process, an application, a data store. In each row the middle one (KEEP) is a part
    // of its own (oneP, oneA, oneD): it stays in 'roles' and glides to its place there, while the two others fold away.
    var gP = function (g) { g.width(0.6); rect(g, -24, -15, 24, 15); g.width(0.4); g.seg(V(-17, -15), V(-17, 15));
      circ(g, -11, 0, 2.4, 8); rect(g, -5, -4, 4, 4); g.poly(P2([[12, -4.5], [16.5, 0], [12, 4.5], [7.5, 0]])); g.seg(V(-8.6, 0), V(-5, 0)); g.seg(V(4, 0), V(7.5, 0)); };
    var gA = function (g) { g.width(0.6); rrect(g, -21, -14, 21, 14, 2.5); g.width(0.4); g.seg(V(-21, -8), V(21, -8)); circ(g, -17, -11, 1.1, 6); circ(g, -13.5, -11, 1.1, 6); };
    var gD = function (g) { g.width(0.6); var top = ring(0, -9, 16, 5, 16), bot = ring(0, 9, 16, 5, 16).slice(0, 9);
      g.poly(P2([[-16, -9], [16, -9], [16, 9], [-16, 9]]), { stroke: false }); g.poly(P2(bot), { stroke: false }); g.line(P2(bot)); g.poly(P2(top));
      g.seg(V(-16, -9), V(-16, 9)); g.seg(V(16, -9), V(16, 9)); g.width(0.4); g.line(P2(ring(0, 0, 16, 5, 16).slice(0, 9))); };
    [['layerP', 'oneP', LP, gP], ['layerA', 'oneA', LA, gA], ['layerD', 'oneD', LD, gD]].forEach(function (q) {
      E.part(q[0], function (p) { q[2].forEach(function (c, i) { if (i !== KEEP) p.at2(c[0], c[1], 0, LF, q[3]); }); });
      E.part(q[1], q[3]);
    });
    // a dashed link between two points, shortened by ra at its start and rb at its end
    function link(p, a, b, ra, rb, dash, gap) { var L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
      dashed(p, [[a[0] + ux * ra, a[1] + uy * ra], [b[0] - ux * rb, b[1] - uy * rb]], false, dash || 5, gap || 4.2); }
    var AW = 21 * LF, AH = 14 * LF, PW = 24 * LF, DW = 16 * LF, DH = 14 * LF, NR = 10 * OS + 3;
    E.part('layerL', function (p) { p.width(0.45);
      // the links of the three layers: each process, application and data set meets a concept of the ontology
      [['subassembly', LP[0]], ['assembly', LP[1]], ['part', LP[2]]].forEach(function (l) { var n = NL(l[0]); link(p, [l[1][0] + PW + 3, l[1][1]], n, 0, NR); });
      [['wo', LA[0]], ['nc', LA[1]]].forEach(function (l) { link(p, NL(l[0]), [l[1][0] - 8, l[1][1] + AH + 3], NR, 0); });
      [['po', LD[0]], ['nc', LD[1]]].forEach(function (l) { link(p, NL(l[0]), [l[1][0] - 8, l[1][1] - DH - 4], NR, 0); });
      // the product and the chain meet the ontology too: the aircraft is the concept "aircraft", the supplier the concept "supplier"
      link(p, acP([150, 52]), NL('aircraft'), 3, NR + 4);
      link(p, NL('supplier'), [CSUP[0] + 20, CSUP[1] - 12], NR, 3);
    });
    // ---- the product: an aircraft in plan view; its wing is a part of its own, so that it can take the accent ink ----
    function both(fn) { fn(1); fn(-1); }
    E.part('acft', function (p) { origin(p, AC); p.width(0.7);
      p.noFill = true;
      both(function (s) { ENGINE.forEach(function (l) { p.line(P2(l.map(function (q) { return acP(q, s); }))); }); HSTAB.forEach(function (l) { p.line(P2(l.map(function (q) { return acP(q, s); }))); }); });
      p.noFill = false;
      Z(p, 0.6, function () { p.poly(P2(FUS.map(function (q) { return acP(q); }).concat(FUS.slice(1).reverse().map(function (q) { return acP(q, -1); }))));
        p.width(0.45); p.line(P2([[-477, -22], [-465, -6], [-465, 6], [-477, 22]].map(function (q) { return acP(q); }))); p.poly(P2(FIN.map(function (q) { return acP(q); }))); });
    });
    E.part('acftW', function (p) { origin(p, AC); p.noFill = true; both(function (s) { WING.forEach(function (l, i) { p.width(i < 2 ? 0.8 : 0.45); p.line(P2(l.map(function (q) { return acP(q, s); }))); }); }); });
    // ---- the red thread: the wing is one concept (sub-assembly), an item in the PLM, an order in the ERP,
    //      a work order in the MES, carried out on the final assembly line ----
    var HUB = NL('subassembly');
    E.part('thread', function (p) { p.width(0.85);
      link(p, acP([20, 330]), HUB, 0, NR + 1, 6, 4.5);
      var EL = [737.5, 544]; // a slight bend, so that the thread passes clear of the concept on its way
      link(p, HUB, EL, NR + 1, 0, 6, 4.5); link(p, EL, [LA[0][0] - AW - 2, LA[0][1] + 3], 1.5, 2, 6, 4.5);
      link(p, [LA[0][0] + AW + 2, LA[0][1] + 3], [LA[1][0] - AW - 2, LA[1][1] + 3], 0, 0, 6, 4.5); link(p, [LA[1][0] + AW + 2, LA[1][1] + 3], [LA[2][0] - AW - 2, LA[2][1] + 3], 0, 0, 6, 4.5);
      link(p, HUB, [CH[CJOIN][0], CH[CJOIN][1] - CHH - 7], NR + 1, 2, 6, 4.5);
      p.noFill = true; p.width(1); circ(p, HUB[0], HUB[1], NR, 20);
    });
    // ---- the chain: a supplier, then three blocks; the block where the wing is joined is a part of its own ----
    function block(p, c) { rrect(p, c[0] - CHW, c[1] - CHH, c[0] + CHW, c[1] + CHH, 2.5); p.line(P2([[c[0] - CHW + 7, c[1] - CHH], [c[0] - CHW + 7, c[1] - CHH - 5], [c[0] + CHW - 7, c[1] - CHH - 5], [c[0] + CHW - 7, c[1] - CHH]])); }
    E.part('chain', function (p) { p.width(0.6);
      rrect(p, CSUP[0] - 20, CSUP[1] - 10, CSUP[0] + 20, CSUP[1] + 10, 2.5);
      CH.forEach(function (c, i) { if (i !== CJOIN) block(p, c); });
      p.width(0.45); dashed(p, [[CSUP[0] + 23, CSUP[1]], [CH[0][0] - CHW - 4, CSUP[1]]], false, 4, 3.4);
      arrow(p, [[CH[0][0] + CHW + 5, CHY], [CH[1][0] - CHW - 5, CHY]], 4); arrow(p, [[CH[1][0] + CHW + 5, CHY], [CH[2][0] - CHW - 5, CHY]], 4);
    });
    E.part('chainW', function (p) { p.width(0.85); block(p, CH[CJOIN]); });

    // ---- 'roles': the one pictogram kept of each layer, tied to a concept of the ontology (as in 'layers', without the words) ----
    E.part('roleL', function (p) { p.width(0.45); var n = function (k) { return ONTO[k]; }, r = 13;
      link(p, [RP[0] + 24 * RF + 3, RP[1]], n('assembly'), 0, r); link(p, n('wo'), [RA[0] - 21 * RF - 3, RA[1] + 4], r, 0); link(p, n('po'), [RD[0] - 16 * RF - 4, RD[1] - 2], r, 0);
      link(p, [RAC[0] - 22, RAC[1] + 15], n('aircraft'), 0, r + 4); });
    // ---- the new roles: two enterprise architects (orange) and, above the crossing, the business lead (ink) with a decision diamond ----
    E.part('lead', function (p) { p.wob = 0.5; p.sub = 14; p.width(0.8); p.at2(0, 0, 0, PS, whiteCollar);
      p.width(0.6); p.poly(P2([[37, -75], [48, -64], [37, -53], [26, -64]])); });
    E.part('archO', function (p) { p.wob = 0.5; p.sub = 14; p.width(0.8); p.at2(0, 0, 0, PS, whiteCollar);
      p.width(0.6); p.at2(-36, -62, -0.25, 1, function (g) { rect(g, -9, -12, 9, 12); g.width(0.4); [-7, -3, 1, 5].forEach(function (y) { g.seg(V(-6, y), V(6, y)); }); }); });
    E.part('archA', function (p) { p.wob = 0.5; p.sub = 14; p.width(0.8); p.at2(0, 0, 0, PS, whiteCollar); p.width(0.6); sparkle(p, 37, -64, 10); });
    E.part('factory', function (p) { p.wob = 0.5; p.sub = 14; p.width(0.8);
      p.poly(P2([[-60, 40], [-60, -10], [-36, -34], [-36, -10], [-12, -34], [-12, -10], [12, -34], [12, -10], [36, -34], [36, -10], [60, -10], [60, 40]]));
      p.width(0.55); rect(p, -48, 10, -30, 40); [[-14, 6], [10, 6], [34, 6]].forEach(function (q) { rect(p, q[0], q[1], q[0] + 14, q[1] + 12); }); p.width(0.7); sparkle(p, 44, -34, 11); });
    E.part('rolelinks', function (p) { big(p); p.width(0.6);
      dashed(p, [[1048, 606], [1000, 604], [905, 600]], false, 7, 6); p.line(P2([[916, 594], [905, 600], [916, 607]]));
      dashed(p, [[1332, 610], [1384, 612]], false, 7, 6); p.line(P2([[1374, 606], [1384, 612], [1374, 618]]));
      dashed(p, [[LEAD[0], LEAD[1] + 8], [LEAD[0], CY - 14]], false, 7, 6); p.line(P2([[LEAD[0] - 6, CY - 24], [LEAD[0], CY - 14], [LEAD[0] + 6, CY - 24]])); }, { bg: true });
  }

  // ============================ views ============================
  // cam(x, y, span): the world point (x,y) sits at the centre of the stage (960,540); span = world width shown.
  var cam = function (x, y, width) { return { t: [x, -y, 0], az: 0, el: 0, span: width * 9 / 16, fov: 30 }; }; // the engine's span is the height shown
  var HOME = cam(960, 540, 1920), CBP = cam(1308, 576.7, 560), CSC = cam(960, 1262, 1900); // views that share a framing share the object
  var ORIGINS = { acft: [AC[0], AC[1]], acftW: [AC[0], AC[1]], inf: [CX, CY], dot: [CX, CY], bpmn: [BP.ox, BP.oy], marks: [BP.ox, BP.oy], humans: [BP.ox, BP.oy], onto: OO, procs: SLOT, tiles: SLOT, tilesH: SLOT };
  var CAMS = {
    inf: HOME, fin: HOME, flat: HOME, exit: HOME, field: HOME, zones: HOME,
    y26: cam(960, -168, 1920),
    bpmn: CBP, bpmn2: CBP,
    people: cam(960, 772, 2560), scen: CSC, scenb: CSC, robots: CSC, collab: cam(1296, 592, 700),
    onto: cam(585, 560, 660), layers: cam(712.5, 590, 960), roles: cam(960, 585, 1500)
  };
  function states(id, from) {
    var st = {};
    function put(k, e) { var o = ORIGINS[k] || [0, 0], x = o[0], y = o[1], z = 0, s = {}; if (e) for (var q in e) { if (q === 'x') x = e.x; else if (q === 'y') y = e.y; else if (q === 'z') z = e.z; else s[q] = e[q]; } s.p = [x, -y, z]; st[k] = s; return s; }
    var has = function () { for (var i = 0; i < arguments.length; i++) if (arguments[i] === id) return true; return false; };
    put('inf', id === 'flat' ? { s: [890 / A, 0.0001, 1] } : null);
    if (has('inf', 'fin', 'exit', 'field', 'zones', 'people', 'roles', 'collab')) put('dot', { a: 1, z: 1 });
    if (has('inf', 'fin')) for (var m = 0; m < 6; m++) (function (m) { st['mv' + m] = { pf: function (t) { var q = lem((m / 6 + t * 0.035) * TAU), k = ENG.byId.inf.cur.s; return [CX + (q[0] - CX) * k[0], -(CY + (q[1] - CY) * k[1]), 0.5]; } }; })(m);
    if (id === 'y26') ['axis26', 'stairs', 'orgcurve'].forEach(function (k) { put(k); }), put('gap', { a: 1 });
    // the detailed BPMN: full size in its two views, otherwise folded into one sheet of the field
    var b = has('bpmn', 'bpmn2');
    var isB = function (v) { return v === 'bpmn' || v === 'bpmn2'; }, isF = function (v) { return v === 'field' || v === 'zones'; };
    var zoomOut = isB(from) && isF(id), zoomIn = isF(from) && isB(id), stay = zoomOut ? { o: 0.85 } : null; // the BPMN stays readable while it shrinks
    put('bpmn', b ? { z: 2, via: zoomIn ? { s: 0.017, o: 0.85 } : null } : { x: SLOT[0], y: SLOT[1], s: 0.017, o: 0, z: 2, via: stay });
    if (id === 'bpmn2') { var mv = zoomIn ? { s: 0.017, o: 0.85 } : null; put('marks', { z: 3, via: mv }); put('humans', { a: 1, z: 3, via: mv }); }
    if (zoomOut && from === 'bpmn2') { put('marks', { x: SLOT[0], y: SLOT[1], s: 0.017, o: 0, z: 3, via: stay }); put('humans', { x: SLOT[0], y: SLOT[1], s: 0.017, o: 0, a: 1, z: 3, via: stay }); } // the marks shrink with their BPMN
    if (b) { put('ai', { x: 1118, y: 600, z: 2 }); put('docs', { z: 2 }); put('aiflow', { z: 2 }); }
    if (has('field', 'zones')) { put('ai', { x: 960, y: 452, s: 2, z: 2 }); put('airays'); }
    // between the detailed BPMN and the field: one continuous zoom. The field is the same drawing K times smaller,
    // and the sheets around the BPMN are seen as small diagrams on the way (forward and backward).
    if (has('field', 'zones', 'people')) { put('procs', zoomOut ? { o: 0.62, via: { s: K, o: 0 } } : { o: 0.62 }); put('concepts'); put('links', { o: 0.75 }); }
    if (zoomIn) put('procs', { s: K, o: 0 });
    if (zoomOut || zoomIn) { var tv = { s: zoomOut ? 1 / K : 1, o: 0, z: 1, via: { s: zoomOut ? 1 : 1 / K, o: 0.85 } }; put('tiles', tv); put('tilesH', { s: tv.s, o: 0, z: 1.2, a: 1, via: tv.via }); }
    if (id === 'zones') { put('zones', { a: 1, z: 1 }); put('zlinks', { a: 1, z: 0.6 }); }
    if (id === 'people') ['pBw', 'pBb', 'pBp'].forEach(function (k) { put(k, { x: GC[0], y: GC[1] - 30, s: 1.25, z: 2 }); });
    if (has('scen', 'scenb', 'robots')) {
      // accent ink (a: 1) and a star = a person with an AI agent; plain ink = no agent; ink dashes = a position removed.
      // 'scen': A and B side by side, agents for about 3 in 4 white collars. 'scenb': A goes, B slides to the centre.
      // 'robots' (step 2): in B only, robots join the line and 1 blue collar in 2 gets an agent as well.
      var s2 = id === 'robots', two = id === 'scen', gb = two ? GB : GM, at = function (g, e) { e = e || {}; e.x = g[0]; e.y = g[1]; if (e.z == null) e.z = 2; return e; };
      put('pBw', at(gb, { a: 1 })); put('agBw', at(gb, { a: 1 })); put('pBb', at(gb, { a: s2 ? 1 : 0 })); put('pBp', at(gb)); if (s2) put('agBb', at(gb, { a: 1 }));
      var up = s2 ? 0 : PUP; // step 2: the aircraft move down and the robots take their place on the line
      put('plB1', { x: gb[0], y: PLY[0] + up, z: 2 }); put('plB2', { x: gb[0], y: PLY[1] + up, z: 2 });
      if (s2) { put('rbB', { x: gb[0], y: RBY, z: 2 }); put('plB3', { x: gb[0], y: PLY[2], z: 2 }); }
      if (two) {
        put('pAw', at(GA, { a: 1 })); put('agAw', at(GA, { a: 1 })); put('pAb', at(GA)); put('pAp', at(GA)); put('pAstep', at(GA));
        put('pAghost', at(GA, { o: 0.5 })); put('agAtake', at(GA, { z: 3 }));
        put('plA', { x: GA[0], y: PLY[0] + up + 29, z: 2 }); // A: one row, level with the middle of B's rows
        put('divider');
      }
    }
    // back to the right loop, without the robots: orange = a person working with an agent (as in the scenarios), and what links or is asked of them
    if (id === 'collab') { put('cwPool', { z: 2 }); put('cwAcc', { a: 1, z: 2.6 }); put('cwPpl', { a: 1, z: 2 }); }
    if (has('onto', 'roles')) put('onto', { z: 2 });
    if (id === 'layers') {
      put('inf', LSIGN); // everything of this view sits inside the left loop
      put('onto', { x: GO[0], y: GO[1], s: OS, z: 2 });
      ['layerP', 'layerA', 'layerD', 'layerL', 'acft', 'chain'].forEach(function (k) { put(k, { z: 2 }); });
      put('oneP', { x: LP[KEEP][0], y: LP[KEEP][1], s: LF, z: 2 }); put('oneA', { x: LA[KEEP][0], y: LA[KEEP][1], s: LF, z: 2 }); put('oneD', { x: LD[KEEP][0], y: LD[KEEP][1], s: LF, z: 2 });
      put('acftW', { a: 1, z: 1.8 }); put('chainW', { a: 1, z: 2 }); put('thread', { a: 1, z: 3.4 });
    }
    if (id === 'roles') { // one pictogram of each layer stays around the ontology; the other pictograms, the chain and the thread of 'layers' are gone
      put('oneP', { x: RP[0], y: RP[1], s: RF, z: 2 }); put('oneA', { x: RA[0], y: RA[1], s: RF, z: 2 }); put('oneD', { x: RD[0], y: RD[1], s: RF, z: 2 });
      put('acft', { x: RAC[0], y: RAC[1], s: RACS, z: 2 }); put('acftW', { x: RAC[0], y: RAC[1], s: RACS, z: 1.8 }); put('roleL', { z: 1.5 });
      put('archO', { x: 1095, y: 668, a: 1, z: 2 }); put('archA', { x: 1290, y: 672, a: 1, z: 2 }); put('factory', { x: 1455, y: 612, z: 2 }); put('rolelinks');
      put('lead', { x: LEAD[0], y: LEAD[1], z: 2 }); }
    return { parts: st, cam: CAMS[id], dur: zoomOut || zoomIn ? 2400 : 0, late: zoomOut || zoomIn };
  }

  // ---------- labels: k = term, at = world point, d = offset in stage px (or fix = stage centre) ----------
  var L = {};
  L.inf = [
    { k: 'l.know', sub: 'l.refac', at: [585, 600], cls: 'zone' },
    { k: 'l.proc', sub: 'l.refac', at: [1335, 600], cls: 'zone' },
    { k: 'l.kg', at: [960, 612], d: [0, 150], cls: 'kw accent', nodot: true }
  ];
  L.fin = [
    { k: 'l.keng', at: [650, 600], cls: 'zone fin' },
    { k: 'l.deleg', at: [1270, 600], cls: 'zone fin' }
  ];
  L.y26 = EVENTS.map(function (e, i) { return { ev: e.id, at: [RISERS[i].x, (RISERS[i].y0 + RISERS[i].y1) / 2 + Y26], d: [-34, 0], cls: 'ev' }; }).concat([
    { k: 'c.cap', at: [1700, BASE - 7 * STEP + Y26], d: [0, -44], cls: 'name' },
    { k: 'c.org', at: [1560, orgY(1560) + Y26], d: [0, 46], cls: 'name' },
    { k: 'c.inertia', at: [1742, 545 + Y26], d: [-34, 0], cls: 'zone accent' },
    { k: 'm.jan', at: [xDay(0), AXIS + Y26], d: [0, 34], cls: 'tag' }, { k: 'm.apr', at: [xDay(90), AXIS + Y26], d: [0, 34], cls: 'tag' },
    { k: 'm.jul', at: [xDay(181), AXIS + Y26], d: [0, 34], cls: 'tag' }, { k: 'm.oct', at: [xDay(273), AXIS + Y26], d: [0, 34], cls: 'tag' },
    { k: 'c.startup', sub: 'c.startup.s', fix: [330, 400], cls: 'plain say' },
    { k: 'c.note', fix: [1090, 968], cls: 'tag' }
  ]);
  var taskLabels = function (hot) { return Object.keys(TASKS).map(function (k) { return { k: 'b.' + k, at: TASKS[k], cls: 'task' + (hot && k === 't6' ? ' hot' : '') }; }); };
  var bp = [
    { k: 'b.pool', at: [BP.x0, BP.y0], d: [30, -30], cls: 'tag left' },
    { k: 'b.lane1', at: [(BP.x0 + BP.hx) / 2, 540], cls: 'lane' }, { k: 'b.lane2', at: [(BP.x0 + BP.hx) / 2, 600], cls: 'lane' }, { k: 'b.lane3', at: [(BP.x0 + BP.hx) / 2, 660], cls: 'lane' },
    { k: 'b.ai', at: [1118, 600], d: [0, 84], cls: 'name' },
    { k: 'b.docs', at: [1068, 628], d: [10, 120], cls: 'plain wrap' }
  ];
  L.bpmn = bp.concat(taskLabels(false));
  L.bpmn2 = bp.concat(taskLabels(true), [
    { k: 'b.del', pre: '✦ ', fix: [1290, 975], cls: 'kw' },
    { k: 'b.hum', fix: [1660, 975], cls: 'kw accent' }
  ]);
  L.field = [
    { k: 'f.n', sub: 'f.n.s', at: [1420, 760], d: [60, 80], cls: 'zone' },
    { k: 'f.concepts', at: [520, 760], d: [-60, 80], cls: 'zone' },
    { k: 'b.ai', at: [960, 452], d: [0, -70], cls: 'name' },
    { k: 'f.graph', at: [960, 600], d: [0, 190], cls: 'kw accent' }
  ];
  L.zones = [
    { k: 'f.zone', sub: 'f.zone.s', at: [FIELD.cen[5][0], FIELD.cen[5][1] + 50], d: [0, 130], cls: 'kw accent' },
    { k: '1', raw: true, at: FIELD.cen[1], cls: 'num' }, { k: '2', raw: true, at: FIELD.cen[5], cls: 'num' }, { k: '3', raw: true, at: FIELD.cen[6], cls: 'num' },
    { k: 'f.concepts', at: [520, 760], d: [-60, 80], cls: 'zone' },
    { k: 'b.ai', at: [960, 452], d: [0, -70], cls: 'name' }
  ];
  L.people = [
    { k: 'p.white', at: [GC[0] - 5 * SP * 1.25 - 10, GC[1] - 30 - 80], d: [-40, 0], cls: 'name' },
    { k: 'p.blue', at: [GC[0] - 5 * SP * 1.25 - 10, GC[1] - 30 + ROW2 * 1.25 - 80], d: [-40, 0], cls: 'name' },
    { k: 'l.proc', at: [1335, 600], cls: 'zone' }
  ];
  L.scen = [
    { k: 'p.A', sub: 'p.A.s', fix: [GA[0], 303], cls: 'zone head' },
    { k: 'p.B', sub: 'p.B.s', hot: 'p.B.c', fix: [GB[0], 303], cls: 'zone head' },
    { k: 'p.rare', fix: [GA[0], 245], cls: 'kw step' }, { k: 'p.fav', fix: [GB[0], 245], cls: 'kw accent step' },
    { k: 'p.step1', fix: [960, 245], cls: 'kw step' },
    { k: 'p.legend', fix: [484, 966], cls: 'tag legend' }
  ];
  // B alone, at the centre: its head and badge follow it; the legend keeps its first line only (no position is removed in B)
  var scB = [
    { k: 'p.B', sub: 'p.B.s', hot: 'p.B.c', fix: [GM[0], 303], cls: 'zone head' },
    { k: 'p.legendB', fix: [330, 966], cls: 'tag legend' }
  ];
  L.scenb = scB.concat([{ k: 'p.fav', fix: [GM[0], 245], cls: 'kw accent step' }]);
  L.robots = scB.concat([
    { k: 'p.step2', fix: [GM[0] - 150, 245], cls: 'kw step' }, { k: 'p.fav', fix: [GM[0] + 135, 245], cls: 'kw accent step' },
    { k: 'p.robots', at: [GM[0] + (NRB - 1) / 2 * RSP + 34, RBY - 56], d: [30, 0], cls: 'rob left' }
  ]);
  L.collab = [
    { k: 'b.pool', at: [CW.x0, CW.y0], d: [30, -30], cls: 'tag left' },
    { k: 'b.lane2', at: [(CW.x0 + CW.hx) / 2, CW.l1], cls: 'lane' }, { k: 'b.lane3', at: [(CW.x0 + CW.hx) / 2, CW.l2], cls: 'lane' },
    { k: 'b.t4', at: CT.q1, cls: 'task' }, { k: 'b.t5', at: CT.e1, cls: 'task' }, { k: 'b.t6', at: CT.e2, cls: 'task hot' }, { k: 'b.t7', at: CT.e3, cls: 'task' },
    { k: 'o.mes', at: [CAP[0], CAP[1] + 3 * CAF], cls: 'tag' },
    { k: 'w.h2h', sub: 'w.h2h.s', at: [(CPA[0] + CPB[0]) / 2, 640], cls: 'name accent', noline: true },
    { k: 'w.agent', at: CAGA, d: [0, 44], cls: 'tag' }, { k: 'w.agent', at: CAGB, d: [0, 44], cls: 'tag' },
    { k: 'w.policy', sub: 'w.policy.s', at: [CG[0], CG[1] - 11], fix: [1656, 368], cls: 'kw accent gov' },
    { k: 'w.trace', sub: 'w.trace.s', at: CJ, d: [44, 0], cls: 'name left', noline: true },
    { k: 'w.src', fix: [1588, 1042], cls: 'tag' }
  ];
  L.onto = [
    { k: 'o.aircraft', at: [600, 598], d: [0, -52], cls: 'name', noline: true }, { k: 'o.subassembly', at: [512, 556], d: [-10, -46], cls: 'name', noline: true },
    { k: 'o.assembly', at: [452, 612], d: [-40, 0], cls: 'name', noline: true }, { k: 'o.part', at: [520, 668], d: [-20, 46], cls: 'name', noline: true },
    { k: 'o.wo', at: [696, 556], d: [10, -46], cls: 'name', noline: true }, { k: 'o.nc', at: [752, 618], d: [40, 0], cls: 'name', noline: true },
    { k: 'o.supplier', at: [604, 688], d: [0, 46], cls: 'name', noline: true }, { k: 'o.po', at: [690, 674], d: [40, 14], cls: 'name', noline: true }
  ];
  var appT = LA[0][1] - 14 * LF, datB = LD[0][1] + 14 * LF, chB = CHY + CHH - 4;
  L.layers = [
    { k: 'o.onto', at: [GO[0] + 94, GO[1] - 13], cls: 'zone accent core', noline: true }, { k: 'o.prod', at: [692, 509], cls: 'zone', noline: true },
    { k: 'o.proc', at: [LP[0][0], LP[0][1] - 15 * LF], d: [0, -26], cls: 'zone', noline: true }, { k: 'o.apps', at: [LA[1][0], appT], d: [0, -44], cls: 'zone', noline: true }, { k: 'o.data', at: [LD[1][0], datB], d: [0, 64], cls: 'zone', noline: true },
    { k: 'o.plm', at: [LA[0][0], LA[0][1] + 3 * LF], cls: 'tag' }, { k: 'o.erp', at: [LA[1][0], LA[1][1] + 3 * LF], cls: 'tag' }, { k: 'o.mes', at: [LA[2][0], LA[2][1] + 3 * LF], cls: 'tag' },
    { k: 'o.ebom', at: [LD[0][0], datB], d: [0, 24], cls: 'tag' }, { k: 'o.mbom', at: [LD[1][0], datB], d: [0, 24], cls: 'tag' }, { k: 'o.orders', at: [LD[2][0], datB], d: [0, 24], cls: 'tag' },
    // the product and its red thread
    { k: 'o.wing', at: acP([143, -527]), d: [34, 8], cls: 'name accent', noline: true },
    { k: 'o.th1', at: [LA[0][0], appT], d: [0, -22], cls: 'thr' }, { k: 'o.th2', at: [LA[1][0], appT], d: [0, -22], cls: 'thr' }, { k: 'o.th3', at: [LA[2][0], appT], d: [0, -22], cls: 'thr' },
    // the chain
    { k: 'o.sup', at: [CSUP[0], chB], d: [0, 26], cls: 'chain', noline: true },
    { k: 'o.st1', sub: 'o.st1.s', at: [CH[0][0], chB], d: [0, 26], cls: 'chain', noline: true },
    { k: 'o.st2', sub: 'o.st2.s', at: [CH[1][0], chB], d: [0, 26], cls: 'chain accent', noline: true },
    { k: 'o.st3', at: [CH[2][0], chB], d: [0, 26], cls: 'chain', noline: true }
  ];
  L.roles = [
    { k: 'o.onto', at: [562, 600], d: [0, -150], cls: 'zone', noline: true },
    { k: 'r.onto', sub: 'r.onto.s', at: [1095, 668], fix: [925, 902], cls: 'kw accent role' },
    { k: 'r.ai', sub: 'r.ai.s', at: [1290, 672], fix: [1500, 902], cls: 'kw accent role' },
    { k: 'r.factory', at: [1455, 570], d: [0, -52], cls: 'tag' },
    { k: 'r.lead', sub: 'r.lead.s', at: [LEAD[0], LEAD[1] - 142], fix: [960, 272], cls: 'kw role' }
  ];
  L.flat = []; L.exit = [];

  // title, subtitle, status chip and whether the "illustration" badge is shown
  var META = {
    inf: { t: 't.inf', s: 's.inf', kind: 'view' }, y26: { t: 't.y26', s: 's.y26', kind: 'dated' },
    bpmn: { t: 't.bpmn', s: 's.bpmn', kind: 'illus', badge: 1 }, bpmn2: { t: 't.bpmn2', s: 's.bpmn2', kind: 'illus', badge: 1 },
    field: { t: 't.field', s: 's.field', kind: 'illus', badge: 1 }, zones: { t: 't.zones', s: 's.zones', kind: 'illus', badge: 1 },
    people: { t: 't.people', s: 's.people', kind: 'illus', badge: 1 }, scen: { t: 't.scen', s: 's.scen', kind: 'illus', badge: 1 }, scenb: { t: 't.scenb', s: 's.scenb', kind: 'illus', badge: 1 }, robots: { t: 't.robots', s: 's.robots', kind: 'illus', badge: 1 }, collab: { t: 't.collab', s: 's.collab', kind: 'illus', badge: 1 },
    onto: { t: 't.onto', s: 's.onto', kind: 'view' }, layers: { t: 't.layers', s: 's.layers', kind: 'view' }, roles: { t: 't.roles', s: 's.roles', kind: 'view' },
    fin: { quote: true, kind: 'quote' }
  };
  window.KnScene = { build: build, states: states, labels: L, meta: META, field: FIELD, cams: CAMS };
})();
