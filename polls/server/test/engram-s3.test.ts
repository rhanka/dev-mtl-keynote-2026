// Tests for AWS SigV4, S3 snapshot upload + startup restore, and Engram NetworkX node-link JSON schema.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { buildEngramGraph } from '../src/analytics.ts';
import type { EngramGraph } from '../src/analytics.ts';
import { createSnapshotManager, restoreLatestDb, signV4 } from '../src/s3.ts';
import type { S3Config } from '../src/s3.ts';
import { SqlitePollStore } from '../src/storage.ts';

const VALID_COMMUNITIES = new Map<number, string>([
  [0, "Types d'organisation"],
  [1, 'Outils'],
  [2, 'Pratiques'],
  [3, 'Niveaux'],
]);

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
    assert.equal(n.id.includes('company'), false, 'company_name must never be a node');
    if (n.weight !== undefined) {
      assert.ok(n.weight >= 5, `node weight must be >= 5 (got ${n.weight} for ${n.id})`);
    }
  }

  for (const l of g.links) {
    assert.ok(nodeIds.has(l.source), `link source missing from nodes: ${l.source}`);
    assert.ok(nodeIds.has(l.target), `link target missing from nodes: ${l.target}`);
    assert.notEqual(l.source, l.target);
    assert.equal(l.relation, 'co_answered');
    assert.ok(Number.isInteger(l.weight) && l.weight >= 5, `link weight must be >= 5 (got ${l.weight})`);
    assert.equal(l.confidence, 'EXTRACTED');
    assert.equal(l.confidence_score, 1);
  }
}

// Official AWS documentation PUT Object SigV4 test vector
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

test('Engram export produces valid NetworkX node-link JSON with 4 communities, >= 5 threshold, and no company_name', () => {
  const store = new SqlitePollStore(':memory:', 'C');
  const types = ['manuf', 'services', 'pme', 'startup', 'autre'];
  const tools = ['claude', 'ide', 'codex'];
  const sdlcs = ['m2', 'm3', 'm4'];
  const mems = ['none', 'files', 'vector'];

  for (let i = 0; i < 150; i++) {
    const t = types[i % types.length];
    store.submit({
      emailHmac: `e-${i}`,
      formatId: 'C',
      respondentType: t,
      answers: {
        type: t,
        code_tools: [tools[i % tools.length]],
        sdlc: sdlcs[i % sdlcs.length],
        memory: mems[i % mems.length],
        hidden_decision: 'hd_sometimes',
        autonomy: 'c2',
        quotas: 'q_month',
        role_shift: 'rs_spec',
      },
      isComplete: true,
      answeredCount: 8,
      companyName: `Secret Company ${i}`,
      nowMs: 1_764_250_000_000 + i * 1000,
    });
  }

  const graph = buildEngramGraph('C', store.listSubmissions('C'), 1_764_250_500_000);
  assertValidEngramGraph(graph);

  // Verify expected stable ASCII node IDs matching engram spec
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  assert.equal(byId.get('org_pme')?.community, 0);
  assert.equal(byId.get('org_pme')?.community_name, "Types d'organisation");
  assert.equal(byId.get('org_pme')?.label, 'PME');
  assert.equal(byId.get('tool_claude_code')?.community, 1);
  assert.equal(byId.get('tool_claude_code')?.community_name, 'Outils');
  assert.equal(byId.get('memory_files')?.community, 2);
  assert.equal(byId.get('memory_files')?.community_name, 'Pratiques');
  assert.equal(byId.get('sdlc_m3')?.community, 3);
  assert.equal(byId.get('sdlc_m3')?.community_name, 'Niveaux');

  // Verify a link between org_pme and tool_claude_code exists
  const pmeClaude = graph.links.find(
    (l) =>
      (l.source === 'org_pme' && l.target === 'tool_claude_code') ||
      (l.source === 'tool_claude_code' && l.target === 'org_pme')
  );
  assert.ok(pmeClaude, 'expected co_answered link between org_pme and tool_claude_code');
  assert.ok(pmeClaude.weight >= 5);

  // Verify zero company names anywhere in serialized Engram JSON
  const serialized = JSON.stringify(graph);
  assert.equal(serialized.includes('Secret Company'), false);
  store.close();
});

test('S3 snapshot uploads latest.db + graph-<timestamp>.json + final graph.json and restores on startup', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-s3-'));
  const dbPath = path.join(dir, 'polls.db');
  const store = new SqlitePollStore(dbPath, 'C');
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
      formatId: 'C',
      respondentType: 'pme',
      answers: { type: 'pme', code_tools: ['claude'] },
      isComplete: false,
      answeredCount: 2,
      nowMs: 1_764_250_000_000 + i * 100,
    });
  }

  const fixedDate = new Date('2026-11-27T14:05:10.000Z');
  const mgr = createSnapshotManager({
    store,
    getEngramGraph: () => buildEngramGraph('C', store.listSubmissions('C'), fixedDate.getTime()),
    s3,
    workDir: path.join(dir, 'snapshots'),
    fetchImpl: fakeFetch,
    now: () => fixedDate,
  });

  // Periodic upload -> latest.db + timestamped graph-<ts>.json (no final graph.json yet)
  assert.equal(await mgr.snapshot(), 'uploaded');
  assert.equal(await mgr.snapshot(), 'unchanged');
  assert.ok(objects.has('/polls-bucket/devmtl-2026/latest.db'));
  assert.ok(objects.has('/polls-bucket/devmtl-2026/graph-20261127T140510Z.json'));
  assert.equal(objects.has('/polls-bucket/devmtl-2026/graph.json'), false);

  // Final upload on poll close -> also writes graph.json
  assert.equal(await mgr.snapshot({ force: true, final: true }), 'uploaded');
  assert.ok(objects.has('/polls-bucket/devmtl-2026/graph.json'));
  const finalGraph = JSON.parse(objects.get('/polls-bucket/devmtl-2026/graph.json')!.body.toString('utf8')) as EngramGraph;
  assertValidEngramGraph(finalGraph);

  store.close();

  // Simulate pod restart with fresh emptyDir -> restoreLatestDb pulls latest.db from S3
  const freshDir = path.join(dir, 'restarted');
  const restoredDbPath = path.join(freshDir, 'polls.db');
  const outcome = await restoreLatestDb(s3, restoredDbPath, fakeFetch);
  assert.equal(outcome, 'restored');

  const restoredStore = new SqlitePollStore(restoredDbPath, 'C');
  assert.equal(restoredStore.listSubmissions('C').length, 12);
  restoredStore.close();

  fs.rmSync(dir, { recursive: true, force: true });
});
