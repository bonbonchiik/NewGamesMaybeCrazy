import * as THREE from 'three';

export const TOWER_HEIGHT = 150;
export const FINISH_Y = TOWER_HEIGHT;

const PLATFORM_COLORS = {
  normal: 0x4aa3ff,
  moving: 0x2ee6a6,
  disappearing: 0xff7ad9,
  trampoline: 0xffe27a,
  spinner: 0xff6b4a,
  finish: 0xffffff,
};

/**
 * Vertical parkour tower with spiral + chaotic platforms and rising lava.
 */
export class Level {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);

    this.platforms = [];
    this.spawnAnims = [];
    this.lavaHeight = -4;
    this.lavaSpeed = 1.15; // ~30–40s to mid tower pressure; early upgrades stay reachable
    this.lavaAccel = 0.004; // gentle ramp so late game stays tense
    this.elapsed = 0;

    this._shared = {
      box: new THREE.BoxGeometry(1, 1, 1),
      beam: new THREE.BoxGeometry(1, 1, 1),
    };

    this._buildSky();
    this._buildLava();
    this._buildTower();
  }

  _buildSky() {
    const hemi = new THREE.HemisphereLight(0x9ec9ff, 0xff6a2a, 0.85);
    hemi.name = 'hemi';
    this.scene.add(hemi);
    this.hemi = hemi;

    const sun = new THREE.DirectionalLight(0xfff2d8, 1.05);
    sun.position.set(28, 80, 18);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 220;
    sun.shadow.camera.left = -60;
    sun.shadow.camera.right = 60;
    sun.shadow.camera.top = 60;
    sun.shadow.camera.bottom = -60;
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.PointLight(0xff5a1f, 0.55, 120, 2);
    fill.position.set(0, 8, 0);
    this.scene.add(fill);
    this.fill = fill;

    this.scene.background = new THREE.Color(0x152538);
    this.scene.fog = new THREE.Fog(0x152538, 45, 145);
  }

  _buildLava() {
    const geo = new THREE.CylinderGeometry(55, 58, 4, 48, 1, false);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff3b10,
      emissive: 0xff5a18,
      emissiveIntensity: 1.35,
      roughness: 0.55,
      metalness: 0.05,
    });
    this.lava = new THREE.Mesh(geo, mat);
    this.lava.position.y = this.lavaHeight - 2;
    this.lava.receiveShadow = true;
    this.group.add(this.lava);

    const glow = new THREE.PointLight(0xff4d18, 2.2, 70, 2);
    this.lava.add(glow);
    this.lavaGlow = glow;

    const rimGeo = new THREE.RingGeometry(52, 56, 48);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xff9a3c,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    this.lavaRim = new THREE.Mesh(rimGeo, rimMat);
    this.lavaRim.rotation.x = -Math.PI / 2;
    this.lava.add(this.lavaRim);
  }

  _makePlatform({
    type,
    x,
    y,
    z,
    w = 3.2,
    d = 3.2,
    h = 0.55,
    moveAmp = 0,
    moveAxis = 'x',
    spinSpeed = 0,
  }) {
    const color = PLATFORM_COLORS[type] ?? PLATFORM_COLORS.normal;
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: type === 'trampoline' ? 0.25 : 0.55,
      metalness: type === 'spinner' ? 0.35 : 0.08,
      emissive: type === 'trampoline' ? 0x664400 : 0x000000,
      emissiveIntensity: type === 'trampoline' ? 0.35 : 0,
    });

    const mesh = new THREE.Mesh(this._shared.box, mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.scale.multiplyScalar(0.01);
    this.group.add(mesh);

    const platform = {
      type,
      mesh,
      mat,
      baseX: x,
      baseY: y,
      baseZ: z,
      w,
      d,
      h,
      moveAmp,
      moveAxis,
      spinSpeed,
      phase: Math.random() * Math.PI * 2,
      steppedAt: -1,
      active: true,
      solid: true,
      bounce: type === 'trampoline' ? 18 : 0,
      spawnT: 0,
      spawnDelay: Math.min(1.2, y * 0.004 + Math.random() * 0.15),
    };

    this.platforms.push(platform);
    this.spawnAnims.push(platform);
    return platform;
  }

  _buildTower() {
    // Starter pad
    this._makePlatform({ type: 'normal', x: 0, y: 0.3, z: 0, w: 8, d: 8, h: 0.7 });

    let y = 2.4;
    let angle = 0;
    let index = 0;

    while (y < TOWER_HEIGHT - 4) {
      const spiral = index % 5 !== 4;
      const radius = spiral ? 7 + (index % 3) * 1.4 : 2 + Math.random() * 9;
      angle += spiral ? 0.55 + Math.random() * 0.25 : Math.random() * Math.PI * 2;

      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const roll = Math.random();

      let type = 'normal';
      let opts = {};

      if (roll < 0.16) {
        type = 'moving';
        opts = {
          moveAmp: 3.5 + Math.random() * 2.5,
          moveAxis: Math.random() > 0.5 ? 'x' : 'z',
          w: 2.8,
          d: 2.4,
        };
      } else if (roll < 0.3) {
        type = 'disappearing';
        opts = { w: 2.6 + Math.random(), d: 2.6 + Math.random() };
      } else if (roll < 0.42) {
        type = 'trampoline';
        opts = { w: 2.8, d: 2.8, h: 0.45 };
      } else if (roll < 0.54) {
        type = 'spinner';
        opts = {
          w: 7.5 + Math.random() * 2,
          d: 1.15,
          h: 0.45,
          spinSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.1 + Math.random() * 1.2),
        };
      } else {
        opts = {
          w: 2.4 + Math.random() * 2.2,
          d: 2.4 + Math.random() * 2.2,
        };
      }

      this._makePlatform({ type, x, y, z, ...opts });

      // Occasional side platform for chaos routes
      if (index % 7 === 3) {
        const sideAngle = angle + Math.PI * 0.7;
        this._makePlatform({
          type: Math.random() > 0.5 ? 'normal' : 'disappearing',
          x: Math.cos(sideAngle) * (radius * 0.75),
          y: y + 1.1,
          z: Math.sin(sideAngle) * (radius * 0.75),
          w: 2.3,
          d: 2.3,
        });
      }

      y += 2.15 + Math.random() * 1.35;
      index += 1;
    }

    // Finish platform
    this._makePlatform({
      type: 'finish',
      x: 0,
      y: FINISH_Y,
      z: 0,
      w: 10,
      d: 10,
      h: 0.8,
    });

    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 4, 0.2),
      new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x2ee6a6, emissiveIntensity: 0.4 }),
    );
    flag.position.set(0, FINISH_Y + 2.4, 0);
    flag.castShadow = true;
    this.group.add(flag);
    this.finishFlag = flag;

    const banner = new THREE.Mesh(
      new THREE.PlaneGeometry(2.2, 1.2),
      new THREE.MeshBasicMaterial({ color: 0x2ee6a6, side: THREE.DoubleSide }),
    );
    banner.position.set(1.1, FINISH_Y + 3.4, 0);
    this.group.add(banner);
    this.finishBanner = banner;
  }

  getSpawnPoint() {
    return new THREE.Vector3(0, 1.4, 0);
  }

  update(dt, time) {
    this.elapsed += dt;
    const speed = this.lavaSpeed + this.elapsed * this.lavaAccel;
    this.lavaHeight += speed * dt;
    this.lava.position.y = this.lavaHeight - 2;
    this.fill.position.y = Math.max(6, this.lavaHeight + 10);
    this.lavaGlow.intensity = 2 + Math.sin(time * 4) * 0.35;
    this.lava.rotation.y += dt * 0.08;

    for (let i = this.spawnAnims.length - 1; i >= 0; i -= 1) {
      const p = this.spawnAnims[i];
      p.spawnT += dt;
      if (p.spawnT < p.spawnDelay) continue;
      const t = Math.min(1, (p.spawnT - p.spawnDelay) / 0.35);
      const e = 1 - (1 - t) ** 3;
      const target = new THREE.Vector3(p.w, p.h, p.d);
      p.mesh.scale.set(
        THREE.MathUtils.lerp(0.01, target.x, e),
        THREE.MathUtils.lerp(0.01, target.y, e),
        THREE.MathUtils.lerp(0.01, target.z, e),
      );
      if (t >= 1) this.spawnAnims.splice(i, 1);
    }

    for (const p of this.platforms) {
      if (!p.active) continue;

      if (p.type === 'moving') {
        const offset = Math.sin(time * 1.35 + p.phase) * p.moveAmp;
        if (p.moveAxis === 'x') p.mesh.position.x = p.baseX + offset;
        else p.mesh.position.z = p.baseZ + offset;
        p.mesh.position.y = p.baseY;
      } else if (p.type === 'spinner') {
        p.mesh.rotation.y += p.spinSpeed * dt;
        p.mesh.position.set(p.baseX, p.baseY, p.baseZ);
      } else if (p.type === 'disappearing' && p.steppedAt >= 0) {
        const life = time - p.steppedAt;
        if (life > 0.9) {
          const fade = Math.min(1, (life - 0.9) / 0.6);
          p.mat.transparent = true;
          p.mat.opacity = 1 - fade;
          p.mesh.scale.y = Math.max(0.05, p.h * (1 - fade));
        }
        if (life >= 1.5) {
          p.active = false;
          p.solid = false;
          p.mesh.visible = false;
        }
      } else {
        p.mesh.position.set(p.baseX, p.baseY, p.baseZ);
      }
    }
  }

  markStepped(platform, time) {
    if (platform.type === 'disappearing' && platform.steppedAt < 0) {
      platform.steppedAt = time;
    }
  }

  /**
   * AABB feet collision against solid platforms.
   * Returns support info or null.
   */
  querySupport(pos, radius = 0.45, prevY, velY) {
    let best = null;
    const feetY = pos.y;

    for (const p of this.platforms) {
      if (!p.active || !p.solid) continue;

      const halfW = (p.mesh.scale.x || p.w) * 0.5;
      const halfD = (p.mesh.scale.z || p.d) * 0.5;
      const halfH = (p.mesh.scale.y || p.h) * 0.5;
      const top = p.mesh.position.y + halfH;
      const px = p.mesh.position.x;
      const pz = p.mesh.position.z;

      // Local space for rotated spinner beams
      let lx = pos.x - px;
      let lz = pos.z - pz;
      if (p.type === 'spinner') {
        const c = Math.cos(-p.mesh.rotation.y);
        const s = Math.sin(-p.mesh.rotation.y);
        const rx = lx * c - lz * s;
        const rz = lx * s + lz * c;
        lx = rx;
        lz = rz;
      }

      if (Math.abs(lx) > halfW + radius || Math.abs(lz) > halfD + radius) continue;

      // Rising jumps must never re-snap to the pad (frame delta is smaller than slop).
      if (velY > 0.2) continue;

      const crossedDown = prevY >= top - 0.08 && feetY <= top + 0.28;
      const resting = Math.abs(feetY - top) <= 0.16;
      if (!crossedDown && !resting) continue;

      if (!best || top > best.y) {
        best = {
          platform: p,
          y: top,
          bounce: p.bounce,
          tangential: null,
        };

        if (p.type === 'spinner') {
          // Approximate knock from spinning beam
          const worldDir = new THREE.Vector3(-lz, 0, lx).normalize().multiplyScalar(p.spinSpeed * 4.5);
          best.tangential = worldDir;
        }
      }
    }

    return best;
  }

  isInLava(y) {
    return y < this.lavaHeight + 0.6;
  }

  getProgress() {
    return THREE.MathUtils.clamp(this.lavaHeight / TOWER_HEIGHT, 0, 1);
  }

  dispose() {
    this.group.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry && obj.geometry !== this._shared.box && obj.geometry !== this._shared.beam) {
          obj.geometry.dispose();
        }
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      }
    });
    this._shared.box.dispose();
    this._shared.beam.dispose();
    this.scene.remove(this.group);
    if (this.hemi) this.scene.remove(this.hemi);
    if (this.sun) this.scene.remove(this.sun);
    if (this.fill) this.scene.remove(this.fill);
    this.platforms.length = 0;
    this.spawnAnims.length = 0;
  }
}
