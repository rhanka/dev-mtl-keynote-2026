// "The day" slide: where every object sits in each of the ten views, and which relations are drawn.
// A layout is { poses: {spriteId: {x, y, z, s, rot, a, skin, ...}}, edges: [...] }; anything absent is hidden.
(function () {
  'use strict';
  var M = window.Journee, D = M.D;
  var NAVY = [0.004, 0.02, 0.37], ORANGE = [0.91, 0.455, 0.196], GREY = [0.42, 0.45, 0.5];
  var rgb = function (h) { var n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6d2b79f5) | 0; var x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

  // Fold state of the graph view.
  var ST = M.state = { foldedConcepts: new Set(), foldedTalks: new Set(), openPeople: new Set(), refsOpen: new Set(), selected: null, pos: {} };
  var famOrder = D.families.map(function (f) { return f.id; });
  var conceptsByFam = D.concepts.slice().sort(function (a, b) { return famOrder.indexOf(a.family) - famOrder.indexOf(b.family); });
  var hideAt = function (poses, id, x, y) { poses[id] = { a: 0, x: x, y: y }; };

  // ---------- 0. timeline: dated key texts on an axis, measured series below ----------
  var TLPOS = null;
  function timelinePos() {
    if (TLPOS) return TLPOS;
    TLPOS = {};
    var W = 226, GAP = 8, ROWS = 6;
    [[function (p) { return p.date < '2022'; }, 36, 1012], [function (p) { return p.date >= '2022'; }, 1022, 1890]].forEach(function (zone) {
      var list = D.timeline.papers.filter(zone[0]).sort(function (a, b) { return a.x - b.x; }), rows = [];
      list.forEach(function (p, i) { var r = ROWS - 1 - (i % ROWS); (rows[r] = rows[r] || []).push(p); });
      rows.forEach(function (row, r) {
        var xs = [];
        row.forEach(function (p, i) { xs[i] = Math.max(p.x - W / 2, i ? xs[i - 1] + W + GAP : zone[1]); });
        for (var i = row.length - 1; i >= 0; i--) xs[i] = Math.min(xs[i], i === row.length - 1 ? zone[2] - W : xs[i + 1] - W - GAP);
        row.forEach(function (p, i) { TLPOS[p.id] = { x: xs[i] + W / 2, y: 150 + r * 76 }; });
      });
    });
    return TLPOS;
  }
  var CPOS = null;
  function conceptPos() { if (!CPOS) { CPOS = {}; var L = concepts(true); Object.keys(L.poses).forEach(function (k) { if (k.charAt(0) === 'c') CPOS[k.slice(2)] = L.poses[k]; }); } return CPOS; }
  function timeline() {
    var poses = {}, edges = [], P = timelinePos(), CP = conceptPos();
    poses['l:tlchart'] = { x: 960, y: 815, z: 1, skin: 'x', shadow: false };
    D.timeline.papers.forEach(function (p) {
      var c = p.links.length ? CP[p.links[0].c] : null, q = P[p.id];
      poses[p.sid] = { x: q.x, y: q.y, z: 12 + (q.y % 7), skin: 'card', fromX: c ? c.x : undefined, fromY: c ? c.y : undefined };
      poses['tk:' + p.id] = { x: p.x, y: M.TL.y, z: 3, skin: 'x', shadow: false, pick: false };
      edges.push({ a: p.sid, b: 'tk:' + p.id, color: [0.91, 0.455, 0.196], alpha: 0.55, width: 1.8 });
    });
    // Concept cards wait folded inside their first paper.
    D.concepts.forEach(function (c) { var p = c.papers[0]; if (p) hideAt(poses, 'c:' + c.id, P[p.id].x, P[p.id].y); });
    return { poses: poses, edges: edges, dur: 1500 };
  }

  // ---------- 1. concepts: scattered cards filling the 16:9 ----------
  function concepts(bare) {
    var poses = {}, r = rng(20261127);
    conceptsByFam.forEach(function (c, i) {
      var col = i % 4, row = Math.floor(i / 4);
      var z = 10 + r() * 120, k = (2166 - z) / 2166; // keep the on-screen grid despite the perspective
      var x = 268 + col * 461 + (r() - 0.5) * 40, y = 248 + row * 222 + (r() - 0.5) * 22;
      poses['c:' + c.id] = { x: 960 + (x - 960) * k, y: 540 + (y - 540) * k, z: z, s: 0.9, rot: (r() - 0.5) * 0.14, skin: 'card' };
    });
    if (!bare) {
      // Papers tighten into the concept they belong to; concept cards grow out of their first paper.
      var P = timelinePos();
      D.timeline.papers.forEach(function (p) { var c = p.links.length ? poses['c:' + p.links[0].c] : null; if (c) hideAt(poses, p.sid, c.x, c.y); });
      D.concepts.forEach(function (c) { var p = c.papers[0], q = poses['c:' + c.id]; if (p) { q.fromX = P[p.id].x; q.fromY = P[p.id].y; } });
    }
    return { poses: poses, edges: [], sway: true, dur: 1500 };
  }

  // ---------- 2. graph ----------
  var BOX = { x0: 40, x1: 1880, y0: 128, y1: 1036 };
  function relax(nodes, links, iters, cx, cy, pack) {
    for (var it = 0; it < iters; it++) {
      var k = pack ? 0 : 1 - it / iters;
      links.forEach(function (l) {
        var a = l.a, b = l.b, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - l.len) / d * l.k * 0.5;
        if (!a.fixed) { a.x += dx * f; a.y += dy * f; } if (!b.fixed) { b.x -= dx * f; b.y -= dy * f; }
      });
      for (var i = 0; i < nodes.length; i++) for (var j = i + 1; j < nodes.length; j++) {
        var p = nodes[i], q = nodes[j]; if (p.fixed && q.fixed) continue;
        var ddx = q.x - p.x, ddy = q.y - p.y, ox = (p.w + q.w) / 2 + (pack ? 10 : 18) - Math.abs(ddx), oy = (p.h + q.h) / 2 + (pack ? 8 : 14) - Math.abs(ddy);
        if (ox > 0 && oy > 0) {
          var sp = p.fixed ? 0 : (q.fixed ? 1 : 0.5), sq = q.fixed ? 0 : (p.fixed ? 1 : 0.5);
          if (ox < oy * 1.6) { var sx = ddx >= 0 ? 1 : -1; p.x -= sx * ox * sp; q.x += sx * ox * sq; } else { var sy = ddy >= 0 ? 1 : -1; p.y -= sy * oy * sp; q.y += sy * oy * sq; }
        } else if (k > 0.3) { // soft repulsion while the layout is still warm
          var d2 = ddx * ddx + ddy * ddy + 100, rf = 2600 * k / d2;
          if (!p.fixed) { p.x -= ddx * rf; p.y -= ddy * rf; } if (!q.fixed) { q.x += ddx * rf; q.y += ddy * rf; }
        }
      }
      nodes.forEach(function (n) {
        if (n.fixed) return;
        if (!pack) { n.x += (cx - n.x) * 0.0025; n.y += (cy - n.y) * 0.006; }
        n.x = Math.min(BOX.x1 - n.w / 2, Math.max(BOX.x0 + n.w / 2, n.x)); n.y = Math.min(BOX.y1 - n.h / 2, Math.max(BOX.y0 + n.h / 2, n.y));
      });
    }
  }
  var SIZE = { c: [250, 70], t: [220, 64], p: [150, 108], o: [200, 46], r: [300, 38], s: [300, 38] };
  function baseGraph() {
    if (ST.base) return;
    var r = rng(7), nodes = [], by = {}, links = [], cx = 960, cy = 590;
    var add = function (id, x, y) { var k = id.charAt(0), n = { id: id, x: x, y: y, w: SIZE[k][0], h: SIZE[k][1] }; nodes.push(n); by[id] = n; return n; };
    conceptsByFam.forEach(function (c, i) { var a = -Math.PI / 2 + 2 * Math.PI * (i + 0.5) / conceptsByFam.length; add('c:' + c.id, cx + Math.cos(a) * 720, cy + Math.sin(a) * 370); });
    D.talks.forEach(function (t) {
      var pc = by['c:' + t.primary], n = add('t:' + t.id, cx + (pc.x - cx) * 0.55 + (r() - 0.5) * 60, cy + (pc.y - cy) * 0.55 + (r() - 0.5) * 60);
      t.links.forEach(function (l) { links.push({ a: n, b: by['c:' + l.c], len: l.c === t.primary ? 170 : 300, k: l.c === t.primary ? 0.5 : 0.06 * l.score }); });
      t.speakers.forEach(function (s, i) { var p = add('p:' + s, n.x + (n.x - pc.x) * 0.3 + (r() - 0.5) * 80 + i * 60, n.y + (n.y - pc.y) * 0.3 + (r() - 0.5) * 80); links.push({ a: p, b: n, len: 120, k: 0.6 }); });
    });
    relax(nodes, links, 700, cx, cy);
    relax(nodes, [], 1500, cx, cy, true); // final packing: remove every remaining overlap
    nodes.forEach(function (n) { ST.pos[n.id] = { x: n.x, y: n.y }; });
    ST.base = true;
  }
  // Place satellites (orgs, references) around their parent, relaxed against what is already shown.
  function placeSatellites(ids, parentId, shown) {
    var todo = ids.filter(function (id) { return !ST.pos[id]; }); if (!todo.length) return;
    var par = ST.pos[parentId], ang = Math.atan2(par.y - 590, par.x - 960), nodes = [];
    shown.forEach(function (id) { if (ST.pos[id]) { var k = id.charAt(0); nodes.push({ id: id, x: ST.pos[id].x, y: ST.pos[id].y, w: SIZE[k][0], h: SIZE[k][1], fixed: true }); } });
    var links = [], pn = nodes.filter(function (n) { return n.id === parentId; })[0];
    todo.forEach(function (id, i) {
      var k = id.charAt(0), a = ang + (i - (todo.length - 1) / 2) * 0.5, n = { id: id, x: par.x + Math.cos(a) * 170, y: par.y + Math.sin(a) * 110, w: SIZE[k][0], h: SIZE[k][1] };
      nodes.push(n); if (pn) links.push({ a: n, b: pn, len: 130, k: 0.2 });
    });
    relax(nodes, links, 90, par.x, par.y); relax(nodes, [], 120, par.x, par.y, true);
    nodes.forEach(function (n) { if (!n.fixed) ST.pos[n.id] = { x: n.x, y: n.y }; });
  }
  function graphVisible() {
    var vis = new Set();
    D.concepts.forEach(function (c) { vis.add('c:' + c.id); });
    D.talks.forEach(function (t) {
      if (ST.foldedConcepts.has(t.primary)) return;
      vis.add('t:' + t.id);
      if (!ST.foldedTalks.has(t.id)) t.speakers.forEach(function (s) { vis.add('p:' + s); });
    });
    return vis;
  }
  function graph() {
    baseGraph();
    var poses = {}, edges = [], vis = graphVisible(), P = ST.pos;
    D.people.forEach(function (p) {
      if (!vis.has('p:' + p.id) || !ST.openPeople.has(p.id)) return;
      placeSatellites(p.orgs.map(function (x) { return 'o:' + x.o; }), 'p:' + p.id, Array.from(vis));
      p.orgs.forEach(function (x) { vis.add('o:' + x.o); edges.push({ a: 'p:' + p.id, b: 'o:' + x.o, color: GREY, alpha: 0.6, width: 2 }); });
    });
    D.concepts.forEach(function (c) {
      var ids = c.founding.concat(c.studies).map(function (r) { return r.id; });
      if (ST.refsOpen.has(c.id)) {
        placeSatellites(ids, 'c:' + c.id, Array.from(vis));
        ids.forEach(function (id) { vis.add(id); edges.push({ a: 'c:' + c.id, b: id, color: rgb(M.fam[c.family].color), alpha: 0.7, width: 2 }); });
      }
      ids.forEach(function (id) { if (vis.has(id)) poses[id] = { x: P[id].x, y: P[id].y, z: 30, s: 0.68, skin: 'row', fromX: P['c:' + c.id].x, fromY: P['c:' + c.id].y, drag: true }; else hideAt(poses, id, P['c:' + c.id].x, P['c:' + c.id].y); });
      poses['c:' + c.id] = { x: P['c:' + c.id].x, y: P['c:' + c.id].y, z: 12, skin: ST.foldedConcepts.has(c.id) ? 'pillF' : 'pill', drag: true };
    });
    D.talks.forEach(function (t) {
      var id = 't:' + t.id, par = P['c:' + t.primary];
      if (!vis.has(id)) { hideAt(poses, id, par.x, par.y); return; }
      poses[id] = { x: P[id].x, y: P[id].y, z: 18, skin: ST.foldedTalks.has(t.id) ? 'nodeF' : 'node', fromX: par.x, fromY: par.y, drag: true };
      t.links.forEach(function (l) { edges.push({ a: id, b: 'c:' + l.c, color: NAVY, alpha: l.conf === 'EXTRACTED' ? 0.5 : 0.3, width: l.conf === 'EXTRACTED' ? 2.6 : 2, dash: l.conf !== 'EXTRACTED' }); });
    });
    D.people.forEach(function (p) {
      var id = 'p:' + p.id, tp = P['t:' + p.talks[0]];
      if (!vis.has(id)) { hideAt(poses, id, tp.x, tp.y); hideAt(poses, 'pc:' + p.id, tp.x, tp.y); return; }
      poses[id] = { x: P[id].x, y: P[id].y - 12, z: 26, s: 0.28, skin: 'face', fromX: tp.x, fromY: tp.y, drag: true };
      poses['pc:' + p.id] = { x: P[id].x, y: P[id].y + 38, z: 26, s: 0.9, skin: 'tag', shadow: false, pick: false };
      p.talks.forEach(function (tid) { if (vis.has('t:' + tid)) edges.push({ a: id, b: 't:' + tid, color: ORANGE, alpha: 0.9, width: 2.8 }); });
    });
    D.orgs.forEach(function (o) {
      var id = 'o:' + o.id; var par = o.people.length ? P['p:' + o.people[0].p] : { x: 960, y: 590 };
      if (vis.has(id)) poses[id] = { x: P[id].x, y: P[id].y, z: 22, skin: 'node', fromX: par.x, fromY: par.y, drag: true }; else hideAt(poses, id, par.x, par.y);
    });
    return { poses: poses, edges: edges, sway: true, dur: 1500 };
  }
  M.graphNeighbours = function (id) {
    var set = new Set([id]), k = id.charAt(0), key = id.slice(id.indexOf(':') + 1);
    if (k === 'c') { M.concept[key].talks.forEach(function (x) { set.add('t:' + x.t); M.talk[x.t].speakers.forEach(function (s) { set.add('p:' + s); set.add('pc:' + s); }); }); M.concept[key].founding.concat(M.concept[key].studies).forEach(function (r) { set.add(r.id); }); }
    if (k === 't') { M.talk[key].links.forEach(function (l) { set.add('c:' + l.c); }); M.talk[key].speakers.forEach(function (s) { set.add('p:' + s); set.add('pc:' + s); }); }
    if (k === 'p') { set.add('pc:' + key); M.person[key].talks.forEach(function (t) { set.add('t:' + t); M.talk[t].links.forEach(function (l) { set.add('c:' + l.c); }); }); M.person[key].orgs.forEach(function (x) { set.add('o:' + x.o); }); }
    if (k === 'o') { M.org[key].people.forEach(function (x) { set.add('p:' + x.p); set.add('pc:' + x.p); }); }
    if (k === 'r' || k === 's') set.add('c:' + M.ref[id].concept);
    return set;
  };

  // ---------- 3-4. founding articles / application studies, by concept ----------
  function refsView(kind) {
    var poses = {};
    conceptsByFam.forEach(function (c, i) {
      var x = 40 + (i % 4) * 462, y = 118 + Math.floor(i / 4) * 231, px = x + 104, py = y + 30;
      poses['c:' + c.id] = { x: px, y: py, z: 14, s: 0.82, skin: 'pill' };
      var show = kind === 'founding' ? c.founding : c.studies, other = kind === 'founding' ? c.studies : c.founding;
      show.forEach(function (r, j) { poses[r.id] = { x: x + 208, y: y + 92 + j * 55, z: 8 + j * 2, s: 0.94, skin: 'row', fromX: px, fromY: py }; });
      other.forEach(function (r) { hideAt(poses, r.id, px, py); });
    });
    return { poses: poses, edges: [] };
  }

  // ---------- 5. people: just the faces, as the speakers page of dev-mtl.ca ----------
  function people() {
    var poses = {}, rows = [8, 7, 7], i = 0;
    rows.forEach(function (n, r) {
      for (var k = 0; k < n; k++, i++) {
        var p = D.people[i]; if (!p) return;
        var x = 960 + (k - (n - 1) / 2) * 232, y = 232 + r * 298;
        poses['p:' + p.id] = { x: x, y: y, z: 16, s: 0.74, skin: 'face' };
        poses['pc:' + p.id] = { x: x, y: y + 136, z: 4, skin: 'name', shadow: false };
      }
    });
    return { poses: poses, edges: [] };
  }
  // ---------- 6-7. bios (dev/mtl) and LinkedIn summaries: same faces, text beside ----------
  function bios(key) {
    var poses = {};
    D.people.forEach(function (p, i) {
      var x = 34 + (i % 4) * 466, y = 116 + Math.floor(i / 4) * 151;
      poses['p:' + p.id] = { x: x + 62, y: y + 68, z: 16, s: 0.45, skin: 'face' };
      poses['pc:' + p.id] = { x: x + 130 + 168, y: y + 76, z: 4, skin: key, shadow: false };
    });
    return { poses: poses, edges: [] };
  }
  // ---------- 8. companies and communities ----------
  function companies() {
    var poses = {}, edges = [], home = {};
    D.orgs.forEach(function (o, i) {
      var x = 195 + (i % 6) * 306, y = 222 + Math.floor(i / 6) * 228;
      poses['o:' + o.id] = { x: x, y: y, z: 10, skin: 'card' };
      home[o.id] = { x: x, y: y, n: 0 };
    });
    var n = D.orgs.length, nx = 195 + (n % 6) * 306, ny = 222 + Math.floor(n / 6) * 228;
    poses['l:noorg'] = { x: nx, y: ny - 62, z: 2, skin: 'note', shadow: false, pick: false };
    D.people.forEach(function (p) {
      if (!p.orgs.length) { var k = M.noOrg.indexOf(p); poses['p:' + p.id] = { x: nx - 80 + k * 80, y: ny + 6, z: 24, s: 0.29, skin: 'face' }; return; }
      var h = home[p.orgs[0].o];
      poses['p:' + p.id] = { x: h.x + 108 - h.n * 56, y: h.y + 78, z: 24, s: 0.27, skin: 'face' }; h.n++;
    });
    return { poses: poses, edges: edges };
  }
  // ---------- 9. talks: navy cards carrying the speakers' faces ----------
  function talks() {
    var poses = {};
    D.talks.forEach(function (t, i) {
      var x = 30 + (i % 4) * 466 + 223, y = 124 + Math.floor(i / 4) * 183 + 80;
      poses['t:' + t.id] = { x: x, y: y, z: 10, skin: 'card' };
      t.speakers.forEach(function (s, k) { poses['p:' + s] = { x: x - 223 + 60 + k * 46, y: y + (t.speakers.length > 1 ? (k ? 12 : -12) : 0), z: 24 + k, s: 0.36, skin: 'face' }; });
    });
    return { poses: poses, edges: [], dur: 1500 };
  }
  // ---------- 10. agenda: time rows by track ----------
  // Rows, cards and break lines are packed so the grid ends high enough to leave the bottom strip
  // free: the end-links band (see .jn-end in journee.css) sits right under the grid, clear of the
  // step dots (bottom-left) and of the deck chrono (bottom-right). pitch = card + break line, so
  // nothing overlaps by construction.
  function agenda() {
    var poses = {}, S = 0.87, colX = function (tr) { return 433 + (tr - 1) * 544; }, y0 = 200, pitch = 106.5;
    [1, 2, 3].forEach(function (n) { poses['l:track:' + n] = { x: colX(n), y: 124, z: 2, s: 0.85, skin: 'x', shadow: false, pick: false }; });
    M.times.forEach(function (tm, r) { poses['l:time:' + tm] = { x: 96, y: y0 + r * pitch, z: 2, s: 0.95, skin: 'x', shadow: false, pick: false }; });
    D.talks.forEach(function (t) {
      var r = M.times.indexOf(t.time), y = y0 + r * pitch, wide = t.track === 0, x = wide ? 977 : colX(t.track), left = x - (wide ? 1716 : 560) * S / 2;
      poses['t:' + t.id] = { x: x, y: y, z: 10, s: S, skin: wide ? 'wide' : 'slot' };
      t.speakers.forEach(function (s, k) { poses['p:' + s] = { x: left + (54 + k * 44) * S, y: y + (t.speakers.length > 1 ? (k ? 10 : -10) : 0), z: 24 + k, s: 0.3, skin: 'face' }; });
    });
    D.breaks.forEach(function (b) {
      var after = -1; M.times.forEach(function (tm, r) { if (tm < b.time) after = r; });
      poses['l:break:' + b.time] = { x: 977, y: y0 + after * pitch + pitch / 2, z: 1, s: S, skin: 'x', shadow: false, pick: false };
    });
    return { poses: poses, edges: [], dur: 1500 };
  }

  var VIEWS = { timeline: timeline, concepts: function () { return concepts(); }, graph: graph, founding: function () { return refsView('founding'); }, studies: function () { return refsView('studies'); }, people: people,
    bios: function () { return bios('bio'); }, linkedin: function () { return bios('li'); }, companies: companies, talks: talks, agenda: agenda };
  M.layout = function (view) { return VIEWS[view](); };
})();
