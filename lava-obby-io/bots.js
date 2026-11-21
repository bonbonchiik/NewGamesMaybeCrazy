import * as THREE from 'three';
import { FINISH_Y } from './level.js';
import { createCharacterMesh, animateCharacter } from './models.js';

const NICKS = [
  'PixelFox', 'LavaCat', 'NoobKing', 'ProPark', 'SkyDash',
  'CubeRush', 'NeonBee', 'JumpKid', 'ObbyAce', 'FirePad',
  'MintBot', 'ZigZag', 'TowerTom', 'QuickQ', 'BlueBean',
  'SlamSam', 'HopHero', 'ChillChad', 'YoloYeti', 'SparkSy',
  'RainRex', 'GlowGus', 'TipTop', 'FallFan', 'RushRay',
];

const BOT_COLORS = [
  '#ff5d6c', '#3db8ff', '#2ee6a6', '#ffe27a', '#c77dff',
  '#ff9a3c', '#7af0ff', '#ff7ad9', '#a8ff60', '#ffffff',
];

function makeLabel(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 256, 64);
  ctx.font = 'bold 26px Exo 2, Arial, sans-serif';
  const measured = Math.ceil(ctx.measureText(text).width);
  const bw = Math.min(236, measured + 36);
  const bx = (256 - bw) / 2;
  const by = 14;
  const bh = 36;
  const r = 12;
  ctx.fillStyle = 'rgba(6, 12, 20, 0.72)';
  ctx.beginPath();
  ctx.moveTo(bx + r, by);
  ctx.arcTo(bx + bw, by, bx + bw, by + bh, r);
  ctx.arcTo(bx + bw, by + bh, bx, by + bh, r);
  ctx.arcTo(bx, by + bh, bx, by, r);
  ctx.arcTo(bx, by, bx + bw, by, r);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f4f7fb';
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    opacity: 0.92,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.85, 0.46, 1);
  sprite.position.y = 1.72;
  sprite.renderOrder = 2;
  return { sprite, tex, mat };
}

export class BotCrowd {
  constructor(scene, level, count = 20) {
    this.scene = scene;
    this.level = level;
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.bots = [];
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
    const mesh = createCharacterMesh(color, { detailed: true });
    const label = makeLabel(nick);
    mesh.add(label.sprite);

    const angle = (index / 20) * Math.PI * 2 + index * 0.11;
    const spawn = this.level.getSpawnPoint().clone();
    const ring = 3.2 + (index % 4) * 0.7;
    spawn.x += Math.cos(angle) * ring;
    spawn.z += Math.sin(angle) * ring;
    spawn.y += (index % 5) * 0.05;
    mesh.position.copy(spawn);
    mesh.scale.setScalar(0.01);
    this.group.add(mesh);

    return {
      id: index,
      nick,
      mesh,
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
      if (!p.active || !p.solidFlag) continue;
      const top = p.mesh.position.y + p.h * 0.5;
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

  update(dt, time, playerPos = null) {
    const gravity = 28;

    for (const bot of this.bots) {
      bot.spawnT += dt;
      if (bot.spawnT < bot.spawnDelay) continue;
      if (bot.mesh.scale.x < 0.99) {
        const t = Math.min(1, (bot.spawnT - bot.spawnDelay) / 0.28);
        const e = 1 - (1 - t) ** 3;
        bot.mesh.scale.setScalar(THREE.MathUtils.lerp(0.01, 1, e));
      }

      if (bot.label?.sprite) {
        bot._labelDist = Infinity;
        if (playerPos && bot.alive) {
          const dx = bot.mesh.position.x - playerPos.x;
          const dy = bot.mesh.position.y - playerPos.y;
          const dz = bot.mesh.position.z - playerPos.z;
          bot._labelDist = Math.hypot(dx, dy, dz);
        }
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

      if (Math.random() < bot.mistakeChance * dt * 60 && bot.onGround) {
        bot.vel.x += (Math.random() - 0.5) * 8;
        bot.vel.z += (Math.random() - 0.5) * 8;
        if (Math.random() > bot.skill) bot.targetPlatform = null;
      }

      const pos = bot.mesh.position;
      const prevY = pos.y;
      let moving = false;

      if (bot.targetPlatform) {
        const tx = bot.targetPlatform.mesh.position.x;
        const tz = bot.targetPlatform.mesh.position.z;
        const ty = bot.targetPlatform.mesh.position.y + bot.targetPlatform.h * 0.5;
        this._tmp.set(tx - pos.x, 0, tz - pos.z);
        const dist = this._tmp.length();
        if (dist > 0.001) this._tmp.multiplyScalar(1 / dist);
        moving = dist > 0.2;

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
      animateCharacter(bot.mesh, time + bot.id, moving || !bot.onGround, 1);
    }

    // Only the nearest few labels — avoids nametag soup on the spawn pad
    const labeled = this.bots
      .filter((b) => b.alive && b.label?.sprite && b._labelDist < 9)
      .sort((a, b) => a._labelDist - b._labelDist);
    const show = new Set(labeled.slice(0, 5));
    for (const bot of this.bots) {
      if (!bot.label?.sprite) continue;
      const on = show.has(bot);
      bot.label.sprite.visible = on;
      if (on) {
        bot.label.mat.opacity = bot._labelDist < 4 ? 0.95 : 0.7;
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
    }
    this.scene.remove(this.group);
    this.bots.length = 0;
  }
}
