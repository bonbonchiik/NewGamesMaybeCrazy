import * as THREE from 'three';

export const ENEMY_TYPES = {
  zombie: {
    id: 'zombie', name: 'Зомби', hp: 40, speed: 3.2, damage: 8, radius: 0.55,
    score: 10, coins: [3, 6], xp: 8, color: 0x5a8f4a, scale: 1, accent: 0x3d6b32,
  },
  runner: {
    id: 'runner', name: 'Бегун', hp: 22, speed: 6.4, damage: 6, radius: 0.42,
    score: 15, coins: [4, 7], xp: 10, color: 0xc44b4b, scale: 0.85, accent: 0x8a2020,
  },
  tank: {
    id: 'tank', name: 'Танк', hp: 220, speed: 1.8, damage: 18, radius: 0.95,
    score: 40, coins: [10, 18], xp: 25, color: 0x4a5568, scale: 1.7, showHp: true, accent: 0x2d3340,
  },
  kamikaze: {
    id: 'kamikaze', name: 'Камикадзе', hp: 30, speed: 4.6, damage: 0, radius: 0.5,
    score: 25, coins: [6, 10], xp: 14, color: 0xe8a317, scale: 0.95,
    explodeOnContact: true, blastDamage: 35, blastRadius: 3.2, accent: 0xff5a2a,
  },
  spitter: {
    id: 'spitter', name: 'Плевун', hp: 55, speed: 2.6, damage: 10, radius: 0.6,
    score: 22, coins: [5, 9], xp: 14, color: 0x7cff6b, scale: 1.05, accent: 0x2f8f3a, ranged: true,
  },
  shield: {
    id: 'shield', name: 'Щитовик', hp: 120, speed: 2.4, damage: 12, radius: 0.7,
    score: 30, coins: [8, 14], xp: 18, color: 0x5c7cfa, scale: 1.15, showHp: true, accent: 0x364fc7, armored: 0.35,
  },
  bruiser: {
    id: 'bruiser', name: 'Громила', hp: 160, speed: 2.9, damage: 22, radius: 0.8,
    score: 35, coins: [9, 15], xp: 20, color: 0x9c6644, scale: 1.35, accent: 0x6b3f28, showHp: true,
  },
  ghost: {
    id: 'ghost', name: 'Призрак', hp: 45, speed: 4.2, damage: 14, radius: 0.5,
    score: 28, coins: [7, 12], xp: 16, color: 0xb197fc, scale: 1.0, accent: 0x7950f2, ethereal: true,
  },
  elite: {
    id: 'elite', name: 'Элитный рейдер', hp: 380, speed: 3.5, damage: 20, radius: 0.85,
    score: 120, coins: [35, 55], xp: 60, color: 0xffd43b, scale: 1.4, showHp: true,
    accent: 0xf59f00, rare: true,
  },
  boss: {
    id: 'boss', name: 'Босс-орда', hp: 900, speed: 1.6, damage: 28, radius: 1.3,
    score: 250, coins: [60, 100], xp: 120, color: 0xfa5252, scale: 2.2, showHp: true,
    accent: 0xc92a2a, rare: true,
  },
};

function addShadowDisc(g, r = 0.45) {
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(r, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.02;
  g.add(disc);
  return disc;
}

function makeEnemyMesh(type) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: type.color,
    roughness: 0.72,
    metalness: type.ethereal ? 0.35 : 0.08,
    transparent: !!type.ethereal,
    opacity: type.ethereal ? 0.72 : 1,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: type.accent || type.color,
    roughness: 0.6,
    emissive: type.rare ? type.color : 0x000000,
    emissiveIntensity: type.rare ? 0.35 : 0,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.45), bodyMat);
  body.position.y = 0.75;
  body.castShadow = true;

  // chest plate / straps
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.12), accentMat);
  plate.position.set(0, 0.85, 0.22);
  plate.castShadow = true;

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.4), bodyMat.clone());
  head.position.y = 1.35;
  head.castShadow = true;

  // eyes — bright read against dusk arena
  const eyeMat = new THREE.MeshBasicMaterial({ color: type.rare ? 0xffe066 : 0xff4a4a });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.07), eyeMat);
  const eyeR = eyeL.clone();
  eyeL.position.set(-0.11, 1.4, 0.22);
  eyeR.position.set(0.11, 1.4, 0.22);

  // arms
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), bodyMat.clone());
  const armR = armL.clone();
  armL.position.set(-0.48, 0.8, 0);
  armR.position.set(0.48, 0.8, 0);
  armL.castShadow = true;
  armR.castShadow = true;

  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), bodyMat.clone());
  const legR = legL.clone();
  legL.position.set(-0.18, 0.28, 0);
  legR.position.set(0.18, 0.28, 0);
  legL.castShadow = true;
  legR.castShadow = true;

  // type-specific props
  const extras = [];
  if (type.id === 'tank' || type.id === 'bruiser' || type.id === 'boss') {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.25, 0.5), accentMat.clone());
    shoulder.position.set(0, 1.1, 0);
    extras.push(shoulder);
  }
  if (type.id === 'shield') {
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.9, 0.7),
      new THREE.MeshStandardMaterial({ color: 0xa5b4fc, metalness: 0.5, roughness: 0.35 }),
    );
    shield.position.set(-0.55, 0.85, 0.15);
    extras.push(shield);
  }
  if (type.id === 'kamikaze') {
    const bomb = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xff5a2a, emissiveIntensity: 0.6 }),
    );
    bomb.position.set(0, 1.0, 0.35);
    extras.push(bomb);
  }
  if (type.id === 'spitter') {
    const sack = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x8ce99a, emissive: 0x37b24d, emissiveIntensity: 0.3 }),
    );
    sack.position.set(0, 0.7, -0.35);
    extras.push(sack);
  }
  if (type.id === 'elite' || type.id === 'boss') {
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.35, 5),
      new THREE.MeshStandardMaterial({ color: 0xffd700, emissive: 0xffa000, emissiveIntensity: 0.5 }),
    );
    crown.position.set(0, 1.7, 0);
    extras.push(crown);
  }

  const shadow = addShadowDisc(g, 0.4 * type.scale);
  g.add(body, plate, head, eyeL, eyeR, armL, armR, legL, legR, ...extras);
  g.scale.setScalar(type.scale);

  const mats = [bodyMat, head.material, armL.material, armR.material, legL.material, legR.material, accentMat];
  g.userData.parts = {
    body, head, legL, legR, armL, armR, plate, extras, shadow, mats,
  };
  return g;
}

function makeHpBar() {
  const group = new THREE.Group();
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.12),
    new THREE.MeshBasicMaterial({
      color: 0x111111, transparent: true, opacity: 0.7, depthTest: false, side: THREE.DoubleSide,
    }),
  );
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 0.08),
    new THREE.MeshBasicMaterial({
      color: 0xff3b4a, depthTest: false, side: THREE.DoubleSide,
    }),
  );
  fill.position.z = 0.01;
  group.add(bg, fill);
  group.userData.fill = fill;
  group.position.y = 2.4;
  return group;
}

const SPIT_GEO = new THREE.SphereGeometry(0.18, 6, 6);

export class EnemySystem {
  constructor(scene, arenaHalf = 22) {
    this.scene = scene;
    this.arenaHalf = arenaHalf;
    this.enemies = [];
    this.spits = [];
    this.wave = 0;
    this.toSpawn = [];
    this.spawnTimer = 0;
    this.active = false;
    this.camera = null;
  }

  reset() {
    this.clearAll();
    this.wave = 0;
    this.toSpawn = [];
    this.spawnTimer = 0;
    this.active = false;
  }

  clearSpits() {
    for (const s of this.spits) {
      this.scene.remove(s.mesh);
      s.mesh.material?.dispose?.();
    }
    this.spits.length = 0;
  }

  clearAll() {
    for (const e of this.enemies) this._disposeEnemy(e);
    this.enemies.length = 0;
    this.toSpawn = [];
    this.clearSpits();
  }

  _disposeEnemy(e) {
    this.scene.remove(e.mesh);
    e.mesh.traverse((obj) => {
      if (obj.geometry && !obj.geometry.userData?.shared) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  startWave(wave) {
    this.clearSpits();
    this.wave = wave;
    this.active = true;
    this.toSpawn = this._composeWave(wave);
    this.spawnTimer = 0.35;
  }

  _composeWave(wave) {
    const list = [];
    const base = 6 + wave * 3;
    for (let i = 0; i < base; i++) list.push('zombie');
    for (let i = 0; i < Math.floor(wave * 1.2); i++) list.push('runner');
    if (wave >= 2) for (let i = 0; i < Math.floor((wave - 1) / 2); i++) list.push('tank');
    if (wave >= 3) for (let i = 0; i < Math.floor(wave / 2); i++) list.push('kamikaze');
    if (wave >= 4) for (let i = 0; i < Math.floor(wave / 3); i++) list.push('spitter');
    if (wave >= 5) for (let i = 0; i < Math.floor(wave / 4); i++) list.push('shield');
    if (wave >= 6) for (let i = 0; i < Math.floor(wave / 4); i++) list.push('bruiser');
    if (wave >= 7) for (let i = 0; i < Math.floor(wave / 5); i++) list.push('ghost');
    if (wave > 0 && wave % 5 === 0) list.push('boss');
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  spawnRareElite() {
    return this._spawnOne('elite');
  }

  remaining() {
    return this.enemies.filter((e) => e.alive).length + this.toSpawn.length;
  }

  isWaveClear() {
    return this.active && this.toSpawn.length === 0 && this.enemies.every((e) => !e.alive);
  }

  _spawnOne(typeId) {
    const type = ENEMY_TYPES[typeId] || ENEMY_TYPES.zombie;
    const mesh = makeEnemyMesh(type);
    const edge = Math.floor(Math.random() * 4);
    const h = this.arenaHalf + 1.5;
    let x = 0;
    let z = 0;
    if (edge === 0) { x = (Math.random() - 0.5) * h * 2; z = -h; }
    else if (edge === 1) { x = (Math.random() - 0.5) * h * 2; z = h; }
    else if (edge === 2) { x = -h; z = (Math.random() - 0.5) * h * 2; }
    else { x = h; z = (Math.random() - 0.5) * h * 2; }
    mesh.position.set(x, 0, z);
    mesh.scale.multiplyScalar(0.01);
    this.scene.add(mesh);

    let hpBar = null;
    if (type.showHp) {
      hpBar = makeHpBar();
      mesh.add(hpBar);
    }

    const enemy = {
      type,
      mesh,
      hp: type.hp * (1 + this.wave * 0.12),
      maxHp: type.hp * (1 + this.wave * 0.12),
      alive: true,
      radius: type.radius * type.scale,
      flash: 0,
      knock: new THREE.Vector3(),
      runPhase: Math.random() * Math.PI * 2,
      popIn: 0.28,
      hpBar,
      slowMul: 1,
      slowTimer: 0,
      spitCool: 0.5 + Math.random(),
    };
    this.enemies.push(enemy);
    return enemy;
  }

  _spawnSpit(from, dir) {
    const mesh = new THREE.Mesh(
      SPIT_GEO,
      new THREE.MeshBasicMaterial({ color: 0x8ce99a, transparent: true, opacity: 0.9 }),
    );
    mesh.position.copy(from);
    mesh.position.y = 1.1;
    this.scene.add(mesh);
    this.spits.push({
      mesh,
      vel: dir.clone().normalize().multiplyScalar(11),
      life: 1.6,
      damage: 10,
    });
  }

  damage(enemy, amount, dir, fx, slow = 0) {
    if (!enemy.alive) return false;
    let dmg = amount;
    if (enemy.type.armored) dmg *= (1 - enemy.type.armored);
    enemy.hp -= dmg;
    enemy.flash = 0.12;
    if (slow > 0) {
      enemy.slowMul = Math.min(enemy.slowMul, 1 - slow);
      enemy.slowTimer = Math.max(enemy.slowTimer, 1.6);
    }
    if (dir) {
      enemy.knock.copy(dir).multiplyScalar(6 + dmg * 0.05);
      enemy.knock.y = 0;
    }
    const parts = enemy.mesh.userData.parts;
    if (parts?.mats) {
      for (const m of parts.mats) {
        m.emissive?.setHex?.(0xffffff);
        m.emissiveIntensity = 0.9;
      }
    }
    fx?.hitSparks?.(enemy.mesh.position);

    if (enemy.hpBar) {
      const ratio = Math.max(0, enemy.hp / enemy.maxHp);
      enemy.hpBar.userData.fill.scale.x = Math.max(0.01, ratio);
      enemy.hpBar.userData.fill.position.x = -0.58 * (1 - ratio);
    }

    if (enemy.hp <= 0) {
      enemy.alive = false;
      return true;
    }
    return false;
  }

  update(dt, playerPos, onContact, onDeath, onRangedHit) {
    if (this.toSpawn.length && this.active) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnOne(this.toSpawn.shift());
        this.spawnTimer = Math.max(0.16, 0.55 - this.wave * 0.03);
      }
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;

      if (e.popIn > 0) {
        e.popIn -= dt;
        const t = 1 - Math.max(0, e.popIn) / 0.28;
        const s = e.type.scale * (0.2 + 0.8 * Math.min(1, t * t));
        e.mesh.scale.setScalar(s);
      }

      if (e.flash > 0) {
        e.flash -= dt;
        if (e.flash <= 0) {
          const parts = e.mesh.userData.parts;
          if (parts?.mats) {
            for (const m of parts.mats) {
              m.emissive?.setHex?.(e.type.rare ? (e.type.color) : 0x000000);
              m.emissiveIntensity = e.type.rare ? 0.35 : 0;
            }
          }
        }
      }

      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowMul = 1;
      }

      const toPlayer = new THREE.Vector3().subVectors(playerPos, e.mesh.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      if (dist > 0.001) toPlayer.multiplyScalar(1 / dist);

      e.knock.multiplyScalar(Math.max(0, 1 - 8 * dt));
      // Spitters keep distance and shoot; others chase
      const ranged = !!e.type.ranged;
      let moveScale = 1;
      if (ranged) {
        e.spitCool -= dt;
        if (dist < 5.5) moveScale = -0.55;
        else if (dist > 11) moveScale = 1;
        else moveScale = 0.15;
        if (e.spitCool <= 0 && dist > 3.5 && dist < 14) {
          e.spitCool = 1.4 + Math.random() * 0.6;
          this._spawnSpit(e.mesh.position, toPlayer);
        }
      }

      const speed = e.type.speed * e.slowMul * moveScale;
      e.mesh.position.x += (toPlayer.x * speed + e.knock.x) * dt;
      e.mesh.position.z += (toPlayer.z * speed + e.knock.z) * dt;
      e.mesh.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);

      e.runPhase += dt * Math.abs(speed) * 4;
      const parts = e.mesh.userData.parts;
      if (parts) {
        const swing = Math.sin(e.runPhase) * 0.55;
        parts.legL.rotation.x = swing;
        parts.legR.rotation.x = -swing;
        if (parts.armL) parts.armL.rotation.x = -swing * 0.7;
        if (parts.armR) parts.armR.rotation.x = swing * 0.7;
        parts.body.position.y = 0.75 + Math.abs(Math.sin(e.runPhase)) * 0.05;
        if (e.type.ethereal) e.mesh.position.y = Math.sin(e.runPhase * 0.5) * 0.15;
        else e.mesh.position.y = 0;
      }

      // Billboard HP bar toward camera / cancel parent yaw
      if (e.hpBar) {
        if (this.camera) {
          const inv = e.mesh.quaternion.clone().invert();
          e.hpBar.quaternion.copy(inv.multiply(this.camera.quaternion));
        } else {
          e.hpBar.rotation.set(0, -e.mesh.rotation.y, 0);
        }
      }

      if (dist < e.radius + 0.55) {
        if (e.type.explodeOnContact) {
          e.alive = false;
          onContact?.(e, true);
          onDeath?.(e, true);
        } else if (!ranged) {
          onContact?.(e, false);
        }
      }
    }

    // spit projectiles
    for (let i = this.spits.length - 1; i >= 0; i--) {
      const s = this.spits[i];
      s.life -= dt;
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.position.y = Math.max(0.4, s.mesh.position.y - dt * 1.5);
      const dx = s.mesh.position.x - playerPos.x;
      const dz = s.mesh.position.z - playerPos.z;
      if (dx * dx + dz * dz < 0.55) {
        onRangedHit?.(s.damage);
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.spits.splice(i, 1);
        continue;
      }
      if (s.life <= 0) {
        this.scene.remove(s.mesh);
        s.mesh.material.dispose();
        this.spits.splice(i, 1);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) {
        if (e._deadAge == null) e._deadAge = 0;
        e._deadAge += dt;
        e.mesh.position.y -= dt * 2;
        e.mesh.scale.multiplyScalar(Math.max(0.01, 1 - dt * 4));
        if (e._deadAge > 0.35) {
          this._disposeEnemy(e);
          this.enemies.splice(i, 1);
        }
      }
    }
  }
}
