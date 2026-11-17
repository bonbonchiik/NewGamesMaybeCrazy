/**
 * UI, economy, procedural audio, retention flows, and PlatformSDK.
 * Swap PlatformSDK adapters here for CrazyGames / Yandex Games.
 */

const STORAGE_KEY = 'lavaObbyIO_v1';

export const SKINS = [
  { id: 'mint', name: 'Мятный', price: 0, color: '#2ee6a6' },
  { id: 'sky', name: 'Небо', price: 25, color: '#3db8ff' },
  { id: 'ember', name: 'Уголь', price: 40, color: '#ff6b4a' },
  { id: 'gold', name: 'Золото', price: 75, color: '#ffe27a' },
  { id: 'violet', name: 'Неон', price: 120, color: '#c77dff' },
  { id: 'ice', name: 'Лёд', price: 180, color: '#e8fbff' },
];

export const TRAILS = [
  { id: 'none', name: 'Без следа', price: 0, color: null },
  { id: 'spark', name: 'Искры', price: 20, color: '#ffe27a' },
  { id: 'aqua', name: 'Аква', price: 35, color: '#7af0ff' },
  { id: 'magma', name: 'Магма', price: 60, color: '#ff4d18' },
  { id: 'minty', name: 'Мята', price: 90, color: '#2ee6a6' },
  { id: 'rainbow', name: 'Радуга', price: 150, color: '#ff7ad9' },
];

/** First upgrades ~25–40 coins ≈ 30–40s of a typical run. */
export const ECONOMY = {
  coinsPerMeter: 1,
  winBonus: 40,
  placeBonus: [30, 18, 10],
  dailyBase: 25,
  offlinePerHour: 12,
  offlineCapHours: 8,
  startingCoins: 0,
};

function defaultSave() {
  return {
    coins: ECONOMY.startingCoins,
    ownedSkins: ['mint'],
    ownedTrails: ['none'],
    skin: 'mint',
    trail: 'none',
    muted: false,
    onboarded: false,
    lastVisit: Date.now(),
    lastDaily: 0,
    pendingBonus: 0,
    pendingIncludesDaily: false,
    bestHeight: 0,
    runs: 0,
  };
}

/* ===================== PlatformSDK ===================== */

export const PlatformSDK = {
  platform: 'local', // 'local' | 'crazygames' | 'yandex'

  async init() {
    // Hook: await CrazyGames.SDK.init() / YaGames.init()
    this.platform = 'local';
    return this.platform;
  },

  save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },

  load(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },

  /**
   * Rewarded video. Resolves true if reward should be granted.
   * Replace body with CrazyGames.SDK.ad.requestAd('rewarded', ...) or Yandex rewarded.
   */
  async showRewarded(placement = 'default') {
    return simulateAd('rewarded', placement);
  },

  /**
   * Interstitial between rounds.
   * Replace with CrazyGames.SDK.ad.requestAd('midgame', ...) or Yandex interstitial.
   */
  async showInterstitial(placement = 'default') {
    return simulateAd('interstitial', placement);
  },

  gameplayStart() {
    // CrazyGames.SDK.game.gameplayStart()
  },

  gameplayStop() {
    // CrazyGames.SDK.game.gameplayStop()
  },

  happyTime() {
    // CrazyGames.SDK.game.happytime()
  },
};

function simulateAd(type, placement) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('ad-overlay');
    const fill = document.getElementById('ad-progress-fill');
    const status = document.getElementById('ad-status');
    if (!overlay || !fill || !status) {
      resolve(type === 'rewarded');
      return;
    }

    overlay.classList.remove('hidden');
    fill.style.width = '0%';
    status.textContent = type === 'rewarded'
      ? `Rewarded · ${placement}`
      : `Interstitial · ${placement}`;

    const duration = type === 'rewarded' ? 1600 : 1100;
    const start = performance.now();

    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      fill.style.width = `${(t * 100).toFixed(1)}%`;
      if (t < 1) {
        requestAnimationFrame(tick);
      } else {
        status.textContent = 'Готово';
        setTimeout(() => {
          overlay.classList.add('hidden');
          resolve(true);
        }, 180);
      }
    };
    requestAnimationFrame(tick);
  });
}

/* ===================== Audio ===================== */

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.35;
    this.master.connect(this.ctx.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.35;
  }

  resume() {
    this.ensure();
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }

  _env(duration = 0.2, peak = 0.2) {
    this.ensure();
    if (!this.ctx || this.muted) return null;
    const t0 = this.ctx.currentTime;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    gain.connect(this.master);
    return { gain, t0 };
  }

  _tone(freq, type, duration, peak) {
    const env = this._env(duration, peak);
    if (!env) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, env.t0);
    osc.connect(env.gain);
    osc.start(env.t0);
    osc.stop(env.t0 + duration + 0.02);
  }

  click() {
    this._tone(720, 'triangle', 0.07, 0.12);
  }

  coin() {
    const env = this._env(0.22, 0.16);
    if (!env) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, env.t0);
    osc.frequency.exponentialRampToValueAtTime(1400, env.t0 + 0.12);
    osc.connect(env.gain);
    osc.start(env.t0);
    osc.stop(env.t0 + 0.24);
  }

  buy() {
    this._tone(520, 'sine', 0.08, 0.12);
    setTimeout(() => this._tone(780, 'sine', 0.12, 0.14), 70);
  }

  jump() {
    const env = this._env(0.14, 0.1);
    if (!env) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(240, env.t0);
    osc.frequency.exponentialRampToValueAtTime(420, env.t0 + 0.1);
    osc.connect(env.gain);
    osc.start(env.t0);
    osc.stop(env.t0 + 0.15);
  }

  land() {
    this._tone(140, 'triangle', 0.08, 0.08);
  }

  bounce() {
    this._tone(360, 'sine', 0.1, 0.12);
    setTimeout(() => this._tone(540, 'sine', 0.12, 0.1), 50);
  }

  hurt() {
    const env = this._env(0.28, 0.16);
    if (!env) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, env.t0);
    osc.frequency.exponentialRampToValueAtTime(70, env.t0 + 0.25);
    osc.connect(env.gain);
    osc.start(env.t0);
    osc.stop(env.t0 + 0.3);
  }

  win() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone(f, 'sine', 0.22, 0.14), i * 90);
    });
  }

  lose() {
    [392, 330, 262].forEach((f, i) => {
      setTimeout(() => this._tone(f, 'triangle', 0.2, 0.12), i * 110);
    });
  }

  jetpack() {
    const env = this._env(0.35, 0.1);
    if (!env) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, env.t0);
    osc.frequency.linearRampToValueAtTime(180, env.t0 + 0.3);
    osc.connect(env.gain);
    osc.start(env.t0);
    osc.stop(env.t0 + 0.36);
  }
}

/* ===================== UI Controller ===================== */

export class UIController {
  constructor({ onPlay, onRetry, onMenu, onEquip, onRevive, onJetpack, onAdStart, onAdEnd }) {
    this.handlers = { onPlay, onRetry, onMenu, onEquip, onRevive, onJetpack, onAdStart, onAdEnd };
    this.audio = new GameAudio();
    this.save = this._load();
    this.audio.setMuted(!!this.save.muted);
    this._toastTimer = null;
    this._bound = [];
    this._pendingBonus = this.save.pendingBonus || 0;
    this._pendingIncludesDaily = !!this.save.pendingIncludesDaily;
    this._cacheDom();
    this._bind();
    this.renderShop();
    this.syncCoins();
    this._updateMuteBtn();
  }

  _cacheDom() {
    this.els = {
      menu: $('#menu'),
      shop: $('#shop'),
      result: $('#result'),
      hud: $('#hud'),
      daily: $('#daily-bonus'),
      mobile: $('#mobile-controls'),
      ads: $('#ad-buttons'),
      toast: $('#toast'),
      mute: $('#mute-btn'),
      play: $('#play-btn'),
      shopBtn: $('#shop-btn'),
      shopClose: $('#shop-close'),
      retry: $('#retry-btn'),
      menuBtn: $('#menu-btn'),
      revive: $('#revive-btn'),
      jetpack: $('#jetpack-btn'),
      menuCoins: $('#menu-coins'),
      shopCoins: $('#shop-coins'),
      coinValue: $('#coin-value'),
      heightValue: $('#height-value'),
      placeValue: $('#place-value'),
      lavaFill: $('#lava-fill'),
      lavaLabel: $('#lava-label'),
      jetpackTimer: $('#jetpack-timer'),
      jetpackSecs: $('#jetpack-secs'),
      resultTitle: $('#result-title'),
      resultSubtitle: $('#result-subtitle'),
      resultHeight: $('#result-height'),
      resultPlace: $('#result-place'),
      resultCoins: $('#result-coins'),
      skinGrid: $('#skin-grid'),
      trailGrid: $('#trail-grid'),
      onboard: $('#onboarding'),
      onboardText: $('#onboard-text'),
      floatScores: $('#float-scores'),
      bonusTitle: $('#bonus-title'),
      bonusSubtitle: $('#bonus-subtitle'),
      bonusCoins: $('#bonus-coins'),
      bonusClaim: $('#bonus-claim'),
      bonusDouble: $('#bonus-double'),
    };
  }

  _bind() {
    const on = (el, ev, fn, opts) => {
      if (!el) return;
      el.addEventListener(ev, fn, opts);
      this._bound.push({ el, ev, fn, opts });
    };

    on(this.els.play, 'click', () => {
      this.audio.resume();
      this.audio.click();
      this.handlers.onPlay();
    });
    on(this.els.shopBtn, 'click', () => {
      this.audio.click();
      this.showShop();
    });
    on(this.els.shopClose, 'click', () => {
      this.audio.click();
      this.hideShop();
    });
    on(this.els.retry, 'click', async () => {
      this.audio.click();
      this.handlers.onAdStart?.('interstitial');
      await PlatformSDK.showInterstitial('retry');
      this.handlers.onAdEnd?.('interstitial');
      this.handlers.onRetry();
    });
    on(this.els.menuBtn, 'click', () => {
      this.audio.click();
      this.handlers.onMenu();
    });
    on(this.els.revive, 'click', async () => {
      this.audio.click();
      this.els.revive.disabled = true;
      this.handlers.onAdStart?.('revive');
      const ok = await PlatformSDK.showRewarded('revive');
      this.handlers.onAdEnd?.('revive', { rewarded: ok });
      if (ok) this.handlers.onRevive();
      else this.els.revive.disabled = false;
    });
    on(this.els.jetpack, 'click', async () => {
      this.audio.click();
      this.els.jetpack.disabled = true;
      this.handlers.onAdStart?.('jetpack');
      const ok = await PlatformSDK.showRewarded('jetpack');
      this.handlers.onAdEnd?.('jetpack', { rewarded: ok });
      if (ok) {
        this.handlers.onJetpack();
        this.audio.jetpack();
      }
      this.els.jetpack.disabled = false;
    });
    on(this.els.mute, 'click', () => {
      this.save.muted = !this.save.muted;
      this.audio.setMuted(this.save.muted);
      this._persist();
      this._updateMuteBtn();
      if (!this.save.muted) {
        this.audio.resume();
        this.audio.click();
      }
    });
    on(this.els.bonusClaim, 'click', () => {
      this.audio.click();
      this._claimBonus(1);
    });
    on(this.els.bonusDouble, 'click', async () => {
      this.audio.click();
      this.els.bonusDouble.disabled = true;
      this.handlers.onAdStart?.('daily_x2');
      const ok = await PlatformSDK.showRewarded('daily_x2');
      this.handlers.onAdEnd?.('daily_x2', { rewarded: ok });
      this.els.bonusDouble.disabled = false;
      if (ok) this._claimBonus(2);
    });
  }

  _load() {
    const data = PlatformSDK.load(STORAGE_KEY, null);
    return { ...defaultSave(), ...(data || {}) };
  }

  _persist() {
    PlatformSDK.save(STORAGE_KEY, this.save);
  }

  persist() {
    this._persist();
  }

  touchVisit() {
    this.save.lastVisit = Date.now();
    this._persist();
  }

  _updateMuteBtn() {
    this.els.mute.textContent = this.save.muted ? '🔇' : '🔊';
    this.els.mute.classList.toggle('muted', !!this.save.muted);
    this.els.mute.setAttribute('aria-label', this.save.muted ? 'Включить звук' : 'Выключить звук');
  }

  syncCoins() {
    const c = Math.floor(this.save.coins);
    this.els.menuCoins.textContent = String(c);
    this.els.shopCoins.textContent = String(c);
    this.els.coinValue.textContent = String(c);
  }

  addCoins(amount, { float = true, reason = '' } = {}) {
    const gain = Math.max(0, Math.floor(amount));
    if (!gain) return 0;
    this.save.coins += gain;
    this._persist();
    this.syncCoins();
    this.audio.coin();
    if (float) this.spawnFloat(`+${gain} ◆${reason ? ` ${reason}` : ''}`);
    return gain;
  }

  getEquipped() {
    const skin = SKINS.find((s) => s.id === this.save.skin) || SKINS[0];
    const trail = TRAILS.find((t) => t.id === this.save.trail) || TRAILS[0];
    return { skin, trail };
  }

  renderShop() {
    this.els.skinGrid.innerHTML = '';
    this.els.trailGrid.innerHTML = '';

    for (const item of SKINS) {
      this.els.skinGrid.appendChild(this._shopCard(item, 'skin'));
    }
    for (const item of TRAILS) {
      this.els.trailGrid.appendChild(this._shopCard(item, 'trail'));
    }
  }

  _shopCard(item, kind) {
    const ownedKey = kind === 'skin' ? 'ownedSkins' : 'ownedTrails';
    const equipKey = kind === 'skin' ? 'skin' : 'trail';
    const owned = this.save[ownedKey].includes(item.id);
    const equipped = this.save[equipKey] === item.id;

    const card = document.createElement('div');
    card.className = 'shop-card';
    const swatch = document.createElement('div');
    swatch.className = 'swatch';
    swatch.style.background = item.color
      ? `linear-gradient(135deg, ${item.color}, #111827)`
      : 'linear-gradient(135deg, #334155, #111827)';
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = item.name;
    const price = document.createElement('div');
    price.className = 'price';
    price.textContent = owned ? (equipped ? 'Надето' : 'Куплено') : `◆ ${item.price}`;
    const btn = document.createElement('button');
    btn.type = 'button';
    if (equipped) {
      btn.textContent = 'Выбрано';
      btn.className = 'equipped';
      btn.disabled = true;
    } else if (owned) {
      btn.textContent = 'Надеть';
      btn.className = 'owned';
    } else {
      btn.textContent = 'Купить';
    }

    btn.addEventListener('click', () => {
      this.audio.resume();
      if (!owned) {
        if (this.save.coins < item.price) {
          this.toast('Не хватает монет');
          this.audio.hurt();
          return;
        }
        this.save.coins -= item.price;
        this.save[ownedKey].push(item.id);
        this.audio.buy();
        this.spawnFloat(`−${item.price} ◆`);
        this.toast(`${item.name} куплен!`);
      } else {
        this.audio.click();
      }
      this.save[equipKey] = item.id;
      this._persist();
      this.syncCoins();
      this.renderShop();
      this.handlers.onEquip(this.getEquipped());
    });

    card.append(swatch, name, price, btn);
    return card;
  }

  showMenu() {
    this._hideAllScreens();
    this.els.menu.classList.remove('hidden');
    this.els.hud.classList.add('hidden');
    this.els.mobile.classList.add('hidden');
    this.els.ads.classList.add('hidden');
    this.syncCoins();
  }

  showShop() {
    this.els.shop.classList.remove('hidden');
    this.renderShop();
    this.syncCoins();
  }

  hideShop() {
    this.els.shop.classList.add('hidden');
  }

  showHud(isMobile) {
    this._hideAllScreens();
    this.els.hud.classList.remove('hidden');
    this.els.mobile.classList.toggle('hidden', !isMobile);
    this.els.ads.classList.add('hidden');
    this.els.revive.disabled = false;
    this.els.jetpack.disabled = false;
  }

  showAds({ revive = true, jetpack = true } = {}) {
    this.els.ads.classList.remove('hidden');
    this.els.revive.classList.toggle('hidden', !revive);
    this.els.jetpack.classList.toggle('hidden', !jetpack);
  }

  hideAds() {
    this.els.ads.classList.add('hidden');
  }

  updateHud({ height, place, lavaHeight, lavaProgress, jetpackLeft }) {
    this.els.heightValue.textContent = String(Math.floor(height));
    this.els.placeValue.textContent = String(place);
    this.els.lavaLabel.textContent = `Лава +${Math.max(0, lavaHeight).toFixed(0)} м`;
    this.els.lavaFill.style.width = `${Math.min(100, lavaProgress * 100).toFixed(1)}%`;
    if (jetpackLeft > 0) {
      this.els.jetpackTimer.classList.remove('hidden');
      this.els.jetpackSecs.textContent = jetpackLeft.toFixed(1);
    } else {
      this.els.jetpackTimer.classList.add('hidden');
    }
  }

  showResult({ win, height, place, coins }) {
    this.els.result.classList.remove('hidden');
    this.els.hud.classList.add('hidden');
    this.els.mobile.classList.add('hidden');
    this.els.ads.classList.add('hidden');
    this.els.resultTitle.textContent = win ? 'Финиш!' : 'Лава догнала';
    this.els.resultSubtitle.textContent = win
      ? 'Ты добрался до вершины башни'
      : 'В следующий раз увернись выше';
    this.els.resultHeight.textContent = String(Math.floor(height));
    this.els.resultPlace.textContent = String(place);
    this.els.resultCoins.textContent = `+${coins}`;
    if (win) {
      this.audio.win();
      PlatformSDK.happyTime();
    } else {
      this.audio.lose();
    }
    this.syncCoins();
  }

  showOnboarding(isMobile) {
    if (this.save.onboarded) {
      this.els.onboard.classList.add('hidden');
      return;
    }
    this.els.onboard.classList.remove('hidden');
    this.els.onboardText.textContent = isMobile
      ? 'Стик — бег, ПРЫГ — прыжок. Беги вверх!'
      : 'WASD — бег, пробел — прыжок. Беги вверх!';
  }

  completeOnboarding() {
    if (this.save.onboarded) return;
    this.save.onboarded = true;
    this._persist();
    this.els.onboard.classList.add('hidden');
  }

  /**
   * Daily bonus and offline earnings on return visits.
   * Does not advance lastVisit until the player claims (or starts a run).
   */
  maybeShowRetention() {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const lastDaily = this.save.lastDaily || 0;
    const lastVisit = this.save.lastVisit || now;
    const awayMs = Math.max(0, now - lastVisit);

    // Resume an unclaimed bonus after refresh.
    if ((this.save.pendingBonus || 0) > 0) {
      this._pendingBonus = this.save.pendingBonus;
      this._pendingIncludesDaily = !!this.save.pendingIncludesDaily;
      this.els.bonusTitle.textContent = this._pendingIncludesDaily ? 'Ежедневный бонус' : 'Оффлайн-доход';
      this.els.bonusSubtitle.textContent = 'Забери награду';
      this.els.bonusCoins.textContent = String(this._pendingBonus);
      this.els.daily.classList.remove('hidden');
      return true;
    }

    let bonus = 0;
    let includesDaily = false;
    let title = 'С возвращением!';
    let subtitle = '';

    if (!lastDaily || now - lastDaily >= dayMs) {
      bonus += ECONOMY.dailyBase;
      includesDaily = true;
      title = 'Ежедневный бонус';
      subtitle = 'Забери награду за вход сегодня';
    }

    const awayHours = awayMs / 3600000;
    if (awayHours >= 0.25) {
      const hours = Math.min(ECONOMY.offlineCapHours, awayHours);
      const offline = Math.floor(hours * ECONOMY.offlinePerHour);
      if (offline > 0) {
        bonus += offline;
        subtitle = subtitle
          ? `${subtitle} · оффлайн +${offline}`
          : `Оффлайн-доход за ${hours.toFixed(1)} ч`;
        if (!includesDaily) title = 'Оффлайн-доход';
      }
    }

    this._pendingBonus = bonus;
    this._pendingIncludesDaily = includesDaily;
    this.save.pendingBonus = bonus;
    this.save.pendingIncludesDaily = includesDaily;
    // Persist pending only — keep lastVisit until claim / play.
    this._persist();

    if (bonus <= 0) {
      this.els.daily.classList.add('hidden');
      return false;
    }

    this.els.bonusTitle.textContent = title;
    this.els.bonusSubtitle.textContent = subtitle || 'Забери монеты';
    this.els.bonusCoins.textContent = String(bonus);
    this.els.daily.classList.remove('hidden');
    return true;
  }

  _claimBonus(mult) {
    const base = this._pendingBonus || 0;
    const gain = Math.floor(base * mult);
    const hadDaily = this._pendingIncludesDaily;
    this._pendingBonus = 0;
    this._pendingIncludesDaily = false;
    this.save.pendingBonus = 0;
    this.save.pendingIncludesDaily = false;
    if (hadDaily) this.save.lastDaily = Date.now();
    this.save.lastVisit = Date.now();
    this.els.daily.classList.add('hidden');
    if (gain > 0) {
      this.addCoins(gain, { float: true, reason: mult > 1 ? 'x2' : 'бонус' });
      this.toast(mult > 1 ? `Бонус x2: +${gain}` : `Бонус: +${gain}`);
    }
    this._persist();
  }

  toast(msg) {
    const el = this.els.toast;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.add('hidden'), 1800);
  }

  spawnFloat(text) {
    const node = document.createElement('div');
    node.className = 'float-score';
    node.textContent = text;
    this.els.floatScores.appendChild(node);
    setTimeout(() => node.remove(), 1000);
  }

  spawnParticles(root, x, y) {
    for (let i = 0; i < 8; i += 1) {
      const p = document.createElement('div');
      p.className = 'float-score';
      p.textContent = '✦';
      p.style.left = `calc(50% + ${(Math.random() - 0.5) * 80}px)`;
      p.style.top = `${40 + Math.random() * 10}%`;
      p.style.color = ['#ffe27a', '#2ee6a6', '#3db8ff', '#ff9a3c'][i % 4];
      p.style.fontSize = '0.9rem';
      root.appendChild(p);
      setTimeout(() => p.remove(), 900);
    }
  }

  _hideAllScreens() {
    this.els.menu.classList.add('hidden');
    this.els.shop.classList.add('hidden');
    this.els.result.classList.add('hidden');
    this.els.daily.classList.add('hidden');
  }

  dispose() {
    clearTimeout(this._toastTimer);
    for (const { el, ev, fn, opts } of this._bound) {
      el.removeEventListener(ev, fn, opts);
    }
    this._bound.length = 0;
  }
}

function $(sel) {
  return document.querySelector(sel);
}
