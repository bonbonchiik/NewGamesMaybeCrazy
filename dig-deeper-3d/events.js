import * as THREE from 'three';

const EVENT_GAP_MIN = 45;
const EVENT_GAP_MAX = 60;

/**
 * Случайные мировые события: золотая лихорадка, ящик, редкая жила.
 */
export class EventSystem {
  constructor(scene, audio) {
    this.scene = scene;
    this.audio = audio;
    this.nextIn = 12 + Math.random() * 8; // первое чуть раньше
    this.active = null; // { type, until, label }
    this.goldRushUntil = 0;
    this.luckBoostUntil = 0;
    this.crate = null;
    this.rareNode = null;
    this._bannerCb = null;
    this._group = new THREE.Group();
    this.scene.add(this._group);
  }

  setBannerHandler(cb) {
    this._bannerCb = cb;
  }

  get goldRushActive() {
    return performance.now() < this.goldRushUntil;
  }

  get luckBoostActive() {
    return performance.now() < this.luckBoostUntil;
  }

  get sellMultiplier() {
    return this.goldRushActive ? 2 : 1;
  }

  get digLuckBonus() {
    return this.luckBoostActive ? 0.2 : 0;
  }

  update(dt, player, world) {
    if (this.active && performance.now() > this.active.until) {
      this.active = null;
    }

    const crateResult = this._updateCrate(dt, player);
    this._updateRareNode(dt);

    this.nextIn -= dt;
    if (this.nextIn <= 0) {
      this.nextIn = EVENT_GAP_MIN + Math.random() * (EVENT_GAP_MAX - EVENT_GAP_MIN);
      this._spawnRandom(player, world);
    }
    return crateResult || null;
  }

  _spawnRandom(player, world) {
    const roll = Math.random();
    if (roll < 0.34) this._startGoldRush();
    else if (roll < 0.67) this._spawnCrate(player);
    else this._spawnRareNode(player, world);
  }

  _startGoldRush() {
    this.goldRushUntil = performance.now() + 20000;
    this.active = { type: 'gold_rush', until: this.goldRushUntil, label: 'Золотая лихорадка ×2 на 20с!' };
    this._bannerCb?.(this.active.label, 'gold');
    this.audio?.eventFanfare?.();
  }

  _spawnCrate(player) {
    this._clearCrate();
    const angle = Math.random() * Math.PI * 2;
    const dist = 3 + Math.random() * 5;
    const x = player.position.x + Math.cos(angle) * dist;
    const z = player.position.z + Math.sin(angle) * dist;
    const y = Math.max(player.position.y + 8, 6);

    const group = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.7, 0.55, 0.7),
      new THREE.MeshStandardMaterial({
        color: 0xffd56a,
        emissive: 0xaa7700,
        emissiveIntensity: 0.55,
        metalness: 0.4,
        roughness: 0.35,
      }),
    );
    box.castShadow = true;
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.12, 0.76),
      new THREE.MeshStandardMaterial({ color: 0xb8860b, metalness: 0.7, roughness: 0.3 }),
    );
    band.position.y = 0.05;
    const glow = new THREE.PointLight(0xffd56a, 1.2, 8, 2);
    glow.position.y = 0.4;
    group.add(box, band, glow);
    group.position.set(x, y, z);
    this._group.add(group);

    this.crate = {
      group,
      vy: 0,
      life: 25,
      age: 0,
      bob: Math.random() * Math.PI * 2,
      coins: 40 + Math.floor(Math.random() * 80),
    };
    this.active = { type: 'crate', until: performance.now() + 8000, label: 'Золотой ящик падает с неба!' };
    this._bannerCb?.(this.active.label, 'crate');
    this.audio?.eventFanfare?.();
  }

  _updateCrate(dt, player) {
    if (!this.crate) return;
    const c = this.crate;
    c.age += dt;
    c.vy -= 14 * dt;
    c.group.position.y += c.vy * dt;
    c.group.rotation.y += dt * 1.8;
    c.bob += dt * 3;

    // земля / пол игрока
    const floorY = Math.max(-0.1, player.position.y - 0.2);
    if (c.group.position.y <= floorY + 0.4) {
      c.group.position.y = floorY + 0.4;
      c.vy = 0;
      c.group.position.y += Math.sin(c.bob) * 0.02;
    }

    const dx = c.group.position.x - player.position.x;
    const dy = c.group.position.y - (player.position.y + 0.8);
    const dz = c.group.position.z - player.position.z;
    if (Math.hypot(dx, dy, dz) < 1.6) {
      const reward = c.coins;
      this._clearCrate();
      this.active = { type: 'crate_claim', until: performance.now() + 2500, label: `Ящик: +${reward} 🪙` };
      this._bannerCb?.(this.active.label, 'crate');
      this.audio?.reward?.();
      return { type: 'crate', coins: reward };
    }

    if (c.age > c.life) this._clearCrate();
    return null;
  }

  _clearCrate() {
    if (!this.crate) return;
    this._group.remove(this.crate.group);
    this.crate.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    this.crate = null;
  }

  _spawnRareNode(player, world) {
    this._clearRare();
    const g = world.worldToGrid(player.position.x, player.position.y - 2, player.position.z);
    // ищем твёрдый блок поблизости
    let found = null;
    for (let dy = 0; dy < 8 && !found; dy++) {
      for (let dx = -2; dx <= 2 && !found; dx++) {
        for (let dz = -2; dz <= 2 && !found; dz++) {
          const x = g.x + dx;
          const y = g.y + dy;
          const z = g.z + dz;
          if (world.getBlock(x, y, z)) found = { x, y, z };
        }
      }
    }
    if (!found) {
      this._startGoldRush();
      return;
    }

    const pos = world.gridToWorld(found.x, found.y, found.z);
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.45, 0),
      new THREE.MeshStandardMaterial({
        color: 0xff4dff,
        emissive: 0xaa00ff,
        emissiveIntensity: 0.8,
        metalness: 0.3,
        roughness: 0.2,
        transparent: true,
        opacity: 0.92,
      }),
    );
    crystal.position.set(pos.x, pos.y + 1.2, pos.z);
    crystal.castShadow = true;
    const light = new THREE.PointLight(0xff66ff, 1.4, 10, 2);
    light.position.copy(crystal.position);
    this._group.add(crystal, light);

    this.rareNode = {
      mesh: crystal,
      light,
      life: 22,
      age: 0,
      coins: 80 + Math.floor(Math.random() * 120),
      xp: 40,
      grid: found,
    };
    this.luckBoostUntil = performance.now() + 15000;
    this.active = {
      type: 'rare',
      until: performance.now() + 7000,
      label: 'Редкая жила! Удача копания +15с',
    };
    this._bannerCb?.(this.active.label, 'rare');
    this.audio?.eventFanfare?.();
  }

  _updateRareNode(dt) {
    if (!this.rareNode) return null;
    const n = this.rareNode;
    n.age += dt;
    n.mesh.rotation.y += dt * 2.2;
    n.mesh.position.y += Math.sin(n.age * 3) * 0.002;
    n.light.intensity = 1.2 + Math.sin(n.age * 5) * 0.4;

    if (n.age > n.life) {
      this._clearRare();
    }
    return null;
  }

  tryCollectRare(player) {
    if (!this.rareNode) return null;
    const n = this.rareNode;
    const dx = n.mesh.position.x - player.position.x;
    const dy = n.mesh.position.y - (player.position.y + 1);
    const dz = n.mesh.position.z - player.position.z;
    if (Math.hypot(dx, dy, dz) < 2.2) {
      const reward = { coins: n.coins, xp: n.xp };
      this._clearRare();
      this.active = { type: 'rare_claim', until: performance.now() + 2500, label: `Редкая жила: +${reward.coins} 🪙` };
      this._bannerCb?.(this.active.label, 'rare');
      this.audio?.reward?.();
      return reward;
    }
    // также если игрок копает рядом — собираем при копании в радиусе
    return null;
  }

  _clearRare() {
    if (!this.rareNode) return;
    this._group.remove(this.rareNode.mesh);
    this._group.remove(this.rareNode.light);
    this.rareNode.mesh.geometry.dispose();
    this.rareNode.mesh.material.dispose();
    this.rareNode = null;
  }

  dispose() {
    this._clearCrate();
    this._clearRare();
    this.scene.remove(this._group);
  }
}
