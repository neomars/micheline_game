/* Tranch'Breizh — le moteur du jeu de coupe, pensé pour la télécommande.
   L'écran est partagé en 4 zones (haut, droite, bas, gauche) par les deux diagonales.
   Quand des produits sont dans une zone, on appuie sur la flèche correspondante : tout ce qui s'y trouve est tranché.
   Appuyer sur une flèche quand la zone est vide fait « chou blanc » : les touches se bloquent un court instant. */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                        // les textes viennent de js/lang/<langue>/slice.js
  const U = MG.util, D = MG.draw, TAU = U.TAU, INK = D.INK;
  const P = MG.products;
  const FONT = "'Lilita One','Arial Rounded MT Bold','Trebuchet MS',system-ui,sans-serif";
  const POWER_SECONDS = 6;
  const sfx = (name, a, b) => { const au = MG.audio; if (au && au[name]) au[name](a, b); };

  /* zones, dans le sens des aiguilles d'une montre */
  const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  const DIRV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const ENTRIES = ['down', 'left', 'right', 'up'];
  const GRACE = 0.15;      // secondes de tolérance après qu'un produit a quitté une zone
  const COMBO_GAP = 0.6;   // un enchaînement continue si on tranche à nouveau dans ce délai
  const TINT = { gold: '255,214,92', red: '255,72,58', white: '255,255,255', hot: '255,92,170' };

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
      this.hudBottom = 0;
      this.sceneId = 'cancale';
      this.scene = null;
      this.sceneT = 0;
      this.mode = 'attract';
      this.paused = false;
      this.level = null;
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
      this.score = 0; this.lives = 3; this.sliced = 0; this.missed = 0; this.bestCombo = 0; this.hazardHits = 0; this.whiffs = 0;
      this.waveT = 1.0; this.slowT = 0; this.frenzyT = 0; this.frenzyAcc = 0; this.specialCd = 8;
      this.shake = 0; this.flash = 0; this.countdown = 0; this.endT = 0; this.endSent = false;
      this.lockT = 0;
      /* mode infini : le « directeur » (endless.js) règle la difficulté et ces drapeaux d'événements en cours de partie */
      this.dir = null; this.hotZone = -1; this.fogLevel = 0; this.fxSafe = false; this.fxDouble = false; this.fxFog = false;
      this.combo = { n: 0, t: 0, x: 0, y: 0 };
      this.pads = [0, 1, 2, 3].map(() => ({ act: 0, haz: 0, press: 0, bad: 0, wedge: 0 }));
      this.zoneInfo = [0, 1, 2, 3].map(() => ({ n: 0, haz: 0 }));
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
      this.ext = null;
      this.level = null;
      this.reset();
      this.mode = 'attract';
      this.paused = false;
      this.setScene(sceneId || 'cancale');
    }

    /** lance un niveau */
    start(level) {
      this.ext = null;
      this.level = level;
      this.reset();
      this.setScene(level.scene);
      this.lives = level.lives;
      this.mode = 'ready';
      this.paused = false;
      this.countdown = 2.2;
      this.waveT = 0.9;
      this._emit('onScore', 0, level.target);
      this._emit('onLives', this.lives, level.lives, false);
      this._emit('onBanner', tr('slice.game.ready'), level.place, 1100);
      this._emit('onMood', 'normal', 600);
      sfx('tick');
      if (level.endless && MG.Director) this.dir = new MG.Director(this, level);
    }

    pause() { if (this.mode === 'play' || this.mode === 'ready') this.paused = true; }
    resume() { this.paused = false; this._last = 0; }

    /* une erreur dans l'interface (HUD, bandeau…) ne doit jamais interrompre la logique du jeu : sans cela, une vie perdue dont l'affichage
       plantait laissait la partie en cours avec zéro vie, au lieu de la terminer */
    _emit(name, a, b, c, d) {
      const h = this.hooks[name];
      if (!h) return;
      try { h(a, b, c, d); } catch (err) { if (!this._hookWarned) { this._hookWarned = true; console.error('Erreur dans l’interface (' + name + ')', err); } }
    }

    _progress() {
      const lv = this.level;
      if (!lv) return 0;
      return U.clamp((this.score / lv.target) * 0.85 + this.time / 260, 0, 1);
    }

    /* ------------------------------------------------------------------
       Dimensions et zones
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
      this.R = U.clamp(Math.min(w, h) * 0.085, 30, 78);
      if (this.R !== oR || dpr !== MG.sprites.dpr || !MG.sprites.map.chou) MG.sprites.build(this.R, dpr);
      this.scene = this._sceneFor(this.sceneId);
      if (ow && oh) {
        const kx = w / ow, ky = h / oh;
        for (const it of this.items) { it.x *= kx; it.y *= ky; it.vx *= kx; it.vy *= ky; it.r = this.R * it.p.hit; }
        for (const hf of this.halves) { hf.x *= kx; hf.y *= ky; hf.vx *= kx; hf.vy *= ky; }
        this.parts.length = 0; this.decals.length = 0; this.halves.length = 0;
      }
      this.layout();
    }

    /** position des quatre touches dessinées et dégradés de zone ; hudBottom = bas de l'interface en haut (px) */
    layout(hudBottom) {
      if (hudBottom != null) this.hudBottom = hudBottom;
      const W = this.W, H = this.H;
      const r = U.clamp(Math.min(W, H) * 0.058, 24, 70);
      const mx = Math.max(10, W * 0.045), my = Math.max(10, H * 0.05);
      const narrow = W < 640;
      const topY = narrow ? Math.max(my + r, this.hudBottom + r * 0.55) : my + r;
      this.pad = {
        r,
        pos: [
          { x: W / 2, y: topY },
          { x: W - mx - r, y: H / 2 },
          { x: W / 2, y: H - my - r },
          { x: mx + r, y: H / 2 },
        ],
      };
      // dégradé « projecteur » depuis chaque touche, une version par teinte
      const ctx = this.ctx, reach = Math.max(W, H) * 0.62;
      this._grad = {};
      for (const k of Object.keys(TINT)) {
        this._grad[k] = this.pad.pos.map((p) => {
          const g = ctx.createRadialGradient(p.x, p.y, r * 0.5, p.x, p.y, reach);
          g.addColorStop(0, 'rgba(' + TINT[k] + ',1)');
          g.addColorStop(1, 'rgba(' + TINT[k] + ',0)');
          return g;
        });
      }
      if (this.ext) this.ext.onResize();                    // jeu 2 : la grille se recalcule aussi (taille de l'écran, hauteur de l'interface)
    }

    /** zone (0 haut, 1 droite, 2 bas, 3 gauche) d'un point : deux diagonales, quatre parts de même surface */
    zoneAt(x, y) {
      const u = (x - this.W / 2) / (this.W / 2), v = (y - this.H / 2) / (this.H / 2);
      if (Math.abs(u) > Math.abs(v)) return u < 0 ? LEFT : RIGHT;
      return v < 0 ? UP : DOWN;
    }

    _wedge(ctx, z) {
      const W = this.W, H = this.H, cx = W / 2, cy = H / 2;
      ctx.beginPath();
      if (z === UP) { ctx.moveTo(0, 0); ctx.lineTo(W, 0); }
      else if (z === RIGHT) { ctx.moveTo(W, 0); ctx.lineTo(W, H); }
      else if (z === DOWN) { ctx.moveTo(W, H); ctx.lineTo(0, H); }
      else { ctx.moveTo(0, H); ctx.lineTo(0, 0); }
      ctx.lineTo(cx, cy);
      ctx.closePath();
    }

    /* ------------------------------------------------------------------
       Entrées : une touche = une zone (flèches de la télécommande, toucher ou clic)
       ------------------------------------------------------------------ */
    _bind() {
      const cv = this.canvas;
      cv.style.touchAction = 'none';
      cv.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const r = cv.getBoundingClientRect();
        this.press(this.zoneAt(e.clientX - r.left, e.clientY - r.top), 'pointer');
      });
      cv.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    /** un produit peut être tranché tant que son centre est à l'écran */
    _sliceable(it) {
      const m = it.r * 0.35;
      return it.x > -m && it.x < this.W + m && it.y > -m && it.y < this.H + m;
    }

    /** dans la zone ? les produits qui viennent d'en sortir comptent encore un instant, les oursins jamais */
    _inZone(it, z) {
      if (it.zone === z) return true;
      return it.kind !== 'hazard' && it.zPrev === z && this.real - it.zLeftAt <= GRACE;
    }

    /** appui sur la touche d'une zone ; renvoie vrai si quelque chose a été tranché */
    press(z, src) {
      if (!(z >= 0 && z <= 3) || this.paused || this.mode === 'attract') return false;
      const st = this.pads[z];
      st.press = 1;
      if (this.mode !== 'play') return false;               // décompte ou fin de partie : la touche s'illumine, c'est tout
      if (this.lockT > 0) { st.bad = 1; return false; }
      const hits = [];
      for (const it of this.items) if (!it.dead && this._sliceable(it) && this._inZone(it, z)) hits.push(it);
      if (!hits.length) { this._whiff(z); return false; }
      const dv = DIRV[z];
      hits.sort((a, b) => (b.x * dv[0] + b.y * dv[1]) - (a.x * dv[0] + a.y * dv[1]));   // dans le sens de la lame
      st.wedge = 1;
      sfx('swoosh', 170);
      let k = 0;
      for (const it of hits) { this._cut(it, z, k); k++; }
      this.items = this.items.filter((i) => !i.dead);
      return true;
    }

    /** chou blanc : la zone était vide */
    _whiff(z) {
      const st = this.pads[z];
      st.bad = 1;
      this.whiffs++;
      this.combo.n = 0;
      if (this.frenzyT > 0 || this.fxSafe) return;          // pendant le fest-noz (ou la pluie de crêpes), on a le droit de s'amuser
      this.lockT = this.level && this.level.whiffLock != null ? this.level.whiffLock : 0.28;
      sfx('miss');
    }

    /* ------------------------------------------------------------------
       Découpe
       ------------------------------------------------------------------ */
    _cut(it, z, idx) {
      it.dead = true;
      const p = it.p, R = this.R, k = R / 50;
      // la lame suit la flèche, avec un peu de fantaisie ; la coupe passe près du centre
      const ang = Math.atan2(DIRV[z][1], DIRV[z][0]) + U.rand(-0.55, 0.55);
      const tx = Math.cos(ang), ty = Math.sin(ang);
      const nx = -ty, ny = tx;
      const d = U.rand(-0.24, 0.24) * it.r;
      const cp = { x: it.x + nx * d, y: it.y + ny * d };

      if (p.kind === 'hazard') { this._hitHazard(it); return; }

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
        const a = Math.atan2(ny * side, nx * side) + U.rand(-0.95, 0.95);
        const sp = U.rand(150, 470) * k;
        this.parts.push({
          type: 'drop', x: cp.x, y: cp.y, vx: Math.cos(a) * sp + it.vx * 0.3, vy: Math.sin(a) * sp + it.vy * 0.3 - 90 * k,
          size: U.rand(3, 8) * k, color: p.juice, age: 0, life: U.rand(0.5, 1.0), gk: 0.85,
        });
      }
      this.parts.push({ type: 'slash', x: cp.x - tx * R * 1.25, y: cp.y - ty * R * 1.25, x2: cp.x + tx * R * 1.25, y2: cp.y + ty * R * 1.25, age: 0, life: 0.2, size: R * 0.17 });
      this.decals.push({ x: cp.x, y: cp.y, r: R * U.rand(0.95, 1.35), color: p.juice, age: 0, life: 2.9, v: (Math.random() * 3) | 0, rot: U.rand(0, TAU) });
      if (this.decals.length > 26) this.decals.shift();
      if (idx < 3) sfx('slice', p.snd);

      this.sliced++;
      if (this.mode === 'play') {
        // fest-noz ×2 ; en mode infini, la pluie de crêpes (×2) et la zone dorée (×2) se cumulent avec lui
        const hot = this.hotZone === z;
        const pts = p.pts * (this.frenzyT > 0 ? 2 : 1) * (this.fxDouble ? 2 : 1) * (hot ? 2 : 1);
        this._addScore(pts, cp.x, cp.y - R * 0.5, hot ? '#ff8ac6' : pts >= 3 ? '#ff9a1f' : pts >= 2 ? '#ffd23a' : '#ffffff');
        this._chain(cp.x, cp.y);
      }
      if (p.kind === 'power') this._power(p, cp);
      this._emit('onSlice', p, this.mode);
    }

    /** enchaînement : à partir de 3 produits tranchés coup sur coup, chaque nouveau produit rapporte un bonus */
    _chain(x, y) {
      const c = this.combo;
      c.n++; c.t = this.real; c.x = x; c.y = y;
      if (c.n < 3) return;
      if (c.n > this.bestCombo) this.bestCombo = c.n;
      this._text(x, y - this.R * 1.5, tr(c.n >= 5 ? 'slice.game.comboMega' : c.n === 4 ? 'slice.game.comboSuper' : 'slice.game.combo', { n: c.n }), '#6fe3ff', 38 + Math.min(c.n, 6) * 3);
      sfx('combo', c.n);
      if (c.n === 3) this._emit('onMood', 'wink', 900);
      this.shake = Math.max(this.shake, 0.14);
      if (c.n <= 7) this._addScore(c.n === 3 ? 3 : 1, x, y - this.R * 0.5, '#6fe3ff');     // bonus plafonné : 7 points au plus par enchaînement
    }

    _hitHazard(it) {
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
      this.combo.n = 0;
      if (this.mode === 'play') {
        this.hazardHits++;
        this._text(it.x, it.y - R, tr('slice.game.ouch'), '#ff6a5a', 40);
        this._emit('onSlice', it.p, this.mode);
        this._loseLife(it.x, it.y, 'hazard');
      }
    }

    _addScore(pts, x, y, color, silent) {
      if (this.mode !== 'play') return;
      this.score += pts;
      if (!silent) this._text(x, y, '+' + pts, color || '#fff', pts >= 3 ? 44 : 34);
      this._emit('onScore', this.score, this.level.target);
      if (this.score >= this.level.target) this._win();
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
        this._emit('onBanner', tr('slice.game.slowTitle'), tr('slice.game.slowSub'), 1300);
      } else {
        this.frenzyT = POWER_SECONDS;
        this.frenzyAcc = 0.1;
        this.lockT = 0;
        this._emit('onBanner', tr('slice.stage.fest'), tr('slice.game.festSub'), 1400);
      }
      this.specialCd = 16;
    }

    _miss(it) {
      if (this.frenzyT > 0 || this.fxSafe) return;
      this.missed++;
      const x = U.clamp(it.x, 40, this.W - 40), y = U.clamp(it.y, 70, this.H - 44);
      this.parts.push({ type: 'cross', x, y, age: 0, life: 1.0, size: 22 });
      sfx('miss');
      this._loseLife(x, y, 'miss');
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
      this._emit('onBanner', tr('slice.game.winTitle'), tr('slice.game.winSub', { tier: this.level.name.toLowerCase() }), 1500);
    }

    _lose() {
      if (this.mode !== 'play') return;
      this.mode = 'lost';
      this.endT = 1.5;
      this.queue.length = 0;
      this.result = { win: false, stars: 0 };
      if (this.dir) this.dir.stop();
      sfx('lose');
      this._emit('onMood', 'sad', 4000);
    }

    _finish() {
      this.endSent = true;
      const r = this.result || { win: false, stars: 0 };
      const out = {
        win: r.win, stars: r.stars, score: this.score, target: this.level.target, levelId: this.level.id,
        sliced: this.sliced, missed: this.missed, bestCombo: this.bestCombo, lives: this.lives, maxLives: this.level.lives,
        whiffs: this.whiffs, time: this.time,
      };
      if (this.dir) Object.assign(out, this.dir.summary());       // mode infini : étape atteinte, rang, durée
      this._emit('onEnd', out);
    }

    /* ------------------------------------------------------------------
       Lancers : les produits arrivent par les quatre côtés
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

    _pickEntry() {
      const w = (this.level && this.level.entries) || {};
      return U.weighted(ENTRIES.map((name) => ({ name, w: w[name] != null ? w[name] : 1 }))).name;
    }

    /** paramètres de lancer au hasard pour un côté d'entrée */
    _roll(entry) {
      const W = this.W, H = this.H;
      if (entry === 'up') return { entry, x: U.rand(0.24, 0.76) * W, xT: U.rand(0.2, 0.8) * W };
      if (entry === 'left' || entry === 'right') {
        const y = U.rand(0.46, 0.8) * H;
        const xA = (entry === 'left' ? U.rand(0.17, 0.33) : U.rand(0.67, 0.83)) * W;
        return { entry, y, apexY: Math.max(0.16 * H, y - U.rand(0.14, 0.32) * H), xA };
      }
      return { entry: 'down', x: U.rand(0.14, 0.86) * W, apexY: (Math.random() < 0.2 ? U.rand(0.52, 0.66) : U.rand(0.2, 0.5)) * H };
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
      if (pat === 'quad' && n < 3) pat = 'cross';
      const out = [];
      if (pat === 'fan') {
        const x0 = U.rand(0.25, 0.75) * W, apex0 = U.rand(0.2, 0.42) * H;
        for (let k = 0; k < n; k++) {
          const o = k - (n - 1) / 2;
          out.push({ entry: 'down', x: x0 + o * 0.02 * W, xT: x0 + o * 0.2 * W, apexY: apex0 + U.rand(-0.05, 0.05) * H, t: k * 0.03 });
        }
      } else if (pat === 'stream') {
        const base = this._roll(this._pickEntry());
        const dir = Math.random() < 0.5 ? -1 : 1;
        for (let k = 0; k < n; k++) {
          const q = Object.assign({}, base, { t: k * 0.3 });
          if (q.x != null) q.x = U.clamp(base.x + dir * k * 0.03 * W, 0.1 * W, 0.9 * W);
          if (q.xT != null) q.xT = q.x != null ? q.x + (base.xT - base.x) : base.xT;
          if (q.apexY != null) q.apexY += U.rand(-0.03, 0.03) * H;
          out.push(q);
        }
      } else if (pat === 'sides') {
        const first = Math.random() < 0.5 ? 0 : 1;
        for (let k = 0; k < n; k++) out.push(Object.assign(this._roll((k + first) % 2 ? 'right' : 'left'), { t: k * 0.27 }));
      } else if (pat === 'cross') {
        const pair = Math.random() < 0.5 ? ['left', 'right'] : ['up', 'down'];
        for (let k = 0; k < n; k++) out.push(Object.assign(this._roll(pair[k % 2]), { t: (k >> 1) * 0.34 + (k % 2) * 0.05 }));
      } else if (pat === 'quad') {
        const order = ['up', 'right', 'down', 'left'].sort(() => Math.random() - 0.5);
        for (let k = 0; k < n; k++) out.push(Object.assign(this._roll(order[k % 4]), { t: k * 0.2 }));
      } else {
        for (let k = 0; k < n; k++) out.push(Object.assign(this._roll(this._pickEntry()), { t: k * U.rand(0.08, 0.3) }));
      }
      out.forEach((q, k) => { q.id = ids[k]; this.queue.push(q); });
    }

    _launch(q) {
      const p = P.byId[q.id];
      if (!p) return;
      const W = this.W, H = this.H, R = this.R;
      const entry = q.entry || 'down';
      const gk = entry === 'up' ? 0.62 : 1;           // les produits « parachutés » du haut tombent plus doucement
      const g = this.g * gk;
      let x0, y0, vx, vy;
      if (entry === 'up') {
        x0 = U.clamp(q.x != null ? q.x : U.rand(0.24, 0.76) * W, R, W - R);
        y0 = -R * 1.5;
        vy = this.H * 0.05;
        const t = (-vy + Math.sqrt(vy * vy + 2 * g * (H + R - y0))) / g;     // durée de chute jusqu'en bas
        const xT = U.clamp(q.xT != null ? q.xT : x0 + U.rand(-0.2, 0.2) * W, 0.1 * W, 0.9 * W);
        vx = (xT - x0) / t;
      } else if (entry === 'left' || entry === 'right') {
        const left = entry === 'left';
        x0 = left ? -R * 1.5 : W + R * 1.5;
        y0 = q.y != null ? q.y : U.rand(0.46, 0.8) * H;
        const apexY = q.apexY != null ? q.apexY : y0 - U.rand(0.14, 0.32) * H;
        vy = -Math.sqrt(2 * g * Math.max(40, y0 - apexY));
        const tA = -vy / g;
        const xA = q.xA != null ? q.xA : (left ? U.rand(0.17, 0.33) : U.rand(0.67, 0.83)) * W;
        vx = (xA - x0) / tA;
      } else {
        x0 = U.clamp(q.x != null ? q.x : U.rand(0.14, 0.86) * W, R, W - R);
        const apexY = q.apexY != null ? q.apexY : U.rand(0.2, 0.52) * H;
        y0 = H + R * 1.5;
        vy = -Math.sqrt(2 * g * Math.max(60, y0 - apexY));
        const tA = -vy / g;
        let xT = q.xT != null ? q.xT : x0 + U.rand(-0.3, 0.3) * W;
        const lo = Math.max(0.09 * W, (x0 + 0.05 * W) / 2), hi = Math.min(0.91 * W, (x0 + 0.95 * W) / 2);
        if (lo < hi) xT = U.clamp(xT, lo, hi);
        vx = (xT - x0) / tA;
      }
      this.items.push({
        id: p.id, p, kind: p.kind, entry, gk, x: x0, y: y0, vx, vy,
        rot: U.rand(0, TAU), vrot: U.rand(1.0, 3.4) * U.sign(), r: R * p.hit, age: 0, dead: false, born: U.rand(0, 6),
        zone: this.zoneAt(x0, y0), zPrev: -1, zLeftAt: 0,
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
          this.frenzyAcc += 0.22;
          this._launch(Object.assign(this._roll(this._pickEntry()), { id: U.pick(lv.pool) }));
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
          this.queue.push({ t: k * 0.25, id, entry: 'down', apexY: U.rand(0.2, 0.5) * this.H });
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
        if (this.ext) this.ext.frame(dt);                 // jeu 2 (Galett'Breizh) : il met à jour et dessine sur ce même canevas
        else {
          if (!this.paused) this.update(dt);
          this.render();
        }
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
      if (this.lockT > 0) this.lockT = Math.max(0, this.lockT - rdt);
      this.fogLevel += ((this.fxFog ? 1 : 0) - this.fogLevel) * Math.min(1, rdt * 2.5);
      if (this.combo.n > 0 && this.real - this.combo.t > COMBO_GAP) this.combo.n = 0;

      if (this.slowT > 0) this.slowT -= rdt;
      if (this.frenzyT > 0) this.frenzyT -= rdt;

      if (this.mode === 'ready') {
        const before = this.countdown;
        this.countdown -= rdt;
        // les quatre touches s'allument une à une pendant le décompte : haut, droite, bas, gauche
        const stepA = Math.floor(before / 0.34), stepB = Math.floor(this.countdown / 0.34);
        if (stepA !== stepB && this.countdown > 0.2) this.pads[((stepB % 4) + 4) % 4].press = 0.7;
        if (this.countdown <= 0) {
          this.mode = 'play';
          this._emit('onBanner', tr('slice.game.go'), '', 700);
          sfx('go');
        }
      } else if (this.mode === 'play') {
        if (this.dir) this.dir.update(rdt);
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
      this._updatePads(rdt);
      for (const d of this.decals) { d.age += rdt; d.y += 6 * rdt; }
      this.decals = this.decals.filter((d) => d.age < d.life);
      for (const t of this.texts) { t.age += rdt; t.y += t.vy * rdt; }
      this.texts = this.texts.filter((t) => t.age < t.life);
    }

    _updateItems(dt) {
      const W = this.W, H = this.H, g = this.g;
      let out = false;
      for (const info of this.zoneInfo) { info.n = 0; info.haz = 0; }
      for (const it of this.items) {
        it.vy += g * it.gk * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        it.rot += it.vrot * dt;
        it.age += dt;
        const z = this.zoneAt(it.x, it.y);
        if (z !== it.zone) { it.zPrev = it.zone; it.zLeftAt = this.real; it.zone = z; }
        const gone = (it.vy > 0 && it.y - it.r > H) || (it.vx > 0 && it.x - it.r > W) || (it.vx < 0 && it.x + it.r < 0) || it.y < -H || it.age > 14;
        if (gone) {
          it.dead = true;
          out = true;
          if (this.mode === 'play' && it.kind === 'product') this._miss(it);
        } else if (this._sliceable(it)) {
          if (it.kind === 'hazard') this.zoneInfo[z].haz++; else this.zoneInfo[z].n++;
        }
      }
      if (out) this.items = this.items.filter((i) => !i.dead);
    }

    _updatePads(rdt) {
      const k = Math.min(1, rdt * 14);
      const active = (this.mode === 'play' || this.mode === 'ready') && !this.fxFog;        // dans la brume, les zones ne s'éclairent plus
      for (let z = 0; z < 4; z++) {
        const st = this.pads[z], info = this.zoneInfo[z];
        st.act += ((active && info.n > 0 ? 1 : 0) - st.act) * k;
        st.haz += ((active && info.haz > 0 ? 1 : 0) - st.haz) * k;
        st.press = Math.max(0, st.press - rdt * 4.2);
        st.bad = Math.max(0, st.bad - rdt * 3.2);
        st.wedge = Math.max(0, st.wedge - rdt * 5.5);
      }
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

    _text(x, y, str, color, size, life) {
      this.texts.push({ x: U.clamp(x, 40, this.W - 40), y: Math.max(60, y), vy: life > 1.5 ? -28 : -55, text: str, color, size, age: 0, life: life || 0.95 });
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
      if (this.fogLevel > 0.01) this._drawFog(ctx, W, H);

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

      if (this.mode !== 'attract') { this._drawZones(ctx, W, H); this._drawPads(ctx); }
      this._drawItems(ctx);
      this._drawHalves(ctx);
      this._drawParts(ctx);
      this._drawTexts(ctx);
      ctx.restore();

      this._drawOverlays(ctx, W, H);
      this._drawPower(ctx, W, H);
    }

    /** brume (événement du mode infini) : un voile clair et quelques bancs qui dérivent, derrière les produits */
    _drawFog(ctx, W, H) {
      const a = this.fogLevel, t = this.sceneT, sp = glowSprite('rgba(255,255,255,0.85)');
      ctx.fillStyle = 'rgba(222,233,248,' + 0.36 * a + ')';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) {
        const s = Math.max(W, H) * (0.55 + 0.12 * (i % 3));
        const x = ((t * (16 + i * 6) + i * W * 0.43) % (W + s)) - s * 0.5;
        const y = H * (0.18 + 0.17 * i) + Math.sin(t * 0.5 + i * 2.1) * H * 0.04;
        ctx.globalAlpha = 0.55 * a;
        ctx.drawImage(sp, x - s / 2, y - s * 0.3, s, s * 0.6);
      }
      ctx.globalAlpha = 1;
    }

    /** diagonales, projecteurs des zones occupées et éclair de la zone qui vient d'être tranchée */
    _drawZones(ctx, W, H) {
      const hint = this.level && this.level.hint != null ? this.level.hint : 1;
      for (let z = 0; z < 4; z++) {
        const st = this.pads[z];
        const gold = st.act * (1 - st.haz) * 0.4 * hint, red = st.haz * 0.38, white = st.wedge * 0.34;
        const hot = z === this.hotZone ? 0.4 + 0.12 * Math.sin(this.real * 6) : 0;           // zone dorée (rose, pour ne pas la confondre avec le projecteur doré)
        if (gold < 0.01 && red < 0.01 && white < 0.01 && hot < 0.01) continue;
        ctx.save();
        this._wedge(ctx, z);
        ctx.clip();
        if (hot >= 0.01) { ctx.globalAlpha = hot; ctx.fillStyle = this._grad.hot[z]; ctx.fillRect(0, 0, W, H); }
        if (gold >= 0.01) { ctx.globalAlpha = gold; ctx.fillStyle = this._grad.gold[z]; ctx.fillRect(0, 0, W, H); }
        if (red >= 0.01) { ctx.globalAlpha = red; ctx.fillStyle = this._grad.red[z]; ctx.fillRect(0, 0, W, H); }
        if (white >= 0.01) {
          ctx.globalAlpha = white;
          ctx.fillStyle = this._grad.white[z];
          ctx.fillRect(0, 0, W, H);
          // traits de vitesse dans le sens de la lame
          const dv = DIRV[z], f = 1 - st.wedge;
          const nx = -dv[1], ny = dv[0];
          const span = z % 2 ? H : W;
          ctx.globalAlpha = st.wedge;
          ctx.strokeStyle = '#fff';
          ctx.lineCap = 'round';
          ctx.lineWidth = Math.max(3, this.R * 0.1);
          for (let i = -3; i <= 3; i++) {
            const along = (0.12 + 0.28 * f + (i % 2 ? 0.07 : 0)) * (z % 2 ? W : H);
            const cx = W / 2 + dv[0] * along * 1.15 + nx * i * span * 0.075;
            const cy = H / 2 + dv[1] * along * 1.15 + ny * i * span * 0.075;
            const len = this.R * (1.6 + (3 - Math.abs(i)) * 0.35);
            ctx.beginPath();
            ctx.moveTo(cx - dv[0] * len * 0.5, cy - dv[1] * len * 0.5);
            ctx.lineTo(cx + dv[0] * len * 0.5, cy + dv[1] * len * 0.5);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      // les deux diagonales, en pointillés
      ctx.save();
      ctx.setLineDash([Math.max(8, this.R * 0.28), Math.max(10, this.R * 0.36)]);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(2.5, this.R * 0.07);
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(W, H);
      ctx.moveTo(W, 0); ctx.lineTo(0, H);
      ctx.stroke();
      ctx.restore();
    }

    _drawPads(ctx) {
      const r0 = this.pad.r;
      for (let z = 0; z < 4; z++) {
        const pos = this.pad.pos[z], st = this.pads[z];
        const locked = this.lockT > 0;
        const pulse = 0.5 + 0.5 * Math.sin(this.real * 8 + z);
        const r = r0 * (1 + 0.07 * st.act * pulse + 0.2 * st.press);
        ctx.save();
        ctx.translate(pos.x + (st.bad > 0 ? Math.sin(st.bad * 40) * st.bad * r0 * 0.14 : 0), pos.y);
        // halo de la zone occupée
        const halo = Math.max(st.act, st.haz);
        if (halo > 0.05) {
          ctx.globalAlpha = halo * (0.55 + 0.35 * pulse);
          ctx.strokeStyle = st.haz > 0.5 ? '#ff4a3d' : '#ffd23a';
          ctx.lineWidth = r0 * 0.2;
          D.circle(ctx, 0, 0, r * 1.38);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        // disque de la touche
        D.circle(ctx, 0, 0, r);
        let fill = '#fff4dc';
        if (locked || st.bad > 0.3) fill = '#c9d0de';
        else if (st.press > 0.45) fill = '#ffffff';
        else if (st.haz > 0.5) fill = '#ffc7bd';
        else if (st.act > 0.5) fill = '#ffd23a';
        ctx.globalAlpha = locked ? 0.78 : 1;
        D.fillStroke(ctx, fill, r0 * 0.15, INK);
        // petit liseré intérieur
        ctx.strokeStyle = 'rgba(20,38,75,0.28)';
        ctx.lineWidth = r0 * 0.05;
        D.circle(ctx, 0, 0, r * 0.76);
        ctx.stroke();
        // flèche
        ctx.rotate(Math.atan2(DIRV[z][1], DIRV[z][0]));
        const a = r * 0.5;
        ctx.beginPath();
        ctx.moveTo(a, 0);
        ctx.lineTo(-a * 0.15, -a * 0.95);
        ctx.lineTo(-a * 0.15, -a * 0.38);
        ctx.lineTo(-a * 0.95, -a * 0.38);
        ctx.lineTo(-a * 0.95, a * 0.38);
        ctx.lineTo(-a * 0.15, a * 0.38);
        ctx.lineTo(-a * 0.15, a * 0.95);
        ctx.closePath();
        D.fillStroke(ctx, locked || st.bad > 0.3 ? '#7b869d' : st.haz > 0.5 ? '#c4271c' : '#1d3f8a', r0 * 0.07, INK);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      if (this.hotZone >= 0) this._drawHotBadge(ctx, r0);
    }

    /** « ×2 » rose entre la touche de la zone dorée et le centre de l'écran */
    _drawHotBadge(ctx, r0) {
      const pos = this.pad.pos[this.hotZone], dx = this.W / 2 - pos.x, dy = this.H / 2 - pos.y, d = Math.hypot(dx, dy) || 1;
      const off = r0 * 2.15, pulse = 1 + 0.08 * Math.sin(this.real * 9), br = r0 * 0.74 * pulse;
      ctx.save();
      ctx.translate(pos.x + (dx / d) * off, pos.y + (dy / d) * off);
      ctx.globalAlpha = 0.5 + 0.3 * Math.sin(this.real * 6);
      ctx.strokeStyle = '#ff5ca8';
      ctx.lineWidth = r0 * 0.16;
      D.circle(ctx, 0, 0, br * 1.35);
      ctx.stroke();
      ctx.globalAlpha = 1;
      D.circle(ctx, 0, 0, br);
      D.fillStroke(ctx, '#ff5ca8', r0 * 0.1, INK);
      ctx.font = Math.round(br * 1.02) + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = br * 0.26;
      ctx.strokeStyle = INK;
      ctx.strokeText('×2', 0, br * 0.06);
      ctx.fillStyle = '#fff';
      ctx.fillText('×2', 0, br * 0.06);
      ctx.restore();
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
            ctx.strokeStyle = INK;
            ctx.lineWidth = p.size * (1 - f * 0.5) * 1.6;
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x2, p.y2); ctx.stroke();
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
        ctx.font = t.size * sc * (this.R / 50 > 1.3 ? 1.2 : 1) + 'px ' + FONT;
        ctx.lineWidth = t.size * 0.26;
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
        ctx.fillStyle = 'rgba(20,10,30,' + Math.min(0.45, (1.5 - this.endT) * 0.4) + ')';
        ctx.fillRect(0, 0, W, H);
      }
      if (this.flash > 0.01) {
        ctx.fillStyle = 'rgba(255,255,255,' + this.flash * 0.85 + ')';
        ctx.fillRect(0, 0, W, H);
      }
    }

    _drawPower(ctx, W) {
      const list = [];
      if (this.frenzyT > 0) list.push({ label: tr('slice.game.powerFest'), f: this.frenzyT / POWER_SECONDS, c1: '#ffe07a', c2: '#ff9a1f' });
      if (this.slowT > 0) list.push({ label: tr('slice.game.powerSlow'), f: this.slowT / POWER_SECONDS, c1: '#9ae8ff', c2: '#2aa7c9' });
      const ev = this.dir && this.dir.badge();                 // mode infini : l'événement en cours (pluie de crêpes, banc d'oursins…)
      if (ev) list.push(ev);
      if (!list.length) return;
      const k = Math.max(1, this.pad.r / 44);
      const w = Math.min(230 * k, W * 0.6), h = 38 * k;
      let y = this.pad.pos[0].y + this.pad.r + 14 * k;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const it of list) {
        const x = W / 2 - w / 2;
        D.roundRect(ctx, x, y, w, h, h / 2);
        D.fillStroke(ctx, D.lin(ctx, 0, y, 0, y + h, [[0, it.c1], [1, it.c2]]), 4 * k);
        ctx.save();
        D.roundRect(ctx, x + 3, y + 3, w - 6, h - 6, h / 2);
        ctx.clip();
        ctx.fillStyle = 'rgba(20,38,75,0.3)';
        ctx.fillRect(x + 3 + (w - 6) * it.f, y, w, h);
        ctx.restore();
        ctx.font = 22 * k + 'px ' + FONT;
        ctx.lineWidth = 5 * k; ctx.lineJoin = 'round';
        ctx.strokeStyle = INK; ctx.strokeText(it.label, W / 2, y + h / 2 + 1);
        ctx.fillStyle = '#fff'; ctx.fillText(it.label, W / 2, y + h / 2 + 1);
        y += h + 8 * k;
      }
    }

    /** état résumé pour les tests */
    debug() {
      return {
        mode: this.mode, score: this.score, lives: this.lives, items: this.items.length, halves: this.halves.length,
        sliced: this.sliced, missed: this.missed, whiffs: this.whiffs, W: this.W, H: this.H, R: this.R, timeScale: this.timeScale,
        slowT: this.slowT, frenzyT: this.frenzyT, paused: this.paused, lockT: this.lockT, combo: this.combo.n,
        zones: this.zoneInfo.map((z) => z.n + '/' + z.haz).join(' '),
        stage: this.dir ? this.dir.stage : 0, event: this.dir && this.dir.ev ? this.dir.ev.id : '', hotZone: this.hotZone, fog: +this.fogLevel.toFixed(2),
      };
    }
  }

  MG.SliceGame = SliceGame;
  SliceGame.UP = UP; SliceGame.RIGHT = RIGHT; SliceGame.DOWN = DOWN; SliceGame.LEFT = LEFT;
})();
