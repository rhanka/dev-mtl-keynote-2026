# Sondage /dev/mtl 2026 — Questionnaire & simulation (100 % Design System)

Application Svelte 5 bâtie exclusivement avec les composants de `@sentropic/design-system-svelte` (`0.45.0`) pour présenter et simuler les trois séries de questionnaire (A, B, C) en français et en anglais.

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
