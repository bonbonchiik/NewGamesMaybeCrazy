/* Shared meta/progression for Bog King — loaded before game.js */
window.BogMeta = (() => {
  const ZONES = [
    {
      id: 1,
      name: "Bog Edge",
      short: "Edge",
      boss: "Hunter King",
      bossAt: 90,
      hpMul: 1,
      spdMul: 1,
      dmgMul: 1,
      spawnMul: 1,
      reward: 40,
      rare: 0,
      palette: ["#2db028", "#7dff4a", "#1a9aaa"],
      enemies: ["grub", "dog", "hunter", "shooter", "toxic"],
      unlockRank: 1,
    },
    {
      id: 2,
      name: "Deep Mire",
      short: "Mire",
      boss: "Bog Witch",
      bossAt: 100,
      hpMul: 1.25,
      spdMul: 1.05,
      dmgMul: 1.15,
      spawnMul: 1.15,
      reward: 70,
      rare: 1,
      palette: ["#1aa888", "#5dffc8", "#0e7880"],
      enemies: ["grub", "dog", "hunter", "shooter", "toxic", "spore"],
      unlockRank: 1,
    },
    {
      id: 3,
      name: "Hunter Camp",
      short: "Camp",
      boss: "Scout Captain",
      bossAt: 110,
      hpMul: 1.55,
      spdMul: 1.12,
      dmgMul: 1.3,
      spawnMul: 1.25,
      reward: 110,
      rare: 2,
      palette: ["#3adf58", "#ffd23a", "#2db028"],
      enemies: ["dog", "hunter", "shooter", "toxic", "brute", "spore"],
      unlockRank: 3,
    },
    {
      id: 4,
      name: "Sunken Ruins",
      short: "Ruins",
      boss: "Bone Leviathan",
      bossAt: 120,
      hpMul: 1.9,
      spdMul: 1.18,
      dmgMul: 1.45,
      spawnMul: 1.35,
      reward: 160,
      rare: 3,
      palette: ["#4a78c8", "#8ad4ff", "#2a5088"],
      enemies: ["hunter", "shooter", "toxic", "brute", "spore", "wisp"],
      unlockRank: 6,
    },
    {
      id: 5,
      name: "King's Domain",
      short: "Domain",
      boss: "True Bog King",
      bossAt: 130,
      hpMul: 2.4,
      spdMul: 1.25,
      dmgMul: 1.65,
      spawnMul: 1.5,
      reward: 240,
      rare: 5,
      palette: ["#c84878", "#ff8aba", "#882848"],
      enemies: ["dog", "hunter", "shooter", "brute", "spore", "wisp", "toxic"],
      unlockRank: 10,
    },
    {
      id: 6,
      name: "Endless Bog",
      short: "Endless",
      boss: "Endless Horror",
      bossAt: 180,
      hpMul: 2.8,
      spdMul: 1.3,
      dmgMul: 1.8,
      spawnMul: 1.7,
      reward: 80,
      rare: 2,
      endless: true,
      palette: ["#1e6840", "#6dff4a", "#0e4028"],
      enemies: ["grub", "dog", "hunter", "shooter", "toxic", "brute", "spore", "wisp"],
      unlockRank: 12,
    },
  ];

  const BUILDINGS = {
    hut: {
      name: "Shaman Hut",
      icon: "🛖",
      costs: [20, 45, 90, 160, 260, 400],
      max: 6,
      desc(lvl) {
        const tips = [
          "Unlock Sticky Tongue & Mud Armor.",
          "Better rare ability odds.",
          "Start near level 2.",
          "Unlock Spore Cloud.",
          "Unlock Thorn Burst + Leech.",
          "Unlock Echo Clone. Maxed.",
        ];
        return lvl >= 6 ? tips[5] : `Lv ${lvl}/6 → ${tips[lvl]}`;
      },
    },
    farm: {
      name: "Mushroom Farm",
      icon: "🍄",
      costs: [15, 40, 80, 140, 230, 360],
      max: 6,
      desc(lvl) {
        const tips = [
          "+8 slime/run + slow idle slime.",
          "+18 slime/run + faster idle.",
          "+12% gather.",
          "+pickup radius.",
          "Idle rare slime trickle.",
          "Best farm rates. Maxed.",
        ];
        return lvl >= 6 ? tips[5] : `Lv ${lvl}/6 → ${tips[lvl]}`;
      },
    },
    totem: {
      name: "Bog Totem",
      icon: "🗿",
      costs: [25, 55, 100, 180, 300, 450],
      max: 6,
      desc(lvl) {
        const tips = [
          "+12% max HP.",
          "+10% slime damage.",
          "Unlock Greedy Slime.",
          "+dash recharge.",
          "+8% XP gain.",
          "All totem bonuses capped strong. Maxed.",
        ];
        return lvl >= 6 ? tips[5] : `Lv ${lvl}/6 → ${tips[lvl]}`;
      },
    },
    forge: {
      name: "Junk Forge",
      icon: "⚒️",
      costs: [35, 70, 130, 220, 350, 520],
      max: 6,
      unlockZone: 2,
      desc(lvl) {
        const tips = [
          "Open gear upgrades (Shell/Charm/Boots).",
          "Gear level cap +2.",
          "Gear cheaper.",
          "Gear level cap +2.",
          "Rare slime gear discounts.",
          "Max gear power. Maxed.",
        ];
        return lvl >= 6 ? tips[5] : `Lv ${lvl}/6 → ${tips[lvl]}`;
      },
    },
    nest: {
      name: "Creature Nest",
      icon: "🪺",
      costs: [40, 85, 150, 250, 380, 560],
      max: 6,
      unlockZone: 2,
      desc(lvl) {
        const tips = [
          "Bring a tadpole pet on runs.",
          "Stronger pet damage.",
          "Unlock fang pet.",
          "Pet starts with you (no egg wait).",
          "Unlock moss guardian pet.",
          "Dual pet aura. Maxed.",
        ];
        return lvl >= 6 ? tips[5] : `Lv ${lvl}/6 → ${tips[lvl]}`;
      },
    },
  };

  const GEAR = {
    shell: {
      name: "Mud Shell",
      icon: "🛡️",
      desc: (lvl) => `−${Math.min(35, lvl * 3)}% damage taken`,
      cost: (lvl) => 20 + lvl * 18 + lvl * lvl * 3,
    },
    charm: {
      name: "Spit Charm",
      icon: "💍",
      desc: (lvl) => `+${lvl * 6}% damage`,
      cost: (lvl) => 22 + lvl * 20 + lvl * lvl * 3,
    },
    boots: {
      name: "Bog Boots",
      icon: "👢",
      desc: (lvl) => `+${lvl * 4}% move, faster dash`,
      cost: (lvl) => 18 + lvl * 16 + lvl * lvl * 3,
    },
  };

  const PETS = [
    { id: 0, name: "None", need: 0 },
    { id: 1, name: "Tadpole", need: 1, dmg: 12, color: "#9dff7a" },
    { id: 2, name: "Fang Newt", need: 3, dmg: 22, color: "#f0b43a" },
    { id: 3, name: "Moss Guardian", need: 5, dmg: 34, color: "#6bcf45" },
  ];

  const MILESTONES = [
    { id: "first_boss", label: "Beat Bog Edge boss", check: (s) => (s.zoneClears[1] || 0) >= 1, reward: 30, rare: 0 },
    { id: "zone2", label: "Clear Deep Mire", check: (s) => (s.zoneClears[2] || 0) >= 1, reward: 50, rare: 1 },
    { id: "zone3", label: "Clear Hunter Camp", check: (s) => (s.zoneClears[3] || 0) >= 1, reward: 80, rare: 2 },
    { id: "zone4", label: "Clear Sunken Ruins", check: (s) => (s.zoneClears[4] || 0) >= 1, reward: 120, rare: 3 },
    { id: "zone5", label: "Clear King's Domain", check: (s) => (s.zoneClears[5] || 0) >= 1, reward: 200, rare: 5 },
    { id: "rank5", label: "Reach Swamp Rank 5", check: (s) => s.rank >= 5, reward: 40, rare: 1 },
    { id: "rank10", label: "Reach Swamp Rank 10", check: (s) => s.rank >= 10, reward: 80, rare: 2 },
    { id: "rank20", label: "Reach Swamp Rank 20", check: (s) => s.rank >= 20, reward: 150, rare: 4 },
    { id: "runs25", label: "Complete 25 runs", check: (s) => s.runs >= 25, reward: 60, rare: 1 },
    { id: "runs100", label: "Complete 100 runs", check: (s) => s.runs >= 100, reward: 200, rare: 5 },
    { id: "kills1k", label: "1,000 lifetime kills", check: (s) => s.totalKills >= 1000, reward: 50, rare: 1 },
    { id: "kills10k", label: "10,000 lifetime kills", check: (s) => s.totalKills >= 10000, reward: 180, rare: 4 },
    { id: "build_all", label: "Build every structure once", check: (s) => Object.values(s.buildings).every((v) => v >= 1), reward: 70, rare: 2 },
    { id: "gear5", label: "Any gear to level 5", check: (s) => Math.max(s.gear.shell, s.gear.charm, s.gear.boots) >= 5, reward: 90, rare: 2 },
    { id: "endless", label: "Survive 3:00 in Endless", check: (s) => (s.bestTime[6] || 0) >= 180, reward: 120, rare: 3 },
    { id: "hard_clear", label: "Hard-clear any zone", check: (s) => Object.values(s.hardClears || {}).some((v) => v >= 1), reward: 150, rare: 4 },
  ];

  function defaultSave() {
    return {
      slime: 0,
      rare: 0,
      rank: 1,
      rankXp: 0,
      runs: 0,
      totalKills: 0,
      totalSlime: 0,
      buildings: { hut: 0, farm: 0, totem: 0, forge: 0, nest: 0 },
      gear: { shell: 0, charm: 0, boots: 0 },
      pet: 0,
      unlockedAbilities: ["spit", "mine", "trail", "flies"],
      zoneUnlocked: 1,
      zoneClears: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
      hardClears: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
      bestTime: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 },
      selectedZone: 1,
      milestones: [],
      lastFarmAt: Date.now(),
      hardMode: false,
      // Vault retention: daily claim + streak + 3 daily bog quests
      dailyDay: "",
      dailyClaimed: false,
      streak: 0,
      bestStreak: 0,
      lastLoginDay: "",
      dailyQuests: { day: "", kills: 0, runs: 0, slime: 0, claimed: false },
    };
  }

  function utcDayKey(ts = Date.now()) {
    return new Date(ts).toISOString().slice(0, 10);
  }

  /** Login streak + roll daily quests if the UTC day rolled. */
  function tickLogin(save) {
    const day = utcDayKey();
    if (save.lastLoginDay === day) {
      if (!save.dailyQuests || save.dailyQuests.day !== day) {
        save.dailyQuests = { day, kills: 0, runs: 0, slime: 0, claimed: false };
      }
      return { day, streakNew: false };
    }
    const yesterday = utcDayKey(Date.now() - 86400000);
    if (save.lastLoginDay === yesterday) save.streak = (save.streak || 0) + 1;
    else save.streak = 1;
    save.bestStreak = Math.max(save.bestStreak || 0, save.streak);
    save.lastLoginDay = day;
    if (save.dailyDay !== day) {
      save.dailyDay = day;
      save.dailyClaimed = false;
    }
    save.dailyQuests = { day, kills: 0, runs: 0, slime: 0, claimed: false };
    return { day, streakNew: true };
  }

  function dailyRewardAmount(save) {
    return 25 + Math.min(40, (save.streak || 1) * 5);
  }

  function claimDaily(save) {
    tickLogin(save);
    if (save.dailyClaimed) return null;
    const amount = dailyRewardAmount(save);
    save.dailyClaimed = true;
    save.slime += amount;
    if ((save.streak || 0) >= 7) save.rare = (save.rare || 0) + 1;
    return { amount, streak: save.streak, rareBonus: (save.streak || 0) >= 7 };
  }

  const DAILY_TARGETS = { kills: 40, runs: 2, slime: 60 };

  function dailyQuestProgress(save) {
    tickLogin(save);
    const q = save.dailyQuests;
    return {
      kills: { cur: q.kills || 0, need: DAILY_TARGETS.kills },
      runs: { cur: q.runs || 0, need: DAILY_TARGETS.runs },
      slime: { cur: q.slime || 0, need: DAILY_TARGETS.slime },
      done:
        (q.kills || 0) >= DAILY_TARGETS.kills &&
        (q.runs || 0) >= DAILY_TARGETS.runs &&
        (q.slime || 0) >= DAILY_TARGETS.slime,
      claimed: !!q.claimed,
    };
  }

  function claimDailyQuests(save) {
    const p = dailyQuestProgress(save);
    if (!p.done || p.claimed) return null;
    save.dailyQuests.claimed = true;
    save.slime += 80;
    save.rare = (save.rare || 0) + 1;
    return { slime: 80, rare: 1 };
  }

  function trackDailyRun(save, { kills, slime }) {
    tickLogin(save);
    const q = save.dailyQuests;
    q.kills = (q.kills || 0) + (kills || 0);
    q.runs = (q.runs || 0) + 1;
    q.slime = (q.slime || 0) + (slime || 0);
  }

  function rankXpNeeded(rank) {
    return Math.floor(40 + rank * 28 + rank * rank * 2.2);
  }

  function applyHutUnlocks(save) {
    const h = save.buildings.hut;
    const add = (id) => {
      if (!save.unlockedAbilities.includes(id)) save.unlockedAbilities.push(id);
    };
    if (h >= 1) {
      add("tongue");
      add("armor");
    }
    if (h >= 4) add("spore");
    if (h >= 5) {
      add("thorn");
      add("leech");
    }
    if (h >= 6) add("echo");
    if (save.buildings.totem >= 3) add("greed");
    if (save.zoneUnlocked >= 3) add("quake");
    if (save.zoneUnlocked >= 4) add("orbit");
  }

  function syncUnlocks(save) {
    applyHutUnlocks(save);
    // zone unlocks by clears
    if ((save.zoneClears[1] || 0) >= 1) save.zoneUnlocked = Math.max(save.zoneUnlocked, 2);
    if ((save.zoneClears[2] || 0) >= 1) save.zoneUnlocked = Math.max(save.zoneUnlocked, 3);
    if ((save.zoneClears[3] || 0) >= 1) save.zoneUnlocked = Math.max(save.zoneUnlocked, 4);
    if ((save.zoneClears[4] || 0) >= 1) save.zoneUnlocked = Math.max(save.zoneUnlocked, 5);
    if ((save.zoneClears[5] || 0) >= 1) save.zoneUnlocked = Math.max(save.zoneUnlocked, 6);
    // rank gates
    ZONES.forEach((z) => {
      if (save.rank >= z.unlockRank && z.id <= save.zoneUnlocked + 1 && (z.id === 1 || (save.zoneClears[z.id - 1] || 0) >= 1 || z.id <= save.zoneUnlocked)) {
        // already handled by clears primarily
      }
    });
    if (save.buildings.nest >= 1) save.pet = Math.max(save.pet, 1);
    if (save.buildings.nest >= 3) save.pet = Math.max(save.pet, 2);
    if (save.buildings.nest >= 5) save.pet = Math.max(save.pet, 3);
  }

  function gearCap(save) {
    let cap = 3;
    if (save.buildings.forge >= 1) cap = 5;
    if (save.buildings.forge >= 2) cap = 7;
    if (save.buildings.forge >= 4) cap = 10;
    if (save.buildings.forge >= 6) cap = 12;
    return cap;
  }

  function nextGoal(save) {
    if ((save.zoneClears[1] || 0) < 1) return "Next: Beat the Hunter King on Bog Edge";
    if (save.buildings.forge < 1 && save.zoneUnlocked >= 2) return "Next: Build the Junk Forge for gear";
    if (save.buildings.nest < 1 && save.zoneUnlocked >= 2) return "Next: Build the Creature Nest";
    if ((save.zoneClears[2] || 0) < 1) return "Next: Clear Deep Mire (Bog Witch)";
    if ((save.zoneClears[3] || 0) < 1) return "Next: Clear Hunter Camp";
    if ((save.zoneClears[4] || 0) < 1) return "Next: Clear Sunken Ruins";
    if ((save.zoneClears[5] || 0) < 1) return "Next: Defeat the True Bog King";
    if ((save.zoneClears[6] || 0) < 1) return "Next: Enter Endless Bog and clear a Horror wave (3:00)";
    if (save.rank < 20) return `Next: Push Swamp Rank (now ${save.rank}) — endless & hard clears`;
    if (!Object.values(save.hardClears || {}).some((v) => v >= 1)) return "Next: Hard-clear any zone for rare slime";
    return "Next: Keep climbing Endless / Hard for rare slime & gear";
  }

  function baseTitle(save) {
    const sum = Object.values(save.buildings).reduce((a, b) => a + b, 0);
    if ((save.zoneClears[5] || 0) >= 1) return "Throne of the Mire";
    if (sum >= 18) return "Glowing Mire Capital";
    if (sum >= 10) return "Bog Hamlet";
    if (sum >= 4) return "Camp by the Fire";
    if (sum >= 1) return "Campfire in a Puddle";
    return "Campfire in a Puddle";
  }

  function collectIdle(save) {
    const farm = save.buildings.farm;
    if (farm <= 0) {
      save.lastFarmAt = Date.now();
      return { slime: 0, rare: 0 };
    }
    const now = Date.now();
    const elapsed = Math.min(8 * 3600, Math.max(0, (now - (save.lastFarmAt || now)) / 1000));
    save.lastFarmAt = now;
    const perMin = 0.4 + farm * 0.55;
    const slime = Math.floor((elapsed / 60) * perMin);
    const rare = farm >= 5 ? Math.floor((elapsed / 3600) * (0.15 + farm * 0.05)) : 0;
    save.slime += slime;
    save.rare += rare;
    return { slime, rare };
  }

  function claimMilestones(save) {
    const gained = [];
    MILESTONES.forEach((m) => {
      if (save.milestones.includes(m.id)) return;
      if (m.check(save)) {
        save.milestones.push(m.id);
        save.slime += m.reward;
        save.rare += m.rare || 0;
        gained.push(m);
      }
    });
    return gained;
  }

  function addRankXp(save, amount) {
    save.rankXp += amount;
    let ups = 0;
    while (save.rankXp >= rankXpNeeded(save.rank) && save.rank < 50) {
      save.rankXp -= rankXpNeeded(save.rank);
      save.rank++;
      ups++;
    }
    return ups;
  }

  return {
    ZONES,
    BUILDINGS,
    GEAR,
    PETS,
    MILESTONES,
    DAILY_TARGETS,
    defaultSave,
    rankXpNeeded,
    syncUnlocks,
    gearCap,
    nextGoal,
    baseTitle,
    collectIdle,
    claimMilestones,
    addRankXp,
    utcDayKey,
    tickLogin,
    dailyRewardAmount,
    claimDaily,
    dailyQuestProgress,
    claimDailyQuests,
    trackDailyRun,
  };
})();
