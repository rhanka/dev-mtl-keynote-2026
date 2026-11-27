// Multi-screen sync (Lot 1 local BroadcastChannel + Lot 2 remote SSE/POST via SyncRemote).
// Loaded lazily ONLY when location.search (or legacy location.hash) carries role=<speaker|remote|screen|3d>.
// Uses the existing Deck and Presenter public APIs without modifying presenter.js.
(function () {
  'use strict';
  var RM = /[?#&]role=(speaker|remote|screen|3d)(?:&|$)/.exec(location.search + '&' + location.hash);
  if (!RM) return;
  var ROLE = RM[1];
  var Deck = window.Deck, Presenter = window.Presenter, T = window.PZTiming, SC = window.PRESENTER_SCRIPT, D = window.DECK, CAT = window.DECK_CATALOG || {};
  if (!Deck || !Presenter || !T || !SC) return;

  function qParam(name, re) {
    var m = new RegExp('[?#&]' + name + '=(' + re + ')(?:&|$)').exec(location.search + '&' + location.hash);
    return m ? m[1] : null;
  }

  var DEFAULT_SYNC_ORIGIN = 'https://sync.sent-tech.ca';
  function resolveSyncOrigin() {
    var raw = qParam('sync', '[^&#]+');
    if (raw != null) {
      try { raw = decodeURIComponent(raw); } catch (e) { /* keep raw */ }
      raw = raw.trim();
      if (!raw || raw === '0' || raw === 'off' || raw === 'none') return '';
      try {
        var u = new URL(raw);
        if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin;
      } catch (e) { /* ignore invalid origin */ }
      return '';
    }
    if (location.protocol === 'file:') return '';
    return DEFAULT_SYNC_ORIGIN;
  }
  var SYNC_ORIGIN = resolveSyncOrigin();
  var SYNC_HOST = '';
  try { SYNC_HOST = SYNC_ORIGIN ? new URL(SYNC_ORIGIN).host : ''; } catch (e) { SYNC_HOST = SYNC_ORIGIN; }

  var ASK_SUBS = qParam('subs', 'en|fr|off'); // ?subs= given with the link; without it the sync roles start with subtitles off
  var PIN_SUBS = ROLE === 'screen' ? ASK_SUBS : null;
  var PIN_SOUND = ROLE === 'screen' ? qParam('sound', '0|1') : null;
  var CAN_SOUND = ROLE === 'screen' && PIN_SOUND !== '0';
  var MUTED_ROLE = !CAN_SOUND;
  var TAB_ID = ROLE + '-' + Math.random().toString(36).slice(2, 8);
  var CHANNEL_NAME = 'kd-sync-v1';
  var PRESENTER_KEY = 'kd-presenter-v1';

  // ---------- scenario (?scenario=<name>, presenter/scenario.js) ----------
  // Every state carries the scenario of its sender. The scenario of a pilot (speaker, remote) is followed IN PLACE: texts, cues,
  // hidden list and deck order change, nothing is reloaded. The remote chooses (control "Fast track / Full track"); without
  // ?scenario= and without a recent choice of its own it starts on fast-track, and says so when it connects. A screen follows at
  // once, also on the state it finds when connecting (toward a named scenario only), and so does a speaker opened without
  // ?scenario=; a pilot follows another pilot on a live action, the last action wins. An unknown scenario is ignored.
  var SCN = window.PRESENTER_SCENARIO || { name: 'full-track', list: ['full-track'] };
  var FULL = SCN.base || 'full-track', FAST = 'fast-track', FULL_BIO = 'full-full-track', SCN_KEY = 'kd-sync-scenario';
  var SCENARIO = SCN.name || FULL, SCN_ASKED = SCN.asked || null;
  var scnWant = null, scnRun = null, scnReplay = null, scnSkip = {};
  var PZ_BASE = (function () { var l = document.scripts; for (var i = 0; i < l.length; i++) if (/(^|\/)scenario\.js(\?|$)/.test(l[i].getAttribute('src') || '')) return l[i].src.replace(/[^/]*$/, ''); return 'presenter/'; })();
  function scnFetch(url) { return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }); }
  // The table of presenter/scenario.js as it is now (the line "var L = {...}, H = [...];" written by presenter/tools/scenarios.mjs).
  function scnTable() {
    return scnFetch(PZ_BASE + 'scenario.js').then(function (t) {
      var m = /^\s*var L = (\{.*\}), H = (\[.*\]);\s*$/m.exec(t); if (!m) throw new Error('scenario.js: table not found');
      return { L: JSON.parse(m[1]), H: JSON.parse(m[2]) };
    });
  }
  function scnRemember(name) { if (ROLE !== 'remote') return; try { localStorage.setItem(SCN_KEY, JSON.stringify({ n: name, at: Date.now() })); } catch (e) { /* private mode */ } }
  function scnApply(name, tab, data) {
    var row = name === FULL ? { drop: [], hidden: tab.H || [] } : tab.L[name], have = {}, k;
    SC.chapters.forEach(function (c) { have[c.id] = c; });
    (data.chapters || []).forEach(function (c) { var m = have[c.id], x; if (!m) { SC.chapters.push(c); return; } for (x in m) delete m[x]; for (x in c) m[x] = c[x]; }); // same objects: the presenter keeps them
    for (k in SC) if (k !== 'chapters' && !(k in data)) delete SC[k];
    for (k in data) if (k !== 'chapters') SC[k] = data[k];
    SCN.name = SCN.asked = name; SCN.list = [FULL].concat(Object.keys(tab.L)); SCN.drop = row.drop || [];
    SCENARIO = name; remoteGuardUntil = performance.now() + 500;
    SC.chapters.forEach(function (c) { byId[c.id] = c; });
    if (Presenter.refresh) Presenter.refresh();
    if (Deck.hide) Deck.hide(row.hidden || []);
    if (Deck.scenarios) Deck.scenarios();
  }
  // → Promise<boolean>: true when the page plays that scenario now.
  function switchScenario(name) {
    if (name === SCENARIO) return Promise.resolve(true);
    var ed = Deck.scenarioGo && Deck.scenarioGo !== doSetScenario ? Deck.scenarioGo : null, p;
    if (ed) p = Promise.resolve(ed(name)).then(function () { if (SCN.name !== name) return false; SCENARIO = name; SC.chapters.forEach(function (c) { byId[c.id] = c; }); return true; }); // local editor: its own switch
    else p = scnTable().then(function (tab) {
      if (name !== FULL && !tab.L[name]) return false;
      return scnFetch(PZ_BASE + (name === FULL ? 'script-data.js' : 'scenarios/' + name + '/script-data.js?v=' + tab.L[name].v)).then(function (t) {
        scnApply(name, tab, JSON.parse(t.slice(t.indexOf('{', t.indexOf('PRESENTER_SCRIPT')), t.lastIndexOf('}') + 1))); return true;
      });
    });
    return p.then(function (ok) {
      if (ok) { scnRemember(name); try { Deck.param('scenario', name === FULL && ROLE !== 'remote' && ROLE !== 'speaker' ? null : name); } catch (e) { /* URL not writable */ } }
      return ok;
    }, function () { // not switchable in place (offline file, old build): the page loads on it, once
      var last = 0; try { last = +sessionStorage.getItem('kd-scenario-follow') || 0; } catch (e) { last = 0; }
      if ((SCN.list || []).indexOf(name) >= 0 && Date.now() - last > 10000) {
        try { sessionStorage.setItem('kd-scenario-follow', String(Date.now())); } catch (e) { /* private mode */ }
        try { Deck.param('scenario', name); } catch (e) { /* URL not writable */ }
        setTimeout(function () { location.reload(); }, 0);
      }
      return false;
    });
  }
  function scnPump() {
    if (scnRun || !scnWant) return;
    var name = scnWant;
    scnRun = switchScenario(name).then(function (ok) {
      scnRun = null; if (!ok) scnSkip[name] = Date.now();
      if (scnWant === name) scnWant = null;
      if (scnWant) return scnPump();
      var r = scnReplay; scnReplay = null; if (r) r(); render();
    });
  }
  // replay: called once the page is on that scenario (or could not get it), to apply the state that asked for it.
  function followScenario(name, fromPilot, initial, replay) {
    if (typeof name !== 'string' || !name || name === SCENARIO || !fromPilot) return false;
    if (scnSkip[name] && Date.now() - scnSkip[name] < 10000) return false;
    if (initial && (ROLE === 'remote' || (ROLE === 'speaker' && SCN_ASKED) || name === FULL)) return false;
    scnWant = name; scnReplay = replay || null; scnPump();
    return true;
  }
  // The pilot's own choice (the control of the remote and of the speaker view).
  function doSetScenario(name) {
    if (!name || name === SCENARIO || scnRun) return;
    claimPilot();
    scnWant = name;
    scnReplay = function () {
      if (SCENARIO !== name) return;
      claimPilot();
      var dk = deckChapter();
      if (dk && dk !== state.chapter) { state.chapter = dk; state.sub = 0; state.sentence = 0; state.clip = false; sentActive = false; navGuard = { chapter: dk, sentence: 0, until: performance.now() + 10000 }; }
      broadcast('scenario');
    };
    scnPump(); render();
  }
  // A chapter this scenario hides: the next one that is shown, else the one before it.
  function visibleChapter(key) {
    var ord = Presenter.order(); if (!key || ord.indexOf(key) >= 0) return key;
    var all = Deck.items().map(function (x) { return x.s + '/' + x.v; }), i = all.indexOf(key), j; if (i < 0) return key;
    for (j = i + 1; j < all.length; j++) if (ord.indexOf(all[j]) >= 0) return all[j];
    for (j = i - 1; j >= 0; j--) if (ord.indexOf(all[j]) >= 0) return all[j];
    return key;
  }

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
      // the presenter writes ?subs= into the URL: on a sync role that would pin the screen at its next load (the CC of the remote would do nothing)
      if (k === 'subs' && !ASK_SUBS) try { Deck.param('subs', null); } catch (e) { /* URL not writable */ }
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
    if (PIN_SOUND === '0') pSet('sound', false);
  }
  pSet('subs', ASK_SUBS || 'off'); // no subtitles unless asked: the remote turns them on (CC)
  // Never start playing on boot on any role (defensive guard against any auto-start).
  if (Presenter.state().playing) {
    try { Presenter.pause(); } catch (e) { /* ignore */ }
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
    subs: ASK_SUBS || 'off',
    lang: uiLang(),
    sound: PIN_SOUND === '1' ? true : false,
    clip: false,
    d3: false, // the screen shows the 3D scene (cube of the remote)
    chronoRunning: false,
    chronoBaseMs: 0,
    chronoStartAt: 0
  };
  var isPilot = (ROLE === 'speaker' || ROLE === 'remote');
  var remoteGuardUntil = 0;
  var armed = false;
  var armAudioCtx = null;
  var armConfirmActive = false;
  var armConfirmQuiet = false;
  var dupScreenWarn = false;
  var sentActive = false;
  var peers = {}; // tabId -> { role, armed, at }
  var slideSub = {}; // 'slide/view' -> sub integer
  var pendingApply = null; // deferred target chapter/sub/sentence while transitioning
  var pendingPilotSeek = null; // deferred pilot sentence seek after crossing to previous chapter
  var navGuard = null; // shields pilot chapter/sentence briefly against stale slide `sequence` echoes
  var wakeLock = null;

  function chronoElapsedSec() {
    var ms = state.chronoBaseMs || 0;
    if (state.chronoRunning && state.chronoStartAt > 0) {
      ms += Math.max(0, Date.now() - state.chronoStartAt);
    }
    return ms / 1000;
  }
  function chronoHasStarted() {
    return !!(state.chronoRunning || (state.chronoBaseMs || 0) > 0);
  }
  function ensureChronoStarted() {
    if (!state.chronoRunning && !(state.chronoBaseMs > 0)) {
      state.chronoRunning = true;
      state.chronoStartAt = Date.now();
      return true;
    }
    return false;
  }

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
    if (msg && !msg.scenario) msg.scenario = SCENARIO;
    try { bc.postMessage(msg); } catch (e) { /* channel closed */ }
  }
  function snapshot(why) {
    return {
      type: 'state',
      from: TAB_ID,
      role: ROLE,
      why: why || 'update',
      scenario: SCENARIO,
      rev: state.rev,
      chapter: state.chapter,
      sub: state.sub,
      sentence: state.sentence,
      playing: state.playing,
      mode: state.mode,
      subs: state.subs,
      lang: state.lang,
      sound: state.sound,
      clip: !!state.clip,
      d3: !!state.d3,
      chronoRunning: !!state.chronoRunning,
      chronoBaseMs: Math.max(0, Math.round(state.chronoBaseMs || 0)),
      chronoStartAt: Math.max(0, Math.round(state.chronoStartAt || 0))
    };
  }
  function broadcast(why) {
    state.rev += 1;
    postMsg(snapshot(why));
    sendRemoteState();
    render();
  }

  // ---------- Remote sync transport (Lot 2, SSE + POST via SyncRemote) ----------
  var remoteStatus = 'offline'; // 'connected' | 'unauth' | 'forbidden' | 'offline'
  var remoteRev = 0;
  var remoteInFlight = 0;
  var remoteStop = null;
  var remoteRetryTimer = 0;
  var remoteRetryMs = 2000;
  var remoteProbing = false;

  function cspAllowsOrigin(origin) {
    if (!origin) return false;
    if (origin === location.origin) return true;
    var meta = document.querySelector('meta[http-equiv="Content-Security-Policy"]');
    if (!meta) return true;
    var content = meta.getAttribute('content') || '';
    var m = /(?:^|;)\s*connect-src\s+([^;]+)/i.exec(content);
    if (!m) return true;
    var tokens = m[1].trim().split(/\s+/);
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (t === '*' || t === origin) return true;
      if (t === 'https:' && origin.indexOf('https://') === 0) return true;
      if (t === 'http:' && origin.indexOf('http://') === 0) return true;
    }
    return false;
  }

  function setRemoteStatus(next) {
    if (remoteStatus === next) return;
    remoteStatus = next;
    render();
  }

  function remoteStatusLabel() {
    if (remoteStatus === 'connected') return 'distant : connecté';
    if (remoteStatus === 'forbidden') return 'distant : non autorisé';
    if (remoteStatus === 'unauth') return 'distant : non connecté';
    return 'distant : hors ligne';
  }

  function remoteLoginLabel() {
    return 'Se connecter (' + (SYNC_HOST || 'sync.sent-tech.ca') + ')';
  }

  function authIconState() {
    if (!SYNC_ORIGIN) return { kind: 'offline', tip: 'Synchro locale uniquement', canLogin: false };
    if (remoteStatus === 'connected') return { kind: 'connected', tip: 'Connecté et autorisé', canLogin: false };
    if (remoteStatus === 'forbidden') return { kind: 'forbidden', tip: 'Connecté mais non autorisé', canLogin: true };
    if (remoteStatus === 'unauth') return { kind: 'unauth', tip: 'Non connecté — toucher pour se connecter', canLogin: true };
    return { kind: 'unauth', tip: 'Synchro hors ligne — toucher pour se connecter', canLogin: true };
  }

  function openRemoteLogin() {
    if (!SYNC_ORIGIN) return;
    location.assign(SYNC_ORIGIN + '/auth/login?return_to=' + encodeURIComponent(location.href));
  }

  var CLIP_SUB = 50, D3_SENT = 501;
  function remotePayload() {
    var payload = {
      chapter: state.chapter || '',
      // the sync service keeps no "clip" field: the manual clip of decision/blind rides in sub (+50), read back in handleRemoteState
      sub: (typeof state.sub === 'number' ? Math.max(0, Math.min(49, Math.round(state.sub))) : 0) + (state.clip ? CLIP_SUB : 0),
      // no "3D" field in the sync service either: it rides in sentence (+501)
      sentence: (typeof state.sentence === 'number' ? Math.max(-1, Math.min(400, Math.round(state.sentence))) : -1) + (state.d3 ? D3_SENT : 0),
      playing: !!state.playing,
      mode: (state.mode === 'voice' || state.mode === 'silent' || state.mode === 'manual') ? state.mode : 'manual',
      subs: (state.subs === 'en' || state.subs === 'fr' || state.subs === 'off') ? state.subs : 'fr',
      lang: state.lang === 'en' ? 'en' : 'fr',
      sound: !!state.sound,
      chronoRunning: !!state.chronoRunning,
      chronoBaseMs: Math.max(0, Math.min(86400000, Math.round(state.chronoBaseMs || 0))),
      chronoStartAt: Math.max(0, Math.round(state.chronoStartAt || 0))
    };
    if (isPilot) payload.scenario = SCENARIO; // followed by the other screens (review/remote/src/sync.ts keeps it)
    return payload;
  }

  function remotePayloadAs() { var p = remotePayload(); p.scenario = SCENARIO; return p; }
  function sameSyncFields(a, b) {
    var chronoSame = true;
    if ('chronoRunning' in a && typeof a.chronoRunning === 'boolean') {
      chronoSame = (!!a.chronoRunning === !!b.chronoRunning) &&
        (Math.round(a.chronoBaseMs || 0) === Math.round(b.chronoBaseMs || 0)) &&
        (Math.round(a.chronoStartAt || 0) === Math.round(b.chronoStartAt || 0));
    }
    return (a.chapter || '') === (b.chapter || '') &&
      (a.sub || 0) === (b.sub || 0) &&
      (a.sentence == null ? -1 : a.sentence) === (b.sentence == null ? -1 : b.sentence) &&
      !!a.playing === !!b.playing &&
      a.mode === b.mode &&
      a.subs === b.subs &&
      a.lang === b.lang &&
      !!a.sound === !!b.sound &&
      chronoSame;
  }

  function stopRemoteStream() {
    if (remoteStop) {
      var fn = remoteStop;
      remoteStop = null;
      try { fn(); } catch (e) { /* ignore */ }
    }
  }

  function scheduleRemoteRetry() {
    if (!SYNC_ORIGIN || remoteStatus === 'unauth' || remoteStatus === 'forbidden') return;
    clearTimeout(remoteRetryTimer);
    var delay = remoteRetryMs;
    remoteRetryMs = Math.min(15000, Math.round(remoteRetryMs * 1.7));
    remoteRetryTimer = setTimeout(function () {
      remoteRetryTimer = 0;
      connectRemote();
    }, delay);
  }

  function handleRemoteState(s, isInitial, again) {
    if (!s || typeof s !== 'object' || typeof s.rev !== 'number') return;
    if (!again) {
      if (s.rev <= 0) return; // fresh server initial state: keep local state
      if (s.rev <= remoteRev) return; // rev deduplication
      remoteRev = s.rev;
    }
    if (followScenario(s.scenario, true, !!isInitial, function () { handleRemoteState(s, isInitial, true); })) return;
    var sClip = !isInitial && (s.sub || 0) >= CLIP_SUB; // never started by the state found when connecting
    var sD3 = typeof s.sentence === 'number' && s.sentence >= D3_SENT - 1;
    if ((s.sub || 0) >= CLIP_SUB || sD3) { var s0 = s; s = {}; for (var sk in s0) s[sk] = s0[sk]; if (s.sub >= CLIP_SUB) s.sub -= CLIP_SUB; if (sD3) s.sentence -= D3_SENT; }
    var first = Presenter.order()[0] || '';
    var chapterChanged = !!(s.chapter && s.chapter !== state.chapter);
    var isHomeReset = !isInitial && !!first &&
      s.chapter === first &&
      (s.sub || 0) === 0 &&
      (s.sentence || 0) === 0 &&
      !s.playing &&
      s.mode === 'manual' &&
      s.chronoRunning === false &&
      (s.chronoBaseMs || 0) === 0 &&
      (s.chronoStartAt || 0) === 0 &&
      (chapterChanged || state.playing || chronoHasStarted() || (state.sub || 0) > 0 || state.sentence === 0);
    if (sameSyncFields(s, state) && sClip === !!state.clip && sD3 === !!state.d3 && !isHomeReset) {
      if (s.rev > state.rev) state.rev = s.rev;
      return;
    }
    var nextRev = Math.max(state.rev + 1, s.rev);
    var why = isInitial ? 'hello' : (isHomeReset ? 'reset' : ((!chapterChanged && typeof s.sentence === 'number' && s.sentence !== state.sentence) ? 'sentence' : (chapterChanged ? 'nav' : 'remote')));
    var msg = {
      rev: nextRev,
      why: why,
      chapter: s.chapter,
      sub: s.sub,
      sentence: s.sentence,
      playing: s.playing,
      mode: s.mode,
      subs: s.subs,
      lang: s.lang,
      sound: s.sound,
      clip: sClip,
      d3: sD3
    };
    if (typeof s.chronoRunning === 'boolean') msg.chronoRunning = s.chronoRunning;
    if (typeof s.chronoBaseMs === 'number') msg.chronoBaseMs = s.chronoBaseMs;
    if (typeof s.chronoStartAt === 'number') msg.chronoStartAt = s.chronoStartAt;
    applyRemote(msg, !!isInitial);
    // Relay to sibling local BroadcastChannel tabs with the same remoteRev so they deduplicate SSE
    var relay = snapshot(why);
    relay.remoteRev = s.rev;
    postMsg(relay);
  }

  function openRemoteStream() {
    var SR = window.SyncRemote;
    if (!SR || !SYNC_ORIGIN) return;
    stopRemoteStream();
    try {
      remoteStop = SR.connect(SYNC_ORIGIN, function (st) {
        remoteRetryMs = 2000;
        setRemoteStatus('connected');
        handleRemoteState(st);
      }, function (st) {
        if (st === 'open') {
          remoteRetryMs = 2000;
          setRemoteStatus('connected');
        } else if (st === 'error') {
          stopRemoteStream();
          setRemoteStatus('offline');
          scheduleRemoteRetry();
        }
      });
    } catch (e) {
      setRemoteStatus('offline');
      scheduleRemoteRetry();
    }
  }

  function connectRemote() {
    var SR = window.SyncRemote;
    if (!SR || !SYNC_ORIGIN || !cspAllowsOrigin(SYNC_ORIGIN)) {
      setRemoteStatus('offline');
      return;
    }
    if (remoteProbing) return;
    remoteProbing = true;
    clearTimeout(remoteRetryTimer);
    remoteRetryTimer = 0;
    var probe = SR.getState
      ? SR.getState(SYNC_ORIGIN)
      : fetch(SYNC_ORIGIN + '/api/sync/state', { credentials: 'include' }).then(function (r) {
          return r.json().catch(function () { return null; }).then(function (data) { return { ok: r.ok, status: r.status, state: r.ok ? data : null }; });
        });
    probe.then(function (res) {
      remoteProbing = false;
      if (res.status === 401) {
        stopRemoteStream();
        setRemoteStatus('unauth');
        return;
      }
      if (res.status === 403) {
        stopRemoteStream();
        setRemoteStatus('forbidden');
        return;
      }
      if (!res.ok) {
        stopRemoteStream();
        setRemoteStatus('offline');
        scheduleRemoteRetry();
        return;
      }
      remoteRetryMs = 2000;
      setRemoteStatus('connected');
      if (res.state) handleRemoteState(res.state, true);
      // the remote commands the scenario: it says its own when the session has another one (that field alone)
      if (ROLE === 'remote' && (SCN.list || []).length > 1 && res.state && res.state.scenario !== SCENARIO && SR.send) {
        try { var ann = SR.send(res.state.rev > 0 ? { scenario: SCENARIO } : remotePayloadAs()); if (ann && ann.catch) ann.catch(function () { /* next action carries it */ }); } catch (e) { /* not connected yet */ }
      }
      openRemoteStream();
    }).catch(function () {
      remoteProbing = false;
      stopRemoteStream();
      setRemoteStatus('offline');
      scheduleRemoteRetry();
    });
  }

  function sendRemoteState() {
    var SR = window.SyncRemote;
    if (!SR || !SYNC_ORIGIN || remoteStatus !== 'connected') return;
    remoteInFlight += 1;
    SR.send(remotePayload()).then(function (res) {
      remoteInFlight = Math.max(0, remoteInFlight - 1);
      if (res && typeof res.rev === 'number') {
        if (res.rev > remoteRev) remoteRev = res.rev;
        if (res.rev > state.rev) state.rev = res.rev;
      }
    }).catch(function (err) {
      remoteInFlight = Math.max(0, remoteInFlight - 1);
      if (err && err.status === 401) {
        stopRemoteStream();
        setRemoteStatus('unauth');
      } else if (err && err.status === 403) {
        stopRemoteStream();
        setRemoteStatus('forbidden');
      } else {
        stopRemoteStream();
        setRemoteStatus('offline');
        scheduleRemoteRetry();
      }
    });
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

  function applyRemote(m, isInitial) {
    var initial = !!(isInitial || m.why === 'hello');
    var isReset = m.why === 'reset';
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
    if (m.chapter) state.chapter = visibleChapter(m.chapter);
    if (typeof m.sub === 'number') state.sub = m.sub;
    if (typeof m.sentence === 'number') state.sentence = m.sentence;
    // Never auto-start playback on initial load from a previous session / tab snapshot: start in Manuel mode.
    if (initial || isReset) {
      state.playing = false;
      state.mode = 'manual';
    } else {
      if (typeof m.playing === 'boolean') state.playing = m.playing;
      if (m.mode === 'voice' || m.mode === 'silent' || m.mode === 'manual') state.mode = m.mode;
    }
    if (m.subs === 'en' || m.subs === 'fr' || m.subs === 'off') state.subs = m.subs;
    if (m.lang === 'fr' || m.lang === 'en') state.lang = m.lang;
    if (typeof m.sound === 'boolean') state.sound = m.sound;
    if (typeof m.chronoRunning === 'boolean') state.chronoRunning = m.chronoRunning;
    if (typeof m.chronoBaseMs === 'number' && isFinite(m.chronoBaseMs) && m.chronoBaseMs >= 0) state.chronoBaseMs = Math.round(m.chronoBaseMs);
    if (typeof m.chronoStartAt === 'number' && isFinite(m.chronoStartAt) && m.chronoStartAt >= 0) state.chronoStartAt = Math.round(m.chronoStartAt);
    if (typeof m.d3 === 'boolean' && m.d3 !== !!state.d3) { state.d3 = m.d3; apply3d(); }
    if ('clip' in m) state.clip = !!m.clip;
    else if (m.chapter && m.chapter !== prev.chapter) state.clip = false;
    if (isReset) {
      state.sub = 0;
      state.sentence = 0;
      state.playing = false;
      state.mode = 'manual';
      state.sound = false;
      state.clip = false;
      state.chronoRunning = false;
      state.chronoBaseMs = 0;
      state.chronoStartAt = 0;
      sentActive = false;
      slideSub = {};
      if (prev.clip || prev.chapter === 'decision/blind') applyManualClip('decision/blind', false, 0);
      pollOnReset();
    }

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
    if (isReset && state.chapter) {
      var rParts = state.chapter.split('/');
      if (rParts.length >= 2) Deck.go(rParts[0], null);
    } else if (chapterChanged) {
      var parts = state.chapter.split('/');
      if (parts.length >= 2) {
        var ord = Presenter.order(), curIdx = ord.indexOf(curCh), nextIdx = ord.indexOf(state.chapter);
        var settle = !state.playing && curIdx >= 0 && nextIdx >= 0 && nextIdx < curIdx;
        Deck.go(parts[0], parts.slice(1).join('/'), null, settle ? { settle: true } : null);
      }
    }

    // 5. Play / Pause / Reset transport
    var ps = Presenter.state();
    if (isReset) {
      if (Presenter.reset) Presenter.reset();
      else {
        if (ps.playing) Presenter.pause();
        if (Presenter.goSentence) Presenter.goSentence(0);
      }
      pendingApply = null;
    } else if (state.playing && !ps.playing) {
      Presenter.play();
    } else if (!state.playing && ps.playing) {
      Presenter.pause();
    }

    // 6. Sub-step, sentence, and manual clip (apply immediately if already on target chapter, else defer until arrival)
    if (!isReset) {
      if (m.why === 'sentence') sentActive = true;
      else if (chapterChanged || m.why === 'nav') sentActive = false;
      var wantSent = (m.why === 'sentence' || m.why === 'hello' || m.why === 'scenario' || state.sentence !== prev.sentence || chapterChanged) ? state.sentence : null;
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
    }

    // a live change of the subtitles by a pilot wins over ?subs= of this screen, and shows at once on the current sentence
    if (!initial && state.subs !== prev.subs) { if (PIN_SUBS) { PIN_SUBS = null; pSet('subs', state.subs); } if (state.subs !== 'off') sentActive = true; }
    if (MUTED_ROLE) silenceClips();
    render();
  }
  // 2D / 3D of the screen (the cube of the remote): the cinematic scene of the page, entered or left.
  function apply3d() {
    if (ROLE !== 'screen' || !window.Cinematic) return;
    try { if (state.d3) window.Cinematic.enter().then(function () { if (MUTED_ROLE) silenceClips(); }, function () { /* scene not available */ }); else window.Cinematic.exit(); } catch (e) { /* scene not available */ }
  }
  function doToggle3d() { claimPilot(); state.d3 = !state.d3; apply3d(); broadcast('option'); }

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
      if (m.type === 'hello' || m.type === 'pong') followScenario(m.scenario, m.role === 'speaker' || m.role === 'remote', true);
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
        if (typeof m.remoteRev === 'number' && m.remoteRev > remoteRev) remoteRev = m.remoteRev;
        var onState = function () {
          if (m.rev < state.rev) return;
          if (m.rev === state.rev && m.why !== 'hello') return;
          applyRemote(m, m.why === 'hello');
        };
        if (followScenario(m.scenario, m.role === 'speaker' || m.role === 'remote', m.why === 'hello', onState)) return;
        onState();
      }
    };
    window.addEventListener('beforeunload', function () {
      postMsg({ type: 'bye', from: TAB_ID });
      stopRemoteStream();
    });
  } else {
    window.addEventListener('beforeunload', stopRemoteStream);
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
    var chronoStarted = ensureChronoStarted();
    var beforeCh = deckChapter();
    var beforeSub = slideSub[beforeCh] || 0;
    var wasClip = beforeCh === 'decision/blind' && readDecisionClipPlaying();
    Deck.next();
    if (chronoStarted) render();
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
      if (changed || chronoStarted) broadcast(changed ? 'nav' : 'chrono');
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

  function doSlideJump(dir) {
    var seq = claimPilot();
    var chronoStarted = dir > 0 ? ensureChronoStarted() : false;
    if (dir > 0 && Deck.nextSlide) Deck.nextSlide();
    else if (dir < 0 && Deck.prevSlide) Deck.prevSlide();
    else if (dir > 0) Deck.next();
    else Deck.prev();
    if (chronoStarted) render();
    setTimeout(function () {
      if (seq !== actionSeq) return;
      var afterCh = deckChapter() || state.chapter;
      var afterSub = slideSub[afterCh] || 0;
      if (afterCh !== state.chapter) {
        state.chapter = afterCh;
        state.sub = afterSub;
        state.sentence = 0;
        state.clip = false;
        if (MUTED_ROLE) silenceClips();
        broadcast('nav');
      } else if (chronoStarted) {
        broadcast('chrono');
      }
    }, 90);
  }
  function doNextSlide() { doSlideJump(1); }
  function doPrevSlide() { doSlideJump(-1); }

  function doGoHome() {
    var ord = Presenter.order();
    var first = ord[0];
    if (!first) return;
    var prevCh = state.chapter;
    var wasClip = !!state.clip;
    claimPilot();
    state.chapter = first;
    state.sub = 0;
    state.sentence = 0;
    state.playing = false;
    state.mode = 'manual';
    state.sound = false;
    state.clip = false;
    state.chronoRunning = false;
    state.chronoBaseMs = 0;
    state.chronoStartAt = 0;
    sentActive = false;
    slideSub = {};
    navGuard = { chapter: first, sentence: 0, until: performance.now() + 10000 };
    if (wasClip || prevCh === 'decision/blind') applyManualClip('decision/blind', false, 0);
    applyLocalAudioPolicy();
    var parts = first.split('/');
    if (parts.length >= 2) Deck.go(parts[0], null);
    if (Presenter.reset) Presenter.reset();
    else {
      if (Presenter.state().playing) Presenter.pause();
      if (Presenter.goSentence) Presenter.goSentence(0);
    }
    if (MUTED_ROLE) silenceClips();
    broadcast('reset');
    pollOnReset();
  }

  function doCycleMode() {
    var next = state.mode === 'manual' ? 'silent' : state.mode === 'silent' ? 'voice' : 'manual';
    doSetMode(next);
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
    var curCh = deckChapter(), ord = Presenter.order(), curIdx = ord.indexOf(curCh), nextIdx = ord.indexOf(key);
    var settle = !state.playing && curIdx >= 0 && nextIdx >= 0 && nextIdx < curIdx;
    Deck.go(parts[0], parts.slice(1).join('/'), null, settle ? { settle: true } : null);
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
      ensureChronoStarted();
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
      ensureChronoStarted();
      state.playing = true;
      state.sound = false;
      applyLocalAudioPolicy();
      Presenter.play();
      resumePilotSentence(wantS);
    } else {
      ensureChronoStarted();
      state.playing = true;
      state.sound = true;
      applyLocalAudioPolicy();
      Presenter.play();
      resumePilotSentence(wantS);
    }
    if (MUTED_ROLE) silenceClips();
    broadcast('transport');
  }

  function doChronoStart() {
    claimPilot();
    if (!state.chronoRunning) {
      state.chronoRunning = true;
      state.chronoStartAt = Date.now();
      broadcast('chrono');
    }
  }

  function doChronoPause() {
    claimPilot();
    if (state.chronoRunning) {
      state.chronoBaseMs = Math.max(0, (state.chronoBaseMs || 0) + Math.max(0, Date.now() - (state.chronoStartAt || Date.now())));
      state.chronoStartAt = 0;
      state.chronoRunning = false;
      broadcast('chrono');
    }
  }

  function doChronoReset() {
    claimPilot();
    state.chronoRunning = false;
    state.chronoBaseMs = 0;
    state.chronoStartAt = 0;
    broadcast('chrono');
  }

  function doChronoToggle() {
    if (state.chronoRunning) doChronoPause();
    else doChronoStart();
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
    var curCh = deckChapter(), ord = Presenter.order(), curIdx = ord.indexOf(curCh), nextIdx = ord.indexOf(key);
    var settle = !state.playing && curIdx >= 0 && nextIdx >= 0 && nextIdx < curIdx;
    Deck.go(parts[0], parts.slice(1).join('/'), null, settle ? { settle: true } : null);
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
        if (ROLE === 'screen' && CAN_SOUND && armed && !nowPlay && /bloqu|blocked/i.test(Presenter.state().msg || '')) {
          disarmScreen('autoplay');
        }
      }
      if (ev.type === 'option' && performance.now() > remoteGuardUntil && isPilot) {
        if (ev.key === 'subs' && ev.value !== state.subs) { state.subs = ev.value; broadcast('option'); }
      }
    });
  }

  // ---------- iframe structural muting (keyboard is centralized in deck.js + bridge.js so each key fires once) ----------
  function hookIframe(f) {
    if (!f || f.__kdSyncHooked) return;
    f.__kdSyncHooked = true;
    var attach = function () {
      try {
        var w = f.contentWindow;
        if (!w) return;
        if (MUTED_ROLE) lockMediaWindow(w);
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
    window.addEventListener('pointerdown', function onceWake() {
      if (!wakeLock) requestWakeLock();
    }, { passive: true });
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') {
      if (ROLE === 'screen' && CAN_SOUND && armed) {
        disarmScreen('hidden');
      }
      return;
    }
    if (document.visibilityState === 'visible') {
      if (ROLE === 'screen' && CAN_SOUND && armed && armAudioCtx && armAudioCtx.state !== 'running') {
        disarmScreen('suspended');
      }
      if (ROLE === 'remote') {
        requestWakeLock();
        postMsg({ type: 'hello', from: TAB_ID, role: ROLE, armed: false });
      }
      if (SYNC_ORIGIN) {
        if (remoteStatus !== 'connected') {
          remoteRetryMs = 2000;
          connectRemote();
        } else if (ROLE === 'remote' && window.SyncRemote && window.SyncRemote.getState) {
          window.SyncRemote.getState(SYNC_ORIGIN).then(function (res) {
            if (res.status === 401) {
              stopRemoteStream();
              setRemoteStatus('unauth');
            } else if (res.status === 403) {
              stopRemoteStream();
              setRemoteStatus('forbidden');
            } else if (res.ok && res.state) {
              handleRemoteState(res.state, false);
            }
          }).catch(function () { /* SSE error handler will recover */ });
        }
      }
    }
  });

  // ---------- screen audio + fullscreen arming gate ----------
  var gateEl = null, armBadgeEl = null, hdSoundBtn = null, soundPillEl = null, dupWarnEl = null, manualSubsEl = null, manualSubsSpan = null;
  var armHideTimer = 0, armClearTimer = 0;

  var SVG_SOUND_ON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" fill="currentColor"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.3 6.6a7.6 7.6 0 0 1 0 10.8"/></svg>';
  var SVG_SOUND_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>';
  var SVG_AUTH_ON = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><circle cx="12" cy="7.5" r="4"/><path d="M4.5 20c.4-4 3.4-6.5 7.5-6.5s7.1 2.5 7.5 6.5z"/></svg>';
  var SVG_AUTH_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7.5" r="3.8"/><path d="M5 19.5c.6-3.7 3.3-6 7-6s6.4 2.3 7 6"/></svg>';
  var SVG_HOME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5v14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M18 5l-8 7 8 7V5z" fill="currentColor"/></svg>';
  var SVG_MODE_MANUAL = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 12V6.5a1.2 1.2 0 1 1 2.4 0V11M10.4 11V5a1.2 1.2 0 1 1 2.4 0v6M12.8 11V6a1.2 1.2 0 1 1 2.4 0v5.5M15.2 11.5V8a1.2 1.2 0 1 1 2.4 0v6.2c0 3.5-2.5 5.8-5.8 5.8-2.6 0-4.4-1.3-5.6-3.5l-1.7-3.1a1.3 1.3 0 0 1 2.1-1.5L8 13.5"/></svg>';
  var SVG_MODE_HYBRID = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor" opacity=".32" stroke="none"/><path d="M10 8.5l5.5 3.5-5.5 3.5z" fill="currentColor" stroke="none"/></svg>';
  var SVG_MODE_VOICE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3.5" width="6" height="10" rx="3" fill="currentColor"/><path d="M6 11a6 6 0 0 0 12 0M12 17v3.5M9 20.5h6"/></svg>';
  var SVG_CC = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M10.5 9.8a2.3 2.3 0 1 0 0 4.4M17 9.8a2.3 2.3 0 1 0 0 4.4"/></svg>';
  var SVG_GLOBE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M3.8 12h16.4M12 3.5c2.5 2.4 3.8 5.2 3.8 8.5s-1.3 6.1-3.8 8.5c-2.5-2.4-3.8-5.2-3.8-8.5s1.3-6.1 3.8-8.5z"/></svg>';
  var SVG_FS_ENTER = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  var SVG_FS_EXIT = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>';
  var SVG_CUBE = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/></svg>';
  var SVG_HELP = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 0 1 5 .8c0 1.7-2.5 2.1-2.5 3.6"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/></svg>';

  function haptic(ms) {
    try { if (navigator.vibrate) navigator.vibrate(ms || 15); } catch (e) { /* unsupported */ }
  }

  function makeIconBtn(id, cls, svg, label, fn, badgeText) {
    var b = el('button', 'sync-icon-btn ' + (cls || ''));
    b.type = 'button';
    if (id) b.id = id;
    b.title = label;
    b.setAttribute('aria-label', label);
    var ic = el('span', 'sync-ic');
    ic.innerHTML = svg;
    b.appendChild(ic);
    if (badgeText != null) {
      var bg = el('span', 'sync-ibadge', badgeText);
      b.appendChild(bg);
      b._badge = bg;
    }
    b._ic = ic;
    b.addEventListener('click', function (e) { e.stopPropagation(); fn(); b.blur(); });
    return b;
  }

  function makeAuthIconBtn(id, cls) {
    var b = makeIconBtn(id, 'sync-auth-btn ' + (cls || ''), SVG_AUTH_OFF, 'Non connecté — toucher pour se connecter', function () {
      var st = authIconState();
      if (st.canLogin) openRemoteLogin();
    });
    b.dataset.authStatus = 'unauth';
    return b;
  }

  function flashEl(node) {
    if (!node) return;
    node.classList.remove('is-swipe-flash');
    void node.offsetWidth;
    node.classList.add('is-swipe-flash');
    setTimeout(function () { if (node) node.classList.remove('is-swipe-flash'); }, 220);
  }

  function bindSwipe(target, opts) {
    if (!target) return;
    var startX = 0, startY = 0, startT = 0, active = false, vertical = false;
    var lastTapT = 0, lastTapX = 0, lastTapY = 0;
    function getPt(e) {
      var t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]);
      return t ? { x: t.clientX, y: t.clientY } : null;
    }
    target.addEventListener('touchstart', function (e) {
      if (e.touches && e.touches.length > 1) { active = false; return; }
      if (opts.ignore && opts.ignore(e.target)) { active = false; return; }
      if (opts.ignoreInteractive && e.target && e.target.closest && e.target.closest('button,a,input,select,textarea')) { active = false; return; }
      var pt = getPt(e); if (!pt) return;
      startX = pt.x; startY = pt.y; startT = performance.now(); active = true; vertical = false;
    }, { passive: true });
    target.addEventListener('touchmove', function (e) {
      if (!active) return;
      var pt = getPt(e); if (!pt) return;
      var dx = pt.x - startX, dy = pt.y - startY;
      if (!vertical && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        vertical = true;
      }
    }, { passive: true });
    target.addEventListener('touchcancel', function () { active = false; vertical = false; }, { passive: true });
    target.addEventListener('touchend', function (e) {
      if (!active) return;
      active = false;
      var pt = getPt(e); if (!pt) return;
      var dx = pt.x - startX, dy = pt.y - startY, dt = performance.now() - startT;
      if (!vertical && dt < 900 && Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        lastTapT = 0;
        if (opts.onSwipe) opts.onSwipe(dx < 0 ? 1 : -1);
        haptic(opts.vibeMs || 15);
        return;
      }
      if (opts.onDoubleTap && !vertical && dt < 320 && Math.abs(dx) < 18 && Math.abs(dy) < 18) {
        var now = performance.now();
        if (lastTapT && now - lastTapT < 360 && Math.hypot(pt.x - lastTapX, pt.y - lastTapY) < 42) {
          lastTapT = 0;
          opts.onDoubleTap();
          haptic(25);
        } else {
          lastTapT = now; lastTapX = pt.x; lastTapY = pt.y;
        }
      }
    }, { passive: true });
  }

  function isHeaderVisible() {
    var hd = document.getElementById('hd');
    if (!hd || hd.hidden) return false;
    var cs = getComputedStyle(hd);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
    var r = hd.getBoundingClientRect();
    return r.width > 10 && r.height > 4;
  }

  function disarmScreen() {
    if (!CAN_SOUND) return;
    armed = false;
    armConfirmActive = false;
    armConfirmQuiet = false;
    clearTimeout(armHideTimer);
    clearTimeout(armClearTimer);
    if (gateEl) gateEl.hidden = false;
    if (armBadgeEl) {
      armBadgeEl.hidden = true;
      armBadgeEl.classList.remove('is-quiet');
    }
    postMsg({ type: 'screen-arm', from: TAB_ID, armed: false });
    checkDupScreens();
    render();
  }

  if (ROLE === 'screen' && CAN_SOUND && window.HTMLMediaElement && window.HTMLMediaElement.prototype) {
    (function () {
      var origPlay = window.HTMLMediaElement.prototype.play;
      if (!origPlay) return;
      window.HTMLMediaElement.prototype.play = function () {
        var res = origPlay.apply(this, arguments);
        if (res && typeof res.catch === 'function') {
          res.catch(function (err) {
            if (armed && err && err.name === 'NotAllowedError') disarmScreen('autoplay');
          });
        }
        return res;
      };
    })();
  }

  function unlockAudio() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        if (!armAudioCtx || armAudioCtx.state === 'closed') {
          armAudioCtx = new AC();
          armAudioCtx.addEventListener('statechange', function () {
            if (armed && armAudioCtx && armAudioCtx.state !== 'running') {
              disarmScreen('ctx');
            }
          });
        }
        if (armAudioCtx.state === 'suspended') {
          armAudioCtx.resume().catch(function () { if (armed) disarmScreen('resume'); });
        }
        var buf = armAudioCtx.createBuffer(1, 1, 22050);
        var src = armAudioCtx.createBufferSource();
        src.buffer = buf;
        src.connect(armAudioCtx.destination);
        src.start(0);
      }
    } catch (e) { /* ignore */ }
  }

  function armScreen(wantFullscreen) {
    if (!CAN_SOUND) return;
    unlockAudio();
    armed = true;
    armConfirmActive = true;
    armConfirmQuiet = false;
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
    clearTimeout(armClearTimer);
    armHideTimer = setTimeout(function () {
      armConfirmQuiet = true;
      if (armBadgeEl) armBadgeEl.classList.add('is-quiet');
    }, 1550);
    armClearTimer = setTimeout(function () {
      armConfirmActive = false;
      armConfirmQuiet = false;
      if (armBadgeEl) armBadgeEl.hidden = true;
      render();
    }, 1950);
  }

  // ---------- UI builders ----------
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  var ui = {};

  function makeRemoteWidgets() {
    var rPill = el('span', 'sync-remote', remoteStatusLabel());
    rPill.id = 'sync-remote-status';
    rPill.setAttribute('role', 'status');
    rPill.dataset.remoteStatus = remoteStatus;
    var lBtn = el('button', 'sync-login-btn', remoteLoginLabel());
    lBtn.type = 'button';
    lBtn.id = 'sync-login-btn';
    lBtn.hidden = true;
    lBtn.addEventListener('click', function (e) { e.stopPropagation(); openRemoteLogin(); lBtn.blur(); });
    return { remotePill: rPill, loginBtn: lBtn };
  }

  function buildScreenUI() {
    manualSubsEl = el('div', 'sync-subs');
    manualSubsEl.id = 'sync-subs';
    manualSubsSpan = el('span');
    manualSubsEl.appendChild(manualSubsSpan);
    document.body.appendChild(manualSubsEl);

    var rw = makeRemoteWidgets();
    var cornerBar = el('div', 'sync-corner-bar');
    cornerBar.id = 'sync-corner-bar';
    cornerBar.append(rw.remotePill, rw.loginBtn);
    document.body.appendChild(cornerBar);
    ui.cornerBar = cornerBar;
    ui.remotePill = rw.remotePill;
    ui.loginBtn = rw.loginBtn;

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
      armBadgeEl.hidden = true;
      document.body.appendChild(armBadgeEl);

      var tp = document.getElementById('tp');
      if (tp) {
        hdSoundBtn = el('button', 'tl sync-hd-sound is-unarmed');
        hdSoundBtn.type = 'button';
        hdSoundBtn.id = 'sync-hd-sound';
        hdSoundBtn.innerHTML = SVG_SOUND_OFF;
        hdSoundBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (!armed && gateEl) gateEl.hidden = false;
          hdSoundBtn.blur();
        });
        tp.appendChild(hdSoundBtn);
      }

      soundPillEl = el('button', 'sync-sound-pill is-unarmed');
      soundPillEl.type = 'button';
      soundPillEl.id = 'sync-sound-pill';
      soundPillEl.hidden = true;
      soundPillEl.innerHTML = SVG_SOUND_OFF;
      soundPillEl.addEventListener('click', function (e) {
        e.stopPropagation();
        if (!armed && gateEl) gateEl.hidden = false;
        soundPillEl.blur();
      });
      document.body.appendChild(soundPillEl);

      dupWarnEl = el('div', 'sync-dup-warn', '⚠ Attention : deux écrans sonores sont armés dans ce navigateur.');
      dupWarnEl.id = 'sync-dup-warn';
      dupWarnEl.hidden = true;
      document.body.appendChild(dupWarnEl);
    }
  }

  var chronoConfirmModal = null, chronoConfirmOpenedAt = 0;
  function closeChronoConfirm() {
    if (chronoConfirmModal) chronoConfirmModal.hidden = true;
  }
  function openChronoResetConfirm() {
    if (!chronoHasStarted()) return;
    if (!chronoConfirmModal) {
      chronoConfirmModal = el('div', 'dk-modal');
      chronoConfirmModal.id = 'sync-chrono-confirm';
      chronoConfirmModal.setAttribute('role', 'dialog');
      chronoConfirmModal.setAttribute('aria-modal', 'true');
      chronoConfirmModal.addEventListener('click', function (e) {
        if (e.target === chronoConfirmModal && performance.now() - chronoConfirmOpenedAt > 250) closeChronoConfirm();
      });
      document.body.appendChild(chronoConfirmModal);
    }
    var fr = uiLang() !== 'en';
    chronoConfirmModal.innerHTML = '';
    var card = el('div', 'dk-card');
    var head = el('div', 'dk-card-head');
    head.appendChild(el('h2', '', fr ? 'Remettre le chrono à zéro ?' : 'Reset stopwatch to zero?'));
    var xBtn = el('button', 'dk-card-close', '✕');
    xBtn.type = 'button';
    xBtn.setAttribute('aria-label', fr ? 'Fermer' : 'Close');
    xBtn.addEventListener('click', closeChronoConfirm);
    head.appendChild(xBtn);
    card.appendChild(head);
    var acts = el('div', 'dk-actions');
    var cBtn = el('button', '', fr ? 'Annuler' : 'Cancel');
    cBtn.type = 'button';
    cBtn.id = 'sync-chrono-confirm-cancel';
    cBtn.addEventListener('click', closeChronoConfirm);
    var oBtn = el('button', 'dk-pri', fr ? '↺ Remettre à zéro' : '↺ Reset');
    oBtn.type = 'button';
    oBtn.id = 'sync-chrono-confirm-ok';
    oBtn.addEventListener('click', function () {
      closeChronoConfirm();
      doChronoReset();
    });
    acts.append(cBtn, oBtn);
    card.appendChild(acts);
    chronoConfirmModal.appendChild(card);
    chronoConfirmOpenedAt = performance.now();
    chronoConfirmModal.hidden = false;
    try { oBtn.focus(); } catch (e) { /* ignore */ }
  }

  function bindChronoButton(btn) {
    var holdTimer = 0, longFired = false;
    function clearHold() { if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; } }
    btn.addEventListener('pointerdown', function (e) {
      if (e.button && e.button !== 0) return;
      e.stopPropagation();
      longFired = false;
      clearHold();
      holdTimer = setTimeout(function () {
        holdTimer = 0;
        longFired = true;
        if (chronoHasStarted()) openChronoResetConfirm();
      }, 600);
    });
    btn.addEventListener('pointerup', clearHold);
    btn.addEventListener('pointercancel', clearHold);
    btn.addEventListener('pointerleave', clearHold);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      clearHold();
      if (longFired) { longFired = false; btn.blur(); return; }
      doChronoToggle();
      btn.blur();
    });
  }

  function buildPilotUI() {
    var root = el('div', 'sync-shell sync-shell-' + ROLE);
    root.id = 'sync-ui';

    // Top bar: ONLY timings (real chrono vs theoretical remaining + delta + slot) + ONE connection icon (no text labels)
    var top = el('header', 'sync-top');
    var left = el('div', 'sync-top-left');
    var chronoBtn = el('button', 'sync-chrono-btn', '⏱ 0:00 écoulé');
    chronoBtn.type = 'button';
    chronoBtn.id = 'sync-chrono-btn';
    chronoBtn.title = 'Chrono · Toucher : démarrer / pause / reprise · Appui long : zéro';
    chronoBtn.setAttribute('aria-label', 'Chronomètre réel');
    bindChronoButton(chronoBtn);

    var chronoReset = el('button', 'sync-chrono-reset', '↺');
    chronoReset.type = 'button';
    chronoReset.id = 'sync-chrono-reset';
    chronoReset.title = 'Remettre le chrono à zéro';
    chronoReset.setAttribute('aria-label', 'Remettre le chrono à zéro');
    chronoReset.hidden = true;
    chronoReset.addEventListener('click', function (e) { e.stopPropagation(); doChronoReset(); chronoReset.blur(); });

    var authBtn = makeAuthIconBtn('sync-auth-btn', 'sync-top-auth');
    pollBtn = makePollBtn('sync-poll-btn', 'sync-top-auth');
    left.append(chronoBtn, chronoReset, authBtn, pollBtn);

    var clockBox = el('div', 'sync-clock-box');
    var remain = el('span', 'sync-remain', 'reste 0:00 à pitcher');
    remain.id = 'sync-remain';
    var clockSub = el('div', 'sync-clock-sub');
    var delta = el('span', 'sync-delta', '');
    delta.id = 'sync-delta';
    delta.hidden = true;
    var budget = el('span', 'sync-budget', 'sur 30:00');
    budget.id = 'sync-budget';
    clockSub.append(delta, budget);
    clockBox.append(remain, clockSub);

    top.append(left, clockBox);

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
    var chapIdx = ROLE === 'speaker' ? el('span', 'sync-chap-idx', '1 / 1') : null;
    var chapTitle = ROLE === 'speaker' ? el('span', 'sync-chap-title', '') : null;
    var sentMeta = el('span', 'sync-sent-meta', '');
    var modePill = el('span', 'sync-mode-pill', '');
    var clipBtn = el('button', 'sync-clip-btn', '▶ Clip vidéo (écran)');
    clipBtn.type = 'button';
    clipBtn.hidden = true;
    clipBtn.addEventListener('click', function () { doToggleClip(); clipBtn.blur(); });
    var scnBox = el('div', 'sync-scn');
    scnBox.id = 'sync-scn';
    scnBox.setAttribute('role', 'group');
    scnBox.setAttribute('aria-label', 'Scénario');
    scnBox.addEventListener('click', function (e) { e.stopPropagation(); });
    if (ROLE === 'speaker') pitchHead.append(chapIdx, chapTitle, sentMeta, modePill, scnBox, clipBtn);
    else pitchHead.append(sentMeta, modePill, scnBox, clipBtn);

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
      bPrevS.setAttribute('aria-label', 'Phrase précédente');
      bNextS.textContent = '⏭';
      bNextS.setAttribute('aria-label', 'Phrase suivante');
      r1.append(bPrevS, bPlay, bNextS);
      var r2 = el('div', 'sync-thumb-row sync-thumb-nav');
      r2.append(bPrev, bNext);
      navRow.append(r1, r2);
    } else {
      navRow.append(bPrev, bPrevS, bPlay, bNextS, bNext);
    }

    function buildIconBar(prefix) {
      var row = el('div', 'sync-opt-row' + (prefix ? ' sync-land-opts' : ''));
      if (prefix) row.id = 'sync-land-opts';
      row.setAttribute('role', 'toolbar');
      row.setAttribute('aria-label', 'Options');
      var idOf = function (base) { return prefix ? (prefix + '-' + base) : ('sync-' + base); };
      var iHome = makeIconBtn(idOf('home-btn'), 'sync-opt-icon', SVG_HOME, 'Revenir au début (Origine)', function () {
        if (Deck.requestHome) Deck.requestHome(); else doGoHome();
      });
      var iMode = makeIconBtn(idOf('mode-btn'), 'sync-opt-icon sync-mode-icon', SVG_MODE_MANUAL, 'Mode : Manuel (toucher pour changer)', doCycleMode);
      iMode.dataset.mode = state.mode;
      var iSubs = makeIconBtn(idOf('subs-btn'), 'sync-opt-icon', SVG_CC, 'Sous-titres : FR', doCycleSubs, 'FR');
      var iSound = makeIconBtn(idOf('sound-btn'), 'sync-opt-icon', SVG_SOUND_OFF, 'Voix de l’écran : coupée', doToggleSound);
      var iLang = makeIconBtn(idOf('lang-btn'), 'sync-opt-icon', SVG_GLOBE, 'Langue : FR', doToggleLang, 'FR');
      var iFs = makeIconBtn(idOf('fs-btn'), 'sync-opt-icon sync-btn-fs', SVG_FS_ENTER, 'Plein écran', doToggleRemoteFullscreen);
      var i3d = makeIconBtn(idOf('3d-btn'), 'sync-opt-icon', SVG_CUBE, 'Écran : 2D (toucher pour la 3D)', doToggle3d, '2D');
      var iHelp = makeIconBtn(idOf('help-btn'), 'sync-opt-icon', SVG_HELP, 'Aide et raccourcis (?)', function () {
        if (Deck.toggleHelp) Deck.toggleHelp();
      });
      row.append(iHome, iMode, iSubs, iSound, iLang, i3d, iFs, iHelp);
      row.addEventListener('click', function (e) { e.stopPropagation(); });
      return { row: row, bHome: iHome, bMode: iMode, bSubs: iSubs, bSound: iSound, bLang: iLang, b3d: i3d, bFs: iFs, bHelp: iHelp };
    }

    var optBar = buildIconBar('');
    dock.append(navRow, optBar.row);

    root.append(top, main, dock);
    document.body.appendChild(root);

    // Portrait smartphone swipe gestures (thumbnail = step/slide + double tap = play/pause, pitch = sentence)
    if (ROLE === 'remote') {
      bindSwipe(stageSlot, {
        vibeMs: 15,
        onSwipe: function (dir) {
          flashEl(stageSlot);
          if (dir > 0) doNext();
          else doPrev();
        },
        onDoubleTap: function () {
          flashEl(stageSlot);
          doTogglePlay();
        }
      });
      bindSwipe(pitch, {
        ignoreInteractive: true,
        vibeMs: 12,
        onSwipe: function (dir) {
          flashEl(pitch);
          doSentence(dir);
        }
      });
    }

    // Remote landscape fullscreen overlay: invisible left/right zones + double-tap play/pause + swipe + top timing pill + hideable bottom sentence strip + single-line icon bar
    var landRoot = null, landBar = null, landCopy = null, landText = null, landNext = null, landToggle = null, landFlash = null, fsHint = null;
    var landClock = null, landChrono = null, landRemain = null, landDelta = null, landBudget = null, landAuth = null, landOptBar = null;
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

      var tapTimer = 0, lastLandSwipeAt = 0;
      function onZoneTap(dir) {
        if (performance.now() - lastLandSwipeAt < 450) return;
        if (!wakeLock) requestWakeLock();
        if (tapTimer) {
          clearTimeout(tapTimer);
          tapTimer = 0;
          doTogglePlay();
          haptic(25);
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

      landClock = el('div', 'sync-land-clock');
      landClock.id = 'sync-land-clock';
      landClock.addEventListener('click', function (e) { e.stopPropagation(); });
      landChrono = el('button', 'sync-land-chrono', '⏱ 0:00 écoulé');
      landChrono.type = 'button';
      landChrono.id = 'sync-land-chrono';
      landChrono.title = 'Chrono · Toucher : démarrer / pause / reprise · Appui long : zéro';
      bindChronoButton(landChrono);
      landRemain = el('span', 'sync-land-remain', 'reste 0:00 à pitcher');
      landDelta = el('span', 'sync-delta sync-land-delta', '');
      landDelta.hidden = true;
      landBudget = el('span', 'sync-land-budget', 'sur 30:00');
      landAuth = makeAuthIconBtn('sync-land-auth', 'sync-land-auth');
      pollLandBtn = makePollBtn('sync-land-poll', 'sync-land-auth');
      landClock.append(landChrono, landRemain, landDelta, landBudget, landAuth, pollLandBtn);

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

      landBar.append(landCopy, landToggle);
      landOptBar = buildIconBar('sync-land');
      landRoot.append(zPrev, zNext, landClock, landFlash, landBar, landOptBar.row);
      document.body.appendChild(landRoot);

      // Landscape swipe gestures: slide area = step/slide, sentence strip = sentence
      bindSwipe(landRoot, {
        vibeMs: 15,
        ignore: function (t) {
          return !!(t && t.closest && t.closest('#sync-land-bar,#sync-land-clock,#sync-land-opts'));
        },
        onSwipe: function (dir) {
          lastLandSwipeAt = performance.now();
          if (tapTimer) { clearTimeout(tapTimer); tapTimer = 0; }
          flashLand(dir > 0 ? '▶' : '◀');
          if (dir > 0) doNext();
          else doPrev();
        }
      });
      bindSwipe(landBar, {
        ignoreInteractive: true,
        vibeMs: 12,
        onSwipe: function (dir) {
          lastLandSwipeAt = performance.now();
          flashLand(dir > 0 ? '⏭' : '⏮');
          doSentence(dir);
        }
      });

      fsHint = el('div', 'sync-fs-hint');
      fsHint.id = 'sync-fs-hint';
      fsHint.setAttribute('role', 'status');
      document.body.appendChild(fsHint);
    }

    ui = {
      root: root, chronoBtn: chronoBtn, chronoReset: chronoReset, authBtn: authBtn,
      chapIdx: chapIdx, chapTitle: chapTitle, remain: remain, delta: delta, budget: budget,
      stageSlot: stageSlot, upcoming: upcoming, pitch: pitch,
      sentMeta: sentMeta, modePill: modePill, clipBtn: clipBtn, scnBox: scnBox,
      nowLabel: nowLabel, nowText: nowText, altText: altText, nextLabel: nextLabel, nextText: nextText,
      bPlay: bPlay, optBar: optBar, landOptBar: landOptBar,
      bHome: optBar.bHome, bMode: optBar.bMode, bSubs: optBar.bSubs, bSound: optBar.bSound, bLang: optBar.bLang, bFs: optBar.bFs, bHelp: optBar.bHelp,
      landRoot: landRoot, landClock: landClock, landChrono: landChrono, landRemain: landRemain, landDelta: landDelta, landBudget: landBudget, landAuth: landAuth,
      landBar: landBar, landText: landText, landNext: landNext, landToggle: landToggle,
      landFlash: landFlash, fsHint: fsHint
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
      new ResizeObserver(syncStagePosition).observe(top);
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
    var fsSvg = fs ? SVG_FS_EXIT : SVG_FS_ENTER;
    var fsTip = fs ? 'Quitter le plein écran' : 'Plein écran';
    [ui.optBar, ui.landOptBar].forEach(function (bar) {
      if (!bar || !bar.bFs) return;
      if (bar.bFs.dataset.fs !== (fs ? '1' : '0')) {
        bar.bFs.dataset.fs = fs ? '1' : '0';
        bar.bFs._ic.innerHTML = fsSvg;
      }
      bar.bFs.title = fsTip;
      bar.bFs.setAttribute('aria-label', fsTip);
      bar.bFs.classList.toggle('is-on', fs);
    });
    if (ROLE === 'remote') {
      if (!wakeLock) requestWakeLock();
      updateRemoteOrientation();
    }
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
    if (ROLE === 'remote' && !wakeLock) requestWakeLock();
    if (isDocFullscreen()) {
      var ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (ex) {
        try {
          var ep = ex.call(document);
          if (ep && typeof ep.catch === 'function') ep.catch(function () {});
        } catch (e) { /* ignore */ }
      }
      if (ROLE === 'remote') {
        try { if (screen.orientation && screen.orientation.unlock) screen.orientation.unlock(); } catch (e) { /* ignore */ }
      }
      return;
    }
    var target = document.documentElement;
    var req = target.requestFullscreen || target.webkitRequestFullscreen;
    if (!req) {
      if (ROLE === 'remote') showFsHint('Tournez le téléphone en paysage (iPhone : Partager → Sur l’écran d’accueil).');
      return;
    }
    try {
      var p = req.call(target);
      if (p && typeof p.then === 'function') {
        p.then(function () {
          if (ROLE === 'remote' && screen.orientation && typeof screen.orientation.lock === 'function') {
            try {
              var lp = screen.orientation.lock('landscape');
              if (lp && typeof lp.catch === 'function') lp.catch(function () {});
            } catch (e) { /* ignore */ }
          }
        }).catch(function () {
          if (ROLE === 'remote') showFsHint('Tournez le téléphone en paysage (iPhone : Partager → Sur l’écran d’accueil).');
        });
      }
    } catch (e) {
      if (ROLE === 'remote') showFsHint('Tournez le téléphone en paysage (iPhone : Partager → Sur l’écran d’accueil).');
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
    var rw = makeRemoteWidgets();
    var cornerBar = el('div', 'sync-corner-bar');
    cornerBar.id = 'sync-corner-bar';
    var pill = el('div', 'sync-3d-pill', '3D · MUET');
    pill.id = 'sync-3d-pill';
    cornerBar.append(rw.remotePill, rw.loginBtn, pill);
    document.body.appendChild(cornerBar);
    ui.cornerBar = cornerBar;
    ui.remotePill = rw.remotePill;
    ui.loginBtn = rw.loginBtn;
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
  function syncAuthButton(btn) {
    if (!btn) return;
    var st = authIconState();
    var hide = !SYNC_ORIGIN;
    btn.hidden = hide;
    if (hide) return;
    if (btn.dataset.authStatus !== st.kind) {
      btn.dataset.authStatus = st.kind;
      btn._ic.innerHTML = st.kind === 'connected' || st.kind === 'forbidden' ? SVG_AUTH_ON : SVG_AUTH_OFF;
    }
    btn.title = st.tip;
    btn.setAttribute('aria-label', st.tip);
  }

  function renderRemoteUI() {
    if (ui.remotePill) {
      ui.remotePill.hidden = !SYNC_ORIGIN;
      ui.remotePill.textContent = remoteStatusLabel();
      ui.remotePill.dataset.remoteStatus = remoteStatus;
    }
    var showLogin = (remoteStatus === 'unauth' || remoteStatus === 'forbidden') && !!SYNC_ORIGIN;
    if (ui.loginBtn) {
      ui.loginBtn.hidden = !showLogin;
      ui.loginBtn.textContent = remoteLoginLabel();
    }
    syncAuthButton(ui.authBtn);
    syncAuthButton(ui.landAuth);
    if (ROLE === 'screen' && ui.cornerBar) {
      ui.cornerBar.classList.toggle('is-quiet', !showLogin && state.playing);
    }
  }

  function render() {
    renderRemoteUI();
    pollTick();
    var ps = Presenter.state();
    var lang = state.lang;
    var otherLang = lang === 'fr' ? 'en' : 'fr';
    var ch = getChapter(state.chapter || ps.id);
    var sents = T.shown(ch, lang); // the owner's lines (subsAlt) when the chapter has some
    var altSents = T.shown(ch, otherLang);
    var sentIdx = state.playing ? currentSentenceIndex() : Math.max(0, Math.min(sents.length - 1, state.sentence));
    if (!sents.length) sentIdx = -1;

    // Screen UI
    if (ROLE === 'screen') {
      var effSubs = PIN_SUBS || state.subs;
      if (manualSubsEl && manualSubsSpan) {
        var subSents = effSubs === 'off' ? [] : T.shown(ch, effSubs);
        var showManual = !ps.playing && sentActive && effSubs !== 'off' && state.sentence >= 0 && subSents[state.sentence];
        manualSubsSpan.textContent = showManual ? subSents[state.sentence] : '';
        manualSubsEl.classList.toggle('is-show', !!showManual);
        manualSubsEl.lang = effSubs;
      }
      if (CAN_SOUND) {
        var modeTxt = state.mode === 'voice' ? 'voix off' : 'hybride (clips)';
        var tip = armed ? ('Son armé · ' + modeTxt) : 'Son non armé — cliquer pour armer';
        var svgIcon = armed ? SVG_SOUND_ON : SVG_SOUND_OFF;
        var hdVis = isHeaderVisible();
        if (armBadgeEl) {
          armBadgeEl.dataset.armed = armed ? 'true' : 'false';
          if (armed && armConfirmActive) {
            armBadgeEl.hidden = false;
            armBadgeEl.textContent = '✓ SON ARMÉ · ' + modeTxt.toUpperCase();
            armBadgeEl.className = 'sync-arm-badge is-armed' + (armConfirmQuiet ? ' is-quiet' : '');
          } else {
            armBadgeEl.hidden = true;
            armBadgeEl.className = 'sync-arm-badge ' + (armed ? 'is-armed is-quiet' : 'is-unarmed');
          }
        }
        if (hdSoundBtn) {
          if (hdSoundBtn.dataset.armed !== (armed ? 'true' : 'false')) {
            hdSoundBtn.dataset.armed = armed ? 'true' : 'false';
            hdSoundBtn.innerHTML = svgIcon;
          }
          hdSoundBtn.dataset.mode = state.mode === 'voice' ? 'voice' : 'hybrid';
          hdSoundBtn.classList.toggle('is-armed', armed);
          hdSoundBtn.classList.toggle('is-unarmed', !armed);
          hdSoundBtn.title = tip;
          hdSoundBtn.setAttribute('aria-label', tip);
        }
        if (soundPillEl) {
          soundPillEl.hidden = hdVis;
          if (soundPillEl.dataset.armed !== (armed ? 'true' : 'false')) {
            soundPillEl.dataset.armed = armed ? 'true' : 'false';
            soundPillEl.innerHTML = svgIcon;
          }
          soundPillEl.dataset.mode = state.mode === 'voice' ? 'voice' : 'hybrid';
          soundPillEl.classList.toggle('is-armed', armed);
          soundPillEl.classList.toggle('is-unarmed', !armed);
          soundPillEl.title = tip;
          soundPillEl.setAttribute('aria-label', tip);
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

    if (ui.chapIdx) ui.chapIdx.textContent = idx + ' / ' + count;
    if (ui.chapTitle) ui.chapTitle.textContent = chapterLabel(state.chapter);

    // Real chrono vs theoretical remaining time & delta
    var realSec = chronoElapsedSec();
    var chronoOn = !!state.chronoRunning;
    var chronoStarted = chronoHasStarted();
    var remainSec = Math.max(0, tt.left);
    var theoElapsed = Math.max(0, tt.all - tt.left);
    var deltaSec = Math.round(realSec - theoElapsed);
    var chronoTxt = (chronoOn ? '⏱ ' : chronoStarted ? '⏸ ' : '⏱ ') + T.clock(realSec) + (chronoOn || !chronoStarted ? ' écoulé' : ' pause');
    var remainTxt = 'reste ' + T.clock(remainSec) + ' à pitcher';
    var budgetTxt = 'sur ' + T.clock(tt.budget);
    var deltaTxt = '', deltaCls = 'sync-delta';
    if (chronoStarted) {
      if (deltaSec >= 5) { deltaTxt = '+' + T.clock(deltaSec) + ' en retard'; deltaCls = 'sync-delta is-late'; }
      else if (deltaSec <= -5) { deltaTxt = '−' + T.clock(Math.abs(deltaSec)) + ' en avance'; deltaCls = 'sync-delta is-early'; }
      else { deltaTxt = 'à l’heure'; deltaCls = 'sync-delta is-ok'; }
    }

    if (ui.chronoBtn) {
      ui.chronoBtn.textContent = chronoTxt;
      ui.chronoBtn.classList.toggle('is-running', chronoOn);
      ui.chronoBtn.classList.toggle('is-paused', !chronoOn && chronoStarted);
      ui.chronoBtn.title = chronoOn
        ? 'Chrono en cours · Toucher : pause · Appui long : zéro'
        : chronoStarted
          ? 'Chrono en pause · Toucher : reprendre · Appui long : zéro'
          : 'Démarrer le chrono · Démarre aussi au 1er play / Suivant';
    }
    if (ui.chronoReset) {
      ui.chronoReset.hidden = chronoOn || !chronoStarted;
    }
    if (ui.remain) ui.remain.textContent = remainTxt;
    if (ui.delta) {
      ui.delta.textContent = deltaTxt;
      ui.delta.className = deltaCls;
      ui.delta.hidden = !deltaTxt;
    }
    if (ui.budget) ui.budget.textContent = budgetTxt;

    if (ui.landChrono) {
      ui.landChrono.textContent = chronoTxt;
      ui.landChrono.classList.toggle('is-running', chronoOn);
      ui.landChrono.classList.toggle('is-paused', !chronoOn && chronoStarted);
    }
    if (ui.landRemain) ui.landRemain.textContent = remainTxt;
    if (ui.landDelta) {
      ui.landDelta.textContent = deltaTxt;
      ui.landDelta.className = deltaCls + ' sync-land-delta';
      ui.landDelta.hidden = !deltaTxt;
    }
    if (ui.landBudget) ui.landBudget.textContent = budgetTxt;

    ui.sentMeta.textContent = sents.length ? ('Phrase ' + (sentIdx + 1) + ' / ' + sents.length + ' · ' + lang.toUpperCase()) : 'Sans texte';
    var modeLabel = state.mode === 'voice' ? 'AUTO · VOIX OFF' : state.mode === 'silent' ? 'AUTO · HYBRIDE' : 'MANUEL · LIVE';
    ui.modePill.textContent = modeLabel;
    ui.modePill.dataset.mode = state.mode;
    if (ui.scnBox) { // Fast track / Full track / Full + bio: the current one is marked; a tap on another switches every screen
      var scnOrd = function (n) { return n === FAST ? 0 : n === FULL ? 1 : n === FULL_BIO ? 2 : 3; };
      var scnLbl = function (n) { return n === FAST ? 'Fast track' : n === FULL ? 'Full track' : n === FULL_BIO ? 'Full + bio' : n; };
      var names = (SCN.list || []).slice().sort(function (x, y) { return scnOrd(x) - scnOrd(y); }), sig = names.join() + '|' + SCENARIO + '|' + (scnRun ? 1 : 0);
      if (ui.scnBox.dataset.sig !== sig) {
        ui.scnBox.dataset.sig = sig; ui.scnBox.dataset.scenario = SCENARIO; ui.scnBox.hidden = names.length < 2; ui.scnBox.textContent = '';
        names.forEach(function (n) {
          var lbl = scnLbl(n);
          var sb = el('button', 'sync-scn-btn' + (n === SCENARIO ? ' is-on' : ''), lbl);
          sb.type = 'button'; sb.dataset.scenario = n; sb.setAttribute('aria-pressed', n === SCENARIO ? 'true' : 'false'); sb.disabled = !!scnRun;
          sb.title = 'Scénario : ' + lbl + (n === SCENARIO ? ' (en cours)' : ' — toucher pour y passer, écran compris');
          sb.addEventListener('click', function (e) { e.stopPropagation(); doSetScenario(n); sb.blur(); });
          ui.scnBox.appendChild(sb);
        });
      }
    }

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
        var ns = T.shown(nch, lang);
        nextSent = '→ ' + chapterLabel(ord[ci + 1]) + (ns[0] ? ' : ' + ns[0] : '');
      }
    }
    ui.nextText.textContent = nextSent || 'Fin de la présentation.';
    if (ui.landNext) {
      ui.landNext.textContent = nextSent ? (nextSent.indexOf('→') === 0 ? nextSent : '→ ' + nextSent) : '';
      ui.landNext.hidden = !nextSent;
    }

    // Controls active states (single-line compact icon bar in portrait, landscape, and speaker)
    ui.bPlay.textContent = state.playing ? (ROLE === 'remote' ? '⏸' : '⏸ Pause') : (ROLE === 'remote' ? '▶' : '▶ Lecture');
    ui.bPlay.setAttribute('aria-label', state.playing ? 'Pause' : 'Lecture');
    ui.bPlay.classList.toggle('is-playing', state.playing);
    var modeSvg = state.mode === 'voice' ? SVG_MODE_VOICE : state.mode === 'silent' ? SVG_MODE_HYBRID : SVG_MODE_MANUAL;
    var modeTip = state.mode === 'voice'
      ? 'Mode : Voix off (toucher pour Manuel)'
      : state.mode === 'silent'
        ? 'Mode : Hybride — clips sonores (toucher pour Voix off)'
        : 'Mode : Manuel (toucher pour Hybride)';
    var subsBadge = state.subs === 'off' ? '—' : state.subs.toUpperCase();
    var subsTip = state.subs === 'off' ? 'Sous-titres : désactivés' : ('Sous-titres : ' + state.subs.toUpperCase());
    var soundSvg = state.sound ? SVG_SOUND_ON : SVG_SOUND_OFF;
    var soundTip = state.sound ? 'Voix de l’écran : activée' : 'Voix de l’écran : coupée';
    var langBadge = state.lang.toUpperCase();
    var langTip = state.lang === 'fr' ? 'Langue : Français (toucher pour EN)' : 'Langue : Anglais (toucher pour FR)';
    [ui.optBar, ui.landOptBar].forEach(function (bar) {
      if (!bar) return;
      if (bar.bMode.dataset.mode !== state.mode) {
        bar.bMode.dataset.mode = state.mode;
        bar.bMode._ic.innerHTML = modeSvg;
      }
      bar.bMode.title = modeTip;
      bar.bMode.setAttribute('aria-label', modeTip);
      bar.bMode.classList.toggle('is-on', state.mode !== 'manual');

      bar.bSubs.dataset.subs = state.subs;
      bar.bSubs._badge.textContent = subsBadge;
      bar.bSubs.title = subsTip;
      bar.bSubs.setAttribute('aria-label', subsTip);
      bar.bSubs.classList.toggle('is-on', state.subs !== 'off');

      if (bar.bSound.dataset.sound !== (state.sound ? 'on' : 'off')) {
        bar.bSound.dataset.sound = state.sound ? 'on' : 'off';
        bar.bSound._ic.innerHTML = soundSvg;
      }
      bar.bSound.title = soundTip;
      bar.bSound.setAttribute('aria-label', soundTip);
      bar.bSound.classList.toggle('is-on', !!state.sound);

      bar.bLang.dataset.lang = state.lang;
      bar.bLang._badge.textContent = langBadge;
      bar.bLang.title = langTip;
      bar.bLang.setAttribute('aria-label', langTip);
      if (bar.b3d) { var tip3d = state.d3 ? 'Écran : 3D (toucher pour la 2D)' : 'Écran : 2D (toucher pour la 3D)'; bar.b3d.dataset.d3 = state.d3 ? '1' : '0'; if (bar.b3d._badge) bar.b3d._badge.textContent = state.d3 ? '3D' : '2D'; bar.b3d.title = tip3d; bar.b3d.setAttribute('aria-label', tip3d); bar.b3d.classList.toggle('is-on', !!state.d3); }
    });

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
  // The remote without ?scenario=: its last choice (12 h), else fast-track when the site has it. Then it connects.
  var bootScn = null;
  if (ROLE === 'remote' && !SCN_ASKED) {
    try { var kept = JSON.parse(localStorage.getItem(SCN_KEY) || 'null'); if (kept && Date.now() - kept.at < 43200000 && (SCN.list || []).indexOf(kept.n) >= 0) bootScn = kept.n; } catch (e) { bootScn = null; }
    if (!bootScn && (SCN.list || []).indexOf(FAST) >= 0) bootScn = FAST;
  }
  // ---------- Audience poll: QR on the screen, rehearsal / live run, simulated feed (polls/README.md) ----------
  // Screen: the poll QR sits in a corner from the start of the talk (chrono started) up to the chapter before POLL_QR_END, never
  // from POLL_QR_END onward whatever the chrono, and is shown large on POLL_QR_CHAPTER; never over a video clip, never on the
  // speaker view or the remote. A scenario that hides POLL_QR_CHAPTER gets the large QR (and the simulated feed) on the last
  // chapter it shows before it (pollQrChapter, read from the running order each time, so it follows a hide / show); the large
  // QR is never shown on or after POLL_QR_END either.
  // Pilots: one icon gives the poll mode kept by the poll backend (GET /api/polls/admin/mode): rehearsal (flask) or live run (red
  // dot). The remote toggles it (one-tap confirmation; POST admin/mode: going live, the backend backs the answers up and purges
  // them once). In rehearsal the remote also resets the answers at every back-to-start (POST admin/reset, backed up by the
  // backend, refused by it in a live run) and starts the simulated feed on POLL_QR_CHAPTER (POST admin/simulate). In a live run
  // nothing is purged and nothing is simulated. Auth: the admin session cookie of the poll origin (same sign-in as the
  // poll page, ADMIN_EMAILS); no token is ever held by the page. ?poll=<origin> picks another backend, ?poll=off disables.
  // Variant of the participant page the QR opens: ONE switch, deck/deck-data.js `poll: { variant: 'a' | 'b' }` (polls/README.md, A/B).
  var POLL_B = !!(D && D.poll && D.poll.variant === 'b');
  var POLL_QR_ON = !(D && D.poll && D.poll.qr === false); // deck/deck-data.js `poll: { qr: false }`: no QR on the screen, no simulated feed
  var POLL_HOST = 'dev-mtl-keynote-2026.sent-tech.ca', POLL_PATH = POLL_B ? '/sondage/b' : '/sondage', POLL_URL = 'https://' + POLL_HOST + POLL_PATH;
  // QR of POLL_URL, the same code as the title slide: rows of slides/ouverture/tools/qr-svg.mjs generateQrMatrix(POLL_URL).grid, base 36.
  var POLL_QR_ROWS = POLL_B ? '3xfycfz 20kup8h 2v9m1ct 2vooc4d 2ve45zx 208bdj5 3xbl6yn gdfr4 2tnx6iz 589h0t qi8xx5 dkx9ey 160bl4q 2m7clxi 2tibql4 3n481z0 2xrxihg 3gb2fo9 1ucsto6 2yw9k0g 135jj7x 2m75q31 1becxn 1fxjixl 2xsfkz4 inymw 3xce72o 20lvnry 2vfda7r 2vl9n3d 2vnekq4 206ylip 3xi4844' : '3x2udmn 208wjsx 2vrd00t 2vj22cd 2vn2bml 20mv77l 3xbl6yn dbnr4 2xn2pa4 2ajztd9 256oic4 6pd7j0 ryn8ai 16bohnv 2rdhkvi y7i2gs 19ojfll 371mjz 2rlf22e 14snmrh s48ce3 2pwr499 2kqfafq 2fmrmsu 2kbo1dc d4zrp 3x58lee 20hnyfy 2vogs1m 2vlbc7z 2vlue0c 2055qu4 3xhxd42';
  var POLL_QR_CHAPTER = 'usine/seg', POLL_QR_END = 'connaissance/inf', POLL_QR_OWN = { 'ouverture/titre': 1 }; // the title slide draws its own QR
  var POLL_API = (function () {
    var raw = qParam('poll', '[^&#]+');
    if (raw != null) {
      try { raw = decodeURIComponent(raw); } catch (e) { /* keep raw */ }
      if (!raw || raw === '0' || raw === 'off' || raw === 'none') return '';
      try { var u = new URL(raw); if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin; } catch (e) { /* ignore */ }
      return '';
    }
    // not from a local page: the backend only answers the origins of the site (CORS), a local call would only log an error
    return location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? '' : 'https://feedbacks.sent-tech.ca';
  })();
  var POLL_SIM = (function () { var m = /^(\d{1,4})x(\d{1,4})$/.exec(qParam('pollsim', '[0-9x]+') || ''); return { count: m ? +m[1] : 147, durationSec: m ? +m[2] : 240 }; })();
  var POLL_ACTOR = !!POLL_API && (ROLE === 'remote' || (ROLE === 'speaker' && qParam('polladmin', '1') === '1')); // the one tab that purges and simulates
  var POLL_SIM_KEY = 'kd-poll-sim-done';
  var poll = { mode: null, auth: 'unknown', warn: '', busy: false, chapter: null, timer: 0, toastTimer: 0 }; // auth: unknown | ok | unauth | forbidden | missing | offline
  var pollQrEl = null, pollModal = null, pollModalAt = 0, pollToastEl = null;
  var pollBtn, pollLandBtn; // made by buildPilotUI, which runs before this section is set up: no initial value here, renderPollMode finishes them
  var SVG_POLL_REHEARSAL = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6M10 3v6.2L4.9 18a2 2 0 0 0 1.7 3h10.8a2 2 0 0 0 1.7-3L14 9.2V3"/><path d="M7.6 14.5h8.8"/></svg>';
  var SVG_POLL_LIVE = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="5.4" fill="#ff3b30"/></svg>';
  function pollQrSvg() {
    var rows = POLL_QR_ROWS.split(' '), n = rows.length, q = 4, d = '';
    rows.forEach(function (row, r) {
      var bits = parseInt(row, 36).toString(2); while (bits.length < n) bits = '0' + bits;
      for (var c = 0, from = -1; c <= n; c++) { var on = c < n && bits.charAt(c) === '1'; if (on && from < 0) from = c; if (!on && from >= 0) { d += 'M' + (from + q) + ' ' + (r + q) + 'h' + (c - from) + 'v1h-' + (c - from) + 'z'; from = -1; } }
    });
    var full = n + 2 * q;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + full + ' ' + full + '" shape-rendering="crispEdges" role="img" aria-label="QR ' + POLL_URL + '"><rect width="' + full + '" height="' + full + '" fill="#fff"/><path fill="#000" d="' + d + '"/></svg>';
  }
  function pollClipOn() {
    if (state.clip || readDecisionClipPlaying()) return true;
    try {
      var fs = document.querySelectorAll('#stage iframe.on');
      for (var i = 0; i < fs.length; i++) { var vs = fs[i].contentDocument ? fs[i].contentDocument.querySelectorAll('video') : []; for (var j = 0; j < vs.length; j++) if (!vs[j].paused && !vs[j].ended && vs[j].offsetParent !== null && vs[j].readyState > 1) return true; }
    } catch (e) { /* another origin (file://) */ }
    return false;
  }
  function pollQrChapter() {
    var ord = Presenter.order(), all = Deck.items().map(function (x) { return x.s + '/' + x.v; }), i = all.indexOf(POLL_QR_CHAPTER), end = all.indexOf(POLL_QR_END);
    if (i < 0 || (end >= 0 && i >= end)) i = end;
    for (; i >= 0; i--) if (ord.indexOf(all[i]) >= 0 && (end < 0 || i < end)) return all[i];
    return '';
  }
  // Before POLL_QR_END in the full running order of the deck (hidden chapters included, so every scenario agrees).
  function pollBeforeEnd(ch) {
    var all = Deck.items().map(function (x) { return x.s + '/' + x.v; }), i = all.indexOf(ch), end = all.indexOf(POLL_QR_END);
    return i >= 0 && end >= 0 && i < end;
  }
  // 'full' on the QR chapter, 'corner' on the chapters before POLL_QR_END once the talk has started, '' otherwise.
  function pollQrWanted() {
    var ch = deckChapter() || state.chapter;
    if (!POLL_QR_ON || pollClipOn()) return '';
    if (ch === pollQrChapter()) return 'full';
    if (POLL_QR_OWN[ch]) return '';
    return chronoHasStarted() && pollBeforeEnd(ch) ? 'corner' : '';
  }
  function buildPollQr() {
    if (ROLE !== 'screen' || !stageEl || pollQrEl) return;
    pollQrEl = el('div', 'sync-poll-qr'); pollQrEl.id = 'sync-poll-qr'; pollQrEl.dataset.show = ''; pollQrEl.setAttribute('aria-hidden', 'true');
    var code = el('div', 'sync-poll-qr-code'); code.innerHTML = pollQrSvg();
    var cap = el('div', 'sync-poll-qr-cap');
    cap.append(el('b', 'sync-poll-qr-kicker', ''), el('span', 'sync-poll-qr-host', POLL_HOST), el('strong', 'sync-poll-qr-path', POLL_PATH), el('i', 'sync-poll-qr-hint', ''));
    pollQrEl.append(code, cap); pollQrEl._cap = cap;
    stageEl.appendChild(pollQrEl);
  }
  function renderPollQr() {
    if (!pollQrEl) return;
    var want = pollQrWanted(), fr = state.lang !== 'en';
    if (pollQrEl.dataset.show !== want) { pollQrEl.dataset.show = want; pollQrEl.setAttribute('aria-hidden', want ? 'false' : 'true'); }
    var k = pollQrEl._cap.children; k[0].textContent = fr ? 'Sondage en direct' : 'Live poll'; k[3].textContent = fr ? '~2 min · anonyme' : '~2 min · anonymous';
  }

  function pollCall(method, path, body) {
    var opt = { method: method, credentials: 'include', cache: 'no-store' };
    if (method !== 'GET') { opt.headers = { 'content-type': 'application/json', 'x-poll': '1' }; opt.body = JSON.stringify(body || {}); }
    return fetch(POLL_API + '/api/polls/admin/' + path, opt).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; });
    });
  }
  function pollToast(text, warn) {
    poll.warn = warn ? text || '' : '';
    if (!pollToastEl) { pollToastEl = el('div', 'sync-poll-toast'); pollToastEl.id = 'sync-poll-toast'; pollToastEl.setAttribute('role', 'status'); pollToastEl.hidden = true; document.body.appendChild(pollToastEl); }
    pollToastEl.textContent = text || ''; pollToastEl.hidden = !text;
    if (poll.toastTimer) clearTimeout(poll.toastTimer);
    if (text) poll.toastTimer = setTimeout(function () { poll.toastTimer = 0; if (pollToastEl) pollToastEl.hidden = true; }, 6000);
    renderPollMode();
  }
  // The mode as the backend holds it. Resolves to 'rehearsal', 'live' or null (unknown: nothing is purged, nothing is simulated).
  function pollRefresh() {
    if (!POLL_API) return Promise.resolve(null);
    return pollCall('GET', 'mode').then(function (r) {
      var m = r.ok && r.data && (r.data.mode === 'live' || r.data.mode === 'rehearsal') ? r.data.mode : null;
      poll.auth = m ? 'ok' : r.status === 401 ? 'unauth' : r.status === 403 ? 'forbidden' : r.status === 404 ? 'missing' : 'offline';
      poll.mode = m; renderPollMode(); return m;
    }, function () { poll.auth = 'offline'; poll.mode = null; renderPollMode(); return null; });
  }
  function pollFail(what, r) {
    var fr = uiLang() !== 'en', why = !r ? (fr ? 'réseau' : 'network') : r.status === 404 ? (fr ? 'route absente (404)' : 'route missing (404)') : r.status === 401 || r.status === 403 ? (fr ? 'non autorisé' : 'not allowed') : 'HTTP ' + r.status;
    pollToast('⚠ ' + what + ' : ' + why, true);
  }
  // Rehearsal only, checked again with the backend right before: the answers are backed up then removed by the backend
  // (admin/reset; without { force: true } the backend itself refuses it in a live run).
  function pollPurge() {
    return pollCall('POST', 'reset', {}).then(function (r) { if (!r.ok) pollFail(uiLang() !== 'en' ? 'Purge du sondage' : 'Poll purge', r); return r.ok; }, function () { pollFail(uiLang() !== 'en' ? 'Purge du sondage' : 'Poll purge', null); return false; });
  }
  function pollSimDone(v) { try { if (v == null) return sessionStorage.getItem(POLL_SIM_KEY) === '1'; if (v) sessionStorage.setItem(POLL_SIM_KEY, '1'); else sessionStorage.removeItem(POLL_SIM_KEY); } catch (e) { /* storage blocked */ } return !!v; }
  function pollOnReset() {
    if (!POLL_ACTOR) return;
    pollSimDone(false);
    pollRefresh().then(function (m) { if (m === 'rehearsal') pollPurge(); });
  }
  function pollOnQrChapter() {
    if (!POLL_QR_ON || !POLL_ACTOR || pollSimDone()) return;
    pollRefresh().then(function (m) {
      if (m !== 'rehearsal' || pollSimDone() || (deckChapter() || state.chapter) !== pollQrChapter()) return;
      pollSimDone(true);
      pollCall('POST', 'simulate', { count: POLL_SIM.count, durationSec: POLL_SIM.durationSec }).then(function (r) { if (!r.ok) { pollSimDone(false); pollFail(uiLang() !== 'en' ? 'Simulation du sondage' : 'Poll simulation', r); } }, function () { pollSimDone(false); pollFail(uiLang() !== 'en' ? 'Simulation du sondage' : 'Poll simulation', null); });
    });
  }
  function pollSetMode(next) {
    if (poll.busy) return;
    poll.busy = true; renderPollMode();
    var done = function () { poll.busy = false; pollRefresh(); }, fr = uiLang() !== 'en';
    var put = function () {
      return pollCall('POST', 'mode', next === 'live' ? { mode: next } : { mode: next, force: true }).then(function (r) {
        if (!r.ok) pollFail(fr ? 'Mode du sondage' : 'Poll mode', r);
        else { pollSimDone(next === 'live'); pollToast(next === 'live' ? (fr ? '● Run réel : plus de purge ni de simulation' : '● Live run: no purge, no simulation') : (fr ? 'Répétition : purge à chaque retour au début' : 'Rehearsal: purge at every restart')); }
      }, function () { pollFail(fr ? 'Mode du sondage' : 'Poll mode', null); });
    };
    // To the live run: the backend backs the rehearsal answers up and purges them once, in the same call (nothing changes if the
    // backup fails). Back to rehearsal: the confirmation given here is the { force: true } the backend asks for.
    put().then(done, done);
  }
  function closePollConfirm() { if (pollModal) pollModal.hidden = true; }
  function openPollConfirm(next) {
    if (!pollModal) {
      pollModal = el('div', 'dk-modal'); pollModal.id = 'sync-poll-confirm'; pollModal.setAttribute('role', 'dialog'); pollModal.setAttribute('aria-modal', 'true');
      pollModal.addEventListener('click', function (e) { e.stopPropagation(); if (e.target === pollModal && performance.now() - pollModalAt > 250) closePollConfirm(); });
      document.body.appendChild(pollModal);
    }
    var fr = uiLang() !== 'en', live = next === 'live';
    pollModal.innerHTML = '';
    var card = el('div', 'dk-card'), head = el('div', 'dk-card-head');
    head.appendChild(el('h2', '', live ? (fr ? 'Passer au run réel ?' : 'Switch to the live run?') : (fr ? 'Revenir en répétition ?' : 'Back to rehearsal?')));
    var x = el('button', 'dk-card-close', '✕'); x.type = 'button'; x.setAttribute('aria-label', fr ? 'Fermer' : 'Close'); x.addEventListener('click', closePollConfirm); head.appendChild(x);
    card.appendChild(head);
    card.appendChild(el('p', '', live
      ? (fr ? 'Les réponses de test sont sauvegardées puis purgées, une fois. Ensuite : aucune purge, aucune simulation.' : 'Test answers are backed up then purged, once. After that: no purge, no simulation.')
      : (fr ? 'Chaque retour au début purgera les réponses (après sauvegarde) et la simulation reprendra.' : 'Every restart will purge the answers (after a backup) and the simulation resumes.')));
    var acts = el('div', 'dk-actions'), c = el('button', '', fr ? 'Annuler' : 'Cancel'), o = el('button', 'dk-pri', live ? (fr ? '● Run réel' : '● Live run') : (fr ? 'Répétition' : 'Rehearsal'));
    c.type = 'button'; c.id = 'sync-poll-confirm-cancel'; c.addEventListener('click', closePollConfirm);
    o.type = 'button'; o.id = 'sync-poll-confirm-ok'; o.dataset.next = next; o.addEventListener('click', function () { closePollConfirm(); pollSetMode(next); });
    acts.append(c, o); card.appendChild(acts); pollModal.appendChild(card);
    pollModalAt = performance.now(); pollModal.hidden = false;
    try { o.focus(); } catch (e) { /* ignore */ }
  }
  function pollLogin() { location.assign(POLL_API + '/auth/login?return_to=' + encodeURIComponent(location.href)); }
  function onPollBtn() {
    if (poll.busy) return;
    if (poll.auth === 'unauth' || poll.auth === 'forbidden') { pollLogin(); return; }
    if (!poll.mode) { pollRefresh().then(function (m) { if (!m) pollFail(uiLang() !== 'en' ? 'Mode du sondage' : 'Poll mode', poll.auth === 'missing' ? { status: 404 } : null); }); return; }
    if (ROLE !== 'remote') { pollRefresh(); return; } // the speaker view shows the mode; the remote changes it
    openPollConfirm(poll.mode === 'live' ? 'rehearsal' : 'live');
  }
  function makePollBtn(id, cls) {
    var b = makeIconBtn(id, 'sync-poll-btn ' + (cls || ''), SVG_POLL_REHEARSAL, 'Sondage', onPollBtn, '');
    b.dataset.pollMode = ''; b.hidden = true;
    return b;
  }
  function pollModeTip() {
    var fr = uiLang() !== 'en';
    if (poll.auth === 'unauth') return fr ? 'Sondage : se connecter (admin)' : 'Poll: sign in (admin)';
    if (poll.auth === 'forbidden') return fr ? 'Sondage : compte non admin' : 'Poll: not an admin account';
    if (poll.mode === 'live') return fr ? 'Sondage : run réel' : 'Poll: live run';
    if (poll.mode === 'rehearsal') return fr ? 'Sondage : répétition' : 'Poll: rehearsal';
    return fr ? 'Sondage : mode inconnu' : 'Poll: mode unknown';
  }
  function renderPollMode() {
    if (!poll) return;
    [pollBtn, pollLandBtn].forEach(function (b) {
      if (!b) return;
      b.hidden = !POLL_API;
      var kind = poll.mode || (poll.auth === 'unauth' || poll.auth === 'forbidden' ? 'unauth' : 'unknown');
      if (b.dataset.pollMode !== kind) { b.dataset.pollMode = kind; b._ic.innerHTML = kind === 'live' ? SVG_POLL_LIVE : SVG_POLL_REHEARSAL; }
      var tip = pollModeTip() + (poll.warn ? ' · ' + poll.warn : '');
      b.title = tip; b.setAttribute('aria-label', tip);
      b.classList.toggle('is-busy', poll.busy); b.classList.toggle('is-warn', !!poll.warn);
      if (b._badge) b._badge.textContent = poll.warn ? '!' : kind === 'unknown' ? '?' : kind === 'unauth' ? '🔒' : '';
    });
  }
  function pollTick() {
    if (!poll) return; // render() may run before this section is set up
    var ch = deckChapter() || state.chapter;
    if (ch !== poll.chapter) { var was = poll.chapter; poll.chapter = ch; if (was != null && ch === pollQrChapter()) pollOnQrChapter(); }
    renderPollQr();
  }
  function pollInit() {
    buildPollQr();
    poll.chapter = deckChapter() || state.chapter;
    if (!poll.timer) poll.timer = setInterval(pollTick, 1000);
    if (POLL_API && (ROLE === 'remote' || ROLE === 'speaker')) {
      pollRefresh(); setInterval(function () { if (!document.hidden && !poll.busy) pollRefresh(); }, 30000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden && !poll.busy) pollRefresh(); });
    }
    pollTick(); renderPollMode();
  }

  function bootSync() {
    if (ROLE === 'remote' || ROLE === 'speaker') { state.chapter = deckChapter() || state.chapter; if (!Deck.scenarioGo) Deck.scenarioGo = doSetScenario; }
    postMsg({ type: 'hello', from: TAB_ID, role: ROLE, armed: armed });
    connectRemote();
    pollInit();
    render();
  }
  if (bootScn && bootScn !== SCENARIO) switchScenario(bootScn).then(bootSync, bootSync); else bootSync();

  window.DeckSync = {
    role: ROLE,
    canEmitSound: CAN_SOUND,
    syncOrigin: SYNC_ORIGIN,
    remoteStatus: function () { return remoteStatus; },
    armed: function () { return armed; },
    arm: function (fs) { armScreen(!!fs); },
    disarm: function () { disarmScreen('api'); },
    state: function () { return Object.assign({}, state); },
    chrono: function () { return { running: !!state.chronoRunning, elapsedSec: chronoElapsedSec(), baseMs: state.chronoBaseMs || 0, startAt: state.chronoStartAt || 0 }; },
    startChrono: doChronoStart,
    pauseChrono: doChronoPause,
    resetChrono: doChronoReset,
    toggleChrono: doChronoToggle,
    peers: function () { return Object.keys(peers).length; },
    wakeLock: function () { return !!wakeLock; },
    landscape: isRemoteLandscape,
    next: doNext,
    prev: doPrev,
    nextSlide: doNextSlide,
    prevSlide: doPrevSlide,
    goHome: doGoHome,
    scenario: function () { return SCENARIO; },
    setScenario: doSetScenario,
    toggle3d: doToggle3d,
    go: doGoto,
    togglePlay: doTogglePlay,
    setMode: doSetMode,
    cycleMode: doCycleMode,
    sentence: doSentence,
    toggleSound: doToggleSound,
    cycleSubs: doCycleSubs,
    toggleLang: doToggleLang
  };
})();
