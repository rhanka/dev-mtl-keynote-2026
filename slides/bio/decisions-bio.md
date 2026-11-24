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
- Chaque période dépose une caisse sur la pile. Dans la tour et la route, la production est montrée par des empilements
  symboliques, sans aucun nombre, sur toute la largeur des caisses (décision du propriétaire du 23 novembre 2026 : « la
  première version était plus symbolique et j'aimais mieux. moins de chiffres inutiles et plus l'effet de
  démultiplication »).
- Unité des boîtes, décision du propriétaire du 23 novembre 2026, qui remplace « une boîte = 200 commits » (« je
  penserais au contraire trouver un KPI représentatif de commit + SLOCs pour marquer encore plus la différence. on
  ferait sur 2026 une vision lissée exponentielle de la productivité, pas la vraie production au mois », puis « ok pour
  ta proposition ») : **une boîte = une unité d'un indice de production = un an de ma production avant l'IA**. L'indice
  est la moyenne géométrique de (commits ÷ référence) et de (lignes encore en place ÷ référence), la référence étant la
  moyenne annuelle 2017-2024. Détail, chiffres et limites : section 4 bis. Légende : « ▭ = 1 an de ma production avant
  l'IA · agents inclus · étiquette = open source ».
  - 2017-2021 : un seul empilement sur la caisse 2016, sans dates intermédiaires : 6 boîtes (somme des indices 6,17).
  - 2022-2024 : un seul empilement sur la caisse 2022 : 1 boîte (somme des indices 1,49).
  - 2025 puis 2026 : un seul empilement continu sur la caisse 2025 : 5 boîtes (indice 4,77) puis 127 boîtes (indice
    127,1 au 23 novembre). Les boîtes de 2026 ne suivent pas la production réelle de chaque mois : elles sont réparties
    le long de l'exponentielle lissée (ajustement log-linéaire de l'indice mensuel) ; la cadence de chute est décrite
    en section 4 quater (elle n'est plus à durée égale par mois) : 1, 2, 2, 3, 5, 7, 10, 14, 20, 30 puis 33 boîtes de janvier à novembre (novembre
    compté pour 23 jours sur 30). À gauche : « 2026 » là où tombe sa première boîte, puis le nom des mois qui ouvrent
    une rangée (mars, mai à novembre).
  - Rangées de 8 boîtes dans la tour et sur le chariot (`boxesPerRow` dans `data/story.json`). Les fenêtres de temps par
    période sont inchangées (tour : 2017-2021 de 29,0 à 34,75 s, 2022-2024 de 39,25 à 41,75 s, 2025 de 45,75 à 48,75 s,
    2026 de 49,9 à 58,5 s ; depuis la section 4 quater, 2026 va de 49,75 à 57,0 s).
  - Historique : « 200 commits » par boîte (49 + 15 + 18 + 186 boîtes), et avant cela une unité à 1 000 commits pour 2026,
    retirée (« tu as abandonné le côté stacking qui montrait bien le changement d'échelle »).
  - Une ligne de texte, pas un graphique, donne l'équivalent en effort : « 4.0 M de lignes de code de 2026 en place :
    l'équivalent de ~27 000 mois-personne (COCOMO II) » (tour : en bas à gauche ; route : en bas à droite ; à partir du
    milieu de la période 2026).
  - Le registre (animation 3, version factuelle) n'est pas modifié : colonnes exactes de commits par année et par mois,
    valeurs écrites, « +N », échelle propre (500 commits, `ledgerCommitsPerBox`), légende « = 500 commits ». Il reste
    cohérent avec lui-même (il compte des commits, pas l'indice) ; à confirmer par le propriétaire s'il doit passer à
    l'indice lui aussi.
  - Le panneau de chiffres de 2026 (commits, lignes de code, paquets npm, téléchargements) n'est pas modifié : il porte
    sa propre source (« git, dépôts publics ») et ne contredit pas l'indice (voir 4 bis).
- Projets open source : petites étiquettes jaunes pointues (aucun nombre), le nom seul, toutes de la même taille, plus
  petites que les caisses (« Transcriber et autres projets = meme taille (petite que les autres), tu peux mettre
  sentropic, engram, h2a, canevas (pour design system) »), en colonne à côté de la caisse de leur période :
  Transcriber (2002) ; matchID, HistoVec, Judilibre (2016) ; Sentropic, Engram, h2a, Canevas (2025, apparaissent en
  2026). Légende : « ▭ = 1 an de ma production avant l'IA · agents inclus », puis « étiquette = open source » (le registre garde « = 500 commits » et « +N »).
- Caisse 2002, demande du propriétaire (« Je mettrais ici Lab IA NLP Trad ») : « Lab IA · NLP · trad » (anglais :
  « AI lab · NLP · translation »). La caisse 2016 reste « Lab IA · open source » ; le titre de la période 2002 reste
  « Master IA · ingénieur de l'armement », comme la narration.
- Image finale : titre « How? A factory. / Humans decide. Agents build. » pour passer la main au slide usine.
- Musique : partition originale générée en direct (WebAudio, 120 bpm), coupée par défaut, touche `M`.
- Articles clés de l'époque : touche `K`, coupé par défaut, liens cliquables, liste issue de
  `slides/journee/data/timeline.json` (mêmes dates et titres que la frise du slide journée).

### Animation 1 : « The tower » (60 s)

Scène fixe : le personnage et la saynète à gauche, la pile à droite, grand millésime et titre en haut.

| Temps | À l'écran | Ce que tu dis |
|---|---|---|
| 0 s (arrêt) | Couverture du Haykin plein écran | « Tout commence par un livre. » |
| 0-3 s | Le livre rétrécit et atterrit dans les mains du garçon de 17 ans ; « 1994 · An inspiring book, at 17 » | « 1994, j'ai 17 ans, et ce livre : Simon Haykin, Neural Networks. » |
| 3-7 s | Le livre s'ouvre, trois chiffres manuscrits montent dans la bulle de pensée, le réseau s'allume, reconnaît le 7 | « Dedans, des chiffres écrits à la main qu'une machine apprend à lire. » |
| 7-9 s | L'ampoule s'allume, « A passion is born », première caisse sur la pile | « C'est là que ça s'allume. » |
| 9-12 s | 2002 : toque de diplômé, « MSc in AI », « Armament engineer » | « 2002 : master IA, ingénieur de l'armement. » |
| 12-15 s | Bureau, écran avec forme d'onde : « Transcriber · open source » ; Cédric entre (corps dessiné, photo d'organisateur en médaillon, étiquette de nom) | « Un labo, où je rencontre Cédric. Premier dév : Transcriber, pour nourrir l'IA. » |
| 15-18 s | « Bonjour ! » / « Hello! », puis « We fund early ML for translation », « Aachen's F. J. Och → Google Translate » | « On finance les premiers ML sur la trad ; un ancien d'Aix-la-Chapelle ira faire Google Trad. » |
| 18-23 s | 2008 : cravate ; baie de serveurs, plan d'architecture, planning ; bateau (SI de la Marine), camion de pompiers | « Je bascule dans l'IT : la prod, l'architecture, le pilotage de programme. Avec une cravate. » |
| 23-26 s | Poste frontière, sans rebond, gris, « during the attacks » ; le personnage reste immobile | « Et les policiers aux frontières, pendant les attentats. » (ton posé) |
| 26-31 s | 2016 : la cravate s'envole ; caisses TensorFlow (2015) et PyTorch (2016), feuille « Transformers, 2017 » qui se gribouille | « Lab IA de l'Intérieur. TensorFlow est libéré, PyTorch arrive. Premiers émois sur les transformeurs : pas assez mûrs pour rédiger les notes de service. » |
| 31-36 s | « Open code since 2017: matchID, HistoVec, Judilibre », puis balance de la justice, feuilles qui s'envolent vers « Court decisions · open data · Judilibre » ; l'empilement 2017-2021 se pose sur la caisse 2016, les étiquettes matchID, HistoVec, Judilibre s'y accrochent | « Du code ouvert dès 2017 : matchID, HistoVec. Puis la Justice : encore du NLP, et on libère en open data les décisions de justice, avec Judilibre. » |
| 36-39 s | 2022 : debout sur l'avion, de la France à Montréal (feuille d'érable) | « 2022 : je traverse l'Atlantique et je m'installe à Montréal. » |
| 39-43 s | Trois boîtes : Bombardier, A220, Airbus ; la boîte A220 se détache de Bombardier et rejoint Airbus (aucune fusion) : « Architecture · A220 carve-out, Bombardier → Airbus », ampoule : « …and I pivot to AI, again » | « Architecture pour la séparation de l'A220, de Bombardier vers Airbus, et je pivote à nouveau vers l'IA. » |
| 43-49 s | 2025 : enseigne « Sent Tech », « Freelance · mid-2025 », avion ; neuf barres étiquetées, 2017 à 2025, les bonnes années (2020, 2021, 2025) en orange, avec « Mon rythme avant l'IA, les bonnes années : environ 3 000 commits par an » et en petit « 2020, 2021, 2025 : moyenne 3 344 · source : GitHub, dépôts publics » | « Mi-2025, freelance. Archi d'entreprise, IA autour des avions. Mon rythme avant l'IA, les bonnes années : environ 3 000 commits par an. » |
| 49-58 s | 2026 : il danse, les boîtes pleuvent sur le tempo, la pile dézoome ; mois courant et quatre compteurs (« 37 116 commits en 2026 », jamais additionnés aux années précédentes) ; quatre réalisations apparaissent une à une | « Et puis j'ai changé de méthode. Entre 2025 et 2026, ma production a été multipliée par plus de dix, agents inclus. » (laisser tourner) |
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
jouent les mêmes saynètes sans étiquettes ; à partir de 2025 le théâtre laisse place à des colonnes de boîtes dans
l'unité de l'indice (une boîte = une année de sa production avant l'IA, décision du 23 nov., 4 ter) : une colonne par
année de 2017 à 2025 (indice sous l'année, dernière boîte partielle), avec dessous « Mon rythme avant l'IA : 1 = une
année de production » et la ligne « moyenne 2017–2024 · source : git, tout mon code hors clients », puis une colonne
par mois de 2026 (valeur au-dessus, paquets npm du mois en « +N » sous l'axe), les quatre réalisations et les
compteurs. Les étiquettes de publications sont dans les lignes de gauche. Jusqu'au 23 nov. ces colonnes comptaient
des commits (une boîte = 500 commits).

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

### Choix du propriétaire

« Pour l'animation on va garder les 3 » : les trois mises en scène restent dans le fichier (60, 75 et 45 s),
sélecteur `1 2 3` ou touche `V` sur scène, message `anim` depuis le deck. Par défaut : animation 1 (« The tower »).

## 2. Formulations : variantes proposées

| Sujet | Sur le slide | Variante | Pourquoi |
|---|---|---|---|
| MNIST en 1994 | « handwritten digits · Yann LeCun, 1989 » (LeCun et al., « Backpropagation Applied to Handwritten Zip Code Recognition », Neural Computation, déc. 1989 : vrai en 1994) | « MNIST » | Anachronisme probable aux yeux de la salle : le jeu MNIST a été assemblé « avant l'été 1994 » (Yadav & Bottou 2019, cité par Wikipédia) mais publié sous ce nom en 1998 (LeCun, Bottou, Bengio, Haffner). Les chiffres postaux USPS datent de 1988-1989 (LeCun et al.). Le texte de l'édition 1994 n'a pas été lu. L'image demandée (chiffres dans la bulle) est conservée telle quelle. |
| Google et Aix-la-Chapelle | « Aachen's F. J. Och → Google Translate » | « Google hires from Aachen → Google Translate » | Aucune source ne documente un rachat du laboratoire. Documenté : Franz Josef Och, doctorat RWTH Aachen 2002, ISI/USC 2002-2004, puis Google, architecte en chef de Google Translate (système statistique en ligne en 2006). |
| Financement | « We fund early ML for translation » | retirer la ligne | Qui finance et quoi : déclaration du propriétaire, non vérifiée. |
| Transcriber | « Transcriber · open source » | « TranscriberAG » | Transcriber existe depuis 1998 (DGA + LDC, Barras, Geoffrois, Wu, Liberman, LREC 1998). « Premier dév Transcriber » en 2002 : ton rôle exact est à préciser. |
| Frontière | « Border police » + « during the attacks », gris, sans rebond | retirer « during the attacks » | Passage sobre ; aucune date ni détail. |
| Open data justice | « Court decisions, released as open data » | ajouter « Judilibre, 2021 » | Lancement de Judilibre le 30 septembre 2021 (décisions de la Cour de cassation). Année non affichée tant que tu ne confirmes pas ta présence à cette date. |
| 2022 | « I settle in Montréal » | ajouter « VP, AI expert · CGI » | Figure dans ta bio dev/mtl, pas dans ta demande. |
| Airbus | « Full time: agentic framework & factory, Airbus » | — | Mention seule, sans détail, comme confirmé. |
| Étincelle | ampoule | cœur | `data/config.json` : `"spark": "heart"`. |
| Réalisation immobilier | « Real-estate app · 415 kSLOC · 30 h billed » | « ≈ 500 kSLOC with docs » | Mesuré : 414 675 lignes de code, 492 069 avec la documentation Markdown. |
| Design system | « Design system · plus de 300 composants · Svelte, React, Vue, Angular » | ajouter « 150 thèmes » (compté, non affiché faute de place) | Recompté sur la branche publique `main`, voir tableau des chiffres. |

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

Personnes réelles représentées : Cédric L'Homme uniquement. Demande du propriétaire (« met la vraie tete de cédric
sur cédirc stp ! ») : dans la saynète 2002 des trois animations, son visage est sa photo publique d'organisateur de
/dev/mtl (https://www.dev-mtl.ca/organizers/cedric-l-homme.jpeg, copiée dans `assets/cedric-l-homme.jpg`, 360 × 360),
recadrée en médaillon rond sans déformation, sur un corps dessiné de la même famille (hoodie vert, comme sur la
photo), avec l'étiquette « Cédric L'Homme ». La photo appartient à son auteur ou à /dev/mtl ; l'accord de Cédric
reste à obtenir. Pour revenir à la silhouette sans visage : `"colleaguePhoto": null` dans `data/config.json`.
Franz Josef Och est cité par son nom, sans dessin.

## 4. Chiffres 2025-2026 : ton chiffre, la mesure, la méthode

Collecte du 22 novembre 2026, script `data/collect.mjs`, résultats bruts dans `data/raw/`.

| Indicateur | Ton chiffre | Mesuré | Remarque |
|---|---|---|---|
| Commits par an, 2017 à 2025 | « 3 000 / an entre 2018 et 2025 » | 517 · 1 838 · 1 033 · 3 857 · 2 633 · 886 · 613 · 1 460 · 3 541 (2016 : 0, compte créé le 5 déc. 2016) | moyenne 2018-2025 : 1 983 / an ; au-dessus de 3 000 en 2020 et 2025 seulement. Historique des choix du propriétaire : d'abord « passe sous silence 2022 et 2023 […] 3000 c'est bien comme affichage », puis « Mon rythme normal […] = mon rythme "avant l'IA" », puis « tu mets pas mes commit 2016 2018 2019 ni 2022 2023 » : toutes les années 2017-2025 sont désormais affichées. Avec toutes les barres visibles, « environ 3 000 par an » comme constante contredirait l'image : la phrase porte le qualificatif « les bonnes années » et la petite ligne donne la moyenne de 2020, 2021 et 2025 (3 344). La phrase est dans `data/terms.json` (`v25.code`), les années de référence dans `tools/build.mjs` (`GOOD`) |
| Commits 2026 (au 22 nov.) | — | 37 116 (git) | par mois : 327 · 430 · 661 · 524 · 3 541 · 4 626 · 3 961 · 2 671 · 2 723 · 10 064 · 7 588 (novembre partiel) : accélération en mai-juin, ralentissement de juillet à septembre, puis une vague plus haute en octobre. Affiché « 37 116 commits en 2026 », « agents inclus », sans somme avec les années précédentes |
| Écart entre les deux sources en 2026 | — | GitHub : 47 945 (octobre 5 095, novembre 12 207) ; git : 37 116 (octobre 10 064, novembre 7 588) | cause non établie : des historiques ont été réécrits et poussés en force vers le 21 novembre 2026, l'attribution GitHub de 2026 est suspecte. Les deux fichiers bruts sont conservés (`data/raw/contrib.json`, `data/raw/commits.json`) |
| Lignes de code, fin déc. 2025 | — | 61 988 | dépôts publics clonés localement |
| Lignes de code, 22 nov. 2026 | — | 3 989 958 | dont 1 463 993 dans des fichiers de test ; + 493 085 lignes de Markdown non comptées |
| Paquets npm publiés | — | 102 | 99 sous `@sentropic/`, plus `mistral-ocr`, `graphifyy`, `faster-whisper-ts` ; 1 792 versions ; 37 des 102 (36 %) sont des thèmes du design system, dont 32 publiés en juin 2026 |
| Téléchargements npm cumulés | — | 2 461 682 | robots, miroirs et CI inclus |
| Application immobilière | 500 kSLOC, 30 h facturées | 414 675 lignes de code (492 069 avec Markdown) | `rhanka/radar-immobilier` ; « 30 h facturées » : déclaration du propriétaire, non vérifiable depuis le code |
| Design system | plus de 300 composants (dataviz compris), 4 frameworks : Vue, Svelte, Angular, React | 319 noms de composants distincts, 4 frameworks, 150 thèmes | dépôt public `rhanka/sent-tech-design-system`, branche par défaut `main`, commit `794f0d5` du 22 nov. 2026, arbre GitHub lu en lecture seule (`gh api git/trees`, récursif, non tronqué). 319 : noms distincts dans `packages/components-*` et `packages/dataviz-*` (svelte, react, vue, angular, preact), compte fait par le coordinateur ; affiché « plus de 300 ». L'index `packages/component-index/generated/component-index.json` liste 218 entrées UI et 4 frameworks (svelte, react, vue, angular). Thèmes : 150 dossiers `packages/theme-*` contenant un `package.json` (le paquet agrégé `packages/themes` non compté). Les anciens chiffres (216 / 5 / 151) venaient d'un clone local du 16 août 2026 sur une branche de travail, sans les paquets dataviz |
| Framework agentique | h2a | dépôt public `rhanka/h2a`, 572 846 lignes de code | — |
| Lib de graphe (mémoire agentique, extraction) | engram | dépôt public `rhanka/engram` ; `@sentropic/graph` 237 457 téléchargements | — |

Commits par mois (2025, GitHub) : janv. 932, févr. 196, mars 1 000, avr. 42, mai 206, juin 135, juil. 117, août 148,
sept. 29, oct. 230, nov. 223, déc. 283. (2026, git) : janv. 327, févr. 430, mars 661, avr. 524, mai 3 541,
juin 4 626, juil. 3 961, août 2 671, sept. 2 723, oct. 10 064, nov. 7 588 (au 22).
Dépôts publics principaux par année (source GitHub) : 2017 matchID ; 2018-2019 HistoVec (`histovec/histovec-beta`)
et matchID ; 2020 matchID et deces-ui ; 2021 matchID, deces-ui et Judilibre (`Cour-de-cassation/judilibre-*`) ;
2022-2023 matchID, deces-ui, dashlord, Judilibre ; 2024-2025 `rhanka/nc-dataiku` ; 2026 geo, radar-immobilier, h2a,
sentropic, design system, engram. Ces dépôts ancrent la période Intérieur (2017-2019) et la période Justice (2021).
Nouveaux paquets npm par mois en 2026 : avr. 3, mai 23, juin 58, juil. 3, août 2, sept. 1, oct. 7, nov. 5.

Méthode :

- Dépôts : 44 dépôts publics du compte GitHub `rhanka`, non-forks, poussés depuis le 1er janvier 2025.
  Exclus : 22 dépôts privés (dont tous les dépôts clients, jamais ouverts), 93 forks, 9 dépôts inactifs
  depuis 2025, les dépôts d'organisations.
- Commits, deux sources jamais additionnées, dites à l'écran en petit (« avant 2026 : GitHub ; 2026 : git, dépôts
  publics, au 22 nov. 2026 · agents inclus ») : les années 2017 à 2025 viennent de GitHub ; les mois de 2026
  viennent de git (branches par défaut des dépôts publics de `rhanka`, date d'auteur, dédoublonnés par SHA,
  noms d'auteur « Fabien Antoine », « antoinefa », « rhanka » ou compte `rhanka`, robots exclus).
- Méthode GitHub pour 2017-2025 : (GraphQL `contributionsCollection`,
  `commitContributionsByRepository`, compte `rhanka`, une requête par mois, aucun mois au plafond de 100 dépôts).
  Seuls les dépôts publics sont gardés, y compris ceux d'organisations (matchID-project, histovec,
  Cour-de-cassation) ; les dépôts privés sont écartés et aucun nom privé n'est conservé. GitHub compte les
  commits de la branche par défaut dont l'e-mail d'auteur est lié au compte. Pour 2025, git donne 3 011 et
  GitHub 3 541 ; c'est GitHub qui est affiché, comme pour les autres années.
- Les commits à ton nom incluent ceux écrits par tes agents : git ne les distingue pas.
- Lignes de code : lignes non vides, commentaires compris, des fichiers source (ts, tsx, js, svelte, vue, py,
  rs, css, html, sql, sh…) dans l'arbre de fin de mois de la branche par défaut. Exclus : `node_modules`,
  `dist`, `build`, `vendor`, `generated`, `fixtures`, `data`, fichiers de verrouillage, `.min.*`, `.map`,
  `.d.ts`, fichiers de plus de 1 Mo, de plus de 20 000 lignes ou minifiés. Clones et worktrees d'un même
  dépôt comptés une seule fois. 14 petits dépôts sans clone local ne sont pas mesurés ; 5 clones sont en
  retard sur GitHub (agent-os, chandra-npu, dataviz, openerp, public-domaine-mystery-sagas-pack).
- npm : paquets dont la fiche du registre pointe vers un dépôt compté ou qui sont dans le scope
  `@sentropic` ; téléchargements par mois via api.npmjs.org.

## 4 bis. Indice de production (commits + lignes encore en place)

Calcul du 23 novembre 2026, outil `tools/productivity.mjs`, résultat dans `data/productivity.json` (aucun nom de
dépôt privé n'y figure, seulement des décomptes).

Définition validée par le propriétaire :

- Indice d'une année = racine carrée de (commits ÷ référence commits) × (lignes encore en place ÷ référence lignes).
  Référence = moyenne annuelle 2017-2024 : **1 065 commits et 9 836 lignes par an**. Indice 1 = un an de ma production
  avant l'IA.
- Commits : branches par défaut, merges compris, dédoublonnés par SHA entre dépôts, datés par la date d'auteur (UTC).
- Lignes encore en place (« surviving SLOC ») : lignes non vides présentes aujourd'hui dans la branche par défaut,
  attribuées par `git blame --line-porcelain -w -M -C` à leur auteur et à l'année (au mois) où elles ont été écrites.
  Extensions comptées : code (ts, tsx, js, jsx, mjs, cjs, svelte, vue, py, rs, go, java, kt, c, cc, cpp, h, hpp, cs, rb,
  php, sh, bash, sql, css, scss, sass, less, html, htm, astro) et documentation (md, mdx). Exclus : `node_modules`,
  `dist`, `build`, `out`, `vendor`, `third_party`, `generated`, `fixtures`, `data`, `datasets`, `coverage`,
  `__snapshots__`, `chunks`, `reports`, `results`, fichiers de verrouillage (package-lock, pnpm-lock, yarn.lock,
  Cargo.lock, go.sum…), `.min.*`, `.bundle.*`, `.map`, `.snap`, `.d.ts`, bibliothèques tierces versionnées avec le code
  (jquery, bootstrap, bulma, dsfr, reveal.js, font-awesome…), textes de licence, fichiers de plus de 1 Mo, de plus de
  20 000 lignes, minifiés ou binaires. Les formats de données (json, csv, yaml, svg, images) ne sont jamais comptés.
  Un fichier présent plusieurs fois à l'identique dans un dépôt compte une fois ; un commit présent dans plusieurs dépôts
  (historique partagé : monorepo matchID, site miroir) compte une fois.
- Auteur : lui (noms « Fabien Antoine », « antoinefa », « rhanka », « Fabien ANTOINE », « Antoine Fabien » ou ses adresses),
  ou une identité d'agent de code dans un dépôt qui lui appartient. Le code écrit par ses agents sous son nom compte :
  git ne le distingue pas, et c'est la thèse (« agents inclus »). Les automates (github-actions, dependabot, renovate,
  robots de supervision) ne comptent pas. Identités d'agent distinctes trouvées : 209 commits et 17 755 lignes, en 2025
  seulement ; en 2026 tout est commité sous son nom.
- Dépôts (périmètre « tous ») : 114 dépôts mesurés, tous clonés avec historique complet, tous les fichiers retenus passés
  au blame (27 913 fichiers, aucun échantillonnage, aucun repli, aucun échec) : 58 dépôts à lui non-forks (50 publics,
  8 privés), 50 dépôts publics d'autres propriétaires où GitHub lui compte des commits depuis 2017 (matchID-project,
  histovec, Cour-de-cassation, PaaS-datascience, previsecours, betagouv…), 6 forks portant des commits à lui.
  Périmètre « publics » : les mêmes sans les 8 privés (106 dépôts).
- Non couvert : 15 dépôts clients (préfixes `airbus-`, `a220bok`, et `spa-transpose-cv`), jamais ouverts, comme depuis le
  début de ce dossier, alors que la consigne disait « tous les dépôts publics et privés » : écart volontaire, à trancher
  par le propriétaire (le slide dit « sur mon temps libre »). 3 dépôts vides ; 74 forks sans commit à lui ; 13 forks dont
  le dépôt parent est déjà compté ; `matchID-project/uptime` (967 Mo d'historique de robot de supervision, 6 commits à
  lui) ; les dépôts privés d'organisations de 2021 et 2022 (356 et 363 contributions « restreintes » selon GitHub,
  inaccessibles).

| Année | Commits | Lignes encore en place | dont code | Indice (tous) | Indice (publics) |
|---|---|---|---|---|---|
| 2017 | 282 | 3 319 | 2 737 | 0,30 | 0,30 |
| 2018 | 1 310 | 17 852 | 16 479 | 1,49 | 1,49 |
| 2019 | 942 | 3 486 | 3 275 | 0,56 | 0,56 |
| 2020 | 2 060 | 33 178 | 32 036 | 2,55 | 2,55 |
| 2021 | 1 607 | 10 483 | 9 845 | 1,27 | 1,27 |
| 2022 | 611 | 1 522 | 1 513 | 0,30 | 0,30 |
| 2023 | 356 | 920 | 733 | 0,18 | 0,18 |
| 2024 | 1 349 | 7 930 | 7 851 | 1,01 | 1,01 |
| 2025 | 3 404 (publics : 3 398) | 69 975 (69 974) | 64 949 | 4,77 | 4,77 |
| 2026 (au 23 nov.) | 38 028 (publics : 37 530) | 4 449 756 (4 393 244) | 3 970 163 (3 927 706) | 127,1 | 125,5 |

Les deux périmètres donnent la même forme (127 boîtes contre 125 en 2026, identiques avant 2025) : le slide montre
« tous » (`scopeShown` dans `data/productivity.json`).

Lecture et limites, à dire si on te pose la question :

- En 2026 les commits sont multipliés par 36 et les lignes encore en place par 452 ; l'indice (127) est entre les deux.
- Les lignes encore en place sous-estiment les années anciennes : le code réécrit ou supprimé depuis n'est plus là.
  C'est le biais principal, et il joue en faveur de 2026.
- Les commits de cette série (git, dédoublonnés) sont plus bas que ceux de GitHub affichés sur les barres de 2025
  (2020 : 2 060 contre 3 857) : GitHub compte deux fois les commits présents dans deux dépôts (monorepo matchID et ses
  dépôts d'origine). Les barres de 2025 gardent la source GitHub et leur phrase « les bonnes années : environ 3 000
  commits par an » ; la référence de l'indice (1 065 par an, toutes années 2017-2024) est une autre mesure : à
  harmoniser ou non, au choix du propriétaire.
- Panneau de chiffres de 2026 : « 37 116 commits en 2026 » (git, dépôts publics du compte, au 22 nov.) contre 37 530
  (publics, dépôts d'organisations compris, au 23 nov.) et 38 028 (tous) ; « 3,99 M lignes de code » (arbre au 22 nov.,
  code seul) contre 3,97 M de lignes de code écrites en 2026 et encore en place. Aucune contradiction ; panneau inchangé.

Indice mensuel (périmètre « tous », valeur du mois × 12 ÷ référence annuelle) et courbe lissée :

| Mois | Commits | Lignes encore en place | Indice | Courbe lissée |
|---|---|---|---|---|
| déc. 2025 | 286 | 13 858 | 7,4 | 8,5 |
| janv. 2026 | 337 | 14 838 | 8,3 | 12,3 |
| févr. | 437 | 41 322 | 15,8 | 17,8 |
| mars | 609 | 41 302 | 18,6 | 25,7 |
| avr. | 816 | 99 305 | 33,4 | 37,1 |
| mai | 3 620 | 486 325 | 155,6 | 53,5 |
| juin | 4 867 | 970 075 | 254,8 | 77,3 |
| juil. | 4 084 | 454 424 | 159,8 | 111,5 |
| août | 2 681 | 142 743 | 72,5 | 161,1 |
| sept. | 2 750 | 299 451 | 106,4 | 232,5 |
| oct. | 10 090 | 875 692 | 348,6 | 335,7 |
| nov. (23 jours) | 7 737 | 1 024 279 | 330,1 | 484,7 (mois entier) |

- Ajustement : moindres carrés sur le logarithme de l'indice mensuel, mois complets de décembre 2025 à octobre 2026
  (11 points). Pente 0,367 par mois (× 1,44 par mois), **temps de doublement 1,9 mois**, intervalle à 95 % : 1,3 à 3,2
  mois, R² = 0,78.
- Stabilité : commits seuls 2,05 mois (R² 0,83) ; lignes seules 1,75 mois (R² 0,72) ; depuis janvier 1,94 ; depuis
  juillet 2025 1,71 (R² 0,89) ; avec novembre extrapolé au mois entier 1,91. Périmètre « publics » : 1,89. Toutes les
  variantes tombent entre 1,7 et 2,1 mois : « tous les deux mois » tient. Le R² de 0,78 dit que la série réelle n'est pas
  une exponentielle régulière : une poussée en mai-juin, un creux de juillet à septembre, un nouveau sommet en octobre.
  Le slide montre la courbe lissée, comme demandé, pas ces à-coups.
- **Mise à jour du 24/11/2026.** L'orateur écarte la phrase sur le doublement (« objectivement faux » comme
  énoncé) et garde le constat 2025 contre 2026. Narration actuelle : « Entre 2025 et 2026, ma production a été
  multipliée par plus de dix, agents inclus. » Mesuré sur les données du slide : commits 3 541 → 37 116 (× 10,5) ;
  indice de production 4,77 → 127,12 (× 26,6). Le slide n'affiche aucun texte sur le doublement ; l'ajustement
  ci-dessus ne sert plus qu'à lisser la chute des boîtes. La ligne ci-dessous est l'ancienne formulation.
- Narration (ancienne) : « Depuis, ma production double tous les deux mois, agents inclus. » (chapitre `bio/2026` de
  `presenter/script.json`, français et anglais ; l'audio est à régénérer). Variante plus prudente si tu préfères :
  « Depuis, ma production double à peu près tous les deux mois. »

Équivalent en effort, une ligne de texte sur le slide :

- Formule : COCOMO II, modèle post-architecture, valeurs nominales : effort (mois-personne) = 2,94 × KSLOC^E, avec
  E = 0,91 + 0,01 × Σ facteurs d'échelle = 0,91 + 0,01 × 18,97 = 1,0997, et tous les multiplicateurs d'effort à 1.
  Source : Boehm et al., *Software Cost Estimation with COCOMO II*, Prentice Hall, 2000.
- Appliquée aux lignes de code écrites en 2026 et encore en place (documentation exclue) : 3 970 KSLOC, soit 26 666
  mois-personne, affiché « ~27 000 mois-personne » (environ 2 200 années-personne). Périmètre « publics » : 26 353.
  Avec la documentation Markdown : 4 450 KSLOC, 30 229 mois-personne.
- Variante : l'application immobilière seule, 414,7 KSLOC, soit 2 224 mois-personne (environ 185
  années-personne), à rapprocher de « 30 h facturées ». Depuis le 23 nov. c'est elle qui est affichée (4 ter).
- C'est un ordre de grandeur : le modèle date de 2000, suppose une équipe humaine, et ses lignes sont des lignes
  logiques alors que celles-ci sont des lignes physiques non vides (tests compris).

## 4 ter. Décisions du 23 novembre 2026 (« 3 ok ») : tout le slide parle dans l'unité de l'indice

Le propriétaire a validé les trois points ouverts du point 12 par « 3 ok ». Ce qui a été fait :

**1. Vue 2025 : le texte parle dans l'unité de l'indice.**

| Texte | Avant | Après (français) | Après (anglais) |
|---|---|---|---|
| `v25.code` | « Mon rythme avant l'IA, les bonnes années : environ 3 000 commits par an » | « Mon rythme avant l'IA : 1 = une année de production » | « My pace before AI: 1 = one year of output » |
| `v25.src` | « 2020, 2021, 2025 : moyenne 3 344 · source : GitHub, dépôts publics » | « moyenne 2017–2024 · source : git, tout mon code hors clients » | « 2017–2024 average · source: git, all my code outside client work » |
| `v26.asof` | « avant 2026 : GitHub ; 2026 : git, dépôts publics, au … · agents inclus » | « git, tout mon code hors clients, au 23 nov. 2026 · agents inclus » | « git, all my code outside client work, as of 23 Nov 2026 · agents included » |
| `s.2026` (sous-titre de 2026) | « Dépôts publics, mois par mois » | « Mon code, mois par mois » | « My code, month by month » |

- Périmètre nommé : « tout mon code hors clients », c'est-à-dire le périmètre « tous » de l'indice (106 dépôts publics
  et 8 dépôts privés non clients). Aucun nom de dépôt privé n'apparaît, ni sur le slide ni dans les données.
- Le graphique de la vue 2025 suit le texte : une barre par année 2017-2025 à la hauteur de son indice, un trait
  pointillé à 1 (la moyenne 2017-2024), et un seul nombre, « ×5 » sur 2025 (indice 4,77). Les nombres de commits
  par année ont disparu ; la notion de « bonnes années » (2020, 2021, 2025) aussi.
- Le sous-titre de 2026 n'était pas dans la liste des trois textes ; il disait « Dépôts publics » au-dessus d'un
  compteur désormais calculé sur le périmètre « tous » : il a été aligné dans le même geste.

**2. Ligne COCOMO : l'application immobilière seule.**

- Affiché : « L'application immobilière : l'équivalent de ~2 200 mois-personne (COCOMO II), pour 30 h facturées » ;
  en anglais « The real-estate app: the equivalent of ~2 200 person-months (COCOMO II), for 30 billed hours ».
- Calcul : 414 675 lignes de code (le « 415 kSLOC » de l'encadré de la même vue ; `data/raw/sloc.json`, dépôt
  `rhanka/radar-immobilier`, public, branche par défaut, lignes non vides, tests compris, documentation exclue),
  soit 2,94 × 414,675^1,0997 = **2 224 mois-personne** (environ 185 années-personne), arrondi à la centaine.
- Contrôle par la méthode de l'indice (lignes encore en place selon `git blame`, lui et ses agents, fichiers
  tiers, générés ou en double exclus) : 401 215 lignes, soit 2 144 mois-personne. Les deux mesures donnent le même
  ordre de grandeur ; celle du slide est celle de l'encadré, pour que les deux nombres de la vue se répondent.
- « 30 h facturées » : déclaration du propriétaire (tableau du point 4, `data/achievements.json` →
  `immo.billedHours`, statut « owner statement »), non vérifiable depuis le code. Si cette valeur est retirée des
  données, la ligne s'affiche sans les heures (`v26.cocomo.nh`).
- Chiffre, source, contrôle et statut des heures sont dans `data/productivity.json` → `cocomo.realEstateApp`
  (écrit par `tools/productivity.mjs`). L'ancien chiffre sur tout le code de 2026 (26 666 mois-personne) y reste,
  non affiché.
- Limite inchangée : ordre de grandeur, modèle de 2000 pour une équipe humaine, lignes physiques et non logiques.

**3. Registre (animation 3) : il compte dans l'unité de l'indice.**

- Une boîte = une unité = une année de sa production avant l'IA, comme dans la tour et la route. Une colonne par
  année 2017-2025 (indice de l'année, valeur sous la colonne : 0,3 · 1,5 · 0,6 · 2,5 · 1,3 · 0,3 · 0,2 · 1,0 · 4,8),
  puis une colonne par mois de 2026 (valeur au-dessus). La dernière boîte d'une colonne est partielle.
- Mois de 2026 : l'indice de l'année (127,1) est réparti entre les mois au prorata de leur indice mensuel, pour que
  la somme des colonnes soit l'indice de l'année : 0,7 · 1,3 · 1,6 · 2,8 · 13 · 22 · 14 · 6,1 · 9,0 · 29 · 28
  (janvier à novembre, novembre sur 23 jours). L'écart avec la somme brute des indices mensuels ÷ 12 (125,3) est de
  1,4 % : la moyenne géométrique n'est pas additive. Le registre montre les mois réels ; la tour et la route gardent
  la courbe lissée.
- Légende du registre : « ▭ = 1 an de ma production avant l'IA · agents inclus » (la même que la tour) ; les
  « +N » paquets npm restent sous les mois. `ledgerCommitsPerBox` et la légende « = 500 commits » sont supprimés.
- Compteur : le premier des quatre compteurs de 2025-2026 n'affiche plus un nombre de commits mais l'indice de
  l'année en cours, libellé « années pré-IA, en 2025 » puis « années pré-IA, en 2026 » (« pre-AI years, in 2026 ») :
  0 à 4,8 puis 0 à 127. Il est commun aux trois animations ; dans la tour et la route il suit les boîtes de la pile
  (5 puis 127), dans le registre les mois réels. Conséquence : plus aucun nombre de commits sur le slide.
- Écart connu, laissé tel quel : les compteurs « lignes de code », « paquets npm » et « téléch. npm » restent mesurés
  sur les dépôts publics et le registre npm (`data/collect.mjs`, au 22 nov.) : 3,99 M de lignes contre 3,97 M de
  lignes de code de 2026 encore en place sur le périmètre « tous ». La ligne de source au-dessus des compteurs décrit
  le périmètre de l'indice.

**Narration** (`presenter/script.json`, chapitre `bio/2025`, phrase 3) : « Mon unité de mesure : une année de
production avant l'IA. » ; en anglais « My unit of measure: one year of output before AI. ». Aucun chiffre n'est dit.
Une première formulation (« Mon rythme avant l'IA, c'est mon unité : une année de production. ») a été écartée : la
voix de synthèse y marquait une hésitation sur 11 candidats sur 11. Audio v3 régénéré dans les deux langues (français :
14 candidats, aucune hésitation, distance de timbre 8,6 pour une limite de 15,0 ; anglais : 6 candidats, aucune
hésitation, distance de timbre 18,6 pour une limite de 18,4, donc en limite haute du jeu), courbes du visage
recalculées pour ce chapitre. Les notes « check » de `bio/2025` et `bio/2026` sont à jour.

Non fait, hors périmètre de ce lot : `presenter/script-11min.json`, `presenter/script-a-valider.md` et les aperçus
`presenter/preview*` contiennent encore l'ancienne phrase « environ 3 000 commits par an ».

## 4 quater. Décision du 23 novembre 2026 : cadence de l'empilement 2026 (tour et route)

Retour du propriétaire, avec une capture de la tour 2026 : « le mode empilement exponentiel est brutal. la toute
première version avait la bonne vélocité ».

Ce que faisait la première version (commit `89ee01e`) : une boîte = 500 commits, 74 boîtes en 2026, rangées de 5,
chaque mois durant le même temps (0,8 s). Chute d'une boîte : 0,4 s, depuis 560 px au-dessus, accélération
quadratique, légère rotation, pose sur la grille de la double croche (0,125 s). Cadence : environ 10 boîtes par
seconde pendant l'essentiel de la période, 26 par seconde au plus (octobre et novembre), 4 boîtes au plus sur un
même temps de la grille. Le dézoom avançait d'un cran par rangée, dès que la première boîte de la rangée commençait
à tomber.

Ce qui avait changé : la chute d'une boîte est restée la même dans tous les commits (`a591f03` à `beb028b`). C'est
le nombre de boîtes par seconde qui a changé : 186 boîtes à 200 commits (`d837467`, `278fb87`), puis 127 boîtes le
long de l'exponentielle à durée égale par mois (`8363c05`) : 85 boîtes dans les deux dernières secondes, jusqu'à
46 par seconde, 7 sur un même temps de la grille, soit presque une rangée entière d'un coup. Depuis `1a2eb30`, le
dézoom sautait d'un cran à la fin de la chute de chaque rangée.

Ce qui est fait (tour et route ; le registre n'est pas modifié) :

- Contenu inchangé : 127 boîtes, rangées de 8, répartition par mois le long de l'exponentielle (1, 2, 2, 3, 5, 7, 10,
  14, 20, 30, 33), repères « 2026 » et mois, étiquettes, ligne COCOMO, légende, compteurs.
- Cadence : un mois ne dure plus un temps constant. Il dure pour moitié une part égale de la fenêtre et pour moitié
  une part proportionnelle à son nombre de boîtes (`PACE = 0.5` dans `src/scenes.js`). La chute passe d'environ
  3 boîtes par seconde (janvier) à 26 par seconde (octobre, novembre), le maximum de la première version ; 4 boîtes au
  plus sur un même temps de la grille. La pile accélère encore, sans décharge finale.
- L'horloge des mois (mois affiché, compteurs) suit la même déformation : le premier compteur reste égal au nombre
  de boîtes posées. Les étiquettes Sentropic, Engram, h2a, Canevas restent accrochées à mai, juin, juillet, août.
- Dézoom continu : la hauteur fait de la place à une rangée pendant la chute de sa première boîte (comme la première
  version, mais sans cran).
- Empilements 2017-2021, 2022-2024 et 2025 : inchangés, apparition progressive (une boîte par seconde de 29,5 à
  34,4 s ; une boîte à 40,5 s ; cinq boîtes de 46,0 à 48,5 s).

Durées (tour, période 2026 de 11 s, temps comptés depuis le début de la période) :

| | Avant | Après |
|---|---|---|
| Première boîte 2026 | 1,0 s | 0,75 s |
| Dernière boîte 2026 | 9,25 s | 8,0 s |
| Maximum de boîtes par seconde | 46 | 26 |
| Narration `bio/2026`, français | 8,40 s | 8,40 s (la pile finit 0,4 s avant) |
| Narration `bio/2026`, anglais | 12,16 s | 12,16 s |

Sur la route (période de 13 s), la fenêtre est bornée de la même façon : dernière boîte à 8,0 s.
Le registre (animation 3) garde ses colonnes par mois réel et sa fenêtre (0,66 à 9,46 s) : non couvert par ce lot
(traité en 4 quinquies).

## 4 quinquies. Décision du 23 novembre 2026 : le registre finit avec la voix

Décision du propriétaire (23 nov.) : le registre doit finir avec la voix. La dernière boîte se pose à la fin de la
narration française de `bio/2026` ou un peu avant, et jamais après la narration anglaise.

Constat : les colonnes de 2026 tombaient jusqu'à 9,5 s dans la période, alors que la narration française dure 8,40 s
(`presenter/published/tracks/bio.2026.fr.json`) et l'anglaise 12,16 s (`bio.2026.en.json`). Chaque mois durait le
même temps (0,8 s) : octobre posait 30 boîtes en 0,8 s, soit 37 par seconde, 5 sur un même temps de la grille.

Ce qui est fait (registre seul ; la tour et la route ne changent pas, vérifié sur les temps de pose) :

- Contenu inchangé : mêmes colonnes par mois réel (132 boîtes : 1, 2, 2, 3, 14, 22, 14, 7, 9, 30, 28, la dernière de
  chaque colonne partielle), mêmes valeurs écrites, « +N », légende, compteurs, colonnes 2017-2025.
- Cadence : la règle de la tour (4 quater). Un mois dure pour moitié une part égale de la fenêtre et pour moitié une
  part proportionnelle à son nombre de boîtes (`PACE = 0.5`, `boxes26` dans `src/scenes.js`). La fenêtre de 2026 va
  de 0,66 s à 8,03 s (elle allait à 9,46 s) : la même borne que la tour.
- L'horloge des mois (mois affiché, compteurs, « +N ») suit la même déformation : elle arrive à novembre à 8,03 s. Les
  étiquettes Sentropic, Engram, h2a, Canevas restent accrochées à mai, juin, juillet, août (2,4 à 5,1 s au lieu de
  4,1 à 7,0 s).
- Non modifié : les quatre encadrés de réalisations (2,4 à 7,2 s) et l'étiquette « temps libre » (8,6 s), communs aux
  trois animations.

Durées (registre, période 2026 de 11 s, temps comptés depuis le début de la période, boîtes posées sur la grille de
0,125 s) :

| | Avant | Après |
|---|---|---|
| Première boîte 2026 | 1,0 s | 0,875 s |
| Dernière boîte 2026 | 9,5 s | 8,0 s |
| Maximum de boîtes par seconde | 37 | 26 |
| Maximum de boîtes sur un temps de la grille | 5 | 4 |
| Cadence par mois (boîtes par seconde) | 1,3 à 37,5 | 2,8 à 25,6 |
| Narration `bio/2026`, français | 8,40 s (les boîtes finissaient 1,1 s après) | 8,40 s (les boîtes finissent 0,4 s avant) |
| Narration `bio/2026`, anglais | 12,16 s | 12,16 s (les boîtes finissent 4,2 s avant) |

Vérification : images du registre en français et en anglais à 36, 38, 40, 41,5, 42,4, 43,5 et 45 s, avant et après.
À 42,4 s (fin de la narration française), avant : octobre en cours de chute, novembre vide, compteur à 90 ; après :
toutes les colonnes posées, compteur à 127, novembre affiché.

## 5. À confirmer par toi

1. Animation : décidé par le propriétaire (« pour l'animation on va garder les 3 ») ; les trois restent dans le fichier, le choix se fait sur scène ou par le deck (`anim`).
2. Chiffres manuscrits : décidé par le propriétaire (« mets pas MNIST mais mets le cun ») ; libellé « chiffres manuscrits · Yann LeCun, 1989 », le mot MNIST n'apparaît pas sur le slide.
3. La reformulation « Aachen's F. J. Och → Google Translate » et la ligne « We fund early ML for translation ».
4. Ton rôle exact sur Transcriber (ou TranscriberAG) et son histoire publique (libre depuis 1998, DGA et LDC) : l'étiquette de la pile dit seulement « Transcriber », sans nombre de commits ; le libellé de la saynète dit « Transcriber · open source ».
5. Les années 2008 et 2016 comme années de bascule ; l'année de l'open data justice (afficher 2021 ou non).
6. Graphie « Cédric L'Homme » et accord de Cédric pour apparaître avec sa photo d'organisateur (tu as demandé son vrai visage ; son accord n'est pas encore noté).
7. Chiffres affichés : 415 kSLOC (mesuré) plutôt que 500 kSLOC ; « 30 h billed » reste ta déclaration. Design
   system : réglé, « plus de 300 composants · Svelte, React, Vue, Angular » ; les 150 thèmes sont comptés mais non affichés.
8. Les années 2024 et 2025 doivent l'essentiel de leurs commits au dépôt public `nc-dataiku` (1 113 puis 1 946) : à garder ou à écarter.
9. Ampoule ou cœur.
10. Couverture du livre : numérisation Internet Archive de l'édition 1994 (1291 × 1918 px, nette en plein
    écran 1080p). La couverture appartient à l'éditeur ; crédit discret dans le panneau des articles. Une photo
    de ton exemplaire peut la remplacer (`data/config.json`, clé `cover`).
11. Musique : le clip « Look what I can do » n'a pas été retrouvé ; merci d'en donner le lien. Sa musique
    est protégée : la diffuser dans une captation publiée sur YouTube expose la vidéo à une revendication de
    droits (blocage, coupure du son ou démonétisation). La partition intégrée est originale ; un fichier audio
    dont tu détiens les droits peut être branché (`config.json`, clé `audio`).
12. Indice de production (4 bis) : périmètre « tous » ou « publics » (125 boîtes au lieu de 127) ; dépôts clients
    (`airbus-*`) à garder hors du calcul ou non. Réglé le 23 nov. (« 3 ok », détail en 4 ter) : la phrase de 2025
    parle dans l'unité de l'indice, le registre (animation 3) compte dans l'unité de l'indice, la ligne COCOMO porte
    sur l'application immobilière (~2 200 mois-personne pour 30 h facturées), le sous-titre de 2026 devient
    « Mon code, mois par mois ».
