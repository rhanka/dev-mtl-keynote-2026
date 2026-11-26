// Scenario selector of the local deck page: a <select> of the scenarios (presenter/tools/scenarios.mjs) and, with EDIT=1,
// "Cloner ce scénario…", "Renommer…" and "Supprimer". Plain DOM, no dependency: the script editor embeds it with
//   import { scenarioPicker } from './scenario-picker.js';   el.appendChild(scenarioPicker({ api: cfg.api, edit: cfg.edit }));
// or, from a script outside this bundle, window.DeckScenarios.picker({ ... }). Options:
//   api       base of the local routes (default '__review/api')
//   edit      true = show the clone / rename / delete buttons
//   current   the scenario shown (default: the one the page plays, window.PRESENTER_SCENARIO.name, else ?scenario=)
//   onSelect  (name) => void   default: reload the page on ?scenario=<name> (full-track = no parameter)
// Until this module is embedded elsewhere, main.js puts it in the deck header (local server with EDIT=1 only).
const FULL = 'full-track';
export const currentScenario = () => (window.PRESENTER_SCENARIO && window.PRESENTER_SCENARIO.name) || (/[?&]scenario=([a-z0-9-]+)(?:&|$)/.exec(location.search) || [])[1] || FULL;
export function gotoScenario(name) { const u = new URL(location.href); if (!name || name === FULL) u.searchParams.delete('scenario'); else u.searchParams.set('scenario', name); location.assign(u.pathname + u.search + u.hash); }

export function scenarioPicker(options = {}) {
  const api = options.api || '__review/api', onSelect = options.onSelect || gotoScenario; let current = options.current || currentScenario(), edit = !!options.edit;
  const el = document.createElement('span'); el.className = 'scn-picker'; el.setAttribute('data-scenario-picker', '');
  el.style.cssText = 'display:inline-flex;align-items:center;gap:8px;font:inherit;white-space:nowrap';
  const sel = document.createElement('select'); sel.title = 'Scénario (jeu de textes de la narration)'; sel.setAttribute('aria-label', 'Scénario');
  sel.style.cssText = 'font:inherit;padding:4px 6px;border:1px solid #c8cbd6;border-radius:6px;background:#fff;color:inherit;max-width:14em';
  const btn = (label, title, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.title = title; b.style.cssText = 'font:inherit;padding:4px 10px;border:1px solid #c8cbd6;border-radius:6px;background:#fff;color:inherit;cursor:pointer'; b.addEventListener('click', fn); return b; };
  const msg = document.createElement('small'); msg.setAttribute('role', 'status'); msg.style.cssText = 'color:#a33;max-width:22em;overflow:hidden;text-overflow:ellipsis';
  const post = async (path, body) => { const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-review': '1' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'erreur ' + r.status); return j; };
  const ask = (text, def) => { const v = window.prompt(text, def); return v == null ? null : v.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, ''); };
  const run = async (fn) => { msg.textContent = ''; try { await fn(); } catch (e) { msg.textContent = String(e.message || e); } };
  const bClone = btn('Cloner ce scénario…', 'Copier ce scénario sous un nouveau nom', () => run(async () => {
    const to = ask('Nom du nouveau scénario (copie de « ' + current + ' ») — minuscules, chiffres, tirets :', current === FULL ? 'fast-track' : current + '-2'); if (!to) return;
    const j = await post('/scenarios/clone', { from: current, to }); onSelect(j.name);
  }));
  const bRename = btn('Renommer…', 'Renommer ce scénario', () => run(async () => { const to = ask('Nouveau nom de « ' + current + ' » :', current); if (!to || to === current) return; const j = await post('/scenarios/rename', { from: current, to }); onSelect(j.name); }));
  const bDelete = btn('Supprimer', 'Supprimer ce scénario (le fil de base full-track reste)', () => run(async () => { if (!window.confirm('Supprimer le scénario « ' + current + ' » ? Son fichier presenter/scenarios/' + current + '.json est effacé.')) return; await post('/scenarios/delete', { name: current }); onSelect(FULL); }));
  function draw(list) {
    sel.textContent = ''; const names = list.map((s) => s.name); if (!names.includes(current)) current = FULL;
    for (const s of list) { const o = document.createElement('option'); o.value = s.name; o.textContent = s.name + (s.base ? ' (base)' : '') + (s.published && !s.base ? ' · publié' : ''); o.title = s.base ? 'presenter/script.json' : s.dropped.length + ' chapitre(s) retiré(s), ' + s.voiceToRedo.length + ' voix à régénérer'; o.selected = s.name === current; sel.appendChild(o); }
    bRename.hidden = bDelete.hidden = !edit || current === FULL; bClone.hidden = !edit;
  }
  sel.addEventListener('change', () => onSelect(sel.value));
  el.append(sel, bClone, bRename, bDelete, msg); draw([{ name: FULL, base: true, published: true, dropped: [], voiceToRedo: [] }]);
  el.refresh = () => fetch(api + '/scenarios').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && Array.isArray(j.scenarios)) { edit = edit && j.edit !== false; draw(j.scenarios); } return j; }).catch(() => null);
  el.refresh(); return el;
}
/** The minimal placement: in the deck header, before the language button. Nothing when a picker is already on the page. */
export function mountHeaderPicker(cfg) {
  const hd = document.getElementById('hd'); if (!hd || document.querySelector('[data-scenario-picker]')) return null;
  const el = scenarioPicker({ api: cfg.api, edit: !!cfg.edit }); el.style.flex = 'none'; el.style.fontSize = '15px'; el.addEventListener('keydown', (e) => e.stopPropagation());
  const lang = document.getElementById('lang'); if (lang && lang.parentNode) lang.parentNode.insertBefore(el, lang); else hd.appendChild(el); return el;
}
if (typeof window !== 'undefined') window.DeckScenarios = { picker: scenarioPicker, current: currentScenario, go: gotoScenario };
