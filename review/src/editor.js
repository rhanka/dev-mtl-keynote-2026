// Local script editor of the deck page: the "Éditable" mode (local server with EDIT=1 only, never in the published site).
// Two modes, one switch: "Sous-titres" (the deck as it is) and "Éditable" (the slide on top, the whole narration below as ONE
// scrollable text). Three special characters live in that text:
//   §  a slide chapter starts (followed by its id)     ¶  end of a sentence / subtitle     ◆  an action of the slide fires here
// Scrolling the text moves the preview: a § that passes the reading line shows its slide, a ¶ or a ◆ the step it stands for;
// the caret does the same wherever it goes (slide, sentence, actions passed), and a click on a § or a ◆ selects it. ¶ are added
// and removed freely (Enter, Backspace, "+ ¶" / "− ¶").
// The bar is made of icons (the explanation is their tooltip). From the left: the mode switch, then the SCENARIO: a fork icon
// (copy this scenario under a new name) and its name as a field renamed in place (Enter or leaving the field validates, Esc
// cancels). To the right: ONE save (also Ctrl+S, and automatic: see save()).
// In the text, an eye at the left of each § hides that slide in this scenario, at once and
// without a reload: its text stays, greyed and editable, and neither the deck nor the preview shows it.
// The save picks the mode of the routes by itself, so that no slide goes silent: "subs" whenever the server takes the text
// that way (the recorded take keeps playing, the new text is what the subtitles show; the chapter is listed by
// presenter/tools/subs-alt.mjs as a voice to record again), else "script" (a change of structure the subtitles cannot carry:
// a § removed, a slide without text… — the text becomes the narration and the chapter is flagged for a new take).
// full-track, the committed base, is never written from here: the first change of the text forks it into "new-scenario"
// (new-scenario-2… when taken), without a reload and without losing a key; the URL then says ?scenario=<that copy>.
// The text is edited in a same-origin iframe so that typing never reaches the deck's keyboard shortcuts.
import * as ST from './script-text.js';
import { FULL, nameError, freeName, scenarioUrl, scenarioApi } from './scenario-picker.js';

const CSS = `
#ed-switch{position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:30;display:flex;border-radius:9px;background:#fffffff2;box-shadow:0 2px 10px #0003;font:13px/1.2 Inter,system-ui,sans-serif;overflow:hidden;opacity:0;transition:opacity .2s}
#ed-switch:hover,#ed-switch:focus-within,body.hint #ed-switch,body.pz-paused #ed-switch,body.ed-on #ed-switch{opacity:1}
#ed-switch button{all:unset;cursor:pointer;padding:6px 12px;color:#14141a}#ed-switch button.on{background:#01055e;color:#fff}
body.ed-on #ed-switch{position:static;transform:none;box-shadow:none;border:1px solid #c9cbe0;flex:none}
#ed-panel{position:fixed;left:0;right:0;bottom:0;height:46vh;z-index:29;display:none;flex-direction:column;background:#f6f6fb;border-top:2px solid #01055e;font:13px/1.35 Inter,system-ui,sans-serif;color:#14141a}
body.ed-on #ed-panel{display:flex}body.ed-on #stage{bottom:46vh}body.ed-on #bar,body.ed-on #pz-bar{bottom:calc(46vh + 12px)}
#ed-tools{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:6px 10px;border-bottom:1px solid #dcdcec;background:#fff}
#ed-tools button.b{font:inherit;padding:4px 9px;border:1px solid #c9cbe0;border-radius:7px;background:#fff;cursor:pointer;color:#14141a}
#ed-tools button.b:disabled{opacity:.4;cursor:default}#ed-tools button.b.pri{background:#01055e;border-color:#01055e;color:#fff}#ed-tools button.b.on{background:#eef0fb}
#ed-tools button.ic{all:unset;box-sizing:border-box;width:30px;height:28px;display:inline-grid;place-items:center;border:1px solid #c9cbe0;border-radius:7px;background:#fff;color:#01055e;cursor:pointer;position:relative;flex:none}
#ed-tools button.ic svg{width:17px;height:17px;display:block;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#ed-tools button.ic:hover{background:#eef0fb}#ed-tools button.ic:focus-visible{outline:2px solid #ff6a00}#ed-tools button.ic:disabled{opacity:.35;cursor:default}
#ed-tools button.ic.pri{background:#01055e;border-color:#01055e;color:#fff}#ed-tools button.ic.pri:disabled{background:#fff;color:#01055e;border-color:#c9cbe0}

#ed-scn{display:inline-flex;align-items:center;gap:4px;flex:none;padding-left:6px;margin-left:2px;border-left:1px solid #dcdcec}
#ed-name{font:600 13px/1.2 ui-monospace,Menlo,monospace;color:#01055e;width:15ch;padding:5px 6px;border:1px solid transparent;border-radius:6px;background:transparent;text-overflow:ellipsis}
#ed-name:hover:not([readonly]){border-color:#c9cbe0;background:#fff;cursor:text}#ed-name:focus{outline:none;border-color:#01055e;background:#fff}#ed-name.bad{border-color:#c22;color:#a3262b}#ed-name[readonly]{color:#556;cursor:help}
#ed-note{position:absolute;left:10px;top:44px;z-index:4;padding:7px 12px;border-radius:8px;background:#01055e;color:#fff;box-shadow:0 4px 14px #0004;font-size:13px}#ed-note button{all:unset;cursor:pointer;margin-left:10px;text-decoration:underline;font-weight:600;color:#ffb27a}#ed-note[hidden]{display:none}
#ed-panel{position:fixed}
#ed-tools .tr{max-width:44ch;cursor:default}#ed-tools .tr[data-state=wait]{color:#a04a00}#ed-tools .tr[data-state=done]{color:#1a7f37}#ed-tools .tr[data-state=down],#ed-tools .tr[data-state=error]{color:#c22;cursor:pointer}
#ed-tools button.ic.on{background:#eef0fb;border-color:#01055e}#ed-tools button.ic.off svg{opacity:.4}
#ed-body iframe[hidden]{display:none}
#ed-tools #ed-save{width:36px;height:30px;margin-left:4px;order:99}#ed-tools #ed-save svg{width:19px;height:19px}#ed-tools #ed-save:disabled{opacity:.75;background:#fff;color:#556;border-color:#c9cbe0}#ed-tools #ed-save:not(:disabled){background:#ff6a00;border-color:#ff6a00;color:#fff}#ed-tools #ed-save.hold:not(:disabled){box-shadow:0 0 0 3px #ffd0a8;animation:ed-hold 1.2s ease-in-out 3}@keyframes ed-hold{50%{box-shadow:0 0 0 6px #ffb37a}}#ed-tools #ed-save:not(:disabled)::after{content:"";position:absolute;right:-4px;top:-4px;width:10px;height:10px;border-radius:50%;background:#c22;border:2px solid #fff}
#ed-tools .sp{flex:1}#ed-tools .st{color:#556;max-width:34ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#ed-tools .rk{color:#a04a00;cursor:help}
#ed-cap{padding:5px 12px;background:#0b0d32;color:#fff;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-height:18px}
#ed-cap b{color:#ffb27a;font-weight:600;margin-right:8px}
#ed-body{flex:1;display:flex;min-height:0}
#ed-body iframe{flex:1;min-width:0;border:0;background:#fff}#ed-body iframe + iframe{border-left:2px solid #dcdcec}
#ed-side{flex:none;width:250px;overflow:auto;border-left:1px solid #dcdcec;padding:8px 10px;background:#fbfbfe}
#ed-side h4{margin:0 0 6px;font-size:12px;color:#556;font-weight:600}#ed-side ul{margin:0 0 10px;padding:0;list-style:none}
#ed-side li{padding:3px 0;display:flex;gap:6px;align-items:baseline;cursor:pointer}#ed-side li i{font-style:normal;color:#ff6a00}
#ed-side li.off{color:#a04a00}#ed-side li button{font:inherit;font-size:12px;margin-left:auto;cursor:pointer}
#ed-side p{margin:0 0 8px;color:#556;font-size:12px}
#ed-msg{position:absolute;left:10px;right:270px;bottom:10px;max-height:60%;overflow:auto;padding:10px 12px;border-radius:9px;background:#fff;box-shadow:0 4px 18px #0004;border-left:4px solid #c22;white-space:pre-wrap;z-index:2}
#ed-msg[hidden]{display:none}#ed-msg button{float:right;font:inherit;cursor:pointer;margin-left:6px}#ed-msg.ask{border-left-color:#01055e}#ed-msg button.yes{background:#01055e;color:#fff;border:1px solid #01055e;border-radius:6px;padding:3px 9px}
#pz-subs.ed-alt span::after{content:" ✎";font-size:.5em;opacity:.65;vertical-align:super}
`;
const FRAME_CSS = `
html{scroll-padding-top:34px}body{margin:0;padding:34px 22px 60vh;font:17px/1.75 Inter,system-ui,sans-serif;color:#14141a;white-space:pre-wrap;outline:none;caret-color:#ff6a00}
.s{display:block;margin:22px 0 4px;padding:2px 8px;border-top:1px solid #c9cbe0;font:600 12px/1.6 ui-monospace,Menlo,monospace;color:#01055e;cursor:pointer;user-select:all;letter-spacing:.02em}
.s:first-child{margin-top:0}.s .e{display:inline-block;vertical-align:-3px;width:16px;height:16px;margin-right:7px;cursor:pointer;color:#01055e;opacity:.55}.s .e:hover{opacity:1;color:#ff6a00}.s .e svg{width:16px;height:16px;display:block;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.s.off{color:#9a9cab;border-top-style:dashed}.s.off .e{opacity:1;color:#9a9cab}.s.off::after{content:"masqué dans ce scénario";font:400 11px Inter,system-ui,sans-serif;color:#a04a00;margin-left:8px}::highlight(ed-off){color:#a9abb8}.s i{font:400 12px Inter,system-ui,sans-serif;color:#667;margin-left:8px}.s em{font:400 11px Inter,system-ui,sans-serif;color:#a04a00;margin-left:8px}
.c{color:#ff6a00;cursor:pointer;padding:0 1px;user-select:all}.sel{outline:2px solid #ff6a00;border-radius:3px;background:#fff1e6}.now{background:#eef0fb}
::highlight(tr-wait){background-color:#ffeab0}::highlight(tr-done){background-color:#dff5e3}::highlight(tr-err){background-color:#fde0e0}
#line{position:fixed;left:0;right:0;top:30px;height:0;border-top:1px dashed #ff6a0088;pointer-events:none}
#line::before{content:"lecture";position:absolute;right:6px;top:-15px;font:10px Inter,system-ui,sans-serif;color:#ff6a00aa}
`;
const LINE = 34; // the reading line, px from the top of the text area

// Automatic translation (the "translate" icon, on by default): when a passage (the text between two ¶) was changed in one language
// and the caret LEAVES it (another passage or slide, the text loses the focus, a save, the editor is closed; or 6 s without a key),
// the same passage of the other language is translated by the local server (POST translate, review/translate.mjs → llm-mesh).
// Passages added or removed are added or removed on the other side, so both languages keep the same ¶; each ◆ follows its
// word. A passage translated here and then corrected by hand is never sent back to the language it came from, and is only
// translated again when its source changes again. The other language lives in a hidden frame when it is not shown side by side.
export function startEditor(cfg) {
  if (!cfg || !cfg.edit || !window.Deck || !window.Presenter || !window.PZTiming || !window.PRESENTER_SCRIPT) return;
  if (/[?#&]role=(speaker|remote|3d)(?:&|$)/.test(location.search + '&' + location.hash) || document.getElementById('ed-switch')) return;
  const T = window.PZTiming, Deck = window.Deck, P = window.Presenter, CAT = window.DECK_CATALOG || {};
  let scenario = (/[?&#]scenario=([a-z0-9][a-z0-9-]*)/.exec(location.search + '&' + location.hash) || [])[1] || FULL; // the editor may fork or rename it without a reload
  const el = (tag, attrs, text) => { const e = document.createElement(tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; return e; };
  const st = el('style', { 'data-editor': '' }, CSS); document.head.appendChild(st);
  const uiLang = () => (document.documentElement.lang === 'en' ? 'en' : 'fr'), other = (l) => (l === 'fr' ? 'en' : 'fr');
  const mem = (id) => window.PRESENTER_SCRIPT.chapters.find((c) => c.id === id);
  const label = (id) => { const p = id.split('/'), l = ((CAT[p[0]] || {}).labels || {})[p[1]]; return l ? (typeof l === 'string' ? l : l[uiLang()] || l.fr || l.en || '') : ''; };
  const call = async (pathname, body) => {
    let r = null; try { r = await fetch(cfg.api + pathname, body ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-review': '1' }, body: JSON.stringify(body) } : {}); }
    catch (e) { throw new Error('Le serveur local ne répond pas (arrêté ou en redémarrage). Votre texte est toujours dans la page : réessayez dans un instant.'); }
    let j = null; try { j = await r.json(); } catch (e) { j = null; }
    if (!j) throw new Error(r.status === 404 ? 'Le serveur local ne connaît pas encore l’éditeur : relancez-le (npm run local).' : 'Réponse illisible du serveur local (' + r.status + ')');
    return j;
  };

  // ---------- chrome ----------
  const sw = el('div', { id: 'ed-switch', role: 'group', 'aria-label': 'Mode' }), bSubs = el('button', { type: 'button', title: 'Affichage normal du deck (Alt+E)' }, 'Sous-titres'), bEdit = el('button', { type: 'button', title: 'Tout le texte, éditable, sous le slide (Alt+E)' }, 'Éditable');
  sw.append(bSubs, bEdit); document.body.appendChild(sw);
  const panel = el('div', { id: 'ed-panel' }), tools = el('div', { id: 'ed-tools' }), cap = el('div', { id: 'ed-cap' }), body = el('div', { id: 'ed-body' }), side = el('div', { id: 'ed-side' }), msg = el('div', { id: 'ed-msg', hidden: '' }), note = el('div', { id: 'ed-note', hidden: '', role: 'status' });
  const SA = scenarioApi(cfg.api);
  const ICON = { trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>', translate: '<path d="M3 6h9M7.5 4v2M5.2 6c.6 3 2.7 5.1 5.8 6.1M10.8 6c-.6 3-2.7 5.1-5.8 6.1"/><path d="M12.5 20l4-9.5 4 9.5M14 16.8h5"/>', fork: '<circle cx="6" cy="5" r="2.2"/><circle cx="6" cy="19" r="2.2"/><circle cx="18" cy="8" r="2.2"/><path d="M6 7.2v9.6M18 10.2c0 4-6 3-12 5.6"/>', eyeOff: '<path d="M3 3l18 18M10.6 5.2A10 10 0 0 1 12 5c6 0 9.5 7 9.5 7a17 17 0 0 1-3 3.9M6.3 6.6C3.9 8.4 2.5 12 2.5 12S6 19 12 19a9 9 0 0 0 4-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>', eye: '<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>', save: '<path d="M5 3h11l4 4v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M8 3v5h7V3M7 21v-7h10v7"/>', mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>', micRedo: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/><path d="M17.5 2.5v3.2h3.2M17.7 5.5a4 4 0 0 1 4 1.6"/>' };
  const icon = (name, title, fn, cls) => { const b = el('button', { type: 'button', class: 'ic' + (cls ? ' ' + cls : ''), title, 'aria-label': title }); b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[name] + '</svg>'; b.addEventListener('click', fn); return b; };
  
  const btn = (text, title, fn, cls) => { const b = el('button', { type: 'button', class: 'b' + (cls ? ' ' + cls : ''), title }, text); b.addEventListener('click', fn); return b; };
  const B = {
    lang: el('span', { class: 'st' }), side: btn('Côte à côte', 'Afficher aussi l’autre langue, pour garder le même nombre de phrases', () => togglePair()),
    left: btn('◀', 'Déplacer le § ou le ◆ sélectionné vers le début (Alt+←)', () => move(-1)), right: btn('▶', 'Déplacer le § ou le ◆ sélectionné vers la fin (Alt+→)', () => move(1)),
    para: btn('+ ¶', 'Couper ici : ajoute un ¶ (fin de passage, donc de sous-titre) à la place du curseur — touche Entrée', () => addPara()),
    unpara: btn('− ¶', 'Retirer le ¶ voisin du curseur : les deux passages n’en font plus qu’un — Retour arrière juste après un ¶, Suppr juste avant', () => removePara()),
    reload: btn('↻', 'Recharger le texte enregistré (abandonne les changements non enregistrés)', () => load()),
    voice: btn('▶ Écouter ce passage', 'Lire avec la voix clonée le passage où se trouve le curseur : du ¶ précédent au ¶ suivant, pas tout le slide (Alt+L)', () => listen()),
    fork: icon('fork', 'Scénarios : en choisir un autre, ou forker celui-ci (copie sous un nouveau nom)', () => Deck.scenarioMenu(B.fork, [{ label: 'Forker « ' + scenario + ' »', title: 'En faire une copie sous un nouveau nom, et continuer dans la copie', go: () => fork() }])),
    name: el('input', { id: 'ed-name', type: 'text', maxlength: '40', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Nom du scénario' }),
    del: icon('trash', 'Supprimer ce scénario', () => removeScenario()),
    save: icon('save', 'Enregistrer (Ctrl+S) — l’enregistrement est aussi automatique', () => save(), 'pri'),
    auto: icon('translate', 'Traduction automatique de l’autre langue', () => autoTranslate(!TR.on)),
    tr: el('span', { class: 'st tr', id: 'ed-tr', role: 'status' }),
    retake: el('span', { class: 'rk' }), status: el('span', { class: 'st' })
  };
  B.auto.id = 'ed-auto';
  B.tr.addEventListener('click', () => { if (/^(down|error)$/.test(B.tr.dataset.state || '')) { held().forEach((l) => { TR.typed[l] = true; }); held().forEach((l) => flush(l, null)); } });
  B.fork.id = 'ed-fork'; B.del.id = 'ed-del'; B.save.id = 'ed-save';
  const scnBox = el('span', { id: 'ed-scn' }); scnBox.append(B.fork, B.name, B.del);
  [B.para, B.unpara].forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault())); // the caret stays in the text
  tools.append(scnBox, B.lang, B.side, B.auto, B.para, B.unpara, B.left, B.right, B.reload, B.voice, el('span', { class: 'sp' }), B.tr, B.status, B.save); // B.retake (voices to record again) stays out of the bar: see presenter/tools/subs-alt.mjs
  panel.append(tools, cap, body, msg, note); document.body.appendChild(panel);
  let noteT = 0; const notice = (t) => { note.textContent = t; note.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { note.hidden = true; }, 7000); }; // never blocks the typing
  const say = (t) => { B.status.textContent = t || ''; B.status.title = t || ''; };
  // A question asked in the page (no blocking dialog): resolves true on the action button, false on "Annuler".
  const ask = (title, lines, yes) => new Promise((done) => { msg.textContent = ''; msg.classList.add('ask'); const end = (v) => { msg.hidden = true; msg.classList.remove('ask'); done(v); }, y = el('button', { type: 'button', class: 'yes' }, yes), n = el('button', { type: 'button', class: 'no' }, 'Annuler'); y.addEventListener('click', () => end(true)); n.addEventListener('click', () => end(false)); msg.append(y, n, el('b', null, title + '\n'), document.createTextNode(lines.join('\n'))); msg.hidden = false; y.focus(); });
  const alertBox = (title, lines) => { msg.textContent = ''; msg.classList.remove('ask'); const x = el('button', { type: 'button' }, 'Fermer'); x.addEventListener('click', () => { msg.hidden = true; }); msg.append(x, el('b', null, title + '\n'), document.createTextNode(lines.join('\n'))); msg.hidden = false; };

  // ---------- state ----------
  const S = { on: false, script: null, rev: '', order: [], pair: false, frames: {}, base: {}, tokens: {}, sel: null, cur: null, last: null, quiet: 0, pending: null, active: null, speaking: false, caretMute: 0, keep: 0, scn: [] };
  const langs = () => (S.pair ? [uiLang(), other(uiLang())] : [uiLang()]); // the languages on screen
  const held = () => Object.keys(S.frames); // the languages that have a text frame: the ones on screen, and the hidden one once a translation went into it
  // Automatic translation: snap = the passages of each language as last seen in step with the other language; typed = a language
  // changed since its last look; auto = the passages that are translations made here ('<lang>|<chapter>|<text>'); chain = one job at a time per chapter.
  const TR = { on: true, snap: {}, typed: {}, at: null, chain: {}, auto: new Set(), idle: 0, gen: 0, hl: {} };
  try { TR.on = window.localStorage.getItem('ed-autotr') !== '0'; } catch (e) { TR.on = true; }

  // The text shown for one language, as flat children of the frame's body: § and ◆ are small read-only elements, the rest is text.
  const sectEl = (d, s) => { const e = d.createElement('span'); e.className = 's'; e.contentEditable = 'false'; e.dataset.id = s.id; const off = isHidden(s.id), eye = d.createElement('span'); eye.className = 'e'; eye.title = off ? 'Afficher ce slide dans ce scénario' : 'Masquer ce slide dans ce scénario'; eye.innerHTML = '<svg viewBox="0 0 24 24">' + (off ? ICON.eyeOff : ICON.eye) + '</svg>'; e.classList.toggle('off', off); e.append(eye, d.createTextNode(ST.SECT + ' ' + s.id)); const i = d.createElement('i'); i.textContent = label(s.id); e.appendChild(i); if (s.alt || s.retake || s.missing) { const m = d.createElement('em'); m.textContent = [s.alt ? 'sous-titre alternatif' : '', s.retake ? 'voix à refaire' : '', s.missing ? 'sans texte' : ''].filter(Boolean).join(' · '); e.appendChild(m); } return e; };
  const cueOf = (ref) => { const k = String(ref || '').lastIndexOf('#'), c = S.script && S.script.chapters.find((x) => x.id === ref.slice(0, k)); return c && c.cues ? c.cues[+ref.slice(k + 1)] : null; };
  const cueEl = (d, ref) => { const e = d.createElement('span'); e.className = 'c'; e.contentEditable = 'false'; e.dataset.ref = ref; e.textContent = ST.CUE; const q = cueOf(ref); e.title = ST.CUE + ' ' + (q ? ST.cueLabel(q) : ref); return e; };
  const sectNodes = (d, s) => { const out = [sectEl(d, s)]; let n = 0; s.text.split(ST.CUE).forEach((part, j) => { if (j) out.push(cueEl(d, s.refs[n++])); if (part) out.push(d.createTextNode(part)); }); out.push(d.createTextNode(' ')); return out; };
  function fill(lang) {
    const f = S.frames[lang], d = f.contentDocument, doc = ST.renderDoc(T, S.script, S.order, lang); d.body.textContent = '';
    doc.forEach((s) => d.body.append(...sectNodes(d, s)));
    scan(lang); S.base[lang] = JSON.stringify(read(lang)); TR.snap[lang] = passages(lang);
  }
  // One section drawn again from the script; the rest of the text, with its unsaved changes, is left alone. → false when its § is not in the text
  function refill(lang, id) {
    const d = S.frames[lang].contentDocument, old = [...d.querySelectorAll('.s')].find((e) => e.dataset.id === id), s = ST.renderDoc(T, S.script, [id], lang)[0]; if (!old || !s) return false;
    while (old.nextSibling && !(old.nextSibling.nodeType === 1 && old.nextSibling.classList.contains('s'))) old.nextSibling.remove();
    old.replaceWith(...sectNodes(d, s));
    const now = read(lang).find((x) => x.id === id), base = JSON.parse(S.base[lang]), k = base.findIndex((x) => x.id === id); if (k >= 0 && now) { base[k] = now; S.base[lang] = JSON.stringify(base); }
    return true;
  }
  // What the frame holds now: sections for the server, and the tokens (§ ¶ ◆) in order with what each means for the preview.
  function scan(lang) {
    const d = S.frames[lang].contentDocument, sects = [], tokens = []; let cur = null, loose = '';
    const walk = (n) => {
      if (n.nodeType === 3) { const t = n.data; if (!cur) { loose += t; return; }
        for (let i = 0; i < t.length; i++) { const ch = t[i]; if (ch === ST.PARA) { tokens.push({ type: 'para', node: n, offset: i, id: cur.id, i: cur.n, chars: cur.chars, sect: cur }); cur.lens.push(cur.chars); cur.n++; cur.chars = 0; } else if (ch === ST.CUE) { cur.refs.push(null); tokens.push({ type: 'cue', node: n, offset: i, ref: null, id: cur.id, i: cur.n, chars: cur.chars, sect: cur }); } else if (ch.trim()) cur.chars++; }
        cur.text += t; return; }
      if (n.nodeType !== 1) return;
      if (n.dataset && n.dataset.id) { cur = { id: n.dataset.id, text: '', refs: [], n: 0, chars: 0, lens: [], el: n }; sects.push(cur); tokens.push({ type: 'sect', el: n, id: cur.id, i: 0, chars: 0, sect: cur }); return; }
      if (n.dataset && n.dataset.ref) { if (cur) { cur.text += ST.CUE; cur.refs.push(n.dataset.ref); tokens.push({ type: 'cue', el: n, ref: n.dataset.ref, id: cur.id, i: cur.n, chars: cur.chars, sect: cur }); } return; }
      if (n.tagName === 'BR' && cur) cur.text += ' ';
      n.childNodes.forEach(walk);
    };
    d.body.childNodes.forEach(walk);
    sects.forEach((s) => { if (s.chars) s.lens.push(s.chars); });
    S.tokens[lang] = { sects, tokens, loose: loose.trim() }; grey(lang, sects); return S.tokens[lang];
  }
  const read = (lang) => scan(lang).sects.map((s) => ({ id: s.id, text: s.text, refs: s.refs }));
  const dirty = (lang) => !!S.frames[lang] && JSON.stringify(read(lang)) !== S.base[lang];

  // ---------- preview ----------
  // The instant a token stands for, in the chapter as the presenter knows it: time on the voice, and the actions already done.
  function instant(tok) {
    const ch = mem(tok.id) || { id: tok.id, fr: [], en: [] }, tl = T.chapter(ch, P.state().voice), seg = tl.segs[tok.i], fired = [];
    const list = S.tokens[tok.lang].tokens, at = tok.type === 'caret' ? -1 : list.indexOf(tok);
    if (tok.type === 'caret') tok.fired.forEach((k) => fired.push(k));
    for (let k = 0; k <= at; k++) { const x = list[k]; if (x.sect === tok.sect && x.type === 'cue' && x.ref && x.ref.startsWith(tok.id + '#')) fired.push(+x.ref.slice(tok.id.length + 1)); }
    let t = 0;
    if (tok.type !== 'sect') { if (!seg) t = tl.narr; else if (tok.type === 'para') t = seg.e; else { const len = tok.sect.lens[tok.i] || 1; t = seg.s + Math.min(1, tok.chars / len) * (seg.e - seg.s) + (tok.type === 'caret' && !tok.chars ? 0 : 0.02); } }
    return { t, fired: fired.filter((k) => (ch.cues || [])[k]) };
  }
  function caption(tok) {
    const s = tok.sect, sents = ST.linesOf(s.text), i = Math.min(tok.i, Math.max(0, sents.length - 1)), q = tok.type === 'cue' && tok.ref ? cueOf(tok.ref) : null;
    cap.textContent = ''; cap.append(el('b', null, ST.SECT + ' ' + tok.id + (sents.length ? ' · phrase ' + (i + 1) + '/' + sents.length : '') + (tok.type === 'cue' ? ' · ' + ST.CUE + ' ' + (q ? ST.cueLabel(q) : 'sans action') : '')), document.createTextNode(sents[i] || '(pas de texte)'));
  }
  function preview(tok, why) {
    if (!tok) return; S.cur = tok; caption(tok); mark(tok); drawSide();
    if (isHidden(tok.id)) { S.pending = null; cap.firstChild.textContent += ' · masqué dans ce scénario (le slide n’est pas montré)'; return; }
    const key = tok.id, p = key.split('/'), my = S.pending = {};
    const apply = (fresh) => {
      if (S.pending !== my) return; const x = instant(tok), last = fresh ? null : S.last;
      const grow = last && last.key === key && last.fired.every((k) => x.fired.includes(k));
      if (P.state().playing && !S.speaking) P.pause();
      P.seek(x.t, { fired: x.fired, send: grow ? x.fired.filter((k) => !last.fired.includes(k)) : x.fired, reset: !grow && !fresh });
      S.last = { key, fired: x.fired };
    };
    if (P.state().id === key && !Deck.state().transition) return apply(false);
    S.quiet = performance.now() + 900; // the deck is about to move because of us: do not scroll the text back
    if (P.state().playing) P.pause();
    // A neighbour slide plays its transition; a far one, or a new move while a transition still runs, cuts it short.
    const tf = tok.lang && S.frames[tok.lang]; if (tf && tf.contentDocument.hasFocus()) S.keep = performance.now() + 3000; // the deck focuses the slide it shows: the text keeps the keyboard
    const a = S.order.indexOf(P.state().id), b = S.order.indexOf(key), far = why !== 'voice' && (!!Deck.state().transition || a < 0 || b < 0 || Math.abs(a - b) > 1);
    if (!Deck.go(p[0], p.slice(1).join('/'), null, { settle: true })) return;
    const cut = () => { const ph = Deck.state().transition; if (far && ph && ph !== 'wait') Deck.next(); }; cut(); // "next" while a transition runs skips what is left of it (deck.js)
    let n = 0; const wait = () => { if (S.pending !== my) return; cut(); if (P.state().id === key && !Deck.state().transition) return setTimeout(() => apply(true), far ? 60 : 250); if (n++ < 160) setTimeout(wait, 50); }; wait();
  }
  function mark(tok) {
    for (const l in S.frames) S.frames[l].contentDocument.querySelectorAll('.now').forEach((e) => e.classList.remove('now'));
    if (tok.sect && tok.sect.el) tok.sect.el.classList.add('now');
  }
  const topOf = (lang, tok) => { if (tok.el) return tok.el.getBoundingClientRect().top; const r = S.frames[lang].contentDocument.createRange(); r.setStart(tok.node, tok.offset); r.setEnd(tok.node, tok.offset + 1); return r.getBoundingClientRect().top; };
  // The last token above the reading line (tokens are in reading order, so their tops only grow).
  function atLine(lang) {
    const list = S.tokens[lang].tokens; let a = 0, b = list.length - 1, hit = -1;
    while (a <= b) { const m = (a + b) >> 1; if (topOf(lang, list[m]) <= LINE) { hit = m; a = m + 1; } else b = m - 1; }
    return hit < 0 ? list[0] : list[hit];
  }
  // Where the caret is: its slide (the § before it), the sentence (the ¶ before it in that slide), the place in that sentence and
  // the ◆ already passed. A token of its own kind ('caret'), previewed like the others.
  function caretTok(lang) {
    const f = S.frames[lang]; if (!f) return null; const d = f.contentDocument, sel = d.getSelection(); if (!sel || !sel.rangeCount || !sel.focusNode || !d.body.contains(sel.focusNode)) return null;
    const n = sel.focusNode, o = sel.focusOffset, list = scan(lang).tokens, r = d.createRange(); let a = 0, b = list.length - 1, k = -1;
    const end = (x) => { if (x.el) r.setStartAfter(x.el); else r.setStart(x.node, x.offset + 1); r.collapse(true); return r; };
    while (a <= b) { const m = (a + b) >> 1; if (end(list[m]).comparePoint(n, o) >= 0) { k = m; a = m + 1; } else b = m - 1; }
    if (k < 0) return null; const sect = list[k].sect, fired = []; let j = k;
    while (list[j].type === 'cue') j--; // the ¶ or the § the sentence starts after
    for (let x = k; x >= 0 && list[x].sect === sect; x--) if (list[x].type === 'cue' && list[x].ref && list[x].ref.startsWith(sect.id + '#')) fired.unshift(+list[x].ref.slice(sect.id.length + 1));
    end(list[j]); r.setEnd(n, o);
    return { type: 'caret', id: sect.id, i: list[j].type === 'para' ? list[j].i + 1 : 0, chars: r.toString().split(ST.CUE).join('').replace(/\s/g, '').length, sect, lang, fired, ref: null };
  }
  const sameTok = (x, y) => !!x && !!y && x.type === y.type && x.id === y.id && x.i === y.i && x.chars === y.chars && (x.ref || null) === (y.ref || null) && (x.lang || '') === (y.lang || '');
  // The caret moved (keys, click, typing): the preview goes to that state at once.
  let caretT = 0;
  function onCaret(lang, now) {
    if (!S.on || S.speaking || performance.now() < S.caretMute) return; clearTimeout(caretT);
    const run = () => { if (!S.on || S.speaking || performance.now() < S.caretMute || !S.frames[lang] || !S.frames[lang].contentDocument.hasFocus()) return; const tok = caretTok(lang); if (!tok || sameTok(tok, S.cur)) return; S.active = lang; S.quiet = performance.now() + 500; preview(tok, 'caret'); follow(lang, tok); };
    if (now) run(); else caretT = setTimeout(run, 90);
  }
  let scrollT = 0;
  function onScroll(lang) {
    if (!S.on || performance.now() < S.quiet) return; S.active = lang;
    clearTimeout(scrollT); scrollT = setTimeout(() => { if (performance.now() < S.quiet) return; const tok = atLine(lang); if (!tok) return; tok.lang = lang; if (sameTok(tok, S.cur)) return; preview(tok, 'scroll'); follow(lang, tok); }, 90);
  }
  // The other column follows the same §.
  function follow(lang, tok) { const o = other(lang), f = S.frames[o]; if (!f || !S.pair) return; const s = S.tokens[o].sects.find((x) => x.id === tok.id); if (s) { S.quietPair = performance.now() + 500; f.contentWindow.scrollTo({ top: s.el.offsetTop - LINE + 6 }); } }
  function scrollToKey(key) {
    for (const lang in S.frames) { const s = (S.tokens[lang] || { sects: [] }).sects.find((x) => x.id === key); if (!s) continue; S.quiet = performance.now() + 700; S.frames[lang].contentWindow.scrollTo({ top: s.el.offsetTop - LINE + 6 });
      if (lang === (S.active || uiLang())) { const tok = S.tokens[lang].tokens.find((x) => x.type === 'sect' && x.id === key); tok.lang = lang; S.cur = tok; caption(tok); mark(tok); drawSide(); S.last = null; } }
  }
  Deck.on((ev) => { if (!S.on || !ev || ev.type !== 'nav') return; const key = ev.slide + '/' + ev.view; if (S.cur && S.cur.id === key) return; if (S.order.indexOf(key) >= 0) scrollToKey(key); });

  // ---------- the list of actions of the slide in view ----------
  function drawSide() {
    side.textContent = ''; const tok = S.cur, id = tok && tok.id, ch = id && S.script.chapters.find((c) => c.id === id), lang = (tok && tok.lang) || uiLang();
    side.append(el('h4', null, id ? ST.SECT + ' ' + id : 'Actions'));
    const ul = el('ul'), inText = new Set(S.tokens[lang] ? S.tokens[lang].tokens.filter((x) => x.type === 'cue' && x.ref).map((x) => x.ref) : []);
    ((ch && ch.cues) || []).forEach((q, k) => { const ref = id + '#' + k, li = el('li', { class: inText.has(ref) ? '' : 'off' }); li.append(el('i', null, ST.CUE), document.createTextNode(ST.cueLabel(q) + (inText.has(ref) ? '' : ' — retirée')));
      if (inText.has(ref)) li.addEventListener('click', () => { const t = S.tokens[lang].tokens.find((x) => x.ref === ref); if (t) { t.lang = lang; select(t.el); t.el.scrollIntoView({ block: 'center' }); S.quiet = performance.now() + 500; preview(t, 'list'); } });
      else { const b = el('button', { type: 'button', title: 'Remettre cette action à la place du curseur' }, 'remettre'); b.addEventListener('click', (e) => { e.stopPropagation(); insertAtCaret(lang, (d) => cueEl(d, ref)); }); li.append(b); }
      ul.append(li); });
    if (!ul.children.length) side.append(el('p', null, 'Aucune action sur ce slide.')); else side.append(ul);
    side.append(el('p', null, '§ slide · ¶ fin de passage (un sous-titre, un morceau de voix) · ◆ action. L’aperçu suit le curseur. Les ¶ se placent librement : Entrée ou « + ¶ » en ajoute un, Retour arrière juste après (ou « − ¶ ») le retire. Un clic sur § ou ◆ le sélectionne ; Alt+← / Alt+→ le déplace.'));
  }

  // ---------- editing ----------
  function select(e) { for (const l in S.frames) S.frames[l].contentDocument.querySelectorAll('.sel').forEach((x) => x.classList.remove('sel')); S.sel = e || null; if (e) e.classList.add('sel'); B.left.disabled = B.right.disabled = !e; }
  function insertAtCaret(lang, make) {
    const f = S.frames[lang], d = f.contentDocument, sel = d.getSelection(); let r = sel.rangeCount ? sel.getRangeAt(0) : null;
    if (!r || !d.body.contains(r.startContainer) || r.startContainer.parentElement.closest('.s,.c')) { const s = S.cur && S.cur.sect && S.cur.sect.el; r = d.createRange(); if (s && s.isConnected) r.setStartAfter(s); else r.selectNodeContents(d.body); r.collapse(true); }
    r.deleteContents(); const n = make(d); r.insertNode(n); r.setStartAfter(n); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); changed(lang);
  }
  // ¶ are plain characters of the text: one more cuts a passage in two, one less joins two passages.
  // Removes the ¶ of `node` between a and b (the ¶ and the spaces around it), keeping one space between two words.
  function cutPara(d, node, a, b) {
    const t = node.data, need = a > 0 && /\S/.test(t[a - 1]) && b < t.length && /\S/.test(t[b]), r = d.createRange(), sel = d.getSelection();
    r.setStart(node, a); r.setEnd(node, b); sel.removeAllRanges(); sel.addRange(r);
    if (need) d.execCommand('insertText', false, ' '); else d.execCommand('delete');
  }
  // Backspace just after a ¶ (dir -1) or Delete just before one (dir 1): the ¶ goes in one key, with its spaces. → true when it did
  function keyPara(d, dir) {
    const sel = d.getSelection(); if (!sel.rangeCount || !sel.isCollapsed || !sel.focusNode || sel.focusNode.nodeType !== 3) return false;
    const n = sel.focusNode, o = sel.focusOffset, m = dir < 0 ? /\s?¶\s?$/.exec(n.data.slice(0, o)) : /^\s?¶\s?/.exec(n.data.slice(o)); if (!m) return false;
    if (dir < 0) cutPara(d, n, m.index, o); else cutPara(d, n, o, o + m[0].length); return true;
  }
  const textFrame = () => { const lang = S.active && S.frames[S.active] ? S.active : uiLang(), f = S.frames[lang]; if (!f) return null; const d = f.contentDocument, sel = d.getSelection(); if (!sel.rangeCount || !sel.focusNode || !d.body.contains(sel.focusNode) || (sel.focusNode.parentElement && sel.focusNode.parentElement.closest('.s,.c'))) { say('Placez d’abord le curseur dans le texte.'); return null; } return { lang, f, d, sel }; };
  function addPara() { const x = textFrame(); if (!x) return; x.f.contentWindow.focus(); x.d.execCommand('insertText', false, ' ' + ST.PARA + ' '); say('¶ ajouté'); }
  // The ¶ just before the caret; else the next one of the slide (the passage of the caret joins the following one); else the previous one.
  function removePara() {
    const x = textFrame(); if (!x) return; const c = caretTok(x.lang); if (!c) return; const list = S.tokens[x.lang].tokens.filter((t) => t.type === 'para' && t.sect === c.sect), r = x.d.createRange();
    const before = list.filter((t) => { r.setStart(t.node, t.offset + 1); r.collapse(true); return r.comparePoint(x.sel.focusNode, x.sel.focusOffset) >= 0; }), after = list.slice(before.length), last = before[before.length - 1];
    let hit = null; if (last) { r.setStart(last.node, last.offset + 1); r.setEnd(x.sel.focusNode, x.sel.focusOffset); if (!r.toString().trim()) hit = last; }
    if (!hit) { const nx = after[0]; if (nx && (after.length > 1 || c.sect.n > nx.i + 1 || c.sect.chars > 0)) hit = nx; else hit = last || null; } // the closing ¶ of a slide joins nothing
    if (!hit) return say('Pas de ¶ à retirer ici.');
    const t = hit.node.data; let a = hit.offset, b = hit.offset + 1; if (/\s/.test(t[a - 1] || '')) a--; if (/\s/.test(t[b] || '')) b++;
    x.f.contentWindow.focus(); cutPara(x.d, hit.node, a, b); say('¶ retiré : deux passages réunis');
  }
  // Moves the selected ◆ by one word, or the selected § by one sentence, in the flat list of nodes of the text.
  function move(dir) {
    const e = S.sel; if (!e || !e.isConnected) return; const d = e.ownerDocument, lang = Object.keys(S.frames).find((l) => S.frames[l].contentDocument === d), root = d.body;
    const skipEmpty = (n, back) => { while (n && n.nodeType === 3 && !n.data) { const x = back ? n.previousSibling : n.nextSibling; n.remove(); n = x; } return n; };
    if (e.classList.contains('c')) {
      if (dir > 0) { const n = skipEmpty(e.nextSibling, false); if (!n) return; if (n.nodeType !== 3) n.after(e); else { const m = /^\s*\S+\s?/.exec(n.data); if (!m || m[0].length >= n.data.length) n.after(e); else root.insertBefore(e, n.splitText(m[0].length)); } }
      else { const p = skipEmpty(e.previousSibling, true); if (!p) return; if (p.nodeType !== 3) { if (p === root.firstChild) return; p.before(e); } else { const m = /\S+\s*$/.exec(p.data); if (!m || m.index === 0) p.before(e); else root.insertBefore(e, p.splitText(m.index)); } }
    } else {
      // the ¶ between the previous § and the next one, as (node, offset)
      const marks = (from, back) => { const out = []; for (let n = from; n; n = back ? n.previousSibling : n.nextSibling) { if (n.nodeType === 1 && n.classList.contains('s')) break; if (n.nodeType === 3) { const idx = []; for (let i = 0; i < n.data.length; i++) if (n.data[i] === ST.PARA) idx.push({ node: n, offset: i }); out.push(...(back ? idx.reverse() : idx)); } } return out; };
      const put = (m) => { const tail = m.node.splitText(m.offset + 1); root.insertBefore(e, tail); };
      if (dir > 0) { const m = marks(e.nextSibling, false)[0]; if (!m) return say('Pas de ¶ plus loin dans ce slide.'); put(m); }
      else { const list = marks(e.previousSibling, true); if (!list.length) return say('Pas de ¶ avant ce §.'); const r = d.createRange(); r.setStart(list[0].node, list[0].offset + 1); r.setEndBefore(e); const m = r.toString().trim() ? list[0] : list[1]; if (!m) return say('Ce § est déjà après la première phrase du slide précédent.'); put(m); }
    }
    e.scrollIntoView({ block: 'nearest' }); changed(lang); const tok = S.tokens[lang].tokens.find((x) => x.el === e); if (tok) { tok.lang = lang; S.quiet = performance.now() + 500; preview(tok, 'move'); }
  }
  let changeT = 0;
  function changed(lang) { if (scenario === FULL) ensureFork().catch(() => {}); clearTimeout(changeT); changeT = setTimeout(() => { scan(lang); paint(); drawSide(); }, 120); }
  function paint() {
    const d = held().filter(dirty), aside = d.filter((l) => !langs().includes(l)); B.save.disabled = !d.length;
    drawScn();
    B.lang.textContent = 'Texte ' + langs().map((l) => l.toUpperCase() + (dirty(l) ? ' •' : '')).join(' | ') + aside.map((l) => ' + ' + l.toUpperCase() + ' •').join(''); B.side.classList.toggle('on', S.pair);
    B.lang.title = aside.length ? 'Le texte ' + aside.join(', ').toUpperCase() + ' a été traduit automatiquement : il sera enregistré avec ; « Côte à côte » le montre.' : '';
    B.auto.classList.toggle('on', TR.on); B.auto.classList.toggle('off', !TR.on); B.auto.setAttribute('aria-pressed', TR.on ? 'true' : 'false');
    B.auto.title = 'Traduction automatique de l’autre langue' + (TR.on ? ' : active — quand le curseur quitte un passage modifié (autre passage, autre slide, clic hors du texte, enregistrement, ou 6 s sans frappe), le même passage de l’autre langue est traduit. Cliquer pour la couper.' : ' : coupée. Cliquer pour l’activer.');
    const rk = S.script ? S.script.chapters.filter((c) => c.retake).map((c) => c.id) : []; B.retake.textContent = rk.length ? 'voix à refaire : ' + rk.length : ''; B.retake.title = rk.length ? 'Narration remplacée, voix pas encore réenregistrée — ces slides se jouent sans voix enregistrée : ' + rk.join(', ') : '';
    B.voice.hidden = !window.LiveVoice; B.voice.textContent = S.speaking ? '■ Arrêter' : '▶ Écouter ce passage';
    if (d.length) say('modifié, à enregistrer');
  }
  function wire(lang) {
    const f = S.frames[lang], d = f.contentDocument, w = f.contentWindow;
    w.addEventListener('scroll', () => { if (performance.now() < (S.quietPair || 0) && lang !== S.active) return; onScroll(lang); }, { passive: true });
    // A scroll the reader makes (wheel, touch, scrollbar, keys) is never one of ours: it always moves the preview, even just after
    // the text was placed by the editor (opening, slide change, save).
    const mine = () => { S.quiet = 0; S.quietPair = 0; S.active = lang; };
    w.addEventListener('wheel', mine, { passive: true }); w.addEventListener('touchmove', mine, { passive: true }); d.documentElement.addEventListener('mousedown', (e) => { if (e.target === d.documentElement) mine(); });
    // The keys that move the caret: the caret drives the preview, not the scroll they cause.
    d.addEventListener('keydown', (e) => { if (/^(Page(Up|Down)|Home|End|Arrow(Up|Down|Left|Right))$/.test(e.key)) { S.active = lang; S.quiet = performance.now() + 700; } });
    d.addEventListener('selectionchange', () => { onCaret(lang); onSeat(lang); });
    d.addEventListener('mousedown', (e) => { if (e.target.closest && e.target.closest('.s,.c')) S.caretMute = performance.now() + 450; }); // a click on a § or a ◆ previews that token, not the caret next to it
    d.addEventListener('focusin', () => { S.active = lang; });
    // The slide change we asked for must not take the keyboard away from the text (the caret would stop in the middle of a move).
    w.addEventListener('blur', () => { setTimeout(() => { if (f.isConnected && !d.hasFocus()) { TR.at = null; flush(lang, null); autosave(); } }, 250); }); // the text lost the focus: its changed passages are translated, and saved
    w.addEventListener('blur', () => { if (performance.now() > S.keep) return; setTimeout(() => { const a = document.activeElement; if (S.on && f.isConnected && (!a || a === document.body || !panel.contains(a))) { w.focus(); d.body.focus({ preventScroll: true }); } }, 0); });
    d.addEventListener('click', (e) => {
      if (e.target.closest && e.target.closest('.e')) { e.preventDefault(); toggleHide(e.target.closest('.s').dataset.id); return; }
      S.active = lang; const t = e.target.closest ? e.target.closest('.s,.c') : null, list = scan(lang).tokens; let tok = null;
      if (t) { select(t); tok = list.find((x) => x.el === t); if (!d.hasFocus()) { w.focus(); d.body.focus({ preventScroll: true }); } } // a click on a § or a ◆ does not take the keyboard by itself
      else { select(null); S.caretMute = 0; onCaret(lang, true); }
      if (tok) { tok.lang = lang; preview(tok, 'click'); }
    });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); d.execCommand('insertText', false, ' ' + ST.PARA + ' '); return; }
      if ((e.key === 'Backspace' || e.key === 'Delete') && !e.altKey && !e.ctrlKey && !e.metaKey && keyPara(d, e.key === 'Backspace' ? -1 : 1)) { e.preventDefault(); return; }
      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && S.sel) { e.preventDefault(); move(e.key === 'ArrowLeft' ? -1 : 1); return; }
      if (e.altKey && e.code === 'KeyE') { e.preventDefault(); toggle(false); return; }
      if (saveKey(e)) return;
      if (e.altKey && e.code === 'KeyL' && window.LiveVoice) { e.preventDefault(); listen(); return; }
      if (e.key === 'Escape') select(null);
    });
    // Removing a § takes its slide out of the run: never without a yes.
    d.addEventListener('beforeinput', (e) => {
      if (!/^delete/.test(e.inputType || '')) return; const hit = [];
      (e.getTargetRanges ? e.getTargetRanges() : []).forEach((r) => { const range = d.createRange(); range.setStart(r.startContainer, r.startOffset); range.setEnd(r.endContainer, r.endOffset); d.querySelectorAll('.s').forEach((s) => { if (range.intersectsNode(s)) hit.push(s.dataset.id); }); });
      if (hit.length && !w.confirm('Supprimer le § de ' + hit.join(', ') + ' ?\nSon texte rejoint le slide précédent : cela revient à retirer ce slide du fil.')) e.preventDefault();
    });
    d.addEventListener('input', () => { changed(lang); typed(lang); autosave(3000); });
    d.addEventListener('paste', (e) => {
      e.preventDefault(); const html = e.clipboardData.getData('text/html'), frag = d.createDocumentFragment();
      if (/data-(ref|id)=/.test(html)) { const src = new DOMParser().parseFromString(html, 'text/html'); const walk = (n) => { if (n.nodeType === 3) frag.appendChild(d.createTextNode(n.data.replace(/\n/g, ' '))); else if (n.nodeType === 1) { if (n.dataset.id && S.order.includes(n.dataset.id)) frag.appendChild(sectEl(d, { id: n.dataset.id })); else if (n.dataset.ref) frag.appendChild(cueEl(d, n.dataset.ref)); else n.childNodes.forEach(walk); } }; src.body.childNodes.forEach(walk); }
      else frag.appendChild(d.createTextNode(e.clipboardData.getData('text/plain').replace(/\s*\n+\s*/g, ' ')));
      const s = d.getSelection(); if (!s.rangeCount) return; const r = s.getRangeAt(0); r.deleteContents(); const last = frag.lastChild; r.insertNode(frag); if (last) { r.setStartAfter(last); r.collapse(true); s.removeAllRanges(); s.addRange(r); } changed(lang); typed(lang);
    });
    d.addEventListener('drop', (e) => e.preventDefault());
  }
  // One text frame. A hidden one holds the other language once a translation went into it (it is saved with the rest).
  function frame(lang, hidden) {
    const f = el('iframe', { title: 'Texte ' + lang.toUpperCase(), 'data-lang': lang }); if (hidden) f.hidden = true; body.insertBefore(f, side.parentNode === body ? side : null); S.frames[lang] = f;
    const d = f.contentDocument; d.open(); d.write('<!doctype html><html lang="' + lang + '"><meta charset="utf-8"><style>' + FRAME_CSS + '</style><body contenteditable="true" spellcheck="true"></body></html>'); d.close(); const ln = d.createElement('div'); ln.id = 'line'; d.documentElement.appendChild(ln); fill(lang); wire(lang); return f;
  }
  // "Côte à côte": the other language is shown next to the text, or put away. Nothing typed is lost either way.
  function togglePair() {
    const o = other(uiLang()); S.pair = !S.pair;
    if (S.pair) { if (S.frames[o]) S.frames[o].hidden = false; else frame(o, false); const tok = S.cur; setTimeout(() => { if (S.pair && tok && S.frames[o]) follow(uiLang(), tok); }, 60); }
    else if (S.frames[o]) { if (dirty(o) || TR.typed[uiLang()]) S.frames[o].hidden = true; else { S.frames[o].remove(); delete S.frames[o]; delete S.tokens[o]; delete S.base[o]; delete TR.snap[o]; delete TR.hl[o]; } if (S.active === o) S.active = uiLang(); if (S.sel && !S.sel.isConnected) select(null); }
    paint(); drawSide();
  }
  const resetTr = () => { TR.gen++; TR.snap = {}; TR.typed = {}; TR.at = null; TR.chain = {}; TR.hl = {}; clearTimeout(TR.idle); }; // no translation of the text that goes away lands in the new one
  function build() {
    const keep = S.cur && S.cur.id; body.textContent = ''; S.frames = {}; S.tokens = {}; S.base = {}; select(null);
    resetTr();
    langs().forEach((lang) => frame(lang, false));
    body.appendChild(side); S.active = uiLang(); S.cur = null; S.last = null; paint(); drawSide();
    scrollToKey(keep || P.state().id || S.order[0]);
  }
  // The presenter of the page plays the script as the server has it now, without a rebuild or a reload.
  const takes = {}; // chapter id -> the recorded take the page had, with the text and cues it goes with (a revert brings it back)
  function patch(chapters) {
    chapters.forEach((c) => { const m = mem(c.id); if (!m) return; const text = JSON.stringify([m.fr, m.en]) !== JSON.stringify([c.fr, c.en]), cues = JSON.stringify(m.cues || []) !== JSON.stringify(c.cues || []);
      if (m.audio && !takes[c.id]) takes[c.id] = { key: JSON.stringify([m.fr, m.en, m.cues || []]), audio: JSON.parse(JSON.stringify(m.audio)) };
      const back = takes[c.id] && !c.retake && takes[c.id].key === JSON.stringify([c.fr, c.en, c.cues || []]);
      if (back) { m.fr = c.fr; m.en = c.en; if (c.cues.length) m.cues = c.cues; else delete m.cues; if (c.subsAlt) m.subsAlt = c.subsAlt; else delete m.subsAlt; delete m.retake; m.audio = JSON.parse(JSON.stringify(takes[c.id].audio)); return; }
      m.fr = c.fr; m.en = c.en; if (c.cues.length) m.cues = c.cues; else delete m.cues; if (c.subsAlt) m.subsAlt = c.subsAlt; else delete m.subsAlt; if (c.retake) m.retake = true; else delete m.retake;
      if (text) delete m.audio; else if (cues && m.audio) for (const l in m.audio) delete m.audio[l].cueAt; });
    if (P.refresh) P.refresh();
  }
  async function load() {
    say('chargement…');
    try { const j = await call('/script?scenario=' + scenario); if (j.error) throw new Error(j.error); S.script = { chapters: j.chapters }; S.rev = j.rev; S.order = orderAll(); patch(j.chapters); build(); hold(''); say(''); SA.list().then((l) => { S.scn = l; drawScn(); }, () => {}); }
    catch (e) { say(''); alertBox('Éditeur indisponible', [String(e.message || e)]); }
  }
  // The ONE save. It never asks which kind of save: section by section, it takes the way that keeps the recorded voice playing.
  //   1. a section where only ◆ moved (same words): mode "script" on that section alone — an action of the script, voice untouched;
  //   2. the sections whose text changed: mode "subs" (the take keeps playing, the subtitles show the new text; listed by
  //      presenter/tools/subs-alt.mjs as voices to record again); when the server refuses that for a change of structure
  //      (a § removed, a slide that had no text…), mode "script" on those sections alone (flagged for a new take).
  // Sections that did not change are never sent in mode "script": it would turn their alternative subtitles into narration.
  // auto: the automatic save (the caret left a changed passage, the text lost the focus, the editor closes, or 3 s without a
  // key). It never asks nor opens a box: what needs a yes (something removed) or is refused stays in the page, the save icon
  // says why (hold) and the click on it, or Ctrl+S, asks as usual.
  let saving = false, autoT = 0, heldWhy = '', autoOn = true; // autoOn: DeckEditor.autoSave(false) leaves the save to the icon and Ctrl+S (the e2e checks that way alone)
  const hold = (why) => { heldWhy = why || ''; B.save.classList.toggle('hold', !!why); B.save.title = why ? 'Enregistrer (Ctrl+S) — pas enregistré automatiquement : ' + why : 'Enregistrer (Ctrl+S) — l’enregistrement est aussi automatique'; B.save.setAttribute('aria-label', B.save.title); };
  const autosave = (ms) => { clearTimeout(autoT); if (autoOn) autoT = setTimeout(() => { if (held().some(dirty)) save(true); }, ms || 0); };
  async function save(auto) {
    if (saving) return; saving = true; clearTimeout(autoT);
    try { await saveNow(!!auto); } finally { saving = false; if (auto && !heldWhy && S.on && held().some(dirty)) autosave(3000); } // typed while it was saving
  }
  async function saveNow(auto) {
    // The passages still waiting for their translation go first (both languages are saved together), but a translation that
    // fails or does not answer (gateway down) never holds the save: 4 s at most, then the text is saved as it is.
    try { await Promise.race([settle(), new Promise((done) => setTimeout(done, 4000))]); } catch (e) { /* the translation says so in its own status */ }
    const which = held().filter(dirty); if (!which.length) return; const docs = {}, loose = [];
    try { await ensureFork(); } catch (e) { return; } // full-track is never written from the editor
    which.forEach((l) => { docs[l] = read(l); if (S.tokens[l].loose) loose.push(l.toUpperCase()); });
    if (loose.length) { const why = 'du texte se trouve avant le premier § (' + loose.join(', ') + ') : placez-le après un §.'; hold(why); return auto ? say('à enregistrer à la main') : alertBox('Texte avant le premier §', [why]); }
    const words = (s) => s.text.split(ST.CUE).join('').replace(/\s+/g, ' ').trim(), cueIds = new Set(), textIds = new Set();
    which.forEach((l) => { const was = JSON.parse(S.base[l]), wasBy = Object.fromEntries(was.map((s) => [s.id, s])), nowBy = Object.fromEntries(docs[l].map((s) => [s.id, s]));
      docs[l].forEach((s) => { const b = wasBy[s.id]; if (!b || words(b) !== words(s)) textIds.add(s.id); else if (JSON.stringify(b) !== JSON.stringify(s)) cueIds.add(s.id); });
      was.forEach((s) => { if (!nowBy[s.id]) textIds.add(s.id); }); });
    textIds.forEach((id) => cueIds.delete(id));
    const only = (ids) => Object.fromEntries(which.map((l) => [l, docs[l].filter((s) => ids.has(s.id))])), done = []; let refused = false;
    const stop = (why, title, lines) => { refused = true; hold(why); if (auto) say('à enregistrer à la main'); else { say(why); alertBox(title, lines); } return null; };
    if (!auto) { msg.hidden = true; say('vérification…'); }
    // One call of the route, checked first; → the answer, or null (nothing to do, refused, or not confirmed).
    const step = async (mode, d, shown, quiet) => {
      const body0 = { scenario, mode, docs: d, shown }, dry = await call('/script/save', { ...body0, dryRun: true });
      if (dry.error) throw new Error(dry.error);
      if (dry.errors && dry.errors.length) return quiet ? { unfit: true } : stop('refusé : ' + dry.errors.join(' '), 'Enregistrement refusé', dry.errors);
      if (!dry.changes.length) return null;
      const what = [...new Set(dry.changes.map((c) => c.chapter + (c.lang ? ' ' + c.lang : '') + (c.kind === 'cues' ? ' (actions)' : '')))];
      if (dry.confirm.length && auto) { refused = true; hold('à confirmer : ' + dry.confirm.join(' ')); say('à confirmer : cliquez sur l’icône d’enregistrement'); return null; }
      if (dry.confirm.length && !(await ask('Enregistrer dans « ' + scenario + ' »', [...what].concat(dry.warnings.length ? ['', 'À noter :', ...dry.warnings] : [], ['', 'À CONFIRMER :', ...dry.confirm]), 'Enregistrer'))) { refused = true; say('annulé'); return null; } // asked only when something is removed
      const r = await call('/script/save', { ...body0, confirmed: true }); if (r.error) throw new Error(r.error);
      if (!r.ok) { const errs = r.errors && r.errors.length ? r.errors : ['Le serveur n’a rien enregistré.']; return stop('refusé : ' + errs.join(' '), 'Enregistrement refusé', errs); }
      S.script = { chapters: r.chapters }; S.rev = r.rev; done.push(...what); return r;
    };
    try {
      if (cueIds.size) await step('script', only(cueIds), [...cueIds]);
      if (!refused && textIds.size) { const r = await step('subs', docs, S.order, true); if (r && r.unfit) await step('script', only(textIds), [...textIds]); }
      if (refused && !done.length) return;
      if (!done.length) { hold(''); return say(auto ? '' : 'aucun changement'); }
      patch(S.script.chapters); if (!refused) hold('');
      // The text is drawn again as the server keeps it, in the same frames (place and caret kept) — unless a key was typed
      // meanwhile, or something is held back: then what was saved is the new base and the text is left alone.
      if (!refused && S.on && which.every((l) => JSON.stringify(read(l)) === JSON.stringify(docs[l]))) redraw();
      else if (!refused) { which.forEach((l) => { S.base[l] = JSON.stringify(docs[l]); }); paint(); }
      const said = 'enregistré · ' + new Set(done).size + ' changement(s)'; say(said); if (auto) setTimeout(() => { if (B.status.textContent === said) say(''); }, 2500);
    } catch (e) { const why = String(e.message || e); say('non enregistré : ' + why); hold(why); if (!auto) alertBox('Non enregistré', [why, '', 'Rien n’est perdu : le texte reste dans la page, l’icône d’enregistrement reste orange.']); }
  }
  // ---------- hidden slides: an eye at the left of each § ----------
  // The list is the scenario's "hidden" (slide ids and chapter ids), as the deck page holds it. A hidden chapter stays in the
  // text, greyed and still editable; the deck does not show it (order, presenter, autoplay) and the preview does not go there.
  const hiddenList = () => (window.PRESENTER_SCENARIO && window.PRESENTER_SCENARIO.hidden) || [];
  function isHidden(id) { const h = hiddenList(); return h.includes(id) || h.includes(String(id).split('/')[0]); }
  const orderAll = () => Deck.items().filter((x) => x.on || isHidden(x.s + '/' + x.v)).map((x) => x.s + '/' + x.v);
  function grey(lang, sects) {
    const f = S.frames[lang], w = f && f.contentWindow; if (!w || !w.CSS || !w.CSS.highlights || !w.Highlight) return; const d = f.contentDocument, rs = [];
    sects.forEach((s, k) => { if (!isHidden(s.id) || !s.el.isConnected) return; const r = d.createRange(); r.setStartAfter(s.el); const nx = sects[k + 1]; if (nx && nx.el.isConnected) r.setEndBefore(nx.el); else r.setEnd(d.body, d.body.childNodes.length); rs.push(r); });
    w.CSS.highlights.set('ed-off', new w.Highlight(...rs));
  }
  function drawEyes() { for (const l in S.frames) { const d = S.frames[l].contentDocument; d.querySelectorAll('.s').forEach((e) => { const off = isHidden(e.dataset.id), eye = e.querySelector('.e'); e.classList.toggle('off', off); if (eye) { eye.title = off ? 'Afficher ce slide dans ce scénario' : 'Masquer ce slide dans ce scénario'; eye.innerHTML = '<svg viewBox="0 0 24 24">' + (off ? ICON.eyeOff : ICON.eye) + '</svg>'; } }); scan(l); } }
  // One click on the eye: saved through the scenario route, applied at once (no reload). In full-track, it forks first.
  async function toggleHide(id) {
    try {
      await ensureFork(); const h = hiddenList(), slide = id.split('/')[0], target = h.includes(slide) ? slide : id, on = !h.includes(target); // a whole slide hidden by hand: its eye shows it all again
      const j = await SA.hide(scenario, target, on); S.scn = j.scenarios || S.scn; const now = (S.scn.find((x) => x.name === scenario) || {}).hidden || [];
      if (window.PRESENTER_SCENARIO) window.PRESENTER_SCENARIO.hidden = now; if (Deck.hide) Deck.hide(now); S.last = null; drawEyes(); drawScn();
      const g = await call('/script?scenario=' + scenario); if (!g.error) S.rev = g.rev; // the hidden list is in the same file as the text
      say(on ? 'masqué dans ce scénario : ' + target : 'affiché : ' + target);
    } catch (e) { alertBox('Slide non masqué', [String(e.message || e)]); }
  }
  // ---------- the scenario: fork, rename in place ----------
  const names = () => (S.scn.length ? S.scn.map((x) => x.name) : (window.PRESENTER_SCENARIO || { list: [FULL] }).list.slice());
  function drawScn() {
    const base = scenario === FULL; B.del.disabled = base; B.del.title = base ? 'Le scénario de base ne se supprime pas' : 'Supprimer ce scénario (annulable quelques secondes)'; B.del.setAttribute('aria-label', B.del.title);
    if (document.activeElement !== B.name) { B.name.value = scenario; B.name.classList.remove('bad'); }
    B.name.readOnly = base; B.name.title = base ? 'full-track est le scénario de base (presenter/script.json) : il garde son nom et n’est jamais modifié ici. Tapez dans le texte ou cliquez sur l’icône de fork : une copie est créée, à renommer ici.' : 'Nom du scénario — cliquer pour le renommer (Entrée valide, Échap annule ; minuscules, chiffres et tirets)';
  }
  // The page now edits (and plays) that scenario: URL, the deck's own list, and the revision of its file. Nothing is reloaded.
  async function adopt(name, was) {
    try { if (was !== name && scenario !== name) sessionStorage.setItem('kd-scenario-prev', scenario); } catch (e) { /* private mode */ }
    scenario = name; const sc = window.PRESENTER_SCENARIO;
    if (sc) { sc.list = sc.list.filter((x) => x !== was || x === FULL); if (!sc.list.includes(name)) sc.list.push(name); sc.name = name; sc.asked = name; if (Deck.scenarios) Deck.scenarios(); }
    try { history.replaceState(history.state, '', scenarioUrl(name)); } catch (e) { /* URL not writable */ }
    const j = await call('/script?scenario=' + name); if (j.error) throw new Error(j.error); S.rev = j.rev; S.scn = await SA.list().catch(() => S.scn); drawScn();
  }
  // full-track is the committed base: the first change forks it. One fork at a time; the text being typed is left alone.
  let forking = null;
  function ensureFork() {
    if (scenario !== FULL) return forking || Promise.resolve(scenario);
    if (!forking) forking = (async () => { const to = freeName('new-scenario', (await SA.list()).map((x) => x.name)); await SA.clone(FULL, to); await adopt(to, null); notice('Copie créée : ' + to + ' — renommez-la dans la barre'); return to; })()
      .then((n) => { forking = null; return n; }, (e) => { forking = null; alertBox('Copie du scénario impossible', [String(e.message || e), 'full-track n’est pas modifié ; rien n’est enregistré.']); throw e; });
    return forking;
  }
  async function fork() {
    try {
      if (scenario === FULL) { await ensureFork(); } else { const was = scenario, to = freeName(was.replace(/-\d+$/, '') + '-2', (await SA.list()).map((x) => x.name)); await SA.clone(was, to); await adopt(to, null); notice('Copie créée : ' + to + ' (de ' + was + ') — renommez-la dans la barre'); }
      B.name.focus(); B.name.select();
    } catch (e) { if (scenario !== FULL) alertBox('Copie du scénario impossible', [String(e.message || e)]); }
  }
  // ---------- another scenario, in place ----------
  // Picked in the scenario menu (deck/deck.js: Deck.scenarioGo), after a delete or its undo. Nothing is reloaded and the mode stays
  // as it is. What changes: the script the presenter plays (texts, cues, takes: the scenario's own build), the running order of
  // the deck (dropped and hidden chapters), the URL and, in "Éditable", the text of the frames already there (each keeps its
  // place on the current § and its caret).
  const srcOf = (file) => { const s = [...document.scripts].find((x) => new RegExp('(^|/)' + file + '(\\?|$)').test(x.getAttribute('src') || '')); return s ? s.src.replace(/\?.*$/, '') : ''; };
  // The build of that scenario, as presenter/scenario.js loads it with the page. → null when it is not there (the texts are then patched alone).
  async function built(name) {
    const url = name === FULL ? srcOf('script-data\\.js') : srcOf('scenario\\.js').replace(/[^/]*$/, '') + 'scenarios/' + name + '/script-data.js'; if (!url) return null;
    try { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) return null; const t = await r.text(); return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch (e) { return null; }
  }
  // The caret as "that many characters after this §", to put it back in a text drawn again.
  function caretAt(lang) {
    const d = S.frames[lang].contentDocument, sel = d.getSelection(); if (!sel || !sel.rangeCount || !d.body.contains(sel.focusNode)) return null;
    const r = d.createRange(); let at = null; d.querySelectorAll('.s').forEach((s) => { r.setStartAfter(s); r.collapse(true); if (r.comparePoint(sel.focusNode, sel.focusOffset) >= 0) at = s; }); if (!at) return null;
    r.setStartAfter(at); r.setEnd(sel.focusNode, sel.focusOffset); return { id: at.dataset.id, n: r.toString().length };
  }
  function caretTo(lang, c) {
    const d = S.frames[lang].contentDocument, s = c && [...d.querySelectorAll('.s')].find((e) => e.dataset.id === c.id); if (!s) return;
    const r = d.createRange(); r.setStartAfter(s); let left = c.n;
    for (let n = s.nextSibling; n && !(n.nodeType === 1 && n.classList.contains('s')); n = n.nextSibling) { const len = n.textContent.length; if (n.nodeType === 3 && left <= len) { r.setStart(n, left); break; } left -= len; r.setStartAfter(n); }
    r.collapse(true); S.caretMute = performance.now() + 450; const sel = d.getSelection(); sel.removeAllRanges(); sel.addRange(r); // the caret is put back, it did not move: no preview
  }
  // The frames that are there, filled again from S.script: no frame is removed nor made, so nothing blinks.
  function redraw() {
    const key = (S.cur && S.cur.id) || P.state().id, seat = {}, sect = (l) => S.tokens[l].sects.find((x) => x.id === key);
    held().forEach((l) => { const s = sect(l); seat[l] = { top: s ? s.el.getBoundingClientRect().top : null, caret: caretAt(l) }; });
    select(null); resetTr();
    held().forEach((l) => { const f = S.frames[l];
      if (!langs().includes(l)) { f.remove(); delete S.frames[l]; delete S.tokens[l]; delete S.base[l]; return; } // put away: it only held the translation of a text that is gone
      fill(l); S.quiet = performance.now() + 700; const s = sect(l); if (s && seat[l].top != null) f.contentWindow.scrollBy(0, s.el.getBoundingClientRect().top - seat[l].top);
      caretTo(l, seat[l].caret); });
    if (!S.frames[S.active]) S.active = uiLang(); S.cur = null; S.last = null; paint();
    const tok = S.tokens[S.active].tokens.find((x) => x.type === 'sect' && x.id === key);
    if (tok) { tok.lang = S.active; S.cur = tok; caption(tok); mark(tok); drawSide(); } else { drawSide(); scrollToKey(P.state().id || S.order[0]); }
  }
  let switching = false;
  // force: without asking about unsaved changes (the scenario they belong to was just deleted).
  async function switchTo(name, force) {
    if (switching || name === scenario) return; switching = true;
    try {
      if (!force && S.on && held().some(dirty) && !(await ask('Changer de scénario', ['« ' + scenario + ' » a des modifications non enregistrées : elles seront perdues en passant à « ' + name + ' ».'], 'Changer sans enregistrer'))) return;
      say('chargement…');
      const [list, j, data] = await Promise.all([SA.list(), call('/script?scenario=' + name), built(name)]); if (j.error) throw new Error(j.error);
      const row = list.find((x) => x.name === name); if (!row) throw new Error('scénario inconnu : ' + name);
      // the same chapter objects are filled again: the presenter and the sync keep theirs
      if (data) data.chapters.forEach((c) => { const m = mem(c.id); if (!m) { window.PRESENTER_SCRIPT.chapters.push(c); return; } for (const k in m) delete m[k]; Object.assign(m, c); });
      for (const k in takes) delete takes[k];
      scenario = name; S.scn = list; const sc = window.PRESENTER_SCENARIO;
      if (sc) { sc.name = sc.asked = name; sc.list = list.map((x) => x.name); sc.drop = row.dropped || []; }
      if (Deck.hide) Deck.hide(row.hidden || []); if (Deck.scenarios) Deck.scenarios();
      try { history.replaceState(history.state, '', scenarioUrl(name)); } catch (e) { /* URL not writable */ }
      S.script = { chapters: j.chapters }; S.rev = j.rev; patch(j.chapters); drawScn();
      if (S.on) { S.order = orderAll(); redraw(); } hold(''); say('');
    } catch (e) { say(''); if (S.on) alertBox('Changement de scénario impossible', [String(e.message || e)]); else location.assign(scenarioUrl(name)); } // "Sous-titres" has no box to say it: the page loads on that scenario
    finally { switching = false; }
  }
  Deck.scenarioGo = (name) => switchTo(name); // a promise: the sync roles wait for it (presenter/src/sync.js)
  // The trash: one click deletes the scenario (the server keeps its content in a trash folder) and the page goes, in place, to
  // the scenario used before, else full-track. For a few seconds, a notice offers "Annuler", which puts it back and returns to it.
  async function removeScenario() {
    if (scenario === FULL) return; const was = scenario; let prev = FULL; try { prev = sessionStorage.getItem('kd-scenario-prev') || FULL; sessionStorage.removeItem('kd-scenario-prev'); } catch (e) { prev = FULL; }
    try { const j = await SA.remove(was), left = (j.scenarios || []).map((x) => x.name); await switchTo(prev !== was && left.includes(prev) ? prev : FULL, true); offerUndo(was); }
    catch (e) { alertBox('Suppression impossible', [String(e.message || e)]); }
  }
  function offerUndo(name) {
    const b = el('button', { type: 'button', id: 'ed-undo' }, 'Annuler'); note.textContent = '« ' + name + ' » supprimé —'; note.append(b); note.hidden = false; clearTimeout(noteT); noteT = setTimeout(() => { note.hidden = true; }, 6000);
    b.addEventListener('click', async () => { note.hidden = true; try { await SA.restore(name); await switchTo(name, true); } catch (e) { alertBox('Restauration impossible', [String(e.message || e), 'Le contenu supprimé est gardé dans presenter/private/scenarios-trash/' + name + '.json.']); } });
  }
  // The name, renamed in place.
  let renaming = false;
  B.name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); B.name.blur(); } else if (e.key === 'Escape') { e.preventDefault(); B.name.value = scenario; B.name.classList.remove('bad'); say(''); B.name.blur(); } });
  B.name.addEventListener('input', () => { const v = B.name.value.toLowerCase().replace(/[\s_]+/g, '-'); if (v !== B.name.value) B.name.value = v; const err = nameError(v, names(), scenario); B.name.classList.toggle('bad', !!err); say(err); });
  B.name.addEventListener('blur', async () => {
    const to = B.name.value, was = scenario; if (renaming || scenario === FULL || to === was) { B.name.value = scenario; B.name.classList.remove('bad'); return; }
    const err = nameError(to, names(), was); if (err) { B.name.value = was; B.name.classList.remove('bad'); return say('nom gardé (' + err + ')'); }
    renaming = true; try { await SA.rename(was, to); await adopt(to, was); say('renommé : ' + to); } catch (e) { B.name.value = was; alertBox('Renommage impossible', [String(e.message || e)]); } renaming = false; drawScn();
  });
  // ▶ the cloned voice (window.LiveVoice, when the page has it) reads ONE chunk: the text between the ¶ before the caret and the ¶ after it.
  function listen() {
    const LV = window.LiveVoice; if (!LV) return; if (S.speaking) { LV.stop(); return; }
    const lang = S.active && S.frames[S.active] ? S.active : uiLang(), all = scan(lang), c = caretTok(lang);
    let sect = c ? c.sect : null, i = c ? c.i : 0;
    if (!sect && S.cur) { sect = all.sects.find((x) => x.id === S.cur.id) || null; i = S.cur.type === 'para' ? S.cur.i + 1 : S.cur.i; } // no caret in the text: the instant on screen
    if (!sect) return;
    const p = ST.parseSection(sect.text, sect.refs), raw = sect.text.split(ST.PARA).filter((x) => x.split(ST.CUE).join('').trim()); if (!p.sents.length) return say('rien à lire ici');
    i = Math.max(0, Math.min(i, p.sents.length - 1));
    const cues = p.marks.filter((m) => m.i === i).map((m) => ({ ref: m.ref, id: sect.id, i })), segs = [{ text: cues.length ? (raw[i] || p.sents[i]) : p.sents[i], cues }];
    S.speaking = true; paint(); say('synthèse…');
    const tokOf = (pred) => { const t = S.tokens[lang].tokens.find(pred); if (t) t.lang = lang; return t; };
    LV.speak(segs, { lang, fallback: 'text',
      onState: (st) => say(st === 'synth' ? 'synthèse…' : st === 'play' ? 'lecture · passage ' + (i + 1) + '/' + p.sents.length : ''),
      onSegment: () => { const t = i ? tokOf((x) => x.type === 'para' && x.sect.id === sect.id && x.i === i - 1) : tokOf((x) => x.type === 'sect' && x.id === sect.id); if (t) { S.quiet = performance.now() + 600; preview(t, 'voice'); cap.lastChild.textContent = p.sents[i] || ''; } },
      onCue: (q) => { const t = q && q.ref ? tokOf((x) => x.type === 'cue' && x.ref === q.ref) : null; if (t) preview(t, 'voice'); }
    }).then((r) => { say(r && r.silent ? 'voix indisponible : texte seul' : ''); }, (e) => { alertBox('Voix indisponible', [String((e && e.message) || e)]); }).then(() => { S.speaking = false; paint(); });
  }

  // ---------- automatic translation ----------
  // The passages of every section of a language: the text between two ¶, with the ◆ it holds. → { id: [{ raw, clean, refs }] }
  function passages(lang) {
    const out = {};
    scan(lang).sects.forEach((s) => { let n = 0; const list = s.text.split(ST.PARA).map((raw) => { const k = raw.split(ST.CUE).length - 1, refs = s.refs.slice(n, n + k); n += k; return { raw: ST.tidy(raw), clean: ST.tidy(raw.split(ST.CUE).join('')), refs }; }); if (!list[list.length - 1].clean) list.pop(); out[s.id] = list; });
    return out;
  }
  const trNote = (state, text, title) => { B.tr.dataset.state = state; B.tr.textContent = text || ''; B.tr.title = (title || '') + (state === 'down' || state === 'error' ? ' — cliquer pour réessayer' : ''); };
  function autoTranslate(on) {
    TR.on = !!on; try { window.localStorage.setItem('ed-autotr', TR.on ? '1' : '0'); } catch (e) { /* private window */ }
    clearTimeout(TR.idle); TR.typed = {}; TR.at = null; if (TR.on) held().forEach((l) => { TR.snap[l] = passages(l); }); // only what is typed from now on is translated
    trNote('', '', ''); paint();
  }
  // A key was typed in `lang`: its passages are looked at when the caret leaves the one being typed, or after 6 s without a key.
  function typed(lang) { if (!TR.on) return; TR.typed[lang] = true; clearTimeout(TR.idle); TR.idle = setTimeout(() => flush(lang, null), 6000); }
  // The passage the caret is in: when it changes, the passages left behind are translated.
  let seatT = 0;
  function onSeat(lang) {
    if (!S.on) return; clearTimeout(seatT);
    seatT = setTimeout(() => {
      const f = S.frames[lang]; if (!f || !f.contentDocument.hasFocus()) return; const c = caretTok(lang); if (!c) return;
      const now = { lang, id: c.id, i: c.i }, was = TR.at; TR.at = now; if (was && was.lang === now.lang && was.id === now.id && was.i === now.i) return;
      held().forEach((l) => flush(l, l === lang ? now : null)); if (was) autosave(); // the caret left a passage (not: it just came into the text)
    }, 120);
  }
  // What changed in `lang` since its last look, section by section: the passages before and after the change are left alone, the
  // ones in between are translated (`skip` = the passage the caret is in: a change that holds it waits until the caret leaves).
  function flush(lang, skip) {
    if (!TR.on || !S.on || !TR.typed[lang] || !S.frames[lang] || !TR.snap[lang]) return;
    const cur = passages(lang), snap = TR.snap[lang]; let wait = false;
    for (const id in cur) {
      const a = snap[id] || [], b = cur[id]; let p = 0, s = 0;
      while (p < a.length && p < b.length && a[p].clean === b[p].clean) p++;
      while (s < a.length - p && s < b.length - p && a[a.length - 1 - s].clean === b[b.length - 1 - s].clean) s++;
      if (p === a.length && p === b.length) continue;
      if (skip && skip.id === id && skip.i >= p && skip.i < Math.max(b.length - s, p + 1)) { wait = true; continue; }
      snap[id] = b; const job = { lang, id, old: a, cur: b, p, s, gen: TR.gen };
      TR.chain[id] = (TR.chain[id] || Promise.resolve()).then(() => translate(job)).catch((e) => { console.error(e); trNote('error', 'traduction : erreur', String((e && e.message) || e)); });
    }
    TR.typed[lang] = wait; if (!wait) clearTimeout(TR.idle);
  }
  // Every changed passage is sent, and the answers are waited for (before a save).
  async function settle() { if (!TR.on) return; clearTimeout(TR.idle); held().forEach((l) => flush(l, null)); const jobs = Object.values(TR.chain); if (jobs.length) await Promise.all(jobs); }
  // The range of `cnt` passages of a section from passage `from` (their ¶ included); cnt 0 = the place where passage `from` starts.
  function span(lang, id, from, cnt) {
    const d = S.frames[lang].contentDocument, all = scan(lang), sect = all.sects.find((x) => x.id === id); if (!sect || !sect.el.isConnected) return null;
    const paras = all.tokens.filter((t) => t.type === 'para' && t.sect === sect), r = d.createRange();
    const tail = () => { let n = sect.el.nextSibling; while (n && !(n.nodeType === 1 && n.classList.contains('s'))) n = n.nextSibling; if (n) r.setEndBefore(n); else r.setEnd(d.body, d.body.childNodes.length); }; // the end of the section
    const a = from ? paras[from - 1] : null; let open = false; // open: the passage before has no ¶ yet
    if (!from) r.setStartAfter(sect.el); else if (a) r.setStart(a.node, a.offset + 1); else { tail(); r.collapse(false); open = true; }
    if (!open) { const z = cnt ? paras[from + cnt - 1] : null; if (!cnt) r.collapse(true); else if (z) r.setEnd(z.node, z.offset + 1); else tail(); }
    return { r, d, open };
  }
  // The colour of a passage being translated / translated / not translated (CSS highlights: nothing is added to the text).
  function glow(lang, range, kind) {
    const f = S.frames[lang], w = f && f.contentWindow; if (!w || !w.CSS || !w.CSS.highlights || !w.Highlight) return;
    const h = TR.hl[lang] = TR.hl[lang] || {}; for (const k of ['wait', 'done', 'err']) { if (!h[k]) { h[k] = new w.Highlight(); w.CSS.highlights.set('tr-' + k, h[k]); } if (range) h[k].delete(range); }
    if (range && kind) h[kind].add(range);
  }
  // Puts `list` ([{ text, refs }], one per passage) in place of `cnt` passages of a section. An action stays once in the text:
  // a ◆ that comes with the translation leaves the place it had, a ◆ of the replaced passages that is not in it is kept after them.
  function put(lang, id, from, cnt, list) {
    const x = span(lang, id, from, cnt); if (!x) return null; const { r, d } = x, want = new Set(list.flatMap((p) => p.refs.filter(Boolean)));
    const gone = [...d.querySelectorAll('.c')].filter((e) => r.intersectsNode(e)).map((e) => e.dataset.ref).filter((ref) => ref && !want.has(ref));
    r.deleteContents(); d.querySelectorAll('.c').forEach((e) => { if (want.has(e.dataset.ref)) e.remove(); });
    const frag = d.createDocumentFragment(); if (x.open) frag.appendChild(d.createTextNode(' ' + ST.PARA));
    list.forEach((p) => { let n = 0; p.text.split(ST.CUE).forEach((part, j) => { if (j) { const ref = p.refs[n++]; frag.appendChild(ref ? cueEl(d, ref) : d.createTextNode(ST.CUE)); } frag.appendChild(d.createTextNode((j ? '' : ' ') + part)); }); frag.appendChild(d.createTextNode(' ' + ST.PARA)); });
    gone.forEach((ref) => frag.appendChild(cueEl(d, ref)));
    const first = frag.firstChild, last = frag.lastChild; r.insertNode(frag); if (first && last) { r.setStartBefore(first); r.setEndAfter(last); }
    return r;
  }
  async function translate(job) {
    const { lang: L, id, old, cur, p, s } = job, T = other(L), live = () => job.gen === TR.gen && S.on; if (!live()) return;
    if (!S.frames[T]) frame(T, true); // the other language is not on screen: it gets a hidden frame, saved with the rest
    const tgt = passages(T)[id]; if (!tgt) return; // that § is not in the other text
    const n = old.length - s - p, same = tgt.length === old.length, one = same && cur.length - s - p === n; // one: the same passages, changed in place
    let from = same ? p : 0, cnt = same ? n : tgt.length, items = (same ? cur.slice(p, cur.length - s) : cur).map((seg, k) => ({ seg, j: from + k })); // not cut the same way: the whole slide
    // A passage that is itself a translation made here: its hand correction is kept and is not sent back to its source language.
    if (one) items = items.filter((it) => { if (it.seg.clean === old[it.j].clean) return false; if (!TR.auto.has(L + '|' + id + '|' + old[it.j].clean)) return true; TR.auto.add(L + '|' + id + '|' + it.seg.clean); return false; });
    const work = items.filter((it) => it.seg.clean); if (!work.length && one) return;
    const where = T.toUpperCase() + ' · § ' + id + (work.length === 1 ? ' · passage ' + (work[0].j + 1) : work.length ? ' · ' + work.length + ' passages' : ''), wait = span(T, id, from, cnt);
    const fail = (state, text) => { if (!live()) return; if (wait) glow(T, wait.r, wait.r.collapsed ? null : 'err'); if (TR.snap[L] && TR.snap[L][id] === cur) TR.snap[L][id] = old; trNote(state, text, where); }; // asked again with the next change of that slide
    if (work.length) {
      if (wait) glow(T, wait.r, wait.r.collapsed ? null : 'wait'); trNote('wait', 'traduction…', where);
      let r; try { r = await call('/translate', { scenario, chapter: id, from: L, to: T, segments: work.map((it) => ({ text: it.seg.raw, before: (cur[it.j - 1] || {}).clean || '', after: (cur[it.j + 1] || {}).clean || '', was: one && tgt[it.j] ? tgt[it.j].clean : '' })) }); }
      catch (e) { r = { ok: false, code: 'error', error: 'traduction : erreur — ' + String((e && e.message) || e) }; }
      if (!live()) return;
      if (!r || !r.ok || !Array.isArray(r.segments) || r.segments.length !== work.length) return fail(r && r.code === 'gateway-down' ? 'down' : 'error', (r && r.error) || 'traduction : erreur');
      work.forEach((it, k) => { it.out = ST.tidy(String(r.segments[k].text || '')); it.model = r.model; });
      const now = passages(T)[id]; if (!now || now.length !== tgt.length) return fail('error', 'traduction non appliquée : le texte ' + T.toUpperCase() + ' de ce slide a changé entre-temps');
    }
    if (wait) glow(T, wait.r, null);
    const done = one ? work.map((it) => put(T, id, it.j, 1, [{ text: it.out, refs: it.seg.refs }])) : [put(T, id, from, cnt, items.map((it) => ({ text: it.seg.clean ? it.out : it.seg.raw, refs: it.seg.refs })))];
    done.forEach((r) => { if (r) glow(T, r, 'done'); });
    work.forEach((it) => TR.auto.add(T + '|' + id + '|' + ST.tidy(it.out.split(ST.CUE).join(''))));
    (TR.snap[T] = TR.snap[T] || {})[id] = passages(T)[id] || []; paint(); drawSide();
    trNote('done', 'traduit', where + (work[0] && work[0].model ? ' · ' + work[0].model : ''));
  }
  // ---------- the switch ----------
  // Ctrl+S / Cmd+S saves (never the browser's "save page"), wherever the keyboard is while the editor is open. → true when it was that key
  const saveKey = (e) => { if (!(e.ctrlKey || e.metaKey) || e.altKey || e.code !== 'KeyS') return false; e.preventDefault(); e.stopPropagation(); save(); return true; };
  function toggle(on) {
    on = on == null ? !S.on : on; if (on === S.on) return; S.on = on; document.body.classList.toggle('ed-on', on); bSubs.classList.toggle('on', !on); bEdit.classList.toggle('on', on);
    if (on) { tools.prepend(sw); if (P.state().playing) P.pause(); load(); } else { document.body.appendChild(sw); if (S.speaking && window.LiveVoice) window.LiveVoice.stop(); S.pending = null; clearTimeout(TR.idle); held().forEach((l) => flush(l, null)); autosave(); }
    window.dispatchEvent(new Event('resize'));
  }
  bSubs.addEventListener('click', () => toggle(false)); bEdit.addEventListener('click', () => toggle(true)); bSubs.classList.add('on');
  window.addEventListener('keydown', (e) => {
    if (S.on && saveKey(e)) return;
    if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyE') { e.preventDefault(); e.stopPropagation(); toggle(); }
    // the deck took the keyboard back (slide change): Alt+arrows still move the selected § or ◆, never the deck
    else if (S.on && S.sel && e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); e.stopPropagation(); move(e.key === 'ArrowLeft' ? -1 : 1); }
  }, true);
  window.addEventListener('beforeunload', (e) => { if (S.on && held().some(dirty)) { e.preventDefault(); e.returnValue = ''; } });
  // A subtitle that is an alternative text carries a small mark (local only).
  const subs = document.getElementById('pz-subs');
  if (subs) { setInterval(() => { const s = P.state(), c = s.id && mem(s.id); subs.classList.toggle('ed-alt', !!(c && c.subsAlt && c.subsAlt[s.subs] && s.subtitle)); }, 300); }
  window.DeckEditor = { toggle, autoTranslate, autoSave: (on) => { autoOn = !!on; if (!autoOn) clearTimeout(autoT); }, state: () => ({ on: S.on, rev: S.rev, scenario, hidden: hiddenList(), dirty: held().filter(dirty), tr: { on: TR.on, state: B.tr.dataset.state || '', text: B.tr.textContent }, cur: S.cur && { type: S.cur.type, id: S.cur.id, i: S.cur.i, chars: S.cur.chars, ref: S.cur.ref || null, fired: S.cur.fired || null }, order: S.order }), read, preview: (lang, k) => { const t = S.tokens[lang].tokens[k]; t.lang = lang; preview(t, 'api'); } };
}
