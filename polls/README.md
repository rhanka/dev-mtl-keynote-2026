# Sondage /dev/mtl 2026 — Questionnaire & simulation (100 % Design System)

Application Svelte 5 bâtie exclusivement avec les composants de `@sentropic/design-system-svelte` (`0.45.0`) pour présenter et simuler le questionnaire unique à orientation multiple (`v2`, tronc de 8 questions `~2 min` + 6 thèmes d’approfondissement dont « Carrière & rôle » jusqu’à 39 questions `6–8 min`, contexte Entreprise / Perso / Les deux, question ouverte facultative et graphe deux couches) en français et en anglais.

## Build

Le script `build.mjs` produit un fichier HTML autonome unique : `polls/dist/sondage.html` (JS et CSS inline, aucun appel réseau requis, `localStorage` protégé par `try/catch`, publiable directement comme artefact).

```bash
node polls/build.mjs
```

### Dépendances

Les versions dans `polls/package.json` sont épinglées à l'identique de `review/package.json`. Par défaut, `build.mjs` réutilise `review/node_modules` si `polls/node_modules` n'est pas installé, ce qui évite de dupliquer les paquets sur disque. Pour installer localement dans `polls/` :

```bash
npm --prefix polls ci --ignore-scripts
```

## Brancher le thème `devmtl`

Par défaut, l'application utilise le thème clair officiel `@sentropic/design-system-themes/css/sent-tech.css` (`data-st-theme="sent-tech"`).

Dès que le thème `devmtl` est livré par l'équipe design system, deux options sans toucher aux composants :

1. **Remplacer le fichier d'attente** `polls/src/themes/devmtl.css` par la feuille CSS compilée du thème (`[data-st-theme="devmtl"] { ... }`), puis lancer :
   ```bash
   POLL_THEME=devmtl node polls/build.mjs
   ```
2. **Ou pointer un fichier externe au build** :
   ```bash
   POLL_THEME=devmtl DEVMTL_THEME_CSS=/chemin/vers/devmtl.css node polls/build.mjs
   ```

Au runtime, l'attribut `data-st-theme` sur le nœud racine peut aussi être surchargé via `window.__POLL_THEME__` ou `?theme=devmtl`.

## A/B de la page participant (design system 0.49.0)

Deux variantes de la même application (`polls/src`), même backend, même contrat `/api/polls/*` :

| Variante | URL | Dépendances |
|---|---|---|
| **A** (défaut) | `https://dev-mtl-keynote-2026.sent-tech.ca/sondage/` | `review/node_modules` (`@sentropic/design-system-svelte` 0.46.1) |
| **B** | `https://dev-mtl-keynote-2026.sent-tech.ca/sondage/b/` | `polls/variant-b/` : `@sentropic/design-system-svelte` **0.49.0** exact, intégrité dans `polls/variant-b/package-lock.json` |

Les deux pages sont toujours construites et publiées (`tools/build-site.mjs`). **Un seul interrupteur** choisit la page que
visent les QR (slide titre, QR de coin et grand QR de l'écran, lien « pas encore répondu » de la page des résultats) :

```js
// deck/deck-data.js
poll: { variant: 'a' },   // 'b' = /sondage/b/ ; retour arrière = remettre 'a'
```

Bascule ou retour arrière = cette ligne + `npm run build` + déploiement (aucun slide à reconstruire : le slide titre embarque
les deux QR et lit le choix du deck). Le QR du slide des résultats vise `/sondage/resultats/` dans les deux cas.
Réinstaller B : `npm --prefix polls/variant-b ci --ignore-scripts --legacy-peer-deps` (fait par le build si absent).
Essai local de B : `POLL_SIM_PAGE=site/sondage/b/index.html node tools/poll-sim/run.mjs --dry …`.

## Mode « live » et backend mutualisé (`review/remote`, `https://feedbacks.sent-tech.ca`)

Le backend du sondage est fusionné dans le service `keynote-feedbacks` existant (`review/remote`, même base SQLite sur le PVC `keynote-feedbacks-data`, même client OIDC `keynote-feedbacks`, zéro bucket S3, zéro nouveau PVC).

Par défaut au build (`node polls/build.mjs`), l'origine API est `https://feedbacks.sent-tech.ca` :

- au build : `POLL_API=https://feedbacks.sent-tech.ca node polls/build.mjs` (ou `POLL_API=''` pour une page 100 % simulation hors ligne) ;
- au runtime : ouvrir avec `?api=https://feedbacks.sent-tech.ca` ou définir `window.__POLL_API__`.

Une bascule `En direct` / `Simulation` apparaît dans l'en-tête dès qu'une origine API est configurée.

### Build et tests du backend

```bash
npm --prefix review run remote:build  # produit review/remote/dist/server.mjs (commentaires + /api/polls/*)
npm --prefix review run remote:test   # tests node:test (commentaires + sondage + charge 800)
npm --prefix polls run analyst        # script laptop de scène (agrégats -> passerelle h2a locale -> vue salle)
```

`polls/server/src/` reste dans le dépôt comme bibliothèque partagée importée par `review/remote/src/` et `polls/analyst/src/cli.ts`. Voir [review/REMOTE.md](../review/REMOTE.md), [polls/server/DEPLOY.md](server/DEPLOY.md) et [polls/analyst/README.md](analyst/README.md).

## Keynote runs: rehearsal / live mode, backups, simulation, pre-rendered slide (2026-11-27)

Shared logic lives in `polls/server/src/ops.ts` (tests: `polls/server/test/ops.test.ts`), wired into `review/remote`
(the only deployed backend, `keynote-feedbacks`): routes in `polls-router.ts`, store methods in `polls-store.ts`, idempotent
`simulated` column migration in `db.ts`, env wiring in `server.ts`, tests `review/remote/test/polls-ops.test.ts`
(`npm --prefix review run remote:test`, bundle `npm --prefix review run remote:build`).

- **Mode** `GET|POST /api/polls/admin/mode` `{ mode: "rehearsal" | "live", force? }`, persisted in `polls_meta`, default
  `rehearsal`. Switching to `live` writes a backup then purges the results once (the « freeze » before the real run).
  In `live`, `reset`, `purge`, `simulate` and `inject` answer `409 live_mode` unless the body carries `"force": true`;
  leaving `live` also needs `force`.
- **Backups**: every `reset`, `purge` and switch to `live` first writes `DATA_DIR/backups/<id>.json` (anonymous answers
  with the `simulated` flag, scrubbed open answers, analysis; no e-mail HMAC, no company name), copied to
  `s3://$S3_BUCKET/$S3_PREFIX/poll-backups/<id>.json` when the existing `S3_*` variables are set. If the file cannot be
  written, nothing is purged (`500 backup_failed`). `GET /api/polls/admin/backups`, `GET /api/polls/admin/backups/<id>`.
- **Simulation** `POST /api/polls/admin/simulate` `{ count = 147, durationSec = 240, seed = 20261127 }` (rehearsal only),
  `GET /api/polls/admin/simulate`, `POST /api/polls/admin/simulate/stop`; synthetic participants come from the
  calibrated generator of `polls/src/sim-engine.js`, are validated against the questionnaire, flagged `simulated = 1`
  and never get an e-mail. `POST /api/polls/admin/reset { "simulatedOnly": true }` removes them only.
- **Injector** `POST /api/polls/admin/inject` `{ index, seed?, runId?, step?: "arrive" | "submit" }` (one participant per
  call, the external load tool drives the timing) or with supplied `answers`.
- **Slide** `GET /api/polls/analysis/slide` (public, cached, `ETag`): 3 to 5 headline facts with numbers, counts,
  `llm` / `badge` « sans LLM ». The last valid LLM wording (stage analyst push, `polls/analyst/`, or in-process adapter)
  is re-rendered on the current aggregates; otherwise the deterministic rules of `analysis.ts`. On demand:
  `POST /api/polls/admin/analysis/slide { llm?: boolean }`.
- **Report by e-mail** (results page `site/sondage/resultats/`, source `polls/resultats.html`, the QR of the results slide):
  `POST /api/polls/report/subscribe { email, lang?, consent: true }` and `POST /api/polls/report/unsubscribe { email }` (public,
  burst-limited, idempotent); `GET /api/polls/admin/report/subscribers` (admin session only). Table `polls_report_subscribers`:
  the address in clear for that one purpose, never linked to answers, kept out of backups, untouched by reset / purge.

### Deploy note for `stp-apps` (no secret, no e-mail in manifests)

Redeploy `keynote-feedbacks` with the rebuilt `review/remote/dist/server.mjs`. No new Secret,
no new PVC, no new bucket. Optional new environment variables:

| Variable | Default | Role |
|---|---|---|
| `POLL_BACKUP_DIR` | `$DATA_DIR/backups` | JSON backups before reset/purge/live switch (on the existing PVC `keynote-feedbacks-data`) |
| `POLL_SLIDE_REFRESH_SECONDS` | `60` | Period of the in-process LLM pass for the slide (only when `LLM_MESH_URL` is set) |

`LLM_MESH_URL` stays unset in the cluster while the gateway is down: the stage laptop analyst keeps pushing the LLM
wording to `POST /api/polls/admin/analysis` and the slide falls back to the rules (« sans LLM ») in between.
`ADMIN_ANALYSIS_TOKEN` (existing optional Secret) is what the external load injector and the analyst use.
