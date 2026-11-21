import * as THREE from 'three';
import { WORLD, BLOCK_TYPES } from './voxel_world.js';

const UPGRADES = {
  drill:   { label: 'Мощность бура', base: 1, step: 0.55, baseCost: 22, costMul: 1.65 },
  pack:    { label: 'Вместимость',   base: 12, step: 6,   baseCost: 18, costMul: 1.55 },
  speed:   { label: 'Скорость',      base: 5.2, step: 0.7, baseCost: 28, costMul: 1.6 },
  jetpack: { label: 'Джетпак',       base: 1.6, step: 0.55, baseCost: 35, costMul: 1.7 },
};

export { UPGRADES };

export class Player {
  constructor(scene, world, audio, progress = null) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;
    this.progress = progress;

    this.levels = { drill: 0, pack: 0, speed: 0, jetpack: 0 };
    this.coins = 0;
    this.inventory = {};
    this.superDrillUntil = 0;
    this.enabled = true; // false на экране меню

    // Над кратером: падаем на слой y=1 и сразу можем копать
    this.position = new THREE.Vector3(0, 0.6, 0);
    this.velocity = new THREE.Vector3();
    this.yaw = 0;
    this.onGround = false;
    this.jetFuel = 1;
    this.digging = false;
    this.digTarget = null;
    this.shake = 0;
    this.radius = 0.35;
    this.height = 1.5;

    this.keys = Object.create(null);
    this.pointerDown = false;
    this.mobile = { x: 0, y: 0, dig: false, jet: false };

    this.group = new THREE.Group();
    this._buildMesh();
    this.scene.add(this.group);

    this.flashlight = new THREE.SpotLight(0xfff2d0, 0, 28, Math.PI / 5, 0.45, 1.2);
    this.flashlight.castShadow = false;
    this.scene.add(this.flashlight);
    this.flashlight.target = new THREE.Object3D();
    this.scene.add(this.flashlight.target);

    this.camera = null;
    this.camOffset = new THREE.Vector3(0, 4.2, 7.2);
    this.camLook = new THREE.Vector3();
    this._camCurrent = new THREE.Vector3();
    this._boundKeyDown = (e) => this._onKey(e, true);
    this._boundKeyUp = (e) => this._onKey(e, false);
    this._jetSoundCd = 0;
    this._fullPackCd = 0;
  }

  get stats() {
    const tierMul = this.progress?.drillTier?.powerMul || 1;
    return {
      drill: (UPGRADES.drill.base + this.levels.drill * UPGRADES.drill.step) * tierMul,
      pack: Math.round(UPGRADES.pack.base + this.levels.pack * UPGRADES.pack.step),
      speed: UPGRADES.speed.base + this.levels.speed * UPGRADES.speed.step,
      jetpack: UPGRADES.jetpack.base + this.levels.jetpack * UPGRADES.jetpack.step,
    };
  }

  get packUsed() {
    return Object.values(this.inventory).reduce((a, b) => a + b, 0);
  }

  get packFull() {
    return this.packUsed >= this.stats.pack;
  }

  upgradeCost(key) {
    const u = UPGRADES[key];
    return Math.round(u.baseCost * (u.costMul ** this.levels[key]));
  }

  _buildMesh() {
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2a68e0, roughness: 0.5, metalness: 0.15 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.72 });
    const accent = new THREE.MeshStandardMaterial({
      color: 0xffc94a,
      roughness: 0.32,
      metalness: 0.5,
      emissive: 0xffb000,
      emissiveIntensity: 0.32,
    });
    const skin = new THREE.MeshStandardMaterial({ color: 0xffd3a8, roughness: 0.68 });
    const strap = new THREE.MeshStandardMaterial({ color: 0x243044, roughness: 0.82 });
    const metal = new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: 0.72, roughness: 0.32 });
    const orange = new THREE.MeshStandardMaterial({ color: 0xe8752f, roughness: 0.55, metalness: 0.1 });

    this.body = new THREE.Group();
    this.group.add(this.body);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.78, 0.42), bodyMat);
    torso.position.y = 0.88;
    torso.castShadow = true;
    this.body.add(torso);

    // карманы / нашивки
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.06), orange);
    pocket.position.set(-0.2, 0.78, 0.22);
    const pocketR = pocket.clone();
    pocketR.position.x = 0.2;
    this.body.add(pocket, pocketR);

    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.46), strap);
    belt.position.y = 0.58;
    this.body.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.08), accent);
    buckle.position.set(0, 0.58, 0.24);
    this.body.add(buckle);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skin);
    head.position.y = 1.48;
    head.castShadow = true;
    this.body.add(head);

    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.24, 0.56), accent);
    helmet.position.y = 1.7;
    this.body.add(helmet);
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.62), accent);
    brim.position.y = 1.58;
    this.body.add(brim);
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.12, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x1a2a44, emissive: 0x224466, emissiveIntensity: 0.35, metalness: 0.5, roughness: 0.25 }),
    );
    visor.position.set(0, 1.52, 0.26);
    this.body.add(visor);

    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.09, 12, 12),
      new THREE.MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xfff0b0, emissiveIntensity: 1.2 }),
    );
    lamp.position.set(0, 1.72, 0.3);
    this.body.add(lamp);
    this.lamp = lamp;
    // корпус лампы
    const lampHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.08, 8), metal);
    lampHousing.rotation.x = Math.PI / 2;
    lampHousing.position.set(0, 1.72, 0.22);
    this.body.add(lampHousing);

    // Джетпак на спине
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.22), metal);
    pack.position.set(0, 0.95, -0.32);
    this.body.add(pack);
    const nozzleL = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x333844, emissive: 0xff6b2d, emissiveIntensity: 0.15 }),
    );
    nozzleL.position.set(-0.14, 0.62, -0.32);
    const nozzleR = nozzleL.clone();
    nozzleR.position.x = 0.14;
    this.body.add(nozzleL, nozzleR);
    this.jetNozzles = [nozzleL, nozzleR];

    this.legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.5, 0.28), darkMat);
    this.legL.position.set(-0.18, 0.3, 0);
    this.legR = this.legL.clone();
    this.legR.position.x = 0.18;
    this.body.add(this.legL, this.legR);
    const bootL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.34), strap);
    bootL.position.set(-0.18, 0.06, 0.04);
    const bootR = bootL.clone();
    bootR.position.x = 0.18;
    this.body.add(bootL, bootR);

    this.armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), bodyMat);
    this.armL.position.set(-0.5, 0.92, 0);
    this.armR = this.armL.clone();
    this.armR.position.x = 0.5;
    this.body.add(this.armL, this.armR);

    // Перчатки
    const gloveL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.2), strap);
    gloveL.position.set(-0.5, 0.62, 0);
    const gloveR = gloveL.clone();
    gloveR.position.x = 0.5;
    this.body.add(gloveL, gloveR);

    const pick = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.75, 8), darkMat);
    handle.rotation.z = Math.PI / 2.6;
    const headPick = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.38), accent);
    headPick.position.set(0.3, 0.12, 0);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.16, 6), metal);
    tip.rotation.z = -Math.PI / 2;
    tip.position.set(0.48, 0.12, 0);
    pick.add(handle, headPick, tip);
    pick.position.set(0.58, 0.95, 0.18);
    this.body.add(pick);
    this.pick = pick;
    this.pickHead = headPick;

    // Тень-диск под ногами
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 20),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.group.add(shadow);
    this.blobShadow = shadow;

    this.group.scale.set(0.01, 0.01, 0.01);
    this._spawnAnim = 0;
    this._walkPhase = 0;
  }

  bindInput(dom) {
    window.addEventListener('keydown', this._boundKeyDown);
    window.addEventListener('keyup', this._boundKeyUp);

    this._onPointerDown = (e) => {
      if (!this.enabled) return;
      if (e.target.closest?.('button, .shop-panel, .modal, .stick-zone, .menu-panel, .pause-panel')) return;
      this.pointerDown = true;
      this.audio?.unlock();
    };
    this._onPointerUp = () => {
      this.pointerDown = false;
    };

    dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointerup', this._onPointerUp);
    this._inputDom = dom;
  }

  unbindInput() {
    window.removeEventListener('keydown', this._boundKeyDown);
    window.removeEventListener('keyup', this._boundKeyUp);
    if (this._inputDom) {
      this._inputDom.removeEventListener('pointerdown', this._onPointerDown);
      window.removeEventListener('pointerup', this._onPointerUp);
    }
  }

  _onKey(e, down) {
    const k = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
      e.preventDefault();
    }
    this.keys[k] = down;
    if (down) this.audio?.unlock();
  }

  applySave(data) {
    if (!data) return;
    this.coins = data.coins ?? 0;
    this.levels = { ...this.levels, ...(data.levels || {}) };
    this.inventory = { ...(data.inventory || {}) };
  }

  serialize() {
    return {
      coins: this.coins,
      levels: { ...this.levels },
      inventory: { ...this.inventory },
    };
  }

  tryBuy(key) {
    const cost = this.upgradeCost(key);
    if (this.coins < cost) return false;
    this.coins -= cost;
    this.levels[key] += 1;
    this.audio?.upgrade();
    return true;
  }

  addOre(typeKey) {
    if (this.packFull) return false;
    this.inventory[typeKey] = (this.inventory[typeKey] || 0) + 1;
    this.audio?.collect();
    return true;
  }

  sellAll(blockTypes, multiplier = 1) {
    let total = 0;
    for (const [key, count] of Object.entries(this.inventory)) {
      total += (blockTypes[key]?.price || 1) * count;
    }
    total = Math.round(total * multiplier);
    this.coins += total;
    this.inventory = {};
    if (total > 0) this.audio?.coins();
    return total;
  }

  teleportToBase() {
    // Рядом с плавильней на площадке, не в кратер шахты (0,0)
    this.position.set(5.5, 1.35, 1.2);
    this.velocity.set(0, 0, 0);
    this.yaw = Math.PI;
    this.jetFuel = 1;
    this.audio?.teleport();
    this.shake = 0.35;
  }

  activateSuperDrill(seconds = 60) {
    this.superDrillUntil = performance.now() + seconds * 1000;
  }

  get superDrillActive() {
    return performance.now() < this.superDrillUntil;
  }

  setCamera(camera) {
    this.camera = camera;
    this._camCurrent.copy(this.position).add(this.camOffset);
  }

  update(dt, now) {
    if (this._spawnAnim < 1) {
      this._spawnAnim = Math.min(1, this._spawnAnim + dt * 2.4);
      const s = easeOutBack(this._spawnAnim);
      this.group.scale.setScalar(s);
    }

    if (!this.enabled) {
      this.group.position.copy(this.position);
      this.group.rotation.y = this.yaw;
      if (this.body) this.body.position.y = Math.sin(now * 0.002) * 0.03;
      return null;
    }

    const stats = this.stats;
    let inputX = 0;
    let inputZ = 0;
    if (this.keys.KeyW || this.keys.ArrowUp) inputZ -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) inputZ += 1;
    if (this.keys.KeyA || this.keys.ArrowLeft) inputX -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) inputX += 1;
    inputX += this.mobile.x;
    inputZ += this.mobile.y;

    const len = Math.hypot(inputX, inputZ);
    if (len > 1) {
      inputX /= len;
      inputZ /= len;
    }

    if (len > 0.05) this.yaw = Math.atan2(inputX, inputZ);

    const speed = stats.speed;
    this.velocity.x = inputX * speed;
    this.velocity.z = inputZ * speed;

    const wantJet = this.keys.Space || this.mobile.jet;
    if (wantJet && this.jetFuel > 0) {
      this.velocity.y = Math.min(6.5, this.velocity.y + 28 * dt);
      this.jetFuel = Math.max(0, this.jetFuel - dt / stats.jetpack);
      this._jetSoundCd -= dt;
      if (this._jetSoundCd <= 0) {
        this.audio?.jetpack();
        this._jetSoundCd = 0.12;
      }
      this.shake = Math.max(this.shake, 0.08);
    } else if (this.onGround) {
      this.jetFuel = Math.min(1, this.jetFuel + dt * 0.55);
    }

    this.velocity.y -= 18 * dt;
    this._moveAxis('y', this.velocity.y * dt);
    this._moveAxis('x', this.velocity.x * dt);
    this._moveAxis('z', this.velocity.z * dt);

    // Копание — блок под игроком / перед ним вниз
    const wantDig = this.pointerDown || this.mobile.dig || this.keys.KeyF;
    this.digging = false;
    this._fullPackCd = Math.max(0, this._fullPackCd - dt);
    let dugResult = null;

    if (wantDig && this.packFull) {
      this.world.hideCrack();
      this.pick.rotation.x *= 0.8;
      this.armR.rotation.x *= 0.8;
      if (this._fullPackCd <= 0) {
        this.audio?.backpackFull();
        this._fullPackCd = 1.2;
      }
    } else if (wantDig) {
      const target = this._findDigTarget();
      if (target) {
        this.digging = true;
        this.digTarget = target;
        const power = stats.drill * 3.2 * (this.superDrillActive ? 3.2 : 1);
        const result = this.world.damageBlock(target.x, target.y, target.z, power, dt);
        this.shake = Math.max(this.shake, 0.12 + (result?.progress || 0) * 0.15);
        this.pick.rotation.x = Math.sin(now * 0.025) * 0.7;
        this.armR.rotation.x = Math.sin(now * 0.025) * 0.5;
        if (Math.random() < 0.12) this.audio?.digHit();

        if (result?.broken) {
          this.audio?.digBreak();
          const type = this.applyLuckTransform(result.type);
          result.type = type;
          this.addOre(type.key);
          const extras = this.magnetPullExtras(target);
          this.shake = 0.28;
          dugResult = { dug: result, extras };
        }
      } else {
        this.world.hideCrack();
      }
    } else {
      this.world.hideCrack();
      this.pick.rotation.x *= 0.8;
      this.armR.rotation.x *= 0.8;
    }

    // Покачивание / шаг
    const moving = Math.hypot(this.velocity.x, this.velocity.z) > 0.4 && this.onGround;
    if (moving) {
      this._walkPhase += dt * 10;
      this.legL.rotation.x = Math.sin(this._walkPhase) * 0.45;
      this.legR.rotation.x = Math.sin(this._walkPhase + Math.PI) * 0.45;
      this.body.position.y = Math.abs(Math.sin(this._walkPhase * 2)) * 0.04;
    } else {
      this.legL.rotation.x *= 0.8;
      this.legR.rotation.x *= 0.8;
      this.body.position.y = Math.sin(now * 0.002) * 0.02;
    }

    const jetting = (this.keys.Space || this.mobile.jet) && this.jetFuel > 0;
    for (const n of this.jetNozzles || []) {
      n.material.emissiveIntensity = jetting ? 0.9 + Math.random() * 0.4 : 0.12;
    }

    // Цвет головки бура по тиру
    if (this.pickHead && this.progress) {
      this.pickHead.material.color.setHex(this.progress.drillTier.color);
      this.pickHead.material.emissive.setHex(this.progress.drillTier.color);
      this.pickHead.material.emissiveIntensity = 0.25;
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    const depth = Math.max(0, -this.position.y);
    const lampMul = this.progress?.lampMul || 1;
    const intensity = THREE.MathUtils.clamp((depth - 6) / 18, 0, 2.8) * lampMul;
    this.flashlight.intensity = intensity;
    this.lamp.material.emissiveIntensity = 0.4 + intensity * 0.6;
    const forward = new THREE.Vector3(Math.sin(this.yaw), -0.35, Math.cos(this.yaw));
    this.flashlight.position.copy(this.position).add(new THREE.Vector3(0, 1.55, 0));
    this.flashlight.target.position.copy(this.flashlight.position).add(forward);

    this._updateCamera(dt);
    this.shake = Math.max(0, this.shake - dt * 1.8);

    return dugResult;
  }

  _findDigTarget() {
    const px = this.position.x;
    const py = this.position.y;
    const pz = this.position.z;
    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);
    const mag = this.progress?.magnetRange || 0;

    // Приоритет: вниз под ногами, затем вперёд; магнит расширяет радиус поиска
    const candidates = [
      this.world.worldToGrid(px, py - 0.2, pz),
      this.world.worldToGrid(px, py - 1.05, pz),
      this.world.worldToGrid(px + fx * 0.55, py - 0.2, pz + fz * 0.55),
      this.world.worldToGrid(px + fx * 0.55, py - 1.05, pz + fz * 0.55),
      this.world.worldToGrid(px + fx * 0.85, py + 0.35, pz + fz * 0.85),
      this.world.worldToGrid(px + fx * 0.85, py + 0.9, pz + fz * 0.85),
    ];

    if (mag > 0) {
      const reach = 0.7 + mag;
      for (let a = 0; a < 6; a++) {
        const ang = (a / 6) * Math.PI * 2;
        candidates.push(
          this.world.worldToGrid(px + Math.cos(ang) * reach, py - 0.2, pz + Math.sin(ang) * reach),
          this.world.worldToGrid(px + Math.cos(ang) * reach, py - 1.05, pz + Math.sin(ang) * reach),
        );
      }
    }

    for (const c of candidates) {
      if (this.world.getBlock(c.x, c.y, c.z)) return c;
    }
    return null;
  }

  /**
   * Магнит: при разрушении блока с шансом/радиусом подтягивает соседний мягкий блок.
   */
  magnetPullExtras(origin, maxExtra = 1) {
    const mag = this.progress?.magnetRange || 0;
    if (mag <= 0 || this.packFull) return [];
    const extras = [];
    const radius = Math.max(1, Math.ceil(mag * 2));
    for (let dy = -1; dy <= 1 && extras.length < maxExtra; dy++) {
      for (let dx = -radius; dx <= radius && extras.length < maxExtra; dx++) {
        for (let dz = -radius; dz <= radius && extras.length < maxExtra; dz++) {
          if (dx === 0 && dy === 0 && dz === 0) continue;
          const x = origin.x + dx;
          const y = origin.y + dy;
          const z = origin.z + dz;
          const block = this.world.getBlock(x, y, z);
          if (!block || block.strength > 3) continue;
          if (Math.random() > 0.35 + mag * 0.25) continue;
          const destroyed = this.world.destroyBlock(x, y, z);
          if (destroyed?.broken && this.addOre(destroyed.type.key)) {
            extras.push(destroyed);
          }
          if (this.packFull) return extras;
        }
      }
    }
    return extras;
  }

  /**
   * Удача жил: шанс заменить обычный блок на более редкую руду того же «этажа».
   */
  applyLuckTransform(type) {
    // world.luckBonus уже = progress.luckBonus + event luck (см. main loop)
    const luck = this.world?.luckBonus || 0;
    if (luck <= 0 || !type) return type;
    if (!['dirt', 'sand', 'clay', 'stone', 'coal'].includes(type.key)) return type;
    if (Math.random() > Math.min(0.45, luck)) return type;

    const depth = Math.max(0, Math.floor(-this.position.y));
    const table = depth < 16 ? ['copper', 'coal', 'iron']
      : depth < 40 ? ['iron', 'silver', 'gold']
        : depth < 64 ? ['gold', 'ruby', 'emerald']
          : ['diamond', 'mythril', 'magma', 'core'];
    const pick = table[Math.floor(Math.random() * table.length)];
    const upgraded = BLOCK_TYPES[pick];
    if (!upgraded) return type;
    return { key: pick, ...upgraded };
  }

  _moveAxis(axis, delta) {
    this.position[axis] += delta;
    const pads = [
      [this.radius, 0.1, this.radius],
      [-this.radius, 0.1, this.radius],
      [this.radius, 0.1, -this.radius],
      [-this.radius, 0.1, -this.radius],
      [this.radius, this.height * 0.5, this.radius],
      [-this.radius, this.height * 0.5, this.radius],
      [this.radius, this.height * 0.9, this.radius],
      [-this.radius, this.height * 0.9, -this.radius],
    ];

    let collided = false;
    for (const [ox, oy, oz] of pads) {
      const wx = this.position.x + ox;
      const wy = this.position.y + oy;
      const wz = this.position.z + oz;
      if (this.world.isSolidWorld(wx, wy, wz)) {
        collided = true;
        break;
      }
    }

    // Границы мира
    const half = WORLD.sizeX / 2 - 0.6;
    if (Math.abs(this.position.x) > half) {
      this.position.x = Math.sign(this.position.x) * half;
      this.velocity.x = 0;
    }
    if (Math.abs(this.position.z) > half) {
      this.position.z = Math.sign(this.position.z) * half;
      this.velocity.z = 0;
    }

    if (collided) {
      this.position[axis] -= delta;
      this.velocity[axis] = 0;
      if (axis === 'y' && delta < 0) this.onGround = true;
    } else if (axis === 'y') {
      this.onGround = false;
    }

    // Пол поверхности / дно
    if (this.position.y < -WORLD.depth + 1.2) {
      this.position.y = -WORLD.depth + 1.2;
      this.velocity.y = 0;
      this.onGround = true;
    }
  }

  _updateCamera(dt) {
    if (!this.camera) return;
    const desired = this.position.clone().add(new THREE.Vector3(
      Math.sin(this.yaw) * -0.5,
      3.6 + Math.min(2, Math.max(0, -this.position.y) * 0.02),
      6.5,
    ));
    // Камера сильнее смотрит вниз при глубине
    desired.y += Math.min(2.5, Math.max(0, -this.position.y) * 0.015);
    this._camCurrent.lerp(desired, 1 - Math.exp(-5 * dt));

    if (this.shake > 0) {
      this._camCurrent.x += (Math.random() - 0.5) * this.shake;
      this._camCurrent.y += (Math.random() - 0.5) * this.shake * 0.6;
    }

    this.camera.position.copy(this._camCurrent);
    this.camLook.copy(this.position).add(new THREE.Vector3(0, 1.1, 0));
    this.camera.lookAt(this.camLook);
  }

  dispose() {
    this.unbindInput();
    this.scene.remove(this.group);
    this.scene.remove(this.flashlight);
    this.scene.remove(this.flashlight.target);
    this.group.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }
}

function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}
