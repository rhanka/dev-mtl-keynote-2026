// "The day" slide: data model and canvas skins (what each object looks like in each view).
// Look: dev-mtl.ca (navy #01055e, orange #ff9b62, white, Inter). Talks use an inverted navy card.
(function () {
  'use strict';
  var D = window.JOURNEE_DATA;
  var C = { navy: '#01055e', navyDark: '#0b0d32', navyLight: '#2f338c', orange: '#ff9b62', orangeDark: '#e87432', ink: '#374151', muted: '#6b7280', line: '#e5e7eb', soft: '#f3f4f8', paper: '#ffffff' };
  var F = '"Inter Variable", Inter, system-ui, sans-serif';
  var font = function (w, px) { return w + ' ' + px + 'px ' + F; };

  // ---------- model ----------
  var M = { D: D, C: C, F: F, fam: {}, concept: {}, person: {}, talk: {}, org: {}, ref: {}, imgs: {} };
  D.families.forEach(function (f) { M.fam[f.id] = f; });
  D.concepts.forEach(function (c) { M.concept[c.id] = c; c.talks = []; });
  D.people.forEach(function (p) { M.person[p.id] = p; p.talks = []; p.orgs = []; });
  D.orgs.forEach(function (o) { M.org[o.id] = o; o.people = []; });
  D.talks.forEach(function (t) {
    M.talk[t.id] = t;
    t.speakers.forEach(function (s) { M.person[s].talks.push(t.id); });
    t.links.forEach(function (l) { M.concept[l.c].talks.push({ t: t.id, conf: l.conf, score: l.score, why: l.why }); });
    // Primary concept: strongest link (first one on ties).
    t.primary = t.links.slice().sort(function (a, b) { return b.score - a.score; })[0].c;
  });
  D.ties.forEach(function (x) { if (M.org[x.o]) { M.person[x.p].orgs.push(x); M.org[x.o].people.push(x); } });
  D.concepts.forEach(function (c) {
    c.founding.forEach(function (r, i) { r.id = 'r:' + c.id + ':' + i; r.concept = c.id; r.kind = 'founding'; M.ref[r.id] = r; });
    c.studies.forEach(function (r, i) { r.id = 's:' + c.id + ':' + i; r.concept = c.id; r.kind = 'study'; M.ref[r.id] = r; });
  });
  // Timeline papers (a selection of dated key texts) and their mapping to concepts.
  M.paper = {};
  D.concepts.forEach(function (c) { c.papers = []; });
  var MONTHS = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], fr: ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juill.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'] };
  M.dateLabel = function (p, lang) { var a = p.date.split('-'); if (a.length === 1) return a[0]; var m = MONTHS[lang][Number(a[1]) - 1]; return a.length === 2 ? m + ' ' + a[0] : Number(a[2]) + ' ' + m + ' ' + a[0]; };
  // Fractional year of a date string (a bare year sits mid-year, a bare month mid-month).
  M.yearOf = function (d) { var a = String(d).split('-'), y = Number(a[0]); if (a.length === 1) return y + 0.5; var m = Number(a[1]) - 1; return y + (m + (a.length === 2 ? 0.5 : (Number(a[2]) - 1) / 30.5)) / 12; };
  // Two time scales with a visible break at 2022.
  M.TL = { x0: 70, x1: 1000, x2: 1040, x3: 1850, y: 600, from: 1994, brk: 2022, to: 2027 };
  M.tx = function (yr) { var T = M.TL; return yr < T.brk ? T.x0 + (yr - T.from) / (T.brk - T.from) * (T.x1 - T.x0) : T.x2 + (yr - T.brk) / (T.to - T.brk) * (T.x3 - T.x2); };
  D.timeline.papers.forEach(function (p) {
    p.sid = 'tp:' + p.id; M.paper[p.id] = p; p.x = M.tx(M.yearOf(p.date));
    p.links = p.concepts.map(function (c) { return { c: c[0], conf: c[1], why: c[2] }; });
    p.links.forEach(function (l) { M.concept[l.c].papers.push(p); });
  });
  M.noOrg = D.people.filter(function (p) { return !p.orgs.length; });
  M.times = ['08:30', '10:00', '11:00', '13:15', '14:15', '15:15', '16:15'];

  M.preload = function () {
    return Promise.all(D.people.map(function (p) {
      return new Promise(function (res) { var im = new Image(); im.onload = function () { M.imgs[p.id] = im; res(); }; im.onerror = function () { res(); }; im.src = p.photo; });
    }).concat(document.fonts && document.fonts.load ? [document.fonts.load(font(700, 20)), document.fonts.load(font(500, 20))] : []));
  };

  // ---------- text helpers ----------
  function wrap(g, text, maxW, maxLines) {
    var words = String(text || '').replace(/\s+/g, ' ').trim().split(' '), lines = [], cur = '';
    for (var i = 0; i < words.length; i++) {
      var tryL = cur ? cur + ' ' + words[i] : words[i];
      if (g.measureText(tryL).width <= maxW || !cur) cur = tryL;
      else { lines.push(cur); cur = words[i]; if (lines.length === maxLines) break; }
    }
    if (lines.length < maxLines && cur) lines.push(cur);
    else if (lines.length === maxLines && i < words.length) {
      var l = lines[maxLines - 1];
      while (l.length > 1 && g.measureText(l + '…').width > maxW) l = l.slice(0, -1);
      lines[maxLines - 1] = l.replace(/[\s,;:.]+$/, '') + '…';
    }
    return lines;
  }
  function para(g, text, x, y, maxW, lh, maxLines) { var ls = wrap(g, text, maxW, maxLines); ls.forEach(function (l, i) { g.fillText(l, x, y + i * lh); }); return y + ls.length * lh; }
  function one(g, text, maxW) { var s = String(text || ''); if (g.measureText(s).width <= maxW) return s; while (s.length > 1 && g.measureText(s + '…').width > maxW) s = s.slice(0, -1); return s.replace(/\s+$/, '') + '…'; }
  function rrect(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function card(g, w, h, r, fill, stroke) { rrect(g, 1, 1, w - 2, h - 2, r); g.fillStyle = fill; g.fill(); if (stroke) { g.lineWidth = 1.5; g.strokeStyle = stroke; g.stroke(); } }
  function chip(g, text, x, y, o) {
    g.font = font(650, o.px || 13); var tw = g.measureText(text).width, h = (o.px || 13) + 10, w = tw + 18;
    rrect(g, x, y, w, h, h / 2); if (o.fill) { g.fillStyle = o.fill; g.fill(); } if (o.stroke) { g.lineWidth = 1.5; g.strokeStyle = o.stroke; g.stroke(); }
    g.fillStyle = o.color || C.navy; g.textBaseline = 'middle'; g.fillText(text, x + 9, y + h / 2 + 0.5); g.textBaseline = 'alphabetic';
    return w;
  }
  // Orange counter shown on a folded node.
  function badge(g, x, y, text) { g.fillStyle = C.orange; g.beginPath(); g.arc(x, y, 14, 0, 6.2832); g.fill(); g.fillStyle = C.navyDark; g.font = font(750, 14); g.textAlign = 'center'; g.fillText(text, x, y + 5); g.textAlign = 'left'; }
  var STATUS = { verified: ['#15803d', { en: 'verified', fr: 'vérifié' }], secondary: ['#b45309', { en: 'secondary', fr: 'secondaire' }], 'not found': ['#b91c1c', { en: 'not found', fr: 'not found' }], read: ['#15803d', { en: 'read', fr: 'lu' }], 'not covered': ['#6b7280', { en: 'not covered', fr: 'not covered' }], fact: ['#15803d', { en: 'fact', fr: 'fait' }] };
  M.STATUS = STATUS;
  var L = function (lang, o) { return o[lang] != null ? o[lang] : o.en; };
  M.L = L;
  M.trackLabel = function (t, lang) { return L(lang, D.tracks[t.track]); };
  M.short = function (t, lang) { return lang === 'fr' ? t.short_fr : t.short_en; };
  M.quoteTrim = function (s, n) { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, '') + ' […]' : s; };

  // ---------- skins ----------
  var skins = {};
  // Concept card (scattered opening) and pill (graph, article grids).
  skins.c = function (id, key, lang) {
    var c = M.concept[id], f = M.fam[c.family], nt = c.talks.length, nr = c.founding.length + c.studies.length;
    if (key === 'pill' || key === 'pillF') return { w: 250, h: 70, draw: function (g, w, h) {
      card(g, w, h, 14, C.paper, '#c9cce6'); g.save(); rrect(g, 1, 1, w - 2, h - 2, 14); g.clip(); g.fillStyle = f.color; g.fillRect(0, 0, 10, h); g.restore();
      g.fillStyle = C.navy; g.font = font(700, 20); var ls = wrap(g, L(lang, c), w - 36, 2); var y0 = h / 2 - (ls.length - 1) * 12 + 7; ls.forEach(function (l, i) { g.fillText(l, 22, y0 + i * 24); });
      if (key === 'pillF') badge(g, w - 22, 20, '+' + c.talks.filter(function (x) { return M.talk[x.t].primary === c.id; }).length);
    } };
    return { w: 420, h: 216, draw: function (g, w, h) {
      card(g, w, h, 20, C.paper, '#c9cce6'); g.save(); rrect(g, 1, 1, w - 2, h - 2, 20); g.clip(); g.fillStyle = f.color; g.fillRect(0, 0, 14, h); g.restore();
      g.fillStyle = f.color; g.beginPath(); g.arc(44, 40, 7, 0, 6.2832); g.fill();
      g.fillStyle = C.muted; g.font = font(600, 15); g.fillText(one(g, L(lang, f).toUpperCase(), w - 90), 60, 45);
      g.fillStyle = C.navy; g.font = font(750, 34);
      if (wrap(g, L(lang, c), w - 64, 3).length > 2) { g.font = font(750, 27); para(g, L(lang, c), 36, 92, w - 64, 32, 3); } else para(g, L(lang, c), 36, 100, w - 64, 40, 2);
      g.fillStyle = C.ink; g.font = font(500, 17);
      g.fillText(nt + (lang === 'fr' ? (nt > 1 ? ' interventions' : ' intervention') : (nt > 1 ? ' talks' : ' talk')) + '  ·  ' + nr + (lang === 'fr' ? ' références' : ' references'), 36, h - 26);
    } };
  };
  // Founding article / field study row.
  function refSkin(id, key, lang) {
    var r = M.ref[id], st = STATUS[r.status] || STATUS.secondary, f = M.fam[M.concept[r.concept].family];
    return { w: 440, h: 54, draw: function (g, w, h) {
      card(g, w, h, 10, r.kind === 'founding' ? C.paper : '#fff8f3', r.kind === 'founding' ? '#c9cce6' : '#f6c9a8');
      g.fillStyle = st[0]; g.beginPath(); g.arc(18, h / 2, 6, 0, 6.2832); g.fill();
      g.fillStyle = C.navy; g.font = font(650, 16); g.fillText(one(g, r.title, w - 48), 34, 23);
      g.fillStyle = C.muted; g.font = font(500, 13); g.fillText(one(g, r.authors + (r.year ? ' · ' + r.year : '') + ' · ' + L(lang, st[1]), w - 48), 34, 42);
      g.fillStyle = f.color; g.fillRect(w - 6, 10, 3, h - 20);
    } };
  }
  skins.r = refSkin; skins.s = refSkin;
  // Face: circular photo, as on the site's speaker grid.
  skins.p = function (id) {
    return { w: 240, h: 240, draw: function (g, w, h) {
      g.save(); g.beginPath(); g.arc(w / 2, h / 2, w / 2 - 1, 0, 6.2832); g.clip();
      var im = M.imgs[id];
      if (im) g.drawImage(im, 0, 0, w, h); else { g.fillStyle = C.soft; g.fillRect(0, 0, w, h); g.fillStyle = C.navy; g.font = font(700, 80); g.textAlign = 'center'; g.fillText(M.person[id].name.charAt(0), w / 2, h / 2 + 28); }
      g.restore();
    } };
  };
  // Caption next to / under a face.
  skins.pc = function (id, key, lang) {
    var p = M.person[id];
    if (key === 'name') return { w: 250, h: 84, draw: function (g, w) {
      g.textAlign = 'center'; g.fillStyle = C.ink; g.font = font(600, 22);
      var ls = wrap(g, p.name, w - 8, 2); ls.forEach(function (l, i) { g.fillText(l, w / 2, 28 + i * 28); });
    } };
    if (key === 'tag') return { w: 190, h: 30, draw: function (g, w) {
      g.textAlign = 'center'; g.font = font(650, 16); var s = one(g, p.name, w - 14), tw = g.measureText(s).width;
      rrect(g, w / 2 - tw / 2 - 7, 3, tw + 14, 24, 6); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fill();
      g.fillStyle = C.ink; g.fillText(s, w / 2, 21);
    } };
    var isLi = key === 'li';
    return { w: 336, h: 152, draw: function (g, w, h) {
      g.fillStyle = C.navy; g.font = font(700, 19); g.fillText(one(g, p.name, w - 4), 0, 20);
      if (!isLi) {
        g.fillStyle = C.muted; g.font = font(500, 13.5); g.fillText(one(g, p.position || (p.community ? p.community : ''), w - 4), 0, 40);
        if (p.bio) { g.fillStyle = C.ink; g.font = 'italic ' + font(400, 14.5); para(g, '« ' + p.bio + ' »', 0, 62, w - 6, 19, 5); }
        else { chip(g, lang === 'fr' ? 'bio non publiée sur dev-mtl.ca' : 'bio not published on dev-mtl.ca', 0, 56, { stroke: '#d1d5db', color: C.muted }); }
      } else {
        var st = STATUS[p.li.status] || STATUS['not covered'];
        var x = chip(g, 'LinkedIn · ' + L(lang, st[1]), 0, 28, { stroke: st[0], color: st[0], px: 12 });
        if (!p.linkedin) chip(g, lang === 'fr' ? 'pas de lien publié' : 'no link published', x + 8, 28, { stroke: '#d1d5db', color: C.muted, px: 12 });
        if (p.li.headline) { g.fillStyle = C.ink; g.font = font(600, 14); var y = para(g, p.li.headline, 0, 70, w - 6, 18, 2); g.font = font(400, 13.5); g.fillStyle = C.muted; para(g, L(lang, p.li), 0, y + 2, w - 6, 17, 3); }
        else { g.fillStyle = C.muted; g.font = font(400, 14); para(g, p.linkedin ? (lang === 'fr' ? 'Profil lié ; résumé non relevé. Photo : dev/mtl.' : 'Profile linked; summary not collected. Photo: dev/mtl.') : (lang === 'fr' ? 'Aucun profil LinkedIn publié sur dev-mtl.ca. Photo : dev/mtl.' : 'No LinkedIn profile published on dev-mtl.ca. Photo: dev/mtl.'), 0, 72, w - 6, 19, 3); }
      }
    } };
  };
  // Talk: inverted navy card with room for the speakers' faces on the left.
  skins.t = function (id, key, lang) {
    var t = M.talk[id], n = t.speakers.length, names = t.speakers.map(function (s) { return M.person[s].name; }).join(' · ');
    var meta = t.time + '  ·  ' + M.trackLabel(t, lang);
    if (key === 'node' || key === 'nodeF') return { w: 220, h: 64, draw: function (g, w, h) {
      card(g, w, h, 12, C.navy); g.fillStyle = C.orange; g.font = font(700, 13); g.fillText(t.time + (t.keynote ? '  KEYNOTE' : ''), 14, 20);
      g.fillStyle = '#fff'; g.font = font(650, 16); var ls = wrap(g, M.short(t, lang), w - 26, 2); ls.forEach(function (l, i) { g.fillText(l, 14, 39 + i * 18); });
      if (key === 'nodeF') badge(g, w - 20, 18, '+' + n);
    } };
    if (key === 'slot' || key === 'wide') { var W2 = key === 'wide' ? 1716 : 560; return { w: W2, h: 104, draw: function (g, w, h) {
      card(g, w, h, 16, t.keynote ? C.navyDark : C.navy);
      var x = n > 1 ? 150 : 104;
      g.fillStyle = C.orange; g.font = font(700, 15); g.fillText(t.keynote ? 'KEYNOTE  ·  ' + meta : (lang === 'fr' ? 'Track ' : 'Track ') + t.track, x, 26);
      g.fillStyle = '#fff'; g.font = font(700, key === 'wide' ? 28 : 23); var ls = wrap(g, key === 'wide' ? t.title : M.short(t, lang), w - x - 20, key === 'wide' ? 1 : 2);
      ls.forEach(function (l, i) { g.fillText(l, x, (key === 'wide' ? 60 : 53) + i * 27); });
      if (ls.length < 2) { g.fillStyle = '#c7cbf5'; g.font = font(500, 15.5); g.fillText(one(g, names, w - x - 20), x, 86); }
    } }; }
    return { w: 446, h: 152, draw: function (g, w, h) {
      card(g, w, h, 18, t.keynote ? C.navyDark : C.navy);
      var x = n > 1 ? 162 : 116;
      var cw = chip(g, t.time, x, 16, { fill: C.orange, color: C.navyDark, px: 13 });
      g.fillStyle = '#c7cbf5'; g.font = font(600, 13); g.fillText((t.keynote ? 'KEYNOTE · ' : '') + M.trackLabel(t, lang), x + cw + 10, 32);
      g.fillStyle = '#fff'; g.font = font(700, 19); var y = para(g, t.title, x, 66, w - x - 18, 23, 3);
      g.fillStyle = '#c7cbf5'; g.font = font(500, 14); g.fillText(one(g, names, w - x - 18), x, Math.min(h - 14, y + 4));
    } };
  };
  // Company / community card.
  skins.o = function (id, key, lang) {
    var o = M.org[id], host = o.url ? o.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/.*$/, '') : '';
    if (key === 'node') return { w: 200, h: 46, draw: function (g, w, h) {
      card(g, w, h, 23, '#fff8f3', C.orange); g.fillStyle = C.navyDark; g.font = font(650, 16); g.textAlign = 'center'; g.fillText(one(g, o.name, w - 24), w / 2, 29);
    } };
    return { w: 296, h: 196, draw: function (g, w, h) {
      card(g, w, h, 16, C.paper, '#c9cce6');
      chip(g, (o.kind === 'community' ? (lang === 'fr' ? 'COMMUNAUTÉ' : 'COMMUNITY') : (lang === 'fr' ? 'ENTREPRISE' : 'COMPANY')), 16, 14, { stroke: o.kind === 'community' ? C.navyLight : C.orangeDark, color: o.kind === 'community' ? C.navyLight : C.orangeDark, px: 11 });
      g.fillStyle = C.navy; g.font = font(700, 21); g.fillText(one(g, o.name, w - 32), 16, 64);
      g.fillStyle = C.ink; g.font = font(400, 13.5); var y = para(g, L(lang, o), 16, 86, w - 30, 17, 3);
      var faces = o.people.filter(function (x) { return M.person[x.p].orgs[0].o === o.id; }).length, tw = w - 36 - faces * 56;
      g.fillStyle = C.navy; g.font = font(600, 13); g.fillText(one(g, o.people.map(function (x) { return M.person[x.p].name; }).join(' · '), tw), 16, h - 36);
      g.fillStyle = o.url ? C.navyLight : C.muted; g.font = font(600, 12.5); g.fillText(one(g, host || (lang === 'fr' ? 'lien : not found' : 'link: not found'), tw), 16, h - 16);
    } };
  };
  // Timeline paper card and its tick on the axis.
  var KIND = { book: { en: 'book', fr: 'livre' }, journal: { en: 'journal', fr: 'revue' }, conference: { en: 'conference', fr: 'conférence' }, preprint: { en: 'preprint', fr: 'prépublication' }, post: { en: 'post', fr: 'billet' } };
  M.KIND = KIND;
  skins.tp = function (id, key, lang) {
    var p = M.paper[id], f = p.links.length ? M.fam[M.concept[p.links[0].c].family] : null;
    return { w: 226, h: 72, draw: function (g, w, h) {
      card(g, w, h, 10, C.paper, '#c9cce6'); g.save(); rrect(g, 1, 1, w - 2, h - 2, 10); g.clip(); g.fillStyle = f ? f.color : '#9ca3af'; g.fillRect(0, 0, 7, h); g.restore();
      g.fillStyle = C.orangeDark; g.font = font(750, 14.5); var d = M.dateLabel(p, lang); g.fillText(d, 16, 21);
      g.fillStyle = C.muted; g.font = font(500, 12); g.fillText(one(g, L(lang, KIND[p.kind]) + (p.status !== 'verified' ? ' · ' + L(lang, STATUS[p.status][1]) : ''), w - 30 - g.measureText(d).width * 1.25), 24 + g.measureText(d).width * 1.22, 21);
      g.fillStyle = C.navy; g.font = font(700, 15.5); var ls = wrap(g, p.short, w - 28, 2); ls.forEach(function (l, i) { g.fillText(l, 16, 42 + i * 19); });
    } };
  };
  skins.tk = function () { return { w: 16, h: 16, draw: function (g) { g.fillStyle = C.orangeDark; g.beginPath(); g.arc(8, 8, 6, 0, 6.2832); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(8, 8, 2.4, 0, 6.2832); g.fill(); } }; };
  // The axis and the two measured series under it (Epoch releases per year, METR time horizon).
  function chartSkin(lang) {
    var T = M.TL, S = D.timeline.series, fr = lang === 'fr';
    return { w: 1840, h: 450, draw: function (g, w, h) {
      var X = function (yr) { return M.tx(yr) - 40; }, AY = 10, BASE = 400;
      // last twelve months band
      var b0 = X(M.yearOf('2025-11-21')), b1 = X(M.yearOf('2026-11-21'));
      g.fillStyle = 'rgba(255,155,98,0.14)'; g.fillRect(b0, AY, b1 - b0, BASE - AY);
      // bars: notable models per calendar year
      var per = S.releases.perYear, K = 2.05;
      Object.keys(per).forEach(function (y) { var yr = Number(y), x0 = X(yr) + (yr < T.brk ? 2 : 6), x1 = X(yr + 1) - (yr < T.brk ? 2 : 6), v = per[y]; g.fillStyle = yr === 2026 ? '#dfe1f3' : '#c3c7ea'; g.fillRect(x0, BASE - v * K, x1 - x0, v * K);
        if (yr >= T.brk) { g.fillStyle = C.navy; g.font = font(700, 17); g.textAlign = 'center'; g.fillText(v + (yr === 2026 ? '*' : ''), (x0 + x1) / 2, BASE - 8); g.textAlign = 'left'; } });
      // axis with a visible scale break
      g.strokeStyle = C.navyDark; g.lineWidth = 3.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(T.x0 - 40, AY); g.lineTo(T.x1 - 40, AY); g.stroke(); g.beginPath(); g.moveTo(T.x2 - 40, AY); g.lineTo(T.x3 - 40, AY); g.stroke();
      g.strokeStyle = C.orangeDark; g.lineWidth = 3; g.beginPath(); var zx = T.x1 - 40; g.moveTo(zx + 4, AY + 12); g.lineTo(zx + 14, AY - 12); g.moveTo(zx + 26, AY + 12); g.lineTo(zx + 36, AY - 12); g.stroke();
      g.fillStyle = C.orangeDark; g.font = font(700, 13); g.textAlign = 'center'; g.fillText((fr ? 'échelle ×' : 'scale ×') + ((T.x3 - T.x2) / (T.to - T.brk) / ((T.x1 - T.x0) / (T.brk - T.from))).toFixed(1).replace('.', fr ? ',' : '.'), zx + 20, AY + 58);
      g.fillStyle = C.navy; g.font = font(700, 18);
      [1994, 1998, 2002, 2006, 2010, 2014, 2018, 2022, 2023, 2024, 2025, 2026].forEach(function (yr) { var x = yr === 2022 ? T.x2 - 40 : X(yr); g.fillRect(x - 1.5, AY, 3, 12); g.textAlign = yr === 2022 ? 'left' : 'center'; g.fillText(String(yr), yr === 2022 ? x + 4 : x, AY + 34); });
      g.textAlign = 'left'; g.fillStyle = C.orangeDark; g.font = font(650, 13); g.textAlign = 'center'; g.fillText(fr ? '12 derniers mois' : 'last 12 months', (b0 + b1) / 2, AY + 58); g.textAlign = 'left';
      // METR time horizon, log scale (0.1 min .. 2000 min)
      var LY = function (v) { return BASE - (Math.log10(v) + 1) / (Math.log10(2000) + 1) * 330; }, pts = S.horizon.points;
      g.strokeStyle = '#eceef6'; g.lineWidth = 1; g.fillStyle = C.orangeDark; g.font = font(600, 13); g.textAlign = 'right';
      [[1, '1 min'], [10, '10 min'], [60, '1 h'], [600, '10 h']].forEach(function (t) { var y = LY(t[0]); g.fillText(t[1], w - 4, y + 4); });
      g.textAlign = 'left'; g.strokeStyle = C.orangeDark; g.lineWidth = 3.4; g.lineJoin = 'round'; g.beginPath();
      pts.forEach(function (p, i) { var x = X(M.yearOf(p[0])), y = LY(p[1]); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
      pts.forEach(function (p) { var x = X(M.yearOf(p[0])), y = LY(p[1]); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 5.5, 0, 6.2832); g.fill(); g.strokeStyle = C.orangeDark; g.lineWidth = 2.5; g.stroke(); });
      var hm = function (v) { return v < 60 ? (v < 10 ? String(v).replace('.', fr ? ',' : '.') : Math.round(v)) + ' min' : (v / 60).toFixed(v < 600 ? 1 : 0).replace('.', fr ? ',' : '.') + ' h'; };
      g.font = font(650, 14); g.fillStyle = C.navyDark;
      [[3, -8, -12, 'right'], [8, -10, -4, 'right'], [11, -10, -6, 'right'], [13, -10, -8, 'right'], [16, -12, -4, 'right']].forEach(function (a) { var p = pts[a[0]], x = X(M.yearOf(p[0])), y = LY(p[1]); g.textAlign = a[3]; g.fillText(p[2] + ' · ' + hm(p[1]), x + a[1], y + a[2]); });
      // doubling time per twelve-month window
      g.textAlign = 'center'; g.font = font(700, 15);
      S.horizon.doublingDays.forEach(function (d) { var xa = X(M.yearOf(d.from)), xb = X(M.yearOf(d.partial ? '2026-11-21' : d.to)); g.strokeStyle = C.orangeDark; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xa + 4, BASE + 14); g.lineTo(xb - 4, BASE + 14); g.moveTo(xa + 4, BASE + 8); g.lineTo(xa + 4, BASE + 20); g.moveTo(xb - 4, BASE + 8); g.lineTo(xb - 4, BASE + 20); g.stroke();
        g.fillStyle = C.orangeDark; g.fillText((fr ? 'double en ' : 'doubles in ') + d.days + (fr ? ' j' : ' d') + (d.partial ? ' **' : ''), (xa + xb) / 2, BASE + 38); });
      // reading and what is counted
      g.textAlign = 'left'; g.fillStyle = C.navy; g.font = font(750, 25);
      g.fillText(fr ? 'Sorties de modèles : ~110 par an depuis 2023, pas d\'accélération.' : 'Model releases: about 110 a year since 2023, no acceleration.', 30, 104);
      g.fillStyle = C.orangeDark; g.fillText(fr ? 'Horizon de tâche : il double en 218, 150, puis 114 jours.' : 'Task horizon: it doubles in 218, then 150, then 114 days.', 30, 140);
      g.fillStyle = C.ink; g.font = font(500, 14.5);
      var lines = fr ? ['Barres : modèles « notables » publiés par an (Epoch AI, CSV du 21 nov. 2026).', '* 2026 : jusqu\'au 10 nov., sous-compté (ajouts tardifs). 12 mois au 21 nov. : 93, 110, 104, 110, 118.', 'Courbe : horizon de tâche à 50 % du meilleur modèle public (METR TH1.1), échelle log,', 'fichier arrêté au 7 avr. 2026. ** 4,5 mois seulement, au-dessus de 16 h (limite que METR', 'juge fragile) ; chiffre METR sur la suite combinée : 3,6 mois. Cartes : une sélection, pas une mesure.']
        : ['Bars: "notable" AI models published per year (Epoch AI, CSV of 21 Nov 2026).', '* 2026: to 10 Nov, undercounted (late additions). 12 months to 21 Nov: 93, 110, 104, 110, 118.', 'Line: 50% task time horizon of the best public model (METR TH1.1), log scale,', 'file ending 7 Apr 2026. ** 4.5 months only, above 16 h (the limit METR treats as fragile);', "METR's figure on its combined suite: 3.6 months. Cards: a selection, not a measurement."];
      lines.forEach(function (l, i) { g.fillText(l, 30, 172 + i * 20); });
    } };
  }
  // Labels (agenda times, track headers, breaks, notes).
  M.labels = {};
  D.breaks.forEach(function (b) { M.labels['l:break:' + b.time] = { kind: 'break', b: b }; });
  M.times.forEach(function (tm) { M.labels['l:time:' + tm] = { kind: 'time', text: tm }; });
  [1, 2, 3].forEach(function (n) { M.labels['l:track:' + n] = { kind: 'track', n: n }; });
  M.labels['l:noorg'] = { kind: 'note', en: 'No organisation stated on dev-mtl.ca', fr: 'Aucune organisation indiquée sur dev-mtl.ca' };
  M.labels['l:founding'] = { kind: 'title', en: 'Founding articles, by concept', fr: 'Articles fondateurs, par concept' };
  M.labels['l:studies'] = { kind: 'title', en: 'Application studies and field reports, by concept', fr: 'Études d\'application et retours de terrain, par concept' };
  M.labels['l:tlchart'] = { kind: 'chart' };
  skins.l = function (id, key, lang, full) {
    var d = M.labels[full];
    if (d.kind === 'chart') return chartSkin(lang);
    if (d.kind === 'time') return { w: 120, h: 50, draw: function (g, w) { g.fillStyle = C.navy; g.font = font(750, 30); g.textAlign = 'right'; g.fillText(d.text, w - 4, 36); } };
    if (d.kind === 'track') return { w: 560, h: 40, draw: function (g, w) { g.fillStyle = C.orangeDark; g.font = font(700, 20); g.textAlign = 'center'; g.fillText(L(lang, D.tracks[d.n]).toUpperCase(), w / 2, 28); } };
    // Break line: compact (18 px) to fit the channel between the packed agenda rows (layouts.js agenda()).
    if (d.kind === 'break') return { w: 1716, h: 18, draw: function (g, w, h) {
      g.strokeStyle = '#d6d9ec'; g.lineWidth = 1.5; g.setLineDash([6, 6]); g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke(); g.setLineDash([]);
      g.font = font(600, 13); var s = d.b.time + '  ' + L(lang, d.b), tw = g.measureText(s).width; g.fillStyle = '#fff'; g.fillRect(w / 2 - tw / 2 - 12, 0, tw + 24, h);
      g.fillStyle = C.muted; g.textAlign = 'center'; g.fillText(s, w / 2, 13);
    } };
    if (d.kind === 'title') return { w: 900, h: 34, draw: function (g) { g.fillStyle = C.muted; g.font = font(600, 18); g.fillText(L(lang, d), 0, 24); } };
    return { w: 296, h: 60, draw: function (g, w) { g.fillStyle = C.muted; g.font = font(600, 15); g.textAlign = 'center'; var ls = wrap(g, L(lang, d), w - 10, 2); ls.forEach(function (l, i) { g.fillText(l, w / 2, 20 + i * 20); }); } };
  };

  M.skin = function (spriteId, key, lang) {
    var i = spriteId.indexOf(':'), kind = spriteId.slice(0, i), id = spriteId.slice(i + 1);
    if (kind === 'r' || kind === 's') return skins[kind](spriteId, key, lang);
    if (kind === 'tk') return skins.tk();
    return skins[kind](id, key, lang, spriteId);
  };
  M.wrap = wrap;
  window.Journee = M;
})();
