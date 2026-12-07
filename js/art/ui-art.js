/* Micheline — coiffes bigoudènes (bronze, argent, or), mascotte, icônes et vignettes. */
(function () {
  'use strict';
  const MG = window.MG;
  const D = MG.draw, U = MG.util, TAU = U.TAU, INK = D.INK;
  const A = (MG.art = MG.art || {});

  /* palettes des coiffes */
  A.TIERS = {
    bronze: { base: '#cd7f32', light: '#f3bf8a', dark: '#8a4a18', ribbon: '#243b73', name: 'Bronze' },
    silver: { base: '#c2cbd6', light: '#ffffff', dark: '#7b8795', ribbon: '#243b73', name: 'Argent' },
    gold: { base: '#ffc928', light: '#fff4a8', dark: '#c27d00', ribbon: '#243b73', name: 'Or' },
    lace: { base: '#fbf3e0', light: '#ffffff', dark: '#cfc3a6', ribbon: '#24242c', name: 'Dentelle' },
    ghost: { base: '#8e8a86', light: '#b7b3ae', dark: '#5e5a56', ribbon: '#46434a', name: '' },
  };

  /**
   * Coiffe bigoudène : haute tour de dentelle sur une collerette festonnée.
   * (x, y) = milieu du bas de la coiffe ; h = hauteur totale en pixels.
   */
  A.coiffe = function (ctx, x, y, h, tier, opt) {
    opt = opt || {};
    const T = typeof tier === 'string' ? A.TIERS[tier] || A.TIERS.lace : tier;
    const s = h / 200;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    const lw = opt.lw == null ? 6 : opt.lw;

    // collerette festonnée
    ctx.beginPath();
    ctx.moveTo(-68, -24);
    ctx.quadraticCurveTo(-66, -38, -50, -38);
    ctx.lineTo(50, -38);
    ctx.quadraticCurveTo(66, -38, 68, -24);
    ctx.lineTo(66, -10);
    const n = 7, w = 132 / n;
    for (let i = 0; i < n; i++) {
      const xa = 66 - i * w, xb = xa - w;
      ctx.quadraticCurveTo((xa + xb) / 2, 12, xb, -10);
    }
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, 0, -38, 0, 8, [[0, T.light], [0.45, T.base], [1, T.dark]]), lw);
    // petits points de dentelle sur la collerette
    ctx.fillStyle = T.dark;
    ctx.globalAlpha = 0.55;
    for (let i = 0; i < n; i++) { D.circle(ctx, 66 - w / 2 - i * w, -12, 2.8); ctx.fill(); }
    ctx.globalAlpha = 1;

    // tour
    D.roundRect(ctx, -33, -194, 66, 166, 13);
    D.fillStroke(ctx, D.lin(ctx, -33, 0, 33, 0, [[0, T.dark], [0.22, T.light], [0.55, T.base], [1, T.dark]]), lw);

    // bandes de dentelle
    const bands = [-166, -126, -86, -52];
    ctx.save();
    D.roundRect(ctx, -33, -194, 66, 166, 13);
    ctx.clip();
    bands.forEach((by, bi) => {
      const sc = 8, cnt = 4;
      ctx.beginPath();
      ctx.moveTo(-34, by - 14);
      ctx.lineTo(34, by - 14);
      ctx.lineTo(34, by);
      for (let i = 0; i < cnt * 2; i++) {
        const xa = 34 - i * (68 / (cnt * 2)), xb = xa - 68 / (cnt * 2);
        ctx.quadraticCurveTo((xa + xb) / 2, by + sc * 1.5, xb, by);
      }
      ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, -33, 0, 33, 0, [[0, T.base], [0.3, T.light], [1, T.base]]), lw * 0.55);
      ctx.fillStyle = T.dark;
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < cnt * 2; i++) {
        D.circle(ctx, 34 - (i + 0.5) * (68 / (cnt * 2)), by - 5, 2.5);
        ctx.fill();
      }
      if (bi % 2 === 0) {
        for (let i = 0; i < 5; i++) { D.circle(ctx, -24 + i * 12, by - 22 + 0, 2); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    });
    ctx.restore();

    // dessus de la tour (cylindre)
    D.ellipse(ctx, 0, -194, 33, 9);
    D.fillStroke(ctx, D.lin(ctx, 0, -203, 0, -185, [[0, T.light], [1, T.base]]), lw * 0.8);

    // ruban de velours
    D.roundRect(ctx, -37, -48, 74, 18, 5);
    D.fillStroke(ctx, T.ribbon, lw * 0.9);
    ctx.fillStyle = '#ffd34d';
    for (let i = 0; i < 5; i++) { D.circle(ctx, -24 + i * 12, -39, 2.3); ctx.fill(); }

    // reflet
    ctx.globalAlpha = 0.4;
    D.roundRect(ctx, -25, -184, 8, 118, 4);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.globalAlpha = 1;

    if (opt.t != null && (T === A.TIERS.gold || T === A.TIERS.silver)) {
      const tt = opt.t;
      const pts = [[-52, -150, 0], [48, -110, 1.7], [-44, -50, 3.1], [40, -176, 4.4]];
      pts.forEach((p) => {
        const k = 0.5 + 0.5 * Math.sin(tt * 3.2 + p[2]);
        D.sparkle(ctx, p[0], p[1], 8 + 14 * k, '#ffffff', 0);
      });
    }
    ctx.restore();
  };

  /** Étoile de score */
  A.star = function (ctx, x, y, r, on) {
    ctx.save();
    ctx.translate(x, y);
    D.star(ctx, 0, 0, r, r * 0.46, 5, -Math.PI / 2);
    if (on) D.fillStroke(ctx, D.lin(ctx, 0, -r, 0, r, [[0, '#fff2a0'], [1, '#ffb800']]), r * 0.2);
    else D.fillStroke(ctx, 'rgba(20,41,90,0.16)', r * 0.16, 'rgba(20,41,90,0.5)');
    if (on) D.shine(ctx, -r * 0.22, -r * 0.3, r * 0.14, r * 0.07, -0.6, 0.8);
    ctx.restore();
  };

  /** Cadenas */
  A.lock = function (ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 100, s / 100);
    ctx.beginPath();
    ctx.arc(0, -18, 26, Math.PI, 0);
    ctx.lineTo(26, 0);
    D.stroke(ctx, 17, INK);
    ctx.stroke();
    D.stroke(ctx, 9, '#c8d0da');
    D.roundRect(ctx, -42, -8, 84, 62, 14);
    D.fillStroke(ctx, D.lin(ctx, 0, -8, 0, 54, [[0, '#ffd34d'], [1, '#e29a10']]), 8);
    D.circle(ctx, 0, 20, 9);
    ctx.fillStyle = INK; ctx.fill();
    ctx.fillRect(-3.5, 22, 7, 16);
    ctx.restore();
  };

  /* ---------- Micheline, la mascotte ---------- */
  A.micheline = function (ctx, x, y, size, mood, opt) {
    opt = opt || {};
    const s = size / 300;
    const t = opt.t || 0;
    mood = mood || 'happy';
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.translate(0, Math.sin(t * 2.4) * 1.5);

    // robe
    ctx.beginPath();
    ctx.moveTo(-84, 0);
    ctx.quadraticCurveTo(-82, -46, -44, -58);
    ctx.lineTo(44, -58);
    ctx.quadraticCurveTo(82, -46, 84, 0);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, -84, 0, 84, 0, [[0, '#14295a'], [0.5, '#2457b3'], [1, '#14295a']]), 6.5);
    // gilet rouge de part et d'autre du tablier, brodé de jaune
    for (const sx of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(sx * 25, -53); ctx.lineTo(sx * 46, -56); ctx.quadraticCurveTo(sx * 56, -30, sx * 52, -3); ctx.lineTo(sx * 31, -3); ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, 0, -56, 0, 0, [[0, '#f0624f'], [1, '#c92f22']]), 4.5);
      ctx.fillStyle = '#ffc928';
      for (let i = 0; i < 4; i++) { D.circle(ctx, sx * (36 + i * 0.8), -44 + i * 10, 2.6); ctx.fill(); }
    }
    // galon jaune au bas de la robe
    ctx.beginPath(); ctx.moveTo(-83, -10); ctx.quadraticCurveTo(0, -4, 83, -10);
    D.stroke(ctx, 3, '#ffc928');
    // tablier
    ctx.beginPath();
    ctx.moveTo(-30, 0); ctx.lineTo(-24, -52); ctx.lineTo(24, -52); ctx.lineTo(30, 0);
    ctx.closePath();
    D.fillStroke(ctx, '#fff8e8', 5);
    ctx.fillStyle = '#e23b2e';
    for (let i = -2; i <= 2; i++) { D.circle(ctx, i * 9, -14 - Math.abs(i) * 1.5, 2.8); ctx.fill(); }
    // cou
    D.roundRect(ctx, -15, -76, 30, 24, 8);
    D.fillStroke(ctx, '#f2b98a', 5.5);
    // col de dentelle
    D.ellipse(ctx, 0, -58, 42, 13);
    D.fillStroke(ctx, '#ffffff', 5);
    ctx.fillStyle = 'rgba(20,41,90,0.4)';
    for (let i = -3; i <= 3; i++) { D.circle(ctx, i * 10, -52 + Math.abs(i) * -0.6, 2); ctx.fill(); }

    // mèches grises + oreilles
    for (const sx of [-1, 1]) {
      D.circle(ctx, sx * 52, -104, 9);
      D.fillStroke(ctx, '#f6c79c', 4.5);
      D.circle(ctx, sx * 52, -93, 3.8);
      ctx.fillStyle = '#ffc928'; ctx.fill();
    }
    // visage
    D.ellipse(ctx, 0, -106, 50, 47);
    D.fillStroke(ctx, D.rad(ctx, -12, -120, 6, 0, -106, 62, [[0, '#ffe8cc'], [1, '#f6c496']]), 6.5);
    // boucles grises
    for (const sx of [-1, 1]) {
      const cs = [[46, -134, 15], [56, -118, 12], [50, -148, 10]];
      cs.forEach((c) => {
        D.circle(ctx, sx * c[0], c[1], c[2]);
        D.fillStroke(ctx, '#eceef4', 4.5);
      });
    }
    // joues
    ctx.fillStyle = 'rgba(255,110,120,0.5)';
    for (const sx of [-1, 1]) { D.ellipse(ctx, sx * 31, -92, 11, 7); ctx.fill(); }
    // nez
    D.ellipse(ctx, 0, -98, 6.5, 5);
    D.fillStroke(ctx, '#f0a47a', 3.5);

    // yeux
    const blink = opt.blink || false;
    const eye = (sx) => {
      const ex = sx * 20, ey = -112;
      if (mood === 'ouch' || blink) {
        ctx.beginPath();
        if (mood === 'ouch') {
          ctx.moveTo(ex - sx * 8, ey - 8); ctx.lineTo(ex + sx * 7, ey); ctx.lineTo(ex - sx * 8, ey + 8);
        } else {
          ctx.moveTo(ex - 8, ey); ctx.quadraticCurveTo(ex, ey + 6, ex + 8, ey);
        }
        D.stroke(ctx, 4.5, INK);
        return;
      }
      if (mood === 'wink' && sx === 1) {
        ctx.beginPath();
        ctx.moveTo(ex - 9, ey + 2); ctx.quadraticCurveTo(ex, ey - 8, ex + 9, ey + 2);
        D.stroke(ctx, 4.5, INK);
        return;
      }
      const big = mood === 'wow';
      D.ellipse(ctx, ex, ey, big ? 8.5 : 7, big ? 11 : 9);
      ctx.fillStyle = INK; ctx.fill();
      D.circle(ctx, ex + 2.5, ey - 3.5, big ? 3.4 : 2.8);
      ctx.fillStyle = '#fff'; ctx.fill();
    };
    eye(-1); eye(1);
    // lunettes rondes
    ctx.globalAlpha = 0.9;
    for (const sx of [-1, 1]) {
      D.circle(ctx, sx * 20, -112, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fill();
      D.stroke(ctx, 3.8, '#2a3f78');
    }
    ctx.beginPath(); ctx.moveTo(-3, -113); ctx.quadraticCurveTo(0, -117, 3, -113);
    D.stroke(ctx, 3.4, '#2a3f78');
    ctx.globalAlpha = 1;
    // sourcils
    const brow = (sx, dy, tilt) => {
      ctx.beginPath();
      ctx.moveTo(sx * 8, -134 + dy + tilt * -1);
      ctx.quadraticCurveTo(sx * 22, -142 + dy, sx * 34, -134 + dy + tilt);
      D.stroke(ctx, 4, '#b8b8c4');
    };
    if (mood === 'wow') { brow(-1, -6, 0); brow(1, -6, 0); }
    else if (mood === 'sad') { brow(-1, 0, -6); brow(1, 0, -6); }
    else if (mood === 'ouch') { brow(-1, 2, 5); brow(1, 2, 5); }
    else { brow(-1, 0, 0); brow(1, 0, 0); }

    // bouche
    if (mood === 'wow') {
      D.ellipse(ctx, 0, -78, 8, 11);
      D.fillStroke(ctx, '#8a1f2b', 4.5);
    } else if (mood === 'ouch') {
      ctx.beginPath();
      ctx.moveTo(-14, -76); ctx.quadraticCurveTo(-7, -84, 0, -76); ctx.quadraticCurveTo(7, -68, 14, -76);
      D.stroke(ctx, 4.5, INK);
    } else if (mood === 'sad') {
      ctx.beginPath();
      ctx.moveTo(-13, -72); ctx.quadraticCurveTo(0, -84, 13, -72);
      D.stroke(ctx, 4.5, INK);
    } else if (mood === 'happy' || mood === 'wink') {
      ctx.beginPath();
      ctx.moveTo(-19, -86);
      ctx.quadraticCurveTo(0, -60, 19, -86);
      ctx.closePath();
      D.fillStroke(ctx, '#8a1f2b', 4.5);
      ctx.save();
      ctx.clip();
      D.ellipse(ctx, 0, -66, 11, 7);
      ctx.fillStyle = '#ff7f8e'; ctx.fill();
      ctx.restore();
    } else {
      ctx.beginPath();
      ctx.moveTo(-14, -80); ctx.quadraticCurveTo(0, -70, 14, -80);
      D.stroke(ctx, 4.5, INK);
    }

    // coiffe
    A.coiffe(ctx, 0, -138, 168, 'lace', { lw: 7 });
    ctx.restore();
  };

  /** Coiffe miniature (vies) : blanche, ou grisée quand perdue */
  A.lifeIcon = function (canvas, size, lost) {
    D.paintInto(canvas, size, size * 1.25, (ctx, w, h) => {
      if (lost) { ctx.globalAlpha = 0.9; A.coiffe(ctx, w / 2, h - 3, h - 6, 'ghost', { lw: 9 }); ctx.globalAlpha = 1; ctx.strokeStyle = '#e5453a'; ctx.lineWidth = Math.max(3, size * 0.14); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(w * 0.22, h * 0.3); ctx.lineTo(w * 0.78, h * 0.78); ctx.moveTo(w * 0.78, h * 0.3); ctx.lineTo(w * 0.22, h * 0.78); ctx.stroke(); }
      else A.coiffe(ctx, w / 2, h - 3, h - 6, 'lace', { lw: 9 });
    });
  };

  /** Rend un produit (ou une mascotte) dans un canvas DOM, par exemple pour le carnet. */
  A.productInto = function (canvas, id, css, dim) {
    const p = MG.products.byId[id];
    D.paintInto(canvas, css, css, (ctx, w, h) => {
      ctx.translate(w / 2, h / 2);
      const k = (css / 2) / 108;
      ctx.scale(k, k);
      if (dim) ctx.filter = 'grayscale(1) brightness(0.35)';
      p.draw(ctx);
    });
  };

  /** Deux moitiés d'un produit qui s'écartent le long d'une coupe (vignettes) */
  A.slicedPair = function (ctx, id, cx, cy, size, angle, gap) {
    const p = MG.products.byId[id];
    const S = Math.ceil(size * 1.6);
    const tmp = D.makeCanvas(S, S, 2);
    tmp.ctx.translate(S / 2, S / 2);
    const k = size / 2 / 100;
    tmp.ctx.scale(k, k);
    p.draw(tmp.ctx);
    const nx = Math.cos(angle + Math.PI / 2), ny = Math.sin(angle + Math.PI / 2);
    for (const side of [1, -1]) {
      ctx.save();
      ctx.translate(cx + nx * gap * side, cy + ny * gap * side);
      ctx.rotate(0.12 * side);
      ctx.save();
      ctx.beginPath();
      const L = size * 3;
      const tx = Math.cos(angle), ty = Math.sin(angle);
      ctx.moveTo(tx * L, ty * L);
      ctx.lineTo(-tx * L, -ty * L);
      ctx.lineTo(-tx * L + nx * side * L, -ty * L + ny * side * L);
      ctx.lineTo(tx * L + nx * side * L, ty * L + ny * side * L);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(tmp.canvas, -S / 2, -S / 2, S, S);
      ctx.restore();
      // tranche
      ctx.beginPath();
      ctx.moveTo(-Math.cos(angle) * size * 0.5, -Math.sin(angle) * size * 0.5);
      ctx.lineTo(Math.cos(angle) * size * 0.5, Math.sin(angle) * size * 0.5);
      ctx.lineWidth = 4; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = p.flesh; ctx.stroke();
      ctx.restore();
    }
  };
})();
