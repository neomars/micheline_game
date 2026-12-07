/* Tranch'Breizh — atlas de sprites (rastérisés à la taille de l'écran) et moitiés tranchées. */
(function () {
  'use strict';
  const MG = window.MG;
  const D = MG.draw;

  const SP = (MG.sprites = { R: 50, dpr: 1, css: 0, px: 0, map: {}, pool: [] });

  /** (re)construit tous les sprites pour un rayon R (px CSS) et un DPR donnés */
  SP.build = function (R, dpr) {
    SP.R = R;
    SP.dpr = dpr;
    SP.css = Math.ceil(R * 2 * 1.32);
    SP.px = Math.ceil(SP.css * dpr);
    SP.map = {};
    SP.pool.length = 0;
    MG.products.all.forEach((p) => {
      const c = document.createElement('canvas');
      c.width = c.height = SP.px;
      const ctx = c.getContext('2d');
      ctx.translate(SP.px / 2, SP.px / 2);
      const k = ((R * dpr) / 100) * 1.08;
      ctx.scale(k, k);
      p.draw(ctx);
      SP.map[p.id] = c;
    });
  };

  function acquire() {
    const c = SP.pool.pop();
    if (c && c.width === SP.px) return c;
    const n = document.createElement('canvas');
    n.width = n.height = SP.px;
    return n;
  }
  SP.release = function (c) {
    if (c && c.width === SP.px && SP.pool.length < 90) SP.pool.push(c);
  };

  /**
   * Cuit une moitié : le sprite tourné de `rot`, coupé par la droite de normale (nx,ny)
   * située à la distance d (px CSS) du centre ; side = +1 / −1 choisit le côté gardé.
   */
  SP.bakeHalf = function (id, rot, nx, ny, d, side, flesh) {
    const c = acquire();
    const ctx = c.getContext('2d');
    const S = SP.px, dpr = SP.dpr;
    const dp = d * dpr;
    const tx = -ny, ty = nx;
    const L = S * 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.beginPath();
    ctx.moveTo(nx * dp + tx * L, ny * dp + ty * L);
    ctx.lineTo(nx * dp - tx * L, ny * dp - ty * L);
    ctx.lineTo(nx * dp - tx * L + nx * side * L, ny * dp - ty * L + ny * side * L);
    ctx.lineTo(nx * dp + tx * L + nx * side * L, ny * dp + ty * L + ny * side * L);
    ctx.closePath();
    ctx.clip();
    ctx.rotate(rot);
    ctx.drawImage(SP.map[id], -S / 2, -S / 2);
    ctx.restore();

    // la tranche : bande de chair claire, trait d'encre, reflet
    ctx.save();
    ctx.translate(S / 2, S / 2);
    ctx.globalCompositeOperation = 'source-atop';
    const band = SP.R * 0.13 * dpr;
    ctx.fillStyle = flesh || '#fff';
    ctx.beginPath();
    ctx.moveTo(nx * dp + tx * L, ny * dp + ty * L);
    ctx.lineTo(nx * dp - tx * L, ny * dp - ty * L);
    ctx.lineTo(nx * (dp + side * band) - tx * L, ny * (dp + side * band) - ty * L);
    ctx.lineTo(nx * (dp + side * band) + tx * L, ny * (dp + side * band) + ty * L);
    ctx.closePath();
    ctx.fill();
    ctx.lineCap = 'butt';
    ctx.strokeStyle = D.INK;
    ctx.lineWidth = Math.max(3, SP.R * 0.12 * dpr);
    ctx.beginPath();
    ctx.moveTo(nx * dp + tx * L, ny * dp + ty * L);
    ctx.lineTo(nx * dp - tx * L, ny * dp - ty * L);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = Math.max(1.5, SP.R * 0.035 * dpr);
    const o = dp + side * band * 0.9;
    ctx.beginPath();
    ctx.moveTo(nx * o + tx * L, ny * o + ty * L);
    ctx.lineTo(nx * o - tx * L, ny * o - ty * L);
    ctx.stroke();
    ctx.restore();
    return c;
  };
})();
