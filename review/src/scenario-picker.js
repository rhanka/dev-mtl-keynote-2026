// Scenario helpers of the local deck page (presenter/tools/scenarios.mjs, routes in review/scenario-routes.mjs).
// CHOOSING a scenario is a reading option of the deck itself: one icon in the deck header that opens the list (deck/deck.js,
// local and online). FORKING, RENAMING and HIDING SLIDES are editing: they live in the script editor (review/src/editor.js:
// fork icon and name in its bar, an eye at the left of each § of the text), which uses the helpers below. No dialog.
export const FULL = 'full-track';
const NAME_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** The page URL on that scenario (full-track = no parameter); at ("usine/y22") = the chapter to open. */
export function scenarioUrl(name, at) {
  const u = new URL(location.href); if (!name || name === FULL) u.searchParams.delete('scenario'); else u.searchParams.set('scenario', name);
  if (at) { u.searchParams.set('at', at); u.hash = u.hash.replace(/(^#|&)at=[^&]*/g, '$1').replace(/^#&+/, '#').replace(/^#$/, ''); } // an old #at= would win over ?at=
  return u.pathname + u.search.replace(/%2F/gi, '/') + u.hash;
}
/** Why a name cannot be given to a scenario ('' = it can). names: the existing ones; self: the scenario being renamed. */
export function nameError(v, names, self) {
  if (!v) return 'Donnez un nom.';
  if (/[^a-z0-9-]/.test(v)) return 'Minuscules, chiffres et tirets seulement (pas d’espace ni d’accent).';
  if (!/^[a-z0-9]/.test(v)) return 'Le nom commence par une lettre ou un chiffre.';
  if (v.length > 40) return '40 caractères au plus.';
  if (v === 'published') return '« published » est réservé.';
  if (v === self) return '';
  if (!NAME_RE.test(v)) return 'Nom non valide.';
  if (names.includes(v)) return 'Ce nom existe déjà.';
  return '';
}
/** base, else base-2, base-3… : the first name no scenario has. */
export function freeName(base, names) { let n = base.slice(0, 40), i = 2; while (names.includes(n) || n === 'published' || n === FULL) n = base.slice(0, 36) + '-' + i++; return n; }
/** The scenario routes: list() -> [{ name, base, hidden, ... }], and the writes (each returns the new list in .scenarios). */
export function scenarioApi(api) {
  const post = async (path, body) => { const r = await fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-review': '1' }, body: JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'erreur ' + r.status); return j; };
  return {
    list: () => fetch(api + '/scenarios').then((r) => r.json()).then((j) => j.scenarios || []),
    clone: (from, to) => post('/scenarios/clone', { from, to }), rename: (from, to) => post('/scenarios/rename', { from, to }),
    hide: (name, id, hidden) => post('/scenarios/hide', { name, id, hidden }), remove: (name) => post('/scenarios/delete', { name }), restore: (name) => post('/scenarios/restore', { name }),
  };
}
