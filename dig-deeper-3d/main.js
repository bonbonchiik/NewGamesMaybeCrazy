import * as THREE from 'three';
import { VoxelWorld, BLOCK_TYPES, WORLD } from './voxel_world.js';
import { Player } from './player.js';
import { UI } from './ui.js';
import { GameAudio } from './audio.js';
import { PlatformSDK } from './platform_sdk.js';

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
    this.clock = new THREE.Clock();
    this.running = false;
    this.raf = 0;
    this.hemi = null;
    this.sun = null;
    this.ambient = null;
    this.smelter = null;
    this.baseGroup = null;
    this.floatingLabels = [];
    this._onResize = () => this.resize();
    this._visibilityHandler = () => this._onVisibility();
    this._teleportAdCd = 0;
  }

  async start() {
    await PlatformSDK.init();
    this.audio.init(PlatformSDK.getMute());

    this.ui = new UI({
      player: null,
      audio: this.audio,
      onSave: () => this.save(),
      onTeleport: () => this.teleportHome(),
      onNearSmelter: () => this.isNearSmelter(),
    });
    this.ui.setLoading(0.1, 'Инициализация Three.js…');

    this._initThree();
    this.ui.setLoading(0.35, 'Генерация шахты…');

    this.world = new VoxelWorld(this.scene);
    this.ui.setLoading(0.65, 'Сборка базы…');
    this._buildBase();

    this.player = new Player(this.scene, this.world, this.audio);
    this.player.setCamera(this.camera);
    this.player.bindInput(this.canvas);
    this.ui.player = this.player;
    this.ui.syncMuteButton();

    const save = PlatformSDK.loadSave();
    if (save) this.player.applySave(save);

    this.ui.setLoading(0.9, 'Почти готово…');
    this.resize();
    window.addEventListener('resize', this._onResize);
    document.addEventListener('visibilitychange', this._visibilityHandler);

    // Запрет контекстного меню на всём root
    document.getElementById('game-root').addEventListener('contextmenu', (e) => e.preventDefault());

    this.ui.setLoading(1, 'В шахту!');
    this.running = true;
    PlatformSDK.gameplayStart();
    this.clock.start();
    this.loop();

    this.ui.maybeShowOnboarding();
    this.ui.maybeShowRetentionBonus(save);

    // Автосейв
    this._saveInterval = setInterval(() => this.save(), 8000);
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

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 180);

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

    // Лёгкое свечение лавы/глубины снизу
    const lavaGlow = new THREE.PointLight(0xff4d2a, 0.55, 40, 2);
    lavaGlow.position.set(0, -WORLD.depth + 4, 0);
    this.scene.add(lavaGlow);
    this.lavaGlow = lavaGlow;
  }

  _buildBase() {
    this.baseGroup = new THREE.Group();
    this.baseGroup.name = 'base';

    // Платформа базы
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 4.5, 0.45, 24),
      new THREE.MeshStandardMaterial({ color: 0x6d7c8f, roughness: 0.75, metalness: 0.2 }),
    );
    pad.position.set(5.5, 0.15, -1);
    pad.receiveShadow = true;
    pad.castShadow = true;
    this.baseGroup.add(pad);

    // Плавильня
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 1.8, 1.4),
      new THREE.MeshStandardMaterial({ color: 0x3a3f4b, roughness: 0.55, metalness: 0.35 }),
    );
    body.position.set(5.5, 1.15, -1);
    body.castShadow = true;
    this.baseGroup.add(body);

    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.55, 0.2),
      new THREE.MeshStandardMaterial({
        color: 0xff6b2d,
        emissive: 0xff3b00,
        emissiveIntensity: 0.9,
      }),
    );
    mouth.position.set(5.5, 0.85, -0.25);
    this.baseGroup.add(mouth);

    const chimney = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 1.1, 8),
      new THREE.MeshStandardMaterial({ color: 0x2a2e38 }),
    );
    chimney.position.set(5.9, 2.2, -1.3);
    this.baseGroup.add(chimney);

    const light = new THREE.PointLight(0xff6b2d, 1.1, 10, 2);
    light.position.set(5.5, 1.2, -0.2);
    this.baseGroup.add(light);

    // Указатель
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xf0b429, emissive: 0xaa7700, emissiveIntensity: 0.25 }),
    );
    sign.position.set(5.5, 2.5, -0.2);
    this.baseGroup.add(sign);

    // Spawn scale juice
    this.baseGroup.scale.set(0.01, 0.01, 0.01);
    this._baseSpawn = 0;

    this.scene.add(this.baseGroup);
    this.smelter = body;

    // Поверхностный грунт-кольцо вокруг шахты (декор)
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(WORLD.sizeX * 0.55, WORLD.sizeX * 0.58, 0.6, 48),
      new THREE.MeshStandardMaterial({ color: 0x4f8f46, roughness: 0.9 }),
    );
    ground.position.y = -0.2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;
  }

  isNearSmelter() {
    if (!this.player) return false;
    const dx = this.player.position.x - 5.5;
    const dz = this.player.position.z + 1;
    const onSurface = this.player.position.y > -0.5;
    return onSurface && Math.hypot(dx, dz) < 3.2;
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
      PlatformSDK.gameplayStart();
      if (this.clock) this.clock.start();
    }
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

    const digResult = this.player.update(dt, now);
    this.world.update(dt);
    this.ui.update(dt);

    if (digResult?.dug?.broken) {
      const pos = digResult.dug.position;
      this.spawnWorldFloat(
        new THREE.Vector3(pos.x, pos.y + 0.6, pos.z),
        `+${digResult.dug.type.price}`,
        digResult.dug.type.color,
      );
      this.ui.markOnboardAction();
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

    // Авто-подсказка плавильни
    if (this.isNearSmelter() && this.player.packUsed > 0) {
      this.ui.els.hint.textContent = 'Нажми E или «Плавильня», чтобы продать руду';
    } else if (this.player.packFull) {
      this.ui.els.hint.textContent = 'Рюкзак полон! Телепорт на базу или поднимись наверх';
    } else {
      this.ui.els.hint.textContent =
        'WASD — ходьба · ЛКМ / Копать — бур · Пробел / ↑ — джетпак · E — плавильня';
    }

    // Глубже — темнее небо/туман
    const depth = Math.max(0, -this.player.position.y);
    const t = THREE.MathUtils.clamp(depth / 55, 0, 1);
    const sky = new THREE.Color().setHSL(0.58, 0.45, 0.72 - t * 0.55);
    this.scene.background.copy(sky);
    this.scene.fog.color.copy(sky);
    this.scene.fog.near = 18 + t * 4;
    this.scene.fog.far = 55 - t * 18;
    this.hemi.intensity = 0.85 - t * 0.7;
    this.sun.intensity = 1.15 - t * 0.95;
    this.lavaGlow.intensity = 0.4 + t * 1.2;

    // Floating labels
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

// Для отладки в консоли
window.__digDeeper = game;

export { BLOCK_TYPES };
