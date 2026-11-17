import * as THREE from 'three';

/** Build costs tuned so first platform is reachable in ~30–40s of play. */
export const BUILD_COSTS = {
  platform: { wood: 6 },
  barrel: { wood: 4, plastic: 3 },
  turret: { wood: 3, scrap: 5 },
  chest: { wood: 3, scrap: 2 },
};

export const BUILD_LABELS = {
  platform: 'Платформа',
  barrel: 'Сборщик',
  turret: 'Турель',
  chest: 'Сундук',
};

/**
 * Raft grid, structures and shark-bite damage.
 */
export class Raft {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.cellSize = options.cellSize || 1.6;
    this.blocks = new Map();
    this.structures = new Map();
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.ghost = null;
    this.selectedBuild = null;
    this._disposed = false;

    this._matWood = new THREE.MeshStandardMaterial({
      color: 0xc4a574,
      roughness: 0.82,
      metalness: 0.05,
    });
    this._matWoodDark = new THREE.MeshStandardMaterial({
      color: 0x8b6914,
      roughness: 0.9,
    });
    this._matDamaged = new THREE.MeshStandardMaterial({
      color: 0x6b3a2a,
      roughness: 0.95,
    });

    this._initStarter();
  }

  key(gx, gz) {
    return `${gx},${gz}`;
  }

  parseKey(k) {
    const [x, z] = k.split(',').map(Number);
    return { gx: x, gz: z };
  }

  worldToGrid(x, z) {
    return {
      gx: Math.round(x / this.cellSize),
      gz: Math.round(z / this.cellSize),
    };
  }

  gridToWorld(gx, gz) {
    return {
      x: gx * this.cellSize,
      z: gz * this.cellSize,
    };
  }

  _initStarter() {
    for (let x = 0; x <= 1; x++) {
      for (let z = 0; z <= 1; z++) {
        this.addPlatform(x, z, { free: true, skipAnim: true });
      }
    }
  }

  hasBlock(gx, gz) {
    return this.blocks.has(this.key(gx, gz));
  }

  isAdjacentToRaft(gx, gz) {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    return dirs.some(([dx, dz]) => this.hasBlock(gx + dx, gz + dz));
  }

  canPlacePlatform(gx, gz) {
    if (this.hasBlock(gx, gz)) return false;
    if (Math.abs(gx) > 12 || Math.abs(gz) > 12) return false;
    return this.isAdjacentToRaft(gx, gz);
  }

  canPlaceStructure(gx, gz, type) {
    if (!this.hasBlock(gx, gz)) return false;
    const k = this.key(gx, gz);
    if (this.structures.has(k)) return false;
    if (type === 'platform') return false;
    return true;
  }

  addPlatform(gx, gz, opts = {}) {
    const k = this.key(gx, gz);
    if (this.blocks.has(k)) return null;

    const { x, z } = this.gridToWorld(gx, gz);
    const mesh = new THREE.Group();

    const plank = new THREE.Mesh(
      new THREE.BoxGeometry(this.cellSize * 0.96, 0.28, this.cellSize * 0.96),
      this._matWood.clone()
    );
    plank.position.y = 0.14;
    plank.castShadow = true;
    plank.receiveShadow = true;
    mesh.add(plank);

    for (let i = 0; i < 3; i++) {
      const seam = new THREE.Mesh(
        new THREE.BoxGeometry(this.cellSize * 0.92, 0.04, 0.06),
        this._matWoodDark
      );
      seam.position.set(0, 0.29, -this.cellSize * 0.3 + i * this.cellSize * 0.3);
      mesh.add(seam);
    }

    mesh.position.set(x, 0, z);
    if (!opts.skipAnim) mesh.scale.setScalar(0.01);
    this.group.add(mesh);

    const block = {
      gx,
      gz,
      mesh,
      plank,
      hp: 100,
      maxHp: 100,
      spawnT: opts.skipAnim ? 1 : 0,
    };
    this.blocks.set(k, block);
    return block;
  }

  addStructure(gx, gz, type, opts = {}) {
    const k = this.key(gx, gz);
    if (!this.hasBlock(gx, gz) || this.structures.has(k)) return null;

    const { x, z } = this.gridToWorld(gx, gz);
    const mesh = this._createStructureMesh(type);
    mesh.position.set(x, 0.28, z);
    if (!opts.skipAnim) mesh.scale.setScalar(0.01);
    this.group.add(mesh);

    const structure = {
      type,
      gx,
      gz,
      mesh,
      spawnT: opts.skipAnim ? 1 : 0,
      cooldown: 0,
      range: type === 'barrel' ? 6 : type === 'turret' ? 10 : 0,
    };
    this.structures.set(k, structure);
    return structure;
  }

  _createStructureMesh(type) {
    const g = new THREE.Group();
    if (type === 'barrel') {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.38, 0.85, 12),
        new THREE.MeshStandardMaterial({ color: 0x2f6fed, roughness: 0.45, metalness: 0.2 })
      );
      body.position.y = 0.42;
      body.castShadow = true;
      g.add(body);
      const funnel = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.25, 10),
        new THREE.MeshStandardMaterial({ color: 0x1e4fad, roughness: 0.5 })
      );
      funnel.position.y = 0.95;
      funnel.rotation.x = Math.PI;
      g.add(funnel);
    } else if (type === 'turret') {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.4, 0.25, 10),
        new THREE.MeshStandardMaterial({ color: 0x555b66, metalness: 0.6, roughness: 0.4 })
      );
      base.position.y = 0.15;
      g.add(base);
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(0.35, 0.28, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x3a3f48, metalness: 0.7, roughness: 0.35 })
      );
      head.position.set(0, 0.42, 0);
      head.name = 'turretHead';
      g.add(head);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, 0.55, 8),
        new THREE.MeshStandardMaterial({ color: 0x22262c, metalness: 0.8, roughness: 0.3 })
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.42, -0.4);
      barrel.name = 'turretBarrel';
      g.add(barrel);
    } else if (type === 'chest') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.45, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xb8893a, roughness: 0.7 })
      );
      box.position.y = 0.28;
      box.castShadow = true;
      g.add(box);
      const lock = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.12, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xe6c35c, metalness: 0.8, roughness: 0.3 })
      );
      lock.position.set(0, 0.32, 0.28);
      g.add(lock);
    }
    return g;
  }

  removeBlock(gx, gz) {
    const k = this.key(gx, gz);
    const block = this.blocks.get(k);
    if (!block) return false;

    if (this.structures.has(k)) this.removeStructure(gx, gz);

    this.group.remove(block.mesh);
    block.mesh.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material && obj.material !== this._matWoodDark && obj.material !== this._matDamaged) {
        if (obj.material.dispose) obj.material.dispose();
      }
    });
    this.blocks.delete(k);

    if (this.blocks.size === 0) {
      this._initStarter();
    }
    return true;
  }

  removeStructure(gx, gz) {
    const k = this.key(gx, gz);
    const s = this.structures.get(k);
    if (!s) return;
    this.group.remove(s.mesh);
    s.mesh.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) obj.material.dispose();
    });
    this.structures.delete(k);
  }

  getEdgeBlocks() {
    const edges = [];
    for (const block of this.blocks.values()) {
      const { gx, gz } = block;
      const open =
        !this.hasBlock(gx + 1, gz) ||
        !this.hasBlock(gx - 1, gz) ||
        !this.hasBlock(gx, gz + 1) ||
        !this.hasBlock(gx, gz - 1);
      if (open) edges.push(block);
    }
    return edges;
  }

  damageBlock(gx, gz, amount) {
    const block = this.blocks.get(this.key(gx, gz));
    if (!block) return { destroyed: false, hp: 0 };
    block.hp = Math.max(0, block.hp - amount);
    const t = block.hp / block.maxHp;
    if (block.plank && block.plank.material) {
      block.plank.material.color.copy(
        new THREE.Color().copy(this._matWood.color).lerp(this._matDamaged.color, 1 - t)
      );
    }
    if (block.hp <= 0) {
      this.removeBlock(gx, gz);
      return { destroyed: true, hp: 0 };
    }
    return { destroyed: false, hp: block.hp };
  }

  getCollectors() {
    const list = [];
    for (const s of this.structures.values()) {
      if (s.type !== 'barrel') continue;
      const { x, z } = this.gridToWorld(s.gx, s.gz);
      list.push({ x, z, range: s.range, structure: s });
    }
    return list;
  }

  getTurrets() {
    return [...this.structures.values()].filter((s) => s.type === 'turret');
  }

  setBuildMode(type) {
    this.selectedBuild = type;
    this.clearGhost();
  }

  clearGhost() {
    if (this.ghost) {
      this.group.remove(this.ghost);
      this.ghost.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
      this.ghost = null;
    }
  }

  updateGhost(gx, gz) {
    const type = this.selectedBuild;
    if (!type) {
      this.clearGhost();
      return { valid: false };
    }

    let valid = false;
    if (type === 'platform') valid = this.canPlacePlatform(gx, gz);
    else valid = this.canPlaceStructure(gx, gz, type);

    if (!this.ghost) {
      if (type === 'platform') {
        this.ghost = new THREE.Mesh(
          new THREE.BoxGeometry(this.cellSize * 0.96, 0.28, this.cellSize * 0.96),
          new THREE.MeshStandardMaterial({
            color: 0x7dffb0,
            transparent: true,
            opacity: 0.45,
            depthWrite: false,
          })
        );
        this.ghost.position.y = 0.14;
      } else {
        this.ghost = this._createStructureMesh(type);
        this.ghost.traverse((o) => {
          if (o.material) {
            o.material = o.material.clone();
            o.material.transparent = true;
            o.material.opacity = 0.45;
            o.material.depthWrite = false;
          }
        });
      }
      this.group.add(this.ghost);
    }

    const { x, z } = this.gridToWorld(gx, gz);
    this.ghost.position.x = x;
    this.ghost.position.z = z;
    if (type !== 'platform') this.ghost.position.y = 0.28;

    this.ghost.traverse((o) => {
      if (o.material && o.material.color) {
        o.material.color.set(valid ? 0x7dffb0 : 0xff6b6b);
      }
    });

    return { valid, gx, gz, type };
  }

  tryBuild(gx, gz, inventory) {
    const type = this.selectedBuild;
    if (!type) return { ok: false, reason: 'no-selection' };
    const cost = BUILD_COSTS[type];
    if (!this.canAfford(inventory, cost)) return { ok: false, reason: 'resources' };

    if (type === 'platform') {
      if (!this.canPlacePlatform(gx, gz)) return { ok: false, reason: 'invalid' };
      const block = this.addPlatform(gx, gz);
      if (!block) return { ok: false, reason: 'invalid' };
      this.pay(inventory, cost);
      return { ok: true, type, cost };
    }

    if (!this.canPlaceStructure(gx, gz, type)) return { ok: false, reason: 'invalid' };
    const structure = this.addStructure(gx, gz, type);
    if (!structure) return { ok: false, reason: 'invalid' };
    this.pay(inventory, cost);
    return { ok: true, type, cost };
  }

  canAfford(inv, cost) {
    return Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
  }

  pay(inv, cost) {
    for (const [k, v] of Object.entries(cost)) {
      inv[k] = (inv[k] || 0) - v;
    }
  }

  getStandPosition(x, z) {
    const { gx, gz } = this.worldToGrid(x, z);
    if (this.hasBlock(gx, gz)) {
      const w = this.gridToWorld(gx, gz);
      return { x: w.x, z: w.z, onRaft: true, gx, gz };
    }
    let best = null;
    let bestD = Infinity;
    for (const b of this.blocks.values()) {
      const w = this.gridToWorld(b.gx, b.gz);
      const d = (w.x - x) ** 2 + (w.z - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = { x: w.x, z: w.z, onRaft: false, gx: b.gx, gz: b.gz };
      }
    }
    return best || { x: 0, z: 0, onRaft: false, gx: 0, gz: 0 };
  }

  clampToRaft(x, z, radius = 0.35) {
    const { gx, gz } = this.worldToGrid(x, z);
    // Free movement across any occupied cell (including between adjacent platforms).
    if (this.hasBlock(gx, gz)) {
      return { x, z, onRaft: true };
    }

    // Off the raft: project onto the nearest plank footprint.
    const half = this.cellSize * 0.5;
    let bestX = x;
    let bestZ = z;
    let bestD = Infinity;
    for (const b of this.blocks.values()) {
      const w = this.gridToWorld(b.gx, b.gz);
      const cx = THREE.MathUtils.clamp(x, w.x - half + radius, w.x + half - radius);
      const cz = THREE.MathUtils.clamp(z, w.z - half + radius, w.z + half - radius);
      const d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bestD) {
        bestD = d;
        bestX = cx;
        bestZ = cz;
      }
    }
    return { x: bestX, z: bestZ, onRaft: false };
  }

  update(dt) {
    if (this._disposed) return;
    for (const block of this.blocks.values()) {
      if (block.spawnT < 1) {
        block.spawnT = Math.min(1, block.spawnT + dt * 4);
        const e = 1 - Math.pow(1 - block.spawnT, 3);
        block.mesh.scale.setScalar(e);
      }
    }
    for (const s of this.structures.values()) {
      if (s.spawnT < 1) {
        s.spawnT = Math.min(1, s.spawnT + dt * 4);
        const e = 1 - Math.pow(1 - s.spawnT, 3);
        s.mesh.scale.setScalar(e);
      }
      if (s.cooldown > 0) s.cooldown -= dt;
    }
  }

  serialize() {
    return {
      blocks: [...this.blocks.values()].map((b) => ({
        gx: b.gx,
        gz: b.gz,
        hp: b.hp,
      })),
      structures: [...this.structures.values()].map((s) => ({
        gx: s.gx,
        gz: s.gz,
        type: s.type,
      })),
    };
  }

  load(data) {
    // Tear down without auto-respawning starter mid-clear
    for (const s of [...this.structures.values()]) {
      this.removeStructure(s.gx, s.gz);
    }
    for (const b of [...this.blocks.values()]) {
      this.group.remove(b.mesh);
      b.mesh.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && obj.material !== this._matWoodDark && obj.material !== this._matDamaged) {
          if (obj.material.dispose) obj.material.dispose();
        }
      });
    }
    this.blocks.clear();
    this.structures.clear();
    this.clearGhost();

    const blocks = data?.blocks?.length
      ? data.blocks
      : [
          { gx: 0, gz: 0, hp: 100 },
          { gx: 1, gz: 0, hp: 100 },
          { gx: 0, gz: 1, hp: 100 },
          { gx: 1, gz: 1, hp: 100 },
        ];

    for (const b of blocks) {
      const block = this.addPlatform(b.gx, b.gz, { free: true, skipAnim: true });
      if (block && b.hp != null) {
        block.hp = b.hp;
        const t = block.hp / block.maxHp;
        if (block.plank?.material) {
          block.plank.material.color.copy(
            new THREE.Color().copy(this._matWood.color).lerp(this._matDamaged.color, 1 - t)
          );
        }
      }
    }

    for (const s of data?.structures || []) {
      this.addStructure(s.gx, s.gz, s.type, { skipAnim: true });
    }
  }

  dispose() {
    this._disposed = true;
    this.clearGhost();
    for (const b of this.blocks.values()) {
      this.group.remove(b.mesh);
      b.mesh.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && obj.material.dispose) obj.material.dispose();
      });
    }
    for (const s of this.structures.values()) {
      this.group.remove(s.mesh);
      s.mesh.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) obj.material.dispose();
      });
    }
    this.blocks.clear();
    this.structures.clear();
    this.scene.remove(this.group);
    this._matWood.dispose();
    this._matWoodDark.dispose();
    this._matDamaged.dispose();
  }
}
