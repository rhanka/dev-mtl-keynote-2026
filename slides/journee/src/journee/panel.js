// "The day" slide: detail panel and hover popover content (DOM, denser than the stage).
(function () {
  'use strict';
  var M = window.Journee, D = M.D;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var T = {
    bio: { en: 'Bio on dev/mtl', fr: 'Bio sur dev/mtl' }, bioGap: { en: 'bio not published on dev-mtl.ca', fr: 'bio non publiée sur dev-mtl.ca' },
    quoteFrom: { en: 'Quoted from', fr: 'Cité depuis' }, li: { en: 'LinkedIn', fr: 'LinkedIn' }, liNone: { en: 'No LinkedIn link published on dev-mtl.ca.', fr: 'Aucun lien LinkedIn publié sur dev-mtl.ca.' },
    liGap: { en: 'Summary not collected. The profile link is kept.', fr: 'Résumé non relevé. Le lien du profil est conservé.' }, liOwn: { en: 'Summary written for this slide (not a quotation), profile read on', fr: 'Résumé rédigé pour cette diapositive (pas une citation), profil lu le' },
    photo: { en: 'Photo shown: dev/mtl speaker photo.', fr: 'Photo affichée : photo de conférencier dev/mtl.' }, links: { en: 'Links', fr: 'Liens' }, orgs: { en: 'Companies and communities', fr: 'Entreprises et communautés' },
    orgNone: { en: 'No organisation stated on dev-mtl.ca.', fr: 'Aucune organisation indiquée sur dev-mtl.ca.' }, talk: { en: 'Talk', fr: 'Intervention' }, talks: { en: 'Talks', fr: 'Interventions' },
    abstract: { en: 'Abstract on dev/mtl', fr: 'Résumé sur dev/mtl' }, absGap: { en: 'abstract not published on dev-mtl.ca', fr: 'résumé non publié sur dev-mtl.ca' }, concepts: { en: 'Concepts', fr: 'Concepts' },
    similar: { en: 'Close talks', fr: 'Interventions proches' }, speakers: { en: 'Speakers', fr: 'Conférenciers' }, facts: { en: 'What can be said', fr: 'Ce qu\'on peut dire' },
    founding: { en: 'Founding articles', fr: 'Articles fondateurs' }, studies: { en: 'Application studies and field reports', fr: 'Études d\'application et retours de terrain' },
    showRefs: { en: 'Show references in the graph', fr: 'Afficher les références dans le graphe' }, hideRefs: { en: 'Hide references in the graph', fr: 'Masquer les références dans le graphe' },
    people: { en: 'People', fr: 'Personnes' }, source: { en: 'Source', fr: 'Source' }, concept: { en: 'Concept', fr: 'Concept' }, open: { en: 'Open', fr: 'Ouvrir' }, more: { en: 'Click for the full record', fr: 'Cliquer pour la fiche complète' },
    onTimeline: { en: 'On the timeline', fr: 'Sur la frise' }, noConcept: { en: 'Not tied to one of the 16 concepts of the day.', fr: 'Non rattaché à l\'un des 16 concepts de la journée.' },
    dateNote: { en: 'Date of first publication.', fr: 'Date de première publication.' }, preNote: { en: 'Preprint; later published at', fr: 'Prépublication ; parue ensuite à' },
    measured: { en: 'Measured series', fr: 'Séries mesurées' }, seriesTitle: { en: 'What the chart counts', fr: 'Ce que compte le graphique' }, sRel: { en: 'Bars: model releases', fr: 'Barres : sorties de modèles' }, sHor: { en: 'Line: task time horizon', fr: 'Courbe : horizon de tâche' },
    sCards: { en: 'Cards', fr: 'Cartes' }, sCardsText: { en: 'The cards are a selection of key texts. Their density on the axis is not a measurement.', fr: 'Les cartes sont une sélection de textes clés. Leur densité sur l\'axe n\'est pas une mesure.' },
    extracted: { en: 'stated', fr: 'explicite' }, inferred: { en: 'inferred', fr: 'inféré' }, basis: { en: 'stated in', fr: 'indiqué dans' }, none: { en: 'none listed', fr: 'aucun répertorié' },
    videoLabel: { en: '▶ video', fr: '▶ vidéo' }, videoSoon: { en: 'video coming soon', fr: 'vidéo à venir' },
  };
  var lang = 'en';
  var t = function (o) { return o[lang] != null ? o[lang] : o.en; };
  var link = function (url, label) { return '<a class="jp-link" href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label || url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')) + '</a>'; };
  var videoLink = function (v) {
    if (!v) return '';
    var url = v.provisional ? ((D.videos && D.videos.channel) || v.url) : (v.url || (D.videos && D.videos.channel));
    return '<a class="jp-vlink" href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(t(T.videoLabel)) + (v.provisional ? ' <span class="jp-vsoon">' + esc(t(T.videoSoon)) + '</span>' : '') + '</a>';
  };
  var status = function (s) { var st = M.STATUS[s] || M.STATUS.secondary; return '<span class="jp-status" style="--c:' + st[0] + '">' + esc(t(st[1])) + '</span>'; };
  var sel = function (id, html, cls) { return '<button class="' + (cls || 'jp-item') + '" data-act="select" data-arg="' + esc(id) + '">' + html + '</button>'; };
  var face = function (p, sz) { return '<img class="jp-face" style="width:' + sz + 'px;height:' + sz + 'px" src="' + p.photo + '" alt="">'; };
  var personBtn = function (p, extra) { return sel('p:' + p.id, face(p, 44) + '<span><b>' + esc(p.name) + '</b><small>' + esc(extra != null ? extra : p.position) + '</small></span>'); };
  var talkBtn = function (tk, extra) { return sel('t:' + tk.id, '<span class="jp-time">' + tk.time + '</span><span><b>' + esc(tk.title) + '</b><small>' + esc(extra != null ? extra : tk.speakers.map(function (s) { return M.person[s].name; }).join(' · ') + ' · ' + M.trackLabel(tk, lang)) + '</small></span>'); };
  var talkRow = function (tk, extra) { return '<div class="jp-talk-entry">' + talkBtn(tk, extra) + (tk.video ? '<div class="jp-talk-entry__v">' + videoLink(tk.video) + '</div>' : '') + '</div>'; };
  var conceptBtn = function (c, extra) { return sel('c:' + c.id, '<span class="jp-dot" style="background:' + M.fam[c.family].color + '"></span><span><b>' + esc(t(c)) + '</b>' + (extra ? '<small>' + esc(extra) + '</small>' : '') + '</span>'); };
  var quote = function (text, url) { return '<blockquote class="jp-quote">' + esc(text).replace(/\n+/g, '<br><br>') + '</blockquote><p class="jp-cite">' + t(T.quoteFrom) + ' ' + link(url) + '</p>'; };
  var gap = function (text) { return '<p><span class="jp-gap">' + esc(text) + '</span></p>'; };
  function refItem(r) {
    return '<div class="jp-ref"><div class="jp-ref__t">' + link(r.url, r.title) + '</div>' + (r.video ? '<div class="jp-ref__v">' + videoLink(r.video) + '</div>' : '') + '<div class="jp-ref__m">' + esc(r.authors) + (r.year ? ' · ' + r.year : '') + ' ' + status(r.status) + '</div><p>' + esc(t(r)) + '</p>' + (r.note ? '<p class="jp-note">' + esc(r.note) + '</p>' : '') + '</div>';
  }

  function person(p) {
    var h = '<div class="jp-head">' + face(p, 132) + '<div><h2>' + esc(p.name) + '</h2><p class="jp-sub">' + esc(p.position || p.community) + '</p></div></div>';
    h += '<h3>' + t(T.bio) + '</h3>' + (p.bio ? quote(p.bio, p.devmtl) : gap(t(T.bioGap)) + '<p class="jp-cite">' + link(p.devmtl) + '</p>');
    h += '<h3>' + t(T.li) + ' ' + status(p.li.status) + '</h3>';
    if (!p.linkedin) h += '<p class="jp-muted">' + t(T.liNone) + '</p>';
    else {
      if (p.li.headline) h += '<p><b>' + esc(p.li.headline) + '</b>' + (p.li.role ? '<br>' + esc(p.li.role) : '') + '</p><p>' + esc(t(p.li)) + '</p><p class="jp-note">' + t(T.liOwn) + ' ' + esc(p.li.readAt) + '.</p>';
      else h += '<p class="jp-muted">' + t(T.liGap) + '</p>';
      h += '<p>' + link(p.linkedin) + '</p>';
    }
    h += '<p class="jp-note">' + t(T.photo) + '</p>';
    var ls = [];
    if (p.github) ls.push(link(p.github)); if (p.website) ls.push(link(p.website));
    if (ls.length) h += '<h3>' + t(T.links) + '</h3><p>' + ls.join('<br>') + '</p>';
    h += '<h3>' + t(T.orgs) + '</h3>' + (p.orgs.length ? p.orgs.map(function (x) { var o = M.org[x.o]; return sel('o:' + o.id, '<span class="jp-dot jp-dot--sq"></span><span><b>' + esc(o.name) + '</b><small>' + esc(x.role) + ' · ' + t(T.basis) + ' ' + esc(x.basis) + '</small></span>'); }).join('') : '<p class="jp-muted">' + t(T.orgNone) + '</p>');
    h += '<h3>' + t(p.talks.length > 1 ? T.talks : T.talk) + '</h3>' + p.talks.map(function (id) { return talkRow(M.talk[id]); }).join('');
    return h;
  }
  function talk(tk) {
    var h = '<p class="jp-kicker"><span class="jp-time">' + tk.time + '</span> ' + esc(M.trackLabel(tk, lang)) + (tk.keynote ? ' · Keynote' : '') + '</p><h2>' + esc(tk.title) + '</h2>';
    if (tk.video) h += '<p class="jp-vrow">' + videoLink(tk.video) + '</p>';
    h += '<h3>' + t(T.speakers) + '</h3>' + tk.speakers.map(function (s) { return personBtn(M.person[s]); }).join('');
    h += '<h3>' + t(T.abstract) + '</h3>' + (tk.description ? quote(tk.description, tk.url) : gap(t(T.absGap)) + '<p class="jp-cite">' + link(tk.url) + '</p>');
    h += '<h3>' + t(T.concepts) + '</h3>' + tk.links.map(function (l) { return conceptBtn(M.concept[l.c], (l.conf === 'EXTRACTED' ? t(T.extracted) : t(T.inferred)) + ' · ' + l.why); }).join('');
    var sim = D.similar.filter(function (s) { return s.a === tk.id || s.b === tk.id; });
    if (sim.length) h += '<h3>' + t(T.similar) + '</h3>' + sim.map(function (s) { return talkRow(M.talk[s.a === tk.id ? s.b : s.a], s.why); }).join('');
    return h;
  }
  function concept(c) {
    var f = M.fam[c.family], open = M.state.refsOpen.has(c.id);
    var h = '<p class="jp-kicker"><span class="jp-dot" style="background:' + f.color + '"></span> ' + esc(t(f)) + '</p><h2>' + esc(t(c)) + '</h2>';
    h += '<p><button class="jp-btn" data-act="refs" data-arg="' + c.id + '">' + t(open ? T.hideRefs : T.showRefs) + '</button></p>';
    h += '<h3>' + t(T.facts) + '</h3>' + c.facts.map(function (x) { return '<div class="jp-ref"><p>' + esc(lang === 'en' && x.en ? x.en : x.t) + '</p><div class="jp-ref__m">' + (x.url ? link(x.url, x.src) : esc(x.src)) + ' ' + status(x.status === 'fact' ? 'fact' : 'secondary') + '</div></div>'; }).join('');
    h += '<h3>' + t(T.founding) + '</h3>' + (c.founding.length ? c.founding.map(refItem).join('') : gap(t(T.none)));
    h += '<h3>' + t(T.studies) + '</h3>' + (c.studies.length ? c.studies.map(refItem).join('') : gap(t(T.none)));
    if (c.papers.length) h += '<h3>' + t(T.onTimeline) + '</h3>' + c.papers.map(function (p) { return paperBtn(p, p.links.filter(function (l) { return l.c === c.id; })[0]); }).join('');
    h += '<h3>' + t(T.talks) + '</h3>' + c.talks.map(function (x) { return talkRow(M.talk[x.t], (x.conf === 'EXTRACTED' ? t(T.extracted) : t(T.inferred)) + ' · ' + x.why); }).join('');
    return h;
  }
  var paperBtn = function (p, l) { return sel(p.sid, '<span class="jp-time">' + p.date.slice(0, 4) + '</span><span><b>' + esc(p.short) + '</b><small>' + esc(p.authors) + (l ? ' · ' + (l.conf === 'EXTRACTED' ? t(T.extracted) : t(T.inferred)) + ' · ' + esc(l.why) : '') + '</small></span>'); };
  function paper(p) {
    var h = '<p class="jp-kicker"><span class="jp-time">' + esc(M.dateLabel(p, lang)) + '</span> ' + esc(t(M.KIND[p.kind])) + (p.venue ? ' · ' + esc(p.venue) : '') + '</p><h2>' + esc(p.title) + '</h2><p class="jp-sub">' + esc(p.authors) + ' ' + status(p.status) + '</p>';
    h += '<p class="jp-lead">' + esc(t(p)) + '</p><p class="jp-note">' + t(T.dateNote) + (p.kind === 'preprint' && p.venue ? ' ' + t(T.preNote) + ' ' + esc(p.venue) + '.' : '') + '</p>' + (p.note ? '<p class="jp-note">' + esc(p.note) + '</p>' : '') + '<p>' + link(p.url) + (p.video ? '<br>' + videoLink(p.video) : '') + '</p>';
    h += '<h3>' + t(T.concepts) + '</h3>' + (p.links.length ? p.links.map(function (l) { return conceptBtn(M.concept[l.c], (l.conf === 'EXTRACTED' ? t(T.extracted) : t(T.inferred)) + ' · ' + l.why); }).join('') : '<p class="jp-muted">' + t(T.noConcept) + '</p>');
    return h;
  }
  function series() {
    var S = D.timeline.series, one = function (s, title) { return '<h3>' + title + '</h3><p>' + esc(s.what) + '</p><p class="jp-lead">' + esc(s.reading) + '</p><p class="jp-note">' + t(T.source) + ' : ' + link(s.url, s.source) + ' · ' + esc(s.fetched) + ' · cut-off ' + esc(s.cutoff) + '</p><p class="jp-note">' + esc(s.bias) + '</p>'; };
    return '<p class="jp-kicker">' + t(T.measured) + '</p><h2>' + t(T.seriesTitle) + '</h2>' + one(S.releases, t(T.sRel)) + one(S.horizon, t(T.sHor)) + '<h3>' + t(T.sCards) + '</h3><p>' + t(T.sCardsText) + '</p>';
  }
  function ref(r) {
    var c = M.concept[r.concept];
    return '<p class="jp-kicker">' + t(r.kind === 'founding' ? T.founding : T.studies) + '</p><h2>' + esc(r.title) + '</h2><p class="jp-sub">' + esc(r.authors) + (r.year ? ' · ' + r.year : '') + ' ' + status(r.status) + '</p><p class="jp-lead">' + esc(t(r)) + '</p>' +
      (r.note ? '<p class="jp-note">' + esc(r.note) + '</p>' : '') + '<p>' + link(r.url) + (r.video ? '<br>' + videoLink(r.video) : '') + '</p><h3>' + t(T.concept) + '</h3>' + conceptBtn(c, t(M.fam[c.family]));
  }
  function org(o) {
    var h = '<p class="jp-kicker">' + (o.kind === 'community' ? (lang === 'fr' ? 'Communauté' : 'Community') : (lang === 'fr' ? 'Entreprise' : 'Company')) + '</p><h2>' + esc(o.name) + '</h2><p class="jp-lead">' + esc(t(o)) + '</p>';
    h += '<p>' + (o.url ? link(o.url) : '<span class="jp-gap">' + (lang === 'fr' ? 'lien : not found' : 'link: not found') + '</span>') + '</p><p class="jp-note">' + t(T.source) + ' : ' + esc(o.source) + ' ' + status(o.status) + '</p>';
    h += '<h3>' + t(T.people) + '</h3>' + o.people.map(function (x) { return personBtn(M.person[x.p], x.role + ' · ' + t(T.basis) + ' ' + x.basis); }).join('');
    return h;
  }
  M.panel = function (id, l) {
    lang = l; var k = id.charAt(0), key = id.slice(id.indexOf(':') + 1);
    if (id.indexOf('tp:') === 0) return paper(M.paper[id.slice(3)]); if (id === 'l:tlchart') return series();
    if (k === 'p') return person(M.person[key]); if (k === 't') return talk(M.talk[key]); if (k === 'c') return concept(M.concept[key]);
    if (k === 'o') return org(M.org[key]); if (k === 'r' || k === 's') return ref(M.ref[id]);
    return '';
  };
  // Hover card on a face: the dev/mtl bio, next to the face, nothing else moves.
  M.popover = function (pid, l) {
    lang = l; var p = M.person[pid];
    return '<div class="jp-pop"><b>' + esc(p.name) + '</b><small>' + esc(p.position || p.community) + '</small>' +
      (p.bio ? '<blockquote class="jp-quote">' + esc(p.bio).replace(/\n+/g, '<br>') + '</blockquote>' : '<p><span class="jp-gap">' + esc(t(T.bioGap)) + '</span></p>') + '<em>' + t(T.more) + ' · dev-mtl.ca</em></div>';
  };
})();
