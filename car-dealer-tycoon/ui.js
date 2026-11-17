/**
 * UI layer: menus, HUD, floating texts, onboarding, retention, quests, start/pause.
 */

import { TIER_NAMES } from './meta.js';

export class GameUI {
  constructor(root = document) {
    this.root = root;
    this.els = {
      moneyValue: root.getElementById('money-value'),
      boostPill: root.getElementById('boost-pill'),
      boostTimer: root.getElementById('boost-timer'),
      hint: root.getElementById('hint'),
      actionProgress: root.getElementById('action-progress'),
      actionFill: root.getElementById('action-progress-fill'),
      actionLabel: root.getElementById('action-progress-label'),
      offerPanel: root.getElementById('offer-panel'),
      offerText: root.getElementById('offer-text'),
      btnAccept: root.getElementById('btn-accept'),
      btnHaggle: root.getElementById('btn-haggle'),
      btnReject: root.getElementById('btn-reject'),
      toast: root.getElementById('toast'),
      menuOverlay: root.getElementById('menu-overlay'),
      menuContent: root.getElementById('menu-content'),
      menuClose: root.getElementById('menu-close'),
      bottomNav: root.getElementById('bottom-nav'),
      onboarding: root.getElementById('onboarding'),
      onboardingText: root.getElementById('onboarding-text'),
      floatingTexts: root.getElementById('floating-texts'),
      retentionOverlay: root.getElementById('retention-overlay'),
      retentionTitle: root.getElementById('retention-title'),
      retentionText: root.getElementById('retention-text'),
      retentionAmount: root.getElementById('retention-amount'),
      btnClaimBonus: root.getElementById('btn-claim-bonus'),
      btnClaimBonusX2: root.getElementById('btn-claim-bonus-x2'),
      btnMute: root.getElementById('btn-mute'),
      btnPause: root.getElementById('btn-pause'),
      loading: root.getElementById('loading'),
      moneyPill: root.getElementById('money-pill'),
      hud: root.getElementById('hud'),
      mobileControls: root.getElementById('mobile-controls'),
      levelValue: root.getElementById('level-value'),
      xpFill: root.getElementById('xp-fill'),
      xpLabel: root.getElementById('xp-label'),
      questCard: root.getElementById('quest-card'),
      questText: root.getElementById('quest-text'),
      questIndex: root.getElementById('quest-index'),
      questProgressFill: root.getElementById('quest-progress-fill'),
      questProgressLabel: root.getElementById('quest-progress-label'),
      questClaimRow: root.getElementById('quest-claim-row'),
      btnQuestClaim: root.getElementById('btn-quest-claim'),
      btnQuestClaimX2: root.getElementById('btn-quest-claim-x2'),
      eventBanner: root.getElementById('event-banner'),
      eventBannerTitle: root.getElementById('event-banner-title'),
      eventBannerDesc: root.getElementById('event-banner-desc'),
      startScreen: root.getElementById('start-screen'),
      btnPlay: root.getElementById('btn-play'),
      pauseOverlay: root.getElementById('pause-overlay'),
      btnResume: root.getElementById('btn-resume'),
      btnPauseMute: root.getElementById('btn-pause-mute')
    };

    this.handlers = {};
    this.toastTimer = null;
    this.bannerTimer = null;
    this.currentMenu = null;
    this._bound = [];
  }

  on(event, fn) {
    this.handlers[event] = fn;
  }

  emit(event, payload) {
    this.handlers[event]?.(payload);
  }

  bind() {
    this._on(this.els.menuClose, 'click', () => this.closeMenu());
    this._on(this.els.menuOverlay, 'click', (e) => {
      if (e.target === this.els.menuOverlay) this.closeMenu();
    });
    this._on(this.els.btnAccept, 'click', () => this.emit('offer', 'accept'));
    this._on(this.els.btnHaggle, 'click', () => this.emit('offer', 'haggle'));
    this._on(this.els.btnReject, 'click', () => this.emit('offer', 'reject'));
    this._on(this.els.btnMute, 'click', () => this.emit('mute'));
    this._on(this.els.btnPause, 'click', () => this.emit('pause'));
    this._on(this.els.btnResume, 'click', () => this.emit('resume'));
    this._on(this.els.btnPauseMute, 'click', () => this.emit('mute'));
    this._on(this.els.btnClaimBonus, 'click', () => this.emit('claimBonus', 1));
    this._on(this.els.btnClaimBonusX2, 'click', () => this.emit('claimBonus', 2));
    this._on(this.els.btnQuestClaim, 'click', () => this.emit('claimQuest', 1));
    this._on(this.els.btnQuestClaimX2, 'click', () => this.emit('claimQuest', 2));
    this._on(this.els.btnPlay, 'click', () => this.emit('play'));

    this.els.bottomNav?.querySelectorAll('.nav-btn').forEach((btn) => {
      this._on(btn, 'click', () => {
        const menu = btn.getAttribute('data-menu');
        this.emit('openMenu', menu);
      });
    });

    this.root.querySelectorAll('.q-btn').forEach((btn) => {
      this._on(btn, 'click', () => {
        const q = btn.getAttribute('data-quality');
        this.emit('quality', q);
      });
    });
  }

  _on(el, type, fn) {
    if (!el) return;
    el.addEventListener(type, fn);
    this._bound.push({ el, type, fn });
  }

  dispose() {
    for (const { el, type, fn } of this._bound) {
      el.removeEventListener(type, fn);
    }
    this._bound.length = 0;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.handlers = {};
  }

  hideLoading() {
    if (this.els.loading) this.els.loading.hidden = true;
  }

  setGameplayVisible(visible) {
    const hide = !visible;
    if (this.els.hud) this.els.hud.hidden = hide;
    if (this.els.mobileControls) this.els.mobileControls.hidden = hide;
    if (this.els.bottomNav) this.els.bottomNav.hidden = hide;
  }

  showStart() {
    if (this.els.startScreen) this.els.startScreen.hidden = false;
    this.setGameplayVisible(false);
  }

  hideStart() {
    if (this.els.startScreen) this.els.startScreen.hidden = true;
    this.setGameplayVisible(true);
  }

  showPause() {
    if (this.els.pauseOverlay) this.els.pauseOverlay.hidden = false;
  }

  hidePause() {
    if (this.els.pauseOverlay) this.els.pauseOverlay.hidden = true;
  }

  setQualityButtons(quality) {
    this.root.querySelectorAll('.q-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-quality') === quality);
    });
  }

  setMoney(value) {
    if (this.els.moneyValue) this.els.moneyValue.textContent = formatMoney(value);
    if (this.els.moneyPill) {
      this.els.moneyPill.classList.remove('pulse-money');
      void this.els.moneyPill.offsetWidth;
      this.els.moneyPill.classList.add('pulse-money');
    }
  }

  setXP(level, xp, need) {
    if (this.els.levelValue) this.els.levelValue.textContent = String(level);
    if (this.els.xpLabel) this.els.xpLabel.textContent = `${Math.floor(xp)}/${need}`;
    if (this.els.xpFill) {
      const pct = need > 0 ? Math.min(100, (xp / need) * 100) : 0;
      this.els.xpFill.style.width = `${pct}%`;
    }
  }

  setBoost(secondsLeft) {
    if (!this.els.boostPill) return;
    if (secondsLeft > 0) {
      this.els.boostPill.hidden = false;
      this.els.boostTimer.textContent = String(Math.ceil(secondsLeft));
    } else {
      this.els.boostPill.hidden = true;
    }
  }

  setMute(muted) {
    if (!this.els.btnMute) return;
    this.els.btnMute.textContent = muted ? '🔇' : '🔊';
    this.els.btnMute.classList.toggle('muted', muted);
    if (this.els.btnPauseMute) {
      this.els.btnPauseMute.textContent = muted ? 'Звук: выкл' : 'Звук: вкл';
    }
  }

  showHint(text) {
    if (!this.els.hint) return;
    if (!text) {
      this.els.hint.hidden = true;
      return;
    }
    this.els.hint.hidden = false;
    this.els.hint.textContent = text;
  }

  showActionProgress(ratio, label = 'Мойка…') {
    if (!this.els.actionProgress) return;
    this.els.actionProgress.hidden = false;
    this.els.actionFill.style.width = `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`;
    this.els.actionLabel.textContent = label;
  }

  hideActionProgress() {
    if (this.els.actionProgress) this.els.actionProgress.hidden = true;
  }

  showOffer({ customer, offer, listing }) {
    if (!this.els.offerPanel) return;
    const kind = customer?.mesh?.userData?.kind;
    const tag = kind === 'celebrity' ? ' (⭐ Звезда)'
      : kind === 'collector' ? ' (💎 Коллекционер)'
        : customer?.isVip ? ' (VIP)' : '';
    this.els.offerText.textContent =
      `Клиент${tag} предлагает $${formatMoney(offer.amount)} за ${listing.typeName} ` +
      `(ваша цена $${formatMoney(offer.ask)}).`;
    this.els.btnHaggle.disabled = !!offer.haggleUsed;
    this.els.offerPanel.hidden = false;
  }

  hideOffer() {
    if (this.els.offerPanel) this.els.offerPanel.hidden = true;
  }

  toast(message, ms = 2200) {
    if (!this.els.toast) return;
    this.els.toast.hidden = false;
    this.els.toast.textContent = message;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.els.toast.hidden = true;
    }, ms);
  }

  floatText(text, xNorm = 0.5, yNorm = 0.42, kind = 'gain') {
    if (!this.els.floatingTexts) return;
    const el = document.createElement('div');
    el.className = `float-text${kind === 'spend' ? ' spend' : kind === 'info' ? ' info' : ''}`;
    el.textContent = text;
    el.style.left = `${xNorm * 100}%`;
    el.style.top = `${yNorm * 100}%`;
    this.els.floatingTexts.appendChild(el);
    setTimeout(() => el.remove(), 1100);
  }

  showOnboarding(text) {
    if (!this.els.onboarding) return;
    this.els.onboarding.hidden = false;
    if (text) this.els.onboardingText.textContent = text;
    this.els.bottomNav?.querySelector('[data-menu="buy"]')?.classList.add('pulse');
  }

  hideOnboarding() {
    if (this.els.onboarding) this.els.onboarding.hidden = true;
    this.els.bottomNav?.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('pulse'));
  }

  showRetention({ title, text, amount }) {
    if (!this.els.retentionOverlay) return;
    this.els.retentionTitle.textContent = title;
    this.els.retentionText.textContent = text;
    this.els.retentionAmount.textContent = `+$${formatMoney(amount)}`;
    this.els.retentionOverlay.hidden = false;
  }

  hideRetention() {
    if (this.els.retentionOverlay) this.els.retentionOverlay.hidden = true;
  }

  updateQuest({ quest, index, total, progress, complete }) {
    if (!this.els.questCard) return;
    if (!quest) {
      this.els.questCard.hidden = true;
      return;
    }
    this.els.questCard.hidden = false;
    this.els.questCard.classList.toggle('complete', !!complete);
    this.els.questText.textContent = quest.text;
    this.els.questIndex.textContent = `${index + 1}/${total}`;
    const pct = Math.min(100, (progress / quest.target) * 100);
    this.els.questProgressFill.style.width = `${pct}%`;
    this.els.questProgressLabel.textContent = `${Math.min(progress, quest.target)}/${quest.target}`;
    this.els.questClaimRow.hidden = !complete;
  }

  showEventBanner(title, desc, ms = 3200) {
    if (!this.els.eventBanner) return;
    this.els.eventBanner.hidden = false;
    this.els.eventBannerTitle.textContent = title;
    this.els.eventBannerDesc.textContent = desc;
    if (this.bannerTimer) clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => {
      this.els.eventBanner.hidden = true;
    }, ms);
  }

  openBuyMenu(catalog, money, onBuy, flashSale = false) {
    const rows = catalog.map((item) => {
      const locked = item.locked;
      const can = !locked && money >= item.price;
      const tier = TIER_NAMES[item.tier] || '';
      return `
        <div class="list-item">
          <div>
            <strong>${item.name}</strong>
            <span class="badge">${tier}</span>
            ${locked ? '<span class="badge locked">LVL ' + item.minLevel + '</span>' : ''}
            ${flashSale && !locked ? '<span class="badge vip">−25%</span>' : ''}
          </div>
          <button type="button" class="btn ${can ? 'btn-ok' : ''}" data-buy="${item.id}" data-price="${item.price}" ${can ? '' : 'disabled'}>
            $${formatMoney(item.price)}
          </button>
          <div class="meta">После сервиса ×${item.sellMult.toFixed(2)} · ${locked ? 'Откроется с уровнем' : 'Подержанный авто'}</div>
        </div>`;
    }).join('');

    this.els.menuContent.innerHTML = `
      <h2>Закупка авто</h2>
      <p class="sub">${flashSale ? '🔥 Аукцион: скидка 25% на закупку!' : 'Закажите машину — она приедет на свободный слот.'}</p>
      <div class="list">${rows}</div>`;

    this.els.menuContent.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-buy');
        const price = Number(btn.getAttribute('data-price'));
        onBuy(id, Number.isFinite(price) ? price : null);
      });
    });
    this._openMenu('buy');
  }

  openUpgradesMenu(upgrades, money, onBuy) {
    const rows = upgrades.map((u) => {
      const owned = u.owned;
      const can = !owned && !u.locked && money >= u.price;
      return `
        <div class="list-item">
          <div>
            <strong>${u.title}</strong>
            ${owned ? '<span class="badge">Куплено</span>' : u.locked ? '<span class="badge locked">LVL ' + (u.minLevel || '?') + '</span>' : ''}
          </div>
          <button type="button" class="btn ${can ? 'btn-warn' : ''}" data-up="${u.id}"
            ${owned || u.locked || !can ? 'disabled' : ''}>
            ${owned ? '✓' : `$${formatMoney(u.price)}`}
          </button>
          <div class="meta">${u.desc}</div>
        </div>`;
    }).join('');

    this.els.menuContent.innerHTML = `
      <h2>Улучшения</h2>
      <p class="sub">Расширяйте площадку, маркетинг и сервис.</p>
      <div class="list">${rows}</div>`;

    this.els.menuContent.querySelectorAll('[data-up]').forEach((btn) => {
      btn.addEventListener('click', () => onBuy(btn.getAttribute('data-up')));
    });
    this._openMenu('upgrades');
  }

  openAdsMenu() {
    this.els.menuContent.innerHTML = `
      <h2>Бонусы</h2>
      <p class="sub">Rewarded-реклама (заглушка PlatformSDK).</p>
      <div class="list">
        <div class="list-item">
          <div><strong>x2 прибыль</strong></div>
          <button type="button" class="btn btn-warn" data-ad="double">Смотреть 📺</button>
          <div class="meta">Удваивает доход с продаж на 60 секунд.</div>
        </div>
        <div class="list-item">
          <div><strong>Мгновенный VIP</strong> <span class="badge vip">VIP</span></div>
          <button type="button" class="btn btn-ok" data-ad="vip">Смотреть 📺</button>
          <div class="meta">Сразу приводит VIP-покупателя на площадку.</div>
        </div>
      </div>`;

    this.els.menuContent.querySelectorAll('[data-ad]').forEach((btn) => {
      btn.addEventListener('click', () => this.emit('ad', btn.getAttribute('data-ad')));
    });
    this._openMenu('ads');
  }

  _openMenu(name) {
    this.currentMenu = name;
    this.els.menuOverlay.hidden = false;
  }

  closeMenu() {
    this.currentMenu = null;
    if (this.els.menuOverlay) this.els.menuOverlay.hidden = true;
  }

  refreshOpenMenu(kind, payload) {
    if (this.currentMenu !== kind) return;
    if (kind === 'buy') this.openBuyMenu(payload.catalog, payload.money, payload.onBuy, payload.flashSale);
    if (kind === 'upgrades') this.openUpgradesMenu(payload.upgrades, payload.money, payload.onBuy);
  }
}

export function formatMoney(n) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString('en-US');
}
