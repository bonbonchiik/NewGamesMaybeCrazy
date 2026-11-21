import { BLOCK_TYPES } from './voxel_world.js';
import { UPGRADES } from './player.js';
import { EXTRA_UPGRADES, CONTENT_TIERS, DRILL_TIERS } from './progress.js';
import { PlatformSDK } from './platform_sdk.js';

const ONBOARD_KEY = 'dig_deeper_3d_onboarded';
const DAILY_KEY = 'dig_deeper_3d_daily';
const QUALITY_KEY = 'dig_deeper_3d_quality';

export class UI {
  constructor({ player, audio, progress, quests, onSave, onTeleport, onNearSmelter, onPlay, onPause, onResume, onQuality }) {
    this.player = player;
    this.audio = audio;
    this.progress = progress;
    this.quests = quests;
    this.onSave = onSave;
    this.onTeleport = onTeleport;
    this.onNearSmelter = onNearSmelter;
    this.onPlay = onPlay;
    this.onPause = onPause;
    this.onResume = onResume;
    this.onQuality = onQuality;

    this.els = {
      coins: document.getElementById('coins-value'),
      depth: document.getElementById('depth-value'),
      backpackFill: document.getElementById('backpack-fill'),
      backpackValue: document.getElementById('backpack-value'),
      jetFill: document.getElementById('jetpack-fill'),
      toast: document.getElementById('toast'),
      shop: document.getElementById('shop-overlay'),
      inventory: document.getElementById('inventory-list'),
      upgrades: document.getElementById('upgrades-list'),
      tiers: document.getElementById('tiers-list'),
      sellTotal: document.getElementById('sell-total'),
      shopTier: document.getElementById('shop-tier-line'),
      superBanner: document.getElementById('super-drill-banner'),
      superTimer: document.getElementById('super-drill-timer'),
      loading: document.getElementById('loading'),
      loaderFill: document.getElementById('loader-fill'),
      loaderText: document.getElementById('loader-text'),
      onboard: document.getElementById('onboard'),
      daily: document.getElementById('daily-overlay'),
      dailyAmount: document.getElementById('daily-amount'),
      dailyTitle: document.getElementById('daily-title'),
      muteBtn: document.getElementById('btn-mute'),
      floatLayer: document.getElementById('float-layer'),
      hint: document.getElementById('hint-text'),
      hud: document.getElementById('hud'),
      startMenu: document.getElementById('start-menu'),
      pause: document.getElementById('pause-overlay'),
      mobile: document.getElementById('mobile-controls'),
      levelValue: document.getElementById('level-value'),
      xpFill: document.getElementById('xp-fill'),
      xpText: document.getElementById('xp-text'),
      questCard: document.getElementById('quest-card'),
      questText: document.getElementById('quest-text'),
      questReward: document.getElementById('quest-reward'),
      questActions: document.getElementById('quest-actions'),
      eventBanner: document.getElementById('event-banner'),
      levelSplash: document.getElementById('levelup-splash'),
      levelNum: document.getElementById('levelup-num'),
      levelTier: document.getElementById('levelup-tier'),
      levelReward: document.getElementById('levelup-reward'),
    };

    this._toastTimer = null;
    this._bannerTimer = null;
    this._levelTimer = null;
    this._floatTexts = [];
    this._listeners = [];
    this._shopOpen = false;
    this._pendingDaily = 0;
    this._dailyKind = 'daily';
    this.playing = false;

    this._bind();
    this._setupMobileControls();
    this._initQualityButtons();
    this.refreshQuest();
  }

  _on(el, event, handler) {
    if (!el) return;
    el.addEventListener(event, handler);
    this._listeners.push({ el, event, handler });
  }

  _bind() {
    this._on(document.getElementById('btn-play'), 'click', () => {
      this.audio.uiClick();
      this.audio.unlock();
      this.onPlay?.();
    });
    this._on(document.getElementById('btn-pause'), 'click', () => {
      this.audio.uiClick();
      this.onPause?.();
    });
    this._on(document.getElementById('btn-resume'), 'click', () => {
      this.audio.uiClick();
      this.onResume?.();
    });
    this._on(document.getElementById('btn-pause-menu'), 'click', () => {
      this.audio.uiClick();
      this.showStartMenu();
      this.onPause?.(true);
    });

    this._on(document.getElementById('btn-shop'), 'click', () => {
      this.audio.uiClick();
      this.openShop();
    });
    this._on(document.getElementById('btn-close-shop'), 'click', () => {
      this.audio.uiClick();
      this.closeShop();
    });
    this._on(document.getElementById('btn-sell'), 'click', () => {
      this.audio.uiClick();
      this.sell(1);
    });
    this._on(document.getElementById('btn-teleport'), 'click', async () => {
      this.audio.uiClick();
      await this.onTeleport?.();
    });
    this._on(document.getElementById('btn-super-drill'), 'click', () => this.rewardedSuperDrill());
    this._on(document.getElementById('btn-instant-sell'), 'click', () => this.rewardedSell());
    this._on(this.els.muteBtn, 'click', () => this.toggleMute());
    this._on(document.getElementById('btn-daily-claim'), 'click', () => this.claimDaily(1));
    this._on(document.getElementById('btn-daily-x2'), 'click', () => this.claimDailyX2());
    this._on(document.getElementById('btn-onboard-ok'), 'click', () => this.dismissOnboard());
    this._on(document.getElementById('btn-quest-claim'), 'click', () => this.claimQuest(1));
    this._on(document.getElementById('btn-quest-x2'), 'click', () => this.claimQuestX2());
    this._on(this.els.questCard, 'click', (e) => {
      if (!this.quests?.completed) return;
      if (e.target.closest('button')) return;
      this.claimQuest(1);
    });

    this._on(window, 'keydown', (e) => {
      if (e.code === 'KeyE' && this.playing) {
        if (this._shopOpen) this.closeShop();
        else if (this.onNearSmelter?.()) this.openShop();
      }
      if (e.code === 'Escape') {
        if (this._shopOpen) this.closeShop();
        else if (this.playing) this.onPause?.();
      }
    });

    const canvas = document.getElementById('game-canvas');
    this._on(canvas, 'contextmenu', (e) => e.preventDefault());
    this._on(document, 'selectstart', (e) => {
      if (e.target.closest?.('#game-root')) e.preventDefault();
    });
  }

  _initQualityButtons() {
    let q = 'high';
    try {
      q = localStorage.getItem(QUALITY_KEY) || 'high';
    } catch {
      /* ignore */
    }
    this.setQualityUI(q);
    this._on(document.getElementById('btn-quality-low'), 'click', () => this.pickQuality('low'));
    this._on(document.getElementById('btn-quality-high'), 'click', () => this.pickQuality('high'));
  }

  pickQuality(q) {
    this.audio.uiClick();
    try {
      localStorage.setItem(QUALITY_KEY, q);
    } catch {
      /* ignore */
    }
    this.setQualityUI(q);
    this.onQuality?.(q);
  }

  setQualityUI(q) {
    document.querySelectorAll('.quality-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.quality === q);
    });
  }

  getStoredQuality() {
    try {
      return localStorage.getItem(QUALITY_KEY) || 'high';
    } catch {
      return 'high';
    }
  }

  _setupMobileControls() {
    const stick = document.getElementById('move-stick');
    const knob = document.getElementById('move-knob');
    const digBtn = document.getElementById('btn-dig');
    const jetBtn = document.getElementById('btn-jet');
    if (!stick || !knob) return;

    let active = null;
    const maxR = 42;
    const setKnob = (x, y) => {
      knob.style.transform = `translate(${x}px, ${y}px)`;
    };

    const onStart = (e) => {
      if (!this.player) return;
      active = e.pointerId;
      stick.setPointerCapture?.(active);
      onMove(e);
    };
    const onMove = (e) => {
      if (!this.player || active === null || e.pointerId !== active) return;
      const rect = stick.getBoundingClientRect();
      let dx = e.clientX - (rect.left + rect.width / 2);
      let dy = e.clientY - (rect.top + rect.height / 2);
      const mag = Math.hypot(dx, dy) || 1;
      const scale = Math.min(1, maxR / mag);
      dx *= scale;
      dy *= scale;
      setKnob(dx, dy);
      this.player.mobile.x = dx / maxR;
      this.player.mobile.y = dy / maxR;
    };
    const onEnd = (e) => {
      if (active === null || e.pointerId !== active) return;
      active = null;
      setKnob(0, 0);
      if (this.player) {
        this.player.mobile.x = 0;
        this.player.mobile.y = 0;
      }
    };

    this._on(stick, 'pointerdown', onStart);
    this._on(stick, 'pointermove', onMove);
    this._on(stick, 'pointerup', onEnd);
    this._on(stick, 'pointercancel', onEnd);

    const hold = (btn, key) => {
      let holding = false;
      const off = () => {
        if (!holding || !this.player) return;
        holding = false;
        this.player.mobile[key] = false;
        if (key === 'dig') this.player.pointerDown = false;
        btn.classList.remove('pressed');
      };
      this._on(btn, 'pointerdown', (e) => {
        if (!this.player) return;
        e.preventDefault();
        e.stopPropagation();
        holding = true;
        btn.classList.add('pressed');
        try {
          btn.setPointerCapture?.(e.pointerId);
        } catch {
          /* ignore */
        }
        this.player.mobile[key] = true;
        if (key === 'dig') this.player.pointerDown = true;
        this.audio.unlock();
        this.markOnboardAction();
      });
      this._on(btn, 'pointerup', off);
      this._on(btn, 'pointercancel', off);
      this._on(window, 'pointerup', off);
      this._on(window, 'blur', off);
    };
    hold(digBtn, 'dig');
    hold(jetBtn, 'jet');
  }

  setLoading(progress, text) {
    if (!this.els.loading) return;
    this.els.loaderFill.style.width = `${Math.round(progress * 100)}%`;
    if (text) this.els.loaderText.textContent = text;
    if (progress >= 1) this.els.loading.classList.add('hidden');
  }

  showStartMenu() {
    this.playing = false;
    this.els.startMenu.classList.remove('hidden');
    this.els.hud.classList.add('hidden');
    this.els.pause.classList.add('hidden');
    this.els.mobile.classList.add('hidden');
    this.closeShop();
  }

  enterGameplay() {
    this.playing = true;
    this.els.startMenu.classList.add('hidden');
    this.els.pause.classList.add('hidden');
    this.els.hud.classList.remove('hidden');
    this.els.mobile.classList.remove('hidden');
    if (this.els.hint) {
      this.els.hint.style.opacity = '0.9';
      this.els.hint.classList.remove('hidden');
      clearTimeout(this._hintTimer);
      this._hintTimer = setTimeout(() => {
        if (!this.els.hint) return;
        this.els.hint.style.transition = 'opacity 0.8s ease';
        this.els.hint.style.opacity = '0';
        setTimeout(() => this.els.hint?.classList.add('hidden'), 850);
      }, 6000);
    }
    this.refreshQuest();
  }

  showPause() {
    this.els.pause.classList.remove('hidden');
  }

  hidePause() {
    this.els.pause.classList.add('hidden');
  }

  toggleMute() {
    const next = !this.audio.muted;
    this.audio.setMuted(next);
    PlatformSDK.setMute(next);
    this.els.muteBtn.textContent = next ? '🔇' : '🔊';
    this.els.muteBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    this.audio.uiClick();
  }

  syncMuteButton() {
    const muted = this.audio.muted;
    this.els.muteBtn.textContent = muted ? '🔇' : '🔊';
    this.els.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  maybeShowOnboarding() {
    try {
      if (localStorage.getItem(ONBOARD_KEY) === '1') {
        this.els.onboard?.classList.add('hidden');
        return;
      }
    } catch {
      /* show */
    }
    this.els.onboard?.classList.remove('hidden');
  }

  dismissOnboard() {
    try {
      localStorage.setItem(ONBOARD_KEY, '1');
    } catch {
      /* ignore */
    }
    this.els.onboard?.classList.add('hidden');
    this.audio.uiClick();
  }

  markOnboardAction() {
    if (!this.els.onboard || this.els.onboard.classList.contains('hidden')) return;
    this.dismissOnboard();
  }

  maybeShowRetentionBonus(save) {
    const now = Date.now();
    let lastDaily = 0;
    try {
      lastDaily = Number(localStorage.getItem(DAILY_KEY) || 0);
    } catch {
      lastDaily = 0;
    }
    const lastVisit = save?.lastVisit || 0;
    const dayMs = 24 * 60 * 60 * 1000;
    const offlineMs = lastVisit ? now - lastVisit : 0;

    let amount = 0;
    let title = 'Ежедневный бонус';
    let kind = 'daily';

    if (!lastDaily || now - lastDaily >= dayMs) {
      amount = 40 + ((this.progress?.playerLevel || 1) + (this.player?.levels?.pack || 0)) * 8;
      title = 'Ежедневный бонус';
      kind = 'daily';
    } else if (offlineMs > 3 * 60 * 1000) {
      const minutes = Math.min(180, Math.floor(offlineMs / 60000));
      amount = Math.max(5, minutes * (2 + (this.player?.levels?.pack || 0)));
      title = 'Оффлайн-доход';
      kind = 'offline';
    }

    if (amount <= 0) {
      this.els.daily?.classList.add('hidden');
      return;
    }

    this._pendingDaily = amount;
    this._dailyKind = kind;
    this.els.dailyTitle.textContent = title;
    this.els.dailyAmount.textContent = `+${amount} 🪙`;
    this.els.daily?.classList.remove('hidden');
  }

  claimDaily(mult = 1) {
    const gain = Math.round(this._pendingDaily * mult);
    if (gain <= 0 || !this.player) return;
    this.player.coins += gain;
    if (this._dailyKind === 'daily') {
      try {
        localStorage.setItem(DAILY_KEY, String(Date.now()));
      } catch {
        /* ignore */
      }
    }
    this._pendingDaily = 0;
    this.els.daily?.classList.add('hidden');
    this.audio.daily();
    this.toast(`Получено ${gain} монет`);
    this.spawnFloatScreen(window.innerWidth / 2, window.innerHeight * 0.4, `+${gain}`, '#ffd56a');
    this.onSave?.();
    this.refreshShop();
  }

  async claimDailyX2() {
    this.audio.uiClick();
    const ok = await PlatformSDK.showRewarded('daily_x2');
    if (ok) {
      this.audio.reward();
      this.claimDaily(2);
    } else this.toast('Реклама недоступна');
  }

  showEventBanner(text, kind = 'gold') {
    const el = this.els.eventBanner;
    el.textContent = text;
    el.className = kind;
    el.classList.remove('hidden');
    clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => el.classList.add('hidden'), 4200);
  }

  showLevelUp(info) {
    this.els.levelNum.textContent = String(info.level);
    this.els.levelTier.textContent = info.tierTitle ? `Открыто: ${info.tierTitle}` : (info.drill?.name || '');
    this.els.levelReward.textContent = `+${info.reward} 🪙 · ${info.drill?.name || ''}`;
    this.els.levelSplash.classList.remove('hidden');
    clearTimeout(this._levelTimer);
    this._levelTimer = setTimeout(() => this.els.levelSplash.classList.add('hidden'), 2200);
  }

  refreshQuest() {
    const q = this.quests?.current;
    if (!q) {
      this.els.questText.textContent = 'Все задания выполнены!';
      this.els.questReward.textContent = 'Ты легенда шахты';
      this.els.questActions.classList.add('hidden');
      this.els.questCard.classList.remove('ready');
      return;
    }
    this.els.questText.textContent = q.text;
    this.els.questReward.textContent = `Награда: ${q.reward} 🪙 · ${q.xp} XP`;
    if (this.quests.completed) {
      this.els.questCard.classList.add('ready');
      this.els.questActions.classList.remove('hidden');
    } else {
      this.els.questCard.classList.remove('ready');
      this.els.questActions.classList.add('hidden');
    }
  }

  claimQuest(mult = 1) {
    if (!this.quests?.completed || !this.player) return;
    const q = this.quests.claim();
    if (!q) return;
    const coins = Math.round(q.reward * mult);
    this.player.coins += coins;
    this.progress?.addXp(q.xp * mult);
    this.audio.questComplete();
    this.toast(`Задание: +${coins} 🪙`);
    this.spawnFloatScreen(window.innerWidth - 120, 160, `+${coins}`, '#3ddc97');
    this.refreshQuest();
    this.onSave?.();
  }

  async claimQuestX2() {
    this.audio.uiClick();
    const ok = await PlatformSDK.showRewarded('quest_x2');
    if (ok) {
      this.audio.reward();
      this.claimQuest(2);
    } else this.toast('Реклама недоступна');
  }

  openShop() {
    this._shopOpen = true;
    this.els.shop.classList.remove('hidden');
    this.refreshShop();
    PlatformSDK.gameplayStop();
  }

  closeShop() {
    this._shopOpen = false;
    this.els.shop.classList.add('hidden');
    if (this.playing) PlatformSDK.gameplayStart();
    this.onSave?.();
  }

  refreshShop() {
    if (!this._shopOpen || !this.player) return;
    const inv = this.els.inventory;
    inv.innerHTML = '';
    let total = 0;
    const entries = Object.entries(this.player.inventory);
    if (!entries.length) {
      inv.innerHTML = '<div class="inv-row empty">Рюкзак пуст — копай глубже!</div>';
    } else {
      for (const [key, count] of entries) {
        const type = BLOCK_TYPES[key];
        const sum = (type?.price || 0) * count;
        total += sum;
        const row = document.createElement('div');
        row.className = 'inv-row';
        row.innerHTML = `
          <div>
            <div class="ore-name">${type?.name || key}</div>
            <div class="ore-meta">${count} шт · ${type?.price || 0}🪙 / шт</div>
          </div>
          <div class="ore-sum">${sum}🪙</div>
        `;
        inv.appendChild(row);
      }
    }
    const eventMul = window.__digDeeper?.events?.sellMultiplier || 1;
    const fortune = this.progress?.fortuneMul || 1;
    const preview = Math.round(total * eventMul * fortune);
    this.els.sellTotal.textContent = `Итого: ${preview} 🪙${eventMul > 1 ? ' (лихорадка ×2)' : ''}`;

    const tier = CONTENT_TIERS.filter((t) => (this.progress?.playerLevel || 1) >= t.level).at(-1);
    this.els.shopTier.textContent = `${tier?.title || 'Поверхность'} · ${this.progress?.drillTier?.name || 'Бур'}`;

    const list = this.els.upgrades;
    list.innerHTML = '';
    const allUpgrades = { ...UPGRADES };
    for (const key of Object.keys(allUpgrades)) {
      list.appendChild(this._upgradeRow(key, allUpgrades[key], false));
    }
    for (const key of Object.keys(EXTRA_UPGRADES)) {
      list.appendChild(this._upgradeRow(key, EXTRA_UPGRADES[key], true));
    }

    list.querySelectorAll('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-upgrade');
        const extra = btn.getAttribute('data-extra') === '1';
        let ok = false;
        if (extra) ok = this.progress.tryBuyExtra(key, this.player);
        else ok = this.player.tryBuy(key);
        if (ok) {
          if (!extra) this.progress?.noteUpgrade();
          else this.progress?.addXp(12);
          this.audio.upgrade();
          this.toast(`${(extra ? EXTRA_UPGRADES : UPGRADES)[key].label} улучшена!`);
          this.spawnFloatScreen(btn.getBoundingClientRect().left, btn.getBoundingClientRect().top, 'UP!', '#3ddc97');
          this.refreshShop();
          this.onSave?.();
        }
      });
    });

    const tiers = this.els.tiers;
    tiers.innerHTML = '';
    for (const t of DRILL_TIERS) {
      const unlocked = (this.progress?.playerLevel || 1) >= t.unlockLevel;
      const row = document.createElement('div');
      row.className = `tier-row ${unlocked ? 'unlocked' : 'locked'}`;
      row.innerHTML = `
        <div><strong>${t.name}</strong><div class="ore-meta">×${t.powerMul} мощность</div></div>
        <div>${unlocked ? '✓' : `Ур. ${t.unlockLevel}`}</div>
      `;
      tiers.appendChild(row);
    }
    for (const t of CONTENT_TIERS) {
      const unlocked = (this.progress?.playerLevel || 1) >= t.level;
      const row = document.createElement('div');
      row.className = `tier-row ${unlocked ? 'unlocked' : 'locked'}`;
      row.innerHTML = `
        <div><strong>${t.title}</strong><div class="ore-meta">${t.desc}</div></div>
        <div>${unlocked ? '✓' : `Ур. ${t.level}`}</div>
      `;
      tiers.appendChild(row);
    }
  }

  _upgradeRow(key, u, extra) {
    const level = extra ? (this.progress.levels[key] || 0) : this.player.levels[key];
    const cost = extra ? this.progress.upgradeCost(key) : this.player.upgradeCost(key);
    const unlocked = extra ? this.progress.isUpgradeUnlocked(key) : true;
    const can = unlocked && this.player.coins >= cost;
    const row = document.createElement('div');
    row.className = 'upgrade-row';
    row.innerHTML = `
      <div class="left">
        <div class="upgrade-name">${u.label}</div>
        <div class="upgrade-meta">${unlocked ? `Ур. ${level} → ${level + 1}` : `Откроется на ур. ${u.unlockLevel}`}</div>
      </div>
      <button type="button" class="upgrade-btn" data-upgrade="${key}" data-extra="${extra ? 1 : 0}" ${can ? '' : 'disabled'}>
        ${unlocked ? `${cost} 🪙` : '🔒'}
      </button>
    `;
    return row;
  }

  sell(multiplier = 1) {
    const eventMul = window.__digDeeper?.events?.sellMultiplier || 1;
    const fortune = this.progress?.fortuneMul || 1;
    const gained = this.player.sellAll(BLOCK_TYPES, multiplier * eventMul * fortune);
    if (gained <= 0) {
      this.toast('Нечего продавать');
      return 0;
    }
    this.progress?.noteSold(gained);
    this.toast(`Продано за ${gained} 🪙`);
    this.spawnFloatScreen(window.innerWidth / 2, window.innerHeight * 0.55, `+${gained}`, '#ffd56a');
    this.refreshShop();
    this.onSave?.();
    return gained;
  }

  async rewardedSuperDrill() {
    this.audio.uiClick();
    const btn = document.getElementById('btn-super-drill');
    btn.disabled = true;
    const ok = await PlatformSDK.showRewarded('super_drill');
    if (ok) {
      this.player.activateSuperDrill(60);
      this.audio.reward();
      this.toast('Супер-бур на 60 секунд!');
      this.els.superBanner.classList.remove('hidden');
    } else this.toast('Реклама недоступна');
    btn.disabled = false;
  }

  async rewardedSell() {
    this.audio.uiClick();
    if (this.player.packUsed <= 0) {
      this.toast('Рюкзак пуст');
      return;
    }
    const btn = document.getElementById('btn-instant-sell');
    btn.disabled = true;
    const ok = await PlatformSDK.showRewarded('sell_x2');
    if (ok) {
      this.audio.reward();
      if (!this._shopOpen) this.openShop();
      this.sell(2);
    } else this.toast('Реклама недоступна');
    btn.disabled = false;
  }

  toast(msg) {
    const el = this.els.toast;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.add('hidden'), 2200);
  }

  spawnFloatScreen(x, y, text, color = '#fff') {
    const node = document.createElement('div');
    node.className = 'float-text';
    node.textContent = text;
    node.style.left = `${x}px`;
    node.style.top = `${y}px`;
    node.style.color = color;
    this.els.floatLayer.appendChild(node);
    this._floatTexts.push({ node, age: 0, life: 0.9 });
  }

  update(dt) {
    if (!this.player || !this.playing) return;
    const p = this.player;
    const stats = p.stats;
    this.els.coins.textContent = String(Math.floor(p.coins));
    const depth = Math.max(0, Math.floor(-p.position.y));
    this.els.depth.textContent = `${depth} м`;
    const used = p.packUsed;
    const pct = Math.min(100, (used / stats.pack) * 100);
    this.els.backpackFill.style.width = `${pct}%`;
    this.els.backpackValue.textContent = `${used} / ${stats.pack}`;
    this.els.backpackFill.classList.toggle('full', used >= stats.pack);
    this.els.jetFill.style.transform = `scaleY(${p.jetFuel})`;

    if (this.progress) {
      this.els.levelValue.textContent = String(this.progress.playerLevel);
      this.els.xpFill.style.width = `${Math.round(this.progress.xpPct * 100)}%`;
      this.els.xpText.textContent = `${Math.floor(this.progress.xp)} / ${this.progress.xpNeeded}`;
    }

    if (p.superDrillActive) {
      this.els.superBanner.classList.remove('hidden');
      this.els.superTimer.textContent = String(Math.ceil((p.superDrillUntil - performance.now()) / 1000));
    } else {
      this.els.superBanner.classList.add('hidden');
    }

    for (const ft of this._floatTexts) {
      ft.age += dt;
      const t = ft.age / ft.life;
      ft.node.style.opacity = String(1 - t);
      ft.node.style.transform = `translate(-50%, ${-t * 48}px)`;
    }
    this._floatTexts = this._floatTexts.filter((ft) => {
      if (ft.age >= ft.life) {
        ft.node.remove();
        return false;
      }
      return true;
    });
  }

  dispose() {
    clearTimeout(this._toastTimer);
    clearTimeout(this._bannerTimer);
    clearTimeout(this._levelTimer);
    for (const { el, event, handler } of this._listeners) {
      el.removeEventListener(event, handler);
    }
    this._listeners.length = 0;
    for (const ft of this._floatTexts) ft.node.remove();
    this._floatTexts.length = 0;
  }
}
