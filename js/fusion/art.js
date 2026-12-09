/* Micheline — jeu 4 « Fusion'Breizh » : l'art. Douze tuiles (huit produits bretons, les trois coiffes, le Mont-Saint-Michel), chacune sur sa carte de couleur
   avec son numéro dans un cartouche ; le plateau (cadre de marinière, guirlande), les panneaux et la vignette de l'accueil.
   Tout est au même feutre épais, encre bleu marine, que le reste du jeu. Les tuiles sont mises en cache (T.build) à la taille de l'écran. */
(function () {
  'use strict';
  const MG = window.MG;
  const D = MG.draw, U = MG.util, TAU = U.TAU, INK = D.INK;
  const F = (MG.fusion = MG.fusion || {});
  const T = (F.art = { ts: 0, dpr: 1, tiles: {} });
  const FONT = "'Lilita One','Arial Rounded MT Bold','Trebuchet MS',system-ui,sans-serif";
  T.FONT = FONT;
  const TOP = 17;                                              // au-delà de 2^17 on garde la même image (le numéro, lui, change)

  /* la carte de chaque tuile : une couleur par produit (le dessin du produit se détache dessus) */
  T.COLORS = [null,
    { base: '#ffe27a', light: '#fff4b8', dark: '#e0b030' },    //    2  pomme à cidre
    { base: '#ffb3c1', light: '#ffdde4', dark: '#e0708a' },    //    4  fraise de Plougastel
    { base: '#9fdc82', light: '#d6f5c4', dark: '#58a844' },    //    8  chou-fleur
    { base: '#e7b0dc', light: '#f9ddf3', dark: '#b060a2' },    //   16  oignon rosé
    { base: '#a6dcf0', light: '#daf4fc', dark: '#4e9cc0' },    //   32  sardine
    { base: '#ffbb6e', light: '#ffe2b4', dark: '#e07e20' },    //   64  moule
    { base: '#86e3d0', light: '#c9f8ef', dark: '#34a890' },    //  128  huître
    { base: '#ff8a6a', light: '#ffc6b6', dark: '#cc4a30' },    //  256  tourteau
    { base: '#e3a566', light: '#f8d9ae', dark: '#a06a2c' },    //  512  coiffe de bronze
    { base: '#cfd8e6', light: '#f4f7fc', dark: '#8794ac' },    // 1024  coiffe d'argent
    { base: '#ffd64d', light: '#fff3ae', dark: '#d79a00' },    // 2048  coiffe d'or
    { base: '#7f8cf0', light: '#bcc5ff', dark: '#474db4' },    // 4096  Mont-Saint-Michel
  ];
  const PRODUCT = [null, 'pomme', 'fraise', 'chou', 'oignon', 'sardine', 'moule', 'huitre', 'tourteau'];
  const TIER = { 9: 'bronze', 10: 'silver', 11: 'gold' };
  /* les trois lieux : le voile sombre posé sur le décor, le fond du plateau */
  T.THEMES = {
    cancale: { veil: 'rgba(16,36,86,.34)', board: 'rgba(12,28,70,.84)' },
    stmalo: { veil: 'rgba(14,30,72,.36)', board: 'rgba(14,26,66,.84)' },
    mont: { veil: 'rgba(20,24,70,.38)', board: 'rgba(16,20,62,.86)' },
  };

  const lw = (s) => Math.max(1.3, s * 0.085);
  function ink(ctx, w, col) { ctx.lineWidth = w; ctx.strokeStyle = col || INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }

  /** du texte dans la police du jeu, avec ou sans contour d'encre */
  T.text = function (ctx, str, x, y, size, color, align, plain) {
    ctx.font = Math.round(size) + 'px ' + FONT;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    if (!plain) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.5, size * 0.24); ctx.strokeStyle = INK; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color || '#fff'; ctx.fillText(str, x, y);
  };

  /* ---------- les images des tuiles : dessinées dans un carré de côté s ---------- */
  function productArt(ctx, s, k) {
    const p = MG.products && MG.products.byId[PRODUCT[k]];
    if (!p) return;
    ctx.save();
    D.circle(ctx, s * 0.5, s * 0.41, s * 0.335); ctx.fillStyle = 'rgba(255,255,255,.34)'; ctx.fill();
    ctx.translate(s * 0.5, s * 0.41);
    const sc = (s * 0.62) / 216;
    ctx.scale(sc, sc);
    p.draw(ctx);
    ctx.restore();
  }
  function coiffeArt(ctx, s, k, t) {
    D.circle(ctx, s * 0.5, s * 0.41, s * 0.335); ctx.fillStyle = 'rgba(255,255,255,.34)'; ctx.fill();
    MG.art.coiffe(ctx, s * 0.5, s * 0.625, s * 0.53, TIER[k], { lw: 7.5, t });
  }
  /** le Mont-Saint-Michel : le rocher, ses maisons et ses remparts, l'abbatiale et sa flèche dorée, la mer autour */
  function montArt(ctx, s, e, t) {
    ctx.save(); ctx.scale(s / 100, s / 100);
    // lueur du ciel
    ctx.fillStyle = D.rad(ctx, 50, 44, 3, 50, 44, 58, [[0, 'rgba(255,244,196,.95)'], [0.5, 'rgba(255,232,170,.35)'], [1, 'rgba(255,232,170,0)']]); ctx.fillRect(0, 0, 100, 100);
    // la mer
    ctx.fillStyle = D.lin(ctx, 0, 60, 0, 100, [[0, '#7cc4f0'], [1, '#2f72c8']]); ctx.fillRect(0, 60, 100, 44);
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
    [[4, 68, 24], [72, 70, 24], [10, 80, 30], [62, 84, 30]].forEach((q) => { ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.quadraticCurveTo(q[0] + q[2] * 0.25, q[1] - 2.4, q[0] + q[2] * 0.5, q[1]); ctx.quadraticCurveTo(q[0] + q[2] * 0.75, q[1] + 2.4, q[0] + q[2], q[1]); ctx.stroke(); });
    // le rocher (réduit : le cartouche du numéro cache le bas de la tuile)
    ctx.save(); ctx.translate(50, 62); ctx.scale(0.76, 0.76); ctx.translate(-50, -77);
    ctx.beginPath(); ctx.moveTo(6, 70); ctx.bezierCurveTo(16, 62, 26, 54, 34, 44); ctx.bezierCurveTo(40, 36, 45, 31, 50, 30); ctx.bezierCurveTo(55, 31, 60, 36, 66, 44); ctx.bezierCurveTo(74, 54, 84, 62, 94, 70);
    ctx.bezierCurveTo(80, 75, 60, 77, 50, 77); ctx.bezierCurveTo(40, 77, 20, 75, 6, 70); ctx.closePath();
    ctx.fillStyle = D.lin(ctx, 0, 30, 0, 77, [[0, '#d9c9aa'], [0.6, '#b49c78'], [1, '#85704f']]); ctx.fill(); ink(ctx, 2.4);
    // remparts : deux arcs de pierre
    ctx.strokeStyle = 'rgba(70,50,28,.55)'; ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(15, 66); ctx.quadraticCurveTo(50, 52, 85, 66); ctx.moveTo(26, 56); ctx.quadraticCurveTo(50, 46, 74, 56); ctx.stroke();
    // les maisons, toits roux
    [[22, 61, 8.5, 7], [32, 54, 8, 6.5], [60, 54, 8, 6.5], [70, 61, 8.5, 7], [44, 64, 8, 7], [53, 66, 7.5, 6.5]].forEach((h) => {
      ctx.beginPath(); ctx.rect(h[0], h[1], h[2], h[3]); ctx.fillStyle = '#f6ecd6'; ctx.fill(); ink(ctx, 1.4);
      ctx.beginPath(); ctx.moveTo(h[0] - 1.2, h[1]); ctx.lineTo(h[0] + h[2] / 2, h[1] - h[3] * 0.62); ctx.lineTo(h[0] + h[2] + 1.2, h[1]); ctx.closePath(); ctx.fillStyle = '#d9603b'; ctx.fill(); ink(ctx, 1.4);
    });
    // l'abbatiale, sa flèche et l'archange doré
    ctx.beginPath(); ctx.rect(42, 31, 16, 14); ctx.fillStyle = '#f0e3c4'; ctx.fill(); ink(ctx, 1.8);
    ctx.beginPath(); ctx.moveTo(40.5, 31); ctx.lineTo(50, 24); ctx.lineTo(59.5, 31); ctx.closePath(); ctx.fillStyle = '#7e93bd'; ctx.fill(); ink(ctx, 1.8);
    ctx.beginPath(); ctx.moveTo(46, 24); ctx.lineTo(50, 7); ctx.lineTo(54, 24); ctx.closePath(); ctx.fillStyle = '#9fb2d6'; ctx.fill(); ink(ctx, 1.8);
    ctx.beginPath(); ctx.rect(47.6, 34, 4.8, 8); ctx.fillStyle = '#6d5a8a'; ctx.fill(); ink(ctx, 1.1);
    D.circle(ctx, 50, 5.6, 2.8); ctx.fillStyle = '#ffd34d'; ctx.fill(); ink(ctx, 1.2);
    ctx.restore();
    ctx.restore();
    if (e >= 13) {                                              // au-delà du 4096 : le Mont brille
      const tt = t || 0;
      [[16, 16, 0], [86, 22, 1.8], [78, 50, 3.1], [20, 44, 4.4]].forEach((p) => { const k = 0.5 + 0.5 * Math.sin(tt * 3.2 + p[2]); D.sparkle(ctx, s * p[0] / 100, s * p[1] / 100, s * (0.05 + 0.06 * k), '#ffffff', 0); });
    }
  }

  /** le cartouche du numéro, en bas de la tuile */
  function pill(ctx, s, text) {
    const fs = s * (text.length > 3 ? 0.195 : 0.225);
    ctx.font = Math.round(fs) + 'px ' + FONT;
    const tw = ctx.measureText(text).width, pw = Math.max(s * 0.4, tw + s * 0.2), ph = s * 0.25;
    const px = (s - pw) / 2, py = s - ph - s * 0.055 - lw(s) * 0.5;
    D.roundRect(ctx, px, py, pw, ph, ph / 2); ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, Math.max(1.2, s * 0.045));
    T.text(ctx, text, s / 2, py + ph * 0.55, fs, '#1c3472', 'center', true);
  }

  /** une tuile de valeur 2^e, dessinée dans le carré (0, 0)–(s, s) du contexte ; o.t = le temps (pour les étincelles), o.white = voile blanc */
  function drawTile(ctx, s, e, o) {
    o = o || {};
    const k = Math.min(e, F.MAXE), C = T.COLORS[k], w = lw(s), x = w / 2, y = w / 2, side = s - w, r = s * 0.2;
    ctx.save();
    D.roundRect(ctx, x, y, side, side, r);
    ctx.fillStyle = D.lin(ctx, 0, y, 0, y + side, [[0, C.light], [0.42, C.base], [1, C.dark]]);
    ctx.fill();
    ctx.save();
    D.roundRect(ctx, x, y, side, side, r); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.10)'; ctx.fillRect(x, y + side * 0.84, side, side * 0.16);
    ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x, y, side, side * 0.12);
    D.shine(ctx, s * 0.24, s * 0.2, s * 0.12, s * 0.055, -0.7, 0.55);
    if (k <= 8) productArt(ctx, s, k);
    else if (k <= 11) coiffeArt(ctx, s, k, o.t);
    else montArt(ctx, s, e, o.t);
    ctx.restore();
    D.roundRect(ctx, x, y, side, side, r); ink(ctx, w);
    if (e >= 13) { D.roundRect(ctx, x + w * 0.9, y + w * 0.9, side - w * 1.8, side - w * 1.8, r * 0.8); ink(ctx, Math.max(1.2, w * 0.5), '#ffd34d'); }
    pill(ctx, s, F.labelOf(e));
    if (o.white) { D.roundRect(ctx, x, y, side, side, r); ctx.fillStyle = 'rgba(255,255,255,' + o.white + ')'; ctx.fill(); }
    ctx.restore();
  }
  T.drawTile = drawTile;

  /* ---------- tuiles mises en cache : une par valeur, à la taille de l'écran ---------- */
  function sprite(size, dpr, fn) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = Math.max(1, Math.ceil(size * dpr));
    const ctx = cv.getContext('2d');
    ctx.scale(cv.width / size, cv.width / size);
    fn(ctx);
    return cv;
  }
  /** (re)prépare le cache pour des tuiles de ts pixels CSS de côté */
  T.build = function (ts, dpr) {
    if (T.ts === ts && T.dpr === dpr) return;
    T.ts = ts; T.dpr = dpr; T.tiles = {};
  };
  /** l'image de la tuile d'exposant e (construite à la première demande) */
  T.tile = function (e) {
    const k = Math.max(1, Math.min(e, TOP));
    return T.tiles[k] || (T.tiles[k] = sprite(T.ts, T.dpr, (ctx) => drawTile(ctx, T.ts, k)));
  };

  /* ---------- le plateau : cadre de marinière, fond, cases vides, guirlande ---------- */
  /** (x, y) = coin haut-gauche de la grille n × n ; c = côté d'une case ; ts = côté d'une tuile (un peu moins : l'écart se voit) */
  T.drawBoard = function (ctx, x, y, nx, ny, c, ts, themeId) {
    const th = T.THEMES[themeId] || T.THEMES.cancale, W = nx * c, H = ny * c, fr = c * 0.34, ox = x - fr, oy = y - fr, ow = W + 2 * fr, oh = H + 2 * fr, rad = c * 0.42;
    // une ombre d'encre dessous
    D.roundRect(ctx, ox, oy + c * 0.14, ow, oh, rad); ctx.fillStyle = INK; ctx.fill();
    // le cadre : rayures de marinière
    ctx.save();
    D.roundRect(ctx, ox, oy, ow, oh, rad); ctx.clip();
    const sh = c * 0.3;
    for (let i = 0; i * sh < oh + sh; i++) { ctx.fillStyle = i % 2 ? '#fffdf6' : '#243f86'; ctx.fillRect(ox, oy + i * sh, ow, sh + 0.6); }
    ctx.restore();
    D.roundRect(ctx, ox, oy, ow, oh, rad); ink(ctx, c * 0.1);
    // le fond sombre, puis les cases
    D.roundRect(ctx, x - c * 0.05, y - c * 0.05, W + c * 0.1, H + c * 0.1, c * 0.2); ctx.fillStyle = '#0c1c46'; ctx.fill(); ink(ctx, c * 0.07);
    D.roundRect(ctx, x - c * 0.05, y - c * 0.05, W + c * 0.1, H + c * 0.1, c * 0.2); ctx.fillStyle = th.board; ctx.fill();
    const g = (c - ts) / 2;
    ctx.fillStyle = 'rgba(190,215,255,.11)';
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { D.roundRect(ctx, x + i * c + g, y + j * c + g, ts, ts, ts * 0.2); ctx.fill(); }
    // la guirlande de fanions
    ctx.save(); ctx.translate(ox, oy - c * 1.0); MG.orn.bunting(ctx, ow, c * 1.0); ctx.restore();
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
    if (title) {
      ctx.fillStyle = '#2457b3'; ctx.fillRect(x, y, w, c * 1.05);
      ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x, y, w, c * 0.4);
      ctx.fillStyle = INK; ctx.fillRect(x, y + c * 1.05 - c * 0.04, w, c * 0.08);
    }
    ctx.restore();
    D.roundRect(ctx, x, y, w, h, r); ink(ctx, c * 0.1);
    if (title) T.text(ctx, title, x + w / 2, y + c * 0.55, c * 0.6, '#fff1cf', 'center');
  };
  /** une case de chiffre : fond blanc, étiquette en haut ; la valeur est écrite à chaque image par le moteur */
  T.drawStatBox = function (ctx, x, y, w, h, c, label) {
    D.roundRect(ctx, x, y + c * 0.1, w, h, c * 0.28); ctx.fillStyle = INK; ctx.fill();
    D.roundRect(ctx, x, y, w, h, c * 0.28); ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, c * 0.075);
    ctx.save(); ctx.globalAlpha = 0.9; T.text(ctx, label, x + w / 2, y + h * 0.27, Math.min(c * 0.4, w * 0.2), '#2457b3', 'center', true); ctx.restore();
  };

  /* ---------- la vignette de l'accueil : la chaîne complète, des pommes au Mont, rangée en serpent sur un plateau ---------- */
  T.drawHubArt = function (ctx, w, h) {
    const nx = 4, ny = 3, c = Math.floor(Math.min((h - 14) / (ny + 1.35), (w - 10) / (nx + 0.9))), ts = c - Math.max(2, Math.round(c * 0.07));
    const bw = nx * c, bh = ny * c, x = Math.round(w / 2 - bw / 2), y = Math.round(h - bh - c * 0.55);
    T.drawBoard(ctx, x, y, nx, ny, c, ts, 'cancale');
    const snake = [[12, 11, 10, 9], [5, 6, 7, 8], [4, 3, 2, 1]];
    const g = (c - ts) / 2;
    snake.forEach((row, j) => row.forEach((e, i) => { ctx.save(); ctx.translate(x + i * c + g, y + j * c + g); drawTile(ctx, ts, e); ctx.restore(); }));
    D.sparkle(ctx, x + c * 0.15, y - c * 0.3, c * 0.42, '#fff', 0);
    D.sparkle(ctx, x + bw - c * 0.1, y + c * 0.05, c * 0.3, '#fff', 0);
    D.sparkle(ctx, x - c * 0.1, y + bh - c * 0.4, c * 0.26, '#fff', 0);
  };

  /** un éclat qui vole (fusion, victoire) */
  T.drawChip = function (ctx, x, y, size, rot, color) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    D.roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.22);
    ctx.fillStyle = color; ctx.fill(); ink(ctx, Math.max(1, size * 0.16));
    ctx.restore();
  };
})();
