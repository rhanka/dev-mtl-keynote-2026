// Slide "delegation": the architecture becomes a graph, two contributions, the developer manages the factory.
// Two drawing layers: the line engine (WebGL, Canvas2D fallback) draws the factory; a 2D canvas above it
// draws the graph. The graph is mapped on the board of the factory, so the camera pull-back carries it.
// Every animated value moves from wherever it is towards its target: any transition can be interrupted.
(function () {
  'use strict';
  var W = 1920, H = 1080, ID = 'delegation', NS = 'slide';
  var D = window.DELEGATION_DATA, TERMS = D.terms, F = window.DelegationFactory;
  var INK = '#0b0d32', ACC = '#e87432';
  var FRAME = { // entry frame, agreed with slides/decision (its last frame)
    cards: [[330, 381, 440, 170], [330, 699, 440, 170], [960, 540, 591, 261], [1590, 381, 440, 170], [1590, 699, 440, 170]],
    arrows: [[[550, 381], [607, 381], [607, 483], [664, 483]], [[550, 699], [607, 699], [607, 597], [664, 597]], [[1256, 483], [1313, 483], [1313, 381], [1370, 381]], [[1256, 597], [1313, 597], [1313, 699], [1370, 699]]]
  };
  var VIEWS = { frame: 1, graph: 1, two: 1, manage: 1, dry: 1, org: 1 }, FAR = { manage: 1, dry: 1, org: 1 };
  var DEFAULT_SEQ = D.sequence.slice(), SEQ = DEFAULT_SEQ.slice();
  var el = function (tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  var ease = function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

  function start(root) {
    var params = new URLSearchParams(location.search);
    var reduced = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || params.get('motion') === 'reduce';
    var S = { lang: 'fr', view: null, panel: null, k: 1, leaving: false, phase: 0, hover: null, sel: null, paused: false };
    var T = function (key) { var t = TERMS[key]; return t ? (t[S.lang] != null ? t[S.lang] : t.en) : key; };
    var tr = function (o) { return o == null ? '' : typeof o === 'string' ? o : (o[S.lang] != null ? o[S.lang] : o.en); };

    // ---------- DOM (same skeleton and class names as the journee shell) ----------
    root.classList.add('ss-viewport'); if (reduced) root.classList.add('is-reduced');
    var stage = el('div', 'ss-stage');
    var surface = el('div', 'ss-surface'); surface.setAttribute('tabindex', '0'); surface.setAttribute('aria-label', 'Interactive scene');
    var canvas = el('canvas', 'ss-canvas'); var g2 = el('canvas', 'ss-canvas dg-g2'); surface.appendChild(canvas); surface.appendChild(g2);
    var title = el('button', 'dg-title');
    var two = el('div', 'dg-two'), far = el('div', 'dg-far'), gauges = el('div', 'dg-gauges'), orgBox = el('div', 'dg-org');
    var axis = el('div', 'dg-axis');
    var header = el('header', 'ss-header');
    var logo = el('button', 'ss-logo', D.logo); logo.setAttribute('aria-label', 'First step');
    var nav = el('nav', 'ss-nav'), langBtn = el('button', 'ss-lang');
    header.appendChild(logo); header.appendChild(nav); header.appendChild(langBtn);
    var panel = el('aside', 'ss-panel'), panelBody = el('div', 'ss-panel__body'), panelClose = el('button', 'ss-panel__close', '&times;'); panelClose.setAttribute('aria-label', 'Close');
    panel.appendChild(panelClose); panel.appendChild(panelBody);
    var steps = el('div', 'ss-steps'), hint = el('div', 'ss-hint'), fpsBox = el('div', 'ss-fps');
    [surface, axis, title, two, far, gauges, orgBox, header, panel, steps, hint, fpsBox].forEach(function (n) { stage.appendChild(n); });
    root.appendChild(stage);

    // ---------- engine (factory) ----------
    var E = window.UsineEngine.create({ canvas: canvas, reduced: reduced, force2d: params.get('renderer') === '2d', onFrame: function () { need(); }, lineWidth: 3.4 });
    F.build(E);
    E.setTargets(F.states('graph').parts, F.CAMS.close, 0); E.renderNow();
    var BX = F.BD[0], BZ = F.BD[2];
    var corners = function () { return [E.project(BX - 19, 21.7, BZ), E.project(BX + 19, 21.7, BZ), E.project(BX - 19, 1.2, BZ)]; };
    var c0 = corners(), R0 = { x: c0[0][0], y: c0[0][1], w: c0[1][0] - c0[0][0], h: c0[2][1] - c0[0][1] };

    // ---------- animated values ----------
    var tw = {}; // time tweens: name -> {v, from, to, t0, dur}
    function tween(name, to, dur, delay) { var a = tw[name] || (tw[name] = { v: to, to: to }); if (reduced || !dur) { a.v = a.to = to; a.dur = 0; } else { a.from = a.v; a.to = to; a.t0 = performance.now() + (delay || 0); a.dur = dur; } need(); }
    function val(name) { return tw[name].v; }
    ['mk', 'exit', 'farK', 'twoK', 'chrome'].forEach(function (n) { tw[n] = { v: 0, to: 0, dur: 0 }; });
    var gc = { x: 960, y: 590, z: 1, tx: 960, ty: 590, tz: 1 }; // graph camera (pan / zoom)

    // ---------- graph model ----------
    var classes = D.classes.map(function (c) { return { id: c.id, card: c.card, def: c.def, label: { en: c.en, fr: c.fr }, p: c.p, q: c.q, x: c.p[0], y: c.p[1], dx: 0, dy: 0, fold: 0, foldT: 0, hub: true, hov: 0 }; });
    var cById = {}; classes.forEach(function (c) { cById[c.id] = c; c.members = []; });
    var nodes = D.nodes.map(function (n) { var c = cById[n.c]; var o = { id: n.id, cls: c, src: n, label: n.label, i: c.members.length, hov: 0, dx: 0, dy: 0 }; c.members.push(o); return o; });
    var nById = {}; nodes.forEach(function (n) { nById[n.id] = n; });
    // entities stand around their class; a small force simulation then lets the graph live
    function ringInit() {
      classes.forEach(function (c, ci) {
        var n = c.members.length; c.ring = 108 + 11 * n;
        c.members.forEach(function (m, i) { var t = -1.2 + ci * 0.9 + i / n * 6.2832; m.ox = Math.cos(t) * c.ring; m.oy = Math.sin(t) * c.ring * 0.8; m.vx = m.vy = 0; m.ph = ci * 2.1 + i * 1.3; });
      });
    }
    ringInit();
    var cRel = D.classRelations.map(function (r) { return { a: cById[r.a], b: cById[r.b], label: { en: r.en, fr: r.fr } }; });
    var relType = {}; cRel.forEach(function (r) { relType[r.a.id + '-' + r.b.id] = r; });
    var rels = D.relations.map(function (r) { return { a: nById[r.a], b: nById[r.b], type: relType[r.t], status: r.status }; });
    rels.forEach(function (r) { if (!r.a || !r.b || !r.type) throw new Error('bad relation ' + JSON.stringify(r)); (r.a.peers = r.a.peers || []).push(r.b); (r.b.peers = r.b.peers || []).push(r.a); });

    var ctx = g2.getContext('2d'), pxs = 1;
    var HF = '650 28px "Inter Variable", Inter, system-ui, sans-serif', NF = '500 21px "Inter Variable", Inter, system-ui, sans-serif', LF = '500 19px "Inter Variable", Inter, system-ui, sans-serif';
    function measure() {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.font = HF; classes.forEach(function (c) { c.w = Math.ceil(ctx.measureText(tr(c.label)).width) + 52; c.h = 56; });
      ctx.font = NF; nodes.forEach(function (n) { n.w = Math.ceil(ctx.measureText(tr(n.label)).width) + 32; n.h = 40; });
      ctx.font = LF; cRel.forEach(function (r) { r.lw = Math.ceil(ctx.measureText(tr(r.label)).width) + 16; });
      ctx.restore();
    }

    // ---------- draw ----------
    var raf = 0, lastT = 0, frames = 0, fpsT = 0, fps = 0, drawn = 0;
    function need() { if (!raf && !S.paused) raf = requestAnimationFrame(tick); }
    function chase(o, key, target, k) { var d = target - o[key]; if (Math.abs(d) < 0.0008 * (Math.abs(target) > 4 ? 300 : 1)) { o[key] = target; return false; } o[key] += d * k; return true; }
    function tick(now) {
      raf = 0; if (S.paused) return;
      var dt = Math.min(80, now - (lastT || now)); lastT = now;
      var k = reduced ? 1 : 1 - Math.exp(-dt / 150), active = false, name, a;
      for (name in tw) { a = tw[name]; if (a.dur) { var u = clamp((now - a.t0) / a.dur, 0, 1); a.v = lerp(a.from, a.to, ease(u)); if (u >= 1) { a.v = a.to; a.dur = 0; } else active = true; } }
      var lay = S.view === 'two' ? 'q' : 'p', live = S.view === 'graph' && !reduced;
      if (live) { sim(dt); active = true; }
      classes.forEach(function (c) {
        var free = S.view === 'graph' || S.view === 'frame';
        var wx = live ? Math.sin(simT * 0.31 + c.card * 1.9 + c.p[0]) * 9 : 0, wy = live ? Math.cos(simT * 0.27 + c.p[1]) * 7 : 0; // the classes drift slowly
        if (chase(c, 'x', c[lay][0] + (free ? c.dx : 0) + wx, k)) active = true;
        if (chase(c, 'y', c[lay][1] + (free ? c.dy : 0) + wy, k)) active = true;
        if (chase(c, 'fold', c.foldT, k)) active = true;
        if (chase(c, 'hov', S.hover === c || S.sel === c ? 1 : 0, k)) active = true;
      });
      nodes.forEach(function (n) { if (chase(n, 'hov', S.hover === n || S.sel === n ? 1 : 0, k)) active = true; });
      if (chase(gc, 'x', gc.tx, k)) active = true; if (chase(gc, 'y', gc.ty, k)) active = true; if (chase(gc, 'z', gc.tz, k)) active = true;
      draw();
      drawn++; frames++; if (now - fpsT > 500) { fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; if (fpsBox.classList.contains('is-on')) fpsBox.textContent = fps + ' fps · ' + E.rendererName + ' + Canvas2D'; }
      if (active || E.busy() || drag) need(); else lastT = 0;
    }
    // One step of the force simulation (graph coordinates). Entities: spring to their class, mutual
    // repulsion sized to the labels, a weak pull towards related entities, a slow drift, the stage bounds.
    var simT = 0;
    function sim(dt) {
      simT += dt / 1000;
      var all = classes.concat(nodes), i, j, n, o;
      for (i = 0; i < nodes.length; i++) {
        n = nodes[i]; var c = n.cls; if (c.foldT || n.held) { n.vx = n.vy = 0; continue; }
        var x = c.x + n.ox, y = c.y + n.oy, d = Math.hypot(n.ox, n.oy) || 1, f = 0.05 * (d - c.ring), fx = -n.ox / d * f, fy = -n.oy / d * f;
        for (j = 0; j < all.length; j++) {
          o = all[j]; if (o === n || (!o.hub && o.cls.foldT)) continue;
          var ox = o.hub ? o.x : o.cls.x + o.ox, oy = o.hub ? o.y : o.cls.y + o.oy;
          var u = (x - ox) / ((n.w + o.w) / 2 + 34), v = (y - oy) / ((n.h + o.h) / 2 + 26), nd = Math.hypot(u, v) || 0.01;
          if (nd < 1.5) { var k = (1.5 - nd) * (o.hub ? 9 : 6) / nd; fx += u * k; fy += v * k; }
        }
        for (j = 0; j < cRel.length; j++) { // keep clear of the thick class relations and of their words
          var r = cRel[j]; if (r.a === r.b) continue;
          var ex = r.b.x - r.a.x, ey = r.b.y - r.a.y, t = clamp(((x - r.a.x) * ex + (y - r.a.y) * ey) / (ex * ex + ey * ey || 1), 0, 1), px = x - r.a.x - ex * t, py = y - r.a.y - ey * t;
          var el = Math.hypot(ex, ey) || 1, room = Math.abs(ey / el) * n.w / 2 + Math.abs(ex / el) * n.h / 2 + 24 + (Math.abs(t - 0.5) < 0.2 ? 14 : 0), pd = Math.hypot(px, py) || 0.01; // half extent of the label across the edge
          if (pd < room) { fx += px / pd * (room - pd) * 0.3; fy += py / pd * (room - pd) * 0.3; }
        }
        if (n.peers) for (j = 0; j < n.peers.length; j++) { o = n.peers[j]; fx += (o.cls.x + o.ox - x) * 0.0009; fy += (o.cls.y + o.oy - y) * 0.0009; }
        fx += Math.sin(simT * 0.5 + n.ph) * 0.3; fy += Math.cos(simT * 0.43 + n.ph * 1.7) * 0.3;
        var hw = n.w / 2; if (x - hw < 50) fx += (50 - x + hw) * 0.2; if (x + hw > 1870) fx -= (x + hw - 1870) * 0.2; if (y < 252) fy += (252 - y) * 0.2; if (y > 1000) fy -= (y - 1000) * 0.2;
        n.vx = clamp((n.vx + fx) * 0.8, -14, 14); n.vy = clamp((n.vy + fy) * 0.8, -14, 14); n.ox += n.vx; n.oy += n.vy;
      }
    }
    // A thin edge bends around the labels that stand on its way: returns the control point of a quadratic curve.
    function route(a, b) {
      var x0 = a.X, y0 = a.Y, x1 = b.X, y1 = b.Y, dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2), nx = -dy / L, ny = dx / L, off = 0, all = classes.concat(nodes), i, n;
      for (i = 0; i < all.length; i++) {
        n = all[i]; if (n === a || n === b || n.A < 0.3) continue;
        var t = ((n.X - x0) * dx + (n.Y - y0) * dy) / L2; if (t < 0.06 || t > 0.94) continue;
        var qx = x0 + dx * t, qy = y0 + dy * t, u = (qx - n.X) / (n.Wd / 2 + 26), v = (qy - n.Y) / (n.Ht / 2 + 26), nd = Math.hypot(u, v);
        if (nd < 1) { var side = (qx - n.X) * nx + (qy - n.Y) * ny >= 0 ? 1 : -1; off += side * (1 - nd) * (n.Ht / 2 + 30) * Math.sin(Math.PI * t); }
      }
      off = clamp(off, -48, 48);
      return [(x0 + x1) / 2 + nx * off * 2, (y0 + y1) / 2 + ny * off * 2];
    }
    function curve(a, b, pa, pb, hs) { // draws a -> b, returns the middle of the curve
      var c = route(a, b), p0 = edgeClip(a, c[0], c[1], pa), p1 = edgeClip(b, c[0], c[1], pb);
      ctx.beginPath(); ctx.moveTo(p0[0], p0[1]); ctx.quadraticCurveTo(c[0], c[1], p1[0], p1[1]); ctx.stroke(); head(c[0], c[1], p1[0], p1[1], hs);
      return [0.25 * p0[0] + 0.5 * c[0] + 0.25 * p1[0], 0.25 * p0[1] + 0.5 * c[1] + 0.25 * p1[1]];
    }
    function rr(x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function head(ax, ay, bx, by, s) { var dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L; ctx.beginPath(); ctx.moveTo(bx - dx * s - dy * s * 0.55, by - dy * s + dx * s * 0.55); ctx.lineTo(bx, by); ctx.lineTo(bx - dx * s + dy * s * 0.55, by - dy * s - dx * s * 0.55); ctx.stroke(); }
    function edgeClip(n, tx, ty, pad) { var dx = tx - n.X, dy = ty - n.Y, hw = n.Wd / 2 + pad, hh = n.Ht / 2 + pad, t = Math.min(dx ? hw / Math.abs(dx) : 1e9, dy ? hh / Math.abs(dy) : 1e9); t = Math.min(t, 1); return [n.X + dx * t, n.Y + dy * t]; }
    // geometry of every node for this frame (graph coordinates), with the entry morph applied
    function place() {
      var mk = val('mk'), sm = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
      var e = sm(mk / 0.62), u = sm((mk - 0.5) / 0.5); // first the cards become the classes, then the entities come out of them
      classes.forEach(function (c) {
        var card = FRAME.cards[c.card];
        c.X = lerp(card[0], c.x, e); c.Y = lerp(card[1], c.y, e); c.Wd = lerp(card[2], c.w, e); c.Ht = lerp(card[3], c.h, e); c.R = lerp(6, 28, e); c.A = 1;
        c.members.forEach(function (m) {
          var f = 1 - (1 - c.fold) * u;
          m.X = c.X + (m.ox + m.dx) * (1 - f); m.Y = c.Y + (m.oy + m.dy) * (1 - f); m.Wd = lerp(m.w, c.w * 0.6, f); m.Ht = m.h; m.R = 20; m.A = 1 - f;
        });
      });
    }
    function draw() {
      var cw = g2.width, ch = g2.height, mk = val('mk'), ex = val('exit'), farK = val('farK');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cw, ch);
      if (ex >= 1) return;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      // board mapping (identity with the close camera), then the graph camera
      var c = corners(); if (!c[0] || !c[1] || !c[2]) return;
      var a = (c[1][0] - c[0][0]) / R0.w, b = (c[1][1] - c[0][1]) / R0.w, cc = (c[2][0] - c[0][0]) / R0.h, d = (c[2][1] - c[0][1]) / R0.h;
      var e = c[0][0] - a * R0.x - cc * R0.y, f = c[0][1] - b * R0.x - d * R0.y, sc = Math.sqrt(Math.abs(a * d - b * cc));
      if (Math.abs(sc - 1) < 0.002 && Math.abs(b) < 0.002) { a = d = 1; b = cc = e = f = 0; sc = 1; }
      ctx.setTransform(pxs * a, pxs * b, pxs * cc, pxs * d, pxs * e, pxs * f);
      ctx.translate(960 - gc.x * gc.z, 590 - gc.y * gc.z); ctx.scale(gc.z, gc.z);
      var thin = Math.pow(Math.max(sc, 0.05), -0.75);            // keep strokes visible when the graph is small
      var txt = clamp((sc - 0.5) / 0.3, 0, 1) * clamp((mk - 0.35) / 0.5, 0, 1); // labels fade with distance and during the entry morph
      ctx.globalAlpha = 1 - ex;
      var ga = 1 - ex;
      place();
      // the entry frame: four elbow arrows and the thick left edge of the cards
      if (mk < 0.999) {
        var fa = clamp(1 - mk * 2.2, 0, 1);
        if (fa > 0) {
          ctx.globalAlpha = fa * ga; ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 3;
          FRAME.arrows.forEach(function (p) { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (var i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); ctx.stroke(); head(p[2][0], p[2][1], p[3][0], p[3][1], 24); });
        }
      }
      // class relations
      ctx.strokeStyle = INK; ctx.fillStyle = INK;
      var ra = clamp((mk - 0.3) / 0.6, 0, 1);
      cRel.forEach(function (r) {
        ctx.globalAlpha = ra * ga; ctx.lineWidth = 3 * thin;
        if (r.a === r.b) { // "depends on": a loop on the class itself, shown when the class is folded
          ctx.globalAlpha = ra * ga * r.a.fold; if (ctx.globalAlpha < 0.01) return;
          var lx = r.a.X + r.a.Wd / 2 - 10, ly = r.a.Y - r.a.Ht / 2 - 4;
          ctx.beginPath(); ctx.arc(lx, ly, 26, Math.PI * 0.62, Math.PI * 2.1); ctx.stroke(); head(lx + 30, ly - 14, lx + 25.6, ly + 4.6, 13 * Math.min(thin, 2.2));
          r.mx = lx + 4; r.my = ly - 46; return;
        }
        var mid = curve(r.a, r.b, 3, 7, 17 * Math.min(thin, 2.2)); r.mx = mid[0]; r.my = mid[1];
      });
      // spokes and instance relations
      ctx.lineWidth = 1.7 * thin;
      classes.forEach(function (cl) { cl.members.forEach(function (m) { if (m.A < 0.02) return; ctx.globalAlpha = 0.5 * m.A * ra * ga; ctx.beginPath(); ctx.moveTo(cl.X, cl.Y); ctx.lineTo(m.X, m.Y); ctx.stroke(); }); });
      rels.forEach(function (r) {
        var al = r.a.A * r.b.A * ra; if (al < 0.02) return;
        var hot = Math.max(r.a.hov, r.b.hov);
        ctx.globalAlpha = (0.34 + 0.66 * hot) * al * ga; ctx.strokeStyle = hot > 0.5 ? ACC : INK; ctx.lineWidth = (1.7 + 1.5 * hot) * thin;
        var mid = curve(r.a, r.b, 2, 5, 12); r.mx = mid[0]; r.my = mid[1]; r.hot = hot * al;
      });
      ctx.strokeStyle = INK;
      // nodes: instances, then classes
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      function node(n, hubNode) {
        if (n.A < 0.02) return;
        ctx.globalAlpha = n.A * ga; ctx.fillStyle = '#fff'; ctx.strokeStyle = n.hov > 0.5 ? ACC : INK; ctx.lineWidth = (hubNode ? 3.4 : lerp(3.4, 2.4, mk)) * (mk < 0.999 ? 1 : thin);
        rr(n.X - n.Wd / 2, n.Y - n.Ht / 2, n.Wd, n.Ht, n.R); ctx.fill(); ctx.stroke();
        if (mk < 0.999) { var ba = clamp(1 - mk * 2.2, 0, 1); if (ba > 0) { ctx.globalAlpha = ba * ga; ctx.fillStyle = INK; ctx.fillRect(n.X - n.Wd / 2, n.Y - n.Ht / 2, 7, n.Ht); } }
        if (txt > 0.02) { ctx.globalAlpha = n.A * txt * ga; ctx.fillStyle = INK; ctx.font = hubNode ? HF : NF; ctx.fillText(tr(n.label), n.X, n.Y + 1); }
      }
      nodes.forEach(function (n) { node(n, false); });
      classes.forEach(function (n) { node(n, true); });
      // relation words
      if (txt > 0.02) {
        ctx.font = LF;
        var word = function (r, al, col) { if (al < 0.02) return; var s = tr(r.label || r.type.label), w = r.lw || r.type.lw; ctx.globalAlpha = al * ga; ctx.fillStyle = '#fff'; rr(r.mx - w / 2, r.my - 14, w, 28, 8); ctx.fill(); ctx.fillStyle = col; ctx.fillText(s, r.mx, r.my + 1); };
        cRel.forEach(function (r) { word(r, txt * ra * (r.a === r.b ? r.a.fold : 1), INK); });
        rels.forEach(function (r) { if (r.hot > 0.05) word(r, txt * r.hot, ACC); });
      }
      // leaders of the far view (stage coordinates)
      ctx.setTransform(pxs, 0, 0, pxs, 0, 0);
      var ho = E.byId.console.cur.o * ga, hp = ho > 0.02 ? E.project(F.ANCHORS.hero[0], F.ANCHORS.hero[1], F.ANCHORS.hero[2]) : null;
      if (hp) { // the developer: the drawn character of the bio slide, standing at the control desk
        var ht = E.clock(); ctx.globalAlpha = ho;
        window.DevHero.draw(ctx, { x: hp[0], y: hp[1], s: 0.4, aL: 0.25, eL: 0.3, aR: 1.95 + Math.sin(ht * 1.3) * 0.08, eR: -0.25, bob: reduced ? 0 : Math.sin(ht * 1.7) * 3, blink: !reduced && ht % 4.2 < 0.14, mood: S.view === 'dry' ? -1 : 1, face: 1 });
      }
      if (farK > 0.01) {
        ctx.globalAlpha = farK * ga; ctx.lineWidth = 2.4; ctx.strokeStyle = INK;
        farLabels.forEach(function (l) {
          var p = E.project(l.at[0], l.at[1], l.at[2]); if (!p) return;
          var lx = p[0] + l.off[0], ly = p[1] + l.off[1];
          l.node.style.transform = 'translate(' + lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px) translate(-50%,-100%)';
          ctx.strokeStyle = l.acc ? ACC : INK; ctx.beginPath(); ctx.moveTo(lx, ly + 2); ctx.lineTo(p[0], p[1]); ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p[0], p[1], 5, 0, 6.3); ctx.fill(); ctx.stroke();
        });
      }
      ctx.globalAlpha = 1;
    }

    // ---------- far view labels, gauges ----------
    var farLabels = [
      { id: 'know', at: F.ANCHORS.know, off: [-10, -46] }, { id: 'design', at: F.ANCHORS.design, off: [-40, -92] }, { id: 'decide', at: F.ANCHORS.decide, off: [60, -150] },
      { id: 'delegate', at: F.ANCHORS.delegate, off: [-135, 92] }, { id: 'dev', at: F.ANCHORS.dev, off: [-170, 30], acc: true }
    ];
    farLabels.forEach(function (l, i) { l.node = el('div', 'dg-lab' + (l.acc ? ' dg-lab--dev' : '')); l.node.dataset.n = l.acc ? '' : String(i + 1); far.appendChild(l.node); });
    var GA = ['tokens', 'compute', 'network'], gaugeEls = {};
    var LEVELS = { manage: [0.86, 0.8, 0.9], org: [0.58, 0.64, 0.7] }, DRYL = [[0.86, 0.8, 0.9], [0.06, 0.1, 0.14]];
    function buildFar() {
      farLabels.forEach(function (l) { l.node.innerHTML = (l.acc ? '' : '<b>' + l.node.dataset.n + '</b>') + esc(T('m.' + l.id)); });
      gauges.innerHTML = '<div class="dg-count"><span class="dg-count__n"></span> ' + esc(T('ga.agents')) + '</div>' + GA.map(function (g) { return '<div class="dg-gauge" data-g="' + g + '"><span class="dg-gauge__l">' + esc(T('ga.' + g)) + '</span><span class="dg-gauge__bar"><i></i><em></em></span><span class="dg-gauge__s">' + esc(T('ga.short')) + '</span></div>'; }).join('') + '<div class="dg-gauges__note">' + esc(T('ga.note')) + '</div>';
      GA.forEach(function (g) { gaugeEls[g] = gauges.querySelector('[data-g="' + g + '"]'); });
      orgBox.innerHTML = '<div class="dg-org__row">' + ['o.b1', 'o.b2', 'o.b3'].map(function (k) { return '<span class="dg-pill">' + esc(T(k)) + '</span>'; }).join('') + '</div><div class="dg-org__first">' + esc(T('o.first')) + '</div><button class="dg-org__gain">' + esc(T('o.gain')) + ' <span class="dg-chip">' + esc(T('st.view')) + '</span></button><button type="button" class="dg-org__src">' + esc(T('o.src')) + '</button>';
      orgBox.querySelector('.dg-org__gain').addEventListener('click', function () { openPanel({ type: 'view' }); });
      orgBox.querySelector('.dg-org__src').addEventListener('click', function () { openPanel({ type: 'view' }); });
      setGauges();
    }
    function levels() { if (S.view === 'dry') { var u = S.phase / (F.DRY.length - 1); return DRYL[0].map(function (v, i) { return lerp(v, DRYL[1][i], u); }); } return LEVELS[S.view] || LEVELS.manage; }
    function count() { return S.view === 'dry' ? F.DRY[S.phase] : S.view === 'org' ? 24 : 12; }
    function setGauges() {
      var L = levels();
      GA.forEach(function (g, i) { var n = gaugeEls[g]; if (!n) return; n.querySelector('i').style.width = (L[i] * 100).toFixed(1) + '%'; n.classList.toggle('is-low', L[i] < 0.3); n.classList.toggle('is-out', L[i] < 0.16); n.classList.toggle('is-org', S.view === 'org'); });
      var c = gauges.querySelector('.dg-count__n'); if (c) c.textContent = count();
      F.SC.dry = S.view === 'dry' ? 1 - Math.min.apply(null, L) : 0;
    }

    // ---------- chapter "two" ----------
    var ICONS = {
      f1: '<path d="M14 20h30a10 10 0 0 1 10 10v50a10 10 0 0 0-10-8H14zM94 20H64a10 10 0 0 0-10 10v50a10 10 0 0 1 10-8h30z"/><path d="M22 58l8-24 8 24M25 50h10M68 36h14M68 48h18M68 60h10"/>',
      f2: '<rect x="12" y="14" width="32" height="24" rx="4"/><rect x="64" y="14" width="32" height="24" rx="4"/><rect x="38" y="64" width="32" height="24" rx="4"/><path d="M44 26h20M28 38v12h26v14M80 38v12H54"/>',
      f3: '<rect x="12" y="14" width="84" height="72" rx="6"/><path d="M12 32h84M22 23h2M32 23h2M42 46L28 58l14 12M66 46l14 12-14 12M58 42L50 76"/>',
      f4: '<rect x="12" y="18" width="84" height="56" rx="6"/><path d="M46 34v24l22-12zM30 90h48M54 74v16"/>'
    };
    var STAMP_SVG = '<svg class="dg-stamp__frame" viewBox="0 0 842 104" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M14 4.5 C210 2.8, 460 5.4, 828 3.6 Q838.5 3.8 838.2 14 C839.4 42, 837.5 68, 838.4 90 Q838.2 100.2 827 100.4 C690 101.5, 595 99.6, 548 100.5 M526 100.4 C340 101.2, 160 99.2, 14 100.2 Q3.6 100 3.8 89.5 C2.8 61, 4.6 34, 3.6 14 Q3.8 4.6 14 4.5" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<path d="M18 10.2 C260 9.4, 560 10.8, 824 9.8 Q832 10 832 18 C832.6 46, 831.4 68, 832 86 Q832 94.2 823.5 94.4 C560 95.2, 260 93.8, 18 94.4 Q9.8 94.2 9.8 86 C9.2 60, 10.4 36, 9.8 18 Q9.8 10.2 18 10.2" fill="none" stroke="currentColor" stroke-width="1.5" stroke-opacity=".52" stroke-linecap="round" stroke-linejoin="round"/>' +
      '</svg>';
    function buildTwo() {
      var chip = function (lib, url, show, note) { return '<a class="dg-link' + (note ? ' dg-link--note' : '') + '" href="' + esc(url) + '" target="_blank" rel="noopener"><small>' + esc(T('two.lib')) + '</small><b>' + esc(lib) + '</b>' + (note ? '<em>' + esc(T(note)) + '</em>' : '') + '<span>' + esc(show) + '</span></a>'; };
      var quote = '<button type="button" class="dg-two__quote"><span class="dg-two__qtxt">' + esc(T('two.r.src')) + '</span><span class="dg-two__qcite">— ' + esc(T('two.r.cite')) + '</span></button>';
      var stamp = '<button type="button" class="dg-stamp">' + STAMP_SVG +
        '<span class="dg-stamp__top"><b>' + esc(T('two.rev')) + '</b><i>' + esc(T('two.revex')) + '</i></span>' +
        '<span class="dg-stamp__sub">' + esc(T('two.revs')) + '</span></button>';
      two.innerHTML = '<div class="dg-two__kick"><span>' + esc(T('two.kicker')) + '</span><button class="dg-chip">' + esc(T('two.view')) + '</button></div>' +
        '<div class="dg-two__div"></div>' +
        '<div class="dg-two__l"><h2><span>' + esc(T('two.l.title')) + '</span><i>=</i><em>' + esc(T('two.l.eq')) + '</em></h2>' +
        '<div class="dg-two__foot"><p>' + esc(T('two.l.src')) + '</p>' + chip('@sentropic/engram', 'https://github.com/rhanka/engram', 'github.com/rhanka/engram') + '</div></div>' +
        '<div class="dg-two__r"><h2><span>' + esc(T('two.r.title')) + '</span><i>=</i><em>' + esc(T('two.r.eq')) + '</em></h2><ol>' +
        ['f1', 'f2', 'f3', 'f4'].map(function (k, i) { return '<li><svg viewBox="0 0 108 100">' + ICONS[k] + '</svg><div><b>' + (i + 1) + '. ' + esc(T('two.' + k)) + '</b><span>' + esc(T('two.' + k + 's')) + '</span></div></li>'; }).join('') +
        '</ol>' + quote + stamp +
        '<div class="dg-two__foot">' + chip('@sentropic/focus', 'https://www.npmjs.com/package/@sentropic/focus', 'npmjs.com/package/@sentropic/focus', 'two.focus') + chip('@sentropic/artifacts', 'https://www.npmjs.com/package/@sentropic/artifacts', 'npmjs.com/package/@sentropic/artifacts') + '</div></div>';
      two.querySelector('.dg-chip').addEventListener('click', function () { openPanel({ type: 'view' }); });
      two.querySelector('.dg-two__quote').addEventListener('click', function () { openPanel({ type: 'view' }); });
      two.querySelector('.dg-stamp').addEventListener('click', function () { openPanel({ type: 'view' }); });
    }

    // ---------- header, title, dots ----------
    var navBtns = {};
    function chapterOf(v) { for (var i = 0; i < D.chapters.length; i++) if (D.chapters[i].views.indexOf(v) >= 0) return D.chapters[i].id; return 'graph'; }
    function buildNav() {
      nav.innerHTML = '';
      D.chapters.forEach(function (c, i) { var b = el('button', 'ss-nav__item'); b.textContent = T('nav.' + c.id); b.title = T('nav.' + c.id) + ' (' + (i + 1) + ')'; b.addEventListener('click', function () { go(c.views[0]); }); navBtns[c.id] = b; nav.appendChild(b); });
      langBtn.innerHTML = '<span class="' + (S.lang === 'en' ? 'on' : '') + '">EN</span><span class="' + (S.lang === 'fr' ? 'on' : '') + '">FR</span>';
      langBtn.title = S.lang === 'en' ? 'Passer en français (L)' : 'Switch to English (L)';
    }
    function mark() {
      var ch = chapterOf(S.view), v = S.view;
      D.chapters.forEach(function (c) { navBtns[c.id].classList.toggle('is-active', c.id === ch); navBtns[c.id].setAttribute('aria-current', c.id === ch ? 'true' : 'false'); });
      var tk = v === 'graph' || v === 'frame' ? 'g.title' : v === 'two' ? null : v === 'manage' ? 'm.title' : v === 'dry' ? 'd.title' : 'o.title';
      title.innerHTML = tk ? '<span class="dg-title__t">' + esc(T(tk)) + '</span>' + (v === 'graph' || v === 'frame' ? '<span class="dg-title__s">' + esc(T('g.sub')) + '</span>' : '<span class="dg-chip">' + esc(T('st.view')) + '</span>') : '';
      title.title = T('ui.about') + ' (I)';
      stage.dataset.view = v;
      steps.innerHTML = '';
      SEQ.forEach(function (id, i) { var d = el('button', 'ss-steps__dot' + (id === v ? ' is-on' : '')); d.title = (i + 1) + ' / ' + SEQ.length + ' · ' + T('view.' + id); d.addEventListener('click', function () { go(id); }); steps.appendChild(d); });
      var si = SEQ.indexOf(v);
      steps.appendChild(el('span', 'ss-steps__n', si >= 0 ? (si + 1) + ' / ' + SEQ.length : '· / ' + SEQ.length));
      hint.textContent = (E.webgl ? '' : T('ui.nowebgl') + ' · ') + (v === 'graph' ? T('g.hint') : T('ui.hint'));
    }

    // ---------- navigation ----------
    var dryTimer = 0;
    function setFar(view, dur) { var st = F.states(view, S.phase); F.SC.mode = view; E.setTargets(st.parts, st.cam, dur); }
    function go(id, instant) {
      if (!VIEWS[id]) return false;
      var from = S.view, changed = id !== from || S.leaving;
      if (S.leaving) { S.leaving = false; stage.classList.remove('is-leaving'); tween('exit', 0, 500); }
      if (dryTimer) { clearInterval(dryTimer); dryTimer = 0; }
      if (changed) { S.hover = null; S.sel = null; if (S.panel && S.panel.type !== 'view') closePanel(); }
      S.view = id;
      var farNow = !!FAR[id], wasFar = !!FAR[from], inst = instant || reduced;
      // graph layer
      tween('mk', id === 'frame' ? 0 : 1, inst ? 0 : (from === 'frame' || from == null ? 1700 : 600));
      tween('chrome', id === 'frame' ? 0 : 1, 0);
      classes.forEach(function (c) { c.foldT = id === 'graph' || id === 'frame' ? 0 : 1; if (id !== 'graph') { c.dx = c.dy = 0; } });
      if (id !== 'graph') { gc.tx = 960; gc.ty = 590; gc.tz = 1; nodes.forEach(function (n) { n.dx = n.dy = 0; }); }
      if (inst) { classes.forEach(function (c) { c.fold = c.foldT; var l = id === 'two' ? c.q : c.p; c.x = l[0]; c.y = l[1]; }); gc.x = gc.tx; gc.y = gc.ty; gc.z = gc.tz; }
      tween('farK', farNow ? 1 : 0, inst ? 0 : 500, farNow && !wasFar ? 1500 : 0);
      // factory
      if (id === 'dry') {
        S.phase = inst ? F.DRY.length - 1 : 0;
        if (!inst) dryTimer = setInterval(function () { if (S.phase >= F.DRY.length - 1) { clearInterval(dryTimer); dryTimer = 0; return; } S.phase++; setFar('dry', 620); setGauges(); postState(); }, 760);
      } else S.phase = 0;
      E.idle = farNow; // nothing moves on its own in the graph chapters
      setFar(farNow ? id : 'graph', inst ? 0 : (farNow !== wasFar ? 2300 : 900));
      stage.classList.toggle('is-instant', !!inst); if (inst) { void stage.offsetWidth; setTimeout(function () { stage.classList.remove('is-instant'); }, 60); }
      mark(); setGauges();
      if (S.panel && S.panel.type === 'view') openPanel(S.panel);
      need();
      if (changed) { writeHash(); postState(); }
      return true;
    }
    function pos() { var i = SEQ.indexOf(S.view); if (i >= 0) return i; if (S.view === 'frame') return -0.5; var all = DEFAULT_SEQ.indexOf(S.view), j; for (j = all - 1; j >= 0; j--) { i = SEQ.indexOf(DEFAULT_SEQ[j]); if (i >= 0) return i + 0.5; } return -0.5; }
    function next() { var n = Math.floor(pos()) + 1; if (S.leaving || n >= SEQ.length) { leave(); return; } go(SEQ[n]); }
    function prev() { if (S.leaving) { go(S.view); return; } var n = Math.ceil(pos()) - 1; if (n < 0) { edge('prev'); return; } go(SEQ[n]); }
    function edge(dir) { steps.classList.remove('is-edge'); void steps.offsetWidth; steps.classList.add('is-edge'); post({ type: 'edge', direction: dir }); }
    // Leaving: the host is told at once; the drawing then reduces to one ink line (the axis of the next slide).
    function leave() {
      post({ type: 'edge', direction: 'next' });
      if (S.leaving) return;
      S.leaving = true; closePanel(); stage.classList.add('is-leaving'); tween('exit', 1, 900); tween('farK', 0, 400);
      E.setTargets({}, E.cam(), 800); postState();
    }
    function setLang(l) { if (l !== 'en' && l !== 'fr') return; S.lang = l; measure(); buildNav(); buildTwo(); buildFar(); mark(); if (S.panel) openPanel(S.panel); writeHash(); need(); postState(); }
    function foldAll() { if (S.view !== 'graph') return; var all = classes.every(function (c) { return c.foldT === 1; }); classes.forEach(function (c) { c.foldT = all ? 0 : 1; }); need(); }

    // ---------- panel ----------
    function srcList(ids) {
      if (!ids || !ids.length) return '';
      return '<h4>' + esc(T('ui.sources')) + '</h4><ul class="dg-src">' + ids.map(function (id) { var s = D.sources[id]; return '<li><span class="dg-st dg-st--' + s.status + '">' + esc(T('st.' + s.status)) + '</span> ' + esc(s.label) + (s.quote ? ' <q>' + esc(s.quote) + '</q>' : '') + (s.url ? '<br><a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.url.replace(/^https?:\/\/(www\.)?/, '')) + '</a>' : '') + (s.note ? '<br><small>' + esc(s.note) + '</small>' : '') + '</li>'; }).join('') + '</ul>';
    }
    function relLines(test) {
      var out = rels.filter(test).map(function (r) { return '<li><b>' + esc(tr(r.a.label)) + '</b> <i>' + esc(tr(r.type.label)) + '</i> <b>' + esc(tr(r.b.label)) + '</b> <span class="dg-st dg-st--' + r.status + '">' + esc(T('st.' + r.status)) + '</span></li>'; });
      return out.length ? '<h4>' + esc(T('ui.relations')) + '</h4><ul class="dg-rel">' + out.join('') + '</ul>' : '';
    }
    function openPanel(what) {
      S.panel = what; var h = '';
      if (what.type === 'node') {
        var n = nById[what.id], s = n.src;
        h += '<p class="dg-eyebrow">' + esc(tr(n.cls.label)) + ' · <span class="dg-st dg-st--' + s.status + '">' + esc(T('st.' + s.status)) + '</span></p><h2>' + esc(s.name || tr(n.label)) + '</h2>';
        if (s.desc) h += '<blockquote lang="en">' + esc(s.desc) + '<cite>npm registry, 2026-11-22</cite></blockquote>';
        if (s.en) h += '<p class="dg-def">' + esc(tr(s)) + '</p>';
        if (s.url) h += '<p><a class="dg-url" href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.url.replace(/^https?:\/\/(www\.)?/, '')) + '</a></p>';
        h += relLines(function (r) { return r.a === n || r.b === n; }) + srcList(s.sources);
      } else if (what.type === 'class') {
        var c = cById[what.id];
        h += '<p class="dg-eyebrow">' + esc(T('ui.class')) + '</p><h2>' + esc(tr(c.label)) + '</h2><p class="dg-def">' + esc(tr(c.def)) + '</p>';
        h += '<h4>' + esc(T('ui.members')) + '</h4><p class="dg-kwrow">' + c.members.map(function (m) { return '<button class="dg-kwbtn" data-node="' + m.id + '">' + esc(tr(m.label)) + '</button>'; }).join('') + '</p>';
        h += '<h4>' + esc(T('ui.relations')) + '</h4><ul class="dg-rel">' + cRel.filter(function (r) { return r.a === c || r.b === c; }).map(function (r) { return '<li><b>' + esc(tr(r.a.label)) + '</b> <i>' + esc(tr(r.label)) + '</i> <b>' + esc(tr(r.b.label)) + '</b></li>'; }).join('') + '</ul>';
      } else {
        var v = S.view === 'frame' ? 'graph' : S.view, ab = D.about[v];
        h += '<p class="dg-eyebrow">' + esc(T('ui.about')) + ' · ' + esc(T('st.view')) + '</p><h2>' + esc(T('view.' + v)) + '</h2><p class="dg-def">' + esc(tr(ab)) + '</p>' + srcList(ab.sources);
      }
      panelBody.innerHTML = h; panelBody.scrollTop = 0;
      Array.prototype.forEach.call(panelBody.querySelectorAll('[data-node]'), function (b) { b.addEventListener('click', function () { S.sel = nById[b.dataset.node]; openPanel({ type: 'node', id: b.dataset.node }); need(); }); });
      panel.classList.add('is-open'); stage.classList.add('has-panel');
    }
    function closePanel() { S.panel = null; S.sel = null; panel.classList.remove('is-open'); stage.classList.remove('has-panel'); need(); }
    panelClose.addEventListener('click', closePanel);
    title.addEventListener('click', function () { if (S.panel && S.panel.type === 'view') closePanel(); else openPanel({ type: 'view' }); });

    // ---------- pointer: click, drag a node, pan, zoom ----------
    function stagePt(ev) { var r = stage.getBoundingClientRect(); return [(ev.clientX - r.left) / S.k, (ev.clientY - r.top) / S.k]; }
    function world(p) { return [(p[0] - 960) / gc.z + gc.x, (p[1] - 590) / gc.z + gc.y]; }
    function hit(p) {
      if (S.view !== 'graph' && S.view !== 'two') return null;
      var w = world(p), i, n;
      for (i = classes.length - 1; i >= 0; i--) { n = classes[i]; if (Math.abs(w[0] - n.X) <= n.Wd / 2 + 4 && Math.abs(w[1] - n.Y) <= n.Ht / 2 + 4) return n; }
      for (i = nodes.length - 1; i >= 0; i--) { n = nodes[i]; if (n.A > 0.5 && Math.abs(w[0] - n.X) <= n.Wd / 2 + 4 && Math.abs(w[1] - n.Y) <= n.Ht / 2 + 4) return n; }
      return null;
    }
    var drag = null, pts = {};
    surface.addEventListener('pointerdown', function (ev) {
      var p = stagePt(ev); pts[ev.pointerId] = p;
      var ids = Object.keys(pts);
      if (ids.length === 2 && S.view === 'graph') { var q = pts[ids[0]], r = pts[ids[1]]; drag = { pinch: Math.hypot(q[0] - r[0], q[1] - r[1]), z: gc.tz, moved: true }; return; }
      drag = { p: p, node: hit(p), moved: false, cx: gc.tx, cy: gc.ty, id: ev.pointerId };
      if (drag.node) { var dn = drag.node; drag.dx = dn.hub ? dn.dx : dn.ox; drag.dy = dn.hub ? dn.dy : dn.oy; }
      try { surface.setPointerCapture(ev.pointerId); } catch (e) { /* synthetic events */ }
    });
    surface.addEventListener('pointermove', function (ev) {
      var p = stagePt(ev);
      if (pts[ev.pointerId]) pts[ev.pointerId] = p;
      if (drag && drag.pinch) { var ids = Object.keys(pts); if (ids.length === 2) { var q = pts[ids[0]], r = pts[ids[1]]; gc.tz = clamp(drag.z * Math.hypot(q[0] - r[0], q[1] - r[1]) / drag.pinch, 0.6, 3.5); need(); } return; }
      if (!drag) { var h = hit(p); if (h !== S.hover) { S.hover = h; surface.style.cursor = h ? 'pointer' : ''; need(); } return; }
      var dx = p[0] - drag.p[0], dy = p[1] - drag.p[1];
      if (!drag.moved && Math.hypot(dx, dy) < 8) return;
      drag.moved = true;
      if (S.view !== 'graph') return;
      if (drag.node && drag.node.hub) { drag.node.dx = drag.dx + dx / gc.z; drag.node.dy = drag.dy + dy / gc.z; }
      else if (drag.node) { drag.node.held = true; drag.node.ox = drag.dx + dx / gc.z; drag.node.oy = drag.dy + dy / gc.z; }
      else { gc.tx = drag.cx - dx / gc.z; gc.ty = drag.cy - dy / gc.z; gc.x = gc.tx; gc.y = gc.ty; }
      need();
    });
    function up(ev) {
      delete pts[ev.pointerId];
      var d = drag; drag = null; if (d && d.node) d.node.held = false; if (!d || d.pinch) return;
      var p = stagePt(ev), dx = p[0] - d.p[0], dy = p[1] - d.p[1];
      if (d.moved) { if (S.view !== 'graph' && Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { if (dx < 0) next(); else prev(); } return; }
      if (d.node) {
        var n = d.node;
        if (n.hub) { if (S.view === 'graph') { n.foldT = n.foldT ? 0 : 1; } S.sel = n; openPanel({ type: 'class', id: n.id }); }
        else { S.sel = n; openPanel({ type: 'node', id: n.id }); }
        need(); return;
      }
      if (S.panel) { closePanel(); return; }
      next();
    }
    surface.addEventListener('pointerup', up);
    surface.addEventListener('pointercancel', function (ev) { delete pts[ev.pointerId]; if (drag && drag.node) drag.node.held = false; drag = null; });
    surface.addEventListener('pointerleave', function () { if (!drag && S.hover) { S.hover = null; need(); } });
    function zoomAt(p, f) { if (S.view !== 'graph') return; var w = world(p), z = clamp(gc.tz * f, 0.6, 3.5); gc.tx = w[0] - (p[0] - 960) / z; gc.ty = w[1] - (p[1] - 590) / z; gc.tz = z; need(); }
    surface.addEventListener('wheel', function (ev) { if (S.view !== 'graph') return; ev.preventDefault(); zoomAt(stagePt(ev), Math.exp(-ev.deltaY * 0.0015)); }, { passive: false });
    surface.addEventListener('dblclick', function () { resetView(); });
    function warm() { var keep = simT; for (var i = 0; i < 400; i++) sim(16); simT = keep; }
    function resetView() { gc.tx = 960; gc.ty = 590; gc.tz = 1; classes.forEach(function (c) { c.dx = c.dy = 0; }); nodes.forEach(function (n) { n.dx = n.dy = 0; }); ringInit(); warm(); need(); }

    // ---------- keyboard ----------
    function onKey(ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var k = ev.key, inPanel = panel.contains(document.activeElement), ae = document.activeElement;
      if (inPanel && (k === ' ' || k === 'Enter' || k === 'ArrowDown' || k === 'ArrowUp' || k === 'PageDown' || k === 'PageUp')) return;
      if ((k === ' ' || k === 'Enter') && ae && (ae.tagName === 'BUTTON' || ae.tagName === 'A')) return;
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'ArrowDown') { next(); ev.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace' || k === 'ArrowUp') { prev(); ev.preventDefault(); }
      else if (k === 'Home') { go(SEQ[0]); ev.preventDefault(); }
      else if (k === 'End') { go(SEQ[SEQ.length - 1]); ev.preventDefault(); }
      else if (k >= '1' && k <= '5') go(DEFAULT_SEQ[+k - 1]);
      else if (k === 'f' || k === 'F') foldAll();
      else if (k === '+' || k === '=') zoomAt([960, 590], 1.25);
      else if (k === '-') zoomAt([960, 590], 0.8);
      else if (k === 'l' || k === 'L') setLang(S.lang === 'en' ? 'fr' : 'en');
      else if (k === 'i' || k === 'I') { if (S.panel && S.panel.type === 'view') closePanel(); else openPanel({ type: 'view' }); }
      else if (k === 'p' || k === 'P') { fpsBox.classList.toggle('is-on'); need(); }
      else if (k === 'Escape') { if (S.panel) closePanel(); else resetView(); }
    }
    window.addEventListener('keydown', onKey);
    langBtn.addEventListener('click', function () { setLang(S.lang === 'en' ? 'fr' : 'en'); });
    logo.addEventListener('click', function () { go(SEQ[0]); });

    // ---------- stage scaling ----------
    function fit() {
      var k = Math.min(root.clientWidth / W, root.clientHeight / H) || 1;
      stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')'; S.k = k; E.resize(k);
      pxs = clamp(k * (window.devicePixelRatio || 1), 0.5, 2); g2.width = Math.round(W * pxs); g2.height = Math.round(H * pxs);
      measure(); need();
    }
    window.addEventListener('resize', fit);

    // ---------- host API ----------
    function stateMsg(type) { var i = SEQ.indexOf(S.view); return { type: type, view: S.view, chapter: chapterOf(S.view), leaving: !!S.leaving, step: i, steps: SEQ.length, sequence: SEQ.slice(), phase: S.phase, lang: S.lang }; }
    var booted = false;
    function post(m) { if (!booted) return; m.source = NS; m.slide = ID; try { if (window.parent && window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } if (window.__delegationLog) window.__delegationLog.push(m); }
    function postState() { post(stateMsg('state')); }
    function pause() { S.paused = true; if (raf) { cancelAnimationFrame(raf); raf = 0; } E.pause(); }
    function resume() { if (!S.paused) return; S.paused = false; lastT = 0; E.resume(); need(); }
    function enter(fromEnd) { // from the start: the entry frame, then the morph to the graph
      closePanel();
      if (fromEnd) { go(SEQ[SEQ.length - 1], true); postState(); return; }
      var first = SEQ[0];
      if (first === 'graph' && !reduced) { go('frame', true); setTimeout(function () { if (S.view === 'frame') go('graph'); }, 350); }
      else go(first, true);
      postState();
    }
    function onMsg(ev) {
      var m = ev.data; if (!m || typeof m !== 'object' || (m.slide && m.slide !== ID) || m.source === NS) return;
      if (m.type === 'next') next(); else if (m.type === 'prev') prev();
      else if (m.type === 'goto') { if (m.view != null) go(String(m.view)); else if (typeof m.step === 'number' && SEQ[m.step]) go(SEQ[m.step]); }
      else if (m.type === 'enter') { resume(); enter(m.from === 'end'); }
      else if (m.type === 'sequence') setSequence(m.views);
      else if (m.type === 'lang') setLang(m.lang);
      else if (m.type === 'pause') pause(); else if (m.type === 'resume') resume();
      else if (m.type === 'state') postState();
    }
    window.addEventListener('message', onMsg);
    // The host may replace the walk: a subset of the views, in any order (empty: the default walk).
    function setSequence(list) {
      var ok = (Array.isArray(list) ? list : []).filter(function (id, i, a) { return a.indexOf(id) === i && VIEWS[id]; });
      SEQ = ok.length ? ok : DEFAULT_SEQ.slice();
      mark(); postState();
    }
    var hashLock = false;
    function writeHash() { var h = '#view=' + S.view + (S.lang !== 'fr' ? '&lang=' + S.lang : ''); if (location.hash !== h) { hashLock = true; try { history.replaceState(null, '', h); } catch (e) { /* file:// in some hosts */ } hashLock = false; } }
    function readHash() { var h = new URLSearchParams(location.hash.replace(/^#/, '')), o = {}; if (h.get('lang')) o.lang = h.get('lang'); if (h.get('view') && VIEWS[h.get('view')]) o.view = h.get('view'); else if (h.get('step') && SEQ[+h.get('step') - 1]) o.view = SEQ[+h.get('step') - 1]; return o; }
    window.addEventListener('hashchange', function () { if (hashLock) return; var o = readHash(); if (o.lang && o.lang !== S.lang) setLang(o.lang); if (o.view && o.view !== S.view) go(o.view); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else resume(); });
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { if (en[0].isIntersecting) { if (!document.hidden) resume(); } else pause(); }).observe(root);

    // ---------- boot ----------
    var init = readHash(); if (init.lang === 'en' || init.lang === 'fr') S.lang = init.lang;
    fit(); buildNav(); buildTwo(); buildFar();
    if (params.get('fps')) fpsBox.classList.add('is-on');
    warm();
    if (init.view) go(init.view, true); else enter(false);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { measure(); ringInit(); warm(); need(); });
    // Used by the verification tools: is every animated value at its target?
    function settled() {
      var bad = [], lay = S.view === 'two' ? 'q' : 'p', name, free = S.view === 'graph' || S.view === 'frame';
      for (name in tw) if (tw[name].dur || Math.abs(tw[name].v - tw[name].to) > 1e-6) bad.push('tween ' + name);
      classes.forEach(function (c) { if (Math.abs(c.fold - c.foldT) > 0.002) bad.push('fold ' + c.id); if (Math.abs(c.x - c[lay][0] - (free ? c.dx : 0)) > (S.view === 'graph' ? 12 : 0.5) || Math.abs(c.y - c[lay][1] - (free ? c.dy : 0)) > (S.view === 'graph' ? 12 : 0.5)) bad.push('pos ' + c.id); });
      if (tw.mk.to !== (S.view === 'frame' ? 0 : 1)) bad.push('mk target');
      if (tw.farK.to !== (FAR[S.view] && !S.leaving ? 1 : 0) && !S.leaving) bad.push('farK target');
      if (tw.exit.to !== (S.leaving ? 1 : 0)) bad.push('exit target');
      if (S.view !== 'graph') classes.forEach(function (c) { if (c.foldT !== (S.view === 'frame' ? 0 : 1)) bad.push('foldT ' + c.id); });
      var want = S.leaving ? {} : F.states(FAR[S.view] ? S.view : 'graph', S.phase).parts;
      E.parts.forEach(function (p) { var o = want[p.id] ? (want[p.id].o == null ? 1 : want[p.id].o) : 0; if (Math.abs(p.cur.o - o) > 0.01) bad.push('part ' + p.id + ' o=' + p.cur.o.toFixed(2)); });
      return bad;
    }
    var api = { go: go, next: next, prev: prev, enter: enter, setLang: setLang, setSequence: setSequence, pause: pause, resume: resume, openPanel: openPanel, closePanel: closePanel, foldAll: foldAll, resetView: resetView, zoomAt: zoomAt, settled: settled,
      state: function () { return stateMsg('state'); },
      stats: function () { return { fps: fps, engineFps: E.fps, renderer: E.rendererName + ' + Canvas2D (graph layer)', webgl: E.webgl, software: E.software, frames: drawn, busy: E.busy() || !!raf, paused: S.paused, reduced: reduced }; },
      nodes: function () { return classes.concat(nodes).map(function (n) { return { id: n.id, x: n.X, y: n.Y, w: n.Wd, h: n.Ht, a: n.A }; }); },
      engine: E, views: Object.keys(VIEWS), dispose: function () { pause(); window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMsg); E.dispose(); } };
    window.DelegationSlide = api;
    var labels = {}; Object.keys(VIEWS).forEach(function (id) { labels[id] = id === 'frame' ? { en: 'Entry frame (five cards)', fr: "Image d'entrée (cinq cartes)" } : { en: TERMS['view.' + id].en, fr: TERMS['view.' + id].fr }; });
    booted = true;
    var r = stateMsg('ready'); r.labels = labels; r.views = Object.keys(VIEWS); post(r); postState();
    return api;
  }
  window.DelegationMain = { start: start };
})();
