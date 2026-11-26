// Scenario selector of the local deck page (presenter/tools/scenarios.mjs): in the deck header, a <select> of the scenarios,
// a visible "Dupliquer ce scénario" button (fork the scenario under a new name, then switch to it) and "Renommer / masquer ▾",
// which opens a panel under the header:
//   - Dupliquer: name typed in the page, checked while typing (lower-case letters, digits, "-"; not an existing name)
//   - Renommer: same field, for any scenario but full-track; the page then reloads on ?scenario=<new name>
//   - Slide courant: "Masquer ce slide dans ce scénario" / "Afficher", the same for the chapter alone
//   - Slides masqués: the list, each with "Afficher"
//   - Supprimer ce scénario
// Plain DOM, no dependency, no prompt(): the script editor may embed it with
//   import { scenarioPicker } from './scenario-picker.js';   el.appendChild(scenarioPicker({ api: cfg.api, edit: cfg.edit }));
// or, from a script outside this bundle, window.DeckScenarios.picker({ ... }). Options:
//   api       base of the local routes (default '__review/api')
//   edit      true = show the actions (false: the selector alone)
//   current   the scenario shown (default: the one the page plays, window.PRESENTER_SCENARIO.name, else ?scenario=)
//   onSelect  (name, at) => void   default: reload the page on ?scenario=<name> (full-track = no parameter); at = "slide/chapter" to open
// Until this module is embedded elsewhere, main.js puts it in the deck header (local server with EDIT=1 only).
const FULL = 'full-track', NAME_RE = /^[a-z0-9][a-z0-9-]{0,39}$/, OPEN_KEY = 'kd-scenario-panel';
export const currentScenario = () => (window.PRESENTER_SCENARIO && window.PRESENTER_SCENARIO.name) || (/[?&]scenario=([a-z0-9-]+)(?:&|$)/.exec(location.search) || [])[1] || FULL;
/** Loads the page on that scenario; at ("usine/y22") = the chapter to open. Always a real load: the deck reads its scenario once. */
export function gotoScenario(name, at) {
  const u = new URL(location.href); if (!name || name === FULL) u.searchParams.delete('scenario'); else u.searchParams.set('scenario', name);
  if (at) { u.searchParams.set('at', at); u.hash = u.hash.replace(/(^#|&)at=[^&]*/g, '$1').replace(/^#&+/, '#').replace(/^#$/, ''); } // an old #at= would win over ?at=
  const query = u.search.replace(/%2F/gi, '/'), same = u.pathname + query === location.pathname + location.search, to = u.pathname + query + u.hash;
  if (same && u.hash === location.hash) return location.reload();
  location.assign(to); if (same) location.reload(); // only the hash changed: that alone loads nothing
}
/** Why a name cannot be given to a scenario ('' = it can). names: the existing ones. */
export function nameError(v, names, self) {
  if (!v) return 'Donnez un nom.';
  if (/[^a-z0-9-]/.test(v)) return 'Minuscules, chiffres et tirets seulement (pas d’espace ni d’accent).';
  if (!/^[a-z0-9]/.test(v)) return 'Le nom commence par une lettre ou un chiffre.';
  if (v.length > 40) return '40 caractères au plus.';
  if (v === 'published') return '« published » est réservé.';
  if (v === self) return 'C’est déjà son nom.';
  if (!NAME_RE.test(v)) return 'Nom non valide.';
  if (names.includes(v)) return 'Ce nom existe déjà.';
  return '';
}

export function scenarioPicker(options = {}) {
  const api = options.api || '__review/api', onSelect = options.onSelect || gotoScenario; let current = options.current || currentScenario(), edit = !!options.edit, loaded = false;
  // Until the list comes from the server: full-track and the scenario the page plays. (Never fall back to full-track before that:
  // the actions would then rename, fork or delete another scenario than the one on screen.)
  let list = [{ name: FULL, base: true, published: true, dropped: [], hidden: [], voiceToRedo: [] }]; if (current !== FULL) list.push({ name: current, base: false, published: false, dropped: [], hidden: (window.PRESENTER_SCENARIO && window.PRESENTER_SCENARIO.hidden) || [], voiceToRedo: [] });
  const h = (tag, css, text) => { const e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; };
  const show = (e, on) => { e.style.display = on ? '' : 'none'; }; // not the hidden attribute: the header resets buttons (all: unset)
  const BTN = 'font:inherit;line-height:1.3;padding:4px 10px;border:1px solid #c8cbd6;border-radius:6px;background:#fff;color:#1a1c3a;cursor:pointer;white-space:nowrap;box-sizing:border-box';
  const PRI = BTN + ';background:#1a1c5e;border-color:#1a1c5e;color:#fff;font-weight:600';
  const btn = (label, title, fn, css) => { const b = h('button', css || BTN, label); b.type = 'button'; if (title) b.title = title; b.addEventListener('click', fn); return b; };
  const el = h('span', 'display:inline-flex;align-items:center;gap:8px;font:inherit;white-space:nowrap;position:relative'); el.className = 'scn-picker'; el.setAttribute('data-scenario-picker', '');
  const sel = h('select', 'font:inherit;padding:4px 6px;border:1px solid #c8cbd6;border-radius:6px;background:#fff;color:inherit;max-width:13em'); sel.title = 'Scénario (jeu de textes de la narration)'; sel.setAttribute('aria-label', 'Scénario');
  const post = async (path, body) => { const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-review': '1' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'erreur ' + r.status); return j; };
  const names = () => list.map((s) => s.name), me = () => list.find((s) => s.name === current) || list[0];
  const deckAt = () => { try { const s = window.Deck && window.Deck.state(); return s && s.slide ? { s: s.slide, v: s.view == null ? null : String(s.view) } : null; } catch { return null; } };
  const slideTitle = (s) => { try { return (window.DECK.slides[s].title || '').trim(); } catch { return ''; } };

  // ---------- the panel ----------
  const panel = h('div', 'position:fixed;z-index:2147483000;display:none;width:min(460px,calc(100vw - 16px));max-height:calc(100vh - 90px);overflow:auto;box-sizing:border-box;padding:14px 16px;background:#fff;color:#1a1c3a;border:1px solid #c8cbd6;border-radius:10px;box-shadow:0 12px 32px rgba(20,22,60,.22);font:14px/1.4 "Inter Variable",Inter,system-ui,sans-serif;text-align:left;white-space:normal');
  panel.setAttribute('data-scenario-panel', ''); panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Scénario');
  for (const t of ['keydown', 'keyup', 'keypress', 'pointerdown', 'mousedown', 'touchstart', 'wheel']) panel.addEventListener(t, (e) => e.stopPropagation()); // not deck shortcuts, not a swipe
  const sec = (title) => { const s = h('div', 'margin:0 0 14px'); s.appendChild(h('div', 'font-weight:700;font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#5b5f7a;margin:0 0 6px', title)); panel.appendChild(s); return s; };
  const row = () => h('div', 'display:flex;gap:8px;align-items:center;flex-wrap:wrap');
  const note = (text) => h('div', 'font-size:12.5px;color:#5b5f7a;margin-top:5px', text);
  const status = h('div', 'font-size:13px;color:#a3262b;min-height:0;margin:0 0 8px'); status.setAttribute('role', 'status'); status.setAttribute('data-scenario-status', '');
  const head = h('div', 'display:flex;align-items:baseline;gap:8px;margin:0 0 12px'), headName = h('strong', 'font-size:16px'), headInfo = h('span', 'font-size:12.5px;color:#5b5f7a;flex:1'), bClose = btn('Fermer', 'Fermer ce panneau', () => openPanel(false), BTN + ';padding:2px 8px;font-size:12.5px');
  head.append(headName, headInfo, bClose); panel.append(head, status);
  /** A name field with its button: the error shows under it while typing; Enter runs the action. */
  function nameForm(kind, label, action, self) {
    const r = row(), inp = h('input', 'font:inherit;flex:1;min-width:10em;padding:5px 8px;border:1px solid #c8cbd6;border-radius:6px;background:#fff;color:inherit;box-sizing:border-box'), b = btn(label, '', () => go(), PRI), err = h('div', 'font-size:12.5px;margin-top:5px;min-height:1.3em');
    inp.type = 'text'; inp.maxLength = 40; inp.spellcheck = false; inp.autocomplete = 'off'; inp.setAttribute('aria-label', label + ' : nom'); inp.setAttribute('data-scenario-' + kind + '-name', ''); b.setAttribute('data-scenario-' + kind, ''); err.setAttribute('data-scenario-' + kind + '-error', ''); err.setAttribute('aria-live', 'polite');
    let touched = false;
    const check = () => { const e = nameError(inp.value, names(), self ? self() : null); b.disabled = !!e; b.style.opacity = e ? '.45' : '1'; b.style.cursor = e ? 'not-allowed' : 'pointer'; err.style.color = e ? '#a3262b' : '#2c6e49'; err.textContent = !touched && e ? 'Minuscules, chiffres et tirets — 40 caractères au plus.' : e || '« ' + inp.value + ' » est libre.'; if (!touched && e) err.style.color = '#5b5f7a'; inp.style.borderColor = touched && e ? '#a3262b' : '#c8cbd6'; return !e; };
    const go = () => { touched = true; if (check()) run(() => action(inp.value)); };
    inp.addEventListener('input', () => { touched = true; const v = inp.value.toLowerCase().replace(/[\s_]+/g, '-'); if (v !== inp.value) inp.value = v; check(); });
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    r.append(inp, b); return { row: r, err, inp, set: (v) => { inp.value = v; touched = false; check(); }, check };
  }
  const freeName = (base) => { const all = names(); let n = base.slice(0, 40), i = 2; while (all.includes(n) || n === 'published') n = base.slice(0, 37) + '-' + i++; return n; };
  // Dupliquer
  const sFork = sec('Dupliquer ce scénario'), fork = nameForm('fork', 'Dupliquer', async (to) => { const j = await post('/scenarios/clone', { from: current, to }); remember(true); onSelect(j.name, atNow()); });
  const forkNote = note(''); sFork.append(fork.row, fork.err, forkNote);
  // Renommer
  const sRen = sec('Renommer ce scénario'), ren = nameForm('rename', 'Renommer', async (to) => { const j = await post('/scenarios/rename', { from: current, to }); remember(true); onSelect(j.name, atNow()); }, () => current);
  const renBase = note('full-track est le scénario de base (presenter/script.json) : il garde son nom. Dupliquez-le pour obtenir un scénario à renommer.'); sRen.append(ren.row, ren.err, renBase);
  // Slide courant
  const sCur = sec('Slide courant'), curLine = h('div', 'margin:0 0 6px'), curRow = row(), curNote = note('');
  const bSlide = btn('', '', () => { const a = deckAt(); if (a) toggle(a.s, !me().hidden.includes(a.s)); }, PRI), bChap = btn('', '', () => { const a = deckAt(); if (a && a.v != null) toggle(a.s + '/' + a.v, !me().hidden.includes(a.s + '/' + a.v)); });
  bSlide.setAttribute('data-scenario-hide-slide', ''); bChap.setAttribute('data-scenario-hide-chapter', ''); curRow.append(bSlide, bChap); sCur.append(curLine, curRow, curNote);
  // Slides masqués
  const sHid = sec('Slides masqués dans ce scénario'), hidList = h('div', 'display:flex;flex-direction:column;gap:4px'); hidList.setAttribute('data-scenario-hidden-list', ''); sHid.appendChild(hidList);
  // Supprimer
  const sDel = sec('Supprimer'), delRow = row(); let armed = false;
  const bDelete = btn('Supprimer ce scénario', 'Efface son fichier presenter/scenarios/<nom>.json', () => { if (!armed) { armed = true; drawPanel(); return; } run(async () => { await post('/scenarios/delete', { name: current }); onSelect(FULL, atNow()); }); }, BTN + ';color:#a3262b;border-color:#e0b4b6');
  const bKeep = btn('Annuler', '', () => { armed = false; drawPanel(); }); bDelete.setAttribute('data-scenario-delete', ''); delRow.append(bDelete, bKeep); sDel.appendChild(delRow); sDel.style.marginBottom = '0';

  const atNow = () => { const a = deckAt(); return a ? a.s + (a.v != null ? '/' + a.v : '') : null; };
  const run = async (fn) => { status.textContent = ''; try { await fn(); } catch (e) { status.textContent = String(e.message || e); } };
  const remember = (on) => { try { if (on) sessionStorage.setItem(OPEN_KEY, '1'); else sessionStorage.removeItem(OPEN_KEY); } catch { /* private mode */ } };
  /** Hides or shows a slide ("usine") or a chapter ("usine/y22"), then reloads the deck on a chapter that is still shown. */
  const toggle = (id, hide) => run(async () => {
    const j = await post('/scenarios/hide', { name: current, id, hidden: hide }); list = j.scenarios; const hid = me().hidden, off = (k) => hid.includes(k) || hid.includes(k.split('/')[0]);
    let at = atNow();
    if (!hide) at = id.includes('/') ? id : at; // shown again: open it when it is a chapter, else stay
    else if (at && off(at)) { // the slide on screen is now hidden: the next chapter still shown, else the previous one
      const its = (window.Deck.items() || []).filter((x) => x.on).map((x) => x.s + '/' + x.v), i = its.indexOf(at), a = deckAt(), from = i >= 0 ? i : its.findIndex((k) => k.split('/')[0] === a.s);
      at = its.slice(Math.max(from, 0)).find((k) => !off(k)) || its.slice(0, Math.max(from, 0)).reverse().find((k) => !off(k)) || null;
    }
    remember(true); onSelect(current, at);
  });
  function drawPanel() {
    const s = me(), base = current === FULL, a = deckAt(), hid = s.hidden || [];
    headName.textContent = current; headInfo.textContent = base ? 'scénario de base' : (s.clonedFrom ? 'copie de ' + s.clonedFrom : 'scénario') + (s.published ? ' · publié' : '');
    forkNote.textContent = 'Crée presenter/scenarios/<nom>.json : une copie complète de « ' + current + ' » (textes, slides masqués), puis ouvre la copie.';
    show(ren.row, !base); show(ren.err, !base); show(renBase, base); show(sDel, !base);
    // current slide
    if (!a) { curLine.textContent = 'Aucun slide à l’écran.'; show(curRow, false); show(curNote, false); }
    else {
      const key = a.v != null ? a.s + '/' + a.v : null, t = slideTitle(a.s), sOff = hid.includes(a.s), cOff = key && hid.includes(key);
      curLine.textContent = ''; curLine.append(h('strong', '', a.s), document.createTextNode((t ? ' — ' + t : '') + (key ? ' · chapitre ' + key : '')));
      show(curRow, !base); show(curNote, true); show(bChap, !!key && !sOff);
      bSlide.textContent = sOff ? 'Afficher ce slide' : 'Masquer ce slide dans ce scénario'; bSlide.title = sOff ? 'Remettre le slide « ' + a.s + ' » dans ce scénario' : 'Le slide « ' + a.s + ' » (tous ses chapitres) est sauté avec ?scenario=' + current;
      bChap.textContent = cOff ? 'Afficher ce chapitre' : 'Masquer ce chapitre seul'; bChap.title = key || '';
      curNote.textContent = base ? 'full-track montre tous les slides. Dupliquez-le, puis masquez des slides dans la copie.' : 'Un slide masqué est sauté partout avec ?scenario=' + current + ' : navigation, lecture automatique, télécommande, écrans, chrono. Son texte reste dans le fichier.';
    }
    // hidden list
    hidList.textContent = '';
    if (!hid.length) hidList.appendChild(h('div', 'color:#5b5f7a', base ? 'Aucun (scénario de base).' : 'Aucun slide masqué.'));
    for (const id of hid) {
      const r = h('div', 'display:flex;align-items:center;gap:8px;padding:3px 0'), t = id.includes('/') ? 'chapitre' : slideTitle(id) || 'slide'; r.setAttribute('data-scenario-hidden', id);
      r.append(h('code', 'font:600 13px ui-monospace,Menlo,monospace', id), h('span', 'flex:1;color:#5b5f7a;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap', t), btn('Afficher', 'Remettre « ' + id + ' » dans ce scénario', () => toggle(id, false), BTN + ';padding:2px 10px'));
      hidList.appendChild(r);
    }
    bDelete.textContent = armed ? 'Oui, supprimer « ' + current + ' »' : 'Supprimer ce scénario'; bDelete.style.cssText = armed ? PRI + ';background:#a3262b;border-color:#a3262b' : BTN + ';color:#a3262b;border-color:#e0b4b6'; show(bKeep, armed);
  }
  let open = false;
  function place() { const r = el.getBoundingClientRect(), w = panel.offsetWidth || 460; panel.style.top = Math.round(r.bottom + 10) + 'px'; panel.style.left = Math.round(Math.max(8, Math.min(r.left, innerWidth - w - 8))) + 'px'; }
  function openPanel(on, focus) {
    open = on && edit; remember(open); if (!open) { panel.style.display = 'none'; bMore.setAttribute('aria-expanded', 'false'); return; }
    if (!panel.parentNode) document.body.appendChild(panel);
    armed = false; status.textContent = ''; if (focus || panel.style.display === 'none') { fork.set(freeName(current === FULL ? 'fast-track' : current + '-2')); ren.set(current); }
    drawPanel(); panel.style.display = 'block'; bMore.setAttribute('aria-expanded', 'true'); place();
    const f = focus === 'fork' ? fork.inp : focus === 'rename' ? ren.inp : null; if (f) { f.focus(); f.select(); }
  }
  const bFork = btn('Dupliquer ce scénario', 'Copier ce scénario sous un nouveau nom, puis ouvrir la copie', () => openPanel(true, 'fork')); bFork.setAttribute('data-scenario-fork-open', ''); bFork.disabled = true; // until the list is loaded
  const bMore = btn('Renommer / masquer ▾', 'Renommer ce scénario, masquer ou afficher des slides, supprimer', () => openPanel(!open, null)); bMore.disabled = true; bMore.setAttribute('data-scenario-more', ''); bMore.setAttribute('aria-expanded', 'false');
  const msg = h('small', 'display:none'); msg.setAttribute('role', 'status');

  function draw() {
    sel.textContent = ''; if (loaded && !names().includes(current)) current = FULL; // a scenario deleted since the page was loaded
    for (const s of list) { const o = document.createElement('option'), n = (s.hidden || []).length; o.value = s.name; o.textContent = s.name + (s.base ? ' (base)' : '') + (s.published && !s.base ? ' · publié' : '') + (n ? ' · ' + n + ' masqué' + (n > 1 ? 's' : '') : ''); o.title = s.base ? 'presenter/script.json' : s.dropped.length + ' chapitre(s) retiré(s), ' + n + ' masqué(s), ' + s.voiceToRedo.length + ' voix à régénérer'; o.selected = s.name === current; sel.appendChild(o); }
    show(bFork, edit); show(bMore, edit); bFork.disabled = bMore.disabled = !loaded; if (open) drawPanel();
  }
  sel.addEventListener('change', () => onSelect(sel.value, atNow()));
  el.append(sel, bFork, bMore, msg); draw();
  if (window.Deck && window.Deck.on) window.Deck.on((ev) => { if (ev && ev.type === 'nav' && open) drawPanel(); });
  window.addEventListener('resize', () => { if (open) place(); });
  el.panel = panel; el.open = openPanel;
  el.refresh = () => fetch(api + '/scenarios').then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (j && Array.isArray(j.scenarios)) { edit = edit && j.edit !== false; list = j.scenarios; loaded = true; draw(); let was = false; try { was = sessionStorage.getItem(OPEN_KEY) === '1'; } catch { was = false; } if (was && edit && !open) openPanel(true, null); }
    return j;
  }).catch(() => null);
  el.refresh(); return el;
}
/** The minimal placement: in the deck header, before the language button. Nothing when a picker is already on the page. */
export function mountHeaderPicker(cfg) {
  const hd = document.getElementById('hd'); if (!hd || document.querySelector('[data-scenario-picker]')) return null;
  const el = scenarioPicker({ api: cfg.api, edit: !!cfg.edit }); el.style.flex = 'none'; el.style.fontSize = '14px'; el.addEventListener('keydown', (e) => e.stopPropagation());
  const lang = document.getElementById('lang'); if (lang && lang.parentNode) lang.parentNode.insertBefore(el, lang); else hd.appendChild(el); return el;
}
if (typeof window !== 'undefined') window.DeckScenarios = { picker: scenarioPicker, current: currentScenario, go: gotoScenario, nameError };
