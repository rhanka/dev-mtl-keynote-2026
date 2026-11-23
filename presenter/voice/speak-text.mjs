// Formats the script for speech without changing the wording: numbers written as spoken, no punctuation that invites a hesitation.
// node presenter/voice/speak-text.mjs   -> prints every French sentence that changes
const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const T = { 20: 'vingt', 30: 'trente', 40: 'quarante', 50: 'cinquante', 60: 'soixante' };
export function frNumber(n) {
  if (n < 20) return U[n];
  if (n < 100) { const t = n < 70 ? Math.floor(n / 10) * 10 : n < 80 ? 60 : 80, r = n - t, base = t === 80 ? 'quatre-vingt' : T[t];
    if (!r) return t === 80 ? 'quatre-vingts' : base; if ((r === 1 || r === 11) && t !== 80) return base + ' et ' + U[r]; return base + '-' + U[r]; }
  if (n < 1000) { const h = Math.floor(n / 100), r = n % 100, c = h === 1 ? 'cent' : U[h] + ' cent' + (r ? '' : 's'); return r ? c + ' ' + frNumber(r) : c; }
  if (n < 1e6) { const k = Math.floor(n / 1000), r = n % 1000, m = k === 1 ? 'mille' : frNumber(k).replace(/cents$/, 'cent').replace(/vingts$/, 'vingt') + ' mille'; return r ? m + ' ' + frNumber(r) : m; }
  return String(n);
}
export function speakText(s) {
  return s
    .replace(/\/dev\/mtl/gi, 'dev M T L')                        // as the speaker says it in his own word list recording
    .replace(/(\d)[   ](\d{3})\b/g, '$1$2')              // 3 000 -> 3000
    .replace(/(\d+)[.,](\d+)/g, (_, a, b) => frNumber(+a) + ' point ' + frNumber(+b))
    .replace(/\bA2UI\b/g, 'A2UI')
    .replace(/(?<![A-Za-z0-9])(\d+)(?![A-Za-z0-9])/g, (_, a) => frNumber(+a))   // standalone numbers
    .replace(/\b([A-Z]+)-?(\d+)\b(?!UI)/g, (m, a, b) => (m === 'A2UI' ? m : a + ' ' + frNumber(+b)))   // A220, V4, STE100
    .replace(/\b(\d+)(D)\b/g, (_, a, b) => frNumber(+a) + ' ' + b)   // 3D
    .replace(/-(\d+)\b/g, (_, a) => ' ' + frNumber(+a))            // Mi-2025
    .replace(/\s*%/g, ' pour cent')
    .replace(/[«»"]/g, '').replace(/…|\.\.\./g, '.')
    .replace(/\s+[:;]\s*$/g, '.').replace(/\s+[:;]\s+/g, ', ').replace(/\s+[—–]\s+/g, ', ')
    .replace(/\s+([?!,.])/g, '$1').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').trim()
    .replace(/(^|[.?!]\s+)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
}
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const fs = await import('node:fs'), path = await import('node:path');
  const takes = JSON.parse(fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../dist/narration-takes.json'), 'utf8')).takes;
  for (const t of takes) for (const s of t.sentences.fr) { const o = speakText(s); if (o !== s && /\d|\/|%|A2UI/.test(s)) console.log(t.id + '\n   ' + s + '\n-> ' + o); }
}
