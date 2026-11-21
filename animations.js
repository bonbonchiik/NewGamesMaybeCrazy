import * as THREE from 'three';

/**
 * Lightweight animation / VFX helpers.
 * All tweens are tracked so dispose/clearTimers can stop leaks.
 */

const activeTweens = new Set();
const activeParticleSystems = new Set();

export function clearAllAnimations() {
  activeTweens.forEach((t) => {
    t.alive = false;
  });
  activeTweens.clear();
  activeParticleSystems.forEach((ps) => {
    if (ps.parent) ps.parent.remove(ps);
    disposePoints(ps);
  });
  activeParticleSystems.clear();
}

function disposePoints(points) {
  if (points.geometry) points.geometry.dispose();
  if (points.material) points.material.dispose();
}

/**
 * Generic tween on a numeric/object property via update loop.
 */
export function tween(opts) {
  const state = {
    alive: true,
    t0: performance.now(),
    duration: opts.duration ?? 500,
    ease: opts.ease ?? easeOutCubic,
    onUpdate: opts.onUpdate,
    onComplete: opts.onComplete,
  };
  activeTweens.add(state);

  const tick = (now) => {
    if (!state.alive) {
      activeTweens.delete(state);
      return;
    }
    const u = Math.min(1, (now - state.t0) / state.duration);
    const e = state.ease(u);
    state.onUpdate?.(e, u);
    if (u >= 1) {
      state.alive = false;
      activeTweens.delete(state);
      state.onComplete?.();
      return;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return state;
}

export function easeOutCubic(t) {
  return 1 - (1 - t) ** 3;
}

export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
}

export function easeInOutQuad(t) {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/** Scale pop-in for meshes / groups */
export function scalePopIn(object3d, duration = 420, from = 0.01) {
  if (!object3d) return null;
  object3d.scale.setScalar(from);
  return tween({
    duration,
    ease: easeOutBack,
    onUpdate: (e) => {
      const s = from + (1 - from) * e;
      object3d.scale.setScalar(s);
    },
  });
}

/** Open double doors with overshoot */
export function openContainerDoors(leftDoor, rightDoor, duration = 900) {
  return new Promise((resolve) => {
    const l0 = leftDoor?.rotation.y ?? 0;
    const r0 = rightDoor?.rotation.y ?? 0;
    tween({
      duration,
      ease: easeOutCubic,
      onUpdate: (e) => {
        if (leftDoor) leftDoor.rotation.y = l0 - e * (Math.PI * 0.72);
        if (rightDoor) rightDoor.rotation.y = r0 + e * (Math.PI * 0.72);
      },
      onComplete: resolve,
    });
  });
}

export function closeContainerDoors(leftDoor, rightDoor, duration = 350) {
  return new Promise((resolve) => {
    const l0 = leftDoor?.rotation.y ?? 0;
    const r0 = rightDoor?.rotation.y ?? 0;
    tween({
      duration,
      ease: easeInOutQuad,
      onUpdate: (e) => {
        if (leftDoor) leftDoor.rotation.y = l0 * (1 - e);
        if (rightDoor) rightDoor.rotation.y = r0 * (1 - e);
      },
      onComplete: () => {
        if (leftDoor) leftDoor.rotation.y = 0;
        if (rightDoor) rightDoor.rotation.y = 0;
        resolve();
      },
    });
  });
}

/** Camera shake — applies offset; caller should restore base each frame or use getShakeOffset */
export function createShakeController() {
  let amp = 0;
  let decay = 8;
  let seed = Math.random() * 1000;

  return {
    bump(intensity = 0.25, decayRate = 10) {
      amp = Math.max(amp, intensity);
      decay = decayRate;
      seed = Math.random() * 1000;
    },
    /** @returns {{x:number,y:number,z:number}} */
    update(dt) {
      if (amp <= 0.0001) {
        amp = 0;
        return { x: 0, y: 0, z: 0 };
      }
      amp = Math.max(0, amp - decay * dt * amp);
      const t = performance.now() * 0.001;
      return {
        x: Math.sin(t * 42 + seed) * amp,
        y: Math.cos(t * 37 + seed * 1.3) * amp * 0.7,
        z: Math.sin(t * 29 + seed * 0.7) * amp * 0.5,
      };
    },
    reset() {
      amp = 0;
    },
  };
}

/** Burst of simple points */
export function spawnParticleBurst(scene, position, color = '#3dd6c3', count = 48) {
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = position.x;
    positions[i * 3 + 1] = position.y;
    positions[i * 3 + 2] = position.z;
    const dir = new THREE.Vector3(
      Math.random() - 0.5,
      Math.random() * 0.9 + 0.2,
      Math.random() - 0.5
    ).normalize();
    velocities.push(dir.multiplyScalar(2 + Math.random() * 5));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: new THREE.Color(color),
    size: 0.12,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.userData = { velocities, life: 0, maxLife: 0.9 };
  scene.add(points);
  activeParticleSystems.add(points);
  return points;
}

export function updateParticles(dt) {
  activeParticleSystems.forEach((points) => {
    const { velocities, maxLife } = points.userData;
    points.userData.life += dt;
    const life = points.userData.life;
    const pos = points.geometry.attributes.position;
    for (let i = 0; i < velocities.length; i += 1) {
      const v = velocities[i];
      v.y -= 4 * dt;
      pos.setX(i, pos.getX(i) + v.x * dt);
      pos.setY(i, pos.getY(i) + v.y * dt);
      pos.setZ(i, pos.getZ(i) + v.z * dt);
    }
    pos.needsUpdate = true;
    points.material.opacity = Math.max(0, 1 - life / maxLife);
    if (life >= maxLife) {
      if (points.parent) points.parent.remove(points);
      disposePoints(points);
      activeParticleSystems.delete(points);
    }
  });
}

/** Flash a point light */
export function flashLight(light, color, peakIntensity = 8, duration = 500) {
  if (!light) return;
  const base = light.intensity;
  const prevColor = light.color.clone();
  light.color.set(color);
  tween({
    duration,
    ease: easeOutCubic,
    onUpdate: (e) => {
      const pulse = Math.sin(e * Math.PI);
      light.intensity = base + peakIntensity * pulse;
    },
    onComplete: () => {
      light.intensity = base;
      light.color.copy(prevColor);
    },
  });
}

/** Gentle podium spin — call each frame */
export function spinPodium(object3d, dt, speed = 1.1) {
  if (!object3d) return;
  object3d.rotation.y += dt * speed;
  object3d.position.y = 0.15 + Math.sin(performance.now() * 0.0025) * 0.05;
}

/** Screen floating damage/money text helper factory for DOM */
export function createFloatingTextLayer(containerEl) {
  const layer = document.createElement('div');
  layer.className = 'float-text-layer';
  containerEl.appendChild(layer);
  const timers = new Set();

  return {
    spawn(text, x, y, className = 'float-money') {
      const el = document.createElement('div');
      el.className = `float-text ${className}`;
      el.textContent = text;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      layer.appendChild(el);
      const id = setTimeout(() => {
        el.remove();
        timers.delete(id);
      }, 1100);
      timers.add(id);
    },
    clear() {
      timers.forEach((id) => clearTimeout(id));
      timers.clear();
      layer.innerHTML = '';
    },
    destroy() {
      this.clear();
      layer.remove();
    },
  };
}
