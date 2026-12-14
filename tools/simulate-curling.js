#!/usr/bin/env node
/* Robot de test pour régler Curl'Breizh (js/curling/levels.js : les objectifs, le souffle, la jauge, la courbe de la glace, les pierres adverses)
   sans jouer cent manches à la main. Les règles sont du calcul pur : on les joue ici dans Node, sans navigateur, à toute vitesse.
   Trois « joueurs », qui font exactement ce que fait un humain (viser, attendre que le souffle passe par le calme, arrêter la jauge, brosser) mais avec leur propre précision :
     · l'expert (ce qu'on peut faire de mieux) : il choisit le meilleur tir parmi une centaine, en tenant compte de ses propres erreurs ; il arrête le souffle et la jauge à 30 ms près ;
       il brosse en regardant où la pierre va s'arrêter (il réagit en 0,15 s) et vise un peu court pour avoir de quoi rallonger ;
     · le joueur moyen : il vise le meilleur endroit sans se soucier de ses erreurs, se trompe de tir une fois sur quatre, arrête le souffle et la jauge à 75 ms près et brosse lentement, quand il voit la pierre trop loin du but (il y pense six fois sur dix) ;
     · le débutant : il vise le bouton, tape OK à 150 ms près (un coup sur quatre au hasard, sans attendre le calme du souffle) et ne brosse pas.
   Les 30 ms / 75 ms / 150 ms sont l'écart-type de la date à laquelle le joueur tape OK, par rapport à celle qu'il visait : ce sont des hypothèses, non mesurées sur une vraie télécommande.

   Usage :   node tools/simulate-curling.js                           (les six premières manches, pour les trois joueurs)
             RUNS=60 ROUNDS=1,2,3 node tools/simulate-curling.js
             PLAYERS=expert node tools/simulate-curling.js             (un seul joueur : expert, moyen, debutant)
             LV='{"1":{"target":16},"2":{"sway":4,"gaugeT":1.6}}' node tools/simulate-curling.js      (essayer d'autres réglages pour une manche, sans toucher au fichier)
             CFG='{"cost":0.2}' node tools/simulate-curling.js         (essayer d'autres réglages de la glace et des brosseurs)
             SK='{"expert":{"bias":0,"brush":null}}' node tools/simulate-curling.js      (essayer un autre joueur : ici un expert qui ne brosse pas)
   Variables : RUNS (manches jouées par joueur et par lieu), ROUNDS, PLAYERS, SEED, LV, CFG, SK, VERBOSE=1 (les cercles de chaque pierre des trois premières manches), VERBOSE_SHOTS=1 (avec VERBOSE : le détail de chaque tir). */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: { MG: {} }, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'curling', 'levels.js'), 'utf8'), sandbox, { filename: 'levels.js' });
const C = sandbox.window.MG.curling;
const { Run, CFG, G, DEG, TEE } = C;

const RUNS = +process.env.RUNS || 30;
const ROUNDS = (process.env.ROUNDS || '1,2,3,4,5,6').split(',').map(Number);
const PLAYERS = (process.env.PLAYERS || 'expert,moyen,debutant').split(',');
const SEED = +process.env.SEED || 1;
const VERBOSE = process.env.VERBOSE === '1';
const OVER = process.env.LV ? JSON.parse(process.env.LV) : {};
if (process.env.CFG) Object.assign(CFG, JSON.parse(process.env.CFG));
const seeded = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = (rng) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
const lvOf = (n) => Object.assign({}, C.round(n), OVER[n] || null);

/* ---------- les trois joueurs ----------
   sd : écart-type (s) de la date de chaque appui sur OK ; aimSd : précision (degrés) avec laquelle il règle sa visée ;
   randomPress : part des tirs où il tape OK sans attendre le calme du souffle ; bias : de combien (m) il vise court pour pouvoir rallonger en brossant ;
   brushUse : part des tirs où il pense à brosser (1 par défaut) ;
   brush : null (il ne brosse pas) ou { dec : toutes les combien de secondes il regarde la pierre, delay : son temps de réaction, hold : combien de temps il tient la flèche, thresh : l'écart (m) à partir duquel il se met à brosser } */
const SKILLS = {
  expert: { sd: 0.030, aimSd: 0.10, randomPress: 0, planner: 'robust', bias: 0.35, brush: { dec: 0.12, delay: 0.15, hold: 0.3, thresh: 0.12 } },
  moyen: { sd: 0.075, aimSd: 0.35, randomPress: 0.03, planner: 'nominal', mistake: 0.25, brushUse: 0.6, brush: { dec: 0.40, delay: 0.35, hold: 0.5, thresh: 0.45 } },
  debutant: { sd: 0.150, aimSd: 0.80, randomPress: 0.25, planner: 'tee', brush: null },
};

if (process.env.SK) { const o = JSON.parse(process.env.SK); for (const k of Object.keys(o)) SKILLS[k] = Object.assign({}, SKILLS[k], o[k]); }      // SK='{"expert":{"bias":0,"brush":null}}' : essayer d'autres joueurs

/* ---------- le tir : géométrie de l'arc ---------- */
/** le cap et la portée pour que la pierre, sans brossage, passe par le point (px, py) : l'arc est un morceau de cercle */
function solveDraw(px, py, kappa) {
  const dx = px, dy = py - G.rel, L = Math.hypot(dx, dy), phi = Math.atan2(dx, dy);
  if (Math.abs(kappa) < 1e-7) return { a: phi, s: L };
  const arg = kappa * L / 2;
  if (Math.abs(arg) >= 1) return null;
  const s = 2 * Math.asin(arg) / kappa;
  return { a: phi - kappa * s / 2, s };
}
/** ce que vaudrait la manche si la pierre partait avec ce cap et cette portée (sans brossage) */
function trial(sim, a, s) {
  const c = sim.clone();
  c.launch(a, s);
  let n = 0;
  while (c.moving() && n++ < 2700) c.advance(1 / 30);
  c.settle();
  return c.score();
}

/* ---------- le choix du tir ---------- */
function candidates(sim, lv) {
  const out = [], kap = lv.curl || 0;
  const push = (x, y, kind, sFixed) => {
    const d = solveDraw(x, y, kap);
    if (!d) return;
    const s = sFixed != null ? Math.max(d.s, sFixed) : d.s;
    if (Math.abs(d.a) > CFG.aimMax || s < CFG.sMin || s > CFG.sMax) return;
    out.push({ x, y, a: d.a, s, kind });
  };
  push(0, TEE, 'draw');
  for (const r of [0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75]) {
    const n = Math.max(6, Math.round(r * 12));
    for (let i = 0; i < n; i++) { const th = (i / n) * 2 * Math.PI; push(r * Math.sin(th), TEE + r * Math.cos(th), 'draw'); }
  }
  for (const st of sim.stones) {
    if (st.out || st.team !== 1) continue;
    for (const off of [-0.3, -0.15, 0, 0.15, 0.3]) {
      const d = solveDraw(st.x + off, st.y, kap);
      if (!d) continue;
      for (const extra of [0.5, 1.5, 9]) push(st.x + off, st.y, 'hit', Math.min(CFG.sMax, d.s + extra));
    }
  }
  return out;
}
const UNIT = [[0, 0], [1.1, 0.4], [-0.9, 1.0], [0.5, -1.2], [-1.2, -0.5], [0.3, 0.9], [-0.4, -0.2], [1.0, -1.0]];
function planShot(sim, lv, sk, rng) {
  if (sk.planner === 'tee') {
    // le débutant : le bouton, à vue d'œil
    const d = solveDraw(gauss(rng) * 0.2, TEE + gauss(rng) * 0.3, lv.curl || 0);
    return { x: 0, y: TEE, a: Math.max(-CFG.aimMax, Math.min(CFG.aimMax, d.a)), s: Math.max(CFG.sMin, Math.min(CFG.sMax, d.s)), kind: 'draw' };
  }
  const list = candidates(sim, lv);
  for (const c of list) c.v = trial(sim, c.a, c.s);
  list.sort((p, q) => q.v - p.v);
  if (sk.planner === 'nominal') {
    // le joueur moyen : le meilleur tir, ou l'un des trois meilleurs une fois sur quatre
    const top = list.slice(0, 3);
    const pick = rng() < sk.mistake ? top[Math.floor(rng() * top.length)] : top[0];
    const err = gauss(rng) * 0.08;
    return Object.assign({}, pick, { a: pick.a + err * 0.2 });
  }
  // l'expert : parmi les dix meilleurs, celui qui vaut le plus quand on se trompe un peu
  const sigA = lv.sway * DEG * 2 * Math.PI / lv.breathT * sk.sd + sk.aimSd * DEG;
  const sigS = (CFG.sMax - CFG.sMin) * (2 / lv.gaugeT) * sk.sd * 0.55;
  let best = null;
  for (const c of list.slice(0, 10)) {
    let sum = 0;
    for (const [za, zs] of UNIT) sum += trial(sim, c.a + za * sigA, c.s + zs * sigS);
    c.mean = sum / UNIT.length;
    if (!best || c.mean > best.mean) best = c;
  }
  const out = Object.assign({}, best);
  if (out.kind === 'draw') out.s = Math.max(CFG.sMin, out.s - sk.bias);
  return out;
}

/* ---------- le brossage ----------
   Toutes les `dec` secondes le joueur regarde où la pierre va s'arrêter selon qu'il brosse à gauche, à droite, des deux côtés ou pas du tout (il « simule » dans sa tête :
   ici, sur une copie de la glace), et il donne l'ordre qui rapproche le plus la pierre de son but ; l'ordre ne part qu'après son temps de réaction (`delay`). */
const ACTS = [{ l: 0, r: 0 }, { l: 1, r: 0 }, { l: 0, r: 1 }, { l: 1, r: 1 }];
/** les flèches tenues à l'instant tt : le dernier ordre donné qui est en cours */
function keysAt(sched, tt) {
  let l = 0, r = 0;
  for (const p of sched) if (tt >= p.at && tt < p.until) { l = p.l; r = p.r; }
  return { l, r };
}
/** où la pierre finit (et ce que vaut la manche) si, à partir de now, les ordres déjà donnés puis `act` pendant `hold` s'appliquent, et plus rien ensuite */
function predictStop(sim, sched, now, act, sk) {
  const c = sim.clone(), b = sk.brush, h = 1 / 30;
  let t = 0;
  while (t < b.delay && c.moving()) { const k = keysAt(sched, now + t); c.setBrush(k.l, k.r); c.advance(h); t += h; }
  c.setBrush(act.l, act.r);
  t = 0;
  while (t < b.hold && c.moving()) { c.advance(h); t += h; }
  c.setBrush(0, 0);
  let n = 0;
  while (c.moving() && n++ < 2700) c.advance(h);
  const st = c.active;
  c.settle();
  return { x: st.x, y: st.y, out: !!st.out, score: c.score() };
}
function chooseBrush(sim, sched, now, plan, sk) {
  const miss = (p) => (p.out ? 6 : Math.hypot(p.x - plan.x, p.y - plan.y));
  const cost = (p, a) => -p.score + 1.2 * miss(p) + 0.05 * (a.l + a.r);
  const base = predictStop(sim, sched, now, ACTS[0], sk);
  if (miss(base) < sk.brush.thresh) return ACTS[0];
  let best = ACTS[0], bestCost = cost(base, ACTS[0]);
  for (let i = 1; i < 4; i++) {
    const a = ACTS[i], p = predictStop(sim, sched, now, a, sk), cc = cost(p, a);
    if (cc < bestCost) { bestCost = cc; best = a; }
  }
  return best;
}

/* ---------- un tir, du début à l'arrêt de la pierre ---------- */
const swayZero = (lv, t0) => {
  // la prochaine fois que la visée repasse par zéro (le calme du souffle) à partir de t0
  let prev = C.swayAt(t0, lv);
  for (let t = t0 + 0.002; t < t0 + lv.breathT * 1.2; t += 0.002) {
    const v = C.swayAt(t, lv);
    if ((prev <= 0 && v > 0) || (prev >= 0 && v < 0)) return t;
    prev = v;
  }
  return t0;
};
function throwOne(run, lv, sk, rng, clock) {
  const sim = run.sim;
  const plan = planShot(sim, lv, sk, rng);
  // viser : régler le cap (à peu près 8°/s), puis attendre le calme du souffle
  const aimed = plan.a + gauss(rng) * sk.aimSd * DEG;
  const tAim = clock.bt + 0.35 + Math.abs(aimed - clock.aim) / (8 * DEG);
  let tLock;
  if (rng() < sk.randomPress) tLock = tAim + rng() * lv.breathT;
  else tLock = swayZero(lv, tAim) + gauss(rng) * sk.sd;
  const locked = Math.max(-CFG.aimMax * 1.5, Math.min(CFG.aimMax * 1.5, aimed + C.swayAt(tLock, lv)));
  clock.aim = aimed;
  // la jauge : on l'arrête là où elle vaut ce qu'on veut (la première fois qu'elle y passe en montant)
  const gStar = Math.max(0.02, Math.min(0.98, C.gaugeOf(plan.s)));
  let tg = Math.max(0.16, gStar * lv.gaugeT / 2) + gauss(rng) * sk.sd;
  if (rng() < sk.randomPress) tg = 0.16 + rng() * lv.gaugeT;
  tg = Math.max(0.16, tg);
  const g = C.gaugeAt(tg, lv), reach = C.reachOf(g);
  run.throwStone(locked, reach);
  let t = 0;
  const dt = 1 / 60, b = sk.brush;
  const brushes = b && rng() < (sk.brushUse == null ? 1 : sk.brushUse);                         // un joueur moyen oublie parfois qu'il peut brosser
  let nextDec = brushes ? b.dec * (0.6 + 0.8 * rng()) : Infinity;
  const sched = [];
  while (run.sliding && t < 60) {
    if (t >= nextDec) {
      const st = sim.active;
      if (plan.kind === 'draw' && st && !st.out && st.moving) {
        const act = chooseBrush(sim, sched, t, plan, sk);
        sched.push({ at: t + b.delay, until: t + b.delay + b.hold, l: act.l, r: act.r });
        if (sched.length > 12) sched.shift();
      }
      nextDec += b.dec;
    }
    const k = keysAt(sched, t);
    run.setBrush(k.l, k.r);
    run.advance(dt); t += dt;
  }
  const lastT = (tLock - clock.bt) + tg + CFG.lunge + t + 1.1;       // viser + jauge + élan + glisse + le temps de lire le verdict
  clock.bt += lastT;
  return { plan, locked, reach, slide: t, last: run.last };
}

function playManche(lv, sk, seed) {
  const rng = seeded(seed);
  const run = new Run(lv);
  const clock = { bt: 1.9 + rng() * 3, aim: 0 };
  const t0 = clock.bt;
  const shots = [];
  let guard = 0;
  while (!run.over && guard++ < 40) shots.push(throwOne(run, lv, sk, rng, clock));
  const inHouse = run.sim.stones.filter((s) => s.team === 0 && !s.out && C.ringAt(s.x, s.y) >= 0).length;
  return { score: run.score, win: run.won, stars: run.won ? C.starsFor(run.score, lv) : 0, inHouse, takeouts: Math.round(run.sim.bonus / CFG.takeBonus), seconds: clock.bt - t0 + 1.9, shots };
}

/* ---------- le rapport ---------- */
const pct = (n, d) => (d ? Math.round(100 * n / d) : 0);
const q = (arr, p) => { const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
console.log(`Curl'Breizh — ${RUNS} manches par joueur et par lieu (SEED ${SEED})`);
for (const n of ROUNDS) {
  const lv = lvOf(n);
  console.log(`\nManche ${n} · ${lv.name} (${lv.place}${lv.lap ? ', tour ' + (lv.lap + 1) : ''}) · objectif ${lv.target} · ${lv.stones} pierres · souffle ${lv.sway}° / ${lv.breathT} s · jauge ${lv.gaugeT} s · courbe ${lv.curl ? '1/' + Math.round(1 / Math.abs(lv.curl)) + (lv.curl > 0 ? ' droite' : ' gauche') : 'aucune'} · ${lv.layout.length} pierre${lv.layout.length > 1 ? 's' : ''} adverse${lv.layout.length > 1 ? 's' : ''}`);
  for (const pl of PLAYERS) {
    const sk = SKILLS[pl];
    if (!sk) { console.log('  joueur inconnu : ' + pl); continue; }
    const res = [], t0 = Date.now();
    for (let i = 0; i < RUNS; i++) res.push(playManche(lv, sk, SEED * 1000 + n * 97 + i));
    const sc = res.map((r) => r.score);
    const wins = res.filter((r) => r.win).length, s2 = res.filter((r) => r.stars >= 2).length, s3 = res.filter((r) => r.stars >= 3).length;
    const avg = sc.reduce((a, b) => a + b, 0) / sc.length;
    const secs = res.reduce((a, r) => a + r.seconds, 0) / res.length;
    const th = res.reduce((a, r) => a + r.takeouts, 0) / res.length, ih = res.reduce((a, r) => a + r.inHouse, 0) / res.length;
    console.log(`  ${pl.padEnd(8)} gagne ${String(pct(wins, RUNS)).padStart(3)} %  · 2★ ${String(pct(s2, RUNS)).padStart(3)} %  · 3★ ${String(pct(s3, RUNS)).padStart(3)} %  · points ${avg.toFixed(1).padStart(5)} (p10 ${q(sc, 0.1)}, médiane ${q(sc, 0.5)}, p90 ${q(sc, 0.9)})  · dans la maison ${ih.toFixed(1)}  · chassées ${th.toFixed(1)}  · durée ${mmss(secs)}  (${((Date.now() - t0) / 1000).toFixed(1)} s de calcul)`);
    if (VERBOSE) for (const r of res.slice(0, 3)) {
      console.log('      ' + r.shots.map((s) => `${s.last.out ? '✕' + s.last.out : s.last.ring >= 0 ? ['B', 'R', 'W', 'U'][s.last.ring] : '-'}`).join(' ') + '  → ' + r.score);
      if (process.env.VERBOSE_SHOTS) for (const s of r.shots) console.log(`         ${s.plan.kind.padEnd(5)} visé (${s.plan.x.toFixed(2)}, ${(s.plan.y - TEE).toFixed(2)}) cap ${(s.plan.a / DEG).toFixed(1)}° portée ${s.plan.s.toFixed(2)} → vraie (${s.last.stone.x.toFixed(2)}, ${(s.last.stone.y - TEE).toFixed(2)}) ${s.last.out ? 'sortie ' + s.last.out : 'cercle ' + s.last.ring} score ${s.last.score} · cap ${(s.locked / DEG).toFixed(2)}° portée ${s.reach.toFixed(2)}`);
    }
  }
}
