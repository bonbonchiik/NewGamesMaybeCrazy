import { PlatformSDK } from './platform.js';

/** Content unlock tiers by meta level */
export const CONTENT_TIERS = [
  { level: 1, label: 'Новичок', unlocks: ['pistol', 'shotgun'] },
  { level: 2, label: 'Боец', unlocks: ['smg', 'rifle'] },
  { level: 3, label: 'Штурмовик', unlocks: ['crossbow', 'flamethrower'] },
  { level: 4, label: 'Спецназ', unlocks: ['freeze', 'sniper'] },
  { level: 5, label: 'Элита', unlocks: ['rocket', 'laser'] },
  { level: 7, label: 'Легенда', unlocks: ['plasma', 'grenade'] },
  { level: 9, label: 'Апокалипсис', unlocks: ['district_industrial', 'district_neon'] },
];

/** 16 sequential live quests */
export const QUEST_CHAIN = [
  { id: 'q1', text: 'Убей 10 зомби', stat: 'kills', target: 10, reward: 25, xp: 15 },
  { id: 'q2', text: 'Собери 80 монет', stat: 'coins', target: 80, reward: 30, xp: 18 },
  { id: 'q3', text: 'Дойди до волны 2', stat: 'wave', target: 2, reward: 35, xp: 20 },
  { id: 'q4', text: 'Купи оружие в магазине', stat: 'buys', target: 1, reward: 40, xp: 22 },
  { id: 'q5', text: 'Убей 5 бегунов', stat: 'runners', target: 5, reward: 45, xp: 25 },
  { id: 'q6', text: 'Подбери 3 XP-орба', stat: 'xpPickups', target: 3, reward: 40, xp: 20 },
  { id: 'q7', text: 'Выбери 2 перка', stat: 'perks', target: 2, reward: 50, xp: 28 },
  { id: 'q8', text: 'Убей 3 танка', stat: 'tanks', target: 3, reward: 60, xp: 30 },
  { id: 'q9', text: 'Собери 250 монет', stat: 'coins', target: 250, reward: 70, xp: 35 },
  { id: 'q10', text: 'Дойди до волны 4', stat: 'wave', target: 4, reward: 80, xp: 40 },
  { id: 'q11', text: 'Взорви 4 камикадзе', stat: 'kamikaze', target: 4, reward: 75, xp: 38 },
  { id: 'q12', text: 'Убей 60 врагов', stat: 'kills', target: 60, reward: 90, xp: 45 },
  { id: 'q13', text: 'Активируй ивент 2 раза', stat: 'events', target: 2, reward: 85, xp: 42 },
  { id: 'q14', text: 'Дойди до волны 6', stat: 'wave', target: 6, reward: 110, xp: 55 },
  { id: 'q15', text: 'Убей редкого элитного', stat: 'elites', target: 1, reward: 120, xp: 60 },
  { id: 'q16', text: 'Набери 1500 очков', stat: 'score', target: 1500, reward: 150, xp: 80 },
];

export function xpToNext(level) {
  return Math.floor(40 + level * 28 + level * level * 4);
}

export function metaXpToNext(level) {
  return Math.floor(50 + level * 40 + level * level * 6);
}

export class MetaProgression {
  constructor() {
    this.metaLevel = PlatformSDK.getItem('metaLevel', 1) || 1;
    this.metaXp = PlatformSDK.getItem('metaXp', 0) || 0;
    this.questIndex = PlatformSDK.getItem('questIndex', 0) || 0;
    this.questProgress = PlatformSDK.getItem('questProgress', 0) || 0;
    this.questReady = false;
    this.stats = PlatformSDK.getItem('runStats', null) || this._emptyStats();
    this.questBaseline = PlatformSDK.getItem('questBaseline', null) || this._emptyStats();
    this.unlocked = new Set(PlatformSDK.getItem('unlocked', ['pistol', 'shotgun']) || ['pistol', 'shotgun']);
    this.district = PlatformSDK.getItem('district', 'crossroads') || 'crossroads';
    this._syncTierUnlocks();
    this._updateQuestProgress();
  }

  _emptyStats() {
    return {
      kills: 0, coins: 0, wave: 0, buys: 0, runners: 0, tanks: 0, kamikaze: 0,
      xpPickups: 0, perks: 0, events: 0, elites: 0, score: 0, spitters: 0, bosses: 0,
    };
  }

  save() {
    PlatformSDK.setItem('metaLevel', this.metaLevel);
    PlatformSDK.setItem('metaXp', this.metaXp);
    PlatformSDK.setItem('questIndex', this.questIndex);
    PlatformSDK.setItem('questProgress', this.questProgress);
    PlatformSDK.setItem('unlocked', [...this.unlocked]);
    PlatformSDK.setItem('district', this.district);
    PlatformSDK.setItem('runStats', this.stats);
    PlatformSDK.setItem('questBaseline', this.questBaseline);
  }

  _syncTierUnlocks() {
    for (const tier of CONTENT_TIERS) {
      if (this.metaLevel >= tier.level) {
        for (const id of tier.unlocks) this.unlocked.add(id);
      }
    }
  }

  isUnlocked(id) {
    return this.unlocked.has(id);
  }

  currentQuest() {
    if (this.questIndex >= QUEST_CHAIN.length) return null;
    return QUEST_CHAIN[this.questIndex];
  }

  track(stat, amount = 1) {
    if (this.stats[stat] == null) this.stats[stat] = 0;
    // For wave/score use max; for others accumulate
    if (stat === 'wave' || stat === 'score') {
      this.stats[stat] = Math.max(this.stats[stat], amount);
    } else {
      this.stats[stat] += amount;
    }
    this._updateQuestProgress();
    this.save();
  }

  _questValue(stat) {
    // wave/score are absolute milestones; others are delta since quest started
    if (stat === 'wave' || stat === 'score') return this.stats[stat] || 0;
    return (this.stats[stat] || 0) - (this.questBaseline[stat] || 0);
  }

  _updateQuestProgress() {
    const q = this.currentQuest();
    if (!q || this.questReady) return;
    const val = Math.max(0, this._questValue(q.stat));
    this.questProgress = Math.min(q.target, val);
    if (this.questProgress >= q.target) this.questReady = true;
  }

  /** Claim current quest; returns reward info or null */
  claim(mult = 1) {
    const q = this.currentQuest();
    if (!q || !this.questReady) return null;
    const reward = {
      coins: Math.floor(q.reward * mult),
      xp: Math.floor(q.xp * mult),
      quest: q,
    };
    this.questIndex += 1;
    this.questProgress = 0;
    this.questReady = false;
    this.questBaseline = { ...this.stats };
    this._updateQuestProgress();
    this.save();
    return reward;
  }

  addMetaXp(amount) {
    this.metaXp += amount;
    const leveled = [];
    while (this.metaXp >= metaXpToNext(this.metaLevel)) {
      this.metaXp -= metaXpToNext(this.metaLevel);
      this.metaLevel += 1;
      this._syncTierUnlocks();
      const tier = CONTENT_TIERS.find((t) => t.level === this.metaLevel);
      leveled.push({ level: this.metaLevel, tier });
    }
    this.save();
    return leveled;
  }
}

export class EventDirector {
  constructor() {
    this.timer = 12 + Math.random() * 8;
    this.active = null; // { id, timeLeft, ... }
    this.coinMult = 1;
  }

  reset() {
    this.timer = 20 + Math.random() * 15;
    this.active = null;
    this.coinMult = 1;
  }

  update(dt, game) {
    if (this.active) {
      this.active.timeLeft -= dt;
      if (this.active.id === 'goldrush') this.coinMult = 2;
      if (this.active.timeLeft <= 0) {
        if (this.active.id === 'goldrush') this.coinMult = 1;
        this.active = null;
      }
      return null;
    }

    if (game.mode !== 'playing') return null;
    this.timer -= dt;
    if (this.timer > 0) return null;

    this.timer = 45 + Math.random() * 15;
    const roll = Math.random();
    if (roll < 0.34) {
      this.active = { id: 'goldrush', timeLeft: 20, title: 'ЗОЛОТАЯ ЛИХОРАДКА', sub: 'x2 монеты на 20 сек!' };
      this.coinMult = 2;
    } else if (roll < 0.67) {
      this.active = { id: 'crate', timeLeft: 0.1, title: 'ЗОЛОТОЙ ЯЩИК', sub: 'Падает с неба — подбери!' };
    } else {
      this.active = { id: 'elite', timeLeft: 0.1, title: 'ЭЛИТНЫЙ РЕЙДЕР', sub: 'Редкий враг с жирной наградой!' };
    }
    game.meta?.track('events', 1);
    return this.active;
  }
}
