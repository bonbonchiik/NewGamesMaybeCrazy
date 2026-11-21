import * as THREE from 'three';
import { Level, TOWER_HEIGHT, FINISH_Y } from './level.js';
import { BotCrowd } from './bots.js';
import { UIController, PlatformSDK, ECONOMY } from './ui.js';
import { createCharacterMesh, animateCharacter, createCrateMesh, createGemMesh } from './models.js';

const COYOTE_TIME = 0.15;
const MOVE_SPEED = 9.5;
const ACCEL = 18;
const JUMP_V = 11.2;
const DOUBLE_JUMP_V = 10.2;
const GRAVITY = 28;
const PLAYER_RADIUS = 0.45;
const PLAYER_HALF = 0.45;

const keys = new Set();
let pointerLocked = false;

function isMobileDevice() {
  return window.matchMedia('(hover: none), (pointer: coarse)').matches
    || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

class ParticleBurst {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
    this.geo = new THREE.SphereGeometry(0.08, 6, 6);
  }

  spawn(position, color = 0xffe27a, count = 12) {
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.position.copy(position);
      mesh.position.y += 0.4;
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        2 + Math.random() * 5,
        (Math.random() - 0.5) * 6,
      );
      this.scene.add(mesh);
      this.items.push({ mesh, mat, vel, life: 0.55 + Math.random() * 0.25 });
    }
  }

  fireworks(position, count = 48) {
    const colors = [0xffe27a, 0x2ee6a6, 0x3db8ff, 0xff6b4a, 0xc77dff, 0xffffff];
    for (let i = 0; i < count; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 1,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.position.copy(position);
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 14,
        4 + Math.random() * 10,
        (Math.random() - 0.5) * 14,
      );
      this.scene.add(mesh);
      this.items.push({ mesh, mat, vel, life: 0.9 + Math.random() * 0.4 });
    }
  }

  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i -= 1) {
      const p = this.items[i];
      p.life -= dt;
      p.vel.y -= 12 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mat.opacity = Math.max(0, p.life * 1.5);
      p.mesh.scale.setScalar(Math.max(0.05, p.life * 1.8));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.items.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const p of this.items) {
      this.scene.remove(p.mesh);
      p.mat.dispose();
    }
    this.items.length = 0;
    this.geo.dispose();
  }
}

class TrailSystem {
  constructor(scene) {
    this.scene = scene;
    this.points = [];
    this.color = null;
    this.geo = new THREE.SphereGeometry(0.12, 6, 6);
    this._accum = 0;
  }

  setColor(hex) {
    this.color = hex ? new THREE.Color(hex) : null;
  }

  update(dt, position, moving) {
    if (!this.color || !moving) {
      this._decay(dt * 2);
      return;
    }
    this._accum += dt;
    if (this._accum < 0.04) {
      this._decay(dt);
      return;
    }
    this._accum = 0;
    const mat = new THREE.MeshBasicMaterial({
      color: this.color,
      transparent: true,
      opacity: 0.7,
    });
    const mesh = new THREE.Mesh(this.geo, mat);
    mesh.position.copy(position);
    mesh.position.y -= 0.1;
    this.scene.add(mesh);
    this.points.push({ mesh, mat, life: 0.45 });
    this._decay(dt);
  }

  _decay(dt) {
    for (let i = this.points.length - 1; i >= 0; i -= 1) {
      const p = this.points[i];
      p.life -= dt;
      p.mat.opacity = Math.max(0, p.life * 1.5);
      p.mesh.scale.setScalar(Math.max(0.05, p.life * 2));
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mat.dispose();
        this.points.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const p of this.points) {
      this.scene.remove(p.mesh);
      p.mat.dispose();
    }
    this.points.length = 0;
    this.geo.dispose();
  }
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.isMobile = isMobileDevice();
    this.state = 'menu';
    this.raf = 0;
    this.clock = new THREE.Clock();
    this.time = 0;
    this.listeners = [];
    this.timers = new Set();
    this.joystick = { active: false, x: 0, y: 0, id: null };
    this.look = { yaw: 0, pitch: 0.28, dragging: false, lx: 0, ly: 0, id: null };
    this.shake = 0;
    this.pendingHeightCoins = 0;
    this.lastCoinHeight = 0;
    this.runCoins = 0;
    this.runXp = 0;
    this.runJumps = 0;
    this.runBounces = 0;
    this.runSurvive = 0;
    this.eventTimer = 50;
    this.goldRushLeft = 0;
    this.paused = false;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 240);
    this.camera.position.set(0, 5, 12);

    this.level = null;
    this.bots = null;
    this.player = null;
    this.particles = new ParticleBurst(this.scene);
    this.trail = new TrailSystem(this.scene);

    this.ui = new UIController({
      onPlay: () => this.startRound(),
      onRetry: () => this.startRound(),
      onMenu: () => this.toMenu(),
      onEquip: (eq) => this.applyEquip(eq),
      onRevive: () => this.revivePlayer(),
      onJetpack: () => this.activateJetpack(),
      onAdStart: (placement) => this.onAdStart(placement),
      onAdEnd: (placement, info) => this.onAdEnd(placement, info),
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onQuality: (q) => this.applyQuality(q),
      onLevelUp: (level, reward) => this.onLevelUp(level, reward),
      onLevelUpPause: () => this.onLevelUpPause(),
      onLevelUpResume: () => this.onLevelUpResume(),
    });

    this.applyQuality(this.ui.save.graphicsQuality || 'high');
    this._bindGlobal();
    this._preventBrowserChrome();

    PlatformSDK.init().then(() => {
      this._ensureMenuWorld();
      this.ui.showMenu();
      this.ui.maybeShowRetention();
    });

    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
  }

  applyQuality(q) {
    const high = q !== 'low';
    this.highQuality = high;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = high;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.antialias = high;
  }

  _addListener(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this.listeners.push({ target, type, fn, opts });
  }

  _setTimeout(fn, ms) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  _clearAllTimers() {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers.clear();
  }

  _preventBrowserChrome() {
    this._addListener(this.canvas, 'contextmenu', (e) => e.preventDefault());
    this._addListener(document, 'contextmenu', (e) => {
      if (e.target === this.canvas || this.canvas.contains(e.target)) e.preventDefault();
    });
    this._addListener(document, 'selectstart', (e) => {
      if (e.target === this.canvas) e.preventDefault();
    });
  }

  _bindGlobal() {
    this._addListener(window, 'resize', () => this._onResize());
    this._addListener(window, 'keydown', (e) => {
      keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.code === 'Escape') {
        if (this._levelUpPaused || !this.ui.els.levelup?.classList.contains('hidden')) {
          // Free the cursor / dismiss level-up instead of opening the pause menu.
          this.ui.els.levelup?.classList.add('hidden');
          this.clearLevelUpPause();
        } else if (this.state === 'playing') {
          this.pauseGame();
        } else if (this.state === 'paused') {
          this.resumeGame();
        }
      }
      if (this.state === 'playing' && !this._levelUpPaused && (e.code === 'Space' || e.code.startsWith('Key'))) {
        this.ui.completeOnboarding();
      }
      if (this.state === 'playing' && !this._levelUpPaused && e.code === 'Space') this._requestJump();
    });
    this._addListener(window, 'keyup', (e) => keys.delete(e.code));

    this._addListener(this.canvas, 'mousedown', (e) => {
      if (this.state !== 'playing' || this.isMobile || this._levelUpPaused || this.paused) return;
      if (e.button === 0) this.canvas.requestPointerLock?.();
    });
    this._addListener(document, 'pointerlockchange', () => {
      pointerLocked = document.pointerLockElement === this.canvas;
    });
    this._addListener(document, 'mousemove', (e) => {
      if (this.state !== 'playing') return;
      if (pointerLocked) {
        this.look.yaw -= e.movementX * 0.0025;
        this.look.pitch = THREE.MathUtils.clamp(this.look.pitch - e.movementY * 0.002, -0.2, 1.1);
      }
    });

    this._addListener(this.canvas, 'pointerdown', (e) => {
      if (this.state !== 'playing') return;
      if (this.isMobile && e.clientX < window.innerWidth * 0.45) return;
      this.look.dragging = true;
      this.look.id = e.pointerId;
      this.look.lx = e.clientX;
      this.look.ly = e.clientY;
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this._addListener(this.canvas, 'pointermove', (e) => {
      if (!this.look.dragging || e.pointerId !== this.look.id) return;
      const dx = e.clientX - this.look.lx;
      const dy = e.clientY - this.look.ly;
      this.look.lx = e.clientX;
      this.look.ly = e.clientY;
      this.look.yaw -= dx * 0.005;
      this.look.pitch = THREE.MathUtils.clamp(this.look.pitch - dy * 0.004, -0.2, 1.1);
    });
    const endLook = (e) => {
      if (e.pointerId === this.look.id) {
        this.look.dragging = false;
        this.look.id = null;
      }
    };
    this._addListener(this.canvas, 'pointerup', endLook);
    this._addListener(this.canvas, 'pointercancel', endLook);

    this._bindJoystick();
    this._bindJumpButton();
  }

  _bindJoystick() {
    const zone = document.getElementById('joystick-zone');
    const knob = document.getElementById('joystick-knob');
    if (!zone || !knob) return;
    const max = 42;
    const setKnob = (x, y) => { knob.style.transform = `translate(${x}px, ${y}px)`; };

    this._addListener(zone, 'pointerdown', (e) => {
      this.joystick.active = true;
      this.joystick.id = e.pointerId;
      zone.setPointerCapture?.(e.pointerId);
      this.ui.completeOnboarding();
      this._moveJoystick(e, zone, max, setKnob);
    });
    this._addListener(zone, 'pointermove', (e) => {
      if (!this.joystick.active || e.pointerId !== this.joystick.id) return;
      this._moveJoystick(e, zone, max, setKnob);
    });
    const end = (e) => {
      if (e.pointerId !== this.joystick.id) return;
      this.joystick.active = false;
      this.joystick.x = 0;
      this.joystick.y = 0;
      this.joystick.id = null;
      setKnob(0, 0);
    };
    this._addListener(zone, 'pointerup', end);
    this._addListener(zone, 'pointercancel', end);
  }

  _moveJoystick(e, zone, max, setKnob) {
    const rect = zone.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = e.clientX - cx;
    let dy = e.clientY - cy;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, max);
    dx = (dx / len) * clamped;
    dy = (dy / len) * clamped;
    this.joystick.x = dx / max;
    this.joystick.y = dy / max;
    setKnob(dx, dy);
  }

  _bindJumpButton() {
    const btn = document.getElementById('jump-btn');
    if (!btn) return;
    this._addListener(btn, 'pointerdown', (e) => {
      e.preventDefault();
      this.ui.completeOnboarding();
      this._requestJump();
    });
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  applyEquip(eq) {
    if (!this.player) return;
    // Rebuild cosmetics cheaply by tinting / swapping via recreate is heavy;
    // tint body and trail/aura colors.
    if (this.player.root?.userData?.bodyMat && eq.skin?.color) {
      this.player.root.userData.bodyMat.color.set(eq.skin.color);
    }
    this.trail.setColor(eq.trail?.color || null);
  }

  onLevelUp(level, reward) {
    const pos = this.player?.mesh?.position?.clone?.()
      || this.camera.position.clone().add(new THREE.Vector3(0, -2, -6));
    this.particles.fireworks(pos, 56);
    void level;
    void reward;
  }

  clearLevelUpPause() {
    const wasLevelUp = this._levelUpPaused;
    this._levelUpPaused = false;
    // Only unfreeze the sim if we are still in an active round and not in the pause menu.
    if (wasLevelUp && this.state === 'playing') {
      this.paused = false;
      this.clock.getDelta();
    }
  }

  onLevelUpPause() {
    if (this.state === 'playing' || this.state === 'paused') {
      this._levelUpPaused = true;
      this.paused = true;
      if (document.pointerLockElement) document.exitPointerLock?.();
      pointerLocked = false;
      this.clock.getDelta();
    }
  }

  onLevelUpResume() {
    this.clearLevelUpPause();
    // Do not re-lock the pointer automatically — next canvas click will.
  }

  _grantCoins(amount, opts) {
    const res = this.ui.addCoins(amount, opts);
    this.runCoins += res.coins || 0;
    this.runXp += res.xp || 0;
    this.ui.bumpQuest('runCoins', this.runCoins, true);
    return res;
  }

  _disposeRound() {
    this._clearAllTimers();
    if (document.pointerLockElement) document.exitPointerLock?.();
    pointerLocked = false;
    keys.clear();
    this.joystick.active = false;
    this.joystick.x = 0;
    this.joystick.y = 0;
    this.ui.coinMultiplier = 1;
    this.goldRushLeft = 0;

    if (this.player) {
      this.scene.remove(this.player.mesh);
      this.player = null;
    }
    if (this.bots) {
      this.bots.dispose();
      this.bots = null;
    }
    if (this.level) {
      this.level.dispose();
      this.level = null;
    }
    this.particles.dispose();
    this.particles = new ParticleBurst(this.scene);
    this.trail.dispose();
    this.trail = new TrailSystem(this.scene);
  }

  _ensureMenuWorld() {
    if (this.level) return;
    const theme = this.ui.getEquipped().theme?.id || 'classic';
    this.level = new Level(this.scene, theme, { highQuality: this.highQuality });
    this.bots = new BotCrowd(this.scene, this.level, this.highQuality ? 12 : 8);
    // Freeze lava for menu ambience
    this.level.lavaSpeed = 0;
    this.level.lavaAccel = 0;
  }

  toMenu() {
    PlatformSDK.gameplayStop();
    this.state = 'menu';
    this.paused = false;
    this._disposeRound();
    this._ensureMenuWorld();
    this.ui.hidePause();
    this.ui.showMenu();
  }

  pauseGame() {
    if (this.state !== 'playing') return;
    // Dismiss level-up if it is open so its pause flag cannot stick after resume.
    this.ui.els.levelup?.classList.add('hidden');
    this._levelUpPaused = false;
    this.state = 'paused';
    this.paused = true;
    if (document.pointerLockElement) document.exitPointerLock?.();
    pointerLocked = false;
    PlatformSDK.gameplayStop();
    this.ui.showPause();
  }

  resumeGame() {
    if (this.state !== 'paused') return;
    this.ui.els.levelup?.classList.add('hidden');
    this._levelUpPaused = false;
    this.state = 'playing';
    this.paused = false;
    this.clock.getDelta();
    PlatformSDK.gameplayStart();
    this.ui.hidePause();
    this.ui.showHud(this.isMobile);
    this.ui.showAds({ revive: false, jetpack: !this.player?.jetpackAdUsed });
  }

  onAdStart() {
    this.paused = true;
    this._clearAllTimers();
    this.clock.getDelta();
    PlatformSDK.gameplayStop();
  }

  onAdEnd(placement, info = {}) {
    this.paused = false;
    this.clock.getDelta();
    if (this.state === 'downed' && !info.rewarded) this._armDownedTimer();
    if (this.state === 'playing') PlatformSDK.gameplayStart();
  }

  _armDownedTimer() {
    this._clearAllTimers();
    this._setTimeout(() => {
      if (this.state === 'downed') this._endRound(false);
    }, 8000);
  }

  async startRound() {
    PlatformSDK.gameplayStop();
    this._disposeRound();
    this.paused = false;
    this.time = 0;
    this.clock.start();
    this.shake = 0;
    this.pendingHeightCoins = 0;
    this.lastCoinHeight = 0;
    this.runCoins = 0;
    this.runXp = 0;
    this.runJumps = 0;
    this.runBounces = 0;
    this.runSurvive = 0;
    this.eventTimer = 12 + Math.random() * 8;
    this.goldRushLeft = 0;
    this.look.yaw = 0;
    this.look.pitch = 0.28;
    this.ui.touchVisit();
    this.ui.coinMultiplier = 1;
    this._levelUpPaused = false;
    this.ui.resetRunQuestProgress();

    const eq = this.ui.getEquipped();
    this.level = new Level(this.scene, eq.theme.id, { highQuality: this.highQuality });
    this.bots = new BotCrowd(this.scene, this.level, 20);
    this._createPlayer();
    this.applyEquip(eq);

    this.state = 'playing';
    this.ui.showHud(this.isMobile);
    this.ui.showOnboarding(this.isMobile);
    this.ui.showAds({ revive: false, jetpack: true });
    this.player.jetpackAdUsed = false;
    this.ui.save.runs = (this.ui.save.runs || 0) + 1;
    this.ui.bumpQuest('runs', this.ui.save.runs, true);
    this.ui.persist();
    PlatformSDK.gameplayStart();
    this.ui.audio.resume();
  }

  _createPlayer() {
    const eq = this.ui.getEquipped();
    const root = createCharacterMesh(eq.skin.color, {
      hat: eq.hat,
      aura: eq.aura,
      detailed: true,
    });
    const spawn = this.level.getSpawnPoint();
    root.position.copy(spawn);
    root.scale.setScalar(0.01);
    this.scene.add(root);

    this.player = {
      mesh: root,
      root,
      vel: new THREE.Vector3(),
      onGround: false,
      jumpsLeft: 2,
      coyote: 0,
      alive: true,
      finished: false,
      heightBest: 0,
      jetpackLeft: 0,
      reviveUsed: false,
      spawnT: 0,
      wishJump: false,
      jetpackAdUsed: false,
    };
    this.trail.setColor(eq.trail?.color || null);
  }

  _requestJump() {
    if (this.state !== 'playing' || !this.player?.alive || this.player.finished) return;
    this.player.wishJump = true;
  }

  _tryJump() {
    const p = this.player;
    if (!p || !p.wishJump) return;
    p.wishJump = false;

    if (p.onGround || p.coyote > 0) {
      p.vel.y = JUMP_V;
      p.onGround = false;
      p.coyote = 0;
      p.jumpsLeft = 1;
      this.ui.audio.jump();
      this.shake = Math.max(this.shake, 0.12);
      this.runJumps += 1;
      this.ui.save.totalJumps = (this.ui.save.totalJumps || 0) + 1;
      this.ui.bumpQuest('jumps', 1);
      this.ui.addXp(ECONOMY.xpPerJump);
      this.runXp += ECONOMY.xpPerJump;
      return;
    }
    if (p.jumpsLeft > 0) {
      p.vel.y = DOUBLE_JUMP_V;
      p.jumpsLeft = 0;
      this.ui.audio.jump();
      this.particles.spawn(p.mesh.position, 0x7af0ff, 10);
      this.shake = Math.max(this.shake, 0.16);
      this.runJumps += 1;
      this.ui.bumpQuest('jumps', 1);
      this.ui.addXp(ECONOMY.xpPerJump);
      this.runXp += ECONOMY.xpPerJump;
    }
  }

  activateJetpack() {
    const p = this.player;
    if (!p) return;
    if (!p.alive) {
      p.alive = true;
      p.mesh.visible = true;
      p.mesh.position.y = Math.max(this.level.lavaHeight + 5, p.heightBest * 0.7, 3);
      p.vel.set(0, 10, 0);
      this.state = 'playing';
      this.ui.showHud(this.isMobile);
      this.ui.hideAds();
      this._clearAllTimers();
      PlatformSDK.gameplayStart();
    }
    p.jetpackLeft = 5;
    p.jetpackAdUsed = true;
    this.ui.audio.jetpack();
    this.ui.toast('Реактивный ранец 5с!');
    this.particles.spawn(p.mesh.position, 0x3db8ff, 16);
    this.shake = 0.22;
    if (this.state === 'playing') this.ui.showAds({ revive: false, jetpack: false });
  }

  revivePlayer() {
    const p = this.player;
    if (!p || p.reviveUsed) return;
    this._clearAllTimers();
    p.reviveUsed = true;
    p.alive = true;
    p.finished = false;
    const safeY = Math.max(this.level.lavaHeight + 4, p.heightBest * 0.85, 2);
    let best = null;
    for (const plat of this.level.platforms) {
      if (!plat.active || !plat.solidFlag) continue;
      const top = plat.baseY + plat.h * 0.5;
      if (top < this.level.lavaHeight + 2) continue;
      const score = -Math.abs(top - safeY);
      if (!best || score > best.score) best = { plat, score, top };
    }
    if (best) {
      p.mesh.position.set(best.plat.mesh.position.x, best.top + PLAYER_HALF + 0.05, best.plat.mesh.position.z);
    } else {
      p.mesh.position.set(0, safeY, 0);
    }
    p.vel.set(0, 6, 0);
    p.jumpsLeft = 2;
    p.mesh.visible = true;
    this.state = 'playing';
    this.ui.showHud(this.isMobile);
    this.ui.hideAds();
    this.ui.toast('Воскрешение!');
    this.ui.audio.buy();
    this.particles.spawn(p.mesh.position, 0x2ee6a6, 18);
    this.shake = 0.25;
    PlatformSDK.gameplayStart();
  }

  _inputVector() {
    let x = 0;
    let z = 0;
    if (this.isMobile || this.joystick.active) {
      x += this.joystick.x;
      z += this.joystick.y;
    }
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    return { x, z, moving: len > 0.05 };
  }

  _updatePlayer(dt) {
    const p = this.player;
    if (!p || !p.alive) return;

    p.spawnT += dt;
    if (p.mesh.scale.x < 0.99) {
      const t = Math.min(1, p.spawnT / 0.3);
      const e = 1 - (1 - t) ** 3;
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(0.01, 1, e));
    }

    this._tryJump();
    const input = this._inputVector();
    if (input.moving) this.ui.completeOnboarding();

    const yaw = this.look.yaw;
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3()
      .addScaledVector(right, input.x)
      .addScaledVector(forward, -input.z);
    if (wish.lengthSq() > 0) wish.normalize();

    const targetX = wish.x * MOVE_SPEED;
    const targetZ = wish.z * MOVE_SPEED;
    const a = 1 - Math.exp(-ACCEL * dt);
    p.vel.x = THREE.MathUtils.lerp(p.vel.x, targetX, a);
    p.vel.z = THREE.MathUtils.lerp(p.vel.z, targetZ, a);

    if (p.jetpackLeft > 0) {
      p.jetpackLeft = Math.max(0, p.jetpackLeft - dt);
      p.vel.y = Math.max(p.vel.y, 8.5);
      if (Math.random() < 0.4) {
        this.particles.spawn(
          p.mesh.position.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, -0.3, (Math.random() - 0.5) * 0.3)),
          0x3db8ff,
          2,
        );
      }
      this.shake = Math.max(this.shake, 0.08);
    } else {
      p.vel.y -= GRAVITY * dt;
    }

    const prevY = p.mesh.position.y;
    p.mesh.position.x += p.vel.x * dt;
    p.mesh.position.y += p.vel.y * dt;
    p.mesh.position.z += p.vel.z * dt;

    const feet = { x: p.mesh.position.x, y: p.mesh.position.y - PLAYER_HALF, z: p.mesh.position.z };
    const support = this.level.querySupport(feet, PLAYER_RADIUS, prevY - PLAYER_HALF, p.vel.y);

    if (support) {
      p.mesh.position.y = support.y + PLAYER_HALF;
      if (support.bounce > 0) {
        p.vel.y = support.bounce;
        p.onGround = false;
        p.jumpsLeft = 2;
        this.ui.audio.bounce();
        this.particles.spawn(p.mesh.position, 0xffe27a, 14);
        this.shake = Math.max(this.shake, 0.28);
        this.level.markStepped(support.platform, this.time);
        this.runBounces += 1;
        this.ui.bumpQuest('bounces', 1);
      } else {
        if (!p.onGround && p.vel.y < -2) this.ui.audio.land();
        p.vel.y = Math.max(0, p.vel.y);
        p.onGround = true;
        p.jumpsLeft = 2;
        p.coyote = COYOTE_TIME;
        this.level.markStepped(support.platform, this.time);
      }
      if (support.tangential) {
        p.vel.x += support.tangential.x * dt * 1.4;
        p.vel.z += support.tangential.z * dt * 1.4;
        this.shake = Math.max(this.shake, 0.2);
        this.ui.audio.hurt();
      }
    } else {
      p.onGround = false;
      p.coyote = Math.max(0, p.coyote - dt);
    }

    if (input.moving && (Math.abs(p.vel.x) + Math.abs(p.vel.z)) > 0.2) {
      p.mesh.rotation.y = Math.atan2(p.vel.x, p.vel.z);
    }
    animateCharacter(p.mesh, this.time, input.moving || p.jetpackLeft > 0, 1);

    p.heightBest = Math.max(p.heightBest, p.mesh.position.y);
    this._awardHeightCoins(p.heightBest);
    this.ui.bumpQuest('height', Math.floor(p.heightBest), true);
    this.trail.update(dt, p.mesh.position, input.moving || p.jetpackLeft > 0);
    this._collectPickups();

    if (p.mesh.position.y >= FINISH_Y + 0.2) {
      this._endRound(true);
      return;
    }
    if (this.level.isInLava(p.mesh.position.y - PLAYER_HALF)) this._onPlayerLava();
  }

  _awardHeightCoins(height) {
    const meters = Math.floor(height);
    if (meters > this.lastCoinHeight) {
      const gained = (meters - this.lastCoinHeight) * ECONOMY.coinsPerMeter;
      this.lastCoinHeight = meters;
      this.pendingHeightCoins += gained;
      if (this.pendingHeightCoins >= 5 || meters % 10 === 0) {
        const grant = this.pendingHeightCoins;
        this.pendingHeightCoins = 0;
        this._grantCoins(grant, { float: true });
        this.particles.spawn(this.player.mesh.position, 0xffe27a, 6);
      }
      this.ui.addXp(ECONOMY.xpPerMeter);
      this.runXp += ECONOMY.xpPerMeter;
    }
  }

  _collectPickups() {
    const p = this.player;
    if (!p || !this.level) return;
    for (const pickup of this.level.pickups) {
      if (!pickup.active) continue;
      const dx = pickup.mesh.position.x - p.mesh.position.x;
      const dy = pickup.mesh.position.y - p.mesh.position.y;
      const dz = pickup.mesh.position.z - p.mesh.position.z;
      if (dx * dx + dy * dy + dz * dz > pickup.radius * pickup.radius) continue;

      this.level.removePickup(pickup);
      if (pickup.type === 'crate') {
        this._grantCoins(40 + Math.floor(Math.random() * 35), { float: true, reason: 'ящик' });
        this.ui.save.totalCrates = (this.ui.save.totalCrates || 0) + 1;
        this.ui.bumpQuest('crates', 1);
        this.particles.fireworks(pickup.mesh.position, 28);
        this.ui.toast('Золотой ящик!');
      } else if (pickup.type === 'gem') {
        this._grantCoins(25 + Math.floor(Math.random() * 20), { float: true, reason: 'гем' });
        this.ui.addXp(20);
        this.runXp += 20;
        this.ui.save.totalGems = (this.ui.save.totalGems || 0) + 1;
        this.ui.bumpQuest('gems', 1);
        this.particles.spawn(pickup.mesh.position, 0x7af0ff, 18);
        this.ui.toast('Редкий гем!');
      }
      this.shake = Math.max(this.shake, 0.2);
    }
  }

  _updateEvents(dt) {
    if (this.goldRushLeft > 0) {
      this.goldRushLeft = Math.max(0, this.goldRushLeft - dt);
      this.ui.coinMultiplier = this.goldRushLeft > 0 ? 2 : 1;
    }

    this.eventTimer -= dt;
    if (this.eventTimer > 0) return;
    this.eventTimer = 45 + Math.random() * 15;

    const roll = Math.random();
    if (roll < 0.34) this._triggerGoldRush();
    else if (roll < 0.67) this._spawnCrate();
    else this._spawnGem();
  }

  _triggerGoldRush() {
    this.goldRushLeft = 20;
    this.ui.coinMultiplier = 2;
    this.ui.save.totalGoldRush = (this.ui.save.totalGoldRush || 0) + 1;
    this.ui.bumpQuest('goldRush', 1);
    this.ui.showEventBanner('✦ ЗОЛОТАЯ ЛИХОРАДКА · x2 монеты 20с');
    if (this.player) this.particles.fireworks(this.player.mesh.position, 24);
  }

  _spawnCrate() {
    if (!this.level || !this.player) return;
    const y = this.player.mesh.position.y + 8 + Math.random() * 10;
    const angle = Math.random() * Math.PI * 2;
    const r = 3 + Math.random() * 5;
    const mesh = createCrateMesh();
    this.level.addPickup(mesh, 'crate', this.player.mesh.position.x + Math.cos(angle) * r, y, this.player.mesh.position.z + Math.sin(angle) * r);
    this.ui.showEventBanner('◆ ЗОЛОТОЙ ЯЩИК падает с неба!');
  }

  _spawnGem() {
    if (!this.level || !this.player) return;
    // Prefer a nearby platform above the player
    let plat = null;
    for (const p of this.level.platforms) {
      if (!p.active || !p.solidFlag) continue;
      if (p.baseY > this.player.mesh.position.y + 2 && p.baseY < this.player.mesh.position.y + 18) {
        plat = p;
        break;
      }
    }
    const mesh = createGemMesh();
    if (plat) {
      this.level.addPickup(mesh, 'gem', plat.mesh.position.x, plat.baseY + 1.4, plat.mesh.position.z);
    } else {
      this.level.addPickup(
        mesh,
        'gem',
        this.player.mesh.position.x + (Math.random() - 0.5) * 6,
        this.player.mesh.position.y + 6,
        this.player.mesh.position.z + (Math.random() - 0.5) * 6,
      );
    }
    this.ui.showEventBanner('◆ Редкий ГЕМ появился на башне!');
  }

  _onPlayerLava() {
    const p = this.player;
    if (!p.alive) return;
    p.alive = false;
    p.vel.set(0, 0, 0);
    p.mesh.visible = false;
    this.ui.audio.hurt();
    this.shake = 0.45;
    this.particles.spawn(p.mesh.position.clone().setY(this.level.lavaHeight + 1), 0xff4d18, 20);
    PlatformSDK.gameplayStop();

    if (!p.reviveUsed) {
      this.state = 'downed';
      this.ui.showAds({ revive: true, jetpack: true });
      this.ui.toast('Воскрешение или конец раунда');
      this._armDownedTimer();
    } else {
      this._endRound(false);
    }
  }

  _computePlace(playerY, finished) {
    const others = this.bots ? this.bots.getAliveHeights() : [];
    const me = finished ? TOWER_HEIGHT + 1 : playerY;
    let place = 1;
    for (const o of others) {
      const oy = o.finished ? TOWER_HEIGHT + 1 : o.y;
      if (oy > me + 0.01) place += 1;
    }
    return place;
  }

  _endRound(win) {
    if (this.state === 'result') return;
    this.state = 'result';
    PlatformSDK.gameplayStop();
    this.ui.hideAds();
    this._clearAllTimers();
    this.ui.coinMultiplier = 1;

    const p = this.player;
    if (this.pendingHeightCoins > 0) {
      this._grantCoins(this.pendingHeightCoins, { float: false });
      this.pendingHeightCoins = 0;
    }

    const height = p ? p.heightBest : 0;
    const place = this._computePlace(height, win);
    let bonus = 0;
    if (win) {
      bonus += ECONOMY.winBonus;
      this.ui.bumpQuest('finish', 1);
      this.ui.addXp(ECONOMY.xpFinish);
      this.runXp += ECONOMY.xpFinish;
    }
    if (place >= 1 && place <= 3) bonus += ECONOMY.placeBonus[place - 1] || 0;
    if (place <= 10) this.ui.bumpQuest('placeTop', place, true);

    const heightPay = Math.max(0, Math.floor(height) - this.lastCoinHeight);
    this._grantCoins(bonus + heightPay, {
      float: true,
      reason: win ? 'победа' : '',
    });
    this.lastCoinHeight = Math.floor(height);

    this.ui.save.bestHeight = Math.max(this.ui.save.bestHeight || 0, Math.floor(height));
    this.ui.persist();

    if (document.pointerLockElement) document.exitPointerLock?.();
    this.ui.showResult({
      win,
      height,
      place,
      coins: this.runCoins,
      xp: this.runXp,
    });
  }

  _updateCamera(dt) {
    if (this.state === 'menu' || this.state === 'result') {
      const t = this.time;
      this.camera.position.set(
        Math.sin(t * 0.14) * 16,
        7.5 + Math.sin(t * 0.1) * 1.4,
        Math.cos(t * 0.14) * 16,
      );
      this.camera.lookAt(0, 4.5 + Math.sin(t * 0.18) * 1.2, 0);
      return;
    }

    const p = this.player;
    if (!p) return;

    const dist = 7.8;
    const height = 2.85;
    const yaw = this.look.yaw;
    const pitch = this.look.pitch;
    const offset = new THREE.Vector3(
      Math.sin(yaw) * Math.cos(pitch) * dist,
      height + Math.sin(pitch) * dist * 0.7,
      Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    const target = p.mesh.position.clone().add(new THREE.Vector3(0, 0.95, 0));
    const desired = target.clone().add(offset);
    this.camera.position.lerp(desired, 1 - Math.exp(-9 * dt));

    if (this.shake > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.6;
      this.shake = Math.max(0, this.shake - dt * 1.8);
    }
    this.camera.lookAt(target);
  }

  _updateHud() {
    if (this.state !== 'playing' && this.state !== 'downed') return;
    const p = this.player;
    if (!p) return;
    const place = this._computePlace(p.mesh.position.y, p.finished);
    this.ui.updateHud({
      height: p.heightBest,
      place,
      lavaHeight: this.level.lavaHeight,
      lavaProgress: this.level.getProgress(),
      jetpackLeft: p.jetpackLeft,
      goldRushLeft: this.goldRushLeft,
    });
  }

  _loop() {
    this.raf = requestAnimationFrame(this._loop);
    if (this.paused && this.state !== 'menu') {
      this.clock.getDelta();
      this.renderer.render(this.scene, this.camera);
      return;
    }

    const dt = Math.min(0.05, this.clock.getDelta());
    this.time += dt;

    if (this.state === 'menu') {
      if (this.level) this.level.update(dt * 0.35, this.time);
      if (this.bots) this.bots.update(dt * 0.55, this.time, this.camera.position);
      this.particles.update(dt);
      this._updateCamera(dt);
    } else if (this.state === 'playing' || this.state === 'downed' || this.state === 'result') {
      if (this.level) this.level.update(dt, this.time);
      if (this.bots && this.state !== 'result') {
        this.bots.update(dt, this.time, this.player?.mesh?.position || null);
      }
      if (this.state === 'playing') {
        this.runSurvive += dt;
        this.ui.bumpQuest('survive', Math.floor(this.runSurvive), true);
        this._updatePlayer(dt);
        this._updateEvents(dt);
      }
      this.particles.update(dt);
      this._updateCamera(dt);
      this._updateHud();
    } else if (this.state === 'paused') {
      this._updateCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

const game = new Game();
window.__lavaObby = game;
