import * as THREE from 'three';
import {
  createCustomer,
  animateHumanoid,
  CUSTOMER_ENTRY,
  popScaleIn,
  updateScaleAnim
} from './models.js';

const STATE = {
  ENTER: 'enter',
  BROWSE: 'browse',
  THINK: 'think',
  OFFER: 'offer',
  LEAVE: 'leave'
};

/**
 * AI customer manager: spawn, walk, think, offer, leave.
 */
export class BuyerAI {
  constructor({ scene, getListings, onOffer, onLeave, vipChance = 0.08 }) {
    this.scene = scene;
    this.getListings = getListings;
    this.onOffer = onOffer;
    this.onLeave = onLeave;
    this.vipChance = vipChance;
    this.customers = [];
    this.spawnTimer = 2 + Math.random() * 3;
    this.activeOffer = null;
    this.enabled = true;
  }

  setVipChance(chance) {
    this.vipChance = Math.max(0, Math.min(0.6, chance));
  }

  update(dt) {
    if (!this.enabled) return;

    if (!this.activeOffer) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const base = this._spawnIntervalBase || 7;
      this.spawnTimer = base + Math.random() * 3;
      this.trySpawn();
      }
    }

    for (let i = this.customers.length - 1; i >= 0; i--) {
      const c = this.customers[i];
      this.updateCustomer(c, dt);
      if (c.state === STATE.LEAVE && c.leaveDone) {
        this.removeCustomer(c);
        this.customers.splice(i, 1);
      }
    }
  }

  trySpawn() {
    const listings = this.getListings().filter((l) => l.status === 'forSale');
    if (!listings.length) return;
    if (this.customers.length >= 4) return;

    const isVip = Math.random() < this.vipChance;
    const mesh = createCustomer(isVip);
    mesh.position.set(CUSTOMER_ENTRY.x + (Math.random() - 0.5) * 2, 0, CUSTOMER_ENTRY.z);
    this.scene.add(mesh);
    popScaleIn(mesh, 1, 10);

    const targetListing = listings[(Math.random() * listings.length) | 0];
    const customer = {
      mesh,
      isVip,
      state: STATE.ENTER,
      targetListing,
      thinkTimer: 0,
      waitTimer: 0,
      patience: this.basePatience() + Math.random() * 8,
      offer: null,
      leaveDone: false,
      speed: isVip ? 3.2 : 2.4
    };
    this.customers.push(customer);
  }

  setPatienceBonus(seconds = 0) {
    this._patienceBonus = Math.max(0, seconds);
  }

  basePatience() {
    return 12 + (this._patienceBonus || 0);
  }

  /** Force an instant VIP / special buyer. */
  spawnVipNow(kind = 'normal') {
    const listings = this.getListings().filter((l) => l.status === 'forSale');
    if (!listings.length) return false;

    const mesh = createCustomer(true, kind);
    mesh.position.set(CUSTOMER_ENTRY.x, 0, CUSTOMER_ENTRY.z);
    this.scene.add(mesh);
    popScaleIn(mesh, 1, 12);

    const targetListing = listings.reduce((best, cur) =>
      (cur.askPrice || 0) > (best.askPrice || 0) ? cur : best
    );

    this.customers.push({
      mesh,
      isVip: true,
      state: STATE.ENTER,
      targetListing,
      thinkTimer: 0,
      waitTimer: 0,
      patience: (kind === 'celebrity' ? 28 : 20) + (this._patienceBonus || 0),
      offer: null,
      leaveDone: false,
      speed: 3.6,
      forced: true
    });
    this.spawnTimer = 8;
    return true;
  }

  setSpawnInterval(seconds) {
    this._spawnIntervalBase = seconds;
  }

  updateCustomer(c, dt) {
    updateScaleAnim(c.mesh, dt);

    if (c.state === STATE.OFFER) {
      animateHumanoid(c.mesh, 0, dt);
      c.waitTimer += dt;
      if (c.waitTimer > c.patience) {
        this.beginLeave(c, false);
      }
      return;
    }

    if (c.state === STATE.LEAVE) {
      const exit = new THREE.Vector3(CUSTOMER_ENTRY.x, 0, CUSTOMER_ENTRY.z + 2);
      const arrived = this.moveTowards(c, exit, dt);
      animateHumanoid(c.mesh, arrived ? 0 : c.speed, dt);
      if (arrived) c.leaveDone = true;
      return;
    }

    const listing = c.targetListing;
    if (!listing || !listing.mesh || listing.status !== 'forSale') {
      const next = this.getListings().filter((l) => l.status === 'forSale');
      if (!next.length) {
        this.beginLeave(c, false);
        return;
      }
      c.targetListing = next[(Math.random() * next.length) | 0];
    }

    const car = c.targetListing.mesh;
    const stand = car.position.clone();
    stand.z += 2.2;

    if (c.state === STATE.ENTER || c.state === STATE.BROWSE) {
      c.state = STATE.BROWSE;
      const arrived = this.moveTowards(c, stand, dt);
      animateHumanoid(c.mesh, arrived ? 0 : c.speed, dt);
      if (arrived) {
        c.state = STATE.THINK;
        c.thinkTimer = 1.2 + Math.random() * 1.4;
        if (c.mesh.userData.think) c.mesh.userData.think.visible = true;
        c.mesh.lookAt(car.position.x, c.mesh.position.y, car.position.z);
      }
      return;
    }

    if (c.state === STATE.THINK) {
      animateHumanoid(c.mesh, 0, dt);
      c.thinkTimer -= dt;
      if (c.thinkTimer <= 0) {
        if (c.mesh.userData.think) c.mesh.userData.think.visible = false;
        this.makeOffer(c);
      }
    }
  }

  moveTowards(c, target, dt) {
    const pos = c.mesh.position;
    const dx = target.x - pos.x;
    const dz = target.z - pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.15) return true;
    const step = Math.min(dist, c.speed * dt);
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    c.mesh.rotation.y = Math.atan2(dx, dz);
    return false;
  }

  makeOffer(c) {
    if (this.activeOffer) {
      // Another deal is open — quietly leave without touching the active UI.
      this.beginLeave(c, false, { silent: true });
      return;
    }
    const listing = c.targetListing;
    if (!listing || !listing.mesh || listing.status !== 'forSale') {
      this.beginLeave(c, false, { silent: true });
      return;
    }

    const ask = listing.askPrice;
    const kindBias = c.mesh?.userData?.offerBias || 1;
    const bias = (c.isVip ? 0.92 : 0.72) * kindBias;
    const jitter = 0.88 + Math.random() * 0.18;
    let offer = Math.round(ask * bias * jitter);
    offer = Math.max(Math.round(listing.buyPrice * 1.05), offer);
    if (c.isVip) offer = Math.max(offer, Math.round(ask * 0.95));

    c.offer = {
      amount: offer,
      ask,
      listingId: listing.id,
      haggleUsed: false,
      successChance: c.isVip ? 0.75 : 0.42
    };
    c.state = STATE.OFFER;
    c.waitTimer = 0;
    this.activeOffer = { customer: c, offer: c.offer, listing };
    this.onOffer?.(this.activeOffer);
  }

  resolveOffer(action) {
    const active = this.activeOffer;
    if (!active) return null;

    const { customer, offer, listing } = active;
    let result = { action, success: false, amount: 0, listing: null };

    if (action === 'accept') {
      if (!listing || listing.status !== 'forSale' || !listing.mesh) {
        this.activeOffer = null;
        this.beginLeave(customer, false, { silent: true });
        return { action, success: false, amount: 0, listing, customer, stale: true };
      }
      result = { action, success: true, amount: offer.amount, listing, customer };
      this.activeOffer = null;
      this.beginLeave(customer, true);
      return result;
    }

    if (action === 'reject') {
      result = { action, success: false, amount: 0, listing, customer };
      this.activeOffer = null;
      this.beginLeave(customer, false);
      return result;
    }

    if (action === 'haggle') {
      if (offer.haggleUsed) {
        return { action: 'haggle', success: false, amount: offer.amount, listing, customer, already: true };
      }
      offer.haggleUsed = true;
      const ok = Math.random() < offer.successChance;
      if (ok) {
        const bump = customer.isVip ? 1.12 : 1.08;
        const bumped = Math.round(offer.amount * bump + askBump(offer.ask));
        // Special buyers may already bid above ask — never cut their offer by clamping to ask.
        const kindBias = customer.mesh?.userData?.offerBias || 1;
        const cap = Math.max(offer.ask, offer.amount) * (kindBias > 1 ? 1.2 : 1);
        offer.amount = Math.max(offer.amount, Math.min(Math.round(cap), bumped));
        result = {
          action: 'haggle',
          success: true,
          amount: offer.amount,
          listing,
          customer,
          message: `Покупатель согласился на $${offer.amount}`
        };
        // keep offer open with updated amount
        this.onOffer?.(this.activeOffer);
        return result;
      }
      result = {
        action: 'haggle',
        success: false,
        amount: 0,
        listing,
        customer,
        message: 'Покупатель отказался торговаться и ушёл'
      };
      this.activeOffer = null;
      this.beginLeave(customer, false);
      return result;
    }

    return result;
  }

  beginLeave(c, happy, { silent = false } = {}) {
    if (c.mesh?.userData?.think) c.mesh.userData.think.visible = false;
    c.state = STATE.LEAVE;
    c.leaveDone = false;
    const wasActive = this.activeOffer?.customer === c;
    if (wasActive) this.activeOffer = null;
    // Only notify UI when this customer owned the open offer (or silent bypass).
    if (!silent && wasActive) this.onLeave?.(c, happy);
  }

  /** Invalidate buyers targeting a listing that was just sold/removed. */
  abortListing(listingId) {
    if (this.activeOffer?.listing?.id === listingId) {
      this.activeOffer = null;
    }
    for (const c of this.customers) {
      if (c.targetListing?.id === listingId && c.state !== STATE.LEAVE) {
        c.targetListing = null;
        this.beginLeave(c, false, { silent: true });
      }
    }
  }

  removeCustomer(c) {
    if (!c?.mesh) return;
    c.mesh.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => {
          if (m.map) m.map.dispose();
          m.dispose();
        });
      }
    });
    if (c.mesh.parent) c.mesh.parent.remove(c.mesh);
  }

  clear() {
    this.activeOffer = null;
    for (const c of this.customers) this.removeCustomer(c);
    this.customers.length = 0;
    this.spawnTimer = 3;
  }

  dispose() {
    this.clear();
    this.enabled = false;
    this.onOffer = null;
    this.onLeave = null;
    this.getListings = () => [];
  }
}

function askBump(ask) {
  return Math.round(ask * 0.02);
}
