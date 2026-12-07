/* Micheline — sons et musique synthétisés (aucun fichier audio). Tout démarre au premier geste. */
(function () {
  'use strict';
  const MG = window.MG;

  let ctx = null, master = null, sfxBus = null, musBus = null, noiseBuf = null, vibGain = null;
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
      musBus = ctx.createGain(); musBus.gain.value = 0.6; musBus.connect(master);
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
      if (!c) return;
      if (c.state === 'suspended') c.resume().catch(() => {});
      if (!unlocked) { unlocked = true; if (wantMusic) startMusic(); }
    },
    isMuted: () => muted,
    setMuted(b) {
      muted = !!b;
      MG.store.set('muted', muted);
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.85, ctx.currentTime, 0.03);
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
    tick() { tone({ type: 'square', f0: 520, dur: 0.07, vol: 0.07 }); },
    go() { tone({ type: 'square', f0: 784, dur: 0.18, vol: 0.09 }); tone({ type: 'triangle', f0: 1175, dur: 0.22, vol: 0.12, at: 0.06 }); },
    ui() { tone({ type: 'square', f0: 640, f1: 420, dur: 0.05, vol: 0.07 }); },
    nav() { tone({ type: 'sine', f0: 920, f1: 780, dur: 0.045, vol: 0.06 }); },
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

    musicStart(bpm) { wantMusic = true; if (bpm) tempo = bpm; if (unlocked) startMusic(); },
    musicStop() { wantMusic = false; stopMusic(); },
  });

  /* ---------- musique : gavotte inventée en ré dorien, biniou + bombarde de synthèse ---------- */
  const MEL = ('74 74 77 79 81 81 79 77 | 76 76 79 81 83 81 79 76 | 74 74 77 79 81 84 83 81 | 79 77 76 77 74 0 74 0 |' +
    ' 81 81 84 86 84 81 79 81 | 83 83 86 88 86 83 81 79 | 81 79 77 79 81 84 81 77 | 79 76 77 76 74 0 0 0')
    .split(/[\s|]+/).filter(Boolean).map(Number);
  const BASS = [38, 43, 38, 43, 45, 43, 45, 38];
  let wantMusic = false, tempo = 108, step = 0, nextT = 0, timer = null, drone = null;

  function lead(f, t, dur) {
    for (const det of [0, 5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      osc.detune.value = det;
      if (vibGain) vibGain.connect(osc.detune);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 2300; lp.Q.value = 0.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.02);
      g.gain.setValueAtTime(0.04, t + dur * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(lp); lp.connect(g); g.connect(musBus);
      osc.start(t); osc.stop(t + dur + 0.03);
    }
  }
  function bass(f, t, dur) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(musBus);
    osc.start(t); osc.stop(t + dur + 0.03);
  }
  function hat(t) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    src.connect(f); f.connect(g); g.connect(musBus);
    src.start(t, Math.random() * 0.5); src.stop(t + 0.06);
  }
  function kick(t) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.12);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g); g.connect(musBus);
    osc.start(t); osc.stop(t + 0.2);
  }

  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    const spb = 60 / tempo / 2;
    if (nextT < ctx.currentTime - 0.5) nextT = ctx.currentTime + 0.05;
    while (nextT < ctx.currentTime + 0.3) {
      if (!muted) {
        const bar = (step / 8) | 0, k = step % 8, m = MEL[step];
        if (m) lead(mtof(m), nextT, spb * 0.94);
        if (k === 0) bass(mtof(BASS[bar]), nextT, spb * 3.6);
        if (k === 4) bass(mtof(BASS[bar] + 7), nextT, spb * 3.2);
        if (k % 2 === 1) hat(nextT);
        if (k === 0 || k === 4) kick(nextT);
      }
      nextT += spb;
      step = (step + 1) % MEL.length;
    }
  }

  function startMusic() {
    if (!ensure() || timer) return;
    if (!vibGain) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5.2;
      vibGain = ctx.createGain();
      vibGain.gain.value = 9;
      lfo.connect(vibGain);
      lfo.start();
    }
    // bourdon du biniou
    drone = [];
    for (const f of [73.42, 110]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
      const g = ctx.createGain(); g.gain.value = 0.05;
      o.connect(lp); lp.connect(g); g.connect(musBus);
      o.start();
      drone.push(o);
    }
    step = 0;
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(schedule, 80);
  }

  function stopMusic() {
    if (timer) { clearInterval(timer); timer = null; }
    if (drone) { drone.forEach((o) => { try { o.stop(); } catch (e) { /* déjà arrêté */ } }); drone = null; }
  }

  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {});
    else if (unlocked) ctx.resume().catch(() => {});
  });
})();
