/* Curl'Breizh (jeu 5) — le moteur : un duel de curling. Micheline et son adversaire (l'un des trois rivaux, ou un ami qui joue avec elle) lancent chacun leur pierre, à tour de rôle, vers la même maison.
   Une pierre = quatre temps pour celui qui la lance :
     1. on VISE (← →) : mais le lanceur respire, et la ligne de visée suit son souffle ; OK fixe la visée à l'instant où l'on appuie (le plus calme est le meilleur) ;
     2. on donne l'INTENSITÉ : une jauge monte et descend, OK la fige et lance la pierre (↓ revient à la visée) ;
     3. la pierre GLISSE : ← et → font brosser d'un côté ou de l'autre (la pierre est tirée vers le côté brossé), ↑ brosse des deux côtés (elle va plus loin) ;
        les brosseurs se fatiguent : l'endurance se vide quand on brosse, et revient à chaque pierre ;
     4. on regarde où elle s'est arrêtée, et c'est à l'autre.
   Quand c'est à l'adversaire, il réfléchit (ai.js : il essaie des tirs sur une copie de la glace), montre où il vise, lance, et ses brosseurs brossent ; OK tenu accélère le temps.
   Quand toutes les pierres sont lancées, la manche est comptée (seule l'équipe la mieux placée marque, une fois par pierre plus proche du bouton que la meilleure de l'autre), puis on rejoue une manche.
   Le moteur partage le canevas du jeu 1 (SliceGame.ext), comme ceux des jeux 2 à 4 ; les règles et la physique sont dans levels.js, l'adversaire dans ai.js, le dessin dans art.js. */
(function () {
  'use strict';
  const MG = window.MG;
  const C = MG.curling, A = C.ai, T = C.art, U = MG.util, D = MG.draw, TAU = U.TAU, INK = D.INK;
  const tr = MG.t, trn = MG.tn;                             // les textes viennent de js/lang/<langue>/curling.js
  const { G, CFG, DEG, TEE } = C;
  const sfx = (name, a, b, c) => { const au = MG.audio; if (au && au[name]) au[name](a, b, c); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const pickOf = (arr) => arr[(Math.random() * arr.length) | 0];
  const clamp = U.clamp;
  const clamp01 = (k) => (k < 0 ? 0 : k > 1 ? 1 : k);
  const smooth = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
  const easeOut = (k) => 1 - Math.pow(1 - clamp01(k), 3);

  const READY_TIME = 1.9;                                   // le survol d'arrivée, avant la première pierre
  const RESULT_HOLD = 1.7, RESULT_SKIP = 0.55;              // on regarde où la pierre s'est arrêtée (OK passe plus vite)
  const TALLY_HOLD = 3.1, TALLY_SKIP = 0.9;                 // le décompte de la manche
  const GAUGE_GRACE = 0.16;                                 // un OK trop rapide après la visée ne lance pas la pierre
  const THROWER_X = -0.42, THROWER_Y = -0.55;               // le lanceur, un peu à gauche de la ligne pour ne pas cacher la pierre
  const SWEEP_X = 1.0, SWEEP_WAIT_Y = 1.9;                  // les brosseurs attendent de chaque côté de la piste
  const AIM_NUDGE = 0.45 * DEG, AIM_SLOW = 0.3;             // un appui bref décale la visée de 0,45° ; en le tenant, ça accélère
  const THINK_MIN = 0.85, THINK_VAR = 0.6;                  // l'adversaire réfléchit au moins ce temps (s) : on voit qu'il prend son temps
  const AIM_SHOW = 0.55;                                    // puis il montre où il vise
  const BUDGET = 7;                                         // ms de calcul de l'adversaire par image : le jeu continue d'être dessiné pendant qu'il réfléchit
  const FASTX = 3;                                          // OK tenu pendant le tour de l'adversaire : le temps passe trois fois plus vite
  const FAST_PHASES = { think: 1, aiaim: 1, lunge: 1, slide: 1 };
  const END_WIN = 3.0, END_LOSE = 2.4;
  const FIREWORK = ['#ffd34d', '#fff4a8', '#ffffff', '#ff8a5e', '#8fe9f5', '#a8f09a'];
  const ZONE_COLORS = { out: '#ff8a78', between: '#ffe28a', 0: '#27b655', 1: '#5fd283', 2: '#92e0a6', 3: '#bdeccb' };

  /** des morceaux de texte qui vont à la ligne dans une largeur donnée */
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
      this.duo = false; this.names = [tr('common.micheline'), tr('curling.rival.yannig.name')]; this.looks = ['micheline', 'yannig'];
      this.turn = 0; this.human = true; this.rng = Math.random;
      this.thinker = null; this.plan = null; this.exec = null; this.sweeper = null; this.thinkMin = 1; this.fast = false;
      this.aims = [0, 0]; this.endRes = null; this.tallyIds = null; this.tallyRing = null; this.draw = false;
      this.ins = { t: 70, b: 8, l: 8, r: 8 };
      this.t = 0; this.time = 0;
      this.cam = new T.Cam(); this.pose = {}; this.poseA = null; this.poseH = null; this.focus = 1;
      this.phase = 'wait'; this.phaseT = 0;
      this.keys = [false, false, false, false]; this.hold = [0, 0, 0, 0]; this.ignore = [false, false, false, false];
      this.bt = 0; this.gt = 0; this.aim = 0; this.locked = 0; this.reach = 0; this.zones = null; this.mark = null; this.gnow = 0;
      this.thr = this._newThrower();
      this.sw = this._newSweepers();
      this.parts = []; this.texts = []; this.shake = 0; this.flashT = 0; this.moodT = 0;
      this.lay = null; this.static = null; this.slideOn = false;
      this.verdict = null; this.lastClack = -9; this.padBrush = false;
    }

    _emit(name, a, b, c, d) {
      const h = this.hooks[name];
      if (!h) return;
      try { h(a, b, c, d); } catch (err) { if (!this._hookWarned) { this._hookWarned = true; console.error('Erreur dans l’interface (' + name + ')', err); } }
    }
    _newThrower() { return { x: THROWER_X, y: THROWER_Y, crouch: 0.7, cheer: 0, sad: 0, lean: 0, look: 'micheline', enter: 0, side: -1, cheerT: 0, sadT: 0 }; }
    _newSweepers() { return [{ x: -SWEEP_X, y: SWEEP_WAIT_Y, run: 0, scrub: 0, moving: false }, { x: SWEEP_X, y: SWEEP_WAIT_Y, run: 0.5, scrub: 0, moving: false }]; }
    /** à qui est la pierre : la lanceuse (équipe 0) est toujours une personne ; l'équipe 1 aussi quand on joue à deux */
    _isHuman(team) { return team === 0 || this.duo; }

    /* ------------------------------------------------------------------
       Mise en place d'une partie
       ------------------------------------------------------------------ */
    /** round : 1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on refait le tour, en plus dur ; opts.duo : deux joueurs à la maison au lieu de l'adversaire */
    start(round, opts) {
      opts = opts || {};
      const lv = C.round(round || 1), rv = lv.rival;
      this._slideStop();
      this.lv = lv; this.round = lv.round; this.scene = lv.scene;
      this.host.setScene(lv.scene);
      this.duo = !!opts.duo;
      this.names = this.duo ? [tr('common.player1'), tr('common.player2')] : [tr('common.micheline'), rv.name];
      this.looks = this.duo ? ['micheline', 'yannig'] : ['micheline', rv.id];
      this.run = new C.Match(lv, this.duo ? 1 : 0);                 // la lanceuse a la dernière pierre de la première manche (à deux : le joueur 2)
      this.t = 0; this.time = 0; this.bt = 0; this.gt = 0;
      this.mode = 'ready'; this.readyT = READY_TIME; this.paused = false; this.endSent = false; this.endT = 0; this.draw = false;
      this.phase = 'wait'; this.phaseT = 0; this.turn = this.run.next; this.human = this._isHuman(this.turn);
      this.aim = 0; this.aims = [0, 0]; this.locked = 0; this.reach = 0; this.zones = null; this.mark = null; this.gnow = 0;
      this.thinker = this.plan = this.exec = this.sweeper = null; this.fast = false; this.endRes = null; this.tallyIds = null; this.tallyRing = null;
      this.keys.fill(false); this.hold.fill(0); this.ignore.fill(false); this.padBrush = false;
      this.parts.length = 0; this.texts.length = 0; this.shake = 0; this.flashT = 0; this.moodT = 0;
      this.thr = this._newThrower(); this.thr.look = this.looks[this.turn]; this.thr.side = this.turn ? 1 : -1;
      this.sw = this._newSweepers();
      this.focus = 1; this.verdict = null;
      this.layout();
      this._emit('onScore', 0, 0);
      this._emit('onMatch', this._info());
      this._emit('onOrder', this.run.order.slice(), 0);
      this._progress();
      this._action();
      this._emit('onBanner', lv.place, this.duo ? tr('curling.banner.versus', { a: this.names[0], b: this.names[1] }) : tr('curling.banner.versusRival', { name: rv.name, title: rv.title }), 1700);
      this._emit('onMood', 'normal', 700);
      sfx('tick');
    }

    /** l'état de la partie, pour l'interface : manche en cours, points, qui a la dernière pierre */
    _info() {
      const m = this.run;
      return { end: m.end, ends: m.ends, extra: m.extra, score: m.score.slice(), card: [m.card[0].slice(), m.card[1].slice()], hammer: m.hammer, names: this.names.slice(), duo: this.duo };
    }
    /** barre du HUD : les pierres lancées dans la manche */
    _progress() { const m = this.run; this._emit('onProgress', m.thrown, m.order.length); }
    /** le texte du bouton d'action tactile suit l'étape : Fixer la visée, Lancer, Brosse… ; pendant le tour de l'adversaire, Accélérer */
    _action() {
      const ph = this.phase, ai = !this.human && FAST_PHASES[ph];
      const key = ai ? 'fast' : ph === 'power' ? 'throw' : ph === 'aim' || this.mode === 'ready' ? 'fix' : ph === 'slide' ? 'brush' : ph === 'result' || ph === 'tally' ? 'next' : 'ok';
      this._emit('onAction', tr('curling.action.' + key));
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
        // dock de gauche : le souffle (ballon et pendule), puis, s'il reste de la place, le tableau des manches et un conseil
        const L = lay.left;
        const R = clamp(Math.min((L.w - c * 1.4) / 2.35, (L.h - titleH - pad * 2) * 0.27), 15, 62);
        lay.balloon = { cx: L.x + L.w / 2, cy: L.y + titleH + pad + R * 1.1, R };
        const penBottom = lay.balloon.cy + R * 1.65, foot = L.y + L.h - pad;
        const rowH = clamp(c * 1.45, 20, 34), boardH = rowH * 3 + c * 1.1, tipSize = c * 0.64;
        lay.board = null; lay.tip = null;
        let free = foot - penBottom - pad;
        if (L.w >= 150 && free >= boardH + c * 0.4) { lay.board = { x: L.x + c * 0.7, y: foot - rowH * 3, w: L.w - c * 1.4, rowH }; free -= boardH + c * 0.4; }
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
      const ts = clamp(vp.h * 0.036, 12, 22);
      lay.tag = { x: vp.x + vp.w / 2, y: vp.y + ts * 1.15, size: ts, maxW: Math.min(vp.w * 0.92, 520) };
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
        T.drawPanel(ctx, lay.left.x, lay.left.y, lay.left.w, lay.left.h, lay.c, tr('curling.panel.breath'));
        T.drawPanel(ctx, lay.right.x, lay.right.y, lay.right.w, lay.right.h, lay.c, tr('curling.panel.power'));
      } else {
        const S = lay.strip, r = lay.c * 1.1;
        D.roundRect(ctx, S.x, S.y + 4, S.w, S.h, r); ctx.fillStyle = INK; ctx.fill();
        D.roundRect(ctx, S.x, S.y, S.w, S.h, r); ctx.fillStyle = '#fff8e6'; ctx.fill();
        ctx.lineWidth = Math.max(2, lay.c * 0.35); ctx.strokeStyle = INK; ctx.lineJoin = 'round'; ctx.stroke();
      }
    }

    /* ------------------------------------------------------------------
       Entrées : ← → pour viser, OK pour fixer puis lancer, ← → ↑ pour brosser ; pendant le tour de l'adversaire, OK tenu accélère
       ------------------------------------------------------------------ */
    /** dir : 0 haut, 1 droite, 2 bas, 3 gauche ; repeat : vrai pour une répétition automatique du clavier */
    setKey(dir, down, repeat) {
      if (!(dir >= 0 && dir <= 3)) return;
      if (!down) { this.keys[dir] = false; this.hold[dir] = 0; this.ignore[dir] = false; return; }
      if (this.mode !== 'play' || this.paused) return;
      const was = this.keys[dir];
      this.keys[dir] = true;
      if (was || repeat || !this.human) return;
      if (this.phase === 'aim' && (dir === 1 || dir === 3)) this._nudge(dir === 1 ? 1 : -1);
      else if (this.phase === 'power' && dir === 2 && this.phaseT > 0.1) { this._toAim(); sfx('nav'); }
    }
    releaseKeys() { this.keys.fill(false); this.hold.fill(0); this.ignore.fill(false); this.padBrush = false; this.fast = false; }
    /** la touche d'action : fixer la visée, puis lancer ; quand c'est à l'adversaire, tenue, elle accélère */
    pepper() {
      if (this.paused) return false;
      if (this.mode === 'ready') { this.readyT = Math.min(this.readyT, 0.01); return true; }
      if (this.mode !== 'play') return false;
      const ph = this.phase;
      if (ph === 'tally') { if (this.phaseT > TALLY_SKIP) { this._afterTally(); return true; } return false; }
      if (ph === 'result') { if (this.phaseT > RESULT_SKIP) { this._nextStone(); return true; } return false; }
      if (!this.human) { if (FAST_PHASES[ph]) { this.fast = true; return true; } return false; }
      if (ph === 'aim') { this._lockAim(); return true; }
      if (ph === 'power') { if (this.phaseT < GAUGE_GRACE) return false; this._throw(); return true; }
      if (ph === 'slide') { this.padBrush = true; return true; }                 // le bouton tactile « Brosse » : tenu, il brosse des deux côtés
      return false;
    }
    /** le bouton d'action est relâché */
    pepperUp() { this.padBrush = false; this.fast = false; }
    action() { return this.pepper(); }
    _nudge(sgn) { this.aim = clamp(this.aim + sgn * AIM_NUDGE, -CFG.aimMax, CFG.aimMax); }

    pause() {
      if (this.mode === 'play' || this.mode === 'ready') this.paused = true;
      this.releaseKeys();
      this._slideStop();
    }
    resume() { this.paused = false; this.host._last = 0; this._slideSync(); }

    /* ------------------------------------------------------------------
       Le tour de qui lance
       ------------------------------------------------------------------ */
    /** une nouvelle pierre : on regarde à qui c'est (ou, s'il n'y en a plus, on compte la manche) */
    _startTurn() {
      const run = this.run, team = run.next;
      if (team < 0) { this._tally(); return; }
      this.turn = team; this.human = this._isHuman(team);
      this.verdict = null; this.padBrush = false; this.moodT = 0;
      const th = this.thr;
      th.look = this.looks[team]; th.side = team ? 1 : -1; th.enter = 1; th.cheerT = 0; th.sadT = 0;
      for (let i = 0; i < 2; i++) { const sw = this.sw[i]; sw.x = (i ? 1 : -1) * (G.half + 1.4); sw.y = SWEEP_WAIT_Y + 0.6; }            // les brosseurs de l'équipe arrivent sur la glace
      this.plan = this.exec = this.sweeper = null; this.zones = null; this.mark = null; this.gnow = 0; this.gt = 0;
      if (this.human) {
        this.aim = this.aims[team];
        this._toAim();
        if (this.duo) sfx('tick');
      } else this._beginThink();
      this._emit('onOrder', run.order.slice(), run.thrown);
      this._progress();
    }
    /** l'adversaire réfléchit : il essaie des tirs sur une copie de la glace (en morceaux, pour que le jeu continue d'être dessiné) */
    _beginThink() {
      this.phase = 'think'; this.phaseT = 0;
      this.skill = C.skillAt(this.lv, this.run.end);                       // son niveau à cette manche : il s'échauffe au fil de la partie
      this.thinker = new A.Thinker(this.run.sim, this.lv, this.turn, this.skill, this.rng);
      this.thinkMin = THINK_MIN + this.rng() * THINK_VAR;
      this._action();
    }
    /** il a choisi : il se place, montre où il vise (la cible), et son tir part avec les erreurs de son niveau */
    _aiAim() {
      const sk = this.skill;
      this.plan = this.thinker.plan;
      this.exec = A.execute(this.plan, sk, this.rng);
      this.locked = this.exec.a; this.reach = this.exec.s;
      this.phase = 'aiaim'; this.phaseT = 0;
      sfx('clock');
    }
    _aiThrow() {
      this.gnow = 0;
      this.sweeper = new A.Sweeper(this.plan, this.turn, A.brushParams(this.skill.brush), this.rng);
      this.phase = 'lunge'; this.phaseT = 0;
      this._action();
      sfx('clock');
    }

    /* ------------------------------------------------------------------
       Les phases d'une pierre
       ------------------------------------------------------------------ */
    _toAim() { this.phase = 'aim'; this.phaseT = 0; this._action(); }
    /** la visée est fixée à l'instant où l'on appuie : l'angle voulu, plus ce que le souffle y ajoute à ce moment-là */
    _lockAim() {
      const lv = this.lv;
      this.aims[this.turn] = this.aim;
      this.locked = clamp(this.aim + C.swayAt(this.bt, lv), -CFG.aimMax * 1.5, CFG.aimMax * 1.5);
      this.phase = 'power'; this.phaseT = 0; this.gt = 0; this.gnow = 0;
      this._zones();
      this._action();
      sfx('clock');
    }
    /** les couleurs de la jauge pour la visée fixée : où la pierre s'arrêterait, de la plus courte à la plus longue portée */
    _zones() {
      const N = 120, z = [];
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
    /** OK sur la jauge : l'intensité est fixée, le lanceur s'élance */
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
      this._emit('onOrder', run.order.slice(), run.thrown);
      this._progress();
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
    /** la pierre est arrêtée : on la juge (cercle, bande, ligne), on dit où en est la manche, et on attend un instant avant la suivante */
    _done(last) {
      const st = last.stone;
      this._slideStop();
      this.padBrush = false;
      this.phase = 'result'; this.phaseT = 0;
      this._action();
      const v = this._judge(last);
      this.verdict = v;
      const yy = Math.min(st.y, G.back - 0.2), xx = clamp(st.x, -0.9, 0.9), z = 1.15;
      this._text(xx, yy, z, v.title, v.color, 1.0, 2.3);
      if (v.sub) this._text(xx, yy, z - 0.42, v.sub, '#ffffff', 0.6, 2.3);
      this._emit('onOrder', this.run.order.slice(), this.run.thrown);
      this._progress();
      this._emit('onMood', v.mood, 1100);
      this.moodT = 1.6; this.thr.cheerT = v.good ? 1 : 0; this.thr.sadT = v.bad ? 1 : 0;
      const mine = this._isHuman(last.team);
      sfx('cresult', mine ? (last.out ? -1 : last.ring) : last.out ? -1 : last.ring >= 0 && last.ring <= 1 ? 3 : -1);
      if (mine && last.ring === 0 && !last.out) { this._confetti(st.x, st.y, 14); this.flashT = 0.25; }
      else if (mine && v.good && !last.out) this._confetti(st.x, st.y, 8);
    }
    /** ce que la pierre a fait (cercle, bande, pierres chassées) et ce que vaut la manche à cet instant ; mood : la réaction de Micheline */
    _judge(last) {
      const t = last.takes, tm = last.team, ld = last.lead;
      let title, color = '#ffffff', good = false, bad = false;
      if (last.out === 'short') { title = tr('curling.verdict.short'); color = '#ff8a78'; bad = true; }
      else if (last.out === 'side') { title = tr('curling.verdict.side'); color = '#ff8a78'; bad = true; }
      else if (last.out === 'back') { title = tr('curling.verdict.back'); color = '#ff8a78'; bad = true; }
      else if (last.ring === 0) { title = tr('curling.verdict.button'); color = '#ffd34d'; good = true; }
      else if (last.ring === 1) { title = tr('curling.verdict.red'); color = '#ffb09f'; good = true; }
      else if (last.ring === 2) { title = tr('curling.verdict.white'); }
      else if (last.ring === 3) { title = tr('curling.verdict.blue'); color = '#bcd7ff'; }
      else if (last.house) { title = tr('curling.verdict.edge'); color = '#e6ecf8'; }
      else { title = tr('curling.verdict.outside'); color = '#cfd8ea'; }
      if (t.opp > 0) { title = trn('curling.verdict.takeout', t.opp); color = '#ffd34d'; good = true; bad = false; }
      else if (t.own > 0) { title = tr('curling.verdict.lost'); color = '#ff8a78'; good = false; bad = true; }
      let sub;
      if (ld.team < 0) sub = tr('curling.verdict.empty');
      else if (this.duo || ld.team === 1) sub = trn('curling.verdict.leadName', ld.pts, { name: this.names[ld.team] });
      else sub = trn('curling.verdict.leadYou', ld.pts);
      // la réaction de Micheline : contente d'un bon tir de son camp, ou d'une bêtise de l'adversaire
      let mood = 'happy';
      if (this._isHuman(tm)) mood = good ? 'wow' : bad ? 'ouch' : 'happy';
      else mood = good ? 'ouch' : bad ? 'wow' : 'normal';
      return { title, sub, color, good, bad, mood };
    }
    _nextStone() { this._startTurn(); }

    /* ------------------------------------------------------------------
       La fin d'une manche, puis de la partie
       ------------------------------------------------------------------ */
    /** toutes les pierres sont lancées : on compte (la pierre la plus proche du bouton décide) */
    _tally() {
      const run = this.run, res = run.closeEnd(), sc = run.score;
      this.endRes = res; this.tallyIds = new Set(res.ids);
      // le cercle qui sépare les pierres qui comptent des autres : la distance de la meilleure pierre de l'adversaire
      let rad = 0;
      if (res.team >= 0) { rad = 9; for (const s of run.sim.stones) if (C.inHouse(s) && s.team !== res.team) rad = Math.min(rad, Math.hypot(s.x, s.y - TEE)); }
      this.tallyRing = res.team >= 0 && rad < 9 ? rad : null;
      this.phase = 'tally'; this.phaseT = 0; this.verdict = null; this.texts.length = 0;
      this._action();
      this._emit('onScore', sc[0], sc[1]);
      this._emit('onMatch', this._info());
      let title, mood = 'normal', good = false;
      const nm = this.names;
      if (res.team < 0) title = tr('curling.tally.none');
      else if (this.duo) title = tr('curling.tally.name', { n: res.pts, name: nm[res.team] });
      else if (res.team === 0) { title = tr('curling.tally.you', { n: res.pts }); good = true; mood = 'wow'; }
      else { title = tr('curling.tally.name', { n: res.pts, name: nm[1] }); mood = 'ouch'; }
      const sub = tr('curling.tally.score', { left: this.duo ? nm[0] : tr('curling.you'), a: sc[0], b: sc[1], right: nm[1] });
      this._text(0, TEE + 2.35, 0.4, title, good ? '#ffd34d' : res.team < 0 ? '#e6ecf8' : '#ffffff', 1.5, TALLY_HOLD - 0.3);
      this._text(0, TEE + 2.35, 0.4, sub, '#ffffff', 0.7, TALLY_HOLD - 0.3, 1.5);           // posé juste sous le titre, quel que soit le cadrage
      this._emit('onMood', mood, 1500);
      this.moodT = 2.2; this.thr.cheerT = good ? 1 : 0; this.thr.sadT = !good && res.team === 1 && !this.duo ? 1 : 0;
      if (res.team >= 0) { sfx('star', res.team === 0 || this.duo ? 1 : 0); if (res.team === 0 || this.duo) for (let i = 0; i < 3; i++) this._confetti(rand(-1, 1), TEE + rand(-0.8, 0.8), 7); }
      else sfx('miss');
    }
    _afterTally() {
      const run = this.run;
      if (run.over) { this._endMatch(); return; }
      run.nextEnd();
      this.tallyIds = null; this.tallyRing = null; this.endRes = null;
      this.parts.length = 0;
      this._emit('onMatch', this._info());
      this._emit('onOrder', run.order.slice(), 0);
      const hm = run.hammer;
      this._emit('onBanner', run.extra ? tr('curling.banner.decisive') : tr('curling.banner.end', { n: run.end }),
        hm === 0 && !this.duo ? tr('curling.banner.lastYou') : tr('curling.banner.lastName', { name: this.names[hm] }), 1500);
      this._startTurn();
    }
    _endMatch() {
      const run = this.run, w = run.winner, draw = w < 0, sc = run.score;
      const win = !draw && (this.duo || w === 0);
      this.mode = win ? 'won' : 'lost'; this.phase = 'end'; this.endT = win ? END_WIN : END_LOSE; this.draw = draw;
      this.fast = false;
      this._action();
      const th = this.thr, nm = this.names, txt = tr('curling.banner.score', { a: sc[0], b: sc[1] }), vs = tr('curling.banner.scoreVs', { a: sc[0], b: sc[1], name: nm[1] });
      th.enter = 1; th.side = w === 1 ? 1 : -1; th.look = this.looks[w === 1 ? 1 : 0];
      this.moodT = 9; th.cheerT = 0; th.sadT = 0;
      if (draw) {
        this._emit('onBanner', tr('curling.banner.draw'), txt, 2200);
        this._emit('onMood', 'happy', 1800);
        sfx('star', 1);
      } else if (this.duo) {
        this._emit('onBanner', tr('curling.banner.wins', { name: nm[w] }), txt, 2400);
        this._emit('onMood', 'wow', 2400);
        th.cheerT = 1;
        for (let i = 0; i < 5; i++) this._confetti(rand(-1.6, 1.6), rand(TEE - 3, TEE + 1.5), 12);
        sfx('win');
      } else if (win) {
        this._emit('onBanner', tr('curling.banner.win'), vs, 2400);
        this._emit('onMood', 'wow', 2400);
        th.cheerT = 1;
        for (let i = 0; i < 5; i++) this._confetti(rand(-1.6, 1.6), rand(TEE - 3, TEE + 1.5), 12);
        sfx('win');
      } else {
        this._emit('onBanner', tr('curling.banner.lose'), vs, 2200);
        this._emit('onMood', 'ouch', 1800);
        th.cheerT = 1;                                                 // c'est l'adversaire qui saute de joie
        sfx('lose');
      }
    }
    _finish() {
      if (this.endSent) return;
      this.endSent = true;
      const lv = this.lv, run = this.run, win = this.mode === 'won', margin = run.margin;
      let takeouts = 0;
      for (const h of run.history) if (h.team === 0) takeouts += h.takes.opp;
      this._emit('onEnd', {
        curling: true, duo: this.duo, win, draw: this.draw, winner: run.winner, stars: win && !this.duo ? C.starsFor(margin, lv) : 0,
        round: this.round, levelId: lv.id, name: lv.name, place: lv.place, tier: lv.tier, scene: this.scene, names: this.names.slice(),
        you: run.score[0], opp: run.score[1], margin, card: [run.card[0].slice(), run.card[1].slice()], ends: lv.ends, played: run.card[0].length,
        rival: lv.rival.name, rivalId: lv.rival.id, stones: lv.stones, starGoals: lv.stars, takeouts, seconds: Math.round(this.time),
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
      const real = dt;
      if (this.fast && this.mode === 'play' && !this.human && FAST_PHASES[this.phase]) dt *= FASTX;
      this.t += dt; this.bt += dt;
      this.shake = Math.max(0, this.shake - dt * 2.6);
      this.flashT = Math.max(0, this.flashT - dt);
      this._updateFx(dt);
      if (this.mode === 'ready') {
        this.readyT -= dt;
        if (this.readyT <= 0) { this.mode = 'play'; this._startTurn(); this._emit('onBanner', tr('common.go'), '', 700); sfx('go'); }
      } else if (this.mode === 'play') {
        this.time += real;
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
      const lv = this.lv, run = this.run, ph = this.phase;
      if (ph === 'aim') {
        const dir = (this.keys[1] ? 1 : 0) - (this.keys[3] ? 1 : 0);
        for (const d of [1, 3]) this.hold[d] = this.keys[d] ? this.hold[d] + dt : 0;
        if (dir) {
          const h = this.hold[dir > 0 ? 1 : 3], sp = CFG.aimSpeed * (AIM_SLOW + (1 - AIM_SLOW) * clamp01(h / 0.7));
          this.aim = clamp(this.aim + dir * sp * dt, -CFG.aimMax, CFG.aimMax);
        }
      } else if (ph === 'power') {
        this.gnow = C.gaugeAt(this.gt, lv);
        this.gt += dt;
      } else if (ph === 'think') {
        if (!this.thinker.done) this.thinker.step(BUDGET);
        if (this.thinker.done && this.phaseT >= this.thinkMin) this._aiAim();
      } else if (ph === 'aiaim') {
        if (this.phaseT >= AIM_SHOW) this._aiThrow();
      } else if (ph === 'lunge') {
        if (!this.human) this.gnow = this.exec.g * easeOut(this.phaseT / 0.3);
        if (this.phaseT >= CFG.lunge) this._release();
      } else if (ph === 'slide') {
        if (this.human) { const b = this._brushInput(); run.setBrush(b[0], b[1]); }
        else { const k = this.sweeper.update(run.sim, dt); run.setBrush(k.l, k.r); }
        const ev = run.advance(dt);
        this._handle(ev);
        this._slideSync();
      } else if (ph === 'result') {
        if (this.phaseT >= RESULT_HOLD) this._nextStone();
      } else if (ph === 'tally') {
        if (this.phaseT >= TALLY_HOLD) this._afterTally();
      }
    }

    _handle(evs) {
      for (const e of evs) {
        if (e.t === 'hit') this._impact(e);
        else if (e.t === 'out') this._out(e.stone, e.why);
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

    /** la caméra suit la pierre : de loin pour viser, de près (la maison) quand elle approche ; revient pour la suivante ; la maison entière pour le décompte */
    _updateCamera(dt) {
      let target = 0;
      const run = this.run;
      if (this.mode === 'play' || this.mode === 'won' || this.mode === 'lost') {
        if (this.phase === 'slide' || this.phase === 'result') {
          const st = run.sim.active, y = st ? Math.min(st.y, TEE + 1) : TEE;
          target = smooth((y - 1.8) / 5.2);
        } else if (this.phase === 'tally' || this.phase === 'end') target = 0.92;
      }
      this.focus += (target - this.focus) * (1 - Math.exp(-dt * (target > this.focus ? 2.6 : 3.4)));
    }

    /** les personnages : le lanceur (s'accroupit, s'élance, se redresse, saute de joie ou baisse la tête) et ses deux brosseurs, qui courent à côté de la pierre */
    _updateActors(dt) {
      const th = this.thr, run = this.run, lv = this.lv, ph = this.phase;
      let crouchT = 0.72, yT = THROWER_Y, rate = 4;
      if (ph === 'lunge') { const k = easeOut(this.phaseT / CFG.lunge); crouchT = 0.72 + 0.28 * k; yT = THROWER_Y + 1.2 * k; rate = 14; }
      else if (ph === 'slide') { crouchT = 0.22; yT = 0.95; rate = 1.4; }
      else if (ph === 'result' || ph === 'end' || ph === 'tally') { crouchT = 0.1; yT = th.y; }
      if (this.mode === 'ready') crouchT = 0.72;
      th.y += (yT - th.y) * Math.min(1, dt * rate);
      th.crouch += (crouchT - th.crouch) * Math.min(1, dt * 7);
      th.enter = Math.max(0, th.enter - dt * 2.2);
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
        else if (ph === 'tally' || ph === 'end') { tx = side * (G.half + 1.5); ty = sw.y; rt = 3; }                // ils quittent la glace : on veut voir toute la maison
        else if (ph === 'result') {                                                    // ils s'écartent : on veut voir la pierre
          const ls = run.last && run.last.stone;
          tx = side * (G.half - 0.55); ty = Math.min(sw.y, (ls ? Math.min(ls.y, G.back) : sw.y) - 1.4); rt = 4;
        } else { tx = side * SWEEP_X; ty = SWEEP_WAIT_Y; rt = 4; }
        if (ph !== 'tally' && ph !== 'end') tx = clamp(tx, -G.half + 0.25, G.half - 0.25);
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
    /** un mot qui flotte au-dessus de la glace ; dy : de combien d'unités d'écran on le descend sous son point d'ancrage (pour empiler deux textes) */
    _text(x, y, z, text, color, k, life, dy) {
      this.texts.push({ x, y, z, text, color: color || '#fff', k: k || 1, age: 0, life: life || 1.4, dy: dy || 0 });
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
      T.drawSheet(ctx, cam, this.scene);
      const ph = this.phase, playing = this.mode === 'play' || this.mode === 'ready', t = this.t;
      // la ligne de visée (celle du joueur) ; l'adversaire, lui, montre sa cible : le balai du capitaine posé sur la glace
      if (playing && this.human && (ph === 'aim' || ph === 'power')) this._drawAim(ctx);
      if (playing && !this.human && this.plan && (ph === 'aiaim' || ph === 'lunge' || ph === 'slide')) {
        const pl = this.plan, pulse = 0.5 + 0.5 * Math.sin(t * 7);
        T.drawRing(ctx, cam, pl.x, pl.y, 0.2 + 0.05 * pulse, '#ffd34d', 3, [6, 5]);
        T.drawRing(ctx, cam, pl.x, pl.y, 0.06, '#ffd34d', 3);
      }
      if (this.tallyRing && ph === 'tally') {                                   // le cercle de la meilleure pierre de l'adversaire : celles qui sont dedans comptent
        const k = clamp01(this.phaseT / 0.5);
        T.drawRing(ctx, cam, 0, TEE, this.tallyRing * k, '#ffffff', 3, [8, 6]);
      }
      // les objets, du plus loin au plus proche
      const items = [];
      for (const s of run.sim.stones) {
        let alpha = 1, lift = 0;
        if (s.out) {
          const age = t - (s.fxT == null ? -9 : s.fxT);
          if (age > 0.75) continue;
          alpha = 1 - age / 0.75; lift = age * 0.5;
        }
        const glow = !s.out && ((ph === 'result' && run.last && run.last.stone === s && this.phaseT < RESULT_HOLD) || (ph === 'tally' && this.tallyIds && this.tallyIds.has(s.id)));
        items.push({ y: s.y, f: () => T.drawStone(ctx, cam, s.x, s.y, s.team, { alpha, lift, glow, t }) });
      }
      if (playing && (ph === 'think' || ph === 'aiaim' || ph === 'aim' || ph === 'power' || ph === 'lunge') && run.left > 0 && run.next >= 0) {
        const hy = G.rel + (ph === 'lunge' ? 0.3 * easeOut(this.phaseT / CFG.lunge) : 0), team = this.turn;
        items.push({ y: hy, f: () => T.drawStone(ctx, cam, 0, hy, team, { glow: ph === 'aim', t }) });
      }
      const th = this.thr, bt = this.bt;
      items.push({ y: th.y, f: () => {
        const p = cam.proj(th.x + th.side * 2.6 * th.enter * th.enter, th.y, 0, this._p || (this._p = {}));
        T.drawThrower(ctx, p.x, p.y, p.k * 1.22, { crouch: th.crouch, breath: C.lungs(bt, lv), lean: th.lean, cheer: th.cheer, sad: th.sad, t, look: th.look });
        if (this.mode === 'play' && ph === 'think') T.drawBubble(ctx, p.x + p.k * 0.55, p.y - p.k * 2.1, p.k * 0.5, t);
      } });
      if (this.mode === 'play' || this.mode === 'ready' || this.mode === 'won' || this.mode === 'lost') {
        for (let i = 0; i < 2; i++) {
          const sw = this.sw[i], side = i ? 1 : -1, st = run.sim.active, tracking = ph === 'slide' && st, team = this.turn;
          items.push({ y: sw.y, f: () => T.drawSweeper(ctx, cam, sw.x, sw.y, { kind: i, team, side, run: sw.run, scrub: sw.scrub, moving: sw.moving, t, hx: tracking ? st.x + side * 0.2 - sw.x : -side * 0.15, hy: tracking ? st.y + 0.55 - sw.y : 0.5 }) });
        }
      }
      items.sort((a, b) => b.y - a.y).forEach((it) => it.f());
      this._drawFx(ctx);
      if (this.mode === 'play') this._drawTag(ctx);
      ctx.restore();
    }

    /** qui lance : une pastille au haut de la piste, de la couleur des pierres de l'équipe */
    _drawTag(ctx) {
      const ph = this.phase, tg = this.lay.tag, run = this.run;
      if (!(ph === 'think' || ph === 'aiaim' || ph === 'aim' || ph === 'power' || ph === 'lunge' || ph === 'slide')) return;
      const team = this.turn, nm = this.names[team], solo = !this.duo;
      const last = run.leftOf(team) === 1 && (run.hammer === team || (solo && team === 0));          // sa dernière pierre de la manche
      const key = this.duo ? 'curling.turn.name' : team === 0 ? 'curling.turn.you' : 'curling.turn.rival';
      const text = tr(key + (last ? 'Last' : ''), { name: nm.toUpperCase() });
      T.drawTag(ctx, tg.x, tg.y, text, team, tg.size, tg.maxW);
    }

    /** la ligne de visée : des points qui avancent vers la maison ; en phase d'intensité, la pierre fantôme montre où elle s'arrêterait */
    _drawAim(ctx) {
      const cam = this.cam, lv = this.lv, ph = this.phase, phase = (this.t * 0.9) % 1, team = this.turn;
      if (ph === 'aim') {
        const sway = C.swayAt(this.bt, lv), ang = this.aim + sway;
        T.drawAimLine(ctx, cam, this.aim, lv.curl, 0.6, CFG.sMax, { alpha: 0.3, dot: 0.045, ds: 0.6 });                   // le centre : là où l'on pointe
        T.drawAimLine(ctx, cam, ang, lv.curl, 0.5, CFG.sMax, { phase, fade: true, grow: true });                        // le tremblement : là où la pierre irait maintenant
      } else {
        const s = C.reachOf(this.gnow), ang = this.locked;
        T.drawAimLine(ctx, cam, ang, lv.curl, s, CFG.sMax, { phase, alpha: 0.32, dot: 0.05 });
        T.drawAimLine(ctx, cam, ang, lv.curl, 0.5, s, { phase, dot: 0.075 });
        const l = this._land(ang, s), col = l.kind === 'house' ? '#38d070' : l.kind === 'between' ? '#ffd34d' : '#ff6a55';
        T.drawStone(ctx, cam, l.x, l.y, team, { alpha: 0.5, shadow: false });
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
        T.text(ctx, t.text, clamp(p.x, K.x + hw, K.x + K.w - hw), clamp(p.y, K.y + unit, K.y + K.h - unit * (1 + t.dy)) + t.dy * unit, fs, t.color, 'center');
        ctx.globalAlpha = 1;
      }
    }

    /** les cadrans : souffle, intensité, endurance, tableau des manches, aide des touches */
    _drawWidgets(ctx) {
      const lay = this.lay, lv = this.lv, run = this.run, ph = this.phase, c = lay.c, sim = run.sim;
      const playing = this.mode === 'play', mine = this.human;
      const aimOn = playing && mine && ph === 'aim', powerOn = playing && mine && ph === 'power', slideOn = playing && ph === 'slide';
      // le souffle
      const B = lay.balloon, amp = lv.sway * DEG;
      T.drawBreath(ctx, B.cx, B.cy, B.R, { lungs: C.lungs(this.bt, lv), sway: C.swayAt(this.bt, lv), amp, inhale: C.breathU(this.bt, lv) < 0.5, active: aimOn });
      // l'intensité
      const g = lay.gauge, shown = playing && (powerOn || ph === 'lunge' || ph === 'slide');
      T.drawGauge(ctx, g.x, g.y, g.w, g.h, g.vertical, { g: shown ? this.gnow : 0, zones: shown && mine ? this.zones : null, mark: mine ? this.mark : null, active: powerOn });
      // l'endurance des brosseurs
      const S = lay.stam;
      T.drawStamina(ctx, S.x, S.y, S.w, S.h, { v: sim.stamina, l: slideOn ? sim.bl : 0, r: slideOn ? sim.br : 0, active: slideOn && mine });
      if (lay.mode === 'wide') {
        const sweepLabel = tr('curling.panel.sweep');
        T.text(ctx, sweepLabel, S.label.x, S.label.y, T.fitText(ctx, sweepLabel, c * 0.72, lay.right.w * 0.8), '#2457b3', 'center', true);
        if (lay.tip) this._drawTip(ctx);
        if (lay.board) this._drawBoard(ctx);
      }
      // l'aide des touches, posée au bas de la piste
      const items = this._hintItems();
      if (items && playing) T.drawHint(ctx, lay.hint.x, lay.hint.y, items, lay.hint.size, lay.hint.maxW, 0.96);
    }
    _hintItems() {
      const touch = document.body.classList.contains('touch') && !document.body.classList.contains('kb');
      const ok = (key) => '[' + (touch ? tr('curling.action.' + key) : tr('curling.action.ok')) + ']';
      const ph = this.phase;
      if (this.human) {
        if (ph === 'aim') return ['<', '>', tr('curling.hint.aim'), ok('fix')];
        if (ph === 'power') return [ok('throw'), 'v', tr('curling.hint.back')];
        if (ph === 'slide') return ['<', '>', tr('curling.hint.guide'), '^', tr('curling.hint.push')];
        return null;
      }
      if (ph === 'think') return [tr('curling.hint.thinks', { name: this.names[1] })];
      if (ph === 'slide') return touch ? [tr('curling.hint.hold'), ok('fast')] : [ok('ok'), tr('curling.hint.holdFast')];
      return null;
    }
    /** les conseils du cadran de gauche : du plus long au plus court, on prend le premier qui tient */
    _tipTexts() {
      const ph = this.phase;
      if (this.mode !== 'play') return [];
      if (ph === 'tally') return [tr('curling.tip.tally'), tr('curling.tip.tallyShort')];
      if (this.human) {
        if (ph === 'aim') return [tr('curling.tip.aim'), tr('curling.tip.aimShort')];
        if (ph === 'power') return [tr('curling.tip.power'), tr('curling.tip.powerShort')];
        if (ph === 'lunge' || ph === 'slide') return [tr('curling.tip.brush'), tr('curling.tip.brushShort')];
        if (ph === 'result' && this.verdict) return [this.verdict.sub || this.verdict.title];
        return [];
      }
      if (ph === 'think' || ph === 'aiaim') return [tr('curling.tip.rival', { name: this.names[1] }), tr('curling.hint.thinks', { name: this.names[1] })];
      if (ph === 'lunge' || ph === 'slide') return [tr('curling.tip.watch'), tr('curling.tip.watchShort')];
      if (ph === 'result' && this.verdict) return [this.verdict.sub || this.verdict.title];
      return [];
    }
    _drawTip(ctx) {
      const tip = this.lay.tip, texts = this._tipTexts();
      let lines = null;
      for (const tx of texts) { lines = wrapLines(ctx, tx, tip.size, tip.w); if (lines.length <= tip.lines) break; }
      if (!lines) return;
      lines.slice(0, tip.lines).forEach((ln, i) => T.text(ctx, ln, tip.x + tip.w / 2, tip.y + i * tip.size * 1.2, tip.size, '#2b3f78', 'center', true));
    }
    /** le tableau des manches : les points de chaque équipe à chaque manche, et le total */
    _drawBoard(ctx) {
      const b = this.lay.board, run = this.run, lv = this.lv, c = this.lay.c, rh = b.rowH, card = run.card;
      const cols = Math.max(lv.ends, run.end), lw = rh * 1.05, tw = rh * 1.3;
      const cw = Math.min(rh * 1.05, (b.w - lw - tw) / cols), total = lw + cols * cw + tw, x0 = b.x + (b.w - total) / 2, y0 = b.y;
      const scoreLabel = tr('curling.panel.score');
      T.text(ctx, scoreLabel, this.lay.left.x + this.lay.left.w / 2, y0 - rh * 0.5 - c * 0.2, T.fitText(ctx, scoreLabel, c * 0.66, this.lay.left.w * 0.85), '#2457b3', 'center', true);
      const cell = (x, y, w, fill, dash) => {
        D.roundRect(ctx, x + 1.5, y + 1.5, w - 3, rh - 3, rh * 0.2); ctx.fillStyle = fill; ctx.fill();
        ctx.lineWidth = Math.max(1.4, rh * 0.06); ctx.strokeStyle = INK; ctx.setLineDash(dash ? [rh * 0.15, rh * 0.15] : []); ctx.stroke(); ctx.setLineDash([]);
      };
      const fs = rh * 0.52, cur = run.over ? -1 : run.end - 1;
      for (let e = 0; e < cols; e++) {                                                    // l'en-tête : le numéro de chaque manche
        const x = x0 + lw + e * cw, extra = e >= lv.ends;
        cell(x, y0, cw, e === cur ? '#ffe27a' : '#eaf0fb', false);
        T.text(ctx, extra ? '+' : String(e + 1), x + cw / 2, y0 + rh * 0.54, fs * 0.9, '#14295a', 'center', true);
      }
      cell(x0 + lw + cols * cw, y0, tw, '#14295a', false);
      T.text(ctx, tr('curling.panel.total'), x0 + lw + cols * cw + tw / 2, y0 + rh * 0.54, fs * 0.78, '#fffdf6', 'center', true);
      for (let tm = 0; tm < 2; tm++) {
        const y = y0 + rh * (tm + 1), col = T.TEAM[tm];
        D.circle(ctx, x0 + lw / 2, y + rh / 2, rh * 0.34); ctx.fillStyle = col.cap; ctx.fill(); ctx.lineWidth = Math.max(1.4, rh * 0.07); ctx.strokeStyle = INK; ctx.stroke();
        D.circle(ctx, x0 + lw / 2, y + rh / 2, rh * 0.14); ctx.fillStyle = col.light; ctx.fill();
        for (let e = 0; e < cols; e++) {
          const x = x0 + lw + e * cw, v = card[tm][e];
          if (v == null) { cell(x, y, cw, '#ffffff', true); continue; }
          cell(x, y, cw, v > 0 ? '#ffe27a' : '#f4f6fb', false);
          T.text(ctx, String(v), x + cw / 2, y + rh * 0.54, fs, v > 0 ? '#14295a' : '#8a96b4', 'center', true);
        }
        cell(x0 + lw + cols * cw, y, tw, '#fffdf6', false);
        T.text(ctx, String(run.score[tm]), x0 + lw + cols * cw + tw / 2, y + rh * 0.54, fs * 1.15, '#14295a', 'center', true);
      }
    }

    /** état résumé (tests) */
    snapshot() {
      const run = this.run, st = run && run.sim.active;
      return {
        mode: this.mode, phase: this.phase, round: this.round, duo: this.duo, turn: this.turn, human: this.human, thinking: !!(this.thinker && !this.thinker.done),
        score: run ? run.score.slice() : [0, 0], end: run ? run.end : 0, ends: this.lv ? this.lv.ends : 0, left: run ? run.left : 0, thrown: run ? run.thrown : 0, hammer: run ? run.hammer : 0,
        order: run ? run.order.slice() : [], card: run ? [run.card[0].slice(), run.card[1].slice()] : [[], []], over: run ? run.over : false, winner: run ? run.winner : -1,
        aim: this.aim, locked: this.locked, reach: this.reach, gauge: this.gnow, focus: this.focus, layout: this.lay ? this.lay.mode : '', sliding: run ? run.sliding : false,
        stone: st ? { x: st.x, y: st.y, out: st.out, moving: st.moving } : null, stamina: run ? run.sim.stamina : 1, fast: this.fast,
        stones: run ? run.sim.stones.map((s) => ({ id: s.id, team: s.team, x: +s.x.toFixed(3), y: +s.y.toFixed(3), out: s.out })) : [],
      };
    }
  }

  MG.CurlingGame = CurlingGame;
})();
