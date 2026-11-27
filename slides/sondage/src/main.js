// Results of the live audience poll: ONE view, drawn from data fetched ahead of time so that it shows at once.
//   GET <api>/api/polls/analysis/slide   the pre-rendered "faits marquants" payload (schema keynote-poll/slide@1: counts, 3 to 5 facts
//                                  written by the LLM analysis, or by the deterministic rules with the badge "sans LLM")
//   fallback, when that route is absent or fails:
//   GET <api>/api/polls/analysis   the public analysis dossier (title, findings, takeaway)
//   GET <api>/api/polls/results    the public aggregates (counts, and the leading answer of the core questions)
// The slide fetches when it loads (the deck loads it one slide ahead), then again every 12 s while shown and every 40 s while
// it waits; the last good answer is also kept in localStorage. The slide ALWAYS shows a synthesis: the real one when the poll
// has answers (real, or simulated in rehearsal); else an illustrative one (data/synthetic.json: calibrated generator of the
// poll, fixed seed, built by tools/synthetic.mjs), labelled as such with "real results available later". Answers without any
// analysis: counts and leading answers. The QR of the slide opens the RESULTS page (results when there are some, else a
// waiting page with the sign-up to receive the report by e-mail), not the questionnaire. Host API: the same messages as the other slides (see deck/bridge.js).
(function () {
  'use strict';
  var NS = 'slide', ID = 'sondage', VIEW = 'resultats', CACHE = 'kd-poll-slide-v1';
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function start(root) {
    var D = window.SONDAGE_DATA, TERMS = D.terms, W = 1920, H = 1080;
    var S = { lang: 'fr', paused: false, leaving: false, shown: false };
    function T(k) { var t = TERMS[k]; return t ? t[S.lang] : k; }

    // ---------- where the poll backend is ----------
    // Not from a local page (file://, loopback): the backend only answers the origins of the site; ?poll=<origin> on the deck forces one.
    var API = location.protocol === 'file:' || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? '' : D.api;
    (function () {
      var q = '';
      try { q = window.parent !== window ? window.parent.location.search + '&' + window.parent.location.hash : ''; } catch (e) { /* another origin */ }
      q += '&' + location.search + '&' + location.hash;
      var m = /[?#&]poll=([^&#]+)/.exec(q); if (!m) return;
      var raw = m[1]; try { raw = decodeURIComponent(raw); } catch (e) { /* keep */ }
      if (raw === 'off' || raw === '0' || raw === 'none') { API = ''; return; }
      try { var u = new URL(raw); if (u.protocol === 'https:' || u.protocol === 'http:') API = u.origin; } catch (e) { /* keep the default */ }
    })();

    // ---------- DOM ----------
    root.innerHTML = '';
    var vp = el('div', 'ss-viewport'), stage = el('div', 'ss-stage');
    var header = el('header', 'ss-header'), logo = el('button', 'ss-logo', D.logo), nav = el('nav', 'ss-nav'), navItem = el('button', 'ss-nav__item is-active'), langBtn = el('button', 'ss-lang');
    logo.type = 'button'; navItem.type = 'button'; langBtn.type = 'button'; navItem.setAttribute('aria-current', 'true');
    nav.appendChild(navItem); header.append(logo, nav, langBtn);
    var main = el('main', 'sr');
    var left = el('section', 'sr-left'), right = el('aside', 'sr-right');
    var kicker = el('div', 'sr-kicker'), title = el('h1', 'sr-title'), facts = el('ol', 'sr-facts'), take = el('p', 'sr-take'), notice = el('p', 'sr-notice');
    left.append(kicker, title, facts, take, notice);
    var count = el('div', 'sr-count'), countN = el('b', 'sr-count-n', '0'), countL = el('span', 'sr-count-l'), countS = el('span', 'sr-count-s'), tag = el('span', 'sr-tag');
    count.append(countN, countL, countS, tag);
    var bars = el('div', 'sr-bars');
    var qr = el('div', 'sr-qr'), qrCode = el('div', 'sr-qr-code', D.poll.qrSvg), qrCap = el('div', 'sr-qr-cap');
    qr.append(qrCode, qrCap);
    right.append(count, bars, qr);
    main.append(left, right);
    stage.append(header, main); vp.appendChild(stage); root.appendChild(vp);

    // deck/deck-data.js `poll: { qr: false }`: no QR on this slide either
    var NOQR = false; try { NOQR = !!(window.parent !== window && window.parent.DECK && window.parent.DECK.poll && window.parent.DECK.poll.qr === false); } catch (e) { /* another origin */ }
    if (NOQR) qr.style.display = 'none';
    // ---------- data ----------
    var model = null, modelAt = 0, timer = 0, inFlight = false, lastSig = '', SYN = null;
    function getJson(path) {
      var ctl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
      return fetch(API + path, { cache: 'no-store', signal: ctl ? ctl.signal : undefined }).then(function (r) { clearTimeout(t); if (!r.ok) { var e = new Error('HTTP ' + r.status); e.status = r.status; throw e; } return r.json(); }, function (e) { clearTimeout(t); throw e; });
    }
    function block(src, lang) {
      var b = (src && src[lang]) || {}, list = b.facts || b.findings || [];
      return { title: b.title || '', facts: list.map(function (f) { return String(f.text || ''); }).filter(Boolean).slice(0, 5), take: b.takeaway || b.lifecycleTakeaway || '', notice: b.notice || '' };
    }
    // Leading answer of each core question that has one published (cells under the k-anonymity floor are masked by the server).
    function leaders(results) {
      var out = [];
      ((results && results.stats) || []).forEach(function (q) {
        if (q.tier !== 'core' || !q.n || out.length >= 5) return;
        var best = null; (q.options || []).forEach(function (o) { if (!o.masked && typeof o.pct === 'number' && (!best || o.pct > best.pct)) best = o; });
        if (best) out.push({ fr: best.fr, en: best.en, qfr: (q.label || {}).fr || '', qen: (q.label || {}).en || '', pct: Math.round(best.pct), n: best.n });
      });
      return out;
    }
    function fromSlide(p, results) {
      var c = p.counts || {}, empty = p.source === 'empty';
      return { n: c.submitted || 0, complete: c.complete || 0, partial: c.partial || 0, simulated: c.simulated || 0, lowN: !!c.lowN, mode: p.mode || '', badge: p.badge || null,
        fr: empty ? block(null, 'fr') : block(p, 'fr'), en: empty ? block(null, 'en') : block(p, 'en'), leaders: leaders(results) };
    }
    function fromPublic(a, results) {
      var f = (results && results.funnel) || {}, d = a && a.analysis, n = f.submitted != null ? f.submitted : (a && a.submitted) || 0;
      var use = d && n >= 5 ? d : null;
      return { n: n, complete: f.complete || 0, partial: f.partial || 0, simulated: 0, lowN: !!f.lowN, mode: '', badge: use && use.source !== 'llm' ? { fr: 'sans LLM', en: 'without LLM' } : null,
        fr: block(use, 'fr'), en: block(use, 'en'), leaders: leaders(results) };
    }
    // The illustrative synthesis, in the shape of a model.
    if (D.synthetic && D.synthetic.slide) { SYN = fromSlide(D.synthetic.slide, null); SYN.leaders = D.synthetic.leaders || []; SYN.illustrative = true; SYN.badge = null; SYN.lowN = false; }
    function load() {
      if (!API || inFlight) return Promise.resolve();
      inFlight = true;
      var results = getJson('/api/polls/results').catch(function () { return null; });
      return getJson('/api/polls/analysis/slide').then(function (p) {
        if (!p || p.schema !== 'keynote-poll/slide@1') throw new Error('unexpected payload');
        return results.then(function (r) { return fromSlide(p, r); });
      }).catch(function () {
        return Promise.all([getJson('/api/polls/analysis').catch(function () { return null; }), results]).then(function (x) { if (!x[0] && !x[1]) throw new Error('poll backend unreachable'); return fromPublic(x[0], x[1]); });
      }).then(function (m) {
        inFlight = false; model = m; modelAt = Date.now();
        try { localStorage.setItem(CACHE, JSON.stringify({ at: modelAt, api: API, model: m })); } catch (e) { /* storage blocked */ }
        draw();
      }, function () { inFlight = false; draw(); });
    }
    function schedule() { if (timer) clearTimeout(timer); if (!API) return; timer = setTimeout(function () { timer = 0; load().then(schedule, schedule); }, S.shown && !S.paused ? 12000 : 40000); }
    try { var c = JSON.parse(localStorage.getItem(CACHE) || 'null'); if (c && c.api === API && c.model && Date.now() - c.at < 30 * 60000) { model = c.model; modelAt = c.at; } } catch (e) { /* no cache */ }

    // ---------- drawing ----------
    function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, S.lang === 'fr' ? ' ' : ','); }
    function rich(t) { return esc(t).replace(/(\d+(?:[.,]\d+)?\s?%|\b\d+(?:[.,]\d+)?\s?(?:sur|of|\/)\s?\d+\b)/g, '<b>$1</b>'); }
    function draw() {
      var m = model, real = m ? m.n : 0;
      if ((!m || m.n < 5) && SYN) m = SYN; // no answer yet, or the backend is out of reach: the illustrative synthesis
      var b = m ? m[S.lang] : null, has = !!(b && b.facts.length), n = m ? m.n : 0, ill = !!(m && m.illustrative), state = !m ? 'wait' : n < 5 ? 'empty' : has ? 'facts' : 'counts';
      var sig = JSON.stringify([S.lang, state, real, m]); if (sig === lastSig) return; lastSig = sig;
      main.dataset.state = state; main.dataset.illustrative = ill ? '1' : '0';
      navItem.textContent = T('view.resultats'); document.documentElement.lang = S.lang;
      langBtn.innerHTML = '<span class="' + (S.lang === 'fr' ? 'on' : '') + '">FR</span><span class="' + (S.lang === 'en' ? 'on' : '') + '">EN</span>';
      kicker.textContent = ill ? T('illustrative') : T('kicker');
      title.textContent = state === 'facts' ? (b.title || T('title.facts')) : state === 'counts' ? T('title.counts') : state === 'empty' ? T('title.empty') : T('title.wait');
      facts.innerHTML = '';
      if (state === 'facts') b.facts.forEach(function (t) { facts.appendChild(el('li', 'sr-fact', '<span>' + rich(t) + '</span>')); });
      else if (state === 'counts') m.leaders.forEach(function (l) { facts.appendChild(el('li', 'sr-fact sr-fact--lead', '<span><b>' + l.pct + ' %</b> ' + esc(l[S.lang]) + '<i>' + esc(S.lang === 'fr' ? l.qfr : l.qen) + '</i></span>')); });
      take.textContent = state === 'facts' ? b.take : state === 'empty' || state === 'wait' ? (NOQR ? '' : T('take.empty')) : '';
      take.hidden = !take.textContent;
      var bits = []; if (ill) bits.push(T(NOQR ? 'illustrative.note.noqr' : 'illustrative.note')); else if (state === 'facts' && b.notice) bits.push(b.notice); if (m && m.badge && state === 'facts') bits.push(m.badge[S.lang]); if (m && m.lowN && n >= 5) bits.push(T('lowN'));
      notice.textContent = bits.join(' · '); notice.hidden = !bits.length;
      countN.textContent = num(n); countL.textContent = ill ? T('answers.sim') : n === 1 ? T('answer') : T('answers');
      countS.textContent = m && n ? num(m.complete) + ' ' + T('complete') + ' · ' + num(m.partial) + ' ' + T('partial') : '';
      var sim = m && (m.simulated > 0 || m.mode === 'rehearsal'); if (ill) { tag.textContent = T('illustrative.tag'); tag.dataset.kind = 'illustrative'; tag.hidden = false; } else { tag.textContent = sim ? T('rehearsal') + (m.simulated > 0 ? ' · ' + num(m.simulated) + ' ' + T('simulated') : '') : T('live'); tag.dataset.kind = sim ? 'rehearsal' : 'live'; tag.hidden = !m; }
      bars.innerHTML = '';
      if (state === 'facts') m.leaders.slice(0, 3).forEach(function (l) { bars.appendChild(el('div', 'sr-bar', '<div class="sr-bar-top"><span>' + esc(l[S.lang]) + '</span><b>' + l.pct + ' %</b></div><div class="sr-bar-track"><i style="width:' + Math.max(2, Math.min(100, l.pct)) + '%"></i></div>')); });
      qrCap.innerHTML = '<b>' + esc(T('qr.kicker')) + '</b><span>' + esc(D.poll.host) + '</span><strong>' + esc(D.poll.path) + '</strong>';
    }

    // ---------- stage scaling ----------
    function fit() { var k = Math.min(vp.clientWidth / W, vp.clientHeight / H) || 1; stage.style.transform = 'translate(-50%,-50%) scale(' + k + ')'; }
    window.addEventListener('resize', fit);

    // ---------- host API ----------
    var booted = false, SEQ = [VIEW];
    function stateMsg(type) { return { type: type, view: VIEW, leaving: !!S.leaving, step: 0, steps: 1, sequence: SEQ.slice(), lang: S.lang }; }
    function post(m) { if (!booted) return; m.source = NS; m.slide = ID; try { if (window.parent && window.parent !== window) window.parent.postMessage(m, '*'); } catch (e) { /* no host */ } if (window.__sondageLog) window.__sondageLog.push(m); }
    function postState() { post(stateMsg('state')); }
    function show() { S.shown = true; S.leaving = false; stage.classList.remove('is-in'); void stage.offsetWidth; stage.classList.add('is-in'); load().then(schedule, schedule); postState(); }
    function setLang(l) { if (l !== 'en' && l !== 'fr') return; S.lang = l; draw(); postState(); }
    function edge(dir) { post({ type: 'edge', direction: dir }); }
    function onMsg(ev) {
      var m = ev.data; if (!m || typeof m !== 'object' || (m.slide && m.slide !== ID) || m.source === NS) return;
      if (m.type === 'next') edge('next'); else if (m.type === 'prev') edge('prev');
      else if (m.type === 'goto' || m.type === 'enter') { S.paused = false; show(); }
      else if (m.type === 'sequence') postState();
      else if (m.type === 'lang') setLang(m.lang);
      else if (m.type === 'pause') { S.paused = true; S.shown = false; schedule(); } else if (m.type === 'resume') { S.paused = false; schedule(); }
      else if (m.type === 'state') postState();
    }
    window.addEventListener('message', onMsg);
    window.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return; var k = ev.key;
      if (k === 'ArrowRight' || k === 'PageDown' || k === ' ' || k === 'ArrowDown' || k === 'Enter') { edge('next'); ev.preventDefault(); }
      else if (k === 'ArrowLeft' || k === 'PageUp' || k === 'Backspace' || k === 'ArrowUp') { edge('prev'); ev.preventDefault(); }
      else if (k === 'l' || k === 'L') setLang(S.lang === 'en' ? 'fr' : 'en');
    });
    langBtn.addEventListener('click', function () { setLang(S.lang === 'en' ? 'fr' : 'en'); });

    // ---------- boot ----------
    var h = new URLSearchParams(location.hash.replace(/^#/, '')); if (h.get('lang') === 'en' || h.get('lang') === 'fr') S.lang = h.get('lang');
    fit(); draw(); stage.classList.add('is-in');
    load().then(schedule, schedule); // fetched ahead: the slide is loaded while the previous one is on screen
    var api = { setLang: setLang, reload: load, state: function () { return stateMsg('state'); }, model: function () { return model; }, illustrative: function () { return main.dataset.illustrative === '1'; }, api: API, views: [VIEW],
      settled: function () { return !inFlight; }, dispose: function () { if (timer) clearTimeout(timer); window.removeEventListener('message', onMsg); } };
    window.SondageSlide = api;
    var labels = {}; labels[VIEW] = { fr: TERMS['view.resultats'].fr, en: TERMS['view.resultats'].en };
    booted = true;
    var r = stateMsg('ready'); r.labels = labels; r.views = [VIEW]; post(r); postState();
    return api;
  }
  window.SondageMain = { start: start };
})();
