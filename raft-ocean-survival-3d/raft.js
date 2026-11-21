import * as THREE from 'three';
import { BUILD_COSTS, BUILD_LABELS, BUILD_DEFS } from './meta.js';

export { BUILD_COSTS, BUILD_LABELS, BUILD_DEFS };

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
    this._animT = 0;

    this._matWood = new THREE.MeshStandardMaterial({
      color: 0xc9aa72,
      roughness: 0.78,
      metalness: 0.04,
    });
    this._matWoodDark = new THREE.MeshStandardMaterial({
      color: 0x7a5820,
      roughness: 0.88,
    });
    this._matDamaged = new THREE.MeshStandardMaterial({
      color: 0x5a3224,
      roughness: 0.95,
    });
    this._matRope = new THREE.MeshStandardMaterial({ color: 0x624820, roughness: 0.95 });
    this._matMetal = new THREE.MeshStandardMaterial({
      color: 0x8a949e,
      metalness: 0.72,
      roughness: 0.32,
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
    if (Math.abs(gx) > 14 || Math.abs(gz) > 14) return false;
    return this.isAdjacentToRaft(gx, gz);
  }

  canPlaceStructure(gx, gz, type) {
    if (!this.hasBlock(gx, gz)) return false;
    const k = this.key(gx, gz);
    if (this.structures.has(k)) return false;
    if (type === 'platform') return false;
    return !!BUILD_DEFS[type];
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

    // Rope edge + nail details
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const nail = new THREE.Mesh(
        new THREE.CylinderGeometry(0.03, 0.03, 0.08, 6),
        this._matMetal
      );
      nail.position.set(Math.cos(ang) * 0.55, 0.3, Math.sin(ang) * 0.55);
      mesh.add(nail);
    }
    const rope = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.035, 6, 16),
      this._matRope
    );
    rope.rotation.x = Math.PI / 2;
    rope.position.y = 0.2;
    mesh.add(rope);

    // Soft contact shadow disc
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.7, 16),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    mesh.add(shadow);

    mesh.position.set(x, 0, z);
    if (!opts.skipAnim) mesh.scale.setScalar(0.01);
    this.group.add(mesh);

    const block = {
      gx,
      gz,
      mesh,
      plank,
      hp: opts.fortified ? 160 : 100,
      maxHp: opts.fortified ? 160 : 100,
      spawnT: opts.skipAnim ? 1 : 0,
      fortified: !!opts.fortified,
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

    if (type === 'fortified') {
      const block = this.blocks.get(k);
      if (block) {
        block.maxHp = 160;
        block.fortified = true;
        // Fresh place heals; load (skipAnim) keeps saved damage.
        if (!opts.skipAnim) block.hp = 160;
        else block.hp = Math.min(block.hp, block.maxHp);
      }
    }

    const structure = {
      type,
      gx,
      gz,
      mesh,
      spawnT: opts.skipAnim ? 1 : 0,
      cooldown: 0,
      range:
        type === 'barrel'
          ? 6
          : type === 'net'
            ? 8.5
            : type === 'turret'
              ? 10
              : type === 'harpoon'
                ? 14
                : type === 'spotlight'
                  ? 9
                  : type === 'motor'
                    ? 7
                    : 0,
      spin: type === 'motor' || type === 'spotlight' || type === 'radio' || type === 'grill',
    };
    this.structures.set(k, structure);
    return structure;
  }

  _createStructureMesh(type) {
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.45, 12),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.01;
    g.add(shadow);

    if (type === 'barrel') {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.38, 0.85, 12),
        new THREE.MeshStandardMaterial({ color: 0x2f6fed, roughness: 0.45, metalness: 0.2 })
      );
      body.position.y = 0.42;
      body.castShadow = true;
      g.add(body);
      for (let i = 0; i < 3; i++) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.37, 0.025, 6, 16),
          this._matMetal
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.2 + i * 0.25;
        g.add(ring);
      }
      const funnel = new THREE.Mesh(
        new THREE.ConeGeometry(0.45, 0.25, 10),
        new THREE.MeshStandardMaterial({ color: 0x1e4fad, roughness: 0.5 })
      );
      funnel.position.y = 0.95;
      funnel.rotation.x = Math.PI;
      g.add(funnel);
    } else if (type === 'turret' || type === 'harpoon') {
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.4, 0.25, 10),
        new THREE.MeshStandardMaterial({ color: 0x555b66, metalness: 0.6, roughness: 0.4 })
      );
      base.position.y = 0.15;
      g.add(base);
      const head = new THREE.Mesh(
        new THREE.BoxGeometry(type === 'harpoon' ? 0.42 : 0.35, 0.28, 0.55),
        new THREE.MeshStandardMaterial({
          color: type === 'harpoon' ? 0x8b4513 : 0x3a3f48,
          metalness: 0.7,
          roughness: 0.35,
        })
      );
      head.position.set(0, 0.42, 0);
      head.name = 'turretHead';
      g.add(head);
      const barrel = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, type === 'harpoon' ? 0.85 : 0.55, 8),
        new THREE.MeshStandardMaterial({ color: 0x22262c, metalness: 0.8, roughness: 0.3 })
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.42, type === 'harpoon' ? -0.55 : -0.4);
      barrel.name = 'turretBarrel';
      g.add(barrel);
      if (type === 'harpoon') {
        const tip = new THREE.Mesh(
          new THREE.ConeGeometry(0.1, 0.22, 6),
          this._matMetal
        );
        tip.rotation.x = -Math.PI / 2;
        tip.position.set(0, 0.42, -1.05);
        g.add(tip);
      }
    } else if (type === 'chest') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.45, 0.5),
        new THREE.MeshStandardMaterial({ color: 0xb8893a, roughness: 0.7 })
      );
      box.position.y = 0.28;
      box.castShadow = true;
      g.add(box);
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(0.72, 0.12, 0.52),
        new THREE.MeshStandardMaterial({ color: 0x9a6f2e, roughness: 0.75 })
      );
      lid.position.y = 0.52;
      g.add(lid);
      const lock = new THREE.Mesh(
        new THREE.BoxGeometry(0.12, 0.12, 0.08),
        new THREE.MeshStandardMaterial({ color: 0xe6c35c, metalness: 0.8, roughness: 0.3 })
      );
      lock.position.set(0, 0.32, 0.28);
      g.add(lock);
    } else if (type === 'net') {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6),
        this._matWoodDark
      );
      pole.position.y = 0.6;
      g.add(pole);
      const net = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.04, 6, 12),
        new THREE.MeshStandardMaterial({
          color: 0xa8c8d8,
          transparent: true,
          opacity: 0.55,
          roughness: 0.6,
        })
      );
      net.position.set(0, 0.55, -0.35);
      net.rotation.x = 0.4;
      net.name = 'spinPart';
      g.add(net);
      for (let i = 0; i < 6; i++) {
        const strand = new THREE.Mesh(
          new THREE.CylinderGeometry(0.01, 0.01, 0.5, 4),
          this._matRope
        );
        strand.position.set((i - 2.5) * 0.12, 0.35, -0.55);
        strand.rotation.x = 0.5;
        g.add(strand);
      }
    } else if (type === 'wall') {
      const fence = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.7, 0.12),
        this._matWoodDark
      );
      fence.position.y = 0.4;
      fence.castShadow = true;
      g.add(fence);
      for (let i = 0; i < 3; i++) {
        const post = new THREE.Mesh(
          new THREE.BoxGeometry(0.1, 0.85, 0.1),
          this._matWood
        );
        post.position.set(-0.45 + i * 0.45, 0.45, 0);
        g.add(post);
      }
    } else if (type === 'sail') {
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.07, 1.8, 8),
        this._matWoodDark
      );
      mast.position.y = 0.95;
      g.add(mast);
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(1.1, 1.2, 4, 4),
        new THREE.MeshStandardMaterial({
          color: 0xf2e6c9,
          side: THREE.DoubleSide,
          roughness: 0.85,
        })
      );
      cloth.position.set(0.35, 1.1, 0);
      cloth.name = 'spinPart';
      g.add(cloth);
      const boom = new THREE.Mesh(
        new THREE.CylinderGeometry(0.04, 0.04, 1.0, 6),
        this._matWood
      );
      boom.rotation.z = Math.PI / 2;
      boom.position.set(0.2, 0.45, 0);
      g.add(boom);
    } else if (type === 'grill') {
      const pit = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 0.45, 0.25, 10),
        new THREE.MeshStandardMaterial({ color: 0x3a3030, roughness: 0.9 })
      );
      pit.position.y = 0.15;
      g.add(pit);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.4, 6),
        new THREE.MeshStandardMaterial({
          color: 0xff7a1a,
          emissive: 0xff4500,
          emissiveIntensity: 0.8,
          transparent: true,
          opacity: 0.9,
        })
      );
      flame.position.y = 0.45;
      flame.name = 'spinPart';
      g.add(flame);
      const log1 = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.07, 0.55, 6),
        this._matWoodDark
      );
      log1.rotation.z = Math.PI / 2;
      log1.position.y = 0.22;
      g.add(log1);
    } else if (type === 'fortified') {
      const plate = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.15, 1.1),
        this._matMetal
      );
      plate.position.y = 0.2;
      plate.castShadow = true;
      g.add(plate);
      for (let i = 0; i < 4; i++) {
        const bolt = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), this._matMetal);
        const a = (i / 4) * Math.PI * 2 + 0.4;
        bolt.position.set(Math.cos(a) * 0.4, 0.3, Math.sin(a) * 0.4);
        g.add(bolt);
      }
    } else if (type === 'spotlight') {
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.12, 0.9, 8),
        this._matMetal
      );
      stand.position.y = 0.45;
      g.add(stand);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 12, 12),
        new THREE.MeshStandardMaterial({
          color: 0xfff2b0,
          emissive: 0xffe08a,
          emissiveIntensity: 0.9,
        })
      );
      lamp.position.y = 1.0;
      lamp.name = 'spinPart';
      g.add(lamp);
      const hood = new THREE.Mesh(
        new THREE.ConeGeometry(0.3, 0.25, 10),
        new THREE.MeshStandardMaterial({ color: 0x444444, metalness: 0.5, roughness: 0.4 })
      );
      hood.position.y = 1.15;
      g.add(hood);
    } else if (type === 'research') {
      const table = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 0.12, 0.6),
        this._matWood
      );
      table.position.y = 0.55;
      g.add(table);
      for (let i = 0; i < 4; i++) {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.08, 0.5, 0.08),
          this._matWoodDark
        );
        leg.position.set(i < 2 ? -0.35 : 0.35, 0.28, i % 2 ? -0.2 : 0.2);
        g.add(leg);
      }
      const scope = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 0.35, 8),
        this._matMetal
      );
      scope.position.set(0.15, 0.75, 0);
      scope.rotation.z = 0.4;
      g.add(scope);
      const beaker = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 0.22, 8),
        new THREE.MeshStandardMaterial({
          color: 0x66e0ff,
          transparent: true,
          opacity: 0.7,
        })
      );
      beaker.position.set(-0.2, 0.7, 0.1);
      g.add(beaker);
    } else if (type === 'motor') {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.35, 0.7),
        new THREE.MeshStandardMaterial({ color: 0x2a2f38, metalness: 0.6, roughness: 0.4 })
      );
      body.position.y = 0.35;
      g.add(body);
      const prop = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.08, 0.12),
        this._matMetal
      );
      prop.position.set(0, 0.35, -0.5);
      prop.name = 'spinPart';
      g.add(prop);
      const exhaust = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.08, 0.3, 8),
        this._matMetal
      );
      exhaust.position.set(0.2, 0.55, 0.1);
      g.add(exhaust);
    } else if (type === 'radio') {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.35, 0.35),
        new THREE.MeshStandardMaterial({ color: 0x3d6b4f, roughness: 0.55 })
      );
      box.position.y = 0.3;
      g.add(box);
      const ant = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6),
        this._matMetal
      );
      ant.position.set(0.15, 0.85, 0);
      ant.name = 'spinPart';
      g.add(ant);
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12),
        new THREE.MeshStandardMaterial({ color: 0x222222, metalness: 0.4 })
      );
      dial.rotation.x = Math.PI / 2;
      dial.position.set(-0.1, 0.35, 0.2);
      g.add(dial);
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
      if (obj.material && obj.material !== this._matWoodDark && obj.material !== this._matDamaged && obj.material !== this._matRope && obj.material !== this._matMetal) {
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
      if (obj.material && obj.material !== this._matWoodDark && obj.material !== this._matRope && obj.material !== this._matMetal && obj.material !== this._matWood) {
        obj.material.dispose?.();
      }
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
    let dmg = amount;
    const wallNear = [...this.structures.values()].some(
      (s) => s.type === 'wall' && Math.abs(s.gx - gx) + Math.abs(s.gz - gz) <= 1
    );
    if (wallNear) dmg *= 0.55;
    if (block.fortified) dmg *= 0.65;
    block.hp = Math.max(0, block.hp - dmg);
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
      if (s.type !== 'barrel' && s.type !== 'net' && s.type !== 'motor' && s.type !== 'spotlight') {
        continue;
      }
      const { x, z } = this.gridToWorld(s.gx, s.gz);
      list.push({ x, z, range: s.range, structure: s });
    }
    return list;
  }

  getTurrets() {
    return [...this.structures.values()].filter(
      (s) => s.type === 'turret' || s.type === 'harpoon'
    );
  }

  tileCount() {
    return this.blocks.size;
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
    if (!cost) return { ok: false, reason: 'invalid' };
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
    if (this.hasBlock(gx, gz)) {
      return { x, z, onRaft: true };
    }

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
    this._animT += dt;
    for (const block of this.blocks.values()) {
      if (block.spawnT < 1) {
        block.spawnT = Math.min(1, block.spawnT + dt * 4);
        const e = 1 - Math.pow(1 - block.spawnT, 3);
        block.mesh.scale.setScalar(e);
      }
      block.mesh.position.y = Math.sin(this._animT * 1.4 + block.gx + block.gz) * 0.02;
    }
    for (const s of this.structures.values()) {
      if (s.spawnT < 1) {
        s.spawnT = Math.min(1, s.spawnT + dt * 4);
        const e = 1 - Math.pow(1 - s.spawnT, 3);
        s.mesh.scale.setScalar(e);
      }
      if (s.cooldown > 0) s.cooldown -= dt;
      if (s.spin) {
        const part = s.mesh.getObjectByName('spinPart');
        if (part) {
          if (s.type === 'motor') part.rotation.z += dt * 10;
          else if (s.type === 'grill') part.scale.y = 0.85 + Math.sin(this._animT * 8) * 0.2;
          else if (s.type === 'sail') part.rotation.y = Math.sin(this._animT * 1.2) * 0.2;
          else part.rotation.y += dt * 1.5;
        }
      }
    }
  }

  serialize() {
    return {
      blocks: [...this.blocks.values()].map((b) => ({
        gx: b.gx,
        gz: b.gz,
        hp: b.hp,
        fortified: !!b.fortified,
      })),
      structures: [...this.structures.values()].map((s) => ({
        gx: s.gx,
        gz: s.gz,
        type: s.type,
      })),
    };
  }

  load(data) {
    for (const s of [...this.structures.values()]) {
      this.removeStructure(s.gx, s.gz);
    }
    for (const b of [...this.blocks.values()]) {
      this.group.remove(b.mesh);
      b.mesh.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material && obj.material !== this._matWoodDark && obj.material !== this._matDamaged && obj.material !== this._matRope && obj.material !== this._matMetal) {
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
      const block = this.addPlatform(b.gx, b.gz, {
        free: true,
        skipAnim: true,
        fortified: !!b.fortified,
      });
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
      if (!BUILD_DEFS[s.type]) continue;
      this.addStructure(s.gx, s.gz, s.type, { skipAnim: true });
    }

    // Re-tint after fortified maxHp adjustments so damage survives reload.
    for (const block of this.blocks.values()) {
      const t = block.hp / block.maxHp;
      if (block.plank?.material) {
        block.plank.material.color.copy(
          new THREE.Color().copy(this._matWood.color).lerp(this._matDamaged.color, 1 - t)
        );
      }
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
    this._matRope.dispose();
    this._matMetal.dispose();
  }
}
