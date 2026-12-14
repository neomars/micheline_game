/* Micheline — jeu 5 « Curl'Breizh » (curling) : la piste, la physique des pierres, les règles du duel et les trois adversaires.
   Deux équipes lancent chacune leur pierre à tour de rôle, vers la même maison : la lanceuse (pierres rouges) et son adversaire (pierres jaunes).
   On vise (←/→), on donne la bonne intensité (une jauge qui monte et descend), puis on brosse devant la pierre pour la guider (←/→ de chaque côté, ↑ des deux côtés).
   La lanceuse respire : la ligne de visée oscille au rythme de son souffle, et c'est au joueur de choisir le bon moment pour verrouiller la visée.
   Les pierres restent sur la glace : celles du dessus en bousculent d'autres, une pierre peut en chasser une autre.
   À la fin d'une manche, seule l'équipe dont la pierre est la plus proche du bouton marque : un point par pierre plus proche que la meilleure de l'adversaire.
   Tout ce fichier est du calcul pur (ni dessin, ni horloge) : le moteur (game.js), l'adversaire (ai.js), les robots et les tests (tools/check-curling.js, tools/simulate-curling.js) s'en servent.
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
  /* la maison : quatre cercles, de l'extérieur vers le centre bleu, blanc, rouge, puis le bouton */
  const RINGS = [
    { id: 'button', r: 0.34, name: 'Bouton' },
    { id: 'red', r: 0.84, name: 'Cercle rouge' },
    { id: 'white', r: 1.34, name: 'Cercle blanc' },
    { id: 'blue', r: 1.83, name: 'Cercle bleu' },
  ];
  /** le cercle (0 = bouton … 3 = bleu) où se trouve le centre du point (x, y), ou −1 hors de la maison */
  function ringAt(x, y) {
    const d = Math.hypot(x, y - TEE);
    for (let i = 0; i < RINGS.length; i++) if (d <= RINGS[i].r) return i;
    return -1;
  }
  /** une pierre compte dans la maison dès qu'elle touche le grand cercle (comme au vrai curling) */
  const inHouse = (s) => !s.out && Math.hypot(s.x, s.y - TEE) <= RINGS[RINGS.length - 1].r + G.sr;
  /** les points de la manche : seule la meilleure équipe marque, une fois par pierre plus proche du bouton que la meilleure pierre adverse.
      Renvoie { team (0, 1, ou −1 si personne), pts, ids (les pierres qui comptent) } */
  function endScore(stones) {
    const list = [];
    for (const s of stones) if (inHouse(s)) list.push({ s, d: Math.hypot(s.x, s.y - TEE) });
    if (!list.length) return { team: -1, pts: 0, ids: [] };
    list.sort((p, q) => p.d - q.d);
    const team = list[0].s.team, ids = [];
    for (const e of list) { if (e.s.team !== team) break; ids.push(e.s.id); }
    return { team, pts: ids.length, ids };
  }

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
      this.lv = lv; this.kappa0 = lv.curl || 0; this.h = CFG.step;
      this.stones = []; this.nextId = 1; this.t = 0; this.acc = 0;
      this.active = null;
      this.wantL = 0; this.wantR = 0; this.bl = 0; this.br = 0; this.stamina = 1; this.brushed = 0;
    }
    add(x, y, team) {
      const s = { id: this.nextId++, team, x, y, vx: 0, vy: 0, spin: 0, out: null, outT: 0, hits: 0, moving: false };
      this.stones.push(s);
      return s;
    }
    clone() {
      const c = new Sim(this.lv);
      c.h = this.h; c.nextId = this.nextId; c.t = this.t; c.acc = this.acc;
      c.wantL = this.wantL; c.wantR = this.wantR; c.bl = this.bl; c.br = this.br; c.stamina = this.stamina; c.brushed = this.brushed;
      c.stones = this.stones.map((s) => Object.assign({}, s));
      c.active = this.active ? c.stones[this.stones.indexOf(this.active)] : null;
      return c;
    }
    /** une pierre de l'équipe team part de la ligne centrale avec un cap (angle) et assez d'élan pour glisser sStop mètres sans brossage */
    launch(angle, sStop, team) {
      const s = this.add(0, G.rel, team || 0), v = Math.sqrt(2 * CFG.a0 * sStop);
      s.vx = v * Math.sin(angle); s.vy = v * Math.cos(angle); s.spin = 1; s.moving = true; s.thrown = true;
      this.active = s; this.stamina = 1; this.bl = this.br = 0; this.wantL = this.wantR = 0; this.brushed = 0; this.startT = this.t;
      return s;
    }
    /** ce que l'équipe de la pierre lancée demande aux brosseurs à cet instant : left / right = 0 ou 1 (le moteur lisse l'élan) */
    setBrush(left, right) { this.wantL = left ? 1 : 0; this.wantR = right ? 1 : 0; }
    moving() { for (const s of this.stones) if (!s.out && s.moving) return true; return false; }
    /** avance de dt secondes ; renvoie les évènements : { t: 'hit' | 'out' | 'stop' | 'takeout', ... } */
    advance(dt) {
      const ev = [], h = this.h;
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
    /** une pierre éliminée ; si ce n'est pas la pierre qu'on vient de lancer, c'est une pierre chassée de la glace */
    _remove(s, why, ev) {
      s.out = why; s.outT = this.t;
      if (s !== this.active) ev.push({ t: 'takeout', stone: s, why });
      ev.push({ t: 'out', stone: s, why });
    }
    /** quand tout est arrêté : la pierre lancée qui n'a pas franchi la ligne de hog (et n'a rien touché) est retirée */
    settle() {
      const ev = [], a = this.active;
      if (a && !a.out && a.y < G.hog && !a.hits) this._remove(a, 'short', ev);
      return ev;
    }
    inPlay(team) { return this.stones.filter((s) => !s.out && (team == null || s.team === team)); }
  }

  /* ---------- une partie : des manches, et dans chaque manche des pierres lancées à tour de rôle ----------
     Les règles complètes, sans dessin : le moteur en fait une animation, les robots et les tests la jouent à toute vitesse.
     Équipe 0 = la lanceuse (rouge), équipe 1 = l'adversaire (jaune). À chaque manche chaque équipe lance lv.stones pierres, en alternant ;
     l'équipe qui a le « marteau » lance la dernière. Celle qui marque le perd à la manche suivante ; une manche où personne ne marque le laisse où il est.
     Après lv.ends manches, la meilleure équipe gagne ; à égalité on rejoue des manches décisives (lv.maxExtra au plus, puis c'est nul). */
  class Match {
    /** hammer : l'équipe qui lance en dernier à la première manche (0 = la lanceuse) */
    constructor(lv, hammer) {
      this.lv = lv; this.ends = lv.ends; this.end = 1; this.maxExtra = lv.maxExtra == null ? 2 : lv.maxExtra;
      this.score = [0, 0]; this.card = [[], []];
      this.hammer = hammer == null ? 0 : hammer;
      this.over = false; this.winner = -1; this.endRes = null; this.history = [];
      this._begin();
    }
    _begin() {
      const per = this.lv.stones, first = 1 - this.hammer;
      this.sim = new Sim(this.lv);
      this.order = [];
      for (let i = 0; i < per * 2; i++) this.order.push(i % 2 === 0 ? first : this.hammer);
      this.thrown = 0; this.sliding = false; this.slideT = 0; this.last = null; this.endRes = null; this._takes = null;
    }
    /** l'équipe qui lance la prochaine pierre (−1 : la manche est finie) */
    get next() { return this.thrown < this.order.length ? this.order[this.thrown] : -1; }
    get left() { return this.order.length - this.thrown; }
    get extra() { return this.end > this.ends; }
    get margin() { return this.score[0] - this.score[1]; }
    /** toutes les pierres de la manche sont lancées et arrêtées */
    get endDone() { return !this.sliding && this.thrown >= this.order.length; }
    /** les pierres qu'il reste à lancer à l'équipe dans cette manche */
    leftOf(team) { let n = 0; for (let i = this.thrown; i < this.order.length; i++) if (this.order[i] === team) n++; return n; }
    /** lance la pierre suivante (de l'équipe dont c'est le tour) ; angle (rad), sStop = portée voulue (m, sans brossage) */
    throwStone(angle, sStop) {
      const team = this.next;
      if (team < 0 || this.sliding || this.over) return null;
      this.thrown++; this.sliding = true; this.slideT = 0; this.last = null;
      this._takes = { own: 0, opp: 0 };
      return this.sim.launch(angle, sStop, team);
    }
    setBrush(l, r) { this.sim.setBrush(l, r); }
    /** avance de dt ; quand tout est arrêté, la pierre est jugée (this.last) et on renvoie un évènement { t: 'done' } en plus des autres */
    advance(dt) {
      const ev = this.sim.advance(dt);
      if (!this.sliding) return ev;
      const act = this.sim.active;
      for (const e of ev) if (e.t === 'takeout') { if (e.stone.team === act.team) this._takes.own++; else this._takes.opp++; }
      this.slideT += dt;
      if (!this.sim.moving() || this.slideT > CFG.maxSlide) {
        if (this.sim.moving()) for (const s of this.sim.stones) { s.vx = s.vy = 0; s.moving = false; }
        for (const e of this.sim.settle()) ev.push(e);
        const out = act.out;
        this.last = { stone: act, team: act.team, out, ring: out ? -1 : ringAt(act.x, act.y), house: inHouse(act), takes: this._takes, lead: endScore(this.sim.stones), n: this.thrown };
        this.history.push(this.last);
        this.sliding = false;
        ev.push({ t: 'done', last: this.last });
      }
      return ev;
    }
    /** où en est la manche si elle s'arrêtait là : { team, pts, ids } */
    standing() { return endScore(this.sim.stones); }
    /** compte la manche (une seule fois, quand elle est finie) : les points, le marteau, et la fin de la partie */
    closeEnd() {
      const es = endScore(this.sim.stones);
      for (let t = 0; t < 2; t++) { const p = es.team === t ? es.pts : 0; this.card[t].push(p); this.score[t] += p; }
      if (es.team >= 0) this.hammer = 1 - es.team;
      this.endRes = { end: this.end, team: es.team, pts: es.pts, ids: es.ids };
      if (this.end >= this.ends) {
        if (this.score[0] !== this.score[1]) { this.over = true; this.winner = this.score[0] > this.score[1] ? 0 : 1; }
        else if (this.end >= this.ends + this.maxExtra) { this.over = true; this.winner = -1; }
      }
      return this.endRes;
    }
    /** la manche suivante : la glace est vidée, l'ordre de lancer change selon le marteau */
    nextEnd() { if (this.over) return; this.end++; this._begin(); }
  }

  /* ---------- les trois adversaires ----------
     skill (lu par ai.js) : aimSd = l'erreur de cap (degrés), reachSd = l'erreur de portée (m), mistake = la part des tirs où il prend l'un des meilleurs tirs au lieu du meilleur,
     topK = combien de tirs il hésite entre, robust = combien d'essais il fait pour chaque tir pour choisir celui qui pardonne le plus (1 = il ne tient pas compte de ses erreurs),
     hits = la part des tirs de chasse qu'il envisage, brush = sa qualité de brosseur (0 : il ne brosse pas, 1 : il brosse au mieux), blunder = la part des tirs complètement ratés. */
  const RIVALS = {
    yannig: { id: 'yannig', name: 'Yannig', title: 'le mousse', skill: { aimSd: 2.2, reachSd: 1.3, mistake: 0.5, topK: 5, robust: 1, hits: 0.25, brush: 0, blunder: 0.15 } },
    surcouf: { id: 'surcouf', name: 'Surcouf', title: 'le corsaire', skill: { aimSd: 1.0, reachSd: 0.57, mistake: 0.18, topK: 3, robust: 1, hits: 0.85, brush: 0.5, blunder: 0.05 } },
    merlin: { id: 'merlin', name: 'Merlin', title: 'l’enchanteur', skill: { aimSd: 0.5, reachSd: 0.3, mistake: 0.06, topK: 2, robust: 4, hits: 1, brush: 0.8, blunder: 0.015 } },
  };
  /** le même adversaire au tour suivant : plus précis, plus malin, de meilleurs brosseurs */
  function sharper(r, lap) {
    if (!lap) return r;
    const k = Math.pow(0.8, lap), sk = r.skill;
    return Object.assign({}, r, { skill: Object.assign({}, sk, { aimSd: sk.aimSd * k, reachSd: sk.reachSd * k, mistake: sk.mistake * 0.6, blunder: sk.blunder * 0.6, brush: Math.min(1, sk.brush + 0.15 * lap), robust: Math.max(sk.robust, 3), hits: 1 }) });
  }

  /* ---------- les trois lieux : une coiffe, une patinoire, un adversaire ----------
     « ends » : le nombre de manches ; « stones » : les pierres de chaque équipe dans une manche ; « rival » : l'adversaire.
     La glace penche : « curl » est la courbure naturelle (m⁻¹, positive = vers la droite), toujours visible sur la trajectoire prévue.
     « sway » = amplitude de la visée due au souffle (degrés), « breathT » = durée d'un souffle (s), « gaugeT » = durée d'un aller-retour de la jauge (s).
     On gagne la coiffe en gagnant la partie ; « stars » = l'avance (en points) qu'il faut pour la deuxième et la troisième étoile.
     Réglé avec tools/simulate-curling.js (trois joueurs virtuels : un expert, un joueur moyen, un débutant). */
  const places = [
    { id: 'g5d_bronze', name: 'Bronze', place: 'Cancale', tier: 'bronze', scene: 'cancale', round: 1, ends: 3, stones: 3, stars: [3, 6], sway: 3.0, breathT: 3.9, gaugeT: 1.9, curl: 0, rival: RIVALS.yannig,
      blurb: 'Yannig, le mousse, débute au curling : ses brosseurs ne savent même pas brosser. De quoi s’échauffer sur la glace du port.' },
    { id: 'g5d_silver', name: 'Argent', place: 'Saint-Malo', tier: 'silver', scene: 'stmalo', round: 2, ends: 3, stones: 4, stars: [2, 3], sway: 4.8, breathT: 3.2, gaugeT: 1.7, curl: 1 / 130, rival: RIVALS.surcouf,
      blurb: 'Surcouf, le corsaire, vise juste. La glace des remparts penche à droite.' },
    { id: 'g5d_gold', name: 'Or', place: 'Mont-Saint-Michel', tier: 'gold', scene: 'mont', round: 3, ends: 4, stones: 4, stars: [2, 3], sway: 6.0, breathT: 2.7, gaugeT: 1.5, curl: -1 / 110, rival: RIVALS.merlin,
      blurb: 'Merlin l’enchanteur ne rate presque rien. La glace penche à gauche.' },
  ];
  /** le deuxième tour (et les suivants) : le souffle s'agite, la jauge s'accélère, l'adversaire s'affûte ; les avances qui donnent des étoiles restent celles du premier tour */
  const LAP2 = [
    { sway: 4.5, gaugeT: 1.65, breathT: 3.2, stones: 4 },
    { sway: 5.6, gaugeT: 1.5, breathT: 2.8, stones: 4 },
    { sway: 6.8, gaugeT: 1.4, breathT: 2.5, stones: 4, ends: 4 },
  ];
  /** la partie n : 1, 2, 3, puis on refait le tour (4, 5, 6…) en plus dur */
  function round(n) {
    const idx = (n - 1) % places.length, lap = Math.floor((n - 1) / places.length), base = places[idx];
    return Object.assign({}, base, lap ? LAP2[idx] : null, { round: n, lap, idx, endless: false, rival: sharper(base.rival, lap) });
  }
  /** les étoiles d'une partie gagnée : une pour la victoire, deux et trois pour une avance d'au moins lv.stars[0] puis lv.stars[1] points */
  const starsFor = (margin, lv) => (margin >= lv.stars[1] ? 3 : margin >= lv.stars[0] ? 2 : margin >= 1 ? 1 : 0);

  Object.assign(C, { G, RINGS, CFG, DEG, TEE, ringAt, inHouse, endScore, breathU, lungs, swayAt, gaugeAt, reachOf, gaugeOf, pathPoint, previewPath, Sim, Match, RIVALS, sharper, places, LAP2, round, starsFor });
})();
