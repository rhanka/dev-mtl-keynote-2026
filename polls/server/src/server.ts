// Entry point of the /dev/mtl 2026 live poll service.   node polls/server/dist/poll-server.mjs
// Single ESM bundle (hono + jose), SQLite on emptyDir + periodic S3 snapshots (~10 s) + Engram JSON exports.
// Environment variables (names only; inject secrets via k8s secretKeyRef):
//   PUBLIC_URL              e.g. https://polls.sent-tech.ca                               (required)
//   SITE_URL                e.g. https://dev-mtl-keynote-2026.sent-tech.ca/               (required)
//   SITE_ORIGINS            comma-separated allowed CORS / Origin allowlist               (default: origin of SITE_URL)
//   OIDC_ISSUER             default https://auth.sent-tech.ca
//   OIDC_CLIENT_ID          default keynote-polls
//   OIDC_CLIENT_SECRET      unset for public PKCE client
//   EMAIL_HMAC_SECRET       secret key for HMAC-SHA256 of participant emails              (required in prod)
//   ADMIN_EMAILS            comma-separated verified admin emails (Secret)
//   ADMIN_ANALYSIS_TOKEN    optional short admin token for stage laptop POST /api/polls/admin/analysis (Secret)
//   LLM_MESH_URL            optional in-process LLM gateway URL (unset on Friday pod: stage laptop runs polls/analyst)
//   LLM_MESH_TOKEN          optional token for LLM_MESH_URL (Secret, never logged)
//   LLM_API_STYLE           openai (default) | anthropic
//   LLM_MODEL               default gemini-4-hydrogen-high
//   LLM_FALLBACK_MODEL      default muse-ember-1.0
//   LLM_TIMEOUT_SECONDS     max LLM analysis timeout before fallback (default 60)
//   POLL_FORMAT             active questionnaire id                                         (default v2)
//   DATA_DIR                SQLite emptyDir mount                                         (default ./data)
//   SESSION_TTL_MINUTES     participant session lifetime                                  (default 30)
//   ADMIN_SESSION_TTL_HOURS admin session lifetime                                        (default 12)
//   WRITES_PER_MINUTE       per-session write rate limit                                  (default 60)
//   SNAPSHOT_SECONDS        periodic S3 snapshot + Engram export cadence                  (default 10)
//   S3_ENDPOINT, S3_BUCKET, S3_PREFIX, S3_ACCESS_KEY, S3_SECRET_KEY, S3_REGION (default us-east-1)
//   PORT (8080), HOST (0.0.0.0)
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { DEFAULT_FORMAT, isFormatId } from './analytics.ts';
import { createPollApp } from './app.ts';
import { streamListener } from './http.ts';
import {
  DEFAULT_LLM_MODEL,
  FALLBACK_LLM_MODEL,
  createHttpGatewayAdapter,
} from './llm-adapter.ts';
import type { LlmAdapter } from './llm-adapter.ts';
import { createOidc } from './oidc.ts';
import { createSnapshotManager, restoreLatestDb } from './s3.ts';
import type { S3Config } from './s3.ts';
import { SqlitePollStore } from './storage.ts';

const env = process.env;
const need = (k: string) => {
  const v = (env[k] || '').trim();
  if (!v) {
    console.error('missing environment variable ' + k);
    process.exit(1);
  }
  return v;
};
const list = (v: string | undefined) =>
  (v || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const publicUrl = need('PUBLIC_URL').replace(/\/$/, '');
const siteUrl = need('SITE_URL');
const dataDir = env.DATA_DIR || './data';
const dbPath = dataDir === ':memory:' ? ':memory:' : path.join(dataDir, 'polls.db');
const rawFormat = (env.POLL_FORMAT || DEFAULT_FORMAT).trim().toLowerCase();
const defaultFormat = isFormatId(rawFormat) ? rawFormat : DEFAULT_FORMAT;

let emailHmacSecret = (env.EMAIL_HMAC_SECRET || '').trim();
if (!emailHmacSecret) {
  if (publicUrl.startsWith('https://')) {
    console.error('missing environment variable EMAIL_HMAC_SECRET (required when PUBLIC_URL is HTTPS)');
    process.exit(1);
  }
  emailHmacSecret = crypto.randomBytes(32).toString('hex');
  console.warn('keynote polls: EMAIL_HMAC_SECRET not set, generated ephemeral dev key');
}

const s3Candidate: S3Config = {
  endpoint: (env.S3_ENDPOINT || '').trim(),
  region: (env.S3_REGION || 'us-east-1').trim(),
  bucket: (env.S3_BUCKET || '').trim(),
  accessKey: (env.S3_ACCESS_KEY || '').trim(),
  secretKey: (env.S3_SECRET_KEY || '').trim(),
  prefix: (env.S3_PREFIX || 'keynote-polls').replace(/^\/+|\/+$/g, ''),
};
const s3: S3Config | null =
  s3Candidate.endpoint && s3Candidate.bucket && s3Candidate.accessKey && s3Candidate.secretKey
    ? s3Candidate
    : null;

// Restore latest SQLite snapshot from S3 on startup (emptyDir recovery)
if (s3 && dbPath !== ':memory:') {
  try {
    const r = await restoreLatestDb(s3, dbPath);
    console.log('keynote polls: startup S3 restore -> ' + r);
  } catch (e) {
    console.error('keynote polls: startup S3 restore failed:', e instanceof Error ? e.message : e);
  }
}

const store = new SqlitePollStore(dbPath, defaultFormat);
const oidc = createOidc({
  issuer: (env.OIDC_ISSUER || 'https://auth.sent-tech.ca').replace(/\/$/, ''),
  clientId: env.OIDC_CLIENT_ID || 'keynote-polls',
  clientSecret: env.OIDC_CLIENT_SECRET || undefined,
  redirectUri: publicUrl + '/auth/oauth/callback',
});

let snapshotter: ReturnType<typeof createSnapshotManager> | null = null;
const snap = async (why: string, opts: { force?: boolean; final?: boolean } = {}) => {
  if (!snapshotter) return;
  try {
    const r = await snapshotter.snapshot(opts);
    if (r === 'uploaded') console.log('keynote polls: snapshot uploaded (' + why + ')');
  } catch (e) {
    console.error('keynote polls: snapshot failed (' + why + '):', e instanceof Error ? e.message : e);
  }
};

const sessionTtlMin = +(env.SESSION_TTL_MINUTES || 30) || 30;
const adminSessionTtlHrs = +(env.ADMIN_SESSION_TTL_HOURS || 12) || 12;
const llmUrl = (env.LLM_MESH_URL || '').trim();
const llmTimeoutSec = Math.max(5, +(env.LLM_TIMEOUT_SECONDS || 60) || 60);
const llmAdapter: LlmAdapter | null = llmUrl
  ? createHttpGatewayAdapter({
      baseUrl: llmUrl,
      token: (env.LLM_MESH_TOKEN || env.H2A_GATEWAY_TOKEN || '').trim() || undefined,
      apiStyle: env.LLM_API_STYLE === 'anthropic' ? 'anthropic' : 'openai',
      defaultModel: (env.LLM_MODEL || DEFAULT_LLM_MODEL).trim(),
      fallbackModel: (env.LLM_FALLBACK_MODEL || FALLBACK_LLM_MODEL).trim(),
      timeoutMs: llmTimeoutSec * 1000,
    })
  : null;

const poll = createPollApp(
  {
    publicUrl,
    siteUrl,
    siteOrigins: list(env.SITE_ORIGINS).length ? list(env.SITE_ORIGINS) : [new URL(siteUrl).origin],
    emailHmacSecret,
    adminEmails: list(env.ADMIN_EMAILS),
    adminAnalysisToken: (env.ADMIN_ANALYSIS_TOKEN || '').trim() || undefined,
    llmAdapter,
    analysisTimeoutMs: llmTimeoutSec * 1000,
    sessionTtlSec: sessionTtlMin * 60,
    adminSessionTtlSec: adminSessionTtlHrs * 3600,
    draftTtlSec: sessionTtlMin * 60,
    writesPerMinute: +(env.WRITES_PER_MINUTE || 60) || 60,
    storageMode: dbPath === ':memory:' ? 'memory' : s3 ? 'sqlite+s3' : 'sqlite-ephemeral',
    getSnapshotStatus: () =>
      snapshotter
        ? snapshotter.status()
        : { enabled: false, lastUploadAt: null, lastVersion: -1, lastError: null },
    onPollClose: () => snap('close', { force: true, final: true }),
  },
  { store, oidc }
);

if (s3) {
  const snapDir = dataDir === ':memory:' ? './data/snapshots' : path.join(dataDir, 'snapshots');
  snapshotter = createSnapshotManager({
    store,
    getEngramGraph: poll.getEngramGraph,
    s3,
    workDir: snapDir,
  });
  const snapSec = Math.max(5, +(env.SNAPSHOT_SECONDS || 10) || 10);
  setInterval(() => {
    void snap('timer');
  }, snapSec * 1000).unref();
}

poll.sweep();
setInterval(() => poll.sweep(), 5 * 60 * 1000).unref();

const server = http.createServer(streamListener(poll.app, publicUrl));
const port = +(env.PORT || 8080);
const host = env.HOST || '0.0.0.0';
server.listen(port, host, () => {
  console.log(
    'keynote polls: listening on ' +
      host +
      ':' +
      port +
      '   public: ' +
      publicUrl +
      '   site: ' +
      siteUrl +
      '   issuer: ' +
      oidc.issuer +
      '   format: ' +
      store.getFormat() +
      '   snapshots: ' +
      (s3 ? 's3://' + s3.bucket + '/' + s3.prefix : 'off (ephemeral)')
  );
});

for (const sig of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sig, () => {
    poll.close();
    server.close(async () => {
      await snap('shutdown', { force: true, final: store.getStatus() === 'closed' });
      store.close();
      process.exit(0);
    });
    server.closeIdleConnections?.();
    setTimeout(() => process.exit(0), 15000).unref();
  });
}
