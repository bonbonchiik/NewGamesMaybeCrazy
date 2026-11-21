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
  g.addColorStop(0, 'rgba(255,255,255,0.28)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.06)');
  g.addColorStop(0.55, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);

  // Soft panel lines
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const y = 40 + i * 50;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(248, y + (i % 2 ? 6 : -4));
    ctx.stroke();
  }

  if (dirt > 0.05) {
    ctx.globalAlpha = dirt * 0.5;
    for (let i = 0; i < 70; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#3a2f24' : '#5a4a3a';
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      const r = 2 + Math.random() * 9;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.4 + Math.random()), Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = dirt * 0.55;
    ctx.strokeStyle = '#1a1a1a';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      ctx.moveTo(x, y);
      ctx.lineTo(x + rand(-24, 24), y + rand(-8, 8));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createAsphaltTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#3a414a';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 11000; i++) {
    const v = 42 + ((Math.random() * 48) | 0);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect((Math.random() * size) | 0, (Math.random() * size) | 0, 1 + ((Math.random() * 2) | 0), 1);
  }
  ctx.globalAlpha = 0.16;
  for (let i = 0; i < 36; i++) {
    ctx.fillStyle = i % 2 ? '#2a3038' : '#4a525c';
    ctx.beginPath();
    ctx.ellipse(Math.random() * size, Math.random() * size, 8 + Math.random() * 28, 4 + Math.random() * 12, Math.random(), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.anisotropy = 4;
  return tex;
}

function createGrassTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#4a8f4e';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 5000; i++) {
    const g = 100 + ((Math.random() * 80) | 0);
    ctx.fillStyle = `rgb(${40 + (Math.random() * 35) | 0},${g},${45 + (Math.random() * 30) | 0})`;
    const x = Math.random() * size;
    const y = Math.random() * size;
    ctx.fillRect(x, y, 1, 2 + Math.random() * 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  return tex;
}

function createStripeOverlayTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(18, 22, 28, 0.62)';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(255, 196, 64, 0.55)';
  ctx.lineWidth = 12;
  for (let i = -128; i < 256; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 128);
    ctx.lineTo(i + 128, 0);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  return tex;
}

function fillRoundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function createLockSprite() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = 'rgba(8, 12, 18, 0.55)';
  fillRoundRectPath(ctx, 16, 16, 96, 96, 18);
  ctx.fill();
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 4;
  fillRoundRectPath(ctx, 16, 16, 96, 96, 18);
  ctx.stroke();
  ctx.fillStyle = '#ffd54f';
  ctx.fillRect(40, 62, 48, 36);
  ctx.strokeStyle = '#ffd54f';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(64, 58, 18, Math.PI, 0, false);
  ctx.stroke();
  ctx.fillStyle = '#1a1200';
  ctx.beginPath();
  ctx.arc(64, 78, 5, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
  spr.scale.set(0.85, 0.85, 1);
  return spr;
}

function addWheel(group, x, y, z) {
  const tire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.3, 0.2, 14),
    new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.55, metalness: 0.08 })
  );
  tire.rotation.z = Math.PI / 2;
  tire.position.set(x, y, z);
  tire.castShadow = true;
  group.add(tire);

  const rim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.16, 0.22, 12),
    new THREE.MeshStandardMaterial({ color: 0xcfd8dc, metalness: 0.85, roughness: 0.28 })
  );
  rim.rotation.z = Math.PI / 2;
  rim.position.set(x, y, z);
  group.add(rim);

  const hub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: 0x78909c, metalness: 0.7, roughness: 0.35 })
  );
  hub.rotation.z = Math.PI / 2;
  hub.position.set(x, y, z);
  group.add(hub);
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
  const dirt = options.dirt ?? rand(0.4, 0.82);
  const group = new THREE.Group();
  group.name = `car-${type.id}`;

  const dims = bodyDims(bodyKey);
  const paint = createPaintTexture(color, dirt);
  const bodyMat = new THREE.MeshStandardMaterial({
    map: paint,
    roughness: 0.38 + dirt * 0.42,
    metalness: 0.35 - dirt * 0.15
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x4fc3f7,
    transparent: true,
    opacity: 0.48,
    roughness: 0.08,
    metalness: 0.55,
    envMapIntensity: 1.2
  });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xdce4e8, metalness: 0.9, roughness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.65 });
  const blackout = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.85 });

  const ride = 0.42 + (bodyKey === 'jeep' || bodyKey === 'van' ? 0.14 : 0);
  const low = bodyKey === 'sportscar' || bodyKey === 'supercar' || bodyKey === 'roadster' || bodyKey === 'convertible';

  // Main body + tapered nose / trunk for less “box” silhouette
  const body = new THREE.Mesh(new THREE.BoxGeometry(dims.w, dims.h, dims.l * 0.78), bodyMat);
  body.position.set(0, ride, dims.l * -0.02);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const nose = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.92, dims.h * (low ? 0.72 : 0.82), dims.l * 0.22),
    bodyMat
  );
  nose.position.set(0, ride - dims.h * (low ? 0.08 : 0.04), dims.l * 0.38);
  nose.castShadow = true;
  group.add(nose);

  const trunk = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.94, dims.h * 0.78, dims.l * 0.18),
    bodyMat
  );
  trunk.position.set(0, ride - dims.h * 0.05, -dims.l * 0.4);
  trunk.castShadow = true;
  group.add(trunk);

  // Side skirts
  const skirt = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 1.02, 0.1, dims.l * 0.72),
    dark
  );
  skirt.position.set(0, ride - dims.h * 0.48, 0);
  group.add(skirt);

  // Front / rear bumpers
  const bumperF = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.98, 0.14, 0.2), dark);
  bumperF.position.set(0, ride - dims.h * 0.32, dims.l * 0.5);
  group.add(bumperF);
  const bumperR = bumperF.clone();
  bumperR.position.z = -dims.l * 0.5;
  group.add(bumperR);

  const cabinY = ride + dims.h * 0.42 + dims.cabinH * 0.42;
  const cabin = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.86, dims.cabinH, dims.cabinL),
    bodyMat
  );
  cabin.position.set(0, cabinY, dims.cabinZ);
  cabin.castShadow = true;
  group.add(cabin);

  // Slanted windshield + rear glass
  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.78, Math.max(0.14, dims.cabinH * 0.78), 0.06),
    glassMat
  );
  windshield.position.set(0, cabinY + dims.cabinH * 0.05, cabin.position.z + dims.cabinL * 0.48);
  windshield.rotation.x = -0.48;
  group.add(windshield);

  const rearGlass = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.74, Math.max(0.12, dims.cabinH * 0.65), 0.05),
    glassMat
  );
  rearGlass.position.set(0, cabinY + dims.cabinH * 0.02, cabin.position.z - dims.cabinL * 0.48);
  rearGlass.rotation.x = 0.4;
  group.add(rearGlass);

  // Side windows
  [-1, 1].forEach((side) => {
    const sideWin = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, dims.cabinH * 0.55, dims.cabinL * 0.72),
      glassMat
    );
    sideWin.position.set(side * dims.w * 0.44, cabinY, dims.cabinZ);
    group.add(sideWin);
  });

  // Wheel arch lips
  const archMat = blackout;
  const wheelZ = Math.min(dims.l * 0.32, dims.l * 0.5 - 0.4);
  const wheelX = dims.w * 0.52;
  [[-wheelX, wheelZ], [wheelX, wheelZ], [-wheelX, -wheelZ], [wheelX, -wheelZ]].forEach(([ax, az]) => {
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.55), archMat);
    arch.position.set(ax * 0.92, ride - dims.h * 0.15, az);
    group.add(arch);
  });

  // Side mirrors
  [-1, 1].forEach((side) => {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.09, 0.2), chrome);
    mirror.position.set(side * dims.w * 0.52, cabinY - 0.05, cabin.position.z + dims.cabinL * 0.28);
    group.add(mirror);
  });

  // Exhaust
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.28, 8), chrome);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(dims.w * 0.28, 0.16, -dims.l * 0.5 - 0.04);
  group.add(exhaust);

  if (bodyKey === 'pickup') {
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(dims.w * 0.9, 0.32, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.75 })
    );
    bed.position.set(0, ride + 0.08, -1.05);
    bed.castShadow = true;
    group.add(bed);
  }

  if (bodyKey === 'sportscar' || bodyKey === 'supercar' || bodyKey === 'muscle') {
    const spoiler = new THREE.Mesh(new THREE.BoxGeometry(dims.w * 0.78, 0.07, 0.32), dark);
    spoiler.position.set(0, cabinY + dims.cabinH * 0.35, -dims.l * 0.42);
    group.add(spoiler);
    const strutL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.05), dark);
    strutL.position.set(-0.42, spoiler.position.y - 0.1, spoiler.position.z);
    group.add(strutL);
    const strutR = strutL.clone();
    strutR.position.x = 0.42;
    group.add(strutR);
  }

  if (bodyKey === 'limo') {
    for (const z of [-0.6, 0.4, 1.2]) {
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.28, 0.45), glassMat);
      win.position.set(dims.w * 0.44, cabinY, z);
      group.add(win);
    }
  }

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(dims.l * 0.3, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  shadow.scale.set(dims.w / 1.35, 1, 1);
  group.add(shadow);

  const wheelY = 0.3;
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

  const lightGeo = new THREE.BoxGeometry(0.28, 0.12, 0.08);
  const headMat = new THREE.MeshStandardMaterial({ color: 0xfff8e1, emissive: 0xffe082, emissiveIntensity: 0.7 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xff1744, emissive: 0xc62828, emissiveIntensity: 0.55 });
  [-0.48, 0.48].forEach((ox) => {
    const h = new THREE.Mesh(lightGeo, headMat);
    h.position.set(ox * dims.w * 0.55, ride - 0.02, dims.l * 0.5 + 0.02);
    group.add(h);
    const t = new THREE.Mesh(lightGeo, tailMat);
    t.position.set(ox * dims.w * 0.55, ride - 0.02, -dims.l * 0.5 - 0.02);
    group.add(t);
  });

  const grille = new THREE.Mesh(
    new THREE.BoxGeometry(dims.w * 0.55, dims.h * 0.35, 0.06),
    blackout
  );
  grille.position.set(0, ride - dims.h * 0.05, dims.l * 0.5 + 0.01);
  group.add(grille);

  if (bodyKey !== 'convertible' && bodyKey !== 'roadster') {
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 5), chrome);
    antenna.position.set(-dims.w * 0.18, cabinY + dims.cabinH * 0.55 + 0.12, cabin.position.z);
    group.add(antenna);
  }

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

  const skin = new THREE.MeshStandardMaterial({ color: 0xffcc80, roughness: 0.6 });
  const shirt = new THREE.MeshStandardMaterial({ color: 0x1e88e5, roughness: 0.65 });
  const pants = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.75 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.68, 0.3), shirt);
  torso.position.y = 1.15;
  torso.castShadow = true;
  g.add(torso);

  const badge = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.12, 0.04),
    new THREE.MeshStandardMaterial({ color: 0xffd54f, metalness: 0.65, emissive: 0xffa000, emissiveIntensity: 0.18 })
  );
  badge.position.set(0.15, 1.34, 0.17);
  g.add(badge);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), skin);
  head.position.y = 1.72;
  head.castShadow = true;
  g.add(head);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x212121 });
  [-0.07, 0.07].forEach((x) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), eyeMat);
    eye.position.set(x, 1.74, 0.17);
    g.add(eye);
  });

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.21, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.9 })
  );
  hair.scale.set(1, 0.55, 1);
  hair.position.y = 1.86;
  g.add(hair);

  const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.55, 8), shirt);
  leftArm.position.set(-0.38, 1.15, 0);
  leftArm.castShadow = true;
  g.add(leftArm);

  const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.55, 8), shirt);
  rightArm.position.set(0.38, 1.15, 0);
  rightArm.castShadow = true;
  g.add(rightArm);

  const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.62, 8), pants);
  leftLeg.position.set(-0.14, 0.42, 0);
  leftLeg.castShadow = true;
  g.add(leftLeg);

  const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.62, 8), pants);
  rightLeg.position.set(0.14, 0.42, 0);
  rightLeg.castShadow = true;
  g.add(rightLeg);

  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x1a237e });
  [-0.14, 0.14].forEach((x) => {
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.3), shoeMat);
    shoe.position.set(x, 0.08, 0.04);
    g.add(shoe);
  });

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 14),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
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

  const asphaltTex = createAsphaltTexture();
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 32),
    new THREE.MeshStandardMaterial({
      map: asphaltTex,
      color: 0xc8cdd4,
      roughness: 0.9,
      metalness: 0.02
    })
  );
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.receiveShadow = true;
  root.add(asphalt);

  // Soft curb ring around the lot
  const curb = new THREE.Mesh(
    new THREE.PlaneGeometry(31.2, 33.2),
    new THREE.MeshStandardMaterial({ color: 0x5a6270, roughness: 0.95 })
  );
  curb.rotation.x = -Math.PI / 2;
  curb.position.y = -0.005;
  curb.receiveShadow = true;
  root.add(curb);

  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshStandardMaterial({
      map: createGrassTexture(),
      color: 0xd0e8c8,
      roughness: 1
    })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.03;
  grass.receiveShadow = true;
  root.add(grass);

  // Drive lane center dashes
  const dashMat = new THREE.MeshStandardMaterial({ color: 0xfff59d, roughness: 0.75, emissive: 0x665c1a, emissiveIntensity: 0.08 });
  for (let z = -10; z <= 12; z += 2.2) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 1.1), dashMat);
    dash.rotation.x = -Math.PI / 2;
    dash.position.set(0, 0.012, z);
    root.add(dash);
  }

  const lineMat = new THREE.MeshStandardMaterial({ color: 0xfff176, roughness: 0.7, emissive: 0x6d5e12, emissiveIntensity: 0.05 });
  const stripeTex = createStripeOverlayTexture();
  SLOT_POSITIONS.forEach((slot, i) => {
    const unlocked = i < unlockedSlots;
    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 4.5),
      new THREE.MeshStandardMaterial({
        color: unlocked ? 0x3d4552 : 0x1e2228,
        roughness: 0.88
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(slot.x, 0.011, slot.z);
    pad.receiveShadow = true;
    root.add(pad);

    // Parking stall outline
    [[0, -2.2, 2.7, 0.07], [0, 2.2, 2.7, 0.07], [-1.32, 0, 0.07, 4.4], [1.32, 0, 0.07, 4.4]].forEach(([ox, oz, w, h]) => {
      const edge = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lineMat);
      edge.rotation.x = -Math.PI / 2;
      edge.position.set(slot.x + ox, 0.016, slot.z + oz);
      root.add(edge);
    });

    // Stall number
    const num = makeGroundLabel(String(i + 1), unlocked ? '#ffe082' : '#78909c');
    num.position.set(slot.x, 0.018, slot.z + 1.85);
    root.add(num);

    if (!unlocked) {
      const barrier = new THREE.Group();
      barrier.name = `lock-${i}`;
      const overlay = new THREE.Mesh(
        new THREE.PlaneGeometry(2.5, 4.2),
        new THREE.MeshStandardMaterial({
          map: stripeTex,
          transparent: true,
          opacity: 0.92,
          roughness: 0.85,
          depthWrite: false
        })
      );
      overlay.rotation.x = -Math.PI / 2;
      overlay.position.y = 0.03;
      barrier.add(overlay);

      // Low chain posts instead of red cube
      [-0.9, 0.9].forEach((ox) => {
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.07, 0.55, 8),
          new THREE.MeshStandardMaterial({ color: 0xffc107, metalness: 0.35, roughness: 0.45 })
        );
        post.position.set(ox, 0.28, 0);
        post.castShadow = true;
        barrier.add(post);
      });
      const chain = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.06, 0.06),
        new THREE.MeshStandardMaterial({ color: 0x37474f, metalness: 0.5, roughness: 0.4 })
      );
      chain.position.set(0, 0.42, 0);
      barrier.add(chain);

      const lockSpr = createLockSprite();
      lockSpr.position.set(0, 0.95, 0);
      barrier.add(lockSpr);

      barrier.position.set(slot.x, 0, slot.z);
      root.add(barrier);
    }
  });

  // Wash / repair bay with canopy
  const washFloor = new THREE.Mesh(
    new THREE.CircleGeometry(2.7, 28),
    new THREE.MeshStandardMaterial({
      color: 0x4fc3f7,
      roughness: 0.28,
      metalness: 0.25,
      transparent: true,
      opacity: 0.5
    })
  );
  washFloor.rotation.x = -Math.PI / 2;
  washFloor.position.set(WASH_ZONE.x, 0.02, WASH_ZONE.z);
  root.add(washFloor);

  const washCanopy = new THREE.Group();
  washCanopy.position.set(WASH_ZONE.x, 0, WASH_ZONE.z);
  [-1.8, 1.8].forEach((ox) => {
    [-1.6, 1.6].forEach((oz) => {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.09, 2.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x0277bd, metalness: 0.45, roughness: 0.4 })
      );
      pole.position.set(ox, 1.3, oz);
      pole.castShadow = true;
      washCanopy.add(pole);
    });
  });
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 0.12, 3.8),
    new THREE.MeshStandardMaterial({ color: 0x01579b, roughness: 0.55, metalness: 0.2 })
  );
  roof.position.y = 2.7;
  roof.castShadow = true;
  washCanopy.add(roof);
  root.add(washCanopy);

  const brushes = [];
  [-0.85, 0.85].forEach((ox) => {
    const brush = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 1.5, 12),
      new THREE.MeshStandardMaterial({ color: 0x81d4fa, transparent: true, opacity: 0.5, roughness: 0.35 })
    );
    brush.position.set(WASH_ZONE.x + ox, 1.0, WASH_ZONE.z);
    root.add(brush);
    brushes.push(brush);
  });
  root.userData.washBrushes = brushes;

  for (const [cx, cz] of [[-11.5, 4], [-11.5, 7], [-7.5, 4], [-7.5, 7]]) {
    root.add(makeCone(cx, cz));
  }

  const washSign = makeMountedSign('МОЙКА', 0x0288d1);
  washSign.position.set(WASH_ZONE.x, 0, WASH_ZONE.z - 2.6);
  root.add(washSign);

  // Office building
  const office = new THREE.Group();
  office.position.set(OFFICE_POS.x, 0, OFFICE_POS.z);
  const foundation = new THREE.Mesh(
    new THREE.BoxGeometry(5.9, 0.25, 4.6),
    new THREE.MeshStandardMaterial({ color: 0x78909c, roughness: 0.9 })
  );
  foundation.position.y = 0.12;
  foundation.receiveShadow = true;
  office.add(foundation);

  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(5.5, 3.0, 4.2),
    new THREE.MeshStandardMaterial({ color: 0xf5f7fa, roughness: 0.82 })
  );
  walls.position.y = 1.7;
  walls.castShadow = true;
  walls.receiveShadow = true;
  office.add(walls);

  // Accent stripe
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(5.55, 0.28, 4.25),
    new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.55 })
  );
  stripe.position.y = 2.55;
  office.add(stripe);

  const roofOffice = new THREE.Mesh(
    new THREE.BoxGeometry(5.95, 0.22, 4.65),
    new THREE.MeshStandardMaterial({ color: 0x0d47a1, roughness: 0.65 })
  );
  roofOffice.position.y = 3.25;
  roofOffice.castShadow = true;
  office.add(roofOffice);

  // Awning
  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.08, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x1976d2, roughness: 0.5 })
  );
  awning.position.set(0, 2.35, 2.55);
  awning.rotation.x = -0.15;
  office.add(awning);

  const door = new THREE.Mesh(
    new THREE.BoxGeometry(1.05, 1.9, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x4e342e, roughness: 0.7 })
  );
  door.position.set(0, 1.15, 2.16);
  office.add(door);

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x81d4fa,
    transparent: true,
    opacity: 0.7,
    emissive: 0x4fc3f7,
    emissiveIntensity: 0.2,
    roughness: 0.15,
    metalness: 0.3
  });
  [-1.55, 1.55].forEach((x) => {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 1.15, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x37474f })
    );
    frame.position.set(x, 1.85, 2.14);
    office.add(frame);
    const w = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.06), windowMat);
    w.position.set(x, 1.85, 2.18);
    office.add(w);
  });

  const officeSign = makeMountedSign('ОФИС', 0x1565c0);
  officeSign.position.set(0, 0, 2.4);
  officeSign.scale.setScalar(0.85);
  office.add(officeSign);
  root.add(office);

  // Fence with rails
  const postMat = new THREE.MeshStandardMaterial({ color: 0x78909c, metalness: 0.45, roughness: 0.45 });
  const railMat = new THREE.MeshStandardMaterial({ color: 0x90a4ae, metalness: 0.4, roughness: 0.5 });
  for (let i = -13; i <= 13; i += 2.5) {
    [[i, -14], [i, 14], [-13, i], [13, i]].forEach(([x, z]) => {
      if (Math.abs(z - 14) < 0.1 && Math.abs(x) < 2.6) return; // front gate
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.35, 0.12), postMat);
      post.position.set(x, 0.68, z);
      post.castShadow = true;
      root.add(post);
    });
  }
  // Horizontal rails on long sides
  for (const z of [-14, 14]) {
    if (z === 14) {
      // split around gate
      for (const [cx, w] of [[-7.5, 9], [7.5, 9]]) {
        [0.45, 0.95].forEach((y) => {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.05), railMat);
          rail.position.set(cx, y, z);
          root.add(rail);
        });
      }
    } else {
      [0.45, 0.95].forEach((y) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(26, 0.05, 0.05), railMat);
        rail.position.set(0, y, z);
        root.add(rail);
      });
    }
  }
  for (const x of [-13, 13]) {
    [0.45, 0.95].forEach((y) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 28), railMat);
      rail.position.set(x, y, 0);
      root.add(rail);
    });
  }

  // Entrance arch
  const arch = new THREE.Group();
  arch.position.set(0, 0, 13.6);
  const gateMat = new THREE.MeshStandardMaterial({ color: 0xffb300, metalness: 0.35, roughness: 0.4 });
  [-2.4, 2.4].forEach((x) => {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.28), gateMat);
    post.position.set(x, 1.6, 0);
    post.castShadow = true;
    arch.add(post);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.35, 0.35), gateMat);
  lintel.position.set(0, 3.25, 0);
  lintel.castShadow = true;
  arch.add(lintel);
  const entranceSign = makeBoardSign('DEALER', 0x0d47a1);
  entranceSign.position.set(0, 3.25, 0.22);
  arch.add(entranceSign);
  root.add(arch);

  [-12, 12].forEach((x) => {
    [-10, -2, 6, 12].forEach((z) => {
      root.add(makeTree(x + rand(-0.4, 0.4), z + rand(-0.3, 0.3)));
    });
  });

  const lamps = [];
  for (const [lx, lz] of [[-10, 10], [10, 10], [-10, -8], [10, -8], [0, -12], [-6, 12], [6, 12]]) {
    const lamp = makeLamp(lx, lz);
    root.add(lamp);
    lamps.push(lamp);
  }
  root.userData.lamps = lamps;

  const billboard = makeBillboard();
  billboard.position.set(-12.5, 0, 2);
  root.add(billboard);

  for (let i = 0; i < 6; i++) {
    const puddle = new THREE.Mesh(
      new THREE.CircleGeometry(0.35 + Math.random() * 0.55, 12),
      new THREE.MeshStandardMaterial({
        color: 0x263238,
        transparent: true,
        opacity: 0.28,
        roughness: 0.12,
        metalness: 0.55
      })
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(rand(-9, 9), 0.022, rand(-7, 9));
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
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.2, 0.12, 8),
    new THREE.MeshStandardMaterial({ color: 0x455a64, metalness: 0.4 })
  );
  base.position.y = 0.06;
  g.add(base);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.07, 3.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x546e7a, metalness: 0.55, roughness: 0.4 })
  );
  pole.position.y = 1.75;
  pole.castShadow = true;
  g.add(pole);
  const arm = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.08, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x37474f, metalness: 0.5 })
  );
  arm.position.set(0, 3.4, 0.2);
  g.add(arm);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 0.1, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x263238 })
  );
  head.position.set(0, 3.35, 0.42);
  g.add(head);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xffecb3, emissiveIntensity: 0.95 })
  );
  bulb.position.set(0, 3.25, 0.42);
  g.add(bulb);
  return g;
}

function makeBillboard() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 4.2, 0.18),
    new THREE.MeshStandardMaterial({ color: 0x607d8b, metalness: 0.45 })
  );
  pole.position.y = 2.1;
  g.add(pole);
  const board = makeBoardSign('ЛУЧШИЕ ЦЕНЫ', 0x0d47a1);
  board.position.set(0, 4.0, 0);
  board.scale.set(1.15, 1.15, 1);
  g.add(board);
  return g;
}

function makeSignTexture(text, color, w = 512, h = 128) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const hex = `#${color.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = hex;
  fillRoundRectPath(ctx, 0, 0, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, w - 16, h - 16);
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold ${Math.floor(h * 0.42)}px Trebuchet MS, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Flat board mesh with painted text (no floating sprite). */
function makeBoardSign(text, color) {
  const g = new THREE.Group();
  const width = Math.max(2.2, text.length * 0.32);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.7, 0.12),
    new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.15 })
  );
  board.castShadow = true;
  g.add(board);
  const tex = makeSignTexture(text, color);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.92, 0.55),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
  face.position.z = 0.07;
  g.add(face);
  return g;
}

/** Sign on two short posts — sits on the ground, not floating in mid-air. */
function makeMountedSign(text, color) {
  const g = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0x546e7a, metalness: 0.4, roughness: 0.5 });
  [-0.85, 0.85].forEach((x) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.7, 8), postMat);
    post.position.set(x, 0.85, 0);
    post.castShadow = true;
    g.add(post);
  });
  const board = makeBoardSign(text, color);
  board.position.set(0, 1.75, 0);
  g.add(board);
  return g;
}

function makeGroundLabel(text, colorHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = colorHex;
  ctx.font = 'bold 72px Trebuchet MS, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha = 0.85;
  ctx.fillText(text, 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.7),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

function makeSign(text, color) {
  return makeBoardSign(text, color);
}

function makeTree(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.22, 1.35, 7),
    new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.9 })
  );
  trunk.position.y = 0.68;
  trunk.castShadow = true;
  g.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.85 });
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.85, 10, 8), leafMat);
  canopy.position.y = 1.85;
  canopy.scale.set(1.1, 0.9, 1.05);
  canopy.castShadow = true;
  g.add(canopy);
  const canopy2 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 6), leafMat);
  canopy2.position.set(0.35, 1.55, -0.2);
  canopy2.castShadow = true;
  g.add(canopy2);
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
