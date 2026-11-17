import * as THREE from 'three';

export const ENEMY_TYPES = {
  zombie: {
    id: 'zombie',
    name: 'Зомби',
    hp: 40,
    speed: 3.2,
    damage: 8,
    radius: 0.55,
    score: 10,
    coins: [3, 6],
    xp: 8,
    color: 0x5a8f4a,
    scale: 1,
  },
  runner: {
    id: 'runner',
    name: 'Бегун',
    hp: 22,
    speed: 6.4,
    damage: 6,
    radius: 0.42,
    score: 15,
    coins: [4, 7],
    xp: 10,
    color: 0xc44b4b,
    scale: 0.85,
  },
  tank: {
    id: 'tank',
    name: 'Танк',
    hp: 220,
    speed: 1.8,
    damage: 18,
    radius: 0.95,
    score: 40,
    coins: [10, 18],
    xp: 25,
    color: 0x4a5568,
    scale: 1.7,
    showHp: true,
  },
  kamikaze: {
    id: 'kamikaze',
    name: 'Камикадзе',
    hp: 30,
    speed: 4.6,
    damage: 0,
    radius: 0.5,
    score: 25,
    coins: [6, 10],
    xp: 14,
    color: 0xe8a317,
    scale: 0.95,
    explodeOnContact: true,
    blastDamage: 35,
    blastRadius: 3.2,
  },
};

function makeEnemyMesh(type) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: type.color,
    roughness: 0.75,
    metalness: 0.05,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.45), bodyMat);
  body.position.y = 0.75;
  body.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.4, 0.4), bodyMat.clone());
  head.position.y = 1.35;
  head.castShadow = true;
  const legL = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.55, 0.22), bodyMat.clone());
  const legR = legL.clone();
  legL.position.set(-0.18, 0.28, 0);
  legR.position.set(0.18, 0.28, 0);
  legL.castShadow = true;
  legR.castShadow = true;
  g.add(body, head, legL, legR);
  g.scale.setScalar(type.scale);
  g.userData.parts = { body, head, legL, legR, mats: [bodyMat, head.material, legL.material, legR.material] };
  return g;
}

function makeHpBar() {
  const group = new THREE.Group();
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.12),
    new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7, depthTest: false }),
  );
  const fill = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 0.08),
    new THREE.MeshBasicMaterial({ color: 0xff3b4a, depthTest: false }),
  );
  fill.position.z = 0.01;
  group.add(bg, fill);
  group.userData.fill = fill;
  group.position.y = 2.4;
  return group;
}

export class EnemySystem {
  constructor(scene, arenaHalf = 22) {
    this.scene = scene;
    this.arenaHalf = arenaHalf;
    this.enemies = [];
    this.wave = 0;
    this.toSpawn = [];
    this.spawnTimer = 0;
    this.active = false;
  }

  reset() {
    this.clearAll();
    this.wave = 0;
    this.toSpawn = [];
    this.spawnTimer = 0;
    this.active = false;
  }

  clearAll() {
    for (const e of this.enemies) this._disposeEnemy(e);
    this.enemies.length = 0;
    this.toSpawn = [];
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
    this.wave = wave;
    this.active = true;
    this.toSpawn = this._composeWave(wave);
    this.spawnTimer = 0.4;
  }

  _composeWave(wave) {
    const list = [];
    const base = 6 + wave * 3;
    for (let i = 0; i < base; i++) list.push('zombie');
    const runners = Math.floor(wave * 1.2);
    for (let i = 0; i < runners; i++) list.push('runner');
    if (wave >= 2) {
      const tanks = Math.floor((wave - 1) / 2);
      for (let i = 0; i < tanks; i++) list.push('tank');
    }
    if (wave >= 3) {
      const kami = Math.floor(wave / 2);
      for (let i = 0; i < kami; i++) list.push('kamikaze');
    }
    // shuffle
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  remaining() {
    return this.enemies.filter((e) => e.alive).length + this.toSpawn.length;
  }

  isWaveClear() {
    return this.active && this.toSpawn.length === 0 && this.enemies.every((e) => !e.alive);
  }

  _spawnOne(typeId) {
    const type = ENEMY_TYPES[typeId];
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
    };
    this.enemies.push(enemy);
    return enemy;
  }

  damage(enemy, amount, dir, fx) {
    if (!enemy.alive) return false;
    enemy.hp -= amount;
    enemy.flash = 0.12;
    if (dir) {
      enemy.knock.copy(dir).multiplyScalar(6 + amount * 0.05);
      enemy.knock.y = 0;
    }
    // white flash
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

  update(dt, playerPos, onContact, onDeath) {
    if (this.toSpawn.length && this.active) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this._spawnOne(this.toSpawn.shift());
        this.spawnTimer = Math.max(0.18, 0.55 - this.wave * 0.03);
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
              m.emissive?.setHex?.(0x000000);
              m.emissiveIntensity = 0;
            }
          }
        }
      }

      // AI chase
      const toPlayer = new THREE.Vector3().subVectors(playerPos, e.mesh.position);
      toPlayer.y = 0;
      const dist = toPlayer.length();
      if (dist > 0.001) toPlayer.multiplyScalar(1 / dist);

      e.knock.multiplyScalar(Math.max(0, 1 - 8 * dt));
      const speed = e.type.speed;
      e.mesh.position.x += (toPlayer.x * speed + e.knock.x) * dt;
      e.mesh.position.z += (toPlayer.z * speed + e.knock.z) * dt;

      // face player
      e.mesh.rotation.y = Math.atan2(toPlayer.x, toPlayer.z);

      // run anim
      e.runPhase += dt * speed * 4;
      const parts = e.mesh.userData.parts;
      if (parts) {
        const swing = Math.sin(e.runPhase) * 0.55;
        parts.legL.rotation.x = swing;
        parts.legR.rotation.x = -swing;
        parts.body.position.y = 0.75 + Math.abs(Math.sin(e.runPhase)) * 0.05;
      }

      if (e.hpBar) {
        e.hpBar.quaternion.copy(e.mesh.parent?.quaternion || new THREE.Quaternion());
        e.hpBar.lookAt(e.mesh.position.x, e.mesh.position.y + 10, e.mesh.position.z - 10);
      }

      // contact
      if (dist < e.radius + 0.55) {
        if (e.type.explodeOnContact) {
          e.alive = false;
          onContact?.(e, true);
          onDeath?.(e, true);
        } else {
          onContact?.(e, false);
        }
      }
    }

    // cleanup dead (after brief delay handled by caller via onDeath)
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
