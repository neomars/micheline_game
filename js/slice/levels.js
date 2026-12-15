/* Tranch'Breizh — les trois niveaux, un par coiffe bigoudène : Bronze (Cancale), Argent (Saint-Malo), Or (Mont-Saint-Michel).
   entries   : poids des quatre côtés d'où arrivent les produits (bas, gauche, droite, haut)
   whiffLock : durée (s) pendant laquelle les touches se bloquent quand on appuie sur une zone vide
   hint      : intensité du projecteur qui éclaire les zones occupées (1 = franc, 0 = discret) */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                   // les textes viennent de js/lang/<langue>/slice.js
  const known = (list) => list.filter((id) => MG.products.byId[id]);

  const BASE = known(['chou', 'beurre', 'huitre', 'pomme', 'fraise', 'crepes', 'sardine']);
  const MID = known(BASE.concat(['oignon', 'artichaut', 'coquille', 'moule']));
  const ALL = known(MID.concat(['tourteau', 'kouign', 'omelette']));

  MG.levels = [
    {
      id: 'bronze', tier: 'bronze', name: tr('common.tier.bronze'), place: tr('common.place.cancale'), scene: 'cancale',
      blurb: tr('slice.level.bronze.blurb'),
      level: 1,
      target: 60, lives: 3, g: 1.5,
      pool: BASE,
      interval: [1.7, 1.15], count: [1, 2.3], maxCount: 3, maxItems: 6,
      hazardFrom: 0.22, hazard: [0.07, 0.11], maxHazards: 1, special: 0.035,
      entries: { down: 5, left: 3, right: 3, up: 1.5 }, whiffLock: 0.2, hint: 1,
      patterns: [['spread', 5], ['stream', 2], ['sides', 1]],
    },
    {
      id: 'silver', tier: 'silver', name: tr('common.tier.silver'), place: tr('common.place.stmalo'), scene: 'stmalo',
      blurb: tr('slice.level.silver.blurb'),
      level: 2,
      target: 130, lives: 3, g: 1.62,
      pool: MID,
      interval: [1.45, 0.95], count: [1.6, 3.2], maxCount: 4, maxItems: 8,
      hazardFrom: 0.1, hazard: [0.1, 0.17], maxHazards: 2, special: 0.04,
      entries: { down: 3, left: 3, right: 3, up: 2.5 }, whiffLock: 0.27, hint: 0.8,
      patterns: [['spread', 4], ['stream', 2], ['sides', 2], ['cross', 2], ['fan', 1]],
    },
    {
      id: 'gold', tier: 'gold', name: tr('common.tier.gold'), place: tr('common.place.mont'), scene: 'mont',
      blurb: tr('slice.level.gold.blurb'),
      level: 3,
      target: 200, lives: 3, g: 1.75,
      pool: ALL,
      interval: [1.25, 0.8], count: [2, 4], maxCount: 5, maxItems: 10,
      hazardFrom: 0, hazard: [0.12, 0.2], maxHazards: 2, special: 0.045,
      entries: { down: 2, left: 3, right: 3, up: 3 }, whiffLock: 0.34, hint: 0.6,
      patterns: [['spread', 3], ['stream', 2], ['sides', 2], ['cross', 2], ['quad', 2]],
    },
  ];
  MG.levels.byId = {};
  MG.levels.forEach((l) => { MG.levels.byId[l.id] = l; });
})();
