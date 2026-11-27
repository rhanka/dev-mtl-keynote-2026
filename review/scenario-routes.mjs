// Scenario routes of the local server (review/server.mjs mounts them under /__review/api). Loopback only; the writes
// need EDIT=1. Storage and rules: presenter/tools/scenarios.mjs (full-track = presenter/script.json, never renamed nor deleted).
//   GET  /scenarios                      -> { scenarios: [{ name, file, base, published, chapters, dropped, hidden, changed, voiceToRedo }], published: [...], edit }
//   POST /scenarios/clone   { from, to } -> the same list, plus { ok, name }     (to: lower-case letters, digits, "-")
//   POST /scenarios/rename  { from, to }
//   POST /scenarios/delete  { name }     (its content is kept in a trash folder)
//   POST /scenarios/restore { name }     puts a deleted scenario back
//   POST /scenarios/hide    { name, id, hidden } -> hides (hidden: true) or shows again a slide ("usine") or a chapter ("usine/y22")
//                                           in that scenario; only presenter/scenario.js is rewritten (no text changed)
//   POST /scenarios/publish { names }    -> writes presenter/scenarios/published.json (three at most); shipped by the next site build
// After a change, options.onChanged() rebuilds the scenarios of the local presenter, so that ?scenario=<name> plays at once.
import * as SCN from '../presenter/tools/scenarios.mjs';

export function registerScenarioRoutes(api, options = {}) {
  const state = () => ({ scenarios: SCN.list().map(SCN.summary), published: SCN.published(), edit: !!options.edit });
  api.get('/scenarios', (c) => c.json(state()));
  if (!options.edit) return;
  const act = (fn, light) => async (c) => {
    const b = await c.req.json().catch(() => null); if (!b) return c.json({ error: 'bad request' }, 400);
    let name; try { name = fn(b); } catch (e) { return c.json({ error: String(e.message || e) }, 409); }
    const after = light && options.onChanged && options.onChanged.switchOnly ? options.onChanged.switchOnly : options.onChanged; // light: scenario.js alone
    if (after) try { after(); } catch (e) { console.error(e); }
    console.log('scenario', c.req.path.split('/').pop(), JSON.stringify(b));
    return c.json({ ok: true, name, ...state() });
  };
  api.post('/scenarios/clone', act((b) => SCN.clone(SCN.exists(b.from) ? b.from : SCN.FULL, String(b.to || ''))));
  api.post('/scenarios/rename', act((b) => SCN.rename(String(b.from || ''), String(b.to || ''))));
  api.post('/scenarios/delete', act((b) => { SCN.remove(String(b.name || '')); return SCN.FULL; }));
  api.post('/scenarios/restore', act((b) => SCN.restore(String(b.name || ''))));
  api.post('/scenarios/hide', act((b) => { SCN.setHidden(String(b.name || ''), String(b.id || ''), b.hidden !== false); return String(b.name); }, true));
  api.post('/scenarios/publish', act((b) => { SCN.setPublished(Array.isArray(b.names) ? b.names.map(String) : []); return null; }));
}
/** For onChanged: rebuilds <presenter dir>/scenarios/ and scenario.js from the build that is there (fast: no take is re-encoded but the scenarios' own). */
export const scenarioRefresher = ({ out, catalog, audio }) => Object.assign(() => SCN.refresh(out, 'all', { audio: audio(), catalog }), { switchOnly: () => SCN.writeSwitch(out) });
