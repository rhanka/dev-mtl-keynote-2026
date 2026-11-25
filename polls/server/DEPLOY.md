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
| `POLL_FORMAT` | no | `v2` | Active questionnaire id (`v2`, single multi-orientation questionnaire with career section) |
| `DATA_DIR` | no | `./data` | Mount `emptyDir` at `/data` and set `DATA_DIR=/data` |
| `SESSION_TTL_MINUTES` | no | `30` | Participant session & draft window (30 minutes) |
| `ADMIN_SESSION_TTL_HOURS` | no | `12` | Admin session lifetime |
| `WRITES_PER_MINUTE` | no | `60` | Per-session write rate limit (not per-IP, safe behind conference Wi-Fi NAT) |
| `SNAPSHOT_SECONDS` | no | `10` | S3 SQLite + Engram graph snapshot cadence |
| `S3_ENDPOINT` | for S3 | unset | S3-compatible endpoint URL (e.g. `https://s3.<region>.example`) |
| `S3_REGION` | for S3 | `us-east-1` | S3 signing region |
| `S3_BUCKET` | for S3 | unset | Target bucket name |
| `S3_PREFIX` | no | `keynote-polls` | Object key prefix inside the bucket |
| `ADMIN_ANALYSIS_TOKEN` | for stage analyst | unset | Short admin token (from Secret `keynote-polls-analysis`) for `POST /api/polls/admin/analysis` |
| `LLM_MESH_URL` | optional (unset in pod for Friday) | unset | Optional in-process gateway URL; left unset on Friday pod because `polls/analyst/` runs on the stage laptop against `http://127.0.0.1:3002` |
| `LLM_API_STYLE` | no | `openai` | `openai` (`/v1/chat/completions`) or `anthropic` (`/v1/messages`) |
| `LLM_MODEL` | no | `gemini-4-hydrogen-high` | Primary model (Muse quota exhausted until Nov 30) |
| `LLM_FALLBACK_MODEL` | no | `muse-ember-1.0` | Fallback model if primary fails |
| `LLM_TIMEOUT_SECONDS` | no | `60` | Max LLM wait time before falling back to last valid pass or rule-based dossier |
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
4. **`keynote-polls-analysis`** (required for stage-laptop LLM analysis push)
   - Key `ADMIN_ANALYSIS_TOKEN`: 32+ byte random hex string used by `polls/analyst/` to authenticate `POST /api/polls/admin/analysis` via `Authorization: Bearer <token>`.

Create out-of-git on the cluster before rollout:

```bash
kubectl -n sentropic create secret generic keynote-polls-admin \
  --from-literal=ADMIN_EMAILS='<verified-admin-email>'

kubectl -n sentropic create secret generic keynote-polls-hmac \
  --from-literal=EMAIL_HMAC_SECRET="$(openssl rand -hex 32)"

kubectl -n sentropic create secret generic keynote-polls-s3 \
  --from-literal=S3_ACCESS_KEY='<s3-access-key>' \
  --from-literal=S3_SECRET_KEY='<s3-secret-key>'

kubectl -n sentropic create secret generic keynote-polls-analysis \
  --from-literal=ADMIN_ANALYSIS_TOKEN="$(openssl rand -hex 32)"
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
| `GET /api/polls/config` | public | Single v2 questionnaire (`v2` + career section), entry scope/depth options, themes, locales, rules, questions |
| `GET /api/polls/draft` | session | Retrieves active 30-min draft (`defaultScope`, `depthMode`, `selectedThemes`, scoped answers) for resumption |
| `PUT /api/polls/draft` | session + `x-review: 1` | Saves 30-min draft (`defaultScope`, `depthMode`, `selectedThemes`, per-question `{ enterprise, personal }` answers, optional `companyName` in separate table) |
| `POST /api/polls/submit` | session + `x-review: 1` | Submits full or explicit `partial: true` subset (idempotent), with per-question scope / dual answers and optional PII-scrubbed `openFeedback` (280 chars max, stored unlinkably) |
| `GET /api/polls/results` | public | Masked aggregates by question × sector × scope (`enterprise`/`personal`), `< 5` masked, `< 10` per sector, whole-room `< 120`, and `openFeedbackCount` only (masked `< 5`; raw text never exposed) |
| `GET /api/polls/analysis` | public | Latest validated analysis dossier (LLM or rule-based fallback, figures reinjected, covering scope gap and career section) |
| `GET /api/polls/graph` | public | Live two-layer weighted graph (`enterprise` sectors + `personal` layer); `?format=engram` returns NetworkX node-link Engram v2 JSON (8 communities, link `scope` attribute, zero company names or open text) |
| `GET /api/polls/stream` | public | Live SSE stream of `{ results, graph, analysis, status, rev }` + 15 s ping |
| `GET /api/polls/admin/open-answers` | admin | Admin-only read of PII-scrubbed, unlinkable open answers (no email HMAC, no submission ID, ordered by random UUID) for post-event owner synthesis |
| `POST /api/polls/admin/open` | admin + `x-review: 1` | Opens poll |
| `POST /api/polls/admin/close` | admin + `x-review: 1` | Closes poll, ensures immediate fallback dossier if needed, and triggers S3 + final `graph.json` export |
| `POST /api/polls/admin/analysis` | admin or `ADMIN_ANALYSIS_TOKEN` + `x-review: 1` | Validates stage-laptop LLM output, reinjects exact figures from server aggregates, persists and broadcasts over SSE |
| `POST /api/polls/admin/reset` | admin + `x-review: 1` | Clears data for the active `v2` questionnaire |
| `POST /api/polls/admin/purge` | admin + `x-review: 1` | Post-event purge of all salted e-mail HMACs (preserves anonymous results; optional `includeCompanies` and `includeOpenAnswers`) |

## LLM Analysis (Friday Stage-Laptop Fallback & Future `cluster-mesh` Extension)

### Why Stage Laptop for Friday (2026-11-27)

Pod-level enrolled service seats are not yet available in `@sentropic/cluster-mesh` (application gateway access is still in status `proposed`, feature flag disabled; only personal seats exist today). Therefore, for Friday's keynote:

1. The Kubernetes pod (`polls.sent-tech.ca`) stays self-contained and exposes public anonymous aggregates (`GET /api/polls/results`, cells `< 5` removed, zero PII, zero company names).
2. The stage laptop runs `polls/analyst/run.mjs` (`polls/server/dist/poll-analyst.mjs`), which:
   - polls `GET https://polls.sent-tech.ca/api/polls/results`,
   - runs one analysis pass every 60 s after 100 responses (keeping the last valid pass as backup) and immediately on poll close,
   - calls the local h2a gateway on `http://127.0.0.1:3002` (queries `GET /v1/models` when reachable to resolve exact model IDs; supports OpenAI `/v1/chat/completions` with `Authorization: Bearer` or Anthropic `/v1/messages` with `x-api-key`, token read from env `LLM_MESH_TOKEN` / `H2A_GATEWAY_TOKEN` and never logged),
   - sends the model output to `POST https://polls.sent-tech.ca/api/polls/admin/analysis` authenticated with `ADMIN_ANALYSIS_TOKEN` (from Secret `keynote-polls-analysis`) or an admin OIDC session cookie.
3. The server validates the strict JSON schema (`polls/server/prompts/analyse.md`, ~80% ASD-STE100 clarity rules), rejects any free number or uncatalogued/`< 5` metric, reinjects exact figures from its own live aggregates, persists the dossier in SQLite, and broadcasts it over SSE to the room view. On timeout (60 s) or out-of-template output, it falls back cleanly to the last valid LLM pass or the deterministic rule-based dossier (`rules-fallback`).

### Model Choice & Estimated Cost

- **Default model**: `gemini-4-hydrogen-high` (Muse, including Ember, has its quota exhausted until Nov 30).
- **Fallback / option**: `muse-ember-1.0`.
- **Token budget per pass**: ~1 800–2 200 input tokens (prompt + anonymous aggregate catalog) and ~600–800 output tokens (bilingual FR/EN JSON dossier).
- **Estimated cost**: ~\$0.005–\$0.015 USD per pass depending on gateway tier; a full 10-minute keynote poll (~6–10 passes including final close) stays well under **\$0.15 USD total**.

### Future Extension Point (`@sentropic/cluster-mesh` Service Seat)

`polls/server/src/llm-adapter.ts` already defines the `LlmAdapter` interface and a `createClusterMeshSeatAdapter` extension point. Once pod service seats leave `proposed` status in `@sentropic/cluster-mesh`, open questions to confirm before wiring it in-pod:

1. Exact enrolled service-seat enrollment API & credential mount (k8s Secret name/key for seat certificate or token).
2. Exact `@sentropic/cluster-mesh` npm package version and client method signature for routing `llm-mesh` completions + `GET /v1/models`.
3. NetworkPolicy egress target inside the `sentropic` namespace for the mesh gateway endpoint.

## Privacy & Post-Event Purge

- Participant e-mails are never stored in plaintext, never returned by any endpoint, and never written to logs.
- Only salted HMAC-SHA256 digests (`EMAIL_HMAC_SECRET`) are stored in dedicated tables (`enrollments`, `drafts`, `sessions`, `submission_keys`), separated from anonymous `submissions`.
- Optional `company_name` is stored in a separate `company_names` table and is never returned by any public API, LLM payload, or Engram graph export.
- Optional `open_feedback` (280 chars max) is PII-scrubbed synchronously (emails, URLs, phone numbers, `@handles`, and optional `company_name`) and stored in `open_feedback_entries` **without `email_hmac` or `submission_id`**. Public endpoints expose only the aggregate count (`openFeedbackCount`, masked if `< 5`); scrubbed text is accessible exclusively to verified admins via `GET /api/polls/admin/open-answers`.
- After the event, call `POST /api/polls/admin/purge` (pass `{"includeCompanies": true, "includeOpenAnswers": true}` once post-event synthesis is done) and let the next S3 snapshot overwrite `latest.db`.

## Rollout Checklist

1. Create DNS `A` record `polls.sent-tech.ca` -> Traefik LoadBalancer IP.
2. Register public OIDC client `keynote-polls` with the two exact redirect URIs above (no WebAuthn required).
3. Create Secrets `keynote-polls-admin`, `keynote-polls-hmac`, and `keynote-polls-s3` in namespace `sentropic`.
4. Copy `polls/server/dist/poll-server.mjs` into the `sentropic-apps` deploy folder and apply with `kubectl apply --server-side -k`.
5. Verify:
   - `curl -fsS https://polls.sent-tech.ca/healthz` returns `{"ok":true,"storage":"sqlite+s3",...}`.
   - `curl -fsS https://polls.sent-tech.ca/api/polls/config` returns `format.id: "v2"` with themes including `carriere`.
   - `curl -fsS "https://polls.sent-tech.ca/api/polls/graph?format=engram"` returns valid two-layer NetworkX node-link Engram v2 JSON.
   - `curl -sI https://polls.sent-tech.ca/auth/login` returns `302` to `auth.sent-tech.ca`.
6. Pass `POLL_API=https://polls.sent-tech.ca` (or `?api=https://polls.sent-tech.ca`) to the poll frontend, and add `https://polls.sent-tech.ca` to the deck CSP `connect-src`.
