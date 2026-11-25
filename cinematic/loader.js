// Mode cinématique: loader (about 4 KB, the only file the normal deck loads).
// Ctrl+Shift+X morphs the current chapter into the 3D world and back; Esc also returns.
// Nothing else is fetched, parsed or allocated until the shortcut is first pressed.
// Include after deck.js:  <script src="cinematic/loader.js" defer></script>     (see cinematic/README.md)
(function () {
  'use strict';
  if (window.Cinematic) return;
  var me = document.currentScript, base = me && me.src ? me.src.replace(/[^/]*$/, '') : 'cinematic/';
  var cfg = { src: (me && me.dataset.src) || base + 'dist/cinematic.js', stage: (me && me.dataset.stage) || '#stage', quality: me && me.dataset.quality, force: /[#&?]cine-force/.test(location.href), avatar: (me && me.dataset.avatar) || '', key: (me && me.dataset.key) || 'KeyX' };
  var inst = null, loading = null, failed = null, timer = 0, t0 = 0;
  var FR = function () { return (document.documentElement.lang || 'fr').slice(0, 2) !== 'en'; };
  function toast(text) {
    var t = document.getElementById('cine-msg'); if (!t) { t = document.createElement('div'); t.id = 'cine-msg'; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:50%;bottom:8vh;transform:translateX(-50%);z-index:20;background:rgba(11,13,50,.94);color:#fff;font:15px/1.4 Inter,system-ui,sans-serif;padding:10px 18px;border-radius:8px;pointer-events:none'; document.body.appendChild(t); }
    t.textContent = text; t.style.display = 'block'; clearTimeout(t._t); t._t = setTimeout(function () { t.style.display = 'none'; }, 4200);
  }
  function unavailable() { toast(FR() ? 'Mode cinématique indisponible sur cette machine.' : 'Cinematic mode is not available on this machine.'); }
  function frameEl() { return document.querySelector(cfg.stage + ' iframe.on'); }
  var subByView = {};
  function chapter() { try { var s = window.Deck && window.Deck.state(); if (s && s.slide) return { slide: s.slide, view: s.view, sub: subByView[s.slide + '/' + s.view] || 0 }; } catch (e) { /* no deck */ } return { slide: null, view: null, sub: 0 }; }
  function send(type, extra) { var f = frameEl(), c = chapter(); if (!f || !f.contentWindow) return; var m = { slide: c.slide, type: type }; if (extra) for (var k in extra) m[k] = extra[k]; f.contentWindow.postMessage(m, '*'); }
  function lang() { return FR() ? 'fr' : 'en'; }
  var lastCueAt = 0;
  function relayPresenterLog() {
    if (!inst || !window.Presenter || !window.Presenter.log) return;
    var lg = window.Presenter.log(); if (!lg || !lg.length) return;
    for (var i = lg.length - 1; i >= 0; i--) {
      var e = lg[i]; if (e.at <= lastCueAt) break;
      if (e.type === 'send' && e.msg && (e.msg.type === 'clip' || e.msg.type === 'beat')) {
        lastCueAt = e.at;
        inst.presenter(Object.assign({ source: 'presenter' }, e.msg));
        break;
      }
    }
    if (lg.length && lg[lg.length - 1].at > lastCueAt) lastCueAt = lg[lg.length - 1].at;
  }
  function sync() { // while the mode is on: follow the deck (chapter, language) and keep the keyboard on the deck page
    if (!inst) return; var c = chapter(); inst.setChapter(c.slide, c.view, c.sub); if (inst.lang !== lang()) inst.setLang(lang());
    relayPresenterLog();
    var a = document.activeElement; if (inst.active && a && a.tagName === 'IFRAME') { var r = document.querySelector('.cine-root'); if (r) r.focus({ preventScroll: true }); }
  }
  function watch(on) { clearInterval(timer); timer = on ? setInterval(sync, 200) : 0; }
  function create() {
    try {
      inst = window.__CinematicModule.create({ stageEl: document.querySelector(cfg.stage), chapter: chapter, getLang: lang, lang: lang(), send: send, quality: cfg.quality, force: cfg.force, avatar: window.__CINE_AVATAR ? { buffer: window.__CINE_AVATAR } : null,
        onChange: function (on) { watch(on); if (on) sync(); },
        onHidden: function () { watch(false); var f = frameEl(); if (f) try { f.focus(); } catch (e) { /* ignore */ } },
        onRelease: function () { if (inst && !inst.active) { inst.destroy(); inst = null; watch(false); } } });   // frees the GPU memory two minutes after leaving
      api.loadMs = Math.round(performance.now() - t0);
    } catch (e) { inst = null; if (e && e.unavailable) { failed = e.message; unavailable(); } else { failed = String(e && e.message || e); console.error('[cinematic]', e); unavailable(); } }
    return inst;
  }
  function script(src) { return new Promise(function (ok, no) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { no(new Error('cannot load ' + src)); }; document.head.appendChild(s); }); }
  function load() {
    if (inst) return Promise.resolve(inst); if (failed) { unavailable(); return Promise.resolve(null); }
    if (!loading) { t0 = performance.now(); loading = (cfg.avatar ? script(cfg.avatar).catch(function () {}) : Promise.resolve()).then(function () { return window.__CinematicModule ? null : script(cfg.src); }).then(create, function (e) { failed = e.message; console.error('[cinematic]', e); unavailable(); return null; }).then(function (i) { loading = null; return i; }); }
    return loading;
  }
  var lastToggle = 0;
  function toggle() { var n = Date.now(); if (n - lastToggle < 250) return Promise.resolve(!!(inst && inst.active)); lastToggle = n; return load().then(function (i) { if (i) i.toggle(); return !!(i && i.active); }); }
  function isKey(e) { return e.code === cfg.key && e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey; }
  function onKey(e) {
    if (isKey(e)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) toggle(); return; }
    if (!inst || !inst.active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Home' || e.key === 'End') { send('enter', { from: e.key === 'End' ? 'end' : 'start' }); e.preventDefault(); }
    else if (e.key === 'l' || e.key === 'L') { var b = document.getElementById('lang'); if (b) b.click(); }
  }
  window.addEventListener('keydown', onKey, true);
  // https: slides are same-origin, the shortcut also works while the focus is inside a slide
  // Tablets have no keyboard: three quick taps (or clicks) at the same spot, on the slide or in the 3D view, toggle the mode.
  // Taps on controls (buttons, links, fields, the header) do not count, so clicking « next » three times stays a navigation.
  var taps = [];
  function onTap(e) {
    if (e.button > 0) return; var t = e.target, el = t && t.closest ? t.closest('button,a,input,select,textarea,label,summary,[role=button],[contenteditable],#hd,#bar') : null; if (el) { taps = []; return; }
    var v = e.view || window, n = (v.performance && v.performance.timeOrigin ? v.performance.timeOrigin + e.timeStamp : Date.now()), x = e.screenX, y = e.screenY; taps = taps.filter(function (p) { return n - p.t < 800 && Math.abs(p.x - x) < 40 && Math.abs(p.y - y) < 40; }); taps.push({ t: n, x: x, y: y });
    if (taps.length >= 3) { taps = []; toggle(); }
  }
  window.addEventListener('pointerup', onTap, true);
  function hook(f) { var h = function () { try { var w = f.contentWindow; w.addEventListener('pointerup', onTap, true); w.addEventListener('keydown', function (e) { if (isKey(e)) { e.preventDefault(); if (!e.repeat) toggle(); } }, true); w.addEventListener('message', function (ev) { var m = ev.data; if (!m || typeof m !== 'object' || m._fromCine) return; if ((m.type === 'clip' || m.type === 'beat') && inst) { lastCueAt = performance.now(); inst.presenter(Object.assign({ source: 'presenter' }, m)); } }); } catch (e) { /* file://: see slide-bridge.js and the hot corner */ } }; f.addEventListener('load', h); h(); }
  function scan() { var st = document.querySelector(cfg.stage); if (!st) return; Array.prototype.forEach.call(st.querySelectorAll('iframe'), function (f) { if (!f._cine) { f._cine = 1; hook(f); } }); }
  var st = document.querySelector(cfg.stage); if (st && window.MutationObserver) new MutationObserver(scan).observe(st, { childList: true }); scan();
  // file://: a slide that carries slide-bridge.js forwards the shortcut; the presenter page forwards its clock
  window.addEventListener('message', function (ev) {
    var m = ev.data; if (!m || typeof m !== 'object') return;
    if (m.source === 'slide' && (m.type === 'state' || m.type === 'ready') && m.slide && m.view && m.sub != null) subByView[m.slide + '/' + m.view] = m.sub;
    if (m.source === 'slide' && m.type === 'cinematic-toggle') toggle();
    else if (m.source === 'slide' && (m.type === 'clip-sub' || m.type === 'clip-end')) {
      if (m.type === 'clip-end') subByView['decision/blind'] = 1;
      if (inst && inst.active) inst.presenter(m);
    }
    else if (m.source === 'slide' && inst && inst.active) { setTimeout(sync, 0); if (m.type === 'state' && m.sub != null && inst.setSub) inst.setSub(m.sub); }
    else if (m.source === 'presenter' && inst) inst.presenter(m);
  });
  // without any change to the slides: three quick clicks in the bottom-left corner (24 px, invisible)
  var corner = document.createElement('div'); corner.style.cssText = 'position:fixed;left:0;bottom:0;width:24px;height:24px;z-index:6;opacity:0'; corner.setAttribute('aria-hidden', 'true'); var clicks = [];
  corner.addEventListener('click', function () { var n = Date.now(); clicks = clicks.filter(function (t) { return n - t < 900; }); clicks.push(n); if (clicks.length >= 3) { clicks = []; toggle(); } });
  (document.body || document.documentElement).appendChild(corner);
  var api = window.Cinematic = { toggle: toggle, enter: function () { return load().then(function (i) { return !!(i && i.enter()); }); }, exit: function () { if (inst) inst.exit(); }, stats: function () { return inst ? inst.stats() : { loaded: false, failed: failed }; }, get instance() { return inst; }, get failed() { return failed; }, loadMs: 0, config: cfg };
  if (/[?#&]cine=1/.test(location.search + '&' + location.hash)) window.addEventListener('load', function () { setTimeout(function () { api.enter(); }, 600); });
})();
