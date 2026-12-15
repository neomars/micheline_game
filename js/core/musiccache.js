/* Micheline — préchargement silencieux de la musique.
   Au premier lancement (ou quand une piste a changé), le jeu télécharge en arrière-plan, une piste après l'autre, tous les fichiers de music/
   et les range dans le cache du navigateur (Cache Storage) : rien à l'écran, aucun son, aucune question posée. Ensuite chaque piste se lit sans attente
   et sans réseau : recorded.js demande ici l'adresse d'une copie locale (url) avant de se rabattre sur le fichier du serveur.
   Il ne fait rien là où il serait inutile ou impossible : application Fire TV (les pistes sont déjà dans le paquet), fichier local (file://),
   page non sécurisée ou bac à sable sans cache, économiseur de données activé. Tout échec est muet : on réessaiera au lancement suivant.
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
  const keyOf = (f) => f.src + '?v=' + (f.rev || '0');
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
    return Object.keys(t.files).sort().map((id) => id + ':' + (t.files[id].rev || '0')).join(',');
  }

  async function adopt(id, blob) {
    if (urls[id]) return;
    urls[id] = URL.createObjectURL(blob.type === 'audio/mpeg' ? blob : new Blob([blob], { type: 'audio/mpeg' }));
  }

  async function run() {
    const t = tracks(), ids = Object.keys(t.files);
    state.total = ids.length; state.done = 0; state.state = 'running';
    const cache = await caches.open(CACHE);
    const want = new Set(ids.map((id) => new URL(keyOf(t.files[id]), location.href).href));

    // 1. ce qui est périmé (ancienne empreinte, piste retirée) est jeté ; ce qui est déjà en cache sert tout de suite
    for (const req of await cache.keys()) if (!want.has(req.url)) await cache.delete(req);
    for (const id of ids) {
      const hit = await cache.match(keyOf(t.files[id]));
      if (hit) { await adopt(id, await hit.blob()); state.done++; }
    }

    // 2. ce qui manque se télécharge, une piste après l'autre, sans gêner la musique en cours
    for (const id of ids) {
      if (urls[id]) continue;
      const f = t.files[id];
      try {
        const res = await fetch(f.src, { priority: 'low', credentials: 'same-origin' });
        if (!res.ok || res.status !== 200) continue;
        const blob = await res.blob();
        if (blob.size < 2000) continue;                                       // une page d'erreur déguisée, pas une piste
        const audio = new Blob([blob], { type: 'audio/mpeg' });
        try { await cache.put(keyOf(f), new Response(audio, { headers: { 'Content-Type': 'audio/mpeg' } })); } catch (e) { continue; }   // cache plein ou refusé : on réessaiera
        await adopt(id, audio);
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
