# Online comments & live poll service (`feedbacks.sent-tech.ca`)

Single remote backend of the `/dev/mtl 2026` keynote deck (`https://dev-mtl-keynote-2026.sent-tech.ca`), serving both:
1. **Deck review comments** (signed-in reviewers via `auth.sent-tech.ca`).
2. **Keynote live audience poll** (`/api/polls/*`, merged on 2026-11-25 into the same service, SQLite DB, PVC `keynote-feedbacks-data`, and OIDC client `keynote-feedbacks` — no separate `keynote-polls` pod, no S3 bucket, no new PVC).

## Access policy

- **Comments**:
  - Any account authenticated at `auth.sent-tech.ca` reads the **approved** comments (and its own, whatever their status).
  - Writing (create, reply, edit, delete) requires a session whose e-mail the IdP has verified (`email_verified: true`): no session → `401 unauthenticated`, unverified e-mail → `403 email_unverified`. Signed out, the deck says « Connectez-vous pour commenter » with a sign-in button that comes back to the same slide.
  - **Moderation** (owner decision, 2026-11-27): a new comment is stored `pending` and becomes public once an `ADMIN_EMAILS` account approves it. Its author sees it marked « en attente de validation » (« refusé » once rejected); a text edited by its author after approval goes back to `pending`; what an admin writes is public at once. Admins read everything, with the number to approve and Approuver / Refuser in the comment UI (« À valider »). `COMMENTS_MODERATION=off` publishes at once (default: on).
  - A person edits / deletes their own comments only; everyone signed in may reply, close and reopen a thread.
  - E-mails listed in `ADMIN_EMAILS` (and verified by the IdP) may moderate any comment and manage the live poll.
  - Text editing (`EDIT=1`) stays local: the online build has the comment mode only.
- **Live poll**:
  - Public read: `/api/polls/config`, `/api/polls/results` (cells `< 5` masked, `< 10` per sector, `lowN < 120`, open feedback count masked `< 5`), `/api/polls/analysis`, `/api/polls/graph[?format=engram[&full=1]]`, `/api/polls/stream` (SSE).
  - Participating (`/api/polls/draft`, `/api/polls/submit`): authenticated via `auth.sent-tech.ca` passwordless e-mail magic link (**no WebAuthn/2FA forced**), with IdP-verified e-mail (`email_verified: true`).
  - Admin (`/api/polls/admin/*`): verified e-mail in `ADMIN_EMAILS` (or optional `ADMIN_ANALYSIS_TOKEN` bearer token for stage-laptop `POST /api/polls/admin/analysis`).

## Components

| Piece | Where | Role |
|---|---|---|
| Deck (static) | GitHub Pages, `dev-mtl-keynote-2026.sent-tech.ca` | Loads `review/review.js` + `review/config.js` (`REVIEW_REMOTE=https://feedbacks.sent-tech.ca`); CSP already allows `https://feedbacks.sent-tech.ca` |
| Poll UI | `polls/dist/sondage.html` (`polls/build.mjs`) | Defaults to `POLL_API=https://feedbacks.sent-tech.ca` (overrideable via `POLL_API`, `window.__POLL_API__`, or `?api=`) |
| Feedbacks + Polls service | k8s, `feedbacks.sent-tech.ca` (`review/remote/dist/server.mjs`) | Single Node 22 / Hono bundle: OIDC session, comments router, `/api/polls/*` router, SSE stream, shared SQLite |
| Shared poll domain lib | `polls/server/src/{analytics,analysis,llm-adapter}.ts` | Imported directly by `review/remote/src/` and `polls/analyst/src/cli.ts` (zero code duplication) |
| IdP | `auth.sent-tech.ca` (existing) | Public OIDC client `keynote-feedbacks` (PKCE S256, EdDSA id_tokens, JWKS, magic link, no 2FA required) |
| Stage-laptop analyst | `polls/analyst/run.mjs` | Reads public `/api/polls/results`, calls local h2a gateway, posts to `POST /api/polls/admin/analysis` |

Code: `review/remote/src/` (`app.ts` shared Hono app, `oidc.ts` relying-party glue, `db.ts` SQLite + idempotent migration, `store.ts` `CommentStore`, `polls-store.ts` `SharedSqlitePollStore`, `engram.ts` Engram v2 link filter + layer relations, `polls-router.ts` `/api/polls/*` routes + SSE, `http.ts` `streamListener`, `snapshot.ts`, `server.ts` entry).

## URLs of the service

### Auth & comments

| Route | Auth | Use |
|---|---|---|
| `GET /healthz` | public | Liveness / readiness probe (`{ ok: true, polls: { format, status, submitted } }`) |
| `GET /auth/login?return_to=<url>&login_hint=<email>` | public | Starts OIDC PKCE authorization request (forwards valid `login_hint`, no `acr_values`) |
| `GET /auth/oauth/callback` | public | **redirect_uri**: validates `state`/`iss`/PKCE/id_token, sets `__Host-kc_session`, redirects to `return_to` |
| `GET /auth/logout/done` | public | Post-logout redirect URI; goes back to the deck |
| `GET /api/me` | public | Comments session check: `{ user: { id, label, admin, canWrite } \| null, login }`, plus `pending` (count to approve) for an admin |
| `POST /api/logout` | session + `x-review: 1` | Ends the session, returns IdP `end_session` URL |
| `GET /api/config` | session | Comments client config (`user`, `tenant`, `edit: false`) |
| `GET /api/deck/threads` | session | Every comment thread summary of the deck |
| `/api/artifacts/:id/comments…` | session (`email_verified` on writes) | `@sentropic/comments` router: list, create/reply, edit, delete, close, reopen, assign. A comment that is not public carries `moderation: "pending" \| "rejected"` |
| `GET /api/comments/pending` | admin (`ADMIN_EMAILS`) | `{ items, count }`: every comment awaiting approval, with its `slide` / `view` |
| `POST /api/comments/:id/approve` \| `/reject` | admin + `x-review: 1` | Sets the status; `{ comment, status, pending }` |

### Live poll (`/api/polls/*`)

| Route | Auth | Use |
|---|---|---|
| `GET /api/polls/me` | public | Poll session status (`authenticated`, `emailVerified`, `admin`, `expiresAt`, `hasDraft`, `submitted`, `login`; never returns e-mail or name) |
| `GET /api/polls/config` | public | Single v2 questionnaire, entry scope/depth options, themes (incl. `carriere`), locales, masking rules, status |
| `GET /api/polls/draft` | verified session | Retrieves active 30-min draft (`defaultScope`, `depthMode`, `selectedThemes`, scoped answers) and tracks 30-min return |
| `PUT /api/polls/draft` | verified session + `x-review: 1` | Saves 30-min draft (dedicated write rate limit) and optional `companyName` (isolated table) |
| `POST /api/polls/submit` | verified session + `x-review: 1` | Submits full or explicit `partial: true` subset (idempotent), dual-scope `{ enterprise, personal }`, optional PII-scrubbed `openFeedback` (280 chars max, stored unlinkably) |
| `GET /api/polls/results` | public | Masked aggregates by question × sector × scope (`< 5` masked, `< 10` per sector, `lowN < 120`, `openFeedbackCount` masked `< 5`; raw text & company names never exposed) |
| `GET /api/polls/analysis` | public | Latest validated analysis dossier (LLM or `rules-fallback`, exact figures reinjected) |
| `GET /api/polls/graph` | public | Live two-layer weighted graph (`enterprise` sectors + `personal` layer); **`?format=engram`** writes/serves the filtered NetworkX node-link Engram v2 snapshot from SQLite `polls_engram_snapshots` (significant links only: `lift >= 1.2` OR union of top `k = 8` strongest links per node, `min_cell_size = 5`; `relation = co_answered_enterprise \| co_answered_personal \| co_answered_both`, keeping `scope`, `weight_*`, `lift_*`); add **`&full=1`** for the complete unfiltered graph (internal stats, still `min_cell_size = 5`) |
| `GET /api/polls/stream` | public | Live SSE stream (`event: snapshot`, `{ results, graph, analysis, status, rev }`, 15 s `: ping`, `X-Accel-Buffering: no`) |
| `GET /api/polls/admin/open-answers` | admin (`ADMIN_EMAILS`) | Scrubbed, unlinkable open answers ordered by random UUID (post-event synthesis) |
| `POST /api/polls/admin/open` | admin + `x-review: 1` | Opens poll and broadcasts SSE |
| `POST /api/polls/admin/close` | admin + `x-review: 1` | Closes poll, ensures immediate analysis dossier (`rules-fallback` if no LLM pass yet), writes final Engram snapshot (`is_final = 1`) in SQLite, broadcasts SSE |
| `POST /api/polls/admin/analysis` | admin (`ADMIN_EMAILS`) or optional `ADMIN_ANALYSIS_TOKEN` + `x-review: 1` | Validates stage-laptop LLM output, rejects free numbers / `< 5` metrics, reinjects exact server figures, persists and broadcasts SSE |
| `POST /api/polls/admin/reset` | admin + `x-review: 1` | Clears all `polls_*` data tables (never touches `comments`, `users`, or `sessions`) |
| `POST /api/polls/admin/purge` | admin + `x-review: 1` | Post-event purge of salted e-mail HMACs from `polls_*` tables (preserves anonymous `polls_submissions` and comments; optional `includeCompanies` and `includeOpenAnswers`) |

## Sign-in, Cookie, CORS & Rate Limits

- Same OIDC public client (`keynote-feedbacks`, PKCE S256, `require_tenant=false`, redirect URIs `https://feedbacks.sent-tech.ca/auth/oauth/callback` and `https://feedbacks.sent-tech.ca/auth/logout/done`).
- Session cookie `__Host-kc_session`: `HttpOnly; Secure; SameSite=Lax; Path=/`, host-only, 7 days (`SESSION_TTL_HOURS=168`). Poll drafts expire independently after 30 minutes (`POLL_DRAFT_TTL_MINUTES=30`).
- Origin & CSRF guards apply to every `/api/*` route (including `/api/polls/*`):
  - Any request with an `Origin` outside `SITE_ORIGINS` is refused (`403`).
  - CORS answers that allowlist (`Access-Control-Allow-Credentials: true`, methods `GET, POST, PUT, PATCH, DELETE`, headers `content-type, x-review, authorization`).
  - Every non-GET/HEAD request must carry `x-review: 1`.
  - Request body limit: 32 KiB.
- **Dedicated rate limits** (isolated per-user buckets, safe behind conference Wi-Fi NAT):
  - Comments writes: `WRITES_PER_MINUTE` (default `30` / min / user).
  - Poll drafts & submissions: `POLL_WRITES_PER_MINUTE` (default `60` / min / user). Exhausting one bucket never affects the other.
- Deck CSP (`tools/harden-site.mjs`): unchanged — `https://feedbacks.sent-tech.ca` is already allowed in `connect-src`.

## Storage & Idempotent Startup Migration

One SQLite file (`node:sqlite`, zero native build), `DATA_DIR/comments.db`, WAL mode, on the existing 1 GiB `ReadWriteOnce` PVC (`keynote-feedbacks-data`), single replica (`Recreate`).

On startup, `openDb()` runs an **idempotent** migration (`CREATE TABLE IF NOT EXISTS` / `CREATE INDEX IF NOT EXISTS`) that leaves existing tables untouched and adds all `polls_*` tables:

| Table | Purpose |
|---|---|
| `comments`, `users`, `sessions`, `auth_tx`, `meta` | Comments & OIDC tables. `comments.status` (`pending` / `approved` / `rejected`) is added at startup by `ensureCommentsModeration()` (`ALTER TABLE … ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'`, only when missing, plus index `comments_status`): rows written before the moderation are `approved`, nothing public is hidden. No manual step; a rollback to the previous bundle still runs (it ignores the column), comments then written take the default `approved` |
| `polls_meta` | Active poll format (`v2`), status (`open`/`closed`), write rev, validated `analysis_json`, auto-persisted `email_hmac_secret` |
| `polls_enrollments` | Salted e-mail HMACs + 30-min return funnel tracking (purged after event) |
| `polls_drafts` | Active 30-min participant drafts (purged on submit, expiry, or admin purge) |
| `polls_draft_company_names` | Optional company name while drafting (isolated table) |
| `polls_submission_keys` | Idempotent dedup (`email_hmac -> submission_id`, purged after event) |
| `polls_submissions` | Anonymous poll responses (no e-mail, no company name, no open text) |
| `polls_company_names` | Optional company name per submission (never exposed by any public API, LLM payload, or Engram export) |
| `polls_open_feedback` | PII-scrubbed open answers (**no `email_hmac`, no `submission_id`**, ordered by random UUID) |
| `polls_engram_snapshots` | Persisted filtered Engram v2 NetworkX node-link JSON snapshots (`rev`, `is_final`, `created_at`, `graph_json`, `lift >= 1.2` or top `k = 8` per node, `relation = co_answered_<scope>`) — replaces S3 graph uploads and served via `GET /api/polls/graph?format=engram` (use `&full=1` for complete graph) |

## Environment Variables & Secrets (No New Secret Required)

All existing `keynote-feedbacks` env vars stay identical (`PUBLIC_URL`, `SITE_URL`, `SITE_ORIGINS`, `OIDC_ISSUER`, `OIDC_CLIENT_ID`, `DATA_DIR`, `ADMIN_EMAILS`, `WRITES_PER_MINUTE`, etc.). Optional poll additions:

| Variable | Required | Default | Notes |
|---|---|---|---|
| `COMMENTS_MODERATION` | no | on | `off` publishes comments without approval. Moderators are the verified e-mails of `ADMIN_EMAILS` (k8s Secret only, never in a manifest) |
| `POLL_FORMAT` | no | `v2` | Active questionnaire id |
| `POLL_DRAFT_TTL_MINUTES` | no | `30` | Draft & return window in minutes |
| `POLL_WRITES_PER_MINUTE` | no | `60` | Dedicated per-user poll write rate limit |
| `EMAIL_HMAC_SECRET` | **no** | auto-persisted in `polls_meta` | Priority: (1) `EMAIL_HMAC_SECRET` env var if set; (2) HMAC-derived from `OIDC_CLIENT_SECRET` if set; (3) 32-byte random hex key auto-generated once and stored in `polls_meta` on PVC `keynote-feedbacks-data`. **No new k8s Secret required.** |
| `ADMIN_ANALYSIS_TOKEN` | **no** | unset | Optional bearer token for stage laptop `POST /api/polls/admin/analysis`. When unset, the stage laptop authenticates using an admin OIDC session cookie (`POLLS_ADMIN_COOKIE`) for an account in `ADMIN_EMAILS`. **No new k8s Secret required.** |
| `LLM_MESH_URL`, `LLM_MODEL`, `LLM_FALLBACK_MODEL`, `LLM_TIMEOUT_SECONDS` | no | unset | Optional in-process LLM gateway (left unset on Friday; stage laptop runs `polls/analyst/run.mjs`) |

Optional S3 DB snapshots (`S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`) remain off by default on the PVC.

## Deployment Target (`stp-apps`)

Same workload `deploy/keynote-feedbacks/` in `rhanka/sentropic-apps` (namespace `sentropic`, stock `node:22.22.1-alpine3.23`, single replica, existing PVC `keynote-feedbacks-data`, existing OIDC client `keynote-feedbacks`):

1. Copy rebuilt `review/remote/dist/server.mjs` into `deploy/keynote-feedbacks/` and apply with `kubectl apply --server-side -k deploy/keynote-feedbacks`.
2. **Traefik SSE check** on `feedbacks.sent-tech.ca`: ensure `responseForwarding.flushInterval: 100ms` (or `-1`) and no gzip/brotli compression middleware on `/api/polls/stream` so SSE frames flush immediately.
3. Verify:
   - `curl -fsS https://feedbacks.sent-tech.ca/healthz` -> `{"ok":true,"polls":{"format":"v2","status":"open","submitted":0}}`
   - `curl -fsS https://feedbacks.sent-tech.ca/api/polls/config` -> `format.id: "v2"`
   - `curl -fsS "https://feedbacks.sent-tech.ca/api/polls/graph?format=engram"` -> valid filtered NetworkX node-link Engram v2 JSON (`relation = co_answered_<scope>`, `lift >= 1.2` or top `k = 8` per node; add `&full=1` for complete export)
   - Existing comments remain readable/writable with zero migration step.

## Build, tests

```bash
npm --prefix review ci --ignore-scripts          # once
npm --prefix review run remote:test              # comments + polls + 800-user shared DB load test
npm --prefix review run remote:build             # review/remote/dist/server.mjs (+ sync-server.mjs)
node polls/build.mjs                             # polls/dist/sondage.html (default POLL_API=https://feedbacks.sent-tech.ca)
npm --prefix polls run server:build              # polls/server/dist/poll-analyst.mjs (stage-laptop CLI)
REVIEW_REMOTE=https://feedbacks.sent-tech.ca npm run build
PLAYWRIGHT_CORE=<playwright-core> node review/remote/build.mjs --e2e --site site
```

## Known limits

- The pod must reach `https://auth.sent-tech.ca` (discovery, token endpoint, JWKS).
- A session lives 7 days and is not refreshed against the IdP in between; poll drafts expire strictly after 30 minutes regardless of session lifetime.
- Single replica (`Recreate`) is mandatory because SQLite WAL writer and SSE subscriber fan-out live in the pod.
- Names shown next to comments come from the IdP `name` claim; poll endpoints never return e-mails, names, or company names.
