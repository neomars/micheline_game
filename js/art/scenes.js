/* Micheline — les trois décors : le Port (bronze), le Phare (argent), le Fest-Noz (or). */
(function () {
  'use strict';
  const MG = window.MG;
  const D = MG.draw, U = MG.util, TAU = U.TAU;
  const SOFT = 'rgba(58,34,22,0.55)';
  const S = (MG.scenes = {});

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

  /* ---------- éléments partagés ---------- */
  function cloudSprite(w, h, tint) {
    const o = D.makeCanvas(w, h, 1);
    const c = o.ctx;
    const bumps = [[0.2, 0.62, 0.2], [0.38, 0.4, 0.26], [0.6, 0.45, 0.24], [0.8, 0.62, 0.19], [0.5, 0.68, 0.28]];
    c.fillStyle = tint || '#ffffff';
    bumps.forEach((b) => { c.beginPath(); c.arc(b[0] * w, b[1] * h, b[2] * h, 0, TAU); c.fill(); });
    c.fillRect(0.2 * w, 0.62 * h, 0.6 * w, 0.3 * h);
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = 'rgba(120,150,200,0.18)';
    c.fillRect(0, h * 0.72, w, h * 0.3);
    return o.canvas;
  }

  function house(ctx, x, yb, w, h, o) {
    const lw = Math.max(1.5, w * 0.03);
    const rh = o.roofH || h * 0.62;
    if (o.chimney !== false) {
      ctx.beginPath(); ctx.rect(x + w * 0.66, yb - h - rh * 0.95, w * 0.11, rh * 0.55);
      D.fillStroke(ctx, o.wall, lw, SOFT);
    }
    ctx.beginPath(); ctx.rect(x, yb - h, w, h);
    D.fillStroke(ctx, o.wall, lw, SOFT);
    // pierres de granit
    ctx.save();
    ctx.beginPath(); ctx.rect(x, yb - h, w, h); ctx.clip();
    ctx.strokeStyle = 'rgba(58,34,22,0.16)';
    ctx.lineWidth = 1;
    for (let r = 1; r < 6; r++) {
      const yy = yb - h + (h * r) / 6;
      ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
      for (let cx = (r % 2) * w * 0.1; cx < w; cx += w * 0.2) { ctx.beginPath(); ctx.moveTo(x + cx, yy); ctx.lineTo(x + cx, yy + h / 6); ctx.stroke(); }
    }
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(x - w * 0.07, yb - h + 1);
    ctx.lineTo(x + w * 0.16, yb - h - rh);
    ctx.lineTo(x + w * 0.84, yb - h - rh);
    ctx.lineTo(x + w * 1.07, yb - h + 1);
    ctx.closePath();
    D.fillStroke(ctx, o.roof, lw, SOFT);
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = lw * 0.8;
    for (let r = 1; r < 4; r++) {
      const yy = yb - h - rh + (rh * r) / 4;
      ctx.beginPath(); ctx.moveTo(x + w * (0.16 - 0.23 * (r / 4)), yy); ctx.lineTo(x + w * (0.84 + 0.23 * (r / 4)), yy); ctx.stroke();
    }
    // porte + fenêtres
    ctx.beginPath(); ctx.rect(x + w * 0.42, yb - h * 0.52, w * 0.16, h * 0.52);
    D.fillStroke(ctx, o.door || '#7a4b2a', lw, SOFT);
    for (const fx of [0.1, 0.7]) {
      ctx.beginPath(); ctx.rect(x + w * fx, yb - h * 0.82, w * 0.2, h * 0.32);
      D.fillStroke(ctx, o.lit ? '#ffd56a' : '#cfeaf5', lw, SOFT);
      ctx.beginPath(); ctx.moveTo(x + w * (fx + 0.1), yb - h * 0.82); ctx.lineTo(x + w * (fx + 0.1), yb - h * 0.5);
      ctx.moveTo(x + w * fx, yb - h * 0.66); ctx.lineTo(x + w * (fx + 0.2), yb - h * 0.66);
      D.stroke(ctx, lw * 0.8, SOFT);
      ctx.beginPath(); ctx.rect(x + w * (fx - 0.06), yb - h * 0.82, w * 0.06, h * 0.32);
      ctx.rect(x + w * (fx + 0.2), yb - h * 0.82, w * 0.06, h * 0.32);
      D.fillStroke(ctx, o.shutter || '#2f6fbf', lw * 0.8, SOFT);
    }
  }

  function boat(ctx, x, y, s, hull, cabin) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // mât + fanion
    ctx.beginPath(); ctx.moveTo(6, -4); ctx.lineTo(6, -64);
    D.stroke(ctx, 3, SOFT);
    ctx.beginPath(); ctx.moveTo(6, -64); ctx.lineTo(28, -58); ctx.lineTo(6, -52); ctx.closePath();
    D.fillStroke(ctx, '#ffffff', 2, SOFT);
    ctx.fillStyle = '#222'; ctx.fillRect(10, -60, 6, 3); ctx.fillRect(10, -55, 6, 3);
    // cabine
    ctx.beginPath(); ctx.rect(-14, -30, 30, 28);
    D.fillStroke(ctx, cabin, 3, SOFT);
    ctx.beginPath(); ctx.rect(-8, -24, 10, 9);
    D.fillStroke(ctx, '#b8e2f2', 2, SOFT);
    // coque
    ctx.beginPath();
    ctx.moveTo(-52, -6); ctx.lineTo(56, -6); ctx.quadraticCurveTo(46, 22, 20, 22); ctx.lineTo(-30, 22); ctx.quadraticCurveTo(-46, 18, -52, -6);
    ctx.closePath();
    D.fillStroke(ctx, hull, 3.5, SOFT);
    ctx.beginPath(); ctx.moveTo(-50, 2); ctx.lineTo(54, 2);
    D.stroke(ctx, 3, 'rgba(255,255,255,0.8)');
    ctx.restore();
  }

  function gull(ctx, x, y, s, flap) {
    ctx.beginPath();
    ctx.moveTo(x - s, y + flap * s * 0.15);
    ctx.quadraticCurveTo(x - s * 0.5, y - flap * s * 0.55, x, y);
    ctx.quadraticCurveTo(x + s * 0.5, y - flap * s * 0.55, x + s, y + flap * s * 0.15);
    D.stroke(ctx, Math.max(1.6, s * 0.16), 'rgba(58,34,22,0.75)');
  }

  function ripple(ctx, W, hy, H, t, col, n, seed) {
    const rnd = U.rng(seed);
    ctx.strokeStyle = col;
    ctx.lineCap = 'round';
    for (let i = 0; i < n; i++) {
      const k = rnd();
      const y = hy + 6 + Math.pow(k, 1.2) * (H * 0.88 - hy);
      const persp = 0.35 + (y - hy) / (H - hy);
      const len = (10 + rnd() * 26) * persp * (W / 900 + 0.6);
      const x = (rnd() * (W + 200) + t * (10 + 14 * persp) * (i % 2 ? 1 : -1) + 4000 * W) % (W + 100) - 50;
      ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 2.3));
      ctx.lineWidth = 1.6 + persp * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function quay(ctx, W, H, top, col, joint) {
    ctx.fillStyle = D.lin(ctx, 0, top, 0, H, [[0, col[0]], [1, col[1]]]);
    ctx.fillRect(0, top, W, H - top);
    ctx.strokeStyle = joint;
    ctx.lineWidth = 2;
    const bh = (H - top) / 2.6;
    for (let r = 0; r < 3; r++) {
      const yy = top + r * bh;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(W, yy); ctx.stroke();
      for (let x = (r % 2) * bh * 0.9; x < W; x += bh * 1.8) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x, yy + bh); ctx.stroke(); }
    }
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(0, top, W, 4);
    ctx.strokeStyle = SOFT; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, top); ctx.lineTo(W, top); ctx.stroke();
  }

  /* =====================================================================
     1. LE PORT — Bronze (aube sur le port de Roscoff)
     ===================================================================== */
  const port = {
    sky(c, W, H, u) {
      const hy = H * 0.58;
      c.fillStyle = D.lin(c, 0, 0, 0, hy, [[0, '#62c1ee'], [0.55, '#b4e5f7'], [1, '#fff1d0']]);
      c.fillRect(0, 0, W, hy + 4);
      const sx = W * 0.8, sy = hy - H * 0.06, sr = Math.max(24, H * 0.065);
      c.fillStyle = D.rad(c, sx, sy, sr * 0.6, sx, sy, sr * 5, [[0, 'rgba(255,246,200,0.85)'], [1, 'rgba(255,246,200,0)']]);
      c.fillRect(0, 0, W, hy + 4);
      D.circle(c, sx, sy, sr);
      D.fillStroke(c, '#fff7c8', 3, 'rgba(255,190,80,0.8)');
    },
    land(c, W, H, u) {
      const hy = H * 0.58;
      // collines lointaines
      c.fillStyle = '#9ad4c2';
      c.beginPath(); c.moveTo(0, hy + 2); c.lineTo(0, hy - H * 0.07);
      c.bezierCurveTo(W * 0.1, hy - H * 0.12, W * 0.22, hy - H * 0.05, W * 0.34, hy - H * 0.02);
      c.lineTo(W * 0.4, hy + 2); c.closePath(); c.fill();
      c.fillStyle = '#86c6b0';
      c.beginPath(); c.moveTo(W * 0.56, hy + 2); c.bezierCurveTo(W * 0.66, hy - H * 0.05, W * 0.86, hy - H * 0.03, W, hy - H * 0.06); c.lineTo(W, hy + 2); c.closePath(); c.fill();
      // petites maisons au loin
      const far = [[0.04, 0.062], [0.075, 0.07], [0.115, 0.058], [0.17, 0.045], [0.64, 0.032], [0.7, 0.04], [0.9, 0.05]];
      far.forEach((f, i) => {
        const x = W * f[0], w = u * 3.2;
        house(c, x, hy - H * f[1] * 0.35 + (i < 4 ? 0 : 2), w, u * 2.1, { wall: i % 2 ? '#f4efe6' : '#e9e2d2', roof: '#6e7a8f', door: '#7a4b2a', chimney: false, roofH: u * 1.5 });
      });
      // mer
      c.fillStyle = D.lin(c, 0, hy, 0, H, [[0, '#6fcfe8'], [0.5, '#3a9bd0'], [1, '#1f6fa6']]);
      c.fillRect(0, hy, W, H - hy);
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fillRect(0, hy, W, 3);
      // quai en granit
      const qt = H * 0.915;
      quay(c, W, H, qt, ['#a7a6b4', '#7d7c8c'], 'rgba(58,34,22,0.35)');
      // bollards
      for (const bx of [0.33, 0.67]) {
        D.roundRect(c, W * bx - u * 0.9, qt - u * 2.2, u * 1.8, u * 2.4, u * 0.8);
        D.fillStroke(c, '#3b3d52', 2.5, SOFT);
      }
      // maisons de granit à gauche et à droite
      const hh = u * 12;
      house(c, -u * 2, qt, u * 15, hh, { wall: '#d9d3c4', roof: '#59647c', shutter: '#2f6fbf' });
      house(c, u * 14, qt, u * 12, hh * 0.78, { wall: '#efe7d6', roof: '#7a8499', shutter: '#d9473a', chimney: false });
      house(c, W - u * 13, qt, u * 14, hh * 0.9, { wall: '#e5ddc9', roof: '#59647c', shutter: '#2f9e8a' });
      house(c, W + u * 1, qt, u * 8, hh * 0.7, { wall: '#d9d3c4', roof: '#6e7a8f', shutter: '#2f6fbf', chimney: false });
    },
    init(W, H, u) {
      return {
        clouds: [cloudSprite(320, 120), cloudSprite(240, 90), cloudSprite(400, 140, '#fffaf0')],
        boats: [[0.22, 0.012, 0.0023, '#e5493a', '#ffffff'], [0.7, 0.0, 0.0017, '#2f6fbf', '#fff3d6']],
      };
    },
    mid(ctx, t, W, H, u, st) {
      const cfg = [[0.0, 0.1, 9], [0.45, 0.2, 6], [0.8, 0.06, 7.5]];
      cfg.forEach((c, i) => {
        const sp = st.clouds[i % 3];
        const w = sp.width * (u / 7), h = sp.height * (u / 7);
        const x = ((c[0] * W + t * c[2] * (u / 6)) % (W + w)) - w;
        ctx.globalAlpha = 0.95;
        ctx.drawImage(sp, x, H * c[1], w, h);
      });
      ctx.globalAlpha = 1;
    },
    top(ctx, t, W, H, u, st) {
      const hy = H * 0.58;
      ripple(ctx, W, hy, H, t, '#ffffff', 40, 3);
      st.boats.forEach((b, i) => {
        boat(ctx, W * b[0] + Math.sin(t * 0.5 + i) * 6, hy + H * 0.045 + Math.sin(t * 1.3 + i * 2) * 2.4 + H * b[1] * 6, u * (0.034 + i * -0.006) * 3.1, b[3], b[4]);
      });
      for (let i = 0; i < 3; i++) {
        const sp = 40 + i * 17;
        const x = ((t * sp + i * 400) % (W + 200)) - 100;
        gull(ctx, x, H * (0.14 + i * 0.07) + Math.sin(t * 0.9 + i) * 10, u * (2 + i * 0.5), Math.sin(t * 6 + i * 2));
      }
    },
  };

  /* =====================================================================
     2. LE PHARE — Argent (crépuscule d'argent, le phare d'Eckmühl)
     ===================================================================== */
  const phare = {
    sky(c, W, H, u) {
      const hy = H * 0.6;
      c.fillStyle = D.lin(c, 0, 0, 0, hy, [[0, '#1b2557'], [0.55, '#4a5eaa'], [1, '#c9d7f2']]);
      c.fillRect(0, 0, W, hy + 4);
      const rnd = U.rng(42);
      for (let i = 0; i < 80; i++) {
        const x = rnd() * W, y = rnd() * hy * 0.8, r = 0.6 + rnd() * 1.5;
        c.globalAlpha = 0.35 + rnd() * 0.5;
        c.fillStyle = '#ffffff';
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
      // lune argentée
      const mx = W * 0.2, my = H * 0.2, mr = Math.max(26, H * 0.075);
      c.fillStyle = D.rad(c, mx, my, mr * 0.5, mx, my, mr * 5, [[0, 'rgba(225,235,255,0.6)'], [1, 'rgba(225,235,255,0)']]);
      c.fillRect(0, 0, W, hy);
      const tmp = D.makeCanvas(mr * 2.6, mr * 2.6, 2);
      tmp.ctx.fillStyle = '#f4f6ff';
      tmp.ctx.beginPath(); tmp.ctx.arc(mr * 1.3, mr * 1.3, mr, 0, TAU); tmp.ctx.fill();
      tmp.ctx.globalCompositeOperation = 'destination-out';
      tmp.ctx.beginPath(); tmp.ctx.arc(mr * 1.75, mr * 1.1, mr * 0.9, 0, TAU); tmp.ctx.fill();
      c.drawImage(tmp.canvas, mx - mr * 1.3, my - mr * 1.3, mr * 2.6, mr * 2.6);
    },
    land(c, W, H, u) {
      const hy = H * 0.6;
      c.fillStyle = D.lin(c, 0, hy, 0, H, [[0, '#4c6fba'], [0.4, '#2c4a92'], [1, '#14275c']]);
      c.fillRect(0, hy, W, H - hy);
      c.fillStyle = 'rgba(220,232,255,0.5)';
      c.fillRect(0, hy, W, 3);
      // reflet de lune
      const mx = W * 0.2;
      for (let i = 0; i < 16; i++) {
        const y = hy + 8 + i * (H * 0.022);
        const w = (14 + i * 7) * (u / 6);
        c.fillStyle = 'rgba(235,242,255,' + (0.55 - i * 0.025) + ')';
        c.fillRect(mx - w / 2 + Math.sin(i * 1.7) * 6, y, w, 2.6);
      }
      // rocher + phare
      const lx = W * 0.84, base = H * 0.66;
      const tw = u * 7.4, th = u * 36;
      c.beginPath();
      c.moveTo(lx - u * 22, H * 0.76);
      c.bezierCurveTo(lx - u * 16, base + u * 2, lx - u * 8, base - u * 1, lx - u * 5, base - u * 2.5);
      c.lineTo(lx + u * 12, base - u * 2);
      c.bezierCurveTo(lx + u * 18, base + u * 1, lx + u * 22, H * 0.7, lx + u * 24, H * 0.78);
      c.closePath();
      D.fillStroke(c, D.lin(c, 0, base, 0, H * 0.78, [[0, '#59607a'], [1, '#2c3252']]), 3, SOFT);
      // tour
      const bx = lx, by = base - u * 2.2;
      c.beginPath();
      c.moveTo(bx - tw * 0.62, by); c.lineTo(bx - tw * 0.38, by - th); c.lineTo(bx + tw * 0.38, by - th); c.lineTo(bx + tw * 0.62, by);
      c.closePath();
      D.fillStroke(c, D.lin(c, bx - tw * 0.6, 0, bx + tw * 0.6, 0, [[0, '#dfe4ee'], [0.45, '#ffffff'], [1, '#b9c0d2']]), 3, SOFT);
      c.save();
      c.clip();
      for (let i = 0; i < 3; i++) {
        c.fillStyle = '#d9473a';
        c.fillRect(bx - tw, by - th * (0.16 + i * 0.29) - th * 0.09, tw * 2, th * 0.09);
      }
      c.restore();
      // galerie + lanterne
      D.roundRect(c, bx - tw * 0.62, by - th - u * 1.2, tw * 1.24, u * 1.3, u * 0.4);
      D.fillStroke(c, '#2a2f4a', 3, SOFT);
      D.roundRect(c, bx - tw * 0.3, by - th - u * 5.4, tw * 0.6, u * 4.3, u * 0.6);
      D.fillStroke(c, '#ffe27a', 3, SOFT);
      c.beginPath(); c.moveTo(bx - tw * 0.42, by - th - u * 5.4); c.lineTo(bx, by - th - u * 8.8); c.lineTo(bx + tw * 0.42, by - th - u * 5.4); c.closePath();
      D.fillStroke(c, '#d9473a', 3, SOFT);
      // récifs au premier plan
      const rock = (x, y, w, h, col, seed) => {
        D.blob(c, x, y, 1, 0, 3, 1);
        c.beginPath();
        c.moveTo(x - w, H + 4);
        c.bezierCurveTo(x - w * 0.9, y + h * 0.3, x - w * 0.5, y - h, x - w * 0.1, y - h * 0.8);
        c.bezierCurveTo(x + w * 0.3, y - h * 1.1, x + w * 0.8, y - h * 0.2, x + w, H + 4);
        c.closePath();
        D.fillStroke(c, D.lin(c, 0, y - h, 0, H, [[0, col[0]], [1, col[1]]]), 3, SOFT);
      };
      rock(-u * 2, H * 0.93, u * 24, H * 0.08, ['#3a4172', '#1b2046'], 1);
      rock(W + u * 3, H * 0.94, u * 22, H * 0.09, ['#3a4172', '#1b2046'], 2);
    },
    init(W, H, u) {
      const rnd = U.rng(9);
      const stars = [];
      for (let i = 0; i < 16; i++) stars.push([rnd() * W, rnd() * H * 0.45, rnd() * TAU, 2 + rnd() * 3]);
      return { stars, clouds: [cloudSprite(300, 100, '#8f9fd4'), cloudSprite(220, 80, '#7a8bc6')] };
    },
    mid(ctx, t, W, H, u, st) {
      const hy = H * 0.6;
      // faisceau du phare
      const lx = W * 0.84, ly = hy - u * 40;
      const ang = Math.PI + 0.1 + Math.sin(t * 0.55) * 0.32;
      const L = W * 1.4, spread = 0.1 + 0.05 * Math.sin(t * 1.3);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createLinearGradient(lx, ly, lx + Math.cos(ang) * L, ly + Math.sin(ang) * L);
      g.addColorStop(0, 'rgba(255,240,170,0.5)');
      g.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + Math.cos(ang - spread) * L, ly + Math.sin(ang - spread) * L);
      ctx.lineTo(lx + Math.cos(ang + spread) * L, ly + Math.sin(ang + spread) * L);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      ctx.drawImage(glow('rgba(255,236,150,0.9)', 90), lx - 90, ly - 90, 180, 180);
      st.stars.forEach((s) => {
        const k = 0.5 + 0.5 * Math.sin(t * 2 + s[2]);
        ctx.globalAlpha = 0.3 + 0.7 * k;
        D.sparkle(ctx, s[0], s[1], s[3] * (0.6 + k * 0.6), '#ffffff', 0);
      });
      ctx.globalAlpha = 0.55;
      st.clouds.forEach((sp, i) => {
        const w = sp.width * (u / 7), h = sp.height * (u / 7);
        const x = ((i * W * 0.55 + t * (5 + i * 3) * (u / 6)) % (W + w)) - w;
        ctx.drawImage(sp, x, H * (0.1 + i * 0.16), w, h);
      });
      ctx.globalAlpha = 1;
    },
    top(ctx, t, W, H, u, st) {
      const hy = H * 0.6;
      ripple(ctx, W, hy, H, t, '#cfe0ff', 36, 5);
      // écume au pied des rochers
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 9; i++) {
        const x = (i < 5 ? i * u * 4.4 : W - (i - 4) * u * 4.4) + Math.sin(t * 1.6 + i) * 4;
        const y = H * 0.975 + Math.sin(t * 2 + i * 1.4) * 3;
        ctx.beginPath(); ctx.arc(x, y, u * (1.6 + Math.sin(t * 2.2 + i) * 0.5), 0, TAU); ctx.fill();
      }
      for (let i = 0; i < 2; i++) {
        const x = ((t * (46 + i * 12) + i * 600) % (W + 200)) - 100;
        gull(ctx, x, H * (0.28 + i * 0.08) + Math.sin(t * 0.8 + i) * 8, u * 1.8, Math.sin(t * 6 + i * 2));
      }
    },
  };

  /* =====================================================================
     3. LE FEST-NOZ — Or (nuit dorée, guirlandes et danse en chaîne)
     ===================================================================== */
  const fest = {
    sky(c, W, H, u) {
      const hy = H * 0.6;
      c.fillStyle = D.lin(c, 0, 0, 0, hy, [[0, '#2c1654'], [0.38, '#8a2f78'], [0.75, '#ff7e4f'], [1, '#ffd470']]);
      c.fillRect(0, 0, W, hy + 4);
      const sx = W * 0.5, sy = hy - H * 0.02, sr = Math.max(34, H * 0.15);
      c.fillStyle = D.rad(c, sx, sy, sr * 0.7, sx, sy, sr * 4.5, [[0, 'rgba(255,230,140,0.85)'], [1, 'rgba(255,230,140,0)']]);
      c.fillRect(0, 0, W, hy + 4);
      D.circle(c, sx, sy, sr);
      c.fillStyle = D.lin(c, 0, sy - sr, 0, sy + sr, [[0, '#fff6c0'], [1, '#ffcf55']]);
      c.fill();
    },
    land(c, W, H, u) {
      const hy = H * 0.6;
      // silhouette du bourg, chapelle à gauche
      c.fillStyle = '#4a1f5f';
      c.beginPath(); c.moveTo(0, hy + 2); c.lineTo(0, hy - H * 0.06);
      c.bezierCurveTo(W * 0.12, hy - H * 0.1, W * 0.2, hy - H * 0.03, W * 0.3, hy - H * 0.02);
      c.lineTo(W * 0.34, hy + 2); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(W * 0.68, hy + 2); c.bezierCurveTo(W * 0.8, hy - H * 0.07, W * 0.92, hy - H * 0.04, W, hy - H * 0.08); c.lineTo(W, hy + 2); c.closePath(); c.fill();
      // chapelle + clocher
      const cx = W * 0.1, cb = hy - H * 0.035;
      c.fillStyle = '#2d1245';
      c.fillRect(cx, cb - u * 4.2, u * 5, u * 4.2);
      c.beginPath(); c.moveTo(cx - u * 0.6, cb - u * 4.2); c.lineTo(cx + u * 2.5, cb - u * 7.2); c.lineTo(cx + u * 5.6, cb - u * 4.2); c.closePath(); c.fill();
      c.fillRect(cx + u * 5, cb - u * 7, u * 2, u * 7);
      c.beginPath(); c.moveTo(cx + u * 4.8, cb - u * 7); c.lineTo(cx + u * 6, cb - u * 10.4); c.lineTo(cx + u * 7.2, cb - u * 7); c.closePath(); c.fill();
      c.fillStyle = '#ffd56a';
      c.fillRect(cx + u * 5.6, cb - u * 5.6, u * 0.8, u * 1.2);
      // mer violette + route d'or
      c.fillStyle = D.lin(c, 0, hy, 0, H, [[0, '#9a3a86'], [0.4, '#4c1f6e'], [1, '#26103f']]);
      c.fillRect(0, hy, W, H - hy);
      const sx = W * 0.5;
      for (let i = 0; i < 18; i++) {
        const y = hy + 6 + i * (H * 0.02), w = (18 + i * 9) * (u / 6);
        c.fillStyle = 'rgba(255,214,100,' + (0.75 - i * 0.035) + ')';
        c.fillRect(sx - w / 2 + Math.sin(i * 2.1) * 7, y, w, 2.8);
      }
      c.fillStyle = 'rgba(255,214,120,0.8)'; c.fillRect(0, hy, W, 3);
      // pavés + estrade de danse
      const gt = H * 0.9;
      c.fillStyle = D.lin(c, 0, gt, 0, H, [[0, '#3a1855'], [1, '#1b0a2c']]);
      c.fillRect(0, gt, W, H - gt);
      c.strokeStyle = 'rgba(255,200,120,0.18)'; c.lineWidth = 2;
      for (let r = 0; r < 3; r++) {
        const y = gt + r * ((H - gt) / 2.4);
        c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke();
        for (let x = (r % 2) * u * 2.5; x < W; x += u * 5) { c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + (H - gt) / 2.4); c.stroke(); }
      }
      c.fillStyle = 'rgba(255,200,120,0.55)'; c.fillRect(0, gt, W, 3);
      // maisons éclairées
      house(c, -u * 3, gt, u * 14, u * 11, { wall: '#7a3f6d', roof: '#2b1a45', shutter: '#ffd56a', lit: true, door: '#3a1a30' });
      house(c, W - u * 12, gt, u * 14, u * 10, { wall: '#7a3f6d', roof: '#2b1a45', shutter: '#ffd56a', lit: true, door: '#3a1a30' });
    },
    init(W, H, u) {
      const rnd = U.rng(77);
      const bokeh = [];
      const cols = ['rgba(255,214,100,0.35)', 'rgba(255,140,170,0.3)', 'rgba(255,255,255,0.28)', 'rgba(150,220,255,0.25)'];
      for (let i = 0; i < 16; i++) bokeh.push({ x: rnd() * W, y: rnd() * H, r: 12 + rnd() * 34, sp: 6 + rnd() * 16, col: cols[i % 4], ph: rnd() * TAU });
      return { bokeh, glowSprites: cols.map((c) => glow(c, 40)) };
    },
    mid(ctx, t, W, H, u, st) {
      // guirlandes et fanions gwenn-ha-du
      const lines = [[0.05, 0.1, 0.085], [0.0, 0.17, 0.085]];
      const pal = ['#ffffff', '#1c1c24', '#ffd23a', '#ffffff', '#1c1c24', '#e5453a'];
      lines.forEach((ln, li) => {
        const y0 = H * ln[0], y1 = H * ln[1];
        const sag = H * ln[2];
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const k = i / 40;
          const x = -10 + (W + 20) * k;
          const y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        D.stroke(ctx, 2.5, 'rgba(30,10,40,0.8)');
        const n = Math.max(10, Math.round(W / (u * 7)));
        for (let i = 1; i < n; i++) {
          const k = i / n;
          const x = -10 + (W + 20) * k;
          const y = y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * sag;
          const sw = Math.sin(t * 1.8 + i * 0.9 + li) * 0.12;
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(sw);
          ctx.beginPath();
          ctx.moveTo(-u * 1.5, 0); ctx.lineTo(u * 1.5, 0); ctx.lineTo(0, u * 3.4);
          ctx.closePath();
          D.fillStroke(ctx, pal[(i + li * 2) % pal.length], 2, 'rgba(30,10,40,0.8)');
          ctx.restore();
        }
      });
      // lanternes
      const ln = Math.max(3, Math.round(W / (u * 22)));
      for (let i = 0; i < ln; i++) {
        const k = (i + 0.5) / ln;
        const x = W * k;
        const y = H * 0.07 + Math.sin(k * Math.PI) * H * 0.085 + H * 0.05 * (i % 2);
        const sw = Math.sin(t * 1.3 + i * 1.7) * 0.07;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(sw);
        ctx.drawImage(glow('rgba(255,200,90,0.8)', 56), -56, u * 3 - 56, 112, 112);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, u * 1.4);
        D.stroke(ctx, 2, 'rgba(30,10,40,0.8)');
        D.ellipse(ctx, 0, u * 3.2, u * 1.9, u * 2.3);
        D.fillStroke(ctx, D.rad(ctx, 0, u * 3, 1, 0, u * 3.2, u * 2.4, [[0, '#fff6c0'], [1, '#ff9a3c']]), 2.5, 'rgba(60,20,40,0.8)');
        ctx.restore();
      }
    },
    top(ctx, t, W, H, u, st) {
      // bokeh qui monte
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      st.bokeh.forEach((b, i) => {
        const y = ((b.y - t * b.sp) % (H + 120) + H + 120) % (H + 120) - 60;
        const k = 0.6 + 0.4 * Math.sin(t * 1.4 + b.ph);
        ctx.globalAlpha = k;
        const sp = st.glowSprites[i % 4];
        ctx.drawImage(sp, b.x - b.r, y - b.r, b.r * 2, b.r * 2);
      });
      ctx.restore();
      // chaîne de danseurs (an dro) en silhouette
      const gt = H * 0.9;
      const n = Math.max(7, Math.round(W / (u * 9.5)));
      const sp = W / n;
      ctx.fillStyle = '#14061f';
      ctx.strokeStyle = '#14061f';
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const x = sp * (i + 0.5);
        const bob = Math.abs(Math.sin(t * 4.2 + i * 0.55)) * u * 0.9;
        const by = gt + (H - gt) * 0.55 - bob;
        const wom = i % 3 !== 1;
        // jupe / pantalon
        ctx.beginPath();
        if (wom) { ctx.moveTo(x - u * 2.4, by); ctx.lineTo(x - u * 1.1, by - u * 6); ctx.lineTo(x + u * 1.1, by - u * 6); ctx.lineTo(x + u * 2.4, by); }
        else { ctx.moveTo(x - u * 1.5, by); ctx.lineTo(x - u * 1.1, by - u * 6); ctx.lineTo(x + u * 1.1, by - u * 6); ctx.lineTo(x + u * 1.5, by); }
        ctx.closePath(); ctx.fill();
        // buste + tête
        D.roundRect(ctx, x - u * 1.2, by - u * 9.6, u * 2.4, u * 4, u * 0.8); ctx.fill();
        ctx.beginPath(); ctx.arc(x, by - u * 10.8, u * 1.25, 0, TAU); ctx.fill();
        if (wom) { D.roundRect(ctx, x - u * 0.95, by - u * 17, u * 1.9, u * 5.2, u * 0.5); ctx.fill(); }
        else { D.roundRect(ctx, x - u * 1.7, by - u * 12.6, u * 3.4, u * 1, u * 0.4); ctx.fill(); }
        // bras qui se tiennent
        ctx.lineWidth = u * 0.8;
        ctx.beginPath();
        ctx.moveTo(x, by - u * 8.6);
        ctx.quadraticCurveTo(x + sp / 2, by - u * 6.6 + Math.sin(t * 4.2 + i) * u * 0.5, x + sp, by - u * 8.6 + (Math.abs(Math.sin(t * 4.2 + (i + 1) * 0.55)) - Math.abs(Math.sin(t * 4.2 + i * 0.55))) * u * 0.9);
        ctx.stroke();
      }
      // paillettes d'or
      for (let i = 0; i < 10; i++) {
        const x = (i * 211 + t * 12) % W, y = (i * 97 + Math.sin(t + i) * 30) % (H * 0.6);
        ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.3);
        D.sparkle(ctx, x, y, 5, '#fff2b0', 0);
      }
      ctx.globalAlpha = 1;
    },
  };

  const DEFS = { port, phare, fest };

  /** Fabrique un décor aux dimensions courantes. */
  S.make = function (id, W, H, dpr) {
    const def = DEFS[id] || port;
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
