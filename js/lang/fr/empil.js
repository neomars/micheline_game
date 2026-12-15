/* Micheline — textes français d’Empil’Breizh (jeu 3, les caisses du port).
   Les {mots} entre accolades sont remplacés par le jeu ; « clé.one » / « clé.other » : singulier (0 et 1) et pluriel ; \u00a0 = espace insécable (avant ! ? : ;). */
window.MG.i18n.add('fr', {
  /* ---- l’écran des niveaux ---- */
  'empil.name': 'Empil’Breizh',
  'empil.desc': 'Range les caisses du port et remplis des lignes entières. Trois quais à conquérir, et un mode infini.',
  'empil.levels.title': 'Choisis ton quai',
  'empil.levels.unit': 'lignes',
  'empil.level.bronze.blurb': 'Le quai des huîtres\u00a0: vingt lignes à faire, et la cadence reste douce.',
  'empil.level.silver.blurb': 'Le port de la cité corsaire\u00a0: trente lignes, et les caisses arrivent plus vite.',
  'empil.level.gold.blurb': 'Au pied du Mont\u00a0: quarante lignes sans trembler, la cadence file. Pour experts\u00a0!',

  /* ---- les caisses ---- */
  'empil.piece.I': 'Sardines',
  'empil.piece.O': 'Beurre salé',
  'empil.piece.T': 'Oignons rosés',
  'empil.piece.S': 'Algues',
  'empil.piece.Z': 'Homards',
  'empil.piece.J': 'Faïence',
  'empil.piece.L': 'Kouign-amann',

  /* ---- cadrans, HUD et bouton tactile ---- */
  'empil.panel.next': 'SUIVANTE',
  'empil.panel.level': 'NIVEAU',
  'empil.panel.lines': 'LIGNES',
  'empil.panel.chain': 'SÉRIE',
  'empil.hud.hint': 'OK = lâcher',
  'empil.hud.level': 'Niv. {n}',
  'empil.pad.label': 'Lâcher',
  'empil.pad.aria': 'Lâcher la caisse',

  /* ---- en jeu ---- */
  'empil.game.single': 'Simple',
  'empil.game.double': 'Double',
  'empil.game.triple': 'Triple',
  'empil.game.quad': 'Kouign-amann\u00a0!',
  'empil.game.b2b': ' ×1,5',
  'empil.game.chain': 'Série ×{n}',
  'empil.game.levelUp': 'Niveau {n}\u00a0!',
  'empil.game.level': 'Niveau {n}',
  'empil.game.endlessSub': 'Tiens le plus longtemps possible',
  'empil.game.goalSub': '{place} · {goal} lignes',
  'empil.game.overflow': 'Le puits déborde\u00a0!',
  'empil.game.overflowSub': 'Une coiffe de moins…',
  'empil.game.lostSub': 'Les caisses ont gagné',
  'empil.game.hatsLeft.one': '{n} coiffe restante',
  'empil.game.hatsLeft.other': '{n} coiffes restantes',
  'empil.game.winSub': 'Toutes les caisses sont rangées',

  /* ---- écran de fin ---- */
  'empil.result.win': 'Les {goal} lignes {of} sont faites\u00a0!',
  'empil.result.winPerfect': 'Les {goal} lignes {of} sont faites, sans qu’une coiffe s’envole\u00a0!',
  'empil.result.lose.one': '{n} ligne sur {goal} {at}.',
  'empil.result.lose.other': '{n} lignes sur {goal} {at}.',
  'empil.result.nextLap': 'Le tour de Bretagne reprend, en plus vite.',
  'empil.result.endlessSub.one': 'Niveau {level}, {n} ligne, {place}.',
  'empil.result.endlessSub.other': 'Niveau {level}, {n} lignes, {place}.',
  'empil.stat.lines': 'Lignes',
  'empil.stat.linesDone': 'Lignes',
  'empil.stat.level': 'Niveau',

  /* ---- « Comment jouer ? » ---- */
  'empil.howto.aria': 'Comment jouer à Empil’Breizh',
  'empil.howto.endless': '<b>Mode infini</b> (bouton en haut)\u00a0: pas de but, tiens le plus longtemps possible\u00a0! Le niveau monte toutes les dix lignes, et le lieu change tous les trois niveaux. Au clavier, <b>X</b> tourne dans l’autre sens.',
  'empil.howto.hats': 'Fais toutes les lignes du quai pour gagner la coiffe\u00a0: <b>bronze, argent, puis or</b>.',
  'empil.howto.lives': '<b>Si le puits déborde</b>, une coiffe s’envole et le puits est vidé. Tu en as trois.',
  'empil.howto.line': '<b>Remplis une ligne entière</b>\u00a0: elle disparaît. Quatre d’un coup, c’est un <span class="nw">Kouign-amann</span>\u00a0!',
  'empil.howto.drop': '<b>OK</b> la lâche d’un coup, là où le <b>fantôme</b> transparent l’indique.',
  'empil.howto.rotate': '<b>↑</b> fait tourner la caisse, même tout contre un mur.',
  'empil.howto.move': '<b>← →</b> déplacent la caisse, <b>↓</b> la fait descendre plus vite. Reste appuyé pour glisser.',
});
