/* Tranch'Breizh — les trois niveaux, un par coiffe bigoudène : Bronze, Argent, Or. */
(function () {
  'use strict';
  const MG = window.MG;

  const BASE = ['chou', 'beurre', 'huitre', 'pomme', 'fraise', 'crepes', 'sardine'];
  const MID = BASE.concat(['oignon', 'artichaut', 'coquille']);
  const ALL = MID.concat(['tourteau', 'kouign']);

  MG.levels = [
    {
      id: 'bronze', tier: 'bronze', name: 'Bronze', place: 'Le Port', scene: 'port',
      blurb: 'Lever de soleil sur le port : parfait pour s’échauffer.',
      level: 1,
      target: 60, lives: 3, g: 1.55, trail: '#ffd9a0',
      pool: BASE,
      interval: [1.65, 1.05], count: [1, 2.4], maxCount: 3, maxItems: 6,
      hazardFrom: 0.22, hazard: [0.07, 0.11], maxHazards: 1, special: 0.035,
      patterns: [['spread', 6], ['fan', 1], ['stream', 1]],
    },
    {
      id: 'silver', tier: 'silver', name: 'Argent', place: 'Le Phare', scene: 'phare',
      blurb: 'La nuit tombe sur le phare : ça va plus vite.',
      level: 2,
      target: 130, lives: 3, g: 1.7, trail: '#e4f1ff',
      pool: MID,
      interval: [1.4, 0.85], count: [1.6, 3.2], maxCount: 4, maxItems: 8,
      hazardFrom: 0.1, hazard: [0.1, 0.17], maxHazards: 2, special: 0.04,
      patterns: [['spread', 4], ['fan', 2], ['stream', 2], ['sides', 1]],
    },
    {
      id: 'gold', tier: 'gold', name: 'Or', place: 'Le Fest-Noz', scene: 'fest',
      blurb: 'Le fest-noz bat son plein : seuls les experts dansent ici.',
      level: 3,
      target: 200, lives: 3, g: 1.85, trail: '#fff0a0',
      pool: ALL,
      interval: [1.2, 0.72], count: [2, 4], maxCount: 5, maxItems: 10,
      hazardFrom: 0, hazard: [0.12, 0.2], maxHazards: 2, special: 0.045,
      patterns: [['spread', 3], ['fan', 2], ['stream', 2], ['sides', 2]],
    },
  ];
  MG.levels.byId = {};
  MG.levels.forEach((l) => { MG.levels.byId[l.id] = l; });
})();
