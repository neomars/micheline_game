/* Fusion'Breizh (jeu 4) — le moteur : des tuiles de produits bretons glissent sur un plateau ; deux tuiles identiques qui se touchent fusionnent en une plus
   précieuse, des pommes jusqu'au Mont-Saint-Michel (le célèbre 4096). Les trois coiffes sont des annulations : OK (ou le bouton) reprend le dernier coup,
   et quand le plateau se bloque une coiffe s'envole en le débloquant ; sans coiffe, c'est perdu.
   Commandes (télécommande Fire TV comme clavier) : ← ↑ → ↓ font glisser les tuiles, OK annule le dernier coup. Au doigt ou à la souris : on balaie le plateau.
   Le moteur partage le canevas du jeu 1 (SliceGame.ext), comme ceux des jeux 2 et 3 ; les règles pures sont dans levels.js. */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t;                                   // les textes viennent de js/lang/<langue>/fusion.js
  const F = MG.fusion, T = F.art, U = MG.util, D = MG.draw, TAU = U.TAU, INK = D.INK;
  const { UP, RIGHT, DOWN, LEFT, CFG, MAXE } = F;
  const sfx = (name, a, b) => { const au = MG.audio; if (au && au[name]) au[name](a, b); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOf = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
  const easeOut = (k) => 1 - Math.pow(1 - clamp01(k), 3);
  const easeBack = (k) => { k = clamp01(k); const c1 = 2.2, c3 = c1 + 1; return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2); };

  /** la taille de police qui fait tenir le texte dans maxW (un nom long, « Fraise de Plougastel ! », sur un plateau étroit) */
  const fitText = (ctx, str, size, maxW) => {
    ctx.font = Math.round(size) + 'px ' + T.FONT;
    const w = ctx.measureText(str).width;
    return w > maxW ? size * maxW / w : size;
  };

  const REPEAT_GAP = 0.15;                                  // une flèche tenue : un coup toutes les 0,15 s au plus
  const HOLD = { win: 0.4, over: 0.75 };                    // pause (s) pour regarder le plateau avant la victoire ou le blocage
  const UNDO_TIME = 0.26;
  const FIREWORK = ['#ffd34d', '#fff4a8', '#ffffff', '#ff8a5e', '#8fe9f5', '#a8f09a'];

  /* mise en page, en côtés de case : cadre et guirlande du plateau, colonne de statistiques à gauche, « chaîne » des tuiles à droite ou dessous */
  const FR = 0.34, GARLAND = 1.0, GAP = 0.55;
  const LEFT_W = 3.2, SIDE_W = 4.0, HEAD = 1.05, PAD = 0.3, IGAP = 0.1, BOX_H = 1.8, BOX_GAP = 0.4, ROW_BOX_H = 1.5;
  const BOX_LABEL = { score: tr('fusion.panel.score'), moves: tr('fusion.panel.moves'), undo: tr('fusion.panel.undo') };
  const CHAIN_TITLE = tr('fusion.panel.chain');

  class FusionGame {
    constructor(host, hooks) {
      this.host = host;
      this.hooks = hooks || {};
      this.isFusion = true;
      this.mode = 'idle'; this.paused = false; this.endSent = false; this.endT = 0;
      this.lv = null; this.run = null; this.n = 4; this.round = 1; this.endless = false; this.scene = 'cancale'; this.chainLen = 9;
      this.ins = { t: 70, b: 8, l: 8, r: 8 };
      this.t = 0; this.time = 0; this.lastMoveAt = -9;
      this.c = 40; this.ts = 36; this.bx = 0; this.by = 0; this.lmode = 'mid'; this.boxes = []; this.chain = null; this.static = null;
      this.anim = null; this.pending = null; this.holdT = 0; this.bump = null; this.flashT = 0;
      this.parts = []; this.texts = []; this.rings = []; this.shake = 0; this.danger = 0;
      this._pid = null; this._swiped = false;
      bindPointer(host);
    }

    _emit(name, a, b, c, d) {
      const h = this.hooks[name];
      if (!h) return;
      try { h(a, b, c, d); } catch (err) { if (!this._hookWarned) { this._hookWarned = true; console.error('Erreur dans l’interface (' + name + ')', err); } }
    }

    /* ------------------------------------------------------------------
       Mise en place d'une manche
       ------------------------------------------------------------------ */
    /** round : 1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on refait le tour, plus serré ; opts : { endless, rand } */
    start(round, opts) {
      opts = opts || {};
      const lv = opts.endless ? F.endlessLevel() : F.round(round || 1);
      this.lv = lv; this.endless = !!lv.endless; this.round = lv.round || 0; this.scene = lv.scene; this.n = lv.size;
      this.chainLen = this.endless ? MAXE : Math.min(MAXE, lv.goalE);
      this.host.setScene(lv.scene);
      this.run = new F.Run(lv, opts.rand);
      this.t = 0; this.time = 0; this.lastMoveAt = -9;
      this.mode = 'ready'; this.readyT = CFG.readyTime; this.paused = false; this.endSent = false; this.endT = 0;
      this.pending = null; this.holdT = 0; this.bump = null; this.flashT = 0;
      this.parts.length = 0; this.texts.length = 0; this.rings.length = 0; this.shake = 0; this.danger = 0;
      this._pid = null;
      this.layout();
      // les deux tuiles de départ apparaissent (le glissement est sauté)
      this.anim = { t: CFG.slideTime, hit: true, m: { paths: [], merges: [], spawns: this.run.firstTiles.filter(Boolean) } };
      this._indexAnim();
      this._emit('onScore', 0);
      this._emit('onLives', this.run.lives, this.run.maxLives, false);
      this._progress();
      this._emit('onBanner', this.endless ? tr('common.endless.name') : lv.name, this.endless ? tr('fusion.game.endlessSub') : tr('fusion.game.goalSub', { place: lv.place, tile: F.labelOf(lv.goalE) }), 1300);
      this._emit('onMood', 'normal', 700);
      sfx('tick');
    }

    /** barre du HUD : la plus grosse tuile sur la tuile à fabriquer (en mode infini, sur le 4096) */
    _progress() {
      const run = this.run, lv = this.lv, best = Math.max(1, run.best);
      if (this.endless) this._emit('onProgress', Math.min(best, MAXE), MAXE, F.labelOf(best));
      else this._emit('onProgress', Math.min(best, lv.goalE), lv.goalE, F.labelOf(best) + '/' + F.labelOf(lv.goalE));
    }

    /* ------------------------------------------------------------------
       Dimensions : le plateau, ses panneaux et la chaîne tiennent dans ce qui reste de l'écran sous l'interface
       ------------------------------------------------------------------ */
    _sideH(K) {
      const cols = 3, rows = Math.ceil(K / cols), ic = (SIDE_W - 2 * PAD - (cols - 1) * IGAP) / cols;
      return HEAD + PAD + rows * ic + (rows - 1) * IGAP + PAD;
    }
    _stripGeom(K, B) {
      const rows = K <= 8 ? 1 : 2, per = Math.ceil(K / rows), ic = Math.min(1.0, (B - 2 * PAD - (per - 1) * 0.08) / per);
      return { rows, per, ic, h: PAD + rows * ic + (rows - 1) * 0.08 + PAD };
    }
    /** taille (en côtés de case) du bloc entier de chaque disposition */
    _sizeOf(id, n, K) {
      const B = n + 2 * FR, bh = GARLAND + B, side = this._sideH(K), strip = this._stripGeom(K, B).h;
      if (id === 'wide') return { w: LEFT_W + GAP + B + GAP + SIDE_W, h: Math.max(bh, side, 3 * BOX_H + 2 * BOX_GAP) };
      if (id === 'mid') return { w: B + GAP + SIDE_W, h: Math.max(bh, side) };
      if (id === 'tall') return { w: B, h: bh + 0.35 + strip + 0.35 + ROW_BOX_H };
      return { w: B, h: bh + 0.3 + strip };
    }
    layout() {
      const host = this.host, lv = this.lv;
      if (!lv) return;
      const n = this.n, K = this.chainLen, W = host.W, H = host.H, dpr = host.dpr, ins = this.ins;
      const top = Math.max(ins.t, (host.hudBottom || 0) + 6);
      const aw = Math.max(60, W - ins.l - ins.r), ah = Math.max(60, H - top - ins.b);
      const ids = ['wide', 'mid', 'tall', 'tight'];
      const fit = (id) => { const s = this._sizeOf(id, n, K); return Math.floor(Math.min(ah / s.h, aw / s.w)); };
      // la disposition la plus riche qui ne rétrécit pas trop les tuiles (au plus 10 % de moins que la meilleure)
      const best = Math.max(...ids.map(fit));
      const id = ids.find((k) => fit(k) >= best * 0.9) || 'tight';
      const c = Math.max(8, Math.min(180, fit(id)));
      const sz = this._sizeOf(id, n, K), totalW = sz.w * c, totalH = sz.h * c;
      const x0 = Math.round(ins.l + (aw - totalW) / 2), y0 = Math.round(top + (ah - totalH) / 2);
      this.c = c; this.lmode = id;
      this.ts = c - Math.max(2, Math.round(c * 0.07));
      const B = n + 2 * FR, bh = GARLAND + B;
      this.boxes = []; this.chain = null;
      let ox, oy;                                                  // coin haut-gauche du cadre du plateau
      const mid = (h) => y0 + ((sz.h - h) / 2) * c;                // une colonne plus courte que le bloc est centrée
      if (id === 'wide' || id === 'mid') {
        ox = x0 + (id === 'wide' ? LEFT_W + GAP : 0) * c;
        oy = mid(bh) + GARLAND * c;
        const sx = ox + (B + GAP) * c, sh = this._sideH(K), sy = mid(sh);
        this.chain = this._chainSide(sx, sy, c, K, sh);
        if (id === 'wide') {
          const keys = ['score', 'moves', 'undo'], colH = 3 * BOX_H + 2 * BOX_GAP, cy = mid(colH);
          keys.forEach((k, i) => this.boxes.push({ key: k, label: BOX_LABEL[k], x: Math.round(x0), y: Math.round(cy + i * (BOX_H + BOX_GAP) * c), w: Math.round(LEFT_W * c), h: Math.round(BOX_H * c) }));
        }
      } else {
        ox = x0; oy = y0 + GARLAND * c;
        const sg = this._stripGeom(K, B), sy = y0 + (bh + (id === 'tall' ? 0.35 : 0.3)) * c;
        this.chain = this._chainStrip(ox, sy, c, K, B, sg);
        if (id === 'tall') {
          const ry = sy + (sg.h + 0.35) * c, bw = (B - 2 * 0.2) / 3;
          ['score', 'moves', 'undo'].forEach((k, i) => this.boxes.push({ key: k, label: BOX_LABEL[k], x: Math.round(ox + i * (bw + 0.2) * c), y: Math.round(ry), w: Math.round(bw * c), h: Math.round(ROW_BOX_H * c) }));
        }
      }
      this.bx = Math.round(ox + FR * c); this.by = Math.round(oy + FR * c);
      T.build(this.ts, dpr);
      for (let e = 1; e <= Math.min(MAXE, K + 1); e++) T.tile(e);
      this._buildStatic();
    }
    /** la chaîne en panneau à droite du plateau : trois colonnes de tuiles */
    _chainSide(x, y, c, K, h) {
      const cols = 3, ic = (SIDE_W - 2 * PAD - (cols - 1) * IGAP) / cols, items = [];
      for (let i = 0; i < K; i++) items.push({ e: i + 1, x: x + (PAD + (i % cols) * (ic + IGAP)) * c, y: y + (HEAD + PAD + Math.floor(i / cols) * (ic + IGAP)) * c, s: ic * c });
      return { kind: 'side', x: Math.round(x), y: Math.round(y), w: Math.round(SIDE_W * c), h: Math.round(h * c), items };
    }
    /** la chaîne en bandeau sous le plateau : une ou deux rangées */
    _chainStrip(x, y, c, K, B, g) {
      const items = [];
      for (let i = 0; i < K; i++) {
        const row = Math.floor(i / g.per), inRow = Math.min(g.per, K - row * g.per), col = i - row * g.per;
        const rowW = inRow * g.ic + (inRow - 1) * 0.08;
        items.push({ e: i + 1, x: x + ((B - rowW) / 2 + col * (g.ic + 0.08)) * c, y: y + (PAD + row * (g.ic + 0.08)) * c, s: g.ic * c });
      }
      return { kind: 'strip', x: Math.round(x), y: Math.round(y), w: Math.round(B * c), h: Math.round(g.h * c), items };
    }
    onResize() { this.layout(); }
    setInsets(ins) { this.ins = Object.assign({ t: 70, b: 8, l: 8, r: 8 }, ins); this.layout(); }

    /** couche fixe : plateau, guirlande, panneaux (dessinée une fois par taille d'écran et par lieu) */
    _buildStatic() {
      const host = this.host, dpr = host.dpr, W = Math.ceil(host.W * dpr), H = Math.ceil(host.H * dpr);
      let cv = this.static;
      if (!cv || cv.width !== W || cv.height !== H) { cv = this.static = document.createElement('canvas'); cv.width = W; cv.height = H; }
      const ctx = cv.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const c = this.c, n = this.n, ch = this.chain;
      T.drawBoard(ctx, this.bx, this.by, n, n, c, this.ts, this.scene);
      if (ch) T.drawPanel(ctx, ch.x, ch.y, ch.w, ch.h, c, ch.kind === 'side' ? CHAIN_TITLE : '');
      this.boxes.forEach((b) => T.drawStatBox(ctx, b.x, b.y, b.w, b.h, c, b.label));
    }

    /* ------------------------------------------------------------------
       Entrées : quatre flèches et la touche d'action (OK / Entrée / espace), ou un balayage du doigt
       ------------------------------------------------------------------ */
    /** repeat : vrai si c'est une répétition automatique du clavier */
    setKey(dir, down, repeat) {
      if (!down || !(dir >= 0 && dir <= 3)) return;
      if (this.mode !== 'play' || this.paused) return;
      if (repeat && this.t - this.lastMoveAt < REPEAT_GAP) return;
      this.move(dir);
    }
    releaseKeys() { /* rien à relâcher : un appui = un coup */ }
    /** la touche d'action : annuler le dernier coup (une coiffe) */
    pepper() { return this.undo(false); }
    action() { return this.undo(false); }

    /** balayage au doigt ou à la souris : un geste = un coup, dès que le doigt a parcouru assez de chemin */
    pointer(type, e) {
      const cv = this.host.canvas;
      if (type === 'pointerdown') {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        this._pid = e.pointerId; this._sx = e.clientX; this._sy = e.clientY; this._swiped = false;
        try { cv.setPointerCapture(e.pointerId); } catch (err) { /* ignoré */ }
      } else if (type === 'pointermove') {
        if (e.pointerId !== this._pid || this._swiped) return;
        const dx = e.clientX - this._sx, dy = e.clientY - this._sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(20, this.c * 0.3)) return;
        this._swiped = true;
        this.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? RIGHT : LEFT) : (dy > 0 ? DOWN : UP));
      } else if (e.pointerId === this._pid) this._pid = null;
    }

    /** dir = 0 haut, 1 droite, 2 bas, 3 gauche ; vrai si les tuiles ont bougé */
    move(dir) {
      if (this.mode !== 'play' || this.paused || this.pending) return false;
      this._settle();
      const m = this.run.move(dir);
      if (!m) { this._nope(dir); return false; }
      this.lastMoveAt = this.t;
      this.anim = { t: 0, hit: false, m };
      this._indexAnim();
      if (m.goal) { this.pending = 'win'; this.holdT = -1; }
      else if (m.over) { this.pending = 'over'; this.holdT = -1; }
      sfx('fslide');
      return true;
    }
    /** annule le dernier coup au prix d'une coiffe ; auto = le plateau est bloqué et une coiffe le débloque d'office */
    undo(auto) {
      const run = this.run;
      if (!run || this.mode !== 'play' || this.paused) return false;
      if (!auto && this.pending) return false;
      if (!run.canUndo()) { if (!auto) this._nope(-1, tr(run.lives <= 0 ? 'fusion.game.noHat' : 'fusion.game.nothing')); return false; }
      this._settle();
      run.undo();
      this.pending = null; this.holdT = 0;
      this.anim = { t: 0, hit: true, undo: true, m: null };
      this.flashT = 0.3; this.shake = Math.max(this.shake, 0.2);
      this._text(this.n / 2, this.n / 2, tr(auto ? 'fusion.game.saved' : 'fusion.game.undone'), '#ffd34d', 0.8, 1.3);
      this._emit('onScore', run.score);
      this._emit('onLives', run.lives, run.maxLives, true);
      this._emit('onMood', 'ouch', 900);
      this._progress();
      sfx('fundo');
      return true;
    }
    /** un coup qui ne bouge rien : le plateau « cogne » dans le sens de la flèche */
    _nope(dir, msg) {
      this.bump = { dir, t: 0 };
      this.shake = Math.max(this.shake, 0.08);
      if (msg) this._text(this.n / 2, this.n / 2, msg, '#ff8a78', 0.8, 1.1);
      if (this.t - (this._nopeAt || -9) > 0.15) { this._nopeAt = this.t; sfx('fnope'); }
    }

    pause() { if (this.mode === 'play' || this.mode === 'ready') this.paused = true; this._pid = null; }
    resume() { this.paused = false; this.host._last = 0; }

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
      this.shake = Math.max(0, this.shake - dt * 2.6);
      this.flashT = Math.max(0, this.flashT - dt);
      if (this.bump) { this.bump.t += dt; if (this.bump.t > 0.16) this.bump = null; }
      this._updateFx(dt);
      const run = this.run, danger = this.mode === 'play' && run && F.emptyCount(run.g) <= 1 ? 1 : 0;
      this.danger += (danger - this.danger) * Math.min(1, dt * 5);
      if (this.mode === 'ready') {
        this.readyT -= dt;
        if (this.readyT <= 0) { this.mode = 'play'; this._emit('onBanner', tr('common.go'), '', 700); sfx('go'); }
      } else if (this.mode === 'play') {
        this.time += dt;
        this._updateAnim(dt);
      } else if ((this.mode === 'won' || this.mode === 'lost') && !this.endSent) {
        this._updateAnim(dt);
        this.endT -= dt;
        if (this.endT <= 0) this._finish();
      }
    }

    _updateAnim(dt) {
      const a = this.anim;
      if (a) {
        a.t += dt;
        if (a.m && !a.hit && a.t >= CFG.slideTime) { a.hit = true; this._impact(a.m); }
        const total = a.undo ? UNDO_TIME : CFG.slideTime + Math.max(CFG.popTime, CFG.spawnTime);
        if (a.t >= total) { this.anim = null; if (this.pending) this.holdT = HOLD[this.pending]; }
      }
      if (!this.anim && this.pending && this.holdT > 0) {
        this.holdT -= dt;
        if (this.holdT <= 0) this._resolve();
      }
    }
    /** le coup qui vient d'être joué est terminé : victoire, ou plateau bloqué (une coiffe le débloque, sinon c'est perdu) */
    _resolve() {
      const p = this.pending;
      this.pending = null;
      if (p === 'win') this._win();
      else if (p === 'over') { if (this.run.canUndo()) this.undo(true); else this._lose(); }
    }
    /** on saute à la fin de l'animation en cours (le joueur a déjà rejoué) sans perdre ses effets */
    _settle() {
      const a = this.anim;
      if (!a) return;
      if (a.m && !a.hit) { a.hit = true; this._impact(a.m); }
      this.anim = null;
    }
    /** pour dessiner : où sont les fusions et les nouvelles tuiles du coup en cours */
    _indexAnim() {
      const a = this.anim;
      if (!a || !a.m) return;
      const n = this.n;
      a.mergeAt = {}; a.spawnAt = {};
      a.m.merges.forEach((m) => { a.mergeAt[m.y * n + m.x] = m.e; });
      a.m.spawns = a.m.spawns || (a.m.spawn ? [a.m.spawn] : []);
      a.m.spawns.forEach((s) => { a.spawnAt[s.y * n + s.x] = s.e; });
    }
    /** les tuiles se sont rejointes : éclats, points qui s'envolent, bruit, nouvelle plus grosse tuile */
    _impact(m) {
      const run = this.run;
      m.merges.forEach((g) => this._burst(g.x, g.y, g.e));
      if (m.merges.length) sfx('fmerge', m.top);
      if (m.top >= 4 && m.gained > 0) {
        const g = m.merges.reduce((a, b) => (b.e > a.e ? b : a));
        this._text(g.x + 0.5, g.y + 0.1, '+' + m.gained, T.COLORS[Math.min(g.e, MAXE)].light, 0.62, 0.9);
      }
      if (m.top >= 8) { this.shake = Math.max(this.shake, m.top >= 11 ? 0.5 : m.top >= 9 ? 0.34 : 0.2); }
      this._emit('onScore', run.score);
      this._progress();
      if (m.newBest) this._newBest(m.newBest);
    }
    /** une tuile plus grosse que jamais : son nom s'affiche ; les coiffes et le Mont, c'est une fête */
    _newBest(e) {
      const lv = this.lv, zoned = this.endless && this._zoneCheck();         // mode infini : un autre lieu s'annonce déjà par sa bannière
      if (e >= 9) {
        const isGoal = !this.endless && e >= lv.goalE;
        if (!isGoal) this._emit('onBanner', tr('fusion.game.reached', { name: F.nameOf(e) }), tr('fusion.game.tile', { tile: F.labelOf(e) }), 1500);
        this._emit('onMood', 'wow', 1200);
        for (let i = 0; i < 4; i++) this._confetti(rand(0.5, this.n - 0.5), rand(0.5, this.n - 0.5));
        sfx('fbest', e);
      } else if (e >= 4) {
        if (!zoned) this._text(this.n / 2, -0.15, F.nameOf(e) + ' !', T.COLORS[e].light, 0.82, 1.3);
        sfx('fbest', e);
      }
    }
    /** mode infini : à 256 puis à 1024, un autre lieu (nouveau décor, nouvelle coiffe, nouveaux airs) et une coiffe de plus */
    _zoneCheck() {
      const run = this.run, p = F.places[F.zoneOf(run.best)];
      if (p.scene === this.scene) return false;
      this.scene = p.scene;
      this.host.setScene(p.scene);
      this._buildStatic();
      this._emit('onTier', p.tier, p.scene, run.best);
      this._emit('onBanner', p.place, tr('fusion.game.tile', { tile: F.labelOf(run.best) }), 1500);
      if (run.lives < run.maxLives) {
        run.lives++;
        this._emit('onLives', run.lives, run.maxLives, false);
        this._text(this.n / 2, this.n / 2 + 0.9, tr('fusion.game.extraHat'), '#ffffff', 0.8, 1.6);
      }
      return true;
    }

    _win() {
      this.mode = 'won'; this.endT = 2.6;
      this._emit('onScore', this.run.score);
      this._emit('onBanner', tr('result.win'), tr('fusion.game.made', { name: F.nameOf(this.lv.goalE) }), 2300);
      this._emit('onMood', 'wow', 2400);
      for (let i = 0; i < 8; i++) this._confetti(rand(0.3, this.n - 0.3), rand(0.3, this.n - 0.3));
      sfx('win');
    }
    _lose() {
      this.mode = 'lost'; this.endT = 1.1;
      this.shake = 0.6;
      this._emit('onMood', 'ouch', 1400);
      this._emit('onBanner', tr('fusion.game.full'), tr('fusion.game.lostSub'), 1400);
      sfx('lose');
    }
    _finish() {
      if (this.endSent) return;
      this.endSent = true;
      const lv = this.lv, run = this.run, win = this.mode === 'won';
      const zone = F.places[this.endless ? F.zoneOf(run.best) : lv.idx];
      this._emit('onEnd', {
        fusion: true, endless: this.endless, win, stars: win ? F.starsFor(run) : 0, round: this.round, levelId: lv.id, name: lv.name,
        place: this.endless ? zone.place : lv.place, tier: zone.tier, scene: this.scene, score: run.score, moves: run.moves, merges: run.merges,
        best: F.valueOf(run.best), bestE: run.best, goal: this.endless ? 0 : F.valueOf(lv.goalE), goalE: this.endless ? 0 : lv.goalE, size: lv.size,
        lostThisLevel: run.spent, livesLeft: run.lives, seconds: Math.round(this.time),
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
        t.age += dt; t.y -= 0.6 * dt;
        if (t.age >= t.life) this.texts.splice(i, 1);
      }
      for (let i = this.rings.length - 1; i >= 0; i--) { const r = this.rings[i]; r.age += dt; if (r.age >= r.life) this.rings.splice(i, 1); }
    }
    _text(x, y, text, color, k, life) {
      this.texts.push({ x, y, text, color: color || '#fff', k: k || 1, age: 0, life: life || 1.1 });
      if (this.texts.length > 8) this.texts.shift();
    }
    /** deux tuiles fusionnent : des éclats de la couleur de la nouvelle tuile, un anneau pour les grosses */
    _burst(x, y, e) {
      const col = T.COLORS[Math.min(e, MAXE)], cnt = Math.min(16, 5 + e);
      for (let i = 0; i < cnt; i++) {
        const a = rand(0, TAU), s = rand(1.8, 4.2 + e * 0.3);
        this.parts.push({ kind: i % 4 === 3 ? 'star' : 'chip', x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.6, g: 11, life: rand(0.4, 0.85), age: 0, size: rand(0.1, 0.22), rot: rand(0, TAU), vr: rand(-8, 8), color: i % 2 ? col.light : col.base });
      }
      if (e >= 6) this.rings.push({ x: x + 0.5, y: y + 0.5, age: 0, life: 0.42, r1: 1.0 + e * 0.1, color: col.light });
    }
    _confetti(x, y) {
      for (let i = 0; i < 12; i++) {
        const a = rand(0, TAU), s = rand(2, 6.5);
        this.parts.push({ kind: i % 3 ? 'chip' : 'star', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 3, g: 9, life: rand(0.8, 1.5), age: 0, size: rand(0.16, 0.3), rot: rand(0, TAU), vr: rand(-7, 7), color: pickOf(FIREWORK) });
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
      this._drawTiles(ctx);
      this._drawFx(ctx);
      this._drawPanels(ctx);
      ctx.restore();
    }

    /** les tuiles : en train de glisser, ou posées (avec le « pop » des fusions et l'apparition de la nouvelle) */
    _drawTiles(ctx) {
      const run = this.run, n = this.n, c = this.c, ts = this.ts, g = (c - ts) / 2, a = this.anim;
      if (!run || !T.ts) return;
      let ox = 0, oy = 0;
      if (this.bump) { const k = Math.sin((this.bump.t / 0.16) * Math.PI) * c * 0.1, d = this.bump.dir; ox = d === RIGHT ? k : d === LEFT ? -k : 0; oy = d === DOWN ? k : d === UP ? -k : 0; }
      const bx = this.bx + ox, by = this.by + oy;
      ctx.save();
      ctx.beginPath(); ctx.rect(this.bx - c * 0.1, this.by - c * 0.1, n * c + c * 0.2, n * c + c * 0.2); ctx.clip();
      const put = (e, px, py, sc, alpha) => {
        const img = T.tile(e);
        if (sc === 1 && alpha === 1) { ctx.drawImage(img, Math.round(px), Math.round(py), ts, ts); return; }
        ctx.save(); ctx.globalAlpha = alpha; ctx.translate(px + ts / 2, py + ts / 2); ctx.scale(sc, sc); ctx.drawImage(img, -ts / 2, -ts / 2, ts, ts); ctx.restore();
      };
      if (a && a.m && a.m.paths.length && a.t < CFG.slideTime) {
        const k = easeOut(a.t / CFG.slideTime);
        for (const p of a.m.paths) put(p.e, bx + (p.fx + (p.tx - p.fx) * k) * c + g, by + (p.fy + (p.ty - p.fy) * k) * c + g, 1, 1);
      } else {
        const t2 = a && a.m ? a.t - CFG.slideTime : 0, undo = a && a.undo ? easeOut(a.t / UNDO_TIME) : 1;
        const top = [];
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const e = run.g[y * n + x];
          if (!e) continue;
          let sc = 1, alpha = 1;
          if (a && a.m) {
            const key = y * n + x;
            if (a.spawnAt && a.spawnAt[key] === e) { sc = easeBack(t2 / CFG.spawnTime); alpha = clamp01(t2 / (CFG.spawnTime * 0.5)); if (sc <= 0.01) continue; }
            else if (a.mergeAt && a.mergeAt[key] === e) { sc = 1 + 0.2 * Math.sin(clamp01(t2 / CFG.popTime) * Math.PI); top.push([e, bx + x * c + g, by + y * c + g, sc]); continue; }
          } else if (a && a.undo) { sc = 0.86 + 0.14 * undo; alpha = 0.55 + 0.45 * undo; }
          put(e, bx + x * c + g, by + y * c + g, sc, alpha);
        }
        top.forEach((q) => put(q[0], q[1], q[2], q[3], 1));
      }
      // le plateau presque plein : un voile rouge qui bat ; l'annulation : un éclair blanc
      if (this.danger > 0.02) {
        ctx.fillStyle = 'rgba(255,50,30,' + (this.danger * (0.07 + 0.06 * Math.sin(this.t * 6))).toFixed(3) + ')'; ctx.fillRect(this.bx, this.by, n * c, n * c);
      }
      if (this.flashT > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (this.flashT * 1.1).toFixed(3) + ')'; ctx.fillRect(this.bx, this.by, n * c, n * c); }
      ctx.restore();
    }

    _drawFx(ctx) {
      const c = this.c, bx = this.bx, by = this.by;
      for (const r of this.rings) {
        const k = r.age / r.life;
        ctx.globalAlpha = 0.9 * (1 - k); ctx.strokeStyle = r.color; ctx.lineWidth = Math.max(2, c * 0.1 * (1 - k));
        ctx.beginPath(); ctx.arc(bx + r.x * c, by + r.y * c, c * (0.45 + (r.r1 - 0.45) * easeOut(k)), 0, TAU); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      for (const p of this.parts) {
        const k = p.age / p.life, x = bx + p.x * c, y = by + p.y * c, sz = p.size * c;
        ctx.globalAlpha = 1 - k * k;
        if (p.kind === 'chip') T.drawChip(ctx, x, y, sz, p.rot, p.color);
        else { D.star(ctx, x, y, sz * 0.9, sz * 0.4, 5, p.rot); ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = Math.max(1, c * 0.04); ctx.strokeStyle = INK; ctx.stroke(); }
        ctx.globalAlpha = 1;
      }
      for (const t of this.texts) {
        const k = t.age / t.life, al = k < 0.12 ? k / 0.12 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
        const pop = k < 0.12 ? 0.7 + 0.3 * (k / 0.12) : 1;
        ctx.globalAlpha = Math.max(0, al);
        T.text(ctx, t.text, bx + t.x * c, by + t.y * c, fitText(ctx, t.text, c * 0.95 * t.k * pop, this.n * c * 1.04), t.color, 'center');
        ctx.globalAlpha = 1;
      }
    }

    /** les chiffres des cases et la chaîne des tuiles : redessinés à chaque image sur les panneaux fixes */
    _drawPanels(ctx) {
      const run = this.run, c = this.c, lv = this.lv;
      for (const b of this.boxes) {
        let v, col = '#2457b3';
        if (b.key === 'score') v = String(run.score);
        else if (b.key === 'moves') v = String(run.moves);
        else { v = '×' + run.lives; col = run.canUndo() ? '#e23b2e' : '#9aa6c0'; }      // annuler : les coiffes qu'il reste (grisé quand il n'y a rien à reprendre)
        const size = Math.min(b.h * 0.5, (b.w * 0.82) / Math.max(2.2, v.length * 0.62));
        T.text(ctx, v, b.x + b.w / 2, b.y + b.h * 0.67, size, col, 'center', true);
      }
      const ch = this.chain;
      if (!ch || !T.ts) return;
      const best = run.best, goalE = this.endless ? 0 : lv.goalE, bounce = 1 + 0.06 * Math.sin(this.t * 5);
      for (const it of ch.items) {
        const got = it.e <= best, img = T.tile(it.e);
        ctx.globalAlpha = got ? 1 : 0.3;
        ctx.drawImage(img, it.x, it.y, it.s, it.s);
        ctx.globalAlpha = 1;
        if (it.e === best) {                                            // la plus grosse tuile atteinte : un anneau doré qui respire
          const m = it.s * 0.03 * bounce;
          D.roundRect(ctx, it.x - m, it.y - m, it.s + 2 * m, it.s + 2 * m, it.s * 0.22); ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = Math.max(2, it.s * 0.07); ctx.stroke();
        }
        if (goalE && it.e === goalE) {                                  // la tuile à fabriquer : une étoile
          D.star(ctx, it.x + it.s * 0.88, it.y + it.s * 0.12, it.s * 0.26, it.s * 0.12, 5, 0);
          ctx.fillStyle = got ? '#ffd34d' : '#fff1cf'; ctx.fill(); ctx.lineWidth = Math.max(1.5, it.s * 0.05); ctx.strokeStyle = INK; ctx.stroke();
        }
      }
    }

    /** état résumé (tests) */
    snapshot() {
      const run = this.run;
      return {
        mode: this.mode, round: this.round, score: run ? run.score : 0, moves: run ? run.moves : 0, lives: run ? run.lives : 0, best: run ? run.best : 0,
        goalE: this.lv ? this.lv.goalE : 0, size: this.n, rows: run ? run.toRows() : [], layout: this.lmode, c: this.c, animating: !!this.anim, pending: this.pending,
        canUndo: run ? run.canUndo() : false, endless: this.endless,
      };
    }
  }

  /** les doigts et la souris sur le canevas partagé : l'écoute est posée une seule fois, et confiée au moteur du jeu 4 quand c'est lui qui joue */
  function bindPointer(host) {
    const cv = host && host.canvas;
    if (!cv || cv._fusionPtr) return;
    cv._fusionPtr = true;
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((type) => cv.addEventListener(type, (e) => {
      const g = host.ext;
      if (g && g.isFusion && g.lv) g.pointer(type, e);
    }));
  }

  MG.FusionGame = FusionGame;
})();
