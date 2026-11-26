// Lists what the local script editor ("Éditable" mode of the deck page) changed, as Markdown, so that the owner's texts can
// be read back without the interface:   node presenter/tools/subs-alt.mjs [--scenario <name>] [--log] [--json]
//   1. the alternative subtitles in force (field `subsAlt` of the script: voice untouched), sentence by sentence;
//   2. the chapters whose script was rewritten and wait for a new voice take (`retake: true`);
//   3. with --log, every save of presenter/subs-alt.log.jsonl (subtitles, script and cues, before / after).
// Reads presenter/script.json (scenario "full-track") or presenter/scenarios/<name>.json. Writes nothing.
import fs from 'node:fs'; import path from 'node:path';
const P = path.join(path.dirname(new URL(import.meta.url).pathname), '..'), A = process.argv.slice(2);
const arg = (n, d) => { const i = A.indexOf('--' + n); return i < 0 ? d : A[i + 1] && !A[i + 1].startsWith('--') ? A[i + 1] : true; };
const scenario = String(arg('scenario', 'full-track')), file = scenario === 'full-track' ? path.join(P, 'script.json') : path.join(P, 'scenarios', scenario + '.json');
if (!/^[a-z0-9][a-z0-9-]*$/.test(scenario) || !fs.existsSync(file)) { console.error('unknown scenario: ' + scenario); process.exit(2); }
const SC = JSON.parse(fs.readFileSync(file, 'utf8')), logFile = path.join(P, 'subs-alt.log.jsonl');
const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter((x) => x && (x.scenario || 'full-track') === scenario) : [];
const cell = (s) => String(s == null ? '' : s).replace(/\|/g, '\\|').replace(/\n/g, ' '), day = (iso) => String(iso || '').slice(0, 16).replace('T', ' ');
const rows = [];
for (const c of SC.chapters) for (const lang of ['fr', 'en']) {
  const a = c.subsAlt && c.subsAlt[lang]; if (!a) continue; const n = Math.max(a.lines.length, (c[lang] || []).length);
  for (let i = 0; i < n; i++) if ((c[lang] || [])[i] !== a.lines[i]) rows.push({ chapter: c.id, lang, sentence: i + 1, original: (c[lang] || [])[i] ?? null, alternative: a.lines[i] ?? null, at: a.at, sameCount: a.lines.length === (c[lang] || []).length });
}
const retake = SC.chapters.filter((c) => c.retake).map((c) => { const last = log.filter((l) => l.kind === 'script' && l.chapter === c.id).pop(); return { chapter: c.id, at: last ? last.at : null, fr: c.fr, en: c.en }; });
if (arg('json', false)) { console.log(JSON.stringify({ scenario, subsAlt: rows, retake, log: arg('log', false) ? log : undefined }, null, 1)); process.exit(0); }
const out = ['# Textes de l’éditeur local — scénario ' + scenario, ''];
out.push('## Sous-titres alternatifs en vigueur (' + rows.length + ' ligne(s), la voix ne change pas)', '');
if (rows.length) { out.push('| Chapitre | Langue | N° | Texte original | Texte alternatif | Modifié le |', '|---|---|---|---|---|---|'); for (const r of rows) out.push('| ' + [r.chapter, r.lang, r.sentence + (r.sameCount ? '' : ' *'), cell(r.original ?? '—'), cell(r.alternative ?? '—'), day(r.at)].join(' | ') + ' |'); if (rows.some((r) => !r.sameCount)) out.push('', '\\* découpage différent du script : les lignes se répartissent sur la durée de la voix du chapitre.'); }
else out.push('Aucun.');
out.push('', '## Script réécrit, voix à régénérer (' + retake.length + ' chapitre(s))', '');
if (retake.length) { out.push('| Chapitre | Appliqué le | Texte français | Texte anglais |', '|---|---|---|---|'); for (const r of retake) out.push('| ' + [r.chapter, day(r.at) || '—', cell(r.fr.join(' ¶ ')), cell(r.en.join(' ¶ '))].join(' | ') + ' |');
  out.push('', 'Régénérer : `node presenter/voice/clone-v2.mjs --only ' + retake.map((r) => r.chapter).join(',') + ' …` (presenter/README.md), puis retirer `"retake": true` de ces chapitres.'); }
else out.push('Aucun.');
if (arg('log', false)) {
  const show = (o) => (!o ? '—' : o.cues ? o.cues.map((q) => q.at + (q.word ? ' « ' + (typeof q.word === 'string' ? q.word : q.word.fr + ' / ' + q.word.en) + ' »' : '') + ' ' + JSON.stringify(q.send || q.gesture || q.gaze || '')).join(' ; ') : (o.subs || o.script || []).join(' ¶ ') || '—');
  out.push('', '## Journal (' + log.length + ' enregistrement(s), presenter/subs-alt.log.jsonl)', '');
  if (log.length) { out.push('| Date | Type | Chapitre | Langue | Avant | Après |', '|---|---|---|---|---|---|'); for (const l of log) out.push('| ' + [day(l.at), { subs: 'sous-titres', script: 'script', cues: 'actions ◆', revert: 'retour à l’original' }[l.kind] || l.kind, l.chapter, l.lang || '', cell(show(l.kind === 'subs' && !l.before.subs ? { script: l.before.script } : l.before)), cell(show(l.after))].join(' | ') + ' |'); }
  else out.push('Vide.');
}
console.log(out.join('\n'));
