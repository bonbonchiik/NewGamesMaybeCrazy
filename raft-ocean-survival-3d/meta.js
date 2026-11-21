/**
 * Meta-progression: XP/levels, unlocks, quest chain, random world events.
 */

export const XP_PER_LEVEL = (level) => 40 + (level - 1) * 25;

/** Build catalog: unlock tier + costs + UI. */
export const BUILD_DEFS = {
  platform: {
    label: 'Платформа',
    iconClass: 'b-ico-platform',
    unlockLevel: 1,
    cost: { wood: 6 },
  },
  barrel: {
    label: 'Сборщик',
    iconClass: 'b-ico-barrel',
    unlockLevel: 1,
    cost: { wood: 4, plastic: 3 },
  },
  chest: {
    label: 'Сундук',
    iconClass: 'b-ico-chest',
    unlockLevel: 1,
    cost: { wood: 3, scrap: 2 },
  },
  turret: {
    label: 'Турель',
    iconClass: 'b-ico-turret',
    unlockLevel: 2,
    cost: { wood: 3, scrap: 5 },
  },
  net: {
    label: 'Сеть',
    iconClass: 'b-ico-net',
    unlockLevel: 2,
    cost: { wood: 2, plastic: 5, scrap: 1 },
  },
  wall: {
    label: 'Ограда',
    iconClass: 'b-ico-wall',
    unlockLevel: 3,
    cost: { wood: 5, scrap: 2 },
  },
  sail: {
    label: 'Парус',
    iconClass: 'b-ico-sail',
    unlockLevel: 3,
    cost: { wood: 4, plastic: 4 },
  },
  grill: {
    label: 'Костёр',
    iconClass: 'b-ico-grill',
    unlockLevel: 3,
    cost: { wood: 3, scrap: 3 },
  },
  fortified: {
    label: 'Укрепление',
    iconClass: 'b-ico-fortified',
    unlockLevel: 4,
    cost: { wood: 4, scrap: 4, metal: 1 },
  },
  spotlight: {
    label: 'Прожектор',
    iconClass: 'b-ico-spotlight',
    unlockLevel: 4,
    cost: { plastic: 3, scrap: 4, metal: 1 },
  },
  research: {
    label: 'Верстак',
    iconClass: 'b-ico-research',
    unlockLevel: 5,
    cost: { wood: 5, plastic: 2, scrap: 5 },
  },
  motor: {
    label: 'Мотор',
    iconClass: 'b-ico-motor',
    unlockLevel: 5,
    cost: { scrap: 6, metal: 2, plastic: 3 },
  },
  harpoon: {
    label: 'Гарпун',
    iconClass: 'b-ico-harpoon',
    unlockLevel: 6,
    cost: { wood: 2, scrap: 6, metal: 3 },
  },
  radio: {
    label: 'Рация',
    iconClass: 'b-ico-radio',
    unlockLevel: 6,
    cost: { plastic: 4, scrap: 3, metal: 2 },
  },
};

export const BUILD_COSTS = Object.fromEntries(
  Object.entries(BUILD_DEFS).map(([k, v]) => [k, v.cost])
);

export const BUILD_LABELS = Object.fromEntries(
  Object.entries(BUILD_DEFS).map(([k, v]) => [k, v.label])
);

/** 18 sequential quests for mid-session retention. */
export const QUEST_CHAIN = [
  {
    id: 'q1',
    text: 'Собери 5 единиц дерева',
    check: (s) => s.stats.woodCollected >= 5,
    reward: { wood: 2, plastic: 1 },
    xp: 15,
  },
  {
    id: 'q2',
    text: 'Пристрой 1 платформу',
    check: (s) => s.stats.platformsBuilt >= 1,
    reward: { wood: 3 },
    xp: 20,
  },
  {
    id: 'q3',
    text: 'Поймай 3 пластика крюком',
    check: (s) => s.stats.plasticCollected >= 3,
    reward: { plastic: 2, scrap: 1 },
    xp: 20,
  },
  {
    id: 'q4',
    text: 'Поставь бочку-сборщик',
    check: (s) => s.stats.built.barrel >= 1,
    reward: { wood: 2, plastic: 2 },
    xp: 25,
  },
  {
    id: 'q5',
    text: 'Собери 12 любых ресурсов',
    check: (s) => s.stats.totalCollected >= 12,
    reward: { wood: 3, scrap: 2 },
    xp: 25,
  },
  {
    id: 'q6',
    text: 'Поставь сундук',
    check: (s) => s.stats.built.chest >= 1,
    reward: { scrap: 2, metal: 1 },
    xp: 25,
  },
  {
    id: 'q7',
    text: 'Отогнать акулу 1 раз',
    check: (s) => s.stats.sharkDefeats >= 1,
    reward: { scrap: 3, plastic: 2 },
    xp: 35,
  },
  {
    id: 'q8',
    text: 'Расширь плот до 8 клеток',
    check: (s) => s.raftTiles >= 8,
    reward: { wood: 5, plastic: 2 },
    xp: 30,
  },
  {
    id: 'q9',
    text: 'Построй турель или сеть',
    check: (s) => (s.stats.built.turret || 0) + (s.stats.built.net || 0) >= 1,
    reward: { scrap: 3, wood: 2 },
    xp: 30,
  },
  {
    id: 'q10',
    text: 'Собери 5 металлолома',
    check: (s) => s.stats.scrapCollected >= 5,
    reward: { scrap: 2, metal: 1 },
    xp: 30,
  },
  {
    id: 'q11',
    text: 'Переживи 3 атаки акулы',
    check: (s) => s.stats.sharkAttacksSeen >= 3,
    reward: { wood: 4, scrap: 3 },
    xp: 40,
  },
  {
    id: 'q12',
    text: 'Поставь парус или ограду',
    check: (s) => (s.stats.built.sail || 0) + (s.stats.built.wall || 0) >= 1,
    reward: { plastic: 3, wood: 3 },
    xp: 35,
  },
  {
    id: 'q13',
    text: 'Собери лут во время Золотой лихорадки',
    check: (s) => s.stats.goldRushCollects >= 3,
    reward: { wood: 4, plastic: 3, scrap: 2 },
    xp: 40,
  },
  {
    id: 'q14',
    text: 'Достигни 3 уровня',
    check: (s) => s.level >= 3,
    reward: { metal: 2, scrap: 3 },
    xp: 20,
  },
  {
    id: 'q15',
    text: 'Поставь укрепление или прожектор',
    check: (s) => (s.stats.built.fortified || 0) + (s.stats.built.spotlight || 0) >= 1,
    reward: { metal: 2, wood: 4 },
    xp: 45,
  },
  {
    id: 'q16',
    text: 'Открой золотой ящик с неба',
    check: (s) => s.stats.goldenCrates >= 1,
    reward: { wood: 5, plastic: 4, scrap: 3, metal: 1 },
    xp: 50,
  },
  {
    id: 'q17',
    text: 'Отогнать золотую акулу',
    check: (s) => s.stats.goldenSharkDefeats >= 1,
    reward: { metal: 3, scrap: 5 },
    xp: 60,
  },
  {
    id: 'q18',
    text: 'Плот из 16 клеток и 5 уровень',
    check: (s) => s.raftTiles >= 16 && s.level >= 5,
    reward: { wood: 8, plastic: 6, scrap: 6, metal: 3 },
    xp: 80,
  },
];

export const EVENT_TYPES = {
  gold_rush: {
    id: 'gold_rush',
    title: 'Золотая лихорадка!',
    body: '×2 к добыче на 20 секунд',
    duration: 20,
    bannerClass: 'event-gold',
  },
  golden_crate: {
    id: 'golden_crate',
    title: 'Золотой ящик!',
    body: 'С неба падает редкий груз — подбери крюком',
    duration: 0,
    bannerClass: 'event-crate',
  },
  golden_shark: {
    id: 'golden_shark',
    title: 'Золотая акула!',
    body: 'Редкий враг с повышенной наградой',
    duration: 0,
    bannerClass: 'event-shark',
  },
  lucky_current: {
    id: 'lucky_current',
    title: 'Удачное течение!',
    body: 'Мусор плывёт быстрее и чаще',
    duration: 25,
    bannerClass: 'event-current',
  },
  scrap_storm: {
    id: 'scrap_storm',
    title: 'Шторм металлолома!',
    body: 'Больше scrap в океане на 20 секунд',
    duration: 20,
    bannerClass: 'event-storm',
  },
};

function emptyBuilt() {
  return Object.fromEntries(Object.keys(BUILD_DEFS).map((k) => [k, 0]));
}

export class MetaProgress {
  constructor() {
    this.level = 1;
    this.xp = 0;
    this.questIndex = 0;
    this.questReady = false;
    this.stats = {
      woodCollected: 0,
      plasticCollected: 0,
      scrapCollected: 0,
      metalCollected: 0,
      totalCollected: 0,
      platformsBuilt: 0,
      sharkDefeats: 0,
      sharkAttacksSeen: 0,
      goldenSharkDefeats: 0,
      goldenCrates: 0,
      goldRushCollects: 0,
      built: emptyBuilt(),
    };
    this.eventTimer = 12 + Math.random() * 8;
    this.activeEvent = null;
    this.eventTimeLeft = 0;
    this.multipliers = { loot: 1, spawn: 1, scrapBias: 0 };
  }

  serialize() {
    return {
      level: this.level,
      xp: this.xp,
      questIndex: this.questIndex,
      questReady: this.questReady,
      stats: {
        ...this.stats,
        built: { ...this.stats.built },
      },
    };
  }

  load(data) {
    if (!data) return;
    this.level = data.level || 1;
    this.xp = data.xp || 0;
    this.questIndex = Math.min(data.questIndex || 0, QUEST_CHAIN.length);
    this.questReady = !!data.questReady;
    if (data.stats) {
      Object.assign(this.stats, data.stats);
      this.stats.built = { ...emptyBuilt(), ...(data.stats.built || {}) };
    }
  }

  xpToNext() {
    return XP_PER_LEVEL(this.level);
  }

  xpProgress() {
    return Math.min(1, this.xp / this.xpToNext());
  }

  isUnlocked(buildType) {
    const def = BUILD_DEFS[buildType];
    if (!def) return false;
    return this.level >= def.unlockLevel;
  }

  unlockedBuilds() {
    return Object.keys(BUILD_DEFS).filter((k) => this.isUnlocked(k));
  }

  /**
   * @returns {{ leveled: boolean, levelsGained: number, rewards: object[] }}
   */
  addXp(amount) {
    if (amount <= 0) return { leveled: false, levelsGained: 0, rewards: [] };
    this.xp += amount;
    const rewards = [];
    let levelsGained = 0;
    while (this.xp >= this.xpToNext()) {
      this.xp -= this.xpToNext();
      this.level += 1;
      levelsGained += 1;
      const reward = {
        wood: 2 + this.level,
        plastic: 1 + Math.floor(this.level / 2),
        scrap: Math.floor(this.level / 2),
        metal: this.level >= 4 ? 1 : 0,
      };
      rewards.push({ level: this.level, reward });
    }
    return { leveled: levelsGained > 0, levelsGained, rewards };
  }

  trackCollect(type, count = 1, duringGoldRush = false) {
    const n = count || 1;
    this.stats.totalCollected += n;
    if (type === 'wood') this.stats.woodCollected += n;
    if (type === 'plastic') this.stats.plasticCollected += n;
    if (type === 'scrap') this.stats.scrapCollected += n;
    if (type === 'metal') this.stats.metalCollected += n;
    if (duringGoldRush) this.stats.goldRushCollects += n;
  }

  trackBuild(type) {
    if (type === 'platform') this.stats.platformsBuilt += 1;
    if (this.stats.built[type] != null) this.stats.built[type] += 1;
    else this.stats.built[type] = 1;
  }

  currentQuest() {
    if (this.questIndex >= QUEST_CHAIN.length) return null;
    return QUEST_CHAIN[this.questIndex];
  }

  evaluateQuest(ctx) {
    const q = this.currentQuest();
    if (!q || this.questReady) return false;
    const state = {
      stats: this.stats,
      level: this.level,
      raftTiles: ctx.raftTiles || 0,
    };
    if (q.check(state)) {
      this.questReady = true;
      return true;
    }
    return false;
  }

  claimQuest() {
    const q = this.currentQuest();
    if (!q || !this.questReady) return null;
    const reward = { ...q.reward };
    const xp = q.xp || 20;
    this.questReady = false;
    this.questIndex += 1;
    return { reward, xp, quest: q, next: this.currentQuest() };
  }

  updateEvents(dt, callbacks = {}) {
    if (this.activeEvent && this.eventTimeLeft > 0) {
      this.eventTimeLeft -= dt;
      if (this.eventTimeLeft <= 0) {
        this._clearEventEffects();
        this.activeEvent = null;
        callbacks.onEventEnd?.();
      }
    }

    this.eventTimer -= dt;
    if (this.eventTimer > 0) return null;

    this.eventTimer = 45 + Math.random() * 15;
    const keys = Object.keys(EVENT_TYPES);
    const pick = keys[Math.floor(Math.random() * keys.length)];
    return this.triggerEvent(pick, callbacks);
  }

  triggerEvent(typeId, callbacks = {}) {
    const def = EVENT_TYPES[typeId];
    if (!def) return null;
    this.activeEvent = def;
    this.eventTimeLeft = def.duration || 0;
    this._applyEventEffects(typeId);
    callbacks.onEventStart?.(def);
    return def;
  }

  _applyEventEffects(typeId) {
    this._clearEventEffects();
    if (typeId === 'gold_rush') this.multipliers.loot = 2;
    if (typeId === 'lucky_current') this.multipliers.spawn = 1.8;
    if (typeId === 'scrap_storm') {
      this.multipliers.spawn = 1.4;
      this.multipliers.scrapBias = 0.45;
    }
  }

  _clearEventEffects() {
    this.multipliers.loot = 1;
    this.multipliers.spawn = 1;
    this.multipliers.scrapBias = 0;
  }

  isGoldRush() {
    return this.activeEvent?.id === 'gold_rush' && this.eventTimeLeft > 0;
  }
}
