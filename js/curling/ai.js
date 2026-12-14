/* Micheline — jeu 5 « Curl'Breizh » : l'adversaire. Du calcul pur, comme levels.js (ni dessin, ni horloge, le hasard est donné par l'appelant).
   À son tour, l'adversaire regarde la glace, essaie des dizaines de tirs sur une copie (placer une pierre près du bouton, une garde, chasser une pierre de la lanceuse),
   garde celui qui vaut le plus, puis le joue avec les erreurs de son niveau : un cap et une portée qui ne sont jamais tout à fait ceux qu'il voulait.
   Pendant la glisse, ses brosseurs regardent où la pierre va s'arrêter et rattrapent ce qu'ils peuvent.
   Le travail est découpé (Thinker.step) pour que le jeu continue d'afficher des images pendant qu'il réfléchit, même sur un petit processeur de télé. */
(function () {
  'use strict';
  const MG = window.MG;
  const C = MG.curling;
  const { G, CFG, DEG, TEE } = C;
  const A = (C.ai = {});
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const gauss = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const now = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const FAST = 1 / 60;                                                  // les essais se font avec une physique un peu plus grossière : deux fois moins de calcul

  /* ---------- la géométrie d'un tir ---------- */
  /** le cap et la portée pour que la pierre, sans brossage, passe par le point (px, py) : l'arc est un morceau de cercle */
  A.solveDraw = function (px, py, kappa) {
    const dx = px, dy = py - G.rel, L = Math.hypot(dx, dy), phi = Math.atan2(dx, dy);
    if (Math.abs(kappa) < 1e-7) return { a: phi, s: L };
    const arg = kappa * L / 2;
    if (Math.abs(arg) >= 1) return null;
    const s = 2 * Math.asin(arg) / kappa;
    return { a: phi - kappa * s / 2, s };
  };

  /* ---------- ce que vaut une glace pour une équipe ----------
     Les points de la manche si elle s'arrêtait là (quatre fois), l'avantage de la pierre la plus proche du bouton, et le nombre de pierres dans la maison. */
  A.valueOf = function (sim, team) {
    const es = C.endScore(sim.stones);
    let v = es.team < 0 ? 0 : es.team === team ? 4 * es.pts : -4 * es.pts;
    let mine = 0, theirs = 0, nm = 0, nt = 0;
    for (const s of sim.stones) {
      if (s.out) continue;
      const d = Math.hypot(s.x, s.y - TEE), pull = d < 2.4 ? 2.4 - d : 0;
      if (s.team === team) { if (pull > mine) mine = pull; if (C.inHouse(s)) nm++; }
      else { if (pull > theirs) theirs = pull; if (C.inHouse(s)) nt++; }
    }
    return v + 1.4 * (mine - theirs) + 0.4 * (nm - nt);
  };

  /** la glace après un tir (cap a, portée s) de l'équipe team, sans brossage, quand tout est arrêté */
  A.trial = function (sim, a, s, team) {
    const c = sim.clone();
    c.h = FAST;
    c.launch(a, s, team);
    let n = 0;
    while (c.moving() && n++ < 1500) c.advance(1 / 30);
    c.settle();
    return c;
  };

  /* ---------- les tirs envisagés ---------- */
  /** { x, y, a, s, kind } : où l'on veut passer ou s'arrêter, le cap et la portée qu'il faut pour cela ; kind : 'draw' (placer), 'guard' (garde devant la maison), 'hit' (chasser) */
  A.candidates = function (sim, lv, team, sk, rng) {
    const kap = lv.curl || 0, out = [];
    const push = (x, y, kind, extra) => {
      const d = A.solveDraw(x, y, kap);
      if (!d) return;
      const s = Math.min(CFG.sMax, d.s + (extra || 0));
      if (Math.abs(d.a) > CFG.aimMax || s < CFG.sMin) return;
      out.push({ x, y, a: d.a, s, kind });
    };
    push(0, TEE, 'draw');
    for (const r of [0.5, 1.0, 1.5]) {
      const n = Math.round(r * 10) + 2;
      for (let i = 0; i < n; i++) { const th = (i / n) * 2 * Math.PI; push(r * Math.sin(th), TEE + r * Math.cos(th), 'draw'); }
    }
    for (const x of [-0.7, 0, 0.7]) push(x, TEE - 3.3, 'guard');
    for (const st of sim.stones) {
      if (st.out || st.team === team || !(rng() < sk.hits)) continue;
      for (const off of [-0.25, 0, 0.25]) for (const extra of [1.0, 3.5]) push(st.x + off, st.y, 'hit', extra);
    }
    return out;
  };

  /* ---------- réfléchir ----------
     Quatre étapes : 1) chaque tir est essayé tel quel ; 2) pour les meilleurs, un adversaire soigneux essaie aussi de petits écarts (il se sait imprécis) et garde celui qui pardonne le plus ;
     3) un adversaire brouillon hésite entre les meilleurs tirs. step(ms) travaille au plus ms millisecondes puis rend la main ; done devient vrai quand plan est prêt. */
  const WOBBLE = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1]];
  class Thinker {
    constructor(sim, lv, team, sk, rng) {
      this.sim = sim; this.lv = lv; this.team = team; this.sk = sk; this.rng = rng;
      this.list = A.candidates(sim, lv, team, sk, rng);
      this.i = 0; this.stage = 0; this.done = false; this.plan = null; this.evals = 0;
      this.top = null; this.queue = null;
    }
    step(ms) {
      const t0 = now();
      while (!this.done) {
        this._work();
        if (now() - t0 >= ms) break;
      }
      return this.done;
    }
    _work() {
      this.evals++;
      if (this.stage === 0) {
        const c = this.list[this.i++];
        if (!c) { this._rank(); return; }
        c.v = c.mean = A.valueOf(A.trial(this.sim, c.a, c.s, this.team), this.team);
      } else if (this.stage === 1) {
        const q = this.queue[this.i++];
        if (!q) { this._finish(); return; }
        const sk = this.sk, c = q.c, o = q.o;
        const v = A.valueOf(A.trial(this.sim, c.a + o[0] * sk.aimSd * DEG, clamp(c.s + o[1] * sk.reachSd, CFG.sMin, CFG.sMax), this.team), this.team);
        c.sum += v; c.n++; c.mean = c.sum / c.n;
      }
    }
    _rank() {
      const sk = this.sk;
      this.list.sort((p, q) => q.v - p.v);
      if (!this.list.length) { this.plan = { x: 0, y: TEE, a: 0, s: C.reachOf(0.7), kind: 'draw', v: 0 }; this.done = true; return; }
      if (sk.robust > 1) {
        this.top = this.list.slice(0, 8);
        this.queue = [];
        for (const c of this.top) { c.sum = c.v; c.n = 1; for (let k = 0; k < Math.min(sk.robust - 1, WOBBLE.length); k++) this.queue.push({ c, o: WOBBLE[k] }); }
        this.stage = 1; this.i = 0;
      } else this._finish();
    }
    _finish() {
      const sk = this.sk, pool = (this.top || this.list).slice().sort((p, q) => q.mean - p.mean);
      let pick = pool[0];
      if (this.rng() < sk.mistake) pick = pool[Math.floor(this.rng() * Math.min(sk.topK, pool.length))];
      this.plan = pick;
      this.done = true;
    }
  }
  A.Thinker = Thinker;
  /** réfléchir d'un trait (pour les tests et les robots) */
  A.choose = function (sim, lv, team, sk, rng) {
    const th = new Thinker(sim, lv, team, sk, rng);
    while (!th.done) th.step(1e9);
    return th.plan;
  };

  /* ---------- jouer le tir : les erreurs de son niveau ---------- */
  /** le cap, la portée et la position de la jauge (0..1) qu'aura vraiment la pierre */
  A.execute = function (plan, sk, rng) {
    let a = plan.a + gauss(rng) * sk.aimSd * DEG, s = plan.s + gauss(rng) * sk.reachSd;
    if (rng() < sk.blunder) { s += (rng() < 0.5 ? -1 : 1) * (1.2 + 1.6 * rng()); a += gauss(rng) * 3 * DEG; }
    a = clamp(a, -CFG.aimMax * 1.5, CFG.aimMax * 1.5);
    s = clamp(s, CFG.sMin, CFG.sMax);
    return { a, s, g: C.gaugeOf(s) };
  };

  /* ---------- brosser ----------
     Toutes les `dec` secondes les brosseurs regardent où la pierre va s'arrêter selon qu'ils brossent à gauche, à droite, des deux côtés ou pas du tout (ils « simulent » : ici sur une copie de la glace)
     et donnent l'ordre qui vaut le plus ; l'ordre ne part qu'après leur temps de réaction (`delay`) et dure `hold`. */
  const ACTS = [{ l: 0, r: 0 }, { l: 1, r: 0 }, { l: 0, r: 1 }, { l: 1, r: 1 }];
  /** les ordres en cours à l'instant tt */
  function keysAt(sched, tt) {
    let l = 0, r = 0;
    for (const p of sched) if (tt >= p.at && tt < p.until) { l = p.l; r = p.r; }
    return { l, r };
  }
  /** de la qualité d'un brosseur (0 : il ne brosse pas … 1 : il brosse au mieux) à ses réflexes */
  A.brushParams = function (b) {
    b = clamp(b, 0, 1);
    return { on: b > 0.05, dec: 0.46 - 0.34 * b, delay: 0.45 - 0.31 * b, hold: 0.55 - 0.25 * b, gain: 0.7 - 0.55 * b };
  };
  class Sweeper {
    /** plan : le tir visé ({ x, y, kind }) ; team : l'équipe qui lance ; prm : A.brushParams(…) ou { on, dec, delay, hold, gain } */
    constructor(plan, team, prm, rng) {
      this.plan = plan; this.team = team; this.p = prm;
      this.t = 0; this.next = prm.dec * (0.5 + rng()); this.sched = [];
    }
    /** avance de dt ; renvoie { l, r } : les ordres à donner aux brosseurs à cet instant (sim : la vraie glace, pendant la glisse) */
    update(sim, dt) {
      this.t += dt;
      const p = this.p;
      if (p.on && this.t >= this.next) {
        const st = sim.active;
        if (st && !st.out && st.moving) {
          const act = this._choose(sim);
          this.sched.push({ at: this.t + p.delay, until: this.t + p.delay + p.hold, l: act.l, r: act.r });
          if (this.sched.length > 12) this.sched.shift();
        }
        this.next += p.dec;
      }
      return keysAt(this.sched, this.t);
    }
    /** ce que vaut la glace une fois la pierre arrêtée, si on ajoute l'ordre act aux ordres déjà donnés */
    _predict(sim, act) {
      const c = sim.clone(), p = this.p, h = 1 / 30;
      c.h = FAST;
      let t = 0;
      while (t < p.delay && c.moving()) { const k = keysAt(this.sched, this.t + t); c.setBrush(k.l, k.r); c.advance(h); t += h; }
      c.setBrush(act.l, act.r);
      t = 0;
      while (t < p.hold && c.moving()) { c.advance(h); t += h; }
      c.setBrush(0, 0);
      let n = 0;
      while (c.moving() && n++ < 1500) c.advance(h);
      const st = c.active;
      c.settle();
      return { x: st.x, y: st.y, out: !!st.out, v: A.valueOf(c, this.team) };
    }
    _choose(sim) {
      const plan = this.plan, place = plan.kind !== 'hit';
      const cost = (q, a) => -q.v + (place ? 1.2 * (q.out ? 6 : Math.hypot(q.x - plan.x, q.y - plan.y)) : 0) + 0.05 * (a.l + a.r);
      const base = this._predict(sim, ACTS[0]);
      let best = ACTS[0], bestCost = cost(base, ACTS[0]);
      const c0 = bestCost;
      for (let i = 1; i < 4; i++) { const q = this._predict(sim, ACTS[i]), cc = cost(q, ACTS[i]); if (cc < bestCost) { bestCost = cc; best = ACTS[i]; } }
      return c0 - bestCost < this.p.gain ? ACTS[0] : best;           // pas la peine de brosser pour un gain minuscule
    }
  }
  A.Sweeper = Sweeper;
})();
