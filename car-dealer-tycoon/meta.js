/**
 * Meta-game: XP/levels, content tiers, quest chain, random events.
 */

export const TIER_NAMES = {
  1: 'Эконом',
  2: 'Комфорт',
  3: 'Премиум',
  4: 'Эксклюзив'
};

/** XP required to go from `level` → level+1 */
export function xpForLevel(level) {
  return Math.round(70 + level * 40 + level * level * 2);
}

export function totalXpForLevel(level) {
  let sum = 0;
  for (let i = 1; i < level; i++) sum += xpForLevel(i);
  return sum;
}

export const LEVEL_REWARDS = {
  // level -> { money, unlockNote }
  2: { money: 400, note: 'Открыт тир «Комфорт»' },
  3: { money: 600, note: 'Новые апгрейды мойки' },
  4: { money: 900, note: 'Открыт тир «Премиум»' },
  5: { money: 1200, note: 'Рекламный щит и маркетинг' },
  6: { money: 1600, note: 'Открыт тир «Эксклюзив»' },
  7: { money: 2000, note: 'VIP-лаунж' },
  8: { money: 2600, note: 'Элитные клиенты чаще' },
  9: { money: 3200, note: 'Мастерская II' },
  10: { money: 4000, note: 'Автосалон мечты' }
};

/**
 * Sequential quest chain (15+).
 * type + target; progress tracked in save.
 */
export const QUEST_CHAIN = [
  { id: 'q1', text: 'Купи первую машину', type: 'buy_cars', target: 1, reward: 250, xp: 25 },
  { id: 'q2', text: 'Помой и отремонтируй 1 авто', type: 'wash_cars', target: 1, reward: 300, xp: 30 },
  { id: 'q3', text: 'Продай 1 машину', type: 'sell_cars', target: 1, reward: 400, xp: 40 },
  { id: 'q4', text: 'Заработай $2 000', type: 'earn_money', target: 2000, reward: 350, xp: 35 },
  { id: 'q5', text: 'Купи любое улучшение', type: 'buy_upgrades', target: 1, reward: 500, xp: 45 },
  { id: 'q6', text: 'Продай 3 машины', type: 'sell_cars', target: 3, reward: 700, xp: 55 },
  { id: 'q7', text: 'Успешно поторгуйся 1 раз', type: 'haggle_wins', target: 1, reward: 450, xp: 40 },
  { id: 'q8', text: 'Помой 5 автомобилей', type: 'wash_cars', target: 5, reward: 800, xp: 60 },
  { id: 'q9', text: 'Достигни 3 уровня', type: 'reach_level', target: 3, reward: 900, xp: 70 },
  { id: 'q10', text: 'Заработай $8 000', type: 'earn_money', target: 8000, reward: 1000, xp: 80 },
  { id: 'q11', text: 'Купи 3 улучшения', type: 'buy_upgrades', target: 3, reward: 1200, xp: 90 },
  { id: 'q12', text: 'Продай 8 машин', type: 'sell_cars', target: 8, reward: 1500, xp: 100 },
  { id: 'q13', text: 'Поймай золотой ящик', type: 'crates', target: 1, reward: 1100, xp: 85 },
  { id: 'q14', text: 'Продай VIP-клиенту 2 раза', type: 'vip_sales', target: 2, reward: 1600, xp: 110 },
  { id: 'q15', text: 'Достигни 5 уровня', type: 'reach_level', target: 5, reward: 2000, xp: 130 },
  { id: 'q16', text: 'Заработай $20 000', type: 'earn_money', target: 20000, reward: 2500, xp: 150 },
  { id: 'q17', text: 'Продай 15 машин', type: 'sell_cars', target: 15, reward: 3000, xp: 180 },
  { id: 'q18', text: 'Собери 3 золотых ящика', type: 'crates', target: 3, reward: 2800, xp: 160 }
];

export function getQuest(index) {
  if (index < 0 || index >= QUEST_CHAIN.length) return null;
  return QUEST_CHAIN[index];
}

export const EVENT_TYPES = [
  {
    id: 'gold_rush',
    title: 'ЗОЛОТАЯ ЛИХОРАДКА!',
    desc: 'x2 доход на 20 секунд',
    weight: 3
  },
  {
    id: 'golden_crate',
    title: 'ЗОЛОТОЙ ЯЩИК!',
    desc: 'Подбери ящик на площадке',
    weight: 3
  },
  {
    id: 'rare_collector',
    title: 'РЕДКИЙ КОЛЛЕКЦИОНЕР!',
    desc: 'Особый клиент с жирной ценой',
    weight: 2
  },
  {
    id: 'flash_sale',
    title: 'РАСПРОДАЖА АУКЦИОНА!',
    desc: 'Закупка −25% на 25 секунд',
    weight: 2
  },
  {
    id: 'celebrity',
    title: 'ЗВЕЗДА НА ПЛОЩАДКЕ!',
    desc: 'Знаменитость ищет авто',
    weight: 1
  }
];

export function pickWeightedEvent() {
  const total = EVENT_TYPES.reduce((s, e) => s + e.weight, 0);
  let r = Math.random() * total;
  for (const e of EVENT_TYPES) {
    r -= e.weight;
    if (r <= 0) return e;
  }
  return EVENT_TYPES[0];
}

/** Expanded upgrade catalog (apply mutates save state). */
export function buildUpgradeDefs() {
  return [
    {
      id: 'slot3', title: 'Слот №3', desc: 'Третье парковочное место.',
      price: 1800, minLevel: 1,
      apply: (s) => { s.unlockedSlots = Math.max(s.unlockedSlots, 3); }
    },
    {
      id: 'slot4', title: 'Слот №4', desc: 'Четвёртое место.',
      price: 3200, minLevel: 2, requires: 'slot3',
      apply: (s) => { s.unlockedSlots = Math.max(s.unlockedSlots, 4); }
    },
    {
      id: 'slot5', title: 'Слот №5', desc: 'Пятое место.',
      price: 5200, minLevel: 3, requires: 'slot4',
      apply: (s) => { s.unlockedSlots = Math.max(s.unlockedSlots, 5); }
    },
    {
      id: 'slot6', title: 'Слот №6', desc: 'Все 6 мест.',
      price: 8000, minLevel: 4, requires: 'slot5',
      apply: (s) => { s.unlockedSlots = 6; }
    },
    {
      id: 'wash1', title: 'Быстрая мойка I', desc: 'Мойка на 30% быстрее.',
      price: 1500, minLevel: 1,
      apply: (s) => { s.washSpeedLevel = Math.max(s.washSpeedLevel, 1); }
    },
    {
      id: 'wash2', title: 'Быстрая мойка II', desc: 'Мойка −50% времени.',
      price: 4000, minLevel: 3, requires: 'wash1',
      apply: (s) => { s.washSpeedLevel = Math.max(s.washSpeedLevel, 2); }
    },
    {
      id: 'wash3', title: 'Автомойка Pro', desc: 'Мойка −65% времени.',
      price: 9000, minLevel: 5, requires: 'wash2',
      apply: (s) => { s.washSpeedLevel = Math.max(s.washSpeedLevel, 3); }
    },
    {
      id: 'vip1', title: 'VIP-клиенты', desc: 'Чаще щедрые VIP.',
      price: 2500, minLevel: 2,
      apply: (s) => { s.vipLevel = Math.max(s.vipLevel, 1); }
    },
    {
      id: 'vip2', title: 'VIP-клуб', desc: 'Ещё больше VIP.',
      price: 6000, minLevel: 4, requires: 'vip1',
      apply: (s) => { s.vipLevel = Math.max(s.vipLevel, 2); }
    },
    {
      id: 'vip3', title: 'VIP-лаунж', desc: 'Максимум VIP-трафика.',
      price: 14000, minLevel: 7, requires: 'vip2',
      apply: (s) => { s.vipLevel = Math.max(s.vipLevel, 3); }
    },
    {
      id: 'marketing1', title: 'Реклама в городе', desc: '+10% к цене продажи.',
      price: 3500, minLevel: 3,
      apply: (s) => { s.marketingLevel = Math.max(s.marketingLevel || 0, 1); }
    },
    {
      id: 'marketing2', title: 'Билборд у трассы', desc: '+20% к цене продажи.',
      price: 7500, minLevel: 5, requires: 'marketing1',
      apply: (s) => { s.marketingLevel = Math.max(s.marketingLevel || 0, 2); }
    },
    {
      id: 'mechanic1', title: 'Мастерская', desc: 'Ремонт даёт +5% к ask.',
      price: 2800, minLevel: 2,
      apply: (s) => { s.mechanicLevel = Math.max(s.mechanicLevel || 0, 1); }
    },
    {
      id: 'mechanic2', title: 'Мастерская II', desc: 'Ремонт даёт +12% к ask.',
      price: 8500, minLevel: 6, requires: 'mechanic1',
      apply: (s) => { s.mechanicLevel = Math.max(s.mechanicLevel || 0, 2); }
    },
    {
      id: 'showroom', title: 'Стеклянный шоурум', desc: 'Клиенты приходят чаще.',
      price: 11000, minLevel: 5,
      apply: (s) => { s.showroomLevel = Math.max(s.showroomLevel || 0, 1); }
    },
    {
      id: 'cafe', title: 'Кофейня для клиентов', desc: 'Клиенты ждут дольше.',
      price: 6500, minLevel: 4,
      apply: (s) => { s.cafeLevel = Math.max(s.cafeLevel || 0, 1); }
    },
    {
      id: 'security', title: 'Охрана площадки', desc: 'Бонус к оффлайн-доходу.',
      price: 5000, minLevel: 3,
      apply: (s) => { s.securityLevel = Math.max(s.securityLevel || 0, 1); }
    },
    {
      id: 'detailing', title: 'Детейлинг-центр', desc: 'После мойки ask ×1.1.',
      price: 12000, minLevel: 6,
      apply: (s) => { s.detailingLevel = Math.max(s.detailingLevel || 0, 1); }
    }
  ];
}

export function sellMultBonus(state) {
  let m = 1;
  const mk = state.marketingLevel || 0;
  if (mk >= 1) m += 0.1;
  if (mk >= 2) m += 0.1;
  const mech = state.mechanicLevel || 0;
  if (mech >= 1) m += 0.05;
  if (mech >= 2) m += 0.07;
  if ((state.detailingLevel || 0) >= 1) m += 0.1;
  return m;
}

export function customerSpawnInterval(state) {
  let base = 7;
  if ((state.showroomLevel || 0) >= 1) base -= 1.5;
  if ((state.vipLevel || 0) >= 3) base -= 0.8;
  return Math.max(4, base);
}
