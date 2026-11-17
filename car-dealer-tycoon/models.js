import * as THREE from 'three';

const BODY_COLORS = [
  '#c62828', '#1565c0', '#2e7d32', '#f9a825',
  '#6a1b9a', '#00838f', '#ef6c00', '#455a64',
  '#ad1457', '#283593'
];

/**
 * 18 vehicles across 4 tiers. `body` maps to procedural body template.
 * minLevel gates catalog unlock via player level.
 */
export const CAR_TYPES = [
  // Tier 1 — Эконом
  { id: 'hatchback', name: 'Хэтчбек', body: 'hatchback', buyMin: 700, buyMax: 1100, sellMult: 1.65, tier: 1, minLevel: 1 },
  { id: 'sedan', name: 'Седан', body: 'sedan', buyMin: 900, buyMax: 1400, sellMult: 1.7, tier: 1, minLevel: 1 },
  { id: 'compact', name: 'Компакт', body: 'hatchback', buyMin: 650, buyMax: 980, sellMult: 1.6, tier: 1, minLevel: 1 },
  { id: 'van', name: 'Фургон', body: 'van', buyMin: 1000, buyMax: 1600, sellMult: 1.6, tier: 1, minLevel: 1 },
  { id: 'wagon', name: 'Универсал', body: 'wagon', buyMin: 950, buyMax: 1450, sellMult: 1.68, tier: 1, minLevel: 1 },
  // Tier 2 — Комфорт
  { id: 'pickup', name: 'Пикап', body: 'pickup', buyMin: 1200, buyMax: 1800, sellMult: 1.75, tier: 2, minLevel: 2 },
  { id: 'jeep', name: 'Джип', body: 'jeep', buyMin: 1400, buyMax: 2100, sellMult: 1.8, tier: 2, minLevel: 2 },
  { id: 'crossover', name: 'Кроссовер', body: 'jeep', buyMin: 1600, buyMax: 2300, sellMult: 1.78, tier: 2, minLevel: 2 },
  { id: 'minivan', name: 'Минивэн', body: 'van', buyMin: 1500, buyMax: 2200, sellMult: 1.7, tier: 2, minLevel: 2 },
  { id: 'taxi', name: 'Такси', body: 'sedan', buyMin: 1100, buyMax: 1700, sellMult: 1.72, tier: 2, minLevel: 2, accent: '#f9a825' },
  // Tier 3 — Премиум
  { id: 'sportscar', name: 'Спорткар', body: 'sportscar', buyMin: 2200, buyMax: 3200, sellMult: 1.95, tier: 3, minLevel: 4 },
  { id: 'coupe', name: 'Купе', body: 'coupe', buyMin: 2400, buyMax: 3400, sellMult: 1.9, tier: 3, minLevel: 4 },
  { id: 'luxury_suv', name: 'Люкс-SUV', body: 'jeep', buyMin: 2800, buyMax: 4000, sellMult: 1.88, tier: 3, minLevel: 4 },
  { id: 'muscle', name: 'Маслкар', body: 'muscle', buyMin: 2600, buyMax: 3800, sellMult: 1.92, tier: 3, minLevel: 4 },
  { id: 'convertible', name: 'Кабриолет', body: 'convertible', buyMin: 3000, buyMax: 4200, sellMult: 1.95, tier: 3, minLevel: 5 },
  // Tier 4 — Эксклюзив
  { id: 'supercar', name: 'Суперкар', body: 'supercar', buyMin: 5200, buyMax: 7800, sellMult: 2.15, tier: 4, minLevel: 6 },
  { id: 'roadster', name: 'Родстер', body: 'roadster', buyMin: 4800, buyMax: 7000, sellMult: 2.1, tier: 4, minLevel: 6 },
  { id: 'limo', name: 'Лимузин', body: 'limo', buyMin: 6000, buyMax: 9000, sellMult: 2.05, tier: 4, minLevel: 7 }
];

export const SLOT_POSITIONS = [
  { x: -8.5, z: -2.5, rot: 0 },
  { x: -5.1, z: -2.5, rot: 0 },
  { x: -1.7, z: -2.5, rot: 0 },
  { x: 1.7, z: -2.5, rot: 0 },
  { x: 5.1, z: -2.5, rot: 0 },
  { x: 8.5, z: -2.5, rot: 0 }
];

export const WASH_ZONE = { x: -9.5, z: 5.5, radius: 3.2 };
export const OFFICE_POS = { x: 9.5, z: 6.5 };
export const SPAWN_POINT = { x: 0, z: 10 };
export const CUSTOMER_ENTRY = { x: 0, z: 14 };

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function pick(arr) {
  return arr[(Math.random() * arr.length) | 0];
}

function createPaintTexture(hex, dirt = 0.75) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 256, 256);

  const g = ctx.createLinearGradient(0, 0, 256, 256);
  g.addColorStop(0, 'rgba(255,255,255,0.18)');
  g.addColorStop(0.45, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  if (dirt > 0.05) {
    ctx.globalAlpha = dirt * 0.55;
    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#3a2f24' : '#5a4a3a';
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 2 + Math.random() * 10;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.4 + Math.random()), Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = dirt * 0.7;
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 18; i++) {
      ctx.beginPath();
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.moveTo(x, y);
      ctx.lineTo(x + rand(-28, 28), y + rand(-10, 10));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addWheel(group, x, y, z) {
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.28, 0.18, 12),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6, metalness: 0.1 })
  );
  tire.rotation.z = Math.PI / 2;
  tire.position.set(x, y, z);
  tire.castShadow = true;
  group.add(tire);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.2, 10),
    new THREE.MeshStandardMaterial({ color: 0xb0bec5, metalness: 0.8, roughness: 0.35 })
  );
  rim.rotation.z = Math.PI / 2;
  rim.position.set(x, y, z);
  group.add(rim);
  return tire;
}

function bodyDims(type) {
  switch (type) {
    case 'hatchback': return { w: 1.55, h: 0.55, l: 3.1, cabinH: 0.55, cabinL: 1.5, cabinZ: -0.15 };
    case 'jeep': return { w: 1.75, h: 0.7, l: 3.3, cabinH: 0.75, cabinL: 1.7, cabinZ: -0.1 };
    case 'pickup': return { w: 1.7, h: 0.6, l: 3.6, cabinH: 0.65, cabinL: 1.15, cabinZ: 0.55 };
    case 'sportscar': return { w: 1.7, h: 0.4, l: 3.5, cabinH: 0.4, cabinL: 1.4, cabinZ: -0.1 };
    case 'supercar': return { w: 1.85, h: 0.36, l: 3.7, cabinH: 0.34, cabinL: 1.25, cabinZ: -0.05 };
    case 'coupe': return { w: 1.68, h: 0.45, l: 3.4, cabinH: 0.42, cabinL: 1.35, cabinZ: -0.05 };
    case 'muscle': return { w: 1.78, h: 0.48, l: 3.65, cabinH: 0.42, cabinL: 1.4, cabinZ: -0.1 };
    case 'convertible': return { w: 1.7, h: 0.38, l: 3.45, cabinH: 0.22, cabinL: 1.1, cabinZ: 0.05 };
    case 'roadster': return { w: 1.65, h: 0.34, l: 3.3, cabinH: 0.2, cabinL: 1.0, cabinZ: 0.1 };
    case 'wagon': return { w: 1.65, h: 0.58, l: 3.7, cabinH: 0.62, cabinL: 2.1, cabinZ: -0.25 };
    case 'limo': return { w: 1.7, h: 0.55, l: 5.2, cabinH: 0.55, cabinL: 3.4, cabinZ: -0.2 };
    case 'van': return { w: 1.8, h: 0.85, l: 3.7, cabinH: 0.85, cabinL: 2.5, cabinZ: -0.15 };
    default: return { w: 1.65, h: 0.55, l: 3.5, cabinH: 0.55, cabinL: 1.7, cabinZ: -0.15 };
  }
}

/**
 * Procedural low-poly car with dirt/scratch canvas texture + body detailing.
 */
export function createCarMesh(typeId = 'sedan', options = {}) {
  const type = CAR_TYPES.find((t) => t.id === typeId) || CAR_TYPES[0];
  const bodyKey = type.body || type.id;
  const color = options.color || type.accent || pick(BODY_COLORS);
  const dirt = options.dirt ?? rand(0.55, 0.95);
  const group = new THREE.Group();
  group.name = `car-${type.id}`;

  const dims = bodyDims(bodyKey);
  const paint = createPaintTexture(color, dirt);
  const bodyMat = new THREE.MeshStandardMaterial({
    map: paint,
    roughness: 0.55 + dirt * 0.3,
    metalness: 0.25
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x81d4fa,
    transparent: true,
    opacity: 0.55,
    roughness: 0.15,
    metalness: 0.4
  });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.85, roughness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x212121, roughness: 0.7 });

  const ride = 0.45 + (bodyKey === 'jeep' || bodyKey === 'van' ? 0.12 : 0);
  const body = new THREE.Mesh(new THREE.BoxGeometry(dims.w, dims.h, dims.l), bodyMat);
  body.position.y = ride;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // Front / rear bumpers
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.95, 0.16, 0.22), dark);
  bumperF.position.set(0, ride - dims.h * 0.25, dims.l * 0.5);
  group.add(bumperF);
  const bumperR = bumperF.clone();
  bumperR.position.z = -dims.l * 0.5;
  group.add(bumperR);

  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.9, dims.cabinH, dims.cabinL),
    bodyMat
  );
  cabin.position.set(0, body.position.y + dims.h * 0.55 + dims.cabinH * 0.35, dims.cabinZ);
  cabin.castShadow = true;
  group.add(cabin);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.82, Math.max(0.12, dims.cabinH * 0.7), 0.08),
    glassMat
  );
  windshield.position.set(0, cabin.position.y + 0.05, cabin.position.z + dims.cabinL * 0.42);
  windshield.rotation.x = -0.25;
  group.add(windshield);

  // Side mirrors
  [-1, 1].forEach((side) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.18), chrome);
    mirror.position.set(side * dims.w * 0.55, cabin.position.y, cabin.position.z + dims.cabinL * 0.25);
    group.add(mirror);
  });

  // Exhaust
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 8), chrome);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(dims.w * 0.28, 0.18, -dims.l * 0.5 - 0.05);
  group.add(exhaust);

  if (bodyKey === 'pickup') {
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(dims.w * 0.92, 0.28, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.8 })
    );
    bed.position.set(0, body.position.y + 0.1, -1.05);
    bed.castShadow = true;
    group.add(bed);
  }

  if (bodyKey === 'sportscar' || bodyKey === 'supercar' || bodyKey === 'muscle') {
    const spoiler = new THREE.Mesh(
      new THREE.BoxGeometry(dims.w * 0.75, 0.08, 0.35),
      dark
    );
    spoiler.position.set(0, cabin.position.y + 0.15, -dims.l * 0.42);
    group.add(spoiler);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.22, 0.06), dark);
    strutL.position.set(-0.4, spoiler.position.y - 0.12, spoiler.position.z);
    group.add(strutL);
    const strutR = strutL.clone();
    strutR.position.x = 0.4;
    group.add(strutR);
  }

  if (bodyKey === 'limo') {
    // Extra side windows
    for (const z of [-0.6, 0.4, 1.2]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.28, 0.45), glassMat);
      win.position.set(dims.w * 0.46, cabin.position.y, z);
      group.add(win);
    }
  }

  // Soft ground blob shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(dims.l * 0.28, 16),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  shadow.scale.set(dims.w / 1.4, 1, 1);
  group.add(shadow);

  const wheelY = 0.28;
  const wheelZ = Math.min(dims.l * 0.32, dims.l * 0.5 - 0.4);
  const wheelX = dims.w * 0.52;
  const wheels = [
    addWheel(group, -wheelX, wheelY, wheelZ),
    addWheel(group, wheelX, wheelY, wheelZ),
    addWheel(group, -wheelX, wheelY, -wheelZ),
    addWheel(group, wheelX, wheelY, -wheelZ)
  ];
  if (bodyKey === 'limo') {
    wheels.push(
      addWheel(group, -wheelX, wheelY, 0),
      addWheel(group, wheelX, wheelY, 0)
    );
  }

  const lightGeo = new THREE.BoxGeometry(0.22, 0.12, 0.08);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xffecb3, emissiveIntensity: 0.55 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff1744, emissive: 0xb71c1c, emissiveIntensity: 0.45 });
  [-0.45, 0.45].forEach((ox) => {
    const h = new THREE.Mesh(lightGeo, headMat);
    h.position.set(ox, body.position.y, dims.l * 0.5);
    group.add(h);
    const t = new THREE.Mesh(lightGeo, tailMat);
    t.position.set(ox, body.position.y, -dims.l * 0.5);
    group.add(t);
  });

  // Roof antenna / detail
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 5), chrome);
  antenna.position.set(-dims.w * 0.2, cabin.position.y + dims.cabinH * 0.55 + 0.15, cabin.position.z);
  group.add(antenna);

  group.userData = {
    typeId: type.id,
    typeName: type.name,
    tier: type.tier || 1,
    color,
    dirt,
    bodyMat,
    paint,
    wheels,
    sellMult: type.sellMult,
    bobPhase: Math.random() * Math.PI * 2,
    shadow
  };

  group.scale.setScalar(0.001);
  return group;
}

/** Subtle idle bob + wheel spin while moving (call from game loop). */
export function animateCarVisuals(carGroup, dt, moving = false) {
  if (!carGroup?.userData) return;
  const ud = carGroup.userData;
  ud.bobPhase = (ud.bobPhase || 0) + dt * (moving ? 10 : 2.2);
  const bob = Math.sin(ud.bobPhase) * (moving ? 0.025 : 0.01);
  carGroup.position.y = bob;
  if (ud.wheels && moving) {
    for (const w of ud.wheels) w.rotation.x += dt * 8;
  }
}

export function setCarDirt(carGroup, dirt) {
  const ud = carGroup.userData;
  if (!ud || !ud.bodyMat) return;
  ud.dirt = Math.max(0, Math.min(1, dirt));
  if (ud.paint) ud.paint.dispose();
  ud.paint = createPaintTexture(ud.color, ud.dirt);
  ud.bodyMat.map = ud.paint;
  ud.bodyMat.roughness = 0.45 + ud.dirt * 0.4;
  ud.bodyMat.needsUpdate = true;
}

export function disposeCar(carGroup) {
  if (!carGroup) return;
  carGroup.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => {
        if (m.map) m.map.dispose();
        m.dispose();
      });
    }
  });
  if (carGroup.parent) carGroup.parent.remove(carGroup);
}

export function createPlayer() {
  const g = new THREE.Group();
  g.name = 'player';

  const skin = new THREE.MeshStandardMaterial({ color: 0xffcc80, roughness: 0.65 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.7 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.32), shirt);
  torso.position.y = 1.15;
  torso.castShadow = true;
  g.add(torso);

  // Collar / badge
  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.6, emissive: 0xffa000, emissiveIntensity: 0.2 })
  );
  badge.position.set(0.16, 1.35, 0.18);
  g.add(badge);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skin);
  head.position.y = 1.72;
  head.castShadow = true;
  g.add(head);

  // Eyes
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x212121 });
  [-0.08, 0.08].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), eyeMat);
    eye.position.set(x, 1.74, 0.2);
    g.add(eye);
  });

  const hair = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.12, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x3e2723 })
  );
  hair.position.y = 1.92;
  g.add(hair);

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), shirt);
  leftArm.position.set(-0.4, 1.15, 0);
  leftArm.castShadow = true;
  g.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), shirt);
  rightArm.position.set(0.4, 1.15, 0);
  rightArm.castShadow = true;
  g.add(rightArm);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 0.22), pants);
  leftLeg.position.set(-0.16, 0.4, 0);
  leftLeg.castShadow = true;
  g.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.65, 0.22), pants);
  rightLeg.position.set(0.16, 0.4, 0);
  rightLeg.castShadow = true;
  g.add(rightLeg);

  // Shoes
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a237e });
  [-0.16, 0.16].forEach((x) => {
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.32), shoeMat);
    shoe.position.set(x, 0.08, 0.04);
    g.add(shoe);
  });

  // Blob shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.45, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  g.add(shadow);

  g.userData = { leftArm, rightArm, leftLeg, rightLeg, walkPhase: 0, bobPhase: 0 };
  return g;
}

export function animateHumanoid(group, speed, dt) {
  const ud = group.userData;
  if (!ud?.leftLeg) return;
  if (speed < 0.05) {
    ud.leftLeg.rotation.x = THREE.MathUtils.lerp(ud.leftLeg.rotation.x, 0, 0.2);
    ud.rightLeg.rotation.x = THREE.MathUtils.lerp(ud.rightLeg.rotation.x, 0, 0.2);
    ud.leftArm.rotation.x = THREE.MathUtils.lerp(ud.leftArm.rotation.x, 0, 0.2);
    ud.rightArm.rotation.x = THREE.MathUtils.lerp(ud.rightArm.rotation.x, 0, 0.2);
    return;
  }
  ud.walkPhase = (ud.walkPhase || 0) + dt * speed * 8;
  const swing = Math.sin(ud.walkPhase) * 0.55;
  ud.leftLeg.rotation.x = swing;
  ud.rightLeg.rotation.x = -swing;
  ud.leftArm.rotation.x = -swing * 0.7;
  ud.rightArm.rotation.x = swing * 0.7;
  // Soft vertical bounce while walking
  ud.bobPhase = (ud.bobPhase || 0) + dt * speed * 10;
  group.position.y = Math.abs(Math.sin(ud.bobPhase)) * 0.04;
}

export function createCustomer(isVip = false, kind = 'normal') {
  const g = new THREE.Group();
  const rare = kind === 'collector' || kind === 'celebrity';
  g.name = isVip || rare ? 'vip-customer' : 'customer';

  const shirtColor = kind === 'celebrity' ? 0xe91e63
    : kind === 'collector' ? 0x7c4dff
      : isVip ? 0xffc107
        : pick([0xe53935, 0x43a047, 0x1e88e5, 0x8e24aa, 0xffffff]);
  const skin = new THREE.MeshStandardMaterial({ color: pick([0xffcc80, 0xffab91, 0xd7ccc8, 0x8d6e63]) });
  const shirt = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.8 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.65, 0.3), shirt);
  torso.position.y = 1.1;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), skin);
  head.position.y = 1.62;
  head.castShadow = true;
  g.add(head);

  [-0.07, 0.07].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.03), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    eye.position.set(x, 1.64, 0.18);
    g.add(eye);
  });

  const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), shirt);
  leftArm.position.set(-0.36, 1.1, 0);
  g.add(leftArm);
  const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.16), shirt);
  rightArm.position.set(0.36, 1.1, 0);
  g.add(rightArm);

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.2), pants);
  leftLeg.position.set(-0.14, 0.38, 0);
  g.add(leftLeg);
  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.2), pants);
  rightLeg.position.set(0.14, 0.38, 0);
  g.add(rightLeg);

  if (isVip || rare) {
    const crown = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.22, 5),
      new THREE.MeshStandardMaterial({
        color: kind === 'celebrity' ? 0xff80ab : 0xffd54f,
        metalness: 0.7,
        roughness: 0.3,
        emissive: kind === 'celebrity' ? 0xc2185b : 0xffa000,
        emissiveIntensity: 0.3
      })
    );
    crown.position.y = 1.92;
    g.add(crown);
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.4, 12),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  g.add(shadow);

  const think = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: createEmojiTexture(kind === 'collector' ? '💎' : kind === 'celebrity' ? '⭐' : '💭'),
      transparent: true,
      depthTest: false
    })
  );
  think.scale.set(0.7, 0.7, 0.7);
  think.position.set(0, 2.2, 0);
  think.visible = false;
  g.add(think);

  g.userData = {
    leftArm, rightArm, leftLeg, rightLeg, walkPhase: 0, bobPhase: 0,
    think, isVip: isVip || rare, kind, scaleAnim: 0, offerBias: kind === 'collector' ? 1.15 : kind === 'celebrity' ? 1.25 : 1
  };
  g.scale.setScalar(0.001);
  return g;
}

export function createGoldenCrate() {
  const g = new THREE.Group();
  g.name = 'golden-crate';
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, 0.55, 0.7),
    new THREE.MeshStandardMaterial({
      color: 0xffc107, metalness: 0.7, roughness: 0.3,
      emissive: 0xff8f00, emissiveIntensity: 0.35
    })
  );
  box.position.y = 0.35;
  box.castShadow = true;
  g.add(box);
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 0.12, 0.78),
    new THREE.MeshStandardMaterial({ color: 0xffecb3, metalness: 0.8, roughness: 0.25 })
  );
  lid.position.y = 0.66;
  g.add(lid);
  const glow = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 16),
    new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.35, depthWrite: false })
  );
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.03;
  g.add(glow);
  g.userData = { spin: 0, bob: Math.random() * Math.PI * 2, glow };
  popScaleIn(g, 1, 12);
  return g;
}

export function animateGoldenCrate(crate, dt) {
  if (!crate?.userData) return;
  crate.userData.spin += dt * 1.6;
  crate.userData.bob += dt * 3;
  crate.rotation.y = crate.userData.spin;
  crate.position.y = 0.15 + Math.sin(crate.userData.bob) * 0.12;
  if (crate.userData.glow) {
    crate.userData.glow.material.opacity = 0.25 + Math.sin(crate.userData.bob * 2) * 0.15;
  }
}

function createEmojiTexture(emoji) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.font = '80px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, 64, 70);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createDealershipLot(unlockedSlots = 2) {
  const root = new THREE.Group();
  root.name = 'lot';

  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(28, 30),
    new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.95, metalness: 0.05 })
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.receiveShadow = true;
  root.add(asphalt);

  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshStandardMaterial({ color: 0x2e5a34, roughness: 1 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.02;
  grass.receiveShadow = true;
  root.add(grass);

  // parking lines
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xfff176, roughness: 0.8 });
  SLOT_POSITIONS.forEach((slot, i) => {
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.4), new THREE.MeshStandardMaterial({
      color: i < unlockedSlots ? 0x3a414c : 0x23272e,
      roughness: 0.9
    }));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(slot.x, 0.01, slot.z);
    pad.receiveShadow = true;
    root.add(pad);

    const border = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.08), lineMat);
    border.rotation.x = -Math.PI / 2;
    border.position.set(slot.x, 0.015, slot.z - 2.15);
    root.add(border);

    if (i >= unlockedSlots) {
      const lock = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.5, 0.1),
        new THREE.MeshStandardMaterial({ color: 0xef5350, emissive: 0xb71c1c, emissiveIntensity: 0.2 })
      );
      lock.position.set(slot.x, 0.35, slot.z);
      lock.name = `lock-${i}`;
      root.add(lock);
    }
  });

  // wash / repair bay
  const washFloor = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 24),
    new THREE.MeshStandardMaterial({ color: 0x4fc3f7, roughness: 0.4, metalness: 0.2, transparent: true, opacity: 0.55 })
  );
  washFloor.rotation.x = -Math.PI / 2;
  washFloor.position.set(WASH_ZONE.x, 0.02, WASH_ZONE.z);
  root.add(washFloor);

  const washArch = new THREE.Mesh(
    new THREE.TorusGeometry(2.2, 0.12, 8, 24, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0x0277bd, metalness: 0.5, roughness: 0.4 })
  );
  washArch.rotation.z = Math.PI / 2;
  washArch.position.set(WASH_ZONE.x, 1.4, WASH_ZONE.z);
  root.add(washArch);

  // Rotating wash brushes
  const brushes = [];
  [-0.9, 0.9].forEach((ox) => {
    const brush = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 1.6, 10),
      new THREE.MeshStandardMaterial({ color: 0x4fc3f7, transparent: true, opacity: 0.55, roughness: 0.4 })
    );
    brush.position.set(WASH_ZONE.x + ox, 1.0, WASH_ZONE.z);
    root.add(brush);
    brushes.push(brush);
  });
  root.userData.washBrushes = brushes;

  // Traffic cones near wash
  for (const [cx, cz] of [[-11.5, 4], [-11.5, 7], [-7.5, 4]]) {
    root.add(makeCone(cx, cz));
  }

  const washSign = makeSign('МОЙКА / РЕМОНТ', 0x0288d1);
  washSign.position.set(WASH_ZONE.x, 2.6, WASH_ZONE.z - 2.4);
  root.add(washSign);

  // office
  const office = new THREE.Group();
  office.position.set(OFFICE_POS.x, 0, OFFICE_POS.z);
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(5.5, 3.2, 4.2),
    new THREE.MeshStandardMaterial({ color: 0xeceff1, roughness: 0.85 })
  );
  walls.position.y = 1.6;
  walls.castShadow = true;
  walls.receiveShadow = true;
  office.add(walls);

  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(5.9, 0.25, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.7 })
  );
  roof.position.y = 3.3;
  roof.castShadow = true;
  office.add(roof);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 2.0, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x5d4037 })
  );
  door.position.set(0, 1.0, 2.12);
  office.add(door);

  const windowMat = new THREE.MeshStandardMaterial({ color: 0x81d4fa, transparent: true, opacity: 0.65, emissive: 0x4fc3f7, emissiveIntensity: 0.15 });
  [-1.5, 1.5].forEach((x) => {
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.0, 0.1), windowMat);
    w.position.set(x, 1.8, 2.12);
    office.add(w);
  });

  const officeSign = makeSign('ОФИС', 0x1565c0);
  officeSign.position.set(0, 3.7, 0);
  office.add(officeSign);
  root.add(office);

  // fence / gate posts
  const postMat = new THREE.MeshStandardMaterial({ color: 0x90a4ae, metalness: 0.4, roughness: 0.5 });
  for (let i = -13; i <= 13; i += 2.5) {
    [[i, -14], [i, 14], [-13, i], [13, i]].forEach(([x, z]) => {
      if (Math.abs(z) < 2 && Math.abs(x) < 2) return; // gate
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.4, 0.15), postMat);
      post.position.set(x, 0.7, z);
      post.castShadow = true;
      root.add(post);
    });
  }

  const gateL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.8, 0.2), new THREE.MeshStandardMaterial({ color: 0xffc107 }));
  gateL.position.set(-2.2, 0.9, 14);
  root.add(gateL);
  const gateR = gateL.clone();
  gateR.position.x = 2.2;
  root.add(gateR);

  const lotSign = makeSign('АВТОСАЛОН', 0xff8f00);
  lotSign.position.set(0, 3.2, 13.2);
  root.add(lotSign);

  // decorative trees
  [-12, 12].forEach((x) => {
    [-10, 0, 10].forEach((z) => {
      root.add(makeTree(x, z));
    });
  });

  // Street lamps
  const lamps = [];
  for (const [lx, lz] of [[-10, 10], [10, 10], [-10, -8], [10, -8], [0, -12]]) {
    const lamp = makeLamp(lx, lz);
    root.add(lamp);
    lamps.push(lamp);
  }
  root.userData.lamps = lamps;

  // Billboard
  const billboard = makeBillboard();
  billboard.position.set(-12.5, 0, 2);
  root.add(billboard);

  // Oil stains / puddles
  for (let i = 0; i < 5; i++) {
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.4 + Math.random() * 0.5, 10),
      new THREE.MeshStandardMaterial({ color: 0x1a237e, transparent: true, opacity: 0.25, roughness: 0.15, metalness: 0.4 })
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(rand(-8, 8), 0.025, rand(-6, 8));
    root.add(puddle);
  }

  return root;
}

export function animateLot(lot, dt) {
  if (!lot?.userData?.washBrushes) return;
  for (const b of lot.userData.washBrushes) {
    b.rotation.y += dt * 3.5;
  }
}

function makeCone(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.55, 8),
    new THREE.MeshStandardMaterial({ color: 0xff6d00, roughness: 0.6 })
  );
  cone.position.y = 0.28;
  cone.castShadow = true;
  g.add(cone);
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.2, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: 0xffffff })
  );
  stripe.position.y = 0.32;
  g.add(stripe);
  return g;
}

function makeLamp(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x546e7a, metalness: 0.5 })
  );
  pole.position.y = 1.6;
  g.add(pole);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.12, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x37474f })
  );
  head.position.y = 3.25;
  g.add(head);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xffecb3, emissiveIntensity: 0.8 })
  );
  bulb.position.y = 3.12;
  g.add(bulb);
  return g;
}

function makeBillboard() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.BoxGeometry(0.2, 4.5, 0.2),
    new THREE.MeshStandardMaterial({ color: 0x78909c, metalness: 0.4 })
  );
  pole.position.y = 2.25;
  g.add(pole);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.8, 0.15),
    new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.5 })
  );
  board.position.y = 4.2;
  board.castShadow = true;
  g.add(board);
  const sign = makeSign('ЛУЧШИЕ ЦЕНЫ!', 0x0d47a1);
  sign.position.set(0, 4.2, 0.12);
  g.add(sign);
  return g;
}

function makeSign(text, color) {
  const g = new THREE.Group();
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(Math.max(2.4, text.length * 0.28), 0.55, 0.1),
    new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.2 })
  );
  g.add(board);

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sprite.scale.set(2.6, 0.65, 1);
  sprite.position.z = 0.08;
  g.add(sprite);
  return g;
}

function makeTree(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.25, 1.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x5d4037 })
  );
  trunk.position.y = 0.6;
  trunk.castShadow = true;
  g.add(trunk);
  const leaves = new THREE.Mesh(
    new THREE.SphereGeometry(1.1, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x388e3c, roughness: 0.9 })
  );
  leaves.position.y = 1.8;
  leaves.castShadow = true;
  g.add(leaves);
  return g;
}

export function createParticleBurst(color = 0xffd54f, count = 18) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(count * 3);
  const velocities = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3] = 0;
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = 0;
    velocities.push(new THREE.Vector3(rand(-1.5, 1.5), rand(1.5, 3.5), rand(-1.5, 1.5)));
  }
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size: 0.18,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    sizeAttenuation: true
  });
  const points = new THREE.Points(geo, mat);
  points.userData = { velocities, life: 0.85, age: 0 };
  return points;
}

export function updateParticleBurst(points, dt) {
  if (!points || !points.userData) return false;
  const ud = points.userData;
  ud.age += dt;
  const pos = points.geometry.attributes.position;
  for (let i = 0; i < ud.velocities.length; i++) {
    const v = ud.velocities[i];
    v.y -= 4.5 * dt;
    pos.array[i * 3] += v.x * dt;
    pos.array[i * 3 + 1] += v.y * dt;
    pos.array[i * 3 + 2] += v.z * dt;
  }
  pos.needsUpdate = true;
  points.material.opacity = Math.max(0, 1 - ud.age / ud.life);
  if (ud.age >= ud.life) {
    points.geometry.dispose();
    points.material.dispose();
    if (points.parent) points.parent.remove(points);
    return false;
  }
  return true;
}

export function popScaleIn(object, target = 1, speed = 8) {
  if (!object) return;
  object.userData.scaleTarget = target;
  object.userData.scaleSpeed = speed;
  if (!object.userData.scaleAnimActive) {
    object.scale.setScalar(0.01);
    object.userData.scaleAnimActive = true;
  }
}

export function updateScaleAnim(object, dt) {
  if (!object?.userData?.scaleAnimActive) return;
  const target = object.userData.scaleTarget ?? 1;
  const speed = object.userData.scaleSpeed ?? 8;
  const cur = object.scale.x;
  const next = THREE.MathUtils.lerp(cur, target, 1 - Math.exp(-speed * dt));
  object.scale.setScalar(next);
  if (Math.abs(next - target) < 0.01) {
    object.scale.setScalar(target);
    object.userData.scaleAnimActive = false;
  }
}
