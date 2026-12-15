#!/usr/bin/env node
/* Robot de test pour régler Fusion'Breizh (js/fusion/levels.js : les buts des manches, les coiffes, l'apparition des 4) sans jouer cent parties à la main.
   Les règles sont du calcul pur : on les joue ici dans Node, sans navigateur, à toute vitesse.
   Trois « joueurs » : un expert (il réfléchit deux coups d'avance et garde sa plus grosse tuile dans un coin), un joueur moyen (il regarde un coup d'avance
   et se trompe une fois sur huit) et un débutant (il tourne en rond entre deux ou trois flèches, avec un coup sur deux au hasard).
   Quand le plateau est bloqué et qu'il reste une coiffe, le joueur annule (comme le jeu le fait seul) puis change de flèche.

   Usage :   node tools/simulate-fusion.js                         (les six premières manches, pour les trois joueurs)
             RUNS=40 ROUNDS=1,2,3 node tools/simulate-fusion.js
             PLAYERS=expert node tools/simulate-fusion.js          (un seul joueur : expert, moyen, debutant)
             ENDLESS=1 node tools/simulate-fusion.js               (le mode infini : jusqu'où va chaque joueur ?)
   Variables : RUNS (parties par manche), ROUNDS, PLAYERS, ENDLESS=1, CAP (coups maximum par partie), SEED, MPS (coups par seconde d'un joueur humain, pour estimer la durée),
               LV (essayer des manches sur mesure : LV=5:9,4:10 = 512 sur 5 × 5 puis 1024 sur 4 × 4), LIVES (nombre de coiffes), SPAWN4 (part des tuiles de 4, entre 0 et 1). */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: { MG: {} }, console };
vm.createContext(sandbox);
// les textes (js/core/i18n.js + js/lang/fr) se chargent avant les règles : levels.js en lit les noms et les descriptions
for (const f of ['core/i18n.js', 'lang/fr/common.js', 'lang/fr/fusion.js', 'fusion/levels.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
const F = sandbox.window.MG.fusion;

const RUNS = +process.env.RUNS || 12;
const ROUNDS = (process.env.ROUNDS || '1,2,3,4,5,6').split(',').map(Number);
const ENDLESS = process.env.ENDLESS === '1';
const CAP = +process.env.CAP || (ENDLESS ? 20000 : 12000);
const SEED = +process.env.SEED || 1;
const MPS = +process.env.MPS || 2.2;
const PLAYERS = (process.env.PLAYERS || 'expert,moyen,debutant').split(',');
const CUSTOM = (process.env.LV || '').split(',').filter(Boolean);                // LV=5:9,4:9 → des manches « taille:exposant du but » (9 = 512, 10 = 1024, 11 = 2048, 12 = 4096)
if (process.env.LIVES) F.CFG.lives = +process.env.LIVES;                           // pour comparer des réglages
if (process.env.SPAWN4) F.CFG.spawn4 = +process.env.SPAWN4;
const seeded = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- l'évaluation d'un plateau : cases libres + « serpent » (les grosses tuiles le long d'un bord, rangées par ordre) ---------- */
function snakeWeights(n) {
  const w = new Float64Array(n * n); let k = n * n - 1;
  for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { const x = y % 2 === 0 ? i : n - 1 - i; w[y * n + x] = Math.pow(0.5, n * n - 1 - k); k--; }
  return w;
}
const WCACHE = {};
function evaluate(g, n) {
  const w = WCACHE[n] || (WCACHE[n] = snakeWeights(n));
  let s = 0, empty = 0;
  for (let i = 0; i < g.length; i++) { const e = g[i]; if (!e) empty++; else s += F.valueOf(e) * w[i]; }
  // lissage : les voisines proches en valeur se rejoindront
  let rough = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const e = g[y * n + x]; if (!e) continue;
    if (x + 1 < n && g[y * n + x + 1]) rough += Math.abs(e - g[y * n + x + 1]);
    if (y + 1 < n && g[(y + 1) * n + x]) rough += Math.abs(e - g[(y + 1) * n + x]);
  }
  return s + empty * 40 - rough * 14;
}
function expectimax(g, n, depth) {
  // nœud « joueur » : la meilleure flèche ; on ne regarde que des coups qui bougent quelque chose
  let best = -1e18;
  for (let d = 0; d < 4; d++) {
    const r = F.slide(g, n, d); if (!r.moved) continue;
    let v;
    if (depth <= 1) v = evaluate(r.grid, n) + r.gained * 0.1;
    else {
      // nœud « hasard » : on moyenne sur quelques cases libres (au plus six, tirées d'office régulièrement)
      const free = []; for (let i = 0; i < r.grid.length; i++) if (!r.grid[i]) free.push(i);
      if (!free.length) { v = evaluate(r.grid, n); } else {
        const step = Math.max(1, Math.floor(free.length / 6)); let tot = 0, cnt = 0;
        for (let k = 0; k < free.length; k += step) {
          const c = free[k];
          for (const [e, p] of [[1, 0.9], [2, 0.1]]) { r.grid[c] = e; tot += p * expectimax(r.grid, n, depth - 1); cnt += p; }
          r.grid[c] = 0;
        }
        v = tot / cnt;
      }
    }
    if (v > best) best = v;
  }
  return best === -1e18 ? -1e9 : best;                                  // plus aucun coup : très mauvais
}
/** la flèche choisie par chaque joueur ; `avoid` = la flèche qui vient de bloquer le plateau (on n'y revient pas) */
function chooseMove(profile, run, rand, st) {
  const g = run.g, n = run.n;
  const moves = []; for (let d = 0; d < 4; d++) if (F.slide(g, n, d).moved) moves.push(d);
  if (!moves.length) return -1;
  const pool = moves.filter((d) => d !== st.avoid); const cand = pool.length ? pool : moves;
  if (profile === 'debutant') {
    if (rand() < 0.5) return cand[Math.floor(rand() * cand.length)];
    // il tourne en rond : bas, gauche, bas, gauche… puis une autre flèche quand ça ne bouge plus
    const order = [F.DOWN, F.LEFT, F.DOWN, F.RIGHT, F.LEFT, F.UP];
    for (let i = 0; i < order.length; i++) { const d = order[(st.i + i) % order.length]; if (cand.includes(d)) { st.i = (st.i + i + 1) % order.length; return d; } }
    return cand[0];
  }
  if (profile === 'moyen' && rand() < 0.125) return cand[Math.floor(rand() * cand.length)];
  const depth = profile === 'expert' ? 2 : 1;
  let bestD = cand[0], bestV = -1e18;
  for (const d of cand) {
    const r = F.slide(g, n, d);
    const v = depth === 1 ? evaluate(r.grid, n) + r.gained * 0.1 : expectimaxAfter(r.grid, n);
    if (v > bestV) { bestV = v; bestD = d; }
  }
  return bestD;
}
/** la valeur d'une flèche pour l'expert : moyenne sur les cases où la nouvelle tuile peut tomber, puis le meilleur coup suivant */
function expectimaxAfter(grid, n) {
  const free = []; for (let i = 0; i < grid.length; i++) if (!grid[i]) free.push(i);
  if (!free.length) return evaluate(grid, n);
  const step = Math.max(1, Math.floor(free.length / 6)); let tot = 0, cnt = 0;
  for (let k = 0; k < free.length; k += step) {
    const c = free[k];
    for (const [e, p] of [[1, 0.9], [2, 0.1]]) { grid[c] = e; tot += p * expectimax(grid, n, 1); cnt += p; }
    grid[c] = 0;
  }
  return tot / cnt;
}

/* ---------- une partie ---------- */
function play(lv, profile, seed) {
  const rand = seeded(seed), prand = seeded(seed * 7 + 3);
  const run = new F.Run(lv, rand);
  const st = { avoid: -1, i: 0 };
  let lastDir = -1, blocks = 0, guard = 0;
  while (!run.won && run.moves < CAP && guard++ < CAP * 4) {
    if (run.over) {                                                   // plateau bloqué : une coiffe l'annule, sinon c'est fini
      if (run.canUndo()) { run.undo(); st.avoid = lastDir; blocks++; continue; }
      break;
    }
    const d = chooseMove(profile, run, prand, st);
    if (d < 0) break;
    const m = run.move(d); lastDir = d;
    if (m) st.avoid = -1;
  }
  return { won: run.won, moves: run.moves, score: run.score, best: run.best, lives: run.lives, spent: run.spent, blocks, over: run.over && !run.won };
}

const med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const pad = (s, n) => String(s).padEnd(n);
const t0 = Date.now();

if (ENDLESS) {
  console.log('Mode infini (4 × 4) : meilleure tuile et score atteints avant la fin, coups, durée estimée à ' + MPS + ' coups/s');
  for (const p of PLAYERS) {
    const rs = []; for (let i = 0; i < RUNS; i++) rs.push(play(F.endlessLevel(), p, SEED * 1000 + i));
    const bests = rs.map((r) => F.valueOf(r.best));
    console.log(`${pad(p, 9)} meilleure tuile (médiane) ${pad(med(bests), 5)}  min ${pad(Math.min(...bests), 5)}  max ${pad(Math.max(...bests), 5)}  score médian ${pad(med(rs.map((r) => r.score)), 7)}  coups médians ${pad(med(rs.map((r) => r.moves)), 6)}  ≈ ${(med(rs.map((r) => r.moves)) / MPS / 60).toFixed(1)} min`);
  }
} else {
  console.log(`Manches (${RUNS} parties par joueur), coiffes ${F.CFG.lives}, 4 sur ${F.CFG.spawn4 * 100} % des tuiles ; durée estimée à ${MPS} coups/s`);
  const list = CUSTOM.length ? CUSTOM.map((c, i) => { const [size, goalE] = c.split(':').map(Number); return { r: 100 + i, lv: Object.assign({}, F.round(1), { size, goalE }) }; }) : ROUNDS.map((r) => ({ r, lv: F.round(r) }));
  for (const { r, lv } of list) {
    console.log(`\nManche ${r} — ${lv.place} (${lv.name}) : tuile ${F.valueOf(lv.goalE)} sur ${lv.size} × ${lv.size}`);
    for (const p of PLAYERS) {
      const rs = []; for (let i = 0; i < RUNS; i++) rs.push(play(lv, p, SEED * 1000 + r * 100 + i));
      const wins = rs.filter((x) => x.won), n = rs.length;
      const stars = [0, 1, 2, 3].map((s) => wins.filter((x) => F.starsFor(x) === s).length);
      console.log(`  ${pad(p, 9)} victoires ${pad(wins.length + '/' + n, 6)}  coups (victoires) ${pad(med(wins.map((x) => x.moves)), 5)}  ≈ ${(med(wins.map((x) => x.moves)) / MPS / 60).toFixed(1)} min  étoiles 1/2/3 : ${stars[1]}/${stars[2]}/${stars[3]}  meilleure tuile (médiane) ${F.valueOf(med(rs.map((x) => x.best)))}  coiffes perdues (médiane) ${med(rs.map((x) => x.spent))}`);
    }
  }
}
console.log(`\n(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
