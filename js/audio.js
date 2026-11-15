/* Tiny procedural SFX — no asset downloads */
window.BogAudio = (() => {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function beep({ freq = 440, dur = 0.08, type = "square", vol = 0.4, slide = 0, delay = 0 }) {
    const c = ensure();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.1, vol = 0.2, filterFreq = 800 }) {
    const c = ensure();
    if (!c) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start();
  }

  const api = {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.22;
      return muted;
    },
    isMuted: () => muted,
    spit() {
      beep({ freq: 520, dur: 0.05, type: "triangle", vol: 0.18, slide: -180 });
    },
    hit() {
      beep({ freq: 220, dur: 0.04, type: "square", vol: 0.16, slide: -80 });
    },
    kill() {
      beep({ freq: 180, dur: 0.07, type: "sawtooth", vol: 0.14, slide: -120 });
      noise({ dur: 0.06, vol: 0.08, filterFreq: 600 });
    },
    pickup() {
      beep({ freq: 660, dur: 0.05, type: "sine", vol: 0.2, slide: 220 });
    },
    dash() {
      noise({ dur: 0.09, vol: 0.12, filterFreq: 1400 });
      beep({ freq: 300, dur: 0.08, type: "triangle", vol: 0.12, slide: 260 });
    },
    level() {
      beep({ freq: 440, dur: 0.08, type: "square", vol: 0.18 });
      beep({ freq: 554, dur: 0.08, type: "square", vol: 0.16, delay: 0.07 });
      beep({ freq: 659, dur: 0.12, type: "square", vol: 0.18, delay: 0.14 });
    },
    upgrade() {
      beep({ freq: 523, dur: 0.1, type: "triangle", vol: 0.2 });
      beep({ freq: 784, dur: 0.14, type: "triangle", vol: 0.18, delay: 0.09 });
    },
    hurt() {
      beep({ freq: 140, dur: 0.12, type: "sawtooth", vol: 0.22, slide: -60 });
    },
    boss() {
      beep({ freq: 90, dur: 0.25, type: "sawtooth", vol: 0.25, slide: -30 });
      beep({ freq: 120, dur: 0.2, type: "square", vol: 0.15, delay: 0.12 });
    },
    win() {
      [523, 659, 784, 1046].forEach((f, i) => beep({ freq: f, dur: 0.12, type: "triangle", vol: 0.18, delay: i * 0.09 }));
    },
    lose() {
      beep({ freq: 300, dur: 0.18, type: "triangle", vol: 0.18, slide: -200 });
      beep({ freq: 180, dur: 0.25, type: "sawtooth", vol: 0.14, delay: 0.12, slide: -80 });
    },
    ui() {
      beep({ freq: 480, dur: 0.04, type: "square", vol: 0.1 });
    },
    explode() {
      noise({ dur: 0.16, vol: 0.18, filterFreq: 500 });
      beep({ freq: 100, dur: 0.14, type: "sawtooth", vol: 0.16, slide: -50 });
    },
    combo(n) {
      beep({ freq: 400 + Math.min(400, n * 20), dur: 0.06, type: "square", vol: 0.14 });
    },
  };
  return api;
})();
