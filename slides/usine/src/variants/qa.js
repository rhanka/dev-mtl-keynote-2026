// Variant "qa": a readability pass on the late-2026 factory, kept apart from the default slide.
// Built only by `node tools/build.mjs --variant qa` (-> dist/usine-qa.html). Nothing here is loaded
// by the default build. It wraps the scene (drawings, positions) and edits label placement.
(function () {
  'use strict';
  // ---- one-line switches ------------------------------------------------------------------------
  var QA = window.USINE_QA = {
    shipNextToRamp: false, // true: the shipping dock stands at the end of the CI/CD ramp
    manual: 'stations',    // harness shown as instruction manuals: 'stations' (one copy beside each agent) | 'big' (one large copy in the middle of the loop)
    graph: 'plate'         // GraphRAG shown as the factory mirrored into a graph: 'plate' (glass plate floating above, same outline as the floor) | 'wall' (pane above the back wall) | 'floor' (reflection on the forecourt)
  };
  if (/[?&]manual=big/.test(location.search)) QA.manual = 'big';
  var gq = /[?&]graph=(plate|wall|floor)/.exec(location.search); if (gq) QA.graph = gq[1];
  QA.still = /[?&]motion=reduce/.test(location.search) || !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (/[?&]ship=1/.test(location.search)) QA.shipNextToRamp = true; // (URL override, for comparison captures)

  // French is the language on stage: this variant starts in French unless the URL says otherwise.
  if (!/lang=/.test(location.hash)) { try { history.replaceState(null, '', (location.hash ? location.hash + '&' : '#') + 'lang=fr'); } catch (e) { location.hash = (location.hash ? location.hash + '&' : '#') + 'lang=fr'; } }

  var TAU0 = Math.PI * 2;
  var S = window.UsineScene, V = window.USINE_VIEWS, TERMS = window.USINE_TERMS, PI = Math.PI, TAU = PI * 2;
  var build0 = S.build, states0 = S.states;
  var CV = [26, -3], TBQ = [-4, 14, 0.3];
  var face = function (x, z, tx, tz) { return Math.atan2(tx - x, tz - z); };

  // ---- GraphRAG: the stations of the factory, mirrored as the nodes of a graph ---------------------
  // [id, x, z, height of the station, kind]  kind: h human | a agent | g gate | s system
  var RING = [26, -3, 26, 13.8, 7.2]; // the loop as the graph sees it: centre, radius in x, radius in z in front / at the back
  function ring(ph) { var a = ph * TAU0, sn = Math.sin(a); return [RING[0] + Math.cos(a) * RING[2], RING[1] + sn * (sn >= 0 ? RING[3] : RING[4])]; }
  function arc(p0, p1) { var out = [], n = Math.max(2, Math.round(Math.abs(p1 - p0) * 48)); for (var i = 0; i <= n; i++) out.push(ring(p0 + (p1 - p0) * i / n)); return out; }
  var ST = [['gw', -15, 15, 8.5, 's'], ['table', -4, 14, 4.6, 'h'], ['cab', -18.5, -20.5, 11, 's']];
  [0.5, 0.4, 0.3, 0.2, 0.1, 0].forEach(function (ph, k) { var c = ring(ph); ST.push(['a' + k, c[0], c[1], 7.4, 'a']); });
  ST.push(['gate', 26, -10.2, 15.4, 'g'], ['gov', 46, -16.6, 20.4, 'h'], ['dep', 62, -5.5, 5.6, 'g'], ['dock', 8, 26, 2.4, 's']);
  var SP = {}; ST.forEach(function (s) { SP[s[0]] = [s[1], s[2]]; });
  // typed edges, as paths on the factory floor: plain = work flows, dashed (1) = context, feedback, escalation
  var EDGES = [[[SP.gov, [18, -14], SP.table], 1], [[SP.gw, SP.table]], [[SP.cab, SP.table], 1], [[SP.table, SP.a0]],
    [arc(0.5, 0.4)], [arc(0.4, 0.3)], [arc(0.3, 0.2)], [arc(0.2, 0.1)], [arc(0.1, 0)], [arc(0, -0.25)], [arc(-0.25, -0.5), 1],
    [[SP.gate, SP.gov], 1], [[SP.gate, [44, -11.5], SP.dep]], [[SP.dep, [63, 21], [19, 26], SP.dock]]];
  // where a point of the floor (x, z) lands in the mirror
  //   plate: a glass plate floating above the factory, same outline as the floor, to scale 0.55
  //   wall:  a sheet of glass leaning above the back wall (depth of the floor becomes height)
  //   floor: a reflection on the forecourt
  var PL = { x: 33, y: 41, z: -0.7, k: 0.55 };
  function paneY(X, v) { var yb = 24 - (X + 20) * 0.07, yt = 33.2 + (X + 20) * 0.181; return yb + v * (yt - yb); }
  function node(x, z) {
    if (QA.graph === 'floor') return [x, 0.15, 28 + (24 - z) * 0.42];
    if (QA.graph === 'wall') { var X = -19 + (x + 22) / 90 * 74, v = 0.1 + 0.8 * (z + 27) / 56; return [X, paneY(X, v), -24.6]; }
    return [PL.x + (x - 23) * PL.k, PL.y, PL.z + (z - 1) * PL.k];
  }
  function glyph(s) { var g = QA.graph === 'floor' ? 1 : QA.graph === 'wall' ? 0.8 : 0.95; return (s[4] === 'a' ? 1.25 : 1.75) * g; } // radius of a node
  function d3(a, b) { return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); }
  function mix(a, b, k) { return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }
  function trim(P, d) { // cut d off both ends of a path, so that an edge stops at the rim of its nodes
    for (var e = 0; e < 2; e++) { P.reverse(); var left = d; while (P.length > 1) { var L = d3(P[0], P[1]); if (L > left) { P[0] = mix(P[0], P[1], left / L); break; } left -= L; P.shift(); } }
    return P;
  }
  function dashes(p, P, on, off) { // a dashed path
    var pos = 0, i, L, a, b;
    for (i = 0; i < P.length - 1; i++) { L = d3(P[i], P[i + 1]); if (!L) continue;
      for (a = -pos; a < L; a += on + off) { b = Math.min(L, a + on); if (b > 0) p.seg(mix(P[i], P[i + 1], Math.max(0, a) / L), mix(P[i], P[i + 1], b / L)); }
      pos = (pos + L) % (on + off); }
  }
  function mirror(p) {
    var flat = QA.graph !== 'wall', up = QA.graph !== 'floor', i;
    function mk(c, u, v) { return up ? [c[0] + u, c[1] + v, c[2] + (flat ? 0 : 0.1)] : [c[0] + u, c[1], c[2] - v]; } // nodes stand upright, like pins on a plan
    p.wob = 0;
    // outline: the footprint of the factory (or the frame of the pane), with the ramp and the dock sticking out
    p.width(0.55);
    if (flat) { p.line([node(-22, -27), node(68, -27), node(68, 29), node(-22, 29)], true); p.width(0.4); p.line([node(68, -9), node(84, -9), node(84, -2), node(68, -2)]); p.line([node(-1, 29), node(-1, 34.5), node(17, 34.5), node(17, 29)]); }
    else { var a = [-20, paneY(-20, 0), -24.6], b = [56, paneY(56, 0), -24.6]; p.seg(a, [a[0], 22, a[2]]); p.seg(b, [b[0], 17, b[2]]); p.line([a, b, [56, paneY(56, 1), -24.6], [-20, paneY(-20, 1), -24.6]], true); }
    // typed edges
    var rim = 2.1 * (QA.graph === 'wall' ? 0.8 : 1);
    EDGES.forEach(function (e) {
      var P = trim(e[0].map(function (c) { return node(c[0], c[1]); }), rim);
      if (e[1]) { p.width(0.6); dashes(p, P, 0.85, 0.75); } else { p.width(0.85); p.line(P); }
    });
    // typed nodes: square = human, circle = agent, diamond = gate, double circle = system
    p.width(1); ST.forEach(function (s) {
      var C = node(s[1], s[2]), r = glyph(s), sh;
      if (s[4] === 'h') sh = [mk(C, -r, -r), mk(C, r, -r), mk(C, r, r), mk(C, -r, r)];
      else if (s[4] === 'g') sh = [mk(C, -r * 1.25, 0), mk(C, 0, -r * 1.25), mk(C, r * 1.25, 0), mk(C, 0, r * 1.25)];
      else { sh = []; for (i = 0; i < 14; i++) sh.push(mk(C, Math.cos(i / 14 * TAU0) * r, Math.sin(i / 14 * TAU0) * r)); }
      p.poly(sh);
      if (s[4] === 's') { var s2 = []; for (i = 0; i < 10; i++) s2.push(mk(C, Math.cos(i / 10 * TAU0) * r * 0.5, Math.sin(i / 10 * TAU0) * r * 0.5)); p.line(s2, true); }
    });
  }
  // the link shown when nothing moves (reduced motion, captures): the design table and its node
  function staticLink(p) {
    var s = ST[1], A = [s[1], s[3], s[2]], B = node(s[1], s[2]), i;
    p.wob = 0; p.width(0.6); dashes(p, [A, B], 1.1, 0.9);
    p.width(1.1); p.circle([B[0], B[1], B[2] + 0.2], 2.7, QA.graph === 'floor' ? 'xz' : 'xy', 16);
  }

  // ---- instruction manual: the same open book on a stand, wherever an agent works ---------------------
  function book(p, y, k) { // an open book: two pages, a title bar, a checklist
    p.poly([[-2.3 * k, y + 0.35 * k, 1 * k], [0, y, 1 * k], [0, y + 1.7 * k, -1 * k], [-2.3 * k, y + 2.05 * k, -1 * k]]);
    p.poly([[0, y, 1 * k], [2.3 * k, y + 0.35 * k, 1 * k], [2.3 * k, y + 2.05 * k, -1 * k], [0, y + 1.7 * k, -1 * k]]);
    var L = function (x0, x1, f, w) { p.width(w || 0.4); var yy = y + 1.7 * k * f, zz = (1 - 2 * f) * k; p.seg([x0 * k, yy + Math.abs(x0) * 0.15 * k, zz + 0.02], [x1 * k, yy + Math.abs(x1) * 0.15 * k, zz + 0.02]); };
    L(-1.9, -0.5, 0.82, 1.1); L(-1.9, -0.4, 0.58); L(-1.9, -0.8, 0.4); L(-1.9, -0.4, 0.22);
    [0.8, 0.55, 0.3].forEach(function (f) { L(0.4, 0.75, f, 0.8); L(1, 1.9, f); });
    // the sign every copy carries: a ribbon hanging from the spine
    p.width(0.7); p.poly([[-0.3 * k, y, 1.03 * k], [0.3 * k, y, 1.03 * k], [0.3 * k, y - 1.15 * k, 1.03 * k], [0, y - 0.8 * k, 1.03 * k], [-0.3 * k, y - 1.15 * k, 1.03 * k]]);
    p.width(1);
  }
  function manual(p) { p.cyl(0, 0, 0, 0.95, 0.3, 8); p.box(0, 0.3, 0, 0.45, 3.5, 0.45); book(p, 3.8, 1); }

  // ---- drawings replaced in this variant -----------------------------------------------------------
  var REPL = {
    // harness: no ring, no rail any more; it is shown as instruction manuals (see below)
    harness: function () {},
    // MCP gateway without the barrier arm that crossed the design table
    gateway: function (p) {
      p.box(-15, 0, 15, 6, 8.5, 7);
      [13, 15, 17].forEach(function (z) { p.circle([-11.95, 5.4, z], 0.8, 'yz', 10); p.seg([-11.95, 5.4, z], [-10.4, 5.4, z]); });
      p.width(0.6); p.line([[-11.95, 1.4, 12.2], [-11.95, 3.2, 12.2], [-11.95, 3.2, 17.8], [-11.95, 1.4, 17.8]], true);
      p.width(1); [[0, 1.2], [0, -1.2], [1.2, 0], [-1.2, 0]].forEach(function (o) { p.seg([-25.5, 5.6 + o[0], 15 + o[1]], [-18, 5.6 + o[0], 15 + o[1]]); });
      p.circle([-25.5, 5.6, 15], 1.2, 'yz', 10); p.circle([-21.5, 5.6, 15], 1.2, 'yz', 10);
    },
    // shipping dock without its roof, which hid the table and whatever stood behind it
    dock: function (p) {
      p.box(8, 0, 30, 18, 2.4, 9);
      p.width(0.6); [2, 8, 14].forEach(function (x) { p.seg([x, 2.42, 25.6], [x, 2.42, 34.4]); });
      p.width(1); [[-0.4, 34.9], [16.4, 34.9]].forEach(function (q) { p.box(q[0], 0, q[1], 0.9, 3.6, 0.9); });
    },
    // GraphRAG: no decoration on the wall any more; the factory itself, mirrored as a graph
    kgraph: mirror
  };
  S.build = function (E) {
    var part0 = E.part;
    E.part = function (id, fn, o) { return part0.call(E, id, REPL[id] || fn, o); };
    var out = build0(E); E.part = part0;
    E.pool('man', 8, manual, { w: 0.8 });
    // two more stations of the 2026 factory (data/talks-y26.json): supervision after the ramp, a cyber control gate on the CI/CD exit ramp
    E.part('prod', function (p) { // in production: a console and three supervision screens
      p.box(0, 0, 0, 8.6, 2.4, 2.6);
      [[-3, 4, [[-1, 0.9], [-0.3, 1.9], [0.3, 1.3], [1, 2.5]]], [0, 4.7, [[-1, 1.6], [-0.4, 1.6], [-0.1, 2.6], [0.2, 0.7], [0.5, 1.6], [1, 1.6]]], [3, 4, [[-1, 2.4], [-0.2, 1.5], [0.4, 1.9], [1, 0.8]]]].forEach(function (q) {
        var x = q[0], y = q[1]; p.width(1); p.seg([x, 2.4, 0], [x, y, 0]);
        p.poly([[x - 1.35, y, 0.15], [x + 1.35, y, 0.15], [x + 1.35, y + 3.3, 0.15], [x - 1.35, y + 3.3, 0.15]]);
        p.width(0.55); p.line(q[2].map(function (c) { return [x + c[0], y + c[1], 0.3]; }));
      });
      p.width(1);
    }, { w: 0.85 });
    E.part('cyber', function (p) { // cyber: a control gate straddling the CI/CD exit ramp, with a shield sign and a control booth beside it
      p.box(0, 0, -4.2, 0.9, 7.6, 0.9); p.box(0, 0, 4.2, 0.9, 7.6, 0.9);
      p.box(0, 7.6, 0, 1.3, 1.1, 9.4);
      p.poly([[-1.9, 8.9, 0.7], [1.9, 8.9, 0.7], [1.9, 12.4, 0.7], [-1.9, 12.4, 0.7]]);
      p.width(0.75); p.line([[-1.05, 11.7, 0.8], [1.05, 11.7, 0.8], [1.05, 10.3, 0.8], [0, 9.35, 0.8], [-1.05, 10.3, 0.8]], true);
      p.width(0.85); p.line([[-0.45, 10.55, 0.82], [-0.08, 10.1, 0.82], [0.55, 10.95, 0.82]]);
      p.width(1); p.box(0, 0, 5.8, 2.8, 4.2, 2.2); p.box(0, 4.2, 5.8, 3.3, 0.35, 2.6);
      p.width(0.6); p.line([[-0.9, 3.5, 6.95], [0.9, 3.5, 6.95], [0.9, 2.1, 6.95], [-0.9, 2.1, 6.95]], true);
      p.width(1);
    }, { w: 0.85 });
    E.part('manM', function (p) { book(p, 0, 1.25); p.strut([3.4, 0.4, 0.6], [4.6, 1.5, -0.4], 0.22); }, { w: 0.85 }); // master copy, with a pen
    // one link at a time between a station and its node in the mirror
    var T3 = window.THREE, UP = new T3.Vector3(0, 1, 0), dir = new T3.Vector3();
    var ORDER = [10, 1, 0, 3, 4, 5, 6, 7, 8, 9, 11, 12, 2]; // the walk follows the work: intent/govern, specs table, gateway, loop, gate, deploy, dock, data
    function link(t, p) { // both parts sit at the origin of the factory, so they follow it while it moves or shrinks
      var c = p.cur, s = c.s[0], st = ST[ORDER[Math.floor(t / 1.3) % ORDER.length]], n = node(st[1], st[2]);
      var ax = c.p[0] + st[1] * s, ay = st[3] * s, az = c.p[2] + st[2] * s, bx = c.p[0] + n[0] * s, by = n[1] * s, bz = c.p[2] + n[2] * s;
      dir.set(bx - ax, by - ay, bz - az); var len = dir.length(); dir.normalize();
      return { a: [ax, ay, az], b: [bx, by, bz], len: len, s: s };
    }
    E.part('glink', function (p) { p.wob = 0; p.width(0.55); for (var i = 0; i < 22; i++) p.seg([0, i / 22, 0], [0, (i + 0.55) / 22, 0]); },
      { anim: function (o, t, p) { var l = link(t, p); o.position.set(l.a[0], l.a[1], l.a[2]); o.quaternion.setFromUnitVectors(UP, dir); o.scale.set(1, l.len, 1); } });
    E.part('gstill', staticLink);
    E.part('gring', function (p) { p.wob = 0; p.width(1.1); p.circle([0, 0, 0], 2.7, QA.graph === 'floor' ? 'xz' : 'xy', 16); },
      { anim: function (o, t, p) { var l = link(t, p), k = l.s * (1 + 0.12 * Math.sin(t * 6)); o.position.set(l.b[0], l.b[1], l.b[2] + 0.2 * l.s); o.scale.set(k, k, k); } });
    return out;
  };

  // ---- positions changed in this variant -----------------------------------------------------------
  S.states = function (id) {
    var r = states0(id), st = r.parts, m = /^y(22|25|26|27)$/.exec(id);
    if (m) {
      var yr = +m[1], k27 = yr === 27, s = k27 ? 0.6 : 1, ox = k27 ? -30 : 0, oz = k27 ? -14 : 0;
      var T = function (x, z) { return [ox + x * s, oz + z * s]; }, c;
      var put = function (k, x, y, z, e) { var o = { p: [x, y, z] }; if (e) for (var q in e) o[q] = e[q]; st[k] = o; };
      // the server cabinet leaves the back of the loop for the back-left corner
      c = T(-18.5, -20.5); put('rack', c[0], 0, c[1], { s: s });
      // the design table moves a little away from the gateway
      c = T(TBQ[0], TBQ[1]); put('table', c[0], 0, c[1], { r: TBQ[2], s: s });
      [[-3.2, 4.4, PI], [3.2, 4.4, PI], [-3.2, -4.2, 0], [3.2, -4.2, 0]].forEach(function (q, k) {
        var cs = Math.cos(TBQ[2]), sn = Math.sin(TBQ[2]);
        put('hs' + k, c[0] + (q[0] * cs + q[1] * sn) * s, 0, c[1] + (-q[0] * sn + q[1] * cs) * s, { r: TBQ[2] + q[2], s: s });
      });
      if (yr >= 25) { c = T(46, 21.5); put('meter', c[0], 0, c[1], { s: 0.9 * s }); } // the dial stands clear of the arms
      if (yr >= 26) {
        // agents on the front of the loop and at its two ends only: the back of the belt stays clear
        c = T(CV[0], CV[1]);
        [0, 0.1, 0.2, 0.3, 0.4, 0.5].forEach(function (ph, k) {
          var a = ph * TAU, x = c[0] + Math.cos(a) * 26 * s, z = c[1] + Math.sin(a) * 13.8 * s;
          put('r' + k, x, 0, z, { s: s, r: face(x, z, c[0] + Math.cos(a) * 19.2 * s, c[1] + Math.sin(a) * 7.2 * s) });
        });
        // one agent joins the design table (specs on the shop floor can be delegated to agents too)
        put('r6', st.hs3.p[0], 0, st.hs3.p[2], { r: TBQ[2], s: s });
        delete st.hs3; delete st.r7;
        if (!k27) { c = T(92.5, -3); put('prod', c[0], 0, c[1], { r: -0.12 }); }     // in production: after the end of the ramp (in 2027 the physical cell stands there)
        c = T(73.5, -5.5); put('cyber', c[0], 0, c[1], { s: s });                // cyber: control gate straddling the CI/CD exit ramp
        c = T(57, 18.5); put('nhi', c[0], 0, c[1], { s: 0.85 * s, r: -0.25 }); // identity board out from behind the dock
                if (QA.still) put('gstill', ox, 0, oz, { s: s });
        else { put('glink', ox, 0, oz, { s: s }); put('gring', ox, 0, oz, { s: s }); }
        if (QA.graph === 'floor' && !k27) { r.cam.t = [r.cam.t[0], r.cam.t[1] - 5, r.cam.t[2] + 4]; r.cam.span += 6; }
      }
      if (QA.shipNextToRamp) { // alternative: one chain build -> CI/CD ramp -> shipping dock
        c = T(81, -36); put('dock', c[0], 0, c[1], { s: s });
        c = T(89, -6.5); put('b15', c[0], 2.4 * s, c[1], { s: s }); c = T(96, -4.5); put('b14', c[0], 2.4 * s, c[1], { s: s });
        c = T(95, 3); put('h11', c[0], 0, c[1], { r: face(95, 3, 90, -6), s: s });
        ['b5', 'b12', 'b11'].forEach(function (k) { if (st[k] && st[k].p && st[k].p[0] > 80) delete st[k]; });
        if (!k27) r.cam.t = [r.cam.t[0] + 5, r.cam.t[1], r.cam.t[2]];
      }
    }
    // the master copy of the manual lies on the design table from late 2025 on
    if (m && +m[1] >= 25 && st.table) { var tb = st.table, ts = typeof tb.s === 'number' ? tb.s : 1; st.manM = { p: [tb.p[0], 3.52 * ts, tb.p[2]], r: tb.r || 0, s: ts * 0.8 }; }
    // wherever the harness was drawn: no rail, one copy of the manual beside each agent of the loop
    if (st.harness) {
      var hs = st.harness, n = 0;
      if (QA.manual === 'big') { var k = (typeof hs.s === 'number' ? hs.s : 1); st.man0 = { p: [hs.p[0], 0, hs.p[2]], r: 0.4, s: [k * 2.6, k * 2.2, k * 2.6] }; }
      else for (var i = 0; i < 10 && n < 8; i++) { if (m && +m[1] >= 26 && i === 6) continue; var rb = st['r' + i]; if (!rb || !rb.p) continue; var rs = typeof rb.s === 'number' ? rb.s : 1; if (rs < 0.6) continue;
        var rr = rb.r || 0; st['man' + n++] = { p: [rb.p[0] + (Math.cos(rr) * 3.2 - Math.sin(rr) * 2.2) * rs, rb.p[1], rb.p[2] + (-Math.sin(rr) * 3.2 - Math.cos(rr) * 2.2) * rs], r: 0.45, s: rs * 1.15 }; }
      delete st.harness;
    }
    if (id === 'svc27') { st.monolith = { p: [47, 12, -8], s: 0.42, r: -0.5 }; } // clear of the card and of the data stores
    if (id === 'mfg27b') ['mp0', 'mp1', 'mr0', 'mr1', 'mp2', 'mb0', 'mb1'].forEach(function (k) { st[k].p = [st[k].p[0] + 1.5, st[k].p[1], st[k].p[2]]; });
    return r;
  };

  // ---- labels ----------------------------------------------------------------------------------------
  function find(view, k, n) { var i = 0; return V[view].labels.filter(function (l) { return l.k === k; })[n || 0]; }
  function set(view, k, o, n) { var l = find(view, k, n); if (!l) throw new Error('qa: no label ' + k + ' in ' + view); for (var q in o) l[q] = o[q]; }
  // the harness has no rail and no posts any more: move every label that was anchored on them
  Object.keys(V).forEach(function (id) { V[id].labels.forEach(function (l) { if (l.part !== 'harness') return; if (l.k === 'l.autofactory') { l.part = 'conveyor'; l.at = [0, 4, -10]; } else { l.part = 'man0'; l.at = [0, 5.7, 0]; } }); });
  // late 2026: no leader crosses another one or runs through an object
  set('y26', 'k.graphrag', QA.graph === 'floor' ? { at: [-22, 0.15, 49.4], d: [-40, 30] } : QA.graph === 'wall' ? { at: [-20, 28.8, -24.6], d: [-26, -20] } : { at: node(68, -27), d: [100, -22] });
  set('y26', 'k.evals', { at: [0.8, 15.4, -7.2], d: [0, -22] });
  set('y26', 'k.harness', QA.manual === 'big' ? { part: 'man0', at: [0, 0.2, 0.4], d: [0, 78] } : { part: 'man2', at: [0, 0.3, 0.6], d: [0, 40] });
  set('y26', 'l.govern', { d: [140, -25], cls: 'zone accent wrap' });
  set('y26', 'k.mcp', { at: [-18, 0, 18.5], d: [-30, 50] });
  set('y26', 'l.intent', { at: [-5.4, 0, 2.3], d: [-60, 110], cls: 'zone wrap' });
  set('y26', 'k.nhi', { at: [0, 0, 0.2], d: [30, 14] });
  set('y26', 'k.finops', { at: [0.6, 0, 0.6], d: [40, 62] });
  set('y26', 'l.loop', { at: [-5.6, 2.9, 9.6], d: [0, 235], cls: 'zone wrap2' });
  set('y26', 'l.deploy', { at: [65.5, 3.6, -8], d: [60, -135] }); // higher up the ramp: "Cyber · shipping" and "In production" sit to its right
  V.y26.labels.push({ k: 'l.prod', part: 'prod', at: [0, 8, 0], d: [0, -26], cls: 'plain' });
  V.y26.labels.push({ k: 'l.cyber', part: 'cyber', at: [0, 12.4, 0.7], d: [68, -42], cls: 'plain' });
  set('y25', 'l.tokens', { at: [0, 0, 0.6], d: [0, 100] });
  set('y25', 'l.design', { d: [-60, 110] }); set('y22', 'l.design', { d: [-60, 110] });
  set('y22', 'l.ship', { at: [17, 0, 34.5], d: [60, 70] });
  if (QA.shipNextToRamp) {
    ['y25', 'y26'].forEach(function (id) { V[id].labels.push({ k: 'l.ship', part: 'dock', at: [12, 2.4, 25.5], d: [10, -130], cls: 'plain' }); });
    set('y22', 'l.ship', { at: [12, 2.4, 25.5], d: [10, -130] });
    ['y22', 'y25', 'y26'].forEach(function (id) { set(id, 'l.deploy', { at: [60, 6.6, -9], d: [-30, -110] }); });
  }
  // services 2027: the legacy core is a small machine at the top right, wired to nothing it hides
  set('svc27', 'k.legacy', { at: [0, 0, 5.5], d: [0, 40] });
  set('svc27', 'k.semantic', { at: [0, -1, 6], d: [0, 60] });
  // French first: labels that touched a card, the subtitle or each other with the longer French wording
  set('small27', 'l.cat3d', { d: [-40, -30] }); set('small27', 'l.newproduct', { d: [50, 120] }); set('small27', 'l.owner', { d: [-60, 60] });
  set('svc25', 'l.lob', { d: [60, 80] }); set('svc26', 'l.lob', { d: [60, 80] });
  // assembly sheet: callouts inside the frame, and a parts list that says something
  TERMS['pl.1'] = { en: 'Skin panel', fr: 'Revêtement' }; TERMS['pl.2'] = { en: 'Stringer ×3', fr: 'Lisse ×3' }; TERMS['pl.3'] = { en: 'Rib ×2', fr: 'Nervure ×2' };
  TERMS['pl.4'] = { en: 'Clip', fr: 'Équerre' }; TERMS['pl.5'] = { en: 'Fastener', fr: 'Fixation' };
  set('mfg27b', '1', { at: [-13, 0, 6], d: [-26, 0], cls: 'num small' }); set('mfg27b', '2', { at: [-12.5, 0, -6], d: [-26, 0], cls: 'num small' });
  set('mfg27b', '3', { d: [26, -26], cls: 'num small' }); set('mfg27b', '4', { d: [-26, -26], cls: 'num small' }); set('mfg27b', '5', { d: [26, 26], cls: 'num small' });
  for (var i = 0; i < 5; i++) {
    V.mfg27b.labels.push({ k: String(i + 1), raw: true, part: 'mpage', at: [7.25, 0, -3.5 + i * 3], d: [0, 0], cls: 'tag' });
    V.mfg27b.labels.push({ k: 'pl.' + (i + 1), part: 'mpage', at: [17.5, 0, -3.5 + i * 3], d: [0, 0], cls: 'tag listed' });
  }
// ---- stations and the talks of the day (owner-validated mapping: data/talks-y26.json) ---------------
  // A station is a label of the drawing plus the parts drawn for it. Its talks come from the build (USINE_DATA.stations).
  // Where: the 2026 factory, and a later view only where the same station is named on the drawing. Never 2022 or 2025,
  // never the view of the break (A2UI, ui://). main.js lights them one after the other and shows the window.
  var STN = window.USINE_STATIONS = {
    order: ['decision', 'inputs', 'context', 'swarm', 'harness', 'mcp', 'nhi', 'graphrag', 'evals', 'finops', 'cicd', 'cyber', 'prod'], // the walk follows the work
    labels: { 'l.cyber': 'cyber', 'l.intent': 'context', 'k.harness': 'harness', 'k.graphrag': 'graphrag', 'k.evals': 'evals', 'k.finops': 'finops', 'l.govern': 'decision', 'k.decision': 'decision', 'l.deploy': 'cicd', 'l.prod': 'prod', 'l.loop': 'swarm', 'k.mcp': 'mcp', 'k.nhi': 'nhi', 'l.needs': 'inputs' },
    parts: { cyber: ['cyber'], context: ['table', 'manM', 'r6'], harness: ['man0', 'man1', 'man2', 'man3', 'man4', 'man5', 'man6', 'man7'], graphrag: ['kgraph'], evals: ['evalst'], finops: ['meter'], decision: ['gallery', 'hl0'], cicd: ['ramp'], prod: ['prod'], mcp: ['gateway'], nhi: ['nhi'], inputs: ['pipe'],
      swarm: ['conveyor', 'r0', 'r1', 'r2', 'r3', 'r4', 'r5', 'b0', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7'] }, // the loop: belt, its agents, the work on it
    partsIn: { svc26: { decision: ['h0'] } },
    lit: { y26: 1 }, // where a station lights up (label framed, drawing in the accent ink, talks window): the 2026 walk only; elsewhere the labels stay plain
    skip: { brk: 1 }
  };
  Object.keys(V).forEach(function (id) { if (V[id].year < 26 || STN.skip[id]) return; V[id].labels.forEach(function (l) { if (STN.labels[l.k]) l.st = STN.labels[l.k]; }); });
})();

