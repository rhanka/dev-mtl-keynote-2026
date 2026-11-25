// Client HTTP + SSE léger pour le mode « live » du sondage (aucun appel en mode simulation).

export const DEFAULT_POLL_API = 'https://feedbacks.sent-tech.ca';

export function resolveApiBase(defaultApi = '') {
  let chosen = typeof defaultApi === 'string' ? defaultApi : '';
  try {
    if (typeof window !== 'undefined' && typeof window.__POLL_API__ === 'string' && window.__POLL_API__) {
      chosen = window.__POLL_API__;
    } else if (typeof location !== 'undefined' && location.search) {
      const p = new URLSearchParams(location.search).get('api');
      if (p) chosen = p;
    }
  } catch {
    // Repli silencieux
  }
  return String(chosen || '').trim().replace(/\/+$/, '');
}

async function jsonFetch(url, init = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(init.method && init.method !== 'GET' && init.method !== 'HEAD' ? { 'x-review': '1' } : {}),
      ...(init.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.code = data.code || 'http_error';
    throw err;
  }
  return data;
}

export function fetchConfig(apiBase) {
  return jsonFetch(`${apiBase}/api/polls/config`);
}

export function fetchMe(apiBase) {
  return jsonFetch(`${apiBase}/api/polls/me`);
}

export function getPollReturnUrl() {
  if (typeof location === 'undefined') return '';
  try {
    const u = new URL(location.href);
    u.hash = '';
    return u.toString();
  } catch {
    return '';
  }
}

export function buildLoginUrl(apiBase, returnTo, email = '') {
  const u = new URL(`${apiBase}/auth/login`);
  if (returnTo) u.searchParams.set('return_to', returnTo);
  if (email && email.includes('@')) u.searchParams.set('login_hint', email.trim());
  return u.toString();
}

export function fetchDraft(apiBase) {
  return jsonFetch(`${apiBase}/api/polls/draft`);
}

export function saveRemoteDraft(apiBase, payload) {
  return jsonFetch(`${apiBase}/api/polls/draft`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function submitRemotePoll(apiBase, payload) {
  return jsonFetch(`${apiBase}/api/polls/submit`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchResults(apiBase) {
  return jsonFetch(`${apiBase}/api/polls/results`);
}

export function fetchAnalysis(apiBase) {
  return jsonFetch(`${apiBase}/api/polls/analysis`);
}

export function fetchGraph(apiBase, format = '') {
  const q = format ? `?format=${encodeURIComponent(format)}` : '';
  return jsonFetch(`${apiBase}/api/polls/graph${q}`);
}

export function callAdmin(apiBase, action, body) {
  return jsonFetch(`${apiBase}/api/polls/admin/${action}`, {
    method: 'POST',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

export function connectPollStream(apiBase, { onSnapshot, onOpen, onError } = {}) {
  if (typeof EventSource === 'undefined') return () => {};
  const es = new EventSource(`${apiBase}/api/polls/stream`);
  es.addEventListener('open', () => onOpen?.());
  es.addEventListener('snapshot', (ev) => {
    try {
      const parsed = JSON.parse(ev.data);
      onSnapshot?.(parsed);
    } catch {
      // ignore malformed frame
    }
  });
  es.addEventListener('error', (err) => onError?.(err));
  return () => es.close();
}
