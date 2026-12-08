#!/usr/bin/env node
/* Joueurs virtuels pour régler la difficulté du mode infini (js/slice/endless.js) sans jouer cent parties à la main.
   Chaque « joueur » a un délai de réaction, des hésitations, des appuis ratés et, parfois, un oursin pris pour un produit.
   Le jeu tourne dans un vrai navigateur (Playwright), mais sans affichage : on le fait avancer image par image, très vite.

   Usage :   node tools/simulate-endless.js                      (4 profils, 12 parties chacun)
             RUNS=30 ONLY=moyen,bon node tools/simulate-endless.js
             LEVEL=silver node tools/simulate-endless.js         (même chose sur un niveau normal : bronze, silver, gold)
   Variables : RUNS (parties par profil), ONLY (profils, séparés par des virgules), CAP (secondes de jeu maximum par partie),
               LEVEL (endless, bronze, silver ou gold), W et H (taille de l'écran simulé).
   Il faut Playwright (`npm i playwright`, ou l'avoir déjà dans NODE_PATH). */
'use strict';
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { console.error('Playwright est introuvable : npm i playwright'); process.exit(1); }

const RUNS = +process.env.RUNS || 12;
const CAP = +process.env.CAP || 1400;
const LEVEL = process.env.LEVEL || 'endless';
const W = +process.env.W || 1280, H = +process.env.H || 720;
/* react : délai avant d'appuyer sur une zone occupée (s) · slip : chance d'hésiter 0,35 s de plus · hazErr : tendance à appuyer malgré un oursin
   whiff : appuis au hasard par seconde (zone vide : les touches se bloquent) */
const PROFILES = {
  expert:   { react: 0.14, slip: 0.02, hazErr: 0.03, whiff: 0.05 },
  bon:      { react: 0.22, slip: 0.05, hazErr: 0.08, whiff: 0.12 },
  moyen:    { react: 0.32, slip: 0.10, hazErr: 0.14, whiff: 0.25 },
  debutant: { react: 0.46, slip: 0.18, hazErr: 0.22, whiff: 0.45 },
};

(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  await page.waitForFunction(() => window.MG && MG.game && MG.endless, null, { timeout: 8000 });

  const only = process.env.ONLY ? process.env.ONLY.split(',') : Object.keys(PROFILES);
  for (const name of only) {
    if (!PROFILES[name]) { console.error('profil inconnu : ' + name + ' (choix : ' + Object.keys(PROFILES).join(', ') + ')'); continue; }
    const res = await page.evaluate(({ prof, RUNS, CAP, LEVEL }) => {
      const g = MG.game;
      g._frame = () => {};                                   // la boucle réelle s'arrête : on fait avancer le jeu à la main
      g.hooks = { onStage() {}, onStageBar() {}, onScore() {}, onLives() {}, onBanner() {}, onMood() {}, onSlice() {}, onEnd() {} };
      const out = [];
      for (let run = 0; run < RUNS; run++) {
        g.paused = false;
        g.start(LEVEL === 'endless' ? MG.endless.make() : MG.levels.byId[LEVEL]);
        const seen = [0, 0, 0, 0], delay = [0, 0, 0, 0], lostByStage = {};
        let cool = 0, t = 0, lastLives = g.lives;
        const dt = 1 / 60;
        while ((g.mode === 'ready' || g.mode === 'play') && t < CAP) {
          if (g.mode === 'play') {
            cool -= dt;
            for (let z = 0; z < 4; z++) {
              const info = g.zoneInfo[z];
              if (info.n > 0 && (info.haz === 0 || Math.random() < prof.hazErr * dt * 6)) {
                seen[z] += dt;
                if (seen[z] >= prof.react + delay[z] && cool <= 0 && g.lockT <= 0) {
                  if (Math.random() < prof.slip) delay[z] += 0.35;
                  else { g.press(z, 'sim'); cool = 0.16; seen[z] = 0; delay[z] = 0; }
                }
              } else { seen[z] = 0; delay[z] = 0; }
            }
            if (Math.random() < prof.whiff * dt && cool <= 0) { g.press((Math.random() * 4) | 0, 'sim'); cool = 0.16; }
          }
          g.update(dt); t += dt;
          if (g.dir) {
            if (g.lives < lastLives) lostByStage[g.dir.stage] = (lostByStage[g.dir.stage] || 0) + (lastLives - g.lives);
            lastLives = g.lives;
          }
        }
        const s = g.dir ? g.dir.summary() : { stage: 0, rank: '', perfect: 0, events: 0 };
        const evCount = {};
        (g.dir ? g.dir.log : []).forEach((l) => { if (l[1].startsWith('événement ')) evCount[l[1].slice(10)] = (evCount[l[1].slice(10)] || 0) + 1; });
        out.push({ mode: g.mode, lives: g.lives, t: Math.round(t), score: g.score, stage: s.stage, rank: s.rank, perfect: s.perfect, events: s.events, missed: g.missed, haz: g.hazardHits, whiffs: g.whiffs, combo: g.bestCombo, evCount, lostByStage });
      }
      return out;
    }, { prof: PROFILES[name], RUNS, CAP, LEVEL });

    const avg = (k) => (res.reduce((a, r) => a + r[k], 0) / res.length).toFixed(1);
    const med = (k) => res.map((r) => r[k]).sort((a, b) => a - b)[res.length >> 1];
    console.log(`\n== ${name} : ${RUNS} parties — durée moyenne ${avg('t')} s (médiane ${med('t')}) · étape moyenne ${avg('stage')} (médiane ${med('stage')}) · score moyen ${avg('score')} (médian ${med('score')})`);
    console.log('   étapes :', res.map((r) => r.stage).join(' '), '| durées (s) :', res.map((r) => r.t).join(' '), '| scores :', res.map((r) => r.score).join(' '));
    console.log('   rangs :', res.map((r) => r.rank).join(' / '));
    console.log('   fins :', res.map((r) => r.mode + '/' + r.lives).join(' '), '(won/lost, coiffes restantes) · parties arrêtées par CAP :', res.filter((r) => r.mode !== 'lost' && r.mode !== 'won').length);
    const tot = {}; res.forEach((r) => Object.keys(r.evCount).forEach((k) => { tot[k] = (tot[k] || 0) + r.evCount[k]; }));
    console.log('   par partie : produits tombés', avg('missed'), '· oursins touchés', avg('haz'), '· chou blanc', avg('whiffs'), '· événements', avg('events'), '· étapes parfaites', avg('perfect'), '· combo max', avg('combo'));
    const lost = {}; res.forEach((r) => Object.keys(r.lostByStage).forEach((k) => { lost[k] = (lost[k] || 0) + r.lostByStage[k]; }));
    console.log('   événements au total :', JSON.stringify(tot), '· coiffes perdues par étape (total) :', JSON.stringify(lost));
  }
  console.log('\nErreurs de la page :', errs.length ? '\n' + errs.join('\n') : 'aucune');
  await browser.close();
})();
