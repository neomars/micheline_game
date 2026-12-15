/* Galett'Breizh (jeu 2) — l'art : ingrédients, assiettes, planchers, échelles, personnages, objets.
   Tout est dessiné en « unités de grille » (1 unité = la largeur d'une colonne du niveau, y vers le bas), au feutre épais comme le reste du jeu,
   puis mis en cache dans des sprites à la taille de l'écran (T.build). L'ancre d'un dessin est le milieu de sa base. */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                   // les textes viennent de js/lang/<langue>/galette.js
  const D = MG.draw, U = MG.util, TAU = U.TAU, INK = D.INK;
  const G = (MG.galette = MG.galette || {});
  const T = (G.art = { u: 0, dpr: 1, sprites: {} });
  const PW = 3;                       // largeur d'une tranche (cases)

  /* ---------- petits outils (le trait d'encre est exprimé en unités de grille) ---------- */
  const ink = (ctx, w) => { ctx.lineWidth = w || 0.05; ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); };
  const fillInk = (ctx, fill, w) => { if (fill) { ctx.fillStyle = fill; ctx.fill(); } ink(ctx, w); };
  const lin = (ctx, y0, y1, c0, c1, c2) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, c0); if (c2) { g.addColorStop(0.5, c1); g.addColorStop(1, c2); } else g.addColorStop(1, c1);
    return g;
  };
  const rrect = (ctx, x, y, w, h, r) => D.roundRect(ctx, x, y, w, h, r);
  const ell = (ctx, x, y, rx, ry, rot) => D.ellipse(ctx, x, y, rx, ry, rot);
  const stroked = (ctx, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); };

  /* ======================================================================
     Palettes des trois lieux (planchers et échelles)
     ====================================================================== */
  T.THEMES = {
    cancale: { top: '#e7b571', top2: '#c78a47', front: '#9a6532', front2: '#6e4320', seam: 'rgba(70,38,12,.5)', rail: '#d9a458', rail2: '#a8702f', rung: '#ecc489', veil: 'rgba(16,36,86,.30)', name: tr('galette.theme.cancale') },
    stmalo: { top: '#d6dce6', top2: '#a9b3c3', front: '#7c889b', front2: '#555f72', seam: 'rgba(40,52,80,.5)', rail: '#c8a06a', rail2: '#8d6a3a', rung: '#e4c590', veil: 'rgba(14,30,72,.32)', name: tr('galette.theme.stmalo') },
    mont: { top: '#f1dea6', top2: '#cdb06d', front: '#a58648', front2: '#745a2a', seam: 'rgba(84,60,20,.5)', rail: '#d7b06a', rail2: '#9c7434', rung: '#efd196', veil: 'rgba(20,24,70,.34)', name: tr('galette.theme.mont') },
  };

  /* ======================================================================
     Ingrédients : une tranche de PW cases de large, de th cases d'épaisseur ; origine = milieu du bas, la tranche monte (y < 0)
     ====================================================================== */
  const ING_COLORS = {
    galette: ['#e9b868', '#bf8638', '#8f5c22'],
    galette_haut: ['#f3c97c', '#d29a45', '#9c6a2c'],
    jambon: ['#ffc2c2', '#f79aa3', '#d86c7c'],
    oeuf: ['#ffffff', '#fdf6e4', '#e6d9bc'],
    fromage: ['#ffe27a', '#ffcf3a', '#e5a416'],
  };

  function slabPath(ctx, w, th, r) { rrect(ctx, -w, -th, 2 * w, th, r); }

  const drawIng = {
    galette(ctx, th) {
      const w = PW / 2 + 0.08, C = ING_COLORS.galette;
      slabPath(ctx, w, th, th * 0.5);
      fillInk(ctx, lin(ctx, -th, 0, C[0], C[1], C[2]), 0.055);
      // dentelle de la crêpe : petits trous sombres et reflets
      const rnd = U.rng(11);
      ctx.save();
      slabPath(ctx, w, th, th * 0.5); ctx.clip();
      for (let i = 0; i < 46; i++) {
        const x = -w + 0.1 + rnd() * (2 * w - 0.2), y = -th * (0.25 + rnd() * 0.55);
        ell(ctx, x, y, 0.03 + rnd() * 0.05, 0.02 + rnd() * 0.025, rnd() * 0.6);
        ctx.fillStyle = rnd() < 0.62 ? 'rgba(96,54,16,.55)' : 'rgba(255,238,190,.75)'; ctx.fill();
      }
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(-w + th * 0.5, -th * 0.84); ctx.lineTo(w - th * 0.5, -th * 0.84); stroked(ctx, 'rgba(255,246,214,.7)', 0.04);
    },
    galette_haut(ctx, th) {
      const w = PW / 2 + 0.08, C = ING_COLORS.galette_haut;
      slabPath(ctx, w, th, th * 0.5);
      fillInk(ctx, lin(ctx, -th, 0, C[0], C[1], C[2]), 0.055);
      // les bords repliés : une crête plus claire au milieu, deux plis
      ctx.save();
      slabPath(ctx, w, th, th * 0.5); ctx.clip();
      rrect(ctx, -w + 0.28, -th * 0.92, 2 * w - 0.56, th * 0.5, th * 0.22);
      fillInk(ctx, lin(ctx, -th, -th * 0.4, '#ffe3a0', '#e7b25c'), 0.035);
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * (w - 0.34), -th * 0.88); ctx.lineTo(sx * (w - 0.12), -th * 0.12); stroked(ctx, 'rgba(110,64,20,.55)', 0.035); }
      const rnd = U.rng(5);
      for (let i = 0; i < 18; i++) { ell(ctx, -w + 0.15 + rnd() * (2 * w - 0.3), -th * (0.1 + rnd() * 0.3), 0.04, 0.025); ctx.fillStyle = 'rgba(96,54,16,.5)'; ctx.fill(); }
      ctx.restore();
    },
    jambon(ctx, th) {
      const w = PW / 2 + 0.1, C = ING_COLORS.jambon;
      // tranche à bord ondulé
      ctx.beginPath();
      const n = 14;
      ctx.moveTo(-w, -th * 0.45);
      for (let i = 0; i <= n; i++) { const x = -w + (i / n) * 2 * w; ctx.lineTo(x, -th * 0.92 + Math.sin(i * 1.9) * th * 0.1); }
      ctx.lineTo(w, -th * 0.2);
      ctx.quadraticCurveTo(w, 0, w - th * 0.4, 0);
      ctx.lineTo(-w + th * 0.4, 0);
      ctx.quadraticCurveTo(-w, 0, -w, -th * 0.2);
      ctx.closePath();
      fillInk(ctx, lin(ctx, -th, 0, C[0], C[1], C[2]), 0.055);
      // le gras blanc le long du bord bas
      ctx.beginPath(); ctx.moveTo(-w + th * 0.45, -th * 0.2); ctx.lineTo(w - th * 0.45, -th * 0.2);
      stroked(ctx, '#fff3ee', th * 0.3);
      ctx.beginPath(); ctx.moveTo(-w + 0.3, -th * 0.64); ctx.lineTo(w - 0.5, -th * 0.64); stroked(ctx, 'rgba(255,255,255,.55)', 0.035);
    },
    oeuf(ctx, th) {
      const w = PW / 2 + 0.06, C = ING_COLORS.oeuf;
      // le blanc : nappe aux bords ondulés
      ctx.beginPath();
      const n = 10;
      ctx.moveTo(-w, -th * 0.4);
      for (let i = 0; i <= n; i++) { const x = -w + (i / n) * 2 * w; ctx.quadraticCurveTo(x - w / n * 0.5, -th * (0.75 + 0.18 * (i % 2 ? 1 : -0.3)), x, -th * 0.55); }
      ctx.lineTo(w, -th * 0.2); ctx.quadraticCurveTo(w, 0, w - th * 0.4, 0); ctx.lineTo(-w + th * 0.4, 0); ctx.quadraticCurveTo(-w, 0, -w, -th * 0.2);
      ctx.closePath();
      fillInk(ctx, lin(ctx, -th, 0, C[0], C[1], C[2]), 0.055);
      // le jaune
      ell(ctx, 0, -th * 0.78, 0.42, th * 0.55);
      fillInk(ctx, D.rad(ctx, -0.1, -th * 1.1, 0.02, 0, -th * 0.7, 0.5, [[0, '#fff6a8'], [0.45, '#ffc928'], [1, '#e69412']]), 0.05);
      D.shine(ctx, -0.14, -th * 1.1, 0.1, 0.045, -0.5, 0.85);
    },
    fromage(ctx, th) {
      const w = PW / 2 + 0.1, C = ING_COLORS.fromage;
      slabPath(ctx, w, th * 0.9, th * 0.4);
      fillInk(ctx, lin(ctx, -th, 0, C[0], C[1], C[2]), 0.05);
      // des filaments de fromage râpé, qui dépassent et retombent
      const rnd = U.rng(23);
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < 26; i++) {
          const x = -w + 0.05 + rnd() * (2 * w - 0.1), y = -th * (0.2 + rnd() * 0.75), a = (rnd() - 0.5) * 2.2, l = 0.12 + rnd() * 0.12;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y - 0.05 - rnd() * 0.04, x + Math.cos(a) * l, y + Math.sin(a) * l * 0.4);
          if (pass === 0) stroked(ctx, INK, 0.085); else stroked(ctx, rnd() < 0.5 ? '#fff0a0' : '#ffc52e', 0.055);
        }
      }
    },
  };
  /** épaisseur des tranches (cases) : la même table que dans levels.js */
  const thOf = (id) => (G.ING && G.ING[id] ? G.ING[id].th : 0.36);

  /* ======================================================================
     Assiette de faïence de Quimper : blanche, bordée de bleu, petites fleurs jaunes. Origine = milieu du dessus.
     ====================================================================== */
  function drawPlate(ctx) {
    const w = PW / 2 + 0.42;
    ctx.beginPath();
    ctx.moveTo(-w, -0.02);
    ctx.quadraticCurveTo(-w * 0.86, 0.34, -w * 0.5, 0.36);
    ctx.lineTo(w * 0.5, 0.36);
    ctx.quadraticCurveTo(w * 0.86, 0.34, w, -0.02);
    ctx.closePath();
    fillInk(ctx, lin(ctx, 0, 0.4, '#ffffff', '#cfd9ec'), 0.055);
    // liseré bleu et fleurs sur le bord
    ctx.beginPath(); ctx.moveTo(-w + 0.05, 0.05); ctx.quadraticCurveTo(-w * 0.8, 0.2, -w * 0.46, 0.22); ctx.lineTo(w * 0.46, 0.22); ctx.quadraticCurveTo(w * 0.8, 0.2, w - 0.05, 0.05);
    stroked(ctx, '#2457b3', 0.06);
    for (let i = -4; i <= 4; i++) {
      const x = i * (w * 0.2), y = 0.12 + Math.abs(i) * 0.012;
      D.circle(ctx, x, y, 0.045); ctx.fillStyle = i % 2 ? '#ffc928' : '#e23b2e'; ctx.fill();
    }
    ctx.beginPath(); ctx.moveTo(-w * 0.4, 0.31); ctx.lineTo(w * 0.4, 0.31); stroked(ctx, 'rgba(36,87,179,.5)', 0.035);
    // le dessus de l'assiette (ellipse, vue de très bas)
    ctx.beginPath(); ctx.moveTo(-w, -0.02); ctx.quadraticCurveTo(0, -0.12, w, -0.02); stroked(ctx, INK, 0.06);
  }

  /* ======================================================================
     Planchers et échelles (couche fixe, dessinée directement à l'échelle de l'écran)
     ====================================================================== */
  /** un tronçon de plancher : x0..x1 en cases, y = surface de marche ; dessiné dans un contexte déjà mis à l'échelle (unités) */
  T.drawFloor = function (ctx, x0, x1, y, theme) {
    const th = T.THEMES[theme] || T.THEMES.cancale, h = 0.36, ex = 0.34;      // épaisseur, débord de chaque côté
    const L = x0 - ex, R = x1 + ex;
    // ombre portée sous le plancher
    ctx.fillStyle = 'rgba(8,16,44,.28)';
    rrect(ctx, L + 0.06, y + 0.06, R - L, h + 0.12, 0.12); ctx.fill();
    // face avant
    rrect(ctx, L, y, R - L, h, 0.1);
    fillInk(ctx, lin(ctx, y, y + h, th.front, th.front2), 0.06);
    // dessus (surface de marche)
    rrect(ctx, L, y - 0.02, R - L, 0.17, 0.08);
    fillInk(ctx, lin(ctx, y, y + 0.15, th.top, th.top2), 0.055);
    // joints : planches (cases entières) ou pierres
    ctx.save();
    rrect(ctx, L, y, R - L, h, 0.1); ctx.clip();
    ctx.beginPath();
    for (let x = Math.ceil(L) + 0.5; x < R; x += 1) { ctx.moveTo(x, y + 0.17); ctx.lineTo(x, y + h); }
    stroked(ctx, th.seam, 0.03);
    ctx.beginPath(); ctx.moveTo(L, y + 0.2); ctx.lineTo(R, y + 0.2); stroked(ctx, 'rgba(255,255,255,.22)', 0.03);
    ctx.restore();
    // clous aux deux bouts
    for (const x of [L + 0.14, R - 0.14]) { D.circle(ctx, x, y + 0.2, 0.035); ctx.fillStyle = INK; ctx.fill(); }
  };

  /** une échelle de la case (c) entre y0 (haut) et y1 (bas), échelle de dessin = unités */
  T.drawLadder = function (ctx, c, y0, y1, theme) {
    const th = T.THEMES[theme] || T.THEMES.cancale, hw = 0.3;
    // les barreaux d'abord (derrière les montants)
    const n = Math.max(3, Math.round((y1 - y0) / 0.4));
    for (let i = 0; i < n; i++) {
      const y = y0 + 0.2 + (i / (n - 1 || 1)) * (y1 - y0 - 0.4) + 0.0;
      ctx.beginPath(); ctx.moveTo(c - hw, y); ctx.lineTo(c + hw, y);
      stroked(ctx, INK, 0.14); stroked(ctx, th.rung, 0.075);
    }
    for (const sx of [-1, 1]) {
      const x = c + sx * hw;
      ctx.beginPath(); ctx.moveTo(x, y0 - 0.02); ctx.lineTo(x, y1 + 0.02);
      stroked(ctx, INK, 0.19); stroked(ctx, th.rail, 0.1);
      ctx.beginPath(); ctx.moveTo(x - sx * 0.025, y0 + 0.05); ctx.lineTo(x - sx * 0.025, y1 - 0.05); stroked(ctx, 'rgba(255,255,255,.35)', 0.025);
    }
  };

  /* ======================================================================
     Objets : bolée de cidre, kouign-amann (réutilisent les produits du jeu 1), pot de poivre
     ====================================================================== */
  function drawPepperPot(ctx, sz) {
    // un moulin à poivre, dessiné dans un carré de 1 × 1 (origine : milieu du bas), puis mis à l'échelle sz
    ctx.save();
    ctx.scale(sz, sz);
    // corps en bois tourné
    ctx.beginPath();
    ctx.moveTo(-0.2, 0); ctx.quadraticCurveTo(-0.3, -0.3, -0.16, -0.62); ctx.lineTo(0.16, -0.62); ctx.quadraticCurveTo(0.3, -0.3, 0.2, 0);
    ctx.closePath();
    fillInk(ctx, lin(ctx, -0.6, 0, '#a8602a', '#7b3f17'), 0.07);
    ctx.beginPath(); ctx.moveTo(-0.17, -0.2); ctx.quadraticCurveTo(0, -0.14, 0.17, -0.2); stroked(ctx, 'rgba(255,214,150,.6)', 0.035);
    // chapeau
    ctx.beginPath(); ctx.moveTo(-0.17, -0.62); ctx.quadraticCurveTo(-0.17, -0.82, 0, -0.84); ctx.quadraticCurveTo(0.17, -0.82, 0.17, -0.62); ctx.closePath();
    fillInk(ctx, lin(ctx, -0.85, -0.62, '#6b3513', '#3d1c08'), 0.07);
    D.circle(ctx, 0, -0.9, 0.06); fillInk(ctx, '#2a140a', 0.05);
    ctx.restore();
  }
  T.drawPepperPot = drawPepperPot;

  /** un objet à ramasser dans son halo blanc (origine : milieu du bas) : 'poivre', 'bolee' (cidre) ou 'kouign' (kouign-amann) */
  T.drawBonus = function (ctx, kind) {
    ctx.beginPath(); ctx.arc(0, kind === 'poivre' ? -0.55 : -0.6, 0.56, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill(); ctx.lineWidth = 0.04; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.stroke();
    if (kind === 'poivre') { ctx.translate(0, -0.06); drawPepperPot(ctx, 0.95); return; }
    const P = MG.products && MG.products.byId;
    if (!P || !P[kind]) return;
    ctx.translate(0, -0.6);
    const k = 0.92 / 216;
    ctx.scale(k, k);
    P[kind].draw(ctx);
  };

  /* ======================================================================
     Personnages
     ====================================================================== */
  /** Micheline en cheffe : la mascotte, des sabots et des mains qui bougent. Origine = milieu des pieds. */
  function drawHero(ctx, o) {
    const A = MG.art, h = 1.62;
    const ph = o.phase || 0, walk = o.walk ? Math.sin(ph * TAU) : 0, absw = Math.abs(walk);
    ctx.save();
    if (o.squash) ctx.scale(1 + 0.18 * o.squash, 1 - 0.28 * o.squash);
    ctx.translate(0, -0.13 - (o.walk ? 0.05 * absw : 0) - (o.climb ? 0.03 * Math.abs(Math.sin(ph * TAU)) : 0));
    ctx.rotate((o.walk ? walk * 0.03 : 0) + (o.rot || 0));
    // mains (derrière le corps pour la montée, devant ensuite)
    const hands = () => {
      const skin = '#f6c79c';
      if (o.climb) {
        const a = Math.sin(ph * TAU);
        for (const sx of [-1, 1]) { D.circle(ctx, sx * 0.4, -0.66 - sx * a * 0.2, 0.1); fillInk(ctx, skin, 0.045); }
      } else if (o.throwP != null) {
        const k = Math.sin(Math.min(1, o.throwP) * Math.PI);
        // bras tendu devant avec le moulin à poivre
        const d = o.dir || 1, hx = d * (0.4 + 0.22 * k), hy = -0.62;
        ctx.beginPath(); ctx.moveTo(d * 0.28, -0.56); ctx.lineTo(hx, hy); stroked(ctx, INK, 0.17); stroked(ctx, '#2457b3', 0.1);
        D.circle(ctx, hx, hy, 0.1); fillInk(ctx, skin, 0.045);
        ctx.save(); ctx.translate(hx + d * 0.06, hy + 0.03); ctx.rotate(d * (1.2 - k * 0.5)); drawPepperPot(ctx, 0.5); ctx.restore();
        D.circle(ctx, -d * 0.4, -0.5, 0.1); fillInk(ctx, skin, 0.045);
      } else if (o.win) {
        const a = Math.sin(ph * TAU * 2) * 0.08;
        for (const sx of [-1, 1]) { D.circle(ctx, sx * 0.44, -1.0 + a * sx, 0.1); fillInk(ctx, skin, 0.045); }
      } else {
        for (const sx of [-1, 1]) { D.circle(ctx, sx * 0.43, -0.5 + (o.walk ? sx * walk * 0.05 : 0), 0.1); fillInk(ctx, skin, 0.045); }
      }
    };
    A.micheline(ctx, 0, 0, h, o.mood || 'happy', { blink: !!o.blink });
    hands();
    ctx.restore();
    // sabots : deux petits sabots rouges qui se relaient
    const sw = o.walk ? walk : o.climb ? Math.sin(ph * TAU) : 0;
    for (const sx of [-1, 1]) {
      const fx = sx * 0.2 + (o.walk ? sx * sw * 0.12 : 0), fy = -0.02 - (o.climb ? Math.max(0, sx * sw) * 0.1 : 0);
      ctx.beginPath(); ctx.moveTo(fx - 0.14, fy); ctx.quadraticCurveTo(fx - 0.16, fy - 0.16, fx + 0.02, fy - 0.15); ctx.quadraticCurveTo(fx + 0.2, fy - 0.13, fx + 0.17, fy); ctx.closePath();
      fillInk(ctx, lin(ctx, fy - 0.16, fy, '#d6502e', '#8e2a14'), 0.05);
    }
  }

  /** les trois ennemis. Origine = milieu des pieds. o = { phase, stun, dir } */
  const ENEMY = {
    saucisse(ctx, o) {
      const ph = o.phase || 0, s = Math.sin(ph * TAU), bob = Math.abs(s) * 0.05;
      ctx.save();
      ctx.translate(0, -bob);
      // jambes
      for (const sx of [-1, 1]) {
        const x = sx * 0.13 + sx * s * 0.07;
        ctx.beginPath(); ctx.moveTo(x, -0.22); ctx.lineTo(x, -0.04); stroked(ctx, INK, 0.13); stroked(ctx, '#f6d6a8', 0.06);
        ctx.beginPath(); ctx.ellipse(x + 0.03, -0.03, 0.12, 0.06, 0, 0, TAU); fillInk(ctx, '#3a2a22', 0.04);
      }
      // corps : une saucisse debout
      ctx.beginPath(); ctx.moveTo(-0.04, -1.1); ctx.quadraticCurveTo(0.02, -1.22, 0.12, -1.17); ctx.lineTo(0.08, -1.05); ctx.closePath(); fillInk(ctx, '#bf3d22', 0.045);     // le bout noué
      rrect(ctx, -0.29, -1.08, 0.58, 0.92, 0.29);
      fillInk(ctx, D.lin(ctx, -0.3, 0, 0.3, 0, [[0, '#e0643c'], [0.45, '#bf3d22'], [1, '#8f2514']]), 0.055);
      // stries de grillade et reflet
      ctx.save(); rrect(ctx, -0.29, -1.08, 0.58, 0.92, 0.29); ctx.clip();
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-0.3, -0.98 + i * 0.19); ctx.lineTo(0.3, -0.86 + i * 0.19); stroked(ctx, 'rgba(90,20,8,.35)', 0.04); }
      ctx.restore();
      rrect(ctx, -0.2, -0.95, 0.07, 0.4, 0.035); ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fill();
      // bras
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * 0.28, -0.6); ctx.lineTo(sx * (0.45 + 0.05 * s * sx), -0.45 - 0.05 * s); stroked(ctx, INK, 0.12); stroked(ctx, '#bf3d22', 0.055); }
      // visage furieux
      for (const sx of [-1, 1]) {
        D.circle(ctx, sx * 0.12, -0.72, 0.1); fillInk(ctx, '#fff', 0.035);
        D.circle(ctx, sx * 0.12 + (o.dir || 1) * 0.03, -0.71, 0.045); ctx.fillStyle = INK; ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx * 0.22, -0.86); ctx.lineTo(sx * 0.04, -0.79); stroked(ctx, INK, 0.05);
      }
      ctx.beginPath(); ctx.moveTo(-0.12, -0.5); ctx.quadraticCurveTo(0, -0.58, 0.12, -0.5); ctx.quadraticCurveTo(0, -0.42, -0.12, -0.5); fillInk(ctx, '#fff', 0.035);
      // moutarde
      ctx.beginPath(); ctx.moveTo(-0.22, -0.98); for (let i = 0; i < 5; i++) ctx.lineTo(-0.22 + i * 0.11 + 0.055, -0.98 + (i % 2 ? 0.0 : -0.06)); stroked(ctx, '#ffd23a', 0.05);
      ctx.restore();
    },
    crabe(ctx, o) {
      const ph = o.phase || 0, s = Math.sin(ph * TAU), bob = Math.abs(s) * 0.04;
      ctx.save();
      ctx.translate(0, -bob);
      // pattes
      for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) {
        const k = (i % 2 ? 1 : -1) * s;
        ctx.beginPath(); ctx.moveTo(sx * 0.3, -0.34 + i * 0.07); ctx.lineTo(sx * (0.52 + i * 0.03), -0.22 + i * 0.05 + k * 0.05); ctx.lineTo(sx * (0.58 + i * 0.03), -0.03 + (k > 0 ? -0.03 : 0));
        stroked(ctx, INK, 0.11); stroked(ctx, '#e8553a', 0.055);
      }
      // pinces
      for (const sx of [-1, 1]) {
        const up = 0.06 * s * sx;
        ctx.beginPath(); ctx.moveTo(sx * 0.4, -0.5); ctx.lineTo(sx * 0.55, -0.78 + up); stroked(ctx, INK, 0.13); stroked(ctx, '#e8553a', 0.07);
        ctx.save(); ctx.translate(sx * 0.58, -0.92 + up); ctx.rotate(sx * 0.25);
        ctx.beginPath(); ctx.moveTo(-0.17, 0.1); ctx.quadraticCurveTo(-0.24, -0.16, -0.06, -0.2); ctx.quadraticCurveTo(0, -0.05, 0.02, -0.02); ctx.quadraticCurveTo(0.2, -0.2, 0.22, 0.02); ctx.quadraticCurveTo(0.22, 0.16, 0.0, 0.14); ctx.closePath();
        fillInk(ctx, D.lin(ctx, 0, -0.2, 0, 0.16, [[0, '#ff7a55'], [1, '#c8381f']]), 0.05);
        ctx.restore();
      }
      // carapace
      ctx.beginPath(); ctx.ellipse(0, -0.42, 0.45, 0.3, 0, 0, TAU);
      fillInk(ctx, D.rad(ctx, -0.12, -0.55, 0.04, 0, -0.42, 0.5, [[0, '#ff8a5e'], [0.55, '#e0482c'], [1, '#a82a16']]), 0.06);
      for (let i = -2; i <= 2; i++) { D.circle(ctx, i * 0.16, -0.27 - Math.abs(i) * 0.012, 0.025); ctx.fillStyle = 'rgba(120,24,10,.45)'; ctx.fill(); }
      D.shine(ctx, -0.2, -0.56, 0.09, 0.04, -0.4, 0.55);
      // yeux sur tiges et mine renfrognée
      for (const sx of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(sx * 0.12, -0.66); ctx.lineTo(sx * 0.14, -0.8); stroked(ctx, INK, 0.07);
        D.circle(ctx, sx * 0.14, -0.84, 0.095); fillInk(ctx, '#fff', 0.04);
        D.circle(ctx, sx * 0.14 + (o.dir || 1) * 0.03, -0.83, 0.04); ctx.fillStyle = INK; ctx.fill();
        ctx.beginPath(); ctx.moveTo(sx * 0.24, -0.97); ctx.lineTo(sx * 0.05, -0.9); stroked(ctx, INK, 0.045);
      }
      ctx.beginPath(); ctx.moveTo(-0.14, -0.3); ctx.quadraticCurveTo(0, -0.37, 0.14, -0.3); stroked(ctx, INK, 0.045);
      ctx.restore();
    },
    goeland(ctx, o) {
      const ph = o.phase || 0, s = Math.sin(ph * TAU), bob = Math.abs(s) * 0.06, d = o.dir || 1;
      ctx.save();
      ctx.translate(0, -bob);
      // pattes jaunes
      for (const sx of [-1, 1]) {
        const x = sx * 0.12 + sx * s * 0.08;
        ctx.beginPath(); ctx.moveTo(x, -0.3); ctx.lineTo(x, -0.04); stroked(ctx, INK, 0.11); stroked(ctx, '#ffb02e', 0.055);
        ctx.beginPath(); ctx.moveTo(x - 0.08, -0.03); ctx.lineTo(x + 0.14, -0.03); stroked(ctx, INK, 0.11); stroked(ctx, '#ffb02e', 0.055);
      }
      // ailes grises
      for (const sx of [-1, 1]) {
        ctx.save(); ctx.translate(sx * 0.3, -0.6); ctx.rotate(sx * (0.35 + 0.18 * s));
        ctx.beginPath(); ctx.moveTo(0, -0.12); ctx.quadraticCurveTo(sx * 0.3, -0.05, sx * 0.24, 0.3); ctx.quadraticCurveTo(sx * 0.1, 0.18, 0, 0.12); ctx.closePath();
        fillInk(ctx, D.lin(ctx, 0, 0, 0, 0.3, [[0, '#c3ccd8'], [1, '#7f8ca0']]), 0.05);
        ctx.restore();
      }
      // corps
      ctx.beginPath(); ctx.ellipse(0, -0.55, 0.34, 0.4, 0, 0, TAU);
      fillInk(ctx, D.rad(ctx, -0.1, -0.7, 0.05, 0, -0.55, 0.5, [[0, '#ffffff'], [1, '#d9e1ec']]), 0.055);
      // tête
      D.circle(ctx, d * 0.03, -1.0, 0.24); fillInk(ctx, D.rad(ctx, -0.04, -1.08, 0.03, 0, -1.0, 0.3, [[0, '#ffffff'], [1, '#dde4ee']]), 0.055);
      // bec jaune à tache rouge
      ctx.beginPath(); ctx.moveTo(d * 0.18, -1.02); ctx.quadraticCurveTo(d * 0.44, -1.04, d * 0.5, -0.92); ctx.quadraticCurveTo(d * 0.4, -0.9, d * 0.2, -0.9); ctx.closePath();
      fillInk(ctx, '#ffc02e', 0.05);
      D.circle(ctx, d * 0.43, -0.93, 0.025); ctx.fillStyle = '#e23b2e'; ctx.fill();
      // œil furieux
      D.circle(ctx, d * 0.1, -1.04, 0.07); fillInk(ctx, '#fff', 0.035);
      D.circle(ctx, d * 0.12, -1.04, 0.032); ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath(); ctx.moveTo(d * 0.0, -1.16); ctx.lineTo(d * 0.2, -1.1); stroked(ctx, INK, 0.045);
      ctx.restore();
    },
  };

  /* ======================================================================
     Atlas de sprites
     ====================================================================== */
  /** crée un sprite : w, h en cases ; (ax, ay) = ancre en cases depuis le coin haut-gauche ; fn dessine avec l'origine à l'ancre */
  function make(w, h, ax, ay, fn) {
    const px = T.u * T.dpr;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * px)); c.height = Math.max(1, Math.ceil(h * px));
    const ctx = c.getContext('2d');
    ctx.scale(px, px);
    ctx.translate(ax, ay);
    fn(ctx);
    return { c, w, h, ax, ay };
  }

  const HERO_POSES = {
    idle: (ph) => ({ mood: 'happy', phase: ph }),
    walk: (ph) => ({ mood: 'happy', walk: true, phase: ph }),
    climb: (ph) => ({ mood: 'normal', climb: true, phase: ph }),
    throw: (ph) => ({ mood: 'wink', throwP: ph }),
    ouch: () => ({ mood: 'ouch', rot: 0.0, squash: 0.5 }),
    win: (ph) => ({ mood: 'wow', win: true, phase: ph }),
    blink: () => ({ mood: 'happy', blink: true }),
  };
  const HW = 2.0, HH = 1.95;       // boîte d'un sprite de héroïne (cases) ; ancre au milieu du bas

  /** (re)construit tous les sprites pour une taille de case u (px CSS) et un DPR donnés */
  T.build = function (u, dpr) {
    if (T.u === u && T.dpr === dpr && T.sprites.plate) return;
    T.u = u; T.dpr = dpr; T.sprites = {};
    const S = T.sprites;
    S.plate = make(PW + 1.2, 0.8, (PW + 1.2) / 2, 0.14, drawPlate);
    Object.keys(drawIng).forEach((id) => {
      const th = thOf(id);
      S['ing_' + id] = make(PW + 0.5, th + 0.7, (PW + 0.5) / 2, th + 0.55, (ctx) => drawIng[id](ctx, th));
    });
    // le pot de poivre (HUD) et les trois objets à ramasser : pot de poivre, bolée de cidre, kouign-amann
    S.pepper = make(1, 1.1, 0.5, 1.0, (ctx) => drawPepperPot(ctx, 1));
    S.bonus = {};
    ['poivre', 'bolee', 'kouign'].forEach((kind) => { S.bonus[kind] = make(1.4, 1.5, 0.7, 1.4, (ctx) => T.drawBonus(ctx, kind)); });
    // héroïne : 8 images de marche, 4 de montée, et quelques poses
    S.hero = {};
    const hero = (key, o) => { S.hero[key] = make(HW, HH, HW / 2, HH - 0.04, (ctx) => drawHero(ctx, o)); };
    for (let i = 0; i < 8; i++) hero('walk' + i, HERO_POSES.walk(i / 8));
    for (let i = 0; i < 4; i++) hero('climb' + i, HERO_POSES.climb(i / 4));
    hero('idle', HERO_POSES.idle(0));
    hero('blink', HERO_POSES.blink());
    for (let i = 0; i < 4; i++) { hero('throwL' + i, Object.assign(HERO_POSES.throw((i + 1) / 4), { dir: -1 })); hero('throwR' + i, Object.assign(HERO_POSES.throw((i + 1) / 4), { dir: 1 })); }
    hero('ouch', HERO_POSES.ouch());
    for (let i = 0; i < 4; i++) hero('win' + i, HERO_POSES.win(i / 4));
    // ennemis : 6 images de marche, vers la gauche et vers la droite
    S.enemy = {};
    Object.keys(ENEMY).forEach((kind) => {
      for (let i = 0; i < 6; i++) for (const d of [-1, 1]) {
        S.enemy[kind + (d < 0 ? 'L' : 'R') + i] = make(2.0, 1.55, 1.0, 1.5, (ctx) => ENEMY[kind](ctx, { phase: i / 6, dir: d }));
      }
    });
  };

  /** dessine un sprite : (x, y) = position de l'ancre en px CSS dans le contexte courant, k = échelle (1 = taille de la case) */
  T.blit = function (ctx, sp, x, y, k, flip) {
    const u = T.u * (k || 1);
    if (flip) { ctx.save(); ctx.translate(x, y); ctx.scale(-1, 1); ctx.drawImage(sp.c, -sp.ax * u, -sp.ay * u, sp.w * u, sp.h * u); ctx.restore(); }
    else ctx.drawImage(sp.c, x - sp.ax * u, y - sp.ay * u, sp.w * u, sp.h * u);
  };

  T.drawIng = drawIng;
  T.drawPlate = drawPlate;
  T.drawHero = drawHero;
  T.ENEMY = ENEMY;
  T.thOf = thOf;
})();
