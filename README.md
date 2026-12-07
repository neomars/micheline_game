# Micheline — les jeux bretons

Un jeu vidéo **deux-en-un**, tout en **dessin cartoon** (gros contours, couleurs vives), 100 % Bretagne.

| | Jeu | État |
|---|---|---|
| 1 | **Tranch’Breizh** — un jeu de coupe façon *Fruit Ninja*, où les fruits sont remplacés par des produits bretons | jouable |
| 2 | à venir (la carte « Bientôt… » de l’accueil l’attend) | – |

## Tranch’Breizh

Des produits de Bretagne sont lancés en l’air : **glisse le doigt (ou la souris, bouton enfoncé) pour les trancher**.

- **Produits** : chou-fleur et oignon rosé de Roscoff, beurre salé, huître, artichaut, crêpes, kouign-amann, fraise de Plougastel, pomme à cidre, sardine, tourteau, coquille Saint-Jacques. Les huîtres, le tourteau, la coquille et le kouign-amann rapportent 2 points, les autres 1.
- **Oursins** : à éviter ! Les trancher coûte une coiffe.
- **Trois coiffes = trois vies** : un produit qui retombe sans être tranché fait perdre une coiffe.
- **Combos** : trancher trois produits (ou plus) d’un seul geste donne des points bonus.
- **Bonus rares** : la *bolée de cidre* ralentit le temps (« Marée basse »), le *kouign-amann doré* lance le fest-noz (points ×2).
- **Carnet des produits** : chaque produit tranché pour la première fois s’y inscrit, avec sa petite anecdote.

### Les niveaux : trois coiffes bigoudènes

| Coiffe | Lieu | Objectif | Ambiance |
|---|---|---|---|
| **Bronze** | Le Port | 60 points | lever de soleil, pour s’échauffer |
| **Argent** | Le Phare | 130 points | nuit étoilée, ça va plus vite |
| **Or** | Le Fest-Noz | 200 points | guirlandes, lanternes, rythme endiablé |

Atteindre l’objectif remporte la coiffe du niveau et débloque la suivante. Jusqu’à **3 étoiles** par niveau (3 : aucune coiffe perdue, 2 : au moins deux coiffes restantes, 1 : le reste). Les scores, étoiles, niveaux débloqués et le carnet sont **sauvegardés dans le navigateur** (le lien « Tout débloquer » en bas de l’écran des niveaux donne accès aux trois coiffes tout de suite).

### Commandes

| Action | Souris / clavier | Tactile |
|---|---|---|
| Trancher | glisser, bouton enfoncé | glisser le doigt |
| Pause | `Échap` ou `P` (la pause s’active aussi si la fenêtre perd le focus) | bouton ⏸ |
| Son coupé / remis | `M` | bouton haut-parleur |

## Lancer le jeu

Aucune installation, aucune dépendance, aucune étape de compilation : ouvrir **`index.html`** dans un navigateur récent suffit.

```bash
# ou, avec un petit serveur local
python3 -m http.server 8000   # puis http://localhost:8000
```

L’affichage s’adapte au téléphone (portrait et paysage), à la tablette et à l’ordinateur.

## Comment c’est fait

Du JavaScript « classique » (pas de module, pas de bibliothèque) sur un `<canvas>` 2D, avec des menus en HTML/CSS par-dessus. Tout le graphisme est **dessiné par le code** (aucune image) et le son est **synthétisé** (WebAudio : bruitages et petite gavotte en boucle, aucun fichier audio).

```
index.html            structure des écrans (accueil, niveaux, jeu, pause, résultat…)
css/style.css         habillage cartoon et mises en page adaptatives
fonts/                police Lilita One (licence SIL OFL 1.1)
js/core/util.js       outils (maths, hasard, stockage local, mini bus d’événements)
js/core/audio.js      bruitages et musique synthétisés
js/art/draw.js        petits outils de dessin (contours épais, dégradés, brillances…)
js/art/products.js    les produits bretons, l’oursin et les bonus
js/art/ui-art.js      coiffes bigoudènes, Micheline la mascotte, étoiles, cadenas
js/art/scenes.js      décors : le port, le phare, le fest-noz
js/slice/sprites.js   produits pré-dessinés + moitiés tranchées
js/slice/levels.js    les trois niveaux (objectif, rythme, produits, dangers)
js/slice/game.js      le moteur de Tranch’Breizh (lancers, lame, combos, vies, bonus)
js/ui.js              écrans, HUD, progression, carnet
js/main.js            démarrage
tools/gallery.html    galerie de développement : tous les dessins sur une page
```

### Ajouter le second jeu

L’accueil (`#screen-hub` dans `index.html`) contient déjà la carte « Jeu 2 — Bientôt… ». Pour la brancher : remplacer la carte verrouillée par un `<button>` comme celle du jeu 1, puis ajouter un écran et un moteur sous `js/<nom-du-jeu>/`. Le décor, le son, le stockage (`MG.store`) et les outils de dessin sont partagés.

## Crédits

- Police **Lilita One** © Juan Montoreano, sous licence [SIL Open Font License 1.1](fonts/LilitaOne-OFL.txt).
- Tout le reste (dessins, sons, code) a été créé pour ce projet.
