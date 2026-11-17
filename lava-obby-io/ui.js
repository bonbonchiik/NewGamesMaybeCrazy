/**
 * UI, economy, procedural audio, retention, PlatformSDK, XP & quests.
 */
import {
  SKINS, TRAILS, HATS, AURAS, THEMES, QUESTS,
  mergeSave, xpToNext, levelReward, isTierUnlocked, getQuest,
} from './meta.js';

export { SKINS, TRAILS, HATS, AURAS, THEMES, QUESTS } from './meta.js';

const STORAGE_KEY = 'lavaObbyIO_v1';

export const ECONOMY = {
  coinsPerMeter: 1,
  winBonus: 40,
  placeBonus: [30, 18, 10],
  dailyBase: 25,
  offlinePerHour: 12,
  offlineCapHours: 8,
  startingCoins: 0,
  xpPerMeter: 1,
  xpPerJump: 1,
  xpPerCoin: 0.35,
  xpFinish: 80,
};

/* ===================== PlatformSDK ===================== */

export const PlatformSDK = {
  platform: 'local',

  async init() {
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

  async showRewarded(placement = 'default') {
    return simulateAd('rewarded', placement);
  },

  async showInterstitial(placement = 'default') {
    return simulateAd('interstitial', placement);
  },

  gameplayStart() {},
  gameplayStop() {},
  happyTime() {},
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
      if (t < 1) requestAnimationFrame(tick);
      else {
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

  click() { this._tone(720, 'triangle', 0.07, 0.12); }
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
  land() { this._tone(140, 'triangle', 0.08, 0.08); }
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
    [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this._tone(f, 'sine', 0.22, 0.14), i * 90));
  }
  lose() {
    [392, 330, 262].forEach((f, i) => setTimeout(() => this._tone(f, 'triangle', 0.2, 0.12), i * 110));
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
  levelUp() {
    [392, 523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this._tone(f, 'sine', 0.18, 0.14), i * 70));
  }
  eventFanfare() {
    this._tone(660, 'triangle', 0.12, 0.14);
    setTimeout(() => this._tone(880, 'triangle', 0.16, 0.16), 80);
    setTimeout(() => this._tone(1175, 'sine', 0.2, 0.12), 160);
  }
  questComplete() {
    this._tone(740, 'sine', 0.1, 0.12);
    setTimeout(() => this._tone(988, 'sine', 0.16, 0.14), 90);
  }
}

/* ===================== UI Controller ===================== */

export class UIController {
  constructor(handlers) {
    this.handlers = handlers;
    this.audio = new GameAudio();
    this.save = mergeSave(PlatformSDK.load(STORAGE_KEY, null));
    this.audio.setMuted(!!this.save.muted);
    this._toastTimer = null;
    this._bannerTimer = null;
    this._bound = [];
    this._pendingBonus = this.save.pendingBonus || 0;
    this._pendingIncludesDaily = !!this.save.pendingIncludesDaily;
    this.coinMultiplier = 1;
    this._cacheDom();
    this._bind();
    this.renderShop();
    this.syncCoins();
    this.syncXp();
    this.syncQuest();
    this._updateMuteBtn();
    this._syncQualityButtons();
  }

  _cacheDom() {
    this.els = {
      menu: $('#menu'), shop: $('#shop'), result: $('#result'), hud: $('#hud'),
      daily: $('#daily-bonus'), mobile: $('#mobile-controls'), ads: $('#ad-buttons'),
      toast: $('#toast'), mute: $('#mute-btn'), pauseBtn: $('#pause-btn'),
      play: $('#play-btn'), shopBtn: $('#shop-btn'), shopClose: $('#shop-close'),
      helpBtn: $('#help-btn'), help: $('#help'), helpClose: $('#help-close'),
      pause: $('#pause'), resume: $('#resume-btn'), pauseMenu: $('#pause-menu-btn'),
      retry: $('#retry-btn'), menuBtn: $('#menu-btn'),
      revive: $('#revive-btn'), jetpack: $('#jetpack-btn'),
      menuCoins: $('#menu-coins'), shopCoins: $('#shop-coins'), coinValue: $('#coin-value'),
      menuLevel: $('#menu-level'), shopLevel: $('#shop-level'),
      heightValue: $('#height-value'), placeValue: $('#place-value'),
      lavaFill: $('#lava-fill'), lavaLabel: $('#lava-label'),
      jetpackTimer: $('#jetpack-timer'), jetpackSecs: $('#jetpack-secs'),
      goldRushTimer: $('#gold-rush-timer'), goldRushSecs: $('#gold-rush-secs'),
      resultTitle: $('#result-title'), resultSubtitle: $('#result-subtitle'),
      resultHeight: $('#result-height'), resultPlace: $('#result-place'),
      resultCoins: $('#result-coins'), resultXp: $('#result-xp'),
      skinGrid: $('#skin-grid'), trailGrid: $('#trail-grid'),
      hatGrid: $('#hat-grid'), auraGrid: $('#aura-grid'), themeGrid: $('#theme-grid'),
      onboard: $('#onboarding'), onboardText: $('#onboard-text'),
      floatScores: $('#float-scores'),
      bonusTitle: $('#bonus-title'), bonusSubtitle: $('#bonus-subtitle'),
      bonusCoins: $('#bonus-coins'), bonusClaim: $('#bonus-claim'), bonusDouble: $('#bonus-double'),
      xpLevel: $('#xp-level-value'), xpValue: $('#xp-value'), xpNext: $('#xp-next'), xpFill: $('#xp-fill'),
      questCard: $('#quest-card'), questText: $('#quest-text'), questProgress: $('#quest-progress'),
      questReward: $('#quest-reward'), questX2: $('#quest-x2'),
      eventBanner: $('#event-banner'),
      levelup: $('#levelup'), levelupValue: $('#levelup-value'), levelupReward: $('#levelup-reward'),
      levelupOk: $('#levelup-ok'),
      qualityLow: $('#quality-low'), qualityHigh: $('#quality-high'),
      pauseQualityLow: $('#pause-quality-low'), pauseQualityHigh: $('#pause-quality-high'),
    };
  }

  _bind() {
    const on = (el, ev, fn, opts) => {
      if (!el) return;
      el.addEventListener(ev, fn, opts);
      this._bound.push({ el, ev, fn, opts });
    };

    on(this.els.play, 'click', () => { this.audio.resume(); this.audio.click(); this.handlers.onPlay(); });
    on(this.els.shopBtn, 'click', () => { this.audio.click(); this.showShop(); });
    on(this.els.shopClose, 'click', () => { this.audio.click(); this.hideShop(); });
    on(this.els.helpBtn, 'click', () => { this.audio.click(); this.els.help.classList.remove('hidden'); });
    on(this.els.helpClose, 'click', () => { this.audio.click(); this.els.help.classList.add('hidden'); });
    on(this.els.pauseBtn, 'click', () => { this.audio.click(); this.handlers.onPause?.(); });
    on(this.els.resume, 'click', () => { this.audio.click(); this.handlers.onResume?.(); });
    on(this.els.pauseMenu, 'click', () => { this.audio.click(); this.handlers.onMenu(); });
    on(this.els.retry, 'click', async () => {
      this.audio.click();
      this.handlers.onAdStart?.('interstitial');
      await PlatformSDK.showInterstitial('retry');
      this.handlers.onAdEnd?.('interstitial');
      this.handlers.onRetry();
    });
    on(this.els.menuBtn, 'click', () => { this.audio.click(); this.handlers.onMenu(); });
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
      if (ok) { this.handlers.onJetpack(); this.audio.jetpack(); }
      this.els.jetpack.disabled = false;
    });
    on(this.els.mute, 'click', () => {
      this.save.muted = !this.save.muted;
      this.audio.setMuted(this.save.muted);
      this._persist();
      this._updateMuteBtn();
      if (!this.save.muted) { this.audio.resume(); this.audio.click(); }
    });
    on(this.els.bonusClaim, 'click', () => { this.audio.click(); this._claimBonus(1); });
    on(this.els.bonusDouble, 'click', async () => {
      this.audio.click();
      this.els.bonusDouble.disabled = true;
      this.handlers.onAdStart?.('daily_x2');
      const ok = await PlatformSDK.showRewarded('daily_x2');
      this.handlers.onAdEnd?.('daily_x2', { rewarded: ok });
      this.els.bonusDouble.disabled = false;
      if (ok) this._claimBonus(2);
    });
    on(this.els.questCard, 'click', (e) => this._onQuestClick(e));
    on(this.els.levelupOk, 'click', () => {
      this.audio.click();
      this.els.levelup.classList.add('hidden');
      this.handlers.onLevelUpResume?.();
    });
    on(this.els.qualityLow, 'click', () => this.setQuality('low'));
    on(this.els.qualityHigh, 'click', () => this.setQuality('high'));
    on(this.els.pauseQualityLow, 'click', () => this.setQuality('low'));
    on(this.els.pauseQualityHigh, 'click', () => this.setQuality('high'));
  }

  _persist() { PlatformSDK.save(STORAGE_KEY, this.save); }
  persist() { this._persist(); }
  touchVisit() { this.save.lastVisit = Date.now(); this._persist(); }

  setQuality(q) {
    this.save.graphicsQuality = q === 'low' ? 'low' : 'high';
    this._persist();
    this._syncQualityButtons();
    this.audio.click();
    this.handlers.onQuality?.(this.save.graphicsQuality);
  }

  _syncQualityButtons() {
    const high = this.save.graphicsQuality !== 'low';
    this.els.qualityLow?.classList.toggle('active', !high);
    this.els.qualityHigh?.classList.toggle('active', high);
    this.els.pauseQualityLow?.classList.toggle('active', !high);
    this.els.pauseQualityHigh?.classList.toggle('active', high);
  }

  _updateMuteBtn() {
    this.els.mute.textContent = this.save.muted ? '🔇' : '🔊';
    this.els.mute.classList.toggle('muted', !!this.save.muted);
  }

  syncCoins() {
    const c = Math.floor(this.save.coins);
    this.els.menuCoins.textContent = String(c);
    this.els.shopCoins.textContent = String(c);
    this.els.coinValue.textContent = String(c);
    if (this.els.menuLevel) this.els.menuLevel.textContent = String(this.save.level);
    if (this.els.shopLevel) this.els.shopLevel.textContent = String(this.save.level);
  }

  syncXp() {
    const need = xpToNext(this.save.level);
    this.els.xpLevel.textContent = String(this.save.level);
    this.els.xpValue.textContent = String(Math.floor(this.save.xp));
    this.els.xpNext.textContent = String(need);
    this.els.xpFill.style.width = `${Math.min(100, (this.save.xp / need) * 100).toFixed(1)}%`;
    this.syncCoins();
  }

  addCoins(amount, { float = true, reason = '' } = {}) {
    const gain = Math.max(0, Math.floor(amount * this.coinMultiplier));
    if (!gain) return { coins: 0, xp: 0 };
    this.save.coins += gain;
    this.save.lifetimeCoins = (this.save.lifetimeCoins || 0) + gain;
    this._persist();
    this.syncCoins();
    this.audio.coin();
    if (float) this.spawnFloat(`+${gain} ◆${reason ? ` ${reason}` : ''}`);
    this.bumpQuest('totalCoins', this.save.lifetimeCoins, true);
    const xp = gain * ECONOMY.xpPerCoin;
    this.addXp(xp);
    return { coins: gain, xp };
  }

  addXp(amount) {
    let xp = Math.max(0, amount);
    if (!xp) return;
    this.save.xp += xp;
    let leveled = false;
    let rewardTotal = 0;
    while (this.save.xp >= xpToNext(this.save.level)) {
      this.save.xp -= xpToNext(this.save.level);
      this.save.level += 1;
      const reward = levelReward(this.save.level);
      this.save.coins += reward;
      this.save.lifetimeCoins = (this.save.lifetimeCoins || 0) + reward;
      rewardTotal += reward;
      leveled = true;
    }
    this._persist();
    this.syncXp();
    this.bumpQuest('level', this.save.level, true);
    if (leveled) {
      this.audio.levelUp();
      this.els.levelupValue.textContent = String(this.save.level);
      this.els.levelupReward.textContent = `+${rewardTotal} ◆ и доступ к новым тирам`;
      this.els.levelup.classList.remove('hidden');
      this.handlers.onLevelUp?.(this.save.level, rewardTotal);
      this.handlers.onLevelUpPause?.();
      this.renderShop();
      this.toast(`Уровень ${this.save.level}!`);
    }
  }

  /** Reset per-run quest counters (e.g. runCoins) at the start of a round. */
  resetRunQuestProgress() {
    const q = getQuest(this.save.questIndex);
    if (!q || this.save.questReady) return;
    if (q.type === 'runCoins' || q.type === 'survive' || q.type === 'height') {
      if ((this.save.questProgress || 0) !== 0) {
        this.save.questProgress = 0;
        this._persist();
        this.syncQuest();
      }
    }
  }

  getEquipped() {
    return {
      skin: SKINS.find((s) => s.id === this.save.skin) || SKINS[0],
      trail: TRAILS.find((t) => t.id === this.save.trail) || TRAILS[0],
      hat: HATS.find((h) => h.id === this.save.hat) || HATS[0],
      aura: AURAS.find((a) => a.id === this.save.aura) || AURAS[0],
      theme: THEMES.find((t) => t.id === this.save.theme) || THEMES[0],
    };
  }

  renderShop() {
    this.els.skinGrid.innerHTML = '';
    this.els.trailGrid.innerHTML = '';
    this.els.hatGrid.innerHTML = '';
    this.els.auraGrid.innerHTML = '';
    this.els.themeGrid.innerHTML = '';
    for (const item of SKINS) this.els.skinGrid.appendChild(this._shopCard(item, 'skin'));
    for (const item of TRAILS) this.els.trailGrid.appendChild(this._shopCard(item, 'trail'));
    for (const item of HATS) this.els.hatGrid.appendChild(this._shopCard(item, 'hat'));
    for (const item of AURAS) this.els.auraGrid.appendChild(this._shopCard(item, 'aura'));
    for (const item of THEMES) this.els.themeGrid.appendChild(this._shopCard(item, 'theme'));
  }

  _ownedKey(kind) {
    return ({
      skin: 'ownedSkins', trail: 'ownedTrails', hat: 'ownedHats',
      aura: 'ownedAuras', theme: 'ownedThemes',
    })[kind];
  }

  _shopCard(item, kind) {
    const ownedKey = this._ownedKey(kind);
    const owned = this.save[ownedKey].includes(item.id);
    const equipped = this.save[kind] === item.id;
    const lockedTier = !isTierUnlocked(item.tier || 1, this.save.level);

    const card = document.createElement('div');
    card.className = `shop-card${lockedTier && !owned ? ' locked' : ''}`;
    const swatch = document.createElement('div');
    swatch.className = 'swatch';
    const col = item.color || '#334155';
    swatch.style.background = `linear-gradient(135deg, ${col}, #111827)`;
    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = item.name;
    const tier = document.createElement('div');
    tier.className = 'tier';
    tier.textContent = lockedTier && !owned
      ? `Тир ${item.tier} · с ур. ${({ 1: 1, 2: 3, 3: 5, 4: 8, 5: 12 })[item.tier] || '?'}`
      : `Тир ${item.tier || 1}`;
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
    } else if (lockedTier) {
      btn.textContent = 'Закрыто';
      btn.disabled = true;
    } else {
      btn.textContent = 'Купить';
    }

    btn.addEventListener('click', () => {
      this.audio.resume();
      if (!owned) {
        if (lockedTier) { this.toast('Нужен выше уровень'); return; }
        if (this.save.coins < item.price) { this.toast('Не хватает монет'); this.audio.hurt(); return; }
        this.save.coins -= item.price;
        this.save[ownedKey].push(item.id);
        this.audio.buy();
        this.spawnFloat(`−${item.price} ◆`);
        this.toast(`${item.name} куплен!`);
        this.bumpQuest('buys', 1);
      } else this.audio.click();
      this.save[kind] = item.id;
      if (kind === 'hat' && item.id !== 'none') this.bumpQuest('equipHat', 1);
      this._persist();
      this.syncCoins();
      this.renderShop();
      this.handlers.onEquip(this.getEquipped());
    });

    card.append(swatch, name, tier, price, btn);
    return card;
  }

  /* ---- Quests ---- */

  syncQuest() {
    const q = getQuest(this.save.questIndex);
    const card = this.els.questCard;
    if (!q) {
      card.classList.remove('hidden', 'ready');
      card.classList.add('done-all');
      this.els.questText.textContent = 'Все задания выполнены!';
      this.els.questProgress.textContent = '18/18';
      this.els.questReward.classList.add('hidden');
      this.els.questX2.classList.add('hidden');
      return;
    }
    card.classList.remove('hidden', 'done-all');
    this.els.questText.textContent = q.text;
    const prog = Math.min(this.save.questProgress || 0, q.target);
    this.els.questProgress.textContent = `${prog}/${q.target}`;
    const ready = !!this.save.questReady || prog >= q.target;
    card.classList.toggle('ready', ready);
    this.els.questReward.classList.toggle('hidden', !ready);
    this.els.questX2.classList.toggle('hidden', !ready);
    if (ready) {
      this.els.questReward.textContent = `Забрать ◆${q.reward}`;
      this.els.questProgress.textContent = 'Готово!';
    }
  }

  bumpQuest(type, amount = 1, absolute = false) {
    const q = getQuest(this.save.questIndex);
    if (!q || q.type !== type || this.save.questReady) return;

    const prevProgress = this.save.questProgress || 0;
    let nextProgress = prevProgress;
    let becameReady = false;

    // placeTop: succeed when finishing at place <= target (e.g. top-10).
    if (type === 'placeTop') {
      if (amount <= q.target) {
        nextProgress = q.target;
        becameReady = true;
      } else {
        return;
      }
    } else if (absolute) {
      nextProgress = amount;
    } else {
      nextProgress = prevProgress + amount;
    }

    if (nextProgress >= q.target) {
      nextProgress = q.target;
      becameReady = true;
    }

    // Avoid rewriting localStorage / DOM every frame when nothing changed.
    if (nextProgress === prevProgress && !becameReady) return;

    this.save.questProgress = nextProgress;
    if (becameReady) {
      this.save.questReady = true;
      this.audio.questComplete();
      this.toast('Задание выполнено!');
    }
    this._persist();
    this.syncQuest();
  }

  async _onQuestClick(e) {
    const q = getQuest(this.save.questIndex);
    if (!q || !this.save.questReady) return;
    this.audio.click();
    const wantX2 = e.target === this.els.questX2 || e.target?.id === 'quest-x2';
    let mult = 1;
    if (wantX2) {
      this.handlers.onAdStart?.('quest_x2');
      const ok = await PlatformSDK.showRewarded('quest_x2');
      this.handlers.onAdEnd?.('quest_x2', { rewarded: ok });
      if (!ok) return;
      mult = 2;
    }
    const coins = q.reward * mult;
    this.save.questReady = false;
    this.save.questIndex += 1;
    this.save.questProgress = 0;
    this._persist();
    this.addCoins(coins, { float: true, reason: 'квест' });
    this.addXp(q.xp * mult);
    this.syncQuest();
    this.toast(mult > 1 ? `Квест x2: +${coins}` : `Квест: +${coins}`);
  }

  /* ---- Screens ---- */

  showMenu() {
    this._hideAllScreens();
    this.els.menu.classList.remove('hidden');
    this.els.hud.classList.add('hidden');
    this.els.mobile.classList.add('hidden');
    this.els.ads.classList.add('hidden');
    this.els.pauseBtn.classList.add('hidden');
    this.els.questCard.classList.add('hidden');
    this.syncCoins();
    this.syncXp();
  }

  showPause() {
    this.els.pause.classList.remove('hidden');
  }

  hidePause() {
    this.els.pause.classList.add('hidden');
  }

  showShop() {
    this.els.shop.classList.remove('hidden');
    this.renderShop();
    this.syncCoins();
  }

  hideShop() { this.els.shop.classList.add('hidden'); }

  showHud(isMobile) {
    this._hideAllScreens();
    this.els.hud.classList.remove('hidden');
    this.els.mobile.classList.toggle('hidden', !isMobile);
    this.els.pauseBtn.classList.remove('hidden');
    this.els.ads.classList.add('hidden');
    this.els.revive.disabled = false;
    this.els.jetpack.disabled = false;
    this.syncQuest();
    this.els.questCard.classList.remove('hidden');
  }

  showAds({ revive = true, jetpack = true } = {}) {
    this.els.ads.classList.remove('hidden');
    this.els.revive.classList.toggle('hidden', !revive);
    this.els.jetpack.classList.toggle('hidden', !jetpack);
  }

  hideAds() { this.els.ads.classList.add('hidden'); }

  updateHud({ height, place, lavaHeight, lavaProgress, jetpackLeft, goldRushLeft = 0 }) {
    this.els.heightValue.textContent = String(Math.floor(height));
    this.els.placeValue.textContent = String(place);
    this.els.lavaLabel.textContent = `Лава +${Math.max(0, lavaHeight).toFixed(0)} м`;
    this.els.lavaFill.style.width = `${Math.min(100, lavaProgress * 100).toFixed(1)}%`;
    if (jetpackLeft > 0) {
      this.els.jetpackTimer.classList.remove('hidden');
      this.els.jetpackSecs.textContent = jetpackLeft.toFixed(1);
    } else this.els.jetpackTimer.classList.add('hidden');
    if (goldRushLeft > 0) {
      this.els.goldRushTimer.classList.remove('hidden');
      this.els.goldRushSecs.textContent = goldRushLeft.toFixed(0);
    } else this.els.goldRushTimer.classList.add('hidden');
  }

  showResult({ win, height, place, coins, xp }) {
    this.els.result.classList.remove('hidden');
    this.els.hud.classList.add('hidden');
    this.els.mobile.classList.add('hidden');
    this.els.ads.classList.add('hidden');
    this.els.pauseBtn.classList.add('hidden');
    this.els.resultTitle.textContent = win ? 'Финиш!' : 'Лава догнала';
    this.els.resultSubtitle.textContent = win
      ? 'Ты добрался до вершины башни'
      : 'В следующий раз увернись выше';
    this.els.resultHeight.textContent = String(Math.floor(height));
    this.els.resultPlace.textContent = String(place);
    this.els.resultCoins.textContent = `+${coins}`;
    this.els.resultXp.textContent = `+${Math.floor(xp || 0)}`;
    if (win) { this.audio.win(); PlatformSDK.happyTime(); }
    else this.audio.lose();
    this.syncCoins();
    this.syncXp();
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

  showEventBanner(text) {
    this.els.eventBanner.textContent = text;
    this.els.eventBanner.classList.remove('hidden');
    this.audio.eventFanfare();
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => this.els.eventBanner.classList.add('hidden'), 3200);
  }

  maybeShowRetention() {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const lastDaily = this.save.lastDaily || 0;
    const lastVisit = this.save.lastVisit || now;
    const awayMs = Math.max(0, now - lastVisit);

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
        subtitle = subtitle ? `${subtitle} · оффлайн +${offline}` : `Оффлайн-доход за ${hours.toFixed(1)} ч`;
        if (!includesDaily) title = 'Оффлайн-доход';
      }
    }

    this._pendingBonus = bonus;
    this._pendingIncludesDaily = includesDaily;
    this.save.pendingBonus = bonus;
    this.save.pendingIncludesDaily = includesDaily;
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

  _hideAllScreens() {
    this.els.menu.classList.add('hidden');
    this.els.shop.classList.add('hidden');
    this.els.result.classList.add('hidden');
    this.els.daily.classList.add('hidden');
    this.els.help.classList.add('hidden');
    this.els.pause.classList.add('hidden');
    this.els.levelup.classList.add('hidden');
  }

  dispose() {
    clearTimeout(this._toastTimer);
    clearTimeout(this._bannerTimer);
    for (const { el, ev, fn, opts } of this._bound) el.removeEventListener(ev, fn, opts);
    this._bound.length = 0;
  }
}

function $(sel) { return document.querySelector(sel); }
