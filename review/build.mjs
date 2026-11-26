// Bundles the review module (Svelte review kit of the design system + the deck glue in review/src) into ONE local script,
// review/dist/review.js, styles included. review/server.mjs serves it; tools/build-site.mjs copies it into site/ only
// when the site is built with REVIEW_REMOTE=<service URL> (online comments, off by default).
//   node review/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import esbuild from 'esbuild';
import sveltePlugin from 'esbuild-svelte';

const here = path.dirname(new URL(import.meta.url).pathname);
export async function build() {
  const nm = path.join(here, 'node_modules');
  if (!fs.existsSync(path.join(nm, '@sentropic/design-system-svelte'))) throw new Error('review dependencies missing: run `npm --prefix review ci` once');
  // Design-system tokens: the light block of the Sent Tech theme only (the deck is a white page whatever the OS colour scheme).
  const theme = fs.readFileSync(path.join(nm, '@sentropic/design-system-themes/css/sent-tech.css'), 'utf8');
  const light = theme.slice(0, theme.indexOf('@media (prefers-color-scheme: dark)'));
  const r = await esbuild.build({
    entryPoints: [path.join(here, 'src/main.js')], bundle: true, format: 'iife', target: 'es2022', minify: true, write: false, outdir: path.join(here, 'dist'),
    legalComments: 'none', logLevel: 'warning', conditions: ['svelte', 'browser'], mainFields: ['svelte', 'browser', 'module', 'main'],
    // One copy of the review core, the one pinned in review/package.json (the Svelte package pins an older patch).
    alias: { '@sentropic/design-system-review-core': path.join(nm, '@sentropic/design-system-review-core/dist/index.js'), 'ds': path.join(nm, '@sentropic/design-system-svelte/dist') },
    define: { __THEME_CSS__: JSON.stringify(light) },
    plugins: [sveltePlugin({ compilerOptions: { css: 'injected', dev: false }, filterWarnings: (w) => !String(w.filename || '').includes('node_modules') })],
  });
  fs.mkdirSync(path.join(here, 'dist'), { recursive: true });
  const js = r.outputFiles.find((f) => f.path.endsWith('.js')), css = r.outputFiles.find((f) => f.path.endsWith('.css'));
  const out = '/* Review module of the deck (review/). */\n' + (css ? '(function(){var s=document.createElement("style");s.setAttribute("data-review","");s.textContent=' + JSON.stringify(css.text) + ';document.head.appendChild(s);})();\n' : '') + js.text;
  fs.writeFileSync(path.join(here, 'dist/review.js'), out);
  // The local script editor ("Éditable" mode, EDIT=1): a bundle of its own, never copied into site/.
  await esbuild.build({ entryPoints: [path.join(here, 'src/editor-main.js')], bundle: true, format: 'iife', target: 'es2022', minify: true, legalComments: 'none', logLevel: 'warning', outfile: path.join(here, 'dist/editor.js') });
  return out.length;
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.join(here, 'build.mjs')) console.log('review/dist/review.js', ((await build()) / 1024).toFixed(0) + ' kB');
