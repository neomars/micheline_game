#!/usr/bin/env node
/* Vérifie les règles de Fusion'Breizh (js/fusion/levels.js) : glissement, fusions, score, annulation, fin de partie.
   Pas de navigateur : le fichier ne contient que du calcul, on le charge dans un « bac à sable » Node.
   Usage :   node tools/check-fusion.js            (sort avec le code 1 si un test échoue) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: { MG: {} }, console };
vm.createContext(sandbox);
// les textes (js/core/i18n.js + js/lang/fr) se chargent avant les règles : levels.js en lit les noms et les descriptions
for (const f of ['core/i18n.js', 'lang/fr/common.js', 'lang/fr/fusion.js', 'fusion/levels.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), sandbox, { filename: f });
const F = sandbox.window.MG.fusion;

let fails = 0, count = 0;
const ok = (cond, msg) => { count++; if (!cond) { fails++; console.log('  ÉCHEC : ' + msg); } };
const eq = (a, b, msg) => ok(JSON.stringify(a) === JSON.stringify(b), `${msg} — obtenu ${JSON.stringify(a)}, attendu ${JSON.stringify(b)}`);
const seeded = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sum = (g) => { let s = 0; for (const e of g) s += F.valueOf(e); return s; };

/* ---------- 1. une ligne de quatre cases, dans les quatre sens ---------- */
console.log('glissements d’une ligne');
// ligne (exposants) → ligne après un glissement vers la gauche ; on la met en rangée 0 d'une grille 4 × 4
const left = (row) => { const g = new Int8Array(16); g.set(row, 0); const r = F.slide(g, 4, F.LEFT); return { row: Array.from(r.grid.slice(0, 4)), moved: r.moved, gained: r.gained, r }; };
const CASES = [
  [[1, 1, 0, 0], [2, 0, 0, 0], true, 4],
  [[0, 0, 1, 1], [2, 0, 0, 0], true, 4],
  [[1, 0, 1, 0], [2, 0, 0, 0], true, 4],
  [[1, 0, 0, 1], [2, 0, 0, 0], true, 4],
  [[1, 1, 1, 0], [2, 1, 0, 0], true, 4],
  [[0, 1, 1, 1], [2, 1, 0, 0], true, 4],
  [[1, 1, 1, 1], [2, 2, 0, 0], true, 8],        // deux fusions, jamais une chaîne
  [[2, 1, 1, 0], [2, 2, 0, 0], true, 4],        // la tuile qui vient de naître ne refusionne pas dans le même coup
  [[1, 1, 2, 0], [2, 2, 0, 0], true, 4],
  [[1, 1, 2, 2], [2, 3, 0, 0], true, 4 + 8],
  [[3, 3, 3, 3], [4, 4, 0, 0], true, 32],
  [[1, 2, 3, 4], [1, 2, 3, 4], false, 0],       // rien ne bouge
  [[1, 2, 1, 2], [1, 2, 1, 2], false, 0],
  [[1, 0, 0, 0], [1, 0, 0, 0], false, 0],
  [[0, 0, 0, 0], [0, 0, 0, 0], false, 0],
  [[0, 0, 0, 1], [1, 0, 0, 0], true, 0],        // une tuile seule glisse jusqu'au bord
  [[0, 2, 0, 3], [2, 3, 0, 0], true, 0],
  [[2, 0, 2, 3], [3, 3, 0, 0], true, 8],        // la fusion (2 + 2 = 3) ne refusionne pas avec le 3 qui suit
];
for (const [row, want, moved, gained] of CASES) {
  const r = left(row);
  eq(r.row, want, `gauche ${row}`); eq(r.moved, moved, `moved ${row}`); eq(r.gained, gained, `points ${row}`);
}
// les quatre sens se déduisent les uns des autres : on place la ligne en colonne et en rangée inversée
for (const [row, want] of CASES) {
  // vers la droite : on lit la ligne à l'envers
  const g = new Int8Array(16); for (let i = 0; i < 4; i++) g[i] = row[3 - i];
  const rr = F.slide(g, 4, F.RIGHT);
  eq(Array.from(rr.grid.slice(0, 4)).reverse(), want, `droite (ligne inversée) ${row}`);
  // vers le haut : la ligne est la colonne 0
  const gc = new Int8Array(16); for (let i = 0; i < 4; i++) gc[i * 4] = row[i];
  const ru = F.slide(gc, 4, F.UP);
  eq([0, 1, 2, 3].map((i) => ru.grid[i * 4]), want, `haut ${row}`);
  // vers le bas : colonne 3, lue de bas en haut
  const gd = new Int8Array(16); for (let i = 0; i < 4; i++) gd[(3 - i) * 4 + 3] = row[i];
  const rd = F.slide(gd, 4, F.DOWN);
  eq([0, 1, 2, 3].map((i) => rd.grid[(3 - i) * 4 + 3]), want, `bas ${row}`);
}

/* ---------- 2. des trajets cohérents (pour l'animation) ---------- */
console.log('trajets');
{
  const g = new Int8Array(16); g.set([1, 1, 0, 2], 0); g.set([0, 0, 3, 3], 4);
  const r = F.slide(g, 4, F.LEFT);
  eq(r.paths.length, 5, 'une trajectoire par tuile (cinq tuiles)');
  eq(r.merges.length, 2, 'deux fusions');
  eq(r.merges.map((m) => [m.x, m.y, m.e]), [[0, 0, 2], [0, 1, 4]], 'cases et valeurs des fusions');
  // chaque trajet finit sur une case occupée de la grille finale, et la fusion a bien deux tuiles qui arrivent sur la même case
  for (const p of r.paths) ok(r.grid[p.ty * 4 + p.tx] > 0, `le trajet ${p.fx},${p.fy} arrive sur une case occupée`);
  eq(r.paths.filter((p) => p.merge).length, 2, 'deux trajets de « deuxième tuile »');
}

/* ---------- 3. des grilles au hasard : la somme des valeurs ne change jamais ---------- */
console.log('grilles aléatoires');
{
  const rand = seeded(42);
  let moves = 0, still = 0;
  for (let n = 3; n <= 6; n++) {
    for (let k = 0; k < 400; k++) {
      const g = new Int8Array(n * n);
      for (let i = 0; i < g.length; i++) g[i] = rand() < 0.45 ? 0 : 1 + Math.floor(rand() * 4);
      const total = sum(g);
      let any = false;
      for (let d = 0; d < 4; d++) {
        const r = F.slide(g, n, d);
        eq(sum(r.grid), total, `somme conservée (n=${n}, sens ${d})`);
        // les points gagnés = la valeur de toutes les tuiles fusionnées
        let want = 0; for (const m of r.merges) want += F.valueOf(m.e);
        eq(r.gained, want, 'points = valeur des tuiles obtenues');
        if (r.moved) any = true; else { eq(Array.from(r.grid), Array.from(g), 'sans mouvement, la grille est identique'); still++; }
        // une grille déjà glissée dans ce sens ne bouge plus, sauf s'il reste des fusions (jamais : on rejoue le même sens sans fusion possible)
        moves++;
      }
      ok(any === F.canMove(g, n), `canMove cohérent avec slide (n=${n})`);
    }
  }
  console.log(`  ${moves} glissements, dont ${still} sans effet`);
}

/* ---------- 4. une partie complète : spawn, score, annulation, victoire, défaite ---------- */
console.log('parties');
{
  const lv = F.round(4);                                       // 4 × 4, but 512
  const run = new F.Run(lv, seeded(7));
  eq(F.emptyCount(run.g), 14, 'deux tuiles au départ');
  ok(Array.from(run.g).every((e) => e >= 0 && e <= 2), 'tuiles de départ : 2 ou 4');
  eq(run.lives, 3, 'trois coiffes');
  ok(!run.canUndo(), 'rien à annuler au départ');
  ok(run.undo() === false, 'annuler sans coup renvoie faux');

  // on joue au hasard jusqu'à la fin, en vérifiant les invariants à chaque coup
  const rand = seeded(11);
  let spawned = 0, guard = 0;
  for (const e of run.g) spawned += F.valueOf(e);
  while (!run.over && !run.won && guard++ < 5000) {
    const before = sum(run.g), score0 = run.score;
    const m = run.move(Math.floor(rand() * 4));
    if (!m) continue;
    ok(m.spawn && run.g[m.spawn.y * 4 + m.spawn.x] === m.spawn.e, 'la tuile apparue est bien sur la grille');
    eq(sum(run.g), before + F.valueOf(m.spawn.e), 'chaque coup ajoute exactement la tuile qui apparaît');
    eq(run.score - score0, m.gained, 'score = points du coup');
    spawned += F.valueOf(m.spawn.e);
    ok(F.maxOf(run.g) <= run.best || true, 'meilleure tuile suivie');
    ok(run.best >= F.maxOf(run.g), 'best >= tuile la plus grosse du plateau');
  }
  ok(run.over || run.won, 'une partie au hasard finit');
  if (run.over) ok(!F.canMove(run.g, 4), 'over = plus aucun coup possible');
  eq(sum(run.g), spawned, 'la somme du plateau = toutes les tuiles apparues');
  console.log(`  partie au hasard : ${run.moves} coups, ${run.score} points, meilleure tuile ${F.valueOf(run.best)}`);
}
{
  // annulation : on retrouve exactement la grille d'avant, au prix d'une coiffe
  const run = new F.Run(F.round(4), seeded(3));
  const rand = seeded(5);
  for (let i = 0; i < 12;) { if (run.move(Math.floor(rand() * 4))) i++; }
  const snap = Array.from(run.g), score = run.score, moves = run.moves;
  let m = null; while (!m) m = run.move(Math.floor(rand() * 4));
  ok(run.canUndo(), 'on peut annuler');
  ok(run.undo(), 'annulation réussie');
  eq(Array.from(run.g), snap, 'la grille est revenue');
  eq(run.score, score, 'le score est revenu'); eq(run.moves, moves, 'le nombre de coups est revenu');
  eq(run.lives, 2, 'une coiffe de moins'); eq(run.spent, 1, 'une coiffe dépensée');
  // trois annulations de suite, puis plus de coiffe
  for (let i = 0; i < 2; i++) { let mm = null; while (!mm) mm = run.move(Math.floor(rand() * 4)); ok(run.undo(), 'annulation ' + (i + 2)); }
  eq(run.lives, 0, 'plus de coiffe');
  { let mm = null; while (!mm) mm = run.move(Math.floor(rand() * 4)); }
  ok(!run.canUndo(), 'sans coiffe on ne peut plus annuler'); ok(run.undo() === false, 'annuler refusé sans coiffe');
  eq(F.starsFor(run), 1, 'au moins une étoile');
}
{
  // la victoire : une tuile du but suffit, et plus rien ne bouge ensuite
  const lv = F.round(4);                                      // 512 = exposant 9
  const run = new F.Run(lv, seeded(1));
  run.g.fill(0); run.g[0] = 8; run.g[1] = 8;                   // 256 + 256 : un glissement à gauche fait 512
  run.best = 8;
  const m = run.move(F.LEFT);
  ok(m && m.goal && run.won, 'fusionner 256 + 256 gagne la manche de bronze');
  eq(run.g[0], 9, 'la tuile de 512 est en place');
  ok(run.move(F.RIGHT) === null, 'plus de coup après la victoire');
  ok(run.undo() === false, 'plus d\'annulation après la victoire');
  eq(F.starsFor(run), 3, 'trois étoiles : aucune coiffe perdue');
  const run2 = new F.Run(lv, seeded(1)); run2.lives = 2;
  run2.g.fill(0); run2.g[0] = 8; run2.g[1] = 8; run2.move(F.LEFT); eq(F.starsFor(run2), 2, 'deux étoiles');
}
{
  // la défaite : un plateau plein sans voisines identiques
  const run = new F.Run(F.round(4), seeded(9));
  const full = [1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 0];   // une case libre : un seul coup, qui remplit le plateau
  run.g = Int8Array.from(full); run.hist = []; run.best = 2;
  ok(F.canMove(run.g, 4), 'une case libre : un coup existe');
  const m = run.move(F.DOWN) || run.move(F.RIGHT);
  ok(m, 'le coup se joue');
  ok(m.over === run.over, 'over rapporté par le coup');
  const dead = Int8Array.from([1, 2, 1, 2, 2, 1, 2, 1, 1, 2, 1, 2, 2, 1, 2, 1]);
  ok(!F.canMove(dead, 4), 'plateau plein et sans voisines identiques : bloqué');
  for (let d = 0; d < 4; d++) ok(!F.slide(dead, 4, d).moved, 'aucun glissement ne bouge (sens ' + d + ')');
}

/* ---------- 5. les manches et le mode infini ---------- */
console.log('manches');
{
  eq([1, 2, 3, 4, 5, 6].map((n) => F.round(n).goalE), [9, 10, 12, 9, 10, 11], 'buts des six premières manches');
  eq([1, 2, 3, 4, 5, 6].map((n) => F.round(n).size), [5, 5, 5, 4, 4, 4], 'premier tour sur 5 × 5, tour suivant sur 4 × 4');
  eq([1, 2, 3, 4, 5, 6].map((n) => F.round(n).tier), ['bronze', 'silver', 'gold', 'bronze', 'silver', 'gold'], 'coiffes');
  eq([F.round(7).goalE, F.round(9).goalE, F.round(20).goalE, F.round(20).size], [9, 11, 10, 4], 'les tours suivants refont le deuxième tour');
  eq(F.valueOf(F.round(3).goalE), 4096, 'le grand 4096 : le Mont-Saint-Michel');
  eq(F.labelOf(1), '2', 'étiquette 2'); eq(F.labelOf(12), '4096', 'étiquette 4096'); eq(F.labelOf(13), '8192', 'étiquette 8192'); eq(F.labelOf(14), '16K', 'étiquette 16K');
  const e = F.endlessLevel();
  ok(e.endless && e.goalE === Infinity && e.size === 4, 'mode infini : 4 × 4 sans but');
  const run = new F.Run(e, seeded(2));
  run.g.fill(0); run.g[0] = 11; run.g[1] = 11; run.best = 11;
  const m = run.move(F.LEFT);
  ok(m && !m.goal && !run.won && run.g[0] === 12, 'en mode infini, 4096 ne finit pas la partie');
  eq([0, 7, 8, 9, 10, 11, 12].map((x) => F.zoneOf(x)), [0, 0, 1, 1, 2, 2, 2], 'lieux du mode infini');
}

console.log(fails ? `\n${fails} test(s) en échec sur ${count}` : `\nTout est bon : ${count} vérifications`);
process.exit(fails ? 1 : 0);
