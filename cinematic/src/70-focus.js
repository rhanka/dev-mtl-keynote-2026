// Guided camera: the stops of a factory view (one per label of the slide, in the slide's order), which stop a
// sentence of the narration is about, and the small pseudo-AR panel that unfolds beside the stop on screen.
// The first part is pure (no DOM, no three.js): tools/focus-map.mjs runs the same code on the presenter's tracks.

// ---- which stop a sentence is about ----
const FOCUS_STOP = ' a an and are as at au aux avec be by ce ces cette d dans de des du elle en est et for from il in is it its l la le les of on or ou par pas pour qu que qui s sa se ses son sur that the their this to un une with y ';
function focusTokens(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && FOCUS_STOP.indexOf(' ' + w + ' ') < 0); }
// same word, allowing a plural or a verb ending: "gouverner" / "gouverne", "intention" / "intentions", "spec" / "specs"
function focusSame(a, b) {
  if (a === b) return true; const m = Math.min(a.length, b.length), d = Math.abs(a.length - b.length); if (m < 5) return m > 2 && a.replace(/s$/, '') === b.replace(/s$/, '');
  let p = 0; while (p < m && a[p] === b[p]) p++; return p === m && d <= (m >= 6 ? 2 : 1);   // the shorter one is the start of the longer one
}
// stops: LAYOUT.views[id].focus; kws: LAYOUT.kw. A stop is named by every wording of its label and of its keyword
// (terms.js, in use or alternative), split on the middle dot, and by the quote of the abstract; it is also
// recognised by the words of its description (content.js) that no other stop of the view shares.
function focusIndex(stops, kws, lang) {
  const idx = stops.map(function (st) {
    const kw = st.kw ? kws[st.kw] : null, raw = (st.names[lang] || []).concat(kw ? kw.names[lang] || [] : [], kw && kw.quote && lang === 'fr' ? [kw.quote] : []), seen = {}, phrases = [];
    raw.forEach((n) => String(n).split('·').forEach(function (part) { const t = focusTokens(part), key = t.join(' '); if (t.length && t.length <= 4 && !seen[key]) { seen[key] = 1; phrases.push(t); } }));
    const def = kw ? kw.def : st.def;   // a station without a keyword may carry its own line (data/stations.json)
    return { phrases: phrases, def: def ? focusTokens(def[lang]).filter((w) => w.length >= 5) : [] };
  });
  const others = (i, w, withDef) => idx.some((o, j) => j !== i && (o.phrases.some((p) => p.some((q) => focusSame(q, w))) || (withDef && o.def.some((q) => focusSame(q, w)))));
  idx.forEach(function (o, i) {
    o.phrases = o.phrases.filter((p) => p.length > 1 || !others(i, p[0], false));   // a single word names a stop only when no other stop uses it
    o.def = o.def.filter((w, k) => o.def.findIndex((q) => focusSame(q, w)) === k && !others(i, w, true));
  });
  return idx;
}
// -> { hits: [{ i, pos, n }] sorted by position in the sentence (stops named in it), def: { i, n } | null (best description match) }
function focusMatch(idx, text) {
  const tk = focusTokens(text), hits = []; let def = null;
  idx.forEach(function (o, i) {
    let best = null;
    o.phrases.forEach(function (p) {
      const at = p.map((w) => tk.findIndex((q) => focusSame(q, w))); if (at.some((a) => a < 0)) return;
      const lo = Math.min.apply(null, at), hi = Math.max.apply(null, at); if (hi - lo > p.length + 2) return;
      if (!best || p.length > best.n || (p.length === best.n && lo < best.pos)) best = { i: i, pos: lo, n: p.length };
    });
    if (best) hits.push(best);
    const n = o.def.filter((w) => tk.some((q) => focusSame(q, w))).length; if (n >= 2 && (!def || n > def.n)) def = { i: i, n: n };
  });
  hits.sort((a, b) => a.pos - b.pos || b.n - a.n);
  return { hits: hits, def: def, words: tk.length };
}
// The whole chapter planned at once from the track's sentences: [{ i (stop), t0, t1, by: 'name' | 'text' }].
// A sentence that names a stop zooms on it; one that only shares words with a description does so with two such
// distinctive words. A zoom lasts at least FOCUS_MIN seconds (taken from
// the silence or the long zoom that follows), starts FOCUS_LEAD before its sentence, and is dropped when it cannot.
const FOCUS_MIN = 2.6, FOCUS_LEAD = 0.45;
function focusPlan(track, stops, kws) {
  const S = (track && track.sentences) || [], lang = track && track.lang === 'en' ? 'en' : 'fr', idx = focusIndex(stops, kws, lang), raw = []; let prev = -1;
  S.forEach(function (s, n) {
    const t0 = s.t, t1 = n + 1 < S.length ? S[n + 1].t : Math.max(s.t + (s.d || 0), track.duration || 0), m = focusMatch(idx, s.text); let picks = [];
    if (m.hits.length) { const k = Math.max(1, Math.min(m.hits.length, Math.floor((t1 - t0) / FOCUS_MIN))); picks = m.hits.slice(0, k).map((h) => ({ i: h.i, by: 'name', pos: h.pos })); }
    else if (m.def) picks = [{ i: m.def.i, by: 'text', pos: 0 }];
    if (!picks.length) return;
    // several stops named in one long sentence: each from the moment its name comes (by word position)
    picks.forEach(function (p, k) { const a = k === 0 ? t0 : t0 + (t1 - t0) * Math.max(k / picks.length, Math.min(0.85, p.pos / Math.max(1, m.words))), last = raw[raw.length - 1]; if (k > 0) last.t1 = a; if (last && last.i === p.i && a - last.t1 < 0.6) last.t1 = t1; else raw.push({ i: p.i, t0: a, t1: t1, by: p.by, s: n }); });
  });
  const out = [];
  raw.forEach(function (g, k) {
    const nx = raw[k + 1], need = FOCUS_MIN - (g.t1 - g.t0);
    if (need > 0) { // too short: take from the silence after it, then from the next zoom if that one can spare it
      const free = nx ? nx.t0 - g.t1 : 1e9; let take = Math.min(need, Math.max(0, free)); g.t1 += take;
      if (take < need && nx && nx.t1 - nx.t0 - (need - take) >= FOCUS_MIN) { nx.t0 += need - take; g.t1 += need - take; take = need; }
      if (g.t1 - g.t0 < FOCUS_MIN * 0.7) return;
    }
    const pv = out[out.length - 1], lead = Math.min(FOCUS_LEAD, pv ? Math.max(0, g.t0 - pv.t1) + Math.max(0, pv.t1 - pv.t0 - FOCUS_MIN) : g.t0);
    if (pv && pv.t1 > g.t0 - lead) pv.t1 = g.t0 - lead;
    out.push({ i: g.i, t0: Math.max(0, g.t0 - lead), t1: g.t1, by: g.by, s: g.s });
  });
  return out;
}
// ---- the panel
// A thin frame beside the stop, a leader line anchored on it: the title and the description of the slide's own
// detail panel (LAYOUT.kw, extracted from the slide at build time), in the language of the deck, then the sessions
// of the day that echo it (LAYOUT.talks: photo, speakers, time, title as published): the stop's own list when it has
// one (y26: the owner's list per station, up to three, possibly none), else the keyword's (at most two).
// The speaker's own abstract is not quoted on his own stage, and the origin line is kept for concepts of the day only.
const FOCUS_CSS = `
.cine-ar{position:absolute;inset:0;pointer-events:none;display:none}
.cine-ar svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.cine-ar polyline{fill:none;stroke:rgba(214,241,255,.9);stroke-width:1.25;stroke-dasharray:1;stroke-dashoffset:1;transition:stroke-dashoffset .16s ease-out}
.cine-ar circle{fill:none;stroke:#ff9d5c;stroke-width:1.5;opacity:0;transition:opacity .12s}
.cine-ar circle.dot{fill:#ff9d5c;stroke:none}
.cine-ar.is-open polyline{stroke-dashoffset:0}.cine-ar.is-open circle{opacity:1}
.cine-ar-box{position:absolute;left:0;top:0;box-sizing:border-box;width:clamp(250px,25vw,470px);padding:1.05em 1.25em 1.1em;color:#fff;font-size:clamp(12px,1.02vw,19px);line-height:1.38;background:rgba(7,10,24,.66);border:1px solid rgba(190,236,255,.6);backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);text-shadow:0 1px 2px rgba(0,0,0,.45);clip-path:inset(0 100% calc(100% - 2px) 0);will-change:transform,clip-path}
.cine-ar.is-left .cine-ar-box{clip-path:inset(0 0 calc(100% - 2px) 100%)}
.cine-ar-box::before,.cine-ar-box::after{content:"";position:absolute;width:11px;height:11px;border:2px solid #ff9d5c}
.cine-ar-box::before{left:-1px;top:-1px;border-right:0;border-bottom:0}.cine-ar-box::after{right:-1px;bottom:-1px;border-left:0;border-top:0}
.cine-ar.is-open .cine-ar-box{animation:cine-ar-open .3s .1s cubic-bezier(.3,.7,.2,1) both}
.cine-ar.is-open.is-left .cine-ar-box{animation-name:cine-ar-open-l}
.cine-ar.is-closing .cine-ar-box{animation:cine-ar-close .2s ease-in both}
.cine-ar.is-closing.is-left .cine-ar-box{animation-name:cine-ar-close-l}
@keyframes cine-ar-open{0%{clip-path:inset(0 100% calc(100% - 2px) 0)}45%{clip-path:inset(0 0 calc(100% - 2px) 0)}100%{clip-path:inset(0 0 0 0)}}
@keyframes cine-ar-open-l{0%{clip-path:inset(0 0 calc(100% - 2px) 100%)}45%{clip-path:inset(0 0 calc(100% - 2px) 0)}100%{clip-path:inset(0 0 0 0)}}
@keyframes cine-ar-close{0%{clip-path:inset(0 0 0 0)}55%{clip-path:inset(0 0 calc(100% - 2px) 0)}100%{clip-path:inset(0 100% calc(100% - 2px) 0)}}
@keyframes cine-ar-close-l{0%{clip-path:inset(0 0 0 0)}55%{clip-path:inset(0 0 calc(100% - 2px) 0)}100%{clip-path:inset(0 0 calc(100% - 2px) 100%)}}
.cine-ar-in{opacity:0}.cine-ar.is-open .cine-ar-in{animation:cine-ar-in .2s .3s both}
@keyframes cine-ar-in{from{opacity:0}to{opacity:1}}
.cine-ar-eye{margin:0 0 .35em;color:#ff9d5c;font-size:.68em;font-weight:650;letter-spacing:.11em;text-transform:uppercase}
.cine-ar-zone{margin:0 0 .15em;color:rgba(214,241,255,.85);font-size:.74em;letter-spacing:.06em}
.cine-ar-title{margin:0;font-size:1.5em;line-height:1.12;font-weight:680;letter-spacing:.005em}
.cine-ar-def{margin:.5em 0 0;color:rgba(255,255,255,.93)}
.cine-ar-talks{margin:.85em 0 0;padding-top:.7em;border-top:1px solid rgba(190,236,255,.3)}
.cine-ar-th{margin:0 0 .15em;color:#ff9d5c;font-size:.68em;font-weight:650;letter-spacing:.11em;text-transform:uppercase}
.cine-ar-talk{display:flex;align-items:center;gap:.75em;margin-top:.55em}
.cine-ar-faces{display:flex;flex:none}
.cine-ar-faces img{display:block;width:2.9em;height:2.9em;border-radius:50%;object-fit:cover;background:#1b2233;box-shadow:0 0 0 1.5px rgba(214,241,255,.85)}
.cine-ar-faces img+img{margin-left:-.95em}
.cine-ar-tx{min-width:0}
.cine-ar-who{margin:0;font-size:.9em;font-weight:650;line-height:1.25}
.cine-ar-who span{margin-left:.55em;color:rgba(214,241,255,.8);font-size:.88em;font-weight:500;letter-spacing:.04em;white-space:nowrap}
.cine-ar-tt{margin:.12em 0 0;color:rgba(255,255,255,.88);font-size:.84em;line-height:1.3;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
.cine-ar-v{display:inline-flex;align-items:center;gap:.45em;margin-top:.32em;pointer-events:auto;color:#ff9d5c;font-size:.8em;font-weight:650;text-decoration:none}
.cine-ar-v:hover,.cine-ar-v:focus-visible{color:#fff;text-decoration:underline;text-underline-offset:2px}
.cine-ar-vsoon{font-size:.86em;font-weight:550;color:#d6f1ff;border:1px solid rgba(190,236,255,.5);border-radius:999px;padding:.05em .55em;white-space:nowrap}
.cine-ar [hidden]{display:none}
.cine-q-low .cine-ar-box,.cine-q-low .cine-label{backdrop-filter:none;-webkit-backdrop-filter:none}.cine-q-low .cine-ar-box{background:rgba(7,10,24,.84)}
.cine-ar.is-still .cine-ar-box,.cine-ar.is-still .cine-ar-in{animation:none!important;clip-path:none;opacity:1}.cine-ar.is-still polyline,.cine-ar.is-still circle{transition:none}
@media (prefers-reduced-motion:reduce){.cine-ar .cine-ar-box,.cine-ar .cine-ar-in{animation:none!important;clip-path:none;opacity:1}.cine-ar polyline,.cine-ar circle{transition:none}}`;
const FOCUS_TOUR = 6.5, FOCUS_QUIET = 4, FOCUS_HANDS = 12;   // seconds: one stop of the tour; silence before the tour starts; left alone after an input
function makeFocus(host, reduced) {
  if (!document.getElementById('cine-ar-style')) { const st = document.createElement('style'); st.id = 'cine-ar-style'; st.textContent = FOCUS_CSS; document.head.appendChild(st); }
  const NS = 'http://www.w3.org/2000/svg', mk = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; parent.appendChild(e); return e; };
  const el = mk('div', 'cine-ar' + (reduced ? ' is-still' : ''), host), svg = document.createElementNS(NS, 'svg'), line = document.createElementNS(NS, 'polyline'), ring = document.createElementNS(NS, 'circle'), dot = document.createElementNS(NS, 'circle');
  line.setAttribute('pathLength', '1'); ring.setAttribute('r', '7'); dot.setAttribute('r', '2.2'); dot.setAttribute('class', 'dot'); svg.appendChild(line); svg.appendChild(ring); svg.appendChild(dot); el.appendChild(svg); el.setAttribute('role', 'status');
  const box = mk('div', 'cine-ar-box', el), inn = mk('div', 'cine-ar-in', box), eEye = mk('p', 'cine-ar-eye', inn), eZone = mk('p', 'cine-ar-zone', inn), eTitle = mk('h3', 'cine-ar-title', inn), eDef = mk('p', 'cine-ar-def', inn), eTalks = mk('div', 'cine-ar-talks', inn);
  const F = { el: el, view: null, stops: [], lang: 'fr', cur: -1, src: null, since: 0, open: false, shown: -1, talks: [], side: 1, bw: 0, bh: 0, closeT: 0,
    plan: null, planFor: null, planView: null, tourI: -1, tourT: 0, quiet: 0, hands: 0, off: false, forced: false, arrived: false };
  const clean = (s) => String(s || '').replace(/^[①②③]\s*/, '');
  function fill(i) {
    const st = F.stops[i], kw = st.kw ? LAYOUT.kw[st.kw] : null, L = F.lang, label = clean(st.label[L] || st.label.fr), title = kw ? clean(kw.title[L] || kw.title.fr) : label;
    const day = kw && /^Concept/.test(kw.eyebrow.fr || ''); eEye.textContent = day ? kw.eyebrow[L] || kw.eyebrow.fr : ''; eEye.hidden = !day;
    eZone.textContent = label; eZone.hidden = !kw || label === title; eTitle.textContent = title;
    const def = kw ? kw.def : st.def || null; eDef.textContent = def ? def[L] || def.fr : ''; eDef.hidden = !def;
    const talks = (st.talks || (kw && kw.talks) || []).map((id) => LAYOUT.talks[id]).filter(Boolean);   // the stop's own list (y26: the owner's) before the keyword's
    eTalks.textContent = ''; eTalks.hidden = !talks.length; F.talks = talks.map((t) => t.who.map((w) => w.name).join(' & '));
    if (talks.length) mk('p', 'cine-ar-th', eTalks).textContent = LAYOUT.talksLabel[L] || LAYOUT.talksLabel.fr;
    talks.forEach(function (t) {
      const row = mk('div', 'cine-ar-talk', eTalks), faces = mk('span', 'cine-ar-faces', row), tx = mk('div', 'cine-ar-tx', row), who = mk('p', 'cine-ar-who', tx);
      t.who.forEach(function (w) { const im = mk('img', '', faces); im.alt = ''; im.width = im.height = 96; im.src = LAYOUT.faces[w.face]; });
      who.textContent = t.who.map((w) => w.name).join(' & '); mk('span', '', who).textContent = t.time; mk('p', 'cine-ar-tt', tx).textContent = t.title;
      if (t.video) {
        const a = mk('a', 'cine-ar-v', tx);
        a.href = t.video.provisional ? (LAYOUT.videoChannel || t.video.url) : (t.video.url || LAYOUT.videoChannel);
        a.target = '_blank'; a.rel = 'noopener';
        a.textContent = L === 'fr' ? '▶ vidéo' : '▶ video';
        if (t.video.provisional) { const bd = mk('span', 'cine-ar-vsoon', a); bd.textContent = L === 'fr' ? 'vidéo à venir' : 'video coming soon'; }
      }
    });
    F.shown = i; F.bw = 0;
  }
  function fold() { if (!F.open) return; F.open = false; el.classList.remove('is-open'); if (reduced) { el.style.display = 'none'; return; } el.classList.add('is-closing'); clearTimeout(F.closeT); F.closeT = setTimeout(function () { el.classList.remove('is-closing'); if (!F.open) el.style.display = 'none'; }, 230); }
  function unfold(i, side) { clearTimeout(F.closeT); fill(i); F.side = side; F.sided = false; el.classList.remove('is-closing'); el.classList.toggle('is-left', side < 0); el.style.display = 'block'; void box.offsetWidth; el.classList.add('is-open'); F.open = true; }
  F.setView = function (id) { const v = id && LAYOUT.views[id]; F.view = v ? id : null; F.stops = v ? v.focus || [] : []; F.cur = -1; F.src = null; F.tourI = -1; F.tourT = 0; F.quiet = 0; F.forced = false; F.planView = null; fold(); };
  F.setLang = function (l) { F.lang = l; if (F.open && F.shown >= 0) fill(F.shown); };
  F.interrupt = function () { F.hands = FOCUS_HANDS; F.forced = false; };               // the visitor took the camera
  F.toggleTour = function () { if (F.src === 'tour') { F.forced = false; F.off = true; } else { F.off = false; F.forced = true; F.hands = 0; F.tourT = 0; if (F.tourI < 0) F.tourI = 0; } };
  // Which stop the camera should be on now (-1: none). ok: a factory view is settled under the third-person camera.
  // track, t, playing: the narration clock (the presenter's, or the mode's own). In manual mode (not playing),
  // follows the current sentence of `track` without auto-touring; the tour only runs when explicitly requested (KeyT).
  F.step = function (dt, ok, track, t, playing) {
    let want = -1, src = null; if (F.hands > 0) F.hands -= dt;
    if (ok && F.stops.length) {
      const sameView = track && String(track.id || '').split('.')[1] === F.view;
      if (sameView && (playing || t > 0.05)) {
        F.quiet = 0; F.tourI = -1; F.forced = false;
        if (F.planFor !== track || F.planView !== F.view) { F.planFor = track; F.planView = F.view; F.plan = focusPlan(track, F.stops, LAYOUT.kw); }
        if (F.hands <= 0) {
          if (playing) {
            for (let k = 0; k < F.plan.length; k++) { const p = F.plan[k]; if (t >= p.t0 && t < p.t1) { want = p.i; src = 'narration'; break; } }
          } else {
            const sents = track.sentences || [];
            let si = -1; for (let i = 0; i < sents.length; i++) if (t >= sents[i].t - 0.05) si = i;
            if (si > 0) {
              for (let k = 0; k < F.plan.length; k++) { const p = F.plan[k]; if (p.s === si) { want = p.i; src = 'narration'; break; } }
              if (want < 0) for (let k = 0; k < F.plan.length; k++) { const p = F.plan[k]; if (t >= p.t0 && t < p.t1) { want = p.i; src = 'narration'; break; } }
            }
          }
        }
      } else {
        F.quiet += dt;
        if (F.forced) {
          if (F.tourI < 0) { F.tourI = 0; F.tourT = 0; } F.tourT += dt; if (F.tourT > FOCUS_TOUR) { F.tourT = 0; F.tourI = (F.tourI + 1) % F.stops.length; }
          want = F.tourI; src = 'tour';
        }
      }
    } else if (!ok) F.forced = false;
    if (want !== F.cur) { F.cur = want; F.since = 0; F.arrived = false; fold(); }
    F.src = src; F.since += dt; return want;
  };
  // Places the panel beside the anchor (a world point, already projected by the caller: x, y in px, vis: on screen).
  F.draw = function (W, H, x, y, vis, arrived) {
    if (F.cur < 0) return; if (arrived) F.arrived = true;
    const st = F.stops[F.cur]; if (st && st.panel === false) { if (F.open) fold(); return; }
    if (!F.open && vis && (reduced || (F.since > 0.55 && (F.arrived || F.since > 1.5)))) unfold(F.cur, x < W * 0.56 ? 1 : -1);
    if (!F.open) return; if (!vis) { fold(); F.since = 0.3; return; }
    if (arrived && !F.sided) { F.sided = true; const sd = x < W * 0.56 ? 1 : -1; if (sd !== F.side) { F.side = sd; el.classList.toggle('is-left', sd < 0); } }   // unfolded while the camera was still on its way: the side is chosen again where the stop ends up
    if (!F.bw) { F.bw = box.offsetWidth; F.bh = box.offsetHeight; }
    const gap = Math.max(46, W * 0.05), m = 14, bx = clamp(F.side > 0 ? x + gap : x - gap - F.bw, m, Math.max(m, W - m - F.bw)), by = clamp(y - F.bh * 0.42 - H * 0.07, m, Math.max(m, H - Math.max(m, H * 0.066) - F.bh));   // clear of the caption at the bottom of the window
    const ex = F.side > 0 ? bx : bx + F.bw, ey = by + Math.min(26, F.bh / 2), kx = ex - F.side * Math.min(26, Math.abs(ex - x) * 0.4);
    box.style.transform = 'translate(' + bx.toFixed(1) + 'px,' + by.toFixed(1) + 'px)';
    line.setAttribute('points', x.toFixed(1) + ',' + y.toFixed(1) + ' ' + kx.toFixed(1) + ',' + ey.toFixed(1) + ' ' + ex.toFixed(1) + ',' + ey.toFixed(1));
    ring.setAttribute('cx', x.toFixed(1)); ring.setAttribute('cy', y.toFixed(1)); dot.setAttribute('cx', x.toFixed(1)); dot.setAttribute('cy', y.toFixed(1));
  };
  F.reset = function () { F.cur = -1; F.src = null; F.tourI = -1; F.quiet = 0; F.hands = 0; F.forced = false; fold(); };
  F.info = function () { const st = F.cur >= 0 ? F.stops[F.cur] : null; return { stop: st ? st.id : null, part: st ? st.part : null, src: F.src, panel: F.open, title: F.open ? eTitle.textContent : null, text: F.open ? eDef.textContent : null, talks: F.open ? F.talks : [], side: F.side, stops: F.stops.length, plan: F.plan ? F.plan.length : 0, tourOff: F.off }; };
  F.dispose = function () { clearTimeout(F.closeT); el.remove(); };
  return F;
}
