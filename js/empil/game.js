/* Empil'Breizh (jeu 3) — le moteur : des caisses de produits bretons tombent dans un puits de 10 colonnes ; on les range
   pour remplir des lignes entières, qui disparaissent. Quand le puits déborde, une coiffe s'envole et le puits est vidé.
   Commandes (télécommande Fire TV comme clavier) : ← → déplacent, ↓ descend vite, ↑ tourne, OK lâche la pièce d'un coup.
   Le moteur partage le canevas du jeu 1 (SliceGame.ext), comme celui du jeu 2 ; les règles pures sont dans levels.js. */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t, trn = MG.tn;                                   // les textes viennent de js/lang/<langue>/empil.js
  const E = MG.empil, T = E.art, U = MG.util, D = MG.draw, TAU = U.TAU, INK = D.INK;
  const { COLS, ROWS, HID, TYPES, CFG } = E;
  const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  const sfx = (name, a, b) => { const au = MG.audio; if (au && au[name]) au[name](a, b); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOf = (arr) => arr[(Math.random() * arr.length) | 0];
  const LABELS = ['', tr('empil.game.single'), tr('empil.game.double'), tr('empil.game.triple'), tr('empil.game.quad')];

  /* mise en page, en côtés de case : rails, planche, guirlande autour du puits, et les panneaux à côté */
  const RAIL = 0.5, BASE = 0.55, TOPPAD = 1.15;
  const WELL_W = COLS + 2 * RAIL, WELL_H = TOPPAD + ROWS + BASE;
  const LAYOUTS = [
    { id: 'wide', left: 4.5, right: 4.7, gap: 0.6, previews: 3, boxes: ['level', 'lines', 'combo'] },     // statistiques à gauche, « Suivante » à droite
    { id: 'mid', left: 0, right: 4.5, gap: 0.55, previews: 3, boxes: ['level', 'lines', 'combo'] },       // tout dans une colonne à droite
    { id: 'tight', left: 0, right: 3.5, gap: 0.45, previews: 2, boxes: ['level', 'lines'] },              // petit écran : colonne étroite
  ];
  const BOX_LABEL = { level: tr('empil.panel.level'), lines: tr('empil.panel.lines'), combo: tr('empil.panel.chain') };

  class EmpilGame {
    constructor(host, hooks) {
      this.host = host;
      this.hooks = hooks || {};
      this.mode = 'idle'; this.paused = false; this.endSent = false; this.endT = 0;
      this.lv = null; this.round = 1; this.endless = false; this.scene = 'cancale';
      this.board = new E.Board();
      this.ins = { t: 70, b: 8, l: 8, r: 8 };
      this.down = [false, false, false, false]; this.downAt = [0, 0, 0, 0]; this.order = [];
      this.hDir = 0; this.hT = 0; this.hN = 0; this.softBlock = false; this.irs = 0;
      this.t = 0; this.time = 0;
      this.c = 20; this.wx = 0; this.wy = 0; this.lmode = 'wide'; this.boxes = []; this.nextPanel = null; this.static = null;
      this.parts = []; this.texts = []; this.flashes = []; this.shake = 0; this.danger = 0; this._tickAt = -1;
      this.cur = null; this.queue = []; this.clearRows = null; this.clearT = 0; this.clearTotal = CFG.clearTime;
      this.score = 0; this.lines = 0; this.level = 1; this.startLevel = 1; this.lives = CFG.lives; this.maxLives = CFG.lives;
    }

    _emit(name, a, b, c, d) {
      const h = this.hooks[name];
      if (!h) return;
      try { h(a, b, c, d); } catch (err) { if (!this._hookWarned) { this._hookWarned = true; console.error('Erreur dans l’interface (' + name + ')', err); } }
    }

    /* ------------------------------------------------------------------
       Mise en place d'une manche
       ------------------------------------------------------------------ */
    /** round : 1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on refait le tour, plus vite ; opts : { endless, rand } */
    start(round, opts) {
      opts = opts || {};
      const lv = opts.endless ? E.endlessLevel() : E.round(round || 1);
      this.lv = lv; this.endless = !!lv.endless; this.round = lv.round || 0;
      this.scene = lv.scene;
      this.host.setScene(lv.scene);
      this.board.clear();
      this.bag = E.makeBag(opts.rand);
      this.queue = []; this._fill();
      this.cur = null;
      this.score = 0; this.lines = 0; this.level = lv.level; this.startLevel = lv.level;
      this.lives = this.maxLives = CFG.lives; this.lostThisLevel = 0;
      this.chain = 0; this.b2b = false; this.bestChain = 0; this.fours = 0; this.pieces = 0; this.softCells = 0; this.bonus = 0;
      this.t = 0; this.time = 0;
      this.clearRows = null; this.clearT = 0; this.pendingWin = false; this.waitT = 0;
      this.mode = 'ready'; this.readyT = 1.7; this.paused = false; this.endSent = false; this.endT = 0; this.dieT = 0;
      this.releaseKeys(); this.irs = 0; this.softBlock = false;
      this.parts.length = 0; this.texts.length = 0; this.flashes.length = 0; this.shake = 0; this.danger = 0;
      this.layout();
      this._emit('onScore', 0);
      this._emit('onLives', this.lives, this.maxLives, false);
      this._progress();
      this._emit('onBanner', this.endless ? tr('common.endless.name') : lv.name, this.endless ? tr('empil.game.endlessSub') : tr('empil.game.goalSub', { place: lv.place, goal: lv.goal }), 1300);
      this._emit('onMood', 'normal', 700);
      sfx('tick');
    }

    _fill() { while (this.queue.length < CFG.previews + 3) this.queue.push(this.bag()); }

    /** barre du HUD : lignes faites sur le but ; en mode infini, avancée vers le niveau suivant */
    _progress() {
      if (this.endless) this._emit('onProgress', this.lines % CFG.linesPerLevel, CFG.linesPerLevel, tr('empil.hud.level', { n: this.level }));
      else this._emit('onProgress', Math.min(this.lines, this.lv.goal), this.lv.goal, Math.min(this.lines, this.lv.goal) + '/' + this.lv.goal);
    }

    /* ------------------------------------------------------------------
       Dimensions : le puits et ses panneaux tiennent dans ce qui reste de l'écran sous l'interface
       ------------------------------------------------------------------ */
    layout() {
      const host = this.host;
      if (!this.lv) return;
      const W = host.W, H = host.H, dpr = host.dpr, ins = this.ins;
      const top = Math.max(ins.t, (host.hudBottom || 0) + 6);
      const aw = Math.max(60, W - ins.l - ins.r), ah = Math.max(60, H - top - ins.b);
      const widthOf = (m) => (m.left ? m.left + m.gap : 0) + WELL_W + m.gap + m.right;
      const fit = (m) => Math.floor(Math.min(ah / WELL_H, aw / widthOf(m)));
      // la disposition la plus riche qui ne rétrécit pas trop les caisses (au plus 10 % de moins que la plus sobre)
      const cTight = fit(LAYOUTS[2]);
      let m = LAYOUTS[2];
      for (const cand of LAYOUTS) if (fit(cand) >= cTight * 0.9) { m = cand; break; }
      const c = Math.max(8, Math.min(72, fit(m)));
      const totalW = widthOf(m) * c, totalH = WELL_H * c;
      const x0 = Math.round(ins.l + (aw - totalW) / 2), y0 = Math.round(top + (ah - totalH) / 2);
      this.c = c; this.lmode = m.id;
      this.wx = Math.round(x0 + ((m.left ? m.left + m.gap : 0) + RAIL) * c);
      this.wy = Math.round(y0 + TOPPAD * c);
      // « Suivante » : toujours à droite du puits ; les chiffres : à gauche (large) ou dessous (étroit)
      const rx = this.wx + (COLS + RAIL + m.gap) * c, rw = m.right * c;
      const slot = 2.5 * c, nph = Math.round(1.05 * c + m.previews * slot + 0.3 * c);
      this.nextPanel = { x: Math.round(rx), y: this.wy, w: Math.round(rw), h: nph, n: m.previews, slot };
      this.boxes = [];
      const bh = Math.round(2.05 * c), bgap = Math.round(0.4 * c);
      let bx, by, bw;
      if (m.left) { bx = x0; by = this.wy; bw = Math.round(m.left * c); }
      else { bx = Math.round(rx); by = this.wy + nph + bgap; bw = Math.round(rw); }
      m.boxes.forEach((k, i) => this.boxes.push({ key: k, label: BOX_LABEL[k], x: bx, y: by + i * (bh + bgap), w: bw, h: bh }));
      T.build(c, dpr);
      this._buildStatic();
    }
    onResize() { this.layout(); }
    setInsets(ins) { this.ins = Object.assign({ t: 70, b: 8, l: 8, r: 8 }, ins); this.layout(); }

    /** couche fixe : fond du puits, rails, planche, guirlande, panneaux (dessinée une fois par taille d'écran et par lieu) */
    _buildStatic() {
      const host = this.host, dpr = host.dpr, W = Math.ceil(host.W * dpr), H = Math.ceil(host.H * dpr);
      let cv = this.static;
      if (!cv || cv.width !== W || cv.height !== H) { cv = this.static = document.createElement('canvas'); cv.width = W; cv.height = H; }
      const ctx = cv.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const c = this.c, np = this.nextPanel;
      T.drawWell(ctx, this.wx, this.wy, c, this.scene);
      T.drawPanel(ctx, np.x, np.y, np.w, np.h, c, tr('empil.panel.next'));
      this.boxes.forEach((b) => T.drawStatBox(ctx, b.x, b.y, b.w, b.h, c, b.label));
    }

    /* ------------------------------------------------------------------
       Entrées : quatre flèches (tenues) et la touche d'action (OK / Entrée / espace)
       ------------------------------------------------------------------ */
    /** repeat : vrai si c'est une répétition automatique du clavier ; faux si c'est un vrai nouvel appui (même quand le relâchement précédent s'est perdu) */
    setKey(dir, down, repeat) {
      if (down) {
        const wasDown = this.down[dir];
        const fresh = repeat === false || !wasDown;
        if (!wasDown || fresh) { this.down[dir] = true; this.downAt[dir] = this.t; }
        const i = this.order.indexOf(dir);
        if (i >= 0) this.order.splice(i, 1);
        this.order.push(dir);
        if (!fresh) return;
        if (this.mode !== 'play' || this.paused) { if (dir === UP && this.mode === 'play') this.irs = this.t; return; }
        if (!this.cur) { if (dir === UP) this.irs = this.t; if (dir === LEFT || dir === RIGHT) this.hDir = 0; return; }
        if (dir === UP) this.rotate(1);
        else if (dir === DOWN) { this.softBlock = false; this._softStep(); }
        else { this.hDir = 0; this._pollH(); }
      } else {
        this.down[dir] = false;
        const i = this.order.indexOf(dir);
        if (i >= 0) this.order.splice(i, 1);
        if (dir === DOWN) this.softBlock = false;
        if (dir === LEFT || dir === RIGHT) this._pollH();
      }
    }
    releaseKeys() { this.down = [false, false, false, false]; this.order.length = 0; this.hDir = 0; }
    /** −1, 0 ou +1 : la dernière flèche gauche/droite enfoncée qui l'est encore */
    _hdir() {
      for (let i = this.order.length - 1; i >= 0; i--) {
        const d = this.order[i];
        if ((d === LEFT || d === RIGHT) && this.down[d]) return d === LEFT ? -1 : 1;
      }
      return 0;
    }
    /** adopte la direction tenue : un pas tout de suite, puis la répétition (DAS puis ARR) ; une touche tenue depuis longtemps répète sans attendre */
    _pollH() {
      if (!this.cur || this.mode !== 'play') return;
      const want = this._hdir();
      if (want === 0) { this.hDir = 0; return; }
      if (want === this.hDir) return;
      const since = Math.max(0, this.t - this.downAt[want < 0 ? LEFT : RIGHT]);
      this.hDir = want;
      this.hT = Math.min(since, CFG.das);
      this.hN = since >= CFG.das ? 1 : 0;
      this._move(want);
    }
    _repeatH(dt) {
      if (!this.hDir) return;
      this.hT += dt;
      let guard = 0;
      while (this.hT >= CFG.das + this.hN * CFG.arr && guard++ < 14) { this.hN++; this._move(this.hDir); }
    }
    _soft() { return this.down[DOWN] && !this.softBlock; }

    /** la touche d'action : lâcher la pièce d'un coup */
    pepper() { return this.hardDrop(); }
    action() { return this.hardDrop(); }

    _canAct() { return !!this.cur && this.mode === 'play' && !this.paused && this.clearT <= 0; }

    _tick() {
      if (this.t - this._tickAt < 0.045) return;
      this._tickAt = this.t;
      sfx('tmove');
    }

    /** dx = −1 (gauche) ou +1 (droite) */
    _move(dx) {
      if (!this._canAct()) return false;
      const p = this.cur;
      if (!this.board.fits(p.type, p.rot, p.x + dx, p.y)) return false;
      p.x += dx;
      this._afterMove();
      this._tick();
      return true;
    }
    /** une rangée de plus vers le bas, à la main (+1 point) */
    _softStep() {
      if (!this._canAct()) return false;
      const p = this.cur;
      if (!this.board.fits(p.type, p.rot, p.x, p.y + 1)) return false;
      p.y++; this.fallAcc = 0; this.score++; this.softCells++;
      this._afterMove();
      this._emit('onScore', this.score);
      return true;
    }
    /** dir = +1 : quart de tour dans le sens des aiguilles d'une montre ; −1 : dans l'autre sens. Les rebonds contre les murs sont ceux du système standard. */
    rotate(dir, quiet) {
      if (!this._canAct()) return false;
      const p = this.cur;
      if (p.type === 'O') return false;
      const from = p.rot, to = (from + dir + 4) % 4, list = E.kicks(p.type, from, to);
      for (let i = 0; i < list.length; i++) {
        const nx = p.x + list[i][0], ny = p.y - list[i][1];          // dans le tableau, y monte ; à l'écran, y descend
        if (!this.board.fits(p.type, to, nx, ny)) continue;
        p.x = nx; p.y = ny; p.rot = to;
        this._afterMove();
        if (!quiet) sfx('trot');
        return true;
      }
      return false;
    }
    /** la pièce est-elle posée ? Le délai de blocage repart après un déplacement (15 fois au plus par rangée atteinte) */
    _afterMove() {
      const p = this.cur, grounded = !this.board.fits(p.type, p.rot, p.x, p.y + 1);
      if (p.y > this.lowest) { this.lowest = p.y; this.lockResets = 0; }
      if (grounded) { if (this.lockT > 0 && this.lockResets < CFG.lockResets) { this.lockT = 0; this.lockResets++; } }
      else this.lockT = 0;
    }
    hardDrop() {
      if (!this._canAct()) return false;
      const p = this.cur, y1 = this.board.dropY(p.type, p.rot, p.x, p.y), d = y1 - p.y;
      if (d > 0) { this._trail(p, y1); this.score += 2 * d; this._emit('onScore', this.score); }
      p.y = y1;
      this.shake = Math.max(this.shake, 0.14 + Math.min(0.2, d * 0.012));
      this._lock(true);
      return true;
    }

    pause() { if (this.mode === 'play' || this.mode === 'ready' || this.mode === 'dying') this.paused = true; this.releaseKeys(); }
    resume() { this.paused = false; this.host._last = 0; this.releaseKeys(); }

    /* ------------------------------------------------------------------
       Mise à jour
       ------------------------------------------------------------------ */
    frame(dt) {
      if (!this.lv) return;
      if (!this.paused) this.update(dt);
      this.render(this.host.ctx);
    }

    update(dt) {
      if (!this.lv) return;
      this.t += dt;
      this.shake = Math.max(0, this.shake - dt * 2.4);
      this._updateFx(dt);
      this.danger += ((this.board.height() >= ROWS - 5 && this.mode === 'play' ? 1 : 0) - this.danger) * Math.min(1, dt * 5);
      if (this.mode === 'ready') {
        this.readyT -= dt;
        if (this.readyT <= 0) { this.mode = 'play'; this.waitT = 0; this._emit('onBanner', tr('common.go'), '', 700); sfx('go'); }
      } else if (this.mode === 'play') {
        this._updatePlay(dt);
      } else if (this.mode === 'dying') {
        this.dieT -= dt;
        if (this.dieT <= 0) this._afterDeath();
      } else if ((this.mode === 'won' || this.mode === 'lost') && !this.endSent) {
        this.endT -= dt;
        if (this.endT <= 0) this._finish();
      }
    }

    _updatePlay(dt) {
      this.time += dt;
      if (this.clearT > 0) {
        this.clearT -= dt;
        if (this.clearT <= 0) this._finishClear();
        return;
      }
      if (!this.cur) {
        this.waitT -= dt;
        if (this.waitT <= 0) this._spawn();
        return;
      }
      this._pollH();
      this._repeatH(dt);
      if (this.cur && this.mode === 'play') this._updateFall(dt);
    }

    /** la pièce suivante apparaît en haut, au milieu ; si elle ne tient pas, le puits déborde */
    _spawn() {
      const type = this.queue.shift();
      this._fill();
      const p = { type, rot: 0, x: 3, y: -1 };
      this.pieces++;
      this.hDir = 0; this.fallAcc = 0; this.lockT = 0; this.lockResets = 0;
      this.softBlock = this.down[DOWN];                    // la flèche du bas tenue pour la pièce d'avant ne s'applique pas à la nouvelle
      if (!this.board.fits(type, 0, p.x, p.y)) { this.cur = p; this.lowest = p.y; this._topOut(); return; }
      if (this.board.fits(type, 0, p.x, p.y + 1)) p.y++;
      this.cur = p; this.lowest = p.y;
      if (this.irs && this.t - this.irs < 0.3) { this.irs = 0; this.rotate(1, true); }       // « haut » pressé juste avant l'apparition
      this._pollH();
    }

    /** chute libre (ou accélérée), puis blocage une fois posée */
    _updateFall(dt) {
      const p = this.cur, b = this.board;
      const g = E.gravity(this.level), soft = this._soft();
      const interval = soft ? Math.min(g, CFG.soft) : g;
      if (b.fits(p.type, p.rot, p.x, p.y + 1)) {
        this.fallAcc += dt;
        let n = 0;
        while (this.fallAcc >= interval && n < 40 && b.fits(p.type, p.rot, p.x, p.y + 1)) {
          p.y++; this.fallAcc -= interval; n++;
          if (soft) { this.score++; this.softCells++; }
          if (p.y > this.lowest) { this.lowest = p.y; this.lockResets = 0; }
        }
        if (n && soft) this._emit('onScore', this.score);
        if (!b.fits(p.type, p.rot, p.x, p.y + 1)) this.fallAcc = 0;
      } else {
        this.fallAcc = 0;
        this.lockT += dt;
        if (this.lockT >= CFG.lockDelay) this._lock(false);
      }
    }

    /** la pièce se fige dans le puits */
    _lock(hard) {
      const p = this.cur, b = this.board;
      this.cur = null; this.lockT = 0; this.hDir = 0;
      const above = b.lock(p.type, p.rot, p.x, p.y);
      this._lockFx(p);
      sfx(hard ? 'tdrop' : 'tlock');
      if (above >= 4) { this._topOut(); return; }                 // posée tout entière au-dessus du puits : il déborde
      const rows = b.fullRows();
      if (rows.length) this._startClear(rows);
      else { this.chain = 0; this.waitT = CFG.spawnDelay; }
    }

    /** une ou plusieurs lignes pleines : points, niveau, animation ; la victoire attend la fin de l'animation */
    _startClear(rows) {
      const n = rows.length, lv = this.lv;
      const b2b = this.b2b && n === 4;
      const pts = E.scoreClear(n, this.level, this.chain, b2b);
      this.score += pts;
      this.lines += n;
      this.b2b = n === 4;
      this.chain++;
      this.bestChain = Math.max(this.bestChain, this.chain);
      if (n === 4) this.fours++;
      this.clearRows = rows.slice(); this.clearT = this.clearTotal = CFG.clearTime;
      const mid = (rows[0] + rows[n - 1]) / 2 + 0.5;
      this._text(COLS / 2, mid - 0.2, LABELS[n] + (b2b ? tr('empil.game.b2b') : ''), n === 4 ? '#ffd34d' : '#ffffff', n === 4 ? 1.15 : 0.95, 1.25);
      this._text(COLS / 2, mid + 0.95, '+' + pts, '#ffd34d', 0.8, 1.1);
      if (this.chain >= 2) this._text(COLS / 2, mid + 1.8, tr('empil.game.chain', { n: this.chain }), '#8fe9f5', 0.7, 1.1);
      this._burstRows(rows);
      this.shake = Math.max(this.shake, n === 4 ? 0.6 : n === 3 ? 0.34 : 0.14);
      sfx('tclear', n);
      if (n >= 3) this._emit('onMood', 'wow', 900);
      this._emit('onScore', this.score);
      const newLevel = this.startLevel + Math.floor(this.lines / CFG.linesPerLevel);
      if (newLevel > this.level) { this.level = newLevel; this._levelUp(); }
      this._progress();
      if (!this.endless && this.lines >= lv.goal) this.pendingWin = true;
    }
    _finishClear() {
      this.board.removeRows(this.clearRows);
      this.clearRows = null; this.clearT = 0;
      if (this.pendingWin) { this._win(); return; }
      this.waitT = CFG.spawnDelay;
    }
    _levelUp() {
      this._text(COLS / 2, 5.5, tr('empil.game.levelUp', { n: this.level }), '#8fe9f5', 1.1, 1.6);
      sfx('tlevel');
      if (this.endless) this._zoneChange();
    }
    /** mode infini : tous les trois niveaux, un autre lieu (nouveau décor, nouvelle coiffe, nouveaux airs) */
    _zoneChange() {
      const p = E.places[E.zoneOf(this.level)];
      if (p.scene === this.scene) return;
      this.scene = p.scene;
      this.host.setScene(p.scene);
      this._buildStatic();
      this._emit('onTier', p.tier, p.scene, this.level);
      this._emit('onBanner', p.place, tr('empil.game.level', { n: this.level }), 1300);
    }

    /* ---------- débordement : une coiffe s'envole ---------- */
    _topOut() {
      if (this.mode !== 'play') return;
      this.mode = 'dying'; this.dieT = 1.5; this.clearT = 0; this.clearRows = null; this.pendingWin = false;
      this.lives--; this.lostThisLevel++;
      this.releaseKeys(); this.shake = 0.75; this.irs = 0;
      this._emit('onLives', this.lives, this.maxLives, true);
      this._emit('onMood', 'ouch', 1400);
      sfx('hurt');
      this._emit('onBanner', tr(this.lives > 0 ? 'empil.game.overflow' : 'result.lose'), tr(this.lives > 0 ? 'empil.game.overflowSub' : 'empil.game.lostSub'), 1400);
    }
    _afterDeath() {
      if (this.lives <= 0) { this.mode = 'lost'; this.endT = 0.9; this.cur = null; sfx('lose'); return; }
      this._sweep();
      this.board.clear(); this.cur = null; this.chain = 0; this.b2b = false; this.waitT = 0.5; this.mode = 'play';
      this._emit('onBanner', tr('common.retry'), trn('empil.game.hatsLeft', this.lives), 900);
      this._emit('onMood', 'normal', 600);
    }
    _win() {
      this.mode = 'won'; this.endT = 2.4; this.cur = null; this.releaseKeys();
      this.bonus = 500 * this.lives;
      this.score += this.bonus;
      this._emit('onScore', this.score);
      this._emit('onBanner', tr('result.win'), tr('empil.game.winSub'), 2200);
      this._emit('onMood', 'wow', 2400);
      for (let i = 0; i < 6; i++) this._confetti(rand(1, COLS - 1), rand(4, ROWS - 4));
      sfx('win');
    }
    _finish() {
      if (this.endSent) return;
      this.endSent = true;
      const lv = this.lv, win = this.mode === 'won';
      const stars = !win ? 0 : this.lostThisLevel === 0 ? 3 : this.lostThisLevel === 1 ? 2 : 1;
      const zone = E.places[this.endless ? E.zoneOf(this.level) : lv.idx];
      this._emit('onEnd', {
        empil: true, endless: this.endless, win, stars, round: this.round, levelId: lv.id, name: lv.name, place: this.endless ? zone.place : lv.place,
        tier: zone.tier, scene: this.scene, score: this.score, lines: this.lines, level: this.level, goal: lv.goal, startLevel: this.startLevel,
        lostThisLevel: this.lostThisLevel, livesLeft: this.lives, pieces: this.pieces, seconds: Math.round(this.time), bestChain: this.bestChain, fours: this.fours, bonus: this.bonus,
      });
    }

    /* ------------------------------------------------------------------
       Effets
       ------------------------------------------------------------------ */
    _updateFx(dt) {
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.age += dt;
        if (p.age >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        p.vy += (p.g || 0) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.vr) p.rot += p.vr * dt;
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.age += dt; t.y -= 0.7 * dt;
        if (t.age >= t.life) this.texts.splice(i, 1);
      }
      for (let i = this.flashes.length - 1; i >= 0; i--) { const f = this.flashes[i]; f.age += dt; if (f.age >= f.life) this.flashes.splice(i, 1); }
    }
    _text(x, y, text, color, k, life) {
      this.texts.push({ x, y, text, color: color || '#fff', k: k || 1, age: 0, life: life || 1.1 });
      if (this.texts.length > 8) this.texts.shift();
    }
    /** la pièce vient de se poser : un éclair blanc sur ses caisses, un peu de poussière dessous */
    _lockFx(p) {
      const cells = E.CELLS[p.type][p.rot], mine = (x, y) => cells.some((q) => p.x + q[0] === x && p.y + q[1] === y);
      cells.forEach((q) => {
        const x = p.x + q[0], y = p.y + q[1];
        this.flashes.push({ x, y, type: p.type, age: 0, life: 0.2 });
        if (!mine(x, y + 1) && !this.board.free(x, y + 1)) for (let i = 0; i < 2; i++) this.parts.push({ kind: 'dot', x: x + rand(0.2, 0.8), y: y + 1, vx: rand(-1.2, 1.2), vy: rand(-1.8, -0.4), g: 9, life: rand(0.25, 0.4), age: 0, size: rand(0.06, 0.1), color: 'rgba(255,248,232,.9)' });
      });
    }
    /** pièce lâchée : des traînées blanches le long de sa chute */
    _trail(p, y1) {
      E.CELLS[p.type][p.rot].forEach((q) => {
        if (Math.random() < 0.6) this.parts.push({ kind: 'streak', x: p.x + q[0] + 0.5, y: p.y + q[1] + 0.5, y2: y1 + q[1] + 0.5, vx: 0, vy: 0, life: 0.22, age: 0, size: 0.34, color: T.COLORS[p.type].light });
      });
    }
    /** les lignes qui disparaissent : des éclats de la couleur de chaque caisse */
    _burstRows(rows) {
      rows.forEach((y) => {
        for (let x = 0; x < COLS; x++) {
          const v = this.board.get(x, y), col = v ? T.COLORS[TYPES[v - 1]] : T.COLORS.O;
          const n = rows.length === 4 ? 3 : 2;
          for (let i = 0; i < n; i++) {
            const a = rand(0, TAU), s = rand(2, 6 + rows.length);
            this.parts.push({ kind: i % 3 === 2 ? 'star' : 'chip', x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3, g: 14, life: rand(0.5, 1.0), age: 0, size: rand(0.18, 0.34), rot: rand(0, TAU), vr: rand(-8, 8), color: i % 2 ? col.light : col.base, delay: 0.14 });
          }
        }
      });
    }
    /** le puits vidé après un débordement : toutes les caisses s'envolent */
    _sweep() {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const v = this.board.get(x, y);
        if (!v || Math.random() < 0.35) continue;
        const col = T.COLORS[TYPES[v - 1]];
        this.parts.push({ kind: 'chip', x: x + 0.5, y: y + 0.5, vx: rand(-4, 4), vy: rand(-9, -2), g: 16, life: rand(0.7, 1.3), age: 0, size: rand(0.22, 0.4), rot: rand(0, TAU), vr: rand(-9, 9), color: col.base });
      }
    }
    _confetti(x, y) {
      for (let i = 0; i < 14; i++) {
        const a = rand(0, TAU), s = rand(2, 7);
        this.parts.push({ kind: i % 3 ? 'chip' : 'star', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3, g: 10, life: rand(0.8, 1.5), age: 0, size: rand(0.2, 0.34), rot: rand(0, TAU), vr: rand(-7, 7), color: pickOf(['#ffd34d', '#fff4a8', '#ffffff', '#ff8a5e', '#8fe9f5', '#a8f09a']) });
      }
    }

    /* ------------------------------------------------------------------
       Dessin
       ------------------------------------------------------------------ */
    render(ctx) {
      const host = this.host, lv = this.lv;
      if (!lv) return;
      const W = host.W, H = host.H, dpr = host.dpr, c = this.c;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      if (this.shake > 0.01) { const s = this.shake * this.shake * c * 0.7; ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }
      if (host.scene) host.scene.draw(ctx, this.t); else { ctx.fillStyle = '#9fb6d8'; ctx.fillRect(0, 0, W, H); }
      ctx.fillStyle = (T.THEMES[this.scene] || T.THEMES.cancale).veil; ctx.fillRect(0, 0, W, H);
      if (this.static) ctx.drawImage(this.static, 0, 0, W, H);
      this._drawBoard(ctx);
      this._drawFx(ctx);
      this._drawPanels(ctx);
      ctx.restore();
    }

    _drawBoard(ctx) {
      const S = T.sprites, c = this.c, wx = this.wx, wy = this.wy, b = this.board;
      if (!S) return;
      ctx.save();
      ctx.beginPath(); ctx.rect(wx, wy - c * 0.02, COLS * c, ROWS * c + c * 0.02); ctx.clip();
      const clearing = this.clearRows;
      for (let y = 0; y < ROWS; y++) {
        if (clearing && clearing.indexOf(y) >= 0) continue;
        const row = b.g[y + HID];
        for (let x = 0; x < COLS; x++) { const v = row[x]; if (v) ctx.drawImage(S.block[TYPES[v - 1]], wx + x * c, wy + y * c, c, c); }
      }
      if (clearing) this._drawClearing(ctx);
      const p = this.cur;
      if (p) {
        const cells = E.CELLS[p.type][p.rot];
        if (this.mode === 'play' || this.mode === 'ready') {
          const gy = b.dropY(p.type, p.rot, p.x, p.y);
          if (gy > p.y) for (let i = 0; i < 4; i++) { const y = gy + cells[i][1]; if (y >= 0) ctx.drawImage(S.ghost[p.type], wx + (p.x + cells[i][0]) * c, wy + y * c, c, c); }
        }
        const spr = this.mode === 'dying' && Math.floor(this.t * 10) % 2 ? S.flash[p.type] : S.block[p.type];
        for (let i = 0; i < 4; i++) { const y = p.y + cells[i][1]; if (y >= 0) ctx.drawImage(spr, wx + (p.x + cells[i][0]) * c, wy + y * c, c, c); }
      }
      // éclair de la pose
      for (const f of this.flashes) {
        if (f.y < 0) continue;
        ctx.globalAlpha = 1 - f.age / f.life;
        ctx.drawImage(S.flash[f.type], wx + f.x * c, wy + f.y * c, c, c);
      }
      ctx.globalAlpha = 1;
      // le puits qui déborde : un voile rouge qui bat
      if (this.danger > 0.02 || this.mode === 'dying') {
        const a = this.mode === 'dying' ? 0.28 + 0.12 * Math.sin(this.t * 22) : this.danger * (0.07 + 0.07 * Math.sin(this.t * 6));
        ctx.fillStyle = 'rgba(255,50,30,' + a.toFixed(3) + ')'; ctx.fillRect(wx, wy, COLS * c, ROWS * c);
      }
      ctx.restore();
    }
    /** les lignes qui disparaissent : clignotent en blanc, puis s'aplatissent */
    _drawClearing(ctx) {
      const S = T.sprites, c = this.c, wx = this.wx, wy = this.wy, k = 1 - this.clearT / this.clearTotal;
      this.clearRows.forEach((y) => {
        const cy = wy + (y + 0.5) * c;
        ctx.save();
        if (k >= 0.4) { const f = (k - 0.4) / 0.6, s = 1 - f * f; ctx.translate(0, cy); ctx.scale(1 + 0.08 * f, Math.max(0.02, s)); ctx.translate(0, -cy); ctx.globalAlpha = Math.max(0, 1 - f * 0.6); }
        for (let x = 0; x < COLS; x++) {
          const v = this.board.get(x, y);
          if (!v) continue;
          const t = TYPES[v - 1], spr = k < 0.4 && Math.floor(k * 22) % 2 === 0 ? S.flash[t] : S.block[t];
          ctx.drawImage(spr, wx + x * c, wy + y * c, c, c);
        }
        ctx.restore();
        // un éclat blanc qui traverse la ligne
        if (k < 0.55) { const px = wx + (k / 0.55) * COLS * c; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(px - c * 0.5, wy + y * c, c, c); }
      });
    }

    _drawFx(ctx) {
      const c = this.c, wx = this.wx, wy = this.wy;
      for (const p of this.parts) {
        if (p.delay && p.age < p.delay) continue;
        const k = p.age / p.life, x = wx + p.x * c, y = wy + p.y * c, sz = p.size * c;
        if (p.kind === 'chip') { ctx.globalAlpha = 1 - k * k; T.drawChip(ctx, x, y, sz, p.rot, p.color); ctx.globalAlpha = 1; }
        else if (p.kind === 'star') { ctx.globalAlpha = 1 - k * k; D.star(ctx, x, y, sz * 0.9, sz * 0.4, 5, p.rot); ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = Math.max(1, c * 0.04); ctx.strokeStyle = INK; ctx.stroke(); ctx.globalAlpha = 1; }
        else if (p.kind === 'streak') {
          ctx.globalAlpha = 0.5 * (1 - k);
          const y2 = wy + p.y2 * c;
          ctx.fillStyle = p.color; ctx.fillRect(x - sz * 0.5 * (1 - k), y, sz * (1 - k), y2 - y);
          ctx.globalAlpha = 1;
        } else { ctx.globalAlpha = 1 - k * k; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, sz, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
      }
      for (const t of this.texts) {
        const k = t.age / t.life, a = k < 0.12 ? k / 0.12 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
        const pop = k < 0.12 ? 0.7 + 0.3 * (k / 0.12) : 1;
        ctx.globalAlpha = Math.max(0, a);
        T.text(ctx, t.text, wx + t.x * c, wy + t.y * c, c * 0.95 * t.k * pop, t.color, 'center');
        ctx.globalAlpha = 1;
      }
    }

    /** « Suivante » (les prochaines caisses) et les chiffres : redessinés à chaque image sur les panneaux fixes */
    _drawPanels(ctx) {
      const S = T.sprites, c = this.c, np = this.nextPanel;
      if (!S || !np) return;
      for (let i = 0; i < np.n; i++) {
        const type = this.queue[i];
        if (!type) continue;
        const tight = this.lmode === 'tight';
        const s = (i === 0 ? (tight ? 0.68 : 0.8) : (tight ? 0.54 : 0.62)) * c, bd = T.bounds(type, 0);
        const cx = np.x + np.w / 2, cy = np.y + 1.05 * c + 0.15 * c + (i + 0.5) * np.slot;
        const ox = cx - (bd.x0 + bd.w / 2) * s, oy = cy - (bd.y0 + bd.h / 2) * s;
        if (i === 0) { ctx.fillStyle = 'rgba(36,87,179,.1)'; D.roundRect(ctx, np.x + c * 0.3, cy - np.slot * 0.46, np.w - c * 0.6, np.slot * 0.92, c * 0.3); ctx.fill(); }
        E.CELLS[type][0].forEach((q) => ctx.drawImage(S.block[type], ox + q[0] * s, oy + q[1] * s, s, s));
      }
      for (const b of this.boxes) {
        let v, col = '#2457b3';
        if (b.key === 'level') v = String(this.level);
        else if (b.key === 'lines') v = this.endless ? String(this.lines) : Math.min(this.lines, this.lv.goal) + '/' + this.lv.goal;
        else { v = this.chain >= 2 ? '×' + this.chain : '–'; if (this.chain >= 2) col = '#e23b2e'; }
        const size = Math.min(b.h * 0.5, (b.w * 0.82) / Math.max(2.2, v.length * 0.62));
        T.text(ctx, v, b.x + b.w / 2, b.y + b.h * 0.67, size, col, 'center', true);
      }
    }

    /** état résumé (tests) */
    snapshot() {
      const p = this.cur;
      return {
        mode: this.mode, round: this.round, score: this.score, lines: this.lines, level: this.level, lives: this.lives, goal: this.lv ? this.lv.goal : 0,
        piece: p && { type: p.type, rot: p.rot, x: p.x, y: p.y }, next: this.queue.slice(0, CFG.previews), rows: this.board.toRows(),
        chain: this.chain, b2b: this.b2b, pieces: this.pieces, clearing: this.clearT > 0, layout: this.lmode, c: this.c,
      };
    }
  }

  MG.EmpilGame = EmpilGame;
})();
