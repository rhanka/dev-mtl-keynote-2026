// Multi-screen local sync (Lot 1): speaker, remote, screen, 3d over BroadcastChannel('kd-sync-v1').
// Loaded lazily ONLY when location.hash carries role=<speaker|remote|screen|3d>.
// Uses the existing Deck and Presenter public APIs without modifying presenter.js.
(function () {
  'use strict';
  var RM = /[?#&]role=(speaker|remote|screen|3d)(?:&|$)/.exec(location.hash + '&' + location.search);
  if (!RM) return;
  var ROLE = RM[1];
  var Deck = window.Deck, Presenter = window.Presenter, T = window.PZTiming, SC = window.PRESENTER_SCRIPT, D = window.DECK, CAT = window.DECK_CATALOG || {};
  if (!Deck || !Presenter || !T || !SC) return;

  function qHash(name, re) {
    var m = new RegExp('[?#&]' + name + '=(' + re + ')(?:&|$)').exec(location.hash + '&' + location.search);
    return m ? m[1] : null;
  }

  var PIN_SUBS = ROLE === 'screen' ? qHash('subs', 'en|fr|off') : null;
  var PIN_SOUND = ROLE === 'screen' ? qHash('sound', '0|1') : null;
  var CAN_SOUND = ROLE === 'screen' && PIN_SOUND !== '0';
  var MUTED_ROLE = !CAN_SOUND;
  var TAB_ID = ROLE + '-' + Math.random().toString(36).slice(2, 8);
  var CHANNEL_NAME = 'kd-sync-v1';
  var PRESENTER_KEY = 'kd-presenter-v1';

  // ---------- chapters lookup ----------
  var byId = {};
  (SC.chapters || []).forEach(function (c) { byId[c.id] = c; });
  function getChapter(key) { return byId[key] || { id: key || '', fr: [], en: [], unscripted: true }; }
  function uiLang() { return document.documentElement.lang === 'en' ? 'en' : 'fr'; }
  function chapterLabel(key) {
    if (!key) return '';
    var p = key.split('/'), l = ((CAT[p[0]] || {}).labels || {})[p[1]];
    if (!l) return key;
    return typeof l === 'string' ? l : (l[uiLang()] || l.fr || l.en || key);
  }
  function deckChapter() {
    var s = Deck.state();
    return s && s.slide && s.view != null ? s.slide + '/' + s.view : null;
  }
  function frameOf(slide) {
    var fs = document.querySelectorAll('#stage iframe'), f = D && D.slides && D.slides[slide] && D.slides[slide].file;
    if (!f) return null;
    for (var i = 0; i < fs.length; i++) if ((fs[i].getAttribute('src') || '').indexOf(f) >= 0) return fs[i];
    return null;
  }
  function sendSlide(slide, msg) {
    var f = frameOf(slide);
    if (!f || !f.contentWindow) return false;
    var m = {};
    for (var k in msg) m[k] = msg[k];
    m.slide = slide;
    try { f.contentWindow.postMessage(m, '*'); return true; } catch (e) { return false; }
  }

  // Call Presenter.set without overwriting localStorage['kd-presenter-v1'] shared with other tabs.
  function pSet(k, v) {
    var prev = null;
    try { prev = localStorage.getItem(PRESENTER_KEY); } catch (e) { /* ignore */ }
    try { Presenter.set(k, v); } finally {
      try {
        if (prev === null) localStorage.removeItem(PRESENTER_KEY);
        else localStorage.setItem(PRESENTER_KEY, prev);
      } catch (e) { /* ignore */ }
    }
  }

  // ---------- structural audio invariant ----------
  // Only role=screen (without #sound=0) may instantiate Audio or emit narration/clip sound.
  function stubAudioCtor() {
    return {
      play: function () { return Promise.resolve(); },
      pause: function () {},
      load: function () {},
      addEventListener: function () {},
      removeEventListener: function () {},
      muted: true, defaultMuted: true, volume: 0, paused: true, ended: false,
      currentTime: 0, duration: 0, readyState: 0, playbackRate: 1, preservesPitch: true
    };
  }
  function lockMediaWindow(win) {
    if (!MUTED_ROLE || !win || win.__kdMuteLocked) return;
    try {
      win.__kdMuteLocked = true;
      win.Audio = stubAudioCtor;
      if (win.HTMLMediaElement && win.HTMLMediaElement.prototype) {
        var origPlay = win.HTMLMediaElement.prototype.play;
        win.HTMLMediaElement.prototype.play = function () {
          try { this.muted = true; this.defaultMuted = true; this.volume = 0; } catch (e) { /* ignore */ }
          if (this.tagName === 'AUDIO') {
            try { this.pause(); } catch (e) { /* ignore */ }
            return Promise.resolve();
          }
          return origPlay ? origPlay.apply(this, arguments) : Promise.resolve();
        };
      }
      var muteCtx = function () {
        var noop = function () {};
        var node = { connect: noop, disconnect: noop, gain: { value: 0, setValueAtTime: noop, linearRampToValueAtTime: noop, exponentialRampToValueAtTime: noop } };
        return { state: 'suspended', currentTime: 0, destination: {}, sampleRate: 44100, resume: function () { return Promise.resolve(); }, suspend: function () { return Promise.resolve(); }, close: function () { return Promise.resolve(); }, createGain: function () { return node; }, createOscillator: function () { return { connect: noop, start: noop, stop: noop, frequency: { value: 0, setValueAtTime: noop }, type: 'sine' }; }, createBiquadFilter: function () { return { connect: noop, frequency: { value: 0 }, Q: { value: 0 }, type: 'lowpass' }; }, createBuffer: function () { return { getChannelData: function () { return new Float32Array(1); } }; }, createBufferSource: function () { return { connect: noop, start: noop, stop: noop, buffer: null }; } };
      };
      if (win !== window) {
        try { win.AudioContext = muteCtx; win.webkitAudioContext = muteCtx; } catch (e) { /* ignore */ }
      }
      if (win.document) {
        var els = win.document.querySelectorAll('audio,video');
        for (var i = 0; i < els.length; i++) {
          els[i].muted = true; els[i].defaultMuted = true; els[i].volume = 0;
          if (els[i].tagName === 'AUDIO') try { els[i].pause(); } catch (e) { /* ignore */ }
        }
      }
    } catch (e) { /* cross-origin iframe */ }
  }
  function silenceClips() {
    if (!MUTED_ROLE) return;
    var fs = document.querySelectorAll('#stage iframe');
    for (var i = 0; i < fs.length; i++) {
      try {
        var w = fs[i].contentWindow;
        if (w) lockMediaWindow(w);
        var els = w && w.document ? w.document.querySelectorAll('audio,video') : [];
        for (var j = 0; j < els.length; j++) {
          els[j].muted = true; els[j].volume = 0;
          if (els[j].tagName === 'AUDIO' && !els[j].paused) try { els[j].pause(); } catch (e) { /* ignore */ }
        }
      } catch (e) { /* ignore */ }
    }
    var topMedia = document.querySelectorAll('audio,video');
    for (var k = 0; k < topMedia.length; k++) {
      topMedia[k].muted = true; topMedia[k].volume = 0;
      if (topMedia[k].tagName === 'AUDIO' && !topMedia[k].paused) try { topMedia[k].pause(); } catch (e) { /* ignore */ }
    }
    if (ROLE === '3d' && window.Cinematic && window.Cinematic.instance) {
      try {
        var inst = window.Cinematic.instance;
        inst.presenter({ type: 'clip', action: 'sound', sound: false });
        if (inst.debug && inst.debug.kit && inst.debug.kit.silenceSlideClip) inst.debug.kit.silenceSlideClip();
      } catch (e) { /* ignore */ }
    }
  }

  if (MUTED_ROLE) {
    lockMediaWindow(window);
    pSet('sound', false);
  }
  if (ROLE === 'speaker' || ROLE === 'remote') {
    pSet('avatar', false);
  }
  if (ROLE === 'screen') {
    if (PIN_SUBS) pSet('subs', PIN_SUBS);
    if (PIN_SOUND === '0') pSet('sound', false);
  }

  document.body.classList.add('sync-on', 'sync-role-' + ROLE);
  if (MUTED_ROLE) document.body.classList.add('sync-muted');

  // ---------- canonical discrete sync state ----------
  var state = {
    rev: 0,
    chapter: deckChapter() || (Presenter.order()[0] || ''),
    sub: 0,
    sentence: 0,
    playing: false,
    mode: 'manual', // 'voice' | 'silent' | 'manual'
    subs: PIN_SUBS || (Presenter.state().subs || 'en'),
    lang: uiLang(),
    sound: PIN_SOUND === '1' ? true : false,
    clip: false
  };
  var isPilot = (ROLE === 'speaker' || ROLE === 'remote');
  var remoteGuardUntil = 0;
  var armed = false;
  var dupScreenWarn = false;
  var sentActive = false;
  var peers = {}; // tabId -> { role, armed, at }
  var slideSub = {}; // 'slide/view' -> sub integer
  var pendingApply = null; // deferred target chapter/sub/sentence while transitioning
  var pendingPilotSeek = null; // deferred pilot sentence seek after crossing to previous chapter
  var navGuard = null; // shields pilot chapter/sentence briefly against stale slide `sequence` echoes
  var wakeLock = null;

  function currentSentenceIndex() {
    var ps = Presenter.state();
    var ch = getChapter(ps.id || state.chapter);
    var tl = T.chapter(ch, ps.voice || state.lang);
    if (!tl.segs.length) return -1;
    var idx = -1;
    tl.segs.forEach(function (g, k) { if (ps.t >= g.s - 0.05) idx = k; });
    return idx < 0 ? 0 : idx;
  }

  function seekToSentence(target) {
    if (target == null || target < 0) return;
    var ps = Presenter.state();
    var ch = getChapter(ps.id || state.chapter);
    var tl = T.chapter(ch, ps.voice || state.lang);
    if (!tl.segs.length) return;
    var want = Math.max(0, Math.min(tl.segs.length - 1, target));
    for (var guard = 0; guard < tl.segs.length + 3; guard++) {
      var cur = currentSentenceIndex();
      var psNow = Presenter.state();
      if (cur === want && !(want === 0 && psNow.playing && psNow.t > tl.segs[0].s + 1.2)) break;
      if (cur < want) Presenter.sentence(1);
      else if (cur > want || (want === 0 && psNow.playing && psNow.t > tl.segs[0].s + 1.2)) Presenter.sentence(-1);
      else break;
    }
  }

  function setDeckLang(targetLang) {
    if (targetLang !== 'fr' && targetLang !== 'en') return;
    if (uiLang() === targetLang) return;
    var b = document.getElementById('lang');
    if (b) b.click();
  }

  // ---------- BroadcastChannel transport ----------
  var bc = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;
  function postMsg(msg) {
    if (!bc) return;
    try { bc.postMessage(msg); } catch (e) { /* channel closed */ }
  }
  function snapshot(why) {
    return {
      type: 'state',
      from: TAB_ID,
      role: ROLE,
      why: why || 'update',
      rev: state.rev,
      chapter: state.chapter,
      sub: state.sub,
      sentence: state.sentence,
      playing: state.playing,
      mode: state.mode,
      subs: state.subs,
      lang: state.lang,
      sound: state.sound,
      clip: !!state.clip
    };
  }
  function broadcast(why) {
    state.rev += 1;
    postMsg(snapshot(why));
    render();
  }

  function applyLocalAudioPolicy() {
    if (MUTED_ROLE) {
      if (Presenter.state().sound) pSet('sound', false);
      silenceClips();
      return;
    }
    // screen with audio enabled: narration plays only in mode==='voice' && sound===true.
    // In hybrid mode ('silent' or 'manual'), narration stays muted (O.sound=false) while decision/blind clips play with sound.
    var wantNarration = state.mode === 'voice' && !!state.sound;
    if (Presenter.state().sound !== wantNarration) pSet('sound', wantNarration);
  }

  function applySubStep(chapter, sub) {
    if (!chapter || sub == null) return;
    var parts = chapter.split('/'), sl = parts[0];
    if (sl !== 'decision') return;
    if ((slideSub[chapter] || 0) === sub) return;
    sendSlide(sl, { type: 'next', sub: sub });
    slideSub[chapter] = sub;
  }

  function applyManualClip(chapter, clipOn, sub) {
    if (chapter !== 'decision/blind') return;
    if (clipOn) {
      sendSlide('decision', { type: 'clip', sound: CAN_SOUND, hosted: false });
      if (ROLE === '3d' && window.Cinematic && window.Cinematic.instance) {
        try { window.Cinematic.instance.presenter({ type: 'clip', sound: false, hosted: false }); } catch (e) { /* ignore */ }
      }
    } else if (sub === 0) {
      sendSlide('decision', { type: 'clip', action: 'stop' });
      if (ROLE === '3d' && window.Cinematic && window.Cinematic.instance) {
        try { window.Cinematic.instance.presenter({ type: 'clip', action: 'stop' }); } catch (e) { /* ignore */ }
      }
    }
    if (MUTED_ROLE) silenceClips();
  }

  function applyRemote(m) {
    var prev = {
      chapter: state.chapter,
      sub: state.sub,
      sentence: state.sentence,
      playing: state.playing,
      mode: state.mode,
      subs: state.subs,
      lang: state.lang,
      sound: state.sound,
      clip: state.clip
    };
    isPilot = false;
    pendingPilotSeek = null;
    navGuard = null;
    remoteGuardUntil = performance.now() + 500;

    state.rev = m.rev;
    if (m.chapter) state.chapter = m.chapter;
    if (typeof m.sub === 'number') state.sub = m.sub;
    if (typeof m.sentence === 'number') state.sentence = m.sentence;
    if (typeof m.playing === 'boolean') state.playing = m.playing;
    if (m.mode === 'voice' || m.mode === 'silent' || m.mode === 'manual') state.mode = m.mode;
    if (m.subs === 'en' || m.subs === 'fr' || m.subs === 'off') state.subs = m.subs;
    if (m.lang === 'fr' || m.lang === 'en') state.lang = m.lang;
    if (typeof m.sound === 'boolean') state.sound = m.sound;
    state.clip = !!m.clip;

    // 1. Language
    if (state.lang !== uiLang()) setDeckLang(state.lang);

    // 2. Subtitles (pinned on screen if #subs= was given)
    var effSubs = PIN_SUBS || state.subs;
    if (Presenter.state().subs !== effSubs) pSet('subs', effSubs);

    // 3. Audio policy (structural mute on speaker/remote/3d/screen#sound=0; narration vs hybrid on screen)
    applyLocalAudioPolicy();

    // 4. Navigation to chapter
    var curCh = deckChapter();
    var chapterChanged = state.chapter && state.chapter !== curCh;
    if (chapterChanged) {
      var parts = state.chapter.split('/');
      if (parts.length >= 2) Deck.go(parts[0], parts.slice(1).join('/'));
    }

    // 5. Play / Pause transport
    var ps = Presenter.state();
    if (state.playing && !ps.playing) {
      Presenter.play();
    } else if (!state.playing && ps.playing) {
      Presenter.pause();
    }

    // 6. Sub-step, sentence, and manual clip (apply immediately if already on target chapter, else defer until arrival)
    if (m.why === 'sentence') sentActive = true;
    else if (chapterChanged || m.why === 'nav') sentActive = false;
    var wantSent = (m.why === 'sentence' || m.why === 'hello' || state.sentence !== prev.sentence || chapterChanged) ? state.sentence : null;
    if (!chapterChanged && Presenter.state().id === state.chapter) {
      applySubStep(state.chapter, state.sub);
      if (wantSent != null && wantSent >= 0) seekToSentence(wantSent);
      if (!state.playing && state.clip !== prev.clip) applyManualClip(state.chapter, state.clip, state.sub);
      pendingApply = null;
    } else {
      pendingApply = {
        chapter: state.chapter,
        sub: state.sub,
        sentence: wantSent,
        clip: !state.playing ? state.clip : false,
        until: performance.now() + 6000
      };
    }

    if (MUTED_ROLE) silenceClips();
    render();
  }

  function flushPending() {
    if (pendingPilotSeek) {
      if (performance.now() > pendingPilotSeek.until) { pendingPilotSeek = null; }
      else if (deckChapter() === pendingPilotSeek.chapter && !Deck.state().transition && Presenter.state().id === pendingPilotSeek.chapter) {
        seekToSentence(pendingPilotSeek.sentence);
        pendingPilotSeek = null;
        render();
      }
    }
    if (!pendingApply) return;
    if (performance.now() > pendingApply.until) { pendingApply = null; return; }
    if (deckChapter() !== pendingApply.chapter) return;
    if (Deck.state().transition) return;
    if (Presenter.state().id !== pendingApply.chapter) return;
    remoteGuardUntil = performance.now() + 350;
    applySubStep(pendingApply.chapter, pendingApply.sub);
    if (pendingApply.sentence != null && pendingApply.sentence >= 0) seekToSentence(pendingApply.sentence);
    if (pendingApply.clip) applyManualClip(pendingApply.chapter, true, pendingApply.sub);
    pendingApply = null;
    if (MUTED_ROLE) silenceClips();
    render();
  }

  if (bc) {
    bc.onmessage = function (ev) {
      var m = ev.data;
      if (!m || typeof m !== 'object' || m.from === TAB_ID) return;
      if (m.type === 'hello') {
        peers[m.from] = { role: m.role, armed: !!m.armed, at: Date.now() };
        postMsg({ type: 'pong', from: TAB_ID, role: ROLE, armed: armed });
        if (state.rev > 0 || isPilot) {
          var snap = snapshot('hello');
          if (snap.rev === 0) { state.rev = 1; snap.rev = 1; }
          postMsg(snap);
        }
        render();
        return;
      }
      if (m.type === 'pong') {
        peers[m.from] = { role: m.role, armed: !!m.armed, at: Date.now() };
        if (ROLE === 'screen' && CAN_SOUND && armed && m.role === 'screen' && m.armed) dupScreenWarn = true;
        render();
        return;
      }
      if (m.type === 'bye') {
        delete peers[m.from];
        checkDupScreens();
        render();
        return;
      }
      if (m.type === 'screen-arm') {
        peers[m.from] = { role: 'screen', armed: !!m.armed, at: Date.now() };
        if (ROLE === 'screen' && CAN_SOUND && armed && m.armed) {
          dupScreenWarn = true;
          postMsg({ type: 'screen-arm', from: TAB_ID, armed: true });
        }
        render();
        return;
      }
      if (m.type === 'state') {
        peers[m.from] = { role: m.role, armed: peers[m.from] && peers[m.from].armed, at: Date.now() };
        if (m.rev < state.rev) return;
        if (m.rev === state.rev && m.why !== 'hello') return;
        applyRemote(m);
      }
    };
    window.addEventListener('beforeunload', function () { postMsg({ type: 'bye', from: TAB_ID }); });
  }

  function checkDupScreens() {
    if (!(ROLE === 'screen' && CAN_SOUND && armed)) { dupScreenWarn = false; return; }
    var found = false;
    for (var k in peers) if (peers[k].role === 'screen' && peers[k].armed) found = true;
    dupScreenWarn = found;
  }

  // ---------- pilot actions (last acting screen wins) ----------
  var actionSeq = 0;
  function claimPilot() {
    actionSeq += 1;
    isPilot = true;
    remoteGuardUntil = 0;
    pendingApply = null;
    pendingPilotSeek = null;
    navGuard = null;
    return actionSeq;
  }

  function readDecisionClipPlaying() {
    try {
      var f = frameOf('decision');
      if (!f || !f.contentDocument) return false;
      var box = f.contentDocument.querySelector('.dc-clip');
      return !!(box && box.classList.contains('is-playing'));
    } catch (e) { return false; }
  }

  function doNext() {
    var seq = claimPilot();
    var beforeCh = deckChapter();
    var beforeSub = slideSub[beforeCh] || 0;
    var wasClip = beforeCh === 'decision/blind' && readDecisionClipPlaying();
    Deck.next();
    setTimeout(function () {
      if (seq !== actionSeq) return;
      var afterCh = deckChapter() || state.chapter;
      var afterSub = slideSub[afterCh] || 0;
      var nowClip = afterCh === 'decision/blind' && readDecisionClipPlaying();
      var changed = false;
      if (afterCh !== state.chapter) {
        state.chapter = afterCh; state.sub = afterSub; state.sentence = 0; state.clip = false; changed = true;
      } else if (afterCh === 'decision/blind' && !state.playing) {
        var nextClip = (!wasClip && nowClip) ? true : (afterSub > 0 || !nowClip) ? false : state.clip;
        if (nextClip !== state.clip || afterSub !== state.sub) { state.clip = nextClip; state.sub = afterSub; changed = true; }
      } else if (afterSub !== beforeSub && afterSub !== state.sub) {
        state.sub = afterSub; state.clip = false; changed = true;
      }
      if (MUTED_ROLE) silenceClips();
      if (changed) broadcast('nav');
    }, 90);
  }

  function doPrev() {
    var seq = claimPilot();
    Deck.prev();
    setTimeout(function () {
      if (seq !== actionSeq) return;
      var afterCh = deckChapter() || state.chapter;
      var afterSub = slideSub[afterCh] || 0;
      var changed = false;
      if (afterCh !== state.chapter) {
        state.chapter = afterCh; state.sub = afterSub; state.sentence = 0; state.clip = false; changed = true;
      } else if (afterSub !== state.sub) {
        state.sub = afterSub; state.clip = false; changed = true;
      }
      if (MUTED_ROLE) silenceClips();
      if (changed) broadcast('nav');
    }, 90);
  }

  function doGoto(key) {
    if (!key) return;
    claimPilot();
    var parts = key.split('/');
    if (parts.length < 2) return;
    state.chapter = key;
    state.sub = 0;
    state.sentence = 0;
    state.clip = false;
    navGuard = { chapter: key, sentence: 0, until: performance.now() + 10000 };
    Deck.go(parts[0], parts.slice(1).join('/'));
    broadcast('nav');
  }

  function resumePilotSentence(wantS) {
    if (!(wantS > 0)) return;
    if (Presenter.state().id === state.chapter) seekToSentence(wantS);
    else pendingPilotSeek = { chapter: state.chapter, sentence: wantS, until: performance.now() + 6000 };
    navGuard = { chapter: state.chapter, sentence: wantS, until: performance.now() + 10000 };
  }

  function doTogglePlay() {
    var wantS = state.sentence;
    claimPilot();
    if (state.playing) {
      state.playing = false;
      state.mode = 'manual';
      Presenter.pause();
    } else {
      state.playing = true;
      state.mode = state.sound ? 'voice' : 'silent';
      applyLocalAudioPolicy();
      Presenter.play();
      resumePilotSentence(wantS);
    }
    if (MUTED_ROLE) silenceClips();
    broadcast('transport');
  }

  function doSetMode(mode) {
    if (mode !== 'manual' && mode !== 'silent' && mode !== 'voice') return;
    var wantS = state.sentence;
    claimPilot();
    state.mode = mode;
    if (mode === 'manual') {
      state.playing = false;
      state.sound = false;
      Presenter.pause();
    } else if (mode === 'silent') {
      state.playing = true;
      state.sound = false;
      applyLocalAudioPolicy();
      Presenter.play();
      resumePilotSentence(wantS);
    } else {
      state.playing = true;
      state.sound = true;
      applyLocalAudioPolicy();
      Presenter.play();
      resumePilotSentence(wantS);
    }
    if (MUTED_ROLE) silenceClips();
    broadcast('transport');
  }

  function doToggleSound() {
    claimPilot();
    state.sound = !state.sound;
    if (state.playing) state.mode = state.sound ? 'voice' : 'silent';
    applyLocalAudioPolicy();
    broadcast('option');
  }

  function doCycleSubs() {
    claimPilot();
    state.subs = state.subs === 'en' ? 'fr' : state.subs === 'fr' ? 'off' : 'en';
    if (!PIN_SUBS) pSet('subs', state.subs);
    broadcast('option');
  }

  function doToggleLang() {
    claimPilot();
    state.lang = state.lang === 'fr' ? 'en' : 'fr';
    setDeckLang(state.lang);
    broadcast('option');
  }

  function goChapterAtSentence(key, sentIdx) {
    if (!key) return;
    claimPilot();
    var parts = key.split('/');
    if (parts.length < 2) return;
    state.chapter = key;
    state.sub = 0;
    state.sentence = Math.max(0, sentIdx || 0);
    state.clip = false;
    pendingPilotSeek = { chapter: key, sentence: state.sentence, until: performance.now() + 6000 };
    navGuard = { chapter: key, sentence: state.sentence, until: performance.now() + 10000 };
    Deck.go(parts[0], parts.slice(1).join('/'));
    if (MUTED_ROLE) silenceClips();
    broadcast('sentence');
  }

  function doSentence(dir) {
    var ch = getChapter(state.chapter);
    var sents = T.sentences(ch, state.lang);
    var cur = (state.playing && !pendingPilotSeek && Presenter.state().id === state.chapter) ? currentSentenceIndex() : Math.max(0, Math.min(sents.length - 1, state.sentence));
    if (dir > 0) {
      if (!sents.length || cur >= sents.length - 1) {
        doNext();
        return;
      }
      claimPilot();
      var next = cur + 1;
      state.sentence = next;
      if (Presenter.state().id === state.chapter) seekToSentence(next);
      broadcast('sentence');
      return;
    }
    if (dir < 0) {
      if (!sents.length || cur <= 0) {
        var ord = Presenter.order();
        var ci = ord.indexOf(state.chapter);
        if (ci > 0) {
          var prevKey = ord[ci - 1];
          var prevSents = T.sentences(getChapter(prevKey), state.lang);
          goChapterAtSentence(prevKey, Math.max(0, prevSents.length - 1));
        }
        return;
      }
      claimPilot();
      var prev = cur - 1;
      state.sentence = prev;
      if (Presenter.state().id === state.chapter) seekToSentence(prev);
      broadcast('sentence');
    }
  }

  function doToggleClip() {
    if (state.chapter !== 'decision/blind') return;
    claimPilot();
    state.clip = !state.clip;
    if (state.playing) {
      state.playing = false;
      state.mode = 'manual';
      Presenter.pause();
    }
    applyManualClip(state.chapter, state.clip, state.sub);
    broadcast('nav');
  }

  // ---------- observe local Deck & Presenter events ----------
  window.addEventListener('message', function (ev) {
    var m = ev.data;
    if (!m || m.source !== 'slide') return;
    if (m.type === 'state' && m.slide && m.view != null && typeof m.sub === 'number') {
      var k = m.slide + '/' + m.view;
      var prevSub = slideSub[k];
      slideSub[k] = m.sub;
      if (isPilot && performance.now() > remoteGuardUntil && k === state.chapter && prevSub != null && prevSub !== m.sub) {
        state.sub = m.sub;
        if (m.sub > 0) state.clip = false;
        broadcast('nav');
      }
    }
    if (m.type === 'clip-end' && isPilot && state.chapter === 'decision/blind') {
      state.clip = false;
      state.sub = 1;
      broadcast('nav');
    }
  });

  if (Deck.on) {
    Deck.on(function (ev) {
      if (!ev) return;
      if (ev.type === 'nav' && ev.slide && ev.view != null) {
        var k = ev.slide + '/' + ev.view;
        var inGuard = performance.now() < remoteGuardUntil;
        if (!inGuard && (ev.by === 'user' || isPilot)) {
          if (ev.by === 'user') claimPilot();
          if (navGuard && performance.now() < navGuard.until && k !== navGuard.chapter) return;
          if (k !== state.chapter) {
            state.chapter = k;
            state.sub = slideSub[k] || 0;
            state.sentence = 0;
            state.clip = false;
            broadcast('nav');
          }
        }
      } else if (ev.type === 'lang' && (ev.lang === 'fr' || ev.lang === 'en')) {
        if (performance.now() > remoteGuardUntil && ev.lang !== state.lang) {
          claimPilot();
          state.lang = ev.lang;
          broadcast('option');
        }
      }
    });
  }

  if (Presenter.on) {
    Presenter.on(function (ev) {
      if (!ev) return;
      if (MUTED_ROLE && Presenter.state().sound) pSet('sound', false);
      if (ev.type === 'speak') {
        flushPending();
        if (navGuard && performance.now() < navGuard.until && Presenter.state().id === navGuard.chapter && navGuard.sentence > 0 && currentSentenceIndex() !== navGuard.sentence) {
          seekToSentence(navGuard.sentence);
          render();
        }
      }
      if (ev.type === 'mode' && performance.now() > remoteGuardUntil) {
        var nowPlay = ev.mode === 'playing';
        if (isPilot && nowPlay !== state.playing) {
          state.playing = nowPlay;
          state.mode = nowPlay ? (state.sound ? 'voice' : 'silent') : 'manual';
          broadcast('transport');
        }
      }
      if (ev.type === 'option' && performance.now() > remoteGuardUntil && isPilot) {
        if (ev.key === 'subs' && ev.value !== state.subs) { state.subs = ev.value; broadcast('option'); }
      }
    });
  }

  // ---------- keyboard & Bluetooth ring / clicker support ----------
  // Rings / presentation clickers send standard keyboard events (ArrowRight/Left, PageDown/PageUp, Space).
  function handleKey(e) {
    if (e.ctrlKey || e.metaKey) return;
    var tag = e.target && e.target.tagName ? e.target.tagName : '';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag) || (e.target && e.target.isContentEditable)) return;

    if (e.altKey) {
      if (ROLE === 'speaker' || ROLE === 'remote') {
        if (e.code === 'Comma') { e.preventDefault(); e.stopPropagation(); doSentence(-1); return; }
        if (e.code === 'Period') { e.preventDefault(); e.stopPropagation(); doSentence(1); return; }
      }
      return;
    }

    var k = e.key;
    var inIframe = !!(e.view && e.view !== window);
    if (ROLE === 'speaker' || ROLE === 'remote') {
      if (k === 'ArrowRight' || k === 'PageDown' || k === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); doNext(); return; }
      if (k === 'ArrowLeft' || k === 'PageUp' || k === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); doPrev(); return; }
      if (!inIframe && (k === ' ' || k === 'k' || k === 'K')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) doTogglePlay(); return; }
      if (!inIframe && (k === 'l' || k === 'L')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) doToggleLang(); return; }
    } else if (ROLE === 'screen') {
      // Fallback pilot directly on projector screen (Space / arrows / clicker)
      if (k === 'ArrowRight' || k === 'PageDown') { e.preventDefault(); e.stopPropagation(); doNext(); return; }
      if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); e.stopPropagation(); doPrev(); return; }
      if (!inIframe && (k === ' ' || k === 'k' || k === 'K')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) doTogglePlay(); return; }
    }
  }
  window.addEventListener('keydown', handleKey, true);

  // Hook same-origin slide iframes for both structural muting AND ring/clicker key capture.
  function hookIframe(f) {
    if (!f || f.__kdSyncHooked) return;
    f.__kdSyncHooked = true;
    var attach = function () {
      try {
        var w = f.contentWindow;
        if (!w) return;
        if (MUTED_ROLE) lockMediaWindow(w);
        if (!w.__kdSyncKey) {
          w.__kdSyncKey = true;
          w.addEventListener('keydown', handleKey, true);
        }
      } catch (e) { /* cross-origin / file:// */ }
    };
    f.addEventListener('load', attach);
    attach();
  }
  function scanIframes() {
    var fs = document.querySelectorAll('#stage iframe');
    for (var i = 0; i < fs.length; i++) hookIframe(fs[i]);
  }
  var stageEl = document.getElementById('stage');
  if (stageEl && (ROLE === 'speaker' || ROLE === 'remote')) stageEl.inert = true;
  if (stageEl && window.MutationObserver) {
    new MutationObserver(scanIframes).observe(stageEl, { childList: true, subtree: true });
  }
  scanIframes();

  // ---------- Wake Lock (remote smartphone) ----------
  function requestWakeLock() {
    if (ROLE !== 'remote' || !navigator.wakeLock || !navigator.wakeLock.request) return;
    if (document.visibilityState !== 'visible') return;
    navigator.wakeLock.request('screen').then(function (wl) {
      wakeLock = wl;
      wl.addEventListener('release', function () { wakeLock = null; render(); });
      render();
    }).catch(function () { /* permission or unsupported */ });
  }
  if (ROLE === 'remote') {
    requestWakeLock();
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        requestWakeLock();
        postMsg({ type: 'hello', from: TAB_ID, role: ROLE, armed: false });
      }
    });
    window.addEventListener('pointerdown', function onceWake() {
      if (!wakeLock) requestWakeLock();
    }, { passive: true });
  }

  // ---------- screen audio + fullscreen arming gate ----------
  var gateEl = null, armBadgeEl = null, dupWarnEl = null, manualSubsEl = null, manualSubsSpan = null;
  var armHideTimer = 0;

  function unlockAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        var ctx = new AC();
        if (ctx.state === 'suspended') ctx.resume().catch(function () {});
        var buf = ctx.createBuffer(1, 1, 22050);
        var src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      }
    } catch (e) { /* ignore */ }
  }

  function armScreen(wantFullscreen) {
    if (!CAN_SOUND) return;
    unlockAudio();
    armed = true;
    if (gateEl) gateEl.hidden = true;
    if (wantFullscreen && !document.fullscreenElement && document.documentElement.requestFullscreen) {
      document.documentElement.requestFullscreen().catch(function () {});
    }
    postMsg({ type: 'screen-arm', from: TAB_ID, armed: true });
    checkDupScreens();
    if (state.playing && !Presenter.state().playing) {
      applyLocalAudioPolicy();
      Presenter.play();
    }
    render();
    clearTimeout(armHideTimer);
    armHideTimer = setTimeout(function () {
      if (armBadgeEl && state.playing) armBadgeEl.classList.add('is-quiet');
    }, 4500);
  }

  // ---------- UI builders ----------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  var ui = {};

  function buildScreenUI() {
    manualSubsEl = el('div', 'sync-subs');
    manualSubsEl.id = 'sync-subs';
    manualSubsSpan = el('span');
    manualSubsEl.appendChild(manualSubsSpan);
    document.body.appendChild(manualSubsEl);

    if (CAN_SOUND) {
      gateEl = el('div', 'sync-gate');
      gateEl.id = 'sync-gate';
      gateEl.setAttribute('role', 'dialog');
      gateEl.setAttribute('aria-modal', 'true');
      var card = el('div', 'sync-gate-card');
      var status = el('div', 'sync-gate-status', 'SON NON ARMÉ');
      var btn = el('button', 'sync-gate-btn', 'Cliquer pour armer le son et le plein écran');
      btn.type = 'button';
      btn.id = 'sync-arm-btn';
      btn.addEventListener('click', function () { armScreen(true); btn.blur(); });
      var hint = el('p', 'sync-gate-hint', 'Mode hybride (clips sonores) et voix off · Seul cet écran émet du son.');
      var altBtn = el('button', 'sync-gate-alt', 'Armer le son sans plein écran');
      altBtn.type = 'button';
      altBtn.id = 'sync-arm-only';
      altBtn.addEventListener('click', function () { armScreen(false); altBtn.blur(); });
      card.append(status, btn, hint, altBtn);
      gateEl.appendChild(card);
      document.body.appendChild(gateEl);

      armBadgeEl = el('div', 'sync-arm-badge');
      armBadgeEl.id = 'sync-arm-badge';
      armBadgeEl.setAttribute('role', 'status');
      document.body.appendChild(armBadgeEl);

      dupWarnEl = el('div', 'sync-dup-warn', '⚠ Attention : deux écrans sonores sont armés dans ce navigateur.');
      dupWarnEl.id = 'sync-dup-warn';
      dupWarnEl.hidden = true;
      document.body.appendChild(dupWarnEl);
    }
  }

  function buildPilotUI() {
    var root = el('div', 'sync-shell sync-shell-' + ROLE);
    root.id = 'sync-ui';

    // Top bar
    var top = el('header', 'sync-top');
    var left = el('div', 'sync-top-left');
    var badge = el('span', 'sync-badge', ROLE === 'speaker' ? 'SPEAKER · MUET' : 'REMOTE · MUET');
    var peerPill = el('span', 'sync-peers', 'Local');
    var wakePill = ROLE === 'remote' ? el('span', 'sync-wake', 'Écran éveillé') : null;
    left.append(badge, peerPill);
    if (wakePill) left.appendChild(wakePill);

    var meta = el('div', 'sync-top-meta');
    var chapIdx = el('span', 'sync-chap-idx', '1 / 1');
    var chapTitle = el('span', 'sync-chap-title', '');
    meta.append(chapIdx, chapTitle);

    var clockBox = el('div', 'sync-clock-box');
    var remain = el('span', 'sync-remain', '−0:00');
    var margin = el('span', 'sync-margin', '');
    clockBox.append(remain, margin);

    top.append(left, meta, clockBox);

    // Main content
    var main = el('div', 'sync-main');

    // Left (or top on remote): placeholder slot where #stage sits visually + upcoming chapters on speaker
    var side = el('div', 'sync-side');
    var stageSlot = el('div', 'sync-stage-slot');
    stageSlot.id = 'sync-stage-slot';
    side.appendChild(stageSlot);

    var upcoming = null;
    if (ROLE === 'speaker') {
      upcoming = el('ol', 'sync-upcoming');
      side.appendChild(upcoming);
    }

    // Pitch / teleprompter column
    var pitch = el('section', 'sync-pitch');
    var pitchHead = el('div', 'sync-pitch-head');
    var sentMeta = el('span', 'sync-sent-meta', '');
    var modePill = el('span', 'sync-mode-pill', '');
    var clipBtn = el('button', 'sync-clip-btn', '▶ Clip vidéo (écran)');
    clipBtn.type = 'button';
    clipBtn.hidden = true;
    clipBtn.addEventListener('click', function () { doToggleClip(); clipBtn.blur(); });
    pitchHead.append(sentMeta, modePill, clipBtn);

    var nowLabel = el('div', 'sync-lbl', 'EN COURS');
    var nowText = el('p', 'sync-now', '—');
    var altText = el('p', 'sync-alt', '');
    var nextLabel = el('div', 'sync-lbl sync-lbl-next', 'ENSUITE');
    var nextText = el('p', 'sync-next', '—');
    pitch.append(pitchHead, nowLabel, nowText, altText, nextLabel, nextText);

    main.append(side, pitch);

    // Bottom control dock
    var dock = el('footer', 'sync-dock');
    function makeBtn(id, label, cls, fn) {
      var b = el('button', 'sync-btn ' + (cls || ''), label);
      b.type = 'button';
      if (id) b.id = id;
      b.addEventListener('click', function (e) { e.stopPropagation(); fn(); b.blur(); });
      return b;
    }

    var navRow = el('div', 'sync-nav-row');
    var bPrev = makeBtn('sync-prev', '◀ Préc.', 'sync-btn-nav', doPrev);
    var bPrevS = makeBtn('sync-prev-s', '⏮ Phrase', 'sync-btn-sent', function () { doSentence(-1); });
    var bPlay = makeBtn('sync-play', '▶ Lecture', 'sync-btn-play', doTogglePlay);
    var bNextS = makeBtn('sync-next-s', 'Phrase ⏭', 'sync-btn-sent', function () { doSentence(1); });
    var bNext = makeBtn('sync-next', 'Suivant ▶', 'sync-btn-nav sync-btn-next', doNext);

    if (ROLE === 'remote') {
      var r1 = el('div', 'sync-thumb-row');
      bPrevS.textContent = '⏮';
      bNextS.textContent = '⏭';
      r1.append(bPrevS, bPlay, bNextS);
      var r2 = el('div', 'sync-thumb-row sync-thumb-nav');
      r2.append(bPrev, bNext);
      navRow.append(r1, r2);
    } else {
      navRow.append(bPrev, bPrevS, bPlay, bNextS, bNext);
    }

    var optRow = el('div', 'sync-opt-row');
    var modeGrp = el('div', 'sync-seg');
    var bManual = makeBtn('sync-m-manual', 'Manuel', 'sync-seg-b', function () { doSetMode('manual'); });
    var bSilent = makeBtn('sync-m-silent', 'Hybride', 'sync-seg-b', function () { doSetMode('silent'); });
    var bVoice = makeBtn('sync-m-voice', 'Voix off', 'sync-seg-b', function () { doSetMode('voice'); });
    modeGrp.append(bManual, bSilent, bVoice);

    var bSubs = makeBtn('sync-subs-btn', 'ST EN', 'sync-btn-opt', doCycleSubs);
    var bSound = makeBtn('sync-sound-btn', '🔇 Voix écran', 'sync-btn-opt', doToggleSound);
    var bLang = makeBtn('sync-lang-btn', 'FR', 'sync-btn-opt', doToggleLang);
    var bFs = ROLE === 'remote' ? makeBtn('sync-fs-btn', '⛶ Plein écran', 'sync-btn-opt sync-btn-fs', doToggleRemoteFullscreen) : null;

    optRow.append(modeGrp, bSubs, bSound, bLang);
    if (bFs) optRow.appendChild(bFs);
    dock.append(navRow, optRow);

    root.append(top, main, dock);
    document.body.appendChild(root);

    // Remote landscape fullscreen overlay: invisible left/right zones + double-tap play/pause + hideable bottom sentence strip
    var landRoot = null, landBar = null, landCopy = null, landText = null, landNext = null, landToggle = null, landExit = null, landFlash = null, fsHint = null;
    if (ROLE === 'remote') {
      landRoot = el('div', 'sync-land');
      landRoot.id = 'sync-land';

      var zPrev = el('button', 'sync-zone sync-zone-prev');
      zPrev.type = 'button';
      zPrev.id = 'sync-zone-prev';
      zPrev.setAttribute('aria-label', 'Précédent');
      var zNext = el('button', 'sync-zone sync-zone-next');
      zNext.type = 'button';
      zNext.id = 'sync-zone-next';
      zNext.setAttribute('aria-label', 'Suivant');

      var tapTimer = 0;
      function onZoneTap(dir) {
        if (!wakeLock) requestWakeLock();
        if (tapTimer) {
          clearTimeout(tapTimer);
          tapTimer = 0;
          doTogglePlay();
          flashLand(state.playing ? '▶' : '⏸');
          return;
        }
        tapTimer = setTimeout(function () {
          tapTimer = 0;
          if (dir < 0) doPrev();
          else doNext();
        }, 320);
      }
      zPrev.addEventListener('click', function (e) { e.stopPropagation(); onZoneTap(-1); zPrev.blur(); });
      zNext.addEventListener('click', function (e) { e.stopPropagation(); onZoneTap(1); zNext.blur(); });

      landFlash = el('div', 'sync-land-flash');
      landFlash.id = 'sync-land-flash';
      landFlash.setAttribute('aria-hidden', 'true');

      landBar = el('div', 'sync-land-bar');
      landBar.id = 'sync-land-bar';
      landBar.addEventListener('click', function (e) { e.stopPropagation(); });

      landCopy = el('div', 'sync-land-copy');
      landText = el('p', 'sync-land-text', '—');
      landText.id = 'sync-land-text';
      landNext = el('p', 'sync-land-next', '');
      landNext.id = 'sync-land-next';
      landNext.hidden = true;
      landCopy.append(landText, landNext);

      landExit = el('button', 'sync-land-btn sync-land-exit', '✕');
      landExit.type = 'button';
      landExit.id = 'sync-land-exit';
      landExit.title = 'Quitter le plein écran';
      landExit.setAttribute('aria-label', 'Quitter le plein écran');
      landExit.hidden = true;
      landExit.addEventListener('click', function (e) { e.stopPropagation(); doToggleRemoteFullscreen(); landExit.blur(); });

      landToggle = el('button', 'sync-land-btn sync-land-toggle', 'Masquer');
      landToggle.type = 'button';
      landToggle.id = 'sync-land-toggle';
      landToggle.setAttribute('aria-label', 'Masquer la phrase');
      landToggle.setAttribute('aria-pressed', 'false');
      landToggle.addEventListener('click', function (e) {
        e.stopPropagation();
        landBarHidden = !landBarHidden;
        landBar.classList.toggle('is-hidden', landBarHidden);
        landToggle.textContent = landBarHidden ? 'Phrase' : 'Masquer';
        landToggle.setAttribute('aria-label', landBarHidden ? 'Afficher la phrase' : 'Masquer la phrase');
        landToggle.setAttribute('aria-pressed', landBarHidden ? 'true' : 'false');
        landToggle.blur();
        if (!landBarHidden) fitPitch(true);
      });

      landBar.append(landCopy, landExit, landToggle);
      landRoot.append(zPrev, zNext, landFlash, landBar);
      document.body.appendChild(landRoot);

      fsHint = el('div', 'sync-fs-hint');
      fsHint.id = 'sync-fs-hint';
      fsHint.setAttribute('role', 'status');
      document.body.appendChild(fsHint);
    }

    ui = {
      root: root, badge: badge, peerPill: peerPill, wakePill: wakePill,
      chapIdx: chapIdx, chapTitle: chapTitle, remain: remain, margin: margin,
      stageSlot: stageSlot, upcoming: upcoming, pitch: pitch,
      sentMeta: sentMeta, modePill: modePill, clipBtn: clipBtn,
      nowLabel: nowLabel, nowText: nowText, altText: altText, nextLabel: nextLabel, nextText: nextText,
      bPlay: bPlay, bManual: bManual, bSilent: bSilent, bVoice: bVoice,
      bSubs: bSubs, bSound: bSound, bLang: bLang, bFs: bFs,
      landRoot: landRoot, landBar: landBar, landText: landText, landNext: landNext, landToggle: landToggle,
      landExit: landExit, landFlash: landFlash, fsHint: fsHint
    };

    if (ROLE === 'remote') {
      updateRemoteOrientation();
      if (landMQ) {
        if (landMQ.addEventListener) landMQ.addEventListener('change', updateRemoteOrientation);
        else if (landMQ.addListener) landMQ.addListener(updateRemoteOrientation);
      }
      if (screen.orientation && screen.orientation.addEventListener) {
        screen.orientation.addEventListener('change', updateRemoteOrientation);
      }
      window.addEventListener('orientationchange', updateRemoteOrientation);
      document.addEventListener('fullscreenchange', updateRemoteFullscreenUI);
      document.addEventListener('webkitfullscreenchange', updateRemoteFullscreenUI);
    }
    syncStagePosition();
    window.addEventListener('resize', function () {
      if (ROLE === 'remote') updateRemoteOrientation();
      else syncStagePosition();
      fitPitch(true);
    });
    if (window.ResizeObserver) {
      new ResizeObserver(syncStagePosition).observe(stageSlot);
      new ResizeObserver(function () { fitPitch(false); }).observe(pitch);
      if (landBar) new ResizeObserver(function () { fitPitch(false); }).observe(landBar);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { fitPitch(true); });
    }
  }

  var landMQ = ROLE === 'remote' && window.matchMedia ? window.matchMedia('(orientation: landscape)') : null;
  var landBarHidden = false;
  var landFlashTimer = 0;
  var fsHintTimer = 0;

  function isRemoteLandscape() {
    if (ROLE !== 'remote') return false;
    if (landMQ) return !!landMQ.matches;
    if (screen.orientation && screen.orientation.type) return screen.orientation.type.indexOf('landscape') === 0;
    return window.innerWidth > window.innerHeight;
  }

  function isDocFullscreen() {
    return !!(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function flashLand(symbol) {
    if (!ui.landFlash) return;
    ui.landFlash.textContent = symbol;
    ui.landFlash.classList.add('is-show');
    clearTimeout(landFlashTimer);
    landFlashTimer = setTimeout(function () {
      if (ui.landFlash) ui.landFlash.classList.remove('is-show');
    }, 550);
  }

  function showFsHint(msg) {
    if (!ui.fsHint) return;
    ui.fsHint.textContent = msg;
    ui.fsHint.classList.add('is-show');
    clearTimeout(fsHintTimer);
    fsHintTimer = setTimeout(function () {
      if (ui.fsHint) ui.fsHint.classList.remove('is-show');
    }, 3600);
  }

  function updateRemoteFullscreenUI() {
    var fs = isDocFullscreen();
    if (ui.bFs) {
      ui.bFs.textContent = fs ? '✕ Plein écran' : '⛶ Plein écran';
      ui.bFs.classList.toggle('is-on', fs);
    }
    if (ui.landExit) ui.landExit.hidden = !fs;
    if (!wakeLock) requestWakeLock();
    updateRemoteOrientation();
  }

  function updateRemoteOrientation() {
    if (ROLE !== 'remote') return;
    document.body.classList.toggle('sync-remote-land', isRemoteLandscape());
    syncStagePosition();
    fitPitch(true);
    if (window.requestAnimationFrame) requestAnimationFrame(function () { syncStagePosition(); fitPitch(true); });
    if (!wakeLock) requestWakeLock();
  }

  // ---------- pitch autoscale (remote portrait/landscape + speaker) ----------
  var PITCH_MIN_SCALE = 0.6, PITCH_STEP = 0.02;
  var fitKeys = { pitch: '', land: '' };
  function fitBox(box, cssVar, slot, sig, force) {
    if (!box || box.clientWidth < 20 || box.clientHeight < 20) return;
    var key = sig + '|' + box.clientWidth + 'x' + box.clientHeight;
    if (!force && fitKeys[slot] === key) return;
    var sc = 1;
    box.style.setProperty(cssVar, '1');
    while ((box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1) && sc > PITCH_MIN_SCALE + 0.001) {
      sc = Math.max(PITCH_MIN_SCALE, +(sc - PITCH_STEP).toFixed(2));
      box.style.setProperty(cssVar, String(sc));
    }
    box.scrollTop = 0;
    fitKeys[slot] = sig + '|' + box.clientWidth + 'x' + box.clientHeight;
  }
  function fitPitch(force) {
    if (!ui.root) return;
    var isLand = ROLE === 'remote' && isRemoteLandscape();
    if (!isLand && ui.pitch) {
      var sigP = (ui.nowText ? ui.nowText.textContent : '') + '|' + (ui.altText ? ui.altText.textContent : '') + '|' + (ui.nextText ? ui.nextText.textContent : '') + '|' + (ui.clipBtn && !ui.clipBtn.hidden ? 1 : 0);
      fitBox(ui.pitch, '--sy-scale', 'pitch', sigP, force);
    }
    if (isLand && ui.landBar && !landBarHidden) {
      var sigL = (ui.landText ? ui.landText.textContent : '') + '|' + (ui.landNext && !ui.landNext.hidden ? ui.landNext.textContent : '');
      fitBox(ui.landBar, '--sy-land-scale', 'land', sigL, force);
    }
  }

  function doToggleRemoteFullscreen() {
    if (ROLE !== 'remote') return;
    if (!wakeLock) requestWakeLock();
    if (isDocFullscreen()) {
      var ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) {
        try {
          var ep = ex.call(document);
          if (ep && typeof ep.catch === 'function') ep.catch(function () {});
        } catch (e) { /* ignore */ }
      }
      try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ignore */ }
      return;
    }
    var target = document.documentElement;
    var req = target.requestFullscreen || target.webkitRequestFullscreen;
    if (!req) {
      showFsHint('Tournez le téléphone en paysage (iPhone : Partager → Sur l’écran d’accueil).');
      return;
    }
    try {
      var p = req.call(target);
      if (p && typeof p.then === 'function') {
        p.then(function () {
          if (screen.orientation && typeof screen.orientation.lock === 'function') {
            try {
              var lp = screen.orientation.lock('landscape');
              if (lp && typeof lp.catch === 'function') lp.catch(function () {});
            } catch (e) { /* ignore */ }
          }
        }).catch(function () {
          showFsHint('Tournez le téléphone en paysage (iPhone : Partager → Sur l’écran d’accueil).');
        });
      }
    } catch (e) {
      showFsHint('Tournez le téléphone en paysage (iPhone : Partager → Sur l’écran d’accueil).');
    }
  }

  function syncStagePosition() {
    if (!stageEl) return;
    if (ROLE === 'remote' && isRemoteLandscape()) {
      stageEl.style.left = '0';
      stageEl.style.top = '0';
      stageEl.style.width = '100%';
      stageEl.style.height = '100%';
      stageEl.style.right = '0';
      stageEl.style.bottom = '0';
      return;
    }
    if (!ui.stageSlot) return;
    var r = ui.stageSlot.getBoundingClientRect();
    if (r.width < 20 || r.height < 20) return;
    stageEl.style.left = Math.round(r.left) + 'px';
    stageEl.style.top = Math.round(r.top) + 'px';
    stageEl.style.width = Math.round(r.width) + 'px';
    stageEl.style.height = Math.round(r.height) + 'px';
    stageEl.style.right = 'auto';
    stageEl.style.bottom = 'auto';
  }

  function build3dUI() {
    var pill = el('div', 'sync-3d-pill', '3D · MUET');
    pill.id = 'sync-3d-pill';
    document.body.appendChild(pill);
    ui.pill3d = pill;
    // Enter 3D cinematic mode automatically on boot
    var boot3d = function () {
      if (window.Cinematic && window.Cinematic.enter) {
        window.Cinematic.enter().then(function () { silenceClips(); });
      }
    };
    if (document.readyState === 'complete') setTimeout(boot3d, 350);
    else window.addEventListener('load', function () { setTimeout(boot3d, 350); });
  }

  if (ROLE === 'speaker' || ROLE === 'remote') buildPilotUI();
  else if (ROLE === 'screen') buildScreenUI();
  else if (ROLE === '3d') build3dUI();

  // ---------- render ----------
  function render() {
    var ps = Presenter.state();
    var lang = state.lang;
    var otherLang = lang === 'fr' ? 'en' : 'fr';
    var ch = getChapter(state.chapter || ps.id);
    var sents = T.sentences(ch, lang);
    var altSents = T.sentences(ch, otherLang);
    var sentIdx = state.playing ? currentSentenceIndex() : Math.max(0, Math.min(sents.length - 1, state.sentence));
    if (!sents.length) sentIdx = -1;

    // Screen UI
    if (ROLE === 'screen') {
      var effSubs = PIN_SUBS || state.subs;
      if (manualSubsEl && manualSubsSpan) {
        var subSents = effSubs === 'off' ? [] : T.sentences(ch, effSubs);
        var showManual = !ps.playing && sentActive && effSubs !== 'off' && state.sentence >= 0 && subSents[state.sentence];
        manualSubsSpan.textContent = showManual ? subSents[state.sentence] : '';
        manualSubsEl.classList.toggle('is-show', !!showManual);
        manualSubsEl.lang = effSubs;
      }
      if (armBadgeEl) {
        armBadgeEl.dataset.armed = armed ? 'true' : 'false';
        armBadgeEl.hidden = !armed && !!(gateEl && !gateEl.hidden);
        if (!armed) {
          armBadgeEl.textContent = 'SON NON ARMÉ';
          armBadgeEl.className = 'sync-arm-badge is-unarmed';
        } else {
          var modeTxt = state.mode === 'voice' ? 'VOIX OFF' : 'HYBRIDE (CLIPS)';
          armBadgeEl.textContent = '✓ SON ARMÉ · ' + modeTxt;
          armBadgeEl.className = 'sync-arm-badge is-armed' + (state.playing ? ' is-quiet' : '');
        }
      }
      if (dupWarnEl) dupWarnEl.hidden = !dupScreenWarn;
      return;
    }

    // 3D UI
    if (ROLE === '3d') {
      if (ui.pill3d) {
        var nPeers = Object.keys(peers).length;
        ui.pill3d.textContent = '3D · MUET' + (nPeers ? ' · ' + nPeers + ' onglet' + (nPeers > 1 ? 's' : '') : '');
      }
      return;
    }

    // Speaker & Remote UI
    if (!ui.root) return;
    var tt = Presenter.totals();
    var idx = tt.index >= 0 ? tt.index + 1 : 1;
    var count = tt.count || 1;
    var nP = Object.keys(peers).length;
    var hasScreen = false;
    for (var pk in peers) if (peers[pk].role === 'screen') hasScreen = true;

    ui.peerPill.textContent = nP ? (nP + (nP > 1 ? ' écrans' : ' écran') + (hasScreen ? ' · projecteur OK' : '')) : 'Local (aucun écran lié)';
    ui.peerPill.classList.toggle('is-linked', nP > 0);
    if (ui.wakePill) ui.wakePill.classList.toggle('is-on', !!wakeLock);

    ui.chapIdx.textContent = idx + ' / ' + count;
    ui.chapTitle.textContent = chapterLabel(state.chapter) + ' (' + state.chapter + ')';
    ui.remain.textContent = '−' + T.clock(tt.left);
    var marg = tt.budget - tt.all;
    ui.margin.textContent = (marg >= 0 ? '+' : '−') + T.clock(Math.abs(marg));
    ui.margin.className = 'sync-margin ' + (marg >= 0 ? 'is-ok' : 'is-bad');

    ui.sentMeta.textContent = sents.length ? ('Phrase ' + (sentIdx + 1) + ' / ' + sents.length + ' · ' + lang.toUpperCase()) : 'Sans texte';
    var modeLabel = state.mode === 'voice' ? 'AUTO · VOIX OFF' : state.mode === 'silent' ? 'AUTO · HYBRIDE' : 'MANUEL · LIVE';
    ui.modePill.textContent = modeLabel;
    ui.modePill.dataset.mode = state.mode;

    if (state.chapter === 'decision/blind') {
      ui.clipBtn.hidden = false;
      ui.clipBtn.textContent = state.clip ? '⏹ Arrêter le clip' : '▶ Lancer le clip (son écran)';
      ui.clipBtn.classList.toggle('is-on', !!state.clip);
    } else {
      ui.clipBtn.hidden = true;
    }

    var nowStr = sentIdx >= 0 && sents[sentIdx] ? sents[sentIdx] : (ch.unscripted ? '— (chapitre sans texte)' : '—');
    ui.nowText.textContent = nowStr;
    if (ui.landText) ui.landText.textContent = nowStr;
    ui.altText.textContent = ROLE === 'speaker' && sentIdx >= 0 && altSents[sentIdx] ? altSents[sentIdx] : '';
    ui.altText.hidden = !ui.altText.textContent;

    var nextSent = sentIdx >= 0 && sents[sentIdx + 1] ? sents[sentIdx + 1] : '';
    if (!nextSent) {
      var ord = Presenter.order();
      var ci = ord.indexOf(state.chapter);
      if (ci >= 0 && ci + 1 < ord.length) {
        var nch = getChapter(ord[ci + 1]);
        var ns = T.sentences(nch, lang);
        nextSent = '→ ' + chapterLabel(ord[ci + 1]) + (ns[0] ? ' : ' + ns[0] : '');
      }
    }
    ui.nextText.textContent = nextSent || 'Fin de la présentation.';
    if (ui.landNext) {
      ui.landNext.textContent = nextSent ? (nextSent.indexOf('→') === 0 ? nextSent : '→ ' + nextSent) : '';
      ui.landNext.hidden = !nextSent;
    }

    // Controls active states
    ui.bPlay.textContent = state.playing ? (ROLE === 'remote' ? '⏸' : '⏸ Pause') : (ROLE === 'remote' ? '▶' : '▶ Lecture');
    ui.bPlay.classList.toggle('is-playing', state.playing);
    ui.bManual.classList.toggle('is-on', state.mode === 'manual');
    ui.bSilent.classList.toggle('is-on', state.mode === 'silent');
    ui.bVoice.classList.toggle('is-on', state.mode === 'voice');
    ui.bSubs.textContent = 'ST ' + (state.subs === 'off' ? 'OFF' : state.subs.toUpperCase());
    ui.bSubs.classList.toggle('is-on', state.subs !== 'off');
    ui.bSound.textContent = state.sound ? '🔊 Voix écran' : '🔇 Voix écran';
    ui.bSound.classList.toggle('is-on', state.sound);
    ui.bLang.textContent = state.lang.toUpperCase();

    // Upcoming chapters list on speaker
    if (ui.upcoming) {
      var listKey = state.chapter + '|' + lang + '|' + tt.index;
      if (ui.upcoming.dataset.key !== listKey) {
        ui.upcoming.dataset.key = listKey;
        ui.upcoming.textContent = '';
        var start = Math.max(0, tt.index);
        var end = Math.min(tt.rows.length, start + 5);
        for (var i = start; i < end; i++) {
          (function (row, n) {
            var li = el('li', n === tt.index ? 'is-cur' : '');
            var btn = el('button', '');
            btn.type = 'button';
            btn.append(el('span', 'n', String(n + 1)), el('span', 't', chapterLabel(row.key)), el('span', 'd', T.clock(row.dur)));
            btn.addEventListener('click', function () { doGoto(row.key); btn.blur(); });
            li.appendChild(btn);
            ui.upcoming.appendChild(li);
          })(tt.rows[i], i);
        }
      }
    }

    fitPitch(false);
  }

  // ---------- periodic housekeeping ----------
  setInterval(function () {
    flushPending();
    if (MUTED_ROLE) silenceClips();
    if (ROLE === 'speaker' || ROLE === 'remote') {
      syncStagePosition();
      var dk = deckChapter();
      var inNavGuard = navGuard && performance.now() < navGuard.until;
      if (dk && dk !== state.chapter && isPilot && performance.now() > remoteGuardUntil && !inNavGuard) {
        state.chapter = dk;
        state.sub = slideSub[dk] || 0;
        state.sentence = 0;
        state.clip = false;
        broadcast('nav');
      }
    }
    render();
  }, 200);

  // Announce presence so any active pilot shares its current state immediately.
  postMsg({ type: 'hello', from: TAB_ID, role: ROLE, armed: armed });
  render();

  window.DeckSync = {
    role: ROLE,
    canEmitSound: CAN_SOUND,
    armed: function () { return armed; },
    arm: function (fs) { armScreen(!!fs); },
    state: function () { return Object.assign({}, state); },
    peers: function () { return Object.keys(peers).length; },
    wakeLock: function () { return !!wakeLock; },
    landscape: isRemoteLandscape,
    next: doNext,
    prev: doPrev,
    go: doGoto,
    togglePlay: doTogglePlay,
    setMode: doSetMode,
    sentence: doSentence,
    toggleSound: doToggleSound,
    cycleSubs: doCycleSubs,
    toggleLang: doToggleLang
  };
})();
