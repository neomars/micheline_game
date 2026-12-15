/* Micheline — les textes du jeu, hors du code.
   Tous les mots que le jeu affiche ou prononce (menus, aide, bulles, verdicts, noms des rivaux…) sont dans des fichiers de langue : js/lang/<langue>/<jeu>.js.
   Chaque fichier ajoute ses textes à une langue avec MG.i18n.add('fr', { 'clé.du.texte': 'Le texte', … }) ; le code les lit avec MG.t('clé.du.texte').
   · « {nom} » dans un texte est remplacé par la valeur donnée : MG.t('curling.score', { a: 3, b: 1 }).
   · Les pluriels : MG.tn('curling.points', 2) lit « curling.points.one » ou « curling.points.other » (en français, 0 et 1 sont au singulier) ; {n} est le nombre.
   · Dans la page, data-i18n="clé" remplace le texte de l'élément, data-i18n-html="clé" son contenu (le texte peut alors contenir <b>…</b>),
     data-i18n-attr="aria-label:clé;title:autre.clé" remplace des attributs. MG.i18n.apply(racine) le fait pour tout ce qui est sous la racine.
   · La langue se choisit avec ?lang=xx dans l'adresse (puis elle est retenue) ; le français est la langue de repli : un texte qui manque dans une autre langue s'affiche en français.
   · ?lang=pseudo entoure chaque texte de ⟦ ⟧ : tout ce qui s'affiche sans ces repères est resté dans le code (tools/check-lang.js et les essais en navigateur s'en servent).
   Pour ajouter une langue : copier js/lang/fr/ en js/lang/<xx>/, traduire les valeurs (pas les clés), ajouter les <script> dans index.html. */
(function () {
  'use strict';
  const MG = (window.MG = window.MG || {});
  const FALLBACK = 'fr';
  const packs = {}, rules = {}, warned = {};
  let lang = FALLBACK;

  /** la langue demandée : ?lang=xx, sinon celle retenue la dernière fois, sinon le français */
  function wanted() {
    try {
      const m = typeof location !== 'undefined' && /[?&]lang=([\w-]+)/.exec(location.search || '');
      if (m) { try { localStorage.setItem('micheline.lang', m[1]); } catch (e) { /* stockage indisponible */ } return m[1]; }
      return localStorage.getItem('micheline.lang') || FALLBACK;
    } catch (e) { return FALLBACK; }
  }

  const fill = (s, p) => (p ? s.replace(/\{(\w+)\}/g, (m, k) => (p[k] == null ? m : String(p[k]))) : s);
  const warn = (key) => { if (!warned[key]) { warned[key] = 1; if (typeof console !== 'undefined') console.warn('Texte manquant : ' + key); } };

  const i18n = (MG.i18n = {
    /** ajoute des textes à une langue ; opts.plural(n) donne 'one' ou 'other' (ou une autre forme) pour cette langue */
    add(l, dict, opts) {
      const p = packs[l] || (packs[l] = {});
      for (const k of Object.keys(dict)) p[k] = dict[k];
      if (opts && opts.plural) rules[l] = opts.plural;
    },
    get lang() { return lang; },
    set(l) { lang = l; if (typeof document !== 'undefined') document.documentElement.lang = l === 'pseudo' ? FALLBACK : l; },
    /** les clés d'une langue (pour les outils de contrôle) */
    keys(l) { return Object.keys(packs[l || FALLBACK] || {}); },
    has(key) { return !!(packs[lang] && key in packs[lang]) || key in (packs[FALLBACK] || {}); },
    /** le texte de la clé, dans la langue choisie (sinon en français) ; params : les valeurs des {…} */
    t(key, params) {
      const own = packs[lang === 'pseudo' ? FALLBACK : lang], fb = packs[FALLBACK];
      let s = own && key in own ? own[key] : fb && key in fb ? fb[key] : null;
      if (s == null) { warn(key); return key; }
      s = fill(s, params);
      return lang === 'pseudo' ? '⟦' + s + '⟧' : s;
    },
    /** le texte de la clé s'il existe, sinon la valeur de repli (pour les données qui peuvent porter leur propre texte) */
    or(key, fallback, params) { return i18n.has(key) ? i18n.t(key, params) : fallback; },
    /** une liste de textes : « préfixe.0 », « préfixe.1 »… jusqu'au premier qui manque (pour les phrases tirées au hasard) */
    list(prefix, params) {
      const out = [];
      while (i18n.has(prefix + '.' + out.length)) out.push(i18n.t(prefix + '.' + out.length, params));
      return out;
    },
    /** comme t, pour un nombre : choisit « clé.one » ou « clé.other » selon la langue */
    tn(key, n, params) {
      const rule = rules[lang === 'pseudo' ? FALLBACK : lang] || rules[FALLBACK] || ((v) => (v > 1 ? 'other' : 'one'));
      return i18n.t(key + '.' + rule(n), Object.assign({ n }, params));
    },
    /** traduit la page (ou un morceau) : data-i18n, data-i18n-html et data-i18n-attr */
    apply(root) {
      root = root || document;
      root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = i18n.t(el.getAttribute('data-i18n')); });
      root.querySelectorAll('[data-i18n-html]').forEach((el) => { el.innerHTML = i18n.t(el.getAttribute('data-i18n-html')); });
      root.querySelectorAll('[data-i18n-attr]').forEach((el) => {
        for (const pair of el.getAttribute('data-i18n-attr').split(';')) {
          const i = pair.indexOf(':');
          if (i > 0) el.setAttribute(pair.slice(0, i).trim(), i18n.t(pair.slice(i + 1).trim()));
        }
      });
    },
  });
  /** raccourcis : MG.t('clé', { … }) et MG.tn('clé', n) */
  MG.t = i18n.t;
  MG.tn = i18n.tn;
  i18n.set(wanted());
})();
