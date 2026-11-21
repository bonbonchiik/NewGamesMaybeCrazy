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
  updateScaleAnim,
  animateCarVisuals,
  animateLot,
  createGoldenCrate,
  animateGoldenCrate
} from './models.js';
import { BuyerAI } from './ai.js';
import { GameUI, formatMoney } from './ui.js';
import {
  xpForLevel,
  LEVEL_REWARDS,
  QUEST_CHAIN,
  getQuest,
  pickWeightedEvent,
  buildUpgradeDefs,
  sellMultBonus,
  customerSpawnInterval
} from './meta.js';

const SAVE_KEY = 'carDealerTycoon_v1';
const SKY = 0xa8d4f0;
const FOG = 0xc2dcec;
const UPGRADE_DEFS = buildUpgradeDefs();

function createSkyDome() {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#3d8fd4');
  g.addColorStop(0.35, '#7eb8e4');
  g.addColorStop(0.65, '#b7d8ef');
  g.addColorStop(1, '#dceaf4');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(90, 24, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, depthWrite: false })
  );
  dome.name = 'sky-dome';
  return dome;
}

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

  levelUp() {
    this.tone({ freq: 392, dur: 0.1, type: 'sine', gain: 0.14 });
    this.tone({ freq: 523, dur: 0.12, type: 'sine', gain: 0.14, delay: 0.08 });
    this.tone({ freq: 659, dur: 0.12, type: 'triangle', gain: 0.12, delay: 0.16 });
    this.tone({ freq: 784, dur: 0.2, type: 'triangle', gain: 0.12, delay: 0.26 });
  }

  eventFanfare() {
    this.tone({ freq: 660, dur: 0.1, type: 'square', gain: 0.08, slide: 120 });
    this.tone({ freq: 880, dur: 0.16, type: 'triangle', gain: 0.1, delay: 0.08 });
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
  marketingLevel: 0,
  mechanicLevel: 0,
  showroomLevel: 0,
  cafeLevel: 0,
  securityLevel: 0,
  detailingLevel: 0,
  carsSold: 0,
  onboardingDone: false,
  lastSeen: Date.now(),
  lastDailyClaim: 0,
  muted: false,
  listings: [],
  // Meta progression (backward-compatible defaults for old saves)
  level: 1,
  xp: 0,
  questIndex: 0,
  questProgress: 0,
  graphicsQuality: 'high',
  stats: {
    moneyEarned: 0,
    buys: 0,
    washes: 0,
    upgradesBought: 0,
    haggleWins: 0,
    crates: 0,
    vipSales: 0
  }
});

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

    // Remaining boost seconds (game-time; pause freezes these)
    this.doubleProfitLeft = 0;
    this.flashSaleLeft = 0;
    this._flashSaleWasActive = false;
    this.particles = [];
    this.shake = 0;
    this.clock = new THREE.Clock();
    this.raf = 0;
    this.running = false;
    this.playing = false;
    this.paused = false;
    this.menuOrbit = true;
    this.orbitAngle = 0;
    this.saveTimer = 0;
    this.interstitialSales = 0;
    this.eventTimer = 8 + Math.random() * 6;
    this.activeCrate = null;
    this.claimingBonus = false;
    this.claimingQuest = false;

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
      this.applyQuality(this.state.graphicsQuality || 'high');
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
        if (!this.buyers?.activeOffer || this.buyers.activeOffer.customer === customer) {
          this.ui.hideOffer();
        }
      },
      vipChance: 0.08 + this.state.vipLevel * 0.12
    });
    this.buyers.enabled = false;

    this.ui.bind();
    this.bindUIEvents();
    this.bindInput();
    this.preventContextChrome();

    this.ui.setMoney(this.state.money);
    this.ui.setMute(this.state.muted);
    this.sfx.setMuted(this.state.muted);
    this.refreshXPUI();
    this.refreshQuestUI();
    this.ui.setQualityButtons(this.state.graphicsQuality || 'high');
    this.ui.hideLoading();
    this.ui.showStart();

    this.running = true;
    this.clock.start();
    this.raf = requestAnimationFrame(this.boundLoop);
  }

  beginPlay() {
    if (this.playing) return;
    this.playing = true;
    this.paused = false;
    this.menuOrbit = false;
    this.buyers.enabled = true;
    this.buyers.setVipChance(0.08 + this.state.vipLevel * 0.12);
    this.buyers.setPatienceBonus((this.state.cafeLevel || 0) >= 1 ? 8 : 0);
    this.ui.hideStart();
    this.ui.hidePause();
    this.refreshQuestUI();
    this.maybeShowRetention();
    if (!this.state.onboardingDone) {
      this.ui.showOnboarding('Открой «Купить» и закажи первую машину');
    }
    PlatformSDK.gameplayStart();
    void this.sfx.resume();
    this.sfx.click();
  }

  setPaused(paused) {
    if (!this.playing) return;
    this.paused = paused;
    if (paused) {
      this.ui.showPause();
      this.ui.setQualityButtons(this.state.graphicsQuality || 'high');
      PlatformSDK.gameplayStop();
      this.saveGame();
    } else {
      this.ui.hidePause();
      if (this.playing && !this.paused) PlatformSDK.gameplayStart();
    }
  }

  syncPlatformGameplay() {
    if (this.playing && !this.paused) PlatformSDK.gameplayStart();
    else PlatformSDK.gameplayStop();
  }

  applyQuality(quality) {
    const high = quality !== 'low';
    this.state.graphicsQuality = high ? 'high' : 'low';
    if (!this.renderer) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1));
    this.renderer.shadowMap.enabled = high;
    if (this.sun) this.sun.castShadow = high;
    this.ui.setQualityButtons(this.state.graphicsQuality);
    this.queueSave();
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
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    this.canvas = canvas;
  }

  setupScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(FOG, 38, 95);
    this.scene.add(createSkyDome());

    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 160);
    this.camera.position.set(0, 10, 17);

    this.camOffset = new THREE.Vector3(0, 7.6, 11.8);
    this.camLook = new THREE.Vector3();
    this.camShakeOffset = new THREE.Vector3();
  }

  setupLights() {
    const hemi = new THREE.HemisphereLight(0xe8f4ff, 0x5a7a48, 0.95);
    this.scene.add(hemi);

    const amb = new THREE.AmbientLight(0xffffff, 0.42);
    this.scene.add(amb);

    const sun = new THREE.DirectionalLight(0xfff0d8, 1.25);
    sun.position.set(16, 28, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 70;
    sun.shadow.camera.left = -24;
    sun.shadow.camera.right = 24;
    sun.shadow.camera.top = 24;
    sun.shadow.camera.bottom = -24;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.04;
    sun.shadow.radius = 3.5;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.DirectionalLight(0xb8d4ff, 0.45);
    fill.position.set(-14, 12, -16);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffe0b8, 0.22);
    rim.position.set(0, 8, 20);
    this.scene.add(rim);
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
    this.ui.on('play', () => this.beginPlay());
    this.ui.on('pause', () => this.setPaused(true));
    this.ui.on('resume', () => this.setPaused(false));
    this.ui.on('quality', (q) => this.applyQuality(q));

    this.ui.on('openMenu', (menu) => {
      if (!this.playing || this.paused) return;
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
    this.ui.on('claimQuest', (mult) => { void this.claimQuest(mult); });
  }

  bindInput() {
    const onKey = (e, down) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'ц', 'ф', 'ы', 'в', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'e', 'у', 'escape', 'p'].includes(k)) {
        e.preventDefault();
      }
      this.keys[k] = down;
      if (down && (k === 'escape' || k === 'p')) {
        if (this.playing) this.setPaused(!this.paused);
      }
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
    this.addListener(window, 'focus', () => this.syncPlatformGameplay());
    this.addListener(document, 'visibilitychange', () => {
      if (document.hidden) {
        this.saveGame();
        PlatformSDK.gameplayStop();
      } else {
        this.syncPlatformGameplay();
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
    const flash = this.flashSaleLeft > 0;
    return CAR_TYPES.map((t) => {
      let price = Math.round((t.buyMin + t.buyMax) / 2);
      if (flash) price = Math.round(price * 0.75);
      const locked = (this.state.level || 1) < (t.minLevel || 1);
      return { ...t, price, locked };
    });
  }

  listedPriceFor(typeId) {
    const row = this.catalogPrices().find((t) => t.id === typeId);
    return row?.price ?? null;
  }

  openBuy() {
    const catalog = this.catalogPrices();
    this._buyMenuFlash = this.flashSaleLeft > 0;
    this.ui.openBuyMenu(
      catalog,
      this.state.money,
      (typeId, price) => this.buyCar(typeId, price),
      this._buyMenuFlash
    );
  }

  refreshBuyMenuIfOpen() {
    if (this.ui.currentMenu !== 'buy') return;
    this.openBuy();
  }

  openUpgrades() {
    const list = UPGRADE_DEFS.map((u) => {
      const owned = this.ownedUpgrades.has(u.id) || this.isUpgradeEffectOwned(u.id);
      const reqLocked = u.requires ? !this.ownedUpgrades.has(u.requires) && !this.isUpgradeEffectOwned(u.requires) : false;
      const lvlLocked = (this.state.level || 1) < (u.minLevel || 1);
      return { ...u, owned, locked: reqLocked || lvlLocked };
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
    if (id === 'wash3') return this.state.washSpeedLevel >= 3;
    if (id === 'vip1') return this.state.vipLevel >= 1;
    if (id === 'vip2') return this.state.vipLevel >= 2;
    if (id === 'vip3') return this.state.vipLevel >= 3;
    if (id === 'marketing1') return (this.state.marketingLevel || 0) >= 1;
    if (id === 'marketing2') return (this.state.marketingLevel || 0) >= 2;
    if (id === 'mechanic1') return (this.state.mechanicLevel || 0) >= 1;
    if (id === 'mechanic2') return (this.state.mechanicLevel || 0) >= 2;
    if (id === 'showroom') return (this.state.showroomLevel || 0) >= 1;
    if (id === 'cafe') return (this.state.cafeLevel || 0) >= 1;
    if (id === 'security') return (this.state.securityLevel || 0) >= 1;
    if (id === 'detailing') return (this.state.detailingLevel || 0) >= 1;
    return false;
  }

  freeSlotIndex() {
    const used = new Set(this.listings.map((l) => l.slotIndex));
    for (let i = 0; i < this.state.unlockedSlots; i++) {
      if (!used.has(i)) return i;
    }
    return -1;
  }

  buyCar(typeId, menuPrice = null) {
    const type = CAR_TYPES.find((t) => t.id === typeId);
    if (!type) return;
    if ((this.state.level || 1) < (type.minLevel || 1)) {
      this.ui.toast(`Нужен уровень ${type.minLevel}`);
      this.sfx.fail();
      return;
    }
    // Prefer the price shown on the button to avoid flash-sale desync.
    const price = menuPrice != null ? Math.round(menuPrice) : this.listedPriceFor(typeId);
    if (price == null || price <= 0) return;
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
    this.state.stats.buys = (this.state.stats.buys || 0) + 1;
    this.addQuestProgress('buy_cars', 1);
    this.addXP(18);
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
    this.state.stats.upgradesBought = (this.state.stats.upgradesBought || 0) + 1;
    this.addQuestProgress('buy_upgrades', 1);
    this.addXP(35);
    this.sfx.upgrade();
    this.ui.toast(`Куплено: ${def.title}`);
    this.ui.floatText(def.title, 0.5, 0.38, 'info');
    this.spawnParticles(this.player.position.clone().setY(1.5), 0xffd54f, 24);
    this.shake = Math.max(this.shake, 0.25);
    this.buyers.setVipChance(0.08 + this.state.vipLevel * 0.12);
    this.buyers.setPatienceBonus((this.state.cafeLevel || 0) >= 1 ? 8 : 0);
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
    if (this.doubleProfitLeft > 0) gain *= 2;
    this.state.money = Math.round(this.state.money + gain);
    this.state.stats.moneyEarned = (this.state.stats.moneyEarned || 0) + gain;
    this.addQuestProgress('earn_money', gain);
    this.ui.setMoney(this.state.money);
    this.sfx.coin();
    this.ui.floatText(`+$${formatMoney(gain)}`, 0.5, 0.4, 'gain');
    if (reason) this.ui.toast(reason);
    this.spawnParticles(this.player.position.clone().setY(1.4), 0x69f0ae, 20);
    return gain;
  }

  /* ---- XP / quests ---- */

  refreshXPUI() {
    const need = xpForLevel(this.state.level || 1);
    this.ui.setXP(this.state.level || 1, this.state.xp || 0, need);
  }

  addXP(amount) {
    if (!amount) return;
    this.state.xp = (this.state.xp || 0) + amount;
    let leveled = false;
    while (this.state.xp >= xpForLevel(this.state.level || 1)) {
      this.state.xp -= xpForLevel(this.state.level || 1);
      this.state.level = (this.state.level || 1) + 1;
      leveled = true;
      this.onLevelUp(this.state.level);
    }
    this.refreshXPUI();
    this.addQuestProgress('reach_level', 0);
    if (leveled) this.queueSave();
  }

  onLevelUp(level) {
    this.sfx.levelUp();
    const reward = LEVEL_REWARDS[level] || { money: 300 + level * 150, note: 'Новый уровень!' };
    this.state.money = Math.round(this.state.money + reward.money);
    this.ui.setMoney(this.state.money);
    this.ui.toast(`Уровень ${level}! +$${formatMoney(reward.money)} · ${reward.note}`);
    this.ui.floatText(`LVL ${level}`, 0.5, 0.32, 'info');
    this.spawnParticles(this.player.position.clone().setY(1.6), 0xffd54f, 36);
    this.spawnParticles(this.player.position.clone().setY(1.2), 0x69f0ae, 28);
    this.shake = Math.max(this.shake, 0.45);
  }

  refreshQuestUI() {
    const q = getQuest(this.state.questIndex || 0);
    if (!q) {
      this.ui.updateQuest({ quest: null });
      return;
    }
    const progress = this.getQuestProgressValue(q);
    this.state.questProgress = progress;
    this.ui.updateQuest({
      quest: q,
      index: this.state.questIndex || 0,
      total: QUEST_CHAIN.length,
      progress,
      complete: progress >= q.target
    });
  }

  getQuestProgressValue(q) {
    const s = this.state.stats || {};
    switch (q.type) {
      case 'buy_cars': return s.buys || 0;
      case 'wash_cars': return s.washes || 0;
      case 'sell_cars': return this.state.carsSold || 0;
      case 'earn_money': return s.moneyEarned || 0;
      case 'buy_upgrades': return s.upgradesBought || 0;
      case 'haggle_wins': return s.haggleWins || 0;
      case 'reach_level': return this.state.level || 1;
      case 'crates': return s.crates || 0;
      case 'vip_sales': return s.vipSales || 0;
      default: return this.state.questProgress || 0;
    }
  }

  addQuestProgress() {
    // Quests are derived from cumulative stats — refresh UI only.
    this.refreshQuestUI();
  }

  async claimQuest(mult = 1) {
    if (this.claimingQuest) return;
    const q = getQuest(this.state.questIndex || 0);
    if (!q) return;
    if (this.getQuestProgressValue(q) < q.target) return;

    this.claimingQuest = true;
    try {
      if (mult === 2) {
        const ok = await PlatformSDK.showRewarded('quest_x2');
        if (!ok) {
          this.ui.toast('Реклама недоступна');
          return;
        }
      }
      const reward = q.reward * mult;
      this.state.money = Math.round(this.state.money + reward);
      this.ui.setMoney(this.state.money);
      this.addXP(q.xp * (mult === 2 ? 1.5 : 1));
      this.sfx.success();
      this.ui.floatText(`+$${formatMoney(reward)}`, 0.72, 0.28, 'gain');
      this.ui.toast(`Задание выполнено! +$${formatMoney(reward)}`);
      this.state.questIndex = (this.state.questIndex || 0) + 1;
      this.refreshQuestUI();
      this.queueSave();
    } finally {
      this.claimingQuest = false;
    }
  }

  /* ---- wash / action ---- */

  washDuration() {
    const base = 2.4;
    const lvl = this.state.washSpeedLevel || 0;
    const mult = lvl === 0 ? 1 : lvl === 1 ? 0.7 : lvl === 2 ? 0.5 : 0.35;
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
    const bonus = sellMultBonus(this.state);
    listing.askPrice = Math.round(
      listing.buyPrice * Math.max(listing.sellMult * 0.92, mult) * bonus
    );
    this.washProgress = 0;
    this.washTarget = null;
    this.ui.hideActionProgress();
    this.state.stats.washes = (this.state.stats.washes || 0) + 1;
    this.addQuestProgress('wash_cars', 1);
    this.addXP(22);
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
      this.completeSale(result.listing, result.amount, { customer: result.customer, vip: result.customer?.isVip });
      this.ui.hideOffer();
      return;
    }

    if (action === 'haggle') {
      if (result.already) {
        this.ui.toast('Уже торговались');
        return;
      }
      if (result.success) {
        this.state.stats.haggleWins = (this.state.stats.haggleWins || 0) + 1;
        this.addQuestProgress('haggle_wins', 1);
        this.addXP(12);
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

  completeSale(listing, amount, meta = {}) {
    if (!listing || listing.status === 'sold') return;
    listing.status = 'sold';
    const pos = listing.mesh?.position?.clone?.() || this.player.position.clone();
    const gained = this.earn(amount, `Продано: ${listing.typeName}`);
    this.state.carsSold += 1;
    this.addQuestProgress('sell_cars', 1);
    this.addXP(40);
    if (meta.vip || meta.customer?.isVip) {
      this.state.stats.vipSales = (this.state.stats.vipSales || 0) + 1;
      this.addQuestProgress('vip_sales', 1);
      this.addXP(15);
    }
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

  /* ---- world events ---- */

  updateEvents(dt) {
    if (!this.playing || this.paused) return;
    this.eventTimer -= dt;
    if (this.eventTimer <= 0) {
      this.eventTimer = 45 + Math.random() * 15;
      this.triggerRandomEvent();
    }
    if (this.activeCrate) {
      animateGoldenCrate(this.activeCrate, dt);
      updateScaleAnim(this.activeCrate, dt);
      const d = this.player.position.distanceTo(this.activeCrate.position);
      if (d < 1.6) this.collectCrate();
    }
    // sync buyer spawn cadence with showroom upgrades
    this.buyers?.setSpawnInterval?.(customerSpawnInterval(this.state));
  }

  triggerRandomEvent() {
    const ev = pickWeightedEvent();
    this.sfx.eventFanfare();
    this.ui.showEventBanner(ev.title, ev.desc);

    if (ev.id === 'gold_rush') {
      this.doubleProfitLeft = Math.max(this.doubleProfitLeft, 20);
      this.shake = Math.max(this.shake, 0.2);
      return;
    }
    if (ev.id === 'flash_sale') {
      this.flashSaleLeft = Math.max(this.flashSaleLeft, 25);
      this._flashSaleWasActive = true;
      this.ui.toast('Закупка −25% на 25 сек!');
      this.refreshBuyMenuIfOpen();
      return;
    }
    if (ev.id === 'golden_crate') {
      this.spawnCrate();
      return;
    }
    if (ev.id === 'rare_collector') {
      const ok = this.buyers.spawnVipNow('collector');
      this.ui.toast(ok ? 'Коллекционер ищет авто!' : 'Нужен авто в продаже');
      return;
    }
    if (ev.id === 'celebrity') {
      const ok = this.buyers.spawnVipNow('celebrity');
      this.ui.toast(ok ? 'Звезда на площадке!' : 'Нужен авто в продаже');
    }
  }

  spawnCrate() {
    if (this.activeCrate) {
      this.scene.remove(this.activeCrate);
      this.activeCrate = null;
    }
    const crate = createGoldenCrate();
    crate.position.set(
      (Math.random() - 0.5) * 14,
      0.15,
      (Math.random() - 0.5) * 12
    );
    this.scene.add(crate);
    this.activeCrate = crate;
    this.spawnParticles(crate.position.clone().setY(1), 0xffd54f, 20);
  }

  collectCrate() {
    if (!this.activeCrate) return;
    const payout = 400 + Math.round(Math.random() * 700) + (this.state.level || 1) * 40;
    const mesh = this.activeCrate;
    this.activeCrate = null;
    mesh.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => { m.map?.dispose(); m.dispose(); });
      }
    });
    mesh.parent?.remove(mesh);
    this.state.stats.crates = (this.state.stats.crates || 0) + 1;
    this.addQuestProgress('crates', 1);
    this.addXP(30);
    this.earn(payout, `Золотой ящик! +$${formatMoney(payout)}`);
    this.shake = Math.max(this.shake, 0.3);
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
      this.doubleProfitLeft = Math.max(this.doubleProfitLeft, 60);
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

    // Offline income: ~$4/min (+security), capped 8 hours
    const offlineMinutes = Math.min(awayMs / 60000, 8 * 60);
    const rate = 4 + ((this.state.securityLevel || 0) >= 1 ? 3 : 0);
    const offlineEarn = Math.floor(offlineMinutes * rate);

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
    if (this.menuOrbit && !this.playing) {
      this.orbitAngle += dt * 0.22;
      const r = 16;
      const target = new THREE.Vector3(
        Math.sin(this.orbitAngle) * r,
        9.5,
        Math.cos(this.orbitAngle) * r
      );
      this.camera.position.lerp(target, 1 - Math.exp(-2.2 * dt));
      this.camLook.set(0, 1.2, 0);
      this.camera.lookAt(this.camLook);
      return;
    }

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

  updateBoostHud(dt = 0) {
    if (dt > 0) {
      if (this.doubleProfitLeft > 0) this.doubleProfitLeft = Math.max(0, this.doubleProfitLeft - dt);
      if (this.flashSaleLeft > 0) this.flashSaleLeft = Math.max(0, this.flashSaleLeft - dt);
      const flashActive = this.flashSaleLeft > 0;
      if (this._flashSaleWasActive && !flashActive) {
        this._flashSaleWasActive = false;
        this.refreshBuyMenuIfOpen();
      } else if (flashActive) {
        this._flashSaleWasActive = true;
      }
    }
    this.ui.setBoost(this.doubleProfitLeft > 0 ? this.doubleProfitLeft : 0);
  }

  updateWorldVisuals(dt) {
    animateLot(this.lot, dt);
    for (const listing of this.listings) {
      if (listing.mesh) animateCarVisuals(listing.mesh, dt, !!listing.arriving);
    }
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
    const defaults = DEFAULT_STATE();
    this.state = {
      ...defaults,
      ...data,
      stats: { ...defaults.stats, ...(data.stats || {}) }
    };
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

    if (this.playing && !this.paused) {
      this.updatePlayer(dt);
      this.updateArrivals(dt);
      this.updateInteraction(dt);
      this.buyers.update(dt);
      this.updateEvents(dt);
      this.updateBoostHud(dt);
      this.buyers.setPatienceBonus((this.state.cafeLevel || 0) >= 1 ? 8 : 0);
    } else if (!this.playing) {
      // idle ambience on start screen
      animateLot(this.lot, dt);
    }

    this.updateWorldVisuals(dt);
    this.updateParticles(dt);
    this.updateCamera(dt);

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
