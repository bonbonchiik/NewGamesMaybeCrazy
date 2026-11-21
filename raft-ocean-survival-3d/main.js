import * as THREE from 'three';
import { Ocean } from './ocean.js';
import { Raft } from './raft.js';
import { UI } from './ui.js';
import { MetaProgress, BUILD_DEFS } from './meta.js';

const SAVE_KEY = 'raft_ocean_survival_v1';
const CELL = 1.6;

/* -------------------------------------------------------------------------- */
/* PlatformSDK — single integration point for CrazyGames / Yandex Games       */
/* -------------------------------------------------------------------------- */
export const PlatformSDK = {
  platform: 'local', // 'local' | 'crazygames' | 'yandex'
  _cg: null,
  _ysdk: null,
  _ready: false,
  /** In-memory mirror so Yandex/localStorage never diverge mid-session. */
  _cache: null,
  _cloudWriteChain: Promise.resolve(),

  async init() {
    // Auto-detect host SDKs when embedded; safe no-op locally.
    try {
      if (window.CrazyGames?.SDK) {
        this.platform = 'crazygames';
        this._cg = window.CrazyGames.SDK;
        await this._cg.init?.();
      } else if (window.YaGames) {
        this.platform = 'yandex';
        this._ysdk = await window.YaGames.init();
      }
    } catch (err) {
      console.warn('[PlatformSDK] init fallback to local', err);
      this.platform = 'local';
    }
    this._ready = true;
    return this.platform;
  },

  async showRewarded(placement = 'reward') {
    if (this.platform === 'crazygames' && this._cg?.ad) {
      return new Promise((resolve) => {
        this._cg.ad.requestAd('rewarded', {
          adFinished: () => resolve(true),
          adError: () => resolve(false),
          adStarted: () => {},
        });
      });
    }
    if (this.platform === 'yandex' && this._ysdk?.adv) {
      return new Promise((resolve) => {
        let rewarded = false;
        let settled = false;
        const finish = (ok) => {
          if (settled) return;
          settled = true;
          resolve(ok);
        };
        this._ysdk.adv.showRewardedVideo({
          callbacks: {
            onRewarded: () => {
              rewarded = true;
            },
            onClose: () => finish(rewarded),
            onError: () => finish(false),
          },
        });
      });
    }
    // Local / preview: simulate short rewarded ad
    await new Promise((r) => setTimeout(r, 600));
    return true;
  },

  async showInterstitial(placement = 'interstitial') {
    if (this.platform === 'crazygames' && this._cg?.ad) {
      return new Promise((resolve) => {
        this._cg.ad.requestAd('midgame', {
          adFinished: () => resolve(true),
          adError: () => resolve(false),
          adStarted: () => {},
        });
      });
    }
    if (this.platform === 'yandex' && this._ysdk?.adv) {
      return new Promise((resolve) => {
        this._ysdk.adv.showFullscreenAdv({
          callbacks: {
            onClose: () => resolve(true),
            onError: () => resolve(false),
          },
        });
      });
    }
    return false;
  },

  gameplayStart() {
    try {
      this._cg?.game?.gameplayStart?.();
    } catch (_) {}
  },

  gameplayStop() {
    try {
      this._cg?.game?.gameplayStop?.();
    } catch (_) {}
  },

  _readLocal() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  },

  /** Cache + localStorage only — never touches cloud (safe during hydrate). */
  hydrateLocal(data) {
    this._cache = data == null ? null : { ...data };
    try {
      if (this._cache == null) localStorage.removeItem(SAVE_KEY);
      else localStorage.setItem(SAVE_KEY, JSON.stringify(this._cache));
      return true;
    } catch (err) {
      console.warn('[PlatformSDK] local hydrate failed', err);
      return this._cache != null;
    }
  },

  save(data) {
    const stamped = { ...data, savedAt: Date.now() };
    this.hydrateLocal(stamped);
    this._enqueueCloudWrite();
    return this._cache != null;
  },

  /**
   * Serialized cloud flush. Always writes the latest `_cache` at execution time
   * (null cache => remove). No gen-skipping — that caused restart races.
   */
  _enqueueCloudWrite() {
    if (this.platform !== 'yandex' || !this._ysdk?.getStorage) return;
    this._cloudWriteChain = this._cloudWriteChain
      .catch(() => {})
      .then(async () => {
        const storage = await this._ysdk.getStorage();
        if (this._cache == null) {
          if (storage.removeItem) await storage.removeItem(SAVE_KEY);
          else await storage.setItem(SAVE_KEY, '');
          return;
        }
        await storage.setItem(SAVE_KEY, JSON.stringify(this._cache));
      })
      .catch((err) => console.warn('[PlatformSDK] yandex save failed', err));
  },

  load() {
    if (this._cache) return { ...this._cache };
    const local = this._readLocal();
    if (!local) return null;
    this._cache = local;
    return { ...this._cache };
  },

  async loadAsync() {
    const local = this._cache || this._readLocal();
    let cloud = null;
    if (this.platform === 'yandex' && this._ysdk?.getStorage) {
      try {
        const storage = await this._ysdk.getStorage();
        const raw = await storage.getItem(SAVE_KEY);
        if (raw) cloud = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch (err) {
        console.warn('[PlatformSDK] yandex load failed', err);
      }
    }

    // Prefer the newer blob so a stale cloud write cannot clobber a fresh restart.
    const localAt = local?.savedAt || local?.lastLogin || 0;
    const cloudAt = cloud?.savedAt || cloud?.lastLogin || 0;
    const chosen = !cloud ? local : !local ? cloud : cloudAt >= localAt ? cloud : local;
    if (!chosen) return null;
    this.hydrateLocal(chosen);
    // If local won, push it to cloud so the next boot stays consistent.
    if (chosen === local && cloud && localAt > cloudAt) this._enqueueCloudWrite();
    return { ...this._cache };
  },

  clearSave() {
    this.hydrateLocal(null);
    this._enqueueCloudWrite();
  },
};

/* -------------------------------------------------------------------------- */
/* Procedural Audio                                                           */
/* -------------------------------------------------------------------------- */
class AudioSys {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('raft_mute') === '1';
    this.master = null;
    this._splashTimer = 0;
    this._ambient = null;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.35;
    this.master.connect(this.ctx.destination);
    this._startAmbient();
  }

  resume() {
    this.ensure();
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    localStorage.setItem('raft_mute', muted ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.35, this.ctx.currentTime, 0.05);
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _tone(freq, dur, type = 'sine', gain = 0.12, slide = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  _noise(dur, gain = 0.08, bpFreq = 800) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = bpFreq;
    filter.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  _startAmbient() {
    if (!this.ctx || this._ambient) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 90;
    lfo.frequency.value = 0.15;
    lfoGain.gain.value = 25;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    g.gain.value = 0.025;
    osc.connect(g);
    g.connect(this.master);
    osc.start();
    lfo.start();
    this._ambient = { osc, g, lfo };
  }

  uiClick() {
    this.resume();
    this._tone(660, 0.06, 'triangle', 0.07);
    this._tone(880, 0.08, 'sine', 0.04);
  }

  collect() {
    this.resume();
    this._tone(520, 0.07, 'sine', 0.09, 220);
    this._tone(780, 0.1, 'triangle', 0.05);
  }

  coin() {
    this.resume();
    this._tone(880, 0.08, 'square', 0.05);
    this._tone(1175, 0.12, 'sine', 0.06);
  }

  build() {
    this.resume();
    this._noise(0.12, 0.1, 400);
    this._tone(180, 0.15, 'triangle', 0.08);
  }

  hook() {
    this.resume();
    this._tone(240, 0.12, 'sawtooth', 0.04, -80);
    this._noise(0.08, 0.05, 1200);
  }

  hit() {
    this.resume();
    this._noise(0.1, 0.14, 300);
    this._tone(120, 0.1, 'square', 0.08, -40);
  }

  sharkAlert() {
    this.resume();
    this._tone(180, 0.2, 'sawtooth', 0.07);
    setTimeout(() => this._tone(140, 0.25, 'sawtooth', 0.07), 180);
  }

  splash(intensity = 1) {
    this.resume();
    this._noise(0.15 * intensity, 0.06 * intensity, 600);
  }

  victory() {
    this.resume();
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.18, 'triangle', 0.08), i * 90);
    });
  }

  dispose() {
    try {
      this._ambient?.osc.stop();
      this._ambient?.lfo.stop();
      this.ctx?.close();
    } catch (_) {}
    this._ambient = null;
    this.ctx = null;
  }
}

/* -------------------------------------------------------------------------- */
/* Particles & feedback                                                       */
/* -------------------------------------------------------------------------- */
class FX {
  constructor(scene) {
    this.scene = scene;
    this.particles = [];
  }

  burst(pos, color = 0x7dffb0, count = 10) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.06 + Math.random() * 0.05, 6, 6),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 })
      );
      m.position.copy(pos);
      m.position.y += 0.4;
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 3,
          1.5 + Math.random() * 2,
          (Math.random() - 0.5) * 3
        ),
        life: 0.45 + Math.random() * 0.35,
      });
    }
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vel.y -= 6 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.material.opacity = Math.max(0, p.life * 2);
      p.mesh.scale.multiplyScalar(0.98);
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        p.mesh.geometry.dispose();
        p.mesh.material.dispose();
        this.particles.splice(i, 1);
      }
    }
  }

  dispose() {
    for (const p of this.particles) {
      this.scene.remove(p.mesh);
      p.mesh.geometry.dispose();
      p.mesh.material.dispose();
    }
    this.particles.length = 0;
  }
}

/* -------------------------------------------------------------------------- */
/* Player                                                                     */
/* -------------------------------------------------------------------------- */
class Player {
  constructor(scene) {
    this.group = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xe6bf96, roughness: 0.72, metalness: 0.02 });
    const cloth = new THREE.MeshStandardMaterial({ color: 0x2a8f68, roughness: 0.78 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x3a4a58, roughness: 0.88 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xd8a820, roughness: 0.82 });

    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.55, 8), pants);
    legs.position.y = 0.4;
    legs.castShadow = true;
    this.group.add(legs);

    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.48, 4, 10), skin);
    body.position.y = 0.92;
    body.castShadow = true;
    this.group.add(body);

    const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.42, 10), cloth);
    shirt.position.y = 0.98;
    shirt.castShadow = true;
    this.group.add(shirt);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 12), skin);
    head.position.y = 1.42;
    head.castShadow = true;
    this.group.add(head);

    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.13, 12), hatMat);
    hat.position.y = 1.58;
    hat.castShadow = true;
    this.group.add(hat);
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.035, 14),
      new THREE.MeshStandardMaterial({ color: 0xc08010, roughness: 0.85 })
    );
    brim.position.y = 1.52;
    this.group.add(brim);

    const pack = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.32, 0.16),
      new THREE.MeshStandardMaterial({ color: 0x5a4022, roughness: 0.9 })
    );
    pack.position.set(0, 1.0, 0.26);
    pack.castShadow = true;
    this.group.add(pack);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.26, 3, 6), skin);
      arm.position.set(side * 0.36, 1.02, 0);
      arm.rotation.z = side * 0.22;
      arm.castShadow = true;
      this.group.add(arm);
    }

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 16),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.group.add(shadow);

    const spear = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 1.35, 6),
      new THREE.MeshStandardMaterial({ color: 0x7a4a22, roughness: 0.85 })
    );
    spear.position.set(0.34, 1.0, 0);
    spear.rotation.z = -0.35;
    spear.castShadow = true;
    this.group.add(spear);
    this.spear = spear;

    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.065, 0.16, 6),
      new THREE.MeshStandardMaterial({ color: 0xd0d6dc, metalness: 0.85, roughness: 0.28 })
    );
    tip.position.y = 0.72;
    spear.add(tip);

    this.group.position.set(0.8, 0, 0.8);
    scene.add(this.group);
    this.vel = new THREE.Vector3();
    this.speed = 5.2;
    this.facing = 0;
    this.attackCooldown = 0;
    this.bob = 0;
  }

  get position() {
    return this.group.position;
  }

  get hookOrigin() {
    return new THREE.Vector3(
      this.group.position.x,
      this.group.position.y + 1.1,
      this.group.position.z
    );
  }

  update(dt, input, raft) {
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    const move = new THREE.Vector3(input.x, 0, input.z);
    if (move.lengthSq() > 1) move.normalize();

    this.vel.x = move.x * this.speed;
    this.vel.z = move.z * this.speed;
    this.group.position.x += this.vel.x * dt;
    this.group.position.z += this.vel.z * dt;

    const clamped = raft.clampToRaft(this.group.position.x, this.group.position.z);
    this.group.position.x = clamped.x;
    this.group.position.z = clamped.z;
    this.group.position.y = 0.28;

    if (move.lengthSq() > 0.01) {
      this.facing = Math.atan2(move.x, move.z);
      this.bob += dt * 10;
    }
    this.group.rotation.y = THREE.MathUtils.lerp(this.group.rotation.y, this.facing, 0.2);
    this.group.position.y = 0.28 + Math.abs(Math.sin(this.bob)) * 0.04;
  }

  attackAnim() {
    this.spear.rotation.z = -1.1;
    if (this._spearTimer) clearTimeout(this._spearTimer);
    this._spearTimer = setTimeout(() => {
      this._spearTimer = null;
      if (this.spear) this.spear.rotation.z = -0.35;
    }, 120);
  }

  dispose(scene) {
    if (this._spearTimer) clearTimeout(this._spearTimer);
    this._spearTimer = null;
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
}

/* -------------------------------------------------------------------------- */
/* Shark                                                                      */
/* -------------------------------------------------------------------------- */
class Shark {
  constructor(scene) {
    this.group = new THREE.Group();
    this._mat = new THREE.MeshStandardMaterial({
      color: 0x4a5560,
      roughness: 0.55,
      metalness: 0.15,
      emissive: 0x000000,
    });
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.2, 6), this._mat);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    this.group.add(body);

    const belly = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 1.6, 6),
      new THREE.MeshStandardMaterial({ color: 0xc5d0d8, roughness: 0.7 })
    );
    belly.rotation.x = Math.PI / 2;
    belly.position.y = -0.12;
    this.group.add(belly);

    const fin = new THREE.Mesh(
      new THREE.ConeGeometry(0.25, 0.7, 4),
      new THREE.MeshStandardMaterial({ color: 0x3a434c })
    );
    fin.position.set(0, 0.45, 0);
    this.group.add(fin);

    for (const side of [-1, 1]) {
      const sideFin = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.45, 4),
        new THREE.MeshStandardMaterial({ color: 0x3a434c })
      );
      sideFin.position.set(side * 0.4, -0.05, -0.2);
      sideFin.rotation.z = side * 0.9;
      this.group.add(sideFin);
    }

    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.28, 0.6, 4),
      new THREE.MeshStandardMaterial({ color: 0x3a434c })
    );
    tail.position.set(0, 0, 1.2);
    tail.rotation.x = Math.PI / 2;
    this.group.add(tail);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0x111111 })
      );
      eye.position.set(side * 0.18, 0.12, -0.85);
      this.group.add(eye);
    }

    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.9, 12),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.2;
    this.group.add(shadow);

    this.group.position.set(10, 0.05, 0);
    scene.add(this.group);

    this.state = 'patrol';
    this.targetBlock = null;
    this.attackTimer = 12 + Math.random() * 8;
    this.biteCooldown = 0;
    this.hp = 3;
    this.maxHp = 3;
    this.angle = 0;
    this.radius = 11;
    this._hitFlash = 0;
    this.isGolden = false;
  }

  setGolden(on) {
    this.isGolden = !!on;
    this._mat.color.setHex(on ? 0xd4af37 : 0x4a5560);
    this._mat.emissive.setHex(on ? 0x553300 : 0x000000);
    this._mat.emissiveIntensity = on ? 0.35 : 0;
    this.maxHp = on ? 5 : 3;
    this.hp = this.maxHp;
    if (on) {
      this.state = 'attack';
      this.attackTimer = 40;
    }
  }

  update(dt, raft, onAlert, onBite) {
    this.attackTimer -= dt;
    this.biteCooldown = Math.max(0, this.biteCooldown - dt);
    this._hitFlash = Math.max(0, this._hitFlash - dt);

    if (this.state === 'patrol') {
      this.angle += dt * 0.55;
      this.group.position.x = Math.cos(this.angle) * this.radius;
      this.group.position.z = Math.sin(this.angle) * this.radius;
      this.group.position.y = 0.05 + Math.sin(performance.now() * 0.003) * 0.12;
      this.group.rotation.y = -this.angle + Math.PI / 2;

      if (this.attackTimer <= 0) {
        const edges = raft.getEdgeBlocks();
        if (edges.length) {
          this.targetBlock = edges[Math.floor(Math.random() * edges.length)];
          this.state = 'attack';
          this.hp = 3;
          onAlert?.(true);
        }
        this.attackTimer = 30 + Math.random() * 10;
      }
    } else if (this.state === 'attack') {
      if (!this.targetBlock || !raft.hasBlock(this.targetBlock.gx, this.targetBlock.gz)) {
        const edges = raft.getEdgeBlocks();
        this.targetBlock = edges[Math.floor(Math.random() * edges.length)] || null;
        if (!this.targetBlock) {
          this.state = 'patrol';
          onAlert?.(false);
          return;
        }
      }
      const w = raft.gridToWorld(this.targetBlock.gx, this.targetBlock.gz);
      const target = new THREE.Vector3(w.x, -0.2, w.z);
      const dir = target.clone().sub(this.group.position);
      const dist = dir.length();
      if (dist > 1.4) {
        dir.normalize();
        this.group.position.addScaledVector(dir, 4.2 * dt);
        this.group.rotation.y = Math.atan2(dir.x, dir.z);
      } else if (this.biteCooldown <= 0) {
        this.biteCooldown = 1.15;
        const result = raft.damageBlock(this.targetBlock.gx, this.targetBlock.gz, 28);
        onBite?.(result);
        this.group.position.y = 0.05;
      } else {
        this.group.position.y = -0.15 + Math.sin(performance.now() * 0.02) * 0.1;
      }
    }

    if (this._hitFlash > 0) {
      this.group.traverse((o) => {
        if (!o.material?.emissive) return;
        o.material.emissive.setHex(0xff2222);
        o.material.emissiveIntensity = 0.85;
      });
    } else {
      this.group.traverse((o) => {
        if (!o.material?.emissive) return;
        if (this.isGolden && o.material === this._mat) {
          o.material.emissive.setHex(0x553300);
          o.material.emissiveIntensity = 0.35;
        } else {
          o.material.emissive.setHex(0x000000);
          o.material.emissiveIntensity = 0;
        }
      });
    }
  }

  tryHit(fromPos, maxRange = 2.4) {
    if (this.state !== 'attack') return false;
    if (this.group.position.distanceTo(fromPos) > maxRange) return false;
    this.hp -= 1;
    this._hitFlash = 0.2;
    if (this.hp <= 0) {
      const wasGolden = this.isGolden;
      this.state = 'patrol';
      this.attackTimer = 30 + Math.random() * 10;
      this.targetBlock = null;
      this.setGolden(false);
      return wasGolden ? 'defeated_golden' : 'defeated';
    }
    return 'hit';
  }

  dispose(scene) {
    scene.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
}

/* -------------------------------------------------------------------------- */
/* Game                                                                       */
/* -------------------------------------------------------------------------- */
class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ui = new UI(document);
    this.audio = new AudioSys();
    this.clock = new THREE.Clock();
    this.running = false;
    this.paused = false;
    this.inMenu = true;
    this.inventory = { wood: 2, plastic: 1, scrap: 0, metal: 0 };
    this.keys = new Set();
    this.pointer = { x: 0, y: 0, down: false };
    this.raycaster = new THREE.Raycaster();
    this.shake = 0;
    this.playTime = 0;
    this.saveTimer = 0;
    this.magnetUntil = 0;
    this.onboardingDone = false;
    this.dailyClaim = 0;
    this.meta = new MetaProgress();
    this.menuOrbit = 0;
    this.quality = localStorage.getItem('raft_quality') || 'high';
    this._claimingQuest = false;
    this._claimGen = 0;
    this._raf = 0;
    this._timers = new Set();
    this._bound = [];

    this._initThree();
    this._applyQuality(this.quality);
    this._bindEvents();
    this._wireUI();
    this.ui.showStart();
    this.ui.updateXp(this.meta.level, this.meta.xp, this.meta.xpToNext());
    this.ui.updateBuildUnlocks(this.meta.level);
    this.ui.updateQuest(this.meta.currentQuest(), false);
  }

  _initThree() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x8ecae6);
    this.scene.fog = new THREE.Fog(0x8ecae6, 28, 95);

    this.camera = new THREE.PerspectiveCamera(52, window.innerWidth / window.innerHeight, 0.1, 220);
    this.camera.position.set(0, 11, 14);

    const hemi = new THREE.HemisphereLight(0xe8f6ff, 0x0d4a5c, 0.95);
    this.scene.add(hemi);
    this._hemi = hemi;

    const sun = new THREE.DirectionalLight(0xfff0c8, 1.55);
    sun.position.set(16, 26, 12);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 70;
    sun.shadow.camera.left = -25;
    sun.shadow.camera.right = 25;
    sun.shadow.camera.top = 25;
    sun.shadow.camera.bottom = -25;
    sun.shadow.bias = -0.00025;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this._sun = sun;

    const fill = new THREE.DirectionalLight(0x7ab8d8, 0.35);
    fill.position.set(-14, 10, -12);
    this.scene.add(fill);
    this._fill = fill;

    const rim = new THREE.DirectionalLight(0xffd9a0, 0.18);
    rim.position.set(4, 6, -18);
    this.scene.add(rim);
    this._rim = rim;

    this.ocean = new Ocean(this.scene, { cellSize: CELL });
    this.raft = new Raft(this.scene, { cellSize: CELL });
    this.player = new Player(this.scene);
    this.shark = new Shark(this.scene);
    this.fx = new FX(this.scene);

    this._groundPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    this._groundPlane.rotation.x = -Math.PI / 2;
    this._groundPlane.position.y = 0.05;
    this.scene.add(this._groundPlane);
  }

  _bind(el, type, fn, opts) {
    el.addEventListener(type, fn, opts);
    this._bound.push({ el, type, fn, opts });
  }

  _bindEvents() {
    this._bind(window, 'resize', () => this._onResize());
    this._bind(window, 'keydown', (e) => {
      this.keys.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyE') this._trySpear();
      if (e.code === 'KeyQ' || e.code === 'KeyF') this._throwHook();
      if (e.code === 'Escape') this.ui.setBuildMode(null);
    });
    this._bind(window, 'keyup', (e) => this.keys.delete(e.code));

    this._bind(this.canvas, 'pointerdown', (e) => {
      this.audio.resume();
      this.pointer.down = true;
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      if (this.inMenu) return;
      this._completeOnboarding();
      if (this.ui.buildMode) {
        this._tryPlaceBuild(e.clientX, e.clientY);
      } else if (e.button === 0 && !this.ui._isMobile) {
        this._throwHook(e.clientX, e.clientY);
      }
    });
    this._bind(this.canvas, 'pointermove', (e) => {
      this.pointer.x = e.clientX;
      this.pointer.y = e.clientY;
      if (this.ui.buildMode) this._updateBuildGhost(e.clientX, e.clientY);
    });
    this._bind(this.canvas, 'pointerup', () => {
      this.pointer.down = false;
    });
    this._bind(this.canvas, 'contextmenu', (e) => e.preventDefault());
    this._bind(document, 'contextmenu', (e) => {
      if (e.target === this.canvas) e.preventDefault();
    });
    this._bind(document, 'selectstart', (e) => {
      if (e.target === this.canvas || e.target.closest?.('#game-root')) e.preventDefault();
    });
    this._bind(window, 'blur', () => this.keys.clear());
  }

  _wireUI() {
    this.ui.on('uiClick', () => this.audio.uiClick());
    this.ui.on('toggleMute', () => {
      const muted = this.audio.toggleMute();
      this.ui.setMute(muted);
      this.audio.uiClick();
    });
    this.ui.on('pause', () => this._togglePause());
    this.ui.on('play', () => this._beginPlay());
    this.ui.on('quality', (q) => this._applyQuality(q));
    this.ui.on('buildSelect', (type) => {
      if (type && !this.meta.isUnlocked(type)) {
        this.ui.toast(`Нужен уровень ${BUILD_DEFS[type].unlockLevel}`);
        this.ui.setBuildMode(null);
        return;
      }
      this.raft.setBuildMode(type);
      if (!type) this.raft.clearGhost();
      this._completeOnboarding();
    });
    this.ui.on('hookStart', () => {
      this._completeOnboarding();
      this._throwHook();
    });
    this.ui.on('spear', () => this._trySpear());
    this.ui.on('rewardedMagnet', () => this._rewardedMagnet());
    this.ui.on('rewardedChest', () => this._rewardedChest());
    this.ui.on('questClaim', (x2) => this._claimQuest(x2));
    this.ui.setMute(this.audio.muted);
    this.ui.updateResources(this.inventory);
  }

  _applyQuality(q) {
    this.quality = q === 'low' ? 'low' : 'high';
    const high = this.quality === 'high';
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, high ? 2 : 1));
    this.renderer.shadowMap.enabled = high;
    if (this._sun) this._sun.castShadow = high;
    if (this.ocean?.waterMaterial) {
      const segs = high ? 80 : 40;
      // keep existing mesh; just tone exposure
    }
    this.renderer.toneMappingExposure = high ? 1.12 : 0.98;
    if (this.scene?.fog && this.scene.fog.isFog) {
      this.scene.fog.near = high ? 28 : 22;
      this.scene.fog.far = high ? 95 : 70;
    }
  }

  _beginPlay() {
    if (!this.inMenu) return;
    this.inMenu = false;
    this.ui.hideStart();
    this.audio.resume();
    this.audio.victory();
    if (!this.onboardingDone) {
      this.ui.showOnboarding('Брось крюк по мусору — ЛКМ или кнопку «Крюк»');
      this._delay(() => {
        if (!this.onboardingDone) {
          this.ui.showOnboarding('Собери доски и пристрой платформу внизу экрана');
        }
      }, 5000);
    }
    const showedBonus = this._offlineOrDaily(this._pendingBonusData);
    this._pendingBonusData = null;
    if (!showedBonus) PlatformSDK.gameplayStart();
    this.ui.toast('Удачи в океане!');
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  _screenToGround(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hits = this.raycaster.intersectObject(this._groundPlane);
    return hits[0]?.point || null;
  }

  _throwHook(clientX = this.pointer.x, clientY = this.pointer.y) {
    if (this.inMenu || this.paused || this.ui.isModalOpen()) return;
    let target = this._screenToGround(clientX, clientY);
    if (!target) {
      const f = this.player.facing;
      target = this.player.position.clone().add(new THREE.Vector3(Math.sin(f) * 10, 0, Math.cos(f) * 10));
    }
    const ok = this.ocean.startHook(this.player.hookOrigin, target, () => {
      this.audio.hook();
      this.shake = Math.max(this.shake, 0.12);
    });
    if (ok) this.audio.hook();
  }

  _trySpear() {
    if (this.inMenu || this.paused || this.player.attackCooldown > 0) return;
    this.player.attackCooldown = 0.45;
    this.player.attackAnim();
    this.audio.hit();
    this.shake = Math.max(this.shake, 0.18);
    const result = this.shark.tryHit(this.player.position);
    if (result === 'hit') {
      this.fx.burst(this.shark.group.position.clone().setY(0.5), 0xff6b6b, 8);
      this.ui.toast('Попал!');
    } else if (result === 'defeated' || result === 'defeated_golden') {
      this._onSharkDefeated(result === 'defeated_golden');
    }
  }

  _onSharkDefeated(golden) {
    this.fx.burst(this.shark.group.position.clone().setY(0.5), golden ? 0xffd700 : 0xffd166, golden ? 24 : 16);
    this.ui.setAlert(false);
    this.audio.victory();
    this.meta.stats.sharkDefeats += 1;
    if (golden) this.meta.stats.goldenSharkDefeats += 1;
    const loot = golden
      ? { scrap: 5, metal: 2, plastic: 3, wood: 3 }
      : { scrap: 2, plastic: 1 };
    this._grant(loot, golden ? 'Золотая акула побеждена!' : 'Акула отогнана!');
    this._addXp(golden ? 40 : 20);
    this.shake = 0.35;
    this._refreshQuest();
  }

  _updateBuildGhost(x, y) {
    const p = this._screenToGround(x, y);
    if (!p) return;
    const g = this.raft.worldToGrid(p.x, p.z);
    this.raft.updateGhost(g.gx, g.gz);
  }

  _tryPlaceBuild(x, y) {
    if (this.inMenu || this.paused) return;
    const p = this._screenToGround(x, y);
    if (!p) return;
    const g = this.raft.worldToGrid(p.x, p.z);
    const result = this.raft.tryBuild(g.gx, g.gz, this.inventory);
    if (result.ok) {
      this.audio.build();
      this.ui.updateResources(this.inventory);
      this.fx.burst(new THREE.Vector3(g.gx * CELL, 0.5, g.gz * CELL), 0xffe066, 12);
      this._floatAtWorld(new THREE.Vector3(g.gx * CELL, 1, g.gz * CELL), 'Построено!', 'coin');
      this.shake = 0.1;
      this.meta.trackBuild(result.type);
      this._addXp(result.type === 'platform' ? 8 : 12);
      this._refreshQuest();
      this._save();
    } else if (result.reason === 'resources') {
      this.ui.toast('Не хватает ресурсов');
    } else {
      this.ui.toast('Нельзя построить здесь');
    }
  }

  _grant(loot, message) {
    for (const [k, v] of Object.entries(loot)) {
      this.inventory[k] = (this.inventory[k] || 0) + v;
      this.ui.updateResources(this.inventory, k);
    }
    if (message) this.ui.toast(message);
    this.audio.coin();
  }

  _collectResource(item) {
    const mul = this.meta.multipliers.loot || 1;
    let loot = {};
    if (item.type === 'wood' || item.type === 'rope' || item.type === 'seaweed') {
      loot = { wood: 1 * mul };
    } else if (item.type === 'plastic' || item.type === 'bottle') {
      loot = { plastic: 1 * mul };
    } else if (item.type === 'scrap') {
      loot = { scrap: 1 * mul };
    } else if (item.type === 'crate') {
      loot = {
        wood: (1 + Math.floor(Math.random() * 2)) * mul,
        plastic: (Math.random() < 0.7 ? 1 : 0) * mul,
        scrap: (Math.random() < 0.5 ? 1 : 0) * mul,
        metal: (Math.random() < 0.2 ? 1 : 0) * mul,
      };
    } else if (item.type === 'golden_crate') {
      loot = { wood: 6, plastic: 5, scrap: 4, metal: 2 };
      this.meta.stats.goldenCrates += 1;
      this.audio.victory();
    }
    const duringRush = this.meta.isGoldRush();
    for (const [k, v] of Object.entries(loot)) {
      const amount = Math.round(v);
      if (!amount) continue;
      this.inventory[k] = (this.inventory[k] || 0) + amount;
      this.ui.updateResources(this.inventory, k);
      this.meta.trackCollect(k, amount, duringRush);
    }
    this.audio.collect();
    this.fx.burst(item.mesh.position.clone(), item.type === 'golden_crate' ? 0xffd700 : 0x7dffb0, item.type === 'golden_crate' ? 18 : 8);
    const label = Object.entries(loot)
      .filter(([, v]) => v)
      .map(([, v]) => `+${Math.max(1, Math.round(v))}`)
      .join(' ');
    this._floatAtWorld(item.mesh.position.clone(), label || '+1', item.type === 'golden_crate' ? 'coin' : 'good');
    this._addXp(item.type === 'golden_crate' ? 25 : 4);
    this._refreshQuest();
  }

  _addXp(amount) {
    let xp = amount;
    if ([...this.raft.structures.values()].some((s) => s.type === 'research')) {
      xp = Math.round(xp * 1.25);
    }
    const result = this.meta.addXp(xp);
    this.ui.updateXp(this.meta.level, this.meta.xp, this.meta.xpToNext());
    if (result.leveled) {
      for (const r of result.rewards) {
        this._grant(r.reward, `Уровень ${r.level}!`);
        this.fx.burst(this.player.position.clone().setY(1.2), 0xffe066, 28);
        this.fx.burst(this.player.position.clone().setY(1.6), 0x7dffb0, 16);
      }
      this.audio.victory();
      this.ui.updateBuildUnlocks(this.meta.level);
      this.shake = 0.25;
      this._refreshQuest();
    }
  }

  _refreshQuest() {
    const justReady = this.meta.evaluateQuest({ raftTiles: this.raft.tileCount() });
    this.ui.updateQuest(this.meta.currentQuest(), this.meta.questReady);
    if (justReady) {
      this.audio.coin();
      this.ui.toast('Задание выполнено!');
    }
  }

  async _claimQuest(wantX2) {
    if (!this.meta.questReady || this._claimingQuest) return;
    this._claimingQuest = true;
    const claimGen = ++this._claimGen;
    this.ui.setQuestClaimEnabled(false);
    try {
      let x2 = false;
      if (wantX2) {
        x2 = await this._runRewardedAd('quest_x2');
        if (claimGen !== this._claimGen) return; // restarted / superseded
        if (!x2) this.ui.toast('Реклама недоступна — обычная награда');
      }
      if (claimGen !== this._claimGen || !this.meta.questReady) return;
      const claimed = this.meta.claimQuest();
      if (!claimed) return;
      const reward = { ...claimed.reward };
      if (x2) {
        for (const k of Object.keys(reward)) reward[k] *= 2;
      }
      this._grant(reward, x2 ? 'Награда x2!' : 'Награда за задание');
      this._addXp(claimed.xp * (x2 ? 2 : 1));
      this._refreshQuest();
      this._save();
    } finally {
      if (claimGen === this._claimGen) {
        this._claimingQuest = false;
        this.ui.setQuestClaimEnabled(true);
        this.ui.updateQuest(this.meta.currentQuest(), this.meta.questReady);
      }
    }
  }

  _resetQuestClaimLock() {
    this._claimGen = (this._claimGen || 0) + 1;
    this._claimingQuest = false;
    this.ui.setQuestClaimEnabled(true);
  }

  _handleWorldEvent(def) {
    if (!def) return;
    this.ui.showEventBanner(def);
    this.audio.sharkAlert();
    if (def.id === 'golden_crate') this.ocean.spawnGoldenCrate();
    if (def.id === 'golden_shark') {
      this.shark.setGolden(true);
      this.ui.setAlert(true, 'Золотая акула атакует!');
      this.meta.stats.sharkAttacksSeen += 1;
    }
    this.ocean.setSpawnModifiers({
      spawnRateMul: this.meta.multipliers.spawn,
      scrapBias: this.meta.multipliers.scrapBias,
      speedMul: this.meta.multipliers.spawn > 1 ? 1.25 : 1,
    });
  }

  _floatAtWorld(pos, text, kind) {
    pos.project(this.camera);
    const x = (pos.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-pos.y * 0.5 + 0.5) * window.innerHeight;
    this.ui.spawnFloatText(x, y, text, kind);
  }

  _completeOnboarding() {
    if (this.onboardingDone) return;
    this.onboardingDone = true;
    this.ui.hideOnboarding();
    this._save();
  }

  async _runRewardedAd(placement) {
    const wasPaused = this.paused;
    this.paused = true;
    PlatformSDK.gameplayStop();
    this.ui.setAdButtonsEnabled(false);
    const gain = this.audio.master;
    const ctx = this.audio.ctx;
    if (gain && ctx) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    let ok = false;
    try {
      ok = await PlatformSDK.showRewarded(placement);
    } finally {
      this.ui.setAdButtonsEnabled(true);
      if (gain && ctx && !this.audio.muted) {
        gain.gain.setTargetAtTime(0.35, ctx.currentTime, 0.05);
      }
      this.paused = wasPaused;
      if (!wasPaused) PlatformSDK.gameplayStart();
    }
    return ok;
  }

  async _rewardedMagnet() {
    const ok = await this._runRewardedAd('magnet');
    if (!ok) {
      this.ui.toast('Реклама недоступна');
      return;
    }
    this.ocean.activateMagnet(30);
    this.magnetUntil = this.playTime + 30;
    this.audio.victory();
    this.ui.toast('Магнит активен 30 сек!');
  }

  async _rewardedChest() {
    const ok = await this._runRewardedAd('free_chest');
    if (!ok) {
      this.ui.toast('Реклама недоступна');
      return;
    }
    const loot = { wood: 4, plastic: 3, scrap: 3, metal: 1 };
    this._grant(loot, 'Редкий сундук!');
    this.fx.burst(this.player.position.clone().setY(1), 0xffd166, 20);
    this.audio.victory();
  }

  _togglePause() {
    if (this.inMenu) return;
    if (this.ui.isModalOpen() && this.paused) {
      this.paused = false;
      this.ui.hideModal();
      PlatformSDK.gameplayStart();
      return;
    }
    this.paused = true;
    this._save();
    PlatformSDK.gameplayStop();
    this.ui.showModal({
      title: 'Пауза',
      body: `Уровень ${this.meta.level} · Плот ${this.raft.tileCount()} клеток. Прогресс сохранён.`,
      actions: [
        {
          label: 'Продолжить',
          className: 'btn-primary',
          onClick: () => {
            this.paused = false;
            this.ui.hideModal();
            PlatformSDK.gameplayStart();
          },
        },
        {
          label: 'В меню',
          className: 'btn-ghost',
          onClick: () => {
            this.ui.hideModal();
            this.paused = false;
            this.inMenu = true;
            this.ui.showStart();
            PlatformSDK.gameplayStop();
          },
        },
        {
          label: 'Заново',
          className: 'btn-ghost',
          onClick: () => {
            this.ui.hideModal();
            this.restart();
          },
        },
      ],
    });
  }

  _save() {
    PlatformSDK.save({
      inventory: this.inventory,
      raft: this.raft.serialize(),
      playTime: this.playTime,
      onboardingDone: this.onboardingDone,
      lastLogin: Date.now(),
      dailyClaim: this.dailyClaim || 0,
      meta: this.meta.serialize(),
      quality: this.quality,
    });
  }

  _load(preferred = null) {
    const data = preferred || PlatformSDK.load();
    if (!data) return null;
    if (data.inventory) this.inventory = { ...this.inventory, ...data.inventory };
    if (data.raft) this.raft.load(data.raft);
    if (data.playTime) this.playTime = data.playTime;
    this.onboardingDone = !!data.onboardingDone;
    this.dailyClaim = data.dailyClaim || 0;
    if (data.meta) this.meta.load(data.meta);
    if (data.quality) {
      this.quality = data.quality;
      this.ui.quality = data.quality;
      this.ui._syncQualityButtons();
      this._applyQuality(data.quality);
    }
    this.ui.updateResources(this.inventory);
    this.ui.updateXp(this.meta.level, this.meta.xp, this.meta.xpToNext());
    this.ui.updateBuildUnlocks(this.meta.level);
    this.ui.updateQuest(this.meta.currentQuest(), this.meta.questReady);
    // Align memory/local only — do not cloud-upload here (avoids racing later saves).
    PlatformSDK.hydrateLocal({
      ...data,
      inventory: this.inventory,
      raft: this.raft.serialize(),
      playTime: this.playTime,
      onboardingDone: this.onboardingDone,
      dailyClaim: this.dailyClaim,
      meta: this.meta.serialize(),
      quality: this.quality,
      lastLogin: data.lastLogin || Date.now(),
    });
    return data;
  }

  _offlineOrDaily(data) {
    // First launch: no bonus popup, just stamp login time.
    if (!data?.lastLogin) {
      this._save();
      return false;
    }

    const now = Date.now();
    const last = data.lastLogin;
    const awayMs = Math.max(0, now - last);
    const awayMin = awayMs / 60000;
    const dayKey = new Date().toDateString();
    const claimTs = this.dailyClaim || data.dailyClaim || 0;
    const claimedDay = claimTs ? new Date(claimTs).toDateString() : '';
    const canDaily = claimedDay !== dayKey;

    if (awayMin >= 5 || canDaily) {
      const offlineWood = Math.min(12, Math.floor(awayMin / 5));
      const offlinePlastic = Math.min(8, Math.floor(awayMin / 8));
      const base = {
        wood: Math.max(2, offlineWood) + (canDaily ? 3 : 0),
        plastic: Math.max(1, offlinePlastic) + (canDaily ? 2 : 0),
        scrap: canDaily ? 2 : Math.min(4, Math.floor(awayMin / 15)),
      };

      this.paused = true;
      PlatformSDK.gameplayStop();
      this.ui.showModal({
        title: canDaily ? 'Ежедневный бонус' : 'Оффлайн-доход',
        body: canDaily
          ? 'С возвращением! Забери ежедневный набор припасов.'
          : `Пока тебя не было (~${Math.floor(awayMin)} мин), плот собрал ресурсы.`,
        rewards: Object.entries(base)
          .filter(([, v]) => v > 0)
          .map(([type, amount]) => ({ type, amount })),
        actions: [
          {
            label: 'Забрать',
            className: 'btn-primary',
            onClick: () => {
              this._grant(base);
              this._markDaily(canDaily);
              this.paused = false;
              this.ui.hideModal();
              PlatformSDK.gameplayStart();
            },
          },
          {
            label: 'Забрать x2 (AD)',
            className: 'btn-ad',
            onClick: async () => {
              const ok = await this._runRewardedAd('daily_x2');
              if (!ok) {
                this.ui.toast('Реклама недоступна — обычная награда');
                this._grant(base);
              } else {
                const doubled = {};
                for (const [k, v] of Object.entries(base)) doubled[k] = v * 2;
                this._grant(doubled, 'Награда x2!');
                this.audio.victory();
              }
              this._markDaily(canDaily);
              this.paused = false;
              this.ui.hideModal();
              PlatformSDK.gameplayStart();
            },
          },
        ],
      });
      return true;
    }
    return false;
  }

  _markDaily(didDaily) {
    if (didDaily) this.dailyClaim = Date.now();
    this._save();
  }

  async start() {
    await PlatformSDK.init();
    const data = this._load(await PlatformSDK.loadAsync());

    // Daily/offline only after Play; keep banner ready once menu closes.
    this._pendingBonusData = data;

    this.running = true;
    this.clock.start();
    this._loop();
  }

  _delay(fn, ms) {
    const id = setTimeout(() => {
      this._timers.delete(id);
      fn();
    }, ms);
    this._timers.add(id);
    return id;
  }

  _getInput() {
    let x = 0;
    let z = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;

    const joy = this.ui.getMoveVector();
    x += joy.x;
    z += joy.y;

    // Camera-relative-ish: top-down follow uses world axes
    return { x, z };
  }

  _updateTurrets(dt) {
    if (this.shark.state !== 'attack') return;
    for (const t of this.raft.getTurrets()) {
      if (t.cooldown > 0) continue;
      const w = this.raft.gridToWorld(t.gx, t.gz);
      const pos = new THREE.Vector3(w.x, 0.5, w.z);
      if (pos.distanceTo(this.shark.group.position) > t.range) continue;
      t.cooldown = 1.4;
      const head = t.mesh.getObjectByName('turretHead');
      if (head) {
        const dir = this.shark.group.position.clone().sub(pos);
        head.rotation.y = Math.atan2(dir.x, dir.z);
      }
      this.audio.hit();
      const result = this.shark.tryHit(pos, t.range);
      this.fx.burst(this.shark.group.position.clone().setY(0.4), 0xffaa66, 6);
      if (result === 'defeated' || result === 'defeated_golden') {
        this._onSharkDefeated(result === 'defeated_golden');
      }
    }
  }

  _loop() {
    this._raf = requestAnimationFrame(() => this._loop());
    const dt = Math.min(0.05, this.clock.getDelta());
    if (!this.running) return;

    if (this.inMenu) {
      this.menuOrbit += dt * 0.25;
      this.raft.update(dt * 0.5);
      // Visual-only ocean tick: no magnet/collector/auto-pickup (Pause → menu safe).
      this.ocean.update(dt * 0.35, {
        playerPos: this.player.position,
        collectors: [],
        disableInteract: true,
      });
      this.fx.update(dt * 0.3);
      this._updateCamera(dt);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (!this.paused) {
      this.playTime += dt;
      this.saveTimer += dt;
      if (this.saveTimer > 8) {
        this.saveTimer = 0;
        this._save();
      }

      const input = this._getInput();
      if (input.x || input.z) this._completeOnboarding();
      this.player.update(dt, input, this.raft);
      this.raft.update(dt);

      this.ocean.setSpawnModifiers({
        spawnRateMul: this.meta.multipliers.spawn,
        scrapBias: this.meta.multipliers.scrapBias,
        speedMul: this.meta.multipliers.spawn > 1 ? 1.3 : 1,
      });

      const collected = this.ocean.update(dt, {
        playerPos: this.player.position,
        collectors: this.raft.getCollectors(),
      });
      for (const item of collected) this._collectResource(item);

      this.shark.update(
        dt,
        this.raft,
        (show) => {
          this.ui.setAlert(show, this.shark.isGolden ? 'Золотая акула атакует!' : 'Акула атакует плот!');
          if (show) {
            this.audio.sharkAlert();
            this.shake = 0.25;
            this.meta.stats.sharkAttacksSeen += 1;
            this._refreshQuest();
          }
        },
        () => {
          this.audio.hit();
          this.shake = Math.max(this.shake, 0.3);
          this.fx.burst(
            this.shark.group.position.clone().setY(0.6),
            0xff4d4f,
            10
          );
        }
      );

      this._updateTurrets(dt);

      const ev = this.meta.updateEvents(dt, {
        onEventEnd: () => {
          this.ocean.setSpawnModifiers({ spawnRateMul: 1, scrapBias: 0, speedMul: 1 });
        },
      });
      if (ev) this._handleWorldEvent(ev);

      this.fx.update(dt);

      if (Math.random() < dt * 0.4) this.audio.splash(0.5);

      if (this.playTime < 40 && Math.random() < dt * 0.5) {
        this.ocean.spawnResource(null, true);
      }
    } else {
      this.fx.update(dt * 0.2);
    }

    this._updateCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  _updateCamera(dt) {
    if (this.inMenu) {
      const r = 16;
      const cx = Math.cos(this.menuOrbit) * r;
      const cz = Math.sin(this.menuOrbit) * r;
      this.camera.position.lerp(new THREE.Vector3(cx, 10, cz), 1 - Math.pow(0.02, dt));
      this.camera.lookAt(0.8, 0.6, 0.8);
      return;
    }

    const target = new THREE.Vector3(
      this.player.position.x,
      0,
      this.player.position.z
    );
    const desired = new THREE.Vector3(target.x, 11.5, target.z + 13);
    this.camera.position.lerp(desired, 1 - Math.pow(0.001, dt));
    const look = target.clone();
    look.y = 0.5;

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      this.camera.position.x += (Math.random() - 0.5) * this.shake;
      this.camera.position.y += (Math.random() - 0.5) * this.shake * 0.6;
    }
    this.camera.lookAt(look);
  }

  restart() {
    this.disposeWorld(false);
    this.inventory = { wood: 2, plastic: 1, scrap: 0, metal: 0 };
    this.playTime = 0;
    this.shake = 0;
    this.paused = false;
    this.inMenu = false;
    this.onboardingDone = true;
    const keepDaily = this.dailyClaim;
    this.meta = new MetaProgress();
    this.dailyClaim = keepDaily;
    this._resetQuestClaimLock();

    this.ocean = new Ocean(this.scene, { cellSize: CELL });
    this.raft = new Raft(this.scene, { cellSize: CELL });
    this.player = new Player(this.scene);
    this.shark = new Shark(this.scene);
    this.fx = new FX(this.scene);

    this.ui.updateResources(this.inventory);
    this.ui.updateXp(1, 0, this.meta.xpToNext());
    this.ui.updateBuildUnlocks(1);
    this.ui.updateQuest(this.meta.currentQuest(), false);
    this.ui.setAlert(false);
    this.ui.setBuildMode(null);
    this.ui.hideStart();
    PlatformSDK.clearSave();
    this._save();
    PlatformSDK.gameplayStart();
    this.ui.toast('Новый плот!');
  }

  disposeWorld(full = true) {
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();

    this.ocean?.dispose();
    this.raft?.dispose();
    this.player?.dispose(this.scene);
    this.shark?.dispose(this.scene);
    this.fx?.dispose();

    if (full) {
      cancelAnimationFrame(this._raf);
      this.running = false;
      for (const { el, type, fn, opts } of this._bound) {
        el.removeEventListener(type, fn, opts);
      }
      this._bound.length = 0;
      this.ui.dispose();
      this.audio.dispose();
      this.renderer.dispose();
    }
  }
}

/* Bootstrap */
const game = new Game();
game.start().catch((err) => {
  console.error('Game failed to start', err);
});

export { Game };
