#!/usr/bin/env node
/* Robot de test pour régler Empil'Breizh (js/empil/levels.js et la table CFG) sans jouer cent parties à la main.
   Le jeu tourne dans un vrai navigateur (Playwright), mais sans affichage : on le fait avancer image par image (1/60 s), très vite.
   Le robot (tools/empil-bot.js) range chaque caisse comme un joueur : il tourne, glisse puis lâche, avec les mêmes commandes que la télécommande.
   Trois « joueurs » sont simulés : un expert (rapide, sans erreur), un joueur moyen (plus lent, il se trompe parfois) et un débutant (lent, il se trompe souvent, ne regarde pas la caisse suivante).

   Usage :   node tools/simulate-empil.js                          (les trois quais, 8 parties chacun, pour les trois joueurs)
             RUNS=20 ROUNDS=1,2,3 node tools/simulate-empil.js
             PLAYERS=moyen node tools/simulate-empil.js            (un seul joueur : expert, moyen, debutant)
             ENDLESS=1 node tools/simulate-empil.js                (le mode infini : jusqu'où va chaque joueur ?)
   Variables : RUNS (parties par quai), ROUNDS (1 Cancale, 2 Saint-Malo, 3 Mont-Saint-Michel, 4 à 6 = le tour suivant, en plus dur),
               PLAYERS (liste), ENDLESS=1 (mode infini), CAP (secondes de jeu maximum par partie), SEED (graine du tirage des caisses).
   Il vérifie aussi que le bilan de fin de partie est complet et que le tas ne contient que des cases valides.
   Il faut Playwright (`npm i playwright`, ou l'avoir déjà dans NODE_PATH). */
'use strict';
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright est introuvable : npm i playwright'); process.exit(1); }

const RUNS = +process.env.RUNS || 8;
const ROUNDS = (process.env.ROUNDS || '1,2,3,4,5,6').split(',').map(Number);
const ENDLESS = process.env.ENDLESS === '1';
const CAP = +process.env.CAP || (ENDLESS ? 900 : 600);
const SEED = +process.env.SEED || 1;
const PROFILES = {
  expert: { tempo: 0.09, erreur: 0, regard: 1 },
  moyen: { tempo: 0.20, erreur: 0.10, regard: 1 },
  debutant: { tempo: 0.34, erreur: 0.28, regard: 0 },
};
const PLAYERS = (process.env.PLAYERS || 'expert,moyen,debutant').split(',').filter((p) => PROFILES[p]);
const ROOT = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForFunction(() => window.MG && MG.game && MG.empil && MG.EmpilGame, null, { timeout: 8000 });
  await page.addScriptTag({ path: path.join(__dirname, 'empil-bot.js') });
  await page.evaluate(() => { MG.game._frame = function () { requestAnimationFrame(this._raf); }; });     // la boucle du jeu 1 est figée : on pilote tout à la main

  // un tirage reproductible, pour comparer deux réglages sur les mêmes caisses
  const play = (args) => page.evaluate(({ round, endless, cap, profile, seed }) => {
    const seeded = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const ends = [], zones = [], problems = [];
    const gg = new MG.EmpilGame(MG.game, { onEnd: (x) => ends.push(x), onTier: (tier, scene, level) => zones.push(level) });
    MG.game.ext = gg;
    gg.start(round, { endless, rand: seeded(seed) });
    const bot = EmpilBot(gg, Object.assign({}, profile, { rand: seeded(seed * 7 + 3) }));
    const dt = 1 / 60;
    let t = 0, maxH = 0;
    while (t < cap && !ends.length) {
      bot.step(dt); gg.update(dt); t += dt;
      if (gg.mode === 'play' && gg.cur) maxH = Math.max(maxH, gg.board.height());
    }
    // le tas ne doit contenir que des cases valides (0 = vide, 1 à 7 = un type de caisse)
    const bad = [];
    for (let y = 0; y < gg.board.g.length; y++) for (let x = 0; x < gg.board.g[y].length; x++) { const v = gg.board.g[y][x]; if (!(v >= 0 && v <= 7)) bad.push([x, y, v]); }
    if (bad.length) problems.push('cases invalides dans le tas : ' + JSON.stringify(bad.slice(0, 3)));
    const e = ends[0];
    if (e) {
      for (const k of ['empil', 'endless', 'win', 'stars', 'round', 'levelId', 'name', 'place', 'tier', 'scene', 'score', 'lines', 'level', 'goal', 'lostThisLevel', 'livesLeft', 'pieces', 'seconds']) if (!(k in e)) problems.push('bilan sans « ' + k + ' »');
      if (e.win && !(e.stars >= 1 && e.stars <= 3)) problems.push('victoire sans étoile');
    }
    MG.game.ext = null;
    return { name: gg.lv.name, place: gg.lv.place, lap: gg.lv.lap, goal: gg.lv.goal, win: !!(e && e.win), done: !!e, t, lives: e ? e.livesLeft : gg.lives, lost: e ? e.lostThisLevel : 0,
      stars: e ? e.stars : 0, score: e ? e.score : gg.score, lines: e ? e.lines : gg.lines, level: e ? e.level : gg.level, pieces: e ? e.pieces : gg.pieces, bestChain: e ? e.bestChain : 0,
      fours: e ? e.fours : 0, zones, maxH, mistakes: bot.mistakes, problems };
  }, args);

  const avg = (a, f) => (a.length ? a.reduce((s, r) => s + f(r), 0) / a.length : 0);
  const problems = [];
  const collect = (rs) => rs.forEach((r) => r.problems.forEach((p) => { if (problems.indexOf(p) < 0) problems.push(p); }));

  if (!ENDLESS) {
    console.log(`Empil'Breizh : ${RUNS} partie(s) par quai et par joueur (graine ${SEED})\n`);
    console.log('joueur    manche  quai                                  victoires  durée moy.  lignes  perdues  étoiles 3/2/1  score moy.  caisses  erreurs');
    for (const who of PLAYERS) {
      for (const round of ROUNDS) {
        const rs = [];
        for (let i = 0; i < RUNS; i++) rs.push(await play({ round, endless: false, cap: CAP, profile: PROFILES[who], seed: SEED + i * 101 + round }));
        collect(rs);
        const wins = rs.filter((r) => r.win);
        const label = rs[0].place + (rs[0].lap ? ' (tour ' + (rs[0].lap + 1) + ')' : '') + ' – ' + rs[0].goal;
        const st = [3, 2, 1].map((n) => wins.filter((r) => r.stars === n).length).join('/');
        console.log(who.padEnd(10) + String(round).padEnd(8) + label.padEnd(36) + (wins.length + '/' + rs.length).padEnd(11) + (wins.length ? avg(wins, (r) => r.t).toFixed(0) + ' s' : '–').padEnd(12) +
          avg(rs, (r) => r.lines).toFixed(1).padEnd(8) + avg(rs, (r) => r.lost).toFixed(1).padEnd(9) + st.padEnd(15) + avg(rs, (r) => r.score).toFixed(0).padEnd(12) + avg(rs, (r) => r.pieces).toFixed(0).padEnd(9) +
          avg(rs, (r) => r.mistakes).toFixed(1) + (rs.some((r) => !r.done) ? '   (' + rs.filter((r) => !r.done).length + ' partie(s) non terminée(s) après ' + CAP + ' s)' : ''));
      }
      console.log('');
    }
  } else {
    console.log(`Empil'Breizh, mode infini : ${RUNS} partie(s) par joueur (graine ${SEED}, au plus ${CAP} s de jeu)\n`);
    console.log('joueur    durée moy.  lignes moy.  niveau max  changements de décor  score moy.  caisses  meilleure série  parties non finies');
    for (const who of PLAYERS) {
      const rs = [];
      for (let i = 0; i < RUNS; i++) rs.push(await play({ round: 0, endless: true, cap: CAP, profile: PROFILES[who], seed: SEED + i * 101 }));
      collect(rs);
      console.log(who.padEnd(10) + (avg(rs, (r) => r.t).toFixed(0) + ' s').padEnd(12) + avg(rs, (r) => r.lines).toFixed(1).padEnd(13) + String(Math.max.apply(null, rs.map((r) => r.level))).padEnd(12) +
        avg(rs, (r) => r.zones.length).toFixed(1).padEnd(22) + avg(rs, (r) => r.score).toFixed(0).padEnd(12) + avg(rs, (r) => r.pieces).toFixed(0).padEnd(9) +
        avg(rs, (r) => r.bestChain).toFixed(1).padEnd(17) + rs.filter((r) => !r.done).length);
    }
  }
  if (problems.length) console.log('\nPROBLÈMES : ' + problems.slice(0, 8).join(' | '));
  console.log(errs.length ? '\nERREURS : ' + errs.slice(0, 5).join(' | ') : '\naucune erreur JS');
  await browser.close();
  process.exit(errs.length || problems.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
