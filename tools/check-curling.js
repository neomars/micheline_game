#!/usr/bin/env node
/* Vérifie les règles de Curl'Breizh (js/curling/levels.js) : la piste et les cercles, le souffle, la jauge, la glisse (distance d'arrêt, courbe),
   le brossage, les chocs, les sorties, les points, les manches et les trois lieux (leurs pierres adverses, leurs objectifs, des tirs qui les atteignent).
   Pas de navigateur : le fichier ne contient que du calcul, on le charge dans un « bac à sable » Node.
   Usage :   node tools/check-curling.js            (sort avec le code 1 si un test échoue) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: { MG: {} }, console };
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'curling', 'levels.js'), 'utf8'), sandbox, { filename: 'levels.js' });
const C = sandbox.window.MG.curling;
const { Sim, Run, CFG, G, DEG, TEE, RINGS } = C;

let fails = 0, count = 0;
const ok = (cond, msg) => { count++; if (!cond) { fails++; console.log('  ÉCHEC : ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg} — obtenu ${JSON.stringify(a)}, attendu ${JSON.stringify(b)}`);
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} — obtenu ${a}, attendu ${b} ± ${tol}`);
const seeded = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const FLAT = { layout: [], curl: 0, stones: 6, target: 10, stars: [20, 30] };
const CURVED = { layout: [], curl: 1 / 90, stones: 6, target: 10, stars: [20, 30] };
/** lance une pierre et la laisse glisser (avec, si on veut, une fonction qui donne les brosseurs à chaque instant) jusqu'à l'arrêt */
function slide(lv, angle, reach, brush, dt) {
  const run = new Run(lv);
  run.throwStone(angle, reach);
  let t = 0;
  const h = dt || 1 / 60, evs = [];
  while (run.sliding && t < 60) {
    if (brush) { const b = brush(t, run.sim); run.setBrush(b[0], b[1]); }
    for (const e of run.advance(h)) evs.push(e);
    t += h;
  }
  return { run, t, evs, st: run.sim.active };
}
const snapshot = (sim) => JSON.stringify(sim.stones.map((s) => [s.id, s.team, +s.x.toFixed(6), +s.y.toFixed(6), s.out]));

/* ---------- 1. la piste et les cercles ---------- */
console.log('la piste et les cercles');
ok(G.tee === 10.5 && TEE === 10.5, 'le centre de la maison est à 10,5 m du hack');
ok(G.hog < G.tee - RINGS[3].r && G.hog > G.rel + CFG.sMin, 'la ligne de hog est devant la maison, et une portée minimale la dépasse presque');
ok(G.back >= G.tee + RINGS[3].r - 1e-9 && G.wall > G.back, 'la ligne de fond touche le bord de la maison, le mur est encore derrière');
for (let i = 1; i < RINGS.length; i++) { ok(RINGS[i].r > RINGS[i - 1].r, `le cercle ${i} est plus large que le précédent`); ok(RINGS[i].pts < RINGS[i - 1].pts, `le cercle ${i} vaut moins que le précédent`); }
eq([RINGS[0].pts, RINGS[1].pts, RINGS[2].pts, RINGS[3].pts], [10, 6, 3, 1], 'les points des cercles');
eq(C.ringAt(0, TEE), 0, 'le centre est dans le bouton');
eq(C.ringAt(RINGS[0].r, TEE), 0, 'le bord du bouton est dans le bouton');
eq(C.ringAt(RINGS[0].r + 0.001, TEE), 1, 'juste au-delà du bouton : rouge');
eq(C.ringAt(0, TEE + RINGS[2].r - 0.001), 2, 'blanc');
eq(C.ringAt(0, TEE - RINGS[3].r + 0.001), 3, 'bleu (côté lanceuse)');
eq(C.ringAt(0, TEE + RINGS[3].r + 0.001), -1, 'hors de la maison');
eq([C.ptsAt(0.1, TEE), C.ptsAt(0.5, TEE), C.ptsAt(1.0, TEE), C.ptsAt(1.5, TEE), C.ptsAt(2.0, TEE)], [10, 6, 3, 1, 0], 'points selon la distance');
ok(CFG.sMin + G.rel < G.hog + 1.5 && CFG.sMax + G.rel > G.back, 'la jauge va de « un peu courte » à « sort au fond »');
ok(G.half > RINGS[3].r + G.sr, 'toute la maison tient dans la largeur de la piste');

/* ---------- 2. le souffle ---------- */
console.log('le souffle');
for (const lv of C.places) {
  const T = lv.breathT, A = lv.sway * DEG;
  let maxv = 0, zero = 0, prev = C.swayAt(0, lv);
  for (let t = 0.001; t < T * 2; t += 0.001) {
    const v = C.swayAt(t, lv);
    maxv = Math.max(maxv, Math.abs(v));
    if ((prev < 0 && v >= 0) || (prev > 0 && v <= 0)) zero++;
    prev = v;
  }
  ok(maxv <= A * 1.11 && maxv >= A * 0.9, `${lv.name} : l'écart du souffle va jusqu'à ${(maxv / DEG).toFixed(2)}° (amplitude ${lv.sway}°)`);
  ok(zero >= 3, `${lv.name} : le souffle repasse par le calme (${zero} fois en deux souffles)`);
  near(C.lungs(0, lv), 0, 1e-9, `${lv.name} : poumons vides au début`);
  near(C.lungs(T / 2, lv), 1, 1e-9, `${lv.name} : poumons pleins à mi-souffle`);
  near(C.lungs(T, lv), 0, 1e-9, `${lv.name} : vides à nouveau après un souffle`);
  near(C.breathU(T * 3.25, lv), 0.25, 1e-9, `${lv.name} : la phase du souffle revient sur elle-même`);
  ok(C.breathU(-0.1, lv) >= 0 && C.breathU(-0.1, lv) < 1, `${lv.name} : la phase reste entre 0 et 1`);
  // à poumons vides et pleins, l'écart est presque nul (il ne reste que le léger tremblement)
  ok(Math.abs(C.swayAt(0, lv)) < A * 0.1 && Math.abs(C.swayAt(T / 2, lv)) < A * 0.1, `${lv.name} : visée calme à poumons vides et pleins`);
  ok(Math.abs(C.swayAt(T / 4, lv)) > A * 0.8, `${lv.name} : visée écartée à mi-inspiration`);
}

/* ---------- 3. la jauge d'intensité ---------- */
console.log('la jauge');
for (const lv of C.places) {
  const T = lv.gaugeT;
  near(C.gaugeAt(0, lv), 0, 1e-9, 'la jauge démarre à 0');
  near(C.gaugeAt(T / 2, lv), 1, 1e-9, 'elle monte jusqu’à 1 à mi-période');
  near(C.gaugeAt(T, lv), 0, 1e-9, 'et redescend à 0');
  near(C.gaugeAt(T * 2.25, lv), 0.5, 1e-9, 'elle est périodique');
  near(C.gaugeAt(T / 4, lv), 0.5, 1e-9, 'à vitesse constante');
  for (let t = 0; t < T * 2; t += 0.01) { const g = C.gaugeAt(t, lv); if (g < -1e-9 || g > 1 + 1e-9) { ok(false, 'la jauge sort de [0, 1] : ' + g); break; } }
}
near(C.reachOf(0), CFG.sMin, 1e-9, 'jauge 0 → portée minimale');
near(C.reachOf(1), CFG.sMax, 1e-9, 'jauge 1 → portée maximale');
for (const g of [0, 0.2, 0.5, 0.77, 1]) near(C.gaugeOf(C.reachOf(g)), g, 1e-9, 'gaugeOf inverse reachOf');

/* ---------- 4. la glisse : on s'arrête où l'on avait dit, la glace courbe comme prévu ---------- */
console.log('la glisse');
for (const s of [CFG.sMin, 6, 8, 9.6, 11, 11.5]) {
  const { st, t } = slide(FLAT, 0, s);
  near(st.x, 0, 1e-6, `droit devant, portée ${s} : reste sur la ligne centrale`);
  near(st.y, G.rel + s, 0.03, `portée ${s} m : la pierre s'arrête à la portée voulue`);
  ok(t < 12 && t > 1, `portée ${s} m : la glisse dure ${t.toFixed(1)} s`);
}
for (const s of [12.5, CFG.sMax]) eq(slide(FLAT, 0, s).st.out, 'back', `portée ${s} m : la pierre sort par le fond`);
for (const ang of [0, 4 * DEG, -6 * DEG, 8 * DEG]) {
  for (const lv of [CURVED, { layout: [], curl: -1 / 110, stones: 6, target: 10, stars: [20, 30] }]) {
    const { st } = slide(lv, ang, 9.6), p = C.pathPoint(ang, lv.curl, 9.6);
    near(st.x, p.x, 0.04, `cap ${(ang / DEG).toFixed(0)}°, courbe ${lv.curl.toFixed(4)} : x selon l'arc prévu`);
    near(st.y, p.y, 0.04, `cap ${(ang / DEG).toFixed(0)}°, courbe ${lv.curl.toFixed(4)} : y selon l'arc prévu`);
  }
}
{
  const a = C.previewPath(0.05, 1 / 100, 9, 0.5), last = a[a.length - 1], p = C.pathPoint(0.05, 1 / 100, 9);
  near(last.x, p.x, 1e-9, 'la trajectoire prévue finit à l’arc complet'); near(last.s, 9, 1e-9, 'sa longueur');
  ok(a.length >= 18, 'assez de points pour dessiner la courbe');
  const q = C.pathPoint(0.2, 0, 5);
  near(q.x, Math.sin(0.2) * 5, 1e-9, 'sans courbe : une droite'); near(q.y, G.rel + Math.cos(0.2) * 5, 1e-9, 'sans courbe : une droite (y)');
}
// la courbe vers la droite (positive) pousse la pierre à droite, l'autre à gauche
ok(slide(CURVED, 0, 9.6).st.x > 0.2, 'courbe positive : la pierre dérive vers la droite');
ok(slide({ layout: [], curl: -1 / 90, stones: 6, target: 10, stars: [20, 30] }, 0, 9.6).st.x < -0.2, 'courbe négative : vers la gauche');
// le cap : à droite pour un angle positif
ok(slide(FLAT, 8 * DEG, 9.6).st.x > 1, 'angle positif : à droite');
ok(slide(FLAT, -8 * DEG, 9.6).st.x < -1, 'angle négatif : à gauche');
// le pas de temps n'y change rien
{
  const a = slide(CURVED, 0.03, 10, (t) => [t < 2, 0], 1 / 60), b = slide(CURVED, 0.03, 10, (t) => [t < 2, 0], 1 / 30), c = slide(CURVED, 0.03, 10, (t) => [t < 2, 0], 1 / 20);
  near(a.st.x, b.st.x, 0.02, 'pas de 1/60 ou 1/30 de seconde : même arrivée (x)'); near(a.st.y, b.st.y, 0.02, '… (y)');
  near(a.st.x, c.st.x, 0.03, 'pas de 1/60 ou 1/20 de seconde : même arrivée (x)'); near(a.st.y, c.st.y, 0.03, '… (y)');
}

/* ---------- 5. le brossage ---------- */
console.log('le brossage');
{
  const none = slide(CURVED, 0, 8.8).st;
  const both = slide(CURVED, 0, 8.8, (t) => [t < 3, t < 3]);
  const left = slide(CURVED, 0, 8.8, (t) => [t < 3, 0]);
  const right = slide(CURVED, 0, 8.8, (t) => [0, t < 3]);
  ok(both.st.y > none.y + 0.6, `les deux brosseurs rallongent la glisse (+${(both.st.y - none.y).toFixed(2)} m)`);
  ok(both.st.y < none.y + 4, 'mais ne la rallongent pas indéfiniment');
  ok(left.st.x < none.x - 0.1, `le brosseur de gauche tire la pierre à gauche (${(left.st.x - none.x).toFixed(2)} m)`);
  ok(right.st.x > none.x + 0.1, `celui de droite à droite (+${(right.st.x - none.x).toFixed(2)} m)`);
  ok(left.st.y > none.y && right.st.y > none.y, 'un seul brosseur rallonge aussi un peu la glisse');
  const flatL = slide(FLAT, 0, 8.8, (t) => [t < 3, 0]).st, flatR = slide(FLAT, 0, 8.8, (t) => [0, t < 3]).st;
  near(flatL.x, -flatR.x, 0.01, 'sur une glace droite, gauche et droite sont symétriques'); near(flatL.y, flatR.y, 0.01, '… et rallongent pareil');
  ok(Math.abs(both.st.x - none.x) < Math.abs(right.st.x - none.x), 'les deux ensemble ne tirent pas de côté');
  ok(both.run.sim.stamina < 1 && both.run.sim.stamina >= 0, 'les brosseurs se fatiguent : endurance ' + both.run.sim.stamina.toFixed(2));
  // plus d'endurance, plus d'effet : brosser tout le temps ne rallonge pas plus que l'endurance ne le permet
  const always = slide(CURVED, 0, 8.8, () => [1, 1]);
  near(always.run.sim.stamina, 0, 1e-9, 'brosser tout le temps épuise les brosseurs');
  ok(always.st.y < both.st.y + 3 && always.st.y > both.st.y - 0.5, `brosser tout le temps (+${(always.st.y - none.y).toFixed(2)} m) ne rallonge guère plus que trois secondes`);
  // les brosseurs retardent l'arrêt de façon continue : plus on brosse tôt, plus on gagne de distance
  const early = slide(FLAT, 0, 8.8, (t) => [t < 1, t < 1]).st.y, late = slide(FLAT, 0, 8.8, (t) => [t > 4 && t < 5, t > 4 && t < 5]).st.y;
  ok(early > late, `brosser tôt rallonge plus que brosser tard (${(early - none.y).toFixed(2)} m contre ${(late - none.y).toFixed(2)} m)`);
  // ils ne touchent qu'à la pierre qui glisse
  const lv = { layout: [{ x: 1.0, dy: -0.3 }], curl: 0, stones: 6, target: 10, stars: [20, 30] };
  const r = slide(lv, 0, 9, () => [1, 1]);
  near(r.run.sim.stones[0].x, 1.0, 1e-9, 'une pierre immobile ne bouge pas quand on brosse à côté');
  // endurance : elle ne baisse que pendant que la pierre glisse, et jamais sous 0
  const s2 = new Sim(FLAT); s2.setBrush(1, 1); for (let i = 0; i < 600; i++) s2.advance(1 / 60);
  near(s2.stamina, 1, 1e-9, 'rien ne se fatigue sans pierre qui glisse');
  const run = new Run(FLAT); run.throwStone(0, 12); run.setBrush(1, 1); let minSt = 1;
  while (run.sliding) { run.advance(1 / 60); minSt = Math.min(minSt, run.sim.stamina); }
  ok(minSt >= 0, 'l’endurance ne passe pas sous zéro');
  // les brosseurs s'élancent et s'arrêtent progressivement
  const s3 = new Run(FLAT); s3.throwStone(0, 12); s3.setBrush(1, 1); s3.advance(0.05);
  ok(s3.sim.bl > 0 && s3.sim.bl < 1, `l’élan des brosseurs est progressif (${s3.sim.bl.toFixed(2)} après 50 ms)`);
}

/* ---------- 6. les chocs ---------- */
console.log('les chocs');
{
  // une pierre arrive de plein fouet sur une pierre arrêtée : elle lui donne presque tout son élan
  const lv = { layout: [{ x: 0, dy: -1.0 }], curl: 0, stones: 6, target: 10, stars: [20, 30] };
  const { run, evs } = slide(lv, 0, 10.5);
  const hits = evs.filter((e) => e.t === 'hit');
  ok(hits.length >= 1, 'un choc est signalé');
  const [opp, mine] = [run.sim.stones[0], run.sim.active];
  ok(opp.y > TEE - 1.0 + 0.5, `la pierre touchée avance (${(opp.y - (TEE - 1.0)).toFixed(2)} m)`);
  ok(mine.y < opp.y, 'la pierre qui frappe reste derrière elle');
  ok(Math.abs(mine.x) < 0.05 && Math.abs(opp.x) < 0.05, 'un choc de plein fouet reste sur la ligne centrale');
  // un choc décalé les écarte de côté
  const lv2 = { layout: [{ x: 0.15, dy: -1.0 }], curl: 0, stones: 6, target: 10, stars: [20, 30] };
  const r2 = slide(lv2, 0, 10.5);
  ok(r2.run.sim.stones[0].x > 0.3, 'un choc décalé envoie la pierre touchée de côté');
  ok(r2.st.x < 0, 'et la pierre qui frappe de l’autre côté');
  // jamais l'une dans l'autre : on joue des centaines de tirs sur les mises en place les plus chargées
  const rnd = seeded(7);
  let worst = 9;
  for (let i = 0; i < 300; i++) {
    const lvl = C.round(1 + (i % 6)), run3 = new Run(lvl);
    const n = 3 + (i % 4);
    for (let k = 0; k < n; k++) {
      run3.throwStone((rnd() * 2 - 1) * 9 * DEG, C.reachOf(0.3 + rnd() * 0.7));
      let guard = 0;
      while (run3.sliding && guard++ < 4000) {
        run3.advance(1 / 60);
        const ss = run3.sim.stones;
        for (let a = 0; a < ss.length; a++) for (let b = a + 1; b < ss.length; b++) {
          if (ss[a].out || ss[b].out) continue;
          const d = Math.hypot(ss[a].x - ss[b].x, ss[a].y - ss[b].y);
          if (d < worst) worst = d;
        }
      }
      ok(guard < 4000, 'chaque tir finit');
    }
  }
  ok(worst >= 2 * G.sr - 0.005, `deux pierres ne s'enfoncent jamais l'une dans l'autre (plus proche : ${worst.toFixed(3)} m pour ${(2 * G.sr).toFixed(2)} m)`);
}

/* ---------- 7. les sorties et les points ---------- */
console.log('les sorties et les points');
{
  const { st: shortS, run: shortR } = slide(FLAT, 0, 4.0);
  eq(shortS.out, 'short', 'une pierre qui s’arrête avant la ligne de hog est éliminée (trop courte)');
  eq(C.ptsAt(shortS.x, shortS.y), 0, 'elle ne vaut rien');
  eq(shortR.last.out, 'short', 'le jugement de la manche le dit aussi');
  const longS = slide(FLAT, 0, 13.6).st;
  eq(longS.out, 'back', 'trop longue : sortie au fond');
  const sideS = slide(FLAT, 14 * DEG, 12).st;
  eq(sideS.out, 'side', 'dans la bande : éliminée');
  near(Math.abs(sideS.x), G.half - G.sr, 1e-6, 'et collée à la bande');
  // une pierre adverse chassée vaut la prime, une pierre à soi ne vaut rien de plus
  const lv = { layout: [{ x: 0, dy: -0.3 }], curl: 0, stones: 6, target: 10, stars: [20, 30] };
  const hit = slide(lv, 0, CFG.sMax);
  eq(hit.run.sim.bonus, CFG.takeBonus, 'chasser une pierre adverse rapporte la prime');
  ok(hit.evs.some((e) => e.t === 'takeout'), 'l’évènement « chassée » est envoyé');
  eq(hit.run.last.takeouts, 1, 'le jugement compte une pierre chassée');
  ok(hit.run.score >= CFG.takeBonus, 'et elle compte dans le score');
  const sim = new Sim(FLAT);
  const mine = sim.add(0.3, TEE, 0);
  mine.out = 'side'; sim.bonus = 0;
  eq(sim.score(), 0, 'une pierre éliminée ne compte pas');
  mine.out = null;
  eq(sim.score(), 10, 'une pierre dans le bouton vaut 10');
  const m2 = sim.add(-0.5, TEE + 0.3, 0); ok(m2 && sim.score() === 16, 'plus une pierre dans le rouge : 16');
  sim.add(1.0, TEE, 1);
  eq(sim.score(), 16, 'une pierre adverse dans la maison ne rapporte rien');
  sim.add(1.2, TEE - 0.4, 0);
  eq(sim.score(), 19, 'plus une dans le blanc : 19');
  sim.bonus = 4;
  eq(sim.score(), 23, 'les primes de sortie s’ajoutent');
  // une pierre qui s'arrête juste avant le hog est éliminée au « settle », juste après elle reste
  const s4 = new Sim(FLAT); const a = s4.add(0, G.hog - 0.01, 0), b = s4.add(0.5, G.hog + 0.01, 0);
  s4.settle(); eq(a.out, 'short', 'juste avant la ligne : éliminée'); eq(b.out, null, 'juste après : elle reste');
  // une pierre adverse qui s'arrête trop court (poussée) vaut aussi la prime
  const s5 = new Sim(FLAT); s5.add(0, G.hog - 0.5, 1); s5.settle(); eq(s5.bonus, CFG.takeBonus, 'une pierre adverse poussée trop près est chassée, avec prime');
}

/* ---------- 8. une manche ---------- */
console.log('une manche');
{
  const lv = C.round(1), run = new Run(lv);
  eq(run.left, lv.stones, 'toutes les pierres sont à lancer');
  ok(run.throwStone(0, 9.6), 'on lance une pierre'); eq(run.left, lv.stones - 1, 'il en reste une de moins');
  eq(run.throwStone(0, 9.6), null, 'on ne lance pas une deuxième pierre pendant qu’une glisse');
  let evs = [], guard = 0;
  while (run.sliding && guard++ < 4000) evs = evs.concat(run.advance(1 / 60));
  ok(evs.some((e) => e.t === 'done'), 'l’évènement « done » est envoyé à l’arrêt'); ok(run.last && run.last.stone === run.sim.active, 'la pierre jugée est celle qu’on vient de lancer');
  ok(!run.over, 'la manche n’est pas finie');
  for (let i = 1; i < lv.stones; i++) { run.throwStone(0, 9.6); guard = 0; while (run.sliding && guard++ < 4000) run.advance(1 / 60); }
  ok(run.over, 'la manche finit après la dernière pierre'); eq(run.left, 0, 'plus rien à lancer'); eq(run.throwStone(0, 9.6), null, 'plus de lancer possible');
  eq(run.history.length, lv.stones, 'un jugement par pierre');
  ok(run.best >= run.score || run.best >= 0, 'le meilleur score est suivi');
  eq(run.won, run.score >= lv.target, 'gagnée = objectif atteint, à la fin seulement');
  // déterminisme : même lancer, même résultat
  const x1 = new Run(C.round(3)), x2 = new Run(C.round(3));
  for (const r of [x1, x2]) for (let i = 0; i < 4; i++) { r.throwStone((i - 1.5) * 2 * DEG, 9 + i); let g = 0; while (r.sliding && g++ < 4000) r.advance(1 / 60); }
  eq(snapshot(x1.sim), snapshot(x2.sim), 'deux manches identiques donnent la même glace'); eq(x1.score, x2.score, '… et le même score');
  // la copie d'une glace joue pareil que l'original
  const c1 = new Sim(C.round(2)); const st = c1.launch(0.02, 10); const c2 = c1.clone();
  for (let i = 0; i < 400; i++) { c1.advance(1 / 60); c2.advance(1 / 60); }
  eq(snapshot(c1), snapshot(c2), 'Sim.clone joue comme l’original'); ok(c2.active === c2.stones[c1.stones.indexOf(st)], 'le clone retrouve sa pierre active');
}

/* ---------- 9. les trois lieux et les tours ---------- */
console.log('les lieux et les tours');
{
  eq(C.places.map((p) => p.tier), ['bronze', 'silver', 'gold'], 'trois lieux : bronze, argent, or');
  eq(C.places.map((p) => p.round), [1, 2, 3], 'les manches 1, 2 et 3');
  eq(new Set(C.places.map((p) => p.id)).size, 3, 'des identifiants différents');
  for (let n = 1; n <= 12; n++) {
    const lv = C.round(n), idx = (n - 1) % 3, lap = Math.floor((n - 1) / 3);
    eq([lv.idx, lv.lap, lv.round, lv.tier], [idx, lap, n, C.places[idx].tier], `manche ${n} : lieu et tour`);
    ok(lv.target > 0 && lv.stars[0] > lv.target && lv.stars[1] > lv.stars[0], `manche ${n} : objectif ${lv.target}, étoiles ${lv.stars}`);
    ok(lv.stars[1] <= lv.stones * RINGS[0].pts + 10, `manche ${n} : la troisième étoile (${lv.stars[1]}) est possible`);
    ok(lv.sway > 0 && lv.breathT > 1 && lv.gaugeT > 0.8, `manche ${n} : souffle et jauge raisonnables`);
    ok(lv.stones >= 4 && lv.stones <= 10, `manche ${n} : ${lv.stones} pierres`);
    // les pierres adverses : dans la piste, dans la zone de jeu, sans se chevaucher
    const ls = lv.layout;
    for (let i = 0; i < ls.length; i++) {
      const y = TEE + ls[i].dy;
      ok(Math.abs(ls[i].x) + G.sr < G.half, `manche ${n} : pierre adverse ${i} dans la piste`);
      ok(y > G.hog + 1 && y < G.back - 0.3, `manche ${n} : pierre adverse ${i} entre le hog et le fond`);
      for (let j = i + 1; j < ls.length; j++) ok(Math.hypot(ls[i].x - ls[j].x, ls[i].dy - ls[j].dy) >= 2 * G.sr + 0.04, `manche ${n} : pierres adverses ${i} et ${j} séparées`);
    }
    if (lap > 0) ok(lv.target > C.places[idx].target && lv.layout.length >= C.places[idx].layout.length, `manche ${n} : le tour ${lap + 1} est plus dur que le premier`);
  }
  for (let i = 1; i < 3; i++) ok(C.places[i].target > C.places[i - 1].target, 'les objectifs montent d’un lieu à l’autre');
  ok(C.places[2].stones >= C.places[0].stones, 'l’Or ne donne pas moins de pierres que le Bronze');
  eq(C.round(1).layout.length, 0, 'Cancale : la glace est dégagée');
  ok(C.round(2).curl > 0 && C.round(3).curl < 0, 'Saint-Malo penche à droite, le Mont-Saint-Michel à gauche');
  // les étoiles
  const lv = C.round(1), [s2, s3] = lv.stars;
  eq([C.starsFor(lv.target - 1, lv), C.starsFor(lv.target, lv), C.starsFor(s2 - 1, lv), C.starsFor(s2, lv), C.starsFor(s3 - 1, lv), C.starsFor(s3, lv), C.starsFor(s3 + 20, lv)], [0, 1, 1, 2, 2, 3, 3], 'les étoiles selon les points');
}

/* ---------- 10. chaque lieu est jouable : un tir sans faute trouve de quoi atteindre l'objectif ---------- */
console.log('des tirs qui réussissent');
{
  // un joueur parfait (cap et portée exacts, pas de brossage), qui choisit à chaque pierre le meilleur tir parmi une grille
  const angles = [], reaches = [];
  for (let a = -9; a <= 9; a += 1) angles.push(a * DEG);
  for (let s = 7.5; s <= 12.5; s += 0.5) reaches.push(s);
  const t0 = Date.now();
  for (let n = 1; n <= 6; n++) {
    const lv = C.round(n), run = new Run(lv);
    while (!run.over) {
      let best = null;
      for (const a of angles) for (const s of reaches) {
        const c = run.sim.clone(); c.launch(a, s);
        let g = 0; while (c.moving() && g++ < 2700) c.advance(1 / 30);
        c.settle();
        const v = c.score();
        if (!best || v > best.v) best = { v, a, s };
      }
      run.throwStone(best.a, best.s);
      let g = 0; while (run.sliding && g++ < 4000) run.advance(1 / 60);
    }
    ok(run.score >= lv.target * 1.2, `manche ${n} (${lv.name}, objectif ${lv.target}) : un joueur parfait, sans brosser, fait ${run.score} points`);
    ok(run.won, `manche ${n} : un joueur parfait la gagne`);
  }
  console.log(`  (joueur parfait : ${(Date.now() - t0) / 1000} s)`);
}

/* ---------- 11. vitesse ---------- */
{
  const t0 = Date.now();
  for (let i = 0; i < 1000; i++) { const r = new Run(C.round(3)); r.throwStone((i % 11 - 5) * DEG, 7 + (i % 7)); let g = 0; while (r.sliding && g++ < 4000) r.advance(1 / 60); }
  const ms = Date.now() - t0;
  ok(ms < 20000, `1000 lancers calculés en ${ms} ms`);
  console.log(`  (1000 lancers sur la glace la plus chargée : ${ms} ms)`);
}

console.log(`\n${count} contrôles, ${fails} échec${fails > 1 ? 's' : ''}`);
process.exit(fails ? 1 : 0);
