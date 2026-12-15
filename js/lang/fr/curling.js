/* Micheline — textes français de Curl'Breizh (jeu 5, le curling).
   Les {mots} entre accolades sont remplacés par le jeu ; « clé.one » / « clé.other » : singulier (0 et 1) et pluriel ;   = espace insécable (avant ! ? : ;). */
window.MG.i18n.add('fr', {
  /* ---- les trois adversaires ---- */
  'curling.rival.yannig.name': 'Yannig',
  'curling.rival.yannig.title': 'le mousse',
  'curling.rival.surcouf.name': 'Surcouf',
  'curling.rival.surcouf.title': 'le corsaire',
  'curling.rival.merlin.name': 'Merlin',
  'curling.rival.merlin.title': 'l’enchanteur',

  /* ---- les trois patinoires : le premier tour (blurb), puis le deuxième tour et les suivants (blurb2) ---- */
  'curling.place.bronze.blurb': 'Yannig, le mousse, débute au curling\u00a0: ses brosseurs ne savent même pas brosser. De quoi s’échauffer sur la glace du port.',
  'curling.place.bronze.blurb2': 'Yannig s’est entraîné tout l’hiver\u00a0: il vise mieux, et ses brosseurs brossent enfin. La glace du port est toujours droite.',
  'curling.place.silver.blurb': 'Surcouf, le corsaire, connaît mieux les abordages que les pierres de granit, mais il apprend vite. La glace des remparts penche à droite.',
  'curling.place.silver.blurb2': 'Surcouf a le coup d’œil affûté, et ses brosseurs ne le quittent plus. La glace des remparts penche à droite.',
  'curling.place.gold.blurb': 'Merlin l’enchanteur a encore la tête dans ses sortilèges, mais il s’affûte au fil des manches. La glace penche à gauche.',
  'curling.place.gold.blurb2': 'Merlin ne rate presque rien, et ton souffle s’agite. La glace penche à gauche.',

  /* ---- les cercles de la maison ---- */
  'curling.ring.button': 'Bouton',
  'curling.ring.red': 'Cercle rouge',
  'curling.ring.white': 'Cercle blanc',
  'curling.ring.blue': 'Cercle bleu',

  /* ---- sur la glace : le verdict après chaque pierre ---- */
  'curling.verdict.short': 'Trop courte\u00a0!',
  'curling.verdict.side': 'Dans la bande\u00a0!',
  'curling.verdict.back': 'Trop longue\u00a0!',
  'curling.verdict.button': 'Bouton\u00a0!',
  'curling.verdict.red': 'Cercle rouge\u00a0!',
  'curling.verdict.white': 'Cercle blanc',
  'curling.verdict.blue': 'Cercle bleu',
  'curling.verdict.edge': 'Au bord de la maison',
  'curling.verdict.outside': 'Hors de la maison',
  'curling.verdict.takeout.one': 'Pierre chassée\u00a0!',
  'curling.verdict.takeout.other': '{n} pierres chassées\u00a0!',
  'curling.verdict.lost': 'Pierre perdue\u00a0!',
  'curling.verdict.empty': 'Maison vide',
  'curling.verdict.leadYou.one': 'Tu mènes · {n} point',
  'curling.verdict.leadYou.other': 'Tu mènes · {n} points',
  'curling.verdict.leadName.one': '{name} mène · {n} point',
  'curling.verdict.leadName.other': '{name} mène · {n} points',

  /* ---- le décompte de la manche ---- */
  'curling.you': 'Toi',
  'curling.tally.none': 'Manche nulle',
  'curling.tally.you': 'Tu marques {n}\u00a0!',
  'curling.tally.name': '{name} marque {n}',
  'curling.tally.score': '{left} {a} – {b} {right}',

  /* ---- les bandeaux : début de partie, de manche, fin de partie ---- */
  'curling.banner.versusRival': 'Toi contre {name}, {title}',
  'curling.banner.versus': '{a} contre {b}',
  'curling.banner.decisive': 'Manche décisive',
  'curling.banner.end': 'Manche {n}',
  'curling.banner.lastYou': 'Tu lances en dernier',
  'curling.banner.lastName': '{name} lance en dernier',
  'curling.banner.score': '{a} – {b}',
  'curling.banner.scoreVs': '{a} – {b} contre {name}',
  'curling.banner.draw': 'Égalité\u00a0!',
  'curling.banner.wins': '{name} gagne\u00a0!',
  'curling.banner.win': 'Victoire\u00a0!',
  'curling.banner.lose': 'Défaite…',

  /* ---- le bouton tactile d'action : il change de mot selon l'étape ---- */
  'curling.action.fast': 'Accélérer',
  'curling.action.throw': 'Lancer',
  'curling.action.fix': 'Fixer',
  'curling.action.brush': 'Brosser',
  'curling.action.next': 'Suite',
  'curling.action.ok': 'OK',
  'curling.pad.aria': 'Fixer la visée, puis lancer la pierre',

  /* ---- les cadrans dessinés sur le canevas ---- */
  'curling.panel.breath': 'SOUFFLE',
  'curling.panel.power': 'INTENSITÉ',
  'curling.panel.sweep': 'BROSSAGE',
  'curling.panel.score': 'SCORE',
  'curling.panel.total': 'TOT',
  'curling.turn.you': 'À TOI',
  'curling.turn.youLast': 'À TOI · DERNIÈRE PIERRE',
  'curling.turn.rival': 'AU TOUR DE {name}',
  'curling.turn.rivalLast': 'AU TOUR DE {name} · DERNIÈRE PIERRE',
  'curling.turn.name': '{name}',
  'curling.turn.nameLast': '{name} · DERNIÈRE PIERRE',

  /* ---- l'aide des touches, au bas de la piste (les signes < > v ^ sont des flèches dessinées) ---- */
  'curling.hint.aim': 'viser',
  'curling.hint.back': 'revenir',
  'curling.hint.guide': 'guider',
  'curling.hint.push': 'pousser',
  'curling.hint.thinks': '{name} réfléchit…',
  'curling.hint.hold': 'Tiens',
  'curling.hint.holdFast': 'tenu\u00a0: accélérer',

  /* ---- les conseils du cadran de gauche : un texte long, puis un court pour les petites largeurs ---- */
  'curling.tip.tally': 'Seule l’équipe la plus proche du bouton marque\u00a0: un point par pierre mieux placée que la meilleure de l’autre.',
  'curling.tip.tallyShort': 'La plus proche du bouton marque.',
  'curling.tip.aim': 'Pointe vers la maison. La ligne suit ton souffle\u00a0: fixe-la quand l’aiguille est au vert\u00a0!',
  'curling.tip.aimShort': 'Fixe la visée quand l’aiguille est au vert\u00a0!',
  'curling.tip.power': 'Arrête la jauge dans le vert\u00a0: plus le vert est foncé, plus la pierre s’arrête près du bouton.',
  'curling.tip.powerShort': 'Arrête la jauge dans le vert\u00a0!',
  'curling.tip.brush': 'Brosse devant la pierre\u00a0: ← à gauche, → à droite, ↑ pour l’allonger. Attention à l’endurance\u00a0!',
  'curling.tip.brushShort': 'Brosse\u00a0: ← → pour guider, ↑ pour pousser\u00a0!',
  'curling.tip.rival': '{name} choisit son tir\u00a0: le rond jaune sur la glace, c’est là qu’il vise.',
  'curling.tip.watch': 'Tu ne peux pas brosser sa pierre. Tiens OK pour accélérer.',
  'curling.tip.watchShort': 'OK tenu\u00a0: accélérer.',

  /* ---- l'écran des patinoires et le HUD ---- */
  'curling.duo.computer': 'Adversaire\u00a0: l’ordinateur',
  'curling.duo.friend': 'Adversaire\u00a0: un ami',
  'curling.hud.hint': 'OK = fixer / lancer',
  'curling.hud.end': 'Manche ',
  'curling.hud.scoreAria.one': '{name}\u00a0: {n} point',
  'curling.hud.scoreAria.other': '{name}\u00a0: {n} points',
  'curling.hud.stonesAria.one': '{n} pierre à lancer dans la manche',
  'curling.hud.stonesAria.other': '{n} pierres à lancer dans la manche',

  /* ---- l'écran de fin de partie ---- */
  'curling.result.draw': 'Égalité\u00a0!',
  'curling.result.drawSub': '{n} partout, même après les manches décisives.',
  'curling.result.drawSolo': 'Revanche\u00a0?',
  'curling.result.drawDuo': 'Quelle partie\u00a0!',
  'curling.result.duoWins': '{name} gagne\u00a0!',
  'curling.result.duoSub': '{a} à {b}, {at}. Bravo à tous les deux\u00a0!',
  'curling.result.win': 'Victoire\u00a0!',
  'curling.result.winSub': 'Tu bats {rival}, {a} à {b}, {at}.',
  'curling.result.brio': 'Et avec brio\u00a0!',
  'curling.result.more.one': 'Encore {n} point d’avance pour la {rank} étoile.',
  'curling.result.more.other': 'Encore {n} points d’avance pour la {rank} étoile.',
  'curling.result.rank.2': 'deuxième',
  'curling.result.rank.3': 'troisième',
  'curling.result.nextLap': 'Le tour de Bretagne reprend, en plus dur.',
  'curling.result.lose': 'Défaite\u00a0!',
  'curling.result.loseSub': '{rival} l’emporte {a} à {b}. Kenavo, mais pas pour longtemps\u00a0!',
  'curling.result.boardAria': 'Score de chaque manche',
  'curling.result.total': 'Total',
  'curling.result.margin': 'Avance',
  'curling.result.takeouts': 'Chassées',

  /* ---- l'écran des niveaux ---- */
  'curling.levels.title': 'Choisis ta patinoire',
  'curling.levels.unit': 'manches',
  'curling.levels.rec': 'meilleure avance',

  /* ---- « Comment jouer ? » ---- */
  'howto5.aria': 'Comment jouer à Curl’Breizh',
  'howto5.duel': '<b>Un duel\u00a0!</b> Tu lances les pierres <b>rouges</b>, ton adversaire les <b>jaunes</b>\u00a0: Yannig, Surcouf ou Merlin, chacun son tour. Tout se joue sur plusieurs manches.',
  'howto5.aim': 'Les flèches <b>← →</b> règlent la visée, puis <b>OK</b> la fixe. Mais Micheline <b>respire</b>\u00a0: la ligne dérive avec son souffle. Appuie quand l’aiguille est dans le vert\u00a0!',
  'howto5.power': 'Une jauge monte et descend\u00a0: <b>OK</b> l’arrête et lance la pierre. Trop courte, elle n’atteint pas la ligne\u00a0; trop longue, elle sort. <b>↓</b> revient à la visée.',
  'howto5.brush': '<b>Brosse devant la pierre\u00a0!</b> <b>←</b> ou <b>→</b> la tire du côté brossé, <b>↑</b> brosse des deux côtés pour l’allonger. Les brosseurs se fatiguent vite. Pendant le tour de l’adversaire, tiens <b>OK</b> pour accélérer.',
  'howto5.house': '<b>Le décompte\u00a0:</b> à la fin de la manche, seule l’équipe dont la pierre est <b>la plus proche du bouton</b> marque\u00a0: un point par pierre mieux placée que la meilleure de l’autre. Une pierre peut en <b>chasser</b> une autre, et la <b>dernière pierre</b> est un avantage.',
  'howto5.hats': 'Gagne la partie pour la coiffe\u00a0: <b>bronze, argent, puis or</b>. Plus ton avance est grande, plus tu as d’étoiles\u00a0!',
  'howto5.duo': '<b>À deux\u00a0?</b> Sur l’écran des patinoires, appuie sur le bouton <b>Adversaire</b> pour passer de l’ordinateur à <b>un ami</b>\u00a0: vous vous passez la télécommande (ou le clavier, ou l’écran) pour chaque pierre. Pas de coiffe en jeu, juste le plaisir de gagner.',

  /* ---- le jeu ---- */
  'curling.name': 'Curl’Breizh',
  'curling.desc': 'Un duel de curling\u00a0: vise, dose la force et brosse pour placer tes pierres plus près du bouton que celles de ton adversaire. Attention\u00a0: Micheline respire\u00a0!',
  'curling.art.vs': 'VS',
  'curling.breath.in': 'Inspire',
  'curling.breath.out': 'Expire',
});
