# Online comments of the deck (step 2)

Comments on the public deck (`https://dev-mtl-keynote-2026.sent-tech.ca`), for people signed in with the existing
SSO `auth.sent-tech.ca`. Status on 2026-11-23: service and client implemented and tested here; **nothing is deployed
and the public site is unchanged** (build flag off). What remains is listed under "Going live".

## Access policy (assumption, to confirm)

- Any account authenticated at `auth.sent-tech.ca` reads and writes comments.
- Anonymous visitors see nothing: no comment is fetched, the header icon only offers « Se connecter pour commenter ».
- A person edits / deletes their own comments only; everyone signed in may reply, close and reopen a thread.
  E-mails listed in `ADMIN_EMAILS` (and verified by the IdP) may edit / delete any comment. Empty by default.
- Text editing (`EDIT=1`) stays local: the online build has the comment mode only.

## Components

| Piece | Where | Role |
|---|---|---|
| Deck (static) | GitHub Pages, `dev-mtl-keynote-2026.sent-tech.ca` | Loads `review/review.js` + `review/config.js` only when built with `REVIEW_REMOTE` |
| Comments service | k8s, `feedbacks.sent-tech.ca` | Node/TS (Hono): sign-in glue, session, comment routes, SQLite |
| IdP | `auth.sent-tech.ca` (existing) | OIDC authorization_code + PKCE, EdDSA id_tokens, JWKS |
| Snapshots | S3-compatible bucket (optional) | Copy of the SQLite file, when the comments changed |

Code: `review/remote/` (`src/app.ts` routes, `src/oidc.ts` relying-party glue, `src/store.ts` `CommentStore` over
SQLite, `src/snapshot.ts`, `src/server.ts` entry). The comment routes are the artifact router of
`@sentropic/comments@0.3.3` (`createArtifactCommentsRouter`), the same one the local server mounts; only the store
(SQLite instead of JSON files) and the two ports (tenant, authz) differ. Tenant `sent-tech`, workspace
`dev-mtl-keynote-2026`, artifact id `<slide>:<view>`: several decks could share the service later.

## URLs of the service

| Route | Use |
|---|---|
| `GET /auth/login?return_to=<deck URL>` | Top-level navigation: starts the authorization request, redirects to the IdP |
| `GET /auth/oauth/callback` | **redirect_uri**. Checks `state` (and `iss`), exchanges the code, verifies the id_token, sets the session cookie, goes back to `return_to` |
| `GET /auth/logout/done` | Where the IdP sends the browser after sign-out (registered as a second redirect URI); goes back to the deck |
| `GET /api/me` | `{ user: { id, label, admin } \| null }` — the one call an anonymous visitor's page makes |
| `POST /api/logout` | Ends the session, returns the IdP `end_session` URL the page then navigates to |
| `GET /api/deck/threads` | Every thread of the deck (list of the comment mode, badge of the icon) |
| `/api/artifacts/:id/comments…` | Package router: list, create / reply, edit, delete, close, reopen, assign |
| `GET /healthz` | Probes |

## Sign-in (sentropic `apps/auth-idp/RP_SESSION_GLUE.md`)

1. `/auth/login` creates `state`, `nonce` and a PKCE verifier, keeps them server-side (table `auth_tx`, 10 minutes,
   single use) under a random id held by the short-lived cookie `__Host-kc_tx`, and redirects to the IdP.
2. The callback checks `state` (constant-time) and the `iss` parameter, exchanges the code with the verifier, then
   verifies the id_token against the IdP JWKS (`jose`): signature (EdDSA), `iss`, `aud` = client id, `exp`, `nonce`.
3. It stores the person (`sub`, name, e-mail) and an opaque random session token (only its SHA-256 is stored), and
   sets the session cookie. The id_token is not kept.
4. Sign-out deletes the session, clears the cookie, then goes through the IdP `end_session_endpoint`.

The OIDC client is **public** (`token_endpoint_auth_method: none`, PKCE is the proof): the service holds no client
secret and no signing key. `OIDC_CLIENT_SECRET` exists only as an option for a confidential registration.

## Cookie and CORS model

- Deck and service are two origins of the same site (`sent-tech.ca`). The session cookie is
  `__Host-kc_session`: `HttpOnly; Secure; SameSite=Lax; Path=/`, host-only (no `Domain`), 7 days. The page never
  reads it; its calls use `fetch(url, { credentials: 'include' })`.
- Every sibling subdomain of `sent-tech.ca` is "same-site", so SameSite alone does not protect the API. Therefore:
  any `/api` request carrying an `Origin` outside `SITE_ORIGINS` is refused (403), CORS answers only that allowlist
  (`Access-Control-Allow-Origin: <that origin>`, `Allow-Credentials: true`, never `*`), and every write must carry the
  header `x-review: 1`, which a foreign page cannot send without passing the preflight.
- `return_to` is honoured only for an allowed origin; otherwise the deck's home URL is used.
- Limits: 32 KiB per request body, 30 writes per person and per minute (`WRITES_PER_MINUTE`).
- The deck's CSP (`tools/harden-site.mjs`) gains `connect-src https://feedbacks.sent-tech.ca` only when built with the flag.

## Storage

One SQLite file (`node:sqlite`, no native build), `DATA_DIR/comments.db`, WAL mode, tables `comments` (the
contract's `Comment` as JSON plus the filtered columns), `users`, `sessions`, `auth_tx`, `meta`. On k8s: a 1Gi
`ReadWriteOnce` volume, one replica, `Recreate` strategy.

Snapshots (only when `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` are all set): every
`SNAPSHOT_MINUTES` (15) and at shutdown, if a comment changed, `VACUUM INTO` writes a consistent copy that is PUT to
`s3://<bucket>/<S3_PREFIX>/latest.db` and `…/<UTC day>.db`. The upload is a SigV4 PUT written with `node:crypto`
(checked against the AWS documentation example): no SDK, no extra binary or image. Restore, with the pod scaled to 0:
`s5cmd --endpoint-url $S3_ENDPOINT cp s3://<bucket>/keynote-feedbacks/latest.db ./comments.db`, then copy the file
onto the volume as `/data/comments.db` (remove `comments.db-wal` / `-shm` if present).

Credentials for the bucket are a k8s Secret `keynote-feedbacks-s3` (optional; without it the service runs without
snapshots). Who mints them, the rotation cycle and where they are recorded follow the owner's rule for backups
(tenant-operated, documented in `.env`): **not decided here**.

Not SQLite-on-S3 / DuckDB as the live store: a comment write must be durable at once and concurrent-safe, which a
local file on a volume gives for free; S3 is the copy. A DuckDB reader over the snapshot object is possible later
(`ATTACH 's3://…/latest.db' (TYPE sqlite)`), nothing here depends on it.

## Deployment target

Same pattern as `pages.sent-tech.ca` in `rhanka/sentropic-apps` (`deploy/pages-static/`): namespace `sentropic` of
the poc-k8s cluster, Traefik ingress, cert-manager `letsencrypt-prod`, **stock image pinned by digest, no custom
image**: `node:22.22.1-alpine3.23` runs ONE bundled file (`review/remote/dist/server.mjs`, 0.5 MB, hono + jose +
zod + the comments package inside) mounted from a generated ConfigMap. Manifests: `deploy/keynote-feedbacks/` in
`rhanka/sentropic-apps` (kustomize; `kubectl apply --server-side -k`). Requests 20m CPU / 64Mi, limits 200m / 192Mi,
one more PVC in the tenant quota (3 allowed).

The OIDC client is not a code change in `rhanka/sentropic`: production clients are registered with the existing
env-driven script (`api/src/scripts/oauth-register-client.ts`) through `make oauth-register-client-job`; the dev seed
(`oauth-client-seed.ts`) only carries localhost clients. The env file for this client is
`deploy/keynote-feedbacks/oauth-client.env.example` (no secret in it).

## Going live (owner, or the k8s session, in this order)

1. **DNS**: `A feedbacks.sent-tech.ca` → the Traefik LoadBalancer IP (where `auth.sent-tech.ca` points).
2. **OIDC client** (prod IdP database): `make oauth-register-client-job SECRET_FILE=<0600 copy of oauth-client.env.example> ENV=<env>`
   in `~/src/sentropic`. Client `keynote-feedbacks`, public + PKCE, `require_tenant=false`, redirect URIs exactly
   `https://feedbacks.sent-tech.ca/auth/oauth/callback` and `https://feedbacks.sent-tech.ca/auth/logout/done`.
3. **Deploy**: review and merge the `sentropic-apps` PR, then `kubectl apply --server-side -k deploy/keynote-feedbacks`.
   Check `curl https://feedbacks.sent-tech.ca/healthz` and that `/auth/login` redirects to the IdP.
4. Optional: Secret `keynote-feedbacks-s3` for the snapshots; `ADMIN_EMAILS` in the ConfigMap.
5. **Turn the flag on**: in `.github/workflows/pages.yml`, `REVIEW_REMOTE: ''` → `REVIEW_REMOTE: 'https://feedbacks.sent-tech.ca'`.
   The next Pages build installs `review/` dependencies, bundles the review UI into `site/review/` and checks the deck.

If the host name changes, change it in four places: the ConfigMap (`PUBLIC_URL`) and Ingress, the two redirect URIs,
and the flag.

## Build, tests

```
npm --prefix review ci --ignore-scripts          # once
npm --prefix review run remote:test              # 21 tests: store contract, sign-in against a fake IdP, guards, SigV4
npm --prefix review run remote:build             # review/remote/dist/server.mjs (copy it to sentropic-apps/deploy/keynote-feedbacks/)
REVIEW_REMOTE=https://feedbacks.sent-tech.ca npm run build     # a site with the online comments
PLAYWRIGHT_CORE=<playwright-core> node review/remote/build.mjs --e2e --site site   # browser check: fake IdP + service + that site
```

The sources are TypeScript; `esbuild` (already a dependency of `review/`) bundles them, tests included. There is no
`tsc` type check in this module yet.

The local flow is unchanged: `npm run local` → `http://127.0.0.1:8790/`, comments in `review/comments/<slide>.json`.

## Known limits

- The pod must reach `https://auth.sent-tech.ca` (discovery, token endpoint, JWKS) through its public address; not
  verified from inside the cluster.
- A session lives 7 days and is not refreshed against the IdP in between (no silent renew); an account disabled at
  the IdP keeps commenting until its session ends or the row is deleted from `sessions`.
- The header icon's count and the thread list do not update live: they refresh when the comment mode loads a view.
- Names shown next to comments come from the IdP `name` claim (else the local part of the e-mail); every signed-in
  person sees them.
