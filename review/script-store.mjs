// The ONE place where the local server reads and writes a narration script.
//   readScript(scenario)          -> the parsed script ({ version, status, ..., chapters: [...] })
//   writeScript(scenario, data)   -> atomic write (temp file + rename), same layout as presenter/script.json
// A scenario is a named set of texts. For now there is one, "full-track" = presenter/script.json; the other scenarios
// (presenter/scenarios/<name>.json) plug in behind these two functions without any change to their callers.
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
export const DEFAULT_SCENARIO = 'full-track';
export const scenarioName = (s) => (typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,39}$/.test(s) ? s : DEFAULT_SCENARIO);
/** File of a scenario; throws on a scenario that does not exist. */
export function scriptFile(scenario) {
  const name = scenarioName(scenario);
  if (name !== DEFAULT_SCENARIO) throw new Error('unknown scenario: ' + name);
  return path.join(root, 'presenter/script.json');
}
export function readScript(scenario) { return JSON.parse(fs.readFileSync(scriptFile(scenario), 'utf8')); }
export function writeScript(scenario, data) {
  const f = scriptFile(scenario), tmp = f + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1) + '\n'); fs.renameSync(tmp, f);
  return f;
}
