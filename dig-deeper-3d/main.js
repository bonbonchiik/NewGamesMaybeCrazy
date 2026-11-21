import * as THREE from 'three';
import { VoxelWorld, BLOCK_TYPES, WORLD } from './voxel_world.js';
import { Player } from './player.js';
import { UI } from './ui.js';
import { GameAudio } from './audio.js';
import { PlatformSDK } from './platform_sdk.js';
import { Progress } from './progress.js';
import { QuestSystem } from './quests.js';
import { EventSystem } from './events.js';
import { createGrassTexture, createDirtTexture, createSkyTexture, createMetalTexture } from './textures.js';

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
    this.renderer.setClearColor(0x5ba6e0, 1);

    this.scene = new THREE.Scene();
    this._skyTex = createSkyTexture();
    // фон без тонального маппинга даёт «живой» синий; скайдом рисует градиент поверх
    this.scene.background = null;
    this.scene.fog = new THREE.FogExp2(0xa8cce4, 0.007);

    // Скайдом с вершинным градиентом (надёжнее canvas-текстуры на горизонте)
    const skyGeo = new THREE.SphereGeometry(180, 48, 24);
    const skyCols = skyGeo.attributes.position.count;
    const colors = new Float32Array(skyCols * 3);
    const pos = skyGeo.attributes.position;
    const cTop = new THREE.Color(0x1a6ec8);
    const cMid = new THREE.Color(0x6aade8);
    const cHorizon = new THREE.Color(0xf0d9a0);
    const tmp = new THREE.Color();
    for (let i = 0; i < skyCols; i++) {
      const y = pos.getY(i) / 180; // -1..1
      // сдвиг: больше синего уже у горизонта
      const t = THREE.MathUtils.clamp(y * 0.55 + 0.58, 0, 1);
      if (t > 0.45) tmp.copy(cMid).lerp(cTop, (t - 0.45) / 0.55);
      else tmp.copy(cHorizon).lerp(cMid, t / 0.45);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      toneMapped: false,
    });
    this.skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -1000;
    this.scene.add(this.skyDome);

    // Солнце + облака-билборды
    const sunC = document.createElement('canvas');
    sunC.width = sunC.height = 128;
    const sctx = sunC.getContext('2d');
    const sg = sctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    sg.addColorStop(0, 'rgba(255,252,230,1)');
    sg.addColorStop(0.35, 'rgba(255,220,120,0.55)');
    sg.addColorStop(1, 'rgba(255,200,80,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 128, 128);
    const sunTex = new THREE.CanvasTexture(sunC);
    sunTex.colorSpace = THREE.SRGBColorSpace;
    this.sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: sunTex, transparent: true, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
    }));
    this.sunSprite.renderOrder = -999;
    this.sunSprite.position.set(48, 42, 28);
    this.sunSprite.scale.set(28, 28, 1);
    this.scene.add(this.sunSprite);

    this.cloudSprites = [];
    const cloudC = document.createElement('canvas');
    cloudC.width = 256;
    cloudC.height = 128;
    const cctx = cloudC.getContext('2d');
    cctx.clearRect(0, 0, 256, 128);
    for (let i = 0; i < 6; i++) {
      cctx.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.35})`;
      cctx.beginPath();
      cctx.ellipse(40 + i * 30, 64 + (i % 3) * 8, 36 + i * 4, 18 + (i % 2) * 6, 0, 0, Math.PI * 2);
      cctx.fill();
    }
    const cloudTex = new THREE.CanvasTexture(cloudC);
    cloudTex.colorSpace = THREE.SRGBColorSpace;
    for (let i = 0; i < 8; i++) {
      const cloud = new THREE.Sprite(new THREE.SpriteMaterial({
        map: cloudTex, transparent: true, opacity: 0.65 + (i % 3) * 0.1, depthWrite: false, depthTest: false, fog: false, toneMapped: false,
      }));
      cloud.renderOrder = -998;
      const a = (i / 8) * Math.PI * 2;
      cloud.position.set(Math.cos(a) * 70, 28 + (i % 4) * 6, Math.sin(a) * 70);
      cloud.scale.set(22 + (i % 3) * 6, 10 + (i % 2) * 3, 1);
      this.scene.add(cloud);
      this.cloudSprites.push(cloud);
    }

    this.camera = new THREE.PerspectiveCamera(52, 1, 0.1, 220);

    this.hemi = new THREE.HemisphereLight(0xd8ecff, 0x5a4020, 0.7);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x8fa3b8, 0.32);
    this.scene.add(this.ambient);

    this.sun = new THREE.DirectionalLight(0xffe6c0, 1.35);
    this.sun.position.set(22, 34, 14);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 2;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.camera.left = -34;
    this.sun.shadow.camera.right = 34;
    this.sun.shadow.camera.top = 34;
    this.sun.shadow.camera.bottom = -34;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);

    const fill = new THREE.DirectionalLight(0xa8c8ff, 0.25);
    fill.position.set(-12, 10, -8);
    this.scene.add(fill);

    const lavaGlow = new THREE.PointLight(0xff4d2a, 0.55, 50, 2);
    lavaGlow.position.set(0, -WORLD.depth + 4, 0);
    this.scene.add(lavaGlow);
    this.lavaGlow = lavaGlow;
  }

  _buildBase() {
    this.baseGroup = new THREE.Group();
    this.baseGroup.name = 'base';
    const metalMap = createMetalTexture(0x7a8798);
    const metalMat = new THREE.MeshStandardMaterial({
      map: metalMap,
      color: 0xffffff,
      roughness: 0.55,
      metalness: 0.45,
    });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x2c3340, roughness: 0.5, metalness: 0.55 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 0.85 });

    const pad = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.8, 0.4, 32), metalMat);
    pad.position.set(5.5, 0.12, -1);
    pad.receiveShadow = true;
    pad.castShadow = true;
    this.baseGroup.add(pad);

    // плитки на площадке
    for (let i = 0; i < 8; i++) {
      const tile = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.06, 1.1),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0x5d6a7a : 0x6d7c8f, roughness: 0.7, metalness: 0.2 }),
      );
      const a = (i / 8) * Math.PI * 2;
      tile.position.set(5.5 + Math.cos(a) * 2.2, 0.34, -1 + Math.sin(a) * 2.2);
      tile.receiveShadow = true;
      this.baseGroup.add(tile);
    }

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(4.55, 0.07, 10, 48),
      new THREE.MeshStandardMaterial({ color: 0xe8a830, metalness: 0.55, roughness: 0.35, emissive: 0x663300, emissiveIntensity: 0.15 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(5.5, 0.34, -1);
    this.baseGroup.add(rim);

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.85, 1.55), darkMetal);
    body.position.set(5.5, 1.18, -1);
    body.castShadow = true;
    this.baseGroup.add(body);

    // крыша-скат
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.18, 1.75),
      new THREE.MeshStandardMaterial({ color: 0x1e2430, metalness: 0.4, roughness: 0.55 }),
    );
    roof.position.set(5.5, 2.2, -1);
    this.baseGroup.add(roof);

    for (const x of [-1.0, 1.0]) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.35, 1.25), metalMat);
      panel.position.set(5.5 + x, 1.15, -1);
      this.baseGroup.add(panel);
    }

    const mouth = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, 0.62, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xff6b2d, emissive: 0xff3b00, emissiveIntensity: 1.05 }),
    );
    mouth.position.set(5.5, 0.95, -0.18);
    this.baseGroup.add(mouth);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.78, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x11151c, metalness: 0.6, roughness: 0.35 }),
    );
    frame.position.set(5.5, 0.95, -0.12);
    this.baseGroup.add(frame);

    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 1.35, 12), darkMetal);
    chimney.position.set(5.95, 2.45, -1.35);
    this.baseGroup.add(chimney);
    this.chimney = chimney;
    const chimneyCap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.22, 0.12, 12), metalMat);
    chimneyCap.position.set(5.95, 3.15, -1.35);
    this.baseGroup.add(chimneyCap);

    const fanHub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 12), metalMat);
    fanHub.position.set(5.1, 2.35, -1.35);
    this.baseGroup.add(fanHub);
    const fan = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.05, 0.14),
        new THREE.MeshStandardMaterial({ color: 0xb0bec8, metalness: 0.6, roughness: 0.35 }),
      );
      const a = (i / 3) * Math.PI * 2;
      blade.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
      blade.rotation.y = a;
      fan.add(blade);
    }
    fan.position.copy(fanHub.position);
    this.baseGroup.add(fan);
    this.fanMeshes.push(fan);

    const light = new THREE.PointLight(0xff6b2d, 1.35, 14, 2);
    light.position.set(5.5, 1.15, -0.05);
    this.baseGroup.add(light);
    this.smelterLight = light;

    // Вывеска «ПЛАВИЛЬНЯ»
    const postL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.12), woodMat);
    postL.position.set(4.45, 1.85, -0.15);
    const postR = postL.clone();
    postR.position.x = 6.55;
    this.baseGroup.add(postL, postR);
    const signCanvas = document.createElement('canvas');
    signCanvas.width = 256;
    signCanvas.height = 64;
    const sctx = signCanvas.getContext('2d');
    sctx.fillStyle = '#d4921a';
    sctx.fillRect(0, 0, 256, 64);
    sctx.strokeStyle = '#5a3a10';
    sctx.lineWidth = 6;
    sctx.strokeRect(3, 3, 250, 58);
    sctx.fillStyle = '#1a1206';
    sctx.font = 'bold 28px Trebuchet MS, sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('ПЛАВИЛЬНЯ', 128, 34);
    const signTex = new THREE.CanvasTexture(signCanvas);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 0.55),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.65, metalness: 0.1 }),
    );
    sign.position.set(5.5, 2.5, -0.08);
    this.baseGroup.add(sign);

    for (let i = 0; i < 3; i++) {
      const crate = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.42, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9 }),
      );
      crate.position.set(3.55 + i * 0.22, 0.45, 0.55 + i * 0.12);
      crate.rotation.y = 0.2 + i * 0.35;
      crate.castShadow = true;
      this.baseGroup.add(crate);
    }

    // фонарь у базы
    const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 8), darkMetal);
    lampPost.position.set(7.8, 1.1, 0.4);
    const lampHead = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xffe6a0, emissive: 0xffcc66, emissiveIntensity: 0.9 }),
    );
    lampHead.position.set(7.8, 2.25, 0.4);
    const lampLight = new THREE.PointLight(0xffd090, 0.7, 10, 2);
    lampLight.position.copy(lampHead.position);
    this.baseGroup.add(lampPost, lampHead, lampLight);

    this.baseGroup.scale.set(0.01, 0.01, 0.01);
    this._baseSpawn = 0;
    this.scene.add(this.baseGroup);
    this.smelter = body;

    this._grassTex = createGrassTexture();
    this._dirtTex = createDirtTexture();
    this._grassTex.repeat.set(5, 5);
    this._dirtTex.repeat.set(4, 4);
    const ground = new THREE.Mesh(
      new THREE.CylinderGeometry(WORLD.sizeX * 0.62, WORLD.sizeX * 0.68, 1.1, 64),
      new THREE.MeshStandardMaterial({ map: this._grassTex, roughness: 0.95, metalness: 0 }),
    );
    ground.position.y = -0.45;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;

    // земляной уступ по краю острова
    const cliff = new THREE.Mesh(
      new THREE.CylinderGeometry(WORLD.sizeX * 0.62, WORLD.sizeX * 0.7, 2.4, 64, 1, true),
      new THREE.MeshStandardMaterial({ map: this._dirtTex, roughness: 1, metalness: 0, side: THREE.DoubleSide }),
    );
    cliff.position.y = -1.5;
    cliff.receiveShadow = true;
    this.scene.add(cliff);
    this.cliff = cliff;

    // Кольцо земли вокруг кратера
    const craterRing = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 4.2, 48),
      new THREE.MeshStandardMaterial({ map: this._dirtTex, roughness: 1, metalness: 0, side: THREE.DoubleSide }),
    );
    craterRing.rotation.x = -Math.PI / 2;
    craterRing.position.y = 0.02;
    this.scene.add(craterRing);
    this.craterRing = craterRing;
  }

  _buildEnvironmentDecor() {
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.92 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f8f4a, roughness: 0.78 });
    const leafDark = new THREE.MeshStandardMaterial({ color: 0x2e6b38, roughness: 0.82 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4a3424, roughness: 0.85 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.9 });

    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.25;
      const r = 10.5 + (i % 4) * 1.15;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      // не ставим деревья на площадку плавильни
      if (Math.hypot(x - 5.5, z + 1) < 6) continue;
      const tree = new THREE.Group();
      const h = 1.0 + (i % 3) * 0.25;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, h, 7), trunkMat);
      trunk.position.y = h * 0.5;
      trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.ConeGeometry(0.65 + (i % 3) * 0.08, 1.15, 8), leafMat);
      crown.position.y = h + 0.35;
      crown.castShadow = true;
      const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.9, 7), leafDark);
      crown2.position.y = h + 0.85;
      crown2.castShadow = true;
      tree.add(trunk, crown, crown2);
      tree.position.set(x, 0, z);
      tree.rotation.y = ang;
      this.scene.add(tree);
      this.envDecor.push(tree);
    }

    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + 0.1;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.28 + (i % 4) * 0.08, 0),
        new THREE.MeshStandardMaterial({ color: 0x6e7888 + ((i * 0x050505) & 0x101010), roughness: 0.9 }),
      );
      const rr = 7.2 + (i % 3) * 1.1;
      rock.position.set(Math.cos(ang) * rr, 0.22, Math.sin(ang) * rr);
      if (Math.hypot(rock.position.x - 5.5, rock.position.z + 1) < 5) continue;
      rock.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);
      this.envDecor.push(rock);
    }

    // Шахтный портал с табличкой
    const portal = new THREE.Group();
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 0.28), woodMat);
    beam.position.set(0, 1.45, 1.55);
    const postA = new THREE.Mesh(new THREE.BoxGeometry(0.26, 1.6, 0.26), woodMat);
    postA.position.set(-1.5, 0.8, 1.55);
    const postB = postA.clone();
    postB.position.x = 1.5;
    const braceL = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.14), woodMat);
    braceL.position.set(-0.85, 1.15, 1.55);
    braceL.rotation.z = 0.55;
    const braceR = braceL.clone();
    braceR.position.x = 0.85;
    braceR.rotation.z = -0.55;
    portal.add(beam, postA, postB, braceL, braceR);

    const signC = document.createElement('canvas');
    signC.width = 256;
    signC.height = 64;
    const sx = signC.getContext('2d');
    sx.fillStyle = '#5a3a1a';
    sx.fillRect(0, 0, 256, 64);
    sx.strokeStyle = '#c9a06a';
    sx.lineWidth = 4;
    sx.strokeRect(4, 4, 248, 56);
    sx.fillStyle = '#f0d9a8';
    sx.font = 'bold 26px Trebuchet MS, sans-serif';
    sx.textAlign = 'center';
    sx.textBaseline = 'middle';
    sx.fillText('ШАХТА ↓', 128, 34);
    const signTex = new THREE.CanvasTexture(signC);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const mineSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 0.45),
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 }),
    );
    mineSign.position.set(0, 1.85, 1.72);
    portal.add(mineSign);

    // рельсы к кратеру
    for (let i = 0; i < 4; i++) {
      const sleeper = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.18), railMat);
      sleeper.position.set(0, 0.04, 2.2 + i * 0.55);
      portal.add(sleeper);
    }
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 2.4), new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: 0.7, roughness: 0.35 }));
    railL.position.set(-0.45, 0.08, 3.0);
    const railR = railL.clone();
    railR.position.x = 0.45;
    portal.add(railL, railR);

    this.scene.add(portal);
    this.envDecor.push(portal);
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
    this._menuAngle += dt * 0.18;
    const r = 12.5;
    const cx = 3.2;
    const cz = -0.4;
    this.camera.position.set(
      cx + Math.cos(this._menuAngle) * r,
      4.4 + Math.sin(this._menuAngle * 0.6) * 0.7,
      cz + Math.sin(this._menuAngle) * r,
    );
    this.camera.lookAt(4.5, 2.2, -0.4);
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

    // небо следует за камерой
    if (this.skyDome) this.skyDome.position.copy(this.camera.position);
    if (this.sunSprite) {
      this.sunSprite.position.set(
        this.camera.position.x + 48,
        this.camera.position.y + 36,
        this.camera.position.z + 24,
      );
    }
    if (this.cloudSprites) {
      for (let i = 0; i < this.cloudSprites.length; i++) {
        const a = (i / this.cloudSprites.length) * Math.PI * 2 + now * 0.00005;
        const c = this.cloudSprites[i];
        c.position.set(
          this.camera.position.x + Math.cos(a) * 70,
          this.camera.position.y + 22 + (i % 4) * 5,
          this.camera.position.z + Math.sin(a) * 70,
        );
      }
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
    const surface = t < 0.12;
    if (this.skyDome) this.skyDome.visible = surface;
    if (this.sunSprite) this.sunSprite.visible = surface;
    if (this.cloudSprites) for (const c of this.cloudSprites) c.visible = surface;
    if (surface) {
      this.renderer.setClearColor(0x5ba6e0, 1);
      this.scene.fog.color.setHex(0xa8cce4);
      this.scene.fog.density = 0.007 + t * 0.012;
    } else {
      const deep = new THREE.Color().setHSL(0.62, 0.35, 0.52 - t * 0.4);
      this.renderer.setClearColor(deep, 1);
      this.scene.fog.color.copy(deep);
      this.scene.fog.density = 0.022 + t * 0.04;
    }
    this.hemi.intensity = 0.7 - t * 0.55;
    this.sun.intensity = 1.35 - t * 1.1;
    this.lavaGlow.intensity = 0.4 + t * 1.35;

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
