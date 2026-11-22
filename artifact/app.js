(function () {
  'use strict';
  var KITS = window.KD_KITS || [];
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function mmss(min) {
    var s = Math.round(min * 60);
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  // ---------- Slide kit viewer ----------
  var state = { kit: 0, i: 0, withModules: true };
  function slides() {
    var k = KITS[state.kit];
    if (!k) return [];
    return k.slides.filter(function (s) { return state.withModules || !s.drop; });
  }
  function totals(k) {
    var core = 0, mod = 0;
    k.slides.forEach(function (s) { if (s.drop) mod += s.min; else core += s.min; });
    return { core: core, mod: mod };
  }
  function renderTabs() {
    var host = $('kit-tabs');
    host.textContent = '';
    KITS.forEach(function (k, idx) {
      var b = el('button', 'st-button st-button--sm ' + (idx === state.kit ? 'st-button--primary' : 'st-button--secondary'), k.short);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(idx === state.kit));
      b.addEventListener('click', function () { state.kit = idx; state.i = 0; renderAll(); });
      host.appendChild(b);
    });
  }
  function renderSlide() {
    var list = slides();
    var k = KITS[state.kit];
    if (!k || !list.length) return;
    if (state.i >= list.length) state.i = list.length - 1;
    var s = list[state.i];
    var start = 0;
    for (var j = 0; j < state.i; j++) start += list[j].min;
    var total = list.reduce(function (a, b) { return a + b.min; }, 0);

    var frame = $('slide-frame');
    frame.classList.toggle('kd-slide--drop', !!s.drop);
    $('slide-meta-left').textContent = k.title;
    $('slide-meta-right').textContent = (state.i + 1) + ' / ' + list.length + (s.drop ? ' · module ' + s.drop + ' (supprimable)' : '');
    $('slide-title').textContent = s.t;
    $('slide-sub').textContent = s.s || '';
    $('slide-sub').hidden = !s.s;
    $('slide-visual').textContent = s.v ? 'Visuel : ' + s.v : '';
    $('slide-visual').hidden = !s.v;
    $('slide-foot').textContent = s.src ? 'Source : ' + s.src : '';
    $('slide-notes').textContent = s.n || '';
    $('slide-time').textContent = mmss(start) + ' → ' + mmss(start + s.min) + ' (' + mmss(s.min) + ') · total ' + mmss(total);
    $('slide-ing').textContent = s.ing ? 'Ingrédients : ' + s.ing : '';

    var bar = $('slide-bar');
    bar.textContent = '';
    list.forEach(function (x, idx) {
      var seg = el('span');
      seg.setAttribute('data-w', String(Math.max(1, Math.min(10, Math.round(x.min * 2)))));
      if (x.drop) seg.classList.add('is-drop');
      if (idx === state.i) seg.classList.add('is-current');
      seg.title = (idx + 1) + '. ' + x.t;
      seg.addEventListener('click', function () { state.i = idx; renderSlide(); });
      bar.appendChild(seg);
    });
    $('slide-prev').disabled = state.i === 0;
    $('slide-next').disabled = state.i === list.length - 1;
  }
  function renderSummary() {
    var k = KITS[state.kit];
    if (!k) return;
    var t = totals(k);
    $('kit-thesis').textContent = k.thesis;
    $('kit-timing').textContent = 'Cœur ' + mmss(t.core) + ' · modules supprimables ' + mmss(t.mod) + ' · total ' + mmss(t.core + t.mod);
    $('kit-handoff').textContent = k.handoff;
    var tb = $('kit-table');
    tb.textContent = '';
    var acc = 0;
    k.slides.forEach(function (s, idx) {
      var tr = el('tr');
      tr.appendChild(el('td', null, String(idx + 1)));
      tr.appendChild(el('td', null, mmss(acc)));
      acc += s.min;
      tr.appendChild(el('td', null, s.drop ? 'Module ' + s.drop : 'Cœur'));
      var c = el('td');
      c.appendChild(el('strong', null, s.t));
      if (s.s) { c.appendChild(document.createElement('br')); c.appendChild(document.createTextNode(s.s)); }
      tr.appendChild(c);
      tr.appendChild(el('td', null, s.n || ''));
      tr.appendChild(el('td', null, s.src || '—'));
      tb.appendChild(tr);
    });
  }
  function renderAll() { renderTabs(); renderSummary(); renderSlide(); }

  function initKits() {
    if (!$('kit-tabs') || !KITS.length) return;
    $('slide-prev').addEventListener('click', function () { if (state.i > 0) { state.i--; renderSlide(); } });
    $('slide-next').addEventListener('click', function () { if (state.i < slides().length - 1) { state.i++; renderSlide(); } });
    $('kit-modules').addEventListener('change', function (e) { state.withModules = e.target.checked; state.i = 0; renderSlide(); });
    $('slide-frame').addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); $('slide-next').click(); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); $('slide-prev').click(); }
    });
    $('slide-full').addEventListener('click', function () { var f = $('slide-frame'); if (f.requestFullscreen) f.requestFullscreen(); f.focus(); });
    renderAll();
  }

  // ---------- Local answer composer (never records approval) ----------
  function initAnswer() {
    var btn = $('answer-copy');
    if (!btn) return;
    btn.addEventListener('click', function () {
      var lines = ['Réponse au dossier keynote /dev/mtl 2026 :'];
      document.querySelectorAll('[data-q]').forEach(function (fs) {
        var q = fs.getAttribute('data-q');
        var picked = fs.querySelector('input:checked');
        lines.push(q + ' : ' + (picked ? picked.value : '(pas de choix)'));
      });
      var note = $('answer-note').value.trim();
      if (note) lines.push('Remarques : ' + note);
      var text = lines.join('\n');
      var out = $('answer-status');
      function done(ok) { out.textContent = ok ? 'Réponse copiée : colle-la dans la session.' : 'Copie impossible ; texte affiché ci-dessous.'; $('answer-preview').textContent = text; $('answer-preview').hidden = false; }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
      else done(false);
    });
  }

  function init() { initKits(); initAnswer(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
