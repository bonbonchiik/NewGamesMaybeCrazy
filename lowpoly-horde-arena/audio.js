import { PlatformSDK } from './platform.js';

/**
 * Procedural Web Audio synthesizer — soft casual SFX.
 */
export class AudioBus {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = PlatformSDK.getItem('muted', false) === true;
    this._unlocked = false;
  }

  async unlock() {
    if (this._unlocked) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(this.ctx.destination);
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this._unlocked = true;
  }

  setMuted(m) {
    this.muted = !!m;
    PlatformSDK.setItem('muted', this.muted);
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.55;
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _t() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  _tone(freq, dur, type = 'sine', gain = 0.12, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t = this._t();
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, gain = 0.08, filterFreq = 1200) {
    if (!this.ctx || this.muted) return;
    const t = this._t();
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  uiClick() {
    this._tone(660, 0.06, 'triangle', 0.07);
    this._tone(990, 0.08, 'sine', 0.04);
  }

  coin() {
    this._tone(880, 0.07, 'square', 0.05);
    this._tone(1320, 0.1, 'sine', 0.06, 200);
  }

  xp() {
    this._tone(520, 0.08, 'sine', 0.05);
    this._tone(780, 0.12, 'triangle', 0.04, 120);
  }

  buy() {
    this._tone(392, 0.08, 'triangle', 0.08);
    this._tone(523, 0.1, 'triangle', 0.07);
    this._tone(784, 0.14, 'sine', 0.06);
  }

  shoot(kind = 'pistol') {
    const map = {
      pistol: () => { this._noise(0.05, 0.1, 2200); this._tone(180, 0.06, 'square', 0.06, -80); },
      shotgun: () => { this._noise(0.12, 0.16, 900); this._tone(90, 0.1, 'sawtooth', 0.08, -40); },
      smg: () => { this._noise(0.03, 0.07, 2600); this._tone(240, 0.04, 'square', 0.04, -50); },
      rifle: () => { this._noise(0.04, 0.09, 2800); this._tone(220, 0.05, 'square', 0.05, -60); },
      crossbow: () => { this._tone(320, 0.08, 'triangle', 0.07, -100); this._noise(0.04, 0.05, 1400); },
      flamethrower: () => { this._noise(0.08, 0.07, 600); },
      freeze: () => { this._tone(880, 0.06, 'sine', 0.05, 200); this._noise(0.05, 0.04, 3000); },
      sniper: () => { this._noise(0.08, 0.14, 1800); this._tone(110, 0.12, 'sawtooth', 0.08, -40); },
      rocket: () => { this._noise(0.1, 0.12, 700); this._tone(70, 0.18, 'sawtooth', 0.1, -30); },
      laser: () => { this._tone(1200, 0.07, 'square', 0.05, -400); },
      plasma: () => { this._tone(180, 0.1, 'sawtooth', 0.07, 80); this._noise(0.06, 0.08, 900); },
      grenade: () => { this._noise(0.09, 0.1, 800); this._tone(90, 0.12, 'triangle', 0.07, -30); },
      minigun: () => { this._noise(0.03, 0.07, 3200); this._tone(260, 0.03, 'square', 0.04, -40); },
    };
    (map[kind] || map.pistol)();
  }

  eventFanfare() {
    this._tone(523, 0.12, 'triangle', 0.09);
    this._tone(784, 0.16, 'sine', 0.08, 60);
    this._noise(0.08, 0.06, 2000);
  }

  levelUp() {
    [392, 523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.16, 'triangle', 0.09), i * 70);
    });
  }

  questComplete() {
    this._tone(660, 0.1, 'sine', 0.08);
    this._tone(880, 0.14, 'triangle', 0.07, 120);
  }

  hit() {
    this._tone(140, 0.05, 'square', 0.05, -60);
  }

  explosion() {
    this._noise(0.35, 0.22, 400);
    this._tone(55, 0.4, 'sawtooth', 0.12, -20);
  }

  waveClear() {
    this._tone(440, 0.12, 'triangle', 0.08);
    this._tone(554, 0.14, 'triangle', 0.07);
    this._tone(659, 0.22, 'sine', 0.08);
  }

  death() {
    this._tone(220, 0.2, 'sawtooth', 0.1, -120);
    this._tone(110, 0.35, 'triangle', 0.08, -40);
  }

  win() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.18, 'triangle', 0.08), i * 90);
    });
  }

  daily() {
    this._tone(600, 0.1, 'sine', 0.07);
    this._tone(900, 0.15, 'triangle', 0.08, 100);
  }

  hurt() {
    this._noise(0.08, 0.1, 500);
    this._tone(160, 0.1, 'sawtooth', 0.07, -80);
  }
}

export const audio = new AudioBus();
