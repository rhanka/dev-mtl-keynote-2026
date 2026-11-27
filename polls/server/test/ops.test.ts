// Tests of polls/server/src/ops.ts: synthetic participants (valid against the real questionnaire, varied, seedable,
// stable per index), arrival plan, JSON backups (disk + S3 copy), and the pre-rendered "faits marquants" slide
// (LLM dossier used as is, deterministic rules flagged "sans LLM", no PII, < 5 masking kept).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildResults, getScoredQuestions, validateAnswers } from '../src/analytics.ts';
import type { StoredSubmission } from '../src/analytics.ts';
import { buildAggregateCatalog, validateAndReinjectAnalysis } from '../src/analysis.ts';
import {
  SANS_LLM_BADGE,
  buildSlidePayload,
  createBackupSink,
  generateSyntheticParticipants,
  isBackupId,
  isPollMode,
  planArrivals,
  syntheticParticipantAt,
} from '../src/ops.ts';

const toSubmissions = (count: number, seed = 7): StoredSubmission[] =>
  generateSyntheticParticipants(count, seed).map((p, i) => ({
    submissionId: 'sim-' + i,
    formatId: 'v2',
    respondentType: p.respondentType,
    defaultScope: p.defaultScope,
    depthMode: p.depthMode,
    selectedThemes: p.selectedThemes,
    answers: p.answers,
    isComplete: p.isComplete,
    answeredCount: p.answeredCount,
    returned: false,
    createdAt: 1_764_250_000_000 + i * 1000,
  }));

const funnel = (n: number) => ({ enrolled: n, returnedWithin30m: 0, openFeedbackCount: 0 });

test('mode guard values', () => {
  assert.equal(isPollMode('rehearsal'), true);
  assert.equal(isPollMode('live'), true);
  assert.equal(isPollMode('LIVE'), false);
  assert.equal(isPollMode(undefined), false);
});

test('synthetic participants: valid answers, varied distributions, FR/EN open answers, stable per seed and index', () => {
  const ps = generateSyntheticParticipants(147, 20261127);
  assert.equal(ps.length, 147);
  for (const p of ps) {
    const v = validateAnswers('v2', p.answers, {
      allowEmpty: false,
      defaultScope: p.defaultScope,
      depthMode: p.depthMode,
      selectedThemes: p.selectedThemes,
    });
    assert.equal(v.ok, true, 'participant ' + p.index + ' must pass server validation');
    assert.ok(p.fillMs > 0);
    if (p.openFeedback) {
      assert.ok(p.openFeedback.length <= 280);
      assert.doesNotMatch(p.openFeedback, /@|\d|honn/i);
    }
  }
  const types = new Set(ps.map((p) => p.respondentType));
  assert.ok(types.size >= 4, 'several organisation types');
  const scopes = new Set(ps.map((p) => p.defaultScope));
  assert.deepEqual([...scopes].sort(), ['both', 'enterprise', 'personal']);
  assert.ok(ps.some((p) => p.depthMode === 'deep') && ps.some((p) => p.depthMode === 'fast'));
  assert.ok(ps.some((p) => !p.isComplete) || ps.every((p) => p.isComplete));
  const open = ps.filter((p) => p.openFeedback);
  assert.ok(open.length >= 15, 'about a fifth leave an open answer');
  assert.ok(open.some((p) => p.locale === 'fr') && open.some((p) => p.locale === 'en'));
  // Deep participants answer deep questions from their themes
  const deepIds = new Set(getScoredQuestions().filter((q) => q.tier === 'deep').map((q) => q.id));
  assert.ok(ps.some((p) => p.depthMode === 'deep' && Object.keys(p.answers).some((k) => deepIds.has(k))));

  // Determinism: same seed same people, index lookup matches, another seed differs
  assert.deepEqual(generateSyntheticParticipants(20, 20261127), ps.slice(0, 20));
  assert.deepEqual(syntheticParticipantAt(42, 20261127), ps[42]);
  assert.notDeepEqual(generateSyntheticParticipants(20, 99).map((p) => p.answers), ps.slice(0, 20).map((p) => p.answers));
  assert.equal(syntheticParticipantAt(-1), null);
});

test('arrival plan: every participant arrives then submits within the run, early burst', () => {
  const ps = generateSyntheticParticipants(147, 3);
  const ev = planArrivals(ps, 240_000, 3);
  assert.equal(ev.length, 294);
  const arrive = new Map<number, number>();
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i].atMs >= ev[i - 1].atMs);
  for (const e of ev) {
    assert.ok(e.atMs >= 0 && e.atMs <= 240_000);
    if (e.kind === 'arrive') arrive.set(e.index, e.atMs);
    else assert.ok(e.atMs >= (arrive.get(e.index) ?? Infinity));
  }
  const firstHalf = ev.filter((e) => e.kind === 'arrive' && e.atMs < 72_000).length;
  assert.ok(firstHalf > 147 / 2, 'more than half arrive in the first 30 % of the run');
  const zero = planArrivals(ps.slice(0, 5), 0, 3);
  assert.ok(zero.every((e) => e.atMs === 0));
});

test('backups: JSON file on disk before purge, S3 copy, listing and read; memory sink when no dir', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'poll-backups-'));
  const puts: string[] = [];
  const fakeFetch = (async (url: any, init: any) => {
    puts.push(String(url) + ' ' + init.method + ' ' + init.headers['content-type']);
    return new Response('', { status: 200 });
  }) as unknown as typeof fetch;
  let t = Date.UTC(2026, 10, 27, 14, 30, 12, 345);
  const sink = createBackupSink({
    dir,
    s3: { endpoint: 'https://s3.test', region: 'fr-par', bucket: 'b', accessKey: 'ak', secretKey: 'sk', prefix: 'keynote-feedbacks' },
    fetchImpl: fakeFetch,
    now: () => t,
  });
  const payload = {
    formatId: 'v2' as const,
    status: 'open' as const,
    mode: 'rehearsal' as const,
    rev: 12,
    submissions: toSubmissions(6).map((s) => ({ ...s, simulated: true })),
    openFeedback: [{ text: 'Bravo', simulated: true }],
    analysis: null,
    counts: { submissions: 6, simulated: 6, real: 0, openFeedback: 1, companyNames: 0, enrollments: 6 },
  };
  const a = await sink.write(payload, 'reset');
  assert.equal(a.id, '20261127T143012345Z-reset');
  assert.ok(isBackupId(a.id));
  assert.equal(a.s3Key, 'keynote-feedbacks/poll-backups/' + a.id + '.json');
  assert.match(puts[0], /^https:\/\/s3\.test\/b\/keynote-feedbacks\/poll-backups\/20261127T143012345Z-reset\.json PUT application\/json$/);
  const onDisk = JSON.parse(fs.readFileSync(path.join(dir, a.id + '.json'), 'utf8'));
  assert.equal(onDisk.schema, 'keynote-poll/backup@1');
  assert.equal(onDisk.submissions.length, 6);
  const b = await sink.write(payload, 'reset'); // same millisecond: unique id
  assert.equal(b.id, a.id + '-2');
  t += 60_000;
  const c = await sink.write(payload, 'mode live');
  assert.equal(c.id, '20261127T143112345Z-mode-live');
  assert.deepEqual(sink.list().map((x) => x.id), [c.id, b.id, a.id]);
  assert.equal(sink.list()[0].counts.submissions, 6);
  assert.ok(sink.read(a.id)!.includes('"reset"'));
  assert.equal(sink.read('../etc/passwd'), null);

  const failing = createBackupSink({
    dir,
    s3: { endpoint: 'https://s3.test', region: 'r', bucket: 'b', accessKey: 'a', secretKey: 's', prefix: '' },
    fetchImpl: (async () => new Response('', { status: 503 })) as unknown as typeof fetch,
    now: () => t,
  });
  const d = await failing.write(payload, 'purge');
  assert.ok(d.file, 'disk copy kept even when S3 fails');
  assert.match(d.s3Error || '', /HTTP 503/);

  const mem = createBackupSink({ now: () => t });
  const e = await mem.write(payload, 'purge');
  assert.equal(e.file, null);
  assert.equal(mem.list().length, 1);
  assert.ok(mem.read(e.id));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('slide payload: rules fallback flagged "sans LLM", LLM dossier used as is, numbers from aggregates, no PII', () => {
  const subs = toSubmissions(147);
  const results = buildResults('v2', 'open', 9, subs, funnel(160), 1_764_250_000_000);
  const slide = buildSlidePayload(results, null, { mode: 'rehearsal', simulated: 147, nowIso: '2026-11-27T14:00:00.000Z' });
  assert.equal(slide.schema, 'keynote-poll/slide@1');
  assert.equal(slide.llm, false);
  assert.deepEqual(slide.badge, SANS_LLM_BADGE);
  assert.equal(slide.badge!.fr, 'sans LLM');
  assert.equal(slide.source, 'rules-fallback');
  assert.equal(slide.counts.submitted, 147);
  assert.equal(slide.counts.simulated, 147);
  assert.equal(slide.counts.real, 0);
  assert.ok(slide.fr.facts.length >= 3 && slide.fr.facts.length <= 5);
  assert.equal(slide.en.facts.length, slide.fr.facts.length);
  for (const f of [...slide.fr.facts, ...slide.en.facts]) {
    assert.ok(f.figures.length >= 1);
    assert.match(f.text, /\d/);
    for (const g of f.figures) assert.ok(g.n >= 5);
  }
  const json = JSON.stringify(slide);
  assert.doesNotMatch(json, /[^\s"@]+@[^\s"@]+\.[a-z]|email|hmac|company/i);

  const catalog = buildAggregateCatalog(results);
  const ids = Object.keys(catalog.metrics).filter((k) => k.endsWith(':room')).slice(0, 4);
  const raw = {
    fr: {
      title: 'Ce que dit la salle',
      findings: ids.map((id) => ({ sector: 'room', text: `Dans la salle, {{${id}}} choisissent cette option.` })),
      tensions: [{ text: 'Les usages avancent plus vite que les règles.' }],
      lifecycleTakeaway: 'Rendez chaque décision explicite avant de déléguer.',
    },
    en: {
      title: 'What the room says',
      findings: ids.map((id) => ({ sector: 'room', text: `Across the room, {{${id}}} pick this option.` })),
      tensions: [{ text: 'Usage moves faster than the rules.' }],
      lifecycleTakeaway: 'Make each decision explicit before delegating.',
    },
  };
  const checked = validateAndReinjectAnalysis(JSON.stringify(raw), catalog, { source: 'llm', model: 'm1', provider: 'p' });
  assert.equal(checked.ok, true);
  if (!checked.ok) return;
  const llmSlide = buildSlidePayload(results, checked.dossier, { mode: 'live', simulated: 0 });
  assert.equal(llmSlide.llm, true);
  assert.equal(llmSlide.badge, null);
  assert.equal(llmSlide.source, 'llm');
  assert.equal(llmSlide.model, 'm1');
  assert.equal(llmSlide.fr.facts.length, 4);
  assert.equal(llmSlide.fr.facts[0].figures[0].metricId, ids[0]);
  assert.equal(llmSlide.stale, false);
  assert.equal(buildSlidePayload(buildResults('v2', 'open', 11, subs, funnel(160), 1), checked.dossier, { mode: 'live', simulated: 0 }).stale, false);
  const later = buildResults('v2', 'open', 12, toSubmissions(150), funnel(160), 1_764_250_000_000);
  assert.equal(buildSlidePayload(later, checked.dossier, { mode: 'live', simulated: 0 }).stale, true);

  const few = buildResults('v2', 'open', 1, subs.slice(0, 3), funnel(3), 1_764_250_000_000);
  const emptySlide = buildSlidePayload(few, null, { mode: 'rehearsal', simulated: 3 });
  assert.equal(emptySlide.source, 'empty');
  assert.equal(emptySlide.fr.facts.length, 0);
});
