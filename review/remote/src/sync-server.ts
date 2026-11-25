// Entry point of the multi-screen sync service of the deck.   node dist/sync-server.mjs   (bundle built by review/remote/build.mjs)
// Separate binary and Deployment from the comments service (replicas: 1, ephemeral SQLite for sessions, in-memory sync state).
// Environment (names only; OIDC client is public + PKCE; ADMIN_EMAILS comes from the k8s Secret keynote-sync-admin):
//   PUBLIC_URL        this service, e.g. https://sync.sent-tech.ca                           (required)
//   SITE_URL          the deck, e.g. https://dev-mtl-keynote-2026.sent-tech.ca/              (required)
//   SITE_ORIGINS      comma-separated origins allowed to call /api (default: the origin of SITE_URL)
//   OIDC_ISSUER       default https://auth.sent-tech.ca
//   OIDC_CLIENT_ID    default keynote-sync             OIDC_CLIENT_SECRET   only for a confidential client
//   DATA_DIR          default ./data (ephemeral SQLite file DATA_DIR/sync.db for OIDC sessions)
//   SESSION_TTL_HOURS default 168                      ADMIN_EMAILS         comma-separated, verified IdP e-mails
//   CMDS_PER_MINUTE   default 300                      PORT (8080), HOST (0.0.0.0)
import http from 'node:http';
import path from 'node:path';
import { openDb } from './db.ts';
import { createOidc } from './oidc.ts';
import { createSyncApp } from './sync.ts';
import { streamListener } from './http.ts';

const env = process.env, need = (k: string) => { const v = (env[k] || '').trim(); if (!v) { console.error('missing environment variable ' + k); process.exit(1); } return v; };
const list = (v: string | undefined) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);
const publicUrl = need('PUBLIC_URL').replace(/\/$/, ''), siteUrl = need('SITE_URL');
const dataDir = env.DATA_DIR || './data', db = openDb(path.join(dataDir, 'sync.db'));
const oidc = createOidc({
  issuer: (env.OIDC_ISSUER || 'https://auth.sent-tech.ca').replace(/\/$/, ''),
  clientId: env.OIDC_CLIENT_ID || 'keynote-sync',
  clientSecret: env.OIDC_CLIENT_SECRET || undefined,
  redirectUri: publicUrl + '/auth/oauth/callback',
});
const { app, sweep, close } = createSyncApp({
  publicUrl, siteUrl,
  siteOrigins: list(env.SITE_ORIGINS).length ? list(env.SITE_ORIGINS) : [new URL(siteUrl).origin],
  sessionTtlSec: (+(env.SESSION_TTL_HOURS || 168) || 168) * 3600,
  adminEmails: list(env.ADMIN_EMAILS),
  cmdsPerMinute: +(env.CMDS_PER_MINUTE || 300) || 300,
}, { db, oidc });

sweep(); setInterval(sweep, 10 * 60 * 1000).unref();

const server = http.createServer(streamListener(app, publicUrl));
const port = +(env.PORT || 8080), host = env.HOST || '0.0.0.0';
server.listen(port, host, () => console.log('keynote sync: listening on ' + host + ':' + port + '   public: ' + publicUrl + '   site: ' + siteUrl + '   issuer: ' + oidc.issuer));
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => { close(); server.close(() => { db.close(); process.exit(0); }); server.closeIdleConnections?.(); setTimeout(() => process.exit(0), 5000).unref(); });
