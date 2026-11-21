import * as THREE from 'three';

const DIRT_SIZE = 256;
const MAX_PARTICLES = 96;

/**
 * Dirt overlay + spray particles for a washable root object.
 * Optimized for ~60 FPS: pooled particles, batched canvas erase,
 * incremental dirt accounting, texture.needsUpdate only when dirty.
 */
export class WashSystem {
  constructor({ scene, camera, canvas }) {
    this.scene = scene;
    this.camera = camera;
    this.canvas = canvas;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.spraying = false;
    this.turboUntil = 0;
    this.soap = false;

    this.radiusLevel = 1;
    this.pressureLevel = 1;

    this.targetRoot = null;
    this.washMeshes = [];
    this.dirtMaps = new Map();
    this.cleanPercent = 0;
    this.lastAwardedPercent = 0;
    this._pendingTextureUpdates = new Set();
    this._hitPoint = new THREE.Vector3();
    this._tmpColor = new THREE.Color();

    this._initParticles();
  }

  get sprayRadiusUv() {
    const base = 0.045 + (this.radiusLevel - 1) * 0.014;
    const turbo = performance.now() < this.turboUntil ? 1.55 : 1;
    return base * turbo;
  }

  get cleanPower() {
    // Tuned so ~30–40s of active washing buys the first upgrade (~$35).
    const base = 1.6 + (this.pressureLevel - 1) * 0.4;
    const soapMul = this.soap ? 1.35 : 1;
    const turbo = performance.now() < this.turboUntil ? 1.8 : 1;
    return base * soapMul * turbo;
  }

  _initParticles() {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(MAX_PARTICLES * 3);
    const ages = new Float32Array(MAX_PARTICLES);
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.particleAges = ages;
    this.particleVel = new Float32Array(MAX_PARTICLES * 3);
    this.particleIndex = 0;

    const mat = new THREE.PointsMaterial({
      color: 0xd8f6ff,
      size: 0.1,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
    });
    this.particles = new THREE.Points(geo, mat);
    this.particles.frustumCulled = false;
    this.particles.visible = false;
    this.scene.add(this.particles);

    // Visible water jet beam from nozzle → impact
    const jetGeo = new THREE.CylinderGeometry(0.012, 0.045, 1, 8, 1, true);
    jetGeo.translate(0, 0.5, 0);
    jetGeo.rotateX(Math.PI / 2);
    this.jet = new THREE.Mesh(
      jetGeo,
      new THREE.MeshBasicMaterial({
        color: 0xa8e8ff,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.jet.visible = false;
    this.jet.frustumCulled = false;
    this.scene.add(this.jet);
    this._jetDir = new THREE.Vector3();
    this._jetMid = new THREE.Vector3();
    this._jetQuat = new THREE.Quaternion();
    this._up = new THREE.Vector3(0, 0, 1);
  }

  setPointerFromEvent(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  }

  setSpraying(on) {
    this.spraying = on;
    if (!on) {
      this.particles.visible = false;
      if (this.jet) this.jet.visible = false;
    }
  }

  setUpgrades({ radiusLevel, pressureLevel, soap }) {
    if (radiusLevel != null) this.radiusLevel = radiusLevel;
    if (pressureLevel != null) this.pressureLevel = pressureLevel;
    if (soap != null) this.soap = soap;
  }

  activateTurbo(ms = 60000) {
    this.turboUntil = performance.now() + ms;
  }

  isTurboActive() {
    return performance.now() < this.turboUntil;
  }

  attachTarget(root) {
    this.detachTarget(false);
    this.targetRoot = root;
    this.washMeshes = [];
    this.dirtMaps.clear();
    this.cleanPercent = 0;
    this.lastAwardedPercent = 0;

    root.traverse((obj) => {
      if (!obj.isMesh || !obj.userData.washable) return;
      this._prepareMesh(obj);
      this.washMeshes.push(obj);
    });

    this._recomputePercent(true);
  }

  _prepareMesh(mesh) {
    const size = DIRT_SIZE;
    const dirtCanvas = document.createElement('canvas');
    dirtCanvas.width = size;
    dirtCanvas.height = size;
    const ctx = dirtCanvas.getContext('2d', { willReadFrequently: false });

    this._paintDirt(ctx, size, mesh.userData.dirtSeed || 1);

    const dirtTex = new THREE.CanvasTexture(dirtCanvas);
    dirtTex.colorSpace = THREE.SRGBColorSpace;
    dirtTex.anisotropy = 4;
    dirtTex.wrapS = THREE.ClampToEdgeWrapping;
    dirtTex.wrapT = THREE.ClampToEdgeWrapping;

    const baseMat = mesh.material;
    const cleanMap = baseMat.map || null;
    const cleanColor = baseMat.color ? baseMat.color.clone() : new THREE.Color(0xffffff);

    const mat = new THREE.MeshStandardMaterial({
      map: cleanMap,
      color: cleanColor,
      roughness: baseMat.roughness ?? 0.55,
      metalness: baseMat.metalness ?? 0.15,
      emissive: baseMat.emissive ? baseMat.emissive.clone() : new THREE.Color(0x000000),
      emissiveMap: baseMat.emissiveMap || null,
      emissiveIntensity: baseMat.emissiveIntensity ?? 0,
      flatShading: !!baseMat.flatShading,
    });

    // Dirt as transparent overlay via onBeforeCompile-free approach:
    // second material layer using a cloned geometry + polygon offset is heavy;
    // instead multiply dirt into a dedicated overlay mesh with same geometry.
    const dirtMat = new THREE.MeshStandardMaterial({
      map: dirtTex,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      roughness: 1,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const overlay = new THREE.Mesh(mesh.geometry, dirtMat);
    overlay.name = 'dirtOverlay';
    overlay.raycast = () => {};
    mesh.add(overlay);

    // Approximate initial opaque dirt pixels (~78% coverage from paint)
    const total = size * size;
    const remaining = Math.floor(total * 0.78);

    this.dirtMaps.set(mesh.uuid, {
      mesh,
      overlay,
      canvas: dirtCanvas,
      ctx,
      texture: dirtTex,
      size,
      remaining,
      total,
      cleanMat: mat,
      baseMat,
    });

    mesh.material = mat;
    mesh.userData.washMesh = true;
  }

  _paintDirt(ctx, size, seed) {
    ctx.clearRect(0, 0, size, size);
    const rnd = mulberry32(seed >>> 0);

    // Caked mud base with warm / cool variation
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, 'rgba(78, 52, 32, 0.94)');
    grad.addColorStop(0.35, 'rgba(54, 38, 24, 0.9)');
    grad.addColorStop(0.7, 'rgba(42, 32, 22, 0.92)');
    grad.addColorStop(1, 'rgba(28, 22, 16, 0.93)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Dried streaks
    for (let i = 0; i < 28; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      ctx.strokeStyle = `rgba(${40 + rnd() * 35 | 0},${28 + rnd() * 22 | 0},${16 + rnd() * 14 | 0},${0.25 + rnd() * 0.35})`;
      ctx.lineWidth = 2 + rnd() * 6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rnd() - 0.5) * 40, y + rnd() * 50, x + (rnd() - 0.5) * 60, y + 30 + rnd() * 70);
      ctx.stroke();
    }

    // Blotches / algae tint
    for (let i = 0; i < 110; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 5 + rnd() * 32;
      const greenish = rnd() > 0.72;
      const a = 0.2 + rnd() * 0.48;
      ctx.beginPath();
      ctx.fillStyle = greenish
        ? `rgba(${30 + rnd() * 25 | 0},${45 + rnd() * 35 | 0},${22 + rnd() * 18 | 0},${a * 0.7})`
        : `rgba(${32 + rnd() * 45 | 0},${20 + rnd() * 30 | 0},${12 + rnd() * 18 | 0},${a})`;
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Speckle grit
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `rgba(${20 + rnd() * 60 | 0},${15 + rnd() * 40 | 0},${10 + rnd() * 20 | 0},${0.3 + rnd() * 0.5})`;
      ctx.fillRect(rnd() * size, rnd() * size, 1 + rnd() * 2, 1 + rnd() * 2);
    }

    // Sparse clean chips so early cleaning feels rewarding
    ctx.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 16; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      const r = 5 + rnd() * 14;
      ctx.beginPath();
      ctx.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.4})`;
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  detachTarget(disposeOverlays = true) {
    if (disposeOverlays) {
      for (const entry of this.dirtMaps.values()) {
        entry.texture.dispose();
        if (entry.overlay.parent) entry.overlay.parent.remove(entry.overlay);
        entry.overlay.material.dispose();
        if (entry.mesh.material && entry.mesh.material !== entry.baseMat) {
          // keep clean procedural maps; dispose only if we replaced
        }
      }
    }
    this.dirtMaps.clear();
    this.washMeshes = [];
    this.targetRoot = null;
    this.cleanPercent = 0;
    this.lastAwardedPercent = 0;
    this._pendingTextureUpdates.clear();
    this.setSpraying(false);
  }

  /**
   * Instantly clear remaining dirt fraction (0..1 of TOTAL dirt), used by rewarded finish.
   */
  clearRemainingFraction(fraction = 0.1) {
    if (!this.dirtMaps.size) return 0;
    const before = this.cleanPercent;
    for (const entry of this.dirtMaps.values()) {
      const targetClear = Math.floor(entry.total * fraction);
      if (targetClear <= 0) continue;
      const ctx = entry.ctx;
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      // Soft full wipe pass weighted by fraction
      ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fraction * 3.2)})`;
      ctx.fillRect(0, 0, entry.size, entry.size);
      ctx.restore();
      entry.remaining = Math.max(0, Math.floor(entry.remaining * (1 - fraction * 2.4)));
      entry.texture.needsUpdate = true;
    }
    this._recomputePercent(true);
    return Math.max(0, this.cleanPercent - before);
  }

  forceComplete() {
    for (const entry of this.dirtMaps.values()) {
      entry.ctx.clearRect(0, 0, entry.size, entry.size);
      entry.remaining = 0;
      entry.texture.needsUpdate = true;
    }
    this._recomputePercent(true);
    // Prevent wash.update from re-awarding the same percents after an explicit payout.
    this.lastAwardedPercent = Math.floor(this.cleanPercent);
  }

  update(dt, nozzleWorldPos) {
    let cleanedDelta = 0;
    let hit = null;

    if (this.spraying && this.washMeshes.length) {
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.washMeshes, false);
      if (hits.length) {
        hit = hits[0];
        cleanedDelta = this._eraseAtHit(hit, dt);
        this._emitParticles(hit.point, nozzleWorldPos, dt);
        this._updateJet(nozzleWorldPos, hit.point, true);
        this.particles.visible = true;
      } else {
        this._updateJet(nozzleWorldPos, null, false);
        this.particles.visible = this._anyParticleAlive();
      }
    } else {
      this._updateJet(null, null, false);
      this.particles.visible = this._anyParticleAlive();
    }

    this._updateParticles(dt);

    for (const tex of this._pendingTextureUpdates) {
      tex.needsUpdate = true;
    }
    this._pendingTextureUpdates.clear();

    const awarded = this._consumeAwardedPercents();
    return { cleanedDelta, awardedPercent: awarded, hitPoint: hit ? hit.point : null, cleanPercent: this.cleanPercent };
  }

  _eraseAtHit(hit, dt) {
    const mesh = hit.object;
    const entry = this.dirtMaps.get(mesh.uuid);
    if (!entry || !hit.uv) return 0;

    const uv = hit.uv;
    const size = entry.size;
    const x = uv.x * size;
    const y = (1 - uv.y) * size;
    const r = this.sprayRadiusUv * size * (0.85 + Math.min(dt, 0.05) * 8);
    const power = Math.min(1, this.cleanPower * dt * 14);

    const ctx = entry.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';

    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(0,0,0,${0.72 * power})`);
    g.addColorStop(0.55, `rgba(0,0,0,${0.38 * power})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();

    if (this.soap) {
      ctx.fillStyle = `rgba(0,0,0,${0.12 * power})`;
      ctx.beginPath();
      ctx.arc(x + (Math.random() - 0.5) * r * 0.4, y + (Math.random() - 0.5) * r * 0.4, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Approximate removed pixels without readback (no getImageData stalls)
    const area = Math.PI * r * r;
    const removed = Math.min(entry.remaining, area * 2.4 * power);
    entry.remaining = Math.max(0, entry.remaining - removed);
    this._pendingTextureUpdates.add(entry.texture);
    this._recomputePercent(false);
    return removed;
  }

  _recomputePercent(force) {
    let rem = 0;
    let tot = 0;
    for (const entry of this.dirtMaps.values()) {
      rem += entry.remaining;
      tot += entry.total * 0.78;
    }
    const pct = tot <= 0 ? 100 : Math.max(0, Math.min(100, ((tot - rem) / tot) * 100));
    // Soft snap near end for satisfying finish
    const snapped = pct >= 99.2 ? 100 : pct;
    if (force || Math.abs(snapped - this.cleanPercent) >= 0.05) {
      this.cleanPercent = snapped;
    }
  }

  _consumeAwardedPercents() {
    const whole = Math.floor(this.cleanPercent);
    const delta = Math.max(0, whole - this.lastAwardedPercent);
    this.lastAwardedPercent = whole;
    return delta;
  }

  _updateJet(from, to, on) {
    if (!this.jet) return;
    if (!on || !from || !to) {
      this.jet.visible = false;
      return;
    }
    const dist = from.distanceTo(to);
    if (dist < 0.05) {
      this.jet.visible = false;
      return;
    }
    this._jetDir.copy(to).sub(from).normalize();
    this._jetMid.copy(from);
    this.jet.position.copy(from);
    this.jet.scale.set(1, 1, dist);
    this._jetQuat.setFromUnitVectors(this._up, this._jetDir);
    this.jet.quaternion.copy(this._jetQuat);
    this.jet.material.opacity = 0.42 + Math.sin(performance.now() * 0.04) * 0.12;
    this.jet.visible = true;
  }

  _emitParticles(hitPoint, nozzlePos, dt) {
    const count = Math.min(10, 3 + Math.floor(this.cleanPower * 2.5));
    const pos = this.particles.geometry.attributes.position.array;
    for (let i = 0; i < count; i++) {
      const idx = this.particleIndex % MAX_PARTICLES;
      this.particleIndex++;
      const i3 = idx * 3;
      const along = Math.random();
      const origin = nozzlePos || hitPoint;
      // Mix stream particles along the jet + splash at impact
      if (along < 0.45 && nozzlePos) {
        pos[i3] = THREE.MathUtils.lerp(origin.x, hitPoint.x, along) + (Math.random() - 0.5) * 0.04;
        pos[i3 + 1] = THREE.MathUtils.lerp(origin.y, hitPoint.y, along) + (Math.random() - 0.5) * 0.04;
        pos[i3 + 2] = THREE.MathUtils.lerp(origin.z, hitPoint.z, along) + (Math.random() - 0.5) * 0.04;
      } else {
        pos[i3] = hitPoint.x + (Math.random() - 0.5) * 0.12;
        pos[i3 + 1] = hitPoint.y + (Math.random() - 0.5) * 0.12;
        pos[i3 + 2] = hitPoint.z + (Math.random() - 0.5) * 0.12;
      }

      const dir = this._hitPoint.copy(hitPoint).sub(origin).normalize();
      const splash = along >= 0.45;
      const speed = splash ? 1.2 + Math.random() * 2.2 : 3.2 + Math.random() * 2.5;
      this.particleVel[i3] = dir.x * speed + (Math.random() - 0.5) * (splash ? 2.2 : 0.6);
      this.particleVel[i3 + 1] = dir.y * speed + (splash ? 1.5 + Math.random() * 1.5 : (Math.random() - 0.5) * 0.6);
      this.particleVel[i3 + 2] = dir.z * speed + (Math.random() - 0.5) * (splash ? 2.2 : 0.6);
      this.particleAges[idx] = splash ? 0.35 + Math.random() * 0.3 : 0.18 + Math.random() * 0.18;
    }
    this.particles.geometry.attributes.position.needsUpdate = true;
  }

  _updateParticles(dt) {
    const pos = this.particles.geometry.attributes.position.array;
    let alive = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (this.particleAges[i] <= 0) continue;
      this.particleAges[i] -= dt;
      const i3 = i * 3;
      pos[i3] += this.particleVel[i3] * dt;
      pos[i3 + 1] += this.particleVel[i3 + 1] * dt - 1.2 * dt;
      pos[i3 + 2] += this.particleVel[i3 + 2] * dt;
      this.particleVel[i3 + 1] -= 4.5 * dt;
      if (this.particleAges[i] > 0) alive = true;
      else {
        pos[i3 + 1] = -999;
      }
    }
    if (alive) this.particles.geometry.attributes.position.needsUpdate = true;
    this._particlesAlive = alive;
  }

  _anyParticleAlive() {
    return !!this._particlesAlive;
  }

  dispose() {
    this.detachTarget(true);
    if (this.particles) {
      this.scene.remove(this.particles);
      this.particles.geometry.dispose();
      this.particles.material.dispose();
      this.particles = null;
    }
    if (this.jet) {
      this.scene.remove(this.jet);
      this.jet.geometry.dispose();
      this.jet.material.dispose();
      this.jet = null;
    }
  }
}

function mulberry32(a) {
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
