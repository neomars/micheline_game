/* Tranch'Breizh — le mode infini, « Le Tour de Bretagne ».
   Pas de score à atteindre : la partie dure tant qu'il reste une coiffe. Pour que ça ne devienne jamais monotone :
   - des ÉTAPES de 48 s : à chaque étape, le décor et la musique changent (Cancale, Saint-Malo, Mont-Saint-Michel, puis on repart, en plus dur) ;
   - une difficulté « en dents de scie » : elle monte pendant l'étape, retombe un peu au début de la suivante, et chaque étape finit par un fest-noz ;
   - des ÉVÉNEMENTS surprise, un ou deux par étape : pluie de crêpes, banc d'oursins, zone ×2, brume ;
   - une coiffe regagnée à chaque étape, un bonus d'étape sans faute, et des RANGS (de mousse à légende bretonne) pour sentir qu'on progresse.
   Le « directeur » ci-dessous règle le moteur (game.js) en direct. Les niveaux normaux n'y touchent en rien. */
(function () {
  'use strict';
  const MG = window.MG, U = MG.util;
  const tr = MG.t;                                           // les textes viennent de js/lang/<langue>/slice.js
  const STAGE_LEN = 48;            // secondes de jeu par étape
  const BONUS_SECONDS = 6;         // durée du fest-noz qui clôt chaque étape
  const GRACE = 2.2;               // secondes sans pénalité après un fest-noz ou une pluie de crêpes : les produits encore en l'air ne coûtent rien
  const SLOTS = [0.6, 0.69, 0.78]; // hauteurs (part de l'écran) des petits messages : sous les gros bandeaux, qui occupent le centre
  const sfx = (name, a, b) => { const au = MG.audio; if (au && au[name]) au[name](a, b); };

  /* les trois lieux, dans l'ordre : décor, coiffe et liste de musique de chaque niveau normal */
  const STAGES = MG.levels.map((l) => ({ scene: l.scene, tier: l.tier, place: l.place, list: l.id }));
  const POOLS = MG.levels.map((l) => l.pool);       // produits : de plus en plus variés (bronze, argent, or)

  const RANKS = [
    { at: 0, name: tr('slice.rank.mousse') },
    { at: 40, name: tr('slice.rank.matelot') },
    { at: 100, name: tr('slice.rank.pecheur') },
    { at: 180, name: tr('slice.rank.corsaire') },
    { at: 300, name: tr('slice.rank.crepier') },
    { at: 460, name: tr('slice.rank.capitaine') },
    { at: 700, name: tr('slice.rank.amiral') },
    { at: 1000, name: tr('slice.rank.gardien') },
    { at: 1500, name: tr('slice.rank.legende') },
  ];

  /* courbe de difficulté : « intensité » i (0 au départ, +1 par étape) → réglages. Entre deux repères on interpole ; au-delà du dernier, on plafonne.
     colonnes : i, délai entre vagues (s), produits par vague, max par vague, max à l'écran, chance d'oursin, oursins max, gravité, blocage (s), aide des zones */
  const CURVE = [
    [0, 1.70, 1.0, 3, 6, 0.00, 1, 1.50, 0.20, 1.00],
    [0.6, 1.50, 1.5, 3, 6, 0.05, 1, 1.53, 0.22, 0.95],
    [1.5, 1.30, 2.1, 3, 7, 0.09, 1, 1.58, 0.25, 0.88],
    [2.5, 1.15, 2.6, 4, 8, 0.13, 2, 1.64, 0.28, 0.80],
    [3.5, 1.02, 3.1, 5, 9, 0.16, 2, 1.70, 0.31, 0.68],
    [5, 0.92, 3.6, 5, 10, 0.19, 2, 1.76, 0.35, 0.55],
    [7, 0.80, 4.0, 6, 11, 0.21, 3, 1.83, 0.39, 0.45],
    [10, 0.70, 4.4, 6, 12, 0.23, 3, 1.90, 0.42, 0.35],
  ];
  function curve(i) {
    let k = 0;
    while (k < CURVE.length - 2 && i > CURVE[k + 1][0]) k++;
    const a = CURVE[k], b = CURVE[k + 1];
    const f = U.clamp((i - a[0]) / (b[0] - a[0]), 0, 1);
    const v = (j) => U.lerp(a[j], b[j], f);
    return { interval: v(1), count: v(2), maxCount: Math.round(v(3)), maxItems: Math.round(v(4)), hazard: v(5), maxHaz: Math.round(v(6)), g: v(7), lock: v(8), hint: v(9) };
  }
  /** les figures de lancer s'enrichissent avec l'intensité */
  function patterns(i) {
    const p = [['spread', 5], ['stream', 2], ['sides', 1.5]];
    if (i >= 1.4) p.push(['cross', Math.min(2, i - 1)]);
    if (i >= 2) p.push(['fan', Math.min(2, i - 1.5)]);
    if (i >= 3) p.push(['quad', Math.min(2, i - 2.5)]);
    return p;
  }

  /* ---------- les événements surprise ----------
     from : première étape où ils peuvent arriver ; w : poids du tirage ; dur : durée (s)
     tune : réglages de lancer pendant l'événement ; safe : rien ne se perd ; double : points ×2 ; hot : une zone ×2 ; fog : zones non éclairées */
  const EVENTS = {
    crepes: {
      title: tr('slice.event.crepes.title'), sub: tr('slice.event.crepes.sub'), badge: tr('slice.event.crepes.badge'), c1: '#ffe6a0', c2: '#e8a33a',
      dur: 6.5, from: 1, w: 3, safe: true, double: true,
      tune(lv) {
        lv.pool = ['crepes']; lv.count = [4, 4]; lv.maxCount = 5; lv.maxItems = 16; lv.hazard = [0, 0]; lv.special = 0;
        lv.interval = [0.95, 0.95]; lv.patterns = [['fan', 3], ['stream', 2], ['spread', 1]];
      },
    },
    urchins: {
      title: tr('slice.event.urchins.title'), sub: tr('slice.event.urchins.sub'), badge: tr('slice.event.urchins.badge'), c1: '#d9b2ff', c2: '#7b3fa8',
      dur: 10, from: 2, w: 2,
      tune(lv) {
        lv.count = [2.3, 2.3]; lv.maxCount = 4; lv.maxItems = 9; lv.hazard = [0.3, 0.3]; lv.maxHazards = 3;
        lv.interval = [1.2, 1.2]; lv.special = 0;
      },
      end(d, ev) { if (d.g.hazardHits === ev.hits0 && d.g.sliced - ev.sliced0 >= 6) d.bonus(25, tr('slice.bonus.dodged')); },
    },
    gold: {
      title: tr('slice.event.gold.title'), sub: tr('slice.event.gold.sub'), badge: tr('slice.event.gold.badge'), c1: '#ffb3da', c2: '#ff5ca8',
      dur: 14, from: 1, w: 3, hot: true,
    },
    fog: {
      title: tr('slice.event.fog.title'), sub: tr('slice.event.fog.sub'), badge: tr('slice.event.fog.badge'), c1: '#e6eefc', c2: '#8aa4cf',
      dur: 11, from: 2, w: 2, fog: true,
    },
  };

  /** une partie neuve : l'objet « niveau » que le moteur lit (le directeur en réécrit les réglages en cours de route) */
  function make() {
    return {
      id: 'endless', endless: true, tier: STAGES[0].tier, name: tr('common.endless.name'), place: tr('common.endless.place'), scene: STAGES[0].scene,
      blurb: tr('slice.endless.blurb'),
      level: 0, target: Infinity, lives: 3, g: 1.5,
      pool: POOLS[0], interval: [1.7, 1.7], count: [1, 1], maxCount: 3, maxItems: 6,
      hazardFrom: 0, hazard: [0, 0], maxHazards: 1, special: 0.035,
      entries: { down: 5, left: 3, right: 3, up: 1.5 }, whiffLock: 0.2, hint: 1,
      patterns: patterns(0),
    };
  }

  class Director {
    constructor(game, level) {
      this.g = game; this.lv = level;
      this.stage = 1; this.stageT = 0; this.phase = 'play';       // 'play' : l'étape se joue ; 'bonus' : fest-noz de fin d'étape
      this.time = 0; this.rank = 0; this.events = 0; this.perfect = 0;
      this.ev = null; this.lastEv = ''; this.evWait = U.rand(14, 19);
      this.hotZone = -1; this.hotT = 0; this.safeT = 0; this.tuneT = 0; this.pct = -1; this.warmed = false;
      this.err0 = 0;                                              // fautes (produits tombés, oursins) au début de l'étape
      this.slotFree = [0, 0, 0];                                  // instant où chaque emplacement de message se libère
      this.log = [];                                              // journal (pour les tests) : [temps, texte]
      this._tune();
      this._announce(true);
    }

    get place() { return STAGES[(this.stage - 1) % STAGES.length]; }

    /** intensité : +1 par étape, plus une montée pendant l'étape ; un début d'étape un peu plus calme (dents de scie) */
    _intensity() {
      const f = Math.min(1, this.stageT / STAGE_LEN);
      const calm = 0.35 * Math.max(0, 1 - this.stageT / 7);
      return Math.max(0, (this.stage - 1) + 0.9 * f - calm);
    }

    /** écrit les réglages de la difficulté dans l'objet « niveau » que lit le moteur */
    _tune() {
      const lv = this.lv, i = this._intensity(), c = curve(i), k = U.clamp(i / 3, 0, 1);
      lv.interval = [c.interval, c.interval];
      lv.count = [c.count, c.count];
      lv.maxCount = c.maxCount; lv.maxItems = c.maxItems;
      lv.hazardFrom = 0;
      lv.hazard = i < 0.5 ? [0, 0] : [c.hazard, c.hazard];
      lv.maxHazards = c.maxHaz;
      lv.g = c.g; lv.whiffLock = c.lock; lv.hint = c.hint;
      lv.pool = i < 1.2 ? POOLS[0] : i < 2.6 ? POOLS[1] : POOLS[2];
      lv.entries = { down: U.lerp(5, 2, k), left: 3, right: 3, up: U.lerp(1.5, 3, k) };
      lv.patterns = patterns(i);
      lv.special = U.lerp(0.035, 0.045, k);
      if (this.ev && EVENTS[this.ev.id].tune) EVENTS[this.ev.id].tune(lv, c, i);
    }

    /** à appeler à chaque image pendant la partie (rdt : secondes réelles) */
    update(rdt) {
      const g = this.g;
      this.time += rdt;
      if (this.safeT > 0) this.safeT -= rdt;
      if (this.phase === 'play') {
        this.stageT += rdt;
        if (!this.warmed && this.stageT > 3) {                    // le décor suivant se prépare pendant le début calme de l'étape, pas au moment de changer
          this.warmed = true;
          g._sceneFor(STAGES[this.stage % STAGES.length].scene);
        }
        if (this.stageT >= STAGE_LEN) this._beginBonus();
      } else if (g.frenzyT <= 0) {
        this._nextStage();                                         // le fest-noz est fini : nouveau lieu
      }
      this._events(rdt);
      this.tuneT -= rdt;
      if (this.tuneT <= 0) { this.tuneT = 0.2; this._tune(); }
      this._flags();
      // rangs
      while (this.rank + 1 < RANKS.length && g.score >= RANKS[this.rank + 1].at) {
        this.rank++;
        this.say(tr('slice.rank.say', { name: RANKS[this.rank].name }), '#ffd23a', 56, 2.4);
        sfx('star', Math.min(this.rank, 4));
        this._note('rang ' + RANKS[this.rank].name);
      }
      // barre de progression de l'étape (une mise à jour par pour cent)
      const pct = this.phase === 'bonus' ? 100 : Math.floor((this.stageT / STAGE_LEN) * 100);
      if (pct !== this.pct) { this.pct = pct; g._emit('onStageBar', pct); }
    }

    _note(text) { this.log.push([Math.round(this.time * 10) / 10, text]); }

    /** drapeaux lus par le moteur : points doubles, rien ne se perd, brume, zone dorée */
    _flags() {
      const g = this.g, def = this.ev && EVENTS[this.ev.id];
      g.fxSafe = !!(def && def.safe) || this.safeT > 0;
      g.fxDouble = !!(def && def.double);
      g.fxFog = !!(def && def.fog);
      g.hotZone = def && def.hot ? this.hotZone : -1;
    }

    /** fin de partie : on rend au moteur ses drapeaux (la brume ne reste pas sur l'écran de résultat) */
    stop() {
      this.ev = null; this.hotZone = -1; this.safeT = 0;
      this._flags();
    }

    /** l'événement en cours, pour la jauge dessinée sous les touches du haut (null s'il n'y en a pas) */
    badge() {
      if (!this.ev) return null;
      const def = EVENTS[this.ev.id];
      return { label: def.badge, f: U.clamp(1 - this.ev.t / def.dur, 0, 1), c1: def.c1, c2: def.c2 };
    }

    /* ---------- événements ---------- */
    _events(rdt) {
      const g = this.g;
      if (this.ev) {
        const def = EVENTS[this.ev.id];
        this.ev.t += rdt;
        if (def.hot) {
          this.hotT -= rdt;
          if (this.hotT <= 0) {                                    // la zone dorée change toutes les 3,4 s
            let z;
            do { z = (Math.random() * 4) | 0; } while (z === this.hotZone);
            this.hotZone = z; this.hotT = 3.4;
          }
        }
        if (this.ev.t >= def.dur) this._endEvent();
      } else if (this.phase === 'play' && g.mode === 'play') {
        this.evWait -= rdt;
        if (this.evWait <= 0 && g.frenzyT <= 0 && this.stageT < STAGE_LEN - 10) this._startEvent();
      }
    }

    _startEvent(force) {                                           // force : un identifiant d'événement imposé (tests)
      const g = this.g;
      const ids = Object.keys(EVENTS).filter((id) => EVENTS[id].from <= this.stage && id !== this.lastEv);
      const id = force || U.weighted(ids.map((k) => ({ k, w: EVENTS[k].w }))).k;
      const def = EVENTS[id];
      this.ev = { id, t: 0, hits0: g.hazardHits, sliced0: g.sliced };
      this.lastEv = id; this.events++;
      if (def.hot) { this.hotZone = (Math.random() * 4) | 0; this.hotT = 3.4; }
      g._emit('onBanner', def.title, def.sub, 1700);
      sfx(id === 'urchins' ? 'tick' : 'power');
      this._note('événement ' + id);
      this._tune();
    }

    _endEvent() {
      const def = EVENTS[this.ev.id];
      if (def.end) def.end(this, this.ev);
      if (def.safe) this.safeT = GRACE;
      this._note('fin ' + this.ev.id);
      this.ev = null;
      this.hotZone = -1;
      this.evWait = U.rand(11, 18);
      this._tune();
    }

    /** petit message à l'écran (rang, bonus…) : trois emplacements dans la moitié basse, pour ne pas se chevaucher ni passer sous les bandeaux */
    say(str, color, size, life) {
      const g = this.g;
      let k = 0;
      for (let i = 1; i < SLOTS.length; i++) if (this.slotFree[i] < this.slotFree[k]) k = i;
      this.slotFree[k] = g.real + life * 0.75;
      g._text(g.W / 2, g.H * SLOTS[k], str, color, U.clamp((g.W * 0.9) / (str.length * 0.52), 20, size), life);
    }

    /** points de récompense, avec leur message */
    bonus(pts, label) {
      this.g._addScore(pts, 0, 0, '#ffd23a', true);
      this.say(label + ' +' + pts, '#6fe3ff', 48, 1.8);
      sfx('star', 1);
    }

    /* ---------- étapes ---------- */
    _beginBonus() {
      const g = this.g;
      this.phase = 'bonus';
      if (this.ev) this._endEvent();
      this.evWait = 99;
      if (g.frenzyT < BONUS_SECONDS) {
        if (g.frenzyT <= 0) { g.frenzyAcc = 0.1; g.specialCd = 16; }
        g.frenzyT = BONUS_SECONDS; g.lockT = 0;
        g._emit('onBanner', tr('slice.stage.fest'), tr('slice.stage.festSub', { n: this.stage }), 1500);
        sfx('power');
      }
      if (g.missed + g.hazardHits === this.err0) {                 // aucune coiffe perdue pendant l'étape
        this.perfect++;
        this.bonus(10 + 2 * this.stage, tr('slice.bonus.perfect'));
      }
      this._note('bonus');
    }

    _nextStage() {
      const g = this.g, lv = this.lv;
      this.stage++; this.stageT = 0; this.phase = 'play'; this.warmed = false;
      this.err0 = g.missed + g.hazardHits;
      this.evWait = U.rand(9, 14);
      this.safeT = GRACE;
      g.waveT = Math.max(g.waveT, 1.4);                            // un temps pour lire l'annonce avant la première vague
      const st = this.place;
      g.setScene(st.scene);
      g.flash = 0.9;                                               // l'éclair cache la coupe franche entre deux décors
      g.shake = Math.max(g.shake, 0.2);
      if (g.lives < lv.lives) {
        g.lives++;
        g._emit('onLives', g.lives, lv.lives, false);
        this.say(tr('slice.stage.hat'), '#ff9fc4', 50, 2);
      }
      this._announce(false);
      g._emit('onBanner', st.place, tr('slice.stage.label', { n: this.stage }), 1800);
      sfx('go'); sfx('star', 2);
      this._tune();
      this._note('étape ' + this.stage + ' ' + st.scene);
    }

    _announce(first) {
      const st = this.place;
      this.g._emit('onStage', { stage: this.stage, place: st.place, tier: st.tier, list: st.list, scene: st.scene, first });
    }

    /** bilan de la partie (envoyé avec l'écran de résultat) */
    summary() {
      const st = this.place;
      return { endless: true, stage: this.stage, place: st.place, tier: st.tier, rank: RANKS[this.rank].name, seconds: this.time, events: this.events, perfect: this.perfect };
    }
  }

  MG.Director = Director;
  MG.endless = { make, Director, STAGE_LEN, STAGES, RANKS, EVENTS, curve, patterns };
})();
