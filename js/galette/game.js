/* Galett'Breizh (jeu 2) — le moteur, façon BurgerTime avec des galettes.
   Micheline marche sur les planchers et grimpe aux échelles : chaque tranche de la galette (galette, jambon, fromage râpé, œuf)
   qu'elle traverse s'enfonce ; quand les quatre morceaux sont foulés, la tranche tombe d'un étage, bouscule celle du dessous (qui tombe aussi)
   et finit sur l'assiette. Les ennemis (saucisse, crabe, goéland) la poursuivent : un coup de poivre les assomme, une tranche qui tombe les écrase.
   Le moteur partage le canevas du jeu 1 (SliceGame.ext) ; sa mise en page est en « cases » (voir levels.js). */
(function () {
  'use strict';
  const MG = window.MG;
  const tr = MG.t, trn = MG.tn;                                   // les textes viennent de js/lang/<langue>/galette.js
  const G = MG.galette, A = G.art, U = MG.util, D = MG.draw, TAU = U.TAU, INK = D.INK;
  const { PW, NSEG, yOf } = G;
  const SEGW = PW / NSEG;
  const UP = 0, RIGHT = 1, DOWN = 2, LEFT = 3;
  const FONT = "'Lilita One','Arial Rounded MT Bold','Trebuchet MS',system-ui,sans-serif";
  const sfx = (name, a, b) => { const au = MG.audio; if (au && au[name]) au[name](a, b); };

  const CFG = {
    heroSpeed: 4.5, heroClimb: 3.8,     // cases par seconde
    minTap: 0.09,                       // un appui plus bref que ça avance quand même d'un demi-pas (télécommandes)
    snap: 0.8,                          // distance (cases) à laquelle une échelle « attrape » Micheline quand on appuie haut ou bas
    exitReach: 0.8,                     // sur une échelle, ← ou → sortent par l'étage le plus proche ; plus loin que ça d'un étage, un ↑ ou ↓ tenu garde la priorité (< 1 : un seul étage à portée)
    ladderK: 0.82,                      // les ennemis grimpent un peu moins vite qu'ils ne marchent
    gravity: 44, dip: 0.13,             // chute des tranches, enfoncement d'un morceau foulé
    peppers: 3, maxPeppers: 9, range: 2.5, pepperPause: 0.28,
    lives: 3,
    firstEnemy: 2.6, enemyEvery: 5.5,   // le premier ennemi arrive après 2,6 s, un nouveau toutes les 5,5 s
    spawnSafe: 6,                       // un ennemi n'apparaît jamais à moins de 6 « cases de marche » de Micheline (il attend qu'elle s'éloigne)
    invulnerable: 2.2,                  // après avoir perdu une vie
    points: { drop: 30, plate: 100, galette: 500, crush: 200, cider: 500, kouign: 1000, pepperPot: 200, level: 1000 },
  };
  G.CFG = CFG;

  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOf = (arr) => arr[(Math.random() * arr.length) | 0];

  class GaletteGame {
    constructor(host, hooks) {
      this.host = host;
      this.hooks = hooks || {};
      this.mode = 'idle'; this.paused = false; this.endSent = false;
      this.lv = null; this.round = 1;
      this.u = 40; this.ox = 0; this.oy = 0;
      this.ins = { t: 70, b: 8, l: 8, r: 8 };
      this.static = null;
      this.down = [false, false, false, false]; this.downAt = [0, 0, 0, 0]; this.order = [];
      this.t = 0; this.time = 0;
      this.lives = CFG.lives; this.score = 0; this.peppers = CFG.peppers;
      this.parts = []; this.texts = []; this.shake = 0;
      this.stacks = []; this.falling = []; this.enemies = []; this.bonus = null;
      this.hero = null;
    }

    _emit(name, a, b, c, d) {
      const h = this.hooks[name];
      if (!h) return;
      try { h(a, b, c, d); } catch (err) { if (!this._hookWarned) { this._hookWarned = true; console.error('Erreur dans l’interface (' + name + ')', err); } }
    }

    /* ------------------------------------------------------------------
       Mise en place d'un niveau
       ------------------------------------------------------------------ */
    /** round : numéro du niveau (1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on recommence en plus dur) ; carry : { lives, score } à reporter */
    start(round, carry) {
      const lv = G.round(round);
      this.lv = lv; this.round = round;
      this.host.setScene(lv.scene);
      this.lives = carry ? carry.lives : CFG.lives;
      this.score = carry ? carry.score : 0;
      this.maxLives = CFG.lives;
      this.lostThisLevel = 0;
      this.peppers = CFG.peppers;
      this.t = 0; this.time = 0;
      this.crushed = 0; this.drops = 0; this.bonuses = 0;
      this.mode = 'ready'; this.readyT = 1.9; this.paused = false; this.endSent = false; this.endT = 0; this.dieT = 0;
      this.releaseKeys();
      this.parts.length = 0; this.texts.length = 0; this.shake = 0;
      this._setup();
      this.layout();
      this._emit('onScore', this.score);
      this._emit('onLives', this.lives, this.maxLives, false);
      this._emit('onPepper', this.peppers, false);
      this._emit('onProgress', 0, this._total());
      this._emit('onBanner', lv.name, tr(lv.lap ? 'galette.game.readyLap' : 'galette.game.ready', { n: lv.lap + 1 }), 1300);
      this._emit('onMood', 'normal', 700);
      sfx('tick');
    }

    _setup() {
      const lv = this.lv;
      this.stacks = lv.stacks.map((s) => {
        const st = { i: s.i, x0: s.x0, s: s.s, slots: new Array(lv.nF).fill(null), plate: [], total: s.items.length, done: false };
        s.items.forEach((id, k) => {
          const f = s.s + k;
          st.slots[f] = { id, th: A.thOf(id), stack: st, f, y: yOf(f), state: 'rest', pressed: [false, false, false, false], sink: [0, 0, 0, 0], vy: 0, land: 0 };
        });
        return st;
      });
      this.falling = [];
      this.bonus = null; this.bonusT = rand(12, 16);
      this._resetActors(true);
    }

    /** Micheline au départ, les ennemis dans leur file d'attente (après une vie perdue : tous repartent du haut) */
    _resetActors(first) {
      const lv = this.lv;
      this.hero = {
        x: lv.start.c, y: yOf(lv.start.f), f: lv.start.f, mode: 'floor', lad: null,
        face: 1, aim: RIGHT, anim: 0, moving: false, throwT: 0, throwK: 0, inv: first ? 0 : CFG.invulnerable, blinkT: rand(2, 4), blink: 0,
        exit: null,                     // sortie d'échelle en cours : { to: UP | DOWN (l'étage visé), dir: LEFT | RIGHT (le côté où elle repart) }
      };
      this.releaseKeys();
      this.enemies = [];
      this.enemyQ = [];
      const base = first ? CFG.firstEnemy : 1.6;
      for (let k = 0; k < lv.enemy.max; k++) this.enemyQ.push({ t: base + k * CFG.enemyEvery, kind: lv.enemy.types[k % lv.enemy.types.length], k });
      this.dmap = new Float64Array(lv.nF * lv.cols);
      this.dkey = -1;
    }

    _total() { return this.lv.total; }
    _done() { let n = 0; for (const st of this.stacks) n += st.plate.length; return n; }

    /* ------------------------------------------------------------------
       Dimensions : la grille tient dans ce qui reste de l'écran sous l'interface
       ------------------------------------------------------------------ */
    layout() {
      const host = this.host, lv = this.lv;
      if (!lv) return;
      const W = host.W, H = host.H, dpr = host.dpr;
      const ins = this.ins, t = Math.max(ins.t, (host.hudBottom || 0) + 6);
      const aw = Math.max(50, W - ins.l - ins.r), ah = Math.max(50, H - t - ins.b);
      const u = Math.max(8, Math.min(96, Math.floor(Math.min(aw / lv.worldW, ah / lv.worldH))));
      this.u = u;
      this.ox = Math.round(ins.l + (aw - lv.worldW * u) / 2);
      this.oy = Math.round(t + (ah - lv.worldH * u) / 2);
      A.build(u, dpr);
      this._buildStatic();
    }
    onResize() { this.layout(); }
    setInsets(ins) { this.ins = Object.assign({ t: 70, b: 8, l: 8, r: 8 }, ins); this.layout(); }

    /** couche fixe : planchers, échelles, assiettes (dessinés une fois) */
    _buildStatic() {
      const host = this.host, lv = this.lv, dpr = host.dpr, u = this.u;
      const w = Math.ceil(host.W * dpr), h = Math.ceil(host.H * dpr);
      let c = this.static;
      if (!c || c.width !== w || c.height !== h) { c = this.static = document.createElement('canvas'); c.width = w; c.height = h; }
      const ctx = c.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.setTransform(dpr * u, 0, 0, dpr * u, dpr * this.ox, dpr * this.oy);
      const theme = lv.scene;
      lv.floors.forEach((segs, f) => segs.forEach((s) => A.drawFloor(ctx, s.x0, s.x1, yOf(f), theme)));
      lv.ladders.forEach((l) => A.drawLadder(ctx, l.c, yOf(l.f), yOf(l.f + 1), theme));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const st of this.stacks) A.blit(ctx, A.sprites.plate, this.ox + (st.x0 + PW / 2) * u, this.oy + yOf(lv.nF) * u, 1);
    }

    /* ------------------------------------------------------------------
       Entrées : les quatre flèches (maintenues) et la touche « poivre »
       ------------------------------------------------------------------ */
    setKey(dir, down) {
      if (down) {
        if (!this.down[dir]) { this.down[dir] = true; this.downAt[dir] = this.t; }
        const i = this.order.indexOf(dir);
        if (i >= 0) this.order.splice(i, 1);
        this.order.push(dir);
      } else this.down[dir] = false;           // un appui bref reste « tenu » CFG.minTap secondes (voir _want) : certaines télécommandes envoient touche enfoncée et relâchée d'un coup
    }
    releaseKeys() { this.down = [false, false, false, false]; this.order.length = 0; }
    /** la direction voulue : la dernière touche enfoncée qui l'est encore (ou l'a été à l'instant) ; vertOnly : sans compter ← et → */
    _want(vertOnly) {
      for (let i = this.order.length - 1; i >= 0; i--) {
        const d = this.order[i];
        if (this.down[d] || this.t - this.downAt[d] < CFG.minTap) { if (vertOnly && (d === LEFT || d === RIGHT)) continue; return d; }
        this.order.splice(i, 1);
      }
      return -1;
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
      const h = this.hero;
      if (h) { h.blinkT -= dt; if (h.blinkT <= 0) { h.blink = 0.14; h.blinkT = rand(2.2, 4.4); } if (h.blink > 0) h.blink -= dt; }
      if (this.mode === 'ready') {
        this.readyT -= dt;
        if (this.readyT <= 0) { this.mode = 'play'; this._emit('onBanner', tr('common.go'), '', 700); sfx('go'); }
      } else if (this.mode === 'play') {
        this._updatePlay(dt);
      } else if (this.mode === 'dying') {
        this.dieT -= dt;
        h.anim += dt;
        if (this.dieT <= 0) this._afterDeath();
      } else if ((this.mode === 'won' || this.mode === 'lost') && !this.endSent) {
        if (this.mode === 'won') h.anim += dt;
        this.endT -= dt;
        if (this.endT <= 0) this._finish();
      }
    }

    _updatePlay(dt) {
      this.time += dt;
      this._updateHero(dt);
      this._updateItems(dt);
      this._updateEnemies(dt);
      this._updateBonus(dt);
      if (this.mode === 'play') this._checkHit();
    }

    /* ---------- Micheline ---------- */
    /** l'échelle (case c, entre les étages f et f+1) la plus proche à moins de snap, dans la direction demandée */
    _findLadder(f, x, dir) {
      const lv = this.lv, seg = lv.seg(f, x);
      if (!seg) return null;
      const fl = dir === UP ? f - 1 : f;
      let best = null, bd = CFG.snap + 1e-6;
      for (const l of lv.ladders) {
        if (l.f !== fl) continue;
        if (l.c < seg.x0 - 1e-6 || l.c > seg.x1 + 1e-6) continue;
        const d = Math.abs(l.c - x);
        if (d < bd) { bd = d; best = l; }
      }
      return best;
    }

    _updateHero(dt) {
      const h = this.hero, lv = this.lv;
      if (h.inv > 0) h.inv -= dt;
      h.moving = false;
      if (h.throwT > 0) { h.throwT -= dt; h.throwK = 1 - Math.max(0, h.throwT) / CFG.pepperPause; return; }
      const want = this._want();
      if (h.mode === 'floor') {
        const seg = lv.seg(h.f, h.x);
        if (want === UP || want === DOWN) {
          const lad = this._findLadder(h.f, h.x, want);
          if (lad) {
            const dx = lad.c - h.x, step = CFG.heroSpeed * dt;
            if (Math.abs(dx) > step) { this._walk(h, Math.sign(dx) * step, seg); h.moving = true; }      // elle glisse jusqu'au pied de l'échelle
            else { if (dx) this._walk(h, dx, seg); h.x = lad.c; h.mode = 'ladder'; h.lad = lad; h.aim = want; }
          }
        } else if (want === LEFT || want === RIGHT) {
          this._walk(h, (want === RIGHT ? 1 : -1) * CFG.heroSpeed * dt, seg);
          h.moving = true;
        }
      }
      if (h.mode === 'ladder') {
        const lad = h.lad, yTop = yOf(lad.f), yBot = yOf(lad.f + 1);
        let w = want;
        /* ← ou → sur l'échelle : Micheline glisse jusqu'à l'étage le plus proche (devant ou déjà dépassé) et repart aussitôt de ce côté.
           Pas besoin d'être pile à l'étage, ni de lâcher la flèche au bon instant : la sortie est « engagée » et va à son terme
           (même si l'appui était bref) tant qu'on n'appuie pas sur haut ou bas. Une seule exception : encore loin de tout étage
           (au-delà de CFG.exitReach) avec haut ou bas tenu, Micheline continue de grimper jusqu'à être à portée plutôt que de faire demi-tour. */
        if (w === LEFT || w === RIGHT) {
          if (h.exit) h.exit.dir = w;
          else {
            const dT = h.y - yTop, dB = yBot - h.y;
            const v = Math.min(dT, dB) <= CFG.exitReach + 1e-6 ? -1 : this._want(true);
            if (v === UP || v === DOWN) w = v;
            else h.exit = { to: Math.abs(dT - dB) < 1e-6 ? (h.aim === DOWN ? DOWN : UP) : dT < dB ? UP : DOWN, dir: w };      // pile au milieu : dans le sens où elle allait
          }
        }
        if (w === UP || w === DOWN) {
          h.exit = null;                                   // haut ou bas reprend la main : on continue de grimper
          h.y += (w === UP ? -1 : 1) * CFG.heroClimb * dt;
          h.aim = w; h.moving = true;
          if (h.y <= yTop) { h.y = yTop; h.mode = 'floor'; h.f = lad.f; h.x = lad.c; h.aim = h.face > 0 ? RIGHT : LEFT; }
          else if (h.y >= yBot) { h.y = yBot; h.mode = 'floor'; h.f = lad.f + 1; h.x = lad.c; h.aim = h.face > 0 ? RIGHT : LEFT; }
        } else if (h.exit) {
          const ex = h.exit, goUp = ex.to === UP, yEnd = goUp ? yTop : yBot, step = CFG.heroClimb * dt;
          h.aim = ex.to; h.moving = true;
          if (Math.abs(yEnd - h.y) > step) h.y += Math.sign(yEnd - h.y) * step;
          else {                                           // arrivée : sur l'étage, tournée du côté demandé
            h.y = yEnd; h.mode = 'floor'; h.f = goUp ? lad.f : lad.f + 1; h.x = lad.c; h.exit = null;
            h.face = ex.dir === RIGHT ? 1 : -1; h.aim = ex.dir;
            this._tap(ex.dir);                             // un appui bref a été « consommé » par la glissade : la sortie compte quand même un demi-pas
          }
        }
      }
      if (h.moving) h.anim += dt * (h.mode === 'ladder' ? 2.6 : 3.3);
    }

    /** comme si la flèche dir venait d'être appuyée à l'instant puis relâchée : elle compte encore CFG.minTap secondes (voir _want) */
    _tap(dir) {
      this.downAt[dir] = this.t;
      const i = this.order.indexOf(dir);
      if (i >= 0) this.order.splice(i, 1);
      this.order.push(dir);
    }

    /** avance sur un plancher de dx cases (sans sortir du tronçon) et foule les tranches rencontrées */
    _walk(h, dx, seg) {
      const x0 = h.x;
      const nx = Math.max(seg.x0, Math.min(seg.x1, x0 + dx));
      if (dx !== 0) { h.face = dx > 0 ? 1 : -1; h.aim = dx > 0 ? RIGHT : LEFT; }
      h.x = nx;
      if (nx !== x0) this._stepOn(h.f, x0, nx);
    }

    /** Micheline passe de xa à xb sur l'étage f : chaque morceau de tranche traversé s'enfonce */
    _stepOn(f, xa, xb) {
      const lo = Math.min(xa, xb), hi = Math.max(xa, xb);
      for (const st of this.stacks) {
        const it = st.slots[f];
        if (!it || it.state !== 'rest') continue;
        if (hi < st.x0 || lo >= st.x0 + PW) continue;
        const ja = Math.max(0, Math.floor((lo - st.x0) / SEGW)), jb = Math.min(NSEG - 1, Math.floor((hi - st.x0) / SEGW));
        for (let j = ja; j <= jb; j++) {
          if (it.pressed[j]) continue;
          it.pressed[j] = true;
          sfx('step', j);
          this._crumbs(st.x0 + (j + 0.5) * SEGW, yOf(f) - 0.08, it.id, 3);
        }
        if (it.pressed.every(Boolean)) this._drop(it, 2);
      }
    }

    /* ---------- tranches ---------- */
    /** la tranche quitte son étage : elle tombe d'un étage (ou jusqu'à l'assiette) */
    _drop(it, vy) {
      const st = it.stack, lv = this.lv;
      if (st.slots[it.f] === it) st.slots[it.f] = null;
      it.state = 'fall'; it.vy = vy || 2; it.pressed = [true, true, true, true]; it.fromF = it.f;
      it.targetF = it.f + 1;
      this.falling.push(it);
      this.drops++;
      this.score += CFG.points.drop;
      this._emit('onScore', this.score);
      sfx('fall');
    }

    _plateY(st) {
      let top = yOf(this.lv.nF);
      for (const p of st.plate) top -= p.th;
      return top;
    }

    _updateItems(dt) {
      const lv = this.lv;
      // enfoncement animé des morceaux foulés, rebond à l'atterrissage
      for (const st of this.stacks) {
        for (const it of st.slots) {
          if (!it) continue;
          for (let j = 0; j < NSEG; j++) it.sink[j] += ((it.pressed[j] ? 1 : 0) - it.sink[j]) * Math.min(1, dt * 22);
          if (it.land > 0) it.land = Math.max(0, it.land - dt * 5);
        }
        for (const it of st.plate) if (it.land > 0) it.land = Math.max(0, it.land - dt * 5);
      }
      for (let i = this.falling.length - 1; i >= 0; i--) {
        const it = this.falling[i], st = it.stack;
        it.vy += CFG.gravity * dt;
        it.y += it.vy * dt;
        const toPlate = it.targetF >= lv.nF;
        const yt = toPlate ? this._plateY(st) : yOf(it.targetF);
        this._crushUnder(it);
        if (it.y < yt) continue;
        // atterrissage
        it.y = yt;
        this.falling.splice(i, 1);
        it.land = 1;
        if (toPlate) {
          it.state = 'plated';
          st.plate.push(it);
          this.score += CFG.points.plate;
          this._poof(st.x0 + PW / 2, yt, 6);
          sfx('plate');
          this.shake = Math.max(this.shake, 0.35);
          this._text(st.x0 + PW / 2, yt - 0.9, '+' + CFG.points.plate, '#fff4a8');
          this._emit('onScore', this.score);
          this._emit('onProgress', this._done(), this._total());
          if (st.plate.length === st.total && !st.done) this._galetteDone(st);
        } else {
          const other = st.slots[it.targetF];
          it.f = it.targetF; it.state = 'rest'; it.pressed = [false, false, false, false]; it.sink = [1, 1, 1, 1];
          if (other && other.state === 'rest') {            // la tranche qui tombe bouscule celle du dessous
            st.slots[it.f] = null;
            this._drop(other, it.vy * 0.85);
          }
          st.slots[it.f] = it;
          this._poof(st.x0 + PW / 2, yt, 4);
          sfx('thud');
          this.shake = Math.max(this.shake, 0.18);
        }
      }
    }

    /** une tranche qui tombe écrase les ennemis qu'elle croise (ceux qui marchent sur la tranche qui part aussi) */
    _crushUnder(it) {
      const st = it.stack;
      let n = 0;
      for (const e of this.enemies) {
        if (e.dead) continue;
        const p = this._epos(e);
        if (p.x < st.x0 - 0.15 || p.x > st.x0 + PW + 0.15) continue;
        if (p.y - 0.95 > it.y || p.y < it.y - it.th - 0.1) continue;
        e.dead = true; e.deadT = 0; e.respawnT = this.lv.enemy.respawn; e.px = p.x; e.py = p.y;
        n++;
      }
      if (n) {
        const pts = CFG.points.crush * (n > 1 ? Math.pow(2, n - 1) * n : 1);
        this.score += pts; this.crushed += n;
        this._text(st.x0 + PW / 2, it.y - 1.2, '+' + pts, '#ffffff', n > 1 ? 1.15 : 1);
        this._emit('onScore', this.score);
        this._emit('onMood', 'wink', 700);
        sfx('splat');
        for (const e of this.enemies) if (e.dead && e.deadT === 0) this._burst(e.px, e.py - 0.5, 10);
      }
    }

    _galetteDone(st) {
      st.done = true;
      this.score += CFG.points.galette;
      this._emit('onScore', this.score);
      const cx = st.x0 + PW / 2, y = this._plateY(st);
      this._text(cx, y - 1.5, tr('galette.game.plateDone'), '#ffd34d', 1.2, 1.6);
      this._burst(cx, y - 0.4, 18, true);
      sfx('combo', 5);
      this._emit('onMood', 'wow', 800);
      if (this.stacks.every((s) => s.done)) this._win();
    }

    /* ---------- ennemis ---------- */
    _heroNode() {
      const h = this.hero, lv = this.lv;
      if (h.mode === 'floor') {
        const seg = lv.seg(h.f, h.x);
        const c = Math.max(seg.x0, Math.min(seg.x1, Math.round(h.x)));
        return { f: h.f, c };
      }
      const l = h.lad, mid = (yOf(l.f) + yOf(l.f + 1)) / 2;
      return h.y < mid ? { f: l.f, c: l.c } : { f: l.f + 1, c: l.c };
    }

    /** le coin d'apparition le plus éloigné de Micheline, ou null si tous sont trop près (on attendra qu'elle s'éloigne) */
    _spawnPoint() {
      const lv = this.lv;
      let best = null, bd = CFG.spawnSafe - 1e-9;
      for (const sp of lv.spawns) {
        const d = this.dmap[sp.f * lv.cols + sp.c] + Math.random() * 0.5;
        if (d > bd) { bd = d; best = sp; }
      }
      return best;
    }

    _spawnEnemy(kind, sp, k) {
      const lv = this.lv;
      const e = {
        kind, at: { f: sp.f, c: sp.c }, from: { f: sp.f, c: sp.c }, to: { f: sp.f, c: sp.c }, prev: null, p: 1, len: 1, vert: false,
        speed: lv.enemy.speed * rand(0.94, 1.06) * (kind === 'goeland' ? 1.06 : kind === 'crabe' ? 0.95 : 1),
        wander: kind === 'goeland' ? 0.4 : kind === 'crabe' ? 0.28 : 0.14,
        face: sp.c < lv.cols / 2 ? 1 : -1, anim: Math.random(), stun: 0, dead: false, deadT: 0, respawnT: 0, k, enter: 0.35,
      };
      this.enemies.push(e);
      return e;
    }

    _epos(e) {
      const a = e.from, b = e.to, p = Math.min(1, e.p);
      if (e.vert) return { x: a.c, y: yOf(a.f) + (yOf(b.f) - yOf(a.f)) * p };
      return { x: a.c + (b.c - a.c) * p, y: yOf(a.f) };
    }

    _pickNext(e) {
      const lv = this.lv, at = e.at;
      const nb = lv.nbrs(at.f, at.c);
      if (!nb.length) return;
      let cand = nb.filter((n) => !(e.prev && n.f === e.prev.f && n.c === e.prev.c));
      if (!cand.length) cand = nb;
      let pick = null;
      if (Math.random() < e.wander) pick = pickOf(cand);
      else {
        let bd = Infinity;
        for (const n of cand) {
          const d = this.dmap[n.f * lv.cols + n.c] + Math.random() * 0.01;
          if (d < bd) { bd = d; pick = n; }
        }
      }
      e.prev = at;
      e.from = at; e.to = { f: pick.f, c: pick.c }; e.p = 0; e.len = pick.len; e.vert = pick.vert;
      if (!pick.vert) e.face = pick.c > at.c ? 1 : -1;
    }

    _updateEnemies(dt) {
      const lv = this.lv;
      // carte des distances jusqu'à Micheline (recalculée quand elle change de case)
      const hn = this._heroNode(), key = hn.f * lv.cols + hn.c;
      if (key !== this.dkey) { this.dkey = key; lv.dist(hn.f, hn.c, this.dmap); }
      // arrivées échelonnées, jamais sous le nez de Micheline
      for (let i = this.enemyQ.length - 1; i >= 0; i--) {
        const q = this.enemyQ[i];
        q.t -= dt;
        if (q.t > 0) continue;
        const sp = this._spawnPoint();
        if (sp) { this._spawnEnemy(q.kind, sp, q.k); this.enemyQ.splice(i, 1); } else q.t = 0.25;
      }
      for (const e of this.enemies) {
        e.anim += dt * 3.2;
        if (e.enter > 0) e.enter -= dt;
        if (e.dead) {
          e.deadT += dt;
          e.respawnT -= dt;
          if (e.respawnT <= 0) this._respawn(e);
          continue;
        }
        if (e.stun > 0) { e.stun -= dt; continue; }
        if (e.p >= 1) { e.at = e.to; e.p = 1; this._pickNext(e); }
        e.p += dt * e.speed * (e.vert ? CFG.ladderK : 1) / e.len;
        if (e.p >= 1) { e.p = 1; e.at = e.to; }
      }
    }

    _respawn(e) {
      // on réapparaît dans le coin le plus éloigné de Micheline, mais pas sous son nez
      const best = this._spawnPoint();
      if (!best) { e.respawnT = 0.25; return; }
      e.at = { f: best.f, c: best.c }; e.from = { f: best.f, c: best.c }; e.to = { f: best.f, c: best.c }; e.prev = null; e.p = 1; e.vert = false;
      e.dead = false; e.stun = 0; e.enter = 0.4;
    }

    /* ---------- poivre ---------- */
    pepper() {
      if (this.mode !== 'play' || this.paused) return false;
      const h = this.hero;
      if (h.throwT > 0) return false;
      if (this.peppers <= 0) { sfx('empty'); this._emit('onPepper', 0, true); return false; }
      this.peppers--;
      this._emit('onPepper', this.peppers, false);
      h.throwT = CFG.pepperPause; h.throwK = 0; h.exit = null;
      // la zone devant Micheline
      let x0, x1, y0, y1;
      const R = CFG.range;
      if (h.mode === 'floor') {
        if (h.aim === LEFT) { x0 = h.x - R; x1 = h.x + 0.2; } else { x0 = h.x - 0.2; x1 = h.x + R; }
        y0 = h.y - 1.4; y1 = h.y + 0.1;
      } else {
        x0 = h.x - 0.6; x1 = h.x + 0.6;
        if (h.aim === UP) { y0 = h.y - R - 0.4; y1 = h.y - 0.4; } else { y0 = h.y - 0.3; y1 = h.y + R; }
      }
      let n = 0;
      for (const e of this.enemies) {
        if (e.dead || e.stun > 0 || e.enter > 0) continue;
        const p = this._epos(e), cy = p.y - 0.5;
        if (p.x >= x0 && p.x <= x1 && cy >= y0 && cy <= y1) { e.stun = this.lv.enemy.stun; n++; this._stars(p.x, p.y - 1.0); }
      }
      this._pepperCloud(h);
      sfx('pepper');
      if (n) { sfx('stun'); this._text(h.x, h.y - 2.1, tr(n > 1 ? 'galette.game.sneezeN' : 'galette.game.sneeze', { n }), '#ffffff', 1); }
      return true;
    }

    /* ---------- bonus ---------- */
    _updateBonus(dt) {
      const lv = this.lv, h = this.hero;
      if (this.bonus) {
        const b = this.bonus;
        b.life -= dt; b.t += dt;
        if (b.life <= 0) { this.bonus = null; this.bonusT = rand(14, 22); return; }
        const hy = h.y, d = Math.abs(h.x - b.x), dy = Math.abs(hy - b.y);
        if (d < 0.7 && dy < 0.9) this._takeBonus(b);
      } else {
        this.bonusT -= dt;
        if (this.bonusT > 0 || this.time < 8) return;
        // un emplacement de plancher libre, loin de Micheline et hors des piles
        for (let tries = 0; tries < 30; tries++) {
          const f = (Math.random() * lv.nF) | 0, segs = lv.floors[f], s = pickOf(segs);
          const c = s.x0 + ((Math.random() * (s.x1 - s.x0 + 1)) | 0);
          if (Math.abs(c - h.x) < 3.5 && Math.abs(f - h.f) < 2) continue;
          if (this.stacks.some((st) => st.s <= f && c >= st.x0 - 0.2 && c <= st.x0 + PW + 0.2)) continue;
          const kinds = this.peppers <= 1 ? ['poivre', 'poivre', 'bolee', 'kouign'] : ['bolee', 'kouign', 'poivre'];
          this.bonus = { kind: pickOf(kinds), x: c, y: yOf(f), f, life: 11, t: 0 };
          break;
        }
        if (!this.bonus) this.bonusT = 3;
      }
    }

    _takeBonus(b) {
      this.bonus = null; this.bonusT = rand(16, 24); this.bonuses++;
      let pts, label;
      if (b.kind === 'poivre') { this.peppers = Math.min(CFG.maxPeppers, this.peppers + 3); pts = CFG.points.pepperPot; label = tr('galette.game.pickPepper'); }
      else if (b.kind === 'bolee') { this.peppers = Math.min(CFG.maxPeppers, this.peppers + 1); pts = CFG.points.cider; label = tr('galette.game.pickCider'); }
      else { pts = CFG.points.kouign; label = tr('galette.game.pickKouign'); }
      this.score += pts;
      this._emit('onScore', this.score);
      this._emit('onPepper', this.peppers, false);
      this._text(b.x, b.y - 1.8, '+' + pts, '#ffd34d', 1.1);
      this._text(b.x, b.y - 2.4, label, '#ffffff', 0.9, 1.3);
      this._burst(b.x, b.y - 0.6, 10, true);
      this._emit('onMood', 'wow', 700);
      sfx('bonus');
    }

    /* ---------- contact avec un ennemi ---------- */
    _checkHit() {
      const h = this.hero;
      if (h.inv > 0) return;
      for (const e of this.enemies) {
        if (e.dead || e.stun > 0 || e.enter > 0) continue;
        const p = this._epos(e);
        if (Math.abs(p.x - h.x) < 0.52 && Math.abs(p.y - h.y) < 0.8) { this._hurt(); return; }
      }
    }

    _hurt() {
      this.mode = 'dying'; this.dieT = 1.45;
      this.lives--; this.lostThisLevel++;
      this.hero.anim = 0; this.releaseKeys();
      this._emit('onLives', this.lives, this.maxLives, true);
      this._emit('onMood', 'ouch', 1400);
      sfx('hurt');
      this.shake = 0.6;
      if (this.lives <= 0) this._emit('onBanner', tr('result.lose'), tr('galette.game.lostSub'), 1500);
    }

    _afterDeath() {
      if (this.lives <= 0) { this.mode = 'lost'; this.endT = 0.9; sfx('lose'); return; }
      this._resetActors(false);
      this.mode = 'play';
      this._emit('onBanner', tr('common.retry'), trn('hud.lives', this.lives), 900);
      this._emit('onMood', 'normal', 600);
    }

    _win() {
      if (this.mode !== 'play') return;
      this.mode = 'won'; this.endT = 2.4; this.releaseKeys();
      this.hero.anim = 0;
      const bonus = CFG.points.level + Math.max(0, Math.round((150 - this.time) * 8));
      this.timeBonus = bonus;
      this.score += bonus;
      this._emit('onScore', this.score);
      this._emit('onBanner', tr('result.win'), tr('galette.game.winSub'), 2200);
      this._emit('onMood', 'wow', 2400);
      this._burst(this.hero.x, this.hero.y - 1, 24, true);
      sfx('win');
    }

    _finish() {
      if (this.endSent) return;
      this.endSent = true;
      const lv = this.lv, win = this.mode === 'won';
      const stars = !win ? 0 : this.lostThisLevel === 0 ? 3 : this.lostThisLevel === 1 ? 2 : 1;
      const lives = win ? Math.min(this.maxLives, this.lives + 1) : 0;
      this._emit('onEnd', {
        galette: true, win, stars, round: this.round, levelId: lv.id, place: lv.name, tier: lv.tier, scene: lv.scene,
        score: this.score, lives, livesLeft: this.lives, lostThisLevel: this.lostThisLevel,
        galettes: this.stacks.length, items: this._done(), total: this._total(), crushed: this.crushed, seconds: Math.round(this.time), timeBonus: this.timeBonus || 0,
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
        if (p.rot !== undefined) p.rot += (p.vr || 0) * dt;
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.age += dt; t.y -= 0.9 * dt;
        if (t.age >= t.life) this.texts.splice(i, 1);
      }
    }
    _text(x, y, text, color, k, life) {
      this.texts.push({ x, y, text, color: color || '#fff', k: k || 1, age: 0, life: life || 1.0 });
      if (this.texts.length > 12) this.texts.shift();
    }
    _crumbs(x, y, id, n) {
      const col = { galette: '#b98238', galette_haut: '#d29a45', jambon: '#f79aa3', fromage: '#ffd23a', oeuf: '#ffffff' }[id] || '#d29a45';
      for (let i = 0; i < n; i++) this.parts.push({ kind: 'dot', x, y, vx: rand(-1.4, 1.4), vy: rand(-3.2, -1.2), g: 14, life: rand(0.3, 0.5), age: 0, r: rand(0.04, 0.07), color: col });
    }
    _poof(x, y, n) {
      for (let i = 0; i < n; i++) this.parts.push({ kind: 'puff', x: x + rand(-1.4, 1.4), y: y - 0.1, vx: rand(-1.2, 1.2), vy: rand(-0.6, -0.1), life: rand(0.35, 0.6), age: 0, r: rand(0.12, 0.22), color: 'rgba(255,248,232,' });
    }
    _burst(x, y, n, gold) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU), s = rand(1.5, 4.5);
        this.parts.push({ kind: i % 3 ? 'dot' : 'star', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 1.5, g: 9, life: rand(0.5, 0.95), age: 0, r: rand(0.06, 0.13), rot: rand(0, TAU), vr: rand(-6, 6), color: gold ? pickOf(['#ffd34d', '#fff4a8', '#ffffff', '#ff8a5e']) : pickOf(['#e23b2e', '#ffd34d', '#fff']) });
      }
    }
    _stars(x, y) {
      for (let i = 0; i < 5; i++) this.parts.push({ kind: 'star', x: x + rand(-0.3, 0.3), y, vx: rand(-1, 1), vy: rand(-2.5, -0.8), g: 6, life: 0.6, age: 0, r: 0.1, rot: rand(0, TAU), vr: 5, color: '#ffd34d' });
    }
    _pepperCloud(h) {
      const n = 16;
      for (let i = 0; i < n; i++) {
        const k = i / n;
        let x, y, vx = 0, vy = 0;
        if (h.mode === 'floor') {
          const d = h.aim === LEFT ? -1 : 1;
          x = h.x + d * (0.5 + k * CFG.range * 0.8); y = h.y - 0.7 + rand(-0.35, 0.35); vx = d * rand(0.5, 2); vy = rand(-0.4, 0.4);
        } else {
          const d = h.aim === UP ? -1 : 1;
          x = h.x + rand(-0.3, 0.3); y = h.y + d * (0.5 + k * CFG.range * 0.8); vy = d * rand(0.5, 2); vx = rand(-0.4, 0.4);
        }
        this.parts.push({ kind: 'puff', x, y, vx, vy, life: rand(0.45, 0.8), age: 0, r: rand(0.14, 0.3), color: i % 2 ? 'rgba(120,100,84,' : 'rgba(235,225,205,', grow: 1.6 });
      }
    }

    /* ------------------------------------------------------------------
       Dessin
       ------------------------------------------------------------------ */
    render(ctx) {
      const host = this.host, lv = this.lv;
      if (!lv) return;
      const W = host.W, H = host.H, dpr = host.dpr, u = this.u, ox = this.ox, oy = this.oy;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      if (this.shake > 0.01) { const s = this.shake * this.shake * 10; ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }
      if (host.scene) host.scene.draw(ctx, this.t); else { ctx.fillStyle = '#9fb6d8'; ctx.fillRect(0, 0, W, H); }
      const th = A.THEMES[lv.scene] || A.THEMES.cancale;
      ctx.fillStyle = th.veil; ctx.fillRect(0, 0, W, H);
      if (this.static) ctx.drawImage(this.static, 0, 0, W, H);

      // tranches posées (et celles qui sont sur les assiettes)
      for (const st of this.stacks) {
        for (const it of st.plate) this._drawItem(ctx, it, st, it.y);
        for (const it of st.slots) if (it) this._drawItem(ctx, it, st, it.y);
      }
      for (const it of this.falling) this._drawItem(ctx, it, it.stack, it.y);

      // bonus
      if (this.bonus) this._drawBonus(ctx, this.bonus);

      // personnages, du fond vers l'avant
      const list = [];
      for (const e of this.enemies) list.push({ y: this._epos(e).y, e });
      list.push({ y: this.hero.y + 0.01, hero: true });
      list.sort((a, b) => a.y - b.y);
      for (const o of list) { if (o.hero) this._drawHero(ctx); else this._drawEnemy(ctx, o.e); }

      this._drawFx(ctx);
      ctx.restore();
    }

    _drawItem(ctx, it, st, y) {
      const sp = A.sprites['ing_' + it.id];
      if (!sp) return;
      const u = this.u, cx = this.ox + (st.x0 + PW / 2) * u, by = this.oy + y * u;
      const land = it.land > 0 ? Math.sin(it.land * Math.PI) * 0.06 : 0;
      const resting = it.state === 'rest';
      if (!resting || it.sink.every((s) => s < 0.02)) {
        if (land) { ctx.save(); ctx.translate(cx, by); ctx.scale(1 + land, 1 - land * 1.4); ctx.translate(-cx, -by); A.blit(ctx, sp, cx, by, 1); ctx.restore(); }
        else A.blit(ctx, sp, cx, by, 1);
        return;
      }
      // quatre morceaux, chacun plus ou moins enfoncé
      const px = A.u * A.dpr, m = (sp.w - PW) / 2;           // marge de chaque côté, en cases
      const x0 = cx - sp.ax * u, y0 = by - sp.ay * u;
      for (let j = 0; j < NSEG; j++) {
        const a = j === 0 ? 0 : m + j * SEGW, b = j === NSEG - 1 ? sp.w : m + (j + 1) * SEGW;
        ctx.drawImage(sp.c, a * px, 0, (b - a) * px, sp.c.height, x0 + a * u, y0 + it.sink[j] * CFG.dip * u, (b - a) * u, sp.h * u);
      }
    }

    _drawBonus(ctx, b) {
      const u = this.u, x = this.ox + b.x * u, y = this.oy + b.y * u;
      if (b.life < 3 && Math.floor(b.t * 8) % 2) return;                     // clignote avant de disparaître
      const sp = A.sprites.bonus && A.sprites.bonus[b.kind];
      if (!sp) return;
      const bob = Math.sin(b.t * 5) * 0.06;
      // ombre
      ctx.fillStyle = 'rgba(8,16,44,.25)'; ctx.beginPath(); ctx.ellipse(x, y, u * 0.36, u * 0.08, 0, 0, TAU); ctx.fill();
      A.blit(ctx, sp, x, y - bob * u, 1);
    }

    _drawHero(ctx) {
      const h = this.hero, S = A.sprites.hero, u = this.u;
      if (!S) return;
      let key;
      if (this.mode === 'dying') key = 'ouch';
      else if (this.mode === 'won') key = 'win' + (Math.floor(h.anim * 6) % 4);
      else if (this.mode === 'lost') key = 'ouch';
      else if (h.throwT > 0) key = (h.aim === LEFT ? 'throwL' : 'throwR') + Math.min(3, Math.floor(h.throwK * 4));
      else if (h.mode === 'ladder') key = 'climb' + (Math.floor(h.anim * 4) % 4);
      else if (h.moving) key = 'walk' + (Math.floor(h.anim * 8) % 8);
      else key = h.blink > 0 ? 'blink' : 'idle';
      if (h.inv > 0 && this.mode === 'play' && Math.floor(this.t * 12) % 2) return;       // clignote après une vie perdue
      const x = this.ox + h.x * u;
      let y = this.oy + h.y * u;
      if (this.mode === 'dying') y -= Math.sin(Math.min(1, (1.45 - this.dieT) / 0.5) * Math.PI) * u * 0.5;
      // ombre
      if (h.mode === 'floor') { ctx.fillStyle = 'rgba(8,16,44,.22)'; ctx.beginPath(); ctx.ellipse(x, y + 0.02 * u, u * 0.42, u * 0.07, 0, 0, TAU); ctx.fill(); }
      A.blit(ctx, S[key], x, y, 1);
    }

    _drawEnemy(ctx, e) {
      const S = A.sprites.enemy, u = this.u;
      if (!S) return;
      const p = this._epos(e), x = this.ox + p.x * u, y = this.oy + p.y * u;
      const frame = Math.floor(e.anim * 6) % 6;
      const sp = S[e.kind + (e.face < 0 ? 'L' : 'R') + (e.stun > 0 ? 0 : frame)];
      if (!sp) return;
      if (e.dead) {
        const k = Math.min(1, e.deadT / 0.18);
        if (e.deadT > 0.9) return;
        ctx.save(); ctx.globalAlpha = Math.max(0, 1 - Math.max(0, e.deadT - 0.5) / 0.4);
        ctx.translate(x, y); ctx.scale(1 + 0.35 * k, 1 - 0.8 * k); ctx.translate(-x, -y);
        A.blit(ctx, sp, x, y, 1);
        ctx.restore();
        return;
      }
      if (e.enter > 0) ctx.globalAlpha = 1 - e.enter / 0.35;
      if (e.stun > 0) {
        const wob = Math.sin(this.t * 22) * 0.025 * u;
        ctx.save(); ctx.translate(wob, 0);
        if (e.stun < 1.2 && Math.floor(this.t * 10) % 2) ctx.globalAlpha = 0.6;
        A.blit(ctx, sp, x, y, 1);
        ctx.restore();
        // trois étoiles qui tournent au-dessus de la tête
        const hy = y - 1.25 * u;
        for (let i = 0; i < 3; i++) {
          const a = this.t * 5 + i * TAU / 3;
          D.star(ctx, x + Math.cos(a) * 0.32 * u, hy + Math.sin(a) * 0.1 * u, u * 0.1, u * 0.045, 5, a);
          ctx.fillStyle = '#ffd34d'; ctx.fill(); ctx.lineWidth = Math.max(1, u * 0.025); ctx.strokeStyle = INK; ctx.stroke();
        }
      } else {
        A.blit(ctx, sp, x, y, 1);
      }
      ctx.globalAlpha = 1;
    }

    _drawFx(ctx) {
      const u = this.u, ox = this.ox, oy = this.oy;
      for (const p of this.parts) {
        const k = p.age / p.life, x = ox + p.x * u, y = oy + p.y * u;
        if (p.kind === 'puff') {
          const r = p.r * u * (1 + k * (p.grow || 0.8));
          ctx.fillStyle = p.color + (0.8 * (1 - k)) + ')';
          ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        } else if (p.kind === 'star') {
          ctx.globalAlpha = 1 - k * k;
          D.star(ctx, x, y, p.r * u * 1.4, p.r * u * 0.6, 5, p.rot);
          ctx.fillStyle = p.color; ctx.fill(); ctx.lineWidth = Math.max(1, u * 0.02); ctx.strokeStyle = INK; ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          ctx.globalAlpha = 1 - k * k;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(x, y, p.r * u, 0, TAU); ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const t of this.texts) {
        const k = t.age / t.life, a = k < 0.1 ? k / 0.1 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
        const size = Math.round(u * 0.62 * t.k);
        ctx.globalAlpha = Math.max(0, a);
        ctx.font = size + 'px ' + FONT;
        ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size * 0.22); ctx.strokeStyle = INK;
        ctx.strokeText(t.text, ox + t.x * u, oy + t.y * u);
        ctx.fillStyle = t.color; ctx.fillText(t.text, ox + t.x * u, oy + t.y * u);
        ctx.globalAlpha = 1;
      }
    }

    /** état résumé (tests) */
    snapshot() {
      const h = this.hero;
      return {
        mode: this.mode, round: this.round, score: this.score, lives: this.lives, peppers: this.peppers,
        hero: h && { x: +h.x.toFixed(2), y: +h.y.toFixed(2), f: h.f, mode: h.mode },
        enemies: this.enemies.map((e) => { const p = this._epos(e); return { kind: e.kind, x: +p.x.toFixed(2), y: +p.y.toFixed(2), stun: +e.stun.toFixed(1), dead: e.dead }; }),
        done: this._done(), total: this._total(), falling: this.falling.length,
      };
    }
  }

  MG.GaletteGame = GaletteGame;
})();
