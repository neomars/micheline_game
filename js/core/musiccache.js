/* Micheline — préchargement silencieux de la musique.
   Au premier lancement (ou quand une piste a changé), le jeu télécharge en arrière-plan, une piste après l'autre, tous les fichiers de music/
   et les range dans le cache du navigateur (Cache Storage) : rien à l'écran, aucun son, aucune question posée. Ensuite chaque piste se lit sans attente
   et sans réseau : recorded.js demande ici l'adresse d'une copie locale (url) avant de se rabattre sur le fichier du serveur.
   Il ne fait rien là où il serait inutile ou impossible : application Fire TV (les pistes sont déjà dans le paquet), fichier local (file://),
   page non sécurisée ou bac à sable sans cache, économiseur de données activé. Tout échec est muet : on réessaiera au lancement suivant.
   On ne met en cache que le format que le navigateur lira (MP3, ou Ogg Opus s'il n'a pas de décodeur MP3 : voir recorded.js, source).
   La clé d'une copie contient l'empreinte de la piste (rev, écrite par tools/make-music.py) : une piste régénérée ne ressert jamais l'ancienne. */
(function () {
  'use strict';
  const MG = window.MG;
  const CACHE = 'micheline-music-v1';
  const DELAY = 3000;                    // le temps de laisser l'accueil et la première piste démarrer avant de télécharger quoi que ce soit
  const FLAG = 'musicCached';            // MG.store : l'empreinte de l'ensemble des pistes, une fois toutes en cache

  const urls = {};                       // id → adresse blob: d'une copie prête à jouer (lue de façon synchrone : play() doit rester dans le geste de l'utilisateur)
  const state = { state: 'idle', done: 0, total: 0 };
  let started = false;

  const tracks = () => MG.tracks || { files: {}, lists: {} };
  /** le fichier à garder pour cette piste : celui que recorded.js lira ({ src, rev, mime }), ou rien si le navigateur n'en lit aucun */
  const sourceOf = (id) => {
    if (MG.recorded && MG.recorded.source) return MG.recorded.source(id);
    const f = tracks().files[id];
    return f && f.src ? { fmt: 'mp3', src: f.src, rev: f.rev || '0', mime: 'audio/mpeg' } : null;
  };
  const keyOf = (s) => s.src + '?v=' + (s.rev || '0');
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /** vrai si le préchargement a un sens ici */
  function possible() {
    try {
      if (!('caches' in window) || !window.fetch || !window.URL || !URL.createObjectURL) return false;
      if (location.protocol !== 'http:' && location.protocol !== 'https:') return false;      // file:// : pas de cache
      if (location.hostname === 'appassets.androidplatform.net') return false;                  // appli Fire TV : les pistes sont déjà dans le paquet
      const c = navigator.connection;
      if (c && c.saveData) return false;                                                        // l'utilisateur économise ses données
      return true;
    } catch (e) { return false; }
  }

  /** l'empreinte de l'ensemble : elle change dès qu'une piste est ajoutée, retirée ou régénérée */
  function revision() {
    const t = tracks();
    return Object.keys(t.files).sort().map((id) => { const s = sourceOf(id); return id + ':' + (s ? s.fmt + s.rev : '-'); }).join(',');
  }

  async function adopt(id, blob, mime) {
    if (urls[id]) return;
    urls[id] = URL.createObjectURL(blob.type === mime ? blob : new Blob([blob], { type: mime }));
  }

  async function run() {
    const t = tracks(), ids = Object.keys(t.files).filter((id) => sourceOf(id));
    state.total = ids.length; state.done = 0; state.state = 'running';
    const cache = await caches.open(CACHE);
    const want = new Set(ids.map((id) => new URL(keyOf(sourceOf(id)), location.href).href));

    // 1. ce qui est périmé (ancienne empreinte, piste retirée) est jeté ; ce qui est déjà en cache sert tout de suite
    for (const req of await cache.keys()) if (!want.has(req.url)) await cache.delete(req);
    for (const id of ids) {
      const s = sourceOf(id), hit = await cache.match(keyOf(s));
      if (hit) { await adopt(id, await hit.blob(), s.mime); state.done++; }
    }

    // 2. ce qui manque se télécharge, une piste après l'autre, sans gêner la musique en cours
    for (const id of ids) {
      if (urls[id]) continue;
      const s = sourceOf(id);
      if (!s) continue;                                                       // entre-temps, recorded.js a jugé ce format illisible
      try {
        const res = await fetch(s.src, { priority: 'low', credentials: 'same-origin' });
        if (!res.ok || res.status !== 200) continue;
        const blob = await res.blob();
        if (blob.size < 2000) continue;                                       // une page d'erreur déguisée, pas une piste
        const audio = new Blob([blob], { type: s.mime });
        try { await cache.put(keyOf(s), new Response(audio, { headers: { 'Content-Type': s.mime } })); } catch (e) { continue; }   // cache plein ou refusé : on réessaiera
        await adopt(id, audio, s.mime);
        state.done++;
      } catch (e) { /* hors ligne ou serveur absent : muet */ }
      await sleep(300);
    }

    if (state.done >= state.total) { state.state = 'done'; MG.store.set(FLAG, revision()); }
    else state.state = 'partial';
  }

  /** lance le préchargement (une seule fois par chargement de la page) */
  function start() {
    if (started) return;
    started = true;
    if (!possible() || !Object.keys(tracks().files).length) { state.state = 'off'; return; }
    // tout est déjà en cache pour ces pistes : on le lit aussitôt, sans attendre ; sinon c'est le premier lancement (ou une nouvelle version) : on patiente un peu
    const known = MG.store.get(FLAG, '') === revision();
    sleep(known ? 0 : DELAY).then(run).catch(() => { state.state = 'failed'; });
  }

  MG.musicCache = {
    start,
    /** l'adresse locale d'une piste si on l'a déjà en cache, sinon rien (recorded.js prend alors le fichier du serveur) */
    url: (id) => urls[id] || '',
    /** une copie locale n'a pas pu être lue : on l'oublie, et la piste se lit depuis le serveur ; vrai s'il y avait une copie */
    drop(id) {
      const u = urls[id];
      if (!u) return false;
      delete urls[id];
      try { URL.revokeObjectURL(u); } catch (e) { /* rien */ }
      return true;
    },
    status: () => Object.assign({}, state),
  };
})();
