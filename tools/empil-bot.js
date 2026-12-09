/* Robot de test pour Empil'Breizh (injecté dans la page par tools/simulate-empil.js et par les tests) : il choisit où ranger chaque caisse,
   puis la déplace comme un joueur, avec les mêmes commandes que la télécommande (flèches gauche/droite, haut pour tourner, OK pour lâcher).
   Le choix se fait sur la hauteur du tas, les trous, les creux et les lignes faites (poids de la littérature), en regardant aussi la caisse suivante.
   Un « joueur » est réglé par : tempo (secondes entre deux touches), erreur (probabilité de viser une place moyenne au lieu de la meilleure),
   et regard (1 = il tient compte de la caisse suivante, 0 = non).
   window.EmpilBot(game, opts) -> { step(dt) } ; opts : { tempo:0.09, erreur:0, regard:1, rand:Math.random, io:{ press(dir), release(dir), drop(), rotate(dir) } }
   Sans `io`, le robot appelle le moteur directement (setKey / rotate / pepper). */
(function () {
  'use strict';
  const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  const W = { height: -0.510066, lines: 0.760666, holes: -0.35663, bump: -0.184483 };

  window.EmpilBot = function (gg, opts) {
    opts = opts || {};
    const E = MG.empil, COLS = E.COLS, ROWS = E.ROWS;
    const tempo = opts.tempo != null ? opts.tempo : 0.09, erreur = opts.erreur || 0, regard = opts.regard != null ? opts.regard : 1;
    const rand = opts.rand || Math.random;
    const io = opts.io || {
      press(d) { gg.setKey(d, true, false); }, release(d) { gg.setKey(d, false); },
      drop() { gg.pepper(); }, rotate(dir) { gg.rotate(dir); },
    };

    /** les colonnes (0 à COLS − 1) de chaque pièce posée : hauteur de pile par colonne, trous, creux */
    function metrics(b) {
      const h = new Array(COLS).fill(0);
      let holes = 0;
      for (let x = 0; x < COLS; x++) {
        let seen = false;
        for (let y = -E.HID; y < ROWS; y++) {
          if (b.get(x, y)) { if (!seen) { seen = true; h[x] = ROWS - y; } }
          else if (seen) holes++;
        }
      }
      let agg = 0, bump = 0;
      for (let x = 0; x < COLS; x++) { agg += h[x]; if (x) bump += Math.abs(h[x] - h[x - 1]); }
      return { agg, holes, bump };
    }
    /** toutes les places où la pièce peut se poser : { rot, bx, by, score } (bx, by = coin haut-gauche de la boîte) */
    function placements(b, type, startX, startY) {
      const out = [], rots = type === 'O' ? [0] : type === 'I' || type === 'S' || type === 'Z' ? [0, 1] : [0, 1, 2, 3];
      for (const rot of rots) {
        for (let bx = -2; bx < COLS; bx++) {
          if (!b.fits(type, rot, bx, startY) && !b.fits(type, rot, bx, startY - 1)) continue;
          let y0 = b.fits(type, rot, bx, startY) ? startY : startY - 1;
          const by = b.dropY(type, rot, bx, y0);
          // on peut y aller ? (glissement à hauteur de départ, de x = startX jusqu'à bx)
          let reach = true;
          const step = bx >= startX ? 1 : -1;
          for (let x = startX; x !== bx; x += step) if (!b.fits(type, rot, x + step, y0) && !b.fits(type, rot, x + step, startY)) { reach = false; break; }
          if (!reach) continue;
          out.push({ rot, bx, by });
        }
      }
      return out;
    }
    function score(b0, type, p, lookNext) {
      const b = b0.copy();
      b.lock(type, p.rot, p.bx, p.by);
      const rows = b.fullRows();
      b.removeRows(rows);
      const m = metrics(b);
      let s = W.height * m.agg + W.lines * rows.length + W.holes * m.holes + W.bump * m.bump;
      if (rows.length === 4) s += 1.2;
      if (lookNext) {
        let best = -Infinity;
        for (const q of placements(b, lookNext, 3, 0)) { const v = score(b, lookNext, q, null); if (v > best) best = v; }
        if (best > -Infinity) s += best * 0.7;
      }
      return s;
    }

    const bot = { piece: null, plan: null, queue: [], wait: 0, lastType: '', pieces: 0, mistakes: 0, log: [] };

    function choose(cur) {
      const b = gg.board, next = regard ? gg.queue[0] : null;
      const list = placements(b, cur.type, cur.x, cur.y);
      if (!list.length) return null;
      for (const p of list) p.score = score(b, cur.type, p, next);
      list.sort((a, c) => c.score - a.score);
      if (erreur > 0 && rand() < erreur && list.length > 3) { bot.mistakes++; return list[1 + Math.floor(rand() * Math.min(5, list.length - 1))]; }
      return list[0];
    }

    /** une pièce vient d'apparaître : on prépare les touches (tourner d'abord, puis glisser, puis lâcher) */
    function plan(cur) {
      const p = choose(cur);
      bot.plan = p; bot.queue = [];
      if (!p) { bot.queue.push({ k: 'drop' }); return; }
      const rots = p.rot;
      if (rots === 3) bot.queue.push({ k: 'rot', dir: -1 }); else for (let i = 0; i < rots; i++) bot.queue.push({ k: 'rot', dir: 1 });
      bot.queue.push({ k: 'slide' });
      bot.queue.push({ k: 'drop' });
    }

    bot.step = function (dt) {
      if (gg.mode !== 'play' || gg.paused) { bot.piece = null; return; }
      const cur = gg.cur;
      if (!cur) { bot.piece = null; return; }
      if (bot.piece !== cur) { bot.piece = cur; bot.pieces++; plan(cur); bot.wait = tempo * 0.8; }
      bot.wait -= dt;
      if (bot.wait > 0) return;
      const a = bot.queue[0];
      if (!a) return;
      if (a.k === 'rot') {
        bot.queue.shift();
        if (a.dir > 0) { io.press(UP); io.release(UP); } else io.rotate(-1);
        bot.wait = tempo;
      } else if (a.k === 'slide') {
        const dx = bot.plan.bx - cur.x;
        if (dx === 0) { bot.queue.shift(); return; }
        const d = dx > 0 ? RIGHT : LEFT, x0 = cur.x;
        io.press(d); io.release(d);
        if (gg.cur === cur && cur.x === x0) bot.queue = [{ k: 'drop' }];      // bloquée (un mur ou le tas) : on lâche là
        bot.wait = tempo * 0.6;
      } else if (a.k === 'drop') {
        bot.queue.shift();
        io.drop();
        bot.wait = tempo;
      }
    };
    return bot;
  };
})();
