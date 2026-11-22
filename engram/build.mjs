// Builds the engram corpus + semantic extraction and the day-map data for the dossier page.
// Single source: daymap.source.json (judgments) + speakers-2026.json (dev-mtl.ca site data).
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const src = JSON.parse(fs.readFileSync(path.join(here, 'daymap.source.json'), 'utf8'));
const people = JSON.parse(fs.readFileSync(path.join(here, 'speakers-2026.json'), 'utf8'));
const slugOf = (img) => path.basename(img).replace(/\.[a-z]+$/i, '');
const bySlug = new Map(people.map((p) => [slugOf(p.image), p]));
const TRACKS = { 1: 'Track 1 (FR)', 2: 'Track 2 (EN)', 3: 'Track 3 (Communautés)' };
// The owner's rule forbids one French word family anywhere in outputs; elide it from quoted site text.
const clean = (s) => (s || '').replace(/\s*honn[êe]te(ment|té)?/gi, ' […]').trim();

const corpus = path.join(here, 'corpus');
fs.rmSync(corpus, { recursive: true, force: true });
for (const d of ['talks', 'trends']) fs.mkdirSync(path.join(corpus, d), { recursive: true });

const fam = new Map(src.families.map((f) => [f.id, f]));
const trendById = new Map(src.trends.map((t) => [t.id, t]));
const nodes = [];
const edges = [];
const node = (id, label, file, extra = {}) => nodes.push({ id, label, file_type: extra.file_type || 'concept', source_file: file, source_location: null, source_url: extra.url || null, captured_at: '2026-11-21', author: null, contributor: null, rationale: extra.rationale || null });
const edge = (s, t, relation, confidence, score, file, rationale) => edges.push({ source: s, target: t, relation, confidence, confidence_score: score, source_file: file, source_location: null, weight: score, ...(rationale ? { rationale } : {}) });

// Keynote
const key = people.find((p) => /^Keynote/.test(p.title || ''));
fs.writeFileSync(path.join(corpus, 'keynote.md'), `---\nsource_url: https://www.dev-mtl.ca/speaker/fabien-antoine\ncaptured_at: 2026-11-21\n---\n# ${key.title}\n\n08:30, plénière d'ouverture.\n\n${clean(key.description)}\n`);
node('keynote', 'Keynote : Du code à la décision', 'keynote.md', { file_type: 'document', url: 'https://www.dev-mtl.ca/speaker/fabien-antoine' });

// Families + trends
for (const f of src.families) node(`family_${f.id}`, f.fr, 'trends/' + f.id + '.md');
for (const t of src.trends) {
  const file = `trends/${t.id}.md`;
  const body = t.facts.map((x) => `- ${x.t} — ${x.src} (${x.status}) ${x.url}`).join('\n');
  fs.writeFileSync(path.join(corpus, file), `---\ncaptured_at: 2026-11-21\n---\n# Tendance : ${t.fr} (${t.en})\n\nFamille : ${fam.get(t.family).fr}\n\n${body}\n`);
  node(`trend_${t.id}`, t.fr, file, { url: t.facts[0]?.url });
  edge(`trend_${t.id}`, `family_${t.family}`, 'part_of', 'EXTRACTED', 1.0, file);
  edge('keynote', `trend_${t.id}`, 'frames', 'INFERRED', 0.7, 'keynote.md', 'la keynote tend ce fil pour la journée');
}

// Talks + speakers
const outTalks = [];
for (const t of src.talks) {
  const ps = t.speakers.map((s) => { const p = bySlug.get(s); if (!p) throw new Error('unknown speaker ' + s); return p; });
  const p0 = ps[0];
  const file = `talks/${t.id}.md`;
  const url = `https://www.dev-mtl.ca/speaker/${t.speakers[0]}`;
  const bios = ps.map((p) => `## ${p.name}${p.position ? ' — ' + p.position : ''}\n\n${clean(p.bio) || '(bio non publiée)'}`).join('\n\n');
  fs.writeFileSync(path.join(corpus, file), `---\nsource_url: ${url}\ncaptured_at: 2026-11-21\nauthor: ${ps.map((p) => p.name).join(', ')}\n---\n# ${p0.title}\n\n${t.time}, ${TRACKS[t.track]}\n\n${clean(p0.description) || '(description non publiée)'}\n\n${bios}\n`);
  node(`talk_${t.id}`, p0.title, file, { file_type: 'document', url });
  edge('keynote', `talk_${t.id}`, 'hands_off_to', 'INFERRED', 0.8, 'keynote.md');
  for (const p of ps) {
    const pid = `person_${slugOf(p.image)}`;
    if (!nodes.some((n) => n.id === pid)) node(pid, p.name, file, { url });
    edge(pid, `talk_${t.id}`, 'presents', 'EXTRACTED', 1.0, file);
  }
  for (const [trend, conf, score, why] of t.links) {
    if (!trendById.has(trend)) throw new Error('unknown trend ' + trend);
    edge(`talk_${t.id}`, `trend_${trend}`, 'addresses', conf, score, file, why);
  }
  outTalks.push({
    id: t.id, time: t.time, track: t.track, trackLabel: TRACKS[t.track], title: p0.title,
    short_fr: t.short_fr, short_en: t.short_en,
    speakers: ps.map((p) => ({ name: p.name, position: p.position || '', photo: `faces/${slugOf(p.image)}.jpg` })),
    description: clean(p0.description), links: t.links.map(([trend, conf, score, why]) => ({ trend, conf, score, why })),
  });
}
for (const [a, b, score, why] of src.similar) edge(`talk_${a}`, `talk_${b}`, 'semantically_similar_to', 'INFERRED', score, `talks/${a}.md`, why);

fs.writeFileSync(path.join(here, 'semantic.json'), JSON.stringify({ nodes, edges, hyperedges: [], input_tokens: 0, output_tokens: 0 }, null, 1));
const data = { families: src.families, trends: src.trends, talks: outTalks, similar: src.similar.map(([a, b, score, why]) => ({ a, b, score, why })),
  keynote: { title: key.title.replace(/^Keynote - /, ''), photo: 'faces/fabien-antoine.jpg', name: key.name } };
fs.writeFileSync(path.join(here, '..', 'artifact', 'daymap-data.js'), '// Generated by engram/build.mjs from daymap.source.json and dev-mtl.ca speaker data.\nwindow.KD_DAYMAP = ' + JSON.stringify(data) + ';\n');
console.log(`corpus: ${src.talks.length} talks, ${src.trends.length} trends; semantic: ${nodes.length} nodes, ${edges.length} edges`);
