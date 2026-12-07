/* Micheline — les trois décors, façon affiche de tourisme (aplats, trames de points, grand soleil, contours bleu marine) :
   Cancale à l'aube (bronze), Saint-Malo au couchant (argent), le Mont-Saint-Michel illuminé la nuit (or). */
(function () {
  'use strict';
  const MG = window.MG;
  const D = MG.draw, U = MG.util, TAU = U.TAU, INK = D.INK;
  const S = (MG.scenes = {});

  /* ======================================================================
     Petits outils partagés
     ====================================================================== */
  function layer(W, H, dpr, fn) {
    const o = D.makeCanvas(W, H, dpr);
    fn(o.ctx);
    return o.canvas;
  }
  const glowCache = {};
  function glow(color, r) {
    const key = color + '|' + r;
    if (glowCache[key]) return glowCache[key];
    const o = D.makeCanvas(r * 2, r * 2, 1);
    o.ctx.fillStyle = D.rad(o.ctx, r, r, 0, r, r, r, [[0, color], [1, 'rgba(255,255,255,0)']]);
    o.ctx.fillRect(0, 0, r * 2, r * 2);
    return (glowCache[key] = o.canvas);
  }
  /** remplit puis contourne le chemin courant avec l'encre bleu marine (épaisseur exacte, sans le boost des sprites) */
  function fs(c, fill, lw, col) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (lw) { c.lineWidth = lw; c.strokeStyle = col || INK; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
  }
  function line(c, lw, col) { c.lineWidth = lw; c.strokeStyle = col || INK; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }

  /** points de trame : rangées en quinconce, les points grossissent de ya à yb (transition douce entre deux aplats) */
  function dots(c, W, ya, yb, color, s) {
    c.fillStyle = color;
    const rh = s * 0.866;
    const rows = Math.ceil((yb - ya) / rh);
    c.beginPath();
    for (let r = 0; r < rows; r++) {
      const y = ya + r * rh + rh * 0.5, f = (y - ya) / (yb - ya);
      const rad = s * 0.62 * f;
      if (rad < 0.35) continue;
      for (let x = -s + (r % 2) * s * 0.5; x < W + s; x += s) { c.moveTo(x + rad, y); c.arc(x, y, rad, 0, TAU); }
    }
    c.fill();
  }
  /** ciel ou mer en bandes de couleur franches, avec trame de points entre deux bandes */
  function bands(c, W, y0, y1, stops, u) {
    const hgt = y1 - y0;
    let y = y0;
    stops.forEach((st) => {
      const ye = y0 + hgt * st[1];
      c.fillStyle = st[0];
      c.fillRect(0, y, W, ye - y + 1);
      y = ye;
    });
    y = y0;
    for (let i = 0; i < stops.length - 1; i++) {
      const ye = y0 + hgt * stops[i][1];
      const ht = Math.min(u * 3.4, (ye - y) * 0.7);
      dots(c, W, ye - ht, ye, stops[i + 1][0], u * 0.95);
      y = ye;
    }
  }
  function sunburst(c, x, y, W, H, col, n, alpha, rot) {
    const L = Math.hypot(W, H);
    c.save();
    c.globalAlpha = alpha;
    c.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const a0 = rot + (i / n) * TAU, a1 = a0 + TAU / n / 2;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a0) * L, y + Math.sin(a0) * L);
      c.lineTo(x + Math.cos(a1) * L, y + Math.sin(a1) * L);
      c.closePath();
      c.fill();
    }
    c.restore();
  }
  function disc(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fillStyle = fill; c.fill(); }
  /** grain de sérigraphie : petits points clairs et sombres semés au hasard */
  function grain(c, W, H, seed) {
    const rnd = U.rng(seed || 5), n = Math.round((W * H) / 150);
    for (const col of ['rgba(255,255,255,0.075)', 'rgba(18,36,74,0.07)']) {
      c.fillStyle = col;
      c.beginPath();
      for (let i = 0; i < n / 2; i++) { const s = 1 + rnd() * 1.5; c.rect(rnd() * W, rnd() * H, s, s); }
      c.fill();
    }
  }
  function cloud(w, h, top, bot) {
    const o = D.makeCanvas(w, h, 1), c = o.ctx;
    const bumps = [[0.2, 0.62, 0.2], [0.38, 0.42, 0.26], [0.6, 0.46, 0.24], [0.8, 0.62, 0.19], [0.5, 0.7, 0.28]];
    c.fillStyle = top;
    bumps.forEach((b) => { c.beginPath(); c.arc(b[0] * w, b[1] * h, b[2] * h, 0, TAU); c.fill(); });
    c.fillRect(0.2 * w, 0.62 * h, 0.6 * w, 0.3 * h);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = bot;
    c.fillRect(0, h * 0.72, w, h * 0.4);
    return o.canvas;
  }
  function gull(ctx, x, y, s, flap, col) {
    ctx.beginPath();
    ctx.moveTo(x - s, y + flap * s * 0.15);
    ctx.quadraticCurveTo(x - s * 0.5, y - flap * s * 0.55, x, y);
    ctx.quadraticCurveTo(x + s * 0.5, y - flap * s * 0.55, x + s, y + flap * s * 0.15);
    line(ctx, Math.max(2, s * 0.2), col || INK);
  }
  /** maison de granit bretonne : mur, toit d'ardoise, cheminée, fenêtres à volets ; o = {wall, roof, shutter, lit, door} */
  function house(c, x, yb, w, h, o) {
    const lw = Math.max(1.8, w * 0.04);
    const rh = o.roofH || h * 0.62;
    if (o.chimney !== false) { c.beginPath(); c.rect(x + w * 0.66, yb - h - rh * 0.95, w * 0.12, rh * 0.6); fs(c, o.wall, lw); }
    c.beginPath(); c.rect(x, yb - h, w, h); fs(c, o.wall, lw);
    c.save();
    c.beginPath(); c.rect(x, yb - h, w, h); c.clip();
    c.strokeStyle = 'rgba(18,36,74,0.18)'; c.lineWidth = 1;
    for (let r = 1; r < 6; r++) {
      const yy = yb - h + (h * r) / 6;
      c.beginPath(); c.moveTo(x, yy); c.lineTo(x + w, yy); c.stroke();
      for (let cx = (r % 2) * w * 0.1; cx < w; cx += w * 0.2) { c.beginPath(); c.moveTo(x + cx, yy); c.lineTo(x + cx, yy + h / 6); c.stroke(); }
    }
    c.restore();
    c.beginPath();
    c.moveTo(x - w * 0.07, yb - h + 1); c.lineTo(x + w * 0.16, yb - h - rh); c.lineTo(x + w * 0.84, yb - h - rh); c.lineTo(x + w * 1.07, yb - h + 1);
    c.closePath(); fs(c, o.roof, lw);
    c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = lw * 0.8;
    for (let r = 1; r < 4; r++) {
      const yy = yb - h - rh + (rh * r) / 4;
      c.beginPath(); c.moveTo(x + w * (0.16 - 0.23 * (r / 4)), yy); c.lineTo(x + w * (0.84 + 0.23 * (r / 4)), yy); c.stroke();
    }
    c.beginPath(); c.rect(x + w * 0.42, yb - h * 0.52, w * 0.16, h * 0.52); fs(c, o.door || '#7a4b2a', lw);
    for (const fx of [0.1, 0.7]) {
      c.beginPath(); c.rect(x + w * fx, yb - h * 0.82, w * 0.2, h * 0.32); fs(c, o.lit ? '#ffd56a' : '#d6eef7', lw);
      c.beginPath(); c.moveTo(x + w * (fx + 0.1), yb - h * 0.82); c.lineTo(x + w * (fx + 0.1), yb - h * 0.5);
      c.moveTo(x + w * fx, yb - h * 0.66); c.lineTo(x + w * (fx + 0.2), yb - h * 0.66); line(c, lw * 0.8);
      c.beginPath(); c.rect(x + w * (fx - 0.06), yb - h * 0.82, w * 0.06, h * 0.32); c.rect(x + w * (fx + 0.2), yb - h * 0.82, w * 0.06, h * 0.32);
      fs(c, o.shutter || '#2a61c4', lw * 0.8);
    }
  }
  function boat(ctx, x, y, s, hull, cabin, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt || 0);
    ctx.scale(s, s);
    ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(6, -64); line(ctx, 3.2);
    ctx.beginPath(); ctx.moveTo(6, -64); ctx.lineTo(30, -57); ctx.lineTo(6, -50); ctx.closePath(); fs(ctx, '#ffffff', 2.6);
    ctx.fillStyle = INK; ctx.fillRect(11, -59, 6, 3); ctx.fillRect(11, -54, 6, 3);
    ctx.beginPath(); ctx.rect(-14, -30, 30, 28); fs(ctx, cabin, 3.6);
    ctx.beginPath(); ctx.rect(-8, -24, 10, 9); fs(ctx, '#bfe6f5', 2.6);
    ctx.beginPath();
    ctx.moveTo(-52, -6); ctx.lineTo(56, -6); ctx.quadraticCurveTo(46, 22, 20, 22); ctx.lineTo(-30, 22); ctx.quadraticCurveTo(-46, 18, -52, -6);
    ctx.closePath(); fs(ctx, hull, 4);
    ctx.beginPath(); ctx.moveTo(-50, 2); ctx.lineTo(54, 2); line(ctx, 3.2, 'rgba(255,255,255,0.9)');
    ctx.restore();
  }
  /** vaguelettes qui glissent : petits traits clairs, plus longs et plus épais vers le premier plan */
  function ripple(ctx, W, hy, H, t, col, n, seed, bot) {
    const rnd = U.rng(seed);
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const k = rnd();
      const y = hy + 6 + Math.pow(k, 1.2) * ((bot || H * 0.88) - hy);
      const persp = 0.35 + (y - hy) / (H - hy);
      const len = (10 + rnd() * 26) * persp * (W / 900 + 0.6);
      const x = (rnd() * (W + 200) + t * (10 + 14 * persp) * (i % 2 ? 1 : -1) + 4000 * W) % (W + 100) - 50;
      ctx.globalAlpha = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.3));
      ctx.lineWidth = 1.8 + persp * 2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  /** silhouette lointaine du Mont-Saint-Michel (aplat, sans contour) */
  function miniMont(c, x, y, s, col) {
    c.beginPath();
    c.moveTo(x - s, y);
    c.lineTo(x - 0.55 * s, y - 0.25 * s); c.lineTo(x - 0.3 * s, y - 0.5 * s); c.lineTo(x - 0.12 * s, y - 0.62 * s); c.lineTo(x - 0.035 * s, y - 0.66 * s);
    c.lineTo(x, y - 1.06 * s);
    c.lineTo(x + 0.035 * s, y - 0.66 * s); c.lineTo(x + 0.12 * s, y - 0.62 * s); c.lineTo(x + 0.3 * s, y - 0.5 * s); c.lineTo(x + 0.55 * s, y - 0.25 * s);
    c.lineTo(x + s, y);
    c.closePath();
    c.fillStyle = col; c.fill();
  }
  /** étoile à quatre branches qui scintille */
  function twinkle(ctx, x, y, r, col) { D.sparkle(ctx, x, y, r, col || '#ffffff', 0); }

  /* ======================================================================
     1. CANCALE — Bronze : l'aube sur les parcs à huîtres, le Mont au loin
     ====================================================================== */
  const cancale = {
    hy: (H) => H * 0.56,
    sky(c, W, H, u) {
      const hy = H * 0.56;
      bands(c, W, 0, hy, [['#6f98e8', 0.2], ['#a4b2f0', 0.4], ['#f6b2cf', 0.6], ['#ffc88f', 0.8], ['#ffe08e', 1]], u);
      const sx = W * 0.7, sy = hy - H * 0.045, sr = Math.max(28, H * 0.09);
      sunburst(c, sx, sy, W, H, '#fff0b0', 14, 0.2, 0.25);
      disc(c, sx, sy, sr * 2.4, 'rgba(255,200,110,0.3)');
      disc(c, sx, sy, sr * 1.6, 'rgba(255,214,120,0.5)');
      disc(c, sx, sy, sr, '#fff2ae');
      disc(c, sx, sy, sr * 0.72, '#ffffff');
      // le Mont-Saint-Michel, tout petit dans la brume, au fond de la baie
      miniMont(c, W * 0.28, hy + 1, Math.max(14, u * 6.4), '#a7b4d9');
      grain(c, W, H * 0.6, 11);
    },
    land(c, W, H, u) {
      const hy = H * 0.56;
      // côte lointaine
      c.fillStyle = '#9fb7d2';
      c.beginPath(); c.moveTo(0, hy + 2); c.lineTo(0, hy - H * 0.13); c.bezierCurveTo(W * 0.08, hy - H * 0.15, W * 0.18, hy - H * 0.08, W * 0.3, hy - H * 0.03);
      c.lineTo(W * 0.4, hy - 1); c.lineTo(W * 0.4, hy + 2); c.closePath(); c.fill();
      c.fillStyle = '#86a8c0';
      c.beginPath(); c.moveTo(0, hy + 2); c.lineTo(0, hy - H * 0.07); c.bezierCurveTo(W * 0.1, hy - H * 0.1, W * 0.2, hy - H * 0.03, W * 0.28, hy - H * 0.01); c.lineTo(W * 0.3, hy + 2); c.closePath(); c.fill();
      // église Saint-Méen et maisons de la Houle, sur la colline
      const ex = W * 0.1, eb = hy - H * 0.06;
      c.beginPath(); c.rect(ex, eb - u * 6, u * 3.4, u * 6); fs(c, '#efe3d0', Math.max(1.6, u * 0.22));
      c.beginPath(); c.moveTo(ex - u * 0.4, eb - u * 6); c.lineTo(ex + u * 1.7, eb - u * 11.6); c.lineTo(ex + u * 3.8, eb - u * 6); c.closePath(); fs(c, '#4b5f8f', Math.max(1.6, u * 0.22));
      c.beginPath(); c.rect(ex + u * 3.4, eb - u * 3.6, u * 4.6, u * 3.6); fs(c, '#efe3d0', Math.max(1.6, u * 0.22));
      c.beginPath(); c.moveTo(ex + u * 3.1, eb - u * 3.6); c.lineTo(ex + u * 5.7, eb - u * 6); c.lineTo(ex + u * 8.3, eb - u * 3.6); c.closePath(); fs(c, '#4b5f8f', Math.max(1.6, u * 0.22));
      const far = [[0.0, 0.052], [0.035, 0.066], [0.2, 0.04], [0.235, 0.026], [0.27, 0.02]];
      far.forEach((f, i) => house(c, W * f[0], hy - H * f[1] * 0.6, u * 3.2, u * 2.2, { wall: i % 2 ? '#f6efe2' : '#ead9c2', roof: '#5a6d96', chimney: false, roofH: u * 1.5, shutter: '#d9473a' }));
      // la grève à marée basse : sable rose qui reflète le ciel
      c.fillStyle = D.lin(c, 0, hy, 0, H, [[0, '#ffd9bc'], [0.4, '#f2b9a6'], [1, '#c98a92']]);
      c.fillRect(0, hy, W, H - hy);
      c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(0, hy, W, 3);
      const rnd = U.rng(31);
      for (let i = 0; i < 22; i++) {          // flaques et chenaux
        const f = Math.pow(rnd(), 1.4), y = hy + 8 + f * (H * 0.82 - hy);
        const pw = (0.05 + rnd() * 0.16) * W * (0.5 + f), ph = (2 + f * 9) * (u / 7);
        c.fillStyle = i % 3 ? 'rgba(197,230,245,0.75)' : 'rgba(255,232,190,0.75)';
        c.beginPath(); c.ellipse(rnd() * W, y, pw / 2, ph, 0, 0, TAU); c.fill();
      }
      // parcs à huîtres : rangées de tables en perspective
      const rows = 8;
      for (let j = 0; j < rows; j++) {
        const f = j / (rows - 1);
        const y = hy + u * 1.6 + (H * 0.86 - hy - u * 4) * Math.pow(f, 1.55);
        const sc = 0.3 + f * 1.05;
        const tw = u * 6.4 * sc, th = u * 1.5 * sc, gap = u * 2.1 * sc;
        const lw = Math.max(1, u * 0.22 * sc);
        for (let x = W * 0.3 - (j % 2) * (tw + gap) * 0.5; x < W * 1.05; x += tw + gap) {
          c.fillStyle = 'rgba(70,40,80,0.2)'; c.fillRect(x + th * 0.2, y + th * 0.9, tw, th * 0.35);    // ombre
          c.beginPath(); c.rect(x, y - th, tw, th); fs(c, '#27396b', lw);
          c.fillStyle = '#5876b4'; c.fillRect(x + lw, y - th + lw * 0.6, tw - lw * 2, th * 0.28);       // dessus éclairé
          c.fillStyle = 'rgba(12,24,60,0.55)';
          for (let k = 1; k < 6; k++) c.fillRect(x + (tw * k) / 6 - lw * 0.4, y - th * 0.62, lw * 0.8, th * 0.55);   // mailles du sac
          c.beginPath(); c.moveTo(x + tw * 0.08, y); c.lineTo(x + tw * 0.08, y + th * 0.45); c.moveTo(x + tw * 0.92, y); c.lineTo(x + tw * 0.92, y + th * 0.45); line(c, lw * 1.3);
        }
      }
      // le quai de granit, ses bollards, deux caisses d'huîtres
      const qt = H * 0.915;
      c.fillStyle = D.lin(c, 0, qt, 0, H, [[0, '#b7b6c9'], [1, '#85849d']]);
      c.fillRect(0, qt, W, H - qt);
      c.strokeStyle = 'rgba(18,36,74,0.32)'; c.lineWidth = 2;
      const bh = (H - qt) / 2.6;
      for (let r = 0; r < 3; r++) {
        const yy = qt + r * bh;
        c.beginPath(); c.moveTo(0, yy); c.lineTo(W, yy); c.stroke();
        for (let x = (r % 2) * bh * 0.9; x < W; x += bh * 1.8) { c.beginPath(); c.moveTo(x, yy); c.lineTo(x, yy + bh); c.stroke(); }
      }
      c.fillStyle = 'rgba(255,255,255,0.4)'; c.fillRect(0, qt, W, 4);
      c.beginPath(); c.moveTo(0, qt); c.lineTo(W, qt); line(c, 3.4);
      for (const bx of [0.36, 0.7]) { D.roundRect(c, W * bx - u * 0.9, qt - u * 2.2, u * 1.8, u * 2.4, u * 0.8); fs(c, '#2a3156', Math.max(2.4, u * 0.28)); }
      // maisons à gauche et à droite
      const hh = u * 12;
      house(c, -u * 2, qt, u * 15, hh, { wall: '#e3dccb', roof: '#4e5d86', shutter: '#2a61c4' });
      house(c, u * 14, qt, u * 12, hh * 0.78, { wall: '#f4ecda', roof: '#6b7aa3', shutter: '#e8412f', chimney: false });
      house(c, W - u * 13, qt, u * 14, hh * 0.9, { wall: '#ebe2cd', roof: '#4e5d86', shutter: '#2f9e8a' });
      house(c, W + u * 1, qt, u * 8, hh * 0.7, { wall: '#e3dccb', roof: '#6b7aa3', shutter: '#2a61c4', chimney: false });
      // caisses d'huîtres devant la maison de droite
      const crate = (x, y, s) => {
        c.beginPath(); c.rect(x, y - s * 0.8, s * 1.5, s * 0.8); fs(c, '#d99a58', Math.max(2, s * 0.07));
        c.strokeStyle = 'rgba(80,40,10,0.45)'; c.lineWidth = Math.max(1.4, s * 0.04);
        for (let k = 1; k < 3; k++) { c.beginPath(); c.moveTo(x, y - (s * 0.8 * k) / 3); c.lineTo(x + s * 1.5, y - (s * 0.8 * k) / 3); c.stroke(); }
        for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(x + s * (0.25 + k * 0.25), y - s * 0.84, s * 0.15, s * 0.1, (k % 2 ? 0.3 : -0.2), 0, TAU); fs(c, k % 2 ? '#d9d2c2' : '#bdb5a2', Math.max(1.6, s * 0.05)); }
      };
      crate(W * 0.8, qt + u * 1.5, u * 3.4);
      crate(W * 0.8 + u * 4.2, qt + u * 1.5, u * 3);
      grain(c, W, H, 17);
    },
    init(W, H, u) {
      return { clouds: [cloud(320, 120, '#fff2ea', '#f3b9c8'), cloud(240, 90, '#ffffff', '#f6c9d4'), cloud(400, 140, '#fff7ef', '#f2bfcb')] };
    },
    mid(ctx, t, W, H, u, st) {
      const cfg = [[0.0, 0.1, 9], [0.45, 0.2, 6], [0.8, 0.06, 7.5]];
      cfg.forEach((c, i) => {
        const sp = st.clouds[i % 3];
        const w = sp.width * (u / 7), h = sp.height * (u / 7);
        const x = ((c[0] * W + t * c[2] * (u / 6)) % (W + w)) - w;
        ctx.drawImage(sp, x, H * c[1], w, h);
      });
    },
    top(ctx, t, W, H, u, st) {
      const hy = H * 0.56;
      // le soleil se reflète dans les flaques : traits qui scintillent
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 16; i++) {
        const f = i / 16, y = hy + 8 + Math.pow(f, 1.3) * H * 0.3, w = (14 + f * 60) * (u / 7);
        ctx.globalAlpha = 0.25 + 0.5 * Math.abs(Math.sin(t * 1.8 + i * 1.9));
        ctx.strokeStyle = '#fff6d0'; ctx.lineWidth = 2 + f * 3;
        ctx.beginPath(); ctx.moveTo(W * 0.7 - w / 2 + Math.sin(i * 2.3) * 12, y); ctx.lineTo(W * 0.7 + w / 2 + Math.sin(i * 2.3) * 12, y); ctx.stroke();
      }
      ctx.restore();
      // un bateau échoué sur le sable, un autre dans le chenal
      boat(ctx, W * 0.5, hy + H * 0.215 + Math.sin(t * 1.1) * 1.2, u * 0.05 * 3.2, '#e8412f', '#ffffff', -0.06);
      boat(ctx, W * 0.84, hy + H * 0.075 + Math.sin(t * 1.3 + 2) * 2, u * 0.03 * 3.2, '#2a61c4', '#fff3d6', 0);
      for (let i = 0; i < 3; i++) {
        const sp = 40 + i * 17;
        const x = ((t * sp + i * 400) % (W + 200)) - 100;
        gull(ctx, x, H * (0.14 + i * 0.07) + Math.sin(t * 0.9 + i) * 10, u * (2 + i * 0.5), Math.sin(t * 6 + i * 2));
      }
    },
  };

  /* ======================================================================
     2. SAINT-MALO — Argent : les remparts de la cité corsaire au soleil couchant
     ====================================================================== */
  const stmalo = {
    sky(c, W, H, u) {
      const hy = H * 0.58;
      bands(c, W, 0, hy, [['#4a2c7e', 0.18], ['#8b3a8c', 0.36], ['#d94a74', 0.54], ['#ff7b47', 0.72], ['#ffb24c', 0.88], ['#ffe08b', 1]], u);
      const sx = W * 0.3, sy = hy - H * 0.025, sr = Math.max(30, H * 0.1);
      sunburst(c, sx, sy, W, H, '#ffd36e', 16, 0.14, 0.1);
      disc(c, sx, sy, sr * 2.5, 'rgba(255,196,96,0.26)');
      disc(c, sx, sy, sr * 1.7, 'rgba(255,170,80,0.38)');
      disc(c, sx, sy, sr, '#ff5a38');
      disc(c, sx, sy, sr * 0.78, '#ffd36e');
      grain(c, W, H * 0.6, 12);
    },
    land(c, W, H, u) {
      const hy = H * 0.58;
      // la mer : orange près du soleil, de plus en plus profonde vers nous
      c.fillStyle = D.lin(c, 0, hy, 0, H, [[0, '#f27a3e'], [0.18, '#c8466a'], [0.5, '#4d3580'], [1, '#1c1b4d']]);
      c.fillRect(0, hy, W, H - hy);
      dots(c, W, hy, hy + u * 4, '#f27a3e', u * 0.95);
      c.fillStyle = 'rgba(255,224,139,0.85)'; c.fillRect(0, hy, W, 3);
      const sil = '#2b1f55', rim = '#ff9a62';
      // le Fort National sur son îlot
      const fx = W * 0.16, fy = hy + u * 2.3;
      c.beginPath(); c.moveTo(fx - u * 7, fy + u * 1.5); c.quadraticCurveTo(fx - u * 5, fy - u * 1.5, fx - u * 2, fy - u * 2); c.lineTo(fx + u * 5, fy - u * 2); c.quadraticCurveTo(fx + u * 7, fy, fx + u * 8, fy + u * 1.5); c.closePath(); fs(c, '#3a2a63', Math.max(1.8, u * 0.2));
      c.beginPath(); c.rect(fx - u * 4.2, fy - u * 5.6, u * 8.4, u * 3.8); fs(c, sil, Math.max(1.8, u * 0.2));
      for (let k = 0; k < 6; k++) { c.beginPath(); c.rect(fx - u * 4.2 + k * u * 1.5, fy - u * 6.7, u * 0.9, u * 1.2); fs(c, sil, Math.max(1.6, u * 0.18)); }
      c.beginPath(); c.rect(fx + u * 2, fy - u * 8.4, u * 2.6, u * 3); fs(c, sil, Math.max(1.8, u * 0.2));
      c.beginPath(); c.moveTo(fx + u * 1.7, fy - u * 8.4); c.lineTo(fx + u * 3.3, fy - u * 10.4); c.lineTo(fx + u * 4.9, fy - u * 8.4); c.closePath(); fs(c, sil, Math.max(1.8, u * 0.2));
      c.fillStyle = '#ffd36e'; c.fillRect(fx - u * 1.2, fy - u * 4.2, u * 0.7, u * 1); c.fillRect(fx + u * 0.9, fy - u * 4.2, u * 0.7, u * 1);
      // la cité : remparts, maisons hautes, flèche de la cathédrale
      const x0 = W * 0.34, x1 = W * 1.04, wall = hy + u * 3.2;
      const rnd = U.rng(77);
      let x = x0 + u;
      const spireX = W * 0.62;
      while (x < x1) {                                   // maisons en retrait derrière le mur
        const w = u * (2.6 + rnd() * 2.2), h = u * (7 + rnd() * 6) * (0.7 + 0.3 * Math.min(1, Math.abs(x - spireX) / (u * 14)));
        c.beginPath(); c.rect(x, wall - h, w, h); fs(c, sil, Math.max(1.6, u * 0.18));
        c.beginPath(); c.moveTo(x - u * 0.3, wall - h); c.lineTo(x + w * 0.5, wall - h - u * (2.2 + rnd() * 1.4)); c.lineTo(x + w + u * 0.3, wall - h); c.closePath(); fs(c, '#3b2a6c', Math.max(1.6, u * 0.18));
        c.fillStyle = rim; c.fillRect(x, wall - h, Math.max(1.5, u * 0.18), h);
        c.fillStyle = '#ffd36e';
        for (let k = 0; k < 3; k++) if (rnd() < 0.7) c.fillRect(x + w * (0.22 + (k % 2) * 0.35), wall - h + u * (1.4 + k * 2.2), u * 0.6, u * 0.9);
        x += w + u * 0.25;
      }
      // cathédrale Saint-Vincent : tour, lanterne et flèche
      const sb = wall - u * 6;
      c.beginPath(); c.rect(spireX - u * 3, sb - u * 11, u * 6, u * 11); fs(c, sil, Math.max(1.8, u * 0.2));
      c.beginPath(); c.rect(spireX - u * 2, sb - u * 17, u * 4, u * 6.2); fs(c, sil, Math.max(1.8, u * 0.2));
      c.beginPath(); c.moveTo(spireX - u * 2.2, sb - u * 17); c.lineTo(spireX, sb - u * 33); c.lineTo(spireX + u * 2.2, sb - u * 17); c.closePath(); fs(c, '#3b2a6c', Math.max(1.8, u * 0.2));
      c.fillStyle = rim; c.fillRect(spireX - u * 3, sb - u * 11, Math.max(1.5, u * 0.2), u * 11);
      c.fillStyle = '#ffd36e'; c.fillRect(spireX - u * 0.4, sb - u * 14, u * 0.8, u * 1.7); c.fillRect(spireX - u * 1.8, sb - u * 8, u * 0.8, u * 1.6); c.fillRect(spireX + u * 1, sb - u * 8, u * 0.8, u * 1.6);
      // le rempart : mur à talus, créneaux
      c.beginPath(); c.moveTo(x0 - u * 3, hy + u * 6.6); c.lineTo(x0, wall - u * 1.6); c.lineTo(x1, wall - u * 1.6); c.lineTo(x1 + u * 3, hy + u * 6.6); c.closePath(); fs(c, '#33255f', Math.max(2, u * 0.24));
      for (let mx = x0; mx < x1; mx += u * 2.4) { c.beginPath(); c.rect(mx, wall - u * 3.2, u * 1.3, u * 1.7); fs(c, '#33255f', Math.max(1.6, u * 0.2)); }
      c.fillStyle = rim; c.fillRect(x0, wall - u * 1.7, x1 - x0, Math.max(2, u * 0.22));
      // vagues qui lèchent le pied du rempart (aplat clair ; l'écume s'anime au-dessus)
      c.fillStyle = 'rgba(255,214,150,0.55)';
      for (let k = 0; k < 14; k++) { c.beginPath(); c.ellipse(x0 + k * ((x1 - x0) / 13), hy + u * 6.1, u * 3.4, u * 0.7, 0, 0, TAU); c.fill(); }
      // premier plan : chemin de ronde, parapet à merlons et canon
      const pt = H * 0.89;
      c.fillStyle = '#23194a'; c.fillRect(0, pt, W, H - pt);
      c.fillStyle = '#34265f'; c.fillRect(0, pt, W, u * 0.9);
      c.fillStyle = rim; c.fillRect(0, pt, W, Math.max(2, u * 0.2));
      c.strokeStyle = 'rgba(255,154,98,0.22)'; c.lineWidth = 2;
      const bh = (H - pt) / 2.4;
      for (let r = 1; r < 3; r++) { c.beginPath(); c.moveTo(0, pt + r * bh); c.lineTo(W, pt + r * bh); c.stroke(); for (let sx = (r % 2) * bh; sx < W; sx += bh * 2) { c.beginPath(); c.moveTo(sx, pt + r * bh); c.lineTo(sx, pt + (r + 1) * bh); c.stroke(); } }
      for (let mx = u * 0.4; mx < W; mx += u * 4.4) { c.beginPath(); c.rect(mx, pt - u * 2, u * 2.5, u * 2.1); fs(c, '#23194a', Math.max(2, u * 0.26)); c.fillStyle = rim; c.fillRect(mx, pt - u * 2, u * 0.25, u * 2.1); }
      // canon sur affût de bois, à droite
      const cx = W * 0.84, cy = pt - u * 0.2;
      c.beginPath(); c.moveTo(cx - u * 6, cy - u * 2.2); c.lineTo(cx + u * 1.4, cy - u * 3.4); c.lineTo(cx + u * 1.6, cy - u * 5.2); c.lineTo(cx - u * 6.1, cy - u * 3.4); c.closePath(); fs(c, '#17102f', Math.max(2, u * 0.26));
      c.beginPath(); c.moveTo(cx - u * 6.6, cy - u * 2.6); c.lineTo(cx - u * 6, cy - u * 3.6); c.lineTo(cx - u * 6.8, cy - u * 3.4); c.closePath(); fs(c, '#17102f', Math.max(2, u * 0.26));
      c.beginPath(); c.moveTo(cx - u * 3.6, cy); c.lineTo(cx - u * 3.1, cy - u * 3); c.lineTo(cx + u * 0.8, cy - u * 3); c.lineTo(cx + u * 1.4, cy); c.closePath(); fs(c, '#4b3322', Math.max(2, u * 0.26));
      for (const wx of [-2.1, 0.4]) { c.beginPath(); c.arc(cx + u * wx, cy - u * 0.9, u * 1.2, 0, TAU); fs(c, '#2c1b13', Math.max(2, u * 0.26)); }
      grain(c, W, H, 23);
    },
    init(W, H, u) {
      return { clouds: [cloud(340, 110, '#e0568a', '#8f3a86'), cloud(260, 90, '#ff9a62', '#c8466a'), cloud(420, 120, '#c94a78', '#6a3485')] };
    },
    mid(ctx, t, W, H, u, st) {
      const cfg = [[0.0, 0.08, 7], [0.5, 0.18, 5], [0.78, 0.04, 6]];
      cfg.forEach((c, i) => {
        const sp = st.clouds[i % 3];
        const w = sp.width * (u / 6.5), h = sp.height * (u / 6.5);
        const x = ((c[0] * W + t * c[2] * (u / 6)) % (W + w)) - w;
        ctx.drawImage(sp, x, H * c[1], w, h);
      });
    },
    top(ctx, t, W, H, u, st) {
      const hy = H * 0.58;
      // chemin de soleil : traits d'or qui dansent sous le soleil
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 22; i++) {
        const f = i / 22, y = hy + 6 + Math.pow(f, 1.25) * H * 0.3, w = (16 + f * 70) * (u / 7);
        const dx = Math.sin(t * 1.4 + i * 1.7) * (6 + f * 18);
        ctx.globalAlpha = (0.85 - f * 0.45) * (0.45 + 0.55 * Math.abs(Math.sin(t * 2 + i * 2.1)));
        ctx.strokeStyle = '#ffe08b'; ctx.lineWidth = 2.4 + f * 4;
        ctx.beginPath(); ctx.moveTo(W * 0.3 - w / 2 + dx, y); ctx.lineTo(W * 0.3 + w / 2 + dx, y); ctx.stroke();
      }
      ctx.restore();
      ripple(ctx, W, hy + u * 7, H, t, '#ffb08a', 26, 9, H * 0.86);
      // écume au pied du rempart
      ctx.fillStyle = 'rgba(255,240,222,0.9)';
      for (let i = 0; i < 18; i++) {
        const x = W * 0.34 - u * 2 + i * ((W * 0.72) / 17), y = hy + u * 6.4 + Math.sin(t * 2 + i * 1.3) * u * 0.35;
        ctx.beginPath(); ctx.arc(x, y, u * (0.9 + 0.3 * Math.sin(t * 2.4 + i)), 0, TAU); ctx.fill();
      }
      for (let i = 0; i < 3; i++) {
        const x = ((t * (46 + i * 12) + i * 600) % (W + 200)) - 100;
        gull(ctx, x, H * (0.2 + i * 0.07) + Math.sin(t * 0.8 + i) * 8, u * 1.9, Math.sin(t * 6 + i * 2), '#2b1f55');
      }
    },
  };

  /* ======================================================================
     3. MONT-SAINT-MICHEL — Or : le Mont illuminé sous la lune
     ====================================================================== */
  /** demi-largeur du rocher à la hauteur h (en unités de S) : profil du Mont */
  const PROFILE = [[0, 0.7], [0.08, 0.52], [0.18, 0.4], [0.3, 0.33], [0.42, 0.25], [0.53, 0.16], [0.6, 0.1], [0.64, 0.07]];
  function hwAt(h) {
    for (let i = 1; i < PROFILE.length; i++) {
      if (h <= PROFILE[i][0]) { const a = PROFILE[i - 1], b = PROFILE[i], f = (h - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * f; }
    }
    return PROFILE[PROFILE.length - 1][1];
  }
  /** dessine le Mont : base au milieu en (cx, by), s = hauteur d'une unité ; lit = false pour la version « reflet » */
  function drawMont(c, cx, by, s) {
    const lw = Math.max(1.6, s * 0.0048);
    const stone = '#f3c987', stoneDk = '#d99a5c', roof = '#5a4f97', roofDk = '#443b7c', win = '#ffe58f';
    // rocher
    c.beginPath();
    c.moveTo(cx - 0.7 * s, by);
    for (let i = 1; i < PROFILE.length; i++) c.lineTo(cx - PROFILE[i][1] * s, by - PROFILE[i][0] * s);
    for (let i = PROFILE.length - 1; i >= 1; i--) c.lineTo(cx + PROFILE[i][1] * s, by - PROFILE[i][0] * s);
    c.lineTo(cx + 0.7 * s, by);
    c.closePath();
    fs(c, D.lin(c, cx - 0.5 * s, by, cx + 0.5 * s, by - 0.4 * s, [[0, '#d9935a'], [0.55, '#f5cf8f'], [1, '#c4794f']]), lw * 1.4);
    // village en terrasses : de haut en bas, pour que les maisons du bas recouvrent celles du haut
    const rnd = U.rng(2024);
    for (let k = 8; k >= 0; k--) {
      const h = 0.065 + k * 0.058;
      const hw = hwAt(h) * 0.92;
      const yb = by - h * s;
      let x = cx - hw * s;
      while (x < cx + hw * s - 0.03 * s) {
        const w = s * (0.034 + rnd() * 0.026), hh = s * (0.03 + rnd() * 0.03);
        const xx = Math.min(x, cx + hw * s - w);
        c.beginPath(); c.rect(xx, yb - hh, w, hh); fs(c, rnd() < 0.5 ? stone : '#fadfa6', lw);
        c.beginPath(); c.moveTo(xx - w * 0.08, yb - hh); c.lineTo(xx + w * 0.5, yb - hh - s * 0.028); c.lineTo(xx + w * 1.08, yb - hh); c.closePath(); fs(c, rnd() < 0.5 ? roof : roofDk, lw);
        c.fillStyle = win; c.fillRect(xx + w * 0.3, yb - hh * 0.72, w * 0.2, hh * 0.3);
        x += w * 1.06;
      }
    }
    // remparts du bas : mur crénelé, tours rondes, porte
    const wy = by - 0.075 * s;
    c.beginPath(); c.moveTo(cx - 0.66 * s, by); c.lineTo(cx - 0.6 * s, wy); c.lineTo(cx + 0.6 * s, wy); c.lineTo(cx + 0.66 * s, by); c.closePath(); fs(c, stoneDk, lw * 1.2);
    for (let mx = cx - 0.6 * s; mx < cx + 0.6 * s; mx += s * 0.034) { c.beginPath(); c.rect(mx, wy - s * 0.018, s * 0.019, s * 0.02); fs(c, stoneDk, lw); }
    for (const tx of [-0.5, -0.2, 0.34, 0.54]) {
      const x = cx + tx * s, ty = wy - s * 0.01;
      c.beginPath(); c.rect(x - s * 0.026, ty - s * 0.085, s * 0.052, s * 0.1); fs(c, stone, lw);
      c.beginPath(); c.moveTo(x - s * 0.034, ty - s * 0.085); c.lineTo(x, ty - s * 0.14); c.lineTo(x + s * 0.034, ty - s * 0.085); c.closePath(); fs(c, roofDk, lw);
      c.fillStyle = win; c.fillRect(x - s * 0.006, ty - s * 0.06, s * 0.012, s * 0.024);
    }
    c.beginPath(); c.moveTo(cx - s * 0.04, by); c.lineTo(cx - s * 0.04, wy + s * 0.025); c.arc(cx, wy + s * 0.025, s * 0.04, Math.PI, 0); c.lineTo(cx + s * 0.04, by); c.closePath(); fs(c, '#ffcf6a', lw);
    // l'abbaye : soubassement, nef, contreforts, fenêtres éclairées
    const ay = by - 0.62 * s;
    c.beginPath(); c.moveTo(cx - 0.2 * s, ay + s * 0.04); c.lineTo(cx - 0.17 * s, ay - s * 0.12); c.lineTo(cx + 0.15 * s, ay - s * 0.12); c.lineTo(cx + 0.19 * s, ay + s * 0.04); c.closePath(); fs(c, stone, lw * 1.2);
    c.strokeStyle = 'rgba(160,90,50,0.5)'; c.lineWidth = lw;
    for (let k = 0; k < 6; k++) { const bx = cx - 0.15 * s + k * s * 0.06; c.beginPath(); c.moveTo(bx, ay - s * 0.115); c.lineTo(bx - s * 0.006, ay + s * 0.035); c.stroke(); }
    c.fillStyle = win;
    for (let k = 0; k < 5; k++) { const bx = cx - 0.125 * s + k * s * 0.06; c.beginPath(); c.moveTo(bx, ay - s * 0.01); c.lineTo(bx, ay - s * 0.065); c.arc(bx + s * 0.009, ay - s * 0.065, s * 0.009, Math.PI, 0); c.lineTo(bx + s * 0.018, ay - s * 0.01); c.closePath(); c.fill(); }
    c.beginPath(); c.moveTo(cx - 0.19 * s, ay - s * 0.12); c.lineTo(cx - 0.12 * s, ay - s * 0.2); c.lineTo(cx + 0.1 * s, ay - s * 0.2); c.lineTo(cx + 0.17 * s, ay - s * 0.12); c.closePath(); fs(c, roof, lw * 1.2);
    // clocher et flèche
    c.beginPath(); c.rect(cx - 0.03 * s, ay - s * 0.34, s * 0.06, s * 0.15); fs(c, stone, lw * 1.2);
    c.fillStyle = win; c.fillRect(cx - s * 0.008, ay - s * 0.3, s * 0.016, s * 0.04); c.fillRect(cx - s * 0.008, ay - s * 0.24, s * 0.016, s * 0.03);
    c.beginPath(); c.moveTo(cx - 0.036 * s, ay - s * 0.34); c.lineTo(cx, ay - s * 0.52); c.lineTo(cx + 0.036 * s, ay - s * 0.34); c.closePath(); fs(c, '#e9c47e', lw * 1.2);
    c.strokeStyle = 'rgba(160,90,50,0.55)'; c.lineWidth = lw;
    for (let k = 1; k < 4; k++) { const yy = ay - s * (0.34 + k * 0.045); const ww = 0.036 * (1 - (k * 0.045) / 0.18) * s; c.beginPath(); c.moveTo(cx - ww, yy); c.lineTo(cx + ww, yy); c.stroke(); }
    // saint Michel doré au sommet
    c.fillStyle = '#ffd34d'; c.strokeStyle = INK; c.lineWidth = lw;
    c.beginPath(); c.moveTo(cx, ay - s * 0.6); c.lineTo(cx - s * 0.02, ay - s * 0.545); c.lineTo(cx + s * 0.02, ay - s * 0.545); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(cx - s * 0.03, ay - s * 0.57); c.lineTo(cx - s * 0.008, ay - s * 0.555); c.lineTo(cx - s * 0.008, ay - s * 0.575); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(cx + s * 0.03, ay - s * 0.57); c.lineTo(cx + s * 0.008, ay - s * 0.555); c.lineTo(cx + s * 0.008, ay - s * 0.575); c.closePath(); c.fill();
  }

  const mont = {
    geom(W, H) {
      const portrait = W / H < 0.85;
      const s = Math.min(H * 0.44, W * (portrait ? 0.7 : 0.56));
      return { s, cx: W * (portrait ? 0.5 : 0.66), wy: H * 0.62 };
    },
    sky(c, W, H, u) {
      const g = mont.geom(W, H), hy = g.wy;
      bands(c, W, 0, hy, [['#0a1133', 0.2], ['#101a4a', 0.4], ['#1b2b66', 0.6], ['#2c4189', 0.8], ['#4a5fa8', 1]], u);
      // étoiles
      const rnd = U.rng(5);
      c.fillStyle = '#ffffff';
      for (let i = 0; i < Math.round(W / 6); i++) {
        const x = rnd() * W, y = Math.pow(rnd(), 1.4) * hy * 0.9, r = 0.7 + rnd() * 1.4;
        c.globalAlpha = 0.35 + rnd() * 0.6;
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
      // la pleine lune, ses anneaux de halo et ses cratères
      const mx = W * (W / H < 0.85 ? 0.24 : 0.2), my = H * 0.2, mr = Math.max(26, H * 0.085);
      disc(c, mx, my, mr * 3.4, 'rgba(160,185,255,0.1)');
      disc(c, mx, my, mr * 2.3, 'rgba(180,200,255,0.16)');
      disc(c, mx, my, mr * 1.55, 'rgba(210,225,255,0.24)');
      disc(c, mx, my, mr, '#fff6d6');
      c.fillStyle = '#ecdcae';
      for (const k of [[-0.35, -0.2, 0.22], [0.25, 0.3, 0.17], [0.3, -0.35, 0.12], [-0.2, 0.42, 0.1]]) { c.beginPath(); c.arc(mx + k[0] * mr, my + k[1] * mr, k[2] * mr, 0, TAU); c.fill(); }
      // lueur dorée des projecteurs autour du Mont
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.drawImage(glow('rgba(255,170,70,0.55)', Math.round(g.s * 0.95)), g.cx - g.s * 0.95, hy - g.s * 0.62 - g.s * 0.95, g.s * 1.9, g.s * 1.9);
      c.restore();
      grain(c, W, H * 0.64, 13);
    },
    land(c, W, H, u) {
      const g = mont.geom(W, H), hy = g.wy, s = g.s, cx = g.cx;
      // côte lointaine et villages éclairés
      c.fillStyle = '#17224f';
      c.beginPath(); c.moveTo(0, hy + 2); c.lineTo(0, hy - H * 0.03); c.bezierCurveTo(W * 0.15, hy - H * 0.05, W * 0.3, hy - H * 0.02, W * 0.45, hy - H * 0.012); c.lineTo(W, hy - H * 0.01); c.lineTo(W, hy + 2); c.closePath(); c.fill();
      const rnd = U.rng(88);
      c.fillStyle = '#ffd56a';
      for (let i = 0; i < 40; i++) { const x = rnd() * W; if (Math.abs(x - cx) < s * 0.8) continue; c.fillRect(x, hy - rnd() * H * 0.012, 2, 2); }
      // grève : sable mouillé qui reflète la nuit
      c.fillStyle = D.lin(c, 0, hy, 0, H, [[0, '#2a3b7c'], [0.35, '#17224f'], [1, '#0b1030']]);
      c.fillRect(0, hy, W, H - hy);
      c.fillStyle = 'rgba(255,220,150,0.5)'; c.fillRect(0, hy, W, 2);
      // le Mont dans son propre calque : on le dessine, puis son reflet déformé
      const m = D.makeCanvas(W, H, 1);
      m.ctx.scale(1, 1);
      drawMont(m.ctx, cx, hy, s);
      const rf = D.makeCanvas(W, H, 1);
      rf.ctx.save();
      rf.ctx.translate(0, 2 * hy);
      rf.ctx.scale(1, -1);
      rf.ctx.drawImage(m.canvas, 0, 0);
      rf.ctx.restore();
      rf.ctx.globalCompositeOperation = 'destination-in';
      rf.ctx.fillStyle = D.lin(rf.ctx, 0, hy, 0, hy + s * 0.75, [[0, 'rgba(0,0,0,0.62)'], [1, 'rgba(0,0,0,0)']]);
      rf.ctx.fillRect(0, hy, W, s * 0.8);
      // ondulation du reflet : tranches décalées
      const slice = Math.max(3, Math.round(u * 0.5));
      for (let y = hy; y < hy + s * 0.78; y += slice) {
        const dx = Math.sin(y * 0.35) * (2 + ((y - hy) / s) * 14);
        c.drawImage(rf.canvas, 0, y, W, slice, dx, y, W, slice);
      }
      c.drawImage(m.canvas, 0, 0, W, H);
      // la route qui mène au Mont
      c.beginPath(); c.moveTo(cx - s * 0.02, hy + 1); c.lineTo(cx + s * 0.02, hy + 1); c.lineTo(cx + s * 0.04, H); c.lineTo(cx - s * 0.24, H); c.closePath();
      c.fillStyle = D.lin(c, 0, hy, 0, H, [[0, 'rgba(150,170,235,0.55)'], [1, 'rgba(60,80,150,0.45)']]); c.fill();
      c.strokeStyle = 'rgba(255,230,160,0.55)'; c.lineWidth = Math.max(2, u * 0.26); c.setLineDash([u * 1.4, u * 1.9]);
      c.beginPath(); c.moveTo(cx, hy + 6); c.lineTo(cx - s * 0.1, H); c.stroke(); c.setLineDash([]);
      // prés salés au premier plan, avec deux agneaux
      c.fillStyle = '#0f2e3b';
      c.beginPath(); c.moveTo(0, H); c.lineTo(0, H * 0.88);
      c.bezierCurveTo(W * 0.15, H * 0.85, W * 0.3, H * 0.92, W * 0.45, H * 0.91);
      c.lineTo(W * 0.6, H); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(150,230,215,0.45)'; c.lineWidth = Math.max(2, u * 0.22); c.stroke();
      c.beginPath(); c.moveTo(W, H); c.lineTo(W, H * 0.93); c.bezierCurveTo(W * 0.9, H * 0.9, W * 0.82, H * 0.95, W * 0.76, H * 0.96); c.lineTo(W * 0.7, H); c.closePath(); c.fill();
      const r2 = U.rng(4);
      c.strokeStyle = '#23695f'; c.lineWidth = Math.max(1.6, u * 0.2);
      for (let i = 0; i < 70; i++) { const x = r2() < 0.8 ? r2() * W * 0.45 : W * (0.78 + r2() * 0.22), y = H * (0.9 + r2() * 0.1), h = u * (0.8 + r2() * 1.6); c.beginPath(); c.moveTo(x, y); c.lineTo(x + (r2() - 0.5) * u, y - h); c.stroke(); }
      const sheep = (x, y, k, face) => {
        c.save(); c.translate(x, y); c.scale(k, k);
        c.beginPath(); c.moveTo(-9, 3); c.lineTo(-9, 11); c.moveTo(-3, 5); c.lineTo(-3, 11); c.moveTo(5, 5); c.lineTo(5, 11); c.moveTo(11, 3); c.lineTo(11, 11); line(c, 2.4, '#0c1531');
        for (const b of [[-9, -2, 8], [-2, -7, 9], [6, -3, 9], [12, 0, 6], [0, 0, 9], [-6, 3, 7], [8, 4, 6]]) { c.beginPath(); c.arc(b[0], b[1], b[2], 0, TAU); fs(c, '#dfe0f2', 2.2); }
        c.beginPath(); c.ellipse(face * 17, -2, 6.4, 5.4, 0, 0, TAU); fs(c, '#262d57', 2.2);
        c.beginPath(); c.moveTo(face * 15, -6); c.lineTo(face * 12, -11); c.lineTo(face * 18, -8); c.closePath(); fs(c, '#262d57', 1.8);
        c.restore();
      };
      sheep(W * 0.13, H * 0.915, u * 0.5, 1);
      sheep(W * 0.29, H * 0.945, u * 0.42, -1);
      grain(c, W, H, 29);
    },
    init(W, H, u) {
      const rnd = U.rng(66);
      const stars = [];
      for (let i = 0; i < 24; i++) stars.push([rnd() * W, rnd() * H * 0.42, rnd() * TAU, 3 + rnd() * 4]);
      return { stars, clouds: [cloud(340, 100, 'rgba(118,136,214,0.8)', 'rgba(64,80,158,0.8)'), cloud(260, 80, 'rgba(118,136,214,0.7)', 'rgba(64,80,158,0.7)')], g: mont.geom(W, H), shoot: -1, nextShoot: 4 };
    },
    mid(ctx, t, W, H, u, st) {
      st.stars.forEach((s) => {
        const k = 0.5 + 0.5 * Math.sin(t * 2 + s[2]);
        ctx.globalAlpha = 0.25 + 0.75 * k;
        twinkle(ctx, s[0], s[1], s[3] * (0.55 + k * 0.7));
      });
      ctx.globalAlpha = 1;
      st.clouds.forEach((sp, i) => {
        const w = sp.width * (u / 6), h = sp.height * (u / 6);
        const x = ((i * W * 0.55 + t * (4 + i * 3) * (u / 6)) % (W + w)) - w;
        ctx.drawImage(sp, x, H * (0.1 + i * 0.16), w, h);
      });
    },
    top(ctx, t, W, H, u, st) {
      const g = st.g, hy = g.wy;
      // étoile filante de temps en temps
      const ph = (t % 9) / 9;
      if (ph < 0.09) {
        const f = ph / 0.09;
        const x = W * 0.45 + f * W * 0.3, y = H * 0.08 + f * H * 0.2;
        ctx.save();
        ctx.globalAlpha = 1 - f;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, u * 0.3);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - W * 0.1, y - H * 0.07); ctx.stroke();
        ctx.restore();
      }
      // éclat doré de saint Michel
      const sx = g.cx, sy = hy - g.s * 0.62 - g.s * 0.6 + g.s * 0.0;
      const k = 0.5 + 0.5 * Math.sin(t * 3.1);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 + 0.4 * k;
      ctx.drawImage(glow('rgba(255,215,110,0.9)', 60), sx - 60, sy - 60, 120, 120);
      ctx.restore();
      twinkle(ctx, sx, sy, g.s * (0.035 + 0.03 * k), '#fff6c0');
      // scintillement des reflets sur la grève mouillée
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < 24; i++) {
        const f = i / 24, y = hy + 6 + Math.pow(f, 1.3) * g.s * 0.7, w = (18 + f * 60) * (u / 7);
        const dx = Math.sin(t * 1.2 + i * 1.9) * (4 + f * 12);
        ctx.globalAlpha = (0.55 - f * 0.3) * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.9 + i * 2.7)));
        ctx.strokeStyle = '#ffe3a0'; ctx.lineWidth = 2 + f * 2.4;
        const x = g.cx + Math.sin(i * 3.1) * g.s * 0.38;
        ctx.beginPath(); ctx.moveTo(x - w / 2 + dx, y); ctx.lineTo(x + w / 2 + dx, y); ctx.stroke();
      }
      ctx.restore();
    },
  };

  const DEFS = { cancale, stmalo, mont };

  /** Fabrique un décor aux dimensions courantes. */
  S.make = function (id, W, H, dpr) {
    const def = DEFS[id] || cancale;
    const u = Math.min(W, H * 1.15) / 100;
    const sky = layer(W, H, dpr, (c) => def.sky(c, W, H, u));
    const land = layer(W, H, dpr, (c) => def.land(c, W, H, u));
    const st = def.init ? def.init(W, H, u) : {};
    return {
      id, W, H, u,
      draw(ctx, t) {
        ctx.drawImage(sky, 0, 0, W, H);
        if (def.mid) def.mid(ctx, t, W, H, u, st);
        ctx.drawImage(land, 0, 0, W, H);
        if (def.top) def.top(ctx, t, W, H, u, st);
      },
    };
  };
})();
