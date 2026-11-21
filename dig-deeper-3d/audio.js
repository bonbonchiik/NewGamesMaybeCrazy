/**
 * Процедурный синтезатор на Web Audio API.
 */
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._unlocked = false;
  }

  init(muted = false) {
    this.muted = muted;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = muted ? 0 : 0.35;
      this.master.connect(this.ctx.destination);
    }
  }

  async unlock() {
    if (!this.ctx) this.init(this.muted);
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        /* ignore */
      }
    }
    this._unlocked = true;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.02);
    }
  }

  _env(gain, t, a = 0.01, d = 0.15, peak = 0.2) {
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  _tone(freq, duration, type = 'sine', peak = 0.18, detune = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (detune) osc.detune.setValueAtTime(detune, t);
    this._env(gain, t, 0.01, duration, peak);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  }

  _noise(duration = 0.08, peak = 0.12) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    this._env(gain, t, 0.005, duration, peak);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t);
    src.stop(t + duration + 0.02);
  }

  uiClick() {
    this._tone(880, 0.06, 'triangle', 0.08);
    this._tone(1320, 0.05, 'sine', 0.05);
  }

  digHit() {
    this._noise(0.06, 0.14);
    this._tone(140 + Math.random() * 40, 0.08, 'square', 0.07);
  }

  digBreak() {
    this._noise(0.12, 0.18);
    this._tone(220, 0.12, 'sawtooth', 0.08);
    this._tone(90, 0.16, 'sine', 0.1);
  }

  collect() {
    this._tone(660, 0.08, 'sine', 0.1);
    this._tone(990, 0.1, 'triangle', 0.08);
  }

  coins() {
    const base = 523.25;
    [0, 4, 7].forEach((semi, i) => {
      setTimeout(() => {
        this._tone(base * (2 ** (semi / 12)), 0.12, 'sine', 0.1);
      }, i * 55);
    });
  }

  upgrade() {
    [392, 494, 587, 784].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.14, 'triangle', 0.11), i * 70);
    });
  }

  teleport() {
    this._tone(300, 0.25, 'sine', 0.12);
    this._tone(600, 0.3, 'triangle', 0.08);
  }

  jetpack() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t);
    osc.frequency.linearRampToValueAtTime(140, t + 0.12);
    gain.gain.setValueAtTime(0.04, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  backpackFull() {
    this._tone(240, 0.15, 'square', 0.09);
    this._tone(180, 0.2, 'sine', 0.08);
  }

  reward() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.18, 'sine', 0.12), i * 80);
    });
  }

  daily() {
    [440, 554, 659, 880].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.16, 'triangle', 0.1), i * 90);
    });
  }

  eventFanfare() {
    [392, 523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.14, i % 2 ? 'triangle' : 'sine', 0.12), i * 70);
    });
    this._noise(0.08, 0.08);
  }

  levelUp() {
    [523, 659, 784, 988, 1318].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.2, 'sine', 0.13), i * 85);
    });
  }

  questComplete() {
    [587, 740, 880].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.15, 'triangle', 0.11), i * 90);
    });
  }
}
