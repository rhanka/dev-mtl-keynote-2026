// Entry point of the remote feedbacks + live poll service of the deck.   node dist/server.mjs   (bundle built by review/remote/build.mjs)
// Environment (names only; no new secret is required — OIDC is public PKCE, EMAIL_HMAC_SECRET is auto-persisted in SQLite if unset):
//   PUBLIC_URL              this service, e.g. https://feedbacks.sent-tech.ca                      (required)
//   SITE_URL                the deck, e.g. https://dev-mtl-keynote-2026.sent-tech.ca/              (required)
//   SITE_ORIGINS            comma-separated origins allowed to call /api (default: the origin of SITE_URL)
//   OIDC_ISSUER             default https://auth.sent-tech.ca
//   OIDC_CLIENT_ID          default keynote-feedbacks          OIDC_CLIENT_SECRET   only for a confidential client
//   WORKSPACE_ID            default dev-mtl-keynote-2026       TENANT_ID            default sent-tech
//   DATA_DIR                default ./data (single SQLite file: DATA_DIR/comments.db on PVC keynote-feedbacks-data)
//   SESSION_TTL_HOURS       default 168                        ADMIN_EMAILS         comma-separated, moderates comments & polls
//   WRITES_PER_MINUTE       default 30 (comments)              POLL_WRITES_PER_MINUTE default 60 (poll drafts/votes)
//   COMMENTS_MODERATION     default on: a comment is 'pending' until an ADMIN_EMAILS account approves it; "off" publishes at once
//   POLL_FORMAT             default v2                         POLL_DRAFT_TTL_MINUTES default 30
//   EMAIL_HMAC_SECRET       optional override (otherwise derived from OIDC_CLIENT_SECRET or auto-generated in polls_meta)
//   ADMIN_ANALYSIS_TOKEN    optional bearer token for stage laptop POST /api/polls/admin/analysis (else admin OIDC cookie)
//   LLM_MESH_URL, LLM_MESH_TOKEN, LLM_API_STYLE, LLM_MODEL, LLM_FALLBACK_MODEL, LLM_TIMEOUT_SECONDS (optional in-process LLM)
//   S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY   optional DB snapshots (off by default on PVC)
//   S3_PREFIX               default keynote-feedbacks          SNAPSHOT_MINUTES     default 15
//   POLL_BACKUP_DIR         default DATA_DIR/backups (JSON backup before every poll reset/purge/mode switch; copied to
//                           s3://S3_BUCKET/S3_PREFIX/poll-backups/ when the S3_* variables are set)
//   POLL_SLIDE_REFRESH_SECONDS default 60 (in-process LLM pass for GET /api/polls/analysis/slide; only with LLM_MESH_URL)
//   PORT (8080), HOST (0.0.0.0)
import http from 'node:http';
import path from 'node:path';
import { DEFAULT_FORMAT, isFormatId } from '../../../polls/server/src/analytics.ts';
import { DEFAULT_LLM_MODEL, FALLBACK_LLM_MODEL, createHttpGatewayAdapter } from '../../../polls/server/src/llm-adapter.ts';
import { createBackupSink } from '../../../polls/server/src/ops.ts';
import type { LlmAdapter } from '../../../polls/server/src/llm-adapter.ts';
import { openDb } from './db.ts';
import { createOidc } from './oidc.ts';
import { createApp } from './app.ts';
import { createSnapshotter } from './snapshot.ts';
import { streamListener } from './http.ts';

const env = process.env, need = (k: string) => { const v = (env[k] || '').trim(); if (!v) { console.error('missing environment variable ' + k); process.exit(1); } return v; };
const list = (v: string | undefined) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);
const publicUrl = need('PUBLIC_URL').replace(/\/$/, ''), siteUrl = need('SITE_URL');
const dataDir = env.DATA_DIR || './data', db = openDb(path.join(dataDir, 'comments.db'));
const oidc = createOidc({ issuer: (env.OIDC_ISSUER || 'https://auth.sent-tech.ca').replace(/\/$/, ''), clientId: env.OIDC_CLIENT_ID || 'keynote-feedbacks', clientSecret: env.OIDC_CLIENT_SECRET || undefined, redirectUri: publicUrl + '/auth/oauth/callback' });
const rawFormat = (env.POLL_FORMAT || DEFAULT_FORMAT).trim().toLowerCase();
const pollFormat = isFormatId(rawFormat) ? rawFormat : DEFAULT_FORMAT;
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

const s3 = { endpoint: env.S3_ENDPOINT || '', region: env.S3_REGION || '', bucket: env.S3_BUCKET || '', accessKey: env.S3_ACCESS_KEY || '', secretKey: env.S3_SECRET_KEY || '', prefix: (env.S3_PREFIX || 'keynote-feedbacks').replace(/^\/|\/$/g, '') };
const s3On = !!(s3.endpoint && s3.region && s3.bucket && s3.accessKey && s3.secretKey);
const backupDir = (env.POLL_BACKUP_DIR || '').trim() || path.join(dataDir, 'backups');
const pollBackupSink = createBackupSink({ dir: backupDir, s3: s3On ? s3 : null });

const { app, polls, hmacSource, sweep, close } = createApp({
  publicUrl, siteUrl, siteOrigins: list(env.SITE_ORIGINS).length ? list(env.SITE_ORIGINS) : [new URL(siteUrl).origin],
  tenantId: env.TENANT_ID || 'sent-tech', workspaceId: env.WORKSPACE_ID || 'dev-mtl-keynote-2026',
  sessionTtlSec: (+(env.SESSION_TTL_HOURS || 168) || 168) * 3600, adminEmails: list(env.ADMIN_EMAILS), writesPerMinute: +(env.WRITES_PER_MINUTE || 30) || 30,
  moderation: !/^(off|0|false|no)$/i.test((env.COMMENTS_MODERATION || '').trim()),
  pollFormat,
  emailHmacSecret: (env.EMAIL_HMAC_SECRET || '').trim() || undefined,
  hmacFallbackSeed: (env.OIDC_CLIENT_SECRET || '').trim() || undefined,
  adminAnalysisToken: (env.ADMIN_ANALYSIS_TOKEN || '').trim() || undefined,
  llmAdapter,
  analysisTimeoutMs: llmTimeoutSec * 1000,
  pollDraftTtlSec: (+(env.POLL_DRAFT_TTL_MINUTES || 30) || 30) * 60,
  pollWritesPerMinute: +(env.POLL_WRITES_PER_MINUTE || 60) || 60,
  pollBackupSink,
  pollSlideRefreshMs: Math.max(10, +(env.POLL_SLIDE_REFRESH_SECONDS || 60) || 60) * 1000,
}, { db, oidc });

sweep(); setInterval(sweep, 10 * 60 * 1000).unref();
const snapshots = s3On ? createSnapshotter(db, s3, path.join(dataDir, 'snapshots')) : null;
const snap = async (why: string) => { if (!snapshots) return; try { const r = await snapshots(); if (r === 'uploaded') console.log('snapshot uploaded (' + why + ')'); } catch (e) { console.error('snapshot failed (' + why + '):', e instanceof Error ? e.message : e); } };
if (snapshots) setInterval(() => snap('timer'), (+(env.SNAPSHOT_MINUTES || 15) || 15) * 60 * 1000).unref();

const server = http.createServer(streamListener(app, publicUrl));
const port = +(env.PORT || 8080), host = env.HOST || '0.0.0.0';
server.listen(port, host, () => console.log('keynote feedbacks+polls: listening on ' + host + ':' + port + '   public: ' + publicUrl + '   site: ' + siteUrl + '   issuer: ' + oidc.issuer + '   poll: ' + pollFormat + '   hmac: ' + hmacSource + '   snapshots: ' + (snapshots ? 's3://' + s3.bucket + '/' + s3.prefix : 'sqlite-only') + '   poll backups: ' + backupDir + (s3On ? ' + s3' : '') + '   poll mode: ' + polls.store.getMode()));
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => {
  close();
  server.close(async () => {
    try { polls.getEngramGraph({ persist: true, isFinal: polls.store.getStatus() === 'closed' }); } catch { /* ignore */ }
    await snap('shutdown');
    db.close();
    process.exit(0);
  });
  server.closeIdleConnections?.();
  setTimeout(() => process.exit(0), 20000).unref();
});
