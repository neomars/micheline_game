/* Micheline — démarrage : on attend la police cartoon, puis on lance l'interface. */
(function () {
  'use strict';
  const MG = window.MG;
  let started = false;
  function boot() {
    if (started) return;
    started = true;
    try {
      MG.ui.init();
    } catch (err) {
      console.error('Échec du démarrage', err);
      throw err;
    }
    if (MG.musicCache) MG.musicCache.start();         // la musique se télécharge en silence au premier lancement (js/core/musiccache.js)
  }
  const fonts = document.fonts;
  if (fonts && fonts.load) {
    Promise.race([
      fonts.load("40px 'Lilita One'"),
      new Promise((r) => setTimeout(r, 1500)),
    ]).then(boot, boot);
  } else {
    boot();
  }
})();
