# Live Poll Service (`polls.sent-tech.ca`) — Deployment Guide for `stp-apps`

Standalone backend service for the `/dev/mtl 2026` opening keynote live audience poll (`polls/server/`).
This document contains **zero PII and zero secret values** and is safe to mirror in the public deployment repository.

## Architecture & Constraints

- **Bundle**: `polls/server/dist/poll-server.mjs` (built by `node polls/server/build.mjs`), single ESM file bundling `hono` and `jose` only, using Node 22 built-in `node:sqlite` and pure-Node AWS Signature V4 S3 snapshots (zero native modules, zero SDK bloat, no Python).
- **Runtime image**: stock pinned Node 22 Alpine image (`node:22.22.1-alpine3.23`), bundle mounted from a generated ConfigMap (same pattern as `keynote-sync`).
- **Namespace & Ingress**: `sentropic` namespace, Traefik ingress, cert-manager `letsencrypt-prod`, hostname `polls.sent-tech.ca`.
- **Replicas**: **`replicas: 1` mandatory** (`Recreate` strategy). SQLite writer and SSE subscriber fan-out live in the single pod.
- **Resources**:
  - `requests`: `{ cpu: 50m, memory: 64Mi }`
  - `limits`: `{ cpu: 200m, memory: 192Mi }`
- **Storage (no PVC)**: PVC quota is full on the namespace. Mount an **`emptyDir` at `/data`** (`DATA_DIR=/data`) and configure **S3 snapshots**:
  - On startup, if `/data/polls.db` is absent, the service restores `s3://<S3_BUCKET>/<S3_PREFIX>/latest.db` before opening SQLite.
  - Every `SNAPSHOT_SECONDS` (default `10` s) when data changed, plus immediately on `POST /api/polls/admin/close` and on `SIGTERM`/`SIGINT`, the service runs `VACUUM INTO` and uploads:
    - `<S3_PREFIX>/latest.db` (`application/vnd.sqlite3`)
    - `<S3_PREFIX>/graph-<YYYYMMDDTHHMMSSZ>.json` (NetworkX node-link Engram JSON)
    - `<S3_PREFIX>/graph.json` (final Engram JSON on poll close / closed shutdown)
  - If the S3 variables are omitted, the service still starts on ephemeral `emptyDir` storage and reports `"storage": "sqlite-ephemeral"` and `"s3": { "enabled": false }` in `GET /healthz`.

## Environment Variables

| Variable | Required | Default | Notes |
|---|---|---|---|
| `PUBLIC_URL` | yes | — | `https://polls.sent-tech.ca` |
| `SITE_URL` | yes | — | `https://dev-mtl-keynote-2026.sent-tech.ca/` |
| `SITE_ORIGINS` | no | origin of `SITE_URL` | Comma-separated CORS / `Origin` allowlist (include poll UI origin if distinct) |
| `OIDC_ISSUER` | no | `https://auth.sent-tech.ca` | Existing IdP issuer URL |
| `OIDC_CLIENT_ID` | no | `keynote-polls` | Public OIDC client (PKCE S256) |
| `OIDC_CLIENT_SECRET` | no | unset | Leave unset for public PKCE client |
| `POLL_FORMAT` | no | `C` | Active questionnaire series (`A`, `B`, or `C`) |
| `DATA_DIR` | no | `./data` | Mount `emptyDir` at `/data` and set `DATA_DIR=/data` |
| `SESSION_TTL_MINUTES` | no | `30` | Participant session & draft window (30 minutes) |
| `ADMIN_SESSION_TTL_HOURS` | no | `12` | Admin session lifetime |
| `WRITES_PER_MINUTE` | no | `60` | Per-session write rate limit (not per-IP, safe behind conference Wi-Fi NAT) |
| `SNAPSHOT_SECONDS` | no | `10` | S3 SQLite + Engram graph snapshot cadence |
| `S3_ENDPOINT` | for S3 | unset | S3-compatible endpoint URL (e.g. `https://s3.<region>.example`) |
| `S3_REGION` | for S3 | `us-east-1` | S3 signing region |
| `S3_BUCKET` | for S3 | unset | Target bucket name |
| `S3_PREFIX` | no | `keynote-polls` | Object key prefix inside the bucket |
| `PORT` | no | `8080` | Container listening port |
| `HOST` | no | `0.0.0.0` | Container bind address |

## Kubernetes Secrets (Names Only — Never Commit Values)

Inject via `secretKeyRef` in the Deployment manifest (namespace `sentropic`):

1. **`keynote-polls-admin`**
   - Key `ADMIN_EMAILS`: comma-separated verified IdP e-mail address(es) allowed to call `/api/polls/admin/*`.
2. **`keynote-polls-hmac`**
   - Key `EMAIL_HMAC_SECRET`: 32+ byte random hex string used to compute salted HMAC-SHA256 digests of participant e-mails (required when `PUBLIC_URL` uses HTTPS).
3. **`keynote-polls-s3`** (required for S3 persistence)
   - Key `S3_ACCESS_KEY`: S3 access key ID
   - Key `S3_SECRET_KEY`: S3 secret access key

Create out-of-git on the cluster before rollout:

```bash
kubectl -n sentropic create secret generic keynote-polls-admin \
  --from-literal=ADMIN_EMAILS='<verified-admin-email>'

kubectl -n sentropic create secret generic keynote-polls-hmac \
  --from-literal=EMAIL_HMAC_SECRET="$(openssl rand -hex 32)"

kubectl -n sentropic create secret generic keynote-polls-s3 \
  --from-literal=S3_ACCESS_KEY='<s3-access-key>' \
  --from-literal=S3_SECRET_KEY='<s3-secret-key>'
```

## OIDC Client Registration (`auth.sent-tech.ca`)

Register a new **public** OIDC client on `auth.sent-tech.ca` (same `oauth-register-client` flow as `keynote-sync`):

- **Client ID**: `keynote-polls`
- **Token endpoint auth method**: `none` (public client, PKCE S256 required)
- **Tenant requirement**: `require_tenant=false`
- **Authentication policy**: passwordless e-mail magic link; **WebAuthn / 2FA must NOT be required** (participants may optionally register a passkey at `auth.sent-tech.ca`).
- **Redirect URIs (exact)**:
  - `https://polls.sent-tech.ca/auth/oauth/callback`
  - `https://polls.sent-tech.ca/auth/logout/done`

## Traefik Routing (SSE Without Buffering)

`GET /api/polls/stream` is a public Server-Sent Events stream (`text/event-stream; charset=utf-8`). The server emits `X-Accel-Buffering: no`, `Cache-Control: no-store`, an immediate `event: snapshot`, live updates on submissions/admin changes, and `: ping` every 15 seconds.

On the Traefik route/service for `polls.sent-tech.ca`:

1. Set `responseForwarding.flushInterval: 100ms` (or `-1`) so SSE frames flush immediately.
2. Do not attach gzip/brotli compression middleware to `/api/polls/stream`.
3. Keep transport read/idle timeouts above the 15 s ping interval (or `0` / disabled).

## HTTP Surface

| Route | Auth | Purpose |
|---|---|---|
| `GET /healthz` | public | Liveness / readiness probe + `storage` & `s3` status |
| `GET /auth/login?return_to=<url>&login_hint=<email>` | public | Starts OIDC PKCE e-mail link login |
| `GET /auth/oauth/callback` | public | OIDC callback; sets `__Host-kp_session` (30 min) |
| `GET /auth/logout/done` | public | Post-logout redirect URI |
| `GET /api/me` | public | Session status (`authenticated`, `admin`, `hasDraft`, `submitted`; never returns e-mail) |
| `POST /api/logout` | session + `x-review: 1` | Clears session cookie and returns IdP logout URL |
| `GET /api/polls/config` | public | Active series (`A`/`B`/`C`), locales, rules, questions |
| `GET /api/polls/draft` | session | Retrieves active 30-min draft for resumption |
| `PUT /api/polls/draft` | session + `x-review: 1` | Saves 30-min draft (and optional company name in separate table) |
| `POST /api/polls/submit` | session + `x-review: 1` | Submits full or explicit `partial: true` subset (idempotent) |
| `GET /api/polls/results` | public | Masked aggregates by question and type (`< 5` masked, whole-room `< 120`) |
| `GET /api/polls/graph` | public | Live weighted graph (`?format=engram` returns NetworkX node-link JSON) |
| `GET /api/polls/stream` | public | Live SSE stream of `{ results, graph, status, rev }` + 15 s ping |
| `POST /api/polls/admin/open` | admin + `x-review: 1` | Opens poll |
| `POST /api/polls/admin/close` | admin + `x-review: 1` | Closes poll and triggers immediate S3 + final `graph.json` export |
| `POST /api/polls/admin/reset` | admin + `x-review: 1` | Clears data; optional `{ "format": "A"|"B"|"C" }` |
| `POST /api/polls/admin/purge` | admin + `x-review: 1` | Post-event purge of all salted e-mail HMACs (preserves anonymous results) |

## Privacy & Post-Event Purge

- Participant e-mails are never stored in plaintext, never returned by any endpoint, and never written to logs.
- Only salted HMAC-SHA256 digests (`EMAIL_HMAC_SECRET`) are stored in dedicated tables (`enrollments`, `drafts`, `sessions`, `submission_keys`), separated from anonymous `submissions`.
- Optional `company_name` is stored in a separate `company_names` table and is never returned by any public API or Engram graph export.
- After the event, call `POST /api/polls/admin/purge` (pass `{"includeCompanies": true}` to also delete `company_names`) and let the next S3 snapshot overwrite `latest.db`.

## Rollout Checklist

1. Create DNS `A` record `polls.sent-tech.ca` -> Traefik LoadBalancer IP.
2. Register public OIDC client `keynote-polls` with the two exact redirect URIs above (no WebAuthn required).
3. Create Secrets `keynote-polls-admin`, `keynote-polls-hmac`, and `keynote-polls-s3` in namespace `sentropic`.
4. Copy `polls/server/dist/poll-server.mjs` into the `sentropic-apps` deploy folder and apply with `kubectl apply --server-side -k`.
5. Verify:
   - `curl -fsS https://polls.sent-tech.ca/healthz` returns `{"ok":true,"storage":"sqlite+s3",...}`.
   - `curl -fsS https://polls.sent-tech.ca/api/polls/config` returns series `C`.
   - `curl -fsS "https://polls.sent-tech.ca/api/polls/graph?format=engram"` returns valid NetworkX node-link JSON.
   - `curl -sI https://polls.sent-tech.ca/auth/login` returns `302` to `auth.sent-tech.ca`.
6. Pass `POLL_API=https://polls.sent-tech.ca` (or `?api=https://polls.sent-tech.ca`) to the poll frontend, and add `https://polls.sent-tech.ca` to the deck CSP `connect-src`.
