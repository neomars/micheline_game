/* Micheline — jeu 3 « Empil'Breizh » : l'art. Sept caisses de produits bretons (une couleur et un emblème chacune), leur « fantôme »,
   le puits (rails de marinière, planche, guirlande), les panneaux « Suivante » et « Niveau », la vignette de l'accueil.
   Tout est au même feutre épais, encre bleu marine, que le reste du jeu. Les caisses sont mises en cache (T.build) à la taille de l'écran. */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                   // les textes viennent de js/lang/<langue>/empil.js
  const D = MG.draw, U = MG.util, TAU = U.TAU, INK = D.INK;
  const E = (MG.empil = MG.empil || {});
  const T = (E.art = { c: 0, dpr: 1, sprites: null });
  const FONT = "'Lilita One','Arial Rounded MT Bold','Trebuchet MS',system-ui,sans-serif";
  T.FONT = FONT;

  /* une couleur par pièce : le nom dit le produit du port qu'elle transporte */
  T.COLORS = {
    I: { base: '#1fb6cf', light: '#92f0fb', dark: '#09708a', name: tr('empil.piece.I') },
    O: { base: '#ffc928', light: '#fff3a0', dark: '#d58f00', name: tr('empil.piece.O') },
    T: { base: '#c452b4', light: '#f8aeed', dark: '#86267e', name: tr('empil.piece.T') },
    S: { base: '#3fbf55', light: '#aaf29c', dark: '#1d7d36', name: tr('empil.piece.S') },
    Z: { base: '#e23b2e', light: '#ff9d8c', dark: '#9c2018', name: tr('empil.piece.Z') },
    J: { base: '#2f6fe0', light: '#94bbff', dark: '#173d98', name: tr('empil.piece.J') },
    L: { base: '#ff8a1f', light: '#ffc680', dark: '#bf5606', name: tr('empil.piece.L') },
  };
  /* les trois lieux : le voile sombre posé sur le décor, le fond du puits */
  T.THEMES = {
    cancale: { veil: 'rgba(16,36,86,.34)', well: 'rgba(12,28,70,.80)' },
    stmalo: { veil: 'rgba(14,30,72,.36)', well: 'rgba(14,26,66,.80)' },
    mont: { veil: 'rgba(20,24,70,.38)', well: 'rgba(16,20,62,.82)' },
  };

  const lw = (s) => Math.max(1.3, s * 0.085);
  function ink(ctx, w, col) { ctx.lineWidth = w; ctx.strokeStyle = col || INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }

  /* ---------- les emblèmes : dessinés dans un carré de côté s ---------- */
  const EMBLEM = {
    I(ctx, s) {                                         // vagues
      ctx.strokeStyle = 'rgba(255,255,255,.95)'; ctx.lineWidth = s * 0.09; ctx.lineCap = 'round';
      [0.4, 0.62].forEach((y) => {
        ctx.beginPath(); ctx.moveTo(s * 0.2, s * y);
        ctx.quadraticCurveTo(s * 0.35, s * (y - 0.14), s * 0.5, s * y); ctx.quadraticCurveTo(s * 0.65, s * (y + 0.14), s * 0.8, s * y);
        ctx.stroke();
      });
    },
    O(ctx, s) {                                         // cristaux de sel
      [[0.3, 0.33, 0.21], [0.64, 0.42, 0.19], [0.4, 0.66, 0.2]].forEach((q) => {
        const k = s * q[2];
        D.roundRect(ctx, s * q[0] - k / 2, s * q[1] - k / 2, k, k, k * 0.26);
        ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, s * 0.035, 'rgba(70,40,0,.7)');
      });
    },
    T(ctx, s) { MG.orn.ermine(ctx, s * 0.5, s * 0.53, s * 0.52, '#fffdf6'); },
    S(ctx, s) {                                         // une feuille d'algue
      ctx.beginPath(); ctx.moveTo(s * 0.25, s * 0.74); ctx.quadraticCurveTo(s * 0.22, s * 0.26, s * 0.76, s * 0.26); ctx.quadraticCurveTo(s * 0.78, s * 0.74, s * 0.25, s * 0.74); ctx.closePath();
      ctx.fillStyle = '#e1ffd0'; ctx.fill(); ink(ctx, s * 0.04, 'rgba(10,70,36,.85)');
      ctx.beginPath(); ctx.moveTo(s * 0.3, s * 0.69); ctx.quadraticCurveTo(s * 0.45, s * 0.5, s * 0.64, s * 0.36); ink(ctx, s * 0.03, 'rgba(10,70,36,.7)');
    },
    Z(ctx, s) { MG.orn.triskell(ctx, s * 0.5, s * 0.5, s * 0.26, '#fff1cf', s * 0.065); },
    J(ctx, s) {                                         // fleur de la faïence de Quimper
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * TAU - Math.PI / 2;
        D.circle(ctx, s * 0.5 + Math.cos(a) * s * 0.17, s * 0.5 + Math.sin(a) * s * 0.17, s * 0.115);
        ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, s * 0.028, 'rgba(10,30,90,.75)');
      }
      D.circle(ctx, s * 0.5, s * 0.5, s * 0.09); ctx.fillStyle = '#ffc928'; ctx.fill(); ink(ctx, s * 0.028, 'rgba(10,30,90,.75)');
    },
    L(ctx, s) {                                         // rayures de marinière
      [0.3, 0.52, 0.74].forEach((y, i) => { D.roundRect(ctx, s * 0.16, s * y - s * 0.04, s * 0.68, s * 0.1, s * 0.04); ctx.fillStyle = i === 1 ? 'rgba(255,253,246,.0)' : 'rgba(255,253,246,.92)'; ctx.fill(); });
    },
  };

  /** une caisse de côté s, dessinée dans le carré (0, 0)–(s, s) du contexte */
  function drawBlock(ctx, s, type, o) {
    o = o || {};
    const C = T.COLORS[type], w = lw(s), x = w / 2, y = w / 2, side = s - w, r = s * 0.2;
    ctx.save();
    D.roundRect(ctx, x, y, side, side, r);
    ctx.fillStyle = D.lin(ctx, 0, y, 0, y + side, [[0, C.light], [0.4, C.base], [1, C.dark]]);
    ctx.fill();
    ctx.save();
    D.roundRect(ctx, x, y, side, side, r); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.13)'; ctx.fillRect(x, y + side * 0.8, side, side * 0.2);          // le dessous un peu plus sombre
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(x, y, side, side * 0.13);                // le dessus plus clair
    if (EMBLEM[type]) EMBLEM[type](ctx, s);
    ctx.restore();
    D.roundRect(ctx, x, y, side, side, r); ink(ctx, w);
    D.shine(ctx, s * 0.27, s * 0.22, s * 0.12, s * 0.055, -0.7, 0.8);
    if (o.white) { D.roundRect(ctx, x, y, side, side, r); ctx.fillStyle = 'rgba(255,255,255,' + o.white + ')'; ctx.fill(); }
    ctx.restore();
  }
  /** le « fantôme » : où la pièce se posera, en transparence */
  function drawGhost(ctx, s, type) {
    const C = T.COLORS[type], w = lw(s) * 0.8, x = w / 2 + s * 0.03, side = s - w - s * 0.06;
    D.roundRect(ctx, x, x, side, side, s * 0.2);
    ctx.fillStyle = C.base; ctx.globalAlpha = 0.2; ctx.fill(); ctx.globalAlpha = 1;
    ink(ctx, w, C.light);
  }
  T.drawBlock = drawBlock;

  /** une pièce entière (pour les icônes et l'accueil) : (x, y) = coin haut-gauche de la boîte de la rotation r, s = côté d'une caisse */
  T.drawPiece = function (ctx, type, rot, x, y, s, o) {
    E.CELLS[type][rot || 0].forEach((p) => { ctx.save(); ctx.translate(x + p[0] * s, y + p[1] * s); drawBlock(ctx, s, type, o); ctx.restore(); });
  };
  /** l'encombrement d'une pièce à la rotation r : colonnes et rangées occupées de la boîte */
  T.bounds = function (type, rot) {
    const cs = E.CELLS[type][rot || 0];
    let x0 = 9, x1 = 0, y0 = 9, y1 = 0;
    cs.forEach((p) => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    return { x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  };
  /** une pièce centrée sur (cx, cy) */
  T.drawPieceAt = function (ctx, type, rot, cx, cy, s, o) {
    const b = T.bounds(type, rot);
    T.drawPiece(ctx, type, rot, cx - (b.x0 + b.w / 2) * s, cy - (b.y0 + b.h / 2) * s, s, o);
  };

  /* ---------- sprites mis en cache ---------- */
  function sprite(size, dpr, fn) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.max(1, Math.ceil(size * dpr));
    const ctx = cv.getContext('2d');
    ctx.scale(cv.width / size, cv.width / size);
    fn(ctx);
    return cv;
  }
  /** (re)construit les caisses pour un côté de c pixels CSS */
  T.build = function (c, dpr) {
    if (T.c === c && T.dpr === dpr && T.sprites) return;
    T.c = c; T.dpr = dpr;
    const S = (T.sprites = { block: {}, ghost: {}, flash: {} });
    E.TYPES.forEach((t) => {
      S.block[t] = sprite(c, dpr, (ctx) => drawBlock(ctx, c, t));
      S.ghost[t] = sprite(c, dpr, (ctx) => drawGhost(ctx, c, t));
      S.flash[t] = sprite(c, dpr, (ctx) => drawBlock(ctx, c, t, { white: 0.72 }));
    });
  };

  /* ---------- le puits : fond, quadrillage, rails de marinière, planche, guirlande ---------- */
  /** (x, y) = coin haut-gauche des 10 × 20 cases ; c = côté d'une case */
  T.drawWell = function (ctx, x, y, c, themeId) {
    const th = T.THEMES[themeId] || T.THEMES.cancale, W = E.COLS * c, H = E.ROWS * c, rail = c * 0.5, base = c * 0.55;
    // fond
    ctx.fillStyle = th.well; ctx.fillRect(x, y, W, H);
    ctx.strokeStyle = 'rgba(190,215,255,.09)'; ctx.lineWidth = Math.max(1, c * 0.03); ctx.beginPath();
    for (let i = 1; i < E.COLS; i++) { ctx.moveTo(x + i * c, y); ctx.lineTo(x + i * c, y + H); }
    for (let j = 1; j < E.ROWS; j++) { ctx.moveTo(x, y + j * c); ctx.lineTo(x + W, y + j * c); }
    ctx.stroke();
    // rails : une marinière verticale de chaque côté
    [x - rail, x + W].forEach((rx) => {
      const n = Math.ceil((H + c * 0.3) / (c * 0.5));
      ctx.save();
      D.roundRect(ctx, rx, y - c * 0.3, rail, H + c * 0.3 + base, c * 0.16); ctx.clip();
      for (let i = 0; i < n + 2; i++) { ctx.fillStyle = i % 2 ? '#fffdf6' : '#243f86'; ctx.fillRect(rx, y - c * 0.3 + i * c * 0.5, rail, c * 0.5 + 0.5); }
      ctx.restore();
      D.roundRect(ctx, rx, y - c * 0.3, rail, H + c * 0.3 + base, c * 0.16); ink(ctx, c * 0.09);
    });
    // planche du quai
    D.roundRect(ctx, x - rail, y + H, W + rail * 2, base, c * 0.16);
    ctx.fillStyle = D.lin(ctx, 0, y + H, 0, y + H + base, [[0, '#e0a560'], [0.5, '#bf8240'], [1, '#8a5a28']]); ctx.fill(); ink(ctx, c * 0.09);
    ctx.strokeStyle = 'rgba(70,38,12,.5)'; ctx.lineWidth = Math.max(1, c * 0.04); ctx.beginPath();
    for (let i = 1; i < 5; i++) { const px = x - rail + (i * (W + rail * 2)) / 5; ctx.moveTo(px, y + H + c * 0.06); ctx.lineTo(px, y + H + base - c * 0.06); }
    ctx.stroke();
    // guirlande de fanions au-dessus du puits
    ctx.save(); ctx.translate(x - rail, y - c * 1.12); MG.orn.bunting(ctx, W + rail * 2, c * 1.05); ctx.restore();
  };

  /* ---------- panneaux ---------- */
  /** un panneau de papier à bandeau bleu ; la hauteur du bandeau est c × 1,05 */
  T.drawPanel = function (ctx, x, y, w, h, c, title) {
    const r = c * 0.45;
    D.roundRect(ctx, x, y + c * 0.16, w, h, r); ctx.fillStyle = INK; ctx.fill();
    D.roundRect(ctx, x, y, w, h, r); ctx.fillStyle = '#fff8e6'; ctx.fill();
    ctx.save();
    D.roundRect(ctx, x, y, w, h, r); ctx.clip();
    ctx.fillStyle = 'rgba(20,41,90,.085)';
    const st = c * 0.5;
    ctx.beginPath();
    for (let py = y + st; py < y + h; py += st) for (let px = x + st / 2 + ((Math.round((py - y) / st) % 2) ? st / 2 : 0); px < x + w; px += st) { ctx.moveTo(px + c * 0.07, py); ctx.arc(px, py, c * 0.07, 0, TAU); }
    ctx.fill();
    ctx.fillStyle = '#2457b3'; ctx.fillRect(x, y, w, c * 1.05);
    ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x, y, w, c * 0.4);
    ctx.fillStyle = INK; ctx.fillRect(x, y + c * 1.05 - c * 0.04, w, c * 0.08);
    ctx.restore();
    D.roundRect(ctx, x, y, w, h, r); ink(ctx, c * 0.1);
    if (title) T.text(ctx, title, x + w / 2, y + c * 0.55, c * 0.6, '#fff1cf', 'center');
  };
  /** une case de chiffre : fond blanc, étiquette en haut ; la valeur est écrite à chaque image par le moteur */
  T.drawStatBox = function (ctx, x, y, w, h, c, label) {
    D.roundRect(ctx, x, y + c * 0.1, w, h, c * 0.28); ctx.fillStyle = INK; ctx.fill();
    D.roundRect(ctx, x, y, w, h, c * 0.28); ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, c * 0.075);
    ctx.save(); ctx.globalAlpha = 0.9; T.text(ctx, label, x + w / 2, y + h * 0.27, c * 0.4, '#2457b3', 'center', true); ctx.restore();
  };

  /** du texte dans la police du jeu, avec ou sans contour d'encre */
  T.text = function (ctx, str, x, y, size, color, align, plain) {
    ctx.font = Math.round(size) + 'px ' + FONT;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    if (!plain) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.5, size * 0.24); ctx.strokeStyle = INK; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color || '#fff'; ctx.fillText(str, x, y);
  };

  /* ---------- la vignette de l'accueil : un puits dans le port, des caisses qui tombent ---------- */
  T.drawHubArt = function (ctx, w, h) {
    const s = Math.floor(h / 9.4), cols = 8, rows = 8, wx = Math.round(w / 2 - (cols * s) / 2), wy = Math.round(h - rows * s - s * 0.7);
    // fond du puits
    ctx.save();
    ctx.fillStyle = 'rgba(12,28,70,.78)'; ctx.fillRect(wx, wy, cols * s, rows * s);
    ctx.strokeStyle = 'rgba(190,215,255,.1)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let i = 1; i < cols; i++) { ctx.moveTo(wx + i * s, wy); ctx.lineTo(wx + i * s, wy + rows * s); }
    for (let j = 1; j < rows; j++) { ctx.moveTo(wx, wy + j * s); ctx.lineTo(wx + cols * s, wy + j * s); }
    ctx.stroke();
    ctx.restore();
    // le tas : trois rangées presque pleines
    const pile = ['.JJJ.LL.', 'IJTTTLLS', 'IIIIOOLS', 'ZZTOOLSS'];
    pile.forEach((row, j) => {
      const yy = wy + (rows - pile.length + j) * s;
      for (let i = 0; i < cols; i++) { const t = row[i]; if (t === '.') continue; ctx.save(); ctx.translate(wx + i * s, yy); drawBlock(ctx, s, t); ctx.restore(); }
    });
    // une pièce qui tombe, son fantôme, des étincelles
    T.drawPiece(ctx, 'L', 1, wx + 5 * s - s, wy + s * 0.6, s);
    const gb = T.bounds('T', 0);
    ctx.save(); ctx.globalAlpha = 0.55; T.drawPiece(ctx, 'T', 0, wx + 0 * s - gb.x0 * s, wy + (rows - 5) * s - gb.y0 * s, s, null); ctx.restore();
    // rails marinière
    [wx - s * 0.5, wx + cols * s].forEach((rx) => {
      ctx.save(); D.roundRect(ctx, rx, wy - s * 0.4, s * 0.5, rows * s + s * 1.1, s * 0.16); ctx.clip();
      for (let i = 0; i < rows * 2 + 4; i++) { ctx.fillStyle = i % 2 ? '#fffdf6' : '#243f86'; ctx.fillRect(rx, wy - s * 0.4 + i * s * 0.5, s * 0.5, s * 0.5 + 0.5); }
      ctx.restore();
      D.roundRect(ctx, rx, wy - s * 0.4, s * 0.5, rows * s + s * 1.1, s * 0.16); ink(ctx, s * 0.09);
    });
    D.roundRect(ctx, wx - s * 0.5, wy + rows * s, cols * s + s, s * 0.7, s * 0.16);
    ctx.fillStyle = D.lin(ctx, 0, wy + rows * s, 0, wy + rows * s + s * 0.7, [[0, '#e0a560'], [1, '#8a5a28']]); ctx.fill(); ink(ctx, s * 0.09);
    // les caisses suivantes, de chaque côté
    ctx.save(); ctx.translate(w * 0.15, h * 0.34); ctx.rotate(-0.28); T.drawPieceAt(ctx, 'I', 0, 0, 0, s * 0.95); ctx.restore();
    ctx.save(); ctx.translate(w * 0.84, h * 0.4); ctx.rotate(0.32); T.drawPieceAt(ctx, 'S', 0, 0, 0, s * 0.95); ctx.restore();
    ctx.save(); ctx.translate(w * 0.84, h * 0.76); ctx.rotate(-0.2); T.drawPieceAt(ctx, 'O', 0, 0, 0, s * 0.9); ctx.restore();
    D.sparkle(ctx, w * 0.3, h * 0.2, h * 0.07, '#fff', 0);
    D.sparkle(ctx, w * 0.72, h * 0.14, h * 0.05, '#fff', 0);
  };

  T.drawChip = function (ctx, x, y, size, rot, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    D.roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.22);
    ctx.fillStyle = color; ctx.fill(); ink(ctx, Math.max(1, size * 0.16));
    ctx.restore();
  };
})();
