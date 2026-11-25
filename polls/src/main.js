import { mount } from 'svelte';
import App from './App.svelte';
import { resolveApiBase } from './api-client.js';

// Résolution du thème : sent-tech par défaut, ou devmtl via build (POLL_THEME=devmtl),
// variable globale window.__POLL_THEME__ ou paramètre ?theme=devmtl.
function resolveTheme() {
  let chosen = typeof __POLL_DEFAULT_THEME__ === 'string' ? __POLL_DEFAULT_THEME__ : 'sent-tech';
  try {
    if (typeof window.__POLL_THEME__ === 'string' && window.__POLL_THEME__) {
      chosen = window.__POLL_THEME__;
    } else if (typeof location !== 'undefined' && location.search) {
      const p = new URLSearchParams(location.search).get('theme');
      if (p) chosen = p;
    }
  } catch {
    // Repli silencieux
  }
  return chosen;
}

const target = document.getElementById('app');
if (target) {
  const themeId = resolveTheme();
  const apiBase = resolveApiBase(typeof __POLL_DEFAULT_API__ === 'string' ? __POLL_DEFAULT_API__ : '');
  target.setAttribute('data-st-theme', themeId);
  document.documentElement.setAttribute('data-st-theme', themeId);
  mount(App, { target, props: { apiBase } });
}
