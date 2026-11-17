/**
 * PlatformSDK — единая точка интеграции CrazyGames / Яндекс Игр.
 * Перед публикацией замените stub-реализации на официальные SDK.
 */
const SAVE_KEY = 'dig_deeper_3d_save_v1';
const MUTE_KEY = 'dig_deeper_3d_mute';

export const PlatformSDK = {
  platform: 'local', // 'crazygames' | 'yandex' | 'local'
  _busy: false,

  async init() {
    // Пример:
    // if (window.CrazyGames?.SDK) { await CrazyGames.SDK.init(); this.platform = 'crazygames'; }
    // if (window.YaGames) { this.ysdk = await YaGames.init(); this.platform = 'yandex'; }
    return this.platform;
  },

  loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  save(data) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        ...data,
        lastVisit: Date.now(),
      }));
      return true;
    } catch {
      return false;
    }
  },

  clearSave() {
    try {
      localStorage.removeItem(SAVE_KEY);
    } catch {
      /* ignore */
    }
  },

  getMute() {
    try {
      return localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      return false;
    }
  },

  setMute(muted) {
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      /* ignore */
    }
  },

  /**
   * Rewarded video. Возвращает true, если награда выдана.
   */
  async showRewarded(placement = 'default') {
    if (this._busy) return false;
    this._busy = true;
    try {
      // CrazyGames:
      // await CrazyGames.SDK.ad.requestAd('rewarded', { adFinished: resolveReward, ... });
      // Yandex:
      // await this.ysdk.adv.showRewardedVideo({ callbacks: { onRewarded } });
      await wait(900);
      console.info(`[PlatformSDK] rewarded stub OK (${placement})`);
      return true;
    } catch (err) {
      console.warn('[PlatformSDK] rewarded failed', err);
      return false;
    } finally {
      this._busy = false;
    }
  },

  /**
   * Interstitial (между сессиями / после телепорта).
   */
  async showInterstitial(placement = 'default') {
    if (this._busy) return false;
    this._busy = true;
    try {
      await wait(500);
      console.info(`[PlatformSDK] interstitial stub OK (${placement})`);
      return true;
    } catch (err) {
      console.warn('[PlatformSDK] interstitial failed', err);
      return false;
    } finally {
      this._busy = false;
    }
  },

  gameplayStart() {
    // CrazyGames.SDK.game.gameplayStart?.();
  },

  gameplayStop() {
    // CrazyGames.SDK.game.gameplayStop?.();
  },
};

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
