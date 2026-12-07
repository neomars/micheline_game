/* Micheline — interface : accueil à deux jeux, choix des coiffes, HUD, pause, résultats, carnet. */
(function () {
  'use strict';
  const MG = window.MG;
  const U = MG.util, D = MG.draw, A = MG.art;
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ---------- progression sauvegardée ---------- */
  const DEFAULT = { unlocked: ['bronze'], stars: {}, best: {}, discovered: [], howto: false, unlockAll: false };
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

  const TEMPO = { menu: 96, bronze: 104, silver: 114, gold: 126 };
  const BUBBLES = ['Demat ! Prêt à tout trancher ?', 'Du beurre salé, vite !', 'Attention aux oursins !', 'Les crêpes n’attendent pas !', 'Yec’hed mat !'];

  /* ======================================================================
     Navigation
     ====================================================================== */
  function go(name) {
    screen = name;
    document.body.dataset.screen = name;
    $('#screen-hub').classList.toggle('active', name === 'hub');
    $('#screen-levels').classList.toggle('active', name === 'levels');
    $('#hud').hidden = name !== 'play';
    ['pause', 'result', 'howto', 'carnet'].forEach((m) => $('#screen-' + m).classList.remove('active'));
    $('#banner').hidden = true;
    $('#toast').hidden = true;
    toastQueue = [];
    if (name === 'hub') { game.attract('port'); MG.audio.musicStart(TEMPO.menu); paintHub(); }
    if (name === 'levels') { game.attract('port'); MG.audio.musicStart(TEMPO.menu); renderLevels(); }
    startUiLoop();
  }
  const openModal = (n) => $('#screen-' + n).classList.add('active');
  const closeModal = (n) => $('#screen-' + n).classList.remove('active');

  function startLevel(lv) {
    current = lv;
    go('play');
    setupHud(lv);
    game.start(lv);
    MG.audio.musicStart(TEMPO[lv.id] || 108);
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

  /* ======================================================================
     Accueil
     ====================================================================== */
  function paintGame1Art(canvas) {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 150;
    D.paintInto(canvas, w, h, (ctx) => {
      MG.scenes.make('port', w, h, Math.min(2, window.devicePixelRatio || 1)).draw(ctx, 0.6);
      A.slicedPair(ctx, 'fraise', w * 0.3, h * 0.52, h * 0.62, -0.9, 8);
      A.slicedPair(ctx, 'huitre', w * 0.72, h * 0.5, h * 0.5, 0.8, 7);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(w * 0.05, h * 0.95); ctx.quadraticCurveTo(w * 0.42, h * 0.5, w * 0.97, h * 0.08); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,200,255,.55)';
      ctx.lineWidth = 14; ctx.globalCompositeOperation = 'destination-over';
      ctx.restore();
      D.sparkle(ctx, w * 0.52, h * 0.3, 11, '#fff', 0);
      D.sparkle(ctx, w * 0.12, h * 0.2, 7, '#fff', 0);
    });
  }
  function paintGame2Art(canvas) {
    const w = canvas.clientWidth || 300, h = canvas.clientHeight || 150;
    D.paintInto(canvas, w, h, (ctx) => {
      MG.scenes.make('phare', w, h, Math.min(2, window.devicePixelRatio || 1)).draw(ctx, 0.3);
      ctx.fillStyle = 'rgba(20,10,50,.35)';
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = Math.round(h * 0.92) + "px 'Lilita One', system-ui, sans-serif";
      ctx.lineJoin = 'round'; ctx.lineWidth = Math.round(h * 0.11); ctx.strokeStyle = D.INK;
      ctx.strokeText('?', w / 2, h * 0.54);
      ctx.fillStyle = '#fff7e3'; ctx.fillText('?', w / 2, h * 0.54);
      D.sparkle(ctx, w * 0.3, h * 0.28, 9, '#fff', 0);
      D.sparkle(ctx, w * 0.72, h * 0.66, 12, '#fff', 0);
    });
  }
  function paintHub() {
    requestAnimationFrame(() => {
      paintGame1Art($('#art-game1'));
      paintGame2Art($('#art-game2'));
      const cv = $('#hub-mascot');
      const hh = Math.round(U.clamp(window.innerHeight * 0.34, 150, 270));
      cv.style.width = hh * 0.78 + 'px';
      cv.style.height = hh + 'px';
      cv._h = hh;
    });
    $('#hub-bubble').textContent = U.pick(BUBBLES);
  }
  function drawHubMascot(t) {
    const cv = $('#hub-mascot');
    if (!cv._h) return;
    const w = cv._h * 0.78, h = cv._h;
    const blink = (t % 3.4) > 3.25;
    D.paintInto(cv, w, h, (ctx) => {
      A.micheline(ctx, w / 2, h - 2, h - 4, 'happy', { t, blink });
    });
  }

  /* ======================================================================
     Choix du niveau
     ====================================================================== */
  function levelBest(id) { return progress.best[id] || 0; }

  function renderLevels() {
    const grid = $('#level-grid');
    grid.innerHTML = '';
    MG.levels.forEach((lv, i) => {
      const locked = !isUnlocked(lv.id);
      const card = document.createElement('div');
      card.className = 'level-card tier-' + lv.tier + (locked ? ' locked' : '');
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      card.setAttribute('aria-label', 'Niveau ' + lv.name + (locked ? ' (verrouillé)' : ''));
      card.innerHTML =
        '<div class="hat-wrap"><canvas class="hat"></canvas></div>' +
        '<div class="lv-body">' +
        '<div class="tier-band"><div class="lv-name">' + lv.name + '</div><div class="lv-place">' + lv.place + '</div></div>' +
        '<div class="lv-stars"><canvas></canvas><canvas></canvas><canvas></canvas></div>' +
        '<p class="lv-blurb">' + lv.blurb + '</p>' +
        '<div class="lv-meta"><span><b>' + lv.target + '</b>objectif</span><span><b>' + (levelBest(lv.id) || '–') + '</b>record</span></div>' +
        (locked ? '<div class="lv-meta">Gagne la coiffe précédente</div>' : '<button class="btn lv-play" type="button">Jouer</button>') +
        '</div>';
      if (locked) {
        const lk = document.createElement('canvas');
        lk.className = 'lock';
        D.paintInto(lk, 40, 44, (ctx) => A.lock(ctx, 20, 8, 36));
        card.appendChild(lk);
      }
      const act = () => {
        if (locked) { MG.audio.miss(); card.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 200, iterations: 2 }); return; }
        MG.audio.ui();
        startLevel(lv);
      };
      card.addEventListener('click', act);
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
      const preview = () => game.setScene(lv.scene);
      card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') preview(); });
      card.addEventListener('focus', preview);
      grid.appendChild(card);
      // étoiles
      const stars = progress.stars[lv.id] || 0;
      $$('.lv-stars canvas', card).forEach((c, k) => D.paintInto(c, 32, 32, (ctx) => A.star(ctx, 16, 17, 14, k < stars)));
    });
    sizeHats();
  }
  function sizeHats() {
    const compact = window.matchMedia('(max-width: 720px)').matches;
    const h = window.innerHeight;
    const hh = compact ? 118 : h < 480 ? 84 : h < 640 ? 120 : 176;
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
        A.coiffe(ctx, c._w / 2, c._h - 4, c._h - 10, lv.tier, { t });
      });
    });
  }

  /* ======================================================================
     HUD
     ====================================================================== */
  function drawAvatar() {
    const cv = $('#hud-avatar');
    D.paintInto(cv, 66, 66, (ctx) => {
      const size = 232, s = size / 300;
      A.micheline(ctx, 33, 36 + 106 * s, size, mood, {});
    });
  }
  function setMood(m, ms) {
    mood = m;
    drawAvatar();
    clearTimeout(moodTimer);
    moodTimer = setTimeout(() => { mood = 'happy'; drawAvatar(); }, ms || 900);
  }
  function setupHud(lv) {
    mood = 'normal';
    drawAvatar();
    $('#hud-score').textContent = '0';
    $('#hud-goalfill').style.width = '0%';
    $('#hud-goaltxt').textContent = String(lv.target);
    D.paintInto($('#hud-goalhat'), 24, 32, (ctx) => A.coiffe(ctx, 12, 30, 30, lv.tier));
    lastLives = lv.lives;
    buildLives(lv.lives, lv.lives, false);
  }
  function setScore(score, target) {
    const el = $('#hud-score');
    if (el.textContent !== String(score)) {
      el.textContent = String(score);
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    }
    $('#hud-goalfill').style.width = Math.min(100, (score / target) * 100) + '%';
  }
  function buildLives(lives, max, lost) {
    const box = $('#hud-lives');
    box.innerHTML = '';
    for (let i = 0; i < max; i++) {
      const c = document.createElement('canvas');
      const isLost = i >= lives;
      A.lifeIcon(c, 30, isLost);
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
    A.productInto($('#toast-icon'), p.id, 44);
    $('#toast-name').textContent = p.name;
    t.hidden = true; void t.offsetWidth; t.hidden = false;
    toastT = setTimeout(() => { t.hidden = true; toastT = null; if (toastQueue.length) nextToast(); }, 2600);
  }
  function renderCarnet() {
    const grid = $('#carnet-grid');
    grid.innerHTML = '';
    const all = MG.products.all;
    let n = 0;
    all.forEach((p) => {
      const known = progress.discovered.indexOf(p.id) >= 0;
      if (known) n++;
      const cell = document.createElement('div');
      cell.className = 'carnet-cell' + (known ? '' : ' unknown');
      cell.innerHTML = '<canvas></canvas><b>' + (known ? p.name : '???') + '</b><small>' + (known ? p.origin : 'Tranche-le pour le découvrir.') + '</small>';
      grid.appendChild(cell);
      A.productInto($('canvas', cell), p.id, 84, !known);
    });
    $('#carnet-count').textContent = n + ' découvert' + (n > 1 ? 's' : '') + ' sur ' + all.length;
  }

  /* ======================================================================
     Résultat
     ====================================================================== */
  function showResult(res) {
    const lv = MG.levels.byId[res.levelId];
    const idx = MG.levels.indexOf(lv);
    const next = MG.levels[idx + 1];
    progress.best[lv.id] = Math.max(progress.best[lv.id] || 0, res.score);
    if (res.win) {
      progress.stars[lv.id] = Math.max(progress.stars[lv.id] || 0, res.stars);
      if (next && progress.unlocked.indexOf(next.id) < 0) progress.unlocked.push(next.id);
    }
    save();

    $('#res-title').textContent = res.win ? 'Bravo !' : 'Raté !';
    $('#res-title').style.color = res.win ? '#ffc928' : '#ff8a78';
    const ordinal = lv.name.toLowerCase();
    $('#res-sub').textContent = res.win
      ? (res.stars === 3 ? 'Sans une égratignure ! La coiffe ' + ordinal + ' est à toi.' : 'La coiffe ' + ordinal + ' est à toi.')
      : 'Il te manquait ' + Math.max(1, res.target - res.score) + ' point' + (res.target - res.score > 1 ? 's' : '') + ' pour la coiffe ' + ordinal + '. Kenavo, mais pas pour longtemps !';
    const hat = $('#res-hat');
    const hh = window.innerHeight < 640 ? 90 : 150;
    D.paintInto(hat, hh * 0.72, hh, (ctx, w, h) => A.coiffe(ctx, w / 2, h - 4, h - 8, res.win ? lv.tier : 'ghost', { t: 1 }));
    const stars = $('#res-stars');
    stars.innerHTML = '';
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('canvas');
      D.paintInto(c, 46, 46, (ctx) => A.star(ctx, 23, 24, 20, i < res.stars));
      stars.appendChild(c);
      if (i < res.stars) setTimeout(() => { c.classList.add('on'); MG.audio.star(i); }, 350 + i * 330);
      else c.style.cssText = 'opacity:1;transform:none';
    }
    $('#res-stats').innerHTML =
      '<div class="stat"><b>' + res.score + '</b><span>Score</span></div>' +
      '<div class="stat"><b>' + res.sliced + '</b><span>Tranchés</span></div>' +
      '<div class="stat"><b>×' + Math.max(res.bestCombo, 1) + '</b><span>Meilleur combo</span></div>';
    $('#btn-next').hidden = !(res.win && next);
    openModal('result');
  }

  /* ======================================================================
     Dessins d'icônes dans les modales
     ====================================================================== */
  function paintHowto() {
    // sur les écrans bas (téléphone en paysage) les icônes rétrécissent pour que tout tienne sans défilement
    const k = window.innerHeight < 560 ? 0.68 : 1;
    $$('#screen-howto canvas').forEach((c) => {
      if (c.dataset.prod) A.productInto(c, c.dataset.prod, Math.round((c.dataset.prod === 'oursin' ? 64 : 52) * k));
      else if (c.dataset.hat) D.paintInto(c, 46 * k, 66 * k, (ctx) => { ctx.scale(k, k); A.coiffe(ctx, 23, 62, 60, c.dataset.hat, { t: 1 }); });
      else if (c.dataset.icon === 'lives') D.paintInto(c, 96 * k, 52 * k, (ctx) => { ctx.scale(k, k); for (let i = 0; i < 3; i++) A.coiffe(ctx, 16 + i * 32, 48, 44, 'lace'); });
      else if (c.dataset.icon === 'swipe') D.paintInto(c, 64 * k, 64 * k, (ctx) => {
        ctx.scale(k, k);
        A.slicedPair(ctx, 'fraise', 32, 34, 40, -0.8, 5);
        ctx.lineCap = 'round';
        ctx.strokeStyle = D.INK; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(6, 58); ctx.quadraticCurveTo(28, 30, 58, 8); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 5; ctx.stroke();
      });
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
      onMood: setMood,
      onSlice(p, mode) { if (mode === 'play' || mode === 'attract') { if (mode === 'play') discover(p); } },
      onEnd: showResult,
    });
    MG.game = game;

    // sons : le premier geste débloque l'audio
    const unlock = () => MG.audio.unlock();
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);

    // boutons « son »
    const syncMute = () => $$('.sound-toggle').forEach((b) => b.classList.toggle('muted', MG.audio.isMuted()));
    $$('.sound-toggle').forEach((b) => b.addEventListener('click', () => { MG.audio.toggleMute(); syncMute(); MG.audio.ui(); }));
    MG.bus.on('mute', syncMute);
    syncMute();

    // accueil
    $('#btn-game1').addEventListener('click', () => { MG.audio.ui(); go('levels'); if (!progress.howto) { progress.howto = true; save(); paintHowto(); openModal('howto'); } });
    // niveaux
    $('#btn-lv-back').addEventListener('click', () => { MG.audio.ui(); go('hub'); });
    $('#btn-howto').addEventListener('click', () => { MG.audio.ui(); paintHowto(); openModal('howto'); });
    $('#btn-howto-ok').addEventListener('click', () => { MG.audio.ui(); closeModal('howto'); });
    $('#btn-carnet').addEventListener('click', () => { MG.audio.ui(); renderCarnet(); openModal('carnet'); });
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
    $('#btn-restart').addEventListener('click', () => { MG.audio.ui(); closeModal('pause'); startLevel(current); });
    $('#btn-quit').addEventListener('click', () => { MG.audio.ui(); go('levels'); });
    // résultat
    $('#btn-next').addEventListener('click', () => {
      MG.audio.ui();
      closeModal('result');
      const i = MG.levels.indexOf(current);
      startLevel(MG.levels[Math.min(i + 1, MG.levels.length - 1)]);
    });
    $('#btn-again').addEventListener('click', () => { MG.audio.ui(); closeModal('result'); startLevel(current); });
    $('#btn-menu').addEventListener('click', () => { MG.audio.ui(); go('levels'); });

    // clavier
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ($('#screen-carnet').classList.contains('active') || $('#screen-howto').classList.contains('active'))) {
        closeModal('carnet'); closeModal('howto');
      } else if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (game.paused) resume(); else pause();
      } else if (e.key === 'm' || e.key === 'M') {
        MG.audio.toggleMute(); syncMute();
      }
    });
    // pause automatique quand la fenêtre perd le focus
    document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
    window.addEventListener('blur', () => pause());

    let rz = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rz);
      rz = setTimeout(() => {
        game.resize();
        if (screen === 'hub') paintHub();
        if (screen === 'levels') sizeHats();
        if (screen === 'play') drawAvatar();
      }, 120);
    });

    go('hub');
  }

  MG.ui = { init, go, startLevel, pause, resume, progress: () => progress, openModal, closeModal };
})();
