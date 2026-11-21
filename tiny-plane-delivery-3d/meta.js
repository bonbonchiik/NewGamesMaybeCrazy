/**
 * Meta-progression: XP tiers, quest chain, random world events.
 * Kept separate so saves and UI can import without pulling Three.js.
 */

export const XP_PER_LEVEL = (level) => Math.round(80 + level * 45 + level * level * 8);

export const CONTENT_TIERS = [
  { level: 1, label: 'Новичок', unlocks: ['planes:basic', 'islands:core'] },
  { level: 2, label: 'Пилот', unlocks: ['planes:sport', 'upgrade:handling'] },
  { level: 3, label: 'Курьер', unlocks: ['planes:utility', 'events:vip'] },
  { level: 4, label: 'Ас', unlocks: ['planes:racing', 'upgrade:nitro'] },
  { level: 5, label: 'Капитан', unlocks: ['planes:heavy', 'islands:far'] },
  { level: 7, label: 'Легенда', unlocks: ['planes:exotic', 'upgrade:cargo'] },
  { level: 10, label: 'Магнат неба', unlocks: ['planes:legendary'] },
];

export function tierForLevel(level) {
  let t = CONTENT_TIERS[0];
  for (const row of CONTENT_TIERS) {
    if (level >= row.level) t = row;
  }
  return t;
}

export function xpProgress(xp, level) {
  const need = XP_PER_LEVEL(level);
  return { need, pct: Math.min(1, xp / need), remaining: Math.max(0, need - xp) };
}

/** Sequential quests — claim to advance. Min 15. */
export const QUEST_CHAIN = [
  {
    id: 'q01_first_drop',
    title: 'Первая доставка',
    desc: 'Доставь 1 груз',
    target: 1,
    stat: 'deliveries',
    reward: 40,
    xp: 30,
  },
  {
    id: 'q02_coins_120',
    title: 'Карманные',
    desc: 'Заработай 120 монет за всё время',
    target: 120,
    stat: 'totalEarned',
    reward: 35,
    xp: 25,
  },
  {
    id: 'q03_upgrade_1',
    title: 'Тюнинг',
    desc: 'Купи любое улучшение 1 раз',
    target: 1,
    stat: 'upgradesBought',
    reward: 45,
    xp: 30,
  },
  {
    id: 'q04_ring_1',
    title: 'Кольцо силы',
    desc: 'Пролети через 1 ускоритель',
    target: 1,
    stat: 'ringsHit',
    reward: 40,
    xp: 25,
  },
  {
    id: 'q05_soft_1',
    title: 'Мягкая посадка',
    desc: 'Сделай 1 идеальную посадку',
    target: 1,
    stat: 'softLandings',
    reward: 50,
    xp: 35,
  },
  {
    id: 'q06_deliv_3',
    title: 'Курьерская смена',
    desc: 'Выполни 3 доставки',
    target: 3,
    stat: 'deliveries',
    reward: 70,
    xp: 40,
  },
  {
    id: 'q07_trick_3',
    title: 'Небесные трюки',
    desc: 'Сделай 3 трюка (крен + нитро)',
    target: 3,
    stat: 'tricks',
    reward: 60,
    xp: 40,
  },
  {
    id: 'q08_level_2',
    title: 'Рост пилота',
    desc: 'Достигни 2 уровня',
    target: 2,
    stat: 'level',
    reward: 80,
    xp: 20,
  },
  {
    id: 'q09_crate_1',
    title: 'Золотой ящик',
    desc: 'Подбери 1 золотой ящик',
    target: 1,
    stat: 'cratesCollected',
    reward: 75,
    xp: 45,
  },
  {
    id: 'q10_coins_500',
    title: 'Касса',
    desc: 'Заработай 500 монет суммарно',
    target: 500,
    stat: 'totalEarned',
    reward: 90,
    xp: 50,
  },
  {
    id: 'q11_upgrades_3',
    title: 'Мастерская',
    desc: 'Купи улучшения 3 раза',
    target: 3,
    stat: 'upgradesBought',
    reward: 100,
    xp: 55,
  },
  {
    id: 'q12_deliv_5',
    title: 'Маршрут дня',
    desc: 'Выполни 5 доставок',
    target: 5,
    stat: 'deliveries',
    reward: 110,
    xp: 60,
  },
  {
    id: 'q13_goldrush',
    title: 'Лихорадка',
    desc: 'Переживи 1 золотую лихорадку',
    target: 1,
    stat: 'goldRushes',
    reward: 100,
    xp: 55,
  },
  {
    id: 'q14_own_2',
    title: 'Флот',
    desc: 'Владей 2 самолётами',
    target: 2,
    stat: 'planesOwned',
    reward: 120,
    xp: 65,
  },
  {
    id: 'q15_vip_1',
    title: 'VIP-клиент',
    desc: 'Выполни 1 редкий VIP-заказ',
    target: 1,
    stat: 'vipDeliveries',
    reward: 140,
    xp: 70,
  },
  {
    id: 'q16_level_5',
    title: 'Капитан',
    desc: 'Достигни 5 уровня',
    target: 5,
    stat: 'level',
    reward: 180,
    xp: 40,
  },
  {
    id: 'q17_deliv_10',
    title: 'Десятка',
    desc: 'Выполни 10 доставок',
    target: 10,
    stat: 'deliveries',
    reward: 160,
    xp: 80,
  },
  {
    id: 'q18_rings_8',
    title: 'Кольцевой ас',
    desc: 'Пролети 8 ускорителей',
    target: 8,
    stat: 'ringsHit',
    reward: 150,
    xp: 75,
  },
  {
    id: 'q19_tricks_10',
    title: 'Шоу в небе',
    desc: 'Сделай 10 трюков',
    target: 10,
    stat: 'tricks',
    reward: 170,
    xp: 85,
  },
  {
    id: 'q20_legend',
    title: 'Легенда архипелага',
    desc: 'Заработай 2000 монет суммарно',
    target: 2000,
    stat: 'totalEarned',
    reward: 250,
    xp: 100,
  },
];

export function getQuest(index) {
  if (index < 0 || index >= QUEST_CHAIN.length) return null;
  return QUEST_CHAIN[index];
}

export function questProgress(quest, stats) {
  if (!quest) return { current: 0, target: 1, done: true };
  const current = Number(stats[quest.stat] || 0);
  return {
    current: Math.min(current, quest.target),
    target: quest.target,
    done: current >= quest.target,
  };
}

export const EVENT_KINDS = {
  goldRush: {
    id: 'goldRush',
    title: 'Золотая лихорадка!',
    desc: 'x2 оплата за доставки — 20 сек',
    duration: 20,
    banner: '💰 x2 ДОХОД',
  },
  goldenCrate: {
    id: 'goldenCrate',
    title: 'Золотой ящик!',
    desc: 'Подбери падающий ящик в воздухе',
    duration: 35,
    banner: '📦 ЯЩИК С НЕБА',
  },
  vipOrder: {
    id: 'vipOrder',
    title: 'VIP-заказ!',
    desc: 'Редкий клиент — повышенная награда',
    duration: 90,
    banner: '⭐ VIP ГРУЗ',
  },
};

export function nextEventDelay() {
  return 45 + Math.random() * 15;
}

export function pickRandomEvent(exclude = null) {
  const keys = Object.keys(EVENT_KINDS).filter((k) => k !== exclude);
  return EVENT_KINDS[keys[(Math.random() * keys.length) | 0]];
}

/** Build live stats snapshot used by quests. */
export function buildStats(save) {
  const upgradesBought =
    (save.upgrades?.speed || 0) +
    (save.upgrades?.fuel || 0) +
    (save.upgrades?.handling || 0) +
    (save.upgrades?.nitro || 0) +
    (save.upgrades?.cargo || 0);
  return {
    deliveries: save.deliveries || 0,
    totalEarned: save.totalEarned || 0,
    upgradesBought: save.upgradesBought ?? upgradesBought,
    ringsHit: save.ringsHit || 0,
    softLandings: save.softLandings || 0,
    tricks: save.tricks || 0,
    level: save.level || 1,
    cratesCollected: save.cratesCollected || 0,
    goldRushes: save.goldRushes || 0,
    planesOwned: (save.ownedPlanes || []).length,
    vipDeliveries: save.vipDeliveries || 0,
  };
}
