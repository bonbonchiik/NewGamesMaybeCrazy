/**
 * Meta progression: XP, unlock tiers, expanded cosmetics, quest chain.
 * Designed to merge safely with lavaObbyIO_v1 localStorage saves.
 */

export const SKINS = [
  { id: 'mint', name: 'Мятный', price: 0, color: '#2ee6a6', tier: 1 },
  { id: 'sky', name: 'Небо', price: 25, color: '#3db8ff', tier: 1 },
  { id: 'ember', name: 'Уголь', price: 40, color: '#ff6b4a', tier: 1 },
  { id: 'coral', name: 'Коралл', price: 55, color: '#ff8f7a', tier: 1 },
  { id: 'lime', name: 'Лайм', price: 65, color: '#b6ff4a', tier: 1 },
  { id: 'gold', name: 'Золото', price: 75, color: '#ffe27a', tier: 2 },
  { id: 'violet', name: 'Неон', price: 120, color: '#c77dff', tier: 2 },
  { id: 'ice', name: 'Лёд', price: 180, color: '#e8fbff', tier: 2 },
  { id: 'shadow', name: 'Тень', price: 220, color: '#2a3344', tier: 2 },
  { id: 'ruby', name: 'Рубин', price: 260, color: '#ff3b6b', tier: 3 },
  { id: 'azure', name: 'Лазурь', price: 300, color: '#4ef0ff', tier: 3 },
  { id: 'sunset', name: 'Закат', price: 340, color: '#ff9a3c', tier: 3 },
  { id: 'toxic', name: 'Токсик', price: 380, color: '#7cff2e', tier: 3 },
  { id: 'plasma', name: 'Плазма', price: 450, color: '#ff4dff', tier: 4 },
  { id: 'obsidian', name: 'Обсидиан', price: 520, color: '#1a1228', tier: 4 },
  { id: 'royal', name: 'Король', price: 600, color: '#ffd166', tier: 4 },
  { id: 'glitch', name: 'Глитч', price: 700, color: '#00ffa8', tier: 5 },
  { id: 'legend', name: 'Легенда', price: 900, color: '#ffffff', tier: 5 },
];

export const TRAILS = [
  { id: 'none', name: 'Без следа', price: 0, color: null, tier: 1 },
  { id: 'spark', name: 'Искры', price: 20, color: '#ffe27a', tier: 1 },
  { id: 'aqua', name: 'Аква', price: 35, color: '#7af0ff', tier: 1 },
  { id: 'magma', name: 'Магма', price: 60, color: '#ff4d18', tier: 1 },
  { id: 'minty', name: 'Мята', price: 90, color: '#2ee6a6', tier: 2 },
  { id: 'violet', name: 'Фиолет', price: 110, color: '#c77dff', tier: 2 },
  { id: 'rainbow', name: 'Радуга', price: 150, color: '#ff7ad9', tier: 2 },
  { id: 'smoke', name: 'Дым', price: 180, color: '#9eb0c4', tier: 3 },
  { id: 'embers', name: 'Угольки', price: 220, color: '#ff9a3c', tier: 3 },
  { id: 'stars', name: 'Звёзды', price: 280, color: '#fff1a8', tier: 4 },
  { id: 'void', name: 'Пустота', price: 360, color: '#6a5cff', tier: 4 },
  { id: 'comet', name: 'Комета', price: 480, color: '#3db8ff', tier: 5 },
];

export const HATS = [
  { id: 'none', name: 'Без шляпы', price: 0, color: null, shape: 'none', tier: 1 },
  { id: 'cap', name: 'Кепка', price: 30, color: '#3db8ff', shape: 'cap', tier: 1 },
  { id: 'cone', name: 'Конус', price: 45, color: '#ff6b4a', shape: 'cone', tier: 1 },
  { id: 'crown', name: 'Корона', price: 120, color: '#ffe27a', shape: 'crown', tier: 2 },
  { id: 'helm', name: 'Шлем', price: 160, color: '#9eb0c4', shape: 'helm', tier: 2 },
  { id: 'prop', name: 'Пропеллер', price: 200, color: '#2ee6a6', shape: 'prop', tier: 3 },
  { id: 'horn', name: 'Рога', price: 260, color: '#ff4d18', shape: 'horn', tier: 3 },
  { id: 'halo', name: 'Нимб', price: 340, color: '#fff6b0', shape: 'halo', tier: 4 },
  { id: 'crystal', name: 'Кристалл', price: 420, color: '#7af0ff', shape: 'crystal', tier: 4 },
  { id: 'dragon', name: 'Дракон', price: 560, color: '#c77dff', shape: 'dragon', tier: 5 },
];

export const AURAS = [
  { id: 'none', name: 'Без ауры', price: 0, color: null, tier: 1 },
  { id: 'soft', name: 'Мягкая', price: 50, color: '#2ee6a6', tier: 1 },
  { id: 'heat', name: 'Жар', price: 90, color: '#ff6b4a', tier: 2 },
  { id: 'frost', name: 'Мороз', price: 140, color: '#7af0ff', tier: 2 },
  { id: 'pulse', name: 'Пульс', price: 200, color: '#c77dff', tier: 3 },
  { id: 'storm', name: 'Шторм', price: 280, color: '#3db8ff', tier: 3 },
  { id: 'solar', name: 'Солнце', price: 360, color: '#ffe27a', tier: 4 },
  { id: 'nova', name: 'Нова', price: 500, color: '#ff4dff', tier: 5 },
];

export const THEMES = [
  {
    id: 'classic',
    name: 'Классика',
    price: 0,
    tier: 1,
    fog: 0x1a3048,
    sky: 0x12263a,
    platform: {
      normal: 0x4aa3ff,
      moving: 0x2ee6a6,
      disappearing: 0xff7ad9,
      trampoline: 0xffe27a,
      spinner: 0xff6b4a,
      boost: 0x7af0ff,
      finish: 0xffffff,
    },
  },
  {
    id: 'magma',
    name: 'Магма',
    price: 180,
    tier: 2,
    fog: 0x2a120c,
    sky: 0x24100c,
    platform: {
      normal: 0xff6b4a,
      moving: 0xff9a3c,
      disappearing: 0xff4d18,
      trampoline: 0xffe27a,
      spinner: 0xc43b1a,
      boost: 0xffb347,
      finish: 0xfff0c8,
    },
  },
  {
    id: 'frost',
    name: 'Мороз',
    price: 260,
    tier: 3,
    fog: 0x0e2438,
    sky: 0x102838,
    platform: {
      normal: 0x7af0ff,
      moving: 0x3db8ff,
      disappearing: 0xb8e0ff,
      trampoline: 0xe8fbff,
      spinner: 0x4aa3ff,
      boost: 0xa8fff0,
      finish: 0xffffff,
    },
  },
  {
    id: 'neon',
    name: 'Неон-сити',
    price: 420,
    tier: 4,
    fog: 0x16082a,
    sky: 0x12061f,
    platform: {
      normal: 0xc77dff,
      moving: 0x00ffa8,
      disappearing: 0xff4dff,
      trampoline: 0xffe27a,
      spinner: 0x6a5cff,
      boost: 0x3db8ff,
      finish: 0xffffff,
    },
  },
  {
    id: 'storm',
    name: 'Шторм',
    price: 560,
    tier: 5,
    fog: 0x0b1520,
    sky: 0x0a121c,
    platform: {
      normal: 0x5b7c99,
      moving: 0x3db8ff,
      disappearing: 0x9eb0c4,
      trampoline: 0xffe27a,
      spinner: 0xff6b4a,
      boost: 0x7af0ff,
      finish: 0xffffff,
    },
  },
];

/** Player level unlocks content tiers. */
export const TIER_LEVEL = { 1: 1, 2: 3, 3: 5, 4: 8, 5: 12 };

export function xpToNext(level) {
  return Math.floor(40 + level * 28 + level * level * 2);
}

export function levelReward(level) {
  return 15 + level * 8;
}

export const QUESTS = [
  { id: 'q1', text: 'Прыгни 5 раз', type: 'jumps', target: 5, reward: 20, xp: 15 },
  { id: 'q2', text: 'Доберись до 15 м', type: 'height', target: 15, reward: 25, xp: 20 },
  { id: 'q3', text: 'Заработай 40 ◆ за забег', type: 'runCoins', target: 40, reward: 30, xp: 20 },
  { id: 'q4', text: 'Купи любой предмет', type: 'buys', target: 1, reward: 35, xp: 25 },
  { id: 'q5', text: 'Достигни 40 м', type: 'height', target: 40, reward: 40, xp: 30 },
  { id: 'q6', text: 'Войди в топ-10', type: 'placeTop', target: 10, reward: 45, xp: 30 },
  { id: 'q7', text: 'Прыгни с батута 3 раза', type: 'bounces', target: 3, reward: 50, xp: 35 },
  { id: 'q8', text: 'Продержись 50 секунд', type: 'survive', target: 50, reward: 55, xp: 35 },
  { id: 'q9', text: 'Достигни 70 м', type: 'height', target: 70, reward: 60, xp: 40 },
  { id: 'q10', text: 'Собери золотой ящик', type: 'crates', target: 1, reward: 70, xp: 45 },
  { id: 'q11', text: 'Активируй золотую лихорадку', type: 'goldRush', target: 1, reward: 75, xp: 45 },
  { id: 'q12', text: 'Надень шляпу', type: 'equipHat', target: 1, reward: 80, xp: 50 },
  { id: 'q13', text: 'Достигни 100 м', type: 'height', target: 100, reward: 90, xp: 55 },
  { id: 'q14', text: 'Достигни 5 уровня', type: 'level', target: 5, reward: 100, xp: 60 },
  { id: 'q15', text: 'Финишируй на башне', type: 'finish', target: 1, reward: 120, xp: 80 },
  { id: 'q16', text: 'Собери 3 редких гема', type: 'gems', target: 3, reward: 130, xp: 70 },
  { id: 'q17', text: 'Сыграй 5 забегов', type: 'runs', target: 5, reward: 140, xp: 75 },
  { id: 'q18', text: 'Заработай 300 ◆ всего', type: 'totalCoins', target: 300, reward: 160, xp: 90 },
];

export function mergeSave(raw) {
  const base = {
    coins: 0,
    ownedSkins: ['mint'],
    ownedTrails: ['none'],
    ownedHats: ['none'],
    ownedAuras: ['none'],
    ownedThemes: ['classic'],
    skin: 'mint',
    trail: 'none',
    hat: 'none',
    aura: 'none',
    theme: 'classic',
    muted: false,
    onboarded: false,
    lastVisit: Date.now(),
    lastDaily: 0,
    pendingBonus: 0,
    pendingIncludesDaily: false,
    bestHeight: 0,
    runs: 0,
    xp: 0,
    level: 1,
    questIndex: 0,
    questProgress: 0,
    questReady: false,
    lifetimeCoins: 0,
    graphicsQuality: 'high',
    totalJumps: 0,
    totalBounces: 0,
    totalCrates: 0,
    totalGems: 0,
    totalGoldRush: 0,
  };
  const save = { ...base, ...(raw || {}) };
  // Soft migration for older saves
  if (!Array.isArray(save.ownedHats)) save.ownedHats = ['none'];
  if (!Array.isArray(save.ownedAuras)) save.ownedAuras = ['none'];
  if (!Array.isArray(save.ownedThemes)) save.ownedThemes = ['classic'];
  if (!save.ownedSkins?.includes('mint')) save.ownedSkins = ['mint', ...(save.ownedSkins || [])];
  if (!save.ownedTrails?.includes('none')) save.ownedTrails = ['none', ...(save.ownedTrails || [])];
  save.level = Math.max(1, save.level || 1);
  save.xp = Math.max(0, save.xp || 0);
  save.questIndex = Math.max(0, Math.min(QUESTS.length, save.questIndex || 0));
  save.graphicsQuality = save.graphicsQuality === 'low' ? 'low' : 'high';
  return save;
}

export function isTierUnlocked(tier, level) {
  return level >= (TIER_LEVEL[tier] || 99);
}

export function getQuest(index) {
  if (index < 0 || index >= QUESTS.length) return null;
  return QUESTS[index];
}
