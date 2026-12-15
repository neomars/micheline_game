/* Micheline — jeu 4 « Fusion'Breizh » (le célèbre 4096) : les règles (glissement, fusion, apparition, coups annulés) et les trois lieux.
   Un plateau de 4 × 4 cases porte des tuiles de produits bretons. Une flèche les fait glisser toutes d'un coup ; deux tuiles identiques qui se
   touchent fusionnent en une seule, plus précieuse (2 + 2 = 4, 4 + 4 = 8…), et une nouvelle tuile apparaît à chaque coup.
   Les valeurs sont stockées en exposants (e = 1 pour 2, 2 pour 4… 12 pour 4096) : fusionner, c'est ajouter 1.
   Les trois coiffes sont aussi des tuiles : 512 = coiffe de bronze, 1024 = argent, 2048 = or ; 4096 = le Mont-Saint-Michel.
   Tout ce fichier est du calcul pur (ni dessin ni horloge) : le moteur (game.js), le robot et les tests s'en servent. */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                   // les textes viennent de js/lang/<langue>/fusion.js
  const F = (MG.fusion = MG.fusion || {});

  const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const MAXE = 12;                                           // la plus grosse tuile « dessinée » : 4096

  /* ---------- les tuiles : un produit (ou une coiffe) par puissance de deux ---------- */
  const NAMES = [''].concat(MG.i18n.list('fusion.tile'));          // fusion.tile.0 … 11 : de la pomme à cidre au Mont-Saint-Michel
  /** la valeur d'une tuile d'exposant e (2^e) */
  const valueOf = (e) => (e > 0 ? Math.pow(2, e) : 0);
  /** ce qui s'écrit sur la tuile : 2 à 8192 en toutes lettres, au-delà « 16K », « 32K »… (les tuiles restent lisibles) */
  const labelOf = (e) => { const v = valueOf(e); return v >= 16384 ? v / 1024 + 'K' : String(v); };
  const nameOf = (e) => NAMES[Math.min(e, MAXE)] || '';

  /* ---------- réglages ---------- */
  const CFG = {
    lives: 3,              // coiffes : un coup annulé (par le joueur, ou parce que le plateau est bloqué) en coûte une
    spawn4: 0.1,           // une nouvelle tuile vaut 4 une fois sur dix, 2 sinon
    undoDepth: 64,         // combien de coups on garde pour pouvoir les annuler
    slideTime: 0.11,       // durée du glissement (secondes)
    popTime: 0.18,         // « pop » d'une fusion
    spawnTime: 0.17,       // apparition d'une nouvelle tuile
    readyTime: 1.3,
  };

  /* ---------- le glissement ----------
     g : exposants des n × n cases (0 = vide), ligne par ligne ; dir : 0 haut, 1 droite, 2 bas, 3 gauche.
     Renvoie la nouvelle grille, les trajets de chaque tuile (pour l'animation), les fusions et les points gagnés ; moved = faux si rien n'a bougé. */
  function slide(g, n, dir) {
    const dx = DX[dir], dy = DY[dir], out = new Int8Array(n * n), paths = [], merges = [];
    let gained = 0, moved = false;
    for (let line = 0; line < n; line++) {
      // k = 0 est la case du « devant » (le bord vers lequel on glisse)
      const at = (k) => (dx ? { x: dx < 0 ? k : n - 1 - k, y: line } : { x: line, y: dy < 0 ? k : n - 1 - k });
      let w = 0, lastE = 0, lastMerged = false;
      for (let k = 0; k < n; k++) {
        const c = at(k), e = g[c.y * n + c.x];
        if (!e) continue;
        if (w > 0 && e === lastE && !lastMerged) {                  // elle rejoint celle qui vient d'être posée : fusion (une seule fois par coup et par tuile)
          const t = at(w - 1);
          out[t.y * n + t.x] = e + 1;
          lastE = e + 1; lastMerged = true; moved = true;
          gained += valueOf(e + 1);
          paths.push({ fx: c.x, fy: c.y, tx: t.x, ty: t.y, e, merge: true });
          merges.push({ x: t.x, y: t.y, e: e + 1 });
        } else {
          const t = at(w);
          out[t.y * n + t.x] = e;
          lastE = e; lastMerged = false;
          if (k !== w) moved = true;
          paths.push({ fx: c.x, fy: c.y, tx: t.x, ty: t.y, e, merge: false });
          w++;
        }
      }
    }
    return { grid: out, moved, gained, paths, merges };
  }

  const emptyCount = (g) => { let k = 0; for (let i = 0; i < g.length; i++) if (!g[i]) k++; return k; };
  /** reste-t-il un coup ? (une case vide, ou deux voisines identiques) */
  function canMove(g, n) {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const e = g[y * n + x];
      if (!e) return true;
      if (x + 1 < n && g[y * n + x + 1] === e) return true;
      if (y + 1 < n && g[(y + 1) * n + x] === e) return true;
    }
    return false;
  }
  /** pose une tuile (2, ou 4 avec la probabilité p4) sur une case vide au hasard ; renvoie { x, y, e } ou null si le plateau est plein */
  function spawnTile(g, n, rand, p4) {
    const free = [];
    for (let i = 0; i < g.length; i++) if (!g[i]) free.push(i);
    if (!free.length) return null;
    const i = free[Math.floor(rand() * free.length)], e = rand() < p4 ? 2 : 1;
    g[i] = e;
    return { x: i % n, y: (i / n) | 0, e };
  }
  const maxOf = (g) => { let m = 0; for (let i = 0; i < g.length; i++) if (g[i] > m) m = g[i]; return m; };

  /* ---------- une partie ----------
     Les règles complètes, sans dessin : le moteur en fait une animation, le robot et les tests la jouent à toute vitesse. */
  class Run {
    constructor(lv, rand) { this.lv = lv; this.n = lv.size; this.rand = rand || Math.random; this.start(); }
    start() {
      const n = this.n;
      this.g = new Int8Array(n * n);
      this.score = 0; this.moves = 0; this.merges = 0; this.best = 0;
      this.lives = CFG.lives; this.maxLives = CFG.lives; this.spent = 0;
      this.hist = []; this.won = false; this.over = false;
      this.firstTiles = [this._spawn(), this._spawn()];
    }
    _spawn() {
      const s = spawnTile(this.g, this.n, this.rand, CFG.spawn4);
      if (s && s.e > this.best) this.best = s.e;
      return s;
    }
    /** un coup. Renvoie null si rien ne bouge ; sinon { paths, merges, gained, spawn, goal, over, top } :
        goal = la tuile du but vient d'apparaître (la manche est gagnée), over = plus aucun coup possible (et pas de victoire) */
    move(dir) {
      if (this.won) return null;
      const r = slide(this.g, this.n, dir);
      if (!r.moved) return null;
      this.hist.push({ g: this.g, score: this.score, moves: this.moves, merges: this.merges, best: this.best });
      if (this.hist.length > CFG.undoDepth) this.hist.shift();
      this.g = r.grid; this.score += r.gained; this.moves++; this.merges += r.merges.length;
      let top = 0;
      for (const m of r.merges) if (m.e > top) top = m.e;
      const prevBest = this.best;
      if (top > this.best) this.best = top;
      const spawn = this._spawn();
      const goal = !this.lv.endless && this.best >= this.lv.goalE;
      if (goal) this.won = true;
      this.over = !goal && !canMove(this.g, this.n);
      return { dir, paths: r.paths, merges: r.merges, gained: r.gained, spawn, goal, over: this.over, top, newBest: this.best > prevBest ? this.best : 0 };
    }
    /** annule le dernier coup, au prix d'une coiffe ; faux s'il ne reste ni coiffe ni coup à annuler */
    undo() {
      if (this.lives <= 0 || !this.hist.length || this.won) return false;
      const h = this.hist.pop();
      this.g = h.g; this.score = h.score; this.moves = h.moves; this.merges = h.merges; this.best = h.best;
      this.lives--; this.spent++; this.over = false;
      return true;
    }
    canUndo() { return this.lives > 0 && this.hist.length > 0 && !this.won; }
    /** les cases en texte, une ligne par rangée (exposants séparés par des espaces) : pratique pour les tests */
    toRows() {
      const out = [];
      for (let y = 0; y < this.n; y++) { const row = []; for (let x = 0; x < this.n; x++) row.push(this.g[y * this.n + x]); out.push(row.join(' ')); }
      return out;
    }
  }

  /* ---------- les trois lieux : une coiffe, un lieu, une tuile à fabriquer ----------
     Premier tour, sur un plateau de 5 × 5 (plus de place pour se tromper) : 512 = la coiffe de bronze, 1024 = la coiffe d'argent, et 4096 = le Mont-Saint-Michel,
     le célèbre 4096, réservé aux experts (et long : près de 2000 coups). Le tour suivant se joue sur 4 × 4, bien plus serré. Réglé avec tools/simulate-fusion.js :
     un joueur moyen gagne ≈ 100 % / 93 % / 12 % du premier tour, un expert ≈ 100 % partout. */
  const places = [
    { id: 'g4_bronze', name: tr('common.tier.bronze'), place: tr('common.place.cancale'), tier: 'bronze', scene: 'cancale', round: 1, size: 5, goalE: 9,
      blurb: tr('fusion.level.bronze.blurb') },
    { id: 'g4_silver', name: tr('common.tier.silver'), place: tr('common.place.stmalo'), tier: 'silver', scene: 'stmalo', round: 2, size: 5, goalE: 10,
      blurb: tr('fusion.level.silver.blurb') },
    { id: 'g4_gold', name: tr('common.tier.gold'), place: tr('common.place.mont'), tier: 'gold', scene: 'mont', round: 3, size: 5, goalE: 12,
      blurb: tr('fusion.level.gold.blurb') },
  ];
  /** le deuxième tour (et les suivants) : le plateau se resserre à 4 × 4 ; le but de l'Or redescend à 2048, le 4096 serait hors de portée */
  const LAP2 = [{ size: 4, goalE: 9 }, { size: 4, goalE: 10 }, { size: 4, goalE: 11 }];
  /** la manche n : 1, 2, 3, puis on refait le tour (4, 5, 6…) en plus serré */
  function round(n) {
    const idx = (n - 1) % places.length, lap = Math.floor((n - 1) / places.length), base = places[idx];
    return Object.assign({}, base, lap ? LAP2[idx] : null, { round: n, lap, idx, endless: false });
  }
  /** les étoiles d'une manche gagnée : les coiffes qu'il reste (une au moins) */
  const starsFor = (run) => Math.max(1, Math.min(3, run.lives));
  /** le mode infini : pas de but, on va aussi loin qu'on peut ; le lieu change quand une tuile de 256 puis de 1024 apparaît */
  function zoneOf(bestE) { return bestE >= 10 ? 2 : bestE >= 8 ? 1 : 0; }
  function endlessLevel() {
    const p = places[0];
    return { id: 'g4_endless', name: tr('common.endless.name'), place: tr('common.endless.place'), tier: p.tier, scene: p.scene, round: 0, lap: 0, idx: 0, size: 4, goalE: Infinity, endless: true };
  }

  Object.assign(F, { UP, RIGHT, DOWN, LEFT, DX, DY, MAXE, NAMES, valueOf, labelOf, nameOf, CFG, slide, canMove, emptyCount, spawnTile, maxOf, Run, places, round, starsFor, zoneOf, endlessLevel });
})();
