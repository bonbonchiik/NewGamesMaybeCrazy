import * as THREE from 'three';
import { WashSystem } from './wash.js';
import {
  OBJECT_DEFS,
  createWashObject,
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

    this.hemi = null;
    this.sun = null;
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

    // Retention must run before any persist() that stamps lastVisit,
    // otherwise offline away-time collapses to ~0.
    this._maybeShowRetention();
    this.spawnObject(this.save.objectIndex % OBJECT_DEFS.length, true);
    this._syncUI();
    if (!this.save.onboarded) this.ui.showOnboarding(true);

    this.clock.start();
    this._loop();
    this._onResize();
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
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    const sky = new THREE.Color(0x7ec8e3);
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(0x9fd3e8, 12, 34);

    this.camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 80);
    this.camera.position.set(4.5, 3.2, 5.5);

    this.hemi = new THREE.HemisphereLight(0xd7f0ff, 0x4a5a3a, 0.85);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff2d8, 1.15);
    this.sun.position.set(6, 10, 4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 28;
    this.sun.shadow.camera.left = -8;
    this.sun.shadow.camera.right = 8;
    this.sun.shadow.camera.top = 8;
    this.sun.shadow.camera.bottom = -8;
    this.sun.shadow.bias = -0.00025;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    const fill = new THREE.DirectionalLight(0x9fdfff, 0.28);
    fill.position.set(-5, 3, -4);
    this.scene.add(fill);

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x6f8f55,
      roughness: 0.95,
      metalness: 0,
    });
    const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 48), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Soft yard pad
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.2, 0.08, 40),
      new THREE.MeshStandardMaterial({ color: 0x8a9096, roughness: 0.9, metalness: 0.05 })
    );
    pad.position.y = 0.02;
    pad.receiveShadow = true;
    this.scene.add(pad);

    // Horizon props
    for (let i = 0; i < 10; i++) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 0.7, 6),
        new THREE.MeshStandardMaterial({ color: 0x6a4430, flatShading: true })
      );
      trunk.position.y = 0.35;
      const crown = new THREE.Mesh(
        new THREE.SphereGeometry(0.55 + Math.random() * 0.25, 8, 6),
        new THREE.MeshStandardMaterial({ color: 0x3f7a3a, flatShading: true })
      );
      crown.position.y = 1.0;
      tree.add(trunk, crown);
      const ang = (i / 10) * Math.PI * 2;
      tree.position.set(Math.cos(ang) * 11.5, 0, Math.sin(ang) * 11.5);
      this.scene.add(tree);
    }
  }

  _createWasherGun() {
    this.washer = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.14, 0.35),
      new THREE.MeshStandardMaterial({ color: 0xffb347, roughness: 0.45, metalness: 0.2, flatShading: true })
    );
    const wand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.03, 0.55, 8),
      new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.3, metalness: 0.7, flatShading: true })
    );
    wand.rotation.x = Math.PI / 2;
    wand.position.set(0, 0.02, -0.4);
    const tip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.035, 0.08, 8),
      new THREE.MeshStandardMaterial({ color: 0x2ec4ff, roughness: 0.35, metalness: 0.4 })
    );
    tip.rotation.x = Math.PI / 2;
    tip.position.set(0, 0.02, -0.68);
    this.nozzle.position.set(0, 0.02, -0.72);
    this.washer.add(body, wand, tip, this.nozzle);
    this.camera.add(this.washer);
    this.scene.add(this.camera);
    this.washer.position.set(0.35, -0.28, -0.55);
    this.washer.rotation.set(0.15, 0.15, 0.05);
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
    on(this.canvas, 'pointerleave', () => {
      if (!this._sprayBtnHeld && this._sprayPointers.size === 0) this._setSpray(false);
    });

    // Mouse fallbacks (headless CDP / older embeds)
    on(this.canvas, 'mousedown', (e) => beginSpray(e.clientX, e.clientY, 'mouse', e.button, e.shiftKey));
    on(this.canvas, 'mousemove', (e) => movePointer(e.clientX, e.clientY));
    on(this.canvas, 'mouseup', () => endPointer('mouse'));

    // Touch spray button
    this._sprayBtnHeld = false;
    const sprayDown = (e) => {
      e.preventDefault();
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
    if (this.completed) on = false;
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

  _syncUI() {
    const def = OBJECT_DEFS[this.save.objectIndex % OBJECT_DEFS.length];
    this.ui.setState({
      money: this.save.money,
      objectName: def.name,
      cleanPercent: this.wash.cleanPercent,
      muted: this.save.muted,
      radiusLevel: this.save.radiusLevel,
      pressureLevel: this.save.pressureLevel,
      soap: this.save.soap,
      turboActive: this.wash.isTurboActive(),
    });
  }

  _maybeShowRetention() {
    const bonus = computeRetentionBonus(this.save);
    if (!bonus) {
      // No reward path already touched lastVisit inside computeRetentionBonus.
      PlatformSDK.save(this.save);
      return;
    }
    // Keep original lastVisit until claim/dismiss so mark() owns the stamp.
    this._pendingRetentionMark = bonus.mark.bind(bonus);
    this._delay(400, () => {
      if (this._disposed) return;
      this.ui.showBonus({
        title: bonus.title,
        sub: bonus.sub,
        amount: bonus.amount,
      });
    });
  }

  claimBonus(amount) {
    if (this._pendingRetentionMark) {
      this._pendingRetentionMark();
      this._pendingRetentionMark = null;
    } else {
      this.save.lastVisit = Date.now();
    }
    this.save.money += amount;
    this.audio.playCoin();
    this.ui.toast(`Получено $${amount}`);
    this.ui.floatMoney(amount, window.innerWidth * 0.5, window.innerHeight * 0.35);
    this._syncUI();
    this.persist(true);
  }

  dismissBonus() {
    // Closing without claim still advances lastVisit so persist isn't blocked.
    this._pendingRetentionMark = null;
    this.save.lastVisit = Date.now();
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
    this.save.objectIndex = index % OBJECT_DEFS.length;
    const def = OBJECT_DEFS[this.save.objectIndex];
    const root = createWashObject(def.id);
    this.currentRoot = root;
    this.scene.add(root);
    this.wash.attachTarget(root);
    this.cancelSpawn = animateSpawn(root, first ? 0.7 : 0.55);
    this.shake = 0.08;
    this._syncUI();
    this.persist(false);
  }

  buyUpgrade(id, price) {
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

    this.audio.playBuy();
    this.ui.toast('Улучшение куплено!');
    this._spawnBuySparks();
    this._applyUpgradesToWash();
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
    this.audio.playClick();
    const ok = await PlatformSDK.showRewarded('turbo_nozzle');
    if (!ok) {
      this.ui.toast('Реклама недоступна');
      return;
    }
    this.wash.activateTurbo(60000);
    this._wasTurbo = true;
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

  _awardPercents(n) {
    if (n <= 0) return;
    const def = OBJECT_DEFS[this.save.objectIndex % OBJECT_DEFS.length];
    const gain = Math.round(n * def.rewardPerPercent * MONEY_PER_PERCENT_BASE);
    this.save.money += gain;
    this.save.totalCleaned = (this.save.totalCleaned || 0) + n;
    this.audio.playCoin();
    this.ui.floatMoney(gain, this.pointerClient.x, this.pointerClient.y);
    this.shake = Math.min(0.25, this.shake + 0.015 * n);
  }

  _checkComplete() {
    if (this.completed || this.wash.cleanPercent < 100) return;
    this.completed = true;
    this._setSpray(false);
    this.audio.playWin();
    this.shake = 0.28;

    const nextIndex = (this.save.objectIndex + 1) % OBJECT_DEFS.length;
    const nextName = OBJECT_DEFS[nextIndex].name;
    this.ui.showComplete(nextName);
    this.persist(true);

    // Soft interstitial every full cycle
    const showAd = nextIndex === 0;
    this._delay(1400, async () => {
      if (this._disposed) return;
      if (showAd) await PlatformSDK.showInterstitial('object_cycle');
      if (this._disposed) return;
      this.spawnObject(nextIndex);
    });
  }

  persist(force) {
    // Don't stamp lastVisit while a retention bonus is waiting to be claimed,
    // or offline away-time would be wiped by the next autosave.
    if (!this._pendingRetentionMark) {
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

    // Aim washer slightly toward pointer
    if (this.washer) {
      const tx = THREE.MathUtils.clamp(this.wash.pointer.x, -1, 1);
      const ty = THREE.MathUtils.clamp(this.wash.pointer.y, -1, 1);
      this.washer.rotation.x = 0.15 - ty * 0.25;
      this.washer.rotation.y = 0.15 + tx * 0.35;
      if (this.wash.spraying) {
        this.washer.position.z = -0.55 + Math.sin(performance.now() * 0.04) * 0.01;
      }
    }
  }

  _loop = () => {
    if (this._disposed) return;
    this._raf = requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, this.clock.getDelta());

    if (this.currentRoot?.userData?.rotor) {
      this.currentRoot.userData.rotor.rotation.y += dt * (this.wash.spraying ? 8 : 1.5);
    }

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
      // Autosave occasionally while earning
      if (Math.floor(this.save.totalCleaned) % 5 === 0) this.persist(false);
    } else if (Math.abs((result.cleanPercent || 0) - (this.ui.state?.cleanPercent || 0)) >= 0.2) {
      this._syncUI();
    }

    if (result.hitPoint && this.wash.spraying) {
      this.shake = Math.max(this.shake, 0.035);
    }

    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
    this._checkComplete();
  };

  dispose() {
    this._disposed = true;
    cancelAnimationFrame(this._raf);
    this._clearTimers();
    this._setSpray(false);
    this.audio.dispose();
    this.ui?.dispose();
    this.wash?.dispose();
    if (this.cancelSpawn) this.cancelSpawn();
    if (this.currentRoot) disposeObject(this.currentRoot);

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

// Debug / QA hook (safe no-op in production if unused)
window.__powerwash = game;

// HMR / navigation safety
window.addEventListener('pagehide', () => {
  // Keep save; avoid full dispose on bfcache quirks in some embeds
  game.persist(false);
});
