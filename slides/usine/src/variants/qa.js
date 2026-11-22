// Variant "qa": a readability pass on the late-2026 factory, kept apart from the default slide.
// Built only by `node tools/build.mjs --variant qa` (-> dist/usine-qa.html). Nothing here is loaded
// by the default build. It wraps the scene (drawings, positions) and edits label placement.
(function () {
  'use strict';
  // ---- one-line switches ------------------------------------------------------------------------
  var QA = window.USINE_QA = { shipNextToRamp: false }; // true: the shipping dock stands at the end of the CI/CD ramp
  if (/[?&]ship=1/.test(location.search)) QA.shipNextToRamp = true; // (URL override, for comparison captures)

  // French is the language on stage: this variant starts in French unless the URL says otherwise.
  if (!/lang=/.test(location.hash)) { try { history.replaceState(null, '', (location.hash ? location.hash + '&' : '#') + 'lang=fr'); } catch (e) { location.hash = (location.hash ? location.hash + '&' : '#') + 'lang=fr'; } }

  var S = window.UsineScene, V = window.USINE_VIEWS, TERMS = window.USINE_TERMS, PI = Math.PI, TAU = PI * 2;
  var build0 = S.build, states0 = S.states;
  var CV = [26, -3], TBQ = [-4, 14, 0.3];
  var face = function (x, z, tx, tz) { return Math.atan2(tx - x, tz - z); };

  // ---- drawings replaced in this variant -----------------------------------------------------------
  var REPL = {
    // harness: one thin rail above the loop instead of a double ring with cross-bars and posts
    harness: function (p) {
      var r = p.ring(0, 0, 20.5, 8.6, 30), i;
      p.width(0.75); p.line(r.map(function (q) { return [q[0], 14, q[1]]; }), true);
      p.width(0.45);
      for (i = 0; i < 30; i += 5) { p.seg([r[i][0], 14, r[i][1]], [r[i][0], 10.2, r[i][1]]); p.circle([r[i][0], 9.7, r[i][1]], 0.5, 'xy', 8); }
      p.seg([-20.5, 14, 0], [-20.5, 20, 0]); p.seg([20.5, 14, 0], [20.5, 20, 0]);
    },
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
    // knowledge graph: same drawing, thinner, so that it stays behind what stands in front of it
    kgraph: function (p) {
      var z = -23.6, n = [[-19, 12], [-13, 17], [-12, 7.5], [-6, 12], [0, 17], [1, 7.5], [7, 11.5], [-6, 3.8], [12, 16]];
      var e = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [2, 7], [5, 7], [4, 8], [6, 8]];
      p.width(0.4); e.forEach(function (q) { p.seg([n[q[0]][0], n[q[0]][1], z], [n[q[1]][0], n[q[1]][1], z]); });
      p.width(0.6); n.forEach(function (q, i) { p.circle([q[0], q[1], z + 0.15], i === 3 ? 1.9 : 1.25, 'xy', 12, true); });
    }
  };
  S.build = function (E) {
    var part0 = E.part;
    E.part = function (id, fn, o) { return part0.call(E, id, REPL[id] || fn, o); };
    var out = build0(E); E.part = part0; return out;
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
        delete st.r6; delete st.r7;
        c = T(57, 18.5); put('nhi', c[0], 0, c[1], { s: 0.85 * s, r: -0.25 }); // identity board out from behind the dock
        if (st.kgraph) st.kgraph.o = 0.6;
      }
      if (QA.shipNextToRamp) { // alternative: one chain build -> CI/CD ramp -> shipping dock
        c = T(81, -36); put('dock', c[0], 0, c[1], { s: s });
        c = T(89, -6.5); put('b15', c[0], 2.4 * s, c[1], { s: s }); c = T(96, -4.5); put('b14', c[0], 2.4 * s, c[1], { s: s });
        c = T(95, 3); put('h11', c[0], 0, c[1], { r: face(95, 3, 90, -6), s: s });
        ['b5', 'b12', 'b11'].forEach(function (k) { if (st[k] && st[k].p && st[k].p[0] > 80) delete st[k]; });
        if (!k27) r.cam.t = [r.cam.t[0] + 5, r.cam.t[1], r.cam.t[2]];
      }
    }
    if (id === 'svc27') { st.monolith = { p: [47, 12, -8], s: 0.42, r: -0.5 }; } // clear of the card and of the data stores
    if (id === 'mfg27b') ['mp0', 'mp1', 'mr0', 'mr1', 'mp2', 'mb0', 'mb1'].forEach(function (k) { st[k].p = [st[k].p[0] + 1.5, st[k].p[1], st[k].p[2]]; });
    return r;
  };

  // ---- labels ----------------------------------------------------------------------------------------
  function find(view, k, n) { var i = 0; return V[view].labels.filter(function (l) { return l.k === k; })[n || 0]; }
  function set(view, k, o, n) { var l = find(view, k, n); if (!l) throw new Error('qa: no label ' + k + ' in ' + view); for (var q in o) l[q] = o[q]; }
  // the harness is now a single rail: move every label anchored on its former posts
  Object.keys(V).forEach(function (id) { V[id].labels.forEach(function (l) { if (l.part === 'harness') l.at = l.at[0] > 10 ? [20.5, 14, 0] : [0, 14, -8.6]; }); });
  // late 2026: no leader crosses another one or runs through an object
  set('y26', 'k.graphrag', { at: [0, 18.3, -23.6], d: [-50, -90] });
  set('y26', 'k.evals', { at: [0.8, 15.4, -7.2], d: [0, -130] });
  set('y26', 'k.harness', { at: [-12.5, 14, -6.8], d: [0, 0] }); // sits on the rail itself: no leader
  set('y26', 'l.govern', { d: [120, -70] });
  set('y26', 'k.mcp', { at: [-18, 0, 18.5], d: [-30, 50] });
  set('y26', 'l.intent', { at: [-5.4, 0, 2.3], d: [-60, 110], cls: 'zone wrap' });
  set('y26', 'k.nhi', { at: [0, 0, 0.2], d: [30, 14] });
  set('y26', 'k.finops', { at: [0, 0, 0.6], d: [0, 50] });
  set('y26', 'l.loop', { at: [-13, 2.9, 8], d: [0, 255], cls: 'zone wrap' });
  set('y26', 'l.deploy', { at: [72, 4.9, -9], d: [40, -100] });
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
})();
