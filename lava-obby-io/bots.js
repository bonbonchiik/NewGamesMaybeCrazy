import * as THREE from 'three';
import { FINISH_Y } from './level.js';

const NICKS = [
  'PixelFox', 'LavaCat', 'NoobKing', 'ProPark', 'SkyDash',
  'CubeRush', 'NeonBee', 'JumpKid', 'ObbyAce', 'FirePad',
  'MintBot', 'ZigZag', 'TowerTom', 'QuickQ', 'BlueBean',
  'SlamSam', 'HopHero', 'ChillChad', 'YoloYeti', 'SparkSy',
  'RainRex', 'GlowGus', 'TipTop', 'FallFan', 'RushRay',
];

const BOT_COLORS = [
  0xff5d6c, 0x3db8ff, 0x2ee6a6, 0xffe27a, 0xc77dff,
  0xff9a3c, 0x7af0ff, 0xff7ad9, 0xa8ff60, 0xffffff,
];

function makeLabel(text, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = 'bold 28px Exo 2, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.65)';
  ctx.strokeText(text, 128, 32);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.4, 0.6, 1);
  sprite.position.y = 1.35;
  return { sprite, tex, mat };
}

/**
 * 20 cubic bots racing up the tower with imperfect parkour AI.
 */
export class BotCrowd {
  constructor(scene, level, count = 20) {
    this.scene = scene;
    this.level = level;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.bots = [];
    this.sharedGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
    this._tmp = new THREE.Vector3();

    const used = new Set();
    for (let i = 0; i < count; i += 1) {
      let nick = NICKS[i % NICKS.length];
      if (used.has(nick)) nick = `${nick}${i}`;
      used.add(nick);
      this.bots.push(this._createBot(i, nick));
    }
  }

  _createBot(index, nick) {
    const color = BOT_COLORS[index % BOT_COLORS.length];
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.45,
      metalness: 0.12,
    });
    const mesh = new THREE.Mesh(this.sharedGeo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const label = makeLabel(nick, '#f4f7fb');
    mesh.add(label.sprite);

    const angle = (index / 20) * Math.PI * 2;
    const spawn = this.level.getSpawnPoint().clone();
    spawn.x += Math.cos(angle) * 2.2;
    spawn.z += Math.sin(angle) * 2.2;
    spawn.y += Math.random() * 0.4;
    mesh.position.copy(spawn);
    mesh.scale.setScalar(0.01);
    this.group.add(mesh);

    return {
      id: index,
      nick,
      mesh,
      mat,
      label,
      vel: new THREE.Vector3(),
      alive: true,
      finished: false,
      onGround: false,
      jumpsLeft: 2,
      coyote: 0,
      targetPlatform: null,
      thinkTimer: Math.random() * 0.4,
      skill: 0.55 + Math.random() * 0.4,
      mistakeChance: 0.012 + Math.random() * 0.02,
      moveSpeed: 5.5 + Math.random() * 2.2,
      spawnT: 0,
      spawnDelay: 0.05 + index * 0.03,
      heightBest: 0,
    };
  }

  _pickTarget(bot) {
    const y = bot.mesh.position.y;
    let best = null;
    let bestScore = -Infinity;

    for (const p of this.level.platforms) {
      if (!p.active || !p.solid) continue;
      const top = p.mesh.position.y + (p.mesh.scale.y || p.h) * 0.5;
      if (top < y - 0.5 || top > y + 8.5) continue;

      const dx = p.mesh.position.x - bot.mesh.position.x;
      const dz = p.mesh.position.z - bot.mesh.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 14) continue;

      const heightGain = top - y;
      const score = heightGain * 3.2 - dist * 0.55 + Math.random() * bot.skill;
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }

    bot.targetPlatform = best;
  }

  update(dt, time) {
    const gravity = 28;

    for (const bot of this.bots) {
      bot.spawnT += dt;
      if (bot.spawnT < bot.spawnDelay) continue;
      if (bot.mesh.scale.x < 0.99) {
        const t = Math.min(1, (bot.spawnT - bot.spawnDelay) / 0.28);
        const e = 1 - (1 - t) ** 3;
        bot.mesh.scale.setScalar(THREE.MathUtils.lerp(0.01, 1, e));
      }

      if (!bot.alive || bot.finished) continue;

      if (this.level.isInLava(bot.mesh.position.y)) {
        bot.alive = false;
        bot.mesh.visible = false;
        continue;
      }

      bot.thinkTimer -= dt;
      if (bot.thinkTimer <= 0 || !bot.targetPlatform || !bot.targetPlatform.active) {
        this._pickTarget(bot);
        bot.thinkTimer = 0.35 + Math.random() * 0.45;
      }

      // Random mistakes — miss jumps / walk off
      if (Math.random() < bot.mistakeChance * dt * 60 && bot.onGround) {
        bot.vel.x += (Math.random() - 0.5) * 8;
        bot.vel.z += (Math.random() - 0.5) * 8;
        if (Math.random() > bot.skill) bot.targetPlatform = null;
      }

      const pos = bot.mesh.position;
      const prevY = pos.y;

      if (bot.targetPlatform) {
        const tx = bot.targetPlatform.mesh.position.x;
        const tz = bot.targetPlatform.mesh.position.z;
        const ty = bot.targetPlatform.mesh.position.y + (bot.targetPlatform.mesh.scale.y || bot.targetPlatform.h) * 0.5;
        this._tmp.set(tx - pos.x, 0, tz - pos.z);
        const dist = this._tmp.length();
        if (dist > 0.001) this._tmp.multiplyScalar(1 / dist);

        bot.vel.x = THREE.MathUtils.lerp(bot.vel.x, this._tmp.x * bot.moveSpeed, 1 - Math.exp(-8 * dt));
        bot.vel.z = THREE.MathUtils.lerp(bot.vel.z, this._tmp.z * bot.moveSpeed, 1 - Math.exp(-8 * dt));

        const needJump = ty > pos.y + 0.6 || (dist > 2.2 && ty >= pos.y - 0.2);
        if (needJump && (bot.onGround || bot.coyote > 0 || bot.jumpsLeft > 0)) {
          if (bot.onGround || bot.coyote > 0) {
            bot.vel.y = 10.5 + Math.random() * 1.5;
            bot.onGround = false;
            bot.coyote = 0;
            bot.jumpsLeft = 1;
          } else if (bot.jumpsLeft > 0 && Math.random() < bot.skill) {
            bot.vel.y = 9.2;
            bot.jumpsLeft = 0;
          }
        }
      } else {
        bot.vel.x *= Math.exp(-3 * dt);
        bot.vel.z *= Math.exp(-3 * dt);
      }

      bot.vel.y -= gravity * dt;
      pos.x += bot.vel.x * dt;
      pos.y += bot.vel.y * dt;
      pos.z += bot.vel.z * dt;

      const half = 0.425;
      const feetY = pos.y - half;
      const support = this.level.querySupport(
        { x: pos.x, y: feetY, z: pos.z },
        0.4,
        prevY - half,
        bot.vel.y,
      );
      if (support) {
        pos.y = support.y + half;
        if (support.bounce > 0) {
          bot.vel.y = support.bounce * (0.75 + bot.skill * 0.2);
          bot.jumpsLeft = 2;
          bot.onGround = false;
        } else {
          bot.vel.y = Math.max(0, bot.vel.y);
          bot.onGround = true;
          bot.jumpsLeft = 2;
          bot.coyote = 0.15;
          this.level.markStepped(support.platform, time);
        }
        if (support.tangential) {
          bot.vel.x += support.tangential.x * dt;
          bot.vel.z += support.tangential.z * dt;
        }
      } else {
        bot.onGround = false;
        bot.coyote = Math.max(0, bot.coyote - dt);
      }

      if (pos.y >= FINISH_Y) {
        bot.finished = true;
        bot.alive = true;
        bot.vel.set(0, 0, 0);
        pos.y = FINISH_Y + 0.5;
      }

      bot.heightBest = Math.max(bot.heightBest, pos.y);
      if (bot.vel.lengthSq() > 0.05) {
        bot.mesh.rotation.y = Math.atan2(bot.vel.x, bot.vel.z);
      }
    }
  }

  getAliveHeights() {
    return this.bots
      .filter((b) => b.alive || b.finished)
      .map((b) => ({ nick: b.nick, y: b.finished ? 150 : b.mesh.position.y, finished: b.finished }));
  }

  dispose() {
    for (const bot of this.bots) {
      bot.label.tex.dispose();
      bot.label.mat.dispose();
      bot.mat.dispose();
    }
    this.sharedGeo.dispose();
    this.scene.remove(this.group);
    this.bots.length = 0;
  }
}
