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
