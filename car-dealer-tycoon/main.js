import * as THREE from 'three';
import {
  CAR_TYPES,
  SLOT_POSITIONS,
  SPAWN_POINT,
  createDealershipLot,
  createCarMesh,
  createPlayer,
  setCarDirt,
  disposeCar,
  animateHumanoid,
  createParticleBurst,
  updateParticleBurst,
  popScaleIn,
  updateScaleAnim
} from './models.js';
import { BuyerAI } from './ai.js';
import { GameUI, formatMoney } from './ui.js';

const SAVE_KEY = 'carDealerTycoon_v1';
const SKY = 0x87b7e0;
const FOG = 0x9ec5e8;

/* -------------------------------------------------------------------------- */
/* PlatformSDK — single place for ads + persistence (CrazyGames / Yandex)     */
/* -------------------------------------------------------------------------- */
export const PlatformSDK = {
  platform: 'local', // 'local' | 'crazygames' | 'yandex'
  _ready: false,

  async init() {
    // Hook CrazyGames / YaGames SDK here before release.
    // Example:
    //   if (window.CrazyGames) { this.platform = 'crazygames'; await CrazyGames.SDK.init(); }
    //   if (window.YaGames) { this.platform = 'yandex'; this.ysdk = await YaGames.init(); }
    this._ready = true;
    return this;
  },

  async save(key, data) {
    try {
      const raw = JSON.stringify(data);
      if (this.platform === 'yandex' && this.ysdk?.getStorage) {
        // await this.ysdk.getStorage().setItem(key, raw);
      }
      localStorage.setItem(key, raw);
      return true;
    } catch (err) {
      console.warn('[PlatformSDK.save]', err);
      return false;
    }
  },

  async load(key, fallback = null) {
    try {
      if (this.platform === 'yandex' && this.ysdk?.getStorage) {
        // const remote = await this.ysdk.getStorage().getItem(key);
        // if (remote) return JSON.parse(remote);
      }
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.warn('[PlatformSDK.load]', err);
      return fallback;
    }
  },

  /**
   * Rewarded video stub. Resolve true if reward granted.
   * Wire to CrazyGames.SDK.ad.requestAd('rewarded') or ysdk.adv.showRewardedVideo.
   */
  showRewarded(placement = 'default') {
    return new Promise((resolve) => {
      console.info(`[PlatformSDK] Rewarded stub: ${placement}`);
      // Simulate short ad delay for UX parity with real SDKs.
      setTimeout(() => resolve(true), 450);
    });
  },

  /**
   * Interstitial stub (between sessions / big sales).
   */
  showInterstitial(placement = 'default') {
    return new Promise((resolve) => {
      console.info(`[PlatformSDK] Interstitial stub: ${placement}`);
      setTimeout(() => resolve(true), 200);
    });
  },

  gameplayStart() {
    // CrazyGames.SDK.game.gameplayStart?.();
  },

  gameplayStop() {
    // CrazyGames.SDK.game.gameplayStop?.();
  }
};

/* -------------------------------------------------------------------------- */
/* Procedural audio                                                           */
/* -------------------------------------------------------------------------- */
class SoundSynth {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  async ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.22;
    this.master.connect(this.ctx.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.22, this.ctx.currentTime, 0.02);
  }

  async resume() {
    try {
      await this.ensure();
      if (this.ctx?.state === 'suspended') {
        await Promise.race([
          this.ctx.resume(),
          new Promise((resolve) => setTimeout(resolve, 300))
        ]);
      }
    } catch (_) {
      /* ignore autoplay / headless audio restrictions */
    }
  }

  tone({ freq = 440, dur = 0.12, type = 'sine', gain = 0.2, slide = 0, delay = 0 }) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  click() {
    this.tone({ freq: 720, dur: 0.05, type: 'triangle', gain: 0.12 });
  }

  coin() {
    this.tone({ freq: 880, dur: 0.08, type: 'sine', gain: 0.16 });
    this.tone({ freq: 1320, dur: 0.12, type: 'sine', gain: 0.12, delay: 0.06 });
  }

  buy() {
    this.tone({ freq: 320, dur: 0.1, type: 'square', gain: 0.08, slide: 180 });
    this.tone({ freq: 480, dur: 0.14, type: 'triangle', gain: 0.1, delay: 0.08 });
  }

  upgrade() {
    this.tone({ freq: 400, dur: 0.1, type: 'sine', gain: 0.12, slide: 200 });
    this.tone({ freq: 600, dur: 0.12, type: 'sine', gain: 0.12, delay: 0.09, slide: 220 });
    this.tone({ freq: 900, dur: 0.16, type: 'triangle', gain: 0.1, delay: 0.18 });
  }

  wash() {
    this.tone({ freq: 220, dur: 0.06, type: 'sawtooth', gain: 0.04, slide: 80 });
  }

  success() {
    this.tone({ freq: 523, dur: 0.1, type: 'sine', gain: 0.14 });
    this.tone({ freq: 659, dur: 0.12, type: 'sine', gain: 0.14, delay: 0.1 });
    this.tone({ freq: 784, dur: 0.18, type: 'triangle', gain: 0.12, delay: 0.2 });
  }

  fail() {
    this.tone({ freq: 220, dur: 0.16, type: 'sawtooth', gain: 0.08, slide: -80 });
  }

  dispose() {
    try { this.ctx?.close(); } catch (_) { /* noop */ }
    this.ctx = null;
    this.master = null;
  }
}

/* -------------------------------------------------------------------------- */
/* Economy / upgrades                                                         */
/* -------------------------------------------------------------------------- */
const DEFAULT_STATE = () => ({
  money: 5000,
  unlockedSlots: 2,
  washSpeedLevel: 0,
  vipLevel: 0,
  carsSold: 0,
  onboardingDone: false,
  lastSeen: Date.now(),
  lastDailyClaim: 0,
  muted: false,
  listings: []
});

const UPGRADE_DEFS = [
  {
    id: 'slot3',
    title: 'Слот №3',
    desc: 'Открывает третье парковочное место.',
    price: 1800,
    apply: (s) => { s.unlockedSlots = Math.max(s.unlockedSlots, 3); }
  },
  {
    id: 'slot4',
    title: 'Слот №4',
    desc: 'Открывает четвёртое парковочное место.',
    price: 3200,
    requires: 'slot3',
    apply: (s) => { s.unlockedSlots = Math.max(s.unlockedSlots, 4); }
  },
  {
    id: 'slot5',
    title: 'Слот №5',
    desc: 'Открывает пятое парковочное место.',
    price: 5200,
    requires: 'slot4',
    apply: (s) => { s.unlockedSlots = Math.max(s.unlockedSlots, 5); }
  },
  {
    id: 'slot6',
    title: 'Слот №6',
    desc: 'Открывает все 6 мест на площадке.',
    price: 8000,
    requires: 'slot5',
    apply: (s) => { s.unlockedSlots = 6; }
  },
  {
    id: 'wash1',
    title: 'Быстрая мойка I',
    desc: 'Мойка и ремонт на 30% быстрее.',
    price: 1500,
    apply: (s) => { s.washSpeedLevel = Math.max(s.washSpeedLevel, 1); }
  },
  {
    id: 'wash2',
    title: 'Быстрая мойка II',
    desc: 'Мойка ещё быстрее (−50% времени).',
    price: 4000,
    requires: 'wash1',
    apply: (s) => { s.washSpeedLevel = Math.max(s.washSpeedLevel, 2); }
  },
  {
    id: 'vip1',
    title: 'VIP-клиенты',
    desc: 'Чаще приходят VIP с щедрыми офферами.',
    price: 2500,
    apply: (s) => { s.vipLevel = Math.max(s.vipLevel, 1); }
  },
  {
    id: 'vip2',
    title: 'VIP-клуб',
    desc: 'Ещё больше VIP и лучший торг.',
    price: 6000,
    requires: 'vip1',
    apply: (s) => { s.vipLevel = Math.max(s.vipLevel, 2); }
  }
];

/* -------------------------------------------------------------------------- */
/* Game                                                                       */
/* -------------------------------------------------------------------------- */
class CarDealerGame {
  constructor() {
    this.state = DEFAULT_STATE();
    this.ownedUpgrades = new Set();
    this.listings = [];
    this.listingIdSeq = 1;

    this.ui = new GameUI(document);
    this.sfx = new SoundSynth();

    this.keys = Object.create(null);
    this.moveInput = { x: 0, y: 0 };
    this.actionHeld = false;
    this.washProgress = 0;
    this.washTarget = null;

    this.doubleProfitUntil = 0;
    this.particles = [];
    this.shake = 0;
    this.clock = new THREE.Clock();
    this.raf = 0;
    this.running = false;
    this.saveTimer = 0;
    this.interstitialSales = 0;

    this._listeners = [];
    this._intervals = [];
    this.joystick = { active: false, id: null, dx: 0, dy: 0 };

    this.boundLoop = this.loop.bind(this);
  }

  async start() {
    await PlatformSDK.init();
    await this.loadSave();

    try {
      this.setupRenderer();
      this.setupScene();
      this.setupLights();
      this.setupPlayer();
      this.rebuildLot();
      this.restoreListings();
    } catch (err) {
      console.error('[CarDealer] WebGL/scene init failed', err);
      this.ui.hideLoading();
      const loading = document.getElementById('loading');
      if (loading) {
        loading.hidden = false;
        loading.innerHTML = `<div class="loading-card"><h1>Нужен WebGL</h1><p>Откройте игру в современном браузере с аппаратным ускорением.</p><p style="opacity:.7;font-size:12px;margin-top:8px">${String(err.message || err)}</p></div>`;
      }
      throw err;
    }

    this.buyers = new BuyerAI({
      scene: this.scene,
      getListings: () => this.listings,
      onOffer: (payload) => this.onBuyerOffer(payload),
      onLeave: (customer) => {
        // Hide offer UI only when the leaving customer owned the open deal.
        if (!this.buyers?.activeOffer || this.buyers.activeOffer.customer === customer) {
          this.ui.hideOffer();
        }
      },
      vipChance: 0.08 + this.state.vipLevel * 0.12
    });
    this.claimingBonus = false;

    this.ui.bind();
    this.bindUIEvents();
    this.bindInput();
    this.preventContextChrome();

    this.ui.setMoney(this.state.money);
    this.ui.setMute(this.state.muted);
    this.sfx.setMuted(this.state.muted);
    this.ui.hideLoading();

    this.maybeShowRetention();
    if (!this.state.onboardingDone) {
      this.ui.showOnboarding('Открой «Купить» и закажи первую машину');
    }

    this.running = true;
    this.clock.start();
    PlatformSDK.gameplayStart();
    this.raf = requestAnimationFrame(this.boundLoop);
  }

  setupRenderer() {
    const canvas = document.getElementById('game-canvas');
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false
      });
    } catch (err) {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        powerPreference: 'low-power',
        failIfMajorPerformanceCaveat: false
      });
    }
    this.renderer = renderer;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.canvas = canvas;
  }

  setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(FOG, 28, 72);

    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 120);
    this.camera.position.set(0, 8, 14);

    this.camOffset = new THREE.Vector3(0, 7.5, 9.5);
    this.camLook = new THREE.Vector3();
    this.camShakeOffset = new THREE.Vector3();
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight(0xd7ecff, 0x4a5c38, 1.05);
    this.scene.add(hemi);

    const amb = new THREE.AmbientLight(0xffffff, 0.38);
    this.scene.add(amb);

    const sun = new THREE.DirectionalLight(0xfff2d6, 1.35);
    sun.position.set(12, 22, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 60;
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22;
    sun.shadow.camera.bottom = -22;
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.DirectionalLight(0x89b4ff, 0.25);
    fill.position.set(-10, 8, -12);
    this.scene.add(fill);
  }

  setupPlayer() {
    this.player = createPlayer();
    this.player.position.set(SPAWN_POINT.x, 0, SPAWN_POINT.z);
    this.scene.add(this.player);
    popScaleIn(this.player, 1, 10);
  }

  rebuildLot() {
    if (this.lot) {
      this.scene.remove(this.lot);
      this.lot.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
    }
    this.lot = createDealershipLot(this.state.unlockedSlots);
    this.scene.add(this.lot);
  }

  restoreListings() {
    for (const saved of this.state.listings || []) {
      this.spawnCarFromSave(saved);
    }
  }

  spawnCarFromSave(saved) {
    const slot = SLOT_POSITIONS[saved.slotIndex];
    if (!slot) return;
    const mesh = createCarMesh(saved.typeId, { color: saved.color, dirt: saved.dirt });
    mesh.position.set(slot.x, 0, slot.z);
    mesh.rotation.y = Math.PI;
    this.scene.add(mesh);
    popScaleIn(mesh, 1, 10);

    const listing = {
      id: saved.id || this.listingIdSeq++,
      typeId: saved.typeId,
      typeName: mesh.userData.typeName,
      slotIndex: saved.slotIndex,
      buyPrice: saved.buyPrice,
      askPrice: saved.askPrice,
      dirt: saved.dirt,
      status: saved.status,
      color: saved.color,
      mesh,
      sellMult: mesh.userData.sellMult
    };
    this.listingIdSeq = Math.max(this.listingIdSeq, listing.id + 1);
    this.listings.push(listing);
  }

  bindUIEvents() {
    this.ui.on('openMenu', (menu) => {
      void this.sfx.resume();
      this.sfx.click();
      if (!this.state.onboardingDone && menu === 'buy') {
        this.completeOnboardingStep('menu');
      }
      if (menu === 'buy') this.openBuy();
      if (menu === 'upgrades') this.openUpgrades();
      if (menu === 'ads') this.ui.openAdsMenu();
    });

    this.ui.on('offer', (action) => this.handleOffer(action));
    this.ui.on('mute', () => {
      void this.sfx.resume();
      this.toggleMute();
    });
    this.ui.on('ad', (kind) => { void this.handleAd(kind); });
    this.ui.on('claimBonus', (mult) => { void this.claimRetention(mult); });
  }

  bindInput() {
    const onKey = (e, down) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'ц', 'ф', 'ы', 'в', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'e', 'у'].includes(k)) {
        e.preventDefault();
      }
      this.keys[k] = down;
      if (down && (k === 'e' || k === 'у')) this.actionHeld = true;
      if (!down && (k === 'e' || k === 'у')) this.actionHeld = false;
      if (down) this.sfx.resume();
    };
    this.addListener(window, 'keydown', (e) => onKey(e, true));
    this.addListener(window, 'keyup', (e) => onKey(e, false));

    this.addListener(window, 'resize', () => this.onResize());
    this.addListener(window, 'blur', () => {
      this.keys = Object.create(null);
      this.actionHeld = false;
      this.saveGame();
      PlatformSDK.gameplayStop();
    });
    this.addListener(window, 'focus', () => PlatformSDK.gameplayStart());
    this.addListener(document, 'visibilitychange', () => {
      if (document.hidden) {
        this.saveGame();
        PlatformSDK.gameplayStop();
      } else {
        PlatformSDK.gameplayStart();
      }
    });

    const actionBtn = document.getElementById('btn-action');
    const setAction = (v) => { this.actionHeld = v; actionBtn?.classList.toggle('active', v); };
    this.addListener(actionBtn, 'pointerdown', (e) => { e.preventDefault(); setAction(true); this.sfx.resume(); });
    this.addListener(actionBtn, 'pointerup', () => setAction(false));
    this.addListener(actionBtn, 'pointerleave', () => setAction(false));
    this.addListener(actionBtn, 'pointercancel', () => setAction(false));

    this.setupJoystick();
  }

  setupJoystick() {
    const zone = document.getElementById('joystick-zone');
    const knob = document.getElementById('joystick-knob');
    if (!zone || !knob) return;
    const maxR = 42;

    const update = (clientX, clientY) => {
      const rect = zone.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const len = Math.hypot(dx, dy) || 1;
      if (len > maxR) {
        dx = (dx / len) * maxR;
        dy = (dy / len) * maxR;
      }
      knob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.joystick.dx = dx / maxR;
      this.joystick.dy = dy / maxR;
    };

    const end = () => {
      this.joystick.active = false;
      this.joystick.id = null;
      this.joystick.dx = 0;
      this.joystick.dy = 0;
      knob.style.transform = 'translate(-50%, -50%)';
    };

    this.addListener(zone, 'pointerdown', (e) => {
      e.preventDefault();
      this.joystick.active = true;
      this.joystick.id = e.pointerId;
      zone.setPointerCapture?.(e.pointerId);
      update(e.clientX, e.clientY);
      this.sfx.resume();
    });
    this.addListener(zone, 'pointermove', (e) => {
      if (!this.joystick.active || e.pointerId !== this.joystick.id) return;
      update(e.clientX, e.clientY);
    });
    this.addListener(zone, 'pointerup', end);
    this.addListener(zone, 'pointercancel', end);
  }

  preventContextChrome() {
    this.addListener(this.canvas, 'contextmenu', (e) => e.preventDefault());
    this.addListener(document.getElementById('game-root'), 'contextmenu', (e) => e.preventDefault());
    this.addListener(this.canvas, 'selectstart', (e) => e.preventDefault());
  }

  addListener(target, type, fn, opts) {
    if (!target) return;
    target.addEventListener(type, fn, opts);
    this._listeners.push({ target, type, fn, opts });
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  /* ---- menus / economy ---- */

  catalogPrices() {
    return CAR_TYPES.map((t) => {
      const price = Math.round((t.buyMin + t.buyMax) / 2);
      return { ...t, price };
    });
  }

  listedPriceFor(typeId) {
    const row = this.catalogPrices().find((t) => t.id === typeId);
    return row?.price ?? null;
  }

  openBuy() {
    this.ui.openBuyMenu(this.catalogPrices(), this.state.money, (typeId) => this.buyCar(typeId));
  }

  openUpgrades() {
    const list = UPGRADE_DEFS.map((u) => {
      const owned = this.ownedUpgrades.has(u.id) || this.isUpgradeEffectOwned(u.id);
      const locked = u.requires ? !this.ownedUpgrades.has(u.requires) && !this.isUpgradeEffectOwned(u.requires) : false;
      return { ...u, owned, locked };
    });
    this.ui.openUpgradesMenu(list, this.state.money, (id) => this.buyUpgrade(id));
  }

  isUpgradeEffectOwned(id) {
    if (id === 'slot3') return this.state.unlockedSlots >= 3;
    if (id === 'slot4') return this.state.unlockedSlots >= 4;
    if (id === 'slot5') return this.state.unlockedSlots >= 5;
    if (id === 'slot6') return this.state.unlockedSlots >= 6;
    if (id === 'wash1') return this.state.washSpeedLevel >= 1;
    if (id === 'wash2') return this.state.washSpeedLevel >= 2;
    if (id === 'vip1') return this.state.vipLevel >= 1;
    if (id === 'vip2') return this.state.vipLevel >= 2;
    return false;
  }

  freeSlotIndex() {
    const used = new Set(this.listings.map((l) => l.slotIndex));
    for (let i = 0; i < this.state.unlockedSlots; i++) {
      if (!used.has(i)) return i;
    }
    return -1;
  }

  buyCar(typeId) {
    const type = CAR_TYPES.find((t) => t.id === typeId);
    if (!type) return;
    // Charge the same price shown in the buy menu (catalog midpoint).
    const price = this.listedPriceFor(typeId);
    if (price == null) return;
    if (this.state.money < price) {
      this.ui.toast('Недостаточно денег');
      this.sfx.fail();
      return;
    }
    const slotIndex = this.freeSlotIndex();
    if (slotIndex < 0) {
      this.ui.toast('Нет свободных слотов');
      this.sfx.fail();
      return;
    }

    this.spend(price);
    this.sfx.buy();
    this.completeOnboardingStep('buy');

    const dirt = 0.55 + Math.random() * 0.4;
    const mesh = createCarMesh(type.id, { dirt });
    const slot = SLOT_POSITIONS[slotIndex];
    mesh.position.set(slot.x, 0, slot.z + 8);
    mesh.rotation.y = Math.PI;
    this.scene.add(mesh);
    popScaleIn(mesh, 1, 9);

    const listing = {
      id: this.listingIdSeq++,
      typeId: type.id,
      typeName: type.name,
      slotIndex,
      buyPrice: price,
      askPrice: Math.round(price * type.sellMult),
      dirt,
      status: 'dirty',
      color: mesh.userData.color,
      mesh,
      sellMult: type.sellMult,
      arriving: true,
      arriveT: 0
    };
    this.listings.push(listing);
    this.ui.toast(`${type.name} едет на слот #${slotIndex + 1}`);
    this.ui.floatText(`-$${formatMoney(price)}`, 0.5, 0.35, 'spend');
    this.spawnParticles(mesh.position.clone().setY(1), 0xff8a65);
    this.shake = Math.max(this.shake, 0.18);
    this.ui.closeMenu();
    this.persistListings();
    this.queueSave();

    if (!this.state.onboardingDone) {
      this.ui.showOnboarding('Подойди к машине и зажми E у мойки');
    }
  }

  buyUpgrade(id) {
    const def = UPGRADE_DEFS.find((u) => u.id === id);
    if (!def) return;
    if (this.ownedUpgrades.has(id) || this.isUpgradeEffectOwned(id)) return;
    if (def.requires && !this.ownedUpgrades.has(def.requires) && !this.isUpgradeEffectOwned(def.requires)) {
      this.ui.toast('Сначала купите предыдущее улучшение');
      this.sfx.fail();
      return;
    }
    if (this.state.money < def.price) {
      this.ui.toast('Недостаточно денег');
      this.sfx.fail();
      return;
    }
    this.spend(def.price);
    this.ownedUpgrades.add(id);
    def.apply(this.state);
    this.sfx.upgrade();
    this.ui.toast(`Куплено: ${def.title}`);
    this.ui.floatText(def.title, 0.5, 0.38, 'info');
    this.spawnParticles(this.player.position.clone().setY(1.5), 0xffd54f, 24);
    this.shake = Math.max(this.shake, 0.25);
    this.buyers.setVipChance(0.08 + this.state.vipLevel * 0.12);
    this.rebuildLot();
    this.openUpgrades();
    this.queueSave();
  }

  spend(amount) {
    this.state.money = Math.max(0, Math.round(this.state.money - amount));
    this.ui.setMoney(this.state.money);
  }

  earn(amount, reason = '') {
    let gain = Math.round(amount);
    if (performance.now() < this.doubleProfitUntil) gain *= 2;
    this.state.money = Math.round(this.state.money + gain);
    this.ui.setMoney(this.state.money);
    this.sfx.coin();
    this.ui.floatText(`+$${formatMoney(gain)}`, 0.5, 0.4, 'gain');
    if (reason) this.ui.toast(reason);
    this.spawnParticles(this.player.position.clone().setY(1.4), 0x69f0ae, 20);
    return gain;
  }

  /* ---- wash / action ---- */

  washDuration() {
    const base = 2.4;
    const mult = this.state.washSpeedLevel === 0 ? 1 : this.state.washSpeedLevel === 1 ? 0.7 : 0.5;
    return base * mult;
  }

  findInteractable() {
    const p = this.player.position;
    let best = null;
    let bestDist = 2.4;
    for (const listing of this.listings) {
      if (!listing.mesh || listing.arriving) continue;
      const d = p.distanceTo(listing.mesh.position);
      if (d < bestDist) {
        best = listing;
        bestDist = d;
      }
    }
    return best;
  }

  updateInteraction(dt) {
    const near = this.findInteractable();
    let hint = '';

    // Never carry hold progress onto a different car.
    if (this.washTarget && this.washTarget !== near) {
      this.washProgress = 0;
      this.washTarget = null;
      this.ui.hideActionProgress();
    }

    if (near) {
      if (near.status === 'dirty') {
        hint = 'Зажмите E — мойка и ремонт';
        if (this.actionHeld) {
          this.washTarget = near;
          this.washProgress += dt / this.washDuration();
          this.sfx.wash();
          this.ui.showActionProgress(this.washProgress, 'Мойка и ремонт…');
          if (this.washProgress >= 1) this.finishWash(near);
        } else if (this.washTarget === near) {
          this.washProgress = Math.max(0, this.washProgress - dt * 0.5);
          if (this.washProgress <= 0) {
            this.ui.hideActionProgress();
            this.washTarget = null;
          } else {
            this.ui.showActionProgress(this.washProgress, 'Мойка и ремонт…');
          }
        }
      } else if (near.status === 'ready') {
        hint = 'Зажмите E — выставить на продажу';
        if (this.actionHeld) {
          this.washTarget = near;
          this.washProgress += dt / 0.9;
          this.ui.showActionProgress(this.washProgress, 'Выставляем…');
          if (this.washProgress >= 1) this.listForSale(near);
        } else if (this.washTarget === near) {
          this.washProgress = Math.max(0, this.washProgress - dt * 0.5);
          if (this.washProgress <= 0) {
            this.washTarget = null;
            this.ui.hideActionProgress();
          } else {
            this.ui.showActionProgress(this.washProgress, 'Выставляем…');
          }
        }
      } else if (near.status === 'forSale') {
        hint = `В продаже · $${formatMoney(near.askPrice)}`;
        this.ui.hideActionProgress();
      }
    } else {
      this.washProgress = 0;
      this.washTarget = null;
      this.ui.hideActionProgress();
      if (!this.listings.length) hint = 'Откройте меню «Купить» и закажите авто';
    }

    if (this.state.onboardingDone || !this.ui.els.onboarding || this.ui.els.onboarding.hidden) {
      this.ui.showHint(hint);
    } else {
      this.ui.showHint('');
    }
  }

  finishWash(listing) {
    listing.status = 'ready';
    listing.dirt = 0;
    setCarDirt(listing.mesh, 0);
    const mult = 1.5 + Math.random() * 0.5;
    listing.askPrice = Math.round(listing.buyPrice * Math.max(listing.sellMult * 0.92, mult));
    this.washProgress = 0;
    this.washTarget = null;
    this.ui.hideActionProgress();
    this.sfx.success();
    this.ui.toast(`Готово! Цена продажи ~$${formatMoney(listing.askPrice)}`);
    this.spawnParticles(listing.mesh.position.clone().setY(1.2), 0x4fc3f7, 22);
    this.shake = Math.max(this.shake, 0.2);
    this.completeOnboardingStep('wash');
    if (!this.state.onboardingDone) {
      this.ui.showOnboarding('Зажми E ещё раз — выставить на продажу');
    }
    this.persistListings();
    this.queueSave();
  }

  listForSale(listing) {
    listing.status = 'forSale';
    this.washProgress = 0;
    this.washTarget = null;
    this.ui.hideActionProgress();
    this.sfx.success();
    this.ui.toast('Авто выставлено на продажу');
    this.spawnParticles(listing.mesh.position.clone().setY(1.2), 0xffd54f, 16);
    this.completeOnboardingStep('list');
    this.state.onboardingDone = true;
    this.ui.hideOnboarding();
    this.persistListings();
    this.queueSave();
  }

  /* ---- buyers ---- */

  onBuyerOffer(payload) {
    this.ui.showOffer(payload);
    this.sfx.click();
  }

  handleOffer(action) {
    this.sfx.click();
    const result = this.buyers.resolveOffer(action);
    if (!result) return;

    if (action === 'accept' && result.success) {
      this.completeSale(result.listing, result.amount);
      this.ui.hideOffer();
      return;
    }

    if (action === 'haggle') {
      if (result.already) {
        this.ui.toast('Уже торговались');
        return;
      }
      if (result.success) {
        this.sfx.success();
        this.ui.toast(result.message);
        this.ui.showOffer(this.buyers.activeOffer);
      } else {
        this.sfx.fail();
        this.ui.toast(result.message || 'Сделка сорвалась');
        this.ui.hideOffer();
      }
      return;
    }

    if (action === 'reject') {
      this.ui.hideOffer();
      this.ui.toast('Отказ');
    }
  }

  completeSale(listing, amount) {
    if (!listing || listing.status === 'sold') return;
    listing.status = 'sold';
    const pos = listing.mesh?.position?.clone?.() || this.player.position.clone();
    const gained = this.earn(amount, `Продано: ${listing.typeName}`);
    this.state.carsSold += 1;
    this.interstitialSales += 1;
    this.shake = Math.max(this.shake, 0.35);
    this.spawnParticles(pos.setY(1.3), 0x69f0ae, 28);

    const mesh = listing.mesh;
    listing.mesh = null;
    disposeCar(mesh);
    this.buyers?.abortListing(listing.id);
    this.ui.hideOffer();
    this.listings = this.listings.filter((l) => l.id !== listing.id);
    this.persistListings();
    this.queueSave();

    if (this.interstitialSales >= 4) {
      this.interstitialSales = 0;
      PlatformSDK.showInterstitial('after_sales');
    }

    void gained;
  }

  /* ---- ads / retention / mute ---- */

  async handleAd(kind) {
    this.sfx.click();
    const ok = await PlatformSDK.showRewarded(kind);
    if (!ok) {
      this.ui.toast('Реклама недоступна');
      return;
    }
    if (kind === 'double') {
      this.doubleProfitUntil = performance.now() + 60000;
      this.ui.toast('x2 прибыль на 60 секунд!');
      this.sfx.success();
      this.ui.closeMenu();
    } else if (kind === 'vip') {
      const spawned = this.buyers.spawnVipNow();
      this.ui.toast(spawned ? 'VIP уже идёт на площадку!' : 'Нужен авто в продаже');
      if (spawned) this.sfx.success();
      else this.sfx.fail();
      this.ui.closeMenu();
    }
  }

  maybeShowRetention() {
    // Fresh installs should see onboarding first, not a bonus wall.
    if (!this.isReturningPlayer) return;

    const now = Date.now();
    const lastSeen = this.state.lastSeen || now;
    const awayMs = Math.max(0, now - lastSeen);
    const dayKey = new Date(now).toDateString();
    const lastDaily = this.state.lastDailyClaim || 0;
    const dailyAvailable = new Date(lastDaily).toDateString() !== dayKey;

    // Offline income: ~$4 per minute, capped 8 hours
    const offlineMinutes = Math.min(awayMs / 60000, 8 * 60);
    const offlineEarn = Math.floor(offlineMinutes * 4);

    if (awayMs > 90_000 && offlineEarn >= 50) {
      this.pendingBonus = { type: 'offline', amount: offlineEarn };
      this.ui.showRetention({
        title: 'Оффлайн-доход',
        text: `Вы отсутствовали ${Math.max(1, Math.round(offlineMinutes))} мин. Заберите пассивный доход салона.`,
        amount: offlineEarn
      });
      return;
    }

    if (dailyAvailable && this.state.onboardingDone) {
      const amount = 500 + this.state.carsSold * 25;
      this.pendingBonus = { type: 'daily', amount };
      this.ui.showRetention({
        title: 'Ежедневный бонус',
        text: 'Заходите каждый день и забирайте награду. Можно удвоить за рекламу.',
        amount
      });
    }
  }

  async claimRetention(mult) {
    if (this.claimingBonus) return;
    const bonus = this.pendingBonus;
    if (!bonus) {
      this.ui.hideRetention();
      return;
    }

    this.claimingBonus = true;
    const claimBtn = this.ui.els.btnClaimBonus;
    const claimX2 = this.ui.els.btnClaimBonusX2;
    if (claimBtn) claimBtn.disabled = true;
    if (claimX2) claimX2.disabled = true;

    try {
      if (mult === 2) {
        const ok = await PlatformSDK.showRewarded('retention_x2');
        if (!ok) {
          this.ui.toast('Реклама недоступна');
          return;
        }
      }
      // Snapshot already taken — ignore late/double clicks.
      if (this.pendingBonus !== bonus) return;

      const amount = bonus.amount * mult;
      if (bonus.type === 'daily') {
        this.state.lastDailyClaim = Date.now();
      }
      this.pendingBonus = null;
      this.ui.hideRetention();
      this.state.money = Math.round(this.state.money + amount);
      this.ui.setMoney(this.state.money);
      this.sfx.success();
      this.ui.floatText(`+$${formatMoney(amount)}`, 0.5, 0.36, 'gain');
      this.ui.toast(mult === 2 ? 'Бонус x2 получен!' : 'Бонус получен!');
      this.queueSave();
    } finally {
      this.claimingBonus = false;
      if (claimBtn) claimBtn.disabled = false;
      if (claimX2) claimX2.disabled = false;
    }
  }

  toggleMute() {
    this.state.muted = !this.state.muted;
    this.sfx.setMuted(this.state.muted);
    this.ui.setMute(this.state.muted);
    this.sfx.resume();
    if (!this.state.muted) this.sfx.click();
    this.queueSave();
  }

  completeOnboardingStep() {
    // progressive copy handled by callers; mark done after list
  }

  /* ---- particles / camera ---- */

  spawnParticles(pos, color, count = 16) {
    const p = createParticleBurst(color, count);
    p.position.copy(pos);
    this.scene.add(p);
    this.particles.push(p);
  }

  updateCamera(dt) {
    const target = this.player.position.clone().add(this.camOffset);
    this.camera.position.lerp(target, 1 - Math.exp(-4 * dt));

    this.camLook.copy(this.player.position);
    this.camLook.y += 1.4;

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      this.camShakeOffset.set(
        (Math.random() - 0.5) * this.shake,
        (Math.random() - 0.5) * this.shake * 0.6,
        (Math.random() - 0.5) * this.shake
      );
      this.camera.position.add(this.camShakeOffset);
    }

    this.camera.lookAt(this.camLook);
  }

  updatePlayer(dt) {
    let x = 0;
    let z = 0;
    if (this.keys.w || this.keys.ц || this.keys.arrowup) z -= 1;
    if (this.keys.s || this.keys.ы || this.keys.arrowdown) z += 1;
    if (this.keys.a || this.keys.ф || this.keys.arrowleft) x -= 1;
    if (this.keys.d || this.keys.в || this.keys.arrowright) x += 1;

    if (this.joystick.active) {
      x += this.joystick.dx;
      z += this.joystick.dy;
    }

    const len = Math.hypot(x, z);
    let speed = 0;
    if (len > 0.05) {
      x /= len;
      z /= len;
      speed = 5.2;
      this.player.position.x += x * speed * dt;
      this.player.position.z += z * speed * dt;
      this.player.rotation.y = Math.atan2(x, z);

      // soft bounds
      this.player.position.x = THREE.MathUtils.clamp(this.player.position.x, -12.5, 12.5);
      this.player.position.z = THREE.MathUtils.clamp(this.player.position.z, -13, 13.5);

      if (speed > 4.5 && len > 0.8) {
        this.shake = Math.max(this.shake, 0.04);
      }
    }
    animateHumanoid(this.player, speed, dt);
    updateScaleAnim(this.player, dt);
  }

  updateArrivals(dt) {
    for (const listing of this.listings) {
      updateScaleAnim(listing.mesh, dt);
      if (!listing.arriving) continue;
      listing.arriveT += dt;
      const slot = SLOT_POSITIONS[listing.slotIndex];
      const t = Math.min(1, listing.arriveT / 1.4);
      const ease = 1 - (1 - t) ** 3;
      listing.mesh.position.z = THREE.MathUtils.lerp(slot.z + 8, slot.z, ease);
      listing.mesh.position.x = slot.x;
      if (t >= 1) {
        listing.arriving = false;
        listing.mesh.position.set(slot.x, 0, slot.z);
        this.spawnParticles(listing.mesh.position.clone().setY(0.8), 0x90caf9, 12);
      }
    }
  }

  updateParticles(dt) {
    this.particles = this.particles.filter((p) => updateParticleBurst(p, dt));
  }

  updateBoostHud() {
    const left = (this.doubleProfitUntil - performance.now()) / 1000;
    this.ui.setBoost(left > 0 ? left : 0);
  }

  /* ---- save / load ---- */

  persistListings() {
    this.state.listings = this.listings.map((l) => ({
      id: l.id,
      typeId: l.typeId,
      slotIndex: l.slotIndex,
      buyPrice: l.buyPrice,
      askPrice: l.askPrice,
      dirt: l.dirt,
      status: l.status,
      color: l.color
    }));
  }

  queueSave() {
    this.saveTimer = 0.35;
  }

  async saveGame() {
    this.persistListings();
    this.state.lastSeen = Date.now();
    this.state.ownedUpgrades = [...this.ownedUpgrades];
    await PlatformSDK.save(SAVE_KEY, this.state);
  }

  async loadSave() {
    const data = await PlatformSDK.load(SAVE_KEY, null);
    if (!data) {
      this.state = DEFAULT_STATE();
      this.ownedUpgrades = new Set();
      this.isReturningPlayer = false;
      return;
    }
    this.isReturningPlayer = true;
    this.state = { ...DEFAULT_STATE(), ...data };
    this.ownedUpgrades = new Set(data.ownedUpgrades || []);
    // reconstruct ownership from effects for older saves
    UPGRADE_DEFS.forEach((u) => {
      if (this.isUpgradeEffectOwned(u.id)) this.ownedUpgrades.add(u.id);
    });
  }

  /* ---- main loop / teardown ---- */

  loop() {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.boundLoop);
    const dt = Math.min(0.05, this.clock.getDelta());

    this.updatePlayer(dt);
    this.updateArrivals(dt);
    this.updateInteraction(dt);
    this.buyers.update(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);
    this.updateBoostHud();

    if (this.saveTimer > 0) {
      this.saveTimer -= dt;
      if (this.saveTimer <= 0) this.saveGame();
    }

    this.renderer.render(this.scene, this.camera);
  }

  /**
   * Full cleanup for restart / dispose — timers, listeners, GPU objects.
   */
  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;

    // Persist inventory BEFORE tearing down meshes/listings.
    this.persistListings();
    void this.saveGame();

    for (const { target, type, fn, opts } of this._listeners) {
      target.removeEventListener(type, fn, opts);
    }
    this._listeners.length = 0;

    for (const id of this._intervals) clearInterval(id);
    this._intervals.length = 0;

    this.buyers?.dispose();
    this.ui?.dispose();
    this.sfx?.dispose();

    for (const l of this.listings) disposeCar(l.mesh);
    this.listings.length = 0;
    this.particles.forEach((p) => {
      p.geometry?.dispose();
      p.material?.dispose();
      p.parent?.remove(p);
    });
    this.particles.length = 0;

    if (this.lot) {
      this.scene.remove(this.lot);
      this.lot.traverse((o) => {
        o.geometry?.dispose();
        if (o.material) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
        }
      });
    }

    if (this.player) {
      this.scene.remove(this.player);
      this.player.traverse((o) => {
        o.geometry?.dispose();
        o.material?.dispose?.();
      });
    }

    this.renderer?.dispose();
    this.scene = null;
    PlatformSDK.gameplayStop();
  }
}

/* -------------------------------------------------------------------------- */
/* Boot                                                                       */
/* -------------------------------------------------------------------------- */

const game = new CarDealerGame();
game.start().catch((err) => {
  console.error('Failed to start Car Dealer Tycoon', err);
  const loading = document.getElementById('loading');
  if (loading) {
    loading.innerHTML = `<div class="loading-card"><h1>Ошибка загрузки</h1><p>${String(err.message || err)}</p></div>`;
  }
});

window.addEventListener('beforeunload', () => {
  game.saveGame();
});

// Expose for debugging / host page hooks
window.CarDealerTycoon = { game, PlatformSDK };
