# Slide « delegation » (B2) — décisions, sources, points à confirmer

Seconde moitié de la partie « savoir décider » : Graphe → Deux apports → Piloter.
Livrable : `dist/delegation.html` (un seul fichier, ~850 kB, `file://` et iframe, aucun appel réseau).
Français par défaut (bascule EN/FR dans l'en-tête, touche `L`, ou message `lang`). État au 22 nov. 2026.

## 1. Pilotage

| Entrée | Action |
|---|---|
| `→` `↓` `PageDown` `Espace`, clic sur le fond, clicker | étape suivante |
| `←` `↑` `PageUp` `Backspace` | étape précédente |
| `Home` / `End`, `1`…`5` | première / dernière étape, étape n |
| frise de l'en-tête | Graphe, Deux apports, Piloter (cliquable à tout moment, transition interruptible) |
| clic sur un nœud | panneau de détail (nom complet, description publique, liens, relations, statut) |
| clic sur une classe | plie / déplie ses entités, et ouvre son panneau ; `F` : tout plier / déplier |
| molette, pincement, `+` `-` ; glisser le fond ; glisser un nœud | zoom, déplacement, déplacement d'un nœud (chapitre Graphe) |
| double-clic, `Esc` | vue initiale (`Esc` ferme d'abord le panneau) |
| `I` ou clic sur le titre | « À propos de cette étape » : texte, sources et statuts |
| `L` | langue ; `P` ou `?fps=1` : compteur d'images |

Options d'URL : `#view=two`, `#step=3`, `#view=org&lang=en`, `?renderer=2d` (sans WebGL), `?motion=reduce`.

Vues (`goto`) : `frame` (image d'entrée, hors parcours), `graph`, `two`, `manage`, `dry`, `org`.
Parcours par défaut : `graph → two → manage → dry → org`. Pour le réorganiser durablement : `data/terms.json`,
clé `sequence`, puis `node tools/build.mjs`. À chaud : message `{slide:'delegation', type:'sequence', views:[...]}`
(sous-ensemble, ordre libre, liste vide = parcours par défaut ; points, suivant/précédent et `edge` suivent).

API hôte (même contrat que `slides/journee`) : `next`, `prev`, `goto {view|step}`, `enter {from:'start'|'end'}`, `lang`,
`sequence`, `pause`, `resume`, `state`. Émis : `ready` (avec `views`, `sequence`, `labels {id:{en,fr}}`), `state`, `edge`.
- `enter` depuis le début : affiche l'image d'entrée (identique à la dernière image de `decision`), puis lance seul
  le morphing vers le graphe après 0,35 s.
- `next` après la dernière étape : `edge` est émis tout de suite, puis ~1,4 s de sortie vers une ligne d'encre
  (x 70 → 1850, y 600, 3,4 px, `#0b0d32`), l'axe de `journee`. `prev` pendant la sortie revient à l'étape.

Outils : `node tools/build.mjs` ; `node tools/shots.mjs all` (captures et contrôles, onglet propre sur le Chrome
`[::1]:9333`) ; `sh tools/gpu-shell.sh fps` (Chrome jetable avec GPU matériel, port 9479, arrêté à la fin).

## 2. Storyboard et minutage (≈ 3 min 30)

| # | Vue | À l'écran | Ce que dit l'orateur | Durée |
|---|---|---|---|---|
| 0 | `frame` → `graph` | Les cinq cartes et quatre flèches du tableau de décision deviennent sept classes, puis les entités sortent des classes (1,7 s, automatique) | « Cette architecture, c'est un graphe. » | 10 s |
| 1 | `graph` | Classes : User story, Spécification, Décision, Commit, Dépôt, Librairie, Service cloud ; relations typées : précise, décidée par, implémente, contient, publiée depuis, déployé sur, dépend de. Le graphe vit : simulation de forces, dérive lente, arêtes fines courbées autour des libellés. Clic possible sur `engram`, `focus`… | « Des entités et des relations : librairies, dépôts, commits, spécifications, user stories, services cloud. » | 45 s |
| 2 | `two` | Le graphe se replie à gauche : **Ontologies = LLM Wiki** → `@sentropic/engram`. À droite : **Décisions = ASD-STE100** + diagrammes, HTML, vidéo → `@sentropic/focus`, `@sentropic/artifacts` | « Deux apports de Karpathy en 2026 : le wiki entretenu par le modèle, et quatre formats pour comprendre ce qu'il produit. Je publie une librairie pour chacun. » | 50 s |
| 3 | `manage` | Recul de caméra (2,3 s) : le graphe devient un tableau dans l'usine ; 1 structure sa connaissance, 2 co-conçoit, 3 décide les orientations, 4 délègue ; 12 agents, jauges pleines | « Le développeur structure, co-conçoit, décide, puis délègue. Il pilote son usine. » | 35 s |
| 4 | `dry` | 12 → 40 agents en 5 s ; les jauges Tokens, Calcul, Réseau se vident, « pénurie », des agents s'affaissent | « À force de déléguer à des dizaines d'agents, il gère des ressources, et il arrive à des pénuries. » | 30 s |
| 5 | `org` | 24 agents rangés, jauges sous un seuil ; budgets, files d'attente, priorités ; « Un vrai gain de productivité » (point de vue de l'orateur) | « Il est le premier confronté à cette gestion, de façon organisée, avec un vrai gain. » | 30 s |
| 6 | sortie | Tout s'efface vers une ligne : l'axe du temps de la slide suivante | (enchaîne) | 2 s |

**Version courte (≈ 1 min 15)** : `sequence: ['graph','two','org']` — le recul de caméra se fait alors directement
vers l'usine organisée. Version très courte (40 s) : `['two','org']`.

## 3. Sources et statuts

| Sujet | Statut | Détail |
|---|---|---|
| Karpathy, « LLM Wiki » (`llm-wiki.md`), gist GitHub, 4 avril 2026 | `verified` (repris de `slides/journee/data/timeline.json` et `research/C-graph-factory-people.md` ; non relu par moi) | https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f — citation : « the wiki is a persistent, compounding artifact. » |
| Prénom | corrigé | **Andrej** Karpathy (et non Andreas) |
| Karpathy et ASD-STE100 | `verified` (texte complet, 1 816 caractères, vérifié le 22 nov. 2026 sur la copie enregistrée dans la recherche de l'owner, `h2a/tmp/h-cond/ste100/fable/` ; X lui-même non ouvert) | Message sur X du **2 octobre 2026, 00:37 UTC** (soir du 1er octobre, heure du Pacifique) : https://x.com/karpathy/status/2105819303471976479 — phrase citée sur scène, exacte : « We'll be spending a lot more time trying to understand the outputs of language models. » La mention « 80% of the way to ASD-STE100 » adoucit une consigne ; ce n'est pas une mesure et elle n'est pas affichée comme un chiffre (elle figure seulement dans le panneau, avec cette précision). |
| Quatre formats | `verified` (même source) | Quatre rubriques dans le message, dans cet ordre : *Writing* (ASD-STE100), *Diagrams / images*, *Web pages* (« in HTML »), *Explainer videos* (« 3b1b style », « audio narration »). La slide suit cet ordre : Écriture contrôlée, Diagrammes et images, Pages web en HTML, Vidéos explicatives. |
| « Ontologies = LLM Wiki », « Décisions = ASD-STE100 » | lecture de l'orateur | Affiché avec la pastille « Lecture de l'orateur » ; aucune citation attribuée. Karpathy ne parle ni d'« ontologie » ni de « dossier de décision ». |
| ASD-STE100 | `verified` (page ASD lue le 22 nov. 2026) | Simplified Technical English, langue naturelle contrôlée ; « STE was created in the 1980s by the European aerospace industry under the former AECMA (now ASD) » ; maintenu par l'ASD STE Maintenance Group. https://asd-europe.org/standards-specifications/simplified-technical-english — Édition 9 du 15 janv. 2025, gratuit depuis l'édition 6 (2013) : `secondary` (tcworld, Wikipédia ; asd-ste100.org a répondu 403). C'est une norme pour l'**anglais** : la slide ne qualifie aucun texte français de STE. |
| `@sentropic/engram` 0.28.0 | `verified` (registre npm, 22 nov. 2026) | MIT, dépôt https://github.com/rhanka/engram ; « Engram turns a corpus into a reconciled, ontology-typed knowledge graph. » |
| `@sentropic/focus` 0.6.0 | `verified` (registre npm) | MIT, dépôt `rhanka/h2a`, dossier `packages/focus` ; « the concrete decision-dossier document model + deterministic terminal/MD/HTML renderers ». Lien affiché : https://www.npmjs.com/package/@sentropic/focus |
| `@sentropic/artifacts` 0.2.28 | `verified` (registre npm) | MIT, dépôt `rhanka/sentropic` ; « Generic configurable artifacts MCP and artifact service ». |
| Dépendances entre librairies (h2a → focus, track, engram, graph ; focus → track ; engram → graph ; design-system-svelte → graph) et dépôt de chaque paquet | `verified` (champs `dependencies` et `repository` du registre npm) | Aucun contenu de dépôt privé, aucun message de commit. |
| 40 127 commits (janv. 2025 → 22 nov. 2026), 7 588 en nov. 2026 | `verified` (`slides/bio/data/figures.json`) | Agrégats ; inclut des commits écrits par des agents ; le panneau dit que ce n'est pas une mesure de productivité. |
| User stories, spec / plan / UAT, dossier de décision, services cloud du graphe | illustratif | Exemples génériques, marqués « illustratif » dans les panneaux. |
| Gain de productivité | point de vue de l'orateur | Aucun chiffre sur scène. Le panneau (`I`) cite, d'après `research/A-stats-cabinets.md` (non relu par moi) : Bain, Technology Report 2026 (29 sept. 2026) : « organisations capture 20–27% gains today », « 47% more concurrent workstreams » ; Faros AI 2026 : débit de tâches +33,7 %, déploiements −11,7 %, revue ≈ 5x. |
| Pénuries de tokens / calcul / réseau | point de vue de l'orateur | Jauges marquées « illustration, pas une mesure ». Aucune source cherchée. |

## 4. Interprétations (à valider)

1. **« artefact/focus »** : j'affiche deux liens à droite, `@sentropic/focus` (modèle de dossier de décision et rendus HTML) et `@sentropic/artifacts`. Si un seul est voulu, retirer l'autre dans `src/main.js` (`buildTwo`).
2. **Lien engram** : vers GitHub (`github.com/rhanka/engram`) ; focus et artifacts vers npm (focus vit dans le dépôt `rhanka/h2a`).
3. **Correspondance cartes → classes** (morphing d'entrée, purement visuelle) : carte centrale « le graphe » → Dépôt et Librairie ; « chaque étape » → Commit ; « second modèle » → Spécification et Décision ; « le prompt » → User story ; « autre session » → Service cloud.
4. **Classe « Décision »** ajoutée à la liste de l'owner (librairies, dépôts, commits, spécifications, user stories, services cloud) pour porter la relation « décidée par ».
5. **Trois sous-étapes pour « Piloter »** (`manage`, `dry`, `org`) dans la même frise ; l'en-tête ne montre que trois chapitres.
6. **Nombre d'agents** 12 → 40 → 24 : dessin (« des dizaines d'agents »), pas une mesure.
7. La géométrie de l'usine (tapis, agents, chef d'orchestre, pupitre) est copiée de `slides/decision/src/scene.js` ; le tableau porte ici le vrai graphe réduit, et non un dessin de remplacement.

## 5. Alternatives de formulation

| Affiché (FR / EN) | Alternatives |
|---|---|
| Librairie / Library | « Bibliothèque » (français normatif) ; « Paquet » |
| Dépôt / Repository | « Repository » (mot de l'owner) |
| Deux apports / Two contributions | « Deux apports de Karpathy » ; « Deux idées de 2026 » |
| Ontologies = LLM Wiki | « Connaissance = LLM Wiki » ; « Mémoire = LLM Wiki » |
| Décisions = ASD-STE100 | « Décider = lire clair » ; « Dossiers de décision = ASD-STE100 + 3 formats » |
| Écriture contrôlée | « Vocabulaire contrôlé » ; « Anglais contrôlé » |
| Piloter / Manage | « Manager » (mot de l'owner : « il manage son usine ») ; « Diriger » |
| Le développeur pilote son usine | « Le développeur manage son usine » |
| décide les orientations | « décide » ; « tranche » |
| Des dizaines d'agents : les ressources s'épuisent | « Des dizaines d'agents : la pénurie » |
| Gestion organisée, gain réel | « Organiser la rareté » ; « Gérer, pour gagner vraiment » |
| Tokens / Calcul / Réseau | « Jetons » ; « Compute » ; « Bande passante » |
| files d'attente | « files » ; « ordonnancement » |
| Point de vue de l'orateur | « Avis de l'orateur » |

## 6. Points à confirmer par l'owner

1. (Réglé) Message de Karpathy vérifié sur la recherche de l'owner ; date fixée au 2 octobre 2026 ; une phrase exacte est citée.
2. « artefact/focus » : un lien ou deux (voir §4.1) ; lien npm ou GitHub.
3. « Librairie » ou « Bibliothèque ».
4. (Réglé) Agrégats de commits conservés dans le graphe : accepté par l'owner. Logiciels open source et site public : liens publics assumés.
5. Services cloud génériques : les remplacer par des noms réels si l'owner veut les montrer.
6. Souhaite-t-on un chiffre sourcé (Bain) sur scène à l'étape `org`, ou seulement dans le panneau ?
