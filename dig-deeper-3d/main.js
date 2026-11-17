import * as THREE from 'three';
import { VoxelWorld, BLOCK_TYPES, WORLD } from './voxel_world.js';
import { Player } from './player.js';
import { UI } from './ui.js';
import { GameAudio } from './audio.js';
import { PlatformSDK } from './platform_sdk.js';
import { Progress } from './progress.js';
import { QuestSystem } from './quests.js';
import { EventSystem } from './events.js';

class DigDeeperGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.world = null;
    this.player = null;
    this.ui = null;
    this.audio = new GameAudio();
    this.progress = new Progress();
    this.quests = new QuestSystem();
    this.events = null;
    this.clock = new THREE.Clock();
    this.running = false;
    this.playing = false;
    this.paused = false;
    this.raf = 0;
    this.hemi = null;
    this.sun = null;
    this.ambient = null;
    this.smelter = null;
    this.baseGroup = null;
    this.envDecor = [];
    this.floatingLabels = [];
    this.quality = 'high';
    this._menuAngle = 0;
    this._onResize = () => this.resize();
    this._visibilityHandler = () => this._onVisibility();
    this._teleportAdCd = 0;
    this._wasPackFull = false;
    this.chimneySmoke = [];
    this.fanMeshes = [];
  }

  async start() {
    await PlatformSDK.init();
    this.audio.init(PlatformSDK.getMute());

    this.ui = new UI({
      player: null,
      audio: this.audio,
      progress: this.progress,
      quests: this.quests,
      onSave: () => this.save(),
      onTeleport: () => this.teleportHome(),
      onNearSmelter: () => this.isNearSmelter(),
      onPlay: () => this.beginPlay(),
      onPause: (toMenu) => this.pauseGame(toMenu),
      onResume: () => this.resumeGame(),
      onQuality: (q) => this.applyQuality(q),
    });
    this.ui.setLoading(0.1, 'Инициализация Three.js…');

    this._initThree();
    this.ui.setLoading(0.3, 'Генерация шахты…');

    this.world = new VoxelWorld(this.scene);
    this.ui.setLoading(0.55, 'Сборка базы…');
    this._buildBase();
    this._buildEnvironmentDecor();

    this.player = new Player(this.scene, this.world, this.audio, this.progress);
    this.player.setCamera(this.camera);
    this.player.bindInput(this.canvas);
    this.player.enabled = false;
    this.ui.player = this.player;
    this.ui.syncMuteButton();

    this.events = new EventSystem(this.scene, this.audio);
    this.events.setBannerHandler((text, kind) => this.ui.showEventBanner(text, kind));

    const save = PlatformSDK.loadSave();
    if (save) {
      this.player.applySave(save);
      this.progress.applySave(save);
      this.quests.applySave(save);
    }

    this.quality = this.ui.getStoredQuality();
    this.applyQuality(this.quality);

    this.ui.setLoading(0.9, 'Почти готово…');
    this.resize();
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._visibilityHandler);
    document.getElementById('game-root').addEventListener('contextmenu', (e) => e.preventDefault());

    this.ui.setLoading(1, 'Готово');
    this.running = true;
    this.clock.start();
    this.loop();
    this.ui.showStartMenu();

    this._saveInterval = setInterval(() => {
      if (this.playing) this.save();
    }, 8000);
  }

  beginPlay() {
    this.playing = true;
    this.paused = false;
    this.player.enabled = true;
    this.player.teleportToBase();
    this.ui.enterGameplay();
    PlatformSDK.gameplayStart();
    this.ui.maybeShowOnboarding();
    this.ui.maybeShowRetentionBonus(PlatformSDK.loadSave());
    this.ui.refreshQuest();
    this.save();
  }

  pauseGame(toMenu = false) {
    if (!this.playing && !toMenu) return;
    this.paused = true;
    this.player.enabled = false;
    PlatformSDK.gameplayStop();
    this.save();
    if (toMenu) {
      this.playing = false;
      this.ui.showStartMenu();
    } else {
      this.ui.showPause();
    }
  }

  resumeGame() {
    if (!this.playing) return;
    this.paused = false;
    this.player.enabled = true;
    this.ui.hidePause();
    PlatformSDK.gameplayStart();
  }

  applyQuality(q) {
    this.quality = q;
    if (!this.renderer) return;
    const high = q === 'high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1));
    this.renderer.shadowMap.enabled = high;
    this.sun.castShadow = high;
    if (this.world) {
      for (const mesh of this.world.meshes.values()) {
        mesh.castShadow = high;
        mesh.receiveShadow = high;
      }
    }
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    this.scene = new THREE.Scene();
    const sky = new THREE.Color(0x87b7e8);
    this.scene.background = sky;
    this.scene.fog = new THREE.Fog(sky, 28, 72);

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);

    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3a2a18, 0.85);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x6e7f95, 0.28);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0xfff0d2, 1.15);
    this.sun.position.set(18, 30, 12);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 80;
    this.sun.shadow.camera.left = -30;
    this.sun.shadow.camera.right = 30;
    this.sun.shadow.camera.top = 30;
    this.sun.shadow.camera.bottom = -30;
    this.sun.shadow.bias = -0.0008;
    this.scene.add(this.sun);

    const lavaGlow = new THREE.PointLight(0xff4d2a, 0.55, 50, 2);
    lavaGlow.position.set(0, -WORLD.depth + 4, 0);
    this.scene.add(lavaGlow);
    this.lavaGlow = lavaGlow;
  }

  _buildBase() {
    this.baseGroup = new THREE.Group();
    this.baseGroup.name = 'base';

    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.5, 4.8, 0.45, 28),
      new THREE.MeshStandardMaterial({ color: 0x6d7c8f, roughness: 0.75, metalness: 0.25 }),
    );
    pad.position.set(5.5, 0.15, -1);
    pad.receiveShadow = true;
    pad.castShadow = true;
    this.baseGroup.add(pad);

    // Кольцо площадки
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(4.55, 0.08, 8, 40),
      new THREE.MeshStandardMaterial({ color: 0xf0b429, metalness: 0.5, roughness: 0.4 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(5.5, 0.38, -1);
    this.baseGroup.add(rim);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 1.9, 1.5),
      new THREE.MeshStandardMaterial({ color: 0x3a3f4b, roughness: 0.55, metalness: 0.4 }),
    );
    body.position.set(5.5, 1.2, -1);
    body.castShadow = true;
    this.baseGroup.add(body);

    // Боковые панели / заклёпки
    for (const x of [-0.95, 0.95]) {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 1.4, 1.2),
        new THREE.MeshStandardMaterial({ color: 0x2a303c, metalness: 0.5, roughness: 0.45 }),
      );
      panel.position.set(5.5 + x, 1.15, -1);
      this.baseGroup.add(panel);
    }

    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.58, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xff6b2d, emissive: 0xff3b00, emissiveIntensity: 0.95 }),
    );
    mouth.position.set(5.5, 0.9, -0.2);
    this.baseGroup.add(mouth);

    const grate = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.08, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1a1a22, metalness: 0.7, roughness: 0.3 }),
    );
    grate.position.set(5.5, 0.72, -0.12);
    this.baseGroup.add(grate);

    const chimney = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.26, 1.3, 10),
      new THREE.MeshStandardMaterial({ color: 0x2a2e38 }),
    );
    chimney.position.set(5.95, 2.35, -1.35);
    this.baseGroup.add(chimney);
    this.chimney = chimney;

    // Вентилятор на крыше
    const fanHub = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0x8899aa, metalness: 0.7, roughness: 0.3 }),
    );
    fanHub.position.set(5.1, 2.25, -1.35);
    this.baseGroup.add(fanHub);
    const fan = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.06, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xa8b4c4, metalness: 0.5, roughness: 0.4 }),
      );
      blade.rotation.y = (i / 3) * Math.PI * 2;
      blade.position.x = Math.cos((i / 3) * Math.PI * 2) * 0.2;
      blade.position.z = Math.sin((i / 3) * Math.PI * 2) * 0.2;
      fan.add(blade);
    }
    fan.position.copy(fanHub.position);
    this.baseGroup.add(fan);
    this.fanMeshes.push(fan);

    const light = new THREE.PointLight(0xff6b2d, 1.2, 12, 2);
    light.position.set(5.5, 1.2, -0.15);
    this.baseGroup.add(light);
    this.smelterLight = light;

    // Вывеска на столбах
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.1), new THREE.MeshStandardMaterial({ color: 0x5a4632 }));
    postL.position.set(4.5, 2.0, -0.2);
    const postR = postL.clone();
    postR.position.x = 6.5;
    this.baseGroup.add(postL, postR);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.55, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xf0b429, emissive: 0xaa7700, emissiveIntensity: 0.3 }),
    );
    sign.position.set(5.5, 2.55, -0.2);
    this.baseGroup.add(sign);

    // Ящики с рудой у базы
    for (let i = 0; i < 3; i++) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.4, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.85 }),
      );
      crate.position.set(3.6 + i * 0.2, 0.45, 0.6 + i * 0.15);
      crate.rotation.y = i * 0.4;
      crate.castShadow = true;
      this.baseGroup.add(crate);
    }

    this.baseGroup.scale.set(0.01, 0.01, 0.01);
    this._baseSpawn = 0;
    this.scene.add(this.baseGroup);
    this.smelter = body;

    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(WORLD.sizeX * 0.55, WORLD.sizeX * 0.58, 0.6, 48),
      new THREE.MeshStandardMaterial({ color: 0x4f8f46, roughness: 0.9 }),
    );
    ground.position.y = -0.2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;
  }

  _buildEnvironmentDecor() {
    // Деревья / камни на поверхности
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f4a, roughness: 0.75 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x7a8494, roughness: 0.85 });

    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.3;
      const r = 11 + (i % 3) * 1.4;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.1, 6), trunkMat);
      trunk.position.y = 0.55;
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.3, 7), leafMat);
      crown.position.y = 1.5;
      crown.castShadow = true;
      tree.add(trunk, crown);
      tree.position.set(x, 0, z);
      this.scene.add(tree);
      this.envDecor.push(tree);
    }

    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.35 + Math.random() * 0.25, 0), rockMat);
      rock.position.set(Math.cos(ang) * 8.5, 0.25, Math.sin(ang) * 8.5);
      rock.rotation.set(Math.random(), Math.random(), Math.random());
      rock.castShadow = true;
      this.scene.add(rock);
      this.envDecor.push(rock);
    }

    // Шахтный вход — рама
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.8 });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.25, 0.25), frameMat);
    beam.position.set(0, 1.35, 1.6);
    const postA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.5, 0.22), frameMat);
    postA.position.set(-1.4, 0.75, 1.6);
    const postB = postA.clone();
    postB.position.x = 1.4;
    this.scene.add(beam, postA, postB);
    this.envDecor.push(beam, postA, postB);
  }

  isNearSmelter() {
    if (!this.player) return false;
    const dx = this.player.position.x - 5.5;
    const dz = this.player.position.z + 1;
    const onSurface = this.player.position.y > -0.5;
    return onSurface && Math.hypot(dx, dz) < 3.4;
  }

  async teleportHome() {
    this.player.teleportToBase();
    this.spawnWorldFloat(this.player.position.clone().add(new THREE.Vector3(0, 1.5, 0)), 'БАЗА!', 0xffd56a);
    this.save();
    const now = performance.now();
    if (now - this._teleportAdCd > 90000) {
      this._teleportAdCd = now;
      await PlatformSDK.showInterstitial('teleport');
    }
  }

  spawnWorldFloat(position, text, color = 0xffffff) {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 128);
    ctx.font = 'bold 48px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(text, 128, 64);
    ctx.fillStyle = `#${new THREE.Color(color).getHexString()}`;
    ctx.fillText(text, 128, 64);
    const tex = new THREE.CanvasTexture(canvas);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(position);
    sprite.scale.set(1.8, 0.9, 1);
    this.scene.add(sprite);
    this.floatingLabels.push({ sprite, age: 0, life: 1.1, vy: 1.4, tex, mat });
  }

  save() {
    if (!this.player) return;
    PlatformSDK.save({
      ...this.player.serialize(),
      ...this.progress.serialize(),
      ...this.quests.serialize(),
    });
  }

  resize() {
    if (!this.renderer || !this.camera) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  _onVisibility() {
    if (document.hidden) {
      this.save();
      PlatformSDK.gameplayStop();
      if (this.clock) this.clock.stop();
    } else {
      if (this.playing && !this.paused) PlatformSDK.gameplayStart();
      if (this.clock) this.clock.start();
    }
  }

  _updateMenuCamera(dt) {
    this._menuAngle += dt * 0.22;
    const r = 14;
    const cx = 3.5;
    const cz = -1;
    this.camera.position.set(
      cx + Math.cos(this._menuAngle) * r,
      6.5 + Math.sin(this._menuAngle * 0.7) * 1.2,
      cz + Math.sin(this._menuAngle) * r,
    );
    this.camera.lookAt(5.2, 1.2, -1);
    if (this.player) {
      this.player.position.set(5.5, 1.35, 1.2);
      this.player.yaw = this._menuAngle + Math.PI;
      this.player.group.position.copy(this.player.position);
      this.player.group.rotation.y = this.player.yaw;
      if (this.player._spawnAnim < 1) {
        this.player._spawnAnim = Math.min(1, this.player._spawnAnim + dt * 2);
        this.player.group.scale.setScalar(this.player._spawnAnim);
      } else {
        this.player.group.scale.setScalar(1);
      }
    }
  }

  _questSnapshot() {
    return {
      blocks: this.progress.totalBlocksDug,
      sold: this.progress.totalSold,
      depth: this.progress.maxDepth,
      upgrades: this.progress.totalUpgrades,
      drillLv: this.player.levels.drill,
      jetLv: this.player.levels.jetpack,
      playerLevel: this.progress.playerLevel,
    };
  }

  loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    if (!this.running || document.hidden) return;

    const dt = Math.min(0.05, this.clock.getDelta());
    const now = performance.now();

    if (this._baseSpawn < 1) {
      this._baseSpawn = Math.min(1, this._baseSpawn + dt * 2);
      const s = 1 + Math.sin(this._baseSpawn * Math.PI) * 0.08;
      const ease = 1 - (1 - this._baseSpawn) ** 3;
      this.baseGroup.scale.setScalar(Math.max(0.01, ease * s));
    }

    // Анимации окружения всегда
    for (const fan of this.fanMeshes) fan.rotation.y += dt * 4;
    if (this.smelterLight) {
      this.smelterLight.intensity = 1.0 + Math.sin(now * 0.008) * 0.35;
    }

    if (!this.playing) {
      // Только стартовое меню — орбита вокруг базы (пауза позицию не трогает)
      this._updateMenuCamera(dt);
      this.world.update(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.paused) {
      this.world.update(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    this.world.luckBonus = (this.progress.luckBonus || 0) + (this.events?.digLuckBonus || 0);

    const digResult = this.player.update(dt, now);
    this.world.update(dt);
    this.ui.update(dt);

    // События
    const crateHit = this.events.update(dt, this.player, this.world);
    if (crateHit?.type === 'crate') {
      this.player.coins += crateHit.coins;
      this.progress.addXp(Math.floor(crateHit.coins / 4));
      this.world.spawnFirework(this.player.position.x, this.player.position.y + 1.5, this.player.position.z);
      this.save();
    }
    const rare = this.events.tryCollectRare(this.player);
    if (rare) {
      this.player.coins += rare.coins;
      this.progress.addXp(rare.xp);
      this.world.spawnFirework(this.player.position.x, this.player.position.y + 1.2, this.player.position.z);
      this.save();
    }

    const depth = Math.max(0, Math.floor(-this.player.position.y));
    this.progress.noteDepth(depth);

    if (digResult?.dug?.broken) {
      const pos = digResult.dug.position;
      const price = digResult.dug.type.price;
      this.spawnWorldFloat(new THREE.Vector3(pos.x, pos.y + 0.6, pos.z), `+${price}`, digResult.dug.type.color);
      this.quests.noteOre(digResult.dug.type.key);
      this.progress.noteBlockDug(digResult.dug.type);
      for (const extra of digResult.extras || []) {
        this.quests.noteOre(extra.type.key);
        this.progress.noteBlockDug(extra.type);
        this.spawnWorldFloat(
          new THREE.Vector3(extra.position.x, extra.position.y + 0.5, extra.position.z),
          `+${extra.type.price}`,
          extra.type.color,
        );
      }
      this.ui.markOnboardAction();
      if (this.player.packFull && !this._wasPackFull) {
        this.quests.notePackFull();
        this._wasPackFull = true;
      }
    }
    if (!this.player.packFull) this._wasPackFull = false;

    // Level-ups
    for (const up of this.progress.drainLevelUps()) {
      this.player.coins += up.reward;
      this.audio.levelUp();
      this.ui.showLevelUp(up);
      this.world.spawnFirework(
        this.player.position.x,
        this.player.position.y + 1.5,
        this.player.position.z,
      );
      this.spawnWorldFloat(
        this.player.position.clone().add(new THREE.Vector3(0, 2, 0)),
        `LVL ${up.level}`,
        0xffd56a,
      );
    }

    if (this.quests.update(this._questSnapshot())) {
      this.audio.questComplete();
      this.ui.refreshQuest();
      this.ui.toast('Задание выполнено!');
    }

    if (
      this.player.keys.KeyW
      || this.player.keys.KeyA
      || this.player.keys.KeyS
      || this.player.keys.KeyD
      || this.player.pointerDown
      || Math.hypot(this.player.mobile.x, this.player.mobile.y) > 0.2
    ) {
      this.ui.markOnboardAction();
    }

    if (this.isNearSmelter() && this.player.packUsed > 0) {
      this.ui.els.hint.textContent = 'Нажми E или «Плавильня», чтобы продать руду';
    } else if (this.player.packFull) {
      this.ui.els.hint.textContent = 'Рюкзак полон! Телепорт на базу или поднимись наверх';
    } else if (this.events?.goldRushActive) {
      this.ui.els.hint.textContent = '⚡ Золотая лихорадка! Продажа ×2 — беги к плавильне';
    } else {
      this.ui.els.hint.textContent =
        'WASD — ходьба · ЛКМ / Копать — бур · Пробел / ↑ — джетпак · E — плавильня · Esc — пауза';
    }

    const t = THREE.MathUtils.clamp(depth / 70, 0, 1);
    const sky = new THREE.Color().setHSL(0.58, 0.45, 0.72 - t * 0.55);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    this.scene.fog.near = 18 + t * 4;
    this.scene.fog.far = 55 - t * 18;
    this.hemi.intensity = 0.85 - t * 0.7;
    this.sun.intensity = 1.15 - t * 0.95;
    this.lavaGlow.intensity = 0.4 + t * 1.2;

    for (const fl of this.floatingLabels) {
      fl.age += dt;
      fl.sprite.position.y += fl.vy * dt;
      fl.mat.opacity = Math.max(0, 1 - fl.age / fl.life);
    }
    this.floatingLabels = this.floatingLabels.filter((fl) => {
      if (fl.age >= fl.life) {
        this.scene.remove(fl.sprite);
        fl.tex.dispose();
        fl.mat.dispose();
        return false;
      }
      return true;
    });

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    clearInterval(this._saveInterval);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._visibilityHandler);
    this.save();
    this.ui?.dispose();
    this.events?.dispose();
    this.player?.dispose();
    this.world?.dispose();
    if (this.baseGroup) {
      this.scene.remove(this.baseGroup);
      this.baseGroup.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
    if (this.ground) {
      this.scene.remove(this.ground);
      this.ground.geometry.dispose();
      this.ground.material.dispose();
    }
    for (const d of this.envDecor) {
      this.scene.remove(d);
      d.traverse?.((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose?.();
      });
      if (d.geometry) d.geometry.dispose();
      if (d.material) d.material.dispose();
    }
    for (const fl of this.floatingLabels) {
      this.scene.remove(fl.sprite);
      fl.tex.dispose();
      fl.mat.dispose();
    }
    this.floatingLabels.length = 0;
    this.renderer?.dispose();
    PlatformSDK.gameplayStop();
  }
}

const game = new DigDeeperGame();
game.start().catch((err) => {
  console.error(err);
  const text = document.getElementById('loader-text');
  if (text) text.textContent = 'Ошибка загрузки. Обновите страницу.';
});

window.__digDeeper = game;

export { BLOCK_TYPES };
