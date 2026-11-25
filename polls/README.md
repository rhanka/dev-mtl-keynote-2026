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

## Mode « live » et service backend (`polls/server/`)

Par défaut, `polls/dist/sondage.html` démarre en mode simulation locale (0 appel réseau). Pour le brancher sur le backend de sondage en direct (`polls/server/`) :

- au runtime : ouvrir avec `?api=https://polls.sent-tech.ca` ou définir `window.__POLL_API__` ;
- au build : `POLL_API=https://polls.sent-tech.ca node polls/build.mjs`.

Une bascule `En direct` / `Simulation` apparaît alors dans l'en-tête.

### Build et tests du backend

```bash
npm --prefix polls run server:build   # produit polls/server/dist/poll-server.mjs et poll-analyst.mjs
npm --prefix polls run server:test    # tests node:test (auth, S3/engram, analyse LLM, charge 800)
npm --prefix polls run analyst        # script laptop de scène (agrégats -> passerelle h2a locale -> vue salle)
```

Voir [polls/server/DEPLOY.md](server/DEPLOY.md) pour le déploiement k8s (`stp-apps`), les variables d'environnement, les Secrets, les snapshots S3 et le protocole d'analyse LLM (repli laptop de scène + point d'extension `cluster-mesh`), ainsi que [polls/analyst/README.md](analyst/README.md).
