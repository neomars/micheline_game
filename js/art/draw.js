/* Micheline — outils de dessin « feutre épais » partagés par tous les décors et sprites. */
(function () {
  'use strict';
  const MG = window.MG;
  const TAU = MG.util.TAU;
  /* encre bleu marine : le « trait de feutre » de tout le jeu ; boost = épaisseur des contours (1 = trait d'origine) */
  const INK = '#12244a';

  const D = (MG.draw = { INK, boost: 1.22 });

  D.stroke = function (ctx, lw, col) {
    ctx.lineWidth = (lw == null ? 6 : lw) * D.boost;
    ctx.strokeStyle = col || INK;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  };

  /** remplit puis contourne le chemin courant */
  D.fillStroke = function (ctx, fill, lw, col) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw !== 0) D.stroke(ctx, lw == null ? 6 : lw, col);
  };

  D.ellipse = function (ctx, x, y, rx, ry, rot) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot || 0, 0, TAU);
  };
  D.circle = function (ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, Math.max(0, r), 0, TAU);
  };
  D.roundRect = function (ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  D.lin = function (ctx, x0, y0, x1, y1, stops) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  };
  D.rad = function (ctx, x0, y0, r0, x1, y1, r1, stops) {
    const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1);
    for (let i = 0; i < stops.length; i++) g.addColorStop(stops[i][0], stops[i][1]);
    return g;
  };

  /** reflet blanc brillant, typique du dessin animé */
  D.shine = function (ctx, x, y, rx, ry, rot, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 0.6 : alpha;
    ctx.fillStyle = '#fff';
    D.ellipse(ctx, x, y, rx, ry, rot == null ? -0.6 : rot);
    ctx.fill();
    ctx.restore();
  };

  /** courbe lisse fermée à travers des points */
  D.smooth = function (ctx, pts) {
    const n = pts.length;
    ctx.beginPath();
    const mx = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let m0 = mx(pts[n - 1], pts[0]);
    ctx.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const m = mx(p, q);
      ctx.quadraticCurveTo(p[0], p[1], m[0], m[1]);
    }
    ctx.closePath();
  };

  /** étoile à n branches */
  D.star = function (ctx, x, y, r1, r2, n, rot) {
    ctx.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (rot || -Math.PI / 2) + (i * Math.PI) / n;
      const r = i % 2 ? r2 : r1;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
  };

  /** brillance à 4 branches (étincelle) */
  D.sparkle = function (ctx, x, y, r, fill, lw) {
    ctx.beginPath();
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y);
    ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.closePath();
    D.fillStroke(ctx, fill || '#fff', lw == null ? 0 : lw);
  };

  /** blob irrégulier (éclaboussures, rochers…) */
  D.blob = function (ctx, cx, cy, r, wob, n, seed) {
    const rnd = MG.util.rng(seed || 1);
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rr = r * (1 + (rnd() - 0.5) * 2 * wob);
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    D.smooth(ctx, pts);
  };

  /** pastille de cristaux de sel : petit cube blanc */
  D.saltCube = function (ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    D.roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.22);
    D.fillStroke(ctx, '#ffffff', 2.4, 'rgba(20,41,90,0.8)');
    ctx.fillStyle = 'rgba(160,190,210,0.55)';
    ctx.fillRect(s * 0.05, s * 0.05, s * 0.3, s * 0.3);
    ctx.restore();
  };

  /**
   * Autocollant : ajoute, derrière ce qui est déjà dessiné sur le canvas, un contour clair (largeur w en pixels du canvas)
   * et une ombre portée franche. Les produits se détachent ainsi de n'importe quel décor, de jour comme de nuit.
   */
  let haloTmp = null;
  D.halo = function (canvas, w, color, shadow) {
    const S = canvas.width, Hh = canvas.height;
    if (!haloTmp || haloTmp.width !== S || haloTmp.height !== Hh) { haloTmp = document.createElement('canvas'); haloTmp.width = S; haloTmp.height = Hh; }
    const t = haloTmp.getContext('2d');
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, S, Hh);
    t.drawImage(canvas, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = color || '#fffaf0';
    t.fillRect(0, 0, S, Hh);
    const c = canvas.getContext('2d');
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'destination-over';
    const n = 14;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; c.drawImage(haloTmp, Math.cos(a) * w, Math.sin(a) * w); }
    for (let i = 0; i < n / 2; i++) { const a = ((i + 0.5) / (n / 2)) * TAU; c.drawImage(haloTmp, Math.cos(a) * w * 0.55, Math.sin(a) * w * 0.55); }
    if (shadow) {
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = shadow;
      t.fillRect(0, 0, S, Hh);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c.drawImage(haloTmp, Math.cos(a) * w * 0.8 + w * 0.5, Math.sin(a) * w * 0.8 + w * 1.15); }
    }
    c.restore();
  };

  /** Crée un canvas HTML dimensionné pour le DPR et renvoie {canvas, ctx} avec l'échelle appliquée. */
  D.makeCanvas = function (w, h, dpr) {
    dpr = dpr || Math.min(2, window.devicePixelRatio || 1);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(w * dpr));
    c.height = Math.max(1, Math.ceil(h * dpr));
    const ctx = c.getContext('2d');
    ctx.scale(dpr, dpr);
    return { canvas: c, ctx, dpr, w, h };
  };

  /** Dessine une fonction d'art (repère −100..100) dans un canvas DOM existant, centrée. */
  D.paintInto = function (canvas, cssW, cssH, drawFn, unit) {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.ceil(cssW * dpr);
    canvas.height = Math.ceil(cssH * dpr);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    drawFn(ctx, cssW, cssH);
    return ctx;
  };
})();
