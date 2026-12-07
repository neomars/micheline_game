/* Micheline — les airs de cornemuse.
   Les mélodies sont des airs traditionnels, mis en notes pour le chalumeau de la cornemuse écossaise (Great Highland Bagpipe) :
   neuf notes seulement, du sol grave au la aigu, que la musique du jeu (js/core/audio.js) joue avec trois bourdons en la.

   NOTATION « ABC-lite », une chaîne de jetons séparés par des espaces :
     G A B c d e f g a   les neuf notes du chalumeau, de la plus grave à la plus aiguë
                         (c = do dièse, f = fa dièse ; majuscules G A B = octave grave, minuscules = octave aiguë)
     z                   un silence
     ...2  .../2  ...3/2 la durée, en croches : rien = 1, 2 = une noire, 3/2 = une croche pointée, /2 = une double-croche
     {gde}d              notes d'agrément : trois petites notes (g d e) tout juste avant la note d (un « doublé »)
     |                   une barre de mesure (elle sert à placer la grosse caisse et la caisse claire ; la levée tient dans une mesure incomplète)
   Une mesure qui complète la levée du début se reconnaît toute seule : levée + dernière mesure = une mesure pleine.

   Pour ajouter un air : copier un bloc de `songs`, régler `meter` et `bpm`, puis le placer dans une liste (`lists`).
   `bpm` = battements par minute (la noire à 2/4, 3/4 et 4/4 ; la noire pointée à 6/8). */
(function () {
  'use strict';
  const MG = window.MG;

  const songs = {
    // Hymne breton (air gallois « Hen Wlad Fy Nhadau », paroles de Taldir Jaffrennou). Partition pour cornemuse : Souffle Celtic Icaunais, sur Breizh Partitions.
    brogozh: {
      title: 'Bro Gozh ma Zadoù', sub: 'Hymne breton', meter: [3, 4], bpm: 80,
      abc: [
        'G2 | B2 A2 G2 | d2 e2 B2 | g2 {a}g2 e f |',
        '{agf}g4 e2 | d2 B2 G2 | {d}G2 A2 G2 | B2 A2 {g}A2 |',
        '{g}A4 d2 | {g}d4 B A | {gde}d4 e f | {agf}g4 e f |',
        '{agf}g4 e2 | d2 B2 G2 | A2 B2 A2 | {gGd}G6 |',
        '{gde}d6 | {agf}g6 | d2 B2 G2 | {d}G2 A2 G2 |',
        '{gAd}A4 d2 | {g}d4 B A | {gde}d4 e f | {agf}g4 e f |',
        '{agf}g4 e2 | d2 B2 G2 | A2 B2 A2 | {gGd}G6 |',
        '{d}G6 |',
      ],
    },
    // Hymne de John Newton, air « New Britain ». Partition pour cornemuse : Dave Palladino, sur Breizh Partitions.
    grace: {
      title: 'Amazing Grace', sub: 'Hymne traditionnel', meter: [3, 4], bpm: 76,
      abc: [
        '{g}A d | {gdG}d4 {g}f e/ d/ | {gfg}f4 {g}f e | {Gdc}d4 {g}B2 |',
        '{G}A4 {g}A d | {gdG}d4 {g}f e/ d/ | {gfg}f4 {g}e f | {ag}a4 {g}a2 |',
        '{g}a4 f a | {g}a4 f e/ d/ | {gfg}f4 {g}f e | {Gdc}d4 {g}B2 |',
        '{G}A4 {g}A d | {gdG}d4 {g}f e/ d/ | {gfg}f4 e2 | {Gdc}d6 |',
        '{gdG}d4 |',
      ],
    },
    // Chant traditionnel breton. Mélodie : version en la mineur de The Session (Paddy de Brún), transposée sur l'échelle du chalumeau ; ornements ajoutés par le code.
    trimartolod: {
      title: 'Tri Martolod', sub: 'Chant traditionnel breton', meter: [4, 4], bpm: 104,
      abc: [
        'B2 | e d e f g {a}g f/ g/ z | a g f e g2 f2 | e d e f g {a}g f/ g/ z |',
        'a g f/3 g/3 f/3 e g2 f a | g f | e2 {g}e {g}e d2 g f | e2 {g}e d/ c/ B c d B |',
        'e2 {g}e {g}e d2 g f | e2 d2 e B {g}B {g}B | e2 {g}e {g}e d2 g f | e2 {g}e d/ c/ B c d B |',
        'e2 {g}e {g}e d2 g f | e2 d2 e2 | B2 | e d e f g {a}g f/ g/ z |',
        'a g f e g2 f2 | e d e f g {a}g f/ g/ z | a g f/3 g/3 f/3 e g2 f a | g f |',
        'e2 {g}e {g}e d2 g f | e2 {g}e d/ c/ B c d B | e2 {g}e {g}e d2 g f | e2 d2 e B {g}B {g}B |',
        'e2 {g}e {g}e d2 g f | e2 {g}e d/ c/ B c d B | e2 {g}e {g}e d2 g f | e2 d2 e2 |',
      ],
    },
    // Air traditionnel écossais (poème de Robert Burns). Partition pour cornemuse : Breizh Partitions.
    auldlang: {
      title: 'Auld Lang Syne', sub: 'Air traditionnel écossais', meter: [4, 4], bpm: 88,
      abc: [
        'e2 | {g}A4 {GdGe}A2 {d}c2 | {gBd}B3 {gG}A {gBd}B2 {g}c B | {g}A3 {GdGe}A {gcd}c2 e2 |',
        '{gfe}f6 {g}f2 | {ef}e3 c {gcd}c2 {e}A2 | {gBd}B3 {gG}A {gBd}B2 {g}c B | {gAGAG}A3 f {gfe}f2 e2 |',
        '{gG}A6 | e2 | {g}A4 {GdGe}A2 {d}c2 | {gBd}B3 {gG}A {gBd}B2 {g}c B |',
        '{g}A3 {GdGe}A {gcd}c2 e2 | {gfe}f6 {g}f2 | {ef}e3 c {gcd}c2 {e}A2 | {gBd}B3 {gG}A {gBd}B2 {g}c B |',
        '{gAGAG}A3 f {gfe}f2 e2 | {gG}A6 | f2 | {gef}e3 c {gcd}c2 {e}A2 |',
        '{gBd}B3 {gG}A {gBd}B2 f2 | {gef}e3 c {gcd}c2 e2 | {gfe}f6 {gaf}a2 | {ef}e3 c {gcd}c2 {e}A2 |',
        '{gBd}B3 {gG}A {gBd}B2 {g}c B | {gAGAG}A3 f {gfe}f2 e2 | {gaf}a6 | f2 |',
        '{gef}e3 c {gcd}c2 {e}A2 | {gBd}B3 {gG}A {gBd}B2 f2 | {gef}e3 c {gcd}c2 e2 | {gfe}f6 {gaf}a2 |',
        '{ef}e3 c {gcd}c2 {e}A2 | {gBd}B3 {gG}A {gBd}B2 {g}c B | {gAGAG}A3 f {gfe}f2 e2 | {gaf}a6 |',
      ],
    },
    // Marche traditionnelle écossaise. Partition pour cornemuse : Breizh Partitions.
    scotland: {
      title: 'Scotland the Brave', sub: 'Marche traditionnelle écossaise', meter: [4, 4], bpm: 112,
      abc: [
        'e | {g}A2 {GdGe}A3/2 B/ {gcd}c {e}A {gcd}c e | {gaf}a2 {gg}a2 {gdG}a e {gcd}c {e}A | {Gdc}d2 {g}f3/2 d/ {gcd}c e {gcd}c {e}A |',
        '{gdG}B2 {gef}e2 {gA}e3/2 f/ {g}e3/4 d/4 {g}c3/4 B/4 | {g}A2 {GdGe}A3/2 B/ {gcd}c {e}A {gcd}c e | {gaf}a2 {gg}a2 {gdG}a e {gcd}c {e}A | {Gdc}d2 {g}f3/2 d/ {gcd}c e {gcd}c {e}A |',
        '{gdG}B2 {g}A3/2 B/ {gG}A2 {gcd}c e | {g}A2 {GdGe}A3/2 B/ {gcd}c {e}A {gcd}c e | {gaf}a2 {gg}a2 {gdG}a e {gcd}c {e}A | {Gdc}d2 {g}f3/2 d/ {gcd}c e {gcd}c {e}A |',
        '{gdG}B2 {gef}e2 {gA}e3/2 f/ {g}e3/4 d/4 {g}c3/4 B/4 | {g}A2 {GdGe}A3/2 B/ {gcd}c {e}A {gcd}c e | {gaf}a2 {gg}a2 {gdG}a e {gcd}c {e}A | {Gdc}d2 {g}f3/2 d/ {gcd}c e {gcd}c {e}A |',
        '{gdG}B2 {g}A3/2 B/ {gG}A2 {gcd}c e | {gaf}a2 {gg}a2 {gdG}a e {gcd}c {e}A | {gaf}a2 {gg}a2 {gdG}a e {gcd}c e | {gaf}a2 {gg}a3/2 g/ {a}f2 {gaf}a3/2 g/ |',
        '{a}f a {gf}g f {gef}e d {gcd}c B | {g}A2 {GdGe}A3/2 B/ {gcd}c {e}A {gcd}c e | {gaf}a2 {gg}a2 {gdG}a e {gcd}c {e}A | {Gdc}d2 {g}f3/2 d/ {gcd}c e {gcd}c {e}A |',
        '{gdG}B2 {g}A3/2 B/ {gG}A4 | {gaf}a2 {gg}a2 {gdG}a e {gcd}c {e}A | {gaf}a2 {gg}a2 {gdG}a e {gcd}c e | {gaf}a2 {gg}a3/2 g/ {a}f2 {gaf}a3/2 g/ |',
        '{a}f a {gf}g f {gef}e d {gcd}c B | {g}A2 {GdGe}A3/2 B/ {gcd}c {e}A {gcd}c e | {gaf}a2 {gg}a2 {gdG}a e {gcd}c {e}A | {Gdc}d2 {g}f3/2 d/ {gcd}c e {gcd}c {e}A |',
        '{gdG}B2 {g}A3/2 B/ {gG}A3 |',
      ],
    },
    // Marche lente des bagadoù, sur l'air de « Scots Wha Hae » : Léonce Chomel, arrangement Renaud Olgiati, sur Breizh Partitions (CC BY-SA).
    bruce: {
      title: 'Marche des soldats de Robert Bruce', sub: 'Marche lente des bagadoù', meter: [2, 4], bpm: 76,
      abc: [
        '{g}A2 {g}A3/2 {c}G/ | {gAd}A2 {Gdc}d2 | {gcd}c B {gBd}B A | {gBd}B c {Gdc}d e |',
        '{gfg}f2 {g}e2 | {GdG}d3/2 e/ {gfg}f3/2 e/ | {gde}d3/2 B/ {gBd}B3/2 {g}A/ | {GAG}A4 |',
        '{g}A2 {g}A3/2 {c}G/ | {gAd}A2 {Gdc}d2 | {gcd}c B {gBd}B A | {gBd}B c {Gdc}d e |',
        '{gfg}f2 {g}e2 | {GdG}d3/2 e/ {gfg}f3/2 e/ | {gde}d3/2 B/ {gBd}B3/2 {g}A/ | {GAG}A4 |',
        '{g}f2 {e}f3/2 {g}e/ | {gfg}f2 {ag}a2 | {gef}e2 {g}e3/2 d/ | {gef}e2 {a}f g |',
        '{ag}a f {g}e2 | {GdG}d3/2 e/ {gfg}f3/2 e/ | {gde}d3/2 B/ {gBd}B3/2 {g}A/ | {GAG}A4 |',
        '{g}f2 {e}f3/2 {g}e/ | {gfg}f2 {ag}a2 | {gef}e2 {g}e3/2 d/ | {gef}e2 {a}f g |',
        '{ag}a f {g}e2 | {GdG}d3/2 e/ {gfg}f3/2 e/ | {gde}d3/2 B/ {gBd}B3/2 {g}A/ | {GAG}A4 |',
      ],
    },
    // « Wi' a Hundred Pipers » (Lady Nairne), marche à 6/8. Partition pour cornemuse : Breizh Partitions.
    hundred: {
      title: 'A Hundred Pipers', sub: 'Marche traditionnelle écossaise', meter: [6, 8], bpm: 84,
      abc: [
        'd/4 e3/4 | {gfg}f2 A {g}A3/2 B/ {G}A | {gBd}B2 d {gdc}d2 {gf}g | {ag}a2 f {gfg}f3/2 e/ d |',
        '{gfg}f2 e {g}e3/2 d/ e | {gfg}f2 A {g}A3/2 B/ {G}A | {gBd}B2 d {gdc}d2 {gf}g | {ag}a2 f {g}e3/2 d/ e |',
        '{g}d3 {G}d2 | d/4 e3/4 | {gfg}f2 A {g}A3/2 B/ {G}A | {gBd}B2 d {gdc}d2 {gf}g |',
        '{ag}a2 f {gfg}f3/2 e/ d | {gfg}f2 e {g}e3/2 d/ e | {gfg}f2 A {g}A3/2 B/ {G}A | {gBd}B2 d {gdc}d2 {gf}g |',
        '{ag}a2 f {g}e3/2 d/ e | {g}d3 {G}d2 | c/4 d3/4 | {g}e2 {GdG}e {g}e3/2 c/ e |',
        '{gfg}f2 a {g}a2 f | {gef}e2 c {gcd}c3/2 B/ {G}A | {gcd}c2 {e}B {G}B3/2 c/ d | {g}e2 {GdG}e {g}e3/2 c/ e |',
        'a2 {GdG}a {g}a3/2 g/ f | {gef}e2 c {gBd}B3/2 A/ B | {g}A3 {GAG}A2 | c/4 d3/4 |',
        '{g}e2 {GdG}e {g}e3/2 c/ e | {gfg}f2 a {g}a2 f | {gef}e2 c {gcd}c3/2 B/ {G}A | {gcd}c2 {e}B {G}B3/2 c/ d |',
        '{g}e2 {GdG}e {g}e3/2 c/ e | a2 {GdG}a {g}a3/2 g/ f | {gef}e2 c {gBd}B3/2 A/ B | {g}A3 {GAG}A2 |',
      ],
    },
  };

  /* Les listes de lecture : chaque écran a ses airs, joués l'un après l'autre en boucle.
     [air, tempo] — le tempo remplace celui de l'air (la musique accélère avec les niveaux).
     `drums` : 0 = cornemuse seule, 1 = grosse caisse et caisse claire discrètes, 2 = plus présentes, 3 = avec roulements. */
  const lists = {
    menu:   { drums: 0, songs: [['brogozh', 80], ['grace', 76]] },
    bronze: { drums: 1, songs: [['trimartolod', 100], ['auldlang', 92]] },
    silver: { drums: 2, songs: [['scotland', 110], ['bruce', 84]] },
    gold:   { drums: 3, songs: [['hundred', 92], ['trimartolod', 126]] },
  };

  MG.tunes = { songs, lists };
})();
