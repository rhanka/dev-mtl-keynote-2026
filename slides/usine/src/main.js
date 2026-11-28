// Slide wiring: 16:9 stage, dev/mtl header with the years, the four vision cards, labels with
// leader lines, detail panel, keyboard / clicker / touch, host API (same contract as the "journee" slide).
(function () {
  'use strict';
  var W = 1920, H = 1080, ID = 'usine', NS = 'slide';
  var TERMS = window.USINE_TERMS, VIEWS = window.USINE_VIEWS, SEQ = window.USINE_SEQUENCE, C = window.USINE_CONTENT, DATA = window.USINE_DATA;
  var YEARS = [22, 25, 26, 27], VISIONS = ['small', 'startup', 'svc', 'mfg'];
  var el = function (tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function start(root) {
    var params = new URLSearchParams(location.search);
    var reduced = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || params.get('motion') === 'reduce';
    var S = { lang: 'en', view: null, panel: null, k: 1 };
    function T(key) { // resolve a display term in the current language
      var t = TERMS[key]; if (!t) return key;
      if (t.use) t = t[t.use];
      return t[S.lang] != null ? t[S.lang] : t.en;
    }
    var tr = function (o) { return o == null ? '' : typeof o === 'string' ? o : (o[S.lang] != null ? o[S.lang] : o.en); };

    // ---------- DOM (same skeleton and class names as the journee shell) ----------
    root.classList.add('ss-viewport');
    var stage = el('div', 'ss-stage');
    var surface = el('div', 'ss-surface'); surface.setAttribute('tabindex', '0'); surface.setAttribute('aria-label', 'Interactive scene');
    var canvas = el('canvas', 'ss-canvas'); surface.appendChild(canvas);
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'us-leaders'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var labels = el('div', 'us-labels');
    var title = el('button', 'us-title');
    var cards = el('div', 'us-cards');
    var modes = el('div', 'us-modes');
    var header = el('header', 'ss-header');
    var logo = el('button', 'ss-logo', DATA.logo); logo.setAttribute('aria-label', 'First step');
    var nav = el('nav', 'ss-nav'); var langBtn = el('button', 'ss-lang');
    header.appendChild(logo); header.appendChild(nav); header.appendChild(langBtn);
    var panel = el('aside', 'ss-panel'); var panelBody = el('div', 'ss-panel__body'); var panelClose = el('button', 'ss-panel__close', '&times;'); panelClose.setAttribute('aria-label', 'Close');
    panel.appendChild(panelClose); panel.appendChild(panelBody);
    var axis = el('div', 'us-axis'); stage.appendChild(axis); // residue of the exit: the timeline axis of the next slide
    var steps = el('div', 'ss-steps'); var hint = el('div', 'ss-hint'); var fpsBox = el('div', 'ss-fps');
    [surface, svg, labels, title, cards, modes, header, panel, steps, hint, fpsBox].forEach(function (n) { stage.appendChild(n); });
    root.appendChild(stage);

    // ---------- engine ----------
    var E = window.UsineEngine.create({ canvas: canvas, reduced: reduced, force2d: params.get('renderer') === '2d', onFrame: updateLeaders, lineWidth: 3.4 });
    window.UsineScene.build(E);
    if (!E.webgl) hint.classList.add('is-fallback');

    function meta(id) { var v = VIEWS[id]; return { year: v.year, vision: v.vision || null, seg: id === 'seg' || id === 'brk' }; }
    function viewOf(year, vision) { if (year === 22 || !vision) return 'y' + year; return vision + year; }

    // ---------- header ----------
    var navBtns = {};
    function buildNav() {
      nav.innerHTML = '';
      YEARS.forEach(function (y, i) {
        var b = el('button', 'ss-nav__item'); b.textContent = T('nav.' + y); b.title = T('nav.' + y) + ' (' + (i + 1) + ')';
        b.addEventListener('click', function () { goYear(y); });
        navBtns[y] = b; nav.appendChild(b);
      });
      langBtn.innerHTML = '<span class="' + (S.lang === 'en' ? 'on' : '') + '">EN</span><span class="' + (S.lang === 'fr' ? 'on' : '') + '">FR</span>';
      langBtn.title = S.lang === 'en' ? 'Passer en français (L)' : 'Switch to English (L)';
    }
    function buildCards() {
      cards.innerHTML = '';
      VISIONS.forEach(function (v, i) {
        var b = el('button', 'us-card us-card--' + i, '<span class="us-card__n">' + esc(T('v.' + v)) + '</span><span class="us-card__d">' + esc(T('vd.' + v)) + '</span>');
        b.dataset.v = v; b.title = T('v.' + v) + ' (' + (i + 5) + ')';
        b.addEventListener('click', function () { goVision(v); });
        cards.appendChild(b);
      });
    }
    function mark() {
      var m = meta(S.view), v = VIEWS[S.view];
      YEARS.forEach(function (y) { navBtns[y].classList.toggle('is-active', y === m.year); navBtns[y].setAttribute('aria-current', y === m.year ? 'true' : 'false'); });
      cards.classList.toggle('is-on', m.year !== 22 && !m.seg);
      cards.classList.toggle('is-compact', !!m.vision);
      Array.prototype.forEach.call(cards.children, function (b) { b.classList.toggle('is-active', b.dataset.v === m.vision); });
      // headline
      var kind = (C.views[S.view] || {}).kind || 'view';
      title.innerHTML = '<span class="us-title__t">' + esc(T(v.title)) + '</span><span class="us-title__s">' + esc(T(v.sub)) + '</span>' + (kind !== 'view' ? '<span class="us-chip us-chip--' + kind + '">' + esc(T('st.' + kind)) + '</span>' : '');
      title.title = T('ui.about') + ' (I)';
      // sub-steps of a group (3D / 2D / assisted, convergence / two segments)
      modes.innerHTML = '';
      if (v.group) v.group.forEach(function (id) { var b = el('button', 'us-mode' + (id === S.view ? ' is-on' : '')); b.textContent = T(window.USINE_GROUP_LABELS[id]); b.addEventListener('click', function () { go(id); }); modes.appendChild(b); });
      modes.classList.toggle('is-on', !!v.group);
      // step dots
      steps.innerHTML = '';
      SEQ.forEach(function (id, i) { var d = el('button', 'ss-steps__dot' + (id === S.view ? ' is-on' : '')); d.title = (i + 1) + ' / ' + SEQ.length; d.addEventListener('click', function () { go(id); }); steps.appendChild(d); });
      var si = SEQ.indexOf(S.view);
      steps.appendChild(el('span', 'ss-steps__n', si >= 0 ? (si + 1) + ' / ' + SEQ.length : '· / ' + SEQ.length));
      hint.textContent = (E.webgl ? '' : T('ui.nowebgl') + ' · ') + T('ui.hint');
    }

    // ---------- labels and leader lines ----------
    // Each label follows a point of the drawing at a fixed gap (see views.js), clamped to the stage.
    var live = [];
    function buildLabels() {
      Array.prototype.forEach.call(labels.querySelectorAll('.us-layer'), function (n) { n.classList.add('is-out'); setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 260); });
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var layer = el('div', 'us-layer'); live = [];
      VIEWS[S.view].labels.forEach(function (l) {
        var st = stOf(l), n = el(l.kw || st ? 'button' : 'div', 'us-label us-label--' + (l.cls || 'plain').split(' ').join(' us-label--') + (st ? ' us-label--st' : ''));
        n.innerHTML = '<span>' + esc(l.raw ? l.k : T(l.k)) + '</span>' + (l.sub ? '<small>' + esc(T(l.sub)) + '</small>' : '');
        if (l.kw) n.title = T(C.keywords[l.kw].term);
        // a station with talks: the first click shows its window, a second one goes on to the detail panel (or closes it)
        if (st) n.addEventListener('click', function (ev) { ev.stopPropagation(); if (Q.mode === 'pin' && Q.cur === st) { stStop(); if (l.kw) openPanel({ type: 'kw', id: l.kw }); } else stPin(st); });
        else if (l.kw) n.addEventListener('click', function (ev) { ev.stopPropagation(); openPanel({ type: 'kw', id: l.kw }); });
        layer.appendChild(n);
        var line = document.createElementNS('http://www.w3.org/2000/svg', 'line'), dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('r', '5'); var acc = /accent/.test(l.cls || '');
        line.setAttribute('class', 'us-lead' + (acc ? ' is-accent' : '')); dot.setAttribute('class', 'us-dot' + (acc ? ' is-accent' : ''));
        svg.appendChild(line); svg.appendChild(dot);
        live.push({ l: l, n: n, line: line, dot: dot, w: 0, h: 0 });
      });
      labels.appendChild(layer);
      svg.classList.remove('is-on'); void svg.getBoundingClientRect(); svg.classList.add('is-on');
      live.forEach(function (q) { q.w = q.n.offsetWidth; q.h = q.n.offsetHeight; });
      if (Q.cur) { if (stList().indexOf(Q.cur) < 0) stHide(); else stShow(Q.cur, true); } // language change: same station, new nodes
    }
    function hide(q) { q.line.style.display = 'none'; q.dot.style.display = 'none'; }
    function updateLeaders() {
      for (var i = 0; i < live.length; i++) {
        var q = live[i], l = q.l, p = E.projectLocal(l.part, l.at);
        if (!p) { q.n.style.visibility = 'hidden'; hide(q); continue; }
        q.n.style.visibility = '';
        var d = l.d || [0, 0], cx = p[0] + d[0] + (d[0] > 24 ? q.w / 2 : d[0] < -24 ? -q.w / 2 : 0), cy = p[1] + d[1] + (d[1] > 24 ? q.h / 2 : d[1] < -24 ? -q.h / 2 : 0);
        if (!/sign|tag|num/.test(l.cls || '')) { cx = Math.min(W - 24 - q.w / 2, Math.max(24 + q.w / 2, cx)); cy = Math.min(H - 62 - q.h / 2, Math.max(252 + q.h / 2, cy)); }
        q.n.style.transform = 'translate(' + (cx - q.w / 2).toFixed(1) + 'px,' + (cy - q.h / 2).toFixed(1) + 'px)';
        var r0 = cx - q.w / 2, r1 = cy - q.h / 2, r2 = cx + q.w / 2, r3 = cy + q.h / 2;
        var ex = Math.min(r2, Math.max(r0, p[0])), ey = Math.min(r3, Math.max(r1, p[1])), dx = p[0] - ex, dy = p[1] - ey, dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < 12) { hide(q); continue; }
        q.line.style.display = ''; q.dot.style.display = '';
        q.line.setAttribute('x1', ex.toFixed(1)); q.line.setAttribute('y1', ey.toFixed(1)); q.line.setAttribute('x2', (p[0] - dx / dd * 5).toFixed(1)); q.line.setAttribute('y2', (p[1] - dy / dd * 5).toFixed(1));
        q.dot.setAttribute('cx', p[0].toFixed(1)); q.dot.setAttribute('cy', p[1].toFixed(1));
      }
      if (fpsBox.classList.contains('is-on')) fpsBox.textContent = E.fps + ' fps · ' + E.rendererName;
    }

    // ---------- stations and the talks of the day ----------
    // Data: window.USINE_STATIONS (a variant: which labels are stations, which parts are drawn for them) and
    // USINE_DATA.stations (the build: talks per station, from data/talks-y26.json). Without them nothing here runs.
    // A station lights up (its strokes and its label in the accent ink) and a small window lists its talks, placed
    // beside it and never over it. Driven only by the narration sentences / cues (never on an automatic timer) or a click.
    var STN = window.USINE_STATIONS || null, SD = DATA.stations || {}, FACES = DATA.faces || {};
    var tw = el('div', 'us-talks'); stage.appendChild(tw);
    var tsvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), tlink = document.createElementNS('http://www.w3.org/2000/svg', 'line'); // the tie between the window and its label
    tsvg.setAttribute('class', 'us-tlink'); tsvg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); tsvg.appendChild(tlink); stage.insertBefore(tsvg, tw);
    var Q = { cur: null, mode: 'idle', fix: [], pend: null };
    function stOf(l) { return STN && l.st && SD[l.st] && (!STN.lit || STN.lit[S.view]) ? l.st : null; } // a station of the data, with or without talks (none: it only lights up)
    function stList() { var have = {}; live.forEach(function (q) { var id = stOf(q.l); if (id) have[id] = 1; }); return STN ? STN.order.filter(function (id) { return have[id]; }) : []; }
    function stParts(id) { var o = STN.partsIn && STN.partsIn[S.view] && STN.partsIn[S.view][id]; return o || STN.parts[id] || []; }
    function rectOf(n) { var a = n.getBoundingClientRect(), b = stage.getBoundingClientRect(), k = S.k || 1; return [(a.left - b.left) / k, (a.top - b.top) / k, (a.right - b.left) / k, (a.bottom - b.top) / k]; }
    function ov(a, b) { var w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]); return w > 0 && h > 0 ? w * h : 0; }
    // Where the window goes: around the label or around the whole station, the spot that covers nothing of the station
    // (weight 1000 per px²), then as little as possible of the cards, the headline, the other labels and the other
    // drawings, and stays close to the label.
    function stPlace() {
      var id = Q.cur, lab = null, hard = [], soft = [];
      if (!id) return;
      live.forEach(function (q) { if (q.n.style.visibility === 'hidden') return; var r = rectOf(q.n); if (q.l.st === id) { lab = lab || r; hard.push(r); } else if (!/tag|num/.test(q.l.cls || '')) soft.push([r, /sign/.test(q.l.cls || '') ? 10 : 45]); });
      if (!lab) return;
      var mine = stParts(id);
      E.parts.forEach(function (p) { if (p.bg && mine.indexOf(p.id) < 0) return; var b = E.bounds(p.id); if (!b) return; if (mine.indexOf(p.id) >= 0) hard.push(b); else soft.push([b, 0.25]); });
      if (cards.classList.contains('is-on')) Array.prototype.forEach.call(cards.children, function (c) { soft.push([rectOf(c), 60]); });
      Array.prototype.forEach.call(title.querySelectorAll('.us-title__t, .us-title__s'), function (s) { soft.push([rectOf(s), 40]); });
      var w = tw.offsetWidth, h = tw.offsetHeight, g = 18, best = null, bs = Infinity;
      var U = hard.reduce(function (a, b) { return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; });
      var cl = function (v, a, b) { return Math.min(b, Math.max(a, v)); }, lcx = (lab[0] + lab[2]) / 2, lcy = (lab[1] + lab[3]) / 2;
      function tie(x, y) { var ax = cl(lcx, x, x + w), ay = cl(lcy, y, y + h), bx = cl(ax, lab[0], lab[2]), by = cl(ay, lab[1], lab[3]); return [cl(bx, x, x + w), cl(by, y, y + h), bx, by]; }
      var cand = [], gx, gy;
      [lab, U].forEach(function (R) { // beside the label, beside the whole station
        var cx = (R[0] + R[2]) / 2 - w / 2, cy = (R[1] + R[3]) / 2 - h / 2;
        cand.push([R[2] + g, cy], [R[2] + g, R[1]], [R[2] + g, R[3] - h], [R[0] - g - w, cy], [R[0] - g - w, R[1]], [R[0] - g - w, R[3] - h],
          [cx, R[1] - g - h], [R[0], R[1] - g - h], [R[2] - w, R[1] - g - h], [cx, R[3] + g], [R[0], R[3] + g], [R[2] - w, R[3] + g]);
      });
      for (gy = 112; gy <= H - 58 - h; gy += 36) for (gx = 20; gx <= W - 20 - w; gx += 36) cand.push([gx, gy]); // and anywhere else on the stage
      cand.forEach(function (c) {
        var x = Math.min(W - 20 - w, Math.max(20, c[0])), y = Math.min(H - 58 - h, Math.max(112, c[1])), r = [x, y, x + w, y + h], s = 0;
        hard.forEach(function (q) { s += ov(r, [q[0] - 8, q[1] - 8, q[2] + 8, q[3] + 8]) * 1000; });
        soft.forEach(function (q) { s += ov(r, q[0]) * q[1]; });
        // distance from the window's edge to the label, so that the two read as one
        var dx = Math.max(x - lab[2], lab[0] - (x + w), 0), dy = Math.max(y - lab[3], lab[1] - (y + h), 0);
        s += Math.sqrt(dx * dx + dy * dy) * 420;
        if (s < bs) { var L = tie(x, y), i, px, py; // the tie must not run through another label, a card or the headline
          for (i = 1; i < 12 && s < bs; i++) { px = L[0] + (L[2] - L[0]) * i / 12; py = L[1] + (L[3] - L[1]) * i / 12; soft.forEach(function (q) { if (q[1] >= 40 && px > q[0][0] - 6 && px < q[0][2] + 6 && py > q[0][1] - 6 && py < q[0][3] + 6) s += 60000; }); } }
        if (s < bs) { bs = s; best = [x, y]; }
      });
      tw.style.transform = 'translate(' + best[0].toFixed(1) + 'px,' + best[1].toFixed(1) + 'px)';
      var L = tie(best[0], best[1]); ['x1', 'y1', 'x2', 'y2'].forEach(function (a, i) { tlink.setAttribute(a, L[i].toFixed(1)); });
    }
    function stMark() { live.forEach(function (q) { var on = !!Q.cur && q.l.st === Q.cur; q.n.classList.toggle('is-hl', on); q.line.classList.toggle('is-hl', on); q.dot.classList.toggle('is-hl', on); }); }
    function videoLinkHtml(v, cls) {
      if (!v) return '';
      var href = v.provisional ? (DATA.videoChannel || v.url) : (v.url || DATA.videoChannel);
      return '<a class="' + (cls || 'us-vlink') + '" href="' + esc(href) + '" target="_blank" rel="noopener">' + esc(T('ui.video')) + (v.provisional ? ' <small class="us-vsoon">' + esc(T('ui.videoSoon')) + '</small>' : '') + '</a>';
    }
    function stShow(id, force) {
      var rows = (SD[id] || []).slice(0, 3);
      if (!force && Q.cur === id && (!rows.length || tw.classList.contains('is-on'))) return;
      Q.cur = id; E.tint(stParts(id)); stMark();
      Q.fix.forEach(clearTimeout); Q.fix = [];
      if (!rows.length) { tw.classList.remove('is-on'); tsvg.classList.remove('is-on'); return; }
      tw.className = 'us-talks us-talks--n' + rows.length; tw.dataset.st = id;
      tw.innerHTML = '<p class="us-talks__h">' + esc(T('ui.today')) + '</p>' + rows.map(function (t) {
        return '<div class="us-talk"><span class="us-talk__f">' + t.faces.map(function (f) { return '<img alt="" width="60" height="60" src="' + FACES[f] + '">'; }).join('') + '</span><span class="us-talk__b"><b>' + esc(t.names) + '</b><span class="us-talk__t"><i>' + esc(t.time) + '</i> ' + esc(t.title) + '</span>' + videoLinkHtml(t.video, 'us-talk__v') + '</span></div>';
      }).join('');
      stPlace(); void tw.offsetWidth; tw.classList.add('is-on'); tsvg.classList.add('is-on');
      Q.fix = [350, 1700].map(function (ms) { return setTimeout(function () { if (Q.cur === id) stPlace(); }, ms); }); // again once the drawing has settled
    }
    function stHide() { if (!Q.cur) return; Q.cur = null; Q.fix.forEach(clearTimeout); Q.fix = []; E.tint(null); stMark(); tw.classList.remove('is-on'); tsvg.classList.remove('is-on'); }
    function stStop() { Q.mode = 'idle'; stHide(); }
    function stPin(id) { if (stList().indexOf(id) < 0) return false; Q.mode = 'pin'; stShow(id); return true; }
    function stApply(id) {
      Q.mode = 'driven';
      if (id && stList().indexOf(id) >= 0) stShow(id); else stHide();
    }
    // The narration drives stations via { type: 'station', id, view } in autoplay, and via the presenter's
    // current sentence (`speak` event + chapter cues) in manual / remote sentence navigation. No auto-timer ever runs.
    var pzBound = false;
    function hostWin() { try { var w = window.parent; if (w && w !== window && w.document) return w; } catch (e) { /* cross-origin / file:// */ } return null; }
    function chapterOf(view) {
      var hw = hostWin(), sc = hw && hw.PRESENTER_SCRIPT;
      if (!sc || !Array.isArray(sc.chapters)) return null;
      var key = ID + '/' + view;
      for (var i = 0; i < sc.chapters.length; i++) if (sc.chapters[i].id === key) return sc.chapters[i];
      return null;
    }
    function cueSent(c) {
      if (typeof c.at === 'number') return c.at <= 0 ? 0 : -1;
      var m = /^s(\d+)/.exec(String(c.at));
      return m ? +m[1] : -1;
    }
    function stSyncFromState(track, t, playing) {
      if (!STN) return;
      var hw = hostWin(), P = hw && hw.Presenter, PT = hw && hw.PZTiming;
      if (!P || !P.state) return;
      var ps = P.state(), key = ID + '/' + S.view;
      if (ps.id !== key && (!track || track.id !== ID + '.' + S.view)) return;
      var ch = chapterOf(S.view);
      if (!ch || !ch.cues || !ch.cues.length) return;
      var isPlaying = playing != null ? !!playing : !!ps.playing;
      var curT = t != null ? +t : (+ps.t || 0);
      var sents = (track && track.sentences) || (ps.track && ps.track.sentences) || [];
      if (!sents.length && PT) {
        var tl0 = PT.chapter(ch, ps.voice || S.lang);
        sents = tl0.segs.map(function (g, i) { return { t: g.s, d: g.e - g.s, i: i }; });
      }
      var want = null;
      if (isPlaying && PT) {
        var tl = PT.chapter(ch, ps.voice || S.lang);
        ch.cues.forEach(function (c) {
          if (!c.send || c.send.type !== 'station') return;
          if (c.send.view && c.send.view !== S.view) return;
          if (PT.cueTime(c, tl) <= curT + 0.05) want = c.send.id ? String(c.send.id) : '';
        });
      } else {
        var si = -1;
        for (var i = 0; i < sents.length; i++) if (curT >= sents[i].t - 0.05) si = i;
        if (si < 0) si = 0;
        ch.cues.forEach(function (c) {
          if (!c.send || c.send.type !== 'station') return;
          if (c.send.view && c.send.view !== S.view) return;
          var cs = cueSent(c);
          if (cs >= 0 && cs <= si) want = c.send.id ? String(c.send.id) : '';
        });
      }
      if (want != null) stApply(want);
    }
    function bindPresenter() {
      if (pzBound) return;
      var hw = hostWin(), P = hw && hw.Presenter;
      if (!P || !P.on) return;
      pzBound = true;
      P.on(function (ev) {
        if (!ev || ev.type !== 'speak') return;
        if (!ev.track || ev.track.id !== ID + '.' + S.view) return;
        stSyncFromState(ev.track, ev.t);
      });
    }
    function stMsg(m) {
      if (!STN) return;
      if (m.view && m.view !== S.view) { Q.pend = { view: String(m.view), id: m.id ? String(m.id) : '' }; return; }
      stApply(m.id ? String(m.id) : '');
    }
    function stEnter(id) {
      stStop();
      bindPresenter();
      if (Q.pend && Q.pend.view === id) { var pid = Q.pend.id; Q.pend = null; stApply(pid); return; }
      Q.pend = null;
      stSyncFromState();
    }
    tw.addEventListener('click', function (ev) { ev.stopPropagation(); if (ev.target && ev.target.closest && ev.target.closest('a')) return; stStop(); });

    // ---------- navigation ----------
    // Leaving the slide: the camera pulls back, the drawing shrinks to a few lines and fades to white.
    // Only the header stays, so that the cut to the next file is white-on-white.
    function leave() {
      stStop();
      if (!S.leaving) { S.leaving = true; stage.classList.add('is-leaving'); var st = window.UsineScene.states(S.view), c = st.cam; E.setTargets(st.parts, { t: [c.t[0], c.t[1] - c.span * 0.2, c.t[2]], az: c.az, el: c.el, span: c.span * 7, fov: c.fov }, 1300); }
      edge('next');
    }
    function go(id, instant) {
      if (!VIEWS[id]) return false;
      var changed = id !== S.view || S.leaving; S.view = id;
      if (S.leaving) { S.leaving = false; stage.classList.remove('is-leaving'); }
      var st = window.UsineScene.states(id);
      E.setTargets(st.parts, st.cam, instant ? 0 : 1500);
      stStop(); mark(); buildLabels(); stEnter(id, instant);
      if (S.panel && S.panel.type === 'view') openPanel({ type: 'view' });
      if (changed) { writeHash(); postState(); }
      return true;
    }
    function goYear(y) { var m = meta(S.view); go(VIEWS[viewOf(y, m.vision)] ? viewOf(y, m.vision) : 'y' + y); }
    function goVision(v) { var m = meta(S.view), y = m.year === 22 ? 26 : m.year; go(m.vision === v ? 'y' + y : viewOf(y, v)); }
    function pos() { // position in the walk; off-sequence views sit between two steps
      var i = SEQ.indexOf(S.view); if (i >= 0) return i;
      var m = meta(S.view), a = SEQ.indexOf((m.vision || 'y') + '26'); if (a < 0) a = 0;
      return m.year < 26 ? a - 0.5 : a + 0.5;
    }
    function next() { var p = pos(), n = Math.floor(p) + 1; if (S.leaving || n >= SEQ.length) { leave(); return; } go(SEQ[n]); }
    function prev() { if (S.leaving) { go(S.view); return; } var p = pos(), n = Math.ceil(p) - 1; if (n < 0) { edge('prev'); return; } go(SEQ[n]); }
    function edge(dir) { steps.classList.remove('is-edge'); void steps.offsetWidth; steps.classList.add('is-edge'); post({ type: 'edge', direction: dir }); }
    function setLang(l) { if (l !== 'en' && l !== 'fr') return; S.lang = l; buildNav(); buildCards(); mark(); buildLabels(); if (S.panel) openPanel(S.panel); writeHash(); E.kick(); }

    // ---------- panel ----------
    var STATUS = { verified: 'verified', research: 'verified · research files', secondary: 'secondary', 'not found': 'not found' };
    function srcList(ids) {
      if (!ids || !ids.length) return '';
      return '<h4>' + esc(T('ui.sources')) + '</h4><ul class="us-src">' + ids.map(function (id) { var s = C.sources[id]; return '<li><span class="us-st us-st--' + s.status.replace(' ', '-') + '">' + STATUS[s.status] + '</span> ' + esc(s.label) + (s.quote ? ' <q>' + esc(s.quote) + '</q>' : '') + [s.url].concat(s.more || []).filter(Boolean).map(function (u) { return ' <a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) + '</a>'; }).join('') + '</li>'; }).join('') + '</ul>';
    }
    function abstractHtml() {
      var p = esc(DATA.abstract.echo);
      Object.keys(C.keywords).forEach(function (id) { var k = C.keywords[id]; if (k.origin !== 'abstract' || !k.quote) return; var q = esc(k.quote); if (p.indexOf(q) >= 0) p = p.replace(q, '<mark data-kw="' + id + '">' + q + '</mark>'); });
      return '<blockquote lang="fr">' + p + '</blockquote>';
    }
    function openPanel(what) {
      stStop(); S.panel = what; var h = '';
      if (what.type === 'kw') {
        var k = C.keywords[what.id];
        h += '<p class="us-eyebrow">' + esc(T(k.origin === 'abstract' ? 'ui.fromAbstract' : k.origin === 'request' ? 'ui.fromRequest' : 'ui.fromDay')) + (k.status !== 'view' ? ' · ' + esc(T('st.' + k.status)) : '') + '</p>';
        h += '<h2>' + esc(T(k.term)) + '</h2><p class="us-def">' + esc(tr(k.def)) + '</p>';
        if (k.quote) h += '<blockquote lang="fr">« ' + esc(k.quote) + ' »<cite>F. Antoine, dev-mtl.ca</cite></blockquote>';
        h += '<h4>' + esc(T('ui.talks')) + '</h4>';
        k.concepts.forEach(function (c) {
          var con = DATA.concepts[c[0]];
          h += '<div class="us-concept"><p class="us-concept__h"><span class="us-tag us-tag--' + c[1] + '">' + esc(T(c[1] === 'EXTRACTED' ? 'ui.extracted' : 'ui.inferred')) + '</span> <b>' + esc(tr(con)) + '</b> <i>' + esc(c[2]) + '</i></p><ul>';
          DATA.talks.filter(function (t) { return t.links.some(function (l) { return l.c === c[0]; }); }).forEach(function (t) {
            var l = t.links.filter(function (x) { return x.c === c[0]; })[0];
            h += '<li><span class="us-time">' + esc(t.time) + '</span> <b>' + esc(t.names) + '</b> — ' + esc(t.title) + ' <span class="us-tag us-tag--' + l.conf + '">' + esc(T(l.conf === 'EXTRACTED' ? 'ui.extracted' : 'ui.inferred')) + '</span> <i lang="fr">' + esc(l.why) + '</i>' + (t.video ? '<div class="us-concept__v">' + videoLinkHtml(t.video, 'us-vlink') + '</div>' : '') + '</li>';
          });
          h += '</ul></div>';
        });
        h += srcList(k.sources);
      } else if (what.type === 'abstract') {
        h += '<p class="us-eyebrow">dev-mtl.ca · Keynote · 8:30</p><h2>' + esc(T('ui.abstract')) + '</h2>' + abstractHtml() + '<p class="us-note">' + esc(DATA.abstract.title) + '</p>';
      } else {
        var cv = C.views[S.view], v = VIEWS[S.view];
        h += '<p class="us-eyebrow">' + esc(T('ui.about')) + (cv.kind !== 'view' ? ' · ' + esc(T('st.' + cv.kind)) : '') + '</p><h2>' + esc(T(v.title)) + '</h2><p class="us-def">' + esc(tr(cv)) + '</p>';
        var kws = []; v.labels.forEach(function (l) { if (l.kw && kws.indexOf(l.kw) < 0) kws.push(l.kw); });
        if (kws.length) h += '<p class="us-kwrow">' + kws.map(function (id) { return '<button class="us-kwbtn" data-kw="' + id + '">' + esc(T(C.keywords[id].term)) + '</button>'; }).join('') + '</p>';
        h += srcList(cv.sources);
      }
      panelBody.innerHTML = h; panelBody.scrollTop = 0;
      Array.prototype.forEach.call(panelBody.querySelectorAll('[data-kw]'), function (b) { b.addEventListener('click', function () { openPanel({ type: 'kw', id: b.dataset.kw }); }); });
      panel.classList.add('is-open'); stage.classList.add('has-panel');
    }
    function closePanel() { S.panel = null; panel.classList.remove('is-open'); stage.classList.remove('has-panel'); }
    panelClose.addEventListener('click', closePanel);
    title.addEventListener('click', function () { if (S.panel && S.panel.type === 'view') closePanel(); else openPanel({ type: 'view' }); });

    // ---------- input ----------
    function onKey(ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var k = ev.key, inPanel = panel.contains(document.activeElement);
      if (inPanel && (k === ' ' || k === 'Enter' || k === 'ArrowDown' || k === 'ArrowUp' || k === 'PageDown' || k === 'PageUp')) return;
      if ((k === ' ' || k === 'Enter') && document.activeElement && document.activeElement.tagName === 'BUTTON') return;
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'ArrowDown') { next(); ev.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace' || k === 'ArrowUp') { prev(); ev.preventDefault(); }
      else if (k === 'Home') { go(SEQ[0]); ev.preventDefault(); }
      else if (k === 'End') { go(SEQ[SEQ.length - 1]); ev.preventDefault(); }
      else if (k >= '1' && k <= '4') goYear(YEARS[+k - 1]);
      else if (k >= '5' && k <= '8') goVision(VISIONS[+k - 5]);
      else if (k === '9') go('seg');
      else if (k === 'l' || k === 'L') setLang(S.lang === 'en' ? 'fr' : 'en');
      else if (k === 'i' || k === 'I') { if (S.panel && S.panel.type === 'view') closePanel(); else openPanel({ type: 'view' }); }
      else if (k === 'a' || k === 'A') { if (S.panel && S.panel.type === 'abstract') closePanel(); else openPanel({ type: 'abstract' }); }
      else if (k === 'm' || k === 'M') { var g = VIEWS[S.view].group; if (g) go(g[(g.indexOf(S.view) + 1) % g.length]); }
      else if (k === 'p' || k === 'P') { fpsBox.classList.toggle('is-on'); E.kick(); }
      else if (k === 'Escape') { if (Q.cur) stStop(); else closePanel(); }
    }
    window.addEventListener('keydown', onKey);
    langBtn.addEventListener('click', function () { setLang(S.lang === 'en' ? 'fr' : 'en'); });
    logo.addEventListener('click', function () { go(SEQ[0]); });
    // click / tap on the drawing = next; horizontal swipe = next / previous
    var down = null;
    surface.addEventListener('pointerdown', function (ev) { down = { x: ev.clientX, y: ev.clientY, t: performance.now() }; });
    surface.addEventListener('pointerup', function (ev) {
      if (!down) return; var dx = ev.clientX - down.x, dy = ev.clientY - down.y; down = null;
      if (S.panel) { closePanel(); return; }
      if (Q.mode === 'pin') { stStop(); return; } // a window opened by a click closes on the next click
      if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { if (dx < 0) next(); else prev(); } else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) next();
    });
    surface.addEventListener('pointercancel', function () { down = null; });

    // ---------- stage scaling ----------
    function fit() {
      var k = Math.min(root.clientWidth / W, root.clientHeight / H) || 1;
      stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')'; S.k = k; E.resize(k);
    }
    window.addEventListener('resize', fit);

    // ---------- host API ----------
    function stateMsg(type) { var m = meta(S.view), i = SEQ.indexOf(S.view); return { type: type, view: S.view, leaving: !!S.leaving, step: i, steps: SEQ.length, year: 2000 + m.year, vision: m.vision, lang: S.lang }; }
    function post(m) { m.source = NS; m.slide = ID; try { if (window.parent && window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } if (window.__usineLog) window.__usineLog.push(m); }
    function postState() { post(stateMsg('state')); }
    function onMsg(ev) {
      var m = ev.data; if (!m || typeof m !== 'object' || (m.slide && m.slide !== ID) || m.source === NS) return;
      if (m.type === 'next') next(); else if (m.type === 'prev') prev();
      else if (m.type === 'goto') { if (m.view != null) go(String(m.view)); else if (typeof m.step === 'number' && SEQ[m.step]) go(SEQ[m.step]); }
      else if (m.type === 'enter') { closePanel(); go(m.from === 'end' ? SEQ[SEQ.length - 1] : SEQ[0], true); postState(); }
      else if (m.type === 'sequence') setSequence(m.views);
      else if (m.type === 'lang') setLang(m.lang);
      else if (m.type === 'pause') E.pause(); else if (m.type === 'resume') E.resume();
      else if (m.type === 'station') stMsg(m);
      else if (m.type === 'presenter') { bindPresenter(); if (!m.playing) stSyncFromState(); }
      else if (m.type === 'state') postState();
    }
    window.addEventListener('message', onMsg);
    // The host may replace the walk: a subset of the views, in any order (empty: the default walk).
    function setSequence(list) {
      var ok = (Array.isArray(list) ? list : []).filter(function (id, i, a) { return a.indexOf(id) === i && VIEWS[id]; });
      SEQ = ok.length ? ok : window.USINE_SEQUENCE.slice();
      mark(); postState();
    }
    var hashLock = false;
    function writeHash() { var h = '#view=' + S.view + (S.lang !== 'en' ? '&lang=' + S.lang : ''); if (location.hash !== h) { hashLock = true; try { history.replaceState(null, '', h); } catch (e) { /* file:// in some hosts */ } hashLock = false; } }
    function readHash() { var h = new URLSearchParams(location.hash.replace(/^#/, '')), o = {}; if (h.get('lang')) o.lang = h.get('lang'); if (h.get('view') && VIEWS[h.get('view')]) o.view = h.get('view'); else if (h.get('step') && SEQ[+h.get('step') - 1]) o.view = SEQ[+h.get('step') - 1]; return o; }
    window.addEventListener('hashchange', function () { if (hashLock) return; var o = readHash(); if (o.lang && o.lang !== S.lang) setLang(o.lang); if (o.view && o.view !== S.view) go(o.view); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) E.pause(); else E.resume(); });
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { if (en[0].isIntersecting) { if (!document.hidden) E.resume(); } else E.pause(); }).observe(root);

    // ---------- boot ----------
    var init = readHash(); if (init.lang === 'fr') S.lang = 'fr';
    buildNav(); buildCards(); fit();
    if (params.get('fps')) fpsBox.classList.add('is-on');
    go(init.view || SEQ[0], true);
    var api = { go: go, next: next, prev: prev, goYear: goYear, goVision: goVision, setLang: setLang, pause: E.pause, resume: E.resume, openPanel: openPanel, closePanel: closePanel,
      station: function (id) { if (id) return stPin(String(id)); stStop(); return true; }, stations: stList, talks: function () { return { mode: Q.mode, station: Q.cur, list: stList() }; }, playStations: function () { return false; }, stationMsg: stMsg,
      state: function () { return stateMsg('state'); }, stats: function () { return { fps: E.fps, renderer: E.rendererName, webgl: E.webgl, software: E.software, frames: E.drawn, busy: E.busy(), paused: E.isPaused(), reduced: reduced }; },
      engine: E, views: Object.keys(VIEWS), sequence: SEQ.slice(), dispose: function () { window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMsg); E.dispose(); } };
    window.UsineSlide = api;
    var viewLabels = {}, keep = S.lang;
    ['en', 'fr'].forEach(function (l) { S.lang = l; Object.keys(VIEWS).forEach(function (id) { var v = VIEWS[id]; (viewLabels[id] = viewLabels[id] || {})[l] = (2000 + v.year) + ' · ' + T(v.title) + ' · ' + T(v.sub); }); });
    S.lang = keep;
    var r = stateMsg('ready'); r.labels = viewLabels; r.views = Object.keys(VIEWS); r.sequence = SEQ.slice(); post(r);
    return api;
  }
  window.UsineMain = { start: start };
})();
