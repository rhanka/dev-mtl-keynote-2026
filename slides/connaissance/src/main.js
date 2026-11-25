// Slide wiring: 16:9 stage, dev/mtl header with one segment per chapter, labels with leader lines,
// detail panel, keyboard / clicker / mouse / touch, host API (same contract as the "journee" and "usine"
// slides, plus `sequence` to replace the walk at runtime).
(function () {
  'use strict';
  var W = 1920, H = 1080, ID = 'connaissance', NS = 'slide';
  var TERMS = window.KN_TERMS, SRC = window.KN_SOURCES, EVENTS = window.KN_EVENTS, ABOUT = window.KN_ABOUT, CHAPTERS = window.KN_CHAPTERS, DATA = window.KN_DATA;
  var SC = window.KnScene, META = SC.meta, LABELS = SC.labels;
  var DEFAULT_SEQ = window.KN_SEQUENCE.slice(), VIEWS = Object.keys(META);
  var EV = {}; EVENTS.forEach(function (e) { EV[e.id] = e; });
  var el = function (tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var chapterOf = function (view) { for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].views.indexOf(view) >= 0) return i; return 0; };

  function start(root) {
    var params = new URLSearchParams(location.search);
    var reduced = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || params.get('motion') === 'reduce';
    var S = { lang: 'fr', view: null, panel: null, k: 1, leaving: false };
    var SEQ = DEFAULT_SEQ.slice();
    function term(key, lang) { var t = TERMS[key]; if (!t) return key; if (t.use) t = t[t.use]; return t[lang] != null ? t[lang] : t.en; }
    function T(key) { var s = term(key, S.lang); return s.indexOf('{org}') >= 0 ? s.replace('{org}', term('org', S.lang)) : s; }
    var tr = function (o) { return o == null ? '' : typeof o === 'string' ? o : (o[S.lang] != null ? o[S.lang] : o.en); };

    // ---------- DOM (same skeleton and class names as the journee shell) ----------
    root.classList.add('ss-viewport');
    var stage = el('div', 'ss-stage');
    var surface = el('div', 'ss-surface'); surface.setAttribute('tabindex', '0'); surface.setAttribute('aria-label', 'Interactive scene');
    var canvas = el('canvas', 'ss-canvas'); surface.appendChild(canvas);
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'kn-leaders'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var labels = el('div', 'kn-labels');
    var title = el('button', 'kn-title');
    var badge = el('div', 'kn-badge');
    var header = el('header', 'ss-header');
    var logo = el('button', 'ss-logo', DATA.logo); logo.setAttribute('aria-label', 'First step');
    var nav = el('nav', 'ss-nav'); var langBtn = el('button', 'ss-lang');
    header.appendChild(logo); header.appendChild(nav); header.appendChild(langBtn);
    var panel = el('aside', 'ss-panel'); var panelBody = el('div', 'ss-panel__body'); var panelClose = el('button', 'ss-panel__close', '&times;'); panelClose.setAttribute('aria-label', 'Close');
    panel.appendChild(panelClose); panel.appendChild(panelBody);
    var steps = el('div', 'ss-steps'); var hint = el('div', 'ss-hint'); var fpsBox = el('div', 'ss-fps');
    [surface, svg, labels, title, badge, header, panel, steps, hint, fpsBox].forEach(function (n) { stage.appendChild(n); });
    root.appendChild(stage);

    // ---------- engine ----------
    var E = window.KnEngine.create({ canvas: canvas, reduced: reduced, force2d: params.get('renderer') === '2d', onFrame: updateLeaders, lineWidth: 3.4 });
    SC.build(E);
    if (!E.webgl) hint.classList.add('is-fallback');

    // ---------- header ----------
    var navBtns = [];
    function buildNav() {
      nav.innerHTML = ''; navBtns = [];
      CHAPTERS.forEach(function (c, i) {
        var b = el('button', 'ss-nav__item' + (c.id === 'inf' || c.id === 'fin' ? ' ss-nav__item--inf' : '')); b.textContent = T('nav.' + c.id);
        b.title = T('view.' + c.views[0]) + ' (' + (i + 1) + ')';
        b.addEventListener('click', function () { goChapter(i); });
        navBtns.push(b); nav.appendChild(b);
      });
      langBtn.innerHTML = '<span class="' + (S.lang === 'en' ? 'on' : '') + '">EN</span><span class="' + (S.lang === 'fr' ? 'on' : '') + '">FR</span>';
      langBtn.title = S.lang === 'en' ? 'Passer en français (L)' : 'Switch to English (L)';
    }
    function mark() {
      var m = META[S.view], ci = chapterOf(S.view);
      navBtns.forEach(function (b, i) { b.classList.toggle('is-active', i === ci); b.setAttribute('aria-current', i === ci ? 'true' : 'false'); });
      var chip = m.kind !== 'view' ? '<span class="kn-chip kn-chip--' + m.kind + '">' + esc(T('st.' + m.kind)) + '</span>' : '';
      title.classList.toggle('is-quote', !!m.quote);
      if (m.quote) { var en = S.lang === 'en' ? esc(T('s.fin.en')) : ''; title.innerHTML = '<span class="kn-title__q" lang="fr">« ' + esc(DATA.abstract.question) + ' »</span><span class="kn-title__s">' + en + '</span>' + chip; }
      else title.innerHTML = '<span class="kn-title__t">' + esc(T(m.t)) + '</span><span class="kn-title__s">' + esc(T(m.s)) + '</span>' + chip;
      title.title = T('ui.about') + ' (I)';
      badge.textContent = T('badge'); badge.classList.toggle('is-on', !!m.badge); stage.classList.toggle('has-badge', !!m.badge);
      steps.innerHTML = '';
      SEQ.forEach(function (id, i) { var d = el('button', 'ss-steps__dot' + (id === S.view ? ' is-on' : '')); d.title = (i + 1) + ' / ' + SEQ.length + ' · ' + T('view.' + id); d.addEventListener('click', function () { go(id); }); steps.appendChild(d); });
      var si = SEQ.indexOf(S.view);
      steps.appendChild(el('span', 'ss-steps__n', si >= 0 ? (si + 1) + ' / ' + SEQ.length : '· / ' + SEQ.length));
      hint.textContent = hint.classList.contains('is-on') || E.webgl ? T('ui.hint') : T('ui.nowebgl');
    }

    // ---------- labels and leader lines ----------
    // A label follows a world point at a fixed stage offset (d), or sits at a fixed stage position (fix)
    // with a leader line to its world point when it has one.
    var live = [];
    function buildLabels(fast, late) { // late: the words wait for the end of a long zoom
      Array.prototype.forEach.call(labels.querySelectorAll('.kn-layer'), function (n) { n.classList.add('is-out'); setTimeout(function () { if (n.parentNode) n.parentNode.removeChild(n); }, 260); });
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      late = late && !fast && !reduced; var layer = el('div', 'kn-layer' + (fast ? ' is-fast' : late ? ' is-late' : '')); live = [];
      (LABELS[S.view] || []).forEach(function (l) {
        var cls = (l.cls || 'plain'), n = el(l.ev ? 'button' : 'div', 'kn-label kn-label--' + cls.split(' ').join(' kn-label--'));
        if (l.ev) { var e = EV[l.ev]; n.innerHTML = '<span><b>' + esc(tr(e.day)) + '</b> · ' + esc(tr(e.label)) + '</span>'; n.title = T('ui.what'); n.addEventListener('click', function (ev) { ev.stopPropagation(); openPanel({ type: 'ev', id: l.ev }); }); }
        else if (/legend/.test(cls)) n.innerHTML = T(l.k).split('\n').map(function (s, i) { return '<span class="kn-lg' + (i ? '' : ' kn-lg--hot') + '">' + esc(s) + '</span>'; }).join(''); // first line: the accent ink
        else n.innerHTML = '<span>' + esc((l.pre || '') + (l.raw ? l.k : T(l.k))) + '</span>' + (l.sub ? '<small>' + esc(T(l.sub)) + (l.hot ? ' · <b class="kn-hot">' + esc(T(l.hot)) + '</b>' : '') + '</small>' : '');
        layer.appendChild(n);
        var line = document.createElementNS('http://www.w3.org/2000/svg', 'line'), dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('r', '5'); var acc = /accent/.test(cls);
        line.setAttribute('class', 'kn-lead' + (acc ? ' is-accent' : '')); dot.setAttribute('class', 'kn-dot' + (acc ? ' is-accent' : ''));
        svg.appendChild(line); svg.appendChild(dot);
        live.push({ l: l, n: n, line: line, dot: dot, w: 0, h: 0, free: /task|lane|tag|num|ev|rob/.test(cls) });
      });
      labels.appendChild(layer);
      svg.classList.remove('is-on'); svg.classList.toggle('is-fast', !!fast); svg.classList.toggle('is-late', !!late); void svg.getBoundingClientRect(); svg.classList.add('is-on');
      live.forEach(function (q) { q.w = q.n.offsetWidth; q.h = q.n.offsetHeight; });
    }
    function hide(q) { q.line.style.display = 'none'; q.dot.style.display = 'none'; }
    function updateLeaders() {
      for (var i = 0; i < live.length; i++) {
        var q = live[i], l = q.l, p = l.at ? E.projectW(l.at[0], l.at[1]) : null, cx, cy;
        if (l.fix) { cx = l.fix[0]; cy = l.fix[1]; }
        else {
          if (!p) { q.n.style.visibility = 'hidden'; hide(q); continue; }
          var d = l.d || [0, 0];
          cx = p[0] + d[0] + (d[0] > 24 ? q.w / 2 : d[0] < -24 ? -q.w / 2 : 0); cy = p[1] + d[1] + (d[1] > 24 ? q.h / 2 : d[1] < -24 ? -q.h / 2 : 0);
          if (!q.free) { cx = Math.min(W - 24 - q.w / 2, Math.max(24 + q.w / 2, cx)); cy = Math.min(H - 62 - q.h / 2, Math.max(252 + q.h / 2, cy)); }
        }
        q.n.style.visibility = '';
        q.n.style.transform = 'translate(' + (cx - q.w / 2).toFixed(1) + 'px,' + (cy - q.h / 2).toFixed(1) + 'px)';
        if (!p || q.free || l.noline) { hide(q); continue; }
        var r0 = cx - q.w / 2, r1 = cy - q.h / 2, r2 = cx + q.w / 2, r3 = cy + q.h / 2;
        var ex = Math.min(r2, Math.max(r0, p[0])), ey = Math.min(r3, Math.max(r1, p[1])), dx = p[0] - ex, dy = p[1] - ey, dd = Math.sqrt(dx * dx + dy * dy);
        if (dd < 12) { hide(q); continue; }
        q.line.style.display = ''; q.dot.style.display = l.nodot ? 'none' : '';
        q.line.setAttribute('x1', ex.toFixed(1)); q.line.setAttribute('y1', ey.toFixed(1)); q.line.setAttribute('x2', (p[0] - dx / dd * 5).toFixed(1)); q.line.setAttribute('y2', (p[1] - dy / dd * 5).toFixed(1));
        q.dot.setAttribute('cx', p[0].toFixed(1)); q.dot.setAttribute('cy', p[1].toFixed(1));
      }
      if (fpsBox.classList.contains('is-on')) fpsBox.textContent = E.fps + ' fps · ' + E.rendererName;
    }

    // ---------- navigation ----------
    // Leaving: every word fades and the scene returns to the bare sign, which stays still (handover frame).
    function leave() {
      if (!S.leaving) { S.leaving = true; stage.classList.add('is-leaving'); closePanel(); var st = SC.states('exit'); E.setTargets(st.parts, st.cam, 1100); postState(); }
      edge('next');
    }
    function go(id, instant, intro) {
      if (!META[id]) return false;
      var changed = id !== S.view || S.leaving, sameCam = S.view && !S.leaving && SC.cams[S.view] === SC.cams[id], from = S.leaving ? null : S.view; S.view = id;
      if (S.leaving) { S.leaving = false; stage.classList.remove('is-leaving'); }
      var st = SC.states(id, from);
      if (intro && !reduced) { var f = SC.states('flat'); E.setTargets(f.parts, f.cam, 0); E.setTargets(st.parts, st.cam, 1900); } // the sign grows out of the usine exit line
      else E.setTargets(st.parts, st.cam, instant ? 0 : st.dur || 1500, null, !!st.dur);
      mark(); buildLabels(sameCam, !instant && st.late); // same framing: the words swap at once instead of waiting for the camera
      if (S.panel && S.panel.type === 'view') openPanel({ type: 'view' });
      if (changed) { writeHash(); postState(); }
      return true;
    }
    function goChapter(i) { var c = CHAPTERS[i]; if (!c) return; var k = c.views.indexOf(S.view); go(c.views[k >= 0 && !S.leaving ? (k + 1) % c.views.length : 0]); }
    function pos() { // position in the walk; a view outside the walk sits between the two steps that surround it in the default order
      var i = SEQ.indexOf(S.view); if (i >= 0) return i;
      var me = VIEWS.indexOf(S.view), best = -1;
      SEQ.forEach(function (id, j) { if (VIEWS.indexOf(id) < me) best = Math.max(best, j); });
      return best + 0.5;
    }
    function next() { var n = Math.floor(pos()) + 1; if (S.leaving || n >= SEQ.length) { leave(); return; } go(SEQ[n]); }
    function prev() { if (S.leaving) { go(S.view); return; } var n = Math.ceil(pos()) - 1; if (n < 0) { edge('prev'); return; } go(SEQ[n]); }
    function edge(dir) { steps.classList.remove('is-edge'); void steps.offsetWidth; steps.classList.add('is-edge'); post({ type: 'edge', direction: dir }); }
    function setLang(l) { if (l !== 'en' && l !== 'fr') return; S.lang = l; document.documentElement.lang = l; buildNav(); mark(); buildLabels(); if (S.panel) openPanel(S.panel); writeHash(); E.kick(); postState(); }
    // Replace the walk: any subset in any order; unknown ids are ignored; an empty list restores the default.
    function setSequence(ids) {
      var out = []; (Array.isArray(ids) ? ids : []).forEach(function (id) { id = String(id); if (META[id] && out.indexOf(id) < 0) out.push(id); });
      SEQ = out.length ? out : DEFAULT_SEQ.slice(); mark(); postState(); return SEQ.slice();
    }

    // ---------- panel ----------
    function st(status) { var k = status.replace(' ', ''); return '<span class="kn-st kn-st--' + k + '">' + esc(T('ss.' + k)) + '</span>'; }
    function srcList(ids) {
      if (!ids || !ids.length) return '';
      return '<h4>' + esc(T('ui.sources')) + '</h4><ul class="kn-src">' + ids.map(function (id) { var s = SRC[id]; return '<li>' + st(s.status) + ' ' + esc(s.label) + (s.quote ? ' <q>' + esc(s.quote) + '</q>' : '') + ' <a href="' + esc(s.url) + '" target="_blank" rel="noopener">' + esc(s.url.replace(/^https?:\/\/(www\.)?/, '')) + '</a></li>'; }).join('') + '</ul>';
    }
    function evButtons() { return '<div class="kn-evrow">' + EVENTS.map(function (e) { return '<button class="kn-evbtn" data-ev="' + e.id + '"><b>' + esc(tr(e.day)) + '</b>' + esc(tr(e.label)) + '</button>'; }).join('') + '</div>'; }
    function openPanel(what) {
      S.panel = what; var h = '';
      if (what.type === 'ev') {
        var e = EV[what.id];
        h += '<p class="kn-eyebrow">' + esc(tr(e.day)) + ' 2026</p><h2>' + esc(tr(e.label)) + '</h2>';
        h += '<h4>' + esc(T('ui.what')) + '</h4><p class="kn-def">' + esc(tr(e.what)) + '</p>';
        h += '<h4>' + esc(T('ui.effect')) + ' <span class="kn-st kn-st--' + e.effect.kind + '">' + esc(T('ef.' + e.effect.kind)) + '</span></h4><p class="kn-def">' + esc(tr(e.effect)) + '</p>';
        if (e.interp) h += '<h4>' + esc(T('ui.interp')) + '</h4><ul class="kn-list">' + e.interp.map(function (x) { return '<li>' + esc(tr(x)) + '</li>'; }).join('') + '</ul>';
        h += srcList(e.sources) + '<p><button class="kn-evbtn" data-all="1">' + esc(T('ui.all')) + '</button></p>';
      } else if (what.type === 'events') {
        h += '<p class="kn-eyebrow">2026</p><h2>' + esc(T('ui.events')) + '</h2>' + evButtons();
        h += '<h4>' + esc(T('ui.notfound')) + '</h4><ul class="kn-list">' + window.KN_NOTFOUND.map(function (x) { return '<li>' + esc(tr(x)) + '</li>'; }).join('') + '</ul>';
      } else if (what.type === 'abstract') {
        var sen = esc(DATA.abstract.sentence), q = esc(DATA.abstract.question);
        h += '<p class="kn-eyebrow">dev-mtl.ca · Keynote · 8:30</p><h2>' + esc(T('ui.abstract')) + '</h2><blockquote lang="fr">' + sen.replace(q, '<mark>' + q + '</mark>') + '<cite>F. Antoine, dev-mtl.ca</cite></blockquote><p class="kn-note">' + esc(DATA.abstract.title) + '</p>';
      } else {
        var a = ABOUT[S.view], m = META[S.view];
        h += '<p class="kn-eyebrow">' + esc(T('ui.about')) + (a.kind !== 'view' ? ' · ' + esc(T('st.' + a.kind)) : '') + '</p><h2>' + esc(m.quote ? T('view.fin') : T(m.t)) + '</h2><p class="kn-def">' + esc(tr(a)) + '</p>';
        if (m.badge) h += '<p class="kn-def"><b>' + esc(T('badge')) + '</b></p>';
        if (S.view === 'y26') h += '<h4>' + esc(T('ui.events')) + '</h4>' + evButtons();
        h += srcList(a.sources);
      }
      panelBody.innerHTML = h; panelBody.scrollTop = 0;
      Array.prototype.forEach.call(panelBody.querySelectorAll('[data-ev]'), function (b) { b.addEventListener('click', function () { openPanel({ type: 'ev', id: b.dataset.ev }); }); });
      Array.prototype.forEach.call(panelBody.querySelectorAll('[data-all]'), function (b) { b.addEventListener('click', function () { openPanel({ type: 'events' }); }); });
      panel.classList.add('is-open'); stage.classList.add('has-panel');
    }
    function closePanel() { S.panel = null; panel.classList.remove('is-open'); stage.classList.remove('has-panel'); }
    function toggle(type) { if (S.panel && S.panel.type === type) closePanel(); else openPanel({ type: type }); }
    panelClose.addEventListener('click', closePanel);
    title.addEventListener('click', function () { toggle('view'); });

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
      else if (k >= '1' && k <= '8') goChapter(+k - 1);
      else if (k === 'l' || k === 'L') setLang(S.lang === 'en' ? 'fr' : 'en');
      else if (k === 'i' || k === 'I') toggle('view');
      else if (k === 'e' || k === 'E') toggle('events');
      else if (k === 'a' || k === 'A') toggle('abstract');
      else if (k === 'p' || k === 'P') { fpsBox.classList.toggle('is-on'); E.kick(); }
      else if (k === 'h' || k === 'H' || k === '?') { hint.classList.toggle('is-on'); mark(); }
      else if (k === 'Escape') closePanel();
    }
    window.addEventListener('keydown', onKey);
    langBtn.addEventListener('click', function () { setLang(S.lang === 'en' ? 'fr' : 'en'); });
    logo.addEventListener('click', function () { go(SEQ[0]); });
    // click / tap on the drawing = next; horizontal swipe = next / previous
    var down = null;
    surface.addEventListener('pointerdown', function (ev) { down = { x: ev.clientX, y: ev.clientY }; });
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
    function viewLabels() { var o = {}; VIEWS.forEach(function (id) { o[id] = { en: term('view.' + id, 'en'), fr: term('view.' + id, 'fr') }; }); return o; }
    function stateMsg(type) { var i = SEQ.indexOf(S.view); return { type: type, view: S.view, leaving: !!S.leaving, step: i, steps: SEQ.length, chapter: CHAPTERS[chapterOf(S.view)].id, lang: S.lang }; }
    function post(m) { m.source = NS; m.slide = ID; try { if (window.parent && window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } if (window.__knLog) window.__knLog.push(m); }
    var booted = false; // nothing is posted before `ready`
    function postState() { if (booted) post(stateMsg('state')); }
    function readyMsg() { var r = stateMsg('ready'); r.views = VIEWS.slice(); r.sequence = SEQ.slice(); r.defaultSequence = DEFAULT_SEQ.slice(); r.labels = viewLabels(); r.chapters = CHAPTERS.map(function (c) { return { id: c.id, views: c.views.slice(), en: term('nav.' + c.id, 'en'), fr: term('nav.' + c.id, 'fr') }; }); return r; }
    function onMsg(ev) {
      var m = ev.data; if (!m || typeof m !== 'object' || (m.slide && m.slide !== ID) || m.source === NS) return;
      if (m.type === 'next') next(); else if (m.type === 'prev') prev();
      else if (m.type === 'goto') { if (m.view != null) go(String(m.view)); else if (typeof m.step === 'number' && SEQ[m.step]) go(SEQ[m.step]); }
      else if (m.type === 'enter') { closePanel(); if (m.from === 'end') go(SEQ[SEQ.length - 1], true); else go(SEQ[0], true, true); postState(); }
      else if (m.type === 'sequence') setSequence(m.views);
      else if (m.type === 'lang') setLang(m.lang);
      else if (m.type === 'pause') E.pause(); else if (m.type === 'resume') E.resume();
      else if (m.type === 'state') postState();
      else if (m.type === 'ready') post(readyMsg());
    }
    window.addEventListener('message', onMsg);
    var hashLock = false;
    function writeHash() { var h = '#view=' + S.view + (S.lang !== 'fr' ? '&lang=' + S.lang : ''); if (location.hash !== h) { hashLock = true; try { history.replaceState(null, '', h); } catch (e) { /* file:// in some hosts */ } hashLock = false; } }
    function readHash() { var h = new URLSearchParams(location.hash.replace(/^#/, '')), o = {}; if (h.get('lang')) o.lang = h.get('lang'); if (h.get('view') && META[h.get('view')]) o.view = h.get('view'); else if (h.get('step') && SEQ[+h.get('step') - 1]) o.view = SEQ[+h.get('step') - 1]; return o; }
    window.addEventListener('hashchange', function () { if (hashLock) return; var o = readHash(); if (o.lang && o.lang !== S.lang) setLang(o.lang); if (o.view && o.view !== S.view) go(o.view); });
    document.addEventListener('visibilitychange', function () { if (document.hidden) E.pause(); else E.resume(); });
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { if (en[0].isIntersecting) { if (!document.hidden) E.resume(); } else E.pause(); }).observe(root);

    // ---------- boot ----------
    var seqParam = params.get('seq');
    if (seqParam) SEQ = (window.KN_WALKS[seqParam] || seqParam.split(',')).filter(function (id, i, a) { return META[id] && a.indexOf(id) === i; });
    if (!SEQ.length) SEQ = DEFAULT_SEQ.slice();
    var init = readHash(); if (init.lang === 'en' || (!init.lang && params.get('lang') === 'en')) S.lang = 'en';
    document.documentElement.lang = S.lang;
    buildNav(); fit();
    if (params.get('fps')) fpsBox.classList.add('is-on');
    if (init.view) go(init.view, true); else go(SEQ[0], true, true);
    var api = { go: go, next: next, prev: prev, goChapter: goChapter, setLang: setLang, setSequence: setSequence, pause: E.pause, resume: E.resume, openPanel: openPanel, closePanel: closePanel,
      state: function () { return stateMsg('state'); }, stats: function () { return { fps: E.fps, renderer: E.rendererName, webgl: E.webgl, software: E.software, frames: E.drawn, busy: E.busy(), paused: E.isPaused(), reduced: reduced, processes: E.count.processes }; },
      engine: E, views: VIEWS.slice(), sequence: function () { return SEQ.slice(); }, dispose: function () { window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMsg); E.dispose(); } };
    window.ConnaissanceSlide = api;
    booted = true; post(readyMsg());
    return api;
  }
  window.KnMain = { start: start };
})();
