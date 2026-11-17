/**
 * Цепочка из 18 последовательных заданий с наградами.
 */

export const QUEST_CHAIN = [
  { id: 'dig_10',      text: 'Выкопай 10 блоков',           check: (s) => s.blocks >= 10,     reward: 30,  xp: 15 },
  { id: 'coins_40',    text: 'Заработай 40 монет (продажа)', check: (s) => s.sold >= 40,      reward: 40,  xp: 20 },
  { id: 'depth_5',     text: 'Спустись на 5 м',              check: (s) => s.depth >= 5,      reward: 35,  xp: 18 },
  { id: 'upgrade_1',   text: 'Купи любое улучшение',        check: (s) => s.upgrades >= 1,   reward: 50,  xp: 25 },
  { id: 'pack_full',   text: 'Заполни рюкзак полностью',    check: (s) => s.packFulls >= 1,  reward: 45,  xp: 22 },
  { id: 'coal_5',      text: 'Собери 5 угля',               check: (s) => (s.ores.coal || 0) >= 5, reward: 55, xp: 28 },
  { id: 'depth_15',    text: 'Достигни 15 м глубины',       check: (s) => s.depth >= 15,     reward: 70,  xp: 35 },
  { id: 'drill_2',     text: 'Улучши бур 2 раза',           check: (s) => s.drillLv >= 2,    reward: 80,  xp: 40 },
  { id: 'sold_200',    text: 'Продай руды на 200 монет',    check: (s) => s.sold >= 200,     reward: 90,  xp: 45 },
  { id: 'iron_3',      text: 'Собери 3 железа',             check: (s) => (s.ores.iron || 0) >= 3, reward: 100, xp: 50 },
  { id: 'depth_30',    text: 'Достигни 30 м',               check: (s) => s.depth >= 30,     reward: 120, xp: 55 },
  { id: 'jet_1',       text: 'Улучши джетпак',              check: (s) => s.jetLv >= 1,      reward: 110, xp: 50 },
  { id: 'gold_2',      text: 'Найди 2 золота',              check: (s) => (s.ores.gold || 0) >= 2, reward: 140, xp: 60 },
  { id: 'level_5',     text: 'Достигни 5 уровня шахтёра',   check: (s) => s.playerLevel >= 5, reward: 160, xp: 70 },
  { id: 'depth_50',    text: 'Достигни 50 м',               check: (s) => s.depth >= 50,     reward: 200, xp: 80 },
  { id: 'upgrades_8',  text: 'Купи 8 улучшений суммарно',   check: (s) => s.upgrades >= 8,  reward: 220, xp: 90 },
  { id: 'emerald_1',   text: 'Найди изумруд',               check: (s) => (s.ores.emerald || 0) >= 1, reward: 250, xp: 100 },
  { id: 'depth_70',    text: 'Достигни 70 м — к ядру!',     check: (s) => s.depth >= 70,     reward: 350, xp: 120 },
];

export class QuestSystem {
  constructor() {
    this.index = 0;
    this.completed = false; // текущее выполнено, ждёт claim
    this.claimedAll = false;
    this.packFulls = 0;
    this.oresLifetime = {}; // lifetime collected counts
  }

  applySave(data) {
    if (!data) return;
    this.index = data.questIndex ?? 0;
    this.completed = !!data.questReady;
    this.claimedAll = !!data.questsDone;
    this.packFulls = data.packFulls ?? 0;
    this.oresFound = { ...(data.oresFound || {}) };
    if (this.index >= QUEST_CHAIN.length) {
      this.claimedAll = true;
      this.completed = false;
    }
  }

  serialize() {
    return {
      questIndex: this.index,
      questReady: this.completed,
      questsDone: this.claimedAll,
      packFulls: this.packFulls,
      oresFound: { ...this.oresFound },
    };
  }

  get current() {
    if (this.claimedAll || this.index >= QUEST_CHAIN.length) return null;
    return QUEST_CHAIN[this.index];
  }

  noteOre(key) {
    this.oresFound[key] = (this.oresFound[key] || 0) + 1;
  }

  notePackFull() {
    this.packFulls += 1;
  }

  /**
   * @param {object} stats snapshot from game
   */
  update(stats) {
    if (this.claimedAll || this.completed) return false;
    const q = this.current;
    if (!q) return false;
    const snap = {
      ...stats,
      packFulls: this.packFulls,
      ores: this.oresFound,
    };
    if (q.check(snap)) {
      this.completed = true;
      return true;
    }
    return false;
  }

  claim() {
    if (!this.completed) return null;
    const q = this.current;
    this.completed = false;
    this.index += 1;
    if (this.index >= QUEST_CHAIN.length) {
      this.claimedAll = true;
    }
    return q;
  }
}
