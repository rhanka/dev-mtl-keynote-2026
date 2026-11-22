// Deck player: plays self-contained slides (iframes) in an order the presenter can rearrange, chapter by chapter.
// Contract with a slide (postMessage): in  next | prev | goto | enter | sequence | lang | pause | resume
//                                      out ready | state | edge
(function () {
  'use strict';
  var D = window.DECK, CAT = window.DECK_CATALOG || {}, KEY = 'kd-deck-v1';
  var stage = document.getElementById('stage'), panel = document.getElementById('panel'), pos = document.getElementById('pos');
  var $ = function (id) { return document.getElementById(id); };
  var ids = D.order.filter(function (s) { return D.slides[s] && CAT[s]; });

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
  function fromHash() { var m = /[#&]deck=([^&]+)/.exec(location.hash); if (!m) return null; try { return decode(decodeURIComponent(m[1])); } catch (e) { return null; } }
  // Compact form for links: bio:1994,2002;usine:y22,-y25  ("-" = disabled)
  function encode(list) { return runs(list, true).map(function (r) { return r.s + ':' + r.items.map(function (it) { return (it.on ? '' : '-') + it.v; }).join(','); }).join(';'); }
  function decode(txt) { var out = []; txt.split(';').forEach(function (p) { var i = p.indexOf(':'), s = p.slice(0, i); p.slice(i + 1).split(',').forEach(function (v) { out.push({ s: s, v: v.replace(/^-/, ''), on: v[0] !== '-' }); }); }); return clean(out); }
  function runs(list, all) { var out = []; list.forEach(function (it, i) { if (!all && !it.on) return; var r = out[out.length - 1]; if (!r || r.s !== it.s) { r = { s: it.s, items: [], at: [] }; out.push(r); } r.items.push(it); r.at.push(i); }); return out; }
  var items = fromHash() || (saved.variants[saved.current] && clean(saved.variants[saved.current])) || defaults();
  var RUNS = runs(items), cur = 0, view = null;
  var lang = (/[#&]lang=(fr|en)/.exec(location.hash) || [])[1] || saved.lang || D.lang || 'fr';

  // ---------- slides ----------
  var frames = {}; // slide id -> { el, ready, queue }
  function frame(s) {
    var f = frames[s]; if (f) return f;
    f = frames[s] = { el: document.createElement('iframe'), ready: false, queue: [] };
    f.el.title = D.slides[s].title; f.el.allow = 'fullscreen; autoplay'; f.el.src = D.slides[s].file;
    f.el.addEventListener('load', function () { hook(f); });
    stage.appendChild(f.el); return f;
  }
  function send(s, m) { var f = frame(s); m.slide = s; if (f.ready) f.el.contentWindow.postMessage(m, '*'); else f.queue.push(m); }
  // Same origin only (https): the organiser key also works while the focus is inside a slide.
  function hook(f) { try { f.el.contentWindow.addEventListener('keydown', function (e) { if (e.key === 'o' || e.key === 'O') { toggle(); e.preventDefault(); } }); } catch (e) { /* file://: use the button */ } }
  var moving = 0;
  function show(i, from, at) {
    if (!RUNS.length) return;
    cur = Math.max(0, Math.min(RUNS.length - 1, i)); moving++;
    var r = RUNS[cur], vs = r.items.map(function (it) { return it.v; });
    send(r.s, { type: 'sequence', views: vs });
    if (at && vs.indexOf(at) >= 0) send(r.s, { type: 'goto', view: at }); else send(r.s, { type: 'enter', from: from === 'end' ? 'end' : 'start' });
    send(r.s, { type: 'resume' });
    view = at || vs[from === 'end' ? vs.length - 1 : 0];
    Object.keys(frames).forEach(function (s) { var on = s === r.s; frames[s].el.classList.toggle('on', on); frames[s].el.setAttribute('aria-hidden', on ? 'false' : 'true'); if (!on) send(s, { type: 'pause' }); });
    setTimeout(function () { try { frames[r.s].el.focus(); } catch (e) { /* ignore */ } }, 50);
    var next = RUNS[cur + 1]; if (next) frame(next.s); // preload
    label();
  }
  window.addEventListener('message', function (ev) {
    var m = ev.data; if (!m || m.source !== 'slide') return;
    var s = Object.keys(frames).filter(function (k) { return frames[k].el.contentWindow === ev.source; })[0]; if (!s) return;
    var f = frames[s];
    if (m.type === 'ready') { f.ready = true; f.el.contentWindow.postMessage({ slide: s, type: 'lang', lang: lang }, '*'); f.queue.splice(0).forEach(function (q) { f.el.contentWindow.postMessage(q, '*'); }); if (!RUNS[cur] || RUNS[cur].s !== s) f.el.contentWindow.postMessage({ slide: s, type: 'pause' }, '*'); return; }
    if (!RUNS[cur] || RUNS[cur].s !== s) return;
    if (m.type === 'state' && m.view != null) { view = String(m.view); label(); }
    if (m.type === 'edge') {
      var n = cur + (m.direction === 'next' ? 1 : -1); if (n < 0 || n >= RUNS.length) return;
      var token = moving; setTimeout(function () { if (token === moving) show(n, m.direction === 'next' ? 'start' : 'end'); }, m.direction === 'next' ? D.slides[s].exitMs || 0 : 0);
    }
  });
  function lab(it) { var l = (CAT[it.s].labels || {})[it.v]; return l ? (typeof l === 'string' ? l : l[lang] || l.fr || l.en || it.v) : it.v; }
  function flat() { var r = RUNS[cur]; if (!r) return -1; var k = r.items.findIndex(function (it) { return it.v === view; }); return k < 0 ? -1 : r.at[k]; }
  function label() {
    var on = items.filter(function (x) { return x.on; }), i = flat(), n = i < 0 ? -1 : on.indexOf(items[i]);
    pos.textContent = (n < 0 ? '·' : n + 1) + ' / ' + on.length; $('pos').title = i < 0 ? '' : lab(items[i]);
    Array.prototype.forEach.call(panel.querySelectorAll('.it'), function (e) { e.classList.toggle('cur', +e.dataset.i === i); });
  }

  // ---------- organiser ----------
  function toggle() { panel.hidden = !panel.hidden; document.body.classList.toggle('org', !panel.hidden); if (!panel.hidden) draw(); else if (RUNS[cur]) frames[RUNS[cur].s].el.focus(); }
  function say(t) { var m = $('msg'); if (m) m.textContent = t; }
  // After any change: keep the chapter on screen if it is still in the order.
  function changed(text) {
    var r = RUNS[cur], s = r && r.s, v = view; RUNS = runs(items);
    var k = RUNS.findIndex(function (x) { return x.s === s && x.items.some(function (it) { return it.v === v; }); });
    if (k >= 0) { cur = k; send(s, { type: 'sequence', views: RUNS[k].items.map(function (it) { return it.v; }) }); if (RUNS[k + 1]) frame(RUNS[k + 1].s); }
    else if (RUNS.length) show(Math.min(cur, RUNS.length - 1), 'start');
    var ok = true; if (saved.current !== '') { saved.variants[saved.current] = items; ok = store(); }
    else { saved.variants['Mon ordre'] = items; saved.current = 'Mon ordre'; ok = store(); }
    draw(); say((text || 'Ordre modifié.') + (ok ? ' Enregistré dans ce navigateur.' : ' Non enregistré : stockage indisponible, exportez.'));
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
    panel.innerHTML = '<header><h1>Organiser le fil</h1><div class="row" id="tools"></div></header><ul id="list"></ul><div id="msg" role="status">Glissez un chapitre, ou un slide entier par son titre. Cliquez un chapitre pour y aller.</div>';
    var tools = $('tools'), sel = document.createElement('select'); sel.title = 'Version enregistrée';
    [['', 'Ordre publié']].concat(Object.keys(saved.variants).map(function (k) { return [k, k]; })).forEach(function (o) { var x = document.createElement('option'); x.value = o[0]; x.textContent = o[1]; x.selected = o[0] === saved.current; sel.appendChild(x); });
    sel.addEventListener('change', function () { saved.current = sel.value; items = saved.current ? clean(saved.variants[saved.current]) : defaults(); store(); RUNS = runs(items); show(0, 'start'); draw(); say('Version chargée.'); });
    tools.append(sel,
      btn('Dupliquer', 'Enregistrer sous un nouveau nom', function () { var n = 1; while (saved.variants['Version ' + n]) n++; saved.variants['Version ' + n] = items.map(function (x) { return { s: x.s, v: x.v, on: x.on }; }); saved.current = 'Version ' + n; items = saved.variants[saved.current]; RUNS = runs(items); store(); draw(); say('Copie « ' + saved.current + ' » créée.'); }),
      btn('Supprimer', 'Supprimer cette version', function () { if (!saved.current) return say('L’ordre publié ne se supprime pas.'); delete saved.variants[saved.current]; saved.current = ''; items = defaults(); store(); RUNS = runs(items); show(0, 'start'); draw(); say('Version supprimée, retour à l’ordre publié.'); }),
      btn('Copier le lien', 'Lien qui contient cet ordre', function () { var u = location.href.split('#')[0] + '#deck=' + encodeURIComponent(encode(items)); if (navigator.clipboard) navigator.clipboard.writeText(u).then(function () { say('Lien copié.'); }, function () { say(u); }); else say(u); }),
      btn('Exporter', 'Télécharger deck-data.js pour publier cet ordre', function () { var o = JSON.parse(JSON.stringify(D)); o.items = items; var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['// Running order exported from the player.\nwindow.DECK = ' + JSON.stringify(o, null, 1) + ';\n'], { type: 'text/javascript' })); a.download = 'deck-data.js'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000); say('deck-data.js téléchargé : à placer dans deck/ du dépôt pour le publier.'); }),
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
  function nav(d) { if (RUNS[cur]) send(RUNS[cur].s, { type: d }); }
  $('prev').addEventListener('click', function () { nav('prev'); }); $('next').addEventListener('click', function () { nav('next'); });
  $('org').addEventListener('click', toggle);
  function setLang(l) { lang = l; saved.lang = l; store(); document.documentElement.lang = l; $('lang').textContent = l === 'fr' ? 'EN' : 'FR'; Object.keys(frames).forEach(function (s) { send(s, { type: 'lang', lang: l }); }); if (!panel.hidden) draw(); }
  $('lang').addEventListener('click', function () { setLang(lang === 'fr' ? 'en' : 'fr'); });
  $('full').addEventListener('click', function () { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {}); });
  window.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|SELECT|BUTTON)$/.test(e.target.tagName) && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === 'o' || e.key === 'O') toggle(); else if (e.key === 'Escape' && !panel.hidden) toggle();
    else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') nav('next'); else if (e.key === 'ArrowLeft' || e.key === 'PageUp') nav('prev'); else return;
    e.preventDefault();
  });
  var hintT; window.addEventListener('mousemove', function () { document.body.classList.add('hint'); clearTimeout(hintT); hintT = setTimeout(function () { document.body.classList.remove('hint'); }, 1800); });
  document.body.classList.add('hint'); setTimeout(function () { document.body.classList.remove('hint'); }, 4000);

  if (!RUNS.length) stage.innerHTML = '<div class="miss">Aucun chapitre dans l’ordre.</div>'; else show(0, 'start');
  document.documentElement.lang = lang; $('lang').textContent = lang === 'fr' ? 'EN' : 'FR';
  window.Deck = { state: function () { return { run: cur, slide: RUNS[cur] && RUNS[cur].s, view: view, items: items.length, on: items.filter(function (x) { return x.on; }).length }; }, encode: function () { return encode(items); }, items: function () { return items; } };
})();
