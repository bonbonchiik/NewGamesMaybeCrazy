import * as THREE from 'three';
import { WashSystem } from './wash.js';
import {
  OBJECT_DEFS,
  unlockedObjects,
  createWashObject,
  createYardDecor,
  createGoldCrate,
  animateSpawn,
  disposeObject,
} from './objects.js';
import {
  PlatformSDK,
  AudioBus,
  GameUI,
  mergeSave,
  computeRetentionBonus,
  SHOP_ITEMS,
} from './ui.js';
import {
  levelFromXp,
  moneyRewardForLevel,
  getQuest,
  questProgressValue,
  nextEventDelayMs,
  pickEventType,
} from './meta.js';
import { createSkyDome, createGrassTexture, createAsphaltTexture, createClouds } from './visuals.js';

const MONEY_PER_PERCENT_BASE = 1.5;

class PowerWashGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.app = document.getElementById('app');
    this.sprayBtn = document.getElementById('spray-btn');

    this.save = mergeSave(null);
    this.audio = new AudioBus();
    this.ui = null;

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.clock = new THREE.Clock();
    this.wash = null;
    this.currentRoot = null;
    this.cancelSpawn = null;
    this.washer = null;
    this.nozzle = new THREE.Object3D();
    this.nozzleWorld = new THREE.Vector3();
    this.yardDecor = null;

    this.pointerClient = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
    this.orbit = { yaw: 0.55, pitch: 0.38, dist: 6.2, target: new THREE.Vector3(0, 0.9, 0) };
    this.draggingOrbit = false;
    this.lastDrag = { x: 0, y: 0 };
    this.shake = 0;
    this.completed = false;
    this._raf = 0;
    this._timers = new Set();
    this._disposed = false;
    this._bound = [];
    this._sprayPointers = new Set();
    this._wasTurbo = false;
    this._turboUiTimer = null;
    this._pendingRetentionMark = null;
    this._claimingQuest = false;
    this._retentionOffer = null;
    this._retentionShown = false;
    this._retentionAwaitingResume = false;

    this.playing = false;
    this.paused = false;
    this.menuOrbit = true;
    this.goldMulUntil = 0;
    this.eventDueAt = 0;
    this.activeCrate = null;
    this.lastEventType = null;
    this._sessionCleanFloor = 0;

    this.hemi = null;
    this.sun = null;
    this.fill = null;
    this.clouds = null;
    this._cloudAngle = 0;
  }

  async start() {
    await PlatformSDK.init();
    this.save = mergeSave(PlatformSDK.load());
    this.audio.setMuted(!!this.save.muted);

    this.ui = new GameUI({
      onUpgrade: (id, price) => this.buyUpgrade(id, price),
      onTurbo: () => this.claimTurbo(),
      onFinish: () => this.claimFinish(),
      onMute: () => this.toggleMute(),
      onBonusClaim: (amount) => this.claimBonus(amount),
      onBonusDismiss: () => this.dismissBonus(),
      onPlay: () => this.enterPlay(),
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onToMenu: () => this.returnToMenu(),
      onQuality: (q) => this.setQuality(q),
      onQuestClaim: (mult) => this.claimQuest(mult),
      onLevelUpOk: () => {},
    });

    this._initScene();
    this.wash = new WashSystem({
      scene: this.scene,
      camera: this.camera,
      canvas: this.canvas,
    });
    this._applyUpgradesToWash();
    this._createWasherGun();
    this._bindInput();
    this._preventBrowserChrome();

    // Evaluate retention before any persist() so menu idle / quality save cannot wipe away-time.
    this._retentionOffer = computeRetentionBonus(this.save);
    this._retentionShown = false;
    this.setQuality(this.save.quality || 'high');
    this.spawnObject(this._clampObjectIndex(this.save.objectIndex), true);
    this._syncUI();
    this.ui.setPlaying(false);
    this.menuOrbit = true;
    this.eventDueAt = performance.now() + nextEventDelayMs();

    this.clock.start();
    this._loop();
    this._onResize();
  }

  _playerLevel() {
    return levelFromXp(this.save.xp || 0).level;
  }

  _clampObjectIndex(index) {
    const pool = unlockedObjects(this._playerLevel());
    if (!pool.length) return 0;
    const id = OBJECT_DEFS[index % OBJECT_DEFS.length]?.id;
    const unlockedIdx = pool.findIndex((d) => d.id === id);
    if (unlockedIdx >= 0) {
      return OBJECT_DEFS.findIndex((d) => d.id === pool[unlockedIdx].id);
    }
    return OBJECT_DEFS.findIndex((d) => d.id === pool[0].id);
  }

  _initScene() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.22;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x9fd4ef);
    this.scene.fog = new THREE.Fog(0xc5e6f5, 22, 55);

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 100);
    this.camera.position.set(4.5, 3.2, 5.5);

    this.scene.add(createSkyDome());

    this.hemi = new THREE.HemisphereLight(0xf2fbff, 0x6a8458, 1.05);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff4e0, 1.55);
    this.sun.position.set(7, 12, 5);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1536, 1536);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 32;
    this.sun.shadow.camera.left = -10;
    this.sun.shadow.camera.right = 10;
    this.sun.shadow.camera.top = 10;
    this.sun.shadow.camera.bottom = -10;
    this.sun.shadow.bias = -0.0002;
    this.sun.shadow.normalBias = 0.035;
    this.sun.shadow.radius = 2.5;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.fill = new THREE.DirectionalLight(0xa8e0ff, 0.32);
    this.fill.position.set(-6, 4, -5);
    this.scene.add(this.fill);

    const rim = new THREE.DirectionalLight(0xffe0b8, 0.18);
    rim.position.set(2, 2, -8);
    this.scene.add(rim);

    const grassTex = createGrassTexture();
    if (this.renderer.capabilities) {
      grassTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    }
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(18, 64),
      new THREE.MeshStandardMaterial({
        map: grassTex,
        color: 0xffffff,
        roughness: 0.92,
        metalness: 0,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    const asphaltTex = createAsphaltTexture();
    if (this.renderer.capabilities) {
      asphaltTex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    }
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.4, 4.4, 0.1, 48),
      new THREE.MeshStandardMaterial({
        map: asphaltTex,
        color: 0xffffff,
        roughness: 0.88,
        metalness: 0.08,
      })
    );
    pad.position.y = 0.03;
    pad.receiveShadow = true;
    this.scene.add(pad);

    const curb = new THREE.Mesh(
      new THREE.TorusGeometry(4.45, 0.06, 8, 48),
      new THREE.MeshStandardMaterial({ color: 0x9aa3ab, roughness: 0.75, metalness: 0.05, flatShading: true })
    );
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.08;
    curb.receiveShadow = true;
    this.scene.add(curb);

    // Soft grass ring so the pad edge isn't a hard knife-cut
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(4.5, 5.6, 48),
      new THREE.MeshStandardMaterial({
        color: 0x5f8a40,
        roughness: 0.95,
        metalness: 0,
        transparent: true,
        opacity: 0.55,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.035;
    ring.receiveShadow = true;
    this.scene.add(ring);

    this.clouds = createClouds();
    this.scene.add(this.clouds);

    this.yardDecor = createYardDecor();
    this.scene.add(this.yardDecor);
  }

  _createWasherGun() {
    this.washer = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xffb347,
      roughness: 0.42,
      metalness: 0.18,
      flatShading: true,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x2c3640,
      roughness: 0.55,
      metalness: 0.15,
      flatShading: true,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0xd6dee8,
      roughness: 0.28,
      metalness: 0.78,
      flatShading: true,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0x1eb8e8,
      roughness: 0.35,
      metalness: 0.45,
      emissive: 0x0a4a66,
      emissiveIntensity: 0.25,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.38), bodyMat);
    const bodyTop = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.22), darkMat);
    bodyTop.position.set(0, 0.1, 0.02);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.14, 10), accentMat);
    tank.rotation.z = Math.PI / 2;
    tank.position.set(0.09, 0.02, 0.04);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.2, 0.09), darkMat);
    grip.position.set(0, -0.14, 0.06);
    grip.rotation.x = 0.18;
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.02), metalMat);
    trigger.position.set(0, -0.08, -0.02);

    const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.62, 10), metalMat);
    wand.rotation.x = Math.PI / 2;
    wand.position.set(0, 0.03, -0.44);
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), darkMat);
    joint.position.set(0, 0.03, -0.14);
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.038, 0.1, 10), accentMat);
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.03, -0.76);
    const tipRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 6, 12), metalMat);
    tipRing.position.set(0, 0.03, -0.72);

    this.nozzle.position.set(0, 0.03, -0.82);
    this.washer.add(body, bodyTop, tank, grip, trigger, wand, joint, tip, tipRing, this.nozzle);
    this.camera.add(this.washer);
    this.scene.add(this.camera);
    this.washer.position.set(0.38, -0.3, -0.58);
    this.washer.rotation.set(0.12, 0.18, 0.04);
  }

  setQuality(q) {
    const quality = q === 'low' ? 'low' : 'high';
    this.save.quality = quality;
    if (!this.renderer) return;
    if (quality === 'low') {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      if (this.sun) this.sun.castShadow = false;
      this.renderer.toneMappingExposure = 1.15;
      if (this.clouds) this.clouds.visible = false;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.shadowMap.enabled = true;
      if (this.sun) {
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(1536, 1536);
      }
      this.renderer.toneMappingExposure = 1.22;
      if (this.clouds) this.clouds.visible = true;
    }
    this.persist(false);
    this._syncUI();
  }

  enterPlay() {
    this.audio.ensure();
    this.audio.playClick();
    this.playing = true;
    this.paused = false;
    this.menuOrbit = false;
    this.ui.setPlaying(true);
    this.ui.hidePause();
    if (!this.save.onboarded) this.ui.showOnboarding(true);
    this.eventDueAt = performance.now() + nextEventDelayMs();
    // Show retention after the start card closes so the yard stays visible.
    this._maybeShowRetention();
  }

  pauseGame() {
    if (!this.playing || this.paused) return;
    this.paused = true;
    this._setSpray(false);
    this.ui.closeShop();
    // Leave level-up under the pause overlay; resume reveals it again.
    this.ui.showPause();
    this.audio.playClick();
  }

  resumeGame() {
    if (!this.paused) return;
    this.paused = false;
    this.ui.hidePause();
    this.audio.playClick();
    // Only reschedule if pause aborted the delayed show — not after a soft dismiss.
    if (this._retentionAwaitingResume) {
      this._retentionAwaitingResume = false;
      this._maybeShowRetention();
    }
  }

  returnToMenu() {
    this.paused = false;
    this.playing = false;
    this.menuOrbit = true;
    this._setSpray(false);
    this._clearCrate();
    this.goldMulUntil = 0;
    this._retentionAwaitingResume = false;
    this.ui.hidePause();
    this.ui.hideLevelUp();
    // Soft-close bonus UI without burning lastDailyClaim (start overlay is click-through).
    this.ui.hideBonus(false);
    if (this._retentionOffer) {
      this._retentionShown = false;
      this._pendingRetentionMark = null;
    }
    this.ui.setPlaying(false);
    this.audio.playClick();
    this.persist(false);
  }

  _bindInput() {
    const on = (el, type, fn, opts) => {
      el.addEventListener(type, fn, opts);
      this._bound.push({ el, type, fn, opts });
    };

    on(window, 'resize', () => this._onResize());
    on(this.canvas, 'contextmenu', (e) => e.preventDefault());
    on(this.canvas, 'selectstart', (e) => e.preventDefault());

    const beginSpray = (clientX, clientY, pointerId, button, shiftKey) => {
      if (!this.playing || this.paused) {
        if (button === 2 || button === 1 || shiftKey) {
          this.draggingOrbit = true;
          this.lastDrag.x = clientX;
          this.lastDrag.y = clientY;
          return 'orbit';
        }
        return null;
      }
      this.audio.ensure();
      this.pointerClient.x = clientX;
      this.pointerClient.y = clientY;
      this.wash.setPointerFromEvent(clientX, clientY);

      if (button === 2 || button === 1 || shiftKey) {
        this.draggingOrbit = true;
        this.lastDrag.x = clientX;
        this.lastDrag.y = clientY;
        return 'orbit';
      }

      if (button === 0 || button === undefined) {
        if (this.activeCrate) {
          // Try collecting crate by aiming near it
          this._tryCollectCrate();
        }
        if (pointerId != null) this._sprayPointers.add(pointerId);
        else this._sprayPointers.add('mouse');
        this._setSpray(true);
        return 'spray';
      }
      return null;
    };

    const movePointer = (clientX, clientY) => {
      this.pointerClient.x = clientX;
      this.pointerClient.y = clientY;
      this.wash.setPointerFromEvent(clientX, clientY);
      if (this.draggingOrbit) {
        const dx = clientX - this.lastDrag.x;
        const dy = clientY - this.lastDrag.y;
        this.lastDrag.x = clientX;
        this.lastDrag.y = clientY;
        this.orbit.yaw -= dx * 0.005;
        this.orbit.pitch = THREE.MathUtils.clamp(this.orbit.pitch + dy * 0.004, 0.12, 1.25);
        this.menuOrbit = false;
      }
    };

    const endPointer = (pointerId) => {
      if (pointerId != null) this._sprayPointers.delete(pointerId);
      else this._sprayPointers.delete('mouse');
      if (this.draggingOrbit) this.draggingOrbit = false;
      if (this._sprayPointers.size === 0 && !this._sprayBtnHeld) this._setSpray(false);
    };

    on(this.canvas, 'pointerdown', (e) => {
      const mode = beginSpray(e.clientX, e.clientY, e.pointerId, e.button, e.shiftKey);
      if (mode && e.pointerId != null) {
        try {
          this.canvas.setPointerCapture(e.pointerId);
        } catch (_) {
          /* ignore */
        }
      }
    });
    on(this.canvas, 'pointermove', (e) => movePointer(e.clientX, e.clientY));
    const endPtrEvt = (e) => {
      endPointer(e.pointerId);
      try {
        this.canvas.releasePointerCapture(e.pointerId);
      } catch (_) {
        /* ignore */
      }
    };
    on(this.canvas, 'pointerup', endPtrEvt);
    on(this.canvas, 'pointercancel', endPtrEvt);

    on(this.canvas, 'mousedown', (e) => beginSpray(e.clientX, e.clientY, 'mouse', e.button, e.shiftKey));
    on(this.canvas, 'mousemove', (e) => movePointer(e.clientX, e.clientY));
    on(this.canvas, 'mouseup', () => endPointer('mouse'));

    this._sprayBtnHeld = false;
    const sprayDown = (e) => {
      e.preventDefault();
      if (!this.playing || this.paused) return;
      this.audio.ensure();
      this._sprayBtnHeld = true;
      this.sprayBtn.classList.add('active');
      this._setSpray(true);
      this._markOnboarded();
    };
    const sprayUp = (e) => {
      e.preventDefault();
      this._sprayBtnHeld = false;
      this.sprayBtn.classList.remove('active');
      if (this._sprayPointers.size === 0) this._setSpray(false);
    };
    on(this.sprayBtn, 'pointerdown', sprayDown);
    on(this.sprayBtn, 'pointerup', sprayUp);
    on(this.sprayBtn, 'pointercancel', sprayUp);
    on(this.sprayBtn, 'pointerleave', sprayUp);

    on(window, 'blur', () => {
      this._sprayPointers.clear();
      this._sprayBtnHeld = false;
      this._setSpray(false);
      this.persist(false);
    });
    on(document, 'visibilitychange', () => {
      if (document.hidden) {
        this._setSpray(false);
        this.persist(false);
      }
    });
    on(window, 'keydown', (e) => {
      if (e.key === 'Escape' && this.playing) {
        if (this.paused) this.resumeGame();
        else this.pauseGame();
      }
    });
  }

  _preventBrowserChrome() {
    const block = (e) => e.preventDefault();
    document.addEventListener('contextmenu', block);
    this._bound.push({ el: document, type: 'contextmenu', fn: block });
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _setSpray(on) {
    if (!this.playing || this.paused || this.completed) on = false;
    this.wash.setSpraying(on);
    if (on) {
      void this.audio.startSpray();
      this._markOnboarded();
    } else {
      this.audio.stopSpray();
    }
  }

  _markOnboarded() {
    if (this.save.onboarded) return;
    this.save.onboarded = true;
    this.ui.showOnboarding(false);
    this.persist(false);
  }

  _applyUpgradesToWash() {
    this.wash.setUpgrades({
      radiusLevel: this.save.radiusLevel,
      pressureLevel: this.save.pressureLevel,
      soap: this.save.soap,
    });
  }

  _questStats() {
    const lvl = this._playerLevel();
    return {
      cleanPercentTotal: this.save.cleanPercentTotal || 0,
      moneyEarned: this.save.moneyEarned || 0,
      moneyEarnedAtQuestStart: this.save.moneyEarnedAtQuestStart || 0,
      objectsCleaned: this.save.objectsCleaned || 0,
      upgradesBought: this.save.upgradesBought || 0,
      turboUsed: this.save.turboUsed || 0,
      level: lvl,
      cratesCollected: this.save.cratesCollected || 0,
      goldRushSeen: this.save.goldRushSeen || 0,
      raresCleaned: this.save.raresCleaned || 0,
    };
  }

  _syncUI() {
    const def = OBJECT_DEFS[this.save.objectIndex % OBJECT_DEFS.length];
    const lv = levelFromXp(this.save.xp || 0);
    const quest = getQuest(this.save.questIndex || 0);
    const progress = questProgressValue(quest, this._questStats());
    const met = !!(quest && progress >= quest.target);
    // Never re-arm readiness while a claim is in flight — otherwise the just-cleared
    // completed quest latches questReady true and the next quest becomes free.
    if (met && !this.save.questReady && !this._claimingQuest) {
      this.save.questReady = true;
      this.audio.playQuest();
    } else if (!met && !this._claimingQuest) {
      this.save.questReady = false;
    }

    this.ui.setState({
      money: this.save.money,
      objectName: def?.name || '—',
      cleanPercent: this.wash?.cleanPercent || 0,
      muted: this.save.muted,
      radiusLevel: this.save.radiusLevel,
      pressureLevel: this.save.pressureLevel,
      soap: this.save.soap,
      turboActive: this.wash?.isTurboActive?.() || false,
      level: lv.level,
      xpIntoLevel: lv.xpIntoLevel,
      xpNeed: lv.xpNeed,
      quality: this.save.quality || 'high',
      questText: quest?.text || 'Все задания выполнены!',
      questProgress: progress,
      questTarget: quest?.target || 1,
      questReady: !!this.save.questReady && !this._claimingQuest,
      questReward: quest?.reward || 0,
    });
  }

  _maybeShowRetention() {
    if (this._retentionShown || !this._retentionOffer) return;
    this._retentionShown = true;
    this._retentionAwaitingResume = false;
    const bonus = this._retentionOffer;
    this._delay(500, () => {
      if (this._disposed) return;
      // Never open over the start screen; if paused, flag resume to retry once.
      if (!this.playing) {
        this._retentionShown = false;
        return;
      }
      if (this.paused) {
        this._retentionShown = false;
        this._retentionAwaitingResume = true;
        return;
      }
      this._pendingRetentionMark = () => {
        bonus.mark();
        this._retentionOffer = null;
      };
      this.ui.showBonus({
        title: bonus.title,
        sub: bonus.sub,
        amount: bonus.amount,
      });
    });
  }

  claimBonus(amount) {
    this._retentionAwaitingResume = false;
    if (this._pendingRetentionMark) {
      this._pendingRetentionMark();
      this._pendingRetentionMark = null;
    } else {
      this.save.lastVisit = Date.now();
      this._retentionOffer = null;
    }
    this._grantMoney(amount, false);
    this.audio.playCoin();
    this.ui.toast(`Получено $${amount}`);
    this.ui.floatMoney(amount, window.innerWidth * 0.5, window.innerHeight * 0.35);
    this._syncUI();
    this.persist(true);
  }

  dismissBonus() {
    // Soft dismiss: keep daily claimable after Menu→Play, but not on Pause→Resume.
    this._pendingRetentionMark = null;
    this._retentionAwaitingResume = false;
    this._retentionShown = true;
    this.save.lastVisit = Date.now();
    if (this._retentionOffer?.type === 'offline') {
      this._retentionOffer = null;
    }
    this.persist(false);
  }

  spawnObject(index, first = false) {
    if (this.cancelSpawn) {
      this.cancelSpawn();
      this.cancelSpawn = null;
    }
    if (this.currentRoot) {
      this.wash.detachTarget(true);
      disposeObject(this.currentRoot);
      this.currentRoot = null;
    }

    this.completed = false;
    this.ui.hideComplete();
    this._sessionCleanFloor = 0;

    const level = this._playerLevel();
    const pool = unlockedObjects(level);
    let def = OBJECT_DEFS[index % OBJECT_DEFS.length];
    if (!pool.find((d) => d.id === def.id)) def = pool[0] || OBJECT_DEFS[0];
    this.save.objectIndex = OBJECT_DEFS.findIndex((d) => d.id === def.id);

    const root = createWashObject(def.id);
    if (def.rare) root.userData.rare = true;
    this.currentRoot = root;
    this.scene.add(root);
    this.wash.attachTarget(root);
    this.cancelSpawn = animateSpawn(root, first ? 0.7 : 0.55);
    this.shake = 0.08;
    this._syncUI();
    this.persist(false);
  }

  _nextObjectIndex() {
    const level = this._playerLevel();
    const pool = unlockedObjects(level);
    const curId = OBJECT_DEFS[this.save.objectIndex]?.id;
    const curPoolIdx = Math.max(0, pool.findIndex((d) => d.id === curId));
    const next = pool[(curPoolIdx + 1) % pool.length];
    return OBJECT_DEFS.findIndex((d) => d.id === next.id);
  }

  buyUpgrade(id, price) {
    if (!this.playing || this.paused) return;
    const item = SHOP_ITEMS.find((x) => x.id === id);
    if (!item) return;

    if (id === 'soap') {
      if (this.save.soap || this.save.money < price) return;
      this.save.money -= price;
      this.save.soap = true;
    } else {
      const key = `${id}Level`;
      const level = this.save[key] || 1;
      if (level >= item.maxLevel || this.save.money < price) return;
      this.save.money -= price;
      this.save[key] = level + 1;
    }

    this.save.upgradesBought = (this.save.upgradesBought || 0) + 1;
    this.audio.playBuy();
    this.ui.toast('Улучшение куплено!');
    this._spawnBuySparks();
    this._applyUpgradesToWash();
    this.addXp(8);
    this._syncUI();
    this.persist(true);
  }

  _spawnBuySparks() {
    const layer = document.getElementById('float-layer');
    for (let i = 0; i < 10; i++) {
      const sp = document.createElement('div');
      sp.className = 'spark';
      sp.style.left = '50%';
      sp.style.top = '42%';
      const ang = Math.random() * Math.PI * 2;
      sp.style.setProperty('--dx', `${Math.cos(ang) * (30 + Math.random() * 40)}px`);
      sp.style.setProperty('--dy', `${Math.sin(ang) * (30 + Math.random() * 40)}px`);
      layer.appendChild(sp);
      this._delay(700, () => sp.remove());
    }
  }

  async claimTurbo() {
    if (!this.playing || this.paused) return;
    this.audio.playClick();
    const ok = await PlatformSDK.showRewarded('turbo_nozzle');
    if (!ok) {
      this.ui.toast('Реклама недоступна');
      return;
    }
    this.wash.activateTurbo(60000);
    this._wasTurbo = true;
    this.save.turboUsed = (this.save.turboUsed || 0) + 1;
    this.shake = 0.2;
    this.ui.toast('Супер-насадка Турбо на 60 сек!');
    this._syncUI();
    if (this._turboUiTimer) {
      clearTimeout(this._turboUiTimer);
      this._timers.delete(this._turboUiTimer);
    }
    this._turboUiTimer = setTimeout(() => {
      this._timers.delete(this._turboUiTimer);
      this._turboUiTimer = null;
      if (this._disposed) return;
      this._wasTurbo = false;
      this._syncUI();
      this.ui.toast('Турбо закончилось');
    }, 60000);
    this._timers.add(this._turboUiTimer);
  }

  async claimFinish() {
    if (!this.playing || this.paused) return;
    this.audio.playClick();
    if (this.wash.cleanPercent >= 100) return;
    if (this.wash.cleanPercent < 90) {
      this.ui.toast('Дочистка доступна с 90%');
      return;
    }
    const ok = await PlatformSDK.showRewarded('finish_10');
    if (!ok) {
      this.ui.toast('Реклама недоступна');
      return;
    }
    const before = Math.floor(this.wash.cleanPercent);
    this.wash.forceComplete();
    const gained = Math.max(0, 100 - before);
    this._awardPercents(gained);
    this.ui.toast('Мгновенная дочистка!');
    this._syncUI();
    this._checkComplete();
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.audio.setMuted(this.save.muted);
    this.audio.playClick();
    this._syncUI();
    this.persist(false);
  }

  _incomeMul() {
    return performance.now() < this.goldMulUntil ? 2 : 1;
  }

  _grantMoney(amount, countEarned = true) {
    const gain = Math.floor(amount);
    this.save.money += gain;
    if (countEarned) this.save.moneyEarned = (this.save.moneyEarned || 0) + gain;
    return gain;
  }

  _awardPercents(n) {
    if (n <= 0) return;
    const def = OBJECT_DEFS[this.save.objectIndex % OBJECT_DEFS.length];
    const mul = this._incomeMul();
    const gain = Math.round(n * def.rewardPerPercent * MONEY_PER_PERCENT_BASE * mul);
    this._grantMoney(gain, true);
    this.save.totalCleaned = (this.save.totalCleaned || 0) + n;
    this.save.cleanPercentTotal = (this.save.cleanPercentTotal || 0) + n;
    this.addXp(n * 0.85);
    this.audio.playCoin();
    this.ui.floatMoney(gain, this.pointerClient.x, this.pointerClient.y);
    this.shake = Math.min(0.25, this.shake + 0.015 * n);
  }

  addXp(amount) {
    const before = levelFromXp(this.save.xp || 0).level;
    this.save.xp = (this.save.xp || 0) + amount;
    const after = levelFromXp(this.save.xp).level;
    if (after > before) {
      for (let lvl = before + 1; lvl <= after; lvl++) this._onLevelUp(lvl);
    }
  }

  _onLevelUp(level) {
    const reward = moneyRewardForLevel(level);
    this._grantMoney(reward, true);
    this.audio.playLevelUp();
    const unlocked = OBJECT_DEFS.filter((d) => d.minLevel === level);
    const unlockText = unlocked.length
      ? `Открыто: ${unlocked.map((d) => d.name).join(', ')}`
      : 'Награда за уровень получена!';
    this.ui.showLevelUp(level, reward, unlockText);
    this.ui.toast(`Уровень ${level}!`);
    this.persist(true);
  }

  async claimQuest(mult = 1) {
    if (!this.playing || this.paused) return;
    if (!this.save.questReady || this._claimingQuest) return;
    const quest = getQuest(this.save.questIndex || 0);
    if (!quest) return;

    this._claimingQuest = true;
    this.save.questReady = false;
    this._syncUI();
    this.audio.playClick();

    try {
      let rewardMult = Math.max(1, mult | 0);
      if (rewardMult > 1) {
        const ok = await PlatformSDK.showRewarded('quest_x2');
        if (!ok) {
          this.save.questReady = true;
          this._syncUI();
          this.ui.toast('Реклама недоступна');
          return;
        }
      }

      const reward = Math.floor((quest.reward || 0) * rewardMult);
      this._grantMoney(reward, true);
      this.addXp(quest.xp || 10);
      this.audio.playQuest();
      this.ui.floatMoney(reward, window.innerWidth * 0.75, window.innerHeight * 0.2);
      this.ui.fireworks();

      this.save.questIndex = (this.save.questIndex || 0) + 1;
      this.save.questReady = false;
      const next = getQuest(this.save.questIndex);
      if (next?.loop) {
        this.save.moneyEarnedAtQuestStart = this.save.moneyEarned || 0;
      }
      this.ui.toast(`Задание выполнено! +$${reward}`);
      this.persist(true);
    } finally {
      this._claimingQuest = false;
      this._syncUI();
    }
  }

  _checkComplete() {
    if (this.completed || this.wash.cleanPercent < 100) return;
    this.completed = true;
    this._setSpray(false);
    this.audio.playWin();
    this.shake = 0.28;

    this.save.objectsCleaned = (this.save.objectsCleaned || 0) + 1;
    if (this.currentRoot?.userData?.rare) {
      this.save.raresCleaned = (this.save.raresCleaned || 0) + 1;
    }
    this.addXp(35);

    const nextIndex = this._nextObjectIndex();
    const nextName = OBJECT_DEFS[nextIndex]?.name;
    this.ui.showComplete(nextName);
    this.persist(true);

    const showAd = (this.save.objectsCleaned || 0) % 5 === 0;
    this._delay(1400, async () => {
      if (this._disposed) return;
      if (showAd) await PlatformSDK.showInterstitial('object_cycle');
      if (this._disposed) return;
      this.spawnObject(nextIndex);
    });
  }

  // ——— World events ———
  _updateEvents(now) {
    if (!this.playing || this.paused) return;
    if (this.activeCrate) {
      this.activeCrate.rotation.y += 0.03;
      this.activeCrate.position.y = 1.2 + Math.sin(now * 0.005) * 0.15;
      // Auto-collect if spraying near pointer hit? handled on spray start
    }
    if (now >= this.eventDueAt) {
      this._triggerRandomEvent();
      this.eventDueAt = now + nextEventDelayMs();
    }
  }

  _triggerRandomEvent() {
    const type = pickEventType(this.lastEventType);
    this.lastEventType = type;
    if (type === 'gold_rush') this._startGoldRush();
    else if (type === 'gold_crate') this._spawnCrate();
    else this._spawnRareJob();
  }

  _startGoldRush() {
    this.goldMulUntil = performance.now() + 20000;
    this.save.goldRushSeen = (this.save.goldRushSeen || 0) + 1;
    this.audio.playEvent();
    this.ui.showEventBanner('⚡ Золотая лихорадка! x2 доход 20 сек');
    this._syncUI();
  }

  _spawnCrate() {
    this._clearCrate();
    const crate = createGoldCrate();
    crate.position.set((Math.random() - 0.5) * 3.2, 3.5, (Math.random() - 0.5) * 2.4);
    this.scene.add(crate);
    this.activeCrate = crate;
    this.audio.playEvent();
    this.ui.showEventBanner('🎁 Золотой ящик! Кликни струёй, чтобы забрать');
  }

  _clearCrate() {
    if (!this.activeCrate) return;
    disposeObject(this.activeCrate);
    this.activeCrate = null;
  }

  _tryCollectCrate() {
    if (!this.activeCrate || !this.playing) return;
    // Ray from camera through pointer vs crate
    this.wash.raycaster.setFromCamera(this.wash.pointer, this.camera);
    const hits = this.wash.raycaster.intersectObject(this.activeCrate, true);
    if (!hits.length) {
      // Also allow proximity collect while spraying anywhere near center
      const dist = this.activeCrate.position.distanceTo(this.orbit.target);
      if (dist > 4.5) return;
    }
    const reward = 80 + Math.floor(Math.random() * 70);
    this._grantMoney(reward, true);
    this.save.cratesCollected = (this.save.cratesCollected || 0) + 1;
    this.addXp(20);
    this.audio.playCoin();
    this.ui.floatMoney(reward, this.pointerClient.x, this.pointerClient.y);
    this.ui.toast(`Ящик! +$${reward}`);
    this.ui.fireworks();
    this._clearCrate();
    this._syncUI();
    this.persist(false);
  }

  _spawnRareJob() {
    const level = this._playerLevel();
    const rare = OBJECT_DEFS.find((d) => d.rare && (d.minLevel || 1) <= level);
    if (!rare) {
      // Locked rares: fall back to income burst instead of swapping the current job.
      this._startGoldRush();
      return;
    }
    this.audio.playEvent();
    this.ui.showEventBanner(`✨ Редкий заказ: ${rare.name}!`);
    const idx = OBJECT_DEFS.findIndex((d) => d.id === rare.id);
    this.spawnObject(idx);
    this.goldMulUntil = Math.max(this.goldMulUntil, performance.now() + 12000);
  }

  persist(force) {
    // Keep lastVisit frozen while a boot retention offer is still unpaid/dismissed,
    // otherwise idling on the live menu for 3+ minutes pays offline income on Play.
    if (!this._pendingRetentionMark && !this._retentionOffer) {
      this.save.lastVisit = Date.now();
    }
    PlatformSDK.save(this.save);
    if (force) this._syncUI();
  }

  _delay(ms, fn) {
    const id = setTimeout(() => {
      this._timers.delete(id);
      fn();
    }, ms);
    this._timers.add(id);
    return id;
  }

  _clearTimers() {
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
  }

  _updateCamera(dt) {
    if (this.menuOrbit && !this.draggingOrbit) {
      this.orbit.yaw += dt * 0.22;
      this.orbit.pitch = 0.36 + Math.sin(performance.now() * 0.0004) * 0.05;
    }

    const { yaw, pitch, dist, target } = this.orbit;
    const x = target.x + Math.cos(pitch) * Math.sin(yaw) * dist;
    const y = target.y + Math.sin(pitch) * dist;
    const z = target.z + Math.cos(pitch) * Math.cos(yaw) * dist;
    this.camera.position.lerp(new THREE.Vector3(x, y, z), 1 - Math.pow(0.001, dt));
    this.camera.lookAt(target);

    if (this.shake > 0) {
      const s = this.shake;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s * 0.6;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }

    if (this.washer) {
      const tx = THREE.MathUtils.clamp(this.wash.pointer.x, -1, 1);
      const ty = THREE.MathUtils.clamp(this.wash.pointer.y, -1, 1);
      this.washer.rotation.x = 0.15 - ty * 0.25;
      this.washer.rotation.y = 0.15 + tx * 0.35;
      this.washer.visible = this.playing && !this.paused;
      if (this.wash.spraying) {
        this.washer.position.z = -0.55 + Math.sin(performance.now() * 0.04) * 0.01;
      }
    }
  }

  _animateWorld(dt, now) {
    if (this.currentRoot) {
      const bob = this.currentRoot.userData.bob || 0;
      if (bob) {
        const phase = this.currentRoot.userData.bobPhase || 0;
        this.currentRoot.position.y = Math.sin(now * 0.002 + phase) * bob;
      }
      if (this.currentRoot.userData.rotor) {
        this.currentRoot.userData.rotor.rotation.y += dt * (this.wash.spraying ? 10 : this.playing ? 3 : 1.2);
      }
      if (this.currentRoot.userData.tailRotor) {
        this.currentRoot.userData.tailRotor.rotation.x += dt * 18;
      }
      if (this.currentRoot.userData.flame) {
        const f = this.currentRoot.userData.flame;
        f.scale.y = 0.8 + Math.sin(now * 0.02) * 0.25;
        f.material.emissiveIntensity = 0.6 + Math.random() * 0.4;
      }
      if (this.currentRoot.userData.blink) {
        const on = Math.floor(now / 400) % 2 === 0;
        this.currentRoot.userData.blink.material.emissiveIntensity = on ? 0.8 : 0.05;
      }
    }

    if (this.yardDecor) {
      this.yardDecor.children.forEach((child) => {
        if (child.userData.sway) {
          child.rotation.z = Math.sin(now * 0.001 * child.userData.sway + child.userData.swayPhase) * 0.04;
        }
      });
    }

    if (this.clouds && this.clouds.visible) {
      this._cloudAngle += dt * 0.015;
      this.clouds.children.forEach((cloud) => {
        const ang = cloud.userData.baseAng + this._cloudAngle * cloud.userData.drift;
        const r = cloud.userData.radius;
        cloud.position.x = Math.cos(ang) * r;
        cloud.position.z = Math.sin(ang) * r;
      });
    }
  }

  _loop = () => {
    if (this._disposed) return;
    this._raf = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, this.clock.getDelta());
    const now = performance.now();

    this._animateWorld(dt, now);

    if (this.playing && !this.paused) {
      this.nozzle.getWorldPosition(this.nozzleWorld);
      const result = this.wash.update(dt, this.nozzleWorld);

      const turboNow = this.wash.isTurboActive();
      if (turboNow !== this._wasTurbo) {
        this._wasTurbo = turboNow;
        this._syncUI();
      }

      if (result.awardedPercent > 0) {
        this._awardPercents(result.awardedPercent);
        this._syncUI();
        if (Math.floor(this.save.totalCleaned) % 5 === 0) this.persist(false);
      } else if (Math.abs((result.cleanPercent || 0) - (this.ui.state?.cleanPercent || 0)) >= 0.2) {
        this._syncUI();
      }

      if (result.hitPoint && this.wash.spraying) {
        this.shake = Math.max(this.shake, 0.035);
        if (this.activeCrate) this._tryCollectCrate();
      }

      this._updateEvents(now);
      this._checkComplete();
    }

    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    this._clearTimers();
    this._setSpray(false);
    this._clearCrate();
    this.audio.dispose();
    this.ui?.dispose();
    this.wash?.dispose();
    if (this.cancelSpawn) this.cancelSpawn();
    if (this.currentRoot) disposeObject(this.currentRoot);
    if (this.yardDecor) disposeObject(this.yardDecor);
    for (const { el, type, fn, opts } of this._bound) {
      el.removeEventListener(type, fn, opts);
    }
    this._bound = [];
    this.renderer?.dispose();
  }
}

const game = new PowerWashGame();
game.start().catch((err) => {
  console.error('Failed to start PowerWash 3D Lite', err);
});

window.__powerwash = game;

window.addEventListener('pagehide', () => {
  game.persist(false);
});
