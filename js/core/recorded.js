/* Micheline — musique enregistrée : de vraies pistes (dossier music/, liste dans tracks.js) lues par un seul élément <audio>.
   Un seul élément, réutilisé pour toute la partie : c'est ce qui permet aux téléphones d'enchaîner les pistes sans nouveau geste.
   Il marche aussi depuis un fichier local (file://), ce qu'un flux WebAudio refuserait.
   Les fondus d'entrée et de sortie de chaque piste sont gravés dans les fichiers ; ici on ne fait que de courts fondus de transition.
   Si une piste manque ou ne se lit pas, on passe à la suivante ; si toute la liste est en échec, audio.js reprend la main
   avec la cornemuse synthétisée (onDead). */
(function () {
  'use strict';
  const MG = window.MG;
  const LEVEL = 0.5;                    // volume de base : les pistes sont normalisées au même niveau (tools/make-music.sh)
  const FADE_IN = 0.45, FADE_OUT = 0.35; // secondes

  let el = null, epoch = 0, cur = null, muted = false;
  let vol = 0, goal = 0, step = 0, timer = null, onDone = null, pending = false, canPlay;
  let announced = null;                 // dernier titre annoncé : une liste d'une seule piste ne ré-affiche pas son titre à chaque boucle
  const last = {}, failed = {};         // last[liste] : dernière piste jouée ; failed[id] : piste illisible
  const tracks = () => MG.tracks || { files: {}, lists: {} };

  function supported() {
    if (canPlay === undefined) {
      let a = null;
      try { a = document.createElement('audio'); } catch (e) { /* pas d'audio */ }
      canPlay = !!(a && a.canPlayType && a.canPlayType('audio/mpeg') !== '');
    }
    return canPlay;
  }
  function ids(key) {
    const t = tracks();
    return (t.lists[key] || []).filter((id) => t.files[id]);
  }
  /** vrai si cette liste a au moins une piste que le navigateur peut lire */
  function usable(key) { return supported() && ids(key).some((id) => !failed[id]); }

  function apply() { if (el) el.volume = Math.max(0, Math.min(1, vol)); }
  function ramp(to, secs, done) {
    clearInterval(timer); timer = null;
    goal = to; onDone = done || null;
    const n = Math.round((secs || 0) * 25);
    if (n < 1 || Math.abs(goal - vol) < 0.002) { vol = goal; apply(); finish(); return; }
    step = (goal - vol) / n;
    timer = setInterval(() => {
      vol += step;
      const end = step > 0 ? vol >= goal : vol <= goal;
      if (end) { vol = goal; clearInterval(timer); timer = null; }
      apply();
      if (end) finish();
    }, 40);
  }
  function finish() { const f = onDone; onDone = null; if (f) f(); }

  function element() {
    if (el) return el;
    el = new Audio();                   // inutile de l'ajouter à la page
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.addEventListener('ended', () => { if (cur) play(cur.key, cur.idx + 1); });
    el.addEventListener('error', () => {
      if (!cur) return;
      if (MG.musicCache && MG.musicCache.drop(cur.id)) { play(cur.key, cur.idx); return; }     // la copie locale est illisible : on relit la piste depuis le serveur
      fail(cur.id);
    });
    return el;
  }

  function announce(id) {
    const f = tracks().files[id];
    if (f && MG.bus) MG.bus.emit('tune', { id, title: f.title, sub: MG.i18n.or('track.' + id + '.sub', f.sub) });
  }

  /** joue la piste n° idx de la liste (en sautant celles qui sont en échec) ; repart de zéro avec un fondu d'entrée */
  function play(key, idx) {
    const list = ids(key), n = list.length;
    let k = 0;
    while (k < n && failed[list[(idx + k) % n]]) k++;
    if (!n || k === n) { dead(key); return; }
    idx = (idx + k) % n;
    const id = list[idx], f = tracks().files[id], my = ++epoch, a = element();
    clearInterval(timer); timer = null; onDone = null;
    cur = { key, idx, id };
    last[key] = idx;
    pending = false;
    vol = 0; apply();
    a.muted = muted;
    a.src = (MG.musicCache && MG.musicCache.url(id)) || f.src;        // la copie locale (préchargée en silence, voir musiccache.js) ou, à défaut, le fichier du serveur
    const go = () => { if (my !== epoch) return; if (announced !== id) { announced = id; announce(id); } ramp(LEVEL * (f.gain || 1), FADE_IN); };
    let p;
    try { p = a.play(); } catch (e) { fail(id); return; }
    if (p && p.then) {
      p.then(go, (e) => {
        if (my !== epoch) return;
        if (e && e.name === 'NotAllowedError') pending = true;      // pas encore de geste : on réessaiera au prochain (retry)
        else if (!(e && e.name === 'AbortError')) fail(id);
      });
    } else go();
  }

  function fail(id) {
    failed[id] = true;
    if (cur && cur.id === id) play(cur.key, cur.idx + 1);
  }
  function dead(key) {
    epoch++; cur = null;
    clearInterval(timer); timer = null; onDone = null;
    if (el) el.pause();
    if (R.onDead) R.onDead(key);
  }

  /** lance la liste ; si une autre liste joue, fondu de sortie puis première piste de la nouvelle (une piste différente à chaque retour) */
  function start(key) {
    if (!usable(key)) return false;
    if (cur && cur.key === key) { if (pending) retry(); return true; }
    const begin = () => { const n = ids(key).length; announced = null; play(key, last[key] === undefined ? 0 : (last[key] + 1) % n); };
    if (cur && el && !el.paused) {
      const my = ++epoch; cur = null;
      ramp(0, FADE_OUT, () => { if (my === epoch) begin(); });
    } else begin();
    return true;
  }
  function stop() {
    pending = false;
    if (!el || !cur) { cur = null; return; }
    const my = ++epoch; cur = null;
    ramp(0, FADE_OUT, () => { if (my === epoch && el) el.pause(); });
  }
  /** un geste vient d'avoir lieu : si le navigateur avait refusé de démarrer la piste, on la relance */
  function retry() { if (pending && cur) play(cur.key, cur.idx); }
  function setMuted(b) { muted = !!b; if (el) el.muted = muted; }

  // onglet masqué : la musique s'arrête (économie de batterie, politesse) ; elle reprend au retour
  document.addEventListener('visibilitychange', () => {
    if (!el || !cur) return;
    if (document.hidden) el.pause();
    else if (!pending) { const p = el.play(); if (p && p.catch) p.catch(() => { pending = true; }); }
  });

  const R = (MG.recorded = {
    usable, start, stop, retry, setMuted,
    isOn: () => !!(cur && el && !el.paused),
    onDead: null,
    _debug: { get el() { return el; }, get cur() { return cur; }, get pending() { return pending; }, failed, last, ids, get vol() { return vol; } },
  });
})();
