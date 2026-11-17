import * as THREE from 'three';

/** Plane catalog — balanced for early upgrades (~30–40s first buy). */
export const PLANES = [
  {
    id: 'cropduster',
    name: 'Кукурузник',
    emoji: '🌾',
    desc: 'Лёгкий старт. Отзывчивый и экономичный.',
    price: 0,
    color: 0xf2d24b,
    accent: 0xe85d3a,
    maxSpeed: 38,
    accel: 18,
    turn: 1.55,
    lift: 1.1,
    fuelUse: 0.55,
    mass: 1,
    propeller: true,
    engines: 1,
    style: 'prop',
  },
  {
    id: 'seaplane',
    name: 'Гидроплан',
    emoji: '🛟',
    desc: 'Стабильнее над водой, чуть быстрее.',
    price: 180,
    color: 0x5ec8ff,
    accent: 0xffffff,
    maxSpeed: 44,
    accel: 20,
    turn: 1.4,
    lift: 1.15,
    fuelUse: 0.6,
    mass: 1.05,
    propeller: true,
    engines: 1,
    style: 'sea',
  },
  {
    id: 'cargo',
    name: 'Грузовой',
    emoji: '📦',
    desc: 'Двухмоторник. Больше награда за рейс.',
    price: 480,
    color: 0x6b8f71,
    accent: 0xd4c27a,
    maxSpeed: 48,
    accel: 16,
    turn: 1.15,
    lift: 1.2,
    fuelUse: 0.72,
    mass: 1.35,
    propeller: true,
    engines: 2,
    style: 'cargo',
    rewardMul: 1.25,
  },
  {
    id: 'jet',
    name: 'Реактивный',
    emoji: '🚀',
    desc: 'Максимум скорости и вау-эффект.',
    price: 1200,
    color: 0xe8eef5,
    accent: 0x3a6cff,
    maxSpeed: 72,
    accel: 28,
    turn: 1.35,
    lift: 1.25,
    fuelUse: 0.95,
    mass: 1.15,
    propeller: false,
    engines: 2,
    style: 'jet',
    rewardMul: 1.15,
  },
];

export function getPlaneDef(id) {
  return PLANES.find((p) => p.id === id) || PLANES[0];
}

/**
 * Arcade flight model with propeller, wing smoke and laggy chase camera.
 */
export class PlaneController {
  constructor(scene, camera, def, upgrades = { speed: 0, fuel: 0 }) {
    this.scene = scene;
    this.camera = camera;
    this.def = def;
    this.upgrades = upgrades;

    this.group = new THREE.Group();
    this.group.name = 'playerPlane';
    this.mesh = this._buildMesh(def);
    this.group.add(this.mesh);
    scene.add(this.group);

    this.velocity = new THREE.Vector3();
    this.speed = 0;
    this.pitch = 0;
    this.yaw = 0;
    this.roll = 0;
    this.throttle = 0.55;
    this.nitro = 0;
    this.onGround = false;
    this.alive = true;
    this.fuel = this.maxFuel;
    this.cargo = null;
    this.cargoMesh = null;

    this.input = { pitch: 0, roll: 0, yaw: 0, throttle: 0, nitro: false, brake: false };
    this.shake = 0;
    this.boostPulse = 0;

    this.smoke = this._createSmoke();
    this.propellers = [];
    this.mesh.traverse((o) => {
      if (o.userData && o.userData.isProp) this.propellers.push(o);
    });

    this._camPos = new THREE.Vector3();
    this._camLook = new THREE.Vector3();
    this._desiredCam = new THREE.Vector3();
    this._tmp = new THREE.Vector3();
    this._forward = new THREE.Vector3();
    this._up = new THREE.Vector3(0, 1, 0);
    this._quat = new THREE.Quaternion();
    this._euler = new THREE.Euler();

    this.spawn(new THREE.Vector3(0, 4, 0), 0);
  }

  get maxFuel() {
    return 100 + this.upgrades.fuel * 28;
  }

  get maxSpeed() {
    return this.def.maxSpeed * (1 + this.upgrades.speed * 0.1);
  }

  get accel() {
    return this.def.accel * (1 + this.upgrades.speed * 0.06);
  }

  get rewardMul() {
    return this.def.rewardMul || 1;
  }

  spawn(pos, yaw = 0) {
    this.group.position.copy(pos);
    this.yaw = yaw;
    this.pitch = 0;
    this.roll = 0;
    this.speed = 8;
    this.throttle = 0.6;
    this.nitro = 0;
    this.velocity.set(0, 0, 0);
    this.fuel = this.maxFuel;
    this.alive = true;
    this.onGround = false;
    this.shake = 0;
    this._applyOrientation();
    this._snapCamera(true);
  }

  setDefinition(def) {
    this.def = def;
    if (this.mesh) {
      this.group.remove(this.mesh);
      this._disposeObject(this.mesh);
    }
    this.mesh = this._buildMesh(def);
    this.group.add(this.mesh);
    this.propellers = [];
    this.mesh.traverse((o) => {
      if (o.userData && o.userData.isProp) this.propellers.push(o);
    });
    if (this.cargo) this.attachCargo(this.cargo);
  }

  setInput(partial) {
    Object.assign(this.input, partial);
  }

  attachCargo(order) {
    this.detachCargo();
    this.cargo = order;
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.5, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xc4782a, roughness: 0.7, metalness: 0.1 }),
    );
    box.position.set(0, -0.85, 0.1);
    box.castShadow = true;
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.5, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x333333 }),
    );
    strap.position.y = 0.35;
    box.add(strap);
    box.scale.setScalar(0.01);
    this.cargoMesh = box;
    this.group.add(box);
    this._cargoPop = 0;
  }

  detachCargo() {
    if (this.cargoMesh) {
      this.group.remove(this.cargoMesh);
      this._disposeObject(this.cargoMesh);
      this.cargoMesh = null;
    }
    this.cargo = null;
  }

  addShake(amount) {
    this.shake = Math.min(1.2, this.shake + amount);
  }

  applyBoost(amount = 1) {
    this.nitro = Math.max(this.nitro, amount);
    this.boostPulse = 0.5;
    this.addShake(0.25);
  }

  update(dt, world) {
    if (!this.alive) {
      this._updateCamera(dt);
      return;
    }

    const inp = this.input;
    const turn = this.def.turn;

    // Throttle
    if (inp.throttle > 0) this.throttle = Math.min(1, this.throttle + dt * 0.7);
    else if (inp.throttle < 0 || inp.brake) this.throttle = Math.max(0.05, this.throttle - dt * 0.9);
    else this.throttle += (0.55 - this.throttle) * Math.min(1, dt * 1.2);

    if (inp.nitro && this.fuel > 1) {
      this.nitro = Math.min(1.4, this.nitro + dt * 2.2);
      this.fuel = Math.max(0, this.fuel - dt * 8);
      this.addShake(dt * 0.35);
    } else {
      this.nitro = Math.max(0, this.nitro - dt * 1.4);
    }

    // Orientation (arcade: yaw from roll + input)
    this.pitch += inp.pitch * turn * 1.1 * dt;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -0.85, 0.7);
    this.roll += inp.roll * turn * 1.6 * dt;
    this.roll = THREE.MathUtils.clamp(this.roll, -0.95, 0.95);
    // Auto-center roll/pitch lightly
    if (Math.abs(inp.roll) < 0.05) this.roll *= 1 - Math.min(1, dt * 1.8);
    if (Math.abs(inp.pitch) < 0.05) this.pitch *= 1 - Math.min(1, dt * 0.9);

    this.yaw += (-this.roll * 1.35 + inp.yaw * turn) * dt;
    this._applyOrientation();

    // Speed
    const targetSpeed = this.maxSpeed * this.throttle * (1 + this.nitro * 0.55);
    const accel = this.accel * (this.nitro > 0.2 ? 1.4 : 1);
    if (this.speed < targetSpeed) this.speed = Math.min(targetSpeed, this.speed + accel * dt);
    else this.speed = Math.max(targetSpeed, this.speed - accel * 0.7 * dt);
    if (inp.brake) this.speed = Math.max(4, this.speed - 28 * dt);

    // Fuel burn
    const burn = this.def.fuelUse * (0.35 + this.throttle) * (1 + this.nitro) * dt;
    this.fuel = Math.max(0, this.fuel - burn);
    if (this.fuel <= 0) {
      this.throttle = Math.min(this.throttle, 0.15);
      this.nitro = 0;
    }

    // Move along nose (−Z local). Object3D.getWorldDirection() is +Z — wrong for this mesh.
    this._noseDirection(this._forward);
    this.velocity.copy(this._forward).multiplyScalar(this.speed);

    // Lift / gravity arcade
    const lift = Math.max(0, this.speed / this.maxSpeed) * this.def.lift * 18;
    const gravity = 16 / this.def.mass;
    this.velocity.y += (lift - gravity) * dt;
    this.velocity.y += -this.pitch * this.speed * 0.55 * dt;

    this.group.position.addScaledVector(this.velocity, dt);

    // Water / ground
    const waterY = 0.4;
    const islandHit = world?.getGroundHeight?.(this.group.position.x, this.group.position.z) ?? waterY;
    const groundY = Math.max(waterY, islandHit);
    const gear = 0.9;
    if (this.group.position.y < groundY + gear) {
      this.group.position.y = groundY + gear;
      if (this.velocity.y < -12) {
        this._crash();
      } else {
        this.velocity.y = Math.max(0, this.velocity.y);
        this.onGround = true;
        if (Math.abs(this.pitch) > 0.45 || Math.abs(this.roll) > 0.7) {
          if (this.speed > 22) this._crash();
        }
        // Friction on runway
        this.speed *= 1 - Math.min(0.6, dt * 0.8);
        this.pitch *= 1 - Math.min(1, dt * 3);
        this.roll *= 1 - Math.min(1, dt * 3);
      }
    } else {
      this.onGround = false;
    }

    // Soft world bounds
    const lim = 420;
    this.group.position.x = THREE.MathUtils.clamp(this.group.position.x, -lim, lim);
    this.group.position.z = THREE.MathUtils.clamp(this.group.position.z, -lim, lim);
    this.group.position.y = Math.min(160, this.group.position.y);

    // Propellers
    const spin = this.speed * 0.45 + this.throttle * 28 + this.nitro * 20;
    for (const p of this.propellers) p.rotation.z += spin * dt;

    // Smoke trail
    this._updateSmoke(dt);

    // Cargo pop-in
    if (this.cargoMesh && this.cargoMesh.scale.x < 1) {
      this._cargoPop = Math.min(1, (this._cargoPop || 0) + dt * 4);
      const s = this._easeOutBack(this._cargoPop);
      this.cargoMesh.scale.setScalar(s);
    }

    this.boostPulse = Math.max(0, this.boostPulse - dt);
    this.shake = Math.max(0, this.shake - dt * 1.5);
    this._updateCamera(dt);
  }

  _crash() {
    if (!this.alive) return;
    this.alive = false;
    this.speed = 0;
    this.addShake(0.9);
  }

  _applyOrientation() {
    this._euler.set(this.pitch, this.yaw, this.roll, 'YXZ');
    this.group.quaternion.setFromEuler(this._euler);
  }

  /** Nose / flight axis in world space (mesh nose is local −Z). */
  _noseDirection(out) {
    return out.set(0, 0, -1).applyQuaternion(this.group.quaternion).normalize();
  }

  _snapCamera(hard = false) {
    this._noseDirection(this._forward);
    this._desiredCam
      .copy(this.group.position)
      .addScaledVector(this._forward, -12 - this.nitro * 4)
      .add(this._up.clone().multiplyScalar(4.5));
    if (hard) {
      this._camPos.copy(this._desiredCam);
      this.camera.position.copy(this._camPos);
    }
  }

  _updateCamera(dt) {
    this._noseDirection(this._forward);
    // Lag behind more when accelerating / nitro — cinematic pullback
    const pull = 11 + this.speed * 0.08 + this.nitro * 6 + this.boostPulse * 4;
    const height = 3.8 + this.speed * 0.02;
    this._desiredCam
      .copy(this.group.position)
      .addScaledVector(this._forward, -pull)
      .y += height;

    const lag = 1 - Math.exp(-(this.nitro > 0.2 ? 2.2 : 4.5) * dt);
    this._camPos.lerp(this._desiredCam, lag);

    // Camera shake
    if (this.shake > 0.01) {
      const s = this.shake * this.shake;
      this._camPos.x += (Math.random() - 0.5) * s * 1.4;
      this._camPos.y += (Math.random() - 0.5) * s * 1.0;
      this._camPos.z += (Math.random() - 0.5) * s * 1.4;
    }

    this.camera.position.copy(this._camPos);
    this._camLook.copy(this.group.position).addScaledVector(this._forward, 8);
    this._camLook.y += 1.2;
    this.camera.lookAt(this._camLook);
  }

  _createSmoke() {
    const count = 48;
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const ages = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      ages[i] = 1;
      positions[i * 3 + 1] = -999;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xdde6f0,
      size: 0.55,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    return { points, positions, ages, count, cursor: 0, acc: 0 };
  }

  _updateSmoke(dt) {
    const sm = this.smoke;
    sm.acc += dt;
    const emit = this.speed > 10 || this.nitro > 0.1;
    if (emit && sm.acc > 0.03) {
      sm.acc = 0;
      this._noseDirection(this._forward);
      const right = this._tmp.crossVectors(this._forward, this._up).normalize();
      for (const side of [-1, 1]) {
        const i = sm.cursor % sm.count;
        sm.cursor++;
        const wx = this.group.position.x + right.x * side * 1.4 - this._forward.x * 1.2;
        const wy = this.group.position.y - 0.2;
        const wz = this.group.position.z + right.z * side * 1.4 - this._forward.z * 1.2;
        sm.positions[i * 3] = wx;
        sm.positions[i * 3 + 1] = wy;
        sm.positions[i * 3 + 2] = wz;
        sm.ages[i] = 0;
      }
    }
    for (let i = 0; i < sm.count; i++) {
      if (sm.ages[i] >= 1) continue;
      sm.ages[i] += dt * 0.7;
      sm.positions[i * 3 + 1] += dt * 0.8;
      if (sm.ages[i] >= 1) sm.positions[i * 3 + 1] = -999;
    }
    sm.points.geometry.attributes.position.needsUpdate = true;
    sm.points.material.opacity = 0.25 + this.nitro * 0.25;
  }

  _buildMesh(def) {
    const root = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: def.color,
      roughness: 0.45,
      metalness: 0.25,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: def.accent,
      roughness: 0.4,
      metalness: 0.3,
    });
    const dark = new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.55, metalness: 0.4 });

    const fuselage = new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 2.2, 4, 10), bodyMat);
    fuselage.rotation.x = Math.PI / 2; // capsule Y → local Z (nose toward -Z after cone)
    fuselage.castShadow = true;
    root.add(fuselage);

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 10), accentMat);
    nose.rotation.x = -Math.PI / 2; // cone tip toward local -Z
    nose.position.z = -1.55;
    nose.castShadow = true;
    root.add(nose);

    const cockpit = new THREE.Mesh(
      new THREE.SphereGeometry(0.38, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x88d7ff, roughness: 0.2, metalness: 0.6, transparent: true, opacity: 0.85 }),
    );
    cockpit.position.set(0, 0.35, -0.2);
    root.add(cockpit);

    const wing = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.12, 1.1), bodyMat);
    wing.position.set(0, 0, 0.15);
    wing.castShadow = true;
    root.add(wing);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.55), bodyMat);
    tail.position.set(0, 0.15, 1.35);
    root.add(tail);

    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.7, 0.55), accentMat);
    fin.position.set(0, 0.45, 1.35);
    root.add(fin);

    if (def.style === 'sea') {
      const floatGeo = new THREE.CapsuleGeometry(0.18, 1.6, 3, 6);
      for (const x of [-0.7, 0.7]) {
        const f = new THREE.Mesh(floatGeo, dark);
        f.rotation.z = Math.PI / 2;
        f.position.set(x, -0.55, 0.1);
        root.add(f);
      }
    }

    if (def.style === 'cargo') {
      const hold = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 1.6), accentMat);
      hold.position.set(0, -0.15, 0.3);
      hold.castShadow = true;
      root.add(hold);
    }

    if (def.style === 'jet') {
      wing.scale.set(1.1, 1, 1.15);
      const engineGeo = new THREE.CylinderGeometry(0.18, 0.22, 1.1, 8);
      for (const x of [-1.2, 1.2]) {
        const e = new THREE.Mesh(engineGeo, dark);
        e.rotation.x = Math.PI / 2;
        e.position.set(x, -0.25, 0.2);
        root.add(e);
      }
    } else if (def.engines === 2) {
      for (const x of [-1.35, 1.35]) {
        const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.7, 8), dark);
        nacelle.rotation.x = Math.PI / 2;
        nacelle.position.set(x, -0.05, -0.1);
        root.add(nacelle);
        const prop = this._makeProp();
        prop.position.set(x, -0.05, -0.5);
        root.add(prop);
      }
    }

    if (def.propeller && def.engines === 1) {
      const prop = this._makeProp();
      prop.position.set(0, 0, -1.85);
      root.add(prop);
    }

    // Nose points toward local −Z; flight uses _noseDirection(), not getWorldDirection().
    return root;
  }

  _makeProp() {
    const g = new THREE.Group();
    g.userData.isProp = true;
    const hub = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.6 }),
    );
    g.add(hub);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xeee6d8, roughness: 0.4 });
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.1, 0.04), bladeMat);
      blade.position.y = 0.45;
      const pivot = new THREE.Group();
      pivot.rotation.z = (i * Math.PI * 2) / 3;
      pivot.add(blade);
      g.add(pivot);
    }
    return g;
  }

  _easeOutBack(t) {
    const c = 1.70158;
    return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2;
  }

  _disposeObject(root) {
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  dispose() {
    this.detachCargo();
    if (this.group) {
      this.scene.remove(this.group);
      this._disposeObject(this.group);
    }
    if (this.smoke?.points) {
      this.scene.remove(this.smoke.points);
      this.smoke.points.geometry.dispose();
      this.smoke.points.material.dispose();
    }
  }
}
