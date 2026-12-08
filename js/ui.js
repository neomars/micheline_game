/* Micheline — interface : accueil à deux jeux, choix des coiffes, HUD, pause, résultats, carnet.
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
  const DEFAULT = { unlocked: ['bronze'], stars: {}, best: {}, discovered: [], howto: false, unlockAll: false, endlessStage: 0 };
  let progress = Object.assign({}, DEFAULT, MG.store.get('progress', {}));
  const save = () => MG.store.set('progress', progress);
  const isUnlocked = (id) => progress.unlockAll || progress.unlocked.indexOf(id) >= 0;

  let game = null;
  let screen = 'hub';
  let current = null;
  let mood = 'happy';
  let moodTimer = null;
  let bannerT = null;
  let toastT = null;
  let toastQueue = [];
  let lastLives = 3;
  let uiRaf = 0;
  let endlessBest = 0;          // record du mode infini au début de la partie en cours
  let recordShown = false;      // l'annonce « Nouveau record ! » n'est faite qu'une fois par partie

  const MENU_SCENE = 'cancale';
  const BUBBLES = ['Demat ! Prêt à tout trancher ?', 'Du beurre salé, vite !', 'Attention aux oursins !', 'Les crêpes n’attendent pas !', 'Yec’hed mat !'];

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
    ['pause', 'result', 'howto', 'carnet', 'credits'].forEach((m) => $('#screen-' + m).classList.remove('active'));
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

  /** quitter ou recommencer une partie infinie en cours (menu pause) : le score atteint compte quand même pour le record */
  function commitEndless() {
    if (!current || !current.endless || !game.dir || game.mode !== 'play') return;
    progress.best.endless = Math.max(progress.best.endless || 0, game.score);
    progress.endlessStage = Math.max(progress.endlessStage || 0, game.dir.stage);
    save();
  }

  function pause() {
    if (screen !== 'play' || (game.mode !== 'play' && game.mode !== 'ready') || game.paused) return;
    game.pause();
    openModal('pause');
  }
  function resume() {
    closeModal('pause');
    game.resume();
  }

  /** touche Retour de la télécommande ; vrai si elle a servi à quelque chose */
  function back() {
    if ($('#screen-carnet').classList.contains('active')) { MG.audio.ui(); closeModal('carnet'); return true; }
    if ($('#screen-credits').classList.contains('active')) { MG.audio.ui(); closeModal('credits'); return true; }
    if ($('#screen-howto').classList.contains('active')) { MG.audio.ui(); closeModal('howto'); return true; }
    if ($('#screen-pause').classList.contains('active')) { MG.audio.ui(); resume(); return true; }
    if ($('#screen-result').classList.contains('active')) { MG.audio.ui(); go('levels'); return true; }
    if (screen === 'play') { pause(); return true; }
    if (screen === 'levels') { MG.audio.ui(); go('hub'); return true; }
    return false;     // à l'accueil, Retour est laissé à la télécommande (quitter l'appli)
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
    const w = s.w, h = s.h;
    D.paintInto(canvas, w, h, (ctx) => {
      MG.scenes.make('stmalo', w, h, dprOf()).draw(ctx, 0.3);
      ctx.fillStyle = 'rgba(14,24,60,.45)';
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = Math.round(h * 0.92) + "px 'Lilita One', system-ui, sans-serif";
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.round(h * 0.11); ctx.strokeStyle = D.INK;
      ctx.strokeText('?', w / 2, h * 0.54);
      ctx.fillStyle = '#fff1cf'; ctx.fillText('?', w / 2, h * 0.54);
      D.sparkle(ctx, w * 0.3, h * 0.28, h * 0.07, '#fff', 0);
      D.sparkle(ctx, w * 0.72, h * 0.66, h * 0.09, '#fff', 0);
    });
  }
  function paintHub() {
    requestAnimationFrame(() => {
      paintOrn($('#screen-hub'));
      paintGame1Art($('#art-game1'));
      paintGame2Art($('#art-game2'));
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

  function renderLevels() {
    const grid = $('#level-grid');
    grid.innerHTML = '';
    MG.levels.forEach((lv, i) => {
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
        '<div class="lv-meta"><span><b>' + lv.target + '</b>objectif</span><span><b>' + (levelBest(lv.id) || '–') + '</b>record</span></div>' +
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
        startLevel(lv);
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
      const lv = MG.levels[i];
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
      const lv = MG.levels[i];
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
    $('#hud-score').textContent = '0';
    $('#hud-goalfill').style.width = '0%';
    if (lv.endless) $('#hud-goaltxt').innerHTML = stageLabel(1);
    else $('#hud-goaltxt').textContent = String(lv.target);
    paintGoalHat(lv.tier);
    lastLives = lv.lives;
    buildLives(lv.lives, lv.lives, false);
    requestAnimationFrame(() => { drawAvatar(); syncHudInset(); });
  }
  function setScore(score, target) {
    const el = $('#hud-score');
    if (el.textContent !== String(score)) {
      el.textContent = String(score);
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }
    if (isFinite(target)) {
      $('#hud-goalfill').style.width = Math.min(100, (score / target) * 100) + '%';
    } else if (!recordShown && endlessBest > 0 && score > endlessBest) {      // mode infini : la barre est celle de l'étape ; ici, le record vient de tomber
      recordShown = true;
      showBanner('Nouveau record !', 'Tu dépasses ' + endlessBest + ' points', 1500);
      MG.audio.star(2);
    }
  }
  function buildLives(lives, max, lost) {
    const box = $('#hud-lives');
    box.innerHTML = '';
    const size = Math.round(1.8 * rem());
    for (let i = 0; i < max; i++) {
      const c = document.createElement('canvas');
      const isLost = i >= lives;
      A.lifeIcon(c, size, isLost);
      if (lost && i === lives) c.className = 'lost';
      box.appendChild(c);
    }
    box.setAttribute('aria-label', lives + ' vie' + (lives > 1 ? 's' : '') + ' restante' + (lives > 1 ? 's' : ''));
  }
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

  function showResult(res) {
    $('#screen-result .result').classList.toggle('endless', !!res.endless);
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
    const stars = $('#res-stars');
    stars.innerHTML = '';
    const ss = Math.round(2.6 * R);
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('canvas');
      D.paintInto(c, ss, ss, (ctx, w) => A.star(ctx, w / 2, w * 0.53, w * 0.44, i < res.stars));
      stars.appendChild(c);
      if (i < res.stars) setTimeout(() => { c.classList.add('on'); MG.audio.star(i); }, 350 + i * 330);
      else c.style.cssText = 'opacity:1;transform:none';
    }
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
    if (screen !== 'play' || modalOpen() || !(game.mode === 'lost' || game.mode === 'won') || !game.endSent) return false;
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
    $('#btn-game1').addEventListener('click', () => { MG.audio.ui(); go('levels'); if (!progress.howto) { progress.howto = true; save(); paintHowto(); openModal('howto'); } });
    // niveaux
    $('#btn-lv-back').addEventListener('click', () => { MG.audio.ui(); go('hub'); });
    $('#btn-howto').addEventListener('click', () => { MG.audio.ui(); openModal('howto'); paintHowto(); });
    $('#btn-howto-ok').addEventListener('click', () => { MG.audio.ui(); closeModal('howto'); });
    $('#btn-carnet').addEventListener('click', () => { MG.audio.ui(); openModal('carnet'); renderCarnet(); });
    $('#btn-endless').addEventListener('click', () => { MG.audio.ui(); startLevel(MG.endless.make()); });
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
    $('#btn-restart').addEventListener('click', () => { MG.audio.ui(); closeModal('pause'); commitEndless(); startLevel(current); });
    $('#btn-quit').addEventListener('click', () => { MG.audio.ui(); commitEndless(); go('levels'); });
    // résultat
    $('#btn-next').addEventListener('click', () => {
      MG.audio.ui();
      closeModal('result');
      const i = MG.levels.indexOf(current);
      startLevel(MG.levels[Math.min(i + 1, MG.levels.length - 1)]);
    });
    $('#btn-again').addEventListener('click', () => { MG.audio.ui(); closeModal('result'); startLevel(current); });
    $('#btn-menu').addEventListener('click', () => { MG.audio.ui(); go('levels'); });

    // le second jeu n'est pas encore là : la carte frémit quand on la sélectionne
    const g2 = $('#btn-game2');
    if (g2) g2.addEventListener('click', () => {
      MG.audio.miss();
      g2.animate([{ transform: 'translateX(-.5rem) rotate(-1deg)' }, { transform: 'translateX(.5rem) rotate(1deg)' }, { transform: 'none' }], { duration: 220, iterations: 2 });
    });

    // clavier et télécommande : flèches = zones en jeu, déplacement du focus dans les menus
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const k = MG.nav.keyOf(e);
      const isP = e.key === 'p' || e.key === 'P', isM = e.key === 'm' || e.key === 'M';
      if (isM) { MG.audio.toggleMute(); syncMute(); return; }
      if (rescueEnd()) { e.preventDefault(); return; }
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
        if (screen === 'play') { buildLives(lastLives, current ? current.lives : 3, false); drawAvatar(); syncHudInset(); }
      }, 120);
    });

    go('hub');
  }

  MG.ui = { init, go, startLevel, pause, resume, progress: () => progress, openModal, closeModal };
})();
