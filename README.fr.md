# Keynote d'ouverture de /dev/mtl 2026

> English version: [README.md](README.md)

**« Du code à la décision : les développeurs, éclaireurs de l'IA ? »** — keynote d'ouverture de
[/dev/mtl 2026](https://www.dev-mtl.ca/) (vendredi 27 novembre 2026, Montréal), par Fabien Antoine.

En ligne : **https://dev-mtl-keynote-2026.sent-tech.ca** — 2D / 3D, français / anglais, scénarios fast-track et
full-track, PDF téléchargeables.

Ce dépôt contient toute la présentation sous forme de code : les slides, le lecteur, la narration, la salle 3D, les
outils d'écriture locaux et les vérifications. Le site publié est statique et fonctionne hors ligne.

## Voir la présentation

- [Français](https://youtu.be/hQyJZ6WUpL8)
- [Anglais](https://youtu.be/f4c7QDhpL-E)

## Comment ça a été fait

- **Construit par des agents IA sous une session chef d'orchestre.** Une session Claude Code a orchestré le travail
  et l'a délégué à des sous-agents : des modèles Claude (**Fable 5.2**, **Opus 5.5**) via les sous-agents de Claude
  Code, et des couloirs Gemini nommés **« Carbon »**, **« Neon »** et **« Hydrogen »** lancés par le CLI `agy`
  (outillage h2a). L'orateur a donné l'intention, relu à l'écran et décidé ; les agents ont écrit, construit et vérifié.
- **Six jours de commits** : 268 commits du 2026-11-22 au 2026-11-27 (40 / 57 / 52 / 47 / 52 / 20 par jour), 40 en
  semaine ISO 47 et 228 en semaine 48. Source : `git log`, 2026-11-27.
- **Conventions imposées aux agents** :
  - un seul verrou de build partagé : des agents en parallèle ne lancent jamais deux builds du site ni deux
    vérifications en même temps ;
  - CI conditionnelle : la vérification de bout en bout ne lance que les groupes de tests touchés par le diff depuis
    le dernier déploiement ;
  - aucun Python : Node 22 et binaires natifs uniquement (règle de chaîne d'approvisionnement) ;
  - chaque slide est un fichier HTML autonome ; rien n'est chargé depuis une autre origine à l'exécution ;
  - le matériel privé (enregistrements de voix, photos, scans) reste hors du dépôt ; seules les sorties validées sont
    commitées.

## Combien de tokens

Mesuré, pas estimé. Source : les transcriptions locales Claude Code de ce projet (session chef d'orchestre et ses
sous-agents, 103 fichiers), dédoublonnées par identifiant de message. Période couverte : du 2026-11-21 13:14 UTC au
2026-11-27 20:11 UTC. Mesure du 2026-11-27.

| Famille de modèle | Messages | Entrée | Sortie | Écriture cache | Lecture cache |
|---|---:|---:|---:|---:|---:|
| Fable 5.2 | 5 236 | 11 056 | 7 896 411 | 42 919 212 | 1 145 564 544 |
| Opus 5.5 | 4 297 | 10 898 | 2 788 041 | 20 861 523 | 1 825 142 242 |
| Sonnet 5.5 | 6 | 12 | 18 790 | 98 115 | 376 937 |
| Haiku 5.5 | 13 | 28 | 13 114 | 97 130 | 146 824 |
| **Total** | **9 552** | **21 994** | **10 716 356** | **63 975 980** | **2 971 230 547** |

- Les quatre colonnes réunies : environ **3,05 milliards de tokens**, dont 97,5 % de lectures de cache (le même
  contexte relu à chaque étape). Texte réellement généré : **10,7 millions de tokens de sortie**.
- Les sous-agents ont produit 8,56 millions des tokens de sortie, la session chef d'orchestre 2,16 millions.
- **Couloirs Gemini (Carbon, Neon, Hydrogen) : non mesuré.** Les exécutions `agy` n'ont pas conservé de journal
  d'usage, sauf deux (171 330 tokens à elles deux). 108 consignes ont été envoyées au seul couloir Carbon (nombre de
  fichiers de consigne, 2026-11-27).
- **Mistral Voxtral (voix) : usage de l'API non mesuré.** Comptages disponibles dans les rapports de voix :
  620 prises candidates sur trois jeux de narration (rapports du 2026-11-23 au 2026-11-25), plus 79 entrées dans le
  rapport des prises par scénario (2026-11-27). Chaque candidate correspond à une synthèse et une retranscription.

## Fonctionnalités

- **Bilingue partout.** Slides, en-tête, narration, sous-titres, libellés 3D, PDF et outils existent en français et
  en anglais ; le build échoue si les deux scripts n'ont pas le même nombre de phrases par chapitre.
- **La voix clonée de l'orateur.** La narration est synthétisée avec Mistral Voxtral TTS à partir d'une référence de
  la voix de l'orateur. Chaque prise est vérifiée : retranscrite et comparée au script, analysée pour détecter les
  hésitations et les mots de remplissage, générée à partir d'une seule voix de référence, et normalisée en niveau
  sonore d'un chapitre à l'autre. Une mention reste à l'écran dès que la voix est synthétique.
- **Narration synchronisée aux slides.** Des repères (`◆`) placés dans le texte déclenchent les actions du slide (un
  poste s'allume, une étape, un extrait) quand la voix y arrive ; les fenêtres de phrases viennent des temps de mots
  de chaque prise.
- **Transition 2D / 3D.** Une salle cinématique Three.js : le chapitre à l'écran se transforme en monde 3D (une
  usine sur un quai sous la pluie de novembre), le deck s'affiche sur un écran dans le décor, et un avatar de
  l'orateur marche et parle. La 3D est le mode par défaut sur ordinateur (WebGL2 matériel et écran d'au moins
  900 px) ; une icône cube et `?3d=0|1` font la bascule.
- **Éditeur de scénario (sous-titres).** Local uniquement, mode « Éditable » : tout le script en un seul texte avec
  trois marqueurs (`§` slide, `¶` phrase et sous-titre, `◆` action) ; fork, renommage et suppression de scénarios ;
  slides masqués par scénario ; traduction automatique de l'autre langue ; enregistrement automatique. Deux
  scénarios sont publiés : **fast-track** et **full-track**, chacun avec son texte et ses prises de voix.
- **Synchronisation multi-écrans.** Trois rôles (orateur, télécommande, écran) : un téléphone sert de télécommande
  (suivant / précédent, scénario, sous-titres, 2D / 3D, mode du sondage), la vue orateur est un prompteur, l'écran suit.
- **Sondage en direct.** Page du questionnaire, vue salle, chapitre des résultats dans le deck, modes répétition et
  direct, et un simulateur de salle qui pilote de vrais navigateurs.
- **Commentaires en ligne** sur n'importe quel élément d'un slide, modérés avant publication.
- **CI conditionnelle.** Le deck est parcouru de bout en bout dans un navigateur sans interface avant chaque
  déploiement ; une vérification en échec bloque la publication.
- **Hors ligne et PDF.** Le site fonctionne depuis `file://` ; le deck se télécharge en PDF par scénario et par langue.

## Défis et leçons apprises

- **Une voix qui sonne juste.** Les premiers jeux avaient des hésitations et une dérive de timbre entre chapitres.
  Ce qui a réglé le problème : une seule voix de référence pour toutes les prises, plusieurs candidates par chapitre
  avec une notation automatique, et des prises refaites phrase par phrase.
- **Garder texte, voix et image alignés.** Tout changement de phrase déplace les repères ; ils sont recalculés à
  partir des marqueurs, et les vérifications comparent la piste de clics prévue à ce que le slide affiche.
- **Deux rendus d'une même présentation.** Les scènes 3D lisent leur disposition dans les sources des slides 2D au
  moment du build : rien n'est saisi deux fois et les deux restent cohérents.
- **Beaucoup d'agents, un seul dépôt.** Le travail en parallèle a demandé le verrou de build partagé, un site
  construit à part puis permuté, et une CI qui met les exécutions en file au lieu de les annuler.
- **Sondage en direct, leçon apprise.** La participation demandait une connexion par e-mail vérifié. Le fournisseur
  d'identité limite les requêtes par adresse IP, et une salle de conférence partage une seule adresse : le
  simulateur de salle a montré que 150 personnes se connectant en quelques minutes n'était pas réaliste.
  L'infrastructure reste dans le dépôt à titre de trace.

## Lancer en local

Node 22 ou plus récent.

```bash
npm ci
npx playwright-core install --only-shell chromium   # ou PLAYWRIGHT_CORE / CHROMIUM vers une installation existante
npm run build     # construit site/ (lecteur + chaque slide construit), puis le durcit (noindex, CSP)
npm run local     # le serveur local unique, avec édition des textes et des scénarios : http://127.0.0.1:8790/
npm run check     # vérification de bout en bout du deck (tous les chapitres, en http et en file://)
```

- Vérification conditionnelle, comme en CI : `CHECK_SINCE=<réf git> npm run check` (ou `CHECK_CHANGED=<chemins>`) ne
  lance que les groupes de tests touchés par le diff ; `CHECK_FULL=1` force le parcours complet.
- `npm run review` est le serveur local sans édition ; `npm run check:live` vérifie le site publié.
- Le matériel de voix privé n'est pas dans le dépôt : `LOCAL_PRESENTER=0 npm run local` démarre sans le build de la
  narration privée.
- D'autres fichiers ne sont pas dans le dépôt (l'extrait de film, la couverture du livre, les photos des intervenants, la
  couche LinkedIn, l'audio publié de la narration et l'avatar, et les slides qui les intègrent) :
  [assets/manifest.json](assets/manifest.json) donne pour chacun sa source et sa régénération.
  `node tools/assets-pull.mjs --derive` les restaure depuis le bucket privé (clés requises) et reconstruit les slides
  qui les intègrent.

## Plan du dépôt

| Dossier | Contenu |
|---|---|
| `slides/` | un dossier par slide (`ouverture`, `bio`, `usine`, `journee`, `connaissance`, `decision`, `delegation`, `sondage`) : sources, données, build, fichier construit dans `dist/` |
| `deck/` | le lecteur : en-tête, transitions, ordre de passage (`deck-data.js`), menus 2D / 3D et PDF |
| `presenter/` | scripts de narration et scénarios, sous-titres, pilote automatique, synchronisation multi-écrans, outillage de voix, prises publiées |
| `cinematic/` | le mode 3D (Three.js) : salle, usine, avatar, scènes par chapitre |
| `review/` | le serveur local (commentaires, éditeur de textes et de scénarios) et les services en ligne de commentaires et de synchronisation |
| `polls/` | le sondage : questionnaire, vue salle, analyse, bibliothèque serveur |
| `tools/` | build du site, durcissement, vérifications de bout en bout, publication des médias, simulateur de salle |
| `assets/` | `manifest.json` : provenance, empreinte et régénération des fichiers gardés hors du dépôt |
| `research/`, `engram/` | sources et données de l'orateur derrière les slides |
| `artifact/` | prototypes antérieurs du film 3D et de l'usine |
| `.github/` | le workflow Pages (build, vérification, déploiement) |

Plus de détail (en anglais) : [presenter/README.md](presenter/README.md), [cinematic/README.md](cinematic/README.md),
[review/REMOTE.md](review/REMOTE.md), [polls/README.md](polls/README.md) et le `README.md` de chaque slide.

## Remerciements

Merci aux organisateurs et aux bénévoles de **[/dev/mtl](https://www.dev-mtl.ca/)** pour l'invitation et pour la scène.

Crédits tiers :

- [three.js](https://threejs.org/) r170 (MIT) — mode 3D.
- Modèles de robots Unitree H1 et G1 de MuJoCo Menagerie (BSD-3-Clause) — les agents de l'usine 3D.
- Police [Inter](https://github.com/rsms/inter) (SIL Open Font License 1.1).
- Svelte 5, Hono, jose, esbuild, playwright-core, et les paquets `@sentropic` (design system et commentaires).
- Mistral Voxtral — synthèse et transcription de la parole.
- Photos des conférenciers de la journée : les photos publiques de dev-mtl.ca ; elles appartiennent à leurs titulaires.
- *Les Simpson, le film* (2007) — © 20th Century Studios, extrait présenté à titre de citation.

Liste complète pour le mode 3D : [cinematic/LICENSES.md](cinematic/LICENSES.md).

## Licence

- Code : MIT ([LICENSE](LICENSE)).
- Narration, textes, visuels, voix et image de l'orateur : tous droits réservés ([NOTICE](NOTICE)).
- Médias tiers non inclus ; leur provenance est dans [assets/manifest.json](assets/manifest.json). Les composants tiers
  inclus gardent leur propre licence (voir ci-dessus).
