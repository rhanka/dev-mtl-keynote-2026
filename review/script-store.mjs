// The ONE place where the local server reads and writes a narration script.
//   readScript(scenario)          -> the parsed script ({ version, status, ..., chapters: [...] })
//   writeScript(scenario, data)   -> atomic write (temp file + rename), same layout as presenter/script.json
// A scenario is a named set of texts: "full-track" = presenter/script.json (the committed base), the others are full copies in
// presenter/scenarios/<name>.json (presenter/tools/scenarios.mjs: storage, clone / rename / delete, published list, voice status).
//   listScenarios() · cloneScenario(from, to) · renameScenario(from, to) · deleteScenario(name)   (full-track: never renamed nor deleted)
import fs from 'node:fs';
import path from 'node:path';
import * as SCN from '../presenter/tools/scenarios.mjs';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
export const DEFAULT_SCENARIO = 'full-track';
export const scenarioName = (s) => (typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(s) ? s : DEFAULT_SCENARIO);
/** File of a scenario; throws on a scenario that does not exist. */
export function scriptFile(scenario) {
  const name = scenarioName(scenario);
  if (!SCN.exists(name)) throw new Error('unknown scenario: ' + name);
  return SCN.fileOf(name);
}
export function readScript(scenario) { return JSON.parse(fs.readFileSync(scriptFile(scenario), 'utf8')); }
export function writeScript(scenario, data) {
  const f = scriptFile(scenario), tmp = f + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1) + '\n'); fs.renameSync(tmp, f);
  return f;
}
/** Every scenario, full-track first: [{ name, file, base, clonedFrom, published, chapters, dropped, changed, voiceToRedo }]. */
export const listScenarios = () => SCN.list().map(SCN.summary);
export const cloneScenario = (from, to) => SCN.clone(scenarioName(from), to);
export const renameScenario = (from, to) => SCN.rename(from, to);
export const deleteScenario = (name) => SCN.remove(name);
