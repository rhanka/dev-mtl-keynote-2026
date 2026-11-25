// Combined load test on the shared SQLite WAL database (comments.db) & single HTTP server:
//   - 800 simulated v2 poll participants (PUT /api/polls/draft + POST /api/polls/submit = 1600 writes)
//   - interleaved comment reads & writes (GET/POST /api/artifacts/.../comments + GET /api/deck/threads)
// Asserts: poll write p95 < 200 ms, comment route p95 < 200 ms, 0 errors, Engram snapshot persisted in SQLite.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createApp } from '../src/app.ts';
import { openDb } from '../src/db.ts';
import { streamListener } from '../src/http.ts';
import { createOidc, randomToken, sha256 } from '../src/oidc.ts';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generate800CohortV2() {
  const r = rng(20261127);
  const pick = (w: Record<string, number>) => {
    const ks = Object.keys(w);
    let t = r() * ks.reduce((s, k) => s + w[k], 0);
    for (const k of ks) {
      t -= w[k];
      if (t <= 0) return k;
    }
    return ks[ks.length - 1];
  };
  const types = { manuf: 0.14, services: 0.30, pme: 0.24, startup: 0.20, autre: 0.12 };
  const scopes = { enterprise: 0.52, personal: 0.26, both: 0.22 };
  const impacts = ['imp_vneg', 'imp_neg', 'imp_neutral', 'imp_pos', 'imp_vpos'];
  const tools = ['claude', 'codex', 'ide', 'agy', 'opencode'];
  const mems = ['none', 'files', 'vector', 'graph', 'nsp'];
  const hds = ['hd_often', 'hd_sometimes', 'hd_rarely', 'hd_na'];
  const auts = ['c0', 'c1', 'c2', 'c3'];
  const careerChanges = ['rc_none', 'rc_tasks', 'rc_scope', 'rc_title', 'rc_solo'];
  const roles = ['rs_code', 'rs_review', 'rs_spec', 'rs_decide', 'rs_same'];

  return Array.from({ length: 800 }, (_, i) => {
    const type = pick(types);
    const defaultScope = pick(scopes) as 'enterprise' | 'personal' | 'both';
    const wrap = <T,>(ent: T, per: T) =>
      defaultScope === 'both'
        ? { enterprise: ent, personal: per }
        : defaultScope === 'personal'
          ? { personal: per }
          : { enterprise: ent };

    const entTools = tools.filter(() => r() < 0.32);
    const perTools = tools.filter(() => r() < 0.42);
    const full = {
      type,
      ai_impact_year: impacts[Math.floor(r() * impacts.length)],
      code_tools: wrap(entTools.length ? entTools : ['aucun'], perTools.length ? perTools : ['claude']),
      memory: wrap(mems[Math.floor(r() * mems.length)], mems[Math.floor(r() * mems.length)]),
      hidden_decision: wrap(hds[Math.floor(r() * hds.length)], hds[Math.floor(r() * hds.length)]),
      autonomy: wrap(auts[Math.floor(r() * auts.length)], auts[Math.floor(r() * auts.length)]),
      career_role_change: careerChanges[Math.floor(r() * careerChanges.length)],
      role_shift: wrap(roles[Math.floor(r() * roles.length)], roles[Math.floor(r() * roles.length)]),
    };
    const isPartial = r() < 0.15;
    return {
      sub: `sub-attendee-${i}`,
      email: `attendee-${i}@devmtl.test`,
      defaultScope,
      depthMode: 'fast' as const,
      partial: isPartial,
      answers: isPartial ? { type: full.type, ai_impact_year: full.ai_impact_year, code_tools: full.code_tools } : full,
      companyName: r() < 0.2 ? `Org ${i % 40}` : undefined,
      openFeedback: r() < 0.15 ? 'Plus de formation pratique sur les tests.' : undefined,
    };
  });
}

test('load test: 800 poll respondents + interleaved comments on shared SQLite WAL, p95 < 200 ms without degrading comments', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kc-load-'));
  const db = openDb(path.join(dir, 'comments.db'));
  const oidc = createOidc({
    issuer: 'https://idp.test',
    clientId: 'keynote-feedbacks',
    redirectUri: 'http://127.0.0.1/auth/oauth/callback',
  });
  const svc = createApp(
    {
      publicUrl: 'http://127.0.0.1',
      siteUrl: 'http://127.0.0.1/',
      siteOrigins: ['http://127.0.0.1'],
      tenantId: 'sent-tech',
      workspaceId: 'dev-mtl-keynote-2026',
      sessionTtlSec: 3600,
      adminEmails: [],
      writesPerMinute: 200,
      pollWritesPerMinute: 120,
      pollPingMs: 0,
      pollBroadcastDebounceMs: 100,
    },
    { db, oidc }
  );

  const server = http.createServer(streamListener(svc.app, 'http://127.0.0.1'));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;

  const cohort = generate800CohortV2();
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  // Seed users & sessions directly in the shared users/sessions tables (same as OIDC callback)
  const insUser = db.prepare('INSERT INTO users (sub, email, email_verified, name, last_login) VALUES (?, ?, 1, ?, ?)');
  const insSess = db.prepare('INSERT INTO sessions (token_hash, sub, created_at, expires_at) VALUES (?, ?, ?, ?)');

  const reviewerToken = randomToken(24);
  insUser.run('sub-reviewer', 'reviewer@devmtl.test', 'Reviewer', nowIso);
  insSess.run(sha256(reviewerToken), 'sub-reviewer', nowMs, nowMs + 3600 * 1000);
  const reviewerCookie = `kc_session=${reviewerToken}`;

  const sessions = cohort.map((p) => {
    const token = randomToken(24);
    insUser.run(p.sub, p.email, null, nowIso);
    insSess.run(sha256(token), p.sub, nowMs, nowMs + 3600 * 1000);
    return { ...p, cookie: `kc_session=${token}` };
  });

  const pollLatenciesMs: number[] = [];
  const commentLatenciesMs: number[] = [];
  const art = '/api/artifacts/' + encodeURIComponent('intro:0') + '/comments';
  const CONCURRENCY = 25;

  try {
    // Seed 1 baseline comment before load
    const seedRes = await fetch(base + art, {
      method: 'POST',
      headers: { origin: 'http://127.0.0.1', cookie: reviewerCookie, 'x-review': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ content: 'Baseline comment before poll spike' }),
    });
    assert.equal(seedRes.status, 201);

    let cursor = 0;
    const pollWorker = async () => {
      while (cursor < sessions.length) {
        const idx = cursor++;
        const p = sessions[idx];
        const headers = {
          origin: 'http://127.0.0.1',
          cookie: p.cookie,
          'x-review': '1',
          'content-type': 'application/json',
        };

        const t0 = performance.now();
        const dRes = await fetch(base + '/api/polls/draft', {
          method: 'PUT',
          headers,
          body: JSON.stringify({
            defaultScope: p.defaultScope,
            depthMode: p.depthMode,
            answers: { type: p.answers.type, code_tools: p.answers.code_tools },
            qIndex: 2,
            companyName: p.companyName,
          }),
        });
        const t1 = performance.now();
        assert.equal(dRes.status, 200);
        pollLatenciesMs.push(t1 - t0);

        const t2 = performance.now();
        const sRes = await fetch(base + '/api/polls/submit', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            defaultScope: p.defaultScope,
            depthMode: p.depthMode,
            answers: p.answers,
            partial: p.partial,
            companyName: p.companyName,
            openFeedback: p.openFeedback,
          }),
        });
        const t3 = performance.now();
        assert.equal(sRes.status, 200);
        pollLatenciesMs.push(t3 - t2);
      }
    };

    // Concurrent reviewer reading & writing comments on the same DB during the 800-user poll spike
    const commentWorker = async () => {
      const headers = {
        origin: 'http://127.0.0.1',
        cookie: reviewerCookie,
        'x-review': '1',
        'content-type': 'application/json',
      };
      for (let i = 0; i < 20; i++) {
        const tc0 = performance.now();
        const wRes = await fetch(base + art, {
          method: 'POST',
          headers,
          body: JSON.stringify({ content: `Comment during load ${i}` }),
        });
        const tc1 = performance.now();
        assert.equal(wRes.status, 201);
        commentLatenciesMs.push(tc1 - tc0);

        const tr0 = performance.now();
        const rRes = await fetch(base + '/api/deck/threads', { headers: { origin: 'http://127.0.0.1', cookie: reviewerCookie } });
        const tr1 = performance.now();
        assert.equal(rRes.status, 200);
        commentLatenciesMs.push(tr1 - tr0);
      }
    };

    const tStart = performance.now();
    await Promise.all([commentWorker(), ...Array.from({ length: CONCURRENCY }, () => pollWorker())]);
    const totalMs = performance.now() - tStart;

    pollLatenciesMs.sort((a, b) => a - b);
    commentLatenciesMs.sort((a, b) => a - b);
    const pollP50 = pollLatenciesMs[Math.floor(pollLatenciesMs.length * 0.5)];
    const pollP95 = pollLatenciesMs[Math.floor(pollLatenciesMs.length * 0.95)];
    const pollP99 = pollLatenciesMs[Math.floor(pollLatenciesMs.length * 0.99)];
    const cmtP95 = commentLatenciesMs[Math.floor(commentLatenciesMs.length * 0.95)];

    console.log(
      `shared-load-800: ${pollLatenciesMs.length} poll writes + ${commentLatenciesMs.length} comment ops in ${totalMs.toFixed(0)} ms | poll p50=${pollP50.toFixed(1)} ms p95=${pollP95.toFixed(1)} ms p99=${pollP99.toFixed(1)} ms | comments p95=${cmtP95.toFixed(1)} ms`
    );

    assert.ok(pollP95 < 200, `Expected poll write p95 < 200 ms, got ${pollP95.toFixed(1)} ms`);
    assert.ok(cmtP95 < 200, `Expected comment op p95 < 200 ms, got ${cmtP95.toFixed(1)} ms`);

    const results = await (await fetch(base + '/api/polls/results')).json();
    assert.equal(results.funnel.submitted, 800);
    assert.equal(results.funnel.lowN, false);
    assert.ok(results.funnel.openFeedbackCount >= 5);

    const engram = await (await fetch(base + '/api/polls/graph?format=engram')).json();
    assert.equal(engram.directed, false);
    assert.equal(engram.graph.export_mode, 'filtered');
    assert.equal(engram.graph.min_lift, 1.2);
    assert.equal(engram.graph.top_k_per_node, 8);
    assert.ok(engram.nodes.length >= 10);
    assert.ok(engram.links.length >= 10);
    assert.ok(engram.links.every((l: { relation: string; scope: string }) => l.relation === `co_answered_${l.scope}`));
    assert.equal(JSON.stringify(engram).includes('Org '), false);
    assert.equal(JSON.stringify(engram).includes('formation pratique'), false);
    assert.equal(svc.pollStore.listEngramSnapshots('v2').length, 1);

    const engramFull = await (await fetch(base + '/api/polls/graph?format=engram&full=1')).json();
    assert.equal(engramFull.graph.export_mode, 'full');
    assert.ok(engramFull.links.length >= engram.links.length);
    assert.ok(engramFull.links.every((l: { relation: string; scope: string }) => l.relation === `co_answered_${l.scope}`));

    const cmtList = await (await fetch(base + art, { headers: { origin: 'http://127.0.0.1', cookie: reviewerCookie } })).json();
    assert.equal(cmtList.items.length, 21);
  } finally {
    svc.close();
    await new Promise<void>((ok) => {
      server.close(() => ok());
      server.closeIdleConnections?.();
    });
    db.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
