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
      if ($("btn-mute")) $("btn-mute").textContent = m ? "OFF" : "SND";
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
    worldTip: "",
    worldTipT: 0,
    slimeDisplay: 0,
  };

  const RUN_TIPS = [
    "KEEP MOVING — packs hate a still King!",
    "DASH THROUGH PACKS — invincible mid-dash.",
    "HIDE BEHIND STUMPS from gunner shots.",
    "TRAIL + MINES = kite into BOOM.",
    "CHESTS HEAL — risk the detour!",
    "COMBOS DROP EXTRA SLIME — keep the chain!",
  ];

  const TITLE_LINES = [
    "Spit slime. Beat the boss. Grow the camp.",
    "Think like a puddle. Strike like a king.",
    "One more run. The bog remembers.",
    "Mud, spit, glory. In that order.",
  ];

  function refreshDailyUI() {
    Meta.tickLogin(save);
    const streakEl = $("streak-label");
    const dailyEl = $("daily-label");
    const btn = $("btn-daily");
    if (streakEl) streakEl.textContent = `Streak ${save.streak || 1}`;
    const amt = Meta.dailyRewardAmount(save);
    if (dailyEl) {
      dailyEl.textContent = save.dailyClaimed
        ? `Claimed · come back tomorrow`
        : `Daily +${amt} slime${(save.streak || 0) >= 7 ? " + Rare" : ""}`;
    }
    if (btn) {
      btn.disabled = !!save.dailyClaimed;
      btn.textContent = save.dailyClaimed ? "DONE" : "CLAIM";
    }
    const dq = $("daily-quests");
    if (dq) {
      const p = Meta.dailyQuestProgress(save);
      dq.innerHTML = `
        <div class="daily-quest${p.kills.cur >= p.kills.need ? " done" : ""}"><span class="dq-title">Kill ${p.kills.need}</span>${Math.min(p.kills.cur, p.kills.need)}/${p.kills.need}</div>
        <div class="daily-quest${p.runs.cur >= p.runs.need ? " done" : ""}"><span class="dq-title">Runs ${p.runs.need}</span>${Math.min(p.runs.cur, p.runs.need)}/${p.runs.need}</div>
        <div class="daily-quest${p.slime.cur >= p.slime.need ? " done" : ""}"><span class="dq-title">Bank ${p.slime.need}</span>${Math.min(p.slime.cur, p.slime.need)}/${p.slime.need}</div>
        ${
          p.done && !p.claimed
            ? `<button id="btn-claim-quests" class="btn gold" type="button">Claim quests · 80 + Rare</button>`
            : p.claimed
              ? `<div class="daily-quest done" style="grid-column:1/-1;text-align:center">Daily quests claimed</div>`
              : ""
        }
      `;
      const cq = $("btn-claim-quests");
      if (cq) {
        cq.addEventListener("click", () => {
          const r = Meta.claimDailyQuests(save);
          if (!r) return;
          persist();
          refreshDailyUI();
          renderBase();
          toast(`Quests done! +${r.slime} slime + ${r.rare} Rare`);
          SFX.upgrade();
        });
      }
    }
  }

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
    el.classList.remove("pop");
    void el.offsetWidth;
    el.classList.add("pop");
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
        kind: pick([
          "reed", "reed", "lily", "lily", "mush", "bubble", "bubble",
          "willow", "oak", "treeMush",
        ]),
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
    if (typeof starBurst === "function") starBurst(e.x, e.y, e.boss ? "#ffd23a" : "#7dff4a", e.boss ? 16 : 7);
    if (state.combo === 5 || state.combo === 10 || state.combo === 20 || state.combo === 35) {
      SFX.combo(state.combo);
      toast(`COMBO x${state.combo}!`);
      shake(4 + state.combo * 0.15);
      ring(e.x, e.y, "#ffd23a", 40 + state.combo);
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
      save.bossKills = (save.bossKills || 0) + 1;
      shake(16);
      flash("level", 0.25);
      const z = currentZone();
      // Endless: wave clear — keep playing, next Horror later
      if (z.endless) {
        SFX.win();
        state.boss = null;
        state.bossSpawned = false;
        state.wave = (state.wave || 0) + 1;
        BOSS_AT = state.time + 75;
        const waveBonus = 25 + state.wave * 12;
        state.slimeRun += waveBonus;
        floatText(e.x, e.y - 40, `WAVE ${state.wave} +${waveBonus}`, "#ffd23a");
        toast(`Wave ${state.wave} cleared — next Horror at ${formatTime(BOSS_AT)}`);
        // First Horror clear counts as "clearing" Endless for camp goals / zone chip
        if ((save.zoneClears[z.id] || 0) < 1) {
          save.zoneClears[z.id] = 1;
          if (save.hardMode) save.hardClears[z.id] = (save.hardClears[z.id] || 0) + 1;
        } else {
          save.zoneClears[z.id] = (save.zoneClears[z.id] || 0) + 1;
          if (save.hardMode) save.hardClears[z.id] = (save.hardClears[z.id] || 0) + 1;
        }
        if (typeof save.bestTime !== "object" || save.bestTime === null) save.bestTime = Meta.defaultSave().bestTime;
        save.bestTime[z.id] = Math.max(save.bestTime[z.id] || 0, state.time);
        const ms = Meta.claimMilestones(save);
        if (ms.length) toast(`Milestone: ${ms[0].label}`);
        persist();
        return;
      }
      state.won = true;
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
      // Vault juice: slam + freeze + shake before result
      shake(18);
      hitstop(0.22);
      flash("hurt", 0.28);
      ring(p.x, p.y, "#ff4a5a", 70);
      if (typeof starBurst === "function") starBurst(p.x, p.y, "#ff8c2a", 14);
      burst(p.x, p.y, "#ff6b4a", 22, 220);
      setTimeout(() => endRun(false), 240);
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
    p.dashT = 0.18;
    p.dashCd = playerStats().dashCd;
    p.inv = Math.max(p.inv, 0.32);
    burst(p.x, p.y, "#8cff6e", 14, 160);
    burst(p.x, p.y, "#fffdf5", 6, 80);
    ring(p.x, p.y, "rgba(140,255,110,0.65)", 36);
    ripple(p.x, p.y);
    shake(3);
    hitstop(0.025);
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
      flash("level", 0.2);
      shake(5);
      hitstop(0.06);
      if (state.player) {
        ring(state.player.x, state.player.y, "#7dff4a", 50);
        starBurst(state.player.x, state.player.y, "#ffd23a", 10);
        floatText(state.player.x, state.player.y - 36, "LEVEL UP!", "#ffd23a");
      }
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
    const title = document.querySelector("#screen-levelup h2");
    if (title) title.textContent = state.player.level <= 2 ? "Pick Your First Power!" : "Pick an Upgrade";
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
    state.wave = 0;
    // Snapshot best before live Endless updates so NEW BEST still works on death
    state.bestAtStart = (save.bestTime && save.bestTime[z.id]) || 0;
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
    state.tipT = 8;
    state.worldTip = "SPIT SLIME · SURVIVE";
    state.worldTipT = 2.8;
    SFX.unlock();
    SFX.ui();
    toast(`${z.name}: survive to ${formatTime(z.bossAt)}`);
  }

  function endRun(won) {
    if (state.mode === "result") return;
    const z = currentZone();
    const prevBest = state.bestAtStart != null ? state.bestAtStart : (save.bestTime && save.bestTime[z.id]) || 0;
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
    const newBest = state.time > prevBest;
    save.bestTime[z.id] = Math.max(save.bestTime[z.id] || 0, state.time);
    Meta.trackDailyRun(save, { kills: state.killed, slime: gained });
    const rankGain = Math.floor(8 + state.time * 0.35 + state.killed * 0.08 + (won ? 25 : 0));
    const rankUps = Meta.addRankXp(save, rankGain);
    Meta.syncUnlocks(save);
    const ms = Meta.claimMilestones(save);
    persist();

    state.result = {
      won,
      gained,
      rareGained,
      time: state.time,
      killed: state.killed,
      slimeRun: state.slimeRun,
      doubled: false,
      newBest,
    };
    state.mode = "result";
    $("result-eyebrow").textContent = won ? "zone cleared" : z.endless ? "endless deepens" : "run over";
    $("result-title").textContent = won ? "Victory!" : z.endless ? "Bog Claims You" : "Defeat";
    $("result-text").textContent = won
      ? `${z.boss} down. ${z.id < 6 ? "Next zone unlocked!" : "Endless deepens."}`
      : z.endless
        ? `Survived ${formatTime(state.time)}${state.wave ? ` · ${state.wave} Horror wave${state.wave > 1 ? "s" : ""}` : ""}. Slime hauled home.`
        : pick([
            "You dragged some slime back to camp.",
            "The bog chewed you up. Try again, King.",
            "Mud in the eyes. PLAY AGAIN.",
          ]);
    $("result-stats").innerHTML = `
      <li><span>Zone</span><span>${z.name}</span></li>
      <li><span>Time</span><span>${formatTime(state.time)}${newBest ? " ★" : ""}</span></li>
      <li><span>Best</span><span>${formatTime(save.bestTime[z.id] || 0)}</span></li>
      ${z.endless ? `<li><span>Horror waves</span><span>${state.wave || 0}</span></li>` : ""}
      <li><span>Kills</span><span>${state.killed}</span></li>
      <li><span>Slime banked</span><span id="result-slime">${gained}${rareGained ? ` + ${rareGained} Rare` : ""}</span></li>
      <li><span>Rank XP</span><span>+${rankGain}${rankUps ? ` · Rank up x${rankUps}!` : ""}</span></li>
    `;
    const nb = $("new-best");
    if (nb) nb.classList.toggle("hidden", !newBest);
    const dbl = $("btn-double");
    if (dbl) {
      dbl.disabled = false;
      dbl.textContent = "×2 SLIME";
      dbl.classList.remove("hidden");
    }
    if ($("result-goal")) $("result-goal").textContent = Meta.nextGoal(save);
    if (ms.length) toast(`Milestone: ${ms[0].label}`);
    if (!won) SFX.lose();
    showScreen("result");
  }

  function doubleSlimeReward() {
    const r = state.result;
    if (!r || r.doubled || state.mode !== "result") return;
    r.doubled = true;
    save.slime += r.gained;
    save.totalSlime = (save.totalSlime || 0) + r.gained;
    Meta.tickLogin(save);
    if (save.dailyQuests) save.dailyQuests.slime = (save.dailyQuests.slime || 0) + r.gained;
    persist();
    const el = $("result-slime");
    if (el) el.textContent = `${r.gained * 2}${r.rareGained ? ` + ${r.rareGained} Rare` : ""} ★`;
    const dbl = $("btn-double");
    if (dbl) {
      dbl.disabled = true;
      dbl.textContent = "DOUBLED!";
    }
    toast(`×2! +${r.gained} slime`);
    SFX.upgrade();
    shake(6);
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
    // Endless: keep bestTime live so Survive 3:00 can claim without dying first
    {
      const zLive = currentZone();
      if (zLive.endless && state.time > (save.bestTime[zLive.id] || 0)) {
        save.bestTime[zLive.id] = state.time;
        if (state.time >= 180 && !(save.milestones || []).includes("endless")) {
          const ms = Meta.claimMilestones(save);
          if (ms.length) {
            toast(`Milestone: ${ms[0].label}`);
            persist();
          }
        }
      }
    }
    // Slice Master–style in-world coaching (not toast chips)
    if (state.worldTipT > 0) state.worldTipT -= dt;
    if (state.tipT > 0) {
      state.tipT -= dt;
      if (state.tipT <= 0 && state.tipI < RUN_TIPS.length && state.time < 70) {
        state.worldTip = RUN_TIPS[state.tipI];
        state.worldTipT = 3.8;
        state.tipI++;
        state.tipT = 16;
        SFX.ui();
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
      p.trailGhosts.push({ x: p.x, y: p.y, life: 0.32 });
      if (Math.random() < 0.5) addParticle(p.x, p.y, "#c8ff90", 0.3, -p.dashDir.x * 40, -p.dashDir.y * 40, 3);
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

    // pickups — snappier magnet (low HP = panic vacuum)
    const magnetR = st.pickup * (p.hp / p.maxHp < 0.3 ? 1.45 : 1);
    for (const pk of state.pickups) {
      pk.bob += dt * 4;
      const d = dist(pk, p);
      if (d < magnetR) pk.magnet = true;
      if (pk.magnet) {
        const n = norm(p.x - pk.x, p.y - pk.y);
        const spd = 420 + (magnetR - d) * 1.4;
        pk.x += n.x * spd * dt;
        pk.y += n.y * spd * dt;
        if (Math.random() < dt * 8) {
          addParticle(pk.x, pk.y, pk.rare ? "#ff8c2a" : "#7dff4a", 0.25, rand(-20, 20), rand(-40, -10), 2);
        }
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
          hitstop(0.08);
          shake(8);
          flash("level", 0.16);
          ring(pk.x, pk.y, "#ffd23a", 55);
          if (typeof starBurst === "function") starBurst(pk.x, pk.y, "#ffd23a", 12);
          burst(pk.x, pk.y, "#f0b43a", 22, 220);
          burst(pk.x, pk.y, "#fff8e0", 10, 90);
          floatText(pk.x, pk.y - 18, "CHEST!", "#ffd23a");
          p.hp = Math.min(p.maxHp, p.hp + 24);
          state.slimeRun += 8;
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

    // camera — slight look-ahead toward move, else facing
    const look = 52;
    const moving = Math.abs(moveInput.x) + Math.abs(moveInput.y) > 0.05;
    const lx = (moving ? moveInput.x : Math.cos(p.facing)) * look;
    const ly = (moving ? moveInput.y : Math.sin(p.facing)) * look;
    const tx = p.x - W / 2 + lx;
    const ty = p.y - H / 2 + ly;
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
    const remain = Math.max(0, BOSS_AT - state.time);
    if (!state.bossSpawned && remain <= 15 && remain > 0) {
      $("timer").textContent = `BOSS ${formatTime(remain)}`;
      $("timer").classList.add("boss-soon");
    } else {
      $("timer").textContent = formatTime(state.time);
      $("timer").classList.remove("boss-soon");
    }
    $("level-badge").textContent = `Lv ${p.level}`;
    const sn = $("slime-num");
    if (sn) sn.textContent = `${Math.round(state.slimeDisplay)}`;
    else $("slime-count").innerHTML = `<span class="slime-dot"></span> ${state.slimeRun}`;
    const dashMax = playerStats().dashCd;
    $("dash-fill").style.transform = `scaleY(${1 - clamp(p.dashCd / Math.max(0.75, dashMax), 0, 1)})`;
    const dashMeter = $("dash-meter");
    if (dashMeter) dashMeter.classList.toggle("ready", p.dashCd <= 0);
    const hpWrap = document.querySelector(".bar-wrap.hp");
    if (hpWrap) hpWrap.classList.toggle("pulse", p.hp / p.maxHp < 0.28);
    const zone = $("zone-badge");
    if (zone) {
      const z = currentZone();
      let label = z.endless && state.wave ? `${z.short} W${state.wave}` : z.short || z.name;
      if (save.hardMode) label += " HARD";
      zone.textContent = label;
    }
  }

  // ---------- Draw (vault visuals: Slice Master grass + Snake.io grid + Capybara outlines) ----------
  const INK = "#101018";

  function inkStroke(lw = 3.5) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
  }

  // Slice Master soft green ground-shadow (not black mush)
  function softShadow(x, y, rx, ry) {
    ctx.fillStyle = "rgba(20, 90, 40, 0.32)";
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHexCell(cx, cy, r, stroke) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i + Math.PI / 6;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  function blob(cx, cy, rx, ry, fill, rot = 0, outline = 3.2) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) inkStroke(outline);
    ctx.restore();
  }

  function starBurst(x, y, color, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 80 + Math.random() * 180;
      state.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.35 + Math.random() * 0.35,
        max: 0.7,
        size: 2 + Math.random() * 3,
        color,
      });
    }
  }

  function drawCuteTree(x, y, s, kind, seed) {
    softShadow(x, y + 3 * s, 14 * s, 5 * s);
    // trunk
    ctx.fillStyle = "#c47838";
    ctx.beginPath();
    ctx.moveTo(x - 4 * s, y);
    ctx.lineTo(x + 4 * s, y);
    ctx.lineTo(x + 3 * s, y - 26 * s);
    ctx.lineTo(x - 3 * s, y - 26 * s);
    ctx.closePath();
    ctx.fill();
    inkStroke(2.8);

    if (kind === "pine") {
      // Slice Master style triangle pines
      for (let i = 0; i < 3; i++) {
        const top = y - (28 + i * 14) * s;
        const w = (18 - i * 2) * s;
        ctx.fillStyle = i % 2 ? "#3adf58" : "#2db028";
        ctx.beginPath();
        ctx.moveTo(x, top - 16 * s);
        ctx.lineTo(x + w, top + 10 * s);
        ctx.lineTo(x - w, top + 10 * s);
        ctx.closePath();
        ctx.fill();
        inkStroke(2.6);
      }
    } else if (kind === "mush") {
      blob(x, y - 32 * s, 22 * s, 14 * s, "#ff6a3a", 0, 3.2);
      blob(x, y - 34 * s, 12 * s, 7 * s, "#ffb040", 0, 2.2);
      for (let i = 0; i < 5; i++) {
        const a = hash(seed, i) * Math.PI * 2;
        blob(x + Math.cos(a) * 10 * s, y - 34 * s + Math.sin(a) * 5 * s, 2.2 * s, 2.2 * s, "#fff8e0", 0, 0);
      }
    } else {
      // round canopy
      const cols = ["#2db028", "#7dff4a", "#3adf58"];
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + seed * 0.1;
        blob(
          x + Math.cos(a) * 8 * s,
          y - 36 * s + Math.sin(a) * 5 * s,
          (12 + (i % 2) * 3) * s,
          (10 + (i % 3)) * s,
          cols[i % cols.length],
          a * 0.1,
          2.8
        );
      }
    }
  }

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

    ctx.restore();

    if (state.boss?.hp > 0) drawBossBar();
    if (state.combo >= 5) drawCombo();
    drawLowHpVignette();
    drawWorldTip();
  }

  function drawLowHpVignette() {
    const p = state.player;
    if (!p || p.hp / p.maxHp >= 0.32) return;
    const t = 1 - p.hp / p.maxHp;
    const pulse = 0.35 + Math.sin(state.time * 6) * 0.1;
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.72);
    g.addColorStop(0, "rgba(255,40,60,0)");
    g.addColorStop(1, `rgba(255,30,50,${0.18 + t * 0.35 * pulse})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  function drawWorldTip() {
    if (state.mode !== "run" || state.worldTipT <= 0 || !state.worldTip) return;
    const a = clamp(state.worldTipT / 0.4, 0, 1) * clamp((3.8 - state.worldTipT) / 0.25, 0, 1);
    const pop = 1 + Math.sin(Math.min(1, 3.8 - state.worldTipT) * Math.PI) * 0.08;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(W / 2, H * 0.26);
    ctx.scale(pop, pop);
    ctx.font = "400 26px Luckiest Guy, sans-serif";
    ctx.textAlign = "center";
    ctx.lineWidth = 7;
    ctx.strokeStyle = INK;
    ctx.fillStyle = "#fffdf5";
    ctx.strokeText(state.worldTip, 0, 0);
    ctx.fillText(state.worldTip, 0, 0);
    ctx.restore();
  }

  function drawMenuBackdrop() {
    // Slice Master title playground: flat sky → neon grass
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#7ed8ff");
    sky.addColorStop(0.45, "#a8ecff");
    sky.addColorStop(0.55, "#5adf58");
    sky.addColorStop(1, "#2db028");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // sun
    ctx.fillStyle = "#ffe566";
    ctx.beginPath();
    ctx.arc(W * 0.82, H * 0.16, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.stroke();

    // fluffy Slice Master clouds
    for (let i = 0; i < 5; i++) {
      const x = ((i * 260 + state.time * 18) % (W + 160)) - 80;
      const y = 50 + (i % 3) * 28;
      blob(x, y, 56, 22, "#fffdf5", 0, 0);
      blob(x + 32, y + 4, 40, 18, "#fffdf5", 0, 0);
      blob(x - 24, y + 6, 28, 14, "#fffdf5", 0, 0);
    }

    // rolling hills + snow caps (Slice Master)
    ctx.fillStyle = "#3adf58";
    ctx.beginPath();
    ctx.moveTo(0, H * 0.55);
    for (let i = 0; i <= 18; i++) {
      const x = (i / 18) * W;
      ctx.lineTo(x, H * 0.55 - 18 - hash(i, 4) * 55);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.fill();
    // snow caps
    for (let i = 1; i < 17; i += 3) {
      const x = (i / 18) * W;
      const y = H * 0.55 - 18 - hash(i, 4) * 55;
      ctx.fillStyle = "#fffdf5";
      ctx.beginPath();
      ctx.moveTo(x - 22, y + 8);
      ctx.lineTo(x, y - 6);
      ctx.lineTo(x + 22, y + 8);
      ctx.closePath();
      ctx.fill();
    }

    // near grass band
    ctx.fillStyle = "#7dff4a";
    ctx.fillRect(0, H * 0.72, W, H * 0.28);
    // grass tile checker (Escape Tsunami / Slice Master readable ground)
    for (let x = 0; x < W; x += 48) {
      for (let y = Math.floor(H * 0.72); y < H; y += 48) {
        if (((x / 48 + y / 48) | 0) % 2 === 0) {
          ctx.fillStyle = "rgba(45, 176, 40, 0.18)";
          ctx.fillRect(x, y, 48, 48);
        }
      }
    }

    drawCuteTree(W * 0.12, H * 0.76, 1.6, "pine", 3);
    drawCuteTree(W * 0.88, H * 0.78, 1.8, "pine", 7);
    drawCuteTree(W * 0.28, H * 0.88, 1.3, "mush", 11);
    drawCuteTree(W * 0.72, H * 0.9, 1.4, "round", 5);

    // Mascot in the flex gap between daily chip and CTAs (scales with canvas height)
    const bx = W * 0.5;
    const by = Math.min(H * 0.42, H * 0.28 + 90) + Math.sin(state.time * 3.2) * 10;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(state.time * 0.35);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffd23a";
    for (let i = 0; i < 16; i++) {
      ctx.rotate(Math.PI / 8);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(10, 110);
      ctx.lineTo(-10, 110);
      ctx.fill();
    }
    ctx.restore();

    softShadow(bx, by + 38, 48, 14);
    const squash = 1 + Math.sin(state.time * 3.2) * 0.07;
    // Shell Shockers / Capybara thick outline body
    blob(bx, by, 48 * squash, 38 / squash, "#7dff4a", 0, 5.5);
    blob(bx - 12, by - 6, 20, 14, "#c8ff90", -0.2, 0);
    // cheek blush
    blob(bx + 8, by + 8, 7, 4, "rgba(255,120,140,0.45)", 0, 0);
    // giant sticker eyes
    blob(bx + 14, by - 10, 12, 14, "#fffdf5", 0, 3.2);
    blob(bx + 32, by + 2, 10, 12, "#fffdf5", 0, 3);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(bx + 16, by - 8, 5, 0, Math.PI * 2);
    ctx.arc(bx + 34, by + 4, 4.2, 0, Math.PI * 2);
    ctx.fill();
    // eye shine
    ctx.fillStyle = "#fffdf5";
    ctx.beginPath();
    ctx.arc(bx + 14, by - 10, 1.8, 0, Math.PI * 2);
    ctx.arc(bx + 32, by + 2, 1.5, 0, Math.PI * 2);
    ctx.fill();
    // smile
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(bx + 18, by + 12, 10, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }

  function drawMap() {
    const cam = state.camera;
    const z = currentZone();
    const pal = z.palette || ["#2db028", "#7dff4a", "#1a8a48"];
    // Slice Master neon grass base (not murky teal)
    ctx.fillStyle = pal[0] || "#2db028";
    ctx.fillRect(cam.x - 2, cam.y - 2, W + 4, H + 4);

    const step = 56;
    const x0 = Math.floor(cam.x / step) * step - step;
    const y0 = Math.floor(cam.y / step) * step - step;
    for (let y = y0; y < cam.y + H + step * 2; y += step) {
      for (let x = x0; x < cam.x + W + step * 2; x += step) {
        const ix = (x / step) | 0;
        const iy = (y / step) | 0;
        const h = hash(ix, iy);
        const h2 = hash(ix + 3, iy - 2);

        // checker grass tiles (Escape Tsunami readability)
        if (((ix + iy) & 1) === 0) {
          ctx.fillStyle = "rgba(255,255,255,0.07)";
          ctx.fillRect(x, y, step, step);
        } else {
          ctx.fillStyle = "rgba(0,0,0,0.05)";
          ctx.fillRect(x, y, step, step);
        }

        // Snake.io soft glow spots
        if (h > 0.92) {
          const grd = ctx.createRadialGradient(x + 28, y + 28, 2, x + 28, y + 28, 36);
          grd.addColorStop(0, "rgba(255,255,255,0.28)");
          grd.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = grd;
          ctx.beginPath();
          ctx.arc(x + 28, y + 28, 36, 0, Math.PI * 2);
          ctx.fill();
        }

        // sparse teal puddles (bog flavor without mudding the whole map)
        if (h < 0.12) {
          blob(x + 28 + (h - 0.5) * 10, y + 30, 22 + h * 20, 12 + h2 * 8, pal[2] || "#1a8a78", 0, 0);
          blob(x + 28, y + 30, 10, 5, "rgba(255,255,255,0.2)", 0, 0);
        } else if (h2 > 0.9) {
          // bright lime patches
          blob(x + 28, y + 28, 18, 10, pal[1] || "#7dff4a", 0, 0);
        }
      }
    }

    // Snake.io honeycomb grid overlay
    const hexR = 28;
    const hexH = hexR * 1.732;
    const hx0 = Math.floor(cam.x / (hexR * 1.5)) * (hexR * 1.5) - hexR * 1.5;
    const hy0 = Math.floor(cam.y / hexH) * hexH - hexH;
    ctx.globalAlpha = 0.22;
    for (let y = hy0; y < cam.y + H + hexH * 2; y += hexH) {
      for (let x = hx0; x < cam.x + W + hexR * 3; x += hexR * 1.5) {
        const row = Math.round(y / hexH);
        const ox = row % 2 === 0 ? 0 : hexR * 0.75;
        drawHexCell(x + ox, y, hexR, "rgba(16,16,24,0.55)");
      }
    }
    ctx.globalAlpha = 1;

    // map border
    ctx.strokeStyle = INK;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, MAP.w - 16, MAP.h - 16);
    ctx.strokeStyle = pal[1] || "#7dff4a";
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, MAP.w - 28, MAP.h - 28);
  }

  function drawDecor() {
    const cam = state.camera;
    for (const d of state.decor) {
      if (d.x < cam.x - 70 || d.x > cam.x + W + 70 || d.y < cam.y - 90 || d.y > cam.y + H + 40) continue;
      if (d.kind === "willow" || d.kind === "oak" || d.kind === "treeMush") {
        const kind = d.kind === "treeMush" ? "mush" : d.kind === "willow" ? "pine" : "round";
        drawCuteTree(d.x, d.y, 0.55 + d.s * 0.4, kind, (d.a * 40) | 0);
      } else if (d.kind === "reed") {
        const sway = Math.sin(state.time + d.a) * 5;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.quadraticCurveTo(d.x + sway, d.y - 16 * d.s, d.x + sway * 0.3, d.y - 32 * d.s);
        ctx.stroke();
        ctx.strokeStyle = "#7dff4a";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      } else if (d.kind === "lily") {
        softShadow(d.x, d.y + 2, 11 * d.s, 4 * d.s);
        blob(d.x, d.y, 13 * d.s, 7 * d.s, "#3adf58", d.a, 2.6);
        blob(d.x, d.y, 3.5, 3.5, "#ffd23a", 0, 2);
      } else if (d.kind === "mush") {
        softShadow(d.x, d.y + 4, 8 * d.s, 3 * d.s);
        ctx.fillStyle = "#c47838";
        ctx.beginPath();
        ctx.rect(d.x - 2.5, d.y - 6, 5, 10);
        ctx.fill();
        inkStroke(2.2);
        blob(d.x, d.y - 10, 10 * d.s, 7 * d.s, "#ff6a3a", 0, 2.8);
      } else {
        ctx.fillStyle = `rgba(255,210,58,${0.5 + Math.sin(state.time * 2.5 + d.a) * 0.3})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y - Math.sin(state.time * 2 + d.a) * 8, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawObstacles() {
    for (const o of state.obstacles) {
      softShadow(o.x, o.y + o.r * 0.55, o.r * 0.95, o.r * 0.38);
      if (o.kind === "stump") {
        ctx.fillStyle = "#c47838";
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
        inkStroke(3.2);
        blob(o.x, o.y, o.r * 0.62, o.r * 0.62, "#3adf58", 0, 2.4);
        blob(o.x, o.y, o.r * 0.32, o.r * 0.32, "#e0b070", 0, 2);
      } else {
        ctx.fillStyle = "#9aa8b8";
        ctx.beginPath();
        ctx.moveTo(o.x + Math.cos(o.rot) * o.r, o.y + Math.sin(o.rot) * o.r * 0.7);
        ctx.lineTo(o.x + Math.cos(o.rot + 2.2) * o.r, o.y + Math.sin(o.rot + 2.2) * o.r * 0.7);
        ctx.lineTo(o.x + Math.cos(o.rot + 4.1) * o.r, o.y + Math.sin(o.rot + 4.1) * o.r * 0.7);
        ctx.closePath();
        ctx.fill();
        inkStroke(3);
        blob(o.x - 3, o.y - 5, o.r * 0.22, o.r * 0.18, "rgba(255,255,255,0.55)", 0, 0);
      }
    }
  }

  function drawPuddles() {
    for (const pud of state.puddles) {
      const alpha = clamp(pud.life / 2, 0.2, 0.55);
      ctx.beginPath();
      ctx.fillStyle = pud.color.replace(/[\d.]+\)$/, `${alpha})`);
      ctx.ellipse(pud.x, pud.y, pud.r, pud.r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = pud.enemy ? "rgba(255,210,58,0.5)" : "rgba(125,255,74,0.5)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  function drawMines() {
    for (const m of state.mines) {
      if (m.dead) continue;
      softShadow(m.x, m.y + 8, 12, 4.5);
      ctx.fillStyle = "#c47838";
      ctx.beginPath();
      ctx.rect(m.x - 3, m.y - 4, 6, 12);
      ctx.fill();
      inkStroke(2);
      const pulse = m.arm > 0 ? 1 : 1 + Math.sin(m.pulse) * 0.1;
      blob(m.x, m.y - 8, 14 * pulse, 9 * pulse, m.arm > 0 ? "#c4a060" : "#ff8c2a", 0, 3);
      if (m.arm <= 0) {
        ctx.strokeStyle = "rgba(255,140,42,0.45)";
        ctx.lineWidth = 2.5;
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
        softShadow(pk.x, pk.y + 10, 14, 4.5);
        ctx.fillStyle = "#c47838";
        roundRect(pk.x - 14, pk.y - 6 + by, 28, 16, 5);
        ctx.fill();
        inkStroke(2.8);
        ctx.fillStyle = "#ffd23a";
        roundRect(pk.x - 14, pk.y - 14 + by, 28, 10, 5);
        ctx.fill();
        inkStroke(2.5);
        blob(pk.x, pk.y - 2 + by, 4, 4, "#fff8e0", 0, 2);
      } else {
        blob(pk.x, pk.y + by, pk.r * 1.9, pk.r * 1.9, pk.rare ? "rgba(255,140,42,0.25)" : "rgba(125,255,74,0.22)", 0, 0);
        blob(pk.x, pk.y + by, pk.r, pk.r, pk.rare ? "#ff8c2a" : "#7dff4a", 0, 2.8);
        blob(pk.x - 2, pk.y - 2 + by, pk.r * 0.4, pk.r * 0.4, pk.rare ? "#ffd23a" : "#d8ffb0", 0, 0);
      }
    }
  }

  function drawEgg(egg) {
    softShadow(egg.x, egg.y + 14, 16, 5);
    blob(egg.x, egg.y, egg.r * 0.82, egg.r, "#c8ff90", 0, 3.2);
    blob(egg.x - 3, egg.y - 4, egg.r * 0.4, egg.r * 0.45, "#f2ffe0", 0, 0);
    ctx.fillStyle = "#2a3a68";
    roundRectPath(egg.x - 20, egg.y - 34, 40, 7, 4);
    ctx.fill();
    ctx.fillStyle = "#ff8c2a";
    roundRectPath(egg.x - 20, egg.y - 34, 40 * (egg.hp / egg.maxHp), 7, 4);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    roundRectPath(egg.x - 20, egg.y - 34, 40, 7, 4);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = "400 13px Luckiest Guy, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(`${Math.ceil(egg.timer)}s`, egg.x, egg.y + 36);
  }

  function drawEnemies() {
    for (const e of state.enemies) {
      if (e.boss) {
        drawBoss(e);
        continue;
      }
      const bob = Math.sin(e.bob) * 2.5;
      softShadow(e.x, e.y + e.r * 0.7, e.r * 0.95, e.r * 0.34);

      ctx.save();
      ctx.translate(e.x, e.y + bob);
      const col = e.flash > 0 ? "#fffdf5" : e.color;

      if (e.type === "dog") {
        blob(0, 0, e.r * 1.35, e.r * 0.8, col, 0, 3);
        blob(e.r * 0.85, -2, 8, 8, e.flash > 0 ? "#fffdf5" : "#e0b888", 0, 2.4);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(e.r * 0.35, -9);
        ctx.lineTo(e.r * 0.5, -20);
        ctx.lineTo(e.r * 0.75, -8);
        ctx.closePath();
        ctx.fill();
        inkStroke(2.2);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(e.r * 1.05, -4, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === "hunter") {
        ctx.fillStyle = e.flash > 0 ? "#fffdf5" : "#e09050";
        roundRect(-e.r * 0.9, -e.r * 0.95, e.r * 1.8, e.r * 1.95, 10);
        ctx.fill();
        inkStroke(3);
        ctx.fillStyle = INK;
        ctx.fillRect(-7, -e.r - 12, 14, 14);
        blob(0, -e.r + 5, 9, 9, "#ffd9b0", 0, 2.2);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(-3.5, -e.r + 4, 1.8, 0, Math.PI * 2);
        ctx.arc(3.5, -e.r + 4, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(6, 2);
        ctx.lineTo(e.r + 14, -2);
        ctx.stroke();
      } else if (e.type === "shooter") {
        blob(0, 0, e.r, e.r, col, 0, 3);
        blob(0, -2, 7, 7, "#ffd9b0", 0, 2);
        ctx.fillStyle = INK;
        ctx.fillRect(-8, -11, 16, 5);
        ctx.strokeStyle = "#d8e8ff";
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(5, 2);
        ctx.lineTo(e.r + 16, 2);
        ctx.stroke();
        blob(e.r + 16, 2, 3.5, 3.5, "#ffd23a", 0, 2);
      } else if (e.type === "brute") {
        blob(0, 0, e.r, e.r, col, 0, 3.5);
        ctx.fillStyle = INK;
        ctx.fillRect(-9, -e.r - 7, 18, 12);
      } else if (e.type === "wisp") {
        blob(0, 0, e.r + 8, e.r + 8, "rgba(160,210,255,0.3)", 0, 0);
        blob(0, 0, e.r * 0.75, e.r * 0.75, col, 0, 2.5);
      } else if (e.type === "spore") {
        blob(0, 0, e.r, e.r, col, 0, 3);
        for (let i = 0; i < 5; i++) {
          const a = i * 1.2 + e.bob;
          blob(Math.cos(a) * e.r * 0.5, Math.sin(a) * e.r * 0.5, 3.2, 3.2, "#ffd23a", 0, 1.5);
        }
      } else if (e.type === "toxic") {
        blob(0, 0, e.r + 12 + Math.sin(e.bob * 2) * 2, e.r + 12, "rgba(220,230,60,0.28)", 0, 0);
        blob(0, 0, e.r, e.r, col, 0, 3);
        blob(-6, e.r * 0.7, 3.5, 5.5, col, 0, 1.8);
        blob(5, e.r * 0.55, 3, 4.5, col, 0, 1.8);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(-3, -2, 2.4, 0, Math.PI * 2);
        ctx.arc(5, -1, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        blob(-6, 3, e.r * 0.7, e.r * 0.55, col, 0, 2.5);
        blob(2, 2, e.r * 0.85, e.r * 0.65, e.flash > 0 ? "#fffdf5" : "#9aff70", 0, 2.5);
        blob(e.r * 0.45, 1, e.r * 0.55, e.r * 0.5, col, 0, 2.2);
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(e.r * 0.55, -2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (e.hp < e.maxHp) {
        ctx.fillStyle = "rgba(16,16,24,0.4)";
        roundRectPath(e.x - 16, e.y - e.r - 14, 32, 6, 3);
        ctx.fill();
        ctx.fillStyle = "#ff4a5a";
        roundRectPath(e.x - 16, e.y - e.r - 14, 32 * clamp(e.hp / e.maxHp, 0, 1), 6, 3);
        ctx.fill();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        roundRectPath(e.x - 16, e.y - e.r - 14, 32, 6, 3);
        ctx.stroke();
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
    const bob = Math.sin(state.time * 3) * 2.5;
    softShadow(e.x, e.y + 28, 48, 13);
    ctx.save();
    ctx.translate(e.x, e.y + bob);
    ctx.fillStyle = "#c47838";
    ctx.beginPath();
    ctx.ellipse(0, 14, 48, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    inkStroke(3.5);
    blob(0, 10, 30, 9, e.flash > 0 ? "#fffdf5" : "#e0a060", 0, 2.5);
    ctx.fillStyle = "#2a3a68";
    roundRect(-14, -32, 28, 36, 8);
    ctx.fill();
    inkStroke(2.8);
    blob(0, -36, 10, 10, "#ffd23a", 0, 2.8);
    blob(0, -8, 14, 14, "#ffd9b0", 0, 2.8);
    ctx.fillStyle = "#c47838";
    roundRect(-11, 2, 22, 16, 5);
    ctx.fill();
    inkStroke(2.4);
    ctx.restore();
  }

  function drawSpotlight(boss) {
    ctx.save();
    ctx.translate(boss.x, boss.y);
    ctx.rotate(boss.spotlightA);
    const grd = ctx.createRadialGradient(0, 0, 8, 200, 0, 340);
    grd.addColorStop(0, "rgba(255, 230, 120, 0.35)");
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
    const bw = 440;
    const x = (W - bw) / 2;
    const y = 58;
    ctx.fillStyle = "#2a3a68";
    roundRectPath(x, y, bw, 20, 12);
    ctx.fill();
    ctx.fillStyle = "#ff4a5a";
    roundRectPath(x, y, bw * (e.hp / e.maxHp), 20, 12);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    roundRectPath(x, y, bw, 20, 12);
    ctx.stroke();
    ctx.fillStyle = "#fffdf5";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.font = "400 16px Luckiest Guy, sans-serif";
    ctx.textAlign = "center";
    ctx.strokeText(e.name || "Boss", W / 2, y - 10);
    ctx.fillText(e.name || "Boss", W / 2, y - 10);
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
    const scale = 1 + Math.min(0.35, state.combo * 0.012) + Math.sin(state.time * 10) * 0.04;
    ctx.save();
    ctx.translate(W / 2, H - 58);
    ctx.scale(scale, scale);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 6;
    ctx.fillStyle = "#ffd23a";
    ctx.font = "400 28px Luckiest Guy, sans-serif";
    ctx.textAlign = "center";
    ctx.strokeText(`COMBO x${state.combo}`, 0, 0);
    ctx.fillText(`COMBO x${state.combo}`, 0, 0);
    // crown spark for big combos
    if (state.combo >= 10) {
      ctx.fillStyle = "#fffdf5";
      ctx.font = "400 18px Luckiest Guy, sans-serif";
      ctx.strokeText("CROWN", 0, -28);
      ctx.fillText("CROWN", 0, -28);
    }
    ctx.restore();
  }

  function drawEnemyShots() {
    for (const s of state.enemyShots) {
      blob(s.x, s.y, s.r * 1.8, s.r * 1.8, "rgba(255,180,60,0.3)", 0, 0);
      blob(s.x, s.y, s.r, s.r, "#ffd23a", 0, 2.5);
    }
  }

  function drawBullets() {
    for (const b of state.bullets) {
      blob(b.x, b.y, b.r * 1.6, b.r * 1.6, "#7dff4a", 0, 2.2);
      blob(b.x - 1, b.y - 1, b.r * 0.7, b.r * 0.7, "#e8ffc8", 0, 0);
    }
  }

  function drawPlayer(p) {
    if (!p) return;
    for (const g of p.trailGhosts) {
      ctx.globalAlpha = clamp(g.life / 0.25, 0, 0.28);
      blob(g.x, g.y, p.r * 1.05, p.r * 0.9, "#7dff4a", 0, 0);
      ctx.globalAlpha = 1;
    }

    const bob = Math.sin(p.bob) * 2.8;
    softShadow(p.x, p.y + p.r * 0.78, p.r * 1.15, p.r * 0.42);

    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(p.facing * 0.12);

    const flash = p.hitFlash > 0 || (p.inv > 0 && ((state.time * 22) | 0) % 2 === 0);
    const squash = flash ? 1.12 : 1 + Math.sin(p.bob) * 0.05;
    // Capybara clarity: fat body + thick Shell Shockers outline
    blob(0, 0, p.r * 1.3 * squash, p.r * 1.05 / squash, flash ? "#f2ffe0" : "#7dff4a", 0, 5);
    blob(-5, 0, p.r * 0.6, p.r * 0.45, flash ? "#e8ffd0" : "#c8ff90", -0.2, 0);
    blob(6, 8, 6, 3.5, "rgba(255,120,140,0.4)", 0, 0);

    // giant sticker eyes (readable at a glance like Capybara)
    blob(p.r * 0.32, -6, 8, 9.5, "#fffdf5", 0, 3);
    blob(p.r * 0.78, 1, 7, 8, "#fffdf5", 0, 2.8);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(p.r * 0.42, -5, 3.4, 0, Math.PI * 2);
    ctx.arc(p.r * 0.86, 2, 2.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fffdf5";
    ctx.beginPath();
    ctx.arc(p.r * 0.36, -7, 1.4, 0, Math.PI * 2);
    ctx.arc(p.r * 0.8, 0, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(p.r * 0.55, 10, 7, 0.2, Math.PI - 0.2);
    ctx.stroke();

    // little foot
    blob(-p.r * 0.55, p.r * 0.6 + Math.sin(p.bob * 1.5) * 2, 5, 7, "#5adf40", 0, 2.4);

    if (abilityLvl("armor") > 0) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5 + abilityLvl("armor") * 0.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.r + 10, p.r + 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "#ffd23a";
      ctx.lineWidth = 2.5;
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
      blob(fx, fy, 5, 5, "#101018", 0, 0);
      blob(fx - 4, fy - 1, 6, 2.5, "rgba(200,255,180,0.7)", a, 0);
      blob(fx + 4, fy + 1, 6, 2.5, "rgba(200,255,180,0.7)", a, 0);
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
      blob(ox, oy, 8, 4, "#e8e0d0", a, 2.5);
    }
  }

  function drawEcho(echo) {
    ctx.globalAlpha = 0.55;
    blob(echo.x, echo.y, 15, 13, "#4a9a58", 0, 2.5);
    ctx.globalAlpha = 1;
  }

  function drawPet(pet) {
    const bob = Math.sin(pet.bob) * 3;
    softShadow(pet.x, pet.y + 12, 12, 4.5);
    blob(pet.x, pet.y + bob, pet.r, pet.r, "#7dff4a", 0, 2.8);
    blob(pet.x - 2, pet.y - 2 + bob, pet.r * 0.45, pet.r * 0.4, "#c8ff90", 0, 0);
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.arc(pet.x - 4, pet.y - 2 + bob, 2.3, 0, Math.PI * 2);
    ctx.arc(pet.x + 4, pet.y - 2 + bob, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawRipples() {
    for (const r of state.ripples) {
      ctx.globalAlpha = clamp(r.life / 0.45, 0, 1) * 0.55;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 2.5;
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
      ctx.globalAlpha = clamp(r.life / r.max, 0, 1) * 0.75;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawFloats() {
    ctx.font = "400 16px Luckiest Guy, sans-serif";
    ctx.textAlign = "center";
    for (const f of state.floats) {
      ctx.globalAlpha = clamp(f.life / 0.85, 0, 1);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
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
        (save.zoneClears[z.id] || 0) > 0 ? "<br>CLEAR" : locked ? "<br>LOCKED" : ""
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
    if ($("base-rare")) $("base-rare").textContent = `Rare ${save.rare || 0}`;
    if ($("goal-banner")) $("goal-banner").textContent = Meta.nextGoal(save);
    refreshDailyUI();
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
            ${locked ? "Locked" : maxed ? "Maxed" : `Build · ${cost} slime`}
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
            ${maxed ? "Maxed" : useRare ? `Upgrade · ${Math.floor(cost * 0.5)} slime + ${Math.ceil(cost / 40)} Rare` : `Upgrade · ${cost} slime`}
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
        <h3>${unlocked ? "Ready · " : "Locked · "}${pet.name}</h3>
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
      li.innerHTML = `<span>${done ? "Done · " : ""}${m.label}</span><span class="rew">${m.reward} slime${m.rare ? ` + ${m.rare} Rare` : ""}</span>`;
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
      toast(`Farm yielded ${idle.slime} slime${idle.rare ? ` + ${idle.rare} Rare` : ""}`);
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

  // ---------- Wire UI (CrazyGames: Play = instant run) ----------
  const unlockAudio = () => SFX.unlock();
  window.addEventListener("pointerdown", unlockAudio, { once: true });
  window.addEventListener("keydown", unlockAudio, { once: true });

  $("btn-play").addEventListener("click", () => {
    SFX.ui();
    startRun();
  });
  if ($("btn-camp")) {
    $("btn-camp").addEventListener("click", () => {
      SFX.ui();
      goBase();
    });
  }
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
    if ($("title-tagline")) $("title-tagline").textContent = pick(TITLE_LINES);
    refreshDailyUI();
    showScreen("title");
  });
  $("btn-pause").addEventListener("click", togglePause);
  if ($("btn-mute")) {
    $("btn-mute").addEventListener("click", () => {
      const m = SFX.toggleMute();
      $("btn-mute").textContent = m ? "OFF" : "SND";
    });
  }
  $("btn-resume").addEventListener("click", () => {
    state.mode = "run";
    showScreen("run");
  });
  $("btn-abandon").addEventListener("click", () => endRun(false));
  $("btn-to-base").addEventListener("click", goBase);
  $("btn-retry").addEventListener("click", startRun);
  if ($("btn-double")) {
    $("btn-double").addEventListener("click", () => {
      SFX.ui();
      doubleSlimeReward();
    });
  }
  if ($("btn-daily")) {
    $("btn-daily").addEventListener("click", () => {
      const r = Meta.claimDaily(save);
      if (!r) {
        toast("Already claimed today");
        return;
      }
      persist();
      refreshDailyUI();
      toast(`Daily +${r.amount} slime · streak ${r.streak}${r.rareBonus ? " + Rare!" : ""}`);
      SFX.upgrade();
    });
  }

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
  Meta.tickLogin(save);
  persist();
  if ($("title-tagline")) $("title-tagline").textContent = pick(TITLE_LINES);
  refreshDailyUI();
  showScreen("title");
  state.mode = "title";
})();
