// Deck player: plays self-contained slides (iframes) in an order the presenter can rearrange, chapter by chapter.
// It draws the one header of the deck (sections in running order, the open one unfolded into its slide's entries)
// and the transition between two slides (the ink line). The slides' own headers are hidden through deck/bridge.js.
// Contract with a slide (postMessage): in  next | prev | goto | enter | sequence | lang | pause | resume
//                                      out ready | state | edge
// Modules hosted in the page (presenter/, cinematic/) use window.Deck: state, items, next, prev, go, on, transitionMs.
// Bridge (deck/bridge.js, inlined in every published slide): in  chrome | tool | nav | mode     out bridge | header | key | pointer
(function () {
  'use strict';
  var D = window.DECK, CAT = window.DECK_CATALOG || {}, KEY = 'kd-deck-v1';
  var stage = document.getElementById('stage'), panel = document.getElementById('panel'), pos = document.getElementById('pos');
  var $ = function (id) { return document.getElementById(id); };
  var hd = $('hd'), navEl = $('nav'), toolsEl = $('tools'), menu = $('menu'), tr = $('tr'), board = tr.firstElementChild, viewEl = $('view');
  var ids = D.order.filter(function (s) { return D.slides[s] && CAT[s]; });
  var still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  // ---------- running order ----------
  // The default walk first, then the views outside it (listed, disabled).
  function chapters(s) { return CAT[s].sequence.concat(CAT[s].views.filter(function (v) { return CAT[s].sequence.indexOf(v) < 0; })); }
  function defaults() {
    if (Array.isArray(D.items)) return clean(D.items);
    var out = []; ids.forEach(function (s) { chapters(s).forEach(function (v) { out.push({ s: s, v: v, on: CAT[s].sequence.indexOf(v) >= 0 }); }); }); return out;
  }
  // Drops unknown chapters and adds the new ones (chapters that did not exist when the order was saved) as disabled.
  function clean(list) {
    var seen = {}, out = [];
    (list || []).forEach(function (it) { if (it && CAT[it.s] && CAT[it.s].views.indexOf(it.v) >= 0 && !seen[it.s + '/' + it.v]) { seen[it.s + '/' + it.v] = 1; out.push({ s: it.s, v: it.v, on: it.on !== false }); } });
    ids.forEach(function (s) { chapters(s).forEach(function (v) { if (!seen[s + '/' + v]) { var at = -1; out.forEach(function (o, i) { if (o.s === s) at = i; }); out.splice(at < 0 ? out.length : at + 1, 0, { s: s, v: v, on: false }); seen[s + '/' + v] = 1; } }); });
    return out;
  }
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(saved)); return true; } catch (e) { return false; } }
  var saved = load(); saved.variants = saved.variants || {}; saved.current = saved.current || '';
  if ('lang' in saved || 'mode' in saved || 'auto' in saved || 'autoplay' in saved || 'playing' in saved) {
    delete saved.lang; delete saved.mode; delete saved.auto; delete saved.autoplay; delete saved.playing;
    store();
  }
  // Saved variants are kept per active scenario (base scenario stays at top level for compatibility).
  function slot() {
    var sc = window.PRESENTER_SCENARIO, n = (sc && sc.name) || 'full-track', base = (sc && sc.base) || 'full-track';
    if (n === base) return saved;
    saved.scenarios = saved.scenarios || {};
    var sl = saved.scenarios[n] || (saved.scenarios[n] = {});
    sl.variants = sl.variants || {}; sl.current = sl.current || '';
    return sl;
  }
  function U() { return '#' + location.hash.replace(/^#/, '') + '&' + location.search.replace(/^\?/, ''); } // URL parameters: query string (no #) and, for old links, the hash
  function fromHash() { var m = /[?#&]deck=([^&]+)/.exec(U()); if (!m) return null; try { return decode(decodeURIComponent(m[1])); } catch (e) { return null; } }
  // Compact form for links: bio:1994,2002;usine:y22,-y25  ("-" = disabled)
  function encode(list) { return runs(list, true).map(function (r) { return r.s + ':' + r.items.map(function (it) { return (it.on ? '' : '-') + it.v; }).join(','); }).join(';'); }
  function decode(txt) { var out = []; txt.split(';').forEach(function (p) { var i = p.indexOf(':'), s = p.slice(0, i); p.slice(i + 1).split(',').forEach(function (v) { out.push({ s: s, v: v.replace(/^-/, ''), on: v[0] !== '-' }); }); }); return clean(out); }
  function runs(list, all) { var out = []; list.forEach(function (it, i) { if (!all && !it.on) return; var r = out[out.length - 1]; if (!r || r.s !== it.s) { r = { s: it.s, items: [], at: [] }; out.push(r); } r.items.push(it); r.at.push(i); }); return out; }
  // ?scenario=<name> (presenter/scenario.js, loaded before this file): the published order without the chapters that scenario leaves
  // out (drop) and without the slides it hides (hidden: slide ids like "usine", or chapter ids like "usine/y22"). They are off in the
  // running order, so everything that follows it skips them: next / prev, keys, swipe, header, presenter, autoplay, sync roles, chrono.
  function scenarioItems() {
    var sc = window.PRESENTER_SCENARIO, drop = (sc && sc.drop) || [], hid = (sc && sc.hidden) || []; if (!drop.length && !hid.length) return null;
    return defaults().map(function (x) { var k = x.s + '/' + x.v; return { s: x.s, v: x.v, on: x.on && drop.indexOf(k) < 0 && hid.indexOf(k) < 0 && hid.indexOf(x.s) < 0 }; });
  }
  function publishedItems() { return scenarioItems() || defaults(); }
  function savedItems() { var sl = slot(); return sl.current && sl.variants[sl.current] ? clean(sl.variants[sl.current]) : null; }
  var items = fromHash() || savedItems() || publishedItems();
  var RUNS = runs(items), cur = 0, view = null;
  // Default language is always French unless ?lang= is explicitly in the URL (never browser locale or previous session localStorage).
  var lang = (/[?#&]lang=(fr|en)/.exec(U()) || [])[1] || D.lang || 'fr';

  // ---------- events ----------
  // For the modules hosted in the deck page (presenter, cinematic): Deck.on(fn) -> fn(ev), returns a function that unsubscribes.
  //   { type: 'nav', slide, view, by }        every change of slide or view; by: 'api' (Deck.next / prev / go), 'user' (header,
  //                                           keys, clicker, bar, organiser, a key or a click inside the slide), 'slide' (it moved by itself)
  //   { type: 'transition', phase: 'start', from, to, ms } then { ..., phase: 'end' }      ms: its expected length
  //   { type: 'pointer', slide }              a press inside the slide      { type: 'order' }      { type: 'lang', lang }
  //   { type: 'pause', paused }               the deck's own pause (without the presenter)
  var subs = [], who = { by: 'api', until: 1e12 }, lastNav = '';
  function emit(ev) { subs.slice().forEach(function (fn) { try { fn(ev); } catch (e) { setTimeout(function () { throw e; }, 0); } }); }
  function by(b) { who = { by: b, until: performance.now() + 1500 }; } // a slide answers within that time
  function emitNav() { var r = RUNS[cur]; if (!r) return; var k = r.s + '/' + view; if (k === lastNav) return; lastNav = k; emit({ type: 'nav', slide: r.s, view: view, by: performance.now() < who.until ? who.by : 'slide' }); }

  // ---------- slides ----------
  var frames = {}; // slide id -> { el, ready, queue, hdr, onReady, onState }
  var shown = null; // the slide on screen
  function frame(s) {
    var f = frames[s]; if (f) return f;
    f = frames[s] = { el: document.createElement('iframe'), ready: false, queue: [], hdr: null };
    f.el.title = D.slides[s].title; f.el.allow = 'fullscreen; autoplay'; f.el.src = D.slides[s].file; f.el.setAttribute('aria-hidden', 'true');
    f.el.addEventListener('load', function () { if (typeof hookFrameTap === 'function') hookFrameTap(f.el); });
    viewEl.appendChild(f.el); return f;
  }
  function raw(f, m) { try { f.el.contentWindow.postMessage(m, '*'); } catch (e) { /* frame gone */ } }
  function send(s, m) { var f = frame(s); m.slide = s; if (f.ready) raw(f, m); else f.queue.push(m); }
  function views(r) { return r.items.map(function (it) { return it.v; }); }
  // Calls back once slide `s` has drawn what it was last asked for: its next `state` message plus two frames, or a short
  // delay (a slide that is still loading: once it is ready). Returns a function that calls the wait off.
  function painted(s, cb) {
    var f = frame(s), me = { done: false, t: 0 };
    function end(run) { if (me.done) return; me.done = true; clearTimeout(me.t); if (f.waiter === me) f.waiter = f.onState = f.onReady = null; if (run) cb(); }
    function arm() { f.onReady = null; clearTimeout(me.t); me.t = setTimeout(function () { end(true); }, 180); f.onState = function () { f.onState = null; clearTimeout(me.t); me.t = setTimeout(function () { end(true); }, 34); }; }
    f.waiter = me; f.onState = f.onReady = null;
    if (f.ready) arm(); else { f.onReady = arm; me.t = setTimeout(function () { end(true); }, 9000); }
    return function () { end(false); };
  }
  // The swap itself, without any motion: slide of run `r` on screen, every other slide paused.
  function activate(r, from, at, settle) {
    var vs = views(r), f = frame(r.s), sk = vs.join(',');
    if (f.seqKey !== sk) { f.seqKey = sk; send(r.s, { type: 'sequence', views: vs }); }
    if (at && CAT[r.s].views.indexOf(at) >= 0) send(r.s, settle ? { type: 'goto', view: at, settle: true } : { type: 'goto', view: at });
    else send(r.s, { type: 'enter', from: from === 'end' ? 'end' : 'start', paused: paused && !playable() });
    send(r.s, { type: 'resume' });
    Object.keys(frames).forEach(function (s) { var on = s === r.s; frames[s].el.classList.toggle('on', on); frames[s].el.setAttribute('aria-hidden', on ? 'false' : 'true'); if (!on) send(s, { type: 'pause' }); });
    shown = r.s; applyPause(); drawTools(); preload();
  }
  // The keyboard goes to the slide on screen, unless someone is tabbing through the header or a panel/modal is open.
  var kbd = false, homeModal = null, helpModal = null;
  function modalOpen() { return !!((homeModal && !homeModal.hidden) || (helpModal && !helpModal.hidden)); }
  function focusSlide() {
    var a = document.activeElement; if (!shown || !panel.hidden || !menu.hidden || modalOpen() || (kbd && a && hd.contains(a))) return;
    if (paused && !playable()) { if (!(a && hd.contains(a))) try { stage.focus({ preventScroll: true }); } catch (e) { /* ignore */ } return; } // paused: the deck steps, the keys stay here
    try { frames[shown].el.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  // Loads the other slides one at a time while the current one plays: neighbours first.
  var preT = 0;
  function preload() {
    clearTimeout(preT); preT = setTimeout(function () {
      if (T || Object.keys(frames).some(function (s) { return !frames[s].ready; })) return;
      var want = [cur + 1, cur - 1].concat(RUNS.map(function (_, k) { return k; })).map(function (k) { return RUNS[k] && RUNS[k].s; }).filter(function (s) { return s && !frames[s]; });
      if (want.length) frame(want[0]);
    }, 500);
  }
  // Goes to run `i`. `from`: 'start' | 'end'; `at`: a view of that slide; `o.edge`: the slide asked for it ('next' | 'prev').
  function show(i, from, at, o) {
    if (!RUNS.length) return; o = o || {};
    if (!o.api && !o.edge) by('user');
    if (T) stop(T, true);
    i = Math.max(0, Math.min(RUNS.length - 1, i));
    var was = cur, r = RUNS[i], vs = views(r), out = shown;
    cur = i; view = at || vs[from === 'end' ? vs.length - 1 : 0]; closeMenu(); drawTools(); label();
    if (out && out !== r.s && frames[out]) return transit(out, r, from, at, o, was);
    activate(r, from, at, !!o.settle);
    if (!frames[r.s].ready) wait(r); else setTimeout(focusSlide, 50);
  }
  window.addEventListener('message', function (ev) {
    var m = ev.data; if (!m || m.source !== 'slide') return;
    var s = Object.keys(frames).filter(function (k) { return frames[k].el.contentWindow === ev.source; })[0]; if (!s) return;
    var f = frames[s], hello = { slide: s, type: 'chrome', header: false, space: true, api: D.slides[s].api || '' }; // Space is the deck's play / pause, also inside a slide
    if (m.type === 'bridge') return raw(f, hello);
    if (m.type === 'ready') {
      f.ready = true; raw(f, hello); raw(f, { slide: s, type: 'lang', lang: lang }); f.queue.splice(0).forEach(function (q) { raw(f, q); });
      if (!RUNS[cur] || RUNS[cur].s !== s) raw(f, { slide: s, type: 'pause' });
      if (f.onReady) f.onReady(); preload(); return;
    }
    if (m.type === 'header') { f.hdr = m; drawTools(); return; }
    if (m.type === 'key') return slideKey(s, m);
    if (m.type === 'pointer') { by('user'); emit({ type: 'pointer', slide: s }); return; }
    if (m.type === 'state') { if (m.playing != null && (!f.st || f.st.playing !== m.playing)) { f.st = { playing: !!m.playing }; if (s === shown) drawPlay(); } if (f.onState) f.onState(); }
    // The slide that is leaving by itself: a second "next" cuts its exit short.
    if (T && T.out === s) { if (m.type === 'edge' && m.direction === 'next' && T.phase === 'exit') T.skip(); return; }
    if (!RUNS[cur] || RUNS[cur].s !== s || (T && !T.swapped)) return;
    if (m.type === 'state' && m.view != null) { view = String(m.view); label(); }
    if (m.type === 'edge') { var n = cur + (m.direction === 'next' ? 1 : -1); if (n >= 0 && n < RUNS.length) show(n, m.direction === 'next' ? 'start' : 'end', null, { edge: m.direction }); }
  });
  function lab(it) { var l = (CAT[it.s].labels || {})[it.v]; return l ? (typeof l === 'string' ? l : l[lang] || l.fr || l.en || it.v) : it.v; }
  function flat() { var r = RUNS[cur]; if (!r) return -1; var k = r.items.findIndex(function (it) { return it.v === view; }); return k < 0 ? -1 : r.at[k]; }
  function label() {
    var on = items.filter(function (x) { return x.on; }), i = flat(), n = i < 0 ? -1 : on.indexOf(items[i]);
    document.body.classList.toggle('dk-agenda', !!(RUNS[cur] && RUNS[cur].s === 'journee' && view === 'agenda'));
    pos.textContent = (n < 0 ? '·' : n + 1) + ' / ' + on.length; $('pos').title = i < 0 ? '' : lab(items[i]);
    Array.prototype.forEach.call(panel.querySelectorAll('.it'), function (e) { e.classList.toggle('cur', +e.dataset.i === i); });
    drawHeader(); emitNav(); progress(); wipAt(); if (typeof writeHash === 'function') writeHash();
  }

  // ---------- transition between two slides ----------
  // One format: the ink line. The outgoing slide folds onto it, the name of the section is written on it, the incoming
  // slide unfolds from it. Two neighbours that share a picture (deck-data.js: `exit` of one = `entry` of the next) hand
  // over by themselves instead: the deck only waits for the exit and cuts. Pressing again skips what is left.
  var T = null; // { out, inn, phase: 'exit' | 'fold' | 'hold' | 'unfold' | 'wait', swapped, skip }
  var SLOW = +(/[?#&]slow=([\d.]+)/.exec(U()) || [])[1] || 1; // #slow=4 plays the transitions four times slower (to look at them)
  var FOLD = 280 * SLOW, HOLD = 360 * SLOW, UNFOLD = 400 * SLOW; // 1.04 s in all
  function geo() { var w = stage.clientWidth || 1, h = stage.clientHeight || 1, k = Math.min(w / 1920, h / 1080); return { w: w, h: h, k: k, x: (w - 1920 * k) / 2, y: (h - 1080 * k) / 2 }; }
  function hinge(on, r, state) {
    tr.className = on ? 'on' + (state ? ' ' + state : '') : '';
    if (!on || !r) return;
    var x = secs[openAt]; // the section of the menu the deck is going to (the header is drawn before the transition starts)
    tr.querySelector('b').textContent = x ? x.b.querySelector('.lf').textContent : secName(r.s);
    tr.querySelector('small').textContent = x ? (openAt + 1) + ' / ' + secs.length : '';
  }
  function anim(t, el, frames_, opt) { opt.fill = 'both'; var a = el.animate(frames_, opt); t.anims.push(a); return a; }
  function clearFx(s) { var f = frames[s]; if (f) { f.el.style.opacity = ''; f.el.style.transformOrigin = ''; f.el.classList.remove('keep'); } }
  function stop(t, superseded) {
    if (t.dead) return; t.dead = true; clearTimeout(t.timer); if (t.cancelPaint) t.cancelPaint();
    t.anims.forEach(function (a) { try { a.cancel(); } catch (e) { /* ignore */ } });
    clearFx(t.out); clearFx(t.inn); hinge(false); if (T === t) T = null;
    if (t.told) emit({ type: 'transition', phase: 'end', from: t.out, to: t.inn });
    if (superseded) return;
    if (!t.swapped) activate(t.r, t.from, t.at, !!t.settle);
    if (!frames[t.inn].ready && t.phase !== 'wait') wait(t.r); else { focusSlide(); preload(); }
  }
  // Nothing to show yet (the slide is still loading): the line and the name of the section, then a cut.
  function wait(r) {
    var t = T = { out: null, inn: r.s, r: r, anims: [], swapped: true, phase: 'wait', skip: function () {} };
    frames[r.s].el.style.opacity = '0'; hinge(true, r, 'still wait');
    t.cancelPaint = painted(r.s, function () { if (!t.dead) stop(t); });
  }
  function transit(out, r, from, at, o, was) {
    var a = D.slides[out] || {}, b = D.slides[r.s] || {}, A = frames[out], B = frame(r.s), g = geo();
    var rev = o.edge === 'prev' || (o.edge !== 'next' && RUNS.indexOf(r) < was); // going back: the line is drawn from the right
    var own = o.edge === 'next' && !at && a.exit && a.exit === b.entry && views(r)[0] === CAT[r.s].sequence[0]; // the two slides share a picture
    var t = T = { out: out, inn: r.s, r: r, from: from, at: at, settle: !!o.settle, anims: [], swapped: false, phase: '', was: was };
    var a0 = document.activeElement; if (!(a0 && (hd.contains(a0) || panel.contains(a0)))) try { stage.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    if (still.matches) return stop(t);
    t.told = true; emit({ type: 'transition', phase: 'start', from: out, to: r.s, ms: own ? (a.exitMs || 0) + (b.entryOwn ? 80 : 60 + UNFOLD * .65) : FOLD + HOLD + UNFOLD });
    A.el.style.transformOrigin = B.el.style.transformOrigin = '50% ' + (g.y + 600 * g.k) + 'px';
    function swap() {
      if (t.dead) return; t.phase = 'hold'; var t0 = performance.now();
      B.el.style.opacity = '0'; activate(r, from, at, !!t.settle); t.swapped = true;
      t.timer = setTimeout(function () { if (!t.dead && t.phase === 'hold') tr.classList.add('wait'); }, 700);
      t.cancelPaint = painted(r.s, function () {
        if (t.dead) return; clearTimeout(t.timer);
        t.timer = setTimeout(unfold, own ? 0 : Math.max(0, HOLD - (performance.now() - t0)));
      });
    }
    function unfold() {
      if (t.dead) return; t.phase = 'unfold'; tr.classList.remove('wait'); B.el.style.opacity = '';
      anim(t, B.el, [{ transform: 'scaleY(.012)', opacity: 0 }, { transform: 'scaleY(.3)', opacity: 1, offset: .3 }, { transform: 'scaleY(1)', opacity: 1 }], { duration: own ? UNFOLD * .65 : UNFOLD, easing: 'cubic-bezier(.16,1,.3,1)' }).onfinish = function () { stop(t); };
      anim(t, tr.querySelector('.ttl'), [{ opacity: 1 }, { opacity: 0 }], { duration: 170 * SLOW, easing: 'ease-in' });
      [tr.querySelector('.ink'), tr.querySelector('.dot')].forEach(function (e) { anim(t, e, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 * SLOW, delay: 150 * SLOW, easing: 'ease-out' }); });
    }
    if (own) { // the outgoing slide plays its own exit, down to the picture the incoming one starts from
      t.phase = 'exit';
      var handover = function () {
        clearTimeout(t.timer);
        if (!b.entryOwn) { hinge(true, r, 'bare'); return swap(); } // the incoming slide does not animate by itself: it unfolds from the line
        t.phase = 'hold'; A.el.classList.add('keep'); B.el.style.opacity = '0'; activate(r, from, at, !!t.settle); t.swapped = true; // cut, once the incoming slide has drawn that picture
        t.cancelPaint = painted(r.s, function () { stop(t); });
      };
      t.skip = function () { if (t.phase === 'exit') handover(); else stop(t); };
      t.timer = setTimeout(handover, a.exitMs || 0);
      return;
    }
    t.skip = function () { stop(t); };
    t.phase = 'fold'; hinge(true, r);
    var ink = tr.querySelector('.ink'), dot = tr.querySelector('.dot'), ease = 'cubic-bezier(.3,0,.2,1)';
    ink.style.transformOrigin = rev ? '100% 50%' : '0 50%';
    anim(t, A.el, [{ transform: 'scaleY(1)', opacity: 1 }, { transform: 'scaleY(.3)', opacity: 1, offset: .62 }, { transform: 'scaleY(.012)', opacity: 0 }], { duration: FOLD, easing: 'cubic-bezier(.5,0,.85,.45)' });
    anim(t, ink, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: FOLD * 1.15, easing: ease });
    anim(t, dot, [{ transform: 'translateX(' + (rev ? 1780 : 0) + 'px)' }, { transform: 'translateX(' + (rev ? 0 : 1780) + 'px)' }], { duration: FOLD * 1.15, easing: ease });
    anim(t, tr.querySelector('.ttl b'), [{ transform: 'translateY(105%)' }, { transform: 'translateY(0)' }], { duration: 280 * SLOW, delay: 190 * SLOW, easing: 'cubic-bezier(.16,1,.3,1)' });
    anim(t, tr.querySelector('.ttl small'), [{ opacity: 0 }, { opacity: 1 }], { duration: 200 * SLOW, delay: 270 * SLOW, easing: 'ease-out' });
    t.timer = setTimeout(swap, FOLD);
  }
  // "Previous" while a slide plays its own exit: the slide comes back to its last step, so does the deck.
  function back(t) { var k = t.was, r = RUNS[k], vs; stop(t, true); if (!r) return; vs = views(r); cur = k; view = vs[vs.length - 1]; drawTools(); label(); focusSlide(); }

  // ---------- header ----------
  function tx(o) { return !o ? '' : typeof o === 'string' ? o : o[lang] || o.fr || o.en || ''; }
  // A slide cut in two by the organiser shows twice in the header: the second part says so.
  function suffix(n) { return n < 2 ? '' : ' (' + (lang === 'en' ? 'cont.' : 'suite') + (n > 2 ? ' ' + (n - 1) : '') + ')'; }
  function entries(s) { // the header entries of a slide, as its own header lists them (catalog), else one per chapter
    var t = (D.slides[s] || {}).tabs; if (t) { var o = {}; return { list: t.map(function (x, i) { x.views.forEach(function (v) { o[v] = i; }); return { label: tx(x), title: x.views.map(function (v) { return lab({ s: s, v: v }); }).join(' / ') }; }), of: o }; }
    var c = CAT[s]; if (c.nav && c.navOf) return { list: c.nav.map(function (n) { return { label: n[lang] || n.fr || n.en, title: n['t' + lang] || '' }; }), of: c.navOf };
    var of = {}; return { list: c.views.map(function (v, i) { of[v] = i; var l = lab({ s: s, v: v }); return { label: l.split(' · ')[0].slice(0, 22), title: l }; }), of: of };
  }
  // The section of the menu a chapter belongs to: its slide, unless deck-data.js says otherwise (`section` on the slide,
  // or `sections: { view: id }` for single views). Consecutive chapters of one section make one entry of the first
  // level, even across two slides: "Qui je suis" = the last view of the opening slide + the years of the bio.
  function secOf(s, v) { var d = D.slides[s] || {}, id = (d.sections && d.sections[v]) || d.section || s; return D.slides[id] || (D.sections && D.sections[id]) ? id : s; }
  function secName(id, short) { var d = (D.sections && D.sections[id]) || D.slides[id] || {}; return tx((short && d.short) || d.nav) || tx(d.short) || d.title || id; }
  function model() {
    var used = {}, groups = [], count = {}, moreDone = {};
    RUNS.forEach(function (r) { var e = entries(r.s); used[r.s] = used[r.s] || {}; r.items.forEach(function (it) { if (e.of[it.v] != null) used[r.s][e.of[it.v]] = 1; }); });
    RUNS.forEach(function (r, k) {
      var e = entries(r.s);
      r.items.forEach(function (it, n) {
        var id = secOf(it.s, it.v), g = groups[groups.length - 1];
        if (!g || g.s !== id) { count[id] = (count[id] || 0) + 1; g = { s: id, name: secName(id) + suffix(count[id]), short: secName(id, true) + suffix(count[id]), title: ((D.sections && D.sections[id]) || D.slides[id]).title || secName(id), subs: [], more: [], at: [], seen: {}, k: k, v: n ? it.v : null }; groups.push(g); }
        g.at.push(k + '/' + it.v);
        var j = e.of[it.v]; if (j == null || g.seen[k + ':' + j]) return; g.seen[k + ':' + j] = 1; g.subs.push({ k: k, s: r.s, j: j, v: it.v, label: e.list[j].label, title: e.list[j].title });
      });
    });
    // Entries of a slide that are not in the running order: free access, in the "Explorer" menu of its (last) section.
    RUNS.forEach(function (r, k) {
      if (moreDone[r.s]) return; moreDone[r.s] = 1; var e = entries(r.s), g = null; groups.forEach(function (x) { if (x.subs.some(function (i) { return i.s === r.s; })) g = x; }); if (!g) return;
      var kk = k; g.subs.forEach(function (i) { if (i.s === r.s) kk = i.k; });
      e.list.forEach(function (x, j) { if (used[r.s][j]) return; var v = CAT[r.s].views.filter(function (w) { return e.of[w] === j; })[0]; if (v != null) g.more.push({ k: kk, s: r.s, j: j, v: v, label: x.label, title: x.title }); });
    });
    groups.forEach(function (g) { delete g.seen; }); return groups;
  }
  // The section that is open: the one that holds the chapter on screen; a view outside the running order stays in the
  // section it was opened from, else goes to the first section of its slide.
  var openAt = 0;
  function openSection(m) {
    var key = cur + '/' + view, i = m.findIndex(function (g) { return g.at.indexOf(key) >= 0; });
    if (i < 0 && m[openAt] && m[openAt].at.some(function (a) { return a.split('/')[0] === String(cur); })) i = openAt;
    if (i < 0) i = m.findIndex(function (g) { return g.at.some(function (a) { return a.split('/')[0] === String(cur); }); });
    return openAt = Math.max(0, i);
  }
  var hdSig = '', secs = [], fitKey = '';
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function byMouse(e) { return e.detail > 0; }
  function drawHeader() {
    var m = model(), sig = lang + JSON.stringify(m);
    if (sig !== hdSig) {
      hdSig = sig; fitKey = ''; closeMenu(); navEl.textContent = ''; secs = [];
      m.forEach(function (x, k) {
        var sec = el('div', 'sec'), b = el('button', 'sec-b'), sub = el('div', 'sub'), inn = el('div', 'sub-in'), its = [];
        b.append(el('span', 'num', String(k + 1)), el('span', 'lf', x.name), el('span', 'ls', x.short)); b.title = x.title; b.setAttribute('aria-label', x.name);
        b.addEventListener('click', function (e) { show(x.k, 'start', x.v); if (byMouse(e)) focusSlide(); });
        x.subs.forEach(function (it, n) {
          // A first entry named like its section ("Qui je suis") is the section title itself: the title lights up there.
          if (!n && it.label.trim().toLowerCase() === x.name.trim().toLowerCase()) { b.classList.add('hi'); its.push({ el: b, j: it.j, k: it.k, s: it.s, label: it.label }); return; }
          var i = el('button', 'hi', it.label); i.title = it.title || it.label; if (it.title && it.title !== it.label) i.setAttribute('aria-label', it.title);
          i.addEventListener('click', function (e) { show(it.k, 'start', it.v); if (byMouse(e)) focusSlide(); }); inn.appendChild(i); its.push({ el: i, j: it.j, k: it.k, s: it.s });
        });
        var mb = null;
        if (x.more.length) {
          mb = el('button', 'hi more'); mb.append(el('span', '', lang === 'en' ? 'Explore' : 'Explorer'), el('i', '', '▾')); mb.title = lang === 'en' ? 'Views outside the running order' : 'Vues hors du fil';
          mb.setAttribute('aria-haspopup', 'menu'); mb.setAttribute('aria-expanded', 'false');
          mb.addEventListener('click', function (e) { openMenu(k, x.more, mb, !byMouse(e)); }); inn.appendChild(mb);
        }
        sub.appendChild(inn); sec.append(b, sub); navEl.appendChild(sec); secs.push({ sec: sec, b: b, its: its, more: x.more, mb: mb, s: x.s });
      });
    }
    var e = RUNS[cur] ? entries(RUNS[cur].s) : null, j = e ? e.of[view] : null, at = openSection(m);
    secs.forEach(function (x, k) {
      var open = k === at; x.sec.classList.toggle('open', open); x.b.setAttribute('aria-expanded', open ? 'true' : 'false'); if (open) x.b.setAttribute('aria-current', 'true'); else x.b.removeAttribute('aria-current');
      var hit = false; x.its.forEach(function (i) { var on = open && i.k === cur && i.j === j; hit = hit || on; i.el.classList.toggle('on', on); if (i.el === x.b) return; if (on) i.el.setAttribute('aria-current', 'true'); else i.el.removeAttribute('aria-current'); i.el.tabIndex = open ? 0 : -1; });
      if (x.mb) { var free = open && !hit ? x.more.filter(function (i) { return i.j === j && RUNS[cur] && i.s === RUNS[cur].s; })[0] : null; x.mb.classList.toggle('on', !!free); x.mb.firstChild.textContent = free ? free.label : (lang === 'en' ? 'Explore' : 'Explorer'); x.mb.tabIndex = open ? 0 : -1; }
    });
    fit();
    var act = navEl.querySelector('.sec.open .hi.on'); if (act && hd.dataset.lv === String(LEVELS - 1)) { var box = act.parentElement; box.scrollLeft = Math.max(0, act.offsetLeft - box.offsetLeft - 40); } // dense level: the entries scroll
  }
  // Density: the first level (deck.css), from full names at 18 px down to the logo mark and numbers, at which the open section fits on one line.
  var LEVELS = 9;
  function fit() {
    var key = [secs.findIndex(function (x) { return x.sec.classList.contains('open'); }), hdSig, hd.style.width, toolsSig, lang].join('|'); if (key === fitKey || !secs.length) return; fitKey = key;
    var c = hd.cloneNode(true); c.removeAttribute('id'); Array.prototype.forEach.call(c.querySelectorAll('[id]'), function (e) { e.removeAttribute('id'); });
    c.classList.add('meas'); c.setAttribute('aria-hidden', 'true'); stage.appendChild(c);
    var n = c.querySelector('.hd-nav'), lv = 0;
    for (; lv < LEVELS - 1; lv++) { c.dataset.lv = lv; if (n.scrollWidth <= n.clientWidth + 1) break; }
    stage.removeChild(c); hd.dataset.lv = lv;
  }
  // The stage is 1920 x 1080 scaled into the window, as inside every slide: the header covers the slide's own (hidden)
  // header exactly. On a small screen it keeps a usable height by growing upwards into the letterbox, when there is one.
  function place() {
    var g = geo(), h = 100 * g.k, extra = Math.max(0, Math.min(44 - h, g.y)), k = (h + extra) / 100;
    hd.style.left = g.x + 'px'; hd.style.top = (g.y - extra) + 'px'; hd.style.width = (1920 * g.k / k) + 'px'; hd.style.transform = 'scale(' + k + ')';
    board.style.transform = 'translate(' + g.x + 'px,' + g.y + 'px) scale(' + g.k + ')';
    // For the play layout (deck.css, body.pz-play) and the modules that draw beside the slide: the 16:9 box of the stage, in px.
    viewEl.style.transformOrigin = g.x + 'px ' + g.y + 'px';
    [['--st-x', g.x], ['--st-y', g.y], ['--st-w', 1920 * g.k], ['--st-h', 1080 * g.k], ['--hd-h', 100 * g.k]].forEach(function (v) { stage.style.setProperty(v[0], v[1].toFixed(2) + 'px'); document.body.style.setProperty(v[0], v[1].toFixed(2) + 'px'); });
    fit();
  }
  function onResize() { place(); requestAnimationFrame(place); if (typeof updateFsUi === 'function') updateFsUi(); if (typeof updateRotHint === 'function') updateRotHint(); }
  if (window.ResizeObserver) new ResizeObserver(place).observe(stage); window.addEventListener('resize', onResize);
  document.addEventListener('fullscreenchange', onResize); document.addEventListener('webkitfullscreenchange', onResize);
  window.addEventListener('orientationchange', onResize);
  if (screen.orientation && screen.orientation.addEventListener) { try { screen.orientation.addEventListener('change', onResize); } catch (e) { /* ignore */ } }
  if (window.matchMedia) { try { var mqPort = matchMedia('(orientation: portrait)'); if (mqPort.addEventListener) mqPort.addEventListener('change', onResize); else if (mqPort.addListener) mqPort.addListener(onResize); } catch (e) { /* ignore */ } }
  // Controls that belong to the slide on screen (bio: play, sound, papers, animation): drawn here, clicked there.
  var toolsSig = '', toolEls = [];
  function drawTools() {
    var s = RUNS[cur] ? RUNS[cur].s : shown, list = s && frames[s] && frames[s].hdr ? frames[s].hdr.tools || [] : []; // the section that is open, also while its slide is on its way
    var own = s && D.slides[s] ? D.slides[s].playTool : null; // the slide's own play / pause: the deck's button drives it, one button only
    var sig = s + ':' + (playable() ? 'p:' : '') + list.map(function (t) { return t.group + (t.svg ? 'i' : 't'); }).join(',');
    if (sig !== toolsSig) {
      toolsSig = sig; toolsEl.textContent = ''; toolEls = []; var groups = {};
      list.forEach(function (t, i) {
        if (i === own || (s === 'decision' && playable() && i === 0)) return;
        var b = el('button', t.svg ? 'tl' : 'tl txt'), into = toolsEl;
        if (t.group >= 0) { into = groups[t.group]; if (!into) { into = groups[t.group] = el('div', 'tg'); into.setAttribute('role', 'group'); if (t.groupLabel) into.setAttribute('aria-label', t.groupLabel); toolsEl.appendChild(into); } }
        b.addEventListener('click', function (e) { send(s, { type: 'tool', index: i }); if (byMouse(e)) focusSlide(); }); into.appendChild(b); toolEls[i] = b;
      });
      fitKey = '';
    }
    list.forEach(function (t, i) {
      var b = toolEls[i]; if (!b) return; if (t.svg) { if (b._svg !== t.svg) { b._svg = t.svg; b.innerHTML = t.svg; } } else if (b.textContent !== t.text) b.textContent = t.text;
      b.title = t.title; b.setAttribute('aria-label', t.title || t.text); b.setAttribute('aria-pressed', t.on ? 'true' : 'false'); b.classList.toggle('on', !!t.on); b.disabled = !!t.off;
    });
    fit();
  }
  // "Explorer": the entries of the slide that are outside the running order.
  function closeMenu(refocus) { if (menu.hidden) return; menu.hidden = true; if (menu.classList.contains('hd-menu-out')) { menu.classList.remove('hd-menu-out'); menu.style.top = ''; menu._home.p.insertBefore(menu, menu._home.n); } var b = menu._for; menu._for = null; if (b) { b.setAttribute('aria-expanded', 'false'); if (refocus) b.focus(); } }
  function openMenu(k, list, b, keys) {
    if (!menu.hidden && menu._for === b) return closeMenu();
    closeMenu(); menu.textContent = '';
    list.forEach(function (it) { var i = el('button', 'mi' + (it.cls ? ' ' + it.cls : ''), it.label); i.setAttribute('role', 'menuitem'); i.title = it.title || it.label; if (it.on) i.setAttribute('aria-current', 'true'); i.addEventListener('click', function (e) { closeMenu(); if (it.go) return it.go(); show(it.k == null ? k : it.k, 'start', it.v); if (byMouse(e)) focusSlide(); }); menu.appendChild(i); });
    menu.hidden = false; menu._for = b; b.setAttribute('aria-expanded', 'true');
    var r = b.getBoundingClientRect(), h = hd.getBoundingClientRect(), sc = h.width / hd.offsetWidth || 1;
    // A button outside the header (the local editor's bar): the menu leaves the header for the page, and drops under that button.
    if (!hd.contains(b)) { menu._home = menu._home || { p: menu.parentNode, n: menu.nextSibling }; document.body.appendChild(menu); menu.classList.add('hd-menu-out'); menu.style.left = Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px'; menu.style.top = Math.min(r.bottom + 6, innerHeight - menu.offsetHeight - 8) + 'px'; }
    else menu.style.left = Math.max(8, Math.min((r.left - h.left) / sc - 14, hd.offsetWidth - menu.offsetWidth - 8)) + 'px';
    if (keys) menu.firstChild.focus();
  }
  menu.addEventListener('keydown', function (e) {
    var all = Array.prototype.slice.call(menu.children), i = all.indexOf(document.activeElement), k = e.key;
    if (k === 'ArrowDown' || k === 'ArrowUp') all[(i + (k === 'ArrowDown' ? 1 : all.length - 1)) % all.length].focus();
    else if (k === 'Home') all[0].focus(); else if (k === 'End') all[all.length - 1].focus();
    else if (k === 'Escape') closeMenu(true); else if (k === 'Tab') { closeMenu(); return; } else return;
    e.preventDefault(); e.stopPropagation();
  });
  document.addEventListener('pointerdown', function (e) { kbd = false; if (!menu.hidden && !menu.contains(e.target) && !(menu._for && menu._for.contains(e.target))) closeMenu(); }, true);
  window.addEventListener('blur', function () { closeMenu(); });
  $('home').addEventListener('click', function (e) { requestHome(); if (byMouse(e)) focusSlide(); });

  // ---------- organiser ----------
  function toggle() { panel.hidden = !panel.hidden; document.body.classList.toggle('org', !panel.hidden); if (!panel.hidden) draw(); else focusSlide(); }
  function say(t) { var m = $('msg'); if (m) m.textContent = t; }
  // After any change: keep the chapter on screen if it is still in the order.
  function changed(text) {
    var r = RUNS[cur], s = r && r.s, v = view; RUNS = runs(items);
    var k = RUNS.findIndex(function (x) { return x.s === s && x.items.some(function (it) { return it.v === v; }); });
    if (k >= 0) { cur = k; send(s, { type: 'sequence', views: RUNS[k].items.map(function (it) { return it.v; }) }); if (RUNS[k + 1]) frame(RUNS[k + 1].s); }
    else if (RUNS.length) show(Math.min(cur, RUNS.length - 1), 'start');
    var sl = slot(), ok = true;
    if (sl.current !== '') { sl.variants[sl.current] = items; ok = store(); }
    else { sl.variants['Mon ordre'] = items; sl.current = 'Mon ordre'; ok = store(); }
    emit({ type: 'order' }); draw(); say((text || 'Ordre modifié.') + (ok ? ' Enregistré dans ce navigateur.' : ' Non enregistré : stockage indisponible, exportez.'));
  }
  function move(a, count, b) { var part = items.splice(a, count); if (b > a) b -= count; items.splice(b, 0, ...part); }
  function btn(t, title, fn, cls) { var b = document.createElement('button'); b.textContent = t; b.title = title; if (cls) b.className = cls; b.addEventListener('click', function (e) { e.stopPropagation(); fn(); }); return b; }
  var drag = null;
  function draggable(el, start, count) {
    el.draggable = true;
    el.addEventListener('dragstart', function (e) { e.stopPropagation(); drag = { a: start, n: count }; el.classList.add('drag'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(start)); });
    el.addEventListener('dragend', function () { el.classList.remove('drag'); drag = null; });
    el.addEventListener('dragover', function (e) { if (!drag) return; e.preventDefault(); e.stopPropagation(); var low = e.clientY > el.getBoundingClientRect().top + el.offsetHeight / 2; el.classList.toggle('over-b', low); el.classList.toggle('over', !low); });
    el.addEventListener('dragleave', function () { el.classList.remove('over', 'over-b'); });
    el.addEventListener('drop', function (e) { if (!drag) return; e.preventDefault(); e.stopPropagation(); var low = el.classList.contains('over-b'); el.classList.remove('over', 'over-b'); var d = drag, to = low ? start + count : start; drag = null; if (to >= d.a && to <= d.a + d.n) return; move(d.a, d.n, to); changed(); });
  }
  function draw() {
    var keep = $('list') ? $('list').scrollTop : 0;
    panel.innerHTML = '<header><h1>Organiser le fil</h1><div class="row" id="ptools"></div></header><ul id="list"></ul><div id="msg" role="status">Glissez un chapitre, ou un slide entier par son titre. Cliquez un chapitre pour y aller.</div>';
    var sl = slot(), tools = $('ptools'), sel = document.createElement('select'); sel.title = 'Version enregistrée';
    [['', 'Ordre publié']].concat(Object.keys(sl.variants).map(function (k) { return [k, k]; })).forEach(function (o) { var x = document.createElement('option'); x.value = o[0]; x.textContent = o[1]; x.selected = o[0] === sl.current; sel.appendChild(x); });
    sel.addEventListener('change', function () { var s = slot(); s.current = sel.value; items = s.current && s.variants[s.current] ? clean(s.variants[s.current]) : publishedItems(); store(); RUNS = runs(items); show(0, 'start'); draw(); say('Version chargée.'); });
    tools.append(sel,
      btn('Dupliquer', 'Enregistrer sous un nouveau nom', function () { var s = slot(), n = 1; while (s.variants['Version ' + n]) n++; s.variants['Version ' + n] = items.map(function (x) { return { s: x.s, v: x.v, on: x.on }; }); s.current = 'Version ' + n; items = s.variants[s.current]; RUNS = runs(items); store(); draw(); say('Copie « ' + s.current + ' » créée.'); }),
      btn('Supprimer', 'Supprimer cette version', function () { var s = slot(); if (!s.current) return say('L’ordre publié ne se supprime pas.'); delete s.variants[s.current]; s.current = ''; items = publishedItems(); store(); RUNS = runs(items); show(0, 'start'); draw(); say('Version supprimée, retour à l’ordre publié.'); }),
      btn('Copier le lien', 'Lien qui contient cet ordre', function () { var u = location.href.split('#')[0] + '#deck=' + encodeURIComponent(encode(items)); if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { say('Lien copié.'); }, function () { say(u); }); else say(u); }),
      btn('Exporter', 'Télécharger deck-data.js pour publier cet ordre', function () { var o = JSON.parse(JSON.stringify(D)); o.items = items; var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['// Running order exported from the player.\nwindow.DECK = ' + JSON.stringify(o, null, 1) + ';\n'], { type: 'text/javascript' })); a.download = 'deck-data.js'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); say('deck-data.js téléchargé : à placer dans deck/ du dépôt pour le publier.'); }),
      btn('Raccourcis (?)', 'Afficher l’aide clavier et gestes (?)', function () { toggleHelp(true); }),
      btn('Fermer', 'Fermer (O)', toggle, 'pri'));
    var list = $('list'), n = 0;
    runs(items, true).forEach(function (r) {
      var first = r.at[0], count = r.items.length, li = document.createElement('li'); li.className = 'run';
      var h = document.createElement('div'); h.className = 'h'; var g = document.createElement('span'); g.className = 'grow'; g.textContent = '⠿ ' + D.slides[r.s].title;
      var anyOn = r.items.some(function (x) { return x.on; });
      h.append(g, btn('↑', 'Monter le slide', function () { if (first > 0) { var pr = runs(items, true), k = pr.findIndex(function (x) { return x.at[0] === first; }); move(first, count, pr[k - 1].at[0]); changed(); } }),
        btn('↓', 'Descendre le slide', function () { var pr = runs(items, true), k = pr.findIndex(function (x) { return x.at[0] === first; }), nx = pr[k + 1]; if (nx) { move(first, count, nx.at[0] + nx.items.length); changed(); } }),
        btn(anyOn ? 'Masquer' : 'Afficher', 'Masquer ou afficher tout le slide', function () { r.items.forEach(function (x) { x.on = !anyOn; }); changed(); }));
      draggable(h, first, count); li.appendChild(h);
      var ul = document.createElement('ul');
      r.items.forEach(function (it, k) {
        var i = r.at[k], e = document.createElement('li'); e.className = 'it' + (it.on ? '' : ' off'); e.dataset.i = i;
        var num = document.createElement('span'); num.className = 'n'; num.textContent = it.on ? ++n : '–';
        var c = document.createElement('input'); c.type = 'checkbox'; c.checked = it.on; c.title = 'Inclure'; c.setAttribute('aria-label', 'Inclure ' + lab(it)); c.addEventListener('click', function (x) { x.stopPropagation(); }); c.addEventListener('change', function () { it.on = c.checked; changed(); });
        var l = document.createElement('span'); l.className = 'l'; l.textContent = lab(it); l.title = lab(it);
        e.append(num, c, l, btn('↑', 'Monter', function () { if (i > 0) { move(i, 1, i - 1); changed(); } }), btn('↓', 'Descendre', function () { if (i < items.length - 1) { move(i, 1, i + 2); changed(); } }));
        e.addEventListener('click', function () { if (!it.on) return; var k2 = RUNS.findIndex(function (x) { return x.at.indexOf(i) >= 0; }); if (k2 >= 0) show(k2, 'start', it.v); });
        draggable(e, i, 1); ul.appendChild(e);
      });
      li.appendChild(ul); list.appendChild(li);
    });
    list.scrollTop = keep; label();
  }

  // ---------- controls ----------
  // While a transition runs, pressing again skips what is left of it.
  function skip() { var n = performance.now(); if (!T || n - (T.skipAt || 0) < 90) return; T.skipAt = n; T.skip(); }
  function nav(d, who_) {
    by(who_ || 'user');
    if (paused && !T && RUNS[cur]) send(RUNS[cur].s, { type: 'resume' }); // a frozen slide must draw the step it is asked for
    if (T) { if (T.phase === 'exit' && d === 'prev') { send(T.out, { type: 'prev' }); back(T); } else if (T.phase !== 'wait') skip(); return; }
    if (RUNS[cur]) send(RUNS[cur].s, { type: d });
  }
  function nextSlide(who_) {
    if (!RUNS.length) return;
    by(who_ || 'user');
    if (cur < RUNS.length - 1) show(cur + 1, 'start', null, { api: who_ === 'api' });
  }
  function prevSlide(who_) {
    if (!RUNS.length) return;
    by(who_ || 'user');
    if (cur > 0) show(cur - 1, 'start', null, { api: who_ === 'api' });
    else if (RUNS[0] && view !== RUNS[0].items[0].v) show(0, 'start', null, { api: who_ === 'api' });
  }
  function goHome() {
    closeModals();
    var DS = window.DeckSync;
    if (DS && DS.goHome) { DS.goHome(); return; }
    show(0, 'start');
    var P = window.Presenter;
    if (P && P.reset) P.reset();
    else {
      if (P && P.pause) P.pause();
      if (P && P.goSentence) P.goSentence(0);
    }
    drawPlay(); progress();
  }
  function closeModals() {
    if (homeModal) homeModal.hidden = true;
    if (helpModal) helpModal.hidden = true;
    focusSlide();
  }
  function requestHome() {
    if (!RUNS.length) return;
    if (cur < 3) { goHome(); return; }
    if (!homeModal) {
      homeModal = el('div', 'dk-modal');
      homeModal.id = 'dk-home-confirm';
      homeModal.setAttribute('role', 'dialog');
      homeModal.setAttribute('aria-modal', 'true');
      homeModal.addEventListener('click', function (e) { if (e.target === homeModal) closeModals(); });
      document.body.appendChild(homeModal);
    }
    var fr = lang !== 'en';
    var slideTitle = RUNS[cur] && D.slides[RUNS[cur].s] ? D.slides[RUNS[cur].s].title : '';
    homeModal.innerHTML = '';
    var card = el('div', 'dk-card');
    var head = el('div', 'dk-card-head');
    head.appendChild(el('h2', '', fr ? 'Revenir au début ?' : 'Return to the start?'));
    var xBtn = el('button', 'dk-card-close', '✕');
    xBtn.type = 'button'; xBtn.setAttribute('aria-label', fr ? 'Fermer' : 'Close');
    xBtn.addEventListener('click', closeModals);
    head.appendChild(xBtn);
    card.appendChild(head);
    card.appendChild(el('p', '', fr
      ? ('Vous êtes au slide ' + (cur + 1) + ' / ' + RUNS.length + (slideTitle ? ' (' + slideTitle + ')' : '') + '. Tout repartira à zéro.')
      : ('You are on slide ' + (cur + 1) + ' / ' + RUNS.length + (slideTitle ? ' (' + slideTitle + ')' : '') + '. Everything will reset to zero.')));
    var acts = el('div', 'dk-actions');
    var cBtn = el('button', '', fr ? 'Annuler' : 'Cancel');
    cBtn.type = 'button'; cBtn.id = 'dk-home-cancel';
    cBtn.addEventListener('click', closeModals);
    var oBtn = el('button', 'dk-pri', fr ? '⏮ Début' : '⏮ Start');
    oBtn.type = 'button'; oBtn.id = 'dk-home-ok';
    oBtn.addEventListener('click', function () { goHome(); });
    acts.append(cBtn, oBtn);
    card.appendChild(acts);
    homeModal.appendChild(card);
    if (helpModal) helpModal.hidden = true;
    homeModal.hidden = false;
    try { oBtn.focus(); } catch (e) { /* ignore */ }
  }
  function renderHelpModal() {
    var fr = lang !== 'en';
    helpModal.innerHTML = '';
    var card = el('div', 'dk-card');
    var head = el('div', 'dk-card-head');
    head.appendChild(el('h2', '', fr ? 'Navigation et raccourcis' : 'Navigation & shortcuts'));
    var xBtn = el('button', 'dk-card-close', '✕');
    xBtn.type = 'button'; xBtn.id = 'dk-help-close'; xBtn.setAttribute('aria-label', fr ? 'Fermer' : 'Close');
    xBtn.addEventListener('click', closeModals);
    head.appendChild(xBtn);
    card.appendChild(head);
    var rows = fr ? [
      ['<kbd>→</kbd> / <kbd>Page ↓</kbd>', 'Étape suivante (animation, puis slide suivant)'],
      ['<kbd>←</kbd> / <kbd>Page ↑</kbd>', 'Étape précédente'],
      ['<kbd>↓</kbd> / <kbd>↑</kbd>', 'Phrase suivante / précédente (change de slide en bout de chapitre)'],
      ['<kbd>Maj</kbd>+<kbd>→</kbd> / <kbd>←</kbd>', 'Slide suivant / précédent directement'],
      ['<kbd>Origine</kbd> / <kbd>⏮</kbd>', 'Retour au début (confirmation après le 3e slide)'],
      ['<kbd>Espace</kbd> / <kbd>K</kbd>', 'Lecture auto / pause'],
      ['<kbd>L</kbd> · <kbd>O</kbd> · <kbd>?</kbd>', 'Langue · Organiser · Cette aide']
    ] : [
      ['<kbd>→</kbd> / <kbd>PgDn</kbd>', 'Next step (slide animation, then next slide)'],
      ['<kbd>←</kbd> / <kbd>PgUp</kbd>', 'Previous step'],
      ['<kbd>↓</kbd> / <kbd>↑</kbd>', 'Next / previous sentence (crosses chapters at ends)'],
      ['<kbd>Shift</kbd>+<kbd>→</kbd> / <kbd>←</kbd>', 'Next / previous slide directly'],
      ['<kbd>Home</kbd> / <kbd>⏮</kbd>', 'Return to start (confirmation past slide 3)'],
      ['<kbd>Space</kbd> / <kbd>K</kbd>', 'Autoplay / pause'],
      ['<kbd>L</kbd> · <kbd>O</kbd> · <kbd>?</kbd>', 'Language · Organizer · This help']
    ];
    var tbl = el('table', 'dk-help-list');
    rows.forEach(function (r) {
      var tr = document.createElement('tr'), td1 = document.createElement('td'), td2 = document.createElement('td');
      td1.innerHTML = r[0]; td2.textContent = r[1]; tr.append(td1, td2); tbl.appendChild(tr);
    });
    card.appendChild(tbl);
    card.appendChild(el('div', 'dk-help-sub', fr ? 'Télécommande smartphone (swipe)' : 'Smartphone remote (swipe)'));
    var t2 = el('table', 'dk-help-list');
    (fr ? [
      ['Vignette ← / →', 'Étape ou slide suivant / précédent'],
      ['Pitch ← / →', 'Phrase suivante / précédente'],
      ['Double-tap vignette', 'Lecture auto / pause']
    ] : [
      ['Slide thumbnail ← / →', 'Next / previous step or slide'],
      ['Pitch text ← / →', 'Next / previous sentence'],
      ['Double-tap thumbnail', 'Autoplay / pause']
    ]).forEach(function (r) {
      var tr = document.createElement('tr'), td1 = document.createElement('td'), td2 = document.createElement('td');
      td1.textContent = r[0]; td2.textContent = r[1]; tr.append(td1, td2); t2.appendChild(tr);
    });
    card.appendChild(t2);
    helpModal.appendChild(card);
  }
  function toggleHelp(forceOpen) {
    if (!helpModal) {
      helpModal = el('div', 'dk-modal');
      helpModal.id = 'dk-help';
      helpModal.setAttribute('role', 'dialog');
      helpModal.setAttribute('aria-modal', 'true');
      helpModal.hidden = true;
      helpModal.addEventListener('click', function (e) { if (e.target === helpModal) closeModals(); });
      document.body.appendChild(helpModal);
    }
    var open = forceOpen === true ? true : forceOpen === false ? false : helpModal.hidden;
    if (open) {
      if (homeModal) homeModal.hidden = true;
      renderHelpModal();
      helpModal.hidden = false;
      var cl = $('dk-help-close'); if (cl) try { cl.focus(); } catch (e) { /* ignore */ }
    } else {
      helpModal.hidden = true;
      focusSlide();
    }
  }
  function dispatchKey(k, shift, isRepeat) {
    if (homeModal && !homeModal.hidden) {
      if (k === 'Escape') { closeModals(); return true; }
      if (k === 'Enter' && !isRepeat) { var okb = $('dk-home-ok'); if (okb) okb.click(); return true; }
      return true;
    }
    if (helpModal && !helpModal.hidden) {
      if (k === 'Escape' || k === '?') { if (!isRepeat) closeModals(); return true; }
      return true;
    }
    var DS = window.DeckSync && window.DeckSync.role !== '3d' ? window.DeckSync : null;
    if (k === 'Escape') {
      if (!menu.hidden) { closeMenu(true); return true; }
      if (!panel.hidden) { toggle(); return true; }
      return false;
    }
    if (k === '?') { if (!isRepeat) toggleHelp(); return true; }
    if (k === 'o' || k === 'O') { if (!DS) { if (!isRepeat) toggle(); return true; } return false; }
    if (k === 'l' || k === 'L') { if (!isRepeat) { if (DS && DS.toggleLang) DS.toggleLang(); else setLang(lang === 'fr' ? 'en' : 'fr'); } return true; }
    if (k === ' ' || k === 'k' || k === 'K') { if (!isRepeat) { if (DS && DS.togglePlay) DS.togglePlay(); else togglePlay(); } return true; }
    if (k === 'Home') { if (!isRepeat) requestHome(); return true; }
    if (k === 'ArrowRight') {
      if (!isRepeat) {
        if (shift) { if (DS && DS.nextSlide) DS.nextSlide(); else nextSlide(); }
        else { if (DS && DS.next) DS.next(); else nav('next'); }
      }
      return true;
    }
    if (k === 'PageDown') { if (!isRepeat) { if (DS && DS.next) DS.next(); else nav('next'); } return true; }
    if (k === 'ArrowLeft') {
      if (!isRepeat) {
        if (shift) { if (DS && DS.prevSlide) DS.prevSlide(); else prevSlide(); }
        else { if (DS && DS.prev) DS.prev(); else nav('prev'); }
      }
      return true;
    }
    if (k === 'PageUp') { if (!isRepeat) { if (DS && DS.prev) DS.prev(); else nav('prev'); } return true; }
    if (k === 'ArrowDown') {
      if (!isRepeat) {
        if (DS && DS.sentence) DS.sentence(1);
        else if (window.Presenter && Presenter.sentence) Presenter.sentence(1);
        else nav('next');
      }
      return true;
    }
    if (k === 'ArrowUp') {
      if (!isRepeat) {
        if (DS && DS.sentence) DS.sentence(-1);
        else if (window.Presenter && Presenter.sentence) Presenter.sentence(-1);
        else nav('prev');
      }
      return true;
    }
    return false;
  }
  // Keys pressed while the focus is inside a slide (reported by the bridge).
  function slideKey(s, m) {
    if (!m || !m.key) return;
    if (m.handled) { by('user'); return; }
    dispatchKey(m.key, !!m.shift, false);
  }
  $('prev').addEventListener('click', function () { nav('prev'); }); $('next').addEventListener('click', function () { nav('next'); });
  if ($('bhome')) $('bhome').addEventListener('click', function () { requestHome(); });
  if ($('bhelp')) $('bhelp').addEventListener('click', function () { toggleHelp(); });
  // Transport of the header: home, previous, play / pause (the presenter's when it is hosted, else the deck's own pause), next, help, and the
  // progress line under the header (time of the narration when the presenter gives it, else chapters).
  if ($('thome')) $('thome').addEventListener('click', function (e) { requestHome(); if (byMouse(e)) focusSlide(); });
  if ($('thelp')) $('thelp').addEventListener('click', function (e) { toggleHelp(); if (byMouse(e) && helpModal && helpModal.hidden) focusSlide(); });
  // Scenario (presenter/scenario.js): a reading option. One icon next to the help, shown when there is more than one scenario to
  // pick (online: the published ones); it opens the list, the current one marked. A choice loads the page on ?scenario=<name>,
  // unless a module of the page switches in place (Deck.scenarioGo, set by the local editor: nothing is reloaded).
  var scnBtn = null;
  function scnList() { var sc = window.PRESENTER_SCENARIO; return sc && sc.list && sc.list.length > 1 ? sc.list : []; }
  function scnGo(name) { try { sessionStorage.setItem('kd-scenario-prev', window.PRESENTER_SCENARIO.name); } catch (e) { /* private mode */ } if (window.Deck.scenarioGo) return window.Deck.scenarioGo(name); var sc = window.PRESENTER_SCENARIO, r = RUNS[cur], s = setParam(location.search, 'scenario', name === sc.base ? null : name); if (r) s = setParam(s, 'at', r.s + '/' + view); location.assign(location.pathname + (s ? '?' + s : '')); }
  // The list, under button b; first: entries the caller adds ([{ label, title, go }], the local editor's "fork").
  function scnMenu(b, first, keys) { var sc = window.PRESENTER_SCENARIO; if (!sc) return; var all = sc.list && sc.list.length ? sc.list : [sc.name];
    openMenu(null, (first || []).map(function (x) { return { label: x.label, cls: 'mi-scn mi-act', title: x.title || x.label, go: x.go }; }).concat(all.map(function (n) { return { label: (n === sc.name ? '✓ ' : '') + n, cls: 'mi-scn', on: n === sc.name, title: n === sc.base ? (lang !== 'en' ? 'Scénario de base' : 'Base scenario') : n, go: function () { if (n !== sc.name) scnGo(n); } }; })), b, keys); }
  function drawScn() { if (!scnBtn) return; var fr = lang !== 'en', sc = window.PRESENTER_SCENARIO; scnBtn.hidden = !scnList().length; scnBtn.title = (fr ? 'Scénario : ' : 'Scenario: ') + (sc ? sc.name : ''); scnBtn.setAttribute('aria-label', scnBtn.title); scnBtn.classList.toggle('on', !!sc && sc.name !== sc.base); }
  if ($('thelp') && window.PRESENTER_SCENARIO) {
    scnBtn = el('button', 'tl tp-scn'); scnBtn.id = 'tscn'; scnBtn.type = 'button'; scnBtn.setAttribute('aria-haspopup', 'menu'); scnBtn.setAttribute('aria-expanded', 'false');
    scnBtn.innerHTML = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="8" r="2.2"/><path d="M6 7.2v9.6M18 10.2c0 4-6 3-12 5.6"/></svg>';
    $('thelp').parentNode.insertBefore(scnBtn, $('thelp').nextSibling);
    scnBtn.addEventListener('click', function (e) { scnMenu(scnBtn, null, !byMouse(e)); });
    drawScn();
  }
  $('tprev').addEventListener('click', function (e) { nav('prev'); if (byMouse(e)) focusSlide(); }); $('tnext').addEventListener('click', function (e) { nav('next'); if (byMouse(e)) focusSlide(); });
  $('tplay').addEventListener('click', function (e) { togglePlay(); if (byMouse(e)) focusSlide(); });
  if ($('tsound')) $('tsound').addEventListener('click', function (e) { var P = window.Presenter; if (P && P.set && P.state) { P.set('sound', !P.state().sound); drawPlay(); } if (byMouse(e)) focusSlide(); });
  // 2D / 3D view (cinematic/loader.js owns the mode, its titles and the viewer's choice): public deck only, the sync roles keep their header.
  var PUB = !/[?#&]role=(speaker|remote|screen|3d)(?:&|$)/.test(location.search + '&' + location.hash);
  if ($('t3d') && PUB) { $('t3d').hidden = false; $('t3d').addEventListener('click', function () { if (window.Cinematic) window.Cinematic.toggle(); }); }
  // The deck as a PDF, in each language, for the scenario on screen: pdf/devmtl-2026-keynote-<scenario>-<fr|en>.pdf. The
  // build lists the files it ships (window.DECK_PDF, tools/build-site.mjs): nothing is requested to find out. An entry shows
  // only if its file is listed; the button only if an entry does. Public deck only.
  var dlBtn = PUB ? $('tdl') : null, dlHave = {}, dlFor = null;
  function dlProbe() {
    if (!dlBtn) return; var sc = (window.PRESENTER_SCENARIO || {}).name || 'full-track', all = window.DECK_PDF || []; if (dlFor === sc) return;
    dlFor = sc; dlHave = {}; ['fr', 'en'].forEach(function (l) { var n = 'devmtl-2026-keynote-' + sc + '-' + l + '.pdf'; if (all.indexOf(n) >= 0) dlHave[l] = 'pdf/' + n; });
    dlBtn.hidden = !(dlHave.fr || dlHave.en);
  }
  if (dlBtn) dlBtn.addEventListener('click', function (e) { openMenu(null, ['fr', 'en'].filter(function (l) { return dlHave[l]; }).map(function (l) { return { label: 'PDF ' + l.toUpperCase(), cls: 'mi-scn', go: function () { window.open(dlHave[l], '_blank', 'noopener'); } }; }), dlBtn, !byMouse(e)); });
  // Public deck, 2D and 3D: a discreet clock in the corner of the window, time told / time of the scenario on screen (the
  // presenter's own totals, the speaker's budget): it runs with the narration, waits with it, follows a jump to a chapter.
  var chrono = null;
  function mmss(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
  function drawChrono(s) {
    if (!PUB) return; var ok = !!(s && s.total > 0 && s.elapsed != null);
    if (!chrono) { if (!ok) return; chrono = el('div'); chrono.id = 'dk-chrono'; chrono.setAttribute('aria-hidden', 'true'); document.body.appendChild(chrono); }
    chrono.hidden = !ok; if (ok) { var t = mmss(Math.min(s.elapsed, s.total)) + ' / ' + mmss(s.total); if (chrono.textContent !== t) chrono.textContent = t; }
  }
  // Pause without the presenter module: nothing moves by itself any more, the deck steps (previous / next, keys, menu) and a
  // click on the stage does nothing. It lasts across slides until play is pressed. A slide with a page API (deck-data.js:
  // `api`, the bio) stops at the end of each period (its step mode) and its playback is this button; the others are frozen
  // where they are until the next step.
  var paused = false, shield = $('shield');
  function hasApi(s) { return !!(s && D.slides[s] && D.slides[s].api); }
  function playing() { var s = pstate(); if (s) return s.mode === 'playing'; if (paused) return false; return hasApi(shown) ? !!(frames[shown] && frames[shown].st && frames[shown].st.playing) : true; }
  function applyPause(stop) { // tells the slide on screen which mode the deck is in; stop: its playback halts now
    var own = !playable(); document.body.classList.toggle('dk-paused', paused && own);
    shield.hidden = !(paused && own && shown && !(D.slides[shown] || {}).explore);
    if (shown && hasApi(shown)) send(shown, { type: 'mode', paused: paused && own, stop: !!stop });
    drawPlay();
  }
  function setPaused(p) {
    if (playable()) return; paused = !!p;
    if (shown && !hasApi(shown)) send(shown, { type: paused ? 'pause' : 'resume' });
    applyPause(paused); if (!paused && shown && hasApi(shown)) send(shown, { type: 'play' });
    emit({ type: 'pause', paused: paused }); if (paused) { try { stage.focus({ preventScroll: true }); } catch (e) { /* ignore */ } } else focusSlide();
  }
  function togglePlay() { var P = window.Presenter; if (playable()) { P.toggle(); drawPlay(); return; } setPaused(playing()); }
  shield.addEventListener('pointerdown', function (e) { e.preventDefault(); var b = $('tplay'); b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge'); });
  function playable() { var P = window.Presenter; return !!(P && P.toggle); }
  function pstate() { var P = window.Presenter; try { return P && P.state ? P.state() : null; } catch (e) { return null; } }
  function drawPlay() {
    var b = $('tplay'), on = playing(), fr = lang !== 'en'; b.classList.toggle('on', on);
    b.title = on ? (fr ? 'Pause (Espace)' : 'Pause (Space)') : (fr ? 'Lecture (Espace)' : 'Play (Space)'); b.setAttribute('aria-label', b.title); b.setAttribute('aria-pressed', on ? 'true' : 'false');
    $('tprev').title = fr ? 'Étape précédente (←)' : 'Previous step (←)'; $('tnext').title = fr ? 'Étape suivante (→)' : 'Next step (→)'; $('tprev').setAttribute('aria-label', $('tprev').title); $('tnext').setAttribute('aria-label', $('tnext').title);
    if ($('thome')) { $('thome').title = fr ? 'Revenir au début (Origine)' : 'Return to start (Home)'; $('thome').setAttribute('aria-label', $('thome').title); }
    if ($('thelp')) { $('thelp').title = fr ? 'Aide et raccourcis (?)' : 'Help & shortcuts (?)'; $('thelp').setAttribute('aria-label', $('thelp').title); }
    drawScn(); langTitle(); dlProbe(); if (dlBtn) { dlBtn.title = fr ? 'Télécharger (PDF)' : 'Download (PDF)'; dlBtn.setAttribute('aria-label', dlBtn.title); }
    var sb = $('tsound'), ps = pstate();
    if (sb) {
      var showS = !!(ps && playable());
      sb.hidden = !showS;
      if (showS) {
        var son = ps.sound !== false;
        sb.classList.toggle('on', son);
        sb.title = son
          ? (fr ? 'Voix off activée — cliquer pour couper (mode sans voix off)' : 'Voice-over on — click to mute (live speaker mode)')
          : (fr ? 'Voix off coupée — cliquer pour activer' : 'Voice-over muted — click to enable');
        sb.setAttribute('aria-label', sb.title); sb.setAttribute('aria-pressed', son ? 'true' : 'false');
      }
    }
    fitKey = ''; fit();
  }
  function progress() {
    var s = pstate(), f; drawChrono(s);
    if (s && s.total > 0 && s.elapsed != null) f = s.elapsed / s.total;
    else { var on = items.filter(function (x) { return x.on; }), i = flat(), n = i < 0 ? -1 : on.indexOf(items[i]); f = on.length ? (n + 1) / on.length : 0; }
    $('prog').style.transform = 'scaleX(' + Math.max(0, Math.min(1, f)).toFixed(4) + ')';
  }
  var hooked = false;
  function hookPresenter() { var P = window.Presenter; if (hooked || !P) return; hooked = true; applyPause(); if (P.on) P.on(function (ev) { if (!ev || ev.type !== 'clock') drawPlay(); progress(); }); drawTools(); drawPlay(); progress(); }
  window.addEventListener('load', hookPresenter); document.addEventListener('DOMContentLoaded', hookPresenter);
  $('org').addEventListener('click', toggle);
  function setLang(l) {
    lang = l; document.documentElement.lang = l; writeHash();
    var b = $('lang'); b.children[0].className = l === 'en' ? 'on' : ''; b.children[1].className = l === 'fr' ? 'on' : '';
    langTitle();
    $('home').setAttribute('aria-label', l === 'fr' ? 'Début de la présentation' : 'Start of the presentation'); navEl.setAttribute('aria-label', l === 'fr' ? 'Sections de la présentation' : 'Sections of the talk');
    Object.keys(frames).forEach(function (s) { send(s, { type: 'lang', lang: l }); }); label(); if (T && T.r && secs[openAt]) tr.querySelector('b').textContent = secs[openAt].b.querySelector('.lf').textContent; if (!panel.hidden) draw(); drawPlay(); updateFsUi(); updateRotHint(); emit({ type: 'lang', lang: l });
  }
  // The switch shows the language of the voice (and of the slides); on the public deck the subtitles are in the other one.
  function langTitle() {
    var b = $('lang'), s = PUB ? pstate() : null, L = lang.toUpperCase(), t = lang === 'fr' ? 'Switch to English (L)' : 'Passer en français (L)';
    if (s && s.voice === lang) t = lang === 'fr' ? 'Voix ' + L + ' · sous-titres ' + (s.subs === 'off' ? 'coupés' : s.subs.toUpperCase()) + ' — cliquer pour inverser (L)' : 'Voice ' + L + ' · subtitles ' + (s.subs === 'off' ? 'off' : s.subs.toUpperCase()) + ' — click to swap (L)';
    if (b.title !== t) { b.title = t; b.setAttribute('aria-label', t); }
  }
  $('lang').addEventListener('click', function (e) { setLang(lang === 'fr' ? 'en' : 'fr'); if (byMouse(e)) focusSlide(); });

  // ---------- mobile & tablet fullscreen + landscape orientation + portrait prompt (public deck only) ----------
  var ua = navigator.userAgent || '';
  var MOB = PUB && (/Mobi|Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1) || (window.matchMedia && matchMedia('(pointer:coarse) and (hover:none)').matches && Math.min(screen.width || innerWidth, screen.height || innerHeight) <= 1024));
  if (MOB) document.body.classList.add('dk-mob');
  function isFs() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
  function isPortrait() {
    if (window.matchMedia) { var m = matchMedia('(orientation: portrait)'); if (m && typeof m.matches === 'boolean') return m.matches; }
    return innerHeight > innerWidth;
  }
  function unlockOrientation() {
    try { if (screen.orientation && typeof screen.orientation.unlock === 'function') screen.orientation.unlock(); } catch (e) { /* ignore */ }
  }
  function lockLandscape(onFail) {
    try {
      var so = screen.orientation;
      if (!so || typeof so.lock !== 'function') { if (onFail) onFail(); return; }
      var lp = so.lock('landscape');
      if (lp && typeof lp.then === 'function') lp.then(function () { updateRotHint(); }, function () { if (onFail) onFail(); });
    } catch (e) { if (onFail) onFail(); }
  }
  var canOrientLock = !!(screen.orientation && typeof screen.orientation.lock === 'function') && !/iPhone|iPad|iPod/i.test(ua) && !(/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  var canFsApi = !!(document.documentElement && (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen));
  var rotNeeded = MOB && (!canOrientLock || !canFsApi), rotDismissed = false, rotEl = null, rotTxt = null, rotClose = null;
  function updateRotHint() {
    if (!MOB) return;
    var show = rotNeeded && !rotDismissed && isPortrait();
    if (!show) { if (rotEl) rotEl.hidden = true; return; }
    if (!rotEl) {
      rotEl = document.createElement('div'); rotEl.id = 'dk-rot'; rotEl.setAttribute('role', 'status'); rotEl.setAttribute('aria-live', 'polite');
      rotEl.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="18" rx="2"/><path d="M11 18h2"/></svg>';
      rotTxt = document.createElement('span');
      rotClose = document.createElement('button'); rotClose.id = 'dk-rot-x'; rotClose.type = 'button'; rotClose.textContent = '✕';
      rotClose.addEventListener('click', function (e) { e.stopPropagation(); rotDismissed = true; updateRotHint(); });
      rotEl.append(rotTxt, rotClose); document.body.appendChild(rotEl);
    }
    var fr = lang !== 'en';
    rotTxt.textContent = fr ? 'Tournez votre téléphone' : 'Rotate your phone';
    rotClose.setAttribute('aria-label', fr ? 'Fermer' : 'Close');
    rotEl.hidden = false;
  }
  function updateFsUi() {
    var fs = isFs(), fr = lang !== 'en', fb = $('full');
    document.body.classList.toggle('dk-fs', fs);
    if (!fb) return;
    var t = fs ? (fr ? 'Quitter le plein écran' : 'Exit fullscreen') : (fr ? 'Plein écran' : 'Fullscreen');
    fb.title = t; fb.setAttribute('aria-label', t); fb.setAttribute('aria-pressed', fs ? 'true' : 'false');
    fb.classList.toggle('on', fs); fb.textContent = fs ? '✕' : '⛶';
  }
  function enterFullscreen(andLock) {
    var el = document.documentElement, req = el && (el.requestFullscreen || el.webkitRequestFullscreen);
    if (!req) { if (andLock) { rotNeeded = true; updateRotHint(); } return; }
    try {
      var p = req.call(el);
      if (p && typeof p.then === 'function') {
        p.then(function () { updateFsUi(); if (andLock) lockLandscape(function () { rotNeeded = true; updateRotHint(); }); },
          function () { if (andLock) { rotNeeded = true; updateRotHint(); } });
      } else {
        updateFsUi(); if (andLock) lockLandscape(function () { rotNeeded = true; updateRotHint(); });
      }
    } catch (e) { if (andLock) { rotNeeded = true; updateRotHint(); } }
  }
  function exitFullscreen() {
    var ex = document.exitFullscreen || document.webkitExitFullscreen;
    if (ex) { try { var p = ex.call(document); if (p && typeof p.catch === 'function') p.catch(function () {}); } catch (e) { /* ignore */ } }
    unlockOrientation();
  }
  function toggleFs() { if (isFs()) exitFullscreen(); else enterFullscreen(MOB); }
  $('full').addEventListener('click', toggleFs);
  var hintT;
  function showHint(ms) { document.body.classList.add('hint'); clearTimeout(hintT); hintT = setTimeout(function () { document.body.classList.remove('hint'); }, ms || 1800); }
  var firstTapDone = false, tapDown = null;
  function onFirstTapDown(e) {
    var t = e.target;
    if (MOB && !document.body.classList.contains('cine-on') && !(t && t.closest && t.closest('#cine-ov,#dk-rot'))) showHint(2800);
    if (firstTapDone || e.button > 0) return;
    tapDown = { x: e.clientX || 0, y: e.clientY || 0 };
  }
  function onFirstTap(e) {
    if (!MOB) return;
    var t = e.target;
    if (!document.body.classList.contains('cine-on') && !(t && t.closest && t.closest('#cine-ov,#dk-rot'))) showHint(2800);
    if (firstTapDone || e.button > 0) return;
    if (t && t.closest && t.closest('#full,#cine-ov-fs,#dk-rot-x')) { firstTapDone = true; return; }
    if (e.type === 'pointerup' && tapDown && Math.hypot((e.clientX || 0) - tapDown.x, (e.clientY || 0) - tapDown.y) > 24) return;
    firstTapDone = true;
    if (!isFs()) enterFullscreen(true);
    else lockLandscape(function () { rotNeeded = true; updateRotHint(); });
    if (PUB && !window.DECK_NO_AUTOSTART && !/[?&]autoplay=0(?:&|$)/.test(location.search)) playAfterFirstGesture(t);
  }
  function hookFrameTap(fEl) {
    try {
      var w = fEl && fEl.contentWindow; if (!w || w.__dkTap) return; w.__dkTap = 1;
      if (!MOB) { w.addEventListener('click', function (e) { onFirstDeskGesture(e); }, true); w.addEventListener('keydown', function (e) { onFirstDeskGesture(e); }, true); return; }
      w.addEventListener('pointerdown', onFirstTapDown, true); w.addEventListener('pointerup', onFirstTap, true); w.addEventListener('click', onFirstTap, true);
    } catch (e) { /* file:// */ }
  }
  if (MOB) {
    window.addEventListener('pointerdown', onFirstTapDown, true);
    window.addEventListener('pointerup', onFirstTap, true);
    window.addEventListener('click', onFirstTap, true);
  }
  // Desktop: the deck starts by itself (presenter.js « autostart »), and the visitor's first gesture anywhere (click or key) also
  // opens fullscreen, once. Browsers refuse fullscreen without a gesture. Not on ?autoplay=0, a sync role, nor the checks.
  var deskFsDone = false;
  function onFirstDeskGesture(e) {
    if (deskFsDone || !PUB || window.DECK_NO_AUTOSTART || /[?&]autoplay=0(?:&|$)/.test(location.search)) return;
    if (e.type === 'keydown' && (e.ctrlKey || e.metaKey || e.altKey || /^(F11|F12|Escape|Tab|Shift|Control|Alt|Meta|CapsLock)$/.test(e.key))) return;
    if (e.type === 'click' && e.button > 0) return;
    var t = e.target;
    deskFsDone = true;
    if (t && t.closest && t.closest('#full,#cine-ov-fs,input,textarea,select,[contenteditable="true"]')) return;
    if (!isFs()) enterFullscreen(false);
    if (e.type === 'click') playAfterFirstGesture(t);
  }
  // That first gesture also cancels the 3 s autostart (presenter.js: the viewer has the hand). A click that was not aimed at a
  // control therefore starts the run itself, so that a visitor who clicks early gets both fullscreen and playback.
  function playAfterFirstGesture(t) {
    if (t && t.closest && t.closest('button,a,[role="button"],#bar,#pz-bar,#panel,.dk-modal')) return;
    var P = window.Presenter, wasPlaying = true;
    try { wasPlaying = !(P && P.state && P.play) || P.state().mode === 'playing'; } catch (err) { /* no presenter */ }
    if (wasPlaying) return;                                                      // already running: the click keeps its own meaning
    setTimeout(function () { try { if (P.state().mode !== 'playing') P.play(); } catch (err) { /* ignore */ } }, 0);
  }
  if (!MOB) { window.addEventListener('click', onFirstDeskGesture, true); window.addEventListener('keydown', onFirstDeskGesture, true); }
  window.__kdNavV2 = 1;
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') kbd = true;
    if (e.ctrlKey || e.metaKey) return;
    var tag = e.target && e.target.tagName ? e.target.tagName : '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable)) {
      if (e.key === 'Escape' && modalOpen()) { closeModals(); e.preventDefault(); }
      return;
    }
    if (e.altKey) {
      if (e.code === 'Comma' || e.code === 'Period') {
        if (dispatchKey(e.code === 'Period' ? 'ArrowDown' : 'ArrowUp', false, !!e.repeat)) {
          e.preventDefault(); e.stopPropagation();
        }
      }
      return;
    }
    if (tag === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return;
    if (dispatchKey(e.key, !!e.shiftKey, !!e.repeat)) {
      e.preventDefault(); e.stopPropagation();
    }
  });
  window.addEventListener('mousemove', function () { showHint(1800); });
  if (!MOB) showHint(4000);


  // Work-in-progress badge of the online draft, turned on by the build flag WIP=1 (tools/build-site.mjs): a construction sign
  // with a worker, on the left of the stage where it hides the least (deck-data.js `wip: 'top' | 'mid' | 'bottom'` per slide),
  // never while the presenter plays. Remove the flag to remove it.
  var wipEl = null;
  if (window.DECK_WIP) {
    wipEl = document.createElement('div'); wipEl.id = 'wip'; wipEl.setAttribute('role', 'note');
    wipEl.innerHTML = '<svg viewBox="0 0 120 104" aria-hidden="true" focusable="false"><path d="M60 5 L115 98 H5 Z" fill="#FFC21A" stroke="#14141a" stroke-width="7" stroke-linejoin="round"/><path d="M20 89 H100" stroke="#14141a" stroke-width="5" stroke-linecap="round"/><path d="M74 89 q8 -14 18 0 Z" fill="#14141a"/><g class="wip-man"><circle cx="50" cy="45" r="6.5" fill="#14141a"/><path d="M41.5 44 a8.5 8.5 0 0 1 17 0 h3 v3 h-23 v-3 Z" fill="#14141a"/><path d="M50 53 L47 72" stroke="#14141a" stroke-width="8" stroke-linecap="round"/><path d="M47 72 L40 88 M47 72 L56 87" stroke="#14141a" stroke-width="6" stroke-linecap="round"/><g class="wip-arm"><path d="M50 57 L64 64" stroke="#14141a" stroke-width="5" stroke-linecap="round"/><path d="M63 64 L72 54" stroke="#14141a" stroke-width="3.5" stroke-linecap="round"/><rect x="67" y="47" width="12" height="7" rx="1.5" transform="rotate(42 73 50.5)" fill="#14141a"/></g></g></svg><span class="wip-t"><b>WIP</b><i class="fr">en chantier</i><i class="en">work in progress</i></span>';
    document.getElementById('stage').appendChild(wipEl);
  }
  function wipAt() { if (wipEl) { var r = RUNS[cur], at = (r && (D.slides[r.s] || {}).wip) || 'bottom'; wipEl.dataset.at = at; document.body.classList.toggle('dk-wip-top', at === 'top'); } }
  // The URL always names the chapter on screen (#at=<slide>/<view>, plus lang=): a reload comes back to it, and the link
  // can be sent to show that exact chapter. Other parameters of the hash (deck=, voice=, subs=, slow=...) are kept.
  function hashAt() { var m = /[?#&]at=([^&]+)/.exec(U()); if (!m) return null; var p = decodeURIComponent(m[1]).split('/'); return { s: p[0], v: p.slice(1).join('/') || null }; }
  function runAt(a) { if (!a) return -1; var k = RUNS.findIndex(function (r) { return r.s === a.s && (a.v == null || r.items.some(function (it) { return it.v === a.v; })); }); return k >= 0 ? k : RUNS.findIndex(function (r) { return r.s === a.s; }); }
  function setParam(h, k, v) { var parts = h.replace(/^[?#]/, '').split('&').filter(function (x) { return x && x.indexOf(k + '=') !== 0; }); if (v != null && v !== '') parts.push(k + '=' + v); return parts.join('&'); }
  // The parameters live in the query string (?at=usine/y22&lang=fr&subs=fr&mode=auto), never after a #: old #… links are moved there.
  function writeParam(k, v) { var s = setParam(location.search, k, v), url = location.pathname + (s ? '?' + s : ''); if (url !== location.pathname + location.search || location.hash) try { history.replaceState(history.state, '', url); } catch (e) { /* file:// or sandbox */ } }
  function writeHash() {
    var r = RUNS[cur]; if (!r || view == null) return;
    var m = {}; (location.search.replace(/^\?/, '') + '&' + location.hash.replace(/^#/, '')).split('&').forEach(function (x) { var i = x.indexOf('='); if (i > 0) m[x.slice(0, i)] = x.slice(i + 1); });
    m.at = r.s + '/' + view; m.lang = lang;
    var s = Object.keys(m).map(function (k) { return k + '=' + m[k]; }).join('&'), url = location.pathname + '?' + s;
    if (url !== location.pathname + location.search || location.hash) try { history.replaceState(history.state, '', url); } catch (e) { /* file:// or sandbox: the URL stays as it is */ }
  }
  window.addEventListener('hashchange', function () { var hl = (/[?#&]lang=(fr|en)/.exec(U()) || [])[1]; if (hl && hl !== lang) setLang(hl); var a = hashAt(), k = runAt(a), r = RUNS[cur]; if (k < 0 || (r && r.s === a.s && view === a.v)) return; show(k, 'start', a.v && RUNS[k].items.some(function (it) { return it.v === a.v; }) ? a.v : null, { api: true }); });
  place(); setLang(lang);
  var startAt = hashAt(), startK = runAt(startAt);
  if (!RUNS.length) stage.appendChild(el('div', 'miss', 'Aucun chapitre dans l’ordre.'));
  else if (startK >= 0) show(startK, 'start', startAt.v && RUNS[startK].items.some(function (it) { return it.v === startAt.v; }) ? startAt.v : null, { api: true });
  else show(0, 'start', null, { api: true });
  drawPlay();
  window.Deck = {
    // Deck.param('subs', 'fr') / Deck.param('mode', null): another module (presenter, sync) writes its setting into the URL.
    param: function (k, v) { writeParam(k, v); },
    pause: function () { if (playable()) Presenter.pause(); else setPaused(true); }, play: function () { if (playable()) Presenter.play(); else setPaused(false); },
    on: function (fn) { subs.push(fn); return function () { subs = subs.filter(function (x) { return x !== fn; }); }; },
    // Expected length (ms) of the transition played when "next" leaves slide `a` for slide `b`.
    transitionMs: function (a, b) { var A = D.slides[a] || {}, B = D.slides[b] || {}; if (a === b) return 0; if (still.matches) return 0; return A.exit && A.exit === B.entry ? (A.exitMs || 0) + (B.entryOwn ? 80 : 60 + UNFOLD * .65) : FOLD + HOLD + UNFOLD; },
    state: function () { return { run: cur, slide: RUNS[cur] && RUNS[cur].s, view: view, items: items.length, on: items.filter(function (x) { return x.on; }).length, transition: T ? T.phase : '', paused: playable() ? pstate().mode !== 'playing' : paused, playing: playing(), section: secs[openAt] && secs[openAt].s }; },
    encode: function () { return encode(items); }, items: function () { return items; },
    // Deck.hide(['usine', 'bio/1994']): the hidden list of the scenario changed (local editor) — applied at once, nothing is stored.
    hide: function (hid) { var sc = window.PRESENTER_SCENARIO, drop = (sc && sc.drop) || [], base = {}; hid = hid || []; if (sc) sc.hidden = hid; defaults().forEach(function (x) { base[x.s + '/' + x.v] = x.on; });
      items.forEach(function (it) { var k = it.s + '/' + it.v; it.on = !!base[k] && drop.indexOf(k) < 0 && hid.indexOf(k) < 0 && hid.indexOf(it.s) < 0; });
      var r = RUNS[cur], s = r && r.s, v = view; RUNS = runs(items); var k = RUNS.findIndex(function (x) { return x.s === s && x.items.some(function (it) { return it.v === v; }); });
      if (k >= 0) { cur = k; send(s, { type: 'sequence', views: RUNS[k].items.map(function (it) { return it.v; }) }); }
      else if (RUNS.length) { // the chapter on screen is hidden now: the next one that is shown, else the one before it
        var i0 = items.findIndex(function (it) { return it.s === s && it.v === v; }), nx = null, j;
        for (j = i0 + 1; i0 >= 0 && j < items.length && !nx; j++) if (items[j].on) nx = items[j];
        for (j = i0 - 1; j >= 0 && !nx; j--) if (items[j].on) nx = items[j];
        var k2 = nx ? RUNS.findIndex(function (x) { return x.items.indexOf(nx) >= 0; }) : -1;
        if (k2 >= 0) { by('api'); show(k2, 'start', nx.v, { api: true }); } else show(Math.min(cur, RUNS.length - 1), 'start'); }
      emit({ type: 'order' }); draw(); },
    scenarioGo: null, // (name) => …: set by a module that switches the scenario in place; else a choice loads the page
    scenarios: function () { drawScn(); return scnList(); }, scenarioMenu: function (b, first) { scnMenu(b, first, false); }, // the list changed (local editor: a fork, a rename): the icon follows
    next: function () { nav('next', 'api'); }, prev: function () { nav('prev', 'api'); },
    nextSlide: function () { nextSlide('api'); }, prevSlide: function () { prevSlide('api'); },
    requestHome: requestHome, goHome: goHome, toggleHelp: toggleHelp,
    toggleFullscreen: toggleFs, isFullscreen: isFs, isMobile: function () { return MOB; },
    // Deck.go('usine') or Deck.go('usine', 'y26'): the first run of the running order that holds it.
    go: function (s, v, step, opt) { var k = RUNS.findIndex(function (r) { return r.s === s && (v == null || r.items.some(function (it) { return it.v === String(v); })); }); if (k < 0 && v != null) k = RUNS.findIndex(function (r) { return r.s === s; }); if (k < 0) return false; by('api'); show(k, 'start', v == null ? null : String(v), { api: true, settle: !!(opt && opt.settle) }); if (step != null && v != null) send(s, { type: 'goto', view: String(v), step: step }); return true; },
    // What the header shows: one section per run, the open one with its entries.
    header: function () { return { level: +hd.dataset.lv, sections: secs.map(function (x, k) { return { slide: x.s, label: x.b.querySelector('.lf').textContent, open: k === openAt, items: x.its.map(function (i) { return { label: i.label || i.el.textContent, on: i.el.classList.contains('on'), slide: i.s }; }), more: x.more.map(function (i) { return i.label; }) }; }), tools: toolEls.filter(Boolean).length }; }
  };
})();
