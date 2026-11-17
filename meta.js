/**
 * Meta-game: XP, quests, random events, hangar locations.
 * Safe to extend — all IDs are stable for saves.
 */

export const XP = {
  openContainer: 12,
  sellItem: 6,
  shelfItem: 8,
  upgrade: 18,
  wheel: 10,
  quest: 40,
  event: 15,
  levelMoneyBase: 120,
  levelMoneyScale: 1.35,
};

/** XP required to go from level L → L+1 */
export function xpToNext(level) {
  return Math.round(80 + level * 45 + level * level * 8);
}

export function levelRewardMoney(level) {
  return Math.round(XP.levelMoneyBase * XP.levelMoneyScale ** Math.max(0, level - 1));
}

/**
 * Sequential quest chain (15+).
 * type: open | earn | sell | shelf | upgrade | rare | epic | wheel | income | level
 */
export const QUESTS = [
  { id: 'q1', type: 'open', target: 1, reward: 80, xp: 30, text: 'Открой 1 контейнер' },
  { id: 'q2', type: 'shelf', target: 1, reward: 100, xp: 35, text: 'Поставь 1 предмет на полку' },
  { id: 'q3', type: 'earn', target: 500, reward: 120, xp: 40, text: 'Заработай $500 суммарно' },
  { id: 'q4', type: 'open', target: 3, reward: 150, xp: 45, text: 'Открой 3 контейнера' },
  { id: 'q5', type: 'upgrade', target: 1, reward: 180, xp: 50, text: 'Купи любое улучшение' },
  { id: 'q6', type: 'sell', target: 2, reward: 160, xp: 45, text: 'Продай 2 предмета' },
  { id: 'q7', type: 'shelf', target: 3, reward: 200, xp: 55, text: 'Держи 3 предмета на полках' },
  { id: 'q8', type: 'income', target: 1, reward: 220, xp: 60, text: 'Достигни дохода $1/сек' },
  { id: 'q9', type: 'wheel', target: 1, reward: 200, xp: 50, text: 'Крутни колесо фортуны' },
  { id: 'q10', type: 'rare', target: 1, reward: 280, xp: 70, text: 'Выбей Rare или выше' },
  { id: 'q11', type: 'open', target: 8, reward: 300, xp: 75, text: 'Открой 8 контейнеров' },
  { id: 'q12', type: 'upgrade', target: 3, reward: 350, xp: 80, text: 'Купи улучшения 3 раза' },
  { id: 'q13', type: 'earn', target: 3000, reward: 400, xp: 90, text: 'Заработай $3,000 суммарно' },
  { id: 'q14', type: 'epic', target: 1, reward: 500, xp: 100, text: 'Выбей Epic или выше' },
  { id: 'q15', type: 'level', target: 5, reward: 600, xp: 120, text: 'Достигни 5 уровня' },
  { id: 'q16', type: 'shelf', target: 8, reward: 550, xp: 110, text: 'Заполни 8 слотов полок' },
  { id: 'q17', type: 'open', target: 20, reward: 700, xp: 130, text: 'Открой 20 контейнеров' },
  { id: 'q18', type: 'income', target: 5, reward: 800, xp: 140, text: 'Достигни дохода $5/сек' },
];

export function getQuest(index) {
  if (index < 0 || index >= QUESTS.length) return null;
  return QUESTS[index];
}

export const EVENTS = [
  {
    id: 'gold_rush',
    name: 'Золотая лихорадка',
    banner: '⚡ x2 доход на 20 секунд!',
    duration: 20,
    weight: 3,
  },
  {
    id: 'sky_crate',
    name: 'Золотой ящик',
    banner: '📦 С неба падает золотой ящик!',
    duration: 12,
    weight: 3,
  },
  {
    id: 'vip_buyer',
    name: 'VIP-покупатель',
    banner: '🎩 VIP даёт x2 к следующей продаже!',
    duration: 0,
    weight: 2,
  },
  {
    id: 'lucky_spark',
    name: 'Искра удачи',
    banner: '✨ +2 Удачи на 30 секунд!',
    duration: 30,
    weight: 2,
  },
];

export function pickRandomEvent() {
  const total = EVENTS.reduce((a, e) => a + e.weight, 0);
  let r = Math.random() * total;
  for (const e of EVENTS) {
    r -= e.weight;
    if (r <= 0) return e;
  }
  return EVENTS[0];
}

/** Hangar themes unlocked by player level */
export const HANGAR_THEMES = [
  {
    id: 'dock',
    name: 'Док №1',
    unlockLevel: 1,
    sky: '#243848',
    floor: '#2a3542',
    wall: '#334450',
    accent: '#3dd6c3',
  },
  {
    id: 'night_yard',
    name: 'Ночной двор',
    unlockLevel: 3,
    sky: '#152030',
    floor: '#1c2836',
    wall: '#243040',
    accent: '#38bdf8',
  },
  {
    id: 'desert_depot',
    name: 'Пустынный склад',
    unlockLevel: 5,
    sky: '#3a3228',
    floor: '#3d3428',
    wall: '#4a4030',
    accent: '#f0a54a',
  },
  {
    id: 'neon_bay',
    name: 'Неон-бухта',
    unlockLevel: 8,
    sky: '#1a1230',
    floor: '#221a38',
    wall: '#2a2048',
    accent: '#c084fc',
  },
  {
    id: 'mythic_vault',
    name: 'Мифик-хранилище',
    unlockLevel: 12,
    sky: '#301018',
    floor: '#28141c',
    wall: '#3a1824',
    accent: '#fb7185',
  },
];

export function themeForLevel(level) {
  let best = HANGAR_THEMES[0];
  for (const t of HANGAR_THEMES) {
    if (level >= t.unlockLevel) best = t;
  }
  return best;
}
