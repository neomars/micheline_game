/* Micheline — musique enregistrée : de vraies pistes (dossier music/, liste dans tracks.js) lues par un seul élément <audio>.
   Un seul élément, réutilisé pour toute la partie : c'est ce qui permet aux téléphones d'enchaîner les pistes sans nouveau geste.
   Il marche aussi depuis un fichier local (file://), ce qu'un flux WebAudio refuserait.
   Les fondus d'entrée et de sortie de chaque piste sont gravés dans les fichiers ; ici on ne fait que de courts fondus de transition.
   Chaque piste existe en MP3 et en Ogg Opus (tracks.js, tools/make-music.py) : on lit le MP3, et l'Ogg si le navigateur ne sait pas lire le MP3
   (certains Firefox et Chromium sous Linux n'ont pas de décodeur MP3) ou si le MP3 ne se lit pas. Si une piste manque ou ne se lit dans aucun format,
   on passe à la suivante ; si toute la liste est en échec, audio.js reprend la main avec la cornemuse synthétisée (onDead).
   Chaque échec est écrit dans la console (« [music] … ») et gardé dans MG.recorded.report(), pour comprendre pourquoi on n'entend que la cornemuse synthétisée. */
(function () {
  'use strict';
  const MG = window.MG;
  const LEVEL = 0.5;                    // volume de base : les pistes sont normalisées au même niveau (tools/make-music.sh)
  const FADE_IN = 0.45, FADE_OUT = 0.35; // secondes

  let el = null, epoch = 0, cur = null, muted = false;
  let vol = 0, goal = 0, step = 0, timer = null, onDone = null, pending = false, can = null;
  let announced = null;                 // dernier titre annoncé : une liste d'une seule piste ne ré-affiche pas son titre à chaque boucle
  const last = {}, failed = {};         // last[liste] : dernière piste jouée ; failed[id] : piste illisible, dans tous ses formats
  const bad = {};                       // bad['id|format'] : ce format de cette piste ne se lit pas ici
  const worked = {}, tally = {}, dud = {};  // par format : a-t-il déjà joué ? combien d'échecs ? abandonné pour toute la session ?
  const journal = [];                   // les derniers échecs, en clair
  const tracks = () => MG.tracks || { files: {}, lists: {} };

  // les formats, du préféré au secours ; « test » est ce qu'on demande à canPlayType, « mime » le type du fichier
  const FORMATS = [
    { fmt: 'mp3', test: 'audio/mpeg', mime: 'audio/mpeg' },
    { fmt: 'ogg', test: 'audio/ogg; codecs="opus"', mime: 'audio/ogg' },
  ];
  /** les formats que le navigateur dit savoir lire ; s'il ne se prononce pour aucun, on les tente tous : c'est la lecture elle-même qui tranchera */
  function formats() {
    if (!can) {
      let a = null;
      try { a = document.createElement('audio'); } catch (e) { /* pas d'audio */ }
      can = FORMATS.filter((F) => { try { return !!(a && a.canPlayType && a.canPlayType(F.test) !== ''); } catch (e) { return false; } });
      if (!can.length) can = FORMATS.slice();
    }
    return can;
  }
  /** le fichier à lire pour cette piste : { fmt, src, rev, mime } du premier format lisible et pas encore en échec, ou null s'il n'en reste aucun */
  function source(id) {
    const f = tracks().files[id];
    if (!f) return null;
    for (const F of formats()) {
      const s = F.fmt === 'mp3' ? f : f[F.fmt];
      if (s && s.src && !dud[F.fmt] && !bad[id + '|' + F.fmt]) return { fmt: F.fmt, src: s.src, rev: s.rev || '0', mime: F.mime };
    }
    return null;
  }
  const gone = (id) => !!failed[id] || !source(id);
  function ids(key) {
    const t = tracks();
    return (t.lists[key] || []).filter((id) => t.files[id]);
  }
  /** vrai si cette liste a au moins une piste que le navigateur peut lire */
  function usable(key) { return ids(key).some((id) => !gone(id)); }

  /** note un échec dans la console et dans le journal (jamais à l'écran : c'est pour comprendre, pas pour inquiéter) */
  function note(msg) {
    const a = el, e = a && a.error;
    const more = a ? ' [' + (e ? 'erreur ' + e.code + (e.message ? ' « ' + e.message + ' »' : '') + ', ' : '') + 'réseau ' + a.networkState + ', état ' + a.readyState + ']' : '';
    journal.push(msg + more);
    if (journal.length > 30) journal.shift();
    try { console.warn('[music] ' + msg + more); } catch (x) { /* pas de console */ }
  }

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
      if (MG.musicCache && MG.musicCache.drop(cur.id)) { note(cur.id + ' : la copie locale est illisible, on relit le fichier du serveur'); play(cur.key, cur.idx); return; }     // la copie locale est illisible : on relit la piste depuis le serveur
      badFormat(cur.id, cur.fmt, 'le fichier ne se charge pas ou ne se décode pas');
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
    while (k < n && gone(list[(idx + k) % n])) k++;
    if (!n || k === n) { dead(key); return; }
    idx = (idx + k) % n;
    const id = list[idx], f = tracks().files[id], s = source(id), my = ++epoch, a = element();
    clearInterval(timer); timer = null; onDone = null;
    cur = { key, idx, id, fmt: s.fmt };
    last[key] = idx;
    pending = false;
    vol = 0; apply();
    a.muted = muted;
    a.src = (MG.musicCache && MG.musicCache.url(id)) || s.src;        // la copie locale (préchargée en silence, voir musiccache.js) ou, à défaut, le fichier du serveur
    const go = () => { worked[s.fmt] = true; if (my !== epoch) return; if (announced !== id) { announced = id; announce(id); } ramp(LEVEL * (f.gain || 1), FADE_IN); };
    let p;
    try { p = a.play(); } catch (e) { badFormat(id, s.fmt, 'play() a échoué : ' + (e && e.name)); return; }
    if (p && p.then) {
      p.then(go, (e) => {
        if (my !== epoch) return;
        if (e && e.name === 'NotAllowedError') pending = true;      // pas encore de geste : on réessaiera au prochain (retry)
        else if (!(e && e.name === 'AbortError')) badFormat(id, s.fmt, 'play() refusé : ' + (e && e.name));
      });
    } else go();
  }

  /** ce format de cette piste ne se lit pas : on essaie l'autre format du même morceau, et seulement s'il n'y en a plus la piste est abandonnée */
  function badFormat(id, fmt, why) {
    bad[id + '|' + fmt] = true;
    note(id + ' (' + fmt + ') : ' + why);
    // un format qui n'a jamais joué et qui échoue sur deux pistes ne se lit pas dans ce navigateur : inutile d'essayer les autres pistes avec lui
    if (!worked[fmt] && (tally[fmt] = (tally[fmt] || 0) + 1) >= 2 && !dud[fmt]) { dud[fmt] = true; note('format ' + fmt + ' abandonné : il ne se lit sur aucune piste'); }
    if (source(id)) { if (cur && cur.id === id) play(cur.key, cur.idx); }
    else fail(id);
  }
  function fail(id) {
    failed[id] = true;
    note(id + ' : abandonnée, aucun format ne se lit');
    if (cur && cur.id === id) play(cur.key, cur.idx + 1);
  }
  function dead(key) {
    note('liste « ' + key + ' » : plus aucune piste lisible, la cornemuse synthétisée prend le relais');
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
    usable, start, stop, retry, setMuted, source,
    isOn: () => !!(cur && el && !el.paused),
    onDead: null,
    /** les échecs de lecture de cette session, en clair (vide si tout va bien) */
    report: () => journal.join('\n'),
    _debug: { get el() { return el; }, get cur() { return cur; }, get pending() { return pending; }, failed, bad, dud, last, ids, journal, formats: () => formats().map((F) => F.fmt), get vol() { return vol; } },
  });
})();
