/* Curl'Breizh (jeu 5) — le moteur : Micheline lance une pierre sur la glace, et il faut viser, donner la bonne intensité, puis brosser devant la pierre pour la guider.
   Une pierre = quatre temps :
     1. on VISE (← →) : mais Micheline respire, et la ligne de visée suit son souffle ; OK fixe la visée à l'instant où l'on appuie (le plus calme est le meilleur) ;
     2. on donne l'INTENSITÉ : une jauge monte et descend, OK la fige et lance la pierre (↓ revient à la visée) ;
     3. la pierre GLISSE : ← et → font brosser d'un côté ou de l'autre (la pierre est tirée vers le côté brossé), ↑ brosse des deux côtés (elle va plus loin) ;
        les brosseurs se fatiguent : l'endurance se vide quand on brosse, et revient à chaque pierre ;
     4. on regarde où elle s'est arrêtée, et on passe à la suivante.
   Les pierres restent sur la glace : on marque selon les cercles de la maison, et une pierre qui en chasse une autre rapporte une prime.
   Le moteur partage le canevas du jeu 1 (SliceGame.ext), comme ceux des jeux 2 à 4 ; les règles et la physique sont dans levels.js, le dessin dans art.js. */
(function () {
  'use strict';
  const MG = window.MG;
  const C = MG.curling, T = C.art, U = MG.util, D = MG.draw, TAU = U.TAU, INK = D.INK;
  const { G, CFG, DEG, TEE, RINGS } = C;
  const sfx = (name, a, b, c) => { const au = MG.audio; if (au && au[name]) au[name](a, b, c); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOf = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp = U.clamp;
  const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
  const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
  const easeOut = (k) => 1 - Math.pow(1 - clamp01(k), 3);

  const READY_TIME = 1.9;                                   // le survol d'arrivée, avant la première pierre
  const RESULT_HOLD = 1.7, RESULT_SKIP = 0.55;              // on regarde où la pierre s'est arrêtée (OK passe plus vite)
  const GAUGE_GRACE = 0.16;                                 // un OK trop rapide après la visée ne lance pas la pierre
  const THROWER_X = -0.42, THROWER_Y = -0.55;               // Micheline, un peu à gauche de la ligne pour ne pas cacher la pierre
  const SWEEP_X = 1.0, SWEEP_WAIT_Y = 1.9;                  // les brosseurs attendent de chaque côté de la piste
  const AIM_NUDGE = 0.45 * DEG, AIM_SLOW = 0.3;             // un appui bref décale la visée de 0,45° ; en le tenant, ça accélère
  const END_WIN = 2.8, END_LOSE = 2.3;
  const FIREWORK = ['#ffd34d', '#fff4a8', '#ffffff', '#ff8a5e', '#8fe9f5', '#a8f09a'];
  const ZONE_COLORS = { out: '#ff8a78', between: '#ffe28a', 0: '#27b655', 1: '#5fd283', 2: '#92e0a6', 3: '#bdeccb' };

  /** la jauge, le souffle… : des morceaux de texte qui vont à la ligne dans une largeur donnée */
  function wrapLines(ctx, text, size, maxW) {
    ctx.font = Math.round(size) + 'px ' + T.FONT;
    const words = text.split(' '), lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (cur && ctx.measureText(test).width > maxW) { lines.push(cur); cur = w; } else cur = test;
    }
    if (cur) lines.push(cur);
    return lines;
  }

  class CurlingGame {
    constructor(host, hooks) {
      this.host = host;
      this.hooks = hooks || {};
      this.isCurling = true;
      this.mode = 'idle'; this.paused = false; this.endSent = false; this.endT = 0;
      this.lv = null; this.run = null; this.round = 1; this.scene = 'cancale';
      this.ins = { t: 70, b: 8, l: 8, r: 8 };
      this.t = 0; this.time = 0;
      this.cam = new T.Cam(); this.pose = {}; this.poseA = null; this.poseH = null; this.focus = 1;
      this.phase = 'aim'; this.phaseT = 0;
      this.keys = [false, false, false, false]; this.hold = [0, 0, 0, 0]; this.ignore = [false, false, false, false];
      this.bt = 0; this.gt = 0; this.aim = 0; this.locked = 0; this.reach = 0; this.zones = null; this.mark = null; this.gnow = 0;
      this.thr = { x: THROWER_X, y: THROWER_Y, crouch: 0.7, cheer: 0, sad: 0, lean: 0 };
      this.sw = [{ x: -SWEEP_X, y: SWEEP_WAIT_Y, run: 0, scrub: 0, moving: false }, { x: SWEEP_X, y: SWEEP_WAIT_Y, run: 0.5, scrub: 0, moving: false }];
      this.parts = []; this.texts = []; this.shake = 0; this.flashT = 0; this.moodT = 0;
      this.lay = null; this.static = null; this.slideOn = false;
      this.reached = false; this.verdict = null; this.lastClack = -9; this.padBrush = false;
    }

    _emit(name, a, b, c, d) {
      const h = this.hooks[name];
      if (!h) return;
      try { h(a, b, c, d); } catch (err) { if (!this._hookWarned) { this._hookWarned = true; console.error('Erreur dans l’interface (' + name + ')', err); } }
    }

    /* ------------------------------------------------------------------
       Mise en place d'une manche
       ------------------------------------------------------------------ */
    /** round : 1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on refait le tour, en plus dur */
    start(round) {
      const lv = C.round(round || 1);
      this._slideStop();
      this.lv = lv; this.round = lv.round; this.scene = lv.scene;
      this.host.setScene(lv.scene);
      this.run = new C.Run(lv);
      this.t = 0; this.time = 0; this.bt = 0; this.gt = 0;
      this.mode = 'ready'; this.readyT = READY_TIME; this.paused = false; this.endSent = false; this.endT = 0;
      this.phase = 'aim'; this.phaseT = 0;
      this.aim = 0; this.locked = 0; this.reach = 0; this.zones = null; this.mark = null; this.gnow = 0;
      this.keys.fill(false); this.hold.fill(0); this.ignore.fill(false); this.padBrush = false;
      this.parts.length = 0; this.texts.length = 0; this.shake = 0; this.flashT = 0; this.moodT = 0;
      this.thr = { x: THROWER_X, y: THROWER_Y, crouch: 0.7, cheer: 0, sad: 0, lean: 0 };
      this.sw = [{ x: -SWEEP_X, y: SWEEP_WAIT_Y, run: 0, scrub: 0, moving: false }, { x: SWEEP_X, y: SWEEP_WAIT_Y, run: 0.5, scrub: 0, moving: false }];
      this.focus = 1; this.reached = false; this.verdict = null;
      this.layout();
      this._emit('onScore', 0);
      this._emit('onLives', lv.stones, lv.stones, false);
      this._progress();
      this._action();
      this._emit('onBanner', lv.name, lv.place + ' · ' + lv.target + ' points', 1500);
      this._emit('onMood', 'normal', 700);
      sfx('tick');
    }

    /** barre du HUD : les points sur l'objectif */
    _progress() {
      const run = this.run, lv = this.lv;
      this._emit('onProgress', run.score, lv.target, run.score + '/' + lv.target);
    }
    /** le texte du bouton d'action tactile suit la phase : Fixer la visée, Lancer, puis Brosse */
    _action() {
      this._emit('onAction', this.phase === 'power' ? 'Lancer' : this.phase === 'aim' || this.mode === 'ready' ? 'Fixer' : this.phase === 'slide' ? 'Brosse' : this.phase === 'result' ? 'Suite' : 'OK');
    }
    /** l'interface a retracé le bouton (l'écran a changé de taille) : on lui redonne son mot */
    refreshAction() { this._action(); }

    /* ------------------------------------------------------------------
       Dimensions : la piste au centre, les cadrans sur les côtés (grand écran) ou en bandeau dessous (écran étroit ou en hauteur)
       ------------------------------------------------------------------ */
    onResize() { this.layout(); }
    setInsets(ins) { this.ins = Object.assign({ t: 70, b: 8, l: 8, r: 8 }, ins); this.layout(); }

    layout() {
      const host = this.host, lv = this.lv;
      if (!lv) return;
      const W = host.W, H = host.H, ins = this.ins;
      const top = Math.max(ins.t, (host.hudBottom || 0) + 6);
      const aw = Math.max(60, W - ins.l - ins.r), ah = Math.max(60, H - top - ins.b);
      const area = { x: ins.l, y: top, w: aw, h: ah }, GAP = 12, DOCK_MIN = 125;
      const lay = { area, mode: 'wide' };
      let vp, poseA, poseH;
      // la piste a sa colonne, à peu près aussi large que haute ; ce qui reste de chaque côté porte les cadrans. S'il n'y a pas la place, les cadrans passent sous la piste, en bandeau
      let colW = Math.min(ah, aw - 2 * (DOCK_MIN + GAP));
      if (colW >= Math.max(150, ah * 0.58)) {
        const dockW = Math.min(330, (aw - colW) / 2 - GAP), cx = area.x + aw / 2, c = clamp(Math.min(dockW / 10, ah / 17), 9, 26);
        colW = aw - 2 * (dockW + GAP);
        vp = { x: cx - colW / 2, y: area.y, w: colW, h: ah };
        poseA = T.fitPose(vp, T.AIM); poseH = T.fitPose(vp, T.HOUSE);
        lay.c = c; lay.clip = vp;
        lay.left = { x: vp.x - GAP - dockW, y: area.y + 6, w: dockW, h: ah - 12 };
        lay.right = { x: vp.x + vp.w + GAP, y: area.y + 6, w: dockW, h: ah - 12 };
        const titleH = c * 1.05, pad = c * 0.55;
        // dock de gauche : le souffle (ballon et pendule), puis, s'il reste de la place, les pierres déjà lancées et un conseil
        const L = lay.left, per = 4, cell = Math.min((L.w - c * 1.2) / per, c * 2.5), rows = Math.ceil(lv.stones / per);
        const R = clamp(Math.min((L.w - c * 1.4) / 2.35, (L.h - titleH - pad * 2) * 0.27), 15, 62);
        lay.balloon = { cx: L.x + L.w / 2, cy: L.y + titleH + pad + R * 1.1, R };
        const penBottom = lay.balloon.cy + R * 1.65, foot = L.y + L.h - pad;
        const boardH = rows * cell + c * 1.1, tipSize = c * 0.64;
        lay.board = null; lay.tip = null;
        let free = foot - penBottom - pad;
        if (cell >= 20 && free >= boardH + c * 0.4) { lay.board = { x: L.x + (L.w - cell * per) / 2, y: foot - rows * cell, cell, per, rows }; free -= boardH + c * 0.4; }
        if (tipSize >= 9.5 && free >= tipSize * 1.2 * 3) lay.tip = { x: L.x + c * 0.7, y: penBottom + pad + tipSize * 0.6, w: L.w - c * 1.4, size: tipSize, lines: Math.min(6, Math.floor(free / (tipSize * 1.2))) };
        // dock de droite : la jauge d'intensité (haute), et l'endurance des brosseurs
        const Rt = lay.right, gw = clamp(dockW * 0.17, 20, 40), gy0 = Rt.y + titleH + pad * 1.2, gy1 = Rt.y + Rt.h - c * 4.3;
        lay.gauge = { x: Rt.x + Rt.w / 2 - gw / 2, y: gy0, w: gw, h: clamp(gy1 - gy0, 48, 440), vertical: true };
        const sh = c * 0.8, sw = Math.min(Rt.w * 0.52, Rt.w - c * 6);
        lay.stam = { x: Rt.x + Rt.w / 2 - sw / 2, y: Rt.y + Rt.h - c * 1.9, w: sw, h: sh, label: { x: Rt.x + Rt.w / 2, y: Rt.y + Rt.h - c * 3.2 } };
      } else {
        lay.mode = 'strip';
        const stripH = clamp(Math.round(ah * 0.21), 74, 132), stripW = Math.min(aw, 660);
        vp = { x: area.x, y: area.y, w: aw, h: ah - stripH - 6 };
        poseA = T.fitPose(vp, T.AIM); poseH = T.fitPose(vp, T.HOUSE);
        lay.clip = vp;
        const S = { x: area.x + (aw - stripW) / 2, y: area.y + ah - stripH, w: stripW, h: stripH }, pad = Math.max(5, stripH * 0.1), R = stripH * 0.25;
        lay.c = Math.max(8, stripH * 0.2);
        lay.strip = S;
        lay.balloon = { cx: S.x + pad + R * 1.2, cy: S.y + pad + R * 1.05, R };
        const gx = lay.balloon.cx + R * 1.2 + pad * 2.4, gw = Math.max(40, S.x + S.w - pad - gx);
        const gh = stripH * 0.27;
        lay.gauge = { x: gx, y: S.y + stripH * 0.2, w: gw, h: gh, vertical: false };
        const sh = stripH * 0.17, off = sh * 1.4;
        lay.stam = { x: gx + off, y: S.y + stripH * 0.66, w: Math.max(30, gw - off * 2), h: sh };
      }
      lay.vp = vp;
      const hs = clamp(vp.h * 0.046, 14, 27);
      lay.hint = { x: vp.x + vp.w / 2, y: vp.y + vp.h - hs * 1.15, size: hs, maxW: Math.min(vp.w * 0.96, 560) };
      lay.unit = clamp(Math.min(vp.w, vp.h) * 0.05, 15, 32);
      this.lay = lay; this.poseA = poseA; this.poseH = poseH;
      this._buildStatic();
    }

    /** couche fixe : les panneaux de papier des cadrans (dessinée une fois par taille d'écran) */
    _buildStatic() {
      const host = this.host, dpr = host.dpr, W = Math.ceil(host.W * dpr), H = Math.ceil(host.H * dpr), lay = this.lay;
      let cv = this.static;
      if (!cv || cv.width !== W || cv.height !== H) { cv = this.static = document.createElement('canvas'); cv.width = W; cv.height = H; }
      const ctx = cv.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (lay.mode === 'wide') {
        T.drawPanel(ctx, lay.left.x, lay.left.y, lay.left.w, lay.left.h, lay.c, 'SOUFFLE');
        T.drawPanel(ctx, lay.right.x, lay.right.y, lay.right.w, lay.right.h, lay.c, 'INTENSITÉ');
      } else {
        const S = lay.strip, r = lay.c * 1.1;
        D.roundRect(ctx, S.x, S.y + 4, S.w, S.h, r); ctx.fillStyle = INK; ctx.fill();
        D.roundRect(ctx, S.x, S.y, S.w, S.h, r); ctx.fillStyle = '#fff8e6'; ctx.fill();
        ctx.lineWidth = Math.max(2, lay.c * 0.35); ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke();
      }
    }

    /* ------------------------------------------------------------------
       Entrées : ← → pour viser, OK pour fixer puis lancer, ← → ↑ pour brosser
       ------------------------------------------------------------------ */
    /** dir : 0 haut, 1 droite, 2 bas, 3 gauche ; repeat : vrai pour une répétition automatique du clavier */
    setKey(dir, down, repeat) {
      if (!(dir >= 0 && dir <= 3)) return;
      if (!down) { this.keys[dir] = false; this.hold[dir] = 0; this.ignore[dir] = false; return; }
      if (this.mode !== 'play' || this.paused) return;
      const was = this.keys[dir];
      this.keys[dir] = true;
      if (was || repeat) return;
      if (this.phase === 'aim' && (dir === 1 || dir === 3)) this._nudge(dir === 1 ? 1 : -1);
      else if (this.phase === 'power' && dir === 2 && this.phaseT > 0.1) { this._toAim(); sfx('nav'); }
    }
    releaseKeys() { this.keys.fill(false); this.hold.fill(0); this.ignore.fill(false); this.padBrush = false; }
    /** la touche d'action : fixer la visée, puis lancer */
    pepper() {
      if (this.paused) return false;
      if (this.mode === 'ready') { this.readyT = Math.min(this.readyT, 0.01); return true; }
      if (this.mode !== 'play') return false;
      if (this.phase === 'aim') { this._lockAim(); return true; }
      if (this.phase === 'power') { if (this.phaseT < GAUGE_GRACE) return false; this._throw(); return true; }
      if (this.phase === 'result' && this.phaseT > RESULT_SKIP) { this._nextStone(); return true; }
      if (this.phase === 'slide') { this.padBrush = true; return true; }                 // le bouton tactile « Brosse » : tenu, il brosse des deux côtés
      return false;
    }
    /** le bouton d'action est relâché */
    pepperUp() { this.padBrush = false; }
    action() { return this.pepper(); }
    _nudge(sgn) { this.aim = clamp(this.aim + sgn * AIM_NUDGE, -CFG.aimMax, CFG.aimMax); }

    pause() {
      if (this.mode === 'play' || this.mode === 'ready') this.paused = true;
      this.releaseKeys();
      this._slideStop();
    }
    resume() { this.paused = false; this.host._last = 0; this._slideSync(); }

    /* ------------------------------------------------------------------
       Les phases d'une pierre
       ------------------------------------------------------------------ */
    _toAim() { this.phase = 'aim'; this.phaseT = 0; this._action(); }
    /** la visée est fixée à l'instant où l'on appuie : l'angle voulu, plus ce que le souffle y ajoute à ce moment-là */
    _lockAim() {
      const lv = this.lv;
      this.locked = clamp(this.aim + C.swayAt(this.bt, lv), -CFG.aimMax * 1.5, CFG.aimMax * 1.5);
      this.phase = 'power'; this.phaseT = 0; this.gt = 0; this.gnow = 0;
      this._zones();
      this._action();
      sfx('clock');
    }
    /** les couleurs de la jauge pour la visée fixée : où la pierre s'arrêterait, de la plus courte à la plus longue portée */
    _zones() {
      const lv = this.lv, N = 120, z = [];
      let best = 9, bestG = 0.5, cur = null;
      for (let i = 0; i <= N; i++) {
        const g = i / N, l = this._land(this.locked, C.reachOf(g));
        const col = l.kind === 'house' ? ZONE_COLORS[l.ring] : ZONE_COLORS[l.kind === 'between' ? 'between' : 'out'];
        if (cur && cur.color === col) cur.b = g; else { cur = { a: g, b: g, color: col }; z.push(cur); }
        const d = Math.hypot(l.x, l.y - TEE);
        if (l.kind !== 'out' && d < best) { best = d; bestG = g; }
      }
      for (let i = 0; i < z.length; i++) { if (i + 1 < z.length) z[i].b = z[i + 1].a; }
      z[z.length - 1].b = 1;
      this.zones = z; this.mark = best < 1.6 ? bestG : null;
    }
    /** où s'arrête (sans brossage) une pierre qui part au cap angle avec la portée s */
    _land(angle, s) {
      const p = C.pathPoint(angle, this.lv.curl, s), out = { x: p.x, y: p.y, ring: -1, kind: 'out' };
      if (Math.abs(p.x) + G.sr >= G.half || p.y - G.sr > G.back) return out;
      if (p.y < G.hog) { out.kind = 'short'; return out; }
      out.ring = C.ringAt(p.x, p.y);
      out.kind = out.ring < 0 ? 'between' : 'house';
      return out;
    }
    /** OK sur la jauge : l'intensité est fixée, Micheline s'élance */
    _throw() {
      this.reach = C.reachOf(this.gnow);
      this.phase = 'lunge'; this.phaseT = 0;
      this.ignore = this.keys.slice();                      // une flèche déjà tenue ne brosse pas : il faut la relâcher puis la reprendre
      this._action();
      sfx('clock');
    }
    _release() {
      const run = this.run, st = run.throwStone(this.locked, this.reach);
      if (!st) return;
      this.phase = 'slide'; this.phaseT = 0;
      this._emit('onLives', run.left, this.lv.stones, true);
      this._action();
      this._puff(0, G.rel, 5, 0.6);
      this.shake = Math.max(this.shake, 0.06);
      sfx('cthrow', this.gnow);
      this._slideStart();
    }
    _brushInput() {
      const k = this.keys, ig = this.ignore;
      const l = k[3] && !ig[3], r = k[1] && !ig[1], u = (k[0] && !ig[0]) || this.padBrush;
      return [l || u, r || u];
    }
    /** la pierre est arrêtée : on la juge (cercle, bande, ligne), on le dit, et on attend un instant avant la suivante */
    _done(last) {
      const run = this.run, lv = this.lv, st = last.stone;
      this._slideStop();
      this.padBrush = false;
      this.phase = 'result'; this.phaseT = 0;
      this._action();
      const v = this._judge(last);
      this.verdict = v;
      const yy = Math.min(st.y, G.back - 0.2), xx = clamp(st.x, -0.9, 0.9), z = 1.15;
      this._text(xx, yy, z, v.title, v.color, 1.0, 2.3);
      if (v.sub) this._text(xx, yy, z - 0.42, v.sub, '#ffffff', 0.6, 2.3);
      this._emit('onScore', run.score);
      this._progress();
      this._emit('onMood', v.good ? 'wow' : v.bad ? 'ouch' : 'happy', 1100);
      this.moodT = 1.6; this.thr.cheerT = v.good ? 1 : 0; this.thr.sadT = v.bad ? 1 : 0;
      sfx('cresult', last.out ? -1 : last.ring);
      if (last.ring === 0 && !last.out) { this._confetti(st.x, st.y, 14); this.flashT = 0.25; }
      else if (v.good && !last.out) this._confetti(st.x, st.y, 8);
      if (!this.reached && run.score >= lv.target) {
        this.reached = true;
        this._emit('onBanner', 'Objectif atteint !', run.over ? '' : '2e étoile à ' + lv.stars[0] + ' points, 3e à ' + lv.stars[1], 2200);
        sfx('star', 1);
      }
    }
    _judge(last) {
      const takes = last.takeouts, bonus = takes > 0 ? (takes > 1 ? takes + ' pierres chassées ' : 'Pierre chassée ') + '+' + takes * CFG.takeBonus : '';
      let title, sub = '', color = '#ffffff', good = false, bad = false;
      if (last.out === 'short') { title = 'Trop courte !'; sub = 'Elle n’a pas passé la ligne'; color = '#ff8a78'; bad = true; }
      else if (last.out === 'side') { title = 'Dans la bande !'; sub = 'Pierre éliminée'; color = '#ff8a78'; bad = true; }
      else if (last.out === 'back') { title = 'Trop longue !'; sub = 'Elle est sortie au fond'; color = '#ff8a78'; bad = true; }
      else if (last.ring === 0) { title = 'Bouton !'; sub = '+' + RINGS[0].pts + ' points'; color = '#ffd34d'; good = true; }
      else if (last.ring === 1) { title = 'Cercle rouge !'; sub = '+' + RINGS[1].pts + ' points'; color = '#ffb09f'; good = true; }
      else if (last.ring === 2) { title = 'Cercle blanc'; sub = '+' + RINGS[2].pts + ' points'; color = '#ffffff'; }
      else if (last.ring === 3) { title = 'Cercle bleu'; sub = '+' + RINGS[3].pts + ' point'; color = '#bcd7ff'; }
      else { title = 'Hors de la maison'; sub = 'Pas de point'; color = '#cfd8ea'; }
      if (bonus) { sub = sub ? sub + ' · ' + bonus : bonus; good = true; bad = false; if (last.out) title = title + ' '; }
      return { title, sub, color, good, bad };
    }
    _nextStone() {
      if (this.run.over) { this._endRound(); return; }
      this.verdict = null;
      this._toAim();
      this.moodT = 0;
    }
    _endRound() {
      const run = this.run, lv = this.lv, win = run.won;
      this.mode = win ? 'won' : 'lost'; this.phase = 'end'; this.endT = win ? END_WIN : END_LOSE;
      this._action();
      this._emit('onScore', run.score);
      this._progress();
      if (win) {
        this._emit('onBanner', 'Bravo !', run.score + ' points', 2300);
        this._emit('onMood', 'wow', 2400);
        this.thr.cheerT = 1; this.moodT = 9;
        for (let i = 0; i < 5; i++) this._confetti(rand(-1.6, 1.6), rand(TEE - 3, TEE + 1.5), 12);
        sfx('win');
      } else {
        this._emit('onBanner', 'Raté !', 'Il manquait ' + Math.max(1, lv.target - run.score) + ' point' + (lv.target - run.score > 1 ? 's' : ''), 2100);
        this._emit('onMood', 'ouch', 1800);
        this.thr.sadT = 1; this.moodT = 9;
        sfx('lose');
      }
    }
    _finish() {
      if (this.endSent) return;
      this.endSent = true;
      const lv = this.lv, run = this.run, win = this.mode === 'won';
      const inHouse = run.sim.stones.filter((s) => s.team === 0 && !s.out && C.ringAt(s.x, s.y) >= 0).length;
      this._emit('onEnd', {
        curling: true, win, stars: win ? C.starsFor(run.score, lv) : 0, round: this.round, levelId: lv.id, name: lv.name, place: lv.place, tier: lv.tier, scene: this.scene,
        score: run.score, target: lv.target, starGoals: lv.stars, stones: lv.stones, best: run.best, inHouse, takeouts: Math.round(run.sim.bonus / CFG.takeBonus), seconds: Math.round(this.time),
      });
    }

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
      this.t += dt; this.bt += dt;
      this.shake = Math.max(0, this.shake - dt * 2.6);
      this.flashT = Math.max(0, this.flashT - dt);
      this._updateFx(dt);
      if (this.mode === 'ready') {
        this.readyT -= dt;
        if (this.readyT <= 0) { this.mode = 'play'; this.phase = 'aim'; this.phaseT = 0; this._action(); this._emit('onBanner', 'C’est parti !', '', 700); sfx('go'); }
      } else if (this.mode === 'play') {
        this.time += dt;
        this.phaseT += dt;
        this._updatePhase(dt);
      } else if ((this.mode === 'won' || this.mode === 'lost') && !this.endSent) {
        this.endT -= dt;
        if (this.endT <= 0) this._finish();
      }
      this._updateCamera(dt);
      this._updateActors(dt);
    }

    _updatePhase(dt) {
      const lv = this.lv, run = this.run;
      if (this.phase === 'aim') {
        const dir = (this.keys[1] ? 1 : 0) - (this.keys[3] ? 1 : 0);
        for (const d of [1, 3]) this.hold[d] = this.keys[d] ? this.hold[d] + dt : 0;
        if (dir) {
          const h = this.hold[dir > 0 ? 1 : 3], sp = CFG.aimSpeed * (AIM_SLOW + (1 - AIM_SLOW) * clamp01(h / 0.7));
          this.aim = clamp(this.aim + dir * sp * dt, -CFG.aimMax, CFG.aimMax);
        }
      } else if (this.phase === 'power') {
        this.gnow = C.gaugeAt(this.gt, lv);
        this.gt += dt;
      } else if (this.phase === 'lunge') {
        if (this.phaseT >= CFG.lunge) this._release();
      } else if (this.phase === 'slide') {
        const b = this._brushInput();
        run.setBrush(b[0], b[1]);
        const ev = run.advance(dt);
        this._handle(ev);
        this._slideSync();
      } else if (this.phase === 'result') {
        if (this.phaseT >= RESULT_HOLD) this._nextStone();
      }
    }

    _handle(evs) {
      for (const e of evs) {
        if (e.t === 'hit') this._impact(e);
        else if (e.t === 'out') this._out(e.stone, e.why);
        else if (e.t === 'takeout') { this._text(e.stone.x, Math.min(e.stone.y, G.back), 0.6, '+' + CFG.takeBonus, '#ffd34d', 0.9, 1.3); sfx('star', 0); }
        else if (e.t === 'done') this._done(e.last);
      }
    }
    _impact(e) {
      const v = Math.min(5, e.v || 1);
      this._puff(e.x, e.y, 4 + Math.round(v * 2.2), 0.4 + v * 0.1);
      this.shake = Math.max(this.shake, Math.min(0.32, v * 0.07));
      if (this.t - this.lastClack > 0.045) { this.lastClack = this.t; sfx('cclack', v); }
    }
    _out(st, why) {
      st.fxT = this.t;
      this._puff(st.x, Math.min(st.y, G.back), 7, 0.6);
      if (why !== 'short') sfx('cout');
    }

    /** la caméra suit la pierre : de loin pour viser, de près (la maison) quand elle approche ; revient pour la suivante */
    _updateCamera(dt) {
      let target = 0;
      const run = this.run;
      if (this.mode === 'play' || this.mode === 'won' || this.mode === 'lost') {
        if (this.phase === 'slide' || this.phase === 'result' || this.phase === 'end') {
          const st = run.sim.active, y = st ? Math.min(st.y, TEE + 1) : TEE;
          target = smooth((y - 1.8) / 5.2);
          if (this.phase === 'end') target = Math.max(target, 0.75);
        }
      }
      this.focus += (target - this.focus) * (1 - Math.exp(-dt * (target > this.focus ? 2.6 : 3.4)));
    }

    /** les personnages : Micheline (s'accroupit, s'élance, se redresse, saute de joie ou baisse la tête) et ses deux brosseurs, qui courent à côté de la pierre */
    _updateActors(dt) {
      const th = this.thr, run = this.run, lv = this.lv, ph = this.phase;
      let crouchT = 0.72, yT = THROWER_Y, rate = 4;
      if (ph === 'lunge') { const k = easeOut(this.phaseT / CFG.lunge); crouchT = 0.72 + 0.28 * k; yT = THROWER_Y + 1.2 * k; rate = 14; }
      else if (ph === 'slide') { crouchT = 0.22; yT = 0.95; rate = 1.4; }
      else if (ph === 'result' || ph === 'end') { crouchT = 0.1; yT = th.y; }
      if (this.mode === 'ready') crouchT = 0.72;
      th.y += (yT - th.y) * Math.min(1, dt * rate);
      th.crouch += (crouchT - th.crouch) * Math.min(1, dt * 7);
      const cheerT = this.moodT > 0 ? th.cheerT || 0 : 0, sadT = this.moodT > 0 ? th.sadT || 0 : 0;
      this.moodT = Math.max(0, this.moodT - dt);
      th.cheer += (cheerT - th.cheer) * Math.min(1, dt * 7);
      th.sad += (sadT - th.sad) * Math.min(1, dt * 5);
      const swayNow = ph === 'aim' ? C.swayAt(this.bt, lv) : 0;
      th.lean += (swayNow * 1.9 - th.lean) * Math.min(1, dt * 10);
      // les brosseurs
      const st = run && run.sim.active, sim = run && run.sim;
      for (let i = 0; i < 2; i++) {
        const sw = this.sw[i], side = i ? 1 : -1, ox = sw.x, oy = sw.y;
        let tx, ty, rt = 3;
        if (ph === 'slide' && st) {
          tx = st.x + side * 0.96; ty = st.y + 0.05; rt = 16;
          if (st.out || !st.moving) { tx = sw.x; ty = sw.y; rt = 1; }
        } else if (ph === 'lunge') { tx = side * 0.85; ty = 1.3; }
        else if (ph === 'result' || ph === 'end') {                                    // ils s'écartent : on veut voir la pierre
          const ls = run.last && run.last.stone;
          tx = side * (G.half - 0.55); ty = Math.min(sw.y, (ls ? Math.min(ls.y, G.back) : sw.y) - 1.4); rt = 4;
        } else { tx = side * SWEEP_X; ty = SWEEP_WAIT_Y; rt = 4; }
        tx = clamp(tx, -G.half + 0.25, G.half - 0.25);
        sw.x += (tx - sw.x) * Math.min(1, dt * rt); sw.y += (ty - sw.y) * Math.min(1, dt * rt);
        const sp = Math.hypot(sw.x - ox, sw.y - oy) / Math.max(dt, 1e-4);
        sw.moving = sp > 0.35;
        sw.run = (sw.run + dt * (0.6 + sp * 0.5)) % 1;
        const want = ph === 'slide' && sim && st && st.moving && !st.out ? (i ? sim.br : sim.bl) : 0;
        sw.scrub += (want - sw.scrub) * Math.min(1, dt * 14);
        if (sw.scrub > 0.25 && Math.random() < dt * 34 * sw.scrub) {                       // des éclats de glace sous la brosse
          const hx = (st ? st.x : sw.x) + side * 0.2 + rand(-0.12, 0.12), hy = (st ? st.y : sw.y) + 0.55;
          this.parts.push({ kind: 'ice', x: hx, y: hy, z: 0.02, vx: rand(-0.6, 0.6), vy: rand(-0.4, 0.8), vz: rand(0.8, 1.8), age: 0, life: rand(0.3, 0.55), size: rand(0.025, 0.05), color: '#ffffff' });
        }
      }
    }

    _slideStart() { sfx('cslideStart'); this.slideOn = true; }
    _slideStop() { if (this.slideOn) sfx('cslideStop'); this.slideOn = false; }
    /** le grondement de la pierre qui glisse : plus fort avec sa vitesse, et le frottement des brosses par-dessus */
    _slideSync() {
      const run = this.run, st = run && run.sim.active;
      if (!run || !run.sliding || !st) return;
      if (!this.slideOn) { sfx('cslideStart'); this.slideOn = true; }
      sfx('cslideSet', Math.hypot(st.vx, st.vy), Math.max(run.sim.bl, run.sim.br));
    }

    /* ------------------------------------------------------------------
       Effets : éclats de glace, confettis, mots qui s'envolent (tous posés dans le monde)
       ------------------------------------------------------------------ */
    _updateFx(dt) {
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.age += dt;
        if (p.age >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        p.vz -= (p.g == null ? 6 : p.g) * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.z < 0) { p.z = 0; p.vz = Math.abs(p.vz) * 0.35; p.vx *= 0.7; p.vy *= 0.7; }
        if (p.vr) p.rot += p.vr * dt;
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const t = this.texts[i];
        t.age += dt;
        if (t.age >= t.life) this.texts.splice(i, 1);
      }
    }
    _text(x, y, z, text, color, k, life) {
      this.texts.push({ x, y, z, text, color: color || '#fff', k: k || 1, age: 0, life: life || 1.4 });
      if (this.texts.length > 6) this.texts.shift();
    }
    _puff(x, y, n, speed) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU), s = rand(0.3, 1) * speed * 2.2;
        this.parts.push({ kind: i % 3 ? 'ice' : 'star', x, y, z: 0.08, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(0.8, 2.4), age: 0, life: rand(0.35, 0.8), size: rand(0.035, 0.08), rot: rand(0, TAU), vr: rand(-6, 6), color: i % 4 === 0 ? '#bfe6ff' : '#ffffff' });
      }
    }
    _confetti(x, y, n) {
      for (let i = 0; i < n; i++) {
        const a = rand(0, TAU), s = rand(0.6, 2.6);
        this.parts.push({ kind: i % 3 ? 'chip' : 'star', x, y, z: 0.2, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(2.5, 5.5), g: 7, age: 0, life: rand(0.9, 1.6), size: rand(0.07, 0.13), rot: rand(0, TAU), vr: rand(-8, 8), color: pickOf(FIREWORK) });
      }
    }

    /* ------------------------------------------------------------------
       Dessin
       ------------------------------------------------------------------ */
    render(ctx) {
      const host = this.host, lv = this.lv, lay = this.lay;
      if (!lv || !lay) return;
      const W = host.W, H = host.H, dpr = host.dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.save();
      if (this.shake > 0.01) { const s = this.shake * this.shake * lay.unit * 1.6; ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s); }
      if (host.scene) host.scene.draw(ctx, this.t); else { ctx.fillStyle = '#9fb6d8'; ctx.fillRect(0, 0, W, H); }
      ctx.fillStyle = (T.THEMES[this.scene] || T.THEMES.cancale).veil; ctx.fillRect(0, 0, W, H);
      if (this.static) ctx.drawImage(this.static, 0, 0, W, H);
      this._drawLane(ctx);
      this._drawWidgets(ctx);
      if (this.flashT > 0) { ctx.fillStyle = 'rgba(255,255,255,' + (this.flashT * 0.8).toFixed(3) + ')'; ctx.fillRect(lay.clip.x, lay.clip.y, lay.clip.w, lay.clip.h); }
      ctx.restore();
    }

    _drawLane(ctx) {
      const lay = this.lay, run = this.run, lv = this.lv, cam = this.cam, K = lay.clip;
      T.lerpPose(this.poseA, this.poseH, smooth(this.focus), this.pose);
      cam.set(this.pose);
      ctx.save();
      ctx.beginPath(); ctx.rect(K.x, K.y, K.w, K.h); ctx.clip();
      T.drawSheet(ctx, cam, this.scene, { t: this.t });
      const ph = this.phase, playing = this.mode === 'play' || this.mode === 'ready';
      // la ligne de visée
      if (playing && (ph === 'aim' || ph === 'power')) this._drawAim(ctx);
      // les objets, du plus loin au plus proche
      const items = [], t = this.t;
      for (const s of run.sim.stones) {
        let alpha = 1, lift = 0;
        if (s.out) {
          const age = t - (s.fxT == null ? -9 : s.fxT);
          if (age > 0.75) continue;
          alpha = 1 - age / 0.75; lift = age * 0.5;
        }
        const glow = !s.out && s.thrown && this.phase === 'result' && run.last && run.last.stone === s && this.phaseT < RESULT_HOLD;
        items.push({ y: s.y, f: () => T.drawStone(ctx, cam, s.x, s.y, s.team, { alpha, lift, glow, t }) });
      }
      if (playing && (ph === 'aim' || ph === 'power' || ph === 'lunge') && run.left > 0) {
        const hy = G.rel + (ph === 'lunge' ? 0.3 * easeOut(this.phaseT / CFG.lunge) : 0);
        items.push({ y: hy, f: () => T.drawStone(ctx, cam, 0, hy, 0, { glow: ph === 'aim', t }) });
      }
      const th = this.thr, bt = this.bt;
      items.push({ y: th.y, f: () => {
        const p = cam.proj(th.x, th.y, 0, this._p || (this._p = {}));
        T.drawThrower(ctx, p.x, p.y, p.k * 1.22, { crouch: th.crouch, breath: C.lungs(bt, lv), lean: th.lean, cheer: th.cheer, sad: th.sad, t });
      } });
      for (let i = 0; i < 2; i++) {
        const sw = this.sw[i], side = i ? 1 : -1, st = run.sim.active, tracking = ph === 'slide' && st;
        items.push({ y: sw.y, f: () => T.drawSweeper(ctx, cam, sw.x, sw.y, { kind: i, side, run: sw.run, scrub: sw.scrub, moving: sw.moving, t, hx: tracking ? st.x + side * 0.2 - sw.x : -side * 0.15, hy: tracking ? st.y + 0.55 - sw.y : 0.5 }) });
      }
      items.sort((a, b) => b.y - a.y).forEach((it) => it.f());
      this._drawFx(ctx);
      ctx.restore();
    }

    /** la ligne de visée : des points qui avancent vers la maison ; en phase d'intensité, la pierre fantôme montre où elle s'arrêterait */
    _drawAim(ctx) {
      const cam = this.cam, lv = this.lv, ph = this.phase, phase = (this.t * 0.9) % 1;
      if (ph === 'aim') {
        const sway = C.swayAt(this.bt, lv), ang = this.aim + sway;
        T.drawAimLine(ctx, cam, this.aim, lv.curl, 0.6, CFG.sMax, { alpha: 0.3, dot: 0.045, ds: 0.6 });                   // le centre : là où l'on pointe
        T.drawAimLine(ctx, cam, ang, lv.curl, 0.5, CFG.sMax, { phase, fade: true, grow: true });                        // le tremblement : là où la pierre irait maintenant
      } else {
        const s = C.reachOf(this.gnow), ang = this.locked;
        T.drawAimLine(ctx, cam, ang, lv.curl, s, CFG.sMax, { phase, alpha: 0.32, dot: 0.05 });
        T.drawAimLine(ctx, cam, ang, lv.curl, 0.5, s, { phase, dot: 0.075 });
        const l = this._land(ang, s), col = l.kind === 'house' ? '#38d070' : l.kind === 'between' ? '#ffd34d' : '#ff6a55';
        T.drawStone(ctx, cam, l.x, l.y, 0, { alpha: 0.5, shadow: false });
        T.drawRing(ctx, cam, l.x, l.y, G.sr * 1.45, col, 3.5, [7, 5]);
      }
    }

    _drawFx(ctx) {
      const cam = this.cam, p = this._q || (this._q = {});
      for (const q of this.parts) {
        const k = q.age / q.life;
        cam.proj(q.x, q.y, q.z, p);
        const r = Math.max(1.3, q.size * p.k);
        ctx.globalAlpha = 1 - k * k;
        if (q.kind === 'star') { D.star(ctx, p.x, p.y, r * 1.5, r * 0.65, 5, q.rot || 0); ctx.fillStyle = q.color; ctx.fill(); ctx.lineWidth = Math.max(1, r * 0.3); ctx.strokeStyle = INK; ctx.stroke(); }
        else if (q.kind === 'chip') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(q.rot || 0); D.roundRect(ctx, -r, -r, r * 2, r * 2, r * 0.3); ctx.fillStyle = q.color; ctx.fill(); ctx.lineWidth = Math.max(1, r * 0.3); ctx.strokeStyle = INK; ctx.stroke(); ctx.restore(); }
        else { ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fillStyle = q.color; ctx.fill(); }
        ctx.globalAlpha = 1;
      }
      const unit = this.lay.unit, K = this.lay.clip;
      for (const t of this.texts) {
        const k = t.age / t.life, al = k < 0.1 ? k / 0.1 : k > 0.72 ? 1 - (k - 0.72) / 0.28 : 1, pop = k < 0.1 ? 0.7 + 0.3 * (k / 0.1) : 1;
        cam.proj(t.x, t.y, t.z + k * 0.5, p);
        const fs = T.fitText(ctx, t.text, unit * 1.15 * t.k * pop, K.w * 0.92), hw = ctx.measureText(t.text).width / 2 + 6;
        ctx.globalAlpha = Math.max(0, al);
        T.text(ctx, t.text, clamp(p.x, K.x + hw, K.x + K.w - hw), clamp(p.y, K.y + unit, K.y + K.h - unit), fs, t.color, 'center');
        ctx.globalAlpha = 1;
      }
    }

    /** les cadrans : souffle, intensité, endurance, pierres lancées, aide des touches */
    _drawWidgets(ctx) {
      const lay = this.lay, lv = this.lv, run = this.run, ph = this.phase, c = lay.c, sim = run.sim;
      const playing = this.mode === 'play';
      const aimOn = playing && ph === 'aim', powerOn = playing && ph === 'power', slideOn = playing && ph === 'slide';
      // le souffle
      const B = lay.balloon, amp = lv.sway * DEG;
      T.drawBreath(ctx, B.cx, B.cy, B.R, { lungs: C.lungs(this.bt, lv), sway: C.swayAt(this.bt, lv), amp, inhale: C.breathU(this.bt, lv) < 0.5, active: aimOn });
      // l'intensité
      const g = lay.gauge;
      T.drawGauge(ctx, g.x, g.y, g.w, g.h, g.vertical, { g: powerOn || ph === 'lunge' || ph === 'slide' ? this.gnow : 0, zones: powerOn || ph === 'lunge' || ph === 'slide' ? this.zones : null, mark: this.mark, active: powerOn });
      // l'endurance des brosseurs
      const S = lay.stam;
      T.drawStamina(ctx, S.x, S.y, S.w, S.h, { v: sim.stamina, l: slideOn ? sim.bl : 0, r: slideOn ? sim.br : 0, active: slideOn });
      if (lay.mode === 'wide') {
        T.text(ctx, 'BROSSAGE', S.label.x, S.label.y, T.fitText(ctx, 'BROSSAGE', c * 0.72, lay.right.w * 0.8), '#2457b3', 'center', true);
        if (lay.tip) this._drawTip(ctx);
        if (lay.board) this._drawBoard(ctx);
      }
      // l'aide des touches, posée au bas de la piste
      const items = this._hintItems();
      if (items && playing) T.drawHint(ctx, lay.hint.x, lay.hint.y, items, lay.hint.size, lay.hint.maxW, 0.96);
    }
    _hintItems() {
      const touch = document.body.classList.contains('touch') && !document.body.classList.contains('kb');
      const ok = (label) => '[' + (touch ? label : 'OK') + ']';
      if (this.phase === 'aim') return ['<', '>', 'viser', ok('Fixer')];
      if (this.phase === 'power') return [ok('Lancer'), 'v', 'revenir'];
      if (this.phase === 'slide') return ['<', '>', 'guider', '^', 'pousser'];
      return null;
    }
    /** les conseils du cadran de gauche : du plus long au plus court, on prend le premier qui tient */
    _tipTexts() {
      if (this.phase === 'aim') return ['Pointe vers la maison. La ligne suit ton souffle : fixe-la quand l’aiguille est au vert !', 'Fixe la visée quand l’aiguille est au vert !'];
      if (this.phase === 'power') return ['Arrête la jauge dans le vert : plus il est foncé, plus ça rapporte.', 'Arrête la jauge dans le vert !'];
      if (this.phase === 'lunge' || this.phase === 'slide') return ['Brosse devant la pierre : ← à gauche, → à droite, ↑ pour l’allonger. Attention à l’endurance !', 'Brosse : ← → pour guider, ↑ pour pousser !'];
      if (this.phase === 'result' && this.verdict) return [this.verdict.sub || this.verdict.title];
      return [];
    }
    _drawTip(ctx) {
      const tip = this.lay.tip, texts = this._tipTexts();
      let lines = null;
      for (const tx of texts) { lines = wrapLines(ctx, tx, tip.size, tip.w); if (lines.length <= tip.lines) break; }
      if (!lines) return;
      lines.slice(0, tip.lines).forEach((ln, i) => T.text(ctx, ln, tip.x + tip.w / 2, tip.y + i * tip.size * 1.2, tip.size, '#2b3f78', 'center', true));
    }
    /** les pierres lancées : une pastille par pierre, avec les points qu'elle a rapportés */
    _drawBoard(ctx) {
      const b = this.lay.board, run = this.run, hist = run.history, c = this.lay.c, n = this.lv.stones;
      T.text(ctx, 'TES PIERRES', this.lay.left.x + this.lay.left.w / 2, b.y - c * 0.62, T.fitText(ctx, 'TES PIERRES', c * 0.66, this.lay.left.w * 0.85), '#2457b3', 'center', true);
      for (let i = 0; i < n; i++) {
        const col = i % b.per, row = (i / b.per) | 0, x = b.x + (col + 0.5) * b.cell, y = b.y + (row + 0.5) * b.cell, r = b.cell * 0.4;
        const h = hist[i];
        D.circle(ctx, x, y, r);
        ctx.fillStyle = h ? (h.out ? '#d9dde8' : h.pts >= 6 ? '#ffe27a' : h.pts > 0 ? '#bfe3ff' : '#eef1f7') : '#ffffff'; ctx.fill();
        ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.strokeStyle = INK; ctx.setLineDash(h ? [] : [r * 0.3, r * 0.3]); ctx.stroke(); ctx.setLineDash([]);
        if (h && h.out) {                                                     // une croix dessinée (pas un caractère : toutes les polices n'en ont pas)
          const k = r * 0.42;
          ctx.lineCap = 'round'; ctx.lineWidth = Math.max(2, r * 0.26); ctx.strokeStyle = '#c0392b';
          ctx.beginPath(); ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k); ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k); ctx.stroke();
        } else if (h) T.text(ctx, String(h.pts), x, y + r * 0.05, r * (h.pts > 9 ? 0.95 : 1.15), '#14295a', 'center', true);
      }
    }

    /** état résumé (tests) */
    snapshot() {
      const run = this.run, st = run && run.sim.active;
      return {
        mode: this.mode, phase: this.phase, round: this.round, score: run ? run.score : 0, left: run ? run.left : 0, thrown: run ? run.thrown : 0,
        aim: this.aim, locked: this.locked, reach: this.reach, gauge: this.gnow, focus: this.focus, layout: this.lay ? this.lay.mode : '', sliding: run ? run.sliding : false,
        stone: st ? { x: st.x, y: st.y, out: st.out, moving: st.moving } : null, stamina: run ? run.sim.stamina : 1, target: this.lv ? this.lv.target : 0,
        stones: run ? run.sim.stones.map((s) => ({ id: s.id, team: s.team, x: +s.x.toFixed(3), y: +s.y.toFixed(3), out: s.out })) : [], reached: this.reached,
      };
    }
  }

  MG.CurlingGame = CurlingGame;
})();
