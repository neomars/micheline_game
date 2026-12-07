/* Micheline — ornements bretons dessinés par le code : hermine, triskell, dentelle, rayures de marinière, gwenn-ha-du. */
(function () {
  'use strict';
  const MG = window.MG;
  const D = MG.draw, TAU = MG.util.TAU, INK = D.INK;
  const O = (MG.orn = {});

  /** moucheture d'hermine : goutte pointée vers le bas, surmontée de trois queues qui s'évasent ; carré de côté s centré en (x, y) */
  O.ermine = function (ctx, x, y, s, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 100, s / 100);
    ctx.fillStyle = col || INK;
    ctx.beginPath();                                      // corps
    ctx.moveTo(0, 52);
    ctx.bezierCurveTo(-30, 28, -28, -6, -13, -14);
    ctx.lineTo(13, -14);
    ctx.bezierCurveTo(28, -6, 30, 28, 0, 52);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();                                      // trois queues : une droite, deux qui s'écartent
    ctx.moveTo(-10, -8); ctx.quadraticCurveTo(-5, -32, 0, -56); ctx.quadraticCurveTo(5, -32, 10, -8); ctx.closePath();
    ctx.moveTo(-20, -4); ctx.quadraticCurveTo(-24, -28, -44, -40); ctx.quadraticCurveTo(-40, -10, -6, 0); ctx.closePath();
    ctx.moveTo(20, -4); ctx.quadraticCurveTo(24, -28, 44, -40); ctx.quadraticCurveTo(40, -10, 6, 0); ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  /** triskell : trois spirales en rotation, centré en (x, y), rayon r */
  O.triskell = function (ctx, x, y, r, col, lw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = col || INK;
    ctx.fillStyle = col || INK;
    ctx.lineWidth = lw || Math.max(2, r * 0.13);
    ctx.lineCap = 'round';
    for (let k = 0; k < 3; k++) {
      ctx.save();
      ctx.rotate((k * TAU) / 3 - Math.PI / 2);
      ctx.beginPath();
      const n = 22;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const a = t * 3.7;                                 // angle de la spirale
        const rr = r * (0.1 + 0.9 * Math.pow(t, 0.8));
        const px = Math.cos(a) * rr + r * 0.1 * Math.sin(t * 2), py = -Math.sin(a) * rr;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Math.cos(3.7) * r + r * 0.1 * Math.sin(2), -Math.sin(3.7) * r, ctx.lineWidth * 0.95, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  };

  /** bordure de dentelle : festons (demi-cercles) sur la largeur w, ouverts vers le bas, dont le haut est en (x, y) */
  O.lace = function (ctx, x, y, w, r, fill, line) {
    const n = Math.max(2, Math.round(w / (r * 2)));
    const rr = w / n / 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    for (let i = n - 1; i >= 0; i--) ctx.arc(x + rr * (2 * i + 1), y, rr, 0, Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (line) { ctx.lineWidth = Math.max(1.5, rr * 0.22); ctx.strokeStyle = line; ctx.lineJoin = 'round'; ctx.stroke(); }
  };

  /** rangée d'hermines : fond crème, mouchetures en quinconce (dessinée dans un contexte déjà dimensionné) */
  O.ermineRow = function (ctx, cssW, cssH, bg, fg) {
    ctx.fillStyle = bg || '#fffdf6';
    ctx.fillRect(0, 0, cssW, cssH);
    const s = cssH * 0.92;
    const step = s * 1.05;
    for (let x = step * 0.5, i = 0; x < cssW + step; x += step, i++) O.ermine(ctx, x, cssH * 0.52 + (i % 2 ? -cssH * 0.04 : cssH * 0.04), s * 0.8, fg || INK);
  };
  /** bandeau d'hermines (peint dans un canvas DOM) */
  O.ermineBand = function (canvas, cssW, cssH, bg, fg) {
    D.paintInto(canvas, cssW, cssH, (ctx) => O.ermineRow(ctx, cssW, cssH, bg, fg));
  };


  /** guirlande de fanions aux couleurs de la Bretagne, accrochée aux deux coins du haut et qui s'affaisse au milieu (canvas de w × h px) */
  O.bunting = function (ctx, w, h) {
    const sag = h * 0.3, y0 = h * 0.07, fh = h * 0.52;
    const n = Math.max(7, Math.round(w / (h * 0.62)));
    const pt = (t) => ({ x: t * w, y: y0 + Math.sin(t * Math.PI) * sag });
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const cols = ['#e23b2e', '#fffdf6', '#2457b3', '#ffc928'];
    for (let i = 0; i < n; i++) {
      const a = pt((i + 0.1) / n), b = pt((i + 0.9) / n);
      const apex = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + fh };
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(apex.x, apex.y); ctx.closePath();
      if (i % 4 === 3) {                                  // un fanion gwenn-ha-du sur quatre
        ctx.save(); ctx.clip();
        const sh = fh / 5;
        for (let k = 0; k < 9; k++) { ctx.fillStyle = k % 2 ? '#fffdf6' : '#14141c'; ctx.fillRect(a.x - 2, Math.min(a.y, b.y) + (k - 1) * sh * 0.62, b.x - a.x + 4, sh * 0.62 + 0.6); }
        ctx.restore();
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(apex.x, apex.y); ctx.closePath();
      } else { ctx.fillStyle = cols[i % 4]; ctx.fill(); }
      ctx.lineWidth = Math.max(2, h * 0.04); ctx.strokeStyle = INK; ctx.stroke();
    }
    ctx.beginPath();
    for (let i = 0; i <= 48; i++) { const q = pt(i / 48); i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y); }
    ctx.lineWidth = Math.max(2.5, h * 0.05); ctx.strokeStyle = INK; ctx.stroke();
  };

  /** bandeau gwenn-ha-du : 9 rayures noires et blanches, canton d'hermines (peint dans un canvas DOM) */
  O.gwennHaDu = function (canvas, cssW, cssH) {
    D.paintInto(canvas, cssW, cssH, (ctx) => {
      const sh = cssH / 9;
      for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 2 ? '#fffdf6' : '#14141c'; ctx.fillRect(0, i * sh, cssW, sh + 0.5); }
      const cw = sh * 5, ch = sh * 5;
      ctx.fillStyle = '#fffdf6';
      ctx.fillRect(0, 0, cw, ch);
      for (let r = 0; r < 2; r++) for (let q = 0; q < 2; q++) O.ermine(ctx, sh * (1.25 + q * 2.5), sh * (1.25 + r * 2.5), sh * 2.1, '#14141c');
      ctx.strokeStyle = INK; ctx.lineWidth = Math.max(2, sh * 0.35); ctx.strokeRect(0, 0, cssW, cssH);
    });
  };
})();
