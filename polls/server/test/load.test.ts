// Local load test: 800 simulated v2 participants (mixed enterprise/personal/both, fast/deep, openFeedback)
// writing drafts and submitting against a real SQLite-backed HTTP server; asserts write p95 < 200 ms.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createPollApp } from '../src/app.ts';
import { streamListener } from '../src/http.ts';
import { createOidc, hmacSha256, randomToken, sha256 } from '../src/oidc.ts';
import { SqlitePollStore } from '../src/storage.ts';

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

test('load test: 800 simulated v2 participants (draft + submit) over local HTTP + SQLite WAL, write p95 < 200 ms', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kp-load-'));
  const secret = 'load-test-hmac-secret';
  const store = new SqlitePollStore(path.join(dir, 'polls.db'), 'v2');
  const oidc = createOidc({
    issuer: 'https://idp.test',
    clientId: 'keynote-polls',
    redirectUri: 'http://127.0.0.1/auth/oauth/callback',
  });
  const poll = createPollApp(
    {
      publicUrl: 'http://127.0.0.1',
      siteUrl: 'http://127.0.0.1/',
      siteOrigins: ['http://127.0.0.1'],
      emailHmacSecret: secret,
      adminEmails: [],
      sessionTtlSec: 1800,
      writesPerMinute: 120,
      pingMs: 0,
      broadcastDebounceMs: 100,
    },
    { store, oidc }
  );

  const server = http.createServer(streamListener(poll.app, 'http://127.0.0.1'));
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const port = (server.address() as { port: number }).port;
  const base = `http://127.0.0.1:${port}`;

  const cohort = generate800CohortV2();
  const nowMs = Date.now();
  const sessions = cohort.map((p) => {
    const emailHmac = hmacSha256(secret, p.email);
    const token = randomToken(24);
    store.recordEnrollment(emailHmac, nowMs, 30 * 60 * 1000);
    store.createSession(sha256(token), {
      emailHmac,
      isAdmin: false,
      createdAt: nowMs,
      expiresAt: nowMs + 30 * 60 * 1000,
    });
    return { ...p, cookie: `kp_session=${token}` };
  });

  const latenciesMs: number[] = [];
  const CONCURRENCY = 25;

  try {
    let cursor = 0;
    const worker = async () => {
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
        latenciesMs.push(t1 - t0);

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
        latenciesMs.push(t3 - t2);
      }
    };

    const tStart = performance.now();
    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
    const totalMs = performance.now() - tStart;

    latenciesMs.sort((a, b) => a - b);
    const p50 = latenciesMs[Math.floor(latenciesMs.length * 0.5)];
    const p95 = latenciesMs[Math.floor(latenciesMs.length * 0.95)];
    const p99 = latenciesMs[Math.floor(latenciesMs.length * 0.99)];
    console.log(
      `load-800-v2: ${latenciesMs.length} writes in ${totalMs.toFixed(0)} ms | p50=${p50.toFixed(1)} ms p95=${p95.toFixed(1)} ms p99=${p99.toFixed(1)} ms`
    );

    assert.ok(p95 < 200, `Expected write p95 < 200 ms, got ${p95.toFixed(1)} ms`);

    const results = await (await fetch(base + '/api/polls/results')).json();
    assert.equal(results.funnel.submitted, 800);
    assert.equal(results.funnel.lowN, false);
    assert.ok(results.funnel.openFeedbackCount >= 5);

    const engram = await (await fetch(base + '/api/polls/graph?format=engram')).json();
    assert.equal(engram.directed, false);
    assert.ok(engram.nodes.length >= 10);
    assert.ok(engram.links.length >= 10);
    assert.equal(JSON.stringify(engram).includes('Org '), false);
    assert.equal(JSON.stringify(engram).includes('formation pratique'), false);
  } finally {
    poll.close();
    await new Promise<void>((ok) => {
      server.close(() => ok());
      server.closeIdleConnections?.();
    });
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
