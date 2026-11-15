(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  const SAVE_KEY = "swamp_king_v1";
  const MAP = { w: 2200, h: 2200 };
  const RUN_TARGET = 180; // seconds until boss window opens strongly
  const BOSS_AT = 150;

  const $ = (id) => document.getElementById(id);
  const screens = {
    title: $("screen-title"),
    howto: $("screen-howto"),
    base: $("screen-base"),
    levelup: $("screen-levelup"),
    pause: $("screen-pause"),
    result: $("screen-result"),
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const len = (x, y) => Math.hypot(x, y);
  const norm = (x, y) => {
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
  };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const angle = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const shuffle = (arr) => {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const formatTime = (t) => {
    const s = Math.floor(t);
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${r.toString().padStart(2, "0")}`;
  };

  // ---------- Meta / Save ----------
  const defaultSave = () => ({
    slime: 0,
    bestTime: 0,
    bossKills: 0,
    runs: 0,
    buildings: { hut: 0, farm: 0, totem: 0 },
    unlockedAbilities: ["spit", "mine", "trail", "flies"],
  });

  let save = loadSave();
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return defaultSave();
      return { ...defaultSave(), ...JSON.parse(raw) };
    } catch {
      return defaultSave();
    }
  }
  function persist() {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  }

  const BUILDINGS = {
    hut: {
      name: "Хижина шамана",
      icon: "🛖",
      costs: [25, 60, 120],
      desc: (lvl) =>
        [
          "Построить: откроет Липкий язык и Грязевую броню.",
          "Ур.1: язык и броня доступны. Далее — чаще редкие способности.",
          "Ур.2: чаще редкие способности. Далее — старт ближе к 2 уровню.",
          "Ур.3: старт ближе ко 2 уровню. Максимум.",
        ][Math.min(lvl, 3)],
      apply(lvl) {
        if (lvl >= 1) {
          if (!save.unlockedAbilities.includes("tongue")) save.unlockedAbilities.push("tongue");
          if (!save.unlockedAbilities.includes("armor")) save.unlockedAbilities.push("armor");
        }
      },
    },
    farm: {
      name: "Грибная ферма",
      icon: "🍄",
      costs: [20, 50, 100],
      desc: (lvl) =>
        [
          "Построить: +8 слизи после каждого забега.",
          "Ур.1: +8 слизи после забега. Далее — +18 и +10% сбора.",
          "Ур.2: +18 слизи и +10% сбора. Далее — +30 и радиус +20%.",
          "Ур.3: +30 слизи и радиус сбора +20%. Максимум.",
        ][Math.min(lvl, 3)],
      apply() {},
    },
    totem: {
      name: "Тотем болота",
      icon: "🗿",
      costs: [30, 70, 140],
      desc: (lvl) =>
        [
          "Построить: +15% к макс. HP.",
          "Ур.1: +15% HP. Далее — +12% к урону слизи.",
          "Ур.2: +урону слизи. Далее — Жадная слизь и чаще яйцо.",
          "Ур.3: Жадная слизь и выше шанс яйца. Максимум.",
        ][Math.min(lvl, 3)],
      apply(lvl) {
        if (lvl >= 3 && !save.unlockedAbilities.includes("greed")) {
          save.unlockedAbilities.push("greed");
        }
      },
    },
  };

  // ---------- Abilities ----------
  const ABILITIES = {
    spit: {
      id: "spit",
      name: "Плевок слизи",
      icon: "💧",
      max: 5,
      desc: (lvl) => `Автоатака. Урон и скорость растут. Ур. ${lvl}`,
      always: true,
    },
    mine: {
      id: "mine",
      name: "Грибная мина",
      icon: "💣",
      max: 5,
      desc: (lvl) => `Оставляет взрывной гриб. Больше мин и урона. Ур. ${lvl}`,
    },
    trail: {
      id: "trail",
      name: "Ядовитый след",
      icon: "☠️",
      max: 5,
      desc: (lvl) => `Лужи яда за тобой. Дольше и сильнее. Ур. ${lvl}`,
    },
    tongue: {
      id: "tongue",
      name: "Липкий язык",
      icon: "👅",
      max: 5,
      desc: (lvl) => `Притягивает врага и бьёт. Чаще и дальше. Ур. ${lvl}`,
    },
    armor: {
      id: "armor",
      name: "Грязевая броня",
      icon: "🛡️",
      max: 5,
      desc: (lvl) => `Меньше входящего урона. Ур. ${lvl}`,
    },
    flies: {
      id: "flies",
      name: "Болотные мухи",
      icon: "🪰",
      max: 5,
      desc: (lvl) => `Мухи кружат и жалят. Больше мух. Ур. ${lvl}`,
    },
    greed: {
      id: "greed",
      name: "Жадная слизь",
      icon: "🧲",
      max: 5,
      desc: (lvl) => `Радиус сбора слизи растёт. Ур. ${lvl}`,
    },
    size: {
      id: "size",
      name: "Разбухание",
      icon: "🟢",
      max: 4,
      desc: (lvl) => `Ты больше, HP и ударная сила выше. Ур. ${lvl}`,
    },
    speed: {
      id: "speed",
      name: "Топкие лапы",
      icon: "👟",
      max: 4,
      desc: (lvl) => `Скорость движения. Ур. ${lvl}`,
    },
  };

  // ---------- Input ----------
  const keys = Object.create(null);
  const moveInput = { x: 0, y: 0 };
  let joyActive = false;
  let joyId = null;
  const joy = { x: 0, y: 0 };

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "Escape" && state.mode === "run") togglePause();
    if (e.code === "KeyP" && state.mode === "run") togglePause();
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  const joyZone = $("joystick-zone");
  const joyKnob = $("joystick-knob");
  const joyBase = $("joystick-base");

  function setJoy(dx, dy) {
    const max = 34;
    const l = Math.hypot(dx, dy);
    const s = l > max ? max / l : 1;
    joy.x = (dx * s) / max;
    joy.y = (dy * s) / max;
    joyKnob.style.transform = `translate(${dx * s}px, ${dy * s}px)`;
  }
  function resetJoy() {
    joy.x = 0;
    joy.y = 0;
    joyActive = false;
    joyId = null;
    joyKnob.style.transform = "translate(0,0)";
  }

  function joyPos(e) {
    const r = joyBase.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return { x: e.clientX - cx, y: e.clientY - cy };
  }

  joyZone.addEventListener("pointerdown", (e) => {
    if (!isTouchUi()) return;
    joyActive = true;
    joyId = e.pointerId;
    joyZone.setPointerCapture(e.pointerId);
    const p = joyPos(e);
    setJoy(p.x, p.y);
  });
  joyZone.addEventListener("pointermove", (e) => {
    if (!joyActive || e.pointerId !== joyId) return;
    const p = joyPos(e);
    setJoy(p.x, p.y);
  });
  const endJoy = (e) => {
    if (e.pointerId === joyId) resetJoy();
  };
  joyZone.addEventListener("pointerup", endJoy);
  joyZone.addEventListener("pointercancel", endJoy);

  function isTouchUi() {
    return matchMedia("(hover: none), (pointer: coarse)").matches || window.innerWidth <= 720;
  }

  function readMove() {
    let x = 0;
    let y = 0;
    if (keys.KeyW || keys.ArrowUp) y -= 1;
    if (keys.KeyS || keys.ArrowDown) y += 1;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (joyActive || Math.abs(joy.x) + Math.abs(joy.y) > 0.05) {
      x += joy.x;
      y += joy.y;
    }
    const n = norm(x, y);
    moveInput.x = x === 0 && y === 0 ? 0 : n.x;
    moveInput.y = x === 0 && y === 0 ? 0 : n.y;
  }

  // ---------- Game state ----------
  const state = {
    mode: "title", // title | base | run | levelup | pause | result
    time: 0,
    dt: 0,
    camera: { x: 0, y: 0 },
    player: null,
    enemies: [],
    bullets: [],
    enemyShots: [],
    pickups: [],
    mines: [],
    puddles: [],
    particles: [],
    obstacles: [],
    floats: [],
    egg: null,
    pet: null,
    boss: null,
    spawnAcc: 0,
    chestAcc: 0,
    eventAcc: 0,
    killed: 0,
    slimeRun: 0,
    slimeBanked: 0,
    levelChoices: [],
    levelQueue: 0,
    result: null,
    toastT: 0,
    toastMsg: "",
    bossSpawned: false,
    won: false,
  };

  function showScreen(name) {
    Object.entries(screens).forEach(([k, el]) => {
      el.classList.toggle("hidden", k !== name);
    });
    const inRun = name === "run" || name === "levelup" || name === "pause";
    $("hud").classList.toggle("hidden", !inRun && name !== "levelup" && name !== "pause");
    if (name === "run") $("hud").classList.remove("hidden");
    if (name === "levelup" || name === "pause") $("hud").classList.remove("hidden");
    joyZone.classList.toggle("hidden", name !== "run" || !isTouchUi());
    if (name !== "run") resetJoy();
  }

  function toast(msg, t = 2.2) {
    state.toastMsg = msg;
    state.toastT = t;
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  // ---------- World helpers ----------
  function makePlayer() {
    const hpBonus = 1 + save.buildings.totem * 0.15;
    const p = {
      x: MAP.w / 2,
      y: MAP.h / 2,
      r: 16,
      hp: 100 * hpBonus,
      maxHp: 100 * hpBonus,
      speed: 165,
      level: 1,
      xp: 0,
      xpNext: 8,
      inv: 0,
      facing: 0,
      abilities: { spit: 1 },
      spitCd: 0,
      mineCd: 0,
      tongueCd: 0,
      trailAcc: 0,
      flyAngle: 0,
      hitFlash: 0,
    };
    if (save.buildings.hut >= 3) {
      // start with bonus XP toward level 2
      p.xp = p.xpNext - 1;
    }
    return p;
  }

  function abilityLvl(id) {
    return state.player?.abilities[id] || 0;
  }

  function playerStats() {
    const p = state.player;
    const spit = abilityLvl("spit");
    const armor = abilityLvl("armor");
    const size = abilityLvl("size");
    const speed = abilityLvl("speed");
    const greed = abilityLvl("greed");
    const trail = abilityLvl("trail");
    const flies = abilityLvl("flies");
    const dmgMul = 1 + save.buildings.totem * 0.12 + size * 0.12;
    const farmGreed = save.buildings.farm >= 2 ? 0.1 : 0;
    const farmRad = save.buildings.farm >= 3 ? 0.2 : 0;
    return {
      spitDmg: (8 + spit * 4) * dmgMul,
      spitRate: Math.max(0.18, 0.55 - spit * 0.06),
      spitRange: 220 + spit * 25 + size * 15,
      spitSpeed: 320 + spit * 20,
      moveSpeed: p.speed * (1 + speed * 0.1) * (1 + size * 0.03),
      radius: 16 + size * 3,
      damageTaken: Math.max(0.35, 1 - armor * 0.12),
      pickup: 70 * (1 + greed * 0.28 + farmRad) * (1 + farmGreed),
      trailDmg: (6 + trail * 3) * dmgMul,
      trailSlow: 0.45 + trail * 0.05,
      mineDmg: (28 + abilityLvl("mine") * 12) * dmgMul,
      mineR: 55 + abilityLvl("mine") * 8,
      tongueDmg: (14 + abilityLvl("tongue") * 8) * dmgMul,
      tongueRange: 140 + abilityLvl("tongue") * 25,
      flyCount: Math.min(8, 2 + flies),
      flyDmg: (4 + flies * 2.5) * dmgMul,
      flyOrbit: 42 + flies * 8 + size * 4,
    };
  }

  function spawnObstacles() {
    const list = [];
    for (let i = 0; i < 48; i++) {
      const x = rand(120, MAP.w - 120);
      const y = rand(120, MAP.h - 120);
      if (Math.hypot(x - MAP.w / 2, y - MAP.h / 2) < 180) continue;
      list.push({
        x,
        y,
        r: rand(22, 40),
        kind: Math.random() < 0.55 ? "stump" : "rock",
      });
    }
    return list;
  }

  function solidAt(x, y, r, skipEgg = false) {
    for (const o of state.obstacles) {
      if (Math.hypot(o.x - x, o.y - y) < o.r + r) return true;
    }
    if (!skipEgg && state.egg && state.egg.alive) {
      if (Math.hypot(state.egg.x - x, state.egg.y - y) < state.egg.r + r) return true;
    }
    return false;
  }

  function resolveSolid(ent, r) {
    for (const o of state.obstacles) {
      const d = Math.hypot(ent.x - o.x, ent.y - o.y);
      const min = o.r + r;
      if (d < min && d > 0.001) {
        const n = norm(ent.x - o.x, ent.y - o.y);
        ent.x = o.x + n.x * min;
        ent.y = o.y + n.y * min;
      }
    }
    ent.x = clamp(ent.x, r, MAP.w - r);
    ent.y = clamp(ent.y, r, MAP.h - r);
  }

  // ---------- Enemies ----------
  const ENEMY = {
    grub: {
      name: "Червь",
      hp: 18,
      speed: 70,
      dmg: 8,
      r: 12,
      xp: 2,
      slime: 1,
      color: "#6bb86a",
    },
    dog: {
      name: "Пёс",
      hp: 22,
      speed: 145,
      dmg: 10,
      r: 13,
      xp: 3,
      slime: 1,
      color: "#c4a06a",
    },
    hunter: {
      name: "Охотник",
      hp: 70,
      speed: 55,
      dmg: 16,
      r: 16,
      xp: 6,
      slime: 3,
      color: "#8a5a3a",
    },
    shooter: {
      name: "Стрелок",
      hp: 35,
      speed: 60,
      dmg: 8,
      r: 14,
      xp: 5,
      slime: 2,
      color: "#5a6a8a",
      ranged: true,
      range: 260,
      shootCd: 1.6,
    },
    toxic: {
      name: "Токсик",
      hp: 40,
      speed: 75,
      dmg: 12,
      r: 14,
      xp: 5,
      slime: 2,
      color: "#c6d14a",
      deathPuddle: true,
    },
  };

  function spawnEnemy(type, x, y) {
    const def = ENEMY[type];
    const e = {
      type,
      x,
      y,
      r: def.r,
      hp: def.hp * (1 + state.time / 220),
      maxHp: def.hp * (1 + state.time / 220),
      speed: def.speed,
      dmg: def.dmg,
      xp: def.xp,
      slime: def.slime,
      color: def.color,
      cd: rand(0.2, 1),
      slow: 1,
      flash: 0,
      pull: 0,
      boss: false,
    };
    state.enemies.push(e);
    return e;
  }

  function spawnAroundPlayer(type, distMin = 380, distMax = 560) {
    const p = state.player;
    for (let i = 0; i < 8; i++) {
      const a = rand(0, Math.PI * 2);
      const d = rand(distMin, distMax);
      const x = clamp(p.x + Math.cos(a) * d, 40, MAP.w - 40);
      const y = clamp(p.y + Math.sin(a) * d, 40, MAP.h - 40);
      if (!solidAt(x, y, 16)) return spawnEnemy(type, x, y);
    }
    return spawnEnemy(type, p.x + 400, p.y);
  }

  function chooseEnemyType() {
    const t = state.time;
    const pool = ["grub"];
    if (t > 25) pool.push("dog", "dog");
    if (t > 45) pool.push("hunter");
    if (t > 70) pool.push("shooter", "dog");
    if (t > 95) pool.push("toxic", "hunter", "shooter");
    if (t > 120) pool.push("hunter", "shooter", "toxic", "dog");
    return pick(pool);
  }

  function spawnBoss() {
    if (state.bossSpawned) return;
    state.bossSpawned = true;
    const p = state.player;
    const a = rand(0, Math.PI * 2);
    const x = clamp(p.x + Math.cos(a) * 480, 80, MAP.w - 80);
    const y = clamp(p.y + Math.sin(a) * 480, 80, MAP.h - 80);
    const boss = {
      type: "boss",
      name: "Король охотников",
      x,
      y,
      r: 34,
      hp: 900,
      maxHp: 900,
      speed: 48,
      dmg: 22,
      xp: 40,
      slime: 40,
      color: "#3a2a1a",
      cd: 1,
      slow: 1,
      flash: 0,
      pull: 0,
      boss: true,
      phase: 0,
      spotlightA: 0,
      spotlightOn: true,
      summonCd: 3,
    };
    state.enemies.push(boss);
    state.boss = boss;
    toast("Король охотников вышел на охоту!");
  }

  // ---------- Combat helpers ----------
  function addParticle(x, y, color, life, vx, vy, size = 3) {
    state.particles.push({ x, y, color, life, max: life, vx, vy, size });
  }

  function burst(x, y, color, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(40, 160);
      addParticle(x, y, color, rand(0.25, 0.7), Math.cos(a) * s, Math.sin(a) * s, rand(2, 5));
    }
  }

  function floatText(x, y, text, color = "#7dff6a") {
    state.floats.push({ x, y, text, color, life: 0.9 });
  }

  function hurtEnemy(e, dmg, knock = 0, from = null) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.flash = 0.12;
    if (knock && from) {
      const n = norm(e.x - from.x, e.y - from.y);
      e.x += n.x * knock;
      e.y += n.y * knock;
    }
    if (e.hp <= 0) killEnemy(e);
  }

  function killEnemy(e) {
    e.hp = 0;
    state.killed++;
    burst(e.x, e.y, e.color, 12);
    dropLoot(e);
    if (e.deathPuddle || ENEMY[e.type]?.deathPuddle) {
      state.puddles.push({
        x: e.x,
        y: e.y,
        r: 42,
        life: 4,
        dmg: 10,
        enemy: true,
        color: "rgba(180,170,40,0.35)",
      });
    }
    if (e.boss) {
      state.won = true;
      save.bossKills++;
      endRun(true);
    }
  }

  function dropLoot(e) {
    const n = e.slime || 1;
    for (let i = 0; i < n; i++) {
      state.pickups.push({
        x: e.x + rand(-10, 10),
        y: e.y + rand(-10, 10),
        r: 7,
        value: 1,
        xp: Math.ceil((e.xp || 2) / n),
        magnet: false,
      });
    }
    if (Math.random() < 0.04) {
      state.pickups.push({
        x: e.x,
        y: e.y,
        r: 10,
        value: 5,
        xp: 8,
        magnet: false,
        rare: true,
      });
    }
  }

  function hurtPlayer(dmg) {
    const p = state.player;
    if (p.inv > 0 || state.mode !== "run") return;
    const st = playerStats();
    const dealt = Math.max(1, dmg * st.damageTaken);
    p.hp -= dealt;
    p.inv = 0.55;
    p.hitFlash = 0.2;
    burst(p.x, p.y, "#e85a3a", 6);
    if (p.hp <= 0) {
      p.hp = 0;
      endRun(false);
    }
  }

  function gainXp(amount) {
    const p = state.player;
    p.xp += amount;
    let gainedLevels = 0;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = Math.floor(12 + p.level * 7 + p.level * p.level * 0.6);
      gainedLevels++;
    }
    if (gainedLevels > 0) {
      state.levelQueue += gainedLevels;
      if (state.mode === "run") openLevelUp();
    }
  }

  function openLevelUp() {
    if (state.levelQueue <= 0) {
      state.mode = "run";
      showScreen("run");
      return;
    }
    state.levelQueue--;
    state.mode = "levelup";
    state.levelChoices = rollUpgrades();
    renderUpgradeCards();
    showScreen("levelup");
  }

  function rollUpgrades() {
    const owned = state.player.abilities;
    const pool = [];
    for (const id of Object.keys(ABILITIES)) {
      const ab = ABILITIES[id];
      if (ab.always && (owned[id] || 0) >= ab.max) continue;
      if (!ab.always) {
        const unlocked = save.unlockedAbilities.includes(id) || id === "size" || id === "speed";
        if (!unlocked && !owned[id]) continue;
      }
      const lvl = owned[id] || 0;
      if (lvl >= ab.max) continue;
      // weight new abilities a bit higher early, upgrades later
      let w = lvl === 0 ? 1.3 : 1;
      if (save.buildings.hut >= 2 && ["tongue", "armor", "mine", "trail", "flies"].includes(id)) w += 0.25;
      pool.push({ id, w });
    }
    // ensure spit can upgrade
    if (!pool.find((p) => p.id === "spit") && (owned.spit || 0) < ABILITIES.spit.max) {
      pool.push({ id: "spit", w: 1 });
    }
    if (pool.length === 0) {
      return [{ id: "spit", next: Math.min(ABILITIES.spit.max, (owned.spit || 1) + 1) }];
    }
    const picks = [];
    const temp = pool.slice();
    for (let i = 0; i < 3 && temp.length; i++) {
      const total = temp.reduce((s, x) => s + x.w, 0);
      let r = Math.random() * total;
      let idx = 0;
      for (; idx < temp.length; idx++) {
        r -= temp[idx].w;
        if (r <= 0) break;
      }
      idx = Math.min(idx, temp.length - 1);
      const chosen = temp.splice(idx, 1)[0];
      picks.push({ id: chosen.id, next: (owned[chosen.id] || 0) + 1 });
    }
    return picks;
  }

  function renderUpgradeCards() {
    const grid = $("upgrade-grid");
    grid.innerHTML = "";
    state.levelChoices.forEach((choice) => {
      const ab = ABILITIES[choice.id];
      const btn = document.createElement("button");
      btn.className = "upgrade-card";
      btn.type = "button";
      btn.innerHTML = `
        <div class="icon">${ab.icon}</div>
        <div class="name">${ab.name}</div>
        <div class="lvl">${choice.next <= 1 ? "Новая способность" : "Уровень " + choice.next}</div>
        <div class="desc">${ab.desc(choice.next)}</div>
      `;
      btn.addEventListener("click", () => pickUpgrade(choice.id));
      grid.appendChild(btn);
    });
  }

  function pickUpgrade(id) {
    const p = state.player;
    p.abilities[id] = (p.abilities[id] || 0) + 1;
    if (id === "size") {
      const st = playerStats();
      const ratio = p.hp / p.maxHp;
      p.maxHp = 100 * (1 + save.buildings.totem * 0.15) * (1 + abilityLvl("size") * 0.15);
      p.hp = Math.min(p.maxHp, p.maxHp * ratio + 12);
      p.r = st.radius;
    }
    if (id === "armor") {
      p.hp = Math.min(p.maxHp, p.hp + 10);
    }
    updateAbilityIcons();
    toast(`${ABILITIES[id].icon} ${ABILITIES[id].name}`);
    if (state.levelQueue > 0) {
      openLevelUp();
      return;
    }
    state.mode = "run";
    showScreen("run");
  }

  function updateAbilityIcons() {
    const el = $("ability-icons");
    el.innerHTML = "";
    const abs = state.player.abilities;
    Object.keys(abs)
      .filter((id) => id !== "spit" || abs[id] > 1)
      .sort()
      .forEach((id) => {
        const chip = document.createElement("div");
        chip.className = "ability-chip";
        chip.title = ABILITIES[id].name;
        chip.innerHTML = `${ABILITIES[id].icon}<span>${abs[id]}</span>`;
        el.appendChild(chip);
      });
  }

  // ---------- Events ----------
  function maybeSpawnChest() {
    const p = state.player;
    const a = rand(0, Math.PI * 2);
    const d = rand(220, 380);
    const x = clamp(p.x + Math.cos(a) * d, 60, MAP.w - 60);
    const y = clamp(p.y + Math.sin(a) * d, 60, MAP.h - 60);
    state.pickups.push({
      x,
      y,
      r: 14,
      value: 8,
      xp: 15,
      chest: true,
      magnet: false,
    });
    toast("Сундук появился на болоте");
  }

  function maybeSpawnEgg() {
    if (state.egg || state.pet) return;
    const chance = 0.55 + (save.buildings.totem >= 3 ? 0.25 : 0);
    if (Math.random() > chance) return;
    const p = state.player;
    const a = rand(0, Math.PI * 2);
    const x = clamp(p.x + Math.cos(a) * 300, 80, MAP.w - 80);
    const y = clamp(p.y + Math.sin(a) * 300, 80, MAP.h - 80);
    state.egg = {
      x,
      y,
      r: 18,
      hp: 80,
      maxHp: 80,
      alive: true,
      timer: 28,
      defended: 0,
    };
    toast("Защити яйцо болотного существа!");
  }

  function hatchPet() {
    state.egg = null;
    state.pet = {
      x: state.player.x,
      y: state.player.y,
      r: 12,
      cd: 0,
      angle: 0,
    };
    toast("Питомец вылупился!");
  }

  // ---------- Run lifecycle ----------
  function startRun() {
    // farm passive
    const farm = save.buildings.farm;
    // applied on end mostly; passive between runs already in slime bank via previous end

    state.mode = "run";
    state.time = 0;
    state.enemies = [];
    state.bullets = [];
    state.enemyShots = [];
    state.pickups = [];
    state.mines = [];
    state.puddles = [];
    state.particles = [];
    state.floats = [];
    state.obstacles = spawnObstacles();
    state.egg = null;
    state.pet = null;
    state.boss = null;
    state.spawnAcc = 0;
    state.chestAcc = 18;
    state.eventAcc = 35;
    state.killed = 0;
    state.slimeRun = 0;
    state.slimeBanked = 0;
    state.bossSpawned = false;
    state.won = false;
    state.levelQueue = 0;
    state.player = makePlayer();
    state.camera.x = state.player.x - W / 2;
    state.camera.y = state.player.y - H / 2;
    updateAbilityIcons();
    showScreen("run");
    toast("Держись ближе к кочкам…");
  }

  function endRun(won) {
    if (state.mode === "result") return;
    const keptRatio = won ? 1 : 0.65;
    let gained = Math.floor(state.slimeRun * keptRatio);
    if (save.buildings.farm >= 1) gained += 8;
    if (save.buildings.farm >= 2) gained += 10;
    if (save.buildings.farm >= 3) gained += 12;
    if (won) gained += 40;
    state.slimeBanked = gained;
    save.slime += gained;
    save.runs++;
    save.bestTime = Math.max(save.bestTime, state.time);
    persist();

    state.result = { won, gained, time: state.time, killed: state.killed, slimeRun: state.slimeRun };
    state.mode = "result";
    $("result-eyebrow").textContent = won ? "болото твоё" : "забег окончен";
    $("result-title").textContent = won ? "Победа!" : "Поражение";
    $("result-text").textContent = won
      ? "Король охотников повержен. Редкая слизь твоя."
      : "Ты утащил часть слизи обратно на базу.";
    $("result-stats").innerHTML = `
      <li><span>Время</span><span>${formatTime(state.time)}</span></li>
      <li><span>Убито</span><span>${state.killed}</span></li>
      <li><span>Слизь забега</span><span>${state.slimeRun}</span></li>
      <li><span>Получено на базу</span><span>● ${gained}</span></li>
    `;
    showScreen("result");
  }

  function abandonRun() {
    endRun(false);
  }

  function togglePause() {
    if (state.mode === "run") {
      state.mode = "pause";
      showScreen("pause");
    } else if (state.mode === "pause") {
      state.mode = "run";
      showScreen("run");
    }
  }

  // ---------- Update ----------
  function update(dt) {
    if (state.toastT > 0) {
      state.toastT -= dt;
      if (state.toastT <= 0) $("toast").classList.add("hidden");
    }
    if (state.mode !== "run") return;

    state.time += dt;
    readMove();
    const p = state.player;
    const st = playerStats();
    p.r = st.radius;

    // move
    p.x += moveInput.x * st.moveSpeed * dt;
    p.y += moveInput.y * st.moveSpeed * dt;
    if (moveInput.x || moveInput.y) p.facing = Math.atan2(moveInput.y, moveInput.x);
    resolveSolid(p, p.r);
    if (p.inv > 0) p.inv -= dt;
    if (p.hitFlash > 0) p.hitFlash -= dt;

    // trail
    if (abilityLvl("trail") > 0) {
      p.trailAcc += dt;
      const interval = Math.max(0.12, 0.28 - abilityLvl("trail") * 0.025);
      if (p.trailAcc >= interval && (moveInput.x || moveInput.y)) {
        p.trailAcc = 0;
        state.puddles.push({
          x: p.x,
          y: p.y,
          r: 26 + abilityLvl("trail") * 4,
          life: 2.2 + abilityLvl("trail") * 0.45,
          dmg: st.trailDmg,
          slow: st.trailSlow,
          enemy: false,
          color: "rgba(80,200,70,0.28)",
        });
      }
    }

    // spit
    p.spitCd -= dt;
    if (p.spitCd <= 0) {
      const target = nearestEnemy(p, st.spitRange);
      if (target) {
        const a = angle(p, target);
        state.bullets.push({
          x: p.x,
          y: p.y,
          vx: Math.cos(a) * st.spitSpeed,
          vy: Math.sin(a) * st.spitSpeed,
          r: 6 + abilityLvl("size"),
          dmg: st.spitDmg,
          life: 1.1,
        });
        p.spitCd = st.spitRate;
        p.facing = a;
      }
    }

    // mines
    if (abilityLvl("mine") > 0) {
      p.mineCd -= dt;
      const maxMines = 2 + abilityLvl("mine");
      if (p.mineCd <= 0 && state.mines.filter((m) => !m.dead).length < maxMines) {
        state.mines.push({
          x: p.x + rand(-8, 8),
          y: p.y + rand(-8, 8),
          r: 12,
          arm: 0.4,
          life: 12,
          dmg: st.mineDmg,
          blast: st.mineR,
          dead: false,
        });
        p.mineCd = Math.max(1.4, 3.2 - abilityLvl("mine") * 0.3);
      }
    }

    // tongue
    if (abilityLvl("tongue") > 0) {
      p.tongueCd -= dt;
      if (p.tongueCd <= 0) {
        const t = nearestEnemy(p, st.tongueRange);
        if (t) {
          const pull = 90 + abilityLvl("tongue") * 20;
          const n = norm(p.x - t.x, p.y - t.y);
          t.x += n.x * pull * dt * 18;
          t.y += n.y * pull * dt * 18;
          t.pull = 0.15;
          hurtEnemy(t, st.tongueDmg, 0, p);
          // visual tongue particle line
          for (let i = 0; i < 5; i++) {
            const f = i / 4;
            addParticle(
              p.x + (t.x - p.x) * f,
              p.y + (t.y - p.y) * f,
              "#ff8aa0",
              0.2,
              0,
              0,
              3
            );
          }
          p.tongueCd = Math.max(1.1, 2.8 - abilityLvl("tongue") * 0.28);
        }
      }
    }

    // flies
    if (abilityLvl("flies") > 0) {
      p.flyAngle += dt * (2.4 + abilityLvl("flies") * 0.35);
      const count = st.flyCount;
      for (let i = 0; i < count; i++) {
        const a = p.flyAngle + (i / count) * Math.PI * 2;
        const fx = p.x + Math.cos(a) * st.flyOrbit;
        const fy = p.y + Math.sin(a) * st.flyOrbit;
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - fx, e.y - fy) < e.r + 10) {
            hurtEnemy(e, st.flyDmg * dt * 3.2, 0, p);
          }
        }
      }
    }

    // pet
    if (state.pet) {
      const pet = state.pet;
      const dx = p.x - pet.x;
      const dy = p.y - pet.y;
      pet.x += dx * 3.2 * dt;
      pet.y += dy * 3.2 * dt;
      pet.cd -= dt;
      if (pet.cd <= 0) {
        const t = nearestEnemy(pet, 180);
        if (t) {
          hurtEnemy(t, 12 + save.buildings.totem * 2, 8, pet);
          burst(t.x, t.y, "#9dff7a", 4);
          pet.cd = 0.55;
        }
      }
    }

    // bullets
    for (const b of state.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r) {
          hurtEnemy(e, b.dmg, 10, b);
          b.life = 0;
          burst(b.x, b.y, "#7dff6a", 5);
          break;
        }
      }
    }
    state.bullets = state.bullets.filter((b) => b.life > 0);

    // mines
    for (const m of state.mines) {
      if (m.dead) continue;
      m.arm -= dt;
      m.life -= dt;
      if (m.life <= 0) m.dead = true;
      if (m.arm > 0) continue;
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - m.x, e.y - m.y) < e.r + m.r + 8) {
          explodeMine(m);
          break;
        }
      }
    }
    state.mines = state.mines.filter((m) => !m.dead);

    // puddles
    for (const pud of state.puddles) {
      pud.life -= dt;
      if (pud.enemy) {
        if (Math.hypot(pud.x - p.x, pud.y - p.y) < pud.r + p.r) {
          hurtPlayer(pud.dmg * dt);
        }
      } else {
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - pud.x, e.y - pud.y) < e.r + pud.r) {
            e.slow = Math.min(e.slow, pud.slow || 0.5);
            hurtEnemy(e, pud.dmg * dt, 0, pud);
          }
        }
      }
    }
    state.puddles = state.puddles.filter((pud) => pud.life > 0);

    // enemies
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      e.flash = Math.max(0, e.flash - dt);
      e.slow = Math.min(1, e.slow + dt * 0.6);
      const speed = e.speed * e.slow;

      if (e.boss) {
        updateBoss(e, dt);
      } else if (ENEMY[e.type]?.ranged) {
        const d = dist(e, p);
        const def = ENEMY[e.type];
        if (d > def.range * 0.75) {
          const n = norm(p.x - e.x, p.y - e.y);
          e.x += n.x * speed * dt;
          e.y += n.y * speed * dt;
        } else if (d < def.range * 0.45) {
          const n = norm(e.x - p.x, e.y - p.y);
          e.x += n.x * speed * dt;
          e.y += n.y * speed * dt;
        }
        // line of sight blocked by obstacles reduces shooting
        e.cd -= dt;
        if (e.cd <= 0 && d < def.range && hasLos(e, p)) {
          const a = angle(e, p);
          state.enemyShots.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 240,
            vy: Math.sin(a) * 240,
            r: 5,
            dmg: 12,
            life: 2,
          });
          e.cd = def.shootCd;
        }
      } else {
        const n = norm(p.x - e.x, p.y - e.y);
        e.x += n.x * speed * dt;
        e.y += n.y * speed * dt;
      }

      resolveSolid(e, e.r);

      // contact damage
      if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r) {
        hurtPlayer(e.dmg);
        const push = norm(p.x - e.x, p.y - e.y);
        p.x += push.x * 18;
        p.y += push.y * 18;
      }

      // egg damage
      if (state.egg && state.egg.alive && Math.hypot(e.x - state.egg.x, e.y - state.egg.y) < e.r + state.egg.r) {
        state.egg.hp -= e.dmg * dt * 0.8;
        if (state.egg.hp <= 0) {
          state.egg.alive = false;
          toast("Яйцо разбито…");
          burst(state.egg.x, state.egg.y, "#e8a63a", 10);
          state.egg = null;
        }
      }
    }
    state.enemies = state.enemies.filter((e) => e.hp > 0);

    // enemy shots
    for (const s of state.enemyShots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      // blocked by obstacles
      if (solidAt(s.x, s.y, s.r, true)) {
        s.life = 0;
        burst(s.x, s.y, "#aaa", 3);
        continue;
      }
      if (Math.hypot(s.x - p.x, s.y - p.y) < s.r + p.r) {
        hurtPlayer(s.dmg);
        s.life = 0;
      }
    }
    state.enemyShots = state.enemyShots.filter((s) => s.life > 0);

    // pickups
    for (const pk of state.pickups) {
      const d = dist(pk, p);
      if (d < st.pickup) pk.magnet = true;
      if (pk.magnet) {
        const n = norm(p.x - pk.x, p.y - pk.y);
        pk.x += n.x * 320 * dt;
        pk.y += n.y * 320 * dt;
      }
      if (d < p.r + pk.r + 4) {
        pk.dead = true;
        const mul = 1 + (save.buildings.farm >= 2 ? 0.1 : 0);
        const val = Math.ceil(pk.value * mul);
        state.slimeRun += val;
        gainXp(pk.xp || 1);
        if (pk.chest) {
          burst(pk.x, pk.y, "#e8a63a", 14);
          floatText(pk.x, pk.y, "Сундук!", "#e8a63a");
          // heal a bit
          p.hp = Math.min(p.maxHp, p.hp + 20);
        } else if (pk.rare) {
          floatText(pk.x, pk.y, "+"+val, "#e8a63a");
        }
      }
    }
    state.pickups = state.pickups.filter((pk) => !pk.dead);

    // egg timer
    if (state.egg && state.egg.alive) {
      state.egg.timer -= dt;
      // passive defend if player nearby and enemies thin
      if (dist(state.egg, p) < 120) state.egg.defended += dt;
      if (state.egg.timer <= 0) hatchPet();
    }

    // spawn waves
    state.spawnAcc += dt;
    const spawnEvery = Math.max(0.35, 1.35 - state.time / 180);
    const batch = 1 + Math.floor(state.time / 40);
    if (state.spawnAcc >= spawnEvery) {
      state.spawnAcc = 0;
      const cap = 40 + Math.floor(state.time / 10);
      if (state.enemies.length < cap) {
        for (let i = 0; i < batch; i++) spawnAroundPlayer(chooseEnemyType());
      }
    }

    state.chestAcc -= dt;
    if (state.chestAcc <= 0) {
      state.chestAcc = rand(22, 34);
      maybeSpawnChest();
    }

    state.eventAcc -= dt;
    if (state.eventAcc <= 0) {
      state.eventAcc = 9999;
      maybeSpawnEgg();
    }

    if (state.time >= BOSS_AT && !state.bossSpawned) spawnBoss();

    // particles / floats
    for (const pt of state.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.96;
      pt.vy *= 0.96;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floats) {
      f.life -= dt;
      f.y -= 24 * dt;
    }
    state.floats = state.floats.filter((f) => f.life > 0);

    // camera
    const tx = p.x - W / 2;
    const ty = p.y - H / 2;
    state.camera.x += (tx - state.camera.x) * Math.min(1, 6 * dt);
    state.camera.y += (ty - state.camera.y) * Math.min(1, 6 * dt);
    state.camera.x = clamp(state.camera.x, 0, MAP.w - W);
    state.camera.y = clamp(state.camera.y, 0, MAP.h - H);

    updateHud();
  }

  function explodeMine(m) {
    m.dead = true;
    burst(m.x, m.y, "#e8a63a", 18);
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - m.x, e.y - m.y) < m.blast + e.r) {
        hurtEnemy(e, m.dmg, 22, m);
      }
    }
  }

  function updateBoss(e, dt) {
    const p = state.player;
    e.spotlightA += dt * 0.9;
    e.phase += dt;
    const n = norm(p.x - e.x, p.y - e.y);
    e.x += n.x * e.speed * e.slow * dt;
    e.y += n.y * e.speed * e.slow * dt;

    // spotlight cone damage
    if (e.spotlightOn) {
      const ang = e.spotlightA;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy);
      const pa = Math.atan2(dy, dx);
      let da = Math.abs(pa - ang);
      while (da > Math.PI) da = Math.abs(da - Math.PI * 2);
      if (d < 320 && da < 0.35) hurtPlayer(18 * dt);
    }

    e.summonCd -= dt;
    if (e.summonCd <= 0) {
      e.summonCd = 5.5;
      spawnEnemy("hunter", e.x + rand(-40, 40), e.y + rand(-40, 40));
      spawnEnemy("dog", e.x + rand(-60, 60), e.y + rand(-60, 60));
      toast("Король вызывает подручных!");
    }

    // periodic shots
    e.cd -= dt;
    if (e.cd <= 0) {
      for (let i = 0; i < 5; i++) {
        const a = e.spotlightA + (i - 2) * 0.2;
        state.enemyShots.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 210,
          vy: Math.sin(a) * 210,
          r: 6,
          dmg: 14,
          life: 2.2,
        });
      }
      e.cd = 2.2;
    }
  }

  function nearestEnemy(from, range) {
    let best = null;
    let bestD = range;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      const d = dist(from, e);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  function hasLos(a, b) {
    // sample along line for obstacles
    const steps = 8;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      for (const o of state.obstacles) {
        if (Math.hypot(o.x - x, o.y - y) < o.r * 0.85) return false;
      }
    }
    return true;
  }

  function updateHud() {
    const p = state.player;
    $("hp-fill").style.transform = `scaleX(${clamp(p.hp / p.maxHp, 0, 1)})`;
    $("xp-fill").style.transform = `scaleX(${clamp(p.xp / p.xpNext, 0, 1)})`;
    $("timer").textContent = formatTime(state.time);
    $("level-badge").textContent = `Ур. ${p.level}`;
    $("slime-count").textContent = `● ${state.slimeRun}`;
  }

  // ---------- Render ----------
  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (state.mode === "title" || state.mode === "howto") {
      drawTitleBackdrop();
      return;
    }
    if (state.mode === "base" || state.mode === "result") {
      drawTitleBackdrop();
      return;
    }

    const cam = state.camera;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    drawMap();
    drawPuddles();
    drawObstacles();
    drawMines();
    drawPickups();
    if (state.egg && state.egg.alive) drawEgg(state.egg);
    drawEnemies();
    drawEnemyShots();
    drawBullets();
    if (state.pet) drawPet(state.pet);
    drawPlayer(state.player);
    if (abilityLvl("flies") > 0) drawFlies();
    if (state.boss && state.boss.hp > 0) drawSpotlight(state.boss);
    drawParticles();
    drawFloats();

    ctx.restore();

    if (state.boss && state.boss.hp > 0) drawBossBar();
  }

  function drawTitleBackdrop() {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.4, 40, W * 0.5, H * 0.5, W * 0.7);
    g.addColorStop(0, "#1a4634");
    g.addColorStop(0.5, "#0d241c");
    g.addColorStop(1, "#071410");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // soft mushrooms
    for (let i = 0; i < 18; i++) {
      const x = (i * 97 + state.time * 8) % W;
      const y = (i * 53) % H;
      ctx.beginPath();
      ctx.fillStyle = i % 2 ? "rgba(232,166,58,0.25)" : "rgba(125,255,106,0.18)";
      ctx.arc(x, y, 4 + (i % 4), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMap() {
    // tiled bog
    const cam = state.camera;
    const x0 = Math.floor(cam.x / 80) * 80;
    const y0 = Math.floor(cam.y / 80) * 80;
    for (let y = y0; y < cam.y + H + 80; y += 80) {
      for (let x = x0; x < cam.x + W + 80; x += 80) {
        const n = Math.sin(x * 0.01) * Math.cos(y * 0.012);
        const c = n > 0.15 ? "#16382c" : n < -0.2 ? "#0f2a28" : "#123226";
        ctx.fillStyle = c;
        ctx.fillRect(x, y, 80, 80);
        if (((x / 80) | 0) % 3 === 0 && ((y / 80) | 0) % 2 === 0) {
          ctx.fillStyle = "rgba(40, 90, 70, 0.35)";
          ctx.beginPath();
          ctx.ellipse(x + 40, y + 40, 28, 16, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // border fog
    ctx.strokeStyle = "rgba(125,255,106,0.08)";
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, MAP.w - 8, MAP.h - 8);
  }

  function drawObstacles() {
    for (const o of state.obstacles) {
      if (o.kind === "stump") {
        ctx.fillStyle = "#3a2818";
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#2a6b45";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 0.65, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#4a5560";
        ctx.beginPath();
        ctx.moveTo(o.x, o.y - o.r);
        ctx.lineTo(o.x + o.r, o.y + o.r * 0.6);
        ctx.lineTo(o.x - o.r, o.y + o.r * 0.6);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawPuddles() {
    for (const pud of state.puddles) {
      ctx.beginPath();
      ctx.fillStyle = pud.color;
      ctx.arc(pud.x, pud.y, pud.r * (0.7 + 0.3 * (pud.life % 1)), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMines() {
    for (const m of state.mines) {
      if (m.dead) continue;
      ctx.beginPath();
      ctx.fillStyle = m.arm > 0 ? "#7a5a20" : "#e8a63a";
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#2f6b45";
      ctx.beginPath();
      ctx.ellipse(m.x, m.y - 8, 10, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      if (m.arm <= 0) {
        ctx.strokeStyle = "rgba(232,166,58,0.35)";
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.blast * 0.35 + Math.sin(state.time * 6) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawPickups() {
    for (const pk of state.pickups) {
      if (pk.chest) {
        ctx.fillStyle = "#8a5a20";
        ctx.fillRect(pk.x - 12, pk.y - 8, 24, 16);
        ctx.fillStyle = "#e8a63a";
        ctx.fillRect(pk.x - 12, pk.y - 12, 24, 6);
        ctx.fillStyle = "#ffe08a";
        ctx.beginPath();
        ctx.arc(pk.x, pk.y - 2, 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.fillStyle = pk.rare ? "#e8a63a" : "#7dff6a";
        ctx.arc(pk.x, pk.y, pk.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath();
        ctx.arc(pk.x - 2, pk.y - 2, pk.r * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawEgg(egg) {
    ctx.beginPath();
    ctx.fillStyle = "#d8f0c8";
    ctx.ellipse(egg.x, egg.y, egg.r * 0.85, egg.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#7dff6a";
    ctx.lineWidth = 2;
    ctx.stroke();
    // hp
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(egg.x - 18, egg.y - 28, 36, 5);
    ctx.fillStyle = "#e8a63a";
    ctx.fillRect(egg.x - 18, egg.y - 28, 36 * (egg.hp / egg.maxHp), 5);
    ctx.fillStyle = "rgba(216,240,200,0.8)";
    ctx.font = "600 11px Nunito";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.ceil(egg.timer)}с`, egg.x, egg.y + 32);
  }

  function drawEnemies() {
    for (const e of state.enemies) {
      if (e.boss) {
        drawBoss(e);
        continue;
      }
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.fillStyle = e.flash > 0 ? "#fff" : e.color;
      if (e.type === "dog") {
        ctx.beginPath();
        ctx.ellipse(0, 0, e.r * 1.2, e.r * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(e.r * 0.7, -2, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === "hunter") {
        ctx.fillRect(-e.r, -e.r, e.r * 2, e.r * 2);
        ctx.fillStyle = "#222";
        ctx.fillRect(-4, -e.r - 8, 8, 10);
      } else if (e.type === "shooter") {
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#cbd5e1";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(e.r + 10, 0);
        ctx.stroke();
      } else if (e.type === "toxic") {
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(198,209,74,0.45)";
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 6 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 2, e.r * 1.1, e.r * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      // tiny hp if hurt
      if (e.hp < e.maxHp) {
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(e.x - 12, e.y - e.r - 10, 24, 4);
        ctx.fillStyle = "#e85a3a";
        ctx.fillRect(e.x - 12, e.y - e.r - 10, 24 * (e.hp / e.maxHp), 4);
      }
    }
  }

  function drawBoss(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    // boat
    ctx.fillStyle = e.flash > 0 ? "#fff" : "#5a3a22";
    ctx.beginPath();
    ctx.ellipse(0, 10, 42, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#2a2a2a";
    ctx.fillRect(-10, -28, 20, 30);
    ctx.fillStyle = "#e8a63a";
    ctx.beginPath();
    ctx.arc(0, -32, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#c4a06a";
    ctx.beginPath();
    ctx.arc(0, -10, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSpotlight(boss) {
    const ang = boss.spotlightA;
    ctx.save();
    ctx.translate(boss.x, boss.y);
    ctx.rotate(ang);
    const grd = ctx.createRadialGradient(0, 0, 10, 180, 0, 320);
    grd.addColorStop(0, "rgba(255, 230, 120, 0.28)");
    grd.addColorStop(1, "rgba(255, 230, 120, 0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(320, -90);
    ctx.lineTo(320, 90);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBossBar() {
    const e = state.boss;
    const bw = 360;
    const x = (W - bw) / 2;
    const y = 52;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(x, y, bw, 16);
    ctx.fillStyle = "#e85a3a";
    ctx.fillRect(x, y, bw * (e.hp / e.maxHp), 16);
    ctx.strokeStyle = "rgba(232,166,58,0.6)";
    ctx.strokeRect(x, y, bw, 16);
    ctx.fillStyle = "#d8f0c8";
    ctx.font = "800 12px Nunito";
    ctx.textAlign = "center";
    ctx.fillText("Король охотников", W / 2, y - 6);
  }

  function drawEnemyShots() {
    for (const s of state.enemyShots) {
      ctx.beginPath();
      ctx.fillStyle = "#f0c070";
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBullets() {
    for (const b of state.bullets) {
      ctx.beginPath();
      ctx.fillStyle = "#9dff7a";
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(p) {
    if (!p) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.facing);
    const flash = p.hitFlash > 0 || (p.inv > 0 && Math.floor(state.time * 20) % 2 === 0);
    // body
    ctx.fillStyle = flash ? "#d8f0c8" : "#3cb85a";
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.15, p.r * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#7dff6a";
    ctx.beginPath();
    ctx.ellipse(-2, -2, p.r * 0.7, p.r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    // eyes
    ctx.fillStyle = "#071410";
    ctx.beginPath();
    ctx.arc(p.r * 0.35, -4, 3.2, 0, Math.PI * 2);
    ctx.arc(p.r * 0.55, 4, 2.6, 0, Math.PI * 2);
    ctx.fill();
    // armor ring
    if (abilityLvl("armor") > 0) {
      ctx.strokeStyle = `rgba(90, 58, 34, ${0.35 + abilityLvl("armor") * 0.1})`;
      ctx.lineWidth = 3 + abilityLvl("armor");
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFlies() {
    const p = state.player;
    const st = playerStats();
    const count = st.flyCount;
    for (let i = 0; i < count; i++) {
      const a = p.flyAngle + (i / count) * Math.PI * 2;
      const fx = p.x + Math.cos(a) * st.flyOrbit;
      const fy = p.y + Math.sin(a) * st.flyOrbit;
      ctx.fillStyle = "#1a2a18";
      ctx.beginPath();
      ctx.arc(fx, fy, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(125,255,106,0.45)";
      ctx.beginPath();
      ctx.ellipse(fx - 3, fy, 5, 2, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPet(pet) {
    ctx.fillStyle = "#9dff7a";
    ctx.beginPath();
    ctx.arc(pet.x, pet.y, pet.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#071410";
    ctx.beginPath();
    ctx.arc(pet.x - 3, pet.y - 2, 2, 0, Math.PI * 2);
    ctx.arc(pet.x + 3, pet.y - 2, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles() {
    for (const pt of state.particles) {
      ctx.globalAlpha = clamp(pt.life / pt.max, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawFloats() {
    ctx.font = "800 14px Nunito";
    ctx.textAlign = "center";
    for (const f of state.floats) {
      ctx.globalAlpha = clamp(f.life / 0.9, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  // ---------- Base UI ----------
  function baseTitle() {
    const sum = save.buildings.hut + save.buildings.farm + save.buildings.totem;
    if (sum >= 7) return "Светящаяся топь";
    if (sum >= 4) return "Болотная деревня";
    if (sum >= 1) return "Лагерь у костра";
    return "Костёр в луже";
  }

  function renderBase() {
    $("base-title").textContent = baseTitle();
    $("base-slime").textContent = `● ${save.slime}`;
    $("viz-hut").classList.toggle("unlocked", save.buildings.hut > 0);
    $("viz-hut").classList.toggle("locked", save.buildings.hut <= 0);
    $("viz-farm").classList.toggle("unlocked", save.buildings.farm > 0);
    $("viz-farm").classList.toggle("locked", save.buildings.farm <= 0);
    $("viz-totem").classList.toggle("unlocked", save.buildings.totem > 0);
    $("viz-totem").classList.toggle("locked", save.buildings.totem <= 0);
    $("viz-mush").classList.toggle("lit", save.buildings.farm > 0 || save.buildings.totem > 0);
    $("viz-critters").classList.toggle("alive", save.buildings.hut > 0 || save.buildings.totem > 1);

    const grid = $("build-grid");
    grid.innerHTML = "";
    Object.entries(BUILDINGS).forEach(([id, b]) => {
      const lvl = save.buildings[id];
      const maxed = lvl >= b.costs.length;
      const cost = maxed ? 0 : b.costs[lvl];
      const card = document.createElement("div");
      card.className = "build-card";
      card.innerHTML = `
        <h3>${b.icon} ${b.name}</h3>
        <p>${b.desc(lvl)}</p>
        <div class="meta">
          <span>Ур. ${lvl}/${b.costs.length}</span>
          <button class="btn ${maxed ? "ghost" : "primary"}" type="button" data-build="${id}" ${maxed || save.slime < cost ? "disabled" : ""}>
            ${maxed ? "Готово" : `Построить ● ${cost}`}
          </button>
        </div>
      `;
      grid.appendChild(card);
    });
    grid.querySelectorAll("[data-build]").forEach((btn) => {
      btn.addEventListener("click", () => buyBuilding(btn.getAttribute("data-build")));
    });
  }

  function buyBuilding(id) {
    const b = BUILDINGS[id];
    const lvl = save.buildings[id];
    if (lvl >= b.costs.length) return;
    const cost = b.costs[lvl];
    if (save.slime < cost) return;
    save.slime -= cost;
    save.buildings[id]++;
    b.apply(save.buildings[id]);
    persist();
    renderBase();
    toast(`${b.name} улучшена!`);
  }

  function goBase() {
    state.mode = "base";
    renderBase();
    showScreen("base");
  }

  // ---------- Loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    state.dt = dt;
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- Wire UI ----------
  $("btn-play").addEventListener("click", goBase);
  $("btn-howto").addEventListener("click", () => {
    state.mode = "howto";
    showScreen("howto");
  });
  $("btn-howto-back").addEventListener("click", () => {
    state.mode = "title";
    showScreen("title");
  });
  $("btn-start-run").addEventListener("click", startRun);
  $("btn-base-menu").addEventListener("click", () => {
    state.mode = "title";
    showScreen("title");
  });
  $("btn-pause").addEventListener("click", togglePause);
  $("btn-resume").addEventListener("click", () => {
    state.mode = "run";
    showScreen("run");
  });
  $("btn-abandon").addEventListener("click", abandonRun);
  $("btn-to-base").addEventListener("click", goBase);
  $("btn-retry").addEventListener("click", startRun);

  // init buildings unlocks from save
  Object.entries(BUILDINGS).forEach(([id, b]) => b.apply(save.buildings[id]));
  showScreen("title");
  state.mode = "title";
})();
