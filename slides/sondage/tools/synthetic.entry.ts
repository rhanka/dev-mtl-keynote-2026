// Entry bundled by synthetic.mjs: the illustrative synthesis of the results slide, from the calibrated generator of the poll.
import { buildResults } from '../../../polls/server/src/analytics.ts';
import type { StoredSubmission } from '../../../polls/server/src/analytics.ts';
import { DEFAULT_SIMULATION_COUNT, DEFAULT_SIMULATION_SEED, buildSlidePayload, generateSyntheticParticipants } from '../../../polls/server/src/ops.ts';

const AT = Date.parse('2026-11-27T14:00:00.000Z'), N = DEFAULT_SIMULATION_COUNT;
const subs: StoredSubmission[] = generateSyntheticParticipants(N, DEFAULT_SIMULATION_SEED).map((p, i) => ({
  submissionId: 'syn-' + i, formatId: 'v2', respondentType: p.respondentType, defaultScope: p.defaultScope, depthMode: p.depthMode,
  selectedThemes: p.selectedThemes, answers: p.answers, isComplete: p.isComplete, answeredCount: p.answeredCount, returned: false, createdAt: AT,
}));
const results = buildResults('v2', 'open', 1, subs, { enrolled: N, returnedWithin30m: 0 }, AT);
const slide = buildSlidePayload(results, null, { mode: 'rehearsal', simulated: N, nowIso: new Date(AT).toISOString() });
// Leading published answer of each core question, as the slide computes it from the live aggregates.
const leaders = results.stats.filter((q) => q.tier === 'core' && q.n).map((q) => {
  const best = q.options.filter((o) => !o.masked && typeof o.pct === 'number').sort((a, b) => (b.pct as number) - (a.pct as number))[0];
  return best ? { fr: best.fr, en: best.en, qfr: q.label.fr, qen: q.label.en, pct: Math.round(best.pct as number), n: best.n } : null;
}).filter(Boolean).slice(0, 5);
process.stdout.write(JSON.stringify({ seed: DEFAULT_SIMULATION_SEED, count: N, slide, leaders }, null, 1) + '\n');
