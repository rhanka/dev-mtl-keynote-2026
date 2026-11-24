# Diapositive « Savoir décider » — décisions, faits à confirmer, storyboard

Fichier livré : `dist/decision.html`. Tous les mots affichés sont dans `data/content.json` (EN / FR).
Périmètre après le découpage du 22/11 : cette diapositive porte « Choisir à l'aveugle », « Décider »,
« Spec et plan », « Les agents construisent ». Le graphe, les deux apports (LLM Wiki, ASD-STE100) et le
pilotage (ressources, pénuries, gain) sont dans `slides/delegation`.

## 1. Points à décider par l'owner (dans l'ordre)

| # | Point | Proposition | Autre choix |
|---|---|---|---|
| D1 | **Option cochée dans « Décider ».** Les cases restent vides ; au premier « suivant » le développeur en coche une. La recommandation est laissée ouverte. | Coche B, « Non, une fois par appareil » (ta phrase : l'outil d'origine ne le demande pas). Réglage : `"tick": "b"` dans `content.json`. | `"a"` ou `"c"`. |
| D2 | **Conséquences des options.** Écrites à partir de ta lecture ; le lien entre la règle nommée dans la question (WET-2.1) et le ré-enrôlement toutes les 8 h n'a pas été trouvé dans les fichiers publics cherchés (h2a, sentropic). | Garder l'étiquette « lecture de l'orateur ». | Me donner la spec pour préciser les conséquences. |
| D3 | **Texte de gauche.** Mot pour mot, en français dans les deux langues ; les deux empreintes sont abrégées ; identifiants internes visibles (RM-0, RM-C, RM-E, h-cond, Track). | Tel quel (tu as dit que c'est public). | Masquer des identifiants. |
| D4 | **Extrait du film.** Par défaut : gag dessiné original. | Garder le gag dessiné pour la captation YouTube. | Fournir l'extrait (voir § 5) et assumer le risque de réclamation. |
| D5 | **A/B ou cinq options.** La scène du film contient cinq options numérotées ; le personnage choisit le n° 3 sans lire. | Gag en A/B (ton récit) ; la fiche du gag dit ce que contient la scène. | Cinq dossiers numérotés. |
| D6 | **« 2 minutes »** dans le bandeau Temps : repris du dossier engram r7 (temps de lecture par question). | Le garder comme exemple. | Ton propre chiffre. |
| D7 | **Mot « Conductor ».** | Terme de h2a, non traduit. | « Orchestrateur ». |
| D8 | **Entrée automatique.** Le signe infini reste 450 ms puis se transforme sans clic. | Automatique. | Un clic de plus. |
| D9 | **Vue « arch »** (zoom sur le schéma engram), hors parcours, touche `M`. | Hors parcours. | L'ajouter par `sequence`. |

## 2. Alternatives de formulation

| Clé | Affiché (FR / EN) | Alternatives |
|---|---|---|
| Titre 1 | Décider à l'aveugle / Deciding blind | A ou B ? |
| Sous-titre 1 | Choisir A ou B. Jeter le résultat. | On s'est tous pris au jeu. |
| Bulle du gag | Pas le temps de lire. · A ! · Suivant ! | Je décide, je ne lis pas. (plus proche du film : écarté) |
| Étiquette | Le développeur, de codeur à décideur | |
| Titre 2 | La même question, deux façons / Same question, two ways | Décider sur dossier |
| Sous-titre 2 | Pas de décision dans le vide. | (ta phrase) |
| Colonne gauche | Telle que l'IA l'a posée · mot pour mot, empreintes abrégées | Le jargon de l'IA |
| Colonne droite | Ce que la décision voulait dire · lecture de l'orateur | La même question, présentée |
| Question | Acceptes-tu de te ré-enrôler en double authentification toutes les 8 h pour ton propre remote control ? | … de te ré-authentifier en deux facteurs toutes les 8 h … |
| Options | Oui, toutes les 8 h · Non, une fois par appareil · Une autre durée | |
| Schéma | Téléphone → (2FA) → Remote control → Session d'agent ; retour « à refaire toutes les 8 h » | |
| Bandeau | Temps · Focus · Posture : décider · reporter · demander · déléguer | trancher · différer · questionner · déléguer |
| Titre 3 | Puis une spec, puis un plan · Un humain valide chaque étape. | |
| Titre 4 | Des agents construisent pendant des semaines · Un conductor exécute le plan et relance. | L'usine tourne |

Rien n'est appelé « STE » à droite : le texte français suit les mêmes principes, sans en porter le nom.

## 3. Interprétations faites

- Personnages : le développeur est le personnage de la bio (code de `slides/bio/src/art.js` copié tel quel, sweat orange),
  posé en calque plat sur la scène en trait ; il suit une ancre de la scène. L'humain du portique est le même.
  Le dirigeant du gag est un dessin original de la même famille : adulte anonyme en costume-cravate, yeux fermés
  (il ne lit pas), sans ressemblance recherchée avec une personne ou un personnage.
- Gag : deux dossiers fermés par une sangle, A et B ; les mains hésitent, le tampon tombe sur l'un, il part dans
  la bannette, l'autre à la corbeille, la paire suivante arrive.
- « Claude » : figure d'agent neutre en trait, nom en texte, sans logo ; il présente deux feuilles A et B sur
  chevalets, le développeur en désigne une sans lire, le résultat vole à la corbeille.
- « Décider » : à gauche la question réelle de l'IA, à droite ta lecture, présentée ; cases vides, puis un clic
  pour cocher (sous-étape interne : le nombre d'étapes du parcours ne change pas ; `state` porte `sub`).
- Le schéma de droite suit les conventions r7 (cartes à bord gauche épais, flèches orthogonales, étiquettes en
  cartouche bordé), redessinées dans le moteur de la diapositive.
- L'architecture engram reste le schéma du tableau dans « Spec et plan » et « Agents », la vue `arch`, et
  l'image de sortie vers `slides/delegation`.
- « IA qui codent pendant des semaines » : les agents apparaissent deux par deux ; toutes les 6,5 s un agent se
  bloque (point d'exclamation orange), le conductor le relance. Aucun nombre affiché ; étiquette « Illustration ».

## 4. Faits et contenus à confirmer

| Élément | Statut | Détail |
|---|---|---|
| Question de l'IA | déclaration de l'orateur | Transcription fournie le 22/11/2026 ; empreintes abrégées par « … ». |
| Lecture « 2FA toutes les 8 h » | déclaration de l'orateur | Tes mots ; lien avec WET-2.1 **non trouvé** dans les fichiers suivis de h2a et sentropic (recherche du 22/11). |
| Origine du r7 | `verified` | Révision 7 du dossier mémoire engram (15/11/2026, `h2a/tmp/h-cond/mem7-dossier`) ; son kit est devenu le rendu statique par défaut de Focus : `packages/h2a/focus-kit/src/r7-diagram-kit.js`, commit `e9786d7020` (PR h2a n° 522). Le fichier est sur des branches locales ; il n'est pas dans le HEAD de mon checkout. |
| Schéma engram | déclaration de l'orateur | Structure du schéma n° 1 « Avant / après » du dossier r7, simplifiée et redessinée. |
| Scène du film | `secondary` | The Simpsons Movie (2007) : cinq options numérotées, choix du n° 3 sans lecture. Lu sur Wikiquote le 22/11/2026 ; film non visionné. |
| Page officielle | `secondary` | Page Disney+ trouvée par recherche, non ouverte. |
| Specs publiques citées | `verified` | `rhanka/h2a` : `docs/specs/2026-07-25-h2a-agent-memory-merged-design.md` ; `rhanka/engram` : `spec/SPEC_CONDUCTOR_HARNESS.md`. |
| Enquête « agents en production » | `verified · research` | arXiv 2512.04123, repris de `research/C-graph-factory-people.md`. |
| Phrase du résumé | `verified` | Citée depuis `speakers-2026.json` (touche `A`), vérifiée au build. |

## 5. Extrait du film : droits et mode d'emploi

> **Mise à jour du 24/11/2026 (décision D4 prise par l'orateur).** L'extrait est intégré : 18,7 s, à gauche du
> premier chapitre, sous-titré en français et en anglais, son coupé par défaut (touche `S`). Déclaration de
> l'orateur : « J'ai reçu l'autorisation de la conférence de réutiliser ». Provenance, encodage et limites de cette
> autorisation (elle vient de la conférence, pas de l'ayant droit du film) : `media/README.md`. Les points
> ci-dessous sur la captation YouTube et sur la publication en ligne restent valables. Le gag dessiné ne s'affiche
> plus que si l'extrait ne peut pas être lu. Le même jour : le fil du discours passe à la décision cachée et au temps
> de focus (« résultat jeté » devient une remarque), la vue « Décider » montre la décision produit cachée et la
> réponse de l'orateur (B par défaut, avec un commentaire), et une vue « En 2026 » compte ses décisions de l'année.

- Le film appartient à 20th Century Studios (Disney). Rien du film n'est téléchargé, intégré, décalqué ni imité
  ici : le gag dessiné est original (dirigeant anonyme, sans visage ; dossiers A et B ; tampon).
- **Risque YouTube.** La captation part sur YouTube. Content ID reconnaît l'image même sans le son et même sur
  quelques secondes. Conséquences possibles pour la chaîne de l'organisateur : réclamation, monétisation au
  profit de l'ayant droit, blocage dans certains pays ou partout, coupure du passage. C'est l'organisateur qui
  reçoit la réclamation, pas toi : à lui en parler avant.
- **Utilisation équitable (Canada).** La Loi sur le droit d'auteur prévoit des exceptions (art. 29 : recherche,
  éducation, parodie, satire ; art. 29.1 : critique ou compte rendu, avec mention de la source). Savoir si un
  extrait de quelques secondes dans une keynote y entre est une question non tranchée ici, et YouTube applique
  son propre système quelle que soit la réponse. Ce n'est pas un avis juridique.
- **Pour l'utiliser quand même :** dépose le fichier dans `slides/decision/media/` (par exemple `clip.webm`
  ou `clip.mp4`, sans son de préférence), règle une ligne dans `data/content.json` :
  `"clip": { "src": "media/clip.webm", "start": 3, "end": 11, "loop": true, "captions": [...] }`, puis
  `node tools/build.mjs`. Essai sans reconstruire : copie dans `dist/media/` et ouvre
  `dist/decision.html?clip=media/clip.webm&from=3&to=11`. Les bulles sont synchronisées par secondes
  (`from` / `to` comptés depuis `start`), en français et en anglais. Les bulles par défaut décrivent la scène
  (« Cinq options. Il n'en lit aucune. ») ; elles ne citent pas le dialogue.
- Format : testé avec un `.webm` (VP9) et un `.gif` générés. Un `.mp4` (H.264) dépend du navigateur du
  portable : à essayer sur la machine de la présentation. Sans fichier lisible, le gag dessiné s'affiche.

## 6. Storyboard (ce que tu dis, quand)

Durée cible : 4 min pour cette diapositive (keynote de 30 min, cinq autres diapositives).

| Étape | Durée | À l'écran | Ce que tu dis |
|---|---|---|---|
| Entrée | 2 s | Le signe infini de la diapositive précédente ; ses deux boucles rejoignent les options A et B. | « Le frein des refactorings, c'est de savoir décider. » |
| 1. À l'aveugle | 50 s | À gauche le gag (ou l'extrait) : A, B, tampon, suivant. À droite le développeur et Claude : deux options non lues, le résultat part à la corbeille. | « On s'est tous pris au jeu : décider à l'aveugle, puis jeter le résultat. Le développeur est passé d'un rôle de codeur à un rôle de décideur. » |
| 2. Décider | 80 s | Le tableau : la question que l'IA m'a posée (mot pour mot) et ce qu'elle voulait dire (une question, un schéma, trois options). En bas : temps, focus, posture. **Un clic : le développeur coche.** | « Pas de décision dans le vide. Voilà ce qu'on m'a demandé ce matin… et voilà ce que ça voulait dire. Il y a encore du progrès à faire sur la présentation des questions. » |
| (2 bis. Zoom, `M`) | 20 s | Le schéma agrandi : chaque étape, le graphe, le second modèle, le prompt, une autre session. | « L'exemple : la mémoire d'agent avec engram. Les graphes de connaissance aident à mieux décider. » |
| 3. Spec et plan | 30 s | Décision → spec → plan, deux marques orange. | « On a restructuré ce qu'il faut pour déléguer : une orientation décidée, une spec, un plan. Je valide chacun. » |
| 4. Agents | 50 s | Les agents apparaissent sur la ligne, un agent se bloque, le conductor le relance, un humain reste au portique. | « Puis des IA codent pendant des semaines. Un conductor exécute le plan et relance. L'usine tourne. » |
| Sortie | 2 s | Le schéma seul, à plat : il devient un graphe sur la diapositive suivante. | « Reprenons cette architecture : c'est un graphe. » |

### Version courte (2 min)

Parcours `decide` → `build` : message hôte `{ slide: 'decision', type: 'sequence', views: ['decide', 'build'] }`.
L'entrée par le signe infini ne joue que si le parcours commence par `blind` ; version à 3 étapes :
`['blind', 'decide', 'build']` (2 min 45). Les chapitres retirés restent cliquables dans l'en-tête.

## 7. Vérifié / non vérifié

Voir le rapport de livraison ; les captures sont dans `shots/`.
