/* Micheline — navigation à la télécommande (Fire TV, clavier) :
   les flèches déplacent le focus d'un bouton à l'autre selon leur position à l'écran, Entrée / Sélection clique,
   Retour ferme ou revient en arrière. Le contour de focus ne s'affiche qu'avec la télécommande ou le clavier. */
(function () {
  'use strict';
  const MG = window.MG;
  const body = document.body;
  const SEL = 'button, [role="button"], [data-nav], a[href]';

  /* ---------- noms de touches : clavier d'ordinateur et télécommande Fire TV (Android) ---------- */
  const BY_KEY = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    Enter: 'select', NumpadEnter: 'select', Select: 'select', ' ': 'select', Spacebar: 'select',
    Escape: 'back', Backspace: 'back', BrowserBack: 'back', GoBack: 'back', XF86Back: 'back',
    MediaPlayPause: 'playpause', MediaPlay: 'playpause', MediaPause: 'playpause',
    ContextMenu: 'menu', Menu: 'menu',
  };
  const BY_CODE = { 38: 'up', 40: 'down', 37: 'left', 39: 'right', 13: 'select', 23: 'select', 66: 'select', 27: 'back', 8: 'back', 4: 'back', 179: 'playpause', 85: 'playpause', 82: 'menu', 93: 'menu' };
  /* en jeu, les flèches ET les touches WASD (position physique : ZQSD sur un clavier AZERTY) donnent les quatre zones */
  const ZONE_KEY = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 };
  const ZONE_CODE = { KeyW: 0, KeyD: 1, KeyS: 2, KeyA: 3 };

  const keyOf = (e) => BY_KEY[e.key] || BY_CODE[e.keyCode] || '';
  const zoneOf = (e) => (e.key in ZONE_KEY ? ZONE_KEY[e.key] : e.code in ZONE_CODE ? ZONE_CODE[e.code] : -1);

  /* ---------- modalité : le contour de focus n'apparaît qu'au clavier ou à la télécommande ---------- */
  let kb = false;
  function setKb(on) {
    if (kb === on) return;
    kb = on;
    body.classList.toggle('kb', on);
  }
  // sur une télé, il n'y a ni souris ni écran tactile : on démarre directement en mode télécommande,
  // avec les marges de sécurité des téléviseurs (« ?tv » dans l'adresse force ce mode pour tester sur un ordinateur)
  try {
    const forced = /[?&]tv(=1|=true|&|$)/.test(window.location.search);
    const tv = forced || /AFT[A-Z]|Fire ?TV|Silk|Android TV|SmartTV|GoogleTV/i.test(navigator.userAgent) ||
      (window.matchMedia && window.matchMedia('(hover: none) and (pointer: none)').matches);
    if (tv) { body.classList.add('tv'); setKb(true); }
  } catch (e) { /* ignoré */ }
  document.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'pen') setKb(false); }, true);
  document.addEventListener('keydown', (e) => { if (keyOf(e) || e.key === 'Tab') setKb(true); }, true);

  /* ---------- trouver quoi cibler ---------- */
  function scope() {
    const modals = document.querySelectorAll('.screen.modal.active');
    if (modals.length) return modals[modals.length - 1];
    return document.querySelector('.screen.active:not(.modal)');
  }
  function usable(el) {
    if (el.disabled || el.hidden || el.hasAttribute('data-nav-skip')) return false;
    if (el.closest('[hidden]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    return getComputedStyle(el).visibility !== 'hidden';
  }
  function candidates(sc) {
    return Array.from(sc.querySelectorAll(SEL)).filter(usable);
  }
  function center(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, r };
  }
  function pickDefault(sc, list) {
    const d = sc.querySelector('[data-nav-default]');
    return d && list.indexOf(d) >= 0 ? d : list[0];
  }

  // dans une page intégrée (visionneuse d'artefacts), le navigateur refuse de donner le focus tant que l'utilisateur n'a rien touché :
  // on attend son premier geste (la première flèche donnera alors le focus au bouton par défaut)
  const embedded = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  const mayFocus = () => !embedded || !navigator.userActivation || navigator.userActivation.hasBeenActive;

  /* On ne fait défiler que les zones prévues pour (corps de fenêtre, liste de niveaux, carnet), jamais la page elle-même :
     « scrollIntoView » faisait aussi défiler #app (masqué, mais défilable par programme) dès qu'un contenu dépassait de l'écran,
     et toute l'interface se retrouvait décalée, titre et boutons hors de l'écran. */
  function reveal(el) {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const oy = getComputedStyle(p).overflowY;
      if (p.id === 'app' || (oy !== 'auto' && oy !== 'scroll') || p.scrollHeight <= p.clientHeight + 1) continue;
      const a = el.getBoundingClientRect(), b = p.getBoundingClientRect();
      if (a.top < b.top) p.scrollTop -= b.top - a.top + 6;
      else if (a.bottom > b.bottom) p.scrollTop += a.bottom - b.bottom + 6;
    }
  }
  // et si quelque chose d'autre (touche Tab du navigateur, par exemple) fait défiler la page, on la remet en place
  const app = document.getElementById('app');
  const pinPage = () => {
    [document.scrollingElement, document.documentElement, document.body, app].forEach((e) => { if (e && (e.scrollTop || e.scrollLeft)) { e.scrollTop = 0; e.scrollLeft = 0; } });
  };
  if (app) app.addEventListener('scroll', pinPage);
  window.addEventListener('scroll', pinPage);

  function focus(el) {
    if (!el || !mayFocus()) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    try { reveal(el); } catch (e) { /* ignoré */ }
  }

  /** met le focus sur le bouton par défaut de l'écran ou de la fenêtre au premier plan */
  function focusDefault() {
    const sc = scope();
    if (!sc) { if (document.activeElement && document.activeElement !== body) document.activeElement.blur(); return null; }
    const list = candidates(sc);
    const el = pickDefault(sc, list);
    focus(el);
    return el;
  }

  /* Dans une fenêtre dont le corps déborde (petit écran, marges de télévision), ↑ et ↓ le font défiler quand il n'y a plus
     de bouton dans cette direction : sans cela, à la télécommande, on ne pourrait pas lire ce qui est caché. */
  function scrollBody(sc, dir) {
    if ((dir !== 'up' && dir !== 'down') || !sc.classList.contains('modal')) return false;
    const pb = sc.querySelector('.panel-body');
    if (!pb || pb.scrollHeight <= pb.clientHeight + 1) return false;
    const before = pb.scrollTop;
    pb.scrollTop += (dir === 'down' ? 1 : -1) * Math.max(48, pb.clientHeight * 0.6);
    return pb.scrollTop !== before;
  }

  /** déplace le focus vers le bouton le plus proche dans la direction donnée ; vrai si le focus a bougé (ou si le corps de la fenêtre a défilé) */
  function move(dir) {
    const sc = scope();
    if (!sc) return false;
    const list = candidates(sc);
    if (!list.length) return scrollBody(sc, dir);
    const cur = document.activeElement;
    if (!cur || list.indexOf(cur) < 0) { focus(pickDefault(sc, list)); if (MG.audio && MG.audio.nav) MG.audio.nav(); return true; }
    const dx = dir === 'left' ? -1 : dir === 'right' ? 1 : 0, dy = dir === 'up' ? -1 : dir === 'down' ? 1 : 0;
    const a = center(cur);
    // trois passes : 1) un voisin dans la même rangée (ou colonne), le plus proche ; 2) sinon le mieux placé au-delà du bord du bouton actuel ;
    // 3) sinon n'importe quel bouton situé dans cette direction
    const pick = (strict, aligned) => {
      let found = null, foundScore = Infinity;
      for (const el of list) {
        if (el === cur) continue;
        const b = center(el);
        const vx = b.x - a.x, vy = b.y - a.y;
        const along = vx * dx + vy * dy;
        if (along <= 2) continue;
        // le centre du voisin doit dépasser le bord du bouton actuel (sinon c'est un bouton de la même rangée ou colonne,
        // simplement décalé par l'agrandissement du bouton qui a le focus)
        if (strict && !(dx > 0 ? b.x > a.r.right - 1 : dx < 0 ? b.x < a.r.left + 1 : dy > 0 ? b.y > a.r.bottom - 1 : b.y < a.r.top + 1)) continue;
        // écart perpendiculaire entre les deux boîtes (0 si elles se recouvrent dans l'axe)
        const gapX = Math.max(0, Math.max(a.r.left, b.r.left) - Math.min(a.r.right, b.r.right));
        const gapY = Math.max(0, Math.max(a.r.top, b.r.top) - Math.min(a.r.bottom, b.r.bottom));
        if (aligned && (dx ? gapY : gapX) > 0) continue;
        const perp = dx ? Math.max(Math.abs(vy) * 0.35, gapY) : Math.max(Math.abs(vx) * 0.35, gapX);
        const score = aligned ? along : along + perp * 2.6;
        if (score < foundScore) { foundScore = score; found = el; }
      }
      return found;
    };
    const best = pick(true, true) || pick(true, false) || pick(false, false);
    if (!best) return scrollBody(sc, dir);
    focus(best);
    if (MG.audio && MG.audio.nav) MG.audio.nav();
    return true;
  }

  /** clique sur l'élément ciblé ; vrai s'il y en avait un */
  function activate() {
    const sc = scope();
    const cur = document.activeElement;
    if (!sc || !cur || cur === body || !sc.contains(cur)) {
      const el = focusDefault();
      return !!el;
    }
    cur.click();
    return true;
  }

  /* pile de focus : à la fermeture d'une fenêtre, on retrouve le bouton d'où l'on venait */
  const stack = [];
  function push() { const a = document.activeElement; stack.push(a && a !== body ? a : null); }
  function pop() {
    const el = stack.pop();
    if (el && document.body.contains(el) && usable(el)) focus(el); else focusDefault();
  }
  function reset() { stack.length = 0; }

  MG.nav = { keyOf, zoneOf, move, activate, focusDefault, push, pop, reset, focus, isKb: () => kb, setKb };
})();
