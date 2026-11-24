// The seven vignettes and the three ways of staging them. Everything is a pure function of the
// animation time t (seconds): any jump, scrub or interruption lands on a consistent picture.
(function () {
  'use strict';
  var A = window.BioArt, C = A.C, K = A.K, pop = A.pop, mix = A.mix, clamp = A.clamp;
  var INK = C.INK, OR = C.OR, ORD = C.ORD, MUTE = C.MUTE, WH = C.WH, PALE = C.PALE, GREY = C.GREY;
  var fmt = function (n) { return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };
  var fmtBig = function (n) { return n >= 1e6 ? (n / 1e6).toFixed(2) + ' M' : fmt(n); };

  function create(D) { // D: { T(key, vars), fig, story, cfg }
    var T = D.T, F = D.fig, ST = D.story, BASE = ST.base, N = BASE.length;
    var e = { notags: false, wall: 0, reduced: false };
    function tg(g, key, x, y, k, o) { if (e.notags) return 0; return A.tag(g, typeof key === 'string' ? T(key) : key[0], x, y, k, o); }
    var REST = { aL: 0.12, aR: 0.12, eL: 0.1, eR: 0.1, mood: 1, face: 0, y: 0, tilt: 0 };
    function P(o) { for (var k in REST) if (o[k] == null) o[k] = REST[k]; return o; }

    // ---------- vignettes: pose(u) -> character pose, draw(g, u, h) -> props (h = hands / head in stage space) ----------
    var V = [];
    // 1994: the book full screen, then in his hands; digits rise into a thought bubble, the network recognises one, the spark turns on.
    V[0] = {
      pose: function (u) { var k = K(u, 1.4, 2.8); return P({ x: 250, look: 0, aL: 0.12 + 0.3 * k, aR: 0.12 + 0.3 * k, eL: 0.1 - 1.75 * k, eR: 0.1 - 1.75 * k, face: u > 3.3 ? 1 : 0, mood: u > 6.6 && u < 7.4 ? 2 : 1, tilt: u > 3.3 ? 0.06 : 0 }); },
      draw: function (g, u, h) {
        var sc = g.k(), bc = g.tp(740, -350), tagP = g.tp(740, -150), capP = g.tp(250, 48);
        var hm = [(h.hl[0] + h.hr[0]) / 2, (h.hl[1] + h.hr[1]) / 2 - 4 * sc], k = K(u, 1.2, 2.8);
        var bx = mix(960, hm[0], k), by = mix(590, hm[1], k) - Math.sin(k * Math.PI) * 120, bh = mix(930, 118 * sc, k), open = K(u, 2.9, 3.6);
        g.save(); g.m = [1, 0, 0, 1, 0, 0];
        A.bubble(g, bc[0], bc[1], 540 * sc, 340 * sc, pop(u, 3.3), h.head[0] + 50 * sc, h.head[1] + 40 * sc);
        var ds = [3, 4, 7];
        for (var i = 0; i < 3; i++) {
          var t0 = 3.7 + i * 0.5, q = K(u, t0, t0 + 0.9), feed = i === 2 ? K(u, 5.3, 5.9) : 0;
          var tx = bc[0] - 205 * sc + feed * 70 * sc, ty = bc[1] + (i - 1) * 96 * sc - feed * (i - 1) * 96 * sc;
          if (q > 0) A.digit(g, ds[i], mix(hm[0], tx, q), mix(hm[1] - 30 * sc, ty, q) - Math.sin(q * Math.PI) * 60 * sc, mix(2, 7.4, q) * sc, clamp(q * 3, 0, 1) * (i === 2 ? 1 : 1 - 0.55 * K(u, 5.2, 5.8)));
        }
        var nk = pop(u, 4.7);
        if (nk > 0.01) {
          g.save(); g.translate(bc[0] + 40 * sc, bc[1]); g.scale(sc * Math.min(nk, 1.05)); g.alpha(clamp(nk * 2, 0, 1));
          A.nn(g, 230, 250, K(u, 5.6, 6.6), K(u, 6.5, 6.9));
          var lit = pop(u, 6.6); if (lit > 0.01) { g.save(); g.translate(170, 0); g.scale(Math.min(lit, 1.1)); g.text('7', 0, 34, { size: 96, w: 800, c: ORD, al: 'c' }); g.restore(); }
          g.restore();
        }
        if (!e.notags) A.tag(g, T('v94.digits'), tagP[0], tagP[1], pop(u, 4.4), { size: 30 * sc < 24 ? 24 : 30 });
        A.spark(g, D.cfg.spark, h.head[0], h.head[1] - 70 * sc, pop(u, 7.0) * sc * 0.95, K(u, 7.35, 7.6) * (0.9 + 0.1 * Math.sin(e.wall * 6)));
        if (!e.notags) A.tag(g, T('v94.passion'), capP[0], capP[1], pop(u, 7.5), { size: 34, fill: C.YEL });
        g.save(); g.translate(bx, by); g.rotate(Math.sin(k * Math.PI) * -0.12); A.book(g, bh, open); g.restore();
        g.restore();
      },
    };
    // 2002: MSc, the lab, Transcriber, Cédric, translation.
    V[1] = {
      pose: function (u) { var w = K(u, 3.9, 4.3) * (1 - K(u, 5.4, 5.9)); return P({ x: 230, look: 1, aR: 0.12 + 2.3 * w, eR: 0.1 + 0.5 * w * Math.sin(e.wall * 9), face: u > 2 ? 1 : 0 }); },
      draw: function (g, u, h) {
        var cap = pop(u, 0.3) * (1 - K(u, 2.4, 2.8));
        if (cap > 0.01) { g.save(); g.m = [1, 0, 0, 1, 0, 0]; g.translate(h.head[0], h.head[1] + 18 * h.s); g.scale(h.s * Math.min(cap, 1.05)); g.alpha(clamp(cap * 2, 0, 1));
          g.poly([-74, -14, 0, -40, 74, -14, 0, 12], { fill: INK, stroke: INK, lw: 4, convex: true }); g.line([40, -6, 58, 40], { stroke: ORD, lw: 5 }); g.circle(58, 44, 7, { fill: ORD }); g.restore(); }
        tg(g, 'v02.msc', 230, -470, cap, { size: 34, fill: C.YEL });
        tg(g, 'v02.eng', 230, 48, pop(u, 1.3), { size: 32 });
        A.at(g, 600, -110, pop(u, 2.0), function () { A.monitor(g, Math.max(0, u - 2)); });
        tg(g, 'v02.transcriber', 600, -385, pop(u, 2.6), { size: 30 });
        var cx = mix(1330, 960, K(u, 3.4, 4.2));
        if (u > 3.3) A.person(g, cx, 0, 0.95, e.notags ? null : T('p.cedric'), K(u, 4.2, 4.6) * (1 - K(u, 5.4, 5.9)));
        if (!e.notags) { g.save(); g.m = [1, 0, 0, 1, 0, 0]; A.speech(g, T('v02.me'), h.head[0] + 16, h.head[1] - 6, pop(u, 4.6) * (1 - K(u, 7.9, 8.3)), { size: 32 }); g.restore();
          A.speech(g, T('v02.them'), cx, -350, pop(u, 5.2) * (1 - K(u, 7.9, 8.3)), { size: 32, fill: C.BL }); }
        tg(g, 'v02.nlp', 600, -470, pop(u, 4.9) * (1 - K(u, 6.0, 6.3)), { size: 32, fill: PALE });
        tg(g, 'v02.fund', 600, -590, pop(u, 6.3), { size: 32 });
        tg(g, 'v02.google', 600, -520, pop(u, 7.1), { size: 32, fill: OR });
      },
    };
    // 2008: the tie; production, architecture, programmes; Navy, firefighters, border police (sober).
    V[2] = {
      pose: function (u) { return P({ x: 190, look: 2, mood: u > 5.2 ? 0 : 1, still: u > 5.2, aR: 0.12 + 0.5 * K(u, 0.6, 1.2) * (1 - K(u, 3, 3.4)), eR: 0.1 - 1.2 * K(u, 0.6, 1.2) * (1 - K(u, 3, 3.4)), face: 1 }); },
      draw: function (g, u) {
        var ic = [A.rack, A.blueprint, A.gantt], keys = ['v08.prod', 'v08.arch', 'v08.prog'], i;
        for (i = 0; i < 3; i++) { A.at(g, 450 + i * 300, -330, pop(u, 0.8 + i * 0.7), ic[i].bind(null, g)); tg(g, keys[i], 450 + i * 300, -292, pop(u, 1.0 + i * 0.7), { size: 30 }); }
        A.at(g, 450, 0, pop(u, 3.3), function () { A.ship(g, e.wall); }); tg(g, 'v08.navy', 450, 44, pop(u, 3.5), { size: 30 });
        A.at(g, 750, 0, pop(u, 4.3), function () { A.truck(g); }); tg(g, 'v08.fire', 750, 44, pop(u, 4.5), { size: 30 });
        var b = K(u, 5.3, 6.1); // no bounce here: it fades in
        if (b > 0) { g.save(); g.alpha(b); g.translate(1040, 0); A.booth(g); g.restore(); tg(g, 'v08.border', 1040, 44, b, { size: 30, c: '#3b4252', line: '#3b4252' });
          if (!e.notags) g.text(T('v08.attacks'), 1040, -176, { size: 30, w: 500, c: '#3b4252', al: 'c', a: K(u, 5.9, 6.6) }); }
      },
    };
    // 2016: the tie flies off; TensorFlow, PyTorch, transformers not ready; open source; then Justice and open data.
    V[3] = {
      pose: function (u) { return P({ x: 190, look: 3, face: 1, mood: u > 3.3 && u < 4.6 ? 0 : 1, aL: 0.12 + 1.2 * K(u, 0.1, 0.4) * (1 - K(u, 0.8, 1.2)), tilt: u > 3.3 && u < 4.6 ? -0.07 : 0 }); },
      draw: function (g, u, h) {
        var fl = K(u, 0.15, 1.1), lab = 1 - K(u, 5.1, 5.6), jus = K(u, 5.5, 6);
        if (fl > 0 && fl < 1) { g.save(); g.translate(190 - fl * 260, -230 - Math.sin(fl * Math.PI) * 330 - fl * 120); g.rotate(fl * 7); g.alpha(1 - fl * fl); g.poly([-7, -30, 7, -30, 11, 24, 0, 40, -11, 24], { fill: OR, stroke: INK, lw: 2.5, convex: true }); g.restore(); }
        if (lab > 0.01) { g.save(); g.alpha(lab);
          A.at(g, 470, 0, pop(u, 0.8), function () { A.crate(g, 290, 124, T('v16.tf'), T('v16.tf.y'), C.YEL); });
          A.at(g, 780, 0, pop(u, 1.5), function () { A.crate(g, 230, 124, T('v16.pt'), T('v16.pt.y'), OR); });
          A.at(g, 1030, 0, pop(u, 2.4), function () { A.sheet(g, 180, 220, 9, u > 3.3); });
          tg(g, 'v16.transformer', 1000, -268, pop(u, 2.6), { size: 30 });
          tg(g, 'v16.notyet', 690, -350, pop(u, 3.4), { size: 30, fill: PALE });
          tg(g, 'v16.oss', 690, -432, pop(u, 4.4), { size: 30, fill: C.BL });
          g.restore(); }
        if (jus > 0.01) { g.save(); g.alpha(jus);
          A.at(g, 520, 0, pop(u, 5.6), function () { A.scales(g); });
          A.at(g, 990, 0, pop(u, 6.0), function () { A.crate(g, 340, 124, T('v16.opendata'), T('v16.opendata.s'), C.BL); });
          for (var i = 0; i < 3; i++) { var q = ((u - 6.2) * 0.55 + i / 3) % 1; if (u > 6.2 && q > 0) { g.save(); g.translate(mix(600, 900, q), -150 - Math.sin(q * Math.PI) * 120); g.rotate(q * 1.2 - 0.6); g.alpha(Math.sin(q * Math.PI)); A.sheet(g, 50, 64, 2, false); g.restore(); } }
          tg(g, 'v16.justice', 520, -250, pop(u, 5.9), { size: 32 });
          tg(g, 'v16.mlops', 720, -350, pop(u, 7.2), { size: 30, fill: PALE });
          g.restore(); }
      },
    };
    // 2022: he rides the plane across the ocean; the A220 carve-out (three boxes, one moves); back to AI.
    V[4] = {
      pose: function (u) { var k = K(u, 0.4, 2.6); return P({ x: mix(170, 1010, k), y: -Math.sin(k * Math.PI) * 330, look: 4, tilt: Math.cos(k * Math.PI) * -0.1 * (k > 0 && k < 1 ? 1 : 0), aL: 0.12 + 1.4 * Math.sin(k * Math.PI), aR: 0.12 + 1.4 * Math.sin(k * Math.PI), face: k < 1 ? 1 : -1, mood: u > 4.6 && u < 5.2 ? 2 : 1 }); },
      draw: function (g, u, h) {
        var k = K(u, 0.4, 2.6), sea = 1 - K(u, 2.8, 3.3);
        if (sea > 0.01) { g.save(); g.alpha(sea);
          A.at(g, 150, 0, pop(u, 0.05), function () { A.tower(g); }); tg(g, 'v22.from', 150, 46, pop(u, 0.2), { size: 30 });
          var w = []; for (var i = 0; i <= 22; i++) w.push(290 + i * 26, (i % 2 ? -10 : 4) + Math.sin(e.wall * 2 + i) * 3); g.line(w, { stroke: '#2f338c', lw: 4 });
          g.restore(); }
        var lk = pop(u, 1.2); if (lk > 0.01) { g.line([880, 0, 880, -200 * Math.min(lk, 1)], { stroke: INK, lw: 6 }); A.leaf(g, 880, -236, lk * 0.5); } tg(g, 'v22.to', 1000, 46, pop(u, 2.4), { size: 32, fill: C.YEL });
        var pa = 1 - K(u, 2.7, 3.1); if (pa > 0.01 && u > 0.2) { g.save(); g.alpha(pa * K(u, 0.2, 0.5)); A.plane(g, mix(170, 1010, k), -Math.sin(k * Math.PI) * 330 + 14, -Math.cos(k * Math.PI) * 0.22 * (k < 1 ? 1 : 0), 1.25); g.restore(); }
        A.at(g, 470, -40, pop(u, 3.0), function () { var mv = K(u, 3.5, 4.4), bx = function (x, w, str, fill) { g.rect(x, -100, w, 90, { fill: fill, stroke: INK, lw: 4.5, r: 10 }); g.text(str, x + w / 2, -45, { size: 27, w: 700, al: 'c' }); };
          bx(-330, 190, T('v22.bbd'), C.BL); bx(140, 190, T('v22.abus'), OR);
          g.line([-136 + mv * 20, -55, 136, -55], { stroke: GREY, lw: 3, a: 0.5 * (1 - mv) }); bx(mix(-136, 26, mv), 110, T('v22.a220'), C.YEL); });
        tg(g, 'v22.ma', 410, -186, pop(u, 3.2), { size: 28 });
        g.save(); g.m = [1, 0, 0, 1, 0, 0]; A.spark(g, D.cfg.spark, h.head[0], h.head[1] - 70, pop(u, 4.6) * 0.9, K(u, 4.9, 5.1)); g.restore();
        tg(g, 'v22.pivot', 410, -262, pop(u, 4.9), { size: 32, fill: OR });
      },
    };
    // 2025: freelance; enterprise architecture and AI around aircraft; a first trickle of boxes.
    V[5] = {
      pose: function (u) { return P({ x: 200, look: 5, face: 1, aR: 0.12 + 1.5 * K(u, 0.3, 0.7) * (1 - K(u, 1.6, 2)), eR: 0.1 - 0.6 * K(u, 0.3, 0.7) * (1 - K(u, 1.6, 2)) }); },
      draw: function (g, u) {
        A.at(g, 560, 0, pop(u, 0.4), function () { A.shingle(g, T('v25.sign')); });
        tg(g, 'v25.free', 560, -250, pop(u, 0.8), { size: 32, fill: C.YEL });
        A.at(g, 930, 0, pop(u, 1.8), function () { A.laptop(g, Math.max(0, u - 1.8)); });
        if (u > 2.2) A.plane(g, 930 + Math.sin(e.wall * 1.3) * 12, -250 + Math.cos(e.wall * 1.7) * 8, -0.08, 0.9 * Math.min(1.05, pop(u, 2.2)));
        tg(g, 'v25.arch', 690, -376, pop(u, 2.6), { size: 30 });
        if (!e.notags) { // his pace before AI, in units of the production index: one bar per year 2017-2025, the line marks 1 = one year of his production before AI
          g.save(); g.alpha(K(u, 2.0, 2.4));
          g.text(T('v25.code'), 300, -612, { size: 24, w: 800, c: ORD });
          var X0 = 300, B = -480, PY = F.prod.years, H1 = 84 / F.prod.yearMax;
          PY.forEach(function (yr, yi) { var bx = X0 + yi * 86, ai = yr.y === 2025;
            var hh = Math.max(3, Math.round(H1 * yr.i * K(u, 2.2 + yi * 0.08, 2.9 + yi * 0.08)));
            g.rect(bx, B - hh, 72, hh, { fill: ai ? OR : C.BL, stroke: INK, lw: 3.5, r: Math.min(4, hh / 2) });
            g.text(String(yr.y), bx + 36, B + 24, { size: 21, w: 700, al: 'c', c: MUTE });
            if (ai) g.text('×' + F.prod.y25, bx + 36, B - hh - 7, { size: 21, w: 800, al: 'c', c: ORD, a: K(u, 3.6, 3.9) });
          });
          var la = K(u, 3, 3.3), lx1 = X0 + (PY.length - 1) * 86 - 14;
          for (var lx = X0 - 8; lx < lx1; lx += 22) g.line([lx, B - H1, Math.min(lx + 12, lx1), B - H1], { stroke: ORD, lw: 3, a: la });
          g.text('1', X0 - 16, B - H1 + 7, { size: 21, w: 800, al: 'r', c: ORD, a: la });
          g.text(T('v25.src', { y: F.prod.base }), X0, B + 50, { size: 19, w: 500, c: MUTE });
          g.restore(); }
      },
    };
    // 2026: counters by month, the four achievements, and the handover line.
    V[6] = {
      pose: function (u) { var b = e.beat, s = Math.sin(Math.PI * b), on = K(u, 0.3, 0.8) * (1 - K(u, 10, 10.6)); return P({ x: 140, look: 5, aL: 0.12 + on * (1.5 + 1.0 * s), aR: 0.12 + on * (1.5 - 1.0 * s), eL: 0.1 - on * 0.5, eR: 0.1 - on * 0.5, y: -on * Math.abs(s) * 14, mood: on > 0.5 ? 2 : 1, face: 1 }); },
      draw: function (g, u) { counters(g, 400, -622, 770, K(u, 0.2, 0.6)); // 770: clear of the project tags at the left of the tower
        achievements(g, u, 400, -292, 770);
        tg(g, 'v26.spare', 620, 48, pop(u, 8.6), { size: 30, fill: C.YEL });
      },
    };
    function counters(g, x, y, w, a) { // x, y = top left; four live figures for the current month
      if (a <= 0.01 || e.notags) return;
      var m = e.clock, i = Math.min(F.months.length - 1, Math.floor(m)), f = clamp(m - i, 0, 1), mo = F.months[Math.min(i, F.months.length - 1)];
      var val = function (arr) { return mix(arr[i], arr[i + 1], f); };
      g.save(); g.alpha(a);
      g.text(T('months')[+mo.slice(5) - 1] + ' ' + mo.slice(0, 4), x, y + 50, { size: 54, w: 800, c: ORD }); g.text(asOf(), x + w, y - 2, { size: 21, w: 500, c: MUTE, al: 'r' });
      var rows = [idxCounter(i, f, false), [fmtBig(val(F.sloc)), 'v26.sloc'], [fmt(val(F.pkgs)), 'v26.pkgs'], [fmtBig(val(F.dl)), 'v26.dl']];
      for (var r = 0; r < 4; r++) { var cx = x + (r % 2) * w / 2, cy = y + 140 + Math.floor(r / 2) * 134;
        g.text(rows[r][0], cx, cy, { size: 74, w: 800, tab: true }); g.text(T(rows[r][1]), cx, cy + 40, { size: 30, w: 500, c: MUTE }); }
      g.restore();
    }
    function asOf() { var d = F.prod.computedAt; return T('v26.asof', { d: +d.slice(8, 10) + ' ' + T('months')[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) }); }
    // first counter: the production index of the year so far (1 = one year of his production before AI), 2025 then 2026.
    // real = false (tower, road): it follows the boxes of the stack (2025 at an even pace, 2026 along the fitted exponential);
    // real = true (ledger): it follows the columns (the real months).
    var fmt1 = function (v) { return v < 9.95 ? v.toFixed(1) : fmt(v); };
    function idxCounter(i, f, real) { var PR = F.prod, c;
      if (i < 12) return [fmt1(real ? mix(PR.cum25[i], PR.cum25[i + 1], f) : PR.y25 * (i + f) / 12), 'v26.i25'];
      c = real ? PR.cum26r : PR.cum26; return [fmt1(mix(c[i - 12], c[Math.min(i - 11, c.length - 1)], f)), 'v26.i26']; }
    function achievements(g, u, x, y, w, two) {
      if (e.notags) return; var a = F.ach, items = [
        [T('ach.immo', { sloc: Math.round(a.immoSloc / 1000) }), T('ach.immo.s')], [T('ach.ds', { n: a.dsComponents }), T('ach.ds.s', { fw: a.dsFrameworks, th: a.dsThemes })],
        [T('ach.h2a'), T('ach.h2a.s')], [T('ach.engram'), T('ach.engram.s')]], hh = two ? 68 : 60;
      for (var i = 0; i < 4; i++) { var k = pop(u, 2.4 + i * 1.6); if (k <= 0.01) continue; var cy = y + i * (hh + 10);
        g.save(); g.translate(x + w / 2, cy + hh / 2); g.scale(0.7 + 0.3 * Math.min(k, 1.04)); g.alpha(clamp(k * 2, 0, 1));
        g.rect(-w / 2, -hh / 2, w, hh, { fill: i % 2 ? PALE : WH, stroke: INK, lw: 4, r: 14 });
        if (two) { g.text(items[i][0], -w / 2 + 18, -4, { size: 27 * Math.min(1, (w - 36) / g.measure(items[i][0], 27, 700)), w: 700 }); g.text(items[i][1], -w / 2 + 18, 23, { size: 22, w: 500, c: MUTE }); }
        else { var fz = Math.min(1, (w - 50) / (g.measure(items[i][0], 28, 700) + 10 + g.measure('· ' + items[i][1], 24, 500))), tw = g.text(items[i][0], -w / 2 + 20, 10, { size: 28 * fz, w: 700 }); g.text('· ' + items[i][1], -w / 2 + 30 + tw, 10, { size: 24 * fz, w: 500, c: MUTE }); }
        g.restore(); }
    }

    // ---------- timing ----------
    var anims = {};
    var UH = 26, BH = 84, GAP = 8;
    ST.anims.forEach(function (a) {
      var st = [0]; a.durations.forEach(function (d) { st.push(st[st.length - 1] + d); });
      var o = anims[a.id] = { id: a.id, dur: a.durations, start: st, total: st[N], units: [], marks: [], cols: a.boxesPerRow || ST.boxesPerRow || 15 };
      // month clock: 2025 months run during the 2025 period, 2026 months during the 2026 period
      var symbolic = a.id !== 'ledger', grid = 60 / D.cfg.bpm / 4, PR = F.prod, ny = PR.years.length, n26 = F.months.length - 12;
      var w5 = [st[5] + a.durations[5] * 0.45, st[5] + a.durations[5] * 0.97], w6 = [st[6] + a.durations[6] * (symbolic ? 0.05 : 0.06), st[6] + Math.min(8.03, a.durations[6] * 0.73) /* the last box lands before the narration of the period ends (8.4 s in French) */];
      // tb: the time at which each month of 2026 starts (tb[n26] = end of the window).
      // The 2026 boxes keep their place (tower and road: spread along the fitted exponential; ledger: the real months, one column each),
      // but a month does not last a constant time, which made the big months dump about 40 boxes a second.
      // A month lasts half an equal share of the window and half a share in proportion to its boxes: the fall goes from about 3
      // to about 26 boxes a second (the first version peaked at 26), 4 at most on one grid tick, and it ends inside the narration.
      var boxes26 = function (k) { return symbolic ? PR.cum26[Math.min(k + 1, PR.cum26.length - 1)] - PR.cum26[Math.min(k, PR.cum26.length - 1)] : Math.max(1, Math.ceil(PR.u26[k] - 1e-9)); };
      var tb = [w6[0]], PACE = 0.5, b26 = 0, mb; for (mb = 0; mb < n26; mb++) b26 += boxes26(mb);
      for (mb = 0; mb < n26; mb++) tb.push(tb[mb] + (w6[1] - w6[0]) * (b26 > 0 ? PACE / n26 + (1 - PACE) * boxes26(mb) / b26 : 1 / n26));
      var t26 = function (c) { var k = Math.max(0, Math.min(n26 - 1, Math.floor(c))); return mix(tb[k], tb[k + 1], clamp(c - k, 0, 1)); };
      o.clockAt = function (t) { if (t <= w5[0]) return 0; if (t < w5[1]) return (t - w5[0]) / (w5[1] - w5[0]) * 12; if (t < w6[0]) return 12; if (t >= tb[n26]) return F.months.length;
        var k = 0; while (k < n26 - 1 && t >= tb[k + 1]) k++; return 12 + k + (t - tb[k]) / (tb[k + 1] - tb[k]); };
      var timeAt = function (c) { return c <= 12 ? mix(w5[0], w5[1], c / 12) : t26(c - 12); };
      var push = function (t, u) { u.t = Math.round(t / grid) * grid; o.units.push(u); };
      // the two windows of the years before 2025: 2017-2021 land during the 2016 period, 2022-2024 during the 2022 period
      var e1 = [st[3] + a.durations[3] * 0.3, st[4] - 1.2], e2 = [st[4] + a.durations[4] * 0.45, st[5] - 1.2];
      if (symbolic) {
        // Tower and road: symbolic stacks, no number. One box = one unit of the production index (data/productivity.json):
        // one year of his production before AI (commits and surviving lines, agents included). F.prod is computed at build.
        // g = 0: 2017-2021 as ONE stack on the 2016 crate; g = 1: 2022-2024 as ONE stack on the 2022 crate (boxes at an even pace over the window);
        // g = 2: 2025 (even pace) then 2026 on the 2025 crate, one continuous stack. 2026 does NOT follow the real monthly production:
        // the number of boxes of each month comes from the smoothed exponential fitted on the monthly index; they fall at an even pace inside their month (tb above).
        var era = function (gi, nb, w) { for (var j = 0; j < nb; j++) push(mix(w[0], w[1], (j + 0.5) / nb), { g: gi, m: -1, j: j }); };
        era(0, PR.era[0], e1); era(1, PR.era[1], e2);
        for (var j5 = 0; j5 < PR.y25; j5++) { var c5 = 12 * (j5 + 0.5) / PR.y25; push(timeAt(c5), { g: 2, m: Math.floor(c5), j: j5 }); }
        for (var mi6 = 12; mi6 < F.months.length; mi6++) { var nb6 = PR.cum26[mi6 - 11] - PR.cum26[mi6 - 12];
          for (var j6 = 0; j6 < nb6; j6++) push(timeAt(mi6 + (j6 + 0.5) / nb6), { g: 2, m: mi6, j: j6 }); }
      } else {
        // Ledger: exact columns, in units of the same production index (one box = one unit = one year of his production before AI).
        // A group is one year 2017-2025 or one month of 2026 (the year's index shared between its real months): full boxes, then one partial box (fr = fraction of a box).
        var group = function (n, y, m, col, timeOf) {
          var nb = Math.max(1, Math.ceil(n - 1e-9));
          for (var j = 0; j < nb; j++) push(timeOf(j, nb), { y: y, m: m, j: j, n: n, col: col, last: j === nb - 1, fr: j < nb - 1 ? 1 : n - (nb - 1) });
        };
        PR.years.forEach(function (yr, yi) {
          if (yr.y === 2025) {
            group(yr.i, yr.y, -1, yi, function (j) { var target = Math.min(j + 1, yr.i) - 0.01, mi = 0; while (mi < 11 && PR.cum25[mi + 1] < target) mi++;
              var span = PR.cum25[mi + 1] - PR.cum25[mi]; return timeAt(mi + (span > 0 ? clamp((target - PR.cum25[mi]) / span, 0, 1) : 1)); });
            return; }
          var early = yr.y <= 2021, w = early ? e1 : e2;
          var list = PR.years.filter(function (q) { return q.y < 2025 && (q.y <= 2021) === early; }), k = list.indexOf(yr);
          group(yr.i, yr.y, -1, yi, function (j, nb) { return mix(w[0], w[1], (k + (j + 0.5) / nb) / list.length); });
        });
        F.months.forEach(function (mo, mi) { if (mi >= 12) group(PR.u26[mi - 12], 2026, mi, ny + mi - 12, function (j, nb) { return timeAt(mi + (j + 0.5) / nb); }); });
      }
      // open-source projects: a name tag on the crate of their period (no count), all the same size
      o.pubs = [{ c: 1, k: 'pub.transcriber', t: st[1] + a.durations[1] * 0.5 }, { c: 3, k: 'pub.matchid', t: mix(e1[0], e1[1], 0.02) }, { c: 3, k: 'pub.histovec', t: mix(e1[0], e1[1], 0.22) },
        { c: 3, k: 'pub.judilibre', t: mix(e1[0], e1[1], 0.82) }, { c: 5, k: 'pub.npm', t: timeAt(16.3) }, { c: 5, k: 'pub.engram', t: timeAt(17.5) }, { c: 5, k: 'pub.h2a', t: timeAt(18.7) }, { c: 5, k: 'pub.canevas', t: timeAt(19.9) }];
      // each period drops its career box near its start; the commit boxes of that period then pile on top of it
      o.careerAt = a.durations.map(function (d, i) { return st[i] + (i === 0 ? d * 0.36 : Math.min(1.1, d * 0.16)); });
      o.tFirst = o.units[0].t; if (!symbolic) return;
      var items = o.units.map(function (u) { return { t: u.t, u: u }; }); for (var ci = 0; ci < 6; ci++) items.push({ t: o.careerAt[ci], c: ci });
      items.sort(function (p, q) { return p.t - q.t || (p.c != null ? -1 : q.c != null ? 1 : 0); });
      var cur = 0, k = 0, open = false;
      items.forEach(function (it) { // a stack fills full rows of o.cols boxes, left to right, bottom to top
        if (it.c != null) { if (open) { cur += Math.ceil(k / o.cols) * UH + GAP; open = false; } it.y0 = cur; it.h = BH; cur += BH + GAP; return; }
        var u = it.u; if (!open) { open = true; k = 0; }
        u.row = Math.floor(k / o.cols); u.cx = k % o.cols; u.y0 = cur + u.row * UH; it.y0 = u.y0; it.h = UH; k++;
      });
      o.items = items;
      // marks at the left of the last stack: "2026" where its first box lands, then the name of each month that fills at least the start of a row of its own
      var lastRow = -1;
      for (var mi = 12; mi < F.months.length; mi++) { var us = o.units.filter(function (u) { return u.g === 2 && u.m === mi; }); if (!us.length) continue;
        var r = mi === 12 ? us[0].row : Math.max(us[0].row, lastRow + 1), f = null; for (var q = 0; q < us.length && !f; q++) if (us[q].row >= r) f = us[q];
        if (f) { o.marks.push({ u: f, m: mi, year: mi === 12 }); lastRow = f.row; } }
    });
    function locate(an, t) { var i = 0; while (i < N - 1 && t >= an.start[i + 1]) i++; return i; }

    // ---------- shared pieces ----------
    var CAREER = ['1994', '2002', '2008', '2016', '2022', '2025'];
    // The stack: six career boxes, then unit boxes on top. Anchored bottom-center, zooms out to fit maxH.
    // An open-source publication: a pointed tag with a hole, name only. xr = right edge, cy = middle. Returns its width.
    function pubTag(g, xr, cy, str, fs, a) {
      var h = fs * 1.4, w = g.measure(str, fs, 700) + fs * 1.55; if (a <= 0.01) return w;
      g.save(); g.alpha(clamp(a * 1.5, 0, 1));
      g.poly([xr - w + h * 0.5, cy - h / 2, xr, cy - h / 2, xr, cy + h / 2, xr - w + h * 0.5, cy + h / 2, xr - w, cy], { fill: C.YEL, stroke: INK, lw: Math.max(2, fs * 0.13), convex: true });
      g.circle(xr - w + h * 0.5, cy, h * 0.1, { fill: INK });
      g.text(str, xr - w + h * 0.5 + fs * 0.45, cy + fs * 0.35, { size: fs, w: 700 });
      g.restore(); return w;
    }
    // The stack: six career boxes, each followed by the symbolic stack of commit boxes of its period, as wide as the crates.
    // Anchored bottom-center, zooms out to fit maxH. No number: the volume of boxes is the figure.
    // The zoom is continuous: the height makes room for a row while its first box falls (first version: one step per row, when the row started).
    var TFS = 21, TPITCH = 32; // project tags: one size for all of them, smaller than a crate
    function stack(g, an, t, o) {
      var bw = o.w, uw = bw / an.cols, i, hgt = 30, its = an.items, it, k;
      for (i = 0; i < its.length; i++) { it = its[i]; if (it.t - 0.5 > t) break; k = K(t, it.t - (it.c != null ? 0.5 : 0.4), it.t); if (k > 0) hgt = Math.max(hgt, it.y0 + it.h * A.ease(k) + 30); }
      var sc = Math.min(1, o.maxH / hgt), pi;
      g.save(); g.translate(o.x, o.y); g.scale(sc);
      if (!o.cart) g.line([-bw / 2 - 30, 4, bw / 2 + 30, 4], { stroke: INK, lw: 6 });
      for (i = 0; i < its.length; i++) {
        it = its[i]; if (it.t - 0.5 > t) break;
        if (it.c != null) {
          k = K(t, it.t - 0.5, it.t); if (k <= 0) continue; var ci = it.c, sq = t > it.t ? 1 - 0.12 * Math.max(0, 1 - (t - it.t) * 5) : 1;
          g.save(); g.translate(0, -it.y0 - (1 - k * k) * 700); g.scale(2 - sq, sq);
          g.rect(-bw / 2, -BH, bw, BH, { fill: ci === 5 ? OR : ci % 2 ? PALE : WH, stroke: INK, lw: 4.5, r: 10 });
          if (o.labels) { g.text(CAREER[ci], -bw / 2 + 18, -BH / 2 + 13, { size: 36, w: 800, c: ci === 5 ? INK : ORD }); g.text(T('box.' + CAREER[ci]), -bw / 2 + 34 + g.measure('0000', 36, 800), -BH / 2 + 11, { size: 28, w: 600 }); }
          else g.text(CAREER[ci], -bw / 2 + 16, -BH / 2 + 17, { size: 48, w: 800, c: ci === 5 ? INK : ORD });
          g.restore();
          continue;
        }
        var un = it.u, q = K(t, un.t - 0.4, un.t); if (q <= 0) continue;
        A.unit(g, -bw / 2 + un.cx * uw + 2, -(un.y0 + UH) - (1 - q * q) * 560 + 3, uw - 4, UH - 5, un.g === 2 ? (un.m % 2 ? PALE : WH) : un.g ? PALE : WH, (1 - q) * ((i * 37 % 7) - 3) * 0.12);
      }
      // project tags: one column beside the crate of their period (left of the tower, right of the cart), drawn over the boxes
      for (i = 0; i < its.length; i++) { it = its[i]; if (it.c == null || it.t > t) continue;
        var ps = an.pubs.filter(function (p) { return p.c === it.c; });
        for (pi = 0; pi < ps.length; pi++) { var pa = K(t, ps[pi].t, ps[pi].t + 0.35), pcy = ps.length * TPITCH > BH ? -it.y0 - BH + (pi + 0.5) * TPITCH : -it.y0 - BH / 2 + (pi - (ps.length - 1) / 2) * TPITCH, str = T(ps[pi].k); // a column taller than its crate hangs from the crate top, clear of the stack marks above
          pubTag(g, o.cart ? bw / 2 + 10 + pubTag(g, 0, 0, str, TFS, 0) : -bw / 2 - 12, pcy, str, TFS, pa); } }
      if (o.months) for (i = 0; i < an.marks.length; i++) { var mk = an.marks[i], ma = K(t, mk.u.t, mk.u.t + 0.3); if (ma <= 0) continue;
        var mfs = mk.year ? Math.min(UH * 1.02, 27 / sc) : Math.min(UH * 0.9, 21 / sc);
        g.text(mk.year ? '2026' : T('months')[+F.months[mk.m].slice(5) - 1], -bw / 2 - 12, -mk.u.y0 - UH / 2 + mfs * 0.36, { size: mfs, w: mk.year ? 800 : 600, c: mk.year ? ORD : MUTE, al: 'r', a: ma }); }
      g.restore();
      return { sc: sc, top: o.y - hgt * sc };
    }
    function legend(g, x, y, a, pk, fs, two) { if (a <= 0.01) return; /* two: the tag part goes on a second line */ fs = fs || 25; var z = fs / 25; g.save(); g.alpha(a);
      A.unit(g, x, y - 23 * z, 42 * z, 28 * z, WH); var cx = x + 52 * z; cx += g.text(T('v26.legend.y'), cx, y, { size: fs, w: 500, c: MUTE });
      if (pk) { cx += 24 * z; cx += g.text('+N', cx, y, { size: fs, w: 800, c: ORD }) + 8 * z; cx += g.text(T('v26.legend.p'), cx, y, { size: fs, w: 500, c: MUTE }); }
      if (two) { cx = x - 26 * z; y += fs * 1.5; }
      var tx = cx + 26 * z, tw = pubTag(g, -9999, 0, T('v26.legend.tag'), fs * 0.78, 0);
      pubTag(g, tx + tw, y - fs * 0.3, T('v26.legend.tag'), fs * 0.78, 1); g.text(T('v26.legend.o'), tx + tw + 10 * z, y, { size: fs, w: 500, c: MUTE });
      g.restore(); }

    // The effort equivalent, as one line of text: the code lines of ONE application (the real-estate app) through COCOMO II (nominal),
    // an order of magnitude, next to the hours billed for it (owner statement; left out when the data has none).
    function cocomo(g, x, y, fs, a, al) { if (a <= 0.01) return; var c = F.prod.cocomo;
      g.text(T(c.hours ? 'v26.cocomo' : 'v26.cocomo.nh', { pm: fmt(Math.round(c.pm / 100) * 100), h: c.hours }), x, y, { size: fs, w: 600, c: MUTE, a: a, al: al || 'l' }); }

    function title(g, an, t, i, x, y, maxW, a) {
      var te = an.start[6] + an.dur[6] * 0.87, end = i === 6 && t > te, u = t - an.start[i];
      var k = Math.min(K(u, 0, 0.35), 1), id = ST.segments[i];
      g.save(); g.alpha(a * k);
      g.text(id, x, y, { size: 150, w: 800, c: INK, tab: true });
      var tx = x + g.measure('0000', 150, 800) + 36, ek = end ? K(t, te, te + 0.5) : 0, eo = 1 - clamp(ek * 2, 0, 1), en = clamp(ek * 2 - 1, 0, 1);
      if (eo > 0) { g.text(T('t.' + id), tx, y - 62, { size: 54, w: 800, c: ORD, a: eo }); g.para(T('s.' + id), tx, y - 8, maxW, { size: 36, w: 500, c: MUTE, a: eo }); }
      if (en > 0) { g.text(T('t.end'), tx, y - 62, { size: 60, w: 800, c: ORD, a: en }); g.para(T('s.end'), tx, y - 8, maxW, { size: 36, w: 500, c: MUTE, a: en }); }
      g.restore();
    }
    // Character pose blended across period boundaries, with a small squash when the look changes.
    function poseAt(an, t, i, u, lead, lag) {
      var p = V[i].pose(u), d = an.start[i + 1] - t, s0 = t - an.start[i];
      if (i < N - 1 && d < lead) { var q = V[i + 1].pose(0), kb = 0.5 * (1 - d / lead); return blend(p, q, kb, t); }
      if (i > 0 && s0 < lag) { var pr = V[i - 1].pose(BASE[i - 1]), kb2 = 0.5 + 0.5 * s0 / lag; return blend(pr, p, kb2, t); }
      return p;
    }
    function blend(a, b, k, t) {
      var o = {}, kk = A.ease(k); for (var f in REST) o[f] = mix(a[f], b[f], kk);
      o.x = mix(a.x, b.x, kk); o.look = k < 0.5 ? a.look : b.look; o.still = a.still || b.still;
      if (a.look !== b.look) o.squash = 1 - 0.2 * Math.sin(Math.PI * k);
      if (Math.abs(a.x - b.x) > 60 || e.walking) o.walk = t * 11 + 0.01;
      o.y = mix(a.y, b.y, kk); return o;
    }
    function hero(g, an, t, i, u, ox, oy, sc, lead, lag) {
      var p = poseAt(an, t, i, u, lead, lag);
      p.x = ox + p.x * sc; p.y = oy + p.y * sc; p.s = sc;
      if (!e.reduced && !p.still) { p.bob = Math.sin(e.wall * 2.4) * 2; p.blink = (e.wall % 3.7) < 0.13; }
      return A.me(g, p);
    }
    function vignette(g, i, u, ox, oy, sc, a, h) { if (a <= 0.01) return; g.save(); g.translate(ox, oy); g.scale(sc); g.alpha(a); V[i].draw(g, u, h); g.restore(); }
    function ground(g, x0, x1, y) { g.line([x0, y, x1, y], { stroke: INK, lw: 5 }); }

    // ---------- animation 1: the tower ----------
    function drawTower(g, an, t) {
      var i = locate(an, t), u = (t - an.start[i]) * BASE[i] / an.dur[i], d = an.start[i + 1] - t;
      var intro = i === 0 ? K(u, 0.7, 1.7) : 1, fin = K(t, an.start[6], an.start[6] + 1);
      g.save(); g.alpha(intro);
      title(g, an, t, i, 70, 290, 790, 1);
      ground(g, 50, 1250, 944);
      stack(g, an, t, { x: 1640, y: 944, w: 480, maxH: 810, labels: true, months: true });
      legend(g, 1290, 996, K(t, an.tFirst, an.tFirst + 0.6), false, 21, true);
      cocomo(g, 70, 1046, 22, K(t, an.start[6] + an.dur[6] * 0.5, an.start[6] + an.dur[6] * 0.56));
      g.restore();
      var a = (i < N - 1 ? clamp(d / 0.45, 0, 1) : 1) * (i ? K(t - an.start[i], 0, 0.3) : 1);
      g.save(); g.alpha(intro); var h = hero(g, an, t, i, u, 70, 944, 1, 0.45, 0.35); g.restore();
      vignette(g, i, u, 70, 944, 1, a, h);
    }
    // ---------- animation 2: the road (he walks from one period to the next, pulling the cart) ----------
    function drawWalk(g, an, t) {
      var i = locate(an, t), u = (t - an.start[i]) * BASE[i] / an.dur[i], d = an.start[i + 1] - t, s0 = t - an.start[i];
      var intro = i === 0 ? K(u, 0.7, 1.7) : 1, out = i < N - 1 ? K(1.3 - d, 0, 1.3) : 0, inn = i > 0 ? 1 - K(s0, 0, 0.9) : 0;
      var trav = 0; for (var j = 0; j < i; j++) trav += 1; trav += out * 0.6 + (i > 0 ? (1 - inn) * 0.4 : 0.4); // distance walked, in screens
      e.walking = out > 0.001 && out < 1 || inn > 0.001;
      g.save(); g.alpha(intro);
      title(g, an, t, i, 440, 290, 900, 1);
      ground(g, 0, 1920, 944);
      for (var q = -1; q < 14; q++) { var dx = (q * 170 - (trav * 1700) % 170); g.line([dx, 992, dx + 80, 992], { stroke: GREY, lw: 5 }); }
      // year signposts planted along the road
      for (j = 0; j < N; j++) { var sx = 140 + (j - trav + 0.4) * 1700; if (sx > 560 && sx < 2100) { g.line([sx, 944, sx, 800], { stroke: INK, lw: 7 }); g.rect(sx - 76, 760, 152, 60, { fill: j === i ? OR : WH, stroke: INK, lw: 4, r: 8 }); g.text(ST.segments[j], sx, 804, { size: 40, w: 800, al: 'c', tab: true }); } }
      // the cart: bed and wheels follow the width of the (possibly zoomed-out) stack
      var roll = trav * 1700 / 34, cs = stack(g, an, t, { x: 220, y: 944 - 70, w: 330, maxH: 730, labels: false, cart: true }).sc, half = 165 * cs + 26;
      g.line([220 - half, 944 - 65, 220 + half + 40, 944 - 65], { stroke: INK, lw: 8 }); g.line([220 + half + 40, 944 - 65, 470, 944 - 130], { stroke: INK, lw: 6 });
      for (j = 0; j < 2; j++) { g.save(); g.translate(220 + (j ? 1 : -1) * (half - 50), 944 - 31); g.rotate(roll); g.circle(0, 0, 30, { fill: WH, stroke: INK, lw: 6 }); g.line([-28, 0, 28, 0], { stroke: INK, lw: 4 }); g.line([0, -28, 0, 28], { stroke: INK, lw: 4 }); g.restore(); }
      legend(g, 60, 1052, K(t, an.tFirst, an.tFirst + 0.6), false, 21);
      cocomo(g, 1810, 1052, 20, K(t, an.start[6] + an.dur[6] * 0.5, an.start[6] + an.dur[6] * 0.56), 'r');
      g.restore();
      g.save(); g.alpha(intro); var h = hero(g, an, t, i, u, 470, 944, 1, 1.3, 0.9); g.restore();
      vignette(g, i, u, 470 - out * 1700 + inn * 1200, 944, 1, (1 - K(out, 0.05, 0.45)) * (1 - inn), h);
      e.walking = false;
    }
    // ---------- animation 3: the ledger (rows on the left, small theatre on the right, monthly columns at the end) ----------
    function drawLedger(g, an, t) {
      var i = locate(an, t), u = (t - an.start[i]) * BASE[i] / an.dur[i], d = an.start[i + 1] - t;
      var intro = i === 0 ? K(u, 0.7, 1.7) : 1, late = K(t, an.start[5] + 0.2, an.start[5] + 1.2), j;
      g.save(); g.alpha(intro);
      title(g, an, t, i, 70, 290, 640, 1);
      // rows: one line per period, the current one highlighted
      var rw = mix(1000, 540, late), rh = mix(96, 54, late), top = mix(360, 570, late);
      for (j = 0; j < 6; j++) {
        var k = pop(t, an.start[j] + Math.min(1.2, an.dur[j] * 0.3), 0.5); if (j === 0) k = pop(t, an.start[0] + an.dur[0] * 0.55, 0.5); if (k <= 0.01) continue;
        g.save(); g.translate(70, top + j * (rh + 10) + rh / 2); g.scale(Math.min(k, 1.03)); g.alpha(clamp(k * 2, 0, 1));
        g.rect(0, -rh / 2, rw, rh, { fill: j === i ? C.YEL : j % 2 ? PALE : WH, stroke: INK, lw: 4.5, r: 12 });
        g.text(CAREER[j], 24, late > 0.5 ? 11 : 15, { size: late > 0.5 ? 32 : 44, w: 800, c: ORD, tab: true }); var ps = an.pubs.filter(function (p) { return p.c === j; }), pi, pxr = rw - 12;
        g.text(T((late > 0.5 ? (ps.length > 1 ? 'row.' : 'box.') : 't.') + CAREER[j]), late > 0.5 ? 126 : 170, late > 0.5 ? 10 : 14, { size: late > 0.5 ? 27 : 38, w: 600 });
        for (pi = ps.length - 1; pi >= 0; pi--) { var pa = K(t, ps[pi].t, ps[pi].t + 0.35);
          if (late <= 0.5) pubTag(g, rw - 16, (pi - (ps.length - 1) / 2) * 27, T(ps[pi].k), 18, pa);
          else if (ps.length < 4) pxr -= pubTag(g, pxr, 0, T(ps[pi].k), 14, pa) + 6;
          else { pubTag(g, pxr, (pi % 2 ? 1 : -1) * 12, T(ps[pi].k), 14, pa); if (!(pi % 2)) pxr -= Math.max(pubTag(g, 0, 0, T(ps[pi].k), 14, 0), pubTag(g, 0, 0, T(ps[pi + 1].k), 14, 0)) + 6; } }
        g.restore();
      }
      g.restore();
      var th = 1 - K(late, 0, 0.5); // the theatre fades when the monthly columns take over
      e.notags = true;
      if (th > 0.01) { g.save(); g.alpha(intro * th); ground(g, 1130, 1880, 944); var h = hero(g, an, t, i, u, 1140, 944, 0.62, 0.4, 0.3); g.restore();
        vignette(g, i, u, 1140, 944, 0.62, th * (i < N - 1 ? clamp(d / 0.4, 0, 1) : 1) * (i ? K(t - an.start[i], 0, 0.3) : 1), h); }
      e.notags = false;
      if (late > 0.01) { g.save(); g.alpha(late);
        // columns of index boxes on ONE vertical scale (one box = one year of his production before AI): one column per year 2017-2025 (value under it),
        // then one per month of 2026 (value above it); the last box of a column is partial; npm packages as "+N" under the months
        var x0 = 870, base = 900, cw = 36, yp = 48, mp = 44, uh = 14, cnt = {}, mk = T('months'), PY = F.prod.years, ny = PY.length, mx0 = x0 + ny * yp + 46;
        var colX = function (c) { return c < ny ? x0 + c * yp : mx0 + (c - ny) * mp; };
        ground(g, x0 - 8, x0 + ny * yp - 4, base + 2); ground(g, mx0 - 10, mx0 + 11 * mp, base + 2);
        for (j = 0; j < an.units.length; j++) { var un = an.units[j]; if (un.t - 0.4 > t) continue; var q = K(t, un.t - 0.4, un.t), n0 = cnt[un.col] || 0; cnt[un.col] = n0 + 1;
          var bh = un.fr >= 1 ? uh - 3 : Math.max(2, un.fr * uh - 3), btop = base - n0 * uh - 3 - bh;
          g.rect(colX(un.col) + 3, btop - (1 - q * q) * Math.max(50, Math.min(420, btop - 436)), cw - 6, bh, /* a box never starts its fall over the counters */ { fill: un.col % 2 ? PALE : WH, stroke: INK, lw: 2, r: Math.min(2, bh / 2), wob: 0.4 });
          if (un.last && un.m >= 12) g.text(fmt1(un.n), colX(un.col) + cw / 2, btop - 6, { size: 14, w: 700, al: 'c', c: INK, a: K(t, un.t, un.t + 0.3) }); }
        for (j = 0; j < ny; j++) { g.text(String(PY[j].y), colX(j) + cw / 2, base + 27, { size: 16, w: 700, al: 'c', c: MUTE }); g.text(fmt1(PY[j].i), colX(j) + cw / 2, base + 47, { size: 14, w: 800, al: 'c', c: INK }); }
        for (j = 12; j < F.months.length; j++) { var mx = colX(ny + j - 12) + cw / 2; g.text(mk[+F.months[j].slice(5) - 1].charAt(0).toUpperCase(), mx, base + 30, { size: 20, w: 600, al: 'c', c: MUTE });
          if (F.newPkgs[j]) g.text('+' + F.newPkgs[j], mx, base + 56, { size: 17, w: 800, al: 'c', c: ORD, a: K(e.clock, j, j + 0.6) }); }
        var ycx = x0 + (ny * yp - (yp - cw)) / 2; g.text(T('v25.code'), ycx, base + 86, { size: 21, w: 800, al: 'c', c: ORD }); g.text(T('v25.src', { y: F.prod.base }), ycx, base + 108, { size: 16, w: 500, al: 'c', c: MUTE });
        g.text(T('v26.permonth'), mx0 + (11 * mp - (mp - cw)) / 2, base + 86, { size: 21, w: 700, al: 'c', c: INK });
        legend(g, 1060, 1036, 1, true, 20, true);
        counters2(g, 1200, 140, 1);
        achievements(g, i === 6 ? u : -1, 860, 426, 540, true);
        g.save(); g.alpha(K(late, 0.6, 1)); hero(g, an, t, i, u, 610, 944, 0.62, 0.4, 0.3); g.restore();
        g.restore();
        if (i === 6) { g.save(); g.translate(70, 1039); A.tag(g, T('v26.spare'), 0, 0, pop(u, 8.6), { size: 26, fill: C.YEL, al: 'l' }); g.restore(); }
      }
    }

    function counters2(g, x, y, a) { // compact counters for the ledger
      var m = e.clock, i = Math.min(F.months.length - 1, Math.floor(m)), f = clamp(m - i, 0, 1), mo = F.months[i];
      var val = function (arr) { return mix(arr[i], arr[i + 1], f); };
      g.text(T('months')[+mo.slice(5) - 1] + ' ' + mo.slice(0, 4), x, y + 40, { size: 46, w: 800, c: ORD, a: a }); g.text(asOf(), x, y - 12, { size: 17, w: 500, c: MUTE, a: a });
      var rows = [idxCounter(i, f, true), [fmtBig(val(F.sloc)), 'v26.sloc'], [fmt(val(F.pkgs)), 'v26.pkgs'], [fmtBig(val(F.dl)), 'v26.dl']];
      for (var r = 0; r < 4; r++) { var cx = x + (r % 2) * 330, cy = y + 140 + Math.floor(r / 2) * 100; g.text(rows[r][0], cx, cy, { size: 60, w: 800, tab: true, a: a }); g.text(T(rows[r][1]), cx, cy + 32, { size: 24, w: 500, c: MUTE, a: a }); }
    }

    var DRAW = { tower: drawTower, walk: drawWalk, ledger: drawLedger };
    return {
      anims: anims, segments: ST.segments,
      locate: function (id, t) { return locate(anims[id], t); },
      // env: { wall (s), reduced }
      draw: function (g, id, t, env) {
        var an = anims[id]; t = clamp(t, 0, an.total);
        e.wall = env.reduced ? 0 : env.wall; e.reduced = env.reduced; e.clock = an.clockAt(t); e.beat = (t - an.start[6]) / (60 / D.cfg.bpm);
        DRAW[id](g, an, t);
      },
    };
  }
  window.BioScenes = { create: create, fmt: fmt };
})();
