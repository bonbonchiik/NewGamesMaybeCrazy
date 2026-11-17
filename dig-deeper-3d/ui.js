import { BLOCK_TYPES } from './voxel_world.js';
import { UPGRADES } from './player.js';
import { PlatformSDK } from './platform_sdk.js';

const ONBOARD_KEY = 'dig_deeper_3d_onboarded';
const DAILY_KEY = 'dig_deeper_3d_daily';

export class UI {
  constructor({ player, audio, onSave, onTeleport, onNearSmelter }) {
    this.player = player;
    this.audio = audio;
    this.onSave = onSave;
    this.onTeleport = onTeleport;
    this.onNearSmelter = onNearSmelter;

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
      sellTotal: document.getElementById('sell-total'),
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
    };

    this._toastTimer = null;
    this._floatTexts = [];
    this._listeners = [];
    this._shopOpen = false;
    this._pendingDaily = 0;
    this._dailyKind = 'daily';

    this._bind();
    this._setupMobileControls();
  }

  _on(el, event, handler) {
    if (!el) return;
    el.addEventListener(event, handler);
    this._listeners.push({ el, event, handler });
  }

  _bind() {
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

    this._on(window, 'keydown', (e) => {
      if (e.code === 'KeyE') {
        if (this._shopOpen) this.closeShop();
        else if (this.onNearSmelter?.()) this.openShop();
      }
      if (e.code === 'Escape' && this._shopOpen) this.closeShop();
    });

    // Запрет контекстного меню / выделения на канвасе
    const canvas = document.getElementById('game-canvas');
    this._on(canvas, 'contextmenu', (e) => e.preventDefault());
    this._on(document, 'selectstart', (e) => {
      if (e.target.closest?.('#game-root')) e.preventDefault();
    });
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
      active = e.pointerId;
      stick.setPointerCapture?.(active);
      onMove(e);
    };
    const onMove = (e) => {
      // Двигаем только при активном нажатии (не на hover)
      if (active === null || e.pointerId !== active) return;
      const rect = stick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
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
      this.player.mobile.x = 0;
      this.player.mobile.y = 0;
    };

    this._on(stick, 'pointerdown', onStart);
    this._on(stick, 'pointermove', onMove);
    this._on(stick, 'pointerup', onEnd);
    this._on(stick, 'pointercancel', onEnd);

    const hold = (btn, key) => {
      let holding = false;
      const off = () => {
        if (!holding) return;
        holding = false;
        this.player.mobile[key] = false;
        if (key === 'dig') this.player.pointerDown = false;
        btn.classList.remove('pressed');
      };
      this._on(btn, 'pointerdown', (e) => {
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
    if (progress >= 1) {
      this.els.loading.classList.add('hidden');
    }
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
      /* show anyway */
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

  /**
   * Ежедневный бонус или оффлайн-доход.
   */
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
      amount = 40 + (this.player.levels.drill + this.player.levels.pack) * 8;
      title = 'Ежедневный бонус';
      kind = 'daily';
    } else if (offlineMs > 3 * 60 * 1000) {
      const minutes = Math.min(180, Math.floor(offlineMs / 60000));
      amount = Math.max(5, minutes * (2 + this.player.levels.pack));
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
    if (gain <= 0) return;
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
    } else {
      this.toast('Реклама недоступна');
    }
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
    PlatformSDK.gameplayStart();
    this.onSave?.();
  }

  refreshShop() {
    if (!this._shopOpen) return;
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
    this.els.sellTotal.textContent = `Итого: ${total} 🪙`;

    const list = this.els.upgrades;
    list.innerHTML = '';
    for (const key of Object.keys(UPGRADES)) {
      const u = UPGRADES[key];
      const cost = this.player.upgradeCost(key);
      const level = this.player.levels[key];
      const row = document.createElement('div');
      row.className = 'upgrade-row';
      const can = this.player.coins >= cost;
      row.innerHTML = `
        <div class="left">
          <div class="upgrade-name">${u.label}</div>
          <div class="upgrade-meta">Ур. ${level} → ${level + 1}</div>
        </div>
        <button type="button" class="upgrade-btn" data-upgrade="${key}" ${can ? '' : 'disabled'}>
          ${cost} 🪙
        </button>
      `;
      list.appendChild(row);
    }

    list.querySelectorAll('[data-upgrade]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-upgrade');
        if (this.player.tryBuy(key)) {
          this.toast(`${UPGRADES[key].label} улучшена!`);
          this.spawnFloatScreen(btn.getBoundingClientRect().left, btn.getBoundingClientRect().top, 'UP!', '#3ddc97');
          this.refreshShop();
          this.onSave?.();
        }
      });
    });
  }

  sell(multiplier = 1) {
    const gained = this.player.sellAll(BLOCK_TYPES, multiplier);
    if (gained <= 0) {
      this.toast('Нечего продавать');
      return 0;
    }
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
    } else {
      this.toast('Реклама недоступна');
    }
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
    } else {
      this.toast('Реклама недоступна');
    }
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
    const item = { node, age: 0, life: 0.9 };
    this._floatTexts.push(item);
  }

  update(dt) {
    const p = this.player;
    const stats = p.stats;
    this.els.coins.textContent = String(Math.floor(p.coins));
    const depth = Math.max(0, Math.floor(-p.position.y));
    this.els.depth.textContent = `${depth} м`;
    const used = p.packUsed;
    const pct = Math.min(100, (used / stats.pack) * 100);
    this.els.backpackFill.style.width = `${pct}%`;
    this.els.backpackValue.textContent = `${used} / ${stats.pack}`;
    if (used >= stats.pack) this.els.backpackFill.classList.add('full');
    else this.els.backpackFill.classList.remove('full');

    this.els.jetFill.style.transform = `scaleY(${p.jetFuel})`;

    if (p.superDrillActive) {
      this.els.superBanner.classList.remove('hidden');
      this.els.superTimer.textContent = String(Math.ceil((p.superDrillUntil - performance.now()) / 1000));
    } else {
      this.els.superBanner.classList.add('hidden');
    }

    // float texts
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

    if (this._shopOpen) {
      // лёгкий рефреш кнопок по монетам без полного rebuild слишком часто не нужен
    }
  }

  dispose() {
    clearTimeout(this._toastTimer);
    for (const { el, event, handler } of this._listeners) {
      el.removeEventListener(event, handler);
    }
    this._listeners.length = 0;
    for (const ft of this._floatTexts) ft.node.remove();
    this._floatTexts.length = 0;
  }
}
