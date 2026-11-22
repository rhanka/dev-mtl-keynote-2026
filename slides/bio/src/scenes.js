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
          tg(g, 'v16.oss', 620, -190, pop(u, 4.4), { size: 30, fill: C.BL });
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
        tg(g, 'v22.ma', 500, -250, pop(u, 3.2), { size: 30 });
        g.save(); g.m = [1, 0, 0, 1, 0, 0]; A.spark(g, D.cfg.spark, h.head[0], h.head[1] - 70, pop(u, 4.6) * 0.9, K(u, 4.9, 5.1)); g.restore();
        tg(g, 'v22.pivot', 500, -340, pop(u, 4.9), { size: 32, fill: OR });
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
        tg(g, 'v25.arch', 690, -385, pop(u, 2.6), { size: 30 });
        var ck = K(u, 3.3, 5.6);
        if (u > 3.2 && !e.notags) { g.save(); g.alpha(K(u, 3.2, 3.5)); var w = g.text(fmt(F.y2025 * ck), 300, -470, { size: 84, w: 800, c: ORD, tab: true }); g.text(T('v25.commits'), 300 + Math.max(w, g.measure(fmt(F.y2025), 84, 800)) + 22, -470, { size: 38, w: 600 }); g.restore(); }
      },
    };
    // 2026: counters by month, the four achievements, and the handover line.
    V[6] = {
      pose: function (u) { var b = e.beat, s = Math.sin(Math.PI * b), on = K(u, 0.3, 0.8) * (1 - K(u, 10, 10.6)); return P({ x: 140, look: 5, aL: 0.12 + on * (1.5 + 1.0 * s), aR: 0.12 + on * (1.5 - 1.0 * s), eL: 0.1 - on * 0.5, eR: 0.1 - on * 0.5, y: -on * Math.abs(s) * 14, mood: on > 0.5 ? 2 : 1, face: 1 }); },
      draw: function (g, u) { counters(g, 400, -622, 800, K(u, 0.2, 0.6));
        achievements(g, u, 400, -292, 800);
        tg(g, 'v26.spare', 620, 48, pop(u, 8.6), { size: 30, fill: C.YEL });
      },
    };
    function counters(g, x, y, w, a) { // x, y = top left; four live figures for the current month
      if (a <= 0.01 || e.notags) return;
      var m = e.clock, i = Math.min(F.months.length - 1, Math.floor(m)), f = clamp(m - i, 0, 1), mo = F.months[Math.min(i, F.months.length - 1)];
      var val = function (arr) { return mix(arr[i], arr[i + 1], f); };
      g.save(); g.alpha(a);
      g.text(T('months')[+mo.slice(5) - 1] + ' ' + mo.slice(0, 4), x, y + 50, { size: 54, w: 800, c: ORD }); g.text(asOf(), x + w, y + 46, { size: 21, w: 500, c: MUTE, al: 'r' });
      var rows = [[fmt(val(F.commitsCum)), 'v26.commits'], [fmtBig(val(F.sloc)), 'v26.sloc'], [fmt(val(F.pkgs)), 'v26.pkgs'], [fmtBig(val(F.dl)), 'v26.dl']];
      for (var r = 0; r < 4; r++) { var cx = x + (r % 2) * w / 2, cy = y + 140 + Math.floor(r / 2) * 134;
        g.text(rows[r][0], cx, cy, { size: 74, w: 800, tab: true }); g.text(T(rows[r][1]), cx, cy + 40, { size: 30, w: 500, c: MUTE }); }
      g.restore();
    }
    function asOf() { var d = F.collectedAt; return T('v26.asof', { d: +d.slice(8, 10) + ' ' + T('months')[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) }); }
    function achievements(g, u, x, y, w, two) {
      if (e.notags) return; var a = F.ach, items = [
        [T('ach.immo', { sloc: Math.round(a.immoSloc / 1000) }), T('ach.immo.s')], [T('ach.ds', { n: a.dsComponents }), T('ach.ds.s', { fw: a.dsFrameworks, th: a.dsThemes })],
        [T('ach.h2a'), T('ach.h2a.s')], [T('ach.engram'), T('ach.engram.s')]], hh = two ? 68 : 60;
      for (var i = 0; i < 4; i++) { var k = pop(u, 2.4 + i * 1.6); if (k <= 0.01) continue; var cy = y + i * (hh + 10);
        g.save(); g.translate(x + w / 2, cy + hh / 2); g.scale(0.7 + 0.3 * Math.min(k, 1.04)); g.alpha(clamp(k * 2, 0, 1));
        g.rect(-w / 2, -hh / 2, w, hh, { fill: i % 2 ? PALE : WH, stroke: INK, lw: 4, r: 14 });
        if (two) { g.text(items[i][0], -w / 2 + 18, -4, { size: 27, w: 700 }); g.text(items[i][1], -w / 2 + 18, 23, { size: 22, w: 500, c: MUTE }); }
        else { var tw = g.text(items[i][0], -w / 2 + 20, 10, { size: 28, w: 700 }); g.text('· ' + items[i][1], -w / 2 + 30 + tw, 10, { size: 24, w: 500, c: MUTE }); }
        g.restore(); }
    }

    // ---------- timing ----------
    var anims = {};
    ST.anims.forEach(function (a) {
      var st = [0]; a.durations.forEach(function (d) { st.push(st[st.length - 1] + d); });
      var o = anims[a.id] = { id: a.id, dur: a.durations, start: st, total: st[N], units: [], mb: [] };
      // month clock: 2025 months run during the 2025 period, 2026 months during the 2026 period
      var w5 = [st[5] + a.durations[5] * 0.45, st[5] + a.durations[5] * 0.97], w6 = [st[6] + a.durations[6] * 0.06, st[6] + a.durations[6] * 0.86];
      o.clockAt = function (t) { return t <= w5[0] ? 0 : t < w5[1] ? (t - w5[0]) / (w5[1] - w5[0]) * 12 : t < w6[0] ? 12 : Math.min(F.months.length, 12 + (t - w6[0]) / (w6[1] - w6[0]) * (F.months.length - 12)); };
      var timeAt = function (c) { return c <= 12 ? mix(w5[0], w5[1], c / 12) : mix(w6[0], w6[1], (c - 12) / (F.months.length - 12)); };
      var per = a.id === 'ledger' ? ST.ledgerCommitsPerBox : ST.commitsPerBox, carry = 0, grid = 60 / D.cfg.bpm / 4;
      F.months.forEach(function (mo, mi) {
        var c = F.commits[mi] + carry, nb = Math.floor(c / per); carry = c - nb * per; var list = [];
        for (var j = 0; j < nb; j++) list.push('c'); o.mb[mi] = nb;
        list.forEach(function (kind, j) { o.units.push({ t: Math.round(timeAt(mi + (j + 0.5) / list.length) / grid) * grid, kind: kind, m: mi, j: j }); });
      });
      o.careerAt = a.durations.map(function (d, i) { return i === 5 ? st[5] + Math.min(1.6, d * 0.3) : st[i + 1] - 0.9; }); // landing time of each career box (the last period has none)
      o.t2025 = w5[0];
    });
    function locate(an, t) { var i = 0; while (i < N - 1 && t >= an.start[i + 1]) i++; return i; }

    // ---------- shared pieces ----------
    var CAREER = ['1994', '2002', '2008', '2016', '2022', '2025'];
    // The stack: six career boxes, then unit boxes on top. Anchored bottom-center, zooms out to fit maxH.
    function stack(g, an, t, o) {
      var bw = o.w, bh = 84, gap = 8, cols = o.cols || 5, uw = bw / cols, uh = 38, i, landedC = 0, landedU = 0;
      for (i = 0; i < 6; i++) landedC += K(t, an.careerAt[i] - 0.5, an.careerAt[i]);
      for (i = 0; i < an.units.length; i++) { if (an.units[i].t - 0.4 > t) break; landedU += K(t, an.units[i].t - 0.4, an.units[i].t); }
      var hgt = landedC * (bh + gap) + Math.ceil(landedU / cols) * uh + 30, sc = Math.min(1, o.maxH / hgt);
      g.save(); g.translate(o.x, o.y); g.scale(sc);
      if (!o.cart) g.line([-bw / 2 - 30, 4, bw / 2 + 30, 4], { stroke: INK, lw: 6 });
      for (i = 0; i < 6; i++) {
        var k = K(t, an.careerAt[i] - 0.5, an.careerAt[i]); if (k <= 0) continue;
        var y = -(i + 1) * (bh + gap) + gap - (1 - k * k) * 700, sq = t > an.careerAt[i] ? 1 - 0.12 * Math.max(0, 1 - (t - an.careerAt[i]) * 5) : 1;
        g.save(); g.translate(0, y + bh); g.scale(2 - sq, sq);
        g.rect(-bw / 2, -bh, bw, bh, { fill: i === 5 ? OR : i % 2 ? PALE : WH, stroke: INK, lw: 4.5, r: 10 });
        if (o.labels) { g.text(CAREER[i], -bw / 2 + 18, -bh / 2 + 13, { size: 36, w: 800, c: i === 5 ? INK : ORD }); g.text(T('box.' + CAREER[i]), -bw / 2 + 34 + g.measure('0000', 36, 800), -bh / 2 + 11, { size: 28, w: 600 }); }
        else g.text(CAREER[i], 0, -bh / 2 + 17, { size: 50, w: 800, al: 'c', c: i === 5 ? INK : ORD });
        g.restore();
      }
      var top = -6 * (bh + gap) + gap, lastRow = -1;
      for (i = 0; i < an.units.length; i++) {
        var un = an.units[i]; if (un.t - 0.4 > t) break;
        var q = K(t, un.t - 0.4, un.t), col = i % cols, row = Math.floor(i / cols), ux = -bw / 2 + col * uw + 2, uy = top - (row + 1) * uh - (1 - q * q) * 560;
        A.unit(g, ux, uy + 3, uw - 4, uh - 5, un.m % 2 ? PALE : WH, (1 - q) * ((i * 37 % 7) - 3) * 0.12);
        // month marker on the left: the month, and the npm packages published that month as "+N" (a count, not a height)
        if (o.months && un.j === 0 && un.m >= 12 && (an.mb[un.m] >= 2 || F.newPkgs[un.m] > 0)) {
          var lr = Math.max(row, lastRow + 1), last = Math.floor((i + an.mb[un.m] - 1) / cols);
          if (lr <= last) { lastRow = lr; var by = top - lr * uh - 9, pk = F.newPkgs[un.m] ? '+' + F.newPkgs[un.m] : '', pw = pk ? g.measure(pk, 30, 800) + 10 : 0, la = K(t, un.t, un.t + 0.3);
            if (pk) g.text(pk, -bw / 2 - 14, by, { size: 30, w: 800, c: ORD, al: 'r', a: la });
            g.text(T('months')[+F.months[un.m].slice(5) - 1], -bw / 2 - 14 - pw, by, { size: 28, w: 600, c: MUTE, al: 'r', a: la }); }
        }
      }
      g.restore();
      return { sc: sc, top: o.y - hgt * sc };
    }
    function legend(g, x, y, a, per, pk) { if (a <= 0.01) return; g.save(); g.alpha(a);
      A.unit(g, x, y - 23, 42, 28, WH); var w = g.text(T('v26.legend.c', { n: per }), x + 52, y, { size: 25, w: 500, c: MUTE });
      if (pk) { var w2 = g.text('+N', x + 52 + w + 24, y, { size: 25, w: 800, c: ORD }); g.text(T('v26.legend.p'), x + 52 + w + 32 + w2, y, { size: 25, w: 500, c: MUTE }); }
      g.restore(); }

    function title(g, an, t, i, x, y, maxW, a) {
      var end = i === 6 && t > an.start[6] + an.dur[6] * 0.9, u = t - an.start[i];
      var k = Math.min(K(u, 0, 0.35), 1), id = ST.segments[i];
      g.save(); g.alpha(a * k);
      g.text(id, x, y, { size: 150, w: 800, c: INK, tab: true });
      var tx = x + g.measure('0000', 150, 800) + 36, ek = end ? K(t, an.start[6] + an.dur[6] * 0.9, an.start[6] + an.dur[6] * 0.9 + 0.5) : 0;
      if (ek < 1) { g.text(T('t.' + id), tx, y - 62, { size: 54, w: 800, c: ORD, a: 1 - ek }); g.para(T('s.' + id), tx, y - 8, maxW, { size: 36, w: 500, c: MUTE, a: 1 - ek }); }
      if (ek > 0) { g.text(T('t.end'), tx, y - 62, { size: 60, w: 800, c: ORD, a: ek }); g.para(T('s.end'), tx, y - 8, maxW, { size: 36, w: 500, c: MUTE, a: ek }); }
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
      legend(g, 1262, 1012, K(t, an.t2025, an.t2025 + 0.6), ST.commitsPerBox, true);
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
      var roll = trav * 1700 / 34, cs = stack(g, an, t, { x: 220, y: 944 - 70, w: 330, maxH: 730, labels: false, cols: 3, cart: true }).sc, half = 165 * cs + 26;
      g.line([220 - half, 944 - 65, 220 + half + 40, 944 - 65], { stroke: INK, lw: 8 }); g.line([220 + half + 40, 944 - 65, 470, 944 - 130], { stroke: INK, lw: 6 });
      for (j = 0; j < 2; j++) { g.save(); g.translate(220 + (j ? 1 : -1) * (half - 50), 944 - 31); g.rotate(roll); g.circle(0, 0, 30, { fill: WH, stroke: INK, lw: 6 }); g.line([-28, 0, 28, 0], { stroke: INK, lw: 4 }); g.line([0, -28, 0, 28], { stroke: INK, lw: 4 }); g.restore(); }
      legend(g, 60, 1050, K(t, an.t2025, an.t2025 + 0.6), ST.commitsPerBox, false);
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
        g.text(CAREER[j], 24, late > 0.5 ? 11 : 15, { size: late > 0.5 ? 32 : 44, w: 800, c: ORD, tab: true }); g.text(T((late > 0.5 ? 'box.' : 't.') + CAREER[j]), late > 0.5 ? 126 : 170, late > 0.5 ? 10 : 14, { size: late > 0.5 ? 27 : 38, w: 600 });
        g.restore();
      }
      g.restore();
      var th = 1 - K(late, 0, 0.5); // the theatre fades when the monthly columns take over
      e.notags = true;
      if (th > 0.01) { g.save(); g.alpha(intro * th); ground(g, 1130, 1880, 944); var h = hero(g, an, t, i, u, 1140, 944, 0.62, 0.4, 0.3); g.restore();
        vignette(g, i, u, 1140, 944, 0.62, th * (i < N - 1 ? clamp(d / 0.4, 0, 1) : 1) * (i ? K(t - an.start[i], 0, 0.3) : 1), h); }
      e.notags = false;
      if (late > 0.01) { g.save(); g.alpha(late);
        // monthly columns since Jan 2025: one box per unit of commits; npm packages published that month as "+N" under the axis
        var x0 = 860, base = 900, cw = 43, uh = 20, cnt = {}, per = ST.ledgerCommitsPerBox;
        ground(g, x0 - 16, x0 + 23 * cw + 6, base + 2);
        for (j = 0; j < an.units.length; j++) { var un = an.units[j]; if (un.t - 0.4 > t) break; var q = K(t, un.t - 0.4, un.t), n = cnt[un.m] = (cnt[un.m] || 0) + 1;
          A.unit(g, x0 + un.m * cw + 4, base - n * uh - (1 - q * q) * 420, cw - 8, uh - 3, un.m % 2 ? PALE : WH, 0); }
        for (j = 0; j < F.months.length; j++) {
          if (j % 3 === 0) g.text(T('months')[+F.months[j].slice(5) - 1] + (j % 12 === 0 ? ' ' + F.months[j].slice(0, 4) : ''), x0 + j * cw + cw / 2, base + 34, { size: 24, w: 600, al: 'c', c: MUTE });
          if (F.newPkgs[j]) g.text('+' + F.newPkgs[j], x0 + j * cw + cw / 2, base + 64, { size: 19, w: 800, al: 'c', c: ORD, a: K(e.clock, j, j + 0.6) });
        }
        legend(g, 1090, 1046, 1, per, true);
        counters2(g, 1200, 140, 1);
        achievements(g, i === 6 ? u : -1, 860, 452, 560, true);
        g.save(); g.alpha(K(late, 0.6, 1)); hero(g, an, t, i, u, 610, 944, 0.62, 0.4, 0.3); g.restore();
        g.restore();
        if (i === 6) { g.save(); g.translate(70, 1040); A.tag(g, T('v26.spare'), 0, 0, pop(u, 8.6), { size: 27, fill: C.YEL, al: 'l' }); g.restore(); }
      }
    }

    function counters2(g, x, y, a) { // compact counters for the ledger
      var m = e.clock, i = Math.min(F.months.length - 1, Math.floor(m)), f = clamp(m - i, 0, 1), mo = F.months[i];
      var val = function (arr) { return mix(arr[i], arr[i + 1], f); };
      g.text(T('months')[+mo.slice(5) - 1] + ' ' + mo.slice(0, 4), x, y + 40, { size: 46, w: 800, c: ORD, a: a }); g.text(asOf(), x, y + 68, { size: 21, w: 500, c: MUTE, a: a });
      var rows = [[fmt(val(F.commitsCum)), 'v26.commits'], [fmtBig(val(F.sloc)), 'v26.sloc'], [fmt(val(F.pkgs)), 'v26.pkgs'], [fmtBig(val(F.dl)), 'v26.dl']];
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
