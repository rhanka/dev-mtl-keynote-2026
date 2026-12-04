// Presenter: manual-by-default step player with optional autopilot, subtitles, avatar and timer on top of the deck player.
// On the public deck (no ?role=) the run starts by itself 3 s after the page is ready (see « autostart » below; ?autoplay=0).
// Elsewhere (Mode 3) nothing starts on its own: every click / arrow / clicker advances one step, and internal animations
// finish before waiting for the next click. Play button or Space starts autoplay (Mode 1/2); pause returns to manual.
// Passing #auto=1 forces autoplay on load. Subtitles, avatar and the framed layout exist only while it plays.
// Any navigation is followed: while playing the narration goes on from the new chapter, while paused it stays manual.
// Reads the deck through what it already exposes: window.Deck.state() / .items(), window.DECK, window.DECK_CATALOG,
// the #next button and the slide iframes of #stage. Needs window.PRESENTER_SCRIPT (dist/script-data.js),
// PZTiming (timing.js) and PZAvatar (avatar.js). Works from file:// (classic scripts, no fetch, no module).
(function () {
  'use strict';
  var T = window.PZTiming, SC = window.PRESENTER_SCRIPT, Deck = window.Deck, D = window.DECK, CAT = window.DECK_CATALOG || {};
  if (!T || !SC || !Deck || !D) { if (window.console) console.warn('presenter: deck or script missing, not started'); return; }
  var KEY = 'kd-presenter-v1', BASE = (document.currentScript && document.currentScript.src || '').replace(/[^/]*$/, '');
  var byId = {}; SC.chapters.forEach(function (c) { byId[c.id] = c; });
  function $(id) { return document.getElementById(id); }
  function el(tag, attrs, text) { var e = document.createElement(tag), k; for (k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; }

  // ---------- settings (URL > French/manual defaults; never restore auto mode or language from localStorage) ----------
  var def = SC.defaults || {}, saved = {}; try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { saved = {}; }
  var scrubbed = false;
  ['mode', 'auto', 'autoplay', 'playing', 'voice', 'subs'].forEach(function (k) {
    if (k in saved) { delete saved[k]; scrubbed = true; }
  });
  if (scrubbed) {
    try {
      if (Object.keys(saved).length) localStorage.setItem(KEY, JSON.stringify(saved));
      else localStorage.removeItem(KEY);
    } catch (e) { /* private mode */ }
  }
  function q(name, re) { var m = new RegExp('[#&?]' + name + '=(' + re + ')').exec(location.hash + '&' + location.search); return m ? m[1] : null; }
  function ui() { return document.documentElement.lang === 'en' ? 'en' : 'fr'; }
  // Public deck (no ?role=): the voice in one language, the subtitles in the other (FR voice, EN subtitles by default); the
  // EN | FR switch of the deck swaps both. ?subs= still pins the subtitles on load; the sync roles keep their own defaults.
  var urlVoice = q('voice', 'fr|en'), PUB = !q('role', 'speaker|remote|screen|3d');
  function other(l) { return l === 'en' ? 'fr' : 'en'; }
  var O = {
    voice: urlVoice || ui() || 'fr',                                            // French by default unless ?lang= / ?voice= is explicit
    sound: (q('sound', '0|1') || (saved.sound != null ? saved.sound : def.sound === false ? '0' : '1')) !== '0',
    subs: q('subs', 'fr|en|off') || (PUB ? other(urlVoice || ui() || 'fr') : 'fr'), // the other language than the voice on the public deck, French on the roles, unless ?subs= is explicit
    speed: +(q('speed', '[0-9.]+') || saved.speed || 1) || 1,
    avatar: (q('avatar', '0|1') || (saved.avatar != null ? saved.avatar : def.avatar === false ? '0' : '1')) !== '0',
    size: q('size', 's|m|l') || saved.size || def.size || 'm',
    layout: q('layout', 'frame|overlay') || saved.layout || def.layout || 'frame',
    takeover: q('takeover', 'pause|follow') || def.takeover || 'follow',        // navigation while playing: follow = keep playing from there, pause = stop there
    timer: false
  };
  // Only the settings changed with a control are kept (never mode/auto/voice/subs, so fresh links always start manual & FR).
  var kept = {}, STORE = ['sound', 'speed', 'avatar', 'size', 'layout']; STORE.forEach(function (k) { if (saved[k] != null) kept[k] = 1; });
  function keep() { var o = {}; STORE.forEach(function (k) { if (kept[k]) o[k] = k === 'sound' || k === 'avatar' ? (O[k] ? '1' : '0') : O[k]; }); try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode: not kept */ } }
  // Never auto-start on load (neither on deck nor on any role): playback requires an explicit gesture (play button or Space).
  var autoStart = false;
  if (window.Deck && Deck.param) {
    if (q('mode', 'auto|manual') === 'auto') Deck.param('mode', null);
    if (q('auto', '0|1') === '1') Deck.param('auto', null);
  }
  var L = {
    fr: { play: 'Lecture automatique', pause: 'Pause', hold: 'Reprendre ici', resume: 'Reprendre', start: 'Lancer la présentation', explore: 'En pause : à vous.', prevS: 'Phrase précédente', nextS: 'Phrase suivante', slower: 'Plus lent', faster: 'Plus vite', voice: 'Voix', sound: 'Son', subs: 'Sous-titres', off: 'non', avatar: 'Avatar', size: 'Taille', timer: 'Chrono', layout: 'Cadre', win: 'Fenêtre', left: 'reste', elapsed: 'écoulé', total: 'script', budget: 'créneau', margin: 'marge', over: 'dépassement', manual: 'Navigation manuelle : la narration attend.', done: 'Fin du fil.', nosound: 'Son bloqué par le navigateur : cliquez sur lecture.', stuck: 'Le slide n’avance pas : à vous.', draft: 'brouillon', none: 'pas de texte', now: 'En cours', next: 'Ensuite',
      nAvatar: 'Avatar animé', nRec: 'voix enregistrée de l’orateur', nSyn: 'voix de synthèse d’après la voix de l’orateur', nTest: 'voix de synthèse d’essai', nMute: 'sans voix' },
    en: { play: 'Autoplay', pause: 'Pause', hold: 'Resume here', resume: 'Resume', start: 'Start the presentation', explore: 'Paused: over to you.', prevS: 'Previous sentence', nextS: 'Next sentence', slower: 'Slower', faster: 'Faster', voice: 'Voice', sound: 'Sound', subs: 'Subtitles', off: 'off', avatar: 'Avatar', size: 'Size', timer: 'Timer', layout: 'Frame', win: 'Window', left: 'left', elapsed: 'elapsed', total: 'script', budget: 'slot', margin: 'margin', over: 'over', manual: 'Manual navigation: the narration waits.', done: 'End of the run.', nosound: 'Sound blocked by the browser: press play.', stuck: 'The slide does not advance: over to you.', draft: 'draft', none: 'no text', now: 'Now', next: 'Next',
      nAvatar: 'Animated avatar', nRec: 'recorded voice of the speaker', nSyn: 'synthetic voice made from the speaker’s voice', nTest: 'synthetic test voice', nMute: 'no voice' }
  };
  function tr(k) { return L[ui()][k]; }

  // ---------- deck readers ----------
  function order() { return Deck.items().filter(function (x) { return x.on; }).map(function (x) { return x.s + '/' + x.v; }); }
  function deckKey() { var s = Deck.state(); return s && s.slide && s.view != null ? s.slide + '/' + s.view : null; }
  function chapter(key) { return byId[key] || { id: key, fr: [], en: [], unscripted: true }; }
  function label(key) { var p = key.split('/'), l = ((CAT[p[0]] || {}).labels || {})[p[1]]; return l ? (typeof l === 'string' ? l : l[ui()] || l.fr || l.en) : key; }
  function frameOf(slide) { var fs = document.querySelectorAll('#stage iframe'), f = D.slides[slide] && D.slides[slide].file; for (var i = 0; i < fs.length; i++) if (f && (fs[i].getAttribute('src') || '').indexOf(f) >= 0) return fs[i]; return null; }
  function sendSlide(slide, m) { var f = frameOf(slide); if (!f || !f.contentWindow) return false; m.slide = slide; f.contentWindow.postMessage(m, '*'); return true; }
  function timeline(ch) { return T.chapter(ch, O.voice); }

  // ---------- state ----------
  var S = { mode: 'stopped', key: null, ch: null, tl: null, t: 0, fired: {}, expect: null, waitFrom: 0, tries: 0, held: null, frozen: null, hosted: null, breathLeft: 0, breathSlide: null, breathSound: true, clipSub: null, offSince: 0, started: 0, msg: '', audio: null, audioKey: '', cueI: -1,
    slide: {}, trans: 0, adj: 0, planAt: 0, planNext: null, syncAt: 0, was: '', ran: false, log: [] };
  var pendingSent = null;
  function note_(type, x) { var o = { type: type, at: performance.now(), id: S.key, t: S.t }, k; for (k in x || {}) o[k] = x[k]; S.log.push(o); if (S.log.length > 4000) S.log.shift(); }
  var listeners = [], pipes = [];
  function emit(m) { m.source = 'presenter'; listeners.forEach(function (f) { try { f(m); } catch (e) { /* listener error */ } }); pipes.forEach(function (w) { try { w.postMessage(m, '*'); } catch (e) { /* closed */ } });
    try { window.postMessage(m, '*'); } catch (e) { /* ignore */ } } // the deck page itself always gets them (the cinematic loader listens there)
  function track() {
    var ch = S.ch, tl = S.tl, au = O.sound && ch.audio && ch.audio[O.voice];
    return { version: 1, id: ch.id.replace('/', '.'), lang: O.voice, audio: au ? au.src : null, voice: au ? au.kind || 'recorded' : null, duration: tl.dur, text: T.sentences(ch, O.voice).join(' '),
      sentences: tl.segs.map(function (g, i) { return { t: g.s, d: g.e - g.s, text: T.sentences(ch, O.voice)[i], i: i }; }), visemes: T.visemes(ch, O.voice, tl), visemeSource: au ? 'text+marks' : 'text', mouth: au && au.lip ? au.lip : null, cues: exportCues(ch, tl) };
  }
  function cueTime(c, tl) { return T.cueTime(c, tl); }
  function exportCues(ch, tl) { return (ch.cues || []).filter(function (c) { return c.gesture || c.gaze || c.emotion; }).map(function (c) { return c.gesture ? { t: cueTime(c, tl), type: 'gesture', name: c.gesture, target: c.target } : c.gaze ? { t: cueTime(c, tl), type: 'gaze', target: c.gaze } : { t: cueTime(c, tl), type: 'emotion', name: c.emotion }; }); }

  function stopAudio() { if (S.audio) { try { S.audio.pause(); } catch (e) { /* ignore */ } S.audio = null; S.audioKey = ''; } }
  function unfreeze() { if (S.held) { sendSlide(S.held, { type: 'resume' }); S.held = null; note_('release'); } if (S.frozen) { sendSlide(S.frozen, { type: 'resume' }); S.frozen = null; } }
  function sendPresenterMode(slide, playing) {
    sendSlide(slide, { type: 'presenter', playing: !!playing, controlsAdvance: !!playing && S.ch.advance !== 'slide', subs: O.subs });
  }
  function notifyHost(playing) {
    var sl = S.key ? S.key.split('/')[0] : null;
    if (S.hosted && S.hosted !== sl) { sendPresenterMode(S.hosted, false); S.hosted = null; }
    if (sl) { sendPresenterMode(sl, playing); S.hosted = playing ? sl : null; }
    else if (S.hosted) { sendPresenterMode(S.hosted, false); S.hosted = null; }
  }
  function endBreath(cancel) {
    if (!(S.breathLeft > 0) && !S.breathSlide) return;
    var sl = S.breathSlide;
    S.breathLeft = 0; S.breathSlide = null; S.clipSub = null;
    if (cancel && sl) sendSlide(sl, { type: 'clip', action: 'stop' });
    note_('breath-end', { cancel: !!cancel });
    if (!cancel && S.mode === 'playing') { lastTick = performance.now(); playAudio(); paintLive(true); }
  }
  function loadAudio() {
    stopAudio(); var au = O.sound && S.ch.audio && S.ch.audio[O.voice]; if (!au) return;
    var a = new Audio(BASE + au.src + (au.v ? '?v=' + au.v : '')); // v: a new take under the same name is fetched again, never played from the cache
    a.preload = 'auto'; a.playbackRate = O.speed; a.preservesPitch = true; a.muted = mutedByPolicy; S.audio = a; S.audioKey = S.key;
    a.addEventListener('error', function () { if (S.audio === a) { S.audio = null; S.tl = T.chapter(S.ch, O.voice, { noAudio: true }); } });
  }
  function playAudio() {
    var a = S.audio; if (!a) return; try { a.currentTime = Math.min(S.t, (a.duration || 1e9) - 0.05); } catch (e) { /* not seekable yet */ }
    var blocked = function () { if (S.audio === a && S.mode === 'playing') { pause(); S.msg = tr('nosound'); paint(); soundHint(); } };
    var p = a.play(); if (p && p.catch) p.catch(function () {
      // started by itself (autostart below), no gesture yet: the run goes on, voice muted, subtitles on; the first gesture gives the voice back
      if (autoRan && !mutedByPolicy && S.audio === a && S.mode === 'playing') { mutedByPolicy = true; a.muted = true; var p2 = a.play(); if (p2 && p2.catch) p2.catch(function () { mutedByPolicy = false; blocked(); }); soundHint(); }
      else blocked();
    });
  }
  // The browser refused the voice (no gesture on the page yet): the narration waits, armed, and starts on the first click, tap or key.
  var mutedByPolicy = false, autoRan = false;
  function soundHint() {
    if ($('pz-sound-hint')) return;
    var h = el('button', { id: 'pz-sound-hint', type: 'button' }, ui() === 'en' ? '🔊 click to enable sound' : '🔊 cliquer pour activer le son');
    h.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:22;border:0;cursor:pointer;background:rgba(11,13,50,.88);color:#fff;font:500 13px/1.3 Inter,system-ui,sans-serif;padding:6px 12px;border-radius:14px';
    var go = function () { // after the handlers of that gesture: a click on play has already started it
      window.removeEventListener('click', go, true); window.removeEventListener('keydown', go, true); h.remove();
      if (mutedByPolicy) { mutedByPolicy = false; var au = S.audio; if (au) { au.muted = false; setTimeout(function () { if (S.audio === au && S.mode === 'playing' && au.paused && !au.ended && !(S.breathLeft > 0)) playAudio(); }, 0); } return; } // it plays already: the voice comes back where the run is
      setTimeout(function () { if (O.sound && S.mode !== 'playing') play(); }, 0);
    };
    window.addEventListener('click', go, true); window.addEventListener('keydown', go, true); document.body.appendChild(h);
  }
  // Seconds the deck needs between two chapters (a slide change plays a transition); 0 inside a slide.
  function gapTo(from, to) { if (!from || !to) return 0; var a = from.split('/')[0], b = to.split('/')[0]; if (a === b) return 0; if (Deck.transitionMs) return (Deck.transitionMs(a, b) || 0) / 1000 + 0.15; return ((D.slides[a] || {}).exitMs || 0) / 1000 + 1.2; }
  // The run follows the click track as a plan: a chapter that starts late (a transition, a slow frame) gives the time
  // back on its closing silence, one that starts early waits; so the drift does not add up over the run.
  function plan(key, forward) {
    var now = performance.now();
    if (!forward || S.planNext == null || S.mode !== 'playing') { S.syncAt = now; S.planAt = 0; S.adj = 0; }
    else { S.planAt = S.planNext; var late = (now - S.syncAt) / 1000 - S.planAt; S.adj = Math.max(-0.65, Math.min(1, -late * O.speed)); if (Math.abs(late) > 3) { S.syncAt = now; S.planAt = 0; S.adj = 0; } }
    var ch = chapter(key), tl = timeline(ch), o = order(), nx = o[o.indexOf(key) + 1];
    S.planNext = S.planAt + (tl.dur + T.after(ch, tl)) / O.speed + gapTo(key, nx);
    // A self-playing slide sets its own pace: the only lever is the moment its freeze is released (chapters with `hold`).
    if (ch.advance === 'slide' && ch.hold == null) S.adj = 0;
  }
  function startChapter(key, forward) {
    endBreath(true); unfreeze(); plan(key, forward); S.key = key; S.ch = chapter(key); S.tl = timeline(S.ch); S.t = 0; S.fired = {}; S.expect = null; S.waitFrom = 0; S.tries = 0; S.cueI = -1; S.msg = '';
    if (pendingSent && pendingSent.key === key && S.tl.segs.length) {
      var pi = Math.max(0, Math.min(S.tl.segs.length - 1, pendingSent.index));
      S.t = S.tl.segs[pi].s;
      (S.ch.cues || []).forEach(function (c, k) { S.fired[k] = cueTime(c, S.tl) < S.t ? 1 : 0; });
    }
    if (pendingSent && performance.now() > pendingSent.until) pendingSent = null;
    note_('chapter', { planned: S.planAt, sync: S.syncAt, adj: S.adj });
    stopAudio(); notifyHost(S.mode === 'playing'); if (S.mode === 'playing') { loadAudio(); playAudio(); }
    if (av) { av.gaze('slide'); av.gesture('point', 'slide', 1.6); setTimeout(function () { if (av && S.key === key) av.gaze('audience'); }, 1800); }
    emit({ type: 'speak', track: track(), t: S.t }); paint();
  }
  function nextKey() { var o = order(), i = o.indexOf(S.key); return i >= 0 && i < o.length - 1 ? o[i + 1] : null; }
  function advance() {
    var n = nextKey(); if (!n) { endBreath(true); note_('end'); S.mode = 'stopped'; S.msg = tr('done'); stopAudio(); notifyHost(false); emit({ type: 'stop' }); paint(); return; }
    S.expect = n; S.waitFrom = performance.now(); S.tries++;
    if (S.tries > 3) { S.expect = null; pause(); S.msg = tr('stuck'); paint(); return; }
    endBreath(true); unfreeze(); note_('next', { to: n }); if (Deck.next) Deck.next(); else $('next').click();
  }
  function fire(c) {
    // A sub-step the human already made by hand (c.sub = the slide sub-step this cue brings) is not pressed twice.
    if (c.send && c.sub != null && ((S.slide[S.key.split('/')[0]] || {}).sub || 0) >= c.sub) return;
    if (c.send) {
      var msg = JSON.parse(JSON.stringify(c.send));
      // O.sound mutes the recorded voice-off only (Mode 2): the slide's own clip still plays with sound.
      if (msg.type === 'clip') { msg.hosted = true; msg.subs = O.subs; }
      sendSlide(S.key.split('/')[0], msg); note_('send', { msg: c.send });
    }
    if (av && c.gesture) av.gesture(c.gesture, c.target, c.seconds); if (av && c.gaze) av.gaze(c.gaze); if (av && c.emotion) av.emotion(c.emotion);
    if (c.wait) pause();
    // c.breath = max seconds the narration stays silent while the slide plays its own clip; ends immediately on slide `clip-end`.
    if (c.breath) { S.breathLeft = c.breath; S.breathSlide = S.key.split('/')[0]; S.breathSound = !(c.send && c.send.sound === false); S.clipSub = null; if (S.audio) S.audio.pause(); note_('breath', { s: c.breath }); }
  }

  // ---------- the clock ----------
  var lastTick = performance.now();
  function tick() {
    var now = performance.now(), dt = (now - lastTick) / 1000; lastTick = now;
    var dk = deckKey(); if (!dk) return;
    // A view outside the running order (a slide's transient entry view, or a free view opened from its header):
    // wait two seconds before calling it a takeover, so that a slide passing through such a view does not stop the run.
    if (dk !== S.key && S.mode === 'playing' && order().indexOf(dk) < 0) { if (!S.offSince) S.offSince = now; if (now - S.offSince < 2000) { if (S.expect) S.waitFrom = Math.max(S.waitFrom, now - 2500); mouth(false); return; } }
    S.offSince = 0;
    if (dk !== S.key) { // the deck moved: by us, by the slide itself, or by the human
      // A slide change plays a transition: the text of the new chapter starts when its picture is there.
      if (S.key && (S.trans || Deck.state().transition)) { if (!S.transFrom) S.transFrom = now; if (now - S.transFrom < 9000) { if (S.expect) S.waitFrom = now; mouth(false); return; } }
      S.transFrom = 0;
      var forward = !!S.key && (dk === S.expect || dk === nextKey());
      startChapter(dk, forward); dt = 0; // the new chapter starts at its first instant, whatever the time the deck took to get there
      if (S.mode === 'playing' && !forward && O.takeover === 'pause') { pause(); S.msg = tr('manual'); paint(); }
    }
    if (S.mode !== 'playing') { mouth(false); return; }
    if (S.expect) { // waiting for the deck to arrive on the next chapter
      if (now - S.waitFrom > 4500) advance();
      mouth(false); return;
    }
    if (S.breathLeft > 0) { // a breath: the voice waits for `clip-end` from the slide (with `breath` as safety timeout)
      if (S.audio && !S.audio.paused) S.audio.pause();
      S.breathLeft = Math.max(0, S.breathLeft - dt);
      if (S.breathLeft <= 0) { endBreath(false); return; }
      mouth(false); paintLive(); return;
    }
    var ch = S.ch, tl = S.tl, before = S.t;
    if (S.audio && !S.audio.paused && S.audio.readyState >= 2) S.t = S.audio.ended ? Math.max(S.t + dt * O.speed, tl.narr) : S.audio.currentTime; else S.t += dt * O.speed;
    (ch.cues || []).forEach(function (c, i) { if (!S.fired[i] && cueTime(c, tl) <= S.t) { S.fired[i] = 1; fire(c); } });
    if (S.breathLeft > 0) { mouth(false); paintLive(true); return; }
    // A slide that plays by itself is frozen on its settled frame while the narration of the chapter finishes.
    var hold = ch.hold != null ? cueTime({ at: ch.hold }, tl) : -1;
    if (hold >= 0 && !S.held && before < hold && S.t >= hold && tl.dur - hold > 0.7) { var sl = S.key.split('/')[0]; if (sendSlide(sl, { type: 'pause' })) { S.held = sl; note_('freeze'); } }
    if (S.t >= tl.dur + S.adj) {
      S.t = tl.dur; unfreeze();
      if (ch.advance === 'slide' && nextKey()) { if (!S.waitFrom) S.waitFrom = now; if (now - S.waitFrom > (ch.slideWait || 3) * 1000) { S.waitFrom = 0; advance(); } }
      else advance();
    }
    mouth(true); paintLive();
    if (now - lastClock > 100) { lastClock = now; emit({ type: 'clock', id: S.key.replace('/', '.'), t: S.t, playing: true, rate: O.speed }); }
  }
  var lastClock = 0;
  function mouth(speaking) {
    if (!av) return; if (!speaking || !S.ch) { av.mouth(0, 0.2, false); return; }
    var au = O.sound && S.audio && S.ch.audio && S.ch.audio[O.voice], m = au && au.lip ? T.mouthTrack(au.lip, S.t) : T.mouthText(S.ch, O.voice, S.t, S.tl);
    var inSeg = S.tl.segs.some(function (g) { return S.t >= g.s && S.t < g.e; });
    av.mouth(m.open, m.round, inSeg);
  }

  // ---------- commands ----------
  function play() {
    if (!S.key) { var k = deckKey(); if (k) startChapter(k); else return; }
    if (S.mode === 'stopped' && !nextKey() && S.t >= S.tl.dur) { S.t = 0; S.fired = {}; }
    if (!S.started) S.started = Date.now();
    S.mode = 'playing'; S.ran = true; S.msg = ''; S.expect = null; S.tries = 0; S.waitFrom = 0; lastTick = performance.now(); S.planNext = null; plan(S.key, false); note_('play');
    if (S.frozen) { sendSlide(S.frozen, { type: 'resume' }); S.frozen = null; }
    S.planNext -= S.t / O.speed;
    if (O.sound) { if (!S.audio || S.audioKey !== S.key) loadAudio(); } else stopAudio();
    notifyHost(true);
    if (S.breathLeft > 0 && S.breathSlide) sendSlide(S.breathSlide, { type: 'clip', action: 'resume', sound: S.breathSound !== false, hosted: true, subs: O.subs });
    else playAudio();
    emit({ type: 'speak', track: track(), t: S.t }); paint();
  }
  function pause() {
    if (S.mode !== 'playing') return; S.mode = 'paused'; S.expect = null; pendingSent = null; note_('pause'); if (S.audio) S.audio.pause();
    if (S.breathLeft > 0 && S.breathSlide) sendSlide(S.breathSlide, { type: 'clip', action: 'pause' });
    notifyHost(false); unfreeze();
    emit({ type: 'clock', id: S.key.replace('/', '.'), t: S.t, playing: false, rate: O.speed }); paint();
  }
  function toggle() { if (S.mode === 'playing') pause(); else play(); }
  function seekSentence(d) {
    if (!S.key) return;
    endBreath(true);
    var segs = S.tl ? S.tl.segs : [];
    var i = -1; segs.forEach(function (g, k) { if (S.t >= g.s - 0.05) i = k; });
    var cur = i < 0 ? 0 : i;
    var n = d > 0 ? cur + 1 : (S.mode === 'playing' && i >= 0 && S.t - segs[i].s > 1.2 ? i : cur - 1);
    S.planNext = null; S.adj = 0; pendingSent = null;
    if (d > 0 && (!segs.length || n >= segs.length)) {
      if (nextKey()) {
        if (S.mode === 'playing') advance();
        else { unfreeze(); if (Deck.next) Deck.next(); else $('next').click(); }
      } else if (segs.length) { S.t = S.tl.dur; }
      return;
    }
    if (d < 0 && (!segs.length || n < 0)) {
      var o = order(), ci = o.indexOf(S.key);
      if (ci > 0) {
        var pk = o[ci - 1], ps = T.sentences(chapter(pk), O.voice);
        pendingSent = { key: pk, index: Math.max(0, ps.length - 1), until: performance.now() + 2500 };
        unfreeze();
        var parts = pk.split('/');
        if (Deck.go) Deck.go(parts[0], parts.slice(1).join('/'), null, S.mode !== 'playing' ? { settle: true } : null);
        else if (Deck.prev) Deck.prev(); else $('prev').click();
      } else if (segs.length) {
        S.t = segs[0].s;
        if (S.audio) try { S.audio.currentTime = S.t; } catch (e) { /* ignore */ }
        emit({ type: 'speak', track: track(), t: S.t }); paintLive(true);
      }
      return;
    }
    n = Math.max(0, Math.min(segs.length - 1, n)); S.t = segs[n].s;
    (S.ch.cues || []).forEach(function (c, k) { S.fired[k] = cueTime(c, S.tl) < S.t ? 1 : 0; });
    if (S.audio) try { S.audio.currentTime = S.t; } catch (e) { /* ignore */ }
    emit({ type: 'speak', track: track(), t: S.t }); paintLive(true);
  }
  function goSentence(index) {
    if (!S.key || !S.tl || !S.tl.segs.length) return;
    endBreath(true);
    var n = Math.max(0, Math.min(S.tl.segs.length - 1, index || 0));
    S.t = S.tl.segs[n].s; S.planNext = null; S.adj = 0; pendingSent = null;
    (S.ch.cues || []).forEach(function (c, k) { S.fired[k] = cueTime(c, S.tl) < S.t ? 1 : 0; });
    if (S.audio) try { S.audio.currentTime = S.t; } catch (e) { /* ignore */ }
    emit({ type: 'speak', track: track(), t: S.t }); paintLive(true);
  }
  // Places the chapter on screen at time t without playing (local script editor: "what does the slide show at this point").
  // opt.fired = indexes of the cues counted as done; opt.send = those whose message is sent to the slide now, in order;
  // opt.reset = the slide goes back to the start of its view first.
  // A clip the point is already past (a later cue is done too) is never played again: the slide is told to stop it, and the
  // cues after it give the slide its state. The clip plays only when it is the last cue done (its own ◆, or the text right after).
  function seek(t, opt) {
    if (!S.key || !S.tl) return false; opt = opt || {}; endBreath(true); unfreeze();
    var sl = S.key.split('/')[0], cues = S.ch.cues || [];
    S.t = Math.max(0, Math.min(S.tl.dur, +t || 0)); S.planNext = null; S.adj = 0; pendingSent = null;
    if (opt.reset) sendSlide(sl, { type: 'goto', view: S.key.split('/').slice(1).join('/') });
    cues.forEach(function (c, k) { S.fired[k] = opt.fired ? (opt.fired.indexOf(k) >= 0 ? 1 : 0) : (cueTime(c, S.tl) < S.t ? 1 : 0); });
    var isClip = function (c) { return !!c && !!c.send && c.send.type === 'clip' && !c.send.action; };
    var past = function (k) { var tk = cueTime(cues[k], S.tl); return cues.some(function (c, j) { var tj = cueTime(c, S.tl); return j !== k && S.fired[j] && (tj > tk || (tj === tk && j > k)); }); };
    if (cues.some(function (c, k) { return isClip(c) && S.fired[k] && past(k); })) sendSlide(sl, { type: 'clip', action: 'stop' });
    (opt.send || []).forEach(function (k) { var c = cues[k]; if (!c || !c.send || (isClip(c) && past(k))) return; var msg = JSON.parse(JSON.stringify(c.send)); if (msg.type === 'clip') { msg.hosted = true; msg.subs = O.subs; } sendSlide(sl, msg); });
    if (S.audio) try { S.audio.currentTime = S.t; } catch (e) { /* ignore */ }
    emit({ type: 'speak', track: track(), t: S.t }); paintLive(true); return true;
  }
  // The script of the chapter on screen changed in place (local script editor): its timeline is computed again.
  function refresh() { SC.chapters.forEach(function (c) { byId[c.id] = c; }); /* a scenario switched in place may bring chapters */ if (!S.key) return; S.ch = chapter(S.key); S.tl = timeline(S.ch); if (S.audio && !(S.ch.audio && S.ch.audio[O.voice])) stopAudio(); S.t = Math.min(S.t, S.tl.dur); lastSub = null; paint(); }
  function reset() {
    endBreath(true); unfreeze(); stopAudio(); notifyHost(false); pendingSent = null;
    S.mode = 'stopped'; S.t = 0; S.fired = {}; S.expect = null; S.waitFrom = 0; S.tries = 0; S.cueI = -1;
    S.offSince = 0; S.started = 0; S.msg = ''; S.adj = 0; S.planAt = 0; S.planNext = null; S.syncAt = 0; S.ran = false; S.transFrom = 0; S.slide = {};
    var o = order(), first = o[0] || deckKey();
    if (first) { S.key = first; S.ch = chapter(first); S.tl = timeline(S.ch); }
    mouth(false); note_('reset');
    emit({ type: 'stop' });
    if (S.ch) emit({ type: 'speak', track: track(), t: 0 });
    paint();
  }
  function set(k, v) {
    O[k] = v; kept[k] = 1; keep(); if (k === 'speed' || k === 'voice' || k === 'sound') S.planNext = null;
    if (k === 'speed') { O.speed = Math.max(0.6, Math.min(1.6, Math.round(v * 20) / 20)); if (S.audio) S.audio.playbackRate = O.speed; keep(); }
    if (k === 'subs' && S.mode === 'playing') notifyHost(true);
    if (k === 'subs' && window.Deck && Deck.param) Deck.param('subs', v);
    if (k === 'sound' && S.ch) {
      if (!O.sound) stopAudio();
      else if (S.mode === 'playing') { loadAudio(); if (!(S.breathLeft > 0)) playAudio(); }
      emit({ type: 'speak', track: track(), t: S.t });
    }
    if (k === 'voice' && S.ch) {
      var was = S.mode === 'playing', frac = S.tl.dur ? S.t / S.tl.dur : 0; S.tl = timeline(S.ch); S.t = frac * S.tl.dur;
      stopAudio(); if (was) { loadAudio(); if (!(S.breathLeft > 0)) playAudio(); }
      emit({ type: 'speak', track: track(), t: S.t });
    }
    emit({ type: 'option', key: k, value: O[k] });
    layout(); paint();
  }

  // ---------- interface ----------
  var lastSub = null;
  var bar = el('div', { id: 'pz-bar', role: 'toolbar', 'aria-label': 'Presenter' }), subsBox = el('div', { id: 'pz-subs', 'aria-live': 'off' }), subsText = el('span');
  var avBox = el('div', { id: 'pz-avatar' }), avCanvas = el('canvas', { 'aria-hidden': 'true' }), note = el('div', { id: 'pz-note', role: 'note' }), timer = el('aside', { id: 'pz-timer', hidden: '' }), av = null, pop = null;
  // #pz-shield: only with a deck that does not report clicks made inside a slide (no Deck.on): a transparent layer over the
  // slide while it plays, so that a click there pauses the run; the next click then reaches the slide.
  var shield = el('div', { id: 'pz-shield', hidden: '', tabindex: '-1' });
  shield.addEventListener('pointerdown', function (e) { e.preventDefault(); explore(); });
  subsBox.appendChild(subsText); avBox.append(avCanvas); document.body.append(shield, subsBox, avBox, note, timer, bar);
  function explore() { if (S.mode !== 'playing') return; pause(); S.msg = tr('explore'); paint(); }
  function b(id, fn) { var x = el('button', { id: 'pz-' + id, type: 'button' }); x.addEventListener('click', function (e) { e.stopPropagation(); fn(); x.blur(); }); bar.appendChild(x); return x; }
  var B = {
    play: b('play', toggle), prevS: b('prevs', function () { seekSentence(-1); }), nextS: b('nexts', function () { seekSentence(1); }),
    slower: b('slower', function () { set('speed', O.speed - 0.05); }), speed: bar.appendChild(el('span', { id: 'pz-speed' })), faster: b('faster', function () { set('speed', O.speed + 0.05); }),
    voice: b('voice', function () { set('voice', O.voice === 'fr' ? 'en' : 'fr'); }), sound: b('sound', function () { set('sound', !O.sound); }),
    subs: b('subsb', function () { set('subs', O.subs === 'en' ? 'fr' : O.subs === 'fr' ? 'off' : 'en'); }),
    avatar: b('avatarb', function () { set('avatar', !O.avatar); }), size: b('size', function () { set('size', O.size === 's' ? 'm' : O.size === 'm' ? 'l' : 's'); }),
    layout: b('layout', function () { set('layout', O.layout === 'frame' ? 'overlay' : 'frame'); }),
    timer: b('timerb', function () { O.timer = !O.timer; paint(); }), status: bar.appendChild(el('span', { id: 'pz-status' }))
  };
  // Geometry of the framed layout. A deck with a #view wrapper scales the slide itself (body.pz-play, --pz-k) and
  // publishes the 16:9 box and the header height (--st-x/y/w/h, --hd-h on #stage): the header never moves. An older
  // deck has no wrapper: the whole stage is resized (body.pz-legacy).
  var VIEW = !!$('view'); if (!VIEW) document.body.classList.add('pz-legacy');
  function box() {
    var st = $('stage');
    var vw = (st && st.clientWidth) || innerWidth, vh = (st && st.clientHeight) || innerHeight;
    if (!VIEW) return { vw: vw, vh: vh, x: 0, y: 0, w: vw, h: vh, hd: 0 };
    var sc = Math.min(vw / 1920, vh / 1080), w = 1920 * sc, h = 1080 * sc;
    var hdEl = $('hd'), hdCs = hdEl ? getComputedStyle(hdEl) : null, hdVis = !!(hdEl && hdCs.display !== 'none' && hdCs.visibility !== 'hidden' && hdEl.getBoundingClientRect().height > 0);
    return { vw: vw, vh: vh, x: (vw - w) / 2, y: (vh - h) / 2, w: w, h: h, hd: hdVis ? 100 * sc : 0 };
  }
  function layout() {
    var cls = document.body.classList, ch = S.ch || {}, hasAv = O.avatar && O.sound, need = S.mode === 'playing' && (O.subs !== 'off' || hasAv);
    var K = { s: 0.11, m: 0.14, l: 0.19 }[O.size] || 0.14, g = box(), frame = O.layout === 'frame';
    var k = 1 - K, tx = 0;
    if (frame && !hasAv) {
      var bodyH = Math.max(1, g.h - g.hd), wantBand = Math.min(K, 0.12) * bodyH;
      var shrink = Math.max(0, Math.min(K, (wantBand - g.y) / bodyH));
      k = 1 - shrink;
      tx = g.w * (1 - k) / 2;
    }
    cls.toggle('pz-play', need && frame); cls.toggle('pz-frame', need && frame); cls.toggle('pz-overlay', need && O.layout === 'overlay');
    cls.toggle('pz-no-avatar', need && frame && !hasAv);
    var px = function (x) { return Math.round(x * 10) / 10 + 'px'; };
    document.body.style.setProperty('--pz-k', String(k));
    document.body.style.setProperty('--pz-tx', px(tx));
    document.body.style.setProperty('--pz-hd', px(g.hd));
    var top = g.y + (1 - k) * g.hd + g.h * k, bandH = Math.max(0, g.vh - top), colW = g.w * (1 - k);
    if (frame) {
      var subL = g.x, subW = hasAv ? g.w * k : g.w;
      subsBox.style.cssText = 'left:' + px(subL) + ';width:' + px(subW) + ';top:' + px(top) + ';height:' + px(bandH) + ';font-size:' + px(Math.max(14, Math.min(g.w * 0.0235, bandH * 0.31)));
      avBox.style.cssText = 'right:auto;bottom:auto;left:' + px(g.x + g.w * k) + ';width:' + px(colW) + ';top:' + px(g.vh - colW * 292 / 380);
      note.style.cssText = 'right:auto;bottom:auto;left:' + px(g.x + g.w * k) + ';width:' + px(colW) + ';top:' + px(g.vh - colW * 292 / 380 - 34);
    }
    else { subsBox.style.cssText = ''; avBox.style.cssText = ''; note.style.cssText = ''; }
    cls.remove('pz-s', 'pz-m', 'pz-l'); cls.add('pz-' + O.size);
    var sp = (ch.subs && ch.subs.pos) || 'bottom', ap = (ch.avatar && ch.avatar.pos) || 'br';
    subsBox.className = (frame ? 'band' : sp) + (lastSub ? ' show' : ''); avBox.className = frame ? 'br' : ap;
    var show = S.mode === 'playing' && hasAv && !(O.layout === 'overlay' && ap === 'off') && !document.hidden;
    avBox.hidden = !show;
    if (show) { if (!av) av = window.PZAvatar.create(avCanvas, {}); av.side(/l$/.test(avBox.className) ? 'left' : 'right'); av.resize(); av.start(); } else if (av) av.stop();
    note.className = avBox.className;
  }
  function totals() {
    var o = order(), i = o.indexOf(S.key), all = 0, left = 0, rows = [];
    o.forEach(function (k, n) { var ch = chapter(k), d = (k === S.key && S.tl ? S.tl : timeline(ch)).dur; all += d; if (n > i) left += d; rows.push({ key: k, dur: d, at: all - d, unscripted: !!ch.unscripted, draft: ch.status }); });
    if (i >= 0 && S.tl) left = (i === 0 && S.t <= 0) ? all : left + Math.max(0, S.tl.dur - S.t);
    return { all: all / O.speed, left: (i < 0 ? all : left) / O.speed, rows: rows, index: i, count: o.length, budget: ((SC.budget || {}).talkMin || 30) * 60 };
  }
  function noteText() {
    var au = O.sound && S.ch && S.ch.audio && S.ch.audio[O.voice], parts = [];
    var showAv = O.avatar && !avBox.hidden; if (showAv) parts.push(tr('nAvatar'));
    if (au) parts.push(au.kind === 'synthetic' ? tr('nSyn') : au.kind === 'test' ? tr('nTest') : tr('nRec')); else if (showAv) parts.push(tr('nMute'));
    if (S.mode !== 'playing') return ''; // paused or stopped: no voice and no avatar, so no notice (it also kept the frame's narrow box)
    return showAv || (au && au.kind && au.kind !== 'recorded') ? parts.join(' · ') : '';
  }
  function paint() {
    var u = ui(); B.play.textContent = S.mode === 'playing' ? '⏸' : '▶'; B.play.title = (S.mode === 'playing' ? tr('pause') : S.mode === 'hold' ? tr('hold') : tr('play')) + ' (Alt+P)'; B.play.classList.toggle('pri', S.mode === 'paused');
    B.prevS.textContent = '⏮'; B.prevS.title = tr('prevS') + ' (Alt+,)'; B.nextS.textContent = '⏭'; B.nextS.title = tr('nextS') + ' (Alt+.)';
    B.slower.textContent = '−'; B.slower.title = tr('slower'); B.faster.textContent = '+'; B.faster.title = tr('faster'); B.speed.textContent = O.speed.toFixed(2) + '×';
    B.voice.textContent = tr('voice') + ' ' + O.voice.toUpperCase(); B.voice.title = tr('voice') + ' (Alt+V)';
    B.sound.textContent = O.sound ? '🔊' : '🔇'; B.sound.title = tr('sound');
    B.subs.textContent = (u === 'fr' ? 'ST ' : 'CC ') + (O.subs === 'off' ? tr('off') : O.subs.toUpperCase()); B.subs.title = tr('subs') + ' (Alt+S)';
    B.avatar.textContent = tr('avatar'); B.avatar.title = tr('avatar') + ' (Alt+A)'; B.avatar.classList.toggle('on', O.avatar);
    B.size.textContent = O.size.toUpperCase(); B.size.title = tr('size'); B.layout.textContent = tr('layout'); B.layout.title = 'frame / overlay'; B.layout.classList.toggle('on', O.layout === 'frame');
    B.timer.textContent = tr('timer'); B.timer.title = tr('timer') + ' (Alt+T)'; B.timer.classList.toggle('on', O.timer);
    document.body.classList.toggle('pz-playing', S.mode === 'playing'); document.body.classList.toggle('pz-paused', S.mode === 'paused');
    shield.hidden = !(S.mode === 'playing' && !Deck.on);
    if (S.mode !== S.was) { S.was = S.mode; emit({ type: 'mode', mode: S.mode, id: S.key }); }
    layout(); var nt = noteText(); note.textContent = nt; note.hidden = !nt; timer.hidden = !O.timer; paintLive(true);
  }
  var lastSlow = 0;
  function paintLive(force) {
    var txt = '';
    if (S.ch && O.subs !== 'off' && S.mode === 'playing') {
      if (S.breathLeft > 0) txt = S.clipSub ? (S.clipSub[O.subs] || S.clipSub.en || S.clipSub.fr || '') : '';
      else { var cs = T.cues(S.ch, O.voice, O.subs, { timeline: S.tl }); for (var i = 0; i < cs.length; i++) if (S.t >= cs[i].s && S.t < cs[i].e) { txt = cs[i].text; S.cueI = cs[i].i; break; } }
    }
    if (txt !== lastSub) { lastSub = txt; subsText.textContent = txt; subsBox.classList.toggle('show', !!txt); subsBox.lang = O.subs; }
    var now = performance.now(); if (!force && now - lastSlow < 250) return; lastSlow = now;
    var tt = totals(); B.status.textContent = (tt.index < 0 ? '·' : tt.index + 1) + '/' + tt.count + ' · −' + T.clock(tt.left) + (S.msg ? ' · ' + S.msg : '');
    if (O.timer || pop) { var h = timerHtml(tt); if (O.timer) timer.innerHTML = h; if (pop && !pop.closed) pop.document.getElementById('t').innerHTML = h; else pop = null; }
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function timerHtml(tt) {
    var el2 = S.started ? (Date.now() - S.started) / 1000 : 0, margin = tt.budget - tt.all, proj = el2 + tt.left, ch = S.ch || {}, other = O.voice === 'fr' ? 'en' : 'fr';
    var si = -1; if (S.tl) S.tl.segs.forEach(function (g, k) { if (S.t >= g.s - 0.05) si = k; });
    var a = (T.shown || T.sentences)(ch, O.voice), o2 = (T.shown || T.sentences)(ch, other);
    var h = '<div class="big"><b>−' + T.clock(tt.left) + '</b><span>' + tr('left') + '</span></div>' +
      '<div class="kv"><span>' + tr('elapsed') + '</span><b>' + T.clock(el2) + '</b><span>' + tr('total') + ' ' + O.speed.toFixed(2) + '×</span><b>' + T.clock(tt.all) + '</b><span>' + tr('budget') + '</span><b>' + T.clock(tt.budget) + '</b>' +
      '<span>' + (margin >= 0 ? tr('margin') : tr('over')) + '</span><b class="' + (margin >= 0 ? 'ok' : 'bad') + '">' + T.clock(Math.abs(margin)) + '</b><span>→ fin</span><b class="' + (proj <= tt.budget ? 'ok' : 'bad') + '">' + T.clock(proj) + '</b></div>' +
      '<div class="say"><i>' + tr('now') + ' · ' + esc(label(S.key || '')) + (S.tl ? ' · ' + T.clock(S.t) + ' / ' + T.clock(S.tl.dur) : '') + (SC.status === 'draft' ? ' · ' + tr('draft') : '') + '</i><p>' + esc(a[Math.max(0, si)] || tr('none')) + '</p><p class="alt">' + esc(o2[Math.max(0, si)] || '') + '</p><i>' + tr('next') + '</i><p class="nx">' + esc(a[si + 1] || '—') + '</p></div><ol>';
    tt.rows.forEach(function (r, n) { if (Math.abs(n - tt.index) > 6 && tt.index >= 0) return; h += '<li class="' + (n === tt.index ? 'cur' : n < tt.index ? 'past' : '') + (r.unscripted ? ' un' : '') + '"><span>' + (n + 1) + '</span><span>' + esc(label(r.key)) + '</span><span>' + T.clock(r.dur / O.speed) + '</span></li>'; });
    return h + '</ol>';
  }
  function popup() {
    if (pop && !pop.closed) { pop.focus(); return; }
    pop = window.open('', 'pz-timer', 'width=520,height=820'); if (!pop) return;
    var css = Array.prototype.map.call(document.querySelectorAll('link[rel=stylesheet]'), function (l) { return '<link rel="stylesheet" href="' + l.href + '">'; }).join('');
    pop.document.write('<!doctype html><meta charset="utf-8"><title>Chrono</title>' + css + '<body class="pz-pop"><aside id="t" class="pz-timer-pop"></aside></body>'); pop.document.close(); paintLive(true);
  }
  timer.addEventListener('dblclick', popup);

  // Alt+key, on the page and (same origin only) inside the slides, so that slide keys are never shadowed.
  function onKey(e) {
    if (window.__kdNavV2) {
      if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'k' || e.key === 'K')) return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'Comma' || e.code === 'Period')) return;
    }
    if (window.DeckSync) {
      if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'k' || e.key === 'K') && window.DeckSync.role !== '3d') return;
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.code === 'Comma' || e.code === 'Period') && (window.DeckSync.role === 'speaker' || window.DeckSync.role === 'remote')) return;
    }
    if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === 'k' || e.key === 'K') && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '') && !e.repeat) { toggle(); e.preventDefault(); e.stopPropagation(); return; }
    if (!e.altKey || e.ctrlKey || e.metaKey) return; var k = e.key.toLowerCase(), c = e.code;
    if (k === 'p' || c === 'KeyP') toggle(); else if (c === 'KeyS') B.subs.click(); else if (c === 'KeyV') B.voice.click(); else if (c === 'KeyT') B.timer.click(); else if (c === 'KeyA') B.avatar.click();
    else if (c === 'Comma') seekSentence(-1); else if (c === 'Period') seekSentence(1); else if (c === 'Minus') B.slower.click(); else if (c === 'Equal') B.faster.click(); else if (c === 'KeyW') popup(); else return;
    e.preventDefault(); e.stopPropagation();
  }
  window.addEventListener('keydown', onKey, true);
  function hookFrames() { Array.prototype.forEach.call(document.querySelectorAll('#stage iframe'), function (f) { if (f.__pz) return; try { f.contentWindow.addEventListener('keydown', onKey, true); f.__pz = 1; f.addEventListener('load', function () { try { f.contentWindow.addEventListener('keydown', onKey, true); } catch (e) { /* file:// */ } }); } catch (e) { f.__pz = 1; /* file://: buttons only while the focus is in a slide */ } }); }
  function relayout() { layout(); requestAnimationFrame(layout); }
  document.addEventListener('visibilitychange', function () { layout(); });
  window.addEventListener('resize', relayout);
  document.addEventListener('fullscreenchange', relayout);
  document.addEventListener('webkitfullscreenchange', relayout);
  if (window.ResizeObserver && $('stage')) new ResizeObserver(function () { layout(); }).observe($('stage'));
  // What the slides say about themselves (sub-step, playing) and, with a deck bridge, a click made inside a slide.
  window.addEventListener('message', function (ev) {
    var m = ev.data; if (!m || m.source !== 'slide') return; var fs = document.querySelectorAll('#stage iframe'), id = null;
    for (var i = 0; i < fs.length; i++) if (fs[i].contentWindow === ev.source) { for (var s in D.slides) if ((fs[i].getAttribute('src') || '').indexOf(D.slides[s].file) >= 0) id = s; }
    if (!id) return;
    if (m.type === 'state') {
      S.slide[id] = m; note_('slide', { slide: id, view: m.view, sub: m.sub, playing: m.playing, anim: m.anim, st: m.t });
      if (S.mode !== 'playing' && S.breathLeft > 0 && S.breathSlide === id && (m.sub > 0 || (S.key && m.view !== S.key.split('/')[1]))) { S.breathLeft = 0; S.breathSlide = null; S.clipSub = null; }
    }
    else if (m.type === 'ready') { var on = S.mode === 'playing' && !!(S.key && S.key.split('/')[0] === id); sendPresenterMode(id, on); if (on) S.hosted = id; }
    else if (m.type === 'clip-sub' && S.breathLeft > 0 && S.breathSlide === id) { S.clipSub = { fr: m.fr || '', en: m.en || '' }; paintLive(true); }
    else if (m.type === 'clip-end' && S.breathLeft > 0 && S.breathSlide === id) { endBreath(false); }
    else if (m.type === 'pointer' && !Deck.on && S.key && S.key.split('/')[0] === id) explore();
  });
  if (Deck.on) Deck.on(function (ev) {
    if (!ev) return;
    if (ev.type === 'pointer') explore();
    else if (ev.type === 'transition') { S.trans = ev.phase === 'start' ? 1 : 0; note_('transition', { phase: ev.phase, from: ev.from, to: ev.to, ms: ev.ms }); }
    else if (ev.type === 'nav') { if (ev.by === 'user') pendingSent = null; note_('nav', { slide: ev.slide, view: ev.view, by: ev.by }); }
    else if (ev.type === 'lang' && (ev.lang === 'fr' || ev.lang === 'en') && !urlVoice && O.voice !== ev.lang) {
      O.voice = ev.lang; S.planNext = null;
      if (PUB && O.subs !== 'off' && O.subs !== other(O.voice)) { O.subs = other(O.voice); if (/[?&]subs=/.test(location.search) && window.Deck && Deck.param) Deck.param('subs', O.subs); if (S.mode === 'playing') notifyHost(true); emit({ type: 'option', key: 'subs', value: O.subs }); }
      if (S.ch) {
        var was = S.mode === 'playing', frac = S.tl && S.tl.dur ? S.t / S.tl.dur : 0;
        S.tl = timeline(S.ch); S.t = frac * S.tl.dur;
        stopAudio(); if (was) { loadAudio(); if (!(S.breathLeft > 0)) playAudio(); }
        emit({ type: 'speak', track: track(), t: S.t });
      }
      paint();
    }
  });
  new MutationObserver(function () { paint(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  // ---------- autostart: the public deck plays by itself 3 s after it is ready (in 3D: after the 3D view is in place) ----------
  // ?autoplay=0 turns it off, ?autoplay=1 forces it. Never on a sync role, nor on the local workbench (review/server.mjs) or a
  // page that sets window.DECK_NO_AUTOSTART (the checks), unless forced. A gesture during the wait (key, click, tap, wheel, a
  // navigation) cancels it: the viewer has the hand, and play is one click away. The language and 2D / 3D switches do not count.
  (function () {
    var qa = q('autoplay', '0|1'); if (!PUB || qa === '0') return;
    var dead = false, timer = 0, poll = 0, n = 0, off = null, EV = ['keydown', 'pointerdown', 'wheel', 'touchstart'];
    function stop() { dead = true; clearTimeout(timer); clearInterval(poll); EV.forEach(function (k) { window.removeEventListener(k, gesture, true); }); if (off) off(); }
    function gesture(e) { var t = e && e.target; if (t && t.closest && t.closest('#lang,#t3d,#cine-ov,#tsound')) return; stop(); }
    function allowed() { return qa === '1' || !(window.DECK_NO_AUTOSTART || (window.DECK_REVIEW && window.DECK_REVIEW.hub)); }
    function ready() {
      var C = window.Cinematic, d = Deck.state && Deck.state(); if (document.readyState !== 'complete' || !d || !d.slide || d.transition) return false;
      if (C && C.pending3d) return false;                                                    // the 3D view is on its way (cinematic/loader.js)
      if (C && C.instance && C.instance.active) { var s = C.stats(); return !!(s && s.tx >= 1); }
      return true;
    }
    function fire() { if (dead) return; stop(); if (S.mode === 'playing' || !allowed()) return; autoRan = true; play(); }
    EV.forEach(function (k) { window.addEventListener(k, gesture, true); });
    if (Deck.on) off = Deck.on(function (ev) { if (ev && (ev.type === 'pointer' || (ev.type === 'nav' && ev.by === 'user'))) stop(); });
    poll = setInterval(function () { if (dead) return; if (ready()) { clearInterval(poll); if (!allowed()) return stop(); timer = setTimeout(fire, 3000); } else if (++n > 200) stop(); }, 200);
  })();

  setInterval(function () { hookFrames(); tick(); }, 50);
  paint();
  // Never auto-start on load: playback only starts on an explicit gesture (play button or Space).

  window.Presenter = {
    play: play, pause: pause, toggle: toggle, reset: reset, set: set, sentence: seekSentence, goSentence: goSentence, seek: seek, refresh: refresh, timerWindow: popup,
    avatar: function (on) { set('avatar', !!on); },
    on: function (fn) { listeners.push(fn); }, pipe: function (w) { pipes.push(w); },
    order: order, totals: totals, log: function () { return S.log; },
    // The click track of the running order as it is now (regenerated at each call: it follows the organiser).
    clicks: function (lang) { return T.clicks(order().map(chapter), lang || O.voice, { noAudio: !O.sound, gap: function (a, b) { return gapTo(a.id, b.id); } }); },
    state: function () { var tt = totals(); return { mode: S.mode, elapsed: tt.all - tt.left, total: tt.all, autoStart: autoStart, id: S.key, t: S.t, dur: S.tl ? S.tl.dur : 0, playing: S.mode === 'playing', breath: S.breathLeft > 0, rate: O.speed, voice: O.voice, sound: O.sound, subs: O.subs, avatar: O.avatar, layout: O.layout, size: O.size, subtitle: lastSub || '', note: note.hidden ? '' : note.textContent, audio: !!S.audio, held: !!S.held, msg: S.msg, track: S.ch ? track() : null, avatarStats: av ? av.stats() : null }; }
  };
})();
