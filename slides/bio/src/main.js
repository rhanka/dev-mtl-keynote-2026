// Slide wiring: 16:9 stage, dev/mtl header ("My bio" + the seven years), playhead, keyboard / clicker /
// mouse / touch, key papers panel, original WebAudio score, host API (same contract as the other slides).
(function () {
  'use strict';
  var W = 1920, H = 1080, ID = 'bio', NS = 'slide';
  var D = window.BIO_DATA;
  var el = function (tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; };
  var ease = function (t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; };
  var ICON = {
    play: '<svg viewBox="0 0 24 24"><path d="M7 4l14 8-14 8z" fill="currentColor"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor"/></svg>',
    sound: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M15.5 8.5a5 5 0 010 7M18 6a8.5 8.5 0 010 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    mute: '<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor"/><path d="M16 9l5 6M21 9l-5 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    papers: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 11h7M9 15h7M9 7h4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  };

  function start(root) {
    var params = new URLSearchParams(location.search), hp = new URLSearchParams(location.hash.replace(/^#/, ''));
    var reduced = (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) || params.get('motion') === 'reduce';
    var SEG = D.story.segments, ANIMS = D.story.anims.map(function (a) { return a.id; });
    var S = { lang: hp.get('lang') === 'fr' ? 'fr' : 'en', anim: ANIMS.indexOf(hp.get('anim')) >= 0 ? hp.get('anim') : D.story.default, t: 0, playing: false, scrub: null, hold: hp.get('hold') === '1', presenter: null, sound: false, papers: false, hidden: false, seg: 0 };
    function T(key, vars) { var t = D.terms[key]; if (!t) return key; var s = t[S.lang] != null ? t[S.lang] : t.en; if (vars && typeof s === 'string') s = s.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null ? vars[k] : m; }); return s; }

    // ---------- DOM (same skeleton and class names as the journee shell) ----------
    root.classList.add('ss-viewport');
    var stage = el('div', 'ss-stage');
    var surface = el('div', 'ss-surface'); surface.setAttribute('tabindex', '0'); surface.setAttribute('aria-label', 'Animated biography');
    var canvas = el('canvas', 'ss-canvas'); surface.appendChild(canvas);
    var header = el('header', 'ss-header');
    var logo = el('button', 'ss-logo', D.logo); logo.setAttribute('aria-label', 'Back to the start');
    var nav = el('nav', 'ss-nav'), tools = el('div', 'bio-tools'), langBtn = el('button', 'ss-lang');
    header.appendChild(logo); header.appendChild(nav); header.appendChild(tools); header.appendChild(langBtn);
    var bar = el('div', 'bio-bar'), barFill = el('div', 'bio-bar__fill'), barTicks = el('div', 'bio-bar__ticks'); bar.appendChild(barFill); bar.appendChild(barTicks);
    var clock = el('div', 'bio-clock'), papers = el('aside', 'bio-papers'), fpsBox = el('div', 'ss-fps'), note = el('div', 'bio-note');
    [surface, papers, bar, clock, note, header, fpsBox].forEach(function (n) { stage.appendChild(n); });
    root.appendChild(stage);
    function fit() { var k = Math.min(window.innerWidth / W, window.innerHeight / H); stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')'; }
    fit(); window.addEventListener('resize', fit);

    // ---------- renderer and scenes ----------
    var g = new window.BioGfx(canvas, { force2d: params.get('renderer') === '2d' });
    var scenes = window.BioScenes.create({ T: T, fig: D.fig, story: D.story, cfg: D.cfg });
    var AN = function () { return scenes.anims[S.anim]; };
    if (!g.webgl) note.classList.add('is-on');
    if (D.face) { var fim = new Image(); fim.onload = function () { g.setFace(fim); dirty = true; kick(); }; fim.src = D.face; }
    if (D.cover) { var im = new Image(); im.onload = function () { g.setImage(im); warm(); dirty = true; kick(); }; im.src = D.cover; }
    var holdLead = { tower: 0.5, walk: 1.4, ledger: 0.45 };
    // The walk: which periods are played, in which order (the host can replace it with a 'sequence' message).
    var SEQ = SEG.map(function (_, i) { return i; });
    function isDefault() { return SEQ.length === SEG.length && SEQ.every(function (v, i) { return v === i; }); }
    function segEnd(i) { return i >= SEG.length - 1 ? AN().total : AN().start[i + 1] - holdLead[S.anim]; }
    function walkEnd() { return isDefault() ? AN().total : segEnd(SEQ[SEQ.length - 1]); }
    function walkStart() { return AN().start[SEQ[0]]; }
    function nextInSeq(i) { var p = SEQ.indexOf(i), k; if (p >= 0) return p < SEQ.length - 1 ? SEQ[p + 1] : -1; for (k = 0; k < SEQ.length; k++) if (SEQ[k] > i) return SEQ[k]; return -1; }
    function prevInSeq(i) { var p = SEQ.indexOf(i), k; if (p >= 0) return p > 0 ? SEQ[p - 1] : -1; for (k = SEQ.length - 1; k >= 0; k--) if (SEQ[k] < i) return SEQ[k]; return -1; }
    function setSequence(views) {
      var idx = (views || []).map(function (v) { return SEG.indexOf(String(v)); }).filter(function (v) { return v >= 0; });
      var nextSeq = idx.length ? idx : SEG.map(function (_, i) { return i; });
      var same = nextSeq.length === SEQ.length && nextSeq.every(function (v, i) { return v === SEQ[i]; });
      SEQ = nextSeq;
      if (same) { refresh(); return; }
      S.scrub = null; S.playing = false; S.t = walkStart(); S.seg = scenes.locate(S.anim, S.t); audioStop(); refresh(); dirty = true; kick(); post(stateMsg());
    }
    function holdPoint(i) { var a = AN(); return i >= SEG.length - 1 ? a.total : a.start[i + 1] - holdLead[S.anim]; }

    // ---------- header ----------
    var navBtns = [], playBtn, soundBtn, papersBtn, animBtns = [];
    function buildNav() {
      nav.innerHTML = ''; navBtns = [];
      var aux = el('button', 'ss-nav__item ss-nav__item--aux'); aux.textContent = T('nav.bio'); aux.addEventListener('click', function () { seek(0, false); }); nav.appendChild(aux);
      SEG.forEach(function (y, i) { var b = el('button', 'ss-nav__item'); b.textContent = y; b.title = y + ' (' + (i + 1) + ')'; b.addEventListener('click', function () { seek(i, true); }); navBtns.push(b); nav.appendChild(b); });
      tools.innerHTML = ''; animBtns = [];
      playBtn = el('button', 'bio-btn'); playBtn.addEventListener('click', toggle); tools.appendChild(playBtn);
      soundBtn = el('button', 'bio-btn'); soundBtn.addEventListener('click', function () { setSound(!S.sound); }); tools.appendChild(soundBtn);
      if (D.cfg.papers) { papersBtn = el('button', 'bio-btn', ICON.papers); papersBtn.addEventListener('click', function () { setPapers(!S.papers); }); tools.appendChild(papersBtn); }
      var sw = el('div', 'bio-switch'); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', T('ui.anim'));
      ANIMS.forEach(function (id, i) { var b = el('button', 'bio-switch__b'); b.textContent = String(i + 1); b.title = T('ui.anim') + ' ' + (i + 1) + ': ' + T('anim.' + id) + ' (V)'; b.addEventListener('click', function () { setAnim(id); }); animBtns.push(b); sw.appendChild(b); });
      tools.appendChild(sw);
      langBtn.innerHTML = '<span class="' + (S.lang === 'en' ? 'on' : '') + '">EN</span><span class="' + (S.lang === 'fr' ? 'on' : '') + '">FR</span>';
      langBtn.title = S.lang === 'en' ? 'Passer en français (L)' : 'Switch to English (L)';
      note.textContent = T('ui.fallback');
      buildBar(); refresh(); buildPapers();
    }
    function buildBar() {
      var a = AN(); barTicks.innerHTML = '';
      SEG.forEach(function (y, i) { var s = el('span', 'bio-bar__tick'); s.style.left = (a.start[i] / a.total * 100) + '%'; s.style.width = (a.dur[i] / a.total * 100) + '%'; barTicks.appendChild(s); });
    }
    function refresh() {
      navBtns.forEach(function (b, i) { b.classList.toggle('is-active', i === S.seg); b.classList.toggle('is-off', SEQ.indexOf(i) < 0); });
      animBtns.forEach(function (b, i) { b.classList.toggle('is-on', ANIMS[i] === S.anim); });
      playBtn.innerHTML = S.playing ? ICON.pause : ICON.play; playBtn.title = T('ui.play'); playBtn.classList.toggle('is-on', S.playing);
      soundBtn.innerHTML = S.sound ? ICON.sound : ICON.mute; soundBtn.title = T('ui.sound'); soundBtn.classList.toggle('is-on', S.sound);
      if (papersBtn) { papersBtn.title = T('ui.papers'); papersBtn.classList.toggle('is-on', S.papers); }
      bar.classList.toggle('is-hold', S.hold);
    }

    // ---------- key papers of the era (off by default) ----------
    var ERA = SEG.map(Number).concat([9999]);
    function buildPapers() {
      papers.classList.toggle('is-on', S.papers && !!D.papers.length); if (!S.papers) return;
      var lo = ERA[S.seg], hi = ERA[S.seg + 1], list = D.papers.filter(function (p) { var y = +String(p.date).slice(0, 4); return y >= lo && y < hi; });
      var h = '<h3>' + esc(T('ui.papers.title')) + ' · ' + lo + (hi < 9999 && hi - 1 > lo ? '–' + (hi - 1) : '') + '</h3><ul>';
      list.slice(0, 6).forEach(function (p) { h += '<li><b>' + esc(String(p.date).slice(0, 4)) + '</b> <a href="' + esc(p.url) + '" target="_blank" rel="noopener">' + esc(p.short || p.title) + '</a><span>' + esc(p.authors.split(',').slice(0, 2).join(',') + (p.authors.split(',').length > 2 ? ' et al.' : '')) + (p.status && p.status !== 'verified' ? ' · ' + esc(p.status) : '') + '</span></li>'; });
      if (!list.length) h += '<li><span>—</span></li>';
      h += '</ul>' + (S.seg === 0 && D.cover && D.coverCredit ? '<p>' + esc(T('ui.credit.cover')) + ' <a href="' + esc(D.coverCredit) + '" target="_blank" rel="noopener">archive.org</a></p>' : '');
      papers.innerHTML = h;
    }
    function setPapers(on) { S.papers = on; refresh(); buildPapers(); }

    // ---------- playhead ----------
    var dirty = true, raf = 0, last = 0, wall = 0, frames = 0, fpsT = 0, fpsN = 0, worst = 0, fpsAvg = 0;
    function setPlaying(p) { if (S.playing === p) return; S.playing = p; if (!p) audioStop(); refresh(); post(stateMsg()); kick(); }
    function toggle() {
      if (S.scrub) { S.t = S.scrub.to; S.scrub = null; lastSched = S.t; dirty = true; } // finish the jump first, then toggle
      if (!S.playing && S.t >= walkEnd() - 0.01) S.t = walkStart();
      setPlaying(!S.playing);
    }
    function jumpTo(t, play) {
      t = clamp(t, 0, AN().total); audioStop();
      S.scrub = null; S.t = t; lastSched = S.t;
      if (play != null) S.playing = !!play;
      S.seg = scenes.locate(S.anim, S.t);
      refresh(); buildPapers(); setHash(); dirty = true; kick(); post(stateMsg());
    }
    function scrubTo(t, play) {
      t = clamp(t, 0, AN().total); audioStop();
      if (reduced) { S.t = t; S.scrub = null; } else S.scrub = { from: S.t, to: t, t0: performance.now(), dur: clamp(280 + Math.abs(t - S.t) * 22, 320, 900) };
      if (play != null) { S.playing = play; refresh(); }
      dirty = true; kick();
    }
    function seek(i, play) { i = clamp(i, 0, SEG.length - 1); jumpTo(AN().start[i], play == null ? S.playing : play); }
    function curSeg() { return scenes.locate(S.anim, S.scrub ? S.scrub.to : S.t); }
    function next() {
      var a = AN(), i = curSeg(), n = nextInSeq(i);
      if (!S.scrub && !S.playing && S.t <= a.start[i] + 0.05 && i === SEQ[0]) { setPlaying(true); return; }
      if (n < 0) {
        if (!S.scrub && !S.playing && S.t <= a.start[i] + 0.05) { setPlaying(true); return; }
        S.playing = false; audioStop(); edge('next'); return;
      }
      jumpTo(a.start[n], true);
    }
    function prev() {
      var i = curSeg(), p = prevInSeq(i);
      if (p < 0) { S.playing = false; audioStop(); edge('prev'); return; }
      jumpTo(segEnd(p), false);
    }
    function edge(dir) { bar.classList.remove('is-edge'); void bar.offsetWidth; bar.classList.add('is-edge'); post({ type: 'edge', direction: dir }); }
    function setAnim(id) {
      if (ANIMS.indexOf(id) < 0 || id === S.anim) return;
      var i = curSeg(), a0 = AN(), f = (S.t - a0.start[i]) / a0.dur[i]; S.anim = id; S.scrub = null; S.t = AN().start[i] + clamp(f, 0, 1) * AN().dur[i];
      if ((S.hold || S.presenter === false) && i < SEG.length - 1) S.t = Math.min(S.t, holdPoint(i));
      audioStop(); buildBar(); refresh(); setHash(); warm(); dirty = true; kick(); post(stateMsg());
    }
    function setLang(l) { if (l !== 'en' && l !== 'fr' || l === S.lang) return; S.lang = l; document.documentElement.lang = l; buildNav(); setHash(); warm(); dirty = true; kick(); }
    function setHold(h) { S.hold = h; refresh(); setHash(); }

    // Draw every string once without rendering, so that no text is rasterised in the middle of the animation.
    var warmT = 0;
    function warm() { clearTimeout(warmT); warmT = setTimeout(function () { var a = AN(); for (var t = 0; t <= a.total; t += 0.25) { g.begin(0, true); scenes.draw(g, S.anim, t, { wall: 0, reduced: reduced }); g.end(true); } dirty = true; kick(); }, 30); }

    function frame(now) {
      raf = 0; if (S.hidden) return;
      var dt = clamp((now - last) / 1000 || 0, 0, 0.1); last = now; wall += dt;
      var a = AN();
      if (S.scrub) { var k = (now - S.scrub.t0) / S.scrub.dur; if (k >= 1) { S.t = S.scrub.to; S.scrub = null; lastSched = S.t; post(stateMsg()); } else S.t = S.scrub.from + (S.scrub.to - S.scrub.from) * ease(clamp(k, 0, 1)); }
      else if (S.playing) {
        var before = S.t; S.t += dt;
        var i0 = scenes.locate(S.anim, before);
        var manual = S.presenter === false, hold = S.hold || manual;
        if (!isDefault()) { var se = segEnd(i0); if ((manual || before < se) && S.t >= se) { var nx = nextInSeq(i0); S.t = se; if (nx >= 0 && !hold) seek(nx, true); else setPlaying(false); } }
        else if (hold) { var hp2 = holdPoint(i0); if ((manual || before < hp2) && S.t >= hp2 && hp2 < a.total) { S.t = hp2; setPlaying(false); } }
        if (S.t >= a.total) { S.t = a.total; setPlaying(false); }
        if (S.playing) audioTick(before, S.t);
      }
      var seg = scenes.locate(S.anim, S.t);
      if (seg !== S.seg) { S.seg = seg; refresh(); buildPapers(); setHash(); if (!S.scrub) post(stateMsg()); } // during a jump the host only gets the arrival
      g.begin(reduced ? 0 : Math.floor(wall * 7), false);
      scenes.draw(g, S.anim, S.t, { wall: wall, reduced: reduced });
      g.end(false);
      barFill.style.width = (S.t / a.total * 100) + '%';
      clock.textContent = Math.floor(S.t) + ' / ' + Math.round(a.total) + ' s';
      frames++; fpsN++; if (dt * 1000 > worst) worst = dt * 1000;
      if (now - fpsT > 500) { fpsAvg = fpsN * 1000 / (now - fpsT); fpsBox.textContent = fpsAvg.toFixed(0) + ' fps · ' + g.stats().verts + ' v · ' + g.name; fpsN = 0; fpsT = now; }
      dirty = false;
      if (S.playing || S.scrub || !reduced) kick();
    }
    function kick() { if (!raf && !S.hidden && !S.disposed) { raf = requestAnimationFrame(frame); } }

    // ---------- original score (WebAudio, off by default) or the owner's own audio file ----------
    var AC = null, master = null, noise = null, lastSched = 0, tag = null, unitIdx = 0;
    var CH = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]]; // Am F C G (MIDI)
    var hz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
    function audioInit() {
      if (D.audio) { if (!tag) { tag = new Audio(D.audio); tag.volume = D.cfg.audio.volume == null ? 0.8 : D.cfg.audio.volume; } return; }
      if (AC) return; var Ctx = window.AudioContext || window.webkitAudioContext; if (!Ctx) return;
      AC = new Ctx(); var comp = AC.createDynamicsCompressor(); master = AC.createGain(); master.gain.value = 0.55; master.connect(comp); comp.connect(AC.destination);
      var n = AC.sampleRate * 0.3; noise = AC.createBuffer(1, n, AC.sampleRate); var d = noise.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    }
    function tone(at, f, dur, type, vol, f2) { var o = AC.createOscillator(), v = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, at + dur); v.gain.setValueAtTime(0.0001, at); v.gain.exponentialRampToValueAtTime(vol, at + 0.008); v.gain.exponentialRampToValueAtTime(0.0001, at + dur); o.connect(v); v.connect(master); o.start(at); o.stop(at + dur + 0.02); }
    function hiss(at, dur, vol, freq, q) { var s = AC.createBufferSource(), f = AC.createBiquadFilter(), v = AC.createGain(); s.buffer = noise; f.type = q ? 'bandpass' : 'highpass'; f.frequency.value = freq; if (q) f.Q.value = q; v.gain.setValueAtTime(vol, at); v.gain.exponentialRampToValueAtTime(0.0001, at + dur); s.connect(f); f.connect(v); v.connect(master); s.start(at); s.stop(at + dur + 0.02); }
    function audioTick(t0, t1) {
      if (!S.sound) return; var a = AN();
      if (tag) { var pos = t1 - (D.cfg.audio.startAt || 0) + (D.cfg.audio.beatOffset || 0); if (pos < 0 || pos > (tag.duration || 1e9)) { if (!tag.paused) tag.pause(); return; } if (tag.paused) { tag.currentTime = pos; tag.play().catch(function () {}); } else if (Math.abs(tag.currentTime - pos) > 0.2) tag.currentTime = pos; return; }
      if (!AC) return; if (AC.state === 'suspended') AC.resume();
      var look = 0.12, from = Math.max(lastSched, t0), to = t1 + look, beat = 60 / D.cfg.bpm, step = beat / 2, n;
      var at = function (t) { return AC.currentTime + Math.max(0, t - t1); };
      for (n = Math.ceil(from / step); n * step < to; n++) {
        var t = n * step, bar = Math.floor(n / 8), s8 = n % 8, ch = CH[bar % 4], seg = scenes.locate(S.anim, t), full = seg >= 5, big = seg >= 6;
        if (s8 === 0) tone(at(t), hz(ch[0] - 24), beat * (full ? 0.9 : 1.8), 'triangle', 0.5);
        if (!full) { if (s8 % 2 === 0) tone(at(t), hz(ch[(s8 / 2) % 3] + 12), 0.5, 'sine', 0.16); }
        else {
          if (s8 % 2 === 0) tone(at(t), 130, 0.16, 'sine', 0.9, 42);
          else hiss(at(t), 0.05, 0.16, 7000);
          if (big && (s8 === 2 || s8 === 6)) hiss(at(t), 0.14, 0.4, 1800, 1.2);
          if (big && s8 % 2) tone(at(t), hz(ch[0] - 12), 0.14, 'square', 0.1);
          tone(at(t), hz(ch[(n * 2 + bar) % 3] + 12 + (big && s8 > 3 ? 12 : 0)), 0.22, 'triangle', 0.12);
        }
      }
      var PENTA = [0, 3, 5, 7, 10, 12, 15, 17];
      for (n = 0; n < a.units.length; n++) { var ut = a.units[n].t; if (ut >= to) break; if (ut >= from) tone(at(ut), hz(72 + PENTA[n % 8]), 0.09, a.units[n].kind === 'p' ? 'square' : 'sine', a.units[n].kind === 'p' ? 0.07 : 0.14); }
      for (n = 0; n < 6; n++) { var ct = a.careerAt[n]; if (ct >= from && ct < to) { tone(at(ct), 90, 0.25, 'sine', 0.8, 40); hiss(at(ct), 0.08, 0.2, 900, 0.8); } }
      lastSched = to;
    }
    function audioStop() { lastSched = S.scrub ? S.scrub.to : S.t; if (tag && !tag.paused) tag.pause(); }
    function setSound(on) { S.sound = on; if (on) { audioInit(); if (AC && AC.state === 'suspended') AC.resume(); lastSched = S.t; } else if (tag) tag.pause(); refresh(); }

    // ---------- input ----------
    function onKey(ev) {
      if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      var k = ev.key, done = true;
      if (k === 'ArrowRight' || k === 'ArrowDown' || k === 'PageDown' || k === 'Enter') next();
      else if (k === 'ArrowLeft' || k === 'ArrowUp' || k === 'PageUp' || k === 'Backspace') prev();
      else if (k === ' ') toggle();
      else if (k === 'Home') scrubTo(walkStart(), false); else if (k === 'End') scrubTo(walkEnd(), false);
      else if (k >= '1' && k <= '7') seek(+k - 1, true);
      else if (k === 'l' || k === 'L') setLang(S.lang === 'en' ? 'fr' : 'en');
      else if (k === 'm' || k === 'M') setSound(!S.sound);
      else if (k === 'k' || k === 'K') setPapers(!S.papers);
      else if (k === 'h' || k === 'H') setHold(!S.hold);
      else if (k === 'v' || k === 'V') setAnim(ANIMS[(ANIMS.indexOf(S.anim) + 1) % ANIMS.length]);
      else if (k === 'p' || k === 'P') fpsBox.classList.toggle('is-on');
      else if (k === 'Escape') setPapers(false);
      else done = false;
      if (done) ev.preventDefault();
    }
    window.addEventListener('keydown', onKey);
    var down = null;
    surface.addEventListener('pointerdown', function (ev) { down = { x: ev.clientX, y: ev.clientY, t: performance.now() }; });
    surface.addEventListener('pointerup', function (ev) {
      if (!down) return; var dx = ev.clientX - down.x, dy = ev.clientY - down.y; down = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) { if (dx < 0) next(); else prev(); } else if (Math.abs(dx) < 12 && Math.abs(dy) < 12) next();
    });
    function barSeek(ev) { var r = bar.getBoundingClientRect(); scrubTo(clamp((ev.clientX - r.left) / r.width, 0, 1) * AN().total, S.playing); }
    var dragging = false;
    bar.addEventListener('pointerdown', function (ev) { dragging = true; bar.setPointerCapture(ev.pointerId); barSeek(ev); });
    bar.addEventListener('pointermove', function (ev) { if (dragging) { var r = bar.getBoundingClientRect(); S.scrub = null; S.t = clamp((ev.clientX - r.left) / r.width, 0, 1) * AN().total; audioStop(); dirty = true; kick(); } });
    bar.addEventListener('pointerup', function () { dragging = false; });
    langBtn.addEventListener('click', function () { setLang(S.lang === 'en' ? 'fr' : 'en'); });
    logo.addEventListener('click', function () { scrubTo(walkStart(), false); });

    // ---------- host API ----------
    function stateMsg() { return { type: 'state', view: SEG[S.seg], step: SEQ.indexOf(S.seg), steps: SEQ.length, sequence: SEQ.map(function (i) { return SEG[i]; }), anim: S.anim, t: Math.round(S.t * 10) / 10, playing: S.playing }; }
    function post(m) { m.source = NS; m.slide = ID; try { if (window.parent && window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } }
    function onMsg(ev) {
      var m = ev.data; if (!m || typeof m !== 'object') return; if (m.slide && m.slide !== ID) return;
      var ty = m.type;
      if (ty === 'next') next(); else if (ty === 'prev') prev();
      else if (ty === 'goto') { var i = m.view != null ? SEG.indexOf(String(m.view)) : m.step; if (i >= 0 && i < SEG.length) { resume(); jumpTo(m.settle ? segEnd(i) : AN().start[i], !m.settle); } }
      else if (ty === 'enter') { var fromEnd = m.from === 'end'; resume(); jumpTo(fromEnd ? walkEnd() : walkStart(), !fromEnd && !S.hold && !m.paused); }
      else if (ty === 'lang') setLang(m.lang);
      else if (ty === 'anim') setAnim(m.anim);
      else if (ty === 'sequence') setSequence(m.views);
      else if (ty === 'play') setPlaying(true);
      else if (ty === 'pause') pause(); else if (ty === 'resume') resume();
      else if (ty === 'presenter') { S.presenter = !!m.playing; if (!S.presenter && S.playing) { var hi = holdPoint(curSeg()); if (hi < AN().total && S.t >= hi) { S.t = hi; setPlaying(false); } } }
      else if (ty === 'state') post(stateMsg());
    }
    window.addEventListener('message', onMsg);
    function setHash() { var h = '#anim=' + S.anim + '&seg=' + SEG[S.seg] + (S.lang !== 'en' ? '&lang=' + S.lang : '') + (S.hold ? '&hold=1' : ''); try { history.replaceState(null, '', h); } catch (e) { /* file:// in some hosts */ } }

    // ---------- pause when hidden ----------
    function pause() { S.hidden = true; audioStop(); if (tag) tag.pause(); if (AC && AC.state === 'running') AC.suspend(); }
    function resume() { if (S.disposed) return; S.hidden = false; last = performance.now(); if (AC && S.sound) AC.resume(); dirty = true; kick(); }
    document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); else resume(); });
    if (window.IntersectionObserver) new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) resume(); else pause(); }); }).observe(root);
    function dispose() { S.disposed = true; window.removeEventListener('keydown', onKey); window.removeEventListener('message', onMsg); if (AC) AC.close(); g.dispose(); }
    window.addEventListener('pagehide', function () { if (!S.disposed) dispose(); });

    // ---------- start ----------
    document.documentElement.lang = S.lang;
    buildNav();
    if (hp.get('seg') && SEG.indexOf(hp.get('seg')) >= 0) S.t = AN().start[SEG.indexOf(hp.get('seg'))];
    if (hp.get('t')) S.t = clamp(+hp.get('t') || 0, 0, AN().total);
    S.seg = scenes.locate(S.anim, S.t); refresh(); buildPapers();
    if (params.get('fps') === '1') fpsBox.classList.add('is-on');
    var go = function () { warm(); last = performance.now(); kick(); var labels = {}; SEG.forEach(function (id) { var t = D.terms['t.' + id]; labels[id] = { en: id + ' · ' + t.en, fr: id + ' · ' + t.fr }; });
      post({ type: 'ready', labels: labels, views: SEG, sequence: SEG, view: SEG[S.seg], step: S.seg, steps: SEG.length, anims: ANIMS, anim: S.anim, renderer: g.name }); post(stateMsg()); };
    if (document.fonts && document.fonts.load) Promise.all([400, 500, 600, 700, 800].map(function (w) { return document.fonts.load(w + ' 40px "Inter Variable"'); })).then(go, go); else go();

    window.BioSlide = {
      next: next, prev: prev, seek: seek, scrubTo: scrubTo, play: function () { setPlaying(true); }, pause: function () { setPlaying(false); }, toggle: toggle,
      setAnim: setAnim, setSequence: setSequence, setLang: setLang, setSound: setSound, setPapers: setPapers, setHold: setHold, dispose: dispose,
      state: function () { return { anim: S.anim, t: S.t, seg: SEG[S.seg], playing: S.playing, scrubbing: !!S.scrub, total: AN().total, lang: S.lang, hold: S.hold, presenter: S.presenter, sound: S.sound }; },
      stats: function () { var st = g.stats(); st.frames = frames; st.fps = fpsAvg; st.worst = worst; st.webgl = g.webgl; return st; },
      resetStats: function () { worst = 0; frames = 0; },
    };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { start(document.getElementById('slide')); }); else start(document.getElementById('slide'));
})();
