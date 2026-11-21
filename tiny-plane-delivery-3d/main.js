import * as THREE from 'three';
import { PlaneController, getPlaneDef } from './plane.js';
import { IslandsWorld } from './islands.js';
import {
  GameUI,
  GameAudio,
  defaultSave,
  upgradeCost,
  SAVE_KEY,
} from './ui.js';
import {
  XP_PER_LEVEL,
  xpProgress,
  tierForLevel,
  getQuest,
  questProgress,
  buildStats,
  nextEventDelay,
  pickRandomEvent,
} from './meta.js';

/**
 * Unified ads + persistence facade.
 * Swap the internals for CrazyGames / Yandex Games before publish.
 */
export const PlatformSDK = {
  platform: 'local', // 'local' | 'crazygames' | 'yandex'

  async init() {
    // Hook example:
    // if (window.CrazyGames?.SDK) { await CrazyGames.SDK.init(); this.platform = 'crazygames'; }
    // if (window.YaGames) { this._ysdk = await YaGames.init(); this.platform = 'yandex'; }
    return this.platform;
  },

  save(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      // CrazyGames: CrazyGames.SDK.data.setItem(key, JSON.stringify(data));
      // Yandex: this._ysdk?.getStorage?.()...
      return true;
    } catch (err) {
      console.warn('[PlatformSDK] save failed', err);
      return false;
    }
  },

  load(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      // CrazyGames / Yandex equivalents go here
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      console.warn('[PlatformSDK] load failed', err);
      return fallback;
    }
  },

  /**
   * Rewarded video. Always resolves; `ok` means reward granted.
   * @param {string} placement
   * @returns {Promise<{ok: boolean}>}
   */
  showRewarded(placement = 'default') {
    return new Promise((resolve) => {
      // Production:
      // CrazyGames.SDK.ad.requestAd('rewarded', { adFinished: () => resolve({ok:true}), adError: () => resolve({ok:false}) })
      // Yandex: this._ysdk.getRewardedVideo({ callbacks... })
      console.info(`[PlatformSDK] rewarded mock (${placement})`);
      setTimeout(() => resolve({ ok: true }), 350);
    });
  },

  /**
   * Interstitial. Fire-and-forget friendly.
   * @param {string} placement
   */
  async showInterstitial(placement = 'default') {
    console.info(`[PlatformSDK] interstitial mock (${placement})`);
    // CrazyGames.SDK.ad.requestAd('midgame', ...)
    return { ok: true };
  },

  gameplayStart() {
    // CrazyGames.SDK.game.gameplayStart()
  },

  gameplayStop() {
    // CrazyGames.SDK.game.gameplayStop()
  },
};

// ---------------------------------------------------------------------------
// Game bootstrap
// ---------------------------------------------------------------------------

const canvas = document.getElementById('game-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 700);

let world = null;
let plane = null;
let ui = null;
let audio = null;
let save = defaultSave();
let order = null;
let arrow = null;
let cargoMarker = null;
let running = false;
let paused = false;
let lastPay = 0;
let lastPayClaimed = false;
let raf = 0;
let lastT = 0;
let particleBursts = [];
let keys = Object.create(null);
let boundKeyDown = null;
let boundKeyUp = null;
let boundResize = null;
let started = false;
let crashHandled = false;
let pendingStart = false;
let menuOrbit = true;
let menuAngle = 0;
let incomeMul = 1;
let incomeMulLeft = 0;
let eventTimer = 0;
let activeEvent = null;
let goldenCrate = null;
let lastTrickSeen = 0;
let userPaused = false;
let questClaiming = false;

const tmpV = new THREE.Vector3();

async function boot() {
  await PlatformSDK.init();
  save = loadSave();

  audio = new GameAudio();
  ui = new GameUI({
    audio,
    onHangarAction: handleHangar,
    onAdAction: handleAd,
    onBonusClaim: handleBonusClaim,
    onStart: startGame,
    getHangarState: hangarState,
    onQuestClaim: handleQuestClaim,
    onPauseToggle: handlePauseToggle,
    onQualityChange: applyGraphicsQuality,
    onResultContinue: () => {
      if (!lastPayClaimed) {
        grantMoney(lastPay, { applyEventMul: false });
        lastPayClaimed = true;
      }
      respawnAfterResult();
    },
  });

  const q = ui.loadQuality();
  // Do not persist yet — stamping lastVisit here would kill offline bonus.
  applyGraphicsQuality(q, { persistSave: false });

  world = new IslandsWorld(scene);
  const def = getPlaneDef(save.equipped);
  plane = new PlaneController(scene, camera, def, save.upgrades);
  placeAtIsland(world.getIslandById('harbor') || world.islands[0], true);

  arrow = createArrow();
  scene.add(arrow);

  ui.updateHud({
    money: save.money,
    fuel: plane.fuel,
    maxFuel: plane.maxFuel,
    speed: plane.speed,
  });
  refreshXpUi();
  refreshQuestUi();

  eventTimer = nextEventDelay();

  bindInput();
  // Keep splash clean: retention modal waits until Play.
  // Snapshot lastVisit before any later persist stamps "now".
  save._bootLastVisit = save.lastVisit || Date.now();
  persist({ updateVisit: false });

  document.getElementById('game-root')?.classList.add('boot-splash');

  lastT = performance.now();
  raf = requestAnimationFrame(frame);

  window.addEventListener('beforeunload', persistSoft);
}

function loadSave() {
  const data = PlatformSDK.load(SAVE_KEY, null);
  if (!data || typeof data !== 'object') return defaultSave();
  return {
    ...defaultSave(),
    ...data,
    upgrades: { ...defaultSave().upgrades, ...(data.upgrades || {}) },
    ownedPlanes: Array.isArray(data.ownedPlanes) ? data.ownedPlanes : ['cropduster'],
  };
}

function persist({ updateVisit = true } = {}) {
  if (updateVisit) save.lastVisit = Date.now();
  PlatformSDK.save(SAVE_KEY, save);
}

function persistSoft() {
  try {
    persist();
  } catch { /* ignore */ }
}

function maybeShowRetention() {
  const now = Date.now();
  const dayMs = 86400000;
  const lastDaily = save.lastDaily || 0;
  const lastVisit = save._bootLastVisit || save.lastVisit || now;
  const awayMs = Math.max(0, now - lastVisit);

  // Daily bonus once per calendar-ish day
  if (now - lastDaily > dayMs) {
    const amount = 50 + Math.min(80, (save.deliveries || 0) * 2);
    ui.showBonus({
      title: 'Ежедневный бонус',
      desc: 'Заходи каждый день — получай монеты на новые самолёты!',
      amount,
    });
    ui._bonusKind = 'daily';
    return true;
  }

  // Offline income if away > 3 minutes
  if (awayMs > 3 * 60 * 1000) {
    const minutes = Math.min(120, awayMs / 60000);
    const amount = Math.max(15, Math.floor(minutes * 2.5));
    ui.showBonus({
      title: 'Оффлайн-доход',
      desc: `Пока тебя не было (~${Math.floor(minutes)} мин), ангар подкопил монеты.`,
      amount,
    });
    ui._bonusKind = 'offline';
    return true;
  }
  return false;
}

function beginGameplay() {
  if (started) return;
  started = true;
  running = true;
  paused = false;
  userPaused = false;
  menuOrbit = false;
  camera.fov = 55;
  camera.updateProjectionMatrix();
  document.getElementById('game-root')?.classList.remove('boot-splash');
  PlatformSDK.gameplayStart();
  audio.unlock();

  if (!save.tutorialDone) {
    ui.setOnboardingDone(false);
    ui.showOnboarding('Тяни стик / W — лети к грузу на другом острове!');
    setTimeout(() => {
      if (!ui.isOnboardingDone()) ui.markOnboardingDone();
    }, 8000);
  } else {
    ui.setOnboardingDone(true);
  }

  offerOrder();
  refreshQuestUi();
}

function startGame() {
  audio.unlock();
  document.getElementById('game-root')?.classList.remove('boot-splash');
  // Show daily/offline after splash dismiss, then wait for claim if needed.
  const hasBonus = maybeShowRetention();
  if (hasBonus || ui.isBonusOpen()) {
    pendingStart = true;
    paused = true;
    menuOrbit = true; // keep scenic orbit under the bonus card
    return;
  }
  beginGameplay();
}

function placeAtIsland(island, hardCam = false) {
  const p = world.getRunwayPoint(island, -0.55);
  // Face along runway toward +local Z (takeoff direction).
  const yaw = (island.runwayYaw || 0) + Math.PI;
  plane.spawn(p, yaw);
  crashHandled = false;
  if (hardCam) plane._snapCamera(true);
}

function createArrow() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffc14a,
    emissive: 0xff8a00,
    emissiveIntensity: 0.75,
    roughness: 0.3,
    metalness: 0.2,
  });
  // Flat chevron pointer — reads as a direction, not an "!"
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 3), mat);
  tip.rotation.x = Math.PI / 2;
  tip.position.z = -0.35;
  g.add(tip);
  const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.18), mat);
  wingL.position.set(-0.28, 0, 0.15);
  wingL.rotation.y = 0.55;
  g.add(wingL);
  const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.1, 0.18), mat);
  wingR.position.set(0.28, 0, 0.15);
  wingR.rotation.y = -0.55;
  g.add(wingR);
  g.visible = false;
  return g;
}

function createCargoMarker(pos) {
  clearCargoMarker();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.1, 1.1),
    new THREE.MeshStandardMaterial({
      color: 0xff9f1c,
      emissive: 0xff7a00,
      emissiveIntensity: 0.35,
    }),
  );
  mesh.position.copy(pos);
  mesh.position.y += 0.8;
  mesh.castShadow = true;
  mesh.scale.setScalar(0.01);
  scene.add(mesh);
  cargoMarker = { mesh, pop: 0, bob: 0 };
}

function clearCargoMarker() {
  if (!cargoMarker) return;
  scene.remove(cargoMarker.mesh);
  cargoMarker.mesh.geometry.dispose();
  cargoMarker.mesh.material.dispose();
  cargoMarker = null;
}

function offerOrder() {
  const here = nearestIsland(plane.group.position);
  // Always require a flight to the pickup island (never auto-grab on current runway).
  const from = world.randomIsland(here.id);
  const to = world.randomIsland(from.id);
  const vip = !!save._pendingVip;
  save._pendingVip = false;
  order = {
    fromId: from.id,
    toId: to.id,
    fromName: from.name,
    toName: to.name,
    picked: false,
    vip,
    startTime: performance.now(),
    readyAt: performance.now() + 600,
    basePay: Math.round((45 + ((Math.random() * 25) | 0)) * (vip ? 2.2 : 1)),
  };
  const pad = world.getPadWorld(from);
  createCargoMarker(pad);
  ui.setMission(
    vip
      ? `⭐ VIP на «${from.name}» — сядь на полосу`
      : `Груз на острове «${from.name}» — сядь на полосу`,
  );
  ui.setX2Visible(false);
}

function nearestIsland(pos) {
  let best = world.islands[0];
  let bestD = Infinity;
  for (const isl of world.islands) {
    const d = isl.position.distanceTo(pos);
    if (d < bestD) {
      bestD = d;
      best = isl;
    }
  }
  return best;
}

function bindInput() {
  boundKeyDown = (e) => {
    keys[e.code] = true;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'Space'].includes(e.code)) {
      ui.markOnboardingDone();
      save.tutorialDone = true;
    }
    if (e.code === 'KeyH') {
      if (ui.isHangarOpen()) ui.closeHangar();
      else {
        ui.renderHangar(hangarState());
        ui.openHangar();
      }
    }
    if (e.code === 'KeyM') {
      audio.toggleMute();
      ui._syncMuteBtn();
    }
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (started) handlePauseToggle();
    }
  };
  boundKeyUp = (e) => {
    keys[e.code] = false;
  };
  boundResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  window.addEventListener('keydown', boundKeyDown);
  window.addEventListener('keyup', boundKeyUp);
  window.addEventListener('resize', boundResize);
}

function readControls() {
  const t = ui.touchInput;
  let pitch = t.pitch;
  let roll = t.roll;
  let yaw = t.yaw;
  let throttle = t.throttle;
  let nitro = t.nitro;
  let brake = t.brake;

  if (keys.KeyW || keys.ArrowUp) pitch -= 1;
  if (keys.KeyS || keys.ArrowDown) pitch += 1;
  if (keys.KeyA || keys.ArrowLeft) roll -= 1;
  if (keys.KeyD || keys.ArrowRight) roll += 1;
  if (keys.KeyQ) yaw -= 1;
  if (keys.KeyE) yaw += 1;
  if (keys.KeyR || keys.Equal || keys.NumpadAdd) throttle = 1;
  if (keys.ShiftLeft || keys.ShiftRight) nitro = true;
  if (keys.Space) brake = true;

  pitch = THREE.MathUtils.clamp(pitch, -1, 1);
  roll = THREE.MathUtils.clamp(roll, -1, 1);
  yaw = THREE.MathUtils.clamp(yaw, -1, 1);

  return { pitch, roll, yaw, throttle, nitro, brake };
}

function hangarState() {
  return {
    money: save.money,
    ownedPlanes: save.ownedPlanes,
    equipped: save.equipped,
    upgrades: save.upgrades,
    level: save.level || 1,
  };
}

function handleHangar(action) {
  if (!action) return;
  if (action.type === 'buyPlane') {
    const def = getPlaneDef(action.id);
    if (!def || save.ownedPlanes.includes(def.id)) return;
    if ((def.unlockLevel || 1) > (save.level || 1)) {
      ui.showToast(`Нужен ур. ${def.unlockLevel}`);
      return;
    }
    if (save.money < def.price) {
      ui.showToast('Не хватает монет');
      return;
    }
    save.money -= def.price;
    save.ownedPlanes.push(def.id);
    save.equipped = def.id;
    plane.setDefinition(def);
    audio.buy();
    spawnBurst(plane.group.position, 0xffd24a);
    ui.floatText(`−${def.price} 🪙`, 50, 40, 'bad');
    ui.floatText(`${def.name}!`, 50, 48, 'good');
    addXp(20);
    persist();
  } else if (action.type === 'equip') {
    if (!save.ownedPlanes.includes(action.id)) return;
    save.equipped = action.id;
    plane.setDefinition(getPlaneDef(action.id));
    audio.ui();
    persist();
  } else if (action.type === 'upgrade') {
    const key = action.id;
    const needLevel = { handling: 2, nitro: 4, cargo: 7 }[key] || 1;
    if ((save.level || 1) < needLevel) {
      ui.showToast(`Нужен ур. ${needLevel}`);
      return;
    }
    const cost = upgradeCost(save.upgrades[key] || 0);
    if (save.money < cost) {
      ui.showToast('Не хватает монет');
      return;
    }
    save.money -= cost;
    save.upgrades[key] = (save.upgrades[key] || 0) + 1;
    save.upgradesBought = (save.upgradesBought || 0) + 1;
    plane.upgrades = save.upgrades;
    if (key === 'fuel') plane.fuel = plane.maxFuel;
    audio.buy();
    spawnBurst(plane.group.position, 0x66f0ff);
    ui.floatText(`Улучшение!`, 50, 42, 'good');
    addXp(15);
    persist();
  }
  ui.updateHud({ money: save.money, fuel: plane.fuel, maxFuel: plane.maxFuel, speed: plane.speed });
  ui.renderHangar(hangarState());
  refreshQuestUi();
}

async function handleAd(kind) {
  if (kind === 'refuel') {
    const res = await PlatformSDK.showRewarded('air_refuel');
    if (res.ok) {
      plane.fuel = plane.maxFuel;
      audio.coin();
      ui.showToast('Дозаправка!');
      ui.floatText('+Топливо', 50, 40, 'good');
      spawnBurst(plane.group.position, 0x3ddc97);
      ui.updateHud({ money: save.money, fuel: plane.fuel, maxFuel: plane.maxFuel, speed: plane.speed });
    }
  } else if (kind === 'x2' || kind === 'resultX2') {
    const res = await PlatformSDK.showRewarded('delivery_x2');
    if (res.ok && !lastPayClaimed) {
      const pay = lastPay * 2;
      grantMoney(pay, { applyEventMul: false });
      lastPayClaimed = true;
      audio.coin();
      ui.hideResult();
      ui.setX2Visible(false);
      ui.floatText(`+${pay} 🪙 x2`, 50, 42, 'good');
      respawnAfterResult();
    }
  }
}

async function handleBonusClaim(withAd) {
  if (!ui.beginBonusClaim()) return;
  const base = ui.getBonusAmount();
  let amount = base;
  // Mark spent immediately so retries / double-taps cannot re-grant.
  if (ui._bonusKind === 'daily') save.lastDaily = Date.now();
  save.lastVisit = Date.now();
  persist();

  if (withAd) {
    const res = await PlatformSDK.showRewarded('daily_x2');
    if (!res.ok) {
      // Keep daily marked spent; still grant base amount as fallback.
      amount = base;
    } else {
      amount = base * 2;
    }
  }
  grantMoney(amount);
  audio.coin();
  ui.hideBonus();
  ui.floatText(`+${amount} 🪙`, 50, 40, 'good');
  persist();

  if (pendingStart) {
    pendingStart = false;
    beginGameplay();
  } else {
    paused = ui.isHangarOpen() || ui.isResultOpen();
  }
}

function grantMoney(amount, { applyEventMul = true } = {}) {
  const mul = applyEventMul && incomeMul > 1 ? incomeMul : 1;
  const gained = Math.round(amount * mul);
  save.money += gained;
  save.totalEarned = (save.totalEarned || 0) + gained;
  ui.updateHud({ money: save.money, fuel: plane.fuel, maxFuel: plane.maxFuel, speed: plane.speed });
  persist();
  refreshQuestUi();
  return gained;
}

function addXp(amount) {
  save.xp = (save.xp || 0) + amount;
  let leveled = false;
  let guard = 0;
  while (save.xp >= XP_PER_LEVEL(save.level || 1) && guard++ < 20) {
    save.xp -= XP_PER_LEVEL(save.level || 1);
    save.level = (save.level || 1) + 1;
    leveled = true;
    const reward = 40 + save.level * 15;
    save.money += reward;
    save.totalEarned = (save.totalEarned || 0) + reward;
    const tier = tierForLevel(save.level);
    audio.levelUp();
    ui.showLevelUp({ level: save.level, tier: tier.label, reward });
    spawnBurst(plane.group.position, 0xffe566);
    spawnBurst(plane.group.position.clone().add(new THREE.Vector3(2, 2, 0)), 0x66f0ff);
    ui.floatText(`Ур. ${save.level}!`, 50, 36, 'good');
  }
  refreshXpUi();
  if (leveled) {
    ui.updateHud({ money: save.money, fuel: plane.fuel, maxFuel: plane.maxFuel, speed: plane.speed });
    persist();
  }
  refreshQuestUi();
}

function refreshXpUi() {
  const level = save.level || 1;
  const { need } = xpProgress(save.xp || 0, level);
  ui.updateXp({
    level,
    xp: save.xp || 0,
    need,
    tierLabel: tierForLevel(level).label,
  });
}

function refreshQuestUi() {
  const idx = save.questIndex || 0;
  const quest = getQuest(idx);
  if (!quest) {
    ui.updateQuest({ doneAll: true });
    return;
  }
  const prog = questProgress(quest, buildStats(save));
  ui.updateQuest({
    title: quest.title,
    desc: quest.desc,
    current: prog.current,
    target: prog.target,
    reward: quest.reward,
    ready: prog.done,
  });
}

async function handleQuestClaim(withAd) {
  if (questClaiming) return;
  const idx = save.questIndex || 0;
  const quest = getQuest(idx);
  if (!quest) return;
  const prog = questProgress(quest, buildStats(save));
  if (!prog.done) return;

  questClaiming = true;
  // Mark claimed up-front (in-memory) to block double taps; persist only after payout.
  save.questIndex = idx + 1;
  refreshQuestUi();

  let reward = quest.reward;
  try {
    if (withAd) {
      try {
        const res = await PlatformSDK.showRewarded('quest_x2');
        if (res?.ok) reward *= 2;
      } catch {
        // Ad failed/rejected — still pay base reward for the completed quest.
      }
    }
    grantMoney(reward, { applyEventMul: true });
    addXp(quest.xp || 25);
    audio.questComplete();
    ui.floatText(`Задание +${reward}🪙`, 50, 40, 'good');
    persist({ updateVisit: false });
  } catch (err) {
    console.warn('[quest] claim payout failed, rolling back index', err);
    save.questIndex = idx;
    refreshQuestUi();
  } finally {
    questClaiming = false;
  }
}

function handlePauseToggle(forceResume) {
  if (!started) return;
  if (forceResume === false) {
    userPaused = false;
    ui.hidePause();
    return;
  }
  userPaused = !userPaused;
  if (userPaused) ui.showPause();
  else ui.hidePause();
}

function applyGraphicsQuality(q, { persistSave = true } = {}) {
  const low = q === 'low';
  renderer.setPixelRatio(low ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !low;
  if (world?.sun) world.sun.castShadow = !low;
  save.graphicsQuality = low ? 'low' : 'high';
  if (persistSave) persist({ updateVisit: false });
}

function clearGoldenCrate() {
  if (!goldenCrate) return;
  scene.remove(goldenCrate.mesh);
  goldenCrate.mesh.geometry.dispose();
  goldenCrate.mesh.material.dispose();
  goldenCrate = null;
}

function spawnGoldenCrate() {
  clearGoldenCrate();
  const origin = plane?.group.position || new THREE.Vector3();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.4, 1.4),
    new THREE.MeshStandardMaterial({
      color: 0xffd700,
      emissive: 0xffaa00,
      emissiveIntensity: 0.7,
      metalness: 0.5,
      roughness: 0.3,
    }),
  );
  mesh.position.set(
    origin.x + (Math.random() - 0.5) * 40,
    origin.y + 35 + Math.random() * 15,
    origin.z + (Math.random() - 0.5) * 40,
  );
  mesh.castShadow = true;
  scene.add(mesh);
  goldenCrate = { mesh, vel: new THREE.Vector3(0, -6, 0), life: 35 };
}

function triggerWorldEvent() {
  const ev = pickRandomEvent(activeEvent?.id);
  activeEvent = { ...ev, left: ev.duration };
  audio.eventFanfare();
  ui.showEventBanner(ev.banner);

  if (ev.id === 'goldRush') {
    incomeMul = 2;
    incomeMulLeft = ev.duration;
    save.goldRushes = (save.goldRushes || 0) + 1;
    persist();
    refreshQuestUi();
  } else if (ev.id === 'goldenCrate') {
    spawnGoldenCrate();
  } else if (ev.id === 'vipOrder') {
    // Upgrade current undelivered order to VIP once; else flag next offer.
    if (order && !order.picked) {
      if (!order.vip) {
        order.vip = true;
        order.basePay = Math.round(order.basePay * 2.2);
      }
      ui.setMission(`⭐ VIP на «${order.fromName}» — повышенная оплата!`);
      ui.showToast('VIP-заказ!');
    } else {
      save._pendingVip = true;
    }
  }
}

function updateEvents(dt) {
  if (incomeMulLeft > 0) {
    incomeMulLeft -= dt;
    if (incomeMulLeft <= 0) {
      incomeMul = 1;
      incomeMulLeft = 0;
    }
  }
  if (activeEvent) {
    activeEvent.left -= dt;
    if (activeEvent.left <= 0) activeEvent = null;
  }

  eventTimer -= dt;
  if (eventTimer <= 0 && started && !paused && !userPaused) {
    triggerWorldEvent();
    eventTimer = nextEventDelay();
  }

  if (goldenCrate) {
    goldenCrate.life -= dt;
    goldenCrate.mesh.rotation.x += dt * 1.5;
    goldenCrate.mesh.rotation.y += dt * 2.2;
    goldenCrate.mesh.position.addScaledVector(goldenCrate.vel, dt);
    goldenCrate.vel.y -= 2 * dt;
    const d = goldenCrate.mesh.position.distanceTo(plane.group.position);
    if (d < 4.5) {
      const pay = 80 + ((Math.random() * 60) | 0);
      grantMoney(pay);
      addXp(20);
      save.cratesCollected = (save.cratesCollected || 0) + 1;
      audio.coin();
      spawnBurst(goldenCrate.mesh.position, 0xffd700);
      ui.floatText(`Ящик +${pay}🪙`, 50, 40, 'good');
      clearGoldenCrate();
      persist();
      refreshQuestUi();
    } else if (goldenCrate.life <= 0 || goldenCrate.mesh.position.y < 1) {
      clearGoldenCrate();
    }
  }
}

function updateMenuCamera(dt) {
  menuAngle += dt * 0.12;
  const r = 95;
  const focus = world?.islands?.[0]?.position || new THREE.Vector3();
  camera.fov += (48 - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();
  camera.position.set(
    focus.x + Math.cos(menuAngle) * r,
    34 + Math.sin(menuAngle * 0.55) * 6,
    focus.z + Math.sin(menuAngle) * r,
  );
  camera.lookAt(focus.x, 6, focus.z);
}

function spawnBurst(pos, color = 0xffe566) {
  const count = 18;
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = pos.x;
    positions[i * 3 + 1] = pos.y;
    positions[i * 3 + 2] = pos.z;
    velocities.push(
      new THREE.Vector3(
        (Math.random() - 0.5) * 12,
        Math.random() * 10 + 2,
        (Math.random() - 0.5) * 12,
      ),
    );
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size: 0.55,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  particleBursts.push({ pts, velocities, age: 0, life: 0.7 });
}

function updateBursts(dt) {
  for (let i = particleBursts.length - 1; i >= 0; i--) {
    const b = particleBursts[i];
    b.age += dt;
    const pos = b.pts.geometry.attributes.position;
    for (let j = 0; j < b.velocities.length; j++) {
      const v = b.velocities[j];
      v.y -= 12 * dt;
      pos.setXYZ(
        j,
        pos.getX(j) + v.x * dt,
        pos.getY(j) + v.y * dt,
        pos.getZ(j) + v.z * dt,
      );
    }
    pos.needsUpdate = true;
    b.pts.material.opacity = Math.max(0, 1 - b.age / b.life);
    if (b.age >= b.life) {
      scene.remove(b.pts);
      b.pts.geometry.dispose();
      b.pts.material.dispose();
      particleBursts.splice(i, 1);
    }
  }
}

function updateDelivery(dt) {
  if (!order || !plane.alive) return;

  if (!order.picked) {
    const from = world.getIslandById(order.fromId);
    const pad = world.getPadWorld(from);
    if (cargoMarker) {
      cargoMarker.pop = Math.min(1, cargoMarker.pop + dt * 3);
      const s = cargoMarker.pop;
      cargoMarker.mesh.scale.setScalar(s);
      cargoMarker.bob += dt * 3;
      cargoMarker.mesh.position.y = pad.y + 0.8 + Math.sin(cargoMarker.bob) * 0.25;
      cargoMarker.mesh.rotation.y += dt * 1.5;
    }
    const d = plane.group.position.distanceTo(pad);
    const ready = performance.now() >= (order.readyAt || 0);
    if (ready && plane.onGround && d < 8 && plane.speed < 14) {
      order.picked = true;
      order.pickTime = performance.now();
      plane.attachCargo(order);
      clearCargoMarker();
      audio.pickup();
      spawnBurst(pad, 0xff9f1c);
      ui.floatText('Груз взят!', 50, 42, 'good');
      ui.setMission(`Доставь на «${order.toName}» — садись мягко`);
      ui.showToast('Груз на борту!');
    }
  } else {
    const to = world.getIslandById(order.toId);
    const pad = world.getPadWorld(to);
    const d = plane.group.position.distanceTo(pad);
    if (plane.onGround && d < 9 && plane.speed < 16) {
      finishDelivery(to);
    }
  }
}

function finishDelivery(toIsland) {
  if (!order) return;
  const elapsed = (performance.now() - (order.pickTime || order.startTime)) / 1000;
  const speedBonus = Math.max(0, Math.round(35 - elapsed));
  const softLand = plane.speed < 10 && Math.abs(plane.pitch) < 0.25 && Math.abs(plane.roll) < 0.35;
  const landBonus = softLand ? 25 : 8;
  const vipBonus = order.vip ? Math.round(order.basePay * 0.35) : 0;
  const pay = Math.round((order.basePay + speedBonus + landBonus + vipBonus) * plane.rewardMul * incomeMul);
  const wasVip = !!order.vip;

  plane.detachCargo();
  audio.deliver();
  spawnBurst(plane.group.position, 0x6dffb0);
  save.deliveries = (save.deliveries || 0) + 1;
  if (softLand) save.softLandings = (save.softLandings || 0) + 1;
  if (wasVip) save.vipDeliveries = (save.vipDeliveries || 0) + 1;
  save.tutorialDone = true;
  ui.markOnboardingDone();
  addXp(35 + (softLand ? 15 : 0) + (wasVip ? 20 : 0));

  lastPay = pay;
  lastPayClaimed = false;
  running = true;
  paused = true;
  PlatformSDK.gameplayStop();

  ui.showResult({
    title: wasVip ? 'VIP доставлен!' : softLand ? 'Идеальная посадка!' : 'Доставка!',
    desc: `${toIsland.name} · ${elapsed.toFixed(0)}с · скорость +${speedBonus} · посадка +${landBonus}${vipBonus ? ` · VIP +${vipBonus}` : ''}${incomeMul > 1 ? ' · x2' : ''}`,
    pay,
    allowX2: true,
  });
  ui.setMission('');
  order = null;
  persist();
  refreshQuestUi();

  // Soft interstitial every 4 deliveries
  if (save.deliveries % 4 === 0) {
    PlatformSDK.showInterstitial('after_delivery');
  }
}

function respawnAfterResult() {
  paused = false;
  PlatformSDK.gameplayStart();
  if (!plane.alive) {
    const home = world.getIslandById('harbor') || world.islands[0];
    placeAtIsland(home);
  }
  plane.fuel = Math.max(plane.fuel, plane.maxFuel * 0.45);
  offerOrder();
}

function handleCrash() {
  if (crashHandled) return;
  crashHandled = true;
  audio.crash();
  spawnBurst(plane.group.position, 0xff6a4a);
  lastPayClaimed = false;
  lastPay = 15;
  paused = true;
  PlatformSDK.gameplayStop();
  plane.detachCargo();
  clearCargoMarker();
  order = null;
  ui.setMission('');
  ui.showResult({
    title: 'Крушение!',
    desc: 'Самолёт восстановлен в гавани. Будь аккуратнее на посадке.',
    pay: 15,
    allowX2: false,
  });
}

function updateArrow() {
  if (!arrow || !order || !plane) {
    if (arrow) arrow.visible = false;
    return;
  }
  const targetIsland = world.getIslandById(order.picked ? order.toId : order.fromId);
  if (!targetIsland) {
    arrow.visible = false;
    return;
  }
  const target = world.getPadWorld(targetIsland);
  arrow.visible = true;
  arrow.position.copy(plane.group.position);
  arrow.position.y += 3.4;
  const flat = target.clone();
  flat.y = arrow.position.y;
  arrow.lookAt(flat);
}

function frame(now) {
  raf = requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;

  if (!plane) return;

  const modalBlock =
    ui.isHangarOpen() || ui.isBonusOpen() || ui.isResultOpen() || ui.isPauseOpen() || userPaused;

  if (!started || menuOrbit) {
    world.update(dt, null);
    updateMenuCamera(dt);
    audio.setPropeller(0);
  } else if (started && running && !paused && !modalBlock) {
    plane.setInput(readControls());
    plane.update(dt, world);

    // Trick tracking
    if (plane.lastTrickAt && plane.lastTrickAt !== lastTrickSeen) {
      lastTrickSeen = plane.lastTrickAt;
      save.tricks = (save.tricks || 0) + 1;
      ui.floatText('Трюк!', 55, 36, 'good');
      addXp(8);
      refreshQuestUi();
    }

    const hitRing = world.update(dt, plane.group.position);
    if (hitRing) {
      plane.applyBoost(1.1);
      audio.boost();
      save.ringsHit = (save.ringsHit || 0) + 1;
      ui.floatText('БУСТ!', 50, 38, 'good');
      spawnBurst(hitRing.group.position, 0x66f0ff);
      addXp(5);
      refreshQuestUi();
    }

    updateDelivery(dt);
    updateArrow();
    updateEvents(dt);

    if (!plane.alive) handleCrash();

    audio.setPropeller(
      plane.alive ? THREE.MathUtils.clamp(plane.throttle * 0.7 + plane.speed / 80 + plane.nitro * 0.3, 0, 1) : 0,
    );
  } else {
    world.update(dt, null);
    if (!menuOrbit) plane._updateCamera(dt);
    audio.setPropeller(0);
  }

  if (cargoMarker && cargoMarker.pop >= 1) {
    cargoMarker.bob += dt * 3;
  }

  updateBursts(dt);

  if (started) {
    ui.updateHud({
      money: save.money,
      fuel: plane.fuel,
      maxFuel: plane.maxFuel,
      speed: plane.speed,
    });
  }

  renderer.render(scene, camera);
}

/** Full teardown — timers, listeners, GPU objects. */
export function disposeGame() {
  running = false;
  cancelAnimationFrame(raf);
  window.removeEventListener('keydown', boundKeyDown);
  window.removeEventListener('keyup', boundKeyUp);
  window.removeEventListener('resize', boundResize);
  window.removeEventListener('beforeunload', persistSoft);

  clearCargoMarker();
  clearGoldenCrate();
  for (const b of particleBursts) {
    scene.remove(b.pts);
    b.pts.geometry.dispose();
    b.pts.material.dispose();
  }
  particleBursts.length = 0;

  if (arrow) {
    scene.remove(arrow);
    arrow.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }

  plane?.dispose();
  world?.dispose();
  ui?.dispose();
  audio?.dispose();
  renderer.dispose();
  PlatformSDK.gameplayStop();
}

boot().catch((err) => {
  console.error('Boot failed', err);
});
