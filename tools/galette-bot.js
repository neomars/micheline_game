/* Robot de test pour Galett'Breizh (injecté dans la page par tools/simulate-galette.js) : il parcourt les tranches en marchant dessus,
   en prenant à chaque fois la galette la plus proche, et lance du poivre quand un ennemi est devant lui.
   Il ne fuit pas les ennemis : son taux de réussite est donc un plancher pour un joueur attentif (mais un niveau qu'il ne finit jamais
   sans ennemis est cassé).
   window.G2Bot(gg, opts) -> { step(dt) } ; opts : { pepper:true (utilise le poivre) } */
(function () {
  const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  window.G2Bot = function (gg, opts) {
    opts = opts || {};
    const lv = () => gg.lv;
    const PW = MG.galette.PW;
    const bot = { goal: null, dm: null, dkey: -1, sweep: null, log: [], stuck: 0, lastPos: null, lastMove: 0 };

    function heroNode() { return gg._heroNode(); }

    // carte des distances depuis un nœud (symétrique : le graphe n'est pas orienté)
    function distFrom(f, c) { const d = new Float64Array(lv().nF * lv().cols); lv().dist(f, c, d); return d; }

    function topItem(st) {
      for (let f = 0; f < st.slots.length; f++) { const it = st.slots[f]; if (it && it.state === 'rest') return it; }
      return null;
    }

    function pickGoal() {
      const L = lv(), hn = heroNode();
      const dh = distFrom(hn.f, hn.c);
      let best = null, bd = Infinity;
      for (const st of gg.stacks) {
        if (st.done) continue;
        const it = topItem(st);
        if (!it) continue;
        // si une tranche de cette pile est encore en train de tomber, on attend
        if (gg.falling.some((x) => x.stack === st)) continue;
        // deux accès possibles : à gauche ou à droite de la pile, à l'étage de la tranche
        const seg = L.seg(it.f, st.x0 + PW / 2);
        if (!seg) continue;
        const cands = [
          { c: Math.round(Math.max(seg.x0, st.x0 - 1)), dir: RIGHT, to: Math.min(seg.x1, st.x0 + PW + 0.35) },
          { c: Math.round(Math.min(seg.x1, st.x0 + PW + 1)), dir: LEFT, to: Math.max(seg.x0, st.x0 - 0.35) },
        ];
        for (const k of cands) {
          const d = dh[it.f * L.cols + k.c];
          if (!isFinite(d)) continue;
          if (d < bd) { bd = d; best = { st, it, f: it.f, c: k.c, dir: k.dir, to: k.to }; }
        }
      }
      return best;
    }

    function set(dir) { if (opts.set) { opts.set(dir); return; } gg.releaseKeys(); if (dir >= 0) gg.setKey(dir, true); }

    bot.step = function (dt) {
      const L = lv(), h = gg.hero;
      if (gg.mode !== 'play') { set(-1); bot.goal = null; bot.sweep = null; return; }
      // poivre : un ennemi dans la zone devant Micheline
      if (opts.pepper && h.throwT <= 0 && gg.peppers > 0) {
        let x0, x1, y0, y1; const R = MG.galette.CFG.range;
        if (h.mode === 'floor') { if (h.aim === LEFT) { x0 = h.x - R; x1 = h.x + 0.2; } else { x0 = h.x - 0.2; x1 = h.x + R; } y0 = h.y - 1.4; y1 = h.y + 0.1; }
        else { x0 = h.x - 0.6; x1 = h.x + 0.6; if (h.aim === UP) { y0 = h.y - R - 0.4; y1 = h.y - 0.4; } else { y0 = h.y - 0.3; y1 = h.y + R; } }
        for (const e of gg.enemies) {
          if (e.dead || e.stun > 0 || e.enter > 0) continue;
          const p = gg._epos(e), cy = p.y - 0.5;
          if (p.x >= x0 + 0.4 && p.x <= x1 - 0.2 && cy >= y0 && cy <= y1 && Math.abs(p.x - h.x) < R * 0.75) { if (opts.firePepper) opts.firePepper(); else gg.pepper(); break; }
        }
      }
      if (h.throwT > 0) { set(-1); return; }

      // balayage en cours : on traverse la pile
      if (bot.sweep) {
        const sw = bot.sweep;
        if (h.mode !== 'floor' || h.f !== sw.f) { bot.sweep = null; }
        else {
          const done = sw.dir === RIGHT ? h.x >= sw.to - 1e-6 : h.x <= sw.to + 1e-6;
          const atEdge = sw.dir === RIGHT ? h.x >= L.seg(h.f, h.x).x1 - 1e-6 : h.x <= L.seg(h.f, h.x).x0 + 1e-6;
          if (done || atEdge) { bot.sweep = null; bot.goal = null; set(-1); return; }
          set(sw.dir); return;
        }
      }
      if (!bot.goal) { bot.goal = pickGoal(); bot.dkey = -1; if (!bot.goal) { set(-1); return; } }
      const g = bot.goal;
      // la tranche a déjà bougé ?
      if (g.it.state !== 'rest' || gg.stacks[g.st.i] !== g.st) { bot.goal = null; set(-1); return; }
      const top = topItem(g.st);
      if (top !== g.it) { bot.goal = null; set(-1); return; }
      const hn = heroNode();
      if (bot.dkey !== g.f * L.cols + g.c) { bot.dkey = g.f * L.cols + g.c; bot.dm = distFrom(g.f, g.c); }
      // arrivé au point d'approche ?
      if (h.mode === 'floor' && h.f === g.f && Math.abs(h.x - g.c) < 0.06) { bot.sweep = { f: g.f, dir: g.dir, to: g.to }; set(g.dir); return; }
      if (h.mode === 'floor' && h.f === g.f) {
        // même étage : on marche vers le point d'approche si le tronçon le permet
        const seg = L.seg(h.f, h.x), sg = L.seg(g.f, g.c);
        if (seg === sg || (seg && sg && seg.x0 === sg.x0 && seg.x1 === sg.x1)) {
          const dx = g.c - h.x;
          if (Math.abs(dx) <= CFG_STEP() ) { h.x = g.c; set(-1); }
          else set(dx > 0 ? RIGHT : LEFT);
          return;
        }
      }
      if (h.mode === 'ladder') {
        const lad = h.lad;
        // on continue vers l'extrémité qui rapproche du but
        const topN = { f: lad.f, c: lad.c }, botN = { f: lad.f + 1, c: lad.c };
        const dt_ = bot.dm[topN.f * L.cols + topN.c], db_ = bot.dm[botN.f * L.cols + botN.c];
        set(dt_ <= db_ ? UP : DOWN); return;
      }
      // sur un plancher : on prend le voisin qui rapproche le plus
      let best = null, bd = Infinity;
      for (const n of L.nbrs(hn.f, hn.c)) { const d = bot.dm[n.f * L.cols + n.c]; if (d < bd) { bd = d; best = n; } }
      const dhere = bot.dm[hn.f * L.cols + hn.c];
      if (!best || bd >= dhere) { // rien ne rapproche : on est au but (ou coincé)
        set(-1); bot.stuck++; return;
      }
      if (best.vert) { set(best.f < hn.f ? UP : DOWN); return; }
      set(best.c > h.x ? RIGHT : LEFT);
    };

    function CFG_STEP() { return MG.galette.CFG.heroSpeed / 60 * 1.2; }
    return bot;
  };
})();
