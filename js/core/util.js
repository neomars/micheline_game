/* Micheline — noyau commun : espace de noms MG, maths, couleurs, stockage sûr. */
(function () {
  'use strict';
  const MG = (window.MG = window.MG || {});
  const TAU = Math.PI * 2;

  /* ---------- couleurs ---------- */
  function hex2rgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgb2hex(r, g, b) {
    const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + c(r) + c(g) + c(b);
  }
  function mix(a, b, t) {
    const A = hex2rgb(a), B = hex2rgb(b);
    return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
  }
  /** amt > 0 éclaircit, amt < 0 assombrit (−1..1) */
  function shade(hex, amt) {
    return amt >= 0 ? mix(hex, '#ffffff', amt) : mix(hex, '#000000', -amt);
  }
  function rgba(hex, a) {
    const c = hex2rgb(hex);
    return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
  }

  /* ---------- maths ---------- */
  const U = (MG.util = {
    TAU,
    hex2rgb, rgb2hex, mix, shade, rgba,
    clamp: (v, a, b) => (v < a ? a : v > b ? b : v),
    lerp: (a, b, t) => a + (b - a) * t,
    rand: (a = 0, b = 1) => a + Math.random() * (b - a),
    randInt: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
    pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
    chance: (p) => Math.random() < p,
    sign: () => (Math.random() < 0.5 ? -1 : 1),
    easeOutCubic: (t) => 1 - Math.pow(1 - t, 3),
    easeInCubic: (t) => t * t * t,
    easeOutBack: (t) => {
      const c1 = 1.70158, c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
    easeInOut: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    /** générateur pseudo-aléatoire déterministe (mulberry32) */
    rng(seed) {
      let a = seed >>> 0;
      return function () {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    /** distance du point (px,py) au segment [a,b] ; renvoie aussi le point le plus proche */
    segDist(px, py, ax, ay, bx, by, out) {
      const dx = bx - ax, dy = by - ay;
      const l2 = dx * dx + dy * dy;
      let t = l2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cx = ax + dx * t, cy = ay + dy * t;
      if (out) { out.x = cx; out.y = cy; out.t = t; }
      return Math.hypot(px - cx, py - cy);
    },
    /** tirage pondéré : list d'objets {w} */
    weighted(list) {
      let sum = 0;
      for (const o of list) sum += o.w;
      let r = Math.random() * sum;
      for (const o of list) { r -= o.w; if (r <= 0) return o; }
      return list[list.length - 1];
    },
    now: () => (window.performance ? performance.now() : Date.now()) / 1000,
    /** taille de base de l'interface en pixels : tout le dessin des menus s'y rapporte (1 rem) */
    rem: () => parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16,
  });

  /* ---------- stockage (jamais bloquant) ---------- */
  const mem = {};
  MG.store = {
    get(key, def) {
      try {
        const v = window.localStorage.getItem('micheline.' + key);
        if (v !== null) return JSON.parse(v);
      } catch (e) { /* stockage indisponible : on retombe sur la mémoire */ }
      return key in mem ? mem[key] : def;
    },
    set(key, val) {
      mem[key] = val;
      try { window.localStorage.setItem('micheline.' + key, JSON.stringify(val)); } catch (e) { /* ignoré */ }
    },
  };

  /* ---------- petit bus d'évènements ---------- */
  MG.bus = (function () {
    const map = {};
    return {
      on(ev, fn) { (map[ev] = map[ev] || []).push(fn); },
      emit(ev, a, b, c) { (map[ev] || []).forEach((fn) => fn(a, b, c)); },
    };
  })();
})();
