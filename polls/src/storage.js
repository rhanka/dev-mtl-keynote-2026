// Stockage local protégé par try/catch (compatible bac à sable claude.ai et file://).
// L'e-mail n'est jamais stocké en clair dans les agrégats ; une empreinte salée sert
// uniquement à retrouver le brouillon pendant 30 minutes.

const DRAFT_PREFIX = 'devmtl-poll-draft-v1:';
const PASSKEY_PREFIX = 'devmtl-poll-passkey-v1:';
const SALT = 'devmtl-2026-11-27-poll-salt';
const memoryStore = new Map();

function safeGet(key) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw != null) return raw;
  } catch {
    // localStorage indisponible (sandbox / navigation privée)
  }
  return memoryStore.get(key) ?? null;
}

function safeSet(key, val) {
  memoryStore.set(key, val);
  try {
    window.localStorage.setItem(key, val);
  } catch {
    // Repli mémoire silencieux
  }
}

function safeRemove(key) {
  memoryStore.delete(key);
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Repli mémoire silencieux
  }
}

// Empreinte déterministe locale FNV-1a 64-bit simulée (salée)
export function hashEmail(email) {
  const s = `${SALT}:${String(email || '').trim().toLowerCase()}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));
}

export const DRAFT_TTL_MS = 30 * 60 * 1000;

export function loadDraft(formatId, email) {
  if (!email) return null;
  const key = `${DRAFT_PREFIX}${formatId}:${hashEmail(email)}`;
  const raw = safeGet(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.expiresAt !== 'number') return null;
    if (Date.now() >= parsed.expiresAt) {
      safeRemove(key);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveDraft(formatId, email, payload) {
  if (!email) return;
  const key = `${DRAFT_PREFIX}${formatId}:${hashEmail(email)}`;
  safeSet(key, JSON.stringify(payload));
}

export function clearDraft(formatId, email) {
  if (!email) return;
  const key = `${DRAFT_PREFIX}${formatId}:${hashEmail(email)}`;
  safeRemove(key);
}

export function hasPasskey(email) {
  if (!email) return false;
  return safeGet(`${PASSKEY_PREFIX}${hashEmail(email)}`) === '1';
}

export function savePasskey(email) {
  if (!email) return;
  safeSet(`${PASSKEY_PREFIX}${hashEmail(email)}`, '1');
}

export function clearAllPollStorage() {
  memoryStore.clear();
  try {
    const toRemove = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && (k.startsWith(DRAFT_PREFIX) || k.startsWith(PASSKEY_PREFIX))) {
        toRemove.push(k);
      }
    }
    toRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Repli silencieux
  }
}
