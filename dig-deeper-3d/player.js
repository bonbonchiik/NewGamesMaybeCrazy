import * as THREE from 'three';
import { WORLD } from './voxel_world.js';

const UPGRADES = {
  drill:   { label: 'Мощность бура', base: 1, step: 0.55, baseCost: 22, costMul: 1.65 },
  pack:    { label: 'Вместимость',   base: 12, step: 6,   baseCost: 18, costMul: 1.55 },
  speed:   { label: 'Скорость',      base: 5.2, step: 0.7, baseCost: 28, costMul: 1.6 },
  jetpack: { label: 'Джетпак',       base: 1.6, step: 0.55, baseCost: 35, costMul: 1.7 },
};

export { UPGRADES };

export class Player {
  constructor(scene, world, audio) {
    this.scene = scene;
    this.world = world;
    this.audio = audio;

    this.levels = { drill: 0, pack: 0, speed: 0, jetpack: 0 };
    this.coins = 0;
    this.inventory = {};
    this.superDrillUntil = 0;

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
    return {
      drill: UPGRADES.drill.base + this.levels.drill * UPGRADES.drill.step,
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
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x2f6fed, roughness: 0.55, metalness: 0.1 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b2433, roughness: 0.7 });
    const accent = new THREE.MeshStandardMaterial({
      color: 0xffc94a,
      roughness: 0.35,
      metalness: 0.45,
      emissive: 0xffb000,
      emissiveIntensity: 0.35,
    });
    const skin = new THREE.MeshStandardMaterial({ color: 0xffd3a8, roughness: 0.7 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.75, 0.4), bodyMat);
    torso.position.y = 0.85;
    torso.castShadow = true;
    this.group.add(torso);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.48, 0.48), skin);
    head.position.y = 1.45;
    head.castShadow = true;
    this.group.add(head);

    const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.22, 0.54), accent);
    helmet.position.y = 1.66;
    this.group.add(helmet);

    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xfff6d0, emissive: 0xfff0b0, emissiveIntensity: 1.2 }),
    );
    lamp.position.set(0, 1.66, 0.28);
    this.group.add(lamp);
    this.lamp = lamp;

    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.28), darkMat);
    legL.position.set(-0.18, 0.28, 0);
    const legR = legL.clone();
    legR.position.x = 0.18;
    this.group.add(legL, legR);

    const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), bodyMat);
    armL.position.set(-0.48, 0.9, 0);
    const armR = armL.clone();
    armR.position.x = 0.48;
    this.group.add(armL, armR);
    this.armR = armR;

    const pick = new THREE.Group();
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), darkMat);
    handle.rotation.z = Math.PI / 2.6;
    const headPick = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.35), accent);
    headPick.position.set(0.28, 0.12, 0);
    pick.add(handle, headPick);
    pick.position.set(0.55, 0.95, 0.15);
    this.group.add(pick);
    this.pick = pick;

    this.group.scale.set(0.01, 0.01, 0.01);
    this._spawnAnim = 0;
  }

  bindInput(dom) {
    window.addEventListener('keydown', this._boundKeyDown);
    window.addEventListener('keyup', this._boundKeyUp);

    this._onPointerDown = (e) => {
      if (e.target.closest?.('button, .shop-panel, .modal, .stick-zone')) return;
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
        // *3.2 — сочность и цикл «первый апгрейд за ~30–40с»
        const power = stats.drill * 3.2 * (this.superDrillActive ? 3.2 : 1);
        const result = this.world.damageBlock(target.x, target.y, target.z, power, dt);
        this.shake = Math.max(this.shake, 0.12 + (result?.progress || 0) * 0.15);
        this.pick.rotation.x = Math.sin(now * 0.025) * 0.7;
        this.armR.rotation.x = Math.sin(now * 0.025) * 0.5;
        if (Math.random() < 0.12) this.audio?.digHit();

        if (result?.broken) {
          this.audio?.digBreak();
          this.addOre(result.type.key);
          this.shake = 0.28;
          dugResult = { dug: result };
        }
      } else {
        this.world.hideCrack();
      }
    } else {
      this.world.hideCrack();
      this.pick.rotation.x *= 0.8;
      this.armR.rotation.x *= 0.8;
    }

    this.group.position.copy(this.position);
    this.group.rotation.y = this.yaw;

    // Фонарик — ярче глубже
    const depth = Math.max(0, -this.position.y);
    const intensity = THREE.MathUtils.clamp((depth - 6) / 18, 0, 2.8);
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

    // Приоритет: вниз под ногами (жанр dig deeper), затем вперёд-вниз и вперёд
    const candidates = [
      this.world.worldToGrid(px, py - 0.2, pz),
      this.world.worldToGrid(px, py - 1.05, pz),
      this.world.worldToGrid(px + fx * 0.55, py - 0.2, pz + fz * 0.55),
      this.world.worldToGrid(px + fx * 0.55, py - 1.05, pz + fz * 0.55),
      this.world.worldToGrid(px + fx * 0.85, py + 0.35, pz + fz * 0.85),
      this.world.worldToGrid(px + fx * 0.85, py + 0.9, pz + fz * 0.85),
    ];

    for (const c of candidates) {
      if (this.world.getBlock(c.x, c.y, c.z)) return c;
    }
    return null;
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
