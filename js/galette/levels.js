/* Micheline — jeu 2 « Galett'Breizh » : les niveaux (planchers, échelles, piles de galettes) et le graphe de déplacement.
   Tout est dessiné sur une grille : une « case » = 1 unité. Les planchers sont à y = TOP + GAP × étage, les colonnes sont entières.
   Une pile = quatre tranches de largeur PW posées sur des planchers successifs ; l'assiette est un étage plus bas que le dernier plancher. */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                   // les textes viennent de js/lang/<langue>/galette.js
  const G = (MG.galette = MG.galette || {});

  const GAP = 2;      // hauteur entre deux planchers
  const TOP = 2;      // y du premier plancher (la coiffe de Micheline dépasse d'environ 1,7 case au-dessus)
  const PW = 3;       // largeur d'une tranche (quatre segments de 0,75)
  const NSEG = 4;
  const yOf = (f) => TOP + GAP * f;
  Object.assign(G, { GAP, TOP, PW, NSEG, yOf });

  /** les ingrédients : th = épaisseur d'une tranche (en cases) */
  G.ING = {
    galette: { name: tr('galette.ing.galette'), th: 0.36 },
    galette_haut: { name: tr('galette.ing.galetteHaut'), th: 0.46 },
    jambon: { name: tr('galette.ing.jambon'), th: 0.28 },
    fromage: { name: tr('galette.ing.fromage'), th: 0.4 },
    oeuf: { name: tr('galette.ing.oeuf'), th: 0.44 },
  };

  /* Chaque niveau : colonnes, planchers [[x0, x1], …] par étage (0 = en haut), échelles [colonne, étage] (relie l'étage et celui d'en dessous),
     piles { x (colonne de gauche), s (étage de la première tranche), items (de haut en bas) }.
     Règles : une pile occupe [x, x + PW] sur chaque étage de s au dernier, aucune échelle ne traverse une pile (colonne hors de [x, x + PW]),
     chaque tronçon de plancher a au moins deux échelles (pas d'impasse), départ et points d'apparition sur un plancher. */
  const DEFS = [
    {
      /* Cancale : les tables à huîtres, trois galettes, un trou dans l'étage 1 et dans l'étage 3 */
      id: 'cancale', name: tr('common.place.cancale'), scene: 'cancale', tier: 'bronze', list: 'bronze', cols: 19,
      floors: [[[0, 18]], [[0, 6], [8, 18]], [[0, 18]], [[0, 11], [13, 18]]],
      ladders: [[1, 0], [13, 0], [0, 1], [6, 1], [12, 1], [18, 1], [1, 2], [7, 2], [13, 2], [18, 2]],
      stacks: [
        { x: 2, s: 0, items: ['oeuf', 'fromage', 'jambon', 'galette'] },
        { x: 8, s: 0, items: ['oeuf', 'fromage', 'jambon', 'galette'] },
        { x: 14, s: 0, items: ['oeuf', 'fromage', 'jambon', 'galette'] },
      ],
      start: [3, 7], spawns: [[0, 0], [0, 18]],
    },
    {
      /* Saint-Malo : les remparts, quatre galettes, des échelles en quinconce (on monte d'un côté, on descend de l'autre) */
      id: 'stmalo', name: tr('common.place.stmalo'), scene: 'stmalo', tier: 'silver', list: 'silver', cols: 21,
      floors: [[[0, 20]], [[0, 9], [11, 20]], [[0, 20]], [[0, 9], [11, 20]]],
      ladders: [[5, 0], [20, 0], [0, 1], [15, 1], [0, 2], [5, 2], [15, 2], [20, 2]],
      stacks: [
        { x: 1, s: 0, items: ['oeuf', 'fromage', 'jambon', 'galette'] },
        { x: 6, s: 0, items: ['galette_haut', 'jambon', 'fromage', 'galette'] },
        { x: 11, s: 0, items: ['oeuf', 'jambon', 'fromage', 'galette'] },
        { x: 16, s: 0, items: ['galette_haut', 'oeuf', 'jambon', 'galette'] },
      ],
      start: [3, 5], spawns: [[0, 0], [0, 20]],
    },
    {
      /* Mont-Saint-Michel : la silhouette en pyramide, la flèche au sommet ne porte que les deux piles du milieu (cinq tranches),
         les deux piles des bords n'en ont que quatre */
      id: 'mont', name: tr('common.place.mont'), scene: 'mont', tier: 'gold', list: 'gold', cols: 21,
      floors: [[[5, 15]], [[0, 20]], [[0, 9], [11, 20]], [[0, 20]], [[0, 9], [11, 20]]],
      ladders: [[5, 0], [15, 0], [0, 1], [15, 1], [5, 2], [20, 2], [0, 3], [5, 3], [15, 3], [20, 3]],
      stacks: [
        { x: 1, s: 1, items: ['galette_haut', 'fromage', 'jambon', 'galette'] },
        { x: 6, s: 0, items: ['oeuf', 'fromage', 'jambon', 'fromage', 'galette'] },
        { x: 11, s: 0, items: ['galette_haut', 'jambon', 'oeuf', 'fromage', 'galette'] },
        { x: 16, s: 1, items: ['oeuf', 'jambon', 'fromage', 'galette'] },
      ],
      start: [4, 5], spawns: [[1, 0], [1, 20]],
    },
  ];
  G.DEFS = DEFS;

  /* Les trois lieux de l'écran de choix : manches 1, 2 et 3 ; ensuite on refait le tour, en plus dur (voir G.round) */
  G.places = [
    { id: 'g2_bronze', name: tr('common.tier.bronze'), place: tr('common.place.cancale'), tier: 'bronze', scene: 'cancale', round: 1, galettes: 3, blurb: tr('galette.level.bronze.blurb') },
    { id: 'g2_silver', name: tr('common.tier.silver'), place: tr('common.place.stmalo'), tier: 'silver', scene: 'stmalo', round: 2, galettes: 4, blurb: tr('galette.level.silver.blurb') },
    { id: 'g2_gold', name: tr('common.tier.gold'), place: tr('common.place.mont'), tier: 'gold', scene: 'mont', round: 3, galettes: 4, blurb: tr('galette.level.gold.blurb') },
  ];

  /* ------------------------------------------------------------------
     Construction : planchers → graphe de nœuds (étage, colonne)
     ------------------------------------------------------------------ */
  G.build = function (def) {
    const nF = def.floors.length, cols = def.cols;
    const lv = {
      id: def.id, name: def.name, scene: def.scene, tier: def.tier, list: def.list, cols, nF,
      floors: def.floors.map((segs) => segs.map((s) => ({ x0: s[0], x1: s[1] }))),
      ladders: def.ladders.map((l) => ({ c: l[0], f: l[1] })),
      stacks: def.stacks.map((s, i) => ({ i, x0: s.x, s: s.s, items: s.items.slice() })),
      start: { f: def.start[0], c: def.start[1] },
      spawns: def.spawns.map((s) => ({ f: s[0], c: s[1] })),
      plateF: nF,                                   // l'assiette est « un étage plus bas » que le dernier plancher
      worldW: cols, worldH: yOf(nF) + 1.1,
    };
    lv.total = lv.stacks.reduce((a, s) => a + s.items.length, 0);
    // existence d'un nœud, voisins (poids : 1 à plat, 2,4 sur une échelle) — indices f * cols + c
    lv.has = (f, c) => f >= 0 && f < nF && lv.floors[f].some((s) => c >= s.x0 && c <= s.x1);
    lv.seg = (f, x) => {
      const L = lv.floors[f];
      if (!L) return null;
      for (let i = 0; i < L.length; i++) if (x >= L[i].x0 - 1e-6 && x <= L[i].x1 + 1e-6) return L[i];
      return null;
    };
    lv.ladderAt = (c, f) => lv.ladders.find((l) => l.c === c && l.f === f) || null;
    lv.nbrs = (f, c) => {
      const out = [];
      const seg = lv.seg(f, c);
      if (!seg) return out;
      if (c - 1 >= seg.x0) out.push({ f, c: c - 1, len: 1, vert: false });
      if (c + 1 <= seg.x1) out.push({ f, c: c + 1, len: 1, vert: false });
      if (lv.ladderAt(c, f)) out.push({ f: f + 1, c, len: GAP, vert: true });
      if (f > 0 && lv.ladderAt(c, f - 1)) out.push({ f: f - 1, c, len: GAP, vert: true });
      return out;
    };
    /** distances (en cases, échelles comptées plus long) depuis un nœud : tableau indexé par f * cols + c */
    lv.dist = (f0, c0, out) => {
      const d = out || new Float64Array(nF * cols);   // pas de Float32 : 2,4 n'y est pas exact et le test d'obsolescence sautait des nœuds
      d.fill(1e9);
      const q = [[0, f0, c0]];
      d[f0 * cols + c0] = 0;
      while (q.length) {
        let bi = 0;
        for (let i = 1; i < q.length; i++) if (q[i][0] < q[bi][0]) bi = i;
        const [dd, f, c] = q.splice(bi, 1)[0];
        if (dd > d[f * cols + c] + 1e-9) continue;
        for (const n of lv.nbrs(f, c)) {
          const nd = dd + (n.vert ? 2.4 : 1);
          if (nd < d[n.f * cols + n.c]) { d[n.f * cols + n.c] = nd; q.push([nd, n.f, n.c]); }
        }
      }
      return d;
    };
    return lv;
  };

  /** vérifie qu'un niveau tient debout ; renvoie la liste des problèmes (vide = bon) */
  G.validate = function (lv) {
    const bad = [];
    const NS = lv.nF;
    lv.ladders.forEach((l) => {
      if (!lv.has(l.f, l.c)) bad.push('échelle ' + l.c + '/' + l.f + ' : pas de plancher en haut');
      if (!lv.has(l.f + 1, l.c)) bad.push('échelle ' + l.c + '/' + l.f + ' : pas de plancher en bas');
    });
    lv.stacks.forEach((s) => {
      if (s.s + s.items.length !== NS) bad.push('pile ' + s.i + ' : ' + s.items.length + ' tranches à partir de l\'étage ' + s.s + ' pour ' + NS + ' planchers');
      for (let f = s.s; f < NS; f++) {
        const seg = lv.seg(f, s.x0);
        if (!seg || seg.x1 < s.x0 + PW) bad.push('pile ' + s.i + ' : le plancher ' + f + ' ne couvre pas ' + s.x0 + '…' + (s.x0 + PW));
      }
      s.items.forEach((id) => { if (!G.ING[id]) bad.push('ingrédient inconnu : ' + id); });
    });
    // une échelle ne traverse pas une pile
    lv.ladders.forEach((l) => lv.stacks.forEach((st) => {
      if (l.c >= st.x0 && l.c <= st.x0 + PW && l.f + 1 >= st.s) bad.push('échelle ' + l.c + '/' + l.f + ' : traverse la pile ' + st.i);
    }));
    // piles qui se touchent
    for (let i = 1; i < lv.stacks.length; i++) if (lv.stacks[i].x0 < lv.stacks[i - 1].x0 + PW + 1) bad.push('piles ' + (i - 1) + ' et ' + i + ' trop proches');
    // connexité depuis le départ
    const d = lv.dist(lv.start.f, lv.start.c);
    if (!lv.has(lv.start.f, lv.start.c)) bad.push('départ hors plancher');
    lv.stacks.forEach((st) => { if (lv.start.f >= st.s && lv.start.c >= st.x0 && lv.start.c <= st.x0 + PW) bad.push('départ sur la pile ' + st.i); });
    for (let f = 0; f < NS; f++) for (let c = 0; c < lv.cols; c++) if (lv.has(f, c) && d[f * lv.cols + c] > 1e8) bad.push('nœud inaccessible ' + f + '/' + c);
    lv.spawns.forEach((s) => { if (!lv.has(s.f, s.c)) bad.push('point d\'apparition hors plancher'); });
    // tronçons sans issue : moins de deux échelles
    lv.floors.forEach((L, f) => L.forEach((s) => {
      const n = lv.ladders.filter((l) => (l.f === f || l.f + 1 === f) && l.c >= s.x0 && l.c <= s.x1).length;
      if (n < 2) bad.push('plancher ' + f + ' [' + s.x0 + ',' + s.x1 + '] : seulement ' + n + ' échelle(s) (impasse)');
    }));
    return bad;
  };

  /** le niveau n (1, 2, 3, …) : la disposition tourne, les ennemis s'ajoutent et accélèrent à chaque tour */
  G.round = function (n) {
    const idx = (n - 1) % DEFS.length, lap = Math.floor((n - 1) / DEFS.length);
    const lv = G.build(DEFS[idx]);
    lv.round = n; lv.lap = lap; lv.idx = idx;
    lv.enemy = {
      max: Math.min(6, [2, 3, 4][idx] + lap),
      speed: Math.min(4.3, 2.9 + 0.32 * idx + 0.26 * lap),
      stun: Math.max(2.6, 4.6 - 0.25 * (n - 1)),
      types: [['saucisse', 'crabe', 'saucisse'], ['saucisse', 'crabe', 'goeland', 'saucisse'], ['saucisse', 'goeland', 'crabe', 'saucisse', 'goeland']][idx],
      respawn: Math.max(3.5, 6 - 0.5 * lap),
    };
    return lv;
  };
})();
