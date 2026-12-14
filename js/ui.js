/* Micheline — interface : accueil à cinq jeux, choix des coiffes, HUD, pause, résultats, carnet.
   Tous les dessins des menus se calent sur la taille de base de la page (1 rem, voir css/style.css),
   pour rester lisibles de loin sur une télé comme de près sur un téléphone. */
(function () {
  'use strict';
  const MG = window.MG;
  const U = MG.util, D = MG.draw, A = MG.art;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const rem = () => U.rem();
  const dprOf = () => Math.min(2, window.devicePixelRatio || 1);

  /* ---------- progression sauvegardée ---------- */
  const DEFAULT = { unlocked: ['bronze'], stars: {}, best: {}, discovered: [], howto: false, howto2: false, howto3: false, howto4: false, howto5: false, unlockAll: false, endlessStage: 0, duo5: false };
  let progress = Object.assign({}, DEFAULT, MG.store.get('progress', {}));
  const save = () => MG.store.set('progress', progress);
  const G2 = MG.galette;          // jeu 2, Galett'Breizh (js/galette)
  const G3 = MG.empil;            // jeu 3, Empil'Breizh (js/empil)
  const G4 = MG.fusion;           // jeu 4, Fusion'Breizh, le célèbre 4096 (js/fusion)
  const G5 = MG.curling;          // jeu 5, Curl'Breizh, le curling (js/curling)
  const isUnlocked = (id) => progress.unlockAll || progress.unlocked.indexOf(id) >= 0 || id === G2.places[0].id || id === G3.places[0].id || id === G4.places[0].id || id === G5.places[0].id;

  let game = null;
  let screen = 'hub';
  let current = null;
  let gameId = 1;               // le jeu ouvert depuis l'accueil : 1 = Tranch'Breizh, 2 = Galett'Breizh, 3 = Empil'Breizh, 4 = Fusion'Breizh, 5 = Curl'Breizh
  let g2 = null;                // le moteur du jeu 2 (créé au premier lancement)
  let current2 = null;          // la partie du jeu 2 en cours : { round, place }
  let g3 = null;                // le moteur du jeu 3
  let current3 = null;          // la partie du jeu 3 en cours : { round, place, endless }
  let g4 = null;                // le moteur du jeu 4
  let current4 = null;          // la partie du jeu 4 en cours : { round, place, endless }
  let g5 = null;                // le moteur du jeu 5
  let current5 = null;          // la partie du jeu 5 en cours : { round, place, duo }
  let order5 = [], thrown5 = 0; // Curl'Breizh : l'ordre des pierres de la manche (0 = les tiennes, 1 = l'adversaire) et combien sont lancées : pour le HUD
  let lastPeppers = -1;
  let portraitHinted = false;   // l'astuce « tourne le téléphone » (Galett'Breizh en portrait, au doigt) n'est donnée qu'une fois
  let hintNext = false;
  let mood = 'happy';
  let moodTimer = null;
  let bannerT = null;
  let toastT = null;
  let toastQueue = [];
  let lastLives = 3;
  let lastMax = 3;              // le nombre de vies (ou, au curling, de pierres) du dernier affichage : pour le refaire quand l'écran change de taille
  let uiRaf = 0;
  let endlessBest = 0;          // record du mode infini au début de la partie en cours
  let recordShown = false;      // l'annonce « Nouveau record ! » n'est faite qu'une fois par partie

  const MENU_SCENE = 'cancale';
  const BUBBLES = ['Demat ! Prêt à tout trancher ?', 'Du beurre salé, vite !', 'Attention aux oursins !', 'Les crêpes n’attendent pas !', 'Range bien tes caisses !', 'Yec’hed mat !'];

  /* ======================================================================
     Dessin dans des canvas du DOM
     ====================================================================== */
  /** taille réelle (en px CSS) d'un canvas dont la feuille de style fixe les dimensions : on efface d'abord l'ancienne taille imposée */
  function fitSize(cv) {
    cv.style.width = '';
    cv.style.height = '';
    // dimensions de mise en page (offsetWidth) : elles ne sont pas faussées par l'animation d'entrée (scale) des fenêtres
    return { w: cv.offsetWidth, h: cv.offsetHeight };
  }
  /** ornements bretons des écrans visibles : hermines, triskell (la couleur est celle du texte du canvas) */
  function paintOrn(root) {
    $$('canvas[data-orn]', root || document).forEach((cv) => {
      const s = fitSize(cv);
      if (s.w < 2 || s.h < 2) return;
      const col = window.getComputedStyle(cv).color;
      const kind = cv.dataset.orn;
      D.paintInto(cv, s.w, s.h, (ctx, w, h) => {
        if (kind === 'ermine') MG.orn.ermine(ctx, w / 2, h / 2, Math.min(w, h) * 0.92, col);
        else if (kind === 'triskell') MG.orn.triskell(ctx, w / 2, h / 2, Math.min(w, h) * 0.46, col);
        else if (kind === 'band') MG.orn.ermineRow(ctx, w, h, '#fffdf6', D.INK);
        else if (kind === 'bunting') MG.orn.bunting(ctx, w, h);
      });
    });
  }

  /* ======================================================================
     Navigation
     ====================================================================== */
  function go(name) {
    screen = name;
    document.body.dataset.screen = name;
    $('#screen-hub').classList.toggle('active', name === 'hub');
    $('#screen-levels').classList.toggle('active', name === 'levels');
    $('#hud').hidden = name !== 'play';
    document.body.dataset.game = String(gameId);
    ['pause', 'result', 'howto', 'howto2', 'howto3', 'howto4', 'howto5', 'carnet', 'credits'].forEach((m) => $('#screen-' + m).classList.remove('active'));
    $('#banner').hidden = true;
    $('#toast').hidden = true;
    toastQueue = [];
    MG.nav.reset();
    if (name === 'hub') { game.attract(MENU_SCENE); MG.audio.musicStart('menu'); paintHub(); }
    if (name === 'levels') { game.attract(MENU_SCENE); MG.audio.musicStart('menu'); renderLevels(); }
    startUiLoop();
    requestAnimationFrame(() => MG.nav.focusDefault());
  }
  /* fenêtres : on se souvient du bouton d'où l'on vient pour y revenir à la fermeture */
  function openModal(n) {
    MG.nav.push();
    const el = $('#screen-' + n);
    el.classList.add('active');
    paintOrn(el);
    requestAnimationFrame(() => MG.nav.focusDefault());
  }
  function closeModal(n) {
    const el = $('#screen-' + n);
    if (!el.classList.contains('active')) return;
    el.classList.remove('active');
    MG.nav.pop();
  }
  const modalOpen = () => !!document.querySelector('.screen.modal.active');

  function startLevel(lv) {
    if (lv.endless) lv = MG.endless.make();       // chaque partie infinie repart d'un niveau neuf : le directeur en réécrit les réglages en route
    current = lv;
    endlessBest = progress.best.endless || 0;
    recordShown = false;
    go('play');
    setupHud(lv);
    game.start(lv);
    MG.audio.musicStart(lv.endless ? MG.endless.STAGES[0].list : lv.id);     // la liste d'airs du niveau : bronze, silver ou gold (en mode infini, une par étape)
  }

  /** le moteur actif : celui de Galett'Breizh pendant une de ses parties, sinon celui du jeu 1 */
  const engine = () => (game && game.ext) || game;

  /** lance une manche du jeu 2 (1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on refait le tour en plus dur) */
  function startGalette(round) {
    gameId = 2;
    const place = G2.places[(round - 1) % G2.places.length];
    current2 = { round, place };
    go('play');
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();      // Entrée = poivre : aucun bouton ne doit rester sélectionné derrière
    setupHud2(place, round);
    if (!g2) g2 = new MG.GaletteGame(game, hooks2);
    game.ext = g2;
    g2.setInsets(gameInsets());
    hintNext = !portraitHinted && document.body.classList.contains('touch') && window.innerWidth < window.innerHeight * 1.25;
    if (hintNext) portraitHinted = true;
    g2.start(round);
    MG.audio.musicStart(place.tier);
  }

  /** lance une manche du jeu 3 (1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on refait le tour, plus vite) ou, avec opts.endless, le mode infini */
  function startEmpil(round, opts) {
    const endless = !!(opts && opts.endless);
    gameId = 3;
    const place = endless ? G3.endlessLevel() : G3.round(round);
    current3 = { round: endless ? 0 : round, place, endless };
    endlessBest = endless ? progress.best[place.id] || 0 : 0;
    recordShown = false;
    go('play');
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();      // Entrée = lâcher : aucun bouton ne doit rester sélectionné derrière
    setupHud3(place);
    if (!g3) g3 = new MG.EmpilGame(game, hooks3);
    game.ext = g3;
    g3.setInsets(gameInsets());
    g3.start(current3.round, { endless });
    MG.audio.musicStart(place.tier);
  }

  /** lance une manche du jeu 4 (1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on refait le tour, sur un plateau plus serré) ou, avec opts.endless, le mode infini */
  function startFusion(round, opts) {
    const endless = !!(opts && opts.endless);
    gameId = 4;
    const place = endless ? G4.endlessLevel() : G4.round(round);
    current4 = { round: endless ? 0 : round, place, endless };
    endlessBest = endless ? progress.best[place.id] || 0 : 0;
    recordShown = false;
    go('play');
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();      // Entrée = annuler : aucun bouton ne doit rester sélectionné derrière
    setupHud4(place);
    if (!g4) g4 = new MG.FusionGame(game, hooks4);
    game.ext = g4;
    g4.setInsets(gameInsets());
    g4.start(current4.round, { endless });
    MG.audio.musicStart(place.tier);
  }

  /** lance une partie du jeu 5 (1 = Cancale, 2 = Saint-Malo, 3 = Mont-Saint-Michel, puis on refait le tour, en plus dur) : pas de mode infini ; opts.duo : un ami joue à la place de l'adversaire */
  function startCurling(round, opts) {
    gameId = 5;
    const place = G5.round(round), duo = !!(opts && opts.duo != null ? opts.duo : progress.duo5);
    current5 = { round: place.round, place, duo };
    go('play');
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();      // Entrée = fixer / lancer : aucun bouton ne doit rester sélectionné derrière
    setupHud5(place, duo);
    if (!g5) g5 = new MG.CurlingGame(game, hooks5);
    game.ext = g5;
    g5.setInsets(gameInsets());
    g5.start(current5.round, { duo });
    MG.audio.musicStart(place.tier);
  }

  /** quitter ou recommencer une partie infinie en cours (menu pause) : le score atteint compte quand même pour le record */
  function commitEndless() {
    if (gameId === 4) {
      if (current4 && current4.endless && g4 && g4.run && !g4.endSent && game.ext === g4) {
        progress.best[current4.place.id] = Math.max(progress.best[current4.place.id] || 0, g4.run.score);
        save();
      }
      return;
    }
    if (gameId === 3) {
      if (current3 && current3.endless && g3 && g3.lv && !g3.endSent && game.ext === g3) {
        progress.best[current3.place.id] = Math.max(progress.best[current3.place.id] || 0, g3.score);
        save();
      }
      return;
    }
    if (gameId !== 1 || !current || !current.endless || !game.dir || game.mode !== 'play') return;
    progress.best.endless = Math.max(progress.best.endless || 0, game.score);
    progress.endlessStage = Math.max(progress.endlessStage || 0, game.dir.stage);
    save();
  }

  function pause() {
    const eng = engine();
    if (screen !== 'play' || eng.paused || !(eng.mode === 'play' || eng.mode === 'ready' || (eng !== game && eng.mode === 'dying'))) return;
    eng.pause();
    openModal('pause');
  }
  function resume() {
    closeModal('pause');
    engine().resume();
  }

  /** touche Retour de la télécommande ; vrai si elle a servi à quelque chose */
  function back() {
    if ($('#screen-carnet').classList.contains('active')) { MG.audio.ui(); closeModal('carnet'); return true; }
    if ($('#screen-credits').classList.contains('active')) { MG.audio.ui(); closeModal('credits'); return true; }
    if ($('#screen-howto').classList.contains('active')) { MG.audio.ui(); closeModal('howto'); return true; }
    if ($('#screen-howto2').classList.contains('active')) { MG.audio.ui(); closeModal('howto2'); return true; }
    if ($('#screen-howto3').classList.contains('active')) { MG.audio.ui(); closeModal('howto3'); return true; }
    if ($('#screen-howto4').classList.contains('active')) { MG.audio.ui(); closeModal('howto4'); return true; }
    if ($('#screen-howto5').classList.contains('active')) { MG.audio.ui(); closeModal('howto5'); return true; }
    if ($('#screen-pause').classList.contains('active')) { MG.audio.ui(); resume(); return true; }
    if ($('#screen-result').classList.contains('active')) { MG.audio.ui(); go('levels'); return true; }
    if (screen === 'play') { pause(); return true; }
    if (screen === 'levels') { MG.audio.ui(); go('hub'); return true; }
    return false;     // à l'accueil, Retour est laissé à la télécommande (quitter l'appli)
  }

  /** Retour de la télécommande, envoyé par l'application Android (la vue web ne transmet pas cette touche à la page) :
      vrai si le jeu s'en est servi ; faux à l'accueil, et l'application se ferme alors */
  function tvBack() {
    if (rescueEnd()) return true;
    return back();
  }

  /* ======================================================================
     Accueil
     ====================================================================== */
  function paintGame1Art(canvas) {
    const s = fitSize(canvas);
    if (s.w < 2) return;
    const w = s.w, h = s.h;
    D.paintInto(canvas, w, h, (ctx) => {
      MG.scenes.make('cancale', w, h, dprOf()).draw(ctx, 0.6);
      A.slicedPair(ctx, 'fraise', w * 0.3, h * 0.52, h * 0.62, -0.9, 8);
      A.slicedPair(ctx, 'huitre', w * 0.72, h * 0.5, h * 0.5, 0.8, 7);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = Math.max(5, h * 0.05);
      ctx.beginPath(); ctx.moveTo(w * 0.05, h * 0.95); ctx.quadraticCurveTo(w * 0.42, h * 0.5, w * 0.97, h * 0.08); ctx.stroke();
      ctx.restore();
      D.sparkle(ctx, w * 0.52, h * 0.3, h * 0.08, '#fff', 0);
      D.sparkle(ctx, w * 0.12, h * 0.2, h * 0.05, '#fff', 0);
    });
  }
  function paintGame2Art(canvas) {
    const s = fitSize(canvas);
    if (s.w < 2) return;
    const w = s.w, h = s.h, ga = G2.art, theme = 'stmalo';
    D.paintInto(canvas, w, h, (ctx) => {
      MG.scenes.make(theme, w, h, dprOf()).draw(ctx, 0.3);
      ctx.fillStyle = ga.THEMES[theme].veil; ctx.fillRect(0, 0, w, h);
      const u = h / 5.1, half = w / u / 2;
      const yA = 1.35, yB = 3.0;                      // deux planchers
      ctx.save();
      ctx.translate(w / 2, h * 0.03); ctx.scale(u, u);
      ga.drawLadder(ctx, -1.2, yA, yB, theme);
      ga.drawFloor(ctx, -half + 0.5, half - 0.5, yA, theme);
      ga.drawFloor(ctx, -half + 0.5, half - 0.5, yB, theme);
      const put = (id, x, y, k) => { ctx.save(); ctx.translate(x, y); ctx.scale(k || 1, k || 1); ga.drawIng[id](ctx, ga.thOf(id)); ctx.restore(); };
      put('oeuf', 3.9, yA, 1);
      put('jambon', -3.6, yB, 1);
      // deux assiettes : une galette complète et une qui commence
      const yP = 4.75;
      const plate = (x, ids) => {
        ctx.save(); ctx.translate(x, yP); ga.drawPlate(ctx); ctx.restore();
        let y = yP;
        ids.forEach((id) => { put(id, x, y, 1); y -= ga.thOf(id); });
      };
      plate(-4.1, ['galette', 'jambon', 'fromage', 'oeuf']);
      plate(4.1, ['galette']);
      // Micheline marche, une saucisse la guette
      ctx.save(); ctx.translate(1.4, yB); ga.drawHero(ctx, { mood: 'happy', walk: true, phase: 0.3 }); ctx.restore();
      ctx.save(); ctx.translate(-5.2, yA); ga.ENEMY.saucisse(ctx, { phase: 0.2, dir: 1 }); ctx.restore();
      ctx.restore();
      D.sparkle(ctx, w * 0.2, h * 0.58, h * 0.07, '#fff', 0);
      D.sparkle(ctx, w * 0.86, h * 0.3, h * 0.05, '#fff', 0);
    });
  }
  /** la vignette de l'accueil du jeu 3 : un puits sur le quai, le Mont en fond, des caisses qui tombent */
  function paintGame3Art(canvas) {
    const s = fitSize(canvas);
    if (s.w < 2) return;
    const w = s.w, h = s.h, theme = 'mont';
    D.paintInto(canvas, w, h, (ctx) => {
      MG.scenes.make(theme, w, h, dprOf()).draw(ctx, 0.4);
      ctx.fillStyle = G3.art.THEMES[theme].veil; ctx.fillRect(0, 0, w, h);
      G3.art.drawHubArt(ctx, w, h);
    });
  }
  /** la vignette de l'accueil du jeu 4 : un plateau où la chaîne des tuiles s'enroule des pommes au Mont-Saint-Michel */
  function paintGame4Art(canvas) {
    const s = fitSize(canvas);
    if (s.w < 2) return;
    const w = s.w, h = s.h, theme = 'cancale';
    D.paintInto(canvas, w, h, (ctx) => {
      MG.scenes.make(theme, w, h, dprOf()).draw(ctx, 0.9);
      ctx.fillStyle = G4.art.THEMES[theme].veil; ctx.fillRect(0, 0, w, h);
      G4.art.drawHubArt(ctx, w, h);
    });
  }
  /** la vignette de l'accueil du jeu 5 : la maison vue de la piste, deux brosseurs qui accompagnent une pierre */
  function paintGame5Art(canvas) {
    const s = fitSize(canvas);
    if (s.w < 2) return;
    const w = s.w, h = s.h, theme = 'stmalo';
    D.paintInto(canvas, w, h, (ctx) => {
      MG.scenes.make(theme, w, h, dprOf()).draw(ctx, 0.4);
      ctx.fillStyle = G5.art.THEMES[theme].veil; ctx.fillRect(0, 0, w, h);
      G5.art.drawHubArt(ctx, w, h);
    });
  }
  function paintHub() {
    requestAnimationFrame(() => {
      paintOrn($('#screen-hub'));
      paintGame1Art($('#art-game1'));
      paintGame2Art($('#art-game2'));
      paintGame3Art($('#art-game3'));
      paintGame4Art($('#art-game4'));
      paintGame5Art($('#art-game5'));
      const cv = $('#hub-mascot');
      const hh = Math.round(Math.min(rem() * 11.5, window.innerHeight * 0.36));
      cv.style.width = Math.round(hh * 0.78) + 'px';
      cv.style.height = hh + 'px';
      cv._h = hh;
    });
    $('#hub-bubble').textContent = U.pick(BUBBLES);
  }
  function drawHubMascot(t) {
    const cv = $('#hub-mascot');
    if (!cv._h) return;
    const w = Math.round(cv._h * 0.78), h = cv._h;
    const blink = (t % 3.4) > 3.25;
    D.paintInto(cv, w, h, (ctx) => {
      A.micheline(ctx, w / 2, h - 2, h - 4, 'happy', { t, blink });
    });
  }

  /* ======================================================================
     Choix du niveau : un lieu, une coiffe
     ====================================================================== */
  function levelBest(id) { return progress.best[id] || 0; }
  /** hauteur (en rem) de la coiffe d'une carte : plus petite sur les petits écrans */
  function hatRem() {
    if (window.matchMedia('(max-height: 560px)').matches) return 5.8;
    if (window.matchMedia('(max-width: 760px)').matches) return 6.4;
    return 9;
  }

  /** les cartes de l'écran « niveaux » : les trois coiffes du jeu 1, ou les trois lieux des jeux 2, 3, 4 et 5 */
  const levelList = () => (gameId === 5 ? G5.places : gameId === 4 ? G4.places : gameId === 3 ? G3.places : gameId === 2 ? G2.places : MG.levels);
  /** ce qui change d'un jeu à l'autre sur l'écran des niveaux : le titre, le but affiché sur chaque carte, et le lancement d'une partie */
  const LEVEL_UI = {
    1: { title: 'Choisis ta coiffe', goal: (lv) => lv.target, unit: 'objectif', play: (lv) => startLevel(lv) },
    2: { title: 'Choisis ta crêperie', goal: (lv) => lv.galettes, unit: 'galettes', play: (lv) => startGalette(lv.round) },
    3: { title: 'Choisis ton quai', goal: (lv) => lv.goal, unit: 'lignes', play: (lv) => startEmpil(lv.round) },
    4: { title: 'Choisis ton défi', goal: (lv) => G4.labelOf(lv.goalE), unit: 'tuile', play: (lv) => startFusion(lv.round) },
    5: { title: 'Choisis ta patinoire', goal: (lv) => lv.ends, unit: 'manches', rec: 'meilleure avance', fmt: (v) => '+' + v, play: (lv) => startCurling(lv.round) },
  };
  /** Curl'Breizh : le bouton qui choisit l'adversaire, l'ordinateur ou un ami (à deux, on se passe la télécommande) */
  function refreshDuo() {
    const b = $('#btn-duo');
    if (!b) return;
    b.textContent = progress.duo5 ? 'Adversaire : un ami' : 'Adversaire : l’ordinateur';
    b.setAttribute('aria-pressed', progress.duo5 ? 'true' : 'false');
  }
  function renderLevels() {
    const grid = $('#level-grid'), info = LEVEL_UI[gameId] || LEVEL_UI[1];
    $('#levels-title').textContent = info.title;
    refreshDuo();
    grid.innerHTML = '';
    levelList().forEach((lv, i) => {
      const locked = !isUnlocked(lv.id);
      const card = document.createElement('div');
      card.className = 'level-card tier-' + lv.tier + (locked ? ' locked' : '');
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      if (!locked && !grid.querySelector('[data-nav-default]')) card.setAttribute('data-nav-default', '');
      card.setAttribute('aria-label', 'Niveau ' + lv.name + ', ' + lv.place + (locked ? ' (verrouillé)' : ''));
      card.innerHTML =
        '<div class="lv-visual"><canvas class="lv-art" aria-hidden="true"></canvas><div class="hat-wrap"><canvas class="hat" aria-hidden="true"></canvas></div></div>' +
        '<div class="lv-body">' +
        '<div class="tier-band"><div class="lv-name">' + lv.name + '</div><div class="lv-place">' + lv.place + '</div></div>' +
        '<div class="lv-info">' +
        '<div class="lv-stars"><canvas></canvas><canvas></canvas><canvas></canvas></div>' +
        '<p class="lv-blurb">' + lv.blurb + '</p>' +
        '<div class="lv-meta"><span><b>' + info.goal(lv) + '</b>' + info.unit + '</span><span><b>' + (levelBest(lv.id) ? (info.fmt ? info.fmt(levelBest(lv.id)) : levelBest(lv.id)) : '–') + '</b>' + (info.rec || 'record') + '</span></div>' +
        (locked ? '<div class="lv-locked-note">Gagne la coiffe précédente</div>' : '<span class="btn lv-play">Jouer</span>') +
        '</div></div>';
      if (locked) {
        const lk = document.createElement('canvas');
        lk.className = 'lock';
        const R = rem();
        D.paintInto(lk, Math.round(2.4 * R), Math.round(2.9 * R), (ctx, w, h) => { const s = Math.min(w / 0.95, h / 1.14); A.lock(ctx, w / 2, h / 2 - 0.02 * s, s); });
        $('.lv-visual', card).appendChild(lk);
      }
      const act = () => {
        if (locked) { MG.audio.miss(); card.animate([{ transform: 'translateX(-.4rem)' }, { transform: 'translateX(.4rem)' }, { transform: 'none' }], { duration: 200, iterations: 2 }); return; }
        MG.audio.ui();
        info.play(lv);
      };
      card.addEventListener('click', act);
      const preview = () => game.setScene(lv.scene);
      card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') preview(); });
      card.addEventListener('focus', preview);
      grid.appendChild(card);
      // étoiles
      const stars = progress.stars[lv.id] || 0;
      const sz = Math.round(1.8 * rem());
      $$('.lv-stars canvas', card).forEach((c, k) => D.paintInto(c, sz, sz, (ctx, w) => A.star(ctx, w / 2, w * 0.53, w * 0.44, k < stars)));
    });
    requestAnimationFrame(() => { sizeHats(); paintLevelArt(); paintOrn($('#screen-levels')); });
  }
  /** vignettes : le décor de chaque lieu, en petit */
  function paintLevelArt() {
    $$('#level-grid .level-card').forEach((card, i) => {
      const lv = levelList()[i];
      const cv = $('.lv-art', card);
      const s = fitSize(cv);
      if (!lv || s.w < 2 || s.h < 2) return;
      D.paintInto(cv, s.w, s.h, (ctx, w, h) => { MG.scenes.make(lv.scene, w, h, dprOf()).draw(ctx, 0.5 + i * 0.7); });
    });
  }
  function sizeHats() {
    const hh = Math.round(hatRem() * rem());
    $$('#level-grid .hat').forEach((c) => {
      c._w = Math.round(hh * 0.72); c._h = hh;
      c.style.width = c._w + 'px'; c.style.height = c._h + 'px';
    });
  }
  function drawLevelHats(t) {
    $$('#level-grid .level-card').forEach((card, i) => {
      const c = $('.hat', card);
      if (!c || !c._h) return;
      const lv = levelList()[i];
      D.paintInto(c, c._w, c._h, (ctx) => {
        A.coiffe(ctx, c._w / 2, c._h - 4, c._h - 10, lv.tier, { t, halo: true });
      });
    });
  }

  /* ======================================================================
     HUD
     ====================================================================== */
  function drawAvatar() {
    const cv = $('#hud-avatar');
    const s = fitSize(cv);
    if (s.w < 2) return;
    D.paintInto(cv, s.w, s.w, (ctx, w) => {
      const size = w * 3.5, k = size / 300;
      A.micheline(ctx, w / 2, w * 0.5 + 106 * k, size, mood, {});
    });
  }
  function setMood(m, ms) {
    mood = m;
    drawAvatar();
    clearTimeout(moodTimer);
    moodTimer = setTimeout(() => { mood = 'happy'; drawAvatar(); }, ms || 900);
  }
  /** les touches dessinées sur le jeu évitent l'interface du haut quand l'écran est étroit */
  function syncHudInset() {
    const hud = $('#hud');
    if (!hud || hud.hidden) return;
    const bar = $('.hud-left', hud);
    game.layout(Math.round((bar || hud).getBoundingClientRect().bottom));
  }
  function paintGoalHat(tier) {
    const R = rem();
    D.paintInto($('#hud-goalhat'), Math.round(1.25 * R), Math.round(1.7 * R), (ctx, w, h) => A.coiffe(ctx, w / 2, h - 1, h - 2, tier));
  }
  /** mode infini : « Étape 3 » (sur un petit écran, seulement le numéro : le mot est masqué par la feuille de style) */
  const stageLabel = (n) => '<span class="lbl">Étape </span>' + n;
  function setupHud(lv) {
    mood = 'normal';
    document.body.dataset.mode = lv.endless ? 'endless' : 'level';
    $('#hud-hint').textContent = 'OK = pause';
    $('#hud-score').textContent = '0';
    $('#hud-goalfill').style.width = '0%';
    if (lv.endless) $('#hud-goaltxt').innerHTML = stageLabel(1);
    else $('#hud-goaltxt').textContent = String(lv.target);
    paintGoalHat(lv.tier);
    lastLives = lv.lives;
    buildLives(lv.lives, lv.lives, false);
    requestAnimationFrame(() => { drawAvatar(); syncHudInset(); });
  }
  /** le nombre de points affiché, avec son petit « pop » quand il change */
  function showScore(score, sel) {
    const el = $(sel || '#hud-score');
    if (el.textContent !== String(score)) {
      el.textContent = String(score);
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }
  }
  function setScore(score, target) {
    showScore(score);
    if (isFinite(target)) {
      $('#hud-goalfill').style.width = Math.min(100, (score / target) * 100) + '%';
    } else if (!recordShown && endlessBest > 0 && score > endlessBest) {      // mode infini : la barre est celle de l'étape ; ici, le record vient de tomber
      recordShown = true;
      showBanner('Nouveau record !', 'Tu dépasses ' + endlessBest + ' points', 1500);
      MG.audio.star(2);
    }
  }
  function buildLives(lives, max, lost) {
    lastMax = max;
    if (gameId === 5) { buildStones(); paintTeamIcons(); return; }
    const box = $('#hud-lives');
    box.innerHTML = '';
    const size = Math.round((gameId === 2 && narrowHud() ? 1.3 : 1.8) * rem());      // Galett'Breizh a le poivre en plus : sur un petit écran, les coiffes de vie rétrécissent
    for (let i = 0; i < max; i++) {
      const c = document.createElement('canvas');
      const isLost = i >= lives;
      A.lifeIcon(c, size, isLost);
      if (lost && i === lives) c.className = 'lost';
      box.appendChild(c);
    }
    box.setAttribute('aria-label', lives + ' vie' + (lives > 1 ? 's' : '') + ' restante' + (lives > 1 ? 's' : ''));
  }
  /** Curl'Breizh : les pierres de la manche dans l'ordre où elles seront lancées, rouges (les tiennes) et jaunes (l'adversaire) ; celles déjà lancées sont pâles ;
      sur un petit écran, une seule pierre (la prochaine) et « ×4 » pour celles qui restent */
  function buildStones() {
    const box = $('#hud-lives'), narrow = narrowHud(), total = order5.length, left = total - thrown5;
    box.innerHTML = '';
    const h = Math.round((narrow ? 1.5 : 1.6) * rem() * (!narrow && total > 8 ? 0.82 : !narrow && total > 6 ? 0.9 : 1)), w = Math.round(h * 1.25);
    if (narrow) {
      const c = document.createElement('canvas');
      D.paintInto(c, w, h, (ctx) => G5.art.drawStoneIcon(ctx, w, h, left <= 0, left > 0 ? order5[thrown5] : 0));
      box.appendChild(c);
      const b = document.createElement('b'); b.textContent = '\u00d7' + left; box.appendChild(b);
    } else {
      for (let i = 0; i < total; i++) {
        const c = document.createElement('canvas');
        D.paintInto(c, w, h, (ctx) => G5.art.drawStoneIcon(ctx, w, h, i < thrown5, order5[i]));
        if (i === thrown5) c.className = 'next';
        box.appendChild(c);
      }
    }
    box.setAttribute('aria-label', left + ' pierre' + (left > 1 ? 's' : '') + ' à lancer dans la manche');
  }
  /** les deux pierres du HUD, à côté des deux scores : rouge pour toi (ou le joueur 1), jaune pour l'adversaire */
  function paintTeamIcons() {
    const h = Math.round((narrowHud() ? 1.25 : 1.55) * rem()), w = Math.round(h * 1.25);
    [0, 1].forEach((tm) => D.paintInto($('#hud-ic' + tm), w, h, (ctx) => G5.art.drawStoneIcon(ctx, w, h, false, tm)));
  }
  /* ---------- HUD de Galett'Breizh : points, morceaux posés sur les assiettes, vies, coups de poivre ---------- */
  function setupHud2(place) {
    mood = 'normal';
    document.body.dataset.mode = 'galette';
    $('#hud-hint').textContent = 'OK = poivre';
    $('#hud-score').textContent = '0';
    $('#hud-goalfill').style.width = '0%';
    $('#hud-goaltxt').textContent = '0/0';
    paintGoalHat(place.tier);
    lastLives = 3;
    buildLives(3, 3, false);
    lastPeppers = -1;
    paintPepperIcons();
    requestAnimationFrame(() => { drawAvatar(); syncHudInset(); });
  }
  function setPeppers(n, empty) {
    const box = $('#hud-peppers');
    $('#hud-pepper-n').textContent = '×' + n;
    box.setAttribute('aria-label', 'Poivre : ' + n);
    box.classList.toggle('low', n === 1);
    box.classList.toggle('none', n === 0);
    if (empty) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); }
    else if (lastPeppers >= 0 && n > lastPeppers) { box.classList.remove('gain'); void box.offsetWidth; box.classList.add('gain'); }
    lastPeppers = n;
  }
  /** téléphone, portrait ou fenêtre étroite : les mêmes conditions que la mise en page resserrée du HUD (css/style.css) */
  const narrowHud = () => window.matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)').matches;
  /** le moulin à poivre : dans le HUD et sur le bouton tactile (jeu 2) ; dans le jeu 3, le même bouton « lâche » la caisse : une flèche vers le bas posée sur une planche */
  function paintPepperIcons() {
    const R = rem(), drop = gameId === 3, undo = gameId === 4, curl = gameId === 5;
    const btn = $('#btn-pepper');
    $('span', btn).textContent = curl ? 'Fixer' : undo ? 'Annuler' : drop ? 'Lâcher' : 'Poivre';          // (au curling, le moteur change ce mot selon l'étape : onAction)
    btn.setAttribute('aria-label', curl ? 'Fixer la visée, puis lancer la pierre' : undo ? 'Annuler le dernier coup' : drop ? 'Lâcher la caisse' : 'Poivre');
    [['#hud-pepper-icon', narrowHud() ? 1.8 : 2.5], ['#pad-pepper-icon', 2.7]].forEach(([sel, size]) => {
      const cv = $(sel);
      if (!cv) return;
      const h = Math.round(size * R), w = (undo || curl) && sel === '#pad-pepper-icon' ? h : Math.round(h * 0.72);
      D.paintInto(cv, w, h, (ctx) => {
        if (curl && sel === '#pad-pepper-icon') { G5.art.drawStoneIcon(ctx, w, Math.round(h * 0.82), false); return; }
        if (undo && sel === '#pad-pepper-icon') { undoGlyph(ctx, w / 2, h * 0.5, h * 0.33, '#fffdf6'); return; }
        if (drop && sel === '#pad-pepper-icon') {
          const s = h * 0.23;
          arrowGlyph(ctx, w / 2, h * 0.38, s, Math.PI / 2, '#fffdf6');
          D.roundRect(ctx, w / 2 - s * 0.95, h * 0.82, s * 1.9, s * 0.42, s * 0.16);
          D.fillStroke(ctx, '#fffdf6', Math.max(1.6, s * 0.26));
          return;
        }
        ctx.save(); ctx.translate(w / 2, h - 2); const k = (h - 4) / 0.98; ctx.scale(k, k); G2.art.drawPepperPot(ctx, 1); ctx.restore();
      });
    });
  }
  /** ce que les jeux 2 à 5 réservent à l'interface : avec des commandes tactiles, la croix et le bouton d'action ont leur place (à gauche et à droite en paysage, en bas en portrait) */
  function gameInsets() {
    const ins = { t: 70, b: 8, l: 8, r: 8 };
    if (gameId >= 3 && document.body.classList.contains('tv')) {            // télé : le puits (jeu 3) ou le plateau (jeu 4) reste dans les marges de sécurité de 5 %, comme le reste de l'interface
      ins.b = Math.round(window.innerHeight * 0.05) + 4;
      ins.l = ins.r = Math.round(window.innerWidth * 0.05);
    }
    if (!document.body.classList.contains('touch')) return ins;
    const R = rem();
    if (gameId === 4) {                                                     // Fusion'Breizh au doigt : on balaie le plateau, seul le bouton « Annuler » prend de la place (en bas en portrait, à droite sinon)
      if (window.innerWidth < window.innerHeight * 1.25) ins.b = Math.round(7.2 * R);
      else ins.r = Math.round(7.2 * R);
      return ins;
    }
    if (window.innerWidth < window.innerHeight * 1.25) ins.b = Math.round(11.8 * R);
    else { ins.l = Math.round(12 * R); ins.r = Math.round(8.4 * R); }
    return ins;
  }
  const hooks2 = {
    onScore: showScore,
    onLives(lives, max, lost) { lastLives = lives; buildLives(lives, max, lost); },
    onPepper: setPeppers,
    onProgress(done, total) {
      $('#hud-goalfill').style.width = (total ? Math.min(100, (done / total) * 100) : 0) + '%';
      $('#hud-goaltxt').textContent = done + '/' + total;
    },
    onBanner(title, sub, ms) {
      if (hintNext) { hintNext = false; sub = 'Plus grand en paysage !'; ms = Math.max(ms || 0, 2400); }
      showBanner(title, sub, ms);
    },
    onMood: (m, ms) => setMood(m, ms),
    onEnd: (res) => safeShowResult(res),
  };

  /* ---------- HUD d'Empil'Breizh : points, lignes faites sur le but du quai (ou, en mode infini, avancée vers le niveau suivant), coiffes ---------- */
  function setupHud3(place) {
    mood = 'normal';
    document.body.dataset.mode = 'empil';
    $('#hud-hint').textContent = 'OK = lâcher';
    $('#hud-score').textContent = '0';
    $('#hud-goalfill').style.width = '0%';
    $('#hud-goaltxt').textContent = current3 && current3.endless ? 'Niv. 1' : '0/' + place.goal;
    paintGoalHat(place.tier);
    lastLives = 3;
    buildLives(3, 3, false);
    paintPepperIcons();                                            // le bouton tactile d'action : « Lâcher »
    requestAnimationFrame(() => { drawAvatar(); syncHudInset(); });
  }
  const hooks3 = {
    onScore(score) {
      showScore(score);
      if (current3 && current3.endless && !recordShown && endlessBest > 0 && score > endlessBest) {      // mode infini : le record vient de tomber
        recordShown = true;
        showBanner('Nouveau record !', 'Tu dépasses ' + endlessBest + ' points', 1500);
        MG.audio.star(2);
      }
    },
    onLives(lives, max, lost) { lastLives = lives; buildLives(lives, max, lost); },
    onProgress(done, total, text) {
      $('#hud-goalfill').style.width = (total ? Math.min(100, (done / total) * 100) : 0) + '%';
      $('#hud-goaltxt').textContent = text || done + '/' + total;
    },
    onBanner: showBanner,
    onMood: (m, ms) => setMood(m, ms),
    onTier(tier) { paintGoalHat(tier); MG.audio.musicStart(tier); },       // mode infini : un autre lieu, une autre coiffe, d'autres airs
    onEnd: (res) => safeShowResult(res),
  };

  /* ---------- HUD de Fusion'Breizh : points, plus grosse tuile sur la tuile à fabriquer (en mode infini : sur le 4096), coiffes = annulations ---------- */
  function setupHud4(place) {
    mood = 'normal';
    document.body.dataset.mode = 'fusion';
    $('#hud-hint').textContent = 'OK = annuler';
    $('#hud-score').textContent = '0';
    $('#hud-goalfill').style.width = '0%';
    $('#hud-goaltxt').textContent = current4 && current4.endless ? '2' : '2/' + G4.labelOf(place.goalE);
    paintGoalHat(place.tier);
    lastLives = 3;
    buildLives(3, 3, false);
    paintPepperIcons();                                            // le bouton tactile d'action : « Annuler »
    requestAnimationFrame(() => { drawAvatar(); syncHudInset(); });
  }
  const hooks4 = {
    onScore(score) {
      showScore(score);
      if (current4 && current4.endless && !recordShown && endlessBest > 0 && score > endlessBest) {      // mode infini : le record vient de tomber
        recordShown = true;
        showBanner('Nouveau record !', 'Tu dépasses ' + endlessBest + ' points', 1500);
        MG.audio.star(2);
      }
    },
    onLives(lives, max, lost) { lastLives = lives; buildLives(lives, max, lost); },
    onProgress(done, total, text) {
      $('#hud-goalfill').style.width = (total ? Math.min(100, (done / total) * 100) : 0) + '%';
      $('#hud-goaltxt').textContent = text || done + '/' + total;
    },
    onBanner: showBanner,
    onMood: (m, ms) => setMood(m, ms),
    onTier(tier) { paintGoalHat(tier); MG.audio.musicStart(tier); },       // mode infini : un autre lieu, une autre coiffe, d'autres airs
    onEnd: (res) => safeShowResult(res),
  };

  /* ---------- HUD de Curl'Breizh : le score de chaque équipe, la manche en cours, et les pierres de la manche à la place des coiffes ---------- */
  function setupHud5(place, duo) {
    mood = 'normal';
    document.body.dataset.mode = 'curling';
    $('#hud-hint').textContent = 'OK = fixer / lancer';
    $('#hud-score').textContent = '0';
    $('#hud-score2').textContent = '0';
    $('#hud-rname').textContent = duo ? 'Joueur 2' : place.rival.name;
    $('#hud-goalfill').style.width = '0%';
    $('#hud-goaltxt').innerHTML = '<span class="lbl">Manche </span>1/' + place.ends;
    paintGoalHat(place.tier);
    order5 = []; thrown5 = 0; lastLives = 0;
    buildStones();
    paintTeamIcons();
    paintPepperIcons();                                            // le bouton tactile d'action : une pierre, et « Fixer » (puis « Lancer »)
    requestAnimationFrame(() => { drawAvatar(); syncHudInset(); });
  }
  const hooks5 = {
    onScore(a, b) { showScore(a); showScore(b, '#hud-score2'); },
    onMatch(info) {
      $('#hud-goaltxt').innerHTML = '<span class="lbl">Manche </span>' + (info.extra ? '+' + (info.end - info.ends) : info.end + '/' + info.ends);
      $('#hud-score').setAttribute('aria-label', info.names[0] + ' : ' + info.score[0] + ' point' + (info.score[0] > 1 ? 's' : ''));
      $('#hud-score2').setAttribute('aria-label', info.names[1] + ' : ' + info.score[1] + ' point' + (info.score[1] > 1 ? 's' : ''));
    },
    onOrder(order, thrown) { order5 = order; thrown5 = thrown; lastLives = order.length - thrown; buildStones(); },
    onProgress(done, total) { $('#hud-goalfill').style.width = (total ? Math.min(100, (done / total) * 100) : 0) + '%'; },
    onBanner: showBanner,
    onMood: (m, ms) => setMood(m, ms),
    onAction(label) { const sp = $('#btn-pepper span'); if (sp && sp.textContent !== label) sp.textContent = label; },
    onEnd: (res) => safeShowResult(res),
  };

  function showBanner(title, sub, ms) {
    const b = $('#banner');
    $('#banner-title').textContent = title;
    $('#banner-sub').textContent = sub || '';
    clearTimeout(bannerT);
    b.hidden = true; void b.offsetWidth;
    b.classList.remove('out');
    b.hidden = false;
    bannerT = setTimeout(() => {
      b.classList.add('out');
      bannerT = setTimeout(() => { b.hidden = true; }, 320);
    }, ms || 1000);
  }

  /* ---------- carnet : découvertes ---------- */
  function discover(p) {
    if (progress.discovered.indexOf(p.id) >= 0) return;
    progress.discovered.push(p.id);
    save();
    toastQueue.push(p);
    if (!toastT) nextToast();
  }
  function nextToast() {
    const p = toastQueue.shift();
    const t = $('#toast');
    if (!p || screen !== 'play') { t.hidden = true; toastT = null; return; }
    A.productInto($('#toast-icon'), p.id, Math.round(2.9 * rem()));
    $('#toast-name').textContent = p.name;
    t.hidden = true; void t.offsetWidth; t.hidden = false;
    toastT = setTimeout(() => { t.hidden = true; toastT = null; if (toastQueue.length) nextToast(); }, 2600);
  }
  /* ♪ le titre de l'air de cornemuse qui vient de commencer (affiché quelques secondes) */
  let tuneT = null;
  function showTune(t) {
    if (MG.audio.isMuted()) return;
    const tag = $('#tune-tag');
    $('#tune-name').textContent = t.title;
    $('#tune-sub').textContent = t.sub;
    tag.classList.remove('out');
    /* écran des lieux : le ticket se pose juste au-dessus des liens du bas, qu'il recouvrirait sinon (offsetTop : mesure sans effet de l'animation d'entrée de l'écran) */
    const foot = $('#screen-levels .bar-foot');
    if (foot && foot.offsetParent) tag.style.setProperty('--tag-lift', (foot.offsetParent.clientHeight - foot.offsetTop + 6) + 'px');
    tag.hidden = true; void tag.offsetWidth; tag.hidden = false;
    clearTimeout(tuneT);
    tuneT = setTimeout(() => { tag.classList.add('out'); tuneT = setTimeout(() => { tag.hidden = true; }, 600); }, 5200);
  }
  MG.bus.on('tune', showTune);
  /* crédits des pistes enregistrées (la licence CC BY-SA demande de nommer les auteurs et la licence) */
  function renderCredits() {
    const ul = $('#credits-list');
    ul.innerHTML = '';
    const files = (MG.tracks && MG.tracks.files) || {};
    Object.keys(files).forEach((id) => {
      const f = files[id], li = document.createElement('li');
      li.className = 'credit'; li.tabIndex = 0; li.setAttribute('data-nav', '');
      const b = document.createElement('b'), who = document.createElement('span'), lic = document.createElement('small');
      b.textContent = f.title; who.textContent = f.by; lic.textContent = f.lic;
      li.append(b, who, lic);
      ul.appendChild(li);
    });
  }
  function renderCarnet() {
    const grid = $('#carnet-grid');
    grid.innerHTML = '';
    const all = MG.products.all;
    const size = Math.round(5 * rem());
    let n = 0;
    all.forEach((p) => {
      const known = progress.discovered.indexOf(p.id) >= 0;
      if (known) n++;
      const cell = document.createElement('div');
      cell.className = 'carnet-cell' + (known ? '' : ' unknown');
      cell.tabIndex = 0;
      cell.setAttribute('data-nav', '');
      cell.innerHTML = '<canvas></canvas><b>' + (known ? p.name : '???') + '</b><small>' + (known ? p.origin : 'Tranche-le pour le découvrir.') + '</small>';
      grid.appendChild(cell);
      A.productInto($('canvas', cell), p.id, size, !known);
    });
    $('#carnet-count').textContent = n + ' découvert' + (n > 1 ? 's' : '') + ' sur ' + all.length;
  }

  /* ======================================================================
     Résultat
     ====================================================================== */
  const fmtTime = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  /** hauteur (en rem) de la coiffe de l'écran de fin : plus petite sur les écrans bas, étroits ou en portrait, pour que tout tienne */
  const resHatRem = () => (window.innerHeight < 560 ? 5.2 : window.matchMedia('(max-width: 760px), (max-aspect-ratio: 1/1)').matches ? 5.4 : 8);

  /** fin d'une partie infinie : pas de victoire ni d'étoiles, mais l'étape atteinte, le rang et le record */
  function showEndlessResult(res) {
    const prev = progress.best.endless || 0;
    const fresh = res.score > prev && prev > 0;                 // un vrai record battu (le premier score n'en est pas un)
    progress.best.endless = Math.max(prev, res.score);
    progress.endlessStage = Math.max(progress.endlessStage || 0, res.stage);
    save();
    const title = $('#res-title');
    title.textContent = fresh ? 'Nouveau record\u00a0!' : 'Fin de partie';
    title.style.color = fresh ? '#ffc928' : '#fff1cf';
    $('#res-sub').textContent = 'Étape ' + res.stage + ', ' + res.place + '. Rang : ' + res.rank + '. ' +
      (fresh ? 'Ton ancien record était de ' + prev + '.' : res.score > prev ? 'Premier record enregistré !' : 'Record : ' + prev + ' points.');
    const R = rem();
    const hh = Math.round(resHatRem() * R);
    D.paintInto($('#res-hat'), Math.round(hh * 0.72), hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, res.tier, { t: 1 }));
    $('#res-stats').innerHTML =
      '<div class="stat"><b>' + res.score + '</b><span>Score</span></div>' +
      '<div class="stat"><b>' + res.stage + '</b><span>Étape</span></div>' +
      '<div class="stat"><b>' + fmtTime(res.seconds) + '</b><span>Durée</span></div>' +
      '<div class="stat"><b>×' + Math.max(res.bestCombo, 1) + '</b><span>Meilleur combo</span></div>';
    $('#btn-next').hidden = true;
    $('#btn-next').removeAttribute('data-nav-default');
    $('#btn-again').setAttribute('data-nav-default', '');
    if (fresh) setTimeout(() => MG.audio.star(2), 350);
    openModal('result');
  }

  /** les trois étoiles de l'écran de fin : celles gagnées s'allument l'une après l'autre */
  function paintResultStars(count) {
    const stars = $('#res-stars');
    stars.innerHTML = '';
    const ss = Math.round(2.6 * rem());
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('canvas');
      D.paintInto(c, ss, ss, (ctx, w) => A.star(ctx, w / 2, w * 0.53, w * 0.44, i < count));
      stars.appendChild(c);
      if (i < count) setTimeout(() => { c.classList.add('on'); MG.audio.star(i); }, 350 + i * 330);
      else c.style.cssText = 'opacity:1;transform:none';
    }
  }

  /** fin d'une manche de Galett'Breizh : étoiles = vies gardées (3 sans une égratignure), coiffe du lieu, la suivante se débloque */
  function showGaletteResult(res) {
    const places = G2.places, idx = (res.round - 1) % places.length, place = places[idx];
    const prev = progress.best[place.id] || 0;
    const fresh = res.win && prev > 0 && res.score > prev;
    progress.best[place.id] = Math.max(prev, res.score);
    if (res.win) {
      progress.stars[place.id] = Math.max(progress.stars[place.id] || 0, res.stars);
      const next = places[idx + 1];
      if (next && progress.unlocked.indexOf(next.id) < 0) progress.unlocked.push(next.id);
    }
    save();
    const lap = Math.floor((res.round - 1) / places.length);
    $('#res-title').textContent = res.win ? 'Bravo\u00a0!' : 'Perdu\u00a0!';
    $('#res-title').style.color = res.win ? '#ffc928' : '#ff8a78';
    $('#res-sub').textContent = res.win
      ? 'Toutes les galettes de ' + place.place + ' sont servies' + (res.stars === 3 ? ', sans une égratignure\u00a0!' : '\u00a0!') +
        (fresh ? ' Nouveau record\u00a0!' : '') +
        (idx === places.length - 1 ? ' Le tour de Bretagne reprend, en plus dur.' : '')
      : res.items + ' morceau' + (res.items > 1 ? 'x' : '') + ' sur ' + res.total + ' posés à ' + place.place + '. Kenavo, mais pas pour longtemps\u00a0!';
    const hh = Math.round(resHatRem() * rem());
    D.paintInto($('#res-hat'), Math.round(hh * 0.72), hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, res.win ? place.tier : 'ghost', { t: 1 }));
    paintResultStars(res.stars);
    $('#res-stats').innerHTML =
      '<div class="stat"><b>' + res.score + '</b><span>Score</span></div>' +
      '<div class="stat"><b>' + res.items + '/' + res.total + '</b><span>Morceaux</span></div>' +
      '<div class="stat"><b>' + res.crushed + '</b><span>Écrasés</span></div>' +
      '<div class="stat"><b>' + fmtTime(res.seconds) + '</b><span>Durée</span></div>';
    $('#btn-next').hidden = !res.win;
    $('#btn-next').toggleAttribute('data-nav-default', res.win);
    $('#btn-again').toggleAttribute('data-nav-default', !res.win);
    if (lap > 0 && res.win) $('#res-sub').textContent += ' (tour ' + (lap + 1) + ')';
    openModal('result');
  }

  /** fin d'une manche d'Empil'Breizh : étoiles = coiffes gardées (3 si le puits n'a jamais débordé), la coiffe du quai se gagne et le quai suivant se débloque */
  function showEmpilResult(res) {
    if (res.endless) { showEmpilEndlessResult(res); return; }
    const places = G3.places, idx = (res.round - 1) % places.length, place = places[idx];
    const prev = progress.best[place.id] || 0;
    const fresh = res.win && prev > 0 && res.score > prev;
    progress.best[place.id] = Math.max(prev, res.score);
    if (res.win) {
      progress.stars[place.id] = Math.max(progress.stars[place.id] || 0, res.stars);
      const next = places[idx + 1];
      if (next && progress.unlocked.indexOf(next.id) < 0) progress.unlocked.push(next.id);
    }
    save();
    const lap = Math.floor((res.round - 1) / places.length);
    $('#res-title').textContent = res.win ? 'Bravo !' : 'Perdu !';
    $('#res-title').style.color = res.win ? '#ffc928' : '#ff8a78';
    $('#res-sub').textContent = res.win
      ? 'Les ' + res.goal + ' lignes de ' + place.place + ' sont faites' + (res.stars === 3 ? ', sans qu’une coiffe s’envole !' : ' !') +
        (fresh ? ' Nouveau record !' : '') +
        (idx === places.length - 1 ? ' Le tour de Bretagne reprend, en plus vite.' : '')
      : res.lines + ' ligne' + (res.lines > 1 ? 's' : '') + ' sur ' + res.goal + ' à ' + place.place + '. Kenavo, mais pas pour longtemps !';
    if (lap > 0 && res.win) $('#res-sub').textContent += ' (tour ' + (lap + 1) + ')';
    const hh = Math.round(resHatRem() * rem());
    D.paintInto($('#res-hat'), Math.round(hh * 0.72), hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, res.win ? place.tier : 'ghost', { t: 1 }));
    paintResultStars(res.stars);
    $('#res-stats').innerHTML =
      '<div class="stat"><b>' + res.score + '</b><span>Score</span></div>' +
      '<div class="stat"><b>' + Math.min(res.lines, res.goal) + '/' + res.goal + '</b><span>Lignes</span></div>' +
      '<div class="stat"><b>' + res.level + '</b><span>Niveau</span></div>' +
      '<div class="stat"><b>' + fmtTime(res.seconds) + '</b><span>Durée</span></div>';
    $('#btn-next').hidden = !res.win;
    $('#btn-next').toggleAttribute('data-nav-default', res.win);
    $('#btn-again').toggleAttribute('data-nav-default', !res.win);
    openModal('result');
  }
  /** fin d'une partie infinie d'Empil'Breizh : le niveau atteint, le record */
  function showEmpilEndlessResult(res) {
    const prev = progress.best[res.levelId] || 0;
    const fresh = res.score > prev && prev > 0;                 // un vrai record battu (le premier score n'en est pas un)
    progress.best[res.levelId] = Math.max(prev, res.score);
    save();
    const title = $('#res-title');
    title.textContent = fresh ? 'Nouveau record !' : 'Fin de partie';
    title.style.color = fresh ? '#ffc928' : '#fff1cf';
    $('#res-sub').textContent = 'Niveau ' + res.level + ', ' + res.lines + ' ligne' + (res.lines > 1 ? 's' : '') + ', ' + res.place + '. ' +
      (fresh ? 'Ton ancien record était de ' + prev + '.' : res.score > prev ? 'Premier record enregistré !' : 'Record : ' + prev + ' points.');
    const hh = Math.round(resHatRem() * rem());
    D.paintInto($('#res-hat'), Math.round(hh * 0.72), hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, res.tier, { t: 1 }));
    $('#res-stats').innerHTML =
      '<div class="stat"><b>' + res.score + '</b><span>Score</span></div>' +
      '<div class="stat"><b>' + res.lines + '</b><span>Lignes</span></div>' +
      '<div class="stat"><b>' + res.level + '</b><span>Niveau</span></div>' +
      '<div class="stat"><b>' + fmtTime(res.seconds) + '</b><span>Durée</span></div>';
    $('#btn-next').hidden = true;
    $('#btn-next').removeAttribute('data-nav-default');
    $('#btn-again').setAttribute('data-nav-default', '');
    if (fresh) setTimeout(() => MG.audio.star(2), 350);
    openModal('result');
  }

  /** fin d'une manche de Fusion'Breizh : étoiles = coiffes gardées (une au moins), la coiffe du lieu se gagne et le lieu suivant se débloque */
  function showFusionResult(res) {
    if (res.endless) { showFusionEndlessResult(res); return; }
    const places = G4.places, idx = (res.round - 1) % places.length, place = places[idx];
    const prev = progress.best[place.id] || 0;
    const fresh = res.win && prev > 0 && res.score > prev;
    progress.best[place.id] = Math.max(prev, res.score);
    if (res.win) {
      progress.stars[place.id] = Math.max(progress.stars[place.id] || 0, res.stars);
      const next = places[idx + 1];
      if (next && progress.unlocked.indexOf(next.id) < 0) progress.unlocked.push(next.id);
    }
    save();
    const lap = Math.floor((res.round - 1) / places.length), goal = G4.labelOf(res.goalE);
    $('#res-title').textContent = res.win ? 'Bravo\u00a0!' : 'Perdu\u00a0!';
    $('#res-title').style.color = res.win ? '#ffc928' : '#ff8a78';
    $('#res-sub').textContent = res.win
      ? place.place + '\u00a0: la tuile ' + goal + ' est à toi' + (res.stars === 3 ? ', sans toucher à une coiffe\u00a0!' : '\u00a0!') +
        (fresh ? ' Nouveau record\u00a0!' : '') +
        (idx === places.length - 1 ? ' Le tour de Bretagne reprend, sur un plateau plus serré.' : '')
      : 'Plus de place sur le plateau\u00a0: ta plus grosse tuile valait ' + G4.labelOf(res.bestE) + ', il fallait ' + goal + '. Kenavo, mais pas pour longtemps\u00a0!';
    if (lap > 0 && res.win) $('#res-sub').textContent += ' (tour ' + (lap + 1) + ')';
    const hh = Math.round(resHatRem() * rem());
    D.paintInto($('#res-hat'), Math.round(hh * 0.72), hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, res.win ? place.tier : 'ghost', { t: 1 }));
    paintResultStars(res.stars);
    $('#res-stats').innerHTML =
      '<div class="stat"><b>' + res.score + '</b><span>Score</span></div>' +
      '<div class="stat"><b>' + res.moves + '</b><span>Coups</span></div>' +
      '<div class="stat"><b>' + G4.labelOf(res.bestE) + '</b><span>Tuile</span></div>' +
      '<div class="stat"><b>' + fmtTime(res.seconds) + '</b><span>Durée</span></div>';
    $('#btn-next').hidden = !res.win;
    $('#btn-next').toggleAttribute('data-nav-default', res.win);
    $('#btn-again').toggleAttribute('data-nav-default', !res.win);
    openModal('result');
  }
  /** fin d'une partie infinie de Fusion'Breizh : la plus grosse tuile, le record */
  function showFusionEndlessResult(res) {
    const prev = progress.best[res.levelId] || 0;
    const fresh = res.score > prev && prev > 0;                 // un vrai record battu (le premier score n'en est pas un)
    progress.best[res.levelId] = Math.max(prev, res.score);
    save();
    const title = $('#res-title');
    title.textContent = fresh ? 'Nouveau record\u00a0!' : 'Fin de partie';
    title.style.color = fresh ? '#ffc928' : '#fff1cf';
    $('#res-sub').textContent = 'Tuile ' + G4.labelOf(res.bestE) + ', ' + res.moves + ' coup' + (res.moves > 1 ? 's' : '') + ', ' + res.place + '. ' +
      (fresh ? 'Ton ancien record était de ' + prev + '.' : res.score > prev ? 'Premier record enregistré !' : 'Record : ' + prev + ' points.');
    const hh = Math.round(resHatRem() * rem());
    D.paintInto($('#res-hat'), Math.round(hh * 0.72), hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, res.tier, { t: 1 }));
    $('#res-stats').innerHTML =
      '<div class="stat"><b>' + res.score + '</b><span>Score</span></div>' +
      '<div class="stat"><b>' + res.moves + '</b><span>Coups</span></div>' +
      '<div class="stat"><b>' + G4.labelOf(res.bestE) + '</b><span>Tuile</span></div>' +
      '<div class="stat"><b>' + fmtTime(res.seconds) + '</b><span>Durée</span></div>';
    $('#btn-next').hidden = true;
    $('#btn-next').removeAttribute('data-nav-default');
    $('#btn-again').setAttribute('data-nav-default', '');
    if (fresh) setTimeout(() => MG.audio.star(2), 350);
    openModal('result');
  }

  /** fin d'une partie de Curl'Breizh : le tableau des manches ; les étoiles viennent de l'avance au score (1 à 3), la coiffe de la patinoire se gagne et la suivante se débloque ; à deux, on ne gagne que l'honneur */
  function showCurlingResult(res) {
    const places = G5.places, idx = (res.round - 1) % places.length, place = places[idx], lap = Math.floor((res.round - 1) / places.length);
    const prev = progress.best[place.id] || 0, solo = !res.duo, nm = res.names, rv = res.rival;
    const fresh = solo && res.win && prev > 0 && res.margin > prev;
    if (solo && res.win) {
      progress.best[place.id] = Math.max(prev, res.margin);
      progress.stars[place.id] = Math.max(progress.stars[place.id] || 0, res.stars);
      const next = places[idx + 1];
      if (next && progress.unlocked.indexOf(next.id) < 0) progress.unlocked.push(next.id);
      save();
    }
    const more = solo && res.win && res.stars < 3 ? res.starGoals[res.stars - 1] - res.margin : 0;           // les points d'avance qui manquent pour l'étoile suivante
    let title, sub, color = '#ffc928';
    if (res.draw) { title = 'Égalité\u00a0!'; color = '#fff1cf'; sub = res.you + ' partout, même après les manches décisives. ' + (solo ? 'Revanche\u00a0?' : 'Quelle partie\u00a0!'); }
    else if (!solo) { title = nm[res.winner] + ' gagne\u00a0!'; sub = res.you + ' à ' + res.opp + ' à ' + place.place + '. Bravo à tous les deux\u00a0!'; }
    else if (res.win) {
      title = 'Victoire\u00a0!';
      sub = 'Tu bats ' + rv + ' ' + res.you + ' à ' + res.opp + ' à ' + place.place + (res.stars === 3 ? ', et avec brio\u00a0!' : '.') +
        (res.stars < 3 ? ' Encore ' + more + ' point' + (more > 1 ? 's' : '') + ' d’avance pour la ' + (res.stars + 1) + 'e étoile.' : '') +
        (fresh ? ' Nouveau record\u00a0!' : '') + (idx === places.length - 1 ? ' Le tour de Bretagne reprend, en plus dur.' : '');
    } else { title = 'Défaite\u00a0!'; color = '#ff8a78'; sub = rv + ' l’emporte ' + res.opp + ' à ' + res.you + '. Kenavo, mais pas pour longtemps\u00a0!'; }
    if (lap > 0 && solo && res.win) sub += ' (tour ' + (lap + 1) + ')';
    $('#res-title').textContent = title;
    $('#res-title').style.color = color;
    $('#res-sub').textContent = sub;
    const hh = Math.round(resHatRem() * rem());
    D.paintInto($('#res-hat'), Math.round(hh * 0.72), hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, solo && res.win ? place.tier : 'ghost', { t: 1 }));
    if (solo) paintResultStars(res.stars); else $('#res-stars').innerHTML = '';
    // le tableau : une ligne par équipe, une colonne par manche jouée, puis le total
    const cols = res.card[0].length, cell = (v, win) => '<td' + (win ? ' class="win"' : '') + '>' + v + '</td>';
    let head = '<th></th>';
    for (let e = 0; e < cols; e++) head += '<th>' + (e >= res.ends ? '+' : e + 1) + '</th>';
    const row = (tm) => {
      let r = '<th><i class="dot t' + tm + '"></i>' + (solo && tm === 0 ? 'Toi' : nm[tm]) + '</th>';
      for (let e = 0; e < cols; e++) r += cell(res.card[tm][e], res.card[tm][e] > 0);
      return '<tr class="' + (res.winner === tm ? 'won' : '') + '">' + r + '<td class="tot">' + (tm ? res.opp : res.you) + '</td></tr>';
    };
    $('#res-stats').innerHTML =
      '<table class="board" aria-label="Score de chaque manche"><thead><tr>' + head + '<th>Total</th></tr></thead><tbody>' + row(0) + row(1) + '</tbody></table>' +
      '<div class="stat"><b>' + (res.margin > 0 ? '+' : '') + res.margin + '</b><span>Avance</span></div>' +
      '<div class="stat"><b>' + res.takeouts + '</b><span>Chassées</span></div>' +
      '<div class="stat"><b>' + fmtTime(res.seconds) + '</b><span>Durée</span></div>';
    $('#btn-next').hidden = !(solo && res.win);
    $('#btn-next').toggleAttribute('data-nav-default', solo && res.win);
    $('#btn-again').toggleAttribute('data-nav-default', !(solo && res.win));
    openModal('result');
  }

  function showResult(res) {
    $('#screen-result .result').classList.toggle('endless', !!res.endless);
    if (res.curling) { showCurlingResult(res); return; }
    if (res.fusion) { showFusionResult(res); return; }
    if (res.empil) { showEmpilResult(res); return; }
    if (res.galette) { showGaletteResult(res); return; }
    if (res.endless) { showEndlessResult(res); return; }
    const lv = MG.levels.byId[res.levelId];
    const idx = MG.levels.indexOf(lv);
    const next = MG.levels[idx + 1];
    progress.best[lv.id] = Math.max(progress.best[lv.id] || 0, res.score);
    if (res.win) {
      progress.stars[lv.id] = Math.max(progress.stars[lv.id] || 0, res.stars);
      if (next && progress.unlocked.indexOf(next.id) < 0) progress.unlocked.push(next.id);
    }
    save();

    $('#res-title').textContent = res.win ? 'Bravo\u00a0!' : 'Raté\u00a0!';
    $('#res-title').style.color = res.win ? '#ffc928' : '#ff8a78';
    const ordinal = lv.name.toLowerCase();
    $('#res-sub').textContent = res.win
      ? (res.stars === 3 ? 'Sans une égratignure ! La coiffe ' + ordinal + ' est à toi.' : 'La coiffe ' + ordinal + ' est à toi, ' + lv.place + ' n’a plus de secret pour toi.')
      : 'Il te manquait ' + Math.max(1, res.target - res.score) + ' point' + (res.target - res.score > 1 ? 's' : '') + ' pour la coiffe ' + ordinal + '. Kenavo, mais pas pour longtemps !';
    const R = rem();
    const hat = $('#res-hat');
    const hh = Math.round(resHatRem() * R);
    D.paintInto(hat, Math.round(hh * 0.72), hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, res.win ? lv.tier : 'ghost', { t: 1 }));
    paintResultStars(res.stars);
    $('#res-stats').innerHTML =
      '<div class="stat"><b>' + res.score + '</b><span>Score</span></div>' +
      '<div class="stat"><b>' + res.sliced + '</b><span>Tranchés</span></div>' +
      '<div class="stat"><b>×' + Math.max(res.bestCombo, 1) + '</b><span>Meilleur combo</span></div>';
    $('#btn-next').hidden = !(res.win && next);
    $('#btn-next').toggleAttribute('data-nav-default', !$('#btn-next').hidden);
    $('#btn-again').toggleAttribute('data-nav-default', $('#btn-next').hidden);
    openModal('result');
  }

  /** filet de sécurité : si le calcul de l'écran de fin plante, la fenêtre s'ouvre quand même, avec ses boutons (« Menu » toujours atteignable) */
  function safeShowResult(res) {
    try { showResult(res); }
    catch (err) {
      console.error('Erreur à l’affichage du résultat', err);
      if (!$('#screen-result').classList.contains('active')) {
        $('#btn-next').hidden = true;
        $('#btn-again').setAttribute('data-nav-default', '');
        openModal('result');
      }
    }
  }
  /** la partie est finie mais aucune fenêtre n'est ouverte (ne devrait jamais arriver) : toute touche ou tout clic ramène au menu */
  function rescueEnd() {
    const eng = engine();
    if (screen !== 'play' || modalOpen() || !(eng.mode === 'lost' || eng.mode === 'won') || !eng.endSent) return false;
    go('levels');
    return true;
  }

  /* ======================================================================
     Dessins d'icônes dans les modales
     ====================================================================== */
  /** flèche épaisse (comme celles des touches du jeu), pointe vers la droite avant rotation */
  function arrowGlyph(ctx, x, y, s, ang, fill) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(s, 0);
    ctx.lineTo(-s * 0.15, -s * 0.95); ctx.lineTo(-s * 0.15, -s * 0.38); ctx.lineTo(-s * 0.95, -s * 0.38);
    ctx.lineTo(-s * 0.95, s * 0.38); ctx.lineTo(-s * 0.15, s * 0.38); ctx.lineTo(-s * 0.15, s * 0.95);
    ctx.closePath();
    D.fillStroke(ctx, fill, Math.max(1.6, s * 0.26));
    ctx.restore();
  }
  /** flèche qui revient en arrière (annuler) : un arc par-dessus, terminé à gauche par une pointe vers le bas ; s = rayon de l'arc, (x, y) = le milieu du dessin */
  function undoGlyph(ctx, x, y, s, fill) {
    const r = s * 0.8, a0 = Math.PI * 1.06, a1 = Math.PI * 2.32, lw = Math.max(2, s * 0.3), out = Math.max(1.5, s * 0.17);
    const cx = x + s * 0.2, cy = y + s * 0.05;
    const px = cx + Math.cos(a0) * r, py = cy + Math.sin(a0) * r;             // le bout de l'arc, côté pointe
    const dx = Math.sin(a0), dy = -Math.cos(a0), nx = -dy, ny = dx;           // le sens de la pointe (on remonte l'arc à l'envers) et son travers
    const hl = s * 0.62, hw = s * 0.56;
    const arc = () => { ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1, false); };
    const head = () => { ctx.beginPath(); ctx.moveTo(px + dx * hl, py + dy * hl); ctx.lineTo(px + nx * hw, py + ny * hw); ctx.lineTo(px - nx * hw, py - ny * hw); ctx.closePath(); };
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    arc(); ctx.strokeStyle = D.INK; ctx.lineWidth = lw + out * 2; ctx.stroke();
    head(); ctx.fillStyle = D.INK; ctx.fill(); ctx.strokeStyle = D.INK; ctx.lineWidth = out * 2; ctx.stroke();
    arc(); ctx.strokeStyle = fill; ctx.lineWidth = lw; ctx.stroke();
    head(); ctx.fillStyle = fill; ctx.fill();
    ctx.restore();
  }
  /** l'écran partagé en quatre zones par ses diagonales, une flèche dans chacune */
  function zonesIcon(ctx, w, h) {
    const p = 3, x0 = p, y0 = p, W = w - 2 * p, H = h - 2 * p, cx = w / 2, cy = h / 2, rr = Math.min(W, H) * 0.16;
    ctx.save();
    D.roundRect(ctx, x0, y0, W, H, rr);
    ctx.clip();
    const fills = ['#ffe48a', '#a9d8f7', '#ffe48a', '#a9d8f7'];
    const edges = [[x0, y0, x0 + W, y0], [x0 + W, y0, x0 + W, y0 + H], [x0 + W, y0 + H, x0, y0 + H], [x0, y0 + H, x0, y0]];
    edges.forEach((e, i) => { ctx.beginPath(); ctx.moveTo(e[0], e[1]); ctx.lineTo(e[2], e[3]); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fillStyle = fills[i]; ctx.fill(); });
    ctx.strokeStyle = D.INK; ctx.lineWidth = 2; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + W, y0 + H); ctx.moveTo(x0 + W, y0); ctx.lineTo(x0, y0 + H); ctx.stroke();
    ctx.restore();
    D.roundRect(ctx, x0, y0, W, H, rr);
    D.stroke(ctx, 2.6, D.INK);
    const s = Math.min(W, H) * 0.13;
    arrowGlyph(ctx, cx, y0 + H * 0.22, s, -Math.PI / 2, '#fffdf6');
    arrowGlyph(ctx, x0 + W * 0.84, cy, s, 0, '#fffdf6');
    arrowGlyph(ctx, cx, y0 + H * 0.78, s, Math.PI / 2, '#fffdf6');
    arrowGlyph(ctx, x0 + W * 0.16, cy, s, Math.PI, '#fffdf6');
  }
  /** deux produits tranchés d'un coup */
  function comboIcon(ctx, w, h) {
    A.slicedPair(ctx, 'fraise', w * 0.3, h * 0.55, h * 0.66, -0.8, 4);
    A.slicedPair(ctx, 'pomme', w * 0.7, h * 0.5, h * 0.62, 0.7, 4);
    D.sparkle(ctx, w * 0.5, h * 0.18, h * 0.14, '#ffc928', 2);
  }
  /** le signe infini, en or, cerné d'encre (une lemniscate) */
  function endlessIcon(ctx, w, h) {
    const a = Math.min(w * 0.38, h * 1.2), cx = w / 2, cy = h / 2;
    const path = () => {
      ctx.beginPath();
      for (let i = 0; i <= 72; i++) {
        const t = (i / 72) * U.TAU, d = 1 + Math.sin(t) * Math.sin(t);
        const x = cx + (a * Math.cos(t)) / d, y = cy + (a * 1.7 * Math.sin(t) * Math.cos(t)) / d;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
      ctx.closePath();
    };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    path(); ctx.strokeStyle = D.INK; ctx.lineWidth = h * 0.3; ctx.stroke();
    path(); ctx.strokeStyle = '#ffc928'; ctx.lineWidth = h * 0.16; ctx.stroke();
    D.sparkle(ctx, w * 0.86, h * 0.2, h * 0.12, '#fff', 0);
  }
  function paintHowto() {
    // sur les écrans bas (téléphone en paysage) les icônes rétrécissent pour que tout tienne sans défilement
    const u = rem() * (window.innerHeight < 560 ? 0.72 : 1);
    $$('#screen-howto canvas[data-prod], #screen-howto canvas[data-hat], #screen-howto canvas[data-icon]').forEach((c) => {
      if (c.dataset.prod) A.productInto(c, c.dataset.prod, Math.round((c.dataset.prod === 'oursin' ? 4.6 : 3.7) * u));
      else if (c.dataset.hat) D.paintInto(c, Math.round(3.2 * u), Math.round(4.5 * u), (ctx, w, h) => A.coiffe(ctx, w / 2, h - 2, h - 4, c.dataset.hat, { t: 1 }));
      else if (c.dataset.icon === 'lives') D.paintInto(c, Math.round(6.2 * u), Math.round(3.4 * u), (ctx, w, h) => { for (let i = 0; i < 3; i++) A.coiffe(ctx, w * (0.17 + i * 0.33), h - 2, h - 4, 'lace'); });
      else if (c.dataset.icon === 'zones') D.paintInto(c, Math.round(5.6 * u), Math.round(3.9 * u), zonesIcon);
      else if (c.dataset.icon === 'combo') D.paintInto(c, Math.round(5.6 * u), Math.round(3.9 * u), comboIcon);
      else if (c.dataset.icon === 'endless') D.paintInto(c, Math.round(5.6 * u), Math.round(3.9 * u), endlessIcon);
    });
  }

  /** les icônes de « Comment jouer ? » de Galett'Breizh : dessinées avec les mêmes fonctions que le jeu */
  function paintHowto2() {
    const u = rem() * (window.innerHeight < 560 ? 0.72 : 1), ga = G2.art, th = 'cancale';
    const ing = (ctx, id, x, y, k) => { ctx.save(); ctx.translate(x, y); ctx.scale(k || 1, k || 1); ga.drawIng[id](ctx, ga.thOf(id)); ctx.restore(); };
    const at = (ctx, x, y, k, fn) => { ctx.save(); ctx.translate(x, y); ctx.scale(k, k); fn(); ctx.restore(); };
    $$('#screen-howto2 canvas[data-icon2]').forEach((c) => {
      const kind = c.dataset.icon2;
      const bonus = kind.indexOf('b-') === 0;
      const w = Math.round((bonus ? 3.2 : 6.4) * u), h = Math.round((bonus ? 3.6 : 4.3) * u);
      D.paintInto(c, w, h, (ctx) => {
        if (bonus) {
          const k = Math.min(w / 1.4, h / 1.5);
          at(ctx, w / 2, h * 0.94, k, () => ga.drawBonus(ctx, kind.slice(2)));
        } else if (kind === 'move') {
          // un plancher, une échelle, Micheline qui monte, deux flèches
          const k = Math.min(w / 6.3, h / 3.7);
          at(ctx, w * 0.62, h * 0.9, k, () => {
            ga.drawLadder(ctx, 1.3, -3.1, 0, th);
            ga.drawFloor(ctx, -2.4, 2.4, 0, th);
            ctx.save(); ctx.translate(1.3, -0.5); ga.drawHero(ctx, { mood: 'normal', climb: true, phase: 0.25 }); ctx.restore();
          });
          const s2 = Math.min(w, h) * 0.12;
          arrowGlyph(ctx, w * 0.1, h * 0.44, s2, Math.PI, '#fffdf6');
          arrowGlyph(ctx, w * 0.27, h * 0.44, s2, 0, '#fffdf6');
          arrowGlyph(ctx, w * 0.185, h * 0.18, s2, -Math.PI / 2, '#fffdf6');
          arrowGlyph(ctx, w * 0.185, h * 0.7, s2, Math.PI / 2, '#fffdf6');
        } else if (kind === 'stack') {
          // les quatre morceaux d'une galette, vus « éclatés »
          const k = Math.min(w / 3.4, h / 3.0), gap = 0.36;
          at(ctx, w / 2, h * 0.95, k, () => {
            let y = 0;
            ['galette', 'jambon', 'fromage', 'oeuf'].forEach((id) => { ing(ctx, id, 0, y, 1); y -= ga.thOf(id) + gap; });
          });
        } else if (kind === 'enemies') {
          const k = Math.min(w / 6.0, h / 1.9);
          at(ctx, w / 2, h * 0.9, k, () => {
            ['saucisse', 'crabe', 'goeland'].forEach((id, i) => { ctx.save(); ctx.translate((i - 1) * 1.95, 0); ga.ENEMY[id](ctx, { phase: 0.15 + i * 0.3, dir: 1 }); ctx.restore(); });
          });
        } else if (kind === 'pepper') {
          const k = Math.min(w / 6.0, h / 2.4);
          at(ctx, w * 0.1, h * 0.92, k, () => {
            ctx.save(); ctx.translate(0.8, 0); ga.drawPepperPot(ctx, 1.9); ctx.restore();
            [[2.3, -1.3, 0.22], [3.0, -1.2, 0.32], [3.8, -1.3, 0.42]].forEach(([x, y, r], i) => {
              ctx.beginPath(); ctx.arc(x, y, r, 0, U.TAU); ctx.fillStyle = i % 2 ? 'rgba(120,100,84,.8)' : 'rgba(255,248,232,.95)'; ctx.fill();
            });
            ctx.save(); ctx.translate(5.3, 0); ga.ENEMY.saucisse(ctx, { phase: 0, dir: -1 }); ctx.restore();
            for (let i = 0; i < 3; i++) { const a = i * U.TAU / 3 + 0.4; D.star(ctx, 5.3 + Math.cos(a) * 0.5, -1.75 + Math.sin(a) * 0.16, 0.2, 0.09, 5, a); ctx.fillStyle = '#ffd34d'; ctx.fill(); ctx.lineWidth = 0.05; ctx.strokeStyle = D.INK; ctx.stroke(); }
          });
        } else if (kind === 'done') {
          // la galette complète sur son assiette
          const k = Math.min(w / 4.2, h / 2.5);
          at(ctx, w / 2, h * 0.86, k, () => {
            ga.drawPlate(ctx);
            let y = 0;
            ['galette', 'jambon', 'fromage', 'oeuf'].forEach((id) => { ing(ctx, id, 0, y, 1); y -= ga.thOf(id); });
          });
          D.sparkle(ctx, w * 0.12, h * 0.3, h * 0.09, '#ffc928', 0);
          D.sparkle(ctx, w * 0.9, h * 0.2, h * 0.07, '#fff', 0);
        }
      });
    });
  }

  /** les icônes de « Comment jouer ? » d'Empil'Breizh : dessinées avec les mêmes fonctions que le jeu */
  function paintHowto3() {
    const u = rem() * (window.innerHeight < 560 ? 0.72 : 1), T = G3.art;
    const keycap = (ctx, x, y, kw, kh, label) => {
      D.roundRect(ctx, x, y + 2.5, kw, kh, kh * 0.28); ctx.fillStyle = D.INK; ctx.fill();
      D.roundRect(ctx, x, y, kw, kh, kh * 0.28); ctx.fillStyle = '#fffdf6'; ctx.fill(); D.stroke(ctx, 2.4, D.INK);
      T.text(ctx, label, x + kw / 2, y + kh / 2 + 1, kh * 0.56, '#14295a', 'center', true);
    };
    $$('#screen-howto3 canvas[data-icon3]').forEach((c) => {
      const kind = c.dataset.icon3, w = Math.round(6.2 * u), h = Math.round(4 * u);
      D.paintInto(c, w, h, (ctx) => {
        const s = Math.min(w / 6.6, h / 3.6);                      // côté d'une caisse
        if (kind === 'move') {
          // une caisse entre deux flèches, une flèche vers le bas dessous
          T.drawPieceAt(ctx, 'T', 0, w * 0.5, h * 0.34, s);
          const a = Math.min(w, h) * 0.13;
          arrowGlyph(ctx, w * 0.13, h * 0.36, a, Math.PI, '#fffdf6');
          arrowGlyph(ctx, w * 0.87, h * 0.36, a, 0, '#fffdf6');
          arrowGlyph(ctx, w * 0.5, h * 0.82, a, Math.PI / 2, '#fffdf6');
        } else if (kind === 'rotate') {
          // la même caisse, avant et après un quart de tour, la flèche du haut entre les deux
          T.drawPieceAt(ctx, 'L', 0, w * 0.2, h * 0.52, s);
          T.drawPieceAt(ctx, 'L', 1, w * 0.8, h * 0.52, s);
          arrowGlyph(ctx, w * 0.5, h * 0.52, Math.min(w, h) * 0.16, -Math.PI / 2, '#fffdf6');
        } else if (kind === 'drop') {
          // la caisse tombe d'un coup sur son fantôme ; OK
          const baseY = h * 0.92, b = T.bounds('S', 0), px = w * 0.3;
          ctx.save(); ctx.globalAlpha = 0.5; T.drawPiece(ctx, 'S', 0, px - (b.x0 + b.w / 2) * s, baseY - (b.y0 + b.h) * s, s); ctx.restore();
          T.drawPiece(ctx, 'S', 0, px - (b.x0 + b.w / 2) * s, h * 0.1 - b.y0 * s, s);
          ctx.save(); ctx.strokeStyle = 'rgba(36,87,179,.55)'; ctx.lineWidth = Math.max(2, s * 0.1); ctx.setLineDash([s * 0.18, s * 0.3]); ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(px, h * 0.1 + b.h * s + s * 0.2); ctx.lineTo(px, baseY - b.h * s - s * 0.2); ctx.stroke(); ctx.restore();
          ctx.save(); ctx.fillStyle = '#c98b4b'; D.roundRect(ctx, px - s * 2.2, baseY + 1, s * 4.4, Math.max(3, h * 0.05), 2); ctx.fill(); ctx.restore();
          keycap(ctx, w * 0.62, h * 0.3, w * 0.3, h * 0.36, 'OK');
        } else if (kind === 'line') {
          // une rangée pleine qui s'allume, des caisses au-dessus
          const cols = 8, cs = Math.min(w / (cols + 0.6), h / 3.2), x0 = (w - cols * cs) / 2, y0 = h * 0.95 - 3 * cs;
          const rows = ['..LL.O..', '.TLLJJOO', 'IIIISSZZ'];
          rows.forEach((row, j) => {
            for (let i = 0; i < cols; i++) { const t = row[i]; if (t === '.') continue; ctx.save(); ctx.translate(x0 + i * cs, y0 + j * cs); T.drawBlock(ctx, cs, t, j === 2 ? { white: 0.55 } : null); ctx.restore(); }
          });
          D.sparkle(ctx, x0 + cs * 1.2, y0 + cs * 1.9, cs * 0.5, '#ffc928', 2);
          D.sparkle(ctx, x0 + cs * 6.8, y0 + cs * 1.7, cs * 0.4, '#fff', 0);
        } else if (kind === 'lives') {
          for (let i = 0; i < 3; i++) A.coiffe(ctx, w * (0.2 + i * 0.3), h * 0.9, h * 0.8, 'lace');
        } else if (kind === 'hats') {
          ['bronze', 'silver', 'gold'].forEach((tier, i) => A.coiffe(ctx, w * (0.2 + i * 0.3), h * 0.9, h * 0.8, tier, { t: 1 }));
        } else if (kind === 'endless') {
          endlessIcon(ctx, w, h);
        }
      });
    });
  }

  /** les icônes de « Comment jouer ? » de Fusion'Breizh : les tuiles du jeu, dessinées avec les mêmes fonctions */
  function paintHowto4() {
    const u = rem() * (window.innerHeight < 560 ? 0.72 : 1), T = G4.art;
    const tile = (ctx, e, x, y, s) => { ctx.save(); ctx.translate(x, y); T.drawTile(ctx, s, e, { t: 1 }); ctx.restore(); };
    const keycap = (ctx, x, y, kw, kh, label) => {
      D.roundRect(ctx, x, y + 2.5, kw, kh, kh * 0.28); ctx.fillStyle = D.INK; ctx.fill();
      D.roundRect(ctx, x, y, kw, kh, kh * 0.28); ctx.fillStyle = '#fffdf6'; ctx.fill(); D.stroke(ctx, 2.4, D.INK);
      T.text(ctx, label, x + kw / 2, y + kh / 2 + 1, kh * 0.56, '#14295a', 'center', true);
    };
    $$('#screen-howto4 canvas[data-icon4]').forEach((c) => {
      const kind = c.dataset.icon4, w = Math.round(6.2 * u), h = Math.round(4 * u);
      D.paintInto(c, w, h, (ctx) => {
        if (kind === 'move') {
          // une tuile entre quatre flèches
          const s = h * 0.42, a = h * 0.1, off = s / 2 + a * 1.25;
          tile(ctx, 1, w / 2 - s / 2, h / 2 - s / 2, s);
          arrowGlyph(ctx, w / 2 - off - a * 0.4, h / 2, a, Math.PI, '#fffdf6');
          arrowGlyph(ctx, w / 2 + off + a * 0.4, h / 2, a, 0, '#fffdf6');
          arrowGlyph(ctx, w / 2, h / 2 - off - a * 0.2, a, -Math.PI / 2, '#fffdf6');
          arrowGlyph(ctx, w / 2, h / 2 + off + a * 0.2, a, Math.PI / 2, '#fffdf6');
        } else if (kind === 'merge') {
          // deux pommes qui se touchent, une flèche, une fraise
          const s = Math.min(h * 0.66, w * 0.21), g = s * 0.1, total = s * 3.8 + g * 3, x0 = (w - total) / 2, y0 = h / 2 - s / 2;
          tile(ctx, 1, x0, y0, s);
          tile(ctx, 1, x0 + s + g, y0, s);
          arrowGlyph(ctx, x0 + 2 * s + 2 * g + s * 0.4, h / 2, s * 0.26, 0, '#fffdf6');
          tile(ctx, 2, x0 + 2.8 * s + 3 * g, y0, s);
        } else if (kind === 'chain') {
          // des pommes… jusqu'au Mont-Saint-Michel
          const s = Math.min(h * 0.5, w * 0.17), sM = s * 1.3, g = s * 0.12, dots = s * 0.62, total = 3 * s + sM + dots + 4 * g;
          let x = (w - total) / 2;
          [1, 2, 3].forEach((e) => { tile(ctx, e, x, h / 2 - s / 2, s); x += s + g; });
          for (let i = 0; i < 3; i++) { D.circle(ctx, x + dots * (0.18 + i * 0.32), h / 2, s * 0.07); ctx.fillStyle = '#2457b3'; ctx.fill(); }
          x += dots + g;
          tile(ctx, 12, x, h / 2 - sM / 2, sM);
        } else if (kind === 'undo') {
          // OK reprend le dernier coup, et une coiffe s'envole
          keycap(ctx, w * 0.03, h * 0.28, w * 0.28, h * 0.44, 'OK');
          undoGlyph(ctx, w * 0.5, h * 0.5, h * 0.19, '#fffdf6');
          A.coiffe(ctx, w * 0.84, h * 0.92, h * 0.74, 'lace');
        } else if (kind === 'hats') {
          ['bronze', 'silver', 'gold'].forEach((tier, i) => A.coiffe(ctx, w * (0.2 + i * 0.3), h * 0.9, h * 0.8, tier, { t: 1 }));
        } else if (kind === 'corner') {
          // la plus grosse tuile dans un coin, les autres en escalier derrière
          const rows = [[8, 7, 6], [3, 4, 5]], s = Math.min(h / 2.45, w / 3.5), pad = s * 0.12, bw = 3 * s + 2 * pad, bh = 2 * s + 2 * pad, x0 = (w - bw) / 2, y0 = (h - bh) / 2;
          D.roundRect(ctx, x0, y0, bw, bh, s * 0.3); ctx.fillStyle = '#16296a'; ctx.fill(); D.stroke(ctx, Math.max(2, s * 0.09), D.INK);
          rows.forEach((row, j) => row.forEach((e, i) => tile(ctx, e, x0 + pad + i * s, y0 + pad + j * s, s * 0.94)));
          D.sparkle(ctx, x0 + s * 0.12, y0 + s * 0.1, s * 0.32, '#ffc928', 2);
        } else if (kind === 'endless') {
          endlessIcon(ctx, w, h);
        }
      });
    });
  }

  /** les icônes de « Comment jouer ? » de Curl'Breizh : dessinées avec les mêmes fonctions que le jeu */
  function paintHowto5() {
    const u = rem() * (window.innerHeight < 560 ? 0.72 : 1), w = Math.round(6.2 * u), h = Math.round(4 * u);
    $$('#screen-howto5 canvas[data-icon5]').forEach((c) => D.paintInto(c, w, h, (ctx) => G5.art.drawIcon(ctx, c.dataset.icon5, w, h)));
  }

  /* ======================================================================
     Boucle d'animation de l'interface (mascotte, sparkles des coiffes)
     ====================================================================== */
  function startUiLoop() {
    if (uiRaf) return;
    const tick = (ts) => {
      const t = ts / 1000;
      if (screen === 'hub') drawHubMascot(t);
      else if (screen === 'levels') drawLevelHats(t);
      uiRaf = (screen === 'hub' || screen === 'levels') ? requestAnimationFrame(tick) : 0;
    };
    uiRaf = requestAnimationFrame(tick);
  }

  /* ======================================================================
     Initialisation
     ====================================================================== */
  function init() {
    game = new MG.SliceGame($('#stage'), {
      onScore: setScore,
      onLives(lives, max, lost) { lastLives = lives; buildLives(lives, max, lost); },
      onBanner: showBanner,
      onStage(info) {                                           // mode infini : nouvelle étape, nouvelle coiffe, nouveaux airs
        $('#hud-goaltxt').innerHTML = stageLabel(info.stage);
        paintGoalHat(info.tier);
        if (!info.first) MG.audio.musicStart(info.list);
      },
      onStageBar(pct) { $('#hud-goalfill').style.width = pct + '%'; },
      onMood: setMood,
      onSlice(p, mode) { if (mode === 'play' || mode === 'attract') { if (mode === 'play') discover(p); } },
      onEnd: safeShowResult,
    });
    MG.game = game;

    // sons : le premier geste débloque l'audio
    const unlock = () => MG.audio.unlock();
    // (sur un téléphone, seul le relâchement du doigt compte comme geste pour lancer une piste : on écoute aussi pointerup/touchend/click)
    ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach((t) => document.addEventListener(t, unlock, true));

    // boutons « son »
    const syncMute = () => $$('.sound-toggle').forEach((b) => b.classList.toggle('muted', MG.audio.isMuted()));
    $$('.sound-toggle').forEach((b) => b.addEventListener('click', () => { MG.audio.toggleMute(); syncMute(); MG.audio.ui(); }));
    MG.bus.on('mute', syncMute);
    syncMute();

    // accueil
    $('#btn-game1').addEventListener('click', () => { MG.audio.ui(); gameId = 1; go('levels'); if (!progress.howto) { progress.howto = true; save(); paintHowto(); openModal('howto'); } });
    $('#btn-game2').addEventListener('click', () => { MG.audio.ui(); gameId = 2; go('levels'); if (!progress.howto2) { progress.howto2 = true; save(); paintHowto2(); openModal('howto2'); } });
    $('#btn-game3').addEventListener('click', () => { MG.audio.ui(); gameId = 3; go('levels'); if (!progress.howto3) { progress.howto3 = true; save(); paintHowto3(); openModal('howto3'); } });
    $('#btn-game4').addEventListener('click', () => { MG.audio.ui(); gameId = 4; go('levels'); if (!progress.howto4) { progress.howto4 = true; save(); paintHowto4(); openModal('howto4'); } });
    $('#btn-game5').addEventListener('click', () => { MG.audio.ui(); gameId = 5; go('levels'); if (!progress.howto5) { progress.howto5 = true; save(); paintHowto5(); openModal('howto5'); } });
    // niveaux
    $('#btn-lv-back').addEventListener('click', () => { MG.audio.ui(); go('hub'); });
    $('#btn-howto').addEventListener('click', () => {
      MG.audio.ui();
      if (gameId === 5) { openModal('howto5'); paintHowto5(); }
      else if (gameId === 4) { openModal('howto4'); paintHowto4(); }
      else if (gameId === 3) { openModal('howto3'); paintHowto3(); }
      else if (gameId === 2) { openModal('howto2'); paintHowto2(); }
      else { openModal('howto'); paintHowto(); }
    });
    $('#btn-howto-ok').addEventListener('click', () => { MG.audio.ui(); closeModal('howto'); });
    $('#btn-howto2-ok').addEventListener('click', () => { MG.audio.ui(); closeModal('howto2'); });
    $('#btn-howto3-ok').addEventListener('click', () => { MG.audio.ui(); closeModal('howto3'); });
    $('#btn-howto4-ok').addEventListener('click', () => { MG.audio.ui(); closeModal('howto4'); });
    $('#btn-howto5-ok').addEventListener('click', () => { MG.audio.ui(); closeModal('howto5'); });
    $('#btn-carnet').addEventListener('click', () => { MG.audio.ui(); openModal('carnet'); renderCarnet(); });
    $('#btn-duo').addEventListener('click', () => { MG.audio.ui(); progress.duo5 = !progress.duo5; save(); refreshDuo(); });
    $('#btn-endless').addEventListener('click', () => { MG.audio.ui(); if (gameId === 4) startFusion(1, { endless: true }); else if (gameId === 3) startEmpil(1, { endless: true }); else startLevel(MG.endless.make()); });
    // « La musique » : n'apparaît que s'il y a des pistes enregistrées à créditer
    const hasTracks = !!(MG.tracks && Object.keys(MG.tracks.files).length);
    $('#btn-credits').hidden = !hasTracks;
    $('#btn-credits').addEventListener('click', () => { MG.audio.ui(); openModal('credits'); renderCredits(); });
    $('#btn-credits-close').addEventListener('click', () => { MG.audio.ui(); closeModal('credits'); });
    $('#btn-carnet-close').addEventListener('click', () => { MG.audio.ui(); closeModal('carnet'); });
    $('#btn-unlock').addEventListener('click', () => {
      progress.unlockAll = !progress.unlockAll;
      save();
      $('#btn-unlock').textContent = progress.unlockAll ? 'Reverrouiller' : 'Tout débloquer';
      MG.audio.ui();
      renderLevels();
    });
    $('#btn-unlock').textContent = progress.unlockAll ? 'Reverrouiller' : 'Tout débloquer';
    // jeu
    $('#btn-pause').addEventListener('click', () => { MG.audio.ui(); pause(); });
    $('#btn-resume').addEventListener('click', () => { MG.audio.ui(); resume(); });
    /** recommence la manche en cours (ou, avec next, passe à la suivante) dans le jeu ouvert */
    const replay = (next) => {
      if (gameId === 5) startCurling(current5.round + (next ? 1 : 0), { duo: current5.duo });
      else if (gameId === 4) startFusion(current4.round + (next && !current4.endless ? 1 : 0), { endless: current4.endless });
      else if (gameId === 3) startEmpil(current3.round + (next && !current3.endless ? 1 : 0), { endless: current3.endless });
      else if (gameId === 2) startGalette(current2.round + (next ? 1 : 0));
      else if (next) { const i = MG.levels.indexOf(current); startLevel(MG.levels[Math.min(i + 1, MG.levels.length - 1)]); }
      else startLevel(current);
    };
    $('#btn-restart').addEventListener('click', () => { MG.audio.ui(); closeModal('pause'); commitEndless(); replay(false); });
    $('#btn-quit').addEventListener('click', () => { MG.audio.ui(); commitEndless(); go('levels'); });
    // résultat
    $('#btn-next').addEventListener('click', () => { MG.audio.ui(); closeModal('result'); replay(true); });
    $('#btn-again').addEventListener('click', () => { MG.audio.ui(); closeModal('result'); replay(false); });
    $('#btn-menu').addEventListener('click', () => { MG.audio.ui(); go('levels'); });

    // Galett'Breizh au doigt : la croix de direction (on peut glisser d'une flèche à l'autre) et le bouton poivre
    const dpad = $('#pad2 .dpad');
    let padPtr = null, padDir = -1;
    const dirAt = (e) => {
      const r = dpad.getBoundingClientRect();
      const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
      if (Math.hypot(x, y) < r.width * 0.1) return -1;
      return Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 3) : (y > 0 ? 2 : 0);
    };
    const setPadDir = (d) => {
      if (d === padDir) return;
      const eng = game.ext;
      if (padDir >= 0) { if (eng) eng.setKey(padDir, false); $('.dp[data-dir="' + padDir + '"]', dpad).classList.remove('on'); }
      padDir = d;
      if (d >= 0) { if (eng) eng.setKey(d, true); $('.dp[data-dir="' + d + '"]', dpad).classList.add('on'); }
    };
    dpad.addEventListener('pointerdown', (e) => { e.preventDefault(); padPtr = e.pointerId; try { dpad.setPointerCapture(e.pointerId); } catch (err) { /* ignoré */ } setPadDir(dirAt(e)); });
    dpad.addEventListener('pointermove', (e) => { if (e.pointerId === padPtr) setPadDir(dirAt(e)); });
    ['pointerup', 'pointercancel'].forEach((t) => dpad.addEventListener(t, (e) => { if (e.pointerId === padPtr) { padPtr = null; setPadDir(-1); } }));
    const pepperBtn = $('#btn-pepper');
    pepperBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); pepperBtn.classList.add('on'); if (game.ext) game.ext.pepper(); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((t) => pepperBtn.addEventListener(t, () => { pepperBtn.classList.remove('on'); if (game.ext && game.ext.pepperUp) game.ext.pepperUp(); }));
    // un écran tactile (hors télé) : les commandes tactiles des jeux 2 à 5 (croix de direction et bouton d'action) ont leur place
    const touchOn = () => {
      if (document.body.classList.contains('tv') || document.body.classList.contains('touch')) return;
      document.body.classList.add('touch');
      if (game.ext) game.ext.setInsets(gameInsets());
    };
    if ((window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window) touchOn();
    window.addEventListener('touchstart', touchOn, { passive: true });

    // clavier et télécommande : flèches = zones en jeu, déplacement du focus dans les menus
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const k = MG.nav.keyOf(e);
      const isP = e.key === 'p' || e.key === 'P', isM = e.key === 'm' || e.key === 'M';
      if (isM) { MG.audio.toggleMute(); syncMute(); return; }
      if (rescueEnd()) { e.preventDefault(); return; }
      if (screen === 'play' && !modalOpen() && game.ext) {            // jeux 2 à 5 : les flèches se tiennent (jeu 4 : un coup par appui), OK lance le poivre (jeu 2), lâche la caisse (jeu 3), annule le dernier coup (jeu 4) ou fixe la visée puis lance la pierre (jeu 5)
        const z = MG.nav.zoneOf(e);
        if (z >= 0) { e.preventDefault(); game.ext.setKey(z, true, e.repeat); return; }
        if (k === 'select') { e.preventDefault(); if (!e.repeat) game.ext.pepper(); return; }
        if (gameId === 3 && (e.key === 'x' || e.key === 'X')) { e.preventDefault(); if (!e.repeat) game.ext.rotate(-1); return; }      // au clavier : l'autre sens de rotation
        if (e.repeat) return;
        if (k === 'back' || k === 'playpause' || k === 'menu' || isP) { e.preventDefault(); pause(); }
        return;
      }
      if (screen === 'play' && !modalOpen()) {
        const z = MG.nav.zoneOf(e);
        if (z >= 0) { e.preventDefault(); if (!e.repeat) game.press(z, 'key'); return; }
        if (e.repeat) return;
        if (k === 'select' || k === 'back' || k === 'playpause' || k === 'menu' || isP) { e.preventDefault(); pause(); }
        return;
      }
      if (k === 'up' || k === 'down' || k === 'left' || k === 'right') { e.preventDefault(); MG.nav.move(k); return; }
      if (k === 'select') {
        const cur = document.activeElement;
        if (e.key === ' ' && cur && cur.tagName === 'BUTTON') return;      // l'espace clique déjà les vrais boutons
        if (MG.nav.activate()) e.preventDefault();
        return;
      }
      if (k === 'back') { if (back()) e.preventDefault(); return; }
      if (k === 'playpause' || isP) { if ($('#screen-pause').classList.contains('active')) resume(); }
    });
    document.addEventListener('keyup', (e) => {
      if (!game.ext) return;
      const z = MG.nav.zoneOf(e);
      if (z >= 0) game.ext.setKey(z, false);
      else if (game.ext.pepperUp && MG.nav.keyOf(e) === 'select') game.ext.pepperUp();           // Curl'Breizh : OK tenu pendant la glisse brosse des deux côtés, comme le bouton tactile
    });
    document.addEventListener('pointerdown', () => { rescueEnd(); }, true);
    // pause automatique quand la fenêtre perd le focus
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    window.addEventListener('blur', () => pause());

    let rz = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rz);
      rz = setTimeout(() => {
        game.resize();
        paintOrn();
        if (screen === 'hub') paintHub();
        if (screen === 'levels') { sizeHats(); paintLevelArt(); }
        if (screen === 'play') {
          buildLives(lastLives, gameId === 5 ? lastMax : gameId >= 2 || !current ? 3 : current.lives, false);          // (Curl'Breizh : buildStones relit l'ordre des pierres)
          drawAvatar(); syncHudInset();
          if (gameId >= 2) { paintPepperIcons(); if (game.ext) game.ext.setInsets(gameInsets()); if (gameId === 5 && g5) g5.refreshAction(); }
        }
      }, 120);
    });

    go('hub');
  }

  MG.ui = { init, go, startLevel, startGalette, startEmpil, startFusion, startCurling, pause, resume, tvBack, progress: () => progress, openModal, closeModal };
})();
