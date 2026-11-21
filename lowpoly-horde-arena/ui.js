import { PlatformSDK } from './platform.js';
import { WEAPON_DEFS, SHOP_ORDER } from './weapons.js';
import { audio } from './audio.js';

export const PERKS = [
  { id: 'speed', title: '+Скорость', desc: '+18% к скорости бега', icon: '>>', apply: (p) => { p.speedMult *= 1.18; } },
  { id: 'damage', title: '+Урон', desc: '+25% урона оружия', icon: '!!', apply: (p) => { p.damageMult *= 1.25; } },
  { id: 'firerate', title: 'Скорострельность', desc: '+20% rate of fire', icon: '>>', apply: (p) => { p.fireRateMult *= 1.2; } },
  { id: 'vamp', title: 'Вампиризм', desc: 'Лечение 4 HP за убийство', icon: '++', apply: (p) => { p.vamp += 4; } },
  { id: 'armor', title: 'Броня', desc: '-15% входящего урона', icon: '[]', apply: (p) => { p.armor = Math.min(0.6, p.armor + 0.15); } },
  { id: 'magnet', title: 'Магнит', desc: '+40% радиус сбора', icon: '()', apply: (p) => { p.magnetMult *= 1.4; } },
  { id: 'turret', title: 'Турель', desc: 'Союзник-турель на арену', icon: '**', apply: (p) => { p.wantTurret = true; } },
  { id: 'maxhp', title: '+Макс HP', desc: '+25 к запасу здоровья', icon: 'HP', apply: (p) => { p.maxHp += 25; p.hp = Math.min(p.maxHp, p.hp + 25); } },
  { id: 'crit', title: 'Крит', desc: '12% шанс x2 урона', icon: 'XX', apply: (p) => { p.critChance = Math.min(0.45, (p.critChance || 0) + 0.12); } },
  { id: 'reload', title: 'Запасы', desc: '+30 патронов к текущему', icon: 'AM', apply: (p, game) => {
    const id = game.weapons.current;
    if (Number.isFinite(game.weapons.ammo[id])) game.weapons.ammo[id] += 30;
  } },
  { id: 'drone', title: 'Дрон', desc: 'Вторая турель-помощник', icon: 'DR', apply: (p) => { p.wantTurret = true; p.wantExtraTurret = true; } },
  { id: 'lucky', title: 'Удача', desc: '+20% монет с убийств', icon: '$$', apply: (p) => { p.coinMult = (p.coinMult || 1) * 1.2; } },
];

export class UI {
  constructor(game) {
    this.game = game;
    this.els = {
      hud: document.getElementById('hud'),
      wave: document.getElementById('hud-wave'),
      hp: document.getElementById('hud-hp'),
      xp: document.getElementById('hud-xp'),
      level: document.getElementById('hud-level'),
      coins: document.getElementById('hud-coins'),
      score: document.getElementById('hud-score'),
      meta: document.getElementById('hud-meta'),
      weaponName: document.getElementById('weapon-name'),
      weaponAmmo: document.getElementById('weapon-ammo'),
      waveBanner: document.getElementById('wave-banner'),
      fps: document.getElementById('fps-meter'),
      menu: document.getElementById('menu-screen'),
      pause: document.getElementById('pause-screen'),
      perk: document.getElementById('perk-screen'),
      perkCards: document.getElementById('perk-cards'),
      shopRow: document.getElementById('shop-row'),
      gameover: document.getElementById('gameover-screen'),
      goScore: document.getElementById('go-score'),
      goWave: document.getElementById('go-wave'),
      goRecord: document.getElementById('go-record'),
      menuRecord: document.getElementById('menu-record'),
      menuMeta: document.getElementById('menu-meta'),
      toast: document.getElementById('ad-toast'),
      mobile: document.getElementById('mobile-controls'),
      floatLayer: document.getElementById('float-layer'),
      onboard: document.getElementById('onboard-hint'),
      daily: document.getElementById('daily-screen'),
      dailyAmount: document.getElementById('daily-amount'),
      muteBtn: document.getElementById('btn-mute'),
      questCard: document.getElementById('quest-card'),
      questText: document.getElementById('quest-text'),
      questProgress: document.getElementById('quest-progress'),
      questClaim: document.getElementById('quest-claim'),
      questX2: document.getElementById('quest-x2'),
      eventBanner: document.getElementById('event-banner'),
    };

    this._bannerTimer = null;
    this._toastTimer = null;
    this._eventTimer = null;
    this._bound = [];
    this._floatPool = [];
    this._questClaiming = false;
    this.record = PlatformSDK.getItem('highscore', 0) || 0;
    this.els.menuRecord.textContent = String(this.record);
    this._updateMuteBtn();
    this._syncQualityButtons();
    this._bindStatic();
  }

  _on(el, ev, fn) {
    if (!el) return;
    el.addEventListener(ev, fn);
    this._bound.push({ el, ev, fn });
  }

  _bindStatic() {
    this._on(this.els.muteBtn, 'click', () => {
      audio.unlock();
      const muted = audio.toggleMute();
      this._updateMuteBtn();
      if (!muted) audio.uiClick();
    });

    this._on(document.getElementById('btn-start'), 'click', () => {
      audio.unlock();
      audio.uiClick();
      this.game.startRun();
    });

    this._on(document.getElementById('btn-restart'), 'click', () => {
      audio.unlock();
      audio.uiClick();
      this.game.startRun();
    });

    this._on(document.getElementById('btn-menu'), 'click', () => {
      audio.uiClick();
      this.game.returnToMenu();
    });

    this._on(document.getElementById('btn-pause'), 'click', () => {
      audio.uiClick();
      this.game.togglePause();
    });

    this._on(document.getElementById('btn-resume'), 'click', () => {
      audio.uiClick();
      this.game.togglePause(false);
    });

    this._on(document.getElementById('btn-pause-menu'), 'click', () => {
      audio.uiClick();
      this.game.returnToMenu();
    });

    this._on(document.getElementById('btn-quality-low'), 'click', () => {
      audio.uiClick();
      this.game.setQuality('low');
      this._syncQualityButtons();
    });
    this._on(document.getElementById('btn-quality-high'), 'click', () => {
      audio.uiClick();
      this.game.setQuality('high');
      this._syncQualityButtons();
    });

    this._on(document.getElementById('btn-revive'), 'click', async () => {
      audio.uiClick();
      this.toast('Загрузка рекламы…');
      const ok = await PlatformSDK.showRewarded('revive_nuke');
      if (ok) {
        audio.win();
        this.game.reviveWithNuke();
      } else {
        this.toast('Реклама недоступна');
      }
    });

    this._on(document.getElementById('btn-daily-claim'), 'click', () => {
      if (this._dailyClaiming) return;
      audio.uiClick();
      this.game.claimDaily(1);
    });

    this._on(document.getElementById('btn-daily-x2'), 'click', async () => {
      if (this._dailyClaiming || !this._dailyInfo) return;
      audio.uiClick();
      const snapshot = { ...this._dailyInfo };
      this._setDailyBusy(true);
      this.toast('Загрузка рекламы…');
      const ok = await PlatformSDK.showRewarded('daily_x2');
      if (ok) {
        audio.daily();
        this.game.claimDaily(2, snapshot);
      } else {
        this._setDailyBusy(false);
        this.toast('Реклама недоступна');
      }
    });

    this._on(document.getElementById('btn-daily-close'), 'click', () => {
      if (this._dailyClaiming) {
        this.toast('Дождись окончания рекламы');
        return;
      }
      audio.uiClick();
      this.hideDaily();
    });

    this._on(this.els.questCard, 'click', async (e) => {
      if (!this.game.meta?.questReady || this._questClaiming) return;
      const wantX2 = e.target === this.els.questX2 || e.target?.id === 'quest-x2';
      audio.uiClick();
      if (wantX2) {
        this._questClaiming = true;
        this.toast('Загрузка рекламы…');
        const ok = await PlatformSDK.showRewarded('quest_x2');
        this._questClaiming = false;
        if (ok) this.game.claimQuest(2);
        else this.toast('Реклама недоступна');
      } else {
        this.game.claimQuest(1);
      }
    });
  }

  _setDailyBusy(busy) {
    this._dailyClaiming = !!busy;
    for (const id of ['btn-daily-claim', 'btn-daily-x2', 'btn-daily-close']) {
      const el = document.getElementById(id);
      if (el) el.disabled = !!busy;
    }
  }

  _syncQualityButtons() {
    const q = this.game.quality || PlatformSDK.getItem('graphicsQuality', 'high') || 'high';
    document.getElementById('btn-quality-low')?.classList.toggle('active', q === 'low');
    document.getElementById('btn-quality-high')?.classList.toggle('active', q === 'high');
  }

  dispose() {
    for (const { el, ev, fn } of this._bound) el.removeEventListener(ev, fn);
    this._bound.length = 0;
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    if (this._toastTimer) clearTimeout(this._toastTimer);
    if (this._eventTimer) clearTimeout(this._eventTimer);
  }

  _updateMuteBtn() {
    if (!this.els.muteBtn) return;
    this.els.muteBtn.setAttribute('aria-label', audio.muted ? 'Включить звук' : 'Выключить звук');
    this.els.muteBtn.setAttribute('title', audio.muted ? 'Звук выкл' : 'Звук');
    this.els.muteBtn.classList.toggle('muted', audio.muted);
  }

  showMenu() {
    this.els.menu.classList.remove('hidden');
    this.els.hud.classList.add('hidden');
    this.els.perk.classList.add('hidden');
    this.els.gameover.classList.add('hidden');
    this.els.pause?.classList.add('hidden');
    this.els.mobile.classList.add('hidden');
    this.els.menuRecord.textContent = String(this.record);
    if (this.els.menuMeta) this.els.menuMeta.textContent = String(this.game.meta?.metaLevel || 1);
  }

  showPause(show) {
    this.els.pause?.classList.toggle('hidden', !show);
  }

  showHud(mobile) {
    this.els.menu.classList.add('hidden');
    this.els.gameover.classList.add('hidden');
    this.els.perk.classList.add('hidden');
    this.els.pause?.classList.add('hidden');
    this.els.hud.classList.remove('hidden');
    this.els.mobile.classList.toggle('hidden', !mobile);
    this.updateQuest();
  }

  updateHud(state) {
    this.els.wave.textContent = String(state.wave);
    this.els.hp.style.transform = `scaleX(${Math.max(0, state.hp / state.maxHp)})`;
    const xpNeed = state.xpToLevel;
    this.els.xp.style.transform = `scaleX(${Math.max(0, Math.min(1, state.xp / xpNeed))})`;
    this.els.level.textContent = `Lv.${state.level}`;
    this.els.coins.textContent = String(state.coins);
    this.els.score.textContent = String(state.score);
    if (this.els.meta) this.els.meta.textContent = `M${state.metaLevel || 1}`;
    this.els.weaponName.textContent = state.weaponName;
    this.els.weaponAmmo.textContent = Number.isFinite(state.ammo) ? String(state.ammo) : '∞';
    this.updateQuest();
  }

  updateQuest() {
    const meta = this.game.meta;
    if (!meta || !this.els.questCard) return;
    const q = meta.currentQuest();
    if (!q) {
      this.els.questText.textContent = 'Все задания выполнены!';
      this.els.questProgress.textContent = 'MAX';
      this.els.questCard.classList.remove('ready');
      this.els.questClaim.classList.add('hidden');
      this.els.questX2.classList.add('hidden');
      return;
    }
    this.els.questText.textContent = q.text;
    this.els.questProgress.textContent = `${Math.min(meta.questProgress, q.target)}/${q.target}`;
    const ready = meta.questReady;
    this.els.questCard.classList.toggle('ready', ready);
    this.els.questClaim.classList.toggle('hidden', !ready);
    this.els.questX2.classList.toggle('hidden', !ready);
  }

  setFps(n) {
    if (!this.els.fps || this.els.fps.hidden) return;
    this.els.fps.textContent = `${n} FPS`;
    this.els.fps.classList.toggle('low', n < 50);
  }

  showWaveBanner(text) {
    this.els.waveBanner.textContent = text;
    this.els.waveBanner.classList.remove('hidden');
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => {
      this.els.waveBanner.classList.add('hidden');
      this._bannerTimer = null;
    }, 1800);
  }

  showEventBanner(title, sub) {
    if (!this.els.eventBanner) return;
    this.els.eventBanner.innerHTML = `${title}<span class="sub">${sub || ''}</span>`;
    this.els.eventBanner.classList.remove('hidden');
    if (this._eventTimer) clearTimeout(this._eventTimer);
    this._eventTimer = setTimeout(() => {
      this.els.eventBanner.classList.add('hidden');
      this._eventTimer = null;
    }, 2800);
  }

  toast(msg) {
    this.els.toast.textContent = msg;
    this.els.toast.classList.remove('hidden');
    if (this._toastTimer) clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this.els.toast.classList.add('hidden');
      this._toastTimer = null;
    }, 1800);
  }

  floatText(x, y, text, cls = 'coin') {
    const layer = this.els.floatLayer;
    if (!layer) return;
    let el = this._floatPool.pop();
    if (!el) {
      el = document.createElement('div');
      el.className = 'float-text';
    }
    el.className = `float-text ${cls}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    layer.appendChild(el);
    requestAnimationFrame(() => el.classList.add('go'));
    setTimeout(() => {
      el.classList.remove('go');
      el.remove();
      if (this._floatPool.length < 24) this._floatPool.push(el);
    }, 700);
  }

  showOnboarding(show) {
    this.els.onboard?.classList.toggle('hidden', !show);
  }

  hideOnboarding() {
    this.showOnboarding(false);
    PlatformSDK.setItem('onboarded', true);
  }

  needsOnboarding() {
    return !PlatformSDK.getItem('onboarded', false);
  }

  checkDailyBonus() {
    const now = Date.now();
    const last = PlatformSDK.getItem('lastDaily', null);
    const lastVisit = PlatformSDK.getItem('lastVisit', null);
    const seenBefore = PlatformSDK.getItem('hasPlayed', false);

    if (!seenBefore && lastVisit == null) {
      PlatformSDK.setItem('lastVisit', now);
      return null;
    }

    const prevVisit = lastVisit || now;
    const offlineMs = now - prevVisit;
    PlatformSDK.setItem('lastVisit', now);

    const dayMs = 20 * 60 * 60 * 1000;
    const lastClaim = last || 0;
    const canDaily = now - lastClaim >= dayMs;
    const offlineMin = Math.floor(offlineMs / 60000);

    if (!canDaily && offlineMin < 5) return null;
    if (!seenBefore) return null;

    let amount = 25;
    if (canDaily) amount = 40 + Math.floor(Math.random() * 20);
    if (offlineMin >= 5) amount += Math.min(80, Math.floor(offlineMin * 0.8));

    return { amount, canDaily, offlineMin };
  }

  showDaily(info) {
    if (!this.els.daily) return;
    this._dailyInfo = info;
    this._setDailyBusy(false);
    this.els.dailyAmount.textContent = `+${info.amount} монет`;
    const sub = this.els.daily.querySelector('.daily-sub');
    if (sub) {
      sub.textContent = info.canDaily
        ? 'Ежедневный бонус готов!'
        : `Оффлайн ${info.offlineMin} мин — вот твой доход`;
    }
    this.els.daily.classList.remove('hidden');
  }

  hideDaily({ clear = true } = {}) {
    this.els.daily?.classList.add('hidden');
    if (clear && !this._dailyClaiming) this._dailyInfo = null;
    if (!this._dailyClaiming) this._setDailyBusy(false);
  }

  showPerks(player, onPick, weapons) {
    this.els.perk.classList.remove('hidden');
    this.els.perkCards.innerHTML = '';
    this._perkLocked = false;
    const pool = [...PERKS].sort(() => Math.random() - 0.5).slice(0, 3);
    for (const perk of pool) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'perk-card';
      card.innerHTML = `<div class="icon">${perk.icon}</div><div class="title">${perk.title}</div><div class="desc">${perk.desc}</div>`;
      card.addEventListener('click', () => {
        if (this._perkLocked) return;
        this._perkLocked = true;
        audio.uiClick();
        audio.buy();
        perk.apply(player, this.game);
        this.game.meta?.track('perks', 1);
        this.els.perk.classList.add('hidden');
        onPick(perk);
      });
      this.els.perkCards.appendChild(card);
    }
    this._renderShop(weapons);
  }

  _renderShop(weapons) {
    this.els.shopRow.innerHTML = '';
    const meta = this.game.meta;
    for (const id of SHOP_ORDER) {
      const def = WEAPON_DEFS[id];
      if (!def) continue;
      const owned = weapons.owned.has(id);
      const unlocked = !meta || meta.isUnlocked(id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn shop';
      if (!unlocked) {
        btn.disabled = true;
        btn.textContent = `${def.name} — Lv.${def.tier}`;
      } else {
        btn.disabled = owned || this.game.state.coins < def.price;
        btn.textContent = owned ? `${def.name} ✓` : `${def.name} — ${def.price}`;
        btn.addEventListener('click', () => {
          if (weapons.owned.has(id)) return;
          if (this.game.state.coins < def.price) {
            this.toast('Недостаточно монет');
            return;
          }
          this.game.state.coins -= def.price;
          weapons.own(id);
          this.game.meta?.track('buys', 1);
          audio.buy();
          this.game.fx.coinBurst(this.game.player.position);
          this.toast(`Куплено: ${def.name}`);
          this.updateHud(this.game.getHudState());
          this._renderShop(weapons);
        });
      }
      this.els.shopRow.appendChild(btn);
    }

    const adBtn = document.createElement('button');
    adBtn.type = 'button';
    adBtn.className = 'btn ad';
    adBtn.textContent = '▶ Реклама: Миниган на 1 волну';
    adBtn.addEventListener('click', async () => {
      audio.uiClick();
      const ok = await PlatformSDK.showRewarded('free_minigun');
      if (ok) {
        weapons.grantMinigun(1);
        audio.win();
        this.toast('Миниган активирован!');
        this.updateHud(this.game.getHudState());
      } else {
        this.toast('Реклама недоступна');
      }
    });
    this.els.shopRow.appendChild(adBtn);
  }

  showGameOver(state) {
    this.els.gameover.classList.remove('hidden');
    this.els.goScore.textContent = String(state.score);
    this.els.goWave.textContent = String(state.wave);
    if (state.score > this.record) {
      this.record = state.score;
      PlatformSDK.setItem('highscore', this.record);
    }
    this.els.goRecord.textContent = String(this.record);
    this.els.menuRecord.textContent = String(this.record);
  }
}
