/* Micheline — les produits de Bretagne dessinés au feutre épais.
   Chaque fonction dessine dans un repère centré, de −100 à +100. */
(function () {
  'use strict';
  const MG = window.MG;
  const D = MG.draw, U = MG.util, TAU = U.TAU, INK = D.INK;

  /* ================= CHOU-FLEUR ================= */
  function chou(ctx) {
    const leaf = (ang, len, wid, c0, c1) => {
      ctx.save();
      ctx.translate(0, 62);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(wid, -len * 0.2, wid * 0.95, -len * 0.78, 0, -len);
      ctx.bezierCurveTo(-wid * 0.95, -len * 0.78, -wid, -len * 0.2, 0, 0);
      ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, 0, 0, 0, -len, [[0, c0], [1, c1]]), 7);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(0, -len * 0.74);
      D.stroke(ctx, 3, 'rgba(30,80,24,0.7)');
      ctx.restore();
    };
    leaf(-1.2, 100, 34, '#3a8a2e', '#7acb52');
    leaf(1.2, 100, 34, '#3a8a2e', '#7acb52');
    leaf(-0.62, 106, 36, '#468f35', '#8ad858');
    leaf(0.62, 106, 36, '#468f35', '#8ad858');
    const F = [
      [-40, -56, 26], [40, -56, 26], [0, -66, 27],
      [-62, -26, 27], [62, -26, 27], [-26, -44, 30], [26, -44, 30],
      [-46, 4, 28], [46, 4, 28], [0, -20, 32],
      [-58, 30, 23], [58, 30, 23], [-24, 20, 28], [24, 20, 28], [0, 38, 26],
    ];
    for (const f of F) {
      const x = f[0], y = f[1], r = f[2];
      D.circle(ctx, x, y, r);
      D.fillStroke(ctx, D.rad(ctx, x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1,
        [[0, '#ffffff'], [0.55, '#fdf3d2'], [1, '#e8d7a0']]), 6);
      ctx.beginPath();
      ctx.arc(x + r * 0.08, y + r * 0.1, r * 0.55, 0.5, 2.3);
      D.stroke(ctx, 3, 'rgba(170,140,70,0.45)');
      ctx.beginPath();
      ctx.arc(x - r * 0.1, y - r * 0.05, r * 0.28, 3.4, 5.4);
      D.stroke(ctx, 2.5, 'rgba(170,140,70,0.35)');
    }
    D.shine(ctx, -36, -52, 14, 6, -0.7, 0.7);
  }

  /* ================= BEURRE SALÉ ================= */
  function beurre(ctx) {
    ctx.save();
    ctx.translate(-8, 10);
    const x0 = -66, x1 = 38, y0 = -8, y1 = 48, dx = 36, dy = -34;
    // face droite
    ctx.beginPath();
    ctx.moveTo(x1, y0); ctx.lineTo(x1 + dx, y0 + dy); ctx.lineTo(x1 + dx, y1 + dy); ctx.lineTo(x1, y1);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, x1, 0, x1 + dx, 0, [[0, '#ebab20'], [1, '#d38d10']]), 7);
    // dessus
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx, y0 + dy); ctx.lineTo(x1 + dx, y0 + dy); ctx.lineTo(x1, y0);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, 0, y0 + dy, 0, y0, [[0, '#fff8c8'], [1, '#ffe985']]), 7);
    // face avant
    D.roundRect(ctx, x0, y0, x1 - x0, y1 - y0, 6);
    D.fillStroke(ctx, D.lin(ctx, 0, y0, 0, y1, [[0, '#ffe96f'], [1, '#ffc628']]), 7);
    // papier d'emballage (dessus + face avant côté gauche)
    const xp = -12;
    ctx.beginPath();
    ctx.moveTo(x0, y0); ctx.lineTo(x0 + dx, y0 + dy); ctx.lineTo(xp + dx, y0 + dy); ctx.lineTo(xp, y0);
    ctx.closePath();
    D.fillStroke(ctx, '#f8f4e6', 6);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(xp, y0);
    const zz = 8;
    for (let y = y0, k = 0; y < y1; y += zz, k++) ctx.lineTo(xp + (k % 2 ? -7 : 0), Math.min(y + zz, y1));
    ctx.lineTo(xp, y1);
    ctx.lineTo(x0, y1);
    ctx.closePath();
    D.fillStroke(ctx, '#f8f4e6', 6);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#2f6fbf';
    ctx.fillRect(x0, y0 + 14, 70, 11);
    ctx.fillRect(x0, y1 - 20, 70, 6);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 5; i++) ctx.fillRect(x0 + 6 + i * 11, y0 + 17, 5, 5);
    ctx.restore();
    // cristaux de sel
    D.saltCube(ctx, 12, -26, 11);
    D.saltCube(ctx, 34, -22, 8);
    D.saltCube(ctx, 20, 18, 10);
    D.saltCube(ctx, 6, 34, 8);
    D.saltCube(ctx, 46, 10, 8);
    D.shine(ctx, 20, 2, 14, 4, -0.15, 0.5);
    ctx.restore();
  }

  /* ================= HUÎTRE ================= */
  function huitre(ctx) {
    ctx.save();
    ctx.rotate(-0.28);
    const wob = (rx, ry, k) => {
      const n = 64;
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU;
        const w = 1 + 0.05 * Math.sin(a * 5 + k) + 0.035 * Math.sin(a * 9 + 2 * k) + 0.018 * Math.sin(a * 15 + k);
        const x = Math.cos(a) * rx * w, y = Math.sin(a) * ry * w;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    };
    wob(92, 68, 0.4);
    D.fillStroke(ctx, D.rad(ctx, -26, -24, 8, 0, 0, 110, [[0, '#c3baa8'], [1, '#756d60']]), 8);
    ctx.save();
    wob(92, 68, 0.4);
    ctx.clip();
    for (const s of [0.95, 0.86, 0.77]) { wob(92 * s, 68 * s, 0.4 + s * 3); D.stroke(ctx, 3, 'rgba(50,40,30,0.32)'); }
    ctx.restore();
    // nacre
    wob(78, 54, 0.9);
    D.fillStroke(ctx, D.lin(ctx, -44, -40, 50, 52, [[0, '#ffffff'], [0.5, '#dcecf2'], [1, '#a2c3d3']]), 5);
    // chair
    wob(56, 34, 2.3);
    D.fillStroke(ctx, D.lin(ctx, 0, -34, 0, 36, [[0, '#f3edda'], [1, '#bfb490']]), 5, '#7d7253');
    wob(48, 27, 3.1);
    D.stroke(ctx, 2.5, 'rgba(110,95,60,0.45)');
    D.shine(ctx, -14, -12, 20, 6, -0.2, 0.7);
    // perle
    D.circle(ctx, 36, -16, 12);
    D.fillStroke(ctx, D.rad(ctx, 32, -21, 1, 36, -16, 13, [[0, '#ffffff'], [1, '#c9d6ea']]), 4.5);
    D.shine(ctx, 32, -21, 3.6, 2.4, -0.6, 0.95);
    ctx.restore();
  }

  /* ================= ARTICHAUT ================= */
  function artichaut(ctx) {
    // tige
    D.roundRect(ctx, -12, 62, 24, 30, 6);
    D.fillStroke(ctx, '#86ad4d', 6);
    ctx.beginPath(); ctx.ellipse(0, 92, 12, 5, 0, 0, TAU);
    D.fillStroke(ctx, '#d9e6a0', 4);
    // cœur du bulbe
    D.ellipse(ctx, 0, 4, 62, 76);
    D.fillStroke(ctx, '#4f8d33', 7);
    const petal = (x, y, w, h, rot, base, tip) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(-w * 0.58, 0);
      ctx.bezierCurveTo(-w * 1.0, -h * 0.45, -w * 0.5, -h * 0.86, 0, -h);
      ctx.bezierCurveTo(w * 0.5, -h * 0.86, w * 1.0, -h * 0.45, w * 0.58, 0);
      ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, 0, 0, 0, -h, [[0, base], [0.55, base], [1, tip]]), 5.5);
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.12);
      ctx.lineTo(0, -h * 0.78);
      D.stroke(ctx, 2.4, 'rgba(30,70,20,0.4)');
      ctx.restore();
    };
    const rows = [
      { y: -14, n: 3, step: 24, h: 64, w: 27, rs: 0.3, c: '#74b043' },
      { y: 16, n: 4, step: 26, h: 72, w: 30, rs: 0.34, c: '#68a73c' },
      { y: 48, n: 5, step: 27, h: 80, w: 32, rs: 0.32, c: '#7cba49' },
    ];
    for (const r of rows) {
      for (let i = 0; i < r.n; i++) {
        const k = i - (r.n - 1) / 2;
        petal(k * r.step, r.y, r.w, r.h, k * r.rs, r.c, '#8b4a9a');
      }
    }
    D.shine(ctx, -26, -26, 8, 16, 0.3, 0.35);
  }

  /* ================= OIGNON ROSÉ ================= */
  function oignon(ctx) {
    ctx.strokeStyle = INK;
    // radicelles
    ctx.lineCap = 'round';
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 5, 80);
      ctx.quadraticCurveTo(i * 9, 92, i * 14 + (i % 2 ? 3 : -3), 98);
      D.stroke(ctx, 4, '#8a6a3a');
    }
    // bulbe
    ctx.beginPath();
    ctx.moveTo(0, -78);
    ctx.bezierCurveTo(14, -58, 88, -46, 84, 12);
    ctx.bezierCurveTo(80, 62, 38, 84, 0, 82);
    ctx.bezierCurveTo(-38, 84, -80, 62, -84, 12);
    ctx.bezierCurveTo(-88, -46, -14, -58, 0, -78);
    ctx.closePath();
    D.fillStroke(ctx, D.rad(ctx, -24, -14, 8, 0, 8, 100, [[0, '#f6c4dc'], [0.5, '#dc86b4'], [1, '#a8447f']]), 7);
    ctx.save();
    ctx.clip();
    for (let k = -3; k <= 3; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 3, -74);
      ctx.bezierCurveTo(k * 32, -36, k * 36, 34, k * 10, 80);
      D.stroke(ctx, 3, 'rgba(110,28,80,0.35)');
    }
    ctx.restore();
    // collet sec
    ctx.beginPath();
    ctx.moveTo(-10, -70);
    ctx.quadraticCurveTo(-8, -92, 4, -100);
    ctx.quadraticCurveTo(14, -90, 10, -70);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, -10, 0, 10, 0, [[0, '#e3c07c'], [1, '#b98d4a']]), 5);
    ctx.beginPath();
    ctx.moveTo(-4, -76); ctx.quadraticCurveTo(0, -88, 3, -96);
    D.stroke(ctx, 2.5, 'rgba(90,60,20,0.6)');
    D.shine(ctx, -40, -14, 10, 24, 0.5, 0.5);
  }

  /* ================= CRÊPES ================= */
  function crepes(ctx) {
    const rx = 86, ry = 27, th = 15;
    const cys = [20, 5, -10, -25];
    const rnd = U.rng(11);
    cys.forEach((cy, i) => {
      ctx.beginPath();
      ctx.ellipse(0, cy + th, rx, ry, 0, 0, Math.PI);
      ctx.lineTo(-rx, cy);
      ctx.ellipse(0, cy, rx, ry, 0, Math.PI, TAU);
      ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, 0, cy, 0, cy + th + ry, [[0, i % 2 ? '#e4a03a' : '#ecae48'], [1, '#b8691a']]), 7);
    });
    const cy = cys[cys.length - 1];
    D.ellipse(ctx, 0, cy, rx, ry);
    D.fillStroke(ctx, D.rad(ctx, -22, cy - 6, 4, 0, cy, rx, [[0, '#ffe9b0'], [0.65, '#f8cd6c'], [1, '#e8a43c']]), 7);
    ctx.save();
    D.ellipse(ctx, 0, cy, rx - 4, ry - 3);
    ctx.clip();
    for (let i = 0; i < 18; i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd());
      D.ellipse(ctx, Math.cos(a) * d * rx * 0.86, cy + Math.sin(a) * d * ry * 0.82, 3 + rnd() * 6, 2 + rnd() * 3, rnd() * 3);
      ctx.fillStyle = 'rgba(176,98,28,0.42)';
      ctx.fill();
    }
    ctx.restore();
    // caramel au beurre salé
    ctx.beginPath();
    ctx.moveTo(-64, cy + 6);
    ctx.quadraticCurveTo(-42, cy - 16, -20, cy + 2);
    ctx.quadraticCurveTo(2, cy + 18, 24, cy);
    ctx.quadraticCurveTo(44, cy - 14, 64, cy + 4);
    D.stroke(ctx, 11, INK);
    ctx.stroke();
    D.stroke(ctx, 7, '#8a4513');
    D.stroke(ctx, 2.2, 'rgba(255,200,120,0.8)');
    // coulures
    for (const x of [-34, 30, 58]) {
      const y = cy + ry * Math.sqrt(Math.max(0, 1 - (x * x) / (rx * rx))) - 2;
      D.roundRect(ctx, x - 6, y, 12, 18 + (x % 3) * 3, 6);
      D.fillStroke(ctx, '#8a4513', 4);
    }
    // noix de beurre
    ctx.save();
    ctx.translate(-4, cy - 12);
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.lineTo(-10, -12); ctx.lineTo(18, -12); ctx.lineTo(18 - 8, 0); ctx.closePath();
    D.fillStroke(ctx, '#fff3b0', 5);
    D.roundRect(ctx, -18, 0, 26, 14, 4);
    D.fillStroke(ctx, D.lin(ctx, 0, 0, 0, 14, [[0, '#ffe56e'], [1, '#ffc628']]), 5);
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(18, -12); ctx.lineTo(18, 2); ctx.lineTo(8, 14); ctx.closePath();
    D.fillStroke(ctx, '#e9a91e', 5);
    ctx.restore();
  }

  /* ================= KOUIGN-AMANN ================= */
  function kouign(ctx, gold) {
    const c = gold
      ? ['#fff6b0', '#ffd23a', '#d99100', '#a86400']
      : ['#fbd488', '#e0a048', '#b46a22', '#7c3f12'];
    const N = 14;
    const lobes = (rr, amp) => {
      ctx.beginPath();
      for (let i = 0; i <= N * 10; i++) {
        const a = (i / (N * 10)) * TAU;
        const r = rr + amp * Math.abs(Math.sin((a * N) / 2));
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath();
    };
    lobes(80, 9);
    D.fillStroke(ctx, D.rad(ctx, -22, -26, 6, 0, 0, 92, [[0, c[0]], [0.45, c[1]], [0.85, c[2]], [1, c[3]]]), 7);
    // couches feuilletées en spirale
    ctx.save();
    lobes(80, 9);
    ctx.clip();
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      for (let a = 0; a < TAU * 2.4; a += 0.08) {
        const r = 8 + a * (10.5 - k * 0.3) + k * 3;
        const x = Math.cos(a + k * 2.1) * r, y = Math.sin(a + k * 2.1) * r;
        a ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      D.stroke(ctx, 4.5, 'rgba(110,55,14,0.45)');
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 20, Math.sin(a) * 20);
      ctx.quadraticCurveTo(Math.cos(a + 0.5) * 50, Math.sin(a + 0.5) * 50, Math.cos(a + 0.2) * 84, Math.sin(a + 0.2) * 84);
      D.stroke(ctx, 3, 'rgba(255,230,160,0.55)');
    }
    ctx.restore();
    // sucre caramélisé
    const rnd = U.rng(5);
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 14; i++) {
      const a = rnd() * TAU, d = 20 + rnd() * 50;
      D.circle(ctx, Math.cos(a) * d, Math.sin(a) * d, 1.8 + rnd() * 1.8);
      ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1;
    }
    D.shine(ctx, -34, -36, 22, 8, -0.7, 0.55);
    if (gold) {
      D.sparkle(ctx, 56, -50, 17, '#ffffff', 0);
      D.sparkle(ctx, -62, 36, 12, '#ffffff', 0);
      D.sparkle(ctx, 30, 62, 9, '#fffbe0', 0);
    }
  }

  /* ================= FRAISE DE PLOUGASTEL ================= */
  function fraise(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -56);
    ctx.bezierCurveTo(34, -80, 92, -62, 86, -14);
    ctx.bezierCurveTo(80, 34, 40, 74, 0, 92);
    ctx.bezierCurveTo(-40, 74, -80, 34, -86, -14);
    ctx.bezierCurveTo(-92, -62, -34, -80, 0, -56);
    ctx.closePath();
    D.fillStroke(ctx, D.rad(ctx, -26, -22, 8, 0, 6, 104, [[0, '#ff7f86'], [0.55, '#e62c42'], [1, '#a8132a']]), 7);
    const rows = [
      [-34, [-50, -18, 18, 50]], [-8, [-64, -32, 0, 32, 64]], [18, [-48, -16, 16, 48]],
      [42, [-30, 0, 30]], [64, [-14, 14]], [80, [0]],
    ];
    for (const row of rows) {
      for (const x of row[1]) {
        ctx.save();
        ctx.translate(x, row[0]);
        ctx.rotate(x * 0.006);
        D.ellipse(ctx, 0, 0, 4.6, 7);
        D.fillStroke(ctx, '#ffe58a', 2.4, 'rgba(110,15,30,0.75)');
        ctx.restore();
      }
    }
    // calice
    const lf = (ang, len) => {
      ctx.save();
      ctx.translate(0, -62);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(16, -len * 0.5, 0, -len);
      ctx.quadraticCurveTo(-16, -len * 0.5, 0, 0);
      D.fillStroke(ctx, D.lin(ctx, 0, 0, 0, -len, [[0, '#3f8f32'], [1, '#77c94e']]), 5.5);
      ctx.restore();
    };
    lf(-1.5, 40); lf(1.5, 40); lf(-0.8, 44); lf(0.8, 44); lf(0, 42);
    D.roundRect(ctx, -5, -98, 10, 32, 4);
    D.fillStroke(ctx, '#55a53b', 5);
    D.shine(ctx, -46, -34, 11, 22, 0.45, 0.55);
  }

  /* ================= POMME À CIDRE ================= */
  function pomme(ctx) {
    ctx.beginPath();
    ctx.moveTo(0, -60);
    ctx.bezierCurveTo(32, -84, 94, -62, 90, -4);
    ctx.bezierCurveTo(86, 54, 44, 90, 0, 78);
    ctx.bezierCurveTo(-44, 90, -86, 54, -90, -4);
    ctx.bezierCurveTo(-94, -62, -32, -84, 0, -60);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, 0, -80, 0, 90, [[0, '#d9e450'], [1, '#8fb722']]), 7);
    ctx.save();
    ctx.clip();
    ctx.fillStyle = D.rad(ctx, -48, 8, 4, -48, 8, 96, [[0, 'rgba(232,70,46,0.95)'], [0.6, 'rgba(232,70,46,0.55)'], [1, 'rgba(232,70,46,0)']]);
    ctx.fillRect(-100, -100, 200, 200);
    ctx.restore();
    // creux de la queue
    ctx.beginPath();
    ctx.ellipse(0, -58, 14, 6, 0, 0, TAU);
    D.stroke(ctx, 3, 'rgba(60,40,10,0.5)');
    ctx.beginPath();
    ctx.moveTo(0, -60);
    ctx.quadraticCurveTo(8, -82, 4, -98);
    D.stroke(ctx, 11, INK);
    ctx.stroke();
    D.stroke(ctx, 6.5, '#8a5a2b');
    // feuille
    ctx.save();
    ctx.translate(6, -82);
    ctx.rotate(0.9);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(10, -16, 38, -20, 56, -6);
    ctx.bezierCurveTo(40, 14, 12, 14, 0, 0);
    D.fillStroke(ctx, D.lin(ctx, 0, 0, 56, 0, [[0, '#3f8f32'], [1, '#7acb52']]), 5);
    ctx.beginPath(); ctx.moveTo(4, -2); ctx.lineTo(46, -6);
    D.stroke(ctx, 2.5, 'rgba(30,80,24,0.7)');
    ctx.restore();
    D.shine(ctx, -44, -34, 12, 24, 0.5, 0.6);
    D.shine(ctx, -52, -60, 4, 4, 0, 0.8);
  }

  /* ================= SARDINE ================= */
  function sardine(ctx) {
    ctx.save();
    ctx.rotate(-0.1);
    // queue
    ctx.beginPath();
    ctx.moveTo(-50, 0);
    ctx.lineTo(-104, -40);
    ctx.quadraticCurveTo(-86, 0, -104, 40);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, -104, 0, -50, 0, [[0, '#24598e'], [1, '#4c93c8']]), 7);
    // nageoires
    ctx.beginPath(); ctx.moveTo(-16, -34); ctx.lineTo(6, -64); ctx.lineTo(32, -38); ctx.closePath();
    D.fillStroke(ctx, '#24598e', 6.5);
    ctx.beginPath(); ctx.moveTo(-8, 34); ctx.lineTo(8, 58); ctx.lineTo(30, 36); ctx.closePath();
    D.fillStroke(ctx, '#8fbbdc', 6.5);
    // corps
    ctx.beginPath();
    ctx.moveTo(96, 6);
    ctx.bezierCurveTo(82, -26, 36, -46, -8, -42);
    ctx.bezierCurveTo(-30, -40, -46, -26, -62, -11);
    ctx.lineTo(-62, 11);
    ctx.bezierCurveTo(-46, 26, -30, 40, -8, 42);
    ctx.bezierCurveTo(36, 46, 82, 32, 96, 6);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, 0, -44, 0, 44, [[0, '#1f5588'], [0.36, '#3d84bb'], [0.5, '#c7dfec'], [1, '#f6fafc']]), 7.5);
    ctx.save();
    ctx.clip();
    // écailles
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 7; c++) {
        const x = -50 + c * 17 + (r % 2) * 8, y = -22 + r * 15;
        ctx.beginPath();
        ctx.arc(x, y, 8, 0.2, Math.PI - 0.2);
        D.stroke(ctx, 2, 'rgba(255,255,255,0.35)');
      }
    }
    ctx.beginPath(); ctx.moveTo(86, 2); ctx.bezierCurveTo(40, -8, -20, -10, -60, -2);
    D.stroke(ctx, 3, 'rgba(255,255,255,0.55)');
    ctx.restore();
    // ouïe, œil, bouche
    ctx.beginPath(); ctx.moveTo(46, -30); ctx.quadraticCurveTo(34, 0, 46, 32);
    D.stroke(ctx, 4, 'rgba(36,70,110,0.8)');
    D.circle(ctx, 68, -8, 13);
    D.fillStroke(ctx, '#ffffff', 5);
    D.circle(ctx, 71, -7, 6.2);
    ctx.fillStyle = INK; ctx.fill();
    D.shine(ctx, 73, -10, 2.4, 2.4, 0, 1);
    ctx.beginPath(); ctx.moveTo(92, 8); ctx.quadraticCurveTo(84, 14, 76, 12);
    D.stroke(ctx, 3.5, INK);
    D.shine(ctx, 10, -30, 28, 5, -0.1, 0.45);
    ctx.restore();
  }

  /* ================= TOURTEAU ================= */
  function tourteau(ctx) {
    const red = '#e5452e';
    const limb = (pts, w) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      D.stroke(ctx, w + 7, INK);
      D.stroke(ctx, w, red);
    };
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        limb([[s * 40, 14 + i * 14], [s * (74 + i * 3), 14 + i * 15], [s * (86 + i * 2), 40 + i * 14]], 10);
      }
    }
    // bras
    for (const s of [-1, 1]) limb([[s * 34, -6], [s * 62, -34], [s * 70, -52]], 12);
    // pinces
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(s * 70, -62);
      ctx.rotate(s * 0.35);
      ctx.beginPath();
      ctx.moveTo(-6, 22);
      ctx.bezierCurveTo(-34, 14, -30, -22, -10, -32);
      ctx.lineTo(0, -12);
      ctx.lineTo(10, -34);
      ctx.bezierCurveTo(34, -22, 34, 14, 8, 22);
      ctx.closePath();
      D.fillStroke(ctx, D.rad(ctx, -8, -4, 4, 0, 0, 38, [[0, '#ff7a5c'], [1, '#c92f1c']]), 7);
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, 10);
      D.stroke(ctx, 4, INK);
      ctx.restore();
    }
    // carapace
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * TAU;
      const r = 1 + 0.035 * Math.sin(a * 16);
      const x = Math.cos(a) * 62 * r, y = 12 + Math.sin(a) * 44 * r;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath();
    D.fillStroke(ctx, D.rad(ctx, -18, -2, 6, 0, 12, 76, [[0, '#ff8666'], [0.55, red], [1, '#ae2a1a']]), 7.5);
    // yeux
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(s * 16, -22); ctx.lineTo(s * 19, -42);
      D.stroke(ctx, 11, INK);
      ctx.stroke();
      D.stroke(ctx, 5, red);
      D.circle(ctx, s * 20, -48, 12);
      D.fillStroke(ctx, '#ffffff', 5);
      D.circle(ctx, s * 21, -46, 5.6);
      ctx.fillStyle = INK; ctx.fill();
    }
    // sourire
    ctx.beginPath();
    ctx.arc(0, 8, 16, 0.25, Math.PI - 0.25);
    D.stroke(ctx, 4.5, INK);
    D.shine(ctx, -30, -4, 20, 7, -0.5, 0.55);
  }

  /* ================= COQUILLE SAINT-JACQUES ================= */
  function coquille(ctx) {
    ctx.save();
    ctx.translate(0, -10);
    const H = [0, 70];
    const a0 = -Math.PI / 2 - 0.92, a1 = -Math.PI / 2 + 0.92;
    const edge = (a) => {
      const k = (a - a0) / (a1 - a0);
      return 120 + 9 * Math.abs(Math.sin(k * Math.PI * 4.5));
    };
    // oreillettes (charnière)
    ctx.beginPath();
    ctx.moveTo(-40, 68); ctx.lineTo(40, 68); ctx.lineTo(30, 86); ctx.lineTo(-30, 86);
    ctx.closePath();
    D.fillStroke(ctx, '#f3d2b8', 6.5);
    // éventail
    ctx.beginPath();
    ctx.moveTo(H[0], H[1]);
    const N = 90;
    for (let i = 0; i <= N; i++) {
      const a = a0 + ((a1 - a0) * i) / N;
      const r = edge(a);
      ctx.lineTo(H[0] + Math.cos(a) * r, H[1] + Math.sin(a) * r);
    }
    ctx.closePath();
    D.fillStroke(ctx, D.rad(ctx, 0, 70, 6, 0, 70, 130, [[0, '#fbe3cf'], [0.5, '#f1b58f'], [1, '#e08560']]), 7.5);
    ctx.save();
    ctx.clip();
    for (let i = 0; i <= 9; i++) {
      const a = a0 + ((a1 - a0) * i) / 9;
      ctx.beginPath();
      ctx.moveTo(H[0], H[1]);
      ctx.lineTo(H[0] + Math.cos(a) * 140, H[1] + Math.sin(a) * 140);
      D.stroke(ctx, 3.4, 'rgba(150,64,34,0.5)');
    }
    for (const rr of [50, 80, 104]) {
      ctx.beginPath();
      ctx.arc(H[0], H[1], rr, a0, a1);
      D.stroke(ctx, 2.6, 'rgba(255,255,255,0.4)');
    }
    ctx.restore();
    D.shine(ctx, -36, -34, 22, 7, -0.9, 0.55);
    ctx.restore();
  }

  /* ================= OURSIN (DANGER) ================= */
  function oursin(ctx) {
    const N = 22;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU + 0.1;
      const L = i % 2 ? 84 : 98;
      const bw = 0.11;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - bw) * 46, Math.sin(a - bw) * 46);
      ctx.lineTo(Math.cos(a) * L, Math.sin(a) * L);
      ctx.lineTo(Math.cos(a + bw) * 46, Math.sin(a + bw) * 46);
      ctx.closePath();
      D.fillStroke(ctx, i % 2 ? '#5b2f86' : '#47226d', 5);
    }
    D.circle(ctx, 0, 0, 58);
    D.fillStroke(ctx, D.rad(ctx, -18, -20, 6, 0, 0, 66, [[0, '#8d57c4'], [0.6, '#52286f'], [1, '#2c1242']]), 7.5);
    // yeux furieux
    for (const s of [-1, 1]) {
      D.ellipse(ctx, s * 23, -6, 14, 17, s * 0.1);
      D.fillStroke(ctx, '#ffffff', 5);
      D.circle(ctx, s * 20, -2, 7.5);
      ctx.fillStyle = '#d4162b'; ctx.fill();
      D.circle(ctx, s * 20, -2, 3.6);
      ctx.fillStyle = INK; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(s * 40, -34);
      ctx.lineTo(s * 8, -16);
      D.stroke(ctx, 8, INK);
    }
    // bouche en dents de scie
    ctx.beginPath();
    ctx.moveTo(-28, 24);
    for (let i = 0; i <= 8; i++) ctx.lineTo(-28 + i * 7, i % 2 ? 24 : 38);
    ctx.lineTo(28, 24);
    ctx.closePath();
    D.fillStroke(ctx, '#ffffff', 4.5);
    D.shine(ctx, -30, -34, 14, 6, -0.6, 0.35);
  }

  /* ================= BOLÉE DE CIDRE (BONUS : MARÉE BASSE) ================= */
  function bolee(ctx) {
    ctx.save();
    ctx.translate(0, 6);
    // pied
    D.roundRect(ctx, -34, 58, 68, 16, 7);
    D.fillStroke(ctx, '#e9dfc6', 6.5);
    // bol
    ctx.beginPath();
    ctx.moveTo(-82, -22);
    ctx.bezierCurveTo(-84, 30, -54, 64, -32, 66);
    ctx.lineTo(32, 66);
    ctx.bezierCurveTo(54, 64, 84, 30, 82, -22);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, -82, 0, 82, 0, [[0, '#e5dbc2'], [0.3, '#fffaf0'], [0.72, '#fffaf0'], [1, '#d8cdb0']]), 7.5);
    // décor de faïence de Quimper
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#2d62b8';
    ctx.fillRect(-90, -6, 180, 7);
    ctx.fillRect(-90, 52, 180, 5);
    ctx.fillStyle = '#2d62b8';
    for (let i = -7; i <= 7; i++) { D.circle(ctx, i * 12, 10, 2.6); ctx.fill(); }
    ctx.restore();
    // fleur
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      D.ellipse(ctx, Math.cos(a) * 14, 30 + Math.sin(a) * 14, 8, 11, a + Math.PI / 2);
      D.fillStroke(ctx, '#2d62b8', 3.5);
    }
    D.circle(ctx, 0, 30, 6.5);
    D.fillStroke(ctx, '#e2412e', 3);
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 24, 38);
      ctx.quadraticCurveTo(s * 44, 38, s * 52, 22);
      ctx.quadraticCurveTo(s * 36, 28, s * 24, 38);
      D.fillStroke(ctx, '#2d62b8', 3);
    }
    // cidre doré
    D.ellipse(ctx, 0, -22, 82, 20);
    D.fillStroke(ctx, D.lin(ctx, 0, -42, 0, -2, [[0, '#f7c44a'], [1, '#e29a1e']]), 7);
    // mousse
    const foam = [[-56, -28, 17], [-30, -42, 21], [2, -48, 23], [34, -42, 20], [60, -28, 17], [-6, -26, 19], [-34, -22, 14], [30, -22, 15]];
    for (const f of foam) {
      D.circle(ctx, f[0], f[1], f[2]);
      D.fillStroke(ctx, D.rad(ctx, f[0] - f[2] * 0.3, f[1] - f[2] * 0.3, 1, f[0], f[1], f[2], [[0, '#ffffff'], [1, '#e7edf2']]), 5);
    }
    D.shine(ctx, -22, -52, 9, 4, -0.5, 0.9);
    D.shine(ctx, -66, 10, 7, 24, 0.1, 0.45);
    ctx.restore();
  }


  /* ================= MOULE DE BOUCHOT ================= */
  function moule(ctx) {
    ctx.save();
    ctx.rotate(-0.42);
    ctx.translate(4, 4);
    const shell = (k) => {
      ctx.beginPath();
      ctx.moveTo(-90 * k, 38 * k);
      ctx.bezierCurveTo(-62 * k, -22 * k, -10 * k, -68 * k, 52 * k, -64 * k);
      ctx.bezierCurveTo(100 * k, -60 * k, 106 * k, 8 * k, 72 * k, 44 * k);
      ctx.bezierCurveTo(32 * k, 80 * k, -52 * k, 76 * k, -90 * k, 38 * k);
      ctx.closePath();
    };
    shell(1);
    D.fillStroke(ctx, D.lin(ctx, -80, -50, 80, 70, [[0, '#4a62b8'], [0.45, '#25356f'], [1, '#141f48']]), 8);
    ctx.save();
    shell(1);
    ctx.clip();
    for (const k of [0.86, 0.72, 0.58]) {                 // stries de croissance
      ctx.save();
      ctx.translate(-90, 38);
      ctx.scale(k, k);
      ctx.translate(90, -38);
      shell(1);
      ctx.restore();
      D.stroke(ctx, 2.8, 'rgba(160,180,255,0.34)');
    }
    ctx.restore();
    // coquille entrouverte : la chair orangée
    ctx.beginPath();
    ctx.moveTo(-36, -2);
    ctx.bezierCurveTo(-8, -42, 46, -54, 78, -30);
    ctx.bezierCurveTo(62, -8, 8, 10, -36, -2);
    ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, 0, -50, 0, 10, [[0, '#ffc86a'], [1, '#ff8d2e']]), 5);
    ctx.beginPath();
    ctx.moveTo(-20, -8); ctx.bezierCurveTo(6, -30, 34, -36, 58, -26);
    D.stroke(ctx, 2.6, 'rgba(255,255,255,0.6)');
    D.shine(ctx, -40, 30, 26, 5, -0.55, 0.45);
    D.shine(ctx, 36, -52, 12, 4, -0.3, 0.5);
    ctx.restore();
  }

  /* ================= OMELETTE DE LA MÈRE POULARD ================= */
  function omelette(ctx) {
    ctx.save();
    ctx.translate(-10, 4);
    // manche de la poêle en cuivre
    D.roundRect(ctx, 54, -11, 56, 22, 10);
    D.fillStroke(ctx, D.lin(ctx, 0, -11, 0, 11, [[0, '#4a3a34'], [1, '#2a201e']]), 6.5);
    D.circle(ctx, 98, 0, 3.2);
    ctx.fillStyle = '#cfa56b'; ctx.fill();
    // poêle
    D.circle(ctx, 0, 0, 74);
    D.fillStroke(ctx, D.lin(ctx, -60, -60, 60, 60, [[0, '#f0a35e'], [0.5, '#c8702c'], [1, '#8f4a1c']]), 8);
    D.circle(ctx, 0, 0, 58);
    D.fillStroke(ctx, D.rad(ctx, -14, -16, 4, 0, 0, 64, [[0, '#6d3d1c'], [1, '#43230f']]), 4);
    // omelette dorée, pliée en deux
    ctx.beginPath();
    ctx.moveTo(-52, 16);
    ctx.bezierCurveTo(-54, -34, -8, -52, 28, -34);
    ctx.bezierCurveTo(58, -18, 54, 26, 20, 38);
    ctx.bezierCurveTo(-8, 48, -42, 42, -52, 16);
    ctx.closePath();
    D.fillStroke(ctx, D.rad(ctx, -14, -20, 4, -4, 0, 74, [[0, '#fff0a0'], [0.5, '#ffd24a'], [1, '#e9962a']]), 6.5);
    ctx.save();
    ctx.clip();
    ctx.beginPath();                                       // pli central
    ctx.moveTo(-50, 12); ctx.bezierCurveTo(-18, -14, 20, -18, 54, -4);
    D.stroke(ctx, 3.6, 'rgba(176,100,20,0.7)');
    ctx.fillStyle = 'rgba(170,92,20,0.55)';                 // dorures
    for (const q of [[-30, 22, 5], [-8, 28, 4], [20, 20, 6], [34, 4, 4], [-18, -22, 4], [10, -26, 3.4]]) { D.circle(ctx, q[0], q[1], q[2]); ctx.fill(); }
    ctx.restore();
    // brins de persil
    ctx.fillStyle = '#4bb23d';
    for (const q of [[-6, -6, 0.5], [18, 10, -0.7], [-30, 4, 1.1], [30, -14, 0.2]]) {
      ctx.save(); ctx.translate(q[0], q[1]); ctx.rotate(q[2]);
      D.roundRect(ctx, -6, -2.2, 12, 4.4, 2.2); ctx.fill();
      ctx.restore();
    }
    D.shine(ctx, -22, -26, 16, 5, -0.5, 0.75);
    ctx.restore();
  }

  /* ================= REGISTRE ================= */
  const L = [
    { id: 'chou', name: 'Chou-fleur', origin: 'Roscoff et Saint-Pol-de-Léon : la « Ceinture dorée » bretonne.', pts: 1, juice: '#fff1c4', flesh: '#fffbe8', snd: 'soft', hit: 0.96, draw: chou },
    { id: 'beurre', name: 'Beurre salé', origin: 'Pays de franc-salé : ici, le beurre se sale sans complexe.', pts: 1, juice: '#ffd84a', flesh: '#fff3a8', snd: 'soft', hit: 1.0, draw: beurre },
    { id: 'huitre', name: 'Huître', origin: 'Cancale, Belon, Quiberon : la mer au bout de la fourchette.', pts: 2, juice: '#bcd9ea', flesh: '#eef6f9', snd: 'wet', hit: 0.96, draw: huitre },
    { id: 'artichaut', name: 'Artichaut', origin: 'Le « Camus de Bretagne », star des légumes du Léon.', pts: 1, juice: '#a8d96a', flesh: '#e0efa6', snd: 'crisp', hit: 0.94, draw: artichaut },
    { id: 'oignon', name: 'Oignon rosé', origin: 'Oignon rosé de Roscoff AOP, vendu jadis à vélo par les « Johnnies ».', pts: 1, juice: '#eaa4cb', flesh: '#fbe3ef', snd: 'crisp', hit: 0.94, draw: oignon },
    { id: 'crepes', name: 'Crêpes', origin: 'Au froment ou au blé noir, avec du beurre salé, évidemment.', pts: 1, juice: '#f7cf7c', flesh: '#fbe2ac', snd: 'soft', hit: 1.0, draw: crepes },
    { id: 'kouign', name: 'Kouign-amann', origin: '« Gâteau au beurre » en breton, né à Douarnenez.', pts: 2, juice: '#e0a043', flesh: '#fbd58a', snd: 'soft', hit: 0.96, draw: (c) => kouign(c, false) },
    { id: 'fraise', name: 'Fraise de Plougastel', origin: 'La presqu’île de Plougastel-Daoulas cultive la fraise depuis le XVIIIᵉ siècle.', pts: 1, juice: '#ff5468', flesh: '#ffb3bb', snd: 'wet', hit: 0.96, draw: fraise },
    { id: 'pomme', name: 'Pomme à cidre', origin: 'Cornouaille, Fouesnant : le cidre breton se boit en bolée.', pts: 1, juice: '#e9e57e', flesh: '#fffbd0', snd: 'crisp', hit: 0.98, draw: pomme },
    { id: 'sardine', name: 'Sardine', origin: 'Douarnenez, Concarneau, Quiberon : les conserveries ont fait sa gloire.', pts: 1, juice: '#b2d0e2', flesh: '#ffc2b4', snd: 'wet', hit: 1.0, draw: sardine },
    { id: 'tourteau', name: 'Tourteau', origin: 'Le crabe des côtes bretonnes, pêché au casier.', pts: 2, juice: '#ff7b5c', flesh: '#fff1dc', snd: 'crisp', hit: 1.02, draw: tourteau },
    { id: 'coquille', name: 'Coquille Saint-Jacques', origin: 'Baie de Saint-Brieuc : pêche réglementée d’octobre à mai.', pts: 2, juice: '#f8dcc8', flesh: '#fff4ea', snd: 'wet', hit: 1.0, draw: coquille },
    { id: 'moule', name: 'Moule de bouchot', origin: 'Baie du Mont-Saint-Michel : élevées sur des pieux de bois, elles ont leur AOP.', pts: 1, juice: '#ffa24a', flesh: '#ffd9a0', snd: 'wet', hit: 1.0, draw: moule },
    { id: 'omelette', name: 'Omelette de la Mère Poulard', origin: 'Mont-Saint-Michel : battue au fouet et cuite dans une poêle en cuivre.', pts: 2, juice: '#ffd23a', flesh: '#fff0a0', snd: 'soft', hit: 1.02, draw: omelette },
  ];
  L.forEach((p) => { p.kind = 'product'; });

  const SPECIAL = [
    { id: 'oursin', name: 'Oursin', kind: 'hazard', origin: 'Attention, ça pique ! Ne tranche jamais un oursin.', pts: 0, juice: '#7b3fa8', flesh: '#c9a4ea', snd: 'bomb', hit: 0.98, draw: oursin },
    { id: 'bolee', name: 'Bolée de cidre', kind: 'power', power: 'slow', origin: 'Une gorgée de cidre et la marée ralentit.', pts: 3, juice: '#f5c04a', flesh: '#fff3c9', snd: 'wet', hit: 1.05, draw: bolee, aura: '#58c8ff' },
    { id: 'kouign_or', name: 'Kouign-amann doré', kind: 'power', power: 'frenzy', origin: 'Le gâteau d’or lance le fest-noz !', pts: 3, juice: '#ffd23a', flesh: '#fff0a0', snd: 'soft', hit: 1.05, draw: (c) => kouign(c, true), aura: '#ffd23a' },
  ];

  const ALL = L.concat(SPECIAL);
  const byId = {};
  ALL.forEach((p) => { byId[p.id] = p; });

  MG.products = { list: L, special: SPECIAL, all: ALL, byId };
})();
