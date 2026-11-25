// Entry point of the remote comments service of the deck.   node dist/server.mjs   (bundle built by review/remote/build.mjs)
// Environment (names only; no secret is needed for the sign-in: the OIDC client is public, PKCE is the proof):
//   PUBLIC_URL        this service, e.g. https://feedbacks.sent-tech.ca                      (required)
//   SITE_URL          the deck, e.g. https://dev-mtl-keynote-2026.sent-tech.ca/             (required)
//   SITE_ORIGINS      comma-separated origins allowed to call /api (default: the origin of SITE_URL)
//   OIDC_ISSUER       default https://auth.sent-tech.ca
//   OIDC_CLIENT_ID    default keynote-feedbacks          OIDC_CLIENT_SECRET   only for a confidential client
//   WORKSPACE_ID      default dev-mtl-keynote-2026      TENANT_ID            default sent-tech
//   DATA_DIR          default ./data (the SQLite file is DATA_DIR/comments.db)
//   SESSION_TTL_HOURS default 168                       ADMIN_EMAILS         comma-separated, may moderate
//   WRITES_PER_MINUTE default 30                        PORT (8080), HOST (0.0.0.0)
//   S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY   snapshots, only when all five are set
//   S3_PREFIX         default keynote-feedbacks          SNAPSHOT_MINUTES     default 15
import http from 'node:http';
import path from 'node:path';
import { openDb } from './db.ts';
import { createOidc } from './oidc.ts';
import { createApp } from './app.ts';
import { createSnapshotter } from './snapshot.ts';
import { listener } from './http.ts';

const env = process.env, need = (k: string) => { const v = (env[k] || '').trim(); if (!v) { console.error('missing environment variable ' + k); process.exit(1); } return v; };
const list = (v: string | undefined) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);
const publicUrl = need('PUBLIC_URL').replace(/\/$/, ''), siteUrl = need('SITE_URL');
const dataDir = env.DATA_DIR || './data', db = openDb(path.join(dataDir, 'comments.db'));
const oidc = createOidc({ issuer: (env.OIDC_ISSUER || 'https://auth.sent-tech.ca').replace(/\/$/, ''), clientId: env.OIDC_CLIENT_ID || 'keynote-feedbacks', clientSecret: env.OIDC_CLIENT_SECRET || undefined, redirectUri: publicUrl + '/auth/oauth/callback' });
const { app, sweep } = createApp({
  publicUrl, siteUrl, siteOrigins: list(env.SITE_ORIGINS).length ? list(env.SITE_ORIGINS) : [new URL(siteUrl).origin],
  tenantId: env.TENANT_ID || 'sent-tech', workspaceId: env.WORKSPACE_ID || 'dev-mtl-keynote-2026',
  sessionTtlSec: (+(env.SESSION_TTL_HOURS || 168) || 168) * 3600, adminEmails: list(env.ADMIN_EMAILS), writesPerMinute: +(env.WRITES_PER_MINUTE || 30) || 30,
}, { db, oidc });

sweep(); setInterval(sweep, 10 * 60 * 1000).unref();
const s3 = { endpoint: env.S3_ENDPOINT || '', region: env.S3_REGION || '', bucket: env.S3_BUCKET || '', accessKey: env.S3_ACCESS_KEY || '', secretKey: env.S3_SECRET_KEY || '', prefix: (env.S3_PREFIX || 'keynote-feedbacks').replace(/^\/|\/$/g, '') };
const snapshots = s3.endpoint && s3.region && s3.bucket && s3.accessKey && s3.secretKey ? createSnapshotter(db, s3, path.join(dataDir, 'snapshots')) : null;
const snap = async (why: string) => { if (!snapshots) return; try { const r = await snapshots(); if (r === 'uploaded') console.log('snapshot uploaded (' + why + ')'); } catch (e) { console.error('snapshot failed (' + why + '):', e instanceof Error ? e.message : e); } };
if (snapshots) setInterval(() => snap('timer'), (+(env.SNAPSHOT_MINUTES || 15) || 15) * 60 * 1000).unref();

const server = http.createServer(listener(app, publicUrl));
const port = +(env.PORT || 8080), host = env.HOST || '0.0.0.0';
server.listen(port, host, () => console.log('keynote comments: listening on ' + host + ':' + port + '   public: ' + publicUrl + '   site: ' + siteUrl + '   issuer: ' + oidc.issuer + '   snapshots: ' + (snapshots ? 's3://' + s3.bucket + '/' + s3.prefix : 'off')));
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => { server.close(async () => { await snap('shutdown'); db.close(); process.exit(0); }); setTimeout(() => process.exit(0), 20000).unref(); });
