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
      title.innerHTML = '<span class="us-title__t">' + esc(T(v.title)) + '</span><span class="us-title__s">' + esc(T(v.sub)) + '</span><span class="us-chip us-chip--' + kind + '">' + esc(T('st.' + kind)) + '</span>';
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
        var n = el(l.kw ? 'button' : 'div', 'us-label us-label--' + (l.cls || 'plain').split(' ').join(' us-label--'));
        n.innerHTML = '<span>' + esc(l.raw ? l.k : T(l.k)) + '</span>' + (l.sub ? '<small>' + esc(T(l.sub)) + '</small>' : '');
        if (l.kw) { n.addEventListener('click', function (ev) { ev.stopPropagation(); openPanel({ type: 'kw', id: l.kw }); }); n.title = T(C.keywords[l.kw].term); }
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

    // ---------- navigation ----------
    // Leaving the slide: the camera pulls back, the drawing shrinks to a few lines and fades to white.
    // Only the header stays, so that the cut to the next file is white-on-white.
    function leave() {
      if (!S.leaving) { S.leaving = true; stage.classList.add('is-leaving'); var st = window.UsineScene.states(S.view), c = st.cam; E.setTargets(st.parts, { t: [c.t[0], c.t[1] - c.span * 0.2, c.t[2]], az: c.az, el: c.el, span: c.span * 7, fov: c.fov }, 1300); }
      edge('next');
    }
    function go(id, instant) {
      if (!VIEWS[id]) return false;
      var changed = id !== S.view || S.leaving; S.view = id;
      if (S.leaving) { S.leaving = false; stage.classList.remove('is-leaving'); }
      var st = window.UsineScene.states(id);
      E.setTargets(st.parts, st.cam, instant ? 0 : 1500);
      mark(); buildLabels();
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
      return '<h4>' + esc(T('ui.sources')) + '</h4><ul class="us-src">' + ids.map(function (id) { var s = C.sources[id]; return '<li><span class="us-st us-st--' + s.status.replace(' ', '-') + '">' + STATUS[s.status] + '</span> ' + esc(s.label) + (s.quote ? ' <q>' + esc(s.quote) + '</q>' : '') + (s.url ? ' <a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) + '</a>' : '') + '</li>'; }).join('') + '</ul>';
    }
    function abstractHtml() {
      var p = esc(DATA.abstract.echo);
      Object.keys(C.keywords).forEach(function (id) { var k = C.keywords[id]; if (k.origin !== 'abstract' || !k.quote) return; var q = esc(k.quote); if (p.indexOf(q) >= 0) p = p.replace(q, '<mark data-kw="' + id + '">' + q + '</mark>'); });
      return '<blockquote lang="fr">' + p + '</blockquote>';
    }
    function openPanel(what) {
      S.panel = what; var h = '';
      if (what.type === 'kw') {
        var k = C.keywords[what.id];
        h += '<p class="us-eyebrow">' + esc(T(k.origin === 'abstract' ? 'ui.fromAbstract' : k.origin === 'request' ? 'ui.fromRequest' : 'ui.fromDay')) + ' · ' + esc(T('st.' + k.status)) + '</p>';
        h += '<h2>' + esc(T(k.term)) + '</h2><p class="us-def">' + esc(tr(k.def)) + '</p>';
        if (k.quote) h += '<blockquote lang="fr">« ' + esc(k.quote) + ' »<cite>F. Antoine, dev-mtl.ca</cite></blockquote>';
        h += '<h4>' + esc(T('ui.talks')) + '</h4>';
        k.concepts.forEach(function (c) {
          var con = DATA.concepts[c[0]];
          h += '<div class="us-concept"><p class="us-concept__h"><span class="us-tag us-tag--' + c[1] + '">' + esc(T(c[1] === 'EXTRACTED' ? 'ui.extracted' : 'ui.inferred')) + '</span> <b>' + esc(tr(con)) + '</b> <i>' + esc(c[2]) + '</i></p><ul>';
          DATA.talks.filter(function (t) { return t.links.some(function (l) { return l.c === c[0]; }); }).forEach(function (t) {
            var l = t.links.filter(function (x) { return x.c === c[0]; })[0];
            h += '<li><span class="us-time">' + esc(t.time) + '</span> <b>' + esc(t.names) + '</b> — ' + esc(t.title) + ' <span class="us-tag us-tag--' + l.conf + '">' + esc(T(l.conf === 'EXTRACTED' ? 'ui.extracted' : 'ui.inferred')) + '</span> <i lang="fr">' + esc(l.why) + '</i></li>';
          });
          h += '</ul></div>';
        });
        h += srcList(k.sources);
      } else if (what.type === 'abstract') {
        h += '<p class="us-eyebrow">dev-mtl.ca · Keynote · 8:30</p><h2>' + esc(T('ui.abstract')) + '</h2>' + abstractHtml() + '<p class="us-note">' + esc(DATA.abstract.title) + '</p>';
      } else {
        var cv = C.views[S.view], v = VIEWS[S.view];
        h += '<p class="us-eyebrow">' + esc(T('ui.about')) + ' · ' + esc(T('st.' + cv.kind)) + '</p><h2>' + esc(T(v.title)) + '</h2><p class="us-def">' + esc(tr(cv)) + '</p>';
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
      else if (k === 'Escape') closePanel();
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
