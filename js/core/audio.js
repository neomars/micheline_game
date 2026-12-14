/* Micheline — bruitages synthétisés (aucun fichier audio) et musique : de vraies pistes enregistrées (recorded.js, tracks.js),
   avec la cornemuse synthétisée en secours quand une liste n'a pas de piste lisible. Tout démarre au premier geste. */
(function () {
  'use strict';
  const MG = window.MG;

  let ctx = null, master = null, sfxBus = null, musBus = null, noiseBuf = null;
  let slide = null;                // la glisse d'une pierre de curling (jeu 5) : les nœuds audio qui tournent tant que la pierre avance
  let muted = !!MG.store.get('muted', false);
  let unlocked = false;

  /* ---------- contexte ---------- */
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.85;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
      master.connect(comp);
      comp.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.connect(master);
      musBus = ctx.createGain(); musBus.gain.value = 0.38; musBus.connect(master);
      const len = Math.floor(ctx.sampleRate * 1.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }

  /* ---------- briques ---------- */
  function tone(o) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (o.at || 0);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
    const g = ctx.createGain();
    const v = o.vol == null ? 0.2 : o.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (o.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(g);
    g.connect(o.bus || sfxBus);
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.03);
  }

  function noise(o) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + (o.at || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + o.dur);
    f.Q.value = o.q == null ? 1 : o.q;
    const g = ctx.createGain();
    const v = o.vol == null ? 0.2 : o.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(f); f.connect(g); g.connect(o.bus || sfxBus);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + o.dur + 0.03);
  }

  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------- effets ---------- */
  const A = (MG.audio = {
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') c.resume().catch(() => {});
      if (!unlocked) { unlocked = true; if (wantMusic) startMusic(); }
      else if (MG.recorded) MG.recorded.retry();        // le navigateur avait refusé de lancer la piste : ce geste la débloque
    },
    isMuted: () => muted,
    setMuted(b) {
      muted = !!b;
      MG.store.set('muted', muted);
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.03);
      if (MG.recorded) MG.recorded.setMuted(muted);
      MG.bus.emit('mute', muted);
    },
    toggleMute() { A.setMuted(!muted); return muted; },

    swoosh(len) {
      const k = Math.min(1, (len || 20) / 60);
      noise({ type: 'bandpass', f0: 500 + 400 * k, f1: 2600 + 1200 * k, q: 0.9, dur: 0.17, vol: 0.05 + 0.05 * k, attack: 0.03 });
    },
    slice(kind) {
      const r = rnd(0.9, 1.15);
      if (kind === 'crisp') {
        noise({ type: 'highpass', f0: 2600 * r, f1: 1300, q: 0.7, dur: 0.11, vol: 0.28 });
        tone({ type: 'triangle', f0: 620 * r, f1: 250, dur: 0.09, vol: 0.16 });
      } else if (kind === 'wet') {
        noise({ type: 'bandpass', f0: 1100 * r, f1: 320, q: 1.2, dur: 0.17, vol: 0.34 });
        tone({ type: 'sine', f0: 240 * r, f1: 90, dur: 0.13, vol: 0.24 });
        tone({ type: 'sine', f0: 700 * r, f1: 1300, dur: 0.05, vol: 0.1, at: 0.03 });
      } else {
        noise({ type: 'lowpass', f0: 1500 * r, f1: 420, q: 0.8, dur: 0.15, vol: 0.3 });
        tone({ type: 'sine', f0: 190 * r, f1: 100, dur: 0.12, vol: 0.24 });
      }
    },
    bomb() {
      noise({ type: 'lowpass', f0: 1400, f1: 70, q: 0.7, dur: 0.85, vol: 0.62 });
      tone({ type: 'sawtooth', f0: 150, f1: 34, dur: 0.6, vol: 0.4 });
      tone({ type: 'square', f0: 90, f1: 40, dur: 0.35, vol: 0.2 });
    },
    miss() { tone({ type: 'triangle', f0: 430, f1: 170, dur: 0.28, vol: 0.24 }); },
    combo(n) {
      const sc = [0, 4, 7, 12, 16, 19, 24];
      const cnt = Math.min(7, n || 3);
      for (let i = 0; i < cnt; i++) tone({ type: 'triangle', f0: 523.25 * Math.pow(2, sc[i] / 12), dur: 0.2, vol: 0.15, at: i * 0.055 });
    },
    power() {
      [784, 988, 1175, 1568, 1976].forEach((f, i) => tone({ type: 'sine', f0: f, dur: 0.28, vol: 0.13, at: i * 0.055 }));
      noise({ type: 'highpass', f0: 5000, dur: 0.4, vol: 0.05, at: 0.05 });
    },
    tick() { tone({ type: 'square', f0: 520, dur: 0.07, vol: 0.11 }); },
    go() { tone({ type: 'square', f0: 784, dur: 0.18, vol: 0.09 }); tone({ type: 'triangle', f0: 1175, dur: 0.22, vol: 0.12, at: 0.06 }); },
    ui() { tone({ type: 'square', f0: 640, f1: 420, dur: 0.05, vol: 0.11 }); },
    nav() { tone({ type: 'sine', f0: 920, f1: 780, dur: 0.045, vol: 0.1 }); },
    star(i) { tone({ type: 'triangle', f0: 659 * Math.pow(2, ((i || 0) * 4) / 12), dur: 0.3, vol: 0.18 }); tone({ type: 'sine', f0: 1318 * Math.pow(2, ((i || 0) * 4) / 12), dur: 0.2, vol: 0.06, at: 0.02 }); },
    win() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ type: 'square', f0: f, dur: 0.22, vol: 0.07, at: i * 0.12 }));
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.5, vol: 0.16, at: i * 0.12 }));
      [523.25, 659.25, 783.99].forEach((f) => tone({ type: 'triangle', f0: f, dur: 0.9, vol: 0.12, at: 0.5 }));
    },
    lose() {
      [392, 349.2, 293.7, 196].forEach((f, i) => {
        tone({ type: 'triangle', f0: f, dur: 0.32, vol: 0.2, at: i * 0.22 });
        tone({ type: 'sawtooth', f0: f / 2, dur: 0.3, vol: 0.06, at: i * 0.22 });
      });
    },

    /* ---------- Galett'Breizh (jeu 2) ---------- */
    // un morceau de tranche s'enfonce sous les pieds de Micheline (j = 0..3 : un peu plus aigu à chaque pas)
    step(j) { const k = Math.pow(2, ((j || 0) * 2) / 12); tone({ type: 'triangle', f0: 330 * k, f1: 190 * k, dur: 0.07, vol: 0.09 }); noise({ type: 'lowpass', f0: 1800, f1: 500, q: 0.7, dur: 0.05, vol: 0.07 }); },
    fall() { noise({ type: 'bandpass', f0: 1500, f1: 380, q: 1, dur: 0.24, vol: 0.12, attack: 0.02 }); tone({ type: 'sine', f0: 520, f1: 150, dur: 0.22, vol: 0.09 }); },
    thud() { tone({ type: 'sine', f0: 150, f1: 55, dur: 0.16, vol: 0.34 }); noise({ type: 'lowpass', f0: 900, f1: 180, q: 0.8, dur: 0.12, vol: 0.2 }); },
    plate() {
      tone({ type: 'sine', f0: 150, f1: 60, dur: 0.18, vol: 0.3 });
      [1568, 2093, 2637].forEach((f, i) => tone({ type: 'sine', f0: f * rnd(0.995, 1.005), dur: 0.3 - i * 0.05, vol: 0.1 - i * 0.02, at: 0.03 + i * 0.012 }));
    },
    splat() { noise({ type: 'bandpass', f0: 1000, f1: 240, q: 1.3, dur: 0.2, vol: 0.32 }); tone({ type: 'sine', f0: 260, f1: 70, dur: 0.16, vol: 0.26 }); tone({ type: 'triangle', f0: 880, f1: 1500, dur: 0.06, vol: 0.08, at: 0.05 }); },
    pepper() { noise({ type: 'highpass', f0: 3200, f1: 1400, q: 0.6, dur: 0.32, vol: 0.2, attack: 0.04 }); noise({ type: 'bandpass', f0: 900, f1: 500, q: 0.8, dur: 0.24, vol: 0.1, attack: 0.03 }); },
    stun() { [0, 1, 2].forEach((i) => tone({ type: 'triangle', f0: 740 + (i % 2) * 220, f1: 880 + (i % 2) * 220, dur: 0.1, vol: 0.12, at: 0.08 + i * 0.1 })); },
    empty() { tone({ type: 'square', f0: 190, f1: 140, dur: 0.09, vol: 0.1 }); },
    hurt() {
      tone({ type: 'sawtooth', f0: 520, f1: 120, dur: 0.55, vol: 0.2 });
      tone({ type: 'triangle', f0: 330, f1: 90, dur: 0.6, vol: 0.2, at: 0.04 });
      noise({ type: 'lowpass', f0: 1200, f1: 200, q: 0.7, dur: 0.25, vol: 0.2 });
    },
    bonus() { [880, 1109, 1319, 1760, 2217].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: 0.18, vol: 0.14, at: i * 0.05 })); tone({ type: 'sine', f0: 2637, dur: 0.35, vol: 0.07, at: 0.22 }); },

    /* ---------- Empil'Breizh (jeu 3) ---------- */
    tmove() { tone({ type: 'square', f0: 330, f1: 290, dur: 0.03, vol: 0.04 }); },
    trot() { tone({ type: 'triangle', f0: 520, f1: 760, dur: 0.05, vol: 0.09 }); },
    tlock() { tone({ type: 'sine', f0: 200, f1: 85, dur: 0.1, vol: 0.22 }); noise({ type: 'lowpass', f0: 1100, f1: 260, q: 0.8, dur: 0.07, vol: 0.1 }); },
    tdrop() {
      noise({ type: 'bandpass', f0: 2200, f1: 520, q: 0.9, dur: 0.1, vol: 0.13, attack: 0.01 });
      tone({ type: 'sine', f0: 175, f1: 45, dur: 0.2, vol: 0.34, at: 0.03 });
      noise({ type: 'lowpass', f0: 1000, f1: 160, q: 0.7, dur: 0.14, vol: 0.18, at: 0.03 });
    },
    // une ou plusieurs lignes : une gamme qui monte, plus longue (et plus brillante) avec le nombre de lignes
    tclear(n) {
      const k = Math.max(1, Math.min(4, n || 1)), sc = [0, 4, 7, 12, 16, 19, 24, 28];
      for (let i = 0; i < 2 + k * 1.5; i++) tone({ type: 'triangle', f0: 523.25 * Math.pow(2, sc[Math.min(i, sc.length - 1)] / 12), dur: 0.2, vol: 0.14, at: i * 0.05 });
      noise({ type: 'highpass', f0: 4200, f1: 2200, dur: 0.18 + k * 0.05, vol: 0.05 + k * 0.012, at: 0.02 });
      if (k === 4) { tone({ type: 'square', f0: 1046.5, dur: 0.4, vol: 0.05, at: 0.3 }); tone({ type: 'sine', f0: 2093, dur: 0.5, vol: 0.07, at: 0.3 }); }
    },
    tlevel() { [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => { tone({ type: 'square', f0: f, dur: 0.14, vol: 0.05, at: i * 0.09 }); tone({ type: 'triangle', f0: f, dur: 0.3, vol: 0.14, at: i * 0.09 }); }); },

    /* ---------- Fusion'Breizh (jeu 4) ---------- */
    // les tuiles glissent : un petit souffle
    fslide() { noise({ type: 'bandpass', f0: 1500, f1: 650, q: 0.8, dur: 0.1, vol: 0.06, attack: 0.02 }); tone({ type: 'sine', f0: 250, f1: 170, dur: 0.07, vol: 0.06 }); },
    // une fusion : une note ronde, d'autant plus aiguë que la nouvelle tuile est grosse (e = son exposant : 2 pour un 4, 3 pour un 8…)
    fmerge(e) {
      const sc = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26], f = 392 * Math.pow(2, sc[Math.max(0, Math.min(11, (e || 2) - 1))] / 12);
      tone({ type: 'triangle', f0: f, dur: 0.24, vol: 0.16 });
      tone({ type: 'sine', f0: f * 2, dur: 0.18, vol: 0.06, at: 0.02 });
      if ((e || 0) >= 7) noise({ type: 'highpass', f0: 4500, f1: 2600, dur: 0.16, vol: 0.04, at: 0.02 });
    },
    // une tuile plus grosse que jamais : un petit arpège qui monte (plus long pour les coiffes et le Mont)
    fbest(e) {
      const sc = (e || 0) >= 9 ? [0, 4, 7, 12, 16, 19] : [0, 4, 7, 12];
      sc.forEach((s, i) => tone({ type: 'triangle', f0: 523.25 * Math.pow(2, s / 12), dur: 0.26, vol: 0.13, at: i * 0.06 }));
      if ((e || 0) >= 9) tone({ type: 'sine', f0: 2093, dur: 0.5, vol: 0.06, at: 0.3 });
    },
    // une coiffe s'envole : le coup est annulé (deux notes qui descendent)
    fundo() { tone({ type: 'triangle', f0: 740, f1: 330, dur: 0.22, vol: 0.16 }); tone({ type: 'sine', f0: 523, f1: 392, dur: 0.18, vol: 0.1, at: 0.06 }); },
    // une flèche qui ne bouge rien
    fnope() { tone({ type: 'square', f0: 190, f1: 140, dur: 0.07, vol: 0.07 }); },

    /* ---------- Curl'Breizh (jeu 5) ---------- */
    // la visée ou l'intensité est fixée : un petit clac de bois
    clock() { tone({ type: 'square', f0: 880, f1: 620, dur: 0.05, vol: 0.09 }); tone({ type: 'sine', f0: 330, f1: 220, dur: 0.07, vol: 0.14, at: 0.005 }); noise({ type: 'bandpass', f0: 1800, q: 1.2, dur: 0.04, vol: 0.08 }); },
    // Micheline lâche la pierre (g = l'intensité choisie, 0..1) : le poids qui se pose sur la glace, puis un souffle
    cthrow(g) {
      const k = Math.max(0, Math.min(1, g || 0));
      tone({ type: 'sine', f0: 140, f1: 58, dur: 0.17, vol: 0.28 });
      noise({ type: 'lowpass', f0: 1000, f1: 200, q: 0.7, dur: 0.11, vol: 0.14 });
      noise({ type: 'bandpass', f0: 280, f1: 620 + 700 * k, q: 0.9, dur: 0.32, vol: 0.09 + 0.07 * k, attack: 0.04, at: 0.02 });
    },
    // deux pierres qui se heurtent (v = la force du choc, 0..5) : un « toc » de granit, et ça sonne un peu
    cclack(v) {
      const k = Math.max(0.3, Math.min(1.6, 0.5 + (v || 1) * 0.25)), r = rnd(0.94, 1.06);
      noise({ type: 'highpass', f0: 3200, f1: 1800, q: 0.7, dur: 0.06, vol: 0.2 * k });
      tone({ type: 'triangle', f0: 1250 * r, f1: 760 * r, dur: 0.12, vol: 0.14 * k });
      tone({ type: 'sine', f0: 2350 * r, dur: 0.22, vol: 0.05 * k, at: 0.004 });
      tone({ type: 'sine', f0: 150, f1: 70, dur: 0.14, vol: 0.2 * k });
    },
    // une pierre éliminée (bande, fond de la piste)
    cout() { tone({ type: 'sine', f0: 320, f1: 105, dur: 0.32, vol: 0.2 }); noise({ type: 'lowpass', f0: 1300, f1: 240, q: 0.7, dur: 0.2, vol: 0.16 }); },
    // la pierre s'arrête : ring = 0 le bouton, 1 le rouge, 2 le blanc, 3 le bleu, -1 elle ne compte pas
    cresult(ring) {
      if (ring === 0) {
        [0, 4, 7, 12, 16].forEach((s, i) => tone({ type: 'triangle', f0: 523.25 * Math.pow(2, s / 12), dur: 0.24, vol: 0.14, at: i * 0.07 }));
        tone({ type: 'sine', f0: 2093, dur: 0.5, vol: 0.07, at: 0.32 }); noise({ type: 'highpass', f0: 5000, f1: 3000, dur: 0.3, vol: 0.05, at: 0.1 });
      } else if (ring === 1) {
        [0, 4, 7, 12].forEach((s, i) => tone({ type: 'triangle', f0: 523.25 * Math.pow(2, s / 12), dur: 0.22, vol: 0.13, at: i * 0.07 }));
      } else if (ring === 2) {
        [0, 5, 9].forEach((s, i) => tone({ type: 'triangle', f0: 523.25 * Math.pow(2, s / 12), dur: 0.2, vol: 0.12, at: i * 0.08 }));
      } else if (ring === 3) {
        tone({ type: 'triangle', f0: 587.33, dur: 0.24, vol: 0.12 }); tone({ type: 'triangle', f0: 659.25, dur: 0.22, vol: 0.1, at: 0.09 });
      } else {
        tone({ type: 'triangle', f0: 330, f1: 247, dur: 0.3, vol: 0.14 }); tone({ type: 'triangle', f0: 247, f1: 175, dur: 0.38, vol: 0.12, at: 0.14 });
      }
    },
    // la glisse : un grondement continu qui suit la vitesse de la pierre, et le frottement des brosses par-dessus
    cslideStart() {
      if (!ensure() || muted || slide) return;
      const t0 = ctx.currentTime;
      const mk = (type, f, q) => {
        const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
        const flt = ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q;
        const g = ctx.createGain(); g.gain.value = 0;
        src.connect(flt); flt.connect(g); g.connect(sfxBus); src.start(t0, Math.random() * 0.5);
        return { src, flt, g };
      };
      const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
      lfo.type = 'sine'; lfo.frequency.value = 9; lfoG.gain.value = 0;
      const scrub = mk('bandpass', 2400, 1.0);
      lfo.connect(lfoG); lfoG.connect(scrub.g.gain); lfo.start(t0);
      slide = { rumble: mk('lowpass', 260, 0.7), scrub, lfo, lfoG, timer: 0 };
    },
    cslideSet(speed, brush) {
      if (!slide || !ctx) return;
      const now = ctx.currentTime, sp = Math.max(0, Math.min(1, (speed || 0) / 4)), b = Math.max(0, Math.min(1, brush || 0)) * (sp > 0.04 ? 1 : 0);
      slide.rumble.flt.frequency.setTargetAtTime(140 + 340 * sp, now, 0.06);
      slide.rumble.g.gain.setTargetAtTime(0.02 + 0.17 * sp, now, 0.06);
      slide.scrub.flt.frequency.setTargetAtTime(1900 + 1300 * sp, now, 0.06);
      slide.scrub.g.gain.setTargetAtTime(0.1 * b, now, 0.05);
      slide.lfo.frequency.setTargetAtTime(7 + 5 * sp, now, 0.1);
      slide.lfoG.gain.setTargetAtTime(0.07 * b, now, 0.05);
      clearTimeout(slide.timer);
      slide.timer = setTimeout(A.cslideStop, 400);                  // plus de nouvelles du jeu (onglet caché, partie quittée) : le grondement s'arrête tout seul
    },
    cslideStop() {
      if (!slide) return;
      const s = slide, now = ctx.currentTime;
      slide = null;
      clearTimeout(s.timer);
      [s.rumble, s.scrub].forEach((n) => { n.g.gain.cancelScheduledValues(now); n.g.gain.setTargetAtTime(0, now, 0.05); try { n.src.stop(now + 0.35); } catch (e) { /* déjà arrêté */ } });
      s.lfoG.gain.setTargetAtTime(0, now, 0.05);
      try { s.lfo.stop(now + 0.35); } catch (e) { /* déjà arrêté */ }
    },

    /** lance la liste de lecture d'un écran ('menu', 'bronze', 'silver', 'gold') ; ne la relance pas si elle joue déjà */
    musicStart(id) {
      wantMusic = true;
      const key = (MG.tunes && MG.tunes.lists[id]) || (MG.tracks && MG.tracks.lists[id]) ? id : 'menu';
      const changed = key !== listId;
      listId = key;
      if (!unlocked) return;
      if (recOn(key)) startMusic();                      // vraies pistes (le changement de liste se fait dans recorded.js)
      else if (!bag) startMusic(); else if (changed) restartList();
    },
    musicStop() { wantMusic = false; stopMusic(); if (MG.recorded) MG.recorded.stop(); },
    isMusicOn: () => !!bag || !!(MG.recorded && MG.recorded.isOn()),
  });
  const recOn = (key) => !!(MG.recorded && MG.recorded.usable(key));
  // aucune piste lisible pour cette liste (fichier absent, format refusé…) : la cornemuse synthétisée prend le relais
  if (MG.recorded) MG.recorded.onDead = () => { if (wantMusic && unlocked) startMusic(); };

  /* ---------- musique : airs de cornemuse synthétisés ----------
     Le chalumeau (une anche double) joue la mélodie sans jamais s'arrêter ni changer de volume, comme sur une vraie cornemuse :
     ce sont de petites notes d'agrément (coupures, doublés, grips…), glissées juste avant le temps, qui séparent les notes.
     Trois bourdons (un grave, deux ténors), tous accordés sur le la grave du chalumeau, ronflent sous la mélodie.
     Dans les niveaux, une grosse caisse et une caisse claire de bagad marquent la mesure.
     Les airs et les listes de lecture sont dans tunes.js. */
  const LA = 466.16;     // la grave du chalumeau : à peu près un si bémol, comme la plupart des cornemuses écossaises
  // gamme naturelle du chalumeau (intervalles justes : le do# et le fa# sont un peu plus bas qu'au piano)
  const RATIO = { G: 8 / 9, A: 1, B: 9 / 8, c: 5 / 4, d: 4 / 3, e: 3 / 2, f: 5 / 3, g: 16 / 9, a: 2 };
  const LOOKAHEAD = 0.5;           // secondes planifiées à l'avance
  const CHANTER_LEVEL = 0.2;
  const GRACE_SEC = 0.024;         // durée d'une note d'agrément

  let wantMusic = false, listId = 'menu', timer = null, bag = null;
  const lastSong = {};             // dernier air joué de chaque liste (pour changer d'air au retour)
  const seq = { ti: 0, ni: 0, di: 0, t0: 0, eighth: 0.25, song: null, hits: [], prevSecs: 0, epoch: 0, drumVol: 0 };

  /* ----- lecture de la notation ABC-lite (voir tunes.js) ----- */
  const songCache = {};
  function parseSong(id) {
    if (songCache[id]) return songCache[id];
    const def = MG.tunes && MG.tunes.songs[id];
    if (!def) return null;
    const src = Array.isArray(def.abc) ? def.abc.join(' ') : String(def.abc);
    const re = /\{([^}]*)\}|([GABcdefgaz])(\d*)(\/(\d*))?|(\|)/g;
    const notes = [], bars = [];
    let t = 0, barAt = 0, grace = [], m;
    while ((m = re.exec(src))) {
      if (m[6]) { if (t > barAt) { bars.push({ t: barAt, len: t - barAt }); barAt = t; } continue; }
      if (m[1] !== undefined) { grace = Array.from(m[1], (c) => RATIO[c]).filter(Boolean).map((r) => LA * r); continue; }
      const d = (m[3] ? +m[3] : 1) / (m[4] ? (m[5] ? +m[5] : 2) : 1);
      notes.push({ t, d, f: m[2] === 'z' ? 0 : LA * RATIO[m[2]], g: grace });
      grace = []; t += d;
    }
    if (t > barAt) bars.push({ t: barAt, len: t - barAt });
    return (songCache[id] = { def, notes, bars, total: t, drums: {} });
  }

  /* ----- percussions : placées d'après les barres de mesure de l'air ----- */
  const PATTERN = {
    '4/4': { main: [[0, 'k'], [2, 's'], [4, 'k'], [6, 's']], soft: [3, 7] },
    '3/4': { main: [[0, 'k'], [2, 's'], [4, 's']], soft: [3, 5] },
    '2/4': { main: [[0, 'k'], [2, 's']], soft: [3] },
    '6/8': { main: [[0, 'k'], [3, 's']], soft: [2, 5] },
  };
  function drumHits(song, level) {
    if (song.drums[level]) return song.drums[level];
    const meter = song.def.meter, per = (meter[0] * 8) / meter[1], pat = PATTERN[meter[0] + '/' + meter[1]], bars = song.bars, hits = [];
    if (pat && level > 0) {
      let count = 0;
      bars.forEach((b, i) => {
        const full = Math.abs(b.len - per) < 1e-6;
        // une mesure courte compte si elle complète la levée qui la suit, ou si c'est la dernière ; une levée n'a pas de temps fort
        const completes = !full && i + 1 < bars.length && Math.abs(b.len + bars[i + 1].len - per) < 1e-6;
        if (!(full || completes || i === bars.length - 1)) return;
        count++;
        pat.main.forEach(([off, k]) => { if (off < b.len - 1e-6) hits.push({ t: b.t + off, k }); });
        if (level >= 2) pat.soft.forEach((off) => { if (off < b.len - 1e-6) hits.push({ t: b.t + off, k: 'g' }); });
        if (level >= 3 && full && count % 4 === 0) for (let q = 0; q < 4; q++) hits.push({ t: b.t + per - 2 + q * 0.5, k: 'r' });
      });
    }
    hits.sort((x, y) => x.t - y.t);
    return (song.drums[level] = hits);
  }
  const DRUM_VOL = [0, 0.6, 0.85, 1];
  function drum(kind, at) {
    if (!bag || muted || !seq.drumVol) return;
    const v = seq.drumVol, rel = at - ctx.currentTime, bus = bag.drums;
    if (kind === 'k') {
      tone({ type: 'sine', f0: 125, f1: 48, dur: 0.22, vol: 0.5 * v, attack: 0.004, at: rel, bus });
    } else {
      const s = kind === 's' ? 1 : kind === 'r' ? 0.5 : 0.28, dur = kind === 's' ? 0.13 : kind === 'r' ? 0.055 : 0.07;
      noise({ type: 'bandpass', f0: 2100, q: 0.8, dur, vol: 0.34 * s * v, attack: 0.002, at: rel, bus });
      if (kind === 's') tone({ type: 'triangle', f0: 210, f1: 130, dur: 0.07, vol: 0.14 * v, attack: 0.002, at: rel, bus });
    }
  }

  /* ----- le chalumeau et les bourdons ----- */
  function reverbIR() {
    const sr = ctx.sampleRate, len = Math.floor(sr * 0.9), buf = ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        lp += (Math.random() * 2 - 1 - lp) * 0.5;                  // bruit adouci, pour une salle sans aigus durs
        d[i] = lp * Math.pow(1 - i / len, 2.6) * Math.min(1, i / 300);
      }
    }
    return buf;
  }

  function buildBag() {
    const t0 = ctx.currentTime, stops = [];
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t0);
    out.gain.linearRampToValueAtTime(1, t0 + 0.6);
    out.connect(musBus);
    const send = ctx.createGain(); send.gain.value = 0.26;
    const room = ctx.createConvolver(); room.buffer = reverbIR();
    out.connect(send); send.connect(room); room.connect(musBus);

    // chalumeau : deux anches un peu désaccordées (le « bagad »), filtrées pour le timbre nasillard
    const mix = ctx.createGain(); mix.gain.value = 0.5;
    const osc = [-5, 5].map((det) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = LA; o.detune.value = det;
      o.connect(mix); o.start(); stops.push(o);
      return o;
    });
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 220;
    const f1 = ctx.createBiquadFilter(); f1.type = 'peaking'; f1.frequency.value = 1150; f1.Q.value = 1.3; f1.gain.value = 7;
    const f2 = ctx.createBiquadFilter(); f2.type = 'peaking'; f2.frequency.value = 2700; f2.Q.value = 1.8; f2.gain.value = 4;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4400; lp.Q.value = 0.4;
    const gain = ctx.createGain(); gain.gain.value = 0.0001;
    mix.connect(hp); hp.connect(f1); f1.connect(f2); f2.connect(lp); lp.connect(gain); gain.connect(out);

    // bourdons : un grave (deux octaves sous le la du chalumeau) et deux ténors (une octave sous), légèrement désaccordés ;
    // une anche simple (comme une clarinette) donne surtout des harmoniques impaires : une onde carrée, adoucie par un filtre
    [[LA / 4, 0, 0.075, 520], [LA / 2, -3, 0.045, 1000], [LA / 2, 3, 0.045, 1000]].forEach(([f, det, v, cut]) => {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.detune.value = det;
      const flt = ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = cut; flt.Q.value = 0.9;
      const g = ctx.createGain(); g.gain.value = v;
      o.connect(flt); flt.connect(g); g.connect(out); o.start(); stops.push(o);
    });

    const drums = ctx.createGain(); drums.gain.value = 1; drums.connect(out);
    bag = { out, osc, gain, drums, stops };
  }

  function setPitch(f, t) { for (const o of bag.osc) o.frequency.setTargetAtTime(f, t, 0.0025); }

  function playNote(n, at, secs) {
    const g = bag.gain.gain;
    if (!n.f) { g.setTargetAtTime(0.0001, at, 0.012); seq.prevSecs = 0; return; }
    const ng = n.g.length;
    const gd = ng ? Math.min(GRACE_SEC, ((seq.prevSecs || 0.3) * 0.42) / ng) : 0;
    let t = at - ng * gd;
    // les notes d'agrément précèdent le temps, puis la note tombe pile dessus
    g.setTargetAtTime(CHANTER_LEVEL * (0.86 + 0.14 * ((n.f / LA - 0.89) / 1.11)), t - 0.003, 0.006);
    for (let i = 0; i < ng; i++, t += gd) setPitch(n.g[i], t);
    setPitch(n.f, at);
    seq.prevSecs = secs;
  }

  /* ----- le séquenceur : liste de lecture -> notes planifiées à l'avance ----- */
  function loadSong(i, at) {
    const list = MG.tunes.lists[listId];
    for (let k = 0; k < list.songs.length; k++) {
      const idx = (i + k) % list.songs.length, [id, bpm] = list.songs[idx], S = parseSong(id);
      if (!S) continue;
      seq.ti = idx; seq.song = S; seq.t0 = at; seq.ni = 0; seq.di = 0; seq.prevSecs = 0;
      seq.eighth = 60 / ((bpm || S.def.bpm) * (S.def.meter[1] === 8 ? 3 : 2));
      seq.drumVol = DRUM_VOL[list.drums] || 0;
      seq.hits = drumHits(S, list.drums);
      lastSong[listId] = idx;
      announce(id, at);
      return true;
    }
    return false;
  }

  function announce(id, at) {
    const def = MG.tunes.songs[id], epoch = seq.epoch;
    setTimeout(() => { if (bag && epoch === seq.epoch) MG.bus.emit('tune', { id, title: def.title, sub: def.sub }); }, Math.max(0, (at - ctx.currentTime) * 1000));
  }

  function pump(until) {
    for (let guard = 0; guard < 800 && seq.song; guard++) {
      const S = seq.song;
      const tn = seq.ni < S.notes.length ? seq.t0 + S.notes[seq.ni].t * seq.eighth : Infinity;
      const th = seq.di < seq.hits.length ? seq.t0 + seq.hits[seq.di].t * seq.eighth : Infinity;
      if (tn === Infinity && th === Infinity) {                   // fin de l'air : on enchaîne avec le suivant de la liste
        if (!loadSong(seq.ti + 1, seq.t0 + S.total * seq.eighth)) { seq.song = null; return; }
        continue;
      }
      const first = Math.min(tn, th), now = ctx.currentTime;
      if (first < now - 0.05) { seq.t0 += now + 0.03 - first; continue; }   // le navigateur a été figé un moment : on décale la suite
      if (first >= until) return;
      if (tn <= th) {
        const n = S.notes[seq.ni++];
        playNote(n, tn, n.d * seq.eighth);
      } else {
        drum(seq.hits[seq.di++].k, th);
      }
    }
  }

  function schedule() {
    if (ctx && bag && ctx.state === 'running') pump(ctx.currentTime + LOOKAHEAD);
  }

  function startIndex() {
    const n = MG.tunes.lists[listId].songs.length, last = lastSong[listId];
    return last === undefined ? 0 : (last + 1) % n;      // au retour sur un écran, on change d'air
  }

  /** démarre la musique de la liste courante : de vraies pistes si le navigateur sait les lire, sinon la cornemuse synthétisée */
  function startMusic() {
    if (recOn(listId)) {
      if (bag) stopMusic();                       // une liste synthétisée jouait encore : on la coupe
      MG.recorded.setMuted(muted);
      MG.recorded.start(listId);
      return;
    }
    if (MG.recorded) MG.recorded.stop();
    startSynth();
  }

  function startSynth() {
    if (!ensure() || bag || !MG.tunes) return;
    buildBag();
    seq.epoch++;
    if (!loadSong(startIndex(), ctx.currentTime + 0.2)) { stopMusic(); return; }
    timer = setInterval(schedule, 100);
    schedule();
  }

  /** change de liste : on coupe proprement les notes déjà planifiées et on repart du premier air de la nouvelle liste */
  function restartList() {
    const now = ctx.currentTime;
    seq.epoch++;
    bag.osc.forEach((o) => o.frequency.cancelScheduledValues(now));
    bag.gain.gain.cancelScheduledValues(now);
    bag.gain.gain.setTargetAtTime(0.0001, now, 0.03);
    bag.drums.gain.cancelScheduledValues(now);
    bag.drums.gain.setTargetAtTime(0, now, 0.02);
    bag.drums.gain.setTargetAtTime(1, now + 0.3, 0.02);
    if (!loadSong(startIndex(), now + 0.35)) stopMusic();
  }

  function stopMusic() {
    if (timer) { clearInterval(timer); timer = null; }
    seq.song = null; seq.epoch++;
    if (!bag) return;
    const b = bag; bag = null;
    const now = ctx.currentTime;
    b.out.gain.cancelScheduledValues(now);
    b.out.gain.setTargetAtTime(0.0001, now, 0.1);
    setTimeout(() => { b.stops.forEach((o) => { try { o.stop(); } catch (e) { /* déjà arrêté */ } }); try { b.out.disconnect(); } catch (e) { /* déjà détaché */ } }, 900);
  }

  // outils de test : rendu hors ligne et vérification des partitions
  A._debug = { parseSong, drumHits, pump, seq, RATIO, LA, get bag() { return bag; }, get listId() { return listId; }, get ctx() { return ctx; } };

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (unlocked) ctx.resume().catch(() => {});
  });
})();
