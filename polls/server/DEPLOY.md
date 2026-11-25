# Live Poll Service — Merged into `feedbacks.sent-tech.ca` (`review/remote`)

> **Owner decision (2026-11-25)**: no separate `keynote-polls` deployment, no separate S3 bucket, no new PVC.
> The live poll backend is merged directly into the existing **`keynote-feedbacks`** service (`https://feedbacks.sent-tech.ca`, PVC `keynote-feedbacks-data`, OIDC client `keynote-feedbacks`).

## Where Everything Lives Now

- **Production service & bundle**: `review/remote/dist/server.mjs` (rebuilt via `npm --prefix review run remote:build`).
- **Shared domain library**: `polls/server/src/{analytics.ts, analysis.ts, llm-adapter.ts}` + `polls/server/prompts/analyse.md` + `polls/data/questionnaires.json` are kept here as a shared TypeScript library imported directly by `review/remote/src/` and `polls/analyst/src/cli.ts`.
- **Full deployment, routes, SQLite tables, migration & Secrets guide**: see [`review/REMOTE.md`](../../review/REMOTE.md).
- **Stage-laptop LLM analyst CLI**: see [`polls/analyst/README.md`](../analyst/README.md) (`POLLS_API_URL` defaults to `https://feedbacks.sent-tech.ca`).

## What `stp-apps` Needs to Redeploy

Only the existing `deploy/keynote-feedbacks/` workload needs an update:

1. Replace the bundled ConfigMap file with the rebuilt `review/remote/dist/server.mjs`.
2. Ensure Traefik does not buffer SSE on `feedbacks.sent-tech.ca` (`/api/polls/stream`: `flushInterval: 100ms` or `-1`, no gzip/brotli compression on `/api/polls/stream`).
3. **Zero new PVC, zero new S3 bucket, zero new OIDC client, zero new Secret required** (see [`review/REMOTE.md`](../../review/REMOTE.md) for optional `EMAIL_HMAC_SECRET` / `ADMIN_ANALYSIS_TOKEN` overrides).
