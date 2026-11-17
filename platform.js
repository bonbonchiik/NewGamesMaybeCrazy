/**
 * PlatformSDK — единая точка интеграции CrazyGames / Яндекс Игр.
 * Сейчас работает в mock-режиме (локальный браузер).
 * Перед публикацией замените реализацию методов на SDK площадки.
 */
const SAVE_PREFIX = 'ca_unbox_';

export const PlatformSDK = {
  ready: false,
  platform: 'local', // 'local' | 'crazygames' | 'yandex'

  async init() {
    // Пример подключения:
    // if (window.CrazyGames) { this.platform = 'crazygames'; await CrazyGames.SDK.init(); }
    // if (window.YaGames) { this.platform = 'yandex'; this.ysdk = await YaGames.init(); }
    this.ready = true;
    return this;
  },

  async showRewarded(placement = 'rewarded') {
    // CrazyGames: await CrazyGames.SDK.ad.requestAd('rewarded', callbacks)
    // Yandex: await this.ysdk.adv.showRewardedVideo({ callbacks })
    console.info(`[PlatformSDK] rewarded mock (${placement})`);
    await delay(650);
    return { success: true, placement };
  },

  async showInterstitial(placement = 'interstitial') {
    // CrazyGames: await CrazyGames.SDK.ad.requestAd('midgame', callbacks)
    // Yandex: await this.ysdk.adv.showFullscreenAdv({ callbacks })
    console.info(`[PlatformSDK] interstitial mock (${placement})`);
    await delay(400);
    return { success: true, placement };
  },

  gameplayStart() {
    // CrazyGames.SDK.game.gameplayStart?.()
  },

  gameplayStop() {
    // CrazyGames.SDK.game.gameplayStop?.()
  },

  save(key, data) {
    try {
      localStorage.setItem(SAVE_PREFIX + key, JSON.stringify(data));
      return true;
    } catch (err) {
      console.warn('[PlatformSDK] save failed', err);
      return false;
    }
  },

  load(key, fallback = null) {
    try {
      const raw = localStorage.getItem(SAVE_PREFIX + key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (err) {
      console.warn('[PlatformSDK] load failed', err);
      return fallback;
    }
  },

  remove(key) {
    try {
      localStorage.removeItem(SAVE_PREFIX + key);
    } catch (_) {
      /* ignore */
    }
  },

  clearAll() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(SAVE_PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  },
};

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
