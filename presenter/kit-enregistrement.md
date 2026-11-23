# Kit d'enregistrement : voix, photos, vidéo

Pour le « mini moi » de la keynote /dev/mtl 2026 (vendredi 27 novembre, 8 h 30). Version du 22 novembre 2026.

Ce que ce kit alimente :

| Rendu | Ce qu'il lui faut | Pour quand |
|---|---|---|
| Avatar par défaut : ton personnage dessiné du slide bio, animé (bouche, clignements, gestes) | ta voix (ou rien : en muet sous-titré, tu parles) | plan qui doit marcher le 27 |
| Avatar réaliste du mode alternatif (`Ctrl+Shift+X`) | photos / vidéo du visage et du corps | après la voix ; sans garantie pour le 27 |
| Narration automatique FR (défaut) et EN | enregistrements, ou clone de ta voix (choix au § 6) | voix : mardi 24 au soir |

Tout se fait hors ligne. Rien n'est envoyé à un service en ligne. Rien n'est cherché ailleurs que dans ce que tu déposes.

## 1. Où déposer, comment nommer

Dossier : `presenter/private/` (ignoré par git, jamais copié dans `site/`).

```
presenter/private/
  voice/ref/      ref-fr-01.wav, ref-en-01.wav, silence-01.wav, libre-fr-01.wav
  voice/fr/       bio-1994.fr.t1.wav, bio-1994.fr.t2.wav, usine-y22.fr.t1.wav ...
  voice/en/       bio-1994.en.t1.wav ...
  photos/face/    face-01.jpg ... (ordre de prise)
  photos/expr/    expr-neutre.jpg, expr-sourire.jpg ... (noms du § 5.2)
  photos/body/    body-01.jpg ...
  video/          face-orbite.mp4, face-parle-fr.mp4, face-parle-en.mp4, body-orbite.mp4
  scan/           export d'une appli de scan, si tu en utilises une (§ 5.5)
```

- Voix : `<slide>-<chapitre>.<langue>.t<prise>.wav`. Les identifiants de chapitre sont ceux de `presenter/script.json` (ex. `bio/1994` → `bio-1994`). La prise la plus haute numérotée est celle utilisée, sauf indication.
- Liste des prises de narration : `presenter/dist/narration-takes.json`, écrit par `node presenter/tools/build.mjs`. Une entrée par chapitre, dans l'ordre du deck : `id`, `file` (nom du fichier attendu, avant `.t<prise>.wav`), le texte `fr` et `en` (et phrase par phrase dans `sentences`), `targetSec` (durée visée de la prise française à 130 mots par minute, pauses comprises), `targetSecAt140` (le même texte à 140) et `targetSecEn`. Le studio local peut la lire telle quelle ; elle ne contient aucun enregistrement.
- Pas de retouche, pas de filtre, pas de réduction de bruit, pas de « beauté » : je pars du brut.
- Ce qui reste privé pour toujours : captures brutes, photos sources, données d'entraînement, tout modèle de voix. Ce qui peut devenir public sur ton site, après ta validation fichier par fichier : l'audio final de la narration et l'avatar rendu.

## 2. Version minimale : 10 minutes, ce soir ou demain

Avec un téléphone et une pièce calme. Suffit pour : tester un clone local de ta voix, caler le personnage dessiné, lancer un premier essai d'avatar réaliste.

| # | Quoi | Durée | Fichier |
|---|---|---|---|
| 1 | Silence de la pièce, sans bouger | 20 s | `voice/ref/silence-01.wav` |
| 2 | Lecture du texte de référence français (§ 4.1), ton de scène, sans forcer | 3 min | `voice/ref/ref-fr-01.wav` |
| 3 | Lecture du texte de référence anglais (§ 4.2), ton accent habituel | 2 min | `voice/ref/ref-en-01.wav` |
| 4 | Parole libre : raconte ta keynote en une minute, comme à un collègue | 1 min | `voice/ref/libre-fr-01.wav` |
| 5 | 7 photos du visage (§ 5.1, série courte) + 4 photos en pied (face, dos, deux profils) | 3 min | `photos/face/`, `photos/body/` |

Appli dictaphone du téléphone en qualité maximale (« sans perte » / WAV si disponible, sinon M4A le plus haut débit), téléphone à 20 cm de la bouche, légèrement de côté, posé sur un support, pas tenu en main.

## 3. Voix : comment enregistrer

**Pièce.** La plus petite et la plus meublée : chambre, rideaux tirés, tapis, un placard ouvert plein de vêtements devant toi. Pas de cuisine ni de bureau vitré. Coupe ventilation, chauffage soufflant, frigo proche, notifications. Fais le test du clap : si tu entends une résonance, change de pièce ou tends une couette derrière le micro.

**Micro.** Par ordre de préférence : micro USB ou XLR à condensateur ou dynamique de podcast ; micro-cravate filaire ; casque-micro ; téléphone. Bonnette ou filtre anti-pop. Le même micro, la même place, le même réglage pour toute la série : c'est plus important que la qualité du micro.

**Placement.** 15 à 20 cm de la bouche (une main ouverte), micro légèrement de côté (30°) pour éviter les plosives, à hauteur de bouche. Debout si possible : c'est ta voix de scène. Texte sur un écran à hauteur des yeux, pas de feuille qui bruisse.

**Format.** WAV mono, 48 kHz, 24 bits (à défaut 44,1 kHz 16 bits). Jamais de MP3. Désactive tout traitement automatique : gain automatique, réduction de bruit, « amélioration de la voix ».

**Niveaux.** Parle à ton volume de scène et règle le gain pour que les crêtes arrivent entre −12 et −6 dBFS. Jamais au-dessus de −3 dBFS : une saturation ne se rattrape pas. Le silence de la pièce doit rester sous −55 dBFS. Vérification rapide après la première prise :

```
ffmpeg -hide_banner -i ref-fr-01.wav -af volumedetect -f null - 2>&1 | grep -E "mean_volume|max_volume"
```

`max_volume` attendu entre −12 et −3 dB ; `mean_volume` entre −28 et −18 dB.

**Débit et diction.** Environ 130 mots par minute (le calibrage du script). Une phrase par respiration. Une demi-seconde de silence entre deux phrases, une seconde entre deux paragraphes : c'est ce silence qui permet de caler les sous-titres automatiquement. Les chiffres et les sigles se lisent comme tu les diras sur scène (« h deux a », « M C P », « quarante heures »).

**Prises.** Un fichier par chapitre. En cas d'erreur : ne coupe pas, marque une pause de deux secondes et reprends la phrase entière. Deux prises complètes par chapitre valent mieux que dix reprises. Laisse une seconde de silence au début et à la fin. Bois de l'eau, pas de café juste avant, pas de voix du matin : enregistre en une seule séance par langue, à la même heure si tu en fais deux.

## 4. Textes de référence (pour un clone de ta voix)

Ils couvrent les sons de chaque langue, des questions, des chiffres et le vocabulaire de la keynote. Lis-les une fois d'une traite, naturellement. Ils ne seront diffusés nulle part.

### 4.1 Français (environ 3 minutes)

> Bonjour à toutes et à tous, et bienvenue à Montréal. Ce matin, je voudrais vous raconter comment un métier change de nature en moins de quatre ans.
>
> En mille neuf cent quatre-vingt-quatorze, j'avais dix-sept ans, et un gros livre bleu sur les réseaux de neurones. Un neurone, des poids, une descente de gradient : à dix-sept ans, ça se comprend très bien. Et quelque chose s'est allumé.
>
> Aujourd'hui, une usine logicielle ne ressemble plus à ce que nous connaissions. Des agents écrivent, testent, relisent ; des humains fixent l'intention, évaluent le risque et décident. Qui écrit le manuel ? Qui a le droit d'arrêter la ligne ? Ce sont des questions d'ingénieur, pas des questions de magie.
>
> Regardez bien : un graphe, une ontologie, quelques règles, beaucoup de jugement. Le harnais guide, la mémoire retient, la passerelle filtre. Vingt et un pour cent, quarante heures, trois mille processus, cinq millions de robots : les chiffres impressionnent, mais ils ne décident rien à notre place.
>
> Faut-il tout déléguer ? Non. Faut-il tout relire ? Non plus. Entre les deux, il y a un curseur, et c'est votre environnement qui le règle : un hôpital, une banque, un avionneur ou une jeune pousse ne choisiront pas le même cran.
>
> Je préfère une équipe qui doute au bon moment à une machine qui affirme tout le temps. Un vieux whisky, un zèbre fatigué, huit joyeux pingouins et un kiwi : voilà pour les sons rares. Le brouillard brun brouille les bruits ; l'agneau gagne la campagne ; un bon vin blanc, un parfum commun.
>
> Alors, et si le prochain grand chantier du développement, c'était l'ingénierie de la connaissance et de la délégation ? Merci, et bonne journée à /dev/mtl.

### 4.2 Anglais (environ 2 minutes)

> Good morning everyone, and welcome to Montréal. This morning I would like to show you how a craft changes its nature in less than four years.
>
> In nineteen ninety-four I was seventeen, with a thick blue book about neural networks. A neuron, some weights, gradient descent: at seventeen, you get it very well. And something switched on.
>
> Today a software factory no longer looks like the one we knew. Agents write, test and review; humans set the intent, weigh the risk and decide. Who writes the manual? Who is allowed to stop the line? These are engineering questions, not magic.
>
> Look closely: a graph, an ontology, a few rules, a lot of judgment. The harness guides, the memory keeps, the gateway filters. Twenty-one percent, forty hours, three thousand processes, five million robots: the figures are striking, yet they decide nothing for us.
>
> Should we delegate everything? No. Should we review everything? Not either. The quick brown fox jumps over the lazy dog; she sells sea shells; thirty-three thin thieves thought through the theory; a huge yellow yacht vanished in the azure haze.
>
> So what if the next great undertaking of software development were the engineering of knowledge and delegation? Thank you, and enjoy the day at /dev/mtl.

## 5. Images : photos, vidéo, scan

Pour l'avatar par défaut (ton personnage dessiné du slide bio), **aucune image n'est nécessaire**. Tout ce qui suit sert l'avatar réaliste du mode alternatif.

**Réglages communs.** Lumière douce et égale : face à une grande fenêtre par temps couvert, ou deux lampes diffuses de part et d'autre, à 45°. Pas de soleil direct, pas de plafonnier seul, pas de flash, pas de contre-jour. Fond uni et mat, clair, à un mètre derrière toi. Téléphone en objectif principal (pas le grand-angle, pas le mode portrait, pas de HDR agressif), résolution maximale, mise au point et exposition verrouillées. Pas de lunettes (reflets), front dégagé, peau non brillante, barbe comme elle sera le 27. Quelqu'un d'autre tient le téléphone, ou trépied et retardateur.

### 5.1 Visage

- **Série courte (7 photos)** : face ; trois quarts gauche et droit ; profil gauche et droit ; légère plongée ; légère contre-plongée. Expression neutre, bouche fermée, yeux vers l'objectif. Cadre : tête et épaules, la tête occupe les deux tiers de la hauteur.
- **Série complète (40 à 60 photos)** : trois tours autour de la tête, à hauteur des yeux, 30° au-dessus, 30° en dessous ; un cliché tous les 20° environ. Toi immobile sur une chaise, le photographe tourne. Recouvrement d'au moins deux tiers entre deux clichés. Inclure l'arrière du crâne et le dessus.
- **Variante vidéo** : `video/face-orbite.mp4`, 4K 30 i/s, un tour lent de 40 s à chacune des trois hauteurs, sans flou de bougé.

### 5.2 Expressions (une photo de face chacune, même cadrage, même lumière)

`expr-neutre`, `expr-sourire` (bouche fermée), `expr-rire` (dents visibles), `expr-machoire` (bouche grande ouverte), `expr-sourcils-haut`, `expr-sourcils-fronces`, `expr-yeux-fermes`, `expr-clin-g`, `expr-clin-d`, `expr-joues` (gonflées), `expr-moue` (lèvres en avant), puis les formes de bouche : `expr-a`, `expr-e`, `expr-i`, `expr-o`, `expr-ou`, `expr-m` (lèvres serrées), `expr-f` (lèvre inférieure sous les dents), `expr-s` (dents serrées, lèvres ouvertes), `expr-l` (langue derrière les dents du haut).

### 5.3 Vidéo « je parle » (le plus utile pour un avatar réaliste)

- `video/face-parle-fr.mp4` : 3 minutes, de face, à hauteur des yeux, trépied, 4K 30 i/s (ou 1080p 60 i/s), cadre tête et épaules, regard dans l'objectif. Lis le texte du § 4.1. Tête naturelle mais sans sortir du cadre, mains hors champ.
- `video/face-parle-en.mp4` : 2 minutes, texte du § 4.2.
- Dix secondes immobile, neutre, bouche fermée, au début et à la fin.
- Son : le même micro que pour la voix si possible (sinon le son du téléphone suffit pour la synchronisation).

### 5.4 Corps entier

- **Tenue** : celle de la scène. Vêtements ajustés, mats, sans motif fin ni rayures, pas de noir pur ni de blanc pur, rien de brillant. Si tu veux le hoodie orange du personnage, c'est le moment.
- **Pose** : debout, pieds écartés de la largeur des épaules, bras écartés du corps à 30 à 45° (pose en A), doigts légèrement écartés, regard droit.
- **Série courte (4 photos)** : face, dos, profil gauche, profil droit, en pied, téléphone à hauteur de poitrine, à 3 mètres.
- **Série complète (60 à 90 photos)** : deux tours (hauteur de poitrine, puis hauteur de tête en plongée légère), un cliché tous les 15°, plus un tour serré sur les mains et les chaussures. Ou `video/body-orbite.mp4`, 4K, un tour lent de 60 s à chaque hauteur. Tu ne bouges pas ; respire doucement.
- Dix secondes de marche vers l'objectif et un geste de présentation (bras vers l'écran) en vidéo, pour reproduire ta gestuelle : `video/body-gestes.mp4`.

### 5.5 Applis de scan sur téléphone

| Appli | Où se fait le calcul | Statut |
|---|---|---|
| Scaniverse (iOS, Android) | sur le téléphone ; export local (mesh ou splat) | utilisable sans envoi ; à confirmer sur ta version dans les réglages avant de scanner |
| Live Link Face (iPhone avec Face ID) | sur le téléphone ; enregistre les 52 coefficients d'expression ARKit et une vidéo, export par fichier | utilisable sans envoi ; très utile pour animer un visage 3D |
| Polycam, Luma, RealityScan mobile, KIRI | calcul dans le nuage de l'éditeur : tes images y sont envoyées, compte requis | **décision à prendre par toi**, pas utilisé par défaut |

Si tu n'as pas d'iPhone avec Face ID : ignore Live Link Face, la vidéo du § 5.3 suffit.

## 6. « Voix réelle » : les trois façons, à toi de choisir

| | (a) Tu enregistres tout, FR et EN | (b) Tu enregistres le FR ; un clone local de ta voix dit l'EN | (c) Clone local pour les deux, tu corriges par des prises |
|---|---|---|---|
| Ce que tu fournis | script complet deux fois | script FR + références § 4 | références § 4 + prises de correction |
| Ton temps (version 25 min : 52 chapitres, environ 2 840 mots en français, 2 750 en anglais) | 3 h (deux séances de 1 h 30) | 1 h 30 | 10 min + 30 à 40 min de corrections |
| Temps de préparation ensuite | 2 h (découpe, calage) | 3 à 5 h (installation, génération, écoute) | 4 à 6 h |
| Qualité attendue | la meilleure : c'est toi, avec ton intention | FR : la meilleure. EN : timbre proche, prosodie plus plate, accent qui peut dériver | timbre proche, intonation moins vivante, erreurs sur chiffres, sigles et noms propres |
| Modifier une phrase après coup | nouvelle prise | FR : nouvelle prise ; EN : régénération en une minute | régénération en une minute |
| Risques | fatigue en fin de séance, différences de son entre séances | décalage de naturel entre FR et EN ; le clone est un outil Python local à installer hors du dépôt (ta décision) | voix « presque toi » qui peut gêner la salle ; mêmes contraintes d'outil ; un modèle de ta voix existe sur ta machine et doit rester privé |
| Ce qu'il faut dire au public | rien de particulier : enregistrement de ta voix | mention visible « voix anglaise : synthèse à partir de la voix de l'orateur » | mention visible « voix de synthèse à partir de la voix de l'orateur » |
| Données | restent chez toi | restent chez toi si l'outil est local | restent chez toi si l'outil est local |

Recommandation : **(b)**, en commençant par le français dès maintenant (le français est la langue par défaut de la conférence, donc la seule nécessaire le 27). L'anglais par clone se décide après écoute d'un essai sur le texte de référence. Si l'essai ne te convainc pas : (a) pour les chapitres courts en anglais, sous-titres anglais seuls pour le reste.

Dans tous les cas le lecteur affiche une mention dès qu'une voix de synthèse ou un avatar est à l'écran. Un service de clonage en ligne (envoi de ta voix à un tiers) n'est utilisé dans aucune de ces options ; s'il devait l'être, ce serait une décision séparée, avec la liste de ce qui part et où.

## 7. Version complète et calendrier

| Quand | Quoi | Durée pour toi |
|---|---|---|
| Dimanche 22 ou lundi 23 | version minimale (§ 2) | 10 min |
| Lundi 23 | tu relis `presenter/script-a-valider.md` (brouillon de 25 min, durée par chapitre), tu corriges le texte | 45 min à 1 h |
| Mardi 24 au soir, au plus tard | narration française complète (version 25 min, texte validé dans `presenter/script-a-valider.md`), un fichier par chapitre, 2 prises | 1 h 30 |
| Mardi 24 ou mercredi 25 | vidéo « je parle » (§ 5.3), séries complètes visage et corps (§ 5.1, 5.4), expressions (§ 5.2) | 45 min |
| Mercredi 25 midi | si option (a) : narration anglaise complète | 1 h 30 |
| Mercredi 25 soir | écoute et validation de l'audio final, des sous-titres, de l'avatar | 30 min |
| Jeudi 26 | répétition sur la machine de scène ; plus aucun changement après | — |

Passé mardi soir sans narration française : le 27, le repli est le personnage dessiné en muet sous-titré (tu parles en direct) ; statut : vérifié le 22 novembre sur une copie du deck (52 chapitres enchaînés), pas encore intégré au deck publié ni essayé sur le projecteur.

## 8. Liste de contrôle avant de déposer

- [ ] Un fichier par chapitre, nommé comme au § 1, dans `presenter/private/`.
- [ ] `max_volume` entre −12 et −3 dB, aucun passage saturé.
- [ ] Une seconde de silence au début et à la fin, des pauses nettes entre les phrases.
- [ ] Même micro, même place, même pièce pour toute une langue.
- [ ] Photos nettes, non retouchées, lumière égale, fond uni.
- [ ] Rien n'a été envoyé à une appli en ligne ; rien n'est dans un dossier synchronisé (iCloud, Drive, Dropbox) si tu veux que cela reste sur la machine.
