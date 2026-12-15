/* Micheline — jeu 3 « Empil'Breizh » : les règles (pièces, rotations, rebonds contre les murs, gravité, points) et les trois quais.
   Des caisses de produits bretons tombent dans un puits de 10 colonnes ; on les range pour remplir des lignes entières, qui disparaissent.
   Le puits compte 20 rangées visibles et deux rangées cachées au-dessus, là où les pièces apparaissent.
   Tout ce fichier est du calcul pur (ni dessin ni horloge) : le moteur (game.js), le robot et les tests s'en servent. */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                   // les textes viennent de js/lang/<langue>/empil.js
  const E = (MG.empil = MG.empil || {});

  const COLS = 10, ROWS = 20, HID = 2;
  const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

  /* ---------- les sept pièces ---------- */
  // forme à l'apparition, dans sa boîte carrée (4 × 4 pour I et O, 3 × 3 pour les autres) ; X = une caisse
  const BASE = {
    I: ['....', 'XXXX', '....', '....'],
    O: ['.XX.', '.XX.', '....', '....'],
    T: ['.X.', 'XXX', '...'],
    S: ['.XX', 'XX.', '...'],
    Z: ['XX.', '.XX', '...'],
    J: ['X..', 'XXX', '...'],
    L: ['..X', 'XXX', '...'],
  };
  /* CELLS[type][r] : les quatre [colonne, rangée] de la pièce dans sa boîte, pour la rotation r
     (0 = apparition, 1 = un quart de tour dans le sens des aiguilles d'une montre, 2 = demi-tour, 3 = trois quarts) */
  const CELLS = {};
  TYPES.forEach((t) => {
    const rows = BASE[t], n = rows.length;
    let cur = [];
    rows.forEach((row, r) => { for (let c = 0; c < n; c++) if (row[c] === 'X') cur.push([c, r]); });
    const states = [cur];
    for (let k = 1; k < 4; k++) {
      if (t !== 'O') cur = cur.map((p) => [n - 1 - p[1], p[0]]);        // quart de tour horaire : (c, r) → (n − 1 − r, c)
      states.push(cur);
    }
    CELLS[t] = states;
  });

  /* ---------- rebonds contre les murs (système de rotation standard, « SRS ») ----------
     Quand une rotation ne rentre pas, on essaie les décalages suivants dans l'ordre ; ils sont donnés comme dans la littérature :
     x vers la droite, y vers le HAUT (le moteur inverse y, car l'écran descend). Clé « départ>arrivée ». */
  const parse = (s) => s.split(' ').map((p) => p.split(',').map(Number));
  const KICKS = {
    JLSTZ: {
      '0>1': parse('0,0 -1,0 -1,1 0,-2 -1,-2'), '1>0': parse('0,0 1,0 1,-1 0,2 1,2'),
      '1>2': parse('0,0 1,0 1,-1 0,2 1,2'), '2>1': parse('0,0 -1,0 -1,1 0,-2 -1,-2'),
      '2>3': parse('0,0 1,0 1,1 0,-2 1,-2'), '3>2': parse('0,0 -1,0 -1,-1 0,2 -1,2'),
      '3>0': parse('0,0 -1,0 -1,-1 0,2 -1,2'), '0>3': parse('0,0 1,0 1,1 0,-2 1,-2'),
    },
    I: {
      '0>1': parse('0,0 -2,0 1,0 -2,-1 1,2'), '1>0': parse('0,0 2,0 -1,0 2,1 -1,-2'),
      '1>2': parse('0,0 -1,0 2,0 -1,2 2,-1'), '2>1': parse('0,0 1,0 -2,0 1,-2 -2,1'),
      '2>3': parse('0,0 2,0 -1,0 2,1 -1,-2'), '3>2': parse('0,0 -2,0 1,0 -2,-1 1,2'),
      '3>0': parse('0,0 1,0 -2,0 1,-2 -2,1'), '0>3': parse('0,0 -1,0 2,0 -1,2 2,-1'),
    },
  };
  /** la liste des décalages à essayer (x droite, y haut) pour passer de la rotation from à la rotation to */
  function kicks(type, from, to) {
    if (type === 'O') return [[0, 0]];
    return KICKS[type === 'I' ? 'I' : 'JLSTZ'][from + '>' + to];
  }

  /* ---------- le puits ---------- */
  class Board {
    constructor() {
      this.g = [];
      for (let y = 0; y < ROWS + HID; y++) this.g.push(new Int8Array(COLS));
    }
    clear() { for (const row of this.g) row.fill(0); }
    copy() { const b = new Board(); for (let y = 0; y < ROWS + HID; y++) b.g[y].set(this.g[y]); return b; }
    /** contenu d'une case : 0 = vide, 1 à 7 = la pièce qui l'occupe (rang dans TYPES + 1) ; y de −HID à ROWS − 1 */
    get(x, y) { return this.g[y + HID][x]; }
    /** une case est libre si elle est dans le puits (en haut, le puits est ouvert) et vide */
    free(x, y) {
      if (x < 0 || x >= COLS || y >= ROWS) return false;
      return y < -HID || this.g[y + HID][x] === 0;
    }
    /** la pièce (type, rotation r) dont la boîte a son coin haut-gauche en (bx, by) tient-elle ? */
    fits(type, r, bx, by) {
      const cs = CELLS[type][r];
      for (let i = 0; i < 4; i++) if (!this.free(bx + cs[i][0], by + cs[i][1])) return false;
      return true;
    }
    /** la rangée où la pièce s'arrête si on la lâche */
    dropY(type, r, bx, by) {
      while (this.fits(type, r, bx, by + 1)) by++;
      return by;
    }
    /** pose la pièce ; renvoie combien de ses caisses sont restées au-dessus du puits visible (y < 0) */
    lock(type, r, bx, by) {
      const cs = CELLS[type][r], v = TYPES.indexOf(type) + 1;
      let above = 0;
      for (let i = 0; i < 4; i++) {
        const x = bx + cs[i][0], y = by + cs[i][1];
        if (y < 0) above++;
        if (y >= -HID && y < ROWS && x >= 0 && x < COLS) this.g[y + HID][x] = v;
      }
      return above;
    }
    /** les rangées pleines (indices y, du haut vers le bas) */
    fullRows() {
      const rows = [];
      for (let y = -HID; y < ROWS; y++) {
        const row = this.g[y + HID];
        let full = true;
        for (let x = 0; x < COLS; x++) if (!row[x]) { full = false; break; }
        if (full) rows.push(y);
      }
      return rows;
    }
    /** retire ces rangées : tout ce qui est au-dessus descend */
    removeRows(rows) {
      if (!rows.length) return;
      const set = new Set(rows.map((y) => y + HID)), keep = [];
      for (let i = 0; i < ROWS + HID; i++) if (!set.has(i)) keep.push(this.g[i]);
      const fresh = [];
      for (let i = 0; i < rows.length; i++) fresh.push(new Int8Array(COLS));
      this.g = fresh.concat(keep);
    }
    /** nombre de rangées occupées depuis le fond (0 = puits vide) */
    height() {
      for (let y = -HID; y < ROWS; y++) { const row = this.g[y + HID]; for (let x = 0; x < COLS; x++) if (row[x]) return ROWS - y; }
      return 0;
    }
    /** le puits en texte, une ligne par rangée visible (« . » vide, lettre de la pièce sinon) : pratique pour les tests */
    toRows() {
      const out = [];
      for (let y = 0; y < ROWS; y++) { let s = ''; for (let x = 0; x < COLS; x++) { const v = this.g[y + HID][x]; s += v ? TYPES[v - 1] : '.'; } out.push(s); }
      return out;
    }
  }

  /** sac de sept : chaque pièce sort une fois par sac, dans un ordre mélangé (jamais plus de 12 pièces sans voir la même) */
  function makeBag(rand) {
    rand = rand || Math.random;
    let bag = [];
    return function next() {
      if (!bag.length) {
        bag = TYPES.slice();
        for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = bag[i]; bag[i] = bag[j]; bag[j] = t; }
      }
      return bag.pop();
    };
  }

  /* ---------- réglages : tout ce qu'on peut ajuster pour le confort à la télécommande ---------- */
  const CFG = {
    das: 0.17,             // une flèche gauche/droite tenue répète le mouvement après 0,17 s…
    arr: 0.05,             // …puis tous les 0,05 s
    soft: 0.05,            // descente rapide : au plus 0,05 s par rangée
    lockDelay: 0.5,        // une pièce posée reste mobile 0,5 s avant de se figer…
    lockResets: 15,        // …et chaque déplacement ou rotation remet ce délai à zéro, 15 fois au plus
    clearTime: 0.44,       // durée de l'animation d'une ligne qui disparaît
    spawnDelay: 0.05,      // pause entre une pose et la pièce suivante
    lives: 3,              // coiffes : un puits qui déborde en coûte une, puis il est vidé
    linesPerLevel: 10,
    previews: 3,
  };
  /** secondes par rangée de chute libre au niveau n : douce au début, très rapide au-delà du niveau 15 */
  function gravity(level) { return Math.max(0.02, Math.pow(0.82, Math.max(1, level) - 1)); }

  /** points d'une ou plusieurs lignes d'un coup (avant le niveau) */
  const LINE_POINTS = [0, 100, 300, 500, 800];
  /** score d'un coup : lignes (1 à 4) × niveau, ×1,5 si c'est le deuxième coup à quatre lignes d'affilée, plus 50 × niveau par coup réussi à la suite */
  function scoreClear(lines, level, chain, b2b) {
    let pts = LINE_POINTS[lines] * level;
    if (lines === 4 && b2b) pts = Math.round(pts * 1.5);
    return pts + 50 * chain * level;
  }

  /* ---------- les trois quais : une coiffe, un lieu, un nombre de lignes à faire ---------- */
  const places = [
    { id: 'g3_bronze', name: tr('common.tier.bronze'), place: tr('common.place.cancale'), tier: 'bronze', scene: 'cancale', round: 1, goal: 20, level: 1,
      blurb: tr('empil.level.bronze.blurb') },
    { id: 'g3_silver', name: tr('common.tier.silver'), place: tr('common.place.stmalo'), tier: 'silver', scene: 'stmalo', round: 2, goal: 30, level: 3,
      blurb: tr('empil.level.silver.blurb') },
    { id: 'g3_gold', name: tr('common.tier.gold'), place: tr('common.place.mont'), tier: 'gold', scene: 'mont', round: 3, goal: 40, level: 5,
      blurb: tr('empil.level.gold.blurb') },
  ];
  /** la manche n (1, 2, 3, puis on refait le tour, plus loin et plus vite) */
  function round(n) {
    const idx = (n - 1) % places.length, lap = Math.floor((n - 1) / places.length), base = places[idx];
    return Object.assign({}, base, { round: n, lap, idx, goal: base.goal + 5 * lap, level: Math.min(13, base.level + 2 * lap), endless: false });
  }
  /** le mode infini : pas de but, le niveau monte toutes les dix lignes ; le lieu change tous les trois niveaux */
  function zoneOf(level) { return Math.floor((Math.max(1, level) - 1) / 3) % places.length; }
  function endlessLevel() {
    const p = places[0];
    return { id: 'g3_endless', name: tr('common.endless.name'), place: tr('common.endless.place'), tier: p.tier, scene: p.scene, round: 0, lap: 0, idx: 0, goal: Infinity, level: 1, endless: true };
  }

  Object.assign(E, { COLS, ROWS, HID, TYPES, CELLS, KICKS, kicks, Board, makeBag, CFG, gravity, LINE_POINTS, scoreClear, places, round, zoneOf, endlessLevel });
})();
