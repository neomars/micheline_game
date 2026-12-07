/* Tranch'Breizh — le moteur du jeu de coupe.
   Lancers paraboliques, lame tactile, moitiés tranchées, éclaboussures, combos, vies, bonus. */
(function () {
  'use strict';
  const MG = window.MG;
  const U = MG.util, D = MG.draw, TAU = U.TAU, INK = D.INK;
  const P = MG.products;
  const FONT = "'Lilita One','Arial Rounded MT Bold','Trebuchet MS',system-ui,sans-serif";
  const TRAIL_LIFE = 0.24;
  const POWER_SECONDS = 6;
  const clock = () => (window.performance ? performance.now() : Date.now()) / 1000;
  const sfx = (name, a, b) => { const au = MG.audio; if (au && au[name]) au[name](a, b); };

  /* ---------- caches graphiques ---------- */
  const glowCache = {};
  function glowSprite(color) {
    if (glowCache[color]) return glowCache[color];
    const o = D.makeCanvas(128, 128, 1);
    o.ctx.fillStyle = D.rad(o.ctx, 64, 64, 0, 64, 64, 64, [[0, color], [1, 'rgba(255,255,255,0)']]);
    o.ctx.fillRect(0, 0, 128, 128);
    return (glowCache[color] = o.canvas);
  }
  const splatCache = {};
  function splat(color, v) {
    const key = color + v;
    if (splatCache[key]) return splatCache[key];
    const S = 160;
    const o = D.makeCanvas(S, S, 1);
    const c = o.ctx;
    const rnd = U.rng(1000 + v * 77);
    c.fillStyle = color;
    c.strokeStyle = color;
    D.blob(c, S / 2, S / 2, 36, 0.3, 9, 10 + v * 3);
    c.fill();
    for (let i = 0; i < 8; i++) {
      const a = rnd() * TAU, d = 46 + rnd() * 26, r = 4 + rnd() * 8;
      c.beginPath(); c.arc(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, r, 0, TAU); c.fill();
      c.lineWidth = r * 0.9; c.lineCap = 'round';
      c.beginPath();
      c.moveTo(S / 2 + Math.cos(a) * 34, S / 2 + Math.sin(a) * 34);
      c.lineTo(S / 2 + Math.cos(a) * (d - r), S / 2 + Math.sin(a) * (d - r));
      c.stroke();
    }
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.beginPath(); c.ellipse(S / 2 - 10, S / 2 - 12, 12, 7, -0.5, 0, TAU); c.fill();
    return (splatCache[key] = o.canvas);
  }

  const CONFETTI = ['#ffd23a', '#ee5b45', '#2aa7c9', '#ffffff', '#5db13e', '#ff8fb8'];

  class SliceGame {
    constructor(canvas, hooks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.hooks = hooks || {};
      this.W = 0; this.H = 0; this.dpr = 1; this.R = 50;
      this.sceneId = 'port';
      this.scene = null;
      this.sceneT = 0;
      this.mode = 'attract';
      this.paused = false;
      this.level = null;
      this.trails = [];
      this.reset();
      this._bind();
      this.resize(true);
      this._last = 0;
      this._raf = (ts) => this._frame(ts);
      requestAnimationFrame(this._raf);
    }

    /* ------------------------------------------------------------------
       État
       ------------------------------------------------------------------ */
    reset() {
      this.items = []; this.halves = []; this.parts = []; this.decals = []; this.texts = []; this.queue = [];
      this.time = 0; this.real = 0; this.timeScale = 1;
      this.score = 0; this.lives = 3; this.sliced = 0; this.missed = 0; this.bestCombo = 0; this.hazardHits = 0;
      this.waveT = 1.0; this.slowT = 0; this.frenzyT = 0; this.frenzyAcc = 0; this.specialCd = 8;
      this.shake = 0; this.flash = 0; this.countdown = 0; this.endT = 0; this.endSent = false;
      this.result = null;
    }

    get g() { return this.H * (this.level ? this.level.g : 1.45); }

    setScene(id) {
      if (id === this.sceneId && this.scene && this.scene.W === this.W && this.scene.H === this.H) return;
      this.sceneId = id;
      this.scene = this._sceneFor(id);
    }

    /** décors mis en cache par taille d'écran (survol des niveaux sans recalcul) */
    _sceneFor(id) {
      const key = id + '|' + this.W + 'x' + this.H + '@' + this.dpr;
      if (this._sceneKey !== this.W + 'x' + this.H + '@' + this.dpr) { this._sceneCache = {}; this._sceneKey = this.W + 'x' + this.H + '@' + this.dpr; }
      return this._sceneCache[key] || (this._sceneCache[key] = MG.scenes.make(id, this.W, this.H, this.dpr));
    }

    /** menus : produits qui volent doucement derrière l'interface */
    attract(sceneId) {
      this.level = null;
      this.reset();
      this.mode = 'attract';
      this.paused = false;
      this.setScene(sceneId || 'port');
    }

    /** lance un niveau */
    start(level) {
      this.level = level;
      this.reset();
      this.setScene(level.scene);
      this.lives = level.lives;
      this.mode = 'ready';
      this.paused = false;
      this.countdown = 1.9;
      this.waveT = 0.7;
      this._emit('onScore', 0, level.target);
      this._emit('onLives', this.lives, level.lives, false);
      this._emit('onBanner', 'Prêt ?', level.name, 1000);
      this._emit('onMood', 'normal', 600);
      sfx('tick');
    }

    pause() { if (this.mode === 'play' || this.mode === 'ready') this.paused = true; }
    resume() { this.paused = false; this._last = 0; }

    _emit(name, a, b, c, d) { const h = this.hooks[name]; if (h) h(a, b, c, d); }

    _progress() {
      const lv = this.level;
      if (!lv) return 0;
      return U.clamp((this.score / lv.target) * 0.85 + this.time / 260, 0, 1);
    }

    /* ------------------------------------------------------------------
       Dimensions
       ------------------------------------------------------------------ */
    resize(force) {
      const w = Math.max(200, window.innerWidth), h = Math.max(200, window.innerHeight);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (!force && w === this.W && h === this.H && dpr === this.dpr) return;
      const ow = this.W, oh = this.H, oR = this.R;
      this.W = w; this.H = h; this.dpr = dpr;
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      this.canvas.style.width = w + 'px';
      this.canvas.style.height = h + 'px';
      this.R = U.clamp(Math.min(w, h) * 0.085, 30, 62);
      if (this.R !== oR || dpr !== MG.sprites.dpr || !MG.sprites.map.chou) MG.sprites.build(this.R, dpr);
      this.scene = this._sceneFor(this.sceneId);
      if (ow && oh) {
        const kx = w / ow, ky = h / oh;
        for (const it of this.items) { it.x *= kx; it.y *= ky; it.vx *= kx; it.vy *= ky; it.r = this.R * it.p.hit; }
        for (const hf of this.halves) { hf.x *= kx; hf.y *= ky; hf.vx *= kx; hf.vy *= ky; }
        this.parts.length = 0; this.decals.length = 0; this.halves.length = 0;
      }
    }

    /* ------------------------------------------------------------------
       Entrées : lame au doigt ou à la souris
       ------------------------------------------------------------------ */
    _bind() {
      const cv = this.canvas;
      cv.style.touchAction = 'none';
      cv.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignoré */ }
        this._down(e);
      });
      cv.addEventListener('pointermove', (e) => this._move(e));
      const up = (e) => this._up(e);
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
      cv.addEventListener('lostpointercapture', up);
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    _pt(e) {
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    _down(e) {
      sfx('unlock');
      const p = this._pt(e);
      const tr = {
        id: e.pointerId, active: true, pts: [{ x: p.x, y: p.y, t: clock() }], last: p,
        combo: { n: 0, t: 0, x: 0, y: 0 }, dist: 0, lastSwoosh: 0,
      };
      this.trails.push(tr);
    }

    _move(e) {
      let tr = null;
      for (const t of this.trails) if (t.active && t.id === e.pointerId) { tr = t; break; }
      if (!tr) return;
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      const list = evs && evs.length ? evs : [e];
      for (const ev of list) this._addPoint(tr, ev);
    }

    _addPoint(tr, ev) {
      const p = this._pt(ev);
      const dx = p.x - tr.last.x, dy = p.y - tr.last.y;
      const len = Math.hypot(dx, dy);
      if (len < 2) return;
      const now = clock();
      const a = tr.last;
      tr.last = p;
      tr.pts.push({ x: p.x, y: p.y, t: now });
      if (this.paused) return;
      tr.dist += len;
      if (tr.dist > 150 && now - tr.lastSwoosh > 0.16) {
        tr.dist = 0; tr.lastSwoosh = now;
        sfx('swoosh', len);
      }
      if (len >= 4) this._blade(tr, a.x, a.y, p.x, p.y);
    }

    _up(e) {
      for (const t of this.trails) {
        if (t.active && t.id === e.pointerId) t.active = false;
      }
    }

    /** teste le segment de lame contre tous les objets en vol */
    _blade(tr, x1, y1, x2, y2) {
      if (this.mode === 'won' || this.mode === 'lost') return;
      const cp = { x: 0, y: 0, t: 0 };
      // du plus proche de x1 au plus éloigné pour un ordre de coupe naturel
      const hits = [];
      for (const it of this.items) {
        if (it.dead) continue;
        const d = U.segDist(it.x, it.y, x1, y1, x2, y2, cp);
        if (d <= it.r * 0.94) hits.push({ it, t: cp.t, x: cp.x, y: cp.y });
      }
      if (!hits.length) return;
      hits.sort((a, b) => a.t - b.t);
      for (const h of hits) this._slice(h.it, x1, y1, x2, y2, h, tr);
      this.items = this.items.filter((i) => !i.dead);
    }

    /* ------------------------------------------------------------------
       Découpe
       ------------------------------------------------------------------ */
    _slice(it, x1, y1, x2, y2, cp, tr) {
      it.dead = true;
      const p = it.p, R = this.R, k = R / 50;
      let tx = x2 - x1, ty = y2 - y1;
      const L = Math.hypot(tx, ty) || 1;
      tx /= L; ty /= L;
      const nx = -ty, ny = tx;
      const d = U.clamp(nx * (cp.x - it.x) + ny * (cp.y - it.y), -it.r * 0.72, it.r * 0.72);

      if (p.kind === 'hazard') { this._hitHazard(it, cp, tr); return; }

      // les deux moitiés
      for (const side of [1, -1]) {
        const c = MG.sprites.bakeHalf(it.id, it.rot, nx, ny, d, side, p.flesh);
        const pv = (d + side * it.r * 0.85) / 2;
        const sep = (95 + Math.random() * 80) * k;
        this.halves.push({
          c, x: it.x, y: it.y, pvx: nx * pv, pvy: ny * pv,
          vx: it.vx * 0.55 + nx * side * sep + tx * 70 * k,
          vy: it.vy * 0.5 - 70 * k + ny * side * sep,
          rot: 0, vrot: side * U.rand(1.4, 3.8) * (Math.random() < 0.5 ? 1 : 0.6), age: 0,
        });
      }
      // jus, éclats et tache
      const n = 14 + ((Math.random() * 6) | 0);
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        const ang = Math.atan2(ny * side, nx * side) + U.rand(-0.95, 0.95);
        const sp = U.rand(150, 470) * k;
        this.parts.push({
          type: 'drop', x: cp.x, y: cp.y, vx: Math.cos(ang) * sp + it.vx * 0.3, vy: Math.sin(ang) * sp + it.vy * 0.3 - 90 * k,
          size: U.rand(3, 8) * k, color: p.juice, age: 0, life: U.rand(0.5, 1.0), gk: 0.85,
        });
      }
      this.parts.push({ type: 'slash', x: cp.x - tx * R * 1.15, y: cp.y - ty * R * 1.15, x2: cp.x + tx * R * 1.15, y2: cp.y + ty * R * 1.15, age: 0, life: 0.16, size: R * 0.14 });
      this.decals.push({ x: cp.x, y: cp.y, r: R * U.rand(0.95, 1.35), color: p.juice, age: 0, life: 2.9, v: (Math.random() * 3) | 0, rot: U.rand(0, TAU) });
      if (this.decals.length > 26) this.decals.shift();
      sfx('slice', p.snd);

      this.sliced++;
      tr.combo.n++;
      tr.combo.t = clock();
      tr.combo.x = cp.x; tr.combo.y = cp.y;

      if (this.mode === 'play') {
        const pts = p.pts * (this.frenzyT > 0 ? 2 : 1);
        this._addScore(pts, cp.x, cp.y - R * 0.5, pts >= 3 ? '#ff9a1f' : pts >= 2 ? '#ffd23a' : '#ffffff');
      }
      if (p.kind === 'power') this._power(p, cp);
      this._emit('onSlice', p, this.mode);
    }

    _hitHazard(it, cp, tr) {
      const R = this.R, k = R / 50;
      sfx('bomb');
      this.flash = 0.75;
      this.shake = 1;
      for (let i = 0; i < 26; i++) {
        const a = Math.random() * TAU, sp = U.rand(160, 620) * k;
        this.parts.push({ type: 'drop', x: it.x, y: it.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120 * k, size: U.rand(3, 9) * k, color: i % 3 ? '#4b2370' : '#ff4a3d', age: 0, life: U.rand(0.5, 1.1), gk: 0.9 });
      }
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        this.parts.push({ type: 'spike', x: it.x, y: it.y, vx: Math.cos(a) * 520 * k, vy: Math.sin(a) * 520 * k, rot: a, age: 0, life: 0.55, size: R * 0.5 });
      }
      this.parts.push({ type: 'ring', x: it.x, y: it.y, age: 0, life: 0.45, size: R * 2.6, color: '#ff5a4a' });
      this.decals.push({ x: it.x, y: it.y, r: R * 1.6, color: '#5a2d86', age: 0, life: 3.4, v: 1, rot: U.rand(0, TAU) });
      tr.combo.n = 0;
      if (this.mode === 'play') {
        this.hazardHits++;
        this._text(it.x, it.y - R, 'Aïe !', '#ff6a5a', 40);
        this._emit('onSlice', it.p, this.mode);
        this._loseLife(it.x, it.y, 'hazard');
      }
    }

    _addScore(pts, x, y, color) {
      if (this.mode !== 'play') return;
      this.score += pts;
      this._text(x, y, '+' + pts, color || '#fff', pts >= 3 ? 44 : 34);
      this._emit('onScore', this.score, this.level.target);
      if (this.score >= this.level.target) this._win();
    }

    _finishCombo(tr) {
      const c = tr.combo;
      const n = c.n;
      c.n = 0;
      if (n < 3) return;
      if (this.mode === 'attract') {
        this._text(c.x, c.y - this.R * 1.3, 'Combo ×' + n, '#6fe3ff', 36);
        sfx('combo', n);
        return;
      }
      if (this.mode !== 'play') return;
      if (n > this.bestCombo) this.bestCombo = n;
      const bonus = n * (this.frenzyT > 0 ? 2 : 1);
      this._text(c.x, c.y - this.R * 1.5, (n >= 5 ? 'Méga combo ×' : n === 4 ? 'Super combo ×' : 'Combo ×') + n, '#6fe3ff', 40 + Math.min(n, 6) * 3);
      sfx('combo', n);
      this.shake = Math.max(this.shake, 0.18);
      this._emit('onMood', 'wink', 900);
      this._addScore(bonus, c.x, c.y - this.R * 0.5, '#6fe3ff');
    }

    /* ------------------------------------------------------------------
       Bonus, vies, fin de partie
       ------------------------------------------------------------------ */
    _power(p, cp) {
      for (let i = 0; i < 18; i++) {
        this.parts.push({ type: 'conf', x: cp.x, y: cp.y, vx: U.rand(-380, 380), vy: U.rand(-520, -120), rot: U.rand(0, TAU), vrot: U.rand(-8, 8), size: U.rand(6, 11), color: CONFETTI[i % CONFETTI.length], age: 0, life: U.rand(0.9, 1.5), gk: 0.5 });
      }
      this.parts.push({ type: 'ring', x: cp.x, y: cp.y, age: 0, life: 0.6, size: this.R * 3.2, color: p.aura });
      if (this.mode !== 'play') return;
      sfx('power');
      this._emit('onMood', 'wow', 1200);
      if (p.power === 'slow') {
        this.slowT = POWER_SECONDS;
        this._emit('onBanner', 'Marée basse !', 'Le temps ralentit', 1300);
      } else {
        this.frenzyT = POWER_SECONDS;
        this.frenzyAcc = 0.1;
        this._emit('onBanner', 'Fest-Noz !', 'Tous les points comptent double', 1400);
      }
      this.specialCd = 16;
    }

    _miss(it) {
      if (this.frenzyT > 0) return;
      this.missed++;
      const x = U.clamp(it.x, 30, this.W - 30);
      this.parts.push({ type: 'cross', x, y: this.H - 38, age: 0, life: 1.0, size: 22 });
      sfx('miss');
      this._loseLife(x, this.H - 38, 'miss');
    }

    _loseLife(x, y, why) {
      if (this.mode !== 'play') return;
      this.lives = Math.max(0, this.lives - 1);
      this._emit('onLives', this.lives, this.level.lives, true);
      this._emit('onMood', 'ouch', 1200);
      this.shake = Math.max(this.shake, why === 'hazard' ? 1 : 0.4);
      if (this.lives <= 0) this._lose();
    }

    _win() {
      if (this.mode !== 'play') return;
      this.mode = 'won';
      this.endT = 1.35;
      this.queue.length = 0;
      const stars = this.lives >= this.level.lives ? 3 : this.lives >= 2 ? 2 : 1;
      this.result = { win: true, stars };
      for (let i = 0; i < 110; i++) {
        this.parts.push({ type: 'conf', x: U.rand(0, this.W), y: U.rand(-this.H * 0.3, -10), vx: U.rand(-60, 60), vy: U.rand(60, 260), rot: U.rand(0, TAU), vrot: U.rand(-7, 7), size: U.rand(6, 12), color: CONFETTI[i % CONFETTI.length], age: 0, life: U.rand(1.8, 3.2), gk: 0.18 });
      }
      sfx('win');
      this._emit('onMood', 'happy', 4000);
      this._emit('onBanner', 'Bravo !', 'Coiffe ' + this.level.name.toLowerCase() + ' gagnée', 1500);
    }

    _lose() {
      if (this.mode !== 'play') return;
      this.mode = 'lost';
      this.endT = 1.5;
      this.queue.length = 0;
      this.result = { win: false, stars: 0 };
      sfx('lose');
      this._emit('onMood', 'sad', 4000);
    }

    _finish() {
      this.endSent = true;
      const r = this.result || { win: false, stars: 0 };
      this._emit('onEnd', {
        win: r.win, stars: r.stars, score: this.score, target: this.level.target, levelId: this.level.id,
        sliced: this.sliced, missed: this.missed, bestCombo: this.bestCombo, lives: this.lives, maxLives: this.level.lives,
        time: this.time,
      });
    }

    /* ------------------------------------------------------------------
       Lancers
       ------------------------------------------------------------------ */
    _hazards() {
      let n = 0;
      for (const it of this.items) if (it.kind === 'hazard' && !it.dead) n++;
      for (const q of this.queue) if (q.id === 'oursin') n++;
      return n;
    }

    _pickId(n, p) {
      const lv = this.level;
      const f = U.clamp((p - lv.hazardFrom) / (1 - lv.hazardFrom + 1e-6), 0, 1);
      const pH = p < lv.hazardFrom ? 0 : U.lerp(lv.hazard[0], lv.hazard[1], f) * (n === 1 ? 0.35 : 1);
      if (pH > 0 && this._hazards() < lv.maxHazards && Math.random() < pH) return 'oursin';
      if (this.specialCd <= 0 && this.slowT <= 0 && this.frenzyT <= 0 && Math.random() < lv.special) {
        this.specialCd = 14;
        return Math.random() < 0.5 ? 'bolee' : 'kouign_or';
      }
      return U.pick(lv.pool);
    }

    _wave() {
      const lv = this.level, W = this.W, H = this.H, p = this._progress();
      let n = Math.round(U.lerp(lv.count[0], lv.count[1], p) + U.rand(-0.6, 0.9));
      n = U.clamp(n, 1, lv.maxCount);
      const ids = [];
      for (let i = 0; i < n; i++) ids.push(this._pickId(n, p));
      if (n > 1 && ids.every((x) => x === 'oursin')) ids[0] = U.pick(lv.pool);
      let pat = 'spread';
      if (n > 1) pat = U.weighted(lv.patterns.map((q) => ({ name: q[0], w: q[1] }))).name;
      if (pat === 'fan' && n < 3) pat = 'spread';
      const x0 = U.rand(0.2, 0.8) * W;
      const dir = Math.random() < 0.5 ? -1 : 1;
      const apex0 = U.rand(0.2, 0.42) * H;
      for (let k = 0; k < n; k++) {
        const q = { t: 0, id: ids[k] };
        if (pat === 'fan') {
          const o = k - (n - 1) / 2;
          q.x = x0 + o * 0.02 * W; q.xT = x0 + o * 0.2 * W; q.apexY = apex0 + U.rand(-0.05, 0.05) * H;
        } else if (pat === 'sides') {
          const left = k % 2 === 0;
          q.x = left ? 0.07 * W : 0.93 * W; q.xT = (left ? U.rand(0.3, 0.46) : U.rand(0.54, 0.7)) * W;
          q.t = k * 0.2; q.apexY = U.rand(0.24, 0.46) * H;
        } else if (pat === 'stream') {
          q.x = U.clamp(x0 + dir * k * 0.05 * W, 0.1 * W, 0.9 * W); q.xT = q.x + dir * 0.12 * W;
          q.t = k * 0.17; q.apexY = apex0 + U.rand(-0.03, 0.03) * H;
        } else {
          q.t = k * U.rand(0.05, 0.26);
        }
        this.queue.push(q);
      }
    }

    _launch(q) {
      const p = P.byId[q.id];
      if (!p) return;
      const W = this.W, H = this.H, R = this.R, g = this.g;
      const x0 = U.clamp(q.x != null ? q.x : U.rand(0.14, 0.86) * W, R, W - R);
      const apexY = q.apexY != null ? q.apexY : U.rand(0.2, 0.52) * H;
      const y0 = H + R * 1.5;
      const vy = -Math.sqrt(2 * g * Math.max(60, y0 - apexY));
      const tA = -vy / g;
      let xT = q.xT != null ? q.xT : x0 + U.rand(-0.3, 0.3) * W;
      const lo = Math.max(0.09 * W, (x0 + 0.05 * W) / 2), hi = Math.min(0.91 * W, (x0 + 0.95 * W) / 2);
      if (lo < hi) xT = U.clamp(xT, lo, hi);
      this.items.push({
        id: p.id, p, kind: p.kind, x: x0, y: y0, vx: (xT - x0) / tA, vy,
        rot: U.rand(0, TAU), vrot: U.rand(1.0, 3.4) * U.sign(), r: R * p.hit, age: 0, dead: false, born: U.rand(0, 6),
      });
    }

    _spawner(dt) {
      const lv = this.level;
      for (let i = this.queue.length - 1; i >= 0; i--) {
        const q = this.queue[i];
        q.t -= dt;
        if (q.t <= 0) { this._launch(q); this.queue.splice(i, 1); }
      }
      if (this.frenzyT > 0) {
        this.frenzyAcc -= dt;
        while (this.frenzyAcc <= 0) {
          this.frenzyAcc += 0.12;
          this._launch({ id: U.pick(lv.pool), apexY: U.rand(0.16, 0.5) * this.H });
        }
        return;
      }
      this.waveT -= dt;
      if (this.waveT <= 0 && this.items.length < lv.maxItems) {
        this._wave();
        this.waveT = U.lerp(lv.interval[0], lv.interval[1], this._progress()) * U.rand(0.85, 1.15);
      }
    }

    _attractSpawner(dt) {
      for (let i = this.queue.length - 1; i >= 0; i--) {
        const q = this.queue[i];
        q.t -= dt;
        if (q.t <= 0) { this._launch(q); this.queue.splice(i, 1); }
      }
      this.waveT -= dt;
      if (this.waveT <= 0 && this.items.length < 4) {
        this.waveT = U.rand(0.9, 1.7);
        const n = Math.random() < 0.25 ? 2 : 1;
        for (let k = 0; k < n; k++) {
          const r = Math.random();
          const id = r < 0.07 ? 'oursin' : r < 0.12 ? 'kouign_or' : U.pick(P.list).id;
          this.queue.push({ t: k * 0.25, id, apexY: U.rand(0.2, 0.5) * this.H });
        }
      }
    }

    /* ------------------------------------------------------------------
       Mise à jour
       ------------------------------------------------------------------ */
    _frame(ts) {
      // la boucle est reprogrammée d'abord : une erreur ponctuelle ne doit jamais figer le jeu
      requestAnimationFrame(this._raf);
      const dt = this._last ? Math.min(0.05, (ts - this._last) / 1000) : 0.016;
      this._last = ts;
      if (document.hidden) return;
      try {
        if (!this.paused) this.update(dt);
        this.render();
      } catch (err) {
        if (!this._warned) { this._warned = true; console.error('Erreur dans la boucle de jeu', err); }
      }
    }

    update(rdt) {
      this.real += rdt;
      let target = 1;
      if (this.slowT > 0) target = 0.42;
      if (this.mode === 'lost') target = 0.3;
      this.timeScale += (target - this.timeScale) * Math.min(1, rdt * 5);
      const dt = rdt * this.timeScale;
      this.time += dt;
      this.sceneT += dt;
      this.specialCd -= dt;
      this.shake = Math.max(0, this.shake - rdt * 2.2);
      this.flash = Math.max(0, this.flash - rdt * 2.6);

      if (this.slowT > 0) this.slowT -= rdt;
      if (this.frenzyT > 0) this.frenzyT -= rdt;

      if (this.mode === 'ready') {
        this.countdown -= rdt;
        if (this.countdown <= 0) {
          this.mode = 'play';
          this._emit('onBanner', 'Tranchez !', '', 700);
          sfx('go');
        }
      } else if (this.mode === 'play') {
        this._spawner(dt);
      } else if (this.mode === 'attract') {
        this._attractSpawner(dt);
      } else if ((this.mode === 'won' || this.mode === 'lost') && !this.endSent) {
        this.endT -= rdt;
        if (this.endT <= 0) this._finish();
      }

      this._updateItems(dt);
      this._updateHalves(dt);
      this._updateParts(dt);
      for (const d of this.decals) { d.age += rdt; d.y += 6 * rdt; }
      this.decals = this.decals.filter((d) => d.age < d.life);
      for (const t of this.texts) { t.age += rdt; t.y += t.vy * rdt; }
      this.texts = this.texts.filter((t) => t.age < t.life);
      this._updateTrails();
    }

    _updateItems(dt) {
      const W = this.W, H = this.H, g = this.g;
      let out = false;
      for (const it of this.items) {
        it.vy += g * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.rot += it.vrot * dt;
        it.age += dt;
        if (it.vy > 0 && (it.y - it.r > H || it.x < -it.r * 3 || it.x > W + it.r * 3)) {
          it.dead = true;
          out = true;
          if (this.mode === 'play' && it.kind === 'product') this._miss(it);
        }
      }
      if (out) this.items = this.items.filter((i) => !i.dead);
    }

    _updateHalves(dt) {
      const H = this.H, g = this.g;
      for (let i = this.halves.length - 1; i >= 0; i--) {
        const h = this.halves[i];
        h.vy += g * dt;
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        h.rot += h.vrot * dt;
        h.age += dt;
        if (h.y - MG.sprites.css > H && h.vy > 0) {
          MG.sprites.release(h.c);
          this.halves.splice(i, 1);
        }
      }
    }

    _updateParts(dt) {
      const g = this.g;
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.age += dt;
        if (p.age >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        if (p.vx !== undefined) {
          if (p.gk) p.vy += g * p.gk * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          if (p.vrot) p.rot += p.vrot * dt;
        }
      }
    }

    _updateTrails() {
      const now = clock();
      for (let i = this.trails.length - 1; i >= 0; i--) {
        const tr = this.trails[i];
        while (tr.pts.length && now - tr.pts[0].t > TRAIL_LIFE) tr.pts.shift();
        if (tr.combo.n > 0 && (!tr.active || now - tr.combo.t > 0.17)) this._finishCombo(tr);
        if (!tr.active && tr.pts.length === 0) this.trails.splice(i, 1);
      }
    }

    _text(x, y, str, color, size) {
      this.texts.push({ x: U.clamp(x, 40, this.W - 40), y: Math.max(60, y), vy: -55, text: str, color, size, age: 0, life: 0.95 });
      if (this.texts.length > 14) this.texts.shift();
    }

    /* ------------------------------------------------------------------
       Dessin
       ------------------------------------------------------------------ */
    render() {
      const ctx = this.ctx, W = this.W, H = this.H;
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      if (this.shake > 0.01) {
        const s = this.shake * this.shake * 16;
        ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
      }
      this.scene.draw(ctx, this.sceneT);

      // taches de jus
      for (const d of this.decals) {
        const f = d.age / d.life;
        const a = (f < 0.08 ? f / 0.08 : 1 - (f - 0.08) / 0.92) * 0.6;
        ctx.globalAlpha = Math.max(0, a);
        const s = (d.r / 64) * (0.7 + Math.min(1, d.age * 6) * 0.3);
        ctx.save();
        ctx.translate(d.x, d.y);
        ctx.rotate(d.rot);
        ctx.scale(s, s);
        const sp = splat(d.color, d.v);
        ctx.drawImage(sp, -80, -80, 160, 160);
        ctx.restore();
      }
      ctx.globalAlpha = 1;

      this._drawItems(ctx);
      this._drawHalves(ctx);
      this._drawParts(ctx);
      this._drawTexts(ctx);
      ctx.restore();

      this._drawOverlays(ctx, W, H);
      this._drawTrails(ctx);
      this._drawPower(ctx, W, H);
    }

    _drawItems(ctx) {
      const sp = MG.sprites, css = sp.css, R = this.R;
      for (const it of this.items) {
        const spr = sp.map[it.id];
        if (!spr) continue;
        const t = this.sceneT * 3 + it.born;
        if (it.kind === 'hazard') {
          ctx.globalAlpha = 0.4 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.4));
          const gs = R * 3.1;
          ctx.drawImage(glowSprite('rgba(255,40,40,0.9)'), it.x - gs / 2, it.y - gs / 2, gs, gs);
          ctx.globalAlpha = 1;
        } else if (it.kind === 'power') {
          const col = it.p.aura;
          ctx.globalAlpha = 0.55 + 0.3 * Math.sin(t * 1.6);
          const gs = R * 4;
          ctx.drawImage(glowSprite(col), it.x - gs / 2, it.y - gs / 2, gs, gs);
          ctx.globalAlpha = 1;
          for (let k = 0; k < 4; k++) {
            const a = t * 0.8 + (k * TAU) / 4;
            D.sparkle(ctx, it.x + Math.cos(a) * R * 1.3, it.y + Math.sin(a) * R * 1.3, R * 0.22 * (0.6 + 0.4 * Math.sin(t * 2 + k)), '#fff', 0);
          }
        }
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.rot);
        ctx.drawImage(spr, -css / 2, -css / 2, css, css);
        ctx.restore();
      }
    }

    _drawHalves(ctx) {
      const css = MG.sprites.css;
      for (const h of this.halves) {
        ctx.save();
        ctx.translate(h.x + h.pvx, h.y + h.pvy);
        ctx.rotate(h.rot);
        ctx.drawImage(h.c, -css / 2 - h.pvx, -css / 2 - h.pvy, css, css);
        ctx.restore();
      }
    }

    _drawParts(ctx) {
      for (const p of this.parts) {
        const f = p.age / p.life;
        switch (p.type) {
          case 'drop': {
            ctx.globalAlpha = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3;
            ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - f * 0.35), 0, TAU); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.55)';
            ctx.beginPath(); ctx.arc(p.x - p.size * 0.3, p.y - p.size * 0.3, p.size * 0.28, 0, TAU); ctx.fill();
            break;
          }
          case 'slash': {
            ctx.globalAlpha = 1 - f;
            ctx.lineCap = 'round';
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = p.size * (1 - f * 0.6);
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
            break;
          }
          case 'conf': {
            ctx.globalAlpha = f < 0.75 ? 1 : 1 - (f - 0.75) / 0.25;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(1, Math.abs(Math.cos(p.age * 7 + p.size)));
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
            ctx.restore();
            break;
          }
          case 'ring': {
            ctx.globalAlpha = (1 - f) * 0.9;
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 8 * (1 - f) + 2;
            ctx.beginPath(); ctx.arc(p.x, p.y, p.size * U.easeOutCubic(f), 0, TAU); ctx.stroke();
            break;
          }
          case 'spike': {
            ctx.globalAlpha = 1 - f;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.beginPath();
            ctx.moveTo(p.size, 0); ctx.lineTo(-p.size * 0.2, p.size * 0.12); ctx.lineTo(-p.size * 0.2, -p.size * 0.12);
            ctx.closePath();
            D.fillStroke(ctx, '#4b2370', 3);
            ctx.restore();
            break;
          }
          case 'cross': {
            const s = p.size * U.easeOutBack(Math.min(1, f * 5));
            ctx.globalAlpha = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3;
            ctx.lineCap = 'round';
            for (const pass of [0, 1]) {
              ctx.strokeStyle = pass ? '#ff4a3d' : INK;
              ctx.lineWidth = pass ? 9 : 15;
              ctx.beginPath();
              ctx.moveTo(p.x - s, p.y - s); ctx.lineTo(p.x + s, p.y + s);
              ctx.moveTo(p.x + s, p.y - s); ctx.lineTo(p.x - s, p.y + s);
              ctx.stroke();
            }
            break;
          }
          default: break;
        }
      }
      ctx.globalAlpha = 1;
    }

    _drawTexts(ctx) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      for (const t of this.texts) {
        const f = t.age / t.life;
        const sc = U.easeOutBack(Math.min(1, f * 6)) * (1 + 0.1 * Math.sin(f * 3));
        ctx.globalAlpha = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3;
        ctx.font = t.size * sc + 'px ' + FONT;
        ctx.lineWidth = t.size * 0.24;
        ctx.strokeStyle = INK;
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;
    }

    _drawOverlays(ctx, W, H) {
      if (this.slowT > 0) {
        const a = Math.min(1, this.slowT * 2, (POWER_SECONDS - this.slowT) * 4 + 0.2);
        ctx.fillStyle = 'rgba(40,130,230,' + 0.16 * a + ')';
        ctx.fillRect(0, 0, W, H);
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
        g.addColorStop(0, 'rgba(120,210,255,0)');
        g.addColorStop(1, 'rgba(60,150,255,' + 0.38 * a + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      if (this.frenzyT > 0) {
        const a = Math.min(1, this.frenzyT * 2);
        const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.8);
        g.addColorStop(0, 'rgba(255,200,60,0)');
        g.addColorStop(1, 'rgba(255,170,30,' + (0.3 + 0.1 * Math.sin(this.real * 9)) * a + ')');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      if (this.mode === 'lost') {
        ctx.fillStyle = 'rgba(30,10,20,' + Math.min(0.45, (1.5 - this.endT) * 0.4) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (this.flash > 0.01) {
        ctx.fillStyle = 'rgba(255,255,255,' + this.flash * 0.85 + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }

    _drawTrails(ctx) {
      const now = clock();
      const lv = this.level;
      const col = lv ? lv.trail : '#ffffff';
      const maxW = Math.max(9, this.R * 0.34);
      for (const tr of this.trails) {
        const pts = tr.pts, n = pts.length;
        if (n < 2) continue;
        const Lp = [], Rp = [];
        for (let i = 0; i < n; i++) {
          const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
          let dx = b.x - a.x, dy = b.y - a.y;
          const l = Math.hypot(dx, dy) || 1;
          dx /= l; dy /= l;
          const age = Math.min(1, (now - pts[i].t) / TRAIL_LIFE);
          const w = maxW * Math.pow(1 - age, 1.25) * (0.35 + 0.65 * Math.min(1, (i + 1) / 3));
          Lp.push([pts[i].x - dy * w, pts[i].y + dx * w]);
          Rp.push([pts[i].x + dy * w, pts[i].y - dx * w]);
        }
        const strip = (k) => {
          ctx.beginPath();
          const sc = (pt, c) => [c[0] + (pt.x - c[0]) * (1 - k), c[1] + (pt.y - c[1]) * (1 - k)];
          ctx.moveTo(sc(pts[0], Lp[0])[0], sc(pts[0], Lp[0])[1]);
          for (let i = 1; i < n; i++) { const q = sc(pts[i], Lp[i]); ctx.lineTo(q[0], q[1]); }
          for (let i = n - 1; i >= 0; i--) { const q = sc(pts[i], Rp[i]); ctx.lineTo(q[0], q[1]); }
          ctx.closePath();
        };
        ctx.lineJoin = 'round';
        strip(0);
        ctx.fillStyle = col;
        ctx.globalAlpha = 0.5;
        ctx.fill();
        ctx.globalAlpha = 1;
        strip(0.38);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        const h = pts[n - 1];
        ctx.beginPath(); ctx.arc(h.x, h.y, maxW * 0.55, 0, TAU);
        ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1;
      }
    }

    _drawPower(ctx, W) {
      const list = [];
      if (this.frenzyT > 0) list.push({ label: 'FEST-NOZ  ×2', f: this.frenzyT / POWER_SECONDS, c1: '#ffe07a', c2: '#ff9a1f' });
      if (this.slowT > 0) list.push({ label: 'MARÉE BASSE', f: this.slowT / POWER_SECONDS, c1: '#9ae8ff', c2: '#2aa7c9' });
      if (!list.length) return;
      const w = Math.min(230, W * 0.6), h = 38;
      let y = Math.max(96, this.H * 0.12);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const it of list) {
        const x = W / 2 - w / 2;
        D.roundRect(ctx, x, y, w, h, h / 2);
        D.fillStroke(ctx, D.lin(ctx, 0, y, 0, y + h, [[0, it.c1], [1, it.c2]]), 4);
        ctx.save();
        D.roundRect(ctx, x + 3, y + 3, w - 6, h - 6, h / 2);
        ctx.clip();
        ctx.fillStyle = 'rgba(58,34,22,0.28)';
        ctx.fillRect(x + 3 + (w - 6) * it.f, y, w, h);
        ctx.restore();
        ctx.font = '22px ' + FONT;
        ctx.lineWidth = 5; ctx.lineJoin = 'round';
        ctx.strokeStyle = INK; ctx.strokeText(it.label, W / 2, y + h / 2 + 1);
        ctx.fillStyle = '#fff'; ctx.fillText(it.label, W / 2, y + h / 2 + 1);
        y += h + 8;
      }
    }

    /** état résumé pour les tests */
    debug() {
      return {
        mode: this.mode, score: this.score, lives: this.lives, items: this.items.length, halves: this.halves.length,
        sliced: this.sliced, missed: this.missed, W: this.W, H: this.H, R: this.R, timeScale: this.timeScale,
        slowT: this.slowT, frenzyT: this.frenzyT, paused: this.paused,
      };
    }
  }

  MG.SliceGame = SliceGame;
})();
