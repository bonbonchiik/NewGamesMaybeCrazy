import { CONTAINER_TIERS, RARITIES } from './items.js';
import { PlatformSDK } from './platform.js';
import { getQuest, xpToNext, HANGAR_THEMES } from './meta.js';

/** Procedural Web Audio synth + HUD / overlays */

export function createAudio() {
  let ctx = null;
  let muted = PlatformSDK.load('muted', false) === true;
  let master = null;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.22;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function envGain(duration, peak = 0.4) {
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.connect(master);
    const now = ctx.currentTime;
    g.gain.exponentialRampToValueAtTime(peak, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    return g;
  }

  function tone(freq, duration, type = 'sine', peak = 0.35) {
    if (!ensure()) return;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = envGain(duration, peak);
    o.connect(g);
    o.start();
    o.stop(ctx.currentTime + duration + 0.02);
  }

  function noiseBurst(duration = 0.12, peak = 0.2) {
    if (!ensure()) return;
    const len = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    const g = envGain(duration, peak);
    src.connect(filter);
    filter.connect(g);
    src.start();
  }

  return {
    get muted() {
      return muted;
    },
    setMuted(v) {
      muted = !!v;
      PlatformSDK.save('muted', muted);
      if (muted && ctx) ctx.suspend();
      else ensure();
    },
    toggleMute() {
      this.setMuted(!muted);
      return muted;
    },
    unlock() {
      ensure();
    },
    click() {
      tone(880, 0.06, 'triangle', 0.18);
      tone(1320, 0.05, 'sine', 0.1);
    },
    coin() {
      tone(980, 0.08, 'square', 0.12);
      setTimeout(() => tone(1310, 0.1, 'square', 0.1), 40);
    },
    buy() {
      tone(320, 0.1, 'sawtooth', 0.12);
      tone(480, 0.14, 'triangle', 0.15);
    },
    upgrade() {
      [440, 554, 659, 880].forEach((f, i) => {
        setTimeout(() => tone(f, 0.12, 'triangle', 0.14), i * 55);
      });
    },
    drumroll() {
      if (!ensure()) return;
      for (let i = 0; i < 8; i += 1) {
        setTimeout(() => noiseBurst(0.05, 0.12 + i * 0.015), i * 70);
      }
    },
    openWhoosh() {
      noiseBurst(0.25, 0.28);
      tone(120, 0.3, 'sawtooth', 0.15);
    },
    fanfare(rarity = 'common') {
      const map = {
        common: [523, 659],
        uncommon: [523, 659, 784],
        rare: [392, 523, 659, 784],
        epic: [349, 440, 554, 698, 880],
        legendary: [261, 329, 392, 523, 659, 784],
        mythic: [220, 277, 330, 440, 554, 698, 880],
      };
      const notes = map[rarity] || map.common;
      notes.forEach((f, i) => {
        setTimeout(() => tone(f, 0.18, i % 2 ? 'triangle' : 'sine', 0.16), i * 70);
      });
    },
    win() {
      this.fanfare('legendary');
    },
    error() {
      tone(180, 0.12, 'sawtooth', 0.15);
      tone(140, 0.16, 'square', 0.1);
    },
    eventFanfare() {
      noiseBurst(0.18, 0.22);
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => tone(f, 0.14, 'triangle', 0.16), i * 60);
      });
    },
  };
}

function $(id) {
  return document.getElementById(id);
}

function formatMoney(n) {
  const v = Math.floor(n);
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e4) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toLocaleString('en-US')}`;
}

export function createUI(game) {
  const audio = createAudio();
  const els = {
    money: $('money-value'),
    income: $('income-value'),
    luck: $('luck-value'),
    storage: $('storage-value'),
    level: $('level-value'),
    xpLabel: $('xp-label'),
    xpFill: $('xp-fill'),
    hangarLabel: $('hangar-label'),
    containerList: $('container-list'),
    inventoryGrid: $('inventory-grid'),
    status: $('status-line'),
    revealOverlay: $('reveal-overlay'),
    revealRarity: $('reveal-rarity'),
    revealName: $('reveal-name'),
    revealValue: $('reveal-value'),
    wheelOverlay: $('wheel-overlay'),
    wheelCanvas: $('wheel-canvas'),
    wheelResult: $('wheel-result'),
    wheelHint: $('wheel-hint'),
    luckCost: $('luck-cost'),
    capacityCost: $('capacity-cost'),
    toastStack: $('toast-stack'),
    btnFreeEpic: $('btn-free-epic'),
    btnDoubleSell: $('btn-double-sell'),
    btnSellDupes: $('btn-sell-dupes'),
    btnSellAll: $('btn-sell-all'),
    btnUpgradeLuck: $('btn-upgrade-luck'),
    btnUpgradeCapacity: $('btn-upgrade-capacity'),
    btnWheel: $('btn-wheel'),
    btnWheelClose: $('btn-wheel-close'),
    btnKeep: $('btn-keep'),
    btnSellOne: $('btn-sell-one'),
    btnReset: $('btn-reset'),
    btnMute: $('btn-mute'),
    btnPause: $('btn-pause'),
    btnPlay: $('btn-play'),
    btnResume: $('btn-resume'),
    btnToMenu: $('btn-to-menu'),
    startOverlay: $('start-overlay'),
    pauseOverlay: $('pause-overlay'),
    qualityToggle: $('quality-toggle'),
    qualityTogglePause: $('quality-toggle-pause'),
    questCard: $('quest-card'),
    questText: $('quest-text'),
    questProgress: $('quest-progress'),
    questReward: $('quest-reward'),
    eventBanner: $('event-banner'),
    levelupOverlay: $('levelup-overlay'),
    levelupText: $('levelup-text'),
    levelupReward: $('levelup-reward'),
    btnLevelupOk: $('btn-levelup-ok'),
    onboard: $('onboard-tip'),
    offlineOverlay: $('offline-overlay'),
    offlineAmount: $('offline-amount'),
    offlineClaim: $('btn-offline-claim'),
    offlineClaimX2: $('btn-offline-x2'),
    dailyOverlay: $('daily-overlay'),
    dailyAmount: $('daily-amount'),
    dailyClaim: $('btn-daily-claim'),
    dailyClaimX2: $('btn-daily-x2'),
  };

  let questClaiming = false;

  const listeners = [];
  const intervals = new Set();
  const timeouts = new Set();

  function on(el, evt, fn) {
    if (!el) return;
    el.addEventListener(evt, fn);
    listeners.push({ el, evt, fn });
  }

  function later(fn, ms) {
    const id = setTimeout(() => {
      timeouts.delete(id);
      fn();
    }, ms);
    timeouts.add(id);
    return id;
  }

  function toast(msg) {
    if (!els.toastStack) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    els.toastStack.appendChild(el);
    later(() => el.remove(), 2500);
  }

  function updateMuteButton() {
    if (!els.btnMute) return;
    els.btnMute.textContent = audio.muted ? '✕' : '♪';
    els.btnMute.setAttribute('aria-pressed', audio.muted ? 'true' : 'false');
    els.btnMute.title = audio.muted ? 'Включить звук' : 'Выключить звук';
  }

  function renderInventory() {
    if (!els.inventoryGrid) return;
    els.inventoryGrid.innerHTML = '';
    const inv = game.state.inventory;
    const shelved = game.state.shelved;
    if (!inv.length && !shelved.length) {
      els.inventoryGrid.innerHTML = '<p class="hint">Пусто — открой контейнер</p>';
      return;
    }
    inv.forEach((item) => {
      const rar = RARITIES[item.rarity];
      const card = document.createElement('div');
      card.className = 'inv-card';
      card.innerHTML = `
        <span class="rarity-chip" style="color:${rar.color}">${rar.label}</span>
        <span class="name">${item.name}</span>
        <span class="meta">$${item.value} · +$${item.income}/с</span>
        <div class="inv-row">
          <button type="button" class="btn btn-primary btn-mini" data-act="shelf">На полку</button>
          <button type="button" class="btn btn-secondary btn-mini" data-act="sell">Продать</button>
        </div>
      `;
      card.querySelector('[data-act="shelf"]').addEventListener('click', () => {
        audio.click();
        game.shelfItem(item.uid);
      });
      card.querySelector('[data-act="sell"]').addEventListener('click', () => {
        audio.coin();
        game.sellItem(item.uid);
      });
      els.inventoryGrid.appendChild(card);
    });
    if (shelved.length) {
      const head = document.createElement('p');
      head.className = 'hint';
      head.textContent = `На полках (${shelved.length})`;
      els.inventoryGrid.appendChild(head);
      shelved.forEach((item) => {
        const rar = RARITIES[item.rarity];
        const card = document.createElement('div');
        card.className = 'inv-card inv-card-shelf';
        card.innerHTML = `
          <span class="rarity-chip" style="color:${rar.color}">${rar.label} · полка</span>
          <span class="name">${item.name}</span>
          <span class="meta">+$${item.income}/с · продажа $${item.value}</span>
          <div class="inv-row">
            <button type="button" class="btn btn-secondary btn-mini" data-act="sell">Продать</button>
          </div>
        `;
        card.querySelector('[data-act="sell"]').addEventListener('click', () => {
          audio.coin();
          game.sellItem(item.uid);
        });
        els.inventoryGrid.appendChild(card);
      });
    }
  }

  function refreshXp() {
    const s = game.state;
    const need = xpToNext(s.level || 1);
    const xp = s.xp || 0;
    if (els.level) els.level.textContent = String(s.level || 1);
    if (els.xpLabel) els.xpLabel.textContent = `${Math.floor(xp)} / ${need}`;
    if (els.xpFill) {
      els.xpFill.style.width = `${Math.min(100, (xp / need) * 100)}%`;
    }
  }

  function refreshQuest() {
    if (!els.questCard) return;
    const q = getQuest(game.state.questIndex || 0);
    if (!q) {
      els.questCard.hidden = true;
      return;
    }
    if (!game.playing) {
      els.questCard.hidden = true;
      return;
    }
    els.questCard.hidden = false;
    const prog = game.state.questProgress || 0;
    const ready = !!game.state.questReady;
    els.questCard.classList.toggle('ready', ready);
    if (els.questText) els.questText.textContent = q.text;
    if (els.questProgress) {
      els.questProgress.textContent = ready
        ? 'Готово! Забери награду'
        : `${Math.min(prog, q.target)} / ${q.target}`;
    }
    if (els.questReward) {
      els.questReward.innerHTML = ready
        ? `+$${q.reward} · <span class="quest-x2" data-x2="1">x2 ▶</span>`
        : `Награда: $${q.reward}`;
    }
  }

  function refresh() {
    const s = game.state;
    if (els.money) els.money.textContent = formatMoney(s.money);
    if (els.income) els.income.textContent = `$${Number(s.incomePerSec || 0).toFixed(2)}`;
    if (els.luck) els.luck.textContent = String(s.luck);
    if (els.storage) {
      els.storage.textContent = `${s.shelved.length}/${s.capacity}`;
    }
    if (els.luckCost) els.luckCost.textContent = formatMoney(game.luckCost());
    if (els.capacityCost) els.capacityCost.textContent = formatMoney(game.capacityCost());
    if (els.wheelHint) {
      const free = game.freeWheelReady();
      els.wheelHint.textContent = free
        ? 'Бесплатный спин готов!'
        : `Бесплатный спин через ${game.freeWheelSeconds()}с`;
    }
    if (els.btnWheel) {
      const free = game.freeWheelReady();
      els.btnWheel.textContent = free ? 'Крутить · Бесплатно' : 'Крутить · $150';
      els.btnWheel.disabled = wheelSpinning || game.busy;
    }
    if (els.btnFreeEpic) els.btnFreeEpic.disabled = !!game.busy;
    if (els.btnDoubleSell) els.btnDoubleSell.disabled = !!game.busy;
    refreshXp();
    refreshQuest();
    syncQualityButtons(s.graphicsQuality || 'high');
    renderInventory();
    updateMuteButton();
  }

  function showStartMenu() {
    if (els.startOverlay) els.startOverlay.hidden = false;
    syncQualityButtons(game.state.graphicsQuality || 'high');
  }

  function hideStartMenu() {
    if (els.startOverlay) els.startOverlay.hidden = true;
  }

  function showGameHud() {
    document.querySelectorAll('.hud-game').forEach((el) => {
      el.hidden = false;
    });
    refreshQuest();
  }

  function hideGameHud() {
    document.querySelectorAll('.hud-game').forEach((el) => {
      el.hidden = true;
    });
    if (els.questCard) els.questCard.hidden = true;
  }

  function showPause() {
    if (els.pauseOverlay) els.pauseOverlay.hidden = false;
    syncQualityButtons(game.state.graphicsQuality || 'high');
  }

  function hidePause() {
    if (els.pauseOverlay) els.pauseOverlay.hidden = true;
  }

  function syncQualityButtons(q) {
    [els.qualityToggle, els.qualityTogglePause].forEach((row) => {
      if (!row) return;
      row.querySelectorAll('[data-q]').forEach((btn) => {
        const on = btn.dataset.q === q;
        btn.classList.toggle('active', on);
        btn.classList.toggle('btn-primary', on);
        btn.classList.toggle('btn-secondary', !on);
      });
    });
  }

  function showEventBanner(text) {
    if (!els.eventBanner) return;
    els.eventBanner.hidden = false;
    els.eventBanner.textContent = text;
  }

  function hideEventBanner() {
    if (els.eventBanner) els.eventBanner.hidden = true;
  }

  function showLevelUp(level, reward) {
    if (!els.levelupOverlay) return;
    if (els.levelupText) els.levelupText.textContent = `Уровень ${level}`;
    if (els.levelupReward) els.levelupReward.textContent = `+$${reward}`;
    els.levelupOverlay.hidden = false;
  }

  function hideLevelUp() {
    if (els.levelupOverlay) els.levelupOverlay.hidden = true;
  }

  function setHangarLabel(name) {
    if (els.hangarLabel) els.hangarLabel.textContent = `Локация: ${name}`;
  }

  async function claimQuestReward(mult) {
    if (questClaiming || !game.state.questReady) return;
    questClaiming = true;
    try {
      if (mult > 1) {
        const res = await PlatformSDK.showRewarded('quest_x2');
        if (!res?.success) return;
      }
      const result = game.claimQuest(mult);
      if (result) {
        audio.coin();
        toast(`Задание: +$${result.reward}`);
        refresh();
        renderShopBuy();
      }
    } finally {
      questClaiming = false;
    }
  }

  function setStatus(text) {
    if (els.status) els.status.textContent = text;
  }

  function showReveal(loot) {
    const rar = RARITIES[loot.rarity];
    els.revealRarity.textContent = rar.label.toUpperCase();
    els.revealRarity.style.color = rar.color;
    els.revealName.textContent = loot.name;
    els.revealValue.textContent = `${formatMoney(loot.value)} · +$${loot.income}/с`;
    els.revealOverlay.hidden = false;
    audio.fanfare(loot.rarity);
  }

  function hideReveal() {
    els.revealOverlay.hidden = true;
  }

  /* —— Fortune wheel —— */
  const WHEEL_SLICES = [
    { label: '+$80', color: '#3d5c3a', apply: (g) => g.addMoney(80, 'wheel') },
    {
      label: '+Удача',
      color: '#38bdf8',
      apply: (g) => {
        g.state.luck += 1;
        g.save({ touchLastSeen: false });
      },
    },
    { label: '+$200', color: '#c9a227', apply: (g) => g.addMoney(200, 'wheel') },
    { label: 'Rare лут', color: '#c084fc', apply: (g) => g.grantRandomLoot('rare') },
    { label: '+$50', color: '#556677', apply: (g) => g.addMoney(50, 'wheel') },
    { label: 'x2 доход 30с', color: '#f0a54a', apply: (g) => g.boostIncome(30) },
    { label: '+$400', color: '#e85d5d', apply: (g) => g.addMoney(400, 'wheel') },
    { label: 'Epic лут', color: '#fb7185', apply: (g) => g.grantRandomLoot('epic') },
  ];

  let wheelSpinning = false;

  function drawWheel(rotation = 0, highlight = -1) {
    const canvas = els.wheelCanvas;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const r = Math.min(cx, cy) - 8;
    const n = WHEEL_SLICES.length;
    const arc = (Math.PI * 2) / n;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < n; i += 1) {
      const a0 = rotation + i * arc;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a0 + arc);
      ctx.closePath();
      ctx.fillStyle = WHEEL_SLICES[i].color;
      ctx.globalAlpha = highlight === i ? 1 : 0.92;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a0 + arc / 2);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 13px "Exo 2", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(WHEEL_SLICES[i].label, r - 14, 4);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#0a1218';
    ctx.fill();
    // pointer
    ctx.fillStyle = '#f0a54a';
    ctx.beginPath();
    ctx.moveTo(cx, 12);
    ctx.lineTo(cx - 12, 36);
    ctx.lineTo(cx + 12, 36);
    ctx.closePath();
    ctx.fill();
  }

  function applyWheelPrize(prize) {
    if (!prize || typeof prize.index !== 'number') return null;
    const slice = WHEEL_SLICES[prize.index];
    if (!slice) {
      game.clearPendingWheel?.();
      return null;
    }
    slice.apply(game);
    game.clearPendingWheel?.();
    return slice;
  }

  function spinWheel() {
    if (wheelSpinning) return;
    const free = game.freeWheelReady();
    if (!free && game.state.money < 150) {
      audio.error();
      toast('Не хватает денег');
      return;
    }
    if (!free) game.spend(150);
    else game.consumeFreeWheel();
    wheelSpinning = true;
    els.wheelOverlay.hidden = false;
    els.wheelResult.textContent = 'Крутим...';
    audio.drumroll();
    const index = Math.floor(Math.random() * WHEEL_SLICES.length);
    game.beginWheelSpin({ index, label: WHEEL_SLICES[index].label });
    const n = WHEEL_SLICES.length;
    const arc = (Math.PI * 2) / n;
    const target = Math.PI * 2 * 5 + (Math.PI * 1.5 - (index + 0.5) * arc);
    const start = performance.now();
    const duration = 3200;

    function frame(now) {
      const u = Math.min(1, (now - start) / duration);
      const e = 1 - (1 - u) ** 3;
      const rot = target * e;
      drawWheel(rot, u > 0.95 ? index : -1);
      if (u < 1) {
        requestAnimationFrame(frame);
      } else {
        wheelSpinning = false;
        const prize = game.takePendingWheel?.() || { index };
        const slice = applyWheelPrize(prize);
        els.wheelResult.textContent = `Выигрыш: ${slice?.label || WHEEL_SLICES[index].label}`;
        audio.win();
        toast(`Колесо: ${slice?.label || WHEEL_SLICES[index].label}`);
        refresh();
      }
    }
    requestAnimationFrame(frame);
  }

  /* —— Onboarding —— */
  function dismissOnboarding() {
    if (!els.onboard || els.onboard.hidden) return;
    els.onboard.hidden = true;
    PlatformSDK.save('onboarded', true);
  }

  function maybeShowOnboarding() {
    if (PlatformSDK.load('onboarded', false)) {
      if (els.onboard) els.onboard.hidden = true;
      return;
    }
    if (els.onboard) {
      els.onboard.hidden = false;
      later(dismissOnboarding, 8000);
    }
  }

  /* —— Offline / Daily —— */
  function showOffline(amount) {
    if (!els.offlineOverlay) return;
    const wasHidden = els.offlineOverlay.hidden;
    const midClaim = !wasHidden && els.offlineOverlay.dataset.claimed === '1';
    els.offlineAmount.textContent = formatMoney(amount);
    els.offlineOverlay.hidden = false;
    els.offlineOverlay.dataset.amount = String(amount);
    // Preserve lock only while the overlay is already open mid-ad.
    if (midClaim) return;
    els.offlineOverlay.dataset.claimed = '0';
    if (els.offlineClaim) els.offlineClaim.disabled = false;
    if (els.offlineClaimX2) els.offlineClaimX2.disabled = false;
  }

  function showDaily(amount) {
    if (!els.dailyOverlay) return;
    const wasHidden = els.dailyOverlay.hidden;
    const midClaim = !wasHidden && els.dailyOverlay.dataset.claimed === '1';
    els.dailyAmount.textContent = formatMoney(amount);
    els.dailyOverlay.hidden = false;
    els.dailyOverlay.dataset.amount = String(amount);
    if (midClaim) return;
    els.dailyOverlay.dataset.claimed = '0';
    if (els.dailyClaim) els.dailyClaim.disabled = false;
    if (els.dailyClaimX2) els.dailyClaimX2.disabled = false;
  }

  function hideOffline() {
    if (!els.offlineOverlay) return;
    els.offlineOverlay.hidden = true;
    els.offlineOverlay.dataset.claimed = '0';
    if (els.offlineClaim) els.offlineClaim.disabled = false;
    if (els.offlineClaimX2) els.offlineClaimX2.disabled = false;
  }

  function hideDaily() {
    if (!els.dailyOverlay) return;
    els.dailyOverlay.hidden = true;
    els.dailyOverlay.dataset.claimed = '0';
    if (els.dailyClaim) els.dailyClaim.disabled = false;
    if (els.dailyClaimX2) els.dailyClaimX2.disabled = false;
  }

  function lockClaimPair(claimBtn, x2Btn, overlay) {
    if (overlay) overlay.dataset.claimed = '1';
    if (claimBtn) claimBtn.disabled = true;
    if (x2Btn) x2Btn.disabled = true;
  }

  function bind() {
    on(els.btnMute, 'click', () => {
      audio.toggleMute();
      updateMuteButton();
      if (!audio.muted) audio.click();
    });

    on(els.btnPlay, 'click', () => {
      audio.click();
      audio.unlock();
      game.startPlaying();
    });
    on(els.btnPause, 'click', () => {
      audio.click();
      game.setPaused(true);
    });
    on(els.btnResume, 'click', () => {
      audio.click();
      game.setPaused(false);
    });
    on(els.btnToMenu, 'click', () => {
      audio.click();
      game.returnToMenu();
    });
    on(els.btnLevelupOk, 'click', () => {
      audio.click();
      hideLevelUp();
    });

    const bindQuality = (row) => {
      if (!row) return;
      row.querySelectorAll('[data-q]').forEach((btn) => {
        on(btn, 'click', () => {
          audio.click();
          game.applyGraphicsQuality(btn.dataset.q);
        });
      });
    };
    bindQuality(els.qualityToggle);
    bindQuality(els.qualityTogglePause);

    on(els.questCard, 'click', (e) => {
      if (!game.state.questReady) return;
      const x2 = e.target?.closest?.('[data-x2]');
      claimQuestReward(x2 ? 2 : 1);
    });

    on(els.btnKeep, 'click', () => {
      audio.click();
      game.resolveReveal('keep');
      hideReveal();
    });
    on(els.btnSellOne, 'click', () => {
      audio.coin();
      game.resolveReveal('sell');
      hideReveal();
    });

    on(els.btnSellDupes, 'click', () => {
      audio.coin();
      dismissOnboarding();
      const n = game.sellDuplicates();
      toast(n > 0 ? `Продано дубликатов на ${formatMoney(n)}` : 'Дубликатов нет');
      refresh();
    });
    on(els.btnSellAll, 'click', () => {
      audio.click();
      const { gained, usedDouble } = game.sellAllInventory();
      if (gained <= 0) {
        toast('Инвентарь пуст');
      } else {
        toast(`Продано на ${formatMoney(gained)}`);
        if (usedDouble) toast('Бонус x2 израсходован');
      }
      refresh();
    });

    on(els.btnUpgradeLuck, 'click', () => {
      dismissOnboarding();
      if (game.upgradeLuck()) {
        audio.upgrade();
        toast('Удача повышена!');
      } else {
        audio.error();
        toast('Недостаточно средств');
      }
      refresh();
    });
    on(els.btnUpgradeCapacity, 'click', () => {
      dismissOnboarding();
      if (game.upgradeCapacity()) {
        audio.upgrade();
        toast('Вместимость склада +2');
      } else {
        audio.error();
        toast('Недостаточно средств');
      }
      refresh();
    });

    on(els.btnWheel, 'click', () => {
      audio.click();
      dismissOnboarding();
      spinWheel();
      refresh();
    });
    on(els.btnWheelClose, 'click', () => {
      audio.click();
      els.wheelOverlay.hidden = true;
    });

    on(els.btnFreeEpic, 'click', async () => {
      audio.click();
      dismissOnboarding();
      if (game.busy) {
        toast('Дождись окончания открытия');
        return;
      }
      els.btnFreeEpic.disabled = true;
      const res = await PlatformSDK.showRewarded('free_epic');
      if (!res?.success) {
        els.btnFreeEpic.disabled = false;
        return;
      }
      const ok = await game.openForced('epic');
      if (ok) toast('Бесплатный Epic-контейнер!');
      else toast('Дождись окончания открытия');
      refresh();
    });

    on(els.btnDoubleSell, 'click', async () => {
      audio.click();
      els.btnDoubleSell.disabled = true;
      const res = await PlatformSDK.showRewarded('double_sell');
      els.btnDoubleSell.disabled = false;
      if (res?.success) {
        game.state.doubleSell = true;
        game.save();
        toast('Следующая продажа инвентаря x2');
        refresh();
      }
    });

    on(els.btnReset, 'click', () => {
      if (confirm('Сбросить весь прогресс?')) {
        game.resetSave();
        audio.click();
        toast('Прогресс сброшен');
        refresh();
      }
    });

    on(els.offlineClaim, 'click', () => {
      if (els.offlineOverlay?.dataset.claimed === '1') return;
      lockClaimPair(els.offlineClaim, els.offlineClaimX2, els.offlineOverlay);
      const paid = game.claimOffline(1);
      audio.coin();
      hideOffline();
      toast(`Оффлайн-доход: ${formatMoney(paid)}`);
      refresh();
      game.maybeShowPendingDaily?.();
    });
    on(els.offlineClaimX2, 'click', async () => {
      if (els.offlineOverlay?.dataset.claimed === '1') return;
      lockClaimPair(els.offlineClaim, els.offlineClaimX2, els.offlineOverlay);
      const res = await PlatformSDK.showRewarded('offline_x2');
      if (!res?.success) {
        els.offlineOverlay.dataset.claimed = '0';
        if (els.offlineClaim) els.offlineClaim.disabled = false;
        if (els.offlineClaimX2) els.offlineClaimX2.disabled = false;
        return;
      }
      const paid = game.claimOffline(2);
      audio.coin();
      hideOffline();
      toast(`Оффлайн x2: ${formatMoney(paid)}`);
      refresh();
      game.maybeShowPendingDaily?.();
    });

    on(els.dailyClaim, 'click', () => {
      if (els.dailyOverlay?.dataset.claimed === '1') return;
      const amount = Number(els.dailyOverlay.dataset.amount || 0);
      lockClaimPair(els.dailyClaim, els.dailyClaimX2, els.dailyOverlay);
      game.claimDaily(amount);
      audio.win();
      hideDaily();
      toast(`Ежедневный бонус: ${formatMoney(amount)}`);
      refresh();
    });
    on(els.dailyClaimX2, 'click', async () => {
      if (els.dailyOverlay?.dataset.claimed === '1') return;
      lockClaimPair(els.dailyClaim, els.dailyClaimX2, els.dailyOverlay);
      const res = await PlatformSDK.showRewarded('daily_x2');
      if (!res?.success) {
        els.dailyOverlay.dataset.claimed = '0';
        if (els.dailyClaim) els.dailyClaim.disabled = false;
        if (els.dailyClaimX2) els.dailyClaimX2.disabled = false;
        return;
      }
      const amount = Number(els.dailyOverlay.dataset.amount || 0) * 2;
      game.claimDaily(amount);
      audio.win();
      hideDaily();
      toast(`Ежедневный x2: ${formatMoney(amount)}`);
      refresh();
    });

  }

  function renderShopBuy() {
    if (!els.containerList) return;
    els.containerList.innerHTML = '';
    const level = game.state.level || 1;
    CONTAINER_TIERS.forEach((tier) => {
      const card = document.createElement('button');
      card.type = 'button';
      const locked = (tier.unlockLevel || 1) > level;
      card.className = `container-card${game.selectedTier === tier.id ? ' active' : ''}${locked ? ' locked' : ''}`;
      const can = !locked && game.state.money >= tier.price && !game.busy;
      card.disabled = game.busy || locked;
      card.innerHTML = `
        <span class="name">${tier.name}</span>
        <span class="meta">${locked ? `🔒 Уровень ${tier.unlockLevel}` : tier.blurb}</span>
        <span class="price">${formatMoney(tier.price)}</span>
        <span class="cta">${
          locked
            ? `С ${tier.unlockLevel} ур.`
            : can
              ? 'Открыть'
              : game.busy
                ? 'Открытие...'
                : 'Нужно больше $'
        }</span>
      `;
      card.addEventListener('click', async () => {
        audio.unlock();
        audio.click();
        dismissOnboarding();
        if (locked) {
          audio.error();
          toast(`Нужен уровень ${tier.unlockLevel}`);
          return;
        }
        game.selectTier(tier.id);
        renderShopBuy();
        if (game.state.money < tier.price) {
          audio.error();
          toast('Недостаточно средств');
          return;
        }
        if (game.busy) return;
        audio.buy();
        await game.buyAndOpen(tier.id);
        refresh();
        renderShopBuy();
      });
      els.containerList.appendChild(card);
    });
  }

  const api = {
    audio,
    toast,
    refresh: () => {
      refresh();
      renderShopBuy();
    },
    refreshXp,
    refreshQuest,
    setStatus,
    showReveal,
    hideReveal,
    showOffline,
    showDaily,
    showStartMenu,
    hideStartMenu,
    showGameHud,
    hideGameHud,
    showPause,
    hidePause,
    syncQualityButtons,
    showEventBanner,
    hideEventBanner,
    showLevelUp,
    hideLevelUp,
    setHangarLabel,
    applyWheelPrize,
    dismissOnboarding,
    maybeShowOnboarding,
    formatMoney,
    drawWheel: () => drawWheel(0),
    dispose() {
      listeners.forEach(({ el, evt, fn }) => el.removeEventListener(evt, fn));
      listeners.length = 0;
      timeouts.forEach((id) => clearTimeout(id));
      timeouts.clear();
      intervals.forEach((id) => clearInterval(id));
      intervals.clear();
    },
  };

  bind();
  renderShopBuy();
  drawWheel(0);
  updateMuteButton();
  refresh();
  setHangarLabel(
    HANGAR_THEMES.find((t) => t.id === game.state.hangarThemeId)?.name || HANGAR_THEMES[0].name
  );

  return api;
}
