/**
 * UI, economy, audio, retention and PlatformSDK for PowerWash 3D Lite.
 */

const SAVE_KEY = 'powerwash3d_lite_v1';

/** Central place to wire CrazyGames / Yandex Games SDKs before publish. */
export const PlatformSDK = {
  ready: false,
  name: 'local',

  async init() {
    // Hook point: detect CrazyGames / YaGames and initialize.
    // Example:
    // if (window.CrazyGames?.SDK) { await window.CrazyGames.SDK.init(); this.name = 'crazygames'; }
    // if (window.YaGames) { const ysdk = await window.YaGames.init(); this.ysdk = ysdk; this.name = 'yandex'; }
    this.ready = true;
    return this;
  },

  async showRewarded(placement = 'rewarded') {
    // Returns true if reward should be granted.
    // CrazyGames: await SDK.ad.requestAd('rewarded', listeners)
    // Yandex: await ysdk.adv.showRewardedVideo({ callbacks })
    void placement;
    await wait(650);
    return true;
  },

  async showInterstitial(placement = 'interstitial') {
    void placement;
    await wait(400);
    return true;
  },

  save(data) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    } catch (_) {
      /* quota / private mode */
    }
  },

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  },

  clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch (_) {
      /* ignore */
    }
  },
};

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** Balanced so first upgrades arrive ~30–40s of washing. */
export const SHOP_ITEMS = [
  {
    id: 'radius',
    title: 'Радиус струи',
    desc: 'Шире пятно очистки — быстрее закрываешь площадь.',
    maxLevel: 5,
    basePrice: 35,
    priceGrowth: 1.7,
  },
  {
    id: 'pressure',
    title: 'Напор',
    desc: 'Сильнее стирает грязь за секунду.',
    maxLevel: 5,
    basePrice: 40,
    priceGrowth: 1.75,
  },
  {
    id: 'soap',
    title: 'Мыльная пена',
    desc: 'Разовая покупка: +35% к скорости очистки навсегда.',
    maxLevel: 1,
    basePrice: 90,
    priceGrowth: 1,
  },
];

export class AudioBus {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.sprayNodes = null;
  }

  async ensure() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch (_) {
        /* autoplay policies */
      }
    }
    return this.ctx;
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.7;
    if (muted) this.stopSpray();
  }

  _env(gain, t, a = 0.01, d = 0.12, v = 0.2) {
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(v, t + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
  }

  async playClick() {
    await this.ensure();
    if (this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(660, t);
    o.frequency.exponentialRampToValueAtTime(420, t + 0.06);
    this._env(g, t, 0.005, 0.07, 0.12);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.1);
  }

  async playCoin() {
    await this.ensure();
    if (this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, t);
    o.frequency.exponentialRampToValueAtTime(1320, t + 0.08);
    this._env(g, t, 0.005, 0.12, 0.14);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.15);
  }

  async playBuy() {
    await this.ensure();
    if (this.muted) return;
    const t = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(420 + i * 180, t + i * 0.05);
      this._env(g, t + i * 0.05, 0.01, 0.14, 0.12);
      o.connect(g);
      g.connect(this.master);
      o.start(t + i * 0.05);
      o.stop(t + i * 0.05 + 0.18);
    }
  }

  async playWin() {
    await this.ensure();
    if (this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, t + i * 0.09);
      this._env(g, t + i * 0.09, 0.01, 0.22, 0.13);
      o.connect(g);
      g.connect(this.master);
      o.start(t + i * 0.09);
      o.stop(t + i * 0.09 + 0.28);
    });
  }

  async playEvent() {
    await this.ensure();
    if (this.muted) return;
    const t = this.ctx.currentTime;
    [880, 1174, 1568].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(f, t + i * 0.07);
      this._env(g, t + i * 0.07, 0.01, 0.16, 0.08);
      o.connect(g);
      g.connect(this.master);
      o.start(t + i * 0.07);
      o.stop(t + i * 0.07 + 0.2);
    });
  }

  async playLevelUp() {
    await this.ensure();
    if (this.muted) return;
    const t = this.ctx.currentTime;
    [392, 523, 659, 784, 1046].forEach((f, i) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, t + i * 0.08);
      this._env(g, t + i * 0.08, 0.01, 0.25, 0.12);
      o.connect(g);
      g.connect(this.master);
      o.start(t + i * 0.08);
      o.stop(t + i * 0.08 + 0.3);
    });
  }

  async playQuest() {
    await this.ensure();
    if (this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(740, t);
    o.frequency.exponentialRampToValueAtTime(1180, t + 0.12);
    this._env(g, t, 0.01, 0.18, 0.14);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + 0.22);
  }

  async startSpray() {
    this._sprayWanted = true;
    await this.ensure();
    if (!this._sprayWanted || this.muted || this.sprayNodes) return;
    const t = this.ctx.currentTime;
    const bufferSize = 2 * this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.7;

    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.045, t + 0.08);

    noise.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    noise.start();
    this.sprayNodes = { noise, filter, g };

    // Quick tap: stop may have fired while we were awaiting resume/buffer build.
    if (!this._sprayWanted) this.stopSpray();
  }

  stopSpray() {
    this._sprayWanted = false;
    if (!this.sprayNodes || !this.ctx) return;
    const { noise, g } = this.sprayNodes;
    this.sprayNodes = null;
    const t = this.ctx.currentTime;
    try {
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
      noise.stop(t + 0.1);
    } catch (_) {
      /* already stopped */
    }
  }

  dispose() {
    this.stopSpray();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export class GameUI {
  constructor(handlers = {}) {
    this.onUpgrade = handlers.onUpgrade;
    this.onTurbo = handlers.onTurbo;
    this.onFinish = handlers.onFinish;
    this.onMute = handlers.onMute;
    this.onBonusClaim = handlers.onBonusClaim;
    this.onBonusDismiss = handlers.onBonusDismiss;
    this.onPlay = handlers.onPlay;
    this.onPause = handlers.onPause;
    this.onResume = handlers.onResume;
    this.onToMenu = handlers.onToMenu;
    this.onQuality = handlers.onQuality;
    this.onQuestClaim = handlers.onQuestClaim;
    this.onLevelUpOk = handlers.onLevelUpOk;

    this.els = {
      money: document.getElementById('money-value'),
      objectName: document.getElementById('object-name'),
      percent: document.getElementById('clean-percent'),
      fill: document.getElementById('progress-fill'),
      bar: document.getElementById('progress-bar'),
      shopModal: document.getElementById('shop-modal'),
      shopList: document.getElementById('shop-list'),
      shopBtn: document.getElementById('shop-btn'),
      shopClose: document.getElementById('shop-close'),
      turboBtn: document.getElementById('turbo-btn'),
      finishBtn: document.getElementById('finish-btn'),
      muteBtn: document.getElementById('mute-btn'),
      toast: document.getElementById('toast'),
      complete: document.getElementById('complete-banner'),
      completeSub: document.getElementById('complete-sub'),
      onboarding: document.getElementById('onboarding'),
      bonusModal: document.getElementById('bonus-modal'),
      bonusTitle: document.getElementById('bonus-title'),
      bonusSub: document.getElementById('bonus-sub'),
      bonusAmount: document.getElementById('bonus-amount'),
      bonusClaim: document.getElementById('bonus-claim'),
      bonusClaimX2: document.getElementById('bonus-claim-x2'),
      bonusClose: document.getElementById('bonus-close'),
      floatLayer: document.getElementById('float-layer'),
      sprayBtn: document.getElementById('spray-btn'),
      startScreen: document.getElementById('start-screen'),
      pauseScreen: document.getElementById('pause-screen'),
      playBtn: document.getElementById('play-btn'),
      resumeBtn: document.getElementById('resume-btn'),
      toMenuBtn: document.getElementById('to-menu-btn'),
      pauseBtn: document.getElementById('pause-btn'),
      hud: document.getElementById('hud'),
      sidePanel: document.getElementById('side-panel'),
      questCard: document.getElementById('quest-card'),
      questText: document.getElementById('quest-text'),
      questProgress: document.getElementById('quest-progress'),
      questReward: document.getElementById('quest-reward'),
      questClaim: document.getElementById('quest-claim'),
      questClaimX2: document.getElementById('quest-claim-x2'),
      levelValue: document.getElementById('level-value'),
      xpFill: document.getElementById('xp-fill'),
      xpBar: document.getElementById('xp-bar'),
      eventBanner: document.getElementById('event-banner'),
      eventBannerText: document.getElementById('event-banner-text'),
      levelUpModal: document.getElementById('levelup-modal'),
      levelUpAmount: document.getElementById('levelup-amount'),
      levelUpSub: document.getElementById('levelup-sub'),
      levelUpOk: document.getElementById('levelup-ok'),
      fxLayer: document.getElementById('fx-layer'),
    };

    this._toastTimer = null;
    this._bannerTimer = null;
    this._listeners = [];
    this.state = null;
    this.pendingBonus = null;
    this.playing = false;

    this._bind();
  }

  _bind() {
    const add = (el, type, fn, opts) => {
      if (!el) return;
      el.addEventListener(type, fn, opts);
      this._listeners.push({ el, type, fn, opts });
    };

    add(this.els.shopBtn, 'click', () => this.openShop());
    add(this.els.shopClose, 'click', () => this.closeShop());
    add(this.els.shopModal, 'click', (e) => {
      if (e.target === this.els.shopModal) this.closeShop();
    });
    add(this.els.turboBtn, 'click', () => this.onTurbo?.());
    add(this.els.finishBtn, 'click', () => this.onFinish?.());
    add(this.els.muteBtn, 'click', () => this.onMute?.());
    add(this.els.pauseBtn, 'click', () => this.onPause?.());
    add(this.els.playBtn, 'click', () => this.onPlay?.());
    add(this.els.resumeBtn, 'click', () => this.onResume?.());
    add(this.els.toMenuBtn, 'click', () => this.onToMenu?.());
    add(this.els.bonusClaim, 'click', () => this._claimBonus(1));
    add(this.els.bonusClaimX2, 'click', () => this._claimBonus(2));
    add(this.els.bonusClose, 'click', () => this.hideBonus(true));
    add(this.els.bonusModal, 'click', (e) => {
      if (e.target === this.els.bonusModal) this.hideBonus(true);
    });
    add(this.els.questClaim, 'click', () => {
      if (this.state?.questReady) this.onQuestClaim?.(1);
    });
    add(this.els.questClaimX2, 'click', () => {
      if (this.state?.questReady) this.onQuestClaim?.(2);
    });
    add(this.els.levelUpOk, 'click', () => {
      this.hideLevelUp();
      this.onLevelUpOk?.();
    });

    document.querySelectorAll('.q-btn').forEach((btn) => {
      add(btn, 'click', () => {
        const q = btn.getAttribute('data-q');
        this.setQualityUI(q);
        this.onQuality?.(q);
      });
    });
  }

  dispose() {
    for (const { el, type, fn, opts } of this._listeners) {
      el.removeEventListener(type, fn, opts);
    }
    this._listeners = [];
    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    this.els.floatLayer.innerHTML = '';
  }

  setState(state) {
    this.state = state;
    this.render();
  }

  render() {
    if (!this.state) return;
    const s = this.state;
    this.els.money.textContent = String(Math.floor(s.money));
    this.els.objectName.textContent = s.objectName || '—';
    const pct = Math.floor(s.cleanPercent || 0);
    this.els.percent.textContent = String(pct);
    this.els.fill.style.width = `${Math.min(100, s.cleanPercent || 0)}%`;
    this.els.bar.setAttribute('aria-valuenow', String(pct));
    this.els.muteBtn.textContent = s.muted ? '🔇' : '🔊';
    this.els.muteBtn.setAttribute('aria-label', s.muted ? 'Включить звук' : 'Выключить звук');
    this.els.turboBtn.disabled = !!s.turboActive;
    this.els.turboBtn.textContent = s.turboActive ? '⚡ Турбо активно' : '🎬 Турбо 60с';

    if (this.els.levelValue) this.els.levelValue.textContent = String(s.level || 1);
    const xpPct = s.xpNeed ? Math.min(100, ((s.xpIntoLevel || 0) / s.xpNeed) * 100) : 0;
    if (this.els.xpFill) this.els.xpFill.style.width = `${xpPct}%`;
    if (this.els.xpBar) this.els.xpBar.setAttribute('aria-valuenow', String(Math.floor(xpPct)));

    this.renderQuest();
    this.setQualityUI(s.quality || 'high');
    this.renderShop();
  }

  renderQuest() {
    if (!this.els.questCard || !this.state) return;
    const s = this.state;
    this.els.questText.textContent = s.questText || '—';
    this.els.questProgress.textContent = `${Math.min(s.questProgress || 0, s.questTarget || 1)} / ${s.questTarget || 1}`;
    this.els.questCard.classList.toggle('ready', !!s.questReady);
    this.els.questReward.classList.toggle('hidden', !s.questReady);
    if (s.questReady && this.els.questClaim) {
      this.els.questClaim.textContent = `Забрать $${s.questReward || 0}`;
    }
  }

  setQualityUI(q) {
    document.querySelectorAll('.q-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-q') === q);
    });
  }

  setPlaying(playing) {
    this.playing = playing;
    const hudEls = [this.els.hud, this.els.sprayBtn, this.els.sidePanel, this.els.questCard];
    for (const el of hudEls) {
      if (!el) continue;
      el.classList.toggle('hud-hidden', !playing);
    }
    this.els.startScreen?.classList.toggle('hidden', playing);
    if (!playing) this.hidePause();
  }

  showPause() {
    this.els.pauseScreen?.classList.remove('hidden');
    this.els.pauseScreen?.setAttribute('aria-hidden', 'false');
  }

  hidePause() {
    this.els.pauseScreen?.classList.add('hidden');
    this.els.pauseScreen?.setAttribute('aria-hidden', 'true');
  }

  showEventBanner(text, ms = 2800) {
    if (!this.els.eventBanner) return;
    this.els.eventBannerText.textContent = text;
    this.els.eventBanner.classList.remove('hidden');
    this.els.eventBanner.setAttribute('aria-hidden', 'false');
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => {
      this.els.eventBanner.classList.add('hidden');
      this.els.eventBanner.setAttribute('aria-hidden', 'true');
      this._bannerTimer = null;
    }, ms);
  }

  showLevelUp(level, reward, unlockText) {
    this.els.levelUpAmount.textContent = `Уровень ${level} · +$${reward}`;
    this.els.levelUpSub.textContent = unlockText || 'Новые объекты разблокированы!';
    this.els.levelUpModal.classList.remove('hidden');
    this.els.levelUpModal.setAttribute('aria-hidden', 'false');
    this.fireworks();
  }

  hideLevelUp() {
    this.els.levelUpModal?.classList.add('hidden');
    this.els.levelUpModal?.setAttribute('aria-hidden', 'true');
  }

  fireworks() {
    const layer = this.els.fxLayer;
    if (!layer) return;
    for (let i = 0; i < 36; i++) {
      const sp = document.createElement('div');
      sp.className = 'fx-spark';
      sp.style.left = `${40 + Math.random() * 20}%`;
      sp.style.top = `${35 + Math.random() * 20}%`;
      const ang = Math.random() * Math.PI * 2;
      const dist = 40 + Math.random() * 120;
      sp.style.setProperty('--dx', `${Math.cos(ang) * dist}px`);
      sp.style.setProperty('--dy', `${Math.sin(ang) * dist}px`);
      layer.appendChild(sp);
      setTimeout(() => sp.remove(), 950);
    }
  }

  renderShop() {
    if (!this.state) return;
    const s = this.state;
    this.els.shopList.innerHTML = '';
    for (const item of SHOP_ITEMS) {
      const level = item.id === 'soap' ? (s.soap ? 1 : 0) : s[`${item.id}Level`] || 1;
      const maxed = level >= item.maxLevel;
      const price = maxed ? 0 : Math.round(item.basePrice * Math.pow(item.priceGrowth, Math.max(0, level - (item.id === 'soap' ? 0 : 1))));
      const row = document.createElement('div');
      row.className = 'shop-item';
      row.innerHTML = `
        <h3>${item.title}</h3>
        <div class="lvl">${maxed ? 'MAX' : `ур. ${level}/${item.maxLevel}`}</div>
        <p>${item.desc}</p>
        <button type="button" class="buy-btn" data-id="${item.id}" ${maxed || s.money < price ? 'disabled' : ''}>
          ${maxed ? 'Куплено' : `$ ${price}`}
        </button>
      `;
      const btn = row.querySelector('button');
      btn.addEventListener('click', () => this.onUpgrade?.(item.id, price));
      this.els.shopList.appendChild(row);
    }
  }

  openShop() {
    this.els.shopModal.classList.remove('hidden');
    this.els.shopModal.setAttribute('aria-hidden', 'false');
    this.renderShop();
  }

  closeShop() {
    this.els.shopModal.classList.add('hidden');
    this.els.shopModal.setAttribute('aria-hidden', 'true');
  }

  showOnboarding(show) {
    this.els.onboarding.classList.toggle('hidden', !show);
    this.els.onboarding.setAttribute('aria-hidden', show ? 'false' : 'true');
  }

  showComplete(nextName) {
    this.els.complete.classList.remove('hidden');
    this.els.complete.setAttribute('aria-hidden', 'false');
    this.els.completeSub.textContent = nextName
      ? `Далее: ${nextName}`
      : 'Круг пройден! Начинаем заново…';
  }

  hideComplete() {
    this.els.complete.classList.add('hidden');
    this.els.complete.setAttribute('aria-hidden', 'true');
  }

  toast(msg, ms = 1800) {
    this.els.toast.textContent = msg;
    this.els.toast.classList.remove('hidden');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.els.toast.classList.add('hidden');
      this._toastTimer = null;
    }, ms);
  }

  floatMoney(amount, clientX, clientY) {
    const el = document.createElement('div');
    el.className = 'float-money';
    el.textContent = `+$${amount}`;
    const layer = this.els.floatLayer;
    const rect = layer.getBoundingClientRect();
    el.style.left = `${clientX - rect.left}px`;
    el.style.top = `${clientY - rect.top}px`;
    layer.appendChild(el);
    for (let i = 0; i < 5; i++) {
      const sp = document.createElement('div');
      sp.className = 'spark';
      const ang = (Math.PI * 2 * i) / 5;
      sp.style.left = el.style.left;
      sp.style.top = el.style.top;
      sp.style.setProperty('--dx', `${Math.cos(ang) * (18 + Math.random() * 24)}px`);
      sp.style.setProperty('--dy', `${Math.sin(ang) * (18 + Math.random() * 24) - 10}px`);
      layer.appendChild(sp);
      setTimeout(() => sp.remove(), 700);
    }
    setTimeout(() => el.remove(), 950);
  }

  showBonus({ title, sub, amount }) {
    this.pendingBonus = { amount };
    this._claimingBonus = false;
    this._dismissedWhileClaiming = false;
    this.els.bonusClaim.disabled = false;
    this.els.bonusClaimX2.disabled = false;
    this.els.bonusTitle.textContent = title;
    this.els.bonusSub.textContent = sub;
    this.els.bonusAmount.textContent = `+$${amount}`;
    this.els.bonusModal.classList.remove('hidden');
    this.els.bonusModal.setAttribute('aria-hidden', 'false');
  }

  hideBonus(fromDismiss = false) {
    const hadPending = !!this.pendingBonus;
    const wasClaiming = this._claimingBonus;
    this.pendingBonus = null;
    this.els.bonusModal.classList.add('hidden');
    this.els.bonusModal.setAttribute('aria-hidden', 'true');

    if (!fromDismiss) return;

    if (wasClaiming) {
      // Keep retention mark alive: a finishing rewarded ad must still consume daily.
      this._dismissedWhileClaiming = true;
      return;
    }

    if (hadPending) this.onBonusDismiss?.();
  }

  async _claimBonus(mult) {
    if (!this.pendingBonus || this._claimingBonus) return;
    this._claimingBonus = true;
    this._dismissedWhileClaiming = false;
    const base = this.pendingBonus.amount;
    this.els.bonusClaim.disabled = true;
    this.els.bonusClaimX2.disabled = true;

    try {
      if (mult > 1) {
        const ok = await PlatformSDK.showRewarded('daily_bonus_x2');
        if (!ok) {
          if (this._dismissedWhileClaiming) {
            this._dismissedWhileClaiming = false;
            this.onBonusDismiss?.();
          } else if (this.pendingBonus) {
            this.els.bonusClaim.disabled = false;
            this.els.bonusClaimX2.disabled = false;
            this.toast('Реклама недоступна');
          }
          return;
        }
      }

      const total = Math.floor(base * mult);
      this._dismissedWhileClaiming = false;
      // Hide without dismiss so claimBonus can still run retention mark().
      this.hideBonus(false);
      this.onBonusClaim?.(total, mult > 1);
    } finally {
      this._claimingBonus = false;
    }
  }
}

export function defaultSave() {
  return {
    money: 0,
    radiusLevel: 1,
    pressureLevel: 1,
    soap: false,
    objectIndex: 0,
    muted: false,
    onboarded: false,
    lastVisit: Date.now(),
    lastDailyClaim: 0,
    totalCleaned: 0,
    // Meta progression (merged safely onto old saves)
    xp: 0,
    quality: 'high',
    questIndex: 0,
    questReady: false,
    moneyEarned: 0,
    moneyEarnedAtQuestStart: 0,
    objectsCleaned: 0,
    upgradesBought: 0,
    turboUsed: 0,
    cratesCollected: 0,
    goldRushSeen: 0,
    raresCleaned: 0,
    cleanPercentTotal: 0,
  };
}

export function mergeSave(raw) {
  return { ...defaultSave(), ...(raw || {}) };
}

/**
 * Offline / daily retention rewards.
 * Daily: once per 20h. Offline: if away >= 3 min, grant capped offline income.
 */
export function computeRetentionBonus(save) {
  const now = Date.now();
  const dayMs = 20 * 60 * 60 * 1000;
  const away = Math.max(0, now - (save.lastVisit || now));
  const canDaily = now - (save.lastDailyClaim || 0) >= dayMs;

  if (canDaily) {
    const firstVisit = !save.lastDailyClaim;
    return {
      type: 'daily',
      title: firstVisit ? 'Приветственный бонус' : 'Ежедневный бонус',
      sub: firstVisit
        ? 'Добро пожаловать! Забери стартовые монеты и начинай мойку.'
        : 'С возвращением! Забери награду за вход.',
      amount: firstVisit
        ? 40
        : 50 + Math.min(100, ((save.totalCleaned || 0) * 0.05) | 0),
      mark() {
        save.lastDailyClaim = now;
        save.lastVisit = now;
      },
    };
  }

  if (away >= 3 * 60 * 1000) {
    const minutes = Math.min(120, away / 60000);
    const amount = Math.max(15, Math.floor(minutes * 2.5));
    return {
      type: 'offline',
      title: 'Оффлайн-доход',
      sub: `Ты отсутствовал ${Math.floor(minutes)} мин. Керхер подработал за тебя!`,
      amount,
      mark() {
        save.lastVisit = now;
      },
    };
  }

  save.lastVisit = now;
  return null;
}
