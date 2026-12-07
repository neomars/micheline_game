/* Micheline — pistes de musique enregistrée (fichiers de music/). GÉNÉRÉ par tools/make-music.py d’après tools/music-sources.json :
   ne pas modifier à la main. Une liste vide fait jouer la cornemuse synthétisée (tunes.js). */
(function () {
  'use strict';
  window.MG.tracks = {
  files: {
    "hanter-dro-trikot": { src: "music/hanter-dro-trikot.mp3", title: "Hanter dro – An dro", sub: "Cornemuse et bombarde · Breizh Partitions", by: "Patrick Duplenne (composition, arrangement) · Breizh Partitions", lic: "CC BY-SA 3.0", page: "https://www.partitions.bzh/partition/1646_Hanter_dro_an_dro_Trikot", gain: 1 },
    "an-dro-victoire": { src: "music/an-dro-victoire.mp3", title: "An dro fée de la victoire", sub: "Flûte et basse · Breizh Partitions", by: "Patrick Duplenne (composition, arrangement) · Breizh Partitions", lic: "CC BY-SA 3.0", page: "https://www.partitions.bzh/partition/1520_An_dro_f_e_de_la_victoire", gain: 1 },
    "hanter-dro-violon": { src: "music/hanter-dro-violon.mp3", title: "Hanter dro", sub: "Violon · Breizh Partitions", by: "Sonerien Lanhouarne (arrangement) · Breizh Partitions", lic: "CC BY-SA 3.0", page: "https://www.partitions.bzh/partition/953_Hanter_Dro", gain: 1 },
    "tri-martolod": { src: "music/tri-martolod.mp3", title: "Tri Martolod", sub: "Low whistle · Breizh Partitions", by: "Chant traditionnel · enregistrement publié sur Breizh Partitions", lic: "CC BY-SA 3.0", page: "https://www.partitions.bzh/partition/860_Tri_Martolod", gain: 1 }
  },
  lists: {
    menu: ["tri-martolod", "hanter-dro-violon"],
    bronze: ["an-dro-victoire", "hanter-dro-trikot", "hanter-dro-violon"],
    silver: ["hanter-dro-trikot", "an-dro-victoire"],
    gold: ["hanter-dro-trikot", "tri-martolod"]
  },
  };
})();
