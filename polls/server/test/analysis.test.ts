// Tests for LLM poll analysis on v2: strict JSON schema, figure reinjection (zero free numbers),
// out-of-template rejection -> rule-based fallback, zero individual data / PII / < 5 cells in HTTP body,
// 60 s timeout fallback, periodic 60 s pass after 100 responses, and stage-laptop analyst flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANALYSIS_NOTICES,
  buildAggregateCatalog,
  buildLlmAggregatePayload,
  buildRuleBasedAnalysis,
  runAnalysisPass,
  validateAndReinjectAnalysis,
} from '../src/analysis.ts';
import { buildResults } from '../src/analytics.ts';
import type { StoredSubmission } from '../src/analytics.ts';
import { createPollApp } from '../src/app.ts';
import {
  DEFAULT_LLM_MODEL,
  DEFAULT_LLM_TIMEOUT_MS,
  FALLBACK_LLM_MODEL,
  createClusterMeshSeatAdapter,
  createHttpGatewayAdapter,
} from '../src/llm-adapter.ts';
import type { LlmAdapter } from '../src/llm-adapter.ts';
import { createOidc } from '../src/oidc.ts';
import { SqlitePollStore } from '../src/storage.ts';
import { createInitialAnalystState, runAnalystCycle } from '../../analyst/src/cli.ts';

function makeSubmissions(count: number): StoredSubmission[] {
  const types = ['manuf', 'services', 'pme', 'startup', 'autre'] as const;
  const rows: StoredSubmission[] = [];
  for (let i = 0; i < count; i++) {
    const type = types[i % types.length];
    const isStartup = type === 'startup';
    // Only 2 respondents pick 'kimi' so it stays strictly < 5 (masked!)
    const tools = i < 2 ? ['kimi', 'ide'] : isStartup ? ['claude', 'ide'] : ['ide'];
    rows.push({
      submissionId: `sub-${i}`,
      formatId: 'v2',
      respondentType: type,
      defaultScope: i % 4 === 0 ? 'both' : 'enterprise',
      depthMode: 'fast',
      selectedThemes: [],
      answers: {
        type,
        ai_impact_year: isStartup ? 'imp_vpos' : 'imp_pos',
        code_tools: i % 4 === 0 ? { enterprise: tools, personal: ['claude', 'ide'] } : { enterprise: tools },
        memory: { enterprise: i % 2 === 0 ? 'none' : 'files' },
        hidden_decision: { enterprise: isStartup ? 'hd_often' : 'hd_sometimes' },
        autonomy: { enterprise: isStartup ? 'c3' : i % 2 === 0 ? 'c2' : 'c1' },
        career_role_change: isStartup ? 'rc_scope' : 'rc_tasks',
        role_shift: { enterprise: i % 2 === 0 ? 'rs_spec' : 'rs_review' },
        career_time_split:
          i % 4 === 0
            ? { enterprise: 'ts_review', personal: 'ts_orchestrate' }
            : { enterprise: 'ts_code' },
        career_junior_hiring: 'jh_changed',
        career_employer_training: 'tr_tools',
        career_outlook: 'co_pos',
      },
      isComplete: true,
      answeredCount: 12,
      returned: false,
      createdAt: 1_764_250_000_000 + i * 1000,
    });
  }
  return rows;
}

function validRawModelPayload() {
  return JSON.stringify({
    fr: {
      title: 'Outils installés, mémoire absente et rôles en mouvement',
      findings: [
        {
          sector: 'room',
          text: 'Dans la salle, {{q:code_tools:ide:room}} utilisent un agent d’IDE.',
        },
        {
          sector: 'startup',
          text: 'En startup, {{q:code_tools:claude:startup}} utilisent Claude Code.',
        },
        {
          sector: 'room',
          text: 'Dans la salle, {{c:hidden_any:room}} ont déjà jeté un travail d’agent.',
        },
        {
          sector: 'room',
          text: 'Dans la salle, {{c:ai_impact_pos:room}} jugent l’effet de l’IA positif.',
        },
      ],
      tensions: [
        {
          text: 'Dans la salle, {{q:memory:none:room}} repartent sans mémoire alors que {{c:deleg_high:room}} délèguent des lots.',
        },
      ],
      lifecycleTakeaway:
        'Versionnez le contexte du dépôt et rendez chaque décision explicite avant de déléguer.',
    },
    en: {
      title: 'Tools in place, missing memory, and shifting roles',
      findings: [
        {
          sector: 'room',
          text: 'Across the room, {{q:code_tools:ide:room}} use an IDE agent.',
        },
        {
          sector: 'startup',
          text: 'In startups, {{q:code_tools:claude:startup}} use Claude Code.',
        },
        {
          sector: 'room',
          text: 'Across the room, {{c:hidden_any:room}} have discarded agent work.',
        },
        {
          sector: 'room',
          text: 'Across the room, {{c:ai_impact_pos:room}} rate AI as having a positive effect.',
        },
      ],
      tensions: [
        {
          text: 'Across the room, {{q:memory:none:room}} start with no memory while {{c:deleg_high:room}} delegate batches.',
        },
      ],
      lifecycleTakeaway:
        'Commit repository context and make each decision explicit before delegating work.',
    },
  });
}

test('schema validation and exact figure reinjection (zero free numbers allowed)', () => {
  const results = buildResults('v2', 'closed', 42, makeSubmissions(150), {
    enrolled: 170,
    returnedWithin30m: 20,
  });
  const catalog = buildAggregateCatalog(results);

  assert.equal(catalog.metrics['q:code_tools:kimi:room'], undefined);
  assert.equal(catalog.metrics['q:code_tools:ide:room'].value, 100);
  assert.equal(catalog.metrics['q:code_tools:claude:startup'].value, 100);
  assert.equal(catalog.metrics['c:ai_impact_pos:room'].value, 100);
  assert.ok(catalog.metrics['q:code_tools:claude:personal']);
  assert.equal(catalog.metrics['q:code_tools:claude:personal'].scope, 'personal');
  assert.equal(catalog.metrics['q:code_tools:ide:enterprise'].scope, 'enterprise');
  assert.ok(catalog.metrics['c:role_changed:room']);
  assert.equal(catalog.metrics['c:role_changed:room'].section, 'carriere');
  assert.ok(catalog.metrics['c:time_non_code:enterprise']);
  assert.ok(catalog.metrics['c:time_non_code:personal']);
  assert.ok(catalog.metrics['c:junior_shift:room']);
  assert.ok(catalog.metrics['c:training_gap:room']);
  assert.ok(catalog.metrics['c:outlook_pos:room']);

  const llmPayload = buildLlmAggregatePayload(catalog);
  assert.deepEqual(llmPayload.scopes, ['enterprise', 'personal']);
  assert.ok(llmPayload.sections.includes('carriere'));
  assert.ok(llmPayload.metrics.some((m) => m.scope === 'personal' && m.section === 'carriere'));
  assert.ok(llmPayload.metrics.some((m) => m.id === 'scope:enterprise:count'));
  assert.equal(llmPayload.metrics.some((m) => m.id === 'scope:personal:count'), false); // 0 < 5 masked!

  const ok = validateAndReinjectAnalysis(validRawModelPayload(), catalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'h2a-gateway-openai',
    generatedAt: '2026-11-27T14:30:00.000Z',
  });
  assert.equal(ok.ok, true);
  if (!ok.ok) return;

  assert.equal(ok.dossier.source, 'llm');
  assert.equal(ok.dossier.fr.findings.length, 4);
  assert.match(ok.dossier.fr.findings[0].text, /100 %/);
  assert.match(ok.dossier.en.findings[0].text, /100%/);
  assert.equal(JSON.stringify(ok.dossier).includes('{{'), false);

  const withFreeNumber = JSON.parse(validRawModelPayload());
  withFreeNumber.fr.findings[0].text = 'Dans la salle, 99 % utilisent un agent d’IDE ({{q:code_tools:ide:room}}).';
  const badNum = validateAndReinjectAnalysis(withFreeNumber, catalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'test',
  });
  assert.equal(badNum.ok, false);
  if (!badNum.ok) assert.match(badNum.reason, /free number/);

  const withMaskedRef = JSON.parse(validRawModelPayload());
  withMaskedRef.fr.findings[0].text = 'Dans la salle, {{q:code_tools:kimi:room}} utilisent Kimi.';
  const badMasked = validateAndReinjectAnalysis(withMaskedRef, catalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'test',
  });
  assert.equal(badMasked.ok, false);
  if (!badMasked.ok) assert.match(badMasked.reason, /unknown or masked metric/);

  const lowResults = buildResults('v2', 'closed', 10, makeSubmissions(40), {
    enrolled: 45,
    returnedWithin30m: 5,
  });
  const lowCatalog = buildAggregateCatalog(lowResults);
  const badSector = validateAndReinjectAnalysis(validRawModelPayload(), lowCatalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'test',
  });
  assert.equal(badSector.ok, false);
});

test('out-of-template model output falls back to rule-based dossier clearly labeled as rules-fallback', async () => {
  const results = buildResults('v2', 'closed', 25, makeSubmissions(140), {
    enrolled: 160,
    returnedWithin30m: 12,
  });

  const brokenAdapter: LlmAdapter = {
    name: 'broken-llm',
    defaultModel: DEFAULT_LLM_MODEL,
    async complete() {
      return {
        text: JSON.stringify({
          fr: { title: 'Trop court avec 42', findings: [], tensions: [], lifecycleTakeaway: '' },
          en: { title: 'Bad', findings: [], tensions: [], lifecycleTakeaway: '' },
        }),
        model: DEFAULT_LLM_MODEL,
        provider: 'broken-llm',
      };
    },
  };

  const pass = await runAnalysisPass(results, brokenAdapter, {
    nowIso: '2026-11-27T14:40:00.000Z',
  });
  assert.equal(pass.usedFallback, true);
  assert.equal(pass.dossier.source, 'rules-fallback');
  assert.equal(pass.dossier.fr.notice, ANALYSIS_NOTICES['rules-fallback'].fr);
  assert.ok(pass.dossier.fr.findings.length >= 3 && pass.dossier.fr.findings.length <= 5);
  assert.ok(pass.dossier.fr.tensions.length >= 1 && pass.dossier.fr.tensions.length <= 2);

  const rb = buildRuleBasedAnalysis(
    buildResults('v2', 'closed', 5, makeSubmissions(20), {
      enrolled: 22,
      returnedWithin30m: 2,
    })
  );
  assert.equal(rb.source, 'rules-fallback');
  assert.ok(rb.fr.findings.length >= 3);
  assert.ok(rb.en.findings.length >= 3);
});

test('HTTP request body sent to LLM gateway contains ZERO individual data, emails, company names, open feedback, or < 5 cells', async () => {
  const store = new SqlitePollStore(':memory:', 'v2');
  const sensitiveCompanies = ['Secret Quantum Aerospace', 'Confidential Montreal Bank'];
  const sensitiveEmails = ['alice.secret@quantum.ca', 'bob.private@bank.ca'];

  const types = ['manuf', 'services', 'pme', 'startup', 'autre'] as const;
  for (let i = 0; i < 140; i++) {
    const type = types[i % types.length];
    const isStartup = type === 'startup';
    store.submit({
      emailHmac: `hmac-user-${i}`,
      formatId: 'v2',
      respondentType: type,
      defaultScope: 'enterprise',
      depthMode: 'fast',
      answers: {
        type,
        ai_impact_year: 'imp_pos',
        code_tools: { enterprise: i < 2 ? ['kimi', 'ide'] : isStartup ? ['claude', 'ide'] : ['ide'] },
        memory: { enterprise: i % 2 === 0 ? 'none' : 'files' },
        hidden_decision: { enterprise: isStartup ? 'hd_often' : 'hd_sometimes' },
        autonomy: { enterprise: isStartup ? 'c3' : 'c2' },
        career_role_change: 'rc_scope',
        role_shift: { enterprise: 'rs_spec' },
      },
      isComplete: true,
      answeredCount: 8,
      companyName: sensitiveCompanies[i % sensitiveCompanies.length],
      openFeedbackClean: `Texte libre prive ${i}`,
      nowMs: 1_764_250_000_000 + i * 1000,
    });
  }

  const results = buildResults('v2', 'closed', store.getDataVersion(), store.listSubmissions('v2'), store.getFunnelCounts());
  const capturedBodies: string[] = [];
  const mockFetch = (async (input: any, init: any = {}) => {
    const url = String(input);
    if (url.endsWith('/v1/models')) {
      return Response.json({
        data: [{ id: 'google/gemini-4-hydrogen-high' }, { id: 'muse-ember-1.0' }],
      });
    }
    if (url.endsWith('/v1/chat/completions')) {
      capturedBodies.push(String(init.body || ''));
      return Response.json({
        model: 'google/gemini-4-hydrogen-high',
        choices: [{ message: { content: validRawModelPayload() } }],
        usage: { prompt_tokens: 1850, completion_tokens: 610 },
      });
    }
    return new Response('not found', { status: 404 });
  }) as unknown as typeof fetch;

  const adapter = createHttpGatewayAdapter({
    baseUrl: 'http://127.0.0.1:3002',
    token: 'ephemeral-test-token',
    apiStyle: 'openai',
    fetchImpl: mockFetch,
  });

  const pass = await runAnalysisPass(results, adapter);
  assert.equal(pass.usedFallback, false);
  const sent = capturedBodies[0];
  for (const forbidden of [
    ...sensitiveCompanies,
    ...sensitiveEmails,
    'hmac-user-0',
    'submissionId',
    'Texte libre prive',
    'q:code_tools:kimi:room',
    '"kimi"',
  ]) {
    assert.equal(sent.includes(forbidden), false, `request body leaked "${forbidden}"`);
  }
  store.close();
});

test('60 s timeout budget enforces abort and falls back cleanly', async () => {
  assert.equal(DEFAULT_LLM_TIMEOUT_MS, 60_000);
  const results = buildResults('v2', 'closed', 12, makeSubmissions(130), {
    enrolled: 140,
    returnedWithin30m: 8,
  });

  const hangingFetch = ((_input: any, init: any = {}) =>
    new Promise((_resolve, reject) => {
      const sig = init.signal as AbortSignal | undefined;
      if (sig?.aborted) {
        reject(new Error('aborted'));
        return;
      }
      sig?.addEventListener('abort', () => reject(new Error('aborted by timeout')), { once: true });
    })) as unknown as typeof fetch;

  const adapter = createHttpGatewayAdapter({
    baseUrl: 'http://127.0.0.1:3002',
    discoverModels: false,
    timeoutMs: 80,
    fetchImpl: hangingFetch,
  });

  const pass = await runAnalysisPass(results, adapter, { timeoutMs: 80 });
  assert.equal(pass.usedFallback, true);
  assert.equal(pass.dossier.source, 'rules-fallback');

  const cmAdapter = createClusterMeshSeatAdapter({
    clusterMeshUrl: 'https://cluster-mesh.internal',
    seatId: 'keynote-polls-seat',
  });
  const cmPass = await runAnalysisPass(results, cmAdapter);
  assert.equal(cmPass.usedFallback, true);
});

test('periodic analysis after 100 responses and stage-laptop POST /api/polls/admin/analysis', async () => {
  let clock = 1_764_250_000_000;
  const store = new SqlitePollStore(':memory:', 'v2');
  const oidc = createOidc({
    issuer: 'https://idp.test',
    clientId: 'keynote-polls',
    redirectUri: 'https://polls.test/auth/oauth/callback',
  });

  let shouldFailLlm = false;
  const testAdapter: LlmAdapter = {
    name: 'mock-llm',
    defaultModel: DEFAULT_LLM_MODEL,
    async complete() {
      if (shouldFailLlm) throw new Error('gateway down');
      return { text: validRawModelPayload(), model: DEFAULT_LLM_MODEL, provider: 'mock-llm' };
    },
  };

  const poll = createPollApp(
    {
      publicUrl: 'https://polls.test',
      siteUrl: 'https://deck.test/',
      siteOrigins: ['https://deck.test'],
      emailHmacSecret: 'secret-for-test',
      adminEmails: ['admin@example.org'],
      adminAnalysisToken: 'stage-short-token-xyz',
      llmAdapter: testAdapter,
      analysisMinResponses: 100,
      analysisIntervalMs: 60_000,
      sessionTtlSec: 1800,
      pingMs: 0,
      broadcastDebounceMs: 0,
      now: () => clock,
    },
    { store, oidc }
  );

  for (const s of makeSubmissions(130)) {
    store.submit({
      emailHmac: s.submissionId,
      formatId: 'v2',
      respondentType: s.respondentType,
      defaultScope: s.defaultScope,
      depthMode: s.depthMode,
      answers: s.answers,
      isComplete: true,
      answeredCount: 8,
      nowMs: clock,
    });
  }

  const first = await poll.runPeriodicAnalysisIfDue();
  assert.ok(first);
  assert.equal(first.source, 'llm');

  const appFetch = ((input: any, init: any) =>
    poll.app.fetch(new Request(String(input), init))) as unknown as typeof fetch;
  const analystState = createInitialAnalystState();
  const outcome = await runAnalystCycle(
    {
      pollsApiUrl: 'https://polls.test',
      adminToken: 'stage-short-token-xyz',
      gatewayUrl: 'http://127.0.0.1:3002',
      apiStyle: 'openai',
      model: DEFAULT_LLM_MODEL,
      fallbackModel: FALLBACK_LLM_MODEL,
      timeoutMs: 10_000,
      minResponses: 100,
      intervalMs: 60_000,
      checkEveryMs: 10_000,
      once: true,
      dryRun: false,
    },
    testAdapter,
    analystState,
    { fetchImpl: appFetch, nowMs: () => clock + 5000, log: () => {} }
  );
  assert.equal(outcome.action, 'posted');
  assert.equal(outcome.dossier?.source, 'llm');

  poll.close();
  store.close();
});
