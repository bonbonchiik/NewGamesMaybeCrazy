/**
 * PlatformSDK — единая точка монетизации и сохранений.
 * Перед публикацией подключите ключи CrazyGames / Яндекс.Игры здесь.
 */
const STORAGE_PREFIX = 'lpha_v1_';

export const PlatformSDK = {
  platform: 'local', // 'crazygames' | 'yandex' | 'local'
  _cg: null,
  _ysdk: null,
  ready: false,

  async init() {
    try {
      if (typeof window !== 'undefined' && window.CrazyGames?.SDK) {
        this._cg = window.CrazyGames.SDK;
        await this._cg.init();
        this.platform = 'crazygames';
      } else if (typeof YaGames !== 'undefined') {
        this._ysdk = await YaGames.init();
        this.platform = 'yandex';
      }
    } catch (err) {
      console.warn('[PlatformSDK] init fallback to local', err);
      this.platform = 'local';
    }
    this.ready = true;
    return this.platform;
  },

  getItem(key, fallback = null) {
    try {
      const raw = localStorage.getItem(STORAGE_PREFIX + key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  },

  setItem(key, value) {
    try {
      localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
      if (this.platform === 'yandex' && this._ysdk?.getStorage) {
        // optional cloud sync hook
      }
    } catch (err) {
      console.warn('[PlatformSDK] setItem failed', err);
    }
  },

  /** Interstitial between waves / after death */
  async showInterstitial() {
    try {
      if (this.platform === 'crazygames' && this._cg?.ad) {
        await new Promise((resolve) => {
          this._cg.ad.requestAd('midgame', {
            adFinished: resolve,
            adError: resolve,
            adStarted: () => {},
          });
        });
        return true;
      }
      if (this.platform === 'yandex' && this._ysdk?.adv) {
        await new Promise((resolve) => {
          this._ysdk.adv.showFullscreenAdv({
            callbacks: { onClose: resolve, onError: resolve },
          });
        });
        return true;
      }
    } catch (err) {
      console.warn('[PlatformSDK] interstitial', err);
    }
    return this._simulateAd('interstitial');
  },

  /** Rewarded video — returns true if reward granted */
  async showRewarded(placement = 'reward') {
    try {
      if (this.platform === 'crazygames' && this._cg?.ad) {
        return await new Promise((resolve) => {
          this._cg.ad.requestAd('rewarded', {
            adFinished: () => resolve(true),
            adError: () => resolve(false),
            adStarted: () => {},
          });
        });
      }
      if (this.platform === 'yandex' && this._ysdk?.adv) {
        return await new Promise((resolve) => {
          let rewarded = false;
          this._ysdk.adv.showRewardedVideo({
            callbacks: {
              onRewarded: () => { rewarded = true; },
              // onClose(wasShown) — wasShown ≠ reward; only onRewarded grants
              onClose: () => resolve(rewarded),
              onError: () => resolve(false),
            },
          });
        });
      }
    } catch (err) {
      console.warn('[PlatformSDK] rewarded', err);
    }
    return this._simulateAd('rewarded:' + placement);
  },

  gameplayStart() {
    try {
      this._cg?.game?.gameplayStart?.();
    } catch { /* ignore */ }
  },

  gameplayStop() {
    try {
      this._cg?.game?.gameplayStop?.();
    } catch { /* ignore */ }
  },

  async _simulateAd(kind) {
    // Dev / local: short fake delay, always grant reward
    await new Promise((r) => setTimeout(r, 600));
    console.info('[PlatformSDK] simulated ad:', kind);
    return true;
  },
};
