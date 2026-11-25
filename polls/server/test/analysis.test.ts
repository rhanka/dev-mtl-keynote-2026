// Tests for LLM poll analysis: strict JSON schema, figure reinjection (zero free numbers),
// out-of-template rejection -> rule-based fallback, zero individual data / PII / < 5 cells in HTTP body,
// 60 s timeout fallback, periodic 60 s pass after 100 responses, and stage-laptop analyst flow.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANALYSIS_NOTICES,
  buildAggregateCatalog,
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
      formatId: 'C',
      respondentType: type,
      answers: {
        type,
        code_tools: tools,
        sdlc: isStartup ? 'm4' : i % 3 === 0 ? 'm2' : 'm3',
        memory: i % 2 === 0 ? 'none' : 'files',
        hidden_decision: isStartup ? 'hd_often' : 'hd_sometimes',
        autonomy: isStartup ? 'c3' : i % 2 === 0 ? 'c2' : 'c1',
        quotas: isStartup ? 'q_week' : 'q_month',
        role_shift: i % 2 === 0 ? 'rs_spec' : 'rs_review',
      },
      isComplete: true,
      answeredCount: 8,
      returned: false,
      createdAt: 1_764_250_000_000 + i * 1000,
    });
  }
  return rows;
}

function validRawModelPayload() {
  return JSON.stringify({
    fr: {
      title: 'Outils installés, mémoire absente et décisions à cadrer',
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
          text: 'Dans la salle, {{c:quotas_any:room}} ont atteint une limite de quota.',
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
      title: 'Tools in place, missing memory, and decisions to frame',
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
          text: 'Across the room, {{c:quotas_any:room}} hit a token quota limit.',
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
  const results = buildResults('C', 'closed', 42, makeSubmissions(150), {
    enrolled: 170,
    returnedWithin30m: 20,
  });
  const catalog = buildAggregateCatalog(results);

  // Masked cell (< 5) MUST NOT appear in aggregate catalog
  assert.equal(catalog.metrics['q:code_tools:kimi:room'], undefined);
  assert.equal(catalog.metrics['q:code_tools:ide:room'].value, 100);
  assert.equal(catalog.metrics['q:code_tools:claude:startup'].value, 100);

  const ok = validateAndReinjectAnalysis(validRawModelPayload(), catalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'h2a-gateway-openai',
    generatedAt: '2026-11-27T14:30:00.000Z',
  });
  assert.equal(ok.ok, true);
  if (!ok.ok) return;

  assert.equal(ok.dossier.source, 'llm');
  assert.equal(ok.dossier.model, DEFAULT_LLM_MODEL);
  assert.equal(ok.dossier.fr.findings.length, 4);
  assert.equal(ok.dossier.fr.tensions.length, 1);
  assert.match(ok.dossier.fr.findings[0].text, /100 %/);
  assert.match(ok.dossier.en.findings[0].text, /100%/);
  assert.equal(ok.dossier.fr.notice, ANALYSIS_NOTICES.llm.fr);
  assert.equal(ok.dossier.en.notice, ANALYSIS_NOTICES.llm.en);
  // No lingering placeholders
  assert.equal(JSON.stringify(ok.dossier).includes('{{'), false);

  // Reject free number written by model
  const withFreeNumber = JSON.parse(validRawModelPayload());
  withFreeNumber.fr.findings[0].text = 'Dans la salle, 99 % utilisent un agent d’IDE ({{q:code_tools:ide:room}}).';
  const badNum = validateAndReinjectAnalysis(withFreeNumber, catalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'test',
  });
  assert.equal(badNum.ok, false);
  if (!badNum.ok) assert.match(badNum.reason, /free number/);

  // Reject reference to masked (< 5) metric
  const withMaskedRef = JSON.parse(validRawModelPayload());
  withMaskedRef.fr.findings[0].text = 'Dans la salle, {{q:code_tools:kimi:room}} utilisent Kimi.';
  const badMasked = validateAndReinjectAnalysis(withMaskedRef, catalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'test',
  });
  assert.equal(badMasked.ok, false);
  if (!badMasked.ok) assert.match(badMasked.reason, /unknown or masked metric/);

  // Reject fewer than 3 findings
  const tooFew = JSON.parse(validRawModelPayload());
  tooFew.fr.findings = tooFew.fr.findings.slice(0, 2);
  const badCount = validateAndReinjectAnalysis(tooFew, catalog, {
    source: 'llm',
    model: DEFAULT_LLM_MODEL,
    provider: 'test',
  });
  assert.equal(badCount.ok, false);
  if (!badCount.ok) assert.match(badCount.reason, /between 3 and 5/);

  // Reject sector breakdown when lowN=true
  const lowResults = buildResults('C', 'closed', 10, makeSubmissions(40), {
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
  const results = buildResults('C', 'closed', 25, makeSubmissions(140), {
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
  assert.equal(pass.dossier.en.notice, ANALYSIS_NOTICES['rules-fallback'].en);
  assert.ok(pass.dossier.fr.findings.length >= 3 && pass.dossier.fr.findings.length <= 5);
  assert.ok(pass.dossier.fr.tensions.length >= 1 && pass.dossier.fr.tensions.length <= 2);
  assert.ok(pass.dossier.fr.lifecycleTakeaway.length > 10);

  // Direct rule-based fallback works cleanly on all 3 formats (A, B, C)
  for (const fmt of ['A', 'B', 'C'] as const) {
    const rb = buildRuleBasedAnalysis(
      buildResults(fmt, 'closed', 5, makeSubmissions(20).map((s) => ({ ...s, formatId: fmt })), {
        enrolled: 22,
        returnedWithin30m: 2,
      })
    );
    assert.equal(rb.source, 'rules-fallback');
    assert.ok(rb.fr.findings.length >= 3);
    assert.ok(rb.en.findings.length >= 3);
  }
});

test('HTTP request body sent to LLM gateway contains ZERO individual data, emails, company names, or < 5 cells', async () => {
  const store = new SqlitePollStore(':memory:', 'C');
  const sensitiveCompanies = ['Secret Quantum Aerospace', 'Confidential Montreal Bank'];
  const sensitiveEmails = ['alice.secret@quantum.ca', 'bob.private@bank.ca'];

  // Populate 140 responses in SQLite with real company names & email HMACs + only 2 'kimi' choices (< 5)
  const types = ['manuf', 'services', 'pme', 'startup', 'autre'] as const;
  for (let i = 0; i < 140; i++) {
    const type = types[i % types.length];
    const isStartup = type === 'startup';
    store.submit({
      emailHmac: `hmac-user-${i}`,
      formatId: 'C',
      respondentType: type,
      answers: {
        type,
        code_tools: i < 2 ? ['kimi', 'ide'] : isStartup ? ['claude', 'ide'] : ['ide'],
        sdlc: isStartup ? 'm4' : 'm3',
        memory: i % 2 === 0 ? 'none' : 'files',
        hidden_decision: isStartup ? 'hd_often' : 'hd_sometimes',
        autonomy: isStartup ? 'c3' : 'c2',
        quotas: isStartup ? 'q_week' : 'q_month',
        role_shift: 'rs_spec',
      },
      isComplete: true,
      answeredCount: 8,
      companyName: sensitiveCompanies[i % sensitiveCompanies.length],
      nowMs: 1_764_250_000_000 + i * 1000,
    });
  }

  const results = buildResults('C', 'closed', store.getDataVersion(), store.listSubmissions('C'), store.getFunnelCounts());
  const capturedBodies: string[] = [];
  const capturedHeaders: Record<string, string>[] = [];
  let modelsChecked = false;

  const mockFetch = (async (input: any, init: any = {}) => {
    const url = String(input);
    const headers = (init.headers || {}) as Record<string, string>;
    if (url.endsWith('/v1/models')) {
      modelsChecked = true;
      return Response.json({
        data: [{ id: 'google/gemini-4-hydrogen-high' }, { id: 'muse-ember-1.0' }],
      });
    }
    if (url.endsWith('/v1/chat/completions')) {
      capturedBodies.push(String(init.body || ''));
      capturedHeaders.push(headers);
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
  assert.equal(modelsChecked, true);
  assert.equal(capturedBodies.length, 1);
  assert.equal(capturedHeaders[0].authorization, 'Bearer ephemeral-test-token');

  const sent = capturedBodies[0];
  // Zero PII, zero company names, zero submission IDs, zero email HMACs, zero masked (< 5) cells!
  for (const forbidden of [
    ...sensitiveCompanies,
    ...sensitiveEmails,
    'hmac-user-0',
    'submissionId',
    'q:code_tools:kimi:room',
    '"kimi"',
  ]) {
    assert.equal(sent.includes(forbidden), false, `request body leaked "${forbidden}"`);
  }
  assert.equal(pass.dossier.model, 'google/gemini-4-hydrogen-high');
  assert.equal(pass.dossier.usage?.inputTokens, 1850);

  // Also test Anthropic API style (/v1/messages + x-api-key) and fallback model when primary errors
  const anthropicCalls: { url: string; model: string; apiKey: string }[] = [];
  const anthropicFetch = (async (input: any, init: any = {}) => {
    const url = String(input);
    if (url.endsWith('/v1/messages')) {
      const parsed = JSON.parse(String(init.body));
      anthropicCalls.push({
        url,
        model: parsed.model,
        apiKey: (init.headers as Record<string, string>)['x-api-key'] || '',
      });
      if (parsed.model === DEFAULT_LLM_MODEL) {
        return new Response('quota exceeded', { status: 429 });
      }
      return Response.json({
        model: FALLBACK_LLM_MODEL,
        content: [{ type: 'text', text: validRawModelPayload() }],
        usage: { input_tokens: 1700, output_tokens: 550 },
      });
    }
    return new Response('not found', { status: 404 });
  }) as unknown as typeof fetch;

  const anthropicAdapter = createHttpGatewayAdapter({
    baseUrl: 'http://127.0.0.1:3002',
    token: 'anth-secret-token',
    apiStyle: 'anthropic',
    discoverModels: false,
    fetchImpl: anthropicFetch,
  });
  const passAnth = await runAnalysisPass(results, anthropicAdapter);
  assert.equal(passAnth.usedFallback, false);
  assert.equal(anthropicCalls.length, 2);
  assert.equal(anthropicCalls[0].model, DEFAULT_LLM_MODEL);
  assert.equal(anthropicCalls[1].model, FALLBACK_LLM_MODEL);
  assert.equal(anthropicCalls[0].apiKey, 'anth-secret-token');
  assert.equal(passAnth.dossier.model, FALLBACK_LLM_MODEL);
  store.close();
});

test('60 s timeout budget enforces abort and falls back cleanly', async () => {
  assert.equal(DEFAULT_LLM_TIMEOUT_MS, 60_000);
  const results = buildResults('C', 'closed', 12, makeSubmissions(130), {
    enrolled: 140,
    returnedWithin30m: 8,
  });

  // Hanging gateway that respects AbortSignal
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

  const t0 = Date.now();
  const pass = await runAnalysisPass(results, adapter, { timeoutMs: 80 });
  const elapsed = Date.now() - t0;

  assert.ok(elapsed < 1500, `expected fast abort on timeout, took ${elapsed} ms`);
  assert.equal(pass.usedFallback, true);
  assert.equal(pass.dossier.source, 'rules-fallback');
  assert.match(pass.reason || '', /llm_error/);

  // Cluster-mesh extension point returns clear proposed-status message
  const cmAdapter = createClusterMeshSeatAdapter({
    clusterMeshUrl: 'https://cluster-mesh.internal',
    seatId: 'keynote-polls-seat',
  });
  const cmPass = await runAnalysisPass(results, cmAdapter);
  assert.equal(cmPass.usedFallback, true);
  assert.match(cmPass.reason || '', /proposed/);
});

test('periodic analysis after 100 responses (60 s cadence), backup on failure, and stage-laptop POST /api/polls/admin/analysis', async () => {
  let clock = 1_764_250_000_000;
  const store = new SqlitePollStore(':memory:', 'C');
  const oidc = createOidc({
    issuer: 'https://idp.test',
    clientId: 'keynote-polls',
    redirectUri: 'https://polls.test/auth/oauth/callback',
  });

  let shouldFailLlm = false;
  let llmCalls = 0;
  const testAdapter: LlmAdapter = {
    name: 'mock-llm',
    defaultModel: DEFAULT_LLM_MODEL,
    async complete() {
      llmCalls++;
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

  // Under 100 responses -> periodic analysis does not run
  for (const s of makeSubmissions(50)) {
    store.submit({
      emailHmac: s.submissionId,
      formatId: 'C',
      respondentType: s.respondentType,
      answers: s.answers,
      isComplete: true,
      answeredCount: 8,
      nowMs: clock,
    });
  }
  assert.equal(await poll.runPeriodicAnalysisIfDue(), null);
  assert.equal(llmCalls, 0);

  // Cross 100 responses (130 total) -> periodic pass runs and saves valid LLM dossier
  for (const s of makeSubmissions(130).slice(50)) {
    store.submit({
      emailHmac: s.submissionId,
      formatId: 'C',
      respondentType: s.respondentType,
      answers: s.answers,
      isComplete: true,
      answeredCount: 8,
      nowMs: clock,
    });
  }
  const first = await poll.runPeriodicAnalysisIfDue();
  assert.ok(first);
  assert.equal(first.source, 'llm');
  assert.equal(llmCalls, 1);

  // 30 s later with a new response -> still within 60 s cooldown -> skipped
  clock += 30_000;
  store.submit({
    emailHmac: 'extra-1',
    formatId: 'C',
    respondentType: 'startup',
    answers: makeSubmissions(1)[0].answers,
    isComplete: true,
    answeredCount: 8,
    nowMs: clock,
  });
  assert.equal(await poll.runPeriodicAnalysisIfDue(), null);
  assert.equal(llmCalls, 1);

  // 31 s later (> 60 s elapsed) -> LLM fails -> keeps previous valid LLM pass as backup!
  clock += 31_000;
  shouldFailLlm = true;
  const backup = await poll.runPeriodicAnalysisIfDue();
  assert.ok(backup);
  assert.equal(llmCalls, 2);
  assert.equal(backup.source, 'llm');
  assert.equal(backup.generatedAt, first.generatedAt);

  // Stage-laptop endpoint security: anonymous rejected (401), wrong token rejected (403)
  const anonPost = await poll.app.fetch(
    new Request('https://polls.test/api/polls/admin/analysis', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-review': '1' },
      body: JSON.stringify({ source: 'rules-fallback' }),
    })
  );
  assert.equal(anonPost.status, 401);

  const badTokPost = await poll.app.fetch(
    new Request('https://polls.test/api/polls/admin/analysis', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-review': '1',
        authorization: 'Bearer wrong-token',
      },
      body: JSON.stringify({ source: 'rules-fallback' }),
    })
  );
  assert.equal(badTokPost.status, 403);

  // Out-of-template rawModelOutput rejected with 422
  const badPayload = await poll.app.fetch(
    new Request('https://polls.test/api/polls/admin/analysis', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-review': '1',
        authorization: 'Bearer stage-short-token-xyz',
      },
      body: JSON.stringify({
        rawModelOutput: '{"fr":{"title":"42","findings":[],"tensions":[],"lifecycleTakeaway":""},"en":{}}',
        model: DEFAULT_LLM_MODEL,
      }),
    })
  );
  assert.equal(badPayload.status, 422);

  // End-to-end stage laptop analyst cycle (GET /api/polls/results -> local LLM -> POST /api/polls/admin/analysis)
  shouldFailLlm = false;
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
  assert.equal(outcome.dossier?.model, DEFAULT_LLM_MODEL);

  // Public GET /api/polls/analysis serves the persisted & reinjected dossier
  const pubRes = await poll.app.fetch(new Request('https://polls.test/api/polls/analysis'));
  assert.equal(pubRes.status, 200);
  const pubJson = (await pubRes.json()) as { analysis: { source: string; fr: { findings: { text: string }[] } } };
  assert.equal(pubJson.analysis.source, 'llm');
  assert.match(pubJson.analysis.fr.findings[0].text, /100 %/);

  poll.close();
  store.close();
});
