/* Micheline — textes français de Fusion’Breizh (jeu 4, le célèbre 4096).
   Les {mots} entre accolades sont remplacés par le jeu ; « clé.one » / « clé.other » : singulier (0 et 1) et pluriel ; \u00a0 = espace insécable (avant ! ? : ;). */
window.MG.i18n.add('fr', {
  /* ---- l’écran des niveaux ---- */
  'fusion.name': 'Fusion’Breizh',
  'fusion.desc': 'Glisse les tuiles et fusionne les produits, des pommes au Mont-Saint-Michel. Atteins le célèbre 4096\u00a0!',
  'fusion.levels.title': 'Choisis ton défi',
  'fusion.levels.unit': 'tuile',
  'fusion.level.bronze.blurb': 'Le marché aux huîtres\u00a0: un bon début\u00a0!',
  'fusion.level.silver.blurb': 'Sur les remparts\u00a0: garde ta plus grosse tuile dans un coin.',
  'fusion.level.gold.blurb': 'Au pied du Mont\u00a0: le célèbre 4096, pour les experts\u00a0!',

  /* ---- les tuiles, de la plus petite à la plus grosse ---- */
  'fusion.tile.0': 'Pomme à cidre',
  'fusion.tile.1': 'Fraise de Plougastel',
  'fusion.tile.2': 'Chou-fleur',
  'fusion.tile.3': 'Oignon rosé',
  'fusion.tile.4': 'Sardine',
  'fusion.tile.5': 'Moule de bouchot',
  'fusion.tile.6': 'Huître',
  'fusion.tile.7': 'Tourteau',
  'fusion.tile.8': 'Coiffe de bronze',
  'fusion.tile.9': 'Coiffe d’argent',
  'fusion.tile.10': 'Coiffe d’or',
  'fusion.tile.11': 'Mont-Saint-Michel',

  /* ---- cadrans, HUD et bouton tactile ---- */
  'fusion.panel.score': 'SCORE',
  'fusion.panel.moves': 'COUPS',
  'fusion.panel.undo': 'ANNULER',
  'fusion.panel.chain': 'LA CHAÎNE',
  'fusion.hud.hint': 'OK = annuler',
  'fusion.pad.label': 'Annuler',
  'fusion.pad.aria': 'Annuler le dernier coup',

  /* ---- en jeu ---- */
  'fusion.game.endlessSub': 'Va le plus loin possible',
  'fusion.game.goalSub': '{place} · tuile {tile}',
  'fusion.game.noHat': 'Plus de coiffe\u00a0!',
  'fusion.game.nothing': 'Rien à annuler',
  'fusion.game.saved': 'Une coiffe te sauve\u00a0!',
  'fusion.game.undone': 'Coup annulé',
  'fusion.game.reached': '{name}\u00a0!',
  'fusion.game.tile': 'Tuile {tile}',
  'fusion.game.extraHat': 'Une coiffe de plus\u00a0!',
  'fusion.game.made': 'Objectif atteint\u00a0: {name}',
  'fusion.game.full': 'Plus de place\u00a0!',
  'fusion.game.lostSub': 'Les tuiles ont gagné',

  /* ---- écran de fin ---- */
  'fusion.result.win': '{place}\u00a0: la tuile {tile} est à toi\u00a0!',
  'fusion.result.winPerfect': '{place}\u00a0: la tuile {tile} est à toi, sans toucher à une coiffe\u00a0!',
  'fusion.result.lose': 'Plus de place sur le plateau\u00a0: ta plus grosse tuile valait {best}, il fallait {tile}.',
  'fusion.result.nextLap': 'Le tour de Bretagne reprend, sur un plateau plus serré.',
  'fusion.result.endlessSub.one': 'Tuile {tile}, {n} coup, {place}.',
  'fusion.result.endlessSub.other': 'Tuile {tile}, {n} coups, {place}.',
  'fusion.stat.moves': 'Coups',
  'fusion.stat.tile': 'Tuile',

  /* ---- « Comment jouer ? » ---- */
  'fusion.howto.aria': 'Comment jouer à Fusion’Breizh',
  'fusion.howto.endless': '<b>Mode infini</b> (bouton en haut)\u00a0: pas de tuile à fabriquer, va le plus loin possible\u00a0! Le lieu change à 256 puis à 1024, et une coiffe te revient.',
  'fusion.howto.corner': '<b>Astuce\u00a0:</b> garde ta plus grosse tuile dans un coin et range les autres en escalier.',
  'fusion.howto.hats': 'Fabrique la tuile du lieu pour gagner la coiffe\u00a0: <b>bronze (512), argent (1024), puis or</b>\u00a0: le Mont-Saint-Michel (4096).',
  'fusion.howto.undo': '<b>OK</b> annule ton dernier coup et coûte une coiffe. Si le plateau est bloqué, une coiffe te sauve d’office. Tu en as trois.',
  'fusion.howto.chain': 'De la pomme au <b>Mont-Saint-Michel</b>\u00a0: 2, 4, 8… jusqu’au célèbre <b>4096</b>. La chaîne est rappelée à côté du plateau.',
  'fusion.howto.merge': '<b>Deux tuiles identiques</b> qui se touchent fusionnent en une plus précieuse\u00a0: pomme + pomme = fraise\u00a0!',
  'fusion.howto.move': '<b>← ↑ → ↓</b> font glisser toutes les tuiles d’un coup. Au doigt ou à la souris, balaie le plateau.',
});
