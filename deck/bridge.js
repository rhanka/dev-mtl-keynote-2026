// Deck bridge: inlined by tools/build-site.mjs at the end of every published slide.
// A slide runs in an iframe that is another origin on file://, so the deck cannot reach into it. This script is the
// slide-side half of the deck header. It does nothing while the slide is opened alone, and nothing until a deck asks.
//   deck -> slide   { type: 'chrome', header: false, space }   hide the slide's own header (its 100 px stay reserved);
//                                                       space: true = Space is the deck's play / pause, not the slide's "next"
//                   { type: 'tool', index }             click the nth header control (play, sound, ...)
//                   { type: 'mode', paused, stop }          deck paused / playing, for a slide whose page API was named in
//                                                       'chrome' (api: 'BioSlide'): step mode on (setHold); stop: playback halts now
//                   { type: 'nav', index }              click the nth header entry
//   slide -> deck   { source: 'slide', bridge: 1, type: 'bridge' }                       the bridge is listening
//                   { ..., type: 'header', nav: [...], active, tools: [...] }             after every header change
//                   { ..., type: 'key', key, handled, shift }                             keys the deck cares about
//                   { ..., type: 'pointer' }                                              a press inside the slide (the narration pauses)
//                   { source: 'slide', type: 'cinematic-toggle' }                         Ctrl+Shift+X (see cinematic/)
(function () {
  'use strict';
  if (window.parent === window || window.__deckBridge) return; window.__deckBridge = 1;
  var hosted = false, space = false, apiName = '', last = '', timer = 0, seen = null, mo = null;
  function post(m) { m.source = 'slide'; m.bridge = 1; try { window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } }
  function header() { return document.querySelector('.ss-header') || document.querySelector('body header'); }
  function navItems(h) { return Array.prototype.slice.call(h.querySelectorAll('nav button, nav a')); }
  function tools(h) { return Array.prototype.filter.call(h.querySelectorAll('button'), function (b) { return !b.closest('nav') && !b.classList.contains('ss-logo') && !b.classList.contains('ss-lang'); }); }
  function isOn(b) { return b.classList.contains('is-on') || b.classList.contains('is-active') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-current') === 'true'; }
  function report() {
    timer = 0; var h = header(); if (!h) return;
    if (h !== seen) { seen = h; if (mo) mo.disconnect(); mo = new MutationObserver(soon); mo.observe(h, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'title', 'aria-pressed', 'aria-current', 'disabled', 'hidden'] }); }
    var active = -1, groups = [];
    var nav = navItems(h).map(function (b, i) { var on = isOn(b); if (on && active < 0) active = i; return { label: (b.textContent || '').trim(), title: b.title || '', active: on }; });
    var tl = tools(h).map(function (b) {
      var g = b.parentElement && b.parentElement.getAttribute('role') === 'group' ? b.parentElement : null, gi = g ? groups.indexOf(g) : -1; if (g && gi < 0) { groups.push(g); gi = groups.length - 1; }
      var svg = b.querySelector('svg');
      return { svg: svg ? svg.outerHTML : '', text: svg ? '' : (b.textContent || '').trim(), title: b.title || b.getAttribute('aria-label') || '', on: isOn(b), off: !!b.disabled, group: gi, groupLabel: g ? g.getAttribute('aria-label') || '' : '' };
    });
    var m = { type: 'header', nav: nav, active: active, tools: tl }, sig = JSON.stringify(m);
    if (sig !== last) { last = sig; post(m); }
  }
  function soon() { if (!timer) timer = setTimeout(report, 30); }
  function host() {
    if (!hosted) {
      hosted = true;
      var st = document.createElement('style'); st.setAttribute('data-deck-bridge', '');
      st.textContent = '.ss-header,body>header{visibility:hidden!important;pointer-events:none!important}';
      (document.head || document.documentElement).appendChild(st);
      document.documentElement.setAttribute('data-deck', '1');
    }
    last = ''; report();
  }
  window.addEventListener('message', function (ev) {
    var m = ev.data; if (!m || typeof m !== 'object' || ev.source !== window.parent) return;
    if (m.type === 'chrome' && m.header === false) { space = !!m.space; apiName = typeof m.api === 'string' ? m.api : ''; host(); }
    else if (!hosted) return;
    else if (m.type === 'mode') { var a = apiName && window[apiName]; try { if (a && a.setHold) a.setHold(!!m.paused); if (a && m.paused && m.stop && a.pause) a.pause(); } catch (e) { /* slide not started yet */ } }
    else if (m.type === 'tool' || m.type === 'nav') { var h = header(), b = h && (m.type === 'tool' ? tools(h) : navItems(h))[m.index]; if (b) b.click(); soon(); }
  });
  // Keys. Capture phase: deck navigation keys belong to the deck so each key triggers exactly one action
  // (no double firing between slide iframe, deck, presenter and sync).
  function typing(e) { var t = e.target; return t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable); }
  function inScrollPanel(t) {
    while (t && t !== document.body && t !== document.documentElement) {
      if (t.classList && (t.classList.contains('is-open') || t.getAttribute('role') === 'dialog')) {
        if (t.scrollHeight > t.clientHeight + 4) return true;
      }
      t = t.parentElement;
    }
    return false;
  }
  window.addEventListener('keydown', function (e) {
    if (!hosted) return;
    if (e.code === 'KeyX' && e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey) { e.preventDefault(); e.stopImmediatePropagation(); if (!e.repeat) window.parent.postMessage({ source: 'slide', type: 'cinematic-toggle' }, '*'); return; }
    if (e.ctrlKey || e.metaKey || typing(e)) return;
    if (e.altKey) {
      if (e.code === 'Comma' || e.code === 'Period') {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!e.repeat) post({ type: 'key', key: e.code === 'Period' ? 'ArrowDown' : 'ArrowUp', handled: false, shift: false });
      }
      return;
    }
    var k = e.key, btnFocus = !!(e.target && /^(BUTTON|A)$/.test(e.target.tagName));
    if (k === ' ' && space && !btnFocus) k = 'k';
    if (k === 'o' || k === 'O' || k === 'l' || k === 'L' || k === 'k' || k === 'K' || k === '?') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) post({ type: 'key', key: k === '?' ? '?' : k.toLowerCase(), handled: false, shift: false });
      return;
    }
    if (k === 'Home') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) post({ type: 'key', key: 'Home', handled: false, shift: false });
      return;
    }
    if (k === 'ArrowRight' || k === 'ArrowLeft') {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) post({ type: 'key', key: k, handled: false, shift: !!e.shiftKey });
      return;
    }
    if ((k === 'PageDown' || k === 'PageUp' || k === 'ArrowDown' || k === 'ArrowUp') && !inScrollPanel(e.target)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) post({ type: 'key', key: k, handled: false, shift: !!e.shiftKey });
      return;
    }
    if (k === 'Escape') setTimeout(function () { post({ type: 'key', key: k, handled: e.defaultPrevented, shift: !!e.shiftKey }); }, 0);
  }, true);
  window.addEventListener('pointerdown', function (e) { if (hosted && e.isTrusted) post({ type: 'pointer' }); }, true);
  post({ type: 'bridge' });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { if (hosted) report(); });
})();
