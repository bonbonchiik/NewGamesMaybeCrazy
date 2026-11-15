(() => {
  "use strict";

  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;

  const SAVE_KEY = "bog_king_v3";
  const MAP = { w: 2400, h: 2400 };
  const Meta = window.BogMeta;
  const SFX = window.BogAudio;

  const $ = (id) => document.getElementById(id);
  const screens = {
    title: $("screen-title"),
    howto: $("screen-howto"),
    base: $("screen-base"),
    levelup: $("screen-levelup"),
    pause: $("screen-pause"),
    result: $("screen-result"),
  };
  let baseTab = "build";
  let currentZone = () => Meta.ZONES.find((z) => z.id === save.selectedZone) || Meta.ZONES[0];
  let BOSS_AT = 90;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const norm = (x, y) => {
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
  };
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const lerp = (a, b, t) => a + (b - a) * t;
  const formatTime = (t) => {
    const s = Math.floor(t);
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
  };

  // Deterministic deco for map tiles
  const hash = (x, y) => {
    let n = x * 374761393 + y * 668265263;
    n = (n ^ (n >> 13)) * 1274126177;
    return ((n ^ (n >> 16)) >>> 0) / 4294967295;
  };

  // ---------- Save ----------
  function loadSave() {
    try {
      const raw =
        localStorage.getItem(SAVE_KEY) ||
        localStorage.getItem("bog_king_v2") ||
        localStorage.getItem("swamp_king_v1");
      if (!raw) return Meta.defaultSave();
      const parsed = JSON.parse(raw);
      const base = Meta.defaultSave();
      const merged = {
        ...base,
        ...parsed,
        buildings: { ...base.buildings, ...(parsed.buildings || {}) },
        gear: { ...base.gear, ...(parsed.gear || {}) },
        zoneClears: { ...base.zoneClears, ...(parsed.zoneClears || {}) },
        hardClears: { ...base.hardClears, ...(parsed.hardClears || {}) },
        bestTime: { ...base.bestTime, ...(parsed.bestTime || {}) },
        unlockedAbilities: parsed.unlockedAbilities || base.unlockedAbilities,
        milestones: parsed.milestones || [],
      };
      // migrate old bossKills
      if (parsed.bossKills && !merged.zoneClears[1]) merged.zoneClears[1] = parsed.bossKills;
      Meta.syncUnlocks(merged);
      return merged;
    } catch {
      return Meta.defaultSave();
    }
  }
  let save = loadSave();
  function persist() {
    Meta.syncUnlocks(save);
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  }
  const BUILDINGS = Meta.BUILDINGS;

  const ABILITIES = {
    spit: {
      id: "spit",
      name: "Slime Spit",
      icon: "💧",
      max: 5,
      desc: (lvl) => `Core auto-attack. More damage & fire rate. Lv ${lvl}`,
      synergy: "Pairs with everything",
      always: true,
    },
    mine: {
      id: "mine",
      name: "Mushroom Mine",
      icon: "💣",
      max: 5,
      desc: (lvl) => `Drop exploding mushrooms. More mines & blast. Lv ${lvl}`,
      synergy: "Great with Tongue + Trail",
    },
    trail: {
      id: "trail",
      name: "Poison Trail",
      icon: "☠️",
      max: 5,
      desc: (lvl) => `Leave toxic puddles that slow & melt. Lv ${lvl}`,
      synergy: "Kite packs through your path",
    },
    tongue: {
      id: "tongue",
      name: "Sticky Tongue",
      icon: "👅",
      max: 5,
      desc: (lvl) => `Yank a foe in and smack them. Lv ${lvl}`,
      synergy: "Pull elites into mines/poison",
    },
    armor: {
      id: "armor",
      name: "Mud Armor",
      icon: "🛡️",
      max: 5,
      desc: (lvl) => `Take less damage. Small heal on pick. Lv ${lvl}`,
      synergy: "Survive denser mid-game packs",
    },
    flies: {
      id: "flies",
      name: "Bog Flies",
      icon: "🪰",
      max: 5,
      desc: (lvl) => `Orbiting flies that shred nearby enemies. Lv ${lvl}`,
      synergy: "Insane with Size + Poison",
    },
    greed: {
      id: "greed",
      name: "Greedy Slime",
      icon: "🧲",
      max: 5,
      desc: (lvl) => `Much larger slime pickup radius. Lv ${lvl}`,
      synergy: "Fuel faster level-ups",
    },
    size: {
      id: "size",
      name: "Swell Up",
      icon: "🟢",
      max: 4,
      desc: (lvl) => `Grow bigger — more HP & impact. Lv ${lvl}`,
      synergy: "Flies become a death cloud",
    },
    speed: {
      id: "speed",
      name: "Boggy Legs",
      icon: "👟",
      max: 4,
      desc: (lvl) => `Move faster through the muck. Lv ${lvl}`,
      synergy: "Poison trail kiting machine",
    },
    spore: {
      id: "spore",
      name: "Spore Cloud",
      icon: "☁️",
      max: 5,
      desc: (lvl) => `Periodic poison cloud around you. Lv ${lvl}`,
      synergy: "Pairs with Size & Flies",
    },
    thorn: {
      id: "thorn",
      name: "Thorn Burst",
      icon: "🌵",
      max: 5,
      desc: (lvl) => `Thorns retaliate when you get hit. Lv ${lvl}`,
      synergy: "Tankier with Mud Armor",
    },
    leech: {
      id: "leech",
      name: "Leech Spit",
      icon: "🩸",
      max: 5,
      desc: (lvl) => `Attacks heal a little. Lv ${lvl}`,
      synergy: "Sustain for long zones",
    },
    echo: {
      id: "echo",
      name: "Echo Clone",
      icon: "👥",
      max: 4,
      desc: (lvl) => `A muddy echo fights beside you. Lv ${lvl}`,
      synergy: "Extra body for swarms",
    },
    quake: {
      id: "quake",
      name: "Quagmire Pulse",
      icon: "💥",
      max: 5,
      desc: (lvl) => `Shockwave slows & hurts nearby foes. Lv ${lvl}`,
      synergy: "Crowd control for Camp/Ruins",
    },
    orbit: {
      id: "orbit",
      name: "Bone Orbit",
      icon: "🦴",
      max: 5,
      desc: (lvl) => `Orbiting bones smash elites. Lv ${lvl}`,
      synergy: "Late-zone shredder",
    },
  };

  // ---------- Input ----------
  const keys = Object.create(null);
  const moveInput = { x: 0, y: 0 };
  let joyActive = false;
  let joyId = null;
  const joy = { x: 0, y: 0 };
  let dashPressed = false;

  window.addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if ((e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") && state.mode === "run") {
      dashPressed = true;
    }
    if ((e.code === "Escape" || e.code === "KeyP") && state.mode === "run") togglePause();
    else if (e.code === "Escape" && state.mode === "pause") togglePause();
    if (e.code === "KeyM") {
      const m = SFX.toggleMute();
      if ($("btn-mute")) $("btn-mute").textContent = m ? "🔇" : "🔊";
    }
  });
  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
  });

  const joyZone = $("joystick-zone");
  const joyKnob = $("joystick-knob");
  const joyBase = $("joystick-base");
  const dashBtn = $("dash-btn");

  function setJoy(dx, dy) {
    const max = 36;
    const l = Math.hypot(dx, dy) || 1;
    const s = Math.min(1, max / l);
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
    return { x: e.clientX - (r.left + r.width / 2), y: e.clientY - (r.top + r.height / 2) };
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
  dashBtn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    dashPressed = true;
  });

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
    if (joyActive || Math.abs(joy.x) + Math.abs(joy.y) > 0.04) {
      x += joy.x;
      y += joy.y;
    }
    if (x === 0 && y === 0) {
      moveInput.x = 0;
      moveInput.y = 0;
    } else {
      const n = norm(x, y);
      moveInput.x = n.x;
      moveInput.y = n.y;
    }
  }

  // ---------- State ----------
  const state = {
    mode: "title",
    time: 0,
    camera: { x: 0, y: 0 },
    shake: 0,
    player: null,
    enemies: [],
    bullets: [],
    enemyShots: [],
    pickups: [],
    mines: [],
    puddles: [],
    particles: [],
    rings: [],
    floats: [],
    obstacles: [],
    decor: [],
    egg: null,
    pet: null,
    boss: null,
    spawnAcc: 0,
    chestAcc: 0,
    eventAcc: 0,
    killed: 0,
    slimeRun: 0,
    levelChoices: [],
    levelQueue: 0,
    result: null,
    toastT: 0,
    bossSpawned: false,
    won: false,
    combo: 0,
    comboT: 0,
    hitstop: 0,
    flashT: 0,
    ripples: [],
    tipI: 0,
    tipT: 0,
    slimeDisplay: 0,
  };

  const RUN_TIPS = [
    "Dash (Space) through packs — you're invincible mid-dash.",
    "Hide behind stumps from gunner shots.",
    "Poison Trail + mines = kite into explosions.",
    "Chests heal — risk the detour when low.",
    "Combos drop extra slime. Keep the chain going!",
  ];

  function showScreen(name) {
    Object.entries(screens).forEach(([k, el]) => el.classList.toggle("hidden", k !== name));
    const inHud = name === "run" || name === "levelup" || name === "pause";
    $("hud").classList.toggle("hidden", !inHud);
    joyZone.classList.toggle("hidden", name !== "run" || !isTouchUi());
    dashBtn.classList.toggle("hidden", name !== "run" || !isTouchUi());
    if (name !== "run") resetJoy();
  }

  function toast(msg, t = 2.2) {
    state.toastT = t;
    const el = $("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function shake(amt = 6) {
    state.shake = Math.max(state.shake, amt);
  }

  function flash(kind = "hurt", t = 0.12) {
    const el = $("fx-flash");
    if (!el) return;
    el.className = kind;
    el.classList.remove("hidden");
    state.flashT = t;
  }

  function hitstop(t = 0.04) {
    state.hitstop = Math.max(state.hitstop, t);
  }

  function ripple(x, y, color = "rgba(120,180,160,0.35)") {
    state.ripples.push({ x, y, r: 6, life: 0.45, color });
  }

  function showBossBanner(name) {
    const el = $("boss-banner");
    if (!el) return;
    $("boss-banner-text").textContent = name.toUpperCase();
    el.classList.remove("hidden");
    clearTimeout(showBossBanner._t);
    showBossBanner._t = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  // ---------- Entities ----------
  function makePlayer() {
    const z = currentZone();
    const hard = save.hardMode ? 0.92 : 1;
    const hpBonus =
      (1 + save.buildings.totem * 0.12 + Math.min(0.25, (save.rank - 1) * 0.008)) * hard;
    const p = {
      x: MAP.w / 2,
      y: MAP.h / 2,
      r: 18,
      hp: 110 * hpBonus,
      maxHp: 110 * hpBonus,
      speed: 185,
      level: 1,
      xp: 0,
      xpNext: 7,
      inv: 0,
      facing: 0,
      abilities: { spit: 1 },
      spitCd: 0,
      mineCd: 0,
      tongueCd: 0,
      trailAcc: 0,
      sporeCd: 0,
      quakeCd: 0,
      flyAngle: 0,
      orbitAngle: 0,
      hitFlash: 0,
      bob: 0,
      dashCd: 0,
      dashT: 0,
      dashDir: { x: 1, y: 0 },
      trailGhosts: [],
      echo: null,
    };
    if (save.buildings.hut >= 3) p.xp = p.xpNext - 1;
    void z;
    return p;
  }

  function abilityLvl(id) {
    return state.player?.abilities[id] || 0;
  }

  function playerStats() {
    const spit = abilityLvl("spit");
    const armor = abilityLvl("armor");
    const size = abilityLvl("size");
    const speed = abilityLvl("speed");
    const greed = abilityLvl("greed");
    const trail = abilityLvl("trail");
    const flies = abilityLvl("flies");
    const mine = abilityLvl("mine");
    const tongue = abilityLvl("tongue");
    const shell = save.gear.shell || 0;
    const charm = save.gear.charm || 0;
    const boots = save.gear.boots || 0;
    const rankDmg = 1 + Math.min(0.3, (save.rank - 1) * 0.006);
    const dmgMul =
      (1 + save.buildings.totem * 0.1 + size * 0.14 + charm * 0.06) * rankDmg;
    const farmGreed = save.buildings.farm >= 3 ? 0.12 : 0;
    const farmRad = save.buildings.farm >= 4 ? 0.25 : 0;
    const xpMul = 1 + (save.buildings.totem >= 5 ? 0.08 : 0) + Math.min(0.15, (save.rank - 1) * 0.004);
    const dashCd = Math.max(0.75, 1.35 - boots * 0.04 - (save.buildings.totem >= 4 ? 0.12 : 0));
    return {
      spitDmg: (10 + spit * 5) * dmgMul,
      spitRate: Math.max(0.16, 0.48 - spit * 0.055),
      spitRange: 250 + spit * 28 + size * 18,
      spitSpeed: 380 + spit * 25,
      moveSpeed: 185 * (1 + speed * 0.12 + boots * 0.04) * (1 + size * 0.02),
      radius: 18 + size * 3.5,
      damageTaken: Math.max(0.28, 1 - armor * 0.12 - shell * 0.03),
      pickup: 85 * (1 + greed * 0.32 + farmRad) * (1 + farmGreed),
      trailDmg: (8 + trail * 4) * dmgMul,
      trailSlow: 0.4 + trail * 0.06,
      mineDmg: (36 + mine * 14) * dmgMul,
      mineR: 62 + mine * 10,
      tongueDmg: (18 + tongue * 9) * dmgMul,
      tongueRange: 160 + tongue * 28,
      flyCount: Math.min(9, 2 + flies),
      flyDmg: (5.5 + flies * 3) * dmgMul,
      flyOrbit: 46 + flies * 9 + size * 5,
      xpMul,
      dashCd,
      leech: abilityLvl("leech") * 0.035,
      thorn: abilityLvl("thorn") * 8 * dmgMul,
      sporeDmg: (10 + abilityLvl("spore") * 5) * dmgMul,
      quakeDmg: (22 + abilityLvl("quake") * 10) * dmgMul,
      orbitDmg: (8 + abilityLvl("orbit") * 5) * dmgMul,
      echoDmg: (10 + abilityLvl("echo") * 6) * dmgMul,
    };
  }

  function spawnObstacles() {
    const list = [];
    for (let i = 0; i < 56; i++) {
      const x = rand(140, MAP.w - 140);
      const y = rand(140, MAP.h - 140);
      if (Math.hypot(x - MAP.w / 2, y - MAP.h / 2) < 220) continue;
      list.push({
        x,
        y,
        r: rand(24, 44),
        kind: Math.random() < 0.5 ? "stump" : "rock",
        rot: rand(0, Math.PI),
      });
    }
    return list;
  }

  function spawnDecor() {
    const list = [];
    for (let i = 0; i < 120; i++) {
      list.push({
        x: rand(40, MAP.w - 40),
        y: rand(40, MAP.h - 40),
        kind: pick(["reed", "lily", "mush", "bubble"]),
        s: rand(0.7, 1.4),
        a: rand(0, Math.PI * 2),
      });
    }
    return list;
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
    ent.x = clamp(ent.x, r + 8, MAP.w - r - 8);
    ent.y = clamp(ent.y, r + 8, MAP.h - r - 8);
  }

  const ENEMY = {
    grub: { name: "Bog Grub", hp: 14, speed: 78, dmg: 7, r: 13, xp: 2, slime: 1, color: "#6ecf6a" },
    dog: { name: "Hound", hp: 20, speed: 165, dmg: 9, r: 14, xp: 3, slime: 1, color: "#d2a56a" },
    hunter: { name: "Hunter", hp: 78, speed: 58, dmg: 14, r: 17, xp: 7, slime: 3, color: "#9a6340" },
    shooter: {
      name: "Gunner",
      hp: 32,
      speed: 62,
      dmg: 7,
      r: 15,
      xp: 5,
      slime: 2,
      color: "#6a7ea0",
      ranged: true,
      range: 280,
      shootCd: 1.45,
    },
    toxic: { name: "Bile Blob", hp: 38, speed: 80, dmg: 11, r: 15, xp: 5, slime: 2, color: "#c8d24a", deathPuddle: true },
    spore: { name: "Spore Sac", hp: 45, speed: 70, dmg: 10, r: 16, xp: 6, slime: 2, color: "#88a060", deathPuddle: true },
    brute: { name: "Bog Brute", hp: 140, speed: 48, dmg: 20, r: 22, xp: 10, slime: 4, color: "#6a4030" },
    wisp: { name: "Ruin Wisp", hp: 28, speed: 130, dmg: 12, r: 12, xp: 6, slime: 2, color: "#9ad0ff", ranged: true, range: 300, shootCd: 1.2 },
  };

  function spawnEnemy(type, x, y) {
    const def = ENEMY[type];
    if (!def) return spawnEnemy("grub", x, y);
    const z = currentZone();
    const hard = save.hardMode ? 1.35 : 1;
    const scale = (1 + state.time / 220) * z.hpMul * hard;
    const e = {
      type,
      x,
      y,
      r: def.r,
      hp: def.hp * scale,
      maxHp: def.hp * scale,
      speed: def.speed * z.spdMul * (save.hardMode ? 1.08 : 1),
      dmg: def.dmg * z.dmgMul * hard,
      xp: def.xp,
      slime: def.slime,
      color: def.color,
      cd: rand(0.15, 0.9),
      slow: 1,
      flash: 0,
      bob: rand(0, Math.PI * 2),
      boss: false,
    };
    state.enemies.push(e);
    return e;
  }

  function spawnAroundPlayer(type, distMin = 420, distMax = 620) {
    const p = state.player;
    for (let i = 0; i < 10; i++) {
      const a = rand(0, Math.PI * 2);
      const d = rand(distMin, distMax);
      const x = clamp(p.x + Math.cos(a) * d, 50, MAP.w - 50);
      const y = clamp(p.y + Math.sin(a) * d, 50, MAP.h - 50);
      if (Math.hypot(x - p.x, y - p.y) > 300) return spawnEnemy(type, x, y);
    }
    return spawnEnemy(type, p.x + 450, p.y);
  }

  function chooseEnemyType() {
    const z = currentZone();
    const t = state.time;
    const pool = [];
    z.enemies.forEach((type, i) => {
      const gate = i * 12;
      if (t >= gate || type === "grub" || type === "dog") pool.push(type);
      if (t > 40 && (type === "hunter" || type === "dog")) pool.push(type);
      if (t > 70) pool.push(type);
    });
    return pick(pool.length ? pool : ["grub"]);
  }

  function spawnBoss() {
    if (state.bossSpawned) return;
    state.bossSpawned = true;
    const p = state.player;
    const z = currentZone();
    const hard = save.hardMode ? 1.4 : 1;
    const a = rand(0, Math.PI * 2);
    const hp = (900 + z.id * 280) * z.hpMul * hard * (z.endless ? 1 + state.time / 200 : 1);
    const boss = {
      type: "boss",
      name: z.boss,
      x: clamp(p.x + Math.cos(a) * 520, 100, MAP.w - 100),
      y: clamp(p.y + Math.sin(a) * 520, 100, MAP.h - 100),
      r: 34 + z.id * 2,
      hp,
      maxHp: hp,
      speed: 48 + z.id * 2,
      dmg: 18 + z.id * 3,
      xp: 40 + z.id * 12,
      slime: 40 + z.id * 10,
      color: "#3a2a1a",
      cd: 1,
      slow: 1,
      flash: 0,
      bob: 0,
      boss: true,
      spotlightA: 0,
      summonCd: Math.max(2.2, 3.2 - z.id * 0.15),
      zoneId: z.id,
    };
    state.enemies.push(boss);
    state.boss = boss;
    shake(10);
    flash("boss", 0.22);
    SFX.boss();
    showBossBanner(z.boss);
    toast(`${z.boss} enters the fight!`);
  }

  // ---------- FX ----------
  function addParticle(x, y, color, life, vx, vy, size = 3) {
    state.particles.push({ x, y, color, life, max: life, vx, vy, size });
  }
  function burst(x, y, color, n = 10, speed = 160) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, Math.PI * 2);
      const s = rand(speed * 0.3, speed);
      addParticle(x, y, color, rand(0.25, 0.75), Math.cos(a) * s, Math.sin(a) * s, rand(2, 6));
    }
  }
  function ring(x, y, color, r = 40) {
    state.rings.push({ x, y, color, r, life: 0.35, max: 0.35 });
  }
  function floatText(x, y, text, color = "#8cff6e") {
    state.floats.push({ x, y: y - 10, text, color, life: 0.85 });
  }

  function hurtEnemy(e, dmg, knock = 0, from = null) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.flash = 0.1;
    if (knock && from) {
      const n = norm(e.x - from.x, e.y - from.y);
      e.x += n.x * knock;
      e.y += n.y * knock;
    }
    if (dmg >= 3) {
      SFX.hit();
      if (Math.random() < 0.55) floatText(e.x, e.y - e.r, `${Math.round(dmg)}`, "#d8ffb0");
    }
    if (e.hp <= 0) killEnemy(e);
  }

  function killEnemy(e) {
    e.hp = 0;
    state.killed++;
    state.combo++;
    state.comboT = 1.6;
    SFX.kill();
    hitstop(e.boss ? 0.12 : 0.035);
    burst(e.x, e.y, e.color, 14, 200);
    ring(e.x, e.y, e.color, e.r * 2.2);
    ripple(e.x, e.y, "rgba(180,220,140,0.4)");
    if (state.combo === 5 || state.combo === 10 || state.combo === 20 || state.combo === 35) {
      SFX.combo(state.combo);
      toast(`COMBO x${state.combo}!`);
    }
    dropLoot(e);
    if (ENEMY[e.type]?.deathPuddle) {
      state.puddles.push({
        x: e.x,
        y: e.y,
        r: 46,
        life: 4.5,
        dmg: 11,
        enemy: true,
        color: "rgba(180,170,40,0.32)",
      });
    }
    if (e.boss) {
      state.won = true;
      save.bossKills = (save.bossKills || 0) + 1;
      shake(16);
      flash("level", 0.25);
      SFX.win();
      endRun(true);
    }
  }

  function dropLoot(e) {
    const n = e.slime || 1;
    const comboBonus = state.combo >= 8 ? 1 : 0;
    for (let i = 0; i < n + comboBonus; i++) {
      state.pickups.push({
        x: e.x + rand(-14, 14),
        y: e.y + rand(-14, 14),
        r: 8,
        value: 1,
        xp: Math.ceil((e.xp || 2) / n),
        magnet: false,
        bob: rand(0, 10),
      });
    }
    if (Math.random() < 0.05) {
      state.pickups.push({
        x: e.x,
        y: e.y,
        r: 11,
        value: 6,
        xp: 10,
        magnet: false,
        rare: true,
        bob: 0,
      });
    }
  }

  function hurtPlayer(dmg) {
    const p = state.player;
    if (p.inv > 0 || p.dashT > 0 || state.mode !== "run") return;
    const st = playerStats();
    const dealt = Math.max(1, dmg * st.damageTaken);
    p.hp -= dealt;
    p.inv = 0.65;
    p.hitFlash = 0.22;
    shake(7);
    flash("hurt", 0.14);
    SFX.hurt();
    hitstop(0.05);
    burst(p.x, p.y, "#ff6b4a", 8);
    state.combo = 0;
    if (st.thorn > 0) {
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) < 90 + e.r) hurtEnemy(e, st.thorn, 10, p);
      }
      ring(p.x, p.y, "rgba(120,200,80,0.5)", 50);
    }
    if (p.hp <= 0) {
      p.hp = 0;
      endRun(false);
    }
  }

  function tryDash() {
    const p = state.player;
    if (!dashPressed) return;
    dashPressed = false;
    if (p.dashCd > 0 || p.dashT > 0) return;
    let dx = moveInput.x;
    let dy = moveInput.y;
    if (dx === 0 && dy === 0) {
      dx = Math.cos(p.facing);
      dy = Math.sin(p.facing);
    }
    const n = norm(dx, dy);
    p.dashDir = n;
    p.dashT = 0.16;
    p.dashCd = playerStats().dashCd;
    p.inv = Math.max(p.inv, 0.28);
    burst(p.x, p.y, "#8cff6e", 10, 120);
    ring(p.x, p.y, "rgba(140,255,110,0.5)", 30);
    ripple(p.x, p.y);
    SFX.dash();
  }

  function gainXp(amount) {
    const p = state.player;
    p.xp += amount;
    let gained = 0;
    while (p.xp >= p.xpNext) {
      p.xp -= p.xpNext;
      p.level++;
      p.xpNext = Math.floor(8 + p.level * 5.5 + p.level * p.level * 0.45);
      gained++;
    }
    if (gained > 0) {
      state.levelQueue += gained;
      SFX.level();
      flash("level", 0.16);
      shake(4);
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
      if (!ab.always) {
        const unlocked = save.unlockedAbilities.includes(id) || id === "size" || id === "speed";
        if (!unlocked && !owned[id]) continue;
      }
      const lvl = owned[id] || 0;
      if (lvl >= ab.max) continue;
      let w = lvl === 0 ? 1.35 : 1;
      if (save.buildings.hut >= 2 && ["tongue", "armor", "mine", "trail", "flies"].includes(id)) w += 0.3;
      // nudge toward synergies already owned
      if (owned.trail && (id === "mine" || id === "tongue" || id === "speed")) w += 0.35;
      if (owned.flies && (id === "size" || id === "trail")) w += 0.35;
      if (owned.mine && id === "tongue") w += 0.25;
      pool.push({ id, w });
    }
    if (!pool.length) return [{ id: "spit", next: Math.min(5, (owned.spit || 1) + 1) }];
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
        <div class="lvl">${choice.next <= 1 ? "New ability" : "Level " + choice.next}</div>
        <div class="desc">${ab.desc(choice.next)}</div>
        <div class="synergy">${ab.synergy || ""}</div>
      `;
      btn.addEventListener("click", () => pickUpgrade(choice.id));
      grid.appendChild(btn);
    });
  }

  function pickUpgrade(id) {
    const p = state.player;
    p.abilities[id] = (p.abilities[id] || 0) + 1;
    if (id === "size") {
      const ratio = p.hp / p.maxHp;
      p.maxHp = 110 * (1 + save.buildings.totem * 0.18) * (1 + abilityLvl("size") * 0.16);
      p.hp = Math.min(p.maxHp, p.maxHp * ratio + 16);
      p.r = playerStats().radius;
    }
    if (id === "armor") p.hp = Math.min(p.maxHp, p.hp + 14);
    updateAbilityIcons();
    SFX.upgrade();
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

  function maybeSpawnChest() {
    const p = state.player;
    const a = rand(0, Math.PI * 2);
    const d = rand(240, 400);
    state.pickups.push({
      x: clamp(p.x + Math.cos(a) * d, 70, MAP.w - 70),
      y: clamp(p.y + Math.sin(a) * d, 70, MAP.h - 70),
      r: 15,
      value: 10,
      xp: 18,
      chest: true,
      magnet: false,
      bob: 0,
    });
    toast("A chest washed ashore");
  }

  function maybeSpawnEgg() {
    if (state.egg || state.pet) return;
    const chance = 0.6 + (save.buildings.totem >= 3 ? 0.25 : 0);
    if (Math.random() > chance) return;
    const p = state.player;
    const a = rand(0, Math.PI * 2);
    state.egg = {
      x: clamp(p.x + Math.cos(a) * 320, 90, MAP.w - 90),
      y: clamp(p.y + Math.sin(a) * 320, 90, MAP.h - 90),
      r: 20,
      hp: 90,
      maxHp: 90,
      alive: true,
      timer: 24,
    };
    toast("Protect the bog egg!");
  }

  function hatchPet() {
    state.egg = null;
    const petDef = Meta.PETS[Math.max(1, save.pet)] || Meta.PETS[1];
    state.pet = {
      x: state.player.x,
      y: state.player.y,
      r: 13,
      cd: 0,
      bob: 0,
      dmg: petDef.dmg || 12,
      color: petDef.color || "#9dff7a",
    };
    toast(`${petDef.name} hatched!`);
    shake(5);
  }

  // ---------- Run ----------
  function startRun() {
    const z = currentZone();
    if (z.id > save.zoneUnlocked) {
      toast("Zone locked — clear the previous boss");
      return;
    }
    BOSS_AT = z.bossAt;
    state.mode = "run";
    state.time = 0;
    state.enemies = [];
    state.bullets = [];
    state.enemyShots = [];
    state.pickups = [];
    state.mines = [];
    state.puddles = [];
    state.particles = [];
    state.rings = [];
    state.floats = [];
    state.obstacles = spawnObstacles();
    state.decor = spawnDecor();
    state.egg = null;
    state.pet = null;
    state.boss = null;
    state.spawnAcc = 0;
    state.chestAcc = 16;
    state.eventAcc = 28;
    state.killed = 0;
    state.slimeRun = 0;
    state.bossSpawned = false;
    state.won = false;
    state.levelQueue = 0;
    state.combo = 0;
    state.comboT = 0;
    state.shake = 0;
    state.player = makePlayer();
    if (save.pet >= 1 && save.buildings.nest >= 4) {
      const petDef = Meta.PETS[save.pet] || Meta.PETS[1];
      state.pet = {
        x: state.player.x,
        y: state.player.y,
        r: 13,
        cd: 0,
        bob: 0,
        dmg: petDef.dmg || 12,
        color: petDef.color || "#9dff7a",
      };
    }
    state.camera.x = state.player.x - W / 2;
    state.camera.y = state.player.y - H / 2;
    updateAbilityIcons();
    showScreen("run");
    if ($("zone-badge")) $("zone-badge").textContent = z.name + (save.hardMode ? " HARD" : "");
    state.slimeDisplay = 0;
    state.ripples = [];
    state.tipI = 0;
    state.tipT = 12;
    SFX.unlock();
    SFX.ui();
    toast(`${z.name}: survive to ${formatTime(z.bossAt)}`);
  }

  function endRun(won) {
    if (state.mode === "result") return;
    const z = currentZone();
    const keptRatio = won ? 1 : 0.72;
    let gained = Math.floor(state.slimeRun * keptRatio * (save.hardMode ? 1.35 : 1));
    const farm = save.buildings.farm;
    if (farm >= 1) gained += 8 + farm * 6;
    let rareGained = 0;
    if (won) {
      gained += z.reward;
      rareGained += z.rare + (save.hardMode ? 1 : 0);
      save.zoneClears[z.id] = (save.zoneClears[z.id] || 0) + 1;
      if (save.hardMode) save.hardClears[z.id] = (save.hardClears[z.id] || 0) + 1;
      if (z.id < 6) save.zoneUnlocked = Math.max(save.zoneUnlocked, z.id + 1);
    }
    if (z.endless && state.time >= 180) rareGained += 1;
    save.slime += gained;
    save.rare = (save.rare || 0) + rareGained;
    save.runs++;
    save.totalKills = (save.totalKills || 0) + state.killed;
    save.totalSlime = (save.totalSlime || 0) + gained;
    if (typeof save.bestTime !== "object" || save.bestTime === null) save.bestTime = Meta.defaultSave().bestTime;
    save.bestTime[z.id] = Math.max(save.bestTime[z.id] || 0, state.time);
    const rankGain = Math.floor(8 + state.time * 0.35 + state.killed * 0.08 + (won ? 25 : 0));
    const rankUps = Meta.addRankXp(save, rankGain);
    Meta.syncUnlocks(save);
    const ms = Meta.claimMilestones(save);
    persist();

    state.result = { won, gained, rareGained, time: state.time, killed: state.killed, slimeRun: state.slimeRun };
    state.mode = "result";
    $("result-eyebrow").textContent = won ? "zone cleared" : "run over";
    $("result-title").textContent = won ? "Victory!" : "Defeat";
    $("result-text").textContent = won
      ? `${z.boss} down. ${z.id < 6 ? "Next zone unlocked!" : "Endless deepens."}`
      : "You dragged some slime back to camp.";
    $("result-stats").innerHTML = `
      <li><span>Zone</span><span>${z.name}</span></li>
      <li><span>Time</span><span>${formatTime(state.time)}</span></li>
      <li><span>Kills</span><span>${state.killed}</span></li>
      <li><span>Banked</span><span>● ${gained}${rareGained ? ` · ◆ ${rareGained}` : ""}</span></li>
      <li><span>Rank XP</span><span>+${rankGain}${rankUps ? ` · Rank up x${rankUps}!` : ""}</span></li>
    `;
    if ($("result-goal")) $("result-goal").textContent = Meta.nextGoal(save);
    if (ms.length) toast(`Milestone: ${ms[0].label}`);
    if (!won) SFX.lose();
    showScreen("result");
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
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 28);
    if (state.flashT > 0) {
      state.flashT -= dt;
      if (state.flashT <= 0) {
        const el = $("fx-flash");
        if (el) el.classList.add("hidden");
      }
    }
    if (state.mode !== "run") return;

    if (state.hitstop > 0) {
      state.hitstop -= dt;
      updateHud();
      return;
    }

    state.time += dt;
    // coaching tips early in a run
    if (state.tipT > 0) {
      state.tipT -= dt;
      if (state.tipT <= 0 && state.tipI < RUN_TIPS.length && state.time < 70) {
        toast(RUN_TIPS[state.tipI]);
        state.tipI++;
        state.tipT = 18;
      }
    }
    if (state.comboT > 0) {
      state.comboT -= dt;
      if (state.comboT <= 0) state.combo = 0;
    }

    readMove();
    tryDash();
    const p = state.player;
    const st = playerStats();
    p.r = st.radius;
    p.bob += dt * 6;
    p.dashCd = Math.max(0, p.dashCd - dt);

    // dash movement
    if (p.dashT > 0) {
      p.dashT -= dt;
      p.x += p.dashDir.x * 780 * dt;
      p.y += p.dashDir.y * 780 * dt;
      p.trailGhosts.push({ x: p.x, y: p.y, life: 0.25 });
    } else {
      p.x += moveInput.x * st.moveSpeed * dt;
      p.y += moveInput.y * st.moveSpeed * dt;
      if (moveInput.x || moveInput.y) p.facing = Math.atan2(moveInput.y, moveInput.x);
    }
    resolveSolid(p, p.r);
    if ((moveInput.x || moveInput.y) && Math.random() < dt * 3.5) ripple(p.x, p.y + p.r * 0.4);
    if (p.inv > 0) p.inv -= dt;
    if (p.hitFlash > 0) p.hitFlash -= dt;
    p.trailGhosts = p.trailGhosts.filter((g) => {
      g.life -= dt;
      return g.life > 0;
    });

    // poison trail
    if (abilityLvl("trail") > 0) {
      p.trailAcc += dt;
      const interval = Math.max(0.1, 0.24 - abilityLvl("trail") * 0.02);
      if (p.trailAcc >= interval && ((moveInput.x || moveInput.y) || p.dashT > 0)) {
        p.trailAcc = 0;
        state.puddles.push({
          x: p.x,
          y: p.y,
          r: 28 + abilityLvl("trail") * 5,
          life: 2.6 + abilityLvl("trail") * 0.5,
          dmg: st.trailDmg,
          slow: st.trailSlow,
          enemy: false,
          color: "rgba(70,210,90,0.3)",
        });
      }
    }

    // spit
    p.spitCd -= dt;
    if (p.spitCd <= 0) {
      const target = nearestEnemy(p, st.spitRange);
      if (target) {
        const a = angleTo(p, target);
        const spread = abilityLvl("spit") >= 4 ? 0.12 : 0;
        const shots = abilityLvl("spit") >= 5 ? 3 : 1;
        for (let i = 0; i < shots; i++) {
          const ang = a + (shots === 1 ? 0 : (i - 1) * spread);
          state.bullets.push({
            x: p.x + Math.cos(ang) * (p.r * 0.6),
            y: p.y + Math.sin(ang) * (p.r * 0.6),
            vx: Math.cos(ang) * st.spitSpeed,
            vy: Math.sin(ang) * st.spitSpeed,
            r: 7 + abilityLvl("size") * 0.8,
            dmg: st.spitDmg,
            life: 1.05,
          });
        }
        p.spitCd = st.spitRate;
        p.facing = a;
        if (Math.random() < 0.45) SFX.spit();
      }
    }

    // mines
    if (abilityLvl("mine") > 0) {
      p.mineCd -= dt;
      const maxMines = 2 + abilityLvl("mine");
      if (p.mineCd <= 0 && state.mines.filter((m) => !m.dead).length < maxMines) {
        state.mines.push({
          x: p.x + rand(-10, 10),
          y: p.y + rand(-10, 10),
          r: 13,
          arm: 0.35,
          life: 14,
          dmg: st.mineDmg,
          blast: st.mineR,
          dead: false,
          pulse: 0,
        });
        p.mineCd = Math.max(1.2, 2.9 - abilityLvl("mine") * 0.28);
      }
    }

    // tongue
    if (abilityLvl("tongue") > 0) {
      p.tongueCd -= dt;
      if (p.tongueCd <= 0) {
        const t = nearestEnemy(p, st.tongueRange);
        if (t) {
          const pull = 110 + abilityLvl("tongue") * 25;
          const n = norm(p.x - t.x, p.y - t.y);
          t.x += n.x * pull * 0.35;
          t.y += n.y * pull * 0.35;
          hurtEnemy(t, st.tongueDmg, 0, p);
          for (let i = 0; i < 6; i++) {
            const f = i / 5;
            addParticle(p.x + (t.x - p.x) * f, p.y + (t.y - p.y) * f, "#ff9ab0", 0.18, 0, 0, 3.5);
          }
          p.tongueCd = Math.max(0.95, 2.5 - abilityLvl("tongue") * 0.28);
        }
      }
    }

    // flies
    if (abilityLvl("flies") > 0) {
      p.flyAngle += dt * (2.6 + abilityLvl("flies") * 0.4);
      const count = st.flyCount;
      for (let i = 0; i < count; i++) {
        const a = p.flyAngle + (i / count) * Math.PI * 2;
        const fx = p.x + Math.cos(a) * st.flyOrbit;
        const fy = p.y + Math.sin(a) * st.flyOrbit;
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - fx, e.y - fy) < e.r + 12) hurtEnemy(e, st.flyDmg * dt * 3.5, 0, p);
        }
      }
    }

    // pet
    if (state.pet) {
      const pet = state.pet;
      pet.bob += dt * 5;
      pet.x += (p.x - 28 - pet.x) * 4 * dt;
      pet.y += (p.y + 10 - pet.y) * 4 * dt;
      pet.cd -= dt;
      if (pet.cd <= 0) {
        const t = nearestEnemy(pet, 200);
        if (t) {
          hurtEnemy(t, (pet.dmg || 12) + save.buildings.nest * 2, 12, pet);
          burst(t.x, t.y, pet.color || "#9dff7a", 5);
          pet.cd = 0.48;
        }
      }
    }

    // player bullets
    for (const b of state.bullets) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      addParticle(b.x, b.y, "rgba(140,255,110,0.45)", 0.15, 0, 0, b.r * 0.5);
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) < e.r + b.r) {
          hurtEnemy(e, b.dmg, 12, b);
          if (st.leech > 0) state.player.hp = Math.min(state.player.maxHp, state.player.hp + b.dmg * st.leech);
          b.life = 0;
          burst(b.x, b.y, "#8cff6e", 6, 100);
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
      m.pulse += dt * 5;
      if (m.life <= 0) m.dead = true;
      if (m.arm > 0) continue;
      for (const e of state.enemies) {
        if (e.hp <= 0) continue;
        if (Math.hypot(e.x - m.x, e.y - m.y) < e.r + m.r + 10) {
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
        if (Math.hypot(pud.x - p.x, pud.y - p.y) < pud.r + p.r * 0.6) hurtPlayer(pud.dmg * dt);
      } else {
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - pud.x, e.y - pud.y) < e.r + pud.r) {
            e.slow = Math.min(e.slow, pud.slow || 0.45);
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
      e.slow = Math.min(1, e.slow + dt * 0.7);
      e.bob += dt * 4;
      const speed = e.speed * e.slow * (e.boss ? 1 : 1);

      if (e.boss) updateBoss(e, dt);
      else if (ENEMY[e.type]?.ranged) {
        const d = dist(e, p);
        const def = ENEMY[e.type];
        if (d > def.range * 0.72) {
          const n = norm(p.x - e.x, p.y - e.y);
          e.x += n.x * speed * dt;
          e.y += n.y * speed * dt;
        } else if (d < def.range * 0.4) {
          const n = norm(e.x - p.x, e.y - p.y);
          e.x += n.x * speed * dt;
          e.y += n.y * speed * dt;
        }
        e.cd -= dt;
        if (e.cd <= 0 && d < def.range && hasLos(e, p)) {
          const a = angleTo(e, p);
          state.enemyShots.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * 260,
            vy: Math.sin(a) * 260,
            r: 5.5,
            dmg: 11,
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

      if (Math.hypot(e.x - p.x, e.y - p.y) < e.r + p.r * 0.85) {
        hurtPlayer(e.dmg);
        const push = norm(p.x - e.x, p.y - e.y);
        p.x += push.x * 22;
        p.y += push.y * 22;
      }

      if (state.egg?.alive && Math.hypot(e.x - state.egg.x, e.y - state.egg.y) < e.r + state.egg.r) {
        state.egg.hp -= e.dmg * dt * 0.75;
        if (state.egg.hp <= 0) {
          toast("The egg was smashed…");
          burst(state.egg.x, state.egg.y, "#f0b43a", 12);
          state.egg = null;
        }
      }
    }
    state.enemies = state.enemies.filter((e) => e.hp > 0);

    for (const s of state.enemyShots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      if (solidAt(s.x, s.y, s.r)) {
        s.life = 0;
        burst(s.x, s.y, "#ccc", 4, 60);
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
      pk.bob += dt * 4;
      const d = dist(pk, p);
      if (d < st.pickup) pk.magnet = true;
      if (pk.magnet) {
        const n = norm(p.x - pk.x, p.y - pk.y);
        const spd = 360 + (st.pickup - d);
        pk.x += n.x * spd * dt;
        pk.y += n.y * spd * dt;
      }
      if (d < p.r + pk.r + 6) {
        pk.dead = true;
        const mul = 1 + (save.buildings.farm >= 2 ? 0.12 : 0);
        const val = Math.ceil(pk.value * mul);
        state.slimeRun += val;
        SFX.pickup();
        const slimeEl = $("slime-count");
        if (slimeEl) {
          slimeEl.classList.remove("pop");
          void slimeEl.offsetWidth;
          slimeEl.classList.add("pop");
        }
        gainXp(Math.ceil((pk.xp || 1) * st.xpMul));
        if (st.leech > 0 && !pk.chest) p.hp = Math.min(p.maxHp, p.hp + st.leech * 2);
        if (pk.chest) {
          burst(pk.x, pk.y, "#f0b43a", 16, 180);
          floatText(pk.x, pk.y, "Chest!", "#f0b43a");
          p.hp = Math.min(p.maxHp, p.hp + 24);
          shake(4);
          flash("heal", 0.12);
          SFX.upgrade();
        }
      }
    }
    state.pickups = state.pickups.filter((pk) => !pk.dead);

    if (state.egg?.alive) {
      state.egg.timer -= dt;
      if (state.egg.timer <= 0) hatchPet();
    }

    // new abilities: spore / quake / orbit / echo / leech on spit already via stats
    if (abilityLvl("spore") > 0) {
      p.sporeCd = (p.sporeCd || 0) - dt;
      if (p.sporeCd <= 0) {
        p.sporeCd = Math.max(1.4, 3.2 - abilityLvl("spore") * 0.25);
        state.puddles.push({
          x: p.x,
          y: p.y,
          r: 48 + abilityLvl("spore") * 8,
          life: 1.4 + abilityLvl("spore") * 0.2,
          dmg: st.sporeDmg,
          slow: 0.55,
          enemy: false,
          color: "rgba(120,180,90,0.28)",
        });
        ring(p.x, p.y, "rgba(140,200,100,0.45)", 40);
      }
    }
    if (abilityLvl("quake") > 0) {
      p.quakeCd = (p.quakeCd || 0) - dt;
      if (p.quakeCd <= 0) {
        p.quakeCd = Math.max(2.2, 4.5 - abilityLvl("quake") * 0.35);
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - p.x, e.y - p.y) < 130 + abilityLvl("quake") * 15) {
            e.slow = Math.min(e.slow, 0.35);
            hurtEnemy(e, st.quakeDmg, 18, p);
          }
        }
        shake(5);
        ring(p.x, p.y, "rgba(180,140,60,0.55)", 80);
      }
    }
    if (abilityLvl("orbit") > 0) {
      p.orbitAngle = (p.orbitAngle || 0) + dt * (2.2 + abilityLvl("orbit") * 0.35);
      const count = Math.min(6, 2 + abilityLvl("orbit"));
      const orbitR = 58 + abilityLvl("orbit") * 8;
      for (let i = 0; i < count; i++) {
        const a = p.orbitAngle + (i / count) * Math.PI * 2;
        const ox = p.x + Math.cos(a) * orbitR;
        const oy = p.y + Math.sin(a) * orbitR;
        for (const e of state.enemies) {
          if (e.hp <= 0) continue;
          if (Math.hypot(e.x - ox, e.y - oy) < e.r + 12) hurtEnemy(e, st.orbitDmg * dt * 4, 0, p);
        }
      }
    }
    if (abilityLvl("echo") > 0) {
      if (!p.echo) p.echo = { x: p.x - 40, y: p.y, cd: 0 };
      const echo = p.echo;
      echo.x += (p.x - 50 - echo.x) * 3 * dt;
      echo.y += (p.y + 20 - echo.y) * 3 * dt;
      echo.cd -= dt;
      if (echo.cd <= 0) {
        const t = nearestEnemy(echo, 160);
        if (t) {
          hurtEnemy(t, st.echoDmg, 8, echo);
          echo.cd = Math.max(0.35, 0.7 - abilityLvl("echo") * 0.08);
        }
      }
    }

    // spawn
    state.spawnAcc += dt;
    const z = currentZone();
    const spawnEvery = Math.max(0.24, (1.15 - state.time / 160) / z.spawnMul);
    const batch = 1 + Math.floor(state.time / 35) + (save.hardMode ? 1 : 0);
    if (state.spawnAcc >= spawnEvery) {
      state.spawnAcc = 0;
      const cap = Math.floor((45 + state.time / 8) * z.spawnMul);
      if (state.enemies.length < cap) {
        for (let i = 0; i < batch; i++) spawnAroundPlayer(chooseEnemyType());
      }
    }

    state.chestAcc -= dt;
    if (state.chestAcc <= 0) {
      state.chestAcc = rand(20, 32);
      maybeSpawnChest();
    }
    state.eventAcc -= dt;
    if (state.eventAcc <= 0) {
      state.eventAcc = 9999;
      maybeSpawnEgg();
    }
    if (state.time >= BOSS_AT && !state.bossSpawned) spawnBoss();

    // fx
    for (const pt of state.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.95;
      pt.vy *= 0.95;
    }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const r of state.rings) {
      r.life -= dt;
      r.r += 80 * dt;
    }
    state.rings = state.rings.filter((r) => r.life > 0);
    for (const r of state.ripples) {
      r.life -= dt;
      r.r += 55 * dt;
    }
    state.ripples = state.ripples.filter((r) => r.life > 0);
    for (const f of state.floats) {
      f.life -= dt;
      f.y -= 28 * dt;
    }
    state.floats = state.floats.filter((f) => f.life > 0);
    state.slimeDisplay = lerp(state.slimeDisplay, state.slimeRun, Math.min(1, 10 * dt));

    // camera
    const tx = p.x - W / 2;
    const ty = p.y - H / 2;
    state.camera.x += (tx - state.camera.x) * Math.min(1, 7 * dt);
    state.camera.y += (ty - state.camera.y) * Math.min(1, 7 * dt);
    state.camera.x = clamp(state.camera.x, 0, MAP.w - W);
    state.camera.y = clamp(state.camera.y, 0, MAP.h - H);

    updateHud();
  }

  function explodeMine(m) {
    m.dead = true;
    burst(m.x, m.y, "#f0b43a", 22, 240);
    ring(m.x, m.y, "rgba(240,180,58,0.7)", m.blast);
    ripple(m.x, m.y, "rgba(240,180,58,0.45)");
    shake(8);
    hitstop(0.05);
    SFX.explode();
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - m.x, e.y - m.y) < m.blast + e.r) hurtEnemy(e, m.dmg, 26, m);
    }
  }

  function updateBoss(e, dt) {
    const p = state.player;
    e.spotlightA += dt * 0.95;
    const n = norm(p.x - e.x, p.y - e.y);
    e.x += n.x * e.speed * e.slow * dt;
    e.y += n.y * e.speed * e.slow * dt;

    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy);
    const pa = Math.atan2(dy, dx);
    let da = Math.abs(pa - e.spotlightA);
    while (da > Math.PI) da = Math.abs(da - Math.PI * 2);
    if (d < 340 && da < 0.32) hurtPlayer(16 * dt);

    e.summonCd -= dt;
    if (e.summonCd <= 0) {
      e.summonCd = 5;
      spawnEnemy("hunter", e.x + rand(-50, 50), e.y + rand(-50, 50));
      spawnEnemy("dog", e.x + rand(-70, 70), e.y + rand(-70, 70));
      toast("The King summons help!");
    }

    e.cd -= dt;
    if (e.cd <= 0) {
      for (let i = 0; i < 6; i++) {
        const a = e.spotlightA + (i - 2.5) * 0.18;
        state.enemyShots.push({
          x: e.x,
          y: e.y,
          vx: Math.cos(a) * 230,
          vy: Math.sin(a) * 230,
          r: 6.5,
          dmg: 13,
          life: 2.3,
        });
      }
      e.cd = 2.0;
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

  function solidAt(x, y, r) {
    for (const o of state.obstacles) {
      if (Math.hypot(o.x - x, o.y - y) < o.r + r) return true;
    }
    return false;
  }

  function hasLos(a, b) {
    for (let i = 1; i < 8; i++) {
      const t = i / 8;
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
    $("level-badge").textContent = `Lv ${p.level}`;
    const sn = $("slime-num");
    if (sn) sn.textContent = `${Math.round(state.slimeDisplay)}`;
    else $("slime-count").innerHTML = `<span class="slime-dot"></span> ${state.slimeRun}`;
    const dashMax = playerStats().dashCd;
    $("dash-fill").style.transform = `scaleY(${1 - clamp(p.dashCd / Math.max(0.75, dashMax), 0, 1)})`;
    // low HP pulse
    const hpWrap = document.querySelector(".bar-wrap.hp");
    if (hpWrap) hpWrap.classList.toggle("pulse", p.hp / p.maxHp < 0.28);
  }

  // ---------- Draw ----------
  function draw() {
    ctx.clearRect(0, 0, W, H);
    if (state.mode === "title" || state.mode === "howto" || state.mode === "base" || state.mode === "result") {
      drawMenuBackdrop();
      return;
    }

    const cam = state.camera;
    const sx = state.shake ? rand(-state.shake, state.shake) : 0;
    const sy = state.shake ? rand(-state.shake, state.shake) : 0;

    ctx.save();
    ctx.translate(-cam.x + sx, -cam.y + sy);

    drawMap();
    drawDecor();
    drawPuddles();
    drawObstacles();
    drawMines();
    drawPickups();
    if (state.egg?.alive) drawEgg(state.egg);
    drawEnemies();
    drawEnemyShots();
    drawBullets();
    if (state.pet) drawPet(state.pet);
    drawPlayer(state.player);
    if (abilityLvl("flies") > 0) drawFlies();
    if (abilityLvl("orbit") > 0) drawOrbit();
    if (abilityLvl("echo") > 0 && state.player.echo) drawEcho(state.player.echo);
    if (state.boss?.hp > 0) drawSpotlight(state.boss);
    drawRipples();
    drawParticles();
    drawRings();
    drawFloats();
    drawVignetteWorld();

    ctx.restore();

    if (state.boss?.hp > 0) drawBossBar();
    if (state.combo >= 5) drawCombo();
  }

  function drawMenuBackdrop() {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.35, 20, W * 0.5, H * 0.5, W * 0.75);
    g.addColorStop(0, "#1c4e38");
    g.addColorStop(0.45, "#0d261c");
    g.addColorStop(1, "#06140f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // soft mushrooms / fireflies
    for (let i = 0; i < 28; i++) {
      const x = (i * 137 + state.time * 18) % W;
      const y = (i * 89 + Math.sin(state.time + i) * 12) % H;
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 10);
      glow.addColorStop(0, i % 2 ? "rgba(240,180,58,0.55)" : "rgba(140,255,110,0.4)");
      glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawMap() {
    const cam = state.camera;
    // base wash
    ctx.fillStyle = "#0e2c24";
    ctx.fillRect(cam.x - 2, cam.y - 2, W + 4, H + 4);

    const step = 72;
    const x0 = Math.floor(cam.x / step) * step - step;
    const y0 = Math.floor(cam.y / step) * step - step;
    for (let y = y0; y < cam.y + H + step * 2; y += step) {
      for (let x = x0; x < cam.x + W + step * 2; x += step) {
        const ix = (x / step) | 0;
        const iy = (y / step) | 0;
        const h = hash(ix, iy);
        const h2 = hash(ix + 3, iy - 2);
        const ox = (h - 0.5) * 28;
        const oy = (h2 - 0.5) * 28;

        if (h < 0.28) {
          const wg = ctx.createRadialGradient(x + 36 + ox, y + 40 + oy, 4, x + 36 + ox, y + 40 + oy, 55);
          wg.addColorStop(0, "rgba(46,120,128,0.55)");
          wg.addColorStop(0.55, "rgba(22,70,78,0.28)");
          wg.addColorStop(1, "rgba(14,44,36,0)");
          ctx.fillStyle = wg;
          ctx.beginPath();
          ctx.ellipse(x + 36 + ox, y + 42 + oy, 52 + h * 18, 30 + h2 * 12, h, 0, Math.PI * 2);
          ctx.fill();
        } else if (h > 0.62) {
          const mg = ctx.createRadialGradient(x + 30 + ox, y + 34 + oy, 2, x + 30 + ox, y + 34 + oy, 48);
          mg.addColorStop(0, h > 0.85 ? "rgba(52,130,78,0.55)" : "rgba(34,96,64,0.4)");
          mg.addColorStop(1, "rgba(14,44,36,0)");
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.ellipse(x + 30 + ox, y + 34 + oy, 44 + h * 16, 28 + h2 * 10, h2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(18,58,46,${0.18 + h * 0.2})`;
          ctx.beginPath();
          ctx.ellipse(x + 34 + ox, y + 36 + oy, 38, 24, h, 0, Math.PI * 2);
          ctx.fill();
        }

        // soft mud speckles
        if (h2 > 0.75) {
          ctx.fillStyle = "rgba(8,28,22,0.35)";
          ctx.beginPath();
          ctx.arc(x + 20 + ox, y + 50 + oy, 3 + h * 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.strokeStyle = "rgba(140,255,110,0.05)";
    ctx.lineWidth = 12;
    ctx.strokeRect(8, 8, MAP.w - 16, MAP.h - 16);
  }

  function drawDecor() {
    const cam = state.camera;
    for (const d of state.decor) {
      if (d.x < cam.x - 40 || d.x > cam.x + W + 40 || d.y < cam.y - 40 || d.y > cam.y + H + 40) continue;
      if (d.kind === "reed") {
        ctx.strokeStyle = "#2a6b40";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.quadraticCurveTo(d.x + Math.sin(state.time + d.a) * 4, d.y - 18 * d.s, d.x, d.y - 28 * d.s);
        ctx.stroke();
      } else if (d.kind === "lily") {
        ctx.fillStyle = "rgba(50,120,70,0.55)";
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, 12 * d.s, 7 * d.s, d.a, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(240,180,58,0.7)";
        ctx.beginPath();
        ctx.arc(d.x, d.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (d.kind === "mush") {
        ctx.fillStyle = "#3a2818";
        ctx.fillRect(d.x - 2, d.y - 4, 4, 8);
        const glow = ctx.createRadialGradient(d.x, d.y - 8, 0, d.x, d.y - 8, 12);
        glow.addColorStop(0, "rgba(240,180,58,0.85)");
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(d.x, d.y - 8, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#f0b43a";
        ctx.beginPath();
        ctx.ellipse(d.x, d.y - 8, 8 * d.s, 5 * d.s, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = `rgba(160,220,200,${0.15 + Math.sin(state.time * 3 + d.a) * 0.1})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y - Math.sin(state.time * 2 + d.a) * 6, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawObstacles() {
    for (const o of state.obstacles) {
      // shadow
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(o.x, o.y + o.r * 0.55, o.r * 0.95, o.r * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();

      if (o.kind === "stump") {
        const g = ctx.createRadialGradient(o.x - 6, o.y - 6, 4, o.x, o.y, o.r);
        g.addColorStop(0, "#7a5230");
        g.addColorStop(1, "#3a2414");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#2f6b45";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(90,60,30,0.5)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 0.35, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.fillStyle = "#5a6570";
        ctx.beginPath();
        ctx.moveTo(o.x + Math.cos(o.rot) * o.r, o.y + Math.sin(o.rot) * o.r * 0.7);
        ctx.lineTo(o.x + Math.cos(o.rot + 2.2) * o.r, o.y + Math.sin(o.rot + 2.2) * o.r * 0.7);
        ctx.lineTo(o.x + Math.cos(o.rot + 4.1) * o.r, o.y + Math.sin(o.rot + 4.1) * o.r * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(200,210,220,0.25)";
        ctx.beginPath();
        ctx.arc(o.x - 4, o.y - 6, o.r * 0.25, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawPuddles() {
    for (const pud of state.puddles) {
      const alpha = clamp(pud.life / 2, 0.15, 0.55);
      ctx.beginPath();
      ctx.fillStyle = pud.color.replace(/[\d.]+\)$/, `${alpha})`);
      ctx.ellipse(pud.x, pud.y, pud.r, pud.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pud.enemy ? "rgba(200,180,40,0.35)" : "rgba(100,255,120,0.35)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawMines() {
    for (const m of state.mines) {
      if (m.dead) continue;
      ctx.fillStyle = "rgba(0,0,0,0.25)";
      ctx.beginPath();
      ctx.ellipse(m.x, m.y + 8, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      // stem
      ctx.fillStyle = "#3a2818";
      ctx.fillRect(m.x - 3, m.y - 4, 6, 12);
      // cap
      const pulse = m.arm > 0 ? 0 : 1 + Math.sin(m.pulse) * 0.08;
      const g = ctx.createRadialGradient(m.x - 3, m.y - 10, 2, m.x, m.y - 8, 16);
      g.addColorStop(0, m.arm > 0 ? "#c4a060" : "#ffe08a");
      g.addColorStop(1, m.arm > 0 ? "#7a5020" : "#e09030");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(m.x, m.y - 8, 14 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
      ctx.fill();
      if (m.arm <= 0) {
        ctx.strokeStyle = "rgba(240,180,58,0.3)";
        ctx.beginPath();
        ctx.arc(m.x, m.y, 18 + Math.sin(m.pulse) * 3, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawPickups() {
    for (const pk of state.pickups) {
      const by = Math.sin(pk.bob) * 3;
      if (pk.chest) {
        ctx.fillStyle = "rgba(0,0,0,0.25)";
        ctx.beginPath();
        ctx.ellipse(pk.x, pk.y + 10, 14, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#8a5520";
        ctx.fillRect(pk.x - 13, pk.y - 6 + by, 26, 16);
        ctx.fillStyle = "#f0b43a";
        ctx.fillRect(pk.x - 13, pk.y - 12 + by, 26, 8);
        ctx.fillStyle = "#ffe08a";
        ctx.beginPath();
        ctx.arc(pk.x, pk.y - 2 + by, 3.5, 0, Math.PI * 2);
        ctx.fill();
        const glow = ctx.createRadialGradient(pk.x, pk.y + by, 0, pk.x, pk.y + by, 28);
        glow.addColorStop(0, "rgba(240,180,58,0.25)");
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y + by, 28, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const glow = ctx.createRadialGradient(pk.x, pk.y + by, 0, pk.x, pk.y + by, pk.r * 2.5);
        glow.addColorStop(0, pk.rare ? "rgba(240,180,58,0.55)" : "rgba(140,255,110,0.45)");
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y + by, pk.r * 2.5, 0, Math.PI * 2);
        ctx.fill();
        const g = ctx.createRadialGradient(pk.x - 2, pk.y - 2 + by, 1, pk.x, pk.y + by, pk.r);
        g.addColorStop(0, pk.rare ? "#ffe08a" : "#d8ffb0");
        g.addColorStop(1, pk.rare ? "#e09030" : "#3db85a");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pk.x, pk.y + by, pk.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawEgg(egg) {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(egg.x, egg.y + 14, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(egg.x - 4, egg.y - 6, 2, egg.x, egg.y, egg.r);
    g.addColorStop(0, "#f2ffe0");
    g.addColorStop(1, "#9dcc7a");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(egg.x, egg.y, egg.r * 0.82, egg.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#8cff6e";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "rgba(0,0,0,0.5)";
    ctx.fillRect(egg.x - 20, egg.y - 34, 40, 6);
    ctx.fillStyle = "#f0b43a";
    ctx.fillRect(egg.x - 20, egg.y - 34, 40 * (egg.hp / egg.maxHp), 6);
    ctx.fillStyle = "rgba(228,245,216,0.9)";
    ctx.font = "700 12px Russo One, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.ceil(egg.timer)}s`, egg.x, egg.y + 36);
  }

  function drawEnemies() {
    for (const e of state.enemies) {
      if (e.boss) {
        drawBoss(e);
        continue;
      }
      const bob = Math.sin(e.bob) * 2;
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      ctx.ellipse(e.x, e.y + e.r * 0.7, e.r * 0.9, e.r * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(e.x, e.y + bob);
      const col = e.flash > 0 ? "#ffffff" : e.color;

      if (e.type === "dog") {
        const fur = ctx.createRadialGradient(-4, -4, 2, 0, 0, e.r * 1.4);
        fur.addColorStop(0, e.flash > 0 ? "#fff" : "#e8c090");
        fur.addColorStop(1, col);
        ctx.fillStyle = fur;
        ctx.beginPath();
        ctx.ellipse(0, 0, e.r * 1.3, e.r * 0.78, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(e.r * 0.8, -2, 7, 0, Math.PI * 2);
        ctx.fill();
        // ears
        ctx.beginPath();
        ctx.moveTo(e.r * 0.35, -9);
        ctx.lineTo(e.r * 0.5, -18);
        ctx.lineTo(e.r * 0.72, -8);
        ctx.fill();
        ctx.fillStyle = "#2a1810";
        ctx.beginPath();
        ctx.arc(e.r * 1.0, -4, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.moveTo(e.r * 1.15, 0);
        ctx.lineTo(e.r * 1.35, 2);
        ctx.lineTo(e.r * 1.15, 4);
        ctx.fill();
      } else if (e.type === "hunter") {
        const coat = ctx.createLinearGradient(-e.r, -e.r, e.r, e.r);
        coat.addColorStop(0, e.flash > 0 ? "#fff" : "#c48455");
        coat.addColorStop(1, "#5a3018");
        ctx.fillStyle = coat;
        roundRect(-e.r * 0.9, -e.r * 0.95, e.r * 1.8, e.r * 1.95, 6);
        ctx.fill();
        ctx.fillStyle = "#1e1810";
        ctx.fillRect(-6, -e.r - 11, 12, 13);
        ctx.fillStyle = "#e0b88a";
        ctx.beginPath();
        ctx.arc(0, -e.r + 5, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2a1810";
        ctx.beginPath();
        ctx.arc(-3, -e.r + 4, 1.6, 0, Math.PI * 2);
        ctx.arc(3, -e.r + 4, 1.6, 0, Math.PI * 2);
        ctx.fill();
        // rifle
        ctx.strokeStyle = "#2a2a2a";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(6, 2);
        ctx.lineTo(e.r + 12, -2);
        ctx.stroke();
      } else if (e.type === "shooter") {
        const coat = ctx.createRadialGradient(-3, -3, 2, 0, 0, e.r);
        coat.addColorStop(0, e.flash > 0 ? "#fff" : "#9aaccc");
        coat.addColorStop(1, col);
        ctx.fillStyle = coat;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#e0b88a";
        ctx.beginPath();
        ctx.arc(0, -2, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#1a2030";
        ctx.fillRect(-7, -10, 14, 4);
        ctx.strokeStyle = "#e8eef5";
        ctx.lineWidth = 4;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(5, 2);
        ctx.lineTo(e.r + 16, 2);
        ctx.stroke();
        ctx.fillStyle = "#f0b43a";
        ctx.beginPath();
        ctx.arc(e.r + 16, 2, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === "brute") {
        const body = ctx.createRadialGradient(-4, -4, 2, 0, 0, e.r);
        body.addColorStop(0, e.flash > 0 ? "#fff" : "#a07050");
        body.addColorStop(1, col);
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#2a1810";
        ctx.fillRect(-8, -e.r - 6, 16, 10);
      } else if (e.type === "wisp") {
        const aura = ctx.createRadialGradient(0, 0, 2, 0, 0, e.r + 10);
        aura.addColorStop(0, "rgba(180,220,255,0.8)");
        aura.addColorStop(1, "rgba(100,160,220,0.1)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, e.r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === "spore") {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(200,220,120,0.5)";
        for (let i = 0; i < 5; i++) {
          const a = i * 1.2 + e.bob;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * e.r * 0.5, Math.sin(a) * e.r * 0.5, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (e.type === "toxic") {
        const aura = ctx.createRadialGradient(0, 0, e.r * 0.3, 0, 0, e.r + 14);
        aura.addColorStop(0, "rgba(220,230,80,0.15)");
        aura.addColorStop(1, "rgba(180,190,40,0.4)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, e.r + 12 + Math.sin(e.bob * 2) * 3, 0, Math.PI * 2);
        ctx.fill();
        const blob = ctx.createRadialGradient(-4, -5, 2, 0, 0, e.r);
        blob.addColorStop(0, e.flash > 0 ? "#fff" : "#f0f090");
        blob.addColorStop(1, col);
        ctx.fillStyle = blob;
        ctx.beginPath();
        ctx.arc(0, 0, e.r, 0, Math.PI * 2);
        ctx.fill();
        // drips
        ctx.beginPath();
        ctx.ellipse(-6, e.r * 0.7, 3, 5, 0, 0, Math.PI * 2);
        ctx.ellipse(5, e.r * 0.55, 2.5, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#3a4010";
        ctx.beginPath();
        ctx.arc(-3, -2, 2.2, 0, Math.PI * 2);
        ctx.arc(5, -1, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // grub segments
        const body = ctx.createRadialGradient(-4, -3, 2, 0, 0, e.r * 1.2);
        body.addColorStop(0, e.flash > 0 ? "#fff" : "#b8ef9a");
        body.addColorStop(1, col);
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.ellipse(-6, 3, e.r * 0.7, e.r * 0.55, 0, 0, Math.PI * 2);
        ctx.ellipse(2, 2, e.r * 0.85, e.r * 0.65, 0, 0, Math.PI * 2);
        ctx.ellipse(e.r * 0.45, 1, e.r * 0.55, e.r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#163018";
        ctx.beginPath();
        ctx.arc(e.r * 0.55, -2, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(20,60,30,0.35)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(-2, 2, e.r * 0.45, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
      ctx.restore();

      if (e.hp < e.maxHp) {
        ctx.fillStyle = "rgba(0,0,0,0.45)";
        ctx.fillRect(e.x - 14, e.y - e.r - 12, 28, 4);
        ctx.fillStyle = "#ff6b4a";
        ctx.fillRect(e.x - 14, e.y - e.r - 12, 28 * clamp(e.hp / e.maxHp, 0, 1), 4);
      }
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBoss(e) {
    const bob = Math.sin(state.time * 3) * 2;
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(e.x, e.y + 28, 46, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(e.x, e.y + bob);
    // boat
    const boat = ctx.createLinearGradient(-40, 0, 40, 0);
    boat.addColorStop(0, "#3a2414");
    boat.addColorStop(0.5, e.flash > 0 ? "#fff" : "#6a4226");
    boat.addColorStop(1, "#2a1810");
    ctx.fillStyle = boat;
    ctx.beginPath();
    ctx.ellipse(0, 14, 46, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    // cabin
    ctx.fillStyle = "#222";
    ctx.fillRect(-12, -30, 24, 34);
    // lamp
    const lamp = ctx.createRadialGradient(0, -36, 0, 0, -36, 16);
    lamp.addColorStop(0, "rgba(255,230,120,0.9)");
    lamp.addColorStop(1, "transparent");
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(0, -36, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#f0b43a";
    ctx.beginPath();
    ctx.arc(0, -34, 7, 0, Math.PI * 2);
    ctx.fill();
    // hunter
    ctx.fillStyle = "#c4a06a";
    ctx.beginPath();
    ctx.arc(0, -8, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#5a3a22";
    ctx.fillRect(-10, 2, 20, 16);
    ctx.restore();
  }

  function drawSpotlight(boss) {
    ctx.save();
    ctx.translate(boss.x, boss.y);
    ctx.rotate(boss.spotlightA);
    const grd = ctx.createRadialGradient(0, 0, 8, 200, 0, 340);
    grd.addColorStop(0, "rgba(255, 230, 120, 0.32)");
    grd.addColorStop(1, "rgba(255, 230, 120, 0)");
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(340, -95);
    ctx.lineTo(340, 95);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBossBar() {
    const e = state.boss;
    const bw = 420;
    const x = (W - bw) / 2;
    const y = 58;
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    roundRectPath(x, y, bw, 18, 8);
    ctx.fill();
    ctx.fillStyle = "#ff6b4a";
    roundRectPath(x, y, bw * (e.hp / e.maxHp), 18, 8);
    ctx.fill();
    ctx.strokeStyle = "rgba(240,180,58,0.65)";
    ctx.lineWidth = 2;
    roundRectPath(x, y, bw, 18, 8);
    ctx.stroke();
    ctx.fillStyle = "#e4f5d8";
    ctx.font = "400 13px Russo One, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(e.name || "Boss", W / 2, y - 8);
  }

  function roundRectPath(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawCombo() {
    ctx.fillStyle = "rgba(240,180,58,0.95)";
    ctx.font = "400 22px Russo One, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`COMBO x${state.combo}`, W / 2, H - 56);
  }

  function drawEnemyShots() {
    for (const s of state.enemyShots) {
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 2);
      g.addColorStop(0, "#ffe08a");
      g.addColorStop(1, "rgba(240,160,60,0.2)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f0c070";
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBullets() {
    for (const b of state.bullets) {
      const g = ctx.createRadialGradient(b.x - 2, b.y - 2, 0, b.x, b.y, b.r * 1.8);
      g.addColorStop(0, "#e8ffc8");
      g.addColorStop(0.5, "#8cff6e");
      g.addColorStop(1, "rgba(60,180,90,0.15)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlayer(p) {
    if (!p) return;
    // dash ghosts
    for (const g of p.trailGhosts) {
      ctx.globalAlpha = clamp(g.life / 0.25, 0, 0.35);
      ctx.fillStyle = "#8cff6e";
      ctx.beginPath();
      ctx.ellipse(g.x, g.y, p.r * 1.05, p.r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    const bob = Math.sin(p.bob) * 2.5;
    ctx.fillStyle = "rgba(0,0,0,0.3)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + p.r * 0.75, p.r * 1.05, p.r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(p.facing * 0.15);

    const flash = p.hitFlash > 0 || (p.inv > 0 && ((state.time * 22) | 0) % 2 === 0);
    const body = ctx.createRadialGradient(-6, -8, 4, 0, 0, p.r * 1.3);
    body.addColorStop(0, flash ? "#f2ffe0" : "#b8ff8a");
    body.addColorStop(0.55, flash ? "#d0f0c0" : "#3db85a");
    body.addColorStop(1, "#1a6a38");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, p.r * 1.2, p.r, 0, 0, Math.PI * 2);
    ctx.fill();

    // belly shine
    ctx.fillStyle = "rgba(220,255,180,0.35)";
    ctx.beginPath();
    ctx.ellipse(-4, 2, p.r * 0.55, p.r * 0.4, -0.3, 0, Math.PI * 2);
    ctx.fill();

    // eyes
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.ellipse(p.r * 0.35, -5, 5.5, 6.5, 0, 0, Math.PI * 2);
    ctx.ellipse(p.r * 0.7, 2, 4.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0a1c10";
    ctx.beginPath();
    ctx.arc(p.r * 0.45, -4, 2.6, 0, Math.PI * 2);
    ctx.arc(p.r * 0.78, 3, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(p.r * 0.55, -5.5, 1, 0, Math.PI * 2);
    ctx.fill();

    // smile / mouth
    ctx.strokeStyle = "#145028";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.r * 0.55, 8, 5, 0.15, Math.PI - 0.15);
    ctx.stroke();

    // drip
    ctx.fillStyle = "rgba(140,255,110,0.7)";
    ctx.beginPath();
    ctx.ellipse(-p.r * 0.55, p.r * 0.55 + Math.sin(p.bob * 1.5) * 2, 4, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    if (abilityLvl("armor") > 0) {
      ctx.strokeStyle = `rgba(120, 70, 35, ${0.4 + abilityLvl("armor") * 0.1})`;
      ctx.lineWidth = 3 + abilityLvl("armor") * 0.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r + 8, p.r + 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawFlies() {
    const p = state.player;
    const st = playerStats();
    for (let i = 0; i < st.flyCount; i++) {
      const a = p.flyAngle + (i / st.flyCount) * Math.PI * 2;
      const fx = p.x + Math.cos(a) * st.flyOrbit;
      const fy = p.y + Math.sin(a) * st.flyOrbit;
      ctx.fillStyle = "rgba(140,255,110,0.2)";
      ctx.beginPath();
      ctx.arc(fx, fy, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a2a18";
      ctx.beginPath();
      ctx.arc(fx, fy, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(200,255,180,0.55)";
      ctx.beginPath();
      ctx.ellipse(fx - 4, fy - 1, 6, 2.5, a, 0, Math.PI * 2);
      ctx.ellipse(fx + 4, fy + 1, 6, 2.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawOrbit() {
    const p = state.player;
    const count = Math.min(6, 2 + abilityLvl("orbit"));
    const orbitR = 58 + abilityLvl("orbit") * 8;
    for (let i = 0; i < count; i++) {
      const a = (p.orbitAngle || 0) + (i / count) * Math.PI * 2;
      const ox = p.x + Math.cos(a) * orbitR;
      const oy = p.y + Math.sin(a) * orbitR;
      ctx.fillStyle = "#d8d0c0";
      ctx.beginPath();
      ctx.ellipse(ox, oy, 7, 3.5, a, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#000";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function drawEcho(echo) {
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "#4a8a58";
    ctx.beginPath();
    ctx.ellipse(echo.x, echo.y, 14, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  function drawPet(pet) {
    const bob = Math.sin(pet.bob) * 3;
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(pet.x, pet.y + 12, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(pet.x - 3, pet.y - 3 + bob, 2, pet.x, pet.y + bob, pet.r);
    g.addColorStop(0, "#d8ffb0");
    g.addColorStop(1, "#4cb86a");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(pet.x, pet.y + bob, pet.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#0a1c10";
    ctx.beginPath();
    ctx.arc(pet.x - 4, pet.y - 2 + bob, 2.2, 0, Math.PI * 2);
    ctx.arc(pet.x + 4, pet.y - 2 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRipples() {
    for (const r of state.ripples) {
      ctx.globalAlpha = clamp(r.life / 0.45, 0, 1) * 0.55;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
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

  function drawRings() {
    for (const r of state.rings) {
      ctx.globalAlpha = clamp(r.life / r.max, 0, 1) * 0.7;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawFloats() {
    ctx.font = "400 15px Russo One, sans-serif";
    ctx.textAlign = "center";
    for (const f of state.floats) {
      ctx.globalAlpha = clamp(f.life / 0.85, 0, 1);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  function drawVignetteWorld() {
    // subtle fog near camera edges drawn in screen space later if needed
  }

  // ---------- Base UI ----------
  function renderZones() {
    const strip = $("zone-strip");
    if (!strip) return;
    strip.innerHTML = "";
    Meta.ZONES.forEach((z) => {
      const locked = z.id > save.zoneUnlocked;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `zone-chip${locked ? " locked" : ""}${save.selectedZone === z.id ? " selected" : ""}${
        (save.zoneClears[z.id] || 0) > 0 ? " cleared" : ""
      }`;
      btn.innerHTML = `<span class="zn">Z${z.id}</span>${z.short}${
        (save.zoneClears[z.id] || 0) > 0 ? " ✓" : locked ? " 🔒" : ""
      }`;
      btn.addEventListener("click", () => {
        if (locked) {
          toast(z.id === save.zoneUnlocked + 1 ? "Clear previous zone boss first" : "Zone locked");
          return;
        }
        save.selectedZone = z.id;
        persist();
        renderBase();
      });
      strip.appendChild(btn);
    });
  }

  function renderBase() {
    Meta.syncUnlocks(save);
    $("base-title").textContent = Meta.baseTitle(save);
    if ($("rank-line")) {
      $("rank-line").textContent = `Rank ${save.rank} · ${save.rankXp}/${Meta.rankXpNeeded(save.rank)} XP`;
    }
    $("base-slime").innerHTML = `<span class="slime-dot"></span> ${save.slime}`;
    if ($("base-rare")) $("base-rare").textContent = `◆ ${save.rare || 0}`;
    if ($("goal-banner")) $("goal-banner").textContent = Meta.nextGoal(save);
    renderZones();

    $("viz-hut").classList.toggle("unlocked", save.buildings.hut > 0);
    $("viz-farm").classList.toggle("unlocked", save.buildings.farm > 0);
    $("viz-totem").classList.toggle("unlocked", save.buildings.totem > 0);
    if ($("viz-forge")) $("viz-forge").classList.toggle("unlocked", save.buildings.forge > 0);
    if ($("viz-nest")) $("viz-nest").classList.toggle("unlocked", save.buildings.nest > 0);
    $("viz-mush").classList.toggle("lit", save.buildings.farm > 0 || save.buildings.totem > 0);
    $("viz-critters").classList.toggle("alive", save.buildings.hut > 0 || save.buildings.nest > 0);
    $("viz-bridge").classList.toggle(
      "show",
      Object.values(save.buildings).reduce((a, b) => a + b, 0) >= 4
    );

    const hardWrap = $("hard-wrap");
    if (hardWrap) {
      hardWrap.classList.toggle("hidden", save.zoneUnlocked < 3);
      const hm = $("hard-mode");
      if (hm) hm.checked = !!save.hardMode;
    }

    document.querySelectorAll("#base-tabs .tab").forEach((t) => {
      t.classList.toggle("active", t.getAttribute("data-tab") === baseTab);
    });

    const grid = $("build-grid");
    grid.innerHTML = "";
    if (baseTab === "build") renderBuildTab(grid);
    else if (baseTab === "gear") renderGearTab(grid);
    else if (baseTab === "nest") renderNestTab(grid);
    else renderMilestonesTab(grid);

    const z = currentZone();
    $("btn-start-run").textContent = `Start · ${z.short}`;
  }

  function renderBuildTab(grid) {
    Object.entries(BUILDINGS).forEach(([id, b]) => {
      const locked = b.unlockZone && save.zoneUnlocked < b.unlockZone;
      const lvl = save.buildings[id] || 0;
      const maxed = lvl >= b.max;
      const cost = maxed ? 0 : b.costs[lvl];
      const card = document.createElement("div");
      card.className = "build-card";
      card.innerHTML = `
        <h3>${b.icon} ${b.name}</h3>
        <p>${locked ? `Unlocks after zone ${b.unlockZone}` : b.desc(lvl)}</p>
        <div class="meta">
          <span>Lv ${lvl}/${b.max}</span>
          <button class="btn ${maxed || locked ? "ghost" : "primary"}" type="button" data-build="${id}" ${
            maxed || locked || save.slime < cost ? "disabled" : ""
          }>
            ${locked ? "Locked" : maxed ? "Maxed" : `Build · ${cost}`}
          </button>
        </div>
      `;
      grid.appendChild(card);
    });
    grid.querySelectorAll("[data-build]").forEach((btn) => {
      btn.addEventListener("click", () => buyBuilding(btn.getAttribute("data-build")));
    });
  }

  function renderGearTab(grid) {
    if (save.buildings.forge < 1) {
      grid.innerHTML = `<div class="build-card"><h3>⚒️ Junk Forge required</h3><p>Build the forge (unlocks in Deep Mire) to upgrade Shell, Charm, and Boots.</p></div>`;
      return;
    }
    const cap = Meta.gearCap(save);
    Object.entries(Meta.GEAR).forEach(([id, g]) => {
      const lvl = save.gear[id] || 0;
      const maxed = lvl >= cap;
      let cost = g.cost(lvl);
      if (save.buildings.forge >= 3) cost = Math.floor(cost * 0.85);
      const useRare = save.buildings.forge >= 5 && lvl >= 6;
      const canBuy = useRare ? save.rare >= Math.ceil(cost / 40) && save.slime >= Math.floor(cost * 0.5) : save.slime >= cost;
      const card = document.createElement("div");
      card.className = "build-card";
      card.innerHTML = `
        <h3>${g.icon} ${g.name}</h3>
        <p>${g.desc(lvl)}${maxed ? "" : `<br>Next: ${g.desc(lvl + 1)}`}</p>
        <div class="meta">
          <span>Lv ${lvl}/${cap}</span>
          <button class="btn ${maxed ? "ghost" : "primary"}" type="button" data-gear="${id}" ${maxed || !canBuy ? "disabled" : ""}>
            ${maxed ? "Maxed" : useRare ? `Upgrade · ${Math.floor(cost * 0.5)} + ◆${Math.ceil(cost / 40)}` : `Upgrade · ${cost}`}
          </button>
        </div>
      `;
      grid.appendChild(card);
    });
    grid.querySelectorAll("[data-gear]").forEach((btn) => {
      btn.addEventListener("click", () => buyGear(btn.getAttribute("data-gear")));
    });
  }

  function renderNestTab(grid) {
    if (save.buildings.nest < 1) {
      grid.innerHTML = `<div class="build-card"><h3>🪺 Creature Nest required</h3><p>Build the nest to raise pets that join your runs.</p></div>`;
      return;
    }
    Meta.PETS.filter((p) => p.id > 0).forEach((pet) => {
      const unlocked = save.pet >= pet.id;
      const card = document.createElement("div");
      card.className = "build-card";
      card.innerHTML = `
        <h3>${unlocked ? "✓" : "○"} ${pet.name}</h3>
        <p>${unlocked ? `Active companion · ~${pet.dmg} dmg` : `Requires Nest Lv ${pet.need}`}</p>
        <div class="meta"><span>${unlocked ? "Unlocked" : "Locked"}</span></div>
      `;
      grid.appendChild(card);
    });
  }

  function renderMilestonesTab(grid) {
    const ul = document.createElement("ul");
    ul.className = "milestone-list";
    Meta.MILESTONES.forEach((m) => {
      const done = save.milestones.includes(m.id);
      const li = document.createElement("li");
      li.className = done ? "done" : "";
      li.innerHTML = `<span>${done ? "✓" : "○"} ${m.label}</span><span class="rew">●${m.reward}${m.rare ? ` ◆${m.rare}` : ""}</span>`;
      ul.appendChild(li);
    });
    grid.appendChild(ul);
  }

  function buyBuilding(id) {
    const b = BUILDINGS[id];
    if (!b) return;
    if (b.unlockZone && save.zoneUnlocked < b.unlockZone) return;
    const lvl = save.buildings[id] || 0;
    if (lvl >= b.max) return;
    const cost = b.costs[lvl];
    if (save.slime < cost) return;
    save.slime -= cost;
    save.buildings[id]++;
    Meta.syncUnlocks(save);
    Meta.claimMilestones(save);
    persist();
    renderBase();
    SFX.upgrade();
    toast(`${b.name} upgraded!`);
  }

  function buyGear(id) {
    const g = Meta.GEAR[id];
    const lvl = save.gear[id] || 0;
    const cap = Meta.gearCap(save);
    if (lvl >= cap) return;
    let cost = g.cost(lvl);
    if (save.buildings.forge >= 3) cost = Math.floor(cost * 0.85);
    const useRare = save.buildings.forge >= 5 && lvl >= 6;
    if (useRare) {
      const rareCost = Math.ceil(cost / 40);
      const slimeCost = Math.floor(cost * 0.5);
      if (save.rare < rareCost || save.slime < slimeCost) return;
      save.rare -= rareCost;
      save.slime -= slimeCost;
    } else {
      if (save.slime < cost) return;
      save.slime -= cost;
    }
    save.gear[id]++;
    Meta.claimMilestones(save);
    persist();
    renderBase();
    SFX.upgrade();
    toast(`${g.name} → Lv ${save.gear[id]}`);
  }

  function goBase() {
    const idle = Meta.collectIdle(save);
    Meta.syncUnlocks(save);
    Meta.claimMilestones(save);
    persist();
    state.mode = "base";
    renderBase();
    showScreen("base");
    if (idle.slime > 0 || idle.rare > 0) {
      toast(`Farm yielded ●${idle.slime}${idle.rare ? ` ◆${idle.rare}` : ""}`);
    }
  }

  // ---------- Loop ----------
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    // keep menu backdrop alive
    if (state.mode !== "run" && state.mode !== "levelup" && state.mode !== "pause") {
      state.time += dt;
    }
    update(dt);
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---------- Wire UI ----------
  const unlockAudio = () => SFX.unlock();
  window.addEventListener("pointerdown", unlockAudio, { once: true });
  window.addEventListener("keydown", unlockAudio, { once: true });

  $("btn-play").addEventListener("click", () => {
    SFX.ui();
    goBase();
  });
  $("btn-howto").addEventListener("click", () => {
    SFX.ui();
    state.mode = "howto";
    showScreen("howto");
  });
  $("btn-howto-back").addEventListener("click", () => {
    SFX.ui();
    state.mode = "title";
    showScreen("title");
  });
  $("btn-start-run").addEventListener("click", startRun);
  $("btn-base-menu").addEventListener("click", () => {
    SFX.ui();
    state.mode = "title";
    showScreen("title");
  });
  $("btn-pause").addEventListener("click", togglePause);
  if ($("btn-mute")) {
    $("btn-mute").addEventListener("click", () => {
      const m = SFX.toggleMute();
      $("btn-mute").textContent = m ? "🔇" : "🔊";
    });
  }
  $("btn-resume").addEventListener("click", () => {
    state.mode = "run";
    showScreen("run");
  });
  $("btn-abandon").addEventListener("click", () => endRun(false));
  $("btn-to-base").addEventListener("click", goBase);
  $("btn-retry").addEventListener("click", startRun);

  document.querySelectorAll("#base-tabs .tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      baseTab = tab.getAttribute("data-tab");
      renderBase();
    });
  });
  if ($("hard-mode")) {
    $("hard-mode").addEventListener("change", (e) => {
      save.hardMode = !!e.target.checked;
      persist();
    });
  }

  Meta.syncUnlocks(save);
  showScreen("title");
  state.mode = "title";
})();
