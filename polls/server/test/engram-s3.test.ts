// Tests for AWS SigV4, S3 snapshot upload + startup restore, and Engram v2 (8 communities + scope attributes).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ENGRAM_COMMUNITIES, buildEngramGraph } from '../src/analytics.ts';
import type { EngramGraph } from '../src/analytics.ts';
import { createSnapshotManager, restoreLatestDb, signV4 } from '../src/s3.ts';
import type { S3Config } from '../src/s3.ts';
import { SqlitePollStore } from '../src/storage.ts';

const VALID_COMMUNITIES = new Map<number, string>(ENGRAM_COMMUNITIES.map((c) => [c.id, c.name]));

function assertValidEngramGraph(g: EngramGraph) {
  assert.equal(g.directed, false);
  assert.equal(g.multigraph, false);
  assert.equal(typeof g.graph, 'object');
  assert.ok(Array.isArray(g.nodes));
  assert.ok(Array.isArray(g.links));
  assert.ok(Array.isArray(g.hyperedges));

  const nodeIds = new Set<string>();
  for (const n of g.nodes) {
    assert.match(n.id, /^[a-z0-9_]+$/, `node id must be lowercase ASCII: ${n.id}`);
    assert.equal(nodeIds.has(n.id), false, `duplicate node id: ${n.id}`);
    nodeIds.add(n.id);
    assert.equal(typeof n.label, 'string');
    assert.ok(n.label.length > 0);
    assert.equal(n.file_type, 'concept');
    assert.ok(VALID_COMMUNITIES.has(n.community), `unexpected community: ${n.community}`);
    assert.equal(n.community_name, VALID_COMMUNITIES.get(n.community));
    assert.ok(n.tier === 'core' || n.tier === 'deep');
    assert.equal(n.id.includes('company'), false, 'company_name must never be a node');
    assert.equal(n.id.includes('open_feedback'), false, 'open_feedback must never be a node');
    assert.ok(n.weight >= 5, `node weight must be >= 5 (got ${n.weight} for ${n.id})`);
    if (n.weight_enterprise !== null) assert.ok(n.weight_enterprise >= 5);
    if (n.weight_personal !== null) assert.ok(n.weight_personal >= 5);
  }

  for (const l of g.links) {
    assert.ok(nodeIds.has(l.source), `link source missing from nodes: ${l.source}`);
    assert.ok(nodeIds.has(l.target), `link target missing from nodes: ${l.target}`);
    assert.notEqual(l.source, l.target);
    assert.equal(l.relation, 'co_answered');
    assert.ok(l.scope === 'enterprise' || l.scope === 'personal' || l.scope === 'both');
    assert.ok(Number.isInteger(l.weight) && l.weight >= 5, `link weight must be >= 5 (got ${l.weight})`);
    if (l.weight_enterprise !== null) assert.ok(l.weight_enterprise >= 5);
    if (l.weight_personal !== null) assert.ok(l.weight_personal >= 5);
    assert.equal(l.confidence, 'EXTRACTED');
    assert.equal(l.confidence_score, 1);
  }
}

test('signV4 matches the official AWS PUT Object signature vector', () => {
  const auth = signV4({
    method: 'PUT',
    url: new URL('https://examplebucket.s3.amazonaws.com/test$file.text'),
    amzDate: '20130524T000000Z',
    region: 'us-east-1',
    accessKey: 'AKIAIOSFODNN7EXAMPLE',
    secretKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
    payloadHash: '44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072',
    headers: {
      Host: 'examplebucket.s3.amazonaws.com',
      Date: 'Fri, 24 May 2013 00:00:00 GMT',
      'x-amz-date': '20130524T000000Z',
      'x-amz-storage-class': 'REDUCED_REDUNDANCY',
      'x-amz-content-sha256': '44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072',
    },
  });
  assert.equal(
    auth,
    'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, SignedHeaders=date;host;x-amz-content-sha256;x-amz-date;x-amz-storage-class, Signature=98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd'
  );
});

test('Engram v2 export produces valid 8-community NetworkX JSON with scope/tier/lift and zero company_name or open_feedback', () => {
  const store = new SqlitePollStore(':memory:', 'v2');
  const types = ['manuf', 'services', 'pme', 'startup', 'autre'];
  const tools = ['claude', 'ide', 'codex'];
  const mems = ['none', 'files', 'vector'];

  for (let i = 0; i < 150; i++) {
    const t = types[i % types.length];
    const scope = i % 3 === 0 ? 'both' : i % 3 === 1 ? 'enterprise' : 'personal';
    store.submit({
      emailHmac: `e-${i}`,
      formatId: 'v2',
      respondentType: t,
      defaultScope: scope,
      depthMode: i % 2 === 0 ? 'deep' : 'fast',
      selectedThemes: i % 2 === 0 ? ['usine', 'carriere', 'delegation'] : [],
      answers: {
        type: t,
        ai_impact_year: 'imp_pos',
        code_tools:
          scope === 'both'
            ? { enterprise: [tools[i % tools.length]], personal: ['claude'] }
            : scope === 'personal'
              ? { personal: ['claude'] }
              : { enterprise: [tools[i % tools.length]] },
        memory:
          scope === 'personal' ? { personal: mems[i % mems.length] } : { enterprise: mems[i % mems.length] },
        hidden_decision: { enterprise: 'hd_sometimes' },
        autonomy: { enterprise: 'c2' },
        career_role_change: 'rc_scope',
        role_shift: { enterprise: 'rs_spec' },
        ...(i % 2 === 0
          ? {
              sdlc: { enterprise: 'm3' },
              quotas: { enterprise: 'q_month' },
              career_time_split: { enterprise: 'ts_review', personal: 'ts_orchestrate' },
            }
          : {}),
      },
      isComplete: true,
      answeredCount: i % 2 === 0 ? 11 : 8,
      companyName: `Secret Company ${i}`,
      openFeedbackClean: `Private remark ${i}`,
      nowMs: 1_764_250_000_000 + i * 1000,
    });
  }

  const graph = buildEngramGraph('v2', store.listSubmissions('v2'), 1_764_250_500_000);
  assertValidEngramGraph(graph);

  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  assert.equal(byId.get('ctx_enterprise')?.community, 0);
  assert.equal(byId.get('ctx_personal')?.community, 0);
  assert.equal(byId.get('org_pme')?.community, 0);
  assert.equal(byId.get('tool_claude_code')?.community, 1);
  assert.ok((byId.get('tool_claude_code')?.weight_enterprise ?? 0) >= 5);
  assert.ok((byId.get('tool_claude_code')?.weight_personal ?? 0) >= 5);
  assert.equal(byId.get('memory_files')?.community, 2);
  assert.equal(byId.get('sdlc_m3')?.community, 3);
  assert.equal(byId.get('sdlc_m3')?.tier, 'deep');
  assert.equal(byId.get('autonomy_c2')?.community, 4);
  assert.equal(byId.get('quotas_q_month')?.community, 5);
  assert.equal(byId.get('role_shift_rs_spec')?.community, 6);
  assert.equal(byId.get('career_role_change_rc_scope')?.community, 7);
  assert.equal(byId.get('career_role_change_rc_scope')?.community_name, 'Carrière et rôle');

  // Verify personal-only link from ctx_personal to tool_claude_code exists
  const personalClaude = graph.links.find(
    (l) =>
      (l.source === 'ctx_personal' && l.target === 'tool_claude_code') ||
      (l.source === 'tool_claude_code' && l.target === 'ctx_personal')
  );
  assert.ok(personalClaude);
  assert.equal(personalClaude.scope, 'personal');

  // Verify personal-only observations NEVER link directly to org_<sector> nodes in personal layer
  const orgPersonalLink = graph.links.find(
    (l) =>
      (l.source.startsWith('org_') || l.target.startsWith('org_')) &&
      l.weight_personal !== null
  );
  assert.equal(orgPersonalLink, undefined, 'org_<sector> nodes must never carry personal-layer weight');

  const serialized = JSON.stringify(graph);
  assert.equal(serialized.includes('Secret Company'), false);
  assert.equal(serialized.includes('Private remark'), false);
  store.close();
});

test('Engram v2 export captures per-question scope toggles even when defaultScope is enterprise', () => {
  const store = new SqlitePollStore(':memory:', 'v2');
  for (let i = 0; i < 12; i++) {
    store.submit({
      emailHmac: `toggle-${i}`,
      formatId: 'v2',
      respondentType: 'pme',
      defaultScope: 'enterprise',
      depthMode: 'fast',
      selectedThemes: [],
      answers: {
        type: 'pme',
        ai_impact_year: 'imp_pos',
        code_tools: { enterprise: ['ide'], personal: ['codex'] },
        memory: { enterprise: 'files', personal: 'graph' },
        hidden_decision: { enterprise: 'hd_sometimes' },
        autonomy: { enterprise: 'c2' },
        career_role_change: 'rc_scope',
        role_shift: { enterprise: 'rs_spec' },
      },
      isComplete: true,
      answeredCount: 8,
      nowMs: 1_764_250_000_000 + i * 1000,
    });
  }

  const graph = buildEngramGraph('v2', store.listSubmissions('v2'), 1_764_250_100_000);
  assertValidEngramGraph(graph);
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  assert.ok(byId.has('ctx_enterprise'));
  assert.ok(byId.has('ctx_personal'));
  assert.equal(byId.get('tool_codex')?.weight_personal, 12);
  assert.equal(byId.get('tool_codex')?.weight_enterprise, null);
  const personalEdge = graph.links.find(
    (l) =>
      (l.source === 'ctx_personal' && l.target === 'tool_codex') ||
      (l.source === 'tool_codex' && l.target === 'ctx_personal')
  );
  assert.ok(personalEdge);
  assert.equal(personalEdge.scope, 'personal');
  assert.equal(personalEdge.weight_personal, 12);
  assert.equal(personalEdge.weight_enterprise, null);
  store.close();
});

test('S3 snapshot uploads latest.db + graph-<timestamp>.json + final graph.json and restores on startup', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-s3-'));
  const dbPath = path.join(dir, 'polls.db');
  const store = new SqlitePollStore(dbPath, 'v2');
  const objects = new Map<string, { body: Buffer; contentType: string }>();

  const fakeFetch = (async (url: URL, init: any) => {
    const key = url.pathname;
    if (init.method === 'PUT') {
      objects.set(key, {
        body: Buffer.from(init.body),
        contentType: init.headers['content-type'] || '',
      });
      return new Response('', { status: 200 });
    }
    if (init.method === 'GET') {
      const hit = objects.get(key);
      if (!hit) return new Response('not found', { status: 404 });
      return new Response(hit.body, { status: 200 });
    }
    return new Response('method not allowed', { status: 405 });
  }) as unknown as typeof fetch;

  const s3: S3Config = {
    endpoint: 'https://s3.example.test',
    region: 'ca-central-1',
    bucket: 'polls-bucket',
    accessKey: 'AKTEST',
    secretKey: 'SKTEST',
    prefix: 'devmtl-2026',
  };

  for (let i = 0; i < 12; i++) {
    store.submit({
      emailHmac: `s-${i}`,
      formatId: 'v2',
      respondentType: 'pme',
      defaultScope: 'enterprise',
      depthMode: 'fast',
      answers: { type: 'pme', code_tools: { enterprise: ['claude'] } },
      isComplete: false,
      answeredCount: 2,
      nowMs: 1_764_250_000_000 + i * 100,
    });
  }

  const fixedDate = new Date('2026-11-27T14:05:10.000Z');
  const mgr = createSnapshotManager({
    store,
    getEngramGraph: () => buildEngramGraph('v2', store.listSubmissions('v2'), fixedDate.getTime()),
    s3,
    workDir: path.join(dir, 'snapshots'),
    fetchImpl: fakeFetch,
    now: () => fixedDate,
  });

  assert.equal(await mgr.snapshot(), 'uploaded');
  assert.equal(await mgr.snapshot(), 'unchanged');
  assert.ok(objects.has('/polls-bucket/devmtl-2026/latest.db'));
  assert.ok(objects.has('/polls-bucket/devmtl-2026/graph-20261127T140510Z.json'));
  assert.equal(objects.has('/polls-bucket/devmtl-2026/graph.json'), false);

  assert.equal(await mgr.snapshot({ force: true, final: true }), 'uploaded');
  assert.ok(objects.has('/polls-bucket/devmtl-2026/graph.json'));
  const finalGraph = JSON.parse(objects.get('/polls-bucket/devmtl-2026/graph.json')!.body.toString('utf8')) as EngramGraph;
  assertValidEngramGraph(finalGraph);

  store.close();

  const freshDir = path.join(dir, 'restarted');
  const restoredDbPath = path.join(freshDir, 'polls.db');
  const outcome = await restoreLatestDb(s3, restoredDbPath, fakeFetch);
  assert.equal(outcome, 'restored');

  const restoredStore = new SqlitePollStore(restoredDbPath, 'v2');
  assert.equal(restoredStore.listSubmissions('v2').length, 12);
  restoredStore.close();

  fs.rmSync(dir, { recursive: true, force: true });
});
