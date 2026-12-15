/* Micheline — jeu 5 « Curl'Breizh » : l'art. La piste est vue en perspective, de derrière la lanceuse (une vraie caméra : projection, inclinaison, zoom sur la maison) ;
   on y dessine la glace, les bandes de marinière, la maison, les pierres (rouges pour Micheline, jaunes pour les autres), Micheline de dos qui respire,
   ses deux brosseurs, la ligne de visée, et les petits cadrans (souffle, intensité, endurance). Tout est au même feutre épais, encre bleu marine, que le reste du jeu.
   Repère du monde : x vers la droite, y vers la maison (0 = le hack), z vers le haut ; tout en mètres (voir levels.js). */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                   // les textes viennent de js/lang/<langue>/curling.js
  const C = MG.curling;
  const D = MG.draw, U = MG.util, TAU = U.TAU, INK = D.INK;
  const T = (C.art = {});
  const G = C.G, RINGS = C.RINGS, TEE = G.tee;
  const FONT = "'Lilita One','Arial Rounded MT Bold','Trebuchet MS',system-ui,sans-serif";
  T.FONT = FONT;

  /* les trois lieux : le voile posé sur le décor, les rayures des bandes, le dessus des bandes */
  T.THEMES = {
    cancale: { veil: 'rgba(16,36,86,.36)', stripe: ['#243f86', '#fffdf6'], top: '#f6e3b0', wall: '#1b3270', trim: '#e23b2e' },
    stmalo: { veil: 'rgba(14,30,72,.40)', stripe: ['#1f3a73', '#f4efe0'], top: '#e8d7a8', wall: '#17285f', trim: '#ffc928' },
    mont: { veil: 'rgba(20,24,70,.42)', stripe: ['#2c2f7c', '#f0d98a'], top: '#d9d2f2', wall: '#1d1f5c', trim: '#9fb2ff' },
  };
  /* les deux équipes : le dessus de la pierre (le « capuchon ») */
  T.TEAM = [
    { cap: '#e23b2e', light: '#ff9a88', dark: '#9c1f16' },        // Micheline
    { cap: '#ffc928', light: '#fff1a3', dark: '#b88200' },        // les autres
  ];

  function ink(ctx, w, col) { ctx.lineWidth = w; ctx.strokeStyle = col || INK; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };

  /** du texte dans la police du jeu, avec ou sans contour d'encre */
  T.text = function (ctx, str, x, y, size, color, align, plain) {
    ctx.font = Math.round(size) + 'px ' + FONT;
    ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    if (!plain) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2.5, size * 0.24); ctx.strokeStyle = INK; ctx.strokeText(str, x, y); }
    ctx.fillStyle = color || '#fff'; ctx.fillText(str, x, y);
  };
  /** la taille de police qui fait tenir le texte dans maxW */
  T.fitText = function (ctx, str, size, maxW) {
    ctx.font = Math.round(size) + 'px ' + FONT;
    const w = ctx.measureText(str).width;
    return w > maxW ? size * maxW / w : size;
  };

  /** un panneau de papier à bandeau bleu (comme ceux de Fusion'Breizh) ; le bandeau est haut de c × 1,05 */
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
    if (title) T.text(ctx, title, x + w / 2, y + c * 0.55, Math.min(c * 0.6, T.fitText(ctx, title, c * 0.6, w * 0.9)), '#fff1cf', 'center');
  };

  /* ======================================================================
     La caméra : une vraie perspective, derrière la lanceuse et au-dessus de la glace
     ====================================================================== */
  class Cam {
    constructor() { this.set({ pitch: 0.7, d: 20, yf: 5, F: 1000, cx0: 0, cy0: 0 }); }
    /** pose = { pitch (rad, vers le bas), d (distance au point visé), yf (le point visé sur la glace), F (focale en px), cx0, cy0 (où tombe le point visé à l'écran) } */
    set(p) {
      this.pitch = p.pitch; this.sinT = Math.sin(p.pitch); this.cosT = Math.cos(p.pitch);
      this.camY = p.yf - p.d * this.cosT; this.camH = p.d * this.sinT; this.camX = p.camX || 0;
      this.F = p.F; this.cx0 = p.cx0; this.cy0 = p.cy0;
    }
    /** le point (x, y, z) du monde à l'écran : o.x, o.y, et o.k = pixels par mètre à cette profondeur ; o.depth = la profondeur */
    proj(x, y, z, o) {
      const Y = y - this.camY, Z = (z || 0) - this.camH;
      let depth = Y * this.cosT - Z * this.sinT;
      const vert = Y * this.sinT + Z * this.cosT;
      if (depth < 0.4) depth = 0.4;
      const k = this.F / depth;
      o.x = this.cx0 + (x - this.camX) * k; o.y = this.cy0 - vert * k; o.k = k; o.depth = depth;
      return o;
    }
  }
  T.Cam = Cam;
  const tmpA = { x: 0, y: 0, k: 0, depth: 0 }, tmpB = { x: 0, y: 0, k: 0, depth: 0 }, tmpC = { x: 0, y: 0, k: 0, depth: 0 }, tmpD = { x: 0, y: 0, k: 0, depth: 0 };

  /** une pose qui fait tenir la piste dans le cadre vp = { x, y, w, h } : spec = { pitch, d, yf, fitW, yA, yB, rA, rB } (yA, yB : les deux bouts de glace à montrer, aux rangées rA > rB du cadre, de 0 à 1) */
  T.fitPose = function (vp, spec) {
    const sinT = Math.sin(spec.pitch), cosT = Math.cos(spec.pitch), camY = spec.yf - spec.d * cosT, camH = spec.d * sinT;
    const u = (y) => { const Y = y - camY, depth = Y * cosT + camH * sinT, vert = Y * sinT - camH * cosT; return -vert / depth; };
    const uA = u(spec.yA), uB = u(spec.yB);
    const Fw = vp.w * spec.d / spec.fitW, Fh = vp.h * (spec.rA - spec.rB) / (uA - uB);
    const F = Math.min(Fw, Fh);
    return { pitch: spec.pitch, d: spec.d, yf: spec.yf, F, cx0: vp.x + vp.w / 2, cy0: vp.y + vp.h * (spec.rA + spec.rB) / 2 - F * (uA + uB) / 2 };
  };
  T.lerpPose = function (a, b, k, out) {
    out = out || {};
    out.pitch = lerp(a.pitch, b.pitch, k); out.d = lerp(a.d, b.d, k); out.yf = lerp(a.yf, b.yf, k);
    out.F = lerp(a.F, b.F, k); out.cx0 = lerp(a.cx0, b.cx0, k); out.cy0 = lerp(a.cy0, b.cy0, k);
    return out;
  };
  const DEG = Math.PI / 180;
  /** les deux points de vue : de loin (on vise : toute la piste) et de près (la pierre arrive : la maison, en gros) */
  T.AIM = { pitch: 40 * DEG, d: 21, yf: 5.8, fitW: 6, yA: -0.5, yB: TEE + 2.6, rA: 0.9, rB: 0.14 };
  T.HOUSE = { pitch: 53 * DEG, d: 10.5, yf: 9.4, fitW: 5.4, yA: TEE - 3.9, yB: TEE + 2.3, rA: 0.93, rB: 0.08 };

  /** l'ellipse d'un cercle posé à la hauteur z : { x, y } son centre à l'écran, rx et ry ses rayons (le rayon vertical est écrasé par la perspective) */
  function flat(cam, x, y, z, r, o) {
    const p = cam.proj(x, y, z, tmpA);
    o.x = p.x; o.y = p.y; o.k = p.k; o.rx = r * p.k; o.ry = o.rx * Math.max(0.04, (cam.camH - z) / p.depth);
    return o;
  }
  T.flat = flat;

  /* ======================================================================
     La piste
     ====================================================================== */
  const NEAR = -1.7, WALL_H = 1.15, BOARD_H = 0.5, BOARD_T = 0.3;
  T.NEAR = NEAR;
  const scratches = (() => {
    const r = U.rng(11), a = [];
    for (let i = 0; i < 20; i++) { const x = (r() - 0.5) * 3.9, y0 = NEAR + r() * 12.5, len = 1.2 + r() * 4.5; a.push({ x0: x, y0, x1: x + (r() - 0.5) * 0.7, y1: y0 + len, a: 0.1 + r() * 0.14 }); }
    return a;
  })();

  function quadW(ctx, cam, ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz) {
    ctx.beginPath();
    let p = cam.proj(ax, ay, az, tmpC); ctx.moveTo(p.x, p.y);
    p = cam.proj(bx, by, bz, tmpC); ctx.lineTo(p.x, p.y);
    p = cam.proj(cx, cy, cz, tmpC); ctx.lineTo(p.x, p.y);
    p = cam.proj(dx, dy, dz, tmpC); ctx.lineTo(p.x, p.y);
    ctx.closePath();
  }
  function circleW(ctx, cam, x, y, r, n) {
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, p = cam.proj(x + Math.cos(a) * r, y + Math.sin(a) * r, 0, tmpC);
      if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
    }
    ctx.closePath();
  }
  /** une bande peinte en travers de la glace (ou le long) : le rectangle [x0, x1] × [y0, y1] */
  function stripe(ctx, cam, x0, x1, y0, y1, col) {
    quadW(ctx, cam, x0, y0, 0, x1, y0, 0, x1, y1, 0, x0, y1, 0);
    ctx.fillStyle = col; ctx.fill();
  }

  /** la piste entière : mur du fond, glace, lignes, maison, bandes. o = { t } */
  T.drawSheet = function (ctx, cam, themeId, o) {
    o = o || {};
    const th = T.THEMES[themeId] || T.THEMES.cancale, half = G.half, near = NEAR, wall = G.wall;
    const k0 = cam.proj(0, near, 0, tmpD).k;
    const lwid = Math.max(1, k0 * 0.03);
    // le mur du fond : rayures verticales, filet de couleur, guirlande
    const wl = -half - BOARD_T, wr = half + BOARD_T;
    quadW(ctx, cam, wl, wall, 0, wr, wall, 0, wr, wall, WALL_H, wl, wall, WALL_H);
    ctx.fillStyle = th.wall; ctx.fill();
    ctx.save();
    quadW(ctx, cam, wl, wall, 0, wr, wall, 0, wr, wall, WALL_H, wl, wall, WALL_H); ctx.clip();
    const sw = 0.55;
    for (let i = 0, x = wl; x < wr; i++, x += sw) {
      if (i % 2) continue;
      quadW(ctx, cam, x, wall, 0, Math.min(wr, x + sw), wall, 0, Math.min(wr, x + sw), wall, WALL_H, x, wall, WALL_H);
      ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fill();
    }
    quadW(ctx, cam, wl, wall, WALL_H * 0.82, wr, wall, WALL_H * 0.82, wr, wall, WALL_H * 0.9, wl, wall, WALL_H * 0.9);
    ctx.fillStyle = th.trim; ctx.fill();
    ctx.restore();
    quadW(ctx, cam, wl, wall, 0, wr, wall, 0, wr, wall, WALL_H, wl, wall, WALL_H); ink(ctx, lwid * 1.6);
    {
      const a = cam.proj(wl, wall, WALL_H, tmpA), b = cam.proj(wr, wall, WALL_H, tmpB), bw = b.x - a.x;
      if (bw > 20) { ctx.save(); ctx.translate(a.x, a.y - bw * 0.17 + bw * 0.012); MG.orn.bunting(ctx, bw, bw * 0.17); ctx.restore(); }
    }
    // la glace
    const topY = cam.proj(0, wall, 0, tmpA).y, botY = cam.proj(0, near, 0, tmpB).y;
    quadW(ctx, cam, -half, near, 0, half, near, 0, half, wall, 0, -half, wall, 0);
    ctx.fillStyle = D.lin(ctx, 0, topY, 0, botY, [[0, '#cfe6f6'], [0.5, '#e4f3fc'], [1, '#fafeff']]);
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.lineCap = 'round';
    for (const s of scratches) {
      const a = cam.proj(s.x0, s.y0, 0, tmpA), b = cam.proj(s.x1, s.y1, 0, tmpB);
      ctx.strokeStyle = 'rgba(120,170,215,' + s.a + ')'; ctx.lineWidth = Math.max(0.6, a.k * 0.012);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // deux reflets longs, doux
    ctx.fillStyle = 'rgba(255,255,255,.34)';
    quadW(ctx, cam, -1.5, near, 0, -0.95, near, 0, -0.78, wall, 0, -1.0, wall, 0); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.2)';
    quadW(ctx, cam, 0.7, near, 0, 1.0, near, 0, 0.88, wall, 0, 0.66, wall, 0); ctx.fill();
    // lignes : ligne de lâcher, ligne de hog (bleues), ligne centrale, ligne de tee, ligne de fond
    stripe(ctx, cam, -half, half, G.nearHog - 0.09, G.nearHog + 0.09, 'rgba(47,95,208,.85)');
    stripe(ctx, cam, -half, half, G.hog - 0.09, G.hog + 0.09, 'rgba(47,95,208,.9)');
    stripe(ctx, cam, -0.025, 0.025, near, wall, 'rgba(36,63,134,.45)');
    // la maison : bleu, blanc, rouge, bouton
    const fills = ['#fbfdff', '#ee5a4c', '#fbfdff', '#6aa6ee'];
    for (let i = RINGS.length - 1; i >= 0; i--) { circleW(ctx, cam, 0, TEE, RINGS[i].r, 56); ctx.fillStyle = fills[i]; ctx.fill(); ink(ctx, Math.max(0.8, k0 * 0.018), 'rgba(18,36,74,.75)'); }
    stripe(ctx, cam, -G.back * 0 - 1.83, 1.83, TEE - 0.02, TEE + 0.02, 'rgba(18,36,74,.45)');
    stripe(ctx, cam, -1.83, 1.83, G.back - 0.015, G.back + 0.015, 'rgba(18,36,74,.4)');
    ctx.restore();
    quadW(ctx, cam, -half, near, 0, half, near, 0, half, wall, 0, -half, wall, 0); ink(ctx, lwid * 1.2);
    // les bandes de chaque côté : rayures de marinière, dessus clair
    const L = 0.9, n = Math.ceil((wall - near) / L);
    for (let i = n - 1; i >= 0; i--) {
      const y0 = near + i * L, y1 = Math.min(wall, y0 + L);
      for (const sx of [-1, 1]) {
        quadW(ctx, cam, sx * half, y0, 0, sx * half, y1, 0, sx * half, y1, BOARD_H, sx * half, y0, BOARD_H);
        ctx.fillStyle = th.stripe[i % 2]; ctx.fill(); ink(ctx, lwid);
        quadW(ctx, cam, sx * half, y0, BOARD_H, sx * half, y1, BOARD_H, sx * (half + BOARD_T), y1, BOARD_H, sx * (half + BOARD_T), y0, BOARD_H);
        ctx.fillStyle = th.top; ctx.fill(); ink(ctx, lwid);
      }
    }
  };

  /* ======================================================================
     Les pierres
     ====================================================================== */
  const eb = { x: 0, y: 0, k: 0, rx: 0, ry: 0 }, et = { x: 0, y: 0, k: 0, rx: 0, ry: 0 };
  /** une pierre de granit coiffée de sa couleur ; o = { alpha, scale, lift, shadow, glow } */
  T.drawStone = function (ctx, cam, x, y, team, o) {
    o = o || {};
    const sc = o.scale == null ? 1 : o.scale, r = G.sr * sc, hb = 0.13 * sc, lift = o.lift || 0, col = T.TEAM[team] || T.TEAM[0];
    const bot = flat(cam, x, y, lift, r, eb), top = flat(cam, x, y, lift + hb, r, et);
    if (bot.rx < 1.2) return;
    const lwid = Math.max(1, bot.rx * 0.15);
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    if (o.shadow !== false) {                                           // l'ombre, sur la glace
      const sh = flat(cam, x + 0.05, y - 0.03, 0, r * 1.12, tmpB.k ? tmpB : eb);
      ctx.fillStyle = 'rgba(14,34,80,.3)'; ctx.beginPath(); ctx.ellipse(sh.x, sh.y, sh.rx, sh.ry, 0, 0, TAU); ctx.fill();
    }
    const bx = bot.x, by = bot.y, brx = bot.rx, bry = bot.ry, tx = top.x, ty = top.y, trx = top.rx, tr_y = top.ry;
    if (o.glow) {                                                       // la pierre qui compte : un halo
      ctx.fillStyle = 'rgba(255,240,150,' + (0.35 + 0.25 * Math.sin((o.t || 0) * 6)).toFixed(3) + ')';
      ctx.beginPath(); ctx.ellipse(bx, by, brx * 1.6, bry * 1.6, 0, 0, TAU); ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(tx - trx, ty);
    ctx.ellipse(tx, ty, trx, tr_y, 0, Math.PI, TAU, false);
    ctx.lineTo(bx + brx, by);
    ctx.ellipse(bx, by, brx, bry, 0, 0, Math.PI, false);
    ctx.closePath();
    ctx.fillStyle = D.lin(ctx, bx - brx, 0, bx + brx, 0, [[0, '#7f8899'], [0.38, '#cdd4df'], [1, '#6d7688']]);
    ctx.fill(); ink(ctx, lwid);
    ctx.beginPath(); ctx.ellipse(tx, ty, trx, tr_y, 0, 0, TAU);
    ctx.fillStyle = col.cap; ctx.fill(); ink(ctx, lwid);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.ellipse(tx - trx * 0.36, ty - tr_y * 0.32, trx * 0.26, tr_y * 0.2, -0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(tx + trx * 0.05, ty + tr_y * 0.12, trx * 0.46, tr_y * 0.36, 0, 0, TAU);       // la poignée
    ctx.fillStyle = col.light; ctx.fill(); ink(ctx, Math.max(0.8, lwid * 0.7));
    ctx.restore();
  };

  /** un anneau posé sur la glace (l'endroit où la pierre s'arrêtera, la pierre fantôme) */
  T.drawRing = function (ctx, cam, x, y, r, col, lwPx, dash) {
    const e = flat(cam, x, y, 0, r, eb);
    if (e.rx < 1) return;
    ctx.save();
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath(); ctx.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, TAU);
    ctx.lineWidth = lwPx + 3; ctx.strokeStyle = 'rgba(18,36,74,.85)'; ctx.stroke();
    ctx.lineWidth = lwPx; ctx.strokeStyle = col; ctx.stroke();
    ctx.restore();
  };

  /** la ligne de visée : des points posés sur la glace le long de l'arc (angle, courbure) de s0 à s1 ; ph fait défiler les points vers la maison */
  T.drawAimLine = function (ctx, cam, angle, kappa, s0, s1, o) {
    o = o || {};
    const ds = o.ds || 0.42, ph = (o.phase || 0) % 1, rad = (o.dot || 0.07), col = o.color || '#ffffff', a0 = o.alpha == null ? 1 : o.alpha;
    const pt = {};
    const first = s0 - ph * ds;
    for (let s = first; s <= s1; s += ds) {
      if (s < s0) continue;
      C.pathPoint(angle, kappa, s, pt);
      if (Math.abs(pt.x) > G.half - 0.05 || pt.y > G.wall - 0.1) break;
      const e = flat(cam, pt.x, pt.y, 0, rad * (o.grow ? 1 + 0.5 * (s / Math.max(1, s1)) : 1), eb);
      if (e.rx < 0.7) continue;
      const fade = o.fade ? 1 - 0.55 * smooth((s - s0) / Math.max(0.5, s1 - s0)) : 1;
      ctx.globalAlpha = a0 * fade;
      ctx.beginPath(); ctx.ellipse(e.x, e.y, e.rx, e.ry, 0, 0, TAU);
      ctx.fillStyle = col; ctx.fill(); ink(ctx, Math.max(1, e.rx * 0.34), 'rgba(18,36,74,.85)');
    }
    ctx.globalAlpha = 1;
  };

  /* ======================================================================
     Les personnages (vus de dos)
     ====================================================================== */
  /** les trois rivaux, vus de dos : leur taille (1 = Micheline sans sa coiffe), la couleur du manteau, des manches, de la garniture, des cheveux et des bottes */
  const RIVAL_LOOK = {
    yannig: { s: 0.88, coat: ['#ffd23a', '#d9a300'], sleeve: '#f2bd18', trim: '#ffffff', hair: '#7a4a2a', boots: '#d9382c', pants: '#1f3a73' },
    surcouf: { s: 1.04, coat: ['#2d3f82', '#16204a'], sleeve: '#1d2a5c', trim: '#ffc928', hair: '#2a1a12', boots: '#241a14', pants: '#23232e' },
    merlin: { s: 1.0, coat: ['#8e58dc', '#4e2b94'], sleeve: '#7343c2', trim: '#ffe27a', hair: '#f4f4fa', boots: '#3a2a1c', pants: '#3d2275' },
  };
  /** le haut du corps d'un rival, dans le repère du haut du corps de Micheline (0 = les hanches, les épaules vers −95, la tête vers −140) */
  function drawRivalBody(ctx, id, cheer, sad, lean, t) {
    const L = RIVAL_LOOK[id];
    const arm = (sx, hx, hy) => {
      ctx.beginPath(); ctx.moveTo(sx * 52, -90); ctx.lineTo(hx, hy);
      ctx.lineWidth = 25 * D.boost; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = 18; ctx.strokeStyle = L.sleeve; ctx.stroke();
      D.circle(ctx, hx, hy, 9.5); D.fillStroke(ctx, '#f6c79c', 4);
    };
    // les cheveux longs de Merlin et la queue de Surcouf passent derrière le manteau
    if (id === 'merlin') {
      ctx.beginPath(); ctx.moveTo(-42, -150); ctx.quadraticCurveTo(-62, -100, -50, -52); ctx.quadraticCurveTo(-26, -40, 0, -46); ctx.quadraticCurveTo(26, -40, 50, -52); ctx.quadraticCurveTo(62, -100, 42, -150); ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, 0, -150, 0, -44, [[0, '#ffffff'], [1, '#cfd3e6']]), 5.5);
    }
    // le manteau
    ctx.beginPath(); ctx.moveTo(-66, 0); ctx.quadraticCurveTo(-70, -64, -50, -104); ctx.lineTo(50, -104); ctx.quadraticCurveTo(70, -64, 66, 0); ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, -66, 0, 66, 0, [[0, L.coat[1]], [0.5, L.coat[0]], [1, L.coat[1]]]), 6.5);
    if (id === 'yannig') {                                              // ciré jaune : bande réfléchissante et boutons
      ctx.beginPath(); ctx.moveTo(-67, -22); ctx.quadraticCurveTo(0, -14, 67, -22); D.stroke(ctx, 9, '#ffffff');
      ctx.beginPath(); ctx.moveTo(-67, -22); ctx.quadraticCurveTo(0, -14, 67, -22); D.stroke(ctx, 3, '#bcd7ff');
      ctx.beginPath(); ctx.moveTo(0, -100); ctx.lineTo(0, -6); D.stroke(ctx, 3.5, '#b88200');
      ctx.fillStyle = '#ffffff'; for (let i = 0; i < 3; i++) { D.circle(ctx, 0, -78 + i * 24, 3.6); ctx.fill(); }
    } else if (id === 'surcouf') {                                      // grand manteau bleu nuit, ceinture rouge, boutons dorés, galon doré
      ctx.beginPath(); ctx.moveTo(0, -102); ctx.lineTo(0, -4); D.stroke(ctx, 3, L.trim);
      ctx.fillStyle = L.trim; for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) { D.circle(ctx, sx * 13, -88 + i * 20, 3.4); ctx.fill(); }
      ctx.beginPath(); ctx.moveTo(-64, -34); ctx.quadraticCurveTo(0, -24, 64, -34); ctx.lineTo(64, -16); ctx.quadraticCurveTo(0, -6, -64, -16); ctx.closePath();
      D.fillStroke(ctx, '#d3392b', 4.5);
      ctx.beginPath(); ctx.moveTo(-66, -2); ctx.quadraticCurveTo(0, 6, 66, -2); D.stroke(ctx, 5, L.trim);
      ctx.beginPath(); ctx.moveTo(-50, -104); ctx.lineTo(-50, -80); ctx.moveTo(50, -104); ctx.lineTo(50, -80); D.stroke(ctx, 4, L.trim);
    } else {                                                            // la robe de Merlin : étoiles d'or, bord doré, ceinture
      ctx.save();
      ctx.beginPath(); ctx.moveTo(-66, 0); ctx.quadraticCurveTo(-70, -64, -50, -104); ctx.lineTo(50, -104); ctx.quadraticCurveTo(70, -64, 66, 0); ctx.closePath(); ctx.clip();
      [[-38, -72, 9], [30, -88, 8], [-12, -52, 7], [44, -44, 9], [-46, -22, 8], [10, -18, 10], [-20, -92, 6]].forEach((q, i) => { D.star(ctx, q[0], q[1], q[2], q[2] * 0.45, 5, i); ctx.fillStyle = L.trim; ctx.fill(); });
      ctx.restore();
      ctx.beginPath(); ctx.moveTo(-66, -2); ctx.quadraticCurveTo(0, 6, 66, -2); D.stroke(ctx, 6, L.trim);
      ctx.beginPath(); ctx.moveTo(-62, -40); ctx.quadraticCurveTo(0, -32, 62, -40); D.stroke(ctx, 7, '#e7c24a');
    }
    // le col, puis les bras : la main gauche sur le balai, la droite le long du corps (levés quand il gagne)
    D.ellipse(ctx, 0, -104, 36, 11); D.fillStroke(ctx, id === 'surcouf' ? '#ffffff' : id === 'merlin' ? '#e7c24a' : L.coat[0], 5);
    arm(-1, -73 + cheer * -14, -26 - cheer * 118);
    arm(1, 58 + cheer * 22, -24 - cheer * 112);
    // la tête, de dos, et ce qu'elle porte
    for (const sx of [-1, 1]) { D.circle(ctx, sx * 40, -134, 6.5); D.fillStroke(ctx, '#f3c19a', 3.5); }
    if (id === 'surcouf') {                                             // la queue de cheval, nouée d'un ruban rouge
      ctx.beginPath(); ctx.moveTo(-9, -124); ctx.quadraticCurveTo(-24 - lean * -40, -92, -8, -62); ctx.quadraticCurveTo(10, -88, 9, -124); ctx.closePath(); D.fillStroke(ctx, L.hair, 4.5);
      D.ellipse(ctx, 0, -122, 14, 7); D.fillStroke(ctx, '#d3392b', 3.5);
    }
    D.circle(ctx, 0, -140, 41); D.fillStroke(ctx, L.hair, 6);
    if (id === 'yannig') {                                              // le suroît : un dôme, un large bord, et la visière qui protège la nuque
      ctx.beginPath(); ctx.moveTo(-46, -148); ctx.quadraticCurveTo(-54, -122, -46, -106); ctx.quadraticCurveTo(0, -94, 46, -106); ctx.quadraticCurveTo(54, -122, 46, -148); ctx.closePath();
      D.fillStroke(ctx, '#f2bd18', 5.5);
      ctx.beginPath(); ctx.moveTo(-44, -150); ctx.quadraticCurveTo(-46, -200, 0, -202); ctx.quadraticCurveTo(46, -200, 44, -150); ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, -44, 0, 44, 0, [[0, '#f2bd18'], [0.5, '#ffe066'], [1, '#f2bd18']]), 5.5);
      D.ellipse(ctx, 0, -150, 58, 12); D.fillStroke(ctx, '#ffd23a', 5.5);
      ctx.beginPath(); ctx.moveTo(-30, -172); ctx.quadraticCurveTo(0, -162, 30, -172); D.stroke(ctx, 3.5, 'rgba(255,255,255,.7)');
    } else if (id === 'surcouf') {                                      // le tricorne : noir, galonné d'or, avec une plume rouge
      ctx.beginPath(); ctx.moveTo(-74, -160); ctx.quadraticCurveTo(-52, -216, 0, -200); ctx.quadraticCurveTo(52, -216, 74, -160); ctx.quadraticCurveTo(0, -136, -74, -160); ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, 0, -210, 0, -140, [[0, '#2a2e3d'], [1, '#101219']]), 6);
      ctx.beginPath(); ctx.moveTo(-72, -158); ctx.quadraticCurveTo(0, -134, 72, -158); D.stroke(ctx, 5, L.trim);
      ctx.beginPath(); ctx.moveTo(34, -192); ctx.quadraticCurveTo(80 + Math.sin(t * 3) * 3, -240, 62, -262); ctx.quadraticCurveTo(52, -232, 22, -196); ctx.closePath(); D.fillStroke(ctx, '#e23b2e', 4.5);
      D.circle(ctx, 0, -180, 7); D.fillStroke(ctx, L.trim, 3.5);
    } else {                                                            // le chapeau pointu de Merlin, étoilé, un peu penché
      ctx.beginPath(); ctx.moveTo(-54, -154); ctx.quadraticCurveTo(-30, -176, -14, -236); ctx.quadraticCurveTo(0, -298, 42, -322 + Math.sin(t * 2) * 3); ctx.quadraticCurveTo(28, -270, 36, -232); ctx.quadraticCurveTo(46, -182, 54, -154); ctx.closePath();
      D.fillStroke(ctx, D.lin(ctx, -54, 0, 54, 0, [[0, '#6a3fb0'], [0.5, '#8e58dc'], [1, '#5a3399']]), 6);
      D.ellipse(ctx, 0, -152, 70, 14); D.fillStroke(ctx, '#6a3fb0', 6);
      ctx.beginPath(); ctx.moveTo(-50, -164); ctx.quadraticCurveTo(0, -150, 52, -164); D.stroke(ctx, 6, L.trim);
      [[-6, -212, 10], [22, -250, 8], [-18, -182, 7], [30, -198, 7]].forEach((q, i) => { D.star(ctx, q[0], q[1], q[2], q[2] * 0.45, 5, i * 0.7); ctx.fillStyle = L.trim; ctx.fill(); });
    }
  }

  /** Micheline de dos, au fil de son geste (ou l'un des rivaux : o.look = 'yannig', 'surcouf', 'merlin'). (x, y) = ses pieds à l'écran, sc = pixels par mètre à cet endroit ;
      o = { crouch 0..1, breath 0..1 (poumons), lean (rad), cheer 0..1, sad 0..1, t, alpha, look } */
  T.drawThrower = function (ctx, x, y, sc, o) {
    o = o || {};
    const rv = RIVAL_LOOK[o.look] || null;
    const u = sc * 1.62 / 335 * (rv ? rv.s : 1), crouch = o.crouch || 0, L = o.breath == null ? 0.5 : o.breath, lean = o.lean || 0, cheer = o.cheer || 0, sad = o.sad || 0, t = o.t || 0;
    if (u * 335 < 6) return;
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.translate(x, y - cheer * 14 * Math.abs(Math.sin(t * 9)) * sc / 80);
    ctx.scale(u, u);
    // l'ombre
    ctx.fillStyle = 'rgba(14,34,80,.26)'; ctx.beginPath(); ctx.ellipse(0, 2, 70, 15, 0, 0, TAU); ctx.fill();
    // les jambes et les bottes (cachées par la robe quand elle s'accroupit)
    for (const sx of [-1, 1]) {
      D.roundRect(ctx, sx * 24 - 11, -42, 22, 40, 8); D.fillStroke(ctx, rv ? rv.pants : '#1a2b5c', 5);
      D.roundRect(ctx, sx * 24 - 15, -12, 30, 16, 8); D.fillStroke(ctx, rv ? rv.boots : sx < 0 ? '#e9eef8' : '#2a2f3d', 5);
    }
    // le haut du corps : pivote autour des hanches, gonfle avec le souffle
    ctx.translate(0, -36 + crouch * 30 + sad * 6);
    ctx.rotate(lean);
    ctx.scale(1 + 0.07 * L - crouch * 0.03, 1 + 0.045 * L - crouch * 0.12);
    // le balai tenu à gauche, la brosse posée sur la glace
    const bz = cheer > 0.01 ? -cheer * 170 : 0;
    ctx.save();
    ctx.translate(0, bz * 0.2);
    ctx.beginPath(); ctx.moveTo(-76, -178 + (cheer ? -40 * cheer : 0)); ctx.lineTo(-70, 36 + (cheer ? -80 * cheer : 0));
    ctx.lineWidth = 9 * D.boost; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
    ctx.lineWidth = 5; ctx.strokeStyle = '#d9a05b'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-96, 36 + (cheer ? -80 * cheer : 0)); ctx.lineTo(-52, 36 + (cheer ? -80 * cheer : 0)); ctx.lineTo(-56, 50 + (cheer ? -80 * cheer : 0)); ctx.lineTo(-92, 50 + (cheer ? -80 * cheer : 0)); ctx.closePath();
    D.fillStroke(ctx, '#ffc928', 4);
    ctx.restore();
    if (rv) { drawRivalBody(ctx, o.look, cheer, sad, lean, t); ctx.restore(); return; }
    // la robe, le gilet rouge dans le dos, les cordons du tablier
    ctx.beginPath(); ctx.moveTo(-84, 0); ctx.quadraticCurveTo(-82, -46, -44, -58); ctx.lineTo(44, -58); ctx.quadraticCurveTo(82, -46, 84, 0); ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, -84, 0, 84, 0, [[0, '#14295a'], [0.5, '#2457b3'], [1, '#14295a']]), 6.5);
    ctx.beginPath(); ctx.moveTo(-42, -57); ctx.lineTo(42, -57); ctx.quadraticCurveTo(56, -30, 52, -6); ctx.lineTo(-52, -6); ctx.quadraticCurveTo(-56, -30, -42, -57); ctx.closePath();
    D.fillStroke(ctx, D.lin(ctx, 0, -56, 0, 0, [[0, '#f0624f'], [1, '#c92f22']]), 4.5);
    ctx.fillStyle = '#ffc928';
    for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) { D.circle(ctx, sx * (30 + i * 2), -46 + i * 10, 2.8); ctx.fill(); }
    ctx.beginPath(); ctx.moveTo(-53, -26); ctx.quadraticCurveTo(0, -20, 53, -26);
    D.stroke(ctx, 3.5, '#fff8e8');
    D.ellipse(ctx, -14, -26, 14, 8, -0.4); D.fillStroke(ctx, '#fff8e8', 3.5);
    D.ellipse(ctx, 14, -26, 14, 8, 0.4); D.fillStroke(ctx, '#fff8e8', 3.5);
    ctx.beginPath(); ctx.moveTo(-3, -22); ctx.lineTo(-16, -4); ctx.lineTo(-7, -4); ctx.closePath(); D.fillStroke(ctx, '#fff8e8', 3);
    ctx.beginPath(); ctx.moveTo(3, -22); ctx.lineTo(16, -4); ctx.lineTo(7, -4); ctx.closePath(); D.fillStroke(ctx, '#fff8e8', 3);
    ctx.beginPath(); ctx.moveTo(-83, -10); ctx.quadraticCurveTo(0, -4, 83, -10); D.stroke(ctx, 3, '#ffc928');
    // le col de dentelle
    D.ellipse(ctx, 0, -58, 44, 13); D.fillStroke(ctx, '#ffffff', 5);
    ctx.fillStyle = 'rgba(20,41,90,.4)';
    for (let i = -3; i <= 3; i++) { D.circle(ctx, i * 10, -52 + Math.abs(i) * -0.6, 2); ctx.fill(); }
    // les bras : la main gauche sur le balai, la droite le long du corps (levés quand elle gagne)
    const arm = (sx, hx, hy) => {
      ctx.beginPath(); ctx.moveTo(sx * 50, -52); ctx.lineTo(hx, hy);
      ctx.lineWidth = 24 * D.boost; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = 17; ctx.strokeStyle = '#2457b3'; ctx.stroke();
      D.circle(ctx, hx, hy, 9); D.fillStroke(ctx, '#f6c79c', 4);
    };
    arm(-1, -73 + cheer * -14, -26 - cheer * 118);
    arm(1, 56 + cheer * 22, -24 - cheer * 112);
    // les rubans de velours, qui flottent derrière la coiffe
    for (const sx of [-1, 1]) {
      const sw = Math.sin(t * 2.1 + sx) * 4 + lean * -60;
      ctx.beginPath(); ctx.moveTo(sx * 16, -134); ctx.quadraticCurveTo(sx * 30 + sw, -100, sx * 22 + sw * 1.6, -62); ctx.lineTo(sx * 33 + sw * 1.6, -62); ctx.quadraticCurveTo(sx * 42 + sw, -100, sx * 26, -136); ctx.closePath();
      D.fillStroke(ctx, '#243b73', 3.5);
    }
    // la tête vue de dos : cheveux gris bouclés, boucles d'oreilles dorées
    for (const sx of [-1, 1]) { D.circle(ctx, sx * 51, -88, 5); ctx.fillStyle = '#ffc928'; ctx.fill(); ink(ctx, 2.6); }
    D.ellipse(ctx, 0, -106, 50, 47); D.fillStroke(ctx, D.rad(ctx, -10, -122, 6, 0, -106, 62, [[0, '#f6f6fa'], [1, '#b5b9ca']]), 6.5);
    [[-34, -84, 15], [34, -84, 15], [-16, -72, 14], [16, -72, 14], [-47, -108, 13], [47, -108, 13], [-40, -132, 11], [40, -132, 11], [0, -86, 13]].forEach((c) => {
      D.circle(ctx, c[0], c[1], c[2]); D.fillStroke(ctx, '#eceef4', 4.5);
    });
    // la coiffe bigoudène
    MG.art.coiffe(ctx, 0, -138 + sad * 4, 168, 'lace', { lw: 7 });
    ctx.restore();
  };

  /** un brosseur (kind 0 : bonnet et marinière ; kind 1 : ciré) aux couleurs de son équipe (o.team : 0 rouge, 1 jaune ; sans équipe : kind 0 rouge, kind 1 jaune) ; (x, y) = position dans le monde, run = phase de la course (0..1), scrub 0..1 = énergie du brossage.
      La brosse est posée sur la glace, devant lui : on la dessine d'après le monde, pas d'après le personnage. */
  T.drawSweeper = function (ctx, cam, x, y, o) {
    const kind = o.kind || 0, run = o.run || 0, scrub = o.scrub || 0, t = o.t || 0, side = o.side || 1;
    const team = o.team == null ? (kind ? 1 : 0) : o.team, pal = team ? { cap: '#ffc928', slick: '#ffd23a' } : { cap: '#e23b2e', slick: '#ee5a48' };
    const foot = cam.proj(x, y, 0, tmpA), sc = foot.k, fx = foot.x, fy = foot.y;
    if (sc < 7) return;
    const u = sc;                                           // 1 mètre = u pixels
    ctx.save();
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.fillStyle = 'rgba(14,34,80,.26)'; ctx.beginPath(); ctx.ellipse(fx, fy + u * 0.02, u * 0.34, u * 0.09, 0, 0, TAU); ctx.fill();
    const stepA = Math.sin(run * TAU), bob = Math.abs(Math.sin(run * TAU)) * 0.04 * (o.moving ? 1 : 0), lean = (o.moving ? 0.12 : 0.03) + scrub * 0.16;
    ctx.translate(fx, fy - bob * u);
    // jambes
    for (const s of [-1, 1]) {
      const sw = stepA * s * (o.moving ? 0.2 : 0.02);
      ctx.save(); ctx.translate(s * u * 0.1, -u * 0.5); ctx.rotate(sw);
      D.roundRect(ctx, -u * 0.07, 0, u * 0.14, u * 0.5, u * 0.05); D.fillStroke(ctx, '#2a3558', Math.max(1.2, u * 0.03));
      D.roundRect(ctx, -u * 0.085, u * 0.4, u * 0.18, u * 0.1, u * 0.04); D.fillStroke(ctx, '#232838', Math.max(1.2, u * 0.03));
      ctx.restore();
    }
    // le corps, penché vers l'avant
    ctx.save(); ctx.translate(0, -u * 0.5); ctx.rotate(-lean * 0.25);
    D.roundRect(ctx, -u * 0.24, -u * 0.62, u * 0.48, u * 0.66, u * 0.14);
    if (kind === 0) {
      D.fillStroke(ctx, '#fffdf6', Math.max(1.4, u * 0.035));
      ctx.save(); D.roundRect(ctx, -u * 0.24, -u * 0.62, u * 0.48, u * 0.66, u * 0.14); ctx.clip();
      ctx.fillStyle = '#243f86'; for (let i = 0; i < 6; i++) ctx.fillRect(-u * 0.25, -u * 0.62 + i * u * 0.12, u * 0.5, u * 0.06);
      ctx.restore(); D.roundRect(ctx, -u * 0.24, -u * 0.62, u * 0.48, u * 0.66, u * 0.14); ink(ctx, Math.max(1.4, u * 0.035));
    } else {
      D.fillStroke(ctx, pal.slick, Math.max(1.4, u * 0.035));
      ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(-u * 0.12, -u * 0.58, u * 0.05, u * 0.5);
    }
    // la tête
    const hy = -u * 0.78;
    D.circle(ctx, u * 0.2, hy + u * 0.02, u * 0.05); D.fillStroke(ctx, '#f3c19a', Math.max(1.2, u * 0.03));        // les oreilles
    D.circle(ctx, -u * 0.2, hy + u * 0.02, u * 0.05); D.fillStroke(ctx, '#f3c19a', Math.max(1.2, u * 0.03));
    D.circle(ctx, 0, hy, u * 0.2); D.fillStroke(ctx, kind === 0 ? '#6b4328' : '#e6b04f', Math.max(1.4, u * 0.035));  // les cheveux, vus de dos
    if (kind === 0) {                                       // bonnet rouge à pompon
      ctx.beginPath(); ctx.arc(0, hy - u * 0.02, u * 0.215, Math.PI, TAU); ctx.closePath(); D.fillStroke(ctx, pal.cap, Math.max(1.4, u * 0.035));
      D.circle(ctx, u * 0.02, hy - u * 0.25, u * 0.06); D.fillStroke(ctx, pal.cap, Math.max(1.2, u * 0.03));
    } else {                                                // chapeau de pluie
      ctx.beginPath(); ctx.ellipse(0, hy - u * 0.05, u * 0.3, u * 0.1, 0, 0, TAU); D.fillStroke(ctx, pal.slick, Math.max(1.4, u * 0.035));
      ctx.beginPath(); ctx.arc(0, hy - u * 0.06, u * 0.19, Math.PI, TAU); ctx.closePath(); D.fillStroke(ctx, pal.slick, Math.max(1.4, u * 0.035));
    }
    ctx.restore();
    // la brosse : le manche part des mains vers la tête de brosse posée sur la glace, devant ; elle frotte d'un côté à l'autre quand on brosse
    const sx = scrub > 0.05 ? Math.sin(t * 30 + side * 1.7) * 0.2 * scrub : 0;
    const head = cam.proj(x + (o.hx != null ? o.hx : -side * 0.05) + sx, y + (o.hy != null ? o.hy : 0.85), 0, tmpB);
    const hxp = head.x - fx, hyp = head.y - fy;
    const handX = -side * u * 0.02, handY = -u * 0.5 - u * 0.08;
    ctx.beginPath(); ctx.moveTo(handX, handY); ctx.lineTo(hxp, hyp);
    ctx.lineWidth = Math.max(2.4, u * 0.075) * D.boost; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
    ctx.lineWidth = Math.max(1.4, u * 0.04); ctx.strokeStyle = '#d9a05b'; ctx.stroke();
    ctx.save(); ctx.translate(hxp, hyp);
    ctx.beginPath(); ctx.ellipse(0, 0, u * 0.17, Math.max(1.5, u * 0.17 * (cam.camH / head.depth) * 0.9), 0, 0, TAU); D.fillStroke(ctx, scrub > 0.05 ? '#ffeb7a' : '#ffc928', Math.max(1.2, u * 0.03));
    ctx.restore();
    // les mains
    D.circle(ctx, handX, handY, u * 0.06); D.fillStroke(ctx, '#f6c79c', Math.max(1.2, u * 0.03));
    ctx.restore();
  };

  /* ======================================================================
     Les cadrans : souffle, intensité, endurance, aide des touches
     ====================================================================== */
  /** le souffle : un ballon qui gonfle et se dégonfle, et dessous le « pendule » qui montre de combien la visée s'écarte (le vert, c'est le calme).
      st = { lungs 0..1, sway (rad), amp (rad), inhale, active, t } ; (cx, cy) = centre du ballon, R = son rayon maximal ; renvoie le bas du cadran */
  T.drawBreath = function (ctx, cx, cy, R, st) {
    ctx.save();
    ctx.globalAlpha = st.active ? 1 : 0.55;
    const r = R * (0.56 + 0.44 * st.lungs);
    ctx.setLineDash([R * 0.12, R * 0.16]);
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.lineWidth = Math.max(1.5, R * 0.05); ctx.strokeStyle = 'rgba(36,87,179,.45)'; ctx.stroke();
    ctx.setLineDash([]);
    D.circle(ctx, cx, cy, r);
    D.fillStroke(ctx, D.rad(ctx, cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r, [[0, '#f2fdff'], [0.6, '#a6e0f4'], [1, '#5fb8de']]), Math.max(1.8, R * 0.075));
    D.shine(ctx, cx - r * 0.32, cy - r * 0.38, r * 0.2, r * 0.1, -0.7, 0.8);
    const word = tr(st.inhale ? 'curling.breath.in' : 'curling.breath.out');
    T.text(ctx, word, cx, cy + r * 0.12, Math.min(R * 0.44, r * 0.55), '#ffffff', 'center');
    // le pendule
    const rw = R * 2.3, rh = Math.max(7, R * 0.28), rx = cx - rw / 2, ry = cy + R + R * 0.34;
    D.roundRect(ctx, rx, ry, rw, rh, rh / 2); ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, Math.max(1.6, R * 0.06));
    const calm = 0.2, zw = rw * calm * 0.9;
    D.roundRect(ctx, cx - zw / 2, ry + 1, zw, rh - 2, (rh - 2) / 2); ctx.fillStyle = 'rgba(70,200,110,.75)'; ctx.fill();
    const k = U.clamp(st.sway / Math.max(1e-6, st.amp), -1.15, 1.15), dx = k * (rw / 2 - rh * 0.55), inCalm = Math.abs(k) < calm;
    D.circle(ctx, cx + dx, ry + rh / 2, rh * 0.78); D.fillStroke(ctx, inCalm ? '#6fe08c' : '#ffc928', Math.max(1.6, R * 0.06));
    ctx.restore();
    return ry + rh;
  };

  /** la jauge d'intensité : de 0 (courte) à 1 (longue). st = { g, zones: [{ a, b, color }], active, mark } ; vertical : le 0 est en bas */
  T.drawGauge = function (ctx, x, y, w, h, vertical, st) {
    ctx.save();
    ctx.globalAlpha = st.active ? 1 : 0.6;
    const r = Math.min(w, h) * 0.3, lwid = Math.max(2, Math.min(w, h) * 0.09);
    D.roundRect(ctx, x, y, w, h, r); ctx.fillStyle = '#e8eef9'; ctx.fill();
    ctx.save();
    D.roundRect(ctx, x, y, w, h, r); ctx.clip();
    const seg = (a, b, col) => {
      ctx.fillStyle = col;
      if (vertical) ctx.fillRect(x, y + h * (1 - b), w, h * (b - a) + 0.5);
      else ctx.fillRect(x + w * a, y, w * (b - a) + 0.5, h);
    };
    (st.zones || [{ a: 0, b: 1, color: '#9fc4f0' }]).forEach((z) => seg(z.a, z.b, z.color));
    if (st.mark != null) {                                  // le bouton : un trait doré
      const m = st.mark;
      if (vertical) { ctx.fillStyle = '#ffd34d'; ctx.fillRect(x, y + h * (1 - m) - h * 0.012, w, h * 0.024); }
      else { ctx.fillStyle = '#ffd34d'; ctx.fillRect(x + w * m - w * 0.012, y, w * 0.024, h); }
    }
    ctx.fillStyle = 'rgba(255,255,255,.28)';
    if (vertical) ctx.fillRect(x, y, w * 0.32, h); else ctx.fillRect(x, y, w, h * 0.32);
    ctx.restore();
    D.roundRect(ctx, x, y, w, h, r); ink(ctx, lwid);
    // le curseur
    const g = U.clamp(st.g, 0, 1), s = Math.min(w, h);
    ctx.beginPath();
    if (vertical) {
      const cy = y + h * (1 - g);
      ctx.moveTo(x - s * 0.34, cy - s * 0.3); ctx.lineTo(x + s * 0.16, cy); ctx.lineTo(x - s * 0.34, cy + s * 0.3); ctx.closePath();
      D.fillStroke(ctx, '#ffffff', lwid * 0.9);
      ctx.beginPath(); ctx.moveTo(x - s * 0.04, cy); ctx.lineTo(x + w + s * 0.04, cy); ink(ctx, lwid * 1.5, '#ffffff'); ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ink(ctx, lwid * 0.7, INK);
    } else {
      const cx = x + w * g;
      ctx.moveTo(cx - s * 0.3, y - s * 0.34); ctx.lineTo(cx + s * 0.3, y - s * 0.34); ctx.lineTo(cx, y + s * 0.16); ctx.closePath();
      D.fillStroke(ctx, '#ffffff', lwid * 0.9);
      ctx.beginPath(); ctx.moveTo(cx, y - s * 0.04); ctx.lineTo(cx, y + h + s * 0.04); ink(ctx, lwid * 1.5, '#ffffff'); ctx.beginPath(); ctx.moveTo(cx, y); ctx.lineTo(cx, y + h); ink(ctx, lwid * 0.7, INK);
    }
    ctx.restore();
  };

  /** l'endurance des brosseurs : une barre qui se vide, et deux petits balais qui s'allument quand on brosse. st = { v, l, r, active } ; renvoie rien */
  T.drawStamina = function (ctx, x, y, w, h, st) {
    ctx.save();
    ctx.globalAlpha = st.active ? 1 : 0.6;
    const r = h / 2, lwid = Math.max(1.8, h * 0.13);
    D.roundRect(ctx, x, y, w, h, r); ctx.fillStyle = '#e8eef9'; ctx.fill();
    ctx.save(); D.roundRect(ctx, x, y, w, h, r); ctx.clip();
    const v = U.clamp(st.v, 0, 1), low = v < 0.25;
    ctx.fillStyle = low ? '#ff7a5e' : '#6fd68b'; ctx.fillRect(x, y, w * v, h);
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(x, y, w * v, h * 0.35);
    ctx.restore();
    D.roundRect(ctx, x, y, w, h, r); ink(ctx, lwid);
    // les deux brosses
    const bs = h * 1.55;
    [[x - bs * 0.62, st.l, -1], [x + w + bs * 0.62, st.r, 1]].forEach(([bx, lit, s]) => {
      ctx.save(); ctx.translate(bx, y + h / 2);
      ctx.rotate(s * 0.5);
      ctx.beginPath(); ctx.moveTo(0, -bs * 0.52); ctx.lineTo(0, bs * 0.18); ctx.lineWidth = bs * 0.2; ctx.strokeStyle = INK; ctx.lineCap = 'round'; ctx.stroke();
      ctx.lineWidth = bs * 0.1; ctx.strokeStyle = '#d9a05b'; ctx.stroke();
      D.roundRect(ctx, -bs * 0.3, bs * 0.12, bs * 0.6, bs * 0.3, bs * 0.08); D.fillStroke(ctx, lit > 0.3 ? '#ffe46a' : '#c9d2e4', Math.max(1.5, bs * 0.06));
      ctx.restore();
    });
    ctx.restore();
  };

  /** une flèche épaisse comme celles des touches du jeu : dir 0 haut, 1 droite, 2 bas, 3 gauche */
  T.drawArrow = function (ctx, x, y, s, dir, fill) {
    ctx.save(); ctx.translate(x, y); ctx.rotate([-Math.PI / 2, 0, Math.PI / 2, Math.PI][dir]);
    ctx.beginPath();
    ctx.moveTo(s, 0); ctx.lineTo(-s * 0.15, -s * 0.95); ctx.lineTo(-s * 0.15, -s * 0.38); ctx.lineTo(-s * 0.95, -s * 0.38);
    ctx.lineTo(-s * 0.95, s * 0.38); ctx.lineTo(-s * 0.15, s * 0.38); ctx.lineTo(-s * 0.15, s * 0.95); ctx.closePath();
    D.fillStroke(ctx, fill || '#fffdf6', Math.max(1.5, s * 0.26));
    ctx.restore();
  };
  /** une touche (OK) */
  T.drawKey = function (ctx, x, y, w, h, label) {
    D.roundRect(ctx, x, y + h * 0.1, w, h, h * 0.28); ctx.fillStyle = INK; ctx.fill();
    D.roundRect(ctx, x, y, w, h, h * 0.28); ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, Math.max(1.5, h * 0.09));
    T.text(ctx, label, x + w / 2, y + h * 0.52, h * 0.58, '#14295a', 'center', true);
  };
  /** une ligne d'aide : des flèches, des touches et des mots, sur une pastille de papier ; items = ['<', '>', '^', 'v' (flèches), '[OK]', 'texte'] */
  T.drawHint = function (ctx, cx, cy, items, size, maxW, alpha) {
    ctx.font = Math.round(size) + 'px ' + FONT;
    const gap = size * 0.34, pad = size * 0.62;
    const wOf = (it, sz) => { if (it.length === 1 && '<>^v'.indexOf(it) >= 0) return sz * 1.0; if (it[0] === '[') { ctx.font = Math.round(sz) + 'px ' + FONT; return ctx.measureText(it.slice(1, -1)).width + sz * 0.8; } ctx.font = Math.round(sz) + 'px ' + FONT; return ctx.measureText(it).width; };
    let sz = size, total = 0;
    for (let tries = 0; tries < 3; tries++) {
      total = pad * 2 * (sz / size) - gap * (sz / size);
      items.forEach((it) => { total += wOf(it, sz) + gap * (sz / size); });
      if (total <= maxW) break;
      sz *= Math.max(0.5, maxW / total) * 0.98;
    }
    const k = sz / size, g = gap * k, p = pad * k, h = sz * 1.62;
    ctx.save();
    if (alpha != null) ctx.globalAlpha = alpha;
    D.roundRect(ctx, cx - total / 2, cy - h / 2 + h * 0.07, total, h, h / 2); ctx.fillStyle = INK; ctx.fill();
    D.roundRect(ctx, cx - total / 2, cy - h / 2, total, h, h / 2); ctx.fillStyle = 'rgba(255,248,230,.96)'; ctx.fill(); ink(ctx, Math.max(1.4, sz * 0.09));
    let x = cx - total / 2 + p;
    items.forEach((it) => {
      const w = wOf(it, sz);
      if (it.length === 1 && '<>^v'.indexOf(it) >= 0) T.drawArrow(ctx, x + w / 2, cy, sz * 0.36, '^>v<'.indexOf(it) === -1 ? 0 : '^>v<'.indexOf(it), '#2457b3');
      else if (it[0] === '[') T.drawKey(ctx, x, cy - sz * 0.5, w, sz * 1.0, it.slice(1, -1));
      else T.text(ctx, it, x, cy + sz * 0.04, sz, '#14295a', 'left', true);
      x += w + g;
    });
    ctx.restore();
  };

  /* ======================================================================
     Petits dessins pour l'interface : une pierre du HUD, les icônes de « Comment jouer ? »
     ====================================================================== */
  /** une pierre de curling pour le HUD (w × h px) ; spent : déjà lancée, elle s'estompe ; team : 0 rouge, 1 jaune */
  T.drawStoneIcon = function (ctx, w, h, spent, team) {
    const cam = T.iconCam || (T.iconCam = new Cam());
    cam.set(T.fitPose({ x: 0, y: 0, w, h }, { pitch: 50 * DEG, d: 2.2, yf: 0, fitW: 0.5, yA: -0.05, yB: 0.05, rA: 0.88, rB: 0.2 }));
    ctx.save();
    if (spent) ctx.globalAlpha = 0.3;
    T.drawStone(ctx, cam, 0, 0, team || 0, { shadow: !spent });
    ctx.restore();
  };

  /** une pastille posée sur la piste : qui lance, aux couleurs de l'équipe (team 0 rouge, 1 jaune) */
  T.drawTag = function (ctx, cx, cy, text, team, size, maxW) {
    const col = T.TEAM[team] || T.TEAM[0];
    let sz = size;
    ctx.font = Math.round(sz) + 'px ' + FONT;
    let tw = ctx.measureText(text).width, w = tw + sz * 3.1;
    if (w > maxW) { sz *= maxW / w; ctx.font = Math.round(sz) + 'px ' + FONT; tw = ctx.measureText(text).width; w = tw + sz * 3.1; }
    const h = sz * 1.75;
    D.roundRect(ctx, cx - w / 2, cy - h / 2 + h * 0.08, w, h, h / 2); ctx.fillStyle = INK; ctx.fill();
    D.roundRect(ctx, cx - w / 2, cy - h / 2, w, h, h / 2); ctx.fillStyle = col.cap; ctx.fill(); ink(ctx, Math.max(1.5, sz * 0.1));
    const dx = cx - w / 2 + sz * 0.95;
    D.circle(ctx, dx, cy, sz * 0.5); ctx.fillStyle = '#e9eef6'; ctx.fill(); ink(ctx, Math.max(1.3, sz * 0.09));
    D.circle(ctx, dx, cy, sz * 0.27); ctx.fillStyle = col.light; ctx.fill();
    T.text(ctx, text, cx + sz * 0.6, cy + sz * 0.05, sz, team ? '#3b2a00' : '#ffffff', 'center', true);
  };

  /** une bulle de réflexion au-dessus du lanceur : trois points qui sautent ; (x, y) = la pointe de la bulle, size = sa largeur */
  T.drawBubble = function (ctx, x, y, size, t) {
    const w = size * 2.1, h = size * 1.15;
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(-w * 0.1, -h * 0.35);
    D.roundRect(ctx, -w * 0.5, -h * 1.35, w, h, h * 0.5);
    ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, Math.max(1.5, size * 0.09));
    ctx.beginPath(); ctx.moveTo(-w * 0.28, -h * 0.36); ctx.lineTo(-w * 0.05, 0); ctx.lineTo(-w * 0.04, -h * 0.36); ctx.closePath();
    ctx.fillStyle = '#fffdf6'; ctx.fill(); ink(ctx, Math.max(1.5, size * 0.09));
    ctx.beginPath(); ctx.moveTo(-w * 0.26, -h * 0.37); ctx.lineTo(-w * 0.06, -h * 0.37); ctx.lineWidth = Math.max(2, size * 0.1) + 1; ctx.strokeStyle = '#fffdf6'; ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const bob = Math.max(0, Math.sin(t * 6 - i * 0.9)) * size * 0.22;
      D.circle(ctx, (i - 1) * w * 0.24, -h * 0.85 - bob, size * 0.11); ctx.fillStyle = '#2457b3'; ctx.fill();
    }
    ctx.restore();
  };
  /** les icônes de l'aide : 'duel' (deux équipes), 'aim' (viser), 'breath' (le souffle), 'power' (l'intensité), 'brush' (brosser), 'house' (les points), 'hats' (les coiffes), 'duo' (jouer à deux) */
  T.drawIcon = function (ctx, kind, w, h) {
    const cam = new Cam(), s = Math.min(w, h), p = {};
    let clipped = false;
    const lane = (spec) => {
      cam.set(T.fitPose({ x: 0, y: 0, w, h }, spec));
      ctx.save(); clipped = true;
      D.roundRect(ctx, 1.5, 1.5, w - 3, h - 3, s * 0.12); ctx.clip();
      T.drawSheet(ctx, cam, 'cancale');
    };
    const done = () => { if (!clipped) return; ctx.restore(); D.roundRect(ctx, 1.5, 1.5, w - 3, h - 3, s * 0.12); ink(ctx, Math.max(2, s * 0.045)); };
    if (kind === 'aim') {
      lane({ pitch: 50 * DEG, d: 14, yf: 6, fitW: 4.5, yA: -0.2, yB: TEE + 1.4, rA: 0.97, rB: 0.05 });
      T.drawAimLine(ctx, cam, 0.05, 0, 1.0, 9.6, { phase: 0.3, dot: 0.08 });
      T.drawStone(ctx, cam, 0, 0.8, 0, { glow: true });
      done();
      cam.proj(0, 0.8, 0, p);
      T.drawArrow(ctx, p.x - s * 0.3, p.y, s * 0.09, 3);
      T.drawArrow(ctx, p.x + s * 0.3, p.y, s * 0.09, 1);
    } else if (kind === 'breath') {
      const R = Math.min(h * 0.3, w * 0.2);
      T.drawBreath(ctx, w / 2, h * 0.14 + R * 1.02, R, { lungs: 0.8, sway: 0.1, amp: 1, inhale: false, active: true });
    } else if (kind === 'power') {
      const gw = w * 0.66, gh = h * 0.24, gx = w * 0.05, gy = h * 0.46;
      T.drawGauge(ctx, gx, gy, gw, gh, false, {
        g: 0.58, active: true, mark: 0.58,
        zones: [{ a: 0, b: 0.22, color: '#ff8a78' }, { a: 0.22, b: 0.34, color: '#ffe28a' }, { a: 0.34, b: 0.44, color: '#bdeccb' }, { a: 0.44, b: 0.52, color: '#92e0a6' }, { a: 0.52, b: 0.64, color: '#27b655' }, { a: 0.64, b: 0.72, color: '#92e0a6' }, { a: 0.72, b: 0.8, color: '#bdeccb' }, { a: 0.8, b: 0.9, color: '#ffe28a' }, { a: 0.9, b: 1, color: '#ff8a78' }],
      });
      T.drawKey(ctx, w * 0.78, h * 0.34, w * 0.19, h * 0.34, 'OK');
    } else if (kind === 'brush') {
      lane({ pitch: 46 * DEG, d: 11, yf: 4.4, fitW: 4.6, yA: 1.4, yB: 6.4, rA: 0.97, rB: 0.04 });
      T.drawStone(ctx, cam, 0, 3.0, 0, {});
      [-1, 1].forEach((sd, i) => T.drawSweeper(ctx, cam, sd * 0.95, 3.5, { kind: i, side: sd, run: 0.2 + i * 0.5, scrub: 1, moving: true, t: 0.35, hx: -sd * 0.75, hy: 0.6 }));
      done();
      T.drawArrow(ctx, w * 0.1, h * 0.84, s * 0.12, 3);
      T.drawArrow(ctx, w * 0.9, h * 0.84, s * 0.12, 1);
    } else if (kind === 'house') {
      lane({ pitch: 56 * DEG, d: 9, yf: 9.4, fitW: 5.2, yA: TEE - 2.3, yB: TEE + 2.2, rA: 0.95, rB: 0.06 });
      [[0.95, TEE - 0.55, 1], [-0.45, TEE + 0.7, 0], [-0.75, TEE - 0.3, 0], [0.12, TEE + 0.08, 0]].sort((a, b) => b[1] - a[1]).forEach((q) => T.drawStone(ctx, cam, q[0], q[1], q[2], { glow: q[2] === 0 }));
      done();
      cam.proj(0.1, TEE - 1.5, 0, p);
      T.text(ctx, '+3', p.x, p.y, s * 0.2, '#ffd34d', 'center');
    } else if (kind === 'duel') {
      const sw = w * 0.4, sh = h * 0.6;
      ctx.save(); ctx.translate(w * 0.04, h * 0.2); T.drawStoneIcon(ctx, sw, sh, false, 0); ctx.restore();
      ctx.save(); ctx.translate(w * 0.56, h * 0.2); T.drawStoneIcon(ctx, sw, sh, false, 1); ctx.restore();
      T.text(ctx, tr('curling.art.vs'), w * 0.5, h * 0.5, s * 0.2, '#ffd34d', 'center');
    } else if (kind === 'duo') {
      const sw = w * 0.4, sh = h * 0.6;
      ctx.save(); ctx.translate(w * 0.04, h * 0.2); T.drawStoneIcon(ctx, sw, sh, false, 0); ctx.restore();
      ctx.save(); ctx.translate(w * 0.56, h * 0.2); T.drawStoneIcon(ctx, sw, sh, false, 1); ctx.restore();
      T.text(ctx, '1 · 2', w * 0.5, h * 0.88, s * 0.17, '#2457b3', 'center', true);
    } else if (kind === 'hats') {
      ['bronze', 'silver', 'gold'].forEach((tier, i) => MG.art.coiffe(ctx, w * (0.2 + i * 0.3), h * 0.9, h * 0.8, tier, { t: 1 }));
    }
  };

  /* ======================================================================
     La vignette de l'accueil : la maison, des pierres, un balai qui frotte
     ====================================================================== */
  T.drawHubArt = function (ctx, w, h) {
    const cam = new Cam();
    const vp = { x: 0, y: 0, w, h };
    const pose = T.fitPose(vp, { pitch: 46 * DEG, d: 12, yf: 8.4, fitW: 5.6, yA: TEE - 5.4, yB: TEE + 2.6, rA: 1.04, rB: 0.04 });
    cam.set(pose);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
    T.drawSheet(ctx, cam, 'cancale');
    // des pierres : deux jaunes dans la maison, une rouge au bouton, une rouge qui arrive avec ses deux brosseurs
    const st = [[-0.55, TEE + 0.2, 1], [0.7, TEE - 0.55, 1], [0.12, TEE + 0.05, 0], [0.18, TEE - 4.2, 0]];
    st.sort((a, b) => b[1] - a[1]).forEach((s) => T.drawStone(ctx, cam, s[0], s[1], s[2], {}));
    T.drawAimLine(ctx, cam, 0.04, 0, 0, 0, {});
    [-1, 1].forEach((s, i) => T.drawSweeper(ctx, cam, 0.18 + s * 0.7, TEE - 3.7, { kind: i, side: s, run: 0.2 + i * 0.5, scrub: 1, moving: true, t: 0.4, hx: -s * 0.2, hy: 0.8 }));
    // des étincelles de glace
    D.sparkle(ctx, w * 0.2, h * 0.3, h * 0.07, '#fff', 0);
    D.sparkle(ctx, w * 0.82, h * 0.52, h * 0.05, '#fff', 0);
    ctx.restore();
  };
})();
