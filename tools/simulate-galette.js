#!/usr/bin/env node
/* Robot de test pour régler Galett'Breizh (js/galette/levels.js et la table CFG de js/galette/game.js) sans jouer cent manches à la main.
   Le jeu tourne dans un vrai navigateur (Playwright), mais sans affichage : on le fait avancer image par image, très vite.
   Le robot (tools/galette-bot.js) marche sur les galettes les plus proches et lance du poivre ; il ne fuit pas les ennemis.

   Usage :   node tools/simulate-galette.js                       (les manches 1 à 6, 6 parties chacune)
             RUNS=20 ROUNDS=1,2,3 node tools/simulate-galette.js
             ENEMIES=0 node tools/simulate-galette.js              (sans ennemi : vérifie que chaque niveau se finit)
   Variables : RUNS (parties par manche), ROUNDS (manches : 1 Cancale, 2 Saint-Malo, 3 Mont-Saint-Michel, 4 à 6 = le tour suivant, en plus dur),
               ENEMIES=0 (aucun ennemi), PEPPER=0 (le robot n'utilise pas le poivre), CAP (secondes de jeu maximum par partie).
   Il vérifie d'abord les trois dispositions (MG.galette.validate).
   Il faut Playwright (`npm i playwright`, ou l'avoir déjà dans NODE_PATH). */
'use strict';
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright est introuvable : npm i playwright'); process.exit(1); }

const RUNS = +process.env.RUNS || 6;
const ROUNDS = (process.env.ROUNDS || '1,2,3,4,5,6').split(',').map(Number);
const ENEMIES = process.env.ENEMIES !== '0';
const PEPPER = process.env.PEPPER !== '0';
const CAP = +process.env.CAP || 400;
const ROOT = path.resolve(__dirname, '..');

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForFunction(() => window.MG && MG.game && MG.galette && MG.GaletteGame, null, { timeout: 8000 });
  await page.addScriptTag({ path: path.join(__dirname, 'galette-bot.js') });
  await page.evaluate(() => { MG.game._frame = function () { requestAnimationFrame(this._raf); }; });     // la boucle du jeu 1 est figée : on pilote tout à la main

  // les trois dispositions sont-elles correctes ? (échelles, piles, tronçons sans impasse…)
  const problems = await page.evaluate(() => MG.galette.DEFS.flatMap((d) => MG.galette.validate(MG.galette.build(d)).map((p) => d.name + ' : ' + p)));
  console.log(problems.length ? 'Niveaux : ' + problems.length + ' problème(s)\n  ' + problems.join('\n  ') + '\n' : 'Niveaux : les trois dispositions sont valides\n');
  console.log(`Galett'Breizh : ${RUNS} partie(s) par manche, ennemis ${ENEMIES ? 'oui' : 'non'}, poivre ${PEPPER ? 'oui' : 'non'}\n`);
  console.log('manche  lieu                        victoires  durée moy.  vies moy.  score moy.  écrasés moy.');
  for (const round of ROUNDS) {
    const rs = [];
    for (let i = 0; i < RUNS; i++) {
      rs.push(await page.evaluate(({ round, enemies, pepper, cap }) => {
        const ends = [];
        const gg = new MG.GaletteGame(MG.game, { onEnd: (x) => ends.push(x) });
        MG.game.ext = gg;
        gg.start(round);
        if (!enemies) { gg.lv.enemy.max = 0; gg.enemyQ.length = 0; }
        const bot = G2Bot(gg, { pepper });
        const dt = 1 / 60;
        let t = 0;
        while (t < cap && !ends.length) { bot.step(dt); gg.update(dt); t += dt; }
        const e = ends[0];
        MG.game.ext = null;
        return { name: gg.lv.name, lap: gg.lv.lap, win: !!(e && e.win), done: !!e, t, lives: e ? e.livesLeft : gg.lives, score: e ? e.score : gg.score, crushed: e ? e.crushed : 0 };
      }, { round, enemies: ENEMIES, pepper: PEPPER, cap: CAP }));
    }
    const wins = rs.filter((r) => r.win), avg = (a, f) => (a.length ? a.reduce((s, r) => s + f(r), 0) / a.length : 0);
    const label = rs[0].name + (rs[0].lap ? ' (tour ' + (rs[0].lap + 1) + ')' : '');
    console.log(String(round).padEnd(8) + label.padEnd(28) + (wins.length + '/' + rs.length).padEnd(11) + (wins.length ? avg(wins, (r) => r.t).toFixed(0) + ' s' : '–').padEnd(12) +
      avg(rs, (r) => r.lives).toFixed(1).padEnd(11) + avg(rs, (r) => r.score).toFixed(0).padEnd(12) + avg(rs, (r) => r.crushed).toFixed(1) +
      (rs.some((r) => !r.done) ? '   (' + rs.filter((r) => !r.done).length + ' partie(s) non terminée(s) après ' + CAP + ' s)' : ''));
  }
  console.log(errs.length ? '\nERREURS : ' + errs.slice(0, 5).join(' | ') : '\naucune erreur JS');
  await browser.close();
  process.exit(errs.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
