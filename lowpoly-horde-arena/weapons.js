import * as THREE from 'three';

/** Expanded arsenal — shop unlocks gated by meta tiers */
export const WEAPON_DEFS = {
  pistol: {
    id: 'pistol', name: 'Пистолет', damage: 18, fireRate: 3.2, spread: 0.04,
    pellets: 1, speed: 42, range: 28, ammo: Infinity, color: 0xffd166, price: 0, kind: 'bullet', tier: 1,
  },
  shotgun: {
    id: 'shotgun', name: 'Дробовик', damage: 12, fireRate: 1.1, spread: 0.28,
    pellets: 7, speed: 36, range: 14, ammo: 36, color: 0xff8a3d, price: 35, kind: 'bullet', tier: 1,
  },
  smg: {
    id: 'smg', name: 'ПП', damage: 9, fireRate: 14, spread: 0.14,
    pellets: 1, speed: 48, range: 24, ammo: 150, color: 0x90ee90, price: 45, kind: 'bullet', tier: 2,
  },
  rifle: {
    id: 'rifle', name: 'Автомат', damage: 14, fireRate: 9, spread: 0.08,
    pellets: 1, speed: 52, range: 32, ammo: 120, color: 0x4cc9f0, price: 55, kind: 'bullet', tier: 2,
  },
  crossbow: {
    id: 'crossbow', name: 'Арбалет', damage: 55, fireRate: 1.4, spread: 0.01,
    pellets: 1, speed: 40, range: 36, ammo: 24, color: 0xc4a484, price: 60, kind: 'bullet', tier: 3,
  },
  flamethrower: {
    id: 'flamethrower', name: 'Огнемёт', damage: 6, fireRate: 20, spread: 0.18,
    pellets: 1, speed: 14, range: 9, ammo: 180, color: 0xff5a2a, price: 70, kind: 'flame', tier: 3,
  },
  freeze: {
    id: 'freeze', name: 'Крио-луч', damage: 8, fireRate: 12, spread: 0.06,
    pellets: 1, speed: 30, range: 18, ammo: 100, color: 0x7ad7ff, price: 75, kind: 'freeze', tier: 4,
  },
  sniper: {
    id: 'sniper', name: 'Снайперка', damage: 95, fireRate: 0.85, spread: 0.005,
    pellets: 1, speed: 70, range: 50, ammo: 18, color: 0xb8f2e6, price: 85, kind: 'bullet', tier: 4,
  },
  rocket: {
    id: 'rocket', name: 'Ракетница', damage: 90, fireRate: 0.7, spread: 0.02,
    pellets: 1, speed: 28, range: 40, ammo: 10, color: 0xc77dff, price: 90, kind: 'rocket', blastRadius: 4.5, tier: 5,
  },
  laser: {
    id: 'laser', name: 'Лазер', damage: 22, fireRate: 6, spread: 0.0,
    pellets: 1, speed: 80, range: 40, ammo: 80, color: 0xff2d55, price: 100, kind: 'laser', tier: 5,
  },
  plasma: {
    id: 'plasma', name: 'Плазма', damage: 35, fireRate: 3.5, spread: 0.05,
    pellets: 1, speed: 34, range: 28, ammo: 50, color: 0x39ff14, price: 120, kind: 'plasma', blastRadius: 2.2, tier: 7,
  },
  grenade: {
    id: 'grenade', name: 'Гранатомёт', damage: 70, fireRate: 1.0, spread: 0.08,
    pellets: 1, speed: 22, range: 26, ammo: 14, color: 0xffaa00, price: 110, kind: 'rocket', blastRadius: 3.6, tier: 7,
  },
  minigun: {
    id: 'minigun', name: 'Миниган', damage: 10, fireRate: 18, spread: 0.12,
    pellets: 1, speed: 55, range: 30, ammo: 999, color: 0xffd700, price: 0, kind: 'bullet', temporary: true, tier: 99,
  },
};

export const SHOP_ORDER = [
  'shotgun', 'smg', 'rifle', 'crossbow', 'flamethrower',
  'freeze', 'sniper', 'rocket', 'laser', 'plasma', 'grenade',
];

const BULLET_GEO = new THREE.SphereGeometry(0.12, 6, 6);
const ROCKET_GEO = new THREE.CylinderGeometry(0.12, 0.18, 0.55, 6);
const FLAME_GEO = new THREE.SphereGeometry(0.22, 5, 5);
const BOLT_GEO = new THREE.CylinderGeometry(0.05, 0.08, 0.5, 5);
const LASER_GEO = new THREE.BoxGeometry(0.08, 0.08, 0.7);

export class WeaponSystem {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.projectiles = [];
    this.owned = new Set(['pistol']);
    this.current = 'pistol';
    this.ammo = { pistol: Infinity };
    this.cooldown = 0;
    this.minigunWavesLeft = 0;
  }

  reset() {
    this.clearProjectiles();
    this.owned = new Set(['pistol']);
    this.current = 'pistol';
    this.ammo = { pistol: Infinity };
    this.cooldown = 0;
    this.minigunWavesLeft = 0;
  }

  clearProjectiles() {
    for (const p of this.projectiles) {
      this.scene.remove(p.mesh);
      if (p.mesh.material) {
        if (Array.isArray(p.mesh.material)) p.mesh.material.forEach((m) => m.dispose());
        else p.mesh.material.dispose();
      }
    }
    this.projectiles.length = 0;
  }

  getDef() {
    return WEAPON_DEFS[this.current];
  }

  own(id) {
    const def = WEAPON_DEFS[id];
    if (!def) return false;
    this.owned.add(id);
    if (this.ammo[id] == null || this.ammo[id] === 0) {
      this.ammo[id] = def.ammo;
    } else if (Number.isFinite(def.ammo)) {
      this.ammo[id] = (this.ammo[id] || 0) + Math.floor(def.ammo * 0.5);
    }
    this.current = id;
    return true;
  }

  grantMinigun(waves = 1) {
    this.own('minigun');
    this.ammo.minigun = 999;
    this.minigunWavesLeft = waves;
    this.current = 'minigun';
  }

  onWaveCleared() {
    if (this.minigunWavesLeft <= 0) return;
    this.minigunWavesLeft -= 1;
    if (this.minigunWavesLeft <= 0) {
      this.owned.delete('minigun');
      if (this.current === 'minigun') this._equipFallback();
    }
  }

  _equipFallback() {
    const order = ['plasma', 'laser', 'rifle', 'smg', 'shotgun', 'flamethrower', 'rocket', 'sniper', 'crossbow', 'freeze', 'grenade', 'pistol'];
    for (const id of order) {
      if (!this.owned.has(id)) continue;
      const ammo = this.ammo[id];
      if (ammo === undefined || ammo > 0 || !Number.isFinite(ammo)) {
        this.current = id;
        return;
      }
    }
    this.current = 'pistol';
    this.owned.add('pistol');
    this.ammo.pistol = Infinity;
  }

  selectSlot(n) {
    const order = ['pistol', 'shotgun', 'smg', 'rifle', 'flamethrower', 'rocket', 'sniper', 'laser', 'freeze', 'crossbow'];
    const id = order[n - 1];
    if (id && this.owned.has(id)) this.current = id;
  }

  tryFire(origin, dir, audio) {
    let def = this.getDef();
    if (!def || this.cooldown > 0) return false;
    let ammo = this.ammo[def.id];
    if (ammo !== undefined && ammo <= 0) {
      this._equipFallback();
      def = this.getDef();
      ammo = this.ammo[def.id];
      if (ammo !== undefined && ammo <= 0) return false;
    }

    this.cooldown = 1 / def.fireRate;
    if (Number.isFinite(ammo)) this.ammo[def.id] = ammo - 1;

    audio?.shoot(def.id);

    for (let i = 0; i < def.pellets; i++) {
      const d = dir.clone().normalize();
      if (def.spread > 0) {
        d.x += (Math.random() - 0.5) * def.spread;
        d.z += (Math.random() - 0.5) * def.spread;
        d.normalize();
      }
      this._spawnProjectile(origin, d, def);
    }
    return true;
  }

  _spawnProjectile(origin, dir, def) {
    let mesh;
    const matOpts = { color: def.color, emissive: def.color, emissiveIntensity: 0.45 };
    if (def.kind === 'rocket' || def.kind === 'plasma') {
      mesh = new THREE.Mesh(ROCKET_GEO, new THREE.MeshStandardMaterial(matOpts));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    } else if (def.kind === 'flame') {
      mesh = new THREE.Mesh(FLAME_GEO, new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85 }));
      mesh.scale.setScalar(0.4);
    } else if (def.kind === 'freeze') {
      mesh = new THREE.Mesh(BULLET_GEO, new THREE.MeshBasicMaterial({ color: def.color }));
      mesh.scale.setScalar(1.3);
    } else if (def.kind === 'laser') {
      mesh = new THREE.Mesh(LASER_GEO, new THREE.MeshBasicMaterial({ color: def.color }));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    } else if (def.id === 'crossbow') {
      mesh = new THREE.Mesh(BOLT_GEO, new THREE.MeshStandardMaterial(matOpts));
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    } else {
      mesh = new THREE.Mesh(BULLET_GEO, new THREE.MeshBasicMaterial({ color: def.color }));
    }
    mesh.position.copy(origin);
    mesh.position.y = Math.max(0.6, origin.y);
    this.scene.add(mesh);
    mesh.scale.multiplyScalar(0.01);

    this.projectiles.push({
      mesh,
      vel: dir.clone().multiplyScalar(def.speed),
      life: def.range / def.speed,
      damage: def.damage,
      kind: def.kind,
      blastRadius: def.blastRadius || 0,
      slow: def.kind === 'freeze' ? 0.45 : 0,
      age: 0,
      pop: 0.18,
    });
  }

  update(dt, enemies, onHit, onExplosion) {
    if (this.cooldown > 0) this.cooldown -= dt;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.life -= dt;

      if (p.pop > 0) {
        p.pop -= dt;
        const t = 1 - Math.max(0, p.pop) / 0.18;
        const s = 0.2 + 0.8 * Math.min(1, t);
        if (p.kind === 'flame') p.mesh.scale.setScalar(s * (0.6 + p.age * 1.2));
        else if (p.kind === 'laser') p.mesh.scale.set(s, s, s * 1.4);
        else p.mesh.scale.setScalar(s);
      }

      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.kind === 'flame') {
        p.mesh.material.opacity = Math.max(0, 0.85 - p.age * 1.2);
        p.mesh.scale.setScalar(0.5 + p.age * 2);
      }

      let hit = false;
      for (const e of enemies) {
        if (!e.alive) continue;
        const dx = e.mesh.position.x - p.mesh.position.x;
        const dz = e.mesh.position.z - p.mesh.position.z;
        const r = e.radius + (p.kind === 'flame' ? 0.5 : 0.25);
        if (dx * dx + dz * dz < r * r) {
          if (p.kind === 'rocket' || p.kind === 'plasma') {
            onExplosion?.(p.mesh.position.clone(), p.blastRadius, p.damage);
          } else {
            onHit?.(e, p.damage, p.vel.clone().normalize(), p.slow);
          }
          hit = true;
          break;
        }
      }

      if (hit || p.life <= 0 || p.mesh.position.y < -1) {
        if ((p.kind === 'rocket' || p.kind === 'plasma') && !hit) {
          onExplosion?.(p.mesh.position.clone(), p.blastRadius, p.damage * 0.5);
        }
        this.scene.remove(p.mesh);
        p.mesh.material?.dispose?.();
        this.projectiles.splice(i, 1);
      }
    }
  }

  createWeaponCrate(position, meta) {
    const group = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.7, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xc4a35a, roughness: 0.7 }),
    );
    box.position.y = 0.35;
    box.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.12, 0.95),
      new THREE.MeshStandardMaterial({ color: 0xe8a317, emissive: 0xe8a317, emissiveIntensity: 0.35 }),
    );
    stripe.position.y = 0.5;
    const latch = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.08, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.6 }),
    );
    latch.position.set(0, 0.72, 0.35);
    group.add(box, stripe, latch);
    group.position.copy(position);
    group.scale.setScalar(0.01);
    group.userData = { kind: 'crate', popIn: 0.35, bob: Math.random() * Math.PI * 2 };
    this.scene.add(group);

    const ids = SHOP_ORDER.filter((id) => {
      if (this.owned.has(id)) return false;
      if (meta && !meta.isUnlocked(id)) return false;
      return true;
    });
    const pool = ids.length ? ids : ['shotgun', 'rifle', 'smg'];
    const weaponId = pool[Math.floor(Math.random() * pool.length)];
    return { mesh: group, weaponId, alive: true };
  }

  createGoldCrate(position) {
    const group = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.85, 1.1),
      new THREE.MeshStandardMaterial({ color: 0xffd700, metalness: 0.7, roughness: 0.25, emissive: 0xaa7700, emissiveIntensity: 0.5 }),
    );
    box.position.y = 0.45;
    box.castShadow = true;
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffe066, emissiveIntensity: 0.8 }),
    );
    gem.position.y = 1.05;
    group.add(box, gem);
    group.position.copy(position);
    group.position.y = 8;
    group.userData = { kind: 'goldCrate', fall: true, bob: 0, gem };
    this.scene.add(group);
    return { mesh: group, alive: true, coins: 40 + Math.floor(Math.random() * 40) };
  }
}
