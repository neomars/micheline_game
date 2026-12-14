/* Micheline — jeu 5 « Curl'Breizh » (curling) : la piste, la physique des pierres, les règles et les trois lieux.
   La lanceuse vise (←/→), donne la bonne intensité (une jauge qui monte et descend), puis brosse devant la pierre pour la guider (←/→ de chaque côté, ↑ des deux côtés).
   Elle respire : la ligne de visée oscille au rythme de son souffle, et c'est au joueur de choisir le bon moment pour verrouiller la visée.
   Les pierres restent sur la glace : celles du dessus en bousculent d'autres, une pierre peut en chasser une autre. On marque selon les cercles de la « maison ».
   Tout ce fichier est du calcul pur (ni dessin, ni horloge) : le moteur (game.js), les robots et les tests (tools/check-curling.js, tools/simulate-curling.js) s'en servent.
   Repère : x vers la droite de la lanceuse (0 = ligne centrale), y vers la maison (0 = le hack, d'où l'on part) ; tout en mètres, angles en radians
   (0 = droit devant, positif = vers la droite). La piste est raccourcie par rapport à la vraie (10,5 m du hack au centre de la maison) pour que tout tienne à l'écran. */
(function () {
  'use strict';
  const MG = window.MG;
  const C = (MG.curling = MG.curling || {});
  const DEG = Math.PI / 180;

  /* ---------- la piste ---------- */
  const TEE = 10.5;
  const G = {
    tee: TEE,
    half: 2.2,                  // demi-largeur de la piste : une pierre qui touche la bande est éliminée
    sr: 0.17,                   // rayon d'une pierre
    hack: 0,                    // d'où l'on part
    rel: 0.9,                   // où la pierre est lâchée
    nearHog: 2.7,               // ligne de lâcher (décor)
    hog: TEE - 4.6,             // une pierre qui s'arrête avant cette ligne est éliminée
    back: TEE + 1.83,           // une pierre entièrement au-delà de cette ligne est éliminée
    wall: TEE + 2.75,           // le mur du fond
    near: -2.6,                 // le bout de glace derrière le hack
  };
  /* la maison : quatre cercles, de l'extérieur vers le centre bleu, blanc, rouge, puis le bouton ; une pierre vaut le cercle où se trouve son centre */
  const RINGS = [
    { id: 'button', r: 0.34, pts: 10, name: 'Bouton' },
    { id: 'red', r: 0.84, pts: 6, name: 'Cercle rouge' },
    { id: 'white', r: 1.34, pts: 3, name: 'Cercle blanc' },
    { id: 'blue', r: 1.83, pts: 1, name: 'Cercle bleu' },
  ];
  /** le cercle (0 = bouton … 3 = bleu) où se trouve le point (x, y), ou −1 hors de la maison */
  function ringAt(x, y) {
    const d = Math.hypot(x, y - TEE);
    for (let i = 0; i < RINGS.length; i++) if (d <= RINGS[i].r) return i;
    return -1;
  }
  const ptsAt = (x, y) => { const k = ringAt(x, y); return k < 0 ? 0 : RINGS[k].pts; };

  /* ---------- réglages ---------- */
  const CFG = {
    a0: 0.55,                   // freinage de la glace (m/s²)
    restitution: 0.88,          // rebond entre deux pierres
    stop: 0.012,                // en dessous de cette vitesse (m/s) la pierre s'arrête
    step: 1 / 120,              // pas de la physique (s)
    // brossage
    phi: 0.42,                  // les deux brosseurs à fond : la glace freine 42 % de moins
    kb: 1 / 42,                 // un brosseur à fond courbe la trajectoire (m⁻¹) vers son côté
    cost: 0.17,                 // endurance dépensée par seconde et par brosseur à fond (1 = pleine)
    rampUp: 5, rampDown: 7,     // les brosseurs mettent un instant à s'élancer, et à s'arrêter (par seconde)
    // jauge d'intensité : la portée de la pierre (m, comptée depuis le lâcher) va de sMin à sMax
    sMin: 4.4, sMax: 13.6,
    aimMax: 14 * DEG,           // visée : de −14° à +14°
    aimSpeed: 11 * DEG,         // vitesse de la visée quand on tient la flèche (rad/s)
    takeBonus: 2,               // points pour une pierre adverse chassée de la glace
    lunge: 0.55,                // durée de l'élan avant le lâcher (s)
    maxSlide: 45,               // une glissade qui dure plus que ça est arrêtée (sécurité)
  };

  /* ---------- le souffle de la lanceuse ----------
     u = la phase du souffle (0 = poumons vides, 0,5 = pleins). La visée oscille avec : à droite pendant qu'elle inspire, à gauche pendant qu'elle expire,
     au centre poumons vides ou pleins ; un léger tremblement s'y ajoute, pour qu'aucun moment ne soit tout à fait immobile. */
  const breathU = (t, lv) => { const u = (t / lv.breathT) % 1; return u < 0 ? u + 1 : u; };
  const lungs = (t, lv) => 0.5 - 0.5 * Math.cos(2 * Math.PI * breathU(t, lv));
  /** l'écart (rad) que le souffle ajoute à la visée à l'instant t */
  function swayAt(t, lv) {
    const u = breathU(t, lv), A = lv.sway * DEG;
    return A * (Math.sin(2 * Math.PI * u) + 0.1 * Math.sin(2 * Math.PI * (t / (lv.breathT * 0.29)) + 0.9));
  }
  /** la jauge d'intensité : 0 → 1 → 0, à vitesse constante (période lv.gaugeT) ; démarre à 0 */
  function gaugeAt(t, lv) { const u = (t / lv.gaugeT) % 1; return u < 0.5 ? u * 2 : 2 - u * 2; }
  const reachOf = (g) => CFG.sMin + g * (CFG.sMax - CFG.sMin);               // portée (m) pour une jauge g
  const gaugeOf = (s) => (s - CFG.sMin) / (CFG.sMax - CFG.sMin);

  /* ---------- la trajectoire prévue (sans brossage) : un arc de cercle, car la glace courbe la pierre d'un angle fixe par mètre parcouru ----------
     angle = cap au départ ; kappa = courbure (m⁻¹, positive = vers la droite) ; s = distance parcourue depuis le lâcher. */
  function pathPoint(angle, kappa, s, out) {
    out = out || {};
    if (Math.abs(kappa) < 1e-7) { out.x = Math.sin(angle) * s; out.y = G.rel + Math.cos(angle) * s; }
    else { out.x = (Math.cos(angle) - Math.cos(angle + kappa * s)) / kappa; out.y = G.rel + (Math.sin(angle + kappa * s) - Math.sin(angle)) / kappa; }
    out.h = angle + kappa * s;
    out.s = s;
    return out;
  }
  function previewPath(angle, kappa, sMax, step) {
    const pts = [];
    step = step || 0.25;
    for (let s = 0; s < sMax + step * 0.5; s += step) pts.push(pathPoint(angle, kappa, Math.min(s, sMax)));
    return pts;
  }

  /* ---------- la glace : les pierres, leurs chocs, le brossage ---------- */
  const approach = (v, to, d) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));
  class Sim {
    constructor(lv) {
      this.lv = lv; this.kappa0 = lv.curl || 0;
      this.stones = []; this.nextId = 1; this.t = 0; this.acc = 0;
      this.active = null; this.bonus = 0;
      this.wantL = 0; this.wantR = 0; this.bl = 0; this.br = 0; this.stamina = 1; this.brushed = 0;
      (lv.layout || []).forEach((p) => { this.add(p.x, TEE + p.dy, 1); });
    }
    add(x, y, team) {
      const s = { id: this.nextId++, team, x, y, vx: 0, vy: 0, spin: 0, out: null, outT: 0, hits: 0, moving: false };
      this.stones.push(s);
      return s;
    }
    clone() {
      const c = new Sim(Object.assign({}, this.lv, { layout: [] }));
      c.lv = this.lv; c.kappa0 = this.kappa0; c.nextId = this.nextId; c.t = this.t; c.acc = this.acc; c.bonus = this.bonus;
      c.wantL = this.wantL; c.wantR = this.wantR; c.bl = this.bl; c.br = this.br; c.stamina = this.stamina; c.brushed = this.brushed;
      c.stones = this.stones.map((s) => Object.assign({}, s));
      c.active = this.active ? c.stones[this.stones.indexOf(this.active)] : null;
      return c;
    }
    /** la pierre de la lanceuse part de la ligne centrale avec un cap (angle) et assez d'élan pour glisser sStop mètres sans brossage */
    launch(angle, sStop) {
      const s = this.add(0, G.rel, 0), v = Math.sqrt(2 * CFG.a0 * sStop);
      s.vx = v * Math.sin(angle); s.vy = v * Math.cos(angle); s.spin = 1; s.moving = true; s.thrown = true;
      this.active = s; this.stamina = 1; this.bl = this.br = 0; this.wantL = this.wantR = 0; this.brushed = 0; this.startT = this.t;
      return s;
    }
    /** ce que le joueur demande aux brosseurs à cet instant : left / right = 0 ou 1 (le moteur lisse l'élan) */
    setBrush(left, right) { this.wantL = left ? 1 : 0; this.wantR = right ? 1 : 0; }
    moving() { for (const s of this.stones) if (!s.out && s.moving) return true; return false; }
    /** avance de dt secondes ; renvoie les évènements : { t: 'hit' | 'out' | 'stop' | 'takeout', ... } */
    advance(dt) {
      const ev = [], h = CFG.step;
      this.acc += dt;
      let n = 0;
      while (this.acc >= h && n < 600) { this.acc -= h; this._sub(h, ev); n++; }
      if (n >= 600) this.acc = 0;
      return ev;
    }
    _sub(h, ev) {
      this.t += h;
      const act = this.active;
      // les brosseurs : l'élan suit la demande tant qu'il reste de l'endurance
      if (act && !act.out && act.moving) {
        const can = this.stamina > 0;
        const tl = can ? this.wantL : 0, tr = can ? this.wantR : 0;
        this.bl = approach(this.bl, tl, (tl > this.bl ? CFG.rampUp : CFG.rampDown) * h);
        this.br = approach(this.br, tr, (tr > this.br ? CFG.rampUp : CFG.rampDown) * h);
        const spent = CFG.cost * (this.bl + this.br) * h;
        this.stamina = Math.max(0, this.stamina - spent);
        this.brushed += (this.bl + this.br) * h;
      } else if (this.bl || this.br) {
        this.bl = approach(this.bl, 0, CFG.rampDown * h); this.br = approach(this.br, 0, CFG.rampDown * h);
      }
      const ss = this.stones;
      for (let i = 0; i < ss.length; i++) {
        const s = ss[i];
        if (!s.moving) continue;
        let sp = Math.hypot(s.vx, s.vy);
        let fr = CFG.a0, kap = 0;
        if (s === act) {
          fr *= 1 - CFG.phi * (this.bl + this.br) / 2;
          if (s.spin) kap = this.kappa0 + CFG.kb * (this.br - this.bl);
        }
        sp -= fr * h;
        if (sp <= CFG.stop) {
          s.vx = s.vy = 0; s.moving = false;
          if (!s.out) ev.push({ t: 'stop', stone: s });
        } else {
          let ux = s.vx / Math.hypot(s.vx, s.vy), uy = s.vy / Math.hypot(s.vx, s.vy);
          if (kap) {                                                  // la trajectoire tourne d'un angle proportionnel au chemin parcouru
            const d = kap * sp * h, c = Math.cos(d), sn = Math.sin(d), nx = ux * c + uy * sn, ny = uy * c - ux * sn;
            ux = nx; uy = ny;
          }
          s.vx = ux * sp; s.vy = uy * sp;
        }
        s.x += s.vx * h; s.y += s.vy * h;
        if (!s.out) this._bounds(s, ev);
      }
      // chocs entre pierres (masses égales, presque élastiques)
      const R2 = 2 * G.sr;
      for (let i = 0; i < ss.length; i++) {
        const a = ss[i];
        if (a.out) continue;
        for (let j = i + 1; j < ss.length; j++) {
          const b = ss[j];
          if (b.out || (!a.moving && !b.moving)) continue;
          const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
          if (d2 >= R2 * R2) continue;
          let d = Math.sqrt(d2), nx, ny;
          if (d < 1e-6) { nx = 0; ny = 1; d = 0; } else { nx = dx / d; ny = dy / d; }
          const vn = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;         // vitesse de rapprochement le long de la normale
          if (vn > 0) {
            const imp = (1 + CFG.restitution) * 0.5 * vn;
            a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
            a.moving = Math.hypot(a.vx, a.vy) > CFG.stop; b.moving = Math.hypot(b.vx, b.vy) > CFG.stop;
            if (!a.moving) { a.vx = a.vy = 0; } if (!b.moving) { b.vx = b.vy = 0; }
            a.spin = 0; b.spin = 0; a.hits++; b.hits++;
            ev.push({ t: 'hit', a, b, v: vn, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
          }
          const ov = (R2 - d) / 2;                                     // on les écarte : jamais l'une dans l'autre
          a.x -= nx * ov; a.y -= ny * ov; b.x += nx * ov; b.y += ny * ov;
          if (!a.moving && vn > 0 && Math.hypot(b.vx, b.vy) > 0) b.moving = true;
          if (!b.moving && vn > 0 && Math.hypot(a.vx, a.vy) > 0) a.moving = true;
        }
      }
    }
    /** une pierre qui touche la bande, ou qui a entièrement passé la ligne de fond, est éliminée */
    _bounds(s, ev) {
      let why = null;
      if (Math.abs(s.x) + G.sr >= G.half) { why = 'side'; s.x = Math.sign(s.x) * (G.half - G.sr); s.vx = s.vy = 0; s.moving = false; }
      else if (s.y - G.sr > G.back) why = 'back';
      if (why) this._remove(s, why, ev);
    }
    _remove(s, why, ev) {
      s.out = why; s.outT = this.t;
      if (s.team === 1) { this.bonus += CFG.takeBonus; ev.push({ t: 'takeout', stone: s, why }); }
      ev.push({ t: 'out', stone: s, why });
    }
    /** quand tout est arrêté : les pierres qui n'ont pas franchi la ligne de hog sont retirées */
    settle() {
      const ev = [];
      for (const s of this.stones) if (!s.out && s.y < G.hog) this._remove(s, 'short', ev);
      return ev;
    }
    /** les points des pierres de la lanceuse qui sont dans la maison, plus les primes de sortie */
    score() {
      let p = this.bonus;
      for (const s of this.stones) if (s.team === 0 && !s.out) p += ptsAt(s.x, s.y);
      return p;
    }
    inPlay(team) { return this.stones.filter((s) => !s.out && (team == null || s.team === team)); }
  }

  /* ---------- une manche : N pierres à lancer l'une après l'autre ----------
     Les règles complètes, sans dessin : le moteur en fait une animation, les robots et les tests la jouent à toute vitesse. */
  class Run {
    constructor(lv) {
      this.lv = lv; this.sim = new Sim(lv);
      this.left = lv.stones; this.thrown = 0; this.score = 0; this.best = 0;
      this.sliding = false; this.last = null; this.over = false; this.slideT = 0;
      this.history = [];
    }
    /** lance la pierre suivante ; angle (rad), sStop = portée voulue (m, sans brossage) */
    throwStone(angle, sStop) {
      if (this.left <= 0 || this.sliding) return null;
      this.left--; this.thrown++;
      this.sliding = true; this.slideT = 0;
      this.last = null;
      this.removedBefore = this.sim.bonus;
      return this.sim.launch(angle, sStop);
    }
    setBrush(l, r) { this.sim.setBrush(l, r); }
    /** avance de dt ; quand tout est arrêté, la pierre est jugée (this.last) et on renvoie un évènement { t: 'done' } en plus des autres */
    advance(dt) {
      const ev = this.sim.advance(dt);
      if (this.sliding) {
        this.slideT += dt;
        if (!this.sim.moving() || this.slideT > CFG.maxSlide) {
          if (this.sim.moving()) for (const s of this.sim.stones) { s.vx = s.vy = 0; s.moving = false; }
          const st = this.sim.active, more = this.sim.settle();
          for (const e of more) ev.push(e);
          const out = st.out, ring = out ? -1 : ringAt(st.x, st.y);
          this.score = this.sim.score();
          if (this.score > this.best) this.best = this.score;
          this.last = { stone: st, out, ring, pts: out ? 0 : ptsAt(st.x, st.y), score: this.score, takeouts: (this.sim.bonus - this.removedBefore) / CFG.takeBonus };
          this.history.push(this.last);
          this.sliding = false;
          if (this.left <= 0) this.over = true;
          ev.push({ t: 'done', last: this.last });
        }
      }
      return ev;
    }
    get won() { return this.over && this.score >= this.lv.target; }
  }

  /* ---------- les trois lieux : une coiffe, une patinoire ----------
     « layout » : les pierres adverses (jaunes) posées au départ, en mètres par rapport au centre de la maison (dy < 0 = devant la maison, côté lanceuse).
     La glace penche : « curl » est la courbure naturelle (m⁻¹, positive = vers la droite), toujours visible sur la trajectoire prévue.
     « sway » = amplitude de la visée due au souffle (degrés), « breathT » = durée d'un souffle (s), « gaugeT » = durée d'un aller-retour de la jauge (s).
     « target » = les points de l'objectif (une étoile), « stars » = les points des deuxième et troisième étoiles.
     Réglé avec tools/simulate-curling.js (trois joueurs virtuels : un expert, un joueur moyen, un débutant). */
  const places = [
    { id: 'g5_bronze', name: 'Bronze', place: 'Cancale', tier: 'bronze', scene: 'cancale', round: 1, stones: 6, target: 12, stars: [30, 40], sway: 3.0, breathT: 3.9, gaugeT: 1.9, curl: 0, layout: [],
      blurb: 'La patinoire du port : de la glace bien dégagée pour s’échauffer.' },
    { id: 'g5_silver', name: 'Argent', place: 'Saint-Malo', tier: 'silver', scene: 'stmalo', round: 2, stones: 6, target: 16, stars: [34, 44], sway: 4.8, breathT: 3.2, gaugeT: 1.7, curl: 1 / 130,
      layout: [{ x: 0.3, dy: -3.1 }, { x: -0.6, dy: -2.3 }, { x: -0.7, dy: 0.15 }],
      blurb: 'Sur les remparts : la glace penche à droite, et des pierres gênent.' },
    { id: 'g5_gold', name: 'Or', place: 'Mont-Saint-Michel', tier: 'gold', scene: 'mont', round: 3, stones: 8, target: 22, stars: [42, 52], sway: 6.0, breathT: 2.7, gaugeT: 1.5, curl: -1 / 110,
      layout: [{ x: 0.0, dy: -3.4 }, { x: 0.85, dy: -2.6 }, { x: -0.9, dy: -2.1 }, { x: 0.35, dy: 0.25 }, { x: -0.55, dy: -0.5 }],
      blurb: 'Au pied du Mont : la glace penche à gauche, la maison est encombrée.' },
  ];
  /** le deuxième tour (et les suivants) : le souffle s'agite, la jauge s'accélère, l'objectif monte et les gardes se resserrent */
  const LAP2 = [
    { target: 18, stars: [32, 40], sway: 4.5, gaugeT: 1.65, breathT: 3.2, layout: [{ x: 0.45, dy: -2.9 }, { x: -0.45, dy: -2.2 }] },
    { target: 26, stars: [38, 46], sway: 5.6, gaugeT: 1.5, breathT: 2.8, layout: [{ x: 0.2, dy: -3.2 }, { x: -0.7, dy: -2.4 }, { x: 0.8, dy: -2.1 }, { x: -0.5, dy: 0.1 }] },
    { target: 34, stars: [46, 54], sway: 7.0, gaugeT: 1.35, breathT: 2.4, layout: [{ x: 0.0, dy: -3.4 }, { x: 0.75, dy: -2.7 }, { x: -0.8, dy: -2.3 }, { x: 0.3, dy: -1.6 }, { x: 0.3, dy: 0.2 }, { x: -0.6, dy: -0.5 }] },
  ];
  /** la manche n : 1, 2, 3, puis on refait le tour (4, 5, 6…) en plus dur */
  function round(n) {
    const idx = (n - 1) % places.length, lap = Math.floor((n - 1) / places.length), base = places[idx];
    return Object.assign({}, base, lap ? LAP2[idx] : null, { round: n, lap, idx, endless: false });
  }
  /** les étoiles d'une manche gagnée : une pour l'objectif, deux et trois au-delà (lv.stars = [points de la deuxième, points de la troisième]) */
  const starsFor = (score, lv) => (score >= lv.stars[1] ? 3 : score >= lv.stars[0] ? 2 : score >= lv.target ? 1 : 0);

  Object.assign(C, { G, RINGS, CFG, DEG, TEE, ringAt, ptsAt, breathU, lungs, swayAt, gaugeAt, reachOf, gaugeOf, pathPoint, previewPath, Sim, Run, places, LAP2, round, starsFor });
})();
