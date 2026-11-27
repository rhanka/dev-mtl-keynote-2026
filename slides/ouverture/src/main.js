// Opening slide of the keynote: the conference, the title, "who I am". One Canvas 2D scene on a 1920x1080 stage.
// Three ink lines and the faces of the day are the same objects in every view; only their targets change.
(function () {
  'use strict';
  var W = 1920, H = 1080, ID = 'ouverture', NS = 'slide', N = 121;
  var NAVY = '#01055e', INK = '#0b0d32', NAVYL = '#2f338c', OR = '#ff9b62', ORD = '#e87432', GREY = '#374151', MUTE = '#6b7280', PALE = '#eef0fb';
  var FONT = '"Inter Variable", Inter, system-ui, sans-serif';
  // The book of the bio's first image (slides/bio/src/scenes.js: centre 960,590, height 930, width = height * 0.673).
  var BOOK = { x: 647, y: 125, w: 626, h: 930 };
  var TRACK_Y = { 1: 590, 2: 750, 3: 910 }, KEY = [230, 750]; // the day ends above y = 1010: the deck keeps its controls in the bottom right corner

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mix(a, b, k) { return a + (b - a) * k; }
  function K(v, a, b) { return clamp((v - a) / (b - a), 0, 1); }
  function ease(k) { return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function rgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function css(c, a) { return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (a == null ? 1 : a) + ')'; }
  function hash(i, seed) { var s = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }
  function noise(x, seed) { var i = Math.floor(x), f = x - i; f = f * f * (3 - 2 * f); return mix(hash(i, seed), hash(i + 1, seed), f); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  // ---------- polylines ----------
  function bez(p0, p1, p2, p3, n) { var o = []; for (var i = 1; i <= n; i++) { var t = i / n, u = 1 - t; o.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); } return o; }
  // n points along the polyline, evenly spaced; with `keep` every vertex is one of them (sharp corners stay sharp).
  function resample(v, n, keep) {
    var len = [], L = 0, i, j, out = new Float32Array(n * 2);
    for (i = 1; i < v.length; i++) { var d = Math.hypot(v[i][0] - v[i - 1][0], v[i][1] - v[i - 1][1]); len.push(d); L += d; }
    if (keep) {
      var cnt = len.map(function (d) { return Math.max(1, Math.round((n - 1) * d / L)); }), sum = cnt.reduce(function (a, b) { return a + b; }, 0), big = len.indexOf(Math.max.apply(null, len));
      cnt[big] += n - 1 - sum; var q = 0;
      for (i = 0; i < len.length; i++) for (j = 0; j < cnt[i]; j++) { var f = j / cnt[i]; out[q++] = mix(v[i][0], v[i + 1][0], f); out[q++] = mix(v[i][1], v[i + 1][1], f); }
      out[q++] = v[v.length - 1][0]; out[q] = v[v.length - 1][1]; return out;
    }
    var seg = 0, acc = 0;
    for (i = 0; i < n; i++) {
      var s = L * i / (n - 1);
      while (seg < len.length - 1 && acc + len[seg] < s) { acc += len[seg]; seg++; }
      var g = len[seg] ? clamp((s - acc) / len[seg], 0, 1) : 0;
      out[i * 2] = mix(v[seg][0], v[seg + 1][0], g); out[i * 2 + 1] = mix(v[seg][1], v[seg + 1][1], g);
    }
    return out;
  }

  function start(root) {
    // The poll page of the QR: variant B when the deck asks for it (deck/deck-data.js `poll: { variant: 'b' }`), else the default one.
    var POLL = window.OUVERTURE_DATA.poll; try { if (window.OUVERTURE_DATA.pollB && window.parent !== window && window.parent.DECK && window.parent.DECK.poll && window.parent.DECK.poll.variant === 'b') POLL = window.OUVERTURE_DATA.pollB; } catch (e) { /* another origin: default */ }
    try { if (window.parent !== window && window.parent.DECK && window.parent.DECK.poll && window.parent.DECK.poll.qr === false) POLL = null; } catch (e) { /* another origin: default */ } // deck: no poll QR
    var D = window.OUVERTURE_DATA, TERMS = D.terms, VIEWS = {}, DEFAULT_SEQ = D.views.slice(), SEQ = DEFAULT_SEQ.slice();
    D.views.forEach(function (v) { VIEWS[v] = 1; });
    var params = new URLSearchParams(location.search);
    var reduced = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || params.get('motion') === 'reduce';
    var S = { view: SEQ[0], lang: 'fr', leaving: false, paused: false, k: 1 };
    function T(k) { var t = TERMS[k]; return t ? (t[S.lang] != null ? t[S.lang] : t.fr) : k; }

    // ---------- DOM ----------
    root.className = 'ss-viewport' + (reduced ? ' is-reduced' : '');
    var stage = el('div', 'ss-stage'), surface = el('div', 'ss-surface'), canvas = el('canvas', 'ss-canvas');
    surface.tabIndex = 0; canvas.setAttribute('role', 'img');
    var header = el('header', 'ss-header'), logo = el('button', 'ss-logo', D.logo), nav = el('nav', 'ss-nav'), langBtn = el('button', 'ss-lang');
    logo.setAttribute('aria-label', 'First step');
    var steps = el('div', 'ss-steps'), tip = el('div', 'ov-tip'), sr = el('div', 'ov-sr'); sr.setAttribute('aria-live', 'polite');
    header.appendChild(logo); header.appendChild(nav); header.appendChild(langBtn);
    surface.appendChild(canvas); stage.appendChild(surface); stage.appendChild(tip); stage.appendChild(steps); stage.appendChild(sr); stage.appendChild(header); root.appendChild(stage);
    var g = null; try { g = canvas.getContext('2d'); } catch (e) { g = null; }
    if (params.get('renderer') === 'none') g = null;
    var fallback = null; if (!g) { canvas.style.display = 'none'; fallback = el('div', 'ov-fallback'); stage.insertBefore(fallback, tip); }

    // ---------- images ----------
    var SP = D.speakers, keyIdx = 0, need = function () {};
    SP.forEach(function (s, i) {
      if (s.keynote) keyIdx = i;
      var im = new Image(); im.onload = function () {
        var c = document.createElement('canvas'), z = 360; c.width = c.height = z; var x = c.getContext('2d'); if (!x) return;
        x.beginPath(); x.arc(z / 2, z / 2, z / 2, 0, Math.PI * 2); x.clip();
        var m = Math.min(im.naturalWidth, im.naturalHeight); x.drawImage(im, (im.naturalWidth - m) / 2, (im.naturalHeight - m) / 2, m, m, 0, 0, z, z);
        s.disc = c; need();
      }; im.src = s.face;
    });
    var cover = new Image(), coverOk = false; cover.onload = function () { coverOk = true; need(); }; cover.src = D.cover;
    var logoImg = new Image(), logoOk = false; logoImg.onload = function () { logoOk = true; need(); };
    logoImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(D.logo.replace('<svg ', '<svg width="1059.62" height="234.81" ').replace(/currentColor/g, NAVY).replace('<text ', '<text font-family="Arial, Helvetica, sans-serif" '));
    var qrImg = new Image(), qrOk = false;
    if (POLL && POLL.qrSvg) {
      qrImg.onload = function () { qrOk = true; need(); };
      qrImg.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(POLL.qrSvg);
    }

    // ---------- text helpers (stage units) ----------
    function font(size, weight, italic) { return (italic ? 'italic ' : '') + (weight || 500) + ' ' + size + 'px ' + FONT; }
    function tw(str, f, ls) { if (!g) return str.length * 20; g.font = f; if ('letterSpacing' in g) g.letterSpacing = (ls || 0) + 'px'; var w = g.measureText(str).width; if ('letterSpacing' in g) g.letterSpacing = '0px'; return w; }
    function text(str, x, y, f, color, a, al, ls) {
      if (a <= 0.003) return; g.save(); g.globalAlpha *= a; g.font = f; g.fillStyle = color; g.textAlign = al || 'left'; g.textBaseline = 'alphabetic';
      if ('letterSpacing' in g) g.letterSpacing = (ls || 0) + 'px'; g.fillText(str, x, y); g.restore();
    }
    // Greedy wrap of styled runs: [{ s, f, c }] -> lines of [{ s, f, c, x }].
    function wrap(runs, maxW) {
      var lines = [[]], x = 0;
      runs.forEach(function (r) {
        r.s.split(/(\s+)/).forEach(function (wd) {
          if (!wd) return; var sp = /^\s+$/.test(wd), w = tw(wd, r.f);
          if (!sp && x + w > maxW && x > 0 && !/^[:;?!»”]+$/.test(wd)) { var ln = lines[lines.length - 1]; while (ln.length && /^\s+$/.test(ln[ln.length - 1].s)) ln.pop(); lines.push([]); x = 0; }
          if (sp && x === 0) return;
          lines[lines.length - 1].push({ s: wd, f: r.f, c: r.c, x: x }); x += w;
        });
      });
      return lines;
    }
    function timeLabel(t) { var h = Math.floor(t / 60), m = t % 60; return S.lang === 'fr' ? h + ' h' + (m ? ' ' + (m < 10 ? '0' : '') + m : '') : h + ':' + (m < 10 ? '0' : '') + m; }
    function slotX(t) { return 450 + (t - 600) / 375 * 1250; }

    // ---------- title metrics (they place the orange line) ----------
    var M = {};
    // Keynote wording in the current language: French from the published data, English from data/ouverture.json (keynoteEn).
    function KN(k) { var e = S.lang === 'en' && D.keynote.en; return e && e[k] != null ? e[k] : D.keynote[k]; }
    function measure() {
      var t = KN('title'), mc = /\s?:\s/.exec(t), l1 = mc ? t.slice(0, mc.index + mc[0].length - 1) : t, l2 = mc ? t.slice(mc.index + mc[0].length) : '';
      var base = 92, w = Math.max(tw(l1, font(base, 780), -1), tw(l2, font(base, 780), -1)), size = Math.min(base, Math.floor(base * 1700 / w));
      var f = font(size, 780), key = S.lang === 'en' && D.keynote.en ? D.keynote.en.underline : 'à la décision', at = l1.indexOf(key);
      M.title = { l1: l1, l2: l2, size: size, f: f, y1: 310, y2: 310 + Math.round(size * 1.16) };
      M.under = at >= 0 ? [110 + tw(l1.slice(0, at), f, -1), 110 + tw(l1.slice(0, at + key.length), f, -1), M.title.y1 + size * 0.17] : [110, 110 + tw(l1, f, -1), M.title.y1 + size * 0.17];
      M.qui = { f: font(86, 800), w: tw(T('qui.title'), font(86, 800), -1) };
      var qf = font(40, 400), qb = font(40, 700);
      M.quote = wrap([{ s: S.lang === 'fr' ? '« ' : '“', f: qf, c: GREY }, { s: KN('lead'), f: qf, c: GREY }, { s: KN('ask'), f: qb, c: INK }, { s: S.lang === 'fr' ? ' »' : '”', f: qf, c: GREY }], 1660);
      M.role = wrap([{ s: D.keynote.position, f: font(26, 500), c: GREY }], 520);
    }

    // ---------- targets per view ----------
    var others = []; SP.forEach(function (s, i) { if (!s.keynote) others.push(i); });
    function layout(view) {
      var faces = [], lines = [], i, a = view === 'pre' ? 'conf' : view;
      // faces
      if (a === 'conf') {
        var groups = {}; SP.forEach(function (s, j) { if (!s.keynote) (groups[s.t + '|' + s.track] = groups[s.t + '|' + s.track] || []).push(j); });
        SP.forEach(function (s, j) {
          if (s.keynote) { faces[j] = { x: KEY[0], y: KEY[1], d: 190, a: 1 }; return; }
          var grp = groups[s.t + '|' + s.track], n = grp.length, q = grp.indexOf(j);
          faces[j] = { x: slotX(s.t) + (n > 1 ? (q - (n - 1) / 2) * 100 : 0), y: TRACK_Y[s.track] || 750, d: n > 1 ? 106 : 122, a: 1 };
        });
        if (view === 'pre') faces.forEach(function (f) { f.d *= 0.3; f.a = 0; });
      } else if (a === 'titre') {
        others.forEach(function (j, q) { faces[j] = { x: 150 + q * (1620 / Math.max(1, others.length - 1)), y: 995, d: 66, a: 1 }; });
        faces[keyIdx] = { x: 185, y: 560, d: 150, a: 1 };
      } else {
        others.forEach(function (j, q) { faces[j] = { x: 960 + (q - (others.length - 1) / 2) * 22, y: 1055, d: 10, a: 0 }; });
        faces[keyIdx] = { x: 960, y: 420, d: 330, a: 1 };
      }
      // lines
      var ink = rgb(INK), navy = rgb(NAVY), or = rgb(ORD);
      if (a === 'conf') {
        var d = view === 'pre' ? 0 : 1;
        lines[0] = { p: resample([KEY].concat(bez(KEY, [330, 750], [300, 590], [420, 590], 18), [[1860, 590]]), N), c: ink, lw: 3.4, draw: d, a: 1 };
        lines[1] = { p: resample([KEY, [1860, 750]], N), c: ink, lw: 3.4, draw: d, a: 1 };
        lines[2] = { p: resample([KEY].concat(bez(KEY, [330, 750], [300, 910], [420, 910], 18), [[1860, 910]]), N), c: ink, lw: 3.4, draw: d, a: 1 };
      } else if (a === 'titre') {
        lines[0] = { p: resample([[70, 995], [1850, 995]], N), c: ink, lw: 3.4, draw: 1, a: 1 };
        lines[1] = { p: resample([[M.under[0], M.under[2]], [M.under[1], M.under[2]]], N), c: or, lw: 8, draw: 1, a: 1 };
        lines[2] = { p: resample([[118, 692], [118, 904]], N), c: ink, lw: 5, draw: 1, a: 1 };
      } else {
        var B = BOOK;
        lines[0] = { p: resample([[B.x, B.y + B.h], [B.x + B.w, B.y + B.h], [B.x + B.w, B.y], [B.x, B.y]], N, true), c: navy, lw: 5, draw: 1, a: 1 };
        lines[1] = { p: resample([[960 - M.qui.w / 2, 736], [960 + M.qui.w / 2, 736]], N), c: or, lw: 8, draw: 1, a: 1 };
        lines[2] = { p: resample([[B.x, B.y], [B.x, B.y + B.h]], N, true), c: navy, lw: 5, draw: 1, a: 1 };
      }
      return { faces: faces, lines: lines, g: { conf: view === 'conf' ? 1 : 0, titre: view === 'titre' ? 1 : 0, qui: view === 'qui' ? 1 : 0 } };
    }
    function copy(s) {
      return { faces: s.faces.map(function (f) { return { x: f.x, y: f.y, d: f.d, a: f.a }; }), lines: s.lines.map(function (l) { return { p: new Float32Array(l.p), c: l.c.slice(), lw: l.lw, draw: l.draw, a: l.a }; }), g: { conf: s.g.conf, titre: s.g.titre, qui: s.g.qui } };
    }

    // ---------- animation state ----------
    var cur = null, morph = null, ex = { v: 0, from: 0, to: 0, t0: 0, dur: 0 }, raf = 0, drawn = 0, pxs = 1;
    function now() { return performance.now(); }
    function setTarget(to, dur, intro) {
      if (!cur || !dur) { cur = copy(to); morph = null; } else morph = { from: copy(cur), to: to, t0: now(), dur: dur, intro: !!intro };
      need();
    }
    function applyMorph(k) {
      var m = morph, n = SP.length, SPREAD = 0.3, e = ease(k), i, j;
      for (i = 0; i < n; i++) {
        var order = i === keyIdx ? 0 : i / n, ki = ease(clamp(k * (1 + SPREAD) - SPREAD * order, 0, 1)), a = m.from.faces[i], b = m.to.faces[i], c = cur.faces[i];
        c.x = mix(a.x, b.x, ki); c.y = mix(a.y, b.y, ki); c.d = mix(a.d, b.d, ki); c.a = mix(a.a, b.a, b.a < a.a ? K(ki, 0, 0.6) : K(ki, 0.15, 0.7));
      }
      for (i = 0; i < 3; i++) {
        var la = m.from.lines[i], lb = m.to.lines[i], lc = cur.lines[i];
        for (j = 0; j < N * 2; j++) lc.p[j] = mix(la.p[j], lb.p[j], e);
        for (j = 0; j < 3; j++) lc.c[j] = mix(la.c[j], lb.c[j], e);
        lc.lw = mix(la.lw, lb.lw, e); lc.a = mix(la.a, lb.a, e); lc.draw = mix(la.draw, lb.draw, m.intro ? ease(K(k, 0.1 + i * 0.06, 0.8 + i * 0.06)) : e);
      }
      for (var name in cur.g) { var ga = m.from.g[name], gb = m.to.g[name]; cur.g[name] = mix(ga, gb, gb < ga ? K(k, 0, 0.3) : m.intro ? K(k, 0.05, 0.5) : K(k, 0.55, 1)); }
    }
    function frame(t) {
      raf = 0; if (S.paused) return; var busy = false;
      if (morph) { var k = clamp((t - morph.t0) / morph.dur, 0, 1); applyMorph(k); if (k >= 1) morph = null; else busy = true; }
      if (ex.dur) { var q = clamp((t - ex.t0) / ex.dur, 0, 1); ex.v = mix(ex.from, ex.to, ease(q)); if (q >= 1) { ex.dur = 0; ex.v = ex.to; } else busy = true; }
      draw(); if (busy) need();
    }
    need = function () { if (!raf && !S.paused && g) raf = requestAnimationFrame(frame); };
    function setExit(to, dur) { if (!dur) { ex.v = ex.to = to; ex.dur = 0; } else { ex.from = ex.v; ex.to = to; ex.t0 = now(); ex.dur = dur; } need(); }

    // ---------- drawing ----------
    function stroke(p, n, c, lw, a, seed, wob) {
      if (n < 2 || a <= 0.003) return;
      for (var pass = 0; pass < 2; pass++) {
        g.beginPath();
        for (var i = 0; i < n; i++) {
          var sd = seed + pass * 9.7, x = p[i * 2] + noise(i / 5, sd) * wob * (pass ? 1.8 : 1), y = p[i * 2 + 1] + noise(i / 5 + 40, sd) * wob * (pass ? 1.8 : 1);
          if (i) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = pass ? lw * 0.45 : lw; g.strokeStyle = css(c, a * (pass ? 0.35 : 1)); g.stroke();
      }
    }
    var ring = new Float32Array(98);
    function face(i) {
      var f = cur.faces[i], s = SP[i]; if (f.a <= 0.003 || f.d < 2) return;
      var r = f.d / 2, key = i === keyIdx;
      g.save(); g.globalAlpha = f.a;
      if (s.disc) g.drawImage(s.disc, f.x - r, f.y - r, f.d, f.d); else { g.beginPath(); g.arc(f.x, f.y, r, 0, Math.PI * 2); g.fillStyle = PALE; g.fill(); }
      g.restore();
      for (var q = 0; q < 49; q++) { var an = q / 48 * Math.PI * 2 + i; ring[q * 2] = f.x + Math.cos(an) * r; ring[q * 2 + 1] = f.y + Math.sin(an) * r; }
      stroke(ring, 49, rgb(key ? ORD : INK), key ? clamp(f.d * 0.035, 3, 7) : clamp(f.d * 0.03, 2, 3.6), f.a, 3 + i * 1.7, clamp(f.d * 0.008, 0.3, 1.2));
    }
    function drawConf(a) {
      if (a <= 0.003) return; var dy = (1 - a) * 12, C = D.counts;
      text(T('conf.welcome'), 112, 180 + dy, font(38, 600), NAVYL, a);
      if (logoOk) { g.save(); g.globalAlpha *= a; g.drawImage(logoImg, 110, 200 + dy, 496, 110); g.restore(); }
      text('2026', 632, 292 + dy, font(96, 500), ORD, a, 'left', -2);
      text(T('conf.date'), 110, 380 + dy, font(56, 750), INK, a, 'left', -0.5);
      text(T('conf.venue') + '  ·  ' + T('conf.address'), 110, 434 + dy, font(34, 500), GREY, a);
      text((S.lang === 'fr' ? '« ' : '“') + T('conf.tagline') + (S.lang === 'fr' ? ' »' : '”'), 110, 488 + dy, font(28, 400, true), MUTE, a);
      [[C.talks, 'conf.talks', 1250], [C.speakers, 'conf.speakers', 1510], [C.tracks, 'conf.tracks', 1750]].forEach(function (c) {
        text(String(c[0]), c[2], 300 + dy, font(132, 800), NAVY, a, 'center', -3); text(T(c[1]), c[2], 348 + dy, font(30, 550), GREY, a, 'center');
      });
      D.slots.forEach(function (t) {
        if (t === SP[keyIdx].t) { text(T('titre.kicker'), KEY[0], 882, font(26, 700), ORD, a, 'center', 1); text(timeLabel(t), KEY[0], 914, font(24, 500), MUTE, a, 'center'); }
        else text(timeLabel(t), slotX(t), 1008, font(24, 550), MUTE, a, 'center');
      });
      for (var k in TRACK_Y) text(T('conf.track') + ' ' + k, 1860, TRACK_Y[k] - 16, font(22, 600), MUTE, a, 'right');
    }
    function drawTitre(a) {
      if (a <= 0.003) return; var dy = (1 - a) * 12, t = M.title, kf = font(30, 700), kw = tw(T('titre.kicker').toUpperCase(), kf, 3);
      text(T('titre.kicker').toUpperCase(), 112, 196 + dy, kf, ORD, a, 'left', 3);
      text('·  ' + T('titre.when'), 112 + kw + 18, 196 + dy, font(30, 500), MUTE, a);
      text(t.l1, 110, t.y1 + dy, t.f, INK, a, 'left', -1); text(t.l2, 110, t.y2 + dy, t.f, INK, a, 'left', -1);
      text(D.keynote.name, 290, 558 + dy, font(54, 750), INK, a, 'left', -0.5);
      text(D.keynote.position, 290, 606 + dy, font(30, 500), GREY, a);
      if (POLL) {
        var qx = 1605, qy = 458 + dy, qs = 205;
        g.save(); g.globalAlpha *= a;
        g.fillStyle = '#ffffff'; g.strokeStyle = '#d6d9ea'; g.lineWidth = 2;
        g.fillRect(qx, qy, qs, qs); g.strokeRect(qx, qy, qs, qs);
        if (qrOk) { g.imageSmoothingEnabled = false; g.drawImage(qrImg, qx, qy, qs, qs); }
        g.restore();
        text(T('titre.pollKicker').toUpperCase(), qx - 22, qy + 62, font(22, 700), ORD, a, 'right', 2);
        text(POLL.host, qx - 22, qy + 102, font(20, 600), GREY, a, 'right');
        text(POLL.path, qx - 22, qy + 148, font(38, 800), NAVY, a, 'right', -0.5);
        text(T('titre.pollHint'), qx - 22, qy + 184, font(20, 500), MUTE, a, 'right');
      }
      text(T('titre.question').toUpperCase(), 152, 724 + dy, font(24, 700), ORD, a, 'left', 2);
      text(T('titre.source'), 1810, 724 + dy, font(22, 500), MUTE, a, 'right');
      M.quote.forEach(function (ln, i) { ln.forEach(function (w) { text(w.s, 150 + w.x, 782 + i * 56 + dy, w.f, w.c, a); }); });
    }
    function drawQui(a) {
      if (a <= 0.003) return; var dy = (1 - a) * 10;
      text(T('qui.title'), 960, 708 + dy, M.qui.f, INK, a, 'center', -1);
      text(D.keynote.name, 960, 830 + dy, font(44, 700), NAVY, a, 'center');
      M.role.forEach(function (ln, i) { var w = ln.length ? ln[ln.length - 1].x + tw(ln[ln.length - 1].s, ln[0].f) : 0; ln.forEach(function (x) { text(x.s, 960 - w / 2 + x.x, 880 + i * 36 + dy, x.f, x.c, a); }); });
    }
    function drawCover(a) {
      if (a <= 0.003) return; var B = BOOK;
      g.save(); g.globalAlpha = a;
      g.fillStyle = PALE; g.strokeStyle = NAVY; g.lineWidth = 4; g.lineJoin = 'round'; g.beginPath(); g.rect(B.x + 8, B.y + 8, B.w, B.h); g.fill(); g.stroke();
      if (coverOk) g.drawImage(cover, B.x, B.y, B.w, B.h); else { g.fillStyle = '#2e6fb3'; g.fillRect(B.x, B.y, B.w, B.h); }
      g.restore();
    }
    function draw() {
      if (!g || !cur) return; drawn++;
      g.setTransform(pxs, 0, 0, pxs, 0, 0); g.clearRect(0, 0, W, H);
      var inner = 1 - K(ex.v, 0, 0.45), cov = K(ex.v, 0.25, 1), i;
      drawCover(cov * cur.g.qui);
      for (i = 0; i < 3; i++) { var l = cur.lines[i], n = Math.max(0, Math.round(l.draw * (N - 1)) + 1), a = l.a * (i === 1 ? inner : 1); if (l.draw > 0.004) stroke(l.p, n, l.c, l.lw, a, 11 + i * 5.3, 1.5); }
      drawConf(cur.g.conf); drawTitre(cur.g.titre);
      g.save(); g.globalAlpha = inner; drawQui(cur.g.qui); g.restore();
      for (i = 0; i < SP.length; i++) if (i !== keyIdx) face(i);
      if (inner > 0.003) { var kf = cur.faces[keyIdx], keep = kf.a; kf.a = keep * mix(1, inner, cur.g.qui); face(keyIdx); kf.a = keep; }
    }

    // ---------- header, steps, fallback ----------
    var navBtns = {}, dots = [];
    function buildNav() {
      nav.innerHTML = ''; navBtns = {};
      D.views.forEach(function (v, i) { var b = el('button', 'ss-nav__item'); b.textContent = T('view.' + v); b.title = T('view.' + v) + ' (' + (i + 1) + ')'; b.addEventListener('click', function () { go(v); }); navBtns[v] = b; nav.appendChild(b); });
      langBtn.innerHTML = '<span class="' + (S.lang === 'en' ? 'on' : '') + '">EN</span><span class="' + (S.lang === 'fr' ? 'on' : '') + '">FR</span>';
      langBtn.title = S.lang === 'fr' ? 'English (L)' : 'Français (L)'; langBtn.setAttribute('aria-label', langBtn.title);
      document.documentElement.lang = S.lang;
    }
    function mark() {
      for (var v in navBtns) { navBtns[v].classList.toggle('is-active', v === S.view); if (v === S.view) navBtns[v].setAttribute('aria-current', 'true'); else navBtns[v].removeAttribute('aria-current'); }
      steps.innerHTML = ''; dots = [];
      SEQ.forEach(function (v) { var b = el('button', 'ss-steps__dot' + (v === S.view ? ' is-on' : '')); b.title = T('view.' + v); b.setAttribute('aria-label', T('view.' + v)); b.addEventListener('click', function () { go(v); }); steps.appendChild(b); });
      var i = SEQ.indexOf(S.view), n = el('span', 'ss-steps__n'); n.textContent = (i >= 0 ? i + 1 : '–') + ' / ' + SEQ.length; steps.appendChild(n);
      stage.setAttribute('data-view', S.view); canvas.setAttribute('aria-label', T('aria.' + S.view)); sr.textContent = T('aria.' + S.view);
      if (fallback) {
        var esc = function (s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); };
        fallback.innerHTML = S.view === 'conf' ? '<h1>/dev/mtl 2026</h1><p>' + esc(T('conf.date')) + '</p><p>' + esc(T('conf.venue')) + ' · ' + esc(T('conf.address')) + '</p><p>' + D.counts.talks + ' ' + esc(T('conf.talks')) + ' · ' + D.counts.speakers + ' ' + esc(T('conf.speakers')) + ' · ' + D.counts.tracks + ' ' + esc(T('conf.tracks')) + '</p>'
          : S.view === 'titre' ? '<h1>' + esc(KN('title')) + '</h1><p>' + esc(D.keynote.name) + ' · ' + esc(D.keynote.position) + '</p><p>' + (S.lang === 'fr' ? '« ' : '“') + esc(KN('question')) + (S.lang === 'fr' ? ' »' : '”') + '</p>' + (POLL ? '<p>' + esc(T('titre.pollKicker')) + ' : ' + esc(POLL.host + POLL.path) + '</p>' : '')
            : '<h1>' + esc(T('qui.title')) + '</h1><p>' + esc(D.keynote.name) + '</p>';
        fallback.innerHTML += '<small>' + esc(T('ui.nocanvas')) + '</small>';
      }
    }

    // ---------- navigation ----------
    function go(id, instant) {
      if (!VIEWS[id]) return false;
      var changed = id !== S.view || S.leaving, inst = instant || reduced;
      if (S.leaving) { S.leaving = false; stage.classList.remove('is-leaving'); }
      setExit(0, inst ? 0 : 380);
      S.view = id; hideTip();
      if (changed || inst || !cur) setTarget(layout(id), inst ? 0 : 1500);
      mark();
      if (changed) { writeHash(); postState(); }
      return true;
    }
    function pos() { var i = SEQ.indexOf(S.view); if (i >= 0) return i; var all = DEFAULT_SEQ.indexOf(S.view), j; for (j = all - 1; j >= 0; j--) { i = SEQ.indexOf(DEFAULT_SEQ[j]); if (i >= 0) return i + 0.5; } return -0.5; }
    function next() { var n = Math.floor(pos()) + 1; if (S.leaving || n >= SEQ.length) { leave(); return; } go(SEQ[n]); }
    function prev() { if (S.leaving) { go(S.view); return; } var n = Math.ceil(pos()) - 1; if (n < 0) { edge('prev'); return; } go(SEQ[n]); }
    function edge(dir) { steps.classList.remove('is-edge'); void steps.offsetWidth; steps.classList.add('is-edge'); post({ type: 'edge', direction: dir }); }
    // Leaving: the host is told at once; in "who I am" the cover of the book then fills its outline (the bio's first image).
    function leave() {
      post({ type: 'edge', direction: 'next' });
      if (S.leaving) return;
      S.leaving = true; hideTip(); stage.classList.add('is-leaving');
      if (S.view === 'qui') { if (morph) { cur = copy(morph.to); morph = null; } setExit(1, reduced ? 0 : 1000); }
      postState();
    }
    function relayout() { measure(); var to = layout(S.view); if (morph) morph.to = to; else cur = copy(to); need(); }
    function setLang(l) { if (l !== 'en' && l !== 'fr') return; S.lang = l; buildNav(); relayout(); mark(); writeHash(); postState(); }
    function enter(fromEnd) {
      if (S.leaving) { S.leaving = false; stage.classList.remove('is-leaving'); }
      setExit(0, 0); hideTip();
      if (fromEnd) { go(SEQ[SEQ.length - 1], true); postState(); return; }
      var first = SEQ[0];
      if (first === 'conf' && !reduced) { S.view = first; cur = copy(layout('pre')); setTarget(layout('conf'), 2100, true); mark(); writeHash(); }
      else go(first, true);
      postState();
    }

    // ---------- input ----------
    function onKey(ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return; var k = ev.key, ae = document.activeElement;
      if ((k === ' ' || k === 'Enter') && ae && (ae.tagName === 'BUTTON' || ae.tagName === 'A')) return;
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'ArrowDown' || k === 'Enter') { next(); ev.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace' || k === 'ArrowUp') { prev(); ev.preventDefault(); }
      else if (k === 'Home') { go(SEQ[0]); ev.preventDefault(); }
      else if (k === 'End') { go(SEQ[SEQ.length - 1]); ev.preventDefault(); }
      else if (k >= '1' && k <= String(D.views.length)) go(D.views[+k - 1]);
      else if (k === 'l' || k === 'L') setLang(S.lang === 'en' ? 'fr' : 'en');
    }
    window.addEventListener('keydown', onKey);
    langBtn.addEventListener('click', function () { setLang(S.lang === 'en' ? 'fr' : 'en'); });
    logo.addEventListener('click', function () { go(SEQ[0]); });
    function stagePt(ev) { var r = stage.getBoundingClientRect(); return [(ev.clientX - r.left) / r.width * W, (ev.clientY - r.top) / r.height * H]; }
    function hit(p) { if (!cur || morph || S.leaving) return -1; for (var i = SP.length - 1; i >= 0; i--) { var f = cur.faces[i]; if (f.a > 0.5 && Math.hypot(p[0] - f.x, p[1] - f.y) <= Math.max(f.d / 2, 26)) return i; } return -1; }
    function hideTip() { tip.classList.remove('is-on'); surface.style.cursor = ''; }
    function showTip(i) {
      var s = SP[i], f = cur.faces[i]; tip.innerHTML = ''; var b = el('b'); b.textContent = s.name; var t = el('span'); t.textContent = s.talk.replace(/^Keynote\s*-\s*/, ''); var m = el('i'); m.textContent = timeLabel(s.t) + (s.keynote ? ' · ' + T('titre.kicker') : ' · ' + T('conf.track') + ' ' + s.track);
      tip.appendChild(b); tip.appendChild(t); tip.appendChild(m); tip.classList.add('is-on');
      var w = tip.offsetWidth, h = tip.offsetHeight, x = clamp(f.x - w / 2, 16, W - w - 16), y = f.y - f.d / 2 - h - 12; if (y < 110) y = f.y + f.d / 2 + 12;
      tip.style.left = x + 'px'; tip.style.top = y + 'px'; surface.style.cursor = 'pointer';
    }
    var down = null;
    surface.addEventListener('pointermove', function (ev) { if (ev.pointerType === 'touch') return; var i = hit(stagePt(ev)); if (i >= 0) showTip(i); else hideTip(); });
    surface.addEventListener('pointerleave', hideTip);
    surface.addEventListener('pointerdown', function (ev) { if (ev.button) return; down = { x: ev.clientX, y: ev.clientY, t: now() }; });
    surface.addEventListener('pointerup', function (ev) {
      if (!down) return; var dx = ev.clientX - down.x, dy = ev.clientY - down.y, d = down; down = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) next(); else prev(); return; } // swipe
      if (Math.hypot(dx, dy) > 12 || now() - d.t > 700) return;
      if (ev.pointerType === 'touch') { var i = hit(stagePt(ev)); if (i >= 0 && !tip.classList.contains('is-on')) { showTip(i); return; } }
      next();
    });
    surface.addEventListener('pointercancel', function () { down = null; });

    // ---------- stage scaling ----------
    function fit() {
      var k = Math.min(root.clientWidth / W, root.clientHeight / H) || 1;
      stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')'; S.k = k;
      pxs = clamp(k * (window.devicePixelRatio || 1), 0.5, 2.5); canvas.width = Math.round(W * pxs); canvas.height = Math.round(H * pxs);
      if (cur) draw(); need();
    }
    window.addEventListener('resize', fit);

    // ---------- host API ----------
    function stateMsg(type) { var i = SEQ.indexOf(S.view); return { type: type, view: S.view, leaving: !!S.leaving, step: i, steps: SEQ.length, sequence: SEQ.slice(), lang: S.lang }; }
    var booted = false;
    function post(m) { if (!booted) return; m.source = NS; m.slide = ID; try { if (window.parent && window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } if (window.__ouvertureLog) window.__ouvertureLog.push(m); }
    function postState() { post(stateMsg('state')); }
    function pause() { S.paused = true; if (raf) { cancelAnimationFrame(raf); raf = 0; } }
    function resume() { if (!S.paused) return; S.paused = false; need(); }
    function setSequence(list) {
      var ok = (Array.isArray(list) ? list : []).filter(function (id, i, a) { return a.indexOf(id) === i && VIEWS[id]; });
      SEQ = ok.length ? ok : DEFAULT_SEQ.slice(); mark(); postState();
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
    var hashLock = false;
    function writeHash() { var h = '#view=' + S.view + (S.lang !== 'fr' ? '&lang=' + S.lang : ''); if (location.hash !== h) { hashLock = true; try { history.replaceState(null, '', h); } catch (e) { /* file:// in some hosts */ } hashLock = false; } }
    function readHash() { var h = new URLSearchParams(location.hash.replace(/^#/, '')), o = {}; if (h.get('lang')) o.lang = h.get('lang'); if (h.get('view') && VIEWS[h.get('view')]) o.view = h.get('view'); else if (h.get('step') && SEQ[+h.get('step') - 1]) o.view = SEQ[+h.get('step') - 1]; return o; }
    window.addEventListener('hashchange', function () { if (hashLock) return; var o = readHash(); if (o.lang && o.lang !== S.lang) setLang(o.lang); if (o.view && o.view !== S.view) go(o.view); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else resume(); });
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { if (en[0].isIntersecting) { if (!document.hidden) resume(); } else pause(); }).observe(root);

    // ---------- boot ----------
    var init = readHash(); if (init.lang === 'en' || init.lang === 'fr') S.lang = init.lang;
    measure(); fit(); buildNav();
    if (init.view) go(init.view, true); else enter(false);
    if (document.fonts && document.fonts.load) {
      Promise.all(['400', '500', '700', '800', 'italic 400'].map(function (w) { return document.fonts.load(w + ' 40px "Inter Variable"').catch(function () {}); })).then(function () { relayout(); });
    }
    function settled() { return !morph && !ex.dur && !raf; }
    var api = { go: go, next: next, prev: prev, enter: enter, setLang: setLang, setSequence: setSequence, pause: pause, resume: resume, settled: settled,
      state: function () { return stateMsg('state'); },
      stats: function () { return { renderer: g ? 'Canvas2D' : 'DOM fallback', frames: drawn, busy: !!raf, paused: S.paused, reduced: reduced, exit: ex.v }; },
      faces: function () { return cur.faces.map(function (f, i) { return { id: SP[i].id, x: f.x, y: f.y, d: f.d, a: f.a }; }); },
      book: BOOK, views: Object.keys(VIEWS), dispose: function () { pause(); window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMsg); } };
    window.OuvertureSlide = api;
    var labels = {}; Object.keys(VIEWS).forEach(function (id) { labels[id] = { en: TERMS['view.' + id].en, fr: TERMS['view.' + id].fr }; });
    booted = true;
    var r = stateMsg('ready'); r.labels = labels; r.views = Object.keys(VIEWS); post(r); postState();
    return api;
  }
  window.OuvertureMain = { start: start };
})();
