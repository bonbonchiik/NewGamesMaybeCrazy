import * as THREE from 'three';

const RESOURCE_TYPES = {
  wood: { color: 0xb07a45, size: 0.55, value: 1, weight: 0.34 },
  plastic: { color: 0x4ec3ff, size: 0.5, value: 1, weight: 0.22 },
  scrap: { color: 0x8a949e, size: 0.48, value: 1, weight: 0.16 },
  rope: { color: 0x8b6914, size: 0.45, value: 1, weight: 0.1 },
  bottle: { color: 0x7dffb0, size: 0.42, value: 1, weight: 0.08 },
  seaweed: { color: 0x3d8b5f, size: 0.5, value: 1, weight: 0.06 },
  crate: { color: 0xc9a06a, size: 0.6, value: 1, weight: 0.04 },
};

function pickType(scrapBias = 0) {
  const entries = Object.entries(RESOURCE_TYPES).map(([key, cfg]) => {
    let w = cfg.weight;
    if (scrapBias > 0 && (key === 'scrap' || key === 'crate')) w += scrapBias;
    return [key, w];
  });
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let roll = Math.random() * total;
  for (const [key, w] of entries) {
    roll -= w;
    if (roll <= 0) return key;
  }
  return 'wood';
}

/**
 * Ocean surface, floating debris and hook system.
 */
export class Ocean {
  constructor(scene, options = {}) {
    this.scene = scene;
    this.cellSize = options.cellSize || 1.6;
    this.time = 0;
    this.resources = [];
    this.spawnTimer = 0;
    this.spawnInterval = 0.85;
    this.maxResources = 42;
    this.currentSpeed = 2.4;
    this.spawnRateMul = 1;
    this.scrapBias = 0;
    this.magnetActiveUntil = 0;
    this.hook = null;
    this._disposed = false;

    this._buildWater();
    this._buildSkyBand();
  }

  _buildWater() {
    const geo = new THREE.PlaneGeometry(140, 140, 96, 96);
    geo.rotateX(-Math.PI / 2);

    this.waterMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorDeep: { value: new THREE.Color(0x0d5a78) },
        uColorMid: { value: new THREE.Color(0x1a8fb0) },
        uColorShallow: { value: new THREE.Color(0x5ec8e0) },
        uFoam: { value: new THREE.Color(0xf2fbff) },
        uSpecular: { value: new THREE.Color(0xffffff) },
      },
      vertexShader: `
        uniform float uTime;
        varying float vElevation;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          vUv = uv;
          vec3 pos = position;
          float w1 = sin(pos.x * 0.16 + uTime * 1.25) * 0.26;
          float w2 = cos(pos.z * 0.2 + uTime * 0.95) * 0.2;
          float w3 = sin((pos.x + pos.z) * 0.11 + uTime * 0.72) * 0.14;
          float w4 = sin(pos.x * 0.42 - pos.z * 0.28 + uTime * 1.8) * 0.06;
          pos.y += w1 + w2 + w3 + w4;
          vElevation = pos.y;
          vec4 world = modelMatrix * vec4(pos, 1.0);
          vWorldPos = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform vec3 uColorDeep;
        uniform vec3 uColorMid;
        uniform vec3 uColorShallow;
        uniform vec3 uFoam;
        uniform vec3 uSpecular;
        uniform float uTime;
        varying float vElevation;
        varying vec2 vUv;
        varying vec3 vWorldPos;
        void main() {
          float h = vElevation;
          float mixA = smoothstep(-0.35, 0.08, h);
          float mixB = smoothstep(0.08, 0.36, h);
          vec3 col = mix(uColorDeep, uColorMid, mixA);
          col = mix(col, uColorShallow, mixB);
          // Soft crest foam from elevation only (no high-freq grid)
          float foam = smoothstep(0.18, 0.4, h);
          col = mix(col, uFoam, foam * 0.38);
          // Gentle distance darkening toward horizon
          float dist = length(vUv - vec2(0.5));
          col = mix(col, uColorDeep * 0.82, smoothstep(0.28, 0.7, dist) * 0.38);
          // Broad, low-frequency sheen (not speckled)
          float sheen = sin(vWorldPos.x * 0.08 + vWorldPos.z * 0.06 + uTime * 0.35) * 0.5 + 0.5;
          sheen = smoothstep(0.55, 0.95, sheen) * (1.0 - dist);
          col += uSpecular * sheen * 0.06;
          float alpha = mix(0.93, 0.98, mixB);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: true,
    });

    this.water = new THREE.Mesh(geo, this.waterMaterial);
    this.water.position.y = -0.15;
    this.water.receiveShadow = true;
    this.scene.add(this.water);

    const under = new THREE.Mesh(
      new THREE.PlaneGeometry(160, 160),
      new THREE.MeshStandardMaterial({ color: 0x042838, roughness: 0.95, metalness: 0.05 })
    );
    under.rotation.x = -Math.PI / 2;
    under.position.y = -1.35;
    this.scene.add(under);
    this._under = under;
  }

  _buildSkyBand() {
    const mist = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 36),
      new THREE.MeshBasicMaterial({
        color: 0xc5e8f6,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    mist.position.set(0, 5, -62);
    this.scene.add(mist);
    this._mist = mist;

    // Soft horizon glow disc
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(18, 32),
      new THREE.MeshBasicMaterial({
        color: 0xffe2a8,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    glow.position.set(-22, 10, -70);
    this.scene.add(glow);
    this._sunGlow = glow;
  }

  waveHeight(x, z, t = this.time) {
    return (
      Math.sin(x * 0.16 + t * 1.25) * 0.26 +
      Math.cos(z * 0.2 + t * 0.95) * 0.2 +
      Math.sin((x + z) * 0.11 + t * 0.72) * 0.14 +
      Math.sin(x * 0.42 - z * 0.28 + t * 1.8) * 0.06 -
      0.15
    );
  }

  activateMagnet(durationSec = 30) {
    this.magnetActiveUntil = this.time + durationSec;
  }

  get magnetActive() {
    return this.time < this.magnetActiveUntil;
  }

  _createResourceMesh(type) {
    const cfg = RESOURCE_TYPES[type] || RESOURCE_TYPES.wood;
    const group = new THREE.Group();
    let mesh;

    if (type === 'wood') {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.size * 1.6, cfg.size * 0.28, cfg.size * 0.45),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.85 })
      );
      const knot = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0x6b4226 })
      );
      knot.position.set(0.2, 0.1, 0);
      group.add(knot);
    } else if (type === 'plastic') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(cfg.size * 0.35, cfg.size * 0.35, cfg.size * 0.9, 10),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.4, metalness: 0.1 })
      );
      mesh.rotation.z = Math.PI / 2;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.12, 0.08, 8),
        new THREE.MeshStandardMaterial({ color: 0xffffff })
      );
      cap.position.x = cfg.size * 0.45;
      group.add(cap);
    } else if (type === 'scrap') {
      mesh = new THREE.Mesh(
        new THREE.DodecahedronGeometry(cfg.size * 0.35, 0),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.55, metalness: 0.65 })
      );
    } else if (type === 'rope') {
      mesh = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.size * 0.35, cfg.size * 0.1, 6, 14),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.95 })
      );
      mesh.rotation.x = Math.PI / 2;
    } else if (type === 'bottle') {
      mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.14, 0.45, 8),
        new THREE.MeshStandardMaterial({
          color: cfg.color,
          transparent: true,
          opacity: 0.75,
          roughness: 0.2,
        })
      );
      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.08, 0.15, 6),
        new THREE.MeshStandardMaterial({ color: 0xdffff0, transparent: true, opacity: 0.8 })
      );
      neck.position.y = 0.28;
      group.add(neck);
    } else if (type === 'seaweed') {
      mesh = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.7, 5),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.9 })
      );
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.1, 0.5, 5),
        new THREE.MeshStandardMaterial({ color: 0x2e6b45 })
      );
      leaf.position.set(0.12, 0.1, 0);
      leaf.rotation.z = -0.5;
      group.add(leaf);
    } else if (type === 'golden_crate') {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.55, 0.7),
        new THREE.MeshStandardMaterial({
          color: 0xffd700,
          metalness: 0.85,
          roughness: 0.25,
          emissive: 0x664400,
          emissiveIntensity: 0.35,
        })
      );
      const ribbon = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.08, 0.12),
        new THREE.MeshStandardMaterial({ color: 0xff3333 })
      );
      ribbon.position.y = 0.15;
      group.add(ribbon);
    } else {
      mesh = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.size, cfg.size, cfg.size),
        new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.7 })
      );
      const lid = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.size * 1.05, cfg.size * 0.12, cfg.size * 1.05),
        new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 })
      );
      lid.position.y = cfg.size * 0.5;
      group.add(lid);
    }

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    const blob = new THREE.Mesh(
      new THREE.CircleGeometry(0.35, 10),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.18, depthWrite: false })
    );
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = -0.05;
    group.add(blob);
    group.scale.setScalar(0.01);
    group.userData.spawnScale = 1;
    return group;
  }

  setSpawnModifiers({ spawnRateMul = 1, scrapBias = 0, speedMul = 1 } = {}) {
    this.spawnRateMul = spawnRateMul;
    this.scrapBias = scrapBias;
    this._speedMul = speedMul;
  }

  spawnResource(forcedType = null, nearRaft = false) {
    if (this.resources.length >= this.maxResources) return null;
    const type = forcedType || pickType(this.scrapBias);
    const mesh = this._createResourceMesh(type);
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = nearRaft
      ? (Math.random() - 0.5) * 10
      : side * (14 + Math.random() * 18);
    const z = nearRaft
      ? -8 - Math.random() * 10
      : (Math.random() - 0.5) * 28;
    mesh.position.set(x, 0, z);
    this.scene.add(mesh);

    const item = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      mesh,
      vx: 0,
      vz: this.currentSpeed * (this._speedMul || 1) * (0.75 + Math.random() * 0.5),
      bobPhase: Math.random() * Math.PI * 2,
      hooked: false,
      collected: false,
      spawnT: 0,
      falling: type === 'golden_crate',
      fallY: type === 'golden_crate' ? 12 : 0,
    };
    if (item.falling) mesh.position.y = item.fallY;
    this.resources.push(item);
    return item;
  }

  spawnGoldenCrate() {
    const item = this.spawnResource('golden_crate', true);
    if (item) {
      item.falling = true;
      item.fallY = 14;
      item.mesh.position.set((Math.random() - 0.5) * 6, 14, -2 - Math.random() * 4);
      item.vz = 0.4;
    }
    return item;
  }

  startHook(origin, targetPoint, onHit) {
    if (this.hook && this.hook.active) return false;

    const dir = new THREE.Vector3().subVectors(targetPoint, origin);
    dir.y = 0;
    if (dir.lengthSq() < 0.01) dir.set(0, 0, -1);
    dir.normalize();

    const maxDist = 18;
    const tip = origin.clone();
    const lineGeo = new THREE.BufferGeometry().setFromPoints([origin.clone(), tip.clone()]);
    const line = new THREE.Line(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0xe8d9b0, linewidth: 2 })
    );
    this.scene.add(line);

    const tipMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.12, 0.35, 6),
      new THREE.MeshStandardMaterial({ color: 0xcccccc, metalness: 0.8, roughness: 0.35 })
    );
    tipMesh.rotation.x = Math.PI / 2;
    tipMesh.position.copy(origin);
    this.scene.add(tipMesh);

    this.hook = {
      active: true,
      phase: 'fly',
      origin,
      tip,
      dir,
      speed: 28,
      maxDist,
      traveled: 0,
      line,
      tipMesh,
      hookedItem: null,
      onHit,
      life: 2.5,
    };
    return true;
  }

  _updateHook(dt, playerPos) {
    const h = this.hook;
    if (!h || !h.active) return;

    h.life -= dt;
    if (h.life <= 0 && h.phase !== 'reel') {
      this._clearHook();
      return;
    }

    if (h.phase === 'fly') {
      const step = h.speed * dt;
      h.tip.addScaledVector(h.dir, step);
      h.traveled += step;
      h.tip.y = this.waveHeight(h.tip.x, h.tip.z) + 0.25;
      h.tipMesh.position.copy(h.tip);

      let nearest = null;
      let nearestDist = 1.35;
      for (const r of this.resources) {
        if (r.collected || r.hooked) continue;
        const d = r.mesh.position.distanceTo(h.tip);
        if (d < nearestDist) {
          nearestDist = d;
          nearest = r;
        }
      }

      if (nearest) {
        nearest.hooked = true;
        h.hookedItem = nearest;
        h.phase = 'reel';
        h.speed = 14;
        if (h.onHit) h.onHit(nearest);
      } else if (h.traveled >= h.maxDist) {
        h.phase = 'reel';
        h.speed = 18;
      }
    } else if (h.phase === 'reel') {
      const toPlayer = new THREE.Vector3().subVectors(playerPos, h.tip);
      const dist = toPlayer.length();
      if (dist < 0.8) {
        if (h.hookedItem && !h.hookedItem.collected) {
          h.hookedItem.mesh.position.copy(playerPos);
        }
        this._clearHook();
        return;
      }
      toPlayer.normalize();
      h.tip.addScaledVector(toPlayer, h.speed * dt);
      h.tip.y = this.waveHeight(h.tip.x, h.tip.z) + 0.25;
      h.tipMesh.position.copy(h.tip);
      if (h.hookedItem) {
        h.hookedItem.mesh.position.lerp(h.tip, 0.55);
      }
    }

    const positions = h.line.geometry.attributes.position;
    positions.setXYZ(0, playerPos.x, playerPos.y + 0.9, playerPos.z);
    positions.setXYZ(1, h.tip.x, h.tip.y, h.tip.z);
    positions.needsUpdate = true;
  }

  _clearHook() {
    if (!this.hook) return;
    if (this.hook.line) {
      this.scene.remove(this.hook.line);
      this.hook.line.geometry.dispose();
      this.hook.line.material.dispose();
    }
    if (this.hook.tipMesh) {
      this.scene.remove(this.hook.tipMesh);
      this.hook.tipMesh.geometry.dispose();
      this.hook.tipMesh.material.dispose();
    }
    this.hook = null;
  }

  pullTowardsCollectors(collectors, dt) {
    if (!collectors.length) return;
    for (const r of this.resources) {
      if (r.collected || r.hooked) continue;
      for (const c of collectors) {
        const dx = c.x - r.mesh.position.x;
        const dz = c.z - r.mesh.position.z;
        const d2 = dx * dx + dz * dz;
        const range = c.range || 5.5;
        if (d2 < range * range) {
          const d = Math.sqrt(d2) || 0.001;
          const pull = (1 - d / range) * 3.2 * dt;
          r.mesh.position.x += (dx / d) * pull;
          r.mesh.position.z += (dz / d) * pull;
        }
      }
    }
  }

  update(dt, ctx) {
    if (this._disposed) return [];
    this.time += dt;
    this.waterMaterial.uniforms.uTime.value = this.time;

    const rate = Math.max(0.35, this.spawnRateMul || 1);
    this.spawnTimer -= dt * rate;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = this.spawnInterval * (0.7 + Math.random() * 0.6);
      this.spawnResource();
      if (Math.random() < 0.35 * rate) this.spawnResource();
    }

    const playerPos = ctx.playerPos;
    const collected = [];
    const interact = !ctx.disableInteract;
    const magnet = interact && this.magnetActive;

    for (let i = this.resources.length - 1; i >= 0; i--) {
      const r = this.resources[i];
      if (r.collected) {
        this._disposeResource(r);
        this.resources.splice(i, 1);
        continue;
      }

      r.spawnT += dt;
      const s = Math.min(1, r.spawnT * 4);
      const ease = 1 - Math.pow(1 - s, 3);
      r.mesh.scale.setScalar(ease);

      if (!r.hooked) {
        r.mesh.position.z += r.vz * dt;
        if (magnet) {
          const dx = playerPos.x - r.mesh.position.x;
          const dz = playerPos.z - r.mesh.position.z;
          const d = Math.hypot(dx, dz) || 1;
          r.mesh.position.x += (dx / d) * 9 * dt;
          r.mesh.position.z += (dz / d) * 9 * dt;
        }
      }

      if (r.falling) {
        r.fallY = Math.max(0, r.fallY - dt * 6);
        if (r.fallY <= 0.2) r.falling = false;
      }
      const y = this.waveHeight(r.mesh.position.x, r.mesh.position.z) + 0.2;
      r.mesh.position.y = (r.falling ? r.fallY : y) + Math.sin(this.time * 2.2 + r.bobPhase) * 0.08;
      r.mesh.rotation.y += dt * 0.6;
      r.mesh.rotation.z = Math.sin(this.time * 1.5 + r.bobPhase) * 0.15;

      if (!r.hooked && r.mesh.position.z > 22) {
        this._disposeResource(r);
        this.resources.splice(i, 1);
        continue;
      }

      if (interact) {
        const distToPlayer = r.mesh.position.distanceTo(playerPos);
        if (distToPlayer < 1.35 || (r.hooked && distToPlayer < 1.6)) {
          r.collected = true;
          collected.push(r);
        }
      }
    }

    if (interact && ctx.collectors) this.pullTowardsCollectors(ctx.collectors, dt);
    if (interact) this._updateHook(dt, playerPos);

    return collected;
  }

  _disposeResource(r) {
    if (!r.mesh) return;
    this.scene.remove(r.mesh);
    r.mesh.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  dispose() {
    this._disposed = true;
    this._clearHook();
    for (const r of this.resources) this._disposeResource(r);
    this.resources.length = 0;
    if (this.water) {
      this.scene.remove(this.water);
      this.water.geometry.dispose();
      this.waterMaterial.dispose();
    }
    if (this._under) {
      this.scene.remove(this._under);
      this._under.geometry.dispose();
      this._under.material.dispose();
    }
    if (this._mist) {
      this.scene.remove(this._mist);
      this._mist.geometry.dispose();
      this._mist.material.dispose();
    }
    if (this._sunGlow) {
      this.scene.remove(this._sunGlow);
      this._sunGlow.geometry.dispose();
      this._sunGlow.material.dispose();
    }
  }
}

export { RESOURCE_TYPES };
