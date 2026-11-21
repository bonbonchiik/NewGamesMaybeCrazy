import * as THREE from 'three';
import { decoratePlatformMesh, isSharedGeometry } from './models.js';
import { THEMES } from './meta.js';

export const TOWER_HEIGHT = 150;
export const FINISH_Y = TOWER_HEIGHT;

/**
 * Vertical parkour tower with spiral + chaotic platforms and rising lava.
 */
export class Level {
  constructor(scene, themeId = 'classic', { highQuality = true } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.highQuality = highQuality;

    this.theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
    this.colors = { ...this.theme.platform };

    this.platforms = [];
    this.spawnAnims = [];
    this.pickups = [];
    this.embers = [];
    this.lavaHeight = -4;
    this.lavaSpeed = 1.15;
    this.lavaAccel = 0.004;
    this.elapsed = 0;

    this._shared = {
      box: new THREE.BoxGeometry(1, 1, 1),
    };

    this._buildSky();
    this._buildLava();
    this._buildDecor();
    this._buildTower();
  }

  _buildSky() {
    const hemi = new THREE.HemisphereLight(0xb8d7ff, 0xff5a22, 1.05);
    this.scene.add(hemi);
    this.hemi = hemi;

    const sun = new THREE.DirectionalLight(0xfff1dc, this.highQuality ? 1.25 : 0.95);
    sun.position.set(32, 90, 22);
    sun.castShadow = this.highQuality;
    if (this.highQuality) {
      sun.shadow.mapSize.set(2048, 2048);
      sun.shadow.camera.near = 1;
      sun.shadow.camera.far = 220;
      sun.shadow.camera.left = -70;
      sun.shadow.camera.right = 70;
      sun.shadow.camera.top = 70;
      sun.shadow.camera.bottom = -70;
      sun.shadow.bias = -0.00025;
      sun.shadow.normalBias = 0.035;
    }
    this.scene.add(sun);
    this.sun = sun;

    const fill = new THREE.PointLight(0xff5a1f, 0.85, 140, 1.8);
    fill.position.set(0, 8, 0);
    this.scene.add(fill);
    this.fill = fill;

    const rim = new THREE.DirectionalLight(0x3db8ff, 0.28);
    rim.position.set(-40, 20, -30);
    this.scene.add(rim);
    this.rimLight = rim;

    this.scene.background = new THREE.Color(this.theme.sky);
    this.scene.fog = new THREE.Fog(this.theme.fog, 28, this.highQuality ? 120 : 95);
  }

  _buildLava() {
    const segs = this.highQuality ? 56 : 28;
    const geo = new THREE.CylinderGeometry(58, 62, 5.5, segs, 1, false);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xff2f08,
      emissive: 0xff5514,
      emissiveIntensity: 1.55,
      roughness: 0.42,
      metalness: 0.08,
    });
    this.lava = new THREE.Mesh(geo, mat);
    this.lava.position.y = this.lavaHeight - 2.4;
    this.lava.receiveShadow = true;
    this.group.add(this.lava);

    const crust = new THREE.Mesh(
      new THREE.CylinderGeometry(56, 59, 1.2, segs, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x4a1808,
        emissive: 0xff3b10,
        emissiveIntensity: 0.55,
        roughness: 0.9,
        metalness: 0.05,
        side: THREE.DoubleSide,
      }),
    );
    crust.position.y = 2.1;
    this.lava.add(crust);

    const glow = new THREE.PointLight(0xff4d18, 3.1, 85, 1.7);
    glow.position.y = 3;
    this.lava.add(glow);
    this.lavaGlow = glow;

    const hotSpot = new THREE.PointLight(0xffe27a, 1.4, 36, 2);
    hotSpot.position.set(8, 4, -6);
    this.lava.add(hotSpot);
    this.lavaHot = hotSpot;

    const rimGeo = new THREE.RingGeometry(50, 58, segs);
    const rimMat = new THREE.MeshBasicMaterial({
      color: 0xffb347,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.lavaRim = new THREE.Mesh(rimGeo, rimMat);
    this.lavaRim.rotation.x = -Math.PI / 2;
    this.lavaRim.position.y = 2.8;
    this.lava.add(this.lavaRim);

    const haze = new THREE.Mesh(
      new THREE.RingGeometry(46, 66, segs),
      new THREE.MeshBasicMaterial({
        color: 0xff6b4a,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    haze.rotation.x = -Math.PI / 2;
    haze.position.y = 3.4;
    this.lava.add(haze);
    this.lavaHaze = haze;

    // Bright unlit surface so lava reads as molten even under flat lighting
    const surface = new THREE.Mesh(
      new THREE.CircleGeometry(54, segs),
      new THREE.MeshBasicMaterial({
        color: 0xff6a1a,
        transparent: true,
        opacity: 0.88,
      }),
    );
    surface.rotation.x = -Math.PI / 2;
    surface.position.y = 2.75;
    this.lava.add(surface);

    this.lavaBlobs = [];
    const blobCount = this.highQuality ? 18 : 8;
    for (let i = 0; i < blobCount; i += 1) {
      const blob = new THREE.Mesh(
        new THREE.SphereGeometry(0.7 + Math.random() * 1.4, 8, 8),
        new THREE.MeshBasicMaterial({
          color: i % 2 ? 0xffe27a : 0xff9a3c,
          transparent: true,
          opacity: 0.55,
        }),
      );
      const ang = Math.random() * Math.PI * 2;
      const rad = 6 + Math.random() * 38;
      blob.position.set(Math.cos(ang) * rad, 2.9 + Math.random() * 0.6, Math.sin(ang) * rad);
      blob.scale.y = 0.35;
      this.lava.add(blob);
      this.lavaBlobs.push({
        mesh: blob,
        phase: Math.random() * Math.PI * 2,
        speed: 1.2 + Math.random() * 1.8,
        baseY: blob.position.y,
      });
    }
  }

  _buildDecor() {
    // Slim translucent guide spines instead of solid black bars
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.35, 0.55, TOWER_HEIGHT + 14, 8),
        new THREE.MeshStandardMaterial({
          color: 0x1e3348,
          emissive: 0x3db8ff,
          emissiveIntensity: 0.12,
          roughness: 0.35,
          metalness: 0.45,
          transparent: true,
          opacity: 0.42,
        }),
      );
      pillar.position.set(Math.cos(a) * 18, TOWER_HEIGHT * 0.48, Math.sin(a) * 18);
      this.group.add(pillar);

      if (this.highQuality) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(1.1, 0.08, 8, 20),
          new THREE.MeshBasicMaterial({
            color: 0x7af0ff,
            transparent: true,
            opacity: 0.35,
          }),
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(Math.cos(a) * 18, 6 + i * 18, Math.sin(a) * 18);
        this.group.add(ring);
      }
    }

    // Distant horizon silhouettes for depth
    if (this.highQuality) {
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        const ridge = new THREE.Mesh(
          this._shared.box,
          new THREE.MeshStandardMaterial({
            color: 0x0c1520,
            roughness: 1,
            metalness: 0,
          }),
        );
        const h = 8 + (i % 3) * 5;
        ridge.scale.set(10 + (i % 2) * 6, h, 4);
        ridge.position.set(Math.cos(a) * 70, h * 0.35 - 4, Math.sin(a) * 70);
        this.group.add(ridge);
      }
    }

    // Floating ash / ember particles around the tower
    const emberCount = this.highQuality ? 56 : 20;
    const emberGeo = new THREE.SphereGeometry(0.07, 6, 6);
    for (let i = 0; i < emberCount; i += 1) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffe27a : i % 3 === 1 ? 0xff6b4a : 0xff9a3c,
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(emberGeo, mat);
      const angle = Math.random() * Math.PI * 2;
      const radius = 5 + Math.random() * 22;
      mesh.position.set(
        Math.cos(angle) * radius,
        Math.random() * TOWER_HEIGHT,
        Math.sin(angle) * radius,
      );
      this.group.add(mesh);
      this.embers.push({
        mesh,
        mat,
        speed: 0.45 + Math.random() * 1.35,
        sway: 0.5 + Math.random(),
        phase: Math.random() * Math.PI * 2,
        baseX: mesh.position.x,
        baseZ: mesh.position.z,
      });
    }
    this._emberGeo = emberGeo;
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
    const color = this.colors[type] ?? this.colors.normal;
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: type === 'trampoline' || type === 'boost' ? 0.25 : 0.55,
      metalness: type === 'spinner' ? 0.35 : 0.08,
      emissive: type === 'trampoline' || type === 'boost' ? color : 0x000000,
      emissiveIntensity: type === 'trampoline' || type === 'boost' ? 0.28 : 0,
    });

    const solid = new THREE.Mesh(this._shared.box, mat);
    solid.scale.set(w, h, d);
    solid.castShadow = this.highQuality;
    solid.receiveShadow = true;

    const decorated = this.highQuality
      ? decoratePlatformMesh(solid, type, w, d, h, color)
      : (() => { const g = new THREE.Group(); g.add(solid); return g; })();

    decorated.position.set(x, y, z);
    decorated.scale.setScalar(0.01);
    this.group.add(decorated);

    const platform = {
      type,
      mesh: decorated,
      solid,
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
      solidFlag: true,
      bounce: type === 'trampoline' ? 18 : type === 'boost' ? 14 : 0,
      boost: type === 'boost',
      spawnT: 0,
      spawnDelay: Math.min(1.2, y * 0.004 + Math.random() * 0.15),
      spinPart: decorated.userData?.spinPart || null,
    };

    this.platforms.push(platform);
    this.spawnAnims.push(platform);
    return platform;
  }

  _buildTower() {
    this._makePlatform({ type: 'normal', x: 0, y: 0.3, z: 0, w: 11, d: 11, h: 0.75 });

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

      if (roll < 0.14) {
        type = 'moving';
        opts = {
          moveAmp: 3.5 + Math.random() * 2.5,
          moveAxis: Math.random() > 0.5 ? 'x' : 'z',
          w: 2.8,
          d: 2.4,
        };
      } else if (roll < 0.26) {
        type = 'disappearing';
        opts = { w: 2.6 + Math.random(), d: 2.6 + Math.random() };
      } else if (roll < 0.36) {
        type = 'trampoline';
        opts = { w: 2.8, d: 2.8, h: 0.45 };
      } else if (roll < 0.46) {
        type = 'spinner';
        opts = {
          w: 7.5 + Math.random() * 2,
          d: 1.15,
          h: 0.45,
          spinSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.1 + Math.random() * 1.2),
        };
      } else if (roll < 0.54) {
        type = 'boost';
        opts = { w: 2.6, d: 2.6, h: 0.5 };
      } else {
        opts = {
          w: 2.4 + Math.random() * 2.2,
          d: 2.4 + Math.random() * 2.2,
        };
      }

      this._makePlatform({ type, x, y, z, ...opts });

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
    this.lava.position.y = this.lavaHeight - 2.4;
    this.fill.position.y = Math.max(6, this.lavaHeight + 10);
    const pulse = 0.5 + Math.sin(time * 3.6) * 0.5;
    this.lavaGlow.intensity = 2.6 + pulse * 0.9;
    if (this.lavaHot) this.lavaHot.intensity = 1.1 + pulse * 0.6;
    if (this.lava.material?.emissiveIntensity != null) {
      this.lava.material.emissiveIntensity = 1.35 + pulse * 0.35;
    }
    if (this.lavaRim) this.lavaRim.scale.setScalar(1 + pulse * 0.015);
    if (this.lavaHaze) {
      this.lavaHaze.material.opacity = 0.12 + pulse * 0.08;
      this.lavaHaze.rotation.z += dt * 0.12;
    }
    if (this.lavaBlobs) {
      for (const b of this.lavaBlobs) {
        const s = 0.85 + Math.sin(time * b.speed + b.phase) * 0.25;
        b.mesh.scale.set(s, 0.28 + s * 0.2, s);
        b.mesh.position.y = b.baseY + Math.sin(time * b.speed * 0.7 + b.phase) * 0.25;
        b.mesh.material.opacity = 0.4 + Math.sin(time * b.speed + b.phase) * 0.2;
      }
    }
    this.lava.rotation.y += dt * 0.1;

    for (const e of this.embers) {
      e.mesh.position.y += e.speed * dt;
      e.mesh.position.x = e.baseX + Math.sin(time * e.sway + e.phase) * 0.8;
      e.mesh.position.z = e.baseZ + Math.cos(time * e.sway + e.phase) * 0.8;
      if (e.mesh.position.y > TOWER_HEIGHT + 5) e.mesh.position.y = this.lavaHeight + 2;
      e.mat.opacity = 0.35 + Math.sin(time * 3 + e.phase) * 0.25;
    }

    for (let i = this.spawnAnims.length - 1; i >= 0; i -= 1) {
      const p = this.spawnAnims[i];
      p.spawnT += dt;
      if (p.spawnT < p.spawnDelay) continue;
      const t = Math.min(1, (p.spawnT - p.spawnDelay) / 0.35);
      const e = 1 - (1 - t) ** 3;
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(0.01, 1, e));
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
        }
        if (life >= 1.5) {
          p.active = false;
          p.solidFlag = false;
          p.mesh.visible = false;
        }
      } else {
        p.mesh.position.set(p.baseX, p.baseY, p.baseZ);
      }

      if (p.spinPart) p.spinPart.rotation.y += dt * 4;
    }

    for (const pickup of this.pickups) {
      if (!pickup.active) continue;
      pickup.mesh.rotation.y += dt * 2.5;
      pickup.mesh.position.y = pickup.baseY + Math.sin(time * 3 + pickup.phase) * 0.25;
      if (pickup.mesh.userData.spin) pickup.mesh.userData.spin.rotation.y += dt * 4;
    }
  }

  markStepped(platform, time) {
    if (platform.type === 'disappearing' && platform.steppedAt < 0) {
      platform.steppedAt = time;
    }
  }

  querySupport(pos, radius = 0.45, prevY, velY) {
    let best = null;
    const feetY = pos.y;

    for (const p of this.platforms) {
      if (!p.active || !p.solidFlag) continue;

      const halfW = p.w * 0.5;
      const halfD = p.d * 0.5;
      const halfH = p.h * 0.5;
      const top = p.mesh.position.y + halfH;
      const px = p.mesh.position.x;
      const pz = p.mesh.position.z;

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

  addPickup(mesh, type, x, y, z) {
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    const pickup = {
      type,
      mesh,
      baseY: y,
      phase: Math.random() * Math.PI * 2,
      active: true,
      radius: type === 'crate' ? 1.1 : 0.8,
    };
    this.pickups.push(pickup);
    return pickup;
  }

  removePickup(pickup) {
    pickup.active = false;
    pickup.mesh.visible = false;
    this.group.remove(pickup.mesh);
  }

  dispose() {
    for (const e of this.embers) e.mat.dispose();
    this._emberGeo?.dispose();
    this.group.traverse((obj) => {
      if (obj.isMesh) {
        if (obj.geometry && obj.geometry !== this._shared.box && !isSharedGeometry(obj.geometry)) {
          obj.geometry.dispose();
        }
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      }
    });
    this._shared.box.dispose();
    this.scene.remove(this.group);
    if (this.hemi) this.scene.remove(this.hemi);
    if (this.sun) this.scene.remove(this.sun);
    if (this.fill) this.scene.remove(this.fill);
    if (this.rimLight) this.scene.remove(this.rimLight);
    this.platforms.length = 0;
    this.spawnAnims.length = 0;
    this.pickups.length = 0;
    this.embers.length = 0;
  }
}
