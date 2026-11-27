// Labels. The deck's own strings are here in both languages (French first, as in the deck). The review kit of the design
// system ships English strings only, with no label props on CommentLayer / ThreadPanel / CommentThread / OrphanList: until
// it does, `localize` rewrites the known strings of the mounted kit in place (text nodes, aria-label, placeholder, title).
export const UI = {
  fr: { comment: 'Commenter', edit: 'Éditer', editText: 'Modifier un texte', hub: 'Voix, avatars, fichiers… (local)', menuTip: 'Commenter / modifier un texte (C, E)', menuTipC: 'Commenter (C)', login: 'Connectez-vous pour commenter', signIn: 'Se connecter', logout: 'Se déconnecter', pendingMark: 'en attente de validation', rejectedMark: 'refusé', toValidate: 'À valider', approve: 'Approuver', reject: 'Refuser', noPending: 'Aucun commentaire en attente de validation.', sent: 'Commentaire envoyé : il sera visible de tous après validation.', unverified: 'E-mail non vérifié : lecture seule. Reconnectez-vous avec un e-mail vérifié pour commenter.', seeIt: 'Voir sur le slide', commentTip: 'Commenter le slide : cliquer un élément ou tracer un rectangle (C)', editTip: 'Éditer un texte du slide (E)', hintComment: 'Cliquez un élément, ou tracez un rectangle, pour commenter', hintEdit: 'Cliquez un texte du slide pour le modifier',
    all: 'Tous les commentaires', none: 'Aucun commentaire dans le deck.', open: 'ouvert', closed: 'fermé', quit: 'Quitter', panel: 'Fils', moved: 'repère replacé à son emplacement d’origine (l’élément a changé)',
    eTitle: 'Modifier un texte', eSearch: 'Chercher un texte dans les sources du slide…', eFind: 'Chercher', eNone: 'Aucune chaîne des sources du slide ne correspond. Essayez la recherche.', eClicked: 'Texte cliqué', eSource: 'Chaîne source', eNew: 'Nouveau texte (tel qu’écrit dans la source)',
    ePreview: 'Voir le changement', eWill: 'Ce qui sera écrit', eBefore: 'avant', eAfter: 'après', eWrite: 'Écrire et reconstruire le slide', eBack: 'Retour', eCancel: 'Annuler', eDone: 'Écrit et reconstruit. À relire avec git diff :', eBusy: 'Écriture et reconstruction…', eExact: 'exact', ePartial: 'partiel', eClose: 'Fermer',
    eNote: 'Les intitulés de l’en-tête du deck viennent du catalogue du site : relancer « npm run build » pour les rafraîchir.' },
  en: { comment: 'Comment', edit: 'Edit', editText: 'Edit text', hub: 'Voices, avatars, files… (local)', menuTip: 'Comment / edit text (C, E)', menuTipC: 'Comment (C)', login: 'Sign in to comment', signIn: 'Sign in', logout: 'Sign out', pendingMark: 'awaiting approval', rejectedMark: 'rejected', toValidate: 'To approve', approve: 'Approve', reject: 'Reject', noPending: 'No comment is awaiting approval.', sent: 'Comment sent: everyone will see it once approved.', unverified: 'Unverified e-mail: read only. Sign in again with a verified e-mail to comment.', seeIt: 'See on the slide', commentTip: 'Comment on the slide: click an element or drag a rectangle (C)', editTip: 'Edit a text of the slide (E)', hintComment: 'Click an element, or drag a rectangle, to comment', hintEdit: 'Click a text of the slide to change it',
    all: 'All comments', none: 'No comment in the deck.', open: 'open', closed: 'closed', quit: 'Leave', panel: 'Threads', moved: 'marker put back where the comment was made (the element changed)',
    eTitle: 'Edit a text', eSearch: 'Search a text in the slide sources…', eFind: 'Search', eNone: 'No string of the slide sources matches. Try the search.', eClicked: 'Clicked text', eSource: 'Source string', eNew: 'New text (as written in the source)',
    ePreview: 'See the change', eWill: 'What will be written', eBefore: 'before', eAfter: 'after', eWrite: 'Write and rebuild the slide', eBack: 'Back', eCancel: 'Cancel', eDone: 'Written and rebuilt. Review with git diff:', eBusy: 'Writing and rebuilding…', eExact: 'exact', ePartial: 'partial', eClose: 'Close',
    eNote: 'The labels of the deck header come from the site catalog: run "npm run build" to refresh them.' },
};
const KIT = {
  'Comments': 'Commentaires', 'All': 'Tous', 'Open': 'Ouverts', 'Resolved': 'Fermés', 'Mine': 'Les miens', 'All threads': 'Tous les fils', 'No matching threads': 'Aucun fil',
  'Select text or click an element in Review mode to start a thread.': 'Cliquez un élément du slide, ou tracez un rectangle, pour ouvrir un fil.', 'Unread': 'Non lu', 'Close comments panel': 'Fermer le panneau',
  'Resolve': 'Fermer', 'Reopen': 'Rouvrir', 'Edit comment': 'Modifier le commentaire', 'Delete comment': 'Supprimer le commentaire', 'Save': 'Enregistrer', 'Cancel': 'Annuler',
  'Comment resolved. Reopen to reply.': 'Fil fermé. Rouvrir pour répondre.', 'Reply…': 'Répondre…', 'Reply': 'Répondre', 'Reply to thread': 'Répondre au fil', 'Add a comment…': 'Ajouter un commentaire…',
  'Comment': 'Commenter', 'Comment body': 'Texte du commentaire', 'Cmd/Ctrl+Enter to submit · Esc to cancel': 'Ctrl+Entrée pour envoyer · Échap pour annuler', 'Cmd/Ctrl+Enter to submit': 'Ctrl+Entrée pour envoyer',
  'Comment cannot be empty.': 'Le commentaire est vide.', 'No unattached threads': 'Aucun fil détaché', 'All comment threads are currently anchored to the document.': 'Tous les fils sont rattachés au slide.',
  'Original location removed': 'Emplacement d’origine introuvable', 'Unattached': 'Détaché', 'Add comment': 'Commenter', 'Comment pins': 'Repères de commentaires', 'Thread resolved.': 'Fil fermé.', 'Thread reopened.': 'Fil rouvert.',
  'Reply posted.': 'Réponse envoyée.', 'Comment thread created.': 'Fil créé.', 'Action failed. Please try again.': 'Action impossible. Réessayez.', 'comment': 'commentaire', 'comments': 'commentaires', 'Filter comment threads': 'Filtrer les fils',
  'Unattached threads': 'Fils détachés', 'Orphaned threads': 'Fils détachés', 'Re-anchor': 'Rattacher', 'Back to threads': 'Retour aux fils', 'Back': 'Retour', 'edited': 'modifié', 'Edited': 'Modifié', 'Delete': 'Supprimer', 'Edit': 'Modifier', 'Close': 'Fermer',
  'Discard draft': 'Abandonner le brouillon', 'Keep editing': 'Continuer', 'You have an unsaved comment draft. Discard it and exit review mode?': 'Un commentaire n’est pas envoyé. L’abandonner et quitter le mode commentaire ?', 'Open thread': 'Ouvrir le fil',
};
const RULES = [
  [/^Region \((\d+)%, (\d+)%\)$/, 'Zone ($1 %, $2 %)'], [/^(\d+) comments?$/, (m, n) => n + (n === '1' ? ' commentaire' : ' commentaires')], [/^No threads match the "(\w+)" filter\.$/, 'Aucun fil pour ce filtre.'],
  [/^Thread (\d+), (\d+) comments?(.*)$/, (m, a, b, rest) => 'Fil ' + a + ', ' + b + ' commentaire' + (b === '1' ? '' : 's') + rest.replace(' unread', ' non lu').replace(', resolved', ', fermé').replace(", on '", ", sur '")],
  [/^(\d+) open$/, '$1 ouverts'], [/^(\d+) unattached$/, '$1 détachés'], [/^Open thread (.*)$/, 'Ouvrir le fil $1'], [/^Comment thread (.*)$/, 'Fil $1'],
];
const fr = (s) => { const t = s.trim(); if (!t) return null; if (KIT[t] !== undefined) return s.replace(t, KIT[t]); for (const [re, to] of RULES) if (re.test(t)) return s.replace(t, t.replace(re, to)); return null; };
// In both languages: an element anchor is labelled by the kit with its raw `#<aid>`; the deck's aid starts with the element's text.
const pretty = (s) => s.replace(/^(\s*)#(.+?) \| [\s\S]*?(\s*)$/, '$1« $2 »$3').replace(/on '#(.+?) \| [^']*'/, "on '$1'");
// The kit uses one word for a filter tab and for the state of one thread: singular outside the filter tabs.
const ONE = { Open: 'Ouvert', Resolved: 'Fermé' };
const tr = (en, l, node) => { const p = pretty(en), t = p.trim(); if (l === 'fr' && ONE[t] && node && node.parentElement && !node.parentElement.closest('.st-review-panel__filter-tab')) return p.replace(t, ONE[t]); return l === 'fr' ? (fr(p) ?? p) : p; };
const ATTRS = ['aria-label', 'placeholder', 'title'];
/** Keeps the kit mounted under `root` in the language returned by `lang()`; returns a function that stops. */
export function localize(root, lang) {
  const orig = new WeakMap(), origAttr = new WeakMap(); let busy = false;
  function text(n) { const cur = n.data, o = orig.get(n); const en = o && o.shown === cur ? o.en : cur; const out = tr(en, lang(), n); orig.set(n, { en, shown: out }); if (out !== cur) n.data = out; }
  function attrs(el) { let m = origAttr.get(el); for (const a of ATTRS) { if (!el.hasAttribute(a)) continue; const cur = el.getAttribute(a); if (!m) origAttr.set(el, (m = {})); const o = m[a]; const en = o && o.shown === cur ? o.en : cur; const out = tr(en, lang()); m[a] = { en, shown: out }; if (out !== cur) el.setAttribute(a, out); } }
  function pass() { busy = true; const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); for (let n = w.currentNode; n; n = w.nextNode()) { if (n.nodeType === 3) { const p = n.parentElement; if (p && !p.closest('[data-rv-raw],textarea')) text(n); } else if (n.nodeType === 1 && !n.closest('[data-rv-raw]')) attrs(n); } busy = false; }
  const mo = new MutationObserver(() => { if (busy) return; pass(); mo.takeRecords(); });
  mo.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  pass();
  return { refresh: pass, stop: () => mo.disconnect() };
}
