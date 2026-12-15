#!/usr/bin/env node
/* Vérifie les règles de Curl'Breizh (js/curling/levels.js) et son adversaire (js/curling/ai.js) : la piste et les cercles, le décompte, le souffle, la jauge, la glisse (distance d'arrêt, courbe),
   le brossage, les chocs, les sorties, les manches, le marteau, les manches décisives, les trois lieux et leurs rivaux, puis le choix des tirs de l'adversaire,
   ses erreurs, ses brosseurs et des parties entières jouées par des ordinateurs. Pas de navigateur : les deux fichiers ne contiennent que du calcul, on les charge dans un « bac à sable » Node.
   Usage :   node tools/check-curling.js            (sort avec le code 1 si un test échoue) */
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
const { Sim, Match, CFG, G, DEG, TEE, RINGS } = C;

let fails = 0, count = 0;
const ok = (cond, msg) => { count++; if (!cond) { fails++; console.log('  ÉCHEC : ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg} — obtenu ${JSON.stringify(a)}, attendu ${JSON.stringify(b)}`);
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg} — obtenu ${a}, attendu ${b} ± ${tol}`);
const seeded = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const FLAT = { curl: 0, ends: 3, stones: 3 };
const CURVED = { curl: 1 / 90, ends: 3, stones: 3 };
const HOLLOW = { curl: -1 / 110, ends: 3, stones: 3 };
/** lance une pierre sur une glace (éventuellement chargée par prep) et la laisse glisser, avec, si on veut, une fonction qui donne les brosseurs à chaque instant, jusqu'à l'arrêt */
function slide(lv, angle, reach, brush, dt, prep, team) {
  const sim = new Sim(lv);
  if (prep) prep(sim);
  const st = sim.launch(angle, reach, team || 0);
  let t = 0;
  const h = dt || 1 / 60, evs = [];
  while (sim.moving() && t < 60) {
    if (brush) { const b = brush(t, sim); sim.setBrush(b[0], b[1]); }
    for (const e of sim.advance(h)) evs.push(e);
    t += h;
  }
  for (const e of sim.settle()) evs.push(e);
  return { sim, t, evs, st };
}
const snapshot = (sim) => JSON.stringify(sim.stones.map((s) => [s.id, s.team, +s.x.toFixed(6), +s.y.toFixed(6), s.out]));
/** joue une pierre d'une partie (cap, portée), avec des brosseurs facultatifs, jusqu'au jugement */
function play(m, angle, reach, brush) {
  m.throwStone(angle, reach);
  let t = 0, evs = [];
  while (m.sliding && t < 60) {
    if (brush) { const b = brush(t, m.sim); m.setBrush(b[0], b[1]); }
    evs = evs.concat(m.advance(1 / 60)); t += 1 / 60;
  }
  return evs;
}
/** finit la manche d'une partie en posant des pierres à la main : setup = [[x, dy (par rapport au bouton), équipe], …] ; renvoie le décompte */
function endWith(m, setup) {
  for (const [x, dy, team] of setup) m.sim.add(x, TEE + dy, team);
  m.thrown = m.order.length; m.sliding = false;
  return m.closeEnd();
}

/* ---------- 1. la piste, les cercles et le décompte ---------- */
console.log('la piste et les cercles');
ok(G.tee === 10.5 && TEE === 10.5, 'le centre de la maison est à 10,5 m du hack');
ok(G.hog < G.tee - RINGS[3].r && G.hog > G.rel + CFG.sMin, 'la ligne de hog est devant la maison, et une portée minimale la dépasse presque');
ok(G.back >= G.tee + RINGS[3].r - 1e-9 && G.wall > G.back, 'la ligne de fond touche le bord de la maison, le mur est encore derrière');
for (let i = 1; i < RINGS.length; i++) ok(RINGS[i].r > RINGS[i - 1].r, `le cercle ${i} est plus large que le précédent`);
eq(C.ringAt(0, TEE), 0, 'le centre est dans le bouton');
eq(C.ringAt(RINGS[0].r, TEE), 0, 'le bord du bouton est dans le bouton');
eq(C.ringAt(RINGS[0].r + 0.001, TEE), 1, 'juste au-delà du bouton : rouge');
eq(C.ringAt(0, TEE + RINGS[2].r - 0.001), 2, 'blanc');
eq(C.ringAt(0, TEE - RINGS[3].r + 0.001), 3, 'bleu (côté lanceuse)');
eq(C.ringAt(0, TEE + RINGS[3].r + 0.001), -1, 'hors de la maison');
ok(CFG.sMin + G.rel < G.hog + 1.5 && CFG.sMax + G.rel > G.back, 'la jauge va de « un peu courte » à « sort au fond »');
ok(G.half > RINGS[3].r + G.sr, 'toute la maison tient dans la largeur de la piste');
{
  const st = (x, dy, team, out) => ({ id: 0, x, y: TEE + dy, team, out: out || null });
  const r = RINGS[3].r + G.sr;
  ok(C.inHouse(st(0, 0, 0)) && C.inHouse(st(r - 0.01, 0, 1)), 'une pierre dans la maison compte');
  ok(C.inHouse(st(r - 0.001, 0, 0)), 'une pierre qui touche le grand cercle compte, comme au vrai curling');
  ok(!C.inHouse(st(r + 0.01, 0, 0)), 'une pierre tout contre la maison mais qui ne la touche pas ne compte pas');
  ok(!C.inHouse(st(0, 0, 0, 'side')) && !C.inHouse(st(0, 0, 0, 'short')), 'une pierre sortie ne compte pas');
  // le décompte : seule l'équipe de la pierre la plus proche marque, une fois par pierre plus proche que la meilleure de l'autre
  const S = (list) => list.map(([x, dy, team, out], i) => Object.assign(st(x, dy, team, out), { id: i + 1 }));
  eq(C.endScore([]), { team: -1, pts: 0, ids: [] }, 'maison vide : personne ne marque');
  eq(C.endScore(S([[3.0, 0, 0], [0, -3, 1]])), { team: -1, pts: 0, ids: [] }, 'aucune pierre dans la maison : personne ne marque');
  eq(C.endScore(S([[0.5, 0, 1]])), { team: 1, pts: 1, ids: [1] }, 'une seule pierre dans la maison : un point pour elle');
  eq(C.endScore(S([[0.3, 0, 0], [0.5, 0, 1]])), { team: 0, pts: 1, ids: [1] }, 'la plus proche marque un point : l’autre ne compte pas');
  eq(C.endScore(S([[0.3, 0, 0], [0.4, 0, 0], [0.5, 0, 1]])), { team: 0, pts: 2, ids: [1, 2] }, 'deux pierres plus proches que la meilleure de l’autre : deux points');
  eq(C.endScore(S([[0.3, 0, 0], [0.9, 0, 1], [0.4, 0, 0], [1.2, 0, 0]])), { team: 0, pts: 2, ids: [1, 3] }, 'une pierre derrière la meilleure de l’adversaire ne marque pas, même s’il y en a d’autres derrière elle');
  eq(C.endScore(S([[0.2, 0, 1], [0.3, 0, 0], [0.4, 0, 0], [0.5, 0, 0], [1.0, 0, 1]])), { team: 1, pts: 1, ids: [1] }, 'la pierre la plus proche décide : trois pierres derrière elle ne marquent pas');
  eq(C.endScore(S([[0.3, 0, 0, 'back'], [0.5, 0, 1]])), { team: 1, pts: 1, ids: [2] }, 'une pierre sortie ne gêne personne');
  eq(C.endScore(S([[0.0, -1.0, 0], [0.0, 0.5, 1]])), { team: 1, pts: 1, ids: [2] }, 'la distance se mesure depuis le centre du bouton, devant comme derrière');
  eq(C.endScore(S([[1.95, 0, 0]])).team, 0, 'à 1,95 m (rayon de la maison + rayon d’une pierre) une pierre compte');
  eq(C.endScore(S([[2.05, 0, 0]])).team, -1, 'à 2,05 m elle ne compte plus');
}

/* ---------- 2. le souffle ---------- */
console.log('le souffle');
for (const lv of C.places) {
  const T = lv.breathT, A0 = lv.sway * DEG;
  let maxv = 0, zero = 0, prev = C.swayAt(0, lv);
  for (let t = 0.001; t < T * 2; t += 0.001) {
    const v = C.swayAt(t, lv);
    maxv = Math.max(maxv, Math.abs(v));
    if ((prev < 0 && v >= 0) || (prev > 0 && v <= 0)) zero++;
    prev = v;
  }
  ok(maxv <= A0 * 1.11 && maxv >= A0 * 0.9, `${lv.name} : l'écart du souffle va jusqu'à ${(maxv / DEG).toFixed(2)}° (amplitude ${lv.sway}°)`);
  ok(zero >= 3, `${lv.name} : le souffle repasse par le calme (${zero} fois en deux souffles)`);
  near(C.lungs(0, lv), 0, 1e-9, `${lv.name} : poumons vides au début`);
  near(C.lungs(T / 2, lv), 1, 1e-9, `${lv.name} : poumons pleins à mi-souffle`);
  near(C.lungs(T, lv), 0, 1e-9, `${lv.name} : vides à nouveau après un souffle`);
  near(C.breathU(T * 3.25, lv), 0.25, 1e-9, `${lv.name} : la phase du souffle revient sur elle-même`);
  ok(C.breathU(-0.1, lv) >= 0 && C.breathU(-0.1, lv) < 1, `${lv.name} : la phase reste entre 0 et 1`);
  ok(Math.abs(C.swayAt(0, lv)) < A0 * 0.1 && Math.abs(C.swayAt(T / 2, lv)) < A0 * 0.1, `${lv.name} : visée calme à poumons vides et pleins`);
  ok(Math.abs(C.swayAt(T / 4, lv)) > A0 * 0.8, `${lv.name} : visée écartée à mi-inspiration`);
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
  for (const lv of [CURVED, HOLLOW]) {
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
ok(slide(CURVED, 0, 9.6).st.x > 0.2, 'courbe positive : la pierre dérive vers la droite');
ok(slide({ curl: -1 / 90, ends: 3, stones: 3 }, 0, 9.6).st.x < -0.2, 'courbe négative : vers la gauche');
ok(slide(FLAT, 8 * DEG, 9.6).st.x > 1, 'angle positif : à droite');
ok(slide(FLAT, -8 * DEG, 9.6).st.x < -1, 'angle négatif : à gauche');
{
  const a = slide(CURVED, 0.03, 10, (t) => [t < 2, 0], 1 / 60), b = slide(CURVED, 0.03, 10, (t) => [t < 2, 0], 1 / 30), c = slide(CURVED, 0.03, 10, (t) => [t < 2, 0], 1 / 20);
  near(a.st.x, b.st.x, 0.02, 'pas de 1/60 ou 1/30 de seconde : même arrivée (x)'); near(a.st.y, b.st.y, 0.02, '… (y)');
  near(a.st.x, c.st.x, 0.03, 'pas de 1/60 ou 1/20 de seconde : même arrivée (x)'); near(a.st.y, c.st.y, 0.03, '… (y)');
}
{
  // la physique un peu plus grossière des essais de l'adversaire (pas de 1/60) arrive au même endroit que la vraie (pas de 1/120)
  const real = slide(CURVED, 0.02, 9.7), fast = new Sim(CURVED); fast.h = 1 / 60; const st = fast.launch(0.02, 9.7, 0);
  while (fast.moving()) fast.advance(1 / 30);
  near(st.x, real.st.x, 0.04, 'la physique grossière des essais arrive au même endroit (x)'); near(st.y, real.st.y, 0.04, '… (y)');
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
  ok(both.sim.stamina < 1 && both.sim.stamina >= 0, 'les brosseurs se fatiguent : endurance ' + both.sim.stamina.toFixed(2));
  const always = slide(CURVED, 0, 8.8, () => [1, 1]);
  near(always.sim.stamina, 0, 1e-9, 'brosser tout le temps épuise les brosseurs');
  ok(always.st.y < both.st.y + 3 && always.st.y > both.st.y - 0.5, `brosser tout le temps (+${(always.st.y - none.y).toFixed(2)} m) ne rallonge guère plus que trois secondes`);
  const early = slide(FLAT, 0, 8.8, (t) => [t < 1, t < 1]).st.y, late = slide(FLAT, 0, 8.8, (t) => [t > 4 && t < 5, t > 4 && t < 5]).st.y;
  ok(early > late, `brosser tôt rallonge plus que brosser tard (${(early - none.y).toFixed(2)} m contre ${(late - none.y).toFixed(2)} m)`);
  // ils ne touchent qu'à la pierre qui glisse
  const r = slide(FLAT, 0, 9, () => [1, 1], null, (sim) => sim.add(1.0, TEE - 0.3, 1));
  near(r.sim.stones[0].x, 1.0, 1e-9, 'une pierre immobile ne bouge pas quand on brosse à côté');
  const s2 = new Sim(FLAT); s2.setBrush(1, 1); for (let i = 0; i < 600; i++) s2.advance(1 / 60);
  near(s2.stamina, 1, 1e-9, 'rien ne se fatigue sans pierre qui glisse');
  const s3 = new Sim(FLAT); s3.launch(0, 12, 0); s3.setBrush(1, 1); let minSt = 1;
  while (s3.moving()) { s3.advance(1 / 60); minSt = Math.min(minSt, s3.stamina); }
  ok(minSt >= 0, 'l’endurance ne passe pas sous zéro');
  const s4 = new Sim(FLAT); s4.launch(0, 12, 0); s4.setBrush(1, 1); s4.advance(0.05);
  ok(s4.bl > 0 && s4.bl < 1, `l’élan des brosseurs est progressif (${s4.bl.toFixed(2)} après 50 ms)`);
  // aucune équipe n'est avantagée : les mêmes ordres donnent la même glisse
  const t1 = slide(CURVED, 0, 8.8, (t) => [t < 3, 0], null, null, 1).st;
  near(t1.x, left.st.x, 1e-9, 'les deux équipes glissent et brossent pareil (x)'); near(t1.y, left.st.y, 1e-9, '… (y)');
}

/* ---------- 6. les chocs ---------- */
console.log('les chocs');
{
  const { sim, evs } = slide(FLAT, 0, 10.5, null, null, (s) => s.add(0, TEE - 1.0, 1));
  ok(evs.filter((e) => e.t === 'hit').length >= 1, 'un choc est signalé');
  const opp = sim.stones[0], mine = sim.active;
  ok(opp.y > TEE - 1.0 + 0.5, `la pierre touchée avance (${(opp.y - (TEE - 1.0)).toFixed(2)} m)`);
  ok(mine.y < opp.y, 'la pierre qui frappe reste derrière elle');
  ok(Math.abs(mine.x) < 0.05 && Math.abs(opp.x) < 0.05, 'un choc de plein fouet reste sur la ligne centrale');
  const r2 = slide(FLAT, 0, 10.5, null, null, (s) => s.add(0.15, TEE - 1.0, 1));
  ok(r2.sim.stones[0].x > 0.3, 'un choc décalé envoie la pierre touchée de côté');
  ok(r2.st.x < 0, 'et la pierre qui frappe de l’autre côté');
  // jamais l'une dans l'autre : des centaines de tirs, des deux équipes, sur toutes les glaces
  const rnd = seeded(7);
  let worst = 9;
  for (let i = 0; i < 80; i++) {
    const lvl = C.round(1 + (i % 6)), m = new Match(lvl, i % 2);
    while (m.next >= 0) {
      m.throwStone((rnd() * 2 - 1) * 9 * DEG, C.reachOf(0.3 + rnd() * 0.7));
      let guard = 0;
      while (m.sliding && guard++ < 4000) {
        m.advance(1 / 60);
        const ss = m.sim.stones;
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

/* ---------- 7. les sorties ---------- */
console.log('les sorties');
{
  eq(slide(FLAT, 0, 4.0).st.out, 'short', 'une pierre qui s’arrête avant la ligne de hog est éliminée (trop courte)');
  eq(slide(FLAT, 0, 13.6).st.out, 'back', 'trop longue : sortie au fond');
  const sideS = slide(FLAT, 14 * DEG, 12).st;
  eq(sideS.out, 'side', 'dans la bande : éliminée');
  near(Math.abs(sideS.x), G.half - G.sr, 1e-6, 'et collée à la bande');
  // chasser une pierre : évènement « takeout »
  const hit = slide(FLAT, 0, CFG.sMax, null, null, (s) => s.add(0, TEE - 0.3, 1));
  const tk = hit.evs.filter((e) => e.t === 'takeout');
  eq(tk.length, 1, 'une pierre chassée de la glace est signalée une fois'); eq(tk[0] && tk[0].stone.team, 1, 'c’est celle de l’adversaire');
  ok(!tk.some((e) => e.stone === hit.sim.active), 'la pierre qu’on lance et qui sort n’est pas « chassée »');
  const sim = new Sim(FLAT);
  const a = sim.add(0, G.hog - 0.01, 0), b = sim.add(0.5, G.hog + 0.01, 0);
  sim.active = a; sim.settle(); eq(a.out, 'short', 'juste avant la ligne : éliminée'); eq(b.out, null, 'juste après : elle reste');
  // une pierre qui s'arrête trop court mais qui en a touché une autre n'est pas retirée
  const blocked = slide(FLAT, 0, 3.6, null, null, (s) => s.add(0, 4.5, 1));
  ok(blocked.st.hits > 0 && !blocked.st.out, 'une pierre trop courte qui a touché une autre reste sur la glace');
  // seule la pierre qu'on vient de lancer est retirée : pas celles des tirs d'avant
  const s5 = new Sim(FLAT); const old = s5.add(0, G.hog - 0.5, 1); s5.active = s5.add(0.4, G.hog + 1, 0); s5.settle();
  eq(old.out, null, 'une pierre adverse restée trop près (poussée) n’est pas retirée après coup');
}

/* ---------- 8. une partie : les manches, le marteau, le décompte ---------- */
console.log('une partie');
{
  const lv = { curl: 0, ends: 2, stones: 3 };
  let m = new Match(lv, 0);
  eq(m.order, [1, 0, 1, 0, 1, 0], 'le marteau (équipe 0) lance en dernier : l’adversaire commence');
  eq([m.next, m.left, m.leftOf(0), m.leftOf(1), m.end, m.extra, m.over], [1, 6, 3, 3, 1, false, false], 'au départ');
  eq(new Match(lv, 1).order, [0, 1, 0, 1, 0, 1], 'si l’adversaire a le marteau, c’est la lanceuse qui commence');
  ok(m.throwStone(0, 9.6), 'on lance une pierre'); eq([m.left, m.next, m.leftOf(1), m.sliding], [5, 0, 2, true], 'il en reste une de moins, c’est à l’autre équipe');
  eq(m.throwStone(0, 9.6), null, 'on ne lance pas une deuxième pierre pendant qu’une glisse');
  eq(m.sim.active.team, 1, 'la pierre lancée est celle de l’équipe qui commence');
  let evs = [], guard = 0;
  while (m.sliding && guard++ < 4000) evs = evs.concat(m.advance(1 / 60));
  ok(evs.some((e) => e.t === 'done'), 'l’évènement « done » est envoyé à l’arrêt'); ok(m.last && m.last.stone === m.sim.active, 'la pierre jugée est celle qu’on vient de lancer');
  eq([m.last.team, m.last.ring, m.last.house, !!m.last.out, m.last.n], [1, 0, true, false, 1], 'verdict : au bouton, dans la maison');
  eq([m.last.lead.team, m.last.lead.pts], [1, 1], 'et elle mène la manche d’un point');
  ok(!m.endDone, 'la manche n’est pas finie');
  // une pierre qui en chasse une autre : les prises sont comptées dans le bon camp
  play(m, 0, CFG.sMax);                                                         // l'équipe 0 frappe de plein fouet la pierre au bouton
  eq([m.last.team, m.last.takes.opp, m.last.takes.own], [0, 1, 0], 'chasser une pierre adverse : une prise adverse');
  eq(m.sim.stones.find((s) => s.team === 1).out, 'back', 'la pierre chassée est sortie par le fond');
  eq([m.last.lead.team, m.last.lead.pts], [0, 1], 'la lanceuse reprend la tête (sa pierre reste près du bouton)');
  const own = new Match(lv, 1); own.sim.add(0, TEE, 0);
  play(own, 0, CFG.sMax);
  eq([own.last.team, own.last.takes.own, own.last.takes.opp], [0, 1, 0], 'chasser sa propre pierre : une prise « à soi »');
  // la fin de la manche : on ne peut plus lancer, le décompte donne les points au meilleur, le marteau change de main
  for (let i = m.thrown; i < m.order.length; i++) play(m, 0, 4.0);               // toutes trop courtes : retirées
  ok(m.endDone && m.next === -1 && m.left === 0, 'la manche est finie après la dernière pierre'); eq(m.throwStone(0, 9.6), null, 'plus de lancer possible');
  eq(m.history.length, 6, 'un jugement par pierre');
  const r = m.closeEnd();
  eq([r.end, r.team, r.pts], [1, 0, 1], 'décompte : la pierre de la lanceuse est la plus proche, un point');
  eq([m.score, m.card, m.hammer, m.over], [[1, 0], [[1], [0]], 1, false], 'le score, la carte et le marteau (celui qui marque le perd)');
  m.nextEnd();
  eq([m.end, m.order, m.thrown, m.left, m.next], [2, [0, 1, 0, 1, 0, 1], 0, 6, 0], 'manche suivante : l’autre équipe a le marteau, la glace est vide');
  eq(m.sim.stones.length, 0, 'la glace est vidée');
  // une manche nulle ne change ni le score ni le marteau
  const rb = endWith(m, [[3.0, 0, 0], [0, -3, 1]]);
  eq([rb.team, rb.pts, m.hammer, m.score], [-1, 0, 1, [1, 0]], 'manche nulle : le marteau reste où il est');
  eq([m.over, m.winner], [true, 0], 'la partie finit après la dernière manche : la lanceuse gagne 1 à 0');
  eq(m.card, [[1, 0], [0, 0]], 'la carte contient une ligne par équipe, une case par manche');
  eq(m.margin, 1, 'l’avance de la lanceuse');
  // l'adversaire gagne
  m = new Match(lv, 0);
  endWith(m, [[0.2, 0, 1], [0.4, 0, 1], [0.5, 0, 0]]); eq([m.score, m.hammer], [[0, 2], 0], 'l’adversaire marque deux points ; la lanceuse garde le marteau');
  m.nextEnd(); endWith(m, [[0.1, 0, 1]]);
  eq([m.score, m.over, m.winner, m.margin, m.hammer], [[0, 3], true, 1, -3, 0], 'l’adversaire gagne 3 à 0');
  m.nextEnd(); eq(m.end, 2, 'une fois la partie finie, nextEnd ne fait plus rien');
  // égalité : manches décisives, puis nul
  m = new Match(lv, 0);
  endWith(m, [[0.2, 0, 0]]); m.nextEnd(); endWith(m, [[0.2, 0, 1]]);
  eq([m.score, m.over, m.extra], [[1, 1], false, false], 'à égalité après la dernière manche, la partie continue');
  m.nextEnd(); eq([m.end, m.extra], [3, true], 'manche décisive');
  endWith(m, []); eq([m.over, m.winner], [false, -1], 'manche décisive nulle : on rejoue');
  m.nextEnd(); eq([m.end, m.extra], [4, true], 'deuxième manche décisive');
  endWith(m, []); eq([m.over, m.winner], [true, -1], 'après deux manches décisives sans point : match nul');
  m = new Match(lv, 0); endWith(m, []); m.nextEnd(); endWith(m, []); m.nextEnd(); endWith(m, [[0.3, 0, 1]]);
  eq([m.over, m.winner, m.score], [true, 1, [0, 1]], 'une manche décisive qui rapporte un point décide');
  const mx = new Match({ curl: 0, ends: 1, stones: 2, maxExtra: 0 }, 0); endWith(mx, []);
  eq([mx.over, mx.winner], [true, -1], 'sans manche décisive possible : nul');
  // déterminisme : même lancer, même résultat
  const x1 = new Match(C.round(3), 0), x2 = new Match(C.round(3), 0);
  for (const r2 of [x1, x2]) for (let i = 0; i < 4; i++) play(r2, (i - 1.5) * 2 * DEG, 9 + i);
  eq(snapshot(x1.sim), snapshot(x2.sim), 'deux parties identiques donnent la même glace'); eq(x1.standing(), x2.standing(), '… et le même décompte');
  eq(x1.standing(), C.endScore(x1.sim.stones), 'standing() donne le décompte de la glace telle qu’elle est');
  // la copie d'une glace joue pareil que l'original
  const c1 = new Sim(C.round(2)); const st = c1.launch(0.02, 10, 1); const c2 = c1.clone();
  for (let i = 0; i < 400; i++) { c1.advance(1 / 60); c2.advance(1 / 60); }
  eq(snapshot(c1), snapshot(c2), 'Sim.clone joue comme l’original'); ok(c2.active === c2.stones[c1.stones.indexOf(st)], 'le clone retrouve sa pierre active');
  ok(c1.clone().stones[0] !== c1.stones[0], 'le clone ne partage pas les pierres de l’original');
}

/* ---------- 9. les trois lieux, leurs rivaux et les tours ---------- */
console.log('les lieux, les rivaux et les tours');
{
  eq(C.places.map((p) => p.tier), ['bronze', 'silver', 'gold'], 'trois lieux : bronze, argent, or');
  eq(C.places.map((p) => p.round), [1, 2, 3], 'les parties 1, 2 et 3');
  eq(new Set(C.places.map((p) => p.id)).size, 3, 'des identifiants différents');
  eq(C.places.map((p) => p.rival.id), ['yannig', 'surcouf', 'merlin'], 'un rival par lieu, de plus en plus fort');
  for (const id of Object.keys(C.RIVALS)) { const rv = C.RIVALS[id]; ok(rv.name && rv.title && rv.id === id, `le rival ${id} a un nom et un titre`); }
  // l'échelle des niveaux : tous les réglages changent ensemble, dans le bon sens, sans saut
  const S = C.skillOf;
  const lo = S(0), hi = S(1);
  ok(lo.aimSd > hi.aimSd && lo.reachSd > hi.reachSd && lo.blunder > hi.blunder && lo.mistake > hi.mistake && lo.topK > hi.topK, 'au niveau 0 il se trompe beaucoup plus qu’au niveau 1');
  ok(lo.hits < hi.hits && lo.brush < hi.brush && lo.robust < hi.robust, 'au niveau 1 il chasse, brosse et calcule mieux');
  eq([lo.brush, lo.robust], [0, 1], 'au niveau 0 ses brosseurs ne brossent pas et il ne tient pas compte de ses erreurs');
  ok(hi.robust >= 3 && hi.hits === 1 && hi.aimSd < 1 && hi.blunder < 0.05, 'au niveau 1 il calcule finement et ne rate presque rien');
  eq([JSON.stringify(S(-3)), JSON.stringify(S(7))], [JSON.stringify(lo), JSON.stringify(hi)], 'les niveaux hors de 0 … 1 sont ramenés aux bouts de l’échelle');
  let prev = S(0), steps = 0;
  for (let g = 0.02; g <= 1.0001; g += 0.02) {
    const k = S(g);
    ok(k.aimSd <= prev.aimSd && k.reachSd <= prev.reachSd && k.blunder <= prev.blunder && k.mistake <= prev.mistake && k.topK <= prev.topK && k.hits >= prev.hits && k.brush >= prev.brush && k.robust >= prev.robust, `niveau ${g.toFixed(2)} : jamais moins bon que le précédent`);
    ok(k.aimSd >= prev.aimSd * 0.8 && k.reachSd >= prev.reachSd * 0.8 && prev.blunder - k.blunder < 0.05, `niveau ${g.toFixed(2)} : pas de saut brusque de précision`);
    prev = k; steps++;
  }
  // les rivaux de chaque partie : une montée régulière d'une partie à la suivante
  const grades = [];
  for (let n = 1; n <= 9; n++) grades.push(C.round(n).rival.grade);
  ok(grades.slice(0, 6).every((g, i) => i === 0 || g > grades[i - 1]), `le niveau du rival monte à chaque partie des deux premiers tours (${grades.slice(0, 6).join(' · ')})`);
  ok(grades.every((g) => g >= 0 && g <= 1) && grades[0] === 0, 'il commence tout en bas de l’échelle et ne dépasse jamais le niveau 1');
  ok(grades.slice(6).every((g, i) => g > grades[i + 3]), 'au troisième tour, chaque rival est encore un cran plus fort qu’au deuxième');
  ok(C.round(1).rival.skill.brush === 0 && C.round(1).rival.skill.blunder >= 0.3, 'Yannig débute : il ne brosse pas et rate un tir sur trois ou plus');
  ok(C.round(3).rival.skill.aimSd > 2 * C.round(6).rival.skill.aimSd, 'Merlin ne devient précis qu’au deuxième tour');
  for (let n = 2; n <= 6; n++) { const a = C.round(n - 1).rival.skill, b = C.round(n).rival.skill; ok(b.aimSd < a.aimSd && b.reachSd < a.reachSd, `partie ${n} : l’adversaire est plus précis qu’à la partie ${n - 1}`); }
  // l'échauffement : il se trompe plus en début de partie, et il est à son niveau à la dernière manche et aux manches décisives
  {
    const lv = C.round(3), sk = lv.rival.skill, w = C.CFG.warm;
    ok(w > 0 && w <= 1.5, `l’échauffement vaut ${w}`);
    const at = [1, 2, 3, 4, 5, 6].map((e) => C.skillAt(lv, e));
    ok(at.every((k, i) => i === 0 || k.aimSd <= at[i - 1].aimSd && k.reachSd <= at[i - 1].reachSd && k.blunder <= at[i - 1].blunder && k.mistake <= at[i - 1].mistake), 'ses erreurs diminuent de manche en manche');
    near(at[0].aimSd, sk.aimSd * (1 + w), 1e-9, 'à la première manche son erreur de cap est (1 + échauffement) fois plus grande');
    eq([at[lv.ends - 1], at[lv.ends], at[lv.ends + 1]], [sk, sk, sk], 'à la dernière manche et aux manches décisives il est à son niveau');
    eq([at[0].brush, at[0].topK, at[0].robust, at[0].hits], [sk.brush, sk.topK, sk.robust, sk.hits], 'l’échauffement ne change que ses erreurs');
    ok(at[0].blunder <= 0.5 && at[0].mistake <= 0.9, 'ses ratés restent bornés');
    const before = JSON.stringify(sk); C.skillAt(lv, 1); eq(JSON.stringify(sk), before, 'skillAt ne modifie pas le niveau d’origine');
    const one = Object.assign({}, lv, { ends: 1 }); eq(C.skillAt(one, 1), sk, 'avec une seule manche, pas d’échauffement');
  }
  const merlinBefore = JSON.stringify(C.RIVALS.merlin);
  for (let n = 1; n <= 12; n++) {
    const lv = C.round(n), idx = (n - 1) % 3, lap = Math.floor((n - 1) / 3);
    eq([lv.idx, lv.lap, lv.round, lv.tier], [idx, lap, n, C.places[idx].tier], `partie ${n} : lieu et tour`);
    ok(lv.stars[0] >= 1 && lv.stars[1] > lv.stars[0], `partie ${n} : étoiles à ${lv.stars[0]} et ${lv.stars[1]} points d'avance`);
    ok(lv.ends >= 3 && lv.ends <= 5 && lv.stones >= 3 && lv.stones <= 5, `partie ${n} : ${lv.ends} manches de ${lv.stones} pierres par équipe`);
    ok(lv.sway > 0 && lv.breathT > 1 && lv.gaugeT > 0.8, `partie ${n} : souffle et jauge raisonnables`);
    ok(lv.rival && lv.rival.skill && lv.rival.id === C.places[idx].rival.id && lv.rival.name === C.places[idx].rival.name, `partie ${n} : le même rival`);
    if (lap > 0) {
      const b = C.places[idx];
      ok(lv.sway > b.sway && lv.gaugeT < b.gaugeT && lv.rival.grade > b.grade && lv.rival.skill.brush >= C.skillOf(b.grade).brush, `partie ${n} : le tour ${lap + 1} est plus dur que le premier`);
    }
  }
  eq(JSON.stringify(C.RIVALS.merlin), merlinBefore, 'les rivaux d’origine ne sont pas modifiés par les parties');
  for (let i = 1; i < 3; i++) ok(C.places[i].sway > C.places[i - 1].sway && C.places[i].gaugeT < C.places[i - 1].gaugeT, 'le souffle s’agite et la jauge s’accélère d’un lieu à l’autre');
  ok(C.places[2].ends >= C.places[0].ends && C.places[2].stones >= C.places[0].stones, 'l’Or ne donne pas moins de manches ni de pierres que le Bronze');
  ok(C.round(2).curl > 0 && C.round(3).curl < 0 && C.round(1).curl === 0, 'Cancale est droit, Saint-Malo penche à droite, le Mont-Saint-Michel à gauche');
  // les étoiles
  const lv = C.round(1), [s2, s3] = lv.stars;
  eq([C.starsFor(-3, lv), C.starsFor(0, lv), C.starsFor(1, lv), C.starsFor(s2 - 1, lv), C.starsFor(s2, lv), C.starsFor(s3 - 1, lv), C.starsFor(s3, lv), C.starsFor(s3 + 5, lv)], [0, 0, 1, 1, 2, 2, 3, 3], 'les étoiles selon l’avance');
}

/* ---------- 10. l'adversaire : les tirs, le choix, les erreurs, les brosseurs ---------- */
console.log('l’adversaire');
{
  // viser un point : l'arc de cercle passe bien par là
  for (const kap of [0, 1 / 130, -1 / 110, 1 / 60]) for (const [x, dy] of [[0, 0], [0.9, -0.5], [-1.2, 1.1], [0.4, -3.3], [1.5, 0.2]]) {
    const d = A.solveDraw(x, TEE + dy, kap);
    ok(d, `solveDraw (${x}, ${dy}) courbe ${kap.toFixed(4)} : une solution`);
    if (!d) continue;
    const p = C.pathPoint(d.a, kap, d.s);
    near(p.x, x, 1e-6, `solveDraw (${x}, ${dy}) courbe ${kap.toFixed(4)} : passe par x`); near(p.y, TEE + dy, 1e-6, '… et par y');
  }
  eq(A.solveDraw(0, TEE, 1 / 3), null, 'un point hors de portée de la courbe : pas de solution');
  const E = new Sim(FLAT);
  const sk = C.round(2).rival.skill;
  // la valeur d'une glace
  eq(A.valueOf(E, 1), 0, 'une glace vide ne vaut rien');
  const V = new Sim(FLAT); V.add(0.2, TEE, 1); V.add(0.9, TEE, 0);
  ok(A.valueOf(V, 1) > 0 && A.valueOf(V, 0) < 0, 'une pierre plus proche du bouton vaut pour son équipe et contre l’autre');
  near(A.valueOf(V, 0) + A.valueOf(V, 1), 0, 1e-9, 'ce qui vaut pour une équipe coûte autant à l’autre');
  const V1 = new Sim(FLAT); V1.add(0.2, TEE, 1); const V2 = new Sim(FLAT); V2.add(0.2, TEE, 1); V2.add(0.4, TEE, 1);
  ok(A.valueOf(V2, 1) > A.valueOf(V1, 1), 'une deuxième pierre dans la maison, c’est un point de plus');
  const V3 = new Sim(FLAT); V3.add(0.3, TEE, 1); const V4 = new Sim(FLAT); V4.add(1.2, TEE, 1);
  ok(A.valueOf(V3, 1) > A.valueOf(V4, 1), 'plus près du bouton, ça vaut plus');
  // les essais ne touchent pas à la glace d'origine
  const before = snapshot(V), tr = A.trial(V, 0.01, 9.5, 0);
  eq(snapshot(V), before, 'un essai ne change pas la vraie glace'); ok(!tr.moving() && tr.stones.length === 3, 'l’essai est fini : toutes les pierres sont arrêtées, la nouvelle est posée');
  // les tirs envisagés
  let list = A.candidates(E, FLAT, 1, sk, seeded(11));
  ok(list.length >= 20, `sur la glace vide, ${list.length} tirs envisagés`);
  ok(list.some((c) => c.kind === 'draw' && c.x === 0 && c.y === TEE), 'dont un tir au bouton');
  ok(list.some((c) => c.kind === 'guard'), 'et des gardes devant la maison');
  ok(!list.some((c) => c.kind === 'hit'), 'mais pas de chasse : rien à chasser');
  ok(list.every((c) => Math.abs(c.a) <= CFG.aimMax + 1e-9 && c.s >= CFG.sMin - 1e-9 && c.s <= CFG.sMax + 1e-9), 'tous réalisables : cap et portée dans les limites des jauges');
  for (const lvl of [FLAT, CURVED, HOLLOW]) for (const c of A.candidates(new Sim(lvl), lvl, 0, sk, seeded(2)).filter((q) => q.kind !== 'hit')) {
    const p = C.pathPoint(c.a, lvl.curl, c.s);
    if (!(Math.abs(p.x - c.x) < 1e-6 && Math.abs(p.y - c.y) < 1e-6)) { ok(false, `un tir ${c.kind} qui ne passe pas par son but sur la glace ${lvl.curl}`); break; }
  }
  const H = new Sim(FLAT); H.add(0.3, TEE - 0.2, 0); H.add(-0.8, TEE + 0.5, 0);
  list = A.candidates(H, FLAT, 1, Object.assign({}, sk, { hits: 1 }), seeded(3));
  eq(list.filter((c) => c.kind === 'hit').length, 2 * 3 * 2, 'deux pierres adverses à chasser : 3 décalages × 2 vitesses chacune');
  ok(list.filter((c) => c.kind === 'hit').every((c) => c.s > A.solveDraw(c.x, c.y, 0).s), 'un tir de chasse est plus long que le simple placement : il arrive vite');
  ok(!A.candidates(H, FLAT, 1, Object.assign({}, sk, { hits: 0 }), seeded(3)).some((c) => c.kind === 'hit'), 'hits = 0 : jamais de chasse');
  ok(!A.candidates(H, FLAT, 0, Object.assign({}, sk, { hits: 1 }), seeded(3)).some((c) => c.kind === 'hit'), 'on ne chasse pas ses propres pierres');
  // réfléchir : déterministe, par petits morceaux, et au moins aussi bien que le tir au bouton
  const P = new Sim(CURVED); P.add(0.1, TEE + 0.1, 0); P.add(-0.6, TEE - 0.3, 0);
  const sk1 = Object.assign({}, sk, { mistake: 0, robust: 1, hits: 1 });
  const p1 = A.choose(P, CURVED, 1, sk1, seeded(5)), p2 = A.choose(P, CURVED, 1, sk1, seeded(5));
  eq(p1, p2, 'même glace, même hasard : même tir choisi');
  const th = new A.Thinker(P, CURVED, 1, sk1, seeded(5));
  ok(!th.step(0), 'step(0) ne finit pas tout d’un coup'); let calls = 1; while (!th.step(0) && calls < 5000) calls++;
  ok(th.done && calls > 5, `la réflexion se fait en ${calls} petits morceaux`); eq(th.plan, p1, 'par morceaux ou d’un trait : le même tir');
  const dd = A.solveDraw(0, TEE, CURVED.curl), direct = A.valueOf(A.trial(P, dd.a, dd.s, 1), 1);
  ok(p1.v >= direct - 1e-9, `le tir choisi (${p1.v.toFixed(2)}) vaut au moins le tir au bouton (${direct.toFixed(2)})`);
  const p3 = A.choose(P, CURVED, 1, Object.assign({}, sk, { mistake: 0, robust: 5, hits: 1 }), seeded(5));
  ok(p3 && Number.isFinite(p3.a) && Number.isFinite(p3.s) && p3.kind, 'un adversaire soigneux (robust 5) choisit aussi un tir complet');
  // un adversaire brouillon se trompe parfois de tir : il ne choisit pas toujours le même
  const spots = new Set();
  for (let i = 0; i < 40; i++) { const q = A.choose(P, CURVED, 1, Object.assign({}, sk, { mistake: 1, topK: 4, robust: 1 }), seeded(100 + i)); spots.add(q.x.toFixed(2) + ',' + q.y.toFixed(2)); }
  ok(spots.size >= 3, `un adversaire qui hésite entre quatre tirs en essaie plusieurs (${spots.size} différents)`);
  // deux pierres adverses au bouton : son meilleur tir améliore nettement sa situation
  const B = new Sim(FLAT); B.add(0, TEE, 0); B.add(0.1, TEE + 0.7, 0);
  const pb = A.choose(B, FLAT, 1, sk1, seeded(9)), after = A.trial(B, pb.a, pb.s, 1);
  ok(A.valueOf(after, 1) > A.valueOf(B, 1) + 1, `face à deux pierres adverses au bouton, son tir améliore sa situation (${A.valueOf(B, 1).toFixed(1)} → ${A.valueOf(after, 1).toFixed(1)})`);

  // les erreurs : centrées, de la taille de son niveau, bornées aux limites des jauges
  const plan = { a: 0.02, s: 9, x: 0, y: TEE, kind: 'draw' }, N = 4000, r2 = seeded(21);
  const samples = [];
  for (let i = 0; i < N; i++) samples.push(A.execute(plan, { aimSd: 1, reachSd: 0.5, blunder: 0 }, r2));
  const ma = samples.reduce((q, e) => q + e.a - plan.a, 0) / N, ms = samples.reduce((q, e) => q + e.s - plan.s, 0) / N;
  const va = samples.reduce((q, e) => q + (e.a - plan.a - ma) ** 2, 0) / N, vs = samples.reduce((q, e) => q + (e.s - plan.s - ms) ** 2, 0) / N;
  near(ma / DEG, 0, 0.08, 'l’erreur de cap est centrée'); near(ms, 0, 0.05, 'l’erreur de portée est centrée');
  near(Math.sqrt(va) / DEG, 1, 0.08, 'l’écart-type du cap vaut aimSd'); near(Math.sqrt(vs), 0.5, 0.04, 'l’écart-type de la portée vaut reachSd');
  ok(samples.every((e) => Math.abs(e.g - C.gaugeOf(e.s)) < 1e-9), 'g est la position de jauge qui donne cette portée');
  const e0 = A.execute(plan, { aimSd: 0, reachSd: 0, blunder: 0 }, seeded(1));
  near(e0.a, plan.a, 1e-12, 'sans erreur : le cap voulu'); near(e0.s, plan.s, 1e-12, 'sans erreur : la portée voulue');
  let big = 0; const r3 = seeded(5);
  for (let i = 0; i < 500; i++) { const e = A.execute(plan, { aimSd: 0, reachSd: 0, blunder: 1 }, r3); if (Math.abs(e.s - plan.s) >= 1.2 - 1e-9) big++; }
  eq(big, 500, 'blunder = 1 : chaque tir rate d’au moins 1,2 m en portée');
  const wild = { a: 0.2, s: 13.5, x: 0, y: TEE, kind: 'draw' }, r4 = seeded(8);
  ok(Array.from({ length: 500 }, () => A.execute(wild, { aimSd: 9, reachSd: 3, blunder: 0.5 }, r4)).every((e) => Math.abs(e.a) <= CFG.aimMax * 1.5 + 1e-12 && e.s >= CFG.sMin && e.s <= CFG.sMax && e.g >= 0 && e.g <= 1), 'le cap, la portée et la jauge restent dans les limites');

  // les brosseurs : meilleurs, ils regardent plus souvent, réagissent plus vite, brossent moins longtemps à chaque ordre
  const levels = [0, 0.2, 0.55, 0.9, 1], pr = levels.map(A.brushParams);
  ok(!pr[0].on && pr[1].on && pr[4].on, 'à 0 les brosseurs ne brossent pas, au-delà de 0,05 ils brossent');
  for (let i = 2; i < pr.length; i++) ok(pr[i].dec < pr[i - 1].dec && pr[i].delay < pr[i - 1].delay && pr[i].gain < pr[i - 1].gain, `les brosseurs de qualité ${levels[i]} sont plus attentifs que ceux de ${levels[i - 1]}`);
  ok(pr[4].dec > 0.08 && pr[4].delay > 0.05, 'même les meilleurs ne sont pas instantanés');
  // une pierre trop courte : de bons brosseurs la rallongent vers le bouton, des brosseurs endormis la laissent
  const goal = { x: 0, y: TEE, kind: 'draw' };
  const swept = (lvl, angle, reach, b, seed) => {
    const mm = new Match(lvl, 1); mm.throwStone(angle, reach);                    // l'équipe 0 lance (l'équipe 1 a le marteau) ; le but est le bouton
    const sw = new A.Sweeper(goal, 0, A.brushParams(b), seeded(seed));
    let t = 0, both = 0;
    while (mm.sliding && t < 60) { const k = sw.update(mm.sim, 1 / 60); mm.setBrush(k.l, k.r); mm.advance(1 / 60); t += 1 / 60; if (k.l && k.r) both++; }
    return { y: mm.sim.active.y, x: mm.sim.active.x, both, stamina: mm.sim.stamina };
  };
  const calm = swept(FLAT, 0, 8.3, 0, 1), good = swept(FLAT, 0, 8.3, 1, 1), mid = swept(FLAT, 0, 8.3, 0.55, 1);
  ok(calm.both === 0 && Math.abs(calm.y - (G.rel + 8.3)) < 0.03, 'des brosseurs qui n’y pensent pas ne brossent pas');
  ok(good.y > calm.y + 0.5, `de bons brosseurs rallongent une pierre trop courte (+${(good.y - calm.y).toFixed(2)} m)`);
  ok(Math.abs(good.y - TEE) < Math.abs(calm.y - TEE), 'et la rapprochent du bouton');
  ok(good.both > 20 && good.stamina < 1, 'ils brossent des deux côtés et se fatiguent');
  ok(mid.y >= calm.y - 0.02, 'des brosseurs moyens ne la raccourcissent pas');
  ok(swept(FLAT, 0, 11.8, 1, 4).y <= swept(FLAT, 0, 11.8, 0, 4).y + 0.05, 'une pierre déjà trop longue : les brosseurs ne la rallongent pas');
  const sd1 = swept(CURVED, -0.045, 9.4, 1, 6), sd0 = swept(CURVED, -0.045, 9.4, 0, 6);
  ok(Math.hypot(sd1.x, sd1.y - TEE) <= Math.hypot(sd0.x, sd0.y - TEE) + 0.05, 'sur une glace qui penche, de bons brosseurs ne l’éloignent pas du bouton');
}

/* ---------- 11. des parties entières entre ordinateurs ---------- */
console.log('des parties entières');
{
  /** une partie jouée jusqu'au bout par deux ordinateurs (comme le fait le moteur du jeu, mais sans le temps) ; renvoie le Match */
  const playAI = (lv, sk0, sk1, seed, hammer) => {
    const rng = seeded(seed), m = new Match(lv, hammer == null ? 0 : hammer), sks = [sk0, sk1];
    const expect = [];
    let guard = 0;
    while (!m.over && guard++ < 20) {
      while (m.next >= 0) {
        const team = m.next, sk = sks[team];
        expect.push(team);
        const plan = A.choose(m.sim, lv, team, sk, rng), ex = A.execute(plan, sk, rng);
        m.throwStone(ex.a, ex.s);
        const sw = new A.Sweeper(plan, team, A.brushParams(sk.brush), rng);
        let t = 0;
        while (m.sliding && t < 60) { const k = sw.update(m.sim, 1 / 60); m.setBrush(k.l, k.r); m.advance(1 / 60); t += 1 / 60; }
        if (!m.last || m.last.team !== team) { ok(false, 'le jugement est celui de la pierre lancée'); break; }
      }
      m.closeEnd();
      if (!m.over) m.nextEnd();
    }
    m.expect = expect;
    return m;
  };
  const t0 = Date.now();
  let yan = 0, mer = 0, draws = 0;
  const N = 6, RS = { yannig: C.skillOf(0), merlin: C.skillOf(0.9) };         // un débutant contre un maître
  for (let i = 0; i < N; i++) {
    const lv = C.round(1 + (i % 3)), a = (i % 2 === 0 ? 'merlin' : 'yannig'), b = (i % 2 === 0 ? 'yannig' : 'merlin');
    const m = playAI(lv, RS[a], RS[b], 40 + i, i % 2);
    ok(m.over, `partie ${i + 1} : elle se termine`);
    ok(m.end >= lv.ends && m.end <= lv.ends + 2, `partie ${i + 1} : ${m.end} manches (de ${lv.ends} à ${lv.ends + 2})`);
    eq([m.card[0].length, m.card[1].length], [m.end, m.end], `partie ${i + 1} : une case par manche et par équipe`);
    eq(m.score, [m.card[0].reduce((x, y) => x + y, 0), m.card[1].reduce((x, y) => x + y, 0)], `partie ${i + 1} : le score est la somme de la carte`);
    ok(m.card[0].every((v, e) => v === 0 || m.card[1][e] === 0), `partie ${i + 1} : jamais de points pour les deux équipes dans la même manche`);
    ok(m.winner === -1 ? m.score[0] === m.score[1] : (m.score[m.winner] > m.score[1 - m.winner]), `partie ${i + 1} : le vainqueur a plus de points`);
    eq(m.expect.length, m.end * lv.stones * 2, `partie ${i + 1} : ${lv.stones} pierres par équipe et par manche`);
    eq(m.expect.filter((t) => t === 0).length, m.expect.filter((t) => t === 1).length, `partie ${i + 1} : autant de pierres pour chaque équipe`);
    ok(m.sim.stones.every((s) => s.out || !s.moving), `partie ${i + 1} : plus aucune pierre en jeu ne bouge à la fin`);
    const w = m.winner < 0 ? '' : (m.winner === 0 ? a : b);
    if (w === 'merlin') mer++; else if (w === 'yannig') yan++; else draws++;
  }
  ok(mer >= 4, `Merlin bat Yannig dans la plupart des parties (${mer} sur ${N}, ${yan} pour Yannig, ${draws} nulles)`);
  // la même partie, jouée deux fois avec le même hasard, donne le même résultat
  const a1 = playAI(C.round(2), C.skillOf(0.3), C.skillOf(0.9), 77), a2 = playAI(C.round(2), C.skillOf(0.3), C.skillOf(0.9), 77);
  eq([a1.card, a1.score], [a2.card, a2.score], 'deux ordinateurs rejouent exactement la même partie avec le même hasard');
  console.log(`  (${N + 2} parties entières : ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
}

/* ---------- 12. vitesse ---------- */
console.log('la vitesse');
{
  let t0 = Date.now();
  for (let i = 0; i < 1000; i++) { const mm = new Match(C.round(3), i % 2); mm.throwStone((i % 11 - 5) * DEG, 7 + (i % 7)); let g = 0; while (mm.sliding && g++ < 4000) mm.advance(1 / 60); }
  const ms = Date.now() - t0;
  ok(ms < 20000, `1000 lancers calculés en ${ms} ms`);
  console.log(`  (1000 lancers : ${ms} ms)`);
  // le temps de réflexion de l'adversaire sur une glace bien remplie : il faut que ce soit court (le jeu le découpe en morceaux de quelques ms)
  const lv = C.round(3), rng = seeded(3), m = new Match(lv, 0);
  for (let i = 0; i < 8; i++) { m.throwStone((rng() * 2 - 1) * 6 * DEG, C.reachOf(0.45 + rng() * 0.3)); let g = 0; while (m.sliding && g++ < 4000) m.advance(1 / 60); }
  const per = [];
  for (const [id, g] of [['yannig', 0], ['surcouf', 0.5], ['merlin', 1]]) {
    t0 = Date.now(); let n = 0;
    for (; n < 6; n++) A.choose(m.sim, lv, 1, C.skillOf(g), seeded(n));
    const ms1 = (Date.now() - t0) / n; per.push(ms1);
    ok(ms1 < 400, `${id} réfléchit en ${ms1.toFixed(0)} ms sur une glace de 8 pierres`);
  }
  console.log(`  (réflexion de l'adversaire, glace de 8 pierres : Yannig ${per[0].toFixed(0)} ms · Surcouf ${per[1].toFixed(0)} ms · Merlin ${per[2].toFixed(0)} ms)`);
}

console.log(`\n${count} contrôles, ${fails} échec${fails > 1 ? 's' : ''}`);
process.exit(fails ? 1 : 0);
