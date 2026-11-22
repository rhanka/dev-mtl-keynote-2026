# Slide « Ma bio » : éléments de décision

Livrable : `slides/bio/dist/bio.html` (un seul fichier, 1,1 Mo, hors ligne). Trois mises en scène de la même
histoire dans le même fichier, sélecteur `1 2 3` dans l'en-tête (ou touche `V`). Même en-tête que les deux
autres slides : logo dev/mtl, « MY BIO », 1994 2002 2008 2016 2022 2025 2026, EN | FR.

## 1. Les trois animations

Éléments communs aux trois :

- Départ à l'arrêt sur la couverture du Haykin 1994 plein écran, centrée. `Espace` ou `→` lance.
- Un seul personnage dessiné (inspiré de la photo dev/mtl : cheveux bruns courts, sourcils marqués, barbe de
  trois jours à partir de 2016), six tenues : t-shirt orange à 17 ans, chemise claire 2002, costume et
  cravate 2008, pull 2016, blazer marine et chemise bleue 2022, hoodie orange 2025-2026.
- Chaque période dépose une caisse sur la pile. En 2025-2026, des petites boîtes tombent sur le tempo :
  une boîte = 500 commits (seule grandeur représentée en hauteur) ; les paquets npm publiés dans le mois sont
  affichés en nombre (« +58 »), jamais empilés avec les commits ; date de collecte affichée (« as of 22 Nov 2026 ·
  incl. agent-written commits ») ; au rythme des vrais chiffres mensuels
  (lent en 2025, emballement mai-juillet 2026, creux août-septembre, pic en octobre, novembre partiel).
- Image finale : titre « How? A factory. / Humans decide. Agents build. » pour passer la main au slide usine.
- Musique : partition originale générée en direct (WebAudio, 120 bpm), coupée par défaut, touche `M`.
- Articles clés de l'époque : touche `K`, coupé par défaut, liens cliquables, liste issue de
  `slides/journee/data/timeline.json` (mêmes dates et titres que la frise du slide journée).

### Animation 1 : « The tower » (60 s) — recommandée

Scène fixe : le personnage et la saynète à gauche, la pile à droite, grand millésime et titre en haut.

| Temps | À l'écran | Ce que tu dis |
|---|---|---|
| 0 s (arrêt) | Couverture du Haykin plein écran | « Tout commence par un livre. » |
| 0-3 s | Le livre rétrécit et atterrit dans les mains du garçon de 17 ans ; « 1994 · An inspiring book, at 17 » | « 1994, j'ai 17 ans, et ce livre : Simon Haykin, Neural Networks. » |
| 3-7 s | Le livre s'ouvre, trois chiffres manuscrits montent dans la bulle de pensée, le réseau s'allume, reconnaît le 7 | « Dedans, des chiffres écrits à la main qu'une machine apprend à lire. » |
| 7-9 s | L'ampoule s'allume, « A passion is born », première caisse sur la pile | « C'est là que ça s'allume. » |
| 9-12 s | 2002 : toque de diplômé, « MSc in AI », « Armament engineer » | « 2002 : master IA, ingénieur de l'armement. » |
| 12-15 s | Bureau, écran avec forme d'onde : « Transcriber: speech → data » ; Cédric entre (silhouette générique, étiquette de nom) | « Un labo, où je rencontre Cédric. Premier dév : Transcriber, pour nourrir l'IA. » |
| 15-18 s | « Bonjour ! » / « Hello! », puis « We fund early ML for translation », « Aachen's F. J. Och → Google Translate » | « On finance les premiers ML sur la trad ; un ancien d'Aix-la-Chapelle ira faire Google Trad. » |
| 18-23 s | 2008 : cravate ; baie de serveurs, plan d'architecture, planning ; bateau (SI de la Marine), camion de pompiers | « Je bascule dans l'IT : la prod, l'architecture, le pilotage de programme. Avec une cravate. » |
| 23-26 s | Poste frontière, sans rebond, gris, « during the attacks » ; le personnage reste immobile | « Et les policiers aux frontières, pendant les attentats. » (ton posé) |
| 26-31 s | 2016 : la cravate s'envole ; caisses TensorFlow (2015) et PyTorch (2016), feuille « Transformers, 2017 » qui se gribouille | « Lab IA de l'Intérieur. TensorFlow est libéré, PyTorch arrive. Premiers émois sur les transformeurs : pas assez mûrs pour rédiger les notes de service. » |
| 31-36 s | « Open source · code in the open », puis balance de la justice, feuilles qui s'envolent vers « Court decisions, released as open data » | « Puis la Justice : encore du NLP, et on libère en open data les décisions de justice. » |
| 36-39 s | 2022 : debout sur l'avion, de la France à Montréal (feuille d'érable) | « 2022 : je traverse l'Atlantique et je m'installe à Montréal. » |
| 39-43 s | Trois boîtes : Bombardier, A220, Airbus ; la boîte A220 se détache de Bombardier et rejoint Airbus (aucune fusion) : « Architecture · A220 carve-out, Bombardier → Airbus », ampoule : « …and I pivot to AI, again » | « Architecture pour la séparation de l'A220, de Bombardier vers Airbus, et je pivote à nouveau vers l'IA. » |
| 43-49 s | 2025 : enseigne « Sent Tech », « Freelance · mid-2025 », avion, compteur qui monte à 3 011 commits en 2025, premières boîtes | « Mi-2025, freelance. Archi d'entreprise, IA autour des avions. J'étais à 3 000 commits par an. » |
| 49-58 s | 2026 : il danse, les boîtes pleuvent sur le tempo, la pile dézoome ; mois courant et quatre compteurs ; quatre réalisations apparaissent une à une | « Et puis j'ai changé de méthode. Regardez ce qui se passe en un an. » (laisser tourner) |
| 58-60 s | « In my spare time. Full time: agentic framework & factory, Airbus », titre final « How? A factory. » | « Sur mon temps libre. Comment ? C'est le sujet de ce matin. » |

- Force : la plus lisible du fond de la salle (un seul point d'attention à la fois, pile toujours visible avec ses
  intitulés), tient en 60 s, la séquence finale est la plus proche de l'esprit « boîtes qui s'empilent ».
- Objection principale : scène fixe, donc moins de mouvement que la version route pendant les 45 premières secondes.

### Animation 2 : « The road » (75 s)

Même contenu, autre mise en scène : il marche d'une période à l'autre en tirant un chariot ; les décors défilent,
un panneau annonce le millésime suivant, la pile voyage sur le chariot (millésimes seuls sur les caisses).

| Temps | Période | Différence avec l'animation 1 |
|---|---|---|
| 0-11 s | 1994 | identique, puis il se met en marche |
| 11-22,5 s | 2002 | le labo arrive par la droite, repart par la gauche |
| 22,5-32,5 s | 2008 | idem ; le poste frontière reste sans effet comique |
| 32,5-45 s | 2016 | idem |
| 45-54 s | 2022 | le vol au-dessus de l'océan |
| 54-62 s | 2025 | premières boîtes sur le chariot |
| 62-75 s | 2026 | il s'arrête, les boîtes pleuvent sur le chariot, la pile dézoome |

- Force : la plus « dessin animé », impression de trajet de vie, le chariot rend l'accumulation concrète.
- Objection principale : 75 s, et les intitulés de la pile ne sont plus lisibles (millésimes seulement) ; les
  1,3 s de marche entre deux périodes sont du temps sans information.

### Animation 3 : « The ledger » (45 s)

Version courte et factuelle : une ligne par période à gauche (millésime + intitulé), petit théâtre à droite où se
jouent les mêmes saynètes sans étiquettes ; à partir de 2025 le théâtre laisse place à un histogramme mensuel de
boîtes de commits (janvier 2025 à novembre 2026, paquets npm du mois en « +N » sous l'axe), aux quatre
réalisations et aux compteurs.

| Temps | Période |
|---|---|
| 0-7,5 s | 1994 (livre plein écran, puis saynète accélérée) |
| 7,5-13 s | 2002 |
| 13-18 s | 2008 |
| 18-24 s | 2016 |
| 24-29 s | 2022 |
| 29-34 s | 2025 |
| 34-45 s | 2026 : colonnes mensuelles, compteurs, phrase Airbus, titre final |

- Force : 45 s, l'accélération puis la décélération se lisent directement mois par mois ; la mieux adaptée si tu
  préfères parler par-dessus en mode pas à pas (`H`).
- Objection principale : la moins ludique, saynètes petites (le personnage fait 200 px), on perd l'effet « pile ».

### Recommandation

Animation 1 (« The tower ») par défaut, musique activée à partir de 2025 si la salle s'y prête, mode
automatique. Garder l'animation 3 en secours si l'ouverture prend du retard (15 s de moins). Les trois restent
dans le fichier : le choix peut se faire sur scène.

## 2. Formulations : variantes proposées

| Sujet | Sur le slide | Variante | Pourquoi |
|---|---|---|---|
| MNIST en 1994 | « handwritten digits · Yann LeCun, 1989 » (LeCun et al., « Backpropagation Applied to Handwritten Zip Code Recognition », Neural Computation, déc. 1989 : vrai en 1994) | « MNIST » | Anachronisme probable aux yeux de la salle : le jeu MNIST a été assemblé « avant l'été 1994 » (Yadav & Bottou 2019, cité par Wikipédia) mais publié sous ce nom en 1998 (LeCun, Bottou, Bengio, Haffner). Les chiffres postaux USPS datent de 1988-1989 (LeCun et al.). Le texte de l'édition 1994 n'a pas été lu. L'image demandée (chiffres dans la bulle) est conservée telle quelle. |
| Google et Aix-la-Chapelle | « Aachen's F. J. Och → Google Translate » | « Google hires from Aachen → Google Translate » | Aucune source ne documente un rachat du laboratoire. Documenté : Franz Josef Och, doctorat RWTH Aachen 2002, ISI/USC 2002-2004, puis Google, architecte en chef de Google Translate (système statistique en ligne en 2006). |
| Financement | « We fund early ML for translation » | retirer la ligne | Qui finance et quoi : déclaration du propriétaire, non vérifiée. |
| Transcriber | « Transcriber: speech → data » | « TranscriberAG » | Transcriber existe depuis 1998 (DGA + LDC, Barras, Geoffrois, Wu, Liberman, LREC 1998). « Premier dév Transcriber » en 2002 : ton rôle exact est à préciser. |
| Frontière | « Border police » + « during the attacks », gris, sans rebond | retirer « during the attacks » | Passage sobre ; aucune date ni détail. |
| Open data justice | « Court decisions, released as open data » | ajouter « Judilibre, 2021 » | Lancement de Judilibre le 30 septembre 2021 (décisions de la Cour de cassation). Année non affichée tant que tu ne confirmes pas ta présence à cette date. |
| 2022 | « I settle in Montréal » | ajouter « VP, AI expert · CGI » | Figure dans ta bio dev/mtl, pas dans ta demande. |
| Airbus | « Full time: agentic framework & factory, Airbus » | — | Mention seule, sans détail, comme confirmé. |
| Étincelle | ampoule | cœur | `data/config.json` : `"spark": "heart"`. |
| Réalisation immobilier | « Real-estate app · 415 kSLOC · 30 h billed » | « ≈ 500 kSLOC with docs » | Mesuré : 414 675 lignes de code, 492 069 avec la documentation Markdown. |
| Design system | « 216 components · 5 frameworks, 151 themes » | « 300 components, 4 languages » | Mesuré, voir tableau des chiffres. |

## 3. Frise des faits

| Affirmation | Statut | Source / remarque |
|---|---|---|
| 1994, 17 ans, le livre de Haykin | déclaration du propriétaire | — |
| Haykin, *Neural Networks: A Comprehensive Foundation*, 1re édition 1994, Macmillan, ISBN 0-02-352761-7 | vérifié | https://archive.org/details/neuralnetworksco00hayk ; https://openlibrary.org/books/OL1418264M (2e édition : Prentice Hall, 1999) |
| MNIST présent dans le livre de 1994 | à confirmer | voir variantes ; libellé « handwritten digits » |
| 2002 : master IA, ingénieur de l'armement | déclaration du propriétaire | sent-tech.ca : « Polytechnique, ENSTA, Master IA », « Ex-Colonel (Ingénieur de l'Armement) » |
| Rencontre de Cédric dans ce labo ; NLP et traduction automatique | déclaration du propriétaire | dev-mtl.ca (Organizing team) écrit « Cedric L'Homme », sans accent ; le slide écrit « Cédric L'Homme » : graphie à confirmer |
| Transcriber, outil libre de la DGA pour annoter la parole | vérifié | https://trans.sourceforge.net/ ; LREC 1998 (Barras, Geoffrois, Wu, Liberman) |
| « Premier dév Transcriber », premiers travaux de ML pour l'adapter | déclaration du propriétaire | rôle exact à confirmer (ton GitHub porte un fork de `transcriber-ag`) |
| « On finance les premiers ML sur la trad » | déclaration du propriétaire | non vérifié |
| « Google rachète le laboratoire de l'université d'Aachen » | contredit par les sources | Och : https://en.wikipedia.org/wiki/Franz_Josef_Och ; https://research.google/blog/statistical-machine-translation-live/ . Reformulé. |
| 2008 : bascule dans l'IT ; SI de la Marine, pompiers, policiers aux frontières pendant les attentats | déclaration du propriétaire | « attendants » lu comme « attentats » ; l'année 2008 vient de l'en-tête demandé : à confirmer comme année de bascule |
| 2016 : Lab IA de l'Intérieur (policiers, pompiers, sécurité routière) | déclaration du propriétaire | l'année 2016 vient de l'en-tête : à confirmer |
| TensorFlow libéré par Google | vérifié | 9 novembre 2015 : https://opensource.googleblog.com/2015/11/tensorflow-googles-latest-machine.html (donc avant 2016 : affiché « 2015 ») |
| PyTorch | vérifié | première version en septembre 2016 : https://en.wikipedia.org/wiki/PyTorch |
| Transformeurs | vérifié | « Attention Is All You Need », 12 juin 2017 : https://arxiv.org/abs/1706.03762 |
| Passage à la Justice, open data des décisions de justice | déclaration du propriétaire + vérifié pour le fait public | Judilibre, 30 septembre 2021 : https://www.data.gouv.fr/datasets/api-judilibre ; année de ton arrivée et de ton départ : à confirmer |
| 2022 : installation au Canada | déclaration du propriétaire | concorde avec la bio dev/mtl |
| Architecture pour la séparation / le transfert de l'A220, de Bombardier vers Airbus | déclaration du propriétaire (date : la sienne, 2022) | c'est une séparation avec transfert, pas une union : trois boîtes, l'A220 passe de Bombardier à Airbus. Histoire publique : Airbus prend le contrôle du programme CSeries le 1er juillet 2018, renommé A220 le 10 juillet 2018 (https://en.wikipedia.org/wiki/Airbus_A220, https://www.cbc.ca/1.4740345) ; sortie complète de Bombardier annoncée en février 2020 (date non confirmée mot pour mot par les sources lues). Aucun détail sur son travail. |
| Freelance mi-2025, Sent Tech | déclaration du propriétaire | sent-tech.ca |
| Framework et usine agentique d'Airbus, à temps plein | déclaration du propriétaire | mention seule, confirmée par toi ; aucun dépôt, document ou compte Airbus n'a été ouvert |
| Ancienneté en IA | écart à signaler | sent-tech.ca : « 23 ans d'expertise » ; bio dev/mtl : « il y a 25 ans ». Rien n'est affiché sur le slide. |
| CV | source manquante | aucun fichier CV trouvé par nom dans le dossier personnel ; LinkedIn non utilisé |

Personnes réelles représentées : Cédric L'Homme uniquement, silhouette générique grise sans visage, avec une
étiquette de nom : accord de Cédric à obtenir. Franz Josef Och est cité par son nom, sans dessin.

## 4. Chiffres 2025-2026 : ton chiffre, la mesure, la méthode

Collecte du 22 novembre 2026, script `data/collect.mjs`, résultats bruts dans `data/raw/`.

| Indicateur | Ton chiffre | Mesuré | Remarque |
|---|---|---|---|
| Commits 2025 | 3 000 / an | 3 011 | dont 1 946 dans `nc-dataiku` (janvier-mars 2025) |
| Commits 2026 (au 22 nov.) | — | 37 116 | pic : octobre 10 064 ; novembre partiel 7 588 |
| Lignes de code, fin déc. 2025 | — | 61 988 | dépôts publics clonés localement |
| Lignes de code, 22 nov. 2026 | — | 3 989 958 | dont 1 463 993 dans des fichiers de test ; + 493 085 lignes de Markdown non comptées |
| Paquets npm publiés | — | 102 | 99 sous `@sentropic/`, plus `mistral-ocr`, `graphifyy`, `faster-whisper-ts` ; 1 792 versions ; 37 des 102 (36 %) sont des thèmes du design system, dont 32 publiés en juin 2026 |
| Téléchargements npm cumulés | — | 2 461 682 | robots, miroirs et CI inclus |
| Application immobilière | 500 kSLOC, 30 h facturées | 414 675 lignes de code (492 069 avec Markdown) | `rhanka/radar-immobilier` ; « 30 h facturées » : déclaration du propriétaire, non vérifiable depuis le code |
| Design system | 300 composants, 4 langages | 216 composants au catalogue, 5 frameworks, 151 thèmes | fichiers de composants : Svelte 246, Vue 246, Angular 231, React 217, Preact 216 ; ta bio dev/mtl dit « plus de 200 composants et 130 thèmes » |
| Framework agentique | h2a | dépôt public `rhanka/h2a`, 3 277 commits, 572 846 lignes de code | — |
| Lib de graphe (mémoire agentique, extraction) | engram | dépôt public `rhanka/engram`, 1 883 commits ; `@sentropic/graph` 237 457 téléchargements | — |

Commits par mois (2025) : janv. 813, févr. 179, mars 974, avr. 18, mai 102, juin 28, juil. 53, août 119,
sept. 14, oct. 229, nov. 209, déc. 273. (2026) : janv. 327, févr. 430, mars 661, avr. 524, mai 3 541,
juin 4 626, juil. 3 961, août 2 671, sept. 2 723, oct. 10 064, nov. 7 588 (au 22).
Nouveaux paquets npm par mois en 2026 : avr. 3, mai 23, juin 58, juil. 3, août 2, sept. 1, oct. 7, nov. 5.

Méthode :

- Dépôts : 44 dépôts publics du compte GitHub `rhanka`, non-forks, poussés depuis le 1er janvier 2025.
  Exclus : 22 dépôts privés (dont tous les dépôts clients, jamais ouverts), 93 forks, 9 dépôts inactifs
  depuis 2025, les dépôts d'organisations.
- Commits : branche par défaut uniquement, telle que GitHub la liste aujourd'hui (l'historique réécrit n'est
  donc pas compté), date d'auteur, dédoublonnés par SHA entre dépôts (256 doublons retirés), comptés quand
  l'auteur est le compte `rhanka` ou l'un des noms d'auteur git « Fabien Antoine », « antoinefa », « rhanka ».
  Exclus : 3 009 commits de robots, 869 d'autres auteurs. Inclus : 4 426 commits de fusion.
- Les commits à ton nom incluent ceux écrits par tes agents : git ne les distingue pas.
- Lignes de code : lignes non vides, commentaires compris, des fichiers source (ts, tsx, js, svelte, vue, py,
  rs, css, html, sql, sh…) dans l'arbre de fin de mois de la branche par défaut. Exclus : `node_modules`,
  `dist`, `build`, `vendor`, `generated`, `fixtures`, `data`, fichiers de verrouillage, `.min.*`, `.map`,
  `.d.ts`, fichiers de plus de 1 Mo, de plus de 20 000 lignes ou minifiés. Clones et worktrees d'un même
  dépôt comptés une seule fois. 14 petits dépôts sans clone local ne sont pas mesurés ; 5 clones sont en
  retard sur GitHub (agent-os, chandra-npu, dataviz, openerp, public-domaine-mystery-sagas-pack).
- npm : paquets dont la fiche du registre pointe vers un dépôt compté ou qui sont dans le scope
  `@sentropic` ; téléchargements par mois via api.npmjs.org.

## 5. À confirmer par toi

1. Animation retenue (recommandation : 1).
2. « handwritten digits » plutôt que « MNIST ».
3. La reformulation « Aachen's F. J. Och → Google Translate » et la ligne « We fund early ML for translation ».
4. Ton rôle exact sur Transcriber (ou TranscriberAG).
5. Les années 2008 et 2016 comme années de bascule ; l'année de l'open data justice (afficher 2021 ou non).
6. Graphie « Cédric L'Homme » et accord de Cédric pour apparaître en silhouette nommée.
7. Chiffres affichés : 415 kSLOC et 216 composants / 5 frameworks / 151 thèmes (mesurés) plutôt que 500 kSLOC et
   300 composants / 4 langages ; « 30 h billed » reste ta déclaration.
8. Le compteur 2025 inclut 1 946 commits du dépôt `nc-dataiku` : à garder ou à écarter.
9. Ampoule ou cœur.
10. Couverture du livre : numérisation Internet Archive de l'édition 1994 (1291 × 1918 px, nette en plein
    écran 1080p). La couverture appartient à l'éditeur ; crédit discret dans le panneau des articles. Une photo
    de ton exemplaire peut la remplacer (`data/config.json`, clé `cover`).
11. Musique : le clip « Look what I can do » n'a pas été retrouvé ; merci d'en donner le lien. Sa musique
    est protégée : la diffuser dans une captation publiée sur YouTube expose la vidéo à une revendication de
    droits (blocage, coupure du son ou démonétisation). La partition intégrée est originale ; un fichier audio
    dont tu détiens les droits peut être branché (`config.json`, clé `audio`).
