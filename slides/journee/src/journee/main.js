// "The day" slide: wiring between the shell and this slide's model, layouts and panel.
(function () {
  'use strict';
  var M = window.Journee, D = M.D, ST = M.state;
  var VIEWS = [
    { id: 'timeline', label: { en: 'Timeline', fr: 'Frise' } },
    { id: 'concepts', label: { en: 'Concepts', fr: 'Concepts' } },
    { id: 'graph', label: { en: 'Graph', fr: 'Graphe' }, aux: true },
    { id: 'founding', label: { en: 'Founding articles', fr: 'Articles fondateurs' } },
    { id: 'studies', label: { en: 'Field studies', fr: 'Terrain' } },
    { id: 'people', label: { en: 'People', fr: 'Personnes' } },
    { id: 'bios', label: { en: 'Bios', fr: 'Bios' } },
    { id: 'linkedin', label: { en: 'LinkedIn', fr: 'LinkedIn' } },
    { id: 'companies', label: { en: 'Companies', fr: 'Entreprises' } },
    { id: 'talks', label: { en: 'Talks', fr: 'Interventions' } },
    { id: 'agenda', label: { en: 'Agenda', fr: 'Agenda' } },
  ];
  var HINT = {
    timeline: { en: '1994 → 2026 · key texts (a selection) · click a card for its source, the chart for what it counts', fr: '1994 → 2026 · textes clés (une sélection) · cliquer une carte pour sa source, le graphique pour ce qu\'il compte' },
    concepts: { en: '16 concepts of the day · click a card for its sources', fr: '16 concepts de la journée · cliquer une carte pour ses sources' },
    graph: { en: 'Click: fold / unfold · drag: move · wheel: zoom · F: fold all · dashed = inferred link', fr: 'Clic : replier / déplier · glisser : déplacer · molette : zoom · F : tout replier · pointillé = lien inféré' },
    people: { en: 'Hover a face for the bio · click for the full record', fr: 'Survoler un visage pour la bio · cliquer pour la fiche complète' },
  };
  var DEF = { en: 'Click an item for details and links · wheel: zoom', fr: 'Cliquer un élément pour le détail et les liens · molette : zoom' };

  var sprites = [];
  Object.keys(M.labels).forEach(function (id) { sprites.push({ id: id, shadow: false, pick: id === 'l:tlchart' }); });
  D.timeline.papers.forEach(function (p) { sprites.push({ id: 'tk:' + p.id, shadow: false, pick: false }); });
  D.concepts.forEach(function (c) { sprites.push({ id: 'c:' + c.id, radius: 18 }); });
  Object.keys(M.ref).forEach(function (id) { sprites.push({ id: id, radius: 10 }); });
  D.timeline.papers.forEach(function (p) { sprites.push({ id: p.sid, radius: 10 }); });
  D.orgs.forEach(function (o) { sprites.push({ id: 'o:' + o.id, radius: 16 }); });
  D.talks.forEach(function (t) { sprites.push({ id: 't:' + t.id, radius: 16 }); });
  D.people.forEach(function (p) { sprites.push({ id: 'pc:' + p.id, shadow: false }); });
  D.people.forEach(function (p) { sprites.push({ id: 'p:' + p.id, shape: 'circle' }); });

  var shell;
  // End-links band of the Agenda view (the last chapter of the talk): the closing call to action,
  // one chip per link (data/end-links.json), label over URL. Clicks open a new tab and never
  // navigate the slide; the shell keeps the bottom corners (step dots, deck chrono) free of it.
  var band = null, bandLang = '';
  function endBand(view) {
    var links = D.endLinks || [], root = document.getElementById('slide'), stage = root && root.querySelector('.ss-stage');
    if (!links.length || !stage || !shell) return;
    var lang = shell.state.lang;
    if (!band) {
      band = document.createElement('footer'); band.className = 'jn-end';
      ['pointerdown', 'click'].forEach(function (ev) { band.addEventListener(ev, function (e) { e.stopPropagation(); }); });
      stage.appendChild(band);
    }
    if (bandLang !== lang) {
      bandLang = lang; band.textContent = '';
      links.forEach(function (l) {
        var a = document.createElement('a'), b = document.createElement('b'), u = document.createElement('span');
        var url = typeof l.url === 'string' ? l.url : l.url[lang] || l.url.en;
        a.className = 'jn-end__link'; a.href = url; a.target = '_blank'; a.rel = 'noopener';
        b.textContent = l[lang] || l.en; u.textContent = l.text || url.replace(/^https:\/\//, '');
        a.appendChild(b); a.appendChild(u); band.appendChild(a);
      });
    }
    stage.classList.toggle('jn-has-end', (view || shell.state.view) === 'agenda');
  }
  var norm = function (id) { return id && id.indexOf('pc:') === 0 ? 'p:' + id.slice(3) : id; };
  function refreshDim() { shell.setDim(ST.selected && shell.state.view === 'graph' ? M.graphNeighbours(ST.selected) : null); }
  function select(id) {
    ST.selected = id;
    shell.openPanel(M.panel(id, shell.state.lang));
    refreshDim();
  }
  function deselect() { ST.selected = null; shell.setDim(null); shell.closePanel(); }
  function foldAll(fold) {
    ST.foldedTalks.clear(); ST.openPeople.clear(); ST.refsOpen.clear(); ST.foldedConcepts.clear();
    if (fold) D.concepts.forEach(function (c) { ST.foldedConcepts.add(c.id); });
    shell.relayout(900);
  }
  var slide = {
    skin: M.skin,
    layout: M.layout,
    hint: function (v) { return HINT[v] || DEF; },
    onView: function (v) { endBand(v); shell && shell.setDim(null); if (shell && ST.selected) setTimeout(refreshDim, 0); },
    onClick: function (raw) {
      var id = norm(raw), k = id.charAt(0), key = id.slice(id.indexOf(':') + 1);
      if (k === 'l' && id !== 'l:tlchart') return;
      if (shell.state.view === 'graph') {
        var tog = function (set, v) { if (set.has(v)) set.delete(v); else set.add(v); };
        if (k === 'c') tog(ST.foldedConcepts, key); else if (k === 't') tog(ST.foldedTalks, key); else if (k === 'p' && M.person[key].orgs.length) tog(ST.openPeople, key);
        shell.relayout(800);
      }
      shell.hidePop();
      select(id);
    },
    onBackground: function () { if (shell.state.panelOpen || ST.selected) deselect(); else shell.next(); },
    onPanelClose: function () { ST.selected = null; shell.setDim(null); },
    onEscape: function () { deselect(); },
    onHover: function (raw) {
      var id = norm(raw);
      if (id && id.charAt(0) === 'p') {
        shell.showRing(id);
        var v = shell.state.view;
        if (v !== 'linkedin') shell.showPop(id, M.popover(id.slice(2), shell.state.lang)); else shell.hidePop();
      } else { shell.showRing(null); shell.hidePop(); }
    },
    onAction: function (act, arg) {
      if (act === 'select') { select(arg); }
      else if (act === 'refs') { if (ST.refsOpen.has(arg)) ST.refsOpen.delete(arg); else ST.refsOpen.add(arg); if (shell.state.view !== 'graph') shell.go('graph'); else shell.relayout(800); select('c:' + arg); }
    },
    onKey: function (k) { if ((k === 'f' || k === 'F') && shell.state.view === 'graph') foldAll(ST.foldedConcepts.size === 0); },
    onLang: function (l) { endBand(); if (ST.selected && shell.state.panelOpen) shell.openPanel(M.panel(ST.selected, l)); },
    onDrag: function (id, x, y) { if (shell.state.view === 'graph' && ST.pos[id]) { var dy = id.charAt(0) === 'p' ? 12 : 0; ST.pos[id] = { x: x, y: y + dy }; var cap = shell.sprite('pc:' + id.slice(2)); if (id.charAt(0) === 'p' && cap) { cap.cur.x = x; cap.cur.y = y + 50; } } },
  };

  function boot() {
    shell = window.SlideShell.create({ id: 'journee', root: document.getElementById('slide'), logoSvg: window.JOURNEE_LOGO, views: VIEWS, sequence: ['timeline', 'concepts', 'graph', 'talks', 'agenda'], slide: slide, panelWidth: 620, background: '#ffffff' });
    shell.setSprites(sprites);
    shell.start();
    endBand();
    window.JourneeSlide = shell;
  }
  M.preload().then(boot, boot);
})();
