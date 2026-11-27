// Builds dist/decision.html: ONE self-contained file (scripts, styles, font, data inlined; no network).
// Usage: node tools/build.mjs      (Node >= 18, no dependency)
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const rd = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const content = JSON.parse(rd('data/content.json'));
// The addresses of the clip's third-party sources are not in the repository: content.json holds {{clip.<key>}}
// (full address) and {{clip.<key>.short}} (without scheme and www.), filled here from the private
// presenter/private/clip-sources.json (CLIP_SOURCES overrides the path; the CI pulls it from the private bucket,
// assets/manifest.json group clip-credit). The built page shows the same credit as before.
{
  const raw = JSON.stringify(content);
  if (/\{\{clip\./.test(raw)) {
    const file = process.env.CLIP_SOURCES || path.join(root, '../../presenter/private/clip-sources.json');
    if (!fs.existsSync(file)) throw new Error('clip credit: private config missing (' + file + '): node tools/assets-pull.mjs --group clip-credit');
    const C = JSON.parse(fs.readFileSync(file, 'utf8'));
    const filled = raw.replace(/\{\{clip\.([a-zA-Z]+)(\.short)?\}\}/g, (m, k, short) => {
      const u = C[k] && C[k].url; if (!u || !/^https:\/\//.test(u)) throw new Error('clip credit: no url for ' + k + ' in ' + file);
      return short ? u.replace(/^https?:\/\/(www\.)?/, '') : u;
    });
    Object.assign(content, JSON.parse(filled));
  }
}
const speakers = JSON.parse(rd('data/speakers-2026.json'));
const kn = speakers.find((p) => /^Keynote/.test(p.title));
if (!kn) throw new Error('keynote entry not found in data/speakers-2026.json');

// ---------- the clip's subtitles: media/*.vtt (the source of truth) are inlined as cues, one list per language ----------
const vttTime = (s) => { const m = /^(?:(\d+):)?(\d\d):(\d\d)[.,](\d{3})$/.exec(s.trim()); if (!m) throw new Error('vtt: bad time ' + s); return (+m[1] || 0) * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000; };
const parseVtt = (txt) => txt.replace(/\r/g, '').split(/\n\n+/).map((b) => b.split('\n')).filter((l) => l.some((x) => x.includes('-->'))).map((l) => { const i = l.findIndex((x) => x.includes('-->')), [a, b] = l[i].split('-->'); return { from: vttTime(a), to: vttTime(b.trim().split(/\s+/)[0]), text: l.slice(i + 1).join('\n').trim() }; });
const subs = {};
if (content.clip && content.clip.vtt) {
  for (const [lang, f] of Object.entries(content.clip.vtt)) subs[lang] = parseVtt(rd(f));
  if (!subs.en || !subs.fr || subs.en.length !== subs.fr.length || !subs.en.length) throw new Error('clip subtitles: en and fr must have the same number of cues');
  subs.en.forEach((c, i) => { if (c.from !== subs.fr[i].from || c.to !== subs.fr[i].to || !(c.to > c.from) || !c.text || !subs.fr[i].text) throw new Error('clip subtitles: cue ' + (i + 1) + ' differs between en and fr'); });
  for (const f of [content.clip.src, content.clip.poster, ...Object.values(content.clip.audio || {})]) if (f && !fs.existsSync(path.join(root, f))) throw new Error('clip: missing file ' + f);
}

// ---------- "my decisions in 2026": data/decisions-2026.json, written by the count; a labelled placeholder without it ----------
// Only the figures are inlined: no project or host name of the file reaches the page.
const decFile = path.join(root, 'data/decisions-2026.json');
let decisions;
if (fs.existsSync(decFile)) {
  const d = JSON.parse(fs.readFileSync(decFile, 'utf8')), t = d.totals || {};
  for (const k of ['all', 'simpleQuestions', 'dossiers', 'design', 'operational']) if (!Number.isFinite(+t[k])) throw new Error('decisions-2026.json: totals.' + k + ' is not a number');
  if (!Array.isArray(d.byMonth) || !d.byMonth.length) throw new Error('decisions-2026.json: byMonth is empty');
  for (const m of d.byMonth) if (!/^\d{4}-\d\d$/.test(m.month) || !Number.isFinite(+m.simple) || !Number.isFinite(+m.dossier)) throw new Error('decisions-2026.json: bad month ' + JSON.stringify(m));
  decisions = { generatedAt: d.generatedAt, period: d.period, totals: { all: +t.all, simpleQuestions: +t.simpleQuestions, dossiers: +t.dossiers, design: +t.design, operational: +t.operational, unclassified: +t.unclassified || 0, answered: t.answered, unanswered: t.unanswered },
    byMonth: d.byMonth.map((m) => ({ month: m.month, simple: +m.simple, dossier: +m.dossier, design: +m.design || 0, operational: +m.operational || 0 })), perWorkingDay: d.perWorkingDay == null ? null : +d.perWorkingDay, method: d.method, caveats: d.caveats };
  // the cross-tab is read nested ({ simple: { design, … }, dossier: { … } }) or flat ('simple/design'); the page gets it flat
  const kn = {}; for (const [k, v] of Object.entries(d.kindNature || {})) { if (v && typeof v === 'object') for (const [n, x] of Object.entries(v)) kn[k + '/' + n] = +x; else kn[k] = +v; }
  decisions.kindNature = kn;
  // optional: operational split into build / run (operationalSplit.byKind.<kind> = { build, run, unclassified })
  const os = d.operationalSplit;
  if (os && os.byKind) {
    for (const k of ['simple', 'dossier']) { const q = os.byKind[k] || {}, n = (+q.build || 0) + (+q.run || 0) + (+q.unclassified || 0); if (n !== (kn[k + '/operational'] || 0)) throw new Error('decisions-2026.json: operationalSplit.byKind.' + k + ' (' + n + ') does not add up to ' + k + '/operational'); }
    decisions.operationalSplit = { build: +os.build, run: +os.run, unclassified: +os.unclassified || 0, byKind: { simple: os.byKind.simple, dossier: os.byKind.dossier } };
    // definitions and measured reliability of the split go to the method panel, not to the picture
    const rl = os.reliability || {}, pc = rl.agreementRate != null ? Math.round(rl.agreementRate * 100) : null;
    decisions.splitNote = { en: 'Build = ' + os.definitions.en.build + '. Run = ' + os.definitions.en.run + '.' + (pc != null ? ' Build / run is a keyword heuristic: ' + pc + '% agreement with hand labels on a blind sample of ' + rl.blindSample + ' (' + rl.scored + ' scored); both build and run are slightly over-estimated.' : ''),
      fr: 'Build = ' + os.definitions.fr.build + '. Run = ' + os.definitions.fr.run + '.' + (pc != null ? ' Build / run : heuristique de mots-clés, ' + pc + ' % d’accord avec l’étiquetage manuel sur un échantillon aveugle de ' + rl.blindSample + ' (' + rl.scored + ' notés) ; build et run sont tous deux légèrement surestimés.' : '') };
  } else console.log('note: no operationalSplit in decisions-2026.json: operational is shown as one segment');
  // the mosaic of the view: form (columns) x nature (cells). focusOnly keeps only true Focus decision dossiers in the
  // dossier column and moves logged-only decisions to simple questions; falls back to countsByKindNatureNoUnclassified.
  const fo = d.focusOnly;
  const sp = decisions.operationalSplit && decisions.operationalSplit.byKind, g = (k) => kn[k] || 0, nu = (fo && fo.countsByKindNature) || d.countsByKindNatureNoUnclassified;
  if (nu && nu.simple && nu.dossier) {
    decisions.mosaic = { natures: ['design', 'build', 'run'],
      cols: ['simple', 'dossier'].map((k) => ({ kind: k, v: { design: +nu[k].design, build: +nu[k].build, run: +nu[k].run } })) };
  } else {
    decisions.mosaic = { natures: sp ? ['design', 'build', 'run', 'unclassified'] : ['design', 'operational', 'unclassified'],
      cols: ['simple', 'dossier'].map((k) => ({ kind: k, v: sp ? { design: g(k + '/design'), build: +sp[k].build || 0, run: +sp[k].run || 0, unclassified: g(k + '/unclassified') + (+sp[k].unclassified || 0) } : { design: g(k + '/design'), operational: g(k + '/operational'), unclassified: g(k + '/unclassified') } })) };
  }
  const cell = (c, n) => decisions.mosaic.cols[c].v[n] || 0, colSum = (c) => decisions.mosaic.natures.reduce((a, n) => a + cell(c, n), 0);
  if (fo) {
    const fSimple = +(fo.simpleQuestions || {}).count, fDos = +(fo.dossiers || {}).count, fDosQ = +(fo.dossiers || {}).questions;
    if (!Number.isFinite(fSimple) || !Number.isFinite(fDos) || !Number.isFinite(fDosQ) || fSimple + fDosQ !== +t.all) throw new Error('decisions-2026.json: focusOnly counts do not add up to totals.all');
    if (colSum(0) !== fSimple || colSum(1) !== fDosQ) throw new Error('decisions-2026.json: focusOnly mosaic does not add up to column counts');
    decisions.totals.simpleQuestions = fSimple; decisions.totals.dossiers = fDosQ;
    decisions.dossiers = { count: fDos, questions: fDosQ, perDossier: Math.round(fDosQ / fDos) };
  } else if (colSum(0) !== +t.simpleQuestions || colSum(1) !== +t.dossiers) throw new Error('decisions-2026.json: the mosaic does not add up to the totals');
  // The surfaces of the mosaic are estimated TIME (reading and deciding), not counts: focusOnly (or timeEstimateV2)
  // gives minutesByKindNature from the V2 dossier-first model with a low / high range.
  const te = fo || d.timeEstimateV2 || d.timeEstimate;
  if (te && te.minutesByKindNature) {
    decisions.mosaic.cols.forEach((c, i) => { c.t = {}; for (const n of decisions.mosaic.natures) { const m = +(te.minutesByKindNature[c.kind] || {})[n]; if (!Number.isFinite(m)) throw new Error('decisions-2026.json: timeEstimate has no minutes for ' + c.kind + '/' + n); c.t[n] = m;
      if (te.countsByKindNature && +(te.countsByKindNature[c.kind] || {})[n] !== cell(i, n)) throw new Error('decisions-2026.json: timeEstimate counts differ from the mosaic for ' + c.kind + '/' + n); } });
    const hk = te.hoursByKind || {}, lo = te.low || {}, hi = te.high || {}, pct = (x) => Math.round(+x * 100), h = (x) => Math.round(+x);
    if (fo) {
      const spSec = (fo.simpleQuestions || {}).secondsPerQuestion || {}, dsMin = (fo.dossiers || {}).minutesPerDossier || {};
      const simpleSec = Number.isFinite(+spSec.mean) ? Math.round(+spSec.mean) : null;
      const dossierMin = Number.isFinite(+dsMin.mean) ? Math.round(+dsMin.mean) : null;
      for (const [k, v] of Object.entries({ totalHours: fo.totalHours, low: lo.totalHours, high: hi.totalHours, simple: hk.simple, dossier: hk.dossier, shareTime: fo.shareDossierTime, shareDecisions: fo.shareDossierDecisions })) if (!Number.isFinite(+v)) throw new Error('decisions-2026.json: focusOnly.' + k + ' is not a number');
      decisions.time = { hours: +fo.totalHours, low: +lo.totalHours, high: +hi.totalHours, byKind: { simple: +hk.simple, dossier: +hk.dossier }, shareDecisions: +fo.shareDossierDecisions, shareTime: +fo.shareDossierTime, simpleSec, dossierMin, perDossier: true };
      const dc = decisions.dossiers;
      decisions.timeNote = {
        en: 'Areas of the mosaic = estimated time of reading and deciding (V2 model, Focus dossiers only), about ' + h(fo.totalHours) + ' h in all (range ' + h(lo.totalHours) + ' to ' + h(hi.totalHours) + ' h): simple questions ' + h(hk.simple) + ' h (range ' + h((lo.hoursByKind || {}).simple) + ' to ' + h((hi.hoursByKind || {}).simple) + ' h' + (simpleSec ? ', ~' + simpleSec + ' s mean per question' : '') + '), decision dossiers ' + h(hk.dossier) + ' h (range ' + h((lo.hoursByKind || {}).dossier) + ' to ' + h((hi.hoursByKind || {}).dossier) + ' h; ' + dc.count + ' dossiers, ' + dc.questions + ' decisions, ~' + dc.perDossier + ' questions and ~' + dossierMin + ' min per dossier, range ' + h(dsMin.low) + ' to ' + h(dsMin.high) + ' min). Dossiers represent ' + pct(fo.shareDossierDecisions) + '% of the decisions and ' + pct(fo.shareDossierTime) + '% of the time. ' + ((fo.method || {}).en || ''),
        fr: 'Surfaces de la mosaïque = temps estimé de lecture et de décision (modèle V2, dossiers Focus uniquement), environ ' + h(fo.totalHours) + ' h au total (fourchette de ' + h(lo.totalHours) + ' à ' + h(hi.totalHours) + ' h) : questions simples ' + h(hk.simple) + ' h (fourchette de ' + h((lo.hoursByKind || {}).simple) + ' à ' + h((hi.hoursByKind || {}).simple) + ' h' + (simpleSec ? ', ≈ ' + simpleSec + ' s en moyenne par question' : '') + '), dossiers de décision ' + h(hk.dossier) + ' h (fourchette de ' + h((lo.hoursByKind || {}).dossier) + ' à ' + h((hi.hoursByKind || {}).dossier) + ' h ; ' + dc.count + ' dossiers, ' + dc.questions + ' décisions, ≈ ' + dc.perDossier + ' questions et ≈ ' + dossierMin + ' min par dossier, fourchette de ' + h(dsMin.low) + ' à ' + h(dsMin.high) + ' min). Les dossiers font ' + pct(fo.shareDossierDecisions) + ' % des décisions et ' + pct(fo.shareDossierTime) + ' % du temps. ' + ((fo.method || {}).fr || '')
      };
    } else {
      const spSec = (te.secondsPerDecision || {}).simple || {}, dsMin = (te.minutesPerDecision || {}).dossier || {}, dsSec = (te.secondsPerDecision || {}).dossier || {};
      const simpleSec = Number.isFinite(+spSec.median) && Number.isFinite(+spSec.mean) ? Math.round(((+spSec.median + +spSec.mean) / 2) / 5) * 5 : Number.isFinite(+spSec.mean) ? Math.round(+spSec.mean / 5) * 5 : null;
      const dossierMin = Number.isFinite(+dsMin.mean) ? Math.round(+dsMin.mean) : Number.isFinite(+dsSec.mean) ? Math.round(+dsSec.mean / 60) : null;
      for (const [k, v] of Object.entries({ totalHours: te.totalHours, low: lo.totalHours, high: hi.totalHours, simple: hk.simple, dossier: hk.dossier, shareTime: te.dossierShareOfTime, shareDecisions: te.dossierShareOfDecisions })) if (!Number.isFinite(+v)) throw new Error('decisions-2026.json: timeEstimate.' + k + ' is not a number');
      decisions.time = { hours: +te.totalHours, low: +lo.totalHours, high: +hi.totalHours, byKind: { simple: +hk.simple, dossier: +hk.dossier }, shareDecisions: +te.dossierShareOfDecisions, shareTime: +te.dossierShareOfTime, simpleSec, dossierMin };
      decisions.timeNote = { en: 'Areas of the mosaic = estimated time of reading and deciding (V2 model), about ' + h(te.totalHours) + ' h in all (range ' + h(lo.totalHours) + ' to ' + h(hi.totalHours) + ' h): simple questions ' + h(hk.simple) + ' h' + (simpleSec ? ' (~' + simpleSec + ' s per question)' : '') + ', decision dossiers ' + h(hk.dossier) + ' h' + (dossierMin ? ' (~' + dossierMin + ' min per dossier question)' : '') + '. Dossiers represent ' + pct(te.dossierShareOfDecisions) + '% of the decisions and ' + pct(te.dossierShareOfTime) + '% of the time (nearly half). ' + ((te.method || {}).en || ''),
        fr: 'Surfaces de la mosaïque = temps estimé de lecture et de décision (modèle V2), environ ' + h(te.totalHours) + ' h au total (fourchette de ' + h(lo.totalHours) + ' à ' + h(hi.totalHours) + ' h) : questions simples ' + h(hk.simple) + ' h' + (simpleSec ? ' (≈ ' + simpleSec + ' s par question)' : '') + ', dossiers de décision ' + h(hk.dossier) + ' h' + (dossierMin ? ' (≈ ' + dossierMin + ' min par question de dossier)' : '') + '. Les dossiers font ' + pct(te.dossierShareOfDecisions) + ' % des décisions et ' + pct(te.dossierShareOfTime) + ' % du temps (près de la moitié). ' + ((te.method || {}).fr || '') };
      const tc = te.caveats || {}; if (tc.en || tc.fr) for (const l of ['en', 'fr']) decisions.timeNote[l] += ' ' + [].concat(tc[l] || []).join(' ');
    }
  } else console.log('note: no timeEstimate in decisions-2026.json: the areas of the mosaic are counts');
  // the full table (nature x form, with totals) goes to the method panel as text
  const NAT = { en: { design: 'Design', build: 'Build', run: 'Run', operational: 'Operational', unclassified: 'Not classified' }, fr: { design: 'Design', build: 'Build', run: 'Run', operational: 'Opérationnel', unclassified: 'Non classé' } };
  const nf = (l, n) => new Intl.NumberFormat(l === 'fr' ? 'fr-CA' : 'en-GB').format(n).replace(/[\u00a0\u202f]/g, ' ');
  const unN = (+t.unclassified || 0) + (os ? +os.unclassified || 0 : 0);
  decisions.tableNote = Object.fromEntries(['en', 'fr'].map((l) => [l, (l === 'fr' ? 'Tableau (questions simples + dossiers de décision = total) : ' : 'Table (simple questions + decision dossiers = total): ') +
    decisions.mosaic.natures.map((n) => NAT[l][n] + ' ' + nf(l, cell(0, n)) + ' + ' + nf(l, cell(1, n)) + ' = ' + nf(l, cell(0, n) + cell(1, n))).join(l === 'fr' ? ' ; ' : '; ') + (l === 'fr' ? ' ; total ' : '; total ') + nf(l, colSum(0)) + ' + ' + nf(l, colSum(1)) + ' = ' + nf(l, colSum(0) + colSum(1)) + '.' +
    (fo ? (l === 'fr' ? ' Les décisions à égalité de score ont été réparties au prorata dans chaque colonne.' : ' Keyword-score ties were reallocated pro rata within each column.')
      : nu ? (l === 'fr' ? ' Les ' + nf(l, unN) + ' décisions non classées par les heuristiques (' + nf(l, +t.unclassified || 0) + ' sans nature nette et ' + nf(l, os ? +os.unclassified || 0 : 0) + ' demandes opérationnelles à égalité build / run) ont été réparties au prorata dans chaque colonne.' : ' The ' + nf(l, unN) + ' decisions left unclassified by the heuristics (' + nf(l, +t.unclassified || 0) + ' nature ties and ' + nf(l, os ? +os.unclassified || 0 : 0) + ' operational build / run ties) were reallocated pro rata within each column.')
      : sp ? (l === 'fr' ? ' « Non classé » réunit les décisions sans nature trouvée et l’opérationnel ni build ni run.' : ' "Not classified" gathers the decisions with no nature found and the operational ones that are neither build nor run.') : '')]));
  const knSum = (re) => Object.entries(kn).filter(([k]) => re.test(k)).reduce((a, [, v]) => a + +v, 0);
  if (knSum(/^simple\//) !== +t.simpleQuestions || knSum(/^dossier\//) !== +t.dossiers || knSum(/\/design$/) !== +t.design || knSum(/\/operational$/) !== +t.operational) throw new Error('decisions-2026.json: kindNature does not add up to the totals');
  // period and the pace of the last two months, worded once here for both languages
  const day = (iso, l, o) => new Intl.DateTimeFormat(l === 'fr' ? 'fr-CA' : 'en-GB', Object.assign({ timeZone: 'UTC' }, o)).format(new Date(iso + 'T00:00:00Z'));
  // the period starts at the first month that has a source (January 2026 has none)
  const first = d.byMonth.find((m) => +m.simple + +m.dossier > 0);
  if (first && d.period && d.period.to) decisions.periodLabel = Object.fromEntries(['en', 'fr'].map((l) => [l, day(first.month + '-01', l, { month: 'long' }) + ' → ' + day(d.period.to, l, { month: 'long', year: 'numeric' })]));
  // today's pace, smoothed over the last three months (last3Months, written by the count)
  const l3 = d.last3Months;
  if (l3 && l3.from && Number.isFinite(+l3.perWorkedDay)) {
    decisions.recent = { perWorkingDay: +l3.perWorkedDay, from: Object.fromEntries(['en', 'fr'].map((l) => [l, day(l3.from, l, { month: 'long' })])) };
    decisions.paceNote = {
      en: 'Pace: ' + d.perWorkingDay + ' decisions per working day over the year, ' + l3.perWorkedDay + ' per working day smoothed over the last three months (' + nf('en', l3.decisions) + ' decisions across ' + l3.workedDays + ' worked days, ' + l3.from + ' → ' + l3.to + ').',
      fr: 'Rythme : ' + String(d.perWorkingDay).replace('.', ',') + ' décisions par jour travaillé sur l’année, ' + String(l3.perWorkedDay).replace('.', ',') + ' par jour travaillé lissé sur les trois derniers mois (' + nf('fr', l3.decisions) + ' décisions sur ' + l3.workedDays + ' jours travaillés, ' + l3.from + ' → ' + l3.to + ').'
    };
  }
  else console.log('note: no last3Months in decisions-2026.json: the pace of the last three months is not shown');
  // share of the agent's recommendations he followed, per unique decision (re-asked dialogs chained): method to the panel
  const nq = (d.highlights || {}).nativeQuestions || {}, ru = nq.recommendedUnique || {};
  if (Number.isFinite(+nq.recommendedFollowedShareUnique)) { const pu = Math.round(nq.recommendedFollowedShareUnique * 100), pd = Number.isFinite(+nq.recommendedFollowedSharePerDialog) ? Math.round(nq.recommendedFollowedSharePerDialog * 100) : null;
    decisions.recoNote = { en: 'Recommendation followed: ' + pu + '% (' + ru.followed + ' of ' + ru.resolvedWithRecommendation + ' unique decisions that had a recommended option and a recorded outcome), a floor' + (pd != null ? '; counted per dialog, without chaining the re-asked ones, it was ' + pd + '%' : '') + '. ' + ((nq.recommendedMethod || {}).en || ''),
      fr: 'Recommandation suivie : ' + pu + ' % (' + ru.followed + ' sur ' + ru.resolvedWithRecommendation + ' décisions uniques ayant une option recommandée et une issue enregistrée), un plancher' + (pd != null ? ' ; compté par dialogue, sans chaîner les questions reposées, c’était ' + pd + ' %' : '') + '. ' + ((nq.recommendedMethod || {}).fr || '') }; }
  const sum = (k) => d.byMonth.reduce((a, m) => a + (+m[k] || 0), 0);
  if (sum('simple') !== +t.simpleQuestions || sum('dossier') !== +t.dossiers || +t.simpleQuestions + +t.dossiers !== +t.all) throw new Error('decisions-2026.json: the months do not add up to the totals');
} else {
  console.log('WARNING: data/decisions-2026.json is absent: the view "count" shows a labelled PLACEHOLDER (no figure)');
  decisions = { placeholder: true, totals: {}, perWorkingDay: null,
    byMonth: [], mosaic: { natures: ['design', 'build', 'run'], cols: [{ kind: 'simple', v: { design: 2, build: 3, run: 2 } }, { kind: 'dossier', v: { design: 3, build: 1, run: 1 } }] },
    method: { en: 'Placeholder: the count of the decisions of 2026 is not in this build yet. The areas are a drawing, not data.', fr: 'Provisoire : le comptage des décisions de 2026 n’est pas encore dans cette version. Les surfaces sont un dessin, pas des données.' }, caveats: { en: '', fr: '' } };
}
const flat = (v) => Array.isArray(v) ? v.join('\n') : String(v == null ? '' : v);
if (content.panels.count) for (const l of ['en', 'fr']) content.panels.count[l] = [flat((decisions.method || {})[l]), (decisions.paceNote || {})[l], (decisions.timeNote || {})[l], (decisions.tableNote || {})[l], (decisions.splitNote || {})[l], (decisions.recoNote || {})[l], flat((decisions.caveats || {})[l])].filter(Boolean).join('\n');

// ---------- consistency checks ----------
const ctx = { DecisionScene: null };
const T = content.terms;
for (const [k, t] of Object.entries(T)) if (t.en == null || t.fr == null) throw new Error('term without en/fr: ' + k);
// views.js needs the scene constants only: evaluate scene.js with a stub engine namespace
const sandbox = { DECISION_DATA: { content, decisions } };
new Function('window', rd('src/scene.js'))(sandbox);
new Function('window', rd('src/views.js'))(sandbox);
const VIEWS = sandbox.DECISION_VIEWS;
const need = (k, where) => { if (!T[k]) throw new Error(`${where}: unknown term ${k}`); };
for (const [id, v] of Object.entries(VIEWS)) {
  need(v.title, id); need(v.sub, id); need('st.' + v.chip, id);
  if (!content.views[id]) throw new Error('view without "about" text: ' + id);
  if (!content.viewLabels[id]) throw new Error('view without label: ' + id);
  if (!content.chapters.some((c) => c.id === v.chapter && c.views.includes(id))) throw new Error('view not in its chapter: ' + id);
  for (const l of v.labels) { if (l.k) need(l.k, id); if (l.sub) need(l.sub, id); if (l.kw && !content.panels[l.kw]) throw new Error(`${id}: unknown panel ${l.kw}`); }
  for (const s of content.views[id].sources) if (!content.sources[s]) throw new Error(`${id}: unknown source ${s}`);
}
for (const c of content.chapters) need('nav.' + c.id, 'chapter');
for (const id of content.sequence) if (!VIEWS[id]) throw new Error('sequence: unknown view ' + id);
for (const [id, p] of Object.entries(content.panels)) {
  need(p.term, 'panel ' + id);
  for (const s of p.sources) if (!content.sources[s]) throw new Error(`panel ${id}: unknown source ${s}`);
  if (p.quote && !kn.description.includes(p.quote)) throw new Error(`panel ${id}: quote not in the keynote abstract`);
}

// ---------- three.js as a classic script ----------
let three = rd('assets/three.module.min.js');
const ex = three.lastIndexOf('export{');
if (ex < 0) throw new Error('three: export block not found');
const names = three.slice(ex + 7, three.lastIndexOf('}')).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [a, b] = s.split(/\s+as\s+/); return `${b || a}:${a}`; });
three = '(function(){' + three.slice(0, ex) + ';window.THREE={' + names.join(',') + '};})();';

const DATA = { logo: rd('assets/devmtl-logo.svg').replace(/<!--[\s\S]*?-->/g, ''), content, subs, decisions };
const escS = (s) => s.replace(/<\/script/gi, '<\\/script');
const font = fs.readFileSync(path.join(root, 'assets/inter-latin-wght-normal.woff2')).toString('base64');
const js = ['src/engine.js', 'src/gfx.js', 'src/art.js', 'src/scene.js', 'src/people.js', 'src/views.js', 'src/main.js'].map(rd).join('\n');
const html = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Savoir décider — keynote /dev/mtl 2026</title>
<style>@font-face{font-family:"Inter Variable";font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${font}) format("woff2");}
${rd('src/decision.base.css')}
${rd('src/decision.css')}</style></head>
<body><div id="decision"></div>
<script>${escS(three)}</script>
<script>window.DECISION_DATA=${escS(JSON.stringify(DATA))};</script>
<script>${escS(js)}</script>
<script>window.__decisionLog=[];window.DecisionMain.start(document.getElementById('decision'));</script>
</body></html>
`;
// One French word family is banned from every output.
const BAN = new RegExp('honn[êe]te', 'i');
if (BAN.test(html)) throw new Error('banned word family found in the output');
if (/src=["']https?:|href=["']https?:[^"']*\.(css|js)/i.test(html.replace(three, ''))) throw new Error('external resource reference found');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/decision.html'), html);
fs.writeFileSync(path.join(root, 'dist/host-demo.html'), `<!doctype html><html><head><meta charset="utf-8"><title>host demo</title>
<style>html,body{margin:0;height:100%;background:#0b0d32;color:#fff;font:14px system-ui}main{display:grid;grid-template-rows:auto 1fr;height:100%}
.bar{padding:8px 12px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}iframe{border:0;width:min(100vw,calc((100vh - 44px)*16/9));aspect-ratio:16/9;margin:auto;display:block;background:#fff}button{font:inherit}</style></head>
<body><main><div class="bar"><button id="p">prev</button><button id="n">next</button><button data-v="blind">blind</button><button data-v="decide">decide</button><button data-v="arch">arch</button><button data-v="spec">spec</button><button data-v="build">build</button><button id="sq">sequence build,decide</button><button id="sq0">sequence default</button><span id="log"></span></div>
<iframe id="f" src="decision.html" allow="fullscreen; autoplay"></iframe></main>
<script>var f=document.getElementById('f'),log=document.getElementById('log');window.__msgs=[];
function send(m){m.slide='decision';f.contentWindow.postMessage(m,'*');}
document.getElementById('p').onclick=function(){send({type:'prev'})};document.getElementById('n').onclick=function(){send({type:'next'})};
document.getElementById('sq').onclick=function(){send({type:'sequence',views:['build','decide','nope']})};document.getElementById('sq0').onclick=function(){send({type:'sequence',views:[]})};
document.querySelectorAll('[data-v]').forEach(function(b){b.onclick=function(){send({type:'goto',view:b.dataset.v})}});
window.addEventListener('message',function(e){if(e.data&&e.data.source==='slide'){window.__msgs.push(e.data);log.textContent=JSON.stringify(e.data).slice(0,160);}});</script></body></html>
`);
// the speaker's media (clip for the first chapter): copied next to the page, never inlined
const mdir = path.join(root, 'media');
if (fs.existsSync(mdir)) { fs.mkdirSync(path.join(root, 'dist/media'), { recursive: true }); for (const f of fs.readdirSync(mdir)) if (!/\.md$/i.test(f)) fs.copyFileSync(path.join(mdir, f), path.join(root, 'dist/media', f)); }
console.log('dist/decision.html', (html.length / 1024).toFixed(0) + ' kB;', Object.keys(VIEWS).length, 'views,', content.sequence.length, 'steps,', Object.keys(T).length, 'terms');
