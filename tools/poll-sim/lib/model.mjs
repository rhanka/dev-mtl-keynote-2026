// Audience model: who arrives when (arrival curve over a « normal talk »), who they are, what they answer.
// Pure functions over a seeded RNG, so a run can be replayed with --seed.

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r() || 1e-12)) * Math.cos(2 * Math.PI * r());
export const logNormal = (r, median, sigma) => median * Math.exp(sigma * gauss(r));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export function pickWeighted(r, weights) {
  const keys = Object.keys(weights);
  let t = r() * keys.reduce((s, k) => s + weights[k], 0);
  for (const k of keys) { t -= weights[k]; if (t <= 0) return k; }
  return keys[keys.length - 1];
}

// Arrival instants, in minutes of talk time, sorted.
//   burst 1: the QR is on screen from 0 to qrEndMin — most people scan in the first 2-4 minutes, the rest trickle until it leaves;
//   burst 2: the QR comes back at chapter usine/seg (segStartMin..segEndMin) — short, sharp;
//   tail:    late scanners until the end, thinning out.
export function buildArrivals(n, opts, r) {
  const talk = opts.talkMin, qrEnd = Math.min(opts.qrEndMin, talk);
  const hasSeg = opts.segStartMin < talk - 0.5, segStart = opts.segStartMin, segEnd = Math.min(opts.segEndMin, talk);
  const shares = { qr: opts.shareQr, seg: hasSeg ? opts.shareSeg : 0, tail: Math.max(0, 1 - opts.shareQr - opts.shareSeg) };
  const out = [];
  for (let i = 0; i < n; i++) {
    const k = pickWeighted(r, shares);
    let t;
    if (k === 'qr') { t = logNormal(r, Math.min(2.2, qrEnd / 3), 0.75); if (t > qrEnd) t = r() * qrEnd; }
    else if (k === 'seg') { t = segStart + logNormal(r, 0.5, 0.6); if (t > segEnd + 1) t = segStart + r() * (segEnd - segStart); }
    else { const from = hasSeg ? segEnd : qrEnd; t = from + (talk - from) * (1 - Math.sqrt(1 - r())); }
    out.push({ atMin: clamp(t, 0.02, Math.max(0.05, talk - 0.05)), burst: k });
  }
  return out.sort((a, b) => a.atMin - b.atMin);
}

const SCOPES = { enterprise: 0.52, personal: 0.26, both: 0.22 };
const SECTORS = { manuf: 0.14, services: 0.30, pme: 0.24, startup: 0.20, autre: 0.12 };
const COMPANIES = ['Atelier Nord', 'Banque Laurentienne', 'Coop Numérique', 'Studio Mile-End', 'Hydro Lab', 'Groupe Saint-Laurent', 'Aéro Rive-Sud', 'PME Plateau', 'Startup Griffintown', 'Cégep Tech'];
const OPEN = [
  'Plus de formation pratique sur la revue de code généré.',
  'Comment mesurer ce que l’équipe comprend encore du code ?',
  'Les garde-fous de sécurité restent notre point faible.',
  'We need better evals before trusting agents on release.',
  'La mémoire de projet est ce qui nous manque le plus.',
  'Curious about how juniors learn in this setup.',
];

// One option id (single / scale) or a list (multi), with a plausible skew: the « does not apply / none » answers are rare,
// scales lean to the middle-high side, the rest follows a stable per-question popularity drawn from the question id.
export function answerQuestion(q, r) {
  const rare = new Set([...(q.exclusive || []), ...(q.nonSubstantive || [])]);
  const pop = rng([...q.id].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7));
  const weights = {};
  q.options.forEach((o, i) => {
    let w = 0.4 + pop();
    if (q.type === 'scale') { const mid = (q.options.length - 1 - rare.size) * 0.62; w = 1.6 - Math.min(1.2, Math.abs(i - mid) * 0.45); }
    if (rare.has(o.id) || /_(na|nsp|none)$|^(nsp|none|aucun|aucune)$/.test(o.id)) w = 0.09;
    weights[o.id] = w;
  });
  if (q.type !== 'multi') return pickWeighted(r, weights);
  const first = pickWeighted(r, weights);
  if ((q.exclusive || []).includes(first)) return [first];
  const max = Math.min(q.maxSelections || 4, q.options.length - (q.exclusive || []).length);
  const want = clamp(1 + Math.floor(r() * r() * 4), 1, max), chosen = [first];
  for (let guard = 0; chosen.length < want && guard < 40; guard++) {
    const c = pickWeighted(r, weights);
    if (!chosen.includes(c) && !(q.exclusive || []).includes(c)) chosen.push(c);
  }
  return chosen;
}

export const scoredQuestions = (config) => config.questions.filter((q) => (q.tier === 'core' || q.tier === 'deep') && q.type !== 'text');
export function expectedQuestions(config, profile) {
  const skipOrg = profile.defaultScope === 'personal' || profile.type === 'autre', themes = new Set(profile.selectedThemes);
  return scoredQuestions(config).filter((q) => q.tier === 'core' || (profile.depthMode === 'deep' && q.deepTheme && themes.has(q.deepTheme) && !(skipOrg && q.skipIfPersonalOnly)));
}

// A participant: scope, depth, themes, sector, whether they stop early, optional company name and open comment.
export function makeProfile(r, config) {
  const themeIds = (config.themes || []).map((t) => t.id);
  const defaultScope = pickWeighted(r, SCOPES), type = pickWeighted(r, SECTORS);
  let depthMode = r() < 0.2 && themeIds.length ? 'deep' : 'fast', selectedThemes = [], gate = 'core';
  if (depthMode === 'deep') {
    if (r() < 0.35) { selectedThemes = themeIds.slice(); gate = 'all'; }
    else { const k = 1 + Math.floor(r() * Math.min(3, themeIds.length)); selectedThemes = themeIds.filter(() => r() < 0.5).slice(0, k); if (!selectedThemes.length) selectedThemes = [themeIds[Math.floor(r() * themeIds.length)]]; gate = 'pick'; }
  }
  const est = config.format?.estimatedSeconds || {};
  const span = depthMode === 'deep' ? { min: 150 + 45 * selectedThemes.length, max: 200 + 55 * selectedThemes.length } : defaultScope === 'both' ? (est.coreDualScope || { min: 150, max: 185 }) : { min: est.min || 95, max: est.max || 125 };
  return {
    defaultScope, depthMode, selectedThemes, gate, type,
    stopsEarly: depthMode === 'fast' && r() < 0.1,
    companyName: r() < 0.2 ? COMPANIES[Math.floor(r() * COMPANIES.length)] : '',
    openFeedback: r() < 0.15 ? OPEN[Math.floor(r() * OPEN.length)] : '',
    sessionSec: clamp((span.min + r() * (span.max - span.min)) * logNormal(r, 1, 0.25), 40, 900),
  };
}

// The body a participant's phone sends to POST /api/polls/submit — also what the injector sends to the admin inject route.
export function buildSubmission(profile, config, r) {
  let qs = expectedQuestions(config, profile);
  if (profile.stopsEarly) qs = qs.slice(0, 2 + Math.floor(r() * 5));
  const wrap = (q) => {
    if (q.id === 'type') return profile.type;
    if (!q.contextual) return answerQuestion(q, r);
    if (profile.defaultScope === 'both') return { enterprise: answerQuestion(q, r), personal: answerQuestion(q, r) };
    return { [profile.defaultScope]: answerQuestion(q, r) };
  };
  const answers = {};
  for (const q of qs) answers[q.id] = wrap(q);
  return {
    defaultScope: profile.defaultScope, depthMode: profile.depthMode, selectedThemes: profile.selectedThemes, answers,
    partial: profile.stopsEarly,
    ...(profile.companyName ? { companyName: profile.companyName } : {}),
    ...(profile.openFeedback ? { openFeedback: profile.openFeedback } : {}),
  };
}

export function percentile(sorted, p) {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))];
}
// Peak number of overlapping [start, end) intervals.
export function peakOverlap(intervals) {
  const ev = [];
  for (const [s, e] of intervals) { ev.push([s, 1]); ev.push([e, -1]); }
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let cur = 0, peak = 0;
  for (const [, d] of ev) { cur += d; if (cur > peak) peak = cur; }
  return peak;
}
