/**
 * UI layer: menus, HUD, floating texts, onboarding, retention modal.
 */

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
      loading: root.getElementById('loading'),
      moneyPill: root.getElementById('money-pill')
    };

    this.handlers = {};
    this.toastTimer = null;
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
    this._on(this.els.btnClaimBonus, 'click', () => this.emit('claimBonus', 1));
    this._on(this.els.btnClaimBonusX2, 'click', () => this.emit('claimBonus', 2));

    this.els.bottomNav?.querySelectorAll('.nav-btn').forEach((btn) => {
      this._on(btn, 'click', () => {
        const menu = btn.getAttribute('data-menu');
        this.emit('openMenu', menu);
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
    this.handlers = {};
  }

  hideLoading() {
    if (this.els.loading) this.els.loading.hidden = true;
  }

  setMoney(value) {
    if (this.els.moneyValue) this.els.moneyValue.textContent = formatMoney(value);
    if (this.els.moneyPill) {
      this.els.moneyPill.classList.remove('pulse-money');
      void this.els.moneyPill.offsetWidth;
      this.els.moneyPill.classList.add('pulse-money');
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
    this.els.btnMute.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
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
    const vip = customer?.isVip ? ' (VIP)' : '';
    this.els.offerText.textContent =
      `Клиент${vip} предлагает $${formatMoney(offer.amount)} за ${listing.typeName} ` +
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

  openBuyMenu(catalog, money, onBuy) {
    const rows = catalog.map((item) => {
      const can = money >= item.price;
      return `
        <div class="list-item">
          <div>
            <strong>${item.name}</strong>
            <span class="badge">${item.id}</span>
          </div>
          <button type="button" class="btn ${can ? 'btn-ok' : ''}" data-buy="${item.id}" ${can ? '' : 'disabled'}>
            $${formatMoney(item.price)}
          </button>
          <div class="meta">Подержанный авто. После мойки цена вырастет в ${item.sellMult.toFixed(1)}×</div>
        </div>`;
    }).join('');

    this.els.menuContent.innerHTML = `
      <h2>Закупка авто</h2>
      <p class="sub">Закажите машину — она приедет на свободный слот.</p>
      <div class="list">${rows}</div>`;

    this.els.menuContent.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => onBuy(btn.getAttribute('data-buy')));
    });
    this._openMenu('buy');
  }

  openUpgradesMenu(upgrades, money, onBuy) {
    const rows = upgrades.map((u) => {
      const owned = u.owned;
      const can = !owned && money >= u.price;
      return `
        <div class="list-item">
          <div>
            <strong>${u.title}</strong>
            ${owned ? '<span class="badge">Куплено</span>' : u.locked ? '<span class="badge locked">Закрыто</span>' : ''}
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
      <p class="sub">Расширяйте площадку и ускоряйте сервис.</p>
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
    if (kind === 'buy') this.openBuyMenu(payload.catalog, payload.money, payload.onBuy);
    if (kind === 'upgrades') this.openUpgradesMenu(payload.upgrades, payload.money, payload.onBuy);
  }
}

export function formatMoney(n) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString('en-US');
}
