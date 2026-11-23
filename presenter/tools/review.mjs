// Review sheet for the speaker:  node presenter/tools/review.mjs  → presenter/script-a-valider.md (French)
// Per chapter: duration at the script's pace, the French text, what to confirm; totals per slide; the bio periods
// against the three animations of the bio slide (slides/bio/data/story.json); the 11-minute version (script-11min.json); the English text at the end.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const P = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), T = createRequire(import.meta.url)(path.join(P, 'src/timing.js'));
const S = JSON.parse(fs.readFileSync(path.join(P, 'script.json'), 'utf8')), S11 = JSON.parse(fs.readFileSync(path.join(P, 'script-11min.json'), 'utf8'));
const mmss = (s) => Math.floor(Math.round(s) / 60) + ':' + String(Math.round(s) % 60).padStart(2, '0'), words = (c, l) => T.sentences(c, l).reduce((a, s) => a + T.words(s), 0);
const NAMES = { ouverture: 'Ouverture', bio: 'Ma bio', usine: 'Usine 2022 → 2027', connaissance: 'Ingénierie de la connaissance', decision: 'Savoir décider', delegation: 'Déléguer, gérer son usine', journee: 'La journée' };
const slides = [...new Set(S.chapters.map((c) => c.id.split('/')[0]))], dur = (c, l) => T.chapter(c, l).dur, sum = (list, l) => list.reduce((a, c) => a + dur(c, l), 0);
const of = (sc, s) => sc.chapters.filter((c) => c.id.startsWith(s + '/'));
const d140 = (c) => T.chapter(c, 'fr', { wpm: 140 }).dur, sum140 = (list) => list.reduce((a, c) => a + d140(c), 0);
let STORY = null; try { STORY = JSON.parse(fs.readFileSync(path.join(P, '../slides/bio/data/story.json'), 'utf8')); } catch (e) { /* bio table falls back to the script's `sync` */ }
const ANIM = { tower: 'animation 1, « La tour »', walk: 'animation 2, « La route »', ledger: 'animation 3, « Le registre »' };
// seconds of narration a bio period needs once the slide is playing (the first period starts on its `play` cue)
const playAt = (c, tl) => { const q = (c.cues || []).find((x) => x.send && x.send.type === 'play'), m = q && /^s(\d+)/.exec(String(q.at)); return m && tl.segs[+m[1]] ? tl.segs[+m[1]].s : 0; };
const need = (c, wpm) => { const tl = T.chapter(c, 'fr', { wpm }); return tl.narr - playAt(c, tl); };
const o = [];
o.push('# Script de la keynote : version 25 minutes, à valider', '', 'Brouillon du 22 novembre 2026, généré depuis `presenter/script.json` par `node presenter/tools/review.mjs`. Statut : non validé par l\'orateur.', '',
  'Durées calculées à ' + T.WPM.fr + ' mots par minute en français (' + T.WPM.en + ' en anglais ; la colonne « FR à 140 » donne le même texte français dit à 140 mots par minute), avec ' + T.GAP + ' s de silence entre deux phrases, ' + T.LEAD + ' s avant la première et ' + T.TAIL + ' s après la dernière de chaque chapitre. Elles seront remplacées par les durées réelles dès qu\'un enregistrement existe.', '',
  'Pour corriger : modifier `fr` et `en` dans `presenter/script.json` (même nombre de phrases dans les deux langues), puis relancer `build.mjs` et `review.mjs`.', '', '## Totaux', '', '| Slide | Chapitres | Français (130) | FR à 140 | Mots | Anglais | Version 11 min (FR) |', '|---|---|---|---|---|---|---|');
let tf = 0, te = 0, tw = 0, t11 = 0, t140 = 0;
for (const s of slides) { const l = of(S, s), f = sum(l, 'fr'), e = sum(l, 'en'), w = l.reduce((a, c) => a + words(c, 'fr'), 0), k = sum(of(S11, s), 'fr'); tf += f; te += e; tw += w; t11 += k; t140 += sum140(l); o.push('| ' + NAMES[s] + ' | ' + l.length + ' | ' + mmss(f) + ' | ' + mmss(sum140(l)) + ' | ' + w + ' | ' + mmss(e) + ' | ' + mmss(k) + ' |'); }
o.push('| **Total** | ' + S.chapters.length + ' | **' + mmss(tf) + '** | **' + mmss(t140) + '** | ' + tw + ' | ' + mmss(te) + ' | ' + mmss(t11) + ' |', '',
  'À ajouter aux deux totaux français : environ 5 s de transitions entre slides (le total de `build.mjs` les inclut). ', '', 'Créneau : ' + S.budget.talkMin + ' min + ' + S.budget.qaMin + ' min de questions. Marge sur ' + S.budget.talkMin + ' min : ' + mmss(S.budget.talkMin * 60 - tf) + ' (transitions entre slides, rires, respiration).', '',
  'Chapitres marqués « coupe » : retirés si l\'on veut gagner ' + mmss(sum(S.chapters.filter((c) => c.short === false), 'fr')) + ' sur la version longue.', '',
  'Version 11 minutes : conservée telle quelle dans `presenter/script-11min.json` ; pour la jouer : `node presenter/tools/build.mjs --script presenter/script-11min.json`.', '');
for (const s of slides) {
  const l = of(S, s); o.push('## ' + NAMES[s] + ' · ' + mmss(sum(l, 'fr')), '');
  if (s === 'bio') {
    o.push('Le slide joue seul, et son texte est plus long que ses animations : l\'autopilote fige l\'image à la fin de chaque période, le temps que la phrase se termine, puis relâche. Le script lance l\'animation 2 (« La route », 75 s). Durées mesurées des trois animations jouées seules (communiquées le 22 novembre) : 60,0 s, 76,8 s et 45,1 s.', '',
      'Secondes nécessaires par période, pour dire le texte ci-dessous (à 130 mots par minute, et à 140), face à la durée de la période dans chacune des trois animations. La couverture du livre arrive du slide d\'ouverture ; la bio démarre sur sa première phrase.', '',
      '| Période | Texte à 130 | Texte à 140 | ' + (STORY ? STORY.anims.map((a) => ANIM[a.id] || a.id).join(' | ') : 'Animation du script') + ' | Image figée (animation 2) |', '|---|---|---|' + (STORY ? STORY.anims.map(() => '---|').join('') : '---|') + '---|');
    let sn = 0, sn140 = 0; const sa = STORY ? STORY.anims.map(() => 0) : [0];
    l.forEach((c, i) => { const a = need(c, 130), b = need(c, 140), durs = STORY ? STORY.anims.map((x) => x.durations[i]) : [c.sync], walk = STORY ? (STORY.anims.find((x) => x.id === 'walk') || STORY.anims[0]).durations[i] : c.sync; sn += a; sn140 += b; durs.forEach((d, k) => { sa[k] += d; });
      o.push('| ' + c.id.split('/')[1] + ' | ' + a.toFixed(1) + ' s | ' + b.toFixed(1) + ' s | ' + durs.map((d) => d + ' s').join(' | ') + ' | ' + (i === l.length - 1 ? 'non : dernière image, le texte finit dessus' : a > walk ? '+' + (a - walk).toFixed(1) + ' s' : 'aucune') + ' |'); });
    o.push('| **Total** | **' + sn.toFixed(0) + ' s** | **' + sn140.toFixed(0) + ' s** | ' + sa.map((d) => d + ' s').join(' | ') + ' | |', '',
      'Pour que l\'image ne se fige plus : donner à chaque période la durée de la colonne « Texte à 130 » (arrondie à la demi-seconde au-dessus) dans `slides/bio/data/story.json`, ou raccourcir le texte. Rien n\'a été modifié dans `slides/`.', '');
  }
  for (const c of l) {
    o.push('### ' + c.id + ' · ' + mmss(dur(c, 'fr')) + ' · ' + words(c, 'fr') + ' mots' + (c.short === false ? ' · coupe' : ''), '');
    for (const x of c.fr) o.push('- ' + x); o.push('');
    if (c.check) o.push('À confirmer (note en anglais du script) : ' + c.check, '');
  }
}
// ---------- click track ----------
const DECK = {}; try { new Function('window', fs.readFileSync(path.join(P, '../deck/deck-data.js'), 'utf8'))(DECK); } catch (e) { /* no deck: no gaps */ }
const gap = (a, b) => { const x = a.id.split('/')[0], y = b.id.split('/')[0]; return x === y ? 0 : (((DECK.DECK || {}).slides || {})[x] || {}).exitMs / 1000 + 1.2 || 1.2; };
const CT = T.clicks(S.chapters, 'fr', { gap }), CE = T.clicks(S.chapters, 'en', { gap }), WHAT = { goto: 'le chapitre s\'affiche', send: 'message au slide', freeze: 'image figée (la phrase se termine)', release: 'image relâchée', next: 'suivant (autopilote)', slide: 'le slide passe seul à la période suivante', end: 'fin du fil' };
const say = (k, c) => k.type === 'goto' ? (k.by === 'start' ? 'départ' : k.by === 'slide' ? 'arrivée seule' : 'après « suivant »') : k.sentence < 0 ? 'avant la première phrase' : 'phrase ' + (k.sentence + 1) + (k.offset ? ' + ' + k.offset.toFixed(1) + ' s (mot ' + k.word + ')' : '') + ' : « ' + c.fr[k.sentence].slice(0, 46) + (c.fr[k.sentence].length > 46 ? '…' : '') + ' »';
o.push('## Trame de clics · ' + mmss(CT.total) + ' en français, ' + mmss(CE.total) + ' en anglais', '',
  'Tout ce qui fait avancer les slides, dans l\'ordre, accroché au texte. Le lecteur la recalcule à chaque changement d\'ordre (`Presenter.clicks()`) ; la version de l\'ordre par défaut est dans `dist/click-track.json` (français et anglais). Temps depuis le début, à vitesse 1, sans enregistrement ; un changement de slide compte la transition du deck (colonne « Avant »).', '',
  'Le lecteur suit cette trame comme un plan : un chapitre qui démarre en retard rend le temps sur son silence de fin (au plus 0,65 s), un chapitre en avance attend (au plus 1 s).', '',
  '| Temps FR | Temps EN | Chapitre | Action | Accrochée à | Durée du chapitre | Avant |', '|---|---|---|---|---|---|---|');
CT.chapters.forEach((c, n) => { const ch = S.chapters[n], e = CE.chapters[n]; c.clicks.forEach((k, j) => { if (k.type === 'goto' || k.type === 'send' || k.type === 'freeze' || k.type === 'release' || k.type === 'slide' || k.type === 'end')
  o.push('| ' + mmss(k.t) + ' | ' + mmss(e.clicks[j].t) + ' | ' + (k.type === 'goto' ? c.id : '') + ' | ' + WHAT[k.type] + (k.msg ? ' : ' + k.msg.type + (k.msg.anim ? ' ' + k.msg.anim : '') + (k.sub != null ? ' (coche)' : '') : '') + ' | ' + say(k, ch) + ' | ' + (k.type === 'goto' ? c.dur.toFixed(1) + ' s' : '') + ' | ' + (k.type === 'goto' && c.gap ? c.gap.toFixed(1) + ' s' : '') + ' |'); }); });
o.push('', 'Entre deux chapitres d\'un même slide, l\'action est toujours « suivant » pressé par l\'autopilote à la fin du chapitre (non répété dans le tableau), sauf dans la bio, qui avance seule.', '');
o.push('## Texte anglais correspondant', '');
for (const c of S.chapters) { o.push('### ' + c.id + ' · ' + mmss(dur(c, 'en')), ''); for (const x of c.en) o.push('- ' + x); o.push(''); }
fs.writeFileSync(path.join(P, 'script-a-valider.md'), o.join('\n')); console.log('script-a-valider.md · fr ' + mmss(tf) + ' · en ' + mmss(te) + ' · 11 min: ' + mmss(t11));
