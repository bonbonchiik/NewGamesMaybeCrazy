import * as THREE from 'three';

/** Типы блоков: прочность и цена подобраны под цикл 30–40с до первого апгрейда. */
export const BLOCK_TYPES = {
  dirt:     { id: 1, name: 'Земля',     color: 0x8b5a2b, strength: 1,  price: 1,   rarity: 1 },
  stone:    { id: 2, name: 'Камень',    color: 0x7a8494, strength: 2,  price: 2,   rarity: 1 },
  coal:     { id: 3, name: 'Уголь',     color: 0x2a2a32, strength: 3,  price: 5,   rarity: 0.18 },
  iron:     { id: 4, name: 'Железо',    color: 0xb0c4d8, strength: 5,  price: 12,  rarity: 0.12 },
  gold:     { id: 5, name: 'Золото',    color: 0xffc94a, strength: 8,  price: 30,  rarity: 0.07 },
  emerald:  { id: 6, name: 'Изумруд',   color: 0x2ed573, strength: 12, price: 75,  rarity: 0.04 },
  obsidian: { id: 7, name: 'Обсидиан',  color: 0x3b1f5e, strength: 18, price: 140, rarity: 0.03 },
};

const TYPE_BY_ID = Object.fromEntries(
  Object.entries(BLOCK_TYPES).map(([key, value]) => [value.id, { key, ...value }]),
);

export const WORLD = {
  sizeX: 28,
  sizeZ: 28,
  depth: 72,
  blockSize: 1,
  surfaceY: 0,
};

function layerKey(depth) {
  if (depth <= 2) return 'dirt';
  if (depth <= 10) return 'stone';
  if (depth <= 22) return Math.random() < BLOCK_TYPES.coal.rarity ? 'coal' : 'stone';
  if (depth <= 36) {
    const r = Math.random();
    if (r < BLOCK_TYPES.iron.rarity) return 'iron';
    if (r < BLOCK_TYPES.iron.rarity + BLOCK_TYPES.coal.rarity) return 'coal';
    return 'stone';
  }
  if (depth <= 52) {
    const r = Math.random();
    if (r < BLOCK_TYPES.gold.rarity) return 'gold';
    if (r < BLOCK_TYPES.gold.rarity + BLOCK_TYPES.iron.rarity) return 'iron';
    return 'stone';
  }
  if (depth <= 64) {
    const r = Math.random();
    if (r < BLOCK_TYPES.emerald.rarity) return 'emerald';
    if (r < BLOCK_TYPES.emerald.rarity + BLOCK_TYPES.gold.rarity) return 'gold';
    return 'stone';
  }
  const r = Math.random();
  if (r < BLOCK_TYPES.obsidian.rarity + 0.08) return 'obsidian';
  if (r < 0.2) return 'emerald';
  return 'stone';
}

export class VoxelWorld {
  constructor(scene) {
    this.scene = scene;
    this.blockSize = WORLD.blockSize;
    this.sizeX = WORLD.sizeX;
    this.sizeZ = WORLD.sizeZ;
    this.depth = WORLD.depth;

    this.grid = new Uint8Array(this.sizeX * this.depth * this.sizeZ);
    this.hp = new Float32Array(this.grid.length);
    this.instanceMeta = new Map(); // gridIndex -> { typeKey, index }
    this.meshes = new Map();
    this.dummy = new THREE.Object3D();
    this._color = new THREE.Color();
    this.crackMesh = null;
    this.particles = [];
    this.particleMesh = null;
    this._matrixNeedsUpdate = new Set();

    this._buildMaterials();
    this._buildMeshes();
    this._buildCrackOverlay();
    this._buildParticles();
    this.generate();
  }

  index(x, y, z) {
    return y * this.sizeX * this.sizeZ + z * this.sizeX + x;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < this.sizeX && z >= 0 && z < this.sizeZ && y >= 0 && y < this.depth;
  }

  worldToGrid(wx, wy, wz) {
    const x = Math.floor(wx + this.sizeX / 2);
    const z = Math.floor(wz + this.sizeZ / 2);
    const y = Math.floor(-wy);
    return { x, y, z };
  }

  gridToWorld(x, y, z) {
    return {
      x: x - this.sizeX / 2 + 0.5,
      y: -y - 0.5,
      z: z - this.sizeZ / 2 + 0.5,
    };
  }

  _buildMaterials() {
    this.materials = {};
    for (const [key, type] of Object.entries(BLOCK_TYPES)) {
      this.materials[key] = new THREE.MeshStandardMaterial({
        color: type.color,
        roughness: key === 'gold' || key === 'emerald' ? 0.35 : 0.85,
        metalness: key === 'iron' || key === 'gold' ? 0.55 : key === 'obsidian' ? 0.4 : 0.05,
        emissive: key === 'obsidian' ? 0x2a0a18 : key === 'emerald' ? 0x053018 : 0x000000,
        emissiveIntensity: key === 'obsidian' ? 0.25 : key === 'emerald' ? 0.15 : 0,
      });
    }
  }

  _buildMeshes() {
    const geo = new THREE.BoxGeometry(0.98, 0.98, 0.98);
    const capacity = this.sizeX * this.sizeZ * this.depth;
    for (const key of Object.keys(BLOCK_TYPES)) {
      const mesh = new THREE.InstancedMesh(geo, this.materials[key], capacity);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.name = `blocks_${key}`;
      this.scene.add(mesh);
      this.meshes.set(key, mesh);
    }
  }

  _buildCrackOverlay() {
    const geo = new THREE.BoxGeometry(1.02, 1.02, 1.02);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.crackMesh = new THREE.Mesh(geo, mat);
    this.crackMesh.visible = false;
    this.scene.add(this.crackMesh);
  }

  _buildParticles() {
    const geo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(geo, mat, 256);
    this.particleMesh.count = 0;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // инициализируем instanceColor
    for (let i = 0; i < 256; i++) {
      this.particleMesh.setColorAt(i, this._color.setHex(0xffffff));
    }
    this.scene.add(this.particleMesh);
  }

  generate() {
    this.grid.fill(0);
    this.hp.fill(0);
    this.instanceMeta.clear();
    for (const mesh of this.meshes.values()) mesh.count = 0;

    // Небольшой кратер на поверхности (1 слой) — сразу есть что копать под ногами
    const cx = Math.floor(this.sizeX / 2);
    const cz = Math.floor(this.sizeZ / 2);

    for (let y = 0; y < this.depth; y++) {
      for (let z = 0; z < this.sizeZ; z++) {
        for (let x = 0; x < this.sizeX; x++) {
          if (y === 0 && Math.abs(x - cx) <= 1 && Math.abs(z - cz) <= 1) continue;
          const key = layerKey(y);
          this._setBlock(x, y, z, key);
        }
      }
    }

    this._flushMatrices();
  }

  _setBlock(x, y, z, typeKey) {
    const i = this.index(x, y, z);
    const type = BLOCK_TYPES[typeKey];
    this.grid[i] = type.id;
    this.hp[i] = type.strength;

    const mesh = this.meshes.get(typeKey);
    const slot = mesh.count;
    mesh.count += 1;

    const pos = this.gridToWorld(x, y, z);
    this.dummy.position.set(pos.x, pos.y, pos.z);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.updateMatrix();
    mesh.setMatrixAt(slot, this.dummy.matrix);
    this._matrixNeedsUpdate.add(typeKey);

    this.instanceMeta.set(i, { typeKey, index: slot });
  }

  _flushMatrices() {
    for (const key of this._matrixNeedsUpdate) {
      const mesh = this.meshes.get(key);
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
    }
    this._matrixNeedsUpdate.clear();
  }

  getBlock(x, y, z) {
    if (!this.inBounds(x, y, z)) return null;
    const id = this.grid[this.index(x, y, z)];
    if (!id) return null;
    return TYPE_BY_ID[id];
  }

  isSolidWorld(wx, wy, wz) {
    const g = this.worldToGrid(wx, wy, wz);
    if (!this.inBounds(g.x, g.y, g.z)) {
      // Стены мира
      if (g.y < 0) return false;
      if (g.y >= this.depth) return true;
      return true;
    }
    return this.grid[this.index(g.x, g.y, g.z)] !== 0;
  }

  damageBlock(x, y, z, power, dt) {
    if (!this.inBounds(x, y, z)) return null;
    const i = this.index(x, y, z);
    const id = this.grid[i];
    if (!id) return null;

    const type = TYPE_BY_ID[id];
    this.hp[i] -= power * dt;

    const progress = 1 - Math.max(0, this.hp[i]) / type.strength;
    this._showCrack(x, y, z, progress);

    // Тряска инстанса
    const meta = this.instanceMeta.get(i);
    if (meta) {
      const mesh = this.meshes.get(meta.typeKey);
      const pos = this.gridToWorld(x, y, z);
      this.dummy.position.set(
        pos.x + (Math.random() - 0.5) * 0.06,
        pos.y + (Math.random() - 0.5) * 0.06,
        pos.z + (Math.random() - 0.5) * 0.06,
      );
      this.dummy.scale.set(1, 1, 1);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      mesh.setMatrixAt(meta.index, this.dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
    }

    if (this.hp[i] <= 0) {
      this.hideCrack();
      return this.destroyBlock(x, y, z);
    }
    return { broken: false, type, progress };
  }

  _showCrack(x, y, z, progress) {
    const pos = this.gridToWorld(x, y, z);
    this.crackMesh.position.set(pos.x, pos.y, pos.z);
    this.crackMesh.visible = true;
    this.crackMesh.material.opacity = 0.15 + progress * 0.45;
    this.crackMesh.material.color.setHex(progress > 0.7 ? 0xffaa66 : 0xffffff);
  }

  hideCrack() {
    if (this.crackMesh) {
      this.crackMesh.visible = false;
      this.crackMesh.material.opacity = 0;
    }
  }

  destroyBlock(x, y, z) {
    const i = this.index(x, y, z);
    const id = this.grid[i];
    if (!id) return null;
    const type = TYPE_BY_ID[id];
    const meta = this.instanceMeta.get(i);
    const pos = this.gridToWorld(x, y, z);

    if (meta) {
      this._removeInstance(meta.typeKey, meta.index, i);
    }

    this.grid[i] = 0;
    this.hp[i] = 0;
    this.spawnDebris(pos.x, pos.y, pos.z, type.color);

    return { broken: true, type, position: pos };
  }

  _removeInstance(typeKey, index, gridIndex) {
    const mesh = this.meshes.get(typeKey);
    const last = mesh.count - 1;

    if (index !== last) {
      mesh.getMatrixAt(last, this.dummy.matrix);
      mesh.setMatrixAt(index, this.dummy.matrix);

      for (const meta of this.instanceMeta.values()) {
        if (meta.typeKey === typeKey && meta.index === last) {
          meta.index = index;
          break;
        }
      }
    }

    mesh.count = Math.max(0, last);
    mesh.instanceMatrix.needsUpdate = true;
    this.instanceMeta.delete(gridIndex);
  }

  spawnDebris(x, y, z, color) {
    const count = 8 + Math.floor(Math.random() * 6);
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 4,
        vy: Math.random() * 3 + 1,
        vz: (Math.random() - 0.5) * 4,
        life: 0.45 + Math.random() * 0.35,
        age: 0,
        scale: 0.5 + Math.random() * 0.8,
        color,
      });
    }
  }

  spawnSparkles(x, y, z, color = 0xffd56a) {
    for (let i = 0; i < 12; i++) {
      this.particles.push({
        x,
        y,
        z,
        vx: (Math.random() - 0.5) * 2,
        vy: Math.random() * 2.5 + 0.5,
        vz: (Math.random() - 0.5) * 2,
        life: 0.5 + Math.random() * 0.4,
        age: 0,
        scale: 0.35 + Math.random() * 0.4,
        color,
      });
    }
  }

  update(dt) {
    let alive = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      p.vy -= 9 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      // Старше 256 — только стареют и симулируются, без отрисовки (иначе backlog не умирает)
      if (alive >= 256) continue;
      const t = 1 - p.age / p.life;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.scale.setScalar(p.scale * t);
      this.dummy.rotation.set(p.age * 5, p.age * 3, 0);
      this.dummy.updateMatrix();
      this.particleMesh.setMatrixAt(alive, this.dummy.matrix);
      this.particleMesh.setColorAt(alive, this._color.setHex(p.color));
      alive += 1;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    // Жёсткий потолок на случай супер-бура
    if (this.particles.length > 512) {
      this.particles.splice(0, this.particles.length - 512);
    }
    this.particleMesh.count = alive;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
  }

  dispose() {
    for (const mesh of this.meshes.values()) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.meshes.clear();
    if (this.crackMesh) {
      this.scene.remove(this.crackMesh);
      this.crackMesh.geometry.dispose();
      this.crackMesh.material.dispose();
      this.crackMesh = null;
    }
    if (this.particleMesh) {
      this.scene.remove(this.particleMesh);
      this.particleMesh.geometry.dispose();
      this.particleMesh.material.dispose();
      this.particleMesh = null;
    }
    for (const mat of Object.values(this.materials)) mat.dispose();
    this.materials = {};
    this.instanceMeta.clear();
    this.particles.length = 0;
  }
}
