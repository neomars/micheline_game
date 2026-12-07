# Micheline — les jeux bretons

Un jeu vidéo **deux-en-un**, tout en **affiche bretonne** (encre bleu marine, papier crème, rouge et jaune, rayures gwenn-ha-du, hermines, triskell, fanions), 100 % Bretagne. Il est pensé pour être joué **à la télécommande** (Fire TV), et reste jouable au clavier, à la souris et au doigt.

| | Jeu | État |
|---|---|---|
| 1 | **Tranch’Breizh** — un jeu de coupe façon *Fruit Ninja*, où les fruits sont remplacés par des produits bretons | jouable |
| 2 | à venir (la carte « Bientôt… » de l’accueil l’attend) | – |

## Tranch’Breizh

Des produits de Bretagne sont lancés en l’air. L’écran est partagé en **quatre zones** (haut, droite, bas, gauche) par ses deux diagonales, et chaque zone a sa **flèche** de la télécommande. Quand des produits passent dans une zone, **appuie sur la flèche de cette zone : tout ce qui s’y trouve est tranché d’un coup.**

- **Quatre touches, quatre zones** : ↑ haut, → droite, ↓ bas, ← gauche. Les zones qui contiennent des produits s’éclairent, et les quatre « boutons » de l’écran s’allument quand on appuie.
- **Flèche pour rien** : appuyer sur une zone vide bloque les touches un court instant (de moins en moins indulgent d’un niveau à l’autre). Pendant le fest-noz, on a le droit de s’amuser.
- **Un peu de souplesse** : un produit qui vient de quitter une zone peut encore être tranché pendant 0,15 s.
- **Produits** : chou-fleur et oignon rosé de Roscoff, beurre salé, huître, artichaut, crêpes, kouign-amann, fraise de Plougastel, pomme à cidre, sardine, tourteau, coquille Saint-Jacques, moule de bouchot, omelette de la Mère Poulard. Les huîtres, le tourteau, la coquille, l’omelette et le kouign-amann rapportent 2 points, les autres 1.
- **Oursins** : à éviter ! Les trancher coûte une coiffe. Une zone où il y a un oursin devient rouge : attends qu’il soit passé.
- **Trois coiffes = trois vies** : un produit qui retombe sans être tranché fait perdre une coiffe.
- **Combos** : trancher trois produits (ou plus) coup sur coup donne des points bonus.
- **Bonus rares** : la *bolée de cidre* ralentit le temps (« Marée basse »), le *kouign-amann doré* lance le fest-noz (points ×2).
- **Carnet des produits** : chaque produit tranché pour la première fois s’y inscrit, avec sa petite anecdote.

### Les niveaux : trois coiffes bigoudènes, trois lieux

| Coiffe | Lieu | Objectif | Ambiance |
|---|---|---|---|
| **Bronze** | **Cancale** | 60 points | les parcs à huîtres au lever du jour, pour s’échauffer |
| **Argent** | **Saint-Malo** | 130 points | les remparts de la cité corsaire au soleil couchant, ça va plus vite |
| **Or** | **Mont-Saint-Michel** | 200 points | le Mont illuminé sous les étoiles, rythme endiablé : seuls les experts tiennent |

Atteindre l’objectif remporte la coiffe du niveau et débloque la suivante. Jusqu’à **3 étoiles** par niveau (3 : aucune coiffe perdue, 2 : au moins deux coiffes restantes, 1 : le reste). Les scores, étoiles, niveaux débloqués et le carnet sont **sauvegardés dans le navigateur** (le lien « Tout débloquer » en bas de l’écran des niveaux donne accès aux trois coiffes tout de suite).

### Commandes

| Action | Télécommande Fire TV | Clavier (Ubuntu, etc.) | Souris / tactile |
|---|---|---|---|
| Trancher la zone du haut / droite / bas / gauche | ↑ → ↓ ← du pavé directionnel | flèches (ou `W` `D` `S` `A` — `Z` `D` `S` `Q` sur un clavier AZERTY) | toucher / cliquer la zone |
| Se déplacer dans les menus | pavé directionnel | flèches | pointer |
| Valider | Sélection (rond du milieu) | `Entrée` | cliquer |
| Retour / fermer | Retour | `Échap` ou `Retour arrière` | boutons à l’écran |
| Pause (en jeu) | Sélection, Menu ou Lecture/Pause | `Entrée`, `Échap` ou `P` | bouton ⏸ |
| Son coupé / remis | – | `M` | bouton haut-parleur |

Dès qu’une touche est utilisée, l’interface passe en **mode télécommande** : un gros contour doré entoure l’élément choisi, des rappels de touches s’affichent en bas des menus, et les boutons de souris disparaissent du jeu. Au premier clic ou toucher, elle revient en mode souris.

### Sur Fire TV (Fire OS)

Le jeu est une page web statique : aucun serveur, aucune compilation. Il s’adapte à une télé 1080p (la taille de tous les menus suit la hauteur de l’écran, texte lisible à 3 mètres) et laisse des **marges de sécurité de 5 %**, comme le veulent les téléviseurs. Le mode télé s’active tout seul sur Fire TV, Android TV et les navigateurs sans souris ni écran tactile.

- Pour **prévisualiser le mode télé sur un ordinateur**, ajouter `?tv` à l’adresse : `index.html?tv` (ou `http://localhost:8000/?tv`). Les flèches du clavier jouent alors le rôle du pavé directionnel de la télécommande.
- Les touches Retour (`Échap`, `Retour arrière`, `BrowserBack`, code Android 4), Sélection (`Entrée`, code 23) et Lecture/Pause sont reconnues.
- Non testé sur un vrai téléviseur : le plus simple est de l’ouvrir dans le navigateur Silk, ou de l’emballer dans une application WebView.

## La musique : cornemuse, danses de bagad et airs d’Écosse

Toute la musique est **jouée à la cornemuse**, synthétisée en direct par le navigateur (aucun fichier audio). Le son imite une cornemuse écossaise (*Great Highland Bagpipe*, comme dans les bagadoù) :

- un **chalumeau** (le tuyau de la mélodie : neuf notes, du sol grave au la aigu) qui ne s'arrête jamais et ne change jamais de volume, comme sur le vrai instrument ; les notes sont séparées par de petites **notes d'agrément** (coupures, doublés, grips…) placées juste avant le temps ;
- trois **bourdons** (un grave, deux ténors) accordés sur le la du chalumeau, qui ronflent sous la mélodie ;
- dans les niveaux, une **grosse caisse et une caisse claire** de bagad qui marquent la mesure (de plus en plus présentes, avec des roulements en or) ;
- une petite réverbération de salle.

Il y a **onze airs**, dans des mesures différentes : 3/4 (*Hanter Dro*), 2/4 (*An Dro*, gavotte), 4/4, 6/8 (marches à la cornemuse). Chaque écran a sa liste d'airs, jouée en boucle ; au retour sur un écran, on passe à l'air suivant de la liste. Le titre de l'air s'affiche un instant en bas de l'écran (« ♪ An Dro · Danse bretonne »).

| Écran | Airs | Percussions |
|---|---|---|
| Accueil et choix du niveau | *Bro Gozh ma Zadoù* (hymne breton), *Amazing Grace*, *Tri Martolod* (chant breton popularisé par Alan Stivell) | aucune |
| Bronze · Cancale | *An Dro* et *Hanter Dro* (danses bretonnes), *Auld Lang Syne* | légères |
| Argent · Saint-Malo | *Scotland the Brave* (hymne écossais officieux), *Gavotte des Montagnes* (danse bretonne), *Scots Wha Hae* (l'ancien hymne écossais) | marquées |
| Or · Mont-Saint-Michel | *A Hundred Pipers* et *Brian Boru’s March* (à 6/8), *Tri Martolod* et *An Dro* en accéléré | avec roulements |

### Alan Stivell et l'hymne écossais : ce qui est dans le jeu, et ce qui n'y est pas

Le jeu ne joue que des **mélodies traditionnelles**, que chacun a le droit de jouer.

- *Tri Martolod* (chant breton) et *Brian Boru’s March* (marche irlandaise, morceau-titre de l'album *Brian Boru* d'Alan Stivell, 1995) sont des airs qu'Alan Stivell a rendus célèbres : c'est leur mélodie traditionnelle qui est jouée, pas ses arrangements.
- Les compositions et les arrangements d'Alan Stivell (la *Suite sudarmoricaine*, *Pop Plinn*…) sont protégés par le droit d'auteur : ils ne sont **pas** dans le jeu.
- L'Écosse n'a pas d'hymne national officiel. Celui que chantent les équipes de sport, *Flower of Scotland* (Roy Williamson, mort en 1990), est lui aussi encore protégé : il n'est **pas** dans le jeu non plus. À sa place : *Scotland the Brave*, l'hymne officieux de la cornemuse, et *Scots Wha Hae*, l'ancien hymne écossais (en marche lente de bagad).

Pour ajouter un air dont on détient les droits (ou qui est tombé dans le domaine public), il suffit de l'écrire dans `js/core/tunes.js`.

**Changer ou ajouter un air** : tout est dans `js/core/tunes.js`. Un air est une chaîne de notes (`G A B c d e f g a`, `c` = do dièse, `f` = fa dièse), avec leur durée en croches (`A2` = une noire), les notes d'agrément entre accolades (`{gde}d` = un doublé sur le ré) et des barres de mesure `|` (qui servent à placer les percussions). Un bloc de `songs` donne le titre, le sous-titre, la mesure (`meter`) et le tempo (`bpm`) ; un bloc de `lists` dit quels airs jouer sur chaque écran, et à quel tempo.

**Sources des partitions.** Les mélodies sont traditionnelles ; leur mise en notes pour cornemuse s'appuie sur :

- les partitions de [Breizh Partitions](https://www.celticscores.com), site sous licence Creative Commons BY-NC-SA 3.0 sauf mention contraire sur la partition, donc à réutiliser à des fins non commerciales : *Bro Gozh ma Zadoù*, *Hanter Dro* et *An Dro* — Souffle Celtic Icaunais ; *Amazing Grace* — Dave Palladino ; *Auld Lang Syne*, *Scotland the Brave*, *A Hundred Pipers* ; *Scots Wha Hae* (« Marche des soldats de Robert Bruce ») — Léonce Chomel, arrangement Renaud Olgiati (CC BY-SA). Les partitions de *Hanter Dro* et d'*An Dro* portent la mention « licence inconnue » sur le site : à remplacer avant tout usage commercial ;
- les transcriptions de [The Session](https://thesession.org) : *Tri Martolod* (Paddy de Brún), *Gavotte des Montagnes* (Damien Rogeau) et *Brian Boru’s March* (JeffK627), transposées sur l'échelle du chalumeau, avec des ornements ajoutés par le code.


## Lancer le jeu

Aucune installation, aucune dépendance, aucune étape de compilation : ouvrir **`index.html`** dans un navigateur récent suffit.

```bash
# ou, avec un petit serveur local
python3 -m http.server 8000   # puis http://localhost:8000
```

L’affichage s’adapte à la télé, à l’ordinateur, à la tablette et au téléphone (portrait et paysage).

## Comment c’est fait

Du JavaScript « classique » (pas de module, pas de bibliothèque) sur un `<canvas>` 2D, avec des menus en HTML/CSS par-dessus. Tout le graphisme est **dessiné par le code** (aucune image) et le son est **synthétisé** (WebAudio : bruitages et airs de cornemuse, aucun fichier audio).

```
index.html            structure des écrans (accueil, niveaux, jeu, pause, résultat…)
css/style.css         style « affiche bretonne » (contours marine, ombres franches, trames) et mises en page adaptatives
fonts/                police Lilita One (licence SIL OFL 1.1)
js/core/util.js       outils (maths, hasard, stockage local, mini bus d’événements)
js/core/nav.js        navigation à la télécommande : focus spatial, Sélection, Retour, mode télé
js/core/tunes.js      les airs de cornemuse (notation ABC-lite) et les listes de lecture de chaque écran
js/core/audio.js      bruitages, et synthèse de la cornemuse : chalumeau, bourdons, caisse claire, séquenceur
js/art/draw.js        petits outils de dessin (contours épais, dégradés, brillances…)
js/art/ornaments.js   hermines, triskell, dentelle, fanions, gwenn-ha-du
js/art/products.js    les produits bretons, l’oursin et les bonus
js/art/ui-art.js      coiffes bigoudènes, Micheline la mascotte, étoiles, cadenas
js/art/scenes.js      décors : Cancale, Saint-Malo, le Mont-Saint-Michel
js/slice/sprites.js   produits pré-dessinés + moitiés tranchées
js/slice/levels.js    les trois niveaux (objectif, rythme, produits, dangers)
js/slice/game.js      le moteur de Tranch’Breizh (zones, touches, combos, vies, bonus)
js/ui.js              écrans, HUD, progression, carnet, clavier et télécommande
js/main.js            démarrage
tools/gallery.html    galerie de développement : tous les dessins sur une page
```

### Ajouter le second jeu

L’accueil (`#screen-hub` dans `index.html`) contient déjà la carte « Jeu 2 — Bientôt… ». Pour la brancher : remplacer la carte verrouillée par un `<button>` comme celle du jeu 1, puis ajouter un écran et un moteur sous `js/<nom-du-jeu>/`. Le décor, le son, le stockage (`MG.store`), la navigation à la télécommande (`MG.nav` : tout `<button>` ou élément `data-nav` d’un écran est atteignable aux flèches) et les outils de dessin sont partagés.

## Crédits

- Police **Lilita One** © Juan Montoreano, sous licence [SIL Open Font License 1.1](fonts/LilitaOne-OFL.txt).
- Mélodies et partitions de cornemuse : voir « La musique » ci-dessus (airs traditionnels ; partitions de Breizh Partitions et de The Session).
- Tout le reste (dessins, sons, code) a été créé pour ce projet.
