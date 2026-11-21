import * as THREE from 'three';
import {
  CONTAINER_TIERS,
  RARITIES,
  createItemMesh,
  rollLoot,
  disposeObject3D,
  ITEM_DEFS,
} from './items.js';
import {
  openContainerDoors,
  closeContainerDoors,
  createShakeController,
  spawnParticleBurst,
  updateParticles,
  flashLight,
  spinPodium,
  scalePopIn,
  clearAllAnimations,
  createFloatingTextLayer,
} from './animations.js';
import { createUI } from './ui.js';
import { PlatformSDK } from './platform.js';
import {
  XP,
  xpToNext,
  levelRewardMoney,
  getQuest,
  pickRandomEvent,
  themeForLevel,
} from './meta.js';

const SAVE_KEY = 'game_v1';
const SAVE_ECONOMY_VERSION = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Balanced for first upgrades in ~30–40s of active play */
const ECONOMY = {
  startMoney: 320,
  luckBaseCost: 160,
  luckScale: 1.42,
  capacityBaseCost: 140,
  capacityScale: 1.48,
  startCapacity: 8,
  wheelCost: 150,
  freeWheelCd: 30,
  offlineCapHours: 4,
  dailyBase: 180,
};

function defaultState() {
  return {
    money: ECONOMY.startMoney,
    luck: 0,
    capacity: ECONOMY.startCapacity,
    inventory: [],
    shelved: [],
    doubleSell: false,
    incomeBoostUntil: 0,
    freeWheelAt: 0,
    lastSeen: Date.now(),
    lastDaily: 0,
    totalOpened: 0,
    pendingLoot: null,
    pendingWheel: null,
    pendingOffline: 0,
    offlineAccruedThrough: Date.now(),
    economyVersion: SAVE_ECONOMY_VERSION,
    // Meta progression (backward-compatible extras)
    level: 1,
    xp: 0,
    questIndex: 0,
    questProgress: 0,
    questReady: false,
    totalEarned: 0,
    totalSold: 0,
    upgradesBought: 0,
    raresFound: 0,
    epicsFound: 0,
    wheelsSpun: 0,
    graphicsQuality: 'high',
    tempLuckUntil: 0,
    tempLuckBonus: 0,
    hangarThemeId: 'dock',
  };
}

class Game {
  constructor() {
    this.state = defaultState();
    this.selectedTier = 'rusty';
    this.busy = false;
    this.pendingLoot = null;
    this.ui = null;
    this.raf = 0;
    this.timers = new Set();
    this.clock = new THREE.Clock();
    this.shake = createShakeController();
    this.shelvedMeshes = new Map();
    this.podiumItem = null;
    this.containerRig = null;
    this.disposed = false;
    this.camBase = new THREE.Vector3(0, 3.85, 8.6);
    this.floatLayer = null;
    this.incomeAcc = 0;
    this.playing = false;
    this.paused = false;
    this.menuOrbit = true;
    this.eventTimer = 45 + Math.random() * 15;
    this.activeEvent = null;
    this.eventTimeLeft = 0;
    this.skyCrate = null;
    this.fxGroup = new THREE.Group();
    this.hangarProps = [];
  }

  async init() {
    await PlatformSDK.init();
    this.load();
    this.setupRenderer();
    this.applyGraphicsQuality(this.state.graphicsQuality || 'high');
    this.setupScene();
    this.buildHangar();
    this.applyHangarTheme(themeForLevel(this.state.level || 1), false);
    this.buildContainer(this.selectedTier);
    this.rebuildShelves();
    this.bindCanvasGuards();
    this.scene.add(this.fxGroup);
    this.floatLayer = createFloatingTextLayer(document.getElementById('app'));
    this.ui = createUI(this);
    this.loop();
    this.ui.showStartMenu();
    this.ui.refresh();
    this.ui.setStatus(`База: ${ITEM_DEFS.length} предметов · ${CONTAINER_TIERS.length} контейнеров`);
    window.addEventListener('beforeunload', this._onUnload);
    document.addEventListener('visibilitychange', this._onVisibility);
  }

  /** Snapshot remaining wall-clock buffs so pause/menu idle does not burn them. */
  freezeTimedBuffs() {
    if (this._buffsFrozen) return;
    this._pauseBoostRemain = Math.max(0, (this.state.incomeBoostUntil || 0) - Date.now());
    this._pauseLuckRemain = Math.max(0, (this.state.tempLuckUntil || 0) - Date.now());
    this._buffsFrozen = true;
  }

  thawTimedBuffs() {
    if (!this._buffsFrozen) return;
    this.state.incomeBoostUntil =
      this._pauseBoostRemain > 0 ? Date.now() + this._pauseBoostRemain : 0;
    this.state.tempLuckUntil =
      this._pauseLuckRemain > 0 ? Date.now() + this._pauseLuckRemain : 0;
    this._pauseBoostRemain = 0;
    this._pauseLuckRemain = 0;
    this._buffsFrozen = false;
    this.save({ touchLastSeen: false });
  }

  startPlaying() {
    this.playing = true;
    this.paused = false;
    this.menuOrbit = false;
    this.camera.position.copy(this.camBase);
    this.thawTimedBuffs();
    // Menu idle must not count as offline absence
    if (this._resumeFromMenu) {
      this._resumeFromMenu = false;
      const now = Date.now();
      this.state.lastSeen = now;
      this.state.offlineAccruedThrough = now;
      this.save({ touchLastSeen: false });
    } else {
      this.handleRetentionPopups();
    }
    this.restorePendingTransactions();
    PlatformSDK.gameplayStart();
    this.ui.hideStartMenu();
    this.ui.showGameHud();
    this.ui.refresh();
    this.ui.maybeShowOnboarding();
  }

  setPaused(v) {
    const next = !!v;
    if (next && !this.paused) {
      this.freezeTimedBuffs();
    } else if (!next && this.paused) {
      this.thawTimedBuffs();
    }
    this.paused = next;
    if (this.paused) {
      PlatformSDK.gameplayStop();
      this.ui.showPause();
    } else {
      PlatformSDK.gameplayStart();
      this.ui.hidePause();
    }
  }

  returnToMenu() {
    // Keep frozen remain across pause → menu; capture if leaving mid-buff unpaused
    this.freezeTimedBuffs();
    this.playing = false;
    this.paused = false;
    this.menuOrbit = true;
    this._resumeFromMenu = true;
    const now = Date.now();
    this.state.lastSeen = now;
    this.state.offlineAccruedThrough = now;
    this.save({ touchLastSeen: false });
    PlatformSDK.gameplayStop();
    this.ui.hidePause();
    this.ui.hideGameHud();
    this.ui.showStartMenu();
  }

  applyGraphicsQuality(q) {
    this.state.graphicsQuality = q === 'low' ? 'low' : 'high';
    const high = this.state.graphicsQuality === 'high';
    if (this.renderer) {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1));
      this.renderer.shadowMap.enabled = high;
    }
    if (this.sun) this.sun.castShadow = high;
    this.save({ touchLastSeen: false });
    this.ui?.syncQualityButtons?.(this.state.graphicsQuality);
  }

  _onUnload = () => {
    this.state.lastSeen = Date.now();
    this.save({ touchLastSeen: false });
  };

  _onVisibility = () => {
    if (document.hidden) {
      this.state.lastSeen = Date.now();
      this.save({ touchLastSeen: false });
      PlatformSDK.gameplayStop();
    } else {
      if (this.playing && !this.paused) PlatformSDK.gameplayStart();
      if (this.playing) this.applyHiddenCatchUp();
    }
  };

  /**
   * Accrue only time after offlineAccruedThrough. Migration in load() ensures
   * that cursor is never a frozen pre-pending lastSeen.
   */
  accrueAwayTime({ forceModal = false } = {}) {
    const now = Date.now();
    const already = Number(this.state.pendingOffline) || 0;
    const cursor = Number(this.state.offlineAccruedThrough) || Number(this.state.lastSeen) || now;
    const elapsed = Math.max(0, (now - cursor) / 1000);
    const ips = this.incomePerSec;
    const capSec = ECONOMY.offlineCapHours * 3600;

    this.state.lastSeen = now;
    this.state.offlineAccruedThrough = now;

    if (elapsed <= 2 || ips <= 0) {
      this.save({ touchLastSeen: false });
      return { elapsed, gained: 0, total: already, instant: false };
    }

    const cap = Math.floor(ips * capSec * 0.65);
    const gained = Math.min(
      Math.max(0, cap - already),
      Math.floor(ips * elapsed * 0.65)
    );

    if (gained <= 0) {
      this.save({ touchLastSeen: false });
      return { elapsed, gained: 0, total: already, instant: false };
    }

    if (!forceModal && already === 0 && elapsed <= 45) {
      this.addMoney(gained, 'catchup');
      return { elapsed, gained, total: 0, instant: true };
    }

    this.state.pendingOffline = already + gained;
    this.save({ touchLastSeen: false });
    return {
      elapsed,
      gained,
      total: this.state.pendingOffline,
      instant: false,
    };
  }

  applyHiddenCatchUp() {
    const result = this.accrueAwayTime();
    if (result.total > 0) this.ui?.showOffline?.(result.total);
  }

  bindCanvasGuards() {
    const canvas = this.renderer.domElement;
    const block = (e) => e.preventDefault();
    canvas.addEventListener('contextmenu', block);
    canvas.addEventListener('selectstart', block);
    this._canvasBlock = { canvas, block };
    document.body.classList.add('no-select');
  }

  setupRenderer() {
    const canvas = document.getElementById('game-canvas');
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
        failIfMajorPerformanceCaveat: false,
      });
    } catch (err) {
      throw new Error(
        `WebGL недоступен в этом браузере/среде. Откройте игру в Chrome/Edge с аппаратным ускорением. (${err.message})`
      );
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;

    this.camera = new THREE.PerspectiveCamera(
      40,
      window.innerWidth / window.innerHeight,
      0.1,
      120
    );
    this.camera.position.copy(this.camBase);
    this.camera.lookAt(0, 1.35, 0);

    this._onResize = () => {
      if (!this.renderer) return;
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };
    window.addEventListener('resize', this._onResize);
  }

  setupScene() {
    this.scene = new THREE.Scene();
    const sky = new THREE.Color('#3a5164');
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog('#3a5164', 22, 55);

    const hemi = new THREE.HemisphereLight(0xf4f8ff, 0x5a4838, 1.55);
    this.scene.add(hemi);

    const ambient = new THREE.AmbientLight(0xc8d4e0, 0.55);
    this.scene.add(ambient);

    const sun = new THREE.DirectionalLight(0xfff2dc, 2.05);
    sun.position.set(6, 14, 8);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 45;
    sun.shadow.camera.left = -18;
    sun.shadow.camera.right = 18;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.PointLight(0x7ef0df, 1.15, 36);
    fill.position.set(-4.5, 4.5, 4.5);
    this.scene.add(fill);

    const rim = new THREE.PointLight(0xffb86a, 0.7, 28);
    rim.position.set(5.5, 3.2, -1.5);
    this.scene.add(rim);

    const keyFront = new THREE.SpotLight(0xffffff, 1.1, 28, Math.PI / 5, 0.45, 1);
    keyFront.position.set(0, 7.5, 8);
    keyFront.target.position.set(0, 1.2, -1);
    this.scene.add(keyFront);
    this.scene.add(keyFront.target);

    this.flash = new THREE.PointLight(0xffffff, 0, 18);
    this.flash.position.set(0, 2.5, 2);
    this.scene.add(this.flash);

    this.podium = new THREE.Group();
    this.podium.position.set(0, 0, 2.15);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.2, 0.22, 32),
      new THREE.MeshStandardMaterial({ color: '#3a4654', metalness: 0.55, roughness: 0.38 })
    );
    base.receiveShadow = true;
    base.castShadow = true;
    this.podium.add(base);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.045, 10, 48),
      new THREE.MeshStandardMaterial({
        color: '#3dd6c3',
        emissive: '#3dd6c3',
        emissiveIntensity: 0.55,
        metalness: 0.65,
        roughness: 0.28,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.13;
    this.podium.add(ring);
    const glow = new THREE.PointLight(0x3dd6c3, 0.55, 6);
    glow.position.set(0, 0.6, 0);
    this.podium.add(glow);
    this.scene.add(this.podium);
  }

  buildHangar() {
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#4a5a6a',
      roughness: 0.72,
      metalness: 0.22,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    // Concrete bay plate under container
    const bay = new THREE.Mesh(
      new THREE.CircleGeometry(4.2, 48),
      new THREE.MeshStandardMaterial({
        color: '#556677',
        roughness: 0.55,
        metalness: 0.35,
      })
    );
    bay.rotation.x = -Math.PI / 2;
    bay.position.y = 0.012;
    bay.receiveShadow = true;
    this.scene.add(bay);

    this.hangarMats = { floor: floorMat, wall: null, accent: [] };

    // Floor stripes
    for (let i = -4; i <= 4; i += 1) {
      const stripeMat = new THREE.MeshStandardMaterial({
        color: i === 0 ? '#f0a54a' : '#3dd6c3',
        emissive: i === 0 ? '#f0a54a' : '#3dd6c3',
        emissiveIntensity: 0.28,
        roughness: 0.45,
      });
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 18), stripeMat);
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(i * 2.2, 0.018, 0);
      this.scene.add(stripe);
      this.hangarMats.accent.push(stripeMat);
    }

    const wallMat = new THREE.MeshStandardMaterial({
      color: '#4a5c6c',
      roughness: 0.78,
      metalness: 0.12,
    });
    this.hangarMats.wall = wallMat;
    const back = new THREE.Mesh(new THREE.BoxGeometry(30, 10, 0.4), wallMat);
    back.position.set(0, 5, -10);
    back.receiveShadow = true;
    this.scene.add(back);

    // Wall panels / rivets for detail
    for (let x = -10; x <= 10; x += 4) {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 2.4, 0.08),
        new THREE.MeshStandardMaterial({ color: '#5a6c7c', metalness: 0.4, roughness: 0.48 })
      );
      panel.position.set(x, 3.2, -9.7);
      this.scene.add(panel);
      // Rivet row
      for (let r = -1; r <= 1; r += 1) {
        const rivet = new THREE.Mesh(
          new THREE.SphereGeometry(0.05, 8, 8),
          new THREE.MeshStandardMaterial({ color: '#c5d0d8', metalness: 0.8, roughness: 0.3 })
        );
        rivet.position.set(x + r * 1.1, 4.2, -9.64);
        this.scene.add(rivet);
      }
    }
    // Stacked background crates with banding
    for (let i = 0; i < 6; i += 1) {
      const crateGroup = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 1.1, 1.4),
        new THREE.MeshStandardMaterial({
          color: i % 2 ? '#8a5a32' : '#5a6874',
          roughness: 0.62,
          metalness: 0.28,
        })
      );
      body.castShadow = true;
      body.receiveShadow = true;
      crateGroup.add(body);
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 0.08, 1.45),
        new THREE.MeshStandardMaterial({ color: '#c9a227', metalness: 0.7, roughness: 0.35 })
      );
      band.position.y = 0.15;
      crateGroup.add(band);
      crateGroup.position.set(-9 + (i % 3) * 1.6, 0.55 + Math.floor(i / 3) * 1.15, -7.5);
      crateGroup.userData.bob = Math.random() * Math.PI * 2;
      this.scene.add(crateGroup);
      this.hangarProps.push(crateGroup);
      const shadow = new THREE.Mesh(
        new THREE.CircleGeometry(0.9, 16),
        new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.32 })
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(crateGroup.position.x, 0.02, crateGroup.position.z);
      this.scene.add(shadow);
    }
    // Rotating radar dish / fan detail
    const fan = new THREE.Group();
    const hub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.2, 10),
      new THREE.MeshStandardMaterial({ color: '#8899aa', metalness: 0.7 })
    );
    fan.add(hub);
    for (let b = 0; b < 3; b += 1) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.08, 0.25),
        new THREE.MeshStandardMaterial({ color: '#556677', metalness: 0.5 })
      );
      blade.position.x = 0.5;
      const pivot = new THREE.Group();
      pivot.rotation.y = (b / 3) * Math.PI * 2;
      pivot.add(blade);
      fan.add(pivot);
    }
    fan.position.set(9, 6.5, -6);
    fan.userData.spin = true;
    this.scene.add(fan);
    this.hangarProps.push(fan);
    // Soft hanging cable sparks (emissive dots)
    for (let i = 0; i < 8; i += 1) {
      const spark = new THREE.Mesh(
        new THREE.SphereGeometry(0.05, 8, 8),
        new THREE.MeshStandardMaterial({
          color: '#f0a54a',
          emissive: '#f0a54a',
          emissiveIntensity: 0.8,
        })
      );
      spark.position.set(-6 + i * 1.5, 7.2 + Math.sin(i) * 0.3, -3);
      spark.userData.spark = true;
      spark.userData.phase = i;
      this.scene.add(spark);
      this.hangarProps.push(spark);
    }

    [-1, 1].forEach((side) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 10, 24), wallMat);
      wall.position.set(side * 12, 5, -1);
      wall.receiveShadow = true;
      this.scene.add(wall);
    });

    // Ceiling beams
    for (let i = 0; i < 5; i += 1) {
      const beam = new THREE.Mesh(
        new THREE.BoxGeometry(24, 0.35, 0.35),
        new THREE.MeshStandardMaterial({ color: '#3a4550', metalness: 0.6, roughness: 0.4 })
      );
      beam.position.set(0, 8.5, -8 + i * 3);
      beam.castShadow = true;
      this.scene.add(beam);

      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.15, 0.4),
        new THREE.MeshStandardMaterial({
          color: '#fff0c8',
          emissive: '#ffd89a',
          emissiveIntensity: 0.8,
        })
      );
      lamp.position.set(0, 8.2, -8 + i * 3);
      this.scene.add(lamp);
      const lampLight = new THREE.PointLight(0xffe8b8, 1.05, 16);
      lampLight.position.set(0, 7.4, -8 + i * 3);
      this.scene.add(lampLight);
    }

    // Side shelf racks
    this.shelfAnchor = new THREE.Group();
    this.shelfAnchor.position.set(-7.5, 0, -1);
    this.scene.add(this.shelfAnchor);
    const rack = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 4.5, 8),
      new THREE.MeshStandardMaterial({ color: '#6a7884', metalness: 0.72, roughness: 0.35 })
    );
    rack.position.set(0, 2.25, 0);
    this.shelfAnchor.add(rack);
    for (let row = 0; row < 3; row += 1) {
      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 0.1, 8),
        new THREE.MeshStandardMaterial({ color: '#7a5840', roughness: 0.72, metalness: 0.15 })
      );
      plank.position.set(0.7, 0.8 + row * 1.35, 0);
      plank.receiveShadow = true;
      this.shelfAnchor.add(plank);
    }

    this.shelfAnchorR = this.shelfAnchor.clone();
    this.shelfAnchorR.position.set(7.5, 0, -1);
    this.shelfAnchorR.scale.x = -1;
    this.scene.add(this.shelfAnchorR);
  }

  buildContainer(tierId) {
    if (this.containerRig) {
      this.scene.remove(this.containerRig);
      disposeObject3D(this.containerRig);
      this.containerRig = null;
    }
    const tier = CONTAINER_TIERS.find((t) => t.id === tierId) || CONTAINER_TIERS[0];
    const rig = new THREE.Group();
    rig.position.set(0, 0, -1.2);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: tier.color,
      metalness: 0.72,
      roughness: 0.32,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: tier.accent,
      metalness: 0.82,
      roughness: 0.26,
      emissive: tier.id === 'cyber' || tier.id === 'golden' || tier.id === 'arctic' ? tier.accent : '#111111',
      emissiveIntensity: tier.id === 'cyber' ? 0.45 : tier.id === 'golden' ? 0.2 : tier.id === 'arctic' ? 0.18 : 0.04,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: tier.accent,
      metalness: 0.78,
      roughness: 0.3,
    });

    // Hollow-looking shipping container: back + sides + top + bottom, open front
    const shell = new THREE.Group();
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 0.18), bodyMat);
    backWall.position.set(0, 1.2, -1.1);
    backWall.castShadow = true;
    shell.add(backWall);
    [-1, 1].forEach((s) => {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.4, 2.4), bodyMat);
      side.position.set(s * 1.52, 1.2, 0);
      side.castShadow = true;
      side.receiveShadow = true;
      shell.add(side);
      // corrugated ribs
      for (let i = 0; i < 5; i += 1) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.05, 2.2, 0.08), ribMat);
        rib.position.set(s * 1.62, 1.2, -0.9 + i * 0.45);
        shell.add(rib);
      }
    });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.4), bodyMat);
    roof.position.set(0, 2.42, 0);
    roof.castShadow = true;
    shell.add(roof);
    const floorBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.4), bodyMat);
    floorBox.position.set(0, 0.07, 0);
    floorBox.receiveShadow = true;
    shell.add(floorBox);
    rig.add(shell);

    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.1, 2.55), accentMat);
    trim.position.y = 0.02;
    rig.add(trim);
    const trimTop = trim.clone();
    trimTop.position.y = 2.48;
    rig.add(trimTop);

    const leftDoor = new THREE.Group();
    leftDoor.position.set(-0.02, 1.2, 1.21);
    const ld = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.25, 0.12), bodyMat);
    ld.position.x = -0.78;
    ld.castShadow = true;
    leftDoor.add(ld);
    const lBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.06), accentMat);
    lBar.position.set(-0.2, 0, 0.08);
    leftDoor.add(lBar);
    const lh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.2), accentMat);
    lh.position.set(-0.35, 0, 0.12);
    leftDoor.add(lh);

    const rightDoor = new THREE.Group();
    rightDoor.position.set(0.02, 1.2, 1.21);
    const rd = new THREE.Mesh(new THREE.BoxGeometry(1.55, 2.25, 0.12), bodyMat);
    rd.position.x = 0.78;
    rd.castShadow = true;
    rightDoor.add(rd);
    const rBar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.1, 0.06), accentMat);
    rBar.position.set(0.2, 0, 0.08);
    rightDoor.add(rBar);
    const rh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.4, 0.2), accentMat);
    rh.position.set(0.35, 0, 0.12);
    rightDoor.add(rh);

    // Corner marker lights / "headlights"
    [-1, 1].forEach((s) => {
      const lightBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.12, 0.1),
        new THREE.MeshStandardMaterial({
          color: '#fff6d0',
          emissive: '#ffd27a',
          emissiveIntensity: 0.85,
          metalness: 0.2,
        })
      );
      lightBox.position.set(s * 1.35, 2.15, 1.15);
      rig.add(lightBox);
      const glow = new THREE.PointLight(0xffe0a0, 0.25, 4);
      glow.position.copy(lightBox.position);
      rig.add(glow);
    });

    // Vent / exhaust stacks with soft smoke puffs (emissive spheres animated in loop)
    [-0.6, 0.6].forEach((x, i) => {
      const vent = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 0.35, 8),
        new THREE.MeshStandardMaterial({ color: '#334044', metalness: 0.6, roughness: 0.4 })
      );
      vent.position.set(x, 2.6, -0.6);
      rig.add(vent);
      const smoke = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 8),
        new THREE.MeshStandardMaterial({
          color: '#8899aa',
          transparent: true,
          opacity: 0.35,
          depthWrite: false,
        })
      );
      smoke.position.set(x, 2.95, -0.6);
      smoke.userData.smoke = true;
      smoke.userData.phase = i * 1.7;
      smoke.userData.baseY = 2.95;
      rig.add(smoke);
    });

    // Soft oval ground shadow under container
    const groundShadow = new THREE.Mesh(
      new THREE.CircleGeometry(2.2, 24),
      new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.35, depthWrite: false })
    );
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.scale.set(1.4, 1, 1);
    groundShadow.position.y = 0.02;
    rig.add(groundShadow);

    // Side skirts / body kit
    [-1, 1].forEach((s) => {
      const skirt = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.22, 2.2),
        accentMat
      );
      skirt.position.set(s * 1.58, 0.28, 0);
      rig.add(skirt);
    });

    // ISO corner castings
    [[-1, -1], [-1, 1], [1, -1], [1, 1]].forEach(([sx, sz]) => {
      const corner = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.18, 0.18),
        new THREE.MeshStandardMaterial({ color: '#c8d0d6', metalness: 0.85, roughness: 0.25 })
      );
      corner.position.set(sx * 1.55, 0.12, sz * 1.15);
      rig.add(corner);
      const cornerTop = corner.clone();
      cornerTop.position.y = 2.38;
      rig.add(cornerTop);
    });

    // Front warning stripe
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(3.0, 0.12, 0.04),
      new THREE.MeshStandardMaterial({
        color: '#f0a54a',
        emissive: '#f0a54a',
        emissiveIntensity: 0.2,
      })
    );
    stripe.position.set(0, 0.45, 1.28);
    rig.add(stripe);

    rig.add(leftDoor, rightDoor);
    rig.userData = { leftDoor, rightDoor, tierId: tier.id };
    this.containerRig = rig;
    this.scene.add(rig);
    scalePopIn(rig, 480);
  }

  selectTier(tierId) {
    this.selectedTier = tierId;
    if (!this.busy) this.buildContainer(tierId);
  }

  get incomePerSec() {
    const shelved = this._state?.shelved || [];
    let sum = shelved.reduce((a, it) => a + (it.income || 0), 0);
    const boosted = this._buffsFrozen
      ? (this._pauseBoostRemain || 0) > 0
      : Date.now() < (this._state?.incomeBoostUntil || 0);
    if (boosted) sum *= 2;
    return sum;
  }

  get effectiveLuck() {
    let luck = this.state.luck || 0;
    const lucky = this._buffsFrozen
      ? (this._pauseLuckRemain || 0) > 0
      : Date.now() < (this.state.tempLuckUntil || 0);
    if (lucky) {
      luck += this.state.tempLuckBonus || 0;
    }
    return luck;
  }

  addXp(amount) {
    if (!amount) return;
    this.state.xp = (this.state.xp || 0) + amount;
    let leveled = false;
    let guard = 0;
    while (this.state.xp >= xpToNext(this.state.level) && guard < 20) {
      this.state.xp -= xpToNext(this.state.level);
      this.state.level += 1;
      leveled = true;
      const reward = levelRewardMoney(this.state.level);
      this.state.money += reward;
      this.state.totalEarned = (this.state.totalEarned || 0) + reward;
      spawnParticleBurst(this.scene, new THREE.Vector3(0, 2.2, 1.5), '#fbbf24', 72);
      spawnParticleBurst(this.scene, new THREE.Vector3(0, 2.5, 2), '#3dd6c3', 48);
      this.shake.bump(0.2, 10);
      this.ui?.audio?.win?.();
      this.ui?.showLevelUp?.(this.state.level, reward);
      this.applyHangarTheme(themeForLevel(this.state.level), true);
      guard += 1;
    }
    this.questCheck('level');
    this.save();
    this.ui?.refresh?.();
    return leveled;
  }

  trackEarn(amount) {
    if (amount <= 0) return;
    this.state.totalEarned = (this.state.totalEarned || 0) + amount;
    this.questCheck('earn');
  }

  questCheck(type, payload = {}) {
    const q = getQuest(this.state.questIndex || 0);
    if (!q || this.state.questReady) return;
    const prev = this.state.questProgress || 0;
    let progress = prev;
    const rarityOrder = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
    const sellCount = Math.max(1, Number(payload.count) || 1);

    switch (q.type) {
      case 'open':
        if (type === 'open') progress += 1;
        break;
      case 'sell':
        if (type === 'sell') progress += sellCount;
        break;
      case 'shelf':
        if (type === 'shelf' || type === 'open') {
          progress = this.state.shelved.length;
        }
        break;
      case 'upgrade':
        if (type === 'upgrade') progress = this.state.upgradesBought || 0;
        break;
      case 'wheel':
        if (type === 'wheel') progress += 1;
        break;
      case 'earn':
        progress = Math.min(q.target, this.state.totalEarned || 0);
        break;
      case 'income':
        if (type !== 'income') break;
        progress = this.incomePerSec >= q.target ? q.target : Math.floor(this.incomePerSec * 10) / 10;
        break;
      case 'rare':
        if (type === 'loot' && rarityOrder.indexOf(payload.rarity) >= rarityOrder.indexOf('rare')) {
          progress = 1;
        }
        break;
      case 'epic':
        if (type === 'loot' && rarityOrder.indexOf(payload.rarity) >= rarityOrder.indexOf('epic')) {
          progress = 1;
        }
        break;
      case 'level':
        progress = this.state.level || 1;
        break;
      default:
        break;
    }

    if (progress === prev) return;

    this.state.questProgress = progress;
    if (progress >= q.target) {
      this.state.questProgress = q.target;
      this.state.questReady = true;
      this.ui?.audio?.upgrade?.();
    }
    this.ui?.refreshQuest?.();
    this.save({ touchLastSeen: false });
  }

  claimQuest(mult = 1) {
    const q = getQuest(this.state.questIndex || 0);
    if (!q || !this.state.questReady) return null;
    const reward = Math.round(q.reward * mult);
    this.state.money += reward;
    this.trackEarn(reward);
    this.addXp(q.xp || XP.quest);
    this.state.questIndex = (this.state.questIndex || 0) + 1;
    this.state.questProgress = 0;
    this.state.questReady = false;
    // Seed progress for cumulative quests
    this.questCheck('earn');
    this.questCheck('shelf');
    this.questCheck('upgrade');
    this.questCheck('level');
    this.questCheck('income');
    this.save();
    this.ui?.refresh?.();
    return { quest: q, reward };
  }

  tickEvents(dt) {
    if (!this.playing || this.paused) return;
    if (this.eventTimeLeft > 0) {
      this.eventTimeLeft -= dt;
      if (this.activeEvent?.id === 'sky_crate' && this.skyCrate) {
        this.skyCrate.position.y -= dt * 2.2;
        this.skyCrate.rotation.y += dt * 2;
        if (this.skyCrate.position.y <= 1.2) {
          this.collectSkyCrate();
        }
      }
      if (this.eventTimeLeft <= 0) {
        this.endEvent();
      }
    } else {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this.triggerRandomEvent();
        this.eventTimer = 45 + Math.random() * 15;
      }
    }
  }

  triggerRandomEvent() {
    const ev = pickRandomEvent();
    this.activeEvent = ev;
    this.eventTimeLeft = ev.duration || 8;
    this.ui?.showEventBanner?.(ev.banner);
    this.ui?.audio?.eventFanfare?.();
    this.addXp(XP.event);

    if (ev.id === 'gold_rush') {
      this.state.incomeBoostUntil = Date.now() + 20000;
      this.save({ touchLastSeen: false });
    } else if (ev.id === 'sky_crate') {
      this.spawnSkyCrate();
    } else if (ev.id === 'vip_buyer') {
      this.state.doubleSell = true;
      this.save({ touchLastSeen: false });
    } else if (ev.id === 'lucky_spark') {
      this.state.tempLuckBonus = 2;
      this.state.tempLuckUntil = Date.now() + 30000;
      this.save({ touchLastSeen: false });
    }
    this.shake.bump(0.12, 12);
  }

  spawnSkyCrate() {
    if (this.skyCrate) {
      this.fxGroup.remove(this.skyCrate);
      disposeObject3D(this.skyCrate);
    }
    const g = new THREE.Group();
    const boxMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.55, 0.7),
      new THREE.MeshStandardMaterial({
        color: '#c9a227',
        metalness: 0.7,
        roughness: 0.35,
        emissive: '#f0a54a',
        emissiveIntensity: 0.25,
      })
    );
    boxMesh.castShadow = true;
    g.add(boxMesh);
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.1, 0.12),
      new THREE.MeshStandardMaterial({ color: '#e85d5d', metalness: 0.4 })
    );
    ribbon.position.y = 0.05;
    g.add(ribbon);
    g.position.set((Math.random() - 0.5) * 4, 7.5, 1 + Math.random());
    this.fxGroup.add(g);
    this.skyCrate = g;
  }

  collectSkyCrate() {
    const payout = 80 + Math.floor(Math.random() * 180) + this.state.level * 15;
    this.addMoney(payout, 'sky_crate');
    this.ui?.audio?.coin?.();
    this.ui?.toast?.(`Золотой ящик: +$${payout}`);
    spawnParticleBurst(this.scene, this.skyCrate.position.clone(), '#fbbf24', 40);
    if (this.skyCrate) {
      this.fxGroup.remove(this.skyCrate);
      disposeObject3D(this.skyCrate);
      this.skyCrate = null;
    }
    this.endEvent();
  }

  endEvent() {
    this.activeEvent = null;
    this.eventTimeLeft = 0;
    this.ui?.hideEventBanner?.();
    if (this.skyCrate) {
      this.fxGroup.remove(this.skyCrate);
      disposeObject3D(this.skyCrate);
      this.skyCrate = null;
    }
  }

  applyHangarTheme(theme, announce = false) {
    if (!theme) return;
    this.state.hangarThemeId = theme.id;
    if (this.scene?.background) this.scene.background.set(theme.sky);
    if (this.scene?.fog) this.scene.fog.color.set(theme.sky);
    this.hangarMats?.floor && this.hangarMats.floor.color.set(theme.floor);
    this.hangarMats?.wall && this.hangarMats.wall.color.set(theme.wall);
    this.hangarMats?.accent && this.hangarMats.accent.forEach((m) => {
      m.color.set(theme.accent);
      if (m.emissive) m.emissive.set(theme.accent);
    });
    if (announce) {
      this.ui?.toast?.(`Локация: ${theme.name}`);
      this.ui?.setHangarLabel?.(theme.name);
    } else {
      this.ui?.setHangarLabel?.(theme.name);
    }
  }

  get state() {
    return this._state;
  }

  set state(v) {
    this._state = v;
    Object.defineProperty(this._state, 'incomePerSec', {
      get: () => this.incomePerSec,
      enumerable: true,
      configurable: true,
    });
  }

  luckCost() {
    return Math.round(ECONOMY.luckBaseCost * ECONOMY.luckScale ** this.state.luck);
  }

  capacityCost() {
    const steps = Math.max(0, (this.state.capacity - ECONOMY.startCapacity) / 2);
    return Math.round(ECONOMY.capacityBaseCost * ECONOMY.capacityScale ** steps);
  }

  freeWheelReady() {
    return Date.now() >= (this.state.freeWheelAt || 0);
  }

  freeWheelSeconds() {
    return Math.max(0, Math.ceil(((this.state.freeWheelAt || 0) - Date.now()) / 1000));
  }

  consumeFreeWheel() {
    this.state.freeWheelAt = Date.now() + ECONOMY.freeWheelCd * 1000;
    this.save();
  }

  spend(amount) {
    if (this.state.money < amount) return false;
    this.state.money -= amount;
    this.save();
    return true;
  }

  addMoney(amount, reason = '') {
    this.state.money += amount;
    if (amount > 0) this.trackEarn(amount);
    this.save();
    if (amount > 0 && this.floatLayer) {
      const x = window.innerWidth * 0.5 + (Math.random() * 40 - 20);
      const y = 120 + Math.random() * 40;
      this.floatLayer.spawn(`+$${Math.floor(amount)}`, x, y, 'float-money');
    }
    if (reason) this.ui?.setStatus?.(`+$${Math.floor(amount)} (${reason})`);
  }

  save({ touchLastSeen = true } = {}) {
    if (touchLastSeen) this.state.lastSeen = Date.now();
    PlatformSDK.save(SAVE_KEY, this.state);
  }

  load() {
    const raw = PlatformSDK.load(SAVE_KEY, null);
    if (!raw) {
      this.state = defaultState();
      return;
    }
    // Inspect RAW before merging defaults — otherwise missing economyVersion
    // would be filled with SAVE_ECONOMY_VERSION and skip migration.
    const needsEconomyMigration =
      raw.economyVersion == null || Number(raw.economyVersion) < SAVE_ECONOMY_VERSION;
    this.state = { ...defaultState(), ...raw };
    if (needsEconomyMigration) this.migrateEconomySave();
    else if (!this.state.offlineAccruedThrough) {
      this.state.offlineAccruedThrough = this.state.lastSeen || Date.now();
    }
  }

  /**
   * One-shot for legacy saves: pendingOffline is kept as-is, accrual cursor
   * jumps to now so a frozen lastSeen cannot double-pay the same absence.
   */
  migrateEconomySave() {
    const now = Date.now();
    if (Number(this.state.pendingOffline) > 0) {
      this.state.offlineAccruedThrough = now;
      this.state.lastSeen = now;
    } else {
      this.state.offlineAccruedThrough = this.state.lastSeen || now;
    }
    this.state.economyVersion = SAVE_ECONOMY_VERSION;
    this.save({ touchLastSeen: false });
  }

  resetSave() {
    this.clearShelvedMeshes();
    this.clearPodiumItem();
    this.pendingLoot = null;
    this.busy = false;
    PlatformSDK.clearAll();
    this.state = defaultState();
    this.selectedTier = 'rusty';
    this.buildContainer('rusty');
    this.save();
  }

  handleRetentionPopups() {
    const now = Date.now();
    const lastDaily = this.state.lastDaily || 0;
    const dailyDue = now - lastDaily > DAY_MS;
    const dailyAmount = ECONOMY.dailyBase + Math.min(220, this.state.totalOpened * 2);

    const result = this.accrueAwayTime({ forceModal: true });
    if (result.total > 0) {
      this.ui.showOffline(result.total);
      if (dailyDue) this._pendingDaily = dailyAmount;
    } else if (dailyDue) {
      this.ui.showDaily(dailyAmount);
    }
  }

  maybeShowPendingDaily() {
    if (this._pendingDaily) {
      const amount = this._pendingDaily;
      this._pendingDaily = 0;
      this.ui.showDaily(amount);
    }
  }

  claimOffline(mult = 1) {
    const base = Number(this.state.pendingOffline) || 0;
    const pay = Math.max(0, Math.floor(base * Math.max(1, mult)));
    const now = Date.now();
    this.state.pendingOffline = 0;
    this.state.lastSeen = now;
    this.state.offlineAccruedThrough = now;
    if (pay > 0) this.addMoney(pay, mult > 1 ? 'offline_x2' : 'offline');
    else this.save({ touchLastSeen: false });
    return pay;
  }

  claimDaily(amount) {
    this.addMoney(amount, 'daily');
    this.state.lastDaily = Date.now();
    this.save();
  }

  restorePendingTransactions() {
    if (this.state.pendingWheel) {
      // Apply before clearing so luck / non-saving slices still persist.
      this.ui?.applyWheelPrize?.(this.state.pendingWheel);
    }
    if (this.state.pendingLoot) {
      this.pendingLoot = this.state.pendingLoot;
      this.busy = true;
      this.showPodiumLoot(this.pendingLoot);
      this.ui.showReveal(this.pendingLoot);
    }
  }

  setPendingLoot(loot) {
    this.pendingLoot = loot;
    this.state.pendingLoot = loot;
  }

  clearPendingLoot() {
    this.pendingLoot = null;
    this.state.pendingLoot = null;
  }

  upgradeLuck() {
    const cost = this.luckCost();
    if (!this.spend(cost)) return false;
    this.state.luck += 1;
    this.state.upgradesBought = (this.state.upgradesBought || 0) + 1;
    this.addXp(XP.upgrade);
    this.questCheck('upgrade');
    this.save();
    spawnParticleBurst(this.scene, new THREE.Vector3(0, 2, 2), '#38bdf8', 28);
    this.shake.bump(0.08, 12);
    this.ui.refresh();
    return true;
  }

  upgradeCapacity() {
    const cost = this.capacityCost();
    if (!this.spend(cost)) return false;
    this.state.capacity += 2;
    this.state.upgradesBought = (this.state.upgradesBought || 0) + 1;
    this.addXp(XP.upgrade);
    this.questCheck('upgrade');
    this.save();
    spawnParticleBurst(this.scene, new THREE.Vector3(-7, 2, 0), '#f0a54a', 24);
    this.ui.refresh();
    return true;
  }

  boostIncome(seconds) {
    this.state.incomeBoostUntil = Date.now() + seconds * 1000;
    this.save();
  }

  grantRandomLoot(rarity) {
    const level = this.state.level || 1;
    const loot = rollLoot(this.effectiveLuck + 20, CONTAINER_TIERS[2], level);
    loot.rarity = rarity;
    const pool = ITEM_DEFS.filter((d) => (d.unlockLevel || 1) <= level);
    const defs = pool.length ? pool : ITEM_DEFS;
    const def = defs[Math.floor(Math.random() * defs.length)];
    loot.itemId = def.id;
    loot.name = def.name;
    // recalc value for forced rarity
    const rar = RARITIES[rarity];
    loot.value = Math.round(def.baseValue * rar.valueMul);
    loot.income = +(def.baseValue * 0.012 * rar.incomeMul).toFixed(2);
    this.state.inventory.push(loot);
    this.save();
    this.ui.refresh();
  }

  onLootRolled(loot) {
    const order = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];
    const idx = order.indexOf(loot.rarity);
    if (idx >= order.indexOf('rare')) this.state.raresFound = (this.state.raresFound || 0) + 1;
    if (idx >= order.indexOf('epic')) this.state.epicsFound = (this.state.epicsFound || 0) + 1;
    this.addXp(XP.openContainer);
    this.questCheck('open');
    this.questCheck('loot', { rarity: loot.rarity });
  }

  async buyAndOpen(tierId) {
    const tier = CONTAINER_TIERS.find((t) => t.id === tierId);
    if (!tier || this.busy) return false;
    if ((tier.unlockLevel || 1) > (this.state.level || 1)) {
      this.ui.toast(`Нужен уровень ${tier.unlockLevel}`);
      return false;
    }
    if (!this.spend(tier.price)) {
      this.ui.toast('Недостаточно средств');
      return false;
    }
    this.busy = true;
    const loot = rollLoot(this.effectiveLuck, tier, this.state.level || 1);
    this.setPendingLoot(loot);
    this.state.totalOpened += 1;
    this.onLootRolled(loot);
    this.save();
    this.ui.refresh();
    this.ui.audio.drumroll();
    if (this.selectedTier !== tierId) this.buildContainer(tierId);
    await this.wait(280);
    this.ui.audio.openWhoosh();
    const { leftDoor, rightDoor } = this.containerRig.userData;
    await openContainerDoors(leftDoor, rightDoor, 850);
    this.shake.bump(0.32, 9);
    const color = RARITIES[loot.rarity].color;
    spawnParticleBurst(this.scene, new THREE.Vector3(0, 1.5, 0.5), color, 56);
    flashLight(this.flash, color, 10, 600);
    this.showPodiumLoot(loot);
    this.ui.showReveal(loot);
    if (this.state.totalOpened % 5 === 0) {
      PlatformSDK.showInterstitial('between_opens');
    }
    return true;
  }

  async openForced(minRarity) {
    if (this.busy) return false;
    this.busy = true;
    const loot = rollLoot(this.effectiveLuck + 25, CONTAINER_TIERS[3] || CONTAINER_TIERS[2], this.state.level || 1);
    const order = Object.keys(RARITIES);
    if (order.indexOf(loot.rarity) < order.indexOf(minRarity)) loot.rarity = minRarity;
    const def = ITEM_DEFS.find((d) => d.id === loot.itemId);
    const rar = RARITIES[loot.rarity];
    loot.value = Math.round(def.baseValue * rar.valueMul);
    loot.income = +(def.baseValue * 0.012 * rar.incomeMul).toFixed(2);
    this.setPendingLoot(loot);
    this.state.totalOpened += 1;
    this.onLootRolled(loot);
    this.selectedTier = 'golden';
    this.save();
    this.buildContainer('golden');
    this.ui.refresh();
    this.ui.audio.drumroll();
    await this.wait(200);
    this.ui.audio.openWhoosh();
    const { leftDoor, rightDoor } = this.containerRig.userData;
    await openContainerDoors(leftDoor, rightDoor, 850);
    this.shake.bump(0.35, 9);
    spawnParticleBurst(this.scene, new THREE.Vector3(0, 1.5, 0.5), rar.color, 64);
    flashLight(this.flash, rar.color, 12, 700);
    this.showPodiumLoot(loot);
    this.ui.showReveal(loot);
    return true;
  }

  showPodiumLoot(loot) {
    this.clearPodiumItem();
    const mesh = createItemMesh(loot.itemId);
    mesh.position.set(0, 0.35, 0);
    mesh.scale.setScalar(0.85);
    this.podium.add(mesh);
    this.podiumItem = mesh;
    scalePopIn(mesh, 500, 0.05);
  }

  clearPodiumItem() {
    if (this.podiumItem) {
      this.podium.remove(this.podiumItem);
      disposeObject3D(this.podiumItem);
      this.podiumItem = null;
    }
  }

  async resolveReveal(action) {
    const loot = this.pendingLoot || this.state.pendingLoot;
    this.clearPendingLoot();
    this.ui.hideReveal();
    if (!loot) {
      this.busy = false;
      this.save();
      this.ui.refresh();
      return;
    }
    if (action === 'sell') {
      this.addMoney(loot.value, 'sell');
      this.state.totalSold = (this.state.totalSold || 0) + 1;
      this.addXp(XP.sellItem);
      this.questCheck('sell');
      this.ui.audio.coin();
      this.ui.toast(`Продано: ${loot.name} за $${loot.value}`);
      spawnParticleBurst(this.scene, new THREE.Vector3(0, 1.8, 2), '#f0a54a', 30);
    } else {
      this.state.inventory.push(loot);
      this.ui.toast(`${loot.name} в инвентаре`);
      if (this.state.shelved.length < this.state.capacity) {
        this.shelfItem(loot.uid);
      }
    }
    this.clearPodiumItem();
    const { leftDoor, rightDoor } = this.containerRig?.userData || {};
    if (leftDoor) await closeContainerDoors(leftDoor, rightDoor, 320);
    this.busy = false;
    this.save();
    this.ui.refresh();
  }

  shelfItem(uid) {
    const idx = this.state.inventory.findIndex((i) => i.uid === uid);
    if (idx < 0) return false;
    if (this.state.shelved.length >= this.state.capacity) {
      this.ui.toast('Склад заполнен — прокачай вместимость');
      this.ui.audio.error();
      return false;
    }
    const [item] = this.state.inventory.splice(idx, 1);
    this.state.shelved.push(item);
    this.placeShelvedMesh(item);
    this.addXp(XP.shelfItem);
    this.questCheck('shelf');
    this.questCheck('income');
    this.save();
    this.ui.refresh();
    this.ui.audio.click();
    return true;
  }

  placeShelvedMesh(item) {
    const count = this.shelvedMeshes.size;
    const side = count % 2 === 0 ? -1 : 1;
    const slot = Math.floor(count / 2);
    const row = slot % 3;
    const col = Math.floor(slot / 3);
    const mesh = createItemMesh(item.itemId);
    mesh.scale.setScalar(0.45);
    const x = side * (7.2 - col * 0.15);
    const y = 1.05 + row * 1.35;
    const z = -3 + (col % 5) * 1.4 + (side > 0 ? 0.3 : 0);
    mesh.position.set(x, y, z);
    mesh.userData.baseY = y;
    mesh.userData.bobPhase = count * 0.85;
    this.scene.add(mesh);
    scalePopIn(mesh, 380);
    this.shelvedMeshes.set(item.uid, mesh);
  }

  rebuildShelves() {
    this.clearShelvedMeshes();
    this.state.shelved.forEach((item) => this.placeShelvedMesh(item));
  }

  clearShelvedMeshes() {
    this.shelvedMeshes.forEach((mesh) => {
      this.scene.remove(mesh);
      disposeObject3D(mesh);
    });
    this.shelvedMeshes.clear();
  }

  sellItem(uid) {
    let item = null;
    let idx = this.state.inventory.findIndex((i) => i.uid === uid);
    if (idx >= 0) {
      item = this.state.inventory.splice(idx, 1)[0];
    } else {
      idx = this.state.shelved.findIndex((i) => i.uid === uid);
      if (idx >= 0) {
        item = this.state.shelved.splice(idx, 1)[0];
        this.rebuildShelves();
      }
    }
    if (!item) return 0;
    this.addMoney(item.value, 'sell');
    this.state.totalSold = (this.state.totalSold || 0) + 1;
    this.addXp(XP.sellItem);
    this.questCheck('sell');
    this.save();
    this.ui.refresh();
    return item.value;
  }

  sellDuplicates() {
    const seen = new Set();
    let gained = 0;
    const keep = [];
    for (const item of this.state.inventory) {
      const key = `${item.itemId}_${item.rarity}`;
      if (seen.has(key)) {
        gained += item.value;
      } else {
        seen.add(key);
        keep.push(item);
      }
    }
    const sold = this.state.inventory.length - keep.length;
    this.state.inventory = keep;
    if (gained > 0) {
      this.addMoney(gained, 'dupes');
      this.state.totalSold = (this.state.totalSold || 0) + sold;
      this.addXp(XP.sellItem * Math.min(3, sold));
      this.questCheck('sell', { count: sold });
    }
    this.save();
    return gained;
  }

  /** Consumes doubleSell only when inventory had items to sell. */
  sellAllInventory() {
    if (!this.state.inventory.length) {
      return { gained: 0, usedDouble: false };
    }
    const usedDouble = !!this.state.doubleSell;
    const mult = usedDouble ? 2 : 1;
    let gained = 0;
    const count = this.state.inventory.length;
    for (const item of this.state.inventory) gained += item.value * mult;
    this.state.inventory = [];
    if (usedDouble) this.state.doubleSell = false;
    if (gained > 0) {
      this.addMoney(gained, 'sell_all');
      this.state.totalSold = (this.state.totalSold || 0) + count;
      this.addXp(XP.sellItem * Math.min(5, count));
      this.questCheck('sell', { count });
    } else this.save();
    this.ui.refresh();
    return { gained, usedDouble };
  }

  beginWheelSpin(prize) {
    this.state.pendingWheel = prize;
    this.state.wheelsSpun = (this.state.wheelsSpun || 0) + 1;
    this.addXp(XP.wheel);
    this.questCheck('wheel');
    this.save({ touchLastSeen: false });
  }

  /** Return pending prize without clearing — applyWheelPrize clears + saves. */
  takePendingWheel() {
    return this.state.pendingWheel;
  }

  clearPendingWheel() {
    this.state.pendingWheel = null;
    this.save({ touchLastSeen: false });
  }

  wait(ms) {
    return new Promise((resolve) => {
      const id = setTimeout(() => {
        this.timers.delete(id);
        resolve();
      }, ms);
      this.timers.add(id);
    });
  }

  loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    const t = performance.now() * 0.001;

    if (this.playing && !this.paused) {
      const ips = this.incomePerSec;
      if (ips > 0) {
        this.incomeAcc += ips * dt;
        if (this.incomeAcc >= 1) {
          const whole = Math.floor(this.incomeAcc);
          this.incomeAcc -= whole;
          this.state.money += whole;
          this.trackEarn(whole);
          if (Math.random() < 0.08) {
            this.floatLayer?.spawn(`+$${whole}`, window.innerWidth * 0.72, 100, 'float-money');
          }
        }
      }
      this.tickEvents(dt);
      this.questCheck('income');
    }

    updateParticles(dt);
    if (this.podiumItem) {
      spinPodium(this.podiumItem, dt, 1.2);
      const amp = this.podiumItem.userData.bobAmp || 0.03;
      this.podiumItem.position.y = 0.15 + Math.sin(t * 2.2) * amp;
      if (this.podiumItem.userData.spinY) {
        this.podiumItem.rotation.y += dt * this.podiumItem.userData.spinY;
      }
    }

    if (this.containerRig && !this.busy) {
      this.containerRig.rotation.y = Math.sin(t * 0.4) * 0.04;
    }

    this.shelvedMeshes.forEach((mesh) => {
      if (!mesh?.userData) return;
      const amp = mesh.userData.bobAmp || 0.02;
      const baseY = mesh.userData.baseY ?? mesh.position.y;
      mesh.userData.baseY = baseY;
      mesh.position.y = baseY + Math.sin(t * 1.6 + (mesh.userData.bobPhase || 0)) * amp;
      if (mesh.userData.spinY) mesh.rotation.y += dt * mesh.userData.spinY * 0.35;
    });

    // Ambient prop motion
    this.hangarProps.forEach((p) => {
      if (p.userData.spin) p.rotation.y += dt * 1.8;
      if (p.userData.spark && p.material) {
        p.material.emissiveIntensity = 0.4 + Math.sin(t * 6 + p.userData.phase) * 0.4;
      }
      if (p.userData.bob != null) {
        p.rotation.y = Math.sin(t * 0.3 + p.userData.bob) * 0.05;
      }
    });

    if (this.containerRig) {
      this.containerRig.traverse((p) => {
        if (!p.userData?.smoke || !p.material) return;
        const ph = p.userData.phase || 0;
        const by = p.userData.baseY ?? 2.95;
        p.position.y = by + Math.sin(t * 1.4 + ph) * 0.08;
        p.material.opacity = 0.22 + Math.sin(t * 1.8 + ph) * 0.12;
        p.scale.setScalar(0.9 + Math.sin(t * 1.2 + ph) * 0.25);
      });
    }

    const sh = this.shake.update(dt);
    if (this.menuOrbit && !this.playing) {
      // Gentle front-quarter orbit — keep shipping container framed
      const ang = Math.sin(t * 0.16) * 0.4;
      const r = 7.6;
      this.camera.position.set(
        Math.sin(ang) * r + sh.x,
        3.35 + Math.sin(t * 0.3) * 0.18 + sh.y,
        Math.cos(ang) * r + 0.8 + sh.z
      );
      this.camera.lookAt(0, 1.25, -1.0);
    } else {
      this.camera.position.set(
        this.camBase.x + sh.x,
        this.camBase.y + sh.y,
        this.camBase.z + sh.z
      );
      this.camera.lookAt(0, 1.35, 0);
    }

    this.renderer.render(this.scene, this.camera);

    if (!this._uiAcc) this._uiAcc = 0;
    this._uiAcc += dt;
    if (this._uiAcc > 0.5) {
      this._uiAcc = 0;
      if (this.ui && this.playing) {
        const moneyEl = document.getElementById('money-value');
        const incomeEl = document.getElementById('income-value');
        if (moneyEl) moneyEl.textContent = this.ui.formatMoney(this.state.money);
        if (incomeEl) incomeEl.textContent = `$${this.incomePerSec.toFixed(2)}`;
        const hint = document.getElementById('wheel-hint');
        if (hint) {
          hint.textContent = this.freeWheelReady()
            ? 'Бесплатный спин готов!'
            : `Бесплатный спин через ${this.freeWheelSeconds()}с`;
        }
        this.ui.refreshXp?.();
      }
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.timers.forEach((id) => clearTimeout(id));
    this.timers.clear();
    clearAllAnimations();
    this.floatLayer?.destroy();
    this.ui?.dispose();
    this.clearShelvedMeshes();
    this.clearPodiumItem();
    if (this.containerRig) {
      this.scene.remove(this.containerRig);
      disposeObject3D(this.containerRig);
    }
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('beforeunload', this._onUnload);
    document.removeEventListener('visibilitychange', this._onVisibility);
    if (this._canvasBlock) {
      this._canvasBlock.canvas.removeEventListener('contextmenu', this._canvasBlock.block);
      this._canvasBlock.canvas.removeEventListener('selectstart', this._canvasBlock.block);
    }
    this.scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
    this.renderer.dispose();
    PlatformSDK.gameplayStop();
    this.save();
  }
}

async function boot() {
  const game = new Game();
  try {
    await game.init();
    window.__game = game;
  } catch (err) {
    console.error('[boot]', err);
    const status = document.getElementById('status-line');
    if (status) status.textContent = `Ошибка загрузки: ${err.message}`;
  }
}

boot();
