import { PlatformSDK } from './platform.js';
import { WEAPON_DEFS } from './weapons.js';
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
      weaponName: document.getElementById('weapon-name'),
      weaponAmmo: document.getElementById('weapon-ammo'),
      waveBanner: document.getElementById('wave-banner'),
      fps: document.getElementById('fps-meter'),
      menu: document.getElementById('menu-screen'),
      perk: document.getElementById('perk-screen'),
      perkCards: document.getElementById('perk-cards'),
      shopRow: document.getElementById('shop-row'),
      gameover: document.getElementById('gameover-screen'),
      goScore: document.getElementById('go-score'),
      goWave: document.getElementById('go-wave'),
      goRecord: document.getElementById('go-record'),
      menuRecord: document.getElementById('menu-record'),
      toast: document.getElementById('ad-toast'),
      mobile: document.getElementById('mobile-controls'),
      floatLayer: document.getElementById('float-layer'),
      onboard: document.getElementById('onboard-hint'),
      daily: document.getElementById('daily-screen'),
      dailyAmount: document.getElementById('daily-amount'),
      muteBtn: document.getElementById('btn-mute'),
    };

    this._bannerTimer = null;
    this._toastTimer = null;
    this._bound = [];
    this._floatPool = [];
    this.record = PlatformSDK.getItem('highscore', 0) || 0;
    this.els.menuRecord.textContent = String(this.record);
    this._updateMuteBtn();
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
      // Snapshot before ad so dismiss/"Позже" cannot void an in-flight reward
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
  }

  _setDailyBusy(busy) {
    this._dailyClaiming = !!busy;
    for (const id of ['btn-daily-claim', 'btn-daily-x2', 'btn-daily-close']) {
      const el = document.getElementById(id);
      if (el) el.disabled = !!busy;
    }
  }

  dispose() {
    for (const { el, ev, fn } of this._bound) el.removeEventListener(ev, fn);
    this._bound.length = 0;
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    if (this._toastTimer) clearTimeout(this._toastTimer);
  }

  _updateMuteBtn() {
    if (!this.els.muteBtn) return;
    this.els.muteBtn.textContent = audio.muted ? 'MUTE' : 'SND';
    this.els.muteBtn.setAttribute('aria-label', audio.muted ? 'Включить звук' : 'Выключить звук');
    this.els.muteBtn.classList.toggle('muted', audio.muted);
  }

  showMenu() {
    this.els.menu.classList.remove('hidden');
    this.els.hud.classList.add('hidden');
    this.els.perk.classList.add('hidden');
    this.els.gameover.classList.add('hidden');
    this.els.mobile.classList.add('hidden');
    this.els.menuRecord.textContent = String(this.record);
  }

  showHud(mobile) {
    this.els.menu.classList.add('hidden');
    this.els.gameover.classList.add('hidden');
    this.els.perk.classList.add('hidden');
    this.els.hud.classList.remove('hidden');
    this.els.mobile.classList.toggle('hidden', !mobile);
  }

  updateHud(state) {
    this.els.wave.textContent = String(state.wave);
    this.els.hp.style.transform = `scaleX(${Math.max(0, state.hp / state.maxHp)})`;
    const xpNeed = state.xpToLevel;
    this.els.xp.style.transform = `scaleX(${Math.max(0, Math.min(1, state.xp / xpNeed))})`;
    this.els.level.textContent = `Lv.${state.level}`;
    this.els.coins.textContent = String(state.coins);
    this.els.score.textContent = String(state.score);
    this.els.weaponName.textContent = state.weaponName;
    this.els.weaponAmmo.textContent = Number.isFinite(state.ammo) ? String(state.ammo) : '∞';
  }

  setFps(n) {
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

  /** Daily / offline bonus — only for returning players */
  checkDailyBonus() {
    const now = Date.now();
    const last = PlatformSDK.getItem('lastDaily', null);
    const lastVisit = PlatformSDK.getItem('lastVisit', null);
    const seenBefore = PlatformSDK.getItem('hasPlayed', false);

    // First-ever launch: no popup, just stamp visit time
    if (!seenBefore && lastVisit == null) {
      PlatformSDK.setItem('lastVisit', now);
      return null;
    }

    const prevVisit = lastVisit || now;
    const offlineMs = now - prevVisit;
    PlatformSDK.setItem('lastVisit', now);

    const dayMs = 20 * 60 * 60 * 1000; // 20h soft daily
    const lastClaim = last || 0;
    const canDaily = now - lastClaim >= dayMs;
    const offlineMin = Math.floor(offlineMs / 60000);

    // Need either a ready daily (after first play) or meaningful offline time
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
    // Keep pending info while a rewarded ad is in flight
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
        perk.apply(player);
        this.els.perk.classList.add('hidden');
        onPick(perk);
      });
      this.els.perkCards.appendChild(card);
    }
    this._renderShop(weapons);
  }

  _renderShop(weapons) {
    this.els.shopRow.innerHTML = '';
    const shopIds = ['shotgun', 'rifle', 'flamethrower', 'rocket'];
    for (const id of shopIds) {
      const def = WEAPON_DEFS[id];
      const owned = weapons.owned.has(id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn shop';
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
        audio.buy();
        this.game.fx.coinBurst(this.game.player.position);
        this.toast(`Куплено: ${def.name}`);
        this.updateHud(this.game.getHudState());
        this._renderShop(weapons);
      });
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
