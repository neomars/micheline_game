#!/usr/bin/env node
/* Contrôle des fichiers de langue (js/lang/<langue>/*.js) : node tools/check-lang.js
   1. chaque clé lue par le code (tr('…'), trn('…'), data-i18n="…", MG.i18n.or/list…) existe en français ;
   2. aucun texte ne reste sans emploi (sauf les familles de clés construites à la volée, listées plus bas) ;
   3. les formes plurielles sont complètes (« .one » et « .other », mêmes {mots}) ;
   4. les autres langues ont les mêmes clés que le français et les mêmes {mots} ;
   5. la typographie : espace insécable devant ! ? : ; %, apostrophe courbe, points de suspension « … », balises <b> fermées ;
   6. chaque piste enregistrée (js/core/tracks.js) a son sous-titre et ses auteurs.
   Sort avec un code d'erreur s'il y a un problème. */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let fails = 0, checks = 0;
const bad = (msg) => { fails++; console.log('  ✗ ' + msg); };
const ok = (cond, msg) => { checks++; if (!cond) bad(msg); };

/* les langues : js/lang/<langue>/*.js, chargés dans un bac à sable avec i18n.js */
function loadLang(lang) {
  const sandbox = { window: { MG: {} }, console };
  vm.createContext(sandbox);
  vm.runInContext(read('js/core/i18n.js'), sandbox, { filename: 'i18n.js' });
  const dir = path.join(ROOT, 'js', 'lang', lang);
  const seen = {};
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.js')).sort()) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    // une clé écrite deux fois : la seconde écraserait la première sans prévenir
    for (const m of src.matchAll(/^\s*'([^']+)':/gm)) { ok(!seen[m[1]], '[' + lang + '] clé écrite deux fois : ' + m[1] + ' (' + (seen[m[1]] || f) + ' et ' + f + ')'); seen[m[1]] = f; }
    vm.runInContext(src, sandbox, { filename: lang + '/' + f });
  }
  const i = sandbox.window.MG.i18n;
  const dict = {};
  for (const k of i.keys(lang)) { sandbox.window.MG.i18n.set(lang); dict[k] = rawOf(i, lang, k); }
  return dict;
}
/* le texte brut d'une clé, sans remplacer les {mots} : on passe par t() avec les accolades rendues telles quelles */
function rawOf(i, lang, k) { i.set(lang); return i.t(k); }

const langs = fs.readdirSync(path.join(ROOT, 'js', 'lang')).filter((n) => fs.statSync(path.join(ROOT, 'js', 'lang', n)).isDirectory());
if (langs.indexOf('fr') < 0) { console.log('Pas de js/lang/fr'); process.exit(1); }
const L = {};
for (const l of langs) L[l] = loadLang(l);
const fr = L.fr, frKeys = Object.keys(fr);
console.log('Langues : ' + langs.join(', ') + ' · ' + frKeys.length + ' textes en français');

/* ---------- 1. les clés lues par le code ---------- */
const files = [];
(function walk(d) {
  for (const n of fs.readdirSync(path.join(ROOT, d))) {
    const rel = d + '/' + n;
    if (fs.statSync(path.join(ROOT, rel)).isDirectory()) { if (rel !== 'js/lang') walk(rel); } else if (n.endsWith('.js')) files.push(rel);
  }
})('js');
files.push('index.html');
/* on lit les textes entre apostrophes qui ressemblent à une clé (« espace.mot.mot ») dans le code, sans les commentaires, et les attributs data-i18n de la page ;
   une clé qui commence par l'un des espaces de noms de js/lang mais n'y figure pas est une clé manquante */
const NS = new Set(frKeys.map((k) => k.split('.')[0]));
const stripComments = (src) => src.replace(/(^|[^:'"\w])\/\/.*$/gm, '$1').replace(/\/\*[\s\S]*?\*\//g, '');       // d'abord les commentaires de ligne (ils peuvent citer « /* » dans un chemin)
const cands = [];                       // { k, file }
for (const f of files) {
  const raw = read(f), src = f.endsWith('.html') ? raw.replace(/<!--[\s\S]*?-->/g, '') : stripComments(raw);
  for (const m of src.matchAll(/'([A-Za-z][\w\-]*(?:\.[\w\-]+)*\.?)'/g)) if (NS.has(m[1].split('.')[0]) && m[1].indexOf('.') > 0) cands.push({ k: m[1], f });
  for (const m of src.matchAll(/'(\.[\w.\-]+)'/g)) cands.push({ k: m[1], f });                     // fin de clé : info.lang + '.levels.title'
  for (const m of src.matchAll(/data-i18n(?:-html)?="([\w.\-]+)"/g)) cands.push({ k: m[1], f });
  for (const m of src.matchAll(/data-i18n-attr="([^"]+)"/g)) for (const pair of m[1].split(';')) cands.push({ k: pair.slice(pair.indexOf(':') + 1).trim(), f });
}
const used = new Set();
const markKeys = (pred) => { for (const k of frKeys) if (pred(k)) used.add(k); };
for (const { k, f } of cands) {
  if (k.startsWith('.')) { markKeys((x) => x.endsWith(k)); continue; }                          // suffixe
  if (k.endsWith('.')) { ok(frKeys.some((x) => x.startsWith(k)), 'aucun texte ne commence par ' + k + ' (' + f + ')'); markKeys((x) => x.startsWith(k)); continue; }   // préfixe : 'curling.action.' + étape
  const exists = fr[k] != null || fr[k + '.one'] != null || frKeys.some((x) => x.startsWith(k + '.') && /^\d+$/.test(x.slice(k.length + 1)));      // exacte, au pluriel, ou liste (k.0, k.1…)
  ok(exists, 'clé utilisée mais absente du français : ' + k + ' (' + f + ')');
  markKeys((x) => x === k || x === k + '.one' || x === k + '.other' || (x.startsWith(k + '.') && /^\d+$/.test(x.slice(k.length + 1))));
}
/* les clés dont la fin est calculée : on les liste ici, avec ce qui les fait vivre */
const DYNAMIC = [
  /^curling\.turn\.(you|rival|name)Last$/,                         // game.js : key + (dernière pierre ? 'Last' : '')
  /^(track\.[\w-]+\.(sub|by)|tune\.\w+\.sub)$/,                    // musique : 'track.' + id + '.sub' (les pistes sont vérifiées plus bas)
];

/* ---------- 2. les textes sans emploi ---------- */
const unused = frKeys.filter((k) => !used.has(k) && !DYNAMIC.some((r) => r.test(k)));
for (const k of unused) bad('texte jamais lu par le code : ' + k);
checks += frKeys.length;

/* ---------- 3 et 4. pluriels et autres langues ---------- */
const holes = (s) => (s.match(/\{\w+\}/g) || []).map((x) => x.slice(1, -1)).filter((x) => x !== 'n').sort().join(',');
for (const k of frKeys) {
  if (/\.one$/.test(k)) {
    const o = k.replace(/\.one$/, '.other');
    ok(fr[o] != null, 'pluriel sans .other : ' + k);
    if (fr[o] != null) ok(holes(fr[k]) === holes(fr[o]), 'les {mots} diffèrent entre ' + k + ' et ' + o);
  }
}
for (const l of langs) {
  if (l === 'fr') continue;
  for (const k of frKeys) {
    ok(L[l][k] != null, '[' + l + '] texte manquant (le français s’affichera) : ' + k);
    if (L[l][k] != null) ok(holes(L[l][k]) === holes(fr[k]), '[' + l + '] les {mots} diffèrent du français : ' + k);
  }
  for (const k of Object.keys(L[l])) ok(fr[k] != null, '[' + l + '] clé inconnue du français : ' + k);
}

/* ---------- 5. typographie française ---------- */
for (const k of frKeys) {
  const v = fr[k];
  ok(!/[A-Za-zÀ-ÿ0-9»)] [!?;:%]/.test(v), 'espace simple devant ! ? : ; % (utiliser \\u00a0) : ' + k + ' → ' + v);
  ok(!/'/.test(v), 'apostrophe droite (utiliser ’) : ' + k + ' → ' + v);
  ok(!/\.\.\./.test(v), 'trois points (utiliser …) : ' + k + ' → ' + v);
  ok(!/  /.test(v.replace(/^ | $/g, '')), 'espaces doubles : ' + k + ' → ' + v);
  ok(!/\s\s/.test(v.replace(/^\s+|\s+$/g, '')), 'espaces doubles : ' + k);
  const open = (v.match(/<b>/g) || []).length, close = (v.match(/<\/b>/g) || []).length;
  ok(open === close, 'balise <b> non fermée : ' + k);
  ok(!/^\s*$/.test(v), 'texte vide : ' + k);
}

/* ---------- 6. les pistes enregistrées ---------- */
{
  const sandbox = { window: { MG: {} } };
  vm.createContext(sandbox);
  vm.runInContext(read('js/core/tracks.js'), sandbox, { filename: 'tracks.js' });
  for (const id of Object.keys(sandbox.window.MG.tracks.files)) {
    ok(fr['track.' + id + '.sub'] != null, 'piste sans sous-titre : track.' + id + '.sub');
    ok(fr['track.' + id + '.by'] != null, 'piste sans auteurs : track.' + id + '.by');
  }
}

console.log('\n' + checks + ' contrôles, ' + fails + ' échec' + (fails > 1 ? 's' : ''));
process.exit(fails ? 1 : 0);
