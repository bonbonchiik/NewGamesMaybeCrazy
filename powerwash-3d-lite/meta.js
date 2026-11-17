/**
 * Meta-progression: XP/levels, quest chain, random world events.
 */

export function xpForLevel(level) {
  return Math.floor(40 + (level - 1) * 28 + Math.pow(level - 1, 1.35) * 12);
}

export function levelFromXp(xp) {
  let level = 1;
  let remaining = Math.max(0, xp | 0);
  while (level < 99) {
    const need = xpForLevel(level);
    if (remaining < need) break;
    remaining -= need;
    level += 1;
  }
  return { level, xpIntoLevel: remaining, xpNeed: xpForLevel(level) };
}

export function moneyRewardForLevel(level) {
  return 25 + level * 18;
}

/** Sequential quest chain — at least 15 steps. */
export const QUEST_CHAIN = [
  { id: 'q1', text: 'Отмой 15% грязи', type: 'cleanPercentTotal', target: 15, reward: 25, xp: 15 },
  { id: 'q2', text: 'Заработай $50', type: 'earnMoney', target: 50, reward: 30, xp: 18 },
  { id: 'q3', text: 'Полностью очисти 1 объект', type: 'cleanObjects', target: 1, reward: 45, xp: 25 },
  { id: 'q4', text: 'Купи любое улучшение', type: 'buyUpgrades', target: 1, reward: 35, xp: 20 },
  { id: 'q5', text: 'Отмой ещё 40% грязи', type: 'cleanPercentTotal', target: 55, reward: 40, xp: 22 },
  { id: 'q6', text: 'Заработай $200 всего', type: 'earnMoney', target: 200, reward: 55, xp: 28 },
  { id: 'q7', text: 'Очисти 2 объекта', type: 'cleanObjects', target: 2, reward: 70, xp: 35 },
  { id: 'q8', text: 'Активируй Турбо 1 раз', type: 'useTurbo', target: 1, reward: 50, xp: 25 },
  { id: 'q9', text: 'Достигни 2 уровня мойщика', type: 'reachLevel', target: 2, reward: 60, xp: 20 },
  { id: 'q10', text: 'Купи 2 улучшения', type: 'buyUpgrades', target: 2, reward: 65, xp: 30 },
  { id: 'q11', text: 'Очисти 3 объекта', type: 'cleanObjects', target: 3, reward: 90, xp: 40 },
  { id: 'q12', text: 'Собери Золотой ящик', type: 'collectCrates', target: 1, reward: 80, xp: 35 },
  { id: 'q13', text: 'Поймай Золотую лихорадку', type: 'goldRush', target: 1, reward: 75, xp: 30 },
  { id: 'q14', text: 'Очисти 5 объектов', type: 'cleanObjects', target: 5, reward: 120, xp: 50 },
  { id: 'q15', text: 'Достигни 4 уровня', type: 'reachLevel', target: 4, reward: 140, xp: 45 },
  { id: 'q16', text: 'Заработай $1000 всего', type: 'earnMoney', target: 1000, reward: 180, xp: 60 },
  { id: 'q17', text: 'Отмой редкий объект', type: 'cleanRare', target: 1, reward: 200, xp: 70 },
  { id: 'q18', text: 'Собери 3 золотых ящика', type: 'collectCrates', target: 3, reward: 220, xp: 75 },
];

export function getQuest(index) {
  if (index < 0) return null;
  if (index >= QUEST_CHAIN.length) {
    // Endless soft loop of harder earn/clean goals
    const loop = index - QUEST_CHAIN.length;
    return {
      id: `loop_${loop}`,
      text: `Заработай ещё $${300 + loop * 150}`,
      type: 'earnMoney',
      target: 300 + loop * 150,
      reward: 100 + loop * 40,
      xp: 40 + loop * 10,
      loop: true,
      baselineKey: 'moneyEarnedAtQuestStart',
    };
  }
  return QUEST_CHAIN[index];
}

export function questProgressValue(quest, stats) {
  if (!quest) return 0;
  switch (quest.type) {
    case 'cleanPercentTotal':
      return stats.cleanPercentTotal || 0;
    case 'earnMoney':
      return quest.loop
        ? Math.max(0, (stats.moneyEarned || 0) - (stats.moneyEarnedAtQuestStart || 0))
        : stats.moneyEarned || 0;
    case 'cleanObjects':
      return stats.objectsCleaned || 0;
    case 'buyUpgrades':
      return stats.upgradesBought || 0;
    case 'useTurbo':
      return stats.turboUsed || 0;
    case 'reachLevel':
      return stats.level || 1;
    case 'collectCrates':
      return stats.cratesCollected || 0;
    case 'goldRush':
      return stats.goldRushSeen || 0;
    case 'cleanRare':
      return stats.raresCleaned || 0;
    default:
      return 0;
  }
}

export const EVENT_TYPES = ['gold_rush', 'gold_crate', 'rare_job'];

export function nextEventDelayMs() {
  return 45000 + Math.random() * 15000;
}

export function pickEventType(exclude) {
  const pool = EVENT_TYPES.filter((t) => t !== exclude);
  return pool[Math.floor(Math.random() * pool.length)];
}
