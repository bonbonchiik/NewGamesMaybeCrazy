import * as THREE from 'three';
import { WeaponSystem, WEAPON_DEFS } from './weapons.js';
import { EnemySystem } from './enemies.js';
import { UI } from './ui.js';
import { PlatformSDK } from './platform.js';
import { audio } from './audio.js';

const ARENA = 22;
const SKY = 0x8eb6d8;
const FOG = 0x9bb8d4;

class FX {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
  }

  reset() {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.material?.dispose?.();
    }
    this.particles.length = 0;
  }

  spawn(pos, color, count, speed, life, size = 0.12) {
    for (let i = 0; i < count; i++) {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(size, size, size),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }),
      );
      mesh.position.copy(pos);
      mesh.position.y += 0.5;
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * speed,
          Math.random() * speed * 0.8,
          (Math.random() - 0.5) * speed,
        ),
        life,
        max: life,
      });
    }
  }

  hitSparks(pos) {
    this.spawn(pos, 0xffffff, 6, 6, 0.35, 0.1);
  }

  deathBurst(pos, color) {
    this.spawn(pos, color, 14, 8, 0.5, 0.14);
  }

  coinBurst(pos) {
    this.spawn(pos, 0xffd700, 10, 5, 0.45, 0.1);
  }

  explosion(pos, radius) {
    this.spawn(pos, 0xff5a2a, 22, 12, 0.55, 0.18);
    this.spawn(pos, 0xffd166, 12, 8, 0.4, 0.12);
  }

  nuke(pos) {
    this.spawn(pos, 0xfff1a8, 40, 18, 0.8, 0.25);
    this.spawn(pos, 0xff5a2a, 30, 14, 0.7, 0.2);
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 12 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = Math.max(0, p.life / p.max);
      p.mesh.rotation.x += dt * 4;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }
}

class PickupSystem {
  constructor(scene) {
    this.scene = scene;
    this.items = [];
  }

  reset() {
    for (const it of this.items) this._dispose(it);
    this.items.length = 0;
  }

  _dispose(it) {
    this.scene.remove(it.mesh);
    it.mesh.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
  }

  spawnCoin(pos, amount) {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.08, 10),
      new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.7, roughness: 0.3, emissive: 0xaa7700, emissiveIntensity: 0.25 }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.position.copy(pos);
    mesh.position.y = 0.4;
    mesh.scale.setScalar(0.01);
    this.scene.add(mesh);
    this.items.push({ mesh, kind: 'coin', amount, pop: 0.25, bob: Math.random() * 6, alive: true });
  }

  spawnXp(pos, amount) {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      new THREE.MeshStandardMaterial({ color: 0x3ecf8e, emissive: 0x1a8f55, emissiveIntensity: 0.4 }),
    );
    mesh.position.copy(pos);
    mesh.position.y = 0.45;
    mesh.scale.setScalar(0.01);
    this.scene.add(mesh);
    this.items.push({ mesh, kind: 'xp', amount, pop: 0.25, bob: Math.random() * 6, alive: true });
  }

  update(dt, player, magnetR, onCollect) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      if (!it.alive) {
        this._dispose(it);
        this.items.splice(i, 1);
        continue;
      }
      if (it.pop > 0) {
        it.pop -= dt;
        const t = 1 - Math.max(0, it.pop) / 0.25;
        it.mesh.scale.setScalar(0.2 + 0.8 * Math.min(1, t));
      }
      it.bob += dt * 4;
      it.mesh.position.y = 0.4 + Math.sin(it.bob) * 0.12;
      it.mesh.rotation.z += dt * 2;

      const dx = player.x - it.mesh.position.x;
      const dz = player.z - it.mesh.position.z;
      const d2 = dx * dx + dz * dz;
      const pull = magnetR * magnetR;
      if (d2 < pull) {
        const d = Math.sqrt(d2) || 1;
        it.mesh.position.x += (dx / d) * 14 * dt;
        it.mesh.position.z += (dz / d) * 14 * dt;
      }
      if (d2 < 0.55) {
        it.alive = false;
        onCollect(it);
      }
    }
  }
}

function buildArena(scene) {
  const root = new THREE.Group();
  root.name = 'arena';

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA * 2 + 8, ARENA * 2 + 8),
    new THREE.MeshStandardMaterial({ color: 0x3d4450, roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  root.add(ground);

  // road cross
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x2a2e36, roughness: 0.9 });
  const roadX = new THREE.Mesh(new THREE.PlaneGeometry(ARENA * 2, 7), roadMat);
  roadX.rotation.x = -Math.PI / 2;
  roadX.position.y = 0.01;
  roadX.receiveShadow = true;
  const roadZ = new THREE.Mesh(new THREE.PlaneGeometry(7, ARENA * 2), roadMat.clone());
  roadZ.rotation.x = -Math.PI / 2;
  roadZ.position.y = 0.015;
  roadZ.receiveShadow = true;
  root.add(roadX, roadZ);

  // lane lines
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xe8d58b });
  for (let i = -ARENA + 2; i < ARENA; i += 3) {
    const lx = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.15), lineMat);
    lx.rotation.x = -Math.PI / 2;
    lx.position.set(i, 0.02, 0);
    const lz = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 1.4), lineMat);
    lz.rotation.x = -Math.PI / 2;
    lz.position.set(0, 0.02, i);
    root.add(lx, lz);
  }

  const buildingMat = [
    new THREE.MeshStandardMaterial({ color: 0x6b7c8e, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0x8a6d5b, roughness: 0.85 }),
    new THREE.MeshStandardMaterial({ color: 0x5c6b5a, roughness: 0.85 }),
  ];

  const placeBuilding = (x, z, w, h, d, mi) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), buildingMat[mi % 3]);
    m.position.set(x, h / 2, z);
    m.castShadow = true;
    m.receiveShadow = true;
    root.add(m);
  };

  // corner blocks
  placeBuilding(-14, -14, 8, 6, 8, 0);
  placeBuilding(14, -14, 7, 5, 7, 1);
  placeBuilding(-14, 14, 7, 7, 7, 2);
  placeBuilding(14, 14, 9, 5.5, 8, 0);
  placeBuilding(-18, 0, 4, 4, 10, 1);
  placeBuilding(18, 0, 4, 5, 10, 2);

  // barricades
  const wood = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
  const barricadePositions = [
    [5, 5], [-5, 5], [5, -5], [-5, -5], [8, 0], [-8, 0], [0, 8], [0, -8],
  ];
  for (const [x, z] of barricadePositions) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.1, 0.4), wood);
    b.position.set(x, 0.55, z);
    b.rotation.y = Math.random() * 0.4;
    b.castShadow = true;
    b.receiveShadow = true;
    root.add(b);
  }

  // crates decor
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xb08950 });
  for (let i = 0; i < 10; i++) {
    const s = 0.6 + Math.random() * 0.5;
    const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    const a = Math.random() * Math.PI * 2;
    const r = 6 + Math.random() * 10;
    c.position.set(Math.cos(a) * r, s / 2, Math.sin(a) * r);
    if (Math.abs(c.position.x) < 3.5 && Math.abs(c.position.z) < 3.5) continue;
    c.castShadow = true;
    c.receiveShadow = true;
    root.add(c);
  }

  // lamps
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x333333 });
  const lampPositions = [[10, 10], [-10, 10], [10, -10], [-10, -10], [0, 12], [0, -12]];
  lampPositions.forEach(([x, z], i) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 6), poleMat);
    pole.position.set(x, 1.6, z);
    pole.castShadow = true;
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xffe0a0, emissive: 0xffc866, emissiveIntensity: 0.8 }),
    );
    lamp.position.set(x, 3.3, z);
    root.add(pole, lamp);
    // Only 4 real point lights — enough atmosphere, better FPS
    if (i < 4) {
      const light = new THREE.PointLight(0xffd9a0, 0.5, 13, 2);
      light.position.set(x, 3.2, z);
      root.add(light);
    }
  });

  scene.add(root);
  return root;
}

function makePlayer() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.85, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x3a7bd5, roughness: 0.55 }),
  );
  body.position.y = 0.85;
  body.castShadow = true;
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.4, 0.45),
    new THREE.MeshStandardMaterial({ color: 0xffdbac }),
  );
  head.position.y = 1.45;
  head.castShadow = true;
  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.15, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x222222 }),
  );
  gun.position.set(0.35, 0.95, 0.35);
  gun.castShadow = true;
  g.add(body, head, gun);
  g.userData.gun = gun;
  return g;
}

function makeTurret() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.5, 0.35, 8),
    new THREE.MeshStandardMaterial({ color: 0x555555 }),
  );
  base.position.y = 0.18;
  base.castShadow = true;
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.3, 0.7),
    new THREE.MeshStandardMaterial({ color: 0xe8a317 }),
  );
  head.position.y = 0.5;
  head.castShadow = true;
  g.add(base, head);
  g.userData.head = head;
  g.scale.setScalar(0.01);
  return g;
}

class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(SKY);
    this.scene.fog = new THREE.Fog(FOG, 28, 62);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 120);
    this.camOffset = new THREE.Vector3(0, 22, 18);
    this.camera.position.copy(this.camOffset);
    this.camera.lookAt(0, 0, 0);
    this.shake = 0;

    // lights
    this.hemi = new THREE.HemisphereLight(0xc8dff5, 0x3a3028, 0.85);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d6, 1.05);
    this.sun.position.set(12, 24, 8);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 60;
    this.sun.shadow.camera.left = -28;
    this.sun.shadow.camera.right = 28;
    this.sun.shadow.camera.top = 28;
    this.sun.shadow.camera.bottom = -28;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun);
    this.scene.add(new THREE.AmbientLight(0x405060, 0.25));

    this.arena = buildArena(this.scene);
    this.playerMesh = makePlayer();
    this.scene.add(this.playerMesh);

    this.fx = new FX(this.scene);
    this.weapons = new WeaponSystem(this.scene, this.fx);
    this.enemies = new EnemySystem(this.scene, ARENA);
    this.pickups = new PickupSystem(this.scene);
    this.crates = [];
    this.turrets = [];

    this.ui = new UI(this);
    this.mode = 'menu'; // menu | playing | perk | dead
    this.raf = 0;
    this.timers = new Set();
    this.listeners = [];

    this.keys = Object.create(null);
    this.mouse = { x: 0, y: 0, down: false, world: new THREE.Vector3() };
    this.aimDir = new THREE.Vector3(0, 0, 1);
    this.moveStick = { x: 0, y: 0 };
    this.aimStick = { x: 0, y: 0, active: false };
    this.isMobile = matchMedia('(hover: none) and (pointer: coarse)').matches
      || ('ontouchstart' in window && window.innerWidth < 900);

    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._clock = new THREE.Clock();
    this._fpsFrames = 0;
    this._fpsT = 0;

    this.state = this._freshState();
    this.player = this._freshPlayer();

    this._bindInput();
    this._onResize = () => this._resize();
    window.addEventListener('resize', this._onResize);
    this.listeners.push([window, 'resize', this._onResize]);

    // prevent context menu / text selection on canvas & game root
    const blockCtx = (e) => e.preventDefault();
    const root = document.getElementById('game-root');
    this.canvas.addEventListener('contextmenu', blockCtx);
    this.canvas.addEventListener('selectstart', blockCtx);
    root?.addEventListener('contextmenu', blockCtx);
    document.body.addEventListener('contextmenu', blockCtx);
    this.listeners.push(
      [this.canvas, 'contextmenu', blockCtx],
      [this.canvas, 'selectstart', blockCtx],
      [document.body, 'contextmenu', blockCtx],
    );

    PlatformSDK.init().then(() => {
      const daily = this.ui.checkDailyBonus();
      if (daily) this.ui.showDaily(daily);
    });

    this.ui.showMenu();
    this._loop();
  }

  _freshState() {
    return {
      wave: 0,
      score: 0,
      coins: 0,
      xp: 0,
      level: 1,
      xpToLevel: 40,
      bankedCoins: PlatformSDK.getItem('bank', 0) || 0,
    };
  }

  _freshPlayer() {
    return {
      position: new THREE.Vector3(0, 0, 0),
      hp: 100,
      maxHp: 100,
      speed: 7.2,
      speedMult: 1,
      damageMult: 1,
      fireRateMult: 1,
      armor: 0,
      vamp: 0,
      magnetMult: 1,
      wantTurret: false,
      invuln: 0,
      hurtFlash: 0,
    };
  }

  setTimeout(fn, ms) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
    return id;
  }

  clearAllTimers() {
    for (const id of this.timers) clearTimeout(id);
    this.timers.clear();
  }

  _bindInput() {
    const onKeyDown = (e) => {
      this.keys[e.code] = true;
      if (this.mode === 'playing') {
        if (e.code === 'Digit1') this.weapons.selectSlot(1);
        if (e.code === 'Digit2') this.weapons.selectSlot(2);
        if (e.code === 'Digit3') this.weapons.selectSlot(3);
        if (e.code === 'Digit4') this.weapons.selectSlot(4);
        if (e.code === 'Digit5') this.weapons.selectSlot(5);
        this._firstAction();
      }
    };
    const onKeyUp = (e) => { this.keys[e.code] = false; };
    const onMove = (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
      this._updateMouseWorld();
    };
    const onCanvasDown = (e) => {
      if (e.button !== 0) return;
      this.mouse.down = true;
      this._firstAction();
    };
    const onUp = () => { this.mouse.down = false; };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointermove', onMove);
    // Fire only from canvas presses — sticks/mute/overlays never set mouse.down
    this.canvas.addEventListener('pointerdown', onCanvasDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    this.listeners.push(
      [window, 'keydown', onKeyDown],
      [window, 'keyup', onKeyUp],
      [window, 'pointermove', onMove],
      [this.canvas, 'pointerdown', onCanvasDown],
      [window, 'pointerup', onUp],
      [window, 'pointercancel', onUp],
    );

    this._setupSticks();
  }

  _setupSticks() {
    const bindStick = (el, isAim) => {
      if (!el) return;
      const knob = el.querySelector('.stick-knob');
      let pid = null;
      const setKnob = (x, y) => {
        knob.style.transform = `translate(calc(-50% + ${x * 28}px), calc(-50% + ${y * 28}px))`;
      };
      const onStart = (e) => {
        e.preventDefault();
        pid = e.pointerId;
        el.setPointerCapture(pid);
        this._firstAction();
      };
      const onMove = (e) => {
        if (pid == null || e.pointerId !== pid) return;
        const rect = el.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        let dx = (e.clientX - cx) / (rect.width * 0.35);
        let dy = (e.clientY - cy) / (rect.height * 0.35);
        const len = Math.hypot(dx, dy) || 1;
        if (len > 1) { dx /= len; dy /= len; }
        setKnob(dx, dy);
        if (isAim) {
          this.aimStick.x = dx;
          this.aimStick.y = dy;
          this.aimStick.active = len > 0.15;
        } else {
          this.moveStick.x = dx;
          this.moveStick.y = dy;
        }
      };
      const onEnd = (e) => {
        if (e.pointerId !== pid) return;
        pid = null;
        setKnob(0, 0);
        if (isAim) {
          this.aimStick.x = 0;
          this.aimStick.y = 0;
          this.aimStick.active = false;
        } else {
          this.moveStick.x = 0;
          this.moveStick.y = 0;
        }
      };
      el.addEventListener('pointerdown', onStart);
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerup', onEnd);
      el.addEventListener('pointercancel', onEnd);
      this.listeners.push(
        [el, 'pointerdown', onStart],
        [el, 'pointermove', onMove],
        [el, 'pointerup', onEnd],
        [el, 'pointercancel', onEnd],
      );
    };
    bindStick(document.getElementById('stick-move'), false);
    bindStick(document.getElementById('stick-aim'), true);
  }

  _firstAction() {
    if (this._didFirstAction) return;
    this._didFirstAction = true;
    this.ui.hideOnboarding();
  }

  _updateMouseWorld() {
    const ndc = new THREE.Vector2(
      (this.mouse.x / window.innerWidth) * 2 - 1,
      -(this.mouse.y / window.innerHeight) * 2 + 1,
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      this.mouse.world.copy(hit);
    }
  }

  _resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  getHudState() {
    const def = this.weapons.getDef();
    return {
      wave: Math.max(1, this.state.wave),
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      xp: this.state.xp,
      xpToLevel: this.state.xpToLevel,
      level: this.state.level,
      coins: this.state.coins,
      score: this.state.score,
      weaponName: def?.name || '—',
      ammo: this.weapons.ammo[def?.id] ?? 0,
    };
  }

  startRun() {
    this._cleanupRunObjects();
    this.clearAllTimers();
    this.mode = 'playing';
    this.state = this._freshState();
    // Soft meta: at most 15 starter coins from bank so early shop opens ~30–40s
    this.state.coins = Math.min(15, this.state.bankedCoins);
    this.player = this._freshPlayer();
    this.player.position.set(0, 0, 0);
    this.playerMesh.position.set(0, 0, 0);
    this._bankedThisDeath = false;
    this._restorePlayerMesh();
    this.weapons.reset();
    this.enemies.reset();
    this.pickups.reset();
    this.fx.reset();
    this.shake = 0;
    this._didFirstAction = !this.ui.needsOnboarding();
    PlatformSDK.setItem('hasPlayed', true);
    PlatformSDK.setItem('lastVisit', Date.now());
    this.ui.showHud(this.isMobile);
    this.ui.showOnboarding(this.ui.needsOnboarding());
    this.ui.updateHud(this.getHudState());
    PlatformSDK.gameplayStart();
    this._startNextWave();
  }

  returnToMenu() {
    this.mode = 'menu';
    PlatformSDK.gameplayStop();
    this._cleanupRunObjects();
    this.clearAllTimers();
    this._restorePlayerMesh();
    this.ui.showMenu();
  }

  _restorePlayerMesh() {
    this.playerMesh.visible = true;
    this.player.hurtFlash = 0;
    this.playerMesh.traverse((o) => {
      if (o.isMesh && o.material?.emissive) {
        o.material.emissive.setHex(0x000000);
        o.material.emissiveIntensity = 0;
      }
    });
  }

  _cleanupRunObjects() {
    this.enemies.reset();
    this.weapons.reset();
    this.pickups.reset();
    this.fx.reset();
    for (const c of this.crates) {
      this.scene.remove(c.mesh);
      c.mesh.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
    }
    this.crates.length = 0;
    for (const t of this.turrets) {
      this.scene.remove(t.mesh);
      t.mesh.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
    }
    this.turrets.length = 0;
  }

  _startNextWave() {
    this.state.wave += 1;
    // Do NOT expire minigun here — that runs on wave clear so a rewarded
    // "1 wave" grant actually lasts the upcoming combat wave.
    this.enemies.startWave(this.state.wave);
    this.ui.showWaveBanner(`ВОЛНА ${this.state.wave}`);
    audio.waveClear();
    this.ui.updateHud(this.getHudState());

    // occasional weapon crate
    if (this.state.wave === 1 || this.state.wave % 2 === 0) {
      const a = Math.random() * Math.PI * 2;
      const r = 5 + Math.random() * 6;
      const crate = this.weapons.createWeaponCrate(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
      this.crates.push(crate);
    }
  }

  claimDaily(mult, snapshot = null) {
    const info = snapshot || this.ui._dailyInfo;
    if (!info) {
      this.ui._setDailyBusy(false);
      this.ui.hideDaily();
      return;
    }
    // Consume immediately to prevent double-claim / claim+x2 race
    this.ui._dailyInfo = null;
    this.ui._dailyClaiming = false;
    const gain = Math.floor(info.amount * mult);
    const bank = (PlatformSDK.getItem('bank', 0) || 0) + gain;
    PlatformSDK.setItem('bank', bank);
    PlatformSDK.setItem('lastDaily', Date.now());
    this.state.bankedCoins = bank;
    audio.daily();
    this.ui.toast(`+${gain} монет в банке`);
    this.ui.hideDaily({ clear: true });
    this.ui.floatText(window.innerWidth / 2, window.innerHeight * 0.35, `+${gain}`, 'coin');
  }

  async _openPerkPhase() {
    this.mode = 'perk';
    PlatformSDK.gameplayStop();
    audio.waveClear();
    this.ui.showWaveBanner('ВОЛНА ЗАЧИЩЕНА');
    this.weapons.onWaveCleared();
    // soft interstitial every 3 waves
    if (this.state.wave > 0 && this.state.wave % 3 === 0) {
      await PlatformSDK.showInterstitial();
    }
    this.ui.showPerks(this.player, (perk) => {
      if (this.player.wantTurret) {
        this.player.wantTurret = false;
        this._spawnTurret();
      }
      PlatformSDK.gameplayStart();
      this.mode = 'playing';
      this._startNextWave();
    }, this.weapons);
  }

  _spawnTurret() {
    const mesh = makeTurret();
    const ang = Math.random() * Math.PI * 2;
    mesh.position.set(Math.cos(ang) * 4, 0, Math.sin(ang) * 4);
    this.scene.add(mesh);
    this.turrets.push({ mesh, cool: 0, pop: 0.3 });
  }

  _killEnemy(e, exploded = false) {
    const pos = e.mesh.position.clone();
    this.fx.deathBurst(pos, e.type.color);
    if (exploded || e.type.explodeOnContact) {
      audio.explosion();
      this.fx.explosion(pos, e.type.blastRadius || 3);
      this.shake = Math.max(this.shake, 0.45);
      // splash damage to nearby enemies / player
      const br = e.type.blastRadius || 3.2;
      const bd = e.type.blastDamage || 30;
      for (const o of this.enemies.enemies) {
        if (!o.alive || o === e) continue;
        const dx = o.mesh.position.x - pos.x;
        const dz = o.mesh.position.z - pos.z;
        if (dx * dx + dz * dz < br * br) {
          const dead = this.enemies.damage(o, bd, new THREE.Vector3(dx, 0, dz).normalize(), this.fx);
          if (dead) this._killEnemy(o, false);
        }
      }
      const pdx = this.player.position.x - pos.x;
      const pdz = this.player.position.z - pos.z;
      if (pdx * pdx + pdz * pdz < br * br) this._hurtPlayer(bd * 0.6);
    }

    this.state.score += e.type.score;
    const coins = e.type.coins[0] + Math.floor(Math.random() * (e.type.coins[1] - e.type.coins[0] + 1));
    this.pickups.spawnCoin(pos, coins);
    // xp magnet orb often
    if (Math.random() < 0.75) this.pickups.spawnXp(pos.clone().add(new THREE.Vector3(0.3, 0, 0.2)), e.type.xp);

    if (this.player.vamp > 0) {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + this.player.vamp);
    }
    this.ui.updateHud(this.getHudState());
  }

  _hurtPlayer(amount) {
    if (this.player.invuln > 0 || this.mode !== 'playing') return;
    const dmg = amount * (1 - this.player.armor);
    this.player.hp -= dmg;
    this.player.invuln = 0.55;
    this.player.hurtFlash = 0.15;
    this.shake = Math.max(this.shake, 0.35);
    audio.hurt();
    if (this.player.hp <= 0) {
      this.player.hp = 0;
      this._gameOver();
    }
    this.ui.updateHud(this.getHudState());
  }

  _gameOver() {
    this.mode = 'dead';
    PlatformSDK.gameplayStop();
    audio.death();
    this.playerMesh.visible = false;
    this.player.hurtFlash = 0;
    // Bank run coins once per death-cycle (revive must not re-deposit)
    if (!this._bankedThisDeath) {
      this._bankedThisDeath = true;
      const bank = (PlatformSDK.getItem('bank', 0) || 0) + Math.floor(this.state.coins * 0.25);
      PlatformSDK.setItem('bank', bank);
    }
    this.ui.showGameOver({ score: this.state.score, wave: this.state.wave });
  }

  reviveWithNuke() {
    this.mode = 'playing';
    this.player.hp = this.player.maxHp;
    this.player.invuln = 2;
    this._restorePlayerMesh();
    this.ui.showHud(this.isMobile);
    audio.explosion();
    this.fx.nuke(this.player.position);
    this.shake = 1.2;
    // wipe enemies
    for (const e of [...this.enemies.enemies]) {
      if (!e.alive) continue;
      e.alive = false;
      this._killEnemy(e, false);
    }
    this.enemies.toSpawn.length = 0;
    PlatformSDK.gameplayStart();
    this.ui.toast('Ядерное воскрешение!');
    // if wave already clear, open perks
    this.setTimeout(() => {
      if (this.enemies.isWaveClear()) this._openPerkPhase();
    }, 400);
  }

  _screenPos(world) {
    const v = world.clone().project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  _updatePlaying(dt) {
    // movement
    let mx = 0;
    let mz = 0;
    if (this.keys.KeyW || this.keys.ArrowUp) mz -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) mz += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) mx -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) mx += 1;
    if (this.isMobile) {
      mx += this.moveStick.x;
      mz += this.moveStick.y;
    }
    const mlen = Math.hypot(mx, mz);
    if (mlen > 1) { mx /= mlen; mz /= mlen; }
    if (mlen > 0.05) this._firstAction();

    const speed = this.player.speed * this.player.speedMult;
    this.player.position.x += mx * speed * dt;
    this.player.position.z += mz * speed * dt;
    this.player.position.x = THREE.MathUtils.clamp(this.player.position.x, -ARENA + 1, ARENA - 1);
    this.player.position.z = THREE.MathUtils.clamp(this.player.position.z, -ARENA + 1, ARENA - 1);
    this.playerMesh.position.copy(this.player.position);

    // aim
    if (this.isMobile && this.aimStick.active) {
      this.aimDir.set(this.aimStick.x, 0, this.aimStick.y).normalize();
    } else {
      this.aimDir.set(
        this.mouse.world.x - this.player.position.x,
        0,
        this.mouse.world.z - this.player.position.z,
      );
      if (this.aimDir.lengthSq() > 0.01) this.aimDir.normalize();
      else this.aimDir.set(0, 0, 1);
    }
    this.playerMesh.rotation.y = Math.atan2(this.aimDir.x, this.aimDir.z);

    // fire — desktop: canvas press; mobile: aim stick only (never move stick)
    const wantFire = this.isMobile
      ? this.aimStick.active
      : this.mouse.down;
    if (wantFire) {
      // apply fire rate perk via temporary cooldown scale
      const def = this.weapons.getDef();
      if (def && this.player.fireRateMult !== 1 && this.weapons.cooldown <= 0) {
        // hack: reduce cooldown after shot by mult via pre-scale
      }
      const origin = this.player.position.clone().add(new THREE.Vector3(0, 1, 0)).add(this.aimDir.clone().multiplyScalar(0.8));
      const fired = this.weapons.tryFire(origin, this.aimDir, audio);
      if (fired) {
        this.weapons.cooldown /= this.player.fireRateMult;
        this.shake = Math.max(this.shake, 0.08);
      }
    }

    // auto-aim nearest on mobile if stick neutral but holding? already aim stick

    this.weapons.update(
      dt,
      this.enemies.enemies,
      (enemy, dmg, dir) => {
        audio.hit();
        const dead = this.enemies.damage(enemy, dmg * this.player.damageMult, dir, this.fx);
        const sp = this._screenPos(enemy.mesh.position);
        this.ui.floatText(sp.x, sp.y, `-${Math.floor(dmg * this.player.damageMult)}`, 'dmg');
        if (dead) this._killEnemy(enemy);
      },
      (pos, radius, dmg) => {
        audio.explosion();
        this.fx.explosion(pos, radius);
        this.shake = Math.max(this.shake, 0.55);
        for (const e of this.enemies.enemies) {
          if (!e.alive) continue;
          const dx = e.mesh.position.x - pos.x;
          const dz = e.mesh.position.z - pos.z;
          if (dx * dx + dz * dz <= radius * radius) {
            const dead = this.enemies.damage(
              e,
              dmg * this.player.damageMult,
              new THREE.Vector3(dx, 0, dz).normalize(),
              this.fx,
            );
            if (dead) this._killEnemy(e);
          }
        }
      },
    );

    this.enemies.update(
      dt,
      this.player.position,
      (e, isKami) => {
        if (!isKami) this._hurtPlayer(e.type.damage);
      },
      (e, isKami) => {
        if (isKami) this._killEnemy(e, true);
      },
    );

    this.pickups.update(
      dt,
      this.player.position,
      2.8 * this.player.magnetMult,
      (it) => {
        if (it.kind === 'coin') {
          this.state.coins += it.amount;
          audio.coin();
          const sp = this._screenPos(it.mesh.position);
          this.ui.floatText(sp.x, sp.y, `+${it.amount}`, 'coin');
        } else {
          this.state.xp += it.amount;
          audio.xp();
          while (this.state.xp >= this.state.xpToLevel) {
            this.state.xp -= this.state.xpToLevel;
            this.state.level += 1;
            this.state.xpToLevel = Math.floor(this.state.xpToLevel * 1.35);
            this.player.maxHp += 8;
            this.player.hp = Math.min(this.player.maxHp, this.player.hp + 20);
            this.ui.toast(`Уровень ${this.state.level}!`);
            audio.win();
          }
        }
        this.ui.updateHud(this.getHudState());
      },
    );

    // crates
    for (const c of this.crates) {
      if (!c.alive) continue;
      if (c.mesh.userData.popIn > 0) {
        c.mesh.userData.popIn -= dt;
        const t = 1 - Math.max(0, c.mesh.userData.popIn) / 0.35;
        c.mesh.scale.setScalar(0.2 + 0.8 * Math.min(1, t));
      }
      c.mesh.userData.bob += dt * 2;
      c.mesh.position.y = Math.sin(c.mesh.userData.bob) * 0.08;
      c.mesh.rotation.y += dt * 0.8;
      const dx = this.player.position.x - c.mesh.position.x;
      const dz = this.player.position.z - c.mesh.position.z;
      if (dx * dx + dz * dz < 1.2) {
        c.alive = false;
        this.weapons.own(c.weaponId);
        audio.buy();
        this.fx.coinBurst(c.mesh.position);
        this.ui.toast(`Оружие: ${WEAPON_DEFS[c.weaponId].name}`);
        this.scene.remove(c.mesh);
        this.ui.updateHud(this.getHudState());
      }
    }
    this.crates = this.crates.filter((c) => c.alive);

    // turrets
    for (const t of this.turrets) {
      if (t.pop > 0) {
        t.pop -= dt;
        const s = 0.2 + 0.8 * (1 - Math.max(0, t.pop) / 0.3);
        t.mesh.scale.setScalar(s);
      }
      t.cool -= dt;
      let nearest = null;
      let best = 16;
      for (const e of this.enemies.enemies) {
        if (!e.alive) continue;
        const dx = e.mesh.position.x - t.mesh.position.x;
        const dz = e.mesh.position.z - t.mesh.position.z;
        const d = Math.hypot(dx, dz);
        if (d < best) { best = d; nearest = e; }
      }
      if (nearest && t.cool <= 0) {
        t.cool = 0.35;
        const dir = new THREE.Vector3().subVectors(nearest.mesh.position, t.mesh.position).setY(0).normalize();
        t.mesh.userData.head.rotation.y = Math.atan2(dir.x, dir.z);
        const origin = t.mesh.position.clone().add(new THREE.Vector3(0, 0.6, 0));
        const savedCurrent = this.weapons.current;
        const savedCd = this.weapons.cooldown;
        this.weapons.current = 'pistol';
        this.weapons.cooldown = 0;
        this.weapons.tryFire(origin, dir, null);
        this.weapons.current = savedCurrent;
        this.weapons.cooldown = savedCd;
      }
    }

    if (this.player.invuln > 0) this.player.invuln -= dt;
    if (this.player.hurtFlash > 0) {
      this.player.hurtFlash -= dt;
      this.playerMesh.traverse((o) => {
        if (o.isMesh && o.material?.emissive) {
          o.material.emissive.setHex(this.player.hurtFlash > 0 ? 0xff2222 : 0x000000);
          o.material.emissiveIntensity = this.player.hurtFlash > 0 ? 0.5 : 0;
        }
      });
    }

    this.fx.update(dt);

    if (this.enemies.isWaveClear()) {
      this.enemies.active = false;
      this._openPerkPhase();
    }
  }

  _updateCamera(dt) {
    const target = this.player.position.clone().add(this.camOffset);
    if (this.mode === 'menu') {
      target.set(this.camOffset.x, this.camOffset.y, this.camOffset.z);
      this.camera.position.lerp(new THREE.Vector3(8, 20, 22), 1 - Math.pow(0.001, dt));
      this.camera.lookAt(0, 0, 0);
      return;
    }
    this.camera.position.lerp(target, 1 - Math.pow(0.0008, dt));
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.2);
      this.camera.position.x += (Math.random() - 0.5) * this.shake * 0.6;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.3;
    }
    this.camera.lookAt(this.player.position.x, 0.5, this.player.position.z);
  }

  _loop() {
    this.raf = requestAnimationFrame(() => this._loop());
    let dt = this._clock.getDelta();
    if (dt > 0.05) dt = 0.05;

    this._fpsFrames++;
    this._fpsT += dt;
    if (this._fpsT >= 0.5) {
      const fps = Math.round(this._fpsFrames / this._fpsT);
      this.ui.setFps(fps);
      this._fpsFrames = 0;
      this._fpsT = 0;
    }

    if (this.mode === 'playing') this._updatePlaying(dt);
    else this.fx.update(dt);

    // idle bob on menu
    if (this.mode === 'menu') {
      this.playerMesh.rotation.y += dt * 0.4;
    }

    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.clearAllTimers();
    for (const [el, ev, fn] of this.listeners) el.removeEventListener(ev, fn);
    this.listeners.length = 0;
    this.ui.dispose();
    this._cleanupRunObjects();
    this.renderer.dispose();
  }
}

const game = new Game();
window.__HORDE_ARENA__ = game;
