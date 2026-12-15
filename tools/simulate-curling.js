#!/usr/bin/env node
/* Robot de test pour régler Curl'Breizh (js/curling/levels.js : les manches, les pierres, le souffle, la jauge, la courbe de la glace, le niveau des rivaux ; js/curling/ai.js : l'adversaire)
   sans jouer cent parties à la main. Les règles sont du calcul pur : on les joue ici dans Node, sans navigateur, à toute vitesse.
   Quatre « joueurs » virtuels, qui font exactement ce que fait un humain (viser, attendre que le souffle passe par le calme, arrêter la jauge, brosser) mais avec leur propre précision,
   jouent des parties entières contre le rival de chaque patinoire (Yannig, Surcouf, Merlin ; leur niveau est le « grade » de la partie, voir skillOf et skillAt dans levels.js, avec son échauffement), avec le marteau à la première manche, les manches décisives, les étoiles d'avance :
     · l'expert (ce qu'on peut faire de mieux) : il choisit le meilleur tir en tenant compte de ses propres erreurs ; il arrête le souffle et la jauge à 30 ms près ;
       il brosse en regardant où la pierre va s'arrêter (il réagit en 0,15 s) et vise un peu court pour avoir de quoi rallonger ;
     · le joueur moyen : il vise le meilleur endroit sans se soucier de ses erreurs, se trompe de tir une fois sur quatre, arrête le souffle et la jauge à 75 ms près et brosse lentement, quand il voit la pierre trop loin du but (il y pense six fois sur dix) ;
     · le débutant : il vise le bouton, tape OK à 150 ms près (un coup sur quatre au hasard, sans attendre le calme du souffle) et ne brosse pas ;
     · le novice : il vise le bouton à 1,2° près, tape OK à 250 ms près (deux coups sur cinq au hasard) et ne brosse pas.
   Les 30 ms / 75 ms / 150 ms / 250 ms sont l'écart-type de la date à laquelle le joueur tape OK, par rapport à celle qu'il visait : ce sont des hypothèses, non mesurées sur une vraie télécommande.

   Usage :   node tools/simulate-curling.js                           (les trois premières patinoires, quatre joueurs, 12 parties chacun)
             RUNS=40 ROUNDS=1,2,3 node tools/simulate-curling.js
             ROUNDS=2 PLAYERS=expert node tools/simulate-curling.js    (une patinoire, un seul joueur : expert, moyen, debutant)
             LV='{"1":{"ends":4},"2":{"sway":4,"gaugeT":1.6,"stones":3}}' node tools/simulate-curling.js      (essayer d'autres réglages pour une partie, sans toucher au fichier)
             RV='{"merlin":{"aimSd":0.5,"brush":0.7}}' node tools/simulate-curling.js                       (essayer d'autres rivaux)
             CFG='{"cost":0.2}' node tools/simulate-curling.js         (essayer d'autres réglages de la glace et des brosseurs)
             SK='{"expert":{"bias":0,"brush":null}}' node tools/simulate-curling.js      (essayer un autre joueur : ici un expert qui ne brosse pas)
   Variables : RUNS (parties jouées par joueur et par patinoire), ROUNDS, PLAYERS, SEED, LV, RV, CFG, SK, VERBOSE=1 (le détail des manches de la première partie de chaque série). */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: { MG: {} }, console };
vm.createContext(sandbox);
// les textes (js/core/i18n.js + js/lang/fr) se chargent avant les règles : levels.js en lit les noms des adversaires et des lieux
for (const f of ['core/i18n.js', 'lang/fr/common.js', 'lang/fr/curling.js', 'curling/levels.js', 'curling/ai.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
const C = sandbox.window.MG.curling;
const A = C.ai;
const { Match, CFG, G, DEG, TEE } = C;

const RUNS = +process.env.RUNS || 12;
const ROUNDS = (process.env.ROUNDS || '1,2,3').split(',').map(Number);
const PLAYERS = (process.env.PLAYERS || 'expert,moyen,debutant,novice').split(',');
const SEED = +process.env.SEED || 1;
const VERBOSE = process.env.VERBOSE === '1';
const OVER = process.env.LV ? JSON.parse(process.env.LV) : {};
const RV = process.env.RV ? JSON.parse(process.env.RV) : {};
if (process.env.CFG) Object.assign(CFG, JSON.parse(process.env.CFG));
const seeded = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** la partie n, avec les réglages d'essai (LV) et le rival d'essai (RV) */
function lvOf(n) {
  const lv = Object.assign({}, C.round(n), OVER[n] || null);
  if (OVER[n] && OVER[n].grade != null) lv.rival = Object.assign({}, lv.rival, { grade: lv.grade, skill: C.skillOf(lv.grade) });          // un autre niveau pour le rival
  if (RV[lv.rival.id]) lv.rival = Object.assign({}, lv.rival, { skill: Object.assign({}, lv.rival.skill, RV[lv.rival.id]) });
  return lv;
}

/* ---------- les trois joueurs ----------
   sd : écart-type (s) de la date de chaque appui sur OK ; aimSd : précision (degrés) avec laquelle il règle sa visée ;
   randomPress : part des tirs où il tape OK sans attendre le calme du souffle ; bias : de combien (m) il vise court pour pouvoir rallonger en brossant ;
   brushUse : part des tirs où il pense à brosser (1 par défaut) ; mistake : part des tirs où il prend l'un des trois meilleurs tirs au lieu du meilleur ;
   brush : null (il ne brosse pas) ou { dec : toutes les combien de secondes il regarde la pierre, delay : son temps de réaction, hold : combien de temps il tient la flèche, thresh : l'écart (m) à partir duquel il se met à brosser } */
const SKILLS = {
  expert: { sd: 0.030, aimSd: 0.10, randomPress: 0, planner: 'robust', bias: 0.35, brush: { dec: 0.12, delay: 0.15, hold: 0.3, thresh: 0.12 } },
  moyen: { sd: 0.075, aimSd: 0.35, randomPress: 0.03, planner: 'nominal', mistake: 0.25, brushUse: 0.6, brush: { dec: 0.40, delay: 0.35, hold: 0.5, thresh: 0.45 } },
  debutant: { sd: 0.150, aimSd: 0.80, randomPress: 0.25, planner: 'tee', brush: null },
  novice: { sd: 0.250, aimSd: 1.20, randomPress: 0.40, planner: 'tee', brush: null },
};
if (process.env.SK) { const o = JSON.parse(process.env.SK); for (const k of Object.keys(o)) SKILLS[k] = Object.assign({}, SKILLS[k], o[k]); }

/* ---------- le choix du tir (le même cerveau que l'adversaire, avec les erreurs du joueur) ---------- */
function planShot(sim, lv, sk, rng) {
  if (sk.planner === 'tee') {                                       // le débutant : le bouton, à vue d'œil
    const d = A.solveDraw(gauss(rng) * 0.2, TEE + gauss(rng) * 0.3, lv.curl || 0);
    return { x: 0, y: TEE, a: clamp(d.a, -CFG.aimMax, CFG.aimMax), s: clamp(d.s, CFG.sMin, CFG.sMax), kind: 'draw' };
  }
  // les erreurs que le joueur sait qu'il fait : le souffle qui bouge pendant qu'il tape OK, la jauge qui bouge, sa main
  const sigA = lv.sway * DEG * 2 * Math.PI / lv.breathT * sk.sd + sk.aimSd * DEG;
  const sigS = (CFG.sMax - CFG.sMin) * (2 / lv.gaugeT) * sk.sd * 0.55;
  const mind = { aimSd: sigA / DEG, reachSd: sigS, mistake: sk.mistake || 0, topK: 3, robust: sk.planner === 'robust' ? 5 : 1, hits: 1 };
  const plan = Object.assign({}, A.choose(sim, lv, 0, mind, rng));
  if (sk.planner === 'robust' && plan.kind === 'draw') plan.s = Math.max(CFG.sMin, plan.s - sk.bias);      // un peu court : il rallongera en brossant
  return plan;
}

/* ---------- viser, lancer, brosser : un tir du joueur, du début à l'arrêt de la pierre ---------- */
const swayZero = (lv, t0) => {                                       // la prochaine fois que la visée repasse par zéro (le calme du souffle) à partir de t0
  let prev = C.swayAt(t0, lv);
  for (let t = t0 + 0.002; t < t0 + lv.breathT * 1.2; t += 0.002) {
    const v = C.swayAt(t, lv);
    if ((prev <= 0 && v > 0) || (prev >= 0 && v < 0)) return t;
    prev = v;
  }
  return t0;
};
function humanThrow(m, lv, sk, rng, clock) {
  const plan = planShot(m.sim, lv, sk, rng);
  const aimed = plan.a + gauss(rng) * sk.aimSd * DEG;
  const tAim = clock.bt + 0.35 + Math.abs(aimed - clock.aim) / (8 * DEG);     // viser : régler le cap (à peu près 8°/s)…
  let tLock;
  if (rng() < sk.randomPress) tLock = tAim + rng() * lv.breathT;
  else tLock = swayZero(lv, tAim) + gauss(rng) * sk.sd;                        // … puis attendre le calme du souffle
  const locked = clamp(aimed + C.swayAt(tLock, lv), -CFG.aimMax * 1.5, CFG.aimMax * 1.5);
  clock.aim = aimed;
  const gStar = clamp(C.gaugeOf(plan.s), 0.02, 0.98);                          // la jauge : on l'arrête là où elle vaut ce qu'on veut (la première fois qu'elle y passe en montant)
  let tg = Math.max(0.16, gStar * lv.gaugeT / 2) + gauss(rng) * sk.sd;
  if (rng() < sk.randomPress) tg = 0.16 + rng() * lv.gaugeT;
  tg = Math.max(0.16, tg);
  const reach = C.reachOf(C.gaugeAt(tg, lv));
  m.throwStone(locked, reach);
  const b = sk.brush, brushes = b && rng() < (sk.brushUse == null ? 1 : sk.brushUse);        // un joueur moyen oublie parfois qu'il peut brosser
  const sw = new A.Sweeper(plan, 0, { on: !!brushes, dec: b ? b.dec : 1, delay: b ? b.delay : 0, hold: b ? b.hold : 0, gain: b ? 1.2 * b.thresh : 9 }, rng);
  const dt = 1 / 60;
  let t = 0;
  while (m.sliding && t < 60) { const k = sw.update(m.sim, dt); m.setBrush(k.l, k.r); m.advance(dt); t += dt; }
  const lastT = (tLock - clock.bt) + tg + CFG.lunge + t + 1.1;               // viser + jauge + élan + glisse + le temps de lire le verdict
  clock.bt += lastT;
  return { plan, slide: t, last: m.last, took: lastT };
}
/** le tour du rival : il réfléchit (1,2 s), montre son tir, lance, ses brosseurs brossent */
function rivalThrow(m, lv, rng, clock) {
  const sk = C.skillAt(lv, m.end), team = m.next;                   // l'adversaire s'échauffe au fil de la partie
  const plan = A.choose(m.sim, lv, team, sk, rng), ex = A.execute(plan, sk, rng);
  m.throwStone(ex.a, ex.s);
  const sw = new A.Sweeper(plan, team, A.brushParams(sk.brush), rng);
  const dt = 1 / 60;
  let t = 0;
  while (m.sliding && t < 60) { const k = sw.update(m.sim, dt); m.setBrush(k.l, k.r); m.advance(dt); t += dt; }
  const lastT = 1.2 + 0.55 + CFG.lunge + t + 1.1;
  clock.bt += lastT;
  return { plan, slide: t, last: m.last, took: lastT };
}

/** une partie entière : le joueur (équipe 0, le marteau à la première manche) contre le rival de la patinoire */
function playMatch(lv, sk, seed) {
  const rng = seeded(seed), m = new Match(lv, 0), clock = { bt: 1.9 + rng() * 3, aim: 0 };
  let seconds = 1.9, guard = 0;
  const ends = [], shots = [];
  while (!m.over && guard++ < 20) {
    while (m.next >= 0) {
      clock.bt += rng() * 2;                                                     // le souffle de la lanceuse continue pendant que l'adversaire joue : on ne tombe jamais deux fois au même endroit
      const r = m.next === 0 ? humanThrow(m, lv, sk, rng, clock) : rivalThrow(m, lv, rng, clock);
      seconds += r.took; r.team = m.last.team; shots.push(r);
    }
    const res = m.closeEnd();
    ends.push({ end: res.end, team: res.team, pts: res.pts });
    seconds += 3.1 + 1.5;                                                       // le décompte et la bannière de la manche suivante
    if (!m.over) m.nextEnd();
  }
  const takeouts = shots.filter((s) => s.team === 0).reduce((q, s) => q + s.last.takes.opp, 0);
  return { m, win: m.winner === 0, draw: m.winner === -1, margin: m.margin, stars: m.winner === 0 ? C.starsFor(m.margin, lv) : 0, seconds, ends, takeouts, played: m.end };
}

/* ---------- le rapport ---------- */
const pct = (n, d) => (d ? Math.round(100 * n / d) : 0);
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
console.log(`Curl'Breizh — ${RUNS} parties par joueur et par patinoire (SEED ${SEED})`);
for (const n of ROUNDS) {
  const lv = lvOf(n), rv = lv.rival;
  console.log(`\nPartie ${n} · ${lv.name} (${lv.place}${lv.lap ? ', tour ' + (lv.lap + 1) : ''}) · ${lv.ends} manches de ${lv.stones} pierres · contre ${rv.name} · souffle ${lv.sway}° / ${lv.breathT} s · jauge ${lv.gaugeT} s · glace ${lv.curl ? '1/' + Math.round(1 / Math.abs(lv.curl)) + (lv.curl > 0 ? ' droite' : ' gauche') : 'droite'} · étoiles à +${lv.stars[0]} et +${lv.stars[1]}`);
  for (const pl of PLAYERS) {
    const sk = SKILLS[pl];
    if (!sk) { console.log('  joueur inconnu : ' + pl); continue; }
    const res = [], t0 = Date.now();
    for (let i = 0; i < RUNS; i++) res.push(playMatch(lv, sk, SEED * 1000 + n * 97 + i));
    const wins = res.filter((r) => r.win).length, draws = res.filter((r) => r.draw).length, s2 = res.filter((r) => r.stars >= 2).length, s3 = res.filter((r) => r.stars >= 3).length;
    const avg = (f) => res.reduce((a, r) => a + f(r), 0) / res.length;
    const mg = res.map((r) => r.margin).sort((a, b) => a - b);
    const extra = res.filter((r) => r.played > lv.ends).length;
    console.log(`  ${pl.padEnd(8)} gagne ${String(pct(wins, RUNS)).padStart(3)} %  · nul ${String(pct(draws, RUNS)).padStart(2)} %  · 2★ ${String(pct(s2, RUNS)).padStart(3)} %  · 3★ ${String(pct(s3, RUNS)).padStart(3)} %  · avance moyenne ${avg((r) => r.margin).toFixed(1).padStart(5)} (p10 ${mg[Math.floor(0.1 * mg.length)]}, médiane ${mg[Math.floor(0.5 * mg.length)]}, p90 ${mg[Math.min(mg.length - 1, Math.floor(0.9 * mg.length))]})  · points ${avg((r) => r.m.score[0]).toFixed(1)}–${avg((r) => r.m.score[1]).toFixed(1)}  · chassées ${avg((r) => r.takeouts).toFixed(1)}  · manches décisives ${pct(extra, RUNS)} %  · manches nulles ${pct(res.reduce((a, r) => a + r.ends.filter((e) => e.team < 0).length, 0), res.reduce((a, r) => a + r.ends.length, 0))} %  · durée ${mmss(avg((r) => r.seconds))}  (${((Date.now() - t0) / 1000).toFixed(1)} s de calcul)`);
    if (VERBOSE) for (const r of res.slice(0, 2)) console.log('      ' + r.ends.map((e) => (e.team < 0 ? '–' : (e.team === 0 ? 'toi +' : 'lui +') + e.pts)).join(' · ') + '  → ' + r.m.score.join('–'));
  }
}
