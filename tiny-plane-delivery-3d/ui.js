import { PLANES } from './plane.js';

const SAVE_KEY = 'tiny-plane-delivery-3d-v1';

/** Procedural Web Audio SFX + mute persistence. */
export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.propOsc = null;
    this.propGain = null;
    this.muted = false;
    this._loadMute();
  }

  _loadMute() {
    try {
      this.muted = localStorage.getItem(`${SAVE_KEY}:mute`) === '1';
    } catch {
      this.muted = false;
    }
  }

  setMuted(v) {
    this.muted = !!v;
    try {
      localStorage.setItem(`${SAVE_KEY}:mute`, this.muted ? '1' : '0');
    } catch { /* ignore */ }
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.22;
    if (this.propGain) this.propGain.gain.value = this.muted ? 0 : this._propVol;
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.22;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  unlock() {
    this.ensure();
  }

  _beep({ freq = 440, dur = 0.08, type = 'sine', vol = 0.35, slide = 0, delay = 0 }) {
    const c = this.ensure();
    if (!c || this.muted) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.03);
  }

  _noise({ dur = 0.1, vol = 0.15, filterFreq = 900 }) {
    const c = this.ensure();
    if (!c || this.muted) return;
    const n = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filterFreq;
    const g = c.createGain();
    g.gain.value = vol;
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start();
  }

  ui() {
    this._beep({ freq: 520, dur: 0.045, type: 'triangle', vol: 0.18 });
  }

  coin() {
    this._beep({ freq: 880, dur: 0.06, type: 'sine', vol: 0.22, slide: 200 });
    this._beep({ freq: 1320, dur: 0.08, type: 'sine', vol: 0.16, delay: 0.05 });
  }

  buy() {
    this._beep({ freq: 392, dur: 0.08, type: 'triangle', vol: 0.22 });
    this._beep({ freq: 523, dur: 0.09, type: 'triangle', vol: 0.2, delay: 0.07 });
    this._beep({ freq: 784, dur: 0.12, type: 'triangle', vol: 0.18, delay: 0.14 });
  }

  pickup() {
    this._beep({ freq: 600, dur: 0.07, type: 'sine', vol: 0.2, slide: 280 });
  }

  deliver() {
    [523, 659, 784, 1046].forEach((f, i) =>
      this._beep({ freq: f, dur: 0.11, type: 'triangle', vol: 0.18, delay: i * 0.08 }),
    );
  }

  boost() {
    this._noise({ dur: 0.12, vol: 0.12, filterFreq: 1600 });
    this._beep({ freq: 240, dur: 0.14, type: 'sawtooth', vol: 0.12, slide: 400 });
  }

  crash() {
    this._noise({ dur: 0.22, vol: 0.2, filterFreq: 500 });
    this._beep({ freq: 160, dur: 0.2, type: 'sawtooth', vol: 0.18, slide: -80 });
  }

  win() {
    this.deliver();
  }

  levelUp() {
    [523, 659, 784, 1046, 1318].forEach((f, i) =>
      this._beep({ freq: f, dur: 0.1, type: 'triangle', vol: 0.2, delay: i * 0.07 }),
    );
  }

  eventFanfare() {
    this._beep({ freq: 660, dur: 0.08, type: 'square', vol: 0.16 });
    this._beep({ freq: 880, dur: 0.1, type: 'square', vol: 0.18, delay: 0.08 });
    this._noise({ dur: 0.1, vol: 0.1, filterFreq: 1800 });
  }

  questComplete() {
    this._beep({ freq: 740, dur: 0.07, type: 'sine', vol: 0.2, slide: 200 });
    this._beep({ freq: 980, dur: 0.1, type: 'sine', vol: 0.18, delay: 0.06 });
  }

  /** Soft looping propeller / engine tone driven by throttle & speed. */
  setPropeller(intensity = 0) {
    const c = this.ensure();
    if (!c) return;
    if (!this.propOsc) {
      this.propOsc = c.createOscillator();
      this.propOsc.type = 'sawtooth';
      this.propGain = c.createGain();
      this.propFilter = c.createBiquadFilter();
      this.propFilter.type = 'lowpass';
      this.propFilter.frequency.value = 600;
      this.propOsc.connect(this.propFilter);
      this.propFilter.connect(this.propGain);
      this.propGain.connect(this.master);
      this.propGain.gain.value = 0;
      this.propOsc.start();
      this._propVol = 0;
    }
    const v = Math.max(0, Math.min(1, intensity));
    this._propVol = v * 0.07;
    const t = c.currentTime;
    this.propGain.gain.setTargetAtTime(this.muted ? 0 : this._propVol, t, 0.08);
    this.propOsc.frequency.setTargetAtTime(70 + v * 180, t, 0.08);
    this.propFilter.frequency.setTargetAtTime(400 + v * 900, t, 0.1);
  }

  dispose() {
    try {
      this.propOsc?.stop();
      this.ctx?.close();
    } catch { /* ignore */ }
    this.propOsc = null;
    this.ctx = null;
  }
}

/**
 * DOM UI: HUD, hangar, touch stick, onboarding, bonuses, floating text.
 */
export class GameUI {
  constructor({
    audio,
    onHangarAction,
    onAdAction,
    onBonusClaim,
    onStart,
    onResultContinue,
    getHangarState,
    onQuestClaim,
    onPauseToggle,
    onQualityChange,
  }) {
    this.audio = audio;
    this.onHangarAction = onHangarAction;
    this.onAdAction = onAdAction;
    this.onBonusClaim = onBonusClaim;
    this.onStart = onStart;
    this.onResultContinue = onResultContinue;
    this.getHangarState = getHangarState;
    this.onQuestClaim = onQuestClaim;
    this.onPauseToggle = onPauseToggle;
    this.onQualityChange = onQualityChange;

    this.els = {
      money: document.getElementById('money-value'),
      fuelFill: document.getElementById('fuel-fill'),
      speed: document.getElementById('speed-value'),
      mute: document.getElementById('btn-mute'),
      pauseBtn: document.getElementById('btn-pause'),
      hangarBtn: document.getElementById('btn-hangar'),
      hangarModal: document.getElementById('hangar-modal'),
      closeHangar: document.getElementById('btn-close-hangar'),
      tabPlanes: document.getElementById('tab-planes'),
      tabUpgrades: document.getElementById('tab-upgrades'),
      mission: document.getElementById('mission-banner'),
      missionText: document.getElementById('mission-text'),
      onboarding: document.getElementById('onboarding'),
      onboardingText: document.getElementById('onboarding-text'),
      floatLayer: document.getElementById('float-layer'),
      toast: document.getElementById('toast'),
      touch: document.getElementById('touch-controls'),
      stickBase: document.getElementById('stick-base'),
      stickKnob: document.getElementById('stick-knob'),
      btnThrottle: document.getElementById('btn-throttle'),
      btnNitro: document.getElementById('btn-nitro'),
      btnBrake: document.getElementById('btn-brake'),
      refuelAd: document.getElementById('btn-refuel-ad'),
      x2Ad: document.getElementById('btn-x2-ad'),
      bonusModal: document.getElementById('bonus-modal'),
      bonusTitle: document.getElementById('bonus-title'),
      bonusDesc: document.getElementById('bonus-desc'),
      bonusAmount: document.getElementById('bonus-amount'),
      claimBonus: document.getElementById('btn-claim-bonus'),
      claimBonusX2: document.getElementById('btn-claim-bonus-x2'),
      resultModal: document.getElementById('result-modal'),
      resultTitle: document.getElementById('result-title'),
      resultDesc: document.getElementById('result-desc'),
      resultPay: document.getElementById('result-pay'),
      resultContinue: document.getElementById('btn-result-continue'),
      resultX2: document.getElementById('btn-result-x2'),
      splash: document.getElementById('splash'),
      start: document.getElementById('btn-start'),
      canvas: document.getElementById('game-canvas'),
      xpLevel: document.getElementById('xp-level'),
      xpFill: document.getElementById('xp-fill'),
      xpLabel: document.getElementById('xp-label'),
      quest: document.getElementById('quest-widget'),
      questTitle: document.getElementById('quest-title'),
      questDesc: document.getElementById('quest-desc'),
      questFill: document.getElementById('quest-fill'),
      questCount: document.getElementById('quest-count'),
      questReward: document.getElementById('quest-reward'),
      questClaimRow: document.getElementById('quest-claim-row'),
      eventBanner: document.getElementById('event-banner'),
      levelup: document.getElementById('levelup'),
      levelupNum: document.getElementById('levelup-num'),
      levelupTier: document.getElementById('levelup-tier'),
      levelupReward: document.getElementById('levelup-reward'),
      pauseModal: document.getElementById('pause-modal'),
      resume: document.getElementById('btn-resume'),
      pauseHangar: document.getElementById('btn-pause-hangar'),
    };

    this.touchInput = { pitch: 0, roll: 0, yaw: 0, throttle: 0, nitro: false, brake: false };
    this._stickId = null;
    this._listeners = [];
    this._toastTimer = null;
    this._eventTimer = null;
    this._levelTimer = null;
    this._onboardingDone = false;
    this.pendingResultPay = 0;
    this._questReady = false;
    this._questClaiming = false;
    this.quality = 'high';

    this._bind();
    this._detectTouch();
    this._syncMuteBtn();
    this._preventCanvasContext();
    this._syncQualityButtons();
  }

  _on(el, type, fn, opts) {
    if (!el) return;
    el.addEventListener(type, fn, opts);
    this._listeners.push({ el, type, fn, opts });
  }

  _bind() {
    this._on(this.els.mute, 'click', () => {
      this.audio.toggleMute();
      this._syncMuteBtn();
      this.audio.ui();
    });

    this._on(this.els.hangarBtn, 'click', () => {
      this.audio.ui();
      this.openHangar();
    });
    this._on(this.els.closeHangar, 'click', () => {
      this.audio.ui();
      this.closeHangar();
    });
    // Click backdrop to close
    this._on(this.els.hangarModal, 'click', (e) => {
      if (e.target === this.els.hangarModal) {
        this.audio.ui();
        this.closeHangar();
      }
    });

    document.querySelectorAll('.tab').forEach((tab) => {
      this._on(tab, 'click', () => {
        this.audio.ui();
        document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
        tab.classList.add('active');
        const name = tab.dataset.tab;
        this.els.tabPlanes.classList.toggle('hidden', name !== 'planes');
        this.els.tabUpgrades.classList.toggle('hidden', name !== 'upgrades');
      });
    });

    this._on(this.els.start, 'click', () => {
      this.audio.unlock();
      this.audio.ui();
      this.els.splash.classList.add('hidden');
      this.onStart?.();
    });

    this._on(this.els.refuelAd, 'click', () => {
      this.audio.ui();
      this.onAdAction?.('refuel');
    });
    this._on(this.els.x2Ad, 'click', () => {
      this.audio.ui();
      this.onAdAction?.('x2');
    });

    this._on(this.els.claimBonus, 'click', () => {
      this.audio.ui();
      this.onBonusClaim?.(false);
    });
    this._on(this.els.claimBonusX2, 'click', () => {
      this.audio.ui();
      this.onBonusClaim?.(true);
    });

    this._on(this.els.resultContinue, 'click', () => {
      this.audio.ui();
      this.hideResult();
      this.onResultContinue?.(false);
    });
    this._on(this.els.resultX2, 'click', () => {
      this.audio.ui();
      this.onAdAction?.('resultX2');
    });

    this._on(this.els.pauseBtn, 'click', () => {
      this.audio.ui();
      this.onPauseToggle?.();
    });
    this._on(this.els.resume, 'click', () => {
      this.audio.ui();
      this.hidePause();
      this.onPauseToggle?.(false);
    });
    this._on(this.els.pauseHangar, 'click', () => {
      this.audio.ui();
      this.hidePause();
      // Clear userPaused so closing hangar does not leave the sim frozen.
      this.onPauseToggle?.(false);
      this.openHangar();
    });
    this._on(this.els.pauseModal, 'click', (e) => {
      if (e.target === this.els.pauseModal) {
        this.audio.ui();
        this.hidePause();
        this.onPauseToggle?.(false);
      }
    });

    this._on(this.els.quest, 'click', (e) => {
      if (!this._questReady || this._questClaiming) return;
      this.audio.ui();
      this._questClaiming = true;
      this._questReady = false;
      this.els.quest.classList.remove('ready');
      this.els.questClaimRow?.classList.add('hidden');
      const wantX2 = e.target?.classList?.contains('quest-x2') || e.clientX > this.els.quest.getBoundingClientRect().right - 70;
      Promise.resolve(this.onQuestClaim?.(wantX2)).finally(() => {
        this._questClaiming = false;
      });
    });

    document.querySelectorAll('.quality-btn').forEach((btn) => {
      this._on(btn, 'click', () => {
        this.audio.ui();
        this.setQuality(btn.dataset.quality);
        this.onQualityChange?.(this.quality);
      });
    });

    this._bindTouchButtons();
    this._bindStick();
  }

  _preventCanvasContext() {
    const block = (e) => {
      e.preventDefault();
    };
    this._on(this.els.canvas, 'contextmenu', block);
    this._on(document.body, 'contextmenu', block);
    this._on(document.body, 'selectstart', block);
  }

  _detectTouch() {
    const coarse = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (coarse) this.els.touch.classList.add('visible');
  }

  _bindTouchButtons() {
    const hold = (btn, key, isBool) => {
      const down = (e) => {
        e.preventDefault();
        btn.classList.add('active');
        if (isBool) this.touchInput[key] = true;
        else this.touchInput[key] = 1;
        this.markOnboardingDone();
      };
      const up = (e) => {
        e.preventDefault();
        btn.classList.remove('active');
        if (isBool) this.touchInput[key] = false;
        else this.touchInput[key] = 0;
      };
      this._on(btn, 'pointerdown', down);
      this._on(btn, 'pointerup', up);
      this._on(btn, 'pointerleave', up);
      this._on(btn, 'pointercancel', up);
    };
    hold(this.els.btnThrottle, 'throttle', false);
    hold(this.els.btnNitro, 'nitro', true);
    hold(this.els.btnBrake, 'brake', true);
  }

  _bindStick() {
    const base = this.els.stickBase;
    const knob = this.els.stickKnob;
    if (!base || !knob) return;
    const max = 42;

    const move = (e) => {
      if (this._stickId !== e.pointerId) return;
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const len = Math.hypot(dx, dy) || 1;
      if (len > max) {
        dx = (dx / len) * max;
        dy = (dy / len) * max;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touchInput.roll = dx / max;
      this.touchInput.pitch = dy / max;
      this.touchInput.yaw = dx / max * 0.35;
      this.markOnboardingDone();
    };

    const up = (e) => {
      if (this._stickId !== e.pointerId) return;
      this._stickId = null;
      knob.style.transform = 'translate(0, 0)';
      this.touchInput.roll = 0;
      this.touchInput.pitch = 0;
      this.touchInput.yaw = 0;
      try {
        base.releasePointerCapture(e.pointerId);
      } catch { /* ignore */ }
    };

    this._on(base, 'pointerdown', (e) => {
      e.preventDefault();
      this._stickId = e.pointerId;
      base.setPointerCapture(e.pointerId);
      move(e);
    });
    this._on(base, 'pointermove', move);
    this._on(base, 'pointerup', up);
    this._on(base, 'pointercancel', up);
  }

  _syncMuteBtn() {
    this.els.mute.textContent = this.audio.muted ? '🔇' : '🔊';
    this.els.mute.setAttribute('aria-pressed', this.audio.muted ? 'true' : 'false');
  }

  updateHud({ money, fuel, maxFuel, speed }) {
    this.els.money.textContent = Math.floor(money);
    const pct = Math.max(0, Math.min(1, fuel / maxFuel));
    this.els.fuelFill.style.width = `${pct * 100}%`;
    this.els.fuelFill.classList.toggle('low', pct < 0.25);
    this.els.speed.textContent = Math.round(speed * 3.6);
  }

  setMission(text) {
    if (!text) {
      this.els.mission.classList.add('hidden');
      return;
    }
    this.els.missionText.textContent = text;
    this.els.mission.classList.remove('hidden');
  }

  showToast(text, ms = 1600) {
    this.els.toast.textContent = text;
    this.els.toast.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.els.toast.classList.add('hidden'), ms);
  }

  floatText(text, xPct = 50, yPct = 45, kind = '') {
    const el = document.createElement('div');
    el.className = `float-text ${kind}`.trim();
    el.textContent = text;
    el.style.left = `${xPct}%`;
    el.style.top = `${yPct}%`;
    this.els.floatLayer.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  showOnboarding(text) {
    if (this._onboardingDone) return;
    this.els.onboardingText.textContent = text;
    this.els.onboarding.classList.remove('hidden');
  }

  markOnboardingDone() {
    if (this._onboardingDone) return;
    this._onboardingDone = true;
    this.els.onboarding.classList.add('hidden');
  }

  isOnboardingDone() {
    return this._onboardingDone;
  }

  setOnboardingDone(v) {
    this._onboardingDone = !!v;
    if (v) this.els.onboarding.classList.add('hidden');
  }

  openHangar(state) {
    const data = state || this.getHangarState?.();
    if (data) this.renderHangar(data);
    this.els.hangarModal.classList.remove('hidden');
  }

  closeHangar() {
    this.els.hangarModal.classList.add('hidden');
  }

  isHangarOpen() {
    return !this.els.hangarModal.classList.contains('hidden');
  }

  renderHangar(state) {
    const { money, ownedPlanes, equipped, upgrades, level = 1 } = state;

    this.els.tabPlanes.innerHTML = '';
    for (const p of PLANES) {
      const owned = ownedPlanes.includes(p.id);
      const equippedNow = equipped === p.id;
      const locked = (p.unlockLevel || 1) > level;
      const item = document.createElement('div');
      item.className = `shop-item${owned ? ' owned' : ''}${equippedNow ? ' equipped' : ''}`;
      item.innerHTML = `
        <div class="shop-emoji">${p.emoji}</div>
        <div class="shop-meta">
          <h3>${p.name}</h3>
          <p>${locked ? `🔒 Открывается с ур. ${p.unlockLevel}` : p.desc}</p>
        </div>
        <button type="button" class="shop-buy"></button>
      `;
      const btn = item.querySelector('.shop-buy');
      if (locked && !owned) {
        btn.textContent = `Ур.${p.unlockLevel}`;
        btn.disabled = true;
      } else if (equippedNow) {
        btn.textContent = 'Выбран';
        btn.disabled = true;
        btn.classList.add('owned-btn');
      } else if (owned) {
        btn.textContent = 'Взять';
        btn.classList.add('owned-btn');
        btn.addEventListener('click', () => this.onHangarAction?.({ type: 'equip', id: p.id }));
      } else {
        btn.textContent = `${p.price}🪙`;
        btn.disabled = money < p.price;
        btn.addEventListener('click', () => this.onHangarAction?.({ type: 'buyPlane', id: p.id }));
      }
      this.els.tabPlanes.appendChild(item);
    }

    const rows = [
      ['💨', 'Скорость', 'speed', `Ур. ${upgrades.speed || 0} → +10% макс. скорость`],
      ['⛽', 'Топливо', 'fuel', `Ур. ${upgrades.fuel || 0} → +28 бак`],
      ['🎛️', 'Управление', 'handling', `Ур. ${upgrades.handling || 0} → +8% манёвренность`, 2],
      ['⚡', 'Нитро', 'nitro', `Ур. ${upgrades.nitro || 0} → сильнее ускорение`, 4],
      ['📦', 'Грузовой бонус', 'cargo', `Ур. ${upgrades.cargo || 0} → +8% оплата рейса`, 7],
    ];
    this.els.tabUpgrades.innerHTML = '';
    for (const [emoji, title, id, desc, needLevel = 1] of rows) {
      const locked = level < needLevel;
      const cost = upgradeCost(upgrades[id] || 0);
      const item = this._upgradeRow(
        emoji,
        title,
        locked ? `🔒 Нужен ур. ${needLevel}` : desc,
        locked ? `Ур.${needLevel}` : `${cost}🪙`,
        locked ? true : money < cost,
        () => this.onHangarAction?.({ type: 'upgrade', id }),
      );
      this.els.tabUpgrades.appendChild(item);
    }
  }

  _upgradeRow(emoji, title, desc, label, disabled, onBuy) {
    const item = document.createElement('div');
    item.className = 'shop-item';
    item.innerHTML = `
      <div class="shop-emoji">${emoji}</div>
      <div class="shop-meta"><h3>${title}</h3><p>${desc}</p></div>
      <button type="button" class="shop-buy">${label}</button>
    `;
    const btn = item.querySelector('.shop-buy');
    btn.disabled = !!disabled;
    if (!disabled) btn.addEventListener('click', onBuy);
    return item;
  }

  updateXp({ level, xp, need, tierLabel }) {
    if (this.els.xpLevel) this.els.xpLevel.textContent = `Ур. ${level}`;
    if (this.els.xpFill) this.els.xpFill.style.width = `${Math.min(100, (xp / need) * 100)}%`;
    if (this.els.xpLabel) this.els.xpLabel.textContent = `${Math.floor(xp)} / ${need} XP · ${tierLabel || ''}`;
  }

  updateQuest({ title, desc, current, target, reward, ready, doneAll }) {
    if (!this.els.quest) return;
    if (doneAll) {
      this.els.quest.classList.add('hidden');
      return;
    }
    this.els.quest.classList.remove('hidden');
    this.els.questTitle.textContent = title;
    this.els.questDesc.textContent = desc;
    this.els.questReward.textContent = `+${reward}🪙`;
    const pct = target ? Math.min(100, (current / target) * 100) : 0;
    this.els.questFill.style.width = `${pct}%`;
    this.els.questCount.textContent = `${current}/${target}`;
    this._questReady = !!ready;
    this.els.quest.classList.toggle('ready', !!ready);
    this.els.questClaimRow.classList.toggle('hidden', !ready);
  }

  showEventBanner(text, ms = 2800) {
    if (!this.els.eventBanner) return;
    this.els.eventBanner.textContent = text;
    this.els.eventBanner.classList.remove('hidden');
    clearTimeout(this._eventTimer);
    this._eventTimer = setTimeout(() => this.els.eventBanner.classList.add('hidden'), ms);
  }

  showLevelUp({ level, tier, reward }) {
    if (!this.els.levelup) return;
    this.els.levelupNum.textContent = String(level);
    this.els.levelupTier.textContent = tier || '';
    this.els.levelupReward.textContent = `+${reward} 🪙`;
    this.els.levelup.classList.remove('hidden');
    clearTimeout(this._levelTimer);
    this._levelTimer = setTimeout(() => this.els.levelup.classList.add('hidden'), 2200);
  }

  showPause() {
    this.els.pauseModal?.classList.remove('hidden');
    this._syncQualityButtons();
  }

  hidePause() {
    this.els.pauseModal?.classList.add('hidden');
  }

  isPauseOpen() {
    return this.els.pauseModal && !this.els.pauseModal.classList.contains('hidden');
  }

  setQuality(q) {
    this.quality = q === 'low' ? 'low' : 'high';
    this._syncQualityButtons();
    try {
      localStorage.setItem(`${SAVE_KEY}:quality`, this.quality);
    } catch { /* ignore */ }
  }

  loadQuality() {
    try {
      const q = localStorage.getItem(`${SAVE_KEY}:quality`);
      if (q === 'low' || q === 'high') this.quality = q;
    } catch { /* ignore */ }
    this._syncQualityButtons();
    return this.quality;
  }

  _syncQualityButtons() {
    document.querySelectorAll('.quality-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.quality === this.quality);
    });
  }

  showBonus({ title, desc, amount }) {
    this.els.bonusTitle.textContent = title;
    this.els.bonusDesc.textContent = desc;
    this.els.bonusAmount.textContent = `+${amount} 🪙`;
    this.els.bonusModal.classList.remove('hidden');
    this._bonusAmount = amount;
    this._bonusClaimed = false;
    this.els.claimBonus.disabled = false;
    this.els.claimBonusX2.disabled = false;
  }

  hideBonus() {
    this.els.bonusModal.classList.add('hidden');
  }

  isBonusOpen() {
    return !this.els.bonusModal.classList.contains('hidden');
  }

  isResultOpen() {
    return !this.els.resultModal.classList.contains('hidden');
  }

  getBonusAmount() {
    return this._bonusAmount || 0;
  }

  beginBonusClaim() {
    if (this._bonusClaimed) return false;
    this._bonusClaimed = true;
    this.els.claimBonus.disabled = true;
    this.els.claimBonusX2.disabled = true;
    return true;
  }

  releaseBonusClaim() {
    this._bonusClaimed = false;
    this.els.claimBonus.disabled = false;
    this.els.claimBonusX2.disabled = false;
  }

  showResult({ title, desc, pay, allowX2 }) {
    this.pendingResultPay = pay;
    this.els.resultTitle.textContent = title;
    this.els.resultDesc.textContent = desc;
    this.els.resultPay.textContent = `+${pay} 🪙`;
    this.els.resultX2.classList.toggle('hidden', !allowX2);
    this.els.resultModal.classList.remove('hidden');
    this.els.x2Ad.classList.toggle('hidden', !allowX2);
  }

  hideResult() {
    this.els.resultModal.classList.add('hidden');
    this.els.x2Ad.classList.add('hidden');
  }

  setX2Visible(v) {
    this.els.x2Ad.classList.toggle('hidden', !v);
  }

  dispose() {
    clearTimeout(this._toastTimer);
    clearTimeout(this._eventTimer);
    clearTimeout(this._levelTimer);
    for (const { el, type, fn, opts } of this._listeners) {
      el.removeEventListener(type, fn, opts);
    }
    this._listeners.length = 0;
  }
}

export function upgradeCost(level) {
  // First upgrade ~50–60 — reachable in ~30–40s (1 delivery).
  return Math.round(55 * Math.pow(1.55, level));
}

export function defaultSave() {
  return {
    money: 40,
    ownedPlanes: ['cropduster'],
    equipped: 'cropduster',
    upgrades: { speed: 0, fuel: 0, handling: 0, nitro: 0, cargo: 0 },
    deliveries: 0,
    tutorialDone: false,
    lastDaily: 0,
    lastVisit: Date.now(),
    totalEarned: 0,
    level: 1,
    xp: 0,
    questIndex: 0,
    upgradesBought: 0,
    ringsHit: 0,
    softLandings: 0,
    tricks: 0,
    cratesCollected: 0,
    goldRushes: 0,
    vipDeliveries: 0,
    graphicsQuality: 'high',
  };
}

export { SAVE_KEY };
