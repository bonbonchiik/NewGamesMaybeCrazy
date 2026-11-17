import { BUILD_COSTS, BUILD_LABELS } from './raft.js';

const RES_ICONS = { wood: '🪵', plastic: '🧴', scrap: '⚙️', metal: '🔩' };

/**
 * HUD, modals, joystick, onboarding and floating feedback.
 */
export class UI {
  constructor(root = document) {
    this.root = root;
    this.els = {
      wood: root.getElementById('res-wood'),
      plastic: root.getElementById('res-plastic'),
      scrap: root.getElementById('res-scrap'),
      metal: root.getElementById('res-metal'),
      alert: root.getElementById('alert-banner'),
      alertText: root.getElementById('alert-text'),
      buildBar: root.getElementById('build-bar'),
      floating: root.getElementById('floating-texts'),
      onboarding: root.getElementById('onboarding'),
      hintText: root.getElementById('hint-text'),
      mobile: root.getElementById('mobile-controls'),
      joyBase: root.getElementById('joystick-base'),
      joyKnob: root.getElementById('joystick-knob'),
      joyZone: root.getElementById('joystick-zone'),
      btnHook: root.getElementById('btn-hook'),
      btnSpear: root.getElementById('btn-spear'),
      btnMute: root.getElementById('btn-mute'),
      btnPause: root.getElementById('btn-pause'),
      btnMagnet: root.getElementById('btn-magnet'),
      btnFreeChest: root.getElementById('btn-free-chest'),
      overlay: root.getElementById('modal-overlay'),
      modalTitle: root.getElementById('modal-title'),
      modalBody: root.getElementById('modal-body'),
      modalRewards: root.getElementById('modal-rewards'),
      modalActions: root.getElementById('modal-actions'),
      toast: root.getElementById('toast'),
      crosshair: root.getElementById('crosshair'),
      adBar: root.getElementById('ad-bar'),
    };

    this.listeners = [];
    this._floatTimers = new Set();
    this.joystick = { active: false, x: 0, y: 0, pointerId: null };
    this.buildMode = null;
    this._toastTimer = null;
    this._isMobile = this._detectMobile();
    this.callbacks = {};

    this._bindStatic();
    this._setupMobile();
    this.updateBuildCosts();
  }

  on(event, fn) {
    this.callbacks[event] = fn;
  }

  emit(event, payload) {
    if (this.callbacks[event]) this.callbacks[event](payload);
  }

  _detectMobile() {
    return (
      window.matchMedia('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    );
  }

  _add(el, type, fn, opts) {
    if (!el) return;
    el.addEventListener(type, fn, opts);
    this.listeners.push({ el, type, fn, opts });
  }

  _bindStatic() {
    this.root.querySelectorAll('.build-btn').forEach((btn) => {
      this._add(btn, 'click', () => {
        const type = btn.dataset.build;
        this.setBuildMode(this.buildMode === type ? null : type);
        this.emit('buildSelect', this.buildMode);
        this.emit('uiClick');
      });
    });

    this._add(this.els.btnMute, 'click', () => this.emit('toggleMute'));
    this._add(this.els.btnPause, 'click', () => this.emit('pause'));
    this._add(this.els.btnMagnet, 'click', () => {
      this.emit('uiClick');
      this.emit('rewardedMagnet');
    });
    this._add(this.els.btnFreeChest, 'click', () => {
      this.emit('uiClick');
      this.emit('rewardedChest');
    });

    this._add(this.els.btnHook, 'pointerdown', (e) => {
      e.preventDefault();
      this.els.btnHook.classList.add('pressed');
      this.emit('hookStart');
    });
    this._add(this.els.btnHook, 'pointerup', () => this.els.btnHook.classList.remove('pressed'));
    this._add(this.els.btnHook, 'pointerleave', () => this.els.btnHook.classList.remove('pressed'));

    this._add(this.els.btnSpear, 'pointerdown', (e) => {
      e.preventDefault();
      this.els.btnSpear.classList.add('pressed');
      this.emit('spear');
    });
    this._add(this.els.btnSpear, 'pointerup', () => this.els.btnSpear.classList.remove('pressed'));
    this._add(this.els.btnSpear, 'pointerleave', () => this.els.btnSpear.classList.remove('pressed'));
  }

  _setupMobile() {
    if (this._isMobile) {
      this.els.mobile.classList.remove('hidden');
      this.els.crosshair?.classList.add('mobile-hide');
      this.els.adBar.style.display = 'flex';
    }

    const zone = this.els.joyZone;
    if (!zone) return;

    const onDown = (e) => {
      e.preventDefault();
      const id = e.pointerId ?? 'touch';
      this.joystick.active = true;
      this.joystick.pointerId = id;
      zone.setPointerCapture?.(e.pointerId);
      this._moveJoy(e);
    };
    const onMove = (e) => {
      if (!this.joystick.active) return;
      if (e.pointerId != null && e.pointerId !== this.joystick.pointerId) return;
      e.preventDefault();
      this._moveJoy(e);
    };
    const onUp = (e) => {
      if (e.pointerId != null && e.pointerId !== this.joystick.pointerId) return;
      this.joystick.active = false;
      this.joystick.x = 0;
      this.joystick.y = 0;
      this.joystick.pointerId = null;
      this.els.joyKnob.style.transform = 'translate(0px, 0px)';
    };

    this._add(zone, 'pointerdown', onDown);
    this._add(zone, 'pointermove', onMove);
    this._add(zone, 'pointerup', onUp);
    this._add(zone, 'pointercancel', onUp);
  }

  _moveJoy(e) {
    const rect = this.els.joyBase.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const max = rect.width * 0.42;
    const len = Math.hypot(dx, dy) || 1;
    const clamped = Math.min(len, max);
    const nx = (dx / len) * clamped;
    const ny = (dy / len) * clamped;
    this.joystick.x = nx / max;
    this.joystick.y = ny / max;
    this.els.joyKnob.style.transform = `translate(${nx}px, ${ny}px)`;
  }

  getMoveVector() {
    return { x: this.joystick.x, y: this.joystick.y };
  }

  setBuildMode(type) {
    this.buildMode = type;
    this.root.querySelectorAll('.build-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.build === type);
    });
  }

  updateBuildCosts() {
    const format = (cost) =>
      Object.entries(cost)
        .map(([k, v]) => `${v}${RES_ICONS[k] || k}`)
        .join(' ');
    const map = {
      platform: 'cost-platform',
      barrel: 'cost-barrel',
      turret: 'cost-turret',
      chest: 'cost-chest',
    };
    for (const [type, id] of Object.entries(map)) {
      const el = this.root.getElementById(id);
      if (el) el.textContent = format(BUILD_COSTS[type]);
    }
  }

  updateResources(inv, flashKey = null) {
    for (const key of ['wood', 'plastic', 'scrap', 'metal']) {
      const el = this.els[key];
      if (!el) continue;
      el.textContent = String(inv[key] || 0);
      if (flashKey === key) {
        el.classList.remove('bump');
        void el.offsetWidth;
        el.classList.add('bump');
      }
    }
    this.root.querySelectorAll('.build-btn').forEach((btn) => {
      const type = btn.dataset.build;
      const cost = BUILD_COSTS[type];
      const can = Object.entries(cost).every(([k, v]) => (inv[k] || 0) >= v);
      btn.disabled = false;
      btn.style.opacity = can || this.buildMode === type ? '1' : '0.55';
    });
  }

  setMute(muted) {
    if (this.els.btnMute) this.els.btnMute.textContent = muted ? '🔇' : '🔊';
  }

  setAlert(show, text = 'Акула атакует плот!') {
    if (!this.els.alert) return;
    this.els.alert.classList.toggle('hidden', !show);
    if (text && this.els.alertText) this.els.alertText.textContent = text;
  }

  showOnboarding(text) {
    if (!this.els.onboarding) return;
    this.els.onboarding.classList.remove('hidden');
    if (text && this.els.hintText) this.els.hintText.textContent = text;
  }

  hideOnboarding() {
    this.els.onboarding?.classList.add('hidden');
  }

  spawnFloatText(screenX, screenY, text, kind = 'good') {
    const el = document.createElement('div');
    el.className = `float-text ${kind}`;
    el.textContent = text;
    el.style.left = `${screenX}px`;
    el.style.top = `${screenY}px`;
    this.els.floating.appendChild(el);
    const id = setTimeout(() => {
      this._floatTimers.delete(id);
      el.remove();
    }, 1000);
    this._floatTimers.add(id);
  }

  toast(message, ms = 2200) {
    const el = this.els.toast;
    if (!el) return;
    el.textContent = message;
    el.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.add('hidden'), ms);
  }

  showModal({ title, body, rewards = null, actions = [] }) {
    this.els.modalTitle.textContent = title;
    this.els.modalBody.textContent = body;
    this.els.modalRewards.innerHTML = '';
    if (rewards && rewards.length) {
      this.els.modalRewards.classList.remove('hidden');
      for (const r of rewards) {
        const chip = document.createElement('div');
        chip.className = 'reward-chip';
        chip.textContent = `${r.amount}${RES_ICONS[r.type] || ''} ${r.label || r.type}`;
        this.els.modalRewards.appendChild(chip);
      }
    } else {
      this.els.modalRewards.classList.add('hidden');
    }

    this.els.modalActions.innerHTML = '';
    for (const a of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = a.label;
      btn.className = a.className || 'btn-primary';
      btn.addEventListener('click', () => {
        this.emit('uiClick');
        if (a.onClick) a.onClick();
      });
      this.els.modalActions.appendChild(btn);
    }
    this.els.overlay.classList.remove('hidden');
  }

  hideModal() {
    this.els.overlay.classList.add('hidden');
    this.els.modalActions.innerHTML = '';
  }

  isModalOpen() {
    return !this.els.overlay.classList.contains('hidden');
  }

  setAdButtonsEnabled(enabled) {
    if (this.els.btnMagnet) this.els.btnMagnet.disabled = !enabled;
    if (this.els.btnFreeChest) this.els.btnFreeChest.disabled = !enabled;
  }

  formatCostLabel(type) {
    const cost = BUILD_COSTS[type];
    return `${BUILD_LABELS[type]}: ${Object.entries(cost)
      .map(([k, v]) => `${v}${RES_ICONS[k]}`)
      .join(' ')}`;
  }

  dispose() {
    clearTimeout(this._toastTimer);
    for (const id of this._floatTimers) clearTimeout(id);
    this._floatTimers.clear();
    this.els.floating.innerHTML = '';
    for (const { el, type, fn, opts } of this.listeners) {
      el.removeEventListener(type, fn, opts);
    }
    this.listeners.length = 0;
    this.callbacks = {};
    this.hideModal();
    this.hideOnboarding();
    this.setAlert(false);
  }
}
