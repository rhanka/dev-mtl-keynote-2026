// Review module of the deck page: "Commenter" and "Éditer" modes. Loaded by the local review server (review/server.mjs
// injects it into index.html) and, only when the site is built with REVIEW_REMOTE=<service URL>, by the published site
// (comment mode alone, for people signed in at auth.sent-tech.ca; tools/build-site.mjs).
import { mount } from 'svelte';
import App from './App.svelte';
import { mountHeaderPicker } from './scenario-picker.js';

function start() {
  const cfg = window.DECK_REVIEW; if (!cfg || !window.Deck || document.getElementById('rv-root')) return;
  if (cfg.remote && !/^https?:$/.test(location.protocol)) return; // online comments need a web origin (not file://)
  const st = document.createElement('style'); st.setAttribute('data-review-theme', ''); st.textContent = __THEME_CSS__; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'rv-root'; root.setAttribute('data-st-theme', 'sent-tech'); document.body.appendChild(root);
  // Keys typed in the review UI are not deck shortcuts (O, L, K, Space, arrows).
  root.addEventListener('keydown', (e) => e.stopPropagation());
  mount(App, { target: root });
  // Local server with EDIT=1 only: the scenario selector (and "Cloner ce scénario…") in the deck header.
  if (cfg.edit && !cfg.remote) mountHeaderPicker(cfg);
}
if (window.Deck) start(); else window.addEventListener('load', start);
