/**
 * Уровни игрока, XP, тиры буров и анлоки контента.
 * Сохранения v1 совместимы: отсутствующие поля заполняются дефолтами.
 */

export const DRILL_TIERS = [
  { id: 'wood',   name: 'Деревянная кирка',  unlockLevel: 1,  powerMul: 1,   color: 0xc4a574 },
  { id: 'iron',   name: 'Железный бур',      unlockLevel: 3,  powerMul: 1.15, color: 0xb0c4d8 },
  { id: 'plasma', name: 'Плазменный бур',    unlockLevel: 7,  powerMul: 1.35, color: 0x5b8cff },
  { id: 'core',   name: 'Бур Ядра',          unlockLevel: 12, powerMul: 1.6,  color: 0xff4d2a },
  { id: 'void',   name: 'Пустотный бур',     unlockLevel: 18, powerMul: 2.0,  color: 0xb14cff },
];

export const CONTENT_TIERS = [
  { level: 1,  title: 'Поверхность',     desc: 'Земля и камень' },
  { level: 2,  title: 'Угольные жилы',   desc: 'Уголь и медь' },
  { level: 4,  title: 'Железный пояс',   desc: 'Железо и серебро' },
  { level: 6,  title: 'Золотая жила',    desc: 'Золото и рубин' },
  { level: 9,  title: 'Кристальные пещеры', desc: 'Изумруд и алмаз' },
  { level: 12, title: 'Мифриловые глубины', desc: 'Мифрил и обсидиан' },
  { level: 15, title: 'Магмовые каверны', desc: 'Магма-камень' },
  { level: 18, title: 'Ядро Земли',      desc: 'Кристалл ядра' },
];

/** Доп. апгрейды, открываются по уровню */
export const EXTRA_UPGRADES = {
  magnet:  { label: 'Магнит руды',   unlockLevel: 5,  base: 0, step: 0.35, baseCost: 80,  costMul: 1.75 },
  luck:    { label: 'Удача жил',     unlockLevel: 8,  base: 0, step: 0.08, baseCost: 120, costMul: 1.8 },
  fortune: { label: 'Удача продажи', unlockLevel: 11, base: 1, step: 0.06, baseCost: 160, costMul: 1.85 },
  lamp:    { label: 'Лампа шлема',   unlockLevel: 6,  base: 1, step: 0.25, baseCost: 90,  costMul: 1.7 },
};

export function xpToNextLevel(level) {
  return Math.round(35 + level * 28 + level * level * 3.5);
}

export function levelRewardCoins(level) {
  return Math.round(25 + level * 18 + level * level * 1.5);
}

export class Progress {
  constructor() {
    this.playerLevel = 1;
    this.xp = 0;
    this.totalBlocksDug = 0;
    this.totalSold = 0;
    this.totalUpgrades = 0;
    this.maxDepth = 0;
    this.drillTierIndex = 0;
    this.levels = { magnet: 0, luck: 0, fortune: 0, lamp: 0 };
    this._pendingLevelUps = [];
  }

  applySave(data) {
    if (!data) return;
    this.playerLevel = data.playerLevel ?? 1;
    this.xp = data.xp ?? 0;
    this.totalBlocksDug = data.totalBlocksDug ?? 0;
    this.totalSold = data.totalSold ?? 0;
    this.totalUpgrades = data.totalUpgrades ?? 0;
    this.maxDepth = data.maxDepth ?? 0;
    this.drillTierIndex = data.drillTierIndex ?? 0;
    this.levels = { magnet: 0, luck: 0, fortune: 0, lamp: 0, ...(data.extraLevels || {}) };
    this._syncDrillTier();
  }

  serialize() {
    return {
      playerLevel: this.playerLevel,
      xp: this.xp,
      totalBlocksDug: this.totalBlocksDug,
      totalSold: this.totalSold,
      totalUpgrades: this.totalUpgrades,
      maxDepth: this.maxDepth,
      drillTierIndex: this.drillTierIndex,
      extraLevels: { ...this.levels },
    };
  }

  get xpNeeded() {
    return xpToNextLevel(this.playerLevel);
  }

  get xpPct() {
    return Math.min(1, this.xp / this.xpNeeded);
  }

  get drillTier() {
    return DRILL_TIERS[Math.min(this.drillTierIndex, DRILL_TIERS.length - 1)];
  }

  get fortuneMul() {
    return EXTRA_UPGRADES.fortune.base + this.levels.fortune * EXTRA_UPGRADES.fortune.step;
  }

  get luckBonus() {
    return this.levels.luck * EXTRA_UPGRADES.luck.step;
  }

  get magnetRange() {
    return this.levels.magnet * EXTRA_UPGRADES.magnet.step;
  }

  get lampMul() {
    return EXTRA_UPGRADES.lamp.base + this.levels.lamp * EXTRA_UPGRADES.lamp.step;
  }

  isUpgradeUnlocked(key) {
    const u = EXTRA_UPGRADES[key];
    if (!u) return true;
    return this.playerLevel >= u.unlockLevel;
  }

  upgradeCost(key) {
    const u = EXTRA_UPGRADES[key];
    return Math.round(u.baseCost * (u.costMul ** this.levels[key]));
  }

  tryBuyExtra(key, player) {
    if (!this.isUpgradeUnlocked(key)) return false;
    const cost = this.upgradeCost(key);
    if (player.coins < cost) return false;
    player.coins -= cost;
    this.levels[key] += 1;
    this.totalUpgrades += 1;
    return true;
  }

  _syncDrillTier() {
    let best = 0;
    for (let i = 0; i < DRILL_TIERS.length; i++) {
      if (this.playerLevel >= DRILL_TIERS[i].unlockLevel) best = i;
    }
    this.drillTierIndex = best;
  }

  addXp(amount) {
    if (amount <= 0) return [];
    this.xp += amount;
    const ups = [];
    while (this.xp >= this.xpNeeded) {
      this.xp -= this.xpNeeded;
      this.playerLevel += 1;
      this._syncDrillTier();
      const reward = levelRewardCoins(this.playerLevel);
      const tier = CONTENT_TIERS.filter((t) => t.level <= this.playerLevel).at(-1);
      ups.push({
        level: this.playerLevel,
        reward,
        tierTitle: tier?.title || '',
        drill: this.drillTier,
      });
    }
    this._pendingLevelUps.push(...ups);
    return ups;
  }

  drainLevelUps() {
    const list = this._pendingLevelUps.splice(0);
    return list;
  }

  noteDepth(depth) {
    if (depth > this.maxDepth) this.maxDepth = depth;
  }

  noteBlockDug(type) {
    this.totalBlocksDug += 1;
    const base = 2 + Math.floor((type?.price || 1) / 8);
    return this.addXp(base);
  }

  noteSold(amount) {
    this.totalSold += amount;
    return this.addXp(Math.max(1, Math.floor(amount / 8)));
  }

  noteUpgrade() {
    this.totalUpgrades += 1;
    return this.addXp(12);
  }

  unlockedTier() {
    return CONTENT_TIERS.filter((t) => this.playerLevel >= t.level);
  }
}
