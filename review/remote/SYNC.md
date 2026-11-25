# Multi-screen sync service (`sync.sent-tech.ca`) — deployment notes for `stp-apps`

Separate service from `keynote-feedbacks` (comments stay untouched in production), built from the same codebase (`review/remote/`).
This document contains **zero PII** and is safe to mirror in the public `sentropic-apps` repository.

## Architecture & constraints

- **Bundle**: `review/remote/dist/sync-server.mjs` (built by `npm --prefix review run remote:build`), single ESM file bundling `hono` and `jose` only. Runs on the same pinned stock Node 22 image (`node:22.22.1-alpine3.23`) mounted from a generated ConfigMap, no custom image.
- **Namespace & Ingress**: `sentropic` namespace, same cluster, same Traefik ingress, cert-manager `letsencrypt-prod`, hostname `sync.sent-tech.ca`.
- **Replicas**: **`replicas: 1` mandatory** (`Recreate` strategy). Sync state and SSE subscribers live strictly in memory — running more than one pod would split-brain state and stream fan-out.
- **Storage**: **ephemeral `emptyDir` at `/data`** (no PVC, no S3 backups). SQLite (`DATA_DIR/sync.db`) stores OIDC sessions and short-lived PKCE transactions only; a pod restart simply requires signing in again.
- **Resources** (namespace quota: PVC full, so no PVC; 1 pod): `requests: { cpu: 50m, memory: 64Mi }`, `limits: { cpu: 200m, memory: 128Mi }`.
- **Access policy**: OIDC everywhere (`auth.sent-tech.ca`). Every screen signs in as the owner. Both reads (`GET /api/sync/state`, `GET /api/sync/stream`) and writes (`POST /api/sync/cmd`) require a verified IdP e-mail matching `ADMIN_EMAILS`. No pairing codes, no QR, no `/revoke`.

## Environment variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `PUBLIC_URL` | yes | — | `https://sync.sent-tech.ca` |
| `SITE_URL` | yes | — | `https://dev-mtl-keynote-2026.sent-tech.ca/` |
| `SITE_ORIGINS` | no | origin of `SITE_URL` | Comma-separated allowed CORS / `Origin` allowlist |
| `OIDC_ISSUER` | no | `https://auth.sent-tech.ca` | IdP issuer URL |
| `OIDC_CLIENT_ID` | no | `keynote-sync` | Public OIDC client (PKCE S256) |
| `OIDC_CLIENT_SECRET` | no | unset | Leave unset for public PKCE client |
| `ADMIN_EMAILS` | yes | empty (denies all) | **Injected from k8s Secret `keynote-sync-admin` only** |
| `DATA_DIR` | no | `./data` | Mount an `emptyDir` at `/data` and set `DATA_DIR=/data` |
| `SESSION_TTL_HOURS` | no | `168` | Session cookie lifetime (7 days, lost on pod restart) |
| `CMDS_PER_MINUTE` | no | `300` | Rate limit on `POST /api/sync/cmd` per signed-in user |
| `PORT` | no | `8080` | Container listening port |
| `HOST` | no | `0.0.0.0` | Container bind address |

## Admin Secret (name only — never commit values)

Reference the Secret by name in the Deployment (`secretKeyRef`):

- **Secret name**: `keynote-sync-admin` (namespace `sentropic`)
- **Key**: `ADMIN_EMAILS` (comma-separated verified e-mail address(es))

Create out-of-git on the cluster before rollout:

```bash
kubectl -n sentropic create secret generic keynote-sync-admin \
  --from-literal=ADMIN_EMAILS='<owner-verified-email>'
```

Never place any e-mail address, subject ID, or secret value in manifests, ConfigMaps, or bundles.

## OIDC client registration

Register a new public OIDC client on `auth.sent-tech.ca` (same `make oauth-register-client-job` flow as `keynote-feedbacks`):

- **Client ID**: `keynote-sync`
- **Auth method**: `none` (public client, PKCE S256 required)
- **Tenant requirement**: `require_tenant=false`
- **Redirect URIs (exact)**:
  - `https://sync.sent-tech.ca/auth/oauth/callback`
  - `https://sync.sent-tech.ca/auth/logout/done`

## Traefik routing (SSE without buffering)

`GET /api/sync/stream` is a long-lived Server-Sent Events stream (`text/event-stream; charset=utf-8`). The server already sends:

- `X-Accel-Buffering: no`
- `Cache-Control: no-store`
- an initial `event: state` snapshot on connect, every update on change, and a `: ping` comment every 15 seconds.

On the Traefik route / service for `sync.sent-tech.ca`:

1. **Disable response buffering**: set `responseForwarding.flushInterval: 100ms` (or `-1`) on the Traefik service/transport (Kubernetes Ingress annotation or `IngressRoute` `Service` `responseForwarding`).
2. **Do not attach a gzip/brotli compression middleware** to `/api/sync/stream` (compression buffers small SSE frames).
3. **Allow long-lived streams**: if a custom `ServersTransport` sets read/idle timeouts, keep them above the 15 s ping cadence (or `0` / disabled for read timeout).

## HTTP surface

| Route | Auth | Purpose |
|---|---|---|
| `GET /healthz` | public | Liveness / readiness probe (`{ "ok": true }`) |
| `GET /auth/login?return_to=<deck URL>` | public | Starts OIDC PKCE login |
| `GET /auth/oauth/callback` | public | OIDC redirect URI, sets `__Host-ks_session` |
| `GET /auth/logout/done` | public | Post-logout redirect URI |
| `GET /api/me` | public | `{ user: { admin } \| null, login }` |
| `POST /api/logout` | session + `x-review: 1` | Clears session cookie, returns IdP logout URL |
| `GET /api/sync/state` | admin | Current `SyncState` JSON snapshot |
| `GET /api/sync/stream` | admin | SSE stream of `SyncState` snapshots + 15 s ping |
| `POST /api/sync/cmd` | admin + `x-review: 1` | Applies discrete state update, increments `rev`, broadcasts |

## Rollout order

1. Create DNS `A` record `sync.sent-tech.ca` → Traefik LoadBalancer IP.
2. Register OIDC client `keynote-sync` with the two exact redirect URIs above.
3. Create out-of-git Secret `keynote-sync-admin` (`ADMIN_EMAILS`).
4. Copy `review/remote/dist/sync-server.mjs` into `deploy/keynote-sync/` and apply with `kubectl apply --server-side -k deploy/keynote-sync` (`replicas: 1`, `emptyDir` at `/data`, non-buffered Traefik route).
5. Verify:
   - `curl -fsS https://sync.sent-tech.ca/healthz` returns `{"ok":true}`.
   - `curl -sI https://sync.sent-tech.ca/auth/login` redirects (`302`) to `auth.sent-tech.ca`.
   - Signed-in owner receives `event: state` immediately on `GET /api/sync/stream` with `X-Accel-Buffering: no`.
6. Once live, set `SYNC_REMOTE: 'https://sync.sent-tech.ca'` in the deck Pages workflow (`.github/workflows/pages.yml`) so `tools/harden-site.mjs` adds it to CSP `connect-src`.
