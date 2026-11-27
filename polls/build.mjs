// Build autonome : produit polls/dist/sondage.html (JS et CSS inline, 100 % DS Svelte 5).
// Usage : node polls/build.mjs
// Option thème devmtl : POLL_THEME=devmtl [DEVMTL_THEME_CSS=/chemin/devmtl.css] node polls/build.mjs

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const here = path.dirname(new URL(import.meta.url).pathname);
const repoRoot = path.resolve(here, '..');

// Résout les dépendances dans polls/node_modules en priorité, sinon review/node_modules
function resolveNodeModules() {
  const localNm = path.join(here, 'node_modules');
  const reviewNm = path.join(repoRoot, 'review', 'node_modules');
  if (fs.existsSync(path.join(localNm, '@sentropic/design-system-svelte'))) return localNm;
  if (fs.existsSync(path.join(reviewNm, '@sentropic/design-system-svelte'))) return reviewNm;
  throw new Error(
    'Dépendances manquantes : installez via `npm --prefix polls ci --ignore-scripts` ou `npm --prefix review ci`.'
  );
}

export async function build(opts = {}) {
  // opts.nodeModules: another dependency set (variant B: polls/variant-b/node_modules, design system 0.49.0)
  const nm = opts.nodeModules || resolveNodeModules();
  const { default: esbuild } = await import(pathToFileURL(path.join(nm, 'esbuild/lib/main.js')).href);
  const { default: sveltePlugin } = await import(
    pathToFileURL(path.join(nm, 'esbuild-svelte/dist/index.mjs')).href
  );

  // Thème DS clair (sent-tech) + point d'accroche devmtl
  const sentTechRaw = fs.readFileSync(
    path.join(nm, '@sentropic/design-system-themes/css/sent-tech.css'),
    'utf8'
  );
  const darkIdx = sentTechRaw.indexOf('@media (prefers-color-scheme: dark)');
  const sentTechLight = darkIdx > 0 ? sentTechRaw.slice(0, darkIdx) : sentTechRaw;

  const devmtlPath = process.env.DEVMTL_THEME_CSS || path.join(here, 'src/themes/devmtl.css');
  const devmtlCss = fs.existsSync(devmtlPath) ? fs.readFileSync(devmtlPath, 'utf8') : '';
  const defaultTheme = opts.theme || process.env.POLL_THEME || 'sent-tech';
  const defaultApi =
    opts.api !== undefined
      ? opts.api
      : process.env.POLL_API !== undefined
        ? process.env.POLL_API
        : 'https://feedbacks.sent-tech.ca';
  const defaultSurface = opts.surface || process.env.POLL_SURFACE || 'demo';

  // Si un thème devmtl vide/minimal est activé, on duplique les tokens sent-tech sur [data-st-theme="devmtl"]
  // comme base pour que la page reste 100 % stylée avant livraison du fichier devmtl final.
  const devmtlBase = sentTechLight.replaceAll('[data-st-theme="sent-tech"]', '[data-st-theme="devmtl"]');

  // CSS de mise en page strictement minimal (aucun style de composant maison)
  const layoutCss = `
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  background: var(--st-semantic-surface-canvas, var(--st-semantic-surface-subtle, #f8fafc));
  color: var(--st-semantic-text-primary, #0f172a);
  font-family: var(--st-font-sans, Inter, system-ui, -apple-system, sans-serif);
  -webkit-font-smoothing: antialiased;
}
.poll-shell {
  padding-block: var(--st-spacing-4, 1rem) var(--st-spacing-12, 3rem);
  min-height: 100vh;
}
.poll-shell--participant {
  padding-block: var(--st-spacing-6, 1.5rem) var(--st-spacing-12, 3rem);
}
.poll-shell--participant > .st-container.poll-participant-container {
  inline-size: 90%;
  max-inline-size: 960px;
  margin-inline: auto;
}
.poll-participant-header {
  width: 100%;
}
.poll-participant-title {
  flex: 1 1 0;
  min-width: 0;
}
.poll-shell--room {
  padding-block: var(--st-spacing-4, 1rem) var(--st-spacing-8, 2rem);
}
.poll-shell--room > .st-container {
  max-width: 1760px;
}
.st-tabs, .st-tabs__panel, .st-card, .st-stack, .st-grid {
  min-width: 0;
}
.poll-participant-layout {
  width: 100%;
  max-width: 960px;
  margin-inline: auto;
}
.poll-participant-layout > .st-card.poll-participant-card {
  width: 100%;
  padding: var(--st-spacing-6, 1.5rem) var(--st-spacing-8, 2rem);
}
.poll-participant-card .st-stepper {
  width: 100%;
}
.poll-fields-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--st-spacing-4, 1rem);
  align-items: start;
}
.poll-fields-grid .st-field,
.poll-field-wide {
  max-width: none;
  width: 100%;
}
.poll-tiles-grid .st-tileGroup__items {
  grid-template-columns: minmax(0, 1fr);
  gap: var(--st-spacing-3, 0.75rem);
}
.poll-participant-card .st-alert.poll-privacy-compact {
  padding: var(--st-spacing-2, 0.5rem) var(--st-spacing-3, 0.75rem) var(--st-spacing-2, 0.5rem) var(--st-spacing-4, 1rem);
  background: var(--st-semantic-surface-subtle, #f3f4fb);
  border-radius: var(--st-radius-md, 0.5rem);
}
.poll-participant-card .st-alert.poll-privacy-compact .st-alert__content {
  gap: var(--st-spacing-1, 0.25rem);
}
.poll-participant-card .st-alert.poll-privacy-compact .st-alert__title {
  font-size: 0.8125rem;
}
.poll-participant-card .st-alert.poll-privacy-compact .st-alert__message {
  font-size: 0.8125rem;
  line-height: 1.4;
}
.poll-options-grid .st-radioGroup__options,
.poll-options-grid .st-checkboxGroup__options {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--st-spacing-2, 0.5rem);
  margin-top: var(--st-spacing-3, 0.75rem);
}
.poll-options-grid .st-choice {
  width: 100%;
  padding: var(--st-spacing-2, 0.5rem) var(--st-spacing-3, 0.75rem);
  border: 1px solid var(--st-semantic-border-subtle, #d6d9ea);
  border-radius: var(--st-radius-md, 0.5rem);
  background: var(--st-semantic-surface-default, #ffffff);
  transition:
    border-color var(--st-motion-fast, 150ms) var(--st-motion-easing, ease),
    background-color var(--st-motion-fast, 150ms) var(--st-motion-easing, ease);
}
.poll-options-grid .st-choice:hover {
  border-color: var(--st-semantic-border-strong, #01055e);
  background: var(--st-semantic-surface-subtle, #f3f4fb);
}
.poll-options-grid .st-choice:has(.st-choice__input:checked) {
  border-color: var(--st-semantic-border-interactive, #01055e);
  background: var(--st-semantic-surface-subtle, #f3f4fb);
  box-shadow: 0 0 0 1px var(--st-semantic-border-interactive, #01055e);
}
.poll-dual-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--st-spacing-4, 1rem);
}
.poll-dual-col {
  min-width: 0;
}
.poll-gate-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--st-spacing-2, 0.5rem);
}
.poll-participant-footer {
  margin-top: var(--st-spacing-1, 0.25rem);
  padding-top: var(--st-spacing-3, 0.75rem);
  border-top: 1px solid var(--st-semantic-border-subtle, #d6d9ea);
  text-align: center;
}
.poll-graph-wrap, .poll-chart-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
}
.poll-sankey-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  padding-right: 176px;
}
.poll-sankey-inner {
  min-width: 520px;
}
.poll-sankey-wrap .st-sankeyChart svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
}
.poll-sankey-wrap .st-sankeyChart__nodeLabel {
  fill: var(--st-semantic-text-primary, #0b0d32);
  font-size: 0.8125rem;
  font-weight: 600;
  paint-order: stroke;
  stroke: var(--st-semantic-surface-default, #ffffff);
  stroke-width: 4px;
  stroke-linejoin: round;
}
.poll-force-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  padding-right: 176px;
}
.poll-force-wrap .st-forceGraph {
  min-width: 580px;
}
.poll-force-wrap .st-forceGraph > svg {
  display: block;
  width: 100%;
  height: 500px;
  max-width: 100%;
  overflow: visible;
}
.poll-force-wrap .st-forceGraph__label {
  fill: var(--st-semantic-text-primary, #0b0d32);
  font-size: 0.8125rem;
  font-weight: 600;
  paint-order: stroke;
  stroke: var(--st-semantic-surface-default, #ffffff);
  stroke-width: 5px;
  stroke-linejoin: round;
}
.poll-graph-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--st-spacing-4, 1rem);
  font-size: 0.8125rem;
  color: var(--st-semantic-text-secondary);
}
.poll-graph-legend li {
  display: inline-flex;
  align-items: center;
  gap: var(--st-spacing-2, 0.5rem);
}
.poll-switcher-wrap {
  max-width: 100%;
  overflow-x: auto;
}
.poll-switcher-wrap .st-contentSwitcher {
  flex-wrap: wrap;
  max-width: 100%;
}
.poll-chart-wrap svg:not(.st-graphLegend__icon) {
  display: block;
  width: 100%;
  max-width: 720px;
  height: auto;
}
.poll-chart-wrap .st-graphLegend svg {
  width: auto;
  max-width: none;
  height: auto;
}
.poll-chart-compact {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--st-spacing-6, 1.5rem);
}
.poll-donut-box {
  width: 220px;
  max-width: 100%;
  flex: 0 0 auto;
}
.poll-donut-box svg {
  display: block;
  width: 100%;
  height: auto;
}
.poll-donut-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--st-spacing-2, 0.5rem);
  min-width: 180px;
  flex: 1 1 200px;
}
.poll-donut-legend li {
  display: flex;
  align-items: center;
  gap: var(--st-spacing-2, 0.5rem);
  font-size: 0.875rem;
  color: var(--st-semantic-text-primary);
}
.poll-donut-legend li.is-active {
  font-weight: 700;
  color: var(--st-semantic-text-primary);
}
.poll-legend-swatch {
  width: 0.75rem;
  height: 0.75rem;
  border-radius: var(--st-radius-sm, 0.25rem);
  flex: 0 0 auto;
}
.poll-legend-swatch--circle {
  border-radius: 999px;
}
.poll-legend-swatch--category1 { background: var(--st-semantic-data-category1); }
.poll-legend-swatch--category2 { background: var(--st-semantic-data-category2); }
.poll-legend-swatch--category3 { background: var(--st-semantic-data-category3); }
.poll-legend-swatch--category4 { background: var(--st-semantic-data-category4); }
.poll-legend-swatch--category5 { background: var(--st-semantic-data-category5); }
.poll-legend-swatch--category6 { background: var(--st-semantic-data-category6); }
.poll-legend-swatch--category7 { background: var(--st-semantic-data-category7); }
.poll-legend-swatch--category8 { background: var(--st-semantic-data-category8); }
.poll-legend-pct {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  color: var(--st-semantic-text-secondary);
}
.poll-waffle-box {
  width: 100%;
  max-width: 560px;
}
.poll-waffle-box .st-waffleChart__visual {
  width: 200px;
  max-width: 100%;
}
.poll-table-wrap {
  width: 100%;
  overflow-x: auto;
}
@media (min-width: 640px) {
  .poll-fields-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .poll-tiles-grid .st-tileGroup__items {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .poll-tiles-grid--two .st-tileGroup__items {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .poll-options-grid .st-radioGroup__options,
  .poll-options-grid .st-checkboxGroup__options {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--st-spacing-3, 0.75rem);
  }
  .poll-gate-actions {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--st-spacing-3, 0.75rem);
  }
}
@media (min-width: 680px) {
  .poll-dual-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 720px) {
  .poll-options-grid--bipolar .st-radioGroup__options {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}
@media (min-width: 600px) and (max-width: 1023px) {
  .poll-participant-layout > .st-card.poll-participant-card {
    padding: var(--st-spacing-6, 1.5rem);
  }
}
@media (max-width: 599px) {
  .poll-shell {
    padding-block: var(--st-spacing-2, 0.5rem) var(--st-spacing-6, 1.5rem);
  }
  .poll-shell--participant {
    padding-block: var(--st-spacing-3, 0.75rem) var(--st-spacing-6, 1.5rem);
  }
  .poll-shell > .st-container--padded {
    padding-inline: var(--st-spacing-2, 0.5rem);
  }
  .poll-shell--participant > .st-container.poll-participant-container {
    inline-size: 100%;
    max-inline-size: none;
    padding-inline: 0;
  }
  .poll-participant-header {
    padding-inline: var(--st-spacing-4, 1rem);
  }
  .poll-participant-layout > .st-card.poll-participant-card {
    padding: var(--st-spacing-4, 1rem);
    border-inline: none;
    border-radius: 0;
    box-shadow: none;
  }
  .poll-participant-card .st-stepper__text {
    padding-right: var(--st-spacing-1, 0.25rem);
  }
  .poll-participant-card .st-stepper__label {
    font-size: 0.75rem;
  }
}
@media (max-width: 820px) {
  .poll-sankey-wrap,
  .poll-force-wrap {
    padding-right: 140px;
  }
}
`;

  const r = await esbuild.build({
    entryPoints: [path.join(here, 'src/main.js')],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    minify: true,
    write: false,
    outdir: path.join(here, 'dist'),
    nodePaths: [nm],
    legalComments: 'none',
    logLevel: 'warning',
    conditions: ['svelte', 'browser'],
    mainFields: ['svelte', 'browser', 'module', 'main'],
    alias: {
      ds: path.join(nm, '@sentropic/design-system-svelte/dist'),
    },
    define: {
      __POLL_DEFAULT_THEME__: JSON.stringify(defaultTheme),
      __POLL_DEFAULT_API__: JSON.stringify(defaultApi),
      __POLL_DEFAULT_SURFACE__: JSON.stringify(defaultSurface),
    },
    plugins: [
      sveltePlugin({
        preprocess: {
          async script({ content, attributes, filename }) {
            if (attributes.lang !== 'ts') return;
            const out = await esbuild.transform(content, {
              loader: 'ts',
              target: 'es2022',
              sourcefile: filename,
              tsconfigRaw: {
                compilerOptions: {
                  verbatimModuleSyntax: true,
                },
              },
            });
            return { code: out.code, map: out.map };
          },
        },
        compilerOptions: { css: 'external', dev: false },
        filterWarnings: (w) => !String(w.filename || '').includes('node_modules'),
      }),
    ],
  });

  const jsFile = r.outputFiles.find((f) => f.path.endsWith('.js'));
  const cssFile = r.outputFiles.find((f) => f.path.endsWith('.css'));
  if (!jsFile) throw new Error('Sortie JS introuvable');

  // Échappement sûr des balises </script> dans le JS inline
  const safeJs = jsFile.text.replace(/<\/script>/gi, '<\\/script>');
  const rawCss = [sentTechLight, devmtlBase, devmtlCss, cssFile ? cssFile.text : '', layoutCss]
    .filter(Boolean)
    .join('\n');
  const minCss = (
    await esbuild.transform(rawCss, { loader: 'css', minify: true, legalComments: 'none' })
  ).code;

  const makeHtml = ({ title, surface }) => {
    const surfaceScript = surface ? `<script>window.__POLL_SURFACE__=${JSON.stringify(surface)};</script>` : '';
    const doc = `<!doctype html>
<html lang="fr" data-st-theme="${defaultTheme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>${title}</title>
<link rel="icon" href="data:,">
<style>${minCss}</style>
</head>
<body>
<div id="app" data-st-theme="${defaultTheme}"></div>
${surfaceScript}<script>${safeJs}</script>
</body>
</html>
`;
    const forbiddenMatch = doc.match(/honn[êe]t|honest|\ba220\b|\bairbus\b|\bbombardier\b|\bdoctolib\b/i);
    if (forbiddenMatch) {
      throw new Error(`Mot interdit détecté dans le bundle généré : ${forbiddenMatch[0]}`);
    }
    return doc;
  };

  if (opts.liveOutDir) {
    const participantPath = path.join(opts.liveOutDir, 'index.html');
    const roomDir = path.join(opts.liveOutDir, 'salle');
    const roomPath = path.join(roomDir, 'index.html');
    const participantHtml = makeHtml({ title: 'Sondage /dev/mtl 2026', surface: 'participant' });
    const roomHtml = makeHtml({ title: 'Résultats en direct — Sondage /dev/mtl 2026', surface: 'room' });
    fs.mkdirSync(roomDir, { recursive: true });
    fs.writeFileSync(participantPath, participantHtml, 'utf8');
    fs.writeFileSync(roomPath, roomHtml, 'utf8');
    return {
      participantPath,
      roomPath,
      bytes: Buffer.byteLength(participantHtml, 'utf8'),
    };
  }

  const html = makeHtml({
    title: 'Sondage /dev/mtl 2026 — Questionnaire et simulation',
    surface: defaultSurface,
  });

  fs.mkdirSync(path.join(here, 'dist'), { recursive: true });
  const outPath = opts.outPath || path.join(here, 'dist/sondage.html');
  fs.writeFileSync(outPath, html, 'utf8');
  return { outPath, bytes: Buffer.byteLength(html, 'utf8') };
}

export async function buildLiveSite(outDir, opts = {}) {
  return build({
    theme: opts.theme || 'devmtl',
    api: opts.api || 'https://feedbacks.sent-tech.ca',
    surface: 'participant',
    liveOutDir: outDir,
    nodeModules: opts.nodeModules,
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.join(here, 'build.mjs')) {
  const { outPath, bytes } = await build();
  console.log(`${path.relative(repoRoot, outPath)} ${(bytes / 1024).toFixed(0)} kB`);
}
