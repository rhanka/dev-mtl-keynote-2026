// Slide wiring: 16:9 stage, dev/mtl header with one segment per chapter, labels with leader lines,
// the gag bubble, the media slot, entry and exit frames, detail panel, keyboard / clicker / touch,
// host API (same contract as the "journee" and "usine" slides, plus `sequence`).
(function () {
  'use strict';
  var W = 1920, H = 1080, ID = 'decision', NS = 'slide';
  var DATA = window.DECISION_DATA, C = DATA.content, TERMS = C.terms, VIEWS = window.DECISION_VIEWS, SCN = window.DecisionScene, SC = SCN.SC;
  var ORDER = Object.keys(VIEWS), DEFAULT_SEQ = C.sequence.slice(), CHAPTERS = C.chapters;
  var el = function (tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  var sv = function (tag, attrs) { var n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in attrs) n.setAttribute(k, attrs[k]); return n; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function start(root) {
    var params = new URLSearchParams(location.search);
    var reduced = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || params.get('motion') === 'reduce';
    var S = { lang: 'fr', view: null, panel: null, k: 1, leaving: false, intro: false, phase: null, sub: 0, clipPlaying: false, clipPaused: false, clipEnded: false, sound: false, hosted: false };
    var SEQ = DEFAULT_SEQ.slice();
    function T(key) { var t = TERMS[key]; if (!t) return key; return t[S.lang] != null ? t[S.lang] : t.en; }
    var tr = function (o) { return o == null ? '' : typeof o === 'string' ? o : (o[S.lang] != null ? o[S.lang] : o.en); };

    // ---------- DOM (same skeleton and class names as the journee shell) ----------
    root.classList.add('ss-viewport');
    var stage = el('div', 'ss-stage' + (reduced ? ' is-reduced' : ''));
    var surface = el('div', 'ss-surface'); surface.setAttribute('tabindex', '0'); surface.setAttribute('aria-label', 'Interactive scene');
    var canvas = el('canvas', 'ss-canvas'); surface.appendChild(canvas);
    var pcanvas = el('canvas', 'dc-people'); surface.appendChild(pcanvas);   // drawn characters, over the line scene
    var svg = sv('svg', { 'class': 'us-leaders', viewBox: '0 0 ' + W + ' ' + H });
    var labels = el('div', 'us-labels');
    var routing = el('div', 'dc-routing');
    var specSrc = el('div', 'dc-specsrc');
    var title = el('button', 'us-title');
    var header = el('header', 'ss-header');
    var logo = el('button', 'ss-logo', DATA.logo); logo.setAttribute('aria-label', 'First step');
    var nav = el('nav', 'ss-nav'); var langBtn = el('button', 'ss-lang');
    var sndBtn = el('button', 'ss-snd'); sndBtn.disabled = true; sndBtn.setAttribute('aria-pressed', 'false');
    header.appendChild(logo); header.appendChild(nav); header.appendChild(sndBtn); header.appendChild(langBtn);
    var panel = el('aside', 'ss-panel'); var panelBody = el('div', 'ss-panel__body'); var panelClose = el('button', 'ss-panel__close', '&times;'); panelClose.setAttribute('aria-label', 'Close');
    panel.appendChild(panelClose); panel.appendChild(panelBody);
    var steps = el('div', 'ss-steps'); var hint = el('div', 'ss-hint'); var fpsBox = el('div', 'ss-fps');
    var bubble = el('div', 'dc-bubble');
    var clipBox = el('div', 'dc-clip');

    // entry frame agreed with slides/connaissance: a lemniscate (a = 620, centre 960,600) and an orange dot
    var intro = sv('svg', { 'class': 'dc-intro', viewBox: '0 0 ' + W + ' ' + H }), introG = sv('g', {});
    (function () {
      var a = 620, d = '', n = 240;
      for (var i = 0; i <= n; i++) { var t = i / n * Math.PI * 2, q = 1 + Math.sin(t) * Math.sin(t); d += (i ? 'L' : 'M') + (960 + a * Math.cos(t) / q).toFixed(2) + ' ' + (600 + a * Math.sin(t) * Math.cos(t) / q).toFixed(2); }
      introG.appendChild(sv('path', { d: d + 'Z', fill: 'none', stroke: '#0b0d32', 'stroke-width': 3.4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      introG.appendChild(sv('circle', { cx: 960, cy: 600, r: 9, fill: '#e87432' }));
      intro.appendChild(introG);
    })();
    // exit frame agreed with slides/delegation: five cards and four elbow arrows (scene.js, SC.FRAME)
    var frame = sv('svg', { 'class': 'dc-frame', viewBox: '0 0 ' + W + ' ' + H });
    SC.FRAME.cards.forEach(function (c) {
      frame.appendChild(sv('rect', { x: c[0] - c[2] / 2, y: c[1] - c[3] / 2, width: c[2], height: c[3], rx: 6, 'stroke-width': 3.4 }));
      frame.appendChild(sv('rect', { 'class': 'bar', x: c[0] - c[2] / 2, y: c[1] - c[3] / 2, width: 7, height: c[3], rx: 2 }));
    });
    SC.FRAME.arrows.forEach(function (a) {
      var e = a[a.length - 1], b = a[a.length - 2], dx = e[0] - b[0], dy = e[1] - b[1], L = Math.sqrt(dx * dx + dy * dy); dx /= L; dy /= L;
      frame.appendChild(sv('polyline', { points: a.map(function (q) { return q.join(','); }).join(' '), 'stroke-width': 3 }));
      frame.appendChild(sv('polyline', { points: [[e[0] - dx * 24 - dy * 14, e[1] - dy * 24 + dx * 14], e, [e[0] - dx * 24 + dy * 14, e[1] - dy * 24 - dx * 14]].map(function (q) { return q.join(','); }).join(' '), 'stroke-width': 3 }));
    });
    [surface, frame, clipBox, svg, labels, routing, specSrc, bubble, title, intro, header, panel, steps, hint, fpsBox].forEach(function (n) { stage.appendChild(n); });
    root.appendChild(stage);

    // ---------- engine ----------
    var E = window.UsineEngine.create({ canvas: canvas, reduced: reduced, force2d: params.get('renderer') === '2d', onFrame: onFrame, lineWidth: 3.4 });
    E.idleSoftware = true;
    var TICK = /^[abcd]$/.test(C.tick || '') ? C.tick : 'd'; SC.tick = 'abcd'.indexOf(TICK); SC.reduced = reduced;   // the option the developer ticks in Decide
    SCN.build(E);
    var PG = window.DecisionPeople.create(pcanvas), bossPt = null;
    if (!E.webgl) hint.classList.add('is-fallback');
    var chapterOf = function (id) { return VIEWS[id].chapter; };

    // ---------- header ----------
    var navBtns = {};
    function buildRouting() {
      routing.innerHTML =
        '<button type="button" class="dc-r7 dc-r7--rule">' +
          '<div class="dc-way dc-way--rev">' +
            '<div class="dc-way__k"><span>' + esc(T('r.rev.k')) + '</span><span class="dc-way__tag">' + esc(T('r.rev.tag')) + '</span></div>' +
            '<b>' + esc(T('r.rev.t')) + '</b><p>' + esc(T('r.rev.s')) + '</p>' +
          '</div>' +
          '<div class="dc-way dc-way--irr">' +
            '<div class="dc-way__k"><span>' + esc(T('r.irr.k')) + '</span><span class="dc-way__tag">' + esc(T('r.irr.tag')) + '</span></div>' +
            '<b>' + esc(T('r.irr.t')) + '</b><p>' + esc(T('r.irr.s')) + '</p>' +
          '</div>' +
        '</button>' +
        '<button type="button" class="dc-r7 dc-r7--orange dc-docto">' +
          '<div>' +
            '<div class="dc-docto__top"><span class="dc-docto__k">' + esc(T('r.doc.k')) + '</span><span class="dc-docto__brand">' + esc(T('r.doc.brand')) + '</span></div>' +
            '<p class="dc-docto__q">' + esc(T('r.doc.q')) + '</p>' +
          '</div>' +
          '<div class="dc-docto__meta">' +
            '<strong>' + esc(T('r.doc.split')) + '</strong>' +
            '<span>' + esc(T('r.doc.cite')) + '</span>' +
          '</div>' +
        '</button>';
      routing.querySelector('.dc-r7--rule').addEventListener('click', function (ev) { ev.stopPropagation(); openPanel({ type: 'kw', id: 'gate' }); });
      routing.querySelector('.dc-docto').addEventListener('click', function (ev) { ev.stopPropagation(); openPanel({ type: 'kw', id: 'doctolib' }); });
    }
    function buildSpecSrc() {
      var refs = [
        ['speckit', 'sp.src.speckit'],
        ['kiro', 'sp.src.kiro'],
        ['openspec', 'sp.src.openspec'],
        ['twradar33', 'sp.src.tw'],
        ['superpowers', 'sp.src.superpowers']
      ];
      var links = refs.map(function (r) {
        var s = C.sources && C.sources[r[0]], u = s && s.url;
        return u ? '<a class="dc-srclink" href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(T(r[1])) + '</a>' : '<span>' + esc(T(r[1])) + '</span>';
      }).join(' · ');
      specSrc.innerHTML = '<span class="dc-specsrc__t">' + esc(T('sp.src.t')) + '</span> <span class="dc-specsrc__c">· ' + links + '</span>';
    }
    function buildNav() {
      nav.innerHTML = '';
      CHAPTERS.forEach(function (c, i) {
        var b = el('button', 'ss-nav__item'); b.textContent = T('nav.' + c.id); b.title = T('nav.' + c.id) + ' (' + (i + 1) + ')';
        b.addEventListener('click', function () { go(c.views[0]); });
        navBtns[c.id] = b; nav.appendChild(b);
      });
      langBtn.innerHTML = '<span class="' + (S.lang === 'en' ? 'on' : '') + '">EN</span><span class="' + (S.lang === 'fr' ? 'on' : '') + '">FR</span>';
      langBtn.title = S.lang === 'en' ? 'Passer en français (L)' : 'Switch to English (L)';
      sndBtn.title = T('ui.sound'); sndBtn.setAttribute('aria-label', T('ui.sound'));
      buildRouting();
      buildSpecSrc();
    }
    function mark() {
      var v = VIEWS[S.view], ch = chapterOf(S.view), reframed = S.view === 'decide' && S.sub >= 4;
      CHAPTERS.forEach(function (c) { navBtns[c.id].classList.toggle('is-active', c.id === ch); navBtns[c.id].setAttribute('aria-current', c.id === ch ? 'true' : 'false'); });
      title.classList.toggle('is-reframed', reframed);
      title.innerHTML = reframed
        ? '<span class="us-title__t dc-title-swap"><span class="dc-struck"><span>' + esc(T('t.decide.old')) + '</span><svg class="dc-strike" viewBox="0 0 320 28" preserveAspectRatio="none" aria-hidden="true"><path d="M3 19 C 88 13, 184 16, 317 9 M14 24 C 118 19, 220 17, 309 15"/></svg></span><span class="dc-explicit">' + esc(T('t.decide.new')) + '</span></span><span class="us-title__s dc-lesson">' + esc(T('s.decide.end')) + '</span>'
        : '<span class="us-title__t">' + esc(T(v.title)) + '</span><span class="us-title__s">' + esc(T(v.sub)) + '</span>' + (v.chip && v.chip !== 'view' ? '<span class="us-chip us-chip--' + v.chip + '">' + esc(T('st.' + v.chip)) + '</span>' : '');
      title.title = T('ui.about') + ' (I)';
      stage.dataset.view = S.view;
      stage.classList.toggle('is-compact', !!v.compact);
      steps.innerHTML = '';
      SEQ.forEach(function (id, i) { var d = el('button', 'ss-steps__dot' + (id === S.view ? ' is-on' : '')); d.title = (i + 1) + ' / ' + SEQ.length + ' · ' + tr(C.viewLabels[id]); d.addEventListener('click', function () { go(id); }); steps.appendChild(d); });
      var si = SEQ.indexOf(S.view);
      steps.appendChild(el('span', 'ss-steps__n', si >= 0 ? (si + 1) + ' / ' + SEQ.length : '· / ' + SEQ.length));
      hint.textContent = (E.webgl ? '' : T('ui.nowebgl') + ' · ') + T('ui.hint');
    }

    // ---------- labels and leader lines ----------
    var live = [];
    function labelHtml(l) {
      if (l.html === 'jargon') return '<i class="dc-kick dc-kick--acc">' + esc(T('b.prop.k')) + '</i><b class="dc-ctx">' + esc(T('b.hid.ctx')) + '</b>' +
        '<span class="dc-ai-hd"><i class="dc-kick dc-kick--s">' + esc(T('b.ai.k')) + '</i><em class="dc-when">' + esc(T('b.ai.when')) + '</em></span><p lang="fr">' + esc(T('b.ai.text')) + '</p>' +
        '<span class="dc-hid"><i class="dc-hid__k">' + esc(T('b.hid.k')) + '</i><b>' + esc(T('b.hid.what')) + '</b><span>' + esc(T('b.hid.miss')) + '</span></span>';
      if (l.html === 'big') return '<b class="dc-big">' + num(DEC.totals && DEC.totals.all) + '</b><span class="dc-big__c">' + esc(T('n.all')) + '</span><span class="dc-big__p">' + esc(DEC.periodLabel ? tr(DEC.periodLabel) : T('n.period')) + '</span>' +
        (DEC.perWorkingDay != null || DEC.placeholder ? '<span class="dc-big__d"><b>≈ ' + num(DEC.perWorkingDay) + '</b> ' + esc(T('n.perday')) + '</span>' : '') +
        (DEC.recent && DEC.recent.perWorkingDay != null ? '<span class="dc-big__d dc-big__d--now"><b>≈ ' + num(DEC.recent.perWorkingDay) + '</b> ' + esc(T('n.recent').replace('{from}', tr(DEC.recent.from))) + '</span>' : '') +
        (DEC.time ? '<span class="dc-big__d dc-big__d--time"><b>' + hrs(DEC.time.hours * 60) + '</b> ' + esc(T('n.time')) + '</span>' +
          (DEC.time.shareDecisions != null ? '<span class="dc-big__k">' + esc(T('n.key'))
            .replace('{sd}', '<b>' + pct(DEC.time.shareDecisions) + '</b>')
            .replace('{st}', '<b>' + pct(DEC.time.shareTime) + '</b>')
            .replace('{half}', '<b>' + esc(T('n.half')) + '</b>')
            .replace('{dm}', '≈\u00a0' + num(DEC.time.dossierMin) + '\u00a0min')
            .replace('{ss}', '≈\u00a0' + num(DEC.time.simpleSec) + '\u00a0s') + '</span>' : '') : '');
      // a cell of the mosaic: its area is time, so the hours come first and the number of decisions is the small print
      if (l.html === 'seg') return l.m != null ? '<b>' + hrs(l.m) + '</b><span>' + esc(T(l.k)) + '</span><i>' + num(l.n) + ' ' + esc(T('n.dec')) + '</i>'
        : '<b>' + num(l.n) + '</b><span>' + esc(T(l.k)) + '</span><i>' + (DEC.placeholder ? '…' : pct(l.pct)) + '</i>';
      if (l.html === 'ops') {
        var bUrl = C.sources && C.sources.bcg2026 && C.sources.bcg2026.url;
        var oTxt = esc(T('n.ops')).replace(/\b(47(?:\u00a0| )?%|41(?:\u00a0| )?%)/g, '<b>$1</b>');
        var oCite = esc(T('n.ops.cite'));
        return oTxt + ' · ' + (bUrl ? '<a class="dc-srclink" href="' + esc(bUrl) + '" target="_blank" rel="noopener">' + oCite + '</a>' : '<span class="dc-srclink">' + oCite + '</span>');
      }
      if (l.html === 'note') return esc(T('n.note')) + ' <u>' + esc(T('p.count')) + '</u>';
      if (l.html === 'split') {
        var hm = l.m != null ? ' <b>' + hrs(l.m) + '</b>' : ' <b>' + num(l.n) + '</b>';
        var ds = l.kind === 'dossier' && DEC.dossiers ? T('n.dossiers').replace('{d}', num(DEC.dossiers.count)).replace('{q}', num(DEC.dossiers.questions)).replace('{pq}', num(DEC.dossiers.perDossier)) : l.m != null ? num(l.n) + ' ' + T('n.dec') : '';
        return esc(T(l.k)) + hm + (ds ? '<small class="dc-split__s">' + esc(ds) + '</small>' : '');
      }
      if (l.html === 'ok') return '<i class="dc-kick">' + esc(T('b.ok.k')) + '</i><b class="dc-q">' + esc(T('b.q')) + '</b>';
      if (l.html === 'opt') return '<span><b>' + l.o.toUpperCase() + '</b> · ' + esc(T('b.o' + l.o)) + (TERMS['b.o' + l.o + '.tag'] ? '<em>' + esc(T('b.o' + l.o + '.tag')) + '</em>' : '') + '</span><small class="dc-os">' + esc(T('b.o' + l.o + '.s')) + '</small>' +
        (l.o === 'b' && TERMS['b.sec'] ? '<small class="dc-sec">' + esc(T('b.sec')) + '</small>' : '');
      if (l.html === 'cell') return '<i class="dc-kick">' + esc(T('b.' + l.c + '.k')) + '</i><b>' + esc(T('b.' + l.c)) + '</b>';
      if (l.html === 'quote') return '<span class="dc-quote__t">' + esc(T(l.k)) + '</span><span class="dc-quote__c">— ' + esc(T(l.sub)) + '</span>';
      if (l.html === 'bref') return '<span class="dc-bref__t">' + esc(T(l.k)).replace(/\b(93(?:\u00a0| )?%|86(?:\u00a0| )?%)/g, '<b>$1</b>') + '</span><span class="dc-bref__c">— ' + esc(T(l.sub)) + '</span>';
      return '<span>' + esc(T(l.k)) + '</span>' + (l.sub ? '<small>' + esc(T(l.sub)) + '</small>' : '');
    }
    // numbers of the count view: grouped by thousands in the language of the slide; "…" while the count is a placeholder
    var DEC = DATA.decisions || {};
    function hrs(min) { return DEC.placeholder ? '…' : '≈\u00a0' + num(Math.max(1, Math.round(min / 60))) + '\u00a0h'; }   // estimated hours, from minutes
    function pct(x) { return DEC.placeholder ? '…' : Math.round(+x * 100) + (S.lang === 'fr' ? '\u00a0%' : '%'); }
    function num(n, dec) { if (DEC.placeholder || n == null || isNaN(+n)) return '…'; var r = dec ? Math.round(+n * 10) / 10 : Math.round(+n), s = String(Math.floor(r)).replace(/\B(?=(\d{3})+$)/g, S.lang === 'fr' ? '\u00a0' : ','), f = dec && Math.round((r - Math.floor(r)) * 10) ? (S.lang === 'fr' ? ',' : '.') + Math.round((r - Math.floor(r)) * 10) : ''; return s + f; }
    function buildLabels() {
      Array.prototype.forEach.call(labels.querySelectorAll('.us-layer'), function (n) { n.classList.add('is-out'); setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 260); });
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var layer = el('div', 'us-layer'); live = [];
      VIEWS[S.view].labels.forEach(function (l) {
        var n = el(l.kw ? 'button' : 'div', 'us-label us-label--' + (l.cls || 'plain').split(' ').join(' us-label--'));
        n.innerHTML = labelHtml(l);
        if (l.w) n.style.width = l.w + 'px';
        if (l.kw) { n.addEventListener('click', function (ev) { ev.stopPropagation(); openPanel({ type: 'kw', id: l.kw }); }); }
        layer.appendChild(n);
        var q = { l: l, n: n, line: null, dot: null, w: 0, h: 0 };
        if (l.lead !== false) {
          var acc = /accent/.test(l.cls || '');
          q.line = sv('line', { 'class': 'us-lead' + (acc ? ' is-accent' : '') }); q.dot = sv('circle', { r: 5, 'class': 'us-dot' + (acc ? ' is-accent' : '') });
          svg.appendChild(q.line); svg.appendChild(q.dot);
        }
        live.push(q);
      });
      labels.appendChild(layer);
      svg.classList.remove('is-on'); void svg.getBoundingClientRect(); svg.classList.add('is-on');
      live.forEach(function (q) { q.w = q.n.offsetWidth; q.h = q.n.offsetHeight; });
      syncDecide();
    }
    function syncDecide() {
      var d = S.view === 'decide', ans = d && S.sub >= 3;
      stage.classList.toggle('dc-hid-on', d && S.sub >= 1);
      stage.classList.toggle('dc-ans-on', ans);
      live.forEach(function (q) { if (q.l.o === TICK) q.n.classList.toggle('us-label--opt-on', ans); });
    }
    function hide(q) { if (q.line) { q.line.style.display = 'none'; q.dot.style.display = 'none'; } }
    function updateLeaders() {
      var gt = S.view === 'build' && !reduced && SCN.gateAt ? SCN.gateAt(E.clock()) : null;
      if (S.view === 'build') routing.dataset.gate = (gt && gt.kind) ? gt.kind : 'flow';
      for (var i = 0; i < live.length; i++) {
        var q = live[i], l = q.l;
        if (l.minSub && S.sub < l.minSub) { q.n.style.visibility = 'hidden'; hide(q); continue; }
        var p = E.projectLocal(l.part, l.at);
        if (l.ref) q.n.classList.toggle('is-on', (SCN.blindRefs ? SCN.blindRefs(E.clock()) : 0) >= l.ref);
        if (l.kw === 'gate') q.n.classList.toggle('is-lit', !!(gt && gt.lit > 0.22));
        if (p && l.live === 'stall' && !reduced && !(SCN.stall(E.clock()).down > 0.2)) p = null;
        if (p && l.live === 'gate-irr' && !(gt && gt.kind === 'irr')) p = null;
        if (p && l.live === 'gate-end' && !(gt && gt.kind === 'end')) p = null;
        if (!p) { q.n.style.visibility = 'hidden'; hide(q); continue; }
        q.n.style.visibility = '';
        var d = l.d || [0, 0];
        var ax = l.ax != null ? l.ax : d[0] > 24 ? 0 : d[0] < -24 ? 1 : 0.5, ay = l.ay != null ? l.ay : d[1] > 24 ? 0 : d[1] < -24 ? 1 : 0.5;
        var x0 = p[0] + d[0] - ax * q.w, y0 = p[1] + d[1] - ay * q.h;
        if (!/fix/.test(l.cls || '')) { x0 = Math.min(W - 24 - q.w, Math.max(24, x0)); y0 = Math.min(H - 62 - q.h, Math.max(250, y0)); }
        q.n.style.transform = 'translate(' + x0.toFixed(1) + 'px,' + y0.toFixed(1) + 'px)';
        if (!q.line) continue;
        var r2 = x0 + q.w, r3 = y0 + q.h;
        var ex = Math.min(r2, Math.max(x0, p[0])), ey = Math.min(r3, Math.max(y0, p[1])), dx = p[0] - ex, dy = p[1] - ey, dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < 12) { hide(q); continue; }
        q.line.style.display = ''; q.dot.style.display = '';
        q.line.setAttribute('x1', ex.toFixed(1)); q.line.setAttribute('y1', ey.toFixed(1)); q.line.setAttribute('x2', (p[0] - dx / dd * 5).toFixed(1)); q.line.setAttribute('y2', (p[1] - dy / dd * 5).toFixed(1));
        q.dot.setAttribute('cx', p[0].toFixed(1)); q.dot.setAttribute('cy', p[1].toFixed(1));
      }
    }

    // ---------- the bubble: the gag's line, or the caption of the supplied clip ----------
    var bubbleKey = null;
    function setBubble(text, x, y) {
      if (text == null) { bubble.classList.remove('is-on'); return; }
      if (text !== bubbleKey) { bubble.textContent = text; bubbleKey = text; bubble._w = bubble.offsetWidth; bubble._h = bubble.offsetHeight; }
      bubble.style.transform = 'translate(' + (x - bubble._w / 2).toFixed(1) + 'px,' + (y - bubble._h - 18).toFixed(1) + 'px)';
      bubble.classList.add('is-on');
    }
    function updateBubble() {
      if (S.view !== 'blind' || S.leaving || S.intro) { setBubble(null); return; }
      if (SC.clip) { var cap = S.sub === 0 ? clipCaption() : null; if (cap) setBubble(cap, CLIP.x + CLIP.w / 2, CLIP.y - 6); else setBubble(null); return; }
      var p = bossPt;
      if (!p) { setBubble(null); return; }
      var ph = SCN.gagPhase(E.clock());
      setBubble(reduced ? T('gag.think') + ' ' + T('gag.' + SCN.gagPhase(2.5)) : T('gag.' + ph), p[0], p[1]);
    }
    // Hidden lines: the engine pulls every stroke towards the eye by a fixed depth bias; here the bias is set
    // from the camera so that it is always about 0.1 world unit (strokes behind a face stay hidden).
    function setBias() {
      var c = E.cam(), dist = (c.span / 2) / Math.tan(c.fov * Math.PI / 360), n = Math.max(2, dist - 400), f = dist + 600, b = 0.1 * 2 * n * f / ((f - n) * dist * dist);
      for (var i = 0; i < E.parts.length; i++) if (E.parts[i].mat) E.parts[i].mat.uniforms.uBias.value = b;
    }
    function onFrame() {
      setBias();
      bossPt = window.DecisionPeople.draw(PG, E, E.clock(), { reduced: reduced }).boss;
      updateLeaders(); updateBubble(); updateSubs();
      if (fpsBox.classList.contains('is-on')) fpsBox.textContent = E.fps + ' fps · ' + E.rendererName;
    }

    // ---------- media slot: a local clip (video or GIF) as phase 1 of « blind », then docked on the left ----------
    // Never autoplays, never loops: waits on its poster until launched by the presenter (Modes 1 & 2) or by a click / next (Mode 3).
    // Presenter mode (`hosted`): slide subtitle band is hidden, clip VTT cues are sent to the presenter bar (`clip-sub`),
    // pause/resume follow the presenter, and at the end the clip glides to the left while sending `clip-end`.
    var CLIP = { x: 180, y: 260, w: 1560 };
    var SUBS = DATA.subs || {}, subBox = el('div', 'dc-clip__sub'), subKey = null, hostSubKey = null, clipSeq = 0;
    function subAt(lang, t) {
      var cs = SUBS[lang] || [], i;
      for (i = 0; i < cs.length; i++) if (t >= cs[i].from && t < cs[i].to) return cs[i].text;
      return '';
    }
    function clearHostSub() { if (hostSubKey !== null) { hostSubKey = null; post({ type: 'clip-sub', fr: '', en: '' }); } }
    function updateSubs() {
      if (!SC.clip || !media || media.tagName !== 'VIDEO') return;
      var active = !!(S.clipPlaying && S.view === 'blind' && S.sub === 0 && !S.leaving);
      var t = active ? clipTime() : -1;
      var txt = active ? (subAt(S.lang, t) || subAt('en', t)) : '';
      var key = S.lang + '|' + txt;
      if (key !== subKey) { subKey = key; subBox.innerHTML = txt ? '<span>' + esc(txt).replace(/\n/g, '<br>') + '</span>' : ''; }
      if (active && S.hosted) {
        var fr = subAt('fr', t), en = subAt('en', t), hk = fr + '|' + en;
        if (hk !== hostSubKey) { hostSubKey = hk; post({ type: 'clip-sub', fr: fr, en: en }); }
      } else if (hostSubKey !== null) clearHostSub();
    }
    var dubs = {};
    function activeDub() { var d = dubs[S.lang]; return d && !d.__err ? d : null; }
    function stopDubs() { for (var k in dubs) { dubs[k].pause(); try { dubs[k].currentTime = 0; } catch (e) { /* not seekable */ } } }
    function muteClip() { S.sound = false; if (media && media.tagName === 'VIDEO') media.muted = true; stopDubs(); sndBtn.classList.remove('is-on'); sndBtn.setAttribute('aria-pressed', 'false'); }
    function resetClipToPoster() {
      clipSeq++;
      S.clipPlaying = false; S.clipPaused = false; S.clipEnded = false;
      muteClip(); clearHostSub();
      clipBox.classList.remove('is-playing');
      if (media && media.tagName === 'VIDEO') {
        media.pause(); media.muted = true;
        if (media.currentTime > 0 || media.ended) { try { media.load(); } catch (e) { /* ignore */ } }
      }
      updateSubs();
    }
    function syncDub(restart) {
      if (!media || media.tagName !== 'VIDEO') return;
      if (!S.clipPlaying || S.clipPaused || media.paused || media.ended) {
        if (!S.clipPlaying) stopDubs();
        return;
      }
      var d = S.sound ? activeDub() : null;
      for (var k in dubs) if (dubs[k] !== d) { dubs[k].pause(); try { dubs[k].currentTime = 0; } catch (e) { /* not seekable */ } }
      media.muted = !S.sound || !!d;
      if (!d) return;
      var t = restart ? 0 : Math.max(0, clipTime());
      if (d.duration && isFinite(d.duration) && t >= d.duration - 0.1) return;
      if (restart || Math.abs(d.currentTime - t) > 0.14) { try { d.currentTime = t; } catch (e) { /* not seekable */ } }
      if (d.paused && !d.ended) {
        var seq = clipSeq, pr = d.play();
        if (pr && pr.catch) pr.catch(function (err) { if (seq !== clipSeq || !S.clipPlaying || (err && err.name === 'AbortError')) return; if (S.sound) muteClip(); });
      }
    }
    function parkFrame() {
      if (!media || media.tagName !== 'VIDEO') return;
      media.pause(); media.muted = true; stopDubs();
      var end = clipCfg.end > clipCfg.start ? clipCfg.end : (media.duration && isFinite(media.duration) ? media.duration : +clipCfg.duration || 18.7);
      var t = Math.max(clipCfg.start, end - 0.4);   // last bright frame right before the 0.25 s fade-to-black
      try { if (Math.abs(media.currentTime - t) > 0.12) media.currentTime = t; } catch (e) { /* not seekable */ }
    }
    function playClipMedia(restart) {
      if (!media || media.tagName !== 'VIDEO') return;
      var seq = ++clipSeq;
      if (restart) { try { media.currentTime = clipCfg.start; } catch (e) { /* not seekable */ } }
      var d = S.sound ? activeDub() : null;
      for (var k in dubs) if (dubs[k] !== d) { dubs[k].pause(); try { dubs[k].currentTime = 0; } catch (e) { /* not seekable */ } }
      media.muted = !S.sound || !!d;
      var pr = media.play();
      if (pr && pr.catch) pr.catch(function (err) {
        if (seq !== clipSeq || !S.clipPlaying || (err && err.name === 'AbortError')) return;
        if (!media.muted) {
          muteClip();
          var p2 = media.play();
          if (p2 && p2.catch) p2.catch(function () { if (seq === clipSeq && S.clipPlaying) finishClip(S.hosted); });
        }
      });
      if (d) {
        var t = restart ? 0 : Math.max(0, clipTime());
        try { d.currentTime = t; } catch (e) { /* not seekable */ }
        var pd = d.play();
        if (pd && pd.catch) pd.catch(function (err) {
          if (seq !== clipSeq || !S.clipPlaying || (err && err.name === 'AbortError')) return;
          muteClip();
        });
      }
    }
    function startClip(withSound) {
      if (!SC.clip || !media || media.tagName !== 'VIDEO' || S.view !== 'blind' || S.leaving) return false;
      if (S.intro) endIntro(true);
      if (S.sub > 0) setSub(0);
      S.clipPlaying = true; S.clipPaused = false; S.clipEnded = false; S.sound = !!withSound;
      sndBtn.classList.toggle('is-on', S.sound); sndBtn.setAttribute('aria-pressed', S.sound ? 'true' : 'false');
      clipBox.classList.add('is-playing');
      clipBox.classList.toggle('is-hosted', !!S.hosted);
      playClipMedia(true); updateSubs();
      return true;
    }
    function finishClip(notify) {
      var wasPlaying = S.clipPlaying;
      clipSeq++;
      S.clipPlaying = false; S.clipPaused = false; S.clipEnded = false;
      muteClip(); clearHostSub();
      clipBox.classList.remove('is-playing');
      if (S.view === 'blind' && S.sub === 0 && !S.leaving && SC.clip) setSub(1);
      else syncClip();
      if (notify && wasPlaying) post({ type: 'clip-end' });
    }
    function endClipManual() {
      clipSeq++;
      S.clipPlaying = false; S.clipPaused = false; S.clipEnded = true;
      muteClip(); clearHostSub();
      clipBox.classList.remove('is-playing');
      parkFrame(); updateSubs();
    }
    function setSound(on) {
      on = !!on && !!media && media.tagName === 'VIDEO' && SC.clip && S.view === 'blind' && !S.leaving;
      if (on) startClip(true);
      else { resetClipToPoster(); syncClip(); }
    }
    function clipCmd(m) {
      if (m.hosted != null) { S.hosted = !!m.hosted; clipBox.classList.toggle('is-hosted', S.hosted); }
      if (m.action === 'pause') {
        if (S.clipPlaying) { clipSeq++; S.clipPaused = true; if (media && media.tagName === 'VIDEO') { media.pause(); for (var k in dubs) dubs[k].pause(); } }
        return;
      }
      if (m.action === 'resume') {
        if (S.clipPlaying) { S.clipPaused = false; if (m.sound != null) S.sound = !!m.sound; sndBtn.classList.toggle('is-on', S.sound); sndBtn.setAttribute('aria-pressed', S.sound ? 'true' : 'false'); clipBox.classList.add('is-playing'); playClipMedia(false); updateSubs(); }
        return;
      }
      if (m.action === 'sound') {
        if (S.clipPlaying) { S.sound = !!m.sound; sndBtn.classList.toggle('is-on', S.sound); sndBtn.setAttribute('aria-pressed', S.sound ? 'true' : 'false'); syncDub(false); }
        return;
      }
      if (m.action === 'stop') {
        if (S.clipPlaying || S.sound || S.clipEnded) { resetClipToPoster(); syncClip(); }
        return;
      }
      if (!SC.clip || !media || media.tagName !== 'VIDEO' || S.view !== 'blind' || S.leaving) {
        if (m.hosted) post({ type: 'clip-end' });
        return;
      }
      if (m.sound || m.hosted) startClip(!!m.sound);
      else { resetClipToPoster(); syncClip(); }
    }
    sndBtn.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path class="w" d="M15.5 9.2a4 4 0 0 1 0 5.6M18 6.8a7.4 7.4 0 0 1 0 10.4"/><path class="x" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
    sndBtn.addEventListener('click', function () { setSound(!S.sound); });
    // Configured in data/content.json ("clip") or with ?clip=media/file.mp4&from=3&to=11 (seconds).
    var clipCfg = (function () {
      var c = JSON.parse(JSON.stringify(C.clip || {}));
      if (params.get('clip')) { c.src = params.get('clip'); c.audio = null; if (params.get('from') != null) c.start = +params.get('from'); if (params.get('to') != null) c.end = +params.get('to'); }
      c.start = +c.start || 0; c.end = +c.end || 0; c.captions = c.captions || [];
      return c;
    })();
    var media = null, mediaT0 = 0, credit = null;
    function clipTime() { if (!media) return 0; if (media.tagName === 'VIDEO') return media.currentTime - clipCfg.start; var dur = +clipCfg.duration || 8; return ((performance.now() - mediaT0) / 1000) % dur; }
    function clipCaption() { var t = clipTime(), cs = clipCfg.captions; for (var i = 0; i < cs.length; i++) if (t >= cs[i].from && t < cs[i].to) return tr(cs[i]); return null; }
    function clipReady() {
      mediaT0 = performance.now();
      syncClip();
    }
    function syncClip() {
      var inBlind = SC.clip && S.view === 'blind' && !S.leaving && !S.intro;
      var docked = inBlind && S.sub > 0;
      clipBox.classList.toggle('is-on', inBlind);
      clipBox.classList.toggle('is-docked', docked);
      clipBox.classList.toggle('is-hosted', !!S.hosted);
      clipBox.classList.toggle('is-playing', !!(inBlind && !docked && S.clipPlaying));
      sndBtn.disabled = !(inBlind && media && media.tagName === 'VIDEO');
      if ((!inBlind || docked) && (S.sound || S.clipPlaying || S.clipPaused)) {
        clipSeq++; S.clipPlaying = false; S.clipPaused = false; S.clipEnded = false; muteClip(); clearHostSub();
      }
      if (media && media.tagName === 'VIDEO') {
        if (docked) { parkFrame(); }
        else if (inBlind && !E.isPaused() && S.clipPlaying) {
          if (!S.clipPaused) { if (media.paused) playClipMedia(false); }
          else { media.pause(); for (var k in dubs) dubs[k].pause(); }
        } else {
          media.pause();
          if (!S.clipPlaying) { media.muted = true; stopDubs(); }
          else { for (var k2 in dubs) dubs[k2].pause(); }
        }
      }
      updateSubs();
    }
    if (clipCfg.src) {
      SC.clip = true; mediaT0 = performance.now();
      if (/\.(gif|webp|apng|png|jpe?g)(\?|#|$)/i.test(clipCfg.src)) {
        media = el('img'); media.alt = ''; media.addEventListener('load', clipReady);
      } else {
        media = el('video'); if (clipCfg.poster) media.poster = clipCfg.poster; media.muted = true; media.defaultMuted = true; media.playsInline = true; media.preload = 'auto'; media.setAttribute('muted', ''); media.setAttribute('playsinline', '');
        media.addEventListener('loadedmetadata', function () { if (clipCfg.start > 0) try { media.currentTime = clipCfg.start; } catch (e) { /* not seekable */ } });
        media.addEventListener('loadeddata', clipReady);
        var onClipEnd = function () {
          if (!S.clipPlaying) { media.pause(); media.muted = true; stopDubs(); return; }
          if (S.hosted) { finishClip(true); return; }
          endClipManual();
        };
        media.addEventListener('timeupdate', function () {
          if (!S.clipPlaying || S.clipPaused) return;
          if (clipCfg.end > clipCfg.start && media.currentTime >= clipCfg.end) { onClipEnd(); return; }
          if (S.sound) syncDub(false);
          updateSubs(); E.kick();
        });
        media.addEventListener('ended', onClipEnd);
        if (clipCfg.audio) Object.keys(clipCfg.audio).forEach(function (lang) {
          var a = el('audio'); a.preload = 'auto'; a.addEventListener('error', function () { a.__err = true; if (S.clipPlaying && S.sound && S.lang === lang) syncDub(false); });
          a.src = clipCfg.audio[lang]; clipBox.appendChild(a); dubs[lang] = a;
        });
      }
      media.addEventListener('error', function () {
        var wasPlaying = S.clipPlaying;
        clipSeq++;
        SC.clip = false; S.sub = SC.sub = 0; S.clipPlaying = false; S.clipPaused = false; S.clipEnded = false; clearHostSub();
        clipBox.classList.remove('is-on', 'is-docked', 'is-playing');
        if (window.__decisionLog) window.__decisionLog.push({ type: 'clip-error', src: clipCfg.src });
        if (wasPlaying) post({ type: 'clip-end' });
        if (S.view === 'blind') { applyView(true); buildLabels(); syncClip(); }
      });
      clipBox.appendChild(media);
      credit = el('span', 'dc-clip__credit', esc(T('gag.clipcredit'))); clipBox.appendChild(credit);
      if (media.tagName === 'VIDEO') { clipBox.appendChild(subBox); clipBox.classList.add('has-sub'); }
      media.src = clipCfg.src;
      if (clipCfg.ratio) clipBox.style.setProperty('--clip-h', Math.round(CLIP.w / clipCfg.ratio) + 'px');
    }

    // ---------- navigation ----------
    var timers = [];
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function later(ms, fn) { timers.push(setTimeout(fn, ms)); }
    function applyView(instant, dur) {
      var id = S.view, ph = SCN.PHASES[id], st;
      clearTimers(); SC.mode = id;
      if (ph && !instant && !reduced) {
        S.phase = 0; st = SCN.states(id, 0); E.setTargets(st.parts, st.cam, dur || 1500);
        for (var i = 1; i < ph.length; i++) (function (i) { later(1350 + i * 380, function () { S.phase = i; var s2 = SCN.states(id, i); E.setTargets(s2.parts, s2.cam, 700); }); })(i);
      } else { S.phase = ph ? ph.length - 1 : null; st = SCN.states(id); E.setTargets(st.parts, st.cam, instant ? 0 : dur || 1500); }
    }
    // Leaving the slide: the camera goes to the diagram, then the flat exit frame takes over.
    function leave() {
      if (!S.leaving) {
        S.leaving = true; clearTimers(); stage.classList.add('is-leaving');
        var st = SCN.states('arch'); E.setTargets(st.parts, st.cam, 1150); syncClip();
        if (S.panel) closePanel();
        postState();
      }
      edge('next');
    }
    function go(id, instant) {
      if (!VIEWS[id]) return false;
      var changed = id !== S.view || S.leaving || S.sub > 0; if (id !== S.view) { SC.beat = null; SC.refs = 0; }   // the story of « blind » loops by itself until a narration drives it
      S.view = id; S.sub = SC.sub = 0;
      if (S.leaving) { S.leaving = false; stage.classList.remove('is-leaving'); }
      if (S.intro) endIntro(true);
      resetClipToPoster();
      applyView(instant);
      mark(); buildLabels(); syncClip();
      if (S.panel && S.panel.type === 'view') openPanel({ type: 'view' });
      if (changed) { writeHash(); postState(); }
      return true;
    }
    function pos() { // position in the walk; a view outside the walk sits between two steps
      var i = SEQ.indexOf(S.view); if (i >= 0) return i;
      var me = ORDER.indexOf(S.view), best = -1;
      SEQ.forEach(function (id, j) { if (ORDER.indexOf(id) < me) best = Math.max(best, j); });
      return best + 0.5;
    }
    function subsOf(id) { return id === 'blind' && !SC.clip ? 0 : (VIEWS[id].subs || 0); }
    function setSub(n) { // a sub-step inside a view (blind: clip -> drawing; decide: the developer ticks an option)
      S.sub = SC.sub = n;
      if (S.view === 'blind') {
        if (n > 0) SC.storyT0 = E.clock();
        else { if (!SC.beat) SC.refs = 0; resetClipToPoster(); }
        var stB = SCN.states('blind'); E.setTargets(stB.parts, stB.cam, n > 0 ? 850 : 450);
        buildLabels(); syncClip(); postState();
        return;
      }
      var st = SCN.states(S.view); E.setTargets(st.parts, st.cam, 450);
      mark(); syncDecide(); updateLeaders();
      postState();
    }
    function next() {
      if (!S.leaving && S.view === 'blind' && SC.clip && media && media.tagName === 'VIDEO' && S.sub === 0 && !S.hosted) {
        if (!S.clipPlaying && !S.clipEnded) { startClip(true); return; }
        finishClip(false); return;
      }
      if (!S.leaving && subsOf(S.view) > S.sub) { setSub(S.sub + 1); return; }
      var n = Math.floor(pos()) + 1; if (S.leaving || n >= SEQ.length) { leave(); return; } go(SEQ[n]);
    }
    function prev() {
      if (S.leaving) { go(S.view); return; }
      if (S.view === 'blind' && SC.clip && S.sub === 0 && (S.clipPlaying || S.clipEnded)) { resetClipToPoster(); syncClip(); return; }
      if (S.sub > 0) { setSub(S.sub - 1); return; }
      var n = Math.ceil(pos()) - 1; if (n < 0) { edge('prev'); return; } go(SEQ[n]);
    }
    function edge(dir) { steps.classList.remove('is-edge'); void steps.offsetWidth; steps.classList.add('is-edge'); post({ type: 'edge', direction: dir }); }
    function setLang(l) { if (l !== 'en' && l !== 'fr') return; S.lang = l; document.documentElement.lang = l; buildNav(); mark(); buildLabels(); bubbleKey = null; if (credit) credit.textContent = T('gag.clipcredit'); updateSubs(); if (S.clipPlaying && !S.clipPaused && S.sound) syncDub(false); if (S.panel) openPanel(S.panel); writeHash(); E.kick(); postState(); }
    function setSequence(ids) {
      var seq = (Array.isArray(ids) ? ids : []).map(String).filter(function (id, i, a) { return VIEWS[id] && a.indexOf(id) === i; });
      SEQ = seq.length ? seq : DEFAULT_SEQ.slice();
      mark(); postState();
      return SEQ.slice();
    }

    // ---------- entry: the last frame of slides/connaissance, then its two loops become the two options ----------
    var introTimer = 0;
    function startIntro() {
      if (reduced) return;
      S.intro = true; stage.classList.add('is-intro'); intro.classList.remove('is-out'); introG.style.transform = '';
      clearTimeout(introTimer); introTimer = setTimeout(function () { endIntro(false); }, +C.introHoldMs || 450);
    }
    function endIntro(cut) {
      if (!S.intro) return; S.intro = false; clearTimeout(introTimer);
      stage.classList.remove('is-intro');
      if (cut) { intro.classList.remove('is-out'); introG.style.transform = ''; syncClip(); return; }
      var a = E.projectLocal('ganchor', [-5, 7, 0]), b = E.projectLocal('ganchor', [5, 7, 0]), ch = clipCfg.ratio ? Math.round(CLIP.w / clipCfg.ratio) : 637, tx, ty, sc;
      if (SC.clip || !a || !b) { tx = CLIP.x + CLIP.w / 2; ty = CLIP.y + Math.round(ch / 2); sc = 0.72; } else { tx = (a[0] + b[0]) / 2; ty = (a[1] + b[1]) / 2; sc = Math.abs(b[0] - a[0]) / 790; }
      void intro.getBoundingClientRect(); intro.classList.add('is-out');
      introG.style.transform = 'translate(' + (tx - 960).toFixed(1) + 'px,' + (ty - 600).toFixed(1) + 'px) scale(' + sc.toFixed(3) + ')';
      syncClip(); E.kick();
    }

    // ---------- panel ----------
    var STATUS_L = { en: { verified: 'verified', research: 'verified · research files', secondary: 'secondary', 'private': 'private · redrawn', placeholder: 'placeholder', own: 'original drawing', owner: 'speaker statement' },
      fr: { verified: 'vérifié', research: 'vérifié · fichiers de recherche', secondary: 'secondaire', 'private': 'privé · redessiné', placeholder: 'provisoire', own: 'dessin original', owner: 'déclaration de l’orateur' } };
    function srcList(ids) {
      if (!ids || !ids.length) return '';
      var STATUS = STATUS_L[S.lang];
      return '<h4>' + esc(T('ui.sources')) + '</h4><ul class="us-src">' + ids.map(function (id) {
        var s = C.sources[id];
        return '<li><span class="us-st us-st--' + s.status + '">' + STATUS[s.status] + '</span> ' + esc(s.label) + (s.quote ? ' <q>' + esc(s.quote) + '</q>' : '') + [s.url].concat(s.more || []).filter(Boolean).map(function (u) { return ' <a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(u.replace(/^https?:\/\/(www\.)?/, '')) + '</a>'; }).join('') + '</li>';
      }).join('') + '</ul>';
    }
    function openPanel(what) {
      S.panel = what; var h = '';
      if (what.type === 'kw' && C.panels[what.id]) {
        var k = C.panels[what.id];
        var stKey = TERMS['st.' + k.status] ? k.status : 'view';
        if (stKey !== 'view') h += '<p class="us-eyebrow">' + esc(T('st.' + stKey)) + '</p>';
        h += '<h2>' + esc(T(k.term)) + '</h2>' + String(tr(k)).split('\n').map(function (x) { return '<p class="us-def">' + esc(x) + '</p>'; }).join('');
        if (k.quote) h += '<blockquote lang="fr">« ' + esc(k.quote) + ' »<cite>F. Antoine, dev-mtl.ca</cite></blockquote>';
        h += srcList(k.sources);
      } else {
        S.panel = { type: 'view' };
        var cv = C.views[S.view], v = VIEWS[S.view];
        h += '<p class="us-eyebrow">' + esc(T('ui.about')) + (v.chip && v.chip !== 'view' ? ' · ' + esc(T('st.' + v.chip)) : '') + '</p><h2>' + esc(T(v.title)) + '</h2><p class="us-def">' + esc(tr(cv)) + '</p>';
        if (S.view === 'decide' || S.view === 'arch') h += '<p class="us-kwrow"><button class="us-kwbtn" data-go="' + (S.view === 'decide' ? 'arch' : 'decide') + '">' + esc(T(S.view === 'decide' ? 'ui.zoom' : 'ui.back')) + '</button></p>';
        h += srcList(cv.sources);
      }
      panelBody.innerHTML = h; panelBody.scrollTop = 0;
      Array.prototype.forEach.call(panelBody.querySelectorAll('[data-go]'), function (b) { b.addEventListener('click', function () { go(b.dataset.go); }); });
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
      if ((k === ' ' || k === 'Enter') && document.activeElement && (document.activeElement.tagName === 'BUTTON' || document.activeElement.tagName === 'A')) return;
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'ArrowDown') { next(); ev.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace' || k === 'ArrowUp') { prev(); ev.preventDefault(); }
      else if (k === 'Home') { go(SEQ[0]); ev.preventDefault(); }
      else if (k === 'End') { go(SEQ[SEQ.length - 1]); ev.preventDefault(); }
      else if (k >= '1' && k <= String(CHAPTERS.length)) go(CHAPTERS[+k - 1].views[0]);
      else if (k === 'l' || k === 'L') setLang(S.lang === 'en' ? 'fr' : 'en');
      else if (k === 'i' || k === 'I') { if (S.panel && S.panel.type === 'view') closePanel(); else openPanel({ type: 'view' }); }
      else if (k === 'a' || k === 'A') { if (S.panel && S.panel.id === 'abstract') closePanel(); else openPanel({ type: 'kw', id: 'abstract' }); }
      else if (k === 'm' || k === 'M') { var vs = CHAPTERS.filter(function (c) { return c.id === chapterOf(S.view); })[0].views; if (vs.length > 1) go(vs[(vs.indexOf(S.view) + 1) % vs.length]); }
      else if (k === 's' || k === 'S') { if (!sndBtn.disabled) setSound(!S.sound); }
      else if (k === 'p' || k === 'P') { fpsBox.classList.toggle('is-on'); E.kick(); }
      else if (k === 'Escape') closePanel();
    }
    window.addEventListener('keydown', onKey);
    langBtn.addEventListener('click', function () { setLang(S.lang === 'en' ? 'fr' : 'en'); });
    logo.addEventListener('click', function () { go(SEQ[0]); });
    var down = null;
    surface.addEventListener('pointerdown', function (ev) { down = { x: ev.clientX, y: ev.clientY, wasHosted: !!S.hosted }; });
    surface.addEventListener('pointerup', function (ev) {
      if (!down) return; var dx = ev.clientX - down.x, dy = ev.clientY - down.y, wasHosted = down.wasHosted; down = null;
      if (wasHosted) return;
      if (S.panel) { closePanel(); return; }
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
    function stateMsg(type) { var i = SEQ.indexOf(S.view); return { type: type, view: S.view, chapter: chapterOf(S.view), leaving: !!S.leaving, sub: S.sub, step: i, steps: SEQ.length, lang: S.lang, sequence: SEQ.slice() }; }
    function post(m) { m.source = NS; m.slide = ID; try { if (window.parent && window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } if (window.__decisionLog) window.__decisionLog.push(m); }
    function postState() { if (S.booted) post(stateMsg('state')); }
    function pause() { E.pause(); syncClip(); }
    function resume() { E.resume(); syncClip(); }
    function enter(from) { closePanel(); go(from === 'end' ? SEQ[SEQ.length - 1] : SEQ[0], true); if (from !== 'end' && S.view === 'blind') startIntro(); postState(); }
    function onMsg(ev) {
      var m = ev.data; if (!m || typeof m !== 'object' || (m.slide && m.slide !== ID) || m.source === NS) return;
      if (m.type === 'next') { if (typeof m.sub === 'number' && !S.leaving && m.sub <= subsOf(S.view)) setSub(m.sub); else next(); } else if (m.type === 'prev') prev();
      else if (m.type === 'goto') { if (m.view != null) go(String(m.view)); else if (typeof m.step === 'number' && SEQ[m.step]) go(SEQ[m.step]); }
      else if (m.type === 'enter') enter(m.from);
      else if (m.type === 'sequence') setSequence(m.views);
      else if (m.type === 'lang') setLang(m.lang);
      else if (m.type === 'pause') { if (S.clipPlaying || S.sound || S.clipEnded) resetClipToPoster(); pause(); } else if (m.type === 'resume') resume();
      else if (m.type === 'presenter') { S.hosted = !!m.playing; clipBox.classList.toggle('is-hosted', S.hosted); if (!S.hosted) clearHostSub(); syncClip(); }
      else if (m.type === 'clip') clipCmd(m);
      else if (m.type === 'beat') {
        SC.refs = m.beat === 'pick' ? 1 : (m.beat === 'hidden' || m.beat === 'toss') ? 2 : 0;
        if (m.beat === 'hidden') { if (!SC.beat || SC.beat.k !== 'pick') SC.beat = { k: 'pick', t0: E.clock() - 3.2 }; }
        else SC.beat = SCN.BEAT[m.beat] ? { k: m.beat, t0: E.clock() } : null;
        if (m.beat === 'wait' && S.view === 'blind' && SC.clip && S.sub > 0 && !S.clipPlaying) setSub(0);
        else if (m.beat && m.beat !== 'wait' && S.view === 'blind' && SC.clip && S.sub === 0 && !S.clipPlaying) setSub(1);
        E.kick();
      }   // « blind »: the narration starts a beat of the story (scene.js)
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
    var init = readHash(); if (init.lang === 'en' || params.get('lang') === 'en') S.lang = 'en';
    document.documentElement.lang = S.lang;
    buildNav(); fit();
    if (params.get('fps')) fpsBox.classList.add('is-on');
    go(init.view || SEQ[0], true);
    if (!init.view && params.get('intro') !== '0') startIntro();
    var api = { go: go, next: next, prev: prev, setLang: setLang, setSequence: setSequence, enter: enter, pause: pause, resume: resume, openPanel: openPanel, closePanel: closePanel,
      state: function () { return stateMsg('state'); },
      stats: function () { return { fps: E.fps, renderer: E.rendererName, webgl: E.webgl, software: E.software, frames: E.drawn, busy: E.busy(), paused: E.isPaused(), reduced: reduced, clip: SC.clip, sound: !!S.sound, sub: subBox.textContent, intro: S.intro, phase: S.phase }; },
      setSound: setSound, engine: E, views: ORDER.slice(), sequence: function () { return SEQ.slice(); }, clipTime: clipTime,
      dispose: function () { clearTimers(); stopDubs(); window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMsg); E.dispose(); } };
    window.DecisionSlide = api;
    var r = stateMsg('ready'); r.views = ORDER.slice(); r.labels = C.viewLabels; r.defaultSequence = DEFAULT_SEQ.slice(); post(r); S.booted = true;
    return api;
  }
  window.DecisionMain = { start: start };
})();
