import * as THREE from 'three';

/** Weapon definitions — economy tuned so first upgrade ~30–40s */
export const WEAPON_DEFS = {
  pistol: {
    id: 'pistol',
    name: 'Пистолет',
    damage: 18,
    fireRate: 3.2,
    spread: 0.04,
    pellets: 1,
    speed: 42,
    range: 28,
    ammo: Infinity,
    color: 0xffd166,
    price: 0,
    kind: 'bullet',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Дробовик',
    damage: 12,
    fireRate: 1.1,
    spread: 0.28,
    pellets: 7,
    speed: 36,
    range: 14,
    ammo: 36,
    color: 0xff8a3d,
    price: 35,
    kind: 'bullet',
  },
  rifle: {
    id: 'rifle',
    name: 'Автомат',
    damage: 14,
    fireRate: 9,
    spread: 0.08,
    pellets: 1,
    speed: 52,
    range: 32,
    ammo: 120,
    color: 0x4cc9f0,
    price: 55,
    kind: 'bullet',
  },
  flamethrower: {
    id: 'flamethrower',
    name: 'Огнемёт',
    damage: 6,
    fireRate: 20,
    spread: 0.18,
    pellets: 1,
    speed: 14,
    range: 9,
    ammo: 180,
    color: 0xff5a2a,
    price: 70,
    kind: 'flame',
  },
  rocket: {
    id: 'rocket',
    name: 'Ракетница',
    damage: 90,
    fireRate: 0.7,
    spread: 0.02,
    pellets: 1,
    speed: 28,
    range: 40,
    ammo: 10,
    color: 0xc77dff,
    price: 90,
    kind: 'rocket',
    blastRadius: 4.5,
  },
  minigun: {
    id: 'minigun',
    name: 'Миниган',
    damage: 10,
    fireRate: 18,
    spread: 0.12,
    pellets: 1,
    speed: 55,
    range: 30,
    ammo: 999,
    color: 0xffd700,
    price: 0,
    kind: 'bullet',
    temporary: true,
  },
};

const BULLET_GEO = new THREE.SphereGeometry(0.12, 6, 6);
const ROCKET_GEO = new THREE.CylinderGeometry(0.12, 0.18, 0.55, 6);
const FLAME_GEO = new THREE.SphereGeometry(0.22, 5, 5);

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
      // Shared module geos (BULLET_GEO etc.) must NOT be disposed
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

  /** Call when a combat wave is cleared — expires temporary minigun after its paid wave */
  onWaveCleared() {
    if (this.minigunWavesLeft <= 0) return;
    this.minigunWavesLeft -= 1;
    if (this.minigunWavesLeft <= 0) {
      this.owned.delete('minigun');
      if (this.current === 'minigun') this._equipFallback();
    }
  }

  _equipFallback() {
    const order = ['rifle', 'shotgun', 'flamethrower', 'rocket', 'pistol'];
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
    const order = ['pistol', 'shotgun', 'rifle', 'flamethrower', 'rocket'];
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
    if (def.kind === 'rocket') {
      mesh = new THREE.Mesh(
        ROCKET_GEO,
        new THREE.MeshStandardMaterial({ color: def.color, emissive: def.color, emissiveIntensity: 0.5 }),
      );
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    } else if (def.kind === 'flame') {
      mesh = new THREE.Mesh(
        FLAME_GEO,
        new THREE.MeshBasicMaterial({ color: def.color, transparent: true, opacity: 0.85 }),
      );
      mesh.scale.setScalar(0.4);
    } else {
      mesh = new THREE.Mesh(
        BULLET_GEO,
        new THREE.MeshBasicMaterial({ color: def.color }),
      );
    }
    mesh.position.copy(origin);
    mesh.position.y = Math.max(0.6, origin.y);
    mesh.castShadow = false;
    this.scene.add(mesh);

    // pop-in scale
    mesh.scale.multiplyScalar(0.01);
    this.projectiles.push({
      mesh,
      vel: dir.clone().multiplyScalar(def.speed),
      life: def.range / def.speed,
      damage: def.damage,
      kind: def.kind,
      blastRadius: def.blastRadius || 0,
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
          if (p.kind === 'rocket') {
            onExplosion?.(p.mesh.position.clone(), p.blastRadius, p.damage);
          } else {
            onHit?.(e, p.damage, p.vel.clone().normalize());
          }
          hit = true;
          break;
        }
      }

      if (hit || p.life <= 0 || p.mesh.position.y < -1) {
        if (p.kind === 'rocket' && !hit) {
          onExplosion?.(p.mesh.position.clone(), p.blastRadius, p.damage * 0.5);
        }
        this.scene.remove(p.mesh);
        if (p.mesh.material && p.mesh.material !== undefined) {
          if (!p.mesh.geometry?.userData?.shared) {
            // shared geos — only dispose materials
          }
          p.mesh.material.dispose();
        }
        this.projectiles.splice(i, 1);
      }
    }
  }

  createWeaponCrate(position) {
    const group = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.7, 0.9),
      new THREE.MeshStandardMaterial({ color: 0xc4a35a, roughness: 0.7 }),
    );
    box.position.y = 0.35;
    box.castShadow = true;
    box.receiveShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.12, 0.95),
      new THREE.MeshStandardMaterial({ color: 0xe8a317, emissive: 0xe8a317, emissiveIntensity: 0.35 }),
    );
    stripe.position.y = 0.5;
    group.add(box, stripe);
    group.position.copy(position);
    group.position.y = 0;
    group.scale.setScalar(0.01);
    group.userData = { kind: 'crate', popIn: 0.35, bob: Math.random() * Math.PI * 2 };
    this.scene.add(group);

    const ids = Object.keys(WEAPON_DEFS).filter((id) => id !== 'pistol' && id !== 'minigun' && !this.owned.has(id));
    const pool = ids.length ? ids : ['shotgun', 'rifle', 'flamethrower', 'rocket'];
    const weaponId = pool[Math.floor(Math.random() * pool.length)];
    return { mesh: group, weaponId, alive: true };
  }
}
